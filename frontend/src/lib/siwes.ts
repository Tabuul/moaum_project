/** V752 — SIWES registration at 300 Level, Second Semester (the University's master prompt of 12 November 2026): the words, the
 *  student's next step and the export rows every SIWES screen shares (the student's page and dashboard card, the Academic Office's
 *  desk, the Bursary's fee panel and payments report). The rules are the database's (registration.siwes_eligibility, siwes_applies,
 *  finance.siwes_paid); nothing here decides who may register or what is owed — it says what the server said.
 *  V777 (the user's word of 22 November 2026, "yes charge every siwes course"): every SIWES course carries the fee, paid once a session
 *  before the student registers any of them, whatever the programme, level or semester. Two shapes of the student's page: SEMESTER
 *  (V752's: the Second Semester of a programme SIWES binds is the SIWES course alone, registered on the SIWES page) and COURSE (a SIWES
 *  course among the student's ordinary courses: the fee is paid on the SIWES page, the course is registered on Course Registration).
 *  V802 (the University's word of 6 December 2026): SIWES binds a configured programme's students at the level the programme takes it —
 *  300, 400 or 500 Level, the level of its SIWES course for the student's curriculum — in the Second Semester still; nothing here says
 *  "300 Level" of a programme whose level the answer does not carry. And the Academic Office includes a student a session behind (a
 *  deferment, a step down) for a SIWES course below their level: the course is then theirs to pay for and register.
 *  V812 (the owner's word of 8 December 2026, Radiography: "dont pay for siwes is a free registration"): a programme leaves SIWES with its
 *  courses by one act of the Academic Office (End SIWES), whoever has paid or registered; what stands is kept, new students are not charged,
 *  and a student who paid is told nothing more is asked, the payment is kept, and they may ask the Bursary for a refund, which it may
 *  make only while no course they registered relies on the payment. */
import { dayWord, naira, num, plural, type Money } from "./summer.ts";
import { courseLabel, shownCode } from "./course-code.ts";

export { naira, num, type Money };

/** a unit as the API names it: a code and name, or a name alone */
export type UnitRef = { code?: string | null; name?: string | null } | string | null | undefined;

export function unitName(u: UnitRef): string {
  if (u == null) return "";
  if (typeof u === "string") return u;
  return u.name ?? u.code ?? "";
}

export interface SiwesPeriod {
  state: "DRAFT" | "OPEN" | "CLOSED" | string;
  registrationOpens: string | null; registrationCloses: string | null;
  trainingStarts: string | null; trainingEnds: string | null;
  durationMonths: number | null;
  /** who last set it: the office (the period's own JSON) and the person's name (the desk's config adds it); never a person's id */
  note?: string | null; setAt?: string | null; setOffice?: string | null; setByName?: string | null;
  /** V802: the semester SIWES binds (2), and the levels the session's configured programmes take SIWES at — each programme's own, on
   *  its SIWES course (V752's one `level` of the session is gone). Absent from an older answer */
  semester?: number | null; levels?: number[] | null;
}

export interface SiwesCourse {
  id?: string | null; code: string; title: string | null; units: number | null;
  /** K25: the course's state in the catalogue (LIVE; BOARD or SENATE, not yet live; ENDED), as the desk's configuration sends it */
  state?: "LIVE" | "BOARD" | "SENATE" | "ENDED" | string | null;
  /** V802: the level the programme takes the course at (its structure's, else the course's own), as the desk's configuration sends it */
  level?: number | null;
}

/** V777: a SIWES course that is the student's, as GET /me/siwes lists them (registration.siwes_reach): each with its own level and
 *  semester, and why it is theirs — HELD (on a registration of the session), CARRYOVER (failed, owed), STRUCTURE (their programme's
 *  structure at their level); V802: DEFERRED (a deferment on the portal set it aside) and ALLOWED (the Academic Office included the
 *  student for it). `passed`: a published pass of an earlier session — neither owed nor asked for. `registrationStatus`: the
 *  status of the registration that holds the course (DRAFT, RETURNED, SUBMITTED, APPROVED or LOCKED), null when none holds it (a course
 *  owed or in the structure), absent from an older answer — read there as before: registered */
export interface SiwesOwnCourse {
  code: string; title?: string | null; units?: number | null; level?: number | null; semester?: number | null;
  basis?: string | null; state?: string | null;
  why?: "HELD" | "CARRYOVER" | "STRUCTURE" | "DEFERRED" | "ALLOWED" | string | null;
  held?: boolean | null; passed?: boolean | null;
  registrationStatus?: "DRAFT" | "RETURNED" | "SUBMITTED" | "APPROVED" | "LOCKED" | string | null;
}

/** what GET /api/v1/me/siwes answers: registration.siwes_eligibility for the student, as is */
export interface MySiwes {
  /** V777: eligible = bound to the SIWES semester (`bound`) or asked the fee for a SIWES course of theirs (mode COURSE) */
  eligible: boolean;
  /** registration.siwes_applies for the student and session: the SIWES rule binds their Second Semester (absent from an older answer) */
  applies?: boolean | null;
  /** V777: how SIWES reaches the student — SEMESTER (the Second Semester is SIWES alone, registered on the SIWES page; V752's shape),
   *  COURSE (a SIWES course among their ordinary courses: the fee is paid here, the course registered on Course Registration), or
   *  null (nothing to pay for). Absent from an older answer: SEMESTER */
  mode?: "SEMESTER" | "COURSE" | null;
  /** V777: V752's `eligible` — the student's Second Semester is SIWES alone */
  bound?: boolean | null;
  /** V777: the SIWES courses that are the student's (each with its own level and semester); `level`, `semester`, `course`,
   *  `semesterFees` are null and `otherCourses` empty for mode COURSE */
  courses?: SiwesOwnCourse[] | null;
  /** V777: where the course is registered — the SIWES page (SEMESTER) or Course Registration (COURSE) */
  registerOn?: "SIWES_PAGE" | "COURSE_REGISTRATION" | null;
  /** V777: the server's word that the student may pay the fee now (the fee published, nothing paid, a SIWES course theirs) */
  canPay?: boolean | null;
  reasons: string[];
  session: string | null;
  /** the student's level in the session (mode SEMESTER); null for mode COURSE */
  level: number | null;
  /** V802: the level the student's programme takes SIWES at, for their curriculum (300, 400 or 500); absent from an older answer */
  siwesLevel?: number | null;
  /** the SIWES semester's number (2): null for mode COURSE, where each course carries its own */
  semester: number | null;
  programme: { code: string; name: string } | null;
  department?: UnitRef;
  faculty?: UnitRef;
  course: SiwesCourse | null;
  period: SiwesPeriod | null;
  /** OPEN and today within the registration dates (Africa/Lagos), as the server reads it */
  registrationOpen: boolean;
  fee: { amount: Money; state: "DRAFT" | "PUBLISHED" | string } | null;
  paid: { reference: string | null; amount: Money; receiptNo: string | null; at: string | null; source: "PORTAL" | "OLD_PORTAL" | string } | null;
  openReference: { reference: string; amount: Money; expiresAt: string | null } | null;
  /** the SIWES registration: courseCode is the course it was made on, whatever the programme's mapping says since; `level` is the level it
   *  was made at (V812: what a programme that has left SIWES keeps of it — the answer's `siwesLevel` is then a level made up) */
  registration: { id: string; status: string; at: string | null; courseCode?: string | null; registeredAt?: string | null; level?: number | null } | null;
  /** the courses on the student's Second Semester registration for the session other than their SIWES course (the one registered, once
   *  registered): ordinary courses, carry-overs and deferred courses alike */
  otherCourses: string[];
  /** K10: the Second Semester school fees of the session, by the tests registration.siwes_register's fee gate applies
   *  (REG_SEMESTER_FEES_DUE): the SIWES course is registered only once they are stated and cleared (absent from an older answer) */
  semesterFees?: { cleared: boolean; outstanding: Money; stated?: boolean | null } | null;
  /** the server's word that the student may register the SIWES course now (false while the school fees hold it) */
  canRegister?: boolean | null;
  /** how the courses in the SIWES course's way leave the Second Semester, as Course Registration offers it (K11): the student's drop door
   *  only while add and drop is open, the reset when the reset door allows it. Sent by GET /me/siwes only while courses are in the way */
  clearing?: { addDropOpen?: boolean | null; resetAllowed?: boolean | null; resetWhy?: string | null } | null;
  /** the student's SIWES of every session — the payment that settled its fee and the SIWES registration, each or both — so a student
   *  SIWES no longer binds reaches the session it was theirs (GET /me/siwes; the desk's detail carries the same) */
  history?: SiwesHistoryRow[] | null;
}

/** the student's Fees & payments page (menu s/fees), where the Second Semester school fees are paid */
export const FEES_PAGE = { href: "/student/fees", label: "Fees & payments" } as const;

/** K10: the Second Semester school fees hold the SIWES course (not cleared, or not yet stated): only an explicit false says so */
export function schoolFeesOwed(d: Pick<MySiwes, "semesterFees"> | null | undefined): boolean {
  const f = d?.semesterFees;
  return !!f && (f.cleared === false || f.stated === false);
}

/** ": ₦100,000 outstanding", or nothing when the server names no amount */
function outstandingWords(d: Pick<MySiwes, "semesterFees">): string {
  const owed = num(d.semesterFees?.outstanding);
  return owed > 0 ? `: ${naira(owed)} outstanding` : "";
}

