/** V789: a student transferred to another department or programme for academic underperformance, with the level stepped down, no
 *  longer registers the carry-overs of the former department. The words of the clearance desk, its detail, the ground on the transfer
 *  forms and the student's notes, and the shapes the API answers with (registration.transfer_clearance_*): the server decides every
 *  clearance; the screens only say it. Node-tested. */

import { shownCode } from "./course-code.ts";
import { carryStateOf, mayDropStale, type CarryStated } from "./carry-state.ts";

/* ── the words ── */

export type ClearanceState = "UNCLASSIFIED" | "NOT_ELIGIBLE" | "NO_STEP_DOWN" | "REVIEW" | "CLEARED" | "REVOKED";
export type ReviewReason = "MOVED_SINCE" | "LEVEL_RESTORED";
export type Exclusion = "POSTGRADUATE" | "COLLEGE" | "SAME_PROGRAMME" | "GRADUATED";
export type Verdict = "CLEARED" | "KEPT_NEW_PROGRAMME" | "KEPT_GENERAL" | "REVIEW";
export type LineReview = "OPTIONAL_IN_NEW_PROGRAMME" | "EQUIVALENT_IN_NEW_PROGRAMME" | "NEW_DEPARTMENT_COURSE" | "NEITHER_PROGRAMME";
export type LineBasis = "FORMER_PROGRAMME" | "FORMER_DEPARTMENT" | "OFFICER";
export type LevelBasis = "TRANSFER_RECORD" | "LEVEL_DECISION" | "APPROVAL_DOCUMENT";
export type SemesterBasis = "TRANSFER_RECORD" | "REGISTRATION" | "DEFAULT" | "OFFICER";
export type SourceKind = "IDT" | "SWAP" | "RESTORE";
export type ApprovalStatus = "EFFECTED" | "COMPLETED" | "RESTORED";
export type Ground = "UNDERPERFORMANCE" | "OTHER";
export type Flag = "GROUND_NOT_RECORDED" | "STEP_DOWN_ON_RECORD" | "LEVELS_TO_CONFIRM" | "STEP_DOWN_NOT_RECORDED" | "LEVEL_DECISION_TO_LINK" | "LEVEL_RESTORED"
  | "MOVED_SINCE" | "COURSES_TO_REVIEW" | "LINES_OUTSIDE_PERIOD" | "SEMESTER_ASSUMED" | "OPEN_REQUEST" | "STILL_REGISTERED" | "DUPLICATE_MOVE" | "CARRIED_FORWARD";
export type Act = "DISCOVERED" | "CLASSIFIED" | "CLEARED" | "TOPPED_UP" | "STATE_CHANGED" | "COURSE_CLEARED" | "COURSE_RESTORED" | "REVOKED" | "CARRIED_FORWARD"
  | "REQUESTED" | "REQUEST_DECIDED" | "REQUEST_WITHDRAWN" | "DRAFT_PURGED" | "SUMMER_FLAGGED";
export type Via = "TRANSFER_FORM" | "BULK" | "REVIEW" | "REQUEST" | "SWEEP" | "MIGRATION" | "TRIGGER";
export type RequestAction = "CLEAR_COURSE" | "RESTORE_COURSE" | "REVOKE" | "LOOK_AGAIN";
export type RequestState = "PENDING" | "APPLIED" | "DECLINED" | "WITHDRAWN";
export type DeskTab = "REVIEW" | "CLEARED" | "NOT_ELIGIBLE" | "REVOKED" | "ALL";
type Tone = "warn" | "grey" | "info" | "ok" | "bad";

