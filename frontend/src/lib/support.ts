/** Student record support for the ICT Support Desk (V334): the shapes the support desk's screens share. A CPO sees
 *  students within the scope of their postings and does only what the Head granted the posting. */
import { mayDropStale } from "./carry-state.ts";

export const CAPABILITIES: Record<string, [string, string]> = {
  VIEW_STUDENT: ["View student records", "The profile, the academic record, the registration, the history and the tickets of students within scope"],
  EDIT_CONTACT: ["Edit contact details", "Phone numbers, email, addresses, state of residence — the open contact fields"],
  EDIT_PERSONAL: ["Edit personal details", "Preferred name, marital status, religion, place of birth and the other open personal fields"],
  EDIT_FAMILY: ["Edit family, guardian and sponsor", "Parents, guardian, next of kin, sponsorship and scholarship — the open family and origin fields"],
  EDIT_PHOTO: ["Replace the photograph", "A replacement passport photograph, previewed before it is saved"],
  REQUEST_CHANGE: ["Request a Registry change", "Raise a change of nationality, state of origin or LGA for the Registry to decide; never written directly"],
  VIEW_PAYMENTS: ["View payment status", "Fees position, references and receipts — read only; the Bursary resolves payments"],
  VIEW_DOCUMENTS: ["View documents", "Admission documents, issued documents and receipts"],
  MANAGE_REGISTRATION: ["Manage course registration", "Choose, add, drop and submit through the registration engine's own rules"],
  EXPORT_STUDENTS: ["Export lists", "Excel and PDF of a student list within scope"],
  OVERRIDE_REGISTRATION: ["Support override of course registration", "Set aside only the registration window or the engine's menu, on the student's ticket, with a reason — never fees, units, GST, a mark or a closed semester"],
  RESET_PASSWORD: ["Reset student passwords", "Send the portal's own reset link, or issue a one-time temporary password at the desk on a ticket; a password is never seen or recorded"],
  INVESTIGATE_PAYMENT: ["Investigate payments", "Search payments by any number and read the gateway, finance, entitlement and verification diagnosis"],
  VERIFY_PAYMENT: ["Verify payments with the gateway", "Ask the gateway again through the payment service; it settles the original reference only"],
  SYNC_ENTITLEMENT: ["Refresh payment entitlement", "Re-apply what a confirmed payment entitles; never a payment, never a credit"],
  REGENERATE_RECEIPT: ["Regenerate receipts", "Tell the student a confirmed payment's receipt is ready; the number and the amount stay the Bursary's"],
  CREATE_TICKET: ["Raise tickets for students", "Open a support ticket on the student's behalf at the desk"],
  VIEW_SUPPORT_AUDIT: ["Read the support audit", "Every support act across the students within scope"],
  VIEW_ALLOCATIONS: ["View course allocations", "The classes of the posting's faculty or department, who teaches each, the lecturers' loads and the allocation history"],
  ALLOCATE_COURSES: ["Allocate and reassign lecturers", "Allocate a class's lead lecturer, reassign it with a reason, add a co-lecturer, name the second examiner — through the allocation engine's checks"],
  REMOVE_ALLOCATIONS: ["Remove a co-lecturer", "Take a co-lecturer off a class, with a reason; the history keeps that they taught it"],
  BULK_ALLOCATE: ["Bulk course allocation", "Validate and import an allocation spreadsheet, each row held to the posting's scope"],
  BULK_RESET_PASSWORD: ["Bulk password reset", "Reset many students at once to the matriculation number (a postgraduate student just admitted: the admission number), changed at the next sign-in — only students within the posting's scope, each checked, with a reason"],
  BULK_RESET_FROM_TICKETS: ["Password reset from tickets", "Tick login and password tickets on the queue and reset their students together — one reset a student, the tickets resolved with it; only tickets of students within the posting's scope"],
  VIEW_PROGRAMME_STRUCTURE: ["View the programme structure", "The programmes' structures and the courses of the posting's faculty or department — read only"],
  EDIT_COURSES: ["Edit courses", "A course's title, code, units, level and semester; end or restore it — within the posting's faculty or department, on a ticket where there is one"],
  BIND_COURSES: ["Bind courses into programmes", "Add a course to a programme's structure at a level, or take it off, within the posting's scope"],
  MANAGE_PREREQUISITES: ["Manage prerequisites", "Add or remove what a course requires first, within the posting's scope"],
  EDIT_COURSE_CODE: ["Change a course's code", "Correct a course's code with a reason, the impact shown first — the same course, everything on it follows; within the posting's scope"],
  EDIT_COURSE_TITLE: ["Change a course's title", "Correct a course's title with a reason, the impact shown first — the same course; within the posting's scope"],
  EDIT_PROGRAMME_CODE: ["Change a programme's code", "Correct a programme's code with a reason, the impact shown first — the same programme under the new code, every student and record following, the old code kept as an alias; within the posting's scope"],
  MIGRATE_PRELIM_APPLICANTS: ["Upload old-portal preliminary applicants", "Upload, check and import the old portal's Preliminary Technology & Industrial Studies and Preliminary Science applicants, each into its own programme — a posting over the whole University only; the fees stay the Bursary's to verify"],
  CHANGE_PRELIM_PROGRAMME: ["Change a preliminary applicant's programme", "Move an applicant between the two preliminary programmes with a reason — the same application, number and fee, the history kept; refused once decided — a posting over the whole University only"],
};
export const CAPABILITY_CODES = Object.keys(CAPABILITIES);

