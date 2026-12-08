import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CANDIDATE_FILTER, MEMBER_FIGURES, MEMBER_SHEET_HEADERS, NO_MEMBER_FILTER, admissionYearOf, blockedLine, calendarBody, calendarChanged, calendarCleared,
  calendarDates, candidateQuery, changeLine, countBy, describeJson, feesWords, figureLabel, initialTicks, isFigure, isSessionName, levelsOf,
  mayMove, maySetMbbsSession, mayWrite, memberEventWords, memberFilterFrom, memberFilterMeta, memberQuery, memberSheet, nextSession, optionWhyWords,
  projectedGraduation, promoteSummary, reasonOk, sessionBadge, storedSession, unwrapJson, whyWords, type MemberRow,
} from "./mbbs-cohorts.ts";

const params = (o: Record<string, string>) => (k: string) => o[k] ?? null;

test("every figure of the dashboard is a member filter the API knows, each with its words", () => {
  // MbbsCohortController.MEMBER_FILTERS
  const api = ["all", "studying", "inactive", "graduated", "outOfStep", "registered", "notRegistered", "resultsAwaited", "professionalAwaited", "paid", "partPaid",
    "notPaid", "pending", "noCharge", "notStated"];
  assert.deepEqual(MEMBER_FIGURES.map((f) => f.id), api);
  assert.equal(isFigure("pending"), true);
  assert.equal(isFigure("unpaid"), false);
  assert.equal(isFigure(null), false);
  assert.equal(figureLabel("pending"), "Payment pending at the gateway");
  assert.equal(figureLabel("nothing"), "Every member");
});

test("the member filter is read from the address and written back without the blanks", () => {
  const f = memberFilterFrom(params({ show: "notPaid", level: "300", session: "2024/2025", sex: "F", q: " ada " }));
  assert.deepEqual(f, { show: "notPaid", level: "300", session: "2024/2025", sex: "F", status: "", q: "ada" });
  assert.equal(memberQuery(f), "show=notPaid&level=300&session=2024%2F2025&sex=F&q=ada");
  assert.equal(memberQuery(NO_MEMBER_FILTER), "");
  // an unknown figure is every member; a level that is not one is dropped
  assert.deepEqual(memberFilterFrom(params({ show: "owing", level: "3OO" })), NO_MEMBER_FILTER);
  assert.deepEqual(memberFilterMeta(f), [["Figure", "School fees not paid"], ["Level", "300 Level"], ["Academic session", "2024/2025"], ["Sex", "Female"], ["Search", "ada"]]);
});

test("the picker opens on the studying students in no cohort, and its query carries the programme, the filters and the page", () => {
  assert.equal(candidateQuery("MBBS", DEFAULT_CANDIDATE_FILTER), "programme=MBBS&status=STUDYING&cohort=NONE");
  assert.equal(candidateQuery("MBBS", { ...DEFAULT_CANDIDATE_FILTER, cohort: "ANY", level: "200", matric: " MOAU/MED " }, { limit: 50, offset: 100 }),
    "programme=MBBS&level=200&status=STUDYING&matric=MOAU%2FMED&limit=50&offset=100");
  assert.equal(candidateQuery(null, { ...DEFAULT_CANDIDATE_FILTER, status: "", cohort: "" }, { limit: 50, offset: -5 }), "limit=50&offset=0");
});

test("sessions are YYYY/YYYY with the next year second; the next one, the admission year and the projected graduation follow", () => {
  assert.equal(isSessionName("2024/2025"), true);
  assert.equal(isSessionName("2024/2026"), false);
  assert.equal(isSessionName("2024-2025"), false);
  assert.equal(nextSession("2024/2025"), "2025/2026");
  assert.equal(nextSession("soon"), null);
  assert.equal(admissionYearOf("2021/2022"), 2021);
  assert.equal(admissionYearOf(""), null);
  assert.equal(projectedGraduation(2021, 600), 2027);
  assert.equal(projectedGraduation(2021, null), 2027);
  assert.equal(projectedGraduation(null, 600), null);
});

test("a cohort's levels run from 100 to its final one, never short of the level it stands at", () => {
  assert.deepEqual(levelsOf({ admission_year: 2021, projected_graduation_year: 2027, level: 300 }), [100, 200, 300, 400, 500, 600]);
  assert.deepEqual(levelsOf({ admission_year: 2021, projected_graduation_year: null, level: 100 }), [100, 200, 300, 400, 500, 600]);
  assert.deepEqual(levelsOf({ admission_year: 2021, projected_graduation_year: 2023, level: 400 }), [100, 200, 300, 400]);
});

test("the MBBS session's expected value is the stored one: a session of its own, or UNIVERSITY", () => {
  assert.equal(storedSession(true, "2024/2025"), "2024/2025");
  assert.equal(storedSession(false, "2025/2026"), "UNIVERSITY");
});

