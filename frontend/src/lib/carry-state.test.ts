import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CARRY_OVER_DEFINITION, CARRY_STATES, addressWithoutRefresh, COUNTED_CARRY, figuresAsAt, OWED_STATES, carryFormLine, carryMark, carryStateOf, carryTypeWord, carryVerifyLine, carryWords, historyCarryCount, historyStatus, keptCarryNote, mayDropStale,
  outstandingLines, owedPill, owedStateOf, periodWords, registeredCarryCount, retakeWords, slipCarryOvers, staleDropHow, withOwedStates,
  type CarryState, type CarryStated,
} from "./carry-state.ts";

const carry = (state: string | null, extra: Partial<CarryStated> = {}): CarryStated => ({ entryType: "CARRYOVER", status: "REGISTERED", carryState: state, ...extra });

test("every state the server sends has its words, its pill and whether it is owed", () => {
  const owedOnly = CARRY_STATES.filter((s) => carryWords(carry(s, { clearedSession: "2024/2025", clearedSemester: 2, clearanceRef: "TCL/2026/3" }))!.owed);
  assert.deepEqual(owedOnly, ["OWED"]);
  for (const s of CARRY_STATES) {
    const w = carryWords(carry(s))!;
    assert.equal(w.state, s);
    assert.ok(w.pill.length > 0, s);
  }
  assert.deepEqual(carryWords(carry("OWED")), { state: "OWED", pill: "Carry-over", kind: "bad", line: null, owed: true, muted: false });
  assert.equal(carryWords(carry("PASSED_HERE"))!.pill, "Carry-over · passed");
  assert.equal(carryWords(carry("DECLARED"))!.pill, "Carry-over (declared)");
  assert.equal(carryWords(carry("SPILLOVER"))!.pill, "Spillover");
  assert.equal(carryWords(carry("NOT_OWED"))!.pill, "Not owed now");
  assert.ok(carryWords(carry("NOT_OWED"))!.muted);
  // V791 round 1 (P2, P5): every state the database names has its words; a pill is never empty
  const ALL: CarryState[] = ["OWED", "PASSED_HERE", "PASSED_LATER", "CLEARED_BY_PASS", "CLEARED_BY_TRANSFER", "CLEARED_LATER_BY_TRANSFER", "DECLARED", "SPILLOVER", "SUMMER", "NOT_OWED"];
  assert.deepEqual(CARRY_STATES, ALL);
});

test("P2: a carry-over owed when registered and passed at a later sitting reads as a carry-over of that sitting, never 'Not required'", () => {
  const w = carryWords(carry("PASSED_LATER", { clearedSession: "2026/2027", clearedSemester: 1 }))!;
  assert.deepEqual(w, { state: "PASSED_LATER", pill: "Carry-over", kind: "warn", line: "Passed later — 2026/2027 First Semester", owed: false, muted: false });
  assert.equal(carryWords(carry("PASSED_LATER"))!.line, "Passed at a later sitting");
  // the transfer's own version, where the database names it so
  assert.equal(carryWords(carry("CLEARED_LATER_BY_TRANSFER", { clearanceRef: "TCL/2026/9" }))!.line, "Cleared later by your transfer (TCL/2026/9)");
  assert.equal(carryWords(carry("CLEARED_LATER_BY_TRANSFER"), "staff")!.line, "Cleared later by the student's transfer");
  assert.equal(carryWords(carry("CLEARED_LATER_BY_TRANSFER"))!.muted, false);
  // never dropped: it is examination history
  assert.equal(mayDropStale(carry("PASSED_LATER")), false);
  assert.equal(mayDropStale(carry("CLEARED_LATER_BY_TRANSFER")), false);
});

test("P5: a Summer course the record does not owe reads as a Summer course, in the server's words, never 'Carry-over (declared)'", () => {
  const w = carryWords(carry("SUMMER", { carryNote: "Summer course — named by the Academic Office" }))!;
  assert.deepEqual(w, { state: "SUMMER", pill: "Summer course", kind: "info", line: "Summer course — named by the Academic Office", owed: false, muted: false });
  // a note that only repeats the pill adds no line
  assert.equal(carryWords(carry("SUMMER", { carryNote: "Summer course" }))!.line, null);
  assert.equal(carryWords(carry("SUMMER"))!.line, null);
  assert.equal(mayDropStale(carry("SUMMER")), false);
});

