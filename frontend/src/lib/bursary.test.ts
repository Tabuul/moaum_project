import { test } from "node:test";
import assert from "node:assert/strict";
import { askPaymentStands, asksIfPaymentStands, paymentStandsAnswer, resolutionBody, standsWords } from "./bursary.ts";

test("V813: a PAYDirect reversal is resolved with the Bursary's decision whether the payment stands, never read from the words", () => {
  assert.equal(asksIfPaymentStands("REVERSED", "paydirect"), true);
  assert.equal(asksIfPaymentStands("REVERSED", "webpay"), false);
  assert.equal(asksIfPaymentStands("SHORT_PAID", "paydirect"), false);
  assert.equal(asksIfPaymentStands(null, null), false);
  assert.equal(paymentStandsAnswer("stands"), true);
  assert.equal(paymentStandsAnswer("  REVERSED "), false);
  // the question is "Does the payment stand?": yes and no are answers too, a full stop or two ignored
  assert.equal(paymentStandsAnswer("Yes"), true);
  assert.equal(paymentStandsAnswer("Stands."), true);
  assert.equal(paymentStandsAnswer("no"), false);
  // anything else is not an answer: never taken for a decision
  assert.equal(paymentStandsAnswer(null), null);
  assert.equal(paymentStandsAnswer(""), null);
  assert.equal(paymentStandsAnswer("the payment stands"), null);
  // an unclear answer is asked again, saying so; a cancel sends nothing
  const asked: string[] = [];
  const answers = ["maybe", "Stands."];
  assert.equal(askPaymentStands((q) => { asked.push(q); return answers.shift() ?? null; }), true);
  assert.equal(asked.length, 2);
  assert.ok(asked[1].startsWith("\"STANDS\" or \"REVERSED\", please."));
  assert.equal(askPaymentStands(() => null), null);
  assert.equal(askPaymentStands(() => "unclear"), null);
  assert.equal(standsWords(true), "the payment stands");
  assert.equal(standsWords(false), "the reversal stands");
  assert.equal(standsWords(null), "");
  assert.deepEqual(resolutionBody("Checked with Interswitch"), { resolution: "Checked with Interswitch" });
  assert.deepEqual(resolutionBody("Not a genuine reversal", true), { resolution: "Not a genuine reversal", paymentStands: true });
  assert.deepEqual(resolutionBody("The bank reversed it", false), { resolution: "The bank reversed it", paymentStands: false });
});
