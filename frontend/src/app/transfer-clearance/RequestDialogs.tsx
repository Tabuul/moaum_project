"use client";

/** V789 · a correction the Director of ICT asked for, decided by the Academic Office, the Registrar or the Deputy Registrar (never the
 *  officer who asked), with what approving or declining does said first; or withdrawn by the officer who asked. Shared by the desk and
 *  a transfer's page. */
import { useState } from "react";
import { Btn, Note } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { roleLabel } from "@/lib/offices";
import { shownCode } from "@/lib/course-code";
import type { Problem } from "@/lib/api";
import { REQUEST_ACTION_WORD, requestEffectWords, type ClearanceRequest } from "@/lib/transfer-clearance";
import { post } from "./clearanceApi";

const reasonOk = (s: string) => s.trim().length >= 10;

/** a request decided, approved or declined, with what it does said first */
export function DecideDialog({ r, approve, onClose, onDone }: { r: ClearanceRequest; approve: boolean; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const x = await post<{ ref: string; state: string }>(`/requests/${r.id}/decide`, { approve, note: note.trim() || null },
        `${r.ref} ${approve ? "approved" : "declined"}${r.clearance_ref ? ` (${r.clearance_ref})` : ""}${note.trim() ? ` - ${note.trim()}` : ""}`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "The request was not decided"); return; }
      notify(`${r.ref} ${approve ? "approved" : "declined"}`);
      onDone();
    } finally { setBusy(false); }
  }
  return (
    <Modal title={`${approve ? "Approve" : "Decline"} ${r.ref}`} sub={`${REQUEST_ACTION_WORD[r.action]}${r.course_code ? ` · ${shownCode(r.course_code)}` : ""} · ${r.student_name ?? ""}`} onClose={onClose}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind={approve ? "primary" : "urgent"} busy={busy} busyLabel={approve ? "Approving…" : "Declining…"} disabled={busy || (!approve && !reasonOk(note))} onClick={() => void run()}>
          {approve ? "Approve" : "Decline"}</Btn>
      </>}>
      <Note kind="info" title={requestEffectWords(r, approve)}>
        Asked by {r.requested_by_name ?? "—"}{r.requested_office ? ` (${roleLabel(r.requested_office)})` : ""} on {day(r.requested_at)}: {r.reason}
      </Note>
      <Field id="tcl-dec-note" label={approve ? "Note on the decision" : "Why it is declined"} required={!approve} hint={approve ? "Optional; kept with the decision" : "Ten characters or more; kept with the request"}>
        <textarea id="tcl-dec-note" className="ctl" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** a request withdrawn by the officer who made it */
export function WithdrawDialog({ r, onClose, onDone }: { r: ClearanceRequest; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const x = await post(`/requests/${r.id}/withdraw`, { reason: reason.trim() }, `${r.ref} withdrawn - ${reason.trim()}`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "The request was not withdrawn"); return; }
      notify(`${r.ref} withdrawn`);
      onDone();
    } finally { setBusy(false); }
  }
  return (
    <Modal title={`Withdraw ${r.ref}`} sub="Nothing changes on the clearance; the request stays on the record as withdrawn" onClose={onClose}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind="urgent" busy={busy} busyLabel="Withdrawing…" disabled={busy || !reasonOk(reason)} onClick={() => void run()}>Withdraw</Btn>
      </>}>
      <Field id="tcl-wd-reason" label="Why it is withdrawn" required hint="Ten characters or more">
        <textarea id="tcl-wd-reason" className="ctl" rows={3} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}
