"use client";

/** studentWallet — proto/part37.html: every naira to its source (V033, V079, V327). The balance by source — NELFUND available, used,
 *  reserved and refundable; a scholarship or sponsor; the student's own money — the session's fees and what is outstanding, a top-up
 *  only for the shortfall the server itself works out, the statement, applying the wallet to the invoice, and — once the fees are
 *  settled — a refund of the Fund's money that arrived after they were paid, or of the student's own leftover; never a grant.
 *  V795: the fees owed from earlier sessions (the historical account), each with what the wallet may pay it and an Apply, oldest first,
 *  and Apply to all; the student's own money pays any session, NELFUND and a grant only their own, and the page says so.
 *  V795 review: the current session's Apply offers and reports only what the wallet may pay this session; a page session on the
 *  historical account (a graduate's award session) is paid among the rows, never counted twice; a refusal after the figures moved
 *  reads the page again; the automatic use is promised only where it would apply; the refund's arrears say what the page can do. */
import { useState } from "react";
import { topupWord, type RefundSource, type SourceBalance, type StudentWallet } from "@/lib/wallet";
import { applyAllResultWords, applyAllWords, appliedWords, arrearsAction, autoWords, blockDetail, currentApply, currentAppliedWords, heldSources, notForPastWords, oldestFirst, owedTile,
  pastApplyAmount, pastPanelTitle, pastRowWords, refreshOnRefusal, refundTitle, splitWords, walletCases, type Applied } from "@/lib/wallet-past";
