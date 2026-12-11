/**
 * V800: the postgraduate CONFIRMATION OF OFFER OF ADMISSION as a drawing, apart from the route that fetches it (lib/pg-offer-pdf) so it
 * can be tested. The letter's wording and its signatory come from its document template in force (PG_ADMISSION_LETTER: the title, the
 * session line, the notes one a line, the signatory's name and title — the Postgraduate School sets the signatory on its Offer letter
 * page, the Registry the rest on Document settings), and the signature held for that signatory (V759's store) stands above the name, in
 * its own proportions within the space a hand signature takes. A letter whose JSON carries no template prints the wording it has always
 * had; one with no signature leaves the space for a hand signature.
 */
import { A4, Page, escapePdf, textWidth, type Image } from "./pdf-write.ts";
import { SIGNATURE_BOX, fitBottomLeft, type LetterSignature } from "./letter-signature.ts";

/** the template in force, as the API carries it (credentials.pg_letter_template) */
export interface PgOfferTemplate {
  version?: number | null; title?: string | null; subtitle?: string | null; signatory_name?: string | null; signatory_title?: string | null;
  second_name?: string | null; second_title?: string | null; footer?: string | null; remarks?: string | null;
}

/** the letter's JSON (GET /api/v1/pg/me/offer-letter, /api/v1/pg/student/offer-letter) */
export interface PgOfferLetter {
  applicationNo: string; session: string; name: string; surname: string; otherNames: string;
  entryLevel: number; programme: string; award: string | null; faculty: string; department: string;
  /** V488: the specialisation within the programme, where one is set */ specialisation?: string | null;
  state?: string; acceptanceConfirmedAt: string | null; /** V360: the check code the API signed for the offer */ offerCode?: string | null;
  template?: PgOfferTemplate | null;
  /** the signature held for the signatory the template names, as the JPEG on white the letter draws (lib/letter-signature) */
  signature?: LetterSignature | null;
}

/** what the route supplies from the server: the crest, the signature read from the JSON, the QR of the verifying address, the date */
export interface PgOfferArt { crest: Image | null; signature: Image | null; qr: { size: number; dark: ArrayLike<boolean | number> } | null; today: string }

/** the wording the letter printed before it was a template, and prints when the JSON carries none */
export const PG_DEFAULT_TITLE = "CONFIRMATION OF OFFER OF ADMISSION:";
export const PG_DEFAULT_NOTES = [
  "This offer of admission is provisional; only candidates successful at the screening exercise will be registered.",
  "Successfully screened candidates are to proceed and pay the appropriate charges immediately to validate their admission.",
  "There shall be physical screening of certificates at the Postgraduate School.",
  "Should any problem be discovered with your credentials in the course of your study, you will be required to withdraw from the University.",
  "Bring the originals of all uploaded documents for screening.",
  "Congratulations on your admission.",
];
export const PG_DEFAULT_SIGNATORY = { name: "Ajuma Isaac Ugbabe", title: "Secretary, Postgraduate School" } as const;

const DURATION: Record<number, string> = { 700: "3 SEMESTERS", 800: "4 SEMESTERS", 900: "6 SEMESTERS" };
/** the record's words on the letter: printable ASCII, spaces run together (as the letter has always printed them) */
const clean = (s: string | null | undefined) => (s ?? "").replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
/** a letter the PDF writer prints as itself (WinAnsi), or that it stands in for sensibly (curly quotes, dashes) — anything else it prints "?" */
const printsAsItself = (ch: string) => ch === "?" || escapePdf(ch) !== "?";
/** a setting's words as the letter can print them: spaces run together, and a letter WinAnsi lacks folded to its base letter when that
 *  prints (a Yoruba dotted O as O, a combining tone mark dropped), so a name is never printed with "?" in it where a letter can stand */
const plain = (s: string | null | undefined) => [...(s ?? "").normalize("NFC")].map((ch) => {
  if (printsAsItself(ch)) return ch;
  const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
  if (base && [...base].every(printsAsItself)) return base;
  return /^\p{M}$/u.test(ch) ? "" : ch;
}).join("").replace(/\s+/g, " ").trim();

/** the signatory's block, from the top of the space a signature takes: the space (48 pt) over the name, the signature standing 12 pt
 *  over the name's baseline (clear of its capitals), each line after the name 13 pt lower; 14 pt between the notes and that space; the
 *  QR's foot 6 pt over the title's baseline, on the right */
const SIGN = { gap: 14, over: 12, step: 13, qrOver: 6 };
/** the QR's cell, in points */
const QR_CELL = 1.7;