test("P10: a course not owed with no pass tells the reader who looks at it (no door drops it)", () => {
  assert.equal(carryWords(carry("NOT_OWED"))!.line, "Not owed now; the Academic Office reviews it");
  assert.equal(carryWords(carry("NOT_OWED"), "staff")!.line, "Not owed now, no pass on record; the Academic Office reviews it");
  assert.equal(carryWords(carry("NOT_OWED", { carryNote: "Not owed now (an elective)" }))!.line, "Not owed now (an elective); the Academic Office reviews it");
  // the server's words already naming the office are kept whole
  assert.equal(carryWords(carry("NOT_OWED", { carryNote: "Not owed now: the Academic Office reviews it" }))!.line, "Not owed now: the Academic Office reviews it");
  assert.equal(mayDropStale(carry("NOT_OWED")), false);
});

test("a course cleared by a pass names the sitting of the pass; one cleared by a transfer names the clearance", () => {
  const p = carryWords(carry("CLEARED_BY_PASS", { clearedSession: "2024/2025", clearedSemester: 2 }))!;
  assert.equal(p.pill, "Not required");
  assert.equal(p.line, "Not required — passed 2024/2025 Second Semester");
  assert.equal(p.kind, "grey");
  assert.ok(p.muted && !p.owed);
  // the session alone, the server's note, or neither
  assert.equal(carryWords(carry("CLEARED_BY_PASS", { clearedSession: "2023/2024" }))!.line, "Not required — passed 2023/2024");
  assert.equal(carryWords(carry("CLEARED_BY_PASS", { carryNote: "passed as BSU-EDU 103" }))!.line, "Not required — passed as BSU-EDU 103");
  assert.equal(carryWords(carry("CLEARED_BY_PASS"))!.line, "Not required — passed at another sitting");
  // the database's note is already the whole words
  assert.equal(carryWords(carry("CLEARED_BY_PASS", { carryNote: "Not required — passed 2024/2025 Second Semester" }))!.line, "Not required — passed 2024/2025 Second Semester");
  assert.equal(carryWords(carry("CLEARED_BY_TRANSFER", { clearanceRef: "TCL/2026/3" }))!.line, "Not required — cleared by your transfer (TCL/2026/3)");
  assert.equal(carryWords(carry("CLEARED_BY_TRANSFER", { clearanceRef: "TCL/2026/3" }), "staff")!.line, "Not required — cleared by the student's transfer (TCL/2026/3)");
  // a staff list's snake_case fields read the same
  assert.equal(carryWords({ entryType: "CARRYOVER", carry_state: "CLEARED_BY_PASS", cleared_session: "2024/2025", cleared_semester: 1 }, "staff")!.line,
    "Not required — passed 2024/2025 First Semester");
});

test("an older API sends no state: a carry-over reads as before, anything else is not a carry-over; an unknown state is never guessed", () => {
  assert.deepEqual(carryWords({ entryType: "CARRYOVER", status: "REGISTERED" }), { state: null, pill: "Carry-over", kind: "bad", line: null, owed: true, muted: false });
  assert.equal(carryWords({ entryType: "CURRENT" }), null);
  assert.equal(carryStateOf(carry("SOMETHING_NEW")), null);
  assert.equal(carryWords(carry("SOMETHING_NEW"))!.pill, "Carry-over");
  assert.equal(carryWords({ entryType: "CURRENT", carryState: null }), null);
});

test("the student's drop door takes only a carry-over passed elsewhere or cleared by a transfer, never one with no state sent", () => {
  assert.deepEqual(CARRY_STATES.filter((s) => mayDropStale(carry(s))), ["CLEARED_BY_PASS", "CLEARED_BY_TRANSFER"]);
  assert.equal(mayDropStale({ entryType: "CARRYOVER" }), false);
  assert.equal(mayDropStale(carry("CLEARED_BY_PASS", { addedAs: "CARRY_OVER_DECLARED" })), false);
  // a staff list's snake_case (the support desk's current registration, P12)
  assert.equal(mayDropStale({ carry_state: "CLEARED_BY_PASS", added_as: null }), true);
  assert.equal(mayDropStale({ carry_state: "CLEARED_BY_TRANSFER", added_as: "CARRY_OVER_DECLARED" }), false);
});

