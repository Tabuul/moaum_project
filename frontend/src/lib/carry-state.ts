/** V791: a passed course is never an outstanding carry-over — the words of the backend's states, never a decision of the screen.
 *
 *  Two states come from the server, each read live:
 *  - a carry-over ENTRY on a registration (registration.registration_carry_states, sent on every registration and history entry as
 *    carryState, clearedSession, clearedSemester, clearanceRef, carryNote): owed now, passed at this sitting, owed when registered and
 *    passed at a later sitting (an approved registration's history), cleared by a pass before the registration or by a transfer, declared,
 *    a spillover course, a Summer course, or no longer owed;
 *  - an OUTSTANDING carry-over (registration.carryover_states, sent on the dashboard's, the registration's and the results' outstanding
 *    courses as state, sittingSession, sittingSemester): failed, retaken with the result pending, retaken with no result on the portal,
 *    or retaken and exempted. Every one of these is still owed; only the words differ.
 *
 *  An older API sends none of these fields: each reader then shows what it showed before (a CARRYOVER entry reads "Carry-over"), and
 *  nothing here guesses a state the server did not send. */

import { categoryWords } from "./course-order.ts";

/** the state of a carry-over entry on a registration (registration.registration_carry_states) */
export type CarryState = "OWED" | "PASSED_HERE" | "PASSED_LATER" | "CLEARED_BY_PASS" | "CLEARED_BY_TRANSFER" | "CLEARED_LATER_BY_TRANSFER" | "DECLARED"
  | "SPILLOVER" | "SUMMER" | "NOT_OWED";

export const CARRY_STATES: CarryState[] = ["OWED", "PASSED_HERE", "PASSED_LATER", "CLEARED_BY_PASS", "CLEARED_BY_TRANSFER", "CLEARED_LATER_BY_TRANSFER",
  "DECLARED", "SPILLOVER", "SUMMER", "NOT_OWED"];

/** an entry as the registration and the history send it; the V791 fields missing on an older API (the snake_case names are a staff
 *  list's, where one sends them so) */
export interface CarryStated {
  entryType?: string | null; status?: string | null; addedAs?: string | null; added_as?: string | null;
  carryState?: string | null; clearedSession?: string | null; clearedSemester?: number | null; clearanceRef?: string | null; carryNote?: string | null;
  carry_state?: string | null; cleared_session?: string | null; cleared_semester?: number | null; clearance_ref?: string | null; carry_note?: string | null;
}

export type PillKind = "bad" | "ok" | "grey" | "info" | "warn";

/** who reads the words: the student ("your transfer") or an office ("the student's transfer") */
export type Reader = "student" | "staff";

/** the state the server sent for the entry, or null — none sent (an older API), or one this screen does not know */
export function carryStateOf(e: CarryStated | null | undefined): CarryState | null {
  const s = e?.carryState ?? e?.carry_state ?? null;
  return s && (CARRY_STATES as string[]).includes(s) ? (s as CarryState) : null;
}

const semesterWord = (n: number | null | undefined) => (Number(n) === 1 ? "First" : Number(n) === 2 ? "Second" : "Third");

/** "2024/2025 Second Semester"; null when the session is not known */
export function periodWords(session: string | null | undefined, semester: number | null | undefined): string | null {
  if (!session) return null;
  return semester == null ? session : `${session} ${semesterWord(semester)} Semester`;
}

/** a carry-over entry in words: the pill, its colour, the line beside the title, and what it means for the student */
export interface CarryWords {
  state: CarryState | null;
  /** the short pill: "Carry-over", "Carry-over · passed", "Not required", "Carry-over (declared)", "Spillover", "Summer course", "Not owed now" */
  pill: string;
  kind: PillKind;
  /** the longer words beside the title ("Not required — passed 2024/2025 Second Semester"); null where the pill says it all */
  line: string | null;
  /** the record owes the course now (the only state the dashboard's Registered Carry-Overs counts) */
  owed: boolean;
  /** drawn muted: on the registration, but not required of the student */
  muted: boolean;
}