/** K10: why the school fees hold the SIWES course, as a clause: not yet stated by the Bursary, or not fully paid (and what is outstanding) */
export function schoolFeesWords(d: Pick<MySiwes, "semesterFees">, session: string | null | undefined): string {
  const s = session ?? "the session";
  return d.semesterFees?.stated === false
    ? `the Bursary has not yet stated the Second Semester school fees for ${s}`
    : `the Second Semester school fees for ${s} are not fully paid${outstandingWords(d)}`;
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** the student's SIWES course: once registered, the course the SIWES registration was made on (registration.courseCode), even when the
 *  Academic Office has mapped the programme to another course since; before, the programme's course as mapped today. The title and
 *  units are known only while the two are the same course. */
export function siwesCourseOf(d: Pick<MySiwes, "course" | "registration"> | null | undefined): SiwesCourse | null {
  if (!d) return null;
  const code = d.registration?.courseCode;
  if (code) return d.course && d.course.code === code ? d.course : { code, title: null, units: null };
  return d.course ?? null;
}

/** the courses in the way of the SIWES course, as the server lists them — never the student's own SIWES course, even from an answer
 *  that still compares with today's mapping */
export function otherCoursesOf(d: Pick<MySiwes, "course" | "registration" | "otherCourses"> | null | undefined): string[] {
  const own = siwesCourseOf(d)?.code ?? null;
  return (d?.otherCourses ?? []).filter((c) => c !== own);
}

/** a reference drawn for the SIWES registration fee ("SIWES registration fee <session>"), or an old-portal "SIWES (legacy)"
 *  payment: never a school fee — paid and read on the SIWES page */
export function isSiwesPurpose(purpose: string | null | undefined): boolean {
  return /^siwes\b/i.test((purpose ?? "").trim());
}

/** why a student is not in SIWES registration, said to the student (registration.siwes_eligibility's reasons) */
export const REASON_WORD: Record<string, string> = {
  NOT_UNDERGRADUATE: "SIWES registration is for undergraduate students; postgraduate programmes are not part of it.",
  CCE: "Students of the Centre for Continuing Education are not part of SIWES registration.",
  NOT_IN_STUDY: "Your record is not active.",
  // V802: SIWES binds at the level the programme takes it (reasonWord names it when the answer carries it); NOT_300_LEVEL is an older answer's
  NOT_SIWES_LEVEL: "SIWES registration is for students at the level your programme takes it, in the Second Semester.",
  NOT_300_LEVEL: "SIWES registration is for 300 Level students, in the Second Semester.",
  NOT_CONFIGURED: "Your programme is not among those taking SIWES this session.",
  NO_PERIOD: "The Academic Office has not opened SIWES registration for this session.",
  NO_COURSE: "No SIWES course is set for your programme yet; the Academic Office sets it.",
  ALREADY_PASSED: "You have already passed your SIWES course.",
  // V777: a student the fee is asked of in principle (an undergraduate in study) who has no SIWES course to pay for; V802: a student a
  // session behind whose SIWES course lies below their level is included by the Academic Office — said, so they know whom to ask
  NO_SIWES_COURSE: "Your programme carries no SIWES course at your level, and you hold or owe none: no SIWES fee is asked of you. "
    + "If your SIWES course lies below your level (after a deferment or a step down), ask the Academic Office to include you.",
};

/** the same reasons, short, for the desk's lists */
export const REASON_SHORT: Record<string, string> = {
  NOT_UNDERGRADUATE: "Not undergraduate",
  CCE: "CCE",
  NOT_IN_STUDY: "Not in study",
  NOT_SIWES_LEVEL: "Not at the SIWES level",
  NOT_300_LEVEL: "Not 300 Level",
  NOT_CONFIGURED: "Programme not taking SIWES",
  NO_PERIOD: "No SIWES period",
  NO_COURSE: "No SIWES course set",
  ALREADY_PASSED: "SIWES already passed",
  NO_SIWES_COURSE: "No SIWES course at the level",
};

/** a reason in the student's words; V802: NOT_SIWES_LEVEL names the level their programme takes SIWES at, where the answer carries it */
export function reasonWord(code: string, siwesLevel?: number | null): string {
  if (code === "NOT_SIWES_LEVEL" && siwesLevel != null) return `SIWES registration is for your programme's ${siwesLevel} Level students, in the Second Semester.`;
  return REASON_WORD[code] ?? code.replaceAll("_", " ").toLowerCase();
}

/** V777: the reasons of the bound shape that speak of the Academic Office's configuration (the programme taking part, the period, the
 *  course set, the level SIWES binds at) say nothing true of a student whose programme simply carries no SIWES course at their level:
 *  beside NO_SIWES_COURSE they are left out, so the student is told the one reason that stands */
const CONFIGURATION = new Set(["NOT_SIWES_LEVEL", "NOT_300_LEVEL", "NOT_CONFIGURED", "NO_PERIOD", "NO_COURSE"]);

/** the reasons to say: all of them, but beside NO_SIWES_COURSE not those of the configuration */
export function reasonsToSay(codes: string[] | null | undefined): string[] {
  const all = codes ?? [];
  return all.includes("NO_SIWES_COURSE") ? all.filter((r) => !CONFIGURATION.has(r)) : all;
}

export function reasonWords(codes: string[] | null | undefined, siwesLevel?: number | null): string[] {
  return reasonsToSay(codes).map((c) => reasonWord(c, siwesLevel));
}

/** V812: a student who paid the SIWES fee for the session, holds no SIWES registration, and whose programme carries no SIWES course now
 *  (it left SIWES with its courses, or its course was taken off): the answer then lists NO_SIWES_COURSE beside the configuration's
 *  reasons (NOT_SIWES_LEVEL, NOT_CONFIGURED, NO_COURSE). Nothing is asked of them any more, and nothing waits on the Academic Office:
 *  never "you cannot register now". The COURSE shape (a SIWES course of theirs among the ordinary ones) is a student the fee is asked of */
export function paidNoSiwesCourse(d: Pick<MySiwes, "paid" | "registration" | "reasons" | "mode" | "eligible"> | null | undefined): boolean {
  return !!d && !!d.paid && !d.registration && !d.eligible && !isCourseMode(d) && (d.reasons ?? []).includes("NO_SIWES_COURSE");
}

/** V812: what such a student is told — nothing more is asked of them, the payment is kept, their courses are registered on Course
 *  Registration like any other, and they may ask the Bursary for a refund. The answer cannot tell a student who paid and registered
 *  nothing from one who registered the course on Course Registration (that registration relies on the payment, and the Bursary may
 *  refund a payment only while none does), so the words are true of both: they never tell the student to register the course, and
 *  they never promise the refund. `office`: the same, said of the student, for the Academic Office's detail */
export function paidNoCourseWords(voice: "student" | "office" = "student"): { title: string; words: string } {
  return voice === "student"
    ? { title: "No SIWES fee is asked of you any more",
        words: "Your programme carries no SIWES course now, so no SIWES fee is asked of you any more. The SIWES fee you paid is kept, and your courses are registered on Course Registration like any other. "
          + "You may ask the Bursary for a refund of the fee; the Bursary can refund it only if no course you have registered relies on that payment." }
    : { title: "No SIWES fee is asked of this student any more",
        words: "The programme carries no SIWES course now, so no SIWES fee is asked of the student any more. The SIWES fee paid is kept, and the student's courses are registered on Course Registration like any other. "
          + "The student may ask the Bursary for a refund of the fee; the Bursary can refund it only if no course the student has registered relies on that payment." };
}

/** V812: said of a payment just confirmed for a student whose programme has left SIWES: the fee is not asked, nothing is registered here */
export const PAID_NO_COURSE_CONFIRMED = "No SIWES fee is asked of you any more: your programme carries no SIWES course now, and the payment is kept.";

/** V812 (D1): the note on the desk's detail of a student who is not eligible, in the Academic Office's voice — never the student's own
 *  sentence ("Your programme carries no SIWES course…") said to the office that holds the record, and never "why not eligible" over a
 *  registration that stands. Where the programme carries no SIWES course (NO_SIWES_COURSE) or a registration stands, what stands is said:
 *  the payment kept and the course free for a student who only paid (paidNoCourseWords), the registration kept for one who registered.
 *  Any other reason is the red "Why not eligible" of the student's reasons, as before. Null where the student is eligible or no reason is given */
export function siwesDetailNote(d: Pick<MySiwes, "eligible" | "reasons" | "registration" | "paid" | "mode" | "siwesLevel"> | null | undefined): { kind: "info" | "bad"; title: string; words: string } | null {
  if (!d || d.eligible) return null;
  const reasons = d.reasons ?? [];
  const registered = !!d.registration && !UNDONE.has(d.registration.status ?? "");
  const none = reasons.includes("NO_SIWES_COURSE");
  if (!none && !registered) return reasons.length ? { kind: "bad", title: "Why not eligible", words: reasonWords(reasons, d.siwesLevel).join(" ") } : null;
  // paid, registered nothing, the programme carries no SIWES course now
  if (paidNoSiwesCourse(d)) return { kind: "info", ...paidNoCourseWords("office") };
  const paid = !!d.paid;
  const stands = registered
    ? (paid ? "The student's SIWES registration and the SIWES fee paid stand: nothing here undoes them." : "The student's SIWES registration stands: nothing here undoes it.")
    : paid ? "The SIWES fee paid is kept." : "";
  if (none) {
    return { kind: "info", title: registered || paid ? "No SIWES fee is asked of this student any more" : "No SIWES fee is asked of this student",
      words: [registered || paid ? "The programme carries no SIWES course now, so no SIWES fee is asked of the student any more." : "The programme carries no SIWES course at the student's level, so no SIWES fee is asked of the student.",
        stands,
        registered || paid ? "" : "A student whose SIWES course lies below their level (after a deferment or a step down) can be included for it by the Academic Office."].filter(Boolean).join(" ") };
  }
  // a registration stands, and the student is not eligible for another reason (not in study, a pass of SIWES …)
  const why = reasonsToSay(reasons).map((r) => REASON_SHORT[r] ?? r.replaceAll("_", " ").toLowerCase()).join(", ");
  return { kind: "info", title: "The student's SIWES registration stands", words: [stands, why ? `Eligibility now reads: ${why}.` : ""].filter(Boolean).join(" ") };
}

/** the reasons that leave a student outside SIWES altogether, as registration.siwes_applies reads them: with none of them, the SIWES
 *  rule binds the student's Second Semester whether or not they can register yet. NOT_IN_STUDY is one (K22: siwes_applies binds only
 *  a student in study, ACTIVE or PROBATION, by the roster's and the eligibility's own test); so is ALREADY_PASSED (a student who passed
 *  SIWES registers the Second Semester as before). V777: and NO_SIWES_COURSE (nothing to pay for). V802: NOT_SIWES_LEVEL in place of
 *  NOT_300_LEVEL (kept for an older answer) */
const OUTSIDE = new Set(["NOT_UNDERGRADUATE", "CCE", "NOT_IN_STUDY", "NOT_SIWES_LEVEL", "NOT_300_LEVEL", "NOT_CONFIGURED", "NO_PERIOD", "ALREADY_PASSED", "NO_SIWES_COURSE"]);

/** V777: whether the student's page is the COURSE shape — a SIWES course among their ordinary courses, the fee paid first */
export function isCourseMode(e: Pick<MySiwes, "mode"> | null | undefined): boolean {
  return e?.mode === "COURSE";
}

/** whether the SIWES rule binds the student's Second Semester: the server's `applies` when it sends it, else read from the reasons
 *  (never for the COURSE shape, whose semester is not SIWES alone) */
export function siwesApplies(e: Pick<MySiwes, "eligible" | "reasons" | "registration" | "applies" | "mode"> | null | undefined): boolean {
  if (!e) return false;
  if (e.mode === "COURSE") return false;
  if (typeof e.applies === "boolean") return e.applies;
  if (e.eligible || e.registration) return true;
  return !(e.reasons ?? []).some((r) => OUTSIDE.has(r));
}

/** V802: the level of the student's SIWES: the level the student's programme takes SIWES at (for their curriculum), the server's
 *  `siwesLevel`; from an older answer, the student's own level where SIWES binds them (a student the rule binds is at that level, by the
 *  rule); null otherwise — never a level made up.
 *  V812: two answers carry a `siwesLevel` that is not the student's. Once a programme has left SIWES with its courses, the server's
 *  `siwesLevel` is the 300 Level it falls back to where no SIWES course is found; so a student whose SIWES registration stands has the level
 *  the registration was made at (`registration.level`, else their own level), and a student whose programme carries no SIWES course at
 *  their level (NO_SIWES_COURSE) and who registered nothing has none: that level may be the fallback, or one below their own */
export function siwesLevelOf(d: Pick<MySiwes, "siwesLevel" | "level" | "eligible" | "reasons" | "registration" | "applies" | "mode"> | null | undefined): number | null {
  if (!d) return null;
  if (d.registration) return d.registration.level ?? d.level ?? null;
  if ((d.reasons ?? []).includes("NO_SIWES_COURSE")) return null;
  if (d.siwesLevel != null) return d.siwesLevel;
  return siwesApplies(d) && d.level != null ? d.level : null;
}

/** the "Level" of the student's SIWES details: the level, a dash for a student whose programme carries no SIWES course at their level
 *  (V812: there is none to name), and for a level the answer does not give, the programme's own */
export function siwesLevelCell(d: Parameters<typeof siwesLevelOf>[0]): string {
  const level = siwesLevelOf(d);
  if (level != null) return `${level} Level`;
  return (d?.reasons ?? []).includes("NO_SIWES_COURSE") ? "—" : "The SIWES level of your programme";
}

/** the desk's "SIWES level" of one student: the level and the semester, or a dash where there is none to name (V812: the answer's
 *  `siwesLevel` is never read where a registration stands or the programme carries no SIWES course at the student's level) */
export function siwesLevelRow(d: Parameters<typeof siwesLevelOf>[0]): string {
  const level = siwesLevelOf(d);
  return level != null ? siwesSlotWords(level) : "—";
}

/** V802: where SIWES binds — "400 Level, Second Semester" (the separator given) — or "Second Semester" alone where the level is not known */
export function siwesSlotWords(level: number | null | undefined, sep = ", "): string {
  return level != null ? `${level} Level${sep}Second Semester` : "Second Semester";
}

/** V802: levels in words, once each and in order — "400 Level", "300 and 400 Level", "300, 400 and 500 Level"; empty with none */
export function levelsWords(levels: (number | null | undefined)[] | null | undefined): string {
  const all = [...new Set((levels ?? []).filter((l): l is number => typeof l === "number"))].sort((a, b) => a - b);
  return all.length ? `${listed(all.map(String))} Level` : "";
}

/** what a SIWES student with ordinary Second Semester courses on the registration does: the student's own drop door takes any course
 *  but the SIWES course; ICT Support and the Academic Office drop them otherwise (a department has no drop door). With the server's word
 *  on the calendar (clearing, K11), only what Course Registration offers now: Remove while add and drop is open, the reset when the reset
 *  door allows it, otherwise the offices */
export function dropOthersWords(courses: string[], clearing?: MySiwes["clearing"]): string {
  const list = courses.join(", ");
  if (!clearing) return `Remove ${list} from your Second Semester registration on Course Registration; if you cannot, ask ICT Support or the Academic Office`;
  const c = siwesClearing({ addDropOpen: clearing.addDropOpen, resetAllowed: clearing.resetAllowed, count: courses.length });
  const one = courses.length === 1;
  if (c.remove) {
    return `Remove ${list} from your Second Semester registration on Course Registration while add and drop is open${c.reset ? ", or reset the registration there" : "; if you cannot, ask the Academic Office or ICT Support"}`;
  }
  if (c.reset) return `Add and drop is not open, so ${list} ${one ? "is" : "are"} not removed one by one: reset your Second Semester registration on Course Registration to clear ${one ? "it" : "them"}`;
  return `Add and drop is not open and your Second Semester registration cannot be reset now: ask the Academic Office or ICT Support to remove ${list}`;
}

/** Course Registration's Second Semester (V752: where the student removes or resets what stands in the SIWES course's way), or — V777 —
 *  the semester a SIWES course is taught in, where it is registered among the student's other courses */
export function courseRegistrationPage(session: string | null | undefined, semester: number | null | undefined = 2): { href: string; label: string } {
  return { href: `/student/register?${session ? `session=${encodeURIComponent(session)}&` : ""}semester=${semester ?? 2}`, label: "Course Registration" };
}

/** whether the student can clear the courses in the way themselves now (Remove or the reset on Course Registration): true from an older
 *  answer that does not say, as before */
export function clearsThemselves(clearing: MySiwes["clearing"]): boolean {
  return !clearing || clearing.addDropOpen === true || clearing.resetAllowed === true;
}

/** a carry-over or deferred course on a SIWES Second Semester: removed through the same drop door, it is owed still */
export function waitsWords(code: string): string {
  return `${code} waits for a later semester: the SIWES semester holds the SIWES course alone.`;
}

/** the entries a carry-over or a deferred course is: removed from the SIWES semester, they wait for a later one */
const WAITING = new Set(["CARRYOVER", "DEFERRED"]);

/** v4-1: what an office's registration table (ICT Support's student profile, the Student edit) says on a DROPPED course of a SIWES
 *  Second Semester in place of Restore — the database refuses every restore there, override or not (support_add_checks' SIWES rule): a
 *  carry-over or deferred course waits for a later semester; any other course is not put back, the SIWES course itself being registered
 *  on the student's SIWES page */
export function siwesDroppedWords(entryType: string | null | undefined): string {
  return WAITING.has(entryType ?? "") ? "Waits for a later semester: the SIWES semester holds the SIWES course alone"
    : "Not restored: the SIWES semester holds the SIWES course alone, registered on the student's SIWES page";
}

/** the courses on a SIWES Second Semester registration that stand in the way of the SIWES course, as the server counts them
 *  (otherCourses): never the student's SIWES course (the one registered, once registered), never a course dropped or withdrawn; the
 *  ordinary courses apart from the carry-overs and deferred courses, which wait for a later semester */
export function siwesInTheWay<T extends { courseCode: string; status: string; entryType: string }>(
  entries: T[] | null | undefined, d: Pick<MySiwes, "course" | "registration" | "otherCourses">,
): { ordinary: T[]; waiting: T[] } {
  const listed = new Set(otherCoursesOf(d));
  const standing = (entries ?? []).filter((e) => e.status !== "DROPPED" && e.status !== "WITHDRAWN" && listed.has(e.courseCode));
  return { ordinary: standing.filter((e) => !WAITING.has(e.entryType)), waiting: standing.filter((e) => WAITING.has(e.entryType)) };
}

/** the note Course Registration shows over a Second Semester the SIWES rule binds, by where the student stands: registered; the SIWES
 *  window not open now (before its first day, or closed: nothing is paid or registered, as the SIWES page says); the fee not yet
 *  published; paid and not registered; not paid */
export function siwesSemesterWords(d: Pick<MySiwes, "course" | "registration" | "paid" | "semesterFees" | "registrationOpen" | "period" | "fee">, session: string,
  today: string = lagosToday()): { title: string; words: string; tone: "info" | "ok" | "bad" } {
  const c = siwesCourseOf(d);
  if (d.registration) {
    return { tone: "ok", title: "Your Second Semester is SIWES (industrial training)",
      words: `Your SIWES course${c ? ` ${c.code}` : ""} is registered; print it on the SIWES page.` };
  }
  const alone = `In ${session} your Second Semester holds the SIWES course${c ? ` ${courseWords(c)}` : ""} alone: no other course and no carry-over.`;
  // the SIWES window as the SIWES page reads it (siwesNext): never "pay and register" while nothing is taken
  if (!d.registrationOpen) {
    const w = d.period ? windowWords(d.period, today) : { step: "CLOSED" as const, title: "SIWES registration is closed" };
    if (w.step === "NOT_OPEN") {
      return { tone: "info", title: w.title, words: `${alone} ${d.paid ? "Your SIWES registration fee is paid: register the course on the SIWES page once registration opens."
        : "Pay the SIWES registration fee and register the course on the SIWES page once registration opens."} The Second Semester school fees are paid as usual.` };
    }
    return { tone: "bad", title: w.title, words: `${alone} ${d.paid ? "Your SIWES registration fee is paid, but no SIWES course is registered now"
      : "No SIWES payment is taken and no SIWES course is registered now"}; ask the Academic Office.` };
  }
  if (!d.paid && d.fee?.state !== "PUBLISHED") {
    return { tone: "info", title: "Your Second Semester is SIWES (industrial training)",
      words: `${alone} The Bursary has not published the SIWES registration fee yet; pay it and register the course on the SIWES page once it does. The Second Semester school fees are paid as usual.` };
  }
  // K10: the SIWES course is registered only once the Second Semester school fees are cleared
  if (d.paid && schoolFeesOwed(d)) {
    return { tone: "info", title: "Pay the Second Semester school fees, then register your SIWES course",
      words: `Your SIWES registration fee is paid. ${sentence(schoolFeesWords(d, session))}; pay them on ${FEES_PAGE.label}, then register your SIWES course${c ? ` ${courseWords(c)}` : ""} on the SIWES page. In ${session} it is the only course of your Second Semester, with no carry-over.` };
  }
  if (d.paid) {
    return { tone: "info", title: "Your SIWES registration fee is paid",
      words: `Register your SIWES course${c ? ` ${courseWords(c)}` : ""} on the SIWES page: in ${session} it is the only course of your Second Semester, with no carry-over. The Second Semester school fees are paid as usual.` };
  }
  return { tone: "info", title: "Your Second Semester is SIWES (industrial training)",
    words: `In ${session} you register the SIWES course${c ? ` ${courseWords(c)}` : ""} alone in the Second Semester: no other course and no carry-over. Pay the SIWES registration fee and register the course on the SIWES page; the Second Semester school fees are paid as usual.` };
}

/** what an office's course menu says of a SIWES-bound Second Semester (window.siwes) in place of Add: the database refuses every add
 *  there, override or not (support_add_checks' SIWES rule) — the SIWES course is the student's to register on the SIWES page */
export const SIWES_OFFICE_ADD_WORDS = "Registered on the student's SIWES page once its fee is paid";
export const SIWES_OFFICE_NO_ADD = "The Second Semester is the student's SIWES semester: no course is added here, by override or otherwise. The SIWES course is registered on the student's SIWES page once its fee is paid.";

/** K11: what the reset does in a SIWES Second Semester (registration.student_reset while registration.siwes_sheds holds) */
export const SIWES_RESET_WORDS = "Clear this semester's registration at once: the courses, carry-overs and deferred courses are cleared; carry-overs and deferred courses wait for a later semester. Your results, payments and earlier semesters are not touched.";

/** K11: how the courses in the way of the SIWES course leave the Second Semester, by what the registration view allows: Remove (the
 *  student's drop door) only while add and drop is open; the reset when reset.allowed (reset_refusal alone, as the reset door judges
 *  it); otherwise the Academic Office or ICT Support, whose drop takes any course but the SIWES course there (K12) */
export function siwesClearing(o: { addDropOpen?: boolean | null; resetAllowed?: boolean | null; count: number }): { remove: boolean; reset: boolean; words: string } {
  if (o.count <= 0) return { remove: false, reset: false, words: "" };
  const remove = o.addDropOpen === true;
  const reset = o.resetAllowed === true;
  const them = o.count === 1 ? "it" : "them";
  const words = remove && reset ? `Remove ${them} below while add and drop is open, or reset the registration below.`
    : remove ? `Remove ${them} below while add and drop is open; if you cannot, ask the Academic Office or ICT Support.`
    : reset ? `Add and drop is not open, so ${them === "it" ? "it is" : "they are"} not removed one by one: reset the registration below to clear ${them}.`
    : `Add and drop is not open and the registration cannot be reset now: ask the Academic Office or ICT Support to remove ${them}.`;
  return { remove, reset, words };
}

/** a Second Semester registration of this session is the student's SIWES registration (V752's shape: a COURSE-shape SIWES course is
 *  an ordinary course of an ordinary registration, which prints as one) */
export function isSiwesRegistration(e: Pick<MySiwes, "session" | "registration"> | null | undefined, session: string, semester: number): boolean {
  return !!e && semester === 2 && e.session === session && !!e.registration;
}

// ── V777: the COURSE shape — a SIWES course among the student's ordinary courses ───────────────────────────────────────────────

/** "A", "A and B", "A, B and C" */
function listed(words: string[]): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

const isAre = (n: number) => (n === 1 ? "is" : "are");

/** the SIWES courses the fee is asked for: the student's own, never one already passed */
export function ownCourses(d: Pick<MySiwes, "courses"> | null | undefined): SiwesOwnCourse[] {
  return (d?.courses ?? []).filter((c) => !!c && !!c.code && c.passed !== true);
}

/** those already on a registration of the session (held, as the server says) and those still to register */
export function heldCourses(d: Pick<MySiwes, "courses"> | null | undefined): SiwesOwnCourse[] {
  return ownCourses(d).filter((c) => c.held === true);
}
export function coursesToRegister(d: Pick<MySiwes, "courses"> | null | undefined): SiwesOwnCourse[] {
  return ownCourses(d).filter((c) => c.held !== true);
}

/** where a held SIWES course stands on the registration that holds it, as the student reads it: UNSENT (the registration is a draft, or
 *  was returned to them: the course is on it, not submitted), AWAITING (submitted, waiting for approval), REGISTERED (approved or
 *  locked — and an older answer that does not say, read as before) */
export type HeldStanding = "UNSENT" | "AWAITING" | "REGISTERED";
export function heldStanding(c: Pick<SiwesOwnCourse, "registrationStatus">): HeldStanding {
  const s = c.registrationStatus;
  return s === "DRAFT" || s === "RETURNED" ? "UNSENT" : s === "SUBMITTED" ? "AWAITING" : "REGISTERED";
}

/** the held SIWES courses of the student that stand in the given way on their registration */
export function heldAs(d: Pick<MySiwes, "courses"> | null | undefined, standing: HeldStanding): SiwesOwnCourse[] {
  return heldCourses(d).filter((c) => heldStanding(c) === standing);
}

/** the held courses in words, each group by where it stands: "ZZG 301 (...) is already on your registration; ZZG 312 (...) is on your
 *  registration, not yet submitted" — registered ones first, then those waiting for approval, then those not submitted */
function heldClause(held: SiwesOwnCourse[]): string {
  const by = (s: HeldStanding) => held.filter((c) => heldStanding(c) === s);
  const done = by("REGISTERED"), waiting = by("AWAITING"), unsent = by("UNSENT");
  return [
    done.length ? `${ownCourseList(done)} ${isAre(done.length)} already on your registration` : "",
    waiting.length ? `${ownCourseList(waiting)} ${isAre(waiting.length)} on your registration, waiting for approval` : "",
    unsent.length ? `${ownCourseList(unsent)} ${isAre(unsent.length)} on your registration, not yet submitted` : "",
  ].filter(Boolean).join("; ");
}

/** where a SIWES course is taught, from its own level and semester: "300 Level, First Semester" (either half alone from an answer
 *  short of the other; empty with neither) */
export function courseWhere(c: Pick<SiwesOwnCourse, "level" | "semester">, sep = ", "): string {
  const semester = c.semester != null ? semesterWords(String(c.semester)) : "";
  return [c.level != null ? `${c.level} Level` : "", semester].filter(Boolean).join(sep);
}

/** the courses for a sentence, each with where it is taught: "ZZG 311 (300 Level, First Semester) and ZZG 312 (300 Level, Second Semester)".
 *  The code is shown without its curriculum mark ("MAC 399 BMAS" reads "MAC 399", as everywhere else); the key stays the raw code */
export function ownCourseList(cs: SiwesOwnCourse[]): string {
  return listed(cs.map((c) => { const w = courseWhere(c); return `${shownCode(c.code)}${w ? ` (${w})` : ""}`; }));
}

/** a course of the student's as a line: "ZZG 301 — SIWES (6 units) · 300 Level · First Semester" */
export function ownCourseLine(c: SiwesOwnCourse): string {
  return [courseWords({ code: shownCode(c.code), title: c.title ?? null, units: c.units ?? null }), courseWhere(c, " · ")].filter(Boolean).join(" · ");
}

/** why a SIWES course is the student's, in their words (registration.siwes_reach's `why`); V802: DEFERRED and ALLOWED */
export const OWN_COURSE_WHY: Record<string, string> = {
  HELD: "On your registration",
  CARRYOVER: "Owed: a carry-over",
  STRUCTURE: "In your programme's structure at your level",
  DEFERRED: "Set aside by your deferment",
  ALLOWED: "Included by the Academic Office",
};

/** the words of why a course not yet on the student's registration is theirs; nothing for a held course (where it stands is said
 *  instead), an answer that does not say, or a why not known here (never the code itself) */
export function ownCourseWhy(c: Pick<SiwesOwnCourse, "why" | "held">): string {
  if (c.held === true || !c.why || c.why === "HELD") return "";
  return OWN_COURSE_WHY[c.why] ?? "";
}

/** the semesters the courses are taught in, once each, in order: where the student registers them on Course Registration */
export function courseSemesters(cs: SiwesOwnCourse[]): number[] {
  return [...new Set(cs.map((c) => c.semester).filter((s): s is number => typeof s === "number"))].sort((a, b) => a - b);
}

// V777: a SIWES course on Course Registration's menu (or the search) locked while its fee is unpaid, as the GST fee locks a GST/EPS course

/** what holds a SIWES course on the form: the fee unpaid, the fee not yet published, or a course that is not open to the student */
export type SiwesLockKind = "UNPAID" | "FEE_NOT_SET" | "NOT_IN_REACH";

/** the kind of hold a SIWES course's gate words name, by the code the database's message begins with (never shown to the student);
 *  words with none known are the fee's: it is what holds a SIWES course */
export function siwesLockKind(gate: string | null | undefined): SiwesLockKind {
  const code = (gate ?? "").split(":")[0].trim();
  return code === "SIWES_FEE_NOT_SET" ? "FEE_NOT_SET" : code === "SIWES_NOT_IN_REACH" ? "NOT_IN_REACH" : "UNPAID";
}

/** the pill on a locked row, and the hint over it */
export const SIWES_LOCK_PILL: Record<SiwesLockKind, string> = { UNPAID: "SIWES fee required", FEE_NOT_SET: "SIWES fee not published", NOT_IN_REACH: "Not open to you" };
export const SIWES_LOCK_TITLE: Record<SiwesLockKind, string> = {
  UNPAID: "Locked until the SIWES fee is paid",
  FEE_NOT_SET: "Locked until the Bursary publishes the SIWES fee and it is paid",
  NOT_IN_REACH: "Your programme carries no SIWES course at your level; ask the Academic Office",
};

/** the notes over the form for the SIWES courses it locks — one for each kind of hold, the fee unpaid first — saying what is done:
 *  pay the SIWES fee (once a session, whichever SIWES course), then register the course; or wait for the Bursary to publish it. The
 *  amount is named only when the answer has it (a published fee). The codes are shown without a curriculum mark. `shut`: the words of
 *  siwesPayShutWords, when the fee cannot be paid now (the SIWES window is not open): the note then offers no payment and says when */
export function siwesLockNotes(locked: { code: string; gate?: string | null }[], session: string, fee?: Money, shut?: string | null): { kind: "bad" | "info"; title: string; words: string; pay: boolean }[] {
  const by = (k: SiwesLockKind) => [...new Set(locked.filter((l) => siwesLockKind(l.gate) === k).map((l) => shownCode(l.code)))];
  const out: { kind: "bad" | "info"; title: string; words: string; pay: boolean }[] = [];
  const amount = num(fee) > 0 ? ` of ${naira(fee)}` : "";
  const unpaid = by("UNPAID");
  if (unpaid.length && shut) {
    out.push({ kind: "bad", pay: false, title: "SIWES fee required",
      words: `${listed(unpaid)} ${unpaid.length === 1 ? "carries" : "carry"} the SIWES registration fee${amount} for ${session}, paid once a session before ${unpaid.length === 1 ? "it is" : "they are"} registered. ${shut}` });
  } else if (unpaid.length) {
    out.push({ kind: "bad", pay: true, title: "SIWES fee required",
      words: `Pay the SIWES registration fee${amount} for ${session} to register ${listed(unpaid)}. It is paid once a session, whichever SIWES course you register: pay it on the SIWES page, then register the course here.` });
  }
  const unset = by("FEE_NOT_SET");
  if (unset.length) {
    out.push({ kind: "info", pay: false, title: "SIWES fee not published yet",
      words: `The Bursary has not published the SIWES registration fee for ${session}; ${listed(unset)} ${isAre(unset.length)} registered once it is published and paid.` });
  }
  const noReach = by("NOT_IN_REACH");
  if (noReach.length) {
    out.push({ kind: "info", pay: false, title: "SIWES course not open to you",
      words: `${listed(noReach)} ${noReach.length === 1 ? "is a SIWES course" : "are SIWES courses"}, but your programme carries no SIWES course at your level, so the fee cannot be paid for ${noReach.length === 1 ? "it" : "them"}: ask the Academic Office.` });
  }
  return out;
}

/** a SIWES course already on the student's registration with the fee unpaid (registered before every SIWES course carried it): the
 *  words of the note over the form, with the courses named. `shut`: the words of siwesPayShutWords, when the fee cannot be paid now
 *  (the SIWES window is not open) — in place of "you have to pay it now, on the SIWES page" */
export function siwesUnpaidRegisteredWords(codes: string[], session: string, fee?: Money, shut?: string | null): string {
  const amount = num(fee) > 0 ? ` of ${naira(fee)}` : "";
  return `${listed(codes)} ${isAre(codes.length)} on your registration, but the SIWES registration fee${amount} for ${session} is not paid. You registered ${codes.length === 1 ? "it" : "them"} before every SIWES course carried the fee; `
    + (shut ? `it is asked of every student who registers one, once a session. ${shut}` : "it is asked of every student who registers one, once a session, so you have to pay it now, on the SIWES page.");
}

/** where the student registers a SIWES course now the fee is paid: Course Registration of the semester it is taught in, one link for each semester */
export function registerLinks(d: Pick<MySiwes, "session" | "courses">): { href: string; label: string }[] {
  const semesters = courseSemesters(coursesToRegister(d));
  if (!semesters.length) return [];
  return semesters.map((s) => ({ href: courseRegistrationPage(d.session, s).href,
    label: semesters.length > 1 ? `Course Registration, ${semesterWords(String(s))}` : "Course Registration" }));
}

/** where the student submits the registration that holds a SIWES course only as a draft (or returned to them): Course Registration of
 *  the semester the course is taught in, one link for each semester — leaving out a semester registerLinks already links to */
export function submitLinks(d: Pick<MySiwes, "session" | "courses">): { href: string; label: string }[] {
  const semesters = courseSemesters(heldAs(d, "UNSENT"));
  const already = new Set(registerLinks(d).map((l) => l.href));
  const links = semesters.map((s) => ({ href: courseRegistrationPage(d.session, s).href,
    label: semesters.length > 1 ? `Course Registration, ${semesterWords(String(s))}` : "Course Registration" }));
  return links.filter((l) => !already.has(l.href));
}

export const PERIOD_WORD: Record<string, [string, "grey" | "info" | "ok" | "bad" | "warn"]> = {
  DRAFT: ["Draft", "grey"],
  OPEN: ["Open", "ok"],
  CLOSED: ["Closed", "bad"],
};

export function periodWords(p: Pick<SiwesPeriod, "state"> | null | undefined, openNow?: boolean): [string, "grey" | "info" | "ok" | "bad" | "warn"] {
  if (!p) return ["Not set", "grey"];
  if (p.state === "OPEN" && openNow === false) return ["Open — outside its dates", "warn"];
  return PERIOD_WORD[p.state] ?? [p.state, "grey"];
}

/** whether the period holds the programmes listed on the desk to SIWES alone in their Second Semester (V802: at the level each takes
 *  SIWES): only a period that has been opened (registration.siwes_applies reads no draft, and none that is not set) */
export function periodHolds(p: Pick<SiwesPeriod, "state"> | null | undefined): boolean {
  return !!p && p.state !== "DRAFT";
}

/** V802: the semester the listed programmes are held to, by the levels the period says they take SIWES at: one level, "400 Level ·
 *  Second Semester of the programmes below"; several or none known, each programme at its own level */
function heldWhereWords(levels: number[] | null | undefined): string {
  const all = [...new Set(levels ?? [])];
  if (all.length === 1) return `${all[0]} Level · Second Semester of the programmes below`;
  const lw = levelsWords(all);
  return `Second Semester of the programmes below, each at the level it takes SIWES${lw ? ` (${lw})` : ""}`;
}

/** the desk's first panel's row on what the listed programmes are held to: said as a fact only once the period is opened; while it is a
 *  draft (or not set) nobody is held, and the students of those programmes pay and register as every other student does. V802: the
 *  level is each programme's (the period's `levels`), never 300 made up */
export function heldToSiwesRow(p: Pick<SiwesPeriod, "state" | "levels"> | null | undefined): [string, string] {
  const where = heldWhereWords(p?.levels);
  return periodHolds(p)
    ? ["Held to SIWES alone", where]
    : ["Held to SIWES alone", `Nobody yet: once the period is opened, the ${where}. Until then their students pay the SIWES fee and register the course on Course Registration, like every other student.`];
}

/** the question asked before a programme is taken out of SIWES for a session: what it ends is said only where it is in force. V802:
 *  `levels`, the levels the programme takes SIWES at (programmeLevels); with none known, its students at that level. V812: it takes the
 *  programme out of the session's binding alone — a SIWES course of the programme stays a SIWES course, and its students still pay the
 *  fee when they register it (only End SIWES stops that); the door is refused while a student has paid or registered, and End SIWES is
 *  the way then */
export function removeProgrammeWords(name: string, code: string, session: string, p: Pick<SiwesPeriod, "state"> | null | undefined, levels?: number[] | null): string {
  const fee = "they register the Second Semester as before. A SIWES course of the programme stays a SIWES course, so its students still pay the SIWES fee when they register it. "
    + "This is refused while any of its students has paid or registered: End SIWES, on the programme's row, then takes the programme out of SIWES with its courses, and what stands is kept.";
  const lw = levelsWords(levels);
  const who = lw ? `Its ${lw} students` : "Its students at the level it takes SIWES";
  return `Take ${name} (${code}) out of SIWES for ${session}? `
    + (periodHolds(p) ? `${who} are then no longer held to the SIWES course alone: ${fee}` : `${who} will not be held to the SIWES course alone when the period is opened: ${fee}`);
}

/** whether the desk shows its Unpaid courses tab: the list was read, or its read failed for a reason other than a refusal (403: the
 *  acting office does not read it, so the tab is not theirs) — a failed read keeps the tab, to say so, never a silent landing elsewhere */
export function unpaidTabShown(unpaid: unknown[] | null | undefined, problem: { status?: number } | null | undefined): boolean {
  return !!unpaid || (!!problem && problem.status !== 403);
}

/** "1 December 2026", or a dash */
export function dateWord(iso: string | null | undefined): string {
  return iso ? dayWord(iso) : "—";
}

/** "1 January 2027 – 30 June 2027 (6 months)": the training period of the session */
export function trainingWords(p: Pick<SiwesPeriod, "trainingStarts" | "trainingEnds" | "durationMonths"> | null | undefined): string {
  if (!p) return "Not yet dated";
  const months = p.durationMonths ? ` (${p.durationMonths} month${p.durationMonths === 1 ? "" : "s"})` : "";
  if (!p.trainingStarts && !p.trainingEnds) return months ? `Not yet dated${months}` : "Not yet dated";
  return `${dateWord(p.trainingStarts)} – ${dateWord(p.trainingEnds)}${months}`;
}

export function courseWords(c: SiwesCourse | null | undefined): string {
  if (!c) return "Not set";
  return `${c.code}${c.title ? ` — ${c.title}` : ""}${c.units != null ? ` (${c.units} unit${c.units === 1 ? "" : "s"})` : ""}`;
}

/** today's calendar date in Lagos, the day the University's dates are read on */
export function lagosToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export type SiwesStep =
  | "NO_PERIOD" | "NOT_ELIGIBLE" | "FEE_NOT_SET" | "NOT_OPEN" | "CLOSED" | "PAY" | "PAY_REFERENCE"
  | "PAID_NOT_ELIGIBLE" | "PAID_CLOSED" | "DROP_OTHERS" | "PAY_SCHOOL_FEES" | "REGISTER" | "REGISTERED" | "ELSEWHERE" | "UNDONE"
  // V777 (the COURSE shape): a SIWES course already on the student's registration with its fee unpaid — they pay it now; the fee paid,
  // the course to register on Course Registration; the fee paid and the course on a registration not yet submitted (SUBMIT_REGISTRATION)
  // or submitted and waiting for approval (AWAITING_APPROVAL)
  | "PAY_HELD" | "REGISTER_COURSE" | "SUBMIT_REGISTRATION" | "AWAITING_APPROVAL"
  // V812: the student paid the SIWES fee and registered nothing, and their programme has left SIWES (no SIWES course now): nothing more is asked
  | "PAID_NO_COURSE";

/** a SIWES registration that no longer stands: its SIWES course dropped or withdrawn (an office undid it) */
const UNDONE = new Set(["DROPPED", "WITHDRAWN"]);

/** the sessions of the student's SIWES other than the one shown — a payment that settled the fee or a SIWES registration that stands in
 *  it — newest first, as GET /me/siwes lists them (history). A session whose SIWES was wholly undone (its registration dropped and no
 *  payment standing) is not the student's SIWES (v4-4) */
export function siwesElsewhere(d: Pick<MySiwes, "session" | "history"> | null | undefined): SiwesHistoryRow[] {
  return (d?.history ?? []).filter((h) => !!h && h.session !== d?.session && (!!h.paid || (!!h.registration && !UNDONE.has(h.registration.status ?? ""))))
    .sort((a, b) => (a.session < b.session ? 1 : a.session > b.session ? -1 : 0));
}

/** K30: the session shown, when its SIWES of the student's was wholly undone: its SIWES registration dropped or withdrawn by an office and
 *  no SIWES payment of theirs standing for it (history, as GET /me/siwes lists it); null otherwise */
export function siwesUndone(d: Pick<MySiwes, "session" | "history" | "paid" | "registration"> | null | undefined): SiwesHistoryRow | null {
  if (!d || d.paid || d.registration) return null;
  return (d.history ?? []).find((h) => !!h && h.session === d.session && !h.paid && !!h.registration && UNDONE.has(h.registration.status ?? "")) ?? null;
}

/** whether the dashboard shows the SIWES card: SIWES binds the student's Second Semester of the session, or they have paid or registered
 *  it — never for a student SIWES no longer binds (a past registrant, whose menu still carries the SIWES page), nor for a draft period */
export function siwesCardShown(d: MySiwes | null | undefined): boolean {
  // V777: and while a SIWES course is theirs to pay for (mode COURSE): the fee is asked before it is registered
  return !!d && (isCourseMode(d) || siwesApplies(d) || !!d.paid || !!d.registration);
}

/** the dashboard card's heading: SIWES, the session, and the level and semester the student's SIWES is registered in. The COURSE shape has
 *  no SIWES semester of its own, and (V812) a student whose programme has left SIWES (PAID_NO_COURSE) has no SIWES level or semester at
 *  all: the heading names the session alone, never "Second Semester" or a level of a SIWES they no longer have */
export function siwesCardHeading(d: MySiwes, step: SiwesStep): string {
  const head = `SIWES${d.session ? ` ${d.session}` : ""}`;
  return isCourseMode(d) || step === "PAID_NO_COURSE" ? head : `${head} · ${siwesSlotWords(siwesLevelOf(d))}`;
}

/** V777: the COURSE shape's tiles — the session and where its courses are taught, the student, the fee, the courses: the training
 *  dates and registration window are the SIWES semester's (the programmes SIWES binds), never theirs */
function courseTiles(d: MySiwes): [string, string, string][] {
  const s = d.session ?? "this session";
  const own = ownCourses(d);
  const held = heldCourses(d);
  const toRegister = coursesToRegister(d);
  const where = [...new Set(own.map((c) => courseWhere(c, " · ")).filter(Boolean))];
  const published = d.fee?.state === "PUBLISHED";
  return [
    ["SIWES session", s, where.length === 1 ? where[0] : where.length ? `${own.length} courses` : "Every SIWES course is charged"],
    // a course only on a draft (or returned) registration is not registered: it is on the registration, not submitted
    ["You", held.length && !toRegister.length
      ? (held.some((c) => heldStanding(c) === "UNSENT") ? "Not submitted" : held.some((c) => heldStanding(c) === "AWAITING") ? "Awaiting approval" : "Registered")
      : "Eligible", d.programme?.name ?? ""],
    ["SIWES fee", d.paid ? "Paid" : published ? naira(d.fee?.amount) : "—",
      d.paid ? `${naira(d.paid.amount)} · ${dateWord(d.paid.at)}` : published ? "Not paid" : "Not published yet"],
    ["SIWES courses", String(own.length), own.map((c) => shownCode(c.code)).join(", ") || "—"],
  ];
}

/** the SIWES page's tiles — [label, value, sub] — by where the student stands (v4-2). On ELSEWHERE, the student's own SIWES sessions and
 *  nothing owed for the session shown: never this session's fee or training as theirs. A student SIWES does not bind this session, who
 *  has paid and registered nothing in it, owes nothing for it (a draft period binds nobody). V802: the level is the one the student's
 *  programme takes SIWES at (siwesLevelOf), the Second Semester alone where it is not known */
export function siwesTiles(d: MySiwes, step: SiwesStep): [string, string, string][] {
  const s = d.session ?? "this session";
  if (isCourseMode(d)) return courseTiles(d);
  const slot = siwesSlotWords(siwesLevelOf(d), " · ");
  // V812: the programme has left SIWES: no training, no level, no deadline of theirs — what they paid, and that nothing more is asked
  if (step === "PAID_NO_COURSE") {
    return [
      ["SIWES session", d.session ?? "—", d.programme?.name ?? ""],
      ["You", "No SIWES fee asked", "Your programme carries no SIWES course now"],
      ["SIWES fee", "Paid", d.paid ? `${naira(d.paid.amount)} · ${dateWord(d.paid.at)}` : ""],
    ];
  }
  if (step === "ELSEWHERE") {
    return [
      ["Your SIWES", siwesElsewhere(d).map((h) => h.session).join(", ") || "—", slot],
      ["You", "Not this session", `SIWES is not part of your ${s} registration`],
      ["SIWES fee", "Nothing owed", `for ${s}`],
    ];
  }
  const owes = !!d.paid || !!d.registration || siwesApplies(d);
  const months = d.period?.durationMonths;
  return [
    ["SIWES session", d.session ?? "—", slot],
    ["You", d.registration ? "Registered" : step === "UNDONE" ? "SIWES undone" : d.eligible ? "Eligible" : d.paid ? "Paid" : "Not eligible",
      d.eligible || d.registration ? (d.programme?.name ?? "") : reasonWords(d.reasons, d.siwesLevel)[0] ?? ""],
    ["SIWES fee", d.paid ? "Paid" : !owes ? "Nothing owed" : d.fee?.state === "PUBLISHED" ? naira(d.fee.amount) : "—",
      d.paid ? `${naira(d.paid.amount)} · ${dateWord(d.paid.at)}` : !owes ? ((d.reasons ?? []).includes("NO_PERIOD") ? `No SIWES registration is open for ${s}` : `SIWES is not yours in ${s}`)
        : d.fee?.state === "PUBLISHED" ? "Not paid" : "Not published yet"],
    ["Training", months ? `${months} month${months === 1 ? "" : "s"}` : "—", trainingWords(d.period)],
  ];
}

export interface SiwesNext {
  step: SiwesStep;
  title: string;
  words: string;
  tone: "info" | "ok" | "bad";
  /** the student may draw (or pay) the SIWES fee reference now */
  pay: boolean;
  /** the student may register the SIWES course now */
  register: boolean;
  /** a portal payment with a receipt on /student/receipt */
  receipt: boolean;
  /** the SIWES course registration form may be printed */
  print: boolean;
  /** the page the step is taken on, when it is not the SIWES page (the school fees: Fees & payments) */
  link: { href: string; label: string } | null;
}

/** the window's words when registration is not open now: before it opens, the day it opens; otherwise closed */
function windowWords(p: SiwesPeriod, today: string): { step: "NOT_OPEN" | "CLOSED"; title: string } {
  const opens = p.registrationOpens?.slice(0, 10);
  if (p.state !== "CLOSED" && opens && today < opens) return { step: "NOT_OPEN", title: `SIWES registration opens on ${dayWord(opens)}` };
  if (p.state === "DRAFT") return { step: "NOT_OPEN", title: "SIWES registration has not opened yet" };
  return { step: "CLOSED", title: "SIWES registration is closed" };
}

/** V777: a student SIWES binds (mode SEMESTER) whose First or Third Semester form holds a SIWES course while the SIWES window is not
 *  open: the server says the fee cannot be paid now (canPay false, the fee published and unpaid), though the form locks the course on
 *  the fee. The words say so — when SIWES registration opens, the fee is paid then; closed, the Academic Office — and null when the
 *  fee can be paid (or nothing says it cannot): the form then links to the SIWES page as ever */
export function siwesPayShutWords(d: Pick<MySiwes, "mode" | "canPay" | "fee" | "paid" | "registrationOpen" | "period"> | null | undefined, today: string = lagosToday()): string | null {
  if (!d || isCourseMode(d) || d.canPay !== false || d.registrationOpen !== false || d.paid || d.fee?.state !== "PUBLISHED") return null;
  const w = d.period ? windowWords(d.period, today) : { step: "CLOSED" as const, title: "SIWES registration is closed" };
  return w.step === "NOT_OPEN"
    ? `${w.title}: the SIWES registration fee cannot be paid before then. Pay it once SIWES registration opens, then register the course here.`
    : `${w.title}, so the SIWES registration fee cannot be paid now: ask the Academic Office.`;
}

/** V777: the next step of a student whose SIWES course is among their ordinary courses (mode COURSE): pay the fee — a student who holds
 *  an unpaid SIWES course from before the rule is told so, and that they pay it now — then register the course on Course Registration
 *  (never here: the SIWES page registers only the SIWES semester's course). No other course is "in the way" of it, and no school fees
 *  hold it here: Course Registration judges its own. The server's `registrationOpen` is the fee's being published; nothing is taken
 *  before it is */
function courseNext(d: MySiwes): SiwesNext {
  const base = { pay: false, register: false, receipt: false, print: false, link: null };
  const session = d.session ?? "the session";
  const portalPaid = !!d.paid && d.paid.source !== "OLD_PORTAL" && !!d.paid.reference;
  const fee = d.fee && d.fee.state === "PUBLISHED" ? d.fee.amount : null;
  const held = heldCourses(d);
  const toRegister = coursesToRegister(d);
  const codes = (cs: SiwesOwnCourse[]) => listed(cs.map((c) => shownCode(c.code))) || "your SIWES course";
  const toRegisterWords = ownCourseList(toRegister) || "your SIWES course";
  const toRegisterIs = isAre(toRegister.length || 1);
  const unsent = held.filter((c) => heldStanding(c) === "UNSENT");
  const awaiting = held.filter((c) => heldStanding(c) === "AWAITING");
  if (d.paid) {
    if (!toRegister.length && held.length) {
      // a course on a registration that is only a draft (or was returned) is not registered: submit the registration; one on a submitted
      // registration waits for its approval; only one on an approved registration is registered
      if (unsent.length) {
        return { ...base, step: "SUBMIT_REGISTRATION", tone: "info", receipt: portalPaid, link: courseRegistrationPage(d.session, courseSemesters(unsent)[0] ?? 2),
          title: `Submit your registration to register ${codes(unsent)}`,
          words: `The SIWES registration fee for ${session} is paid. ${sentence(heldClause(held))}: a SIWES course is registered only once the registration that holds it is submitted and approved. `
            + "Submit your registration on Course Registration." };
      }
      if (awaiting.length) {
        return { ...base, step: "AWAITING_APPROVAL", tone: "info", receipt: portalPaid, title: `${codes(awaiting)} ${isAre(awaiting.length)} waiting for approval`,
          words: `The SIWES registration fee for ${session} is paid. ${sentence(heldClause(held))}: a SIWES course is registered once the registration that holds it is approved.` };
      }
      return { ...base, step: "REGISTERED", tone: "ok", receipt: portalPaid, title: "SIWES course registered",
        words: `${codes(held)} ${isAre(held.length)} on your registration for ${session}, and the SIWES registration fee is paid.` };
    }
    return { ...base, step: "REGISTER_COURSE", tone: "info", receipt: portalPaid, link: courseRegistrationPage(d.session, courseSemesters(toRegister)[0] ?? 2),
      title: `Fee paid: register ${codes(toRegister)} on Course Registration`,
      words: `Your SIWES registration fee for ${session} is paid: it covers every SIWES course you register in the session. Register ${toRegisterWords} on Course Registration`
        + `${held.length ? `; ${heldClause(held)}` : ""}. Paying does not register it.${unsent.length ? " A course is registered only once the registration that holds it is submitted." : ""}` };
  }
  if (fee == null) {
    return { ...base, step: "FEE_NOT_SET", tone: "info", title: "The SIWES registration fee is not published yet",
      words: held.length
        ? `${ownCourseList(held)} ${isAre(held.length)} on your registration. The Bursary publishes the SIWES registration fee; you pay it here once it does.`
        : `The Bursary publishes the SIWES registration fee; ${toRegisterWords} ${toRegisterIs} registered only once it is published and paid.` };
  }
  const pay = d.canPay !== false;
  if (d.openReference) {
    return { ...base, step: "PAY_REFERENCE", tone: "info", pay, title: `Pay ${naira(d.openReference.amount)} to register ${codes(toRegister.length ? toRegister : held)}`,
      words: `Pay the SIWES registration fee against reference ${d.openReference.reference}${held.length && !toRegister.length ? "." : `, then register ${toRegisterWords} on Course Registration.`}` };
  }
  if (held.length) {
    return { ...base, step: "PAY_HELD", tone: "bad", pay, title: `Pay the SIWES registration fee of ${naira(fee)}`,
      words: `You registered ${ownCourseList(held)} for ${session} before every SIWES course carried the SIWES registration fee. It is asked of every student who registers one, once a session, `
        + `so you have to pay it now${toRegister.length ? `; then register ${ownCourseList(toRegister)} on Course Registration` : ""}.` };
  }
  return { ...base, step: "PAY", tone: "info", pay, title: `Pay the SIWES registration fee of ${naira(fee)}`,
    words: `Every SIWES course carries the fee, paid once a session. Pay it, then register ${toRegisterWords} on Course Registration.` };
}

/** the student's next step on the SIWES page and card, from the server's answer: never more than the server allows */
export function siwesNext(d: MySiwes, today: string = lagosToday()): SiwesNext {
  if (isCourseMode(d)) return courseNext(d);
  const base = { pay: false, register: false, receipt: false, print: false, link: null };
  const portalPaid = !!d.paid && d.paid.source !== "OLD_PORTAL" && !!d.paid.reference;
  const fee = d.fee && d.fee.state === "PUBLISHED" ? d.fee.amount : null;
  // once registered, the course registered (K7), never a course the programme was mapped to since
  const course = siwesCourseOf(d)?.code ?? "your SIWES course";
  if (d.registration) {
    const approved = ["APPROVED", "LOCKED"].includes(d.registration.status);
    return {
      ...base, step: "REGISTERED", tone: "ok", receipt: portalPaid, print: approved,
      title: "SIWES course registered",
      words: `${course} is your Second Semester registration for ${d.session ?? "the session"}${approved ? "" : ` (${d.registration.status.toLowerCase()})`}. Training: ${trainingWords(d.period)}.`,
    };
  }
  // SIWES does not bind the session shown, and the student's SIWES is in another: that session's SIWES is theirs, never "not eligible"
  const elsewhere = siwesElsewhere(d);
  if (!d.paid && !siwesApplies(d) && elsewhere.length) {
    const sessions = elsewhere.map((h) => h.session).join(", ");
    return { ...base, step: "ELSEWHERE", tone: "info", title: `Your SIWES is in ${sessions}`,
      words: `SIWES is not part of your registration for ${d.session ?? "this session"}. Your SIWES of ${sessions} — its payment and its registration — is listed below.` };
  }
  // K30: the session's SIWES wholly undone (its course dropped by an office, no SIWES payment of the student's standing for it) and SIWES
  // binding the student no more: said plainly, never "not in SIWES registration" — the menu no longer carries the page; a payment's link
  // on Fees & payments still leads here
  const undone = siwesUndone(d);
  if (!d.paid && !siwesApplies(d) && undone) {
    return { ...base, step: "UNDONE", tone: "info", title: `Your SIWES of ${undone.session} was undone`,
      words: `Your SIWES course${undone.registration?.courseCode ? ` ${undone.registration.courseCode}` : ""} of ${undone.session} was dropped by the Academic Office or ICT Support, `
        + `and no SIWES payment of yours stands for the session. SIWES is not part of your registration for ${undone.session}. If you believe this is wrong, ask your department or the Academic Office.` };
  }
  // V777: a student whose programme carries no SIWES course at their level, and who holds or owes none, has nothing to pay for, whatever
  // the period says: told the one reason that stands, never "not set for this session"
  if (!d.paid && (d.reasons ?? []).includes("NO_SIWES_COURSE")) {
    return { ...base, step: "NOT_ELIGIBLE", tone: "info", title: "No SIWES fee is asked of you", words: reasonWords(d.reasons, d.siwesLevel).join(" ") };
  }
  // V812: the same student who has paid — their programme left SIWES with its courses: the payment is kept, nothing more is asked, the
  // courses are registered like any other (never "you cannot register now: ask the Academic Office"). No link and no button to register
  // anything: the answer cannot tell a student who registered nothing from one whose course is on Course Registration already
  if (paidNoSiwesCourse(d)) {
    const w = paidNoCourseWords("student");
    return { ...base, step: "PAID_NO_COURSE", tone: "info", receipt: portalPaid, title: w.title, words: w.words };
  }
  if (!d.period && !d.paid) {
    return { ...base, step: "NO_PERIOD", tone: "info", title: "SIWES registration is not set for this session", words: REASON_WORD.NO_PERIOD };
  }
  if (!d.paid && !d.eligible) {
    return { ...base, step: "NOT_ELIGIBLE", tone: "bad", title: "You are not in SIWES registration", words: reasonWords(d.reasons, d.siwesLevel).join(" ") || "You are not eligible for SIWES registration this session." };
  }
  if (d.paid) {
    const receipt = portalPaid;
    if (!d.eligible) {
      return { ...base, step: "PAID_NOT_ELIGIBLE", tone: "bad", receipt, title: "Your SIWES fee is paid, but you cannot register now",
        words: `${reasonWords(d.reasons, d.siwesLevel).join(" ")} The payment is kept; ask the Academic Office.`.trim() };
    }
    if (!d.registrationOpen) {
      const w = d.period ? windowWords(d.period, today) : { step: "CLOSED" as const, title: "SIWES registration is closed" };
      return { ...base, step: w.step === "NOT_OPEN" ? "NOT_OPEN" : "PAID_CLOSED", tone: w.step === "NOT_OPEN" ? "info" : "bad", receipt,
        title: w.title, words: w.step === "NOT_OPEN" ? "Your SIWES fee is paid. Register your SIWES course once registration opens." : "Your SIWES fee is paid, but registration is closed; ask the Academic Office." };
    }
    // siwes_register refuses the other courses first, then the school fees (REG_SEMESTER_FEES_DUE): the steps follow that order
    const owed = schoolFeesOwed(d);
    const others = otherCoursesOf(d);
    if (others.length) {
      const list = others.join(", ");
      // what Course Registration offers now (clearing): Remove while add and drop is open, the reset when allowed, else the offices
      const c = d.clearing ? siwesClearing({ addDropOpen: d.clearing.addDropOpen, resetAllowed: d.clearing.resetAllowed, count: others.length }) : null;
      const title = !c || c.remove ? `Remove ${list} first` : c.reset ? "Reset your Second Semester registration first" : `Ask the Academic Office or ICT Support to remove ${list}`;
      return { ...base, step: "DROP_OTHERS", tone: "bad", receipt, title, link: c && (c.remove || c.reset) ? courseRegistrationPage(d.session) : null,
        words: `In the SIWES semester you register ${course} alone. ${dropOthersWords(others, d.clearing)}.${owed ? ` ${sentence(schoolFeesWords(d, d.session))}; they are paid on ${FEES_PAGE.label}.` : ""} Then register ${course} here.` };
    }
    if (owed) {
      return { ...base, step: "PAY_SCHOOL_FEES", tone: "bad", receipt, link: { ...FEES_PAGE },
        title: "Pay the Second Semester school fees, then register your SIWES course",
        words: `Your SIWES registration fee is paid, but ${schoolFeesWords(d, d.session)}. They are paid as every semester, on ${FEES_PAGE.label}; then register ${course} here.` };
    }
    // the server's canRegister when it sends one: never a Register the database would refuse
    const can = d.canRegister !== false;
    return { ...base, step: "REGISTER", tone: "info", receipt, register: can, title: `Fee paid: register ${course}`,
      words: can ? `Your SIWES registration fee is paid. Register ${course} for the Second Semester; it is approved as it is registered.`
        : `Your SIWES registration fee is paid, but ${course} cannot be registered yet; ask the Academic Office.` };
  }
  if (fee == null) {
    return { ...base, step: "FEE_NOT_SET", tone: "info", title: "The SIWES registration fee is not published yet", words: "The Bursary publishes the SIWES registration fee; you can pay it once it does." };
  }
  if (!d.registrationOpen) {
    const w = windowWords(d.period!, today);
    return { ...base, step: w.step, tone: w.step === "NOT_OPEN" ? "info" : "bad", title: w.title,
      words: w.step === "NOT_OPEN" ? `You pay the SIWES registration fee of ${naira(fee)} and register ${course} while registration is open.` : "No payment is taken and no SIWES course is registered now; ask the Academic Office." };
  }
  if (d.openReference) {
    return { ...base, step: "PAY_REFERENCE", tone: "info", pay: true, title: `Pay ${naira(d.openReference.amount)} to register ${course}`,
      words: `Pay the SIWES registration fee against reference ${d.openReference.reference}, then register ${course} here.` };
  }
  return { ...base, step: "PAY", tone: "info", pay: true, title: `Pay the SIWES registration fee of ${naira(fee)}`,
    words: `Pay the fee, then register ${course}: the only course you register in the Second Semester.` };
}

/** the SIWES rows the printed course registration form carries beside the ordinary ones */
export function siwesFormRows(d: Pick<MySiwes, "period" | "paid"> | null | undefined): [string, string][] {
  if (!d) return [];
  const rows: [string, string][] = [["Training period", trainingWords(d.period)]];
  if (d.paid?.reference) rows.push(["SIWES fee reference", d.paid.reference]);
  if (d.paid?.receiptNo) rows.push(["Receipt number", d.paid.receiptNo]);
  if (d.paid && d.paid.source === "OLD_PORTAL") rows.push(["SIWES fee", "Paid on the old portal"]);
  return rows;
}

// ── the Academic Office's desk ──────────────────────────────────────────────────────────────────────────────────────────────

/** V776: how a programme (or one curriculum of it) came by its SIWES course, as registration.siwes_course_source names it: SET on the
 *  desk; else written down from the catalogue by one of the desk's own acts (a programme added, a course added to the SIWES courses),
 *  only where the programme's Second Semester is the SIWES semester at the level it takes SIWES (V802: 300 Level or above) — a SIWES
 *  course the programme's own STRUCTURE carries (DEPARTMENT: the one SIWES course of its department, of an older answer). A
 *  written-down course stands as a set one does. Absent where there is no course, and from an older answer */
export type SiwesCourseSource = "SET" | "STRUCTURE" | "DEPARTMENT";

/** V776: a SIWES course the programme's own structure carries where the desk does not bind — V802: in the First Semester, or below 300
 *  Level (a Second Semester course of 400 or 500 Level is one the desk sets). V777: it carries the SIWES fee all the same; its students
 *  pay it when they register the course, on Course Registration. `semester`: FIRST, SECOND or BOTH, as registration.siwes_courses_elsewhere
 *  names it */
export interface SiwesElsewhere { code: string; title?: string | null; level?: number | null; semester?: "FIRST" | "SECOND" | "BOTH" | string | null }

/** V776: what a programme's Second Semester is at the level it takes SIWES (registration.siwes_semester_load; V802: `level`, that level):
 *  `attachment`, the SIWES semester — the SIWES course alone, no other required course; otherwise `otherRequired`, the required courses
 *  (Core, GST) it carries besides SIWES, which students bound to SIWES could no longer register. Absent from an older answer (nothing is
 *  then said of the semester) */
export interface SiwesSemesterLoad { level?: number | null; attachment?: boolean | null; otherRequired?: { courses?: number | null; units?: number | null } | null }

/** V776: what the catalogue offers where no SIWES course is set or written down yet (the API leaves a key with nothing in it out):
 *  `found`, the one course the catalogue now gives — setting it takes it — and `choices`, every candidate (several of equal standing
 *  and no `found`: the Academic Office says which; V802: each with the level the programme takes it at); `elsewhere`, the SIWES courses
 *  the programme carries in the First Semester or below 300 Level (V777: charged all the same, its students pay when they register them
 *  on Course Registration). `found` also comes beside a course written down from the catalogue (source STRUCTURE) when the catalogue
 *  would now give another, or the course has ended; a course set on the desk never has one */
export interface SiwesCourseOffer { found?: SiwesCourse | null; choices?: SiwesCourse[] | null; elsewhere?: SiwesElsewhere[] | null }

/** a curriculum of a programme taking SIWES (one its students at the SIWES level hold, or one a course is written down for; none: the
 *  row written down for every curriculum, which the API sends without the key) */
export interface SiwesConfigCurriculum extends SiwesCourseOffer {
  curriculum?: string | null;
  /** a course is written down (set, or recognised) for this very curriculum: false where the course read is the one written down for
   *  another curriculum, or for every curriculum */
  mapped?: boolean | null;
  course?: SiwesCourse | null;
  source?: SiwesCourseSource | string | null;
  /** V802: the level the curriculum takes SIWES at, and what binding holds there */
  level?: number | null;
  load?: SiwesSemesterLoad | null;
}

export interface SiwesConfigProgramme extends SiwesCourseOffer, SiwesSemesterLoad {
  code: string; name: string; department?: UnitRef; faculty?: UnitRef;
  /** the students eligible in the programme for the session (a count), as the API reports it */
  eligible?: number | boolean | null;
  course?: SiwesCourse | null;
  /** V776: how the course is known (SiwesCourseSource) */
  source?: SiwesCourseSource | string | null;
  curricula?: SiwesConfigCurriculum[];
}

/** V776: a SIWES course of the catalogue as the desk lists it (registration.siwes_course_list) — each department carries SIWES under its
 *  own code and title */
export interface SiwesCatalogueCourse {
  id?: string | null; code: string; title?: string | null; units?: number | null; level?: number | null;
  /** FIRST, SECOND or BOTH; any other semester of the catalogue by its number */
  semester?: "FIRST" | "SECOND" | "BOTH" | string | null;
  state?: "LIVE" | "BOARD" | "SENATE" | "ENDED" | string | null;
  curriculum?: string | null; departmentCode?: string | null; department?: string | null;
  /** its title reads SIWES or Industrial Training (the catalogue listed it as it was added); otherwise the Academic Office added it */
  byTitle?: boolean | null;
  /** on the SIWES courses (the catalogue's marker). False: listed only because it is set as a programme's SIWES course on the desk —
   *  it is not on the SIWES courses, and is not taken off them. Absent from an older answer, which listed marked courses alone */
  marked?: boolean | null;
  /** a Second Semester course not ended, of 300 Level or above (V802; 300 Level alone before): a programme can come by it without it
   *  being set */
  recognised?: boolean | null;
  /** the programmes whose structure carries it, and the level each carries it at */
  programmes?: { code: string; name?: string | null; level?: number | null }[] | null;
  /** the programmes (and curricula; none: every curriculum) whose SIWES course it is, and how: SET on the desk, or recognised
   *  (STRUCTURE, DEPARTMENT). An older answer listed those set on the desk, with no source */
  setFor?: SiwesCourseSetFor[] | null;
  /** the programme semesters that are attachment semesters because of it (V503: the semester holds the SIWES course alone); taking
   *  the course off the SIWES courses ends them */
  attachmentFor?: SiwesAttachment[] | null;
}

/** V802: `level`, the level the programme takes the course at */
export interface SiwesCourseSetFor { code: string; curriculum?: string | null; source?: SiwesCourseSource | string | null; level?: number | null }

/** a programme's attachment semester: the level, and the semester by its number (1, 2) */
export interface SiwesAttachment { code: string; name?: string | null; level?: number | null; semester?: number | string | null }

/** V776: students of a programme taking SIWES (of one curriculum), at the level it takes SIWES (V802: `level`; 300 Level before), whom
 *  no live SIWES course reaches. `paid` of them have paid on the portal or registered: SIWES holds those still, and they cannot register
 *  until the course is set; the rest are not bound. `found` and `choices`: what the catalogue offers the cohort now (SiwesCourseOffer) */
export interface SiwesUnreached extends SiwesCourseOffer {
  programmeCode: string; programme?: string | null; curriculum?: string | null; students?: number | null; paid?: number | null;
  level?: number | null;
}

/** a programme that could take SIWES in the session; V802: `levels`, the levels (300 or above) at which its structure carries a Second
 *  Semester SIWES course, and `attachment`, whether that semester is the SIWES course alone at any of them */
export interface SiwesCandidate { code: string; name: string; levels?: number[] | null; attachment?: boolean | null }

export interface SiwesConfig {
  session: string;
  period: SiwesPeriod | null;
  programmes: SiwesConfigProgramme[];
  candidates: SiwesCandidate[];
  fee: { amount: Money; state: string } | null;
  sessions: (string | { name: string })[];
  /** if the API reports the caller's access; otherwise the acting office decides what the screen offers */
  access?: { set?: boolean; read?: boolean } | null;
  /** V776: the SIWES courses of the catalogue, and the cohorts no SIWES course reaches yet (both absent from an older answer) */
  siwesCourses?: SiwesCatalogueCourse[] | null;
  unreached?: SiwesUnreached[] | null;
}

/** K25: a SIWES course's catalogue state in words, with its tone: live, or not yet live (at the Board or Senate), or ended */
export const COURSE_STATE_WORD: Record<string, [string, "ok" | "warn" | "bad"]> = {
  LIVE: ["Live", "ok"],
  BOARD: ["Not yet live (Board)", "warn"],
  SENATE: ["Not yet live (Senate)", "warn"],
  ENDED: ["Ended", "bad"],
};

/** the state of a mapped course as the desk shows it; null when the answer carries none */
export function courseStateWord(c: Pick<SiwesCourse, "state"> | null | undefined): [string, "ok" | "warn" | "bad"] | null {
  const st = c?.state;
  if (!st) return null;
  return COURSE_STATE_WORD[st] ?? [`${st.charAt(0)}${st.slice(1).toLowerCase()}`, "warn"];
}

/** K25: the desk's warning on a mapped course that is not LIVE in the catalogue: one still before the Board or Senate is registrable but
 *  not yet approved (the students registered a live course under V503: check it is the course they take); an ended one is not
 *  registered at all (SIWES_COURSE_MISSING). Null for a live course, or an answer that carries no state. V802: the students are those at
 *  the level the programme takes the course at, named where the answer carries it */
export function courseStateWarning(c: Pick<SiwesCourse, "code" | "state" | "level"> | null | undefined): string | null {
  const st = c?.state;
  if (!c || !st || st === "LIVE") return null;
  if (st === "ENDED") return `${c.code} has ended in the catalogue: no student registers it (SIWES_COURSE_MISSING). Set another course.`;
  const where = st === "BOARD" ? "the Board" : st === "SENATE" ? "Senate" : null;
  return `${c.code} is not yet live in the catalogue${where ? ` (still before ${where})` : ` (${st.toLowerCase()})`}. Check that it is the course the programme's ${c.level != null ? `${c.level} Level ` : ""}students take for SIWES, or set a live course.`;
}

/** every mapped course of the session's programmes that is not LIVE, once each programme and curriculum: what the desk warns of */
export function configWarnings(config: Pick<SiwesConfig, "programmes"> | null | undefined): { programme: string; curriculum: string | null; course: string; ended: boolean; words: string }[] {
  const out: { programme: string; curriculum: string | null; course: string; ended: boolean; words: string }[] = [];
  for (const p of config?.programmes ?? []) {
    for (const { curriculum, course: c } of programmeCourseLines(p)) {
      const words = courseStateWarning(c);
      if (c && words) out.push({ programme: p.name || p.code, curriculum, course: c.code, ended: c.state === "ENDED", words });
    }
  }
  return out;
}

// ── V776: a programme is added before its SIWES course is known; the SIWES courses are recognised from the catalogue ─────────────

/** how a programme's SIWES course is known, in words: set on this desk, or written down from the catalogue (the programme's own
 *  structure; an older answer: its department's one SIWES course) */
export const COURSE_SOURCE_WORD: Record<string, string> = {
  SET: "Set here",
  STRUCTURE: "Written down from the programme's own structure",
  DEPARTMENT: "Written down: its department's one SIWES course",
};

/** a course written down from the catalogue is written by the desk's own acts, never read afresh: what that means for the officer */
export const RECOGNISED_STANDS = "A course written down stands until the Academic Office sets another; the catalogue changing later does not move it.";

/** the sentence under the programmes taking SIWES: that the fee is every SIWES course's whether or not its programme is listed here,
 *  what listing a programme does (its Second Semester, at the level it takes SIWES — V802: 300, 400 or 500 Level, the level of its SIWES
 *  course — is the SIWES course alone, registered on the SIWES page), how a programme comes by its course, and that a course once
 *  written down stands. Saving the period and adding a programme do not take every course by themselves: the course is written down
 *  only where the programme's Second Semester at that level is the SIWES semester, or when a course added to the SIWES courses gives a
 *  waiting programme its own structure's course; otherwise the row says what is found and the Academic Office takes it */
export const PROGRAMMES_HINT = "Every SIWES course carries the SIWES registration fee, whether or not its programme is listed here: a student who registers one pays it first, "
  + "once a session, and registers the course on Course Registration. A programme listed here is also held to SIWES alone in its Second Semester at the level it takes SIWES "
  + "(300, 400 or 500 Level, the level of its SIWES course), registered on the SIWES page once the period is open; a programme not listed keeps its Second Semester as before. "
  + "A programme's SIWES course is the one set here. "
  + "A course its own structure carries at 300 Level or above is written down as its course when the programme is added — only where its Second Semester at that level is the SIWES semester, "
  + "the SIWES course alone — or when a course is added to the SIWES courses that gives a waiting programme its own structure's course; "
  + "otherwise the row says what the catalogue offers and the Academic Office takes the course. "
  + `${RECOGNISED_STANDS} `
  + "The course stands for every session, and the students it binds are the programme's students at that level in the session, once a SIWES course reaches them.";

/** the words of a course's source; nothing for an answer that carries none, or one not known here (never the code itself) */
export function courseSourceWords(source: string | null | undefined): string {
  return source ? COURSE_SOURCE_WORD[source] ?? "" : "";
}

/** the same for one curriculum of a programme: a course set here for another curriculum, or for every curriculum, and read for this
 *  one says which (mapped false beside SET) */
export function curriculumSourceWords(p: Pick<SiwesConfigProgramme, "curricula">, c: SiwesConfigCurriculum): string {
  if (c.source !== "SET" || c.mapped !== false || !c.course) return courseSourceWords(c.source);
  const from = (p.curricula ?? []).find((x) => x.mapped === true && x.course?.code === c.course?.code);
  if (!from) return COURSE_SOURCE_WORD.SET;
  return from.curriculum ? `Set here for ${from.curriculum}, read for ${c.curriculum ?? "this curriculum"} too` : "Set here for every curriculum";
}

/** a line of a programme's row on the desk: a curriculum (null: the programme whole), its SIWES course and how the course is known;
 *  with no course, what the catalogue offers now (`found`, `choices`, `elsewhere`: each present only when the answer carries it); with
 *  a course written down from the catalogue, `found` when the catalogue would now give another or the course has ended */
export interface SiwesCourseLine {
  curriculum: string | null; course: SiwesCourse | null; known: string; found?: SiwesCourse; choices?: SiwesCourse[]; elsewhere?: SiwesElsewhere[];
}

const aCourse = (c: SiwesCourse | null | undefined): c is SiwesCourse => !!c && !!c.code;

/** what the catalogue offers, as the answer carries it. Beside no course: the course found, the choices, the SIWES courses carried
 *  where the desk does not bind (V802: the First Semester, or below 300 Level). Beside a course written down from the catalogue (source other than SET): the course found
 *  when it is another's — a course set on the desk has no such offer, from an older answer too. Nothing from an older answer */
function offerOf(o: SiwesCourseOffer & { course?: SiwesCourse | null; source?: string | null }): Pick<SiwesCourseLine, "found" | "choices" | "elsewhere"> {
  const found = o.found;
  if (o.course) return o.source && o.source !== "SET" && aCourse(found) && found.code !== o.course.code ? { found } : {};
  const choices = (o.choices ?? []).filter(aCourse);
  const elsewhere = (o.elsewhere ?? []).filter((e) => !!e && !!e.code);
  return { ...(aCourse(found) ? { found } : {}), ...(choices.length ? { choices } : {}), ...(elsewhere.length ? { elsewhere } : {}) };
}

/** a programme's SIWES course as its row lists it: one line for each curriculum its students hold (or one is written down for) where
 *  it has any, else the programme's own — the one rule the row, the warnings and the notice of a programme just added read */
export function programmeCourseLines(p: Pick<SiwesConfigProgramme, "course" | "source" | "curricula" | "found" | "choices" | "elsewhere">): SiwesCourseLine[] {
  const curricula = (p.curricula ?? []).filter((c) => c.curriculum);
  return curricula.length
    ? curricula.map((c) => ({ curriculum: c.curriculum ?? null, course: c.course ?? null, known: c.course ? curriculumSourceWords(p, c) : "", ...offerOf(c) }))
    : [{ curriculum: null, course: p.course ?? null, known: p.course ? courseSourceWords(p.source) : "", ...offerOf(p) }];
}

/** V802: the levels a programme takes SIWES at, once each and in order: its curricula's (those named), else the programme's own; none
 *  from an older answer */
export function programmeLevels(p: Pick<SiwesConfigProgramme, "level" | "curricula"> | null | undefined): number[] {
  const named = (p?.curricula ?? []).filter((c) => c.curriculum && c.level != null).map((c) => c.level as number);
  const all = named.length ? named : [p?.level, ...(p?.curricula ?? []).map((c) => c.level)].filter((l): l is number => typeof l === "number");
  return [...new Set(all)].sort((a, b) => a - b);
}

/** V802: the level a programme's row shows — "400 Level"; where its curricula take SIWES at different levels, each: "300 Level (CCMAS);
 *  400 Level (BMAS)"; empty where the answer does not say */
export function programmeLevelWords(p: Pick<SiwesConfigProgramme, "level" | "curricula"> | null | undefined): string {
  const levels = programmeLevels(p);
  if (levels.length < 2) return levelsWords(levels);
  return (p?.curricula ?? []).filter((c) => c.curriculum && c.level != null)
    .sort((a, b) => (a.level as number) - (b.level as number) || String(a.curriculum).localeCompare(String(b.curriculum)))
    .map((c) => `${c.level} Level (${c.curriculum})`).join("; ");
}

/** V802: what binding holds on a line of a programme's row: the curriculum's own (the answer's curricula[].load), else the programme's;
 *  null for no programme */
export function lineLoad(p: SiwesConfigProgramme | null | undefined, curriculum: string | null | undefined): SiwesSemesterLoad | null {
  if (!p) return null;
  const own = curriculum ? (p.curricula ?? []).find((c) => c.curriculum === curriculum)?.load : null;
  return own ?? p;
}

/** what a row says where no SIWES course is found for the programme (or one of its curricula), and what is done about it: by the
 *  offices that set it, or by a reader who asks the Academic Office */
export const NO_COURSE_FOUND = "No SIWES course found";

/** the pill of a row with no SIWES course written down though the catalogue offers one or several */
export const NO_COURSE_YET = "No SIWES course yet";

export function noCourseAction(maySet: boolean): string {
  return maySet ? "set it, or add the course to the SIWES courses below" : "the Academic Office sets it, or adds the course to the SIWES courses";
}

export function noCourseWords(maySet: boolean): string {
  return `${NO_COURSE_FOUND} — ${noCourseAction(maySet)}`;
}

/** "ZZK 397 SIWES II (6 units)": a course the catalogue offers, by its code, title and units; V802: and the level the programme takes it
 *  at, where the answer carries it — "PAA 499 Clinical Clerkship (6 units, 400 Level)" (two of several may be taken at two levels) */
export function offeredCourseWords(c: Pick<SiwesCourse, "code" | "title" | "units" | "level">): string {
  const bracket = [c.units != null ? `${c.units} unit${c.units === 1 ? "" : "s"}` : null, c.level != null ? `${c.level} Level` : null].filter(Boolean).join(", ");
  return `${c.code}${c.title ? ` ${c.title}` : ""}${bracket ? ` (${bracket})` : ""}`;
}

/** the pill of a row whose SIWES course the programme carries only where the desk does not bind — V802: in the First Semester, or below
 *  300 Level (V777: not a dead end — its students pay the fee when they register the course, on Course Registration; nothing is set for
 *  it here) */
export const ON_COURSE_REGISTRATION = "Registered on Course Registration";

/** the First Semester (or another) in words where a course is not taught in the Second Semester; nothing for one that is (SECOND, BOTH) */
const outsideSecond = (semester: string | null | undefined): string => (semester && semester !== "SECOND" && semester !== "BOTH" ? semesterWords(semester) : "");

/** a SIWES course the programme carries where the desk does not bind, by where it stands — V802: below 300 Level, "a 200 Level course";
 *  in the First Semester, "a First Semester course (400 Level)". An answer short of the semester says the level it has; an older answer
 *  that listed a Second Semester course of another level (before V802 only 300 Level was bound) says that level */
export function elsewhereWhere(e: Pick<SiwesElsewhere, "level" | "semester">): string {
  const semester = outsideSecond(e.semester);
  if (e.level != null && e.level < 300) return `a ${e.level} Level course`;
  if (semester) return `a ${semester} course${e.level != null ? ` (${e.level} Level)` : ""}`;
  if (e.level != null && !e.semester) return `a course outside the Second Semester (${e.level} Level)`;
  if (e.level != null) return `a ${e.level} Level course`;
  return "a course of the First Semester, or below 300 Level";
}

/** the same inside brackets, for a list of several: "300 Level, First Semester", "200 Level" */
function elsewhereShort(e: Pick<SiwesElsewhere, "level" | "semester">): string {
  const semester = outsideSecond(e.semester);
  return [e.level != null ? `${e.level} Level` : null, semester || null].filter(Boolean).join(", ") || "First Semester, or below 300 Level";
}

/** what a programme or cohort with no SIWES course the desk binds but one carried elsewhere (V802: in the First Semester, or below 300
 *  Level) is told: where that course stands, and (V777: the University has decided every SIWES course is charged) what happens to its
 *  students — they pay the SIWES fee when they register it, on Course Registration. Plain: no "set it" invitation the database would
 *  refuse — Set course is for the semester SIWES holds alone. `words` and `action` are two sentences, each without its full stop; null
 *  with nothing carried elsewhere */
export function elsewhereWords(list: SiwesElsewhere[] | null | undefined, most = 3): { words: string; action: string } | null {
  const all = (list ?? []).filter((e) => !!e && !!e.code);
  if (!all.length) return null;
  const name = (e: SiwesElsewhere) => `${e.code}${e.title ? ` ${e.title}` : ""}`;
  const one = all.length === 1;
  const named = all.slice(0, most);
  const rest = all.length - named.length;
  const words = one ? `Its SIWES course ${name(all[0])} is ${elsewhereWhere(all[0])}`
    : `Its SIWES courses are ${named.map((e) => `${name(e)} (${elsewhereShort(e)})`).join("; ")}${rest > 0 ? `; and ${rest} more` : ""}`;
  return { words, action: `Its students pay the SIWES fee when they register ${one ? "it" : "one of them"}, on Course Registration` };
}

/** where no SIWES course is written down for a programme, a curriculum or a cohort: what the catalogue offers and what is done.
 *  FOUND, the one course the catalogue now gives (the row offers "Use it" to the offices that set; `action` is what the note under
 *  the table and a reader are told); CHOICES, several and no one of them at the head — never a guess, the Academic Office says
 *  which; ELSEWHERE, no Second Semester SIWES course of 300 Level or above but one the programme carries elsewhere (V802: a First
 *  Semester course, or one below 300 Level: where it stands, and that its students pay the SIWES fee when they register it, on Course
 *  Registration — nothing is invited that the database would refuse: Set course is for the semester SIWES holds alone); NONE, nothing:
 *  as before. An older answer, with none of the keys, is NONE */
export interface SiwesCourseHint { kind: "FOUND" | "CHOICES" | "ELSEWHERE" | "NONE"; found: SiwesCourse | null; words: string; action: string }

export function courseHint(o: SiwesCourseOffer | null | undefined, maySet: boolean): SiwesCourseHint {
  const found = o?.found;
  if (aCourse(found)) {
    return { kind: "FOUND", found, words: `Found in the catalogue: ${offeredCourseWords(found)}`,
      action: maySet ? "set it as the programme's course above" : "the Academic Office sets it" };
  }
  const choices = (o?.choices ?? []).filter(aCourse);
  if (choices.length) {
    const one = choices.length === 1;
    return { kind: "CHOICES", found: null, words: `${one ? "A SIWES course found" : "Several SIWES courses found"}: ${choices.map(offeredCourseWords).join("; ")}`,
      action: `${maySet ? "set" : "the Academic Office sets"} ${one ? "it, if it is the one" : "the one"} the programme's students register` };
  }
  const away = elsewhereWords(o?.elsewhere);
  if (away) return { kind: "ELSEWHERE", found: null, ...away };
  return { kind: "NONE", found: null, words: NO_COURSE_FOUND, action: noCourseAction(maySet) };
}

/** a hint as one sentence without its full stop: "Found in the catalogue: … — set it as the programme's course above"; an ELSEWHERE
 *  hint is two sentences, "Its SIWES course … is a First Semester course (300 Level). Its students pay the SIWES fee when they register it, on Course Registration" */
export function courseHintWords(h: Pick<SiwesCourseHint, "words" | "action"> & { kind?: SiwesCourseHint["kind"] }): string {
  return h.kind === "ELSEWHERE" ? `${h.words}. ${h.action}` : `${h.words} — ${h.action}`;
}

/** what a programme's Second Semester is at the level it takes SIWES (V802: "Its 400 Level Second Semester", where the answer carries
 *  the level), said where a SIWES course is found and not yet taken: the SIWES semester — its students register the SIWES course alone
 *  — or a semester that also carries required courses, which students bound to SIWES could no longer register. A sentence without its
 *  full stop; empty from an older answer, where the semester carries no other required course though it is not the SIWES semester, and
 *  (`at`: the level the course found is taken at) where the course is taken at another level than the one the answer describes */
export function secondSemesterWords(p: SiwesSemesterLoad | null | undefined, at?: number | null): string {
  if (!p) return "";
  if (at != null && p.level != null && at !== p.level) return "";
  const its = `Its ${p.level != null ? `${p.level} Level ` : ""}Second Semester`;
  if (p.attachment === true) return `${its} is the SIWES semester: students register the SIWES course alone`;
  const n = num(p.otherRequired?.courses);
  if (p.attachment !== false || n <= 0) return "";
  const u = num(p.otherRequired?.units);
  return `${its} also carries ${n} required course${n === 1 ? "" : "s"} (${u} unit${u === 1 ? "" : "s"}), which students bound to SIWES could no longer register`;
}

/** the amount the SIWES registration fee is, until the Bursary publishes another (Fee Setup) */
export const SIWES_FEE_STANDARD = 4000;

/** what "Use it" asks before it sets a course on a programme whose Second Semester at the level it takes SIWES is not the SIWES
 *  semester, in the officer's words: what that semester also carries, and that SIWES registration holds the programme's students at
 *  that level (V802: the level the course is taken at, else the one the answer describes; none made up) to the SIWES course alone and
 *  asks them the fee (the published one when there is one) first. Null where the semester is the SIWES semester, and from an older
 *  answer that does not say (nothing is asked, as before). A course taken at another level than the one the answer describes is asked
 *  about all the same, without what that semester carries (the answer does not say) */
export function confirmUseItWords(p: SiwesSemesterLoad | null | undefined, course: Pick<SiwesCourse, "code" | "title" | "level">, fee?: SiwesConfig["fee"]): string | null {
  if (!p) return null;
  const level = course.level ?? p.level ?? null;
  const described = p.level == null || course.level == null || p.level === course.level;
  if (described && p.attachment !== false) return null;
  const n = described ? num(p.otherRequired?.courses) : 0;
  const u = num(p.otherRequired?.units);
  const amount = fee && fee.state === "PUBLISHED" && num(fee.amount) > 0 ? naira(fee.amount) : naira(SIWES_FEE_STANDARD);
  const carries = n > 0 ? `Its ${level != null ? `${level} Level ` : ""}Second Semester also carries ${n} required course${n === 1 ? "" : "s"} (${u} unit${u === 1 ? "" : "s"}). ` : "";
  return `${carries}SIWES registration holds its ${level != null ? `${level} Level students` : "students at the level it takes SIWES"} to the SIWES course alone in that semester and asks them ${amount} first. `
    + `Use ${course.code}${course.title ? ` ${course.title}` : ""} as the programme's SIWES course?`;
}

/** where a course written down from the catalogue stands beside what the catalogue now gives (the row's `found`): another course, or
 *  the course has ended — a sentence without its full stop, the row's "Use it" beside it */
export function foundInsteadWords(course: Pick<SiwesCourse, "code" | "state">, found: Pick<SiwesCourse, "code" | "title" | "units" | "level">): string {
  const instead = `catalogue now offers ${offeredCourseWords(found)} instead`;
  return course.state === "ENDED" ? `${course.code} has ended; the ${instead}` : `The ${instead}`;
}

/** the hint under the Set course form: the desk refuses a course below 300 Level, or one the programme carries only below it
 *  (SIWES_COURSE_LEVEL), and does not move the course to another level under students who have paid or registered on it
 *  (SIWES_COURSE_LEVEL_IN_USE). V777: Set course names the course of the semester SIWES holds alone; V802: a Second Semester course the
 *  programme takes at 300 Level or above, whose level is the one SIWES binds at. A SIWES course of the First Semester or below 300 Level
 *  is not set here, and carries the fee all the same: its students pay it when they register it */
export const SIWES_COURSE_LEVEL_HINT = "Set course names the programme's course for the semester SIWES holds alone: a Second Semester course the programme takes at 300 Level or above "
  + "(300, 400 or 500 Level, as its structure carries it). SIWES then binds the programme's students at that level. "
  + "A SIWES course of the First Semester, or below 300 Level, is not set here; its students pay the SIWES fee when they register it, on Course Registration. "
  + "While students have paid or registered on the course set, it is not replaced by a course of another level.";

const studentsWord = (n: number) => `${n.toLocaleString("en-NG")} student${n === 1 ? "" : "s"}`;

/** V802: "at 400 Level", or — where the answer does not carry the level — at the programme's own SIWES level, never 300 made up */
const atLevelWords = (level: number | null | undefined) => (level != null ? `at ${level} Level` : "at the programme's SIWES level");

/** what SIWES does with a student no course reaches who has paid on the portal or registered */
const HELD = "held to SIWES, and cannot register until the course is set";

/** of a cohort no SIWES course reaches, those who have paid or registered — never said of them that they are not asked to pay.
 *  Never more than the cohort (the server counts the programme's and curriculum's payers; the cohort is its students at the SIWES level) */
export function paidHeldWords(paid: number | null | undefined, students: number | null | undefined): string {
  const all = num(students);
  const n = Math.min(num(paid), all);
  if (n <= 0) return "";
  if (n >= all) return `${all === 1 ? "the student has" : "all of them have"} paid or registered — ${HELD}`;
  return `${n.toLocaleString("en-NG")} of them ${n === 1 ? "has" : "have"} paid or registered — ${HELD}`;
}

export interface SiwesUnreachedLine {
  key: string; name: string;
  /** "2 students at 400 Level; 1 of them has paid or registered — held to SIWES, and cannot register until the course is set" */
  words: string;
  /** what the catalogue offers the cohort and what is done: a hint's sentence */
  course: string;
  /** what the programme's Second Semester is at the level it takes SIWES (secondSemesterWords), said where a course is found or several
   *  are offered; absent where the answer does not say, and where nothing is offered */
  semester?: string;
}

/** the cohorts no SIWES course reaches yet, as the desk's note names them: each programme (and curriculum) with its number of students
 *  at the level it takes SIWES (V802: the row's `level`; with none, said without a number), how many of them have paid or registered,
 *  and what the catalogue offers it — and, where a course is offered, what the programme's Second Semester is (read from the
 *  programme's row, `programmes`: its curriculum's own where the answer carries it); the numbers in all, the note's title and what holds
 *  them. Empty from an older answer; one without the newer keys says of every cohort that no course is found */
export function unreachedLines(config: Pick<SiwesConfig, "unreached"> & { programmes?: SiwesConfigProgramme[] | null } | null | undefined, maySet = false): {
  lines: SiwesUnreachedLine[]; students: number; paid: number; title: string; words: string;
} {
  const rows = (config?.unreached ?? []).filter((u) => !!u && num(u.students) > 0);
  const total = rows.reduce((n, u) => n + num(u.students), 0);
  const paid = rows.reduce((n, u) => n + Math.min(num(u.paid), num(u.students)), 0);
  // the title's level: the rows' own where every row carries one, else none named
  const levels = rows.every((u) => u.level != null) ? levelsWords(rows.map((u) => u.level)) : "";
  return {
    lines: rows.map((u) => {
      const held = paidHeldWords(u.paid, u.students);
      const hint = courseHint(u, maySet);
      const programme = (config?.programmes ?? []).find((p) => p.code === u.programmeCode);
      const semester = hint.kind === "FOUND" || hint.kind === "CHOICES" ? secondSemesterWords(lineLoad(programme, u.curriculum), hint.found?.level) : "";
      // the course written down for the programme has ended: said first, so "no course found" is not read beside a course the row lists
      const own = programmeCourseLines(programme ?? { code: u.programmeCode } as SiwesConfigProgramme).find((l) => (l.curriculum ?? "") === (u.curriculum ?? "") || !l.curriculum);
      const ended = own?.course && own.course.state === "ENDED" ? `${own.course.code} has ended. ` : "";
      return {
        key: `${u.programmeCode}|${u.curriculum ?? ""}`,
        name: `${u.programme || u.programmeCode}${u.curriculum ? ` (${u.curriculum})` : ""}`,
        words: `${studentsWord(num(u.students))} ${atLevelWords(u.level)}${held ? `; ${held}` : ""}`,
        course: `${ended}${courseHintWords(hint)}`,
        ...(semester ? { semester } : {}),
      };
    }),
    students: total,
    paid,
    title: total ? `No SIWES course reaches ${studentsWord(total)} ${levels ? `at ${levels}` : "at their programme's SIWES level"} yet` : "",
    words: total ? unreachedWords(paid, total) : "",
  };
}

/** V777: what the cohorts no SIWES course reaches wait for — to be held to the SIWES course alone, registered on the SIWES page: a
 *  SIWES course their programme carries is charged all the same, paid when they register it on Course Registration */
const UNREACHED_WAITS = "not held to the SIWES course alone until a SIWES course reaches them; a SIWES course their programme carries still asks them the SIWES fee when they register it, on Course Registration";

/** what holds the cohorts no SIWES course reaches: those who have not paid are not held to the SIWES course alone until a course
 *  reaches them (they pay the fee when they register a SIWES course on Course Registration); those who have paid on the portal or
 *  registered stay held to SIWES and wait for the course */
export function unreachedWords(paid = 0, students = 0): string {
  const waits = UNREACHED_WAITS;
  if (paid <= 0) return `They are ${waits}.`;
  if (paid >= students) return `They have paid or registered: they stay ${HELD}.`;
  return `Those who have paid or registered stay ${HELD}; the others are ${waits}.`;
}

/** what the desk says once a programme is added (POST /programmes answers the session's configuration): with no SIWES course written
 *  down for it, or for one of its curricula, so — a warning, never a bare success, saying what the catalogue offers (several: the one
 *  is set; one found: it is used on the row; nothing: as before); with one, the course. An answer that does not list the programme
 *  says only that it was added. V802: its students are those at the level it takes SIWES (programmeLevels), named where the answer
 *  carries it */
export function programmeAddedWords(config: { programmes?: SiwesConfigProgramme[] | null } | null | undefined, code: string, session: string): { words: string; tone: "ok" | "warn" } {
  const p = (config?.programmes ?? []).find((x) => x.code === code);
  const added = `${p?.name || code} takes SIWES in ${session}`;
  if (!p) return { words: added, tone: "ok" };
  const lines = programmeCourseLines(p);
  const none = lines.filter((l) => !l.course);
  if (none.length) {
    const which = none.filter((l) => l.curriculum).map((l) => l.curriculum).join(" and ");
    const lw = levelsWords(programmeLevels(p));
    const waits = `Its ${lw ? `${lw} students` : "students at the level it takes SIWES"} are not held to the SIWES course alone until one is set; they pay the SIWES fee when they register a SIWES course, on Course Registration.`;
    const hints = none.map((l) => courseHint(l, true));
    const at = hints.findIndex((h) => h.kind === "FOUND" || h.kind === "CHOICES");
    const offered = at >= 0 ? hints[at] : null;
    if (offered) {
      // what the programme's Second Semester is, said where a course is offered: the officer takes it knowing what that binds (the
      // curriculum's own where the answer carries it)
      const semester = secondSemesterWords(lineLoad(p, none[at].curriculum), offered.found?.level);
      return { tone: "warn", words: `${added}, but its SIWES course${which ? ` (${which})` : ""} is not set yet. ${offered.words} — `
        + `${offered.kind === "FOUND" ? "use it on the programme's row, or set another" : offered.action}. ${semester ? `${semester}. ` : ""}${waits}` };
    }
    // its SIWES course is carried only in the First Semester or below 300 Level: nothing to set that the database would not refuse
    // (V777: its students pay the fee when they register it, on Course Registration — said)
    const away = hints.find((h) => h.kind === "ELSEWHERE");
    if (away) return { tone: "warn", words: `${added}. ${courseHintWords(away)}.` };
    return { tone: "warn", words: `${added}, but no SIWES course is found for it${which ? ` (${which})` : ""} yet: set it, or add the course to the SIWES courses. ${waits}` };
  }
  const codes = [...new Set(lines.map((l) => l.course!.code))];
  return { tone: "ok", words: `${added}: ${codes.length === 1 ? `its SIWES course is ${codes[0]}`
    : `its SIWES courses are ${lines.map((l) => `${l.course!.code}${l.curriculum ? ` (${l.curriculum})` : ""}`).join(", ")}`}` };
}

/** a catalogue semester in words, as registration.siwes_course_list names it (a course's: FIRST, SECOND, BOTH; an attachment
 *  semester's: its number) */
export const SEMESTER_WORD: Record<string, string> = {
  FIRST: "First Semester", SECOND: "Second Semester", BOTH: "Both semesters", "1": "First Semester", "2": "Second Semester", "3": "Third Semester",
};

export function semesterWords(semester: string | null | undefined): string {
  return semester ? SEMESTER_WORD[semester] ?? `Semester ${semester}` : "";
}

/** "300 Level · Second Semester · CCMAS": where the catalogue holds a SIWES course */
export function levelSemesterWords(c: Pick<SiwesCatalogueCourse, "level" | "semester" | "curriculum">): string {
  return [c.level != null ? `${c.level} Level` : null, semesterWords(c.semester) || null, c.curriculum || null].filter(Boolean).join(" · ") || "—";
}

/** whether a listed course is on the SIWES courses: not only on the server's explicit word (marked false: it is listed because it is
 *  set as a programme's SIWES course on the desk). An older answer listed the courses on them alone */
export function onSiwesCourses(c: Pick<SiwesCatalogueCourse, "marked">): boolean {
  return c.marked !== false;
}

/** how the desk knows a course is a SIWES course: by its title (SIWES, Industrial Training — listed as it was added to the catalogue),
 *  or added here by the Academic Office; one not on the SIWES courses is listed because it is set as a programme's SIWES course */
export function siwesCourseKnownWords(c: Pick<SiwesCatalogueCourse, "byTitle" | "marked">): string {
  if (!onSiwesCourses(c)) return "Set as a programme's SIWES course";
  return c.byTitle ? "By its title" : "Added here";
}

/** why no programme comes by a SIWES course on its own, from the course's own fields (recognised false: below 300 Level — V802: a
 *  course of 400 or 500 Level is recognised — not taught in the Second Semester, or ended), and what it still counts for; null for a
 *  course a programme can come by, or an answer that does not say. V777: a course in force carries the SIWES fee whether or not a
 *  programme comes by it — said, so that "no programme comes by it" is never read as "not charged" */
export function notRecognisedWords(c: Pick<SiwesCatalogueCourse, "recognised" | "state" | "level" | "semester">): string | null {
  if (c.recognised !== false) return null;
  const ended = c.state === "ENDED";
  const below = c.level != null && c.level < 300;
  const semester = !!c.semester && c.semester !== "SECOND" && c.semester !== "BOTH";
  const why = [
    ended ? "it has ended in the catalogue" : null,
    below ? `it is a ${c.level} Level course, below 300 Level` : null,
    semester ? `it is taught in the ${semesterWords(c.semester)}, not the Second` : null,
  ].filter(Boolean);
  const charged = ended ? "" : " Students who register it pay the SIWES fee all the same.";
  if (!why.length) return `No programme comes by it on its own: it is not a Second Semester course of 300 Level or above in force.${charged}`;
  // a Second Semester course in force below 300 Level is still a programme's SIWES course where its structure carries it at 300 Level or
  // above (registration.siwes_course_level reads the structure's level) and it is set for the programme
  return `No programme comes by it on its own: ${why.join("; ")}.${!ended && !semester ? " It is a programme's SIWES course only where the programme's structure carries it at 300 Level or above and it is set for the programme." : ""}${charged}`;
}

/** the names of the programmes the configuration knows (those taking SIWES, those that could, and those a SIWES course's structure
 *  or attachment semesters name), by code */
export function programmeNames(config: Pick<SiwesConfig, "programmes" | "candidates" | "siwesCourses"> | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of config?.siwesCourses ?? []) for (const p of [...(c.attachmentFor ?? []), ...(c.programmes ?? [])]) if (p.name) out[p.code] = p.name;
  for (const p of config?.candidates ?? []) if (p.name) out[p.code] = p.name;
  for (const p of config?.programmes ?? []) if (p.name) out[p.code] = p.name;
  return out;
}

