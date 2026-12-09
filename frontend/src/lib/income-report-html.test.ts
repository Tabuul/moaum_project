import { test } from "node:test";
import assert from "node:assert/strict";
import { documentHtml } from "./document/html.ts";
import { DEFAULT_INSTITUTION } from "./document/institution.ts";
import { incomeBodyHtml, incomePrintSpec } from "./income-report-html.ts";
import { containsPayPointCode, formatAmount, tableRows } from "./income-report.ts";
import { manyReport, sampleReport } from "./income-report-fixture.ts";

const CTX = { officer: "Bursar, A.", serial: "MOAUM/INC/20261208/101531-07" };
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
/** the text of the cells of the first table's body rows */
function cells(html: string): string[][] {
  const body = /<table class="income">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/.exec(html)![1];
  return [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]));
}

test("a report of 150 items prints as one table: its heading once and repeated by the engine, SN 1 to 150 in order, the grand total last and bold", () => {
  const r = manyReport(150);
  const html = incomeBodyHtml(r);
  assert.equal(count(html, /<thead>/g), 1);
  assert.equal(count(html, /<table class="income">/g), 1);
  const rows = cells(html);
  assert.equal(rows.length, 151);
  assert.deepEqual(rows.slice(0, 150).map((x) => x[0]), Array.from({ length: 150 }, (_, i) => String(i + 1)));
  assert.equal(count(html, /class="grand"/g), 1);
  const last = rows[150];
  assert.deepEqual([last[0], last[1]], ["", "GRAND TOTAL"]);
  assert.ok(html.indexOf('class="grand"') > html.indexOf("INVENTED ITEM 150"), "the grand total follows the last item");
  assert.ok(/<tr class="grand">[\s\S]*<\/tr><\/tbody><\/table>/.test(html), "the grand total is inside the body, the last row of the table");
  assert.ok(!html.includes("<tfoot>"), "never a tfoot: it would print once, or on every page");
  assert.ok(html.includes(".income tr.grand td{background:#fff!important;font-weight:700;border-top:2px solid #0d3f54}"), "the rule is on the cells, the engine's zebra paints those");
  assert.ok(html.includes('<th class="sn">SN</th><th>ITEM</th><th class="n">COUNT</th><th class="n">AMOUNT</th>'), "SN, never S/N");
  assert.ok(!html.includes("S/N"));
  assert.ok(!containsPayPointCode(html) && !html.includes("S001"));
  assert.ok(rows.slice(0, 150).every((x) => /^[\d,]+$/.test(x[2]) && /^₦[\d,]+\.\d{2}$/.test(x[3])), "the count and the amount, the Naira with two decimals");
  assert.equal(count(html, /<td class="n">/g) >= 300, true);
});

test("the paper's table text is the table's text, cell for cell: what the screen draws is tableRows", () => {
  const r = sampleReport();
  const printed = cells(incomeBodyHtml(r));
  const rows = tableRows(r);
  assert.equal(printed.length, rows.length);
  for (let i = 0; i < rows.length; i++) {
    const [sn, item, n, amt] = rows[i];
    assert.equal(printed[i][0], String(sn));
    assert.equal(printed[i][1], String(item).replace(/&/g, "&amp;"));
    assert.equal(printed[i][2], Number(n).toLocaleString("en-GB"));
    assert.equal(printed[i][3], `₦${formatAmount(Number(amt))}`);
  }
  assert.equal(count(incomeBodyHtml(r), /<tr><td class="sn">/g), 3);
  assert.ok(printed[3].includes("GRAND TOTAL"));
});

test("the figures behind the table: gross, refunds, reversals and net always; what belongs to no item only when it is not nought", () => {
  const r = sampleReport();
  const html = incomeBodyHtml(r);
  for (const w of ["Gross collections", "Refunds", "Refunds naming no payment", "Reversals", "Net collections", "Settled from the wallet", "Carried from an earlier session", "Credited by funders",
    "Collected from payers in no known faculty", "OLD ITEM: refunds", "OLD ITEM: reversals"]) assert.ok(html.includes(w), w);
  assert.ok(html.includes("₦720,500.00") && html.includes("₦3,000.00") && html.includes("₦735,000.50"));
  const plain = sampleReport({
    cards: { ...r.cards, unsourcedRefunds: 0, net: r.cards.gross - r.cards.refunds },
    apart: { wallet: { count: 0, amount: 0 }, carried: { count: 0, amount: 0 }, funders: { amount: 0 }, otherLines: r.apart.otherLines, unattributed: null },
  });
  const p = incomeBodyHtml(plain);
  for (const w of ["Refunds naming no payment", "Settled from the wallet", "Carried from an earlier", "Credited by funders", "no known faculty"]) assert.ok(!p.includes(w), w);
  assert.ok(p.includes("Gross collections") && p.includes("Net collections"));
});

