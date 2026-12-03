/** V795: wallet money settles the outstanding school fees of past sessions. The student's own money on the wallet (old-portal
 *  outstanding fees payments, overpaid school fees, the old e-wallet, a top-up) pays any session's fees; NELFUND money and a sponsor's
 *  grant pay only the session they were paid for; money of unknown origin pays only the student's current session, never an earlier
 *  one, until the Bursary says whose it is. Past sessions are paid oldest first, the current session last. The server works out every
 *  figure (what is owed, what may pay it, what stops it: wal/api_contract.md); these are the words and the small rules the screens show
 *  them by. A field the server does not send is read as unknown, never guessed. */
import { num, naira, type Money, type OutstandingFees, type OutstandingRow } from "./outstanding-fees.ts";

/** why a session cannot be paid from the wallet now (the API's block codes; the database names IN_FLIGHT PAYMENT_IN_PROGRESS, and both
 *  are read alike) */
export type PastBlock = "UNDER_REVIEW" | "IN_FLIGHT" | "PAYMENT_IN_PROGRESS" | "ONLINE_OFF" | "CLOSED" | "WINDOW_CLOSED" | "NOTHING_USABLE";

/** one past session owed, as the server reads it: what is owed on the historical account and what of the wallet may pay it
 *  (GET /me/wallet pastFees.sessions, GET /nelfund/student/statement pastFees.sessions) */
export interface PastOwed {
  session: string;
  owed: Money;
  /** least(owed, the money that may pay this session) now; absent when the server did not say */
  usable?: Money | null;
  block?: PastBlock | string | null;
  /** the Bursary's lookup: what stops the STUDENT (the Bursar's switch "settled with the Bursary" stops the student, not the Bursary) */
  studentBlock?: PastBlock | string | null;
  /** the student may press now / the Bursary's door may (finance.wallet_past_payable), when the server sends them */
  payable?: boolean | null;
  bursary_payable?: boolean | null;
  bursaryPayable?: boolean | null;
}

/** money on the wallet that may not pay the sessions owed on the historical account (GET /me/wallet pastFees.notForPast): a loan or a
 *  grant paid for another session, money whose origin is not known; never money a refund request holds */
export interface NotForPast {
  /** the API's names (sourceCode, sourceName); the database's (source_code, source_name) read alike */
  sourceCode?: string | null; sourceName?: string | null; source_code?: string | null; source_name?: string | null;
  nature?: string | null; amount: Money; why?: "ANOTHER_SESSION" | "UNKNOWN_ORIGIN" | string | null;
}

/** GET /me/wallet and the Bursary's lookup: the past sessions owed, oldest first; the automatic use as it stands for this student */
export interface PastFees {
  owed: Money; usable?: Money | null; autoApply?: boolean | null; sessions: PastOwed[];
  /** the money the automatic use applies (the Bursar's list), whether past sessions are paid online at all (the Bursar's switch), and
   *  whether the automatic use reaches this student (in study, on probation or graduated; never a merged or deceased record) */
  autoSources?: string[] | string | null; onlinePayment?: boolean | null; autoReach?: boolean | null;
  notForPast?: NotForPast[] | null;
}

/** the student's own words for each block, shown in place of the Apply button */
export const BLOCK_WORDS: Record<PastBlock, string> = {
  UNDER_REVIEW: "Payment under review",
  IN_FLIGHT: "A payment is already on its way",
  PAYMENT_IN_PROGRESS: "A payment is already on its way",
  ONLINE_OFF: "Settled with the Bursary",
  CLOSED: "Settled with the Bursary",
  WINDOW_CLOSED: "The school fees window is closed",
  NOTHING_USABLE: "Your wallet's money cannot pay this session",
};

/** what the Bursary reviews on a session, in the words of the database's refusal (WALLET_PAST_UNDER_REVIEW) */
const UNDER_REVIEW_WHAT = "payment evidence, an archived payment, an assessment or a waiver not yet decided, a payment correction, old-portal records being reloaded, an old-portal outstanding fees payment awaiting the Bursary, or a payment received twice";

/** a sentence that says what each block means, for the line under the row */
export const BLOCK_DETAIL: Record<PastBlock, string> = {
  UNDER_REVIEW: `The Bursary is reviewing something on this session (${UNDER_REVIEW_WHAT}); the wallet pays it once the review ends.`,
  IN_FLIGHT: "A card or bank payment of this session is on its way; the wallet waits until it is confirmed, or the gateway says it was not paid, so the session is not paid twice.",
  PAYMENT_IN_PROGRESS: "A card or bank payment of this session is on its way; the wallet waits until it is confirmed, or the gateway says it was not paid, so the session is not paid twice.",
  ONLINE_OFF: "The Bursary settles fees owed from earlier sessions itself for now; ask the Bursary to apply your wallet.",
  CLOSED: "This record is closed for fees; the Bursary settles its wallet by hand.",
  WINDOW_CLOSED: "This session's fees are paid while its payment window is open.",
  NOTHING_USABLE: "None of the money on your wallet may pay this session now.",
};

export const blockWords = (b: string | null | undefined): string | null => (b ? BLOCK_WORDS[b as PastBlock] ?? "Not available now" : null);
export const blockDetail = (b: string | null | undefined): string | null => (b ? BLOCK_DETAIL[b as PastBlock] ?? null : null);

/** below ₦1 a session is not owed (the server's own rule: nothing owed under one naira) */
export const OWED_FLOOR = 1;

/** the first year of a session, for ordering ("2024/2025" → 2024); an unreadable one goes last */
export function sessionStart(s: string): number {
  const m = /^(\d{4})/.exec(s ?? "");
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/** oldest session first, as the wallet pays them */
export function oldestFirst<T extends { session: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => sessionStart(a.session) - sessionStart(b.session));
}

/** kobo, never more than was stated */
const kobo = (v: number) => Math.floor(v * 100 + 1e-6) / 100;
/** a sum to the kobo */
const round2 = (v: number) => Math.round(v * 100) / 100;
/** whether the server stated a figure at all (an absent figure is not known, never nothing) */
export const known = (v: Money | null | undefined): v is Money => v != null && v !== "";

/** what one press pays on a past session: the smaller of what is owed and what of the wallet may pay it; nothing while it is blocked,
 *  when nothing is owed, or when the server did not say what may pay it */
export function pastApplyAmount(r: PastOwed): number {
  if (r.block || r.payable === false || !known(r.usable) || num(r.owed) < OWED_FLOOR) return 0;
  const a = kobo(Math.min(num(r.usable), num(r.owed)));
  return a >= 0.01 ? a : 0;
}