/** the words the line of NOT_OWED ends with: nothing takes such an entry off (the drop doors refuse a carry-over with no pass), so the
 *  reader is told who looks at it */
const REVIEWS = "the Academic Office reviews it";

/** the words of a carry-over entry, by the state the server sent. Null for an entry that is not a carry-over (no CARRYOVER type and no
 *  state). A CARRYOVER entry with no state sent (an older API) reads exactly as before: "Carry-over", in red. */
export function carryWords(e: CarryStated, reader: Reader = "student"): CarryWords | null {
  const state = carryStateOf(e);
  if (!state) {
    if ((e.entryType ?? "").toUpperCase() !== "CARRYOVER") return null;
    return { state: null, pill: "Carry-over", kind: "bad", line: null, owed: true, muted: false };
  }
  const note = (e.carryNote ?? e.carry_note ?? "").trim() || null;
  const your = reader === "student" ? "your" : "the student's";
  const when = periodWords(e.clearedSession ?? e.cleared_session, e.clearedSemester ?? e.cleared_semester);
  const ref = e.clearanceRef ?? e.clearance_ref ?? null;
  switch (state) {
    case "OWED":
      return { state, pill: "Carry-over", kind: "bad", line: null, owed: true, muted: false };
    case "PASSED_HERE":
      return { state, pill: "Carry-over · passed", kind: "ok", line: "Passed at this sitting", owed: false, muted: false };
    case "PASSED_LATER":
      // owed when the registration was approved and sat (a failure, or no result, at this sitting) and passed at a later one: a
      // carry-over of the record's history, counted as one and never dropped
      return { state, pill: "Carry-over", kind: "warn", owed: false, muted: false,
        line: when ? `Passed later — ${when}` : "Passed at a later sitting" };
    case "CLEARED_LATER_BY_TRANSFER":
      return { state, pill: "Carry-over", kind: "warn", owed: false, muted: false,
        line: `Cleared later by ${your} transfer${ref ? ` (${ref})` : ""}` };
    case "CLEARED_BY_PASS":
      return { state, pill: "Not required", kind: "grey", owed: false, muted: true,
        line: when ? `Not required — passed ${when}` : note ? (/^not required/i.test(note) ? note : `Not required — ${note}`) : "Not required — passed at another sitting" };
    case "CLEARED_BY_TRANSFER":
      return { state, pill: "Not required", kind: "grey", owed: false, muted: true,
        line: `Not required — cleared by ${your} transfer${ref ? ` (${ref})` : ""}` };
    case "DECLARED":
      return { state, pill: "Carry-over (declared)", kind: "warn", line: reader === "student" ? "A carry-over you declared (no result on the portal)" : "Declared by the student (no result on the portal)", owed: false, muted: false };
    case "SPILLOVER":
      return { state, pill: "Spillover", kind: "info", line: "Spillover course", owed: false, muted: false };
    case "SUMMER":
      // a Summer course the record does not owe as a carry-over: the server's note says how it came on (named by the Academic Office,
      // confirmed outstanding by it); the pill says the rest
      return { state, pill: "Summer course", kind: "info", line: note && note.toLowerCase() !== "summer course" ? note : null, owed: false, muted: false };
    case "NOT_OWED": {
      const base = note ?? "Not owed now";
      return { state, pill: "Not owed now", kind: "grey", owed: false, muted: true,
        line: /academic office/i.test(base) ? base : reader === "student" ? `${base}; ${REVIEWS}` : `${base}, no pass on record; ${REVIEWS}` };
    }
  }
}

/** an entry still on the registration: neither dropped nor taken off (withdrawn) */
export const standing = (e: { status?: string | null }) => e.status !== "DROPPED" && e.status !== "WITHDRAWN";

