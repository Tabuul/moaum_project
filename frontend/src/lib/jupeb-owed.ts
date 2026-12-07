/** V803: what a JUPEB student the old portal admitted still owes on this portal, and what an awaited O'Level result (AR) means on the
 *  record. Pure, read from what the server returns — the server decides who may pay what (jupeb.status_checking, jupeb.new_fee_reference)
 *  and what meets the requirement (jupeb.olevel_check); these only put it in words. */

export type PillKind = "grey" | "info" | "ok" | "bad" | "warn";

export interface OwedRecord { legacy_source: string | null; state: string; checking_paid_at: string | null; accepted_at: string | null }

/** a student the old portal admitted, in study, owes the admission status checking fee and the acceptance fee the old portal never took */
export function oldPortalOwes(c: OwedRecord): { inStudy: boolean; owes: boolean; checking: boolean; acceptance: boolean } {
  const inStudy = c.legacy_source === "OLD_PORTAL" && c.state !== "COMPLETED" && c.state !== "WITHDRAWN";
  const checking = inStudy && !c.checking_paid_at;
  const acceptance = inStudy && !c.accepted_at;
  return { inStudy, owes: checking || acceptance, checking, acceptance };
}

/** what holds the school fee back is the server's (jupeb.school_fee_hold): the admission fees the old portal never took, then a programme
 *  not on record (the fee is Science or Non-Science, and it is frozen the first time it is charged) */
export type SchoolFeeHold = "OLD_PORTAL_FEES" | "PROGRAMME";

export const SCHOOL_FEE_HOLD_WORDS: Record<"OLD_PORTAL_FEES" | "PROGRAMME", [string, string]> = {
  OLD_PORTAL_FEES: ["The admission fees first", "The admission status checking fee and the acceptance fee were not paid on the old portal. Pay them on the Admission tab, the checking fee first; your school fees follow them."],
  PROGRAMME: ["Your subject combination first", "Your programme is not on record, and it decides whether you pay the Science or the Non-Science school fee. Register your subject combination on the Subjects tab, then pay here."],
};

/** the status of the checking or the acceptance fee in the payment summary */
export function admissionFeeStatus(kind: "CHECKING" | "ACCEPTANCE", c: OwedRecord): [string, PillKind] {
  const paid = kind === "CHECKING" ? c.checking_paid_at : c.accepted_at;
  if (paid) return ["Paid", "ok"];
  const owed = oldPortalOwes(c);
  if (kind === "CHECKING" ? owed.checking : owed.acceptance) return ["Unpaid", "warn"];
  return [kind === "CHECKING" ? "When checking opens" : "If admitted", "grey"];
}

export interface OlevelCheck {
  credits: number; english: boolean; mathematics: boolean; sittings: number; ok: boolean; reasons: string[];
  /** V803: subjects awaited (AR) and not a credit at the other sitting; met only by counting them */
  awaiting?: number; awaiting_subjects?: string[]; provisional?: boolean;
}

const sentence = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** the JUPEB Office's and the candidate's reading of the O'Level: met, met provisionally on a result awaited, not met, not entered */
export function olevelVerdict(k: OlevelCheck | null | undefined): { kind: PillKind; label: string } {
  if (!k || !k.sittings) return { kind: "grey", label: "Not entered" };
  const awaited = (k.awaiting_subjects ?? []).join(", ");
  if (k.ok && k.provisional) return { kind: "warn", label: `Awaiting result (AR) in ${awaited} — meets the requirement provisionally` };
  if (k.ok) return { kind: "ok", label: `${k.credits} credits — meets the requirement${(k.awaiting ?? 0) > 0 ? `; ${awaited} still awaited` : ""}` };
  return { kind: "bad", label: k.reasons.map(sentence).join("; ") || "Does not meet the requirement" };
}

/** the O'Level word on the JUPEB Office's list */
export function olevelListWord(r: { olevel_entered?: number | null; olevel_ok?: boolean | null; olevel_provisional?: boolean | null; olevel_awaiting?: number | null }): string {
  if (!r.olevel_entered) return "—";
  const n = r.olevel_awaiting ?? 0;
  /* met only by counting what is awaited (the admission stands on it), or met outright with a subject still awaited beside */
  if (r.olevel_ok) return r.olevel_provisional ? `Awaiting (${n})` : n > 0 ? `Met · ${n} awaiting` : "Met";
  return n > 0 ? `Not met · ${n} awaiting` : "Not met";
}