export const STATE_WORD: Record<ClearanceState, string> = {
  UNCLASSIFIED: "Ground not recorded", NOT_ELIGIBLE: "Not cleared by this rule", NO_STEP_DOWN: "No step-down on record",
  REVIEW: "For review", CLEARED: "Cleared", REVOKED: "Revoked",
};
export const STATE_KIND: Record<ClearanceState, "warn" | "grey" | "info" | "ok" | "bad"> = {
  UNCLASSIFIED: "warn", NOT_ELIGIBLE: "grey", NO_STEP_DOWN: "warn", REVIEW: "warn", CLEARED: "ok", REVOKED: "grey",
};
export const REVIEW_REASON_WORD: Record<ReviewReason, string> = {
  MOVED_SINCE: "Moved again since", LEVEL_RESTORED: "The step-down was reversed by a later correction",
};
export const EXCLUSION_WORD: Record<Exclusion, string> = {
  POSTGRADUATE: "A postgraduate student", COLLEGE: "Now on a College programme (its own carry-over rules)",
  SAME_PROGRAMME: "The same programme", GRADUATED: "Graduated",
};
export const VERDICT_WORD = {
  CLEARED: "Cleared: a former-department carry-over", KEPT_NEW_PROGRAMME: "Still owed: the new programme requires this course",
  KEPT_GENERAL: "Still owed: a General Studies course (GST/EPS)",
  REVIEW_OPTIONAL_IN_NEW_PROGRAMME: "For review: the new programme takes this course only as an elective, or on another track or specialisation",
  REVIEW_EQUIVALENT_IN_NEW_PROGRAMME: "For review: the new programme takes a course of the same family",
  REVIEW_NEW_DEPARTMENT_COURSE: "For review: a course of the new department the new programme does not take",
  REVIEW_NEITHER_PROGRAMME: "For review: neither programme takes this course",
} satisfies Record<Exclude<Verdict, "REVIEW"> | `REVIEW_${LineReview}`, string>;
export const VERDICT_KIND: Record<Verdict, Tone> = { CLEARED: "ok", KEPT_NEW_PROGRAMME: "bad", KEPT_GENERAL: "bad", REVIEW: "warn" };
export const BASIS_WORD: Record<LineBasis, string> = {
  FORMER_PROGRAMME: "Taken by the former programme", FORMER_DEPARTMENT: "A course of the former department", OFFICER: "Cleared by an officer",
};
export const LEVEL_BASIS_WORD: Record<LevelBasis, string> = {
  TRANSFER_RECORD: "Levels on the transfer record", LEVEL_DECISION: "A level decision", APPROVAL_DOCUMENT: "Levels in the approval document",
};
export const SEMESTER_BASIS_WORD: Record<SemesterBasis, string> = {
  TRANSFER_RECORD: "As the transfer record says", REGISTRATION: "The first period not registered before the transfer",
  DEFAULT: "Not recorded: taken as the first semester", OFFICER: "Set by an officer",
};
export const FLAG_WORD: Record<Flag, string> = {
  GROUND_NOT_RECORDED: "Ground not recorded", STEP_DOWN_ON_RECORD: "Step-down on the transfer record",
  LEVELS_TO_CONFIRM: "Levels to state from the approval", STEP_DOWN_NOT_RECORDED: "No step-down recorded",
  LEVEL_DECISION_TO_LINK: "A step-down decision to link", LEVEL_RESTORED: "Step-down reversed", MOVED_SINCE: "Moved again since",
  COURSES_TO_REVIEW: "Courses to review", LINES_OUTSIDE_PERIOD: "Courses outside the corrected period", SEMESTER_ASSUMED: "Semester assumed",
  OPEN_REQUEST: "Correction asked for", STILL_REGISTERED: "A cleared course still registered, result awaited", DUPLICATE_MOVE: "Recorded twice",
  CARRIED_FORWARD: "Carried forward",
};
/** a flag's pill: what asks for an officer's act is amber, what is only said is blue or grey */
export const FLAG_KIND: Record<Flag, Tone> = {
  GROUND_NOT_RECORDED: "warn", STEP_DOWN_ON_RECORD: "info", LEVELS_TO_CONFIRM: "warn", STEP_DOWN_NOT_RECORDED: "warn", LEVEL_DECISION_TO_LINK: "info",
  LEVEL_RESTORED: "bad", MOVED_SINCE: "warn", COURSES_TO_REVIEW: "warn", LINES_OUTSIDE_PERIOD: "grey", SEMESTER_ASSUMED: "grey", OPEN_REQUEST: "info",
  STILL_REGISTERED: "info", DUPLICATE_MOVE: "warn", CARRIED_FORWARD: "grey",
};
export const SOURCE_WORD: Record<SourceKind, string> = {
  IDT: "Inter-departmental transfer", SWAP: "Programme swap (academic transfer)", RESTORE: "Transfer restored from the old portal",
};
export const APPROVAL_WORD: Record<ApprovalStatus, string> = { EFFECTED: "Effected", COMPLETED: "Completed", RESTORED: "Restored" };
export const GROUND_WORD: Record<Ground, string> = { UNDERPERFORMANCE: "For academic underperformance", OTHER: "Not for academic underperformance" };
export const ACT_WORD: Record<Act, string> = {
  DISCOVERED: "Listed", CLASSIFIED: "Ground recorded", CLEARED: "Cleared", TOPPED_UP: "Courses added", STATE_CHANGED: "Status changed",
  COURSE_CLEARED: "Course cleared by an officer", COURSE_RESTORED: "Obligation restored", REVOKED: "Revoked", CARRIED_FORWARD: "Carried forward",
  REQUESTED: "Correction asked for", REQUEST_DECIDED: "Request decided", REQUEST_WITHDRAWN: "Request withdrawn",
  DRAFT_PURGED: "Taken off a draft registration", SUMMER_FLAGGED: "Summer selection flagged for the Academic Office",
};
export const VIA_WORD: Record<Via, string> = {
  TRANSFER_FORM: "On the transfer form", BULK: "Bulk", REVIEW: "On this desk", REQUEST: "On a request", SWEEP: "The re-check", MIGRATION: "The migration",
  TRIGGER: "When the transfer completed",
};
export const REQUEST_ACTION_WORD: Record<RequestAction, string> = {
  CLEAR_COURSE: "Clear a course", RESTORE_COURSE: "Restore a course's obligation", REVOKE: "Revoke the clearance", LOOK_AGAIN: "Look at the transfer again",
};
export const REQUEST_STATE_WORD: Record<RequestState, [string, Tone]> = {
  PENDING: ["Waiting for a decision", "warn"], APPLIED: ["Approved", "ok"], DECLINED: ["Declined", "bad"], WITHDRAWN: ["Withdrawn", "grey"],
};
export const TAB_WORD: Record<DeskTab, string> = {
  REVIEW: "Needs review", CLEARED: "Cleared", NOT_ELIGIBLE: "Not cleared by this rule", REVOKED: "Revoked", ALL: "All",
};
export const TABS: DeskTab[] = ["REVIEW", "CLEARED", "NOT_ELIGIBLE", "REVOKED", "ALL"];

/** the desk's note, at the top */
export const DESK_NOTE = "A student who transfers to another department or programme for academic underperformance, with the level stepped down, no longer "
  + "registers the carry-overs of the former department. Each completed transfer is listed here. The clearance applies once two facts are recorded: "
  + "the ground (with the Senate or committee reference) and the step-down. Results, grades and CGPA are never changed.";

/** a period's semester, in words: "First semester", "Second semester" (a Summer sitting: "Summer") */
export function semesterWords(n: number | null | undefined): string {
  return n === 2 ? "Second semester" : n === 3 ? "Summer" : n === 1 ? "First semester" : "—";
}

/** "2024/2025, First semester" */
export const periodWords = (session: string | null | undefined, semester: number | null | undefined) => (session ? `${session}, ${semesterWords(semester)}` : "—");

const said = <K extends string>(map: Record<K, string>, k: string | null | undefined): string | null => (k && k in map ? map[k as K] : k ?? null);

/** a clearance's status in words: the state, with what the state alone does not say (not in force, the ground, the exclusion, the reason) */
export function stateWords(c: { state: ClearanceState; in_force?: boolean; exclusion?: string | null; ground?: string | null; review_reason?: string | null }): string {
  if (c.state === "CLEARED" && c.in_force === false) return "Cleared (not in force: moved since)";
  if (c.state === "NOT_ELIGIBLE" && c.exclusion) return `Not cleared by this rule: ${said(EXCLUSION_WORD, c.exclusion)}`;
  if (c.state === "NOT_ELIGIBLE" && c.ground === "OTHER") return "Not for academic underperformance";
  if (c.state === "REVIEW" && c.review_reason) return `For review: ${said(REVIEW_REASON_WORD, c.review_reason)}`;
  return STATE_WORD[c.state] ?? c.state;
}

/** a line's verdict in words: the review's reason (naming the course of the same family), or that it no longer stands */
export function verdictWords(line: { verdict: string; review_reason?: string | null; undone?: boolean; standing?: boolean; equivalent_code?: string | null }): string {
  if (line.standing === false) return "Outside the effective period (corrected)";
  if (line.undone) return "Restored: owed again";
  if (line.verdict === "REVIEW") {
    if (!line.review_reason) return "For review";
    const w = said(VERDICT_WORD as Record<string, string>, `REVIEW_${line.review_reason}`) ?? "For review";
    return line.review_reason === "EQUIVALENT_IN_NEW_PROGRAMME" && line.equivalent_code ? `${w} (${shownCode(line.equivalent_code)})` : w;
  }
  return said(VERDICT_WORD as Record<string, string>, line.verdict) ?? line.verdict;
}

