/** The JUPEB programme (V339) on the portal: the candidate's record as the API returns it, the words for its states, and the
 *  one fetch every JUPEB screen goes through. Nothing here decides anything — the server computes the fees, the eligibility,
 *  the activation and what may be done; the pages only show it and ask. */
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { csvRows, xlsxRows } from "@/lib/xlsx";
import type { OlevelCheck } from "@/lib/jupeb-owed";

export interface Subject { id: string; code: string; title: string }
export interface Combination {
  id: string; code: string; name: string; area: string | null; description: string | null; eligibility_notes: string | null; active: boolean;
  subject1_code: string; subject1: string; subject2_code: string; subject2: string; subject3_code: string; subject3: string;
  leads_to: string[]; applications: number;
  /** V342: offered while it and its three subjects are active; which programme it suits */
  offered: boolean; subjects_not_offered: string[]; science: boolean; non_science: boolean;
}
export interface Olevel { sitting: number; exam_type: string; exam_number: string | null; exam_year: number | null; subject: string; grade: string }
export interface Doc {
  kind: string; sitting: number | null; label: string; required: boolean; image: boolean; id: string | null; filename: string | null; content_type: string | null; size_bytes: number | null;
  status: string | null; review_note: string | null; reviewed_at: string | null; uploaded_at: string | null; exam_body: string | null; exam_year: number | null;
  /** V803: an O'Level result whose every subject is awaited (not yet issued); one that may be uploaded after submission (none on file) */
  awaited?: boolean; upload_open?: boolean;
  /** V814: a student uploaded from the old portal may upload this document themselves (the Office has not verified what is on file) */
  old_portal_open?: boolean;
}
/** the guided application (V342): each step, whether complete, and what to correct field by field */
export interface StepProblem { field: string; message: string }
export interface Steps { steps: { step: "PERSONAL" | "OLEVEL" | "DOCUMENTS" | "PROGRAMME" | "REVIEW"; ok: boolean; problems: StepProblem[] }[]; current: string; complete: boolean }
export interface StatusChecking { valid: boolean; window_state: string; window_open: boolean; paid: boolean; paid_at: string | null; may_pay: boolean; may_check: boolean; accepted: boolean; status: string | null }
export interface Fees {
  category: string; indigene: boolean; total: number | null; first_percent: number; first_amount: number | null; second_amount: number | null; allow_full: boolean;
  first_paid: boolean; second_paid: boolean; full_paid: boolean; paid: number; outstanding: number; status: string; frozen: boolean;
}
export interface FeeRef { kind: string; reference: string; amount: number; semester: number | null; expires_at: string; confirmed_at: string | null; channel: string | null; created_at: string }
export interface Registered {
  code: string; title: string; registered_at: string; grade?: string | null; points?: number | null;
  /** V353: the student's course units of the subject (MAT 004A or 004B by the combination, the option chosen of an either/or subject) */
  units?: { id?: string; code: string; title: string; semester?: number | null; credit_units?: number | null; topics?: number }[];
  subject_id?: string; board_subject_id?: string | null; option_title?: string | null;
  /** V353: of an either/or subject (Christian or Islamic Religious Studies, Igbo or Yoruba), the Board's subjects to choose between */
  options?: { id: string; code: string; prefix: string; title: string }[] | null;
}
export interface JEvent { kind: string; note: string | null; at: string; actor_office?: string | null; actor_name?: string | null }
/** V343: a request after submission — withdraw, defer, change the combination or the programme — and its decision */
export interface ChangeRequest {
  id: string; kind: string; state: string; words: string; reason: string; requested_at: string; requested_office: string | null;
  decided_at: string | null; decided_office?: string | null; decision_note: string | null; to_stream: string | null; to_combination_code: string | null;
  from_session: string | null; to_session: string | null; decided_by_name?: string | null;
}
/** V344: a subject's attendance against the minimum */
export interface AttendanceStanding { semester: number; code: string; title: string; total: number; counted: number; absent: number; rate: number | null; min_percent: number | null; verdict: string | null; at_risk: boolean; warnable: boolean }
/** V343: a paper issued with a verification code */
export interface Paper { code: string; kind: string; subject_ref: string | null; issued_at: string; issued_office: string | null; revoked_at: string | null; revoked_reason: string | null; current: boolean }
export interface Candidate {
  id: string; session: string; application_no: string; surname: string; first_name: string; middle_name: string | null; sex: string | null; date_of_birth: string | null;
  nin: string | null; email: string; phone: string | null; nationality: string | null; state_of_origin: string | null; lga: string | null; contact_address: string | null;
  permanent_address: string | null; home_town: string | null; guardian_name: string | null; guardian_phone: string | null; guardian_address: string | null;
  next_of_kin_name: string | null; next_of_kin_phone: string | null; next_of_kin_relationship: string | null;
  /** V341, V342: SCIENCE or NON_SCIENCE, chosen on the application */
  stream: string | null;
  programme_code: string | null; programme_name: string | null; department_name: string | null; faculty_code: string | null; faculty_name: string | null;
  combination_id: string | null; combination_code: string | null; combination_name: string | null; combination_area: string | null;
  state: string; fee_confirmed_at: string | null; submitted_at: string | null; return_note: string | null; returned_at: string | null;
  eligibility_note: string | null; eligibility_decided_at: string | null; admission_ref: string | null; admission_note: string | null; admission_decided_at: string | null;
  activated_at: string | null; class_id: string | null; class_name: string | null; subjects_registered_at: string | null; exam_no: string | null; exam_no_assigned_at: string | null;
  olevel_sittings: number | null; checking_paid_at: string | null; accepted_at: string | null; has_passport: boolean;
  screening_state: string | null; screening_venue: string | null; screening_at: string | null; screening_reason: string | null; screening_decided_at: string | null;
  created_at: string; updated_at: string; editable: boolean; application_fee: number;
  subjects: Subject[]; olevel: Olevel[]; olevelCheck: OlevelCheck;
  documents: Doc[]; missing: string[]; steps: Steps; statusChecking: StatusChecking;
  /** absent from the candidate's view until they may read their admission status */
  fees?: Fees;
  feeRule: { application_fee: number; checking_fee: number; acceptance_fee: number; first_percent: number; allow_full: boolean; activation: string; indigene_state: string };
  references: FeeRef[];
  screeningSetting: { screening_required: boolean; screening_venue: string | null; screening_starts_on: string | null; screening_ends_on: string | null; screening_instructions: string | null; exam_month: string | null };
  gradePoint?: { points: number; bonus: number; total: number; out_of: number; graded: number; registered: number; passed_all: boolean };
  resultsPublished: boolean; registered: Registered[]; events: JEvent[];
  examNoHistory?: { old_no: string | null; new_no: string; reason: string | null; source: string; batch_ref: string | null; changed_office: string | null; changed_at: string; changed_by_name: string | null }[];
  resultChanges?: { code: string; old_grade: string | null; new_grade: string; reason: string; batch_ref: string | null; changed_at: string }[];
  decidedBy?: { eligibility: string | null; admission: string | null; returned: string | null; screening: string | null };
  combinations?: Combination[];
  /** V343 */
  requests: ChangeRequest[]; papers?: Paper[]; withdrawn_at: string | null; deferred_from: string | null; deferred_to: string | null;
  /** V345: uploaded from the old portal (its App No), and a first password — the temporary one, or since V718 the App No itself — still to be changed */
  legacy_source: string | null; legacy_ref: string | null; legacy_batch: string | null; must_change_password: boolean;
  /** V803: what holds a school fee back (jupeb.school_fee_hold), and whether the Science or Non-Science fee cannot be told yet */
  school_fee_hold?: "OLD_PORTAL_FEES" | "PROGRAMME" | null; fee_category_open?: boolean;
  /** V804: the old-portal payments of a fee already paid here, owed back, and the account given for their refund (the number masked) */
  owedBack?: OwedBack[]; refundAccount?: { bank_name: string; account_name: string; account_number: string; given_at: string } | null;
  /** V344: the attendance standing, subject by subject, once a student */
  attendanceStanding: AttendanceStanding[];
  /** V349: the JUPEB Office's notices that reach the candidate and are not yet opened */
  unreadAnnouncements?: number;
  /** V350: the refund claim a withdrawal opened; the student's practice attempts (the office's view) */
  refundClaim?: RefundClaim | null;
  practice?: PracticeTry[];
}