test("Registered Carry-Overs counts only what is owed now, never a course dropped or taken off", () => {
  const entries: CarryStated[] = [
    carry("OWED"), carry("OWED", { status: "WITHDRAWN" }), carry("OWED", { status: "DROPPED" }), carry("CLEARED_BY_PASS"), carry("PASSED_HERE"),
    carry("DECLARED"), carry("SPILLOVER"), carry("NOT_OWED"), carry("CLEARED_BY_TRANSFER"), { entryType: "CURRENT", status: "REGISTERED" },
    carry("PASSED_LATER"), carry("SUMMER"), carry("CLEARED_LATER_BY_TRANSFER"),
  ];
  assert.equal(registeredCarryCount(entries), 1);
  // an older API: every carry-over standing, as before — but never one taken off (withdrawn)
  assert.equal(registeredCarryCount([{ entryType: "CARRYOVER", status: "REGISTERED" }, { entryType: "CARRYOVER", status: "WITHDRAWN" }, { entryType: "CARRYOVER", status: "DROPPED" }]), 1);
  assert.equal(registeredCarryCount(null), 0);
});

test("the history counts the carry-overs that read as carry-overs", () => {
  assert.equal(historyCarryCount([carry("OWED"), carry("PASSED_HERE"), carry("DECLARED"), carry("CLEARED_BY_PASS"), carry("CLEARED_BY_TRANSFER"), carry("NOT_OWED"), carry("SPILLOVER")]), 3);
  // P2: one owed when registered and passed later is a carry-over of that sitting; P5: a Summer course is not one
  assert.equal(historyCarryCount([carry("OWED"), carry("PASSED_LATER"), carry("CLEARED_LATER_BY_TRANSFER"), carry("SUMMER")]), 3);
  assert.equal(historyCarryCount([{ entryType: "CARRYOVER" }, { entryType: "CARRYOVER" }, { entryType: "CURRENT" }]), 2);
});

test("Q20: a carry-over dropped or taken off is never counted in the history, and its Status cell says so, its state's words kept on the line", () => {
  // the four shapes of the review: withdrawn and dropped, owed; withdrawn and passed later (the state does not read the entry's status); dropped, not required
  const off = [carry("OWED", { status: "WITHDRAWN" }), carry("OWED", { status: "DROPPED" }), carry("PASSED_LATER", { status: "WITHDRAWN", clearedSession: "2025/2026", clearedSemester: 2 }),
    carry("CLEARED_BY_PASS", { status: "DROPPED", clearedSession: "2024/2025", clearedSemester: 1 })];
  assert.equal(historyCarryCount(off), 0);
  for (const e of CARRY_STATES) assert.equal(historyCarryCount([carry(e, { status: "WITHDRAWN" }), carry(e, { status: "DROPPED" })]), 0, e);
  // an older API (no state): a dropped carry-over is not counted either
  assert.equal(historyCarryCount([{ entryType: "CARRYOVER", status: "DROPPED" }, { entryType: "CARRYOVER", status: "APPROVED" }]), 1);
  // the Status cell: grey, the way it came off — never "Carry-over · passed later" or "Not required"
  assert.deepEqual(historyStatus(off[0]), { word: "Taken off", kind: "grey", pill: true });
  assert.deepEqual(historyStatus(off[1]), { word: "Dropped", kind: "grey", pill: true });
  assert.deepEqual(historyStatus(off[2]), { word: "Taken off", kind: "grey", pill: true });
  assert.deepEqual(historyStatus(off[3]), { word: "Dropped", kind: "grey", pill: true });
  // … while the line under the title keeps the state's words
  assert.equal(carryWords(off[2])!.line, "Passed later — 2025/2026 Second Semester");
  assert.equal(carryWords(off[3])!.line, "Not required — passed 2024/2025 First Semester");
  // one standing reads by its state, as before; with no state sent "Carryover" in red; any other course by its status
  assert.deepEqual(historyStatus(carry("PASSED_LATER", { status: "APPROVED" })), { word: "Carry-over", kind: "warn", pill: true });
  assert.deepEqual(historyStatus(carry("CLEARED_BY_PASS", { status: "APPROVED" })), { word: "Not required", kind: "grey", pill: true });
  assert.deepEqual(historyStatus({ entryType: "CARRYOVER", status: "APPROVED" }), { word: "Carryover", kind: "bad", pill: true });
  assert.deepEqual(historyStatus({ entryType: "CURRENT", status: "APPROVED" }), { word: "Registered", kind: "grey", pill: false });
  assert.deepEqual(historyStatus({ entryType: "CURRENT", status: "DROPPED" }), { word: "Dropped", kind: "grey", pill: false });
});