/** the programmes whose structure carries a SIWES course, by name; one that carries it at another level than 300 says so (V802: the
 *  level its students take it at — 400 or 500 Level is one SIWES binds at; below 300 Level, one it does not); the first few named and
 *  the rest counted */
export function carriedByWords(c: Pick<SiwesCatalogueCourse, "programmes">, most = 6): string {
  const all = (c.programmes ?? []).map((p) => `${p.name || p.code}${p.level != null && p.level !== 300 ? ` (at ${p.level} Level)` : ""}`);
  if (!all.length) return "";
  return all.length > most ? `${all.slice(0, most).join("; ")}; and ${all.length - most} more` : all.join("; ");
}

/** a programme a course is written down for was recognised by it (STRUCTURE, DEPARTMENT), not set on the desk (SET; an older answer
 *  listed those set, with no source) */
const recognisedFor = (s: SiwesCourseSetFor) => !!s.source && s.source !== "SET";

const setForNames = (list: SiwesCourseSetFor[], names: Record<string, string>) =>
  list.map((s) => `${names[s.code] || s.code}${s.curriculum ? ` (${s.curriculum})` : ""}`).join("; ");

/** the programmes (and curricula) a SIWES course is set for on the desk, by name where the configuration knows it */
export function setForWords(c: Pick<SiwesCatalogueCourse, "setFor">, names: Record<string, string> = {}): string {
  return setForNames((c.setFor ?? []).filter((s) => !recognisedFor(s)), names);
}