test("the comparison is on the paper when the API gave one, with its words for a period not yet over; not otherwise", () => {
  const r = sampleReport();
  const html = incomeBodyHtml(r);
  assert.ok(html.includes("Comparison with Previous month (2026-11-01 to 2026-11-30)"));
  assert.ok(html.includes("Current (to 2026-12-08)") && html.includes("Change: 8 days against all of Previous month"));
  assert.ok(html.includes("+40.00% to date") && html.includes("new to date"));
  assert.ok(html.includes("+₦200,000.00"));
  const whole = incomeBodyHtml({ ...r, comparison: { ...(r.comparison as { available: true; currentPartial: boolean }), currentPartial: false } as never });
  assert.ok(!whole.includes("to date") && !whole.includes("Change: "));
  assert.ok(!incomeBodyHtml(sampleReport({ comparison: null })).includes("Comparison with"));
  assert.ok(!incomeBodyHtml(sampleReport({ comparison: { available: false, reason: "No earlier academic session is on the register" } })).includes("Comparison with"));
});

test("the notes are on the paper once, as a numbered list, and not again in the footnote", () => {
  const r = sampleReport();
  const html = incomeBodyHtml(r);
  assert.equal(count(html, /<ol class="income-notes">/g), 1);
  assert.equal(count(html, /<li>/g), r.notes.length);
  const spec = incomePrintSpec(r, CTX);
  assert.equal(spec.footnote, "Figures from verified payment records; see the notes.");
  assert.ok(!spec.footnote?.includes(r.notes[0]));
  const full = documentHtml(DEFAULT_INSTITUTION, "STANDARD_REPORT", spec, "/crest.png");
  assert.equal(count(full, new RegExp(r.notes[0].slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")), 1);
});

test("everything typed by staff is escaped: an item, a note, a filter value, the scope, a line of the figures and a comparison label cannot run a script", () => {
  const evil = "<script>x</script>";
  const base = sampleReport();
  const r = sampleReport({
    items: [{ ...base.items[0], item: `${evil} & Co` }, ...base.items.slice(1)],
    notes: [`Your report is held to the categories: ${evil}`, ...base.notes],
    scope: { ...base.scope, label: `The College: ${evil}` },
    filters: [["Faculty", evil]],
    apart: { ...base.apart, otherLines: [{ ...base.apart.otherLines[0], item: evil }] },
    comparison: { ...(base.comparison as { available: true }), available: true, currentPartial: true, previous: { key: "k", label: evil, from: "2026-11-01", to: "2026-11-30" },
      cards: (base.comparison as unknown as { cards: never }).cards, total: (base.comparison as unknown as { total: never }).total,
      items: [{ item: evil, previous: { count: 1, amount: 1 }, current: { count: 1, amount: 1 }, difference: { count: 0, amount: 0 }, percent: { count: 0, amount: 0 } }] } as never,
  });
  // the evil items break the sums on purpose only where it matters: make the figures reconcile again
  const fixed = { ...r, total: { count: base.total.count, amount: base.total.amount } };
  const full = documentHtml(DEFAULT_INSTITUTION, "STANDARD_REPORT", incomePrintSpec(fixed, CTX), "/crest.png");
  assert.equal(full.includes("<script>x"), false);
  assert.equal(full.includes("<script>"), false);
  assert.ok(full.includes("&lt;script&gt;x&lt;/script&gt; &amp; Co"));
  assert.ok(full.includes("The College: &lt;script&gt;"));
  assert.ok(full.includes("<span>Faculty</span><b>&lt;script&gt;"));
});

test("a report whose figures do not reconcile by one kobo prints NOT FOR ISSUE and no table", () => {
  const r = sampleReport();
  const out = sampleReport({ total: { ...r.total, amount: r.total.amount + 0.01 } });
  const html = incomeBodyHtml(out);
  assert.ok(html.includes("NOT FOR ISSUE: the figures do not reconcile"));
  assert.ok(!html.includes("<table") && !html.includes("GRAND TOTAL"));
  assert.ok(incomeBodyHtml(sampleReport({ reconciliation: { ok: false, problems: ["x"] } })).includes("NOT FOR ISSUE"), "the server's own word counts");
});

test("the print's document: the University's name in capitals, the title with both dates, the repeating heading, the footer, portrait, no serial column", () => {
  const r = sampleReport();
  const spec = incomePrintSpec(r, CTX);
  assert.equal(spec.title, "Income per line items from 2026-12-01 to 2026-12-08");
  assert.equal(spec.subtitle, "Entire University");
  assert.equal(spec.serial, false);
  assert.equal(spec.orientation, "portrait");
  assert.equal(spec.reference, CTX.serial);
  assert.equal(spec.generatedBy, "Bursar, A.");
  assert.ok(spec.meta!.some(([k, v]) => k === "Generated" && v === "08 Dec 2026, 09:15"), "the server's time in Lagos");
  assert.ok(spec.meta!.some(([k]) => k === "As of"));
  const full = documentHtml(DEFAULT_INSTITUTION, "STANDARD_REPORT", spec, "/crest.png");
  assert.ok(full.includes("REV. FR. MOSES ORSHIO ADASU UNIVERSITY, MAKURDI"));
  assert.ok(full.includes("<h1>INCOME PER LINE ITEMS FROM 2026-12-01 TO 2026-12-08</h1>"));
  assert.ok(full.includes("thead{display:table-header-group}") && full.includes("tr{page-break-inside:avoid;break-inside:avoid}"));
  assert.ok(full.includes("OFFICIAL USE ONLY") && full.includes(`Ref ${CTX.serial}`));
  assert.ok(full.includes("size:A4 portrait"));
  assert.equal(count(full, /<th class="sn">S\/N<\/th>/g), 0, "the engine adds no S/N column of its own");
  assert.ok(!containsPayPointCode(full));
});
