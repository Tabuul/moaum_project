/**
 * V815: the income report as paper — the body of the printed document (and of the PDF, which is the browser's Save as PDF of the
 * same page) under the official letterhead the document engine draws (lib/document/html.ts): the table SN | ITEM | COUNT | AMOUNT with
 * its heading repeated on every printed page (thead is a table-header-group), SN continuous, the GRAND TOTAL the last row of the table,
 * the figures behind it, the comparison when there is one, and the notes once. Every string that is not a figure goes through the
 * engine's esc: the body is written raw into a window of this origin, so a category named <img onerror=…> must never run.
 * Pure: no JSX, no "@/" imports.
 */
import { esc, type PrintSpec } from "./document/html.ts";
import {
  TABLE_HEADERS, daysInclusive, formatCount, formatNaira, parameterLines, percentWords, reconciles, signedNaira, type IncomeApart, type IncomeReportData,
} from "./income-report.ts";

/** the rules the document engine's own stylesheet does not have: the grand total's row is bold on a white ground (the engine's zebra
 *  paints the CELLS of even rows, so the rule is on the cells), and the small tables under the main one */
const STYLE = `<style>.income tr.grand td{background:#fff!important;font-weight:700;border-top:2px solid #0d3f54}`
  + `.income-compare tr.grand td{background:#fff!important;font-weight:700;border-top:2px solid #0d3f54}`
  + `.income-figures{width:70%;margin:14px 0 0}.income-figures td{padding:3px 7px}.income-figures td.n{width:130px}`
  + `.income-compare{margin:10px 0 0}.income-compare th{text-align:center}.income-compare td{font-size:10px}`
  + `.cmp-title,.notes-title{margin:16px 0 4px;font-size:11px}.income-notes{margin:0 0 0 16px;padding:0;font-size:10px;color:#3c4d56}.income-notes li{margin:0 0 3px}`
  + `.notissue{font-size:14px;color:#a02020;margin:24px 0}</style>`;

/** a count of lines of the figures table: label, then a count (when there is one) and an amount */
function figureRow(label: string, amount: number, count?: number): string {
  return `<tr><td>${esc(label)}</td><td class="n">${count == null ? "" : formatCount(count)}</td><td class="n">${formatNaira(amount)}</td></tr>`;
}

/** the lines that belong to no item, each only when it is not nought */
function apartRows(a: IncomeApart): string[] {
  const rows: string[] = [];
  if (a.wallet.amount || a.wallet.count) rows.push(figureRow("Settled from the wallet, not collected (with the part of an old-portal E-Wallet fee the wallet's top-ups cover)", a.wallet.amount, a.wallet.count));
  if (a.carried.amount || a.carried.count) rows.push(figureRow("Carried from an earlier session, not collected", a.carried.amount, a.carried.count));
  if (a.funders.amount) rows.push(figureRow("Credited by funders into students' wallets", a.funders.amount));
  if (a.unattributed && (a.unattributed.amount || a.unattributed.count)) rows.push(figureRow("Collected from payers in no known faculty", a.unattributed.amount, a.unattributed.count));
  for (const l of a.otherLines) {
    if (l.refunds) rows.push(figureRow(`${l.item}: refunds`, l.refunds));
    if (l.reversals || l.reversalCount) rows.push(figureRow(`${l.item}: reversals`, l.reversals, l.reversalCount));
    if (l.wallet || l.walletCount) rows.push(figureRow(`${l.item}: settled from the wallet`, l.wallet, l.walletCount));
    if (l.carried || l.carriedCount) rows.push(figureRow(`${l.item}: carried from an earlier session`, l.carried, l.carriedCount));
  }
  return rows;
}

