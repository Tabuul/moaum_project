import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACT_WORD, APPROVAL_WORD, BASIS_WORD, EXCLUSION_WORD, FLAG_KIND, FLAG_WORD, LEVEL_BASIS_WORD, NO_GROUND, REQUEST_ACTION_WORD, REVIEW_REASON_WORD, SEMESTER_BASIS_WORD,
  SOURCE_WORD, STATE_KIND, STATE_WORD, TABS, TAB_WORD, VERDICT_KIND, VERDICT_WORD, VIA_WORD, batchRowWords, clearanceOutcomeWords, clearedWords, correctionWords, deskHref,
  deskTab, draftCount, groundBody, groundProblems, inForce, levelsWords, mayOf, owedWithoutLine, periodProblem, periodSessions, registrationNote, requestEffectWords,
  stateWords, stepDownChoices, studentNote, swapLevelWords, sweepWords, verdictWords,
  DOCUMENT_LEVELS, classifyBody, classifyProblems, classifyStart, lineActs, lineStateWords, refusalParts,
  bulkLevelWords, groundBodyFor, groundValueProblems, stepDownLevels,
  BULK_NOTE, bulkDoneWords, bulkTickWords, carryForwardOf, clearedCarryOver, clearedNow, clearedOnRegistration, clearedOnRegistrationWords, clearedPart, lateSwap,
  staleCarryDrops, type RegEntry,
  type Act, type ApprovalStatus, type ClearanceState, type Exclusion, type Flag, type LevelBasis, type LineBasis, type LineReview, type ReviewReason,
  type SemesterBasis, type SourceKind, type StudentClearanceRow, type Verdict, type Via,
} from "./transfer-clearance.ts";

// every member of each union, written out: a map that misses one fails here
const STATES: ClearanceState[] = ["UNCLASSIFIED", "NOT_ELIGIBLE", "NO_STEP_DOWN", "REVIEW", "CLEARED", "REVOKED"];
const REASONS: ReviewReason[] = ["MOVED_SINCE", "LEVEL_RESTORED"];
const EXCLUSIONS: Exclusion[] = ["POSTGRADUATE", "COLLEGE", "SAME_PROGRAMME", "GRADUATED"];
const VERDICTS: Verdict[] = ["CLEARED", "KEPT_NEW_PROGRAMME", "KEPT_GENERAL", "REVIEW"];
const LINE_REVIEWS: LineReview[] = ["OPTIONAL_IN_NEW_PROGRAMME", "EQUIVALENT_IN_NEW_PROGRAMME", "NEW_DEPARTMENT_COURSE", "NEITHER_PROGRAMME"];
const BASES: LineBasis[] = ["FORMER_PROGRAMME", "FORMER_DEPARTMENT", "OFFICER"];
const LEVEL_BASES: LevelBasis[] = ["TRANSFER_RECORD", "LEVEL_DECISION", "APPROVAL_DOCUMENT"];
const SEMESTER_BASES: SemesterBasis[] = ["TRANSFER_RECORD", "REGISTRATION", "DEFAULT", "OFFICER"];
const SOURCES: SourceKind[] = ["IDT", "SWAP", "RESTORE"];
const APPROVALS: ApprovalStatus[] = ["EFFECTED", "COMPLETED", "RESTORED"];
const FLAGS: Flag[] = ["GROUND_NOT_RECORDED", "STEP_DOWN_ON_RECORD", "LEVELS_TO_CONFIRM", "STEP_DOWN_NOT_RECORDED", "LEVEL_DECISION_TO_LINK", "LEVEL_RESTORED",
  "MOVED_SINCE", "COURSES_TO_REVIEW", "LINES_OUTSIDE_PERIOD", "SEMESTER_ASSUMED", "OPEN_REQUEST", "STILL_REGISTERED", "DUPLICATE_MOVE", "CARRIED_FORWARD"];
const ACTS: Act[] = ["DISCOVERED", "CLASSIFIED", "CLEARED", "TOPPED_UP", "STATE_CHANGED", "COURSE_CLEARED", "COURSE_RESTORED", "REVOKED", "CARRIED_FORWARD",
  "REQUESTED", "REQUEST_DECIDED", "REQUEST_WITHDRAWN", "DRAFT_PURGED", "SUMMER_FLAGGED"];
const VIAS: Via[] = ["TRANSFER_FORM", "BULK", "REVIEW", "REQUEST", "SWEEP", "MIGRATION", "TRIGGER"];

const exhaustive = (map: Record<string, unknown>, keys: string[], what: string) => {
  assert.deepEqual(Object.keys(map).sort(), [...keys].sort(), `${what}: the map's keys are the union's`);
  for (const k of keys) assert.ok(typeof map[k] === "string" && (map[k] as string).trim().length > 0, `${what}: ${k} has a word`);
};