/** a session owed while nothing is on the wallet: the Fees page pays it (never "press Apply", never a NELFUND rule) */
export const EMPTY_WALLET_WORDS = "Nothing on your wallet: pay this session on your Fees page";

/** the row's action in words: Apply, the block, or why none of the wallet may pay the session; with the wallet's balance, an empty
 *  wallet says the Fees page pays it (`fees`: show a link to it) */
export function pastRowWords(r: PastOwed, balance?: Money | null): { label: string; amount: number; can: boolean; fees?: true } {
  if (known(balance) && num(balance) < 0.01 && num(r.owed) >= OWED_FLOOR && (!r.block || r.block === "NOTHING_USABLE")) {
    return { label: EMPTY_WALLET_WORDS, amount: 0, can: false, fees: true };
  }
  const b = blockWords(r.block);
  if (b) return { label: b, amount: 0, can: false };
  if (num(r.owed) < OWED_FLOOR) return { label: "Nothing owed", amount: 0, can: false };
  if (!known(r.usable)) return { label: "Open your wallet to see what it may pay", amount: 0, can: false };
  const amount = pastApplyAmount(r);
  if (!amount) return { label: BLOCK_WORDS.NOTHING_USABLE, amount: 0, can: false };
  return { label: `Apply ${naira(amount)} to ${r.session}`, amount, can: true };
}

/** the outstanding fees answer's wallet part (GET /me/outstanding-fees `wallet`): what one press would apply to each owed session, what
 *  stops it, and what Apply to all would apply at most */
export interface OutstandingWallet {
  balance?: Money | null;
  usable?: Record<string, Money> | null;
  blocks?: Record<string, string | null> | null;
  total?: Money | null;
  autoApply?: boolean | null;
  autoSources?: string[] | string | null;
  onlinePayment?: boolean | null;
  autoReach?: boolean | null;
}

/** the past sessions owed read from the outstanding fees answer (the wallet page reads GET /me/wallet's own list): each past session's
 *  owed balance summed, what the wallet may pay it and its block as the server states them; a period under review, and the Bursar's
 *  switch, read from the rows when the server gave no block map */
export function pastFromOutstanding(d: Pick<OutstandingFees, "rows" | "onlinePayment"> & { wallet?: OutstandingWallet | null }): PastOwed[] {
  const by = new Map<string, PastOwed>();
  const blocks = d.wallet?.blocks;
  for (const r of d.rows) {
    if (r.kind !== "PAST" || r.door !== "HISTORICAL" || num(r.balance) <= 0 || r.status === "BEING_ASSESSED") continue;
    const p = by.get(r.session) ?? { session: r.session, owed: 0, usable: d.wallet?.usable?.[r.session] ?? null, block: blocks ? blocks[r.session] ?? null : null };
    p.owed = num(p.owed) + num(r.balance);
    if (!blocks && r.review) p.block = "UNDER_REVIEW";
    by.set(r.session, p);
  }
  return oldestFirst([...by.values()].map((p) => (!blocks && !p.block && d.onlinePayment === false ? { ...p, block: "ONLINE_OFF" } : p)));
}

/** what the outstanding fees answer says is owed now: the current session's rows and the past sessions' (a period being assessed owes
 *  nothing known yet) */
export function outstandingOwed(d: Pick<OutstandingFees, "rows">): { current: number; past: number } {
  let current = 0, past = 0;
  for (const r of d.rows) {
    if (r.status === "BEING_ASSESSED" || num(r.balance) <= 0) continue;
    if (r.kind === "CURRENT") current += num(r.balance); else past += num(r.balance);
  }
  return { current: round2(current), past: round2(past) };
}

/** what the past owes, in total */
export const pastOwedTotal = (rows: PastOwed[]): number => kobo(rows.reduce((a, r) => a + num(r.owed), 0));

/** which notes the wallet page shows: the current session's Apply as before, the fees owed from earlier sessions (with the current one
 *  when both are owed: the student chooses, Apply to all pays the oldest first), or nothing owed. `currentOwed` is what the current
 *  session's own Apply may pay: nothing when the page's session is on the historical account (it is paid among the rows). */
export function walletCases(currentOwed: Money, past: Pick<PastFees, "owed"> | PastOwed[] | null | undefined): { current: boolean; past: boolean; nothing: boolean } {
  const current = num(currentOwed) > 0;
  const pastOwed = !past ? 0 : Array.isArray(past) ? pastOwedTotal(past) : num(past.owed);
  const anyPast = pastOwed >= OWED_FLOOR;
  return { current, past: anyPast, nothing: !current && !anyPast };
}

/** why some of the wallet's money may not pay a session (finance.wallet_usable why_not), in the student's words */
export const WHY_NOT_WORDS: Record<string, string> = {
  ANOTHER_SESSION: "NELFUND money or a grant paid for another session pays only that session",
  UNKNOWN_ORIGIN: "money whose origin is not known pays only your current session until the Bursary says whose it is",
  REFUND_PENDING: "money held by a refund you asked for is not used",
  KEPT_FOR_CURRENT_SESSION: "overpaid school fees kept for your current session's fees pay only that session",
  WALLET_OWES: "the wallet owes money, which is settled first",
  UNDER_CORRECTION: "a correction of a payment credited to it is open",
};

/** GET /me/wallet, the parts the current session's Apply reads */
export interface CurrentWallet {
  session: string; balance: Money; position: { balance: Money };
  /** the page's session owes on its position but is on the historical account: it is paid among the past rows, never by this Apply */
  sessionOnHistoricalAccount?: boolean | null;
  /** what finance.wallet_usable lets the wallet pay of this session now (apply_wallet spends no more), and the first reason it is less */
  currentUsable?: Money | null; currentWhyNot?: string | null;
  /** what stops the wallet on this session now (a payment on its way), when the server says */
  currentBlock?: string | null;
}

/** the current session's Apply: what it would pay (the smaller of what is owed and what the wallet may pay this session), its button,
 *  the note that says what of the wallet is left out and why, or why none of it may pay. An older answer without `currentUsable` reads
 *  the balance as the page did before; a session on the historical account has no current Apply. */
