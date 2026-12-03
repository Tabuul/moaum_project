import { Suspense } from "react";
import Link from "next/link";
import { StatsPanel } from "@/components/stats/StatsPanel";
import { FinancePanel } from "@/components/stats/FinancePanel";
import { api } from "@/lib/api";
import type { BursaryView, PaymentsDesk } from "@/lib/bursary";
import { LinkBtn, Note, Panel, PBody, Pil, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Bar } from "@/components/proto/blocks";
import { money } from "@/lib/format";
import { when } from "@/lib/bursary";
import { ClearanceAwaiting } from "@/components/clearance/ClearanceAwaiting";
import { BursaryAudit } from "./BursaryAudit";
import { HistoricalFeesDashPanel } from "@/components/finance/HistoricalFeesDashPanel";
import { OverpaidFeesDashPanel } from "@/components/finance/OverpaidFeesDashPanel";
import { WalletDebtsPanel } from "@/components/finance/WalletDebtsPanel";
import { WalletPastDashPanel } from "@/components/finance/WalletPastDashPanel";
import { PasswordResetDashPanel } from "@/components/support/PasswordResetDashPanel";
import type { ReconFigures } from "@/lib/legacy-reconciliation";

/** the CCE applicant fees as the Bursary's dashboard reads them (V414): the CCE session's fees and whether CCE is in use */
interface CceFeesRead {
  session: string;
  readiness?: { session: string; inUse: boolean; feesStated: boolean; checkingStated: boolean; feesCarriedFrom: string | null;
                applicationFee: number | null; checkingFee: number | null; acceptanceFee: number | null } | null;
}

