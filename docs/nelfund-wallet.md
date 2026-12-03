# The funding wallet by source: NELFUND, conditional top-up, refunds, old-portal payments (V327)

This is the final report the enhancement brief asked for. It is written against what the portal already had, which
it reuses; nothing here is a second wallet, a second ledger, a second school-fee engine or a second refund system.

## 1. What existed

| Concern | Where | Since |
|---|---|---|
| The wallet ledger | `finance.wallet_entry` — append-only; kinds CREDIT, TOPUP, APPLIED, REVERSED, REFUND; balance derived by `finance.wallet_balance` | V033 |
| Funding sources | `finance.funding_source` (NELFUND a LOAN, SCHOLARSHIP a GRANT, SELF the student's own money); every credit carries `source_code` | V079 |
| NELFUND remittances | `finance.nelfund_batch` / `finance.nelfund_row` — split against the register by matriculation number; suspense is owned; reversal to the Fund | V033 |
| The Fund's decisions | `finance.nelfund_status` (APPROVED, NOT_APPROVED, PENDING) | V033 |
| School-fee obligation | `finance.charges(student, session)` from the fee schedule; `finance.position(student, session)` = due, paid, balance, paid in full, arrears | V026/V027 |
| Applying the wallet | `finance.apply_wallet` → one school-fees reference, confirmed through `finance.confirm_payment` (channel "NELFUND wallet") | V033 |
| Top-up | `finance.wallet_topup_reference` → a purpose reference; the gateway's confirmation credits TOPUP (SELF) | V033 |
| Refund to the student | `finance.wallet_withdrawal`: requested by the student (the account checked against its bank, V534), approved by the Bursary, paid by a second officer with the bank transfer reference and the date the money left (V540); a REFUND entry | V079, V534, V540 |
| Bursary refunds against a transaction | `finance.refund` (maker–checker), `/finance/refunds` | V043/V067 |
| Gateways and webhooks | `finance.payment_reference`, `finance.gateway_event`, `PaymentsService` (an expired or already-confirmed reference is refused) | V026/V037 |
| Notifications, audit, numbers | `platform.queue_notice`, the audit spine (`audit.attach`), `platform.next_number` | — |
| Old-portal reconciliation pattern | V323: staged once, matched by identifiers, validated, applied on the Bursary's word, exceptions queued | V323 |

What it could not do: the balance was one pool. Applying it and refunding it took no notice of the source, so a
scholarship could have left the University as a "refund", a top-up could have been counted as the Fund's money, and a
student could top the wallet up for no reason at all. There was no door for the old portal's NELFUND payments.

## 2. What changed (V327)

### Balances by source
`finance.wallet_balances(student)` and `finance.wallet_balances_session(student, session)`: per source — credited,
applied, reversed, refunded, held for a pending refund, available. A credit written without a source (before V327)
reads as UNATTRIBUTED: it may be applied to fees, last; it is never refunded. The pooled `finance.wallet_balance`
remains as the sum. (From V795 unattributed money pays the current session only, never a past one; between sessions, while no
session is current, the session the University last ran; see the last section.)

### The funding waterfall
`finance.apply_wallet` settles the charge source by source in the order the policy states — loan, grant, own money
by default — writing one APPLIED entry per source consumed with its `source_code`, one payment reference, one
confirmation; the split is on the note. Every naira that paid a fee is traceable to where it came from. From V795 it spends
only what `finance.wallet_usable` allows (never money a pending refund holds; a loan or a grant only for the session it was
credited for), waits while a payment of the session is on its way (`WALLET_PAYMENT_IN_PROGRESS`), and retires the session's open
school-fee references before it draws its own; a past session is paid through `finance.apply_wallet_outstanding` instead (the last
section).

### The conditional top-up
`finance.topup_eligibility(student, session)` answers: due, paid, outstanding, wallet available (and by source), the
exact shortfall, the maximum top-up, the school-fees window, and one reason when a top-up is not allowed:

| reason | meaning |
|---|---|
| `NO_CHARGE_STATED` | no fee schedule for the session |
| `FEES_SETTLED` | nothing outstanding |
| `NO_SHORTFALL` | the wallet covers what is outstanding — apply it (from V795: what `finance.wallet_usable` lets the wallet pay of the session, not every source's balance, so another session's loan no longer hides a shortfall) |
| `WINDOW_CLOSED` | school-fees payment is not open (V288 window) |
| `STUDENT_INACTIVE` | not in study |
| `ALLOWED` | a top-up for exactly the shortfall |

`finance.wallet_topup_reference` is the only door: under a per-student advisory lock it recomputes the eligibility,
refuses `WALLET_TOPUP_NOT_REQUIRED` and `WALLET_TOPUP_ABOVE_SHORTFALL` (unless the policy allows more), expires any
earlier unpaid top-up reference for the session, and writes the calculation on the reference's note ("Shortfall
top-up: fees …, paid …, NELFUND available …, other …, own …, outstanding …, shortfall …, top-up …"). The gateway's
confirmation credits the wallet as SELF, never as NELFUND. The screen hides the button; the server enforces it.

### Refunds
`finance.withdrawal_eligibility(student, session)` is session-aware and by source: NELFUND refundable (the Fund's
money of that session left after the fees are settled), own money refundable, grant held (never refundable),
`nelfund_after_settlement` (the fees were settled by other means and nothing of the Fund's money was applied).
`finance.request_withdrawal(…, source)` requests a refund of ONE source up to its refundable amount
(`WALLET_REFUND_SOURCE`, `WALLET_REFUND_ABOVE_REFUNDABLE`); the requester cannot approve; the approver cannot pay;
approval re-checks the money and the clearance; payment debits that source. Statuses stay the portal's: REQUESTED,
APPROVED, REJECTED, PAID. The student is told at each step. The Bursary's own refunds against a transaction are
unchanged.

### Hand credits
`finance.credit_wallet` requires a source (`WALLET_SOURCE_REQUIRED`). A credit of unknown source is never written.

### The old portal's NELFUND payments
`finance.legacy_nelfund_import` / `legacy_nelfund_payment` (written once; unique on the old reference and transaction
id) / `legacy_nelfund_reconciliation`. `legacy_nelfund_stage` keeps every row as the file gives it (session from the
row, else the session its date falls in; never the current session by default); `legacy_nelfund_match` by the
current student id, matriculation number, JAMB number, application number, the crosswalk — never a name (a name is a
suggestion for an officer); `legacy_nelfund_validate` rejects anything but a successful payment of an amount for a
session and marks a payment already on a wallet DUPLICATE; `legacy_nelfund_apply` posts each MATCHED row as one
NELFUND credit for its session, dated when it was paid, with the old reference on it and `legacy_payment_id` set — a
unique index makes posting idempotent; `legacy_nelfund_resolve` lets an officer match on evidence (never past the
row's identifiers: `LEGACY_IDENTIFIER_CONFLICT`) or reject. Statuses: UNPROCESSED, MATCHED, POSTED, REQUIRES_REVIEW,
UNMATCHED, DUPLICATE, REJECTED.

### The Bursary's questions
`finance.nelfund_desk_figures(session)` and `finance.nelfund_student_rows(session, q, filter)` over the funded
population: received, students funded, applied, remaining, refundable, refunds by state, old-portal money posted or
waiting, students with a shortfall and the amount, who may top up, who paid before the Fund arrived. Filters: ALL,
SHORTFALL, TOPUP, REFUNDABLE, PAID_BEFORE_FUND, REFUND_PENDING, LEGACY, OUTSTANDING.

### Policy
`finance.wallet_setting` (one row): `apply_order` (LOAN, GRANT, SELF), `topup_over_shortfall` (false),
`refund_natures` (LOAN, SELF — never GRANT). Set by the Bursar on the desk's Overview tab.

## 3. API

| Endpoint | Who | What |
|---|---|---|
| `GET /api/v1/me/wallet` | the student | balance, statement (with origin and the old reference), position, status, eligibility (by source), `balances`, `sessionBalances`, `topup` |
| `POST /api/v1/me/wallet/topup-reference` | the student | a reference for the shortfall only; 422 otherwise |
| `POST /api/v1/me/wallet/apply` | the student | the wallet applied, source by source |
| `POST /api/v1/me/wallet/withdrawal` | the student | a refund request of one source (`source`), capped |
| `GET /api/v1/nelfund/figures?session=` | readers | the figures and the policy |
| `GET /api/v1/nelfund/students?session=&filter=&q=&page=&size=` | readers | the funded population, paged |
| `GET` / `PUT /api/v1/nelfund/policy` | readers / Bursar | the policy |
| `POST /api/v1/nelfund/legacy/imports` (`dryRun`) · `GET /imports` · `GET /imports/{id}` · `POST /imports/{id}/apply` | Bursary | the old-portal run |
| `GET /api/v1/nelfund/legacy/rows` · `GET /rows/{id}` · `POST /rows/{id}/{match\|reject}` · `GET /students?q=` | Bursary (readers for GET) | the queue and the officer's hand |

Unchanged: remittance batches, suspense match/reverse, the Fund's decisions, the Bursary's hand credit (now with a
required source), the withdrawal queue (approve/reject/pay), sources, the funding report.

## 4. Screens

- **Student → Wallet & Funding**: NELFUND available / used / reserved / refundable; each grant and the student's own
  money; school fees, paid, outstanding, NELFUND shortfall; "Additional payment required" with the calculation and
  TOP UP ₦X only when allowed, otherwise the reason; "NELFUND funds received after your school fees were already
  paid" and APPLY FOR REFUND capped at the refundable amount of the chosen source; where the funding stands by
  source; the statement with the origin of each credit (the Fund's remittance, the old portal with its reference and
  date, the Bursary, the gateway); a branded printable funding statement.
- **Finance → Sources & Wallets**: new tabs Overview (figures, the questions answered, the policy), Students (the
  funded population with filters, search, paging and Excel), Old portal (upload, mapping, dry run, stage, post, the
  exception queue, search, imports). The menu entry "Old NELFUND Payments" opens the last. Withdrawals are labelled
  Refunds and show their source.

## 5. Security and audit
Students reach only `/api/v1/me/...`, which reads the token's subject; the Bursary's desk and the import are
`OFFICE_bursar` (readers for the figures). All five new tables are on the audit spine; the staged payment is written
once (`LEGACY_PAYMENT_WRITTEN_ONCE`); every refusal names its code; concurrent requests are serialised per student by
an advisory lock inside the transaction. Bank details are snapshotted on the request as before; the student sees only
their own.

## 6. Tests
- `db/check.sql` properties 174 (the wallet by source, the top-up refused above the shortfall and when nothing is
  short, the earlier reference retired, the charge settled loan-then-own on separate entries, a credit of no source
  refused, a refund of the Fund's money that arrived after the fees were paid and never of the scholarship) and 175
  (old-portal payments staged once, matched by identifiers never by name, a failed payment never credited, the session
  read from the row or its date and kept, posting once, the officer's hand bounded by the identifiers).
- `NelfundWalletIT`: the same over the API, plus a student refused a wallet credit and the desk, a dry run that
  writes nothing, and a second upload that stages nothing.

The brief's twenty cases map onto these: 1–4 and 13–14 (property 174, IT 1), 5–7 and 15–16 (property 174, IT 2),
8–12 and 19 (property 175, IT 3), 17–18 (IT 1 and 3), 20 (the gateway's own idempotency, unchanged: a reference
already confirmed is answered "already confirmed").

## 7. Assumptions the University should confirm
- The default waterfall is loan first, then grants, then the student's own money. The Bursar can reorder it.
- A top-up may not exceed the shortfall unless the Bursar switches the policy.
- A refund is of NELFUND money and the student's own leftover; a scholarship or sponsor's grant is never refunded to
  the student through the wallet.
- A payment with no session and no date that falls in a session is rejected until an officer resolves it.
- Credits written before V327 without a source remain unattributed: applied last, never refunded, until the Bursary
  re-states them (reset the wallet and credit it again with its source). From V795 a wallet whose money paid fees that stand, or
  that holds the old portal's money, is not reset (`WALLET_RESET_APPLIED`, `WALLET_RESET_LEGACY`).

## The wallet on the general ledger (V545)

From V545 (the Bursary's choice, 18 Oct 2026) money in the wallet is held for students in **2100 Student deposits & wallet**;
journals posted before stay as they are. `finance.gl_sync` posts:

| Event | Debit | Credit |
|---|---|---|
| A credit: a loan (NELFUND) or own money | 1010 Bank — Fees collection | 2100 |
| A credit: a grant (a scholarship) | 5240 Grants, research & scholarships | 2100 |
| A credit brought from the old portal | 3900 Opening balance / suspense | 2100 |
| A top-up paid | 1010 Bank — Fees collection | 2100 (no longer Other income) |
| The wallet applied to fees | 2100 (no longer the bank again) | the income account |
| Reversed to the Fund; a withdrawal paid (on the day the money left) | 2100 | 1020 Bank — Disbursements |

What students held when the wallet came onto the ledger is opened once against 3900 Opening balance / suspense (`WALLET-OPENING`),
for the Bursary to settle. A wallet entry recorded after V545 carries `recorded_at`; one recorded before is in the opening balance.
The accounting overview counts wallet entries waiting to be posted with the rest.

## The opening balance settled (V552)

Accounting → Overview → **Wallet opening balance** shows what was opened against 3900 Opening balance / suspense. It shows how
much has been reclassified since and what remains (`finance.wallet_opening_state`). The opening is broken down by source and
session (`finance.wallet_opening_breakdown`, the entries recorded before the wallet came onto the ledger), each part with the
account it belongs in:

| Source | Account suggested | Why |
|---|---|---|
| A loan (NELFUND) | 1010 Bank — Fees collection | The Fund's money reached the bank and was never booked |
| A grant (a scholarship) | 5240 Grants, research & scholarships | A cost of the grant, as a grant credit is posted from V545 |
| Own money (a top-up) | 4090 Other income | Before V545 a top-up was booked as other income; the wallet now holds it |
| A credit with no source | none | The Bursary names the account |

The Bursary (the Bursar, or the administrator acting as super) ticks the parts and the accounts, and posts one journal
(`finance.reclassify_wallet_opening`, `WALLET-OPENING-RECLASS-n`). Each account is debited and 3900 credited, never more than
remains. The opening must be on the ledger first (Sync posts it once), and neither 2100 nor 3900 is an account it may go to. A
reclassification is reversed like any journal; a reversed one no longer counts. A part held negative is put right with a manual
journal.

## Overpaid school fees on the wallet (V781)

*22 November 2026.* The credit of overpaid school fees (source `OVERPAID`, V625) is the student's own money, written only by an
approved request (`docs/overpaid-school-fees.md`). What the wallet now does for it:

- **No hand credit, no reset over it.** `finance.credit_wallet` refuses source `OVERPAID` (`WALLET_OVERPAID_ROUTE`; `/nelfund/credit`
  surfaces it), `finance.reset_wallet` refuses a wallet that holds one (`WALLET_RESET_OVERPAID_CREDIT`), and a constraint checked at
  commit refuses an `OVERPAID` credit that has no approved request behind it.
- **A refund names the source that holds the money.** `finance.request_withdrawal` used to record an "own money" refund under source
  `SELF` and `pay_withdrawal` then looked for the money there, where an overpaid credit never was. `finance.withdrawal_sources(student,
  session)` now gives what each source may be refunded now: the loan sources up to `nelfund_refundable`, the own-money sources up to
  `self_refundable` (a top-up first), each `available − held`, overpaid school fees **over every session** (the credit sits on the
  session it was overpaid in, and the page reads the student's current one). The request takes the source that covers the amount
  (`WALLET_REFUND_ONE_SOURCE` when none does, with what each may give), is capped at that source's figure, and the approval counts
  its own hold back. Payment (`pay_withdrawal`) is unchanged and debits the source asked of; its journal is Dr 2100 / Cr 1020 on the day
  paid. The migration moved refunds waiting under the wrong source to the one source that holds the money, and counted the rest.
- **Refundable once the session asked is paid in full** with no arrears (from V795 the arrears are every session the historical account says is owed, whatever page asks, not
  `position.has_arrears`; the last section): before the next session's fees are stated its charge is
  nothing, so the money is refundable; once they are stated the student applies it (Apply) or asks for the refund when they are
  paid.
- **Kept back from refunds.** If the current session's charge rose after a decision, what the decisions are above the excess is not
  refundable from the wallet (`finance.overpaid_refundable`; `WALLET_REFUND_KEPT_BACK` at approval; `overpaidKeptBack` on the
  page).
- **The API.** `GET /api/v1/me/wallet` adds `overpaid`, `overpaidKeptBack` and `eligibility.sources[{code, name, nature,
  refundable}]`; `POST /api/v1/me/wallet/withdrawal` takes the `source` the form names. The Wallet page offers one choice a source
  ("₦X of Overpaid school fees"), caps the amount at the chosen source's figure, never at the sum, and names a refund by the
  source's name.
- **Tests.** `NelfundWalletIT` (`eligibility.sources`, a SELF refund's source, the hand credit refused), `OverpaidReconciliationIT`
  (a refund of source OVERPAID requested, approved by another officer and paid), `db/check.sql` V781.

## Fees owed from earlier sessions (V795)

*1 December 2026.* The wallet pays the school fees a student owes for past sessions, not only the current session's. Full account:
`docs/wallet-pays-outstanding-fees.md`. What changes here:

- **Which money may pay a session** (`finance.wallet_usable(student, session)`, read by every door and page): the student's own money
  (`LEGACY_OUTSTANDING`, `OVERPAID` less what a decision above the excess keeps back for the current session, `LEGACY_WALLET`, a top-up)
  pays any session; a loan or a grant only what was credited for that session; money of unknown origin the current session only
  (between sessions, the one the University last ran); never what a refund awaiting the Bursary holds; never old-portal money whose
  credited payment has a swap or an archive open (`UNDER_CORRECTION`); never more in all than the wallet holds, and, for any session
  but the current one, never the overpaid money kept back for the current session, whichever source would take it.
- **A past session** is paid through `finance.apply_wallet_outstanding(student, session, amount, how, reason)`, never `apply_wallet`:
  the amount the historical account owes for it, a payment `School fees <S> (historical)` on the channel `NELFUND wallet`, one APPLIED
  entry per source. `apply_wallet` refuses a session on the historical account (`WALLET_PAST_USE_OUTSTANDING`). The student presses
  Apply on the wallet page or *Use my wallet* on the outstanding fees card; the Students Account Officer or the Bursar applies it for the
  student from *Look up a student's wallet*, with a reason; and the portal applies old-portal outstanding fees payments and overpaid
  school fees on its own, oldest session first, while the Bursar's switch is on.
- **The policy** gains `apply_past_auto` (true) and `apply_past_sources` (`{LEGACY_OUTSTANDING,OVERPAID}`), set by the Bursar on the
  Overview tab (`finance.set_wallet_past_policy`).
- **Refunds.** The arrears test is the whole historical account, whichever session's page asks (`finance.withdrawal_eligibility`),
  and the student's own money is refunded from another session's page only while the current session is paid in full. The reason
  names the session and the amount owed: "NGN x is owed for S; nothing is refunded until it is paid (by the wallet where your own money
  may pay it, otherwise on your Fees page)."; the Wallet page adds what the student can do. The old portal's money
  (`LEGACY_OUTSTANDING`, `LEGACY_WALLET`) is refundable over every session, as overpaid school fees are; a top-up never above what it
  still holds over every session; never the overpaid money kept back for the current session. `finance.request_withdrawal` refuses a
  session not on the calendar (`WALLET_REFUND_SESSION`), and `finance.approve_withdrawal` checks the current session again.
  `finance.nelfund_student_rows` reads the historical summary, never an account a row, and refunds nothing for a student whose summary
  is being worked out again ("What is owed for earlier sessions is being worked out again; nothing is refunded until it is known.").
- **Never twice.** `finance.reset_wallet` takes the wallet lock and refuses a wallet with an APPLIED payment standing
  (`WALLET_RESET_APPLIED`) or an old-portal credit (`WALLET_RESET_LEGACY`); `finance.propose_refund` refuses a cash refund of a
  wallet-paid reference (`REFUND_WALLET_PAID`). An overpayment the wallet paid is refunded in cash by `finance.decide_overpayments`
  only when every naira the wallet paid the session is of a nature the refund policy allows (`refund_natures`: LOAN, SELF), the reason
  naming the wallet's payment; one a grant's money paid is held, so a grant never leaves as cash (the review's default Q-A).
- **The API.** `GET /api/v1/me/wallet` gains `pastFees` (with `notForPast`, `autoSources`, `onlinePayment`, `autoReach`),
  `sessionOnHistoricalAccount`, `currentUsable`, `currentWhyNot` and `currentBlock`, and opens on the student's own calendar;
  `POST /api/v1/me/wallet/apply` answers `applied` and `split`; `GET /api/v1/nelfund/student/statement` gains `pastFees` (each row with
  `studentBlock` and `bursaryPayable`), `balances`, `canApplyPast`; new `POST /api/v1/nelfund/student/apply-past`,
  `GET /api/v1/nelfund/wallet-past/figures`, `GET /api/v1/nelfund/wallet-past/late-payments` and `POST …/late-payments/{id}/settle`;
  `GET`/`PUT /api/v1/nelfund/policy` gain the switch (and, read only, `online_payment`).
- **Tests.** `db/check.sql` V795 (43 properties), `WalletPastFeesIT` (14 tests); `NelfundWalletIT` green unchanged.
