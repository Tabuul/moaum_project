/**
 * V810 · the MBBS session and MBBS cohorts — the shapes /api/v1/college/mbbs-session and /api/v1/college/cohorts return, and the
 * words, filters and figures the screens build from them. Pure: no fetch, no React, relative imports only (node --test reads it).
 */

/** what the acting office may do with a programme's cohorts (college.batch_access) */
export type Access = "WRITE" | "MEMBERS" | "READ" | null;

/** a session the MBBS session or a cohort may stand in (college.session_options) */
export interface SessionOption {
  session: string; state: string; starts_on: string; is_university: boolean; selectable: boolean; why: string | null;
}

/** one change of the MBBS session, its plan or its allowance (college.programme_session_event) */
export interface MbbsSessionEvent {
  id: string; kind: string; from_session: string | null; to_session: string | null; planned_session: string | null; planned_from: string | null;
  behind_from: number | null; behind_to: number | null; batches_moved: number; students_moved: number; university: string | null;
  roll_over_to: string | null; at: string; office: string | null; reason: string | null; by_name: string | null;
}

/** GET /college/mbbs-session */
export interface MbbsSession {
  programme: string; programme_name: string | null; session: string; own: boolean; university: string; allowance: number;
  planned_session: string | null; planned_from: string | null; planned_note: string | null; set_at: string | null; reason: string | null;
  rolled_over_to: string | null; set_by_name: string | null; set_office: string | null; active_cohorts: number; following_cohorts: number;
  studying: number; in_no_cohort: number; options: SessionOption[]; events: MbbsSessionEvent[];
  done?: { session: string; own: boolean; previous: string; cohortsMoved: number; studentsMoved: number; inNoCohort: number; inOtherCohorts: number;
    cohorts: { id: string; name: string; members: MoveCounts }[] };
}

/** GET /college/mbbs-session/preview */
export interface MbbsSessionPreview {
  programme: string; current: string; currentOwn: boolean; target: string; targetOwn: boolean; university: string;
  cohorts: { id: string; code: string; name: string; level: number; session: string; moves: number; already: number; held: number; notStudying: number;
    blocked: number; blockedWhy: Record<string, number> | null }[];
  otherCohorts: number; inOtherCohorts: number; inNoCohort: number;
}

export type CohortStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

/** a cohort as the API reads it (MbbsCohortController.COHORT_ROW) */
export interface CohortRow {
  id: string; code: string; name: string; programme_code: string; programme: string | null; dept_code: string | null; department: string | null;
  faculty_code: string | null; faculty: string | null; entry_session: string; admission_year: number; session: string; own_session: boolean;
  follows_mbbs_session: boolean; level: number; expected_graduation_year: number | null; projected_graduation_year: number | null;
  description: string | null; status: CohortStatus; created_at: string; created_office: string | null; updated_at: string; updated_office: string | null;
  rolled_over_to: string | null; created_by_name: string | null; members: number; studying: number; out_of_step: number;
}

/** GET /college/cohorts */
export interface CohortsView {
  cohorts: CohortRow[]; mbbsSession: MbbsSession; levels: { level: number; phase: string | null }[]; actingLevel: number | null; access: Access;
}

/** GET /college/cohorts/options */
export interface CohortOption { id: string; code: string; name: string; level: number; status: CohortStatus; session: string }

export interface Fees { paid: number; partPaid: number; notPaid: number; pending: number; noCharge: number; notStated: number }

/** college.batch_dashboard */
export interface Dashboard {
  total: number; studying: number; inactive: number; graduated: number; outOfStep: number; registered: number; notRegistered: number;
  resultsAwaited: number; professionalAwaited: number; fees: Fees;
  byLevel: { level: number; n: number }[]; bySession: { session: string; n: number }[]; bySex: { sex: string; n: number }[];
  byStatus: { status: string; n: number }[]; byCohort: { id: string; name: string; level: number; n: number }[];
}

