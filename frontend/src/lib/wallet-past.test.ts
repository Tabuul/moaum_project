import { test } from "node:test";
import assert from "node:assert/strict";
import type { OutstandingFees, OutstandingRow } from "./outstanding-fees.ts";
import {
  BLOCK_WORDS, applyAllOrder, autoPolicyWords, creditedUseWords, historicalWalletWords, ownMoneyNote, pastPolicyProblem, splitWords, walletPastTiles, applyAllResultWords, applyAllWords, appliedWords, autoWords, bursaryApplyProblem, bursaryConfirmWords, bursaryMayApply,
  notForPastWords, oldestFirst, pastApplyAmount, pastFromOutstanding, pastOwedTotal, pastRowWords, pastSourceWords, refundTitle, sourceList,
  walletBlockWords, walletCases, walletUseAmount, walletUseWords, type OutstandingWallet,
} from "./wallet-past.ts";
import * as wp from "./wallet-past.ts";

const row = (patch: Partial<OutstandingRow>): OutstandingRow => ({
  kind: "PAST", session: "2024/2025", semester: 1, period: "First semester", level: 100, description: "School fees", due: 120000, paid: 0, balance: 120000,
  status: "UNPAID", reference: null, payable: true, payAmount: 120000, door: "HISTORICAL", ...patch,
});
const fees = (rows: OutstandingRow[], patch: Partial<OutstandingFees> & { wallet?: OutstandingWallet | null } = {}) => ({
  session: "2025/2026", graduated: false, onlinePayment: true, windowOpen: true, assessedFrom: "2023/2024", entrySession: "2024/2025", unassessedBefore: false, rows,
  summary: { sessions: 1, periods: rows.length, items: rows.length, outstanding: 0, pending: 0, paid: 0 }, ...patch,
});

/* ── the amount a press may apply ── */

test("one press applies the smaller of what the session owes and what the wallet may pay it, never more (the screenshot: ₦187,920 on the wallet)", () => {
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 197090, usable: 187920 }), 187920);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: 187920 }), 50000);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: "50000.005", usable: "187920.00" }), 50000);
  assert.deepEqual(pastRowWords({ session: "2024/2025", owed: 197090, usable: 187920 }), { label: "Apply ₦187,920 to 2024/2025", amount: 187920, can: true });
});

test("nothing is applied while the session is blocked, when it owes under ₦1, or when the server did not say what may pay it", () => {
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: 187920, block: "UNDER_REVIEW" }), 0);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: null }), 0);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000 }), 0);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: 0.004 }), 0);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 0.5, usable: 0.5 }), 0);
  assert.deepEqual(pastRowWords({ session: "2024/2025", owed: 0.5, usable: 0.5 }), { label: "Nothing owed", amount: 0, can: false });
  assert.deepEqual(pastRowWords({ session: "2024/2025", owed: 50000, usable: null }), { label: "Open your wallet to see what it may pay", amount: 0, can: false });
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: 9000, payable: false }), 0);
  assert.equal(pastApplyAmount({ session: "2024/2025", owed: 50000, usable: 9000, payable: true }), 9000);
});

/* ── which money ── */

test("own money pays any session; NELFUND and a grant only their own session; money of unknown origin only the current session", () => {
  assert.equal(pastSourceWords({ source_code: "LEGACY_OUTSTANDING", source_name: "Outstanding fees paid on the old portal", nature: "SELF" }), null);
  assert.equal(pastSourceWords({ source_code: "OVERPAID", source_name: "Overpaid school fees", nature: "SELF" }), null);
  assert.equal(pastSourceWords({ source_code: "NELFUND", source_name: "NELFUND", nature: "LOAN" }), "NELFUND money pays only the fees of the session the Fund paid it for");
  assert.equal(pastSourceWords({ source_code: "TETFUND", source_name: "TETFund scholarship", nature: "GRANT" }), "TETFund scholarship pays only the fees of the session it was given for");
  assert.equal(pastSourceWords({ source_code: "UNATTRIBUTED", source_name: "Unattributed", nature: "UNKNOWN" }), "Money whose origin is not known pays only your current session's fees until the Bursary says whose it is");
});

test("W24: 'Not for earlier sessions' is the server's list for the sessions owed, never the wallet's totals: NELFUND money credited for the owed session is not listed; unknown-origin money pays the current session", () => {
  // NELFUND 60,000 credited for 2024/2025 while 2024/2025 is owed: the server leaves it out (it pays that very row), so nothing is said
  assert.deepEqual(notForPastWords([]), []);
  assert.deepEqual(notForPastWords(undefined), []);
  assert.deepEqual(notForPastWords([
    { sourceCode: "NELFUND", sourceName: "NELFUND", nature: "LOAN", amount: 75000, why: "ANOTHER_SESSION" },
    { sourceCode: "TETFUND", sourceName: "TETFund scholarship", nature: "GRANT", amount: "20000.00", why: "ANOTHER_SESSION" },
    { source_code: "UNATTRIBUTED", nature: "UNKNOWN", amount: 10000, why: "UNKNOWN_ORIGIN" },
    { source_code: "NELFUND", nature: "LOAN", amount: 0.004, why: "ANOTHER_SESSION" },
    { source_code: "OVERPAID", nature: "SELF", amount: 5000, why: "REFUND_PENDING" },
  ]), [
    "₦75,000 of NELFUND money is for another session's fees and pays only that session.",
    "₦20,000 of TETFund scholarship is for another session's fees and pays only that session.",
    "₦10,000 whose origin is not known pays your current session's fees, never an earlier session's, until the Bursary says whose it is.",
  ]);
  // a grant named by the wallet's own source name when the list gives only the code
  assert.deepEqual(notForPastWords([{ source_code: "TETFUND", nature: "GRANT", amount: 1000, why: "ANOTHER_SESSION" }], [{ source_code: "TETFUND", source_name: "TETFund scholarship" }]),
    ["₦1,000 of TETFund scholarship is for another session's fees and pays only that session."]);
});

test("a session none of the wallet may pay says so, rather than offering ₦0", () => {
  assert.deepEqual(pastRowWords({ session: "2023/2024", owed: 40000, usable: 0 }), { label: "Your wallet's money cannot pay this session", amount: 0, can: false });
  assert.equal(pastRowWords({ session: "2023/2024", owed: 40000, usable: 0, block: "NOTHING_USABLE" }).label, "Your wallet's money cannot pay this session");
});

/* ── order ── */

