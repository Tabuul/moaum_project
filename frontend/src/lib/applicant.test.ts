import { test } from "node:test";
import assert from "node:assert/strict";
import { applicationGap, railState, STAGES } from "./applicant.ts";

// V806: what an application still lacks is read from its own timestamps, never from the stage — a released decision leads the stage
// (V270: stage 5 and beyond), so an applicant the University admitted from JAMB's list before they paid or submitted stands at stage 5
test("an application still lacks the fee until it is confirmed, then the form until it is submitted, then nothing", () => {
  assert.equal(applicationGap(null, null), "FEE");
  assert.equal(applicationGap(undefined, undefined), "FEE");
  assert.equal(applicationGap("", "2026-12-07T09:00:00Z"), "FEE");
  assert.equal(applicationGap("2026-12-06T09:00:00Z", null), "FORM");
  assert.equal(applicationGap("2026-12-06T09:00:00Z", undefined), "FORM");
  assert.equal(applicationGap("2026-12-06T09:00:00Z", "2026-12-07T09:00:00Z"), null);
});

test("the stages the rail ticks by their own timestamps are the application fee and the form (milestones 1 and 2)", () => {
  assert.equal(STAGES[1][0], "Application fee paid");
  assert.equal(STAGES[2][0], "Application submitted");
});

// the rail, one letter a milestone 0-9: d done, n now, t todo
const T = "2026-12-01T09:00:00Z";
const rail = (stage: number, fee: string | null, form: string | null) =>
  STAGES.map((_, i) => railState({ stage, feeConfirmedAt: fee, submittedAt: form }, i)[0]).join("");

test("the rail reads as it always did for an applicant whose fee and form agree with the stage", () => {
  assert.equal(rail(0, null, null), "dntttttttt");
  assert.equal(rail(1, T, null), "ddnttttttt");
  assert.equal(rail(2, T, T), "dddntttttt");
  assert.equal(rail(5, T, T), "ddddddnttt");   // admitted, not accepted: "Offer accepted" is the next step
  assert.equal(rail(6, T, T), "dddddddntt");
  assert.equal(rail(8, T, T), "dddddddddn");
  assert.equal(rail(9, T, T), "dddddddddd");
});

test("an applicant admitted before the fee or the form has those two steps undone and the next step still now", () => {
  assert.equal(rail(5, null, null), "dttdddnttt");   // neither paid nor submitted
  assert.equal(rail(5, T, null), "ddtdddnttt");      // the fee paid, the form not submitted
  assert.equal(rail(5, T, T), "ddddddnttt");
});
