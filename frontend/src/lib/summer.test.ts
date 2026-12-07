import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BASIS_WORD, CATEGORIES, CATEGORY_WORD, COURSE_REASON_WORD, DECISION_WORD, DESK_VIEWS, EVIDENCE_WORD, INCOMPLETE_RESULTS_WORD, NOT_ELIGIBLE_WORD, REGISTRATION_CATEGORY_WORD,
  QUEUE_PARAMS, VERIFICATIONS, VERIFICATION_WORD, VIA_WORD,
  asTakenWord, boxesOf, camelKeys, categoriesOf, categoryPill, categoryWord, chunk, countsLine, courseReasonWord, courseSemesterWord, courseStatusWords, cardTitle,
  decisionPreview, deskHref, deskReads, deskView, dispositionName, evidenceTone, evidenceWord, failedInWord, feeFormula, filterPool, groupByLevel, incompleteResultsNote,
  isOwed, lastSessions, maySetSummer, naira, nextStep, notEligibleRefusal, notEligibleWord, paymentStateWords, pickFilters, pageOf, periodForSentence, periodForWord, periodWords,
  plural, poolCounts, poolLevels, queryString, reasonOk, registrationCategoryWord, registrationStatusWord, reportRow, reportTotal, reviewReasonWord, scopeLine,
  selectionCost, selectionFormula, chargeLines, semesterWord, sessionPath, showSummerCard, verificationTone, verificationWord, verificationWords, viaWord,
  AUTHORISATION_GONE_WORD, REVIEW_ACTION_WORD, claimOf, claimOffered, claimRefreshOn, claimWords, keepOffered, creditItemWord, creditReopenable, creditSourceWords, isProgrammeCredit, isSummerSitting, selectedToast, summerSittingEdit,
  CHOSEN_OVER_PASS_FLAG, CHOSEN_OVER_PASS_LABEL, CHOSEN_OVER_PASS_NOTE, CHOSEN_OVER_PASS_TITLE, NAMED_BY_OFFICE_WORD, PASSED_HELD_WORD, PASSED_SELECTABLE_WORD,
  chosenOverPassNote, confirmOffered, namedByOffice, originAsked, passedHeld, passedSelectable, passedTickedLine,
  CHOOSE_AGAIN_HERE_WORD, CHOOSE_AGAIN_NOTE, CHOOSE_AGAIN_NOTE_EITHER, CHOOSE_AGAIN_NOTE_RESULTS, DECIDED_CLOSED_WORD, canSelectNow, chooseAgainIntro, chooseAgainNote, chooseAgainNoted, chooseAgainOffered, creditMayPayLine,
  decidedAgainBy, decidedByResults, decidedClosed, decidedTickedLine, decidedWord, isDecided, REOPEN_DIALOG_NOTE, reopenOffered,
  type MySummer, type SummerClaim, type SummerCourse, type SummerPeriod, type SummerSelectionRow, type SummerSummary,
} from "./summer.ts";
import { bffResponseHeaders } from "./bff-headers.ts";

const PERIOD: SummerPeriod = {
  session: "2025/2026", state: "OPEN", registration_opens: "2026-07-01", registration_closes: "2026-07-21", exams_from: "2026-08-10", exams_to: "2026-08-20",
  results_due: "2026-09-01", categories: ["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"], programmes: null, levels: null, open_now: true,
};
const FEE = { fee_id: "f1", programme_fee: "50000.00", course_fee: "5000.00" };
const ACCOUNT = { session: "2025/2026", programmeFee: null, programmeFeeState: null, coursesSelected: 0, coursesPaid: 0, courseFeesDue: "0", programmeFeeDue: "0", due: "0", paid: "0", openReference: null, registration: null };
const SUMMARY: SummerSummary = {
  selected: 0, pending: 0, confirmed: 0, notOutstanding: 0, rejected: 0, clarifications: 0, registered: 0, units: 0, unitsRegistered: 0, due: "0", paid: "0",
  paymentStatus: "NOT_STARTED", registrationStatus: "NOT_STARTED", reconcilable: false, lines: [], formula: { programme: "0", perCourse: "5000.00", courses: 0, total: "0" },
};

function course(code: string, o: Partial<SummerCourse> = {}): SummerCourse {
  return {
    course_code: code, title: `${code} title`, units: 3, course_semester: 1, both_semesters: false, level: 300, programme_basis: "Core", is_gst: false, source: "STRUCTURE",
    evidence: "NO_RESULT", attempts: 0, original_session: null, original_semester: null, original_source: null, as_taken_code: null, as_taken_title: null,
    as_taken_session: null, as_taken_semester: null, as_taken_units: null, basis: "STUDENT_SELECTED", status: "OUTSTANDING", selection_id: null, verification: null,
    verified_via: null, decision_reason: null, clarification_open: false, clarification_note: null, student_note: null, selectable: true, reason: null, course_fee: "5000.00", ...o,
  };
}

test("the programme fee is charged once, with the first course; each course adds its fee", () => {
  assert.equal(selectionCost(2, ACCOUNT, FEE), 60000);
  assert.equal(selectionCost(1, { programmeFeeState: "PAID" }, FEE), 5000);
  assert.equal(selectionCost(3, { programmeFeeState: "DUE" }, FEE), 15000);
  assert.equal(selectionCost(0, ACCOUNT, FEE), 0);
  assert.equal(selectionCost(2, ACCOUNT, null), 0);
});

test("selectionCost equals the server's own total once the call is made (a fixture of the server's summaries)", () => {
  // a fresh student selects four courses: the programme fee once and a fee a course, the server's total 70,000
  const after4: SummerSummary = { ...SUMMARY, selected: 4, due: "70000.00", formula: { programme: "50000.00", perCourse: "5000.00", courses: 4, total: "70000.00" } };
  assert.equal(selectionCost(4, ACCOUNT, FEE), 70000);
  assert.equal(selectionCost(4, ACCOUNT, FEE), Number(after4.formula?.total));
  // two are on the account already (programme fee charged), two more are selected: the server's total moves from 60,000 to 70,000
  const before2: SummerSummary = { ...SUMMARY, selected: 2, due: "60000.00", formula: { programme: "50000.00", perCourse: "5000.00", courses: 2, total: "60000.00" } };
  assert.equal(Number(before2.formula?.total) + selectionCost(2, { programmeFeeState: "DUE" }, FEE), Number(after4.formula?.total));
  // a Bursar's 60,000 and 4,000
  const bursar = { programme_fee: "60000", course_fee: "4000" };
  assert.equal(selectionCost(3, ACCOUNT, bursar), 72000);
});

test("the fee formula is the server's own sum, written out", () => {
  assert.equal(feeFormula({ programme: "50000.00", perCourse: "5000.00", courses: 4 }), "₦50,000 + 4 × ₦5,000 = ₦70,000");
  assert.equal(feeFormula({ programme: "60000", perCourse: "4000", courses: 3 }), "₦60,000 + 3 × ₦4,000 = ₦72,000");
  // from a summary: the server's total is the one printed
  assert.equal(feeFormula({ formula: { programme: "50000.00", perCourse: "5000.00", courses: 4, total: "70000.00" } }), "₦50,000 + 4 × ₦5,000 = ₦70,000");
  assert.equal(feeFormula({ ...SUMMARY, formula: { programme: 50000, perCourse: 5000, courses: 1, total: 55000 } }), "₦50,000 + 1 × ₦5,000 = ₦55,000");
  assert.equal(feeFormula({ formula: undefined }), "");
  assert.equal(feeFormula(null), "");
});

test("a course says where it was failed, or that the Academic Office named it", () => {
  assert.equal(failedInWord({ original_session: "2024/2025", original_semester: 2, basis: "CARRY_OVER" }), "Second semester, 2024/2025");
  assert.equal(failedInWord({ original_session: null, original_semester: null, basis: "AUTHORISED" }), "Named by the Academic Office");
  assert.equal(failedInWord({ original_session: null, original_semester: null, basis: "STUDENT_SELECTED" }), "Not stated");
  assert.equal(failedInWord({ original_session: null, original_semester: 1, basis: "STUDENT_SELECTED" }), "First semester");
  assert.equal(failedInWord({ original_session: "2023/2024", original_semester: null, basis: "STUDENT_SELECTED" }), "2023/2024");
  assert.equal(semesterWord(3), "Summer");
  // V799: a course with a pass on record is selectable, so the database no longer gives the reason PASSED and no word is kept for it: a stale answer
  // would print the raw code (the evidence's word, "Result on record: passed", is what the page says)
  assert.equal(courseReasonWord("PASSED"), "PASSED");
  // V787: a course whose result of the session is awaited is selectable: the database gives no reason for it, so there is no word for one
  assert.equal(courseReasonWord("RESULT_AWAITED"), "RESULT_AWAITED");
  assert.equal(courseSemesterWord({ both_semesters: true, course_semester: 1 }), "Both");
  assert.equal(courseSemesterWord({ both_semesters: false, course_semester: 2 }), "Second");
});

test("the course's reasons carry the words V779 adds, and the old ones", () => {
  assert.equal(COURSE_REASON_WORD.SIWES_OWN_PAGE, "SIWES is registered on its own page");
  // V807: a course the Academic Office decided against is selectable again and carries no reason; the database still gives these two where choosing it again is not the student's
  // to do (nothing but the decision holds the course in the pool now; someone other than the Summer decision took it off the registration), so their words stay
  assert.equal(COURSE_REASON_WORD.DECIDED_NOT_OUTSTANDING, "Found not outstanding by the Academic Office");
  assert.equal(COURSE_REASON_WORD.DECIDED_REJECTED, "Rejected by the Academic Office");
  // exactly the reasons registration.summer_selectable gives (its why-chain), each with a word; none the database never gives (F10)
  // V793 adds the two an elective is held for: its twin code held, and a prerequisite not passed (V797 took its result awaited off: no reason, the evidence says it)
  // V799 takes PASSED off: a pass on record refuses nothing
  const emitted = ["COURSE_UNKNOWN", "COURSE_ENDED", "ALREADY_REGISTERED", "ALREADY_SELECTED", "DECIDED_NOT_OUTSTANDING", "DECIDED_REJECTED", "SIWES_OWN_PAGE",
    "ELECTIVE_PREREQUISITE", "ELECTIVE_TWIN_HELD"];
  assert.equal(COURSE_REASON_WORD.PASSED, undefined);
  for (const k of emitted) assert.ok(COURSE_REASON_WORD[k], k);
  assert.deepEqual(Object.keys(COURSE_REASON_WORD).sort(), [...emitted].sort());
  assert.equal(courseReasonWord(null), "");
  assert.equal(courseReasonWord("SOMETHING_NEW"), "SOMETHING_NEW");
});

test("the category words and pills", () => {
  assert.equal(categoryWord("FINAL_YEAR"), "Final-year student");
  assert.equal(categoryWord("SPILLOVER"), "Spillover student");
  assert.equal(categoryWord("BEYOND_DURATION"), "Spillover student");
  assert.equal(categoryWord("AUTHORISED"), "Authorised by the Academic Office");
  assert.equal(categoryWord(null), "—");
  assert.equal(categoryPill("FINAL_YEAR"), "FINAL-YEAR STUDENT");
  assert.equal(categoryPill("SPILLOVER"), "SPILLOVER STUDENT");
  assert.equal(categoryPill("AUTHORISED"), "AUTHORISED BY THE ACADEMIC OFFICE");
  assert.deepEqual([...CATEGORIES], ["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"]);
  assert.equal(CATEGORY_WORD.BEYOND_DURATION, CATEGORY_WORD.SPILLOVER);
});

test("the period form shows three boxes; Spillover writes SPILLOVER and BEYOND_DURATION", () => {
  assert.deepEqual(categoriesOf(["FINAL_YEAR", "SPILLOVER"]), ["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION"]);
  assert.deepEqual(categoriesOf(["SPILLOVER", "AUTHORISED", "FINAL_YEAR"]), ["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"]);
  assert.deepEqual([...boxesOf(["BEYOND_DURATION"])], ["SPILLOVER"]);
  assert.deepEqual([...boxesOf(["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"])], ["FINAL_YEAR", "SPILLOVER", "AUTHORISED"]);
  assert.deepEqual([...boxesOf(null)], ["FINAL_YEAR", "SPILLOVER", "AUTHORISED"]);
  assert.equal(periodForWord(["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"]), "Final-year, Spillover, Authorised");
  assert.equal(periodForWord(["BEYOND_DURATION"]), "Spillover");
});

