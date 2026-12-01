/**
 * The audit trail's words (iAudit). The trail joins three sources: the audit store's attributed writes, which carry the office the person acted in,
 * and the two sign-in logs (staff and students), which do not — a sign-in happens before an office is chosen, and a student has none. So a sign-in
 * row is said as a sign-in, by whose account it was, never as "No office"; its outcome is said in words; and a refusal of a sign-in is shown as one,
 * as the tile "Refusals today" counts it. The server decides which rows there are and whose they are (api auditlog/AuditLogController); nothing here does.
 */
import { officeLabel } from "./offices.ts";

export interface TrailRow {
  action: string;
  actor_name?: string | null;
  subject_type: string;
  actor_office?: string | null;
  /** staff, student, or the office of the session the sign-in belongs to (applicant …); absent on a write of the audit store */
  account_kind?: string | null;
}

/** the subject types the two sign-in logs are shown under */
const SIGN_IN_SUBJECTS = new Set(["sign_in", "student_sign_in"]);

/** a row of one of the sign-in logs, not a write of the audit store */
export function isSignIn(r: Pick<TrailRow, "subject_type">): boolean {
  return SIGN_IN_SUBJECTS.has(r.subject_type);
}

/** what a sign-in event's outcome says, in the words the desk reads; any other code is shown as it is */
const OUTCOME_WORDS: Record<string, string> = {
  SIGNED_IN: "Signed in",
  SIGNED_OUT: "Signed out",
  EXPIRED_IDLE: "Session ended: inactive",
  ENDED: "Session ended",
  BAD_PASSWORD: "Wrong password",
  // written when the identifier typed matches no account that can sign in: no such number or username, an ended staff account, a record with no number to sign in on
  UNKNOWN: "Number or username not recognised",
  LOCKED: "Account locked",
  MUST_CHANGE: "Signed in: password change required",
  NO_ACCOUNT: "No portal account",
  FIRST_SIGN_IN: "First sign-in",
  PASSWORD_CHANGED: "Password changed",
  // ICT Support, the Students Account Officer and the Bursar all reset on the same door, and the log holds one outcome for it
  PASSWORD_RESET_BY_SUPPORT: "Password reset by an officer",
  UNLOCKED_BY_SUPPORT: "Account unlocked by an officer",
  // a correct temporary password that had expired or was already used: refused, no session
  TEMP_PASSWORD_SPENT: "Temporary password expired or already used (refused)",
  PORTAL_HELD_FEES: "Portal held: school fees unpaid",
  CARRIED_OVER: "Applicant password carried over",
  TEMP_PASSWORD_ISSUED: "Temporary password issued",
  OPENED_BY_REGISTRY: "Account opened by the Registry",
  OWN_NUMBER_REFUSED: "Password refused: it is the person's own number",
  RESET_REQUESTED: "Password reset asked for",
  RESET_DONE: "Password reset",
};

/** the outcomes the tile "Refusals today" counts: a sign-in the portal refused */
const REFUSED_OUTCOMES = new Set(["BAD_PASSWORD", "UNKNOWN", "LOCKED", "NO_ACCOUNT"]);

/** an action in words: `auth:UNKNOWN` reads "No such number or username"; a write of the audit store is shown as it is */
export function actionWords(action: string): string {
  if (!action.startsWith("auth:")) return action;
  return OUTCOME_WORDS[action.slice(5)] ?? action;
}

/** a refusal: a write the rules refused, or a sign-in the portal refused (a wrong password, no such number, a locked account, no account) */
export function isRefusal(action: string): boolean {
  if (/refus|denied|blocked/i.test(action)) return true;
  return action.startsWith("auth:") && REFUSED_OUTCOMES.has(action.slice(5));
}

const KIND_WORDS: Record<string, string> = { staff: "Staff", student: "Student", applicant: "Applicant", putmecbt: "Post-UTME CBT candidate" };

/** what the audit store calls the office of a write made from a portal that has no office: a student's own; an applicant's, or a public form's
 *  (a partnership enquiry, an external referee's reference), which are recorded in the same name */
const PORTAL_OFFICES: Record<string, string> = { student: "Student portal", applicant: "Applicant or public form" };

/** an office as the filter and the table both say it: the portals that have no office by their names, the rest by the office's label */
export function officeOptionLabel(code: string | null | undefined): string {
  return code ? PORTAL_OFFICES[code] ?? officeLabel(code) : officeLabel(code);
}
/** the office column: the office a write was made in; for a sign-in, whose account it was ("Sign-in · Student"), or just "Sign-in" where that is not known */
export function officeWords(r: TrailRow): string {
  if (r.actor_office) return officeOptionLabel(r.actor_office);
  if (!isSignIn(r)) return officeLabel(r.actor_office);
  const kind = r.account_kind ? KIND_WORDS[r.account_kind] ?? officeLabel(r.account_kind) : null;
  return kind ? `Sign-in · ${kind}` : "Sign-in";
}

/** the actor column: the person's name; where a sign-in names no one (an applicant's or a candidate's own, a number that matched no account) it says what it
 *  was, never "System"; "System" is a write of the audit store made by no person (a scheduled job) */
export function actorWords(r: TrailRow): string {
  if (r.actor_name) return r.actor_name;
  if (!isSignIn(r)) return "System";
  if (r.action === "auth:UNKNOWN") return "Not a known account";
  if (r.account_kind === "applicant") return "An applicant";
  if (r.account_kind === "putmecbt") return "A Post-UTME CBT candidate";
  return "Unknown account";
}

/** the subject column's first line: the two sign-in logs are named for what they are */
export function subjectWords(subjectType: string): string {
  return subjectType === "sign_in" ? "Sign-in" : subjectType === "student_sign_in" ? "Student sign-in" : subjectType;
}