test("an outstanding course's state: retaken with the result pending, or with no result on the portal, is still owed and said so", () => {
  assert.deepEqual(OWED_STATES, ["FAILED", "RETAKE_PENDING", "RETAKE_NO_RESULT", "RETAKE_EXEMPTED"]);
  assert.equal(retakeWords({ course_code: "CHM 101", state: "RETAKE_PENDING", sittingSession: "2025/2026", sittingSemester: 1 }), "Retaken 2025/2026 First Semester: result pending");
  assert.equal(retakeWords({ course_code: "CHM 101", state: "RETAKE_NO_RESULT", sitting_session: "2024/2025", sitting_semester: 2 }), "Retaken 2024/2025 Second Semester: no result on the portal");
  assert.equal(retakeWords({ course_code: "CHM 101", state: "FAILED" }), null);
  assert.equal(retakeWords({ course_code: "CHM 101" }), null);
  assert.equal(owedStateOf({ course_code: "X", state: "PASSED" }), null);
  assert.deepEqual(owedPill({ course_code: "X", state: "RETAKE_PENDING" }), { word: "Result pending", kind: "info" });
  assert.deepEqual(owedPill({ course_code: "X" }), { word: "Outstanding", kind: "warn" });
});

test("P27: a retake published EXEMPTED is not a pass: still owed, and said so, never 'result pending'", () => {
  const c = { course_code: "CHM 101", failed_in: "2024/2025 First Semester", state: "RETAKE_EXEMPTED", sittingSession: "2025/2026", sittingSemester: 1, sittingStage: "EXEMPTED" };
  assert.equal(owedStateOf(c), "RETAKE_EXEMPTED");
  assert.equal(retakeWords(c), "Retaken 2025/2026 First Semester: exempted, not a pass");
  assert.deepEqual(owedPill(c), { word: "Exempted, still owed", kind: "warn" });
  assert.deepEqual(outstandingLines([c]), ["CHM 101 (failed 2024/2025 First Semester) — retaken 2025/2026 First Semester: exempted, not a pass; still owed until a pass is published."]);
});

test("P6: the owed courses of an older /me/results take the states the carry-over history sends, never a guessed one", () => {
  const results = [{ course_code: "CHM 101", title: "Chem", units: 3, failed_in: "2024/2025 semester 1" }, { course_code: "MTH 101", title: "Maths", units: 3, failed_in: "2024/2025 semester 1" },
    { course_code: "PHY 101", title: "Phys", units: 2, failed_in: "2024/2025 semester 2", state: "FAILED" }];
  const history = [{ course_code: "CHM 101", state: "RETAKE_PENDING", sittingSession: "2025/2026", sittingSemester: 1, sittingStage: "ENTRY" },
    { course_code: "PHY 101", state: "RETAKE_NO_RESULT", sittingSession: "2025/2026", sittingSemester: 1 }, { course_code: "ZZZ 999", state: "FAILED" }];
  const out = withOwedStates(results, history);
  assert.deepEqual(out.map((c) => c.course_code), ["CHM 101", "MTH 101", "PHY 101"]);
  assert.equal(retakeWords(out[0]), "Retaken 2025/2026 First Semester: result pending");
  assert.equal(out[1].state, undefined);
  // the answer's own state stands
  assert.equal(out[2].state, "FAILED");
  assert.deepEqual(withOwedStates(results, null), results);
});

