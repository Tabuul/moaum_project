import { test } from "node:test";
import assert from "node:assert/strict";
import { dimensionLabel, dimensionRows, drill, eligibilityWord, filterLines, manualLines, readFilters, regQuery, rowFilterType, rowType, totalRow, NO_FILTERS, ROW_COLUMNS, TYPE_FILTERS, type RegRow, type SummaryRow } from "./course-registration-report.ts";

test("the filters read only what is well formed", () => {
  const f = readFilters({ category: "gst", curriculum: "bmas", sex: "x", reg: "approved", eligible: "no", course: "csc 401", offering: "not-a-uuid",
    from: "2026-10-01", to: "yesterday", q: "  Terhemba ", dropped: "1" });
  assert.equal(f.category, "GST");
  assert.equal(f.curriculum, "BMAS");
  assert.equal(f.sex, "");
  assert.equal(f.reg, "APPROVED");
  assert.equal(f.eligible, "NO");
  assert.equal(f.course, "CSC 401");
  assert.equal(f.offering, "");
  assert.equal(f.from, "2026-10-01");
  assert.equal(f.to, "");
  assert.equal(f.q, "Terhemba");
  assert.equal(f.dropped, true);
  assert.equal(readFilters({ category: "SOMETHING" }).category, "");
  assert.equal(readFilters({ offering: "65200000-0000-4000-8000-000000000011" }).offering, "65200000-0000-4000-8000-000000000011");
});

test("the query carries the scope and only the filters set; every semester leaves the semester out", () => {
  const q = regQuery({ session: "2025/2026", sem: "0", fac: "SCI", dept: "", prog: "", level: "300" }, { ...NO_FILTERS, category: "CARRY_OVER", dropped: true });
  assert.equal(q.toString(), "session=2025%2F2026&fac=SCI&level=300&category=CARRY_OVER&dropped=true");
  // V663: the type beside the category — CARRY-OVER + GST
  assert.equal(regQuery({ session: "2025/2026", sem: "1", fac: "", dept: "", prog: "", level: "" }, { ...NO_FILTERS, category: "GST", type: "CARRY_OVER" }).toString(),
    "session=2025%2F2026&semester=1&category=GST&type=CARRY_OVER");
  assert.equal(readFilters({ type: "carry-over" }).type, "CARRY_OVER");
  assert.equal(readFilters({ type: "LATE" }).type, "");
  assert.equal(regQuery({ session: "", sem: "1", fac: "", dept: "CSC", prog: "", level: "" }, NO_FILTERS).toString(), "semester=1&dept=CSC");
});

test("the filters in words, for an export's facts", () => {
  assert.deepEqual(filterLines({ ...NO_FILTERS, category: "GST", sex: "F", eligible: "NO", from: "2026-10-01" }),
    [["Category", "GST courses"], ["Sex", "Female"], ["Card or permit", "Not held"], ["Registered", "2026-10-01 to …"]]);
});

test("eligibility is the permit for a general course and the card for any other", () => {
  assert.equal(eligibilityWord({ category: "GST", holds_card: true, holds_permit: false, eligible: false }), "No permit");
  assert.equal(eligibilityWord({ category: "EPS", holds_card: false, holds_permit: true, eligible: true }), "Permit");
  assert.equal(eligibilityWord({ category: "DEPARTMENTAL", holds_card: true, holds_permit: false, eligible: true }), "Card");
  assert.equal(eligibilityWord({ category: "OTHER", holds_card: false, holds_permit: true, eligible: false }), "No card");
});

test("manual lines: the presets, or a custom number from 0 to 60", () => {
  assert.equal(manualLines("15", ""), 15);
  assert.equal(manualLines("7", ""), null);
  assert.equal(manualLines("custom", "0"), 0);
  assert.equal(manualLines("custom", "60"), 60);
  assert.equal(manualLines("custom", "61"), null);
  assert.equal(manualLines("custom", "ten"), null);
});

test("a dimension's rows, the largest first; labels and the filter each opens", () => {
  const rows: SummaryRow[] = [
    { dimension: "TOTAL", key: "", label: "All", registrations: 9, students: 3, male: 1, female: 2, other_sex: 0, carry_over: 1, eligible: 4 },
    { dimension: "SEX", key: "F", label: "Female", registrations: 6, students: 2, male: 0, female: 2, other_sex: 0, carry_over: 1, eligible: 3 },
    { dimension: "SEX", key: "", label: "Not stated", registrations: 1, students: 1, male: 0, female: 0, other_sex: 1, carry_over: 0, eligible: 0 },
    { dimension: "LEVEL", key: "300", label: "300", registrations: 9, students: 3, male: 1, female: 2, other_sex: 0, carry_over: 1, eligible: 4 },
    { dimension: "COURSE", key: "65200000-0000-4000-8000-000000000011", label: "ZZA 652 — Check", registrations: 2, students: 2, male: 1, female: 1, other_sex: 0, carry_over: 1, eligible: 1 },
  ];
  assert.equal(totalRow(rows)?.registrations, 9);
  assert.deepEqual(dimensionRows(rows, "SEX").map((r) => r.key), ["F", ""]);
  assert.equal(dimensionLabel("SEX", rows[2]), "Not stated");
  assert.equal(dimensionLabel("LEVEL", rows[3]), "300 Level");
  assert.deepEqual(drill("SEX", ""), { sex: "U" });
  assert.deepEqual(drill("FACULTY", "SCI"), { fac: "SCI", dept: "", prog: "" });
  assert.deepEqual(drill("COURSE", rows[4].key), { offering: rows[4].key });
});