/** the programmes (and curricula) a SIWES course was recognised for — written down as theirs without being set — by name */
export function recognisedForWords(c: Pick<SiwesCatalogueCourse, "setFor">, names: Record<string, string> = {}): string {
  return setForNames((c.setFor ?? []).filter(recognisedFor), names);
}

/** the attachment semesters that rest on a SIWES course — "B.Sc. Chemistry (300 Level, Second Semester)" — the first few named and
 *  the rest counted. None on a course that is not on the SIWES courses: no attachment semester rests on it */
export function attachmentForWords(c: Pick<SiwesCatalogueCourse, "attachmentFor" | "marked">, most = 6): string {
  if (!onSiwesCourses(c)) return "";
  const all = (c.attachmentFor ?? []).map((a) => {
    const where = [a.level != null ? `${a.level} Level` : null, a.semester != null ? semesterWords(String(a.semester)) || null : null].filter(Boolean).join(", ");
    return `${a.name || a.code}${where ? ` (${where})` : ""}`;
  });
  if (!all.length) return "";
  return all.length > most ? `${all.slice(0, most).join("; ")}; and ${all.length - most} more` : all.join("; ");
}

/** a course code as the catalogue holds it: capitals, single spaces */
export function courseCodeTyped(code: string | null | undefined): string {
  return (code ?? "").trim().toUpperCase().replace(/\s+/g, " ");
}

