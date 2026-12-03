"use client";
/**
 * V720: every outstanding school fee of the student's record on the dashboard and the fees page — each past session and semester as
 * the Bursary's historical engine assesses it, the current session as the fees position reads it — with a summary, a status and a
 * Pay now. A past session is paid through the historical door (any student, up to the balance; a session's payments settle its
 * first semester first): one Pay now on its first owed period, for that period or the whole session (V723); the current session
 * through the fees page's own, a Pay now a semester. Each open reference is shown on the row the server attached it to, never one
 * session-wide (V723). The button is disabled while a reference is being made.
 * V795: "Use my wallet" beside Pay now on the first owed row of a session, for what the server says one press would apply (a past
 * session through the historical door, the current one through the wallet's own Apply); the card says when the wallet may pay.
 */
import { useState } from "react";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { ProblemNotice } from "@/components/ProblemNotice";
import { brandedPrint, brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { BREAKDOWN_HEAD, STATUS_WORDS, attentionRows, breakdownRows, expiresWords, naira, num, payWords, sessionPayWords, settledRows, summaryWords, type OutstandingFees as Data, type OutstandingRow } from "@/lib/outstanding-fees";
import { appliedWords, refreshOnRefusal, walletBlockWords, walletUseAmount, walletUseWords, type Applied } from "@/lib/wallet-past";
import { PayByCard, useAct } from "./common";

function Row({ r, d, busy, onPay, onWallet }: { r: OutstandingRow; d: Data; busy: boolean; onPay: (r: OutstandingRow, amount?: number) => void; onWallet: (r: OutstandingRow, amount: number) => void }) {
  const words = STATUS_WORDS[r.status] ?? [r.status, "grey" as const];
  const pay = payWords(r, d);
  const whole = sessionPayWords(r);
  // V795: the wallet on the session's first owed row, for what one press would apply; or why the wallet cannot pay it now
  const wallet = walletUseAmount(r, d);
  const walletWords = walletUseWords(wallet);
  const walletBlock = walletWords ? null : walletBlockWords(r, d);
  const walletAct = walletWords ? <Btn kind="secondary" size="sm" disabled={busy} onClick={() => onWallet(r, wallet)}>{walletWords}</Btn> : walletBlock ? <span className="sub2">{walletBlock}</span> : null;
  // V723: the reference shown is the row's own, as the server attached it — never one session-wide
  const open = r.reference ? { reference: r.reference.reference, amount: num(r.reference.amount) } : null;
  return (
    <div className="of-row" style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1.3fr) minmax(110px, 1fr) minmax(90px, 1fr) minmax(90px, 1fr) minmax(100px, 1fr) minmax(120px, 1fr) minmax(150px, 1.2fr)", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--line-2)" }}>
      <div><b className="tnum">{r.session}</b><div className="sub2">{r.period}{r.level ? ` · ${r.level} Level` : ""}{r.kind === "CURRENT" ? " · this session" : ""}</div></div>
      <div className="sub2">{r.description}</div>
      <div className="tnum">{r.due == null ? "—" : naira(r.due)}</div>
      <div className="tnum">{naira(r.paid)}</div>
      <div className={`tnum${num(r.balance) > 0 ? " b700" : ""}`}>{r.balance == null ? "—" : naira(r.balance)}</div>
      <div><Pil kind={words[1]}>{words[0]}</Pil>{r.review ? <div className="sub2">Payment under review</div> : null}</div>
      <div>
        {open ? (
          <div className="stack" style={{ gap: 4 }}>
            <div className="sub2 tnum">{open.reference}{r.reference?.expires_at ? ` · ${expiresWords(r.reference.expires_at)}` : ""}</div>
            <PayByCard reference={open.reference} amount={open.amount} />
            {walletAct}
          </div>
        ) : r.payable && pay ? (
          <div className="stack" style={{ gap: 4 }}>
            <Btn kind="urgent" size="sm" disabled={busy} onClick={() => onPay(r)}>{busy ? "Generating…" : `Pay now · ${naira(r.payAmount ?? r.balance)}`}</Btn>
            {whole ? <Btn kind="ghost" size="sm" disabled={busy} onClick={() => onPay(r, num(r.sessionBalance))}>{whole}</Btn> : null}
            {walletAct}
          </div>
        ) : pay || walletAct ? <div className="stack" style={{ gap: 4 }}>{pay ? <span className="sub2">{pay}</span> : null}{walletAct}</div> : null}
      </div>
    </div>
  );
}

