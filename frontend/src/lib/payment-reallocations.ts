/**
 * Bursary payment reallocation and correction (V649): the words and shapes the correction screens share. Every figure, state and
 * refusal is the server's (finance.payment_reallocation_check, finance.decide_payment_reallocation); these only say them.
 */

export type ReallocStatus = "PENDING_APPROVAL" | "RETURNED" | "COMPLETED" | "REJECTED" | "CANCELLED" | "FAILED" | "REVERSED";

export type ReasonCode = "WRONG_PURPOSE" | "WRONG_SESSION" | "WRONG_SEMESTER" | "WRONG_LEVEL" | "LEGACY_MIGRATION" | "RECONCILIATION" | "OTHER";

export const REASON_WORDS: Record<ReasonCode, string> = {
  WRONG_PURPOSE: "Student selected the wrong payment purpose",
  WRONG_SESSION: "Payment was allocated to the wrong academic session",
  WRONG_SEMESTER: "Payment was allocated to the wrong semester",
  WRONG_LEVEL: "Payment was allocated to the wrong level",
  LEGACY_MIGRATION: "Old-portal migration allocated the payment incorrectly",
  RECONCILIATION: "Bursary reconciliation correction",
  OTHER: "Other",
};

export const REASON_CODES = Object.keys(REASON_WORDS) as ReasonCode[];

export interface Destination { code: string; label: string; supported: boolean; how: string }

export interface Period { session: string; state?: string | null; level?: number | null; semesters?: string | null; fees_stated?: boolean | null }

/** the semesters a session has, from the server's "{1,2}" */
export function periodSemesters(p: Period | undefined): number[] {
  if (!p?.semesters) return [];
  return p.semesters.replace(/[{}]/g, "").split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
}

export interface Account {
  code: string; kind: "SESSION_ACCOUNT" | "SINGLE_FEE"; stated: boolean; fee: number; paid: number; balance: number;
  clearsRegistration?: boolean | null; clearsExamination?: boolean | null; required?: boolean; shown?: boolean; entitled?: boolean; held?: boolean;
}

export interface CheckStudent {
  id: string; matricNo?: string | null; admissionNo?: string | null; jambRegNo?: string | null; name: string; status?: string | null; level?: number | null;
  entryMode?: string | null; studyMode?: string | null; programmeType?: string | null; programmeCode?: string | null; programme?: string | null;
  deptCode?: string | null; department?: string | null; facultyCode?: string | null; faculty?: string | null;
}

export interface CheckPayment {
  id: string; reference: string; amount: number; session: string; purpose: string; channel?: string | null; receiptNo?: string | null;
  confirmedAt?: string | null; generatedAt?: string | null; legacy?: boolean; legacyPayref?: string | null;
}

export interface CheckSource { code: string; label?: string | null; purpose: string; session: string; semester?: number | null; level?: number | null; account?: Account | null; paidAfter?: number | null }

export type Outcome = "FULLY_PAID" | "PART_PAID" | "OVERPAID";

export interface CheckDestination {
  code: string; label?: string | null; purpose: string; session: string; semester?: number | null; level?: number | null; account?: Account | null;
  fee?: number | null; paidBefore?: number | null; applied: number; paidAfter?: number | null; balance?: number | null; surplus?: number | null; outcome?: Outcome | null;
}

/** V809: whether the correction posts a ledger journal — the payment is on the ledger, and its income account (or session) changes */
export interface CheckLedger { posted: boolean; from?: string | null; to?: string | null; moves: boolean }

export interface ReallocCheck {
  ok: boolean; refusals: string[]; /** V809: what the payment stands behind, or what the destination does not do — told, not refused */ warnings?: string[];
  /** V809 */ ledger?: CheckLedger | null; payment?: CheckPayment; student?: CheckStudent; source?: CheckSource; destination?: CheckDestination | null;
}

export interface FoundPayment {
  id: string; reference: string; amount: number; session: string; purpose: string; purpose_code: string; channel?: string | null; receipt_no?: string | null;
  generated_at?: string | null; confirmed_at?: string | null; student_id: string; matric_no?: string | null; admission_no?: string | null; name: string;
  eligible: boolean; refusals: string[];
}

export interface ReallocRow {
  id: string; realloc_ref: string; kind: "REALLOCATION" | "REVERSAL"; reference: string; amount: number;
  from_purpose: string; from_purpose_code: string; from_session: string; from_semester?: number | null; from_level?: number | null;
  to_purpose: string; to_purpose_code: string; to_session: string; to_semester?: number | null; to_level?: number | null;
  destination_fee?: number | null; balance_after?: number | null; surplus?: number | null; legacy: boolean; status: ReallocStatus;
  reason_code: ReasonCode; reason: string; flags?: string | null; matric_no?: string | null; name: string;
  initiated_at: string; initiated_by?: string | null; initiated_office: string; decided_at?: string | null; decided_by?: string | null;
  executed_at?: string | null; initiated_by_me?: boolean;
}

