/** V791 round 1 (P16): the courses of one submitted registration, as the department's registration desk opens it. The list of
 *  registrations no longer reads the carry-over rule for every row (it ran once per listed registration, University-wide); the one
 *  registration opened is read on its own (GET /api/v1/registration/course-registrations/{id}/entries), with each carry-over's state.
 *  Until that answer comes — or where an older API has no such door — the list's own courses are shown, a carry-over as CARRY-OVER. */

/** a course of a registration on the desk; the V791 fields missing on an older answer */
export interface RegEntry {
  code: string; title: string; units: number; kind: string | null; type: string;
  /** the entry's status (an older answer sends none) */
  status?: string | null;
  carryState?: string | null; clearedSession?: string | null; clearedSemester?: number | null; clearanceRef?: string | null; carryNote?: string | null;
  carry_state?: string | null; cleared_session?: string | null; cleared_semester?: number | null; clearance_ref?: string | null; carry_note?: string | null;
}

const text = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

/** one course of the answer, under the names the desk reads (the list's code/type and a reader's courseCode/entryType both accepted);
 *  null for a row with no code */
function entryOf(x: unknown): RegEntry | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const code = text(o.code) ?? text(o.courseCode) ?? text(o.course_code);
  if (!code) return null;
  return {
    code, title: text(o.title) ?? "", units: num(o.units) ?? 0, kind: text(o.kind), type: text(o.type) ?? text(o.entryType) ?? text(o.entry_type) ?? "",
    status: text(o.status),
    carryState: text(o.carryState) ?? text(o.carry_state), clearedSession: text(o.clearedSession) ?? text(o.cleared_session),
    clearedSemester: num(o.clearedSemester) ?? num(o.cleared_semester), clearanceRef: text(o.clearanceRef) ?? text(o.clearance_ref),
    carryNote: text(o.carryNote) ?? text(o.carry_note) ?? text(o.note),
  };
}

/** the courses of the per-registration answer — a list, or an object holding `entries` — or null when the answer holds none (an older
 *  API, an error page): the list's own courses are then kept */
export function entriesOf(answer: unknown): RegEntry[] | null {
  const list = Array.isArray(answer) ? answer : answer && typeof answer === "object" && Array.isArray((answer as { entries?: unknown }).entries) ? (answer as { entries: unknown[] }).entries : null;
  if (!list) return null;
  return list.map(entryOf).filter((e): e is RegEntry => !!e);
}

/** display order: carryover first, then GST, then Core, then Elective */
export function entryRank(e: Pick<RegEntry, "type" | "kind">): number {
  if ((e.type ?? "").toUpperCase() === "CARRYOVER") return 0;
  const k = (e.kind ?? "").toLowerCase();
  return k === "gst" ? 1 : (k === "core" || k === "compulsory" || k === "required") ? 2 : 3;
}

/** the courses the modal shows: the registration's own read once it has come, else the list's */
export function shownEntries(listed: RegEntry[] | null | undefined, read: RegEntry[] | null | undefined): RegEntry[] {
  return [...(read ?? listed ?? [])].sort((a, b) => entryRank(a) - entryRank(b) || a.code.localeCompare(b.code));
}
