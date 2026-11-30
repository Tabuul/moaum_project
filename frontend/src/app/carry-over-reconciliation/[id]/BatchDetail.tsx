"use client";

/** V791 · one batch of the carry-over reconciliation: the scope, the preparer and the note, the counts, and every row as the database read
 *  it at the prepare — with, once applied, what the apply did with each. A prepared batch is applied by another officer of the Academic
 *  Office or the Registry (never its preparer) after a confirmation that says what it does, or cancelled with a reason. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn, LinkBtn, Note, Panel, PBody, Pil } from "@/components/proto/ui";
import { notify } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { roleLabel } from "@/lib/offices";
import { ACTIONS, ACTION_WORD, applyBlock, appliedWords, batchCountsWords, batchKind, batchWord, scopeWords, type BatchView, type DeskMay } from "@/lib/carry-reconcile";
import { ApplyDialog, CancelDialog, RowsTable } from "../ReconcileParts";

export function BatchDetail({ view, may, actorId }: { view: BatchView; may: DeskMay; actorId: string | null }) {
  const router = useRouter();
  const b = view.batch;
  const [applying, setApplying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const block = applyBlock(b, may, actorId);
  const by = (name: string | null | undefined, office: string | null | undefined) => `${name ?? "—"}${office ? ` (${roleLabel(office)})` : ""}`;
  const byAction = ACTIONS.map((a) => [a, view.rows.filter((r) => r.action === a)] as const).filter(([, rs]) => rs.length);
  return (
    <>
      {outcome ? <Note kind="ok" title={`${b.ref} is applied`} action={<Btn kind="ghost" size="sm" onClick={() => setOutcome(null)}>Close</Btn>}>{outcome}</Note> : null}
      <Panel title={b.ref} right={<Pil kind={batchKind(b.state)}>{batchWord(b.state)}</Pil>}>
        <PBody>
          <div className="grid grid--2">
            <div className="kv"><span className="k">Scope</span><span className="v">{scopeWords(b.scope)}</span></div>
            <div className="kv"><span className="k">Rows</span><span className="v">{batchCountsWords(b, view.rows)}</span></div>
            <div className="kv"><span className="k">Prepared</span><span className="v">{day(b.prepared_at)} · {by(b.prepared_by_name, b.prepared_office)}</span></div>
            {b.applied_at ? <div className="kv"><span className="k">Applied</span><span className="v">{day(b.applied_at)} · {by(b.applied_by_name, b.applied_office)}</span></div> : null}
            {b.cancelled_at ? <div className="kv"><span className="k">Cancelled</span><span className="v">{day(b.cancelled_at)} · {by(b.cancelled_by_name, b.cancelled_office)}{b.cancel_reason ? `: ${b.cancel_reason}` : ""}</span></div> : null}
            {b.note ? <div className="kv"><span className="k">Note</span><span className="v">{b.note}</span></div> : null}
          </div>
          <div className="row mt-2" style={{ flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            {b.state === "PREPARED" && may.apply ? <Btn kind="primary" disabled={!!block} title={block ?? undefined} onClick={() => setApplying(true)}>Apply the batch</Btn> : null}
            {b.state === "PREPARED" && may.cancel ? <Btn kind="ghost" onClick={() => setCancelling(true)}>Cancel the batch</Btn> : null}
            {b.state === "PREPARED" && block && may.apply ? <span className="sub2">{block}</span> : null}
            {b.state === "PREPARED" && !may.apply ? <span className="sub2">The Academic Office, the Registrar or the Deputy Registrar applies a batch; another officer than the one who prepared it.</span> : null}
            <span className="grow" />
            <LinkBtn kind="ghost" href="/carry-over-reconciliation">Back to the desk</LinkBtn>
          </div>
        </PBody>
      </Panel>
      {byAction.length ? byAction.map(([a, rs]) => (
        <Panel key={a} title={ACTION_WORD[a]} right={`${rs.length.toLocaleString()} row${rs.length === 1 ? "" : "s"}`}>
          <RowsTable rows={rs} withOutcome={a === "DROP_NOT_OWED" && b.state === "APPLIED"} title={`${b.ref}, ${ACTION_WORD[a].toLowerCase()}`} />
        </Panel>
      )) : (
        <Panel title="Rows"><PBody><div className="sub2">This batch holds no row.</div></PBody></Panel>
      )}
      {view.rows.some((r) => r.action && !(ACTIONS as string[]).includes(r.action)) ? (
        <Panel title="Other rows"><RowsTable rows={view.rows.filter((r) => r.action && !(ACTIONS as string[]).includes(r.action))} withOutcome title={`${b.ref}, other rows`} /></Panel>
      ) : null}
      {applying ? <ApplyDialog batch={b} rows={view.rows} onClose={() => setApplying(false)}
        onDone={(a) => { setApplying(false); setOutcome(appliedWords(a)); notify(`${b.ref} is applied`); router.refresh(); }} /> : null}
      {cancelling ? <CancelDialog batch={b} onClose={() => setCancelling(false)}
        onDone={() => { setCancelling(false); notify(`${b.ref} is cancelled`); router.refresh(); }} /> : null}
    </>
  );
}