export interface ReallocList { total: number; page: number; size: number; rows: ReallocRow[]; counts: { status: ReallocStatus; n: number }[] }

export interface ReallocEvent { action: string; note?: string | null; at: string; actor_office?: string | null; actor?: string | null }

export interface ReallocDetail {
  reallocation: ReallocRow & {
    payment_id: string; evidence?: string | null; decision_note?: string | null; failure?: string | null; channel?: string | null; receipt_no?: string | null;
    payment_confirmed_at?: string | null; initiated_name?: string | null; decided_name?: string | null; decided_office?: string | null;
    returned_name?: string | null; returned_at?: string | null; returned_note?: string | null; reverses_ref?: string | null; reversed_by_ref?: string | null;
    purpose_now?: string | null; session_now?: string | null; journal_no?: number | null; paid_before?: number | null; submitted_at?: string | null;
    before_state?: { source?: Account | null; destination?: Account | null; received: number } | null;
    after_state?: { source?: Account | null; destination?: Account | null; received: number } | null; flags?: string[] | string | null;
  };
  student?: CheckStudent; source?: CheckSource; destination?: CheckDestination | null; refusalsNow?: string[]; /** V809 */ warningsNow?: string[];
  events: ReallocEvent[]; evidence: { id: string; filename: string; content_type: string; size_bytes: number; added_at: string; added_by?: string | null }[];
  paymentHistory: { ref: string; kind: string; status: string; from_what?: string | null; to_what?: string | null; initiated_at: string; executed_at?: string | null }[];
  result?: { status: string; failure?: string; flags?: string[]; balance?: number | null; surplus?: number | null };
}

export interface ReallocFilters { status: string; q: string; session: string; purpose: string; from: string; to: string }

export const EMPTY_REALLOC_FILTERS: ReallocFilters = { status: "", q: "", session: "", purpose: "", from: "", to: "" };

export const STATUS_WORDS: Record<ReallocStatus, [kind: "ok" | "info" | "bad" | "grey" | "warn", word: string]> = {
  PENDING_APPROVAL: ["warn", "Pending approval"],
  RETURNED: ["info", "Returned for correction"],
  COMPLETED: ["ok", "Completed"],
  REJECTED: ["grey", "Rejected"],
  CANCELLED: ["grey", "Cancelled"],
  FAILED: ["bad", "Failed"],
  REVERSED: ["info", "Reversed"],
};

export const REALLOC_STATUSES = Object.keys(STATUS_WORDS) as ReallocStatus[];

export const OUTCOME_WORDS: Record<Outcome, [kind: "ok" | "warn" | "info", word: string]> = {
  FULLY_PAID: ["ok", "Fully paid"],
  PART_PAID: ["warn", "Balance to pay"],
  OVERPAID: ["info", "Surplus"],
};

export const EVENT_WORDS: Record<string, string> = {
  REALLOCATION_INITIATED: "Correction initiated",
  REALLOCATION_RESUBMITTED: "Changed and sent again",
  REALLOCATION_RETURNED: "Returned for correction",
  REALLOCATION_EVIDENCE_ADDED: "Evidence added",
  REALLOCATION_APPROVED: "Approved",
  REALLOCATION_REJECTED: "Rejected",
  REALLOCATION_CANCELLED: "Cancelled",
  REALLOCATION_EXECUTION_STARTED: "Execution started",
  PAYMENT_ALLOCATION_REMOVED: "Payment removed from the purpose it was applied to",
  PAYMENT_ALLOCATION_CREATED: "Payment applied to the purpose it was meant for",
  LEDGER_RECLASSIFIED: "Ledger reclassified (no new cash)",
  REALLOCATION_COMPLETED: "Correction completed",
  REALLOCATION_FAILED: "Correction failed",
  REALLOCATION_REVERSED: "Correction reversed",
};

