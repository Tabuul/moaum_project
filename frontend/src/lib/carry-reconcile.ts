/** V791 · the carry-over reconciliation desk (GET/POST /api/v1/carry-over-reconciliation): the stale carry-overs on the registrations of
 *  existing students, as the database reads them (registration.carryover_reconcile_preview), snapshotted into a batch by one officer of
 *  the Academic Office or the Registry and applied by another (registration.carryover_reconcile_prepare / _apply / _cancel). The words of
 *  the actions, the review kinds, the batch states and the row outcomes, and the pure work of the desk's address and confirmations. The
 *  database decides every row; the screen only shows it. */

import { periodWords } from "./carry-state.ts";

export type Mode = "ENTRIES" | "REVIEW";
export const MODES: Mode[] = ["ENTRIES", "REVIEW"];
export const MODE_WORD: Record<Mode, string> = { ENTRIES: "Carry-overs on registrations", REVIEW: "Owed courses to review" };

/** what the preview proposes for a row: only DROP_NOT_OWED is ever acted on, and only by a second officer's apply */
export type Action = "DROP_NOT_OWED" | "KEEP_CLEARED" | "REVIEW";
export const ACTIONS: Action[] = ["DROP_NOT_OWED", "KEEP_CLEARED", "REVIEW"];
export const ACTION_WORD: Record<Action, string> = { DROP_NOT_OWED: "Drop: not owed", KEEP_CLEARED: "Keep as history", REVIEW: "Review" };
export const ACTION_KIND: Record<Action, "warn" | "grey" | "info"> = { DROP_NOT_OWED: "warn", KEEP_CLEARED: "grey", REVIEW: "info" };

/** why a row is listed for review — never acted on by the reconciliation: the evidence (an upload, an amendment, a duplicate resolved, a
 *  course merged) or the desk the kind names puts it right, and the rule follows */
export type ReviewKind = "NOT_OWED_NO_PASS" | "SUMMER_DECISION" | "IDENTITY_UNCERTAIN" | "PLACEHOLDER_MARK" | "OVERWRITTEN_PASS" | "IMPORTED_39" | "RETAKE_NO_RESULT"
  | "LATER_FAIL_AFTER_PASS";
export const REVIEW_KINDS: ReviewKind[] = ["NOT_OWED_NO_PASS", "SUMMER_DECISION", "IDENTITY_UNCERTAIN", "PLACEHOLDER_MARK", "OVERWRITTEN_PASS", "IMPORTED_39",
  "RETAKE_NO_RESULT", "LATER_FAIL_AFTER_PASS"];
export const REVIEW_WORD: Record<ReviewKind, string> = {
  NOT_OWED_NO_PASS: "Not owed, no pass on record",
  SUMMER_DECISION: "A paid Summer course found passed",
  IDENTITY_UNCERTAIN: "Passed under another code with the same title",
  PLACEHOLDER_MARK: "Old portal placeholder mark (5 + 5 or 0 + 0)",
  OVERWRITTEN_PASS: "A pass overwritten on the same sheet",
  IMPORTED_39: "Imported 39, never graced",
  RETAKE_NO_RESULT: "Retaken, no result on the portal",
  LATER_FAIL_AFTER_PASS: "Failed after a pass: cleared, to be checked",
};
/** the remedies of a course passed under another code with the same title, by what the database found (V791 round 1, P11; round 2, Q5:
 *  a merge is offered only on catalogue.merge_course's own evidence, on the screen that lists the pair). No twin link is ever the remedy:
 *  no screen offers one since V402 (POST /api/v1/catalogue/twins and /twins/link-all still can — a course failed under both codes of a
 *  linked pair is owed under each, rule-3, left to the University while no pair is linked). */
