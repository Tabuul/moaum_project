import { test } from "node:test";
import assert from "node:assert/strict";
import { actionWords, actorWords, isRefusal, isSignIn, officeOptionLabel, officeWords, subjectWords } from "./audit-trail.ts";

test("a sign-in is said as one, by whose account it was, never as No office", () => {
  const row = (o: Partial<Parameters<typeof officeWords>[0]>) => ({ action: "auth:SIGNED_IN", subject_type: "student_sign_in", ...o });
  assert.equal(officeWords(row({ account_kind: "student" })), "Sign-in · Student");
  assert.equal(officeWords(row({ subject_type: "sign_in", account_kind: "staff" })), "Sign-in · Staff");
  assert.equal(officeWords(row({ subject_type: "sign_in", account_kind: "applicant" })), "Sign-in · Applicant");
  // the office of a session that is neither, in its own words
  assert.equal(officeWords(row({ subject_type: "sign_in", account_kind: "putmecbt" })), "Sign-in · Post-UTME CBT candidate");
  assert.equal(officeWords(row({ subject_type: "sign_in", account_kind: "somethingelse" })), "Sign-in · somethingelse");
  // nothing known of whose account it was: a sign-in, still
  assert.equal(officeWords(row({ subject_type: "sign_in" })), "Sign-in");
  assert.equal(officeWords(row({ account_kind: null })), "Sign-in");
});

test("a write of the audit store keeps its acting office, and says No office only where it has none", () => {
  // the portals that have no office are named as portals, not as the bare code
  assert.equal(officeWords({ action: "INSERT", subject_type: "platform.service_request", actor_office: "student" }), "Student portal");
  // the audit store records an applicant's own writes, a partnership enquiry and an external referee's reference under the one name
  assert.equal(officeWords({ action: "INSERT", subject_type: "admissions.status_check", actor_office: "applicant" }), "Applicant or public form");
  assert.equal(officeWords({ action: "INSERT", subject_type: "finance.fee_schedule", actor_office: "bursar" }), "Bursar");
  assert.equal(officeWords({ action: "UPDATE", subject_type: "people.student", actor_office: null }), "No office");
  // a sign-in row with an office (none has) would still show it
  assert.equal(officeWords({ action: "auth:SIGNED_IN", subject_type: "sign_in", actor_office: "registrar", account_kind: "staff" }), "Registrar");
});

test("the Acting office filter and the table say an office the same way", () => {
  assert.equal(officeOptionLabel("student"), "Student portal");
  assert.equal(officeOptionLabel("applicant"), "Applicant or public form");
  assert.equal(officeOptionLabel("bursar"), "Bursar");
  assert.equal(officeOptionLabel(null), "No office");
  for (const code of ["student", "applicant", "bursar", "registrar"]) {
    assert.equal(officeOptionLabel(code), officeWords({ action: "INSERT", subject_type: "x.y", actor_office: code }), code);
  }
});

test("a sign-in that names no one says what it was, never System; System is a write of the audit store by no person", () => {
  const signIn = (o: Partial<Parameters<typeof actorWords>[0]>) => ({ action: "auth:SIGNED_OUT", subject_type: "sign_in", ...o });
  assert.equal(actorWords(signIn({ actor_name: "ABATA, Toryila Francis", account_kind: "student" })), "ABATA, Toryila Francis");
  assert.equal(actorWords(signIn({ account_kind: "applicant" })), "An applicant");
  assert.equal(actorWords(signIn({ account_kind: "putmecbt" })), "A Post-UTME CBT candidate");
  assert.equal(actorWords(signIn({ action: "auth:UNKNOWN", subject_type: "student_sign_in", account_kind: "student" })), "Not a known account");
  assert.equal(actorWords(signIn({ action: "auth:UNKNOWN", account_kind: null })), "Not a known account");
  assert.equal(actorWords(signIn({})), "Unknown account");
  assert.equal(actorWords({ action: "INSERT", subject_type: "platform.notice", actor_office: "ict" }), "System");
  assert.equal(actorWords({ action: "INSERT", subject_type: "platform.notice", actor_name: "OKON, Ada" }), "OKON, Ada");
});

