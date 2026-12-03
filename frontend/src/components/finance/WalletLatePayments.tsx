"use client";
/** V795 (review W3, the owner's default Q-G): a school-fee payment confirmed after the wallet had already paid its session — the money is
 *  held for the Bursary, never moved on its own (finance.wallet_retired_payment). The Bursary refunds what was paid twice by hand, on
 *  Refunds & Credits against the payment's own reference (the wallet's reference is refused there), then settles the row here with a
 *  note (the Students Account Officer, the Bursar or the Super Administrator); the session is held for the wallet until then. */
import { useEffect, useState } from "react";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { ProblemNotice } from "@/components/ProblemNotice";
import { Btn } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { latePaymentWords, noteProblem, type LatePayment } from "@/lib/wallet-past";

export function WalletLatePayments({ canSettle = true }: { canSettle?: boolean }) {
  const [rows, setRows] = useState<LatePayment[] | null>(null);
  const [own, setOwn] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await fetch("/api/bff/api/v1/nelfund/wallet-past/late-payments", { cache: "no-store", headers: { "X-Background": "1" } }).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (alive) setRows(Array.isArray(j) ? (j as LatePayment[]) : null);
    })();
    return () => { alive = false; };
  }, [own]);

  async function settle(l: LatePayment) {
    const note = (notes[l.id] ?? "").trim();
    const bad = noteProblem(note);
    if (bad) { setProblem({ status: 400, title: bad }); notifyProblem({ status: 400, title: bad }); return; }
    if (!window.confirm(`Settle ${l.reference}?\n\nDo this once what was paid twice has been refunded on Refunds & Credits against ${l.reference}. The wallet then pays ${l.session} again for the student.`)) return;
    setBusy(true); setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/nelfund/wallet-past/late-payments/${encodeURIComponent(l.id)}/settle`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Payment received after the wallet paid ${l.session} settled: ${l.reference}`) },
        body: JSON.stringify({ note }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { const p = (j ?? { status: r.status, title: r.statusText }) as Problem; setProblem(p); notifyProblem(p); return; }
      notify(`${l.reference} settled`);
      setNotes((x) => ({ ...x, [l.id]: "" }));
      setOwn((x) => x + 1);
    } finally { setBusy(false); }
  }

  const open = (rows ?? []).filter((l) => !l.settledAt);
  if (!open.length) return null;
  return (
    <div className="mt-3">
      <strong>Payments that arrived after the wallet paid their session</strong>
      <DTable cols={["Student", "Session|mid", "Payment|mid", "What to do", ...(canSettle ? ["|num"] : [])]} rows={open.map((l) => [
        <span key="n">{l.name ?? "—"}<div className="sub2 tnum">{l.number ?? ""}</div></span>,
        <span key="s" className="tnum">{l.session}</span>,
        <span key="p" className="tnum sub2">{l.reference}</span>,
        <span key="w" className="sub2">{latePaymentWords(l)}</span>,
        ...(canSettle ? [(
          <span key="x" className="row row--tight row--right" style={{ flexWrap: "wrap" }}>
            <input className="ctl" style={{ width: 220 }} aria-label={`Note on settling ${l.reference}`} placeholder="Refund reference, ten characters or more"
              value={notes[l.id] ?? ""} onChange={(e) => setNotes({ ...notes, [l.id]: e.target.value })} />
            <Btn kind="primary" aria-label={`Settle ${l.reference}`} disabled={busy || (notes[l.id] ?? "").trim().length < 10} onClick={() => void settle(l)}>Settled</Btn>
          </span>
        )] : []),
      ])} />
      {problem ? <ProblemNotice problem={problem} /> : null}
    </div>
  );
}