test("every state, verdict, flag, act, basis and exclusion has a word (the maps are exhaustive over the unions)", () => {
  exhaustive(STATE_WORD, STATES, "STATE_WORD");
  exhaustive(STATE_KIND, STATES, "STATE_KIND");
  exhaustive(REVIEW_REASON_WORD, REASONS, "REVIEW_REASON_WORD");
  exhaustive(EXCLUSION_WORD, EXCLUSIONS, "EXCLUSION_WORD");
  exhaustive(VERDICT_WORD, [...VERDICTS.filter((v) => v !== "REVIEW"), ...LINE_REVIEWS.map((r) => `REVIEW_${r}`)], "VERDICT_WORD");
  exhaustive(VERDICT_KIND, VERDICTS, "VERDICT_KIND");
  exhaustive(BASIS_WORD, BASES, "BASIS_WORD");
  exhaustive(LEVEL_BASIS_WORD, LEVEL_BASES, "LEVEL_BASIS_WORD");
  exhaustive(SEMESTER_BASIS_WORD, SEMESTER_BASES, "SEMESTER_BASIS_WORD");
  exhaustive(SOURCE_WORD, SOURCES, "SOURCE_WORD");
  exhaustive(APPROVAL_WORD, APPROVALS, "APPROVAL_WORD");
  exhaustive(FLAG_WORD, FLAGS, "FLAG_WORD");
  exhaustive(FLAG_KIND, FLAGS, "FLAG_KIND");
  exhaustive(ACT_WORD, ACTS, "ACT_WORD");
  exhaustive(VIA_WORD, VIAS, "VIA_WORD");
  exhaustive(REQUEST_ACTION_WORD, ["CLEAR_COURSE", "RESTORE_COURSE", "REVOKE", "LOOK_AGAIN"], "REQUEST_ACTION_WORD");
  exhaustive(TAB_WORD, TABS, "TAB_WORD");
});

test("the design's words, as the CSV's status column writes them in SQL", () => {
  assert.equal(STATE_WORD.UNCLASSIFIED, "Ground not recorded");
  assert.equal(STATE_WORD.NOT_ELIGIBLE, "Not cleared by this rule");
  assert.equal(STATE_WORD.NO_STEP_DOWN, "No step-down on record");
  assert.equal(STATE_WORD.REVIEW, "For review");
  assert.equal(STATE_WORD.CLEARED, "Cleared");
  assert.equal(STATE_WORD.REVOKED, "Revoked");
  assert.equal(SOURCE_WORD.SWAP, "Programme swap (academic transfer)");
  assert.equal(ACT_WORD.DRAFT_PURGED, "Taken off a draft registration");
});

test("stateWords: cleared but not in force, not for underperformance, an exclusion, each review reason", () => {
  assert.equal(stateWords({ state: "CLEARED", in_force: false }), "Cleared (not in force: moved since)");
  assert.equal(stateWords({ state: "CLEARED", in_force: true }), "Cleared");
  assert.equal(stateWords({ state: "NOT_ELIGIBLE", ground: "OTHER", exclusion: null }), "Not for academic underperformance");
  assert.equal(stateWords({ state: "NOT_ELIGIBLE", exclusion: "COLLEGE" }), "Not cleared by this rule: Now on a College programme (its own carry-over rules)");
  assert.equal(stateWords({ state: "NOT_ELIGIBLE", exclusion: "GRADUATED", ground: "OTHER" }), "Not cleared by this rule: Graduated");
  assert.equal(stateWords({ state: "REVIEW", review_reason: "MOVED_SINCE" }), "For review: Moved again since");
  assert.equal(stateWords({ state: "REVIEW", review_reason: "LEVEL_RESTORED" }), "For review: The step-down was reversed by a later correction");
  assert.equal(stateWords({ state: "UNCLASSIFIED" }), "Ground not recorded");
});

test("verdictWords: each review reason (the same family naming its course), a line that does not stand, a line restored", () => {
  assert.equal(verdictWords({ verdict: "REVIEW", review_reason: "OPTIONAL_IN_NEW_PROGRAMME" }), VERDICT_WORD.REVIEW_OPTIONAL_IN_NEW_PROGRAMME);
  assert.equal(verdictWords({ verdict: "REVIEW", review_reason: "EQUIVALENT_IN_NEW_PROGRAMME", equivalent_code: "XB 601" }),
    "For review: the new programme takes a course of the same family (XB 601)");
  assert.equal(verdictWords({ verdict: "REVIEW", review_reason: "NEW_DEPARTMENT_COURSE" }), "For review: a course of the new department the new programme does not take");
  assert.equal(verdictWords({ verdict: "REVIEW", review_reason: "NEITHER_PROGRAMME" }), "For review: neither programme takes this course");
  assert.equal(verdictWords({ verdict: "CLEARED", standing: false }), "Outside the effective period (corrected)");
  assert.equal(verdictWords({ verdict: "CLEARED", standing: true, undone: true }), "Restored: owed again");
  assert.equal(verdictWords({ verdict: "KEPT_GENERAL" }), "Still owed: a General Studies course (GST/EPS)");
  assert.equal(verdictWords({ verdict: "CLEARED", standing: true }), "Cleared: a former-department carry-over");
});