export function currentApply(w: CurrentWallet): { onAccount: boolean; owed: number; usable: number; amount: number; can: boolean; label: string | null; note: string | null; nothing: string | null; block: string | null } {
  const onAccount = w.sessionOnHistoricalAccount === true;
  const owed = onAccount ? 0 : Math.max(num(w.position.balance), 0);
  const bal = num(w.balance);
  const stated = known(w.currentUsable);
  const usable = Math.max(stated ? num(w.currentUsable) : bal, 0);
  const why = w.currentWhyNot ? WHY_NOT_WORDS[w.currentWhyNot] ?? null : null;
  const blocked = owed > 0 && w.currentBlock ? w.currentBlock : null;
  const amount = owed > 0 && !blocked ? kobo(Math.min(usable, owed)) : 0;
  const can = amount >= 0.01;
  const out = stated && bal >= 0.01 ? round2(Math.max(bal - usable, 0)) : 0;
  const note = can
    ? `Your wallet may pay ${naira(amount)} of the ${naira(owed)} outstanding for ${w.session}${out >= 0.01 ? `; ${naira(out)} on it may not pay these fees${why ? ` (${why})` : ""}` : ""}.`
    : null;
  const nothing = can || owed <= 0 || bal < 0.01 ? null
    : blocked ? blockDetail(blocked) ?? `${blockWords(blocked)}.`
    : `None of the money on your wallet may pay the ${w.session} fees now${why ? `: ${why}` : ""}.`;
  return { onAccount, owed, usable, amount, can, label: can ? `Apply ${naira(amount)} to my fees` : null, note, nothing, block: blocked };
}

/** what the current session's Apply did, from the server's answer (POST /me/wallet/apply `applied`): never the amount the button showed */
export function currentAppliedWords(r: Record<string, unknown> | null | undefined, session: string): string {
  const a = r?.applied;
  const amount = typeof a === "number" || typeof a === "string" ? num(a) : a && typeof a === "object" && "amount" in a ? num((a as { amount: Money }).amount) : null;
  return amount != null && amount >= 0.01 ? `${naira(amount)} applied to your ${session} fees.` : `Your wallet was applied to your ${session} fees.`;
}

/** the wallet page's "Outstanding school fees" tile: the page session's debt counted once (on the historical account when it is there),
 *  and the other sessions owed named as earlier or later than the page's */
export function owedTile(positionOwed: Money, onAccount: boolean, rows: PastOwed[], session: string): { value: number; sub: string; red: boolean } {
  const at = sessionStart(session);
  const sum = (f: (r: PastOwed) => boolean) => round2(rows.filter((r) => num(r.owed) >= OWED_FLOOR && f(r)).reduce((a, r) => a + num(r.owed), 0));
  const same = sum((r) => r.session === session);
  const earlier = sum((r) => r.session !== session && sessionStart(r.session) < at);
  const later = sum((r) => r.session !== session && sessionStart(r.session) >= at);
  const own = Math.max(num(positionOwed), 0);
  const onIt = onAccount || same >= OWED_FLOOR;
  const value = same >= OWED_FLOOR ? same : own;
  const first = onIt ? "Owed on your historical account; pay it below" : own > 0 ? "Still owed for the session" : "Nothing owing";
  return { value, sub: `${first}${earlier >= OWED_FLOOR ? ` · ${naira(earlier)} from earlier sessions` : ""}${later >= OWED_FLOOR ? ` · ${naira(later)} from later sessions` : ""}`,
    red: value > 0 || earlier >= OWED_FLOOR || later >= OWED_FLOOR };
}

/** the wallet page's panel of rows: "earlier sessions" only while every row is before the page's session */
export const pastPanelTitle = (rows: PastOwed[], session: string): string =>
  rows.some((r) => sessionStart(r.session) >= sessionStart(session)) ? "Fees owed on your historical account" : "Fees owed from earlier sessions";

/** the order Apply to all pays in: the past sessions the wallet may pay, oldest first, the current session last */
export function applyAllOrder(past: PastOwed[], currentSession: string | null, currentOwed: Money): string[] {
  const order = oldestFirst(past.filter((r) => pastApplyAmount(r) > 0)).map((r) => r.session);
  if (currentSession && num(currentOwed) > 0 && !order.includes(currentSession)) order.push(currentSession);
  return order;
}

/** Apply to all is offered when it would pay more than one session (one session has its own button); the amount only when the server
 *  stated what it would apply at most */
export function applyAllWords(past: PastOwed[], currentSession: string | null, currentOwed: Money, currentCan: boolean, atMost?: Money | null): string | null {
  const order = applyAllOrder(past, currentSession, currentCan ? currentOwed : 0);
  if (order.length < 2) return null;
  return `Apply ${known(atMost) && num(atMost) >= 0.01 ? `${naira(atMost)} ` : ""}to all, oldest first (${order.join(", then ")})`;
}

/** "Use my wallet" on the outstanding fees card: on the first owed row of a session only (one press pays the session), for what the
 *  server says one press would apply; never while the server names a block. With no block map, never while a period is reviewed or
 *  being assessed, the Bursary settles the past by hand, or this session's payment is closed. */
export function walletUseAmount(r: OutstandingRow, d: Pick<OutstandingFees, "rows" | "onlinePayment" | "windowOpen"> & { wallet?: OutstandingWallet | null }): number {
  const usable = d.wallet?.usable?.[r.session];
  if (!known(usable)) return 0;
  if (num(r.balance) <= 0 || r.status === "BEING_ASSESSED") return 0;
  const same = d.rows.filter((x) => x.session === r.session && x.kind === r.kind && num(x.balance) > 0 && x.status !== "BEING_ASSESSED");
  if (same[0] !== r) return 0;
  const blocks = d.wallet?.blocks;
  if (blocks) {
    if (blocks[r.session]) return 0;
  } else {
    if (same.some((x) => x.review)) return 0;
    if (r.door === "HISTORICAL" && !d.onlinePayment) return 0;
    if (r.door === "CURRENT" && !d.windowOpen) return 0;
  }
  const owed = r.door === "HISTORICAL" && r.sessionBalance != null ? num(r.sessionBalance) : same.reduce((a, x) => a + num(x.balance), 0);
  const a = kobo(Math.min(num(usable), owed));
  return a >= 0.01 ? a : 0;
}

export const walletUseWords = (amount: number): string | null => (amount >= 0.01 ? `Use my wallet · ${naira(amount)}` : null);

/** why the outstanding fees card offers no Use my wallet on a session, when the wallet holds money and the row does not already say it
 *  (a period under review says "Payment under review"; a closed window and the Bursary settling the past are said by Pay now's words) */
export function walletBlockWords(r: OutstandingRow, d: { rows: OutstandingRow[]; wallet?: OutstandingWallet | null }): string | null {
  if (num(d.wallet?.balance) < 0.01) return null;
  const same = d.rows.filter((x) => x.session === r.session && x.kind === r.kind && num(x.balance) > 0 && x.status !== "BEING_ASSESSED");
  if (same[0] !== r) return null;
  const b = d.wallet?.blocks?.[r.session];
  if (!b || b === "WINDOW_CLOSED" || b === "ONLINE_OFF") return null;
  if (b === "UNDER_REVIEW" && same.some((x) => x.review)) return null;
  return blockWords(b);
}

