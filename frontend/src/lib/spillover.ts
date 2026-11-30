/** V637: a spillover student's fees, as the Fees page, the dashboard and the Bursary's list say them. A spillover student (SP1/SP2 at
 *  the final level, or above it) pays a semester's spillover fee only for a semester they register a course in (V616), never a full
 *  session for being in spillover. The server works out every figure; this file only words them. Node-tested. */

export interface SpilloverCourse { code: string; title: string; units: number; session: string }
/** V664: where one semester stands — its own fee, the payments applied to it (school fees paid go to the whole-session item first,
 *  then the first semester, then the second, as the registration gate reads them), what is left, and whether it is ready */
export type SemesterFeeStatus = "PAID" | "PART_PAID" | "PAYMENT_REQUIRED" | "NOT_STATED" | "NOT_REGISTERED" | "NOTHING_OWED";
export interface SpilloverSemester {
  semester: number; fee: number | string; registered: boolean; carryovers: number; courses: SpilloverCourse[];
  /** V674: the courses on the semester's registration this session — every course a spillover student registers is a carry-over */
  registeredCourses?: number;
  /** V791 round 2 (Q13): of registeredCourses, the carry-overs the results placed that are no longer required of the student (passed, or
   *  cleared by a transfer, before the registration was made; no mark: registration.carryover_entry_stale) — they register nothing and
   *  charge no spillover fee; missing on an older answer (read as none) */
  notRequiredCourses?: number;
  /** V697: a school-fee payment of the session was made for this semester (the old portal's, often), so it is charged, course or not */
  paidFor?: boolean;
  owed?: number | string; paid?: number | string; outstanding?: number | string; status?: SemesterFeeStatus; cleared?: boolean;
  /** what is still to pay for the semester to be cleared — anything earlier left unpaid, and its own */
  toClear?: number | string;
}
export interface SpilloverPanel {
  session: string; state: string | null; year: number | null; label: string; registeredSemesters: number[];
  semesters: SpilloverSemester[]; sessionFee: number | string; due: number | string; paid: number | string; balance: number | string;
  sessionOwed?: number | string; sessionPaid?: number | string;
}

const SEM = ["", "First", "Second", "Third"];
export const semesterWord = (n: number) => `${SEM[n] ?? `Semester ${n}`} semester`;
const num = (v: unknown) => Number(v ?? 0);

/** what the student is asked to pay for, and whether it is paid */
export type SpilloverStatus = "NOTHING_YET" | "PAYMENT_REQUIRED" | "PAYMENT_VERIFIED" | "NOT_STATED";

export function spilloverStatus(sp: SpilloverPanel): SpilloverStatus {
  const registered = sp.semesters.filter((s) => s.registered);
  if (!registered.length) return "NOTHING_YET";
  if (num(sp.balance) >= 1) return "PAYMENT_REQUIRED";
  if (num(sp.due) <= 0 && registered.every((s) => num(s.fee) <= 0)) return "NOT_STATED";
  return "PAYMENT_VERIFIED";
}

/** the heading: "SP1 – First semester spillover fee", "SP1 – First & second semester spillover fees", or the SP year alone */
export function spilloverTitle(sp: SpilloverPanel): string {
  const reg = sp.semesters.filter((s) => s.registered).map((s) => s.semester).sort();
  if (!reg.length) return `${sp.label} · spillover`;
  if (reg.length === 1) return `${sp.label} – ${semesterWord(reg[0])} spillover fee`;
  return `${sp.label} – ${reg.map((n) => SEM[n] ?? n).join(" & ")} semester spillover fees`;
}

/** V791 round 2 (Q13): the courses on a semester's registration that are no longer required, in words — "The course on it is no longer
 *  required of you (passed or cleared before it was registered), so it charges no spillover fee." — or "" when none is (or an older
 *  answer sends no count) */
function notRequiredWords(s: SpilloverSemester, where: string): string {
  const k = num(s.notRequiredCourses);
  if (k < 1) return "";
  return k === 1
    ? `The course on ${where} is no longer required of you (passed or cleared before it was registered), so it charges no spillover fee. `
    : `The ${k} courses on ${where} are no longer required of you (passed or cleared before they were registered), so they charge no spillover fee. `;
}

/** V791 round 2 (Q13): the "Courses registered" figure: every course on the semester's registration, the ones no longer required said so —
 *  "1 (not required)", "3 (1 not required)" */
export function registeredCoursesWords(s: SpilloverSemester): string {
  const n = num(s.registeredCourses);
  const k = num(s.notRequiredCourses);
  return k < 1 ? String(n) : k >= n ? `${n} (not required)` : `${n} (${k} not required)`;
}