test("the four verification states, their tones and how each was confirmed", () => {
  assert.equal(VERIFICATION_WORD.PENDING_VERIFICATION, "Student selected – pending verification");
  assert.equal(VERIFICATION_WORD.CONFIRMED_OUTSTANDING, "Academically confirmed outstanding");
  assert.equal(VERIFICATION_WORD.NOT_OUTSTANDING, "Not outstanding – result verified");
  assert.equal(VERIFICATION_WORD.REJECTED, "Rejected – incorrect course selection");
  assert.deepEqual(VERIFICATIONS.map(verificationTone), ["warn", "ok", "grey", "bad"]);
  assert.deepEqual(verificationWords("PENDING_VERIFICATION"), ["Student selected – pending verification", "warn"]);
  assert.deepEqual(verificationWords(null), ["—", "grey"]);
  assert.equal(verificationWord(null), "");
  assert.equal(viaWord("RESULTS"), "Confirmed by your results");
  assert.equal(viaWord("AUTHORISATION"), "Named by the Academic Office");
  assert.equal(viaWord("OFFICER"), "Confirmed by the Academic Office");
  assert.equal(viaWord(null), "");
  assert.deepEqual(Object.keys(VIA_WORD), ["RESULTS", "AUTHORISATION", "OFFICER", "ELECTIVE_POOL"]);
});

test("the evidence words, for each thing the results can say", () => {
  assert.equal(EVIDENCE_WORD.RESULT_FAILED, "Confirmed by results (failed)");
  assert.equal(EVIDENCE_WORD.RESULT_PASSED, "Result on record: passed");
  assert.equal(EVIDENCE_WORD.RESULT_AWAITED, "Result awaited");
  assert.equal(EVIDENCE_WORD.NO_RESULT, "No result on record");
  assert.equal(evidenceWord("NO_RESULT"), "No result on record");
  assert.equal(evidenceWord(null), "");
  assert.equal(evidenceTone("RESULT_PASSED"), "warn");
  assert.equal(evidenceTone("RESULT_FAILED"), "info");
  // V789: a failed course a transfer cleared — not owed, for the Office to decide
  assert.equal(EVIDENCE_WORD.CLEARED_BY_TRANSFER, "Cleared by a transfer: not owed");
  assert.equal(evidenceWord("CLEARED_BY_TRANSFER"), "Cleared by a transfer: not owed");
  assert.equal(evidenceTone("CLEARED_BY_TRANSFER"), "warn");
  assert.deepEqual(Object.keys(EVIDENCE_WORD), ["RESULT_FAILED", "RESULT_PASSED", "RESULT_AWAITED", "NO_RESULT", "CLEARED_BY_TRANSFER"]);
  // the queue's evidence filter keeps the new word (the API filters on it as text)
  assert.deepEqual(pickFilters({ evidence: "CLEARED_BY_TRANSFER" }, QUEUE_PARAMS), { evidence: "CLEARED_BY_TRANSFER" });
});

test("a course the student selected is never called a carry-over", () => {
  assert.equal(REGISTRATION_CATEGORY_WORD.CARRY_OVER, "Carry-over");
  assert.equal(REGISTRATION_CATEGORY_WORD.AUTHORISED, "Authorised course");
  assert.equal(REGISTRATION_CATEGORY_WORD.STUDENT_SELECTED, "Student-selected course");
  assert.notEqual(REGISTRATION_CATEGORY_WORD.STUDENT_SELECTED, "Carry-over");
  assert.equal(registrationCategoryWord("STUDENT_SELECTED"), "Student-selected course");
  // no word a student reads for a student-selected course contains "carry-over", whatever its state
  const said = [registrationCategoryWord("STUDENT_SELECTED"), ...Object.values(VERIFICATION_WORD), ...Object.values(VIA_WORD), ...Object.values(EVIDENCE_WORD),
    registrationStatusWord("SELECTED"), registrationStatusWord("REGISTERED"), registrationStatusWord("TAKEN_OFF"), INCOMPLETE_RESULTS_WORD, ...Object.values(COURSE_REASON_WORD),
    // V799: what a student reads of a course chosen over a pass
    PASSED_SELECTABLE_WORD, PASSED_HELD_WORD, passedTickedLine(1), passedTickedLine(3), NAMED_BY_OFFICE_WORD, failedInWord({ basis: "STUDENT_SELECTED", original_session: null, original_semester: null, evidence: "RESULT_PASSED" }),
    // V807: what a student reads of a course the Academic Office decided against
    decidedTickedLine(1), decidedTickedLine(4), decidedTickedLine(1, 1), decidedTickedLine(3, 3), decidedTickedLine(3, 1), decidedTickedLine(3, 2),
    CHOOSE_AGAIN_HERE_WORD, CHOOSE_AGAIN_NOTE, CHOOSE_AGAIN_NOTE_RESULTS, CHOOSE_AGAIN_NOTE_EITHER, DECIDED_CLOSED_WORD, creditMayPayLine({ programmeFeeState: null, credit: "5000" }) ?? "",
    chooseAgainIntro("course", [course("I 1")]), chooseAgainIntro("course", [course("I 2", { evidence: "RESULT_FAILED" })]), chooseAgainIntro("elective", [course("I 3"), course("I 4", { evidence: "RESULT_FAILED" })]),
    decidedWord(course("D 1", { verification: "REJECTED" })) ?? "", decidedWord(course("D 2", { verification: "NOT_OUTSTANDING", verified_via: "RESULTS" })) ?? "", decidedWord(course("D 3", { verification: "NOT_OUTSTANDING" }), false) ?? ""];
  for (const s of said) assert.ok(!/carry-?over/i.test(s), s);
  for (const status of ["OUTSTANDING", "SELECTED", "REGISTERED", "TAKEN_OFF"] as const) {
    const w = courseStatusWords({ status, evidence: "NO_RESULT", basis: "STUDENT_SELECTED" });
    assert.ok(!w || !/carry-?over/i.test(w[0]));
  }
  assert.equal(BASIS_WORD.CARRY_OVER, "Carry-over");   // a staff screen may name the basis
});

test("the status pill says outstanding only of a course the results or the Office say is owed", () => {
  assert.equal(courseStatusWords({ status: "OUTSTANDING", evidence: "NO_RESULT", basis: "STUDENT_SELECTED" }), null);
  assert.deepEqual(courseStatusWords({ status: "OUTSTANDING", evidence: "RESULT_FAILED", basis: "STUDENT_SELECTED" }), ["Outstanding", "info"]);
  assert.deepEqual(courseStatusWords({ status: "OUTSTANDING", evidence: "NO_RESULT", basis: "CARRY_OVER" }), ["Outstanding", "info"]);
  assert.deepEqual(courseStatusWords({ status: "OUTSTANDING", evidence: "NO_RESULT", basis: "AUTHORISED" }), ["Outstanding", "info"]);
  assert.deepEqual(courseStatusWords({ status: "SELECTED", evidence: "NO_RESULT", basis: "STUDENT_SELECTED" }), ["Selected: unpaid", "warn"]);
  assert.deepEqual(courseStatusWords({ status: "REGISTERED", evidence: "NO_RESULT", basis: "STUDENT_SELECTED" }), ["Registered", "ok"]);
  assert.deepEqual(courseStatusWords({ status: "TAKEN_OFF", evidence: "RESULT_PASSED", basis: "STUDENT_SELECTED" }), ["Taken off", "grey"]);
  assert.equal(isOwed({ evidence: "RESULT_PASSED", basis: "STUDENT_SELECTED" }), false);
  assert.equal(reviewReasonWord("PASSED_ON_RECORD"), "A pass is on record: decide");
  assert.equal(reviewReasonWord("EVIDENCE_CHANGED"), "The result this rested on changed");
  assert.equal(reviewReasonWord(null), "");
});

test("the not-eligible words: no outstanding-course reason any more", () => {
  assert.equal("NO_OUTSTANDING_COURSE" in NOT_ELIGIBLE_WORD, false);
  assert.equal(notEligibleWord("NOT_FINAL_OR_SPILLOVER"), "The Summer Semester is for students in their final year or in spillover.");
  assert.equal(notEligibleWord("GRADUATED"), "Your award is approved; there is nothing left to take.");
  assert.equal(notEligibleWord(null), "You are not eligible for this Summer Semester.");
  assert.equal(notEligibleRefusal("GRADUATED"), "your award is approved");
  assert.equal(notEligibleRefusal("NOT_FINAL_OR_SPILLOVER"), "the Summer Semester is for final-year and spillover students");
  assert.equal(notEligibleRefusal("NOT_STUDYING"), "you are not eligible for the Summer Semester (NOT_STUDYING)");
});

const eligible = { eligible: true, category: "FINAL_YEAR", outstanding: 3, reason: null };

test("the student's next step follows the server's summary", () => {
  const base: MySummer = { session: "2025/2026", period: PERIOD, eligibility: eligible, courses: [course("CSC 401")], fee: FEE, account: ACCOUNT, summary: SUMMARY };
  // open, nothing selected
  assert.equal(nextStep(base), "Search your programme's courses and select the ones you believe you still owe, then pay. The Academic Office verifies each against your record.");
  // owing
  const owing = { ...SUMMARY, selected: 2, due: "60000.00" };
  assert.equal(nextStep({ ...base, summary: owing }), "Pay ₦60,000 to register the courses you selected.");
  assert.equal(nextStep({ ...base, summary: undefined, account: { ...ACCOUNT, due: "60000" } }), "Pay ₦60,000 to register the courses you selected.");
  assert.equal(nextStep({ ...base, fee: null }), "The Bursary has not published the Summer Semester fees yet.");
  assert.equal(nextStep({ ...base, period: { ...PERIOD, open_now: false, state: "CLOSED" } }), "Registration is closed.");
  assert.equal(nextStep({ ...base, eligibility: { eligible: false, category: null, outstanding: 0, reason: "NOT_FINAL_OR_SPILLOVER" } }), notEligibleWord("NOT_FINAL_OR_SPILLOVER"));
  assert.equal(nextStep({ ...base, period: null }), "No Summer Semester is set.");
  // after the close nothing more is taken: an unpaid selection is removed (V739)
  assert.equal(nextStep({ ...base, period: { ...PERIOD, open_now: false, state: "CLOSED" }, summary: { ...SUMMARY, selected: 1, due: "5000" } }),
    "Registration is closed: remove the course you selected and did not pay; nothing more is taken.");
  // an open Summer before its window says when it opens (V739)
  assert.equal(nextStep({ ...base, period: { ...PERIOD, open_now: false, registration_opens: "2026-12-01" } }, "2026-11-12"), "Registration opens on 1 December 2026.");
  assert.equal(nextStep({ ...base, period: { ...PERIOD, open_now: false, registration_closes: "2026-07-21" } }, "2026-11-12"), "Registration is closed.");
  assert.equal(nextStep({ ...base, period: { ...PERIOD, open_now: false, state: "PLANNED", registration_opens: null } }, "2026-11-12"), "Registration has not opened yet.");
});

test("some registered, some waiting for the Academic Office; nothing more to select", () => {
  const base: MySummer = { session: "2025/2026", period: PERIOD, eligibility: eligible, courses: [course("CSC 401")], fee: FEE, account: ACCOUNT, summary: SUMMARY };
  const reg = { ...SUMMARY, selected: 3, registered: 3, pending: 2, confirmed: 1, paid: "65000", due: "0" };
  assert.equal(nextStep({ ...base, summary: reg }), "3 courses registered, 2 waiting for the Academic Office to verify.");
  assert.equal(nextStep({ ...base, summary: { ...reg, selected: 1, registered: 1, pending: 1 } }), "1 course registered, 1 waiting for the Academic Office to verify.");
  // registered and all verified: the student may still select more while the window is open
  assert.equal(nextStep({ ...base, summary: { ...reg, pending: 0, confirmed: 3 } }), "3 courses registered. You may select more courses while registration is open.");
  // nothing left to select
  const none: MySummer = { ...base, courses: [course("CSC 401", { selectable: false, status: "REGISTERED", reason: "ALREADY_REGISTERED" })], summary: { ...reg, pending: 0, confirmed: 3 } };
  assert.equal(nextStep(none), "Nothing more can be selected now.");
});

test("the incomplete-results sentence is for an eligible student whose results show nothing owed", () => {
  assert.equal(incompleteResultsNote({ eligibility: { eligible: true, category: "SPILLOVER", outstanding: 0, reason: null } }), INCOMPLETE_RESULTS_WORD);
  assert.equal(incompleteResultsNote({ eligibility: eligible }), null);
  assert.equal(incompleteResultsNote({ eligibility: { eligible: false, category: null, outstanding: 0, reason: "NOT_FINAL_OR_SPILLOVER" } }), null);
  assert.equal(INCOMPLETE_RESULTS_WORD, "Your earlier results may not all be on the portal yet. Select the courses you believe you still owe; the Academic Office will verify them. Nothing here says you owe nothing.");
});