/** the refusals after which the figures a button was drawn from are stale (the automatic use, another tab or the Bursary moved the money
 *  or the debt): the screen reads the server again, so the next press offers what is true now */
export const REFRESH_ON_REFUSAL = ["HFA_PAY_AMOUNT", "HFA_NOTHING_OWED", "HFA_ONLINE_OFF", "HFA_REFERENCE_STALE", "WALLET_PAST_NOTHING_OWED", "WALLET_NOTHING_TO_APPLY", "WALLET_PAST_UNDER_REVIEW",
  "WALLET_PAYMENT_IN_PROGRESS", "WALLET_PAST_NOT_ON_ACCOUNT", "WALLET_PAST_USE_OUTSTANDING", "WALLET_PAST_CLOSED"];
export const refreshOnRefusal = (p: { code?: string | null } | null | undefined): boolean => !!p?.code && REFRESH_ON_REFUSAL.includes(p.code);

/** one use of the wallet, as the server answered it (POST /me/outstanding-fees/wallet, /wallet-all, /nelfund/student/apply-past) */
export interface Applied { session: string; door?: "HISTORICAL" | "CURRENT" | string; amount: Money; reference?: string | null; receiptNo?: string | null; outstandingLeft?: Money | null }
export interface Skipped { session: string; code?: string | null; detail?: string | null }

/** what was applied, in one sentence: the amount, the session, the receipt, and what the session still owes */
export function appliedWords(a: Applied, whose: "your" | "the" = "your"): string {
  const left = known(a.outstandingLeft) ? num(a.outstandingLeft) : null;
  const receipt = a.receiptNo ? ` (receipt ${a.receiptNo})` : "";
  const tail = left == null ? "" : left >= OWED_FLOOR ? `; ${naira(left)} is still owed for ${a.session}` : `; ${a.session} is settled`;
  return `${naira(a.amount)} applied to ${whose} ${a.session} school fees${receipt}${tail}.`;
}

/** why Apply to all passed a session over, by the code the server gives (a database refusal with no code of its own reads "Refused") */
export const SKIP_WORDS: Record<string, string> = {
  WALLET_PAST_UNDER_REVIEW: BLOCK_WORDS.UNDER_REVIEW, WALLET_PAYMENT_IN_PROGRESS: BLOCK_WORDS.PAYMENT_IN_PROGRESS, HFA_ONLINE_OFF: BLOCK_WORDS.ONLINE_OFF,
  WALLET_PAST_CLOSED: BLOCK_WORDS.CLOSED, SCHOOL_FEES_PAYMENT_CLOSED: BLOCK_WORDS.WINDOW_CLOSED, WALLET_NOTHING_TO_APPLY: BLOCK_WORDS.NOTHING_USABLE,
  WALLET_PAST_NOTHING_OWED: "Nothing owed now", WALLET_PAST_NOT_ON_ACCOUNT: "Not on your historical account",
  WALLET_BUSY: "Try again in a moment", DATABASE_REFUSED: "The portal could not apply the wallet", DATABASE_RULE_REFUSED: "The portal could not apply the wallet",
};
export const skipWords = (code: string | null | undefined): string | null => (code ? SKIP_WORDS[code] ?? blockWords(code) : null);
/** one session Apply to all passed over, in words: the database's own words where it gave them (behind "the portal could not apply the
 *  wallet" for a refusal with no code of its own); "try again in a moment" when the wallet was busy */
export function skipReason(s: Skipped): string | null {
  if (s.code === "WALLET_BUSY") return SKIP_WORDS.WALLET_BUSY;
  if (s.code === "DATABASE_REFUSED" || s.code === "DATABASE_RULE_REFUSED") return `${SKIP_WORDS.DATABASE_REFUSED}${s.detail ? `: ${s.detail}` : ""}`;
  return s.detail || skipWords(s.code);
}

/** Apply to all's answer in words: each session paid, oldest first, and the first reason a session was not; when the server could not read
 *  the page back after paying (`reread`), it says the page is read again */
export function applyAllResultWords(res: { applied?: Applied[] | null; skipped?: Skipped[] | null; appliedTotal?: Money | null; reread?: boolean | null }): { ok: boolean; title: string; text: string } {
  const applied = oldestFirst(res.applied ?? []);
  const skipped = res.skipped ?? [];
  const again = res.reread ? " The page is read again for what is still owed." : "";
  const why = skipped[0] ? `${skipped[0].session}: ${skipReason(skipped[0]) || "not paid"}` : "";
  if (!applied.length) return { ok: false, title: "Nothing was applied", text: `${why || "The wallet has nothing that may pay the fees owed."}${again}` };
  const total = known(res.appliedTotal) ? num(res.appliedTotal) : applied.reduce((s, a) => s + num(a.amount), 0);
  const each = applied.map((a) => `${naira(a.amount)} to ${a.session}${a.receiptNo ? ` (${a.receiptNo})` : ""}`).join(", ");
  return { ok: true, title: `${naira(total)} applied to your school fees`,
    text: `${each}.${skipped.length ? ` Not paid: ${skipped.map((s) => `${s.session} (${skipReason(s) || "refused"})`).join("; ")}.` : ""}${again}` };
}

/** the money one use of the wallet was taken from, as the server writes it ("LEGACY_OUTSTANDING 50000.00; OVERPAID 1200.00"), in words:
 *  each source by the name the wallet holds it under */
export function splitWords(split: string | null | undefined, balances: { source_code: string; source_name: string }[] = []): string | null {
  const parts = [...(split ?? "").matchAll(/([A-Z][A-Z0-9_]*)\s+(?:NGN\s*)?([0-9][0-9,]*(?:\.[0-9]+)?)/g)]
    .map((m) => `${naira(Number(m[2].replace(/,/g, "")))} of ${balances.find((b) => b.source_code === m[1])?.source_name ?? SOURCE_WORDS[m[1]] ?? m[1]}`);
  return parts.length ? `Taken from ${parts.join(", ")}.` : null;
}
export const SOURCE_WORDS: Record<string, string> = {
  LEGACY_OUTSTANDING: "old-portal outstanding fees payments", OVERPAID: "overpaid school fees", LEGACY_WALLET: "the old e-wallet", SELF: "top-ups",
  NELFUND: "NELFUND", UNATTRIBUTED: "money of unknown origin",
};

/** the Fees page's note (GET /me/fees walletOwn): the student's own money on the wallet, shown while any session is owed — on the page of
 *  the student's current session only (another session's page cannot say what is owed now); it pays an earlier session's fees at any
 *  time (unless the Bursary settles them itself for now) and this session's while payment is open */