test("groundProblems: no reference, a short note, a new level not below, a level before the transfer not above; nothing when not ticked", () => {
  assert.deepEqual(groundProblems({ ticked: false, reference: "", note: "" }), []);
  assert.deepEqual(groundProblems({ ticked: true, reference: " ", note: "Senate minute 14 of 2026" }), ["Give the Senate or committee reference."]);
  assert.deepEqual(groundProblems({ ticked: true, reference: "SEN/2026/14", note: "too short" }), ["Say why, in ten characters or more."]);
  assert.deepEqual(groundProblems({ ticked: true, reference: "SEN/2026/14", note: "Weak results, Senate 14", newLevel: 300, currentLevel: 300 }),
    ["The new level must be below the current level."]);
  assert.deepEqual(groundProblems({ ticked: true, reference: "SEN/2026/14", note: "Weak results, Senate 14", previousLevel: 200, newLevel: 200 }),
    ["The level before the transfer must be above the new level."]);
  assert.deepEqual(groundProblems({ ticked: true, reference: "SEN/2026/14", note: "Weak results, Senate 14", newLevel: 200, currentLevel: 300, previousLevel: 300 }), []);
  assert.equal(periodProblem("2025/2026", ""), "Say which semester of that session the transfer took effect in.");
  assert.equal(periodProblem("", "2"), null);
});

const sample: StudentClearanceRow = {
  id: "c1", ref: "TCL/2026/000014", source_ref: "PSW/2026/000203", state: "CLEARED", in_force: true,
  former_programme: "PA", former_programme_name: "B.Sc. Physics", former_dept_name: "Physics",
  new_programme: "PB", new_programme_name: "B.Sc. Biology", new_dept_name: "Biology",
  previous_level: 300, new_level: 200, level_basis: "TRANSFER_RECORD", effective_session: "2025/2026", effective_semester: 2,
  ground: "UNDERPERFORMANCE", ground_reference: "SEN/2026/14", applied_at: "2026-11-24T10:00:00Z",
  courses: [
    { course_code: "XA 101", shown_code: "XA 101", title: "Mechanics", units: 3, first_session: "2024/2025", first_semester: 1, last_session: "2024/2025", last_semester: 1, verdict: "CLEARED", basis: "FORMER_PROGRAMME", standing: true, undone: false },
    { course_code: "XA 105", shown_code: "XA 105", title: "Optics", units: 2, first_session: "2024/2025", first_semester: 2, last_session: "2024/2025", last_semester: 2, verdict: "CLEARED", basis: "FORMER_DEPARTMENT", standing: true, undone: false },
  ],
};

test("studentNote gives the student's note in the design's words exactly", () => {
  assert.deepEqual(studentNote(sample), {
    title: "Former-department carry-overs cleared by your transfer",
    body: "Your transfer from B.Sc. Physics to B.Sc. Biology, approved for academic underperformance under SEN/2026/14 with your level set from 300 to 200 Level, "
      + "cleared 2 carry-over course(s) of your former department from 2025/2026 (Second semester). You do not register them again. Your results, grades and "
      + "CGPA are unchanged, and every attempt stays on your transcript.",
  });
});

test("the registration note counts the courses of every clearance in force, and is not shown without one", () => {
  assert.deepEqual(registrationNote({ clearances: [sample] }), {
    title: "Former-department carry-overs cleared",
    body: "2 carry-over course(s) of your former department were cleared by your transfer (TCL/2026/000014): they are not added to your registration and you are "
      + "not asked to register them. Carry-overs of your new programme stay with you.",
  });
  assert.equal(registrationNote({ clearances: [{ ...sample, in_force: false }] }), null);
  assert.equal(registrationNote(null), null);
  // a restored course and one outside the period are not counted
  const one = { ...sample, courses: [sample.courses[0], { ...sample.courses[1], undone: true }] };
  assert.equal(inForce({ clearances: [one] }).length, 1);
  assert.match(registrationNote({ clearances: [one] })!.body, /^1 carry-over course\(s\)/);
});

test("the desk: levels with their basis, the cleared figure, the address, the tab, the offices, the sessions an officer may name", () => {
  assert.deepEqual(levelsWords({ previous_level: 300, new_level: 200, from_level: 300, to_level: 200, level_basis: "LEVEL_DECISION", recorded_late: false }),
    { levels: "300 → 200", basis: "A level decision" });
  assert.equal(levelsWords({ previous_level: null, new_level: null, from_level: 300, to_level: 300, level_basis: null, recorded_late: false }).levels, "300 → 300");
  assert.match(levelsWords({ previous_level: null, new_level: null, from_level: 200, to_level: 200, level_basis: null, recorded_late: true }).basis, /when it was recorded/);
  assert.equal(clearedWords({ cleared: 3, restored: 0 }), "3");
  assert.equal(clearedWords({ cleared: 3, restored: 1 }), "3 (1 restored)");
  assert.equal(deskHref({ tab: "REVIEW", q: "" }), "/transfer-clearance");
  assert.equal(deskHref({ tab: "CLEARED", q: "ada", session: "2025/2026" }, 2), "/transfer-clearance?tab=CLEARED&q=ada&session=2025%2F2026&page=2");
  assert.equal(deskTab("REVOKED"), "REVOKED");
  assert.equal(deskTab("NOPE"), "REVIEW");
  assert.deepEqual(mayOf("ict"), { classify: false, correct: false, request: true, recheck: true });
  assert.deepEqual(mayOf("registrar"), { classify: true, correct: true, request: false, recheck: true });
  assert.deepEqual(mayOf("super"), { classify: true, correct: true, request: true, recheck: true });
  assert.deepEqual(mayOf("hod"), { classify: false, correct: false, request: false, recheck: false });
  assert.deepEqual(periodSessions([{ name: "2026/2027", state: "PLANNED" }, { name: "2025/2026", state: "CURRENT" }, { name: "2024/2025", state: "CLOSED" },
    { name: "2023/2024", state: "CANCELLED" }], "2025/2026"), ["2025/2026", "2024/2025"]);
});