export const FLAG_WORDS: Record<string, string> = {
  BALANCE_TO_PAY: "A balance is left on the obligation; the student pays it through the normal payment page",
  DESTINATION_OVERPAID: "The payment is more than the obligation — a surplus for the Bursary to carry forward or refund (Refunds & Credits)",
  SOURCE_REGISTRATION_UNCLEARED: "The student has a course registration in the session the payment left that their school fees no longer clear — for the Bursary to follow up",
  SOURCE_GST_UNPAID: "The student owes the GST fee of the session the payment left and no longer has it paid — for the Bursary to follow up",
  // V809: what the payment stood behind, which the correction leaves or sets aside, and what the destination does not do
  LINKED_GST_RECONCILED: "The payment was reconciled as an old-portal GST payment on Old GST Payments; that reconciliation was left as it stands",
  LINKED_GST_DECIDED: "The Bursary had decided this GST payment on the GST fee review; that decision was left as it stands",
  LINKED_DEFERMENT_REQUEST: "The payment was the fee of a deferment request; the request stands and keeps its record of the fee, which the correction did not touch",
  LINKED_TRANSFER: "The payment counted towards an inter-departmental transfer; that link was set aside, so the transfer no longer counts it and its fee reads unpaid until it is paid again",
  TRANSFER_LINK_SET_ASIDE: "The transfer link of the payment was set aside and is kept in this correction; reversing the correction puts it back",
  DESTINATION_NO_RECORD: "The payment is counted under its new purpose in the reports and the ledger, but no hostel booking, transcript request, library settlement or transfer credit was created — the office that keeps that record finishes it there",
  DESTINATION_SUMMER_CREDIT: "The payment is held as the student's open Summer credit for the session, as a Summer payment no charge uses is; it does not pay a Summer course by itself — the Bursary refunds it on the Summer credits desk, or moves it",
};

/** V809: the flags that only record what the correction left, set aside or did not do — nothing to follow up (the others are for the Bursary to follow up) */
export const RECORDED_FLAGS = new Set([
  "LINKED_GST_RECONCILED", "LINKED_GST_DECIDED", "LINKED_DEFERMENT_REQUEST", "LINKED_TRANSFER", "TRANSFER_LINK_SET_ASIDE",
  "DESTINATION_NO_RECORD", "DESTINATION_SUMMER_CREDIT",
]);

/** V809: whether a correction's flags leave something for the Bursary to follow up (a balance, a surplus, a source left unpaid or uncleared) */
export function needsFollowUp(flags: string[] | string | null | undefined): boolean {
  const list = Array.isArray(flags) ? flags : typeof flags === "string" ? flags.replace(/[{}]/g, "").split(",").map((f) => f.trim()).filter(Boolean) : [];
  return list.some((f) => !RECORDED_FLAGS.has(f));
}

/** V809: what the check says of the ledger before the correction is made */
export function ledgerWords(l: CheckLedger | null | undefined): string {
  if (!l) return "No new cash receipt";
  if (l.moves) return `No new cash receipt — the ledger moves the income from account ${l.from ?? "—"} to account ${l.to ?? "—"}`;
  if (!l.posted) return "No new cash receipt — the payment is not on the ledger yet; it is posted under its corrected purpose";
  return `No new cash receipt — nothing to reclassify: both purposes are booked to the same income account (${l.from ?? "—"})`;
}

/** V809: what the check tells the officer without refusing the correction — each as the server words it */
export function checkWarnings(c: Pick<ReallocCheck, "warnings"> | null | undefined): { code: string; words: string }[] {
  return (c?.warnings ?? []).map(refusalParts);
}

/** V809: whether the finance engine keeps an account of what is owed on the destination (a fee, what is paid towards it, a balance) */
export function destinationHasAccount(d: Pick<CheckDestination, "fee"> | null | undefined): boolean {
  return d?.fee != null;
}

/** a refusal as the server words it ("REALLOC_GST_SHORT: the GST fee is …"): its code and its words */
export function refusalParts(r: string): { code: string; words: string } {
  const i = r.indexOf(":");
  if (i < 0 || !/^[A-Z_]+$/.test(r.slice(0, i))) return { code: "", words: r.trim() };
  const words = r.slice(i + 1).trim();
  return { code: r.slice(0, i), words: words ? words.charAt(0).toUpperCase() + words.slice(1) : words };
}

const MEANINGLESS = /^(wrong|fix|error|mistake|correction|reallocation|reallocate|test|update)[ .!]*$/i;

/** whether a reason may be sent — the server's own test (twenty characters or more, not a single word such as "wrong"); the
 *  server decides */
export function reasonOk(reason: string): boolean {
  const t = reason.trim();
  return t.length >= 20 && !MEANINGLESS.test(t);
}

/** the list's query string — only what is set */
export function reallocQuery(f: ReallocFilters, extra: Record<string, string | number | boolean | undefined> = {}): string {
  const p = new URLSearchParams();
  (Object.keys(f) as (keyof ReallocFilters)[]).forEach((k) => { const v = f[k].trim(); if (v) p.set(k, v); });
  Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== "" && v !== false) p.set(k, String(v)); });
  return p.toString();
}