test("past sessions are paid oldest first and the current session last", () => {
  const past = [{ session: "2024/2025", owed: 10, usable: 10 }, { session: "2022/2023", owed: 10, usable: 10 }, { session: "2023/2024", owed: 10, usable: 10 }];
  assert.deepEqual(oldestFirst(past).map((r) => r.session), ["2022/2023", "2023/2024", "2024/2025"]);
  assert.deepEqual(applyAllOrder(past, "2025/2026", 5000), ["2022/2023", "2023/2024", "2024/2025", "2025/2026"]);
  assert.deepEqual(applyAllOrder([...past, { session: "2021/2022", owed: 10, usable: 10, block: "UNDER_REVIEW" }], "2025/2026", 0), ["2022/2023", "2023/2024", "2024/2025"]);
  assert.equal(applyAllWords(past.slice(0, 1), "2025/2026", 0, true), null);
  assert.equal(applyAllWords(past.slice(0, 1), "2025/2026", 5000, true), "Apply to all, oldest first (2024/2025, then 2025/2026)");
  assert.equal(applyAllWords(past, null, 0, false, 30), "Apply ₦30 to all, oldest first (2022/2023, then 2023/2024, then 2024/2025)");
  assert.equal(applyAllWords(past.slice(0, 1), "2025/2026", 5000, false), null);
  const res = applyAllResultWords({ applied: [{ session: "2024/2025", amount: 100, receiptNo: "RCT-2024-00002" }, { session: "2023/2024", amount: 50, receiptNo: "RCT-2023-00001" }], skipped: [], appliedTotal: 150 });
  assert.equal(res.text, "₦50 to 2023/2024 (RCT-2023-00001), ₦100 to 2024/2025 (RCT-2024-00002).");
});

/* ── the wallet page's cases ── */

test("the wallet page shows the current Apply, the fees owed from earlier sessions, or nothing owed — not 'nothing outstanding' while a past session is owed", () => {
  assert.deepEqual(walletCases(0, { owed: 197090 }), { current: false, past: true, nothing: false });
  assert.deepEqual(walletCases(0, [{ session: "2024/2025", owed: 197090, usable: 187920 }]), { current: false, past: true, nothing: false });
  assert.deepEqual(walletCases(5000, null), { current: true, past: false, nothing: false });
  assert.deepEqual(walletCases(5000, { owed: 1 }), { current: true, past: true, nothing: false });
  assert.deepEqual(walletCases(0, { owed: 0.5 }), { current: false, past: false, nothing: true });
  assert.deepEqual(walletCases(0, undefined), { current: false, past: false, nothing: true });
  assert.equal(pastOwedTotal([{ session: "2023/2024", owed: "100.10" }, { session: "2024/2025", owed: 200.2 }]), 300.3);
});

test("the past sessions are read from the outstanding fees answer: summed, oldest first, each with the server's block (or, with no block map, under review or settled with the Bursary as the rows say)", () => {
  const rows = [
    row({ session: "2024/2025", semester: 1, balance: 60000, sessionBalance: 100000 }),
    row({ session: "2024/2025", semester: 2, period: "Second semester", balance: 40000, payable: false, payAmount: null }),
    row({ session: "2023/2024", balance: 30000, review: "EVIDENCE" }),
    row({ session: "2022/2023", balance: null, due: null, status: "BEING_ASSESSED" }),
    row({ session: "2025/2026", kind: "CURRENT", door: "CURRENT", balance: 5000 }),
  ];
  assert.deepEqual(pastFromOutstanding(fees(rows, { wallet: { usable: { "2024/2025": 187920 } } })), [
    { session: "2023/2024", owed: 30000, usable: null, block: "UNDER_REVIEW" },
    { session: "2024/2025", owed: 100000, usable: 187920, block: null },
  ]);
  assert.deepEqual(pastFromOutstanding(fees(rows, { onlinePayment: false, wallet: { usable: {} } })).map((r) => r.block), ["UNDER_REVIEW", "ONLINE_OFF"]);
  assert.deepEqual(pastFromOutstanding(fees(rows, { wallet: { usable: { "2023/2024": 0, "2024/2025": 187920 }, blocks: { "2023/2024": "NOTHING_USABLE", "2024/2025": "IN_FLIGHT" } } })).map((r) => r.block),
    ["NOTHING_USABLE", "IN_FLIGHT"]);
});

/* ── the outstanding fees card's Use my wallet ── */

test("Use my wallet sits on the first owed row of a session only, for what one press would apply", () => {
  const first = row({ session: "2024/2025", semester: 1, balance: 60000, sessionBalance: 100000 });
  const second = row({ session: "2024/2025", semester: 2, period: "Second semester", balance: 40000, payable: false, payAmount: null });
  const d = fees([first, second], { wallet: { balance: 187920, usable: { "2024/2025": 100000 }, blocks: { "2024/2025": null } } });
  assert.equal(walletUseAmount(first, d), 100000);
  assert.equal(walletUseAmount(second, d), 0);
  assert.equal(walletUseWords(walletUseAmount(first, d)), "Use my wallet · ₦100,000");
  assert.equal(walletUseAmount(first, { ...d, wallet: { usable: { "2024/2025": 25000 }, blocks: {} } }), 25000);
  assert.equal(walletUseAmount(first, { ...d, wallet: { usable: { "2024/2025": 187920 }, blocks: {} } }), 100000);
  assert.equal(walletUseAmount(first, { ...d, wallet: null }), 0);
  assert.equal(walletUseAmount(first, { ...d, wallet: { usable: {} } }), 0);
  assert.equal(walletUseWords(0), null);
});

test("Use my wallet is not offered on a session the server blocks, nor (with no block map) while reviewed, settled with the Bursary or its window closed", () => {
  const first = row({ session: "2024/2025", balance: 60000 });
  const cur = row({ session: "2025/2026", kind: "CURRENT", door: "CURRENT", semester: 1, balance: 5000, payAmount: 5000 });
  const cur2 = row({ session: "2025/2026", kind: "CURRENT", door: "CURRENT", semester: 2, balance: 4000, payAmount: 4000 });
  const w = (blocks: Record<string, string | null>) => ({ wallet: { balance: 200000, usable: { "2024/2025": 60000, "2025/2026": 9000 }, blocks } });
  assert.equal(walletUseAmount(first, fees([first, cur, cur2], w({ "2024/2025": "UNDER_REVIEW", "2025/2026": null }))), 0);
  assert.equal(walletUseAmount(cur, fees([first, cur, cur2], w({ "2024/2025": null, "2025/2026": "WINDOW_CLOSED" }))), 0);
  assert.equal(walletUseAmount(cur, fees([first, cur, cur2], w({ "2024/2025": null, "2025/2026": null }))), 9000);
  assert.equal(walletUseAmount(cur2, fees([first, cur, cur2], w({ "2024/2025": null, "2025/2026": null }))), 0);
  const nomap = { wallet: { usable: { "2024/2025": 187920, "2025/2026": 9000 } } };
  assert.equal(walletUseAmount(first, fees([first], { ...nomap, onlinePayment: false })), 0);
  const reviewed = row({ session: "2024/2025", balance: 60000, review: "ARCHIVED" });
  assert.equal(walletUseAmount(reviewed, fees([reviewed], nomap)), 0);
  assert.equal(walletUseAmount(cur, fees([cur], { ...nomap, windowOpen: false })), 0);
  assert.equal(walletBlockWords(first, fees([first], w({ "2024/2025": "IN_FLIGHT" }))), "A payment is already on its way");
  assert.equal(walletBlockWords(reviewed, fees([reviewed], w({ "2024/2025": "UNDER_REVIEW" }))), null);
  assert.equal(walletBlockWords(cur, fees([cur], w({ "2025/2026": "WINDOW_CLOSED" }))), null);
  assert.equal(walletBlockWords(first, fees([first], { wallet: { balance: 0, blocks: { "2024/2025": "NOTHING_USABLE" } } })), null);
});