/** a carry-over entry the server says is not owed now and that its own drop door takes (registration.student_drop and the office's
 *  support_drop_checks, V789/V791: a course cleared by a pass before the registration, or by a transfer). Never one passed here or later
 *  (examination history), one not owed with no pass (reviewed), or one with no state sent. This reads the state alone: a Summer course
 *  reads SUMMER only until it is passed — one passed since reads CLEARED_BY_PASS (the state's order puts a pass first, so the
 *  reconciliation can send it to the Summer Semester desk), and this answers true for it. A Summer course is never dropped by a drop door
 *  (V791 round 2, Q6: support_drop_checks and student_drop refuse every course of a Summer registration; it is decided on the Summer
 *  Semester desk): an office's screen holds it back by the course's own Summer flag (lib/support supportMayDrop), and the student's
 *  registration page does not register the Summer. The server judges the drop again; this only says where a Drop button is drawn. */
export function mayDropStale(e: CarryStated): boolean {
  const s = carryStateOf(e);
  return (s === "CLEARED_BY_PASS" || s === "CLEARED_BY_TRANSFER") && (e.addedAs ?? e.added_as) !== "CARRY_OVER_DECLARED";
}

/** the dashboard's "Registered Carry-Overs": the carry-overs on the registration the record owes now — never one dropped or taken off.
 *  With no state sent (an older API), the CARRYOVER entries standing, as before. */
export function registeredCarryCount(entries: CarryStated[] | null | undefined): number {
  return (entries ?? []).filter((e) => standing(e) && (e.entryType ?? "").toUpperCase() === "CARRYOVER" && (carryWords(e)?.owed ?? false)).length;
}

/** the history's count of carry-overs: the entries that read as a carry-over — owed now, passed at their own sitting, owed when
 *  registered and passed later, or declared by the student; one the server says is not required (cleared by a pass before the
 *  registration or by a transfer, or no longer owed), a spillover course or a Summer course is not counted. V791 round 2 (Q20): nor one
 *  dropped or taken off (withdrawn) — it is no course of the registration, whatever its state (a withdrawn carry-over passed since still
 *  reads PASSED_LATER: the state does not read the entry's status). With no state sent, every CARRYOVER entry standing. */
export function historyCarryCount(entries: CarryStated[] | null | undefined): number {
  return (entries ?? []).filter((e) => {
    if ((e.entryType ?? "").toUpperCase() !== "CARRYOVER" || !standing(e)) return false;
    const w = carryWords(e);
    return !!w && !w.muted && w.state !== "SPILLOVER" && w.state !== "SUMMER";
  }).length;
}

/** V791 round 2 (Q20): the Status cell of an entry on the student's registration history. A carry-over dropped or taken off (withdrawn)
 *  says so, in grey ("Dropped", "Taken off") — never its state's pill, which stays on the line under the title; a carry-over standing reads
 *  by its state (the pill), or "Carryover" in red with no state sent, as before; any other course by its status, as before ("Registered",
 *  "Dropped", "Withdrawn"). */
export function historyStatus(e: CarryStated & { status?: string | null }): { word: string; kind: PillKind; pill: boolean } {
  const co = (e.entryType ?? "").toUpperCase() === "CARRYOVER" ? carryWords(e, "student") : null;
  if (co && !standing(e)) return { word: e.status === "WITHDRAWN" ? "Taken off" : "Dropped", kind: "grey", pill: true };
  if (co) return { word: co.state ? co.pill : "Carryover", kind: co.kind, pill: true };
  const st = e.status ?? "";
  return { word: st === "APPROVED" || st === "REGISTERED" ? "Registered" : st ? st.charAt(0) + st.slice(1).toLowerCase() : "—", kind: "grey", pill: false };
}

/* ── the printed course form and its public verification ── */

/** a course as the course form prints it and the verification page shows it (the form's entry, or the verification answer's course) */
export interface FormCourse extends CarryStated {
  entry_type?: string | null; kind?: string | null; basis?: string | null; category?: string | null; gst_eps?: boolean | null;
  courseCode?: string | null; course_code?: string | null;
}