/** the programmes a course was recognised for by an act of the desk: those the list names after it (`after`: PUT /siwes-courses'
 *  answer) as recognised that the list before it did not — a course added to the SIWES courses has the programmes still waiting
 *  recognised again, by that course or by one the catalogue came to hold since they were added */
export function newlyRecognised(before: SiwesCatalogueCourse[] | null | undefined, after: SiwesCatalogueCourse[] | null | undefined): { code: string; curriculum: string | null; course: string }[] {
  const key = (course: string, s: SiwesCourseSetFor) => `${course}|${s.code}|${s.curriculum ?? ""}`;
  const had = new Set((before ?? []).flatMap((c) => (c.setFor ?? []).map((s) => key(c.code, s))));
  return (after ?? []).flatMap((c) => (c.setFor ?? []).filter((s) => recognisedFor(s) && !had.has(key(c.code, s)))
    .map((s) => ({ code: s.code, curriculum: s.curriculum ?? null, course: c.code })));
}

/** what the desk says once a course is added to the SIWES courses (PUT /siwes-courses answers the list): the course by the code the
 *  catalogue holds it under; where no programme comes by it on its own, why — a warning; and, given the list as it stood before
 *  (`before`: the configuration's — nothing is claimed without it), the waiting programmes that came by their course by the act */
export function siwesCourseAddedWords(list: SiwesCatalogueCourse[] | null | undefined, typed: string,
  before?: SiwesCatalogueCourse[] | null, names: Record<string, string> = {}): { words: string; tone: "ok" | "warn" } {
  const code = courseCodeTyped(typed);
  const c = (list ?? []).find((x) => x.code === code);
  const why = c ? notRecognisedWords(c) : null;
  const fresh = Array.isArray(before) ? newlyRecognised(before, list) : [];
  const told = fresh.slice(0, 4).map((f) => `${names[f.code] || f.code}${f.curriculum ? ` (${f.curriculum})` : ""} — ${f.course}`).join("; ");
  const recognised = fresh.length ? `Now written down as the course of: ${told}${fresh.length > 4 ? `; and ${fresh.length - 4} more` : ""}.` : "";
  // V777: marking a course starts charging it at once — said (where the reason no programme comes by it says so, it says it)
  const added = why ? `${code} is now a SIWES course` : `${code} is now a SIWES course, and carries the SIWES registration fee`;
  if (!why && !recognised) return { words: added, tone: "ok" };
  return { words: [`${added}.`, why, recognised].filter(Boolean).join(" "), tone: why ? "warn" : "ok" };
}

/** what the desk says instead of asking, when a course is set here as a programme's SIWES course: the database refuses taking it off while
 *  it is (SIWES_COURSE_IN_USE) — the officer is told which programme, and to set another course for it first. Empty when it is not set */
export function siwesCourseSetHereWords(c: Pick<SiwesCatalogueCourse, "code" | "setFor">, names: Record<string, string> = {}): string {
  const who = setForWords(c, names);
  if (!who) return "";
  const them = (c.setFor ?? []).filter((s) => !recognisedFor(s)).length === 1 ? "it" : "them";
  // V812: the other way — the programme leaves SIWES with its courses, whoever has paid or registered
  return `${c.code} is set here as the SIWES course of ${who}: set another course for ${them} first, and then it can be taken off. `
    + `To take ${them} out of SIWES with this course instead, even where students have paid or registered, use End SIWES on ${them === "it" ? "the programme's row" : "each programme's row"}: their payment and registration stand.`;
}

/** what "Not a SIWES course" does, asked before it is done (registration.siwes_mark_course's rules): the course stops charging the SIWES
 *  fee (V777: marking a course starts charging it, taking it off stops), the programmes it was only recognised for wait for a course
 *  again (V802: their students at the level each takes it, named where every one of them carries it), and the attachment semesters
 *  that rest on it end — each named */
export function siwesCourseOffWords(c: Pick<SiwesCatalogueCourse, "code" | "title" | "setFor" | "attachmentFor" | "marked">, names: Record<string, string> = {}): string {
  const recognised = recognisedForWords(c, names);
  const waiting = (c.setFor ?? []).filter(recognisedFor);
  const one = waiting.length === 1;
  const lw = waiting.every((s) => s.level != null) ? levelsWords(waiting.map((s) => s.level)) : "";
  const students = lw ? `${lw} students` : `students at the level ${one ? "it takes" : "each takes"} SIWES`;
  const attachment = attachmentForWords(c, Infinity);
  return `Take ${c.code}${c.title ? ` — ${c.title}` : ""} off the SIWES courses?\n\n`
    + "The portal then reads it as an ordinary course: it stops charging the SIWES registration fee, and no programme comes by it as its SIWES course. "
    + (recognised ? `${one ? "The programme it was written down for" : "The programmes it was written down for"} (${recognised}) ${one ? "waits" : "wait"} for a SIWES course again: `
      + `${one ? "its" : "their"} ${students} are not held to the SIWES course alone until one is set or written down. ` : "")
    + "It stays off, whatever its title says, until it is added here again.\n\n"
    + (attachment ? `Taking it off also ends the attachment semester — the semester that holds the SIWES course alone — of ${attachment}.\n\n` : "")
    + "It is refused while the course is set here as a programme's SIWES course, while a student holds it, in a session still to come or running, on a registration that stands on the SIWES fee, "
    + "while students who have paid or registered for SIWES are reached by it, or while students are registered in an attachment semester it makes. "
    + "To take a programme out of SIWES with its courses where students have paid or registered, use End SIWES on the programme's row: their payment and registration stand.";
}

// ── V812: a programme leaves SIWES with its courses ────────────────────────────────────────────────────────────────────────────

/** V812 (the owner's word of 8 December 2026, with the desk's row of B.Sc. Radiography and Radiation Science: "radiography dont pay for
 *  siwes is a free registration"): the one act of the Academic Office that takes a programme out of SIWES with its SIWES courses while
 *  students of it have paid or registered, which Remove and "Not a SIWES course" refuse. POST /siwes/admin/programmes/end, asked first
 *  with `apply` false (what it would do) and then, with a reason, applied. What stands is kept: no payment, SIWES registration or entry
 *  on one is touched; students held on the course unpaid are no longer asked; new students register the course free.
 *  A course of the answer: `sharedWith`, every other undergraduate programme that carries it, at any level, whether or not it is on this
 *  desk or takes part in a session, and any programme whose desk course it is (taking it off stops charging their students too: the
 *  marker is the catalogue's, one for every programme); `refusal`, why it is not taken now (SIWES_COURSE_SHARED, SIWES_COURSE_IN_USE,
 *  and, once a shared course is allowed, SIWES_COURSE_SHARED_IN_USE) — never shown as a code */
export interface SiwesEndCourse {
  code: string; title?: string | null; units?: number | null;
  /** the curricula whose desk rows name it for the programme (none: a row for every curriculum, or no desk row) */
  curricula?: string[] | null;
  /** on the SIWES courses (the catalogue's marker); a desk row names it for the programme (atDesk) */
  marked?: boolean | null; atDesk?: boolean | null;
  sharedWith?: string[] | null;
  refusal?: "SIWES_COURSE_SHARED" | "SIWES_COURSE_IN_USE" | "SIWES_COURSE_SHARED_IN_USE" | string | null;
}

/** who stands, counted before anything is written, over every planned and current session whether or not the programme is on the desk in
 *  it: `paidOrRegistered` students of the programme with a SIWES payment standing (the old portal's too), a SIWES-page registration, or a
 *  registration of a SIWES course on Course Registration standing on the fee; `siwesPageRegistrations` of them registered on the SIWES page;
 *  `standingOnTheFee` those whose registration of one of the courses taken off, on Course Registration, stands on the fee (counted apart
 *  from the SIWES-page ones; the programme's own students, and only while the entry stands — a dropped or withdrawn one is not counted),
 *  so each of the two lies within `paidOrRegistered`; `heldUnpaid` students of the programme holding one of the courses unpaid (no longer
 *  asked); `openReferences` students with a SIWES payment reference drawn, not paid and not expired */
export interface SiwesEndFacts {
  paidOrRegistered?: number | string | null; siwesPageRegistrations?: number | string | null; standingOnTheFee?: number | string | null;
  heldUnpaid?: number | string | null; openReferences?: number | string | null;
}

/** a refusal of the answer: SIWES_COURSE_SHARED_IN_USE names the other programme (`programme`, its code) whose desk course the course is,
 *  that keeps another SIWES course and has students who paid or registered. `courses` is every course of that programme's desk rows the
 *  act would have cleared (`course` is the first of them, the only one an older answer names): the refusal is the answer for each */
export interface SiwesEndRefusal { code: string; course?: string | null; courses?: string[] | null; programme?: string | null; message?: string | null }

/** what siwes_end_programme answers, preview and applied alike. `nothing`: the programme takes part in no planned or current session,
 *  carries no SIWES course and has no desk place to clear (a desk place naming a course that has ended is cleared by the applied act, so
 *  `nothing` is false for it). `sessions`: the planned and current sessions the programme is on the desk in and so leaves; it may be empty
 *  while students stand (the facts are over every session) */
export interface SiwesEnd {
  programme: string; name?: string | null; apply?: boolean | null; applied?: boolean | null; nothing?: boolean | null;
  sessions?: string[] | null; courses?: SiwesEndCourse[] | null; facts?: SiwesEndFacts | null; refusals?: SiwesEndRefusal[] | null;
}