/* ── words ── */

test("the block words are the student's: under review, a payment on its way, settled with the Bursary, the window, nothing usable", () => {
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "UNDER_REVIEW" }).label, "Payment under review");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "IN_FLIGHT" }).label, "A payment is already on its way");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "ONLINE_OFF" }).label, "Settled with the Bursary");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "CLOSED" }).label, "Settled with the Bursary");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "WINDOW_CLOSED" }).label, "The school fees window is closed");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "SOMETHING_NEW" }).label, "Not available now");
  assert.equal(pastRowWords({ session: "2024/2025", owed: 1, usable: 1, block: "PAYMENT_IN_PROGRESS" }).label, "A payment is already on its way");
  assert.equal(Object.keys(BLOCK_WORDS).length, 7);
});

test("what was applied is said with the receipt and what the session still owes", () => {
  assert.equal(appliedWords({ session: "2024/2025", amount: 187920, receiptNo: "RCT-2024-00012", outstandingLeft: 9170 }),
    "₦187,920 applied to your 2024/2025 school fees (receipt RCT-2024-00012); ₦9,170 is still owed for 2024/2025.");
  assert.equal(appliedWords({ session: "2024/2025", amount: 50000, receiptNo: null, outstandingLeft: 0 }), "₦50,000 applied to your 2024/2025 school fees; 2024/2025 is settled.");
  assert.equal(appliedWords({ session: "2024/2025", amount: 50000 }, "the"), "₦50,000 applied to the 2024/2025 school fees.");
  assert.deepEqual(applyAllResultWords({ applied: [], skipped: [{ session: "2024/2025", code: "WALLET_PAST_UNDER_REVIEW", detail: "A payment for 2024/2025 is under review." }] }),
    { ok: false, title: "Nothing was applied", text: "2024/2025: A payment for 2024/2025 is under review." });
  assert.equal(applyAllResultWords({ applied: [{ session: "2023/2024", amount: 50 }], skipped: [{ session: "2024/2025", code: "IN_FLIGHT" }] }).text,
    "₦50 to 2023/2024. Not paid: 2024/2025 (A payment is already on its way).");
});

test("the automatic use is said as the Bursar set it: on for which money, off, or stopped by the Bursary settling the past", () => {
  assert.equal(autoWords({ autoApply: true, autoSources: ["LEGACY_OUTSTANDING", "OVERPAID"] }),
    "The University applies outstanding fees you paid on the old portal and overpaid school fees to these fees on its own, oldest session first; you need not wait, press Apply to do it now. Other money on the wallet is applied only when you press Apply.");
  assert.equal(autoWords({ autoApply: true }), autoWords({ autoApply: true, autoSources: ["LEGACY_OUTSTANDING", "OVERPAID"] }));
  assert.equal(autoWords({ autoApply: false, autoSources: ["LEGACY_OUTSTANDING"] }), "Nothing is applied for you on its own: press Apply to use your wallet on these fees.");
  assert.equal(autoWords({ autoApply: true, autoSources: ["LEGACY_OUTSTANDING"], onlinePayment: false }),
    "The Bursary settles fees owed from earlier sessions itself for now, so nothing is applied from here or on its own; ask the Bursary to apply your wallet to them.");
  assert.equal(autoWords(undefined), "Press Apply to use your wallet on these fees.");
  assert.deepEqual(sourceList("{LEGACY_OUTSTANDING,OVERPAID}"), ["LEGACY_OUTSTANDING", "OVERPAID"]);
  assert.deepEqual(sourceList(["OVERPAID"]), ["OVERPAID"]);
  assert.deepEqual(sourceList(null), []);
  assert.equal(autoPolicyWords(true, "{LEGACY_OUTSTANDING,OVERPAID}"),
    "On: the portal applies old-portal outstanding fees payments credited to the wallet and overpaid school fees credited to the wallet to the fees owed from earlier sessions of students in study, on probation or graduated, on its own, oldest session first, one student at a time; it waits while the oldest session owed is under review or has a payment on its way. The old e-wallet and top-ups are applied only when the student or the Bursary presses Apply; NELFUND money and grants are never applied to an earlier session.");
  assert.equal(autoPolicyWords(false, "{LEGACY_OUTSTANDING}"), "Off: a student's money pays fees owed from earlier sessions only when the student, or the Bursary on the lookup, presses Apply.");
});

test("the refund panel says whose money it refunds: the student's own, the Fund's, or both (no longer 'NELFUND refund' for own money)", () => {
  assert.equal(refundTitle([{ nature: "SELF" }]), "Refund of your own money");
  assert.equal(refundTitle([{ nature: "SELF" }, { nature: "SELF" }]), "Refund of your own money");
  assert.equal(refundTitle([{ nature: "LOAN" }]), "NELFUND refund");
  assert.equal(refundTitle([{ nature: "LOAN" }, { nature: "SELF" }]), "Refund");
  assert.equal(refundTitle([], [{ nature: "SELF", available: 187920 }]), "Refund of your own money");
  assert.equal(refundTitle([], [{ nature: "GRANT", available: 5 }]), "Refund");
});

test("the historical fees desk says what is on the wallet and what of it may pay each owing session, oldest first", () => {
  assert.equal(historicalWalletWords({ balance: 187920, usable: { "2024/2025": 187920, "2023/2024": 40000, "2022/2023": 0 } }),
    "₦187,920 on the wallet, usable for these sessions: 2023/2024 ₦40,000, 2024/2025 ₦187,920.");
  assert.equal(historicalWalletWords({ balance: 75000, usable: {} }), "₦75,000 on the wallet; none of it may pay the sessions owed now.");
  assert.equal(historicalWalletWords({ balance: 0, usable: { "2024/2025": 0 } }), null);
  assert.equal(historicalWalletWords(null), null);
});