/** V804: a payment owed back (jupeb.owed_back) and the refunds raised on it */
export interface OwedBack {
  reference: string; amount: number; paid_on: string; old_reference: string | null; fee: string | null; stands_on: string | null; stands_on_amount: number | null;
  stands_on_channel: string | null; stands_on_date: string | null; raised: number; refunded: number; owed: number;
  refunds: { id: string; reference: string; amount: number; state: string; proposedAt: string; paidOn: string | null; paidReference: string | null; rejectedWhy: string | null }[];
}

export const STATE_LABEL: Record<string, string> = {
  DRAFT: "Draft — not yet submitted", SUBMITTED: "Submitted — with the JUPEB Office", RETURNED: "Returned to you for correction",
  UNDER_REVIEW: "Under review — check your admission status when checking opens",
  ELIGIBLE: "Found eligible — awaiting the admission decision", INELIGIBLE: "Not eligible", ADMITTED: "Admitted", NOT_ADMITTED: "Not admitted",
  PENDING: "Admission decision pending", STUDENT: "JUPEB student — active", COMPLETED: "Results published", WITHDRAWN: "Withdrawn",
  DEFERRED: "Admission deferred",
};
export const STATE_SHORT: Record<string, string> = {
  DRAFT: "Draft", SUBMITTED: "Submitted", RETURNED: "Returned", UNDER_REVIEW: "Under review", ELIGIBLE: "Eligible", INELIGIBLE: "Not eligible", ADMITTED: "Admitted",
  NOT_ADMITTED: "Not admitted", PENDING: "Pending", STUDENT: "Student", COMPLETED: "Completed", WITHDRAWN: "Withdrawn", DEFERRED: "Deferred",
};
export function stateKind(s: string | null | undefined): "grey" | "info" | "ok" | "bad" | "warn" {
  switch (s) {
    case "ADMITTED": case "STUDENT": case "COMPLETED": case "ELIGIBLE": case "VERIFIED": case "CLEARED": case "PAID": return "ok";
    case "INELIGIBLE": case "NOT_ADMITTED": case "REJECTED": case "NOT_CLEARED": case "WITHDRAWN": return "bad";
    case "RETURNED": case "PENDING": case "REPLACEMENT_REQUIRED": case "CORRECTION_REQUIRED": case "PARTIALLY_PAID": return "warn";
    case "SUBMITTED": case "UNDER_REVIEW": case "SCHEDULED": case "IN_PROGRESS": case "UPLOADED": case "DEFERRED": return "info";
    default: return "grey";
  }
}
export const DOC_STATUS: Record<string, string> = {
  UPLOADED: "Uploaded", UNDER_REVIEW: "Under review", VERIFIED: "Verified", REJECTED: "Rejected", REPLACEMENT_REQUIRED: "Replacement required",
};
export const SCREENING_LABEL: Record<string, string> = {
  PENDING: "Awaiting screening", SCHEDULED: "Scheduled", IN_PROGRESS: "In progress", CLEARED: "Cleared", NOT_CLEARED: "Not cleared", CORRECTION_REQUIRED: "Correction required",
};
export const FEE_KIND: Record<string, string> = {
  APPLICATION: "Application fee", STATUS_CHECKING: "Admission status checking fee", ACCEPTANCE: "Acceptance fee", SCHOOL_FIRST: "School fees — first semester", SCHOOL_SECOND: "School fees — second semester", SCHOOL_FULL: "School fees — full payment",
  /* V804: an old-portal payment of a fee already paid on this portal — money received that pays no fee, owed back */
  PAID_TWICE: "Paid twice — owed back",
};
export const EVENT_LABEL: Record<string, string> = {
  CREATED: "Application started", APPLICATION_FEE_CONFIRMED: "Application fee confirmed", SUBMITTED: "Submitted", RETURNED: "Returned for correction",
  ELIGIBLE: "Found eligible", INELIGIBLE: "Found not eligible", ADMITTED: "Admitted", NOT_ADMITTED: "Not admitted", PENDING: "Admission pending",
  SCHOOL_FEE_CONFIRMED: "School fee confirmed", STATUS_CHECKING_CONFIRMED: "Status checking fee confirmed", ACCEPTANCE_CONFIRMED: "Admission accepted", STUDENT: "Activated as a JUPEB student", SUBJECTS_REGISTERED: "Subjects registered",
  EXAM_NO_ASSIGNED: "Examination number assigned", COMPLETED: "Results published", RESULT_CORRECTED: "Result corrected", BOARD_COMBINATION: "Combination from the Board's result", CLASS: "Class",
  DOCUMENT_VERIFIED: "Document verified", DOCUMENT_REJECTED: "Document rejected", DOCUMENT_REPLACEMENT_REQUIRED: "Document to be replaced",
  DOCUMENT_UNDER_REVIEW: "Document under review", DOCUMENT_REPLACED: "Document replaced", DOCUMENT_UPLOADED: "Document uploaded by the student",
  SCREENING_PENDING: "Screening opened", SCREENING_SCHEDULED: "Screening scheduled", SCREENING_IN_PROGRESS: "Screening in progress", SCREENING_CLEARED: "Cleared at screening",
  SCREENING_NOT_CLEARED: "Not cleared at screening", SCREENING_CORRECTION_REQUIRED: "Correction required at screening",
  CHANGE_REQUESTED: "Change requested", CHANGE_APPROVED: "Request approved", CHANGE_DECLINED: "Request declined", CHANGE_CANCELLED: "Request cancelled",
  IMPORTED: "Uploaded from the old portal", COMBINATION_CHANGED: "Combination changed", WITHDRAWN: "Withdrawn", DEFERRED: "Admission deferred", PAPER_REVOKED: "Paper revoked",
  CONTACT_UPDATED: "Contact details updated", LEGACY_PAYMENT: "Old-portal payment put on the record", PASSWORD_RESET: "Password reset by ICT Support", OFFICE_PASSWORD_RESET: "Password reset by the JUPEB Office",
  ID_CARD_ISSUED: "Identity card issued", ID_CARD_REPLACED: "Identity card replaced",
  REFUND_CLAIM_OPENED: "Refund claim opened with the Bursary", REFUND_DETAILS_GIVEN: "Account for a refund given", REFUND_PROPOSED: "Refund raised by the Bursary",
  REFUND_DECLINED: "Refund claim declined by the Bursary", REFUND_PAID: "Refund paid by the Bursary", PRACTICE_ADVICE: "Advised on practice tests",
  SESSION_REFILED: "Re-filed under another session", SUBJECT_OPTION: "Subject option chosen",
  OLEVEL_RESULT_SUPPLIED: "Awaited O'Level result supplied", OLEVEL_RESULT_UPLOADED: "O'Level result uploaded after submission", OLEVEL_CORRECTED: "O'Level grade corrected by the JUPEB Office", PAID_TWICE: "Old-portal payment made twice: owed back",
  BOARD_SENT: "Sent to the JUPEB Board", BOARD_CONFIRMED: "Registration confirmed by the Board", BOARD_CORRECTION_NEEDED: "Correction asked by the Board",
  BOARD_CORRECTED: "Correction sent to the Board", BOARD_WITHDRAWN: "Withdrawn from the Board's registration",
};
export const OLEVEL_GRADES = ["A1", "B2", "B3", "C4", "C5", "C6", "D7", "E8", "F9", "AR"];
export const OLEVEL_EXAMS = ["WAEC", "NECO", "NABTEB", "GCE", "OTHER"];
export const OLEVEL_SUBJECTS = [
  "English Language", "Mathematics", "Physics", "Chemistry", "Biology", "Agricultural Science", "Further Mathematics", "Geography", "Economics", "Government",
  "Literature in English", "Christian Religious Studies", "Islamic Religious Studies", "History", "Civic Education", "Commerce", "Financial Accounting",
  "Technical Drawing", "Computer Studies", "Data Processing", "Food and Nutrition", "Home Management", "Visual Art", "Music", "French", "Hausa", "Igbo",
  "Yoruba", "Tiv", "Marketing", "Insurance", "Office Practice", "Book Keeping", "Animal Husbandry", "Fisheries", "Physical Education", "Health Education",
];

