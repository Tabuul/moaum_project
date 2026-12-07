"use client";

/**
 * V804: the JUPEB payments owed back — an old-portal payment of a fee the student had already paid on this portal, put on the record
 * by the old-payments upload as paid twice (it pays no fee). The student gives the account on the JUPEB portal; the Bursary raises the
 * refund here (never more than is still owed back on the payment), and it then waits in the refunds below for a second officer's
 * approval, exactly like any other refund. The student is told when it is paid.
 */
import { useEffect, useState } from "react";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { Btn, Panel, PBody, Pil } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { FEE_KIND, day, jcall, naira, type OwedBack } from "@/lib/jupeb";
import { owedBackState } from "@/lib/jupeb-owed";

interface Row extends OwedBack {
  application_id: string; application_no: string; name: string; session: string;
  bank_name: string | null; account_name: string | null; account_number: string | null; given_at: string | null;
}

export function JupebOwedBack({ may, onChanged }: { may: boolean; onChanged: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tick, setTick] = useState(0);
  const [raise, setRaise] = useState<{ row: Row; amount: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void jcall<Row[]>("/api/v1/jupeb/fees/owed-back").then((r) => { if (live) { if (r.ok) setRows(r.data); else setRows([]); } });
    return () => { live = false; };
  }, [tick]);
  if (!rows || !rows.length) return null;
  async function doRaise() {
    if (!raise) return;
    setBusy(true);
    try {
      const r = await jcall<{ reference: string }>(`/api/v1/jupeb/fees/owed-back/${encodeURIComponent(raise.row.reference)}/refund`, "POST",
        { amount: Number(raise.amount), reason: raise.reason.trim() }, `JUPEB payment owed back: refund raised for ${raise.row.name}`);
      if (!r.ok) { notifyProblem(r.problem); return; }
      notify(`Refund ${r.data.reference} raised; a second officer approves it below.`);
      setRaise(null); setTick((t) => t + 1); onChanged();
    } finally { setBusy(false); }
  }
  const toRaise = rows.filter((o) => Number(o.owed) > 0 && !o.refunds.some((r) => r.state === "PROPOSED" || r.state === "APPROVED")).length;
  const max = raise ? Number(raise.row.owed) : 0;
  return (
    <Panel title={`JUPEB payments made twice — owed back${toRaise ? ` — ${toRaise} to refund` : ""}`}>
      <PBody>
        <p className="sub2">An old-portal payment of a fee the student had already paid on this portal: put on the record as paid twice, it pays no fee and is owed back. Raise the refund to the account the student gave; a second officer approves it.</p>
        <DTable pageSize={10} cols={["Student", "Fee paid twice", "Old-portal payment|num", "The fee stands on", "Account", "Refunds", "Stage", ...(may ? [""] : [])]}
          texts={rows.map((o) => `${o.name} ${o.application_no} ${o.reference} ${o.old_reference ?? ""}`)}
          rows={rows.map((o) => {
            const [w, k] = owedBackState(o, !!o.account_number, true);
            const pending = o.refunds.some((r) => r.state === "PROPOSED" || r.state === "APPROVED");
            return [
              <span key="n"><b>{o.name}</b><div className="sub2 tnum">{o.application_no} · {o.session}</div></span>,
              FEE_KIND[o.fee ?? ""] ?? o.fee ?? "—",
              <span key="p">{naira(o.amount)}<div className="sub2 tnum">{o.old_reference ?? o.reference} · {day(o.paid_on)}</div></span>,
              o.stands_on ? <span key="s" className="tnum">{o.stands_on}<div className="sub2">{`${naira(o.stands_on_amount)} · ${o.stands_on_channel ?? ""} · ${day(o.stands_on_date)}`}</div></span> : "—",
              o.account_number ? <span key="a">{o.bank_name}<div className="sub2">{o.account_name} · <span className="tnum">{o.account_number}</span></div></span> : <span key="a" className="sub2">Not given yet</span>,
              o.refunds.length ? <span key="r">{o.refunds.map((r) => <div key={r.id} className="sub2"><span className="tnum">{r.reference}</span> · {naira(r.amount)} · {r.state.toLowerCase()}</div>)}</span> : "—",
              <span key="w"><Pil kind={k}>{w}</Pil>{Number(o.owed) > 0 && Number(o.owed) < Number(o.amount) ? <div className="sub2">{`${naira(o.owed)} still owed back`}</div> : null}</span>,
              ...(may ? [Number(o.owed) > 0 && !pending
                ? <Btn key="x" kind="secondary" disabled={!o.account_number || busy} onClick={() => setRaise({ row: o, amount: String(Number(o.owed)), reason: `JUPEB payment made twice — ${o.application_no}` })}>Raise the refund</Btn>
                : ""] : []),
            ];
          })} />
      </PBody>
      {raise ? (
        <Modal title={`Raise the refund — ${raise.row.name}`} onClose={() => setRaise(null)}
          foot={<><Btn kind="ghost" onClick={() => setRaise(null)}>Cancel</Btn>
            <Btn kind="primary" disabled={busy || !(Number(raise.amount) > 0) || Number(raise.amount) > max || raise.reason.trim().length < 5} onClick={() => void doRaise()}>Raise the refund</Btn></>}>
          <p className="sub2">{`${FEE_KIND[raise.row.fee ?? ""] ?? raise.row.fee} paid twice: ${raise.row.old_reference ?? raise.row.reference} (${naira(raise.row.amount)}) on the old portal; the fee stands on ${raise.row.stands_on ?? "—"}.`}</p>
          <Field id="ob-amt" label="Amount (₦)" required hint={`At most ${naira(max)} owed back on this payment`} error={Number(raise.amount) > max ? "More than is owed back on the payment" : undefined}>
            <input id="ob-amt" className="ctl" type="number" min={0.01} step="0.01" value={raise.amount} onChange={(e) => setRaise({ ...raise, amount: e.target.value })} /></Field>
          <Field id="ob-why" label="Reason" required><input id="ob-why" className="ctl" maxLength={400} value={raise.reason} onChange={(e) => setRaise({ ...raise, reason: e.target.value })} /></Field>
          <p className="sub2">{`Paid into the account the student gave: ${raise.row.bank_name} · ${raise.row.account_name} · ${raise.row.account_number}. The refund is paid only after another officer approves it.`}</p>
        </Modal>
      ) : null}
    </Panel>
  );
}
