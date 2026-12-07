import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_QUERY, PRESETS, RECOMMENDATION_WORD, activeFilters, applyPreset, exportHeading, levelCaption, levelFigure, levelHref, levelWord, populationBlock, populationLevels, queryString, readQueryFilters, spilloverWord, withChange, withinLimitHref, type LevelCount, type QueryOptions } from "./student-query.ts";

const OPTIONS: QueryOptions = {
  scope: { kind: "UNIVERSITY", label: "University", programmeType: null }, currentSession: "2025/2026", type: null,
  types: [{ id: "1", code: "UNDERGRADUATE", name: "Undergraduate", description: null, display_order: 10, active: true },
    { id: "2", code: "POSTGRADUATE", name: "Postgraduate", description: null, display_order: 20, active: true }],
  routes: [{ code: "UTME", name: "UTME" }], centres: [{ code: "MAIN_CAMPUS", name: "Main Campus" }], studyModes: ["FULL_TIME"], statuses: ["ACTIVE"],
  levels: [100, 400], admissionSessions: ["2025/2026"],
  programmes: [{ faculty_code: "SC", faculty: "Science", dept_code: "MTC", department: "Computer Science", programme_code: "C00023", programme: "B.Sc. Computer Science" }],
  pgAwards: [], prelimRoutes: [], jupebCombinations: [], jupebSubjects: [], sessions: ["2025/2026"], learnerSessions: [], semesters: [1, 2], fees: true, classifies: true,
};

test("the address is read back only where each value has its shape", () => {
  const f = readQueryFilters({ type: "UNDERGRADUATE", fac: "SC", level: "400", status: "ACTIVE", session: "2025/2026", sex: "X", fees: "SOMETIMES",
    jupebCombination: "not-a-uuid", entryYear: "1066", q: "  okoh  ", route: "utme; DROP" });
  assert.equal(f.type, "UNDERGRADUATE");
  assert.equal(f.fac, "SC");
  assert.equal(f.level, "400");
  assert.equal(f.session, "2025/2026");
  assert.equal(f.sex, "");
  assert.equal(f.fees, "");
  assert.equal(f.jupebCombination, "");
  assert.equal(f.entryYear, "");
  assert.equal(f.q, "okoh");
  assert.equal(f.route, "");
  assert.equal(readQueryFilters({ type: "ALL" }).type, "");
});

test("the filters round-trip through the query string, empty ones left out", () => {
  const f = { ...EMPTY_QUERY, type: "POSTGRADUATE", dept: "MTC", q: "ada obi" };
  const qs = queryString(f, { page: 2, group: undefined });
  assert.equal(qs, "type=POSTGRADUATE&dept=MTC&q=ada+obi&page=2");
  assert.deepEqual(readQueryFilters(Object.fromEntries(new URLSearchParams(qs))), f);
});

test("a change clears what depended on it: type → route … programme; faculty → department → programme", () => {
  const f = { ...EMPTY_QUERY, type: "UNDERGRADUATE", route: "UTME", fac: "SC", dept: "MTC", prog: "C00023", level: "400", status: "ACTIVE" };
  const t = withChange(f, "type", "POSTGRADUATE");
  assert.equal(t.type, "POSTGRADUATE");
  assert.equal(t.route + t.fac + t.dept + t.prog + t.level, "");
  assert.equal(t.status, "ACTIVE");
  const d = withChange(f, "fac", "MS");
  assert.equal(d.fac, "MS");
  assert.equal(d.dept + d.prog, "");
  assert.equal(d.type, "UNDERGRADUATE");
});

test("a preset only sets filters, keeping the student type and the session", () => {
  const f = { ...EMPTY_QUERY, type: "CCE", session: "2024/2025", fac: "SC", level: "300" };
  const finalYear = applyPreset(f, PRESETS.find((p) => p.key === "FINAL_YEAR")!);
  assert.deepEqual(finalYear, { ...EMPTY_QUERY, type: "CCE", session: "2024/2025", status: "CURRENT", finalYear: "YES" });
  assert.ok(PRESETS.filter((p) => p.fees).every((p) => p.filters.fees));
});

