import { test } from "node:test";
import assert from "node:assert/strict";
import { cceFeeWords, cceRuleLiveOf, gstRuleScope } from "./gst.ts";

test("V805: the panel names the Centre's session and says what a CCE rule and a rule for all entrants reach", () => {
  const w = cceFeeWords("2025/2026", "2024/2025", "2025/2026", null);
  assert.match(w.line, /CCE students owe it too, for the session the Centre for Continuing Education is in \(2024\/2025\), or the later session they entered in/);
  assert.match(w.line, /a rule for entry mode CCE prices them alone/);
  assert.match(w.line, /also the full-time students who owe GST in 2024\/2025/);
  assert.equal(w.warn, null);   // the University's session: no warning
});

test("V805: on the Centre's session behind the University's, the Bursar is warned before a rule with no entry mode, with the counts", () => {
  const w = cceFeeWords("2024/2025", "2024/2025", "2025/2026", { not_stated_other: 5186, not_stated_cce: 18 });
  assert.ok(w.warn);
  assert.equal(w.warn.title, "2024/2025 is the session of the Centre for Continuing Education");
  assert.match(w.warn.body, /prices the CCE students and also the full-time students who owe GST in 2024\/2025 \(5,186 full-time students owing GST in 2024\/2025 have no fee stated, beside 18 CCE students\)/);
  assert.match(w.warn.body, /To charge the CCE students alone, choose entry mode CCE\.$/);
  const one = cceFeeWords("2024/2025", "2024/2025", "2025/2026", { not_stated_other: 1, not_stated_cce: 1 });
  assert.match(one.warn?.body ?? "", /\(1 full-time student owing GST in 2024\/2025 has no fee stated, beside 1 CCE student\)/);
});

test("V805: no warning when the Centre stands in the University's own session, or the Centre's session is not known", () => {
  assert.equal(cceFeeWords("2025/2026", "2025/2026", "2025/2026", { not_stated_other: 3, not_stated_cce: 1 }).warn, null);
  const none = cceFeeWords("2024/2025", null, "2025/2026", null);
  assert.equal(none.warn, null);
  assert.equal(none.line, "CCE students owe it too, for the session the Centre for Continuing Education is in, or the later session they entered in: a rule for entry mode CCE prices them alone.");
  // the standing not read yet: the warning without counts
  assert.equal(cceFeeWords("2024/2025", "2024/2025", "2025/2026", null).warn?.body,
    "A rule stated for 2024/2025 with no entry mode prices the CCE students and also the full-time students who owe GST in 2024/2025. To charge the CCE students alone, choose entry mode CCE.");
});

test("V805: with a rule for CCE live, a rule with no entry mode is said to price the full-time students, the CCE students staying at theirs", () => {
  const w = cceFeeWords("2024/2025", "2024/2025", "2025/2026", { not_stated_other: 5186, not_stated_cce: 0 }, true);
  assert.equal(w.warn?.body, "A rule stated for 2024/2025 with no entry mode, level, faculty or programme prices the full-time students who owe GST in 2024/2025 (5,186 full-time students owing GST in 2024/2025 have no fee stated); the CCE students stay at the rule for entry mode CCE, which a level, faculty or programme rule would outrank.");
  assert.equal(cceFeeWords("2024/2025", "2024/2025", "2025/2026", null, true).warn?.body,
    "A rule stated for 2024/2025 with no entry mode, level, faculty or programme prices the full-time students who owe GST in 2024/2025; the CCE students stay at the rule for entry mode CCE, which a level, faculty or programme rule would outrank.");
  // the line agrees with the warning: the CCE students are at their rule, a rule for all entrants prices the full-time students
  assert.match(w.line, /here at the rule for entry mode CCE; a rule for all entrants prices the full-time students who owe GST in 2024\/2025, and a level, faculty or programme rule outranks the CCE rule\.$/);
  assert.doesNotMatch(w.line, /reaches them/);
});

test("V805: a rule for CCE alone counts as in effect only from its date; the scope words name CCE", () => {
  const rule = { entry_mode: "CCE", level: null, faculty_code: null, programme_code: null, effective_from: "2026-12-07" };
  assert.equal(cceRuleLiveOf([rule], "2026-12-07"), true);
  assert.equal(cceRuleLiveOf([rule], "2026-12-06"), false);
  assert.equal(cceRuleLiveOf([{ ...rule, level: 100 }], "2026-12-07"), false);   // a level's CCE rule prices only that level
  assert.equal(cceRuleLiveOf([{ ...rule, entry_mode: "UTME" }], "2026-12-07"), false);
  assert.equal(gstRuleScope({ programme: null, faculty: null, level: 100, entry_mode: "CCE" }), "100 Level · CCE");
  assert.equal(gstRuleScope({ programme: null, faculty: null, level: null, entry_mode: null }), "Every undergraduate");
});