test("a cohort's session badge: following the MBBS session first, then its own, then the University's", () => {
  assert.deepEqual(sessionBadge({ follows_mbbs_session: true, own_session: false }), { label: "follows MBBS", kind: "info" });
  assert.deepEqual(sessionBadge({ follows_mbbs_session: true, own_session: true }), { label: "follows MBBS", kind: "info" });
  assert.deepEqual(sessionBadge({ follows_mbbs_session: false, own_session: true }), { label: "own", kind: "warn" });
  assert.deepEqual(sessionBadge({ follows_mbbs_session: false, own_session: false }), { label: "University's", kind: "grey" });
});

test("who may act: WRITE does everything, MEMBERS moves students, READ nothing; the MBBS session is the setters' alone", () => {
  assert.deepEqual([mayWrite("WRITE"), mayWrite("MEMBERS"), mayWrite("READ"), mayWrite(null)], [true, false, false, false]);
  assert.deepEqual([mayMove("WRITE"), mayMove("MEMBERS"), mayMove("READ"), mayMove(null)], [true, true, false, false]);
  assert.equal(maySetMbbsSession("WRITE", "provost"), true);
  assert.equal(maySetMbbsSession("WRITE", "facultyofficer"), false);
  assert.equal(maySetMbbsSession("READ", "super"), false);
});

test("every refusal the previews give has words, and an unknown one is still readable", () => {
  for (const w of ["NO_STUDENT", "DUPLICATE_RECORD", "NOT_THE_PROGRAMME", "LEVEL_NOT_YOURS", "IN_ANOTHER_COHORT", "NOT_COLLEGE_PROGRAMME", "OWN_CALENDAR",
    "NOT_STUDYING", "NO_ENTRY_SESSION", "NOT_APPROVED", "BEFORE_ENTRY", "TOO_FAR_BEHIND", "BEHIND_YOUR_REGISTRATION", "LEVEL_REGISTERED_ELSEWHERE",
    "REGISTERED_AT_ANOTHER_LEVEL", "HELD"]) {
    assert.ok(whyWords(w) && !whyWords(w).includes("_"), w);
  }
  assert.equal(whyWords("SOMETHING_NEW"), "something new");
  assert.equal(whyWords(null), "");
  assert.equal(optionWhyWords("TOO_FAR_BEHIND"), "further behind the University than the allowance");
  assert.equal(blockedLine({ BEFORE_ENTRY: 2, HELD: 0, REGISTERED_AT_ANOTHER_LEVEL: 1 }), "2 before their entry session; 1 the session holds their registration of another level");
  assert.equal(blockedLine(null), "");
});

test("a payment pending at the gateway is said apart and never as unpaid", () => {
  assert.equal(feesWords("PAID", false), "Paid");
  assert.equal(feesWords("NOT_PAID", true), "Not paid · payment pending at the gateway");
  assert.equal(feesWords("NOT_STATED", false), "Not stated");
  assert.equal(feesWords(null, true), "payment pending at the gateway");
  assert.equal(feesWords(null, false), "—");
});

test("the promotion ticks the Board's PROMOTE only; NO_DECISION stays unticked, HELD is never moved", () => {
  const rows = [
    { student_id: "a", outcome: "PROMOTE", tick: true, tickable: true },
    { student_id: "b", outcome: "NO_DECISION", tick: false, tickable: true },
    { student_id: "c", outcome: "HELD", tick: false, tickable: false },
    { student_id: "d", outcome: "AT_TARGET", tick: false, tickable: false },
    { student_id: "e", outcome: "NOT_STUDYING", tick: false, tickable: false },
  ];
  const t = initialTicks(rows);
  assert.deepEqual([...t], ["a"]);
  assert.deepEqual(promoteSummary(rows, t), { up: 1, stay: 2, untouched: 2 });
  // ticking a held student changes nothing: it is not tickable
  assert.deepEqual(promoteSummary(rows, new Set(["a", "b", "c"])), { up: 2, stay: 1, untouched: 2 });
});

test("a jsonb column is read whether the API sends the driver's wrapper, a string or the value", () => {
  assert.deepEqual(unwrapJson({ type: "jsonb", value: "{\"session\":\"UNIVERSITY\"}", null: false }), { session: "UNIVERSITY" });
  assert.deepEqual(unwrapJson("{\"a\":1}"), { a: 1 });
  assert.deepEqual(unwrapJson({ a: 1 }), { a: 1 });
  assert.equal(unwrapJson({ type: "jsonb", value: null }), null);
  assert.equal(unwrapJson(null), null);
  assert.equal(unwrapJson("plain"), "plain");
});

