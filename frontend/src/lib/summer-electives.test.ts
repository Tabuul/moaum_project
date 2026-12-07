import { test } from "node:test";
import assert from "node:assert/strict";
import {
  countsLine,
  BASIS_WORD, COURSE_REASON_WORD, DESK_VIEWS, ELECTIVE_GROUPS, ELECTIVE_PARAMS, OFFERED_WORD, REGISTRATION_CATEGORY_WORD, VIA_WORD,
  capLine, chooseAgainIntro, chooseAgainOffered, courseReasonWord, electiveReportRow, electiveReportTotal, electiveSections, failedInWord, filterElectives, isElective, pickFilters, ruleLevelWord, ruleScopeWord, selectionVerificationWord,
  splitPool, tceStatusWords, tceView, verificationWord,
  type SummerCourse, type SummerTce,
} from "./summer.ts";

function course(code: string, o: Partial<SummerCourse> = {}): SummerCourse {
  return {
    course_code: code, title: `${code} title`, units: 3, course_semester: 1, both_semesters: false, level: 300, programme_basis: "Core", is_gst: false, source: "STRUCTURE",
    evidence: "NO_RESULT", attempts: 0, original_session: null, original_semester: null, original_source: null, as_taken_code: null, as_taken_title: null,
    as_taken_session: null, as_taken_semester: null, as_taken_units: null, basis: "STUDENT_SELECTED", status: "OUTSTANDING", selection_id: null, verification: null,
    verified_via: null, decision_reason: null, clarification_open: false, clarification_note: null, student_note: null, selectable: true, reason: null, course_fee: "5000.00", ...o,
  };
}
const elective = (code: string, o: Partial<SummerCourse> = {}) => course(code, { source: "ELECTIVE", basis: "ELECTIVE", programme_basis: "Elective", ...o });

const TCE: SummerTce = {
  session: "2025/2026", electivesOpen: true, current: 100, tcr: 120, requirement: { units: 130, reference: "CCMAS document, page 12", curriculum: null }, remaining: 30, met: false,
  otherUnits: 3, otherCourses: 1, electiveUnits: 5, electiveCourses: 2, registeredUnits: 0, registeredElectiveUnits: 0,
  projected: 108, projectedRemaining: 22, projectedMet: false, cap: 24, unitsHeld: 8, capRemaining: 16, periodMaxUnits: null,
};

test("an elective is a course the pool offers as one or one selected as one; the pool is sorted into compulsory and elective", () => {
  assert.equal(isElective(elective("BIO 301")), true);
  assert.equal(isElective(course("BIO 401", { basis: "ELECTIVE" })), true);
  assert.equal(isElective(course("BIO 402", { source: "CARRY_OVER", basis: "CARRY_OVER" })), false);
  assert.equal(isElective(course("BIO 403")), false);
  const { compulsory, electives } = splitPool([course("A 101"), elective("E 201"), course("B 102", { source: "CARRY_OVER" }), elective("E 202", { status: "SELECTED" })]);
  assert.deepEqual(compulsory.map((c) => c.course_code), ["A 101", "B 102"]);
  assert.deepEqual(electives.map((c) => c.course_code), ["E 201", "E 202"]);
});

test("the electives still to choose are apart from the ones the student holds, each by level then code", () => {
  const { available, held } = electiveSections([
    elective("E 402", { level: 400 }), elective("E 201", { level: 200, status: "SELECTED" }), elective("E 301", { level: 300 }), elective("E 401", { level: 400, status: "REGISTERED" }),
    elective("E 300", { level: null, selectable: false, reason: "ELECTIVE_PREREQUISITE" }),
    // V807: an elective the Academic Office rejected (paid, so taken off) and the student may choose again is one still to choose; one the database still closes is held
    elective("E 203", { level: 200, status: "TAKEN_OFF", verification: "REJECTED", selectable: true, reason: null }),
    elective("E 204", { level: 200, status: "TAKEN_OFF", verification: "REJECTED", selectable: false, reason: "DECIDED_REJECTED" }),
  ]);
  assert.deepEqual(available.map((c) => c.course_code), ["E 203", "E 301", "E 402", "E 300"]);
  assert.deepEqual(held.map((c) => c.course_code), ["E 201", "E 204", "E 401"]);
});