export type IdentityClass = "DUPLICATE" | "MERGE_CODE" | "MERGE_TITLE" | "TITLE_WRITTEN" | "UNIVERSITY";
export const IDENTITY_REMEDY: Record<IdentityClass, string> = {
  DUPLICATE: "Sat twice in one semester under one base code: on Duplicate Results (/results/monitor/duplicates), resolve the two keeping the pass; the rule then clears the course on its own.",
  MERGE_CODE: "One course's code written differently, or a session copy of it: on All Courses (/catalogue/all), its duplicate codes list the pair; if they are one course, merge them there. The rule then clears the course on its own.",
  MERGE_TITLE: "Two codes of one title and level in one department: on the department's course page (/catalogue?dept=…), the Duplicate courses panel lists them; if they are one course, merge one into the other with Merge into. The rule then clears the course on its own.",
  TITLE_WRITTEN: "Two codes of one level whose titles are written differently: correct one title first (Change code or title, on the course's page); the department's course page (/catalogue?dept=…) then lists them under Duplicate courses, where Merge into merges them. The rule then clears the course on its own.",
  UNIVERSITY: "Two catalogue courses of one title the portal does not hold as one course: the University decides whether they are one. Nothing on this desk changes it.",
};

/** the owning department the database names for a title-evidence pair ("…(Duplicate courses, CSC)…"), or null */
export function identityDept(reason: string | null | undefined): string | null {
  const m = /Duplicate courses, ([^()]+)\)/.exec(reason ?? "");
  return m ? m[1].trim() : null;
}

/** the class of a course passed under another code, from the database's reason (contract Revision 4): the duplicate results desk; a
 *  merge on All Courses (code evidence); a merge on the department's course page (title evidence); a title to correct first (titles
 *  written differently); the University's decision. Null for a reason this screen does not know. */
export function identityClass(reason: string | null | undefined): IdentityClass | null {
  const r = (reason ?? "").toLowerCase();
  if (/duplicate results desk|sat twice/.test(r)) return "DUPLICATE";
  if (/once one title is corrected/.test(r)) return "TITLE_WRITTEN";
  if (/merge them on the department's course page/.test(r)) return "MERGE_TITLE";
  if (/merge them on all courses/.test(r)) return "MERGE_CODE";
  if (/university decides/.test(r)) return "UNIVERSITY";
  return null;
}

/** a remedy in words with the department's own page where the database named it (/catalogue?dept=CSC) */
function identityRemedy(cls: IdentityClass, reason: string | null | undefined): string {
  const dept = identityDept(reason);
  return dept && (cls === "MERGE_TITLE" || cls === "TITLE_WRITTEN")
    ? IDENTITY_REMEDY[cls].replace("the department's course page (/catalogue?dept=…)", `the department's course page (/catalogue?dept=${encodeURIComponent(dept)}, ${dept})`)
    : IDENTITY_REMEDY[cls];
}

/** what the Academic Office does about each review kind */
export const REVIEW_REMEDY: Record<ReviewKind, string> = {
  NOT_OWED_NO_PASS: "Not owed now (an elective now, for example) and not passed: the drop doors refuse it. If it should not be on the registration, the Director of ICT "
    + "takes it off on Course Registration Correction (/registration/corrections); otherwise it stays and counts.",
  SUMMER_DECISION: "Decide it on the Summer Semester desk (/summer): Not outstanding there makes its fee a Summer credit and withdraws the entry. This desk never drops a "
    + "Summer course.",
  IDENTITY_UNCERTAIN: `${IDENTITY_REMEDY.DUPLICATE} Or: ${IDENTITY_REMEDY.MERGE_CODE} Or: ${IDENTITY_REMEDY.MERGE_TITLE} Otherwise: ${IDENTITY_REMEDY.UNIVERSITY}`,
  PLACEHOLDER_MARK: "Confirm the mark with the old portal's records; a corrected result is uploaded or amended, and the rule follows.",
  OVERWRITTEN_PASS: "Confirm which mark stands from the upload ledger; an amendment puts it right.",
  IMPORTED_39: "Whether an imported 39 is graced is the University's decision; an amendment records it.",
  RETAKE_NO_RESULT: "The retake's result is not on the portal: upload it through the past results upload.",
  LATER_FAIL_AFTER_PASS: "The pass clears the course; check the later fail (often an old portal placeholder).",
};

export type BatchState = "PREPARED" | "APPLIED" | "CANCELLED";
export const BATCH_WORD: Record<BatchState, string> = { PREPARED: "Prepared: waits for a second officer", APPLIED: "Applied", CANCELLED: "Cancelled" };
export const BATCH_KIND: Record<BatchState, "info" | "ok" | "grey"> = { PREPARED: "info", APPLIED: "ok", CANCELLED: "grey" };

export type Outcome = "APPLIED" | "SKIPPED_CHANGED";
export const OUTCOME_WORD: Record<Outcome, string> = { APPLIED: "Dropped", SKIPPED_CHANGED: "Skipped: changed since" };
export const OUTCOME_KIND: Record<Outcome, "ok" | "warn"> = { APPLIED: "ok", SKIPPED_CHANGED: "warn" };

/** the words of a code the screen does not know (a newer database's), never guessed as another */
const raw = (s: string | null | undefined) => (s ? s.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) : "—");
export const actionWord = (a: string | null | undefined) => (a && a in ACTION_WORD ? ACTION_WORD[a as Action] : raw(a));
export const actionKind = (a: string | null | undefined) => (a && a in ACTION_KIND ? ACTION_KIND[a as Action] : "grey");
export const reviewWord = (k: string | null | undefined) => (k && k in REVIEW_WORD ? REVIEW_WORD[k as ReviewKind] : k ? raw(k) : null);
export const batchWord = (s: string | null | undefined) => (s && s in BATCH_WORD ? BATCH_WORD[s as BatchState] : raw(s));
export const batchKind = (s: string | null | undefined) => (s && s in BATCH_KIND ? BATCH_KIND[s as BatchState] : "grey");
export const outcomeWord = (o: string | null | undefined) => (o && o in OUTCOME_WORD ? OUTCOME_WORD[o as Outcome] : o ? raw(o) : "Not decided");
export const outcomeKind = (o: string | null | undefined) => (o && o in OUTCOME_KIND ? OUTCOME_KIND[o as Outcome] : "grey");

