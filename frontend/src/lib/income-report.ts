/**
 * V815: the income report's pure logic — "Income per line items", the University's payment income by item. The query the page reads from
 * and writes to the address bar, the shapes of the API's /finance/income/report and /consolidated answers, the figures written as the
 * report prints them (SN, ITEM, COUNT, AMOUNT and the GRAND TOTAL, the Naira with two decimals), what a click on an item or a chart
 * opens, and the one check that a figure on the paper is a figure the server gave. Nothing here adds up a figure the server did not
 * give: the rows are the server's rows, the grand total its total. No JSX and no "@/" imports: node:test reads it as it stands.
 */
import { EMPTY_FILTERS, FILTER_KEYS, apiQuery, lagosDateTime, readFilters, withFilters, type EnquiryFilters, type EnquiryOptions } from "./payment-enquiry.ts";

// ---------------------------------------------------------------------------------------------------------------- periods

export type PeriodKey = "today" | "yesterday" | "this_week" | "previous_week" | "this_month" | "previous_month" | "this_quarter" | "previous_quarter"
  | "q1" | "q2" | "q3" | "q4" | "h1" | "h2" | "this_year" | "previous_year" | "year" | "this_session" | "previous_session" | "session" | "custom";
export interface PeriodPreset { key: PeriodKey; label: string; needs: "year" | "session" | "range" | null }

/** the presets in the API's order and words; the API's options.periods wins when it answers */
export const PERIOD_FALLBACK: PeriodPreset[] = [
  { key: "today", label: "Today", needs: null }, { key: "yesterday", label: "Yesterday", needs: null },
  { key: "this_week", label: "Current week", needs: null }, { key: "previous_week", label: "Previous week", needs: null },
  { key: "this_month", label: "Current month", needs: null }, { key: "previous_month", label: "Previous month", needs: null },
  { key: "this_quarter", label: "Current quarter", needs: null }, { key: "previous_quarter", label: "Previous quarter", needs: null },
  { key: "q1", label: "First quarter", needs: "year" }, { key: "q2", label: "Second quarter", needs: "year" },
  { key: "q3", label: "Third quarter", needs: "year" }, { key: "q4", label: "Fourth quarter", needs: "year" },
  { key: "h1", label: "First half of the year", needs: "year" }, { key: "h2", label: "Second half of the year", needs: "year" },
  { key: "this_year", label: "Current calendar year", needs: null }, { key: "previous_year", label: "Previous calendar year", needs: null },
  { key: "year", label: "Calendar year", needs: "year" },
  { key: "this_session", label: "Current academic session", needs: null }, { key: "previous_session", label: "Previous academic session", needs: null },
  { key: "session", label: "Academic session", needs: "session" }, { key: "custom", label: "Custom dates", needs: "range" },
];
const NEEDS: Record<string, PeriodPreset["needs"]> = Object.fromEntries(PERIOD_FALLBACK.map((p) => [p.key, p.needs]));
const PERIOD_KEYS = new Set<string>(PERIOD_FALLBACK.map((p) => p.key));

// ---------------------------------------------------------------------------------------------------------------- the query