/** the problems of the ground on a transfer form, ticked; none when it is not ticked (nothing is recorded) */
export function groundProblems(f: { ticked: boolean; reference: string; note: string; newLevel?: number | null; currentLevel?: number | null;
  previousLevel?: number | null }): string[] {
  if (!f.ticked) return [];
  const out: string[] = [];
  if (f.reference.trim().length < 3) out.push("Give the Senate or committee reference.");
  if (f.note.trim().length < 10) out.push("Say why, in ten characters or more.");
  if (f.newLevel != null && f.currentLevel != null && f.newLevel >= f.currentLevel) out.push("The new level must be below the current level.");
  if (f.previousLevel != null && f.newLevel != null && f.previousLevel <= f.newLevel) out.push("The level before the transfer must be above the new level.");
  return out;
}

/** the effective period an officer states: a session needs its semester (the database's TCL_SEMESTER); null when it is whole or left out */
export function periodProblem(session: string, semester: string): string | null {
  return session && !semester ? "Say which semester of that session the transfer took effect in." : null;
}

/* ── the student (V4: registration.transfer_clearance_of_student) ── */

export interface StudentClearanceCourse {
  course_code: string; shown_code?: string | null; code_as_taken?: string | null; title: string; units: number | null;
  first_session: string; first_semester: number; last_session: string; last_semester: number;
  verdict: Verdict; basis: LineBasis | null; standing: boolean; undone: boolean;
}
export interface StudentClearanceRow {
  id: string; ref: string; source_ref: string; state: ClearanceState; in_force: boolean;
  former_programme: string; former_programme_name: string | null; former_dept_name: string | null;
  new_programme: string; new_programme_name: string | null; new_dept_name: string | null;
  previous_level: number | null; new_level: number | null; level_basis: LevelBasis | null;
  effective_session: string; effective_semester: number; ground: Ground | null; ground_reference: string | null; applied_at: string | null;
  courses: StudentClearanceCourse[];
}
/** GET /api/v1/me/transfer-clearance, history.transferClearance, and the staff record's transferClearance */
export interface StudentClearance { clearances: StudentClearanceRow[] }

/** the courses a clearance clears for the student now: standing, cleared and not restored */
export const clearedCourses = (c: Pick<StudentClearanceRow, "courses">) => c.courses.filter((k) => k.verdict === "CLEARED" && k.standing && !k.undone);

/** the student's clearances in force that clear at least one course (V4 with p_all false gives only those in force already) */
export function inForce(s: StudentClearance | null | undefined): StudentClearanceRow[] {
  return (s?.clearances ?? []).filter((c) => c.state === "CLEARED" && c.in_force && clearedCourses(c).length > 0);
}

/** the note on the student's Carry-overs page (§5.6, the words exactly) */
export function studentNote(c: StudentClearanceRow): { title: string; body: string } {
  return {
    title: "Former-department carry-overs cleared by your transfer",
    body: `Your transfer from ${c.former_programme_name ?? c.former_programme} to ${c.new_programme_name ?? c.new_programme}, approved for academic underperformance `
      + `under ${c.ground_reference ?? "—"} with your level set from ${c.previous_level ?? "—"} to ${c.new_level ?? "—"} Level, cleared ${clearedCourses(c).length} `
      + `carry-over course(s) of your former department from ${c.effective_session} (${semesterWords(c.effective_semester)}). You do not register them again. `
      + "Your results, grades and CGPA are unchanged, and every attempt stays on your transcript.",
  };
}

/** the courses the student's clearances in force clear now, each with the reference of the clearance that cleared it (the first, by
 *  reference, where two do): the courses registration.cleared_carryovers reads */
export function clearedNow(s: StudentClearance | null | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of [...inForce(s)].sort((a, b) => a.ref.localeCompare(b.ref))) {
    for (const k of clearedCourses(c)) if (!out.has(k.course_code)) out.set(k.course_code, c.ref);
  }
  return out;
}

/** whether a registration entry is a carry-over a transfer cleared and the student no longer owes (registration.carryover_cleared_now):
 *  the student may drop it while add and drop is open (registration.student_drop, V789). `owed` holds the courses the student owes
 *  today (the menu's carry-overs and the outstanding ones): a course owed again by a later failure is repeated, cleared or not. */
export function clearedCarryOver(e: { courseCode: string; entryType: string; addedAs?: string | null }, cleared: Map<string, string>, owed: Set<string>): boolean {
  return e.entryType === "CARRYOVER" && e.addedAs !== "CARRY_OVER_DECLARED" && cleared.has(e.courseCode) && !owed.has(e.courseCode);
}

/** the entry of a registration as the student's page reads it: its type, how it came on, its status, and the server's state (V791) */
export type RegEntry = CarryStated & { courseCode: string; entryType: string; addedAs?: string | null; status?: string | null };

/** whether the student's drop takes a carry-over that is not owed (the add/drop panel's Drop): by the server's state where it sends one
 *  (lib/carry-state mayDropStale: cleared by a pass before the registration, or by a transfer whose cut is after it was made), else V789's
 *  reading (a course a transfer cleared and not owed again) */
export function staleCarryDrops(e: RegEntry, cleared: Map<string, string>, owed: Set<string>): boolean {
  return carryStateOf(e) ? mayDropStale(e) : clearedCarryOver(e, cleared, owed);
}

/** V791 round 2 (Q2): the carry-overs a transfer cleared that a registration still holds, by how they stand — by the server's state where
 *  it sends one (registration.registration_carry_states), else V789's reading (clearedCarryOver):
 *  - `off`: not owed, and the student's drop takes them while add and drop is open — the server's CLEARED_BY_TRANSFER (the transfer's cut
 *    is after the registration was made, and the registration is not yet the semester's sitting) — exactly the carry-overs
 *    staleCarryDrops reads as droppable among those a transfer cleared;
 *  - `kept`: owed when the registration was made and cleared later by the transfer — the server's CLEARED_LATER_BY_TRANSFER, once the
 *    registration is locked or approved with add and drop closed: the semester's record, which no drop door takes (support_drop_checks
 *    and student_drop refuse it); never told to drop it.
 *  Only entries standing on the registration, not declared by the student. */