test("the applied filters read in words and head the export with the student type", () => {
  const f = { ...EMPTY_QUERY, type: "UNDERGRADUATE", fac: "SC", level: "400", status: "ACTIVE" };
  assert.deepEqual(activeFilters(f, OPTIONS).map((x) => `${x.label}: ${x.value}`), ["Programme type: Undergraduate", "Faculty: Science", "Level: 400 Level", "Status: Active"]);
  const h = exportHeading(f, OPTIONS);
  assert.equal(h.title, "STUDENT TYPE: UNDERGRADUATE");
  assert.equal(h.sub, "Faculty: Science · Level: 400 Level · Status: Active");
  assert.equal(exportHeading(EMPTY_QUERY, OPTIONS).title, "STUDENT TYPE: ALL STUDENT TYPES");
});

test("a Preliminary learner's level reads Preliminary, a JUPEB learner's a dash", () => {
  assert.equal(levelWord({ source: "REGISTER", level: 300 }), "300");
  assert.equal(levelWord({ source: "PRELIMINARY", level: null }), "Preliminary");
  assert.equal(levelWord({ source: "JUPEB", level: null }), "—");
});

test("a spillover reads SP1, SP2 or the limit reached; within the programme's length nothing", () => {
  assert.deepEqual(spilloverWord("SPILLOVER_YEAR_1"), { short: "SP1", long: "Spillover year 1 (SP1)" });
  assert.equal(spilloverWord("SPILLOVER_YEAR_2")?.short, "SP2");
  assert.equal(spilloverWord("SPILLOVER_LIMIT_REACHED")?.long, "Spillover limit reached");
  assert.equal(spilloverWord("NORMAL"), null);
  assert.equal(spilloverWord("NOT_APPLICABLE"), null);
  assert.equal(spilloverWord(null), null);
});

test("V593: the cohort engine's filters are read from the address only in their shapes and said in words", () => {
  const f = readQueryFilters({ expectedLevel: "400", levelBehind: "YES", programmeLength: "5", recommendation: "SPILLOVER_YEAR_1", completion: "OUTSTANDING_COURSES" });
  assert.deepEqual([f.expectedLevel, f.levelBehind, f.programmeLength, f.recommendation, f.completion], ["400", "YES", "5", "SPILLOVER_YEAR_1", "OUTSTANDING_COURSES"]);
  const bad = readQueryFilters({ expectedLevel: "450", levelBehind: "maybe", programmeLength: "11", recommendation: "SP3", completion: "DONE" });
  assert.deepEqual([bad.expectedLevel, bad.levelBehind, bad.programmeLength, bad.recommendation, bad.completion], ["", "", "", "", ""]);
  const words = activeFilters(f, null).map((x) => `${x.label}: ${x.value}`);
  assert.ok(words.includes("Expected level: 400 Level"));
  assert.ok(words.includes("Level on record: Below the expected level"));
  assert.ok(words.includes(`Reconciliation: ${RECOMMENDATION_WORD.SPILLOVER_YEAR_1}`));
  assert.ok(words.includes("Completion: Courses outstanding"));
  assert.match(queryString(f), /expectedLevel=400.*levelBehind=YES.*programmeLength=5.*recommendation=SPILLOVER_YEAR_1.*completion=OUTSTANDING_COURSES/);
});

const lv = (level: number, withinLimit: number, spillover: number, admitted = 0): LevelCount => ({ level, count: withinLimit + spillover, withinLimit, spillover, admitted });

test("the level cards: 100 to 400 always, 500 and 600 only where students stand at them, none where no one is at 100 to 600", () => {
  // every level the register holds is sent (the postgraduate 700 to 900 too); the cards take the programme levels only
  const all = populationLevels([lv(100, 9, 0), lv(300, 4, 0), lv(400, 5, 3), lv(500, 2, 1), lv(800, 7, 0)]);
  assert.deepEqual(all.map((l) => l.level), [100, 200, 300, 400, 500]);
  assert.deepEqual(all[1], { level: 200, count: 0, withinLimit: 0, spillover: 0, admitted: 0 });      // a level with none is a card of nought, never a gap
  assert.deepEqual(populationLevels([lv(100, 1, 0), lv(600, 1, 0)]).map((l) => l.level), [100, 200, 300, 400, 600]);
  assert.deepEqual(populationLevels([lv(200, 1, 0)]).map((l) => l.level), [100, 200, 300, 400]);
  // an office whose students stand at no programme level shows no level cards at all
  assert.deepEqual(populationLevels([lv(700, 3, 0), lv(900, 2, 1)]), []);
  assert.deepEqual(populationLevels([]), []);
  assert.deepEqual(populationLevels(undefined), []);
  assert.deepEqual(populationLevels(null), []);
});