/** what the report page's address holds: the period, whether to compare, and the enquiry's filters (the report reads only some of them) */
export interface IncomeQuery {
  period: PeriodKey; year: string; periodSession: string; from: string; to: string; compare: boolean; filters: EnquiryFilters;
  /** the series the API leaves out of a window over 400 days, asked for (the page's "show the charts" button) */
  series: boolean;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** the query of a page's search parameters: this month by default; anything else is ignored */
export function readIncomeQuery(p: Record<string, string | string[] | undefined>): IncomeQuery {
  const one = (k: string) => { const v = p[k]; return (typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "").trim(); };
  const period = one("period");
  const year = one("year");
  const periodSession = one("periodSession");
  const from = one("from"), to = one("to");
  return {
    period: (PERIOD_KEYS.has(period) ? period : "this_month") as PeriodKey,
    year: /^\d{4}$/.test(year) ? year : "",
    periodSession: /^\d{4}\/\d{4}$/.test(periodSession) ? periodSession : "",
    from: ISO_DAY.test(from) ? from : "", to: ISO_DAY.test(to) ? to : "",
    compare: one("cmp") === "1", series: one("series") === "1",
    filters: readFilters(p),
  };
}

/** the report reads these filters only: a report is a summary, not a search (no reference, receipt, name, number, JAMB number, search or
 *  sort), its dates are the period's, and the item and the money-received flag are the drill-down's — the ONE list both the API's query
 *  and a drill-down's address are made from, so a name typed into the address bar reaches neither */
const DROPPED: (keyof EnquiryFilters)[] = ["preset", "ref", "receipt", "name", "number", "jamb", "q", "sort", "item", "received", "from", "to"];
export function reportFilters(q: IncomeQuery): EnquiryFilters {
  const f: EnquiryFilters = { ...EMPTY_FILTERS, ...q.filters };
  for (const k of DROPPED) f[k] = "";
  return f;
}

/** the period's own parameters, in the address's order */
function periodParams(q: IncomeQuery, asApi: boolean): URLSearchParams {
  const u = new URLSearchParams();
  u.set("period", q.period);
  const needs = NEEDS[q.period];
  if (needs === "year" && q.year) u.set("year", q.year);
  if (needs === "session" && q.periodSession) u.set("periodSession", q.periodSession);
  if (q.period === "custom") { if (q.from) u.set("from", q.from); if (q.to) u.set("to", q.to); }
  if (q.compare) u.set(asApi ? "compare" : "cmp", "1");
  if (q.series) u.set("series", "1");
  return u;
}

/** the query string the API's report and consolidated endpoints read */
export function incomeApiQuery(q: IncomeQuery, extra: Record<string, string | number | null | undefined> = {}): string {
  const head = periodParams(q, true).toString();
  const rest = apiQuery(reportFilters(q), extra);
  return rest ? `${head}&${rest}` : head;
}

/** the address of the page for a query (cmp=1 for a comparison) */
export function incomeHref(base: string, q: IncomeQuery): string {
  const u = periodParams(q, false);
  const f = reportFilters(q);
  for (const k of FILTER_KEYS) if (f[k]) u.set(k, f[k]);
  return `${base}?${u.toString()}`;
}

/** whether the controls hold a query other than the one on show: the report must be generated again before it is printed or exported */
export function isDirty(draft: IncomeQuery, displayed: IncomeQuery): boolean {
  return incomeHref("", draft) !== incomeHref("", displayed);
}

export function withIncomeQuery(q: IncomeQuery, patch: Partial<IncomeQuery>): IncomeQuery {
  return { ...q, ...patch, filters: patch.filters ?? q.filters };
}

/** "INCOME PER LINE ITEMS FROM 2026-10-01 TO 2026-10-31" — the API's title */
export function incomeHeading(from: string, to: string): string {
  return `INCOME PER LINE ITEMS FROM ${from} TO ${to}`;
}

// ---------------------------------------------------------------------------------------------------------------- the API's answers

export interface IncomeOptions extends Omit<EnquiryOptions, "categories"> {
  categories: { code: string; label: string; purpose: string | null; revenue: boolean; obligation: boolean; item?: string; active?: boolean }[];
  currentSession: string | null; today: string; year: number;
  sessionDates: { name: string; startsOn: string; endsOn: string; state: string }[];
  periods: PeriodPreset[];
  canConfigure: { labels: boolean; grants: boolean };
}

export interface IncomePeriod { key: string; label: string; from: string; to: string; partial: boolean; session: string | null; startsBeforeSession: boolean }
export interface IncomeScope { kind: "UNIVERSITY" | "COLLEGE" | "FACULTY"; label: string; categoriesAssigned: string[] | null; unresolved: boolean }
export interface IncomeItem { sn: number; item: string; count: number; amount: number; refunds: number; reversals: number; reversalCount: number; categories: string[] }
export interface IncomeCards {
  transactions: number; gross: number; refunds: number; unsourcedRefunds: number; reversals: number; net: number; categories: number; studentsPaid: number; applicantsPaid: number;
}
export interface IncomeOtherLine { item: string; refunds: number; reversalCount: number; reversals: number; walletCount: number; wallet: number; carriedCount: number; carried: number }
export interface IncomeApart {
  wallet: { count: number; amount: number }; carried: { count: number; amount: number }; funders: { amount: number };
  otherLines: IncomeOtherLine[]; unattributed: { count: number; amount: number } | null;
}
/** one point of a series (month, quarter, faculty, department, programme, session); pick:false = a bar a click opens nothing for */
export interface SeriesPoint { key: string; label?: string; count: number; amount: number; refunds?: number; reversals?: number; pick?: boolean }
export interface IncomeSeries { month: SeriesPoint[]; quarter: SeriesPoint[]; faculty: SeriesPoint[]; department: SeriesPoint[]; programme: SeriesPoint[]; session: SeriesPoint[] }
export interface CountAmount { count: number; amount: number }
export interface IncomeCompareCard { previous: number; current: number; difference: number; percent: number | null }
export interface IncomeCompareItem {
  item: string; previous: CountAmount; current: CountAmount; difference: CountAmount; percent: { count: number | null; amount: number | null };
}
export type IncomeComparison =
  | { available: false; reason: string }
  | {
    available: true; currentPartial: boolean; previous: { key: string; label: string; from: string; to: string };
    cards: Record<"transactions" | "gross" | "refunds" | "unsourcedRefunds" | "reversals" | "net", IncomeCompareCard>;
    items: IncomeCompareItem[];
    total: { previous: CountAmount; current: CountAmount; difference: CountAmount; percent: { count: number | null; amount: number | null } };
  };
export interface IncomeReportData {
  title: string; generatedAt: string; generatedBy: string | null; office: string; officeLabel: string; asOf: string;
  /** the audit row this read wrote; a print, a PDF and a workbook name it when they are recorded */
  accessId: string;
  period: IncomePeriod; scope: IncomeScope; filters: [string, string][];
  items: IncomeItem[]; total: CountAmount; cards: IncomeCards; apart: IncomeApart;
  series: IncomeSeries | null; seriesSkipped?: boolean;
  comparison: IncomeComparison | null;
  reconciliation: { ok: boolean; problems: string[] };
  notes: string[]; applied: Record<string, unknown>;
}
export interface IncomeConsolidatedData {
  title: string; generatedAt: string; generatedBy: string | null; office: string; officeLabel: string; asOf: string; accessId: string;
  period: IncomePeriod; scope: IncomeScope; filters: [string, string][]; applied: Record<string, unknown>; notes: string[];
  overall: { items: IncomeItem[]; total: CountAmount; cards: IncomeCards; apart: IncomeApart };
  scopeKind: "FACULTY" | "DEPARTMENT" | "PROGRAMME";
  scopes: { code: string; name: string; items: { sn: number; item: string; count: number; amount: number }[]; total: CountAmount }[];
  reconciliation: { ok: boolean; problems: string[] };
}

// ---------------------------------------------------------------------------------------------------------------- figures as printed

/** a count: "1,234" */
export function formatCount(n: number): string {
  return Math.round(Number(n) || 0).toLocaleString("en-GB");
}

/** an amount: "1,234,567.00" — two decimals, commas, the kobo rounded; no symbol */
export function formatAmount(n: number): string {
  const v = Number(n) || 0;
  const k = Math.round(Math.abs(v) * 100 + 1e-6);
  const whole = Math.floor(k / 100);
  const frac = String(k % 100).padStart(2, "0");
  return `${v < 0 && k > 0 ? "-" : ""}${whole.toLocaleString("en-GB")}.${frac}`;
}

/** "₦1,234,567.00" (a negative as "-₦1,234.00") */
export function formatNaira(n: number): string {
  const a = formatAmount(n);
  return a.startsWith("-") ? `-₦${a.slice(1)}` : `₦${a}`;
}

/** a percentage change in words: "+12.50%", "−3.00%"; nothing before ("new" when there is something now, a dash when both are nought) */
export function percentWords(p: number | null, current?: number): string {
  if (p == null) return current != null && current > 0 ? "new" : "—";
  const abs = Math.abs(p).toFixed(2);
  if (Number(abs) === 0) return "0.00%";
  return `${p > 0 ? "+" : "−"}${abs}%`;
}

/** a difference in Naira with its sign: "+₦10.00", "−₦10.00" */
export function signedNaira(n: number): string {
  const a = formatAmount(Math.abs(n));
  return a === "0.00" ? "₦0.00" : `${n > 0 ? "+" : "−"}₦${a}`;
}

/** the one spelling of the table's headers: on the screen, on the paper and in every sheet */
export const TABLE_HEADERS = ["SN", "ITEM", "COUNT", "AMOUNT"] as const;

/** the table as it is printed: the server's rows, SN as the server numbered them, and the GRAND TOTAL from the server's total (never added up here) */
export function tableRows(r: Pick<IncomeReportData, "items" | "total">): (string | number)[][] {
  return [...r.items.map((i) => [i.sn, i.item, i.count, i.amount]), ["", "GRAND TOTAL", r.total.count, r.total.amount]];
}

// ---------------------------------------------------------------------------------------------------------------- what a click opens

/** the enquiry's address for one item: the payments that make its COUNT and AMOUNT, read at the report's own instant (asOf) so that
 *  COUNT = the rows opened also for a period still open */
export function drillHref(r: Pick<IncomeReportData, "period" | "asOf">, item: string, q: IncomeQuery): string {
  const f: EnquiryFilters = { ...reportFilters(q), item, received: "1", from: r.period.from, to: r.period.to, preset: "custom" };
  const u = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) u.set(k, f[k]);
  u.set("asOf", r.asOf);
  return `/finance/enquiry?${u.toString()}`;
}