/** rBursar — proto/part17.html, with the ledger's own figures (V037). */
export async function BursarDashboard({ session }: { session: string }) {
  const [v, p, cf, rcf] = await Promise.all([api<BursaryView>(`/api/v1/finance/bursary?session=${encodeURIComponent(session)}`), api<PaymentsDesk>("/api/v1/payments/bursary"),
    api<CceFeesRead>("/api/v1/cce/fees"), api<ReconFigures>("/api/v1/finance/legacy-reconciliation/figures")]);
  // V625: the legacy wallet credit approvals waiting on the Bursar
  const recon = rcf.ok ? rcf.data : null;
  // V631: the old portal's OUTSTANDING FEES payments the Bursar credits to the wallet
  const op = recon?.outstandingPayments ?? null;
  if (!v.ok) {
    return <Note kind="bad" title="The Bursary's figures could not be read">{v.problem.detail ?? v.problem.title}</Note>;
  }
  const t = v.data.tiles;
  const exceptions = Number(t.credits_open) + Number(t.gateway_exceptions);
  const gateways = p.ok ? p.data.gateways : [];
  const on = gateways.filter((g) => g.on);
  /* V414: the CCE applicant fees — application, admission checking, acceptance — are the Bursary's to state for the CCE session */
  const cce = cf.ok ? cf.data.readiness ?? null : null;
  const cceWord = !cce ? null
    : cce.feesStated ? `Application ${money(Number(cce.applicationFee))} · checking ${money(Number(cce.checkingFee))} · acceptance ${money(Number(cce.acceptanceFee))}`
    : cce.applicationFee == null ? `Not set for ${cce.session}`
    : !cce.checkingStated ? `No admission checking fee set for ${cce.session}`
    : `Carried from ${cce.feesCarriedFrom}: not set for ${cce.session}`;
  return (
    <>
      {cce && cce.inUse && !cce.feesStated ? (
        <Note kind="bad" title={cce.applicationFee != null && !cce.checkingStated ? `No CCE admission checking fee is set for ${cce.session}` : `The CCE applicant fees for ${cce.session} are not set`}
          action={<LinkBtn kind="urgent" href={`/cce/fees?session=${encodeURIComponent(cce.session)}`}>State the CCE fees</LinkBtn>}>
          {cce.applicationFee != null && !cce.checkingStated ? "CCE applicants cannot pay to read their published outcome until it is set." : "CCE applicants are on the list; they cannot pay the fees the Bursary has not set."}
        </Note>
      ) : null}
      {exceptions ? (
        <Note kind="bad" title={`${exceptions} settlement exception${exceptions === 1 ? " is" : "s are"} open`} action={<><LinkBtn kind="urgent" href="/finance/exceptions">Open the investigation</LinkBtn> <LinkBtn kind="ghost" href="/finance/reconcile">Reconciliation</LinkBtn></>}>
          {Number(t.credits_open) ? `${t.credits_open} bank credit${Number(t.credits_open) === 1 ? "" : "s"} (${money(Number(t.credits_open_amount))}) with no reference quoted. ` : ""}{Number(t.gateway_exceptions) ? `${t.gateway_exceptions} gateway event${Number(t.gateway_exceptions) === 1 ? "" : "s"} the portal could not post. ` : ""}Until each is attributed, a student who has paid may be blocked from registering.
        </Note>
      ) : !t.scheme_in_force ? (
        <Note kind="bad" title="No clearance scheme is in force" action={<LinkBtn kind="urgent" href="/finance/fees">State the scheme</LinkBtn>}>Registration is refused until a scheme is in force.</Note>
      ) : (
        <Note kind="ok" title="No settlement exception is open">Every gateway event posted or was resolved, and no bank credit waits to be attributed.</Note>
      )}
      <StatsPanel session={session} />
      <FinancePanel />
      <ClearanceAwaiting />
      <Tiles items={[
        ["Collected this session", money(Number(t.fees_collected)), "var(--green-ink)", `School fees, ${v.data.session}`],
        ["Collected today", money(Number(t.today)), null, `${t.today_count} confirmation${Number(t.today_count) === 1 ? "" : "s"}`],
        ["Exceptions open", String(exceptions), exceptions ? "var(--red-ink)" : null, `${t.hanging} hanging at a gateway`],
        ["Gateways live", `${on.length}`, on.length ? "var(--green-ink)" : "var(--red-ink)", on.length ? on.map((g) => `${g.gateway} (${g.mode.toLowerCase()})`).join(", ") : "None wired yet"],
        // V670: payments archived for review — received, kept apart, never income until settled
        ["Archived / under review", money(Number(t.archived_open_amount ?? 0)), Number(t.archived_open ?? 0) ? "var(--amber-ink)" : null,
          `${t.archived_open ?? 0} payment${Number(t.archived_open ?? 0) === 1 ? "" : "s"}, not income; ${t.archived_waiting ?? 0} waiting for your decision`],
      ]} />
      {/* V781: students paid above their charge, by cause — read from the kept list after the rest of the page is drawn */}
      <Suspense fallback={null}><OverpaidFeesDashPanel session={session} mode="approve" /></Suspense>
      {op ? (
        <Panel title="Old-portal outstanding fees payments" right={<LinkBtn kind={op.verified ? "primary" : "ghost"} href="/finance/legacy-reconciliation?tab=payments&status=VERIFIED">{op.verified ? `Credit ${op.verified} to the wallets` : "Open the list"}</LinkBtn>}>
          {/* V631: kept apart from school fees; the Students Account Officer verifies, a Bursar officer other than the verifier credits the wallet */}
          <PBody>
            <Tiles items={[
              ["Waiting for you", op.verified.toLocaleString("en-GB"), op.verified ? "var(--amber-ink)" : null, `${money(Number(op.verifiedAmount))} verified, to credit to the students' wallets`, "/finance/legacy-reconciliation?tab=payments&status=VERIFIED"],
              ["To verify", (op.waiting + op.returned).toLocaleString("en-GB"), null, `${money(Number(op.waitingAmount) + Number(op.returnedAmount))} with the Students Account Officer`, "/finance/legacy-reconciliation?tab=payments&status=TO_VERIFY"],
              ["Credited to wallets", op.credited.toLocaleString("en-GB"), "var(--green-ink)", `${money(Number(op.creditedAmount))} · ${money(Number(op.applied))} applied to fees`, "/finance/legacy-reconciliation?tab=payments&status=CREDITED"],
              ["On file", op.payments.toLocaleString("en-GB"), null, `${money(Number(op.amount))} by ${op.students.toLocaleString("en-GB")} students · ${op.rejected.toLocaleString("en-GB")} rejected`, "/finance/legacy-reconciliation?tab=payments"],
            ]} />
          </PBody>
        </Panel>
      ) : null}
      {/* V795: students' own money on wallets while past fees are owed, what wallets have paid of past fees, the automatic use */}
      <WalletPastDashPanel />
      {/* V654: graduates' historical school fees and their financial clearance */}
      <HistoricalFeesDashPanel />
      {/* V710: wallets left owing by a payment swap of a credit already used */}
      <WalletDebtsPanel />
      {/* 30 Nov 2026: a student's password reset by the default credential or a link, as ICT Support does (V485) */}
      <PasswordResetDashPanel />
      <div className="grid grid--2">
        <Panel title="Collection by faculty" right={`${v.data.session} · from the register`}>
          {v.data.byFaculty.length ? (
            <DTable cols={["Faculty", "Collected|mid", "Students paid|mid", "Rate|num"]} rows={v.data.byFaculty.map((f) => {
              const rate = Number(f.due) ? Math.min(100, Math.round((100 * Number(f.collected)) / Number(f.due))) : 0;
              return [<span key="f">{f.faculty_name}</span>, <span className="tnum" key="c">{money(Number(f.collected))}</span>, <span className="tnum" key="s">{f.paid_students} of {f.students}</span>, <span key="r" className="row"><Bar pct={rate} colour={rate < 60 ? "var(--red)" : "var(--green)"} /><span className="tnum sub2">{Number(f.due) ? `${rate}%` : "no charge"}</span></span>];
            })} />
          ) : <PBody><div className="sub2">Nobody is enrolled in {v.data.session} yet, so there is nothing to collect against.</div></PBody>}
        </Panel>
        <Panel title="The desk" right="What waits on the Bursary">
          <DTable cols={["Item", "Detail", "Status|num"]} rows={[
            [<Two key="a" a="Fee schedule and scheme" b={`${t.schedule_items} item${Number(t.schedule_items) === 1 ? "" : "s"} for ${v.data.session}`} />, <Link key="l" href="/finance/fees">Fee setup</Link>, t.scheme_in_force ? <Pil kind="ok" key="s">Scheme in force</Pil> : <Pil kind="bad" key="s">No scheme</Pil>],
            [<Two key="a" a="References awaiting confirmation" b="Bank transfers the Bursary confirms by hand" />, <Link key="l" href="/finance/fees">Confirm</Link>, <Pil kind={Number(t.references_open) ? "info" : "ok"} key="s">{t.references_open} open</Pil>],
            [<Two key="a" a="Hanging at a gateway" b="Checkouts opened, nothing confirmed" />, <Link key="l" href="/finance/hanging">Hanging payments</Link>, <Pil kind={Number(t.hanging) ? "bad" : "ok"} key="s">{t.hanging}</Pil>],
            [<Two key="a" a="Bank credits" b="No reference quoted" />, <Link key="l" href="/finance/exceptions">Investigate</Link>, <Pil kind={Number(t.credits_open) ? "bad" : "ok"} key="s">{t.credits_open} open</Pil>],
            ...(cce ? [[<Two key="a" a={`CCE applicant fees · ${cce.session}`} b={cceWord ?? ""} />, <Link key="l" href={`/cce/fees?session=${encodeURIComponent(cce.session)}`}>CCE applicant fees</Link>,
              <Pil key="s" kind={cce.feesStated ? "ok" : cce.inUse ? "bad" : "info"}>{cce.feesStated ? "Set" : cce.inUse ? "Not set" : "Not set yet"}</Pil>]] : []),
            [<Two key="a" a="NELFUND" b="Remittances and suspense" />, <Link key="l" href="/finance/nelfund">NELFUND desk</Link>, <Pil kind="info" key="s">Open</Pil>],
            ...(recon ? [[<Two key="a" a="Legacy wallet credit approvals" b="Overpaid school fees and old e-wallet balances the Students Account Officer confirmed" />,
              <Link key="l" href="/finance/legacy-reconciliation?tab=requests">Legacy reconciliation</Link>,
              <Pil key="s" kind={recon.requests.pending + recon.wallet.verified ? "bad" : "ok"}>{recon.requests.pending + recon.wallet.verified} waiting</Pil>]] : []),
            ...(op ? [[<Two key="a" a="Old-portal outstanding fees payments" b="Verified by the Students Account Officer, to credit to the students' wallets" />,
              <Link key="l" href="/finance/legacy-reconciliation?tab=payments&status=VERIFIED">Outstanding fees payments</Link>,
              <Pil key="s" kind={op.verified ? "bad" : "ok"}>{op.verified} waiting</Pil>]] : []),
            [<Two key="a" a="Held scripts" b="Students who sat a paper unregistered; the mark waits on their fees" />, <Link key="l" href="/finance/held-scripts">Who owes</Link>, <Pil kind="info" key="s">Open</Pil>],
          ]} />
        </Panel>
      </div>
      
      <Panel title="Recent confirmations" right={<LinkBtn kind="ghost" href="/finance/payments">Query all payments</LinkBtn>}>
        {v.data.recent.length ? (
          <DTable cols={["When", "Payer", "Purpose", "Channel", "Amount|num", "Receipt|num"]} rows={v.data.recent.map((r) => [<span className="tnum sub2" key="w">{when(r.confirmed_at)}</span>, <Two key="p" a={r.payer} b={r.number} />, <span className="sub2" key="u">{r.purpose}</span>, <span className="sub2" key="c">{r.channel}</span>, <b className="tnum" key="a">{money(Number(r.amount))}</b>, <span className="tnum sub2" key="r">{r.receipt_no ?? r.reference}</span>])} />
        ) : <PBody><div className="sub2">Nothing confirmed in the last seven days. <Link href="/finance/ledger">The full ledger</Link>.</div></PBody>}
      </Panel>
      {/* the users with the Bursar's role and the Bursary's audit trail */}
      <BursaryAudit />
    </>
  );
}