/** the reason an act of the Academic Office carries: ten characters or more (the database asks it of the applied act); the longest kept */
export const END_REASON_MIN = 10;
export const END_REASON_MAX = 400;

/** what the database refuses in the reason (ten characters or more), said before it is sent; null when it passes */
export function endReasonProblem(reason: string | null | undefined): string | null {
  const r = (reason ?? "").trim();
  if (r.length < END_REASON_MIN) return "Say why the programme leaves SIWES, in ten characters or more.";
  if (r.length > END_REASON_MAX) return `Keep the reason to ${END_REASON_MAX} characters.`;
  return null;
}

/** what the act does, said first */
export const END_WHAT = "End SIWES takes the programme out of every planned and current session, clears its SIWES course on this desk, and takes its SIWES courses off the SIWES courses. "
  + "What stands is kept: no payment, SIWES registration or course on a registration is touched, and a closed session keeps its record.";

/** what changes for students from now on, by what is going to be taken off (`taken`) and what is left (`left`, the courses of the answer
 *  not taken): the new rule only for the courses that stop being SIWES courses, the others charged as before — never "no SIWES fee" said
 *  of a course that stays (D2). Where no course is taken off, the note says plainly that the courses left are charged as before; where
 *  the programme carries no SIWES course at all, that nothing changes in what its students pay */
export function endConsequence(taken: string[] | null | undefined, left: string[] | null | undefined): { title: string; words: string } {
  // a separate course under one shown code (a split by curriculum) is named once
  const off = [...new Set((taken ?? []).map((c) => shownCode(c)))];
  const stay = [...new Set((left ?? []).map((c) => shownCode(c)))];
  const stays = `${listed(stay)} ${stay.length === 1 ? "stays a SIWES course" : "stay SIWES courses"}`;
  if (off.length) {
    return { title: "From now on",
      words: `Its students register ${listed(off)} like ${off.length === 1 ? "any other course" : "any other courses"}, with no SIWES fee, and are no longer held to the SIWES course alone.`
        + (stay.length ? ` ${stays} and ${stay.length === 1 ? "is" : "are"} charged as before.` : "") };
  }
  if (stay.length) return { title: "Charging stays as before", words: `${stays}, so its students pay the SIWES fee for ${stay.length === 1 ? "it" : "them"} as before.` };
  return { title: "Charging stays as before", words: "The programme carries no SIWES course to take off, so nothing changes in what its students pay: a SIWES course they register is charged as before." };
}

/** the tick on a course other programmes also carry: unticked, the course stays a SIWES course */
export const END_SHARED_TICK = "It may stop being charged for those programmes too";

/** the programme's name with its code, or its code alone where the name is not known */
function endNamed(code: string, names: Record<string, string>): string {
  return names[code] ? `${names[code]} (${code})` : code;
}

/** the programmes named, the first few by name and the rest counted: a course in the catalogue may be carried by many */
export function endProgrammesWords(codes: string[] | null | undefined, names: Record<string, string> = {}, most = 6): string {
  const all = (codes ?? []).map((p) => endNamed(p, names));
  return all.length > most ? `${all.slice(0, most).join(", ")} and ${plural(all.length - most, "other programme")}` : listed(all);
}

/** a course as the act lists it: "RAD 416 — Clinical Posting/SIWES (4 units)" */
export function endCourseWords(c: Pick<SiwesEndCourse, "code" | "title" | "units">): string {
  return `${courseLabel(c.code, c.title)}${c.units != null ? ` (${plural(num(c.units), "unit")})` : ""}`;
}

/** where a course comes from, for the line under it: set on this desk (for which curricula), or one the programme carries; and whether it is
 *  on the SIWES courses — a course set here but not on them has only its place on the desk cleared */
export function endCourseDetail(c: Pick<SiwesEndCourse, "curricula" | "marked" | "atDesk">): string {
  const curricula = c.curricula ?? [];
  const where = c.atDesk ? `set here${curricula.length ? ` for ${curricula.join(", ")}` : ""}` : "a SIWES course the programme carries";
  return c.marked === false ? `${where}; not on the SIWES courses` : where;
}

/** why a shared course is not taken unless the officer says so: every other programme that carries it named — whether or not it is on this
 *  desk or takes part in a session, since the catalogue's marker is one for all (V777 charges every undergraduate who registers a marked
 *  course) — and what taking it off does to their students, and to a programme it leaves with no SIWES course */
export function endSharedWords(c: Pick<SiwesEndCourse, "code" | "sharedWith">, names: Record<string, string> = {}): string {
  return `${shownCode(c.code)} is also carried by ${endProgrammesWords(c.sharedWith, names)}. `
    + "Taking it off the SIWES courses stops charging their students the SIWES fee for it too. A programme it leaves with no SIWES course leaves its SIWES sessions too.";
}

/** the courses a refusal is the answer for: those it lists (`courses`), else the one it names (`course`) */
function endRefusalCourses(r: Pick<SiwesEndRefusal, "course" | "courses">): string[] {
  return Array.isArray(r.courses) && r.courses.length ? r.courses : r.course ? [r.course] : [];
}

/** why a shared course stays even where the officer allowed it: it is another programme's SIWES course on this desk, that programme keeps
 *  another SIWES course, and some of its students have paid or registered — taking the course off would leave them bound to a SIWES
 *  semester with no course. The way out: set that programme's SIWES course to its other course first (Set course, on its row), then End
 *  SIWES again. The programme(s) are named by the answer's refusals (`programme`), by name where the desk knows it; never a code.
 *  A refusal names a programme for the courses it lists (`courses`: every desk course of the programme the act would have cleared; an answer
 *  without it names the first only, `course`): a programme that merely carries this course is not named for it by a refusal that is another
 *  course's */
export function endSharedInUseWords(c: Pick<SiwesEndCourse, "code">, refusals: SiwesEndRefusal[] | null | undefined, names: Record<string, string> = {}): string {
  const who = [...new Set((refusals ?? []).filter((r) => r.code === "SIWES_COURSE_SHARED_IN_USE" && !!r.programme && endRefusalCourses(r).includes(c.code)).map((r) => r.programme as string))];
  const one = who.length <= 1;
  return `${shownCode(c.code)} is set on this desk as the SIWES course of ${who.length ? endProgrammesWords(who, names) : "another programme"}, which ${one ? "keeps" : "keep"} another SIWES course, `
    + `and some of ${one ? "its" : "their"} students have paid or registered. It stays a SIWES course for now: `
    + (one ? "set its SIWES course to its other SIWES course first (Set course, on its row of this desk)" : "set their SIWES courses to their other SIWES courses first (Set course, on each row of this desk)")
    + ", then press End SIWES here again.";
}

/** why a course is not taken now: students are registered in the attachment semester it makes */
export function endInUseWords(c: Pick<SiwesEndCourse, "code">): string {
  return `${shownCode(c.code)} stays a SIWES course for now: students are registered in the attachment semester it makes. They finish the semester first, and then it can be taken off.`;
}

/** the sessions the programme leaves */
export function endSessionsWords(sessions: string[] | null | undefined): string {
  const s = sessions ?? [];
  return s.length
    ? `The programme leaves SIWES in ${listed(s)}. A session already closed keeps its record.`
    : "The programme takes part in no planned or current session, so there is none to leave.";
}

/** who stands, in lines: those who paid or registered (their payment and registration stand), of them those registered on the SIWES page
 *  and those whose course on Course Registration stands on the fee, those held on the course unpaid (no longer asked), the references that
 *  can no longer be paid, and that the Bursary may refund a payment while no registration stands on it. The facts are over every planned
 *  and current session, so the words follow them whether or not the programme is in a session: never "No student has paid or registered"
 *  while a count of the facts says one has (D4). Every count is of the programme's own students and the two "of them" counts lie within
 *  `paidOrRegistered`, so the larger of the three is `paidOrRegistered` itself and the headline never says more than the programme has: the
 *  larger is taken only so that no student is "none" where a count says one stands. The "of them" line says each count as it is */
export function endFactsWords(f: SiwesEndFacts | null | undefined): string[] {
  const page = num(f?.siwesPageRegistrations);
  const onFee = num(f?.standingOnTheFee);
  const paid = Math.max(num(f?.paidOrRegistered), page, onFee);
  const unpaid = num(f?.heldUnpaid);
  const open = num(f?.openReferences);
  const lines = [paid > 0
    ? `${plural(paid, "student")} ${paid === 1 ? "has" : "have"} paid or registered: their payment and registration stand.`
    : "No student has paid or registered."];
  if (paid > 0 && (page > 0 || onFee > 0)) {
    lines.push(`Of them, ${[page > 0 ? `${page} registered on the SIWES page` : "", onFee > 0 ? `${onFee} ${onFee === 1 ? "has" : "have"} a SIWES course registered on Course Registration` : ""].filter(Boolean).join(" and ")}.`);
  }
  if (unpaid > 0) lines.push(`${plural(unpaid, "student")} ${unpaid === 1 ? "holds" : "hold"} the course unpaid and will not be asked to pay.`);
  if (open > 0) lines.push(`${plural(open, "student")} ${open === 1 ? "has" : "have"} an open SIWES payment reference that can no longer be paid.`);
  if (paid > 0) lines.push("The Bursary may refund a payment while no registration stands on it.");
  return lines;
}

/** an answer with nothing to end, as the note the dialog shows under its own "Nothing to end" title: the title says it once, so the
 *  sentence does not */
export function endNothingNote(name: string | null | undefined): string {
  return sentence(`${name || "the programme"} takes part in no planned or current session and carries no SIWES course.`);
}

/** the same, said where there is no title over it (the notice after the act) */
export function endNothingWords(name: string | null | undefined): string {
  return `Nothing to end: ${name || "the programme"} takes part in no planned or current session and carries no SIWES course.`;
}

/** an answer that lists no course but is not "nothing" (E6): with a session, only the programme's place in the sessions and on this desk
 *  ends; with none, its place on this desk is all there is — it names a course that has ended, and the act clears it */
export function endNoCourseWords(sessions: string[] | null | undefined): string {
  return (sessions ?? []).length
    ? "The programme carries no SIWES course: only its place in the sessions and on this desk ends."
    : "The programme takes part in no planned or current session and carries no SIWES course, but a SIWES course set for it on this desk names a course that has ended: End SIWES clears it.";
}

/** the officer's choices over the act's courses: those unticked (`off`), the shared ones they allowed to stop being charged for other
 *  programmes too (`shared`), and those the answers say cannot be taken: in use (`inUse`, students registered in the attachment semester
 *  they make) or another programme's desk course with students standing (`sharedInUse`, found only once the shared course is allowed) */
export interface SiwesEndPicks { off: string[]; shared: string[]; inUse: string[]; sharedInUse?: string[] }

export type SiwesEndState = "TAKEN" | "OFF" | "SHARED" | "SHARED_IN_USE" | "IN_USE";

/** what the dialog has been told so far, kept as the reads come in: a refusal is found only under the choice that asks for it (a shared
 *  course is judged for its use only once it is allowed), and the next read, without that choice, no longer carries it. `inUse`: the
 *  courses students are registered in the attachment semester of; `sharedInUse`: the courses that are another programme's desk course
 *  with students standing, with `refusals`, the answers' entries naming those programmes.
 *  `inUse` is the attachment semester's and does not depend on what else is taken, so it is kept for the life of the dialog. `sharedInUse`
 *  and `refusals` do: the database judges that the other programme "keeps another SIWES course" against the courses of the same call, so a
 *  course refused read with some courses is accepted read with others. They are kept only for the officer's choice they were found
 *  under (`choice`, endChoiceKey): within it they only grow, which is what lets the dialog settle; a new choice finds them again, from the
 *  read that asks for every course it takes. `choice` is absent from what was found under none */
export interface SiwesEndLearned { inUse: string[]; sharedInUse: string[]; refusals: SiwesEndRefusal[]; choice?: string }

export const END_LEARNED_NONE: SiwesEndLearned = { inUse: [], sharedInUse: [], refusals: [] };

/** the officer's own choice, apart from what the reads found: the courses unticked, and the shared ones allowed to stop being charged */
export interface SiwesEndChoice { off: string[]; shared: string[] }

export const END_CHOICE_NONE: SiwesEndChoice = { off: [], shared: [] };

/** a course ticked (taken) or unticked */
export function endTick(c: SiwesEndChoice, code: string, on: boolean): SiwesEndChoice {
  return { ...c, off: on ? c.off.filter((x) => x !== code) : c.off.includes(code) ? c.off : [...c.off, code] };
}

/** a shared course allowed, or not allowed, to stop being charged for the other programmes too; allowing is taking it, so an earlier
 *  unticking of it is undone */
export function endAllow(c: SiwesEndChoice, code: string, on: boolean): SiwesEndChoice {
  return { off: on ? c.off.filter((x) => x !== code) : c.off, shared: on ? (c.shared.includes(code) ? c.shared : [...c.shared, code]) : c.shared.filter((x) => x !== code) };
}

/** the choice as one string, whatever the order it was made in */
export function endChoiceKey(c: SiwesEndChoice): string {
  return `${JSON.stringify([...c.off].sort())}|${JSON.stringify([...c.shared].sort())}`;
}

/** the courses an answer refuses because students are registered in the attachment semester they make */
export function endInUseCodes(...answers: (SiwesEnd | null | undefined)[]): string[] {
  const codes = new Set<string>();
  for (const a of answers) for (const c of a?.courses ?? []) if (c.refusal === "SIWES_COURSE_IN_USE") codes.add(c.code);
  return [...codes];
}

/** what the answers add to what is known. The same object comes back when nothing is new, so a state set from it does not render again */
export function endLearn(prev: SiwesEndLearned, ...answers: (SiwesEnd | null | undefined)[]): SiwesEndLearned {
  const inUse = new Set(prev.inUse);
  const sharedInUse = new Set(prev.sharedInUse);
  const refusals = new Map(prev.refusals.map((r) => [`${r.course ?? ""}|${r.programme ?? ""}`, r] as const));
  for (const a of answers) {
    for (const c of a?.courses ?? []) {
      if (c.refusal === "SIWES_COURSE_IN_USE") inUse.add(c.code);
      if (c.refusal === "SIWES_COURSE_SHARED_IN_USE") sharedInUse.add(c.code);
    }
    for (const r of a?.refusals ?? []) if (r.code === "SIWES_COURSE_SHARED_IN_USE") refusals.set(`${r.course ?? ""}|${r.programme ?? ""}`, r);
  }
  if (inUse.size === prev.inUse.length && sharedInUse.size === prev.sharedInUse.length && refusals.size === prev.refusals.length) return prev;
  return { inUse: [...inUse], sharedInUse: [...sharedInUse], refusals: [...refusals.values()], ...(prev.choice !== undefined ? { choice: prev.choice } : {}) };
}

/** what the answers to the read of the choice `choiceKey` add to what is known. What was found under another choice is dropped (the
 *  attachment semesters' `inUse` is kept): the shared-in-use refusals answer the courses of one call, so they are found again by the read
 *  of the new choice, which asks for every course the choice takes. Under one choice what is found only grows, so the dialog settles.
 *  The same object comes back when nothing is new, so a state set from it does not render again */
export function endLearnUnder(prev: SiwesEndLearned, choiceKey: string, ...answers: (SiwesEnd | null | undefined)[]): SiwesEndLearned {
  if (prev.choice === choiceKey) return endLearn(prev, ...answers);
  const learned = endLearn({ inUse: prev.inUse, sharedInUse: [], refusals: [], choice: choiceKey }, ...answers);
  const same = learned.inUse.length === prev.inUse.length && learned.sharedInUse.length === 0 && learned.refusals.length === 0
    && prev.sharedInUse.length === 0 && prev.refusals.length === 0;
  return same ? prev : learned;
}

/** the picks of the officer's choice now: the courses unticked and the shared ones allowed, what is known to be in use, and the courses
 *  found to be another programme's desk course with students standing — only those found under this very choice */
export function endPicksOf(choice: SiwesEndChoice, learned: SiwesEndLearned): SiwesEndPicks {
  return { off: choice.off, shared: choice.shared, inUse: learned.inUse, sharedInUse: learned.choice === endChoiceKey(choice) ? learned.sharedInUse : [] };
}

/** what the dialog's state asks the database: the courses it takes, whether a shared one is allowed, and the key of that read. The dialog
 *  reads again whenever the key is not the one of the answer it shows */
export function endAsk(courses: SiwesEndCourse[] | null | undefined, choice: SiwesEndChoice, learned: SiwesEndLearned): { picks: SiwesEndPicks; send: string[]; sharedOk: boolean; key: string } {
  const picks = endPicksOf(choice, learned);
  const send = endCoursesToSend(courses, picks);
  const sharedOk = endSharedOk(courses, picks);
  return { picks, send, sharedOk, key: endSelectionKey(send, sharedOk) };
}

/** where a course stands: in use (never taken), another programme's desk course with students standing (never taken), shared and not
 *  allowed (not taken), unticked (not taken), or taken */
export function endCourseState(c: Pick<SiwesEndCourse, "code" | "sharedWith" | "refusal">, picks: SiwesEndPicks): SiwesEndState {
  if (c.refusal === "SIWES_COURSE_IN_USE" || picks.inUse.includes(c.code)) return "IN_USE";
  if (c.refusal === "SIWES_COURSE_SHARED_IN_USE" || (picks.sharedInUse ?? []).includes(c.code)) return "SHARED_IN_USE";
  if ((c.sharedWith ?? []).length > 0 && !picks.shared.includes(c.code)) return "SHARED";
  return picks.off.includes(c.code) ? "OFF" : "TAKEN";
}

/** the codes of the courses the act is asked to take off */
export function endCoursesToSend(courses: SiwesEndCourse[] | null | undefined, picks: SiwesEndPicks): string[] {
  return (courses ?? []).filter((c) => endCourseState(c, picks) === "TAKEN").map((c) => c.code);
}

/** whether the officer has allowed a course another programme carries to stop being charged for it too: the act refuses one otherwise */
export function endSharedOk(courses: SiwesEndCourse[] | null | undefined, picks: SiwesEndPicks): boolean {
  return (courses ?? []).some((c) => (c.sharedWith ?? []).length > 0 && endCourseState(c, picks) === "TAKEN");
}

/** the body POST /siwes/admin/programmes/end takes: `courses` null names none (every course the programme carries); an empty list takes
 *  none off */
export function endBody(programmeCode: string, reason: string, apply: boolean, courses: string[] | null, sharedOk: boolean) {
  return { programmeCode, reason: reason.trim(), apply, courses, sharedOk };
}

/** the choice a read answers, as one string: the courses asked to be taken off and whether a shared one is allowed */
export function endSelectionKey(courses: string[], sharedOk: boolean): string {
  return `${JSON.stringify(courses)}|${sharedOk}`;
}

/** said where no course is chosen to be taken off: the programme still leaves its sessions and its place on the desk */
export const END_NO_COURSE = "No course is taken off the SIWES courses: the programme leaves its sessions and its place on this desk, and its courses stay SIWES courses.";

/** what is said when the programme has left, or that there was nothing to end */
export function endDoneWords(r: Partial<SiwesEnd> | null | undefined): { words: string; tone: "ok" | "info" } {
  const name = r?.name || r?.programme || "The programme";
  // nothing was written: said as it is, never "carries no SIWES course" of a programme whose courses all stay SIWES courses
  if (!r?.applied) {
    return { words: (r?.courses ?? []).length ? `Nothing was ended: ${name} takes part in no planned or current session, and its SIWES courses stay SIWES courses.` : endNothingWords(r?.name || r?.programme), tone: "info" };
  }
  const sessions = r.sessions ?? [];
  // a separate course under one shown code (a split by curriculum) is named once, as the dialog's own note names it
  const off = [...new Set((r.courses ?? []).filter((c) => !c.refusal).map((c) => shownCode(c.code)))];
  const parts = [`${name} has left SIWES${sessions.length ? ` in ${listed(sessions)}` : ""}`];
  if (off.length) parts.push(`${listed(off)} ${off.length === 1 ? "is no longer a SIWES course" : "are no longer SIWES courses"}`);
  // no session to leave and no course taken: its place on the desk, set for a course that has ended, was all there was
  else if (!sessions.length) parts.push("its SIWES course set on this desk is cleared");
  return { words: `${parts.join("; ")}. Every payment and registration that stands is kept.`, tone: "ok" };
}

/** the sentence under the SIWES courses: each department's own course, how one comes to be listed, and which of them carry the fee —
 *  every one that has not ended, paid once a session before any is registered (the amount named only once the Bursary has published
 *  it); a course listed only because a programme's SIWES course is set to it is charged to the students that programme holds to
 *  SIWES alone, and an ended course is not charged while it stays ended */
export function siwesCoursesHint(fee: SiwesConfig["fee"] | undefined): string {
  const amount = fee && fee.state === "PUBLISHED" && num(fee.amount) > 0 ? `${naira(fee.amount)} ` : "";
  return "Each department carries SIWES under its own course code and title; a course whose title reads SIWES or Industrial Training is listed "
    + `as it is added to the catalogue. Every course listed here that has not ended carries the ${amount}SIWES registration fee: a student pays it once a session, before registering any of them, `
    + "whatever the programme, level or semester. A course listed only because it is set as a programme's SIWES course is charged to the students that programme holds to SIWES alone, "
    + "and an ended course is not charged while it stays ended. Adding a course here starts charging it; taking one off stops.";
}

/** what adding a course here does for the programmes taking SIWES: a programme still waiting whose own structure carries it at 300 Level
 *  or above (V802; 300 Level alone before) and whose Second Semester at that level is the SIWES semester is given it as its course;
 *  every other is left as it is, the row saying what is found; nothing written down moves */
export const SIWES_COURSE_ADD_HINT = "As a course is added here, a programme still waiting for a SIWES course whose own structure carries it at 300 Level or above, "
  + "and whose Second Semester at that level is the SIWES semester, is given it as its course; "
  + "every other programme is left as it is, its row saying what is found. A course already set or written down for a programme is not moved.";

/** V802: what the desk's Add a programme list says of a programme that could take SIWES — the level its structure carries a Second
 *  Semester SIWES course at, and whether that semester is the SIWES course alone or carries other courses beside it (binding such a
 *  semester leaves its students unable to register the others); the name and code alone where the answer says nothing */
export function candidateWords(c: Pick<SiwesCandidate, "code" | "name" | "levels" | "attachment">): string {
  const lw = levelsWords(c.levels);
  const how = !lw ? "" : c.attachment === true ? ", the SIWES course alone" : c.attachment === false ? ", beside other courses" : "";
  return `${c.name} (${c.code})${lw ? ` — SIWES at ${lw}${how}` : ""}`;
}

/** V802: the hint under the Add a programme list */
export const ADD_PROGRAMME_HINT = "Undergraduate programmes not yet taking SIWES this session, each with the level its structure carries a Second Semester SIWES course at. "
  + "A programme whose students are on SIWES is added whether or not its SIWES course is known yet. "
  + "A programme whose SIWES semester also carries other required courses is better left out: its students pay the SIWES fee and register the course on Course Registration, with their other courses.";

/** V802: the Statistics tile's line under Eligible — the level the programmes taking SIWES are held at (the period's `levels`): one
 *  level named; several, each programme at its own */
export function eligibleTileWords(levels: number[] | null | undefined): string {
  const all = [...new Set(levels ?? [])];
  if (all.length === 1) return `${all[0]} Level, a programme taking SIWES`;
  const lw = levelsWords(all);
  return `A programme taking SIWES, at the level it takes SIWES${lw ? ` (${lw})` : ""}`;
}

export function sessionNames(list: (string | { name: string })[] | null | undefined): string[] {
  return (list ?? []).map((s) => (typeof s === "string" ? s : s.name)).filter(Boolean);
}

/** the offices that set the SIWES period, programmes and courses (the API's and the database's setters) */
export const SIWES_SETTERS = ["academic", "registrar", "dregistrar", "super"];

export interface PeriodForm {
  state: string; registrationOpens: string; registrationCloses: string; trainingStarts: string; trainingEnds: string; durationMonths: string; note: string;
}

/** what the database will refuse in a period, said before it is sent (the database checks again) */
export function periodProblems(f: PeriodForm): string[] {
  const out: string[] = [];
  const months = Number(f.durationMonths);
  if (!f.durationMonths || !Number.isInteger(months) || months < 1 || months > 12) out.push("The duration is a whole number of months, 1 to 12.");
  if (f.state === "OPEN") {
    if (!f.registrationOpens || !f.registrationCloses) out.push("Opening registration needs the opening and closing dates.");
    if (!f.trainingStarts || !f.trainingEnds) out.push("Opening registration needs the training's start and expected completion dates.");
  }
  if (f.registrationOpens && f.registrationCloses && f.registrationOpens > f.registrationCloses) out.push("Registration closes on or after the day it opens.");
  if (f.trainingStarts && f.trainingEnds && f.trainingStarts >= f.trainingEnds) out.push("Training ends after it starts.");
  return out;
}

