# The old portal's e-wallet reconciled (V583, V736)

*20 Oct 2026.* **Bursary → Finance → Old E-Wallet Balances** (`/finance/legacy-wallet`; the Students Account Officer has it too,
Audit reads it). This is the final report the brief *Legacy financial migration, payment reallocation/swap & e-wallet
reconciliation* asked for. It is written against what the portal already had, which it reuses: nothing here is a second wallet,
a second ledger, a second payment system or a second swap.

## 1. What existed, and what the brief maps onto

| The brief asked for | Where it already is | Since |
|---|---|---|
| Legacy payment import, matching by strong identifiers, verification, reconciliation, duplicates, outstanding records, reset | the old-fees desk (**Old Fees History**): `finance.import_legacy_payments`, `finance.legacy_payref`, reconciliation, doubles, mislabelled items, payments never received, bank double charges | V498–V502, V561 |
| Misallocated payment → payment swap/reallocation: two officers, reason, evidence, timeline, reversal, both students told, report, old-portal payments included, no revenue change, the student record | **School Fees Payment Swaps** (`finance.payment_swap`, `SWAP/<year>/<n>`), `docs/school-fees-payment-swap.md` | V527 |
| A wallet ledger with sources, balances derived from entries, apply to fees (whole or part), top-up, refund, statement, the student's wallet page, posting on the general ledger | `finance.wallet_entry` (CREDIT, TOPUP, APPLIED, REVERSED, REFUND; by `funding_source`), `finance.apply_wallet`, `finance.wallet_statement`, `/student/wallet`, `docs/nelfund-wallet.md` | V033, V079, V327, V545 |
| Old-portal wallet funding imported once, matched, validated, queued for review | the old portal's NELFUND payments (`finance.legacy_nelfund_*`) | V327 |
| Student 360° finance: payments, swaps, wallet, refunds, receipts | the full record's Fees and payments tab | V578 |

What was missing, and what the live-shaped copy showed: the old-fees export had brought the old e-wallet in as plain payments —
2,992 **top-ups** (`E-WALLET TOP-UP (legacy)`, ₦73.8M, 2,885 students) and 8,667 **fees paid from the wallet** (method
`E-Wallet` on the note, ₦533M) — but nothing credited the wallet the portal keeps, so a student whose old wallet still held money
could not use it, and the top-ups were read as other income.

## 2. What V583 adds

**One row a student** (`finance.legacy_wallet`): the top-ups and what was paid from the old wallet, as the imported payments show
them; the old portal's own statement for the student where the Bursary holds one (it governs); the balance; the class; who
verified and who posted; the credit it became.

```
top-ups (purpose E-WALLET TOP-UP)  −  fees paid from the wallet (method E-Wallet)  =  balance
```

| Class | Meaning |
|---|---|
| COMPUTED | used ≤ top-ups and something left — for an officer to verify |
| VERIFIED | checked by the Students Account Officer or the Bursar — for another Bursar officer to post |
| POSTED | one `LEGACY_WALLET` credit stands on the wallet |
| NO_BALANCE | nothing left |
| REQUIRES_REVIEW | more was paid from the old wallet than the top-ups on file: the old wallet held money the export does not show (an earlier balance, a NELFUND credit); nothing is posted until the old portal's statement for the student is entered |
| REJECTED / FROZEN | the Bursar's decision, with a reason; reopened with one |

On the copy: 2,885 students; 1,811 with a balance (₦36.6M); 925 under review; the rest with nothing left. 6,041 other students
paid from the old wallet with no top-up on file — counted on the desk, never credited.

**The steps**
1. **Run the reconciliation** (`finance.legacy_wallet_compute`): set-based over the imported payments (0.4 s on the copy); run
   again at any time. A posted, rejected or frozen row keeps its state; a verified row whose figures changed goes back to
   COMPUTED and says so.
2. **Enter the old portal's statement** for a student where it differs (top-ups, used, refunds, reversals, balance, where it was
   read from): the balance then rests on it and the row is verified afresh (`finance.legacy_wallet_state`).
