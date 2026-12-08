"use client";
/** V810: students into an MBBS cohort, or transferred from another, in one act — the server's preview (who joins, who is transferred,
 *  who is already in it, who is refused and why; how each one's session would stand; a level other than the cohort's), the reason, the
 *  act, and its summary with every student refused. Used by the Assign students tab and by Transfer on a cohort's member list. */
import { useState } from "react";
import type { Problem } from "@/lib/api";
import { Btn, Note, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { ASSIGN_OUTCOME, SESSION_OUTCOME, countBy, plural, reasonOk, whyWords, type AssignDone, type AssignPreview } from "@/lib/mbbs-cohorts";
import { send } from "./call";

export interface Destination { id: string; name: string; code: string; level: number; session: string }

const n = (x: number | undefined) => Number(x ?? 0).toLocaleString("en-GB");

/** the one sentence the assign and the transfer confirmation carry: what a cohort change never touches */
export function NothingElseChanges({ session }: { session: string }) {
  return (
    <Note kind="info" title="What a change of cohort changes">
      The student&rsquo;s cohort, and with it their academic session, which becomes the cohort&rsquo;s ({session}) where the rules allow. Their admission year,
      entry session, matriculation number, course registrations, results and payments are never altered by it.
    </Note>
  );
}

export function AssignConfirm({ dest, ids, transfer, preview, onClose, onDone }: {
  dest: Destination; ids: string[]; transfer: boolean; preview: AssignPreview; onClose: () => void; onDone: (d: AssignDone) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [done, setDone] = useState<AssignDone | null>(null);
  const rows = preview.rows;
  const c = preview.counts ?? countBy(rows, (r) => r.outcome);
  const going = rows.filter((r) => r.outcome === "JOIN" || r.outcome === "TRANSFER");
  const ses = countBy(going, (r) => r.session_outcome);
  const differs = going.filter((r) => r.warning === "LEVEL_DIFFERS").length;
  const verb = transfer ? "Transfer" : "Assign";

  async function act() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const r = await send<AssignDone>("POST", `/college/cohorts/${encodeURIComponent(dest.id)}/assign`, { ids, transfer, reason: reason.trim() },
      `${verb} ${ids.length} student(s) to the MBBS cohort ${dest.name}: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    setDone(r.data);
    notify(`${n(r.data.joined + r.data.transferred)} student${r.data.joined + r.data.transferred === 1 ? "" : "s"} now in ${dest.name}`);
    onDone(r.data);
  }

  if (done) {
    return (
      <Modal wide title={`${verb} done`} sub={`${dest.name} · ${dest.level} Level · ${done.session}`} onClose={onClose}
        foot={<><span className="grow" /><Btn kind="primary" onClick={onClose}>Close</Btn></>}>
        <Tiles items={[
          ["Joined", n(done.joined), done.joined ? "var(--green-ink)" : null, "new to the cohort"],
          ["Transferred", n(done.transferred), null, "from another cohort"],
          ["Already in it", n(done.already), null, "nothing changed"],
          ["Refused", n(done.refused), done.refused ? "var(--red-ink)" : null, "listed below"],
        ]} />
        <div className="sub2 mt-1">
          Academic session {done.session}: {plural(done.sessionMoved, "student")} moved to it; {n(done.held)} held where they are (a College year still open in
          another session); {n(done.notStudying)} not studying, so no session was written. {n(done.asked)} asked in all.
        </div>
        {done.refusedList.length ? (
          <DTable noPrint title="Refused" cols={["Student", "Matriculation number", "Why"]} rows={done.refusedList.map((x, i) => [
            <b key={`n${i}`}>{x.name}</b>, <span key={`m${i}`} className="tnum">{x.matric ?? "—"}</span>, whyWords(x.why),
          ])} texts={done.refusedList.map((x) => `${x.name} ${x.matric ?? ""} ${x.why}`)} />
        ) : null}
        {done.refused > done.refusedList.length ? <div className="sub2 mt-1">The first {n(done.refusedList.length)} refused are listed; the act&rsquo;s record keeps the count.</div> : null}
      </Modal>
    );
  }

  return (
    <Modal wide title={`${verb} students to ${dest.name}?`} sub={`${plural(ids.length, "student")} chosen · ${dest.code} · ${dest.level} Level · ${dest.session}`}
      onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={!going.length || !reasonOk(reason) || busy} onClick={() => void act()}>
          {verb} {plural(going.length, "student")}
        </Btn>
      </>}>
      <Tiles items={[
        ["Join", n(c.JOIN), c.JOIN ? "var(--green-ink)" : null, "in no cohort now"],
        ["Transfer", n(c.TRANSFER), null, "from another cohort"],
        ["Already in it", n(c.ALREADY), null, "nothing changes"],
        ["Refused", n(c.REFUSED), c.REFUSED ? "var(--red-ink)" : null, "skipped, with why"],
      ]} />
      <div className="sub2 mt-1">
        Their academic session becomes {dest.session}: {plural(ses.MOVE ?? 0, "student")} move{(ses.MOVE ?? 0) === 1 ? "s" : ""}, {n(ses.ALREADY)} already stand in it,
        {" "}{n(ses.HELD)} stay where they are while a College year is still open in another session, {n(ses.NOT_STUDYING)} are not studying (no session is written).
        {differs ? <> <b>{plural(differs, "student")}</b> stand at another level than the cohort&rsquo;s {dest.level} Level; they join, and their level does not change.</> : null}
      </div>
      <DTable noPrint pageSize={10} cols={["Student", "Level|mid", "Status", "Now in", "Outcome", "Session"]} rows={rows.map((r, i) => {
        const o = ASSIGN_OUTCOME[r.outcome] ?? [r.outcome, "grey"];
        const s = r.session_outcome ? SESSION_OUTCOME[r.session_outcome] ?? [r.session_outcome, "grey"] : null;
        return [
          <span key={`s${i}`}><b>{r.name ?? "—"}</b><div className="sub2 tnum">{r.matric_no ?? r.admission_no ?? "—"}</div></span>,
          <span key={`l${i}`} className="tnum">{r.level ?? "—"}{r.warning === "LEVEL_DIFFERS" ? <> <Pil kind="warn" title="Not the cohort's level">other level</Pil></> : null}</span>,
          <span key={`t${i}`} className="sub2">{r.status ?? "—"}</span>,
          r.from_batch_name ?? <span key={`f${i}`} className="sub2">No cohort</span>,
          <span key={`o${i}`}><Pil kind={o[1]}>{o[0]}</Pil>{r.why ? <div className="sub2">{whyWords(r.why)}</div> : null}</span>,
          <span key={`e${i}`}>{s ? <Pil kind={s[1]}>{s[0]}</Pil> : <span className="sub2">—</span>}<div className="sub2">now {r.own_session ?? "—"}</div></span>,
        ];
      })} texts={rows.map((r) => `${r.name ?? ""} ${r.matric_no ?? ""} ${r.admission_no ?? ""} ${r.outcome} ${r.from_batch_name ?? ""}`)} />
      <NothingElseChanges session={dest.session} />
      <Field id="ac-why" label="Reason" required hint="Ten characters or more; kept with the act and on every student's record of it.">
        <textarea id="ac-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}