test("the two sign-in logs are told from the audit store by their subjects", () => {
  assert.equal(isSignIn({ subject_type: "sign_in" }), true);
  assert.equal(isSignIn({ subject_type: "student_sign_in" }), true);
  assert.equal(isSignIn({ subject_type: "admissions.status_check" }), false);
  assert.equal(subjectWords("sign_in"), "Sign-in");
  assert.equal(subjectWords("student_sign_in"), "Student sign-in");
  assert.equal(subjectWords("finance.fee_schedule"), "finance.fee_schedule");
});

test("a sign-in outcome is said in words, and a code the desk has no words for is shown as it is", () => {
  assert.equal(actionWords("auth:UNKNOWN"), "Number or username not recognised");
  assert.equal(actionWords("auth:SIGNED_OUT"), "Signed out");
  assert.equal(actionWords("auth:EXPIRED_IDLE"), "Session ended: inactive");
  assert.equal(actionWords("auth:BAD_PASSWORD"), "Wrong password");
  assert.equal(actionWords("auth:SOMETHING_NEW"), "auth:SOMETHING_NEW");
  // an action of the audit store is never reworded
  assert.equal(actionWords("INSERT"), "INSERT");
  assert.equal(actionWords("UPDATE"), "UPDATE");
});

test("every outcome the portal's sign-in writers can record has words, and one that is a refusal says so", () => {
  // the staff log (ck_sign_in_outcome) and the student log (the outcomes StudentAuthService writes)
  const staff = ["SIGNED_IN", "BAD_PASSWORD", "UNKNOWN", "LOCKED", "MUST_CHANGE", "SIGNED_OUT", "ENDED", "EXPIRED_IDLE"];
  const student = ["SIGNED_IN", "FIRST_SIGN_IN", "BAD_PASSWORD", "UNKNOWN", "LOCKED", "NO_ACCOUNT", "CARRIED_OVER", "PORTAL_HELD_FEES", "OWN_NUMBER_REFUSED", "TEMP_PASSWORD_ISSUED",
    "TEMP_PASSWORD_SPENT", "PASSWORD_CHANGED", "PASSWORD_RESET_BY_SUPPORT", "UNLOCKED_BY_SUPPORT", "OPENED_BY_REGISTRY"];
  for (const o of new Set([...staff, ...student])) {
    const w = actionWords(`auth:${o}`);
    assert.notEqual(w, `auth:${o}`, `${o} has no words`);
    assert.ok(!/^auth:/.test(w), o);
  }
  // an outcome that is a refusal says so in its words, whether or not it is on the red list
  for (const o of ["TEMP_PASSWORD_SPENT", "OWN_NUMBER_REFUSED"]) assert.match(actionWords(`auth:${o}`), /refused/i, o);
  // a spent temporary password is never worded as a use
  assert.doesNotMatch(actionWords("auth:TEMP_PASSWORD_SPENT"), /^Temporary password used/);
  // no sign-in wording blames "support" for a reset the Bursary made too
  assert.doesNotMatch(actionWords("auth:PASSWORD_RESET_BY_SUPPORT"), /ICT/);
});

test("a refused sign-in is a refusal, as the tile counts it; so is a refused write; a sign-in that went through is not", () => {
  for (const o of ["BAD_PASSWORD", "UNKNOWN", "LOCKED", "NO_ACCOUNT"]) assert.equal(isRefusal(`auth:${o}`), true, o);
  for (const o of ["SIGNED_IN", "SIGNED_OUT", "EXPIRED_IDLE", "FIRST_SIGN_IN"]) assert.equal(isRefusal(`auth:${o}`), false, o);
  assert.equal(isRefusal("REFUSED_PAYMENT"), true);
  assert.equal(isRefusal("fee.blocked"), true);
  assert.equal(isRefusal("INSERT"), false);
});