test("the dashboards say how many students hold own money while past fees are owed, what wallets have paid of past fees, and the automatic use", () => {
  assert.deepEqual(walletPastTiles({ studentsHeld: 20, amountHeld: 808093, appliedToPast: 1250000, appliedPayments: 14, appliedStudents: 12, autoApply: true }), [
    { label: "Own money on wallets while past fees are owed", value: "20 students", warn: true, sub: "₦808,093 of their own money on the wallets" },
    { label: "Applied to past fees", value: "₦1,250,000", warn: false, sub: "14 wallet payments of earlier sessions' fees for 12 students" },
    { label: "Automatic use", value: "On", warn: false, sub: "Old-portal outstanding fees payments credited to the wallet and overpaid school fees credited to the wallet applied on their own; the old e-wallet and top-ups only on Apply" },
  ]);
  const off = walletPastTiles({ studentsHeld: 1, amountHeld: 5, appliedToPast: 0, appliedPayments: 1, autoApply: false });
  assert.deepEqual(off.map((t) => [t.value, t.warn]), [["1 student", true], ["₦0", false], ["Off", true]]);
  assert.equal(walletPastTiles({ studentsHeld: 0, amountHeld: 0, appliedToPast: 0, appliedPayments: 0 }).length, 2);
  assert.equal(walletPastTiles({ studentsHeld: 0, amountHeld: 0, appliedToPast: 5, appliedPayments: 1 })[1].sub, "1 wallet payment of earlier sessions' fees");
});

test("the outstanding fees payments desk says what became of a credited payment: applied where, what is still on the wallet, what is owed from earlier sessions", () => {
  assert.deepEqual(creditedUseWords({ status: "CREDITED", applied_to: "NGN 131,460.00 to 2024/2025 (RCT-2024-00012); NGN 56,460.00 to 2024/2025 (RCT-2024-00013)", on_wallet: 0, past_owed: 9170 }), {
    applied: "The student's credits applied: ₦131,460.00 to 2024/2025 (RCT-2024-00012); ₦56,460.00 to 2024/2025 (RCT-2024-00013)", onWallet: "Nothing of the student's credits left on the wallet",
    pastOwed: "₦9,170 owed from earlier sessions" });
  assert.deepEqual(creditedUseWords({ status: "CREDITED", applied_to: null, on_wallet: 187920, past_owed: 197090 }), {
    applied: "None of the student's credits applied to fees yet", onWallet: "₦187,920 of the student's credits still on the wallet", pastOwed: "₦197,090 owed from earlier sessions" });
  assert.deepEqual(creditedUseWords({ status: "CREDITED" }), { applied: null, onWallet: null, pastOwed: null });
  assert.deepEqual(creditedUseWords({ status: "VERIFIED", on_wallet: 5 }), { applied: null, onWallet: null, pastOwed: null });
  assert.equal(creditedUseWords({ status: "CREDITED", on_wallet: 5, past_owed: 0.5 }).pastOwed, null);
});

test("the Fees page says how much of the student's own money is on the wallet while any session is owed, and when it may pay", () => {
  const c = (walletOwn: number | undefined, currentOwed: number, pastOwed: number, windowOpen: boolean) => ({ walletOwn, currentOwed, pastOwed, windowOpen, onlinePayment: true, pageIsCurrent: true });
  assert.deepEqual(ownMoneyNote(c(187920, 0, 197090, true)), { title: "₦187,920 of your own money is on your wallet",
    text: "It pays the school fees you owe from earlier sessions: apply it on the Wallet page and pay only the rest." });
  assert.deepEqual(ownMoneyNote(c(5000, 20000, 0, true)), { title: "₦5,000 of your own money is on your wallet",
    text: "It pays this session's school fees: apply it on the Wallet page and pay only the rest." });
  assert.equal(ownMoneyNote(c(5000, 20000, 30000, false))?.text,
    "It pays the school fees you owe for this session and earlier ones: apply it on the Wallet page and pay only the rest. Earlier sessions' fees take it now; this session's when payment opens.");
  assert.equal(ownMoneyNote(c(5000, 20000, 0, false))?.text, "It pays this session's school fees: apply it on the Wallet page and pay only the rest. This session's fees take it when payment opens.");
  assert.equal(ownMoneyNote(c(5000, 0, 0, true)), null);
  assert.equal(ownMoneyNote(c(5000, 0, 0.5, true)), null);
  assert.equal(ownMoneyNote(c(undefined, 20000, 20000, true)), null);
  assert.equal(ownMoneyNote(c(0.001, 20000, 20000, true)), null);
});

test("W26: the Fees page's own-money note reads the student's current session (not the page's) and the Bursar's switch", () => {
  const base = { walletOwn: 5000, currentOwed: 200000, pastOwed: 150000, windowOpen: true, onlinePayment: true };
  // another session's page (2026/2027 with 2025/2026 owed, or an earlier one): the note is not shown there
  assert.equal(ownMoneyNote({ ...base, pageIsCurrent: false }), null);
  // the current session's page: what each part owes, never "owed in all less this page's balance"
  assert.equal(ownMoneyNote({ ...base, currentOwed: 0, pageIsCurrent: true })?.text, "It pays the school fees you owe from earlier sessions: apply it on the Wallet page and pay only the rest.");
  assert.equal(ownMoneyNote({ ...base, pastOwed: 0, pageIsCurrent: true })?.text, "It pays this session's school fees: apply it on the Wallet page and pay only the rest.");
  // the Bursary settles past sessions itself: never "apply it on the Wallet page" for them
  assert.equal(ownMoneyNote({ ...base, currentOwed: 0, onlinePayment: false, pageIsCurrent: true })?.text,
    "The Bursary settles the school fees you owe from earlier sessions itself for now: ask it to apply your wallet to them.");
  assert.equal(ownMoneyNote({ ...base, onlinePayment: false, pageIsCurrent: true })?.text,
    "It pays this session's school fees: apply it on the Wallet page and pay only the rest. The Bursary settles the school fees you owe from earlier sessions itself for now: ask it to apply your wallet to them.");
  assert.equal(ownMoneyNote({ ...base, onlinePayment: false, windowOpen: false, pageIsCurrent: true })?.text,
    "It pays this session's school fees: apply it on the Wallet page and pay only the rest. This session's fees take it when payment opens. The Bursary settles the school fees you owe from earlier sessions itself for now: ask it to apply your wallet to them.");
  // what is owed now, from the outstanding fees answer's rows: the current session's and the past sessions' apart
  const rows = [
    row({ session: "2024/2025", balance: 60000 }), row({ session: "2024/2025", semester: 2, balance: 40000.5 }),
    row({ session: "2023/2024", balance: null, status: "BEING_ASSESSED" }), row({ session: "2022/2023", balance: -5000, status: "CREDIT" }),
    row({ session: "2025/2026", kind: "CURRENT", door: "CURRENT", balance: 5000 }), row({ session: "2025/2026", kind: "CURRENT", door: "CURRENT", semester: 2, balance: 4000 }),
  ];
  assert.deepEqual(wp.outstandingOwed({ rows }), { current: 9000, past: 100000.5 });
});

