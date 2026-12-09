/**
 * V815: the income report as a workbook — the sheets the writer (xlsx-write.ts) turns into an .xlsx. "Income" is the report as the
 * paper has it, four columns SN | ITEM | COUNT | AMOUNT and the GRAND TOTAL, COUNT and AMOUNT real numbers in Excel formats (the
 * Naira shown with two decimals, the value staying a number), the header frozen, a filter on it that stops above the grand total, the
 * header printed on every page; "Figures" is what stands behind it, "Comparison" the previous period, "Parameters and notes" the
 * scope, the filters and the notes. A consolidated workbook is an overall summary and a sheet for each faculty, department or programme.
 * Neither builder makes a sheet of figures that do not reconcile. Pure: no JSX, no "@/" imports.
 */
import type { Cell, SheetOpts, SheetSpec } from "./xlsx-write.ts";
import {
  TABLE_HEADERS, parameterLines, reconciles, reconcilesConsolidated, type IncomeConsolidatedData, type IncomeReportData,
} from "./income-report.ts";

type Fill = NonNullable<SheetOpts["fills"]>[number];
const NAIRA = "₦#,##0.00" as const;
const COUNT = "#,##0" as const;

export interface XlsxCtx { school: string; officer: string | null; serial: string; generated: string }

type SheetReport = Pick<IncomeReportData, "title" | "period" | "scope" | "filters" | "items" | "total" | "cards" | "apart" | "notes" | "comparison" | "generatedAt" | "generatedBy" | "asOf">;

/** the letterhead's three rows: the University (the crest sits in column A, so the text is in B), the title, and when and which serial */
function letterhead(title: string, ctx: XlsxCtx): Cell[][] {
  return [[null, ctx.school], [null, title], [null, `Generated ${ctx.generated} · Serial ${ctx.serial}`]];
}

const scopeLine = (r: Pick<IncomeReportData, "scope" | "period">) => `${r.scope.label} · ${r.period.from} to ${r.period.to}${r.period.partial ? " (to date)" : ""}`;

/** the table sheet of an item list: letterhead, a scope line, blank, SN ITEM COUNT AMOUNT, the lines, the GRAND TOTAL */
function tableSheet(name: string, title: string, line: string, items: { sn: number; item: string; count: number; amount: number }[], total: { count: number; amount: number }, ctx: XlsxCtx): SheetSpec {
  const head = TABLE_HEADERS;
  const rows: Cell[][] = [...letterhead(title, ctx), [null, line], [], [...head]];
  const first = rows.length;
  for (const i of items) rows.push([i.sn, i.item, i.count, i.amount]);
  const totalAt = rows.length;
  rows.push(["", "GRAND TOTAL", total.count, total.amount]);
  const fills: Fill[] = [];
  for (let r = first; r < totalAt; r++) fills.push({ r, c: 2, fmt: COUNT }, { r, c: 3, fmt: NAIRA });
  fills.push({ r: totalAt, c: 1, bold: true }, { r: totalAt, c: 2, fmt: COUNT, bold: true }, { r: totalAt, c: 3, fmt: NAIRA, bold: true });
  const opts: SheetOpts = {
    letterheadRows: 4, freezeBelow: first, stripe: false, printTitles: true, autoFilter: { lastRow: Math.max(first - 1, totalAt - 1) },
    widths: { 0: 8, 1: 52, 2: 14, 3: 24 }, fills,
  };
  return [name, rows, opts];
}

