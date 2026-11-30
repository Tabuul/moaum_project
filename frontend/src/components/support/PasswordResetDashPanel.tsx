"use client";

/**
 * A student's password reset from the Students Account Officer's and the Bursar's dashboards (30 Nov 2026). The one reset screen of the ICT
 * Support Desk (components/support/PasswordReset, V485) on the Bursary's two offices' own dashboards: the student found within the
 * University (StudentFinder), the account read, and the password reset to the default student credential (the matriculation number, changed
 * at the next sign-in) or by a secure link to the student's address — with a reason, recorded on the support ledger under the office. The
 * server decides every part of it (the office, the policy's switch and limit, the record); nothing here does. Beneath it, the resets the
 * Bursary's offices have made lately, so a student is not reset twice and a reset can be traced.
 */
import { useEffect, useState } from "react";
import { Btn, Panel, PBody } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { PasswordReset } from "./PasswordReset";
import { StudentFinder } from "./StudentFinder";

export interface BursaryReset {
  id: string; at: string; office: string; agent: string | null; student_id: string; student: string; matric_no: string | null; method: string | null; reason: string | null;
}

const OFFICE_WORD: Record<string, string> = { studentaccounts: "Students Account Officer", bursar: "Bursar" };
const METHOD_WORD: Record<string, string> = { DEFAULT_CREDENTIAL: "Default credential", RESET_LINK: "Reset link" };
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function PasswordResetDashPanel() {
  const [student, setStudent] = useState("");
  const [recent, setRecent] = useState<BursaryReset[] | null>(null);
  const [failed, setFailed] = useState(false);
  // a reset made on this panel asks for the list again
  const [again, setAgain] = useState(0);

  // read after the page is drawn, so the dashboard never waits on it
  useEffect(() => {
    let live = true;
    fetch("/api/bff/api/v1/helpdesk/support/password-reset/bursary?days=30", { cache: "no-store", headers: { "X-Background": "1" } })
      .then(async (r) => { const j = r.ok ? ((await r.json()) as BursaryReset[]) : null; if (live) { setRecent(j); setFailed(!j); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [again]);

  return (
    <>
      <div className="eyebrow">Student password reset</div>
      <StudentFinder q="" selected={student} onSelect={setStudent} autoFocus={false} syncAddress={false} />
      {student ? (
        <Panel title="Student password reset" right={<Btn kind="ghost" size="sm" onClick={() => setStudent("")}>Close</Btn>}>
          <PBody>
            <PasswordReset key={student} studentId={student} ticket={null} inline onDone={() => setAgain((n) => n + 1)} />
          </PBody>
        </Panel>
      ) : null}
      <Panel title="Passwords the Bursary has reset" right={<span className="sub2">{recent && recent.length >= 100 ? "the latest 100 of the last 30 days" : "last 30 days"}</span>}>
        {failed ? <PBody><div className="sub2">The recent resets could not be read just now.</div></PBody>
          : !recent ? <PBody><div className="sub2">Reading…</div></PBody>
          : recent.length === 0 ? <PBody><div className="sub2">The Bursary has reset no student&rsquo;s password in the last 30 days.</div></PBody>
          : (
            <DTable pageSize={10} cols={["When", "Student", "Matric No", "By", "Method", "Reason"]} rows={recent.map((x) => [
              <span key="w" className="tnum sub2">{when(x.at)}</span>,
              <b key="s">{x.student}</b>,
              <span key="m" className="tnum">{x.matric_no ?? "—"}</span>,
              <span key="b">{x.agent ?? "—"}<div className="sub2">{OFFICE_WORD[x.office] ?? x.office}</div></span>,
              <span key="t">{x.method ? METHOD_WORD[x.method] ?? x.method : "—"}</span>,
              <span key="r" className="sub2">{x.reason ?? ""}</span>,
            ])} />
          )}
      </Panel>
    </>
  );
}
