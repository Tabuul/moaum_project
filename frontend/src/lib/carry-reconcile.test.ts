import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACTIONS, ACTION_KIND, ACTION_WORD, BATCH_KIND, BATCH_WORD, DECIDERS, DESK_NOTE, IDENTITY_REMEDY, identityClass, identityDept, MODES, MODE_WORD, OUTCOME_KIND, OUTCOME_WORD, READERS, REVIEW_KINDS,
  REVIEW_REMEDY, REVIEW_WORD, actionCounts, actionWord, applyBlock, applyWords, appliedWords, batchCountsWords, deskAll, deskHref, deskMode, dropsOf, failedWords, mayOf,
  narrowed, outcomeWord, preparedWords, previewQuery, previewTimeoutWords, previousStatus, resultWords, reviewCounts, reviewRemedy, reviewWord, rowStudent, scopeWords,
  type Action, type BatchState, type DeskFilters, type Mode, type Outcome, type ReconcileRow,
} from "./carry-reconcile.ts";

// every member of each union, written out: a map that misses one fails here
const ALL_MODES: Mode[] = ["ENTRIES", "REVIEW"];
const ALL_ACTIONS: Action[] = ["DROP_NOT_OWED", "KEEP_CLEARED", "REVIEW"];
const ALL_STATES: BatchState[] = ["PREPARED", "APPLIED", "CANCELLED"];
const ALL_OUTCOMES: Outcome[] = ["APPLIED", "SKIPPED_CHANGED"];

test("every mode, action, review kind, batch state and outcome has its words", () => {
  assert.deepEqual(MODES, ALL_MODES);
  assert.deepEqual(ACTIONS, ALL_ACTIONS);
  for (const m of ALL_MODES) assert.ok(MODE_WORD[m]);
  for (const a of ALL_ACTIONS) { assert.ok(ACTION_WORD[a]); assert.ok(ACTION_KIND[a]); }
  for (const k of REVIEW_KINDS) { assert.ok(REVIEW_WORD[k]); assert.ok(REVIEW_REMEDY[k]); }
  assert.equal(REVIEW_KINDS.length, 8);
  for (const s of ALL_STATES) { assert.ok(BATCH_WORD[s]); assert.ok(BATCH_KIND[s]); }
  for (const o of ALL_OUTCOMES) { assert.ok(OUTCOME_WORD[o]); assert.ok(OUTCOME_KIND[o]); }
  // a code the screen does not know reads in its own words, never as another
  assert.equal(actionWord("RELABEL_CLEARED"), "Relabel cleared");
  assert.equal(reviewWord("SOMETHING_NEW"), "Something new");
  assert.equal(reviewWord(null), null);
  assert.equal(outcomeWord(null), "Not decided");
});

test("the Academic Office and the Registry prepare, apply and cancel; the Director of ICT reads", () => {
  assert.deepEqual(DECIDERS, ["academic", "registrar", "dregistrar", "super"]);
  assert.deepEqual(READERS, ["academic", "registrar", "dregistrar", "super", "ict"]);
  assert.deepEqual(mayOf("academic"), { prepare: true, apply: true, cancel: true });
  assert.deepEqual(mayOf("ict"), { prepare: false, apply: false, cancel: false });
  assert.deepEqual(mayOf(null), { prepare: false, apply: false, cancel: false });
});

test("a batch is applied by another officer than its preparer, only while it is prepared", () => {
  const may = mayOf("registrar");
  assert.equal(applyBlock({ state: "PREPARED", prepared_by: "a" }, may, "b"), null);
  assert.equal(applyBlock({ state: "PREPARED", prepared_by: "a" }, may, "a"), "You prepared this batch: another officer applies it.");
  assert.match(applyBlock({ state: "APPLIED", prepared_by: "a" }, may, "b")!, /applied/);
  assert.match(applyBlock({ state: "CANCELLED", prepared_by: "a" }, may, "b")!, /cancelled/);
  assert.match(applyBlock({ state: "PREPARED", prepared_by: "a" }, mayOf("ict"), "b")!, /applies a batch/);
});