test("the detail: the step-down sources offered, the owed courses with no line, the draft count, the confirmations", () => {
  assert.deepEqual(stepDownChoices({ source_kind: "SWAP", recorded_late: false, from_level: 300, to_level: 200 }), { record: true, decision: true, document: false });
  assert.deepEqual(stepDownChoices({ source_kind: "SWAP", recorded_late: true, from_level: 300, to_level: 200 }), { record: false, decision: true, document: true });
  assert.deepEqual(stepDownChoices({ source_kind: "RESTORE", recorded_late: true, from_level: 300, to_level: 200 }), { record: false, decision: true, document: true });
  assert.deepEqual(stepDownChoices({ source_kind: "IDT", recorded_late: false, from_level: 300, to_level: 300 }), { record: false, decision: true, document: false });
  assert.deepEqual(owedWithoutLine({ owed_now: [{ course_code: "XA 101", title: "", units: 3, failed_in: "", may_clear: true }, { course_code: "XA 102", title: "", units: 3, failed_in: "", may_clear: true },
    { course_code: "XB 101", title: "", units: 3, failed_in: "", may_clear: false }], lines: [{ course_code: "XA 101" } as never] }).map((o) => o.course_code), ["XA 102"]);
  assert.equal(draftCount([{}, {}]), 2);
  assert.equal(draftCount(3), 3);
  assert.equal(draftCount(null), 0);
  assert.equal(correctionWords("CLEAR", "ABC201"), "The student will no longer be asked to register ABC201.");
  assert.equal(correctionWords("CLEAR", "ABC 201", { found_verdict: "KEPT_NEW_PROGRAMME" }),
    "The student will no longer be asked to register ABC 201; a failure after the transfer stays owed: the new programme takes this course.");
  assert.equal(correctionWords("RESTORE", "ABC 201"), "ABC 201 will be owed by the student again, placed on their next registration.");
  assert.equal(requestEffectWords({ action: "RESTORE_COURSE", course_code: "ABC 201" }, true), "Approve: ABC 201 will be owed by the student again.");
  assert.match(requestEffectWords({ action: "REVOKE", course_code: null }, true), /revoked/);
  assert.match(requestEffectWords({ action: "CLEAR_COURSE", course_code: "ABC 201" }, false), /^Decline: nothing changes/);
});

test("the ground on a transfer form: the body sent, the line after the act, the swap's level line", () => {
  assert.equal(groundBody(NO_GROUND), null);
  assert.deepEqual(groundBody({ ...NO_GROUND, ticked: true, reference: " SEN/2026/14 ", note: " Weak results at 300 Level ", newLevel: "200" }),
    { ground: "UNDERPERFORMANCE", reference: "SEN/2026/14", note: "Weak results at 300 Level", newLevel: 200, previousLevel: null, effectiveSemester: null, effectiveSession: null });
  // the approval document's previous level with the level the transfer places the student at; a session only with its semester
  assert.deepEqual(groundBody({ ...NO_GROUND, ticked: true, reference: "R", note: "n", previousLevel: "300", session: "2024/2025", semester: "2" }, { newLevel: 200 }),
    { ground: "UNDERPERFORMANCE", reference: "R", note: "n", newLevel: 200, previousLevel: 300, effectiveSemester: 2, effectiveSession: "2024/2025" });
  assert.equal(groundBody({ ...NO_GROUND, ticked: true, session: "2024/2025" })!.effectiveSession, null);
  assert.deepEqual(clearanceOutcomeWords({ state: "CLEARED", cleared: 2, ref: "TCL/2026/000014" }), { kind: "ok", words: "Former-department carry-overs: Cleared; 2 cleared (TCL/2026/000014)" });
  assert.deepEqual(clearanceOutcomeWords({ state: "NO_STEP_DOWN", cleared: 0, ref: "TCL/2026/000015" }),
    { kind: "info", words: "Former-department carry-overs: No step-down on record; nothing cleared (TCL/2026/000015)" });
  // a clearance in any state but cleared clears nothing, whatever lines it holds from before (C15: the bulk record answered "1 cleared")
  assert.equal(clearanceOutcomeWords({ state: "NO_STEP_DOWN", cleared: 1 })!.words, "Former-department carry-overs: No step-down on record; nothing cleared");
  assert.deepEqual(clearanceOutcomeWords({ refused: { code: "TCL_LEVEL_BASIS", words: "the step-down is the transfer record's" } }),
    { kind: "bad", words: "The transfer is made. The ground was not recorded: the step-down is the transfer record's. Record it on Transfer carry-over clearance." });
  assert.equal(clearanceOutcomeWords(null), null);
  assert.deepEqual(batchRowWords({ row: 2, studentId: "s", clearanceId: null, ref: null, state: null, cleared: null, code: "TCL_REFERENCE", words: "give the Senate or committee reference" }),
    { kind: "bad", words: "give the Senate or committee reference" });
  assert.equal(batchRowWords({ row: 1, studentId: "s", clearanceId: "c", ref: "TCL/2026/000016", state: "CLEARED", cleared: 3, code: null, words: null }).words, "Cleared; 3 cleared (TCL/2026/000016)");
  assert.equal(swapLevelWords(300, 200), "Level: 300 → 200 (a step-down)");
  assert.equal(swapLevelWords(300, 300), "Level unchanged: nothing is cleared unless the level is stepped down");
  assert.match(swapLevelWords(200, 300), /not a step-down/);
});

