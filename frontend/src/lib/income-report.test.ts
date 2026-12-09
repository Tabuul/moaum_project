import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PERIOD_FALLBACK, TABLE_HEADERS, accessActionWords, fileButtonsState, chartPick, containsPayPointCode, daysInclusive, drillHref, formatAmount, formatCount, formatNaira, incomeApiQuery,
  incomeHeading, incomeHref, isDirty, isTakenOut, kobo, lastN, monthRange, parameterLines, percentWords, quarterRange, readIncomeQuery, reconciles, reconcilesConsolidated,
  reportFilters, scopeProblem, seriesPoints, signedNaira, tableRows, withIncomeQuery, type IncomeQuery,
} from "./income-report.ts";
import { EMPTY_FILTERS, FILTER_KEYS, withFilters } from "./payment-enquiry.ts";
import { ASOF, sampleConsolidated, sampleReport } from "./income-report-fixture.ts";

const Q = (p: Record<string, string | string[] | undefined> = {}): IncomeQuery => readIncomeQuery(p);

test("the query is read from the address: this month by default, a period the page does not know is this month, a bad year or date is dropped", () => {
  const d = Q();
  assert.equal(d.period, "this_month");
  assert.equal(d.compare, false);
  assert.equal(d.series, false);
  assert.equal(d.year, "");
  const q = Q({ period: "q4", year: "2025", cmp: "1", faculty: "BAMS", periodSession: "2025/2026", from: "2026-12-01", to: "12/2026" });
  assert.deepEqual([q.period, q.year, q.compare, q.filters.faculty, q.periodSession, q.from, q.to], ["q4", "2025", true, "BAMS", "2025/2026", "2026-12-01", ""]);
  assert.equal(Q({ period: "nonsense" }).period, "this_month");
  assert.equal(Q({ year: "20x5" }).year, "");
  assert.equal(Q({ periodSession: "2025-2026" }).periodSession, "");
  assert.equal(Q({ period: ["today", "custom"] }).period, "today");
});

test("the API's query carries the period, the comparison and the filters the report reads; dates only for a custom period; a search is never carried", () => {
  const q = Q({ period: "custom", from: "2026-10-01", to: "2026-10-31", cmp: "1", session: "2025/2026", category: "SCHOOL_FEES,GST", status: "SUCCESSFUL" });
  const u = new URLSearchParams(incomeApiQuery(q));
  assert.deepEqual([u.get("period"), u.get("from"), u.get("to"), u.get("compare"), u.get("session")], ["custom", "2026-10-01", "2026-10-31", "1", "2025/2026"]);
  assert.deepEqual(u.getAll("category"), ["SCHOOL_FEES", "GST"]);
  assert.equal(u.get("cmp"), null);
  // a preset has no dates of its own on the wire; a filter's dates are never sent (the period is the dates)
  const m = new URLSearchParams(incomeApiQuery(Q({ period: "this_month", from: "2026-10-01", to: "2026-10-31" })));
  assert.equal(m.get("from"), null);
  assert.equal(m.get("to"), null);
  // the year is sent for a period that needs one, the session for "an academic session", and neither for another
  assert.equal(new URLSearchParams(incomeApiQuery(Q({ period: "q1", year: "2025" }))).get("year"), "2025");
  assert.equal(new URLSearchParams(incomeApiQuery(Q({ period: "today", year: "2025" }))).get("year"), null);
  assert.equal(new URLSearchParams(incomeApiQuery(Q({ period: "session", periodSession: "2025/2026" }))).get("periodSession"), "2025/2026");
  assert.equal(new URLSearchParams(incomeApiQuery(Q({ period: "this_session", periodSession: "2025/2026" }))).get("periodSession"), null);
  assert.equal(new URLSearchParams(incomeApiQuery(Q({ series: "1" }))).get("series"), "1");
  assert.equal(new URLSearchParams(incomeApiQuery(Q(), { limit: 5, after: null })).get("limit"), "5");
  // the keys a summary is not a search for: dropped, even when typed into the address
  const typed = Q({ ref: "R1", receipt: "RC1", name: "ada", number: "MOAUM/1", jamb: "J1", q: "x", sort: "date_desc", item: "SCHOOL FEES", received: "1", preset: "today", faculty: "BAMS" });
  const k = [...new URLSearchParams(incomeApiQuery(typed)).keys()];
  assert.deepEqual(k.sort(), ["faculty", "period"]);
  assert.equal(incomeHref("/finance/income", typed), "/finance/income?period=this_month&faculty=BAMS");
});