test("V807: a taken-off elective that is selectable is offered again; one that is selected, registered, or taken off and closed is not", () => {
  const sections = (o: Partial<SummerCourse>) => electiveSections([elective("E 1", o)]);
  assert.equal(sections({ status: "TAKEN_OFF", selectable: true }).available.length, 1);
  assert.equal(sections({ status: "TAKEN_OFF", selectable: true }).held.length, 0);
  assert.equal(sections({ status: "TAKEN_OFF", selectable: false, reason: "DECIDED_NOT_OUTSTANDING" }).held.length, 1);
  assert.equal(sections({ status: "TAKEN_OFF", selectable: false, reason: "DECIDED_NOT_OUTSTANDING" }).available.length, 0);
  assert.equal(sections({ status: "SELECTED", selectable: false, reason: "ALREADY_SELECTED" }).held.length, 1);
  assert.equal(sections({ status: "REGISTERED", selectable: false, reason: "ALREADY_REGISTERED" }).held.length, 1);
  // an unpaid decided elective (OUTSTANDING) was always offered, and is still
  assert.equal(sections({ status: "OUTSTANDING", verification: "NOT_OUTSTANDING", selectable: true }).available.length, 1);
  // an elective held back for its twin or a prerequisite stays among those to choose, with its reason
  assert.equal(sections({ status: "OUTSTANDING", selectable: false, reason: "ELECTIVE_TWIN_HELD" }).available.length, 1);
});

test("V807: the electives' intro says who decides an elective again by what the results show of the electives that can be chosen again", () => {
  const decided = (code: string, o: Partial<SummerCourse> = {}) => elective(code, { status: "TAKEN_OFF", verification: "REJECTED", selectable: true, ...o });
  const intro = (cs: SummerCourse[], canSelect = true) => chooseAgainIntro("elective", electiveSections(cs).available.filter((c) => chooseAgainOffered(c, canSelect)));
  // an elective with no failure on the results: the Academic Office decides it again, as before
  assert.equal(intro([decided("E 1", { evidence: "NO_RESULT" })]), " An elective it rejected or found not outstanding can be chosen again; the Academic Office then decides it again.");
  // an elective whose results show it failed: the portal confirms it from the results, and the Academic Office is not said to decide it
  assert.equal(intro([decided("E 2", { evidence: "RESULT_FAILED" })]), " An elective it rejected or found not outstanding can be chosen again. Your results show you failed it, so the portal then confirms it from your results.");
  // one of each
  assert.equal(intro([decided("E 1"), decided("E 2", { evidence: "RESULT_FAILED" })]),
    " An elective it rejected or found not outstanding can be chosen again, and is then decided again: by your results where they show you failed it, otherwise by the Academic Office.");
  // a failed one the database still closes is held, not on offer: it changes nothing said of the others
  assert.equal(intro([decided("E 1"), decided("E 2", { evidence: "RESULT_FAILED", selectable: false, reason: "DECIDED_REJECTED" })]),
    " An elective it rejected or found not outstanding can be chosen again; the Academic Office then decides it again.");
  // nothing on offer, or the student cannot select now: nothing said
  assert.equal(intro([elective("E 3")]), "");
  assert.equal(intro([decided("E 1")], false), "");
});

test("the TCE view takes the server's figures and moves the projection with the courses ticked", () => {
  const none = tceView(TCE, []);
  assert.ok(none);
  assert.equal(none.current, 100);
  assert.equal(none.projected, 108);
  assert.equal(none.projectedRemaining, 22);
  assert.equal(none.unitsAfter, 8);
  assert.equal(none.overCap, false);
  // two electives (3 + 2) and a compulsory course (3) ticked, not yet selected
  const v = tceView(TCE, [elective("E 1", { units: 3 }), elective("E 2", { units: 2 }), course("C 1", { units: 3 })]);
  assert.ok(v);
  assert.equal(v.pickedUnits, 8);
  assert.equal(v.pickedElectiveUnits, 5);
  assert.equal(v.electiveContribution, 10);
  assert.equal(v.projected, 116);
  assert.equal(v.projectedRemaining, 14);
  assert.equal(v.projectedMet, false);
  assert.equal(v.unitsAfter, 16);
  assert.equal(v.capLeft, 8);
  assert.equal(v.overCap, false);
});