import { Btn, KvGrid, LinkBtn, Note, Panel, PBody, Pil, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { brandedPrint } from "@/lib/exportbrand";
import { naira, onDay, PayByCard, useAct } from "../common";
import { BankAccountFields, useBanks } from "@/components/finance/BankAccountFields";
import { type BankAccountValue, EMPTY_ACCOUNT, accountDigits, accountProblem, bankToSend } from "@/lib/banks";

const KIND: Record<string, [string, "ok" | "info" | "bad" | "grey"]> = { CREDIT: ["Credit", "ok"], TOPUP: ["Top-up", "ok"], APPLIED: ["Applied to fees", "info"], REVERSED: ["Reversed to source", "bad"], REFUND: ["Refunded to you", "grey"] };
const NATURE: Record<string, [string, "ok" | "info" | "grey"]> = { LOAN: ["Loan", "info"], GRANT: ["Grant", "ok"], SELF: ["Own money", "grey"], UNKNOWN: ["Unattributed", "grey"] };
const ORIGIN: Record<string, string> = { OLD_PORTAL: "Old portal", REMITTANCE: "The Fund's remittance", GATEWAY: "Paid by you", BURSARY: "Credited by the Bursary", WALLET: "" };

export function Wallet({ w, holder }: { w: StudentWallet; holder?: string | null }) {
  const { act, busy, problem } = useAct();
  const [topupRef, setTopupRef] = useState<{ reference: string; amount: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [wd, setWd] = useState({ amount: "", source: "" });
  // V534: the student's own account, the bank from the list and the number checked against it as it is typed
  const banks = useBanks("/me/banks");
  const [acct, setAcct] = useState<BankAccountValue>(EMPTY_ACCOUNT);
  const owed = Number(w.position.balance);
  const bal = Number(w.balance);
  // V714: what the wallet owes, and a reference to pay it (one still open, or one asked for here)
  const owes = Math.max(Number(w.owed?.owed ?? (bal < 0 ? -bal : 0)), 0);
  const [owedRef, setOwedRef] = useState<{ reference: string; amount: number } | null>(
    w.owed?.reference ? { reference: w.owed.reference, amount: Number(w.owed.amount ?? owes) } : null);
  const t = w.topup;
  const elig = w.eligibility;
  const wdl = w.withdrawal;
  const st = w.status;
  const by = (code: string): SourceBalance | undefined => w.balances.find((b) => b.source_code === code);
  const nelfund = by("NELFUND");
  const grants = w.balances.filter((b) => b.nature === "GRANT");
  const own = by("SELF");
  const nelRefundable = Number(elig.nelfund_refundable ?? 0);
  const selfRefundable = Number(elig.self_refundable ?? 0);
  // V781: what each source may be refunded now (the Fund's money, the student's own top-up, overpaid school fees); the refund is asked of
  // one of them and capped at that one's figure — never the sum of several. An older answer without the list reads the two figures as before.
  const choices: RefundSource[] = elig.sources ?? [
    ...(nelRefundable > 0 ? [{ code: "NELFUND", name: "NELFUND", nature: "LOAN", refundable: nelRefundable }] : []),
    ...(selfRefundable > 0 ? [{ code: "SELF", name: "My own money", nature: "SELF", refundable: selfRefundable }] : []),
  ];
  const refundSource = choices.find((c) => c.code === wd.source)?.code ?? choices[0]?.code ?? "";
  const refundCap = Number(choices.find((c) => c.code === refundSource)?.refundable ?? 0);
  // a source in words: the name the wallet holds it under, never its code
  const sourceName = (code: string | null | undefined) => (code ? w.balances.find((b) => b.source_code === code)?.source_name ?? choices.find((c) => c.code === code)?.name ?? code : "funding");
  const refundOf = refundSource === "NELFUND" ? "the Fund's money" : refundSource === "OVERPAID" ? "your overpaid school fees" : refundSource === "SELF" ? "your own money" : sourceName(refundSource);
  const overpaid = Number(w.overpaid ?? 0);
  const keptBack = Number(w.overpaidKeptBack ?? 0);
  // V795 (review W7, W13): the current session's Apply pays what the wallet may pay this session (finance.wallet_usable), never the whole
  // balance; a page session on the historical account has none (it is paid among the rows below)
  const cur = currentApply(w);
  const canApply = cur.can;
  // V795: the past sessions owed on the historical account, oldest first, each with what the wallet may pay it now
  const pf = w.pastFees ?? null;
  const pastRows = oldestFirst(pf?.sessions ?? []);
  const pastOwed = Number(pf?.owed ?? 0);
  const cases = walletCases(cur.owed, pf);
  const tile = owedTile(owed, cur.onAccount, pastRows, w.session);
  const pastTitle = pastPanelTitle(pastRows, w.session);
  const anyPress = pastRows.some((r) => pastApplyAmount(r) > 0);
  const allWords = applyAllWords(pastRows, w.session, cur.owed, canApply, cases.current ? null : pf?.usable);
  const notForPast = notForPastWords(pf?.notForPast, w.balances);
  const arrears = arrearsAction(elig, pastRows, w.balance);
  const [allSaid, setAllSaid] = useState<{ ok: boolean; title: string; text: string } | null>(null);

  async function applyPast(session: string, amount: number) {
    if (!window.confirm(`Apply ${naira(amount)} of your wallet to your ${session} school fees?\n\nIt is recorded as a payment of that session's fees, with a receipt on your Fees page, and is not undone from here.`)) return;
    // a refusal that means the figures moved (the automatic use ran, another tab paid) reads the page again, so the next press is true
    const r = await act(`past:${session}`, "POST", "/me/outstanding-fees/wallet", { session, amount }, `Wallet applied to the ${session} outstanding school fees`, "", { refreshOn: refreshOnRefusal });
    if (r) { setAllSaid(null); setSaid(r.applied ? appliedWords(r.applied as Applied) : `${naira(amount)} applied to your ${session} school fees.`); }
  }
  async function applyAll() {
    if (!window.confirm("Apply your wallet to every session you owe, the oldest first and this session last?\n\nEach session paid is recorded as a payment of its fees, with a receipt on your Fees page, and is not undone from here.")) return;
    // any refusal reads the page again: earlier sessions may already stand paid (review W16)
    const r = await act("past:all", "POST", "/me/outstanding-fees/wallet-all", {}, "Wallet applied to the outstanding school fees, oldest session first", "", { refreshOn: () => true });
    if (r) { setSaid(null); setAllSaid(applyAllResultWords(r as Parameters<typeof applyAllResultWords>[0])); }
  }
  async function applyCurrent() {
    const r = await act("apply", "POST", "/me/wallet/apply", { session: w.session }, `Wallet applied to the ${w.session} charge`, "", { refreshOn: refreshOnRefusal });
    if (r) { setAllSaid(null); const from = splitWords(typeof r.split === "string" ? r.split : null, w.balances); setSaid(`${currentAppliedWords(r, w.session)}${from ? ` ${from}` : ""}`); }
  }

  function printStatement() {
    const head = ["S/N", "Date", "Session", "Entry", "Source", "Reference", "In", "Out", "Balance"];
    const body = w.statement.map((e, i) => [i + 1, onDay(e.at), e.session, `${KIND[e.kind]?.[0] ?? e.kind}${e.note ? ` — ${e.note}` : ""}`, e.source_name ?? "", e.reference ?? "",
      e.kind === "CREDIT" || e.kind === "TOPUP" ? Number(e.amount) : "", e.kind === "CREDIT" || e.kind === "TOPUP" ? "" : Number(e.amount), Number(e.balance)]);
    brandedPrint("Funding statement", `${w.session} · NELFUND ${naira(nelfund?.credited ?? 0)} credited, ${naira(nelfund?.applied ?? 0)} applied, ${naira(nelfund?.refunded ?? 0)} refunded · fees ${naira(w.position.due)} due, ${naira(w.position.paid)} paid, ${naira(owed)} outstanding`, head, body);
  }

  return (
    <>
      <Tiles items={[
        ["NELFUND available", naira(nelfund?.available ?? 0), null, nelfund ? `${naira(nelfund.credited)} received` : "Nothing from the Fund yet"],
        ["NELFUND used", naira(nelfund?.applied ?? 0), null, "Applied to your fees"],
        ["NELFUND reserved", naira(nelfund?.held ?? 0), null, "Held for a refund you requested"],
        ["Refundable NELFUND", naira(nelRefundable), nelRefundable ? "var(--green-ink)" : null, elig.nelfund_after_settlement ? "Arrived after your fees were paid" : "Only after the session's fees are settled"],
      ]} />
      {grants.length || own ? (
        <Tiles cls={grants.length + (own ? 1 : 0) >= 3 ? "grid--3" : "grid--2"} items={[
          ...grants.map((g): [string, string, null, string] => [g.source_name, naira(g.available), null, `Grant · ${naira(g.applied)} used · not refundable to you`]),
          ...(own ? [[`Your own money`, naira(own.available), null, `${naira(own.credited)} topped up · ${naira(own.applied)} used`] as [string, string, null, string]] : []),
        ]} />
      ) : null}
      <Tiles items={[
        ["School fees", naira(w.position.due), null, w.session],
        ["Amount already paid", naira(w.position.paid), null, w.position.paid_in_full ? "Settled in full" : `${w.position.instalments_paid} instalment${w.position.instalments_paid === 1 ? "" : "s"} counted`],
        ["Outstanding school fees", naira(tile.value), tile.red ? "var(--red-ink)" : null, tile.sub],
        ["NELFUND shortfall", naira(t.shortfall), Number(t.shortfall) ? "var(--red-ink)" : null, Number(t.shortfall) ? "What your funding does not cover" : "Your funding covers what is outstanding"],
      ]} />
      {problem ? <ProblemNotice problem={problem} /> : null}
      {owes > 0 ? (
        <Note kind="bad" title={`Your wallet owes ${naira(owes)}`}
          action={owedRef ? null : <Btn kind="primary" disabled={busy !== null} onClick={async () => { const r = await act("owed", "POST", "/me/wallet/owed-reference", {}, "Reference to pay what the wallet owes", ""); if (r) setOwedRef({ reference: String(r.reference), amount: Number(r.amount) }); }}>Pay {naira(owes)}</Btn>}>
          A payment credited to your wallet belonged to another student{w.owed?.swap_ref ? ` (correction ${w.owed.swap_ref})` : ""}, and the Bursary has moved it to them after
          part of it had been used. Pay what the wallet owes, or what is credited to your wallet from now on settles it first; your fees stay as they were
          paid. If you believe this is wrong, contact the Bursary with your own receipt.
          {owedRef ? (
            <div className="mt-2" style={{ paddingTop: "var(--s-2)", borderTop: "1px solid var(--line-2)" }}>
              <div className="sub2 mb-2">Reference <span className="tnum">{owedRef.reference}</span> for {naira(owedRef.amount)}. Pay by card or USSD; your wallet is credited once the gateway confirms.</div>
              <PayByCard reference={owedRef.reference} amount={owedRef.amount} />
            </div>
          ) : null}
        </Note>
      ) : null}
      {said ? <Note kind="ok" title={said}>On the record; the receipt is on your Fees page.</Note> : null}
      {allSaid ? <Note kind={allSaid.ok ? "ok" : "info"} title={allSaid.title}>{allSaid.text}{allSaid.ok ? " The receipts are on your Fees page." : ""}</Note> : null}
      {/* V781: overpaid school fees credited by the Bursary — the student applies them to school fees, or asks for them as a refund */}
      {overpaid > 0 ? (
        <Note kind="ok" title={`${naira(overpaid)} of overpaid school fees is on your wallet`}>
          Press Apply to use it on school fees you owe: this session&rsquo;s while payment is open, an earlier session&rsquo;s at any time. You may also ask for it as a refund below once your fees are paid.
          {keptBack >= 1 ? <span className="blk">{naira(keptBack)} of it is kept for your {w.session} school fees, which rose after it was credited; that part is not refunded.</span> : null}
        </Note>
      ) : null}
      {st ? (
        <Note kind={st.state === "APPROVED" ? "ok" : st.state === "NOT_APPROVED" ? "bad" : "info"} title={st.state === "APPROVED" ? "The Fund approved your NELFUND loan" : st.state === "NOT_APPROVED" ? "The Fund did not approve your NELFUND loan" : "Your NELFUND application is with the Fund"}>
          {st.state === "NOT_APPROVED" ? `${st.reason ?? "No reason was given."} ${st.correctable ? "This is a correction, not a judgement: fix the field named and the Fund reissues." : ""}` : st.state === "PENDING" ? "Nothing to do here; the University records the Fund's decision when it arrives." : `For ${st.session}. The money is credited here when the Fund remits it.`}
        </Note>
      ) : null}

      {cases.current && canApply ? (
        <Note kind="ok" title="Your funding covers part or all of what you owe" action={<Btn kind="primary" disabled={busy !== null} onClick={() => void applyCurrent()}>{cur.label}</Btn>}>
          {cur.note} The loan is used first, then a grant, then your own money.
          {cases.past ? ` ${pastTitle} are listed below${allWords ? "; Apply to all pays the oldest first" : ""}.` : null}
        </Note>
      ) : cases.current && cur.nothing ? (
        <Note kind="info" title={cur.block ? "A payment of this session is on its way" : "Your wallet cannot pay this session now"}>
          {cur.nothing}{cur.block ? null : <> Pay it on your Fees page. <LinkBtn kind="ghost" size="sm" href="/student/fees">Fees page</LinkBtn></>}
        </Note>
      ) : null}
      {cases.past ? (
        <Panel title={pastTitle} right={<Pil kind="bad">{naira(pastOwed)}</Pil>}>
          <PBody>
            <div className="sub2">{autoWords(pf, { rows: pastRows, held: heldSources(w.balances), canPress: anyPress })} A session&rsquo;s payments settle its first semester first.</div>
          </PBody>
          <DTable cols={["Session|mid", "Owed|num", "Your wallet may pay|num", "|num"]} rows={pastRows.map((r) => {
            const x = pastRowWords(r, w.balance);
            const why = x.fees ? null : blockDetail(r.block);
            return [
              <b key="s" className="tnum">{r.session}</b>,
              <span key="o" className="tnum ink-red">{naira(r.owed)}</span>,
              <span key="u" className="tnum">{r.usable == null ? "—" : naira(r.usable)}</span>,
              x.can ? <Btn key="a" kind="primary" size="sm" disabled={busy !== null} onClick={() => void applyPast(r.session, x.amount)}>{x.label}</Btn>
                : x.fees ? <LinkBtn key="a" kind="ghost" size="sm" href="/student/fees">{x.label}</LinkBtn>
                : <span key="a" className="sub2">{x.label}{why ? <span className="blk">{why}</span> : null}</span>,
            ];
          })} />
          {allWords || notForPast.length ? (
            <PBody>
              {allWords ? <div className={notForPast.length ? "mb-2" : ""}><Btn kind="go" disabled={busy !== null} onClick={() => void applyAll()}>{allWords}</Btn></div> : null}
              {notForPast.length ? <div className="sub2">Not for the sessions above: {notForPast.join(" ")}</div> : null}
            </PBody>
          ) : null}
        </Panel>
      ) : null}
      {cases.nothing ? (
        <Note kind="ok" title="Nothing outstanding">Your {w.session} charges are settled{pf ? " and nothing is owed from earlier sessions" : ""}. The receipts on your Fees page show which source paid.</Note>
      ) : null}

      <Panel title={t.allowed ? "Additional payment required" : "Top-up"} right={<Pil kind={t.allowed ? "warn" : "grey"}>{t.allowed ? `Top up ${naira(t.max_topup)}` : "Not required"}</Pil>}>
        <PBody>
          <div className={t.allowed ? "mb-2" : "sub2"}>{topupWord(t, w.session)}</div>
          <KvGrid cls="grid--3" pairs={[
            ["School fees", naira(t.due)], ["NELFUND funding", naira(t.nelfund_available)], ["Other eligible funding", naira(Number(t.other_available) + Number(t.self_available))],
            ["Already paid", naira(t.paid)], ["Outstanding", naira(t.outstanding)], ["NELFUND shortfall", <b key="s" className={Number(t.shortfall) ? "ink-red" : ""}>{naira(t.shortfall)}</b>],
          ]} />
          {t.allowed ? (
            <div className="mt-2">
              <div className="sub2 mb-2">A top-up covers the shortfall{t.over_shortfall_allowed ? ", or more if you choose" : ""}.</div>
              <Btn kind="primary" disabled={busy !== null} onClick={async () => { const r = await act("topup", "POST", "/me/wallet/topup-reference", { session: w.session, amount: t.max_topup }, `Top-up reference for the ${w.session} shortfall`, ""); if (r) setTopupRef({ reference: String(r.reference), amount: Number(r.amount) }); }}>TOP UP {naira(t.max_topup)}</Btn>
              {topupRef ? (
                <div className="mt-2" style={{ paddingTop: "var(--s-2)", borderTop: "1px solid var(--line-2)" }}>
                  <div className="sub2 mb-2">Reference <span className="tnum">{topupRef.reference}</span> for {naira(topupRef.amount)}. Pay by card or USSD; your wallet is credited once the gateway confirms.</div>
                  <PayByCard reference={topupRef.reference} amount={topupRef.amount} />
                </div>
              ) : t.open_reference ? <div className="sub2 mt-2">A top-up reference <span className="tnum">{t.open_reference}</span> is open; a new request replaces it.</div> : null}
            </div>
          ) : null}
        </PBody>
      </Panel>

      <div className="grid grid--2">
        <Panel title={refundTitle(choices, w.balances)} right={choices.length ? <Pil kind="ok">Eligible</Pil> : <Pil kind="grey">Not available</Pil>}>
          <PBody>
            {wdl ? (
              <Note kind={wdl.state === "PAID" ? "ok" : wdl.state === "REJECTED" ? "bad" : "info"} title={wdl.state === "REQUESTED" ? "Your refund request is with the Bursary" : wdl.state === "APPROVED" ? "Approved — awaiting payment" : wdl.state === "PAID" ? "Refund paid" : "Refund request not approved"}>
                {naira(wdl.amount)} of {sourceName(wdl.source_code)} for {wdl.session} to {wdl.bank_name} {wdl.account_no}. {wdl.state === "PAID" ? `Paid ${wdl.paid_on ? onDay(`${wdl.paid_on}T12:00:00`) : wdl.paid_at ? onDay(wdl.paid_at) : ""}${wdl.paid_ref ? ` · bank transfer reference ${wdl.paid_ref}` : ""}.` : wdl.state === "REJECTED" ? (wdl.reason ?? "") : "You will be told the decision."}
              </Note>
            ) : null}
            {elig.nelfund_after_settlement ? <Note kind="info" title="NELFUND funds received after your school fees were already paid">The Fund&rsquo;s {naira(nelRefundable)} for {w.session} arrived after your fees were settled, so it may be refunded to you, subject to the University&rsquo;s approval.</Note> : null}
            {elig.eligible && refundCap > 0 ? (
              <>
                <div className="sub2 mb-2">Your {w.session} fees are cleared and {naira(refundCap)} of {refundOf} may be refunded. Enter <b>your own</b> bank account.</div>
                {choices.length > 1 ? <Field id="wd-src" label="Refund"><select id="wd-src" className="ctl" value={refundSource} onChange={(e) => setWd({ ...wd, source: e.target.value, amount: "" })}>{choices.map((c) => <option key={c.code} value={c.code}>{naira(c.refundable)} of {c.name}</option>)}</select></Field> : null}
                <Field id="wd-amt" label="Amount" hint={`Up to ${naira(refundCap)}`}><input id="wd-amt" className="ctl tnum" value={wd.amount} placeholder={String(refundCap)} onChange={(e) => setWd({ ...wd, amount: e.target.value.replace(/[^0-9.]/g, "") })} /></Field>
                <Field id="wd-acct-bank" label="Your bank account">
                  <BankAccountFields id="wd-acct" value={acct} onChange={setAcct} banks={banks} holderName={holder} />
                </Field>
                <Btn kind="primary" disabled={busy !== null || accountProblem(acct, banks) !== null} onClick={async () => {
                  const amt = Number(wd.amount) || refundCap;
                  const r = await act("withdraw", "POST", "/me/wallet/withdrawal", { session: w.session, amount: amt, bank: bankToSend(acct), accountNo: accountDigits(acct.accountNumber), accountName: acct.accountName.trim(), source: refundSource }, `Refund of ${amt} of ${refundSource} requested`, "");
                  if (r) { setSaid(`Refund of ${naira(amt)} requested — the Bursary will review it.`); setWd({ amount: "", source: "" }); setAcct(EMPTY_ACCOUNT); }
                }}>APPLY FOR REFUND</Btn>
              </>
            ) : (
              <Note kind="info" title={Number(elig.grant_held) && !nelRefundable && !selfRefundable ? "A grant is not refunded to you" : "Not available yet"}>
                {elig.reason}{arrears ? <> {arrears.text}{arrears.fees ? <> <LinkBtn kind="ghost" size="sm" href="/student/fees">Fees page</LinkBtn></> : null}</> : null}
              </Note>
            )}
          </PBody>
        </Panel>
        <Panel title="Where your funding stands" right={<Btn kind="ghost" size="sm" onClick={printStatement}>Download statement</Btn>}>
          <PBody>
            {w.balances.length ? <DTable cols={["Source", "Credited|num", "Used|num", "Refunded|num", "Available|num"]} rows={w.balances.map((b) => [
              <Two key="s" a={<span>{b.source_name}</span>} b={<Pil kind={NATURE[b.nature]?.[1] ?? "grey"}>{NATURE[b.nature]?.[0] ?? b.nature}</Pil>} />,
              <span key="c" className="tnum">{naira(b.credited)}</span>, <span key="a" className="tnum">{naira(b.applied)}</span>, <span key="r" className="tnum">{naira(b.refunded)}</span>, <b key="v" className="tnum">{naira(b.available)}</b>,
            ])} /> : <div className="sub2">No funding on your wallet yet.</div>}
            <div className="sub2 mt-2">The Fund&rsquo;s money and your own are refundable once your fees are settled; a scholarship or a sponsor&rsquo;s grant is not. Your own money also pays fees owed from earlier sessions; the Fund&rsquo;s money and a grant pay only the session they were paid for. <LinkBtn kind="ghost" size="sm" href="/student/fees">Fees page</LinkBtn></div>
          </PBody>
        </Panel>
      </div>

      <Panel title="Wallet statement" right="Every movement, oldest first">
        {w.statement.length ? (
          <DTable cols={["Date|mid", "Entry", "Source", "Reference|mid", "In|num", "Out|num", "Balance|num"]} rows={w.statement.map((e) => [
            <span className="sub2 tnum" key="d">{onDay(e.at)}</span>,
            <Two key="e" a={<Pil kind={KIND[e.kind]?.[1] ?? "grey"}>{KIND[e.kind]?.[0] ?? e.kind}</Pil>} b={<span>{e.note ?? ""}{e.origin && ORIGIN[e.origin] ? <span className="sub2"> · {ORIGIN[e.origin]}{e.legacy_reference ? ` · ${e.legacy_reference}` : ""}{e.legacy_paid_at ? ` · paid ${onDay(e.legacy_paid_at)}` : ""}</span> : null}</span>} />,
            e.source_name ? <Two key="s" a={<span>{e.source_name}</span>} b={e.nature ? <Pil kind={NATURE[e.nature]?.[1] ?? "grey"}>{NATURE[e.nature]?.[0] ?? e.nature}</Pil> : ""} /> : <span className="sub2" key="s">—</span>,
            <span className="tnum sub2" key="r">{e.reference ?? "—"}</span>,
            e.kind === "CREDIT" || e.kind === "TOPUP" ? <span className="tnum ink-green b600" key="i">{naira(e.amount)}</span> : <span className="sub2" key="i">—</span>,
            e.kind === "CREDIT" || e.kind === "TOPUP" ? <span className="sub2" key="o">—</span> : <span className="tnum" key="o">{naira(e.amount)}</span>,
            <b className="tnum" key="b">{naira(e.balance)}</b>,
          ])} />
        ) : <PBody><div className="sub2">No movement on the wallet yet.</div></PBody>}
      </Panel>
    </>
  );
}
