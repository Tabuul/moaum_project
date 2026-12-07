/** V735, V779 — the Summer Semester for final-year and spillover students: the words and sums every Summer screen shares (the student's
 *  page, the Academic Office's desk, the Bursary's fees). The rules are the database's (registration.summer_eligibility_of,
 *  summer_selectable, summer_select, summer_verify, summer_summary); nothing here decides who may take the Summer, which course a
 *  student may select, whether a selection stands or what is owed — it says what the server said.
 *
 *  V779: the Summer is open to every final-year and spillover student; the student selects the courses they believe they still owe
 *  from both semesters, the Academic Office verifies each against the record (four states), and a missing result is never read as
 *  a pass. A student-selected course is never called a "carry-over" in anything a student reads. */

export type Money = number | string | null | undefined;
export type Tone = "grey" | "info" | "ok" | "bad" | "warn";

/** the four stored states of a selection (registration.summer_selection.state) */
export type Verification = "PENDING_VERIFICATION" | "CONFIRMED_OUTSTANDING" | "NOT_OUTSTANDING" | "REJECTED";
export type VerifiedVia = "RESULTS" | "AUTHORISATION" | "OFFICER" | "ELECTIVE_POOL";
/** V789: CLEARED_BY_TRANSFER, a failed course a transfer for academic underperformance cleared — not owed, and not "no result" either */
export type Evidence = "RESULT_FAILED" | "RESULT_PASSED" | "RESULT_AWAITED" | "NO_RESULT" | "CLEARED_BY_TRANSFER";
export type SummerBasis = "CARRY_OVER" | "AUTHORISED" | "STUDENT_SELECTED" | "ELECTIVE";
export type ReviewFlag = "PASSED_ON_RECORD" | "EVIDENCE_CHANGED" | "ENTRY_REMOVED" | "PASSED_CLAIMED";

export const VERIFICATIONS: Verification[] = ["PENDING_VERIFICATION", "CONFIRMED_OUTSTANDING", "NOT_OUTSTANDING", "REJECTED"];

export interface SummerPeriod {
  session: string; state: "PLANNED" | "OPEN" | "CLOSED"; registration_opens: string | null; registration_closes: string | null;
  exams_from: string | null; exams_to: string | null; results_due: string | null;
  categories: string[] | null; programmes: string[] | null; levels: number[] | null;
  set_at?: string | null; reason?: string | null; open_now?: boolean;
  exam_session_id?: string | null; exam_state?: string | null;
  /** V779: the most courses a student may hold in this Summer (null: no ceiling) */
  max_courses?: number | null;
  /** V793: whether the Summer offers electives, and the most credit units a student may hold once one is chosen (null: the policy's maximum alone) */
  electives_open?: boolean;
  max_units?: number | null;
  /** V779: paid courses not yet verified, read live — only in a single-period answer and only when the Summer holds a paid selection */
  unverified?: number | null;
  /** V779: what the examination acts were let through on, and why */
  overrides?: { act: "OPEN" | "RELEASE"; reason: string; unverified: number; set_at: string }[] | null;
}

/** `outstanding` is the live count the student's own page reads from their results; the dashboard's card reads no result and gives null */
export interface SummerEligibility { eligible: boolean; category: string | null; outstanding: number | null; reason: string | null }

export interface SummerCourse {
  course_code: string; title: string | null; units: number | null; course_semester: number | null; both_semesters: boolean;
  /** V779: the level of the programme's structure the course sits at (null: a course outside the structure) */
  level?: number | null; programme_basis?: string | null; is_gst?: boolean;
  /** where the course came from: the programme's structure, a detected carry-over, or the Academic Office's authorisation */
  source?: "STRUCTURE" | "CARRY_OVER" | "AUTHORISED" | "ELECTIVE";
  evidence?: Evidence | null;
  original_session: string | null; original_semester: number | null; original_source?: "RESULTS" | "STUDENT" | null; attempts: number;
  /** V771: the course as the student took it, when its code or title has changed since */
  as_taken_code?: string | null; as_taken_title?: string | null; as_taken_session?: string | null; as_taken_semester?: number | null; as_taken_units?: number | null;
  /** how the selection came in; for a course not yet selected, what it would be */
  basis: SummerBasis;
  status: "OUTSTANDING" | "SELECTED" | "REGISTERED" | "TAKEN_OFF";
  selection_id?: string | null; verification?: Verification | null; verified_via?: VerifiedVia | null; decision_reason?: string | null;
  clarification_open?: boolean; clarification_note?: string | null; student_note?: string | null;
  /** V798: the student may say they passed this paid carry-over now (the server's registration.summer_claimable: paid, on the registration, nothing flagged or said yet) */
  claimable?: boolean;
  selectable: boolean; reason: string | null; course_fee: Money;
}

export interface SummerAccount {
  session: string; programmeFee: Money; programmeFeeState: "DUE" | "PAID" | null; coursesSelected: number; coursesPaid: number;
  courseFeesDue: Money; programmeFeeDue: Money; due: Money; paid: Money; openReference: string | null;
  /** V739: the open reference's own amount (an open reference is shown only when it may be paid) and the unapplied Summer credit */
  openAmount?: Money; credit?: Money;
  /** V796: the part of the credit that came of a decision on a course (it pays the next course of the same fee, by itself), how many such credits,
   *  and how many of them are of exactly the published course fee on a payment nothing claims (those that would pay a course now) */
  courseCredit?: Money; courseCreditCount?: number; courseCreditUsable?: number;
  registration: { id: string; status: string; approvedAt: string | null; courses: number } | null;
}

/** V779: one line of what the student is charged — the programme fee, then a course fee for each selected course */
export interface SummerLine { kind: "PROGRAMME" | "COURSE"; code: string | null; title: string | null; amount: Money; state: string; verification?: Verification | null; basis?: SummerBasis | null; verifiedVia?: VerifiedVia | null }

/** V779 (registration.summer_summary): the student's counts and the itemised sum, from the server */
export interface SummerSummary {
  selected: number; pending: number; confirmed: number; notOutstanding: number; rejected: number; clarifications: number; registered: number;
  /** V793: the electives held (apart from `confirmed`, which is the courses the results or the Academic Office confirm) */
  electives?: number;
  units: number; unitsRegistered: number; due: Money; paid: Money;
  paymentStatus?: "NOT_STARTED" | "UNPAID" | "PART_PAID" | "PAID"; registrationStatus?: "NOT_STARTED" | "SELECTED" | "REGISTERED";
  /** a selection waiting to be read against results exists, so the page asks the server to reconcile */
  reconcilable?: boolean;
  lines?: SummerLine[];
  formula?: SummerFormula;
}
export interface SummerFormula { programme: Money; perCourse: Money; courses: number; total?: Money }

export interface SummerRegistered {
  course_code: string; title: string | null; units: number | null; course_semester: number | null; original_session: string | null;
  original_semester: number | null; status: string; paid_reference: string | null; receipt_no: string | null; registration_status: string;
  lecturer: string | null;
  /** V779: how the course came in and whether the Academic Office has verified it */
  basis?: SummerBasis | null; verification?: Verification | null; verified_via?: VerifiedVia | null; category_label?: string | null;
}

export interface SummerPayment { reference: string; amount: Money; purpose: string; confirmed_at: string | null; receipt_no: string | null; generated_at: string; expires_at: string | null }

/** V793 (registration.summer_tce): the student's Total Credit Earned for the Summer, the programme's requirement as the Academic Office recorded it
 *  (null: none recorded, and nothing is said of a remainder), what the Summer holds and the projection if every course held is passed, and the
 *  credit-unit cap with what is left of it */
export interface SummerTce {
  session: string; electivesOpen: boolean; current: number; tcr: number;
  /** the API leaves a null out: every field that may be null may be absent */
  requirement?: { units: number; reference: string; curriculum?: string | null } | null;
  remaining?: number | null; met?: boolean | null;
  otherUnits: number; otherCourses: number; electiveUnits: number; electiveCourses: number; registeredUnits: number; registeredElectiveUnits: number;
  /** a course held that a pass on record has overtaken: in the TCE already, so not counted again in the projection */
  passedHeldUnits?: number;
  projected: number; projectedRemaining?: number | null; projectedMet?: boolean | null;
  cap?: number | null; unitsHeld: number; capRemaining?: number | null; periodMaxUnits?: number | null;
}

/** V798: what a student told the Academic Office about a paid carry-over they say they passed (registration.summer_claims): waiting for the Office, kept
 *  registered with its reason, or decided (the selection's own decision reason is then the words) */
export interface SummerClaim {
  course_code: string; claimed_at: string | null; claim_note: string | null; state: "WAITING" | "KEPT" | "DECIDED"; kept_at: string | null; kept_reason: string | null;
}

export interface MySummer {
  session: string | null;
  period: SummerPeriod | null;
  eligibility?: SummerEligibility;
  courses?: SummerCourse[];
  fee?: { fee_id: string; programme_fee: Money; course_fee: Money } | null;
  account?: SummerAccount;
  summary?: SummerSummary;
  registered?: SummerRegistered[];
  payments?: SummerPayment[];
  /** V793 */
  tce?: SummerTce | null;
  /** V798 */
  claims?: SummerClaim[];
}

/** V779: what GET /me/summer/card answers for the dashboard — the summary, the period, the eligibility and the fee, nothing else */
export type MySummerCard = Pick<MySummer, "session" | "period" | "eligibility" | "fee" | "summary">;

/** V779 (registration.summer_confirmation): what the printed confirmation is made of */
export interface SummerConfirmationRow {
  course_code: string; title: string | null; units: number | null; course_semester: number | null; original_session: string | null; original_semester: number | null;
  category_label: string | null; registration_status: "REGISTERED" | "SELECTED" | "TAKEN_OFF"; verification: Verification | null; verified_via?: VerifiedVia | null;
  decision_reason?: string | null; clarification_note?: string | null;
}
export interface SummerConfirmation {
  session: string; generatedAt: string; status: "REGISTERED" | "SELECTED_UNPAID" | "NONE";
  student: { name: string; number: string | null; programme: string | null; department: string | null; faculty: string | null; level: number | null; category: string | null };
  period: { registration_opens: string | null; registration_closes: string | null; exams_from: string | null; exams_to: string | null; results_due: string | null; state: string };
  rows: SummerConfirmationRow[];
  totals: { courses: number; units: number; unitsRegistered: number; programmeFee: Money; courseFees: Money; total: Money; paid: Money; due: Money };
  payments: { reference: string; amount: Money; receipt_no: string | null; confirmed_at: string | null }[];
  notice: string;
}

/** where the printed confirmation's student stands. REGISTERED: the registration stands (the server's status: a paid course with its
 *  entry on an approved Summer registration). PAID_PENDING: a course is paid but the registration has not taken it (the server says
 *  SELECTED_UNPAID while a row's registration_status is REGISTERED, which is its charge's PAID; the Academic Office puts right what
 *  stopped it). UNPAID: nothing selected is paid. */
export type ConfirmationState = "REGISTERED" | "PAID_PENDING" | "UNPAID";
export function confirmationState(c: Pick<SummerConfirmation, "status" | "rows">): ConfirmationState {
  if (c.status === "REGISTERED") return "REGISTERED";
  return c.rows.some((r) => r.registration_status === "REGISTERED") ? "PAID_PENDING" : "UNPAID";
}

/** the title the confirmation carries: a registration once it stands, otherwise a summary of the selection that says what it waits for
 *  (a state, or the server's status as before) */
export function confirmationTitle(state: ConfirmationState | string | null | undefined): string {
  return state === "REGISTERED" ? "Summer Semester Registration Confirmation"
    : state === "PAID_PENDING" ? "Summer Semester Selection Summary (registration pending)"
    : "Summer Semester Selection Summary (payment outstanding)";
}

/** the confirmation's Status line: what is true of the student's Summer as printed */
export function confirmationStatusWord(c: Pick<SummerConfirmation, "status" | "rows" | "totals">): string {
  const state = confirmationState(c);
  if (state === "REGISTERED") return "Registered";
  if (state === "PAID_PENDING") return num(c.totals.due) > 0 ? "Paid in part, registration pending" : "Paid, registration pending";
  return "Selected, payment outstanding";
}

/** a course's registration word on the printed confirmation: a paid course the registration has not taken is not called registered */
export function confirmationRowWord(state: ConfirmationState, registrationStatus: string): string {
  return state === "PAID_PENDING" && registrationStatus === "REGISTERED" ? "Paid, not yet registered" : registrationStatusWord(registrationStatus);
}