test("unticking an elective takes its units off the projection; the requirement is met once the projection reaches it", () => {
  const two = tceView(TCE, [elective("E 1", { units: 3 }), elective("E 2", { units: 2 })]);
  const one = tceView(TCE, [elective("E 1", { units: 3 })]);
  assert.ok(two && one);
  assert.equal(two.projected - one.projected, 2);
  const near = tceView({ ...TCE, projected: 128, projectedRemaining: 2 }, [elective("E 1", { units: 3 })]);
  assert.ok(near);
  assert.equal(near.projectedMet, true);
  assert.equal(near.projectedRemaining, 0);
  assert.deepEqual(tceStatusWords(near), ["Requirement met once these are passed", "ok"]);
  assert.deepEqual(tceStatusWords(tceView({ ...TCE, current: 130, met: true, remaining: 0 }, [])), ["Requirement met", "ok"]);
  assert.deepEqual(tceStatusWords(none()), ["Requirement not recorded", "grey"]);
  assert.deepEqual(tceStatusWords(tceView(TCE, [])), ["22 units still to earn", "warn"]);
  assert.deepEqual(tceStatusWords(null), ["TCE not available", "grey"]);
});

function none() {
  return tceView({ ...TCE, requirement: null, remaining: null, met: null, projectedRemaining: null, projectedMet: null }, []);
}

test("a requirement the Academic Office has not recorded is never supplied: no remainder, no met", () => {
  const v = none();
  assert.ok(v);
  assert.equal(v.recorded, false);
  assert.equal(v.requirement, null);
  assert.equal(v.remaining, null);
  assert.equal(v.met, null);
  assert.equal(v.projectedRemaining, null);
  assert.equal(v.projectedMet, null);
  assert.equal(v.projected, 108);
  const ticked = tceView({ ...TCE, requirement: null, remaining: null, met: null, projectedRemaining: null, projectedMet: null }, [elective("E 1", { units: 3 })]);
  assert.ok(ticked);
  assert.equal(ticked.projectedRemaining, null);
  assert.equal(ticked.projected, 111);
});

test("the credit-unit cap binds a call that chooses an elective and not one of owed courses alone; what is owed is kept back", () => {
  const nearCap = { ...TCE, unitsHeld: 22, capRemaining: 2 };
  const owedCourse = course("C 1", { units: 3, source: "CARRY_OVER", basis: "CARRY_OVER" });
  // a call of owed courses alone is never judged, whatever it adds up to
  const owed = tceView(nearCap, [owedCourse], [owedCourse]);
  const el = tceView(nearCap, [elective("E 1", { units: 3 })]);
  // an elective chosen beside a course still owed: the owed course's units are kept back whether or not it is ticked
  const mixed = tceView(nearCap, [owedCourse, elective("E 1", { units: 1 })], [owedCourse]);
  assert.ok(owed && el && mixed);
  assert.equal(owed.unitsAfter, 25);
  assert.equal(owed.overCap, false);
  assert.equal(el.overCap, true);
  assert.equal(mixed.overCap, true);
  assert.equal(mixed.load, 26);
  assert.equal(el.capLeft, 0);
  assert.equal(capLine(el), "At most 24 units once an elective is chosen; 22 held, 3 chosen, 0 left.");
  assert.equal(capLine(tceView({ ...TCE, cap: null, capRemaining: null }, [])), "No credit-unit maximum is stated for the Summer.");
  assert.equal(tceView({ ...TCE, cap: null, capRemaining: null }, [elective("E 1", { units: 30 })])?.overCap, false);
});

test("an elective takes only the room the courses a student owes leave; the page says it before the server does", () => {
  const owedCourse = course("C 1", { units: 3, source: "CARRY_OVER", basis: "CARRY_OVER" });
  const authorised = course("C 2", { units: 2, source: "AUTHORISED", basis: "AUTHORISED" });
  // 18 held + 3 owed + 3 elective = 24: it fits, with nothing left
  const fits = tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 3 })], [owedCourse]);
  assert.ok(fits);
  assert.equal(fits.reserved, 3);
  assert.equal(fits.load, 24);
  assert.equal(fits.overCap, false);
  assert.equal(fits.capLeft, 0);
  assert.equal(capLine(fits), "At most 24 units once an elective is chosen; 18 held, 3 kept for the courses you owe, 3 chosen, 0 left.");
  // one more unit does not
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 4 })], [owedCourse])?.overCap, true);
  // a course held back (not selectable now), already selected, or not owed keeps no room
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 6 })], [{ ...owedCourse, selectable: false }, { ...authorised, status: "SELECTED" }, course("S 1", { units: 9 })])?.overCap, false);
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 6 })], [owedCourse, authorised])?.load, 29);
  // a course of one's own choosing from the structure is judged once an elective is held, and not when none is
  assert.equal(tceView({ ...TCE, electiveCourses: 2 }, [course("S 1", { units: 20 })])?.overCap, true);
  assert.equal(tceView({ ...TCE, electiveCourses: 0 }, [course("S 1", { units: 20 })])?.overCap, false);
});

