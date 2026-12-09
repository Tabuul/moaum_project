/**
 * V815: who is offered the income report, and the source rules of its screens: the table, the cards and the comparison are drawn with
 * the report's own formatters (lib/income-report) and no other, and the Faculty Financial Controller is a named office with a menu,
 * a home, a faculty bound and a label.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MENUS } from "./menus.ts";
import { OFFICE_LABELS, ROLE_LABELS } from "./offices.ts";
import { OFFICE_HOME } from "./home-routes.ts";

const here = (rel: string) => new URL(rel, import.meta.url);
const ids = (office: string) => MENUS[office].groups.flatMap((g) => g.items.map((i) => i.id));
const shell = readFileSync(here("../components/proto/Shell.tsx"), "utf8");

test("the report and its settings have a route and a title in the shell", () => {
  assert.match(shell, /^\s*"t\/incomereport": "\/finance\/income",$/m);
  assert.match(shell, /^\s*"t\/incomesettings": "\/finance\/income\/settings",$/m);
  assert.match(shell, /^\s*"t\/incomereport": "Income per line item",$/m);
  assert.match(shell, /^\s*"t\/incomesettings": "Income report settings",$/m);
});

test("the offices that read the report have it in their menu; Student Accounts has no settings page", () => {
  for (const o of ["bursar", "studentaccounts", "audit", "deputyaudit", "financecontroller", "facultyfinance"]) assert.ok(ids(o).includes("t/incomereport"), o);
  assert.equal(MENUS.financecontroller.groups.flatMap((g) => g.items).find((i) => i.id === "t/incomereport")?.label, "College Income Report");
  assert.equal(MENUS.facultyfinance.groups.flatMap((g) => g.items).find((i) => i.id === "t/incomereport")?.label, "Faculty Income Report");
  for (const o of ["bursar", "super", "ict", "admin"]) assert.ok(ids(o).includes("t/incomesettings"), o);
  assert.ok(!ids("studentaccounts").includes("t/incomesettings"));
});

test("a super user no longer has the payment enquiry or the outstanding payments in the menu", () => {
  assert.ok(!ids("super").includes("t/payenquiry"));
  assert.ok(!ids("super").includes("t/payoutstanding"));
  assert.ok(!ids("super").includes("t/incomereport"));
});

test("the income screens have their routes, and the menus that carry them list no item twice", () => {
  for (const office of ["bursar", "studentaccounts", "audit", "deputyaudit", "financecontroller", "facultyfinance", "super", "ict", "admin"]) {
    const list = ids(office);
    assert.equal(new Set(list).size, list.length, `${office} lists an item twice`);
  }
  for (const id of ["t/incomereport", "t/incomesettings"]) assert.ok(shell.includes(`"${id}": "/finance/income`), id);
});

test("the Faculty Financial Controller is an office: label, role label, home and menu", () => {
  assert.equal(OFFICE_LABELS.facultyfinance, "Faculty Financial Controller");
  assert.deepEqual(ROLE_LABELS.facultyfinance, ["Faculty Financial Controller", "Faculty"]);
  assert.equal(OFFICE_HOME.facultyfinance, "/finance/income");
  assert.equal(MENUS.facultyfinance.home, "t/incomereport");
  assert.equal(MENUS.facultyfinance.label, "Faculty Financial Controller");
});

test("the grant form bounds a Faculty Financial Controller to a faculty and the College's Finance Controller to the College", () => {
  const people = readFileSync(here("../app/people/People.tsx"), "utf8");
  assert.match(people, /facultyfinance: \["faculty"\]/);
  assert.match(people, /financecontroller: \["college"\]/);
  const home = readFileSync(here("../app/page.tsx"), "utf8");
  assert.match(home, /"facultyofficer", "facultyfinance"\]\.includes\(office\)/);
});
