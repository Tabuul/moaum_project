"use client";

/**
 * Fees and payments, and the receipt — proto/part4.html studentFees,
 * studentPay and proto/part4c.html studentReceipt, as drawn — from the
 * Bursary's ledger: the charge computed from the schedule, the references
 * generated here, the receipts issued on confirmation, and what the scheme
 * in force says the position releases.
 */
import { useState } from "react";
import Link from "next/link";
import { type Fees, type MeCore, type Receipt, receiptPurpose, semesterName } from "@/lib/student-portal";
import { type StudentOverpayment, excessWords, overpaymentWords, refundAccountWords } from "@/lib/overpayment";
import { type BankAccountValue, accountDigits, accountProblem, bankToSend, valueFromAccount } from "@/lib/banks";
import { BankAccountFields, useBanks } from "@/components/finance/BankAccountFields";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Two } from "@/components/proto/ui";
import { Modal, Passport } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { PayByCard, RenewReference, naira, onDay, useAct, when } from "./common";
import { SpilloverCard } from "./SpilloverCard";
import { ProblemNotice } from "@/components/ProblemNotice";
import { isTransferPurpose } from "@/lib/transfer-fee";
import { isSummerPurpose } from "@/lib/summer";
import { isSiwesPurpose } from "@/lib/siwes";
import { ownMoneyNote } from "@/lib/wallet-past";

/** V795 (review W26): what the Fees page's own-money note reads of the outstanding fees answer — the student's current session, what it
 *  and the past sessions owe now, its payment window and the Bursar's switch for past sessions */
export interface OwnMoneyFacts { currentSession: string; currentOwed: number; pastOwed: number; windowOpen: boolean; onlinePayment: boolean | null }

/** V528: the student gives the bank account a refund of overpaid fees is paid into — while it awaits approval (and may change it
 *  then), or once after approval when none was given; the database refuses anything else */
function RefundAccountForm({ o, act, busy, holder }: { o: StudentOverpayment; act: ReturnType<typeof useAct>["act"]; busy: string | null; holder: string }) {
  const given = !!o.account_last4;
  const [open, setOpen] = useState(!given);
  const banks = useBanks("/me/banks");   // V533: the bank from the list, the number checked against it
  const [typed, setTyped] = useState<BankAccountValue | null>(null);
  const value = typed ?? valueFromAccount(o.bank_name, o.account_name, banks);
  const problem = accountProblem(value, banks);
  const key = `acct-${o.reference}`;
  if (!open) {
    return <span className="blk"><Btn kind="ghost" size="sm" onClick={() => setOpen(true)}>Change the account</Btn> <span className="sub2">You may change it until the refund is approved.</span></span>;
  }
  return (
    <span className="blk">
      <span className="blk sub2">{given ? "Change the account the refund is paid into." : "Give the bank account the refund should be paid into. It must be in your name."}{o.refund_state === "APPROVED" ? " Once given, it cannot be changed here." : ""}</span>
      <span className="blk" style={{ marginTop: 6 }}><BankAccountFields id={key} value={value} onChange={setTyped} banks={banks} holderName={holder} /></span>
      <span className="row" style={{ flexWrap: "wrap", gap: 8, marginTop: 6 }}>
        <Btn kind="primary" size="sm" disabled={busy !== null || problem !== null}
          onClick={() => void act(key, "POST", `/me/fees/refunds/${encodeURIComponent(o.reference)}/account`, { bank: bankToSend(value), accountName: value.accountName.trim(), accountNumber: accountDigits(value.accountNumber) },
            `Bank account for refund ${o.reference} given by the student`, "Account saved").then((j) => { if (j) { setOpen(false); setTyped(null); } })}>
          {busy === key ? "Saving…" : given ? "Save the new account" : "Save the account"}
        </Btn>
        {given ? <Btn kind="ghost" size="sm" onClick={() => { setOpen(false); setTyped(null); }}>Keep the current one</Btn> : null}
      </span>
    </span>
  );
}

/** V635: an open reference paid from Payment History — whatever it pays for: school fees, the GST fee, a transcript, a hostel bed, a fine */
function PayFromHistory({ reference, amount, purpose }: { reference: string; amount: number; purpose: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn kind="primary" size="sm" onClick={() => setOpen(true)}>Pay</Btn>
      {open ? (
        <Modal title={`Pay ${naira(amount)}`} sub={`${purpose} · reference ${reference}`} onClose={() => setOpen(false)} foot={<Btn kind="ghost" onClick={() => setOpen(false)}>Close</Btn>}>
          <div className="row" style={{ flexWrap: "wrap" }}><PayByCard reference={reference} amount={amount} /></div>
        </Modal>
      ) : null}
    </>
  );
}

