import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_FILTERS, EXPORT_HEADERS, OWED_ORDER, OWED_WORDS, STATUS_WORDS, apiQuery, appliedLines, applyPreset, cursorOf, drill, exportCells, exportRefusal,
  FILTER_KEYS, defaultCategory, gatewayWord, monthRange, outstandingHref, owedWord, pageHref, payerName, readAsOf, readFilters, receivedTotal, rowsSummary, scopeTitle, scopeWords, statusWord, summaryLines,
  walletCoveredWords, withFilters, type EnquiryRow } from "./payment-enquiry.ts";

/** an invented row: a College student's school fees, part refunded */
const row: EnquiryRow = {
  sort_key: "1765180800.123456", src: "STUDENT", payment_id: "00000000-0000-0000-0000-0000000000a1", reference: "MOAUM-FEE-000001-0001", receipt_no: "RC-1",
  number: "MOAUM/MED/81/10001", surname: "INVENTED", other_names: "Student", faculty_code: "BAMS", faculty: "Basic Medical Sciences", dept_code: "ANA",
  department: "Anatomy", programme_code: "C00061", programme: "MBBS", level: 300, cohort: "MBBS2023", session: "2025/2026", semester: 1, category: "SCHOOL_FEES",
  category_label: "School fees", purpose_code: "SCHOOL_FEES", purpose_label: "School fees", purpose: "School fees 2025/2026 First Semester", amount: "70000.00",
  refunded: "20000.00", paid_on: "2026-12-08T08:00:00Z", generated_at: "2026-12-08T07:00:00Z", confirmed_at: "2026-12-08T08:00:00Z", expires_at: null,
  channel: "Quickteller · Bank", gateway: "paydirect", gateway_reference: "FBN|123", status: "PART_REFUNDED", received: true,
};

test("every status has its words, an expired reference reads as unpaid and never as failed money", () => {
  for (const s of ["SUCCESSFUL", "PART_REFUNDED", "REFUNDED", "REVERSED", "PENDING", "EXPIRED", "SUPERSEDED"]) assert.ok(STATUS_WORDS[s], s);
  assert.equal(statusWord("EXPIRED"), "Expired unpaid");
  assert.ok(!Object.values(STATUS_WORDS).some((w) => /fail/i.test(w)));
  for (const s of OWED_ORDER) assert.ok(OWED_WORDS[s], s);
  assert.equal(owedWord("PENDING"), "Pending");
  assert.equal(gatewayWord("MANUAL/BANK"), "Manual / bank");
  assert.equal(gatewayWord("unknown"), "unknown");
});

test("the filters read from the address bar and written back, several categories and statuses as repeated parameters", () => {
  const f = readFilters({ session: "2025/2026", category: ["SCHOOL_FEES", "GST"], status: "PENDING,EXPIRED", junk: "x", q: "  ada " });
  assert.equal(f.category, "SCHOOL_FEES,GST");
  assert.equal(f.q, "ada");
  const q = new URLSearchParams(apiQuery({ ...f, preset: "today" }, { limit: 50, after: null }));
  assert.deepEqual(q.getAll("category"), ["SCHOOL_FEES", "GST"]);
  assert.deepEqual(q.getAll("status"), ["PENDING", "EXPIRED"]);
  assert.equal(q.get("preset"), null);
  assert.equal(q.get("limit"), "50");
  assert.equal(q.has("after"), false);
  assert.equal(pageHref("/finance/enquiry", EMPTY_FILTERS), "/finance/enquiry");
  assert.match(pageHref("/finance/enquiry", f), /^\/finance\/enquiry\?session=2025%2F2026/);
});

test("a long list of categories is kept whole, never cut inside a code; the yet-to-pay link carries every filter the outstanding list reads", () => {
  const many = Array.from({ length: 70 }, (_, i) => `CATEGORY_NUMBER_${i}`);
  const f = readFilters({ category: many, status: many.slice(0, 3).join(",") });
  const kept = f.category.split(",");
  assert.equal(kept.length, 60);
  assert.ok(kept.every((c, i) => c === `CATEGORY_NUMBER_${i}`));
  assert.equal(f.status.split(",").length, 3);
  const g = { ...EMPTY_FILTERS, faculty: "F1", dept: "D1", programme: "C00061", level: "300", cohort: "c1", adm: "2023", sex: "F", sstatus: "ACTIVE", q: "ada",
    channel: "BANK", from: "2026-01-01" };
  const u = new URL(outstandingHref("/finance/enquiry", g, "SCHOOL_FEES", "2025/2026"), "http://x");
  assert.equal(u.pathname, "/finance/enquiry/outstanding");
  assert.equal(u.searchParams.get("category"), "SCHOOL_FEES");
  assert.equal(u.searchParams.get("session"), "2025/2026");
  for (const [k, v] of [["faculty", "F1"], ["dept", "D1"], ["programme", "C00061"], ["level", "300"], ["cohort", "c1"], ["adm", "2023"], ["sex", "F"],
    ["sstatus", "ACTIVE"], ["q", "ada"]] as const) assert.equal(u.searchParams.get(k), v);
  assert.equal(u.searchParams.has("channel"), false);
  assert.equal(u.searchParams.has("from"), false);
  assert.equal(new URL(outstandingHref("/finance/enquiry", EMPTY_FILTERS, "GST", null), "http://x").searchParams.has("session"), false);
});