test("the apply's confirmation says what it does, and what it never does", () => {
  const w = applyWords({ ref: "CRC/2026/3", counts: { drop: 4 } });
  assert.match(w, /^Applying CRC\/2026\/3 checks each of its 4 rows proposed for dropping again, now\./);
  assert.match(w, /marked Dropped: it stays on the student's record and can be restored/);
  assert.match(w, /No registration, result or payment is deleted or changed/);
  assert.match(w, /Applying it again changes nothing\./);
  assert.match(applyWords({ ref: "CRC/2026/4", counts: null }, [{ course_code: "A", action: "DROP_NOT_OWED" }]), /its 1 row proposed/);
  assert.equal(dropsOf({ counts: { DROP_NOT_OWED: 2 } }), 2);
});

test("the answers of a prepare and an apply in words; a second apply changes nothing", () => {
  assert.equal(appliedWords({ alreadyApplied: true }), "This batch was already applied: nothing changed.");
  assert.equal(appliedWords({ applied: 3, skipped: 1 }), "3 carry-overs dropped; 1 skipped because it changed since.");
  assert.equal(appliedWords({ applied: 1 }), "1 carry-over dropped.");
  assert.match(preparedWords({ ref: "CRC/2026/5", rows: 7, drop: 4, keep: 2, review: 1 }), /^CRC\/2026\/5 is prepared: 7 rows \(4 to drop, 2 kept as history, 1 to review\)\. Another officer/);
});

test("the counts of a preview: the server's, else read from the rows", () => {
  const rows: ReconcileRow[] = [
    { course_code: "A", action: "DROP_NOT_OWED" }, { course_code: "B", action: "DROP_NOT_OWED" }, { course_code: "C", action: "KEEP_CLEARED" },
    { course_code: "D", action: "REVIEW", review_kind: "NOT_OWED_NO_PASS" }, { course_code: "E", action: "REVIEW", review_kind: "IDENTITY_UNCERTAIN" },
    { course_code: "F", action: "REVIEW", review_kind: "IDENTITY_UNCERTAIN" },
  ];
  assert.deepEqual(actionCounts({ rows }), { DROP_NOT_OWED: 2, KEEP_CLEARED: 1, REVIEW: 3 });
  assert.deepEqual(actionCounts({ rows, counts: { byAction: { DROP_NOT_OWED: 10, KEEP_CLEARED: 0, REVIEW: 5 } } }), { DROP_NOT_OWED: 10, KEEP_CLEARED: 0, REVIEW: 5 });
  assert.deepEqual(reviewCounts({ rows }), [["NOT_OWED_NO_PASS", 1], ["IDENTITY_UNCERTAIN", 2]]);
  assert.deepEqual(reviewCounts({ rows, counts: { byReviewKind: { PLACEHOLDER_MARK: 4, ZZ_NEW: 1, IMPORTED_39: 0 } } }), [["PLACEHOLDER_MARK", 4], ["ZZ_NEW", 1]]);
  assert.equal(batchCountsWords({ counts: { drop: 2, keep: 1, review: 3 } }), "2 to drop · 1 kept as history · 3 to review");
  assert.equal(batchCountsWords({ counts: null }, [{ course_code: "A", action: "DROP_NOT_OWED", outcome: "APPLIED" }, { course_code: "B", action: "DROP_NOT_OWED", outcome: "SKIPPED_CHANGED" }]),
    "2 to drop · 0 kept as history · 0 to review · 1 dropped · 1 skipped");
});

test("a row's previous status and historical result in words", () => {
  assert.equal(previousStatus({ entry_type: "CARRYOVER", entry_status: "REGISTERED", registration_status: "APPROVED" }), "Carry-over, registered · registration approved");
  assert.equal(previousStatus({}), "—");
  assert.equal(resultWords({ kind: "PASS", grade: "B", total: 62, session: "2024/2025", semester: 2, code: "BSU-EDU 103" }, "EDU 103"),
    "Passed B (62), 2024/2025 Second Semester, as BSU-EDU 103");
  assert.equal(resultWords({ kind: "FAIL", grade: "F", ca: 5, exam: 5, session: "2024/2025", semester: 1 }, "THA 103"), "Failed F (5 + 5), 2024/2025 First Semester");
  assert.equal(resultWords({ kind: "PASS", grade: "C", total: 50, session: "2025/2026", semester: 1, stage: "SENATE" }), "Passed C (50), 2025/2026 First Semester, result at Senate");
  assert.equal(resultWords("Passed 2024/2025"), "Passed 2024/2025");
  // the database's own keys: the code a pass was taken under, a transfer's clearance
  assert.equal(resultWords({ kind: "PASS", session: "2023/2024", semester: 1, courseCode: "GST 111", grade: "C", total: 52 }, "GST 111"), "Passed C (52), 2023/2024 First Semester");
  assert.equal(resultWords({ kind: "TRANSFER", clearanceRef: "TCL/2026/000014" }), "Cleared by the transfer (TCL/2026/000014)");
  assert.equal(resultWords(null), "—");
  assert.deepEqual(rowStudent({ course_code: "A", student_name: "Ada Obi", matric_no: "MOAU/1" }), { name: "Ada Obi", matric: "MOAU/1" });
  assert.deepEqual(rowStudent({ course_code: "A" }), { name: "—", matric: null });
});

test("the desk's address and the preview's query: REVIEW waits for a narrower scope than the whole University", () => {
  const f: DeskFilters = { mode: "ENTRIES", session: "", dept: "", prog: "", sid: "", sq: "" };
  assert.equal(deskHref(f), "/carry-over-reconciliation");
  assert.equal(deskHref({ ...f, mode: "REVIEW", session: "2025/2026", prog: "CSC", sid: "u1", sq: "MOAU/1" }),
    "/carry-over-reconciliation?mode=REVIEW&session=2025%2F2026&prog=CSC&sid=u1&sq=MOAU%2F1");
  assert.equal(deskMode("REVIEW"), "REVIEW");
  assert.equal(deskMode("anything"), "ENTRIES");
  // P17: the whole session is read only when the officer asks for it — never by default
  assert.equal(previewQuery(f), null);
  assert.equal(previewQuery({ ...f, all: true }), "mode=ENTRIES");
  assert.equal(previewQuery({ ...f, all: true, session: "2024/2025" }), "mode=ENTRIES&session=2024%2F2025");
  assert.equal(deskHref({ ...f, all: true }), "/carry-over-reconciliation?all=1");
  // the flag is the whole session's alone: a narrower scope, or REVIEW, never carries it
  assert.equal(deskHref({ ...f, all: true, dept: "CMP" }), "/carry-over-reconciliation?dept=CMP");
  assert.equal(deskHref({ ...f, all: true, mode: "REVIEW" }), "/carry-over-reconciliation?mode=REVIEW");
  assert.equal(deskAll("1"), true);
  assert.equal(deskAll(undefined), false);
  assert.equal(narrowed(f), false);
  assert.equal(narrowed({ ...f, sid: "u1" }), true);
  assert.equal(previewQuery({ ...f, mode: "REVIEW" }), null);
  assert.equal(previewQuery({ ...f, mode: "REVIEW", all: true }), null);
  assert.equal(previewQuery({ ...f, mode: "REVIEW", dept: "CMP" }), "mode=REVIEW&department=CMP");
  assert.equal(previewQuery({ ...f, session: "2024/2025", prog: "CSC", sid: "u1" }), "mode=ENTRIES&session=2024%2F2025&programme=CSC&studentId=u1");
  assert.equal(scopeWords({ session: "2025/2026", programme: "CSC", studentId: "u1" }), "2025/2026 · programme CSC · one student");
  assert.equal(scopeWords(null), "the current session");
});

test("P10, P11, P3: each review kind's remedy names a door that works — never a twin link, never the Student edit page for a carry-over", () => {
  // P10: a course not owed with no pass: the drop doors refuse it; Course Registration Correction takes it off
  assert.match(REVIEW_REMEDY.NOT_OWED_NO_PASS, /Course Registration Correction/);
  assert.doesNotMatch(REVIEW_REMEDY.NOT_OWED_NO_PASS, /Student edit page/);
  // P11: no remedy advises a twin or alias link; each class has its own door
  for (const k of REVIEW_KINDS) assert.doesNotMatch(REVIEW_REMEDY[k], /twin|alias/i, k);
  assert.match(IDENTITY_REMEDY.DUPLICATE, /Duplicate Results/);
  assert.match(IDENTITY_REMEDY.MERGE_CODE, /merge/);
  assert.match(IDENTITY_REMEDY.UNIVERSITY, /University decides/);
  // the database's reasons, by class (contract.md Revision 4)
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", "Passed BSU-EDU 103 (2024/2025 First Semester, C), in the semester EDU 103 was failed, under one base code: resolve it on the duplicate results desk keeping the pass (V702); the rule follows"), IDENTITY_REMEDY.DUPLICATE);
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", "Passed SOC 104 (2024/2025 First Semester, B), a course of the same title as PSY 101 that the portal does not hold as one course: the University decides whether they are one course"), IDENTITY_REMEDY.UNIVERSITY);
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", null), REVIEW_REMEDY.IDENTITY_UNCERTAIN);
  assert.equal(reviewRemedy("PLACEHOLDER_MARK", "anything"), REVIEW_REMEDY.PLACEHOLDER_MARK);
  assert.equal(reviewRemedy("SOMETHING_NEW", "x"), null);
  assert.equal(reviewRemedy(null), null);
  // P3: a paid Summer course found passed goes to the Summer desk, never dropped here
  assert.equal(REVIEW_WORD.SUMMER_DECISION, "A paid Summer course found passed");
  assert.match(REVIEW_REMEDY.SUMMER_DECISION, /Summer Semester desk/);
  assert.match(REVIEW_REMEDY.SUMMER_DECISION, /never drops a Summer course/);
});

test("Q5: a merge is sent to the screen that lists the pair — All Courses for code evidence, the department's page for title evidence, a title to correct first", () => {
  // code evidence (catalogue.duplicate_codes lists the pair): All Courses
  const code = "Passed ZPC 742 (2024/2025 First Semester, B), a course of the same title whose code is ZPC 741's written differently (or a session copy of it): "
    + "if they are one course, merge them on All Courses (its duplicate codes); the rule follows";
  assert.equal(identityClass(code), "MERGE_CODE");
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", code), IDENTITY_REMEDY.MERGE_CODE);
  assert.match(reviewRemedy("IDENTITY_UNCERTAIN", code)!, /All Courses \(\/catalogue\/all\)/);
  // title evidence (one group of the department's Duplicate courses panel): the department's own page, never All Courses (which never lists it)
  const title = "Passed ZPC 752 (2024/2025 First Semester, B), a course of the same title and level as ZPC 751: if they are one course, merge them on the "
    + "department's course page (Duplicate courses, ZPC); the rule follows";
  assert.equal(identityClass(title), "MERGE_TITLE");
  assert.equal(identityDept(title), "ZPC");
  const t = reviewRemedy("IDENTITY_UNCERTAIN", title)!;
  assert.match(t, /\/catalogue\?dept=ZPC, ZPC\)/);
  assert.match(t, /Merge into/);
  assert.doesNotMatch(t, /All Courses|\/catalogue\/all/);
  // titles written differently: no screen merges them until one title is corrected — said so, and where they can then be merged
  const written = "Passed ZPC 754 (2024/2025 First Semester, B), a course of the same level as ZPC 753 whose title is written differently: once one title is "
    + "corrected (Change code or title, on the course's page) the department's course page (Duplicate courses, ZPC) can merge them; the rule follows";
  assert.equal(identityClass(written), "TITLE_WRITTEN");
  const w = reviewRemedy("IDENTITY_UNCERTAIN", written)!;
  assert.match(w, /^Two codes of one level whose titles are written differently: correct one title first \(Change code or title/);
  assert.match(w, /\/catalogue\?dept=ZPC, ZPC\)/);
  assert.doesNotMatch(w, /All Courses/);
  // a department named with an ampersand or a space is put in the address encoded
  assert.match(reviewRemedy("IDENTITY_UNCERTAIN", title.replace("(Duplicate courses, ZPC)", "(Duplicate courses, A&B)"))!, /\/catalogue\?dept=A%26B, A&B\)/);
  // no department named: the page is described, never guessed
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", title.replace("(Duplicate courses, ZPC)", "")), IDENTITY_REMEDY.MERGE_TITLE);
  // a reason this screen does not know gets every remedy; every class's remedy names a door, never a twin link
  assert.equal(identityClass("something else"), null);
  assert.equal(reviewRemedy("IDENTITY_UNCERTAIN", "something else"), REVIEW_REMEDY.IDENTITY_UNCERTAIN);
  for (const k of Object.keys(IDENTITY_REMEDY) as (keyof typeof IDENTITY_REMEDY)[]) assert.doesNotMatch(IDENTITY_REMEDY[k], /twin|alias/i, k);
  assert.match(REVIEW_REMEDY.IDENTITY_UNCERTAIN, /All Courses.*department's course page/);
});