/** what the Academic Office does about a row listed for review: the kind's remedy — for a course passed under another code, the one
 *  remedy the database's reason names (the duplicate results; a merge on All Courses or on the department's course page, with the
 *  department; a title to correct first; or the University's decision), else every one. Null for a kind the screen does not know (the
 *  database's reason says it). */
export function reviewRemedy(kind: string | null | undefined, reason?: string | null): string | null {
  if (!kind || !(kind in REVIEW_REMEDY)) return null;
  if (kind !== "IDENTITY_UNCERTAIN") return REVIEW_REMEDY[kind as ReviewKind];
  const cls = identityClass(reason);
  return cls ? identityRemedy(cls, reason) : REVIEW_REMEDY.IDENTITY_UNCERTAIN;
}

/** the result behind a row, as the database sends it: the pass that clears it (kind PASS, with the code it was passed under), the transfer
 *  clearance (kind TRANSFER), or the deciding failure (kind FAIL, with its parts) */
export interface RowResult {
  kind?: string | null; outcome?: string | null; grade?: string | null; total?: number | string | null; ca?: number | string | null; exam?: number | string | null;
  points?: number | string | null; session?: string | null; semester?: number | null; courseCode?: string | null; course_code?: string | null; code?: string | null;
  code_as_taken?: string | null; clearanceRef?: string | null; stage?: string | null; imported?: boolean | null;
}