export function emptyPeriodForm(p: SiwesPeriod | null | undefined): PeriodForm {
  return {
    state: p?.state ?? "DRAFT",
    registrationOpens: p?.registrationOpens?.slice(0, 10) ?? "",
    registrationCloses: p?.registrationCloses?.slice(0, 10) ?? "",
    trainingStarts: p?.trainingStarts?.slice(0, 10) ?? "",
    trainingEnds: p?.trainingEnds?.slice(0, 10) ?? "",
    durationMonths: String(p?.durationMonths ?? 6),
    note: p?.note ?? "",
  };
}

/** the desk's lists: ELIGIBLE (the default, sent when the address names none) and ALL (every student of the programmes taking SIWES at
 *  the level each takes it — V802 — the ineligible with their reasons: the API is sent no status) beside the API's own */
export const STATUSES = ["ELIGIBLE", "PAID", "UNPAID", "REGISTERED", "NOT_REGISTERED", "ALL"] as const;
export type SiwesStatus = (typeof STATUSES)[number];

export const STATUS_WORD: Record<SiwesStatus, string> = {
  ELIGIBLE: "Eligible students",
  PAID: "Paid",
  UNPAID: "Yet to pay",
  REGISTERED: "Registered",
  NOT_REGISTERED: "Yet to register",
  ALL: "All students in SIWES programmes",
};

/** the list the address asks for: ELIGIBLE when it names none */
export function shownStatus(status: string | null | undefined): SiwesStatus {
  return (STATUSES as readonly string[]).includes(status ?? "") ? (status as SiwesStatus) : "ELIGIBLE";
}

/** the status the API is sent for the list the address asks for: ELIGIBLE by default, nothing for ALL */
export function apiStatus(status: string | null | undefined): string | undefined {
  const s = shownStatus(status);
  return s === "ALL" ? undefined : s;
}

export const SOURCES = ["PORTAL", "OLD_PORTAL"] as const;
export const SOURCE_WORD: Record<string, string> = { PORTAL: "Portal", OLD_PORTAL: "Old portal" };

export function sourceWord(s: string | null | undefined): string {
  return s ? SOURCE_WORD[s] ?? s : "";
}

export interface SiwesStudentRow {
  studentId: string; matricNo: string | null; name: string; programmeCode: string | null; programme: string | null;
  department: string | null; faculty: string | null; level: number | null;
  /** registration.siwes_reasons empty, and the reasons when not (absent from an older answer) */
  eligible?: boolean | null; reasons?: string[] | null;
  paid: boolean; paymentSource: string | null; paymentReference: string | null; paidAt: string | null; amount: Money;
  registered: boolean; registeredAt: string | null; courseCode: string | null;
}

export interface SiwesStudentPage { total: number; page: number; size: number; rows: SiwesStudentRow[] }

/** "Not eligible: Not 300 Level, No SIWES course set" — the short word of each reason */
export function notEligibleWords(reasons: string[] | null | undefined): string {
  const w = reasonsToSay(reasons).map((r) => REASON_SHORT[r] ?? r.replaceAll("_", " ").toLowerCase());
  return w.length ? `Not eligible: ${w.join(", ")}` : "Not eligible";
}

/** where a student on the desk stands: registered, paid and not registered, not paid — or, for a student of a programme taking SIWES
 *  who is not eligible and has paid nothing, why not (never "Yet to pay": they owe nothing). V812: the roster's reasons are the
 *  configuration's (registration.siwes_reasons_at), never NO_SIWES_COURSE, and after End SIWES it lists only the students registered on
 *  the SIWES page, so no state of this list speaks of a programme that has left SIWES: the detail of a listed student does (siwesDetailNote),
 *  and the Bursary's payment list carries the money of one who only paid */
export function rowState(r: Pick<SiwesStudentRow, "paid" | "registered" | "eligible" | "reasons">): [string, "ok" | "warn" | "bad" | "grey"] {
  if (r.registered) return ["Registered", "ok"];
  if (r.paid) return ["Paid, not registered", "warn"];
  if (r.eligible === false) return [notEligibleWords(r.reasons), "grey"];
  return ["Yet to pay", "bad"];
}

/** a faculty, department or programme of the figures: unpaid and notRegistered are the API's own counts (eligible students yet to pay
 *  or register), which a paid or registered student no longer eligible does not enter */
export interface SiwesGroup {
  code: string | null; name: string | null; eligible: number; paid: number; registered: number;
  unpaid?: number | null; notRegistered?: number | null;
}

export interface SiwesStats {
  eligible: number; paid: number; registered: number; unpaid: number; notRegistered: number;
  amountPaid: Money; amountOutstanding: Money;
  byFaculty: SiwesGroup[]; byDepartment: SiwesGroup[]; byProgramme: SiwesGroup[];
}

/** the desk's filters as the address carries them */
export interface SiwesFilters {
  session?: string; faculty?: string; department?: string; programme?: string; status?: string; q?: string; source?: string;
}

const CODE = /^[A-Za-z0-9 _./-]{1,40}$/;

export function readSiwesFilters(p: Record<string, string | string[] | undefined>): SiwesFilters {
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string).trim() : "");
  const out: SiwesFilters = {};
  if (/^\d{4}\/\d{4}$/.test(s("session"))) out.session = s("session");
  for (const k of ["faculty", "department", "programme"] as const) if (CODE.test(s(k))) out[k] = s(k);
  // ELIGIBLE is the default and stays out of the address
  if ((STATUSES as readonly string[]).includes(s("status")) && s("status") !== "ELIGIBLE") out.status = s("status");
  if ((SOURCES as readonly string[]).includes(s("source"))) out.source = s("source");
  if (s("q")) out.q = s("q").slice(0, 80);
  return out;
}

/** the filters (and a page) as a query string for the API or a link: empty ones left out */
export function siwesQuery(f: SiwesFilters, extra: Record<string, string | number | undefined | null> = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  return q.toString();
}

/** the University's structure as /ref/structure answers it (bounded by the API to the office: a Head of Department's own faculty and
 *  department alone) */
export interface UnitTree {
  faculties: { code: string; name: string; departments: { code: string; name: string; programmes: { code: string; name: string; archived?: boolean }[] }[] }[];
}

export type Opt = [string, string];

/** the faculties, departments and programmes a SIWES list may be filtered by: the structure the office reads, narrowed by the faculty and
 *  department chosen; the programmes are those taking SIWES when the configuration names any */
export function unitOptions(tree: UnitTree, f: Pick<SiwesFilters, "faculty" | "department">, configured: string[] = []): { faculties: Opt[]; departments: Opt[]; programmes: Opt[] } {
  const only = new Set(configured);
  const facs = tree.faculties;
  const depts = facs.filter((x) => !f.faculty || x.code === f.faculty).flatMap((x) => x.departments);
  const progs = depts.filter((d) => !f.department || d.code === f.department).flatMap((d) => d.programmes)
    .filter((p) => !p.archived && (!only.size || only.has(p.code)));
  return {
    faculties: facs.map((x) => [x.code, x.name]),
    departments: depts.map((d) => [d.code, d.name]),
    programmes: progs.map((p) => [p.code, p.name]),
  };
}

/** the words of the filters, for a list's subtitle and an export's: "2025/2026 · Faculty of Science · Paid" */
export function scopeWords(f: SiwesFilters, o: { faculties: Opt[]; departments: Opt[]; programmes: Opt[] }, more: (string | null | undefined)[] = []): string {
  const nameOf = (list: Opt[], code: string | undefined) => (code ? list.find(([c]) => c === code)?.[1] ?? code : null);
  return [f.session, nameOf(o.faculties, f.faculty), nameOf(o.departments, f.department), nameOf(o.programmes, f.programme), ...more].filter(Boolean).join(" · ");
}

export const STUDENT_HEAD = ["Matric Number", "Name", "Faculty", "Department", "Programme", "Level", "Session", "Semester", "SIWES Course",
  "Status", "Fee Paid", "Amount (₦)", "Payment Date", "Payment Reference", "Payment Source", "Registered", "Registration Date"];

const dayOnly = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

/** a desk row as the Excel workbook and the printed list carry it: its status as the screen words it (an ineligible student's reasons) */
export function studentLine(r: SiwesStudentRow, session: string): (string | number | null)[] {
  return [r.matricNo ?? "", r.name, r.faculty ?? "", r.department ?? "", r.programme ?? r.programmeCode ?? "", r.level ?? "", session, "Second",
    r.courseCode ?? "", rowState(r)[0], r.paid ? "Yes" : "No", r.paid ? num(r.amount) : "", dayOnly(r.paidAt), r.paymentReference ?? "", sourceWord(r.paymentSource),
    r.registered ? "Yes" : "No", dayOnly(r.registeredAt)];
}

export const GROUP_HEAD = ["Name", "Code", "Eligible", "Paid", "Yet to Pay", "Registered", "Yet to Register"];

/** a group as the screen and its exports print it: yet to pay and yet to register as the API counts them, the same as the tiles; worked
 *  out from eligible only for an answer that does not carry them */
export function groupLine(g: SiwesGroup): (string | number)[] {
  const unpaid = g.unpaid != null ? num(g.unpaid) : Math.max(0, num(g.eligible) - num(g.paid));
  const notRegistered = g.notRegistered != null ? num(g.notRegistered) : Math.max(0, num(g.eligible) - num(g.registered));
  return [g.name ?? g.code ?? "", g.code ?? "", num(g.eligible), num(g.paid), unpaid, num(g.registered), notRegistered];
}

/** a session of a student's SIWES record, as registration.siwes_student_detail's history[] carries it: the payment that settled the
 *  session's fee and the SIWES registration, each or both */
export interface SiwesHistoryRow {
  session: string;
  paid: { reference: string | null; amount: Money; receiptNo?: string | null; paidAt?: string | null; at?: string | null; source?: string | null } | null;
  registration: { id?: string; at?: string | null; registeredAt?: string | null; status?: string | null; courseCode?: string | null } | null;
}

// ── V777: SIWES courses on a registration of the session with no SIWES fee paid — the Bursary's list ─────────────────────────────

/** a SIWES course standing on a registration of the session whose student has paid no SIWES fee (GET /api/v1/siwes/admin/unpaid-entries;
 *  registration.siwes_entries_unpaid): those who registered one before every SIWES course carried the fee are asked to pay it now.
 *  `payable`: the SIWES page asks them for the fee now (the session is their current one) */
export interface SiwesUnpaidEntry {
  studentId: string; matricNo: string | null; name: string; programme: string | null; currentLevel: number | null;
  courseCode: string; courseTitle: string | null; level: number | null; semester: number | null;
  registrationStatus: string | null; payable: boolean;
}

/** a row of the list read from the names the API gives it (camelCase, or the database's own) */
export function unpaidEntry(raw: Record<string, unknown>): SiwesUnpaidEntry {
  const pick = (...ks: string[]) => { for (const k of ks) if (raw[k] != null && raw[k] !== "") return raw[k]; return null; };
  const text = (...ks: string[]) => { const v = pick(...ks); return v == null ? null : String(v); };
  const int = (...ks: string[]) => { const v = pick(...ks); const n = v == null ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
  return {
    studentId: text("studentId", "student_id") ?? "", matricNo: text("matricNo", "matric_no", "matric"), name: text("name") ?? "",
    programme: text("programme"), currentLevel: int("currentLevel", "current_level"),
    courseCode: text("courseCode", "course_code") ?? "", courseTitle: text("courseTitle", "course_title"),
    level: int("level"), semester: int("semester"), registrationStatus: text("registrationStatus", "registration_status"),
    payable: raw.payable === true,
  };
}

/** the answer's rows: the array the API sends (or the rows of a page), each read; nothing from an answer that is neither */
export function unpaidEntries(raw: unknown): SiwesUnpaidEntry[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { rows?: unknown }).rows) ? (raw as { rows: unknown[] }).rows : [];
  return list.filter((r): r is Record<string, unknown> => !!r && typeof r === "object").map(unpaidEntry);
}

/** the page the API answers ({ rows, total, students }: it pages the list as the desk's students are paged): how many rows there are in
 *  all (null from an answer that does not say, as a bare array does not) — so a screen fetches the pages that follow */
export function unpaidTotal(raw: unknown): number | null {
  const t = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { total?: unknown }).total : null;
  return t == null || t === "" || !Number.isFinite(Number(t)) ? null : Number(t);
}

/** where the course is taught, "300 Level, First Semester": the registration's own level and semester */
export function unpaidWhere(r: Pick<SiwesUnpaidEntry, "level" | "semester">): string {
  return courseWhere({ level: r.level, semester: r.semester });
}

/** where a student on the list stands: asked to pay now, or not asked in this session (it is not their current one) */
export function unpaidStanding(r: Pick<SiwesUnpaidEntry, "payable">): [string, "bad" | "grey"] {
  return r.payable ? ["Asked to pay now", "bad"] : ["Not asked in this session", "grey"];
}

/** the figures over the list: the courses, the students holding them (each once), those asked to pay now, and what they owe at the
 *  fee in force (null while none is published) */
export function unpaidTotals(rows: Pick<SiwesUnpaidEntry, "studentId" | "payable">[], fee: Money | null | undefined): { entries: number; students: number; payable: number; owed: number | null } {
  const students = new Set(rows.map((r) => r.studentId));
  const payable = new Set(rows.filter((r) => r.payable).map((r) => r.studentId));
  const amount = fee == null || fee === "" ? null : num(fee);
  return { entries: rows.length, students: students.size, payable: payable.size, owed: amount != null && amount > 0 ? payable.size * amount : null };
}

export const UNPAID_WORDS = "Students who hold a SIWES course on a registration of the session and have paid no SIWES fee for it. Every SIWES course carries the fee, "
  + "paid once a session; a student who registered a course before the rule is asked to pay it now, on the SIWES page. Nothing here changes a registration.";

export const UNPAID_HEAD = ["Matric Number", "Name", "Programme", "Level", "SIWES Course", "Title", "Course Level", "Semester", "Registration", "Status"];

/** a row of the list as the Excel workbook and the printed list carry it */
export function unpaidLine(r: SiwesUnpaidEntry): (string | number | null)[] {
  return [r.matricNo ?? "", r.name, r.programme ?? "", r.currentLevel ?? "", r.courseCode, r.courseTitle ?? "", r.level ?? "",
    r.semester != null ? semesterWords(String(r.semester)) : "", r.registrationStatus ? capital(r.registrationStatus) : "", unpaidStanding(r)[0]];
}

export const HISTORY_HEAD = ["Session", "Fee paid", "Registration"];

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** a history row as its three columns: the session; the fee paid (reference, amount, date, the old portal named); the registration
 *  (course, status, date) */
export function historyLine(h: SiwesHistoryRow): [string, string, string] {
  const p = h.paid;
  const paidAt = p ? p.paidAt ?? p.at ?? null : null;
  const r = h.registration;
  return [
    h.session,
    p ? [p.reference ?? "No reference", naira(p.amount), paidAt ? dateWord(paidAt) : null, p.source === "OLD_PORTAL" ? "old portal" : null].filter(Boolean).join(" · ") : "Not paid",
    r ? [r.courseCode ?? "SIWES course", r.status ? capital(r.status) : null, (r.registeredAt ?? r.at) ? dateWord(r.registeredAt ?? r.at) : null].filter(Boolean).join(" · ") : "Not registered",
  ];
}

// ── V802: a student a session behind, included by the Academic Office ───────────────────────────────────────────────────────────

/** a SIWES course as an inclusion names it: the level the student's programme takes it at, and its semester (by its number) */
export interface SiwesAllowanceCourse {
  code: string; title?: string | null; state?: string | null; marked?: boolean | null; level?: number | null; semester?: number | string | null;
}

/** a student the Academic Office included for a session's SIWES fee (registration.siwes_allowance_json): the course, why, who and when;
 *  ended (never deleted) with why. `paid`: a SIWES payment of the student's settles the session's fee; `held`: the course is on a
 *  registration of the session */
export interface SiwesAllowance {
  id: string; studentId: string; matricNo: string | null; name: string;
  programmeCode?: string | null; programme?: string | null; departmentCode?: string | null; facultyCode?: string | null;
  level?: number | null; curriculum?: string | null; session: string;
  course: SiwesAllowanceCourse; reason: string;
  setAt?: string | null; setOffice?: string | null; setBy?: string | null;
  endedAt?: string | null; endedOffice?: string | null; endedBy?: string | null; endReason?: string | null;
  paid?: boolean | null; held?: boolean | null;
}

/** a student the record suggests (registration.siwes_allowance_candidates): a deferment fee paid on the old portal (its sessions) or a
 *  deferment on the portal (its references), a SIWES course of their programme below their level now (the one suggested), no SIWES course
 *  on the portal's records; what the office weighs: the sessions SIWES was paid in (`siwesPaidSessions`: they may have taken it then) and
 *  whether the portal holds any registration of theirs (`portalHistory`: the old portal's history is loaded only in part) */
export interface SiwesAllowanceCandidate {
  studentId: string; matricNo: string | null; name: string;
  programmeCode?: string | null; programme?: string | null; departmentCode?: string | null; facultyCode?: string | null;
  level?: number | null; curriculum?: string | null;
  course: { code: string; title?: string | null; level?: number | null };
  defermentFeeSessions?: string | null; deferments?: string | null; paid?: boolean | null;
  siwesPaidSessions?: string | null; portalHistory?: boolean | null;
}

/** what GET /api/v1/siwes/admin/allowances answers: the session's inclusions (active first) and the students the record suggests, bound
 *  to the acting office's unit; `access.set`, whether the office includes and ends */
export interface SiwesAllowanceView {
  session: string; allowances: SiwesAllowance[]; candidates: SiwesAllowanceCandidate[]; access?: { set?: boolean; read?: boolean } | null;
  /** the University's current session: a student is included for the session that is theirs, so the desk includes in this one alone */
  currentSession?: string | null;
}

/** a live SIWES course of a student's programme, as the desk includes them (registration.siwes_allow_options): the level the programme
 *  takes it at, its semester, and whether it is in the student's reach already (`why`: how), passed, or included */
export interface SiwesAllowOption {
  code: string; title?: string | null; units?: number | null; level?: number | null; semester?: number | string | null; curriculum?: string | null;
  inReach?: boolean | null; why?: string | null; passed?: boolean | null; included?: boolean | null;
  /** what the database would refuse it for: NOT_BELOW (at or above the student's level), PASSED, INCLUDED, IN_REACH; null when it may be included */
  refusal?: "NOT_BELOW" | "PASSED" | "INCLUDED" | "IN_REACH" | string | null;
}

/** one student as GET /api/v1/siwes/admin/allowances/student answers: who they are, the session that is theirs, whether the SIWES fee is
 *  theirs at all (`subject`) and whether SIWES binds them (`bound`), and the SIWES courses of their programme */
export interface SiwesAllowOptions {
  studentId: string; matricNo: string | null; name: string;
  programmeCode?: string | null; programme?: string | null; departmentCode?: string | null; facultyCode?: string | null;
  level?: number | null; curriculum?: string | null; status?: string | null; session?: string | null;
  subject?: boolean | null; bound?: boolean | null;
  courses: SiwesAllowOption[];
}

/** the note over the desk's Students included tab: who is included, what it does, and what ending it does */
export const INCLUDED_WORDS = "A student a session behind — a deferment on the old portal or the portal, or a step down — whose SIWES course lies below their level now "
  + "can neither pay the SIWES fee for it nor add it. The Academic Office includes such a student here, for the session that is theirs: the course is then theirs to pay for "
  + "on the SIWES page and to register on Course Registration. Ending an inclusion takes the course out of their reach; a payment made meanwhile stands.";

/** the sentence over the students the record suggests */
export const SUGGESTED_WORDS = "Students in study who paid a deferment fee on the old portal or hold a deferment on the portal, whose programme carries a SIWES course below their level now, "
  + "with no SIWES course on the portal's records and none they can pay for already. The old portal's history is on the portal only in part: check each student "
  + "(an earlier SIWES payment is shown) before including them. Nothing is done until a student is included.";

/** what else the record holds of a suggested student that the office weighs: an earlier SIWES payment (they may have taken SIWES then), and a
 *  student the portal holds no registration of (their history is the old portal's alone) */
export function candidateFlags(c: Pick<SiwesAllowanceCandidate, "siwesPaidSessions" | "portalHistory">): string[] {
  return [c.siwesPaidSessions ? `Paid SIWES in ${c.siwesPaidSessions}: they may have taken it then` : null,
    c.portalHistory === false ? "No registration of theirs on the portal: their history is the old portal's" : null].filter((x): x is string => !!x);
}

/** the session the desk includes in: the University's current one (a student is included for the session that is theirs); a note for any other */
export function includeSessionNote(view: Pick<SiwesAllowanceView, "session" | "currentSession"> | null | undefined): string | null {
  if (!view || !view.currentSession || view.session === view.currentSession) return null;
  return `A student is included for the session that is theirs: choose ${view.currentSession} to include or end. ${view.session} is shown as it stands.`;
}

/** "RAD 416 Clinical Posting": an included or suggested course by its code (no curriculum mark) and title */
export function allowanceCourseWords(c: Pick<SiwesAllowanceCourse, "code" | "title">): string {
  return `${shownCode(c.code)}${c.title ? ` ${c.title}` : ""}`;
}

/** where an included course is taken: "400 Level, Second Semester" (either half alone where the answer is short of the other) */
export function allowanceCourseWhere(c: Pick<SiwesAllowanceCourse, "level" | "semester">): string {
  return [c.level != null ? `${c.level} Level` : "", c.semester != null && c.semester !== "" ? semesterWords(String(c.semester)) : ""].filter(Boolean).join(", ");
}

/** an inclusion ended (it stays listed, after those in force) */
export function allowanceEnded(a: Pick<SiwesAllowance, "endedAt">): boolean {
  return !!a.endedAt;
}

/** when and by whom a student was included: "6 December 2026 · OKAFOR, Chidi (academic)" — never a person's id */
export function allowanceSetWords(a: Pick<SiwesAllowance, "setAt" | "setBy" | "setOffice">): string {
  return [a.setAt ? dateWord(a.setAt) : null, byWords(a.setBy, a.setOffice) || null].filter(Boolean).join(" · ");
}

/** an ended inclusion in words: "Ended 8 December 2026 by OKAFOR, Chidi (academic): included in error"; null while it is in force */
export function allowanceEndedWords(a: Pick<SiwesAllowance, "endedAt" | "endedBy" | "endedOffice" | "endReason">): string | null {
  if (!a.endedAt) return null;
  const by = byWords(a.endedBy, a.endedOffice);
  return `Ended ${dateWord(a.endedAt)}${by ? ` by ${by}` : ""}${a.endReason ? `: ${a.endReason}` : ""}`;
}

/** the pills of an inclusion: the fee paid or not, the course on a registration of the session or not; an ended one is said ended, with
 *  only what still stands (a payment made meanwhile, a course already on a registration), greyed */
export function allowancePills(a: Pick<SiwesAllowance, "endedAt" | "paid" | "held">): [string, "ok" | "warn" | "grey"][] {
  if (a.endedAt) {
    return [["Ended", "grey"], ...(a.paid ? [["Fee paid", "grey"] as [string, "grey"]] : []), ...(a.held ? [["On a registration", "grey"] as [string, "grey"]] : [])];
  }
  return [a.paid ? ["Fee paid", "ok"] : ["Fee not paid", "warn"], a.held ? ["On a registration", "ok"] : ["Not on a registration", "grey"]];
}

/** the count over the inclusions: "2 included · 1 ended" */
export function allowanceSummary(list: Pick<SiwesAllowance, "endedAt">[] | null | undefined): string {
  const all = list ?? [];
  const ended = all.filter((a) => !!a.endedAt).length;
  const active = all.length - ended;
  return `${active.toLocaleString("en-NG")} included${ended ? ` · ${ended.toLocaleString("en-NG")} ended` : ""}`;
}

/** what the record says of a suggested student: "Deferment fee paid on the old portal (2023/2024); deferment on the portal (DEF-25-0001)" */
export function candidateRecordWords(c: Pick<SiwesAllowanceCandidate, "defermentFeeSessions" | "deferments">): string {
  const parts = [c.defermentFeeSessions ? `deferment fee paid on the old portal (${c.defermentFeeSessions})` : null,
    c.deferments ? `deferment on the portal (${c.deferments})` : null].filter(Boolean);
  return parts.length ? sentence(parts.join("; ")) : "—";
}

/** the reason the Include dialog offers for a suggested student, from the record — the officer may change it before including */
export function candidateReason(c: Pick<SiwesAllowanceCandidate, "defermentFeeSessions" | "deferments">): string {
  const parts = [c.defermentFeeSessions ? `deferment on the old portal (fee paid ${c.defermentFeeSessions})` : null,
    c.deferments ? `deferment on the portal (${c.deferments})` : null].filter(Boolean);
  return (parts.length ? sentence(parts.join("; ")) : "A session behind: the SIWES course lies below the student's level").slice(0, 600);
}