/** the subjects entered as awaited, sitting by sitting, for the candidate to give the released grade */
export function awaitedLines(olevel: { sitting: number; subject: string; grade: string; exam_type?: string; exam_number?: string | null; exam_year?: number | null }[]) {
  return olevel.filter((o) => o.grade === "AR").map((o) => ({ sitting: o.sitting, subject: o.subject, body: o.exam_type ?? null, number: o.exam_number ?? null, year: o.exam_year ?? null }));
}

/** the grades to send: only the subjects given a released grade */
export function releasedGrades(lines: { sitting: number; subject: string }[], picked: Record<string, string>) {
  return lines.map((l) => ({ sitting: l.sitting, subject: l.subject, grade: picked[`${l.sitting}|${l.subject}`] ?? "" }))
    .filter((g) => /^(A1|B2|B3|C4|C5|C6|D7|E8|F9)$/.test(g.grade));
}

/** the condition the admission letter states while the admission stands on a result awaited — and, once a result released (or
 *  corrected) falls short, that it does not meet the requirement: the offer is never printed as if it did */
export function awaitedLetterCondition(k: OlevelCheck | null | undefined): string | null {
  if (!k || !k.sittings) return null;
  if (k.provisional) {
    return `Your O'Level result in ${(k.awaiting_subjects ?? []).join(", ")} was awaited (AR) when you were admitted: this offer stands on that result meeting the requirement — `
      + "five credits including English Language and Mathematics, at no more than two sittings. Enter the grades and upload the result on the JUPEB portal "
      + "as soon as it is released; a result that does not meet the requirement is referred to the JUPEB Office.";
  }
  if (!k.ok) {
    return "Your O'Level result on record does not meet the requirement (five credits including English Language and Mathematics, at no more than two sittings): "
      + "this offer is subject to the JUPEB Office's review of your result.";
  }
  return null;
}

/** after the released grades are saved: what is left to do with the result slip — upload it where none is on file, replace the one
 *  on file (which shows AR) where one is — or nothing */
export function slipAfterSupply(docs: { kind: string; sitting: number | null; label: string; status: string | null; upload_open?: boolean }[]): string {
  const due = docs.filter((d) => d.kind === "OLEVEL_RESULT" && (d.upload_open || d.status === "REPLACEMENT_REQUIRED"));
  if (!due.length) return "";
  return ` Upload the released result on the Documents tab: ${due.map((d) => d.label).join(" and ")}.`;
}

/** V804: where a payment owed back stands — refunded, a refund on its way, or still owed back (waiting for the account, or for the
 *  Bursary) — for the student's Payments tab and the Bursary's list */
export function owedBackState(o: { amount: number; raised: number; refunded: number; owed: number; refunds: { state: string }[] }, accountGiven: boolean,
  desk = false): [string, PillKind] {
  if (Number(o.refunded) >= Number(o.amount)) return ["Refunded", "ok"];
  if (o.refunds.some((r) => r.state === "PROPOSED" || r.state === "APPROVED")) return ["Refund on its way", "info"];
  if (Number(o.owed) <= 0) return ["Settled", "ok"];
  if (accountGiven) return desk ? ["To refund", "warn"] : ["With the Bursary", "warn"];
  return desk ? ["Waiting for the student's account", "grey"] : ["Give your account", "warn"];
}

/** V804: the headline of the student's payments owed back: refunded only once the money has left, on its way while a refund awaits
 *  approval or payment, otherwise what is still owed back */
export function owedBackHeadline(list: { amount: number; refunded: number; owed: number; refunds: { state: string }[] }[]): [string, PillKind] {
  if (list.every((o) => Number(o.refunded) >= Number(o.amount))) return ["Refunded", "ok"];
  const owed = list.reduce((a, o) => a + Number(o.owed), 0);
  if (owed > 0) return [`₦${owed.toLocaleString("en-NG", { maximumFractionDigits: 2 })} owed back`, "warn"];
  if (list.some((o) => o.refunds.some((r) => r.state === "PROPOSED" || r.state === "APPROVED"))) return ["Refund on its way", "info"];
  return ["Settled", "ok"];
}

/** V804: the student may give or change the account while a payment is owed back and no refund to it is awaiting approval or payment */
export function refundAccountOpen(list: { owed: number; refunds: { state: string }[] }[]): boolean {
  return list.some((o) => Number(o.owed) > 0) && !list.some((o) => o.refunds.some((r) => r.state === "PROPOSED" || r.state === "APPROVED"));
}