/** a row of the preview, or of a batch (the database's columns under their own names; any may be missing on another version) */
export interface ReconcileRow {
  student_id?: string | null; student_name?: string | null; name?: string | null; matric_no?: string | null; matric?: string | null;
  registration_id?: string | null; offering_id?: string | null;
  course_code: string; code_as_taken?: string | null; title?: string | null;
  session?: string | null; semester?: number | null; registration_status?: string | null; entry_type?: string | null; entry_status?: string | null;
  /** the latest published failure (failed_in) and, V791 round 1 (P28), the first one (first_failed_in; missing on an older answer) */
  failed_in?: string | null; first_failed_in?: string | null;
  result?: RowResult | string | null; carry_state?: string | null; action?: string | null; review_kind?: string | null;
  reason?: string | null; fee_note?: string | null; programme_code?: string | null;
  /** a batch's rows: what the apply did with it, and how the entry stands on its registration now */
  outcome?: string | null; outcome_reason?: string | null; decided_at?: string | null; entry_status_now?: string | null;
}

/** what the acting office may do here; the server's answer wins (the database still refuses a second act or the preparer's apply) */
export interface DeskMay { prepare: boolean; apply: boolean; cancel: boolean }

export const DECIDERS = ["academic", "registrar", "dregistrar", "super"];
export const READERS = [...DECIDERS, "ict"];

export function mayOf(office: string | null | undefined): DeskMay {
  const d = DECIDERS.includes(office ?? "");
  return { prepare: d, apply: d, cancel: d };
}

export interface Preview {
  mode: Mode; session: string; scope?: { session?: string | null; programme?: string | null; department?: string | null; studentId?: string | null } | null;
  rows: ReconcileRow[]; total?: number;
  counts?: { byAction?: Partial<Record<string, number>>; byReviewKind?: Partial<Record<string, number>> } | null;
  may?: Partial<DeskMay> | null;
}

export interface Batch {
  id: string; ref: string; scope?: Record<string, unknown> | null; state: string; rows?: number | null;
  prepared_by?: string | null; prepared_by_name?: string | null; prepared_office?: string | null; prepared_at?: string | null; note?: string | null;
  applied_by?: string | null; applied_by_name?: string | null; applied_office?: string | null; applied_at?: string | null;
  cancelled_by?: string | null; cancelled_by_name?: string | null; cancelled_office?: string | null; cancelled_at?: string | null; cancel_reason?: string | null;
  counts?: Record<string, number | null | undefined> | null;
}

export interface Batches { rows: Batch[]; limit?: number; offset?: number; may?: Partial<DeskMay> | null }
export interface BatchView { batch: Batch; rows: ReconcileRow[]; may?: Partial<DeskMay> | null }

/** the student of a row: name and number */
export const rowStudent = (r: ReconcileRow) => ({ name: r.student_name ?? r.name ?? "—", matric: r.matric_no ?? r.matric ?? null });

const lower = (s: string | null | undefined) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : "");
const ENTRY_TYPE: Record<string, string> = { CARRYOVER: "Carry-over", CURRENT: "Current", DEFERRED: "Deferred", ELECTIVE: "Elective", GST: "GST", REPEAT: "Repeat" };

/** the previous status of a row: how the course stands on the registration, and the registration's own status */
export function previousStatus(r: Pick<ReconcileRow, "entry_type" | "entry_status" | "registration_status">): string {
  const entry = [r.entry_type ? ENTRY_TYPE[r.entry_type] ?? lower(r.entry_type) : null, r.entry_status ? lower(r.entry_status).toLowerCase() : null].filter(Boolean).join(", ");
  const reg = r.registration_status ? `registration ${r.registration_status.toLowerCase()}` : null;
  return [entry || null, reg].filter(Boolean).join(" · ") || "—";
}

/** where a row's course was failed: "2024/2025 semester 1", or "First 2024/2025 semester 1 · last 2025/2026 semester 1" when the record
 *  holds more than one failure (the first is the owner's "originally failed in"; the last decides the row) */
export function failedWords(r: Pick<ReconcileRow, "failed_in" | "first_failed_in">): string {
  const last = r.failed_in ?? null;
  const first = r.first_failed_in ?? null;
  if (first && last && first !== last) return `First ${first} · last ${last}`;
  return first ?? last ?? "—";
}