test("the dashboard card: who it is for, its title and its counts", () => {
  const sel: SummerSummary = { ...SUMMARY, selected: 4, pending: 3, confirmed: 1, notOutstanding: 1, rejected: 1, registered: 2, units: 12, due: "20000.00", paid: "30000" };
  assert.equal(countsLine(sel), "Selected 4 · pending verification 3 · confirmed 1 · not outstanding or rejected 2 · registered 2 · units 12 · payable ₦20,000");
  assert.equal(countsLine(null), "");
  const d = { session: "2025/2026", period: PERIOD, eligibility: { eligible: true, category: "SPILLOVER", outstanding: 0, reason: null }, fee: FEE, summary: sel };
  assert.equal(cardTitle(d), "Summer Semester 2025/2026 · SPILLOVER STUDENT");
  assert.equal(showSummerCard(d), true);
  assert.equal(showSummerCard({ ...d, summary: SUMMARY }), true);                                                                   // eligible, window set
  assert.equal(showSummerCard({ ...d, eligibility: { eligible: false, category: null, outstanding: 0, reason: "NOT_FINAL_OR_SPILLOVER" }, summary: SUMMARY }), false);
  assert.equal(showSummerCard({ ...d, period: { ...PERIOD, state: "CLOSED" }, summary: SUMMARY }), false);                          // closed and nothing in it
  assert.equal(showSummerCard({ ...d, period: { ...PERIOD, state: "CLOSED" }, summary: { ...SUMMARY, registered: 1 } }), true);      // closed, registered: the print stays
  assert.equal(showSummerCard({ ...d, eligibility: { eligible: false, category: null, outstanding: 0, reason: "NOT_STUDYING" }, summary: { ...SUMMARY, rejected: 1 } }), true);
  assert.equal(showSummerCard({ ...d, period: null }), false);
  assert.equal(showSummerCard(null), false);
});

test("words for the desk", () => {
  assert.equal(categoryWord("BEYOND_DURATION"), "Spillover student");
  assert.deepEqual(paymentStateWords("PART_PAID"), ["Part paid", "warn"]);
  assert.deepEqual(periodWords({ ...PERIOD, open_now: false }), ["Open — outside its dates", "warn"]);
  assert.deepEqual(periodWords(null), ["Not set", "grey"]);
  assert.equal(naira("50000.00"), "₦50,000");
  assert.equal(sessionPath("2025/2026"), "2025/2026");
  assert.equal(plural(1, "course"), "1 course");
  assert.equal(plural(0, "course"), "0 courses");
});

test("the pool: search by code, title and the code the course was taken as", () => {
  const pool = [
    course("CSC 301", { title: "Data structures", level: 300 }),
    course("CSC 305", { title: "Operating systems", level: 300, as_taken_code: "CSC 303", as_taken_title: "Operating system principles", as_taken_units: 3 }),
    course("MTH 401", { title: "Real analysis", level: 400, course_semester: 2 }),
  ];
  assert.deepEqual(filterPool(pool, { q: "csc 301" }).map((c) => c.course_code), ["CSC 301"]);
  assert.deepEqual(filterPool(pool, { q: "csc301" }).map((c) => c.course_code), ["CSC 301"]);
  assert.deepEqual(filterPool(pool, { q: "OPERATING" }).map((c) => c.course_code), ["CSC 305"]);
  assert.deepEqual(filterPool(pool, { q: "CSC 303" }).map((c) => c.course_code), ["CSC 305"]);           // the code it was taken as
  assert.deepEqual(filterPool(pool, { q: "principles" }).map((c) => c.course_code), ["CSC 305"]);          // the title it was taken under
  assert.deepEqual(filterPool(pool, { q: "analysis" }).map((c) => c.course_code), ["MTH 401"]);
  assert.deepEqual(filterPool(pool, { q: "  " }).map((c) => c.course_code), ["CSC 301", "CSC 305", "MTH 401"]);
  assert.deepEqual(filterPool(pool, { q: "nothing here" }), []);
});

test("the pool: level, semester and scope filters", () => {
  const pool = [
    course("A 100", { level: 100, course_semester: 1 }),
    course("B 200", { level: 200, course_semester: 2 }),
    course("C 300", { level: 300, course_semester: 1, both_semesters: true }),
    course("D 400", { level: 400, course_semester: 2, evidence: "RESULT_FAILED" }),
    course("E 400", { level: 400, course_semester: 1, basis: "CARRY_OVER", source: "CARRY_OVER" }),
    course("F 400", { level: 400, course_semester: 2, status: "SELECTED", selectable: false, reason: "ALREADY_SELECTED" }),
    course("G 400", { level: 400, course_semester: 2, status: "TAKEN_OFF", selectable: true, verification: "REJECTED" }),
  ];
  const codes = (f: Parameters<typeof filterPool>[1]) => filterPool(pool, f).map((c) => c.course_code);
  assert.deepEqual(codes({ level: 400 }), ["D 400", "E 400", "F 400", "G 400"]);
  assert.deepEqual(codes({ level: "all" }), ["A 100", "B 200", "C 300", "D 400", "E 400", "F 400", "G 400"]);
  assert.deepEqual(codes({ semester: 1 }), ["A 100", "C 300", "E 400"]);                      // C is taught in both
  assert.deepEqual(codes({ semester: 2 }), ["B 200", "C 300", "D 400", "F 400", "G 400"]);
  assert.deepEqual(codes({ semester: "all" }), ["A 100", "B 200", "C 300", "D 400", "E 400", "F 400", "G 400"]);
  assert.deepEqual(codes({ scope: "outstanding" }), ["D 400", "E 400"]);                      // failed by the results, or a carry-over
  assert.deepEqual(codes({ scope: "selected" }), ["F 400", "G 400"]);
  assert.deepEqual(codes({ level: 400, semester: 2, scope: "outstanding" }), ["D 400"]);
});

test("the pool grouped by level, in order, a course outside the structure last", () => {
  const pool = [
    course("Z 300", { level: 300, course_semester: 2 }), course("A 300", { level: 300, course_semester: 2 }), course("B 300", { level: 300, course_semester: 1 }),
    course("X 100", { level: 100 }), course("OUT 1", { level: null, source: "AUTHORISED" }), course("Y 400", { level: 400 }),
  ];
  const g = groupByLevel(pool);
  assert.deepEqual(g.map((x) => x.label), ["100 Level", "300 Level", "400 Level", "Other courses"]);
  assert.deepEqual(g[1].courses.map((c) => c.course_code), ["B 300", "A 300", "Z 300"]);        // semester, then code
  assert.deepEqual(g.map((x) => x.level), [100, 300, 400, null]);
  assert.deepEqual(groupByLevel([]), []);
  assert.deepEqual(poolLevels(pool), [100, 300, 400]);
});

test("the pool's counts, for the filters", () => {
  const pool = [course("A 1"), course("B 1", { evidence: "RESULT_FAILED" }), course("C 1", { status: "SELECTED", selectable: false }),
    course("D 1", { status: "REGISTERED", selectable: false }), course("E 1", { status: "TAKEN_OFF", selectable: true, verification: "NOT_OUTSTANDING" })];
  // V807: E 1 was decided and taken off, and the student may choose it again: it is selectable, and is still counted decided
  assert.deepEqual(poolCounts(pool), { total: 5, selectable: 3, outstanding: 1, selected: 1, registered: 1, decided: 1, inSelected: 3 });
  assert.deepEqual(poolCounts([]), { total: 0, selectable: 0, outstanding: 0, selected: 0, registered: 0, decided: 0, inSelected: 0 });
});

test("the Selected filter's count is the number of courses it shows, a course decided before it was paid included in neither (F3)", () => {
  // as registration.summer_selectable gives them since V807: a course decided while unpaid stays OUTSTANDING, selectable, with the decision on the row; one taken off after
  // payment is TAKEN_OFF, selectable too; one still selected or registered is SELECTED or REGISTERED; the two reasons DECIDED_* are given only where the database still closes it
  const pool = [
    course("ZZV 101", { status: "OUTSTANDING", verification: "REJECTED", selectable: true, reason: null }),
    course("ZZV 102", { status: "OUTSTANDING", verification: "NOT_OUTSTANDING", selectable: true, reason: null }),
    course("ZZV 201", { status: "SELECTED", verification: "PENDING_VERIFICATION", selectable: false, reason: "ALREADY_SELECTED" }),
    course("ZZV 202", { status: "REGISTERED", verification: "CONFIRMED_OUTSTANDING", selectable: false, reason: "ALREADY_REGISTERED" }),
    course("ZZV 203", { status: "TAKEN_OFF", verification: "REJECTED", selectable: true, reason: null }),
    course("ZZV 301"),
  ];
  const shown = filterPool(pool, { scope: "selected" }).map((c) => c.course_code);
  assert.deepEqual(shown, ["ZZV 201", "ZZV 202", "ZZV 203"]);
  assert.equal(poolCounts(pool).inSelected, shown.length, "the label says the number the list opens with");
  // the reviewer's case: the old label (selected + registered + decided) said 3 for a list of 1
  const two = [pool[0], pool[1], pool[2]];
  assert.equal(poolCounts(two).inSelected, filterPool(two, { scope: "selected" }).length);
  assert.equal(poolCounts(two).inSelected, 1);
  // the two decided-unpaid courses stay on the page, under All courses, with their decisions (and a paid one taken off beside them)
  assert.deepEqual(filterPool(pool, { scope: "all" }).filter(isDecided).map((c) => c.course_code), ["ZZV 101", "ZZV 102", "ZZV 203"]);
  assert.deepEqual(filterPool(pool, { scope: "all" }).filter(isDecided).map((c) => c.selectable), [true, true, true]);
});

test("the sessions offered for where a course was owed: the last six, up to the Summer's own", () => {
  const names = ["2018/2019", "2019/2020", "2020/2021", "2021/2022", "2022/2023", "2023/2024", "2024/2025", "2025/2026", "2026/2027"];
  assert.deepEqual(lastSessions(names, "2025/2026"), ["2025/2026", "2024/2025", "2023/2024", "2022/2023", "2021/2022", "2020/2021"]);
  assert.deepEqual(lastSessions(["2024/2025", "2025/2026"], "2025/2026"), ["2025/2026", "2024/2025"]);
  assert.deepEqual(lastSessions([], "2025/2026"), []);
});

test("the course as it was taken, when it differs", () => {
  assert.equal(asTakenWord(course("CSC 305", { title: "Operating systems", as_taken_code: "CSC 303", as_taken_title: "Operating system principles", as_taken_units: 3 })),
    "Taken as CSC 303, Operating system principles, 3 units");
  assert.equal(asTakenWord(course("CSC 305", { title: "Operating systems", as_taken_code: "CSC 305", as_taken_title: "Operating systems" })), null);
  assert.equal(asTakenWord(course("CSC 305")), null);
  assert.equal(asTakenWord(course("CSC 305", { title: "OS", as_taken_code: "CSC 303", as_taken_title: null, as_taken_units: 1 })), "Taken as CSC 303, OS, 1 unit");
});

test("the desk: its view follows the address, else the office's work", () => {
  assert.deepEqual(DESK_VIEWS.map((v) => v.id), ["review", "students", "reports", "electives", "courses", "period"]);
  assert.equal(deskView(undefined, true), "review");
  assert.equal(deskView(undefined, false), "students");
  assert.equal(deskView("reports", false), "reports");
  assert.equal(deskView("nonsense", true), "review");
  assert.equal(deskView(["students"], true), "review");
  assert.equal(maySetSummer("academic"), true);
  assert.equal(maySetSummer("registrar"), true);
  assert.equal(maySetSummer("hod"), false);
  assert.equal(maySetSummer(null), false);
});

test("the desk for a session with no Summer yet: the Period and acts tab is built for an office that may set one, so its form can set it (F1)", () => {
  // the "Set a new Summer…" control and the empty-state note both send the Office to ?session=<new>&view=period
  assert.equal(deskHref("2026/2027", "period"), "/summer?session=2026%2F2027&view=period");
  assert.equal(deskReads("period", false, true), "new-period", "built with no period, nothing of it read: the form 'Set the Summer Semester of 2026/2027' shows");
  for (const v of ["review", "students", "reports", "courses"] as const) assert.equal(deskReads(v, false, true), "none", `${v}: nothing to read; the note sends the Office to the Period and acts tab`);
  for (const v of DESK_VIEWS.map((x) => x.id)) assert.equal(deskReads(v, false, false), "none", `${v}: an office that only reads is told the Academic Office sets it`);
  for (const v of DESK_VIEWS.map((x) => x.id)) {
    assert.equal(deskReads(v, true, true), "view");
    assert.equal(deskReads(v, true, false), "view");
  }
});