/** what the database refuses in a reason (SIWES_ALLOW_REASON; the API's 3 to 600 characters), said before it is sent; null when it passes */
export function allowReasonProblem(reason: string | null | undefined): string | null {
  const r = (reason ?? "").trim();
  if (r.length < 3) return "Say why, in a few words (at least 3 characters).";
  if (r.length > 600) return "Keep the reason to 600 characters.";
  return null;
}

/** how a course is already in a student's reach, in the office's words (registration.siwes_reach's `why`) */
const REACH_WHY: Record<string, string> = {
  HELD: "on a registration of the session",
  CARRYOVER: "owed as a carry-over",
  STRUCTURE: "at the student's level in the programme's structure",
  DEFERRED: "set aside by a deferment on the portal",
  ALLOWED: "included",
};

/** whether a SIWES course of the student's programme may be chosen in the Include dialog — not one passed, included already, or in their
 *  reach already (the database refuses each: SIWES_ALLOW_PASSED, SIWES_ALLOW_NOT_NEEDED) — and what is said beside one that may not */
export function allowOptionState(o: Pick<SiwesAllowOption, "inReach" | "why" | "passed" | "included" | "refusal">): { selectable: boolean; word: string } {
  if (o.refusal === "NOT_BELOW") return { selectable: false, word: "Not below the student's level: not one to include them for" };
  if (o.passed) return { selectable: false, word: "Passed" };
  if (o.included) return { selectable: false, word: "Included already" };
  if (o.inReach) return { selectable: false, word: `In reach already${o.why && REACH_WHY[o.why] ? `: ${REACH_WHY[o.why]}` : ""}` };
  return { selectable: true, word: "" };
}

/** the course the Include dialog starts on: the one asked for (a suggestion's) where it may be chosen, else the only one that may be;
 *  none otherwise — never a guess among several */
export function allowPick(o: Pick<SiwesAllowOptions, "courses"> | null | undefined, preferred?: string | null): string {
  const open = (o?.courses ?? []).filter((c) => allowOptionState(c).selectable);
  if (preferred && open.some((c) => c.code === preferred)) return preferred;
  return open.length === 1 ? open[0].code : "";
}

/** what the Include dialog says of a student nobody includes, before anything is sent (the database refuses them: SIWES_ALLOW_STUDENT,
 *  SIWES_ALLOW_NOT_NEEDED); or of one with no course left to include; null where a course may be chosen */
export function allowOptionsNote(o: Pick<SiwesAllowOptions, "subject" | "bound" | "session" | "courses">): { tone: "info" | "bad"; title: string; words: string } | null {
  const s = o.session ?? "the session";
  if (o.subject === false) {
    return { tone: "bad", title: "The SIWES fee is not theirs", words: "The student is not an undergraduate in study, or is of the Centre for Continuing Education: nobody includes them." };
  }
  if (o.bound === true) {
    return { tone: "info", title: "SIWES binds this student", words: `SIWES binds the student's Second Semester of ${s}: their SIWES course is registered on their SIWES page, and nobody includes them.` };
  }
  if (!(o.courses ?? []).length) {
    return { tone: "info", title: "No SIWES course in the programme", words: "The student's programme carries no live SIWES course to include them for." };
  }
  if (!o.courses.some((c) => allowOptionState(c).selectable)) {
    return { tone: "info", title: "Nothing left to include", words: "Each SIWES course of the student's programme is in their reach already, passed, included, or not below their level." };
  }
  return null;
}

/** what ending an inclusion does, asked before it is done */
export function allowEndWords(a: Pick<SiwesAllowance, "name" | "session" | "course" | "paid">): string {
  if (a.paid) {
    return `${a.name} has paid the SIWES fee for ${a.session}. The payment stands, and with it they can still register ${shownCode(a.course.code)} on Course Registration: `
      + "ending the inclusion takes away nothing they have paid for. A course already on their registration is not taken off.";
  }
  return `${a.name} can then no longer pay the SIWES fee for ${shownCode(a.course.code)} in ${a.session}, nor add it on Course Registration, unless it comes into their reach another way. `
    + "A course already on their registration is not taken off.";
}

// ── the Bursary ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a restatement of the fee waiting for the Bursar: the published amount stays in force until it is published */
export interface SiwesFeeDraft { amount: Money; note?: string | null; by?: string | null; byName?: string | null; at?: string | null }

/** a change on the fee's history (finance.siwes_fee_view): `by` is the person's id, never shown; `byName` their name */
export interface SiwesFeeChange {
  action: string | null; amount: Money; wasAmount?: Money; wasState?: string | null; note?: string | null;
  by?: string | null; byName?: string | null; office?: string | null; at: string | null;
}

/** what GET /api/v1/finance/siwes/fee answers: the fee in force (amount and state), the draft waiting beside it, and every change */
export interface SiwesFeeView {
  session: string; amount: Money; state: "DRAFT" | "PUBLISHED" | string | null;
  publishedAt?: string | null; publishedBy?: string | null; publishedByName?: string | null;
  draft?: SiwesFeeDraft | null;
  note?: string | null;
  history: SiwesFeeChange[];
}

export const FEE_STATERS = ["bursar", "studentaccounts", "super"];
export const FEE_PUBLISHERS = ["bursar", "super"];

export const FEE_STATE_WORD: Record<string, [string, "grey" | "ok" | "warn"]> = {
  DRAFT: ["Draft", "warn"],
  PUBLISHED: ["Published", "ok"],
};

const given = (m: Money) => m != null && m !== "";

/** K13: the refund desk refunds a SIWES payment whole or not at all (a smaller proposal is refused REFUND_SIWES_PART, the fee being all
 *  or nothing), and once (V762, K36: more than is left on it is refused REFUND_SIWES_GIVEN_BACK): what the proposal form says beside the
 *  amount, for a payment whose purpose is SIWES; part (shown as a fault) when the amount typed differs, in the words of the refusal it meets */
export function siwesRefundHint(purpose: string | null | undefined, paid: Money, typed: Money): { words: string; part: boolean } | null {
  if (!isSiwesPurpose(purpose) || !given(paid)) return null;
  const part = given(typed) && num(typed) !== num(paid);
  const why = !part ? "" : num(typed) > num(paid) ? "; more than was paid is refused" : "; a part is refused";
  return { part, words: `A SIWES registration fee is refunded once, whole or not at all: the whole ${naira(paid)} of the payment${why}.` };
}

/** the fee in force (published: what students pay) and the restatement waiting for the Bursar, apart. A fee never published is its
 *  draft alone; a DRAFT answer carrying no draft is read as that draft. */
export function feeStanding(v: SiwesFeeView | null | undefined): {
  inForce: { amount: Money; at: string | null; byName: string | null } | null;
  draft: SiwesFeeDraft | null;
} {
  if (!v) return { inForce: null, draft: null };
  const inForce = v.state === "PUBLISHED" && given(v.amount) ? { amount: v.amount, at: v.publishedAt ?? null, byName: v.publishedByName ?? null } : null;
  const draft = v.draft && given(v.draft.amount) ? v.draft
    : v.state === "DRAFT" && given(v.amount) ? { amount: v.amount, note: v.note ?? null } : null;
  return { inForce, draft };
}

/** V777: what the SIWES fee is paid for, on the Bursary's fee panel: every SIWES course carries it, once a session, whoever registers
 *  one — the amount named only once the Bursary has published it (`inForce`: the fee in force) */
export function siwesFeeScopeWords(inForce: Money | null | undefined): string {
  const amount = num(inForce) > 0 ? ` of ${naira(inForce)}` : "";
  return `Every SIWES course carries the SIWES registration fee${amount}: it is paid once a session by every student who registers one, whatever the programme, level or semester, `
    + "before the course is registered. A student who registers several SIWES courses in a session pays it once.";
}

/** who made a change or a draft: the person's name (with the office), else the office alone — never the person's id */
export function byWords(byName: string | null | undefined, office: string | null | undefined): string {
  if (byName) return office ? `${byName} (${office})` : byName;
  return office ?? "";
}

/** a change on the fee's history, in words */
export function feeChange(h: SiwesFeeChange): { at: string | null; by: string; what: string; amount: Money; was: Money; note: string } {
  return {
    at: h.at ?? null,
    by: byWords(h.byName, h.office),
    what: (h.action ?? "").replaceAll("_", " ").toLowerCase(),
    amount: h.amount ?? null,
    was: h.wasAmount ?? null,
    note: h.note ?? "",
  };
}

export interface SiwesPaymentRow {
  reference: string; studentId: string; matricNo: string | null; name: string; programme: string | null; department: string | null; faculty: string | null;
  amount: Money; gateway: string | null; gatewayReference: string | null; receiptNo: string | null; confirmedAt: string | null; source: string | null;
  /** the payment settles the student's fee for the session (finance.siwes_paid); otherwise it settles nothing (a credit, an old-portal
   *  payment made twice, or money given back) */
  settles?: boolean | null;
  creditState?: "OPEN" | "APPLIED" | "REFUNDED" | string | null;
  /** the money given back on the payment: refunds approved or paid on the refund desk, or its credit recorded refunded */
  refunded?: Money;
  /** K31: the database's words when the payment waits on the Bursary's bank check (V561), and its code for that wait (BankCheckState);
   *  absent when it waits on nothing, and on a payment given back (K35) */
  bankCheck?: string | null;
  bankCheckState?: BankCheckState | string | null;
}

/** a page of payments with the totals of every payment the filters select (not only the page), as finance.siwes_payments sums them:
 *  amount is everything received; amountSettling what settles students' fees; amountRefunded what was given back; amountCredits the rest
 *  (amount − settling − refunded): money held that settles nothing — credits open or applied, and old-portal duplicates */
export interface SiwesPaymentPage {
  total: number; amount: Money; amountSettling?: Money; amountCredits?: Money; amountRefunded?: Money; page?: number; size?: number; rows: SiwesPaymentRow[];
}

export const CREDIT_STATE_WORD: Record<string, string> = { OPEN: "open", APPLIED: "applied", REFUNDED: "refunded" };

const creditWord = (s: string) => CREDIT_STATE_WORD[s] ?? s.toLowerCase();

/** whether a payment settles the student's fee, is held as a credit, or was given back, in words (null from an answer that does not say) */
export function paymentStanding(r: Pick<SiwesPaymentRow, "settles" | "creditState" | "refunded">): [string, "ok" | "warn" | "grey"] | null {
  if (r.settles === true) return [r.creditState ? `Settles the fee (its credit ${creditWord(r.creditState)})` : "Settles the fee", "ok"];
  if (r.creditState) return [`Held as a credit — ${creditWord(r.creditState)}`, r.creditState === "OPEN" ? "warn" : "grey"];
  if (num(r.refunded) > 0) return ["Refunded on the refund desk", "grey"];
  if (r.settles === false) return ["Does not settle the fee", "warn"];
  return null;
}

export interface PaymentTotals { amount: number; settling: number; credits: number; refunded: number }

/** the totals of a list of payments, summed as finance.siwes_payments sums them — the fallback for an answer that carries no totals: a
 *  payment that settles the fee is settling; of every other payment, what was given back is refunded and the rest is held (credits and
 *  duplicates alike), so settling + credits + refunded = amount */
export function paymentSums(rows: Pick<SiwesPaymentRow, "amount" | "settles" | "creditState" | "refunded">[]): PaymentTotals {
  let amount = 0, settling = 0, credits = 0, refunded = 0;
  for (const r of rows) {
    const a = num(r.amount);
    amount += a;
    if (r.settles === true) { settling += a; continue; }
    const back = Math.min(a, num(r.refunded) > 0 ? num(r.refunded) : r.creditState === "REFUNDED" ? a : 0);
    refunded += back;
    credits += a - back;
  }
  return { amount, settling, credits, refunded };
}

/** the totals the tiles and the exports show: the API's, over every payment the filters select; summed from the rows only when the
 *  answer carries none (fromRows says so) */
export function paymentTotals(page: Pick<SiwesPaymentPage, "amount" | "amountSettling" | "amountCredits" | "amountRefunded" | "rows">,
  rows: Pick<SiwesPaymentRow, "amount" | "settles" | "creditState" | "refunded">[] = page.rows): PaymentTotals & { fromRows: boolean } {
  if (given(page.amount) && given(page.amountSettling) && given(page.amountCredits) && given(page.amountRefunded)) {
    return { amount: num(page.amount), settling: num(page.amountSettling), credits: num(page.amountCredits), refunded: num(page.amountRefunded), fromRows: false };
  }
  return { ...paymentSums(rows), fromRows: true };
}

export const PAYMENT_HEAD = ["Reference", "Matric Number", "Name", "Faculty", "Department", "Programme", "Amount (₦)", "Gateway", "Gateway Reference",
  "Receipt Number", "Confirmed", "Source", "Settles the Fee", "Refunded (₦)", "Bank Check"];

export function paymentLine(r: SiwesPaymentRow): (string | number | null)[] {
  return [r.reference, r.matricNo ?? "", r.name, r.faculty ?? "", r.department ?? "", r.programme ?? "", num(r.amount), r.gateway ?? "",
    r.gatewayReference ?? "", r.receiptNo ?? "", dayOnly(r.confirmedAt), sourceWord(r.source), paymentStanding(r)?.[0] ?? "",
    num(r.refunded) > 0 ? num(r.refunded) : "", paymentGivenBack(r) ? "" : bankHoldPill(r)?.[0] ?? ""];
}

/** K19: how a SIWES credit was settled, as the database records it (finance.siwes_credit.settled_kind, written by what settled it) */
export type SettledKind = "SETTLES" | "MOVED" | "DESK_REFUND" | "HAND_REFUND";

/** K31: which of V561's waits holds an old-portal SIWES payment, as the database names it (finance.siwes_bank_hold; the API's
 *  bankCheckState, passed through): UNCHECKED, a possible bank double charge not yet checked with the bank; PROPOSED, a withdrawal as
 *  never received of a record of its day waiting for the second Bursary officer; NOT_RECEIVED, the bank check found this very record
 *  never received (it waits to be withdrawn); NOT_RECEIVED_WAITING, the check found another record of its day never received — this one,
 *  received, waits until that one is withdrawn (K20, s5-1) */
export type BankCheckState = "UNCHECKED" | "PROPOSED" | "NOT_RECEIVED" | "NOT_RECEIVED_WAITING";

const BANK_CHECK_STATES: readonly string[] = ["UNCHECKED", "PROPOSED", "NOT_RECEIVED", "NOT_RECEIVED_WAITING"];

/** a SIWES credit as GET /api/v1/finance/siwes/credits lists it: a payment for a session already paid, held for the Bursar. reason is
 *  why it arose; settledNote the note it was settled with (free text). The database decides what may be done with it: canRefund and
 *  canReopen are the tests finance.siwes_credit_settle and siwes_credit_reopen apply; settles, that its payment is now the one that
 *  settles the fee; settledKind, how it was settled; automatic, that the database settled it itself (SETTLES, MOVED, DESK_REFUND) */
export interface SiwesCredit {
  id: string; studentId: string | null; name: string; matricNo: string | null; session: string | null; reference: string; amount: Money;
  state: string; reason: string | null; settledNote: string | null; paidAt: string | null; settledAt: string | null; settledByName: string | null;
  automatic: boolean; settles: boolean; canRefund: boolean; canReopen: boolean;
  /** K15: the database's words when the credit's payment waits on the Bursary's bank check (V561: an old-portal payment that may be a
   *  bank double charge — another of the same student, session, item, day and amount under another payment number — is refunded only
   *  once the bank check on Old Fees History finds it received) — an open credit, or one that settles the fee meanwhile; null otherwise */
  bankCheck: string | null;
  /** K31: the database's code for that wait, as the API passes it (never read from the words); null when none, or one not known here */
  bankCheckState: BankCheckState | null;
  /** K19: how it was settled; null while open */
  settledKind: SettledKind | string | null;
}

/** Old Fees History, where the Bursary records the bank's answer on a possible bank double charge (V561) */
export const OLD_FEES_PAGE = { href: "/finance/legacy-fees", label: "Old Fees History" } as const;
/** the offices whose menu carries Old Fees History (the Super Administrator reaches every page) */
export const OLD_FEES_OFFICES = ["bursar", "studentaccounts", "super"];
/** the offices that read the SIWES registration desk (the API's READER_OFFICES): the desk's figures are linked for them alone */
export const SIWES_DESK_READERS = ["academic", "registrar", "dregistrar", "super", "hod", "siwes", "dean", "facultyofficer", "bursar", "studentaccounts", "ict", "vc", "dvc"];

/** K19: how a credit was settled, in words — never read from its note, which is free text */
export const SETTLED_KIND_WORD: Record<string, string> = {
  SETTLES: "settles the fee in its place (the portal)",
  MOVED: "moved by a payment correction",
  DESK_REFUND: "refunded on the refund desk",
  HAND_REFUND: "refunded by the Bursar",
};

/** the kinds the database settles itself: never reopened or refunded by hand */
const AUTOMATIC_KINDS = new Set(["SETTLES", "MOVED", "DESK_REFUND"]);

/** when and how a settled credit was settled, and by whom when the Bursar did it by hand: "13 November 2026 · refunded by the Bursar ·
 *  OKAFOR, Chidi"; empty for an open credit */
export function settledWords(c: Pick<SiwesCredit, "state" | "settledKind" | "settledAt" | "settledByName" | "automatic">): string {
  if (c.state === "OPEN") return "";
  const how = c.settledKind ? SETTLED_KIND_WORD[c.settledKind] ?? c.settledKind.replaceAll("_", " ").toLowerCase() : c.automatic ? "by the portal" : null;
  const who = c.settledKind === "HAND_REFUND" || (!c.settledKind && !c.automatic) ? c.settledByName : null;
  return [c.settledAt ? dateWord(c.settledAt) : null, how, who].filter(Boolean).join(" · ");
}

/** K31: the wait's code as the database sent it (the API's bankCheckState, or the database's own bank_check_state) — never read from the
 *  words; null when none is sent or the code is not one known here */
export function bankCheckStateOf(c: { bankCheckState?: string | null }): BankCheckState | null {
  return c.bankCheckState && BANK_CHECK_STATES.includes(c.bankCheckState) ? (c.bankCheckState as BankCheckState) : null;
}

/** v4-3, K31: the pill over a held payment's words, by the database's code — never "check with the bank" once the check is recorded,
 *  and "never received" on the record the bank never received alone, never on the one it did receive (s5-1) */
export const BANK_CHECK_PILL: Record<BankCheckState, [string, "warn" | "bad"]> = {
  UNCHECKED: ["Check with the bank first", "warn"],
  PROPOSED: ["Withdrawal waiting", "warn"],
  NOT_RECEIVED: ["Found never received", "bad"],
  NOT_RECEIVED_WAITING: ["Waits on another record's withdrawal", "warn"],
};

/** the pill of words that come with no code known here (an answer older or newer than this screen): held, without naming which wait */
export const BANK_HOLD_PILL: [string, "warn"] = ["Held for the bank check", "warn"];

/** the pill of a payment or credit that waits on the bank check: its code's, else the plain hold for words with no known code; null
 *  when nothing waits */
export function bankHoldPill(c: { bankCheck?: string | null; bankCheckState?: string | null }): [string, "warn" | "bad"] | null {
  const state = bankCheckStateOf(c);
  return state ? BANK_CHECK_PILL[state] : c.bankCheck ? BANK_HOLD_PILL : null;
}

export interface BankHold { state: BankCheckState | null; pill: [string, "warn" | "bad"]; words: string; page: { href: string; label: string } | null }

/** a wait on the bank check as the screens show it: the pill of its code, the database's words as a sentence, and where the check and
 *  the withdrawals are recorded (Old Fees History, linked for the offices whose menu carries it); null when nothing waits */
function bankHold(c: { bankCheck?: string | null; bankCheckState?: string | null }, office: string | null | undefined): BankHold | null {
  const pill = bankHoldPill(c);
  if (!pill) return null;
  const raw = c.bankCheck ?? "";
  const words = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
  return { state: bankCheckStateOf(c), pill, words: !words || /[.!?]$/.test(words) ? words : `${words}.`,
    page: OLD_FEES_OFFICES.includes(office ?? "") ? { ...OLD_FEES_PAGE } : null };
}

/** K35: a payment given back — its credit refunded, or, with no credit, refunded on the refund desk. It waits on nothing, by the credits
 *  list's rule (a refunded credit carries no hold, creditBankCheck): the hold's "not refunded or moved" never stands beside the money
 *  already refunded on the same row. The database sends no hold for it (finance.siwes_payments); this keeps an older answer the same */
export function paymentGivenBack(r: Pick<SiwesPaymentRow, "creditState" | "refunded">): boolean {
  return r.creditState === "REFUNDED" || (!r.creditState && num(r.refunded) > 0);
}

/** K31: a payment of the Bursary's list held for the bank check (finance.siwes_payments' bank_check and bank_check_state); none on a
 *  payment given back (K35) */
export function paymentBankCheck(r: Pick<SiwesPaymentRow, "bankCheck" | "bankCheckState" | "creditState" | "refunded">, office: string | null | undefined): BankHold | null {
  return paymentGivenBack(r) ? null : bankHold(r, office);
}

const UUID_TEXT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** a credit row read from the names the API gives it (camelCase, or the database's own) */
export function creditRow(raw: Record<string, unknown>): SiwesCredit {
  const pick = (...ks: string[]) => { for (const k of ks) if (raw[k] != null && raw[k] !== "") return raw[k]; return null; };
  const text = (...ks: string[]) => { const v = pick(...ks); return v == null ? null : String(v); };
  // an action's flag: only an explicit true counts, so a flag missing never offers an action the database would refuse
  const yes = (...ks: string[]) => ks.some((k) => raw[k] === true);
  const student = text("student");
  const studentIsId = !!student && UUID_TEXT.test(student);
  const settledNote = text("settledNote", "settled_note", "note");
  const settledKind = text("settledKind", "settled_kind");
  const bankCheck = text("bankCheck", "bank_check");
  return {
    id: String(raw.id ?? ""),
    studentId: text("studentId", "student_id") ?? (studentIsId ? student : null),
    name: (studentIsId ? null : student) ?? text("name", "studentName", "student_name") ?? "",
    matricNo: text("matric", "matricNo", "matric_no"),
    session: text("session"),
    reference: text("reference") ?? "",
    amount: (pick("amount") as Money) ?? null,
    state: text("state") ?? "OPEN",
    reason: text("reason"),
    settledNote,
    paidAt: text("paidAt", "paid_at", "confirmedAt", "confirmed_at", "createdAt", "created_at"),
    settledAt: text("settledAt", "settled_at"),
    settledByName: text("settledByName", "settled_by_name"),
    // the API's word when it sends one; else how it was settled (K19) — never the note, which is free text
    automatic: typeof raw.automatic === "boolean" ? raw.automatic : AUTOMATIC_KINDS.has(settledKind ?? ""),
    settles: yes("settles"),
    canRefund: yes("canRefund", "can_refund"),
    canReopen: yes("canReopen", "can_reopen"),
    bankCheck,
    bankCheckState: bankCheckStateOf({ bankCheckState: text("bankCheckState", "bank_check_state") }),
    settledKind,
  };
}

/** what the credits panel offers on a credit: Refund and Reopen only where the database said they pass, never on a credit whose note the
 *  database wrote or whose payment settles the fee now — that one reads "Settles the fee now" — nor on one held for the bank check (K15) */
export function creditActions(c: Pick<SiwesCredit, "automatic" | "settles" | "canRefund" | "canReopen"> & { bankCheck?: string | null; bankCheckState?: string | null }): { refund: boolean; reopen: boolean; settlesNow: boolean } {
  const hands = !c.automatic && !c.settles;
  return { refund: hands && c.canRefund && !c.bankCheck && !c.bankCheckState, reopen: hands && c.canReopen, settlesNow: c.settles };
}

/** K33: what a reopened credit became, from POST /credits/{id}/reopen's answer (the credit as it then stands, in the database's names).
 *  Reopened, it is put under the one rule again: while another payment settles the student's fee it is an open credit, the Bursar's to
 *  refund; where nothing else settles the fee by then (the payment that settled it given back, moved or archived), it settles it */
export function reopenedWords(raw: unknown): string {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const state = typeof o.state === "string" ? o.state : null;
  const kind = o.settled_kind ?? o.settledKind;
  if (state === "APPLIED" && kind === "SETTLES") return "Reopened: it now settles the student's fee, as no other payment does";
  if (state === "OPEN") return "Reopened: an open credit again";
  return "Reopened";
}

/** K15, K20, K31: why a credit waits for the Bursary's bank check, in the database's words, under the pill of the database's code for
 *  that wait (never read from the words), and where the check and the withdrawals are recorded (Old Fees History, linked for the offices
 *  whose menu carries it); null when it does not wait. A credit that settles the fee meanwhile (the record of its day found never
 *  received settling nothing, K27: its credit APPLIED) still says what it waits on; a refunded one waits on nothing */
export function creditBankCheck(c: Pick<SiwesCredit, "state" | "bankCheck"> & { bankCheckState?: string | null }, office: string | null | undefined): BankHold | null {
  if (c.state === "REFUNDED") return null;
  return bankHold(c, office);
}
