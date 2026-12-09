import { test } from "node:test";
import assert from "node:assert/strict";
import { consolidatedSheets, incomeSheets, sheetName } from "./income-report-xlsx.ts";
import { containsPayPointCode, tableRows } from "./income-report.ts";
import { manyReport, sampleConsolidated, sampleReport } from "./income-report-fixture.ts";
import { xlsx, type Cell } from "./xlsx-write.ts";
import { zipEntries } from "./xlsx.ts";

const CTX = { school: "REV. FR. MOSES ORSHIO ADASU UNIVERSITY, MAKURDI", officer: "Bursar, A.", serial: "MOAUM/INC/20261208/101531-07", generated: "08 December 2026, 10:15" };

function part(w: Uint8Array, name: string): string {
  return new TextDecoder().decode(zipEntries(w.slice().buffer as ArrayBuffer)[name].bytes);
}
const book = (r = sampleReport()) => xlsx(incomeSheets(r, CTX));
const rowsOf = (name: string, sheets = incomeSheets(sampleReport(), CTX)): Cell[][] => sheets.find((s) => s[0] === name)![1];

test("the Income sheet: the letterhead's text beside the crest in column B, then SN ITEM COUNT AMOUNT, nothing else, the items and the GRAND TOTAL", () => {
  const sheets = incomeSheets(sampleReport(), CTX);
  assert.deepEqual(sheets.map((s) => s[0]), ["Income", "Figures", "Comparison", "Parameters and notes"]);
  const rows = rowsOf("Income");
  assert.deepEqual(rows.slice(0, 3), [[null, CTX.school], [null, "INCOME PER LINE ITEMS FROM 2026-12-01 TO 2026-12-08"], [null, `Generated ${CTX.generated} · Serial ${CTX.serial}`]]);
  assert.deepEqual(rows[3], [null, "Entire University · 2026-12-01 to 2026-12-08 (to date)"]);
  assert.deepEqual(rows[4], []);
  assert.deepEqual(rows[5], ["SN", "ITEM", "COUNT", "AMOUNT"], "four columns, spelt SN");
  const t = tableRows(sampleReport());
  assert.deepEqual(rows.slice(6), t, "the same item numbers as the table, the total the server's");
  assert.ok(rows.slice(5).every((r) => r.length === 4));
});

test("Excel holds numbers: COUNT and AMOUNT are numeric cells equal to the response, in the count and Naira formats, the total row bold", () => {
  const r = sampleReport();
  const w = book(r);
  const x = part(w, "xl/worksheets/sheet1.xml");
  assert.match(x, /<c r="C7" s="\d+"><v>2<\/v><\/c>/);
  assert.match(x, /<c r="D7" s="\d+"><v>20000<\/v><\/c>/);
  assert.match(x, /<c r="D8" s="\d+"><v>15000.5<\/v><\/c>/);
  assert.match(x, /<c r="C10" s="\d+"><v>15<\/v><\/c>/);
  assert.match(x, /<c r="D10" s="\d+"><v>735000.5<\/v><\/c>/);
  assert.match(x, /<c r="B10" s="\d+" t="inlineStr"><is><t xml:space="preserve">GRAND TOTAL<\/t>/);
  const st = part(w, "xl/styles.xml");
  assert.ok(st.includes('numFmtId="3"') && st.includes('<numFmt numFmtId="164" formatCode="&quot;₦&quot;#,##0.00"/>'), "the count format and the Naira format");
  const styleOf = (ref: string) => Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(x)![1]);
  const xfs = [...st.slice(st.indexOf("<cellXfs")).matchAll(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)].map((m) => m[0]);
  assert.match(xfs[styleOf("D10")], /numFmtId="164" fontId="6"/, "the total's amount is bold, in the Naira format");
  assert.match(xfs[styleOf("D7")], /numFmtId="164" fontId="0"/);
  assert.match(xfs[styleOf("C7")], /numFmtId="3"/);
  assert.match(xfs[styleOf("B10")], /fontId="6"/);
});

test("the sheet's frame: the header frozen under row 6, a filter that stops above the total, the header on every printed page, no stripe", () => {
  const w = book();
  const x = part(w, "xl/worksheets/sheet1.xml");
  assert.ok(x.includes('<pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/>'));
  assert.ok(x.includes('<autoFilter ref="A6:D9"/>'), "header row 6 to the last of three items (row 9); the total is row 10");
  assert.ok(x.includes('<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>'));
  assert.ok(part(w, "xl/workbook.xml").includes("<definedName name=\"_xlnm.Print_Titles\" localSheetId=\"0\">'Income'!$6:$6</definedName>"));
  assert.ok(x.includes('width="52"') && x.includes('width="24"'));
  const empty = part(xlsx(incomeSheets(sampleReport({ items: [], total: { count: 0, amount: 0 }, cards: { ...sampleReport().cards, transactions: 0, gross: 0, refunds: 0, unsourcedRefunds: 0, net: 0 },
    apart: { ...sampleReport().apart, otherLines: [] }, series: null, comparison: null }), CTX)), "xl/worksheets/sheet1.xml");
  assert.ok(empty.includes('<autoFilter ref="A6:D6"/>'), "no items: the header row alone");
});

