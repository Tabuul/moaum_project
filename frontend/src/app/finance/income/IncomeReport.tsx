"use client";

/**
 * t/incomereport — V815: Income per line item. The University's payment income from verified payments, by payment item: SN, ITEM,
 * COUNT, AMOUNT and the GRAND TOTAL for a period (a day to a calendar year or an academic session, or any two dates), the cards and
 * the figures behind them, the comparison with the previous period, charts, and the same report as a printed page, a PDF and Excel.
 * Every figure is the server's: the page draws what /finance/income/report answered and recomputes none (a client check that the
 * figures reconcile only decides whether the file buttons may be pressed). An item is a link to the payments behind it, read at the
 * report's own instant so that the rows it opens are the COUNT and add up to the AMOUNT.
 */
import { useState } from "react";
import Link from "next/link";
import type { Problem } from "@/lib/api";
import { ProblemNotice } from "@/components/ProblemNotice";
import { Btn, Note, Panel, PBody, Tiles } from "@/components/proto/ui";
import { Field } from "@/components/proto/blocks";
import { notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { EnquiryFilterBar } from "@/app/finance/enquiry/EnquiryFilterBar";
import { withFilters, type EnquiryFilters } from "@/lib/payment-enquiry";
import {
  PERIOD_FALLBACK, TABLE_HEADERS, daysInclusive, drillHref, fileButtonsState, formatCount, formatNaira, incomeApiQuery, incomeHref, isDirty, parameterLines,
  percentWords, reconciles, scopeProblem, signedNaira, tableRows, withIncomeQuery,
  type IncomeConsolidatedData, type IncomeOptions, type IncomeQuery, type IncomeReportData,
} from "@/lib/income-report";
import { IncomeCharts } from "./IncomeCharts";
import { exportConsolidated, exportIncomeXlsx, openWindow, previewIncome, printIncome } from "./income-exports";

const BASE = "/finance/income";
const HIDE: (keyof EnquiryFilters)[] = ["preset", "from", "to", "ref", "receipt", "name", "number", "jamb", "q", "sort"];
const STATUS_CHOICES = ["SUCCESSFUL", "PART_REFUNDED", "REFUNDED"];
const WHY = "income-why";

/** a file button: off with its reason named (aria-describedby) in the line beside the buttons */
function FileBtn({ children, disabled, onClick, describedBy }: { children: string; disabled: boolean; onClick: () => unknown; describedBy: string | null }) {
  if (disabled) {
    return <button type="button" className="btn btn--ghost btn--sm" disabled aria-describedby={describedBy ?? undefined}>{children}</button>;
  }
  return <Btn kind="ghost" onClick={onClick}>{children}</Btn>;
}

export function IncomeReport({ options, query, report, problem, officer }: {
  options: IncomeOptions; query: IncomeQuery; report: IncomeReportData | null; problem: Problem | null; officer: string | null;
}) {
  const go = useQueryNav();
  const [draft, setDraft] = useState<IncomeQuery>(query);
  const setQ = (patch: Partial<IncomeQuery>) => setDraft((d) => withIncomeQuery(d, patch));
  const setF = (patch: Partial<EnquiryFilters>) => setDraft((d) => withIncomeQuery(d, { filters: withFilters(d.filters, patch) }));
  const o = options;
  const locked = scopeProblem(o);
  const periods = o.periods?.length ? o.periods : PERIOD_FALLBACK;
  const needs = periods.find((p) => p.key === draft.period)?.needs ?? null;
  const dirty = isDirty(draft, query);
  const r = report;
  const state = fileButtonsState({ hasReport: !!r && !problem, dirty, reconciled: r ? reconciles(r).ok : true, items: r?.items.length ?? 0, scopeUnresolved: !!locked });
  const off = state.reason !== null;
  const generate = () => go(incomeHref(BASE, draft));
  const reset = () => go(BASE);   // this month, no filter, no comparison

  /** a print or preview opens its window at the click, before anything is asked of the server */
  function paper(kind: "PREVIEW" | "PRINT" | "PDF") {
    if (!r) return;
    const w = openWindow();
    if (!w) return;
    return kind === "PREVIEW" ? previewIncome(r, { officer }, w) : printIncome(r, { officer }, kind, w);
  }
  async function consolidated() {
    try {
      const res = await fetch(`/api/bff/api/v1/finance/income/consolidated?${incomeApiQuery(query)}`, { cache: "no-store" });
      const j = await res.json().catch(() => null);
      if (!res.ok) { notifyProblem((j && typeof j === "object" && "status" in j ? j : { status: res.status, title: res.statusText }) as Problem); return; }
      await exportConsolidated(j as IncomeConsolidatedData, { officer });
    } catch {
      notifyProblem({ status: 0, title: "The portal could not be reached", detail: "Check the connection and try again." });
    }
  }

  const resolvedPeriod = r && r.period.key === draft.period && !dirty ? `${r.period.label}: ${r.period.from} to ${r.period.to}${r.period.partial ? " (to date)" : ""}` : null;

  return (
    <>
      {locked ? <div role="alert"><Note kind="bad" title="No figure can be shown">{locked}</Note></div> : null}
      {problem && !locked ? <div role="alert"><ProblemNotice problem={problem} /></div> : null}

      <fieldset disabled={!!locked} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <Panel title="Period" right={<span className="row row--inline">
          <Btn kind="primary" onClick={generate}>Generate Report</Btn>
        </span>}>
          <PBody>
            <div className="grid grid--4">
              <Field id="inc-period" label="Period">
                <select id="inc-period" className="ctl" value={draft.period} onChange={(e) => setQ({ period: e.target.value as IncomeQuery["period"] })}>
                  {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
              </Field>
              {needs === "year" ? (
                <Field id="inc-year" label="Year">
                  <input id="inc-year" className="ctl" inputMode="numeric" maxLength={4} value={draft.year} placeholder={/^[qh][1-4]?$/.test(draft.period) ? "Latest" : String(o.year)} onChange={(e) => setQ({ year: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
                </Field>
              ) : null}
              {needs === "session" ? (
                <Field id="inc-psession" label="Academic session">
                  <select id="inc-psession" className="ctl" value={draft.periodSession} onChange={(e) => setQ({ periodSession: e.target.value })}>
                    <option value="">Choose a session</option>
                    {o.sessionDates.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                  </select>
                </Field>
              ) : null}
              {needs === "range" ? (
                <>
                  <Field id="inc-from" label="From"><input id="inc-from" type="date" className="ctl" value={draft.from} max={o.today} onChange={(e) => setQ({ from: e.target.value })} /></Field>
                  <Field id="inc-to" label="To"><input id="inc-to" type="date" className="ctl" value={draft.to} onChange={(e) => setQ({ to: e.target.value })} /></Field>
                </>
              ) : null}
              <Field id="inc-compare" label="Comparison">
                <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input id="inc-compare" type="checkbox" className="pchk" checked={draft.compare} onChange={(e) => setQ({ compare: e.target.checked })} /> Compare with the previous period
                </label>
              </Field>
            </div>
            {resolvedPeriod ? <div className="sub2" style={{ marginTop: "var(--s-2)" }}>{resolvedPeriod}</div> : null}
          </PBody>
        </Panel>

        <EnquiryFilterBar draft={draft.filters} set={setF} options={o} apply={generate} clear={reset} hide={HIDE} statusChoices={STATUS_CHOICES}
          applyLabel="Generate Report" categoryLabel="Payment category (the report line may also hold old-portal payments of this name)" categoryByReportName
          sessionAllLabel="All sessions (payments made in the period, for any session)"
          sessionHelp="The session here means payments made for that session; the period above decides when they were made." />
      </fieldset>

      {!locked ? (
        <div className="row row--inline" style={{ margin: "var(--s-3) 0", flexWrap: "wrap" }}>
          <Btn kind="primary" onClick={generate}>Generate Report</Btn>
          <FileBtn disabled={off} describedBy={off ? WHY : null} onClick={() => paper("PREVIEW")}>Preview Report</FileBtn>
          <FileBtn disabled={off} describedBy={off ? WHY : null} onClick={() => paper("PRINT")}>Print Report</FileBtn>
          <FileBtn disabled={off} describedBy={off ? WHY : null} onClick={() => paper("PDF")}>Export PDF</FileBtn>
          <FileBtn disabled={off} describedBy={off ? WHY : null} onClick={() => r && exportIncomeXlsx(r, { officer })}>Export Excel</FileBtn>
          <FileBtn disabled={off} describedBy={off ? WHY : null} onClick={consolidated}>Download Consolidated Report</FileBtn>
          {state.reason ? <span id={WHY} role={state.role ?? undefined} className="sub2">{state.reason}</span> : null}
        </div>
      ) : null}

      {r && !locked && !problem ? <ReportDocument r={r} query={query} options={o} go={go} /> : null}
    </>
  );
}

/** the report itself: the heading, the scope and parameters, the cards, the table, what stands behind it, the comparison, the charts, the notes */
function ReportDocument({ r, query, options, go }: { r: IncomeReportData; query: IncomeQuery; options: IncomeOptions; go: (u: string) => void }) {
  const c = r.cards, a = r.apart;
  const cmp = r.comparison?.available ? r.comparison : null;
  const rec = reconciles(r);
  const tiles = (key: "transactions" | "gross" | "refunds" | "reversals" | "net") => {
    if (!cmp) return null;
    const x = cmp.cards[key];
    const fmt = key === "transactions" ? formatCount : formatNaira;
    return <span className="sub2">Previous {fmt(x.previous)} · {percentWords(x.percent, x.current)}{cmp.currentPartial ? " to date" : ""}</span>;
  };
  const rows = tableRows(r);
  const days = daysInclusive(r.period.from, r.period.to);
  return (
    <>
      {!rec.ok ? (
        <div role="alert">
          <Note kind="bad" title="NOT FOR ISSUE: the figures do not reconcile">
            The report&apos;s own check found these differences. It cannot be printed or exported until they are explained.
            <ul style={{ margin: "4px 0 0 18px" }}>{rec.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </Note>
        </div>
      ) : null}

      <Panel title={r.scope.label} right={<span className="sub2 tnum">{r.period.from} to {r.period.to}{r.period.partial ? " · to date" : ""}</span>}>
        <PBody>
          <h2 id="income-title" style={{ fontSize: 16, fontWeight: 700, margin: "0 0 var(--s-2)" }}>{r.title}</h2>
          <div className="grid grid--2">
            {parameterLines(r).map(([k, v]) => <div className="kv" key={k}><span className="k">{k}</span><span className="v">{v || "—"}</span></div>)}
          </div>
        </PBody>
      </Panel>

      <Tiles cls="grid--4" items={[
        ["Total transactions", formatCount(c.transactions), null, tiles("transactions")],
        ["Total gross collections", formatNaira(c.gross), "var(--green-ink)", tiles("gross")],
        ["Total refunds", formatNaira(c.refunds), null, <>{tiles("refunds")}{c.unsourcedRefunds ? <div className="sub2">and {formatNaira(c.unsourcedRefunds)} refunds naming no payment</div> : null}</>],
        ["Total reversals", formatNaira(c.reversals), c.reversals ? "var(--red-ink)" : null, tiles("reversals")],
        ["Total net collections", formatNaira(c.net), "var(--green-ink)", tiles("net")],
        ["Payment categories", formatCount(c.categories), null, "lines in the table below"],
        ["Students who paid", formatCount(c.studentsPaid), null, `${formatCount(c.applicantsPaid)} applicants and other payers; includes students whose fees were paid from the wallet`],
      ]} />

      <Panel title="Income per line item" right={<span className="sub2 tnum">{formatCount(r.items.length)} items</span>}>
        <PBody>
          {r.items.length ? (
            <div style={{ overflowX: "auto" }}>
              <table className="tbl tbl--data" aria-labelledby="income-title">
                <caption className="sr-only">{r.title}. {r.scope.label}. {r.period.from} to {r.period.to}.</caption>
                <thead><tr>
                  <th scope="col">{TABLE_HEADERS[0]}</th><th scope="col">{TABLE_HEADERS[1]}</th>
                  <th scope="col" className="num">{TABLE_HEADERS[2]}</th><th scope="col" className="num">{TABLE_HEADERS[3]}</th>
                </tr></thead>
                <tbody>
                  {rows.map((row, i) => {
                    const last = i === rows.length - 1;
                    return (
                      <tr key={last ? "grand" : String(row[0])} style={last ? { fontWeight: 700, borderTop: "2px solid var(--chrome)" } : undefined}>
                        <td className="tnum">{row[0]}</td>
                        <td>{last ? row[1] : <Link className="lnk" href={drillHref(r, String(row[1]), query)} title={r.items[i]?.categories?.join(", ") || undefined}>{row[1]}</Link>}</td>
                        <td className="num tnum">{formatCount(Number(row[2]))}</td>
                        <td className="num tnum">{formatNaira(Number(row[3]))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <div className="sub2">No payment was received in this period for these filters.</div>}
        </PBody>
      </Panel>

      <Panel title="The figures behind the table" right="not items: they are not added into the table">
        <PBody>
          <table className="tbl tbl--data">
            <thead><tr><th scope="col">Line</th><th scope="col" className="num">Count</th><th scope="col" className="num">Amount</th></tr></thead>
            <tbody>
              <tr><td>Gross collections</td><td className="num tnum">{formatCount(c.transactions)}</td><td className="num tnum">{formatNaira(c.gross)}</td></tr>
              <tr><td>Refunds</td><td /><td className="num tnum">{formatNaira(c.refunds)}</td></tr>
              {c.unsourcedRefunds ? <tr><td>Refunds naming no payment</td><td /><td className="num tnum">{formatNaira(c.unsourcedRefunds)}</td></tr> : null}
              <tr><td>Reversals</td><td /><td className="num tnum">{formatNaira(c.reversals)}</td></tr>
              <tr style={{ fontWeight: 700 }}><td>Net collections</td><td /><td className="num tnum">{formatNaira(c.net)}</td></tr>
              {a.wallet.count || a.wallet.amount ? <tr><td>Settled from the wallet <span className="sub2">(includes the part of an old-portal E-Wallet fee the wallet&apos;s top-ups cover)</span></td><td className="num tnum">{formatCount(a.wallet.count)}</td><td className="num tnum">{formatNaira(a.wallet.amount)}</td></tr> : null}
              {a.carried.count || a.carried.amount ? <tr><td>Carried from an earlier session</td><td className="num tnum">{formatCount(a.carried.count)}</td><td className="num tnum">{formatNaira(a.carried.amount)}</td></tr> : null}
              {a.funders.amount ? <tr><td>Credited by funders into students&apos; wallets</td><td /><td className="num tnum">{formatNaira(a.funders.amount)}</td></tr> : null}
              {a.unattributed && (a.unattributed.count || a.unattributed.amount) ? <tr><td>Paid by payers in no known faculty</td><td className="num tnum">{formatCount(a.unattributed.count)}</td><td className="num tnum">{formatNaira(a.unattributed.amount)}</td></tr> : null}
              {a.otherLines.map((l) => (
                <tr key={l.item}>
                  <td>{l.item} <span className="sub2">(no money received in this period)</span>
                    <div className="sub2">{[l.refunds ? `refunds ${formatNaira(l.refunds)}` : "", l.reversals ? `reversals ${formatCount(l.reversalCount)} · ${formatNaira(l.reversals)}` : "",
                      l.wallet ? `wallet ${formatCount(l.walletCount)} · ${formatNaira(l.wallet)}` : "", l.carried ? `carried ${formatCount(l.carriedCount)} · ${formatNaira(l.carried)}` : ""].filter(Boolean).join(" · ")}</div></td>
                  <td /><td />
                </tr>
              ))}
            </tbody>
          </table>
        </PBody>
      </Panel>

      {r.comparison && !r.comparison.available ? <Note kind="info" title="No comparison">{r.comparison.reason}</Note> : null}
      {cmp ? (
        <Panel title={`Comparison with ${cmp.previous.label}`} right={<span className="sub2 tnum">{cmp.previous.from} to {cmp.previous.to}</span>}>
          <PBody>
            <div style={{ overflowX: "auto" }}>
              <table className="tbl tbl--data">
                <thead><tr>
                  <th scope="col">Item</th><th scope="col" className="num">Previous count</th><th scope="col" className="num">Previous amount</th>
                  <th scope="col" className="num">{cmp.currentPartial ? `Current count (to ${r.period.to})` : "Current count"}</th>
                  <th scope="col" className="num">{cmp.currentPartial ? `Current amount (to ${r.period.to})` : "Current amount"}</th>
                  <th scope="col" className="num">{cmp.currentPartial ? `Change: ${days} days against all of ${cmp.previous.label}` : "Difference"}</th><th scope="col" className="num">Percent</th>
                </tr></thead>
                <tbody>
                  {[...cmp.items.map((x) => ({ name: x.item, x, total: false })), { name: "TOTAL", x: cmp.total, total: true }].map(({ name, x, total }) => (
                    <tr key={name} style={total ? { fontWeight: 700 } : undefined}>
                      <td>{name}</td>
                      <td className="num tnum">{formatCount(x.previous.count)}</td><td className="num tnum">{formatNaira(x.previous.amount)}</td>
                      <td className="num tnum">{formatCount(x.current.count)}</td><td className="num tnum">{formatNaira(x.current.amount)}</td>
                      <td className="num tnum">{signedNaira(x.difference.amount)}</td>
                      <td className="num tnum">{percentWords(x.percent.amount, x.current.amount)}{cmp.currentPartial ? <span className="sub2"> to date</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </PBody>
        </Panel>
      ) : null}

      {r.seriesSkipped ? (
        <Note kind="info" title="Charts left out" action={<Btn kind="ghost" onClick={() => go(incomeHref(BASE, withIncomeQuery(query, { series: true })))}>Show the charts</Btn>}>
          Charts by month, quarter, faculty, department, programme and session are left out for a period over 400 days.
        </Note>
      ) : null}
      <IncomeCharts r={r} q={query} today={options.today} go={go} />

      {r.notes.length ? (
        <Panel title="Notes"><PBody><ol className="sub2" style={{ margin: "0 0 0 18px" }}>{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ol></PBody></Panel>
      ) : null}
    </>
  );
}