export interface OwnMoneyContext {
  walletOwn: Money | null | undefined;
  /** what the current session owes and what the past sessions owe (the outstanding fees answer's rows) */
  currentOwed: Money; pastOwed: Money;
  /** the current session's payment window, and the Bursar's switch for past sessions (false: the Bursary settles them) */
  windowOpen: boolean; onlinePayment?: boolean | null;
  /** the page shows the student's current session */
  pageIsCurrent?: boolean;
}
export function ownMoneyNote(c: OwnMoneyContext): { title: string; text: string } | null {
  if (!known(c.walletOwn) || num(c.walletOwn) < 0.01 || c.pageIsCurrent === false) return null;
  const current = num(c.currentOwed) > 0;
  const past = num(c.pastOwed) >= OWED_FLOOR;
  if (!current && !past) return null;
  const title = `${naira(c.walletOwn)} of your own money is on your wallet`;
  const bursary = "The Bursary settles the school fees you owe from earlier sessions itself for now: ask it to apply your wallet to them.";
  if (past && c.onlinePayment === false) {
    if (!current) return { title, text: bursary };
    return { title, text: `It pays this session's school fees: apply it on the Wallet page and pay only the rest.${c.windowOpen ? "" : " This session's fees take it when payment opens."} ${bursary}` };
  }
  const when = current && !c.windowOpen ? (past ? " Earlier sessions' fees take it now; this session's when payment opens." : " This session's fees take it when payment opens.") : "";
  return { title,
    text: `It pays ${past && current ? "the school fees you owe for this session and earlier ones" : past ? "the school fees you owe from earlier sessions" : "this session's school fees"}: apply it on the Wallet page and pay only the rest.${when}` };
}

/** the Bursar's choice of the money the automatic use applies: only the old portal's outstanding fees payments and overpaid school fees,
 *  at least one of them while it is on */
export const AUTO_SOURCE_CHOICES = ["LEGACY_OUTSTANDING", "OVERPAID"];
export function pastPolicyProblem(auto: boolean, sources: string[]): string | null {
  if (sources.some((s) => !AUTO_SOURCE_CHOICES.includes(s))) return "Only old-portal outstanding fees payments and overpaid school fees are applied automatically.";
  if (auto && !sources.length) return "Choose the money applied automatically, or turn the automatic use off.";
  return null;
}

/** a source on the wallet (finance.wallet_balances) */
export interface WalletSource { source_code: string; source_name: string; nature: string; available: Money }

/** what a source may pay of a past session's fees, in the student's words: own money pays any session; NELFUND and a grant only the
 *  session they were paid for; money of unknown origin only the current session until the Bursary says whose it is */
export function pastSourceWords(s: Pick<WalletSource, "source_code" | "source_name" | "nature">): string | null {
  switch (s.nature) {
    case "SELF": return null;
    case "LOAN": return `${s.source_code === "NELFUND" ? "NELFUND money" : s.source_name} pays only the fees of the session the Fund paid it for`;
    case "GRANT": return `${s.source_name} pays only the fees of the session it was given for`;
    default: return "Money whose origin is not known pays only your current session's fees until the Bursary says whose it is";
  }
}

/** the wallet's money that may not pay the sessions owed on the historical account, as the server worked it out for those very sessions
 *  (GET /me/wallet pastFees.notForPast): NELFUND money or a grant paid for another session, money whose origin is not known; nothing
 *  when the server did not say (never guessed from the wallet's totals, which may hold money for the session owed itself) */
export function notForPastWords(list: NotForPast[] | null | undefined, balances: { source_code: string; source_name: string }[] = []): string[] {
  return (list ?? []).filter((x) => num(x.amount) >= 0.01 && x.why !== "REFUND_PENDING").map((x) => {
    const code = x.sourceCode ?? x.source_code ?? "";
    const name = x.sourceName ?? x.source_name ?? balances.find((b) => b.source_code === code)?.source_name ?? SOURCE_WORDS[code] ?? code;
    if (x.why === "UNKNOWN_ORIGIN" || (!x.why && (x.nature === "UNKNOWN" || code === "UNATTRIBUTED"))) {
      return `${naira(x.amount)} whose origin is not known pays your current session's fees, never an earlier session's, until the Bursary says whose it is.`;
    }
    return `${naira(x.amount)} of ${code === "NELFUND" ? "NELFUND money" : name} is for another session's fees and pays only that session.`;
  });
}

/** the money the automatic use applies, by the owner's decision of 1 December 2026 (the Bursar's policy may state its own list) */
export const AUTO_SOURCES_DEFAULT = ["LEGACY_OUTSTANDING", "OVERPAID"];
export const AUTO_SOURCE_WORDS: Record<string, string> = {
  LEGACY_OUTSTANDING: "outstanding fees you paid on the old portal",
  OVERPAID: "overpaid school fees",
  LEGACY_WALLET: "your old e-wallet balance",
  SELF: "your top-ups",
};