test("V807: a course the Academic Office decided against keeps no room back under the cap, and chosen again it is chosen load", () => {
  const owedCourse = course("C 1", { units: 3, source: "CARRY_OVER", basis: "CARRY_OVER" });
  const rejectedOwed = course("C 2", { units: 3, source: "CARRY_OVER", basis: "CARRY_OVER", status: "OUTSTANDING", verification: "REJECTED", selectable: true });
  const notOutstanding = course("C 3", { units: 2, source: "AUTHORISED", basis: "AUTHORISED", status: "OUTSTANDING", verification: "NOT_OUTSTANDING", selectable: true });
  // 18 held + 3 kept for the course still owed; the two decided against hold nothing back: room for a 3-unit elective (24)
  const fits = tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 3 })], [owedCourse, rejectedOwed, notOutstanding]);
  assert.ok(fits);
  assert.equal(fits.reserved, 3);
  assert.equal(fits.load, 24);
  assert.equal(fits.overCap, false);
  assert.equal(capLine(fits), "At most 24 units once an elective is chosen; 18 held, 3 kept for the courses you owe, 3 chosen, 0 left.");
  // as the page used to read them: the same pool with no decision on the two rows would keep 8 back and the elective would not fit
  const before = tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 3 })], [owedCourse, { ...rejectedOwed, verification: null }, { ...notOutstanding, verification: null }]);
  assert.ok(before);
  assert.equal(before.reserved, 8);
  assert.equal(before.overCap, true);
  // a course decided against that the student ticks again counts as chosen load, so its units are not lost from the load, and no room is kept back for it
  const ticked = tceView({ ...TCE, unitsHeld: 18 }, [rejectedOwed], [owedCourse, rejectedOwed, notOutstanding]);
  assert.ok(ticked);
  assert.equal(ticked.reserved, 3);
  assert.equal(ticked.load, 24);
  assert.equal(ticked.unitsAfter, 21);
  // a decided course the database still closes was never room kept back (it is not selectable)
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [], [{ ...rejectedOwed, selectable: false }])?.reserved, 0);
  // a course with no decision is kept back as ever, and a taken-off one never was
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [], [owedCourse])?.reserved, 3);
  assert.equal(tceView({ ...TCE, unitsHeld: 18 }, [], [{ ...rejectedOwed, status: "TAKEN_OFF" }])?.reserved, 0);
});

test("an elective is called an elective, never a carry-over or an outstanding course", () => {
  assert.equal(REGISTRATION_CATEGORY_WORD.ELECTIVE, "Elective course");
  assert.equal(BASIS_WORD.ELECTIVE, "Elective");
  assert.equal(VIA_WORD.ELECTIVE_POOL, "Allowed as an elective of your programme");
  assert.equal(failedInWord({ original_session: null, original_semester: null, basis: "ELECTIVE" }), "Not owed: an elective");
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "CONFIRMED_OUTSTANDING", verified_via: "ELECTIVE_POOL" }), "Elective – allowed by the pool");
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "CONFIRMED_OUTSTANDING", verified_via: "OFFICER" }), "Elective – confirmed by the Academic Office");
  // a line that does not say how it was confirmed (the fees panel's own lines before they carried it) never says an officer did
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "CONFIRMED_OUTSTANDING" }), "Elective – confirmed");
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "CONFIRMED_OUTSTANDING", verified_via: null }), "Elective – confirmed");
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "REJECTED", verified_via: "OFFICER" }), verificationWord("REJECTED"));
  assert.equal(selectionVerificationWord({ basis: "CARRY_OVER", verification: "CONFIRMED_OUTSTANDING", verified_via: "RESULTS" }), "Academically confirmed outstanding");
  assert.equal(selectionVerificationWord({ basis: null, verification: null }), "");
});

