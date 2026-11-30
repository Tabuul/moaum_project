import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_FILTER, NO_RESULT_HEADING, NO_RESULT_ON_PORTAL, OWED, STATUS_KIND, STATUS_WORD, owedCount, pickerSections, statusKind, statusWord, attemptCode, attemptWord, attemptsWords, carryOversOffMenu, carrySummary, filterRows, groupRows, historyByCourse, levelsOf, openingView, outcomeWords, RESULT_WORD, selection, tickable, type CarryRow, type HistoryRow,
  CLEARED_COURSES_WORDS, NOTHING_CARRIED_WORDS, NO_CARRY_OVER_STAFF, RESULT_KIND, nowWords, passedBeforeLastFail, resultKind, resultWord } from "./carry-over.ts";

const row = (code: string, level: number, sem: number, status: CarryRow["status"], extra: Partial<CarryRow> = {}): CarryRow => ({
  course_id: `id-${code}`, course_code: code, shown_code: code, title: `Title ${code}`, units: 3, level, course_semester: sem, both_semesters: false,
  course_group: code.startsWith("GST") ? "GST" : "OTHER", status, origin_session: null, origin_semester: null, last_grade: null, offering_id: null,
  selectable: ["OUTSTANDING", "NO_RESULT", "NO_RECORD"].includes(status), reason: "", ...extra,
});

const rows: CarryRow[] = [
  row("CSC 101", 100, 1, "OUTSTANDING", { last_grade: "F" }), row("MTH 102", 100, 2, "OUTSTANDING"), row("GST 101", 100, 1, "NO_RECORD", { units: 2 }),
  row("CSC 201", 200, 1, "CLEARED"), row("CSC 202", 200, 2, "NO_RESULT"), row("CSC 301", 300, 1, "ALREADY_REGISTERED"),
  row("CSC 302", 300, 2, "NO_RECORD", { selectable: false, reason: "Course is not offered in this semester; it runs in the second semester" }),
];

test("only outstanding shows what is owed or may be declared; all previous shows every earlier course", () => {
  assert.deepEqual(filterRows(rows, NO_FILTER).map((r) => r.course_code), ["CSC 101", "MTH 102", "GST 101", "CSC 202", "CSC 302"]);
  assert.equal(filterRows(rows, { ...NO_FILTER, view: "ALL" }).length, rows.length);
});

test("the search reads the code with or without its space, the title, the level and the semester; the filters narrow", () => {
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, view: "ALL", q: "csc2" }).map((r) => r.course_code), ["CSC 201", "CSC 202"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, view: "ALL", q: "Title MTH" }).map((r) => r.course_code), ["MTH 102"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, view: "ALL", q: "300 level" }).map((r) => r.course_code), ["CSC 301", "CSC 302"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, view: "ALL", q: "second semester" }).map((r) => r.course_code), ["MTH 102", "CSC 202", "CSC 302"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, view: "ALL", level: 100 }).map((r) => r.course_code), ["CSC 101", "MTH 102", "GST 101"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, semester: 1 }).map((r) => r.course_code), ["CSC 101", "GST 101"]);
  assert.deepEqual(filterRows(rows, { ...NO_FILTER, group: "GST" }).map((r) => r.course_code), ["GST 101"]);
});

test("the levels on offer are the student's own; the rows group by level, then by semester", () => {
  assert.deepEqual(levelsOf(rows), [100, 200, 300]);
  const g = groupRows(rows);
  assert.deepEqual(g.map((x) => x.level), [100, 200, 300]);
  assert.deepEqual(g[0].semesters.map((s) => [s.semester, s.rows.map((r) => r.course_code)]), [[1, ["CSC 101", "GST 101"]], [2, ["MTH 102"]]]);
});

test("the view opens on the outstanding ones, or on every earlier course when the record states none", () => {
  assert.equal(openingView(rows), "OUTSTANDING");
  assert.equal(openingView(rows.filter((r) => r.status !== "OUTSTANDING")), "ALL");
});

test("what is ticked adds up, and a course that cannot be added never counts", () => {
  const s = selection(rows, new Set(["id-CSC 101", "id-GST 101", "id-CSC 202", "id-CSC 201", "id-CSC 302"]));
  assert.equal(s.count, 3);
  assert.equal(s.units, 8);
  assert.deepEqual(s.byLevel, [[100, 2], [200, 1]]);
});

