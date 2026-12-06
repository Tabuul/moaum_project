import { test } from "node:test";
import assert from "node:assert/strict";
import {
  admissionFeeStatus, awaitedLetterCondition, awaitedLines, oldPortalOwes, olevelListWord, olevelVerdict, releasedGrades, slipAfterSupply, SCHOOL_FEE_HOLD_WORDS,
} from "./jupeb-owed.ts";

const old = { legacy_source: "OLD_PORTAL", state: "STUDENT", checking_paid_at: null, accepted_at: null };
const portal = { legacy_source: null, state: "STUDENT", checking_paid_at: null, accepted_at: null };

test("a student the old portal admitted owes the checking and the acceptance fees until each is paid; nobody else does", () => {
  assert.deepEqual(oldPortalOwes(old), { inStudy: true, owes: true, checking: true, acceptance: true });
  assert.deepEqual(oldPortalOwes({ ...old, checking_paid_at: "2026-12-06" }), { inStudy: true, owes: true, checking: false, acceptance: true });
  assert.deepEqual(oldPortalOwes({ ...old, checking_paid_at: "2026-12-06", accepted_at: "2026-12-07" }), { inStudy: true, owes: false, checking: false, acceptance: false });
  assert.equal(oldPortalOwes({ ...old, state: "COMPLETED" }).owes, false);
  assert.equal(oldPortalOwes({ ...old, state: "WITHDRAWN" }).owes, false);
  assert.equal(oldPortalOwes(portal).owes, false);
});

test("what holds the school fee back is said in words for each hold", () => {
  assert.ok(SCHOOL_FEE_HOLD_WORDS.OLD_PORTAL_FEES[1].includes("checking fee first"));
  assert.ok(SCHOOL_FEE_HOLD_WORDS.PROGRAMME[1].includes("Register your subject combination"));
});

test("the payment summary says Unpaid for an admission fee the old portal never took, and what it always said otherwise", () => {
  assert.deepEqual(admissionFeeStatus("CHECKING", old), ["Unpaid", "warn"]);
  assert.deepEqual(admissionFeeStatus("ACCEPTANCE", old), ["Unpaid", "warn"]);
  assert.deepEqual(admissionFeeStatus("CHECKING", { ...old, checking_paid_at: "x" }), ["Paid", "ok"]);
  assert.deepEqual(admissionFeeStatus("CHECKING", { ...portal, state: "SUBMITTED" }), ["When checking opens", "grey"]);
  assert.deepEqual(admissionFeeStatus("ACCEPTANCE", { ...portal, state: "SUBMITTED" }), ["If admitted", "grey"]);
});

test("the O'Level reads met, met provisionally on a result awaited, not met, or not entered", () => {
  assert.deepEqual(olevelVerdict(null), { kind: "grey", label: "Not entered" });
  assert.deepEqual(olevelVerdict({ credits: 0, english: false, mathematics: false, sittings: 0, ok: false, reasons: ["no O'Level result entered"] }), { kind: "grey", label: "Not entered" });
  const prov = { credits: 4, english: true, mathematics: true, sittings: 2, ok: true, reasons: [], awaiting: 2, awaiting_subjects: ["Agricultural Science", "Chemistry"], provisional: true };
  assert.deepEqual(olevelVerdict(prov), { kind: "warn", label: "Awaiting result (AR) in Agricultural Science, Chemistry — meets the requirement provisionally" });
  assert.deepEqual(olevelVerdict({ ...prov, credits: 5, provisional: false, awaiting: 1, awaiting_subjects: ["Agricultural Science"] }),
    { kind: "ok", label: "5 credits — meets the requirement; Agricultural Science still awaited" });
  assert.deepEqual(olevelVerdict({ ...prov, credits: 6, provisional: false, awaiting: 0, awaiting_subjects: [] }), { kind: "ok", label: "6 credits — meets the requirement" });
  assert.deepEqual(olevelVerdict({ ...prov, ok: false, provisional: false, reasons: ["fewer than five credits (3, and 1 awaited)", "no credit in English Language"] }),
    { kind: "bad", label: "Fewer than five credits (3, and 1 awaited); No credit in English Language" });
});