/** the sheet of the figures behind the table, and of what belongs to no item */
function figuresSheet(r: SheetReport, ctx: XlsxCtx): SheetSpec {
  const rows: Cell[][] = [...letterhead(r.title, ctx), []];
  const headers: number[] = [];
  const fills: Fill[] = [];
  headers.push(rows.length);
  rows.push(["SN", "ITEM", "COUNT", "GROSS", "REFUNDS", "REVERSALS", "NET"]);
  const money = (at: number, cols: number[], bold = false) => { for (const c of cols) fills.push({ r: at, c, fmt: NAIRA, bold }); };
  let refunds = 0, reversals = 0, net = 0;
  for (const i of r.items) {
    const at = rows.length;
    const itemNet = Math.round(i.amount * 100 - i.refunds * 100) / 100;
    rows.push([i.sn, i.item, i.count, i.amount, i.refunds, i.reversals, itemNet]);
    fills.push({ r: at, c: 2, fmt: COUNT }); money(at, [3, 4, 5, 6]);
    refunds += Math.round(i.refunds * 100); reversals += Math.round(i.reversals * 100); net += Math.round(itemNet * 100);
  }
  const totalAt = rows.length;
  rows.push(["", "TOTAL", r.total.count, r.total.amount, refunds / 100, reversals / 100, net / 100]);
  fills.push({ r: totalAt, c: 1, bold: true }, { r: totalAt, c: 2, fmt: COUNT, bold: true }); money(totalAt, [3, 4, 5, 6], true);
  rows.push([]);
  headers.push(rows.length);
  rows.push(["", "LINE", "COUNT", "AMOUNT"]);
  const line = (label: string, amount: number, count: number | null = null) => {
    const at = rows.length;
    rows.push(["", label, count, amount]);
    if (count != null) fills.push({ r: at, c: 2, fmt: COUNT });
    money(at, [3]);
  };
  const a = r.apart, c = r.cards;
  line("Refunds naming no payment", c.unsourcedRefunds);
  line("Settled from the wallet (with the part of an old-portal E-Wallet fee the wallet's top-ups cover)", a.wallet.amount, a.wallet.count);
  line("Carried from an earlier session", a.carried.amount, a.carried.count);
  line("Credited by funders into students' wallets", a.funders.amount);
  if (a.unattributed) line("Collected from payers in no known faculty", a.unattributed.amount, a.unattributed.count);
  for (const o of a.otherLines) {
    if (o.refunds) line(`${o.item}: refunds`, o.refunds);
    if (o.reversals || o.reversalCount) line(`${o.item}: reversals`, o.reversals, o.reversalCount);
    if (o.wallet || o.walletCount) line(`${o.item}: settled from the wallet`, o.wallet, o.walletCount);
    if (o.carried || o.carriedCount) line(`${o.item}: carried from an earlier session`, o.carried, o.carriedCount);
  }
  const netAt = rows.length;
  rows.push(["", "NET COLLECTIONS", null, c.net]);
  fills.push({ r: netAt, c: 1, bold: true }); money(netAt, [3], true);
  return ["Figures", rows, { letterheadRows: 3, headerRows: headers, stripe: false, widths: { 0: 8, 1: 60, 2: 14, 3: 22, 4: 22, 5: 22, 6: 22 }, fills }];
}

/** the previous period's figures beside this one's */
function comparisonSheet(r: SheetReport, ctx: XlsxCtx): SheetSpec | null {
  const c = r.comparison;
  if (!c || !c.available) return null;
  const partial = c.currentPartial;
  const rows: Cell[][] = [...letterhead(r.title, ctx), [null, `Compared with ${c.previous.label}: ${c.previous.from} to ${c.previous.to}`], []];
  const head = rows.length;
  rows.push(["SN", "ITEM", "PREVIOUS COUNT", "PREVIOUS AMOUNT", partial ? `CURRENT COUNT (TO ${r.period.to})` : "CURRENT COUNT", partial ? `CURRENT AMOUNT (TO ${r.period.to})` : "CURRENT AMOUNT",
    "DIFFERENCE", partial ? "PERCENT (TO DATE)" : "PERCENT"]);
  const fills: Fill[] = [];
  const put = (sn: number | string, name: string, x: { previous: { count: number; amount: number }; current: { count: number; amount: number }; difference: { amount: number }; percent: { amount: number | null } }, bold: boolean) => {
    const at = rows.length;
    const pct: Cell = x.percent.amount == null ? (x.current.amount > 0 ? "new" : "—") : x.percent.amount;
    rows.push([sn, name, x.previous.count, x.previous.amount, x.current.count, x.current.amount, x.difference.amount, pct]);
    for (const col of [2, 4]) fills.push({ r: at, c: col, fmt: COUNT, bold });
    for (const col of [3, 5, 6]) fills.push({ r: at, c: col, fmt: NAIRA, bold });
    if (typeof pct === "number") fills.push({ r: at, c: 7, fmt: "0.00", bold });
    if (bold) fills.push({ r: at, c: 1, bold: true });
  };
  c.items.forEach((i, k) => put(k + 1, i.item, i, false));
  put("", "TOTAL", c.total, true);
  if (partial) rows.push([], [null, `Current period is partial (to ${r.period.to}); the previous period is whole`]);
  return ["Comparison", rows, { letterheadRows: 3, headerRows: [head], stripe: false, widths: { 0: 8, 1: 44, 2: 16, 3: 22, 4: 22, 5: 22, 6: 22, 7: 18 }, fills }];
}