/** one semester's line: what it would cost, whether it is owed, and the carry-overs that belong to it */
export function semesterLine(s: SpilloverSemester): string {
  const carry = s.carryovers ? `${s.carryovers} carry-over course${s.carryovers === 1 ? "" : "s"} from this semester. ` : "";
  // V664: the server says where the semester stands; its own payment, never another semester's
  // V697: a semester charged because a payment was made for it (no course of it on the portal) says so
  const why = s.paidFor && !num(s.registeredCourses) ? "A payment was made for this semester" : "A course is registered in it";
  if (s.status === "PAID") return `${carry}${why} and its spillover fee is paid.`;
  if (s.status === "PART_PAID" || s.status === "PAYMENT_REQUIRED") {
    return `${carry}${why}: ${nairaWords(s.outstanding)} of its spillover fee is still to pay. A payment for another semester does not cover it.`;
  }
  if (s.registered) {
    return num(s.fee) > 0 ? `${carry}A course is registered in it, so its spillover fee is owed.` : `${carry}A course is registered in it; no spillover fee is stated for your programme yet.`;
  }
  // V791 round 2 (Q13): a semester whose registration holds only courses no longer required registers nothing: said so, and "another" course
  const stale = notRequiredWords(s, "it");
  const course = stale ? "another course" : "a course";
  return num(s.fee) > 0
    ? `${carry}${stale}Nothing is owed for it unless you register ${course} in it; its spillover fee is then owed.`
    : `${carry}${stale}Nothing is owed for it unless you register ${course} in it.`;
}