test("a faculty clears the department and programme under it; dates typed make the range custom", () => {
  const f = { ...EMPTY_FILTERS, faculty: "BAMS", dept: "ANA", programme: "C00061" };
  assert.deepEqual([withFilters(f, { faculty: "SC" }).dept, withFilters(f, { faculty: "SC" }).programme], ["", ""]);
  assert.equal(withFilters(f, { dept: "PHY" }).programme, "");
  assert.equal(withFilters(f, { programme: "C00062" }).dept, "ANA");
  assert.equal(withFilters({ ...EMPTY_FILTERS, preset: "today" }, { from: "2026-01-01" }).preset, "custom");
});

test("the date presets: today, yesterday, a week from Monday, this and the previous month, and the academic session", () => {
  const now = new Date(2026, 11, 9, 10, 0); // Wednesday 9 December 2026
  const p = (k: string) => applyPreset(EMPTY_FILTERS, k, "2025/2026", now);
  assert.deepEqual([p("today").from, p("today").to], ["2026-12-09", "2026-12-09"]);
  assert.deepEqual([p("yesterday").from, p("yesterday").to], ["2026-12-08", "2026-12-08"]);
  assert.deepEqual([p("this_week").from, p("this_week").to], ["2026-12-07", "2026-12-09"]);
  assert.deepEqual([p("this_month").from, p("this_month").to], ["2026-12-01", "2026-12-09"]);
  assert.deepEqual([p("previous_month").from, p("previous_month").to], ["2026-11-01", "2026-11-30"]);
  const s = p("this_session");
  assert.deepEqual([s.session, s.from, s.to, s.preset], ["2025/2026", "", "", "this_session"]);
  const january = applyPreset(EMPTY_FILTERS, "previous_month", null, new Date(2027, 0, 15));
  assert.deepEqual([january.from, january.to], ["2026-12-01", "2026-12-31"]);
  assert.deepEqual([p("").from, p("").preset], ["", ""]);
});

test("a click on a breakdown sets its filter; a month its first and last day", () => {
  assert.deepEqual(drill("DEPARTMENT", "ANA"), { dept: "ANA", programme: "" });
  assert.deepEqual(drill("CATEGORY", "GST"), { category: "GST" });
  assert.deepEqual(drill("OTHER", "ACCEPTANCE LETTER (legacy)"), { category: "OTHER" });
  assert.deepEqual(drill("STATUS", "PENDING"), { status: "PENDING" });
  assert.deepEqual(drill("MONTH", "2024-02"), { from: "2024-02-01", to: "2024-02-29", preset: "custom" });
  assert.equal(drill("LEVEL", null), null);
  assert.equal(drill("NOPE", "x"), null);
  assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
  assert.equal(monthRange("2026-13"), null);
});

test("the keyset cursor is the last row's sort key and payment; an export too large is refused in words, never cut short", () => {
  assert.equal(cursorOf(row), "1765180800.123456|00000000-0000-0000-0000-0000000000a1");
  assert.equal(cursorOf(null), null);
  assert.equal(exportRefusal(5000, "PDF"), null);
  assert.match(exportRefusal(5001, "PDF") ?? "", /5,001 payments match; narrow the filters to 5,000 or fewer for a PDF/);
  assert.equal(exportRefusal(50_000, "XLSX"), null);
  assert.match(exportRefusal(50_001, "XLSX") ?? "", /50,000 or fewer for an Excel workbook/);
});