/** a Postgres text[] as the API passes it ("{LEGACY_OUTSTANDING,OVERPAID}") or a list, into a list */
export const sourceList = (s: string | string[] | null | undefined): string[] =>
  Array.isArray(s) ? s : (s ?? "").replace(/[{}"]/g, "").split(",").map((x) => x.trim()).filter(Boolean);

const andList = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** the sources the wallet holds money of now (finance.wallet_balances, available above nothing) */
export const heldSources = (balances: { source_code: string; available: Money }[] | null | undefined): string[] =>
  (balances ?? []).filter((b) => num(b.available) >= 0.01).map((b) => b.source_code);

/** the automatic use as it stands for one student: the Bursar's switch, the money it applies, the online switch, whether it reaches the
 *  student (from the server); the money the wallet holds and the rows owed (from the page) */
export interface AutoState { autoApply?: boolean | null; autoSources?: string[] | string | null; onlinePayment?: boolean | null; autoReach?: boolean | null }

/** whether the Bursar's online switch stops the student on the past sessions: the server's flag, or any row it blocks for it */
export const pastOnlineOff = (s: AutoState | null | undefined, rows: PastOwed[] = []): boolean =>
  s?.onlinePayment === false || rows.some((r) => r.block === "ONLINE_OFF" || r.studentBlock === "ONLINE_OFF");

/** the automatic use, in the student's words: on for which of the money the student holds, waiting on the oldest session, off, out of
 *  the job's reach, stopped by the Bursary settling the past — never "on its own" where the job would not apply it; "press Apply" only
 *  when a row may be pressed (`canPress`) */
export function autoWords(s: AutoState | null | undefined, ctx: { rows?: PastOwed[]; held?: string[] | null; canPress?: boolean } = {}): string {
  const rows = ctx.rows ?? [];
  const canPress = ctx.canPress ?? true;
  const press = canPress ? ": press Apply to use your wallet on these fees." : ".";
  if (pastOnlineOff(s, rows)) return "The Bursary settles fees owed from earlier sessions itself for now, so nothing is applied from here or on its own; ask the Bursary to apply your wallet to them.";
  if (s?.autoApply == null) return canPress ? "Press Apply to use your wallet on these fees." : "";
  if (!s.autoApply) return `Nothing is applied for you on its own${press}`;
  if (s.autoReach === false) return `The University's automatic use does not reach a deferred, suspended or departed student, so nothing is applied for you on its own${press}`;
  const sources = sourceList(s.autoSources).length ? sourceList(s.autoSources) : AUTO_SOURCES_DEFAULT;
  const mine = ctx.held == null ? sources : sources.filter((x) => ctx.held!.includes(x));
  if (!mine.length) return `Nothing is applied for you on its own: the University applies only ${andList(sources.map((x) => AUTO_SOURCE_WORDS[x] ?? x.toLowerCase()))} by itself, and your wallet holds none${press}`;
  const what = andList(mine.map((x) => AUTO_SOURCE_WORDS[x] ?? x.toLowerCase()));
  const oldest = oldestFirst(rows).find((r) => num(r.owed) >= OWED_FLOOR);
  if (oldest && (oldest.block === "UNDER_REVIEW" || oldest.block === "PAYMENT_IN_PROGRESS" || oldest.block === "IN_FLIGHT")) {
    return `The University applies ${what} to these fees on its own, oldest session first; it waits while ${oldest.session}, the oldest owed, ${oldest.block === "UNDER_REVIEW" ? "is under review" : "has a payment on its way"}.${canPress ? " Press Apply to pay another session now." : ""}`;
  }
  return `The University applies ${what} to these fees on its own, oldest session first${canPress ? "; you need not wait, press Apply to do it now. Other money on the wallet is applied only when you press Apply." : "."}`;
}

/** the Bursary lookup's pill: the automatic use for this student (applied, not for this student, off, or stopped by the online switch) */
export function autoPill(s: AutoState | null | undefined, rows: PastOwed[] = [], held?: string[] | null): [string, "info" | "grey" | "warn"] | null {
  if (!s || s.autoApply == null) return null;
  if (pastOnlineOff(s, rows)) return ["Automatic use stopped: settled with the Bursary", "grey"];
  if (!s.autoApply) return ["Automatic use off", "grey"];
  const sources = sourceList(s.autoSources).length ? sourceList(s.autoSources) : AUTO_SOURCES_DEFAULT;
  if (s.autoReach === false || (held != null && !sources.some((x) => held.includes(x)))) return ["Not applied automatically for this student", "warn"];
  return [`Applied automatically: ${sources.map((x) => AUTO_SOURCE_SHORT[x] ?? x).join(", ")}`, "info"];
}
const AUTO_SOURCE_SHORT: Record<string, string> = { LEGACY_OUTSTANDING: "old-portal outstanding fees", OVERPAID: "overpaid fees" };

/** what the wallet's own money may do while the student owes on the historical account: the reason the database gives for no refund,
 *  and the action from the oldest owed session the page holds — the Bursary, a review, a payment on its way, the Fees page when nothing
 *  on the wallet may pay it, or Apply */
export function arrearsAction(e: { arrears?: boolean | null } | null | undefined, rows: PastOwed[], balance: Money | null | undefined): { text: string; fees: boolean } | null {
  if (!e?.arrears) return null;
  const oldest = oldestFirst(rows).find((r) => num(r.owed) >= OWED_FLOOR);
  if (!oldest) return null;
  switch (oldest.block) {
    case "ONLINE_OFF": return { text: "The Bursary applies your wallet to it for now: ask the Bursary.", fees: false };
    case "UNDER_REVIEW": return { text: `It is paid once the review of ${oldest.session} ends.`, fees: false };
    case "PAYMENT_IN_PROGRESS": case "IN_FLIGHT": return { text: "It is paid once the payment on its way is confirmed.", fees: false };
    case "CLOSED": return { text: "The Bursary settles it.", fees: false };
  }
  if (!known(balance) || num(balance) < 0.01 || pastApplyAmount(oldest) < 0.01) return { text: "Nothing on your wallet may pay it: pay it on your Fees page.", fees: true };
  return { text: `Press Apply beside ${oldest.session} above.`, fees: false };
}

/** Legacy Financial Reconciliation → Outstanding fees payments: what became of the student's credited outstanding fees money
 *  (finance.legacy_outstanding_wallet_use, read per student, so every credited payment of one student says the same: applied to which
 *  sessions with the receipts, what is still on the wallet, what the student owes from earlier sessions); each absent unless sent */
export interface CreditedUse { status: string; applied_to?: string | null; on_wallet?: Money | null; past_owed?: Money | null; past_status?: string | null }
export const CREDITED_ON_WALLET = "CREDITED_ON_WALLET";
export const CREDITED_ON_WALLET_WORDS = "Credited, still on the wallet while fees are owed";
/** the historical summary of the student is being worked out again: what is owed is not known now */
export const BEING_WORKED_OUT = "BEING_WORKED_OUT";

export function creditedUseWords(r: CreditedUse): { applied: string | null; onWallet: string | null; pastOwed: string | null } {
  if (r.status !== "CREDITED") return { applied: null, onWallet: null, pastOwed: null };
  const applied = r.applied_to && r.applied_to.trim() ? `The student's credits applied: ${r.applied_to.trim().replace(/NGN /g, "₦")}` : known(r.on_wallet) ? "None of the student's credits applied to fees yet" : null;
  const onWallet = known(r.on_wallet) ? (num(r.on_wallet) >= 0.01 ? `${naira(r.on_wallet)} of the student's credits still on the wallet` : "Nothing of the student's credits left on the wallet") : null;
  const pastOwed = known(r.past_owed) ? (num(r.past_owed) >= OWED_FLOOR ? `${naira(r.past_owed)} owed from earlier sessions` : null)
    : r.past_status === BEING_WORKED_OUT ? "Owed from earlier sessions: being worked out again" : null;
  return { applied, onWallet, pastOwed };
}

/** the payment's own window: what the student owes from earlier sessions — "Nothing" only when the server worked it out; a student the
 *  historical summary does not keep (deferred, suspended, departed), or one being worked out again, is not known here */
export function pastOwedWords(r: Pick<CreditedUse, "past_owed" | "past_status">): string {
  if (known(r.past_owed)) return num(r.past_owed) >= OWED_FLOOR ? `${naira(r.past_owed)} owed from earlier sessions` : "Nothing";
  return r.past_status === BEING_WORKED_OUT ? "Being worked out again: look up the wallet" : "Not worked out for this student: look up the wallet";
}

/** the dashboards' figures (GET /nelfund/wallet-past/figures) */
export interface WalletPastFigures {
  studentsHeld: number; amountHeld: Money; appliedToPast: Money; appliedPayments: number; appliedStudents?: number | null; autoApply?: boolean | null;
  /** the money the automatic use applies, the Bursar's online switch for past sessions, students whose owed figure is being worked out
   *  again (not counted above), and of the money held, that of the kinds the automatic use applies */
  autoSources?: string[] | string | null; onlinePayment?: boolean | null; staleHolders?: number | null; autoMoney?: Money | null;
  /** payments that arrived after the wallet had paid their session, held for the Bursary (W3) */
  latePayments?: number | null;
}

/** the dashboards' tiles in words: own money held while past fees are owed, what the wallets have paid of past fees, the automatic use
 *  (naming the money it applies; stopped while the Bursary settles past fees itself) */
export function walletPastTiles(f: WalletPastFigures): { label: string; value: string; warn: boolean; sub: string }[] {
  const n = Number(f.studentsHeld ?? 0), p = Number(f.appliedPayments ?? 0), stale = Number(f.staleHolders ?? 0), late = Number(f.latePayments ?? 0);
  const sources = sourceList(f.autoSources).length ? sourceList(f.autoSources) : AUTO_SOURCES_DEFAULT;
  const named = andList(sources.map((x) => AUTO_SOURCE_OFFICE_WORDS[x] ?? x));
  const auto = f.autoApply == null ? null
    : f.onlinePayment === false ? { value: "Stopped", warn: n > 0, sub: "Historical school fees are settled with the Bursary for now: nothing is applied on its own" }
    : f.autoApply ? { value: "On", warn: false, sub: `${named[0].toUpperCase()}${named.slice(1)} applied on their own; the old e-wallet and top-ups only on Apply` }
    : { value: "Off", warn: n > 0, sub: "Applied only when the student or the Bursary presses Apply" };
  return [
    { label: "Own money on wallets while past fees are owed", value: `${n.toLocaleString("en-GB")} student${n === 1 ? "" : "s"}`, warn: n > 0,
      sub: `${naira(f.amountHeld)} of their own money on the wallets${f.autoApply && f.onlinePayment !== false && known(f.autoMoney) ? `, ${naira(f.autoMoney)} of it of the kinds applied on their own` : ""}`
        + `${stale >= 1 ? `; ${stale.toLocaleString("en-GB")} more being worked out again` : ""}` },
    { label: "Applied to past fees", value: naira(f.appliedToPast), warn: false,
      sub: `${p.toLocaleString("en-GB")} wallet payment${p === 1 ? "" : "s"} of earlier sessions' fees${f.appliedStudents == null ? "" : ` for ${Number(f.appliedStudents).toLocaleString("en-GB")} student${Number(f.appliedStudents) === 1 ? "" : "s"}`}` },
    ...(auto ? [{ label: "Automatic use", ...auto }] : []),
    ...(late >= 1 ? [{ label: "Paid after the wallet paid", value: `${late.toLocaleString("en-GB")} payment${late === 1 ? "" : "s"}`, warn: true,
      sub: "A school-fee payment arrived after the wallet had paid its session: refund what was paid twice by hand, then settle it" }] : []),
  ];
}

/** a payment that arrived after the wallet had paid its session (GET /nelfund/wallet-past/late-payments), held for the Bursary */
export interface LatePayment {
  id: string; reference: string; studentId?: string | null; number?: string | null; name?: string | null; session: string; amount: Money; credit?: Money | null;
  walletReferences?: string[] | null; foundAt?: string | null; settledAt?: string | null; settledBy?: string | null; settledOffice?: string | null; settleNote?: string | null;
}
/** what the Bursary does with it, in one sentence: refund what was paid twice against THIS payment's reference, then settle the row */
export function latePaymentWords(l: LatePayment): string {
  const twice = known(l.credit) && num(l.credit) >= 0.01 ? num(l.credit) : num(l.amount);
  const wallet = (l.walletReferences ?? []).filter(Boolean);
  if (l.settledAt) return `Settled${l.settledBy ? ` by ${l.settledBy}` : ""}${l.settleNote ? `: ${l.settleNote}` : ""}.`;
  return `${naira(l.amount)} arrived for ${l.session} after the wallet had paid the session${wallet.length ? ` (${wallet.join(", ")})` : ""}: `
    + `refund the ${naira(twice)} paid twice on Refunds & Credits against ${l.reference}, then settle it here.`;
}

/** the Bursar's "Reload complete" and the Bursary's "settled" each need a note of ten characters or more */
export const noteProblem = (note: string): string | null => (note.trim().length < 10 ? "Write a note of ten characters or more; it goes on the record." : null);

/** a session whose old-portal school-fee records a Start over deleted (GET /finance/legacy-fees/reload-pending) */
export interface ReloadPending { session: string; resetAt: string; resetBy?: string | null; records?: number | null; clearedAt?: string | null; clearedBy?: string | null; clearedOffice?: string | null; clearedNote?: string | null }
export function reloadPendingWords(r: ReloadPending): string {
  const n = Number(r.records ?? 0);
  return r.clearedAt
    ? `${r.session}: the reload was marked complete${r.clearedBy ? ` by ${r.clearedBy}` : ""}${r.clearedNote ? ` (${r.clearedNote})` : ""}.`
    : `${r.session}: ${n.toLocaleString("en-GB")} school-fee record${n === 1 ? "" : "s"} deleted to be loaded again. Until the reload is marked complete, the wallet does not pay this session for a student whose record is not back.`;
}

/** the historical fees desk's line: what is on the student's wallet and what of it may pay each owing session, oldest first; an account
 *  that owes nothing says so (never "the sessions owed") */
export function historicalWalletWords(w: { balance: Money; usable?: Record<string, Money> | null; owing?: boolean | null } | null | undefined): string | null {
  if (!w || num(w.balance) < 0.01) return null;
  const each = oldestFirst(Object.entries(w.usable ?? {}).map(([session, v]) => ({ session, v: num(v) })).filter((x) => x.v >= 0.01));
  if (each.length) return `${naira(w.balance)} on the wallet, usable for these sessions: ${each.map((x) => `${x.session} ${naira(x.v)}`).join(", ")}.`;
  if (w.owing === false) return `${naira(w.balance)} on the wallet; this account owes nothing for any session.`;
  return `${naira(w.balance)} on the wallet; none of it may pay the sessions owed now.`;
}

/** the historical fees desk's link to the NELFUND desk's lookup: only for an office the lookup admits (the server says `lookUp`) */
export const historicalWalletHref = (w: { number?: string | null; lookUp?: boolean | null } | null | undefined): string | null =>
  w?.number && w.lookUp === true ? `/finance/nelfund?number=${encodeURIComponent(w.number)}` : null;

/** the Bursar's switch, said on the NELFUND desk's wallet policy: which money the portal applies on its own, or none */
export const AUTO_SOURCE_OFFICE_WORDS: Record<string, string> = {
  LEGACY_OUTSTANDING: "old-portal outstanding fees payments credited to the wallet",
  OVERPAID: "overpaid school fees credited to the wallet",
  LEGACY_WALLET: "old e-wallet balances",
  SELF: "students' top-ups",
};
export function autoPolicyWords(auto: boolean | null | undefined, sources: string | string[] | null | undefined, onlinePayment?: boolean | null): string {
  if (!auto) return "Off: a student's money pays fees owed from earlier sessions only when the student, or the Bursary on the lookup, presses Apply.";
  if (onlinePayment === false) return "On, but stopped for now: historical school fees are settled with the Bursary, so nothing is applied on its own; the Bursary applies a student's wallet on the lookup.";
  const list = (sourceList(sources).length ? sourceList(sources) : AUTO_SOURCES_DEFAULT).map((s) => AUTO_SOURCE_OFFICE_WORDS[s] ?? s);
  return `On: the portal applies ${andList(list)} to the fees owed from earlier sessions of students in study, on probation or graduated, on its own, `
    + "oldest session first, one student at a time; it waits while the oldest session owed is under review or has a payment on its way. "
    + "The old e-wallet and top-ups are applied only when the student or the Bursary presses Apply; NELFUND money and grants are never applied to an earlier session.";
}

/** the refund panel's title, from the money it would refund: the student's own money, the Fund's, or both */
export function refundTitle(choices: { nature: string }[], balances: { nature: string; available: Money }[] = []): string {
  const natures = new Set((choices.length ? choices : balances.filter((b) => num(b.available) >= 0.01)).map((c) => c.nature).filter((n) => n !== "GRANT"));
  if (natures.size === 1 && natures.has("SELF")) return "Refund of your own money";
  if (natures.size === 1 && natures.has("LOAN")) return "NELFUND refund";
  return "Refund";
}

/** the Bursary's door applies with the Bursar's switch off (the Bursary settles); every other block stops it */
export const bursaryMayApply = (r: PastOwed): boolean => r.bursary_payable ?? r.bursaryPayable ?? (!r.block || r.block === "ONLINE_OFF");

/** the Bursary lookup's "Stops it": in the office's words (never the student's), what stops the Bursary's door; the Bursar's switch,
 *  which stops only the student, said as such while the Bursary may apply; an empty wallet says so */
export const OFFICE_BLOCK_WORDS: Record<string, string> = {
  CLOSED: "Record closed (deceased or merged): the Bursary settles its wallet by hand",
  NOTHING_USABLE: "Nothing on this wallet may pay this session",
  UNDER_REVIEW: `Under review: ${UNDER_REVIEW_WHAT}`,
  PAYMENT_IN_PROGRESS: "A payment for this session is on its way",
  IN_FLIGHT: "A payment for this session is on its way",
  WINDOW_CLOSED: "The school fees window is closed",
};
export function officeStopsWords(r: PastOwed, balance?: Money | null): string {
  const usable = known(r.usable) ? num(r.usable) : null;
  const block = r.block === "ONLINE_OFF" ? null : r.block;   // an older answer sent the student's ONLINE_OFF as the block
  const studentOff = r.block === "ONLINE_OFF" || r.studentBlock === "ONLINE_OFF";
  if (known(balance) && num(balance) < 0.01 && (!block || block === "NOTHING_USABLE")) return "Nothing on this wallet";
  if (block) return OFFICE_BLOCK_WORDS[block] ?? "Not available now";
  if (usable != null && usable < 0.01) return OFFICE_BLOCK_WORDS.NOTHING_USABLE;
  if (studentOff) return bursaryMayApply(r) ? "Students may not apply it themselves now; the Bursary may" : "Settled with the Bursary";
  return "—";
}

/** the Bursary's door: an amount above nothing, no more than owed nor than the wallet may pay, and a reason of ten characters */
export function bursaryApplyProblem(a: { amount: string | number; owed: Money; usable: Money | null | undefined; reason: string; session: string }): string | null {
  const amount = typeof a.amount === "number" ? a.amount : Number(String(a.amount).replace(/[^0-9.]/g, ""));
  if (a.reason.trim().length < 10) return "Give a reason of ten characters or more; it goes on the record.";
  if (!Number.isFinite(amount) || amount < 0.01) return "Enter an amount above nothing.";
  if (amount > num(a.owed) + 1e-9) return `No more than the ${naira(a.owed)} owed for ${a.session}.`;
  if (!known(a.usable)) return "What the wallet may pay is not known; look the student up again.";
  if (amount > num(a.usable) + 1e-9) return `No more than the ${naira(a.usable)} the wallet may pay for ${a.session}.`;
  return null;
}

/** what the Bursary's confirmation says before applying: the student, the session, the amount and the money it is taken from (own
 *  money first; NELFUND or a grant only as far as it was paid for that session) */
export function bursaryConfirmWords(student: string, session: string, amount: number, balances: WalletSource[]): string {
  const held = balances.filter((b) => num(b.available) >= 0.01);
  const own = held.filter((b) => b.nature === "SELF").map((b) => b.source_name);
  const tied = held.filter((b) => b.nature === "LOAN" || b.nature === "GRANT").map((b) => b.source_name);
  const from = [own.length ? `the student's own money (${own.join(", ")})` : "", tied.length ? `${tied.join(", ")} only as far as it was paid for ${session}` : ""].filter(Boolean).join(", then ");
  return `Apply ${naira(amount)} of ${student}'s wallet to the ${session} school fees?\n\n`
    + `It is taken from ${from || "the money the wallet may use for that session"}, and recorded under your name with your reason. `
    + "The student is told. It is not undone from here.";
}

/** the Bursary lookup's "Outstanding for S": the session the page reads is on the student's historical account (a graduate's award
 *  session) — its debt is the row below, not a second figure */
export const lookupSessionOnAccount = (pf: Pick<PastFees, "sessions"> | null | undefined, session: string): boolean =>
  !!pf?.sessions?.some((r) => r.session === session && num(r.owed) >= OWED_FLOOR);