/** the TYPE column of a carry-over on the course form and on its verification page — one word for both, so a form printed on any date
 *  agrees with the record on the type: "Carry-over" (V512: "Carry-over · GST" for a GST/EPS carry-over) whatever the state, a Summer
 *  course "Summer". The state goes on the line under the code (carryFormLine), never in the type. Null for an entry that is not a
 *  carry-over. */
export function carryTypeWord(e: FormCourse): string | null {
  const t = (e.entryType ?? e.entry_type ?? "").toUpperCase();
  if (t !== "CARRYOVER") return null;
  if (carryStateOf(e) === "SUMMER") return "Summer";
  return categoryWords({ ...e, entryType: "CARRYOVER" });
}

/** the small line under a carry-over's code on the course form: "carryover" in red for one owed (or with no state sent, as before),
 *  else the state's words in grey ("not required: passed 2024/2025 second semester", "passed later: 2025/2026 first semester") */
export function carryFormLine(e: FormCourse, reader: Reader = "student"): { text: string; red: boolean } | null {
  const t = (e.entryType ?? e.entry_type ?? "").toUpperCase();
  if (t !== "CARRYOVER") return null;
  const w = carryWords({ ...e, entryType: "CARRYOVER" }, reader);
  if (!w?.state || w.state === "OWED") return { text: "carryover", red: true };
  return { text: (w.line ?? w.pill).replace(/ · /g, ", ").replace(/ — /g, ": ").toLowerCase(), red: false };
}

/** the verification page's muted line under a carry-over: the record's state today in an office's words ("On the record now: not
 *  required — passed at another sitting"); null for one owed, one with no state sent, or an entry that is not a carry-over — the public
 *  answer carries the state alone, never the clearance or the note */
export function carryVerifyLine(e: FormCourse): string | null {
  if ((e.entryType ?? e.entry_type ?? "").toUpperCase() !== "CARRYOVER") return null;
  const w = carryWords({ ...e, entryType: "CARRYOVER" }, "staff");
  if (!w?.state || w.state === "OWED") return null;
  const words = w.line ?? w.pill;
  return `On the record now: ${words.charAt(0).toLowerCase()}${words.slice(1)}`;
}

/* ── an office's lists (the examination attendance list, a class's students): the carry-over mark beside a student ── */

/** the states a list counts as a carry-over the student takes (V791 round 1, P8: owed, passed at this sitting, declared, owed when
 *  registered and passed later) — the others are on the registration but not required of the student */
export const COUNTED_CARRY: CarryState[] = ["OWED", "PASSED_HERE", "DECLARED", "PASSED_LATER", "CLEARED_LATER_BY_TRANSFER"];

/** the words beside a student on an office's list (assessment.attendance_list's carry_state, V791 round 1): "carry-over" for a
 *  carry-over the record counts (or, with no state sent, a CARRYOVER entry, as before), "carry-over, not required" / "carry-over, not owed
 *  now" for a stale one, "spillover course" or "Summer course"; null for a course that is not a carry-over */
export function carryMark(r: { entry_type?: string | null; entryType?: string | null; carry_state?: string | null; carryState?: string | null }): string | null {
  const s = carryStateOf(r);
  if (!s) return (r.entry_type ?? r.entryType ?? "").toUpperCase() === "CARRYOVER" ? "carry-over" : null;
  if (COUNTED_CARRY.includes(s)) return "carry-over";
  if (s === "SPILLOVER") return "spillover course";
  if (s === "SUMMER") return "Summer course";
  return s === "NOT_OWED" ? "carry-over, not owed now" : "carry-over, not required";
}

/* ── the student's registration page: a carry-over kept on a draft ── */

/** how a stale carry-over kept on a draft comes off: the student's drop while add and drop is open; else the drop when it opens, or ICT
 *  Support's drop (support_drop_checks) — which refuses a course whose class already holds a mark of the student, taken off only by the
 *  Director of ICT's Course Registration Correction. The student's answer carries no mark, so both doors are named. */
export function staleDropHow(addDropOpen: boolean): string {
  return addDropOpen ? "Drop it while add and drop is open."
    : "Drop it when add and drop opens, or ask ICT Support to take it off (if its class already holds a mark for you, the Directorate of ICT takes it off through Course Registration Correction).";
}