export function clearedOnRegistration(entries: RegEntry[] | null | undefined, cleared: Map<string, string>, owed: Set<string>): { off: string[]; kept: string[] } {
  const live = (entries ?? []).filter((e) => e.status !== "DROPPED" && e.status !== "WITHDRAWN" && e.entryType === "CARRYOVER" && e.addedAs !== "CARRY_OVER_DECLARED");
  const off: string[] = [];
  const kept: string[] = [];
  for (const e of live) {
    const s = carryStateOf(e);
    if (s ? s === "CLEARED_BY_TRANSFER" : clearedCarryOver(e, cleared, owed)) off.push(e.courseCode);
    else if (s === "CLEARED_LATER_BY_TRANSFER") kept.push(e.courseCode);
  }
  return { off, kept };
}

/** the line the registration note adds for cleared carry-overs a registration still holds (placed before the clearance, or by ICT
 *  Support on a ticket): not owed, and how each comes off — the student's drop while add and drop is open ("now"), when it opens
 *  ("later"). A locked registration ("locked") is the semester's record: no drop door changes it (the student's and the office's drops
 *  refuse REGISTRATION_STATE, V791 round 1, P12), and only the Director of ICT's Course Registration Correction (V772) can take a course
 *  off it, with a reason — so the course stays on it as history and no door is promised to the student. V791 round 2 (Q2): `kept`, the
 *  carry-overs owed when the registration was made and cleared later by the transfer (CLEARED_LATER_BY_TRANSFER), stay on it as the
 *  semester's record whatever `how` is — never "Drop it". */
export function clearedOnRegistrationWords(codes: string[], how: "now" | "later" | "locked", kept: string[] = []): string | null {
  const parts: string[] = [];
  if (codes.length) {
    const shown = codes.map((c) => shownCode(c)).join(", ");
    const one = codes.length === 1;
    const it = one ? "it" : "them";
    parts.push(`${shown} ${one ? "is" : "are"} on this registration from before: not owed. `
      + (how === "now" ? `Drop ${it} on this page while add and drop is open.` : how === "later" ? `Drop ${it} when add and drop opens, or ask ICT Support to take ${it} off.`
        : `The registration is locked: ${one ? "it stays" : "they stay"} on it as the semester's record, and you are not asked to take ${it} again.`));
  }
  if (kept.length) {
    const one = kept.length === 1;
    parts.push(`${kept.map((c) => shownCode(c)).join(", ")} ${one ? "was" : "were"} owed when this registration was made and cleared later by your transfer: `
      + `${one ? "it stays" : "they stay"} on it as the semester's record, and you are not asked to take ${one ? "it" : "them"} again.`);
  }
  return parts.length ? parts.join(" ") : null;
}

/** the note on the student's Course Registration (§5.6): every clearance in force at once; null when none is */
export function registrationNote(s: StudentClearance | null | undefined): { title: string; body: string } | null {
  const live = inForce(s);
  if (!live.length) return null;
  const n = live.reduce((t, c) => t + clearedCourses(c).length, 0);
  return {
    title: "Former-department carry-overs cleared",
    body: `${n} carry-over course(s) of your former department were cleared by your transfer (${live.map((c) => c.ref).join(", ")}): they are not added to your `
      + "registration and you are not asked to register them. Carry-overs of your new programme stay with you.",
  };
}

/* ── the desk (A1, V1) ── */

export interface DeskRow {
  id: string; ref: string; student_id: string; student_name: string; matric_no: string | null;
  source_kind: SourceKind; source_ref: string; approval_status: ApprovalStatus; approved_at: string; approved_on: string | null; approved_by_name: string | null;
  from_programme: string; from_programme_name: string | null; from_dept: string | null; from_dept_name: string | null; from_faculty: string | null;
  to_programme: string; to_programme_name: string | null; to_dept: string | null; to_dept_name: string | null; to_faculty: string | null;
  from_level: number | null; to_level: number | null; recorded_late: boolean; previous_level: number | null; new_level: number | null;
  level_basis: LevelBasis | null; level_explicit: boolean; effective_session: string; effective_semester: number; semester_basis: SemesterBasis;
  ground: Ground | null; ground_reference: string | null; state: ClearanceState; exclusion: Exclusion | null; review_reason: ReviewReason | null;
  in_force: boolean; identified: number; cleared: number; kept: number; review: number; restored: number; flags: Flag[] | null; updated_at: string;
}
export interface DeskMay { classify: boolean; correct: boolean; request: boolean; recheck: boolean }
export interface DeskView {
  rows: DeskRow[]; total: number; counts: Partial<Record<DeskTab, number>>; page: number; size: number;
  scope: { fac: string | null; dept: string | null; prog: string | null }; may: DeskMay;
}

/** the offices (TransferClearanceController's sets; the server checks them again) */
export const DECIDERS = ["academic", "registrar", "dregistrar", "super"];
export const CLASSIFIERS = DECIDERS;
export const REQUESTERS = ["ict", "super"];
export const RECHECKERS = [...DECIDERS, "ict"];
export const READERS = [...DECIDERS, "ict", "hod", "dean"];

/** what an office may do here, where the server has not said (the server's own "may" wins) */
export function mayOf(office: string | null | undefined): DeskMay {
  const o = office ?? "";
  return { classify: DECIDERS.includes(o), correct: DECIDERS.includes(o), request: REQUESTERS.includes(o), recheck: RECHECKERS.includes(o) };
}

/** the levels of a row: the recorded drop with its basis, else the transfer record's own levels, said as not yet recorded */
export function levelsWords(r: Pick<DeskRow, "previous_level" | "new_level" | "from_level" | "to_level" | "level_basis" | "recorded_late">): { levels: string; basis: string } {
  if (r.level_basis && r.previous_level != null && r.new_level != null) return { levels: `${r.previous_level} → ${r.new_level}`, basis: LEVEL_BASIS_WORD[r.level_basis] };
  const levels = `${r.from_level ?? "—"} → ${r.to_level ?? "—"}`;
  return { levels, basis: r.recorded_late ? "On the record when it was recorded: not a step-down by itself" : "On the transfer record: not recorded as the step-down" };
}

/** the cleared figure of a row: "3", or "3 (1 restored)" */
export const clearedWords = (r: Pick<DeskRow, "cleared" | "restored">) => `${r.cleared ?? 0}${(r.restored ?? 0) > 0 ? ` (${r.restored} restored)` : ""}`;

/** the desk's address for a tab, filters and page (the page from 1; the API's from 0) */
export function deskHref(f: Partial<Record<"tab" | "q" | "fac" | "dept" | "prog" | "session", string>>, page = 1): string {
  const q = new URLSearchParams();
  for (const k of ["tab", "q", "fac", "dept", "prog", "session"] as const) { const v = f[k]; if (v && !(k === "tab" && v === "REVIEW")) q.set(k, v); }
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return `/transfer-clearance${s ? `?${s}` : ""}`;
}