test("the desk's filters keep only what the API takes", () => {
  const f = pickFilters({ state: "PENDING_VERIFICATION", evidence: "NO_RESULT", flag: "x", basis: "STUDENT_SELECTED", paid: "PAID", level: "400", q: "  ada  ", faculty: "SCI", dept: "<script>", ignored: "1" },
    ["faculty", "dept", "programme", "level", "state", "evidence", "flag", "basis", "paid", "q"]);
  assert.deepEqual(f, { faculty: "SCI", level: "400", state: "PENDING_VERIFICATION", evidence: "NO_RESULT", basis: "STUDENT_SELECTED", paid: "PAID", q: "ada" });
  assert.deepEqual(pickFilters({ level: "four", state: ["ANY"] }, ["level", "state"]), {});
  assert.deepEqual(pickFilters({ scope: "ALL", pay: "PART_PAID", reg: "REGISTERED", category: "SPILLOVER", group: "FACULTY" }, ["scope", "pay", "reg", "category", "group"]),
    { scope: "ALL", pay: "PART_PAID", reg: "REGISTERED", category: "SPILLOVER", group: "FACULTY" });
  assert.deepEqual(pickFilters({ category: "BEYOND_DURATION" }, ["category"]), {});
  assert.equal(pageOf("3"), 3);
  assert.equal(pageOf("0"), 1);
  assert.equal(pageOf("abc"), 1);
  assert.equal(pageOf(undefined), 1);
  assert.equal(queryString({ a: "1", b: "", c: null, d: 0, e: undefined }), "a=1&d=0");
  assert.equal(deskHref("2025/2026", "review", { state: "ANY", q: "ada" }, 3), "/summer?session=2025%2F2026&view=review&state=ANY&q=ada&page=3");
  assert.equal(deskHref(null, "students"), "/summer?view=students");
});

test("a decision shows what it holds before it is made", () => {
  const rows = [{ charge_state: "PAID", charge_amount: "5000.00" }, { charge_state: "PAID", charge_amount: 5000 }, { charge_state: "DUE" }];
  const p = decisionPreview(rows);
  assert.equal(p.count, 3);
  assert.equal(p.paid, 2);
  assert.equal(p.amount, 10000);
  assert.equal(p.sentence, "3 courses, 2 paid: ₦10,000 will be held as Summer credit and the entries withdrawn.");
  // a paid row that does not say its amount: the sum is not guessed
  const q = decisionPreview([{ charge_state: "PAID" }, { charge_state: "DUE" }]);
  assert.equal(q.amount, null);
  assert.equal(q.sentence, "2 courses, 1 paid: the fee of each paid course will be held as Summer credit and its entry withdrawn.");
  assert.equal(decisionPreview([{ charge_state: "DUE" }]).sentence, "1 course, 0 paid: nothing has been paid, so nothing is held.");
});

test("the queue's charge columns give the sum a decision holds, the programme fee included when it takes a student's last course (F2)", () => {
  // the queue's rows as registration.summer_queue gives them: charge_amount, programme_fee_paid, courses_standing (numeric columns as strings)
  const row = (student: string, o: { charge_state: string | null; charge_amount?: string | null; programme_fee_paid?: string | null; courses_standing?: number | null }) => ({ student_id: student, ...o });
  // check.sql's S: one paid course (₦5,000) and the paid programme fee (₦50,000); rejecting it credits 5000.00 and 50000.00
  const s = decisionPreview([row("S", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 1 })]);
  assert.equal(s.amount, 55000);
  assert.equal(s.programme, 50000);
  assert.equal(s.programmeStudents, 1);
  assert.equal(s.sentence, "1 course, 1 paid: ₦55,000 will be held as Summer credit and the entries withdrawn. That includes the programme fee of 1 student whose last Summer course it takes (₦50,000).");
  // two such students decided together: rejected 2 / 110000.00
  const two = decisionPreview([
    row("S", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 1 }),
    row("T", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 1 }),
  ]);
  assert.equal(two.amount, 110000);
  assert.equal(two.programmeStudents, 2);
  assert.match(two.sentence, /^2 courses, 2 paid: ₦110,000 will be held as Summer credit and the entries withdrawn\. That includes the programme fee of 2 students/);
  // one course of two that stand: the other stays, so the programme fee stays charged
  const one = decisionPreview([row("U", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 2 })]);
  assert.equal(one.amount, 5000);
  assert.equal(one.programme, 0);
  assert.equal(one.sentence, "1 course, 1 paid: ₦5,000 will be held as Summer credit and the entries withdrawn.");
  // both of them ticked: the last goes with the decision, and the programme fee with it (counted once for the student)
  const both = decisionPreview([
    row("U", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 2 }),
    row("U", { charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 2 }),
  ]);
  assert.equal(both.amount, 60000);
  assert.equal(both.programmeStudents, 1);
  // an unpaid last course of a student whose programme fee is paid: nothing of the course is held, the programme fee is
  const due = decisionPreview([row("V", { charge_state: "DUE", charge_amount: "5000.00", programme_fee_paid: "50000.00", courses_standing: 1 })]);
  assert.equal(due.paid, 0);
  assert.equal(due.amount, 50000);
  assert.equal(due.sentence, "1 course, 0 paid: ₦50,000 will be held as Summer credit: the programme fee of 1 student whose last Summer course it takes (₦50,000).");
  // no programme fee paid: only the courses' fees, whatever stands
  const none = decisionPreview([row("W", { charge_state: "PAID", charge_amount: "4000.00", programme_fee_paid: null, courses_standing: 1 }), row("W", { charge_state: "DUE", charge_amount: "4000.00", programme_fee_paid: null, courses_standing: 1 })]);
  assert.equal(none.amount, 4000);
  assert.equal(decisionPreview([row("W", { charge_state: "DUE", charge_amount: "4000.00", programme_fee_paid: null, courses_standing: 1 })]).sentence, "1 course, 0 paid: nothing has been paid, so nothing is held.");
  // a decided row (its charge cancelled: none live) neither counts nor holds anything
  assert.equal(decisionPreview([row("X", { charge_state: "CANCELLED", charge_amount: null, programme_fee_paid: null, courses_standing: 0 })]).sentence, "1 course, 0 paid: nothing has been paid, so nothing is held.");
});

test("the decision's preview keeps its words without a figure when a row does not say what it needs (F2)", () => {
  // a paid row without its amount: no sum is guessed; the programme fee that does follow is still said
  const a = decisionPreview([{ student_id: "S", charge_state: "PAID", charge_amount: null, programme_fee_paid: "50000.00", courses_standing: 1 }]);
  assert.equal(a.amount, null);
  assert.equal(a.sentence, "1 course, 1 paid: the fee of each paid course will be held as Summer credit and its entry withdrawn. So is the programme fee of 1 student whose last Summer course it takes (₦50,000).");
  const b = decisionPreview([{ student_id: "S", charge_state: "PAID" }, { student_id: "S", charge_state: "DUE" }]);
  assert.equal(b.sentence, "2 courses, 1 paid: the fee of each paid course will be held as Summer credit and its entry withdrawn.");
  // a paid programme fee without the count of courses that stand: whether it goes is not guessed
  const c = decisionPreview([{ student_id: "S", charge_state: "PAID", charge_amount: "5000.00", programme_fee_paid: "50000.00" }]);
  assert.equal(c.amount, null);
  assert.equal(c.sentence, "1 course, 1 paid: the fee of each paid course will be held as Summer credit and its entry withdrawn. A paid programme fee is held too when the decision takes a student's last Summer course.");
  const d = decisionPreview([{ student_id: "S", charge_state: "DUE", charge_amount: "5000.00", programme_fee_paid: "50000.00" }]);
  assert.equal(d.sentence, "1 course, 0 paid: no course has been paid. A paid programme fee is held too when the decision takes a student's last Summer course.");
});

test("a decision's reason is ten characters or more; the ids go in chunks of 200", () => {
  assert.equal(reasonOk("short"), false);
  assert.equal(reasonOk("   short    "), false);
  assert.equal(reasonOk("ten chars!"), true);
  assert.equal(reasonOk(null), false);
  const ids = Array.from({ length: 450 }, (_, i) => `id${i}`);
  assert.deepEqual(chunk(ids).map((c) => c.length), [200, 200, 50]);
  assert.deepEqual(chunk([], 200), []);
  assert.deepEqual(chunk(["a", "b", "c"], 2), [["a", "b"], ["c"]]);
  assert.equal(DECISION_WORD.NOT_OUTSTANDING.needsReason, true);
  assert.equal(DECISION_WORD.CONFIRM.needsReason, false);
});

test("a download keeps the name the server gave it", () => {
  assert.equal(dispositionName('attachment; filename="summer-2025-2026-selections.csv"', "x.csv"), "summer-2025-2026-selections.csv");
  // through the BFF, as saveFile's fetch reads it (F4): the API's header reaches the script, and the name is the server's, not the fallback
  const through = new Headers(bffResponseHeaders(new Headers({ "content-type": "text/csv", "content-disposition": 'attachment; filename="summer-2025-2026-report.csv"' }), new Headers({ "sec-fetch-mode": "cors" })));
  assert.equal(dispositionName(through.get("content-disposition"), "fallback.csv"), "summer-2025-2026-report.csv");
  assert.equal(dispositionName(null, "x.csv"), "x.csv");
  assert.equal(dispositionName('attachment; filename="../../etc/passwd"', "x.csv"), "..-..-etc-passwd");
});

test("a report row reads the same whichever spelling the API used; a total adds a column", () => {
  const a = reportRow({ group_code: "SCI", group_name: "Science", eligible: "10", eligible_final_year: 6, students_part_paid: 2, fees_paid: "50000.00", credits_open: 0 });
  const b = reportRow({ groupCode: "SCI", groupName: "Science", eligible: 10, eligibleFinalYear: 6, studentsPartPaid: 2, feesPaid: "50000.00", creditsOpen: 0 });
  assert.deepEqual(a, b);
  assert.equal(a.eligible, 10);
  assert.equal(a.studentsPaid, 0);                       // a figure the API left out is nothing
  assert.equal(a.feesPaid, "50000.00");
  const rows = [a, reportRow({ group_code: "ENG", group_name: "Engineering", eligible: 5, fees_paid: "20000", fees_due: "5000" })];
  assert.equal(reportTotal(rows, "eligible"), 15);
  assert.equal(reportTotal(rows, "feesPaid"), 70000);
  assert.equal(reportTotal(rows, "feesDue"), 5000);
  assert.deepEqual(camelKeys({ a_b_c: 1, d: 2 }), { aBC: 1, d: 2 });
  assert.equal(scopeLine({ office: "hod", faculty: "SCI", dept: "CSC" }), "Your office sees the department CSC only.");
  assert.equal(scopeLine({ office: "dean", faculty: "SCI", dept: null }), "Your office sees the faculty SCI only.");
  assert.equal(scopeLine({ office: "academic", faculty: null, dept: null }), null);
  assert.equal(scopeLine(null), null);
});

test("the stored values are the database's: four states, each said once", () => {
  assert.deepEqual([...VERIFICATIONS], ["PENDING_VERIFICATION", "CONFIRMED_OUTSTANDING", "NOT_OUTSTANDING", "REJECTED"]);
  assert.equal(new Set(Object.values(VERIFICATION_WORD)).size, 4);
  assert.equal(registrationStatusWord("OUTSTANDING"), "Not registered");
});

test("the sticky bar's sum is selectionCost, written out", () => {
  assert.equal(selectionFormula(4, ACCOUNT, FEE), "₦50,000 + 4 × ₦5,000 = ₦70,000");
  assert.equal(selectionFormula(4, ACCOUNT, FEE), `${feeFormula({ programme: "50000.00", perCourse: "5000.00", courses: 4 })}`);
  assert.equal(selectionFormula(2, { programmeFeeState: "PAID" }, FEE), "2 × ₦5,000 = ₦10,000");
  assert.equal(selectionFormula(0, ACCOUNT, FEE), "");
  assert.equal(selectionFormula(2, ACCOUNT, null), "");
  for (const n of [1, 2, 7, 30]) assert.equal(selectionFormula(n, { programmeFeeState: "DUE" }, FEE).endsWith(naira(selectionCost(n, { programmeFeeState: "DUE" }, FEE))), true);
});