export function FeesScreen({ s, fees, paid, ownFacts = null }: { s: MeCore; fees: Fees; paid: string | null; /** V795: the outstanding fees answer's facts for the own-money note */ ownFacts?: OwnMoneyFacts | null }) {
  const { act, busy, problem } = useAct();
  const [now] = useState(() => new Date().getTime());
  const [sel, setSel] = useState<number>(fees.balance);
  // the school-fee reference awaiting payment; the GST fee (V314) has a reference of its own, paid from GST & EPS and offered below,
  // and the inter-departmental transfer fee (V727) one paid from the transfer page, the Summer Semester fees (V735) from the Summer page,
  // the SIWES registration fee (V752) from the SIWES page — none of them a school fee
  const isGst = (purpose: string | null | undefined) => (purpose ?? "").startsWith("GST fee");
  const open = fees.references.find((r) => !r.confirmed_at && new Date(r.expires_at).getTime() > now && r.session === fees.session && !isGst(r.purpose) && !isTransferPurpose(r.purpose) && !isSummerPurpose(r.purpose) && !isSiwesPurpose(r.purpose)) ?? null;
  const openGst = fees.references.find((r) => !r.confirmed_at && new Date(r.expires_at).getTime() > now && r.session === fees.session && isGst(r.purpose)) ?? null;
  const justPaid = paid ? fees.references.find((r) => r.reference === paid) ?? null : null;
  // V361: "no charge" is a charge not yet stated; a ₦0 charge the Bursary stated on purpose is a charge
  const noCharge = fees.stated === false || (fees.stated === undefined && fees.due === 0);
  const w = fees.window ?? null;   // V288: the portal's school-fees window
  // V795: the student's own money on the wallet — said on the current session's page only, from what each part owes now (never this page's
  // balance taken from the total), and never "apply it" to past fees the Bursary settles itself for now
  const own = ownMoneyNote(ownFacts
    ? { walletOwn: fees.walletOwn, currentOwed: ownFacts.currentOwed, pastOwed: ownFacts.pastOwed, windowOpen: ownFacts.windowOpen, onlinePayment: ownFacts.onlinePayment, pageIsCurrent: fees.session === ownFacts.currentSession }
    : { walletOwn: fees.walletOwn, currentOwed: noCharge ? 0 : fees.balance, pastOwed: 0, windowOpen: !w || w.state === "OPEN", pageIsCurrent: fees.session === s.session });
  const whenAt = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "—");
  const canPay = !w || w.state === "OPEN";
  // V451: an open semester whose fees are not yet stated for the student, while another's are — never read as settled
  const unstated = noCharge ? [] : fees.unstatedSemesters ?? [];
  const unstatedWords = unstated.map((n) => semesterName(n).toLowerCase()).join(" and ");
  // V781: school fees paid above the charge and not yet decided — said before the Bursary decides them, and never as "settled" alone
  const above = Number(fees.excessRemaining ?? 0) >= 1;
  const aboveWords = excessWords(fees);
  const askBursary = (subject: string) => `/student/support?office=bursar&subject=${encodeURIComponent(subject)}`;
  return (
    <>
      {justPaid && !justPaid.confirmed_at ? (
        <div className="card"><div className="card__body" style={{ alignItems: "center", textAlign: "center", gap: "var(--s-4)", padding: "var(--s-6) var(--s-5)" }}>
          <div><div className="t-lg b700" style={{ letterSpacing: "-.3px" }}>Confirming your payment</div>
            <p className="sub2" style={{ margin: "6px auto 0", maxWidth: "44ch", lineHeight: 1.55 }}>Reference {justPaid.reference}. This page updates when the payment is confirmed.</p></div>
          <Btn kind="ghost" onClick={() => window.location.reload()}>Check again</Btn>
        </div></div>
      ) : null}
      <div className="grid grid--3">
        <div className="tile"><span className="eyebrow">Session charge</span><span className="n tnum">{noCharge ? "—" : naira(fees.due)}</span><span className="c">{fees.session} · {s.level} Level</span></div>
        <div className="tile"><span className="eyebrow">Paid</span><span className="n tnum ink-green">{naira(fees.paid)}</span><span className="c">{above ? `Settled; ${naira(Number(fees.excessRemaining))} above the charge` : fees.paidInFull && !noCharge ? (unstated.length ? "Settled for what is stated" : "Settled in full") : fees.instalmentsPaid === 1 ? "Instalment 1 of 2" : fees.paid > 0 ? (noCharge ? "Counted once the charge is stated" : "Part paid") : "Nothing yet"}</span></div>
        {above ? (
          <div className="tile"><span className="eyebrow">Paid above the charge</span><span className="n tnum ink-green">{naira(Number(fees.excessRemaining))}</span><span className="c">See below</span></div>
        ) : (
        <div className="tile"><span className="eyebrow">Outstanding</span><span className="n tnum" style={{ color: fees.balance > 0 ? "var(--red-ink)" : "var(--green-ink)" }}>{naira(fees.balance)}</span><span className="c">{noCharge ? "No charge stated yet" : fees.balance > 0 ? "Due this session" : unstated.length ? `${semesterName(unstated[0])} semester not yet stated` : "Cleared"}</span></div>
        )}
      </div>
      {aboveWords ? <Note kind={aboveWords.kind} title={aboveWords.title}>{aboveWords.text}</Note> : null}
      {(fees.overpayments ?? []).map((o) => {
        // V519: school fees paid beyond a session's charge — carried into the next session, or refunded
        const w = overpaymentWords(o);
        const account = refundAccountWords(o);
        return (
          <Note key={o.reference} kind={o.decision === "CARRY" || o.refund_state === "PAID" ? "ok" : "info"} title={w.title}>
            {w.text}
            {/* V528: the bank account the refund is paid into, given here by the student */}
            {account ? <span className="blk">{account}</span> : null}
            {o.decision === "REFUND" && o.account_open ? <RefundAccountForm o={o} act={act} busy={busy} holder={s.name} /> : null}
          </Note>
        );
      })}
      {/* V795: the student's own money on the wallet while any session is owed — it pays earlier sessions' fees too */}
      {own ? <Note kind="info" title={own.title} action={<LinkBtn kind="ghost" size="sm" href="/student/wallet">Wallet page</LinkBtn>}>{own.text}</Note> : null}
      {/* V781: overpaid school fees on the wallet — the student applies them on the Wallet page, and pays only the rest (an older answer) */}
      {fees.walletOwn == null && Number(fees.walletOverpaid ?? 0) > 0 && !noCharge && fees.balance > 0 ? (
        <Note kind="info" title={`${naira(Number(fees.walletOverpaid))} of overpaid school fees is on your wallet`} action={<LinkBtn kind="ghost" size="sm" href="/student/wallet">Wallet page</LinkBtn>}>
          Apply it to these fees on the Wallet page{w && w.state !== "OPEN" ? " when payment opens" : ""}; you pay only the rest.
        </Note>
      ) : null}
      {unstated.length ? (
        <Note kind="info" title={`Your ${unstatedWords} semester school fees for ${fees.session} are not yet stated`}>
          What is shown covers what the Bursary has stated so far; nothing here pays for the {unstatedWords} semester. The Bursary is told when a student&rsquo;s fees are missing, and the charge appears here once it is stated. If it is still not here in a few days, <Link href={askBursary(`${semesterName(unstated[0])} semester school fees for ${fees.session} not stated`)}>ask the Bursary</Link>.
        </Note>
      ) : null}
      {/* V651: a postgraduate student's stage and fresh/returning — the fee lines read by them */}
      {fees.pg ? (
        <Note kind={fees.pg.beyond || fees.pg.recommendation === "RESTART_REQUIRED" ? "bad" : "info"}
          title={`Postgraduate fees, ${fees.session}: ${fees.pg.stage_label ?? (fees.pg.beyond ? "past the maximum period" : "stage not set")}${fees.pg.category ? ` · ${fees.pg.category === "FRESH" ? "Fresh" : "Returning"}` : ""}`}>
          {fees.pg.qualification_label ?? "Postgraduate"}, cycle {fees.pg.cycle_no}{fees.pg.start_session ? ` from ${fees.pg.start_session}` : ""}. Your school fees are the Postgraduate School&rsquo;s for this stage{fees.pg.category ? ` and for ${fees.pg.category === "FRESH" ? "fresh" : "returning"} students` : ""}{fees.pg.official ? "" : " (the stage is read from the calendar until the School records it)"}.
          {fees.pg.beyond || fees.pg.recommendation === "RESTART_REQUIRED" ? " Your programme has passed its maximum period: ask the Postgraduate School about a restart." : ""}
        </Note>
      ) : null}
      {/* V637: a spillover student's fees by semester — the SP year, each semester's fee, the carry-overs, what is owed and paid */}
      {fees.spillover ? <SpilloverCard sp={fees.spillover} /> : null}
      {/* V616: a spillover student is charged a semester's fees only when they register a course in it */}
      {fees.spilloverBySemester && !fees.spillover && !noCharge ? (
        <Note kind="info" title="In spillover, you pay for the semesters you register">
          A semester&rsquo;s school fees are charged to you when you register a course in that semester, and the whole-session items the first time you register. {fees.due > 0 ? "What is shown is for the semesters you have registered so far." : "Nothing is charged until you register a course; the charge then appears here, and the registration is submitted once it is paid."}
        </Note>
      ) : null}
      {noCharge ? (
        <Note kind="info" title={`Your school fees for ${fees.session} are not yet stated`}>The Bursary has not yet stated the school fees for your programme, level and entry mode, so there is nothing to pay yet; the Bursary is told when a student&rsquo;s fees are missing. Your charge appears here once it is stated, and course registration opens once it is paid. If it is still not here in a few days, <Link href={askBursary(`School fees for ${fees.session} not stated`)}>ask the Bursary</Link>.{fees.sessions.filter((x) => x !== fees.session).length ? <span className="blk">A charge is stated for {fees.sessions.filter((x) => x !== fees.session).map((x, i) => <span key={x}>{i ? ", " : ""}<Link href={`/student/fees?session=${encodeURIComponent(x)}`}>{x}</Link></span>)} &mdash; open it to pay.</span> : null}</Note>
      ) : fees.schemeProblem ? (
        <Note kind="info" title="What a payment releases is not yet stated">{fees.schemeProblem}</Note>
      ) : fees.clearsRegistration ? (
        <Note kind="ok" title="Payment confirmed">{fees.paidInFull ? "Proceed and register your semester courses." : `Proceed and register your semester courses. ${naira(fees.balance)} of the session's charge still remains.`}</Note>
      ) : (
        <Note kind="bad" title="Course registration waits on this semester’s school fees">{fees.hasArrears ? "Arrears from an earlier session stand against you, and block everything while they do." : "Course registration for a semester opens once that semester’s school fees are paid in full; the examination waits on the session paid in full."}</Note>
      )}
      {justPaid && justPaid.confirmed_at && isGst(justPaid.purpose) ? (
        <Note kind="ok" title="GST fee payment confirmed">Reference {justPaid.reference} confirmed. It covers GST and EPS; register your GST/EPS courses on Course registration.</Note>
      ) : null}
      {openGst ? (
        <Panel title="GST fee awaiting payment" right={<LinkBtn kind="ghost" size="sm" href={`/student/gst?session=${encodeURIComponent(fees.session)}`}>GST &amp; EPS</LinkBtn>}>
          <PBody>
            <div className="sub2">Reference <b className="tnum">{openGst.reference}</b> · {naira(openGst.amount)} · expires {when(openGst.expires_at)}. Separate from school fees; covers GST and EPS.</div>
            <div className="row mt-2"><PayByCard reference={openGst.reference} amount={Number(openGst.amount)} /></div>
          </PBody>
        </Panel>
      ) : null}
      <Panel title="The charge" right={fees.session}>
        <DTable cols={["Item", "Amount|num"]} rows={[
          ...fees.charges.map((c) => [<span key="i">{c.item}</span>, <span className="tnum" key="a">{naira(c.amount)}</span>]),
          [<strong key="t">Total</strong>, <strong className="tnum t-md" key="a">{naira(fees.due)}</strong>],
        ]} />
      </Panel>
      <div id="pay" />
      {!noCharge && fees.balance > 0 ? (
        <Panel title="Pay" right="Against a reference this portal generates">
          <PBody>
            {w && w.state !== "OPEN" ? (
              <Note kind="bad" title={w.state === "SCHEDULED" ? "School fees payment is not yet open" : "SCHOOL FEES PAYMENT IS CURRENTLY CLOSED"}>
                {w.state === "SCHEDULED" ? (
                  <>
                    {`Payment for ${fees.session} opens on ${whenAt(w.opens_at)}.`}
                    {w.opens_at || w.closes_at ? <span className="blk">Payment window: {w.opens_at ? whenAt(w.opens_at) : "—"} – {w.closes_at ? whenAt(w.closes_at) : "no closing date"}{w.late_until ? ` · late payment until ${whenAt(w.late_until)}` : ""}.</span> : null}
                    {w.reason ? <span className="blk">{w.reason}</span> : null}
                    <span className="blk">Check again when the window opens.</span>
                  </>
                ) : (
                  // V466: closed or on hold, the student reads the Director of ICT's closure message alone, paragraph by paragraph
                  // (the portal's own words until one is written)
                  (w.message?.trim() || "The University has not currently opened the payment portal; please check again when it is reopened. A reference already generated is still paid and confirmed.")
                    .split(/\n\s*\n/).map((p, i) => <span key={i} className="blk" style={{ whiteSpace: "pre-line" }}>{p.trim()}</span>)
                )}
              </Note>
            ) : null}
            {w && w.state === "OPEN" && w.phase === "LATE" ? (
              <Note kind="info" title="LATE PAYMENT PERIOD">The normal window closed on {whenAt(w.closes_at)}; payment is accepted until {whenAt(w.late_until)}{w.late_fee_enabled ? ", and the late payment fee the Bursar stated is in your charge above" : ""}.</Note>
            ) : null}
            {open ? (
              <>
                <div className="eyebrow">Reference</div>
                <div className="tnum b700" style={{ fontSize: "var(--t-2xl)", letterSpacing: ".5px" }}>{open.reference}</div>
                <div className="sub2">{naira(open.amount)} · expires {when(open.expires_at)}. Pay with this reference only: at a bank branch, by transfer, or by card below.</div>
                <div className="row mt-2"><PayByCard reference={open.reference} amount={Number(open.amount)} /></div>
              </>
            ) : (
              (() => {
                const first = fees.firstSemesterOutstanding;
                const second = fees.secondSemesterOutstanding;
                // payments are cumulative: the first semester must clear before the second.
                // Offer the instalment that is due now, and always the whole session.
                const opts: { key: string; label: string; amount: number }[] = [];
                if (first > 0 && second > 0) {
                  opts.push({ key: "first", label: "First semester", amount: first });
                  opts.push({ key: "full", label: "Full session · both semesters", amount: fees.balance });
                } else if (first > 0) {
                  // no distinct second-semester portion: the first semester is the whole charge
                  opts.push({ key: "first", label: "First semester", amount: fees.balance });
                } else {
                  // the first semester is settled; what remains is the second semester
                  opts.push({ key: "second", label: "Second semester", amount: fees.balance });
                }
                const chosen = opts.find((o) => o.amount === sel) ?? opts[0];
                return (
                  <>
                    <div className="sub2">{opts.length > 1
                      ? "Pay this semester, or the whole session at once. Pick one, then generate the reference."
                      : "Pay the outstanding school fees. Generate the reference, then pay against it."}</div>
                    <div className="row">
                      {opts.map((o) => (
                        <Btn key={o.key} kind={chosen.key === o.key ? "primary" : "ghost"} disabled={busy !== null} onClick={() => setSel(o.amount)}>{o.label} · {naira(o.amount)}</Btn>
                      ))}
                    </div>
                    <div className="row">
                      <Btn kind="primary" disabled={busy !== null || !canPay} onClick={() => void act("ref", "POST", "/me/fees/references", { session: fees.session, amount: chosen.amount }, `Fee reference generated by the student for ${fees.session}`)}>{busy === "ref" ? "Generating…" : `Generate a reference for ${naira(chosen.amount)}`}</Btn>
                    </div>
                  </>
                );
              })()
            )}
            {problem ? <ProblemNotice problem={problem} /> : null}
          </PBody>
        </Panel>
      ) : null}
      <Panel title="Payment History" right={fees.references.length ? `${fees.references.length}` : "none yet"}>
        <DTable cols={["S/N|num", "Reference", "Purpose", "Programme type", "Session", "Amount|num", "Status", "|num"]} rows={fees.references.map((r, i) => [
          <span className="tnum sub2" key="sn">{i + 1}</span>,
          <span className="tnum t-xs ink-muted" key="r" style={{ letterSpacing: "-.2px" }}>{r.reference}</span>,
          <Two key="p" a={isSiwesPurpose(r.purpose) ? "SIWES registration fee" : r.purpose_label ?? r.purpose} b={r.confirmed_at ? `${r.purpose} · confirmed ${when(r.confirmed_at)} · ${r.channel}` : `${r.purpose} · generated ${when(r.generated_at)}`} />,
          <span key="pt">{r.programme_type_label ?? "—"}</span>,
          <span className="tnum" key="ss">{r.session}</span>,
          <span className="tnum" key="a">{naira(r.amount)}</span>,
          r.archived ? <Pil kind="warn" key="s">Under review</Pil> : r.confirmed_at ? <Pil kind="ok" key="s">Paid</Pil> : new Date(r.expires_at).getTime() > now ? <Pil kind="info" key="s">Awaiting confirmation</Pil> : <Pil kind="grey" key="s">Expired</Pil>,
          // V635: a paid reference has its receipt; an open one is paid here; an expired one is regenerated here and then paid
          // V670: a payment archived for review has no receipt until the Bursary verifies it
          r.archived ? <span key="x" className="sub2">With the Bursary</span>
            : r.receipt_no ? <LinkBtn key="x" kind="ghost" href={`/student/receipt/${encodeURIComponent(r.reference)}`}>Receipt</LinkBtn>
            : r.confirmed_at ? <span key="x" />
            // V727: a transfer reference is never paid from here — the transfer page reads the balance owed now and pays the reference open for
            // it (one drawn for another figure is closed by the server); an expired one is replaced there
            : isTransferPurpose(r.purpose) ? <LinkBtn key="x" kind="ghost" href="/student/transfer">{new Date(r.expires_at).getTime() > now ? "Pay on the transfer page" : "Transfer"}</LinkBtn>
            // V735: nor a Summer reference — the Summer page reads what is owed now and pays the reference open for exactly that
            : isSummerPurpose(r.purpose) ? <LinkBtn key="x" kind="ghost" href={`/student/summer?session=${encodeURIComponent(r.session)}`}>{new Date(r.expires_at).getTime() > now ? "Pay on the Summer page" : "Summer Semester"}</LinkBtn>
            // V752: nor a SIWES reference — the SIWES page pays the one reference open for the fee, and draws a new one when it expired
            : isSiwesPurpose(r.purpose) ? <LinkBtn key="x" kind="ghost" href={`/student/siwes?session=${encodeURIComponent(r.session)}`}>{new Date(r.expires_at).getTime() > now ? "Pay on the SIWES page" : "SIWES"}</LinkBtn>
            : new Date(r.expires_at).getTime() > now ? <PayFromHistory key="x" reference={r.reference} amount={Number(r.amount)} purpose={r.purpose_label ?? r.purpose} />
            // Oct 2026: an expired GST reference is paid from GST & EPS, which says whether the fee is still owed and why
            : r.purpose.startsWith("GST fee ") ? <LinkBtn key="x" kind="ghost" href={`/student/gst?session=${encodeURIComponent(r.session)}`}>GST &amp; EPS</LinkBtn>
            : <RenewReference key="x" reference={r.reference} kind="ghost" />,
        ])} />
        {!fees.references.length ? <PBody><div className="sub2">No payments yet.</div></PBody> : null}
      </Panel>
      {fees.sessions.some((x) => x !== fees.session) ? (
        <div className="sub2">Sessions with a charge: {fees.sessions.map((x) => <Link key={x} href={`/student/fees?session=${encodeURIComponent(x)}`} style={{ marginRight: "var(--s-2)" }}>{x}</Link>)}</div>
      ) : null}
    </>
  );
}

