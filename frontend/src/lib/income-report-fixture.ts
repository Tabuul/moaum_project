/**
 * V815: an invented answer of the API's /finance/income/report, for the income report's tests — the figures are made up and add up
 * (the way the server's do), the times are fixed. Not a test itself.
 */
import type { IncomeConsolidatedData, IncomeItem, IncomeReportData } from "./income-report.ts";

export const ASOF = "2026-12-08T09:15:30.123456Z";
export const GENERATED = "2026-12-08T09:15:31+01:00";

export function sampleItems(): IncomeItem[] {
  return [
    { sn: 1, item: "ACCEPTANCE LETTER", count: 2, amount: 20000, refunds: 0, reversals: 0, reversalCount: 0, categories: ["ACCEPTANCE", "OTHER"] },
    { sn: 2, item: "GST FEES", count: 3, amount: 15000.5, refunds: 500.5, reversals: 2000, reversalCount: 1, categories: ["GST"] },
    { sn: 3, item: "SCHOOL FEES", count: 10, amount: 700000, refunds: 10000, reversals: 0, reversalCount: 0, categories: ["SCHOOL_FEES"] },
  ];
}

/** a report that reconciles: 15 transactions, ₦735,000.50 gross, refunds ₦11,500.50 (₦1,000.00 of it on a line with no count), ₦3,000.00 naming no payment */
export function sampleReport(over: Partial<IncomeReportData> = {}): IncomeReportData {
  const one = (key: string, label: string) => [{ key, label, count: 15, amount: 735000.5 }];
  return {
    title: "INCOME PER LINE ITEMS FROM 2026-12-01 TO 2026-12-08", generatedAt: GENERATED, generatedBy: "Bursar, A.", office: "bursar", officeLabel: "Bursar", asOf: ASOF,
    accessId: "11111111-2222-3333-4444-555555555555",
    period: { key: "this_month", label: "Current month", from: "2026-12-01", to: "2026-12-08", partial: true, session: null, startsBeforeSession: false },
    scope: { kind: "UNIVERSITY", label: "Entire University", categoriesAssigned: null, unresolved: false },
    filters: [["Session", "2025/2026"], ["Faculty", "Basic Medical Sciences"]],
    items: sampleItems(), total: { count: 15, amount: 735000.5 },
    cards: { transactions: 15, gross: 735000.5, refunds: 11500.5, unsourcedRefunds: 3000, reversals: 2009, net: 720500, categories: 3, studentsPaid: 12, applicantsPaid: 2 },
    apart: {
      wallet: { count: 4, amount: 30000 }, carried: { count: 1, amount: 20 }, funders: { amount: 7000 },
      otherLines: [{ item: "OLD ITEM", refunds: 1000, reversalCount: 1, reversals: 9, walletCount: 0, wallet: 0, carriedCount: 0, carried: 0 }],
      unattributed: { count: 1, amount: 35000 },
    },
    series: {
      month: one("2026-12", "2026-12"), quarter: one("2026-Q4", "2026-Q4"),
      faculty: [{ key: "BAMS", label: "Basic Medical Sciences", count: 8, amount: 400000.5 }, { key: "BMAS", label: "Basic Medical Allied Sciences", count: 6, amount: 300000 },
        { key: "", label: "Not attributed to a faculty", count: 1, amount: 35000 }],
      department: one("ANA", "Anatomy"), programme: one("C00061", "MBBS"), session: one("2025/2026", "2025/2026"),
    },
    comparison: {
      available: true, currentPartial: true, previous: { key: "previous_month", label: "Previous month", from: "2026-11-01", to: "2026-11-30" },
      cards: {
        transactions: { previous: 10, current: 15, difference: 5, percent: 50 }, gross: { previous: 500000, current: 735000.5, difference: 235000.5, percent: 47.0 },
        refunds: { previous: 0, current: 11500.5, difference: 11500.5, percent: null }, unsourcedRefunds: { previous: 0, current: 3000, difference: 3000, percent: null },
        reversals: { previous: 100, current: 2009, difference: 1909, percent: 1909 }, net: { previous: 499900, current: 720500, difference: 220600, percent: 44.13 },
      },
      items: [
        { item: "GST FEES", previous: { count: 0, amount: 0 }, current: { count: 3, amount: 15000.5 }, difference: { count: 3, amount: 15000.5 }, percent: { count: null, amount: null } },
        { item: "SCHOOL FEES", previous: { count: 10, amount: 500000 }, current: { count: 10, amount: 700000 }, difference: { count: 0, amount: 200000 }, percent: { count: 0, amount: 40 } },
      ],
      total: { previous: { count: 10, amount: 500000 }, current: { count: 15, amount: 735000.5 }, difference: { count: 5, amount: 235000.5 }, percent: { count: 50, amount: 47.0 } },
    },
    reconciliation: { ok: true, problems: [] },
    notes: [
      "A payment reference is one transaction; a student who pays three times counts three.",
      "Pending, expired and superseded payment references are not collections.",
      `Figures are as of 2026-12-08 10:15. Categories & refunds are read as they stand.`,
    ],
    applied: { college: false },
    ...over,
  };
}