test("the JUPEB Office's list word for the O'Level", () => {
  assert.equal(olevelListWord({ olevel_entered: 0 }), "—");
  assert.equal(olevelListWord({ olevel_entered: 2, olevel_ok: true, olevel_awaiting: 0 }), "Met");
  assert.equal(olevelListWord({ olevel_entered: 1, olevel_ok: true, olevel_provisional: true, olevel_awaiting: 3 }), "Awaiting (3)");
  // met outright with a subject still awaited beside: not the provisional word
  assert.equal(olevelListWord({ olevel_entered: 2, olevel_ok: true, olevel_provisional: false, olevel_awaiting: 1 }), "Met · 1 awaiting");
  assert.equal(olevelListWord({ olevel_entered: 1, olevel_ok: false, olevel_awaiting: 1 }), "Not met · 1 awaiting");
  assert.equal(olevelListWord({ olevel_entered: 1, olevel_ok: false, olevel_awaiting: 0 }), "Not met");
});

test("only the subjects entered as AR are offered for a released grade, and only a released grade is sent", () => {
  const rows = [
    { sitting: 1, subject: "Mathematics", grade: "B3", exam_type: "WAEC", exam_number: "1", exam_year: 2025 },
    { sitting: 2, subject: "English Language", grade: "AR", exam_type: "NECO", exam_number: "2", exam_year: 2026 },
    { sitting: 2, subject: "Chemistry", grade: "AR", exam_type: "NECO", exam_number: "2", exam_year: 2026 },
  ];
  const lines = awaitedLines(rows);
  assert.deepEqual(lines.map((l) => `${l.sitting}:${l.subject}:${l.body}`), ["2:English Language:NECO", "2:Chemistry:NECO"]);
  assert.deepEqual(releasedGrades(lines, { "2|English Language": "C4", "2|Chemistry": "" }), [{ sitting: 2, subject: "English Language", grade: "C4" }]);
  assert.deepEqual(releasedGrades(lines, { "2|Chemistry": "AR" }), []);
});

test("the admission letter states the awaited result's condition only while the admission stands on it", () => {
  assert.equal(awaitedLetterCondition(null), null);
  assert.equal(awaitedLetterCondition({ credits: 6, english: true, mathematics: true, sittings: 1, ok: true, reasons: [], provisional: false }), null);
  const c = awaitedLetterCondition({ credits: 3, english: false, mathematics: true, sittings: 2, ok: true, reasons: [], awaiting: 2, awaiting_subjects: ["Biology", "English Language"], provisional: true });
  assert.ok(c?.startsWith("Your O'Level result in Biology, English Language was awaited (AR)"));
  assert.ok(c?.includes("five credits including English Language and Mathematics"));
  // a result released (or corrected) below the requirement: the letter says so rather than printing a plain offer
  const short = awaitedLetterCondition({ credits: 4, english: false, mathematics: true, sittings: 2, ok: false, reasons: ["no credit in English Language"], awaiting: 0, provisional: false });
  assert.ok(short?.startsWith("Your O'Level result on record does not meet the requirement"));
  assert.equal(awaitedLetterCondition({ credits: 0, english: false, mathematics: false, sittings: 0, ok: false, reasons: ["no O'Level result entered"] }), null);
});

test("after the released grades are saved, the slip still to upload or replace is named; none, nothing said", () => {
  const docs = [
    { kind: "OLEVEL_RESULT", sitting: 1, label: "O'Level result — first sitting", status: "REPLACEMENT_REQUIRED", upload_open: false },
    { kind: "OLEVEL_RESULT", sitting: 2, label: "O'Level result — second sitting", status: null, upload_open: true },
    { kind: "NIN", sitting: null, label: "NIN slip", status: "VERIFIED", upload_open: false },
  ];
  assert.equal(slipAfterSupply(docs), " Upload the released result on the Documents tab: O'Level result — first sitting and O'Level result — second sitting.");
  assert.equal(slipAfterSupply([{ ...docs[0], status: "UPLOADED" }, docs[2]]), "");
});