export interface SupportRow {
  id: string; surname: string; other_names: string; matric_no: string | null; jamb_reg_no: string | null; admission_no: string | null;
  faculty: string | null; faculty_code: string | null; department: string | null; dept_code: string | null; programme: string; programme_code: string;
  current_level: number; status: string; current_session: string | null; registration: "REGISTERED" | "ENROLLED" | "NOT_REGISTERED" | string; classification: string | null; application_no?: string | null;
  entry_session: string | null; sex: string | null;
}
export interface SupportList {
  total: number; page: number; size: number; rows: SupportRow[]; scope: string; capabilities: string[];
  options?: { faculties: { code: string; name: string }[]; departments: { code: string; name: string; faculty_code: string }[]; programmes: { code: string; name: string; dept_code: string | null }[]; sessions: string[] };
}

export interface SupportProfile {
  record: Record<string, unknown> & {
    student: { id: string; matricNo: string | null; admissionNo: string | null; jambRegNo: string | null; surname: string; otherNames: string; sex: string | null; dateOfBirth: string | null; programmeCode: string; programmeName: string; deptCode: string | null; deptName: string | null; facultyCode: string | null; facultyName: string | null; entryMode: string | null; entrySession: string | null; entryLevel: number; currentLevel: number; status: string };
    biodata: { field: string; section: string; label: string; tier: string; hint: string | null; wide: boolean; ord: number; value: string | null }[];
    documents: { id: string; kind: string; detail: string | null; source: string | null; receivedOn: string | null; status: string | null }[];
    statusHistory: { id: string; fromStatus: string | null; toStatus: string; instrument: string | null; effectiveOn: string; reason: string | null }[];
    enrolments: { session: string; level: number; mode: string | null; feeCategory: string | null; enrolledAt: string | null }[];
    registrations: { id: string; session: string; semester: number; level: number; status: string; units?: number; submittedAt?: string | null; approvedAt?: string | null }[];
    pendingChanges: { id: string; field: string; label: string; fromValue: string | null; toValue: string; evidence: string | null; requestedAt: string; state: string }[];
    decidedChanges: { id: string; field: string; label: string; fromValue: string | null; toValue: string; evidence: string | null; requestedAt: string; state: string; decision: string | null; decidedAt: string | null }[];
  };
  portal: Record<string, unknown>;
  contact: { phone: string | null; email: string | null; address: string | null; reach_email: string | null; reach_phone: string | null;
    /** V575: from a department's upload and not confirmed by the student */
    email_pending?: boolean; phone_pending?: boolean;
    /** V599: saved from a request on the sign-in page (with its number); while unconfirmed it reaches no notice */
    email_from_sign_in?: boolean; phone_from_sign_in?: boolean; email_sign_in_ticket?: string | null; phone_sign_in_ticket?: string | null };
  position: Record<string, unknown> | null;
  capabilities: string[];
  scope: string;
  agent: string;
  openedAt: string;
  ticket: { id: string; number: string; subject: string; status: string; category: string; category_code: string } | null;
  actions: SupportAction[];
  tickets: { id: string; number: string; subject: string; status: string; priority: string; category: string; created_at: string; updated_at: string; agent: string | null; escalated_office: string | null }[];
  academic: { application_no: string | null; session: string | null; semester: number };
  center: CenterItem[];
  escalateTo: string[];
  categories: { code: string; name: string; fields: string }[];
  history: { occurred_at: string; actor_name: string | null; actor_office: string; action: string; subject_type: string; reason: string | null }[];
  hasPassport: boolean;
}
export interface SupportAction {
  id: string; action: string; module: string; field: string | null; old_value: string | null; new_value: string | null; reason: string; session: string | null; semester: number | null; at: string;
  agent: string; agent_office: string; ticket_number: string | null; ticket_id: string | null; ticket_status: string | null;
  summary: string | null; outcome: string; override: boolean; normal_rule: string | null; description: string | null; method: string | null; payment_reference: string | null; result: string;
}
/** the Support Action Center: the acts the agent's postings allow on this student */
export interface CenterItem { code: string; label: string }
/** one rule of the registration engine, judged for a course: what blocks, and whether a support override may set it aside */
export interface Rule { ord: number; rule: string; label: string; passed: boolean; overridable: boolean; advisory: boolean; message: string }
/** a rule of support_add_checks / support_drop_checks in words: its label (the code where none is sent) and the engine's message — the
 *  database names the words `message`; a reader that looked for `detail` showed none (V791 round 1, P26: the Student edit page, where the
 *  "not owed but no pass on record" refusal and the "passed at this sitting" words must reach the officer) */
