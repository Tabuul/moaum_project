import { test } from "node:test";
import assert from "node:assert/strict";
import { passwordStanding } from "./jupeb-password.ts";

const own = { locked: false, temporary: false, temporary_spent: false, must_change_password: false, from_old_portal: false };

test("the candidate's own password, and a lock said alongside it", () => {
  assert.deepEqual(passwordStanding(own), { word: "Set by the candidate", kind: "ok" });
  assert.equal(passwordStanding({ ...own, locked: true }).kind, "bad");
  assert.match(passwordStanding({ ...own, locked: true }).word, /locked/);
});

test("a temporary password: standing, then used or lapsed (the door's V718 words)", () => {
  assert.equal(passwordStanding({ ...own, temporary: true, must_change_password: true }).kind, "warn");
  const spent = passwordStanding({ ...own, temporary: true, temporary_spent: true, must_change_password: true, from_old_portal: true });
  assert.equal(spent.kind, "bad");
  assert.match(spent.word, /issue another or send the link/);
});

test("an old-portal student still on the application number, and anyone else made to change at sign-in", () => {
  assert.match(passwordStanding({ ...own, must_change_password: true, from_old_portal: true }).word, /application number/);
  assert.equal(passwordStanding({ ...own, must_change_password: true }).word, "To be changed at sign-in");
});
