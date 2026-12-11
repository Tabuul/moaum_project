import { test } from "node:test";
import assert from "node:assert/strict";
import { A4, pdf, textWidth } from "./pdf-write.ts";

const A4W = A4.w;
import { PG_DEFAULT_NOTES, PG_DEFAULT_SIGNATORY, pgOfferPages, type PgOfferLetter, type PgOfferTemplate } from "./pg-offer-letter.ts";
import { signatureImageOf, type LetterSignature } from "./letter-signature.ts";

/** the head of a JPEG of a size (SOI, a JFIF APP0, a baseline SOF0): the drawing reads only its size */
function fakeJpeg(w: number, h: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 0xff, w >> 8, w & 0xff, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
    0xff, 0xd9,
  ]);
}
const sigOf = (w: number, h: number): LetterSignature => ({ jpegBase64: Buffer.from(fakeJpeg(w, h)).toString("base64"), width: w, height: h });

/** a QR-shaped matrix (a chequerboard) so the drawing runs without the server-only QR library */
function fakeQr(size = 29) {
  const dark = new Uint8Array(size * size);
  for (let i = 0; i < dark.length; i++) dark[i] = (i + Math.floor(i / size)) % 2;
  return { size, dark };
}

const SECRETARY = "Ajuma Isaac Ugbabe";
const TEMPLATE: PgOfferTemplate = {
  version: 1, title: "CONFIRMATION OF OFFER OF ADMISSION:", subtitle: "{session} ACADEMIC SESSION", signatory_name: SECRETARY,
  signatory_title: "Secretary, Postgraduate School", remarks: PG_DEFAULT_NOTES.join("\n"),
};
const LETTER: PgOfferLetter = {
  applicationNo: "PG/26/000123", session: "2026/2027", name: "ADEYEMI, Tolu Grace", surname: "ADEYEMI", otherNames: "Tolu Grace", entryLevel: 800,
  programme: "Computer Science", award: "M.Sc.", faculty: "Science", department: "Computer Science", specialisation: null, state: "ADMITTED",
  acceptanceConfirmedAt: "2026-11-20T10:00:00Z", offerCode: "ABCD-EFGH",
};

function draw(template: PgOfferTemplate | null, signature: LetterSignature | null, extra: Partial<PgOfferLetter> = {}) {
  const pages = pgOfferPages({ ...LETTER, ...extra, template, signature }, { crest: null, signature: signatureImageOf(signature), qr: fakeQr(), today: "2026-12-06" });
  return { pages, bytes: pdf(pages, "test") };
}

/** a PDF string read back to its characters */
const unescaped = (s: string) => s.replace(/\\([0-7]{3})/g, (_, o: string) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, "$1");