/** a semester of the cohort's calendar, with the College Calendar's and the University's for reference */
export interface CalendarRow {
  session: string; ordinal: number; starts_on: string | null; ends_on: string | null; registration_opens: string | null; registration_closes: string | null;
  exams_from: string | null; exams_to: string | null; results_from: string | null; results_to: string | null; set_at: string | null; set_office: string | null;
  reason: string | null; college_starts_on: string | null; college_ends_on: string | null; university_registration_opens: string | null;
  university_registration_closes: string | null; university_exams_from: string | null; university_exams_to: string | null;
  university_results_due: string | null; university_state: string | null;
}

/** GET /college/cohorts/{id} */
export interface CohortPage {
  cohort: CohortRow; dashboard: Dashboard; calendar: CalendarRow[]; sessionOptions: SessionOption[]; mbbsSession: string | null;
  access: Access; actingLevel: number | null; done?: Record<string, unknown>;
}

/** a member as GET /college/cohorts/{id}/members reads them (college.batch_member_rows) */
export interface MemberRow {
  batch_id: string; batch_code: string; batch_name: string; batch_level: number; student_id: string; matric_no: string | null; admission_no: string | null;
  jamb_reg_no: string | null; name: string; sex: string | null; level: number | null; status: string; entry_session: string | null; admission_year: number | null;
  session: string | null; own_session: boolean; in_step: boolean; joined_at: string; studying: boolean; graduated: boolean; registered: boolean;
  results_awaited: number | null; professional_awaited: boolean; fees: string | null; fees_pending: boolean;
}

/** a student the cohort may be given (college.batch_candidates) */
export interface CandidateRow {
  student_id: string; matric_no: string | null; admission_no: string | null; jamb_reg_no: string | null; name: string; sex: string | null; level: number | null;
  previous_level: number | null; status: string; entry_session: string | null; admission_year: number | null; session: string | null; own_session: boolean;
  batch_id: string | null; batch_name: string | null;
}
export interface Candidates { rows: CandidateRow[]; total: number; limit: number; offset: number }

/** college.batch_assign_preview */
export interface AssignPreviewRow {
  student_id: string; matric_no: string | null; admission_no: string | null; name: string | null; level: number | null; status: string | null;
  from_batch: string | null; from_batch_name: string | null; own_session: string | null; outcome: "JOIN" | "TRANSFER" | "ALREADY" | "REFUSED";
  why: string | null; session_outcome: string | null; warning: string | null;
}
export interface AssignPreview { rows: AssignPreviewRow[]; counts: Record<string, number> }

/** POST /college/cohorts/{id}/assign */
export interface AssignDone {
  act: string; asked: number; joined: number; transferred: number; already: number; refused: number;
  refusedList: { student: string; matric: string | null; name: string; why: string }[]; sessionMoved: number; held: number; notStudying: number; session: string;
}

/** college.batch_move_members' summary */
export interface MoveCounts { moved?: number; already?: number; held?: number; notStudying?: number; blocked?: number; blockedWhy?: Record<string, number> | null }

/** college.batch_move_preview */
export interface MoveRow { student_id: string; matric_no: string | null; name: string; level: number | null; status: string; own_session: string | null; outcome: string; why: string | null }
export interface MovePreview { target: string; own: boolean; rows: MoveRow[]; counts: Record<string, number> }

/** college.batch_promote_preview */
export interface PromoteRow {
  student_id: string; matric_no: string | null; name: string; level: number | null; status: string; decision: string | null; decision_state: string | null;
  decision_session: string | null; outcome: string; tick: boolean; tickable: boolean;
}
export interface PromotePreview { rows: PromoteRow[]; counts: Record<string, number> }