/** the scope, the filters and the notes, on a sheet of their own: the frozen pane of the table is never swallowed by them */
function parametersSheet(r: SheetReport, ctx: XlsxCtx): SheetSpec {
  const rows: Cell[][] = [...letterhead(r.title, ctx), []];
  const headers: number[] = [rows.length];
  rows.push(["SN", "PARAMETER", "VALUE"]);
  parameterLines(r).forEach(([k, v], i) => rows.push([i + 1, k, v]));
  rows.push([]);
  headers.push(rows.length);
  rows.push(["SN", "NOTE"]);
  r.notes.forEach((n, i) => rows.push([i + 1, n]));
  return ["Parameters and notes", rows, { letterheadRows: 3, headerRows: headers, stripe: false, widths: { 0: 8, 1: 110, 2: 70 } }];
}

/** the sheets of one report; none when its figures do not reconcile (the caller says NOT FOR ISSUE) */
export function incomeSheets(r: SheetReport, ctx: XlsxCtx): SheetSpec[] {
  if (!reconciles(r).ok) return [];
  const out: SheetSpec[] = [tableSheet("Income", r.title, scopeLine(r), r.items, r.total, ctx), figuresSheet(r, ctx)];
  const cmp = comparisonSheet(r, ctx);
  if (cmp) out.push(cmp);
  out.push(parametersSheet(r, ctx));
  return out;
}

/** a sheet's name: no \ / ? * [ ] :, no apostrophe at either end, the lead-in words of a faculty or department dropped before the cut to
 *  31 characters, a clash (without regard to case) with a name already taken made distinct with " (2)", " (3)" (the name cut so that the whole stays within 31); the code stands in for a
 *  name that is nothing. `taken` holds the lower-case names; the one returned is added to it. */
export function sheetName(name: string, taken: Set<string>, fallback = "Sheet"): string {
  const clean = (s: string) => s.replace(/[\\/?*[\]:]/g, "").replace(/\s+/g, " ").trim().replace(/^'+|'+$/g, "").trim();
  let s = clean(name.trim().replace(/^(Department of |Faculty of |Programme: )/i, "")).slice(0, 31);
  s = clean(s);
  if (!s) s = clean(fallback).slice(0, 31) || "Sheet";
  let out = s, n = 2;
  while (taken.has(out.toLowerCase())) {
    const suffix = ` (${n})`;
    out = `${s.slice(0, 31 - suffix.length).replace(/[\s']+$/, "")}${suffix}`;   // the cut leaves room for the number: the whole stays within 31
    n++;
  }
  taken.add(out.toLowerCase());
  return out;
}

/** the workbook of a consolidated report: the overall sheets first, a sheet for each scope, then the notes */
export function consolidatedSheets(c: IncomeConsolidatedData, ctx: XlsxCtx): SheetSpec[] {
  if (!reconcilesConsolidated(c).ok) return [];
  const overall = incomeSheets({
    title: c.title, period: c.period, scope: c.scope, filters: c.filters, items: c.overall.items, total: c.overall.total, cards: c.overall.cards, apart: c.overall.apart,
    notes: c.notes, comparison: null, generatedAt: c.generatedAt, generatedBy: c.generatedBy, asOf: c.asOf,
  }, ctx);
  if (!overall.length) return [];
  const taken = new Set(["overall", "income", "figures", "comparison", "parameters and notes", "notes"]);
  const out: SheetSpec[] = overall.map((s, i) => (i === 0 ? ["Overall", s[1], s[2]] as SheetSpec : s));
  const kind = c.scopeKind === "FACULTY" ? "Faculty" : c.scopeKind === "DEPARTMENT" ? "Department" : "Programme";
  for (const sc of c.scopes) {
    const name = sheetName(sc.name, taken, sc.code || kind);
    out.push(tableSheet(name, c.title, `${sc.name} · ${c.period.from} to ${c.period.to}${c.period.partial ? " (to date)" : ""}`, sc.items, sc.total, ctx));
  }
  const rows: Cell[][] = [...letterhead(c.title, ctx), [], ["SN", "NOTE"], ...c.notes.map((n, i): Cell[] => [i + 1, n])];
  out.push(["Notes", rows, { letterheadRows: 3, headerRows: [4], stripe: false, widths: { 0: 8, 1: 110 } }]);
  return out;
}