/** the filters a page was asked for, each checked */
export function readReallocFilters(p: Record<string, string | string[] | undefined>): ReallocFilters {
  const one = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim() : "");
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(one(k)) ? one(k) : "");
  const status = one("status").toUpperCase();
  const purpose = one("purpose").toUpperCase();
  return {
    status: (REALLOC_STATUSES as string[]).includes(status) ? status : "",
    q: one("q").slice(0, 80),
    session: /^\d{4}\/\d{4}$/.test(one("session")) ? one("session") : "",
    purpose: /^[A-Z][A-Z_]{1,39}$/.test(purpose) ? purpose : "",
    from: date("from"),
    to: date("to"),
  };
}

/** a period as one phrase: "2026/2027, first semester, 300 Level" */
export function periodWords(session: string, semester?: number | null, level?: number | null): string {
  const sem = semester === 1 ? "first semester" : semester === 2 ? "second semester" : semester === 3 ? "third semester" : null;
  return [session, sem, level ? `${level} Level` : null].filter(Boolean).join(", ");
}

/** the report's columns — S/N is put first by the export itself */
export const REALLOC_HEAD = ["Reallocation ref", "Payment ref", "Student", "Matric no", "Original purpose", "New purpose", "Original session", "New session",
  "Original semester", "New semester", "Original level", "New level", "Amount (₦)", "Destination fee (₦)", "Balance (₦)", "Status", "Initiated by", "Approved by", "Date"];

/** a correction as a row of the report */
export function reallocLine(r: ReallocRow, when: (iso: string | null | undefined) => string): (string | number)[] {
  const sem = (n?: number | null) => (n === 1 ? "First" : n === 2 ? "Second" : n === 3 ? "Third" : "");
  return [
    r.realloc_ref, r.reference, r.name, r.matric_no ?? "", r.from_purpose, r.to_purpose, r.from_session, r.to_session,
    sem(r.from_semester), sem(r.to_semester), r.from_level ?? "", r.to_level ?? "", Number(r.amount),
    r.destination_fee == null ? "" : Number(r.destination_fee), r.balance_after == null ? "" : Number(r.balance_after),
    STATUS_WORDS[r.status]?.[1] ?? r.status, r.initiated_by ?? "", r.decided_by ?? "", when(r.executed_at ?? r.initiated_at),
  ];
}

/** V754: a reallocation of a student whose first year began the session after admission (V738: admitted 2019/2020 to 2021/2022),
 *  recorded at a level the count no longer gives (finance.reallocations_at_old_level); nothing is changed */
export interface ReallocAtOldLevel {
  id: string; realloc_ref: string; status: ReallocStatus; reference: string; amount: number; student_id: string; matric_no?: string | null; name: string;
  entry_session?: string | null; to_purpose: string; to_session: string; to_semester?: number | null; level_recorded?: number | null;
  level_now?: number | null; initiated_at: string; executed_at?: string | null;
}

/** V754: where the money went. V756: as the main list shows a destination — the purpose once (it already carries its session and
 *  semester: "School fees 2021/2022 · first semester"), with the period beneath (periodWords); the level has columns of its own */
export function oldLevelTo(r: Pick<ReallocAtOldLevel, "to_purpose" | "to_session" | "to_semester">): { purpose: string; period: string } {
  return { purpose: r.to_purpose, period: periodWords(r.to_session, r.to_semester) };
}

/** V754: the columns of the list recorded at the old count — S/N is put first by the export itself */
export const OLD_LEVEL_HEAD = ["Correction ref", "Matric no", "Student", "Entry session", "To purpose", "To session", "To semester", "Level recorded",
  "Level now", "Amount (₦)", "Status", "Payment ref", "Initiated", "Executed"];

/** V754: a reallocation recorded at the old count as a row of its report */
export function oldLevelLine(r: ReallocAtOldLevel, when: (iso: string | null | undefined) => string): (string | number)[] {
  const sem = (n?: number | null) => (n === 1 ? "First" : n === 2 ? "Second" : n === 3 ? "Third" : "");
  return [
    r.realloc_ref, r.matric_no ?? "", r.name, r.entry_session ?? "", r.to_purpose, r.to_session, sem(r.to_semester), r.level_recorded ?? "",
    r.level_now ?? "", Number(r.amount), STATUS_WORDS[r.status]?.[1] ?? r.status, r.reference, when(r.initiated_at), when(r.executed_at),
  ];
}

/** the evidence file a browser may send: PDF, JPEG or PNG, up to 5 MB */
export function evidenceRefusal(file: { type: string; size: number }): string | null {
  if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return "Evidence is a PDF, JPEG or PNG file.";
  if (file.size <= 0) return "The file is empty.";
  if (file.size > 5 * 1024 * 1024) return "Evidence is up to 5 MB.";
  return null;
}