/** the first and last day of a month written YYYY-MM */
export function monthRange(key: string): { from: string; to: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return { from: "", to: "" };
  const y = Number(m[1]), mo = Number(m[2]);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m[1]}-${m[2]}-01`, to: `${m[1]}-${m[2]}-${String(last).padStart(2, "0")}` };
}

/** the first and last day of a quarter written YYYY-Qn */
export function quarterRange(key: string): { from: string; to: string } {
  const m = /^(\d{4})-Q([1-4])$/.exec(key);
  if (!m) return { from: "", to: "" };
  const q = Number(m[2]);
  const first = String((q - 1) * 3 + 1).padStart(2, "0"), last = String(q * 3).padStart(2, "0");
  return { from: `${m[1]}-${first}-01`, to: monthRange(`${m[1]}-${last}`).to };
}

/** the key a remainder bar carries: a bar that opens nothing */
export const OTHER_KEY = "__other__";

/** the biggest `limit` points by amount, and the rest as one remainder bar that opens nothing; a point whose key is '' (not attributed,
 *  no session) opens nothing either. For items, faculties, departments, programmes and sessions — never for months or quarters. */
export function seriesPoints(series: SeriesPoint[], limit: number, otherLabel = "Other"): SeriesPoint[] {
  const ranked = series.map((p, i) => ({ p, i })).sort((a, b) => b.p.amount - a.p.amount || a.i - b.i).map((x) => x.p);
  const top = ranked.slice(0, Math.max(0, limit)).map((p) => ({ ...p, pick: p.key !== "" && p.pick !== false }));
  const rest = ranked.slice(Math.max(0, limit));
  if (rest.length) {
    top.push({
      key: OTHER_KEY, label: otherLabel, pick: false, count: rest.reduce((a, p) => a + p.count, 0),
      amount: rest.reduce((a, p) => a + Math.round(p.amount * 100), 0) / 100,
    });
  }
  return top;
}

/** the last n points in the order they came (months and quarters are chronological, never re-ranked) */
export function lastN<T>(series: T[], n: number): T[] {
  return n >= series.length ? [...series] : series.slice(series.length - n);
}

/** the address a chart click opens; null for the remainder bar and for the bar of no faculty, department, programme or session */
export function chartPick(kind: "item" | "month" | "quarter" | "faculty" | "department" | "programme" | "session", key: string, r: Pick<IncomeReportData, "period" | "asOf">,
  q: IncomeQuery, today: string): string | null {
  if (key === "" || key === OTHER_KEY) return null;
  const here = (patch: Partial<IncomeQuery>) => incomeHref("/finance/income", withIncomeQuery(q, patch));
  const withFilter = (patch: Partial<EnquiryFilters>) => here({ filters: withFilters(q.filters, patch) });
  switch (kind) {
    case "item": return drillHref(r, key, q);
    case "month": case "quarter": {
      const range = kind === "month" ? monthRange(key) : quarterRange(key);
      if (!range.from) return null;
      // the current month is a partial one: it ends today (the server's Lagos date), never after it
      const to = today && range.to > today ? today : range.to;
      if (range.from > to) return null;
      return here({ period: "custom", from: range.from, to, year: "", periodSession: "" });
    }
    case "faculty": return withFilter({ faculty: key });
    case "department": return withFilter({ dept: key });
    case "programme": return withFilter({ programme: key });
    case "session": return withFilter({ session: key });
    default: return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------- the paper's parameters

/** the number of days from one ISO day to another, both counted */
export function daysInclusive(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`), b = Date.parse(`${to}T00:00:00Z`);
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.round((b - a) / 86_400_000) + 1;
}