test("an add answered: all added, some refused, none added", () => {
  assert.equal(outcomeWords([{ courseId: "a", added: true }, { courseId: "b", added: true }, { courseId: "c", added: true }]).title, "3 carry-over courses have been added successfully.");
  assert.deepEqual(outcomeWords([{ courseId: "a", added: true }, { courseId: "b", added: true }, { courseId: "c", added: false }]),
    { title: "2 courses added successfully · 1 course could not be added", kind: "warn" });
  assert.equal(outcomeWords([{ courseId: "a", added: false }]).kind, "bad");
});

test("the carry-over summary counts, adds the units and reads the levels", () => {
  assert.deepEqual(carrySummary([{ units: 3, level: 100 }, { units: 3, level: 100 }, { units: 2, level: 200 }]), { count: 3, units: 8, byLevel: [[100, 2], [200, 1]] });
});

const history: HistoryRow[] = [
  { course_code: "CSC 301", title: "Database Systems", session: "2024/2025", semester: 1, grade: "F", result: "FAILED", owed: true },
  { course_code: "CSC 301", title: "Database Systems", session: "2025/2026", semester: 1, grade: "F", result: "FAILED", owed: true },
  { course_code: "CSC 301", title: "Database Systems", session: "2026/2027", semester: 1, grade: null, result: "REGISTERED", owed: true },
  { course_code: "MTH 302", title: "Real Analysis", session: "2024/2025", semester: 2, grade: "F", result: "FAILED", owed: false },
  { course_code: "MTH 302", title: "Real Analysis", session: "2025/2026", semester: 2, grade: "C", result: "PASSED", owed: false },
];

test("V666: a course owed once, its attempts in words — once failed, or failed again", () => {
  assert.equal(attemptsWords({ course_code: "CSC 301", title: "", units: 3, failed_in: "2024/2025 semester 1", attempts: 1, first_failed_in: "2024/2025 semester 1" }),
    "Failed in 2024/2025 semester 1");
  assert.equal(attemptsWords({ course_code: "CSC 301", title: "", units: 3, failed_in: "2025/2026 semester 1", attempts: 2, first_failed_in: "2024/2025 semester 1" }),
    "Failed 2 times: first 2024/2025 semester 1, last 2025/2026 semester 1");
  // an answer from before V666 (no attempts) reads as one failure
  assert.equal(attemptsWords({ course_code: "CSC 301", title: "", units: 3, failed_in: "2024/2025 semester 1" }), "Failed in 2024/2025 semester 1");
});

test("V666: the history by course — every attempt kept, a course owed or cleared, each attempt in words", () => {
  const g = historyByCourse(history);
  assert.deepEqual(g.map((c) => [c.course_code, c.owed, c.attempts.length]), [["CSC 301", true, 3], ["MTH 302", false, 2]]);
  assert.deepEqual(g[0].attempts.map(attemptWord), ["2024/2025 semester 1 — F", "2025/2026 semester 1 — F", "2026/2027 semester 1 — Registered, no result yet"]);
  assert.equal(attemptWord(g[1].attempts[1]), "2025/2026 semester 2 — C");
  assert.equal(RESULT_WORD.AWAITED, "Result awaited");
});

test("V771: an attempt is shown under the code it was taken under; one under the course's own code reads as before", () => {
  const taken: HistoryRow[] = [
    { course_code: "CSC 301", code_as_taken: "CMP 301", title: "Data Structures", session: "2023/2024", semester: 1, grade: "F", result: "FAILED", owed: true },
    { course_code: "CSC 301", code_as_taken: "CSC 301", title: "Database Systems", session: "2024/2025", semester: 1, grade: "F", result: "FAILED", owed: true },
    { course_code: "CSC 401 BMAS", code_as_taken: null, title: "Compilers", session: "2024/2025", semester: 2, grade: "E", result: "PASSED", owed: false },
  ];
  assert.deepEqual(taken.map(attemptCode), ["CMP 301", "CSC 301", "CSC 401"]);
  assert.deepEqual(historyByCourse(taken)[0].attempts.map(attemptWord), ["2023/2024 semester 1 as CMP 301 — F", "2024/2025 semester 1 — F"]);
  assert.equal(attemptWord(taken[2]), "2024/2025 semester 2 — E");
});