const nairaWords = (v: unknown) => `₦${num(v).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** V664: one semester's state, as the semester row and the registration page say it */
export const SEMESTER_STATUS_WORDS: Record<SemesterFeeStatus, [string, "ok" | "bad" | "info" | "warn" | "grey"]> = {
  PAID: ["Paid · ready for registration", "ok"],
  PART_PAID: ["Part paid · payment required", "bad"],
  PAYMENT_REQUIRED: ["Payment required", "bad"],
  NOT_STATED: ["Fee not yet stated", "warn"],
  NOT_REGISTERED: ["Owed once a course is saved", "info"],
  NOTHING_OWED: ["Nothing owed", "grey"],
};

/** V791 round 2 (Q13): a semester's state in a pill — a semester whose registration holds only courses no longer required, with others
 *  owed but not registered, reads "Nothing owed: course not required" (never "Owed once a course is saved" beside a saved course) */
export function semesterStatusWords(s: SpilloverSemester): [string, "ok" | "bad" | "info" | "warn" | "grey"] {
  const k = num(s.notRequiredCourses);
  if (s.status === "NOT_REGISTERED" && k > 0) return [`Nothing owed: ${k === 1 ? "course" : "courses"} not required`, "grey"];
  return SEMESTER_STATUS_WORDS[s.status ?? "NOTHING_OWED"] ?? SEMESTER_STATUS_WORDS.NOTHING_OWED;
}

/** V664: what the registration page says about the semester being registered — the obligation, paid, what is left, and what to do.
 *  submitted: the registration is already submitted or approved (V791 round 2, Q13: it is never "submitted once it is paid" then) */
export function registeringWords(s: SpilloverSemester, submitted = false): { title: string; body: string; pay: boolean; amount: number } {
  const Which = semesterWord(s.semester);          // "Second semester"
  const which = Which.toLowerCase();                // mid-sentence
  const amount = num(s.toClear ?? s.outstanding);
  // V791 round 2 (Q13): the courses on it no longer required register nothing — the fee follows only another course
  const stale = notRequiredWords(s, `your ${which} registration`);
  switch (s.status) {
    case "PAID":
      return { title: `${which.toUpperCase()} SPILLOVER FEE PAID`, pay: false, amount,
        body: `${Which} spillover fee ${nairaWords(s.owed)} is paid. You can register your ${which} courses.` };
    case "PART_PAID":
    case "PAYMENT_REQUIRED":
      return { title: `${which.toUpperCase()} PAYMENT REQUIRED`, pay: true, amount,
        body: `${Which} registration requires payment of the ${which} spillover fee: ${nairaWords(s.owed)} due, ${nairaWords(s.paid)} paid, ${nairaWords(s.outstanding)} outstanding. `
          + (num(s.toClear) > num(s.outstanding) + 0.5 ? `With what is still owed before it, ${nairaWords(s.toClear)} is to pay. ` : "")
          + "A payment for another semester does not cover it. Pay it, then submit; your courses stay on the draft meanwhile." };
    case "NOT_STATED":
      return { title: `${which.toUpperCase()} SPILLOVER FEE NOT YET STATED`, pay: false, amount,
        body: `No spillover fee is stated for the ${which} for your programme yet; the Bursary states it, and the registration waits for it.` };
    case "NOTHING_OWED":
      return { title: `NOTHING OWED FOR THE ${which.toUpperCase()} YET`, pay: false, amount,
        // V674: every course a spillover student registers is a carry-over — the fee follows the first course saved, whatever the results state
        body: `${stale}Nothing is owed for the ${which} until you register ${stale ? "another course" : "a course"} in it`
          + (num(s.fee) > 0 ? `; its spillover fee of ${nairaWords(s.fee)} is then payable.` : ".")
          + " Every course you register in spillover is a carry-over." };
    default:
      return { title: `IN SPILLOVER, YOU PAY FOR THE SEMESTERS YOU REGISTER`, pay: false, amount,
        body: `${s.carryovers ? `You have ${s.carryovers} ${which} carry-over course${s.carryovers === 1 ? "" : "s"}. ` : ""}${stale}Nothing is owed for the ${which} until ${stale ? "another" : "a"} course of it is saved on your registration`
          + (num(s.fee) > 0 ? `; its spillover fee of ${nairaWords(s.fee)} is then payable${submitted ? "" : ", and the registration is submitted once it is paid"}.` : ".")
          + " A payment for another semester does not cover it." };
  }
}

/** V682: what registering a course in a semester costs a spillover student, as the server works it out (finance.spillover_semester_quote):
 *  the semester's own spillover fee, the whole-session item owed with the first semester registered, their sum, and — the semester read
 *  as registered — what its registration then needs paid (anything earlier left unpaid and its own, less the session's payments) */
export interface SpilloverQuote {
  session: string; semester: number; label: string; registered: boolean; stated: boolean; cleared: boolean;
  fee: number | string; sessionFee: number | string; charge: number | string; due: number | string; paid: number | string; toPay: number | string;
}

/** V682: the carry-over picker's words once a course is ticked — the semester's spillover fee, and what is to pay for it. addDrop: the
 *  registration is submitted or approved, so a course is added only once the semester is paid (V664) */
export function quoteWords(q: SpilloverQuote, count: number, addDrop = false): { title: string; body: string; charge: number; toPay: number; tone: "bad" | "ok" | "info" } {
  const Which = semesterWord(q.semester);
  const which = Which.toLowerCase();
  const charge = num(q.charge);
  const toPay = num(q.toPay);
  const these = count === 1 ? "this course" : "these courses";
  if (!q.stated) {
    return { title: `${which.toUpperCase()} SPILLOVER FEE NOT YET STATED`, charge, toPay, tone: "info",
      body: `No spillover fee is stated for the ${which} for your programme yet. The Bursary states it; your registration waits for it.` };
  }
  const then = addDrop ? ` Pay it on Fees & payments first; ${these} can be added once the payment is confirmed.`
    : " Your courses stay on the draft meanwhile; submit once it is paid.";
  if (q.registered) {
    return { title: `${which.toUpperCase()} SPILLOVER FEE: ${nairaWords(q.fee)}`, charge: num(q.fee), toPay, tone: toPay < 1 ? "ok" : "bad",
      // V697: owed already — a course of it is registered, or a payment was made for it
      body: `The ${which} spillover fee is owed already (a course of it is on your registration, or a payment was made for it); adding ${these} costs nothing more.`
        + (toPay < 1 ? " It is paid." : ` ${nairaWords(toPay)} is still to pay.${then}`) };
  }
  return { title: `${which.toUpperCase()} SPILLOVER FEE: ${nairaWords(charge)}`, charge, toPay, tone: toPay < 1 ? "ok" : "bad",
    body: `Adding ${these} makes the ${which} spillover fee of ${nairaWords(q.fee)} payable`
      + (num(q.sessionFee) > 0 ? `, with the session's spillover item of ${nairaWords(q.sessionFee)}` : "")
      + ` — once for the ${which}, however many carry-overs you add in it.`
      + (toPay < 1 ? " Your payments already cover it."
        : ` To pay for the ${which}: ${nairaWords(toPay)}${toPay > charge + 0.5 ? " (with what is still owed before it)" : ""}.${then}`) };
}

export const STATUS_WORDS: Record<SpilloverStatus, [string, "ok" | "bad" | "info" | "warn"]> = {
  NOTHING_YET: ["Nothing to pay until you register", "info"],
  PAYMENT_REQUIRED: ["Payment required", "bad"],
  PAYMENT_VERIFIED: ["Payment verified", "ok"],
  NOT_STATED: ["Spillover fee not yet stated", "warn"],
};

/** the Bursary's list: where a spillover student stands for the session */
export type ListState = "NOT_REGISTERED" | "NO_CHARGE" | "OWES" | "PART_PAID" | "PAID" | "PAID_ABOVE";
export const LIST_STATE_WORDS: Record<ListState, [string, "ok" | "bad" | "info" | "warn" | "grey"]> = {
  NOT_REGISTERED: ["No course registered", "grey"],
  NO_CHARGE: ["No spillover fee stated", "warn"],
  OWES: ["Owes", "bad"],
  PART_PAID: ["Part paid", "warn"],
  PAID: ["Paid", "ok"],
  PAID_ABOVE: ["Paid above what is owed", "info"],
};