test("the dashboard says the failed courses on one line and each retaken one on its own", () => {
  assert.deepEqual(outstandingLines([
    { course_code: "CSC 101", failed_in: "2024/2025 First Semester" },
    { course_code: "MTH 102", failed_in: "2024/2025 Second Semester", attempts: 2, state: "FAILED" },
    { course_code: "CHM 101", failed_in: "2024/2025 First Semester", state: "RETAKE_PENDING", sittingSession: "2025/2026", sittingSemester: 1 },
  ]), [
    "CSC 101 (2024/2025 First Semester), MTH 102 (2024/2025 Second Semester, failed 2 times) — failed on a published result.",
    "CHM 101 (failed 2024/2025 First Semester) — retaken 2025/2026 First Semester: result pending; still owed until a pass is published.",
  ]);
  assert.deepEqual(outstandingLines([]), []);
});

test("the slip names as carry-overs only the courses the record owes; a fail since passed, or an elective's, is not announced", () => {
  const rows = [
    { course_code: "CSC 101", outcome: "GRADED", points: 0 }, { course_code: "GST 111", outcome: "GRADED", points: 0 },
    { course_code: "ELE 105", outcome: "GRADED", points: 0 }, { course_code: "MTH 101", outcome: "GRADED", points: 3 },
    { course_code: "PHY 101", outcome: "ABSENT", points: null },
  ];
  const s = slipCarryOvers(rows, [{ course_code: "CSC 101" }, { course_code: "PHY 101" }]);
  assert.deepEqual(s.owed.map((x) => x.course_code), ["CSC 101", "PHY 101"]);
  assert.deepEqual(s.notOwed.map((x) => x.course_code), ["GST 111", "ELE 105"]);
  assert.deepEqual(slipCarryOvers(rows, []).owed, []);
});

test("a sitting in words", () => {
  assert.equal(periodWords("2024/2025", 1), "2024/2025 First Semester");
  assert.equal(periodWords("2024/2025", 3), "2024/2025 Third Semester");
  assert.equal(periodWords("2024/2025", null), "2024/2025");
  assert.equal(periodWords(null, 1), null);
});

test("P19: the course form and its verification page type every carry-over alike, the state on the line under the code", () => {
  const form = (state: CarryState | null) => ({ entryType: "CARRYOVER", carryState: state, clearedSession: "2025/2026", clearedSemester: 1 });
  const verify = (state: CarryState | null) => ({ entry_type: "CARRYOVER", carryState: state });
  for (const s of [null, ...CARRY_STATES]) {
    // one word for the paper and for the record, whatever the date it was printed
    assert.equal(carryTypeWord(form(s)), carryTypeWord(verify(s)), String(s));
    assert.equal(carryTypeWord(form(s)), s === "SUMMER" ? "Summer" : "Carry-over", String(s));
  }
  assert.equal(carryTypeWord({ entryType: "CARRYOVER", kind: "GST", courseCode: "GST 111", carryState: "CLEARED_BY_PASS" }), "Carry-over · GST");
  assert.equal(carryTypeWord({ entryType: "CURRENT" }), null);
  // the line: red "carryover" for one owed or with no state, else the state's words in grey
  assert.deepEqual(carryFormLine(form("OWED")), { text: "carryover", red: true });
  assert.deepEqual(carryFormLine({ entryType: "CARRYOVER" }), { text: "carryover", red: true });
  assert.deepEqual(carryFormLine(form("CLEARED_BY_PASS")), { text: "not required: passed 2025/2026 first semester", red: false });
  assert.deepEqual(carryFormLine(form("PASSED_LATER")), { text: "passed later: 2025/2026 first semester", red: false });
  assert.deepEqual(carryFormLine(form("PASSED_HERE")), { text: "passed at this sitting", red: false });
  assert.deepEqual(carryFormLine(form("SUMMER")), { text: "summer course", red: false });
  assert.equal(carryFormLine({ entryType: "CURRENT" }), null);
  // the public page: the state alone, in an office's words; nothing for one owed
  assert.equal(carryVerifyLine(verify("CLEARED_BY_PASS")), "On the record now: not required — passed at another sitting");
  assert.equal(carryVerifyLine(verify("CLEARED_BY_TRANSFER")), "On the record now: not required — cleared by the student's transfer");
  assert.equal(carryVerifyLine(verify("PASSED_LATER")), "On the record now: passed at a later sitting");
  assert.equal(carryVerifyLine(verify("SUMMER")), "On the record now: summer course");
  assert.equal(carryVerifyLine({ entry_type: "CURRENT", carryState: "CLEARED_BY_PASS" }), null);
  assert.equal(carryVerifyLine(verify("OWED")), null);
  assert.equal(carryVerifyLine(verify(null)), null);
});