test("the page address round-trips the query, a comparison is cmp=1, and the filter bar's draft is dirty only when the address would change", () => {
  const q = Q({ period: "custom", from: "2026-10-01", to: "2026-10-31", cmp: "1", level: "300", series: "1" });
  const href = incomeHref("/finance/income", q);
  assert.equal(href, "/finance/income?period=custom&from=2026-10-01&to=2026-10-31&cmp=1&series=1&level=300");
  const back = Q(Object.fromEntries(new URL(href, "http://x").searchParams));
  assert.equal(incomeHref("/finance/income", back), href);
  assert.equal(isDirty(q, back), false);
  assert.equal(isDirty(withIncomeQuery(q, { compare: false }), q), true);
  assert.equal(isDirty(withIncomeQuery(q, { filters: withFilters(q.filters, { faculty: "BAMS" }) }), q), true);
  // a hand-typed name is in neither address, so it does not make the page dirty
  assert.equal(isDirty(withIncomeQuery(q, { filters: { ...q.filters, name: "ada" } }), q), false);
  // a field the period does not use is not in the address either
  assert.equal(isDirty(withIncomeQuery(Q({ period: "today" }), { year: "2025" }), Q({ period: "today" })), false);
});

test("the heading is the API's title, written with both dates", () => {
  assert.equal(incomeHeading("2026-10-01", "2026-10-31"), "INCOME PER LINE ITEMS FROM 2026-10-01 TO 2026-10-31");
  assert.equal(incomeHeading(sampleReport().period.from, sampleReport().period.to), sampleReport().title);
});

test("amounts are written with two decimals and commas, the kobo rounded, and a count with commas", () => {
  assert.equal(formatAmount(0), "0.00");
  assert.equal(formatAmount(1234567.5), "1,234,567.50");
  assert.equal(formatAmount(0.005), "0.01");
  assert.equal(formatAmount(1.005), "1.01");
  assert.equal(formatAmount(999.994), "999.99");
  assert.equal(formatAmount(-1234.5), "-1,234.50");
  assert.equal(formatAmount(-0.001), "0.00");
  assert.equal(formatAmount(1e9), "1,000,000,000.00");
  assert.equal(formatNaira(1234567), "₦1,234,567.00");
  assert.equal(formatNaira(-5), "-₦5.00");
  assert.equal(formatCount(1234), "1,234");
  assert.equal(formatCount(0), "0");
});

test("a change is written with its sign: new when there was nothing before, a dash when there is nothing at all", () => {
  assert.equal(percentWords(12.5), "+12.50%");
  assert.equal(percentWords(-3), "−3.00%");
  assert.equal(percentWords(0), "0.00%");
  assert.equal(percentWords(-0.001), "0.00%");
  assert.equal(percentWords(null, 5), "new");
  assert.equal(percentWords(null, 0), "—");
  assert.equal(percentWords(null), "—");
  assert.equal(signedNaira(10), "+₦10.00");
  assert.equal(signedNaira(-10), "−₦10.00");
  assert.equal(signedNaira(0), "₦0.00");
  assert.equal(signedNaira(1234.5), "+₦1,234.50");
});

test("the table is the server's rows with SN as numbered, headed SN ITEM COUNT AMOUNT, and the GRAND TOTAL is the server's total, never added up here", () => {
  assert.deepEqual([...TABLE_HEADERS], ["SN", "ITEM", "COUNT", "AMOUNT"]);
  const r = sampleReport();
  const rows = tableRows(r);
  assert.equal(rows.length, r.items.length + 1);
  assert.deepEqual(rows.map((x) => x[0]).slice(0, 3), [1, 2, 3]);
  assert.deepEqual(rows[rows.length - 1], ["", "GRAND TOTAL", 15, 735000.5]);
  // a deliberately inconsistent response shows the server's total, not a sum
  const odd = sampleReport({ total: { count: 99, amount: 1 } });
  assert.deepEqual(tableRows(odd)[odd.items.length], ["", "GRAND TOTAL", 99, 1]);
});