test("the letterhead is drawn as a letterhead and the header row as a header: school, title, date in styles 3, 4, 5, then the table", () => {
  const x = part(book(), "xl/worksheets/sheet1.xml");
  assert.ok(x.includes('<c r="B1" s="3" t="inlineStr">') && x.includes('<c r="B2" s="4" t="inlineStr">') && x.includes('<c r="B3" s="5" t="inlineStr">'));
  assert.ok(x.includes('<c r="A6" s="1" t="inlineStr"><is><t xml:space="preserve">SN</t></is></c>'));
  assert.ok(x.includes('<c r="D6" s="1" t="inlineStr"><is><t xml:space="preserve">AMOUNT</t></is></c>'));
});

test("Figures, Comparison and Parameters and notes state their letterhead and header rows; every figure is a number, never a string", () => {
  const sheets = incomeSheets(sampleReport(), CTX);
  for (const [name, , o] of sheets) assert.ok(o && o.stripe === false, `${name} is not striped`);
  const fig = sheets.find((s) => s[0] === "Figures")!;
  assert.equal(fig[2]!.letterheadRows, 3);
  assert.deepEqual(fig[2]!.headerRows, [4, 10]);
  const f = fig[1];
  assert.deepEqual(f[4], ["SN", "ITEM", "COUNT", "GROSS", "REFUNDS", "REVERSALS", "NET"]);
  assert.deepEqual(f[5], [1, "ACCEPTANCE LETTER", 2, 20000, 0, 0, 20000]);
  assert.deepEqual(f[6], [2, "GST FEES", 3, 15000.5, 500.5, 2000, 14500]);
  assert.deepEqual(f[8], ["", "TOTAL", 15, 735000.5, 10500.5, 2000, 724500]);
  assert.deepEqual(f[10], ["", "LINE", "COUNT", "AMOUNT"].map((x) => x));
  for (const row of f.slice(5, 9)) assert.ok(row.slice(2).every((c) => typeof c === "number"));
  const last = f[f.length - 1];
  assert.deepEqual(last, ["", "NET COLLECTIONS", null, 720500], "gross less refunds less refunds naming no payment, as the cards give it");
  assert.ok(f.some((r) => r[1] === "Refunds naming no payment" && r[3] === 3000));
  assert.ok(f.some((r) => String(r[1]).startsWith("Settled from the wallet") && r[2] === 4 && r[3] === 30000));
  assert.ok(f.some((r) => r[1] === "Credited by funders into students' wallets" && r[3] === 7000 && r[2] === null));
  assert.ok(f.some((r) => r[1] === "OLD ITEM: refunds" && r[3] === 1000));
  const cmp = sheets.find((s) => s[0] === "Comparison")!;
  assert.deepEqual(cmp[1][5], ["SN", "ITEM", "PREVIOUS COUNT", "PREVIOUS AMOUNT", "CURRENT COUNT (TO 2026-12-08)", "CURRENT AMOUNT (TO 2026-12-08)", "DIFFERENCE", "PERCENT (TO DATE)"]);
  assert.deepEqual(cmp[1][6], [1, "GST FEES", 0, 0, 3, 15000.5, 15000.5, "new"], "the one string a percent may be");
  assert.deepEqual(cmp[1][7], [2, "SCHOOL FEES", 10, 500000, 10, 700000, 200000, 40]);
  assert.deepEqual(cmp[1][8], ["", "TOTAL", 10, 500000, 15, 735000.5, 235000.5, 47]);
  assert.ok(cmp[1].some((r) => r[1] === "Current period is partial (to 2026-12-08); the previous period is whole"));
  assert.ok(!incomeSheets(sampleReport({ comparison: null }), CTX).some((s) => s[0] === "Comparison"));
  const par = sheets.find((s) => s[0] === "Parameters and notes")!;
  assert.deepEqual(par[1][4], ["SN", "PARAMETER", "VALUE"]);
  assert.deepEqual(par[1][5], [1, "Scope", "Entire University"]);
  assert.ok(par[1].some((r) => r[1] === "Generated" && r[2] === "08 Dec 2026, 09:15"));
  assert.ok(par[1].some((r) => r.length === 2 && r[0] === "SN" && r[1] === "NOTE"));
  assert.equal(par[2]!.widths![1], 110);
  assert.ok(par[1].filter((r) => typeof r[1] === "string" && String(r[1]).startsWith("A payment reference is one transaction")).length === 1);
});

test("the workbook has no Pay Point code anywhere and uses no S/N spelling", () => {
  const w = xlsx(incomeSheets(sampleReport({ items: [{ ...sampleReport().items[0], item: "ACCEPTANCE LETTER" }, ...sampleReport().items.slice(1)] }), CTX));
  for (const name of Object.keys(zipEntries(w.slice().buffer as ArrayBuffer))) {
    if (!name.endsWith(".xml")) continue;
    const t = part(w, name);
    assert.ok(!containsPayPointCode(t.replace(/<[^>]+>/g, " ")), name);
    assert.ok(!t.includes("S/N"), name);
  }
});