test("the itemised charges: the server's lines, else the account's and the selected courses", () => {
  const lines = [{ kind: "PROGRAMME" as const, code: null, title: "Programme fee", amount: "50000.00", state: "PAID" }, { kind: "COURSE" as const, code: "CSC 401", title: "x", amount: "5000.00", state: "DUE", verification: "PENDING_VERIFICATION" as const }];
  assert.deepEqual(chargeLines({ summary: { ...SUMMARY, lines } }), lines);
  const built = chargeLines({ account: { ...ACCOUNT, programmeFeeState: "DUE", programmeFee: "50000" }, courses: [course("CSC 401", { status: "SELECTED" }), course("CSC 402", { status: "REGISTERED" }), course("CSC 403")] });
  assert.deepEqual(built.map((l) => [l.kind, l.code, l.state]), [["PROGRAMME", null, "DUE"], ["COURSE", "CSC 401", "DUE"], ["COURSE", "CSC 402", "PAID"]]);
  assert.deepEqual(chargeLines({}), []);
});

test("who a period is open to, as a sentence", () => {
  assert.equal(periodForSentence(["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"]), "Open to final-year and spillover students, and to students the Academic Office authorises.");
  assert.equal(periodForSentence(["FINAL_YEAR"]), "Open to final-year students.");
  assert.equal(periodForSentence(["BEYOND_DURATION"]), "Open to spillover students.");
  assert.equal(periodForSentence(["AUTHORISED"]), "Open to students the Academic Office authorises.");
  assert.equal(periodForSentence(null), "Open to final-year and spillover students, and to students the Academic Office authorises.");
});

test("V779 (B3): EVIDENCE_CHANGED on an authorised selection says the authorisation no longer stands, not that a result changed", () => {
  assert.equal(reviewReasonWord("EVIDENCE_CHANGED", "AUTHORISED"), AUTHORISATION_GONE_WORD);
  assert.equal(AUTHORISATION_GONE_WORD, "The authorisation it rested on no longer stands: decide");
  assert.equal(reviewReasonWord("EVIDENCE_CHANGED", "CARRY_OVER"), "The result this rested on changed");
  assert.equal(reviewReasonWord("EVIDENCE_CHANGED", "STUDENT_SELECTED"), "The result this rested on changed");
  assert.equal(reviewReasonWord("EVIDENCE_CHANGED"), "The result this rested on changed");
  // the other flags read the same whatever the basis
  assert.equal(reviewReasonWord("PASSED_ON_RECORD", "AUTHORISED"), "A pass is on record: decide");
  assert.equal(reviewReasonWord("ENTRY_REMOVED", "AUTHORISED"), "The course was taken off the registration: decide");
  assert.equal(reviewReasonWord(null, "AUTHORISED"), "");
});

test("V779 (B1): a programme fee credit made when the last course went reads as the programme fee, not as a decision on a course", () => {
  // the shape GET /finance/summer-fees gives: source DECISION, the PROGRAMME charge's kind, no course, no selection, the note saying how
  const b1 = { state: "OPEN" as const, settled_note: null, source: "DECISION" as const, note: "Programme fee: no Summer course remains after ZZV 401 was unselected",
    course_code: null, charge_kind: "PROGRAMME" as const, selection_state: null };
  assert.equal(isProgrammeCredit(b1), true);
  assert.equal(creditItemWord(b1), "Programme fee");
  assert.deepEqual(creditSourceWords(b1), { pill: "PROGRAMME FEE", line: "Programme fee: no Summer course remains after ZZV 401 was unselected" });
  // no note: the words still say why it is held; without the kind (an older API) a DECISION credit with no course is the programme fee
  assert.deepEqual(creditSourceWords({ ...b1, note: null }), { pill: "PROGRAMME FEE", line: "No Summer course of the student remains" });
  assert.equal(creditItemWord({ source: "DECISION", course_code: null }), "Programme fee");
  // a course's decision credit and money beyond its charges read as before
  const course = { state: "OPEN" as const, settled_note: null, source: "DECISION" as const, note: "Course ZZV 301 found not outstanding: passed in 2024/2025",
    course_code: "ZZV 301", charge_kind: "COURSE" as const, selection_state: "NOT_OUTSTANDING" as const };
  assert.equal(creditItemWord(course), "ZZV 301");
  assert.deepEqual(creditSourceWords(course), { pill: "DECISION", line: `${verificationWord("NOT_OUTSTANDING")} · Course ZZV 301 found not outstanding: passed in 2024/2025` });
  assert.deepEqual(creditSourceWords({ ...course, selection_state: null, note: null }), { pill: "DECISION", line: "Found not outstanding or rejected" });
  const beyond = { state: "OPEN" as const, settled_note: null, source: "PAYMENT" as const, note: null, course_code: null, charge_kind: null, selection_state: null };
  assert.equal(isProgrammeCredit(beyond), false);
  assert.equal(creditItemWord(beyond), "—");
  assert.deepEqual(creditSourceWords(beyond), { pill: null, line: "Payment beyond its charges" });
});

test("V779 (B2): Reopen is offered on a credit settled by hand, never on one a reinstatement or a payment correction settled", () => {
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: "Applied to the 2026/2027 Summer by voucher AV-0001" }), true);
  assert.equal(creditReopenable({ state: "REFUNDED", settled_note: "Refunded through the refund desk" }), true);
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: null }), true);
  // the note registration.summer_select writes when the student's new selection pays the programme fee again from the credit
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: "Reinstated as the programme fee: the student selected a course again in the same Summer" }), false);
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: "Moved by a payment correction: SWAP-1" }), false);
  // V796: a credit the portal applied to a course (the API names the course) is that course's paid fee: the database refuses its reopen; a Bursar's own note
  // that merely begins with the same words is only a note, and the credit it settled still reopens
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: "Applied to the course fee of ZZV 402: the student selected it in the same Summer", applied_course: "ZZV 402" }), false);
  assert.equal(creditReopenable({ state: "APPLIED", settled_note: "Applied to the course fee of ZZV 999: moved by hand to another account", applied_course: null }), true);
  assert.equal(creditReopenable({ state: "OPEN", settled_note: null }), false);
});

test("V779 (B4): the examinations desk's edit keeps the Summer's sitting in its place while it is open or released", () => {
  const summer = { semester: 3, kind: "MAIN", stream: "REGULAR" as const, state: "OPEN", sheetsReleasedAt: null };
  assert.equal(isSummerSitting(summer), true);
  assert.equal(isSummerSitting({ semester: "3", kind: "MAIN" }), true);   // the edit form's own string semester; no stream is full-time
  assert.equal(isSummerSitting({ semester: 3, kind: "RESIT", stream: "REGULAR" }), false);
  assert.equal(isSummerSitting({ semester: 3, kind: "MAIN", stream: "CCE" }), false);
  assert.equal(isSummerSitting({ semester: 2, kind: "MAIN", stream: "REGULAR" }), false);
  // the reviewer's repro: the open Summer row switched to RESIT — fixed whatever the form now holds
  assert.equal(summerSittingEdit(summer, { semester: "3", kind: "RESIT", stream: "REGULAR" }), "summer-fixed");
  assert.equal(summerSittingEdit({ ...summer, state: "CLOSED", sheetsReleasedAt: "2027-08-01T10:00:00Z" }, summer), "summer-fixed");
  // a draft Summer row moves freely (the gate holds its opening)
  assert.equal(summerSittingEdit({ ...summer, state: "DRAFT" }, { semester: "3", kind: "RESIT" }), null);
  // an open row of another sitting moved into the Summer's place is warned of; moved elsewhere it is not the Summer's concern
  const second = { semester: 2, kind: "MAIN", stream: "REGULAR" as const, state: "OPEN", sheetsReleasedAt: null };
  assert.equal(summerSittingEdit(second, { semester: "3", kind: "MAIN", stream: "REGULAR" }), "into-summer");
  assert.equal(summerSittingEdit(second, { semester: "1", kind: "MAIN", stream: "REGULAR" }), null);
  assert.equal(summerSittingEdit({ ...second, state: "DRAFT" }, { semester: "3", kind: "MAIN", stream: "REGULAR" }), null);
});

// V796: the toast after selecting says what a credit a decision held paid
test("selectedToast says what the Summer credit paid of the courses just chosen", () => {
  assert.equal(selectedToast(["ZZV 101", "ZZV 102"], 0, []), "2 courses selected — pay to register");
  assert.equal(selectedToast(["ZZV 101"], undefined, undefined), "1 course selected — pay to register");
  // everything chosen was paid and the account owes nothing: said so
  assert.equal(selectedToast(["ZZV 101"], "5000.00", ["ZZV 101"], "0"), "1 course selected and paid from your Summer credit — registered, nothing more to pay");
  // everything chosen was paid but the account still owes (a course selected earlier): never "nothing more to pay"
  assert.equal(selectedToast(["ZZV 101"], "5000.00", ["ZZV 101"], "5000.00"), "1 course selected and paid from your Summer credit — ₦5,000 is still to pay to register the rest");
  assert.equal(selectedToast(["ZZV 101", "ZZV 102", "ZZV 201"], 10000, ["ZZV 101", "ZZV 102"], 5000),
    "3 courses selected; your Summer credit paid ZZV 101, ZZV 102 — ₦5,000 is still to pay to register the rest");
  // a course the credit paid that this call did not choose (one selected earlier) is not "all paid"
  assert.equal(selectedToast(["ZZV 101"], 5000, ["ZZV 402"], 5000), "1 course selected; your Summer credit paid ZZV 402 — ₦5,000 is still to pay to register the rest");
  // the account is not in the answer: no claim about what is owed
  assert.equal(selectedToast(["ZZV 101"], 5000, ["ZZV 101"]), "1 course selected and paid from your Summer credit — registered");
});

test("V798: \"I passed this course\" is offered where the server says the student may, once, and where no pass is on record", () => {
  const paid = (o: Partial<SummerCourse> = {}) => course("ZZV 401", { status: "REGISTERED", basis: "CARRY_OVER", verification: "CONFIRMED_OUTSTANDING", evidence: "RESULT_FAILED", selectable: false, claimable: true, ...o });
  const said: SummerClaim = { course_code: "ZZV 401", claimed_at: "2026-12-06T09:00:00Z", claim_note: "I passed it in the July resit", state: "WAITING", kept_at: null, kept_reason: null };
  assert.equal(claimOffered(paid(), []), true);
  assert.equal(claimOffered(paid({ verification: "PENDING_VERIFICATION" }), undefined), true);
  // the server's word is the only one: an unpaid selection (Remove is theirs), a course whose entry is withdrawn, one already flagged, a student-selected or elective course
  assert.equal(claimOffered(paid({ claimable: false }), []), false);
  assert.equal(claimOffered(paid({ claimable: undefined }), []), false);
  assert.equal(claimOffered(paid({ status: "SELECTED", claimable: false }), []), false);
  assert.equal(claimOffered(paid({ evidence: "RESULT_PASSED" }), []), false);      // the portal already flags a pass on record
  assert.equal(claimOffered(paid(), [said]), false);                                // once for the selection
  assert.equal(claimOf([said], "ZZV 401")?.state, "WAITING");
  assert.equal(claimOf([said], "ZZV 402"), null);
  assert.equal(claimOf(undefined, "ZZV 401"), null);
});

test("V798: a refusal that says the page is stale reads the server again; the Office keeps a claim only where the database would take it", () => {
  for (const code of ["SUMMER_CLAIM_WAITING", "SUMMER_CLAIM_KEPT", "SUMMER_CLAIM_FLAGGED", "SUMMER_CLAIM_NOT_REGISTERED", "SUMMER_DECIDED", "SUMMER_NOT_SELECTED"]) assert.equal(claimRefreshOn({ code }), true, code);
  for (const code of ["SUMMER_CLAIM_NOTE", "VALIDATION", "", null, undefined]) assert.equal(claimRefreshOn({ code }), false, String(code));   // a note too short is the student's to lengthen
  assert.equal(keepOffered({ claim_open: true, evidence: "RESULT_FAILED", review_flag: "PASSED_CLAIMED" }), true);
  assert.equal(keepOffered({ claim_open: true, evidence: null, review_flag: "PASSED_CLAIMED" }), true);
  assert.equal(keepOffered({ claim_open: false, evidence: "RESULT_FAILED" }), false);                                    // nothing to answer
  assert.equal(keepOffered({ claim_open: true, evidence: "RESULT_PASSED", review_flag: "PASSED_ON_RECORD" }), false);    // a pass is on record: decide
  assert.equal(keepOffered({ claim_open: true, evidence: "RESULT_FAILED", review_flag: "ENTRY_REMOVED" }), false);       // the course is off the registration
});