/** each page's drawing read back from its operators: the images drawn (their box), each line of text with its baseline, the QR's cells */
function readBack(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("latin1");
  const draws = [...text.matchAll(/q ([\d.]+) 0 0 ([\d.]+) ([\d.-]+) ([\d.-]+) cm \/(Im\d+) Do Q/g)].map((m) => ({ w: +m[1], h: +m[2], x: +m[3], y: +m[4] }));
  const lines = [...text.matchAll(/([\d.-]+) ([\d.-]+) Td \(((?:[^()\\]|\\.)*)\) Tj/g)].map((m) => ({ x: +m[1], y: +m[2], s: unescaped(m[3]) }));
  const qrCells = [...text.matchAll(/\n0 g ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re f/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
  return { draws, lines, qrCells };
}

test("the header reads the Postgraduate School under the address, not the Office of the Registrar (the School issues this letter)", () => {
  const { lines } = readBack(draw(TEMPLATE, null).bytes);
  const text = lines.map((l) => l.s);
  const addr = lines.find((l) => l.s === "P.M.B 102119, Makurdi, Nigeria");
  const office = lines.find((l) => l.s === "(Postgraduate School)");
  assert.ok(addr && office, "the address and the office line are drawn");
  assert.ok(office.y < addr.y && addr.y - office.y < 20, "the office line stands just under the address");
  assert.equal(office.x > 64, true);
  assert.ok(!text.some((s) => /Office of the Registrar/.test(s)), "the Registrar's office is no longer named on this letter");
});

test("the signature uploaded for the template's signatory stands on the name, in proportion, clear of the notes and the QR (V800)", () => {
  const { pages, bytes } = draw(TEMPLATE, sigOf(800, 265));
  assert.equal(pages.length, 1, "one page");
  const { draws, lines, qrCells } = readBack(bytes);
  const name = lines.find((l) => l.s === SECRETARY);
  const title = lines.find((l) => l.s === "Secretary, Postgraduate School");
  assert.ok(name && title, "the signatory's name and title are on the letter");
  assert.equal(title.y, name.y - 13, "the title under the name");
  assert.equal(draws.length, 1, "the signature is drawn (no crest in the test)");
  const sig = draws[0];
  // in its own proportions, as large as the 140 x 48 pt space allows, where the name starts, 12 pt over its baseline
  assert.ok(Math.abs(sig.w / sig.h - 800 / 265) < 0.01);
  assert.ok(Math.abs(sig.w - 140) < 0.01, "a wide signature fills the width");
  assert.equal(sig.x, name.x);
  assert.ok(Math.abs(sig.y - name.y - 12) < 0.01, `the signature stands ${sig.y - name.y} pt above the name's baseline`);
  // nothing between the name and 10 pt above the signature's top; the last note at least 14 pt above it
  const top = sig.y + sig.h;
  assert.deepEqual(lines.filter((l) => l.y > name.y && l.y < top + 10).map((l) => l.s), []);
  const notesBottom = Math.min(...lines.filter((l) => l.y > name.y).map((l) => l.y));
  assert.ok(notesBottom - top >= 14, `the last note's baseline is ${notesBottom - top} pt above the signature`);
  // the QR on the right, wholly beyond the signature; everything above the verification lines
  assert.ok(qrCells.length > 0);
  assert.ok(sig.x + sig.w < Math.min(...qrCells.map((c) => c.x)));
  assert.ok(title.y >= 92, `the title stands at ${title.y}`);
});

test("without a signature the letter leaves the same space above the name for a hand signature (V800)", () => {
  const signed = readBack(draw(TEMPLATE, sigOf(800, 265)).bytes);
  for (const none of [null, { jpegBase64: Buffer.from("not an image").toString("base64") }]) {
    const bare = readBack(draw(TEMPLATE, none).bytes);
    assert.equal(bare.draws.length, 0, "no signature is drawn");
    assert.equal(bare.lines.find((l) => l.s === SECRETARY)?.y, signed.lines.find((l) => l.s === SECRETARY)?.y, "the name stays where it is with a signature");
  }
});

test("the signatory, the title and the notes are the template's: a new version prints its own, {session} filled (V800)", () => {
  const { lines } = readBack(draw({ ...TEMPLATE, signatory_name: "Grace  Ene Okoh", signatory_title: "Acting Secretary, Postgraduate School",
    remarks: "Registration for {session} opens in January.\n\nCongratulations." }, sigOf(600, 600)).bytes);
  const words = lines.map((l) => l.s);
  assert.ok(words.includes("Grace Ene Okoh"), "the name, spaces run together");
  assert.ok(words.includes("Acting Secretary, Postgraduate School"));
  assert.ok(!words.includes(SECRETARY), "the earlier signatory is gone");
  assert.ok(words.includes("Registration for 2026/2027 opens in January."));
  assert.ok(words.includes("2.") && !words.includes("3."), "a blank line of the notes is not a note");
  assert.ok(words.includes("2026/2027 ACADEMIC SESSION"));
});

test("a letter whose JSON carries no template prints the wording and the signatory it always had (V800)", () => {
  const { lines } = readBack(draw(null, null).bytes);
  const words = lines.map((l) => l.s);
  assert.ok(words.includes("CONFIRMATION OF OFFER OF ADMISSION:"));
  assert.ok(words.includes(PG_DEFAULT_SIGNATORY.name) && words.includes(PG_DEFAULT_SIGNATORY.title));
  assert.ok(words.includes("Congratulations on your admission."));
});

test("a long set of notes carries the signatory's block to a second page, never into the foot of the first (V800)", () => {
  const long = Array.from({ length: 14 }, (_, i) => `Note ${i + 1}: ${PG_DEFAULT_NOTES[i % PG_DEFAULT_NOTES.length]}`).join("\n");
  const { pages, bytes } = draw({ ...TEMPLATE, remarks: long }, sigOf(800, 265), { specialisation: "Artificial Intelligence" });
  assert.ok(pages.length >= 2, "the letter goes on to a second page");
  const { lines } = readBack(bytes);
  // nothing but the verification line below 92 pt on any page (finishPdf's footer is drawn by the route, under it)
  assert.deepEqual(lines.filter((l) => l.y < 92 && l.y !== 52).map((l) => l.s), []);
  assert.ok(lines.some((l) => l.s === SECRETARY));
});

test("a long name or title is set smaller, then wrapped, and never reaches under the QR (V800)", () => {
  const name = "Professor Emeritus Oluwaseun Chukwuemeka Abubakar-Danjuma Ogbonnaya Terhemba, PhD, FNIM, FCAI, MNIM";
  const { bytes } = draw({ ...TEMPLATE, signatory_name: name, signatory_title: "Acting Secretary, School of Postgraduate Studies, for the Registrar and Secretary to Council" }, sigOf(800, 265));
  const { qrCells } = readBack(bytes);
  const qrLeft = Math.min(...qrCells.map((c) => c.x));
  // each line with its font and size, read back from the page
  const text = Buffer.from(bytes).toString("latin1");
  const set = [...text.matchAll(/BT \/(F\d) ([\d.]+) Tf [\d. ]+ rg ([\d.-]+) ([\d.-]+) Td \(((?:[^()\\]|\\.)*)\) Tj/g)]
    .map((m) => ({ bold: m[1] === "F2", size: +m[2], x: +m[3], y: +m[4], s: unescaped(m[5]) }));
  const top = Math.max(...qrCells.map((c) => c.y + c.h));
  const block = set.filter((l) => l.y > 92 && l.y < top);
  assert.ok(block.length >= 3, "the long name or title is wrapped");
  assert.ok(block.map((l) => l.s).join(" ").includes("Abubakar-Danjuma"));
  for (const l of block) assert.ok(l.x + textWidth(l.s, l.size, l.bold) <= qrLeft - 8 + 0.01, `"${l.s}" (${l.size} pt) ends at ${l.x + textWidth(l.s, l.size, l.bold)}, the QR starts at ${qrLeft}`);
});

test("a long note near the foot of the page starts the next page rather than running into the footer (V800)", () => {
  // eighteen one-line notes bring the page to a point where a note of seven lines still starts above the old test (24 pt over the
  // lowest line) but would end in the foot: it must start the next page whole
  const short = "Bring the originals of all uploaded documents for screening.";
  const notes = Array.from({ length: 18 }, () => short).concat([Array.from({ length: 6 }, () => PG_DEFAULT_NOTES[3]).join(" ")]);
  const { pages, bytes } = draw({ ...TEMPLATE, remarks: notes.join("\n") }, sigOf(800, 265));
  const { lines } = readBack(bytes);
  assert.deepEqual(lines.filter((l) => l.y < 92 && l.y !== 52).map((l) => l.s), [], "nothing under 92 pt but the verification line");
  assert.equal(pages.length, 2);
  assert.ok(lines.some((l) => l.s === "19." && l.y > 700), "the long note opens the second page");
});

test("a long title is set within the margins, the template's footer is printed over the verification line, the body clear of both (V800)", () => {
  const title = "CONFIRMATION OF OFFER OF PROVISIONAL ADMISSION INTO THE POSTGRADUATE SCHOOL PROGRAMMES OF THE UNIVERSITY FOR THE SESSION:";
  const footer = "Not valid without the University seal. This letter is issued by the School of Postgraduate Studies on behalf of the Registrar, and any alteration voids it.";
  const { bytes } = draw({ ...TEMPLATE, title, footer }, sigOf(800, 265));
  const text = Buffer.from(bytes).toString("latin1");
  const set = [...text.matchAll(/BT \/(F\d) ([\d.]+) Tf [\d. ]+ rg ([\d.-]+) ([\d.-]+) Td \(((?:[^()\\]|\\.)*)\) Tj/g)]
    .map((m) => ({ bold: m[1] === "F2", size: +m[2], x: +m[3], y: +m[4], s: unescaped(m[5]) }));
  // every line within the page's margins (64 pt a side)
  for (const l of set) assert.ok(l.x >= 63.9 && l.x + textWidth(l.s, l.size, l.bold) <= A4W - 63.9, `"${l.s}" runs from ${l.x} to ${l.x + textWidth(l.s, l.size, l.bold)}`);
  assert.ok(set.filter((l) => l.bold && l.y > 500 && /PROVISIONAL|SESSION:/.test(l.s)).length >= 1, "the title is on the letter");
  // the footer's lines over the verification line (52 pt) and under the body
  const foot = set.filter((l) => l.y > 52 && l.y < 92);
  assert.ok(foot.length >= 2 && foot.map((l) => l.s).join(" ") === footer, `the footer: ${foot.map((l) => l.s).join(" | ")}`);
  const bodyLow = Math.min(...set.filter((l) => l.y >= 92).map((l) => l.y));
  assert.ok(bodyLow - Math.max(...foot.map((l) => l.y)) >= 20, "the body keeps clear of the footer");
});

test("a name with letters the PDF cannot print is folded to their base letters, never printed with '?' (V800)", () => {
  const { lines } = readBack(draw({ ...TEMPLATE, signatory_name: "Adébáyọ̀ Ọlá Ugbabe", signatory_title: "Secretary – Postgraduate School’s Office" }, null).bytes);
  const words = lines.map((l) => l.s);
  assert.ok(words.includes("Adébáyo Olá Ugbabe"), words.filter((w) => /Ugbabe/.test(w)).join(" | "));
  assert.ok(words.includes("Secretary - Postgraduate School's Office"), "a dash and a curly apostrophe stand in as the writer prints them");
  assert.ok(!words.some((w) => w.includes("?")));
});

test("the COURSE line is the programme's name alone: the award's code in brackets after it is not printed, whatever the programme (the owner, 9 December 2026)", () => {
  for (const [programme, award] of [["Clinical Psychology", "MSC"], ["Computer Science", "M.Sc."], ["Public Health", "MPH"], ["Education", null]] as const) {
    const { lines } = readBack(draw(TEMPLATE, null, { programme, award }).bytes);
    const course = lines.find((l) => l.s === programme);
    assert.ok(course, `the course line reads ${programme}: ${lines.map((l) => l.s).filter((w) => w.includes(programme)).join(" | ")}`);
    assert.ok(!lines.some((l) => l.s.includes("(") && l.s.includes(programme)), "no bracket follows the programme");
    if (award) assert.ok(!lines.some((l) => l.s.includes(`(${award})`)), "the award's code is nowhere on the letter in brackets");
  }
});

test("the letter carries the logo and a diagonal ADMISSION LETTER watermark on every page, drawn behind the content", () => {
  // a crest so the logo watermark is drawn; long notes/title push the signatory block to a second page so both pages are checked
  const crest = { data: fakeJpeg(600, 600), width: 600, height: 600 };
  const longNotes = Array.from({ length: 16 }, (_, i) => `Note ${i + 1}: ${"the applicant should read this carefully before acceptance ".repeat(2)}`).join("\n");
  const pages = pgOfferPages({ ...LETTER, template: { ...TEMPLATE, remarks: longNotes }, signature: null },
    { crest, signature: null, qr: fakeQr(), today: "2026-12-11" });
  assert.ok(pages.length >= 2, "the long letter runs to a second page");
  for (const pg of pages) {
    const stream = pg.ops.join("\n");
    // the diagonal text: one 45 degrees (cos=sin=0.7071) text matrix carrying ADMISSION LETTER
    const diag = pg.ops.findIndex((o) => /0\.7071 0\.7071 -0\.7071 0\.7071 .* Tm \(ADMISSION LETTER\) Tj/.test(o));
    assert.ok(diag >= 0, "the diagonal ADMISSION LETTER watermark is on the page");
    // the logo watermark: a faint (GSW) image draw
    const logo = pg.ops.findIndex((o) => /\/GSW gs .* cm \/Im\d+ Do Q/.test(o));
    assert.ok(logo >= 0, "the faint logo watermark is on the page");
    // both are drawn before the first line of letter text — so the content sits on top of the mark, which shows only in the whitespace
    const firstText = pg.ops.findIndex((o) => /Td \(.*\) Tj/.test(o));
    assert.ok(firstText >= 0, "the page carries text");
    assert.ok(diag < firstText && logo < firstText, "the watermarks are drawn before the content");
    assert.ok(stream.indexOf("ADMISSION LETTER") < stream.search(/Td \(/), "the mark precedes the first line of text in the stream");
  }
});
