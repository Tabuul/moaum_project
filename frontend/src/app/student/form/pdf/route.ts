import { NextRequest, NextResponse } from "next/server";
import { api, API_URL } from "@/lib/api";
import { publicOrigin } from "@/lib/public-origin";
import { sessionToken } from "@/lib/session";
import { ME_CORE, type MeCore, type RegistrationView, type Entry } from "@/lib/student-portal";
import { registrationSummer, semesterName } from "@/lib/student-portal";
import { categoryWords, inUniversityOrder } from "@/lib/course-order";
import {A4, Page, jpegSize} from "@/lib/pdf-write";
import { brandHeader } from "@/lib/pdf-crest";
import { qrMatrix, regVerifyPath, studentCheckCode } from "@/lib/qr";

import { loadInstitution } from "@/lib/document/institution-server";
import { finishPdf } from "@/lib/document/pdf";
import { shownCode } from "@/lib/course-code";
import { isSiwesRegistration, siwesCourseOf, siwesFormRows, type MySiwes } from "@/lib/siwes";
import { carryFormLine, carryTypeWord } from "@/lib/carry-state";

export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "—");
const clean = (s: string | null | undefined) => (s ?? "").replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "..." : s);

/** V504: the type printed — the category the University orders by (registration.entry_category), a postgraduate research or
 *  deficiency course by its own name */
function courseType(e: Entry): string {
  if (e.basis === "Research" || e.basis === "Deficiency") return e.basis;
  if (e.entryType === "DEFERRED") return "Deferred";
  // V791: a carry-over is typed alike whatever its state, as the verification page types it (lib/carry-state carryTypeWord: a form
  // printed on any date agrees with the record on the type); the state is on the line under the code (carryFormLine)
  return carryTypeWord(e) ?? categoryWords(e);   // V512: a GST/EPS carry-over "Carry-over · GST"
}

/** the course registration form as a PDF: what the Head of Department approved, with the student's passport. V752: a Second Semester
 *  registration that is the student's SIWES registration prints as the SIWES course registration form, with the training period and
 *  the SIWES fee's payment beside the student's details */