/** V341, V342: the programme a JUPEB candidate is in — Science or Non-Science (an older ARTS reads as Non-Science); OTHER is the Non-Science fee */
export const streamLabel = (s: string | null | undefined) => (s === "SCIENCE" ? "Science" : s === "NON_SCIENCE" || s === "ARTS" ? "Non-Science" : "—");
export const feeCategoryLabel = (c: string | null | undefined) => (c === "SCIENCE" ? "Science" : c === "OTHER" ? "Non-Science" : "—");
/** the admission status as status checking returns it (V342) */
export const ADMISSION_STATUS: Record<string, [string, "ok" | "bad" | "info" | "warn"]> = {
  ADMITTED: ["Admitted", "ok"], NOT_ADMITTED: ["Not admitted", "bad"], PENDING: ["Pending", "warn"], PROCESSING: ["Processing", "info"], REQUIRES_REVIEW: ["Requires review", "warn"],
};

export const naira = (n: number | string | null | undefined) => (n == null || n === "" ? "—" : "₦" + Number(n).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 }));
export const day = (v: string | null | undefined) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
};
export const when = (v: string | null | undefined) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
};
export const fullName = (c: { surname: string; first_name: string; middle_name: string | null }) => `${c.surname}, ${c.first_name}${c.middle_name ? " " + c.middle_name : ""}`;

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