test("no workbook for figures that do not reconcile, whatever the size", () => {
  const r = sampleReport();
  assert.deepEqual(incomeSheets(sampleReport({ total: { ...r.total, amount: r.total.amount + 0.01 } }), CTX), []);
  assert.deepEqual(incomeSheets(sampleReport({ reconciliation: { ok: false, problems: ["x"] } }), CTX), []);
  const c = sampleConsolidated();
  assert.deepEqual(consolidatedSheets({ ...c, reconciliation: { ok: false, problems: ["x"] } }, CTX), []);
});

test("a workbook of 150 items: the filter and the total follow the last item", () => {
  const r = manyReport(150);
  const x = part(xlsx(incomeSheets(r, CTX)), "xl/worksheets/sheet1.xml");
  assert.ok(x.includes('<autoFilter ref="A6:D156"/>'));
  assert.match(x, /<c r="B157" s="\d+" t="inlineStr"><is><t xml:space="preserve">GRAND TOTAL/);
  assert.match(x, /<c r="A156" s="\d+"><v>150<\/v><\/c>/);
});

test("a sheet's name: stripped of \\ / ? * [ ] :, lead-in words dropped before the cut, at most 31 characters, distinct without regard to case", () => {
  const taken = new Set(["overall", "income"]);
  assert.equal(sheetName("Faculty of Basic Medical Sciences", taken), "Basic Medical Sciences");
  assert.equal(sheetName("Department of Anatomy", taken), "Anatomy");
  assert.equal(sheetName("Programme: B.Sc. Nursing [Hons]: 2/3?", taken), "B.Sc. Nursing Hons 23");
  assert.equal(sheetName("'Quoted'", taken), "Quoted");
  assert.equal(sheetName("", taken, "BAMS"), "BAMS");
  assert.equal(sheetName("???", taken, "C00061"), "C00061");
  assert.equal(sheetName("Income", taken), "Income (2)", "a name the workbook uses already");
  assert.equal(sheetName("INCOME", taken), "INCOME (3)", "case is no distinction");
  assert.equal(sheetName("overall", taken), "overall (2)");
  const long = "Faculty of Basic Medical Allied Sciences and Technology";
  const a = sheetName(long, taken), b = sheetName(long, taken), c = sheetName(long.toUpperCase(), taken);
  assert.ok(a.length <= 31 && b.length <= 31 && c.length <= 31);
  assert.equal(new Set([a, b, c].map((x) => x.toLowerCase())).size, 3);
  assert.ok(b.endsWith(" (2)") && c.endsWith(" (3)"));
  const two = new Set<string>();
  const x1 = sheetName("X".repeat(40), two), x2 = sheetName("X".repeat(40), two);
  assert.equal(x1, "X".repeat(31));
  assert.equal(x2, `${"X".repeat(27)} (2)`, "cut so that the number fits: still 31 or fewer");
});

test("the consolidated workbook: Overall first, a sheet for each scope with its own grand total, unique names of at most 31 characters, the scopes adding up to the overall", () => {
  const c = sampleConsolidated();
  const sheets = consolidatedSheets(c, CTX);
  const names = sheets.map((s) => s[0]);
  assert.deepEqual(names, ["Overall", "Figures", "Parameters and notes", "Basic Medical Sciences", "Basic Medical Allied Sciences", "Not attributed", "Notes"]);
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length);
  assert.ok(names.every((n) => n.length <= 31 && !/[\\/?*[\]:]/.test(n)));
  const overall = sheets[0][1];
  assert.deepEqual(overall[5], ["SN", "ITEM", "COUNT", "AMOUNT"]);
  assert.deepEqual(overall[overall.length - 1], ["", "GRAND TOTAL", 15, 735000.5]);
  // the scopes' totals add up to the overall's, cell by cell
  let count = 0, kobo = 0;
  for (const s of sheets.slice(3, 6)) {
    const last = s[1][s[1].length - 1];
    assert.equal(last[1], "GRAND TOTAL");
    count += Number(last[2]); kobo += Math.round(Number(last[3]) * 100);
    assert.deepEqual(s[1][5], ["SN", "ITEM", "COUNT", "AMOUNT"]);
  }
  assert.deepEqual([count, kobo / 100], [15, 735000.5]);
  assert.equal(sheets[3][1][3]?.[1], "Faculty of Basic Medical Sciences · 2026-12-01 to 2026-12-08 (to date)", "the scope's name in row 4");
  // the whole workbook writes, with a print-title name for each table sheet and a distinct sheet name
  const w = xlsx(sheets);
  const wb = part(w, "xl/workbook.xml");
  assert.equal((wb.match(/Print_Titles/g) ?? []).length, 4, "the overall table and the three scopes' tables");
  assert.ok(wb.includes("'Basic Medical Sciences'!$6:$6"));
  assert.ok(!containsPayPointCode(wb));
  // two scopes of one name keep distinct sheets
  const n2 = new Set<string>(["overall"]);
  assert.notEqual(sheetName(c.scopes[0].name, n2), sheetName(c.scopes[0].name.toUpperCase(), n2));
});