test("an act's before, after and counts read as words", () => {
  assert.equal(describeJson({ type: "jsonb", value: "{\"session\":\"UNIVERSITY\",\"followsMbbsSession\":true}" }), "Session: the University's · Follows the MBBS session: yes");
  assert.equal(describeJson({ asked: 3, joined: 2, refused: 1, refusedList: [], blockedWhy: {} }), "Asked: 3 · Joined: 2 · Refused: 1");
  assert.equal(describeJson({ moved: 4, blocked: 1, blockedWhy: { BEFORE_ENTRY: 1 } }), "Moved: 4 · Blocked: 1 · Why: 1 before their entry session");
  assert.equal(changeLine({ name: "A", level: 100, code: "X" }, { name: "B", level: 100, code: "X" }), "Name: A → B");
  // V813: a roll-over's act — the members behind the cohort it moved in words, and the status it did not change left out
  assert.equal(describeJson({ held: 0, moved: 1, behindMoved: 1 }), "Held: 0 · Moved: 1 · Moved on from behind the cohort: 1");
  assert.equal(changeLine({ session: "9842/9843", status: "ARCHIVED" }, { session: "9843/9844", status: "ARCHIVED" }), "Session: 9842/9843 → 9843/9844");
  assert.equal(changeLine(null, { session: "2024/2025" }), "Session: 2024/2025");
  assert.equal(changeLine({ level: 200 }, null), "Level: 200");
  assert.equal(describeJson(null), "");
});

test("a semester's dates: blank is none, all blank goes back to the College Calendar, and the body names each date", () => {
  const row = { starts_on: "2025-01-06", ends_on: null, registration_opens: "2025-01-06T00:00:00", registration_closes: null, exams_from: null, exams_to: null,
    results_from: null, results_to: null };
  const d = calendarDates(row);
  assert.equal(d.registration_opens, "2025-01-06");
  assert.equal(d.ends_on, "");
  assert.equal(calendarChanged(row, d), false);
  assert.equal(calendarChanged(row, { ...d, ends_on: "2025-05-30" }), true);
  const body = calendarBody("2024/2025", 2, { ...d, registration_closes: "2025-02-01" }, "  Dates agreed by the Board  ");
  assert.deepEqual(body, { session: "2024/2025", ordinal: 2, startsOn: "2025-01-06", endsOn: null, registrationOpens: "2025-01-06", registrationCloses: "2025-02-01",
    examsFrom: null, examsTo: null, resultsFrom: null, resultsTo: null, reason: "Dates agreed by the Board" });
  assert.equal(calendarCleared(calendarDates({})), true);
  assert.equal(calendarCleared(d), false);
});

test("the member sheet keeps numbers as numbers and one column a header", () => {
  const r: MemberRow = {
    batch_id: "b", batch_code: "MBBS-21", batch_name: "MBBS 2021", batch_level: 300, student_id: "s", matric_no: "MOAU/MED/21/001", admission_no: null,
    jamb_reg_no: null, name: "ADE, Ola", sex: "F", level: 300, status: "ACTIVE", entry_session: "2021/2022", admission_year: 2021, session: "2024/2025",
    own_session: true, in_step: true, joined_at: "2026-12-08T10:00:00Z", studying: true, graduated: false, registered: false, results_awaited: 2,
    professional_awaited: false, fees: "PART_PAID", fees_pending: true,
  };
  const [row] = memberSheet([r]);
  assert.equal(row.length, MEMBER_SHEET_HEADERS.length);
  assert.equal(row[0], "MBBS 2021 (MBBS-21)");
  assert.equal(row[5], 300);
  assert.equal(row[8], 2021);
  assert.equal(row[13], 2);
  assert.equal(row[15], "Part paid · payment pending at the gateway");
  assert.equal(row[16], "2026-12-08");
  const [gone] = memberSheet([{ ...r, studying: false, status: "GRADUATED", fees: null, fees_pending: false, results_awaited: null }]);
  assert.deepEqual([gone[6], gone[12], gone[13], gone[15]], ["Graduated", "—", null, "—"]);
});

test("a transfer reads in or out from the cohort's side; the reason is ten characters or more; counts follow the list", () => {
  assert.equal(memberEventWords("TRANSFERRED", "x", "x", "y"), "Transferred out");
  assert.equal(memberEventWords("TRANSFERRED", "y", "x", "y"), "Transferred in");
  assert.equal(memberEventWords("SYNCED", "x", "x", "x"), "Brought to the cohort's session");
  assert.equal(reasonOk("too short"), false);
  assert.equal(reasonOk("  long enough  "), true);
  assert.deepEqual(countBy([{ o: "JOIN" }, { o: "REFUSED" }, { o: "JOIN" }], (r) => r.o), { JOIN: 2, REFUSED: 1 });
});