/** the historical result behind a row in a few words: "Passed B (62), 2024/2025 Second Semester, as BSU-EDU 103" — or the server's
 *  own words when it sends a string */
export function resultWords(res: RowResult | string | null | undefined, courseCode?: string): string {
  if (!res) return "—";
  if (typeof res === "string") return res;
  const k = (res.kind ?? "").toUpperCase();
  if (k === "TRANSFER") return `Cleared by the transfer${res.clearanceRef ? ` (${res.clearanceRef})` : ""}`;
  const passed = k === "PASS" || k === "PASSED";
  const failed = k === "FAIL" || k === "FAILED";
  const mark = res.grade ?? (res.outcome && res.outcome !== "GRADED" ? lower(res.outcome) : null);
  const total = res.total != null && res.total !== "" ? ` (${res.total})` : res.ca != null || res.exam != null ? ` (${res.ca ?? 0} + ${res.exam ?? 0})` : "";
  const when = periodWords(res.session, res.semester);
  const code = res.code_as_taken ?? res.courseCode ?? res.code ?? res.course_code ?? null;
  const head = `${passed ? "Passed " : failed ? "Failed " : ""}${mark ?? ""}${total}`.trim();
  return [head || null, when, code && courseCode && code !== courseCode ? `as ${code}` : null, res.stage && res.stage !== "PUBLISHED" ? `result at ${lower(res.stage)}` : null]
    .filter(Boolean).join(", ") || "—";
}

/** the counts of a preview by action, in the order of ACTIONS (a missing count read from the rows) */
export function actionCounts(p: Pick<Preview, "rows" | "counts">): Record<Action, number> {
  const out = { DROP_NOT_OWED: 0, KEEP_CLEARED: 0, REVIEW: 0 } as Record<Action, number>;
  for (const a of ACTIONS) {
    const n = p.counts?.byAction?.[a];
    out[a] = typeof n === "number" ? n : p.rows.filter((r) => r.action === a).length;
  }
  return out;
}

/** the counts of a preview by review kind, only those present, in the order of REVIEW_KINDS (an unknown kind last) */
export function reviewCounts(p: Pick<Preview, "rows" | "counts">): [string, number][] {
  const from = p.counts?.byReviewKind ?? null;
  const m = new Map<string, number>();
  if (from) for (const [k, n] of Object.entries(from)) { if (typeof n === "number" && n > 0) m.set(k, n); }
  else for (const r of p.rows) if (r.review_kind) m.set(r.review_kind, (m.get(r.review_kind) ?? 0) + 1);
  const known = REVIEW_KINDS.filter((k) => m.has(k)).map((k) => [k, m.get(k)!] as [string, number]);
  const other = [...m.entries()].filter(([k]) => !(REVIEW_KINDS as string[]).includes(k)).sort(([a], [b]) => a.localeCompare(b));
  return [...known, ...other];
}

/** the desk's filters, in its address; `all` is the officer's explicit "read the whole session" (P17: never the default) */
export interface DeskFilters { mode: Mode; session: string; dept: string; prog: string; sid: string; sq: string; all?: boolean }

export const deskMode = (v: unknown): Mode => (v === "REVIEW" ? "REVIEW" : "ENTRIES");
export const deskAll = (v: unknown): boolean => v === "1" || v === "true";

export function deskHref(f: Partial<DeskFilters>): string {
  const q = new URLSearchParams();
  if (f.mode && f.mode !== "ENTRIES") q.set("mode", f.mode);
  if (f.session) q.set("session", f.session);
  if (f.dept) q.set("dept", f.dept);
  if (f.prog) q.set("prog", f.prog);
  // the student picked, and the words it was found by (the page names the student from them)
  if (f.sid) q.set("sid", f.sid);
  if (f.sq) q.set("sq", f.sq);
  if (f.all && f.mode !== "REVIEW" && !f.dept && !f.prog && !f.sid) q.set("all", "1");
  const s = q.toString();
  return `/carry-over-reconciliation${s ? `?${s}` : ""}`;
}