test("the money a use of the wallet was taken from is said source by source, by the wallet's own names", () => {
  assert.equal(splitWords("LEGACY_OUTSTANDING 50000.00", [{ source_code: "LEGACY_OUTSTANDING", source_name: "Outstanding fees (old portal)" }]), "Taken from ₦50,000 of Outstanding fees (old portal).");
  assert.equal(splitWords("LEGACY_OUTSTANDING 131,460.00; OVERPAID NGN 1200.50"), "Taken from ₦131,460 of old-portal outstanding fees payments, ₦1,200.5 of overpaid school fees.");
  assert.equal(splitWords(null), null);
  assert.equal(splitWords(""), null);
});

test("the Bursar chooses the money the automatic use applies: the old portal's outstanding fees payments and overpaid school fees only, at least one while it is on", () => {
  assert.equal(pastPolicyProblem(true, ["LEGACY_OUTSTANDING", "OVERPAID"]), null);
  assert.equal(pastPolicyProblem(true, ["OVERPAID"]), null);
  assert.equal(pastPolicyProblem(false, []), null);
  assert.equal(pastPolicyProblem(true, []), "Choose the money applied automatically, or turn the automatic use off.");
  assert.equal(pastPolicyProblem(true, ["LEGACY_WALLET"]), "Only old-portal outstanding fees payments and overpaid school fees are applied automatically.");
});

/* ── the Bursary's door ── */

test("the Bursary applies an amount above nothing, no more than owed nor than the wallet may pay, with a reason of ten characters; the Bursar's switch does not stop it", () => {
  const base = { owed: 50000, usable: 40000, reason: "Student asked at the desk", session: "2024/2025" };
  assert.equal(bursaryApplyProblem({ ...base, amount: "40000" }), null);
  assert.equal(bursaryApplyProblem({ ...base, amount: 40000, reason: "too short" }), "Give a reason of ten characters or more; it goes on the record.");
  assert.equal(bursaryApplyProblem({ ...base, amount: "0" }), "Enter an amount above nothing.");
  assert.equal(bursaryApplyProblem({ ...base, amount: 50000.01 }), "No more than the ₦50,000 owed for 2024/2025.");
  assert.equal(bursaryApplyProblem({ ...base, amount: 45000 }), "No more than the ₦40,000 the wallet may pay for 2024/2025.");
  assert.equal(bursaryApplyProblem({ ...base, usable: null, amount: 100 }), "What the wallet may pay is not known; look the student up again.");
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "ONLINE_OFF" }), true);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: null }), true);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "UNDER_REVIEW" }), false);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "IN_FLIGHT" }), false);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "CLOSED" }), false);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "ONLINE_OFF", bursary_payable: false }), false);
  assert.equal(bursaryMayApply({ session: "2024/2025", owed: 1, block: "UNDER_REVIEW", bursaryPayable: true }), true);
  const c = bursaryConfirmWords("Ada Example", "2024/2025", 40000, [
    { source_code: "LEGACY_OUTSTANDING", source_name: "Outstanding fees paid on the old portal", nature: "SELF", available: 40000 },
    { source_code: "NELFUND", source_name: "NELFUND", nature: "LOAN", available: 10000 },
    { source_code: "UNATTRIBUTED", source_name: "Unattributed", nature: "UNKNOWN", available: 500 },
  ]);
  assert.match(c, /^Apply ₦40,000 of Ada Example's wallet to the 2024\/2025 school fees\?/);
  assert.match(c, /taken from the student's own money \(Outstanding fees paid on the old portal\), then NELFUND only as far as it was paid for 2024\/2025/);
  assert.doesNotMatch(c, /Unattributed/);
});

/* ── review round 1 (W1–W31): the FE's part ── */

test("W7: the current session's Apply offers and reports what the wallet may pay this session (finance.wallet_usable), never the whole balance", () => {
  // 30,000 of the old e-wallet and 70,000 of NELFUND credited for another session; 100,000 owed now: the database applies 30,000
  const w = { session: "2025/2026", balance: 100000, position: { balance: 100000 }, currentUsable: 30000, currentWhyNot: "ANOTHER_SESSION" };
  const a = wp.currentApply(w);
  assert.equal(a.can, true);
  assert.equal(a.amount, 30000);
  assert.equal(a.label, "Apply ₦30,000 to my fees");
  assert.equal(a.note, "Your wallet may pay ₦30,000 of the ₦100,000 outstanding for 2025/2026; ₦70,000 on it may not pay these fees (NELFUND money or a grant paid for another session pays only that session).");
  // other-session NELFUND plus a 20,000 top-up: Apply ₦20,000
  assert.equal(wp.currentApply({ ...w, balance: 90000, currentUsable: 20000 }).label, "Apply ₦20,000 to my fees");
  // NELFUND only: no button; the page says why instead
  const none = wp.currentApply({ ...w, balance: 70000, currentUsable: 0 });
  assert.equal(none.can, false);
  assert.equal(none.label, null);
  assert.equal(none.nothing, "None of the money on your wallet may pay the 2025/2026 fees now: NELFUND money or a grant paid for another session pays only that session.");
  // a refund request holds 60,000 of 100,000: Apply ₦40,000
  assert.equal(wp.currentApply({ ...w, currentUsable: 40000, currentWhyNot: "REFUND_PENDING" }).amount, 40000);
  // an empty wallet says nothing here (the Fees page pays)
  assert.equal(wp.currentApply({ ...w, balance: 0, currentUsable: 0 }).nothing, null);
  // what was applied is the server's figure, never the button's
  assert.equal(wp.currentAppliedWords({ reference: "R", session: "2025/2026", balance: 70000, applied: 30000 }, "2025/2026"), "₦30,000 applied to your 2025/2026 fees.");
  assert.equal(wp.currentAppliedWords({ applied: { amount: "40000.00" } }, "2025/2026"), "₦40,000 applied to your 2025/2026 fees.");
  assert.equal(wp.currentAppliedWords({ reference: "R" }, "2025/2026"), "Your wallet was applied to your 2025/2026 fees.");
  // an older answer without the figure reads the balance, as the page did
  assert.equal(wp.currentApply({ session: "2025/2026", balance: 50000, position: { balance: 100000 } }).amount, 50000);
  // a payment on its way stops it (when the server says so)
  assert.equal(wp.currentApply({ ...w, currentBlock: "PAYMENT_IN_PROGRESS" }).can, false);
  assert.equal(wp.currentApply({ ...w, currentBlock: "PAYMENT_IN_PROGRESS" }).nothing, wp.BLOCK_DETAIL.PAYMENT_IN_PROGRESS);
  assert.equal(wp.currentApply({ ...w, currentBlock: "PAYMENT_IN_PROGRESS" }).block, "PAYMENT_IN_PROGRESS");
  assert.equal(wp.currentApply(w).block, null);
});