test("V771: a course's attempts sit under the course as the catalogue holds it now; each attempt keeps its own title", () => {
  const taken: HistoryRow[] = [
    { course_code: "CSC 301", code_as_taken: "CMP 301", title: "Data Structures", course_title: "Database Systems", session: "2023/2024", semester: 1, grade: "F", result: "FAILED", owed: true },
    { course_code: "CSC 301", code_as_taken: "CSC 301", title: "Database Systems", course_title: "Database Systems", session: "2024/2025", semester: 1, grade: "F", result: "FAILED", owed: true },
    // an answer from before the heading was given: the first attempt's title heads it
    { course_code: "MTH 302", title: "Real Analysis I", session: "2024/2025", semester: 2, grade: "F", result: "FAILED", owed: true },
  ];
  const g = historyByCourse(taken);
  assert.deepEqual(g.map((c) => [c.course_code, c.title]), [["CSC 301", "Database Systems"], ["MTH 302", "Real Analysis I"]]);
  assert.deepEqual(g[0].attempts.map((a) => a.title), ["Data Structures", "Database Systems"]);
});

test("V789: a carry-over a transfer cleared reads CLEARED BY TRANSFER (ok), is not owed and cannot be ticked", () => {
  assert.equal(STATUS_WORD.CLEARED_BY_TRANSFER, "CLEARED BY TRANSFER");
  assert.equal(STATUS_KIND.CLEARED_BY_TRANSFER, "ok");
  assert.ok(!OWED.includes("CLEARED_BY_TRANSFER"));
  const cleared = row("XA 101", 100, 1, "CLEARED_BY_TRANSFER", { reason: "Cleared by your transfer (TCL/2026/000014): not required in your new programme" });
  assert.equal(cleared.selectable, false);
  assert.equal(tickable(cleared), false);
  assert.deepEqual(filterRows([cleared], NO_FILTER), []);
  assert.equal(filterRows([cleared], { ...NO_FILTER, view: "ALL" }).length, 1);
});

test("V789: a course a transfer cleared carries the clearance's reference in its history; one passed since carries none", () => {
  const rows: HistoryRow[] = [
    { course_code: "XA 101", title: "Mechanics", session: "2024/2025", semester: 1, grade: "F", result: "FAILED", owed: false, cleared_by: "TCL/2026/000014" },
    { course_code: "XA 101", title: "Mechanics", session: "2025/2026", semester: 1, grade: "F", result: "FAILED", owed: false, cleared_by: "TCL/2026/000014" },
    { course_code: "MTH 302", title: "Real Analysis I", session: "2024/2025", semester: 2, grade: "F", result: "FAILED", owed: false, cleared_by: null },
    { course_code: "MTH 302", title: "Real Analysis I", session: "2025/2026", semester: 2, grade: "C", result: "PASSED", owed: false },
  ];
  const g = historyByCourse(rows);
  assert.deepEqual(g.map((c) => [c.course_code, c.owed, c.cleared_by]), [["XA 101", false, "TCL/2026/000014"], ["MTH 302", false, null]]);
  // "Cleared since" lists only what a pass cleared; the transfer's are listed apart
  assert.deepEqual(g.filter((c) => !c.owed && !c.cleared_by).map((c) => c.course_code), ["MTH 302"]);
});

test("V789 (C10): a carry-over on the draft that today's menu no longer lists is shown and counted — not one added, declared, dropped or taken off", () => {
  const e = (offeringId: string, entryType: string, extra: Record<string, unknown> = {}) => ({ offeringId, entryType, status: "REGISTERED", studentAdded: false, addedAs: null as string | null, ...extra });
  const entries = [
    e("o701", "CARRYOVER"),                                    // cleared by a transfer after it was placed (kept: ICT Support's ticket)
    e("o711", "CARRYOVER"),                                    // still owed: on the menu
    e("o720", "DEFERRED"),                                     // a deferred course no longer listed
    e("o730", "CARRYOVER", { studentAdded: true }),            // the student added it: the form lists it as its own
    e("o740", "CARRYOVER", { addedAs: "CARRY_OVER_DECLARED" }),
    e("o750", "CARRYOVER", { status: "DROPPED" }), e("o760", "CARRYOVER", { status: "WITHDRAWN" }),
    e("o770", "CURRENT"),
  ];
  assert.deepEqual(carryOversOffMenu(entries, new Set(["o711", "o770"])).map((x) => x.offeringId), ["o701", "o720"]);
  assert.deepEqual(carryOversOffMenu(null, new Set()), []);
});

