"use client";

/**
 * The department's registration desk (V027): the course registrations
 * students submitted, with the courses and units on each, approved or
 * returned with the reason — the Head of Department's act, through the
 * endpoints that already served the office.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { Btn, Note, Panel, PBody, Pil, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { semesterText } from "@/lib/student-portal";
import { notify , notifyProblem } from "@/components/proto/Toast";
import { carryWords } from "@/lib/carry-state";
import { entriesOf, shownEntries, type RegEntry } from "@/lib/registration-entries";

export type { RegEntry };

/** V791: the basis column of an entry: a carry-over by the server's state (owed in red; passed here; not required, muted) */
function entryBasis(e: RegEntry) {
  if (e.status === "DROPPED" || e.status === "WITHDRAWN") return <Pil kind="grey">{e.status === "DROPPED" ? "Dropped" : "Taken off"}</Pil>;
  if (e.type !== "CARRYOVER") return <span className="sub2">{e.type === "REGISTERED" || e.type === "NORMAL" ? "Normal" : e.type}</span>;
  const w = carryWords({ ...e, entryType: e.type }, "staff");
  if (!w?.state || w.state === "OWED") return <Pil kind="bad">CARRY-OVER</Pil>;
  return <span><Pil kind={w.kind}>{w.pill}</Pil>{w.line ? <span className="blk sub2">{w.line}</span> : null}</span>;
}
export interface RegistrationRow {
  id: string; status: string; level: number; semester?: number; submitted_at: string | null; approved_at: string | null; units: number;
  matric_no: string | null; admission_no: string | null; surname: string; other_names: string; programme: string; dept_code: string; dept_name: string;
  courses: string | null; range: string | null; entries?: RegEntry[];
  /** V752: a SIWES registration — the SIWES course alone, registered and approved on the SIWES page; never an ordinary registrant */
  siwes?: boolean;
}

const SEM = (n?: number) => (n === 1 ? "First" : n === 2 ? "Second" : n === 3 ? "Third" : "—");

/** V752: why a SIWES registration offers no Return — the database refuses it (REG_RETURN_SIWES) */
const SIWES_NOT_RETURNED = "A SIWES registration is approved on the SIWES fee; it is not returned.";

/** V791 round 1 (P16): the registration opened on the desk, its courses read on their own with each carry-over's state (the list no longer
 *  reads the carry-over rule for every row); until the read comes, or with an older API, the list's courses (a carry-over as CARRY-OVER) */
interface Opened { id: string; entries: RegEntry[] | null; reading: boolean; problem: Problem | null }

async function readEntries(id: string): Promise<{ entries: RegEntry[] | null; problem: Problem | null }> {
  try {
    const r = await fetch(`/api/bff/api/v1/registration/course-registrations/${encodeURIComponent(id)}/entries`, { cache: "no-store" });
    const j = await r.json().catch(() => null);
    if (r.ok) return { entries: entriesOf(j), problem: null };
    // an older API has no such door: the list's courses stand, said plainly
    return { entries: null, problem: r.status === 404 ? null : (j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText || "The courses could not be read" }) };
  } catch {
    return { entries: null, problem: { status: 0, title: "The courses could not be read", detail: "Check the connection; the courses below are the list's." } };
  }
}

