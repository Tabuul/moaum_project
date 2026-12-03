# The old portal's OUTSTANDING FEES payments credited to the wallet (V631, 22 October 2026)

**Where:** Bursary → Legacy Financial Reconciliation (`/finance/legacy-reconciliation`), tab **Outstanding fees payments**; tiles on its
overview, on the Bursar's dashboard and on the Students Account Officer's dashboard.

## Why

The old portal took payments it filed as **OUTSTANDING FEES**: a student paying what the old portal said was still owed on a session.
The old-fees import brought each one in as `OUTSTANDING FEES (legacy) · semester N`, with its own reference ending `-OUTSTANDINGFEES`
and the old payment number kept. The portal counts as school fees only payments whose purpose begins "School fees", so these never
count towards a session's fees. MOAU/AD/BUS/25/12847, for one, paid ₦6,709 as OUTSTANDING FEES on 2025/2026 semester 2 and the portal
still showed ₦6,708.42 owed. On the live-shaped copy there are 1,193 such payments by 807 students, ₦59.8m, from 2012/2013 to 2026/2027.

The University asked for them to be listed apart, verified, and credited by the Bursar to the students' wallets for the students to use.
They are **not** turned into school fees: each payment stays as it was imported.

## The road to the wallet

1. **Listed.** Every such payment is one row. Each row shows:
   - the student and the session and semester;
   - the old payment number and the method the old portal recorded (Interswitch, E-Wallet and so on);
   - the student's school-fee position on that session today: due, paid as school fees, owed;
   - where the payment stands: **To verify**, **Returned to the officer**, **Verified · waiting for the Bursar**, **Credited to the wallet** or **Rejected**.
2. **Verified.** The Students Account Officer (or the Bursar) ticks payments, checks them against the records and verifies them. A window shows the payments, asks for remarks and needs the explicit confirmation. Nothing is credited at this stage. The Bursar's office holders are told what waits (`LEGACY_OUTSTANDING_WAITING`).
3. **Credited.** A Bursar officer **other than the one who verified** ticks the verified payments and credits them:
   - Each payment becomes one `CREDIT` on the student's wallet, for the payment's own amount.
   - The credit has source **LEGACY_OUTSTANDING**, the student's own money. It is applied to fees after a loan or a grant, and refunded as own money.
   - The credits go under a batch `LEGACY-OUTSTANDING/YYYY/NNNNNN`. A call that credits nothing uses no batch number.
   - The student is told the amount and the new balance (`LEGACY_OUTSTANDING_CREDITED`).
   - A payment is skipped, with the reason given, when it is:
     - not verified, or verified by the person crediting it;
     - changed since it was verified (amount, student or purpose);
     - on a merged or deceased student's record;
     - already credited.
4. **Used.** The credit pays the school fees the student owes, the current session's or an earlier one's (V795, below). On the example, ₦6,708.42 is applied to 2025/2026 and its school fees read fully paid, with ₦0.58 left on the wallet. A payment the old portal took for an earlier session (2024/2025, say) pays that session's fees as the historical account states them: the student presses Apply on the wallet page or *Use my wallet* on the outstanding fees card, the Students Account Officer or the Bursar applies it from the NELFUND desk's lookup, or the portal applies it on its own while the Bursar's automatic use is on (for a student in study, on probation or graduated).

The Bursar can also act on a single payment, always giving a reason of ten characters or more:
- **reject** a payment not yet credited (the student is told, `LEGACY_OUTSTANDING_REJECTED`);
- **return** a verified payment to the officer (by an officer other than the verifier);
- **reopen** a rejected payment so the officer can verify it again.

The officer is told of a rejection or return (`LEGACY_OUTSTANDING_DECIDED`).

**On the ledger:** the credit is drawn from Opening balance / suspense (3900) into Student deposits & wallet (2100), as every old-portal credit is (V545, V583).

**Once only:**
- A payment carries at most one credit (`finance.legacy_outstanding_payment.wallet_entry_id` is unique).
- A credited payment is never decided again.
- A credited payment cannot be deleted: the old-fees reset keeps it, and any other delete is refused with `LEGACY_OUTSTANDING_CREDITED`.

## API

Readers: Bursar, Students Account Officer, Audit, Registrar, ICT and super. Verify: Bursar, Students Account Officer and super. Credit and decide: Bursar and super.

- `GET /api/v1/finance/legacy-reconciliation/outstanding-payments?status&session&q&fac&dept&student&limit`
  - Lists the payments. `status` takes `WAITING`, `RETURNED`, `VERIFIED`, `CREDITED`, `REJECTED`, `TO_VERIFY` (waiting or returned), or `CREDITED_ON_WALLET` (V795: credited, the money still on the wallet while the historical summary says past fees are owed).
  - V795: the student's first credited row of the answer carries `wallet_credited`, `wallet_applied`, `applied_to` (e.g. `NGN 150,000.00 to 2024/2025 (RCT-2024-00012)`), `on_wallet`, `past_owed` and `past_status` (`finance.legacy_outstanding_wallet_use`). The figures are the student's, not the payment's, so the student's other rows do not repeat them; the answer of `…/{paymentId}/decide` carries them the same way. `past_owed` is null when it is not known: `past_status` `BEING_WORKED_OUT` while the student's historical summary is being worked out again, no status for a student the summary does not keep (deferred, suspended, departed). Neither means nothing is owed.
- `POST …/outstanding-payments/verify` with `{ids, note, confirmed}`
  - `confirmed` must be true (`LEGACY_OUTSTANDING_CONFIRM`).
  - Returns `{verified, asked}`.
- `POST …/outstanding-payments/credit` with `{ids, note}`
  - Returns `{batch_ref, credited, amount, skipped, skipped_why}`.