/** a reference drawn for the Summer Semester fees (finance.payment_reference.purpose), never a school-fee one: paid from the Summer page */
export function isSummerPurpose(purpose: string | null | undefined): boolean {
  return (purpose ?? "").startsWith("Summer semester fees");
}

export const num = (m: Money): number => (m == null || m === "" ? 0 : Number(m));

export function naira(m: Money): string {
  if (m == null || m === "") return "—";
  return `₦${Number(m).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/** "1 course", "3 courses" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/* ───────────────────────── who the student is: the category ───────────────────────── */

export const CATEGORY_WORD: Record<string, string> = {
  FINAL_YEAR: "Final-year student",
  SPILLOVER: "Spillover student",
  BEYOND_DURATION: "Spillover student",
  AUTHORISED: "Authorised by the Academic Office",
};
export const CATEGORIES = ["FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"] as const;

export function categoryWord(c: string | null | undefined): string {
  return c ? CATEGORY_WORD[c] ?? c : "—";
}

/** the category as a pill reads it: FINAL-YEAR STUDENT, SPILLOVER STUDENT */
export function categoryPill(c: string | null | undefined): string {
  return categoryWord(c).toUpperCase();
}

/** V779: the three boxes of the period's "Who it is for": Spillover writes SPILLOVER and BEYOND_DURATION (either admits a spillover student) */
export const CATEGORY_BOXES: { id: "FINAL_YEAR" | "SPILLOVER" | "AUTHORISED"; label: string; writes: string[] }[] = [
  { id: "FINAL_YEAR", label: "Final-year", writes: ["FINAL_YEAR"] },
  { id: "SPILLOVER", label: "Spillover", writes: ["SPILLOVER", "BEYOND_DURATION"] },
  { id: "AUTHORISED", label: "Authorised", writes: ["AUTHORISED"] },
];

/** the boxes a period's stored categories tick (none stored: every box) */
export function boxesOf(categories: string[] | null | undefined): Set<string> {
  if (!categories || categories.length === 0) return new Set(CATEGORY_BOXES.map((b) => b.id));
  return new Set(CATEGORY_BOXES.filter((b) => b.writes.some((w) => categories.includes(w))).map((b) => b.id));
}

/** the categories written for the boxes ticked */
export function categoriesOf(boxes: Iterable<string>): string[] {
  const on = new Set(boxes);
  return CATEGORY_BOXES.filter((b) => on.has(b.id)).flatMap((b) => b.writes);
}

/** "Final-year, Spillover, Authorised": who a period is for, each box said once */
export function periodForWord(categories: string[] | null | undefined): string {
  const on = boxesOf(categories);
  return CATEGORY_BOXES.filter((b) => on.has(b.id)).map((b) => b.label).join(", ");
}

/** who a period is open to, as a sentence to the student: "Open to final-year and spillover students, and to students the Academic Office authorises." */
export function periodForSentence(categories: string[] | null | undefined): string {
  const on = boxesOf(categories);
  const kinds = [on.has("FINAL_YEAR") ? "final-year" : null, on.has("SPILLOVER") ? "spillover" : null].filter(Boolean) as string[];
  const main = kinds.length ? `${kinds.join(" and ")} students` : "";
  const auth = on.has("AUTHORISED") ? "students the Academic Office authorises" : "";
  if (main && auth) return `Open to ${main}, and to ${auth}.`;
  return main ? `Open to ${main}.` : auth ? `Open to ${auth}.` : "Open to no one.";
}

/** why a student may not take the Summer, said to the student */
export const NOT_ELIGIBLE_WORD: Record<string, string> = {
  NO_STUDENT: "Your record could not be read.",
  NO_SUMMER: "No Summer Semester is set for this session.",
  NOT_UNDERGRADUATE: "The Summer Semester is for undergraduate students of the regular programmes.",
  NOT_STUDYING: "Your record is not active.",
  GRADUATED: "Your award is approved; there is nothing left to take.",
  PROGRAMME_NOT_IN_SUMMER: "Your programme is not among those this Summer Semester runs for.",
  LEVEL_NOT_IN_SUMMER: "Your level is not among those this Summer Semester runs for.",
  NOT_FINAL_OR_SPILLOVER: "The Summer Semester is for students in their final year or in spillover.",
  CATEGORY_NOT_IN_SUMMER: "This Summer Semester is not open to students in your position.",
};

export function notEligibleWord(reason: string | null | undefined): string {
  return reason ? NOT_ELIGIBLE_WORD[reason] ?? reason : "You are not eligible for this Summer Semester.";
}

/** V779: what the API says when a selection is refused for eligibility (SUMMER_NOT_ELIGIBLE) — the screens show the server's own
 *  message; this is the same sentence, for a test to hold the two together */
export function notEligibleRefusal(reason: string | null | undefined): string {
  if (reason === "GRADUATED") return "your award is approved";
  if (reason === "NOT_FINAL_OR_SPILLOVER") return "the Summer Semester is for final-year and spillover students";
  return `you are not eligible for the Summer Semester (${reason ?? "reason not given"})`;
}
export const NOT_FINAL_OR_SPILLOVER_HINT = "The Academic Office may authorise a student for an approved academic reason.";

/* ───────────────────────── a course: why it is or is not selectable ───────────────────────── */

/** why a course is not selectable now: one word for each reason registration.summer_selectable gives, and no other (a course of both
 *  semesters held in the First or Second Semester of the session is selectable: V735's once-a-session rule lets a Summer entry repeat it; nor is a course whose result of
 *  the session is awaited, since V787, an elective included since V797: that is the evidence's word, EVIDENCE_WORD, not a reason; nor is a course
 *  with a pass on record, since V799: it is selectable, chosen over the pass and decided by the Academic Office, and EVIDENCE_WORD says "Result on
 *  record: passed" — no word is kept for the old reason PASSED, so a stale answer would print its raw code. V807: a course the Academic Office
 *  rejected or found not outstanding is selectable again and has no reason; DECIDED_REJECTED and DECIDED_NOT_OUTSTANDING are still given in the two
 *  cases where choosing it again is not the student's to do — nothing but the decision holds the course in the student's pool now (the programme no
 *  longer offers it, the authorisation was revoked, the elective rule was withdrawn: it can come back only if the Academic Office authorises it), or
 *  someone other than the Summer decision took it off the registration — so their words stay; decidedWord says the decision of every other row) */
export const COURSE_REASON_WORD: Record<string, string> = {
  COURSE_UNKNOWN: "Not in the course catalogue",
  COURSE_ENDED: "The course has ended; ask your department",
  ALREADY_REGISTERED: "Registered",
  ALREADY_SELECTED: "Selected — pay to register",
  SIWES_OWN_PAGE: "SIWES is registered on its own page",
  DECIDED_NOT_OUTSTANDING: "Found not outstanding by the Academic Office",
  DECIDED_REJECTED: "Rejected by the Academic Office",
  ELECTIVE_PREREQUISITE: "A prerequisite is not yet passed",
  ELECTIVE_TWIN_HELD: "Its twin code is already in your Summer selection",
};

export function courseReasonWord(r: string | null | undefined): string {
  return r ? COURSE_REASON_WORD[r] ?? r : "";
}

export function semesterWord(n: number | null | undefined): string {
  return n === 1 ? "First" : n === 2 ? "Second" : n === 3 ? "Summer" : "—";
}

/** a course's own semester: "Both" when it is taught in the first and the second */
export function courseSemesterWord(c: Pick<SummerCourse, "both_semesters" | "course_semester">): string {
  return c.both_semesters ? "Both" : semesterWord(c.course_semester);
}

/** where the student owes the course: "Second semester, 2024/2025", what is known of it, or "Not stated" — the Academic Office's own
 *  naming of a course says so */
export function failedInWord(c: Pick<SummerCourse, "original_session" | "original_semester" | "basis"> & { evidence?: Evidence | null }): string {
  if (c.basis === "ELECTIVE") return "Not owed: an elective";
  if (c.basis === "AUTHORISED" && !c.original_session) return "Named by the Academic Office";
  // V799: a course whose results show a pass is not owed, and the student is not asked where they owed it (a place stated before still reads below)
  if (c.evidence === "RESULT_PASSED" && !c.original_session && !c.original_semester) return "Not owed: a pass is on record";
  if (!c.original_session && !c.original_semester) return "Not stated";
  if (!c.original_session) return `${semesterWord(c.original_semester)} semester`;
  if (!c.original_semester) return c.original_session;
  return `${semesterWord(c.original_semester)} semester, ${c.original_session}`;
}

/** whether the original session and semester came from the student's results or from what the student said */
export function originSourceWord(s: string | null | undefined): string {
  return s === "RESULTS" ? "from your results" : s === "STUDENT" ? "as you stated" : "";
}

/** V771: "Taken as CSC 305, Operating systems, 3 units" — the course as the student took it, when it differs from the one on offer now */
export function asTakenWord(c: Pick<SummerCourse, "course_code" | "title" | "units" | "as_taken_code" | "as_taken_title" | "as_taken_units">): string | null {
  if (!c.as_taken_code && !c.as_taken_title) return null;
  const sameCode = !c.as_taken_code || c.as_taken_code === c.course_code;
  const sameTitle = !c.as_taken_title || (c.as_taken_title ?? "").trim().toLowerCase() === (c.title ?? "").trim().toLowerCase();
  if (sameCode && sameTitle) return null;
  const bits = [c.as_taken_code ?? c.course_code, c.as_taken_title ?? c.title].filter(Boolean) as string[];
  if (c.as_taken_units != null) bits.push(plural(c.as_taken_units, "unit"));
  return `Taken as ${bits.join(", ")}`;
}

/* ───────────────────────── verification: the four states ───────────────────────── */

/** V779: the four states of a selection, said to the student and on the desk (the dash is an en dash) */
export const VERIFICATION_WORD: Record<Verification, string> = {
  PENDING_VERIFICATION: "Student selected – pending verification",
  CONFIRMED_OUTSTANDING: "Academically confirmed outstanding",
  NOT_OUTSTANDING: "Not outstanding – result verified",
  REJECTED: "Rejected – incorrect course selection",
};
const VERIFICATION_TONE: Record<Verification, Tone> = {
  PENDING_VERIFICATION: "warn", CONFIRMED_OUTSTANDING: "ok", NOT_OUTSTANDING: "grey", REJECTED: "bad",
};

export function verificationWord(v: string | null | undefined): string {
  return v ? VERIFICATION_WORD[v as Verification] ?? v : "";
}
/** V793: what an elective's confirmation is called — it is not "confirmed outstanding" (nothing is owed): the pool allowed it when it was
 *  selected; an officer's own decision on it reads as for any course */
export function selectionVerificationWord(c: { basis?: string | null; verification?: string | null; verified_via?: string | null }): string {
  if (c.basis === "ELECTIVE" && c.verification === "CONFIRMED_OUTSTANDING") {
    if (c.verified_via === "ELECTIVE_POOL") return "Elective – allowed by the pool";
    if (c.verified_via === "OFFICER") return "Elective – confirmed by the Academic Office";
    return "Elective – confirmed";   // how it was confirmed is not said here: never claim an officer did
  }
  return verificationWord(c.verification);
}
export function verificationTone(v: string | null | undefined): Tone {
  return (v && VERIFICATION_TONE[v as Verification]) || "grey";
}
/** the word and the tone together, as paymentStateWords gives them */
export function verificationWords(v: string | null | undefined): [string, Tone] {
  return [verificationWord(v) || "—", verificationTone(v)];
}

/** the short form the printed confirmation and the public registration check carry beside a course: a pending course reads "Pending
 *  verification" and is never called a carry-over; the four states in full are printed once under the table */
export const PRINT_VERIFICATION_WORD: Record<Verification, string> = {
  PENDING_VERIFICATION: "Pending verification",
  CONFIRMED_OUTSTANDING: "Confirmed outstanding",
  NOT_OUTSTANDING: "Not outstanding",
  REJECTED: "Rejected",
};
export function printVerificationWord(v: string | null | undefined): string {
  return v ? PRINT_VERIFICATION_WORD[v as Verification] ?? v : "";
}

/** how a selection was confirmed, said to the student */
export const VIA_WORD: Record<VerifiedVia, string> = {
  RESULTS: "Confirmed by your results",
  AUTHORISATION: "Named by the Academic Office",
  OFFICER: "Confirmed by the Academic Office",
  ELECTIVE_POOL: "Allowed as an elective of your programme",
};
export function viaWord(v: string | null | undefined): string {
  return v ? VIA_WORD[v as VerifiedVia] ?? v : "";
}

/** what the results say of a selected course (registration.summer_selection_evidence) */
export const EVIDENCE_WORD: Record<Evidence, string> = {
  RESULT_FAILED: "Confirmed by results (failed)",
  RESULT_PASSED: "Result on record: passed",
  RESULT_AWAITED: "Result awaited",
  NO_RESULT: "No result on record",
  CLEARED_BY_TRANSFER: "Cleared by a transfer: not owed",
};
export function evidenceWord(e: string | null | undefined): string {
  return e ? EVIDENCE_WORD[e as Evidence] ?? e : "";
}
/** a pass on record against a selection is the Office's concern, a failure is what it rests on; V789: a course a transfer cleared
 *  is the Office's to decide too (Not outstanding, or Confirm when the student takes it by choice) */
export function evidenceTone(e: string | null | undefined): Tone {
  return e === "RESULT_FAILED" ? "info" : e === "RESULT_PASSED" || e === "CLEARED_BY_TRANSFER" ? "warn" : "grey";
}

/** the registration category by how the course came in — never "Carry-over" for a course the student selected */
export const REGISTRATION_CATEGORY_WORD: Record<SummerBasis, string> = {
  CARRY_OVER: "Carry-over",
  AUTHORISED: "Authorised course",
  STUDENT_SELECTED: "Student-selected course",
  ELECTIVE: "Elective course",
};
export function registrationCategoryWord(basis: string | null | undefined): string {
  return basis ? REGISTRATION_CATEGORY_WORD[basis as SummerBasis] ?? basis : "—";
}

/** why a selection waits for the Academic Office's decision (the review flags) */
export const REVIEW_REASON_WORD: Record<ReviewFlag, string> = {
  PASSED_ON_RECORD: "A pass is on record: decide",
  EVIDENCE_CHANGED: "The result this rested on changed",
  ENTRY_REMOVED: "The course was taken off the registration: decide",
  PASSED_CLAIMED: "The student says they passed it: keep it or decide",
};
/** a selection of the Office's authorisation is flagged EVIDENCE_CHANGED when the authorisation it rested on no longer stands (revoked,
 *  or the course no longer named): no result is involved, so the words say what changed */
export const AUTHORISATION_GONE_WORD = "The authorisation it rested on no longer stands: decide";
export function reviewReasonWord(flag: string | null | undefined, basis?: string | null): string {
  if (flag === "EVIDENCE_CHANGED" && basis === "AUTHORISED") return AUTHORISATION_GONE_WORD;
  return flag ? REVIEW_REASON_WORD[flag as ReviewFlag] ?? flag : "";
}

/* ───────────────────────── the Bursar's Summer credits ───────────────────────── */

/** the settled note the student's own new selection writes on the programme fee credit it uses to pay the fee again (V779, D6) */
export const REINSTATED_NOTE = "Reinstated as the programme fee: ";
/** the settled note a payment correction writes on the credit it moved (V742) */
export const MOVED_NOTE = "Moved by a payment correction: ";

export interface SummerCreditShape {
  state: "OPEN" | "APPLIED" | "REFUNDED"; settled_note: string | null; source?: "PAYMENT" | "DECISION"; note?: string | null;
  course_code?: string | null; charge_kind?: "PROGRAMME" | "COURSE" | null; selection_state?: Verification | null;
  /** V796: the course the portal itself applied this credit to (the credit is that course's paid fee); null for every other credit */
  applied_course?: string | null;
}

/** a credit of the programme fee: its source charge is the PROGRAMME charge (or, without the kind, a DECISION credit with no course) */
export function isProgrammeCredit(x: Pick<SummerCreditShape, "source" | "course_code" | "charge_kind">): boolean {
  return x.charge_kind ? x.charge_kind === "PROGRAMME" : x.source === "DECISION" && !x.course_code;
}

/** the Course column of a credit: the course, "Programme fee", or a dash for money beyond its charges */
export function creditItemWord(x: Pick<SummerCreditShape, "source" | "course_code" | "charge_kind">): string {
  return isProgrammeCredit(x) ? "Programme fee" : x.course_code ?? "—";
}

/** the Source column of a credit: a pill and the line under it. A programme fee credit is made whenever the student's last Summer course
 *  goes, by a decision or not (unselected, the window closed, taken back), so it is not called a decision; its note says what happened */
export function creditSourceWords(x: SummerCreditShape): { pill: string | null; line: string } {
  if (x.source === "DECISION" && isProgrammeCredit(x)) {
    return { pill: "PROGRAMME FEE", line: x.note?.trim() || "No Summer course of the student remains" };
  }
  if (x.source === "DECISION") {
    const why = x.selection_state ? verificationWord(x.selection_state) : "Found not outstanding or rejected";
    return { pill: "DECISION", line: `${why}${x.note ? ` · ${x.note}` : ""}` };
  }
  return { pill: null, line: `Payment beyond its charges${x.note ? ` · ${x.note}` : ""}` };
}

/** whether the Bursar is offered Reopen on a settled credit: never on one a payment correction moved (the move records it), nor on one
 *  the student's new selection used to pay the programme fee again, nor on one that paid a course's fee (V796) — that money pays a PAID
 *  charge, and the database refuses its reopen (SUMMER_CREDIT_REINSTATED, SUMMER_CREDIT_APPLIED_TO_COURSE) */
export function creditReopenable(x: Pick<SummerCreditShape, "state" | "settled_note" | "applied_course">): boolean {
  const n = x.settled_note ?? "";
  return x.state !== "OPEN" && !x.applied_course && !n.startsWith(MOVED_NOTE) && !n.startsWith(REINSTATED_NOTE);
}

/** V796: what the toast says after the student selects: the credit a decision held pays a course of the same fee at once, so the courses it paid are
 *  registered and nothing is owed for them; whatever it did not pay is paid as before */
export function selectedToast(chosen: string[], paidFromCredit: unknown, paidCourses: unknown, due?: unknown): string {
  const n = chosen.length;
  const paid = Array.isArray(paidCourses) ? paidCourses.map(String) : [];
  const word = plural(n, "course");
  if (num(paidFromCredit as Money) <= 0 || paid.length === 0) return `${word} selected — pay to register`;
  // what is still owed is the account's word, not a count of what the credit paid: a course selected earlier may be owed too
  const owed = due === undefined || due === null ? null : num(due as Money);
  const all = chosen.every((c) => paid.includes(c));
  if (all && owed === 0) return `${word} selected and paid from your Summer credit — registered, nothing more to pay`;
  const what = all ? `${word} selected and paid from your Summer credit` : `${word} selected; your Summer credit paid ${paid.join(", ")}`;
  return owed !== null && owed > 0 ? `${what} — ${naira(owed)} is still to pay to register the rest` : `${what} — registered`;
}

/** a course of the pool by what is owed: true when the results or the Office say the student owes it, so "My outstanding" lists it. V799: a course
 *  whose pass is on record is never owed, whatever brought it into the pool (the Academic Office's naming included); it may still be selected */
export function isOwed(c: Pick<SummerCourse, "evidence" | "basis">): boolean {
  return c.evidence !== "RESULT_PASSED" && (c.evidence === "RESULT_FAILED" || c.basis === "CARRY_OVER" || c.basis === "AUTHORISED");
}

/* ───────────────────────── V799 · a course with a pass on record is selectable ───────────────────────── */

/** the row of the picker for a course the student may select although the results show a pass: the page says so beside the status (never "Outstanding") */
export const PASSED_SELECTABLE_WORD = "Your results show you passed it. You may still select it.";
/** the same course once the student holds it (selected, or registered): the Academic Office decides whether it stands */
export const PASSED_HELD_WORD = "Your results show a pass. The Academic Office decides whether this course stands.";

/** whether the picker says PASSED_SELECTABLE_WORD of a course: its results show a pass and a checkbox is drawn for it (it can be ticked, and the page lets the
 *  student select now: canSelect is false while registration is closed or the fees are not published, and the word would promise a tick the row does not offer) */
export function passedSelectable(c: Pick<SummerCourse, "selectable" | "evidence">, canSelect = true): boolean {
  return canSelect && c.selectable === true && c.evidence === "RESULT_PASSED";
}

/** whether the picker asks "Where did you owe it?" under a ticked course: never of a course whose results show a pass (it is not owed; the Academic Office decides it) */
export function originAsked(c: Pick<SummerCourse, "evidence">): boolean {
  return c.evidence !== "RESULT_PASSED";
}

/* ───────────────────────── V807 · a course the Academic Office decided against may be chosen again ───────────────────────── */

/** a course the Academic Office decided against: found not outstanding (an officer's decision, or the portal's own reading of the results) or rejected */
export function isDecided(c: Pick<SummerCourse, "verification">): boolean {
  return c.verification === "NOT_OUTSTANDING" || c.verification === "REJECTED";
}

/** whether the database still closes a decided course to the student (it gives the reason DECIDED_REJECTED or DECIDED_NOT_OUTSTANDING and no box): nothing but the
 *  decision holds the course in the pool now (the Academic Office may authorise it), or someone other than the Summer decision took it off the registration (the Director of
 *  ICT's removal stands: the Academic Office reopens the course, V808, and the student then chooses it again) */
export function decidedClosed(c: Pick<SummerCourse, "selectable" | "reason">): boolean {
  return c.selectable === false && (c.reason === "DECIDED_REJECTED" || c.reason === "DECIDED_NOT_OUTSTANDING");
}
/** what a row says beside the reason's own word when the database still closes a decided course: the page says it cannot be chosen again only of a course the database closed.
 *  It names the student's department, not the Academic Office: one closure (the Director of ICT's removal stands) is one the Academic Office reopens (V808) at the department's request, and the department
 *  is the door the student has to it (a closure the Office has not reopened stays closed to the student) */
export const DECIDED_CLOSED_WORD = "It cannot be chosen again now. If you think this is wrong, ask your department.";

/** whether the student may choose a decided course again from the picker: it is selectable, and the page lets the student select now (canSelect is false while registration is
 *  closed, the fees are not published or the student is not eligible, and the row would promise a tick it does not offer) */
export function chooseAgainOffered(c: Pick<SummerCourse, "verification" | "selectable">, canSelect = true): boolean {
  return canSelect && c.selectable === true && isDecided(c);
}

/** the line of a row for a course the Academic Office decided against: who decided, and that the student may choose it again where the picker offers it. A decision
 *  made by the portal itself, from the results, says so. Null for every other course, and for one the database still closes (its reason's own word says it, DECIDED_CLOSED_WORD
 *  the rest). Without canSelect the decision is still said, and the invitation is not */
export function decidedWord(c: Pick<SummerCourse, "verification" | "verified_via" | "selectable" | "reason">, canSelect = true): string | null {
  if (!isDecided(c) || decidedClosed(c)) return null;
  const said = c.verification === "REJECTED" ? "Rejected by the Academic Office"
    : c.verified_via === "RESULTS" ? "Found not outstanding from your results" : "Found not outstanding by the Academic Office";
  return chooseAgainOffered(c, canSelect) ? `${said}: you may choose it again` : said;
}

/** the sentence My selections adds under a decided course the student may choose again (the picker is above it) */
export const CHOOSE_AGAIN_HERE_WORD = "You may choose it again in the course lists above.";
/** the sentence the page's note adds about the courses the Academic Office decided against, said only where one of them may be chosen again now, by who decides it again:
 *  the Academic Office (CHOOSE_AGAIN_NOTE), the results alone (a course the results show the student failed, CHOOSE_AGAIN_NOTE_RESULTS) or either, course by course (CHOOSE_AGAIN_NOTE_EITHER) */
export const CHOOSE_AGAIN_NOTE = "You may choose such a course again from the course lists below while registration is open; the Academic Office then decides it again.";
export const CHOOSE_AGAIN_NOTE_RESULTS = "You may choose such a course again from the course lists below while registration is open. Your results show you failed it, so the portal then confirms it from your results.";
export const CHOOSE_AGAIN_NOTE_EITHER = "You may choose such a course again from the course lists below while registration is open; it is then decided again: by your results where they show you failed it, otherwise by the Academic Office.";

/** whether the results show the student failed a course the Academic Office decided against (the row's evidence is RESULT_FAILED): chosen again, its selection is pending only
 *  until the page's own reconcile reads the results (registration.summer_reconcile_core, rule b), which confirms it by them with no officer, so the Academic Office does not decide
 *  it again. Every other course goes back to the Academic Office */
export function decidedByResults(c: Pick<SummerCourse, "evidence">): boolean {
  return c.evidence === "RESULT_FAILED";
}

/** who decides again the courses given, each a course the Academic Office decided against: RESULTS where the results show the student failed every one (the portal confirms
 *  them from the results), OFFICE where they show it of none (the Academic Office decides each again), EITHER where they show it of some; null for no course */
export type DecidedAgain = "RESULTS" | "OFFICE" | "EITHER";
export function decidedAgainBy(courses: Pick<SummerCourse, "evidence">[]): DecidedAgain | null {
  if (!courses.length) return null;
  const failed = courses.filter(decidedByResults).length;
  return failed === 0 ? "OFFICE" : failed === courses.length ? "RESULTS" : "EITHER";
}

/** whether the student may select now: Summer open, the fees published and the student eligible (the picker's own test; the card on the dashboard reads the same three) */
export function canSelectNow(d: Pick<MySummer, "period" | "fee" | "eligibility">): boolean {
  return !!d.period?.open_now && !!d.fee && !!d.eligibility?.eligible;
}

/** the page's note about the courses the Academic Office decided against, where the student may select now and at least one of them can be chosen again; it says who decides
 *  a course again by what the results show of the ones that can be chosen (null where the note is not said) */
export function chooseAgainNote(d: Pick<MySummer, "period" | "fee" | "eligibility" | "courses">): string | null {
  if (!canSelectNow(d)) return null;
  const by = decidedAgainBy((d.courses ?? []).filter((c) => chooseAgainOffered(c)));
  return by === "RESULTS" ? CHOOSE_AGAIN_NOTE_RESULTS : by === "EITHER" ? CHOOSE_AGAIN_NOTE_EITHER : by === "OFFICE" ? CHOOSE_AGAIN_NOTE : null;
}

/** whether the page's note says a decided course may be chosen again: the student may select now and at least one course the Academic Office decided against can be chosen again */
export function chooseAgainNoted(d: Pick<MySummer, "period" | "fee" | "eligibility" | "courses">): boolean {
  return chooseAgainNote(d) !== null;
}

/** what the picker's intro and the electives' intro add about the courses the Academic Office decided against that can be chosen again now (offered: those courses; a leading
 *  space, or nothing where none is offered): who decides each again follows what the results show of them. A word for the picker ("course") and for the electives ("elective") */
export function chooseAgainIntro(kind: "course" | "elective", offered: Pick<SummerCourse, "evidence">[]): string {
  const by = decidedAgainBy(offered);
  if (!by) return "";
  const what = kind === "elective" ? "An elective it rejected or found not outstanding" : "A course the Academic Office rejected or found not outstanding";
  return by === "OFFICE" ? ` ${what} can be chosen again; the Academic Office then decides it again.`
    : by === "RESULTS" ? ` ${what} can be chosen again. Your results show you failed it, so the portal then confirms it from your results.`
    : ` ${what} can be chosen again, and is then decided again: by your results where they show you failed it, otherwise by the Academic Office.`;
}

/** what the sticky bar says of the n courses ticked that the Academic Office decided against, of which byResults are ones the results show the student failed (decidedByResults):
 *  those the portal confirms from the results, the others go back to the Academic Office, which decides each again; nothing of money (the credit line says that); empty when none
 *  is ticked. Without byResults every one goes back to the Academic Office. Never the word carry-over */
export function decidedTickedLine(n: number, byResults = 0): string {
  if (!(n > 0)) return "";
  const k = Math.min(Math.max(Math.trunc(byResults) || 0, 0), n);
  const before = n === 1 ? "1 course you ticked was rejected or found not outstanding before." : `${n} courses you ticked were rejected or found not outstanding before.`;
  if (k === 0) {
    return n === 1
      ? `${before} Choosing it again sends it back to the Academic Office, which decides it again.`
      : `${before} Choosing them again sends them back to the Academic Office, which decides each of them again.`;
  }
  if (k === n) {
    return n === 1
      ? `${before} Your results show you failed it, so the portal confirms it from your results.`
      : `${before} Your results show you failed them, so the portal confirms them from your results.`;
  }
  const others = n - k;
  return `${before} Your results show you failed ${k === 1 ? "1 of them, so the portal confirms that course" : `${k} of them, so the portal confirms those courses`} from your results. `
    + `Choosing ${others === 1 ? "the other sends it" : "the others sends them"} back to the Academic Office, which decides ${others === 1 ? "it" : "each of them"} again.`;
}

/** the sticky bar's line when the student holds a Summer credit while no programme fee is charged yet: a held credit pays here only where it is the fee of a course or the
 *  programme fee that the Academic Office took off (a decision's credit), and only when the fee is the same; a credit of any other kind (a payment that arrived after what it
 *  was for had changed) is used for nothing here. The line says which is which and never that the credit will pay: what it pays is the database's, and the toast after selecting
 *  says what it did. Null when a programme fee is already charged or no credit is held */
export function creditMayPayLine(account: Pick<SummerAccount, "programmeFeeState" | "credit"> | null | undefined): string | null {
  if (!account || account.programmeFeeState || !(num(account.credit) > 0)) return null;
  return `A Summer credit of ${naira(account.credit)} is held for you. If it is the fee of a course or the programme fee that the Academic Office took off, selecting a course may use it; any other credit is not used here.`;
}

export const NAMED_BY_OFFICE_WORD = "Named by the Academic Office";
/** a course the Academic Office named that the student has passed is no longer owed, so it carries no Outstanding pill and "My outstanding" leaves it out; its row
 *  still says the Office named it (null for every other course, and for one the student already holds: the status pill and the Owed in column say it then) */
export function namedByOffice(c: Pick<SummerCourse, "status" | "evidence" | "basis" | "source">): string | null {
  return c.status === "OUTSTANDING" && c.evidence === "RESULT_PASSED" && (c.source === "AUTHORISED" || c.basis === "AUTHORISED") ? NAMED_BY_OFFICE_WORD : null;
}

/** whether a course the student holds is said to wait on the Academic Office for its pass (PASSED_HELD_WORD): selected or registered over a pass on record
 *  and not yet decided by an officer's Confirm — once the Office has confirmed it, the verification column says so and nothing more is said */
export function passedHeld(c: Pick<SummerCourse, "status" | "evidence" | "verification" | "verified_via">): boolean {
  return (c.status === "SELECTED" || c.status === "REGISTERED") && c.evidence === "RESULT_PASSED"
    && !(c.verification === "CONFIRMED_OUTSTANDING" && c.verified_via === "OFFICER");
}

/** what the sticky bar says of the n courses ticked whose results show a pass: the Office decides each; a decision of "not outstanding" or "rejected" takes the course
 *  off, and the student may choose it again (V807), when the Office decides it again; only a course already paid holds its fee (and the programme fee, when it was the
 *  last course) as a Summer credit, nothing refunded by itself, and an unpaid one is simply taken off (V779, V796); empty when none is ticked. Never the word carry-over */
export function passedTickedLine(n: number): string {
  if (!(n > 0)) return "";
  return n === 1
    ? "1 course you ticked shows a pass on your record. The Academic Office decides it. If it finds it not outstanding or rejects it, the course is taken off; you may choose it again, and the Academic Office then decides it again. If you have paid for it, its fee (and the programme fee, if it was your last course) is held for you as a Summer credit; nothing is refunded automatically. An unpaid course is simply taken off."
    : `${n} courses you ticked show a pass on your record. The Academic Office decides each of them. If it finds one not outstanding or rejects it, that course is taken off; you may choose it again, and the Academic Office then decides it again. For a course you have paid for, its fee (and the programme fee, if it was your last course) is held for you as a Summer credit; nothing is refunded automatically. An unpaid course is simply taken off.`;
}

/** the Academic Office's label for a selection the student made although a pass was on record (registration.summer_selection.selected_over_pass): not a flag —
 *  nothing is waiting to be noticed, the student chose it knowing — so it never counts under Needs review */
export const CHOSEN_OVER_PASS_LABEL = "CHOSEN OVER A PASS";
export const CHOSEN_OVER_PASS_TITLE = "The student chose this course although a pass is on record";
/** the drawer's Flag cell for such a row, and the note under the cells */
export const CHOSEN_OVER_PASS_FLAG = "None: chosen over a pass";
export const CHOSEN_OVER_PASS_NOTE = "The pass is in the results below. Confirm keeps the course on the registration; Not outstanding or Reject takes it off, and the student may choose it again: it then comes back to Pending verification.";
/** the drawer's note with the money, by the state of the course's own charge: only a PAID course holds a Summer credit (its fee, and the programme fee when it is the
 *  student's last course); an unpaid one has its charge cancelled and nothing is held; a course with no live charge holds nothing */
export function chosenOverPassNote(chargeState: string | null | undefined): string {
  const money = chargeState === "PAID"
    ? "It is paid: Not outstanding or Reject holds its fee (and the programme fee, if it is the student's last course) as a Summer credit, and nothing is refunded automatically."
    : chargeState === "DUE" ? "It is unpaid: Not outstanding or Reject cancels its charge, and nothing is held."
    : "It holds no charge: a decision holds nothing.";
  return `${CHOSEN_OVER_PASS_NOTE} ${money}`;
}
/** whether the drawer offers Confirm on a selection: the database refuses it (SUMMER_PASSED_CONFIRM) over a pass published after the course was chosen, and allows it
 *  only over the pass the student chose it over (selected_over_pass) — so it is not offered where the results show a pass and the course was not chosen over it */
export function confirmOffered(sel: { evidence?: Evidence | null; selected_over_pass?: boolean | null }): boolean {
  return !(sel.evidence === "RESULT_PASSED" && !sel.selected_over_pass);
}

/** the status pill of a course in the pool: Selected: unpaid, Registered, Taken off, Outstanding (only when it is owed); null for a
 *  structure course nothing says is owed — the pool is wide, and "Outstanding" is never said of a course nothing shows is owed */
export function courseStatusWords(c: Pick<SummerCourse, "status" | "evidence" | "basis">): [string, Tone] | null {
  if (c.status === "REGISTERED") return ["Registered", "ok"];
  if (c.status === "SELECTED") return ["Selected: unpaid", "warn"];
  if (c.status === "TAKEN_OFF") return ["Taken off", "grey"];
  return isOwed(c) ? ["Outstanding", "info"] : null;
}

/** the registration status of one of the student's selections, in the My selections table */
export function registrationStatusWord(status: string): string {
  return status === "REGISTERED" ? "Registered" : status === "SELECTED" ? "Selected: unpaid" : status === "TAKEN_OFF" ? "Taken off" : "Not registered";
}

/* ───────────────────────── the pool: search, filter, group ───────────────────────── */

export interface PoolFilter { q?: string; level?: number | "all" | null; semester?: 1 | 2 | "all" | null; scope?: "all" | "outstanding" | "selected" }

/** a course the picker's "Selected" filter shows: one selected, registered or taken off. A course the Academic Office decided before it
 *  was paid comes back from the server OUTSTANDING (V807: selectable, with the decision on the row; a course the database still closes
 *  carries DECIDED_NOT_OUTSTANDING or DECIDED_REJECTED too) and is shown under All courses, not here; the filter and its count both read this */
export function inSelectedScope(c: Pick<SummerCourse, "status">): boolean {
  return c.status !== "OUTSTANDING";
}

/** the pool narrowed: search matches the code, the title and the code and title the course was taken as, case-insensitively and
 *  without regard to the spaces in a code ("csc301" finds CSC 301); a both-semesters course is in each semester */
export function filterPool(courses: SummerCourse[], f: PoolFilter): SummerCourse[] {
  const term = (f.q ?? "").trim().toLowerCase();
  const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  const level = f.level === "all" || f.level == null ? null : f.level;
  const sem = f.semester === "all" || f.semester == null ? null : f.semester;
  const scope = f.scope ?? "all";
  return courses.filter((c) => {
    if (level !== null && c.level !== level) return false;
    if (sem !== null && !(c.both_semesters || c.course_semester === sem)) return false;
    if (scope === "outstanding" && !isOwed(c)) return false;
    if (scope === "selected" && !inSelectedScope(c)) return false;
    if (!term) return true;
    const hay = [c.course_code, c.title, c.as_taken_code, c.as_taken_title].filter(Boolean).map((x) => String(x));
    return hay.some((h) => h.toLowerCase().includes(term) || squash(h).includes(squash(term)));
  });
}

export interface PoolGroup { level: number | null; label: string; courses: SummerCourse[] }

/** the pool under "NNN Level" headings: level ascending (a course outside the structure last), each group by semester then code */
export function groupByLevel(courses: SummerCourse[]): PoolGroup[] {
  const by = new Map<number | null, SummerCourse[]>();
  for (const c of courses) {
    const k = c.level ?? null;
    const list = by.get(k);
    if (list) list.push(c); else by.set(k, [c]);
  }
  const keys = [...by.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b));
  return keys.map((k) => ({
    level: k,
    label: k === null ? "Other courses" : `${k} Level`,
    courses: (by.get(k) ?? []).slice().sort((a, b) => (a.course_semester ?? 9) - (b.course_semester ?? 9) || a.course_code.localeCompare(b.course_code)),
  }));
}

/** the numbers on the picker's filters; `inSelected` is what the "Selected" filter shows (filterPool's own test), so its count and its
 *  list agree */
export function poolCounts(courses: SummerCourse[]): { total: number; selectable: number; outstanding: number; selected: number; registered: number; decided: number; inSelected: number } {
  return {
    total: courses.length,
    selectable: courses.filter((c) => c.selectable).length,
    outstanding: courses.filter(isOwed).length,
    selected: courses.filter((c) => c.status === "SELECTED").length,
    registered: courses.filter((c) => c.status === "REGISTERED").length,
    decided: courses.filter((c) => c.verification === "NOT_OUTSTANDING" || c.verification === "REJECTED").length,
    inSelected: courses.filter(inSelectedScope).length,
  };
}

/** the levels the pool holds, ascending, for the picker's Level filter */
export function poolLevels(courses: SummerCourse[]): number[] {
  return [...new Set(courses.map((c) => c.level).filter((l): l is number => typeof l === "number"))].sort((a, b) => a - b);
}

/** "Where did you owe it?": the last six sessions up to and including the Summer's own, newest first, from the University's calendar */
export function lastSessions(names: string[], session: string | null | undefined, n = 6): string[] {
  return [...new Set(names)].filter((s) => !session || s <= session).sort().reverse().slice(0, n);
}

/** the call's cap: the server refuses more than this many distinct courses at once */
export const SELECT_LIMIT = 30;

/* ───────────────────────── money ───────────────────────── */

/** what selecting these courses adds to what is owed: the programme fee once a Summer (unless charged already), and a fee a course */
export function selectionCost(picked: number, account: Pick<SummerAccount, "programmeFeeState"> | null | undefined,
                              fee: { programme_fee: Money; course_fee: Money } | null | undefined): number {
  if (!fee || picked <= 0) return 0;
  const programme = account?.programmeFeeState ? 0 : num(fee.programme_fee);
  return programme + picked * num(fee.course_fee);
}

/** the sum the courses ticked add, as the sticky bar says it: the programme fee once a Summer (unless it is charged already), then a fee a
 *  course — "₦50,000 + 4 × ₦5,000 = ₦70,000", or "4 × ₦5,000 = ₦20,000" when the programme fee stands; its total is selectionCost's */
export function selectionFormula(picked: number, account: Pick<SummerAccount, "programmeFeeState"> | null | undefined,
                                 fee: { programme_fee: Money; course_fee: Money } | null | undefined): string {
  if (!fee || picked <= 0) return "";
  const total = selectionCost(picked, account, fee);
  return account?.programmeFeeState
    ? `${picked} × ${naira(fee.course_fee)} = ${naira(total)}`
    : `${naira(fee.programme_fee)} + ${picked} × ${naira(fee.course_fee)} = ${naira(total)}`;
}

/** the itemised charges of the Fees panel: the server's lines, else (an older answer) built from the account and the selected courses */
export function chargeLines(d: Pick<MySummer, "summary" | "account" | "courses">): SummerLine[] {
  if (d.summary?.lines) return d.summary.lines;
  const lines: SummerLine[] = [];
  const a = d.account;
  if (a?.programmeFeeState) lines.push({ kind: "PROGRAMME", code: null, title: "Programme fee", amount: a.programmeFee, state: a.programmeFeeState });
  for (const c of d.courses ?? []) {
    if (c.status === "SELECTED" || c.status === "REGISTERED") {
      lines.push({ kind: "COURSE", code: c.course_code, title: c.title, amount: c.course_fee, state: c.status === "REGISTERED" ? "PAID" : "DUE", verification: c.verification ?? null });
    }
  }
  return lines;
}

/** "₦50,000 + 4 × ₦5,000 = ₦70,000": the server's own sum, from summary.formula (or the three figures); the total is the server's when it
 *  gives one */
export function feeFormula(x: Pick<SummerSummary, "formula"> | SummerFormula | null | undefined): string {
  if (!x) return "";
  const f: SummerFormula | undefined = "formula" in x ? x.formula : (x as SummerFormula);
  if (!f) return "";
  const total = f.total != null && f.total !== "" ? num(f.total) : num(f.programme) + f.courses * num(f.perCourse);
  return `${naira(f.programme)} + ${f.courses} × ${naira(f.perCourse)} = ${naira(total)}`;
}

/** the state of one charge line, said plainly */
export function chargeStateWord(s: string | null | undefined): string {
  return s === "PAID" ? "Paid" : s === "DUE" ? "Owed" : s === "CANCELLED" ? "Cancelled" : s ? s.toLowerCase() : "—";
}

/** "Selected 4 · pending verification 3 · confirmed 1 · not outstanding or rejected 0 · registered 2 · units 12 · payable ₦20,000" */
export function countsLine(s: SummerSummary | null | undefined): string {
  if (!s) return "";
  const el = s.electives ?? 0;
  return `Selected ${s.selected} · pending verification ${s.pending} · confirmed ${s.confirmed}${el > 0 ? ` · electives ${el}` : ""} · not outstanding or rejected ${s.notOutstanding + s.rejected} · registered ${s.registered} · units ${s.units} · payable ${naira(s.due)}`;
}

/* ───────────────────────── the student's page: one sentence, the notes ───────────────────────── */

/** "1 December 2026" from a calendar date */
export function dayWord(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** the plain note under the next step when no earlier result is on the portal: a missing result is never read as nothing owed */
export const INCOMPLETE_RESULTS_WORD = "Your earlier results may not all be on the portal yet. Select the courses you believe you still owe; the Academic Office will verify them. Nothing here says you owe nothing.";

/** the note is shown to an eligible student whose results show no course owed */
export function incompleteResultsNote(d: Pick<MySummer, "eligibility">): string | null {
  return d.eligibility?.eligible && (d.eligibility.outstanding ?? 0) === 0 ? INCOMPLETE_RESULTS_WORD : null;
}

/** the student's next step, in words (the page and the dashboard's card read it from the server's summary) */
export function nextStep(d: MySummer, today: string = new Date().toISOString().slice(0, 10)): string {
  const a = d.account;
  const s = d.summary;
  const p = d.period;
  if (!p) return "No Summer Semester is set.";
  const due = num(s?.due ?? a?.due);
  const paid = num(s?.paid ?? a?.paid);
  const took = due > 0 || paid > 0 || (s?.selected ?? 0) > 0;
  if (!d.eligibility?.eligible && !took) return notEligibleWord(d.eligibility?.reason);
  // V739: after the close nothing more is taken — an unpaid selection is removed, never "paid"
  if (due > 0) return p.open_now ? `Pay ${naira(due)} to register the courses you selected.` : "Registration is closed: remove the course you selected and did not pay; nothing more is taken.";
  if (!p.open_now) {
    // V739: an open or planned Summer before its window says when it opens, not that it is closed
    if (p.state !== "CLOSED" && p.registration_opens && today < p.registration_opens.slice(0, 10)) return `Registration opens on ${dayWord(p.registration_opens)}.`;
    return p.state === "PLANNED" ? "Registration has not opened yet." : "Registration is closed.";
  }
  if (!d.fee) return "The Bursary has not published the Summer Semester fees yet.";
  const registered = s?.registered ?? a?.coursesPaid ?? 0;
  const pending = s?.pending ?? 0;
  if (registered > 0 && pending > 0) return `${plural(registered, "course")} registered, ${pending} waiting for the Academic Office to verify.`;
  if (d.courses && d.courses.length > 0 && !d.courses.some((c) => c.selectable)) return "Nothing more can be selected now.";
  if (registered > 0) return `${plural(registered, "course")} registered. You may select more courses while registration is open.`;
  return "Search your programme's courses and select the ones you believe you still owe, then pay. The Academic Office verifies each against your record.";
}

/** the dashboard's card shows for a student the Summer is for, and for one who has anything selected, decided or registered in it */
export function showSummerCard(d: MySummerCard | null | undefined): boolean {
  if (!d?.period) return false;
  const s = d.summary;
  const took = !!s && (s.selected > 0 || s.notOutstanding > 0 || s.rejected > 0 || s.registered > 0 || num(s.due) > 0 || num(s.paid) > 0);
  if (took) return true;
  return !!d.eligibility?.eligible && d.period.state !== "CLOSED";
}

/** the card's title: "Summer Semester 2025/2026 · SPILLOVER STUDENT" */
export function cardTitle(d: MySummerCard): string {
  const s = d.period?.session ?? d.session ?? "";
  return `Summer Semester ${s}${d.eligibility?.eligible && d.eligibility.category ? ` · ${categoryPill(d.eligibility.category)}` : ""}`;
}

export const PERIOD_WORD: Record<string, [string, Tone]> = {
  PLANNED: ["Planned", "grey"],
  OPEN: ["Open", "ok"],
  CLOSED: ["Closed", "bad"],
};

export function periodWords(p: SummerPeriod | null | undefined): [string, Tone] {
  if (!p) return ["Not set", "grey"];
  if (p.state === "OPEN" && p.open_now === false) return ["Open — outside its dates", "warn"];
  return PERIOD_WORD[p.state] ?? [p.state, "grey"];
}

/** the payment state of a row on the desk */
export const PAYMENT_STATE_WORD: Record<string, [string, Tone]> = {
  NOT_STARTED: ["Not started", "grey"],
  UNPAID: ["Unpaid", "bad"],
  PART_PAID: ["Part paid", "warn"],
  PAID: ["Paid", "ok"],
};

export function paymentStateWords(s: string | null | undefined): [string, Tone] {
  return (s && PAYMENT_STATE_WORD[s]) || ["—", "grey"];
}

export const FEE_STATE_WORD: Record<string, [string, Tone]> = {
  DRAFT: ["Draft", "warn"],
  PUBLISHED: ["Published", "ok"],
  WITHDRAWN: ["Withdrawn", "grey"],
};

/** the session's Summer path segment pair: "2025/2026" → "2025/2026" (the API takes /{session}/{year}) */
export function sessionPath(session: string): string {
  return session.split("/").map(encodeURIComponent).join("/");
}

/* ───────────────────────── the Academic Office's desk ───────────────────────── */

/** the offices that may decide a selection, set a period and act (the API's SETTERS); every other reader sees the desk without the bars */
export const SETTER_OFFICES = ["academic", "registrar", "dregistrar", "super"];
export function maySetSummer(office: string | null | undefined): boolean {
  return SETTER_OFFICES.includes(office ?? "");
}

export type DeskView = "review" | "students" | "reports" | "electives" | "courses" | "period";
export const DESK_VIEWS: { id: DeskView; label: string }[] = [
  { id: "review", label: "Verification" },
  { id: "students", label: "Students" },
  { id: "reports", label: "Reports" },
  { id: "electives", label: "Electives" },
  { id: "courses", label: "Courses" },
  { id: "period", label: "Period and acts" },
];

/** the view the address asks for, else Verification for the offices that verify and Students for those that read */
export function deskView(raw: string | string[] | undefined, maySet: boolean): DeskView {
  const v = typeof raw === "string" ? raw : "";
  return (DESK_VIEWS.find((x) => x.id === v)?.id) ?? (maySet ? "review" : "students");
}

/** what the desk's page reads for the view shown: the view's own reads for a session whose Summer is set ("view"); for a session with
 *  no Summer yet, the Period and acts tab of an office that may set one is built with no period and nothing read of it ("new-period":
 *  the form sets the Summer of that session; only the authorisations to look at again are read); anything else reads nothing and the
 *  desk says the session has no Summer Semester yet ("none") */
export function deskReads(view: DeskView, known: boolean, maySet: boolean): "view" | "new-period" | "none" {
  if (known) return "view";
  return view === "period" && maySet ? "new-period" : "none";
}

/** the queue's states, as the chips say them */
export const STATE_FILTER_WORD: Record<string, string> = {
  PENDING_VERIFICATION: "Pending", CONFIRMED_OUTSTANDING: "Confirmed", NOT_OUTSTANDING: "Not outstanding", REJECTED: "Rejected", ANY: "Any",
};
export const FLAG_FILTER_WORD: Record<string, string> = { REVIEW: "Needs review", CLARIFICATION: "Clarification asked" };
/** staff screens may name the basis; a student's never says "carry-over" of a course the student selected */
export const BASIS_WORD: Record<SummerBasis, string> = { CARRY_OVER: "Carry-over", AUTHORISED: "Authorised", STUDENT_SELECTED: "Student-selected", ELECTIVE: "Elective" };

const QUEUE_KEYS = ["faculty", "dept", "programme", "level", "state", "evidence", "flag", "basis", "paid", "q"] as const;
const ROSTER_KEYS = ["faculty", "dept", "programme", "level", "category", "pay", "reg", "scope", "q"] as const;
const REPORT_KEYS = ["group", "faculty", "dept", "programme", "level", "category", "state", "pay", "reg"] as const;
export const QUEUE_PARAMS = QUEUE_KEYS;
export const ROSTER_PARAMS = ROSTER_KEYS;
export const REPORT_PARAMS = REPORT_KEYS;

const ALLOWED: Record<string, string[] | "number" | "text"> = {
  state: ["PENDING_VERIFICATION", "CONFIRMED_OUTSTANDING", "NOT_OUTSTANDING", "REJECTED", "ANY"],
  evidence: ["RESULT_FAILED", "RESULT_PASSED", "RESULT_AWAITED", "NO_RESULT", "CLEARED_BY_TRANSFER"],
  flag: ["REVIEW", "CLARIFICATION"],
  basis: ["CARRY_OVER", "AUTHORISED", "STUDENT_SELECTED", "ELECTIVE"],
  paid: ["PAID", "UNPAID"],
  pay: ["NOT_STARTED", "UNPAID", "PART_PAID", "PAID"],
  reg: ["REGISTERED", "NOT_REGISTERED"],
  scope: ["SELECTED", "ELIGIBLE", "ALL"],
  category: ["FINAL_YEAR", "SPILLOVER", "AUTHORISED"],
  group: ["ALL", "FACULTY", "DEPARTMENT", "PROGRAMME", "LEVEL", "CATEGORY"],
  level: "number",
  faculty: "text", dept: "text", programme: "text", q: "text",
};

/** the filters of an address, each kept only when its value is one the API takes (never forwarded as the person typed it) */
export function pickFilters(sp: Record<string, string | string[] | undefined>, keys: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of keys) {
    const raw = sp[k];
    const v = typeof raw === "string" ? raw.trim() : "";
    if (!v) continue;
    const rule = ALLOWED[k];
    if (Array.isArray(rule)) { if (rule.includes(v)) out[k] = v; continue; }
    if (rule === "number") { if (/^\d{2,4}$/.test(v)) out[k] = v; continue; }
    if (k === "q") { out[k] = v.slice(0, 80); continue; }
    if (/^[A-Za-z0-9 ._&/-]{1,60}$/.test(v)) out[k] = v;
  }
  return out;
}

/** the page number of an address (1-based), at least 1 */
export function pageOf(raw: string | string[] | undefined): number {
  const n = typeof raw === "string" ? Number(raw) : 1;
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : 1;
}

/** a query string from the values given, leaving out what is empty */
export function queryString(values: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) if (v !== null && v !== undefined && String(v) !== "") q.set(k, String(v));
  return q.toString();
}

/** the desk's own address for a view with its filters: the session, the view, the filters and the page (1 is left out) */
export function deskHref(session: string | null, view: DeskView, filters: Record<string, string> = {}, page = 1): string {
  const qs = queryString({ session, view, ...filters, page: page > 1 ? page : null });
  return `/summer${qs ? `?${qs}` : ""}`;
}

/** the queue's default state: the work to do for the offices that verify, everything for those that read */
export function defaultQueueState(maySet: boolean): string {
  return maySet ? "PENDING_VERIFICATION" : "ANY";
}

/** a row as the decision's preview reads it: the queue's own charge columns (registration.summer_queue) */
export interface DecisionPreviewRow {
  student_id?: string | null; charge_state?: string | null;
  /** the amount of the selection's own live COURSE charge (DUE or PAID); null when it has none */
  charge_amount?: Money;
  /** the amount of the student's PAID programme charge of the session; null when none is PAID */
  programme_fee_paid?: Money;
  /** how many of the student's selections of the session hold a COURSE charge that is DUE or PAID */
  courses_standing?: number | string | null;
}

const given = (m: unknown): boolean => m != null && m !== "";

/** what the Office is told before it decides Not outstanding or Reject, from the rows ticked: the fee of each paid course is held as a
 *  Summer credit and its entry withdrawn, and — as registration.summer_verify does — a student's paid programme fee is held too when
 *  the decision takes the last of their courses that stand (a selection whose course charge is DUE or PAID). The sum is given only when
 *  every paid row says its amount and, for each student with a paid programme fee, how many of their courses stand; otherwise the words
 *  say what is held without a figure, never a guess. */
export function decisionPreview(rows: DecisionPreviewRow[]): { count: number; paid: number; amount: number | null; programme: number; programmeStudents: number; sentence: string } {
  const paidRows = rows.filter((r) => r.charge_state === "PAID");
  const coursesKnown = paidRows.every((r) => given(r.charge_amount));
  const courseSum = paidRows.reduce((s, r) => s + num(r.charge_amount), 0);
  // the programme fee: for each student, the rows ticked that hold a live course charge, against how many of theirs stand
  const live = new Map<string, DecisionPreviewRow[]>();
  for (const r of rows) {
    if (r.charge_state !== "PAID" && r.charge_state !== "DUE") continue;
    const k = r.student_id ?? "";
    const list = live.get(k);
    if (list) list.push(r); else live.set(k, [r]);
  }
  let programme = 0;
  let programmeStudents = 0;
  let programmeKnown = true;
  for (const list of live.values()) {
    const fee = list.find((r) => given(r.programme_fee_paid))?.programme_fee_paid;
    if (!given(fee)) continue;                                    // no programme fee paid: nothing of it to hold
    const standing = list.find((r) => given(r.courses_standing))?.courses_standing;
    if (!given(standing)) { programmeKnown = false; continue; }
    if (list.length >= Number(standing)) { programme += num(fee); programmeStudents += 1; }
  }
  const amount = coursesKnown && programmeKnown ? courseSum + programme : null;
  const head = `${plural(rows.length, "course")}, ${paidRows.length} paid`;
  const programmeWords = `the programme fee of ${plural(programmeStudents, "student")} whose last Summer course it takes (${naira(programme)})`;
  const unknownProgramme = "A paid programme fee is held too when the decision takes a student's last Summer course.";
  let sentence: string;
  if (amount !== null) {
    sentence = amount === 0 && paidRows.length === 0
      ? `${head}: nothing has been paid, so nothing is held.`
      : paidRows.length > 0
        ? `${head}: ${naira(amount)} will be held as Summer credit and the entries withdrawn.${programme > 0 ? ` That includes ${programmeWords}.` : ""}`
        : `${head}: ${naira(amount)} will be held as Summer credit: ${programmeWords}.`;
  } else if (paidRows.length === 0) {
    sentence = `${head}: no course has been paid. ${unknownProgramme}`;
  } else {
    sentence = `${head}: the fee of each paid course will be held as Summer credit and its entry withdrawn.`
      + (!programmeKnown ? ` ${unknownProgramme}` : programme > 0 ? ` So is ${programmeWords}.` : "");
  }
  return { count: rows.length, paid: paidRows.length, amount, programme, programmeStudents, sentence };
}

/** the reason a decision needs: ten characters or more, trimmed (the student is shown it) */
export const REASON_MIN = 10;
export function reasonOk(reason: string | null | undefined): boolean {
  return (reason ?? "").trim().length >= REASON_MIN;
}

/** the ids in chunks of at most n (the API takes 200 a decision) */
export function chunk<T>(items: T[], n = 200): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

/** the file name a download carries, from its Content-Disposition (never a path) */
export function dispositionName(header: string | null | undefined, fallback: string): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header ?? "");
  const name = m ? decodeURIComponent(m[1]).replace(/[\\/]/g, "-").trim() : "";
  return name || fallback;
}

/** the queue's row — registration.summer_queue, as the API gives it */
export interface SummerSelectionRow {
  total?: number; selection_id: string; student_id: string; matric_no: string | null; name: string; programme: string | null;
  dept_code: string | null; faculty_code: string | null; level: number | null; summer_level: number | null; category: string | null;
  course_code: string; title: string | null; units: number | null; course_semester: number | null; original_session: string | null;
  original_semester: number | null; original_source: "RESULTS" | "STUDENT" | null; basis: SummerBasis; state: Verification;
  verified_via: VerifiedVia | null; decision_reason: string | null; evidence: Evidence | null; evidence_at: string | null; needs_review: boolean;
  review_flag: ReviewFlag | null; clarification_open: boolean; clarification_note: string | null; student_note: string | null;
  /** V799: the student chose the course while a pass of it was on record; the portal never takes it back for that pass (no flag), the Office decides it */
  selected_over_pass?: boolean | null;
  /** V798: the student says they passed it and the Academic Office has not answered (a claimed carry-over is Confirmed, so the Pending tab does not list it) */
  claim_open?: boolean; passed_claim_at?: string | null; passed_claim_kept_at?: string | null; passed_claim_kept_reason?: string | null;
  /** the claim's own words, from the write-once history (the student's note column is overwritten by a reply) */
  passed_claim_note?: string | null;
  charge_state: string | null; entry_live: boolean | null; selected_at: string | null; decided_office: string | null; decided_at: string | null;
  /** the amount of the selection's own live COURSE charge (DUE or PAID); null when it has none — with the two below, the sum a decision holds */
  charge_amount?: Money;
  /** the amount of the student's PAID programme charge of the session; null when none is PAID */
  programme_fee_paid?: Money;
  /** how many of the student's selections of the session hold a COURSE charge that is DUE or PAID */
  courses_standing?: number | null;
}
export interface SummerFacet { code: string; name: string }
export interface SummerSelectionsView {
  session: string; total: number; page: number; size: number; rows: SummerSelectionRow[];
  facets: { faculties: SummerFacet[]; departments: SummerFacet[]; programmes: SummerFacet[]; levels: number[] };
  counts: { PENDING_VERIFICATION: number; CONFIRMED_OUTSTANDING: number; NOT_OUTSTANDING: number; REJECTED: number; review: number; clarification: number; claim?: number };
}
export interface SummerDecideAnswer { batch: string; decided: number; unchanged: number; credited: Money; /** V796: what of it paid courses the student had selected and not paid */ appliedFromCredit?: Money; withdrawn: number; refused: { id: string; code: string; message: string }[] }
export interface SummerReconcileAnswer { read: number; left: number; confirmed: number; takenBack: number; flagged: number; reverted: number; unchanged: number; since?: string }
export interface SummerReviewRow {
  id?: string; batch_ref: string; action: string; from_state: string | null; to_state: string | null; via: string; evidence: string | null; reason: string | null;
  note: string | null; money_effect: string; credit_amount: Money; removal_ref: string | null; actor_id?: string | null; actor_name?: string | null; actor_office: string | null; at: string;
}
export interface SummerSelectionDetail {
  selection: SummerSelectionRow;
  student: { id: string; number: string | null; name: string; programme: string | null; department: string | null; faculty: string | null; level: number | null; summerLevel: number | null; category: string | null };
  evidenceRows: { course_code: string; session: string; semester: number; outcome: string | null; points: number | null }[];
  history: SummerReviewRow[];
  others: { selection_id: string; course_code: string; title: string | null; units: number | null; basis: SummerBasis; state: Verification; evidence: Evidence | null; needs_review: boolean }[];
  charge: { state: string | null; amount: Money; paidReference: string | null; receiptNo: string | null } | null;
}

/** the roster's row — registration.summer_roster, as the API gives it */
export interface SummerRosterRow {
  total?: number; student_id: string; matric_no: string | null; name: string; programme_code: string | null; programme: string | null; dept_code: string | null;
  department: string | null; faculty_code: string | null; faculty: string | null; level: number | null; summer_level: number | null; eligible: boolean | null;
  category: string | null; reason: string | null; results: number | null; selected: number; pending: number; confirmed: number; not_outstanding: number;
  rejected: number; flagged: number; clarifications: number; courses_paid: number; units: number; programme_fee_due: Money; programme_fee_paid: Money;
  course_fees_due: Money; course_fees_paid: Money; payment_state: string; registration_status: string | null; courses_registered: number;
  results_published: number; results_passed: number; results_failed: number;
}
/** the figures over the whole roster (the ALL row of summer_report, with the names V735 gave the ones that survive): each may be absent */
export interface SummerRosterSummary {
  eligible?: number; commenced?: number; completed?: number; registeredCourses?: number; owing?: number; paid?: number;
  programmeFeesPaid?: Money; courseFeesPaid?: Money; feesOutstanding?: Money; resultsPublished?: number; resultsPassed?: number; resultsFailed?: number;
  missingHistoryStudents?: number; pending?: number; confirmed?: number; notOutstanding?: number; rejected?: number; coursesSelected?: number; creditsOpen?: Money; feesPaid?: Money;
}
export interface SummerIssue { id: string; student_id: string; number: string | null; name: string; course_code: string | null; error: string; raised_at: string; reference: string | null }
export interface SummerRosterView {
  session: string; period: SummerPeriod | null; identifiedAt: string | null; total: number; page: number; size: number; rows: SummerRosterRow[];
  issues?: SummerIssue[]; summary: SummerRosterSummary | null;
}

/** a report row: the figures of one group of students (registration.summer_report, camelCase) */
export interface SummerReportRow {
  groupCode: string | null; groupName: string | null; eligible: number; eligibleFinalYear: number; eligibleSpillover: number; eligibleAuthorised: number;
  missingHistoryStudents: number; studentsSelected: number; coursesSelected: number; pending: number; confirmed: number; notOutstanding: number; rejected: number;
  clarifications: number; flagged: number; registeredStudents: number; registeredCourses: number; unitsSelected: number; studentsNotStarted: number;
  studentsUnpaid: number; studentsPartPaid: number; studentsPaid: number; feesPaid: Money; feesDue: Money; creditsOpen: Money; selectionsNoResult: number;
}
export interface SummerReportView { session: string; group: string; rows: SummerReportRow[]; scope?: { office: string | null; faculty: string | null; dept: string | null }; at?: string | null }

/** "students_part_paid" → "studentsPartPaid" on the keys of a row, so a report row reads the same whichever spelling the API used */
export function camelKeys<T = Record<string, unknown>>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())] = v;
  return out as T;
}

const REPORT_NUMBERS = ["eligible", "eligibleFinalYear", "eligibleSpillover", "eligibleAuthorised", "missingHistoryStudents", "studentsSelected", "coursesSelected", "pending",
  "confirmed", "notOutstanding", "rejected", "clarifications", "flagged", "registeredStudents", "registeredCourses", "unitsSelected", "studentsNotStarted", "studentsUnpaid",
  "studentsPartPaid", "studentsPaid", "selectionsNoResult"] as const;

/** a report row as the screen reads it: camelCase, every count a number (a figure the API left out is 0) */
export function reportRow(raw: Record<string, unknown>): SummerReportRow {
  const r = camelKeys<Record<string, unknown>>(raw);
  const out: Record<string, unknown> = { groupCode: r.groupCode ?? null, groupName: r.groupName ?? null, feesPaid: r.feesPaid ?? 0, feesDue: r.feesDue ?? 0, creditsOpen: r.creditsOpen ?? 0 };
  for (const k of REPORT_NUMBERS) out[k] = Number(r[k] ?? 0);
  return out as unknown as SummerReportRow;
}

/** the sum of a column of report rows, for the totals line of a grouped report */
export function reportTotal(rows: SummerReportRow[], key: (typeof REPORT_NUMBERS)[number] | "feesPaid" | "feesDue" | "creditsOpen"): number {
  return rows.reduce((s, r) => s + num(r[key] as Money), 0);
}

/** one line saying whose figures a report shows, for an office held to its own unit */
export function scopeLine(scope: { office?: string | null; faculty?: string | null; dept?: string | null } | null | undefined): string | null {
  if (!scope) return null;
  if (scope.dept) return `Your office sees the department ${scope.dept} only.`;
  if (scope.faculty) return `Your office sees the faculty ${scope.faculty} only.`;
  return null;
}

/** the decisions of the bulk bar, with the words the dialog and the notice use */
export const DECISION_WORD: Record<string, { label: string; done: string; needsReason: boolean }> = {
  CONFIRM: { label: "Confirm", done: "confirmed outstanding", needsReason: false },
  NOT_OUTSTANDING: { label: "Not outstanding", done: "found not outstanding", needsReason: true },
  REJECT: { label: "Reject", done: "rejected", needsReason: true },
  REOPEN: { label: "Reopen", done: "reopened", needsReason: false },
  /** V798: the student says they passed a paid course; the Office keeps it registered, with a reason the student reads */
  KEEP: { label: "Keep registered", done: "kept on the registration", needsReason: true },
};

/** what the Reopen dialog says (V808). A decided course goes back to pending verification. The database refuses the Reopen of a PAID course that the Summer decision itself took off the
 *  registration (SUMMER_DECIDED_PAID): the student's own choice is the way back (V807). A course the Director of ICT had taken off, whose removal the decision adopted, is reopened by the Academic
 *  Office once it is decided: until then the course is flagged as taken off the registration and accepts only Not outstanding or Reject (SUMMER_ENTRY_REMOVED). The fee the decision held stays a Summer
 *  credit and pays it when the student chooses it again, and the entry then returns and the Director's removal is marked undone. A course the student's pool no longer holds is refused until the
 *  Office authorises it (SUMMER_NOT_IN_POOL). Neither the queue's rows nor the drawer's say which of the two a course is, so the dialog says both and the database answers per row */
export const REOPEN_DIALOG_NOTE = "The selection goes back to pending verification. A paid course that the Summer decision itself (Not outstanding or Reject) took off the registration cannot be reopened here: "
  + "the student chooses it again, and it then comes back to pending verification. A course the Director of ICT had taken off the registration can be reopened here once the Office has decided it "
  + "Not outstanding or Rejected; until then it accepts only those two decisions. The student is told they may choose it again, and the fee held as a Summer credit pays it when they do; "
  + "the course then returns to the registration and the Director's removal is marked undone. A course the student's pool no longer holds is refused until the Academic Office authorises it.";

/** the Summer's own words of a review row's action in the selection's history */
export const REVIEW_ACTION_WORD: Record<string, string> = {
  CONFIRMED: "Confirmed", NOT_OUTSTANDING: "Found not outstanding", REJECTED: "Rejected", REOPENED: "Reopened", CLARIFICATION_ASKED: "Clarification asked",
  CLARIFICATION_ANSWERED: "Student answered", FLAGGED: "Flagged for review", FLAG_CLEARED: "Flag cleared",
  PASSED_CLAIMED: "Student says they passed it", CLAIM_KEPT: "Kept on the registration",
};

/* ───────────────────────── the Summer's examination session on the examinations desk ───────────────────────── */

/** the place of the Summer Semester's examination session: the third semester's main, full-time sitting of a session (the row
 *  registration.summer_set_period dates and the Summer's examination gate reads) */
export function isSummerSitting(e: { semester: number | string; kind: string; stream?: string | null }): boolean {
  return Number(e.semester) === 3 && e.kind === "MAIN" && (e.stream ?? "REGULAR") === "REGULAR";
}

/** what the examinations desk's edit may do to a row's session, semester, type and students, from the Summer's examination gate (V779,
 *  SUMMER_EXAM_IDENTITY): "summer-fixed" — the Summer's own sitting, open or with its sheets released, keeps its place; "into-summer" —
 *  an open or released row the edit would move into that place (refused for a session that has a Summer); null — nothing of the
 *  Summer's. A row with score sheets keeps its place anyway (the desk's own rule) */
export function summerSittingEdit(
  row: { semester: number; kind: string; stream?: string | null; state: string; sheetsReleasedAt?: string | null },
  to: { semester: number | string; kind: string; stream?: string | null },
): "summer-fixed" | "into-summer" | null {
  const live = row.state === "OPEN" || !!row.sheetsReleasedAt;
  if (!live) return null;
  if (isSummerSitting(row)) return "summer-fixed";
  return isSummerSitting(to) ? "into-summer" : null;
}

/* ───────────────────────── V793: electives in the Summer ───────────────────────── */

/** an elective of the Summer: a course the pool offers as one (source ELECTIVE) or one selected as one (basis ELECTIVE). Which course is an
 *  elective, and whether it may be selected, is the database's (registration.summer_elective_pool, summer_selectable); this only sorts */
export function isElective(c: Pick<SummerCourse, "source" | "basis">): boolean {
  return c.source === "ELECTIVE" || c.basis === "ELECTIVE";
}

/** the pool in two, as the page shows it: the compulsory courses (owed, authorised, or chosen from the programme's structure) and the electives */
export function splitPool(courses: SummerCourse[]): { compulsory: SummerCourse[]; electives: SummerCourse[] } {
  const compulsory: SummerCourse[] = [];
  const electives: SummerCourse[] = [];
  for (const c of courses) (isElective(c) ? electives : compulsory).push(c);
  return { compulsory, electives };
}

/** the filters of the picker applied to the electives: the search and the semester narrow them; the level narrows only an elective that has one (a course
 *  the Academic Office allows has no level of its own in the programme's structure, and is never hidden by the level) */
export function filterElectives(electives: SummerCourse[], f: { q?: string; level?: number | "all" | null; semester?: 1 | 2 | "all" | null }): SummerCourse[] {
  const level = f.level === "all" || f.level == null ? null : f.level;
  const withLevel = level === null ? electives : electives.filter((c) => c.level == null || c.level === level);
  return filterPool(withLevel, { q: f.q, level: "all", semester: f.semester, scope: "all" });
}

/** the electives still to choose (offered, neither selected nor registered: each selectable or with its reason; V807: an elective the Academic Office took off and the
 *  student may choose again is one of them) and the ones the student holds (selected and unpaid, registered, or taken off by the Academic Office and closed to a new choice) */
export function electiveSections(electives: SummerCourse[]): { available: SummerCourse[]; held: SummerCourse[] } {
  const by = (a: SummerCourse, b: SummerCourse) => (a.level ?? 9999) - (b.level ?? 9999) || a.course_code.localeCompare(b.course_code);
  const toChoose = (c: SummerCourse) => c.status === "OUTSTANDING" || (c.status === "TAKEN_OFF" && c.selectable);
  return {
    available: electives.filter(toChoose).sort(by),
    held: electives.filter((c) => !toChoose(c)).sort(by),
  };
}

/** what the TCE panel says, from the server's figures and the courses ticked but not yet selected (the projection moves as the student ticks and
 *  unticks; the server's own figures are the ones that count, and it refuses what passes the cap). Null when the server sent none */
export interface TceView {
  current: number; recorded: boolean; requirement: number | null; reference: string | null; remaining: number | null; met: boolean | null;
  heldUnits: number; heldElectiveUnits: number; pickedUnits: number; pickedElectiveUnits: number; electiveContribution: number;
  /** V799: the units of the courses held or ticked whose results show a pass: in the TCE already, left out of the projection */
  passedUnits: number;
  projected: number; projectedRemaining: number | null; projectedMet: boolean | null;
  cap: number | null; unitsAfter: number; capLeft: number | null; overCap: boolean;
  /** the units of the courses the student is known to owe and has not yet selected: kept back, so an elective never takes the room they need */
  reserved: number;
  /** what the cap is judged against: the units held, the units kept back and the units this call chooses that are not owed courses */
  load: number;
}
export function tceView(t: SummerTce | null | undefined, picked: Pick<SummerCourse, "units" | "source" | "basis" | "evidence" | "verification">[] = [],
                        pool: Pick<SummerCourse, "units" | "source" | "selectable" | "status" | "evidence" | "verification">[] = []): TceView | null {
  if (!t) return null;
  const pickedUnits = picked.reduce((s, c) => s + num(c.units), 0);
  // V799: a course the results show passed is in the TCE already, so ticking it adds nothing to the projection (the server leaves it out once it is held:
  // passedHeldUnits); it is still credit load, so it stays in the units after and in the load
  const passedPickedUnits = picked.filter((c) => c.evidence === "RESULT_PASSED").reduce((s, c) => s + num(c.units), 0);
  const pickedElective = picked.filter(isElective);
  // an elective ticked whose results show a pass is no addition either (the server's electiveUnits, which holds a passed elective once held, is as it sends it)
  const pickedElectiveUnits = pickedElective.filter((c) => c.evidence !== "RESULT_PASSED").reduce((s, c) => s + num(c.units), 0);
  const req = t.requirement?.units ?? null;
  const cap = t.cap ?? null;
  const projected = t.projected + pickedUnits - passedPickedUnits;
  const unitsAfter = t.unitsHeld + pickedUnits;
  // the server judges the cap when the load a call leaves holds an elective: a call that chooses one, or a course of the student's own choosing from the structure
  // while one is held; it keeps back the units of the courses the student owes (a detected failure, a course the Academic Office named) and has not selected, and
  // it never refuses an owed course. The page says it early; the server has the last word.
  // V799: a course the Academic Office named that the student has already passed is not owed, so no room is kept back for it (it counts as chosen load)
  // V807: nor is one the Academic Office decided against (not outstanding, rejected): the Office holds it not owed, so it keeps no room back, and chosen again it is chosen load
  const owed = (c: Pick<SummerCourse, "source" | "evidence" | "verification">) => (c.source === "CARRY_OVER" || c.source === "AUTHORISED") && c.evidence !== "RESULT_PASSED" && !isDecided(c);
  const reserved = pool.filter((c) => owed(c) && c.selectable && c.status === "OUTSTANDING").reduce((s, c) => s + num(c.units), 0);
  const chosenNotOwed = picked.filter((c) => !owed(c)).reduce((s, c) => s + num(c.units), 0);
  const load = t.unitsHeld + reserved + chosenNotOwed;
  const judged = pickedElective.length > 0 || (picked.some((c) => c.source === "STRUCTURE") && t.electiveCourses > 0);
  return {
    current: t.current, recorded: req !== null, requirement: req, reference: t.requirement?.reference ?? null, remaining: t.remaining ?? null, met: t.met ?? null,
    heldUnits: t.unitsHeld, heldElectiveUnits: t.electiveUnits, pickedUnits, pickedElectiveUnits, electiveContribution: t.electiveUnits + pickedElectiveUnits,
    passedUnits: (t.passedHeldUnits ?? 0) + passedPickedUnits,
    projected, projectedRemaining: req === null ? null : Math.max(req - projected, 0), projectedMet: req === null ? null : projected >= req,
    cap, unitsAfter, capLeft: cap === null ? null : Math.max(cap - load, 0), reserved, load,
    overCap: cap !== null && judged && load > cap,
  };
}

/** where the student stands against the programme's requirement, in a word and a tone — never a figure the Academic Office has not recorded */
export function tceStatusWords(v: TceView | null | undefined): [string, Tone] {
  if (!v) return ["TCE not available", "grey"];
  if (!v.recorded) return ["Requirement not recorded", "grey"];
  if (v.met) return ["Requirement met", "ok"];
  if (v.projectedMet) return ["Requirement met once these are passed", "ok"];
  return [`${plural(v.projectedRemaining ?? 0, "unit")} still to earn`, "warn"];
}

/** the credit-unit cap as a line: "At most 24 units once an elective is chosen; 18 held or chosen, 6 left." */
export function capLine(v: TceView | null | undefined): string {
  if (!v || v.cap === null) return "No credit-unit maximum is stated for the Summer.";
  const kept = v.reserved > 0 ? `, ${v.reserved} kept for the courses you owe` : "";
  return `At most ${plural(v.cap, "unit")} once an elective is chosen; ${v.heldUnits} held${kept}, ${v.load - v.heldUnits - v.reserved} chosen, ${v.capLeft} left.`;
}

/** the Academic Office's elective controls (GET /summer/{session}/electives) */
export interface SummerElectiveRule {
  id: string; course_code: string; title: string | null; units: number | null; effect: "ALLOW" | "DENY"; scope: "UNIVERSITY" | "FACULTY" | "DEPARTMENT" | "PROGRAMME";
  scope_code: string | null; scope_name: string | null; level: number | null; reason: string; added_at: string; added_office: string;
  withdrawn_at: string | null; withdrawn_reason: string | null;
}
export interface SummerElectiveControls {
  session: string; period: { session: string; electives_open: boolean; max_units: number | null; max_courses: number | null; state: string } | null; rules: SummerElectiveRule[];
  /** the undergraduate programmes of the register: the only ones a rule, an offer list or a requirement may name */
  programmes: { code: string; name: string }[];
}
export interface SummerTceRequirement {
  id: string; programme_code: string; programme: string; curriculum: string | null; tce_units: number; reference: string; set_at: string; set_office: string;
}
export interface SummerElectiveOffered {
  programme_code: string; programme: string; level: number; course_code: string; title: string | null; units: number | null;
  state: "AVAILABLE" | "DENIED" | "ENDED" | "NOT_OFFERED"; rule_id: string | null;
}

export const RULE_SCOPES: { id: SummerElectiveRule["scope"]; label: string }[] = [
  { id: "PROGRAMME", label: "A programme" }, { id: "DEPARTMENT", label: "A department" }, { id: "FACULTY", label: "A faculty" }, { id: "UNIVERSITY", label: "The whole University" },
];
export function ruleScopeWord(r: Pick<SummerElectiveRule, "scope" | "scope_code" | "scope_name">): string {
  if (r.scope === "UNIVERSITY") return "The whole University";
  const kind = r.scope === "PROGRAMME" ? "Programme" : r.scope === "DEPARTMENT" ? "Department" : "Faculty";
  return `${kind} ${r.scope_name ?? r.scope_code ?? ""}`.trim();
}
export function ruleLevelWord(level: number | null | undefined): string {
  return level ? `${level} Level` : "Every level";
}
export const OFFERED_WORD: Record<SummerElectiveOffered["state"], [string, Tone]> = {
  AVAILABLE: ["Available", "ok"], DENIED: ["Withdrawn by a rule", "bad"], ENDED: ["Course ended", "grey"], NOT_OFFERED: ["Registered on its own terms (GST/EPS or SIWES)", "grey"],
};

/** the elective report: the electives apart from every other course, by group (registration.summer_elective_report, camelCase) */
export interface SummerElectiveReportRow {
  groupCode: string | null; groupName: string | null; studentsSelecting: number; studentsElectives: number; studentsOther: number;
  electiveCourses: number; electiveUnits: number; electiveRegisteredCourses: number; electiveRegisteredUnits: number; electiveFeesPaid: Money; electiveFeesDue: Money;
  otherCourses: number; otherUnits: number; otherRegisteredCourses: number; otherRegisteredUnits: number; otherFeesPaid: Money; otherFeesDue: Money;
}
export interface SummerElectiveReportView { session: string; group: string; rows: SummerElectiveReportRow[]; scope?: { office: string | null; faculty: string | null; dept: string | null }; at?: string | null }
/** the filters the electives view reads from its address (the group is read apart: COURSE is its own) */
export const ELECTIVE_PARAMS = ["faculty", "dept", "programme", "level"] as const;
export const ELECTIVE_GROUPS = ["ALL", "FACULTY", "DEPARTMENT", "PROGRAMME", "LEVEL", "COURSE"] as const;
export const ELECTIVE_GROUP_WORD: Record<(typeof ELECTIVE_GROUPS)[number], string> = {
  ALL: "Every student", FACULTY: "By faculty", DEPARTMENT: "By department", PROGRAMME: "By programme", LEVEL: "By level", COURSE: "By course",
};
const ELECTIVE_NUMBERS = ["studentsSelecting", "studentsElectives", "studentsOther", "electiveCourses", "electiveUnits", "electiveRegisteredCourses", "electiveRegisteredUnits",
  "otherCourses", "otherUnits", "otherRegisteredCourses", "otherRegisteredUnits"] as const;
/** a report row as the screen reads it: every count a number */
export function electiveReportRow(raw: Record<string, unknown>): SummerElectiveReportRow {
  const r = camelKeys<Record<string, unknown>>(raw);
  const out: Record<string, unknown> = { groupCode: r.groupCode ?? null, groupName: r.groupName ?? null, electiveFeesPaid: r.electiveFeesPaid ?? 0, electiveFeesDue: r.electiveFeesDue ?? 0,
    otherFeesPaid: r.otherFeesPaid ?? 0, otherFeesDue: r.otherFeesDue ?? 0 };
  for (const k of ELECTIVE_NUMBERS) out[k] = Number(r[k] ?? 0);
  return out as unknown as SummerElectiveReportRow;
}
/** the sum of a column of the elective report, for its totals line */
export function electiveReportTotal(rows: SummerElectiveReportRow[], key: (typeof ELECTIVE_NUMBERS)[number] | "electiveFeesPaid" | "electiveFeesDue" | "otherFeesPaid" | "otherFeesDue"): number {
  return rows.reduce((s, r) => s + num(r[key] as Money), 0);
}

/* ───────────────────────── V798 · "I passed this course": a paid carry-over the student says they passed ───────────────────────── */

/** what the student told the Office about a course, if anything */
export function claimOf(claims: SummerClaim[] | undefined | null, code: string): SummerClaim | null {
  return (claims ?? []).find((k) => k.course_code === code) ?? null;
}

/** whether the page offers "I passed this course" on a row: the server says the student may now (a PAID carry-over on the registration, still Pending or Confirmed,
 *  nothing flagged, nothing said yet, no mark of the Summer class: `claimable`), no pass on record and nothing said yet. The database decides again at the claim.
 *  An unpaid selection has Remove. */
export function claimOffered(c: Pick<SummerCourse, "claimable" | "evidence" | "course_code">, claims: SummerClaim[] | undefined | null): boolean {
  return c.claimable === true && c.evidence !== "RESULT_PASSED" && !claimOf(claims, c.course_code);
}

/** a refusal of a claim after which the page reads the server again: the claim was made elsewhere, the Office has answered or decided it, or the course is no
 *  longer one the student may claim (the page's button was drawn from figures the server has since changed) */
export function claimRefreshOn(problem: { code?: string | null }): boolean {
  return /^SUMMER_(CLAIM_(WAITING|KEPT|FLAGGED|UNPAID|NOT_CARRY_OVER|NOT_REGISTERED|ON_RECORD|SAT)|DECIDED|NOT_SELECTED)$/.test(problem.code ?? "");
}

/** whether the Office may Keep a waiting claim registered from what the drawer shows: not over a pass on record and not once the course has been taken off the
 *  registration (the database refuses both, SUMMER_PASSED_KEEP and SUMMER_ENTRY_REMOVED) */
export function keepOffered(sel: { claim_open?: boolean; evidence?: Evidence | null; review_flag?: string | null }): boolean {
  return sel.claim_open === true && sel.evidence !== "RESULT_PASSED" && sel.review_flag !== "ENTRY_REMOVED" && sel.review_flag !== "PASSED_ON_RECORD";
}

/** whether the drawer offers Reopen on a selection (V808): a course the Director of ICT took off the registration and the Office has not yet decided is flagged ENTRY_REMOVED and accepts only
 *  Not outstanding or Reject (SUMMER_ENTRY_REMOVED), so Reopen is not offered there; once decided (Not outstanding or Rejected) it is. A pending selection has nothing to reopen. The bulk bar
 *  does not use this: it acts on many rows and the database answers per row */
export function reopenOffered(sel: { state?: string | null; review_flag?: string | null }): boolean {
  if (sel.state === "PENDING_VERIFICATION") return false;
  return !(sel.review_flag === "ENTRY_REMOVED" && sel.state !== "NOT_OUTSTANDING" && sel.state !== "REJECTED");
}

/** a claim in the student's own words, by where it stands */
export function claimWords(k: SummerClaim): string {
  if (k.state === "KEPT") return `The Academic Office kept it registered: ${k.kept_reason ?? ""}`.trim();
  if (k.state === "DECIDED") return "You said you passed this course. The Academic Office decided it; its reason is above.";
  return "Waiting for the Academic Office: you say you passed this course. It stays registered until the Academic Office decides; you will be told either way.";
}