/** the labelled block the paper and the workbook carry: scope, period, filters, comparison, and when and by whom (the server's Lagos times) */
export function parameterLines(r: Pick<IncomeReportData, "scope" | "period" | "filters" | "comparison" | "generatedAt" | "asOf" | "generatedBy">): [string, string][] {
  const p = r.period;
  const out: [string, string][] = [["Scope", r.scope.label]];
  out.push(["Period", `${p.label}: ${p.from} to ${p.to}${p.partial ? " (to date)" : ""}${p.startsBeforeSession ? `; from ${p.from}, after the previous session closed` : ""}`]);
  for (const [k, v] of r.filters) out.push([k, v]);
  const c = r.comparison;
  if (c && c.available) out.push(["Compared with", `${c.previous.label}: ${c.previous.from} to ${c.previous.to}`]);
  out.push(["Generated", lagosDateTime(r.generatedAt)]);
  out.push(["As of", lagosDateTime(r.asOf)]);
  if (r.generatedBy) out.push(["Generated by", r.generatedBy]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------- the check

/** the kobo of a figure: sums are made in whole kobo, never in doubles (0.1 + 0.2 is not 0.3) */
export const kobo = (x: number): number => Math.round((Number(x) || 0) * 100);

type ReconcileInput = Pick<IncomeReportData, "items" | "total" | "cards" | "apart"> & { reconciliation?: IncomeReportData["reconciliation"]; series?: IncomeSeries | null };

/** a client check of the server's figures: the items add up to the total and the gross, the net is gross less refunds and the refunds
 *  naming no payment, every series adds up to the gross. It never replaces a figure; a false answer disables the print and the export
 *  buttons and the builders refuse to build. The server's own answer counts too. */
export function reconciles(r: ReconcileInput): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  if (r.reconciliation && !r.reconciliation.ok) {
    if (r.reconciliation.problems.length) problems.push(...r.reconciliation.problems);
    else problems.push("The server's own check of the figures did not pass.");
  }
  const sum = (xs: number[]) => xs.reduce((a, x) => a + kobo(x), 0);
  if (sum(r.items.map((i) => i.amount)) !== kobo(r.total.amount)) problems.push("The items' amounts do not add up to the grand total.");
  if (kobo(r.total.amount) !== kobo(r.cards.gross)) problems.push("The grand total is not the gross collections.");
  if (r.items.reduce((a, i) => a + i.count, 0) !== r.total.count) problems.push("The items' counts do not add up to the grand total.");
  if (r.total.count !== r.cards.transactions) problems.push("The grand total's count is not the number of transactions.");
  if (kobo(r.cards.gross) - kobo(r.cards.refunds) - kobo(r.cards.unsourcedRefunds) !== kobo(r.cards.net)) problems.push("The net collections are not the gross less the refunds.");
  if (sum(r.items.map((i) => i.refunds)) + sum(r.apart.otherLines.map((l) => l.refunds)) !== kobo(r.cards.refunds)) problems.push("The refunds of the lines do not add up to the total refunds.");
  const s = r.series;
  if (s) {
    for (const [name, list] of Object.entries(s) as [string, SeriesPoint[]][]) {
      const extra = name === "faculty" && !list.some((p) => p.key === "") ? kobo(r.apart.unattributed?.amount ?? 0) : 0;
      if (sum(list.map((p) => p.amount)) + extra !== kobo(r.cards.gross)) problems.push(`The ${name} series does not add up to the gross collections.`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/** the consolidated answer's check: its overall figures reconcile and each item's scopes add up to the overall line */
export function reconcilesConsolidated(c: IncomeConsolidatedData): { ok: boolean; problems: string[] } {
  const base = reconciles({ ...c.overall, reconciliation: c.reconciliation });
  const problems = [...base.problems];
  const by = new Map<string, { count: number; amount: number }>();
  for (const s of c.scopes) {
    for (const i of s.items) {
      const a = by.get(i.item) ?? { count: 0, amount: 0 };
      by.set(i.item, { count: a.count + i.count, amount: a.amount + kobo(i.amount) });
    }
  }
  for (const i of c.overall.items) {
    const a = by.get(i.item) ?? { count: 0, amount: 0 };
    if (a.count !== i.count || a.amount !== kobo(i.amount)) problems.push(`The scopes do not add up to the line ${i.item}.`);
  }
  return { ok: problems.length === 0, problems };
}

// ---------------------------------------------------------------------------------------------------------------- the pages' small rules

/** the words of a scope the report cannot be shown for: a grant that names no faculty on the register; null when it can */
export function scopeProblem(o: { scope?: { kind: string; unresolved?: boolean } }): string | null {
  if (!o.scope?.unresolved) return null;
  return o.scope.kind === "COLLEGE"
    ? "The College's faculties are not on the register for your office, so no figure can be shown. Ask the Registry to correct the grant."
    : "Your Faculty Financial Controller grant names no faculty on the register, so no figure can be shown. Ask the Registry to correct the grant.";
}

/** the words for what an access-log row of the income report did: from its filters' action */
export function accessActionWords(filtersJson: string | null): string {
  if (!filtersJson) return "";
  let action: unknown;
  try { action = (JSON.parse(filtersJson) as Record<string, unknown> | null)?.action; } catch { return ""; }
  switch (action) {
    case "GENERATE": return "generated";
    case "PRINT": return "printed";
    case "EXPORT_XLSX": return "Excel";
    case "EXPORT_PDF": return "PDF";
    case "EXPORT_CONSOLIDATED": return "consolidated Excel";
    default: return "";
  }
}

/** the actions that took the figures out of the portal (the access log draws them as warnings) */
export function isTakenOut(filtersJson: string | null): boolean {
  return ["printed", "Excel", "PDF", "consolidated Excel"].includes(accessActionWords(filtersJson));
}

/** a Pay Point code (S001, S004…) standing as a word of its own — none may appear on a report, a print or a sheet */
export function containsPayPointCode(text: string): boolean {
  return /(^|[^A-Za-z0-9])S\d{3}([^A-Za-z0-9]|$)/.test(text);
}

/** why the Preview, Print, PDF and Excel buttons are off, in words the page shows beside them (and the buttons name by aria-describedby);
 *  reason null when they are on. A changed control comes first: the figures on show are not the ones the controls describe. */
export function fileButtonsState(s: { hasReport: boolean; dirty: boolean; reconciled: boolean; items: number; scopeUnresolved?: boolean }):
  { reason: string | null; role: "status" | "alert" | null } {
  if (s.scopeUnresolved) return { reason: "No figure can be shown for your office until its grant names a faculty on the register.", role: "alert" };
  if (!s.hasReport) return { reason: "Correct the period or the filters and generate the report; nothing can be printed or exported until it is read.", role: "status" };
  if (s.dirty) return { reason: "Generate the report to apply your changes", role: "status" };
  if (!s.reconciled) return { reason: "NOT FOR ISSUE: the figures do not reconcile, so nothing can be printed or exported.", role: "alert" };
  if (s.items === 0) return { reason: "No payment was received in this period for these filters, so there is nothing to print or export.", role: "status" };
  return { reason: null, role: null };
}