3. **Verify** (`finance.legacy_wallet_verify`): Students Account Officer or Bursar.
4. **Post** (`finance.legacy_wallet_post`): a Bursar officer other than the one who verified (the verifier is skipped and said).
   One CREDIT on the wallet, source `LEGACY_WALLET` (a funding source of the student's own nature), dated the last top-up,
   carrying the figures and the old reference, under a batch `LEGACY-WALLET/YYYY/NNNNNN`. Once only: the row, and a unique
   index on the credit. The student is told (`LEGACY_WALLET_POSTED`).
5. The student **applies it to the session's fees** on the wallet page, wholly or in part, exactly as any wallet money: one
   school-fees reference confirmed from the wallet (channel `NELFUND wallet`), the shortfall paid through the gateway. The fee
   position, the clearances and the examination card read it as paid. From V795 it also pays the fees owed for **earlier
   sessions**, as the historical account states them, oldest first: the student presses Apply among *Fees owed from earlier
   sessions* or *Use my wallet* on the outstanding fees card, or the Students Account Officer or the Bursar applies it with a reason
   (§9). It is never applied automatically.

**Reports.** Excel and PDF with S/N first (the brief's §54 columns); the figures; the batches. The full record's Fees and payments
tab shows the old wallet: topped up, paid from it, balance, posted, applied, left.

## 3. The ledger

A legacy-wallet credit is drawn from **3900 Opening balance / suspense** into **2100 Student deposits & wallet**, as V545 draws
every old-portal credit (`finance.gl_wallet_credit_account` now says so for the source as well). The top-ups' cash was booked
when the old payments were imported, so the Bursary settles 3900 from **Accounting → Wallet opening** (V552). Applying the credit
to fees posts Dr 2100 / Cr fee income — no new cash, as for every wallet application. The top-up purpose is now classed
`WALLET_TOP_UP` (a wallet deposit, as a gateway top-up is), so the payments reports no longer read it as other income.

## 4. Who may

| Office | May |
|---|---|
| Students Account Officer, Bursar | run the reconciliation, enter a statement, verify |
| Bursar | post (never what they verified themselves), reject, freeze, reopen |
| Audit, Registry, ICT, admin, super | read (V603: no longer the College's Finance Controller, whose office is held to the College) |

Every student named is held to the office's bound; the database holds every rule (`LEGACY_WALLET_OFFICE`, the two-officer check
constraint, the unique credit).

## 5. Tests

`LegacyWalletIT`; `lib/legacy-wallet.test.ts`; check.sql V583.

## 6. Returned for correction, the desks told, the verification confirmed (V625)

The Bursar may **return** a verified balance for correction (`finance.legacy_wallet_decide('RETURN')`: a Bursar officer other than
the verifier; status RETURNED; the officer corrects it — the old portal's statement entered, or the figures read again — and
verifies it afresh). The verification is confirmed in a window that shows each balance's original top-ups, what was used, the
eligible balance and the amount to credit, with the explicit confirmation and the remarks. The Bursar's office holders are told
of balances verified and waiting (`LEGACY_WALLET_WAITING`), the verifier of a rejection, freeze or return (`LEGACY_WALLET_DECIDED`),
the student of a rejection (`LEGACY_WALLET_REJECTED`). The Legacy Financial Reconciliation desk (`docs/legacy-financial-reconciliation.md`)
reads this desk's figures beside the outstanding fees.

## 7. Read in date order (V736)

The University's word of 12 November 2026, with the Bursar's screenshot: BSU/BM/RAD/23/3567 topped up ₦61,700 on 7 October 2026
and read "Requires review", balance nil — "this is real wallet topup". The student paid ₦102,720 of 2025/2026 first-semester
school fees from the old wallet on 20 April 2026, six months before that top-up. V583 took all the top-ups on file less all that
was paid from the wallet, so the April payment was taken out of the October top-up. A payment cannot draw on a later top-up.

V736 reads each student's wallet in date order: top-ups in, wallet payments out, a day's top-ups before that day's payments
(the old-fees export carries the payment day only, stamped at midnight: a top-up the same day may have funded the payment, so it
is counted first).
Whatever the wallet paid beyond what had been topped up on file before it came from top-ups the export does not show
(`paid_before_topups`), so it takes nothing of the later top-ups:

```
balance = top-ups − paid from the wallet + paid_before_topups      (the running balance, floored at nil where the wallet paid more than it held on file)
```

The balance is never more than was provably topped up and not paid out after. For the reported student: ₦61,700, computed, with
the finding *Paid from the old wallet before these top-ups: the top-ups since are the balance* (shown as information, not as a
fault). A student whose wallet paid more after the last top-up than was on file keeps nothing and stays under review: their
top-ups were spent, and the old portal's statement still governs.

| Class | V736 |
|---|---|
| COMPUTED | the balance read in date order is above nil (`PAID_BEFORE_TOPUPS` where the wallet paid beyond the top-ups before them) |
| REQUIRES_REVIEW | nothing is left and the wallet paid beyond what was on file (`USED_EXCEEDS_TOPUPS`) |
| NO_BALANCE | nothing is left, nothing paid beyond what was on file |

A verified balance the date order reads otherwise goes back to be verified again (`CHANGED_AFTER_VERIFICATION`); a posted one is
kept and marked `CHANGED_AFTER_POSTING` with both amounts. A top-up whose day is not known (dated on or after the day it was recorded here:
an undated row the import stamps with its own moment, or the retired upload's day that V502 kept) is counted before everything,
so it is never taken for untouched money. The old portal's statement, when entered, is compared with the date-order balance, and
the posted credit's note says what was paid before the top-ups, so its figures add up to the amount. The old portal's statement governs as before, and two Bursary officers
still verify and post every balance; nothing is posted by V736. The migration runs the reconciliation again where it has been run.

On a copy of live (late October): 178 of the 3,878 students under review have a balance (₦3,229,633), 2 of the 285 computed balances
rise (₦8,000), 3,700 stay under review. The desk's To verify tile counts the balances read in date order; the table's *How* reads
"Top-ups − paid, in date order" with what was paid before.

Tests: check.sql V736 (the University's case ₦61,700; a top-up spent by a later larger payment held for review; a mixed history with
a top-up and a payment on one day, ₦59,000; an ordinary balance as before; an undated top-up leaves nothing; a statement equal
to the date-order balance is not "differs"; verified, posted (the note saying what was paid before) and applied to fees; a verified
balance re-dated goes back; a posted one is marked). `LegacyWalletIT.aTopUpAfterTheWalletPaidBeyondWhatWasOnFileIsTheBalanceAndReachesTheStudentsWallet`
through the desk and the student's wallet. `lib/legacy-wallet.test.ts`.

## 8. Overpaid school fees on the same wallet (V781)

The old e-wallet's credit (funding source `LEGACY_WALLET`, this desk) and the credit of overpaid school fees (source `OVERPAID`,
V625) are two sources of one wallet and stay apart. This desk is unchanged. What V781 changes for the second:

- The credit is asked for in bulk on the **Overpaid school fees** desk (`docs/overpaid-school-fees.md`) as well as one student at a
  time on Legacy Financial Reconciliation, for any overpaid student, old portal or new; a different Bursary officer approves.
- **A hand credit of source `OVERPAID` is refused** (`WALLET_OVERPAID_ROUTE`) and so is a wallet reset while one is on the wallet
  (`WALLET_RESET_OVERPAID_CREDIT`): the credit is written by an approved request only, whatever tries to write it.
- Its statement line is plain: "Overpaid school fees of {session} credited to your wallet ({reference})", with no officer and no
  evidence. The migration made the notes already on wallets plain (the evidence stays on the request).
- The student applies it on the Wallet page exactly as any wallet money (Apply), or asks there for it as a refund of that source.
  From V795 it also pays fees owed for earlier sessions, and the portal applies it to them on its own while the Bursar's automatic
  use is on, for a student in study, on probation or graduated (§9). For a past session, the part a decision above the excess keeps
  back for the current session is never spent, by this source or another on the same wallet.

## 9. Fees owed from earlier sessions (V795)

*1 December 2026.* The old e-wallet's credit is the student's own money, and from V795 it pays the school fees owed for past sessions
as well as the current session's (`docs/wallet-pays-outstanding-fees.md`):

- **Past sessions, oldest first,** on the historical account's figure: a payment `School fees <S> (historical)` on the channel
  `NELFUND wallet`, one APPLIED entry of source `LEGACY_WALLET` (after any old-portal outstanding fees payment and overpaid school
  fees on the same wallet, before a top-up). The ledger is the same as for the current session: Dr 2100 / Cr school fees, tagged with
  the past session.
- **Never automatic.** The portal's automatic use applies only old-portal outstanding fees payments and overpaid school fees; the old
  e-wallet's money is applied when the student presses Apply or the Bursary applies it from *Look up a student's wallet*.
- **Refundable from any session's page.** `LEGACY_WALLET` money is counted over every session for a refund (as overpaid school fees
  are since V781), once the student's current session is paid and the historical account owes nothing for any session, whichever
  session's page asks (the owner's Q7 as given; the approval checks again); before V795 the page saw only the money of its own
  session. A refund is asked on a session of the calendar (`WALLET_REFUND_SESSION` otherwise).
- **Not reset.** A wallet holding a `LEGACY_WALLET` credit is not reset (`WALLET_RESET_LEGACY`): the reset would delete the credit and
  the balance would read unposted and could be posted again. The notice `LEGACY_WALLET_POSTED` says the money may pay fees owed from
  earlier sessions too, where the University has not reworded it.