test("W13: a page session on the historical account (a graduate's award session) has no current Apply, is not counted twice, and is not called an earlier session", () => {
  const w = { session: "2025/2026", balance: 50000, position: { balance: 100000 }, sessionOnHistoricalAccount: true, currentUsable: 50000 };
  const a = wp.currentApply(w);
  assert.deepEqual([a.onAccount, a.owed, a.can, a.label], [true, 0, false, null]);
  const rows = [{ session: "2025/2026", owed: 100000, usable: 50000, block: null }, { session: "2024/2025", owed: 20000, usable: 50000, block: null }];
  assert.deepEqual(walletCases(a.owed, { owed: 120000 }), { current: false, past: true, nothing: false });
  assert.equal(applyAllWords(rows, w.session, a.owed, a.can), "Apply to all, oldest first (2024/2025, then 2025/2026)");
  assert.deepEqual(wp.owedTile(100000, true, rows, "2025/2026"), { value: 100000, sub: "Owed on your historical account; pay it below · ₦20,000 from earlier sessions", red: true });
  assert.equal(wp.pastPanelTitle(rows, "2025/2026"), "Fees owed on your historical account");
  // an ordinary in-study page: earlier sessions only, the session's own figure from its position
  const past = [{ session: "2024/2025", owed: 20000, usable: 0 }];
  assert.deepEqual(wp.owedTile(5000, false, past, "2025/2026"), { value: 5000, sub: "Still owed for the session · ₦20,000 from earlier sessions", red: true });
  assert.deepEqual(wp.owedTile(0, false, [], "2025/2026"), { value: 0, sub: "Nothing owing", red: false });
  assert.equal(wp.pastPanelTitle(past, "2025/2026"), "Fees owed from earlier sessions");
  // an earlier page (?session=2023/2024): the sessions after it are not "earlier"
  assert.equal(wp.owedTile(0, false, past, "2023/2024").sub, "Nothing owing · ₦20,000 from later sessions");
  assert.equal(wp.pastPanelTitle(past, "2023/2024"), "Fees owed on your historical account");
  // the Bursary lookup: the page's session among the rows is the account's row, not a second figure
  assert.equal(wp.lookupSessionOnAccount({ sessions: rows }, "2025/2026"), true);
  assert.equal(wp.lookupSessionOnAccount({ sessions: past }, "2025/2026"), false);
});

test("W8: the automatic use is never promised where the job would not apply it — narrowed sources, the online switch behind another block, out of reach", () => {
  const rows = [{ session: "2023/2024", owed: 50000, usable: 0, block: "UNDER_REVIEW" }, { session: "2024/2025", owed: 50000, usable: 0, block: "ONLINE_OFF" }];
  // (b) the switch off behind another block on the oldest row: the Bursary settles, nothing is applied on its own
  assert.match(autoWords({ autoApply: true, onlinePayment: true }, { rows }), /^The Bursary settles fees owed from earlier sessions itself for now/);
  assert.match(autoWords({ autoApply: true, onlinePayment: false }, { rows: [] }), /^The Bursary settles/);
  // (a) the Bursar narrowed the sources to the old portal's payments; the student holds only overpaid school fees
  assert.equal(autoWords({ autoApply: true, autoSources: "{LEGACY_OUTSTANDING}" }, { held: ["OVERPAID"] }),
    "Nothing is applied for you on its own: the University applies only outstanding fees you paid on the old portal by itself, and your wallet holds none: press Apply to use your wallet on these fees.");
  // the old e-wallet and top-ups only: nothing on its own
  assert.match(autoWords({ autoApply: true }, { held: ["LEGACY_WALLET", "SELF"] }), /^Nothing is applied for you on its own/);
  // only the money held is named
  assert.match(autoWords({ autoApply: true }, { held: ["OVERPAID", "NELFUND"] }), /^The University applies overpaid school fees to these fees on its own/);
  // (c) out of the job's reach (deferred, suspended, departed)
  assert.equal(autoWords({ autoApply: true, autoReach: false }, { held: ["LEGACY_OUTSTANDING"] }),
    "The University's automatic use does not reach a deferred, suspended or departed student, so nothing is applied for you on its own: press Apply to use your wallet on these fees.");
  // Q-E: the job waits on a held oldest session
  assert.equal(autoWords({ autoApply: true }, { rows: [{ session: "2023/2024", owed: 80000, usable: 80000, block: "UNDER_REVIEW" }, { session: "2024/2025", owed: 120000, usable: 100000 }], held: ["LEGACY_OUTSTANDING"] }),
    "The University applies outstanding fees you paid on the old portal to these fees on its own, oldest session first; it waits while 2023/2024, the oldest owed, is under review. Press Apply to pay another session now.");
  // (d) the office words: the Bursary lookup's pill has a third state; the tile and the policy say the online switch stops it
  assert.deepEqual(wp.autoPill({ autoApply: true, autoReach: false }), ["Not applied automatically for this student", "warn"]);
  assert.deepEqual(wp.autoPill({ autoApply: true }, [], ["LEGACY_WALLET"]), ["Not applied automatically for this student", "warn"]);
  assert.deepEqual(wp.autoPill({ autoApply: true }, [], ["LEGACY_OUTSTANDING"]), ["Applied automatically: old-portal outstanding fees, overpaid fees", "info"]);
  assert.deepEqual(wp.autoPill({ autoApply: true }, [{ session: "2024/2025", owed: 1, studentBlock: "ONLINE_OFF" }]), ["Automatic use stopped: settled with the Bursary", "grey"]);
  assert.deepEqual(wp.autoPill({ autoApply: false }), ["Automatic use off", "grey"]);
  assert.equal(wp.autoPill(null), null);
  const tiles = walletPastTiles({ studentsHeld: 3, amountHeld: 100, appliedToPast: 0, appliedPayments: 0, autoApply: true, onlinePayment: false });
  assert.deepEqual(tiles[2], { label: "Automatic use", value: "Stopped", warn: true, sub: "Historical school fees are settled with the Bursary for now: nothing is applied on its own" });
  assert.equal(walletPastTiles({ studentsHeld: 3, amountHeld: 100, appliedToPast: 0, appliedPayments: 0, autoApply: true, autoSources: ["OVERPAID"] })[2].sub,
    "Overpaid school fees credited to the wallet applied on their own; the old e-wallet and top-ups only on Apply");
  assert.equal(autoPolicyWords(true, "{LEGACY_OUTSTANDING}", false),
    "On, but stopped for now: historical school fees are settled with the Bursary, so nothing is applied on its own; the Bursary applies a student's wallet on the lookup.");
});