/** the words wrapped on their spaces within `width` at `size` (a word longer than the width stands alone) */
function wrapped(s: string, size: number, bold: boolean, width: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of s.split(" ")) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textWidth(next, size, bold) > width) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** a line within `width`: at its own size when it fits, else smaller down to `least`, else wrapped at that size */
function fitted(s: string, size: number, bold: boolean, width: number, least = 8): { s: string; size: number }[] {
  for (let z = size; z >= least; z -= 0.5) if (textWidth(s, z, bold) <= width) return [{ s, size: z }];
  return wrapped(s, least, bold, width).map((x) => ({ s: x, size: least }));
}

/** the lowest a line of the letter stands: clear of the verification line (52 pt) and the letter's footer under it — higher by the
 *  template's own footer, drawn over the verification line (FOOT) */
const LOWEST = 92;
/** the template's footer: 7.5 pt, its last line 10 pt over the verification line, each line 9 pt over the next */
const FOOT = { size: 7.5, last: 62, lead: 9 };
/** where a page carried over starts */
const CONTINUED_TOP = A4.h - 80;

/**
 * The letter: the crest and the University over the Postgraduate School (the office line under the address), the date, the applicant's name and number, the title and
 * the session, the confirmation sentence, the course, programme, faculty, level and duration, the notes, then the signatory's block —
 * the signature, the name, the title (and a second title the template states) — with the QR that verifies the offer beside it. Notes or
 * a block that would run into the foot of the page go on to a second page. Pages, for the route to finish (finishPdf).
 */