/** the desk's tab from the address: REVIEW unless another is named */
export const deskTab = (v: unknown): DeskTab => (typeof v === "string" && (TABS as string[]).includes(v) ? (v as DeskTab) : "REVIEW");

/** the sessions an officer may name as a transfer's effective session: on the calendar, not cancelled, not after the current one */
export function periodSessions(rows: { name: string; state: string }[], current: string): string[] {
  return rows.filter((r) => r.state !== "CANCELLED" && r.name <= current).map((r) => r.name).sort().reverse();
}

/* ── the detail (A2, V3) ── */

export interface ClearanceLine {
  clearance_id: string; course_code: string; shown_code?: string | null; code_as_taken: string | null; title: string; units: number | null;
  first_session: string; first_semester: number; last_session: string; last_semester: number; attempts: number;
  found_verdict: Verdict; review_reason: LineReview | null; equivalent_code: string | null; verdict: Verdict; basis: LineBasis | null;
  found_by: "APPLY" | "SWEEP" | "OFFICER"; found_at: string; cleared_at: string | null; cleared_session: string | null; cleared_by: string | null;
  cleared_office: string | null; undone_at: string | null; undone_by: string | null; undone_office: string | null; undone_reason: string | null;
  standing: boolean; required_now: boolean; cleared_by_name: string | null; undone_by_name: string | null;
}
export interface FoundLine {
  course_code: string; code_as_taken: string | null; title: string; units: number | null; first_session: string; first_semester: number;
  last_session: string; last_semester: number; attempts: number; verdict: Verdict; basis: LineBasis | null; review_reason: LineReview | null;
  equivalent_code: string | null; alreadyLine?: boolean;
}
export interface LevelDecision {
  decision_id: string; decided_at: string; session: string | null; semester: number | null; previous_level: number; new_level: number; reason: string;
  officer_name: string | null; office: string | null; before_transfer: boolean; linkable: boolean; why_not: string | null;
}
export interface OwedNow { course_code: string; title: string; units: number; failed_in: string; attempts?: number | null; may_clear: boolean }
export interface ClearanceEvent {
  id: string; at: string; act: Act; from_state: string | null; to_state: string | null; course_code: string | null; reason: string | null; reference: string | null;
  via: Via; actor: string | null; actor_name: string | null; office: string | null; request_id: string | null;
}
export interface ClearanceRequest {
  id: string; ref: string; clearance_id: string; clearance_ref?: string | null; student_name?: string | null; matric_no?: string | null;
  /** the officer who asked (A12's rows and V3's both carry it): only that officer withdraws it, and never decides it */
  action: RequestAction; course_code: string | null; reason: string; state: RequestState; requested_by: string | null; requested_by_name: string | null;
  requested_office: string | null; requested_at: string; decided_by_name: string | null; decided_office?: string | null; decided_at: string | null; decision_note: string | null;
}
export interface ClearanceFacts {
  id: string; ref: string; student_id: string; student_name: string; matric_no: string | null; student_status: string;
  source_kind: SourceKind; source_id: string; source_ref: string; approval_status: ApprovalStatus; approved_at: string; approved_on: string | null;
  approved_by: string | null; approved_by_name: string | null; approved_office: string | null; transfer_reason: string | null; recorded_late: boolean;
  from_programme: string; from_programme_name: string | null; from_dept: string | null; from_dept_name: string | null; from_faculty: string | null; from_faculty_name?: string | null;
  from_level: number | null; transfer_to_programme: string; to_programme: string; to_programme_name: string | null; to_dept: string | null; to_dept_name: string | null;
  to_faculty: string | null; to_faculty_name?: string | null; to_level: number | null;
  /** the programme the student is on now (V3: programme_code and programme_name; student_programme and student_programme_name are the
   *  same, sent before): a carry-forward names it, and is not offered while it is the former programme */
  programme_code?: string | null; programme_name?: string | null; student_programme?: string | null; student_programme_name?: string | null;
  effective_session: string; effective_semester: number; semester_basis: SemesterBasis; exclusion: Exclusion | null;
  ground: Ground | null; ground_reference: string | null; ground_note: string | null; ground_via: string | null; classified_by_name: string | null;
  classified_office: string | null; classified_at: string | null; level_basis: LevelBasis | null; level_explicit: boolean; level_decision_id: string | null;
  previous_level: number | null; new_level: number | null; state: ClearanceState; review_reason: ReviewReason | null; in_force: boolean;
  applied_at: string | null; applied_via: string | null; revoked_at: string | null; revoked_office: string | null; revoked_reason: string | null;
  carried_at: string | null; carried_office: string | null; carried_reason: string | null; updated_at: string;
}
export interface ClearanceDetailView {
  clearance: ClearanceFacts;
  transfer: (Record<string, unknown> & { transfer_session?: string | null }) | null;
  lines: ClearanceLine[]; level_decisions: LevelDecision[]; found_since: FoundLine[]; owed_now: OwedNow[];
  impacts: {
    draft_entries: number | unknown[]; registered_entries: { course_code: string; session: string; semester: number; status: string }[];
    summer_selections: { course_code: string; session: string; state: string; charge_state: string | null; evidence: string | null; needs_review: boolean }[];
  };
  events: ClearanceEvent[]; requests: ClearanceRequest[]; may?: Partial<DeskMay>;
}

/** the number of draft entries still holding a cleared course, whether the API gives a count or the entries */
export const draftCount = (d: number | unknown[] | null | undefined) => (Array.isArray(d) ? d.length : Number(d ?? 0));

/** the courses owed now that the rule did not find (every failure after the effective period) and an officer may clear */
export function owedWithoutLine(v: Pick<ClearanceDetailView, "owed_now" | "lines">): OwedNow[] {
  const lined = new Set(v.lines.map((l) => l.course_code));
  return v.owed_now.filter((o) => o.may_clear && !lined.has(o.course_code));
}

/** the carry-forward of a clearance not in force (C22): the programme the student is on now, named, and whether it is offered — only
 *  for a clearance cleared, not in force, of a student not back on the former programme (the database refuses that: TCL_CARRY_FORWARD) */
export function carryForwardOf(c: Pick<ClearanceFacts, "state" | "in_force" | "from_programme" | "programme_code" | "programme_name" | "student_programme"
  | "student_programme_name">): { offered: boolean; programme: string } {
  const code = c.programme_code ?? c.student_programme ?? null;
  const name = c.programme_name ?? c.student_programme_name ?? null;
  return {
    offered: c.state === "CLEARED" && !c.in_force && !(code && code === c.from_programme),
    programme: name ?? code ?? "the student's current programme",
  };
}