test("the re-check in a line: what a dry run would do, and what was done", () => {
  const dry = { dryRun: true, discovered: 1, checked: 4, levelRestored: 0, studentsChanged: 0, linesAdded: { cleared: 2, kept: 1, review: 0 }, draftEntriesRemoved: 0, summerFlagged: 0, busy: 0, failed: [] };
  assert.equal(sweepWords(dry), "1 transfer to list · 3 courses to add (2 cleared, 1 still owed, 0 for review)");
  assert.equal(sweepWords({ ...dry, dryRun: false, draftEntriesRemoved: 1, busy: 2 }),
    "1 transfer listed · 3 courses added (2 cleared, 1 still owed, 0 for review) · 1 draft entry taken off · 2 busy (left for the next run)");
});

test("the classify form: how it starts from the facts, the body it sends, what stops it, a refusal's code and words", () => {
  const facts = { ground: null, ground_reference: null, ground_note: null, level_basis: null, level_explicit: false, level_decision_id: null, previous_level: null,
    new_level: null, to_level: 200, from_level: 300, effective_session: "2024/2025", effective_semester: 1, source_kind: "SWAP" as const, recorded_late: false };
  // a swap in its own time whose record shows the drop starts on the record; a restore states the approval's levels
  const start = classifyStart(facts);
  assert.equal(start.source, "record");
  assert.equal(start.period, false);
  assert.equal(classifyStart({ ...facts, source_kind: "RESTORE", recorded_late: true }).source, "");
  assert.equal(classifyStart({ ...facts, source_kind: "RESTORE", level_basis: "APPROVAL_DOCUMENT", level_explicit: true, previous_level: 400, new_level: 200 }).previous, "400");
  assert.equal(classifyStart({ ...facts, level_basis: "LEVEL_DECISION", level_explicit: true, level_decision_id: "d1" }).source, "decision");
  // the record's own drop sends no basis (the server reads the record); the period only when stated, the session only with its semester
  const f = { ...start, ground: "UNDERPERFORMANCE" as const, reference: " SEN/2026/14 ", note: " Weak results at 300 Level " };
  assert.deepEqual(classifyBody(f), { ground: "UNDERPERFORMANCE", reference: "SEN/2026/14", note: "Weak results at 300 Level", levelBasis: null, levelDecisionId: null,
    previousLevel: null, newLevel: null, effectiveSemester: null, effectiveSession: null });
  assert.deepEqual(classifyBody({ ...f, source: "document", previous: "400", next: "200", period: true, session: "2023/2024", semester: "2" }),
    { ground: "UNDERPERFORMANCE", reference: "SEN/2026/14", note: "Weak results at 300 Level", levelBasis: "APPROVAL_DOCUMENT", levelDecisionId: null,
      previousLevel: 400, newLevel: 200, effectiveSemester: 2, effectiveSession: "2023/2024" });
  assert.equal(classifyBody({ ...f, source: "decision", decisionId: "d1" }).levelDecisionId, "d1");
  // another ground sends no step-down, whatever the form held
  assert.equal(classifyBody({ ...f, ground: "OTHER", source: "decision", decisionId: "d1" }).levelBasis, null);
  assert.equal(classifyBody({ ...f, period: true, semester: "" }).effectiveSession, null);
  assert.deepEqual(classifyProblems(f), []);
  assert.deepEqual(classifyProblems({ ...f, ground: "" }), ["Say whether the transfer was for academic underperformance."]);
  assert.deepEqual(classifyProblems({ ...f, reference: "", note: "short" }), ["Give the Senate or committee reference.", "Say why, in ten characters or more."]);
  assert.deepEqual(classifyProblems({ ...f, ground: "OTHER", reference: "" }), []);
  assert.deepEqual(classifyProblems({ ...f, source: "decision", decisionId: "" }), ["Choose the level decision."]);
  assert.deepEqual(classifyProblems({ ...f, source: "document", previous: "200", next: "200" }), ["The level before the transfer must be above the new level."]);
  assert.deepEqual(classifyProblems({ ...f, source: "document", previous: "", next: "200" }), ["State both levels in the approval document."]);
  assert.deepEqual(classifyProblems({ ...f, period: true, semester: "" }), ["Say which semester of that session the transfer took effect in."]);
  assert.deepEqual(refusalParts("TCL_LEVEL_BASIS: the new level must equal the level the transfer placed the student at"),
    { code: "TCL_LEVEL_BASIS", words: "the new level must equal the level the transfer placed the student at" });
  assert.deepEqual(refusalParts("something went wrong"), { code: "", words: "something went wrong" });
  assert.equal(refusalParts(null), null);
  assert.deepEqual(DOCUMENT_LEVELS, [100, 200, 300, 400, 500, 600]);
});