export function pgOfferPages(s: PgOfferLetter, art: PgOfferArt): Page[] {
  const t = s.template ?? {};
  const session = clean(s.session);
  const fill = (x: string) => x.replace(/\{session\}/g, session);
  // the title and the session line within the margins: set smaller (down to 9 pt), then wrapped
  const heads = [plain(fill(t.title || PG_DEFAULT_TITLE)), plain(fill(t.subtitle || "{session} ACADEMIC SESSION")).toUpperCase()]
    .flatMap((h) => fitted(h, 11, true, A4.w - 2 * 64, 9));
  // the template's footer (Document settings), over the verification line on every page; the body keeps clear of it
  const footer = plain(t.footer) ? wrapped(plain(t.footer), FOOT.size, false, A4.w - 2 * 64) : [];
  const lowest = Math.max(LOWEST, FOOT.last + (footer.length - 1) * FOOT.lead + 30);
  const notes = (t.remarks ? t.remarks.split(/\r?\n/).map((n) => plain(n)).filter(Boolean) : PG_DEFAULT_NOTES).map(fill);
  // the signatory's lines, each within the width left of the QR: a long name or title is set smaller (down to 8 pt), then wrapped
  const L0 = 64;
  const width = (art.qr ? A4.w - L0 - art.qr.size * QR_CELL : A4.w - L0) - L0 - 8;
  const signatory = [
    { s: plain(t.signatory_name) || PG_DEFAULT_SIGNATORY.name, size: 10.5, bold: true, grey: false },
    { s: plain(t.signatory_title) || PG_DEFAULT_SIGNATORY.title, size: 9.5, bold: false, grey: true },
    ...(plain(t.second_title) ? [{ s: plain(t.second_title), size: 9.5, bold: false, grey: true }] : []),
  ].flatMap((l) => fitted(l.s, l.size, l.bold, width).map((f) => ({ ...l, ...f })));

  const pages: Page[] = [];
  let p = new Page();
  pages.push(p);
  const L = 64;
  const cx = A4.w / 2;
  let y = A4.h - 46;
  if (art.crest) p.jpeg(cx - 24, y - 46, 48, 48, art.crest);
  p.textCenter(cx, y - 60, "REV. FR. MOSES ORSHIO ADASU UNIVERSITY, MAKURDI", 13, true);
  p.textCenter(cx, y - 74, "P.M.B 102119, Makurdi, Nigeria", 9.5, false, [0.35, 0.35, 0.35]);
  p.textCenter(cx, y - 87, "(Postgraduate School)", 9.5, false, [0.35, 0.35, 0.35]);   // the School issues this letter, not the Registrar
  y -= 108;
  p.text(A4.w - L - 150, y, "DATE: " + art.today, 10, true);
  y -= 22;

  p.text(L, y, "APPLICANT’S NAME:", 10, true); p.text(L + 130, y, clean(`${s.surname}, ${s.otherNames}`), 10, false); y -= 18;
  p.text(L, y, "APPLICATION NUMBER:", 10, true); p.text(L + 150, y, clean(s.applicationNo), 10, false); y -= 26;

  heads.forEach((h, i) => { p.textCenter(cx, y, h.s, h.size, true); y -= i === heads.length - 1 ? 24 : 15; });

  y = p.paragraph(L, y, "I am pleased to confirm your offer of provisional admission into the Rev. Fr. Moses Orshio Adasu University, Makurdi, as approved by the Postgraduate School, as follows:", A4.w - 2 * L, 10, 1.4) - 8;

  const line = (k: string, v: string) => { p.text(L, y, k, 10.5, true); p.text(L + 130, y, clean(v), 10.5, true); y -= 17; };
  // the programme as the catalogue names it (M.Sc. Clinical Psychology): the award's code in brackets after it ((MSC)) is not printed (the owner, 9 December 2026)
  line("COURSE:", s.programme);
  if (s.specialisation) line("SPECIALISATION:", s.specialisation.toUpperCase());
  line("PROGRAMME:", "POSTGRADUATE");
  line("FACULTY:", s.faculty);
  line("LEVEL:", `${s.entryLevel} LEVEL`);
  line("DURATION:", DURATION[s.entryLevel] ?? "—");
  y -= 8;

  notes.forEach((n, i) => {
    // a note that would run into the foot of the page starts the next one: its height measured off the page first
    const height = y - new Page().paragraph(L + 16, y, n, A4.w - 2 * L - 16, 9.5, 1.35);
    if (y - height < lowest) { p = new Page(); pages.push(p); y = CONTINUED_TOP; }
    p.text(L, y, `${i + 1}.`, 9.5, true);
    y = p.paragraph(L + 16, y, n, A4.w - 2 * L - 16, 9.5, 1.35) - 4;
  });

  // the signatory's block; on a page of its own when it would run into the foot of this one
  const blockHeight = SIGN.gap + SIGNATURE_BOX.h + SIGN.over + (signatory.length - 1) * SIGN.step;
  if (y - blockHeight < lowest) { p = new Page(); pages.push(p); y = CONTINUED_TOP; }
  const nameY = y - SIGN.gap - SIGNATURE_BOX.h - SIGN.over;
  // above the name, the signature held for the signatory, in its own proportions within the space a hand signature takes (140 x 48
  // pt), starting where the name starts; without one the space is left for a hand signature
  const at = art.signature ? fitBottomLeft(art.signature, { x: L, y: nameY + SIGN.over, w: SIGNATURE_BOX.w, h: SIGNATURE_BOX.h }) : null;
  if (art.signature && at) p.jpeg(at.x, at.y, at.w, at.h, art.signature);
  signatory.forEach((l, i) => p.text(L, nameY - i * SIGN.step, l.s, l.size, l.bold, l.grey ? [0.35, 0.35, 0.35] : [0, 0, 0]));
  const lastY = nameY - (signatory.length - 1) * SIGN.step;

  // the verification QR (V286): the public verifier of this offer, by the application number and its code — V360: signed by the API
  if (art.qr) {
    const { size, dark } = art.qr;
    const cell = QR_CELL, qDim = size * cell, qx = A4.w - L - qDim, qy = lastY + SIGN.qrOver;
    for (let rr = 0; rr < size; rr++) for (let cc = 0; cc < size; cc++) if (dark[rr * size + cc]) p.fill(qx + cc * cell, qy + qDim - (rr + 1) * cell, cell, cell, 0);
  }

  // the verification line over the letter's footer (finishPdf's LETTER profile: the University, the letter's number, the page and when
  // it was generated — so the line "name · number · generated" the letter printed at 40 pt, under that footer's own words, is gone)
  const code = s.offerCode ?? "";
  for (const pg of pages) {
    footer.forEach((f, i) => pg.text(L, FOOT.last + (footer.length - 1 - i) * FOOT.lead, f, FOOT.size, false, [0.4, 0.4, 0.4]));
    pg.text(L, 52, `Scan the code to verify this offer, or enter the application number and the code ${code} on the portal`, 7.5, false, [0.4, 0.4, 0.4]);
  }

  // the watermarks behind the whole letter, on every page: the crest (the University's logo) large and faint in the middle, and
  // "Admission Letter" across the page on the diagonal. They are drawn FIRST on each page — the content already built above is kept and
  // re-appended over them — so the mark shows through the whitespace and never over the words (the Page class draws in order).
  for (const pg of pages) watermark(pg, art.crest);

  return pages;
}

/** draw the logo and the diagonal "Admission Letter" mark beneath a page's existing content. The crest fills a centred square at the
 *  Page's faint watermark opacity; the text is one big 45° line, centred, light enough to read the letter through it. */
function watermark(pg: Page, crest: Image | null): void {
  const content = pg.ops;
  pg.ops = [];
  if (crest) pg.imageWatermark(A4.w / 2 - WATERMARK.logo / 2, A4.h / 2 - WATERMARK.logo / 2, WATERMARK.logo, WATERMARK.logo, crest);
  pg.bigDiagonalWatermark("ADMISSION LETTER", WATERMARK.textSize, WATERMARK.textGrey);
  pg.ops.push(...content);
}

/** the logo square's side (pt), and the diagonal text's size and grey (0 black … 1 white) */
const WATERMARK = { logo: 330, textSize: 50, textGrey: 0.86 } as const;