/* ── V791: "Only outstanding (N)" counts the courses the record owes; those with no result on the portal are listed apart ── */

test("V791: only outstanding counts the courses the record owes, never one with no result on the portal", () => {
  assert.deepEqual(OWED, ["OUTSTANDING"]);
  assert.deepEqual(NO_RESULT_ON_PORTAL, ["NO_RESULT", "NO_RECORD"]);
  assert.equal(owedCount(rows), 2);
  // the view still lists them (under their own heading), so a student whose result is on the old portal finds them
  assert.deepEqual(filterRows(rows, NO_FILTER).map((r) => r.course_code), ["CSC 101", "MTH 102", "GST 101", "CSC 202", "CSC 302"]);
  assert.equal(owedCount(rows.filter((r) => r.status !== "OUTSTANDING")), 0);
  assert.equal(NO_RESULT_HEADING, "No result on the portal — add it only if you did not pass it");
});

test("V791: the shown rows split into the courses owed and, apart, those with no result on the portal, each grouped by level and semester", () => {
  const s = pickerSections(filterRows(rows, NO_FILTER));
  assert.deepEqual(s.main.map((g) => [g.level, g.semesters.map((x) => x.rows.map((r) => r.course_code))]), [[100, [["CSC 101"], ["MTH 102"]]]]);
  assert.deepEqual(s.noResult.map((g) => [g.level, g.semesters.map((x) => x.rows.map((r) => r.course_code))]), [[100, [["GST 101"]]], [200, [["CSC 202"]]], [300, [["CSC 302"]]]]);
  assert.equal(s.noResultCount, 3);
  // every earlier course: the cleared and registered ones stay in the main list, the no-result ones apart
  const all = pickerSections(filterRows(rows, { ...NO_FILTER, view: "ALL" }));
  assert.deepEqual(all.main.flatMap((g) => g.semesters.flatMap((x) => x.rows.map((r) => r.course_code))), ["CSC 101", "MTH 102", "CSC 201", "CSC 301"]);
  assert.equal(all.noResultCount, 3);
  assert.deepEqual(pickerSections([]), { main: [], noResult: [], noResultCount: 0 });
});

test("V791: a status the screen does not know is shown in its own words, never as another", () => {
  assert.equal(statusWord("OUTSTANDING"), "CARRY-OVER");
  assert.equal(statusWord("RETAKE_PENDING"), "RETAKE PENDING");
  assert.equal(statusKind("RETAKE_PENDING"), "grey");
  assert.equal(statusKind("CLEARED"), "ok");
});

test("V791 round 2 (Q12): a retake held for the Senate or exempted is never 'Failed' — pending is told apart from a failure", () => {
  const held: HistoryRow = { course_code: "ZHL 701", title: "Held", session: "1792/1793", semester: 1, grade: null, result: "HELD", owed: false };
  const exempted: HistoryRow = { ...held, result: "EXEMPTED" };
  assert.equal(attemptWord(held), "1792/1793 semester 1 — Held for the Senate, result pending");
  assert.equal(attemptWord(exempted), "1792/1793 semester 1 — Exempted, not a pass");
  assert.equal(resultKind("HELD"), "info");
  assert.equal(resultKind("EXEMPTED"), "grey");
  assert.notEqual(RESULT_KIND.HELD, "bad");
  assert.notEqual(RESULT_KIND.EXEMPTED, "bad");
  // a published F and an absence stay FAILED, in red
  assert.equal(resultKind("FAILED"), "bad");
  // a result this screen does not know: its own words, grey — never "Failed", never red
  assert.equal(resultWord("SOMETHING_NEW"), "Something new");
  assert.equal(resultKind("SOMETHING_NEW"), "grey");
  assert.equal(attemptWord({ ...held, result: "SOMETHING_NEW" as HistoryRow["result"] }), "1792/1793 semester 1 — Something new");
  assert.equal(resultWord(null), "—");
});