export function OutstandingFeesCard({ data: initial, compact = false, generatedBy = null }: { data: Data; compact?: boolean; generatedBy?: string | null }) {
  const [data, setData] = useState(initial);
  const [made, setMade] = useState<{ session: string; reference: string; amount: number } | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [used, setUsed] = useState<string | null>(null);
  const { act, busy, problem } = useAct();
  // V723: the server's read is the truth — a refresh from another panel (the fees page's historical form, a payment by card) replaces
  // what the card holds (state adjusted as the prop changes, the React way)
  const [seen, setSeen] = useState(initial);
  if (initial !== seen) {
    setSeen(initial);
    setData(initial);
    // the note on the reference just made stays while the refreshed rows still carry it
    if (made && !initial.rows.some((r) => r.reference?.reference === made.reference)) setMade(null);
  }
  const owed = attentionRows(data.rows);
  const settled = settledRows(data.rows);
  const total = num(data.summary.outstanding);

  async function pay(r: OutstandingRow, chosen?: number) {
    const amount = chosen ?? num(r.payAmount ?? r.balance);
    // V795 (review W6): the wallet may have paid the session a moment before (HFA_NOTHING_OWED): the card is read again
    const j = await act(`pay:${r.session}:${r.semester ?? 0}`, "POST", "/me/outstanding-fees/references", { session: r.session, amount },
      `Outstanding school fees reference for ${r.session}${r.semester ? ` semester ${r.semester}` : ""}`, "", { refreshOn: refreshOnRefusal });
    if (j && typeof j.reference === "string") {
      setMade({ session: r.session, reference: j.reference, amount });
      if (Array.isArray(j.rows) && j.summary) setData(j as unknown as Data);
    }
  }

  // V795: the wallet on a session — the server routes a past session to the historical door and this session to the wallet's own Apply
  async function payByWallet(r: OutstandingRow, amount: number) {
    if (!window.confirm(`Apply ${naira(amount)} of your wallet to your ${r.session} school fees?\n\nIt is recorded as a payment of that session's fees, with a receipt on your Fees page, and is not undone from here.`)) return;
    // a refusal that means the figures moved (the automatic use ran, another tab paid) reads the card again, so the next press is true
    const j = await act(`wallet:${r.session}`, "POST", "/me/outstanding-fees/wallet", { session: r.session, amount }, `Wallet applied to the ${r.session} school fees`, "",
      { refreshOn: refreshOnRefusal });
    if (j) {
      setUsed(j.applied ? appliedWords(j.applied as Applied) : `${naira(amount)} applied to your ${r.session} school fees.`);
      if (Array.isArray(j.rows) && j.summary) setData(j as unknown as Data);
    }
  }
  const walletMay = num(data.wallet?.total);

  if (!owed.length && !settled.length) return null;
  const head = (
    <div className="of-row sub2" style={{ display: "grid", gridTemplateColumns: "minmax(140px, 1.3fr) minmax(110px, 1fr) minmax(90px, 1fr) minmax(90px, 1fr) minmax(100px, 1fr) minmax(120px, 1fr) minmax(150px, 1.2fr)", gap: 8, padding: "4px 0", borderBottom: "1px solid var(--line)" }}>
      <div>Session · period</div><div>Fee</div><div>Due</div><div>Paid</div><div>Balance</div><div>Status</div><div>Action</div>
    </div>
  );
  const serial = () => docSerial("OSF");
  const meta = (): [string, string][] => [["Current session", data.session], ["Outstanding", naira(total)], ["Sessions owed", String(data.summary.sessions)]];

  return (
    <Panel title="Outstanding school fees" right={<span className="row row--inline row--tight">
      {!compact ? <>
        <Btn kind="ghost" size="sm" onClick={async () => downloadBlob(await brandedXlsx("Outstanding School Fees", BREAKDOWN_HEAD, breakdownRows(data.rows), { sheetName: "Outstanding fees", serial: serial(), meta: meta() }), "outstanding-school-fees.xlsx")}>Excel</Btn>
        <Btn kind="ghost" size="sm" onClick={() => brandedPrint("Outstanding School Fees", "Every session and semester of the record: due, paid, outstanding", BREAKDOWN_HEAD, breakdownRows(data.rows), serial(), { meta: meta(), generatedBy: generatedBy ?? undefined })}>PDF</Btn>
      </> : null}
      {compact ? <LinkBtn kind="ghost" href="/student/fees">View payment breakdown</LinkBtn> : null}
    </span>}>
      <PBody>
        <Note kind={total > 0 ? "bad" : "ok"} title={total > 0 ? `${naira(total)} outstanding` : "No outstanding school fees"}
          action={total > 0 && walletMay >= 0.01 ? <LinkBtn kind="ghost" size="sm" href="/student/wallet">Wallet page</LinkBtn> : undefined}>
          {summaryWords(data)}{" "}
          {data.graduated ? "Your academic status does not change because of a balance; the Bursary clears you financially once every session is settled." : total > 0 ? "A past session is paid here at any time; this session's school fees follow its payment window." : null}
          {data.unassessedBefore && data.assessedFrom ? ` Sessions before ${data.assessedFrom} are not yet assessed by the Bursary and are not listed.` : null}
          {total > 0 && walletMay >= 0.01 ? ` Your wallet may pay up to ${naira(walletMay)} of it: press Use my wallet on a session, or apply it to every session, oldest first, on your wallet page.` : null}
        </Note>
        {used ? <Note kind="ok" title={used}>On the record; the receipt is on your Fees page.</Note> : null}
        <Tiles items={[
          ["Outstanding", naira(total), total > 0 ? "var(--red-ink)" : "var(--green-ink)", `${data.summary.items} fee item${data.summary.items === 1 ? "" : "s"}`],
          ["Sessions owed", String(data.summary.sessions), null, `${data.summary.periods} fee period${data.summary.periods === 1 ? "" : "s"}`],
          ["Paid on record", naira(data.summary.paid), null, "School fees confirmed"],
          ["Awaiting payment", naira(data.summary.pending), num(data.summary.pending) > 0 ? "var(--amber-ink)" : null, num(data.summary.pending) > 0 ? "A reference started, not yet confirmed" : "No payment started"],
        ]} />
        {owed.length ? (
          <div className="mt-2" style={{ overflowX: "auto" }}>
            {head}
            {owed.map((r) => <Row key={`${r.session}-${r.semester ?? 0}-${r.kind}`} r={r} d={data} busy={busy !== null} onPay={pay} onWallet={payByWallet} />)}
          </div>
        ) : null}
        {made ? <div className="sub2 mt-2">Reference <b className="tnum">{made.reference}</b> for {made.session} · {naira(made.amount)}: pay by card now, or at a bank with this reference within 24 hours. A session&rsquo;s payments settle its first semester first.</div> : null}
        {problem ? <ProblemNotice problem={problem} /> : null}
        {settled.length && !compact ? (
          <div className="mt-2">
            <Btn kind="ghost" size="sm" onClick={() => setShowSettled((v) => !v)}>{showSettled ? "Hide settled periods" : `Show ${settled.length} settled period${settled.length === 1 ? "" : "s"}`}</Btn>
            {showSettled ? <div className="mt-1" style={{ overflowX: "auto" }}>{head}{settled.map((r) => <Row key={`${r.session}-${r.semester ?? 0}-${r.kind}-s`} r={r} d={data} busy={false} onPay={pay} onWallet={payByWallet} />)}</div> : null}
          </div>
        ) : null}
      </PBody>
    </Panel>
  );
}
