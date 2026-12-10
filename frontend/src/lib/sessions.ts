/** A session as /ref/sessions returns it (ordered by name DESC). */
export interface SessionRow { name: string; state: string }

/**
 * The intake (admission) session — the one candidates are admitted INTO. Students are admitted into
 * the coming session while the current one runs, so admissions screens default here, not to CURRENT.
 * It is the first PLANNED session after the University's current one (the CURRENT session, else the
 * latest that is not planned, else the latest), falling back to that current one, then a sensible
 * literal. The same rule as policy.intake_session() (V378), which the public Post-UTME page reads.
 */
export function intakeSession(sessions: SessionRow[], today: Date = new Date()): string {
  const current = calendarSession(sessions);
  const next = sessions
    .filter((s) => s.state === "PLANNED" && (!current || s.name > current))
    .map((s) => s.name)
    .sort()[0];
  return next ?? current ?? sessionByDate(today);
}

/** the calendar's current session: the CURRENT one, else the latest that is not planned, else the latest; none on an
 *  empty calendar. The same rule as policy.university_current_session(). */
function calendarSession(sessions: SessionRow[]): string | undefined {
  const names = sessions.map((s) => s.name).sort();
  return sessions.find((s) => s.state === "CURRENT")?.name ??
    names.filter((n) => sessions.find((s) => s.name === n)?.state !== "PLANNED").at(-1) ??
    names.at(-1);
}

/**
 * The University's current session, the default of every screen that is not about admission — never a year written into
 * the code, which goes stale the day the next session begins. By the date only when the calendar holds no session.
 */
export function currentSession(sessions: SessionRow[], today: Date = new Date()): string {
  return calendarSession(sessions) ?? sessionByDate(today);
}

/**
 * The first session the Fee Setup offers: the earliest school-fee history the University keeps (the owner's word of 10 December
 * 2026, "from 2009/2010"). It is a floor for the list on that screen only, not a session on the academic calendar.
 */
export const FEE_SETUP_FIRST_SESSION = "2009/2010";

/** the first year of a session name (2009/2010 → 2009), null when it is not two consecutive years */
function sessionStartYear(name: string): number | null {
  const m = /^(\d{4})\/(\d{4})$/.exec(name);
  return m && Number(m[2]) === Number(m[1]) + 1 ? Number(m[1]) : null;
}

/**
 * The sessions the Fee Setup lists, newest first: every session the calendar holds, the one asked for, and every session from
 * 2009/2010 to the newest of those. The academic calendar begins later than the school-fee history the Bursary has to state and
 * reconcile (the old portal's students came in from 2009), and a fee line names its session as text, not as a calendar row, so
 * the list is not cut where the calendar is. The calendar itself is not touched: no cohort, level or spillover reading sees a
 * session that is only listed here.
 */
export function feeSetupSessions(calendar: string[], asked: string | null = null, first: string = FEE_SETUP_FIRST_SESSION): string[] {
  const names = new Set<string>(calendar);
  if (asked) names.add(asked);
  const from = sessionStartYear(first);
  if (from !== null) {
    let to = from;
    for (const n of names) to = Math.max(to, sessionStartYear(n) ?? to);
    for (let y = from; y <= to; y++) names.add(`${y}/${y + 1}`);
  }
  return [...names].sort().reverse();
}

/** the session a date falls in: a session runs from September to August, so 11 October 2026 is in 2026/2027 */
export function sessionByDate(today: Date = new Date()): string {
  const y = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;
  return `${y}/${y + 1}`;
}