test("an export row carries every column the screen shows, the amounts as numbers", () => {
  const cells = exportCells(row);
  assert.equal(cells.length, EXPORT_HEADERS.length);
  assert.equal(cells[EXPORT_HEADERS.indexOf("Amount (NGN)")], 70000);
  assert.equal(cells[EXPORT_HEADERS.indexOf("Refunded (NGN)")], 20000);
  assert.equal(typeof cells[EXPORT_HEADERS.indexOf("Amount (NGN)")], "number");
  assert.equal(cells[EXPORT_HEADERS.indexOf("Status")], "Part refunded");
  assert.equal(cells[EXPORT_HEADERS.indexOf("Gateway")], "PAYDirect");
  assert.equal(payerName(row), "INVENTED, Student");
  // an Other payment shows its own label, not "Other"
  const other = exportCells({ ...row, purpose_code: "OTHER", purpose_label: "Other", purpose: "ACCEPTANCE LETTER (legacy)" });
  assert.equal(other[EXPORT_HEADERS.indexOf("Purpose")], "ACCEPTANCE LETTER (legacy)");
  assert.equal(receivedTotal([row, { ...row, amount: "5", received: false }]), 70000);
});

test("the export's heading is built from what the API applied: the College's forced faculties, the session it defaulted to, every filter", () => {
  const lines = appliedLines({ college: true, facs: ["BAMS"], session: "2025/2026", cats: ["SCHOOL_FEES", "GST"], status: ["EXPIRED"], sex: "F", from: "2026-01-01" },
    { faculties: { BAMS: "Basic Medical Sciences" }, categories: { SCHOOL_FEES: "School fees" } });
  assert.deepEqual(lines[0], ["Scope", "College: Basic Medical Sciences"]);
  assert.ok(lines.some(([k, v]) => k === "Categories" && v === "School fees, GST"));
  assert.ok(lines.some(([k, v]) => k === "Status" && v === "Expired unpaid"));
  assert.ok(lines.some(([k, v]) => k === "Gender" && v === "Female"));
  assert.ok(lines.some(([k, v]) => k === "Payment date" && v === "2026-01-01 to …"));
  const uni = appliedLines({ college: false, session: "2025/2026", sessionDefaulted: true });
  assert.deepEqual(uni[0], ["Scope", "The University"]);
  assert.deepEqual(uni[1], ["Session", "2025/2026 (the University's current session)"]);
  const sum = summaryLines({ received: "75000", refunded: "25000", net: "50000", reversed: "9000", ok: 3, pending: 1, expired: 1, wallet: 0, carried: 0 }, 5);
  assert.deepEqual(sum[0], ["Matching payments", "5 of 5 matching"]);
  assert.deepEqual(sum[1], ["Total received", "NGN 75,000.00"]);
});

test("an export's heading sums exactly its own rows: received, refunded (never on a reversed row), reversed, and the count of each status", () => {
  const lines = rowsSummary([
    { amount: "70000", refunded: "20000", received: true, status: "PART_REFUNDED" },
    { amount: "9000", refunded: "0", received: false, status: "REVERSED" },
    { amount: "30000", refunded: "0", received: false, status: "PENDING" },
    { amount: "20000", refunded: "0", received: false, status: "SUCCESSFUL" },
  ]);
  assert.deepEqual(lines[0], ["Matching payments", "4 of 4 matching"]);
  assert.deepEqual(lines[1], ["Total received", "NGN 70,000.00"]);
  assert.deepEqual(lines[2], ["Refunded", "NGN 20,000.00"]);
  assert.deepEqual(lines[3], ["Reversed", "NGN 9,000.00"]);
  assert.deepEqual(lines[5], ["Pending / expired unpaid / reversed", "1 / 0 / 1"]);
  assert.deepEqual(lines[6], ["Paid from the old portal's wallet (not received)", "NGN 0.00"]);
});

test("V813: an old-portal E-Wallet fee's covered part is wallet money in an export, as on the cards: received net of it, shown apart", () => {
  const rows = [
    { amount: "10000", refunded: "0", received: true, status: "SUCCESSFUL", wallet_covered: "0" },
    { amount: "15000", refunded: "0", received: true, status: "SUCCESSFUL", wallet_covered: "10000" },
    { amount: "4000", refunded: "0", received: false, status: "PENDING", wallet_covered: "0" },
  ];
  assert.equal(receivedTotal(rows), 15000);
  const lines = rowsSummary(rows);
  assert.deepEqual(lines[1], ["Total received", "NGN 15,000.00"]);
  assert.deepEqual(lines[6], ["Paid from the old portal's wallet (not received)", "NGN 10,000.00"]);
  // a row from an API before V813 carries no covered part and counts whole
  assert.equal(receivedTotal([{ amount: "70000", received: true }]), 70000);
});