/** one call to the API through the BFF: the JSON back, or the problem the server stated */
export async function jcall<T>(path: string, method = "GET", body?: unknown, reason?: string): Promise<Result<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (reason) headers["X-Reason"] = reasonHeader(reason);
  let r: Response;
  try {
    r = await fetch(`/api/bff${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
  } catch {
    return { ok: false, problem: { status: 503, title: "The portal could not be reached; check your connection and try again." } };
  }
  const j = await r.json().catch(() => null);
  if (!r.ok) return { ok: false, problem: j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText || "The request failed" } };
  return { ok: true, data: j as T };
}

/** a file as base64, for the document uploads */
export function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ""));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}

/** the rows of an uploaded .xlsx or .csv, each keyed by the field its heading names (by ALIASES), with its row number in the file */
export async function readSheet(file: File, aliases: Record<string, string>): Promise<Record<string, string | number>[]> {
  const grid = /\.csv$/i.test(file.name) ? csvRows(await file.text()) : await xlsxRows(await file.arrayBuffer());
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const headAt = grid.findIndex((r) => r.filter((c) => aliases[norm(String(c ?? ""))]).length >= 2);
  if (headAt < 0) return [];
  const keys = grid[headAt].map((h) => aliases[norm(String(h ?? ""))] ?? null);
  const out: Record<string, string | number>[] = [];
  for (let i = headAt + 1; i < grid.length; i++) {
    const r = grid[i];
    if (!r || r.every((c) => String(c ?? "").trim() === "")) continue;
    const o: Record<string, string | number> = { row: i + 1 };
    keys.forEach((k, j) => { if (k) o[k] = String(r[j] ?? "").trim(); });
    out.push(o);
  }
  return out;
}

/** V343: what a change request asks, and the papers that carry a verification code */
export const CHANGE_KIND: Record<string, string> = {
  WITHDRAW: "Withdraw my application", DEFER: "Defer my admission to a later session", CHANGE_COMBINATION: "Change my subject combination", CHANGE_PROGRAMME: "Change my programme (Science / Non-Science)",
  CORRECT_DETAILS: "Correct my personal details",
};
/** V347: the identity details a student asks the JUPEB Office to correct (the contact details they keep themselves) */
export const CORRECTION_FIELDS: [string, string][] = [
  ["surname", "Surname"], ["first_name", "First name"], ["middle_name", "Middle name"], ["sex", "Sex"], ["date_of_birth", "Date of birth"], ["nin", "NIN"],
  ["nationality", "Nationality"], ["state_of_origin", "State of origin"], ["lga", "LGA"],
];
export const WEEKDAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** V347: a week's lecture slot, as the office and the student read it */
export interface Slot {
  id: string; semester: number; weekday: number; starts_at: string; ends_at: string; venue: string | null; note: string | null; code: string; title: string;
  class_name: string | null; instructors: string | null; class_id?: string | null; subject_id?: string; session?: string;
  /** V351: the course as the Board's timetable prints it (GEO 001), and a practical */
  course_code?: string | null; practical?: boolean;
  /** V353: the course unit the slot teaches */
  unit_id?: string | null; unit_title?: string | null;
  /** V354: the room chosen from the list, its capacity, and the students the lecture has */
  room_id?: string | null; capacity?: number | null; students?: number;
}
/** V347: a practice attempt's paper — the answer key only after submission (the server decides) */
export interface PracticeQuestion { id: string; n: number; stem: string; options: Record<string, string>; chosen: string | null; answer?: string; correct?: boolean; explanation?: string | null; image?: boolean }
export interface PracticePaper {
  attempt: { id: string; number: number; startedAt: string; endsAt: string; submittedAt: string | null; score: number | null; total: number; percentage: number | null; answered: number; secondsLeft: number;
    /** V355: a mock examination's result, held until the JUPEB Office releases it */
    resultsHeld?: boolean };
  test: { id: string; title: string; instructions: string | null; durationMinutes: number; showAnswers: boolean; kind?: "PRACTICE" | "MOCK" };
  questions: PracticeQuestion[];
}
export const REQUEST_STATE: Record<string, [string, "info" | "ok" | "bad" | "grey" | "warn"]> = {
  PENDING: ["With the JUPEB Office", "warn"], APPROVED: ["Approved", "ok"], DECLINED: ["Declined", "bad"], CANCELLED: ["Cancelled", "grey"],
};
export const PAPER_KIND: Record<string, string> = {
  RESULT: "Statement of result", ADMISSION_LETTER: "Admission letter", ACCEPTANCE_LETTER: "Acceptance letter", STATUS_SLIP: "Admission status slip",
  REGISTRATION_SLIP: "Registration slip", ACKNOWLEDGEMENT: "Application acknowledgement", RECEIPT: "Payment receipt", ID_CARD: "Identity card",
  ADMIT_CARD: "Examination admit card",
};
/** V355: a paper of the JUPEB examination, as the candidate sits it */
export interface ExamPaper { paper_id: string; subject_code: string; subject_title: string; option_title: string | null; title: string; kind: string; sits_on: string; day: string; starts_at: string; ends_at: string | null; centre: string | null; note: string | null }
export interface MyExams { session: string; published: boolean; examinations: { starts_on: string; ends_on: string | null; title: string } | null; examNo: string | null; papers: ExamPaper[]; cleared: boolean; admitCard: boolean }
export const EXAM_KIND: Record<string, string> = { CBT: "CBT", PAPER: "Written paper", PRACTICAL: "Practical", ORAL: "Oral" };
/** V349: whom a notice of the JUPEB Office reaches */
export const AUDIENCE: Record<string, string> = {
  ALL: "Everyone in the session", APPLICANTS: "Applicants not yet admitted", ADMITTED: "Everyone admitted", STUDENTS: "Active students",
  CLASS: "One class", COMBINATION: "One subject combination", PROGRAMME: "One programme", STUDENT: "One student", SUBJECT: "The students of one subject",
};
/** V354: an event of the session calendar — the Board's or the University's own; a marker names what the portal works from */
export interface CalendarEvent {
  id?: string; ord?: number; starts_on: string; ends_on: string | null; title: string; deadline_on: string | null; deadline_note: string | null;
  source?: "BOARD" | "SCHOOL"; marker: string | null; for_students?: boolean; planned: boolean;
}
export const MARKER: Record<string, string> = {
  TEACHING_STARTS: "Teaching starts (first semester)", SEMESTER_2_STARTS: "Second semester starts", BOARD_REGISTRATION: "The Board's registration of candidates",
  LECTURE_MONITORING: "Monitoring of lectures", CA_SUBMISSION: "Continuous assessment scores to the Board", CBT_MOCK: "CBT mock examinations",
  EXAMINATIONS: "The examinations", RESULTS: "Release of results (end of the year)",
};
/** an event's dates in words: "28 Sep 2026", "13 Nov 2026 – 29 Jan 2027" */
export const eventDates = (e: { starts_on: string; ends_on: string | null }) => (e.ends_on && e.ends_on !== e.starts_on ? `${day(e.starts_on)} – ${day(e.ends_on)}` : day(e.starts_on));
/** V354: a room of the list JUPEB lectures are held in */
export interface Room { id: string; code: string; name: string | null; kind: string; capacity: number | null; active: boolean; lectures?: number }
/** V354: one item of the examination clearance */
export interface ClearanceCheck { key: string; label: string; ok: boolean; note: string | null }
/** V350: the refund claim a withdrawal opens, decided by the Bursary through its own refund workflow */
export interface RefundClaim {
  id: string; opened_at: string; payments: { reference: string; kind: string; amount: number; channel: string | null; paidOn: string }[]; paid_total: number;
  bank_name: string | null; account_name: string | null; account_number: string | null; details_at: string | null; declined_at: string | null; declined_reason: string | null;
  state: { status: string; raised: number; paid: number };
  /** V534: paidOn and paidReference — when the money left and the bank transfer reference */
  refunds: { reference: string; source: string; amount: number; state: string; proposedAt: string; paidAt: string | null; paidOn?: string | null; paidReference?: string | null }[];
}
export interface PracticeTry { title: string; code: string; subject: string; number: number; submitted_at: string; score: number; total: number; percentage: number }
export interface Announcement { id: string; title: string; body: string; pinned: boolean; published_at: string; expires_on: string | null; read: boolean }
/** the next two sessions after one — where an admission may be deferred to */
export const laterSessions = (session: string) => {
  const y = Number(session.slice(0, 4));
  return Number.isFinite(y) ? [`${y + 1}/${y + 2}`, `${y + 2}/${y + 3}`] : [];
};
