import { test } from "node:test";
import assert from "node:assert/strict";
import { signInNumberWord, studentSignInWords, type PgStudentSignIn } from "./pg-student-signin.ts";

const ADM = "MOAUM/ADM/25/000011";
const MATRIC = "MOAUM/PG/25/0007";

const FIRST = "Sign in to the student portal with the admission number as the username and as the first password; you choose your own password straight away.";
const HERE = "Sign in to the student portal with the admission number and the password you chose here.";
const OTHER = "Sign in to the student portal with the admission number as the username and the password you set on the student portal or through a reset link, "
  + "or the temporary one ICT Support gave you. Forgotten it? Choose Forgot password on the sign-in page, or ask ICT Support.";

test("V817: a student still on the first password signs in on the number as the username and the password, and chooses their own at once", () => {
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: true, passwordIsHere: false }), FIRST);
  // the flag alone says it, as an answer without the second flag does
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: true }), FIRST);
});

test("V817: a student whose password is the one chosen on the applicant portal signs in with the number and that password", () => {
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: false, passwordIsHere: true }), HERE);
});

test("V817: a student account holding some other password is not promised the password chosen on the applicant portal", () => {
  const words = studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: false, passwordIsHere: false });
  assert.equal(words, OTHER);
  assert.doesNotMatch(words, /you chose here/);
  // the way back is said: the password set on the student portal, a reset link, ICT Support
  assert.match(words, /student portal or through a reset link/);
  assert.match(words, /Forgot password on the sign-in page/);
  assert.match(words, /ask ICT Support/);
});

test("V817: an answer without the flags (an older one) is read as the password chosen here, the page's earlier promise", () => {
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null }), HERE);
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: null, passwordIsHere: null }), HERE);
  // an answer that has the first flag only (the one before passwordIsHere) says nothing against the password chosen here
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: false }), HERE);
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: null, onFirstPassword: false, passwordIsHere: undefined }), HERE);
});

test("V817: once the Registry has issued a matriculation number, that is the number the student signs in on, in all three states", () => {
  assert.equal(signInNumberWord({ matric_no: MATRIC }), "matriculation number");
  assert.equal(
    studentSignInWords({ admission_no: ADM, matric_no: MATRIC, onFirstPassword: true, passwordIsHere: false }),
    "Sign in to the student portal with the matriculation number as the username and as the first password; you choose your own password straight away.",
  );
  assert.equal(
    studentSignInWords({ admission_no: ADM, matric_no: MATRIC, onFirstPassword: false, passwordIsHere: true }),
    "Sign in to the student portal with the matriculation number and the password you chose here.",
  );
  assert.equal(studentSignInWords({ admission_no: ADM, matric_no: MATRIC, onFirstPassword: false, passwordIsHere: false }), OTHER.replace("admission number", "matriculation number"));
});

test("V817: a blank matriculation number is none, so the admission number stays the number to sign in on", () => {
  assert.equal(signInNumberWord({ matric_no: "  " }), "admission number");
  assert.equal(signInNumberWord({ matric_no: "" }), "admission number");
  assert.equal(signInNumberWord({ matric_no: null }), "admission number");
});

test("V817: the sentences keep to plain words — no database or code vocabulary", () => {
  const states: Pick<PgStudentSignIn, "onFirstPassword" | "passwordIsHere">[] = [
    { onFirstPassword: true, passwordIsHere: false }, { onFirstPassword: false, passwordIsHere: true }, { onFirstPassword: false, passwordIsHere: false },
    { onFirstPassword: true }, { onFirstPassword: false }, {},
  ];
  for (const state of states) {
    for (const matric of [null, MATRIC]) {
      const words = studentSignInWords({ admission_no: ADM, matric_no: matric, ...state });
      assert.doesNotMatch(words, /must_change|onFirstPassword|passwordIsHere|hash|account state|[_]/i);
      assert.match(words, /^Sign in to the student portal with the (admission|matriculation) number /);
      assert.ok(words.endsWith("."));
    }
  }
});
