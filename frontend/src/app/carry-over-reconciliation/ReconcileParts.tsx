"use client";

/** V791 · the carry-over reconciliation desk's shared parts: the rows table (the owner's columns — the student, the course as taken, where
 *  it was failed, its previous status, the historical result, the proposed action and why, the fee note — and, for a batch, what the
 *  apply did), the apply's confirmation (a second officer, saying what it does) and the cancel with its reason. */
import { useState } from "react";
import { Btn, Note, Pil, Two } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notifyProblem } from "@/components/proto/Toast";
import { shownCode } from "@/lib/course-code";
import { carryWords } from "@/lib/carry-state";
import type { Problem } from "@/lib/api";
import {
  actionKind, actionWord, applyWords, batchCountsWords, failedWords, outcomeKind, outcomeWord, previousStatus, resultWords, reviewRemedy, reviewWord, rowStudent,
  scopeWords, type Batch, type ReconcileRow,
} from "@/lib/carry-reconcile";
import { post } from "./reconcileApi";

const semWord = (n: number | null | undefined) => (n === 1 ? "First" : n === 2 ? "Second" : n === 3 ? "Third" : "—");

/** the rows, in the owner's columns; a batch's rows add what the apply did with each */
export function RowsTable({ rows, withOutcome = false, title }: { rows: ReconcileRow[]; withOutcome?: boolean; title: string }) {
  return (
    <DTable title={title}
      cols={["Student", "Course as taken", "Failed in", "Previous status", "Historical result", "Proposed action", "Reason", ...(withOutcome ? ["Outcome"] : [])]}
      rows={rows.map((r, i) => {
        const st = rowStudent(r);
        const taken = r.code_as_taken && r.code_as_taken !== r.course_code ? r.code_as_taken : null;
        const cw = r.carry_state ? carryWords({ entryType: r.entry_type ?? "CARRYOVER", carry_state: r.carry_state }, "staff") : null;
        const remedy = reviewRemedy(r.review_kind, r.reason);
        return [
          <Two key={`s${i}`} a={st.name} b={<span className="tnum">{st.matric ?? "—"}</span>} />,
          <span key={`c${i}`}><b className="tnum">{shownCode(taken ?? r.course_code)}</b>{taken ? <span className="sub2"> (now {shownCode(r.course_code)})</span> : null}
            <span className="blk">{r.title ?? ""}</span>
            {r.session ? <span className="blk sub2">On the {r.session} {semWord(r.semester)} Semester registration</span> : null}</span>,
          // V791 round 1 (P28): the first failure (the owner's "originally failed in") and the last, where they differ
          <span key={`f${i}`} className="sub2">{failedWords(r)}</span>,
          <span key={`p${i}`} className="sub2">{previousStatus(r)}{cw?.state ? <span className="blk"><Pil kind={cw.kind}>{cw.pill}</Pil></span> : null}</span>,
          <span key={`h${i}`}>{resultWords(r.result, r.course_code)}</span>,
          <span key={`a${i}`}><Pil kind={actionKind(r.action)}>{actionWord(r.action)}</Pil>
            {r.review_kind ? <span className="blk sub2 b600">{reviewWord(r.review_kind)}</span> : null}</span>,
          <span key={`r${i}`}>{r.reason ?? "—"}
            {remedy ? <span className="blk sub2">{remedy}</span> : null}
            {r.fee_note ? <span className="blk sub2 b600">Fee: {r.fee_note}</span> : null}</span>,
          ...(withOutcome ? [<span key={`o${i}`}><Pil kind={outcomeKind(r.outcome)}>{outcomeWord(r.outcome)}</Pil>
            {r.outcome_reason ? <span className="blk sub2">{r.outcome_reason}</span> : null}
            {r.entry_status_now ? <span className="blk sub2">On the registration now: {r.entry_status_now.toLowerCase()}</span> : null}</span>] : []),
        ];
      })}
      texts={rows.map((r) => { const st = rowStudent(r); return `${st.name} ${st.matric ?? ""} ${r.course_code} ${r.code_as_taken ?? ""} ${r.title ?? ""} ${r.action ?? ""} ${r.review_kind ?? ""} ${r.reason ?? ""}`; })} />
  );
}

/** the apply, by a second officer: it says what it does before it is pressed */
export function ApplyDialog({ batch, rows, onClose, onDone }: { batch: Batch; rows?: ReconcileRow[] | null; onClose: () => void; onDone: (a: Record<string, unknown>) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sure, setSure] = useState(false);
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await post<Record<string, unknown>>(`/batches/${encodeURIComponent(batch.id)}/apply`, {}, `Carry-over reconciliation: ${batch.ref} applied by a second officer`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem, "The batch was not applied"); return; }
      onDone(r.data);
    } finally { setBusy(false); }
  }
  return (
    <Modal title={`Apply ${batch.ref}?`} sub={`${scopeWords(batch.scope)} · ${batchCountsWords(batch, rows)}`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind="primary" busy={busy} busyLabel="Applying…" disabled={busy || !sure} onClick={() => void run()}>Apply the batch</Btn>
      </>}>
      <p style={{ marginTop: 0 }}>{applyWords(batch, rows)}</p>
      {batch.note ? <div className="sub2 mb-2">The preparer&rsquo;s note: {batch.note}</div> : null}
      <label className="row row--tight" style={{ gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ marginTop: 3 }} />
        <span>I have read this batch&rsquo;s rows and want them applied.</span>
      </label>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** the cancel of a prepared batch, with the reason kept on it */
export function CancelDialog({ batch, onClose, onDone }: { batch: Batch; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const ok = reason.trim().length >= 10;
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await post(`/batches/${encodeURIComponent(batch.id)}/cancel`, { reason: reason.trim() }, `Carry-over reconciliation: ${batch.ref} cancelled - ${reason.trim()}`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem, "The batch was not cancelled"); return; }
      onDone();
    } finally { setBusy(false); }
  }
  return (
    <Modal title={`Cancel ${batch.ref}?`} sub={scopeWords(batch.scope)} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Keep it</Btn><span className="grow" />
        <Btn kind="urgent" busy={busy} busyLabel="Cancelling…" disabled={busy || !ok} onClick={() => void run()}>Cancel the batch</Btn>
      </>}>
      <Note kind="info" title="Nothing on any registration changes">A cancelled batch is kept with its reason and is never applied. Prepare a new one for the scope when it is needed.</Note>
      <Field id="crc-cancel-reason" label="Reason" required hint={`Ten characters or more; kept on the batch. ${reason.trim().length} so far.`}>
        <textarea id="crc-cancel-reason" className="ctl" rows={3} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}