/** whether the filters name a scope narrower than the session: a programme, a department or a student */
export const narrowed = (f: Pick<DeskFilters, "prog" | "dept" | "sid">) => !!(f.prog || f.dept || f.sid);

/** the preview's query to the API (session, programme, department, studentId, mode), or null until a scope is chosen: REVIEW needs a
 *  programme, a department or a student (the database refuses CRC_SCOPE), and ENTRIES reads the whole session only when the officer asks
 *  for it (P17: the whole session can take minutes, so it is never the desk's default read) */
export function previewQuery(f: DeskFilters): string | null {
  if (!narrowed(f) && (f.mode === "REVIEW" || !f.all)) return null;
  const q = new URLSearchParams({ mode: f.mode });
  if (f.session) q.set("session", f.session);
  if (f.prog) q.set("programme", f.prog);
  if (f.dept) q.set("department", f.dept);
  if (f.sid) q.set("studentId", f.sid);
  return q.toString();
}

/** a preview that did not come back in time (the browser's limit, API_TIMEOUT, or the portal's read limit, QUERY_TOO_LONG): what the
 *  officer does instead, in the desk's words; null for any other problem (shown as the server wrote it) */
export function previewTimeoutWords(p: { code?: string | null; status?: number } | null | undefined, f: Pick<DeskFilters, "mode" | "prog" | "dept" | "sid">): { title: string; words: string } | null {
  if (!p || (p.code !== "API_TIMEOUT" && p.code !== "QUERY_TOO_LONG" && p.status !== 504)) return null;
  const narrower = f.sid ? "Read it again in a moment." : f.prog ? "Pick one student, or read it again in a quieter hour." : f.dept ? "Pick a programme of the department, or one student." : "Pick a department, a programme or one student.";
  return {
    title: "The list took too long to read",
    words: `${f.mode === "REVIEW" ? "The owed courses to review are read student by student: a department can take a minute or more." : "Every carry-over of the scope is read against the record."} ${narrower} Nothing changed on any registration.`,
  };
}

/** a batch's scope in words: "2025/2026 · programme CSC · department CMP · one student" */
export function scopeWords(scope: Record<string, unknown> | null | undefined): string {
  const s = scope ?? {};
  const v = (k: string) => (typeof s[k] === "string" && s[k] ? String(s[k]) : null);
  const parts = [v("session") ?? "the current session",
    v("programme") ? `programme ${v("programme")}` : null,
    v("department") ? `department ${v("department")}` : null,
    v("studentId") ?? v("student_id") ?? v("student") ? "one student" : null];
  return parts.filter(Boolean).join(" · ");
}

/** how many rows of a batch the apply acts on (DROP_NOT_OWED), from its counts or its rows */
export function dropsOf(b: Pick<Batch, "counts">, rows?: ReconcileRow[] | null): number {
  const n = b.counts?.drop ?? b.counts?.DROP_NOT_OWED;
  return typeof n === "number" ? n : (rows ?? []).filter((r) => r.action === "DROP_NOT_OWED").length;
}

/** a batch's counts in words: "12 to drop · 3 kept as history · 5 to review" (and, applied, what was dropped and skipped) */
export function batchCountsWords(b: Pick<Batch, "counts" | "rows">, rows?: ReconcileRow[] | null): string {
  const c = b.counts ?? {};
  const num = (k: string[], fallback: number) => { for (const x of k) { const n = c[x]; if (typeof n === "number") return n; } return fallback; };
  const rs = rows ?? [];
  const drop = num(["drop", "DROP_NOT_OWED"], rs.filter((r) => r.action === "DROP_NOT_OWED").length);
  const keep = num(["keep", "KEEP_CLEARED"], rs.filter((r) => r.action === "KEEP_CLEARED").length);
  const review = num(["review", "REVIEW"], rs.filter((r) => r.action === "REVIEW").length);
  const applied = num(["applied", "APPLIED"], rs.filter((r) => r.outcome === "APPLIED").length);
  const skipped = num(["skipped", "SKIPPED_CHANGED"], rs.filter((r) => r.outcome === "SKIPPED_CHANGED").length);
  const out = [`${drop} to drop`, `${keep} kept as history`, `${review} to review`];
  if (applied || skipped) out.push(`${applied} dropped`, `${skipped} skipped`);
  return out.join(" · ");
}

