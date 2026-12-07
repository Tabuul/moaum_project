import type { StatusChecking } from "@/lib/screening";
import { readDate } from "./format.ts";

/**
 * The applicant's journey as the API states it (V021, proto/part13.html):
 * ten stages from the account to the matriculation number, every screen
 * rendering its waiting, live or completed state from the one number the
 * database computes.
 */

export interface OlGrade { subject: string; grade: string }
export interface OlSitting { body: string; type: string | null; year: string | null; examNumber: string | null; subjects: OlGrade[] }
export interface FeeReference { id: string; kind: "APPLICATION" | "ACCEPTANCE" | "CHECKING"; reference: string; amount: number; generatedAt: string; expiresAt: string; confirmedAt: string | null; receiptNo?: string | null; channel: string | null }
export interface ApplicationDocument { id: string; kind: string; filename: string; contentType: string; bytes: number; uploadedAt: string; status: "PENDING" | "ACCEPTED" | "REJECTED"; reviewedAt: string | null; reviewNote: string | null }
export interface ScreeningSlip {
  batch: string; heldOn: string; startsAt: string; endsAt: string; venue: string; seat: string;
  /** the CBT placing (V260): published only once the desk publishes the schedule */
  published: boolean; batchState: string | null; centre: string | null; centreLocation: string | null; centreAddress: string | null; room: string | null; workstation: string | null;
  examName: string | null; checkinMinutes: number | null; instructions: string | null; venueInstructions: string | null; contact: string | null; token: string | null;
  attendance: string | null; examStatus: string | null; checkedInAt: string | null;
}
/** the time the candidate reports at the door: the batch's start less the examination's check-in minutes, HH:MM */
export function reportingTime(slip: ScreeningSlip): string {
  const [h, m] = String(slip.startsAt).slice(0, 5).split(":").map(Number);
  const t = Math.max(0, h * 60 + m - (slip.checkinMinutes ?? 30));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
/** the public page the slip's QR opens */
export function putmeVerifyPath(token: string): string {
  return `/verify/putme/${encodeURIComponent(token)}`;
}
export interface ScreeningResult {
  utme: number | null;
  utmeScaled: number | null;
  screening: number | null;
  /** EXAM: the programme is screened by the post-UTME examination alone (V022); the score appears when it is entered and released */
  screeningSource: "CBT" | "OLEVEL" | "EXAM" | "NONE";
  weightUtme: number;
  weightPutme: number;
  aggregate: number | null;
  cutoff: number | null;
  meritPosition: number | null;
  applied: number | null;
  places: number | null;
}
export interface ClearanceItem { item: string; state: "NOT_PRESENTED" | "VERIFIED" | "QUERY"; note: string | null; decidedAt: string | null }
/** a notice queued about the application (V025): what was said, on which channel, and whether it went */
export interface Notice { id: string; channel: "EMAIL" | "SMS"; recipient: string; subject: string; body: string; created_at: string; state: "QUEUED" | "SENT" | "FAILED"; sent_at: string | null }

/** the basis of an offer, as JAMB's admission template names it in GENERAL REMARKS */
export const BASES: [string, string][] = [
  ["NM", "National Merit"],
  ["SM", "State Merit"],
  ["ELG", "Equality of Local Government"],
  ["LOCALITY", "Locality"],
  ["PLWD", "Persons Living With Disability"],
  ["OTHER", "Other"],
];

export interface Application {
  id: string;
  session: string;
  applicationNo: string;
  stage: number;
  name: string;
  surname: string;
  otherNames: string;
  jambKey: string;
  programme: string | null;
  programmeCode: string | null;
  faculty: string | null;
  entryMode: string;
  entryLevel: number;
  listKind: string | null;
  /** V379: CCE for an applicant from JAMB's CCE list to the Centre for Continuing Education, UTME otherwise */
  route?: "CCE" | "UTME" | "PRELIMINARY_SCIENCE" | "PRELIMINARY_TECHNOLOGY" | "PROFICIENCY_CERTIFICATE";
  /** V701: the application is a preliminary or proficiency programme's (its own form at /applicant/preliminary) */
  preliminaryProgramme?: boolean;
  /** the candidate's offer state; PROPOSED to the applicant until the offer is read through Admission Status Checking (V295) */
  offerState: string;
  email: string;
  phone: string;
  biodata: { sex: string | null; stateOfOrigin: string | null; lga: string | null; dateOfBirth: string | null; dateOfBirthIso?: string | null; utme: number | null; nextOfKin: string | null };
  olevel: OlSitting[];
  fees: { applicationFee: number; portalCharge: number; acceptanceFee: number; checkingFee?: number | null; stated: boolean;
    /** V419: a session whose fees are not stated — which session's amounts are carried, and the Bursary's rule */
    carriedFrom?: string | null; policy?: "CARRY" | "REFUSE" | null };
  feeReferences: FeeReference[];
  feeConfirmedAt: string | null;
  documents: ApplicationDocument[];
  jambPassport?: string | null;
  submittedAt: string | null;
  screeningSlip: ScreeningSlip | null;
  scoreReleasedAt: string | null;
  result: ScreeningResult | null;
  screeningScore?: number | null;
  /** the PUTME score card (22 October 2026, V632): given to an applicant to an index course alone — released or not, and the score once
   *  the Academic Office has released it; absent for every other applicant */
  putme?: { released: boolean; score?: number | string | null; releasedAt?: string | null } | null;
  decisionReleasedAt: string | null;
  /** the admission checking fee is owed before the status can be read (V271, V295: whatever the decision) */
  checkingDue?: boolean;
  /** Admission Status Checking (V295): the window, the fee, what may be done — the decision below is null until it may be read */
  checking?: StatusChecking;
  checkingConfirmedAt?: string | null;
  decision: "OFFERED" | "WAITING" | "NOT_OFFERED" | null;
  decisionNote: string | null;
  decisionBasis: string | null;
  notices: Notice[];
  undertakingAt: string | null;
  acceptanceConfirmedAt: string | null;
  /** V724: the acceptance fee as admissions.acceptance_entitlement reads it — the fee stated now, the total confirmed, the balance,
   *  whether it is settled, balanceDue (the one "part paid" truth: a payment made through a reference short of the fee as stated now,
   *  UTME and Direct Entry alone — what the admission letter and the student portal wait for), and the reference open for the balance */
  acceptance?: { feeDue: number | string | null; paidTotal: number | string | null; balance: number | string | null; settled: boolean; payments: number | null; balanceDue?: boolean | null; openReference: string | null; openAmount: number | string | null; openExpiresAt: string | null } | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  clearance: ClearanceItem[];
  clearedAt: string | null;
  admissionNo: string | null;
  matricNo: string | null;
  studentProgramme: string | null;
}

/** the ten milestones, as the prototype names them */
export const STAGES: [string, string][] = [
  ["Account created", "Application account opened on the portal"],
  ["Application fee paid", "Confirmed by the bank to the University"],
  ["Application submitted", "Biodata, O’Level results and documents"],
  ["Screening slip issued", "Batch, venue and seat published"],
  ["Screening score released", "To the Admissions Board; shown to you with the admission decision"],
  ["Admission decision released", "From the JAMB admission list or the Board: offer, waiting list or not offered"],
  ["Offer accepted", "Acceptance fee paid within the deadline; acceptance letter issued"],
  ["Screening successful", "Online screening approved, or a change of programme approved"],
  ["Fees paid and courses registered", "Under your admission number"],
  ["Matriculated", "Matriculation number issued over the confirmed register"],
];

/** indexed by stage: what this applicant must do next, having got this far — [title, words, route, button] */
export const NEXT: [string, string, string, string][] = [
  ["Pay the application fee", "Nothing is submitted until the fee is confirmed.", "/applicant/fee", "Go to payment"],
  ["Complete and submit your application", "Biodata from JAMB, your O’Level results as JAMB sent them, your documents.", "/applicant/apply", "Open the form"],
  ["Wait for your screening batch", "Batches are published once applications close, so that every candidate is placed.", "/applicant/screening", "Screening slip"],
  ["Sit the post-UTME screening", "Bring your slip and photo identification.", "/applicant/screening", "Screening slip"],
  ["Check your admission status", "While the University has Admission Status Checking open, pay the admission checking fee once and check your status — as often as you need.", "/applicant/status", "Admission status"],
  ["Check your admission status", "The decision on your application is released. Check your admission status through Admission Status Checking: the fee is paid once, and an offer is then accepted with the acceptance fee.", "/applicant/status", "Admission status"],
  ["Complete the online screening", "Take your acceptance letter, then complete and submit the screening form; the screening officers decide.", "/applicant/clearance", "Online screening"],
  ["Pay your fees and register your courses", "You do this under your admission number, before you are matriculated.", "/applicant/matric", "What happens next"],
  ["Wait for your matriculation number", "Your Faculty Officer confirms you registered; the Academic Office then issues numbers in one run.", "/applicant/matric", "Matriculation"],
  ["Sign in as a student", "Your matriculation number has been issued.", "/applicant/matric", "Matriculation"],
];

export const DOCUMENT_KINDS: [string, string, string][] = [
  ["OLEVEL_STATEMENT", "O’Level statement of result", "WAEC, NECO or NABTEB"],
  ["BIRTH_CERT", "Birth certificate or declaration of age", "NPC or sworn declaration"],
  ["LGA_ID", "Local government identification", "Signed by the LGA"],
  ["JAMB_SLIP", "JAMB result slip", "Printed from the JAMB portal"],
  ["PASSPORT", "Passport photograph", "White background, taken this year"],
];

export const CLEARANCE_ITEMS: [string, string, string][] = [
  ["OLEVEL_ORIGINAL", "O’Level certificate or statement of result", "Original"],
  ["BIRTH_CERT", "Birth certificate or declaration of age", "NPC certificate or sworn declaration"],
  ["LGA_ID", "Local government identification", "Signed and stamped by the LGA"],
  ["JAMB_LETTER", "JAMB admission letter", "Printed from the JAMB portal"],
  ["MEDICAL", "Medical fitness certificate", "From the University Health Services"],
  ["PHOTOGRAPHS", "Passport photographs", "Six copies, white background"],
];

export const BODY: Record<string, string> = { WAEC: "WAEC", NECO: "NECO", NABTEB: "NABTEB", OTHER: "Other body" };

export function at(a: Application, n: number): boolean {
  return a.stage >= n;
}

/** V806: what an application still lacks, read from its own timestamps and never from the stage. A released decision leads the stage
 *  (V270: stage 5 and beyond), so the stage says nothing of the application fee or the form of an applicant the University admitted
 *  from JAMB's list before they paid or submitted. "FEE": the application fee is not confirmed; "FORM": the fee is, the form is not
 *  submitted; null: both are done. */
/** the state of the rail's milestone i (0-9): stage N means N is complete and N+1 is in hand — except the application fee (1) and the
 *  form (2), which are done only when their own timestamps say so (V806: a released decision leads the stage, so stage 5 says nothing of
 *  either); the next step stays "now" whatever the gap */
export function railState(a: Pick<Application, "stage" | "feeConfirmedAt" | "submittedAt">, i: number): "done" | "now" | "todo" {
  const done = i === 1 ? !!a.feeConfirmedAt : i === 2 ? !!a.submittedAt : a.stage >= i;
  return done ? "done" : a.stage + 1 === i ? "now" : "todo";
}

export type ApplicationGap = "FEE" | "FORM" | null;
export function applicationGap(feeConfirmedAt: string | null | undefined, submittedAt: string | null | undefined): ApplicationGap {
  return !feeConfirmedAt ? "FEE" : !submittedAt ? "FORM" : null;
}

/** an offer of admission the applicant may read (21 October 2026): the API gives the decision only when it is theirs to read —
 *  Admission Status Checking paid and checked, or the admission under way — so this is the one test for what the admitted applicant
 *  alone sees: the Post-UTME score (the programme eligibility is not on the overview since 6 December 2026) */
export function admitted(a: Pick<Application, "decision">): boolean {
  return a.decision === "OFFERED";
}

/** the reference still open for a fee, if any */
export function openReference(a: Application, kind: "APPLICATION" | "ACCEPTANCE" | "CHECKING"): FeeReference | null {
  const now = Date.now();
  return a.feeReferences.find((r) => r.kind === kind && !r.confirmedAt && new Date(r.expiresAt).getTime() > now) ?? null;
}

export function confirmedReference(a: Application, kind: "APPLICATION" | "ACCEPTANCE" | "CHECKING"): FeeReference | null {
  return a.feeReferences.find((r) => r.kind === kind && r.confirmedAt) ?? null;
}

/** every confirmed reference for a fee, oldest first: an acceptance fee revised after part of it was paid has two (V724) */
export function confirmedReferences(a: Application, kind: "APPLICATION" | "ACCEPTANCE" | "CHECKING"): FeeReference[] {
  return a.feeReferences.filter((r) => r.kind === kind && r.confirmedAt).sort((x, y) => String(x.confirmedAt).localeCompare(String(y.confirmedAt)));
}

/** V724: the acceptance fee's figures from the record — the API's `acceptance` (admissions.acceptance_entitlement) where it is
 *  given, else the stated fee against the confirmed references; never a figure typed on a screen. `settled` is what the admission
 *  letter waits for: paid, with no balance outstanding after a revision of the fee. */
export function acceptanceOf(a: Application): { paid: boolean; feeDue: number; paidTotal: number; balance: number; settled: boolean; partPaid: boolean; openReference: string | null; openAmount: number | null; openExpiresAt: string | null } {
  const confirmed = confirmedReferences(a, "ACCEPTANCE");
  const paid = !!a.acceptanceConfirmedAt || confirmed.length > 0;
  if (a.acceptance) {
    const c = a.acceptance;
    const balance = Math.max(0, Number(c.balance ?? 0));
    const paidTotal = Number(c.paidTotal ?? 0);
    return { paid, feeDue: c.feeDue != null ? Number(c.feeDue) : paidTotal + balance, paidTotal, balance, settled: paid && (c.settled ?? balance === 0),
      // V724: part paid as the database reads it — a payment made through a reference, short of the fee as stated now (never an acceptance confirmed by hand)
      partPaid: c.balanceDue != null ? !!c.balanceDue : paid && Number(c.payments ?? 0) > 0 && balance > 0,
      openReference: c.openReference ?? null, openAmount: c.openAmount != null ? Number(c.openAmount) : null, openExpiresAt: c.openExpiresAt ?? null };
  }
  const paidTotal = confirmed.reduce((s, r) => s + Number(r.amount), 0);
  const feeDue = paid ? Math.max(Number(a.fees.acceptanceFee), paidTotal) : Number(a.fees.acceptanceFee);
  const balance = Math.max(0, feeDue - paidTotal);
  const open = openReference(a, "ACCEPTANCE");
  return { paid, feeDue, paidTotal, balance, settled: paid && balance === 0, partPaid: paid && confirmed.length > 0 && balance > 0, openReference: open?.reference ?? null, openAmount: open ? Number(open.amount) : null, openExpiresAt: open?.expiresAt ?? null };
}

/** DD-MM-YYYY, or whatever JAMB sent, shown as a date where it can be read as one — day first (V717: readDate) */
export function dob(v: string | null): string {
  if (!v) return "—";
  const d = readDate(v);
  return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : v;
}