/** the step-down sources the classify form offers, and why one is not */
export function stepDownChoices(c: Pick<ClearanceFacts, "source_kind" | "recorded_late" | "from_level" | "to_level">): { record: boolean; decision: true; document: boolean } {
  return {
    record: !c.recorded_late && c.source_kind !== "RESTORE" && c.from_level != null && c.to_level != null && c.to_level < c.from_level,
    decision: true,
    document: c.source_kind === "RESTORE" || (c.source_kind === "SWAP" && c.recorded_late),
  };
}

/** the classify form of a transfer's page (A3's and A4's body): the ground, its reference and note, where the step-down comes from, and
 *  the effective period when the officer states it ("Leave as it is" sends none) */
export interface ClassifyForm {
  ground: Ground | ""; reference: string; note: string; source: "" | "record" | "decision" | "document"; decisionId: string; previous: string; next: string;
  period: boolean; session: string; semester: string;
}
export interface ClassifyBody {
  ground: Ground | null; reference: string | null; note: string; levelBasis: "LEVEL_DECISION" | "APPROVAL_DOCUMENT" | null; levelDecisionId: string | null;
  previousLevel: number | null; newLevel: number | null; effectiveSemester: number | null; effectiveSession: string | null;
}
/** the form as it starts: the facts already recorded, the step-down from the record where it shows one */
export function classifyStart(c: Pick<ClearanceFacts, "ground" | "ground_reference" | "ground_note" | "level_basis" | "level_explicit" | "level_decision_id" | "previous_level"
  | "new_level" | "to_level" | "effective_session" | "effective_semester" | "source_kind" | "recorded_late" | "from_level">): ClassifyForm {
  const record = stepDownChoices(c).record;
  return {
    ground: c.ground ?? "", reference: c.ground_reference ?? "", note: c.ground_note ?? "",
    source: c.level_explicit ? (c.level_basis === "LEVEL_DECISION" ? "decision" : "document") : record ? "record" : "",
    decisionId: c.level_decision_id ?? "",
    previous: c.level_basis === "APPROVAL_DOCUMENT" && c.previous_level != null ? String(c.previous_level) : "",
    next: c.level_basis === "APPROVAL_DOCUMENT" && c.new_level != null ? String(c.new_level) : c.to_level != null ? String(c.to_level) : "",
    period: false, session: c.effective_session, semester: String(c.effective_semester),
  };
}
/** the body A3 previews and A4 records: a step-down is stated only with the ground of academic underperformance (for any other ground
 *  nothing is cleared, so no level is sent), and the period only when the officer states it */
export function classifyBody(f: ClassifyForm): ClassifyBody {
  const num = (s: string) => (s && Number.isFinite(Number(s)) ? Number(s) : null);
  const source = f.ground === "UNDERPERFORMANCE" ? f.source : "";
  return {
    ground: f.ground || null, reference: f.reference.trim() || null, note: f.note.trim(),
    levelBasis: source === "decision" ? "LEVEL_DECISION" : source === "document" ? "APPROVAL_DOCUMENT" : null,
    levelDecisionId: source === "decision" ? f.decisionId || null : null,
    previousLevel: source === "document" ? num(f.previous) : null, newLevel: source === "document" ? num(f.next) : null,
    effectiveSemester: f.period ? num(f.semester) : null, effectiveSession: f.period && f.semester ? f.session || null : null,
  };
}
/** what stops the form before it is previewed: the ground, its reference, the note, the step-down source's own fields, the period */
export function classifyProblems(f: ClassifyForm): string[] {
  const out: string[] = [];
  if (!f.ground) out.push("Say whether the transfer was for academic underperformance.");
  if (f.ground === "UNDERPERFORMANCE" && f.reference.trim().length < 3) out.push("Give the Senate or committee reference.");
  if (f.note.trim().length < 10) out.push("Say why, in ten characters or more.");
  if (f.ground === "UNDERPERFORMANCE" && f.source === "decision" && !f.decisionId) out.push("Choose the level decision.");
  if (f.ground === "UNDERPERFORMANCE" && f.source === "document") {
    if (!f.previous || !f.next) out.push("State both levels in the approval document.");
    else if (Number(f.previous) <= Number(f.next)) out.push("The level before the transfer must be above the new level.");
  }
  if (f.period && !f.semester) out.push("Say which semester of that session the transfer took effect in.");
  return out;
}
/** a database refusal as a preview returns it ("CODE: words"): its code and words apart */
export function refusalParts(r: string | null | undefined): { code: string; words: string } | null {
  if (!r) return null;
  const m = /^([A-Z][A-Z0-9_]+):\s*([\s\S]*)$/.exec(r.trim());
  return m ? { code: m[1], words: m[2] } : { code: "", words: r.trim() };
}

/** a level decision as the select lists it: "12 Nov 2026 · 300 → 200 · <reason> · <officer>" */
export function decisionWords(d: LevelDecision, day: (iso: string) => string): string {
  return [day(d.decided_at), `${d.previous_level} → ${d.new_level}`, d.reason, d.officer_name ?? d.office ?? "—"].join(" · ");
}

/** a line's standing in words, beside its verdict: restored with the officer's reason, outside a corrected period, or required by the
 *  programme a carried-forward clearance now holds for; null when the verdict says it all */
export function lineStateWords(line: Pick<ClearanceLine, "standing" | "undone_at" | "undone_reason" | "required_now">, carried: boolean): string | null {
  if (line.undone_at) return `Restored — owed again${line.undone_reason ? `: ${line.undone_reason}` : ""}`;
  if (!line.standing) return "Outside the effective period (corrected)";
  if (carried && line.required_now) return "Required by the current programme";
  return null;
}

/** what an officer may do on one line of a clearance: an academic office clears a line for review or one the new programme keeps (or
 *  one restored before) and restores a cleared one; the Director of ICT asks for either. Only on a clearance cleared and in force, never
 *  for a graduated student (D20), never on a General Studies course (TCL_GENERAL) or a line outside the effective period. */
export function lineActs(line: Pick<ClearanceLine, "verdict" | "standing" | "undone_at">, c: { live: boolean; graduated: boolean; may: Pick<DeskMay, "correct" | "request"> }):
  { clear: boolean; restore: boolean; ask: RequestAction | null } {
  const open = c.live && !c.graduated && line.standing && line.verdict !== "KEPT_GENERAL";
  const cleared = line.verdict === "CLEARED" && !line.undone_at;
  return {
    clear: open && c.may.correct && !cleared,
    restore: open && c.may.correct && cleared,
    ask: open && c.may.request ? (cleared ? "RESTORE_COURSE" : "CLEAR_COURSE") : null,
  };
}