export function ruleWords(r: { rule?: string | null; label?: string | null; message?: string | null; detail?: string | null }): { name: string; words: string } {
  return { name: r.label || r.rule || "", words: r.message ?? r.detail ?? "" };
}

export interface Checks { rules: Rule[]; course: { course_code: string; title: string; units: number; session: string; semester: number } | null; allowed: boolean; overridable: boolean; mayOverride: boolean }
export interface CurrentCourse {
  offering_id: string; course_code: string; title: string; units: number; entry_type: string; kind: string; basis: string; level: number; semester: number; session: string;
  status: string; registered_at: string | null; support_override_at: string | null; support_override_reason: string | null; marked: boolean;
  /** V791 round 1 (P12): a carry-over's state on the record now (registration.registration_carry_states) and how the course came on;
   *  missing on an older answer, which offers no Drop for a carry-over, as before */
  carry_state?: string | null; added_as?: string | null;
  /** V791 round 2 (Q6): a course of a Summer registration (semester 3 of a Summer the student takes, registration.is_summer_for): decided
   *  on the Summer Semester desk, never dropped by the office's door; missing on an older answer (then the database alone refuses it) */
  summer?: boolean | null;
}

/** V791 round 2 (Q6): what ICT Support's profile and the Student edit page show in place of Drop / Remove for a Summer course — every drop
 *  door refuses it (support_drop_checks' NOT_CARRYOVER, not overridable; student_drop): Not outstanding on the Summer Semester desk makes a
 *  paid fee a Summer credit and withdraws the course */
export const SUMMER_DESK_WORDS = "Decided on the Summer Semester desk";

/** a course of a Summer registration, as the API says it (never guessed from the semester number: a third semester is the Summer only for
 *  a student who takes one) */
export const summerCourse = (c: { summer?: boolean | null }) => c.summer === true;

