"use client";

/** V791 · the carry-over reconciliation desk's list for the scope, as the database read it: the counts by action and by review kind, the
 *  rows in the owner's columns, the CSV (the API's, logged on the export log) and the prepare of a batch. V791 round 1 (P17): it is
 *  streamed into the desk when the server has read it, so the batches never wait for it, and a prepare tells the desk (which then reads
 *  its batches again) rather than reading this list again. */
import { useState } from "react";
import { Btn, Panel, PBody, Pil } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import type { Problem } from "@/lib/api";
import {
  ACTIONS, ACTION_WORD, MODE_WORD, actionCounts, narrowed, previewQuery, reviewCounts, reviewWord, scopeWords,
  type DeskFilters, type DeskMay, type Preview,
} from "@/lib/carry-reconcile";
import { post, saveCsv } from "./reconcileApi";
import { RowsTable } from "./ReconcileParts";
import { useDeskActs } from "./deskContext";

/** the batch of the scope shown: one note for all, the scope and what it holds said first */
function PrepareDialog({ filters, preview, onClose, onDone }: { filters: DeskFilters; preview: Preview; onClose: () => void; onDone: (a: Record<string, unknown>) => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const c = actionCounts(preview);
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const body = { session: filters.session || preview.session || null, programme: filters.prog || null, department: filters.dept || null, studentId: filters.sid || null, note: note.trim() || null };
      const r = await post<Record<string, unknown>>("/prepare", body,
        `Carry-over reconciliation: batch prepared for ${scopeWords({ ...body, session: body.session ?? undefined })}${note.trim() ? ` - ${note.trim()}` : ""}`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem, "The batch was not prepared"); return; }
      onDone(r.data);
    } finally { setBusy(false); }
  }
  return (
    <Modal title="Prepare a batch" sub={scopeWords({ session: filters.session || preview.session, programme: filters.prog, department: filters.dept, studentId: filters.sid })}
      onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind="primary" busy={busy} busyLabel="Preparing…" disabled={busy} onClick={() => void run()}>Prepare the batch</Btn>
      </>}>
      <p style={{ marginTop: 0 }}>
        The batch keeps every row of this scope as the database reads it now: {c.DROP_NOT_OWED} to drop, {c.KEEP_CLEARED} kept as history, {c.REVIEW} to review.
        Nothing changes on any registration until another officer of the Academic Office or the Registry applies it; only the rows to drop are then acted on.
      </p>
      <Field id="crc-note" label="Note" hint="Optional; kept on the batch for the officer who applies it.">
        <textarea id="crc-note" className="ctl" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

export function PreviewPanel({ filters, preview, may }: { filters: DeskFilters; preview: Preview; may: DeskMay }) {
  const desk = useDeskActs();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [preparing, setPreparing] = useState(false);
  const scoped = narrowed(filters);
  const counts = actionCounts(preview);
  const reviews = reviewCounts(preview);
  const query = previewQuery(filters);
  const total = preview.total ?? preview.rows.length;

  async function csv() {
    if (!query) return;
    setBusy(true);
    setProblem(null);
    try {
      const p = await saveCsv(query, `carry-over-reconciliation-${filters.mode.toLowerCase()}.csv`, `Carry-over reconciliation: ${MODE_WORD[filters.mode]} downloaded`);
      if (p) { setProblem(p); notifyProblem(p, "The CSV was not downloaded"); return; }
      notify("The list is downloaded");
    } finally { setBusy(false); }
  }

  return (
    <>
      {problem ? <ProblemNotice problem={problem} /> : null}
      <Panel title={`${MODE_WORD[filters.mode]} · ${total.toLocaleString()}`} right={<span className="row row--inline row--tight">
        <span>{preview.session}{scoped ? "" : " · the whole session"}</span>
        <Btn kind="ghost" size="sm" busy={busy} busyLabel="Preparing…" disabled={busy || !preview.rows.length} onClick={() => void csv()}>Download CSV</Btn>
        {filters.mode === "ENTRIES" && may.prepare ? (
          // a batch holds something to drop (the database refuses CRC_NOTHING otherwise)
          <Btn kind="primary" size="sm" disabled={!counts.DROP_NOT_OWED} title={counts.DROP_NOT_OWED ? undefined : "Nothing in this scope is to be dropped"} onClick={() => setPreparing(true)}>Prepare a batch</Btn>
        ) : null}
      </span>}>
        <PBody>
          {filters.mode === "ENTRIES" ? (
            <div className="row" style={{ flexWrap: "wrap", gap: "var(--s-3)" }}>
              {ACTIONS.map((a) => <span key={a}><b className="tnum">{counts[a].toLocaleString()}</b> <span className="sub2">{ACTION_WORD[a].toLowerCase()}</span></span>)}
            </div>
          ) : null}
          {reviews.length ? (
            <div className="row mt-1" style={{ flexWrap: "wrap", gap: "var(--s-2)" }}>
              {reviews.map(([k, n]) => <Pil key={k} kind="info">{`${reviewWord(k)}: ${n.toLocaleString()}`}</Pil>)}
            </div>
          ) : null}
          <div className="sub2 mt-1">{filters.mode === "ENTRIES"
            ? "Every carry-over the results placed on a registration of the session that the record no longer owes. Only those proposed for dropping are acted on, and only when another officer applies the batch. A closed semester's carry-overs, and those owed when registered and passed later, are kept as history."
            : "The owed courses of the scope whose evidence is uncertain, the courses cleared by a pass after a later fail, and the paid Summer courses found passed. Nothing here is changed by the desk: the evidence, or the desk each row names, puts it right, and the rule follows."}
            {filters.mode === "ENTRIES" && !may.prepare ? " Your office reads this list; the Academic Office and the Registry prepare and apply." : ""}</div>
        </PBody>
        {preview.rows.length ? <RowsTable rows={preview.rows} title={`Carry-over reconciliation, ${MODE_WORD[filters.mode].toLowerCase()}`} />
          : <PBody><div className="sub2">{filters.mode === "ENTRIES" ? "No registration of this scope holds a carry-over the record no longer owes." : "Nothing of this scope waits for review."}</div></PBody>}
      </Panel>
      {preparing ? <PrepareDialog filters={filters} preview={preview} onClose={() => setPreparing(false)}
        onDone={(a) => { setPreparing(false); notify("The batch is prepared"); desk.prepared(a); }} /> : null}
    </>
  );
}
