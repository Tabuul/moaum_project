import { test } from "node:test";
import assert from "node:assert/strict";
import { arity, cell, complete, definition, heavyUnnarrowed, NARROW_IN, narrowed, opsFor, orderable, QUERY_PRESETS, type QSource } from "./dbops.ts";

const src: QSource = { key: "EXAM_READINESS", label: "Examination readiness", note: "", period: true, columns: ["name", "matric_no"], sort: "name", sortDir: "asc", required: null,
  fields: [{ key: "name", label: "Student name", type: "TEXT", money: false }, { key: "level", label: "Level", type: "INT", money: false }] };

test("the operators each type takes, and what each takes (V640)", () => {
  assert.deepEqual(opsFor("BOOL"), ["is"]);
  assert.ok(opsFor("TEXT").includes("contains") && !opsFor("TEXT").includes("gt"));
  assert.ok(opsFor("INT").includes("between"));
  assert.equal(arity("empty"), 0);
  assert.equal(arity("between"), 2);
  assert.equal(arity("in"), "list");
  assert.equal(complete({ field: "level", op: "between", value: "100" }), false);
  assert.equal(complete({ field: "level", op: "between", value: "100", value2: "300" }), true);
});

test("the definition sent carries complete conditions only, the period for a source that needs it, never SQL", () => {
  const d = definition(src, { session: "2026/2027", semester: 1, filters: [
    { field: "level", op: "in", value: "200, 300" }, { field: "name", op: "contains", value: "" }, { field: "name", op: "empty" }] });
  assert.deepEqual(d.filters, [{ field: "level", op: "in", values: ["200", "300"] }, { field: "name", op: "empty" }]);
  assert.equal(d.session, "2026/2027");
  assert.equal(d.rule, "CARD");
  assert.deepEqual(d.columns, ["name", "matric_no"]);
  assert.equal(d.group, null);
  assert.equal(JSON.stringify(d).includes("SELECT"), false);
  assert.equal(QUERY_PRESETS.payments.source, "PAYMENTS");
  assert.equal(cell(true, "BOOL"), "Yes");
  assert.equal(cell("2026-10-23T08:00:00Z", "DATE"), "2026-10-23");
  assert.equal(cell("12", "INT"), 12);
});

test("V791 round 2 (Q17): Carry-overs (read registration by registration) is sorted, grouped, added up, filtered or exported only for a narrowed query", () => {
  const reg: QSource = { key: "REGISTRATIONS", label: "Course registrations", note: "", period: true, columns: ["name", "courses"], sort: "name", sortDir: "asc", required: null,
    fields: [{ key: "name", label: "Student name", type: "TEXT", money: false }, { key: "programme", label: "Programme", type: "ENUM", money: false },
      { key: "department", label: "Department", type: "ENUM", money: false }, { key: "matric_no", label: "Matric No", type: "TEXT", money: false },
      { key: "jamb_no", label: "JAMB No", type: "TEXT", money: false }, { key: "level", label: "Level", type: "INT", money: false },
      { key: "carryover_entries", label: "Carry-over entries (as registered)", type: "INT", money: false },
      { key: "carryovers", label: "Carry-overs", type: "INT", money: false, heavy: true }] };
  const d = (o: Parameters<typeof definition>[1]) => definition(reg, { session: "2025/2026", semester: 1, ...o });
  // not narrowed: the heavy field is not offered to sort, group or add up by; the cheap stored count is
  assert.deepEqual(orderable(reg, []).map((f) => f.key).includes("carryovers"), false);
  assert.ok(orderable(reg, []).some((f) => f.key === "carryover_entries"));
  // each use the server refuses (QUERY_NARROW) is named before it is run: a condition, the sort, the group, its sum, an export's column
  assert.deepEqual(heavyUnnarrowed(reg, d({ filters: [{ field: "carryovers", op: "gt", value: "0" }] })), ["Carry-overs"]);
  assert.deepEqual(heavyUnnarrowed(reg, d({ sort: { field: "carryovers", dir: "desc" } })), ["Carry-overs"]);
  assert.deepEqual(heavyUnnarrowed(reg, d({ group: { field: "level", sum: "carryovers" } })), ["Carry-overs"]);
  assert.deepEqual(heavyUnnarrowed(reg, d({ group: { field: "carryovers" } })), ["Carry-overs"]);
  assert.deepEqual(heavyUnnarrowed(reg, d({ columns: ["name", "carryovers"] })), []);
  assert.deepEqual(heavyUnnarrowed(reg, d({ columns: ["name", "carryovers"] }), true), ["Carry-overs"]);
  // the stored count is free
  assert.deepEqual(heavyUnnarrowed(reg, d({ sort: { field: "carryover_entries", dir: "desc" }, group: { field: "level", sum: "carryover_entries" } }), true), []);
  // narrowed as the server reads it: the programme, the department or the student named, or among at most 10 values
  for (const c of [{ field: "programme", op: "eq", value: "CSC" }, { field: "department", op: "eq", value: "CMP" }, { field: "matric_no", op: "eq", value: "X/1" },
    { field: "jamb_no", op: "eq", value: "J1" }, { field: "programme", op: "in", value: "CSC, MTH" }]) {
    const n = d({ filters: [c], sort: { field: "carryovers", dir: "desc" }, columns: ["carryovers"] });
    assert.equal(narrowed(n.filters), true, c.field);
    assert.deepEqual(heavyUnnarrowed(reg, n, true), [], c.field);
    assert.ok(orderable(reg, n.filters).some((f) => f.key === "carryovers"), c.field);
  }
  // not narrowed: another field, an operator that does not name one (contains, is not), a list over 10, an empty value
  const eleven = Array.from({ length: NARROW_IN + 1 }, (_, i) => `P${i}`).join(", ");
  for (const c of [{ field: "level", op: "eq", value: "300" }, { field: "matric_no", op: "contains", value: "MOAU" }, { field: "programme", op: "ne", value: "CSC" },
    { field: "programme", op: "in", value: eleven }, { field: "programme", op: "eq", value: "" }]) {
    assert.equal(narrowed(d({ filters: [c] }).filters), false, `${c.field} ${c.op}`);
  }
  // a source with no heavy field is never held back
  assert.equal(orderable(src, []).length, src.fields.length);
  assert.deepEqual(heavyUnnarrowed(src, definition(src, { sort: { field: "level", dir: "asc" } }), true), []);
});
