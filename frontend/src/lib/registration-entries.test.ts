import { test } from "node:test";
import assert from "node:assert/strict";
import { entriesOf, entryRank, shownEntries, type RegEntry } from "./registration-entries.ts";

const listed: RegEntry[] = [
  { code: "CSC 201", title: "Data", units: 3, kind: "Core", type: "CURRENT" },
  { code: "MTH 101", title: "Maths", units: 3, kind: "Core", type: "CARRYOVER" },
  { code: "GST 211", title: "Logic", units: 2, kind: "GST", type: "GST" },
];

test("P16: the registration opened shows the list's courses until its own read comes, a carry-over first", () => {
  assert.deepEqual(shownEntries(listed, null).map((e) => e.code), ["MTH 101", "GST 211", "CSC 201"]);
  assert.deepEqual(shownEntries(null, null), []);
  // the read replaces the list's courses, with each carry-over's state
  const read = entriesOf([{ code: "MTH 101", title: "Maths", units: 3, kind: "Core", type: "CARRYOVER", status: "REGISTERED", carryState: "CLEARED_BY_PASS", clearedSession: "2024/2025", clearedSemester: 2 }])!;
  const shown = shownEntries(listed, read);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].carryState, "CLEARED_BY_PASS");
  assert.equal(shown[0].clearedSemester, 2);
});

test("P16: the per-registration answer is read under either naming, as a list or an object; anything else keeps the list's courses", () => {
  const a = entriesOf({ entries: [{ courseCode: "MTH 101", title: "Maths", units: "3", kind: null, entryType: "CARRYOVER", carry_state: "OWED", note: "Carry-over" }, { title: "no code" }] })!;
  assert.equal(a.length, 1);
  assert.deepEqual(a[0], { code: "MTH 101", title: "Maths", units: 3, kind: null, type: "CARRYOVER", status: null, carryState: "OWED", clearedSession: null, clearedSemester: null, clearanceRef: null, carryNote: "Carry-over" });
  assert.equal(entriesOf(null), null);
  assert.equal(entriesOf({ status: 404, title: "Not found" }), null);
  assert.equal(entriesOf("<html>"), null);
  assert.deepEqual(entriesOf([]), []);
});

test("the desk's order: carry-over, GST, core, elective", () => {
  assert.equal(entryRank({ type: "CARRYOVER", kind: "GST" }), 0);
  assert.equal(entryRank({ type: "GST", kind: "GST" }), 1);
  assert.equal(entryRank({ type: "CURRENT", kind: "Compulsory" }), 2);
  assert.equal(entryRank({ type: "CURRENT", kind: "Elective" }), 3);
});