test("W2/W19: the tile names students being worked out again and the money of the kinds applied on their own", () => {
  assert.equal(walletPastTiles({ studentsHeld: 2, amountHeld: 120000, appliedToPast: 0, appliedPayments: 0, autoApply: true, staleHolders: 8, autoMoney: 60000 })[0].sub,
    "₦120,000 of their own money on the wallets, ₦60,000 of it of the kinds applied on their own; 8 more being worked out again");
});

test("W9: with a past debt the refund panel gives the action the page can take, from the oldest owed session", () => {
  const owing = { arrears: true };
  assert.equal(wp.arrearsAction({ arrears: false }, [{ session: "2024/2025", owed: 1000, usable: 1000 }], 1000), null);
  // (a) after a partial automatic payment the wallet is empty; (b) never had wallet money
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 12080, usable: 0, block: "NOTHING_USABLE" }], 0), { text: "Nothing on your wallet may pay it: pay it on your Fees page.", fees: true });
  // (c) NELFUND money only, for the current session
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 50000, usable: 0, block: "NOTHING_USABLE" }], 70000), { text: "Nothing on your wallet may pay it: pay it on your Fees page.", fees: true });
  // (d) blocked
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 50000, usable: 50000, block: "ONLINE_OFF" }], 70000), { text: "The Bursary applies your wallet to it for now: ask the Bursary.", fees: false });
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 50000, usable: 50000, block: "UNDER_REVIEW" }], 70000), { text: "It is paid once the review of 2024/2025 ends.", fees: false });
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 50000, usable: 50000, block: "PAYMENT_IN_PROGRESS" }], 70000), { text: "It is paid once the payment on its way is confirmed.", fees: false });
  // the wallet may pay it: Apply, on the oldest
  assert.deepEqual(wp.arrearsAction(owing, [{ session: "2024/2025", owed: 50000, usable: 50000 }, { session: "2023/2024", owed: 10000, usable: 10000 }], 70000), { text: "Press Apply beside 2023/2024 above.", fees: false });
  // being worked out again: the database's reason stands alone
  assert.equal(wp.arrearsAction(owing, [], 70000), null);
});

test("W17: an empty wallet is told the Fees page pays the session, never a NELFUND rule nor 'press Apply'", () => {
  assert.deepEqual(pastRowWords({ session: "2024/2025", owed: 150000, usable: 0, block: "NOTHING_USABLE" }, 0), { label: "Nothing on your wallet: pay this session on your Fees page", amount: 0, can: false, fees: true });
  assert.deepEqual(pastRowWords({ session: "2024/2025", owed: 150000, usable: 0, block: null }, "0.00"), { label: "Nothing on your wallet: pay this session on your Fees page", amount: 0, can: false, fees: true });
  // a block that says something true of the session still says it
  assert.equal(pastRowWords({ session: "2024/2025", owed: 150000, usable: 0, block: "ONLINE_OFF" }, 0).label, "Settled with the Bursary");
  // money held that may not pay it: the generic words, not a NELFUND rule
  assert.equal(pastRowWords({ session: "2024/2025", owed: 150000, usable: 0, block: "NOTHING_USABLE" }, 5000).label, "Your wallet's money cannot pay this session");
  assert.equal(wp.blockDetail("NOTHING_USABLE"), "None of the money on your wallet may pay this session now.");
  assert.doesNotMatch(wp.blockDetail("NOTHING_USABLE") ?? "", /NELFUND/);
  // nothing may be pressed: no "press Apply" in the automatic-use words
  assert.equal(autoWords({ autoApply: true }, { held: ["LEGACY_OUTSTANDING"], canPress: false }), "The University applies outstanding fees you paid on the old portal to these fees on its own, oldest session first.");
  assert.equal(autoWords({ autoApply: false }, { canPress: false }), "Nothing is applied for you on its own.");
  assert.equal(autoWords(undefined, { canPress: false }), "");
});

test("W3/W4/W20: the block details say what the database holds a session for, and never 'an hour'", () => {
  assert.match(wp.BLOCK_DETAIL.UNDER_REVIEW, /a payment correction, old-portal records being reloaded, an old-portal outstanding fees payment awaiting the Bursary, or a payment received twice/);
  assert.doesNotMatch(wp.BLOCK_DETAIL.PAYMENT_IN_PROGRESS, /hour/);
  assert.match(wp.BLOCK_DETAIL.PAYMENT_IN_PROGRESS, /until it is confirmed, or the gateway says it was not paid/);
});

test("W18: the Bursary lookup's Stops it is in the office's words; the student's switch is said as such only while the Bursary may apply", () => {
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 150000, block: "CLOSED" }, 150000), "Record closed (deceased or merged): the Bursary settles its wallet by hand");
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 0, block: "NOTHING_USABLE" }, 5000), "Nothing on this wallet may pay this session");
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 0, block: "NOTHING_USABLE" }, 0), "Nothing on this wallet");
  assert.match(wp.officeStopsWords({ session: "2024/2025", owed: 1, usable: 1, block: "UNDER_REVIEW" }, 1), /^Under review: payment evidence/);
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 1, usable: 1, block: "PAYMENT_IN_PROGRESS" }, 1), "A payment for this session is on its way");
  // the server keeps the student's block apart: ONLINE_OFF with the Bursary's door open
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 150000, block: null, studentBlock: "ONLINE_OFF", bursaryPayable: true }, 150000),
    "Students may not apply it themselves now; the Bursary may");
  // the switch off and nothing usable: never "the Bursary may"
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 0, block: "NOTHING_USABLE", studentBlock: "ONLINE_OFF", bursaryPayable: false }, 5000), "Nothing on this wallet may pay this session");
  assert.equal(wp.officeStopsWords({ session: "2024/2025", owed: 150000, usable: 150000, block: null }, 150000), "—");
  assert.doesNotMatch(Object.values(wp.OFFICE_BLOCK_WORDS).join(" "), /Your wallet|Settled with the Bursary/);
});