/** whether the officer reading may apply the batch: a prepared batch, an office that applies, and never its preparer (the database
 *  refuses CRC_SAME_OFFICER too); with the reason when not */
export function applyBlock(b: Pick<Batch, "state" | "prepared_by">, may: DeskMay, actorId: string | null | undefined): string | null {
  if (b.state !== "PREPARED") return b.state === "APPLIED" ? "This batch is applied." : "This batch is cancelled.";
  if (!may.apply) return "The Academic Office, the Registrar or the Deputy Registrar applies a batch.";
  if (actorId && b.prepared_by && actorId === b.prepared_by) return "You prepared this batch: another officer applies it.";
  return null;
}

/** what the apply does, said before it is pressed */
export function applyWords(b: Pick<Batch, "ref" | "counts">, rows?: ReconcileRow[] | null): string {
  const n = dropsOf(b, rows);
  return `Applying ${b.ref} checks each of its ${n} row${n === 1 ? "" : "s"} proposed for dropping again, now. A carry-over still on its registration, `
    + "still not required (passed before that registration, or cleared by a transfer), its semester still open, with no mark for the student on the class "
    + "and its registration not locked, is marked Dropped: it stays on the student's record and can be restored while the semester is open. A row that "
    + "changed since (its semester closed, a Summer course, a course passed only after the registration, a mark recorded, the course gone) is skipped, with "
    + "the reason. No registration, result or payment is deleted or changed, and the rows kept as history or listed for review are not touched. "
    + "A fee note says what becomes of a fee the course carried; no money moves here. Applying it again changes nothing.";
}

/** the words of an apply's answer: dropped, skipped, or nothing (already applied) */
export function appliedWords(a: Record<string, unknown> | null | undefined): string {
  if (!a) return "Applied.";
  if (a.alreadyApplied === true) return "This batch was already applied: nothing changed.";
  const n = (k: string[]) => { for (const x of k) if (typeof a[x] === "number") return a[x] as number; return 0; };
  const applied = n(["applied", "APPLIED", "dropped"]);
  const skipped = n(["skipped", "SKIPPED_CHANGED", "skippedChanged"]);
  return `${applied} carry-over${applied === 1 ? "" : "s"} dropped${skipped ? `; ${skipped} skipped because ${skipped === 1 ? "it" : "they"} changed since` : ""}.`;
}

/** the words of a prepare's answer */
export function preparedWords(a: { ref?: string; rows?: number; drop?: number; keep?: number; review?: number } | null | undefined): string {
  if (!a) return "The batch is prepared.";
  return `${a.ref ?? "The batch"} is prepared: ${a.rows ?? 0} row${(a.rows ?? 0) === 1 ? "" : "s"} (${a.drop ?? 0} to drop, ${a.keep ?? 0} kept as history, ${a.review ?? 0} to review). `
    + "Another officer of the Academic Office or the Registry applies it.";
}

/** the note over the desk */
export const DESK_NOTE = "A course the student has passed is not a carry-over. Where a registration still holds one as a carry-over, this desk lists it: "
  + "prepare a batch for the scope, and another officer applies it — each carry-over not required is marked Dropped, never deleted. "
  + "A carry-over on a closed semester's registration, and one owed when it was registered and passed later, is kept as history and never dropped; "
  + "a paid Summer course is decided on the Summer Semester desk. Past sessions stay readable. "
  + "A course only uncertain (a placeholder mark, another code with the same title, a retake with no result) is listed for review and never changed here.";