test("P10, P12: a kept carry-over says how it comes off only where one does, and names both doors when add and drop is closed", () => {
  assert.equal(keptCarryNote(true), "On your registration, not on this semester\u2019s list now. They count in your total until they come off.");
  assert.equal(keptCarryNote(false), "On your registration, not on this semester\u2019s list now. They count in your total.");
  assert.equal(staleDropHow(true), "Drop it while add and drop is open.");
  assert.match(staleDropHow(false), /^Drop it when add and drop opens, or ask ICT Support to take it off/);
  assert.match(staleDropHow(false), /Course Registration Correction/);
});

test("P8: an office's list marks a carry-over by its state — a stale one is never called a plain carry-over", () => {
  assert.deepEqual(COUNTED_CARRY, ["OWED", "PASSED_HERE", "DECLARED", "PASSED_LATER", "CLEARED_LATER_BY_TRANSFER"]);
  for (const s of COUNTED_CARRY) assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: s }), "carry-over", s);
  assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_PASS" }), "carry-over, not required");
  assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: "CLEARED_BY_TRANSFER" }), "carry-over, not required");
  assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: "NOT_OWED" }), "carry-over, not owed now");
  assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: "SPILLOVER" }), "spillover course");
  assert.equal(carryMark({ entry_type: "CARRYOVER", carry_state: "SUMMER" }), "Summer course");
  // an older answer: the entry type, as before
  assert.equal(carryMark({ entry_type: "CARRYOVER" }), "carry-over");
  assert.equal(carryMark({ entry_type: "CURRENT" }), null);
});

test("P8: the reports define a carry-over by the rule — a pass at any sitting clears it — never by the latest result", () => {
  assert.doesNotMatch(CARRY_OVER_DEFINITION, /latest/);
  assert.match(CARRY_OVER_DEFINITION, /no published pass of, at any sitting/);
  assert.match(CARRY_OVER_DEFINITION, /one the record holds as the same course/);
  assert.match(CARRY_OVER_DEFINITION, /elective the programme does not require is not one/);
});

test("P18: the carry-over report says when its figures were worked out (Lagos time), and that a newer reading is on its way", () => {
  assert.equal(figuresAsAt("2026-11-29T15:05:00Z"), "Figures as at 29 Nov 2026, 16:05.");
  assert.equal(figuresAsAt("2026-11-29T15:05:00Z", true), "Figures as at 29 Nov 2026, 16:05. A newer reading is being worked out: open the report again in a minute.");
  assert.equal(figuresAsAt(null), "Figures are as at today.");
  assert.equal(figuresAsAt("not a time"), "Figures are as at today.");
});

test("Q18: the report's address loses refresh=1 once the refresh is answered, so a reload never asks for another reading", () => {
  assert.equal(addressWithoutRefresh("/reports/carryovers/view", "?session=2025%2F2026&refresh=1"), "/reports/carryovers/view?session=2025%2F2026");
  assert.equal(addressWithoutRefresh("/reports/carryovers/view", "?refresh=1"), "/reports/carryovers/view");
  // no refresh asked: the address is left as it is
  assert.equal(addressWithoutRefresh("/reports/carryovers/view", "?session=2025%2F2026"), null);
  assert.equal(addressWithoutRefresh("/reports/carryovers/view", ""), null);
});