/** GET …/history */
export interface HistoryAct { id: string; kind: string; before: unknown; after: unknown; counts: unknown; reason: string | null; at: string; office: string | null; by_name: string | null }
export interface HistoryMember {
  id: string; student_id: string; matric_no: string | null; name: string; kind: string; from_batch: string | null; from_name: string | null; to_batch: string | null;
  to_name: string | null; level_from: number | null; level_to: number | null; session_from: string | null; session_to: string | null; act_id: string | null;
  at: string; office: string | null; reason: string | null; detail: string | null; by_name: string | null;
}
export interface History { acts: HistoryAct[]; members: HistoryMember[] }

/** GET /audit/cohort-changes */
export interface AuditChange {
  at: string; area: "COHORT" | "MBBS_SESSION"; kind: string; subject: string | null; subject_name: string | null; before: unknown; after: unknown;
  counts: unknown; reason: string | null; office: string | null; by_name: string | null;
}

/* ── who may do what (the database refuses anyway; the screens hide what the office cannot do) ── */

/** the offices that set the MBBS session, its allowance and its plan (college.programme_session_may) */
export const SESSION_SETTERS = ["provost", "collegesecretary", "academic", "registrar", "dregistrar", "super"];

/** create, change, set the session, promote, the calendar, the status */
export const mayWrite = (a: Access) => a === "WRITE";
/** assign, transfer and remove students (the MBBS Coordinator too, at their level) */
export const mayMove = (a: Access) => a === "WRITE" || a === "MEMBERS";
export const maySetMbbsSession = (a: Access, office: string | null | undefined) => a === "WRITE" && SESSION_SETTERS.includes(office ?? "");

/** at most this many students in one act (MbbsCohortController.Students, college.batch_assign) */
export const MAX_STUDENTS = 3000;

/* ── the member list's figures (GET members?show=) ── */

export const MEMBER_FIGURES = [
  { id: "all", label: "Every member" },
  { id: "studying", label: "Studying" },
  { id: "inactive", label: "Not studying" },
  { id: "graduated", label: "Graduated" },
  { id: "outOfStep", label: "Out of step with the cohort's session" },
  { id: "registered", label: "Registered" },
  { id: "notRegistered", label: "Not registered" },
  { id: "resultsAwaited", label: "Course results not yet published" },
  { id: "professionalAwaited", label: "Professional examination result awaited" },
  { id: "paid", label: "School fees paid" },
  { id: "partPaid", label: "School fees part paid" },
  { id: "notPaid", label: "School fees not paid" },
  { id: "pending", label: "Payment pending at the gateway" },
  { id: "noCharge", label: "No school fees charged" },
  { id: "notStated", label: "School fees not stated" },
] as const;

export type MemberFigure = (typeof MEMBER_FIGURES)[number]["id"];

export function isFigure(s: string | null | undefined): s is MemberFigure {
  return !!s && MEMBER_FIGURES.some((f) => f.id === s);
}

export function figureLabel(s: string | null | undefined): string {
  return MEMBER_FIGURES.find((f) => f.id === s)?.label ?? "Every member";
}

/** the member list's filter: a dashboard figure and the narrowing beside it */
export interface MemberFilter { show: MemberFigure; level: string; session: string; sex: string; status: string; q: string }

export const NO_MEMBER_FILTER: MemberFilter = { show: "all", level: "", session: "", sex: "", status: "", q: "" };

const MEMBER_KEYS = ["level", "session", "sex", "status", "q"] as const;

/** the filter read from the address (?show=paid&level=300) — anything unknown is left out */
export function memberFilterFrom(get: (k: string) => string | null | undefined): MemberFilter {
  const show = get("show");
  const out: MemberFilter = { ...NO_MEMBER_FILTER, show: isFigure(show) ? show : "all" };
  for (const k of MEMBER_KEYS) out[k] = (get(k) ?? "").trim();
  if (out.level && !/^\d{3}$/.test(out.level)) out.level = "";
  return out;
}