test("P1: the desk and the apply say a closed semester's carry-overs, and those passed after their registration, are kept as history", () => {
  assert.match(DESK_NOTE, /closed semester's registration, and one owed when it was registered and passed later, is kept as history and never dropped/);
  assert.match(DESK_NOTE, /Past sessions stay readable/);
  const w = applyWords({ ref: "CRC/2026/3", counts: { drop: 1 } });
  assert.match(w, /passed before that registration, or cleared by a transfer\), its semester still open/);
  assert.match(w, /its semester closed, a Summer course, a course passed only after the registration/);
});

test("P28: the first failure and the last are both shown where they differ", () => {
  assert.equal(failedWords({ failed_in: "2024/2025 semester 2", first_failed_in: "2024/2025 semester 1" }), "First 2024/2025 semester 1 · last 2024/2025 semester 2");
  assert.equal(failedWords({ failed_in: "2024/2025 semester 1", first_failed_in: "2024/2025 semester 1" }), "2024/2025 semester 1");
  // an older answer: the one it sends
  assert.equal(failedWords({ failed_in: "2024/2025 semester 1" }), "2024/2025 semester 1");
  assert.equal(failedWords({}), "—");
});

test("P17: a preview cut off by a time limit asks for a narrower scope, in the desk's words; any other problem is the server's", () => {
  const f: DeskFilters = { mode: "REVIEW", session: "", dept: "BIO", prog: "", sid: "", sq: "" };
  const t = previewTimeoutWords({ status: 504, code: "API_TIMEOUT" }, f)!;
  assert.equal(t.title, "The list took too long to read");
  assert.match(t.words, /a department can take a minute or more/);
  assert.match(t.words, /Pick a programme of the department, or one student\./);
  assert.match(t.words, /Nothing changed on any registration\.$/);
  // the API's own stop at its 90 s read limit (503 QUERY_TOO_LONG)
  assert.ok(previewTimeoutWords({ status: 503, code: "QUERY_TOO_LONG" }, { ...f, mode: "ENTRIES", dept: "" }));
  assert.match(previewTimeoutWords({ status: 504 }, { ...f, dept: "", prog: "CSC" })!.words, /Pick one student/);
  assert.equal(previewTimeoutWords({ status: 422, code: "CRC_SCOPE" }, f), null);
  assert.equal(previewTimeoutWords(null, f), null);
});