test("a click on an item opens the enquiry on the payments that make its figures: the item, money received, the dates, the report's own instant and the filters", () => {
  const q = Q({ period: "this_month", session: "2025/2026", faculty: "BAMS", category: "SCHOOL_FEES,GST", cmp: "1" });
  const r = sampleReport();
  const href = drillHref(r, "A & B/C", q);
  const u = new URL(href, "http://x");
  assert.equal(u.pathname, "/finance/enquiry");
  assert.deepEqual([u.searchParams.get("item"), u.searchParams.get("received"), u.searchParams.get("from"), u.searchParams.get("to")], ["A & B/C", "1", "2026-12-01", "2026-12-08"]);
  assert.equal(u.searchParams.get("asOf"), ASOF);
  assert.deepEqual([u.searchParams.get("session"), u.searchParams.get("faculty"), u.searchParams.get("category")], ["2025/2026", "BAMS", "SCHOOL_FEES,GST"]);
  assert.equal(u.searchParams.get("status"), null, "never a status unless one was chosen");
  assert.ok(href.includes("A+%26+B%2FC") || href.includes("A%20%26%20B%2FC"), "the & and / of an item are encoded");
  assert.equal(drillHref(r, "X", Q({ status: "SUCCESSFUL" })).includes("status=SUCCESSFUL"), true);
  // the typed search keys reach neither the report's query nor the drill-down
  const typed = Q({ name: "ada", number: "N1", q: "x", ref: "R", receipt: "C", jamb: "J", sort: "date_asc", faculty: "BAMS" });
  const drillKeys = new Set([...new URL(drillHref(r, "X", typed), "http://x").searchParams.keys()]);
  const apiKeys = new Set([...new URLSearchParams(incomeApiQuery(typed)).keys()]);
  const only = (s: Set<string>, drop: string[]) => [...s].filter((k) => !drop.includes(k)).sort();
  assert.deepEqual(only(drillKeys, ["item", "received", "asOf", "from", "to", "preset"]), only(apiKeys, ["period", "compare"]));
  assert.deepEqual(only(drillKeys, ["item", "received", "asOf", "from", "to", "preset"]), ["faculty"]);
});

test("the report's filters are one list: a search, the dates and the drill-down's keys are blanked, everything else kept", () => {
  const q = Q({ session: "2025/2026", level: "300", name: "ada", ref: "R", item: "X", received: "1", from: "2026-01-01", preset: "custom" });
  const f = reportFilters(q);
  assert.equal(f.session, "2025/2026");
  assert.equal(f.level, "300");
  for (const k of ["name", "ref", "item", "received", "from", "to", "preset", "q", "sort", "number", "jamb", "receipt"] as const) assert.equal(f[k], "", k);
  assert.ok(FILTER_KEYS.every((k) => k in f));
  assert.notEqual(f, EMPTY_FILTERS);
});