/** the query string GET members takes (no leading "?"; "all" and blanks left out) */
export function memberQuery(f: MemberFilter): string {
  const q = new URLSearchParams();
  if (f.show && f.show !== "all") q.set("show", f.show);
  for (const k of MEMBER_KEYS) if (f[k].trim()) q.set(k, f[k].trim());
  return q.toString();
}

/** the filter as the export's header lines */
export function memberFilterMeta(f: MemberFilter): [string, string][] {
  const out: [string, string][] = [["Figure", figureLabel(f.show)]];
  if (f.level) out.push(["Level", `${f.level} Level`]);
  if (f.session) out.push(["Academic session", f.session]);
  if (f.sex) out.push(["Sex", sexWords(f.sex)]);
  if (f.status) out.push(["Student status", titleCase(f.status)]);
  if (f.q) out.push(["Search", f.q]);
  return out;
}

/* ── the students a cohort may be given (GET candidates) ── */

export interface CandidateFilter {
  admissionYear: string; entrySession: string; level: string; previousLevel: string; status: string; matric: string; admission: string;
  cohort: string; session: string; q: string;
}

/** the picker opens on the studying students in no cohort */
export const DEFAULT_CANDIDATE_FILTER: CandidateFilter = {
  admissionYear: "", entrySession: "", level: "", previousLevel: "", status: "STUDYING", matric: "", admission: "", cohort: "NONE", session: "", q: "",
};

const CANDIDATE_KEYS = ["admissionYear", "entrySession", "level", "previousLevel", "status", "matric", "admission", "cohort", "session", "q"] as const;

/** the query string GET candidates (and candidates/ids) takes: the programme first, the filters, then the page */
export function candidateQuery(programme: string | null, f: CandidateFilter, page?: { limit: number; offset: number }): string {
  const q = new URLSearchParams();
  if (programme) q.set("programme", programme);
  for (const k of CANDIDATE_KEYS) {
    const v = f[k].trim();
    if (v && !(k === "cohort" && v === "ANY")) q.set(k, v);
  }
  if (page) {
    q.set("limit", String(page.limit));
    q.set("offset", String(Math.max(0, page.offset)));
  }
  return q.toString();
}

/* ── sessions ── */