test("W16: Apply to all words a refusal with no code of its own, and says when the page is read again", () => {
  assert.equal(applyAllResultWords({ applied: [{ session: "2024/2025", amount: 150000 }], skipped: [{ session: "2025/2026", code: "DATABASE_REFUSED" }] }).text,
    "₦150,000 to 2024/2025. Not paid: 2025/2026 (The portal could not apply the wallet).");
  assert.equal(applyAllResultWords({ applied: [{ session: "2024/2025", amount: 150000 }], skipped: [{ session: "2025/2026", code: "DATABASE_REFUSED", detail: "SCHOOL FEES UNAVAILABLE: the screening first" }] }).text,
    "₦150,000 to 2024/2025. Not paid: 2025/2026 (The portal could not apply the wallet: SCHOOL FEES UNAVAILABLE: the screening first).");
  assert.equal(applyAllResultWords({ applied: [{ session: "2024/2025", amount: 150000 }], skipped: [{ session: "2025/2026", code: "WALLET_BUSY", detail: "could not serialize access" }], reread: true }).text,
    "₦150,000 to 2024/2025. Not paid: 2025/2026 (Try again in a moment). The page is read again for what is still owed.");
  assert.equal(applyAllResultWords({ applied: [], skipped: [{ session: "2024/2025", code: "WALLET_PAST_NOTHING_OWED" }] }).text, "2024/2025: Nothing owed now");
  assert.equal(wp.skipWords("WALLET_PAST_UNDER_REVIEW"), "Payment under review");
});

test("W25: a refusal that means the figures moved under the button makes the screen read the server again", () => {
  for (const code of ["HFA_PAY_AMOUNT", "WALLET_PAST_NOTHING_OWED", "WALLET_NOTHING_TO_APPLY", "WALLET_PAST_UNDER_REVIEW", "WALLET_PAYMENT_IN_PROGRESS"]) assert.equal(wp.refreshOnRefusal({ code }), true, code);
  assert.equal(wp.refreshOnRefusal({ code: "WALLET_PAST_REASON" }), false);
  assert.equal(wp.refreshOnRefusal({}), false);
  assert.equal(wp.refreshOnRefusal(null), false);
});

test("W27: the historical desk's wallet line says when the account owes nothing, and links to the lookup only for an office it admits", () => {
  assert.equal(historicalWalletWords({ balance: 37920, usable: {}, owing: false }), "₦37,920 on the wallet; this account owes nothing for any session.");
  assert.equal(historicalWalletWords({ balance: 37920, usable: {}, owing: true }), "₦37,920 on the wallet; none of it may pay the sessions owed now.");
  assert.equal(wp.historicalWalletHref({ number: "X/1", lookUp: true }), "/finance/nelfund?number=X%2F1");
  assert.equal(wp.historicalWalletHref({ number: "X/1", lookUp: false }), null);
  assert.equal(wp.historicalWalletHref({ number: "X/1" }), null);
  assert.equal(wp.historicalWalletHref({ number: null, lookUp: true }), null);
});

test("W19: the payment's window says 'Nothing' owed from earlier sessions only when the server worked it out", () => {
  assert.equal(wp.pastOwedWords({ past_owed: 0 }), "Nothing");
  assert.equal(wp.pastOwedWords({ past_owed: "150000.00" }), "₦150,000 owed from earlier sessions");
  assert.equal(wp.pastOwedWords({ past_owed: null }), "Not worked out for this student: look up the wallet");
  assert.equal(wp.pastOwedWords({ past_owed: null, past_status: "BEING_WORKED_OUT" }), "Being worked out again: look up the wallet");
  assert.equal(wp.known(null), false);
  assert.equal(wp.known(0), true);
  assert.equal(creditedUseWords({ status: "CREDITED", on_wallet: 5, past_owed: null, past_status: "BEING_WORKED_OUT" }).pastOwed, "Owed from earlier sessions: being worked out again");
});

test("W2/W8: the tile's money of the automatic kinds is said only while the automatic use runs", () => {
  const f = { studentsHeld: 2, amountHeld: 120000, appliedToPast: 0, appliedPayments: 0, autoApply: true, autoMoney: 60000 };
  assert.equal(walletPastTiles({ ...f, onlinePayment: false })[0].sub, "₦120,000 of their own money on the wallets");
  assert.equal(walletPastTiles({ ...f, autoApply: false })[0].sub, "₦120,000 of their own money on the wallets");
});

test("W3 (Q-G): a payment that arrived after the wallet paid its session is told to the Bursary — refund what was paid twice against its own reference, then settle", () => {
  const l = { id: "1", reference: "MOAUM-FEE-X", session: "2024/2025", amount: 80000, credit: 80000, walletReferences: ["MOAUM-FEE-W"] };
  assert.equal(wp.latePaymentWords(l),
    "₦80,000 arrived for 2024/2025 after the wallet had paid the session (MOAUM-FEE-W): refund the ₦80,000 paid twice on Refunds & Credits against MOAUM-FEE-X, then settle it here.");
  assert.equal(wp.latePaymentWords({ ...l, credit: 30000, walletReferences: [] }),
    "₦80,000 arrived for 2024/2025 after the wallet had paid the session: refund the ₦30,000 paid twice on Refunds & Credits against MOAUM-FEE-X, then settle it here.");
  assert.equal(wp.latePaymentWords({ ...l, settledAt: "2026-12-01T10:00:00Z", settledBy: "Officer", settleNote: "Refunded RF-1" }), "Settled by Officer: Refunded RF-1.");
  const tiles = walletPastTiles({ studentsHeld: 0, amountHeld: 0, appliedToPast: 0, appliedPayments: 0, latePayments: 2 });
  assert.deepEqual(tiles[tiles.length - 1], { label: "Paid after the wallet paid", value: "2 payments", warn: true,
    sub: "A school-fee payment arrived after the wallet had paid its session: refund what was paid twice by hand, then settle it" });
  assert.equal(walletPastTiles({ studentsHeld: 0, amountHeld: 0, appliedToPast: 0, appliedPayments: 0, latePayments: 0 }).length, 2);
  assert.equal(wp.noteProblem("short"), "Write a note of ten characters or more; it goes on the record.");
  assert.equal(wp.noteProblem("  Refunded on RF-2026-1  "), null);
});

test("W4: a session whose old-portal records are being reloaded says the wallet waits until the Bursar marks the reload complete", () => {
  assert.equal(wp.reloadPendingWords({ session: "2024/2025", resetAt: "2026-12-01T10:00:00Z", records: 2 }),
    "2024/2025: 2 school-fee records deleted to be loaded again. Until the reload is marked complete, the wallet does not pay this session for a student whose record is not back.");
  assert.equal(wp.reloadPendingWords({ session: "2024/2025", resetAt: "2026-12-01T10:00:00Z", records: 2, clearedAt: "2026-12-01T12:00:00Z", clearedBy: "Bursar", clearedNote: "Export loaded again" }),
    "2024/2025: the reload was marked complete by Bursar (Export loaded again).");
});

test("W6: a stale historical reference refused at checkout reads the page again (a fresh Pay now)", () => {
  assert.equal(wp.refreshOnRefusal({ code: "HFA_REFERENCE_STALE" }), true);
});