test("a level card counts the students within the programme limit, says how many in spillover it leaves out and how many it counts are admitted and not yet matriculated", () => {
  const fmt = (v: number) => `#${v}`;
  assert.equal(levelFigure(lv(400, 8080, 8966)), 8080);          // the figure is the students within the limit, never the whole level
  assert.equal(levelFigure(lv(200, 0, 4)), 0);
  assert.equal(levelFigure(lv(100, 12, 0)), 12);
  assert.equal(levelCaption(lv(400, 8080, 8966), fmt), "Within the programme limit · #8966 in spillover, not counted");
  assert.equal(levelCaption(lv(100, 12, 0), fmt), "Within the programme limit");
  assert.equal(levelCaption(lv(200, 0, 4), fmt), "None within the programme limit · #4 in spillover, not counted");
  assert.equal(levelCaption(lv(300, 0, 0), fmt), "No students at this level");
  assert.equal(levelCaption(lv(100, 15427, 0, 6249), fmt), "Within the programme limit · #6249 admitted, not yet matriculated");
  assert.equal(levelCaption(lv(200, 9791, 362, 1), fmt), "Within the programme limit · #362 in spillover, not counted · #1 admitted, not yet matriculated");
  assert.equal(levelCaption(lv(400, 8080, 8966)), "Within the programme limit · 8,966 in spillover, not counted");   // the dashboard's own grouping of thousands
});

test("what the population card shows: by office, by data, and nothing a summary without the figures could print", () => {
  const levels = [lv(100, 9, 0), lv(400, 5, 3), lv(800, 7, 0)];
  // a University-wide, Dean or Head office: the within-limit card and the level cards, under one heading
  const open = populationBlock({ withinLimit: 21, spillover: 3, levels }, null);
  assert.equal(open?.heading, "Programme limit and level");
  assert.equal(open?.withinLimit, 21);
  assert.equal(open?.spillover, 3);
  assert.deepEqual(open?.levels.map((l) => l.level), [100, 200, 300, 400]);
  // an office of one programme type: the within-limit card only where some of its students are past the limit, never a level card for levels it does not hold
  assert.equal(populationBlock({ withinLimit: 3450, spillover: 0, levels: [lv(800, 3450, 0)] }, "POSTGRADUATE"), null);
  const pg = populationBlock({ withinLimit: 3447, spillover: 3, levels: [lv(800, 3447, 3)] }, "POSTGRADUATE");
  assert.equal(pg?.heading, "Programme limit");
  assert.equal(pg?.withinLimit, 3447);
  assert.deepEqual(pg?.levels, []);
  // an office of one type with students at the programme levels: the level cards alone while none is past the limit
  const cce = populationBlock({ withinLimit: 59, spillover: 0, levels: [lv(100, 30, 0), lv(200, 29, 0)] }, "CCE");
  assert.equal(cce?.heading, "Level");
  assert.equal(cce?.withinLimit, null);
  assert.deepEqual(cce?.levels.map((l) => l.level), [100, 200, 300, 400]);
  // a summary from an API that does not carry the figures (the page deployed first): nothing, never NaN
  assert.equal(populationBlock({}, null), null);
  assert.equal(populationBlock({ levels: undefined }, "CCE"), null);
  assert.equal(populationBlock({ withinLimit: 5 }, null), null);   // half the figures is no figure
  // nothing counted at all
  assert.equal(populationBlock({ withinLimit: 0, spillover: 0, levels: [] }, null)?.withinLimit, 0);
});

test("each population card opens the Student Query with the filters it was counted with, and the address reads back whole", () => {
  assert.equal(levelHref(400), "/student-query?level=400&status=CURRENT&spillover=NONE");   // a level card counts the students within the limit
  assert.equal(withinLimitHref(), "/student-query?status=CURRENT&spillover=NONE");
  const lvl = readQueryFilters(Object.fromEntries(new URLSearchParams(levelHref(500).split("?")[1])));
  assert.deepEqual([lvl.level, lvl.status, lvl.spillover], ["500", "CURRENT", "NONE"]);
  const within = readQueryFilters(Object.fromEntries(new URLSearchParams(withinLimitHref().split("?")[1])));
  assert.deepEqual([within.level, within.status, within.spillover], ["", "CURRENT", "NONE"]);
});