test("the reasons an elective is not offered now are said in words", () => {
  // V797: a course registered before whose result is not published is no reason: nothing is said (an unknown code falls through as itself)
  assert.equal(COURSE_REASON_WORD.ELECTIVE_RESULT_AWAITED, undefined);
  assert.equal(courseReasonWord("ELECTIVE_PREREQUISITE"), "A prerequisite is not yet passed");
  // V799: a pass on record refuses nothing, so the database gives no reason PASSED and no word is kept for it (a stale answer would print the raw code)
  assert.equal(COURSE_REASON_WORD.PASSED, undefined);
  assert.equal(courseReasonWord("PASSED"), "PASSED");
});

test("V799: a course whose pass is on record adds nothing to the projected TCE; it is still credit load", () => {
  const passed = course("P 1", { units: 3, evidence: "RESULT_PASSED" });
  const failed = course("F 1", { units: 3, evidence: "RESULT_FAILED" });
  const onPassed = tceView(TCE, [passed]);
  const onFailed = tceView(TCE, [failed]);
  assert.ok(onPassed && onFailed);
  assert.equal(onPassed.projected, 108);             // the server's own figure, unmoved
  assert.equal(onPassed.projectedRemaining, 22);
  assert.equal(onPassed.pickedUnits, 3);
  assert.equal(onPassed.unitsAfter, 11);             // but its units are held
  assert.equal(onFailed.projected, 111);             // a course not passed adds its units, as before
  assert.equal(onFailed.projectedRemaining, 19);
  assert.equal(onFailed.unitsAfter, 11);
  // an elective already passed, ticked beside a course failed: only the failed one moves the projection
  const both = tceView(TCE, [elective("E 1", { units: 2, evidence: "RESULT_PASSED" }), failed]);
  assert.ok(both);
  assert.equal(both.projected, 111);
  assert.equal(both.unitsAfter, 13);
  // a result awaited or none is not a pass: it moves the projection as ever
  assert.equal(tceView(TCE, [course("N 1", { units: 3, evidence: "NO_RESULT" })])?.projected, 111);
  assert.equal(tceView(TCE, [course("N 2", { units: 3, evidence: "RESULT_AWAITED" })])?.projected, 111);
});

test("V799: the Selected electives figure leaves out an elective ticked whose pass is on record, as the projection does", () => {
  // TCE holds 5 elective units; a passed elective of 3 ticked adds nothing to either the figure or the projection
  const passed = tceView(TCE, [elective("E 1", { units: 3, evidence: "RESULT_PASSED" })]);
  assert.ok(passed);
  assert.equal(passed.projected, 108);
  assert.equal(passed.pickedElectiveUnits, 0);
  assert.equal(passed.electiveContribution, 5);
  assert.equal(passed.pickedUnits, 3);                // still a course chosen: its units are credit load
  assert.equal(passed.unitsAfter, 11);
  assert.equal(passed.passedUnits, 3);
  // beside an elective not passed: only that one is added, to the figure and to the projection alike
  const both = tceView(TCE, [elective("E 1", { units: 3, evidence: "RESULT_PASSED" }), elective("E 2", { units: 2, evidence: "NO_RESULT" })]);
  assert.ok(both);
  assert.equal(both.pickedElectiveUnits, 2);
  assert.equal(both.electiveContribution, 7);
  assert.equal(both.projected, 110);
  assert.equal(both.passedUnits, 3);
  // an elective whose result is awaited, or none, is added as ever; nothing passed means nothing left out
  const plain = tceView(TCE, [elective("E 3", { units: 3, evidence: "RESULT_AWAITED" }), elective("E 4", { units: 2, evidence: "NO_RESULT" })]);
  assert.ok(plain);
  assert.equal(plain.pickedElectiveUnits, 5);
  assert.equal(plain.electiveContribution, 10);
  assert.equal(plain.passedUnits, 0);
  // a passed course held (the server's own figure) is left out of the projection and said apart
  const held = tceView({ ...TCE, passedHeldUnits: 3 }, [elective("E 5", { units: 2, evidence: "RESULT_PASSED" })]);
  assert.ok(held);
  assert.equal(held.passedUnits, 5);
  assert.equal(tceView({ ...TCE }, [])?.passedUnits, 0);
});