test("V791 round 2 (Q12): the export's 'Now' is the course's — a held, exempted or awaited retake of a course still owed reads 'Carry-over'", () => {
  const rows: HistoryRow[] = [
    // the course failed and owed; its retake held for the Senate (the attempt itself is not owed: carryover_history's owed is per attempt)
    { course_code: "ZHL 701", title: "Held", session: "1791/1792", semester: 1, grade: "F", result: "FAILED", owed: true },
    { course_code: "ZHL 701", title: "Held", session: "1792/1793", semester: 1, grade: null, result: "HELD", owed: false },
    { course_code: "ZHL 702", title: "Awaited", session: "1791/1792", semester: 1, grade: "F", result: "FAILED", owed: true },
    { course_code: "ZHL 702", title: "Awaited", session: "1792/1793", semester: 1, grade: null, result: "AWAITED", owed: false },
    // passed since; cleared by a transfer
    { course_code: "ZHL 703", title: "Passed", session: "1791/1792", semester: 1, grade: "F", result: "FAILED", owed: false },
    { course_code: "ZHL 703", title: "Passed", session: "1792/1793", semester: 1, grade: "C", result: "PASSED", owed: false },
    { course_code: "ZHL 704", title: "Transfer", session: "1791/1792", semester: 2, grade: "F", result: "FAILED", owed: false, cleared_by: "TCL/2026/000003" },
  ];
  const now = nowWords(rows);
  assert.deepEqual(rows.map(now), ["Carry-over", "Carry-over", "Carry-over", "Carry-over", "Cleared", "Cleared", "Cleared by transfer TCL/2026/000003"]);
  assert.deepEqual(nowWords([])(rows[0]), "Cleared");
});

test("V791 round 2 (Q19): a pass at any sitting clears the course, before or after a fail — the page never says 'a later pass'", () => {
  // the old portal's 5 + 5: a pass (A), then a fail (F) — cleared by rule A, and the page says so
  const aThenF = historyByCourse([
    { course_code: "ZPC 761", title: "Passed then failed", session: "2023/2024", semester: 1, grade: "A", result: "PASSED", owed: false },
    { course_code: "ZPC 761", title: "Passed then failed", session: "2024/2025", semester: 1, grade: "F", result: "FAILED", owed: false },
  ])[0];
  assert.equal(passedBeforeLastFail(aThenF), "Passed 2023/2024 semester 1; a later fail does not make it a carry-over again (the Academic Office reviews it)");
  // the rows may arrive in any order: the sittings decide
  assert.equal(passedBeforeLastFail({ owed: false, attempts: [...aThenF.attempts].reverse() }), passedBeforeLastFail(aThenF));
  // failed, then passed: the usual clearance, nothing more to say; F, pass, F names the pass before the last fail
  assert.equal(passedBeforeLastFail(historyByCourse(history)[1]), null);
  assert.equal(passedBeforeLastFail({ owed: false, attempts: [
    { session: "2023/2024", semester: 1, result: "FAILED" }, { session: "2023/2024", semester: 2, result: "PASSED" }, { session: "2024/2025", semester: 1, result: "FAILED" },
    { session: "2025/2026", semester: 1, result: "REGISTERED" }] }), "Passed 2023/2024 semester 2; a later fail does not make it a carry-over again (the Academic Office reviews it)");
  // a course owed, or never passed, says nothing
  assert.equal(passedBeforeLastFail(historyByCourse(history)[0]), null);
  assert.equal(passedBeforeLastFail({ owed: false, attempts: [] }), null);
  // the page's words: a pass at any sitting settles a fail, whichever came first
  for (const w of [NOTHING_CARRIED_WORDS, CLEARED_COURSES_WORDS, NO_CARRY_OVER_STAFF]) assert.doesNotMatch(w, /later pass|passed since|Failed before/, w);
  assert.match(NOTHING_CARRIED_WORDS, /A pass at any sitting, before or after the fail, settles it\./);
  assert.equal(CLEARED_COURSES_WORDS, "Passed at a sitting: no longer a carry-over");
  assert.equal(NO_CARRY_OVER_STAFF, "No carry-over: no published failure in a course not passed at any sitting.");
});