/** the line over the carry-overs kept on a draft that today's menu no longer lists: they count in the total, and "until they come off"
 *  only where one of them does come off (a stale one the drop doors take) — a course not owed with no pass stays and counts */
export function keptCarryNote(anyComesOff: boolean): string {
  return `On your registration, not on this semester’s list now. They count in your total${anyComesOff ? " until they come off" : ""}.`;
}

/* ── the outstanding carry-overs (registration.carryover_states) ── */

/** the state of an owed course: failed (no later sitting), retaken with the result not yet published (or held for the Senate), retaken
 *  and the published sheet does not hold the student, or retaken and published EXEMPTED (V422: exempted is not a pass). Every one is
 *  owed; only the words differ. */
export type OwedState = "FAILED" | "RETAKE_PENDING" | "RETAKE_NO_RESULT" | "RETAKE_EXEMPTED";

export const OWED_STATES: OwedState[] = ["FAILED", "RETAKE_PENDING", "RETAKE_NO_RESULT", "RETAKE_EXEMPTED"];

/** what each retake state says after "Retaken <sitting>: " */
const RETAKE_WORD: Record<Exclude<OwedState, "FAILED">, string> = {
  RETAKE_PENDING: "result pending", RETAKE_NO_RESULT: "no result on the portal", RETAKE_EXEMPTED: "exempted, not a pass",
};

/** an outstanding course as the dashboard, the registration and the results send it; the V791 fields missing on an older API */
export interface OwedStated {
  course_code: string; failed_in?: string | null; attempts?: number | null;
  state?: string | null; sittingSession?: string | null; sittingSemester?: number | null;
  sitting_session?: string | null; sitting_semester?: number | null;
  /** the stage of the later sitting (FAILED: PUBLISHED; a retake: NOT_APPROVED, NO_SHEET, ENTRY … SENATE, HELD, EXEMPTED, NO_RESULT) */
  sittingStage?: string | null;
}

/** the state the server sent for an owed course, or null (none sent, or one this screen does not know) */
export function owedStateOf(c: OwedStated | null | undefined): OwedState | null {
  const s = c?.state ?? null;
  return s && (OWED_STATES as string[]).includes(s) ? (s as OwedState) : null;
}

/** the retake of an owed course in words — "Retaken 2025/2026 First Semester: result pending", "Retaken 2024/2025 Second Semester: no
 *  result on the portal", "Retaken 2025/2026 First Semester: exempted, not a pass" — or null for a course failed and not retaken since
 *  (or no state sent) */
export function retakeWords(c: OwedStated): string | null {
  const s = owedStateOf(c);
  if (!s || s === "FAILED") return null;
  const when = periodWords(c.sittingSession ?? c.sitting_session, c.sittingSemester ?? c.sitting_semester);
  return `Retaken${when ? ` ${when}` : ""}: ${RETAKE_WORD[s]}`;
}

/** the pill of an owed course */
export function owedPill(c: OwedStated): { word: string; kind: PillKind } {
  const s = owedStateOf(c);
  return s === "RETAKE_PENDING" ? { word: "Result pending", kind: "info" } : s === "RETAKE_NO_RESULT" ? { word: "No result on the portal", kind: "warn" }
    : s === "RETAKE_EXEMPTED" ? { word: "Exempted, still owed", kind: "warn" } : { word: "Outstanding", kind: "warn" };
}

/** the owed courses of one answer with the states of another filled in where the first sent none (the Carry-over page's GET
 *  /me/results from an older API, beside GET /me/carryovers/history's owed courses): the first list decides which courses are shown and
 *  in what order; a state is only ever copied from the server's answer for the same course, never guessed */