test("V798: a claim is read in the student's own words by where it stands, and the Academic Office's Keep is a decision with a reason", () => {
  const k = (state: SummerClaim["state"], kept_reason: string | null = null): SummerClaim => ({ course_code: "ZZV 401", claimed_at: null, claim_note: null, state, kept_at: null, kept_reason });
  assert.match(claimWords(k("WAITING")), /Waiting for the Academic Office/);
  assert.equal(claimWords(k("KEPT", "The portal holds an F and no later pass")), "The Academic Office kept it registered: The portal holds an F and no later pass");
  assert.match(claimWords(k("DECIDED")), /decided it/);
  assert.equal(DECISION_WORD.KEEP.needsReason, true);
  assert.equal(DECISION_WORD.CONFIRM.needsReason, false);
  assert.equal(reviewReasonWord("PASSED_CLAIMED"), "The student says they passed it: keep it or decide");
  assert.equal(reviewReasonWord("PASSED_ON_RECORD"), "A pass is on record: decide");
  assert.equal(REVIEW_ACTION_WORD.PASSED_CLAIMED, "Student says they passed it");
  assert.equal(REVIEW_ACTION_WORD.CLAIM_KEPT, "Kept on the registration");
});

test("V799: a course whose pass is on record is never owed, whatever brought it into the pool, and is still selectable", () => {
  // the amber evidence stays; the page never says Outstanding of it and "My outstanding" leaves it out
  for (const basis of ["STUDENT_SELECTED", "AUTHORISED", "CARRY_OVER", "ELECTIVE"] as const) {
    assert.equal(isOwed({ evidence: "RESULT_PASSED", basis }), false, basis);
    assert.equal(courseStatusWords({ status: "OUTSTANDING", evidence: "RESULT_PASSED", basis }), null, basis);
  }
  // what is owed is as it was: a failure, a carry-over, a course the Academic Office named (its pass aside); a result awaited or none is not a debt
  assert.equal(isOwed({ evidence: "RESULT_FAILED", basis: "STUDENT_SELECTED" }), true);
  assert.equal(isOwed({ evidence: "NO_RESULT", basis: "CARRY_OVER" }), true);
  assert.equal(isOwed({ evidence: "NO_RESULT", basis: "AUTHORISED" }), true);
  assert.equal(isOwed({ evidence: null, basis: "AUTHORISED" }), true);
  assert.equal(isOwed({ evidence: "RESULT_AWAITED", basis: "STUDENT_SELECTED" }), false);
  // held, the status pill says what it is, as for any course
  assert.deepEqual(courseStatusWords({ status: "SELECTED", evidence: "RESULT_PASSED", basis: "AUTHORISED" }), ["Selected: unpaid", "warn"]);
  assert.deepEqual(courseStatusWords({ status: "REGISTERED", evidence: "RESULT_PASSED", basis: "STUDENT_SELECTED" }), ["Registered", "ok"]);
  // the picker's "My outstanding" filter and its count leave a passed course out, one the Academic Office named included; each is still selectable
  const pool = [
    course("A 1", { source: "AUTHORISED", basis: "AUTHORISED", evidence: "RESULT_PASSED" }), course("A 2", { evidence: "RESULT_FAILED" }),
    course("A 3", { evidence: "RESULT_PASSED" }), course("A 4", { source: "AUTHORISED", basis: "AUTHORISED", evidence: "NO_RESULT" }),
  ];
  assert.deepEqual(filterPool(pool, { scope: "outstanding" }).map((c) => c.course_code), ["A 2", "A 4"]);
  assert.equal(poolCounts(pool).outstanding, 2);
  assert.equal(poolCounts(pool).selectable, 4);
});