test("P8: a row's type follows the carry-over's state — a stale one is never a plain carry-over, nor called current", () => {
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: true, carry_state: "OWED" }), "CARRY-OVER");
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: true, carry_state: "PASSED_LATER" }), "CARRY-OVER");
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: false, carry_state: "CLEARED_BY_PASS" }), "CARRY-OVER, NOT REQUIRED");
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: false, carry_state: "NOT_OWED" }), "CARRY-OVER, NOT OWED NOW");
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: false, carry_state: "SUMMER" }), "SUMMER COURSE");
  assert.equal(rowType({ entry_type: "CURRENT", carry_over: false, carry_state: null }), "CURRENT");
  // an older answer: the flag alone, as before
  assert.equal(rowType({ entry_type: "CARRYOVER", carry_over: true }), "CARRY-OVER");
  const type = ROW_COLUMNS.find(([h]) => h === "Type")![1];
  assert.equal(type({ entry_type: "CARRYOVER", carry_over: false, carry_state: "CLEARED_BY_TRANSFER" } as RegRow), "CARRY-OVER, NOT REQUIRED");
});

test("V791 round 2 (Q15): the Type filter is three-way, and a row it returns as Current is never typed otherwise", () => {
  // the address carries the new value; the three words, on the select and in an export's facts
  assert.equal(readFilters({ type: "not-required" }).type, "NOT_REQUIRED");
  assert.equal(readFilters({ type: "NOT_REQUIRED" }).type, "NOT_REQUIRED");
  assert.equal(regQuery({ session: "2025/2026", sem: "1", fac: "", dept: "", prog: "", level: "" }, { ...NO_FILTERS, type: "NOT_REQUIRED" }).get("type"), "NOT_REQUIRED");
  assert.deepEqual(filterLines({ ...NO_FILTERS, type: "CARRY_OVER" }), [["Type", "Carry-over"]]);
  assert.deepEqual(filterLines({ ...NO_FILTERS, type: "CURRENT" }), [["Type", "Current"]]);
  assert.deepEqual(filterLines({ ...NO_FILTERS, type: "NOT_REQUIRED" }), [["Type", "Carry-over not required, Summer or spillover"]]);
  assert.deepEqual(TYPE_FILTERS.map(([k]) => k), ["CURRENT", "CARRY_OVER", "NOT_REQUIRED"]);
  // every shape of row: the filter it falls under agrees with its type — Current is "CURRENT", Carry-over "CARRY-OVER", Not required neither
  const states = [null, "OWED", "PASSED_HERE", "PASSED_LATER", "CLEARED_LATER_BY_TRANSFER", "DECLARED", "CLEARED_BY_PASS", "CLEARED_BY_TRANSFER", "NOT_OWED", "SPILLOVER", "SUMMER"];
  const counted = ["OWED", "PASSED_HERE", "PASSED_LATER", "CLEARED_LATER_BY_TRANSFER", "DECLARED"];
  for (const entry_type of ["CURRENT", "ELECTIVE", "GST", "DEFERRED", "CARRYOVER"]) for (const carry_state of states) {
    const carry_over = entry_type === "CARRYOVER" && counted.includes(carry_state ?? "");
    const r = { entry_type, carry_over, carry_state };
    const f = rowFilterType(r);
    const t = rowType(r);
    if (f === "CURRENT") assert.equal(t, "CURRENT", `${entry_type} ${carry_state}`);
    if (f === "CARRY_OVER") assert.equal(t, "CARRY-OVER", `${entry_type} ${carry_state}`);
    if (f === "NOT_REQUIRED" && carry_state) assert.ok(t !== "CURRENT" && t !== "CARRY-OVER", `${entry_type} ${carry_state}: ${t}`);
  }
  // the review's shapes: ZPC 701 passed before (not required), ZPC 703 owed, a plain entry
  assert.equal(rowFilterType({ entry_type: "CARRYOVER", carry_over: false }), "NOT_REQUIRED");
  assert.equal(rowFilterType({ entry_type: "CARRYOVER", carry_over: true }), "CARRY_OVER");
  assert.equal(rowFilterType({ entry_type: "CURRENT", carry_over: false }), "CURRENT");
});