/** whether ICT Support's current registration draws Drop for a course (support_drop_checks judges every drop again, and refuses what it
 *  must): never one with a mark recorded (examination history), never a course of a Summer registration (V791 round 2, Q6: decided on the
 *  Summer Semester desk); in the SIWES semester any course; otherwise a course that is not a carry-over or deferred course — and, V791
 *  round 1 (P12), a carry-over the record no longer owes that the office drop takes (cleared by a pass before the registration, or by a
 *  transfer: lib/carry-state mayDropStale), such as one placed on a ticket and passed since */
export function supportMayDrop(c: Pick<CurrentCourse, "entry_type" | "marked" | "carry_state" | "added_as" | "summer">, siwesSemester: boolean): boolean {
  if (c.marked || summerCourse(c)) return false;
  if (siwesSemester) return true;
  if (c.entry_type !== "CARRYOVER" && c.entry_type !== "DEFERRED") return true;
  return c.entry_type === "CARRYOVER" && mayDropStale({ carry_state: c.carry_state ?? null, added_as: c.added_as ?? null });
}
export interface CurrentRegistration { registration: { id: string; status: string; level: number; submitted_at: string | null; approved_at: string | null; returned_comment: string | null; units: number } | null; courses: CurrentCourse[] }
export interface PaymentRow {
  reference: string; purpose: string; session: string; amount: number; generated_at: string; expires_at: string; confirmed_at: string | null; channel: string | null; receipt_no: string | null; state: string;
  student_id: string; student: string; number: string | null; jamb_reg_no: string | null; programme: string; gateway: string | null; gateway_ref: string | null; gateway_outcome: string | null; gateway_at: string | null;
}
export interface PaymentDiagnosis {
  payment: Record<string, unknown> & { reference: string; student_id: string; student: string; number: string | null; programme: string; session: string; purpose: string; amount: number;
    generated_at: string; expires_at: string; confirmed_at: string | null; channel: string | null; note: string | null; receipt_no: string | null; kind: string; invoice: string; gatewayRef: string | null; transactionRef: string | null };
  status: { current: string; gateway: string; finance: string; entitlement: string; verification: string };
  entitlementWords: string; entitlementState: Record<string, unknown>; registration: { semester: number; gate: string | null; status: string; clearsRegistration: boolean | null };
  attempts: { gateway: string; kind: string; opened_at: string; checked_at: string | null; checks: number; txn_ref: string | null }[];
  events: { gateway: string; source: string; event: string | null; gateway_ref: string | null; amount: number | null; status: string | null; signature_ok: boolean; outcome: string; received_at: string; resolved_at: string | null; resolution: string | null }[];
  refunds: { state: string; amount: number; proposed_at: string; approved_at: string | null; paid_at: string | null; rejected_why: string | null }[];
  related: { reference: string; amount: number; generated_at: string; confirmed_at: string | null; receipt_no: string | null }[];
  advice: { code: string; words: string; action: string }[]; actions: string[]; capabilities: string[];
  tickets: { id: string; number: string; subject: string; status: string; category: string }[];
  /** V490: the receipt of a Pay on Quickteller payment reported against the reference, with where it stands */
  receipt?: ReportedReceipt | null;
}

/** V490: a reported Pay on Quickteller receipt as the desk and the Bursary read it (finance.paydirect_claims) */
export interface ReportedReceipt {
  reference: string; payer: string | null; number: string | null; due: number | null; payment_log_id: string; paid_on: string; amount: number | null;
  channel: string | null; note: string | null; claimed_at: string; claimed_office: string | null; confirmed_at: string | null;
  state: "CONFIRMED" | "NOT_FOUND" | "ELSEWHERE" | "SEEN" | "WAITING"; seen_reference: string | null; seen_in: string | null; seen_outcome: string | null;
  seen_at: string | null; not_found_at: string | null; not_found_note: string | null; not_found_office: string | null;
}