/** the levels an approval document may state (the server checks them against the programmes' own levels) */
export const DOCUMENT_LEVELS = [100, 200, 300, 400, 500, 600];

/** the confirmation of an officer's correction of one course: what the student will be asked afterwards */
export function correctionWords(action: "CLEAR" | "RESTORE", code: string, line?: Pick<ClearanceLine, "found_verdict"> | null): string {
  const c = shownCode(code);
  if (action === "RESTORE") return `${c} will be owed by the student again, placed on their next registration.`;
  return `The student will no longer be asked to register ${c}${line?.found_verdict === "KEPT_NEW_PROGRAMME" ? "; a failure after the transfer stays owed: the new programme takes this course" : ""}.`;
}

/** the confirmation of a decision on a request: what approving (or declining) does */
export function requestEffectWords(r: Pick<ClearanceRequest, "action" | "course_code">, approve: boolean): string {
  if (!approve) return "Decline: nothing changes; your note is kept with the request.";
  const c = shownCode(r.course_code ?? "");
  switch (r.action) {
    case "CLEAR_COURSE": return `Approve: ${c} will no longer be asked of the student.`;
    case "RESTORE_COURSE": return `Approve: ${c} will be owed by the student again.`;
    case "REVOKE": return "Approve: the clearance is revoked and every course it cleared is owed again.";
    default: return "Approve: the request is accepted; record the ground again on the transfer's page.";
  }
}

/* ── the answers of the acts ── */

/** C8/C9's answer (the classify, a course's clearance by the transfer, a carry-forward) */
export interface ClearanceAnswer {
  id?: string; ref?: string; state?: ClearanceState; exclusion?: Exclusion | null; reviewReason?: ReviewReason | null; levelBasis?: LevelBasis | null;
  effectiveSession?: string; effectiveSemester?: number; inForce?: boolean; cleared?: number; kept?: number; review?: number; restored?: number;
  newLines?: number; draftEntriesRemoved?: number; summerFlagged?: number; told?: boolean; alreadyDone?: boolean;
  refused?: { code: string; words: string };
  toProgramme?: string; requiredNow?: string[];
}

/** C12's answer: the state the form would reach, written nowhere */
export interface PreviewAnswer {
  refusal: string | null; stateWouldBe: ClearanceState | null;
  level: { basis: LevelBasis | null; previous: number | null; new: number | null; decisionId: string | null; explicit: boolean } | null;
  effective: { session: string; semester: number; basis: SemesterBasis } | null;
  recordLevels: { from: number | null; to: number | null; recordedLate: boolean } | null;
  lines: FoundLine[];
}

/** C10's answer (the bulk record of the ground) */
export interface BulkAnswer { done: { id: string; ref: string; state: ClearanceState; cleared: number }[]; refused: { id: string; ref: string; code: string; words: string }[] }

/** what an act's answer cleared, in words: the count only for a clearance that is cleared — a clearance in any other state clears
 *  nothing, whatever lines it holds from before (they are inert until it is cleared again) */
export const clearedPart = (state: ClearanceState | null | undefined, n: number | null | undefined) => (state === "CLEARED" ? `${n ?? 0} cleared` : "nothing cleared");

/** one transfer of the bulk record of the ground, in a line: its state now and what it clears */
export const bulkDoneWords = (d: BulkAnswer["done"][number]) => `${STATE_WORD[d.state] ?? d.state}; ${clearedPart(d.state, d.cleared)}`;

/** the bulk record of the ground on the desk (§5.2): the ticks hold on the page shown (a change of page, tab or filter clears them), so
 *  one press records at most the rows of one page — the API's own limit, 200 a call, is never the screen's */
export const bulkTickWords = (pageSize: number) =>
  `Ticks hold on this page only (a page shows ${pageSize} transfers; a change of page, tab or filter clears them): a longer list, such as a Senate minute's, is recorded a page at a time.`;
/** what the bulk record never does (D18): it states no level and no period, and keeps a step-down already stated on a transfer's page */
export const BULK_NOTE = "Nothing is cleared without a recorded step-down: a transfer whose record shows none stays “No step-down on record” for its own page, where a "
  + "level decision or the approval’s levels are stated. A step-down already stated on a transfer’s page is kept. The effective period is never set here.";

/** C19's answer (the re-check) */
export interface SweepAnswer {
  dryRun: boolean; discovered: number; checked: number; levelRestored: number; studentsChanged: number;
  linesAdded: { cleared: number; kept: number; review: number }; draftEntriesRemoved: number; summerFlagged: number; busy: number;
  failed: { ref: string; code: string; words: string }[];
}

/** the re-check in a line: what it found (a dry run) or did */
export function sweepWords(s: SweepAnswer): string {
  const added = (s.linesAdded?.cleared ?? 0) + (s.linesAdded?.kept ?? 0) + (s.linesAdded?.review ?? 0);
  const parts = [
    `${s.discovered} transfer${s.discovered === 1 ? "" : "s"} ${s.dryRun ? "to list" : "listed"}`,
    `${added} course${added === 1 ? "" : "s"} ${s.dryRun ? "to add" : "added"} (${s.linesAdded?.cleared ?? 0} cleared, ${s.linesAdded?.kept ?? 0} still owed, ${s.linesAdded?.review ?? 0} for review)`,
  ];
  if (s.levelRestored) parts.push(`${s.levelRestored} step-down${s.levelRestored === 1 ? "" : "s"} reversed`);
  if (!s.dryRun) {
    if (s.draftEntriesRemoved) parts.push(`${s.draftEntriesRemoved} draft entr${s.draftEntriesRemoved === 1 ? "y" : "ies"} taken off`);
    if (s.summerFlagged) parts.push(`${s.summerFlagged} Summer selection${s.summerFlagged === 1 ? "" : "s"} flagged`);
  }
  if (s.busy) parts.push(`${s.busy} busy (left for the next run)`);
  if (s.failed?.length) parts.push(`${s.failed.length} not done`);
  return parts.join(" · ");
}

/** what C21 or C11 answered for one transfer, in the line the transfer forms show after the act (§5.4); null when nothing was asked */
export function clearanceOutcomeWords(c: ClearanceAnswer | null | undefined): { kind: "ok" | "info" | "bad"; words: string } | null {
  if (!c) return null;
  if (c.refused) {
    return { kind: "bad", words: `The transfer is made. The ground was not recorded: ${c.refused.words}. Record it on Transfer carry-over clearance.` };
  }
  const state = c.state ? STATE_WORD[c.state] ?? c.state : "—";
  return { kind: c.state === "CLEARED" ? "ok" : "info", words: `Former-department carry-overs: ${state}; ${clearedPart(c.state, c.cleared)}${c.ref ? ` (${c.ref})` : ""}` };
}