/** a session is written YYYY/YYYY, the second year the first's next */
export function isSessionName(s: string | null | undefined): boolean {
  const m = /^(\d{4})\/(\d{4})$/.exec((s ?? "").trim());
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

/** the session after one (2024/2025 → 2025/2026) */
export function nextSession(s: string | null | undefined): string | null {
  if (!isSessionName(s)) return null;
  const y = Number((s as string).trim().slice(0, 4)) + 1;
  return `${y}/${y + 1}`;
}

/** a cohort's admission year by default: the entry session's first year */
export function admissionYearOf(entry: string | null | undefined): number | null {
  return isSessionName(entry) ? Number((entry as string).trim().slice(0, 4)) : null;
}

/** the expected graduation year when none is stated: the admission year and a year for each level to the final one */
export function projectedGraduation(admissionYear: number | null | undefined, finalLevel: number | null | undefined): number | null {
  if (admissionYear == null || !Number.isFinite(admissionYear)) return null;
  return admissionYear + Math.max(Math.floor((finalLevel ?? 600) / 100), 1);
}

/** the levels a cohort passes through: 100 Level to its final one (the projected graduation counts a year a level, MBBS's six by default) */
export function levelsOf(c: Pick<CohortRow, "projected_graduation_year" | "admission_year" | "level">): number[] {
  const years = c.projected_graduation_year != null ? c.projected_graduation_year - c.admission_year : 6;
  const last = Math.max(Math.min(years, 9), Math.ceil(c.level / 100), 1) * 100;
  const out: number[] = [];
  for (let l = 100; l <= last; l += 100) out.push(l);
  return out;
}

/** the MBBS session as stored: a session of the College's own, or "UNIVERSITY" — what POST mbbs-session takes as expected */
export function storedSession(own: boolean, session: string): string {
  return own ? session : "UNIVERSITY";
}

/** how a cohort stands to the session it is in: following the MBBS session, a session of its own, or the University's */
export function sessionBadge(c: Pick<CohortRow, "own_session" | "follows_mbbs_session">): { label: string; kind: "info" | "warn" | "grey" } {
  if (c.follows_mbbs_session) return { label: "follows MBBS", kind: "info" };
  if (c.own_session) return { label: "own", kind: "warn" };
  return { label: "University's", kind: "grey" };
}

/** why a session cannot be chosen for the MBBS session or a cohort (college.session_options) */
export function optionWhyWords(why: string | null | undefined): string {
  switch (why) {
    case "BEFORE_ENTRY": return "before the cohort's entry session";
    case "TOO_FAR_BEHIND": return "further behind the University than the allowance";
    default: return why ? why.replace(/_/g, " ").toLowerCase() : "";
  }
}

/* ── words ── */

export function titleCase(s: string | null | undefined): string {
  if (!s) return "";
  const t = s.replace(/_/g, " ").toLowerCase();
  return t[0].toUpperCase() + t.slice(1);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${Number(n || 0).toLocaleString("en-GB")} ${Number(n) === 1 ? one : many}`;
}

export function sexWords(s: string | null | undefined): string {
  return s === "M" ? "Male" : s === "F" ? "Female" : "Not stated";
}

export function semesterWords(ordinal: number): string {
  return ordinal === 1 ? "First semester" : ordinal === 2 ? "Second semester" : ordinal === 3 ? "Third semester" : `Semester ${ordinal}`;
}

export const STATUS_WORDS: Record<CohortStatus, [string, "ok" | "grey" | "warn"]> = {
  ACTIVE: ["Active", "ok"], INACTIVE: ["Inactive", "grey"], ARCHIVED: ["Archived", "warn"],
};

/** why a student cannot join a cohort or move with its session — the preview's and the refused list's words */
export function whyWords(why: string | null | undefined): string {
  switch (why) {
    case "NO_STUDENT": return "no such student";
    case "DUPLICATE_RECORD": return "a duplicate record";
    case "NOT_THE_PROGRAMME": return "not in the cohort's programme";
    case "LEVEL_NOT_YOURS": return "not at the level you coordinate";
    case "IN_ANOTHER_COHORT": return "in another cohort — choose Transfer to move them";
    case "NOT_COLLEGE_PROGRAMME": return "not in a programme the College runs";
    case "OWN_CALENDAR": return "on a calendar of its own (CCE or postgraduate)";
    case "NOT_STUDYING": return "not studying";
    case "NO_ENTRY_SESSION": return "no entry session on the record";
    case "NOT_APPROVED": return "the session is not open to them";
    case "BEFORE_ENTRY": return "before their entry session";
    case "TOO_FAR_BEHIND": return "further behind the University than the programme allows";
    case "BEHIND_YOUR_REGISTRATION": return "earlier than a session they registered courses in";
    case "LEVEL_REGISTERED_ELSEWHERE": return "their present level is registered in another session";
    case "REGISTERED_AT_ANOTHER_LEVEL": return "the session holds their registration of another level";
    case "HELD": return "a College year still open in another session keeps them in it";
    default: return why ? why.replace(/_/g, " ").toLowerCase() : "";
  }
}

/** a count of refusals by why ({"BEFORE_ENTRY": 2}) as one line */
export function blockedLine(why: Record<string, number> | null | undefined): string {
  if (!why) return "";
  return Object.entries(why).filter(([, n]) => Number(n) > 0).map(([k, n]) => `${Number(n).toLocaleString("en-GB")} ${whyWords(k)}`).join("; ");
}

export const ASSIGN_OUTCOME: Record<string, [string, "ok" | "info" | "grey" | "bad"]> = {
  JOIN: ["Joins", "ok"], TRANSFER: ["Transferred in", "info"], ALREADY: ["Already in the cohort", "grey"], REFUSED: ["Refused", "bad"],
};

/** how a student's session stands when they join or the cohort moves */
export const SESSION_OUTCOME: Record<string, [string, "ok" | "info" | "grey" | "warn" | "bad"]> = {
  MOVE: ["Moves to the cohort's session", "ok"], ALREADY: ["Already in it", "grey"], HELD: ["Held where they are", "warn"],
  NOT_STUDYING: ["Not studying: no session written", "grey"], BLOCKED: ["Cannot move", "bad"],
};

export const PROMOTE_OUTCOME: Record<string, [string, "ok" | "info" | "grey" | "warn" | "bad"]> = {
  PROMOTE: ["Promote: the Board's decision", "ok"], NO_DECISION: ["No Board decision yet", "info"], HELD: ["Held by the Board", "warn"],
  AT_TARGET: ["Already at the next level", "grey"], OUT_OF_STEP: ["At another level", "grey"], NOT_STUDYING: ["Not studying", "grey"],
};

/** the order the promotion's counts are shown in */
export const PROMOTE_ORDER = ["PROMOTE", "NO_DECISION", "HELD", "AT_TARGET", "OUT_OF_STEP", "NOT_STUDYING"];

/** the students ticked when the preview opens: the Board's PROMOTE only (NO_DECISION may be ticked, HELD never) */
export function initialTicks(rows: Pick<PromoteRow, "student_id" | "tick" | "tickable">[]): Set<string> {
  return new Set(rows.filter((r) => r.tick && r.tickable).map((r) => r.student_id));
}

/** what the promotion would do: the ticked move up, the tickable left unticked and the Board's HELD stay */
export function promoteSummary(rows: Pick<PromoteRow, "student_id" | "outcome" | "tickable">[], ticked: Set<string>): { up: number; stay: number; untouched: number } {
  let up = 0, stay = 0, untouched = 0;
  for (const r of rows) {
    if (r.tickable && ticked.has(r.student_id)) up++;
    else if (r.tickable || r.outcome === "HELD") stay++;
    else untouched++;
  }
  return { up, stay, untouched };
}

/** the school fees as the member list says them; a payment open at the gateway is said apart, never as unpaid */
export function feesWords(fees: string | null | undefined, pending: boolean): string {
  const w = fees === "PAID" ? "Paid" : fees === "PART_PAID" ? "Part paid" : fees === "NOT_PAID" ? "Not paid" : fees === "NO_CHARGE" ? "No charge"
    : fees === "NOT_STATED" ? "Not stated" : "—";
  return pending ? `${w === "—" ? "" : `${w} · `}payment pending at the gateway` : w;
}

export function mbbsEventWords(kind: string): string {
  switch (kind) {
    case "SET": return "MBBS session set";
    case "PLANNED": return "Next session planned";
    case "PLAN_CLEARED": return "Plan cleared";
    case "ROLL_OVER": return "Session roll-over";
    case "ALLOWANCE": return "Allowance changed";
    default: return titleCase(kind);
  }
}

export function actWords(kind: string): string {
  switch (kind) {
    case "CREATE": return "Created";
    case "UPDATE": return "Changed";
    case "STATUS": return "Status changed";
    case "ASSIGN": return "Students assigned";
    case "TRANSFER": return "Students transferred in";
    case "REMOVE": return "Students removed";
    case "SESSION": return "Session set";
    case "PROMOTE": return "Promoted";
    case "CALENDAR": return "Calendar";
    case "ROLL_OVER": return "Session roll-over";
    case "MBBS_SESSION": return "Moved with the MBBS session";
    default: return titleCase(kind);
  }
}

/** a member's change, from the cohort's side: a transfer is in or out */
export function memberEventWords(kind: string, cohortId: string | null, fromBatch: string | null, toBatch: string | null): string {
  switch (kind) {
    case "ASSIGNED": return "Assigned";
    case "TRANSFERRED": return cohortId && fromBatch === cohortId && toBatch !== cohortId ? "Transferred out" : "Transferred in";
    case "REMOVED": return "Removed";
    case "LEFT_PROGRAMME": return "Left the programme";
    case "PROMOTED": return "Promoted";
    case "HELD": return "Held";
    case "SESSION_MOVED": return "Session moved";
    case "OUT_OF_STEP": return "Out of step";
    case "SYNCED": return "Brought to the cohort's session";
    default: return titleCase(kind);
  }
}

/* ── the history's before, after and counts (jsonb) ── */

/** a jsonb column as a plain value: the API may send the driver's wrapper ({type: "jsonb", value: "…"}) or a string of JSON */
export function unwrapJson(v: unknown): unknown {
  if (v == null) return null;
  if (typeof v === "string") {
    const t = v.trim();
    if (t.startsWith("{") || t.startsWith("[")) {
      try { return JSON.parse(t); } catch { return v; }
    }
    return v;
  }
  if (typeof v === "object" && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if ((o.type === "jsonb" || o.type === "json") && "value" in o) return o.value == null ? null : unwrapJson(String(o.value));
  }
  return v;
}

const KEY_WORDS: Record<string, string> = {
  session: "Session", followsMbbsSession: "Follows the MBBS session", sync: "Members brought to it", level: "Level", status: "Status", code: "Code",
  name: "Name", programme: "Programme", entrySession: "Entry session", admissionYear: "Admission year", expectedGraduationYear: "Expected graduation",
  description: "Description", behind: "Allowance", planned: "Planned", asked: "Asked", joined: "Joined", transferred: "Transferred", already: "Already",
  refused: "Refused", sessionMoved: "Sessions moved", held: "Held", notStudying: "Not studying", removed: "Removed", moved: "Moved", blocked: "Blocked",
  behindMoved: "Moved on from behind the cohort",
  blockedWhy: "Why", promoted: "Promoted", heldByHold: "Held by a department hold", atTarget: "At the next level", outOfStep: "Out of step",
  cohorts: "Cohorts", students: "Students", members: "Members", ordinal: "Semester", starts_on: "Starts", ends_on: "Ends", registration_opens: "Registration opens",
  registration_closes: "Registration closes", exams_from: "Examinations from", exams_to: "Examinations to", results_from: "Results from",
  results_to: "Results to", cleared: "Back to the College Calendar",
};

function valueWords(k: string, v: unknown): string {
  if (v === true) return "yes";
  if (v === false) return "no";
  if (v === "UNIVERSITY" && (k === "session" || k === "to" || k === "from")) return "the University's";
  if (Array.isArray(v)) return String(v.length);
  if (v && typeof v === "object") {
    if (k === "blockedWhy") return blockedLine(v as Record<string, number>);
    return describeJson(v);
  }
  return String(v);
}

/** a before, after or counts object in a line: "Session: 2024/2025 · Follows the MBBS session: yes" */
export function describeJson(raw: unknown): string {
  const v = unwrapJson(raw);
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v)) return `${v.length}`;
  return Object.entries(v as Record<string, unknown>)
    .filter(([, x]) => x != null && x !== "" && !(Array.isArray(x) && x.length === 0) && !(typeof x === "object" && !Array.isArray(x) && Object.keys(x as object).length === 0))
    .map(([k, x]) => `${KEY_WORDS[k] ?? k}: ${valueWords(k, x)}`)
    .join(" · ");
}

/** what an act changed: the keys whose value differs ("Name: A → B"), or the after alone when there was no before */
export function changeLine(before: unknown, after: unknown): string {
  const b = unwrapJson(before), a = unwrapJson(after);
  if (b && a && typeof b === "object" && typeof a === "object" && !Array.isArray(b) && !Array.isArray(a)) {
    const bo = b as Record<string, unknown>, ao = a as Record<string, unknown>;
    const keys = [...new Set([...Object.keys(bo), ...Object.keys(ao)])];
    const changed = keys.filter((k) => JSON.stringify(bo[k] ?? null) !== JSON.stringify(ao[k] ?? null));
    if (changed.length) {
      return changed.map((k) => `${KEY_WORDS[k] ?? k}: ${bo[k] == null ? "—" : valueWords(k, bo[k])} → ${ao[k] == null ? "—" : valueWords(k, ao[k])}`).join(" · ");
    }
    return describeJson(a);
  }
  if (a != null) return describeJson(a);
  return describeJson(b);
}

/* ── the calendar ── */

export const CALENDAR_FIELDS = [
  ["starts_on", "startsOn", "Semester starts"],
  ["ends_on", "endsOn", "Semester ends"],
  ["registration_opens", "registrationOpens", "Registration opens"],
  ["registration_closes", "registrationCloses", "Registration closes"],
  ["exams_from", "examsFrom", "Examinations from"],
  ["exams_to", "examsTo", "Examinations to"],
  ["results_from", "resultsFrom", "Result processing from"],
  ["results_to", "resultsTo", "Result processing to"],
] as const;

export type CalendarKey = (typeof CALENDAR_FIELDS)[number][0];
export type CalendarDates = Record<CalendarKey, string>;

/** a semester's own dates as the date inputs hold them (YYYY-MM-DD, blank for none) */
export function calendarDates(row: Partial<Record<CalendarKey, string | null>>): CalendarDates {
  const out = {} as CalendarDates;
  for (const [k] of CALENDAR_FIELDS) out[k] = (row[k] ?? "").slice(0, 10);
  return out;
}

export function calendarChanged(row: Partial<Record<CalendarKey, string | null>>, edit: CalendarDates): boolean {
  const was = calendarDates(row);
  return CALENDAR_FIELDS.some(([k]) => was[k] !== edit[k]);
}

/** the body of PUT …/calendar; every date blank returns the semester to the College Calendar */
export function calendarBody(session: string, ordinal: number, edit: CalendarDates, reason: string): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = { session, ordinal };
  for (const [k, api] of CALENDAR_FIELDS) out[api] = edit[k].trim() ? edit[k].trim() : null;
  out.reason = reason.trim();
  return out;
}

export function calendarCleared(edit: CalendarDates): boolean {
  return CALENDAR_FIELDS.every(([k]) => !edit[k].trim());
}

/* ── the member list as a sheet (Excel and PDF of every member of the filter) ── */

export const MEMBER_SHEET_HEADERS = ["Cohort", "Matriculation number", "Admission number", "Name", "Sex", "Level", "Status", "Entry session",
  "Admission year", "Academic session", "Session of their own", "In step with the cohort", "Registered", "Course results awaited",
  "Professional result awaited", "School fees", "Joined the cohort"];

export function memberSheet(rows: MemberRow[]): (string | number | null)[][] {
  return rows.map((r) => [
    `${r.batch_name} (${r.batch_code})`, r.matric_no ?? "", r.admission_no ?? "", r.name, sexWords(r.sex), r.level ?? null, titleCase(r.status),
    r.entry_session ?? "", r.admission_year ?? null, r.session ?? "", r.own_session ? "Yes" : "No", r.in_step ? "Yes" : "No",
    r.studying ? (r.registered ? "Yes" : "No") : "—", r.results_awaited ?? null, r.professional_awaited ? "Yes" : "No",
    r.studying ? feesWords(r.fees, r.fees_pending) : "—", (r.joined_at ?? "").slice(0, 10),
  ]);
}

/** the counts of a list by one column, in the order first met */
export function countBy<T>(rows: T[], key: (r: T) => string | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const k = key(r) ?? "";
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** the reason every act carries: ten characters or more (college.batch_may) */
export const reasonOk = (r: string) => r.trim().length >= 10;