test("a line: its standing in words, and what each office may do on it", () => {
  const line = { standing: true, undone_at: null, undone_reason: null, required_now: false, verdict: "CLEARED" as const };
  assert.equal(lineStateWords(line, false), null);
  assert.equal(lineStateWords({ ...line, undone_at: "2026-11-20T10:00:00Z", undone_reason: "taken again by choice" }, false), "Restored — owed again: taken again by choice");
  assert.equal(lineStateWords({ ...line, standing: false }, false), "Outside the effective period (corrected)");
  assert.equal(lineStateWords({ ...line, required_now: true }, false), null);
  assert.equal(lineStateWords({ ...line, required_now: true }, true), "Required by the current programme");
  const decide = { live: true, graduated: false, may: { correct: true, request: false } };
  const ict = { live: true, graduated: false, may: { correct: false, request: true } };
  assert.deepEqual(lineActs(line, decide), { clear: false, restore: true, ask: null });
  assert.deepEqual(lineActs({ ...line, verdict: "REVIEW" }, decide), { clear: true, restore: false, ask: null });
  assert.deepEqual(lineActs({ ...line, verdict: "KEPT_NEW_PROGRAMME" }, decide), { clear: true, restore: false, ask: null });
  assert.deepEqual(lineActs({ ...line, undone_at: "2026-11-20" }, decide), { clear: true, restore: false, ask: null });
  assert.deepEqual(lineActs(line, ict), { clear: false, restore: false, ask: "RESTORE_COURSE" });
  assert.deepEqual(lineActs({ ...line, verdict: "REVIEW" }, ict), { clear: false, restore: false, ask: "CLEAR_COURSE" });
  // nothing on a General Studies course, a line outside the period, a clearance not in force, a graduated student
  const none = { clear: false, restore: false, ask: null };
  assert.deepEqual(lineActs({ ...line, verdict: "KEPT_GENERAL" }, decide), none);
  assert.deepEqual(lineActs({ ...line, standing: false }, decide), none);
  assert.deepEqual(lineActs(line, { ...decide, live: false }), none);
  assert.deepEqual(lineActs(line, { ...ict, graduated: true }), none);
});