test("V799: a course the Academic Office named that the student has passed keeps no room back under the cap", () => {
  const owedAuth = course("C 2", { units: 2, source: "AUTHORISED", basis: "AUTHORISED", evidence: "NO_RESULT" });
  const passedAuth = course("C 3", { units: 3, source: "AUTHORISED", basis: "AUTHORISED", evidence: "RESULT_PASSED" });
  // 18 held + 2 kept for the one still owed + 3 elective = 23: it fits under 24 (the passed one holds nothing back)
  const fits = tceView({ ...TCE, unitsHeld: 18 }, [elective("E 1", { units: 3 })], [owedAuth, passedAuth]);
  assert.ok(fits);
  assert.equal(fits.reserved, 2);
  assert.equal(fits.load, 23);
  assert.equal(fits.overCap, false);
  assert.equal(capLine(fits), "At most 24 units once an elective is chosen; 18 held, 2 kept for the courses you owe, 3 chosen, 1 left.");
  // ticked, the passed one is a course chosen, not owed: its units count in the load, never in the room kept back
  const ticked = tceView({ ...TCE, unitsHeld: 18 }, [passedAuth], [owedAuth, passedAuth]);
  assert.ok(ticked);
  assert.equal(ticked.reserved, 2);
  assert.equal(ticked.load, 23);
  assert.equal(ticked.projected, 108);
  // an authorised course still owed is kept back and, ticked, is not counted twice
  const owedTicked = tceView({ ...TCE, unitsHeld: 18 }, [owedAuth], [owedAuth, passedAuth]);
  assert.ok(owedTicked);
  assert.equal(owedTicked.reserved, 2);
  assert.equal(owedTicked.load, 20);
  assert.equal(owedTicked.projected, 110);
});

test("the desk has an Electives view between Reports and Courses; the elective report may be grouped by course; its filters are the unit's", () => {
  const ids = DESK_VIEWS.map((v) => v.id);
  assert.deepEqual(ids, ["review", "students", "reports", "electives", "courses", "period"]);
  assert.equal(DESK_VIEWS.find((v) => v.id === "electives")?.label, "Electives");
  assert.ok((ELECTIVE_GROUPS as readonly string[]).includes("COURSE"));
  assert.deepEqual([...ELECTIVE_PARAMS], ["faculty", "dept", "programme", "level"]);
  // a filter the API does not take is dropped, as everywhere on the desk
  assert.deepEqual(pickFilters({ faculty: "SCI", level: "400", programme: "C 1; DROP", group: "COURSE" }, ELECTIVE_PARAMS), { faculty: "SCI", level: "400" });
  assert.deepEqual(pickFilters({ basis: "ELECTIVE" }, ["basis"]), { basis: "ELECTIVE" });
  assert.deepEqual(pickFilters({ basis: "SOMETHING" }, ["basis"]), {});
});

test("a rule says who it is for and at what level; a programme's elective says whether the Summer offers it", () => {
  assert.equal(ruleScopeWord({ scope: "UNIVERSITY", scope_code: null, scope_name: null }), "The whole University");
  assert.equal(ruleScopeWord({ scope: "PROGRAMME", scope_code: "C1", scope_name: "B.Sc. Biology" }), "Programme B.Sc. Biology");
  assert.equal(ruleScopeWord({ scope: "DEPARTMENT", scope_code: "BIO", scope_name: null }), "Department BIO");
  assert.equal(ruleScopeWord({ scope: "FACULTY", scope_code: "SCI", scope_name: "Science" }), "Faculty Science");
  assert.equal(ruleLevelWord(null), "Every level");
  assert.equal(ruleLevelWord(400), "400 Level");
  assert.equal(OFFERED_WORD.AVAILABLE[0], "Available");
  assert.equal(OFFERED_WORD.DENIED[1], "bad");
});

test("the elective report row reads in camelCase with every count a number, and its totals add up", () => {
  const a = electiveReportRow({ group_code: "400", group_name: "400 Level", students_selecting: "2", students_electives: 2, students_other: 1, elective_courses: 3, elective_units: 8, elective_registered_courses: 1,
    elective_registered_units: 3, elective_fees_paid: "5000.00", elective_fees_due: "10000.00", other_courses: 2, other_units: 6, other_registered_courses: 2, other_registered_units: 6, other_fees_paid: "10000.00", other_fees_due: 0 });
  const b = electiveReportRow({ group_code: "300", group_name: "300 Level", students_selecting: 1, students_electives: 1, elective_courses: 1, elective_units: 2 });
  assert.equal(a.studentsSelecting, 2);
  assert.equal(b.studentsOther, 0);
  assert.equal(b.electiveFeesPaid, 0);
  assert.equal(electiveReportTotal([a, b], "electiveUnits"), 10);
  assert.equal(electiveReportTotal([a, b], "studentsSelecting"), 3);
  assert.equal(electiveReportTotal([a, b], "electiveFeesPaid"), 5000);
  assert.equal(electiveReportTotal([a, b], "otherFeesPaid"), 10000);
});