export function ReceiptScreen({ r, qr, verifyUrl, token, photoSrc, staff }: { r: Receipt; qr?: string | null; verifyUrl?: string | null; token?: string | null; photoSrc?: string | null;
  /** the full record's receipt window (Student 360°): the same receipt, its own Print, PDF and Close beneath it */
  staff?: boolean }) {
  if (!r.confirmed_at) {
    return <Note kind="info" title="This payment is not confirmed yet">A receipt is issued the moment the Bursary or the gateway confirms it. Reference {r.reference}.</Note>;
  }
  return (
    <>
      <Note kind="ok" title={`Payment confirmed on ${onDay(r.confirmed_at)}`} />
      <div className="doc" style={{ maxWidth: 660 }}>
        <div className="doc__head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/crest.png" alt="University crest" style={{ width: 46, height: 48, objectFit: "contain" }} />
          <div className="u">REV. FR. MOSES ORSHIO ADASU<br />UNIVERSITY, MAKURDI</div>
          <div className="eyebrow">Official Payment Receipt</div>
        </div>
        <div className="row row--between" style={{ gap: "var(--s-5)", marginBottom: "var(--s-5)" }}>
          <div className="kv"><span className="k">Receipt number</span><span className="v tnum">{r.receipt_no}</span></div>
          <div className="kv"><span className="k">Date</span><span className="v tnum">{onDay(r.confirmed_at)}</span></div>
        </div>
        <div className="row row--top" style={{ gap: "var(--s-6)", marginBottom: "var(--s-5)" }}>
          <Passport w={62} h={77} radius={3} src={photoSrc ?? null} />
          <div className="kv"><span className="k">Received from</span><span className="v">{r.name}</span></div>
          <div className="kv"><span className="k">Matriculation number</span><span className="v tnum">{r.matricNo}</span></div>
          <div className="kv"><span className="k">Programme</span><span className="v">{r.programme} · {r.level} Level</span></div>
          <div className="kv"><span className="k">Session</span><span className="v tnum">{r.session}</span></div>
          {r.term ? <div className="kv"><span className="k">Semester</span><span className="v">{r.term}</span></div> : null}
          {r.programme_type_label ? <div className="kv"><span className="k">Programme type</span><span className="v">{r.programme_type_label}</span></div> : null}
        </div>
        <div className="tablewrap" tabIndex={0}><table className="tbl--data" style={{ minWidth: 400 }}>
          <thead><tr><th style={{ background: "var(--chrome)", color: "var(--surface)" }}>Being payment for</th><th className="num" style={{ background: "var(--chrome)", color: "var(--surface)" }}>Amount</th></tr></thead>
          <tbody>
            <tr><td>{receiptPurpose(r.purpose)}<div className="sub2 tnum">Against reference {r.reference}</div>
              {r.correction_ref ? <div className="sub2">Allocation corrected by the Bursary ({r.correction_ref}): first applied to {receiptPurpose(r.correction_from ?? "")} ({r.correction_from_session}). The same payment — not paid twice.</div> : null}</td><td className="num tnum b600">{naira(r.amount)}</td></tr>
            <tr style={{ background: "var(--bg)" }}><td className="b700">TOTAL RECEIVED</td><td className="num tnum b700 t-md">{naira(r.amount)}</td></tr>
          </tbody>
        </table></div>
        <div className="row" style={{ gap: "var(--s-6)", margin: "var(--s-5) 0" }}>
          <div className="kv"><span className="k">Channel</span><span className="v">{r.channel}</span></div>
          <div className="kv"><span className="k">Gateway or teller reference</span><span className="v tnum">{r.gateway_reference ?? r.note ?? "—"}</span></div>
          {r.purpose_label ? <div className="kv"><span className="k">Payment purpose</span><span className="v">{r.purpose_label}</span></div> : null}
          {r.responsible_office_label ? <div className="kv"><span className="k">Responsible office</span><span className="v">{r.responsible_office_label}</span></div> : null}
        </div>
        <div className="row" style={{ gap: "var(--s-4)", paddingTop: 6, borderTop: "1px solid var(--line-2)" }}>
          <div className="kv grow" style={{ minWidth: 200 }}><span className="k">Verification</span><span className="v tnum">{r.receipt_no}</span><span className="sub2">Scan the QR code or use the check code to verify this receipt.{token ? ` Check code ${token}.` : ""}</span>
            {verifyUrl ? <a href={verifyUrl} target="_blank" rel="noopener" className="sub2 ink-chrome">Open the verification page</a> : null}</div>
          {qr ? (
            <div style={{ textAlign: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Scan to verify this receipt" style={{ width: 108, height: 108, display: "block" }} />
              <span className="sub2" style={{ fontSize: 10, letterSpacing: ".08em" }}>SCAN TO VERIFY</span>
            </div>
          ) : null}
        </div>
      </div>
      {staff ? null : (
        <div className="row">
          <a href={`/student/receipt/${encodeURIComponent(r.reference)}/pdf`} target="_blank" rel="noopener" className="btn btn--primary">Download PDF</a>
          <LinkBtn kind="ghost" size="md" href="/student/fees">Back to payments</LinkBtn>
        </div>
      )}
    </>
  );
}