export const ACTION_WORD: Record<string, string> = {
  CONTACT_EDITED: "Contact detail changed", PERSONAL_EDITED: "Personal detail changed", FAMILY_EDITED: "Family or sponsor detail changed", PHOTO_REPLACED: "Photograph replaced",
  CHANGE_REQUESTED: "Change requested of the Registry", REGISTRATION_CHOSEN: "Registration courses chosen", COURSE_ADDED: "Course added", COURSE_DROPPED: "Course dropped",
  REGISTRATION_SUBMITTED: "Registration submitted", RECORD_EXPORTED: "List exported", COURSE_RESTORED: "Course restored", PASSWORD_RESET: "Password reset initiated", ACCOUNT_UNLOCKED: "Account unlocked",
  PAYMENT_INVESTIGATED: "Payment investigated", PAYMENT_VERIFIED: "Payment verified with the gateway", ENTITLEMENT_REFRESHED: "Payment entitlement refreshed",
  RECEIPT_REGENERATED: "Receipt regenerated", PAYMENT_RECEIPT_REPORTED: "Quickteller receipt recorded", ESCALATED: "Escalated", TICKET_CREATED: "Ticket raised", TICKET_RESOLVED: "Ticket resolved",
};
export const MODULE_WORD: Record<string, string> = { COURSE_REGISTRATION: "Course Registration", AUTHENTICATION: "Authentication", PAYMENT: "Payment", TICKET: "Ticket", STUDENT_RECORD: "Student Record", REPORTS: "Reports" };
export const RESULT_WORD: Record<string, [string, "ok" | "info" | "grey" | "warn" | "bad"]> = {
  COMPLETED: ["Completed", "ok"], RESOLVED: ["Resolved", "ok"], NO_CHANGE: ["No change", "grey"], ESCALATED: ["Escalated", "warn"],
};
/** the payment diagnosis in words */
export const PAY_WORD: Record<string, [string, "ok" | "info" | "grey" | "warn" | "bad"]> = {
  PAID: ["Paid", "ok"], PENDING: ["Pending", "warn"], EXPIRED: ["Expired", "grey"], FAILED: ["Failed", "bad"], SHORT_PAID: ["Short paid", "bad"],
  SUCCESS: ["Success", "ok"], NO_ANSWER: ["No answer", "warn"], NOT_STARTED: ["Not started", "grey"], NOT_USED: ["Not used (bank or Bursary)", "info"],
  VERIFIED: ["Verified", "ok"], NOT_CONFIRMED: ["Not confirmed", "warn"], UPDATED: ["Updated", "ok"], NOT_UPDATED: ["Not updated", "bad"], NOT_APPLICABLE: ["Follows the payment", "grey"],
  VERIFIED_BY_GATEWAY_REQUERY: ["Verified by gateway requery", "ok"], CONFIRMED_BY_GATEWAY_NOTIFICATION: ["Confirmed by the gateway's notification", "ok"],
  CONFIRMED_BY_BURSARY: ["Confirmed by the Bursary", "ok"], NOT_VERIFIED: ["Not verified", "warn"], CONFIRMED: ["Confirmed", "ok"],
};
export const OFFICE_WORD: Record<string, string> = { bursar: "The Bursary", ict: "The Director of ICT", records: "Examinations and Records", academic: "The Academic Office", registrar: "The Registry" };
export const SECTION_WORD: Record<string, string> = { personal: "Personal", contact: "Contact", origin: "Origin and sponsorship", family: "Family, guardian and next of kin", academic: "Academic", other: "Other" };

/** the fields that bear on identity and fee status: from the desk they go to the Registry as a request */
export const SENSITIVE = new Set(["nationality", "country_of_origin", "state_of_origin", "lga"]);
/** which capability writes a biodata field: by its tier, section and name; null where no support capability may (a locked field) */
export function capabilityFor(tier: string, section: string, field = ""): string | null {
  if (tier === "locked") return null;
  if (tier === "approval" || SENSITIVE.has(field)) return "REQUEST_CHANGE";
  if (section === "contact") return "EDIT_CONTACT";
  if (section === "family" || section === "origin") return "EDIT_FAMILY";
  return "EDIT_PERSONAL";
}