/** C11's answer (the bulk upload): one row a row of the file, or skipped for an office that does not record the ground */
export interface BatchClearance {
  classified?: number; skipped?: string;
  rows?: { row: number; studentId: string | null; clearanceId: string | null; ref: string | null; state: ClearanceState | null; cleared: number | null; code: string | null; words: string | null }[];
}

/** a bulk upload row's clearance in a few words: the state and what it cleared, or the refusal */
export function batchRowWords(r: NonNullable<BatchClearance["rows"]>[number]): { kind: "ok" | "info" | "bad"; words: string } {
  if (r.code) return { kind: "bad", words: `${r.words ?? r.code}${r.ref ? ` (${r.ref})` : ""}` };
  return { kind: r.state === "CLEARED" ? "ok" : "info", words: `${r.state ? STATE_WORD[r.state] ?? r.state : "—"}; ${clearedPart(r.state, r.cleared)}${r.ref ? ` (${r.ref})` : ""}` };
}

/* ── the ground on the transfer forms (§5.4) ── */

export type GroundMode = "IDT" | "RESTORE" | "SWAP";
export interface GroundValue { ticked: boolean; reference: string; note: string; newLevel: string; previousLevel: string; session: string; semester: string }
export const NO_GROUND: GroundValue = { ticked: false, reference: "", note: "", newLevel: "", previousLevel: "", session: "", semester: "" };

/** the body's `ground` (TransferGround): null when the box is not ticked, so nothing is recorded */
export interface TransferGround {
  ground: "UNDERPERFORMANCE"; reference: string; note: string; newLevel: number | null; previousLevel: number | null;
  effectiveSemester: number | null; effectiveSession: string | null;
}
export function groundBody(v: GroundValue, opts: { newLevel?: number | null } = {}): TransferGround | null {
  if (!v.ticked) return null;
  const num = (s: string) => (s && Number.isFinite(Number(s)) ? Number(s) : null);
  const previous = num(v.previousLevel);
  return {
    ground: "UNDERPERFORMANCE", reference: v.reference.trim(), note: v.note.trim(),
    // the approval document's levels go together: a previous level with no new one takes the level the transfer places the student at
    newLevel: num(v.newLevel) ?? (previous != null ? opts.newLevel ?? null : null), previousLevel: previous,
    effectiveSemester: num(v.semester), effectiveSession: v.semester && v.session ? v.session : null,
  };
}

/** the ground's body for a form's mode: an IDT states the level it steps down to; a restore, or a swap recorded late, the level the
 *  approval states the student held before the transfer, with the level the transfer places the student at as the new one; a swap in
 *  its own time states no level (its record shows the step-down). Null when the box is not ticked. */
export function groundBodyFor(v: GroundValue, ctx: { mode: GroundMode; late?: boolean; placedLevel?: number | null }): TransferGround | null {
  const documented = ctx.mode === "RESTORE" || (ctx.mode === "SWAP" && !!ctx.late);
  const value = ctx.mode === "IDT" ? { ...v, previousLevel: "" } : { ...v, newLevel: "", previousLevel: documented ? v.previousLevel : "" };
  return groundBody(value, { newLevel: ctx.placedLevel ?? null });
}

/** what stops a transfer form whose ground is ticked: the reference and the note; an IDT's step-down below the student's level (the
 *  committee's level when it recommended one); the approval's level before the transfer above the level the transfer places the student
 *  at; a period's session with its semester. None when the box is not ticked. */
export function groundValueProblems(v: GroundValue, ctx: { mode: GroundMode; late?: boolean; currentLevel?: number | null; placedLevel?: number | null;
  recommendedLevel?: number | null }): string[] {
  if (!v.ticked) return [];
  const num = (s: string) => (s && Number.isFinite(Number(s)) ? Number(s) : null);
  const idt = ctx.mode === "IDT";
  const documented = ctx.mode === "RESTORE" || (ctx.mode === "SWAP" && !!ctx.late);
  const step = num(v.newLevel);
  const out = groundProblems({ ticked: true, reference: v.reference, note: v.note,
    newLevel: idt ? step : ctx.placedLevel ?? null, currentLevel: idt ? ctx.currentLevel ?? null : null, previousLevel: documented ? num(v.previousLevel) : null });
  if (idt && ctx.recommendedLevel != null && step != null && step !== ctx.recommendedLevel) {
    out.push(`The committee recommended ${ctx.recommendedLevel} Level: the step-down is that level.`);
  }
  const p = periodProblem(v.session, v.semester);
  if (p) out.push(p);
  return out;
}

/** the levels an IDT's final approval may step the student down to: the new programme's levels below the student's level and the level
 *  the application was made from */
export function stepDownLevels(toLevels: number[] | null | undefined, currentLevel: number | null | undefined, fromLevel?: number | null): number[] {
  return (toLevels ?? []).filter((l) => (currentLevel == null || l < currentLevel) && (fromLevel == null || l < fromLevel)).sort((a, b) => a - b);
}

/** the level line of a swap of many students to one level: for how many it is a step-down (nothing is cleared for the others) */
export function bulkLevelWords(levels: (number | null | undefined)[], to: number | null | undefined): string {
  if (to == null) return "Level: choose the new level";
  const down = levels.filter((l) => l != null && to < l).length;
  if (levels.length && down === levels.length) return `Level ${to}: a step-down for every student`;
  if (!down) return "No student's level is stepped down: nothing is cleared unless the level is stepped down";
  return `Level ${to}: a step-down for ${down} of ${levels.length}; nothing is cleared for the others`;
}

/** whether a swap is recorded late: its effective session (blank: the current one) is before the current session, as the database
 *  reads it (transfer_clearance_source: before the calendar's and the University's current session, which a session transition keeps
 *  as one) — the single swap and the bulk swap alike. A late swap's levels on the record are not a step-down by themselves, so the
 *  approval's level before the transfer is stated */
export const lateSwap = (session: string | null | undefined, current: string | null | undefined) => !!session && !!current && session.trim() < current;

/** a swap's level, as the form says it: a step-down, the same level, or a rise */
export function swapLevelWords(from: number | null | undefined, to: number | null | undefined): string {
  if (from == null || to == null) return "Level: choose the new level";
  if (to < from) return `Level: ${from} → ${to} (a step-down)`;
  if (to === from) return "Level unchanged: nothing is cleared unless the level is stepped down";
  return `Level: ${from} → ${to} (not a step-down): nothing is cleared unless the level is stepped down`;
}