export function withOwedStates<C extends OwedStated>(list: C[], stated: OwedStated[] | null | undefined): C[] {
  const by = new Map((stated ?? []).filter((x) => owedStateOf(x)).map((x) => [x.course_code, x] as const));
  return list.map((c) => {
    const x = owedStateOf(c) ? null : by.get(c.course_code);
    return x ? { ...c, state: x.state, sittingSession: x.sittingSession ?? x.sitting_session ?? null, sittingSemester: x.sittingSemester ?? x.sitting_semester ?? null,
      sittingStage: x.sittingStage ?? null } : c;
  });
}

/** the dashboard's lines for the outstanding carry-overs: those failed, then those retaken with the result pending or not on the portal,
 *  each line naming its courses ("CSC 101 (2024/2025 First Semester), MTH 102 (…, failed 2 times) — failed on a published result.") */
export function outstandingLines<C extends OwedStated>(list: C[], code: (c: C) => string = (c) => c.course_code): string[] {
  const attempts = (c: C) => ((c.attempts ?? 1) > 1 ? `, failed ${c.attempts} times` : "");
  const failed = list.filter((c) => retakeWords(c) === null);
  const retaken = list.filter((c) => retakeWords(c) !== null);
  const out: string[] = [];
  if (failed.length) out.push(`${failed.map((c) => `${code(c)} (${c.failed_in ?? ""}${attempts(c)})`).join(", ")} — failed on a published result.`);
  for (const c of retaken) out.push(`${code(c)} (failed ${c.failed_in ?? ""}${attempts(c)}) — ${retakeWords(c)!.charAt(0).toLowerCase()}${retakeWords(c)!.slice(1)}; still owed until a pass is published.`);
  return out;
}

/** V791 round 1 (P8): what a carry-over is, as the reports say it — registration.carryovers' rule (V666, V791), never "a course whose latest
 *  published result is an F" (a pass at any sitting, under the course's own code or one the record holds as the same course, clears it) */
export const CARRY_OVER_DEFINITION = "A carry-over is a course the student failed on a published result and has no published pass of, at any sitting, "
  + "under its own code or one the record holds as the same course; an elective the programme does not require is not one.";

/** the carry-over report's time (V791 round 1, P18: the University's and a faculty's figures are kept a few minutes, and the answer says
 *  when they were worked out): "Figures as at 29 Nov 2026, 16:05" (Lagos time), with a newer reading said to be on its way; an older
 *  answer sends no time: "Figures are as at today." */
export function figuresAsAt(at: string | null | undefined, refreshing?: boolean | null): string {
  const d = at ? new Date(at) : null;
  if (!d || Number.isNaN(d.getTime())) return "Figures are as at today.";
  const when = d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
  return `Figures as at ${when}.${refreshing ? " A newer reading is being worked out: open the report again in a minute." : ""}`;
}

/** V791 round 2 (Q18): the carry-over report's address once a refresh it asked for is answered — the same address without refresh=1, so a
 *  reload shows the kept figures (and the newer reading once it is kept) rather than asking for another University-wide reading; null when
 *  the address asks no refresh */
export function addressWithoutRefresh(path: string, search: string): string | null {
  const q = new URLSearchParams(search);
  if (q.get("refresh") !== "1") return null;
  q.delete("refresh");
  const rest = q.toString();
  return `${path}${rest ? `?${rest}` : ""}`;
}

/* ── the semester result slip ── */

/** the courses of a semester's slip the record owes as carry-overs now (r.carryovers, registration.carryovers): a fail or an absence on
 *  the slip whose course is owed; and the slip's fails the record does not owe (passed at another sitting, or an elective) — never
 *  announced as carry-overs. */
export function slipCarryOvers<R extends { course_code: string; outcome: string | null; points: number | null }>(rows: R[], owed: { course_code: string }[]): { owed: R[]; notOwed: R[] } {
  const owes = new Set(owed.map((c) => c.course_code));
  const failed = rows.filter((x) => (x.outcome === "GRADED" && Number(x.points ?? 0) === 0) || x.outcome === "ABSENT");
  return { owed: failed.filter((x) => owes.has(x.course_code)), notOwed: failed.filter((x) => !owes.has(x.course_code) && x.outcome === "GRADED") };
}