test("the ground by the form's mode: the body each sends, what stops each, the IDT's levels, a bulk swap's level line", () => {
  const v = { ...NO_GROUND, ticked: true, reference: "SEN/2026/14", note: "Weak results at 300 Level", newLevel: "200", previousLevel: "400" };
  // an IDT states the step-down only; a restore the approval's level before, with the placed level as the new one; a swap in time neither
  assert.deepEqual(groundBodyFor(v, { mode: "IDT" }), { ground: "UNDERPERFORMANCE", reference: "SEN/2026/14", note: "Weak results at 300 Level", newLevel: 200,
    previousLevel: null, effectiveSemester: null, effectiveSession: null });
  const restore = groundBodyFor(v, { mode: "RESTORE", placedLevel: 200 })!;
  assert.equal(restore.previousLevel, 400);
  assert.equal(restore.newLevel, 200);
  const onTime = groundBodyFor(v, { mode: "SWAP", placedLevel: 200 })!;
  assert.equal(onTime.previousLevel, null);
  assert.equal(onTime.newLevel, null);
  assert.equal(groundBodyFor(v, { mode: "SWAP", late: true, placedLevel: 200 })!.previousLevel, 400);
  assert.equal(groundBodyFor({ ...v, ticked: false }, { mode: "IDT" }), null);
  // what stops a form: none unticked; an IDT's level not below the student's, or not the committee's; the approval's level not above the placed one
  assert.deepEqual(groundValueProblems({ ...v, ticked: false, reference: "" }, { mode: "IDT" }), []);
  assert.deepEqual(groundValueProblems(v, { mode: "IDT", currentLevel: 300 }), []);
  assert.deepEqual(groundValueProblems({ ...v, newLevel: "300" }, { mode: "IDT", currentLevel: 300 }), ["The new level must be below the current level."]);
  assert.deepEqual(groundValueProblems(v, { mode: "IDT", currentLevel: 300, recommendedLevel: 100 }), ["The committee recommended 100 Level: the step-down is that level."]);
  assert.deepEqual(groundValueProblems({ ...v, previousLevel: "200" }, { mode: "RESTORE", placedLevel: 200 }), ["The level before the transfer must be above the new level."]);
  assert.deepEqual(groundValueProblems({ ...v, previousLevel: "200" }, { mode: "SWAP", placedLevel: 200 }), []);
  assert.deepEqual(groundValueProblems({ ...v, session: "2024/2025" }, { mode: "SWAP" }), ["Say which semester of that session the transfer took effect in."]);
  assert.deepEqual(stepDownLevels([400, 100, 300, 200], 300, 300), [100, 200]);
  assert.deepEqual(stepDownLevels([100, 200, 300], 300, 200), [100]);
  assert.deepEqual(stepDownLevels(null, 300), []);
  assert.equal(bulkLevelWords([300, 300], 200), "Level 200: a step-down for every student");
  assert.equal(bulkLevelWords([300, 200, null], 200), "Level 200: a step-down for 1 of 3; nothing is cleared for the others");
  assert.match(bulkLevelWords([200, 100], 200), /^No student's level is stepped down/);
  assert.equal(bulkLevelWords([300], null), "Level: choose the new level");
});

test("the courses a transfer clears now, and the carry-over the student may drop (C9): cleared, in force, not owed again, not declared", () => {
  const other: StudentClearanceRow = { ...sample, id: "c0", ref: "TCL/2025/000002", courses: [{ ...sample.courses[0], course_code: "XA 205", shown_code: "XA 205" },
    { ...sample.courses[1], course_code: "XA 101", shown_code: "XA 101" }] };
  const cleared = clearedNow({ clearances: [sample, other] });
  // the first clearance by reference names a course two clear
  assert.deepEqual([...cleared.entries()].sort(), [["XA 101", "TCL/2025/000002"], ["XA 105", "TCL/2026/000014"], ["XA 205", "TCL/2025/000002"]]);
  // nothing from a clearance not in force, a line restored or one outside the period
  assert.equal(clearedNow({ clearances: [{ ...sample, in_force: false }] }).size, 0);
  assert.deepEqual([...clearedNow({ clearances: [{ ...sample, courses: [{ ...sample.courses[0], undone: true }, { ...sample.courses[1], standing: false }] }] }).keys()], []);
  assert.equal(clearedNow(null).size, 0);
  const owed = new Set(["XA 105"]);
  // the engine's carry-over of a cleared course: droppable; one owed again by a later failure, a declared one, another course, not
  assert.equal(clearedCarryOver({ courseCode: "XA 101", entryType: "CARRYOVER", addedAs: null }, cleared, owed), true);
  assert.equal(clearedCarryOver({ courseCode: "XA 105", entryType: "CARRYOVER", addedAs: null }, cleared, owed), false);
  assert.equal(clearedCarryOver({ courseCode: "XA 101", entryType: "CARRYOVER", addedAs: "CARRY_OVER_DECLARED" }, cleared, owed), false);
  assert.equal(clearedCarryOver({ courseCode: "XA 101", entryType: "CURRENT" }, cleared, owed), false);
  assert.equal(clearedCarryOver({ courseCode: "XB 101", entryType: "CARRYOVER" }, cleared, owed), false);
  // the line the registration note adds for those still on a registration
  assert.equal(clearedOnRegistrationWords([], "now"), null);
  assert.equal(clearedOnRegistrationWords(["XA 101"], "now"), "XA 101 is on this registration from before: not owed. Drop it on this page while add and drop is open.");
  assert.equal(clearedOnRegistrationWords(["XA 101", "XA 205"], "later"),
    "XA 101, XA 205 are on this registration from before: not owed. Drop them when add and drop opens, or ask ICT Support to take them off.");
  // V791 round 1 (P12): a locked registration is the semester's record — no drop door changes it (only the Director of ICT's Course
  // Registration Correction can take a course off it, with a reason), so no door is promised to the student
  assert.equal(clearedOnRegistrationWords(["XA 101"], "locked"), "XA 101 is on this registration from before: not owed. The registration is locked: it stays on it as the semester's record, and you are not asked to take it again.");
  assert.doesNotMatch(clearedOnRegistrationWords(["XA 101", "XA 205"], "locked")!, /ICT Support/);
});

test("V791 round 2 (Q2): the note follows the server's state — a carry-over the transfer cleared later is kept as the record, never 'Drop it'", () => {
  const cleared = new Map([["XA 101", "TCL/2026/000014"], ["XA 105", "TCL/2026/000014"], ["XA 205", "TCL/2026/000014"]]);
  const owed = new Set(["XA 205"]);
  const e = (courseCode: string, carryState: string | null, extra: Partial<RegEntry> = {}): RegEntry => ({ courseCode, entryType: "CARRYOVER", addedAs: null, status: "APPROVED", carryState, ...extra });
  // the Head approved the registration: until add and drop closes it reads CLEARED_BY_TRANSFER (the student drops it); after, CLEARED_LATER_BY_TRANSFER
  assert.deepEqual(clearedOnRegistration([e("XA 101", "CLEARED_BY_TRANSFER")], cleared, owed), { off: ["XA 101"], kept: [] });
  assert.deepEqual(clearedOnRegistration([e("XA 101", "CLEARED_LATER_BY_TRANSFER")], cleared, owed), { off: [], kept: ["XA 101"] });
  // a state the server sends decides, whatever V789's client-side reading says; with none sent, V789's reading stands
  assert.deepEqual(clearedOnRegistration([e("XA 105", "OWED"), e("XA 101", "CLEARED_BY_PASS"), e("XA 205", "CLEARED_BY_TRANSFER")], cleared, owed), { off: ["XA 205"], kept: [] });
  assert.deepEqual(clearedOnRegistration([e("XA 101", null), e("XA 205", null), e("XB 101", null)], cleared, owed), { off: ["XA 101"], kept: [] });
  // never one dropped, taken off or declared
  assert.deepEqual(clearedOnRegistration([e("XA 101", "CLEARED_BY_TRANSFER", { status: "DROPPED" }), e("XA 105", "CLEARED_LATER_BY_TRANSFER", { status: "WITHDRAWN" }),
    e("XA 101", null, { addedAs: "CARRY_OVER_DECLARED" })], cleared, owed), { off: [], kept: [] });
  assert.deepEqual(clearedOnRegistration(null, cleared, owed), { off: [], kept: [] });
  // the words: the kept ones stay as the semester's record, in every window — never told to drop them, no door promised
  for (const how of ["now", "later", "locked"] as const) {
    const w = clearedOnRegistrationWords([], how, ["XA 101"])!;
    assert.equal(w, "XA 101 was owed when this registration was made and cleared later by your transfer: it stays on it as the semester's record, and you are not asked to take it again.");
    assert.doesNotMatch(w, /Drop|ICT Support/);
  }
  assert.equal(clearedOnRegistrationWords(["XA 105"], "now", ["XA 101", "XA 205"]),
    "XA 105 is on this registration from before: not owed. Drop it on this page while add and drop is open. XA 101, XA 205 were owed when this registration was made and cleared later by your transfer: they stay on it as the semester's record, and you are not asked to take them again.");
  assert.equal(clearedOnRegistrationWords([], "now", []), null);
  // whenever add and drop is open, every course the note tells the student to drop is on the panel's drop list (a carry-over drawn with Drop)
  const states = [null, "OWED", "PASSED_HERE", "PASSED_LATER", "CLEARED_BY_PASS", "CLEARED_BY_TRANSFER", "CLEARED_LATER_BY_TRANSFER", "DECLARED", "SPILLOVER", "SUMMER", "NOT_OWED"];
  const entries: RegEntry[] = [];
  for (const code of ["XA 101", "XA 205", "XB 101"]) for (const st of states) for (const addedAs of [null, "CARRY_OVER_DECLARED"]) entries.push(e(code, st, { addedAs }));
  for (const x of entries) {
    const { off } = clearedOnRegistration([x], cleared, owed);
    const droppable = x.addedAs === "CARRY_OVER_DECLARED" || staleCarryDrops(x, cleared, owed);
    if (off.length) assert.ok(droppable, `${x.courseCode} ${x.carryState} ${x.addedAs}: told to drop it, but no Drop is drawn`);
  }
});

test("the bulk record of the ground (C15, C33): a stated step-down kept, nothing cleared unless cleared, the ticks of one page", () => {
  assert.match(BULK_NOTE, /A step-down already stated on a transfer’s page is kept\./);
  assert.equal(clearedPart("CLEARED", 2), "2 cleared");
  assert.equal(clearedPart("CLEARED", null), "0 cleared");
  for (const s of ["UNCLASSIFIED", "NOT_ELIGIBLE", "NO_STEP_DOWN", "REVIEW", "REVOKED"] as ClearanceState[]) assert.equal(clearedPart(s, 3), "nothing cleared");
  assert.equal(bulkDoneWords({ id: "c", ref: "TCL/2026/000001", state: "NO_STEP_DOWN", cleared: 1 }), "No step-down on record; nothing cleared");
  assert.equal(bulkDoneWords({ id: "c", ref: "TCL/2026/000001", state: "CLEARED", cleared: 1 }), "Cleared; 1 cleared");
  assert.equal(batchRowWords({ row: 1, studentId: "s", clearanceId: "c", ref: null, state: "REVIEW", cleared: 2, code: null, words: null }).words, "For review; nothing cleared");
  assert.match(bulkTickWords(50), /^Ticks hold on this page only \(a page shows 50 transfers;/);
  assert.doesNotMatch(bulkTickWords(50), /200/);
});

test("the carry-forward (C19): the programme the student is on now, and never offered while it is the former programme", () => {
  const base = { state: "CLEARED" as ClearanceState, in_force: false, from_programme: "PA" };
  assert.deepEqual(carryForwardOf({ ...base, programme_code: "PC", programme_name: "B.Sc. Chemistry" }), { offered: true, programme: "B.Sc. Chemistry" });
  // the keys V3 sent before (student_programme, student_programme_name) stand in
  assert.deepEqual(carryForwardOf({ ...base, student_programme: "PC", student_programme_name: "B.Sc. Chemistry" }), { offered: true, programme: "B.Sc. Chemistry" });
  assert.equal(carryForwardOf({ ...base, programme_code: "PA", programme_name: "B.Sc. Physics" }).offered, false);
  assert.equal(carryForwardOf({ ...base, in_force: true, programme_code: "PB" }).offered, false);
  assert.equal(carryForwardOf({ ...base, state: "REVOKED", programme_code: "PC" }).offered, false);
  assert.deepEqual(carryForwardOf(base), { offered: true, programme: "the student's current programme" });
});

test("a swap recorded late (C20): the single swap and the bulk swap read it alike, as the database does", () => {
  assert.equal(lateSwap("2025/2026", "2026/2027"), true);
  assert.equal(lateSwap("2026/2027", "2026/2027"), false);
  assert.equal(lateSwap("", "2026/2027"), false);
  assert.equal(lateSwap(" 2025/2026 ", "2026/2027"), true);
  assert.equal(lateSwap("2025/2026", null), false);
  // a late bulk swap sends the approval's level before the transfer, with the batch's new level, as the single swap does
  const v = { ...NO_GROUND, ticked: true, reference: "SEN/2026/14", note: "Weak results at 300 Level", previousLevel: "300" };
  assert.deepEqual([groundBodyFor(v, { mode: "SWAP", late: lateSwap("2025/2026", "2026/2027"), placedLevel: 200 })!.previousLevel,
    groundBodyFor(v, { mode: "SWAP", late: lateSwap("2025/2026", "2026/2027"), placedLevel: 200 })!.newLevel], [300, 200]);
  assert.deepEqual(groundValueProblems({ ...v, previousLevel: "200" }, { mode: "SWAP", late: true, placedLevel: 200 }), ["The level before the transfer must be above the new level."]);
});