test("months and quarters have their first and last day, a leap February included", () => {
  assert.deepEqual(monthRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(monthRange("2026-13"), { from: "", to: "" });
  assert.deepEqual(quarterRange("2026-Q4"), { from: "2026-10-01", to: "2026-12-31" });
  assert.deepEqual(quarterRange("2028-Q1"), { from: "2028-01-01", to: "2028-03-31" });
  assert.deepEqual(quarterRange("2026-Q2"), { from: "2026-04-01", to: "2026-06-30" });
  assert.deepEqual(quarterRange("2026-Q5"), { from: "", to: "" });
  assert.equal(daysInclusive("2026-12-01", "2026-12-08"), 8);
  assert.equal(daysInclusive("2026-12-01", "2026-12-01"), 1);
});

test("a chart click opens the report or the enquiry for what it shows: the item's payments, a month or quarter as custom dates capped at the server's today, a filter; nothing for a remainder or a bar of none", () => {
  const q = Q({ period: "this_year", cmp: "1", level: "200" });
  const r = sampleReport();
  assert.ok(chartPick("item", "SCHOOL FEES", r, q, "2026-12-08")?.startsWith("/finance/enquiry?"));
  assert.ok(chartPick("item", "SCHOOL FEES", r, q, "2026-12-08")?.includes(`asOf=${encodeURIComponent(ASOF)}`));
  assert.equal(chartPick("item", "__other__", r, q, "2026-12-08"), null, "the remainder bar");
  assert.equal(chartPick("faculty", "", r, q, "2026-12-08"), null, "the bar of no faculty");
  assert.equal(chartPick("session", "", r, q, "2026-12-08"), null);
  // the current month ends today, a past one on its last day
  const cur = new URL(chartPick("month", "2026-12", r, q, "2026-12-08")!, "http://x");
  assert.deepEqual([cur.searchParams.get("period"), cur.searchParams.get("from"), cur.searchParams.get("to")], ["custom", "2026-12-01", "2026-12-08"]);
  const past = new URL(chartPick("month", "2026-02", r, q, "2026-12-08")!, "http://x");
  assert.deepEqual([past.searchParams.get("from"), past.searchParams.get("to")], ["2026-02-01", "2026-02-28"]);
  const quarter = new URL(chartPick("quarter", "2026-Q4", r, q, "2026-12-08")!, "http://x");
  assert.deepEqual([quarter.searchParams.get("from"), quarter.searchParams.get("to")], ["2026-10-01", "2026-12-08"]);
  assert.equal(chartPick("month", "2027-01", r, q, "2026-12-08"), null, "a month that has not begun");
  assert.equal(chartPick("month", "garbage", r, q, "2026-12-08"), null);
  // the comparison and the other filters are kept; the year and the preset's own fields are not
  assert.equal(cur.searchParams.get("cmp"), "1");
  assert.equal(cur.searchParams.get("level"), "200");
  const fac = new URL(chartPick("faculty", "BAMS", r, q, "2026-12-08")!, "http://x");
  assert.deepEqual([fac.pathname, fac.searchParams.get("faculty"), fac.searchParams.get("period"), fac.searchParams.get("level")], ["/finance/income", "BAMS", "this_year", "200"]);
  const dept = new URL(chartPick("department", "ANA", r, withIncomeQuery(q, { filters: withFilters(q.filters, { faculty: "BAMS" }) }), "2026-12-08")!, "http://x");
  assert.deepEqual([dept.searchParams.get("dept"), dept.searchParams.get("faculty")], ["ANA", "BAMS"]);
  assert.equal(new URL(chartPick("programme", "C00061", r, q, "x")!, "http://x").searchParams.get("programme"), "C00061");
  assert.equal(new URL(chartPick("session", "2025/2026", r, q, "x")!, "http://x").searchParams.get("session"), "2025/2026");
});

test("a series keeps its biggest bars and one remainder that opens nothing; months and quarters are cut from the end, never re-ranked", () => {
  const s = Array.from({ length: 15 }, (_, i) => ({ key: `K${i}`, count: 1, amount: (i + 1) * 10 }));
  const top = seriesPoints(s, 12, "Other items");
  assert.equal(top.length, 13);
  assert.equal(top[0].key, "K14");
  assert.equal(top[11].key, "K3");
  assert.deepEqual([top[12].key, top[12].label, top[12].pick, top[12].amount, top[12].count], ["__other__", "Other items", false, 60, 3]);
  assert.ok(top.slice(0, 12).every((p) => p.pick === true));
  assert.equal(seriesPoints(s.slice(0, 3), 12).length, 3, "no remainder when nothing is left over");
  assert.equal(seriesPoints([{ key: "", count: 1, amount: 5 }, { key: "X", count: 1, amount: 4 }], 5).find((p) => p.key === "")?.pick, false);
  const months = Array.from({ length: 30 }, (_, i) => ({ key: `m${i}`, count: 1, amount: 30 - i }));
  assert.deepEqual(lastN(months, 24).map((p) => p.key), months.slice(6).map((p) => p.key));
  assert.equal(lastN(months.slice(0, 3), 24).length, 3);
});

test("the paper's parameters: scope, the period (to date when open, from the day after the previous session when it starts early), filters, comparison, Lagos times", () => {
  const r = sampleReport();
  const lines = parameterLines(r);
  assert.deepEqual(lines[0], ["Scope", "Entire University"]);
  assert.deepEqual(lines[1], ["Period", "Current month: 2026-12-01 to 2026-12-08 (to date)"]);
  assert.deepEqual(lines.slice(2, 4), [["Session", "2025/2026"], ["Faculty", "Basic Medical Sciences"]]);
  assert.deepEqual(lines[4], ["Compared with", "Previous month: 2026-11-01 to 2026-11-30"]);
  assert.deepEqual(lines[5], ["Generated", "08 Dec 2026, 09:15"], "the server's time in Lagos, whatever the machine's clock says");
  assert.deepEqual(lines[6], ["As of", "08 Dec 2026, 10:15"]);
  assert.deepEqual(lines[7], ["Generated by", "Bursar, A."]);
  const early = parameterLines(sampleReport({ period: { ...r.period, key: "this_session", label: "Current academic session", from: "2026-09-01", partial: false, startsBeforeSession: true }, comparison: { available: false, reason: "none" }, generatedBy: null }));
  assert.ok(early[1][1].includes("from 2026-09-01, after the previous session closed"));
  assert.ok(!early[1][1].includes("to date"));
  assert.ok(!early.some(([k]) => k === "Compared with" || k === "Generated by"));
});

test("the check of the server's figures is made in whole kobo: 0.10 + 0.20 is 0.30, and a kobo out is found", () => {
  assert.equal(kobo(0.1) + kobo(0.2), kobo(0.3));
  const base = sampleReport();
  assert.equal(reconciles(base).ok, true);
  const mk = (amounts: number[], total: number) => {
    const items = amounts.map((a, i) => ({ ...base.items[0], sn: i + 1, item: `I${i}`, count: 1, amount: a, refunds: 0 }));
    return { ...base, items, total: { count: amounts.length, amount: total }, cards: { ...base.cards, transactions: amounts.length, gross: total, refunds: 0, unsourcedRefunds: 0, net: total },
      apart: { ...base.apart, otherLines: [] }, series: null };
  };
  assert.equal(reconciles(mk([0.1, 0.2], 0.3)).ok, true);
  assert.equal(reconciles(mk([0.1, 0.2], 0.31)).ok, false);
  const bad = reconciles(mk([0.1, 0.2], 0.31));
  assert.ok(bad.problems.length >= 1 && bad.problems.every((p) => typeof p === "string"));
});

test("the check finds a net that is not gross less refunds, a count that does not add up, a series that does not reach the gross, and keeps the server's own words", () => {
  const base = sampleReport();
  assert.equal(reconciles({ ...base, cards: { ...base.cards, net: base.cards.net + 0.01 } }).ok, false, "net");
  assert.equal(reconciles({ ...base, total: { ...base.total, count: 16 } }).ok, false, "count");
  assert.equal(reconciles({ ...base, cards: { ...base.cards, refunds: 11500 } }).ok, false, "refunds of the lines");
  const s = base.series!;
  assert.equal(reconciles({ ...base, series: { ...s, month: [{ key: "2026-12", count: 15, amount: 735000.49 }] } }).ok, false, "a series short of the gross");
  assert.equal(reconciles({ ...base, series: { ...s, faculty: s.faculty.filter((p) => p.key !== "") } }).ok, true, "the faculty series may leave the unattributed bucket to apart");
  assert.equal(reconciles({ ...base, series: null }).ok, true);
  const server = reconciles({ ...base, reconciliation: { ok: false, problems: ["Σ items differs from the gross by 0.01"] } });
  assert.equal(server.ok, false);
  assert.deepEqual(server.problems, ["Σ items differs from the gross by 0.01"]);
  assert.equal(reconciles({ ...base, reconciliation: { ok: false, problems: [] } }).problems.length, 1);
});

test("the consolidated check: its overall reconciles and each line's scopes add up to the overall line", () => {
  const c = sampleConsolidated();
  assert.equal(reconcilesConsolidated(c).ok, true);
  const broken = { ...c, scopes: c.scopes.map((s, i) => (i === 0 ? { ...s, items: s.items.map((x) => (x.item === "GST FEES" ? { ...x, amount: x.amount + 0.01 } : x)) } : s)) };
  const r = reconcilesConsolidated(broken);
  assert.equal(r.ok, false);
  assert.ok(r.problems.some((p) => p.includes("GST FEES")));
  assert.equal(reconcilesConsolidated({ ...c, reconciliation: { ok: false, problems: ["x"] } }).ok, false);
});

test("a Faculty Financial Controller whose grant names no faculty is told so; every other office reads on", () => {
  assert.equal(scopeProblem({ scope: { kind: "FACULTY", unresolved: true } }), "Your Faculty Financial Controller grant names no faculty on the register, so no figure can be shown. Ask the Registry to correct the grant.");
  assert.ok(scopeProblem({ scope: { kind: "COLLEGE", unresolved: true } })?.includes("College"));
  assert.equal(scopeProblem({ scope: { kind: "FACULTY", unresolved: false } }), null);
  assert.equal(scopeProblem({}), null);
});

test("the access log's words for what a row of the income report did, and which rows took the figures out of the portal", () => {
  const f = (a: string) => JSON.stringify({ report: "INCOME", action: a });
  assert.equal(accessActionWords(f("GENERATE")), "generated");
  assert.equal(accessActionWords(f("PRINT")), "printed");
  assert.equal(accessActionWords(f("EXPORT_XLSX")), "Excel");
  assert.equal(accessActionWords(f("EXPORT_PDF")), "PDF");
  assert.equal(accessActionWords(f("EXPORT_CONSOLIDATED")), "consolidated Excel");
  assert.equal(accessActionWords(f("OTHER")), "");
  assert.equal(accessActionWords(null), "");
  assert.equal(accessActionWords("not json"), "");
  assert.equal(accessActionWords("null"), "");
  assert.equal(isTakenOut(f("GENERATE")), false);
  for (const a of ["PRINT", "EXPORT_XLSX", "EXPORT_PDF", "EXPORT_CONSOLIDATED"]) assert.equal(isTakenOut(f(a)), true, a);
});

test("a Pay Point code is a word like S001; a longer word, a level or a word that merely begins with S is not one", () => {
  for (const t of ["S001", "S001 - SCHOOL FEES", "SCHOOL FEES (S004)", "FEES S007.", "x/S123/y"]) assert.equal(containsPayPointCode(t), true, t);
  for (const t of ["SCHOOL FEES", "S1", "S0012 FEES", "PROCESS S1", "100 LEVEL FEES", "ES001", "S0011", ""]) assert.equal(containsPayPointCode(t), false, t);
});

test("the presets are the API's, in order, with what each needs", () => {
  assert.equal(PERIOD_FALLBACK.length, 21);
  assert.deepEqual(PERIOD_FALLBACK.slice(0, 3).map((p) => p.key), ["today", "yesterday", "this_week"]);
  assert.equal(new Set(PERIOD_FALLBACK.map((p) => p.key)).size, 21);
  assert.deepEqual(PERIOD_FALLBACK.filter((p) => p.needs === "year").map((p) => p.key), ["q1", "q2", "q3", "q4", "h1", "h2", "year"]);
  assert.equal(PERIOD_FALLBACK.find((p) => p.key === "session")?.needs, "session");
  assert.equal(PERIOD_FALLBACK.find((p) => p.key === "custom")?.needs, "range");
  assert.equal(PERIOD_FALLBACK.find((p) => p.key === "q4")?.label, "Fourth quarter");
  assert.ok(PERIOD_FALLBACK.every((p) => !containsPayPointCode(p.label)));
});

test("the file buttons say why they are off: a changed control first, then figures that do not reconcile, then nothing to print", () => {
  const on = { hasReport: true, dirty: false, reconciled: true, items: 3 };
  assert.deepEqual(fileButtonsState(on), { reason: null, role: null });
  assert.deepEqual(fileButtonsState({ ...on, dirty: true, reconciled: false }), { reason: "Generate the report to apply your changes", role: "status" });
  assert.equal(fileButtonsState({ ...on, reconciled: false }).role, "alert");
  assert.match(fileButtonsState({ ...on, reconciled: false }).reason ?? "", /NOT FOR ISSUE/);
  assert.match(fileButtonsState({ ...on, items: 0 }).reason ?? "", /nothing to print or export/);
  assert.equal(fileButtonsState({ ...on, hasReport: false }).role, "status");
  assert.equal(fileButtonsState({ ...on, scopeUnresolved: true }).role, "alert");
});
