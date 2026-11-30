"use client";

/** s/reghistory — the student's course registration. The current session shows first; History
 *  reveals every earlier session. Each course carries its code, title, lecturer, unit and type
 *  (GST / Elective / Core), with carryovers listed first. Read from the record; nothing is entered here. */
import { useMemo, useState } from "react";
import { Btn, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { registrationSummer, semesterName } from "@/lib/student-portal";
import { shownCode } from "@/lib/course-code";
import { carryWords, historyCarryCount, historyStatus, standing } from "@/lib/carry-state";

interface Entry { courseCode: string; title: string; units: number; entryType: string; status: string; kind?: string; lecturer?: string | null; courseSemester?: number;
  /** the code the course was taken under, where the record keeps the class as taken (the title arrives as taken) */
  codeAsTaken?: string | null;
  /** V791: a carry-over entry's state (registration.registration_carry_states) and what cleared it; missing on an older answer */
  carryState?: string | null; clearedSession?: string | null; clearedSemester?: number | null; clearanceRef?: string | null; carryNote?: string | null; addedAs?: string | null }
interface Reg { id: string; session: string; semester: number; status: string; level: number; submitted_at: string | null; approved_at: string | null; units: number; entries: Entry[];
  /** V756: semester 3 was this student's Summer Semester (registration.is_summer_for); missing is not the Summer */
  summer?: boolean
  /** V752: the SIWES registration of a 300 Level Second Semester (the SIWES course alone, registered on the SIWES page) */
  siwes?: boolean }
export interface RegHistory { matricNo: string | null; admissionNo: string | null; name: string; programme: string; history: Reg[] }

const REG_PILL: Record<string, "ok" | "info" | "warn" | "grey" | "bad"> = { APPROVED: "ok", LOCKED: "ok", SUBMITTED: "info", DRAFT: "warn", RETURNED: "bad" };
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

/** the academic type shown in the Type column: GST, Elective or Core (Core/Required → Core) */
function courseType(e: Entry): string {
  const k = (e.kind ?? "").toLowerCase();
  if (k === "gst") return "GST";
  if (k === "elective") return "Elective";
  if (k === "core" || k === "compulsory" || k === "required") return "Core";
  const t = (e.entryType ?? "").toUpperCase();
  if (t === "GST") return "GST";
  if (t === "ELECTIVE") return "Elective";
  return "Core";
}

/** display order: carryover first, then GST, then Core, then Elective */
function orderRank(e: Entry): number {
  if ((e.entryType ?? "").toUpperCase() === "CARRYOVER") return 0;
  const t = courseType(e);
  return t === "GST" ? 1 : t === "Core" ? 2 : 3;
}

/** print the branded course-form PDF (a proper print sheet) rather than window.print() of the web page, which the print
 *  stylesheet blanks. Loads the PDF in a hidden iframe and prints it; opens it if blocked. */
function printPdf(url: string) {
  const f = document.createElement("iframe");
  f.style.position = "fixed"; f.style.right = "0"; f.style.bottom = "0"; f.style.width = "0"; f.style.height = "0"; f.style.border = "0";
  f.src = url;
  f.onload = () => {
    try { f.contentWindow?.focus(); f.contentWindow?.print(); }
    catch { window.open(url, "_blank", "noopener"); }
    window.setTimeout(() => { try { document.body.removeChild(f); } catch { /* already gone */ } }, 60000);
  };
  document.body.appendChild(f);
}

function RegPanel({ r }: { r: Reg }) {
  // the same course form the student downloads for the session — name, number, programme, level, passport, the courses,
  // the verification code and the signature lines — issued for any approved registration, this session's or an earlier one
  const issued = r.status === "APPROVED" || r.status === "LOCKED";
  const pdfUrl = `/student/form/pdf?session=${encodeURIComponent(r.session)}&semester=${r.semester}`;
  return (
    <Panel
      title={`${r.session} · ${semesterName(r.semester, registrationSummer(r))} semester`}
      right={<span className="row row--inline">
        <span className="sub2">{r.level} Level · {r.units} units</span>
        {r.siwes ? <Pil kind="info">SIWES</Pil> : null}
        <Pil kind={REG_PILL[r.status] ?? "grey"}>{r.status}</Pil>
        {issued ? <>
          <a href={pdfUrl} target="_blank" rel="noopener" className="btn btn--primary btn--sm">Download PDF</a>
          <Btn kind="ghost" onClick={() => printPdf(pdfUrl)}>Print</Btn>
        </> : null}
      </span>}>
      {r.entries.length ? (
        <DTable cols={["Course code", "Course title", "Lecturer", "Unit|mid", "Type|mid", "Status|mid"]} rows={[...r.entries].sort((a, b) => orderRank(a) - orderRank(b) || a.courseCode.localeCompare(b.courseCode)).map((e) => {
          // V791: a carry-over by the server's state — owed, passed at this sitting, owed when registered and passed later (round 1, P2: a
          // carry-over of that sitting, never "Not required"), not required (passed before the registration, or cleared by the transfer),
          // declared, a spillover course, a Summer course (P5), not owed now; with no state sent, "Carryover" in red as before.
          // Round 2 (Q20): a course dropped or taken off says so in the Status cell ("Dropped", "Taken off"), its state's words kept on the line
          const co = e.entryType === "CARRYOVER" ? carryWords(e, "student") : null;
          const st = historyStatus(e);
          return [
            <b className="tnum" key="c">{shownCode(e.codeAsTaken ?? e.courseCode)}</b>,
            <span key="t">{e.title}{co?.state && co.line && co.state !== "OWED" ? <span className="blk sub2">{co.line}</span> : null}</span>,
            <span className="sub2" key="l">{e.lecturer ?? "—"}</span>,
            <span className="tnum" key="u">{e.units}</span>,
            <span className="sub2" key="ty">{courseType(e)}</span>,
            st.pill ? <Pil kind={st.kind} key="s">{st.word}</Pil> : <span className="sub2" key="s">{st.word}</span>,
          ];
        })} />
      ) : <PBody><div className="sub2">No course on this registration.</div></PBody>}
      <PBody><div className="sub2">Submitted {day(r.submitted_at)} · approved {day(r.approved_at)}{issued ? " · the course form above carries every detail of this registration, as the Head of Department approved it" : " · the course form is issued once the registration is approved"}</div></PBody>
    </Panel>
  );
}

export function RegistrationHistory({ d }: { d: RegHistory }) {
  const h = d.history;
  const [showAll, setShowAll] = useState(false);

  const latestSession = h[0]?.session ?? null;
  const current = useMemo(() => h.filter((r) => r.session === latestSession), [h, latestSession]);
  const earlier = useMemo(() => h.filter((r) => r.session !== latestSession), [h, latestSession]);

  const sessions = new Set(h.map((r) => r.session)).size;
  // V791 round 2 (Q20): the courses standing on each registration — one dropped or taken off is no course registered (the carry-overs tile
  // counts the same way)
  const entries = h.reduce((n, r) => n + r.entries.filter(standing).length, 0);
  // V791: the carry-overs that read as carry-overs (owed, passed at their sitting, passed later, declared) — not one the server says was
  // not required, a spillover course or a Summer course, nor one dropped or taken off
  const carryovers = h.reduce((n, r) => n + historyCarryCount(r.entries), 0);

  return (
    <>


      <Tiles items={[
        ["Registrations", String(h.length), null, `${sessions} session${sessions === 1 ? "" : "s"}`],
        ["Courses registered", String(entries), null, "across all semesters"],
        ["Carryovers", String(carryovers), carryovers ? "var(--red-ink)" : "var(--green-ink)", carryovers ? "repeated courses" : "none repeated"],
        ["Identifier", d.matricNo ?? d.admissionNo ?? "—", null, d.programme],
      ]} />

      {current.length ? current.map((r) => <RegPanel key={r.id} r={r} />) : (
        <Panel title="No registration yet">
          <PBody><div className="sub2">You have not registered courses in any session yet.</div></PBody>
        </Panel>
      )}

      {earlier.length ? (
        <>
          <div className="row mt-1">
            <Btn kind="ghost" onClick={() => setShowAll((v) => !v)}>{showAll ? "Hide history" : `History — ${earlier.length} earlier registration${earlier.length === 1 ? "" : "s"}`}</Btn>
          </div>
          {showAll ? earlier.map((r) => <RegPanel key={r.id} r={r} />) : null}
        </>
      ) : null}
    </>
  );
}