- `POST …/outstanding-payments/{paymentId}/decide` with `{action: REJECT|RETURN|REOPEN, reason}`
- `GET …/figures` gains `outstandingPayments`, with these figures:
  - payments, students and amount;
  - waiting, returned, verified, credited and rejected;
  - the amount applied to fees and refunded;
  - totals by session, and the credit batches.

Database: `finance.legacy_outstanding_payment` (one row per payment acted on) and these functions: `finance.legacy_outstanding_payment_rows`, `_verify`, `_credit`, `_decide` and `_figures`.

## Tests

- **check.sql V631**, on a made-up student:
  - The OUTSTANDING FEES payments are listed and the school-fees one is not.
  - The Registrar is refused, and the officer verifies once.
  - The verifier cannot credit; another Bursar officer credits once, through 3900.
  - The credited payment can be neither deleted nor rejected.
  - The old-fees reset keeps the credited payment and removes the others.
- **`LegacyReconciliationIT.anOldPortalOutstandingFeesPaymentReachesTheWalletByTheOfficersVerificationAndAnotherBursarsCredit`**, through the API:
  - The payment is listed, and a student is refused.
  - The confirmation is required, and the Bursar is told.
  - The officer cannot credit, even as Bursar. A return needs a reason, and the officer is told and verifies again.
  - Another Bursar officer credits once, and the student is told. A second credit and a rejection are refused.
  - The student applies the credit and the session reads paid in full.

## The credit pays fees owed from earlier sessions (V795, 1 December 2026)

Before V795 the credit could pay only the session the wallet page asked for, the current one, priced at the student's level today. A
student whose old-portal OUTSTANDING FEES payments were of an earlier session, and whose current session was settled, held the money
with nothing to apply it to, and the refund said "There are fees owed from a previous session". The owner's request of 1 December 2026
closed that loop (`docs/wallet-pays-outstanding-fees.md`):

- **The credit pays past sessions.** What a past session owes is the historical account's figure; the wallet's payment is recorded as
  that session's school fees (`School fees <S> (historical)`, channel `NELFUND wallet`, one APPLIED entry of source
  `LEGACY_OUTSTANDING`), oldest session first, first semester first. The current session is still paid through the wallet's Apply.
- **Automatically.** By the owner's decision the portal applies `LEGACY_OUTSTANDING` money (and overpaid school fees) to the fees owed
  for past sessions on its own while the Bursar's switch is on (it ships on) and historical fees are paid online: one session a
  transaction, the oldest owed first, waiting while that session is held (under review, a payment on its way). Its job runs every
  fifteen minutes and reaches a student the historical summary keeps (in study, on probation, graduated) whose summary says they owe
  or is being worked out again; a credit to the wallet marks the student to be worked out again, so the next run reads the debt. A
  deferred, suspended or departed student's credit is applied by the student's press or the Bursary's door. The student and the
  Bursary need not wait for it.
- **A payment still on this desk holds its session.** While an OUTSTANDING FEES payment of a session is WAITING, RETURNED or VERIFIED
  here, the wallet does not pay that session (the press, the Bursary's door and the automatic use read it as under review): crediting
  the payment may change what is owed. A REJECTED payment holds nothing. This is the review's default Q-D, which the University may
  change.
- **A swap of a credited payment holds its money.** While a swap of a credited payment to another student awaits the Bursar (or an
  archive of it is not settled), the money it put on the wallet pays nothing (`UNDER_CORRECTION`); the swap opens under the student's
  wallet lock, so the automatic use either sees it or has finished first. A swap opened after the money was spent completes with the
  wallet owing (V710's rule, `FROM_WALLET_OWES`).
- **Not under review.** A payment credited to the wallet no longer makes its period *Payment under review* on the historical desk
  (`finance.historical_review`); the historical desk still lists it among the payments outside school fees.
- **Refundable from any session's page.** Once the student's current session is paid and the historical account owes nothing for any
  session, the credit left on the wallet is refundable, whichever session's page asks and whichever session it sits on (the owner's
  Q7 as given). A debt on the account, or an unpaid current session, stops it from every page, at the request and again at the
  approval.
- **Never credited twice.** A wallet holding such a credit is not reset (`WALLET_RESET_LEGACY`): a reset would delete the credit, and
  the payment would read waiting and could be credited again.
- **This desk** says, on a credited payment's row and in its detail, what became of the student's credited money (applied to which
  sessions, with the receipts; what is still on the wallet; what is owed from earlier sessions), per student, and filters **Credited,
  still on the wallet while fees are owed** (students being worked out again included). *Owed from earlier sessions* reads "Nothing"
  only when the summary worked it out; otherwise "Being worked out again: look up the wallet" or "Not worked out for this student: look
  up the wallet". The report's three columns are filled once a student, on the student's first credited payment, with the headers
  "Credited outstanding fees money applied (per student)", "Credited outstanding fees money still on the wallet (per student)" and
  "Owed from earlier sessions (per student)", so a column's sum is a sum over students. The notice `LEGACY_OUTSTANDING_CREDITED`
  says the money pays fees owed from earlier sessions too, and that the portal applies it for the student while the automatic use is
  on and the student is studying, on probation or graduated (only where the University has not reworded the notice).
- **Tests.** `db/check.sql` V795 (1a–1d: this desk's screenshot case, before and after; 11: the credited payment neither reallocated
  nor credited again; 14: the desk's reading and filter; 18a: the filter and the reading for a student being worked out again; 20c: a
  payment on this desk holding its session; 21: a swap of a credited payment, before and after the automatic use);
  `WalletPastFeesIT`; `lib/legacy-reconciliation.test.ts` (the report's figures once a student).
