import { test } from "node:test";
import assert from "node:assert/strict";
import { SUMMER_DESK_WORDS, ruleWords, summerCourse, supportMayDrop, type CurrentCourse } from "./support.ts";

const course = (extra: Partial<CurrentCourse>): Pick<CurrentCourse, "entry_type" | "marked" | "carry_state" | "added_as" | "summer"> => ({ entry_type: "CURRENT", marked: false, ...extra });

test("P12: ICT Support's screen offers Drop for a carry-over placed on a ticket and passed since, as support_drop_checks allows", () => {
  // the ticketed carry-over the student was told to ask ICT Support about: cleared by a pass before the registration, or by the transfer
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS" }), false), true);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_TRANSFER" }), false), true);
  // never one with a mark recorded, one still owed, one passed here or later, a Summer course, one not owed with no pass, or a declared one
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS", marked: true }), false), false);
  for (const s of ["OWED", "PASSED_HERE", "PASSED_LATER", "SUMMER", "NOT_OWED", "SPILLOVER", "DECLARED"]) {
    assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: s }), false), false, s);
  }
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS", added_as: "CARRY_OVER_DECLARED" }), false), false);
  // an older answer sends no state: no Drop for a carry-over, as before
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER" }), false), false);
});

test("Q6: no Drop for a course of a Summer registration — a paid Summer carry-over passed since is decided on the Summer Semester desk", () => {
  // the review's shapes: a Summer carry-over passed since (CLEARED_BY_PASS, as the state's order reads it) or cleared by a transfer
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS", summer: true }), false), false);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_TRANSFER", summer: true }), false), false);
  // every course of the Summer registration (the University's decision of 29 November 2026): a CURRENT-typed one too
  assert.equal(supportMayDrop(course({ summer: true }), false), false);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "SUMMER", summer: true }), false), false);
  // the same carry-over of a semester-1 registration is still dropped (control); summer false or missing is not the Summer
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS", summer: false }), false), true);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS" }), false), true);
  assert.equal(summerCourse({ summer: true }), true);
  assert.equal(summerCourse({ summer: null }), false);
  assert.equal(summerCourse({}), false);
  assert.equal(SUMMER_DESK_WORDS, "Decided on the Summer Semester desk");
});

test("the rest of the rule is as before: any unmarked course in the SIWES semester, any unmarked course that is not a carry-over or deferred", () => {
  assert.equal(supportMayDrop(course({}), false), true);
  assert.equal(supportMayDrop(course({ marked: true }), false), false);
  assert.equal(supportMayDrop(course({ entry_type: "DEFERRED" }), false), false);
  assert.equal(supportMayDrop(course({ entry_type: "DEFERRED" }), true), true);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER" }), true), true);
  assert.equal(supportMayDrop(course({ entry_type: "CARRYOVER", marked: true }), true), false);
});

test("P26, P10: a rule's words are the engine's message (a reader looking for detail showed none on the Student edit page)", () => {
  assert.deepEqual(ruleWords({ rule: "NOT_CARRYOVER", label: "Not a carry-over that must be repeated", message: "ZPC 706 is not owed now but has no pass on record: it is not dropped here" }),
    { name: "Not a carry-over that must be repeated", words: "ZPC 706 is not owed now but has no pass on record: it is not dropped here" });
  // an older answer's detail, and a rule with no label
  assert.deepEqual(ruleWords({ rule: "NO_MARK", detail: "A mark is recorded" }), { name: "NO_MARK", words: "A mark is recorded" });
  assert.deepEqual(ruleWords({}), { name: "", words: "" });
});