export async function GET(request: NextRequest) {
  await loadInstitution();
  const q = request.nextUrl.searchParams;
  const me = await api<MeCore>(ME_CORE);
  if (!me.ok) return NextResponse.json(me.problem, { status: me.problem.status });
  const s = me.data;
  const session = /^\d{4}\/\d{4}$/.test(q.get("session") ?? "") ? (q.get("session") as string) : s.session;
  const semester = q.get("semester") === "2" ? 2 : q.get("semester") === "3" ? 3 : 1;
  const v = await api<RegistrationView>(`/api/v1/me/registration?session=${encodeURIComponent(session)}&semester=${semester}`);
  if (!v.ok) return NextResponse.json(v.problem, { status: v.problem.status });
  const reg = v.data.registration;
  if (!reg || !(reg.status === "APPROVED" || reg.status === "LOCKED")) {
    return NextResponse.json({ status: 409, title: "Not approved", detail: "The form is issued when the registration is approved." }, { status: 409 });
  }
  const siwesRead = semester === 2 && s.entryMode !== "POSTGRADUATE" ? await api<MySiwes>(`/api/v1/me/siwes?session=${encodeURIComponent(session)}`) : null;
  const siwes = siwesRead && siwesRead.ok && isSiwesRegistration(siwesRead.data, session, semester) ? siwesRead.data : null;
  // the course the SIWES registration was made on, even when the programme has been mapped to another course since
  const siwesCode = siwesCourseOf(siwes)?.code ?? null;

  // the passport, embedded as JPEG (blank box when none) — resolved from the document store OR the
  // JAMB/attachment store, so a migrated / JAMB-loaded student's photo also prints
  let photo: { width: number; height: number; data: Uint8Array } | null = null;
  try {
    const tok = await sessionToken();
    const res = await fetch(`${API_URL}/api/v1/me/passport`, { headers: tok ? { Authorization: `Bearer ${tok}` } : {}, cache: "no-store" });
    if (res.ok) {
      const buf = new Uint8Array(await res.arrayBuffer());
      const dim = jpegSize(buf);
      if (dim) photo = { width: dim.width, height: dim.height, data: buf };
    }
  } catch { /* leave the box blank */ }

  const p = new Page();
  const L = 64;
  let y = brandHeader(p, L, siwes ? "SIWES Course Registration Form" : "Course Registration Form");

  // passport at the top-right, aligned with the candidate block
  const pw = 62, ph = 76, px = A4.w - L - pw, ptop = y + 6;
  if (photo) p.jpeg(px, ptop - ph, pw, ph, photo);
  else { p.rule(px, ptop, px + pw, ptop, 0.6, 0.7); p.rule(px, ptop - ph, px + pw, ptop - ph, 0.6, 0.7); p.rule(px, ptop, px, ptop - ph, 0.6, 0.7); p.rule(px + pw, ptop, px + pw, ptop - ph, 0.6, 0.7); p.text(px + 12, ptop - ph / 2, "PHOTO", 7.5, false, [0.6, 0.6, 0.6]); }

  const regDate = day(reg.submitted_at ?? reg.approved_at);
  // V756: a Summer registration's semester printed "Summer" (the API's "summer"); a CCE or postgraduate semester 3 stays "Third"
  const siwesRows = siwesFormRows(siwes).map(([k, val]) => [k, clean(val.replace(/[–—]/g, "-"))]);
  for (const [k, val] of [["Name", clean(s.name)], ["Matriculation number", s.matricNo ?? s.admissionNo ?? ""], ["Programme", clean(s.programme)], ["Level", `${reg.level} Level`], ["Session", session], ["Semester", semesterName(semester, registrationSummer(v.data))], ["Date of registration", regDate], ...siwesRows]) {
    p.text(L, y, k.toUpperCase(), 7.5, false, [0.4, 0.4, 0.4]);
    p.text(L + 150, y, val, 10.5);
    y -= 17;
  }
  y = Math.min(y, ptop - ph) - 10;

  // ── table: S/N · code · course title · unit · type, in the University's order (V504: carry-over, GST, core, elective) ──
  const snX = L + 8, codeX = L + 30, titleX = L + 120, unitX = A4.w - L - 92, typeX = A4.w - L - 52;
  p.fill(L, y - 4, A4.w - 2 * L, 18, 0.2);
  p.text(snX, y, "S/N", 8, true, [1, 1, 1]);
  p.text(codeX, y, "CODE", 8, true, [1, 1, 1]);
  p.text(titleX, y, "COURSE TITLE", 8, true, [1, 1, 1]);
  p.text(unitX, y, "UNIT", 8, true, [1, 1, 1]);
  p.text(typeX, y, "TYPE", 8, true, [1, 1, 1]);
  y -= 22;
  let sn = 0;
  for (const e of inUniversityOrder(reg.entries.filter((x) => x.status !== "DROPPED" && x.status !== "WITHDRAWN"))) {
    const cl = carryFormLine(e, "student");
    const co = !!cl?.red;
    p.text(snX, y, String(++sn), 9, false, [0.35, 0.35, 0.35]);
    p.text(codeX, y, clean(shownCode(e.codeAsTaken ?? e.courseCode)), 9, true, co ? [0.72, 0.11, 0.11] : [0, 0, 0]);
    p.text(titleX, y, cut(clean(e.title), 42), 9, false, [0.2, 0.2, 0.2]);
    p.text(unitX, y, String(e.units), 9);
    p.text(typeX, y, siwesCode && e.courseCode === siwesCode ? "SIWES" : courseType(e), 8.5, true, [0.35, 0.35, 0.35]);
    if (cl) p.text(codeX, y - 8, cut(clean(cl.text), 70), 6.5, false, cl.red ? [0.72, 0.11, 0.11] : [0.4, 0.4, 0.4]);
    y -= cl ? 19 : 16;
  }
  p.rule(L, y + 6, A4.w - L, y + 6);
  p.text(codeX, y - 8, "TOTAL CREDIT UNITS", 10.5, true);
  p.text(unitX, y - 8, String(reg.units), 12, true);
  y -= 48;

  // ── verification QR (bottom-left): opens the University's OWN record, so a forged or altered
  //    form is exposed. The QR carries only a link to the portal plus a check code — the courses,
  //    units and approval date shown on scan come from the database, not from this sheet. ──
  const check = await studentCheckCode("REG", session, semester);
  if (!check) return NextResponse.json({ status: 503, title: "The form's check code could not be made", detail: "Try again in a moment." }, { status: 503 });
  const verifyUrl = publicOrigin(request) + regVerifyPath(check.number, session, semester, check.code);
  const code = check.code;
  const { size, dark } = qrMatrix(verifyUrl);
  const qDim = Math.min(size * 2.6, 96), cell = qDim / size, qx = L, qy = y;
  for (let rr = 0; rr < size; rr++) for (let cc = 0; cc < size; cc++) if (dark[rr * size + cc]) p.fill(qx + cc * cell, qy - (rr + 1) * cell, cell, cell, 0);
  p.text(qx, qy - qDim - 12, "SCAN TO VERIFY", 7.5, true, [0.4, 0.4, 0.4]);
  p.text(qx, qy - qDim - 23, `Check code  ${code}`, 8, true, [0.3, 0.3, 0.3]);

  // ── signatures: Head of Department / Level Coordinator, and Dean of Faculty ──
  const sigW = 264, sigX2 = A4.w - L - sigW, dateX = sigX2 + sigW - 54;
  let sy = qy - 8;
  for (const role of ["Head of Department / Level Coordinator", "Dean of Faculty"]) {
    p.rule(sigX2, sy, dateX - 12, sy, 0.6, 0.55);
    p.rule(dateX, sy, sigX2 + sigW, sy, 0.6, 0.55);
    p.text(sigX2, sy - 11, role, 7.5, true, [0.25, 0.25, 0.25]);
    p.text(dateX, sy - 11, "Date", 7.5, false, [0.45, 0.45, 0.45]);
    sy -= 40;
  }

  p.text(L, 50, `Issued by the portal on ${day(new Date().toISOString())} · ${reg.id.slice(0, 8).toUpperCase()}`, 7.5, false, [0.4, 0.4, 0.4]);
  const bytes = finishPdf([p], `${siwes ? "SIWES course form" : "Course form"} ${s.matricNo ?? ""}`, "FORM");
  return new NextResponse(Buffer.from(bytes), { status: 200, headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${siwes ? "siwes-" : ""}course-form-${session.replace("/", "-")}-${semester}.pdf"` } });
}