/** n invented items, each a line of its own (the print's three-page case) */
export function manyItems(n: number): IncomeItem[] {
  return Array.from({ length: n }, (_, i) => ({
    sn: i + 1, item: `INVENTED ITEM ${String(i + 1).padStart(3, "0")}`, count: i + 1, amount: (i + 1) * 100.25, refunds: 0, reversals: 0, reversalCount: 0, categories: ["OTHER"],
  }));
}

/** a report of n items that reconciles */
export function manyReport(n: number): IncomeReportData {
  const items = manyItems(n);
  const count = items.reduce((a, i) => a + i.count, 0);
  const amount = Math.round(items.reduce((a, i) => a + Math.round(i.amount * 100), 0)) / 100;
  const base = sampleReport();
  return {
    ...base, items, total: { count, amount },
    cards: { ...base.cards, transactions: count, gross: amount, refunds: 0, unsourcedRefunds: 0, reversals: 0, net: amount },
    apart: { ...base.apart, otherLines: [], unattributed: null },
    series: null, seriesSkipped: true, comparison: null,
  };
}

export function sampleConsolidated(): IncomeConsolidatedData {
  const r = sampleReport();
  return {
    title: r.title, generatedAt: r.generatedAt, generatedBy: r.generatedBy, office: r.office, officeLabel: r.officeLabel, asOf: r.asOf, accessId: r.accessId,
    period: r.period, scope: r.scope, filters: r.filters, applied: r.applied, notes: r.notes,
    overall: { items: r.items, total: r.total, cards: r.cards, apart: r.apart },
    scopeKind: "FACULTY",
    scopes: [
      { code: "BAMS", name: "Faculty of Basic Medical Sciences", total: { count: 8, amount: 400000.5 }, items: [
        { sn: 1, item: "ACCEPTANCE LETTER", count: 1, amount: 10000 }, { sn: 2, item: "GST FEES", count: 2, amount: 10000.5 }, { sn: 3, item: "SCHOOL FEES", count: 5, amount: 380000 }] },
      { code: "BMAS", name: "Faculty of Basic Medical Allied Sciences", total: { count: 6, amount: 300000 }, items: [
        { sn: 1, item: "ACCEPTANCE LETTER", count: 1, amount: 10000 }, { sn: 2, item: "GST FEES", count: 1, amount: 5000 }, { sn: 3, item: "SCHOOL FEES", count: 4, amount: 285000 }] },
      { code: "", name: "Not attributed", total: { count: 1, amount: 35000 }, items: [{ sn: 1, item: "SCHOOL FEES", count: 1, amount: 35000 }] },
    ],
    reconciliation: { ok: true, problems: [] },
  };
}