export function RegistrationApprovals({ rows, session, semester, actingOffice, auto }: { rows: RegistrationRow[]; session: string; semester: number; actingOffice: string | null; auto?: boolean }) {
  const router = useRouter();
  // approval is one step and it is the Head of Department's (super is system break-glass); V491: while approval is automatic the
  // Head neither approves nor returns (the server refuses it too)
  const may = auto ? actingOffice === "super" : ["hod", "super"].includes(actingOffice ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [open, setOpenRow] = useState<RegistrationRow | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  // the registration opened: shown at once with the list's courses, then with its own read (only for the one still open)
  const setOpen = (r: RegistrationRow | null) => {
    setOpenRow(r);
    if (!r) { setOpened(null); return; }
    setOpened({ id: r.id, entries: null, reading: true, problem: null });
    void readEntries(r.id).then((a) => setOpened((cur) => (cur && cur.id === r.id ? { id: r.id, entries: a.entries, reading: false, problem: a.problem } : cur)));
  };

  async function act(key: string, path: string, body: unknown, reason: string) {
    setBusy(key);
    setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/registration/course-registrations/${path}`, { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(reason) }, body: JSON.stringify(body ?? {}) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); notifyProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); return; }
      notify(reason);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
    {auto ? (
      <Note kind="info" title="COURSE REGISTRATION APPROVAL: AUTOMATIC APPROVAL ACTIVE">
        Course registration approval is currently configured for automatic approval. HOD approval is not required for the active session/semester.
        A registration that passes the registration rules is approved when the student submits it; one that does not waits below with the Academic Office&rsquo;s review.
      </Note>
    ) : null}
    <Panel title={auto ? "Course registrations held for review" : "Course registrations submitted by students"} right={`${rows.length} waiting · ${session}${semester ? ` · ${semesterText(semester)}` : " · all semesters"}`}>
      {problem ? <PBody><ProblemNotice problem={problem} /></PBody> : null}
      <DTable cols={["Student", "Programme", "Level|mid", "Semester|mid", "Courses", "Units|mid", "Submitted|mid", "|num"]} rows={rows.map((r) => [
        <button key="s" onClick={() => setOpen(r)} title="View the full course registration" style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer" }}>
          <Two a={<span style={{ color: "var(--link)", textDecoration: "underline" }}>{`${r.surname}, ${r.other_names}`}</span>} b={r.matric_no ?? r.admission_no ?? ""} />
        </button>,
        <span className="sub2" key="p">{r.programme}</span>,
        <span className="tnum" key="l">{r.level}</span>,
        <span className="sub2" key="sem">{SEM(r.semester)}{r.siwes ? <> <Pil kind="info">SIWES</Pil></> : null}</span>,
        <span className="sub2" key="c">{r.courses ?? "—"}</span>,
        <span key="u"><b className="tnum">{r.units}</b><div className="sub2">of {r.range ?? "—"}</div></span>,
        <span className="sub2 tnum" key="w">{r.submitted_at ? new Date(r.submitted_at).toLocaleDateString("en-GB") : "—"}</span>,
        <span key="a" className="row row--inline row--tight">
          <Btn kind="go" disabled={!may || busy !== null} onClick={() => void act(`ok-${r.id}`, `${r.id}/approve`, {}, `Registration of ${r.matric_no ?? r.admission_no} approved`)}>{busy === `ok-${r.id}` ? "Approving…" : "Approve"}</Btn>
          {/* V752: a SIWES registration is never returned (REG_RETURN_SIWES); a refusal that comes all the same shows above */}
          {r.siwes ? null : <Btn kind="ghost" disabled={!may || busy !== null} onClick={() => { const comment = window.prompt("What must the student change? They read this."); if (!comment) return; void act(`back-${r.id}`, `${r.id}/return`, { comment }, `Registration of ${r.matric_no ?? r.admission_no} returned: ${comment}`); }}>Return</Btn>}
        </span>,
      ])} texts={rows.map((r) => `${r.surname} ${r.other_names} ${r.matric_no} ${r.admission_no} ${r.programme} ${r.courses ?? ""}`)} />
      {!rows.length ? <PBody><div className="sub2">Nothing submitted is waiting. <Pil kind="grey">Approved ones are on the class lists</Pil></div></PBody> : null}
    </Panel>

    {open ? (
      <Modal wide title={`${open.surname}, ${open.other_names}`}
        sub={`${open.matric_no ?? open.admission_no ?? ""} · ${open.programme} · ${open.level} Level · ${SEM(open.semester)} semester${open.siwes ? " (SIWES)" : ""} · ${session}`}
        onClose={() => setOpen(null)}
        foot={<>
          <Btn kind="ghost" onClick={() => setOpen(null)}>Close</Btn>
          <span className="grow" />
          {open.siwes ? <span className="sub2">{SIWES_NOT_RETURNED}</span>
            : <Btn kind="ghost" disabled={!may || busy !== null} onClick={() => { const comment = window.prompt("What must the student change? They read this."); if (!comment) return; void act(`back-${open.id}`, `${open.id}/return`, { comment }, `Registration of ${open.matric_no ?? open.admission_no} returned: ${comment}`).then(() => setOpen(null)); }}>Return</Btn>}
          <Btn kind="go" disabled={!may || busy !== null} onClick={() => void act(`ok-${open.id}`, `${open.id}/approve`, {}, `Registration of ${open.matric_no ?? open.admission_no} approved`).then(() => setOpen(null))}>{busy === `ok-${open.id}` ? "Approving…" : "Approve"}</Btn>
        </>}>
        {opened?.id === open.id && opened.reading ? <div className="sub2 mb-1">Reading what each carry-over on it is now…</div> : null}
        {opened?.id === open.id && opened.problem ? <div className="mb-1"><ProblemNotice problem={opened.problem} /></div> : null}
        <DTable cols={["Code|mid", "Course title", "Units|num", "Kind|mid", "Basis|mid"]} rows={shownEntries(open.entries, opened?.id === open.id ? opened.entries : null).map((e) => [
          <b className="tnum" key="c">{e.code}</b>,
          <span key="t">{e.title}</span>,
          <span className="tnum" key="u">{e.units}</span>,
          <span className="sub2" key="k">{e.kind ?? "—"}</span>,
          <span key="b">{entryBasis(e)}</span>,
        ])} />
        <div className="sub2 row row--between mt-2">
          {(() => { const n = shownEntries(open.entries, opened?.id === open.id ? opened.entries : null).length; return <span><b className="tnum">{n}</b> course{n === 1 ? "" : "s"}</span>; })()}
          <span>Total <b className="tnum">{open.units}</b> units of {open.range ?? "—"} · submitted {open.submitted_at ? new Date(open.submitted_at).toLocaleDateString("en-GB") : "—"}</span>
        </div>
        {problem ? <div className="mt-2"><ProblemNotice problem={problem} /></div> : null}
      </Modal>
    ) : null}
    </>
  );
}