test("V799: what is said of a course chosen over a pass — to the student, and to the Academic Office", () => {
  assert.equal(PASSED_SELECTABLE_WORD, "Your results show you passed it. You may still select it.");
  assert.equal(PASSED_HELD_WORD, "Your results show a pass. The Academic Office decides whether this course stands.");
  // the picker says it of a course that can be ticked and whose results show a pass, and of no other
  assert.equal(passedSelectable(course("P 1", { evidence: "RESULT_PASSED" })), true);
  assert.equal(passedSelectable(course("P 1", { evidence: "RESULT_PASSED", selectable: false, reason: "ALREADY_SELECTED", status: "SELECTED" })), false);
  assert.equal(passedSelectable(course("P 2", { evidence: "RESULT_FAILED" })), false);
  assert.equal(passedSelectable(course("P 3", { evidence: "NO_RESULT" })), false);
  // and only where a checkbox is drawn: with registration closed or the fees not published the page cannot select, and the row does not promise it
  assert.equal(passedSelectable(course("P 1", { evidence: "RESULT_PASSED" }), true), true);
  assert.equal(passedSelectable(course("P 1", { evidence: "RESULT_PASSED" }), false), false);
  // a course held over a pass waits for the Office, until an officer has confirmed it (then the verification column says so and nothing more)
  const held = (o: Partial<SummerCourse> = {}) => course("P 4", { status: "REGISTERED", selectable: false, reason: "ALREADY_REGISTERED", evidence: "RESULT_PASSED", verification: "PENDING_VERIFICATION", ...o });
  assert.equal(passedHeld(held()), true);
  assert.equal(passedHeld(held({ status: "SELECTED", reason: "ALREADY_SELECTED" })), true);
  assert.equal(passedHeld(held({ verification: "CONFIRMED_OUTSTANDING", verified_via: "RESULTS" })), true);
  assert.equal(passedHeld(held({ verification: "CONFIRMED_OUTSTANDING", verified_via: "OFFICER" })), false);
  assert.equal(passedHeld(held({ status: "OUTSTANDING" })), false);
  assert.equal(passedHeld(held({ status: "TAKEN_OFF" })), false);
  assert.equal(passedHeld(held({ evidence: "RESULT_FAILED" })), false);
  // the sticky bar: the money consequence, before paying, in the singular and the plural; nothing when no such course is ticked
  // the money is told as it is: only a course already paid holds its fee (and the programme fee, if it was the last course) as a Summer credit; an unpaid one is simply taken off;
  // V807: either way the course may be chosen again, and the Academic Office then decides it again
  assert.equal(passedTickedLine(1), "1 course you ticked shows a pass on your record. The Academic Office decides it. If it finds it not outstanding or rejects it, the course is taken off; you may choose it again, and the Academic Office then decides it again. If you have paid for it, its fee (and the programme fee, if it was your last course) is held for you as a Summer credit; nothing is refunded automatically. An unpaid course is simply taken off.");
  assert.match(passedTickedLine(3), /^3 courses you ticked show a pass on your record\. The Academic Office decides each of them\./);
  assert.match(passedTickedLine(3), /not outstanding or rejects it, that course is taken off; you may choose it again, and the Academic Office then decides it again\. For a course you have paid for, its fee \(and the programme fee, if it was your last course\) is held for you as a Summer credit; nothing is refunded automatically\. An unpaid course is simply taken off\.$/);
  assert.equal(passedTickedLine(0), "");
  // never a carry-over: a student chose it
  for (const s of [PASSED_SELECTABLE_WORD, PASSED_HELD_WORD, passedTickedLine(1), passedTickedLine(2)]) assert.ok(!/carry-?over/i.test(s), s);
  // the Office: a label, not a flag — a selection chosen over a pass is never counted under Needs review, so it has no review reason
  assert.equal(CHOSEN_OVER_PASS_LABEL, "CHOSEN OVER A PASS");
  assert.equal(CHOSEN_OVER_PASS_TITLE, "The student chose this course although a pass is on record");
  assert.equal(CHOSEN_OVER_PASS_FLAG, "None: chosen over a pass");
  assert.equal(CHOSEN_OVER_PASS_NOTE, "The pass is in the results below. Confirm keeps the course on the registration; Not outstanding or Reject takes it off, and the student may choose it again: it then comes back to Pending verification.");
  for (const s of [passedTickedLine(1), passedTickedLine(3), CHOSEN_OVER_PASS_NOTE]) assert.ok(!/cannot choose|final/i.test(s), s);
  // the drawer's money sentence is conditioned on the course's own charge: a Summer credit is held only for a PAID course
  assert.match(chosenOverPassNote("PAID"), /^The pass is in the results below\..* It is paid: Not outstanding or Reject holds its fee \(and the programme fee, if it is the student's last course\) as a Summer credit, and nothing is refunded automatically\.$/);
  assert.match(chosenOverPassNote("DUE"), /It is unpaid: Not outstanding or Reject cancels its charge, and nothing is held\.$/);
  assert.match(chosenOverPassNote("CANCELLED"), /It holds no charge: a decision holds nothing\.$/);
  assert.match(chosenOverPassNote(null), /It holds no charge: a decision holds nothing\.$/);
  assert.ok(!/Summer credit/.test(chosenOverPassNote("DUE")) && !/Summer credit/.test(chosenOverPassNote(undefined)));
  for (const st of ["PAID", "DUE", "CANCELLED", null]) assert.ok(!/carry-?over/i.test(chosenOverPassNote(st)));
  // the Office's drawer offers Confirm over a pass only where the course was chosen over it; a pass published after the choice is decided Not outstanding or Reject
  const row: Pick<SummerSelectionRow, "selected_over_pass" | "needs_review" | "review_flag" | "evidence" | "state"> =
    { selected_over_pass: true, needs_review: false, review_flag: null, evidence: "RESULT_PASSED", state: "PENDING_VERIFICATION" };
  assert.equal(reviewReasonWord(row.review_flag), "");
  const sel = (o: Partial<typeof row>): typeof row => ({ ...row, ...o });
  assert.equal(confirmOffered(row), true);                                                                              // chosen over the pass: Confirm is allowed
  assert.equal(confirmOffered(sel({ selected_over_pass: false, needs_review: true, review_flag: "PASSED_ON_RECORD" })), false);   // paid, then the pass was published: flagged
  assert.equal(confirmOffered(sel({ selected_over_pass: false, state: "NOT_OUTSTANDING" })), false);                   // taken back for it
  assert.equal(confirmOffered(sel({ selected_over_pass: null })), false);
  assert.equal(confirmOffered(sel({ selected_over_pass: false, evidence: "RESULT_FAILED" })), true);                   // no pass on record: as ever
  assert.equal(confirmOffered(sel({ selected_over_pass: false, evidence: "NO_RESULT" })), true);
  assert.equal(confirmOffered({ selected_over_pass: false }), true);                                                    // evidence not read yet
  assert.equal(confirmOffered(sel({ evidence: "RESULT_FAILED" })), true);                                               // a stamped row whose pass was withdrawn
});

test("V799: the picker asks where a course was owed only of a course not passed, and the Office's naming of a passed course stays said", () => {
  assert.equal(originAsked(course("O 1", { evidence: "RESULT_PASSED" })), false);
  for (const evidence of ["RESULT_FAILED", "NO_RESULT", "RESULT_AWAITED", "CLEARED_BY_TRANSFER"] as const) assert.equal(originAsked(course("O 2", { evidence })), true, evidence);
  assert.equal(originAsked(course("O 3", { evidence: null })), true);
  // a course the Academic Office named that the student has passed: no Outstanding pill, not under "My outstanding", but the row still says who named it
  const named = course("N 1", { source: "AUTHORISED", basis: "AUTHORISED", evidence: "RESULT_PASSED" });
  assert.equal(courseStatusWords(named), null);
  assert.equal(isOwed(named), false);
  assert.equal(namedByOffice(named), "Named by the Academic Office");
  assert.equal(namedByOffice(named), NAMED_BY_OFFICE_WORD);
  assert.equal(namedByOffice({ ...named, source: "STRUCTURE" }), "Named by the Academic Office");            // the basis alone says it
  assert.equal(namedByOffice(course("N 2", { source: "AUTHORISED", basis: "AUTHORISED", evidence: "NO_RESULT" })), null);   // still owed: the Outstanding pill says it
  assert.equal(namedByOffice(course("N 3", { evidence: "RESULT_PASSED" })), null);                                // a course nobody named
  assert.equal(namedByOffice({ ...named, status: "SELECTED" }), null);                                           // held: the status pill and the Owed in column say it
  // the Owed in column of a passed course is not "Not stated": nothing was owed; a place stated before is kept, and the Office's naming reads as it did
  assert.equal(failedInWord({ basis: "STUDENT_SELECTED", original_session: null, original_semester: null, evidence: "RESULT_PASSED" }), "Not owed: a pass is on record");
  assert.equal(failedInWord({ basis: "STUDENT_SELECTED", original_session: null, original_semester: null, evidence: "NO_RESULT" }), "Not stated");
  assert.equal(failedInWord({ basis: "STUDENT_SELECTED", original_session: null, original_semester: null }), "Not stated");
  assert.equal(failedInWord({ basis: "STUDENT_SELECTED", original_session: "2024/2025", original_semester: 1, evidence: "RESULT_PASSED" }), "First semester, 2024/2025");
  assert.equal(failedInWord({ basis: "AUTHORISED", original_session: null, original_semester: null, evidence: "RESULT_PASSED" }), "Named by the Academic Office");
  assert.equal(failedInWord({ basis: "ELECTIVE", original_session: null, original_semester: null, evidence: "RESULT_PASSED" }), "Not owed: an elective");
});

/* ───────────────────────── V807 · a course the Academic Office decided against may be chosen again ───────────────────────── */

test("V807: a course the Academic Office rejected is said so, with that the student may choose it again where the picker offers it", () => {
  const rejected = course("ENG 203B", { status: "TAKEN_OFF", verification: "REJECTED", verified_via: "OFFICER", decision_reason: "wrong course selection", selectable: true, reason: null });
  assert.equal(decidedWord(rejected), "Rejected by the Academic Office: you may choose it again");
  assert.equal(decidedWord(rejected, true), "Rejected by the Academic Office: you may choose it again");
  // an unpaid decision is the same course, OUTSTANDING: the decision is said all the same
  const unpaid: SummerCourse = { ...rejected, status: "OUTSTANDING" };
  assert.equal(decidedWord(unpaid), "Rejected by the Academic Office: you may choose it again");
  // the course's own reason line is the Office's, and is the row's next line: the decision word never repeats it
  assert.ok(!decidedWord(rejected)?.includes("wrong course selection"));
  assert.equal(isDecided(rejected), true);
  assert.equal(chooseAgainOffered(rejected), true);
});

test("V807: a course found not outstanding is said so, by the Academic Office or from the results", () => {
  const byOffice = course("CSC 301", { verification: "NOT_OUTSTANDING", verified_via: "OFFICER", selectable: true });
  assert.equal(decidedWord(byOffice), "Found not outstanding by the Academic Office: you may choose it again");
  // verified_via is not stated of an older row: the Academic Office's word, never a claim that the results decided
  assert.equal(decidedWord({ ...byOffice, verified_via: null }), "Found not outstanding by the Academic Office: you may choose it again");
  assert.equal(decidedWord({ ...byOffice, verified_via: "AUTHORISATION" }), "Found not outstanding by the Academic Office: you may choose it again");
  // the portal's own reading of the results is not the Office's decision
  assert.equal(decidedWord({ ...byOffice, verified_via: "RESULTS" }), "Found not outstanding from your results: you may choose it again");
  assert.equal(decidedWord({ ...byOffice, verified_via: "RESULTS" }, false), "Found not outstanding from your results");
});

test("V807: without canSelect, or where the course is not selectable, the decision is still said and no tick is promised", () => {
  const rejected = course("ENG 203B", { verification: "REJECTED", selectable: true });
  // registration closed, the fees not published, or the student not eligible: the picker draws no box
  assert.equal(decidedWord(rejected, false), "Rejected by the Academic Office");
  assert.equal(chooseAgainOffered(rejected, false), false);
  // a decided course held back for another reason (its twin, a prerequisite): the decision, and no invitation
  const held = course("ENG 203B", { verification: "NOT_OUTSTANDING", selectable: false, reason: "ELECTIVE_TWIN_HELD" });
  assert.equal(decidedWord(held), "Found not outstanding by the Academic Office");
  assert.equal(chooseAgainOffered(held), false);
  assert.equal(decidedClosed(held), false);
  // the default is that the student can select
  assert.equal(decidedWord(course("X 1", { verification: "REJECTED", selectable: true })), "Rejected by the Academic Office: you may choose it again");
});

test("V807: where the database still closes a decided course its reason's own word says it, and the row says what to do", () => {
  for (const [verification, reason] of [["REJECTED", "DECIDED_REJECTED"], ["NOT_OUTSTANDING", "DECIDED_NOT_OUTSTANDING"]] as const) {
    const closed = course("OUT 1", { status: "TAKEN_OFF", verification, selectable: false, reason });
    assert.equal(decidedClosed(closed), true, reason);
    assert.equal(decidedWord(closed), null, `${reason}: the reason's word says the decision, not twice`);
    assert.equal(chooseAgainOffered(closed), false, reason);
    assert.ok(courseReasonWord(reason).endsWith("by the Academic Office"), reason);
  }
  // the word names the student's department, not the Academic Office: a course closed because the Director of ICT's removal stands is the Academic Office's to reopen (V808), at the department's request
  assert.equal(DECIDED_CLOSED_WORD, "It cannot be chosen again now. If you think this is wrong, ask your department.");
  assert.ok(!/Academic Office/.test(DECIDED_CLOSED_WORD));
  assert.ok(!/reopen|no office|nobody|no one/i.test(DECIDED_CLOSED_WORD), "the closed word never says that nobody can reopen the course (V808)");
  // a selectable course never reads closed, whatever it carries
  assert.equal(decidedClosed(course("OK 1", { verification: "REJECTED", selectable: true, reason: null })), false);
  assert.equal(decidedClosed(course("OK 2", { selectable: false, reason: "ALREADY_SELECTED" })), false);
});

/* ───────────────────────── V808 · the Academic Office reopens a course the Director of ICT took off ───────────────────────── */

test("V808: the Reopen dialog says which decided paid course the Office can reopen (the Director of ICT's removal) and which it cannot (the Summer decision's own)", () => {
  assert.equal(REOPEN_DIALOG_NOTE,
    "The selection goes back to pending verification. A paid course that the Summer decision itself (Not outstanding or Reject) took off the registration cannot be reopened here: "
    + "the student chooses it again, and it then comes back to pending verification. A course the Director of ICT had taken off the registration can be reopened here once the Office has decided it "
    + "Not outstanding or Rejected; until then it accepts only those two decisions. The student is told they may choose it again, and the fee held as a Summer credit pays it when they do; "
    + "the course then returns to the registration and the Director's removal is marked undone. A course the student's pool no longer holds is refused until the Academic Office authorises it.");
  // the sentence V807 left, which said no decided paid course can be reopened, is gone
  assert.ok(!/already decided and paid cannot be reopened/.test(REOPEN_DIALOG_NOTE));
  // it keeps the two cases apart: the cannot is said of the Summer decision's own removal only, and the can of the Director's
  const sentences = REOPEN_DIALOG_NOTE.split(". ");
  assert.equal(sentences.length, 5);
  assert.equal(sentences[0], "The selection goes back to pending verification");
  assert.match(sentences[1], /^A paid course that the Summer decision itself .* took off the registration cannot be reopened here: the student chooses it again/);
  assert.ok(!/Director/.test(sentences[1]), "the cannot is not said of the Director's removal");
  assert.match(sentences[2], /^A course the Director of ICT had taken off the registration can be reopened here once the Office has decided it Not outstanding or Rejected; until then it accepts only those two decisions$/);
  assert.ok(!/cannot/.test(sentences[2]), "the Director's removal is said reopenable, with no cannot");
  // the Reopen is said to need the decision first: an undecided course the Director took off accepts only Not outstanding or Reject
  assert.match(sentences[2], /once the Office has decided it/);
  assert.match(sentences[2], /only those two decisions/);
  const directors = sentences[3];
  // what the Office reads of the money: the held credit pays the course when the student chooses it again, and the entry returns
  assert.match(directors, /fee held as a Summer credit pays it/);
  assert.match(directors, /returns to the registration/);
  // a course the pool no longer holds is refused until the Office authorises it (said in words, never the database code)
  assert.equal(sentences[4], "A course the student's pool no longer holds is refused until the Academic Office authorises it.");
  // the same word everywhere the Office decides: the dialog's label and the notice's verb for the decision are unchanged
  assert.equal(DECISION_WORD.REOPEN.label, "Reopen");
  assert.equal(DECISION_WORD.REOPEN.done, "reopened");
  assert.equal(DECISION_WORD.REOPEN.needsReason, false);
  // never the word carry-over, and no database code in the Office's sentence
  assert.ok(!/carry-?over/i.test(REOPEN_DIALOG_NOTE));
  assert.ok(!/SUMMER_/.test(REOPEN_DIALOG_NOTE));
});

test("V808: the drawer offers Reopen on a decided course, never on a pending one or on a Director-removed course the Office has not decided", () => {
  // a decided course: Reopen, whether or not the decision still carries the flag
  assert.equal(reopenOffered({ state: "NOT_OUTSTANDING", review_flag: null }), true);
  assert.equal(reopenOffered({ state: "REJECTED", review_flag: null }), true);
  assert.equal(reopenOffered({ state: "NOT_OUTSTANDING", review_flag: "ENTRY_REMOVED" }), true);
  assert.equal(reopenOffered({ state: "REJECTED", review_flag: "ENTRY_REMOVED" }), true);
  // a pending selection has nothing to reopen, flagged or not
  assert.equal(reopenOffered({ state: "PENDING_VERIFICATION", review_flag: null }), false);
  assert.equal(reopenOffered({ state: "PENDING_VERIFICATION", review_flag: "ENTRY_REMOVED" }), false);
  // a confirmed course the Director took off accepts only Not outstanding or Reject (SUMMER_ENTRY_REMOVED): no Reopen until it is decided
  assert.equal(reopenOffered({ state: "CONFIRMED_OUTSTANDING", review_flag: "ENTRY_REMOVED" }), false);
  // a confirmed course with any other flag, or none, is reopened as ever
  assert.equal(reopenOffered({ state: "CONFIRMED_OUTSTANDING", review_flag: null }), true);
  assert.equal(reopenOffered({ state: "CONFIRMED_OUTSTANDING", review_flag: "PASSED_ON_RECORD" }), true);
  assert.equal(reopenOffered({ state: "CONFIRMED_OUTSTANDING", review_flag: "EVIDENCE_CHANGED" }), true);
});

test("V807: a course that was not decided against is never given the decision's line, whatever else it carries", () => {
  for (const verification of [null, "PENDING_VERIFICATION", "CONFIRMED_OUTSTANDING"] as const) {
    const c = course("N 1", { verification, selectable: true });
    assert.equal(decidedWord(c), null, String(verification));
    assert.equal(isDecided(c), false, String(verification));
    assert.equal(chooseAgainOffered(c), false, String(verification));
  }
  assert.equal(decidedWord(course("N 2", { verification: undefined })), null);
});

test("V807: the student may select now when the Summer is open, the fees are published and the student is eligible; the notes say so only then", () => {
  const base: MySummer = { session: "2025/2026", period: PERIOD, eligibility: eligible, courses: [course("CSC 401")], fee: FEE, account: ACCOUNT, summary: SUMMARY };
  assert.equal(canSelectNow(base), true);
  assert.equal(canSelectNow({ ...base, period: { ...PERIOD, open_now: false } }), false);
  assert.equal(canSelectNow({ ...base, period: null }), false);
  assert.equal(canSelectNow({ ...base, fee: null }), false);
  assert.equal(canSelectNow({ ...base, eligibility: { eligible: false, category: null, outstanding: 0, reason: "NOT_STUDYING" } }), false);
  assert.equal(canSelectNow({ ...base, eligibility: undefined }), false);
  // the page's note about the courses decided against says they may be chosen again only where one can be, and where the student can select
  const decided = { ...base, courses: [course("D 1", { verification: "REJECTED", selectable: true, status: "TAKEN_OFF" })] };
  assert.equal(chooseAgainNoted(decided), true);
  assert.equal(chooseAgainNoted({ ...decided, period: { ...PERIOD, open_now: false } }), false);
  assert.equal(chooseAgainNoted({ ...decided, fee: null }), false);
  assert.equal(chooseAgainNoted({ ...decided, courses: [course("D 1", { verification: "REJECTED", selectable: false, reason: "DECIDED_REJECTED" })] }), false);
  assert.equal(chooseAgainNoted({ ...decided, courses: [course("C 1", { verification: "PENDING_VERIFICATION", selectable: true })] }), false);
  assert.equal(chooseAgainNoted({ ...decided, courses: undefined }), false);
  assert.equal(CHOOSE_AGAIN_NOTE, "You may choose such a course again from the course lists below while registration is open; the Academic Office then decides it again.");
  assert.equal(CHOOSE_AGAIN_HERE_WORD, "You may choose it again in the course lists above.");
  // the note is the Academic Office's for a course the results do not show failed, whatever else the evidence says
  for (const evidence of ["NO_RESULT", "RESULT_AWAITED", "RESULT_PASSED", "CLEARED_BY_TRANSFER", null] as const) {
    assert.equal(chooseAgainNote({ ...decided, courses: [course("D 2", { verification: "REJECTED", selectable: true, evidence })] }), CHOOSE_AGAIN_NOTE, String(evidence));
  }
  assert.equal(chooseAgainNote({ ...decided, period: { ...PERIOD, open_now: false } }), null);
  assert.equal(chooseAgainNote({ ...decided, courses: undefined }), null);
});

test("V807: where the results show a decided course was failed, every sentence says the portal confirms it from the results and not that the Academic Office decides it again", () => {
  const base: MySummer = { session: "2025/2026", period: PERIOD, eligibility: eligible, fee: FEE, account: ACCOUNT, summary: SUMMARY, courses: [] };
  const failed = (code: string, o: Partial<SummerCourse> = {}) => course(code, { verification: "REJECTED", status: "TAKEN_OFF", selectable: true, evidence: "RESULT_FAILED", basis: "CARRY_OVER", ...o });
  const open = (code: string, o: Partial<SummerCourse> = {}) => course(code, { verification: "REJECTED", status: "TAKEN_OFF", selectable: true, evidence: "NO_RESULT", ...o });
  // the evidence the row carries decides who decides it again: only a failure the results show is confirmed by them
  assert.equal(decidedByResults(failed("F 1")), true);
  for (const evidence of ["NO_RESULT", "RESULT_AWAITED", "RESULT_PASSED", "CLEARED_BY_TRANSFER", null] as const) assert.equal(decidedByResults(open("O 1", { evidence })), false, String(evidence));
  assert.equal(decidedAgainBy([]), null);
  assert.equal(decidedAgainBy([failed("F 1"), failed("F 2")]), "RESULTS");
  assert.equal(decidedAgainBy([open("O 1"), open("O 2")]), "OFFICE");
  assert.equal(decidedAgainBy([failed("F 1"), open("O 1")]), "EITHER");

  // the page's note
  assert.equal(chooseAgainNote({ ...base, courses: [failed("F 1")] }), CHOOSE_AGAIN_NOTE_RESULTS);
  assert.equal(chooseAgainNote({ ...base, courses: [open("O 1")] }), CHOOSE_AGAIN_NOTE);
  assert.equal(chooseAgainNote({ ...base, courses: [failed("F 1"), open("O 1")] }), CHOOSE_AGAIN_NOTE_EITHER);
  // only a course that can be chosen counts: a failed one the database still closes does not turn the note into the results' one
  assert.equal(chooseAgainNote({ ...base, courses: [failed("F 1", { selectable: false, reason: "DECIDED_REJECTED" }), open("O 1")] }), CHOOSE_AGAIN_NOTE);
  assert.equal(chooseAgainNote({ ...base, courses: [failed("F 1", { selectable: false, reason: "DECIDED_REJECTED" })] }), null);
  assert.equal(chooseAgainNote({ ...base, courses: [failed("F 1")], fee: null }), null);
  assert.equal(CHOOSE_AGAIN_NOTE_RESULTS, "You may choose such a course again from the course lists below while registration is open. Your results show you failed it, so the portal then confirms it from your results.");
  assert.equal(CHOOSE_AGAIN_NOTE_EITHER, "You may choose such a course again from the course lists below while registration is open; it is then decided again: by your results where they show you failed it, otherwise by the Academic Office.");
  assert.ok(!/Academic Office then decides/.test(CHOOSE_AGAIN_NOTE_RESULTS));
  assert.equal(chooseAgainNoted({ ...base, courses: [failed("F 1")] }), true);

  // the picker's and the electives' intros
  assert.equal(chooseAgainIntro("course", []), "");
  assert.equal(chooseAgainIntro("elective", []), "");
  assert.equal(chooseAgainIntro("course", [open("O 1")]), " A course the Academic Office rejected or found not outstanding can be chosen again; the Academic Office then decides it again.");
  assert.equal(chooseAgainIntro("elective", [open("O 1")]), " An elective it rejected or found not outstanding can be chosen again; the Academic Office then decides it again.");
  assert.equal(chooseAgainIntro("course", [failed("F 1")]), " A course the Academic Office rejected or found not outstanding can be chosen again. Your results show you failed it, so the portal then confirms it from your results.");
  assert.equal(chooseAgainIntro("elective", [failed("F 1"), failed("F 2")]), " An elective it rejected or found not outstanding can be chosen again. Your results show you failed it, so the portal then confirms it from your results.");
  assert.equal(chooseAgainIntro("course", [failed("F 1"), open("O 1")]), " A course the Academic Office rejected or found not outstanding can be chosen again, and is then decided again: by your results where they show you failed it, otherwise by the Academic Office.");
  assert.equal(chooseAgainIntro("elective", [open("O 1"), failed("F 1")]), " An elective it rejected or found not outstanding can be chosen again, and is then decided again: by your results where they show you failed it, otherwise by the Academic Office.");
  for (const s of [chooseAgainIntro("course", [failed("F 1")]), chooseAgainIntro("elective", [failed("F 1")])]) assert.ok(!/Academic Office then decides/.test(s), s);
});

test("V807: the sticky bar says the courses ticked that were decided against go back to the Academic Office", () => {
  assert.equal(decidedTickedLine(0), "");
  assert.equal(decidedTickedLine(1), "1 course you ticked was rejected or found not outstanding before. Choosing it again sends it back to the Academic Office, which decides it again.");
  assert.equal(decidedTickedLine(3), "3 courses you ticked were rejected or found not outstanding before. Choosing them again sends them back to the Academic Office, which decides each of them again.");
  // never a promise of the outcome, never a claim about money (the credit line says that), never a carry-over
  for (const s of [decidedTickedLine(1), decidedTickedLine(2)]) assert.ok(!/confirm|registered|refund|carry-?over/i.test(s), s);
  // no course whose results show a failure: the same sentences, whatever count is given
  assert.equal(decidedTickedLine(1, 0), decidedTickedLine(1));
  assert.equal(decidedTickedLine(3, 0), decidedTickedLine(3));
  assert.equal(decidedTickedLine(2, -1), decidedTickedLine(2));
  assert.equal(decidedTickedLine(0, 3), "");
});

test("V807: the sticky bar says the courses ticked that the results show failed are confirmed by the results, and only the others go back to the Academic Office", () => {
  // every one ticked failed by the results: the Academic Office is not said to decide any
  assert.equal(decidedTickedLine(1, 1), "1 course you ticked was rejected or found not outstanding before. Your results show you failed it, so the portal confirms it from your results.");
  assert.equal(decidedTickedLine(3, 3), "3 courses you ticked were rejected or found not outstanding before. Your results show you failed them, so the portal confirms them from your results.");
  assert.equal(decidedTickedLine(2, 9), decidedTickedLine(2, 2), "a count past the number ticked is clamped");
  for (const s of [decidedTickedLine(1, 1), decidedTickedLine(3, 3)]) assert.ok(!/Academic Office/.test(s), s);
  // some of them: each said as it is
  assert.equal(decidedTickedLine(3, 1),
    "3 courses you ticked were rejected or found not outstanding before. Your results show you failed 1 of them, so the portal confirms that course from your results. Choosing the others sends them back to the Academic Office, which decides each of them again.");
  assert.equal(decidedTickedLine(3, 2),
    "3 courses you ticked were rejected or found not outstanding before. Your results show you failed 2 of them, so the portal confirms those courses from your results. Choosing the other sends it back to the Academic Office, which decides it again.");
  assert.equal(decidedTickedLine(2, 1),
    "2 courses you ticked were rejected or found not outstanding before. Your results show you failed 1 of them, so the portal confirms that course from your results. Choosing the other sends it back to the Academic Office, which decides it again.");
  // never the word carry-over, never a claim about money
  for (const s of [decidedTickedLine(1, 1), decidedTickedLine(3, 3), decidedTickedLine(3, 1), decidedTickedLine(3, 2)]) assert.ok(!/registered|refund|carry-?over/i.test(s), s);
});

test("V807: a student who holds a Summer credit and has no programme fee charged yet is told which credit can pay, never that theirs will, nor by how much", () => {
  // only a credit of a course fee or the programme fee the Academic Office took off can pay; a late payment held as a credit pays nothing, and the line does not promise
  assert.equal(creditMayPayLine({ programmeFeeState: null, credit: "55000.00" }),
    "A Summer credit of ₦55,000 is held for you. If it is the fee of a course or the programme fee that the Academic Office took off, selecting a course may use it; any other credit is not used here.");
  assert.equal(creditMayPayLine({ programmeFeeState: null, credit: 5000 }),
    "A Summer credit of ₦5,000 is held for you. If it is the fee of a course or the programme fee that the Academic Office took off, selecting a course may use it; any other credit is not used here.");
  assert.ok(!/you may owe less|will pay|pays part/i.test(creditMayPayLine({ programmeFeeState: null, credit: "5000" }) ?? ""));
  // no credit, none unapplied, or the programme fee already charged (the bar's own credit line speaks to that): nothing
  assert.equal(creditMayPayLine({ programmeFeeState: null, credit: "0" }), null);
  assert.equal(creditMayPayLine({ programmeFeeState: null, credit: null }), null);
  assert.equal(creditMayPayLine({ programmeFeeState: null }), null);
  assert.equal(creditMayPayLine({ programmeFeeState: "PAID", credit: "5000" }), null);
  assert.equal(creditMayPayLine({ programmeFeeState: "DUE", credit: "5000" }), null);
  assert.equal(creditMayPayLine(null), null);
  assert.equal(creditMayPayLine(undefined), null);
  // the sum the bar shows is the fees as charged: the credit does not move it
  assert.equal(selectionCost(1, { programmeFeeState: null }, FEE), 55000);
});

test("V807: a student whose only courses left are decided ones they may choose again is not told nothing more can be selected", () => {
  const base: MySummer = { session: "2025/2026", period: PERIOD, eligibility: eligible, fee: FEE, account: ACCOUNT, summary: SUMMARY, courses: [] };
  // as the database gave it before V807: the only course decided against was closed, so nothing was left
  const closed = { ...base, courses: [course("ENG 203B", { status: "TAKEN_OFF", verification: "REJECTED", selectable: false, reason: "DECIDED_REJECTED" })] };
  assert.equal(nextStep(closed), "Nothing more can be selected now.");
  // from V807 it is selectable: the open prompt
  const open = { ...base, courses: [course("ENG 203B", { status: "TAKEN_OFF", verification: "REJECTED", selectable: true, reason: null })] };
  assert.equal(nextStep(open), "Search your programme's courses and select the ones you believe you still owe, then pay. The Academic Office verifies each against your record.");
  // and one the database still closes (the Academic Office alone may authorise it) is still nothing more to select
  assert.equal(nextStep({ ...open, courses: [{ ...open.courses[0], selectable: false, reason: "DECIDED_REJECTED" }] }), "Nothing more can be selected now.");
});

test("V807: a decided course the student may choose again is found under All courses and counted by the filters; the pill follows the status as ever", () => {
  // a rejected paid course is taken off; an unpaid one is outstanding by the same rules as any course (a failure, a carry-over, the Office's naming)
  assert.deepEqual(courseStatusWords({ status: "TAKEN_OFF", evidence: "NO_RESULT", basis: "STUDENT_SELECTED" }), ["Taken off", "grey"]);
  assert.equal(courseStatusWords({ status: "OUTSTANDING", evidence: "NO_RESULT", basis: "STUDENT_SELECTED" }), null);
  // a decided course the student may choose again is found under All courses and counted by the filters as before
  const pool = [course("D 1", { status: "OUTSTANDING", verification: "REJECTED", selectable: true }), course("D 2", { status: "TAKEN_OFF", verification: "NOT_OUTSTANDING", selectable: true }), course("A 1")];
  assert.deepEqual(filterPool(pool, { scope: "all" }).map((c) => c.course_code), ["D 1", "D 2", "A 1"]);
  assert.deepEqual(filterPool(pool, { scope: "selected" }).map((c) => c.course_code), ["D 2"]);
  assert.deepEqual(poolCounts(pool), { total: 3, selectable: 3, outstanding: 0, selected: 0, registered: 0, decided: 2, inSelected: 1 });
});