/** what the API sends: a null is left out, so the object has no such key */
function asTheApiSends(t: SummerTce): SummerTce {
  return JSON.parse(JSON.stringify(t, (_k, v) => (v === null ? undefined : v))) as SummerTce;
}

test("a requirement the Academic Office has not recorded arrives with no key at all, and nothing reads as undefined or NaN", () => {
  const sent = asTheApiSends({ ...TCE, requirement: null, remaining: null, met: null, projectedRemaining: null, projectedMet: null, cap: null, capRemaining: null, periodMaxUnits: null });
  for (const k of ["requirement", "remaining", "met", "projectedRemaining", "projectedMet", "cap", "capRemaining", "periodMaxUnits"]) assert.equal(k in sent, false, k);
  const v = tceView(sent, [elective("E 1", { units: 3 })]);
  assert.ok(v);
  assert.equal(v.recorded, false);
  assert.equal(v.requirement, null);
  assert.equal(v.remaining, null);
  assert.equal(v.met, null);
  assert.equal(v.projectedRemaining, null);
  assert.equal(v.projectedMet, null);
  assert.equal(v.cap, null);
  assert.equal(v.capLeft, null);
  assert.equal(v.overCap, false);
  assert.equal(v.projected, 111);
  assert.equal(capLine(v), "No credit-unit maximum is stated for the Summer.");
  assert.deepEqual(tceStatusWords(v), ["Requirement not recorded", "grey"]);
  for (const x of Object.values(v)) assert.ok(x === null || typeof x === "number" || typeof x === "boolean" || typeof x === "string", String(x));
  assert.ok(!Object.values(v).some((x) => typeof x === "number" && Number.isNaN(x)));
});

test("the picker's search, level and semester narrow the electives, and never hide an elective that has no level of its own", () => {
  const list = [elective("E 201", { level: 200, course_semester: 1 }), elective("E 301", { level: 300, course_semester: 2 }), elective("E 999", { level: null, course_semester: 1 })];
  assert.deepEqual(filterElectives(list, { q: "", level: "all", semester: "all" }).map((c) => c.course_code), ["E 201", "E 301", "E 999"]);
  assert.deepEqual(filterElectives(list, { level: 300 }).map((c) => c.course_code), ["E 301", "E 999"]);
  assert.deepEqual(filterElectives(list, { semester: 1 }).map((c) => c.course_code), ["E 201", "E 999"]);
  assert.deepEqual(filterElectives(list, { q: "e301" }).map((c) => c.course_code), ["E 301"]);
  assert.deepEqual(filterElectives(list, { q: "nothing like this" }), []);
});

test("the counts line says the electives apart from the courses the results confirm", () => {
  const base = { selected: 2, pending: 0, confirmed: 1, notOutstanding: 0, rejected: 0, clarifications: 0, registered: 0, units: 5, unitsRegistered: 0, due: 10000, paid: 0 };
  assert.equal(countsLine({ ...base, electives: 1 }), "Selected 2 · pending verification 0 · confirmed 1 · electives 1 · not outstanding or rejected 0 · registered 0 · units 5 · payable ₦10,000");
  // a summary with none (an older answer, or a student who holds none) says nothing of electives
  assert.equal(countsLine({ ...base, electives: 0 }), countsLine(base));
  assert.ok(!countsLine(base).includes("electives"));
});

test("an elective held by the Academic Office's decision or by a twin is said in words", () => {
  assert.equal(courseReasonWord("ELECTIVE_TWIN_HELD"), "Its twin code is already in your Summer selection");
  assert.equal(selectionVerificationWord({ basis: "ELECTIVE", verification: "NOT_OUTSTANDING", verified_via: "OFFICER" }), verificationWord("NOT_OUTSTANDING"));
});