/** the comparison with the previous period, when the API gave one */
function comparisonHtml(r: IncomeReportData): string {
  const c = r.comparison;
  if (!c || !c.available) return "";
  const partial = c.currentPartial;
  const days = daysInclusive(r.period.from, r.period.to);
  const prev = `${c.previous.label} (${c.previous.from} to ${c.previous.to})`;
  const head = `<thead><tr><th rowspan="2">Item</th><th colspan="2">Previous</th><th colspan="2">Current${partial ? ` (to ${esc(r.period.to)})` : ""}</th>`
    + `<th colspan="2">${partial ? `Change: ${days} ${days === 1 ? "day" : "days"} against all of ${esc(c.previous.label)}` : "Change"}</th></tr>`
    + `<tr><th class="n">Count</th><th class="n">Amount</th><th class="n">Count</th><th class="n">Amount</th><th class="n">Difference</th><th class="n">Percent</th></tr></thead>`;
  const line = (cls: string, name: string, x: { previous: { count: number; amount: number }; current: { count: number; amount: number }; difference: { count: number; amount: number };
    percent: { count: number | null; amount: number | null } }) =>
    `<tr${cls}><td>${esc(name)}</td><td class="n">${formatCount(x.previous.count)}</td><td class="n">${formatNaira(x.previous.amount)}</td>`
    + `<td class="n">${formatCount(x.current.count)}</td><td class="n">${formatNaira(x.current.amount)}</td><td class="n">${signedNaira(x.difference.amount)}</td>`
    + `<td class="n">${esc(percentWords(x.percent.amount, x.current.amount))}${partial ? " to date" : ""}</td></tr>`;
  const body = c.items.map((i) => line("", i.item, i)).join("") + line(' class="grand"', "TOTAL", c.total);
  return `<p class="cmp-title"><b>Comparison with ${esc(prev)}</b></p><table class="income-compare">${head}<tbody>${body}</tbody></table>`;
}

/** the body of the printed report; the one line NOT FOR ISSUE, and no table, when the figures do not reconcile */
export function incomeBodyHtml(r: IncomeReportData): string {
  if (!reconciles(r).ok) return `${STYLE}<p class="notissue"><b>NOT FOR ISSUE: the figures do not reconcile</b></p>`;
  const [sn, item, count, amount] = TABLE_HEADERS;
  const rows = r.items.map((i) => `<tr><td class="sn">${i.sn}</td><td>${esc(i.item)}</td><td class="n">${formatCount(i.count)}</td><td class="n">${formatNaira(i.amount)}</td></tr>`).join("");
  const grand = `<tr class="grand"><td class="sn"></td><td>GRAND TOTAL</td><td class="n">${formatCount(r.total.count)}</td><td class="n">${formatNaira(r.total.amount)}</td></tr>`;
  const table = `<table class="income"><thead><tr><th class="sn">${sn}</th><th>${item}</th><th class="n">${count}</th><th class="n">${amount}</th></tr></thead><tbody>${rows}${grand}</tbody></table>`;
  const c = r.cards;
  const figures = [
    figureRow("Gross collections", c.gross, c.transactions),
    figureRow("Refunds", c.refunds),
    ...(c.unsourcedRefunds ? [figureRow("Refunds naming no payment", c.unsourcedRefunds)] : []),
    figureRow("Reversals", c.reversals),
    figureRow("Net collections", c.net),
    ...apartRows(r.apart),
  ].join("");
  const notes = r.notes.length ? `<p class="notes-title"><b>Notes</b></p><ol class="income-notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ol>` : "";
  return `${STYLE}${table}<table class="income-figures"><tbody>${figures}</tbody></table>${comparisonHtml(r)}${notes}`;
}

/** the document the print, the PDF and the preview are made from: the engine's STANDARD_REPORT, portrait, no serial column of its own */
export function incomePrintSpec(r: IncomeReportData, ctx: { officer: string | null; serial: string }): PrintSpec {
  return {
    title: `Income per line items from ${r.period.from} to ${r.period.to}`,
    subtitle: r.scope.label,
    meta: parameterLines(r),
    bodyHtml: incomeBodyHtml(r),
    footnote: "Figures from verified payment records; see the notes.",
    reference: ctx.serial,
    generatedBy: ctx.officer,
    orientation: "portrait",
    serial: false,
  };
}