test("V815: item and received are filters of the enquiry (the report's drill-down): read, sent to the API and written into the address", () => {
  assert.ok(FILTER_KEYS.includes("item") && FILTER_KEYS.includes("received"));
  const f = readFilters({ item: "  SCHOOL FEES ", received: "true", from: "2026-12-01", to: "2026-12-08" });
  assert.equal(f.item, "SCHOOL FEES");
  assert.equal(f.received, "1");
  assert.equal(readFilters({ received: "yes" }).received, "");
  assert.equal(readFilters({ item: "x".repeat(300) }).item.length, 120);
  const q = new URLSearchParams(apiQuery(f));
  assert.equal(q.get("item"), "SCHOOL FEES");
  assert.equal(q.get("received"), "1");
  const href = pageHref("/finance/enquiry", f);
  assert.equal(new URLSearchParams(href.split("?")[1]).get("received"), "1");
  assert.deepEqual(readFilters(Object.fromEntries(new URLSearchParams(href.split("?")[1]))), f);
  // an item with & and / survives the address
  const odd = readFilters({ item: "A & B / C" });
  assert.equal(new URLSearchParams(pageHref("/x", odd).split("?")[1]).get("item"), "A & B / C");
  assert.deepEqual(withFilters(f, { item: "" }).item, "");
  // the outstanding link never carries them
  assert.ok(!/item|received/.test(outstandingHref("/finance/enquiry", f, "SCHOOL_FEES", null)));
});

test("V815: asOf is the page's, not a filter: read from the address, kept out of every filter list", () => {
  assert.equal(readAsOf({ asOf: "2026-12-08T09:15:30.123456Z" }), "2026-12-08T09:15:30.123456Z");
  assert.equal(readAsOf({ asOf: "2026-12-08T10:15:30+01:00" }), "2026-12-08T10:15:30+01:00");
  assert.equal(readAsOf({ asOf: "tomorrow" }), null);
  assert.equal(readAsOf({}), null);
  assert.ok(!(FILTER_KEYS as string[]).includes("asOf"));
  assert.ok(!("asOf" in EMPTY_FILTERS));
  assert.ok(!/asOf/.test(pageHref("/finance/enquiry", readFilters({ asOf: "2026-12-08T09:15:30Z", item: "X" }))));
});

test("V815: the export's heading names a Faculty Financial Controller's faculty as the scope, and the report's item and received flag", () => {
  const names = { faculties: { BAMS: "Basic Medical Sciences" } };
  assert.deepEqual(appliedLines({ facultyBound: true, fac: "BAMS" }, names).slice(0, 2), [["Scope", "Basic Medical Sciences"]]);
  assert.ok(!appliedLines({ facultyBound: true, fac: "BAMS" }, names).some(([k]) => k === "Faculty"));
  assert.deepEqual(appliedLines({ college: true, facs: ["BAMS"] }, names)[0], ["Scope", "College: Basic Medical Sciences"]);
  assert.deepEqual(appliedLines({}, names)[0], ["Scope", "The University"]);
  assert.deepEqual(appliedLines({ fac: "BAMS" }, names).slice(0, 2), [["Scope", "The University"], ["Faculty", "Basic Medical Sciences"]]);
  const lines = appliedLines({ item: "SCHOOL FEES", received: true }, names);
  assert.ok(lines.some(([k, v]) => k === "Payment item" && v === "SCHOOL FEES"));
  assert.ok(lines.some(([k, v]) => k === "Money received only" && /brought in money/.test(v)));
  assert.ok(!appliedLines({}, names).some(([k]) => k === "Money received only" || k === "Payment item"));
});

test("V815: the scope words and the opening notice follow the office, the amount line names the wallet's part", () => {
  const base = { college: false, collegeFaculties: [] as string[], faculties: [{ code: "BAMS", name: "Basic Medical Sciences" }] };
  assert.equal(scopeWords(base), "The University");
  assert.equal(scopeWords({ ...base, college: true, collegeFaculties: ["BAMS"] }), "The College: Basic Medical Sciences");
  assert.equal(scopeWords({ ...base, scope: { kind: "FACULTY", label: "Faculty of Basic Medical Sciences" } }), "Faculty of Basic Medical Sciences");
  assert.equal(scopeTitle(base), "Every payment of the University");
  assert.equal(scopeTitle({ college: true }), "Held to the College's faculties");
  assert.equal(scopeTitle({ college: false, scope: { kind: "FACULTY", label: "Faculty of X" } }), "Held to Faculty of X");
  assert.equal(walletCoveredWords({ wallet_covered: "10000.00" }), "of which ₦10,000.00 from the wallet, not received");
  assert.equal(walletCoveredWords({ wallet_covered: "0.00" }), null);
  assert.equal(walletCoveredWords({}), null);
});

test("V815: the Outstanding page opens on the first obligation category the office may read, school fees when the API names none", () => {
  assert.equal(defaultCategory({ outstandingCategories: ["GST", "SIWES"] }), "GST");
  assert.equal(defaultCategory({ outstandingCategories: [] }), "SCHOOL_FEES");
  assert.equal(defaultCategory({}), "SCHOOL_FEES");
});
