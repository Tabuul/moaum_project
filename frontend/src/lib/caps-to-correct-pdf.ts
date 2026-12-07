/**
 * The admitted candidates whose course JAMB changed after the offer, as a PDF on the University's letterhead (landscape): the
 * title, the session, what the list is, the total and how many corrections await approval, when and by whom; the six columns,
 * the header repeated on every page, S/N running on from 1, "Page X of Y" in the footer. Drawn from the rows the screen lists
 * (lib/caps-to-correct); the route /admissions/caps/to-correct/pdf serves it.
 */
import { PdfDocument } from "./document/pdf.ts";
import type { Institution } from "./document/institution.ts";
import { TO_CORRECT_HEAD, toCorrectHeading, toCorrectLine, type AdmittedToCorrect } from "./caps-to-correct.ts";

/** the PDF engine draws ASCII: the dashes and dots of the report's words are said in plain characters */
export const plain = (s: string) => s.replace(/[—–]/g, "-").replace(/·/g, ";").replace(/[‘’]/g, "'");

export interface ToCorrectPdf { bytes: Uint8Array; title: string; sub: string; meta: [string, string][] }

export function toCorrectPdf(rows: AdmittedToCorrect[], o: { inst: Institution; session: string; generatedBy: string | null; generatedAt: string }): ToCorrectPdf {
  const h = toCorrectHeading(o.session, rows, o.generatedBy, o.generatedAt);
  const meta = h.meta.map(([k, v]) => [plain(k), plain(v)] as [string, string]);
  const pdf = new PdfDocument("BROADSHEET", {
    title: plain(h.title),
    subtitle: plain(h.sub),
    unit: "Academic Office - Admissions",
    meta,
    generatedBy: o.generatedBy,
    confidentiality: "CONFIDENTIAL - ADMITTED CANDIDATES",
  }, o.inst);
  // after S/N (26 points): JAMB number, candidate, offered, CAPS says, CAPS code, status — the landscape page's 770 points, at 6.5 points
  // so the longest programme names in capitals ("BACHELOR OF MEDICAL LABORATORY SCIENCE (BMLS)") are written whole
  pdf.table(TO_CORRECT_HEAD, rows.map((r) => toCorrectLine(r).map(plain)),
    { serial: true, size: 6.5, widths: [74, 116, 206, 206, 40, 102], numeric: [false, false, false, false, false, false] });
  pdf.space(8);
  pdf.paragraph(`${rows.length.toLocaleString("en-GB")} candidate${rows.length === 1 ? "" : "s"}. These candidates keep the programme offered until the admission is corrected: the Academic Office recommends the correction on Programme Changes and the Registrar's office approves it.`, 8);
  return { bytes: pdf.finish(), title: plain(h.title), sub: plain(h.sub), meta };
}
