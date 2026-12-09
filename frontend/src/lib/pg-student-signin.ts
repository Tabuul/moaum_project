/** V817: how a postgraduate applicant who has become a student signs in to the student portal — the sentence the application page's
 *  green box ("You are now a student of the University") says. The page promised "the admission number and the password you chose
 *  here" whether or not the student's account held that password; the answer of /pg/me now says which of three states the account
 *  is in (`onFirstPassword`, `passwordIsHere`):
 *   · on its first password — the number itself is the password, and the student chooses their own at once;
 *   · the password chosen on the applicant portal is the student's;
 *   · some other password — one the student chose on the student portal or through a reset link, or a temporary one ICT Support issued.
 *  Nothing here decides which: it says what the server said. */

/** the student record as /pg/me answers it: the numbers, and the state of the student account's password (each flag is absent from
 *  an older answer, and then the password chosen here is promised, as the page always did) */
export interface PgStudentSignIn {
  admission_no: string;
  matric_no: string | null;
  /** true: the student account is still on its first password (the number is the password) */
  onFirstPassword?: boolean | null;
  /** true: the password chosen on the applicant portal is the one that opens the student portal; false (with onFirstPassword false):
   *  the student account holds another password */
  passwordIsHere?: boolean | null;
}

/** the number the student portal takes as the username: the matriculation number once the Registry has issued one, the admission
 *  number before (the admission number opens nothing once a matriculation number stands) */
export function signInNumberWord(s: Pick<PgStudentSignIn, "matric_no">): "matriculation number" | "admission number" {
  return (s.matric_no ?? "").trim() ? "matriculation number" : "admission number";
}

/** the page's sentence on how to sign in: on the first password, the number is both the username and the password and the student
 *  chooses their own straight away; with the password chosen on the applicant portal carried over, the number and that password;
 *  with any other password on the account, the number as the username and no promise of the password chosen here */
export function studentSignInWords(s: PgStudentSignIn): string {
  const number = signInNumberWord(s);
  if (s.onFirstPassword === true) {
    return `Sign in to the student portal with the ${number} as the username and as the first password; you choose your own password straight away.`;
  }
  if (s.passwordIsHere === false) {
    return `Sign in to the student portal with the ${number} as the username and the password you set on the student portal or through a reset link, or the temporary one ICT Support gave you. `
      + "Forgotten it? Choose Forgot password on the sign-in page, or ask ICT Support.";
  }
  return `Sign in to the student portal with the ${number} and the password you chose here.`;
}
