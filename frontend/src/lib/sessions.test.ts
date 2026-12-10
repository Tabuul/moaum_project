import { test } from "node:test";
import assert from "node:assert/strict";
import { currentSession, feeSetupSessions, FEE_SETUP_FIRST_SESSION, intakeSession, sessionByDate } from "./sessions.ts";

const row = (name: string, state: string) => ({ name, state });

test("the intake is the first planned session after the current one", () => {
  assert.equal(intakeSession([row("2026/2027", "PLANNED"), row("2025/2026", "CURRENT"), row("2024/2025", "CLOSED")]), "2026/2027");
  // a later planned session is not the intake while the next one is still to come
  assert.equal(intakeSession([row("2027/2028", "PLANNED"), row("2026/2027", "PLANNED"), row("2025/2026", "CURRENT")]), "2026/2027");
  // a planned session older than the current one is not it either
  assert.equal(intakeSession([row("2025/2026", "CURRENT"), row("2023/2024", "PLANNED")]), "2025/2026");
});

test("with nothing planned after it, the current session is the intake", () => {
  assert.equal(intakeSession([row("2025/2026", "CURRENT"), row("2024/2025", "CLOSED")]), "2025/2026");
  // no session current: the latest that is not planned stands for it
  assert.equal(intakeSession([row("2026/2027", "PLANNED"), row("2025/2026", "CLOSED")]), "2026/2027");
  assert.equal(intakeSession([row("2026/2027", "PLANNED"), row("2025/2026", "PLANNED")]), "2026/2027");
  // an empty calendar: the session the date falls in
  assert.equal(intakeSession([], new Date(2027, 9, 2)), "2027/2028");
});

test("the current session is the calendar's, and the date's only on an empty calendar", () => {
  assert.equal(currentSession([row("2026/2027", "PLANNED"), row("2025/2026", "CURRENT")]), "2025/2026");
  // between sessions: the latest one run, not a planned one
  assert.equal(currentSession([row("2026/2027", "PLANNED"), row("2025/2026", "CLOSED"), row("2024/2025", "CLOSED")]), "2025/2026");
  assert.equal(currentSession([], new Date(2028, 0, 15)), "2027/2028");
});

test("the Fee Setup lists every session from 2009/2010, not only where the calendar begins", () => {
  assert.equal(FEE_SETUP_FIRST_SESSION, "2009/2010");
  // a calendar that begins at 2018/2019 (the owner's screen): the nine sessions before it are listed, newest first, none twice
  const calendar = ["2026/2027", "2025/2026", "2024/2025", "2023/2024", "2022/2023", "2021/2022", "2020/2021", "2019/2020", "2018/2019"];
  const list = feeSetupSessions(calendar);
  assert.equal(list[0], "2026/2027");
  assert.equal(list.at(-1), "2009/2010");
  assert.equal(list.length, 18);
  assert.equal(new Set(list).size, list.length);
  assert.deepEqual(list, [...list].sort().reverse());
  for (let y = 2009; y <= 2026; y++) assert.ok(list.includes(`${y}/${y + 1}`), `${y}/${y + 1} is listed`);
});

test("the Fee Setup list keeps what the calendar holds, the session asked for, and a calendar that holds nothing", () => {
  // a planned session later than the rest is the newest; a session asked for beyond the calendar is listed too
  assert.equal(feeSetupSessions(["2026/2027", "2025/2026"], "2028/2029")[0], "2028/2029");
  assert.ok(feeSetupSessions(["2026/2027", "2025/2026"], "2028/2029").includes("2027/2028"));
  // a session before 2009/2010 that the calendar holds is not dropped, and the range does not begin there
  const early = feeSetupSessions(["2025/2026", "2005/2006"]);
  assert.ok(early.includes("2005/2006"));
  assert.ok(early.includes("2009/2010"));
  assert.ok(!early.includes("2006/2007"));
  // an empty calendar and no session asked for: the floor alone
  assert.deepEqual(feeSetupSessions([]), ["2009/2010"]);
  // a name that is not a session is kept as it is and does not stretch the range
  const odd = feeSetupSessions(["2025/2026", "2025/2027", "Summer"]);
  assert.ok(odd.includes("2025/2027") && odd.includes("Summer"));
  assert.equal(odd.filter((n) => /^\d{4}\/\d{4}$/.test(n) && Number(n.slice(5)) === Number(n.slice(0, 4)) + 1).length, 17);
});

test("a session runs from September to August", () => {
  assert.equal(sessionByDate(new Date(2026, 9, 11)), "2026/2027");
  assert.equal(sessionByDate(new Date(2026, 8, 1)), "2026/2027");
  assert.equal(sessionByDate(new Date(2026, 7, 31)), "2025/2026");
});
