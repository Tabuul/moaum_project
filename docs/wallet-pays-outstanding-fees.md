# Wallet money settles the outstanding school fees of past sessions (V795)

*1 December 2026.* The owner's request, with a screenshot of a student's wallet page: "enable the wallet to see that money and apply
to outstanding fee not just current fee". The student's old-portal OUTSTANDING FEES payments of 2024/2025 (₦131,460 and ₦56,460,
₦187,920 in all) had been credited to her wallet as her own money (`LEGACY_OUTSTANDING`, V631). Her 2025/2026 fees were settled, so
the wallet showed **Available ₦187,920, Used ₦0**, offered no Apply, and the refund card said "There are fees owed from a previous
session". The money paid to settle a 2024/2025 debt could neither pay that debt nor be refunded from the page she saw.

From V795 the wallet pays the school fees a student owes for **past sessions** as well as the current one: the student presses Apply,
the Students Account Officer or the Bursar applies it for the student, or the portal applies the student's own money on its own,
oldest session first. What is owed for a past session is what the historical account says (V720), never a figure priced at today's
level; the payment is recorded exactly as every wallet payment of fees is, so the ledger, the statement, the receipt and the
corrections already read it; and the refund's arrears test reads the same account whichever session's page asks, so a refund opens
once the sessions owed are paid in full, by the wallet or on the Fees page.

The review of 1 December 2026 (findings W1 to W31) was fixed in V795 itself before it was pushed. The sections below give each rule
as it now stands; §18 lists the defaults the review took (Q-A to Q-G) for the University to keep or change.

Where it shows:

| Who | Where |
|---|---|
| The student | **Wallet & Funding** (`/student/wallet`): *Fees owed from earlier sessions*, an Apply a session and *Apply to all, oldest first*. The **outstanding fees card** (the Fees page, the undergraduate and postgraduate dashboards): *Use my wallet · ₦X* beside Pay now. The **Fees page**: "₦X of your own money is on your wallet". |
| The Students Account Officer, the Bursar | **Sources & Wallets** (`/finance/nelfund`; *NELFUND Reports & Wallets* on the Students Account Officer's menu) → *Look up a student's wallet*: the past sessions owed and **Apply** with a reason. The dashboards' panel *Wallets and fees owed from earlier sessions*, with *Payments that arrived after the wallet paid their session* when one is open. |
| The Bursar | **Sources & Wallets → Overview** → the wallet policy: *Students' own money on fees owed from earlier sessions* (the automatic use, on by the owner's decision). **Old Fees History** (`/finance/legacy-fees`) → *Start over* → *Sessions being loaded again*: **Reload complete**. |
| The Bursary's desks | **Historical Fees & Clearance** → a student's account: "₦X on the wallet, usable for these sessions". **Legacy Financial Reconciliation → Outstanding fees payments**: what became of each student's credited money, and the filter *Credited, still on the wallet while fees are owed*. |

Related documents: [nelfund-wallet.md](nelfund-wallet.md) (the wallet by source, V327),
[legacy-outstanding-fees-payments.md](legacy-outstanding-fees-payments.md) (V631), [legacy-wallet.md](legacy-wallet.md) (the old
e-wallet, V583), [overpaid-school-fees.md](overpaid-school-fees.md) (V781), [outstanding-school-fees.md](outstanding-school-fees.md)
(V720, V723) and [historical-school-fees.md](historical-school-fees.md) (the historical account, V654).

## 1. Why the money was stranded

Three readings of what a student owes did not meet.

1. **The wallet paid only the session the page asked for.** `finance.apply_wallet(student, session, amount)` (V033, V327) prices the
   session with `finance.position`, the current-session engine, at the student's level today, behind that session's payment window.
   The page sent one session, the University's current one. With 2025/2026 settled it refused (`WALLET_NOTHING_TO_APPLY`), and the
   page said "Nothing outstanding".
2. **The past debt lives on the historical account,** which the wallet never read. `finance.historical_account` prices each past
   session at the level the student had then, with approved assessments and waivers, and allocates a session's payments first
   semester first (V654, V720). Pointed at a past session, `apply_wallet` priced it wrongly: on a made-up student it paid ₦161,050 at
   200 Level where the account owed ₦197,090 at 100 Level, and it refused outright when the past lines were for a level the student no
   longer has. The historical pay door, `finance.historical_reference`, could not be reused either: it hands back an open reference of
   the same amount, which the wallet would then confirm while the student might be paying it at the bank.
3. **The refund read a third figure.** `finance.withdrawal_eligibility` refused with "There are fees owed from a previous session"
   when `position.has_arrears` was true: every earlier session with fee lines, priced at today's level, with no entry session,
   assessment or waiver. It disagreed with the historical account both ways (a student owing ₦50,000 on the account with no arrears,
   and a cleared student with arrears).

The credited money was also stranded for refunds: a `LEGACY_OUTSTANDING` credit sits on the payment's own session (here 2024/2025),
while the refund read own money of the page's session only. And the historical desk read the same old payment twice: an OUTSTANDING
FEES payment already credited to the wallet still made its period *Payment under review*.

On the live-shaped copy of 22 October 2026 (aggregates only), 410 students hold old-portal OUTSTANDING FEES payments of a session
before 2025/2026, 20 of them in the screenshot's exact shape; 463 students hold an old e-wallet balance (₦14.1m) and 1,312 overpaid
school fees of 2025/2026 (₦27.5m). That copy has fee lines only for 2025/2026 and 2026/2027 and no assessment start, so its historical
accounts owe nothing; production must have gained one or the other since, and how much each student owes there was not established.

## 2. The rule

- **What is owed for a past session is the historical account's figure:** the sum of `outstanding` over the session's periods on
  `finance.historical_account(student)`, read under the student's locks at the moment of payment (`finance.historical_session_owed`).
  Never `finance.position`, never more than that sum. A session the account does not list (before the Bursar's assessment start, or the
  current session) is not paid through this door (`WALLET_PAST_NOT_ON_ACCOUNT`).
- **The current session keeps its own door**, `finance.apply_wallet`, with its position and its payment window. That door now refuses a
  session that is on the student's historical account (`WALLET_PAST_USE_OUTSTANDING`): a past session is never priced at today's level.
- **The payment is recorded as every wallet payment of fees is:** one `finance.payment_reference` of the session, purpose
  `School fees <S> (historical)` (the historical door's own purpose), confirmed by `finance.confirm_payment` on the channel
  `NELFUND wallet`, and one APPLIED `finance.wallet_entry` per source with that reference and session. Every reader that counts a
  wallet payment counts this one: the account, the general ledger, the statement, the receipt, the corrections' refusals.
- **Within a session**, the historical engine's own allocation places the money first semester first. There is no per-semester choice,
  as with the gateway door.
- **The wallet waits** while a payment of the session is on its way, or while anything open on the session would change what it owes
  (§6). The past door and the current session's Apply both wait.
- **A second press, run or officer applies only what the first left.** Everything is read afresh under the locks.

## 3. Which money may pay what

The one source rule is `finance.wallet_usable(student, session)`: for each source the wallet has held, what it may pay of that
session's school fees now, and why it gives less than it holds. The doors, the pages and the job all read it.

| Source (nature) | A past session | The current session | Why |
|---|---|---|---|
| Old-portal outstanding fees payments, `LEGACY_OUTSTANDING` (own) | yes, any, unless a two-officer swap or an archive of its credited payment is open (`UNDER_CORRECTION`) | yes, with the same exception | paid on the old portal as outstanding fees: this is what it was for |
| Overpaid school fees, `OVERPAID` (own) | yes, less what a decision above the excess keeps back for the current session (`finance.overpaid_refundable`); no other source spends that kept-back money on a past session either | yes, the kept-back part included: it is kept for this session's fees, and pays them while the charge stands above what was paid | own money; V781's kept-back money stays for the current session's fees |
| The old e-wallet, `LEGACY_WALLET` (own) | yes, any | yes | own money; the old e-wallet paid fees |
| A top-up, `SELF` (own) | yes, any | yes | own money |
| NELFUND (loan) | only what was credited for that session | only what was credited for it | the Fund's money belongs to its session (V327) |
| A scholarship or sponsor's grant (grant) | only what was credited for that session | only what was credited for it | a sponsor's award is for its session |
| Money of unknown origin, `UNATTRIBUTED` | never | yes, last (as before); between sessions, while no session is current, the session the University last ran | its origin is not known |

And for every source:

- money a refund awaiting the Bursary holds (REQUESTED or APPROVED) is never usable;
- the total is never more than the wallet holds less those holds; a wallet that owes money (V710, V714) gives nothing;
- for any session but the current one, the total also leaves out the overpaid money kept back for the current session, whichever
  source would otherwise take it (the default Q-F, §18): a wallet that owes on one source cannot spend the kept-back money through
  another.

`why_not` says why a source gives less than it holds: `ANOTHER_SESSION` (a loan or a grant of another session), `KEPT_FOR_CURRENT_SESSION`,
`UNDER_CORRECTION` (a swap or an archive of the credited old-portal payment is open), `REFUND_PENDING`, `UNKNOWN_ORIGIN`, `WALLET_OWES`,
and `NOT_AUTOMATIC` for the sources the automatic use does not take. The door's refusal `WALLET_NOTHING_TO_APPLY` names each source and
its reason in words ("it is for another session", "kept for the current session's fees", "a correction of its payment is open", "held
for a refund awaiting the Bursary", …).

**A change for the current session too.** `finance.apply_wallet` now spends only what `wallet_usable` allows: before V795 it could
spend money a pending refund held (the refund was then refused at approval), and NELFUND or grant money credited for one session paid
another's fees. Both stop. The wallet page offers and reports exactly that: its Apply reads what the wallet may pay the session
(`currentUsable`) and its answer what was applied (`applied`), never the whole balance. `finance.topup_eligibility` measures the
shortfall a top-up may fill against the same figure, so a wallet holding only another session's loan still offers a top-up. The
current session's Apply also waits for a payment of the session on its way (`WALLET_PAYMENT_IN_PROGRESS`, §6) and retires the
session's open school-fee references before it draws its own, as the past door does.

## 4. The order

- **Across sessions: oldest first.** *Apply to all* pays the past sessions oldest first, then the current session last through
  `finance.apply_wallet`; a session it cannot pay now is passed over. The automatic use pays past sessions only, **strictly** oldest
  first: while the oldest session owed is held (under review, a payment on its way) it waits and pays no newer one (the default Q-E,
  §18). A single press pays the session the student chose.
- **Within a session:** first semester before second (the historical engine's allocation).
- **Within one payment, source by source** (`ord` of `wallet_usable`): the policy's natures in the Bursar's order (loan, grant, own
  money by default), NELFUND first among loans; among own money the old portal's outstanding fees payments first, then overpaid school
  fees, then the old e-wallet, then a top-up; then any other source by code. A loan or a grant can be in the payment of a past session
  only when it was credited for that session.
- **Past against current:** money kept back for the current session is never spent on a past one, by any source (§3).

## 5. Who applies it

### 5.1 The student's press

On the wallet page or the outstanding fees card the student presses **Apply ₦X to {session}** or **Use my wallet · ₦X** for one
session, or **Apply ₦X to all, oldest first** (when it would pay more than one session). A confirmation names the amount and the
session and says it is recorded as a payment of that session's fees, with a receipt, and is not undone from here.

`POST /api/v1/me/outstanding-fees/wallet {session, amount?}` routes the session as V723's reference door does
(`finance.historical_session_owed(...).periods > 0`): a session on the historical account (every past session, and the current one for
a graduate whose award is of it) through `finance.apply_wallet_outstanding(..., 'STUDENT')`, the student's current session otherwise
through `finance.apply_wallet`. The amount is optional (as much as the session owes and the wallet may pay); one above what is owed is
refused (`HFA_PAY_AMOUNT`, with the balance). `POST /api/v1/me/outstanding-fees/wallet-all` runs the sessions the card shows owed,
oldest first, then the current one, **each in a transaction of its own** (§14). A session refused for a block or for nothing usable is
passed over and the next tried; it stops when the wallet is empty or on any other refusal. Both doors are open while the biodata gate
holds the student, as the reference doors are, so the card's *Use my wallet* works for a gated student; the wallet page itself stays
behind the gate.

After the press:

- **The payment commits first**, in a transaction of its own (run again whole on a deadlock). The card is then read in a second
  transaction, so the session's receipt counter is never held while a page is read. The student's historical summary is then worked
  out again (`finance.wallet_past_refresh`, §5.5). If the read fails after the payment has committed, the answer is still 200, with
  `applied` and `reread: true`, and the screen reads itself again.
- ***Apply to all* never answers an error once a session is paid.** A later refusal goes into `skipped`: the database's code, or
  `DATABASE_REFUSED` for a refusal with no code, or `WALLET_BUSY` for a deadlock that outlived its retries. The loop then stops, and
  `applied` keeps what committed.
- **A refusal that means the figures moved** since the page was drawn reads the page again, so the next press offers what is true now.
  The automatic use may have run, or another tab may have paid. The codes are `HFA_PAY_AMOUNT`, `WALLET_PAST_NOTHING_OWED`,
  `WALLET_NOTHING_TO_APPLY`, `WALLET_PAST_UNDER_REVIEW`, `WALLET_PAYMENT_IN_PROGRESS` and the like.

### 5.2 The Bursary's door

**Sources & Wallets** (`/finance/nelfund`, the default tab *NELFUND remittances*; *NELFUND Reports & Wallets* on the Students
Account Officer's menu) → **Look up a student's wallet** → *Fees owed from earlier sessions*: each past session the account owes,
oldest first, with *Owed*, *Wallet may pay*, *Stops it* and, for the Students Account Officer, the Bursar and the Super Administrator
(`finance.wallet_past_office_applies`), the column *Apply the wallet to fees owed*: an amount (blank: what the wallet may pay), a
**reason of ten characters or more** and **Apply** (named for its session, "Apply the wallet to 2024/2025", for a screen reader). The
confirmation names the student, the session, the amount and the money it is taken from (own money first; NELFUND or a grant only as far
as it was paid for that session), and says it is recorded under the officer's name with the reason, the student is told, and it is not
undone from here. The answer says what was applied, the receipt, what the session still owes and the split by source.

*Stops it* speaks for the office, from the office's block (`block`) and the student's (`studentBlock`):

| The office reads | When |
|---|---|
| Record closed (deceased or merged): the Bursary settles its wallet by hand | `CLOSED` |
| Under review: payment evidence, an archived payment, an assessment or a waiver not yet decided, a payment correction, old-portal records being reloaded, an old-portal outstanding fees payment awaiting the Bursary, or a payment received twice | `UNDER_REVIEW` |
| A payment for this session is on its way | `PAYMENT_IN_PROGRESS` |
| Nothing on this wallet may pay this session | `NOTHING_USABLE` (money is held, none of it may pay the session) |
| Nothing on this wallet | the wallet is empty |
| Students may not apply it themselves now; the Bursary may | the Bursar's switch stops the student (`studentBlock` `ONLINE_OFF`) and the Bursary's door may apply it (`bursaryPayable`) |

The Apply shows while `bursaryPayable` and something may pay the session. A refused Apply looks the student up again, since the figures
may have moved.

One officer is enough: no money leaves the University, and the student's own press needs none. The office is checked again in the
database (`WALLET_PAST_OFFICE`, 403) and the reason too (`WALLET_PAST_REASON`). The reason goes on the payment's note
("applied by the Bursary (studentaccounts) for the student: <reason> …"), on the APPLIED entries' notes and on the audit trail.
`POST /api/v1/nelfund/student/apply-past {number, session, amount?, reason}`: the payment commits first; the lookup (`ledger`) is read
in a transaction of its own after it, and the summary is worked out again; a read that fails after the commit answers 200 with
`applied` and `reread: true`. The historical fees desk's student account links here: "Look up the wallet" opens
`/finance/nelfund?number=…` on that student, for an office the lookup admits.

### 5.3 The automatic use, and the Bursar's switch

By the owner's decision the portal applies a student's **old-portal outstanding fees payments and overpaid school fees** to the fees
they owe for past sessions on its own, oldest session first. It ships **on**.

- **The switch.** `finance.wallet_setting.apply_past_auto` (default true) and `apply_past_sources` (default
  `{LEGACY_OUTSTANDING,OVERPAID}`, never anything else: `ck_ws_apply_past_sources`), set by the Bursar or the Super Administrator on
  **Sources & Wallets → Overview** (*Students' own money on fees owed from earlier sessions*: "Applied automatically, oldest session
  first" with a tick for each of the two sources, or "Applied only when the student or the Bursary presses Apply"), through
  `finance.set_wallet_past_policy(auto, sources)` (`WALLET_PAST_POLICY_OFFICE`, 403, for another office; `WALLET_PAST_POLICY_SOURCES`
  for a source outside the two). Turning it off stops the automatic use only; the student's press and the Bursary's door are unchanged.
- **Never automatic:** the old e-wallet balance, a top-up, NELFUND money and a grant. The student or the Bursary applies those.
- **Whom it reaches** (the default Q-C, §18): a record the historical summary keeps (studying, on probation, graduated or an approved
  graduand), not merged and not deceased (`finance.wallet_past_auto_reach`). A deferred, suspended, withdrawn or transferred-out
  student's money is applied by the student's own press or the Bursary's door. The automatic call answers `OUT_OF_REACH` for such a
  student; the door itself refuses an `AUTOMATIC` call with `WALLET_PAST_OUT_OF_REACH`. The student's page, the Bursary's lookup and
  the credit notice say so (§8, §9).
- **The job.** `WalletPastWatch` (API) every `moaum.wallet-past-apply-seconds` seconds (environment `MOAUM_WALLET_PAST_APPLY_SECONDS`,
  900 = fifteen minutes by default; the first tick after `moaum.wallet-past-apply-initial-ms`, 120,000 ms; 0 turns it off, as the
  integration tests do). One instance at a time (`JobLock` `wallet-past-apply`), as the system acting for the Bursar's office. It pages
  through `finance.wallet_past_holders(after, 200)`. The list holds students with money of the automatic sources on the wallet (not
  held for a refund), neither deceased nor merged, whose historical summary says they owe (`finance.historical_summary.outstanding > 0`)
  or who are marked to be worked out again (`finance.historical_stale`, §5.5). It is empty while the switch is off or historical fees
  are settled with the Bursary.
- **One session a transaction.** For each student the job calls `finance.apply_wallet_outstanding_auto(student)` in a transaction of
  its own. The call pays the oldest past session owed and answers one row with `go_on`. `go_on` is true when it applied, another past
  session is owed and money of the automatic sources is left; the job then calls it again in a new transaction, at most 12 times a
  student a pass. After that, in a short transaction of its own, `finance.wallet_past_refresh(student)` works the student's summary out
  again. Each transaction is run again on a deadlock (`DeadlockRetry`). A student who fails for another reason is logged and passed
  over. A tick stops after 60 seconds of work, and the next one carries on after the last student reached.
- **One call** reads, in turn:
  1. the switch (`OFF`);
  2. the record (`CLOSED`);
  3. the reach (`OUT_OF_REACH`);
  4. the Bursar's online switch (`ONLINE_OFF`);
  5. what the automatic sources may pay of a past session (`NOTHING_HELD`, or `UNDER_REVIEW` when that money is under a two-officer
     correction);
  6. the sessions the account owes (`NOTHING_OWED`).

  It then pays the **oldest only**, through the same door the student and the Bursary use (`AUTOMATIC`): `APPLIED`, or the door's
  refusal as an outcome (`UNDER_REVIEW`, `PAYMENT_IN_PROGRESS`, `NOTHING_HELD`, …). It never raises for a reason of the student's. A
  held oldest session stops the student until a later tick finds it free (Q-E).
- **When it runs for a student.** Only for a student the holders' list names: the summary says they owe, or they are marked stale.
  "At its next run" holds for such a student; §5.5 says what marks a student.
- **What the student is told.** Each payment sends `WALLET_PAST_FEES_APPLIED` ("… was applied automatically by the portal …"). The
  notice that an old-portal outstanding fees payment is credited says, where the University has not reworded it, that the money pays
  fees owed from earlier sessions and that "While the Bursary's automatic use is on, the portal applies it to fees owed from earlier
  sessions for you while you are studying, on probation or graduated."

### 5.4 Historical fees settled with the Bursary

The Bursar's existing switch on the historical desk (`finance.historical_setting.online_payment` off: "historical school fees are
settled with the Bursary") stops the student's press (`HFA_ONLINE_OFF`) and the automatic use (`ONLINE_OFF`; the holders' list is
empty), as it stops the gateway door. It does **not** stop the Bursary's door: the Bursary settling is what the switch means. The
student's row then reads "Settled with the Bursary" and the panel says to ask the Bursary; the Bursary's lookup reads "Students may not
apply it themselves now; the Bursary may"; the dashboards' tile and the policy say the automatic use is stopped.

### 5.5 The summary the automatic use and the Bursary's figures read

The holders' list, the dashboards' tile, the outstanding fees payments desk's filter and the NELFUND desk's student list read the kept
historical summary (`finance.historical_summary`), never an account a row. A summary worked out before a past session's fee lines were
stated reads nothing owed, and nothing used to mark it again (V723 documents the gap: `docs/historical-school-fees.md`). The first
build therefore missed students: on a live-shaped copy with made-up 2024/2025 lines, 312 of 807 old-portal payers owed 2024/2025 and
the job listed 201. V795 keeps the summary fresh for the students who hold own money:

- **once, as V795 is applied:** every student of the summary's population holding own money on the wallet is marked to be worked out
  again, whatever the summaries say at deploy;
- **a credit of own money** to the wallet (an old-portal outstanding fees payment or e-wallet balance, overpaid school fees, a top-up)
  marks the student (`trg_wallet_past_stale`);
- **a school-fee line** of a session up to the University's current one, stated, changed or ended, marks the population students
  holding own money: one grouped pass a statement (`trg_wallet_past_fee_lines_ins`, `_upd`, `_del`). Everyone else's summary stays the
  historical desk's, as V723 left it;
- **a confirmed school-fee record deleted** (the old fees reset) marks its student (`trg_historical_stale_payment_del`);
- **after a wallet payment commits**, by the student's press, the Bursary's door or the job, the API works the student's summary out
  again (`finance.wallet_past_refresh`: the stale row's lock first, then `finance.historical_refresh`). A student the wallet has paid
  drops off the list, the tile and the desks, and the job no longer reads them every tick.

A student marked stale is listed for the job and read as **not known**:

- the tile counts them apart ("N more being worked out again", `stale_holders`);
- the desk's filter lists them, with *Owed from earlier sessions: being worked out again* (`past_status` `BEING_WORKED_OUT`);
- the NELFUND desk's list refunds nothing for them ("What is owed for earlier sessions is being worked out again; nothing is refunded
  until it is known.").

Every money door reads the account live, whatever the summary says.

## 6. What stops a session

`finance.wallet_past_payable(student, session?)` lists the past sessions the account owes, oldest first, each with `owed`, `usable`
(never above `owed`), whether the student may press now (`payable`), whether the Bursary's door may (`bursary_payable`), the session's
periods on the account (`periods`) and the first block that applies. Given the page's session, it also returns that session's row
whenever the session is on the account, owed or not (§10).

| Block | When | The student reads |
|---|---|---|
| `CLOSED` | a deceased or merged record (`WALLET_PAST_CLOSED`; the Bursary settles such a wallet by hand) | Settled with the Bursary |
| `UNDER_REVIEW` | anything open on the session that would change what it owes (`WALLET_PAST_UNDER_REVIEW`; the list follows the table) | Payment under review |
| `PAYMENT_IN_PROGRESS` | a payment of the session on its way, by `finance.wallet_payment_on_its_way` (`WALLET_PAYMENT_IN_PROGRESS`; below) | A payment is already on its way |
| `ONLINE_OFF` | the Bursar's switch of §5.4 (the student and the automatic use only) | Settled with the Bursary |

**`UNDER_REVIEW`** covers:

- the account itself: a period of the session requiring review, or an assessment pending;
- payment evidence SUBMITTED or MORE_INFORMATION_REQUIRED;
- a school-fees payment of the session archived and not settled;
- a historical assessment in DRAFT, PENDING_BURSAR_APPROVAL or RETURNED_FOR_CORRECTION;
- a waiver PENDING_BURSAR_APPROVAL;
- **a payment correction open:** a reallocation of the student from or to the session, PENDING_APPROVAL or RETURNED; or a swap of a
  school-fees payment of the session, from or to the student, PENDING_APPROVAL;
- **evidence VERIFIED against a payment that does not yet count** for the session: not school fees, another student's, another
  session's, not confirmed, or archived with the archive unsettled. The correction V683 calls for is still to come;
- **the old portal's records of the session being reloaded:** a reset the Bursar has not yet marked complete (§9), with one of the
  student's reset school-fee records not back;
- **an old-portal OUTSTANDING FEES payment of the session still on the Bursary's desk:** WAITING, RETURNED or VERIFIED. Never a
  REJECTED one, and never another purpose: a Post-UTME application fee of the session holds nothing (the default Q-D);
- **a payment received twice, held for the Bursary** (§14).

The student's line under the row reads: "The Bursary is reviewing something on this session (payment evidence, an archived payment, an
assessment or a waiver not yet decided, a payment correction, old-portal records being reloaded, an old-portal outstanding fees payment
awaiting the Bursary, or a payment received twice); the wallet pays it once the review ends."

**`PAYMENT_IN_PROGRESS`** applies to an unconfirmed, unarchived school-fees reference of the session when any of these holds:

- its latest gateway attempt was opened within the hanging desk's abandon hours (`hanging_setting.abandon_hours`, 24 by default, an
  hour at the least);
- the gateway sweep still asks about it (three days, under twelve checks, a gateway other than PAYDirect), unless the gateway has
  answered not paid or the payer was told with nothing validated since;
- a bank-branch (PAYDirect) claim stands, not marked not found;
- a PAYDirect notification is not settled.

The first build waited only an hour after a card checkout. On the live-shaped copy, 2 of 19 gateway-confirmed school-fee references
were confirmed more than an hour after their last attempt, about 5 and 20 hours later. The current session's Apply reads the same rule.
The line under the row reads: "A card or bank payment of this session is on its way; the wallet waits until it is confirmed, or the
gateway says it was not paid, so the session is not paid twice."

**The card's and the page's own codes.** They add two: `NOTHING_USABLE` and, for the current session, `WINDOW_CLOSED` (its payment
window is not open). `NOTHING_USABLE` means money is held but none of it may pay the session ("Your wallet's money cannot pay this
session"): only NELFUND or a grant of another session, money of unknown origin, money held for a refund, overpaid money kept for the
current session, money under a correction, or a wallet that owes. It is sent only while the wallet holds ₦0.01 or more. With an empty
wallet a row has no block: it reads "Nothing on your wallet: pay this session on your Fees page", with a link. Each block has a line
under the row saying what it means and when it ends. A credited OUTSTANDING FEES payment no longer makes a period *under review* (§11).

**What no hold can catch.** The job may pay a session before any correction of it is opened. A correction found later (a reallocation
into the session, evidence verified afterwards) then leaves the session in credit on the historical account. The Bursary refunds such
an excess by hand (§12); there is no wallet "unapply" (§19). This follows from an automatic use that ships on.

## 7. What one payment writes

`finance.apply_wallet_outstanding(student, session, amount, how, reason, sources)`, `how` one of `STUDENT`, `BURSARY`, `AUTOMATIC`:

1. The caller is checked: an actor and an office (`WALLET_PAST_ACTOR`); for `BURSARY` the office and the reason; for `AUTOMATIC` the
   switch (`WALLET_PAST_AUTO_OFF`) and only its sources; the session is a session of the calendar.
2. The locks, in V781's order: the student's lock of the session (`overpay:<student>:<S>`), then the student's wallet lock
   (`wallet:<student>`). Then come the checks:
   - the record (`WALLET_PAST_CLOSED`);
   - for `AUTOMATIC`, the reach (`WALLET_PAST_OUT_OF_REACH`);
   - for `STUDENT` and `AUTOMATIC`, the Bursar's online switch (`HFA_ONLINE_OFF`).

   Then the session's receipt counter is held before anything is read, so a gateway confirmation of the same session waits for this
   payment or is read by it. A PAYDirect confirmation that meets the counter settles on the portal's own connection pool, which has no
   lock timeout: it waits and then succeeds, and the bank's notification is answered "received" within its ten seconds either way.
3. What the account owes for the session, read now (`WALLET_PAST_NOT_ON_ACCOUNT`, `WALLET_PAST_NOTHING_OWED` under ₦1); the blocks of §6
   (`WALLET_PAST_UNDER_REVIEW`, `WALLET_PAYMENT_IN_PROGRESS`); an amount named is above nothing and at most what is owed
   (`HFA_PAY_AMOUNT`).
4. The amount: the least of what was asked (or what is owed), what is owed and what the wallet may pay of the session; under one kobo,
   `WALLET_NOTHING_TO_APPLY` with each source and why.
5. The session's open, unconfirmed school-fees references are retired (expired now), so a reference the student might still pay at the
   bank is never confirmed beside this one; a reference another transaction is confirming at that moment refuses the payment
   (`WALLET_PAYMENT_IN_PROGRESS`, "is being confirmed now").
6. A reference of its own, drawn until free (`MOAUM-FEE-<number>-NNNN`, fifty draws, else `FEE_REFERENCE_EXHAUSTED`): purpose
   `School fees <S> (historical)`, the amount, 24 hours. Never through `finance.historical_reference` or `finance.new_reference`.
7. One APPLIED wallet entry per source in the order of §4, on the session and the reference, noted "Applied to the S outstanding school
   fees from <source> · by the student | by the Bursary (<office>) for the student: <reason> | automatically by the portal"
   (`WALLET_SHORT` if the sources fell short, which the reading forbids).
8. `finance.confirm_payment(reference, 'NELFUND wallet', note)`: the receipt `RCT-<first year of S>-NNNNN`, the confirmation notice
   worded from the historical account (§11), the note naming who applied it and the split by source.
9. The student told: `WALLET_PAST_FEES_APPLIED` (e-mail, SMS, portal; event key `wallet-past:<reference>`) with the amount, the session,
   the receipt, what is still owed for the session, the wallet's balance and how it was applied. A notice that cannot be queued never
   undoes the payment.

It answers what was applied, the reference, the receipt number, what the session still owes and the split (`LEGACY_OUTSTANDING
150000.00; OVERPAID 1200.00`). After the transaction commits, the API works the student's historical summary out again
(`finance.wallet_past_refresh`, §5.5); never inside the payment, so the receipt counter is not held for it.

## 8. What the student sees

### Wallet & Funding

The tile *Outstanding school fees* counts the page session's debt once. When the session is on the historical account, it reads "Owed
on your historical account; pay it below"; otherwise it reads from the session's position, "Still owed for the session". It adds "·
₦X from earlier sessions", and "· ₦X from later sessions" on a page opened on an earlier session. The page shows one of three cases.

**1. The page's session is owed and is not on the historical account.** The Apply note reads "Your wallet may pay ₦X of the ₦Y
outstanding for {session}; ₦Z on it may not pay these fees ({why})", with **Apply ₦X to my fees**.

- ₦X is what `finance.wallet_usable` lets the wallet pay this session (`currentUsable`), never the whole balance.
- The success words say what the server applied (`applied`) and which money it came from ("Taken from …").
- When money is held but none of it may pay the session, the page says so instead of offering a button: "None of the money on your
  wallet may pay the {session} fees now: …", with a link to the Fees page.
- While a payment of the session is on its way (`currentBlock`), the note reads "A payment of this session is on its way".
- When past sessions are owed too, the note adds that they are listed below, and that *Apply to all* pays the oldest first when the
  page offers it.

**2. Past sessions are owed.** The panel **Fees owed from earlier sessions** shows the total owed. It is titled **Fees owed on your
historical account** when a row is the page's session or a later one. Under the title, a line says how the automatic use stands for
this student (below), then "A session's payments settle its first semester first". One row a session follows: *Session*, *Owed*, *Your
wallet may pay*, then **Apply ₦X to {session}** or the block's words with what they mean (§6). With an empty wallet the row reads
"Nothing on your wallet: pay this session on your Fees page", as a link. The panel ends with:

- **Apply ₦X to all, oldest first ({sessions})**, when it would pay more than one session;
- *Not for the sessions above:* what the wallet holds that may pay none of the sessions owed (`pastFees.notForPast`), per source:
  "₦X of NELFUND money is for another session's fees and pays only that session", or "₦X whose origin is not known pays your current
  session's fees, never an earlier session's, until the Bursary says whose it is". NELFUND money credited for a session owed is not
  listed there: it pays that row.

The automatic-use line follows `autoApply`, `autoSources`, `onlinePayment`, `autoReach` and the money the wallet holds. It names only
the sources the Bursar chose and the student holds, and says "press Apply" only when a row may be pressed:

| The automatic use | The line reads |
|---|---|
| On, for money the student holds | "The University applies outstanding fees you paid on the old portal and overpaid school fees to these fees on its own, oldest session first; you need not wait, press Apply to do it now. Other money on the wallet is applied only when you press Apply." |
| On, waiting on the oldest session owed | "… on its own, oldest session first; it waits while {session}, the oldest owed, is under review." (or "has a payment on its way"), then "Press Apply to pay another session now." |
| On, but the wallet holds none of its sources | "Nothing is applied for you on its own: the University applies only … by itself, and your wallet holds none: press Apply to use your wallet on these fees." |
| Out of reach (a deferred, suspended or departed student) | "The University's automatic use does not reach a deferred, suspended or departed student, so nothing is applied for you on its own: …" |
| Off | "Nothing is applied for you on its own: press Apply to use your wallet on these fees." |
| Historical fees settled with the Bursary | "The Bursary settles fees owed from earlier sessions itself for now, so nothing is applied from here or on its own; ask the Bursary to apply your wallet to them." |

**3. Nothing is owed.** The page reads "Your {session} charges are settled and nothing is owed from earlier sessions".

**A page session on the historical account.** The API says so (`sessionOnHistoricalAccount`) when the page's session is on the student's
historical account: a graduate whose award is of the session, or a studying student on `?session=` of a past session. The page then
offers no current Apply for it (the database would refuse it, `WALLET_PAST_USE_OUTSTANDING`), counts its debt once in the tile and
pays it from its row.

**After a payment** the page says what was applied, the receipt and what the session still owes ("₦150,000.00 applied to your
2024/2025 school fees (receipt RCT-2024-00012); 2024/2025 is settled."). After *Apply to all* it says each session paid and the first
reason a session was not; a `DATABASE_REFUSED` skip reads "The portal could not apply the wallet: …", a `WALLET_BUSY` one "Try again in
a moment". A refused press reads the page again (§5.1).

**The page's session.** The page now opens on the student's own calendar, and so do its Apply, top-up and refund request: a
postgraduate student's School session, a CCE student's Centre session, an MBBS student's own. It no longer opens always on the
University's session.

### The outstanding fees card

The card is on the Fees page and on the undergraduate and postgraduate dashboards.

- **Use my wallet · ₦X** sits beside Pay now on the first owed row of a session (one press pays the session), for what one press would
  apply.
- On a row the wallet cannot pay now, the card shows the block's words, unless the row already says it (a period under review, a closed
  window, the past settled with the Bursary). The current session's row reads *A payment is already on its way* while a card, bank or
  PAYDirect payment of it is on its way.
- Above the rows: "Your wallet may pay up to ₦X of it: press Use my wallet on a session, or apply it to every session, oldest first, on
  your wallet page", with a link to the wallet.
- A past session's open reference (*Pay by card*, or the reference to pay at the bank) is offered only while its session still owes on
  the historical account and the reference is not above what is owed. A reference the wallet made stale is refused at the checkout,
  the WebPAY start page and the PAYDirect validation (`HFA_REFERENCE_STALE`, §14); the card reads itself again, and the student draws a
  fresh reference with Pay now.
- For a student whose wallet is empty the card reads the balance and one cheap read of the automatic use
  (`finance.wallet_past_auto_reach`, about 0.1 ms), nothing more.

### The Fees page

"₦X of your own money is on your wallet" shows while any session is owed, with a link to the wallet. It shows only on the page of the
student's current session, because another session's page cannot say what is owed now. It says what the money pays, from what the
current session and the past sessions owe now: "the school fees you owe for this session and earlier ones", "… from earlier
sessions", or "this session's school fees".

- When the current session's payment is closed, it adds "This session's fees take it when payment opens", or with past debt "Earlier
  sessions' fees take it now; this session's when payment opens".
- With historical fees settled with the Bursary, it reads "The Bursary settles the school fees you owe from earlier sessions itself for
  now: ask it to apply your wallet to them."
- It replaces V781's "₦X of overpaid school fees is on your wallet" when the API sends `walletOwn`.

### The refund panel

The panel is titled by the money it would refund: *Refund of your own money*, *NELFUND refund*, or *Refund*. Its reason when a session
is owed names the session and the amount (§10). The page then adds what to do, from the oldest session owed:

| The oldest session owed | The panel adds |
|---|---|
| Settled with the Bursary | "The Bursary applies your wallet to it for now: ask the Bursary." |
| Under review | "It is paid once the review of {session} ends." |
| A payment on its way | "It is paid once the payment on its way is confirmed." |
| Nothing on the wallet may pay it | "Nothing on your wallet may pay it: pay it on your Fees page.", with a link |
| The wallet may pay it | "Press Apply beside {session} above." |

### After paying

The receipt is on the Fees page and the receipt page, and the payment is on the statement under the session with its source. The
card's row is cleared or shows the remainder. The student receives `WALLET_PAST_FEES_APPLIED` and the confirmation notice.

## 9. What the Bursary sees

- **Sources & Wallets → Look up a student's wallet** (`GET /api/v1/nelfund/student/statement` gains `pastFees`, `balances` and
  `canApplyPast`): §5.2. A pill shows the automatic use for this student:
  - *Applied automatically: old-portal outstanding fees, overpaid fees* (the Bursar's sources);
  - *Not applied automatically for this student* (out of reach, or the wallet holds none of those sources);
  - *Automatic use off*;
  - *Automatic use stopped: settled with the Bursary*.

  The wallet's sources (`balances`) name the money in the confirmation and in the answer ("Taken from ₦X of …"). When the page's
  session is on the historical account, the lookup reads "Outstanding for {session}: on the historical account, below" instead of a
  second figure. `?number=` opens the lookup on a student. The reset's confirmation says a wallet whose money paid school fees that
  stand, or that holds money of the old portal, is not reset.
- **Sources & Wallets → Overview**: the switch of §5.3. While on, it reads "On: the portal applies old-portal outstanding fees payments
  credited to the wallet and overpaid school fees credited to the wallet to the fees owed from earlier sessions of students in study, on
  probation or graduated, on its own, oldest session first, one student at a time; it waits while the oldest session owed is under
  review or has a payment on its way. The old e-wallet and top-ups are applied only when the student or the Bursary presses Apply;
  NELFUND money and grants are never applied to an earlier session." The other readings:
  - "Off: a student's money pays fees owed from earlier sessions only when the student, or the Bursary on the lookup, presses Apply.";
  - while historical fees are settled with the Bursary: "On, but stopped for now: historical school fees are settled with the Bursary,
    so nothing is applied on its own; the Bursary applies a student's wallet on the lookup." The policy's GET carries `online_payment`
    for it.
- **The Bursar's and the Students Account Officer's dashboards**: the panel *Wallets and fees owed from earlier sessions*, shown only
  when there is something to show (`GET /api/v1/nelfund/wallet-past/figures`, `finance.wallet_past_figures()`, one grouped pass). Its
  tiles:
  - *Own money on wallets while past fees are owed*: the students whose summary says they owe, and their own money; "₦X of it of the
    kinds applied on their own" (`autoMoney`); "N more being worked out again" (`staleHolders`, §5.5).
  - *Applied to past fees*: the amount, the wallet payments of earlier sessions' fees and the students.
  - *Automatic use*: *On* ("Old-portal outstanding fees payments credited to the wallet and overpaid school fees credited to the wallet
    applied on their own; the old e-wallet and top-ups only on Apply"), *Off*, or *Stopped* ("Historical school fees are settled with
    the Bursary for now: nothing is applied on its own").
  - *Paid after the wallet paid*, while a payment received twice is open (§14).

  Under the tiles, the list *Payments that arrived after the wallet paid their session* gives the student, the session, the payment and
  what to do: "refund the ₦X paid twice on Refunds & Credits against {reference}, then settle it here". The Students Account Officer,
  the Bursar and the Super Administrator settle it with a note of ten characters or more (**Settled**). The panel says its figures count
  students in study, on probation or graduated; a deferred, suspended or departed student is seen, and paid, on the lookup.
- **Historical Fees & Clearance → a student's account** (`GET /api/v1/finance/historical/students/{id}` gains `wallet`). The wallet line
  reads one of:
  - "₦X on the wallet, usable for these sessions: 2024/2025 ₦Y, …";
  - "₦X on the wallet; none of it may pay the sessions owed now";
  - "₦X on the wallet; this account owes nothing for any session" (`owing` false).

  **Look up the wallet** shows only for an office the lookup admits (`lookUp`). The School of Postgraduate Studies' offices read the
  account but not the NELFUND desk.
- **Legacy Financial Reconciliation → Outstanding fees payments**: a credited payment's row and its detail say what became of the
  student's credited money: *Applied to fees* ("₦150,000.00 to 2024/2025 (RCT-2024-00012)"), *On the wallet*, and *Owed from earlier
  sessions* from the historical summary.
  - The figures are the student's (`finance.legacy_outstanding_wallet_use`, one grouped read for the page). They are given once, on the
    student's first credited row; the export does the same, with the headers "Credited outstanding fees money applied (per student)",
    "Credited outstanding fees money still on the wallet (per student)" and "Owed from earlier sessions (per student)".
  - *Owed from earlier sessions* reads "Nothing" only when the summary worked it out. Otherwise it reads "Being worked out again: look
    up the wallet" for a stale student, or "Not worked out for this student: look up the wallet" for a student the summary does not
    keep.
  - The status filter gains **Credited, still on the wallet while fees are owed** (`CREDITED_ON_WALLET`; stale students included).
  - The desk's explanation and the credit's answer say the money pays the fees the student owes, this session's or an earlier one's,
    oldest first, by the student's press, the Bursary's lookup or the automatic use (for a student in study, on probation or
    graduated, while historical fees are paid online).
- **Old Fees History → Start over → Sessions being loaded again** (`GET /api/v1/finance/legacy-fees/reload-pending`): each session whose
  school-fee records a reset deleted, with how many, when and by whom. "Until the reload is marked complete, the wallet does not pay this
  session for a student whose record is not back." The Bursar or the Super Administrator presses **Reload complete** with a note of ten
  characters or more (`POST /api/v1/finance/legacy-fees/reload-done`, `finance.legacy_reload_done`); never by an upload (one upload may be one of several loads of the session).
- **The audit trail**: the payment, the entries and the notice are written under the actor: the student, the officer (with the reason),
  or the system acting for the Bursar's office for the job.

## 10. Refunds

- **The arrears test is the whole historical account.** `finance.withdrawal_eligibility(student, session)` and
  `finance.withdrawal_sources` keep their signatures and columns. Their arrears are what the historical account owes for **every**
  session on it (`finance.wallet_past_owed(student, NULL)`), whichever session's page asks: an earlier session's, the debt's own, the
  current one's or a later one's. This is the owner's Q7 as given; the first build counted only the sessions before the page's, so an
  earlier, later or made-up page refunded money while a debt stood. For a student in study the account ends before the current session,
  so the current session's page reads as before. A graduate's award session counts.
- **The current session first.** The student's own money (old-portal outstanding fees and e-wallet money, overpaid school fees, a
  top-up) is refundable from a page that is not the student's current session only while that current session is paid in full
  (`finance.wallet_current_cleared`). This applies to a student who is ACTIVE or on PROBATION; a graduate's debts are the account's.
  NELFUND money and a grant keep the page session's own test (Q3).
- **The reasons** (the `reason` column, exact). Each is true whatever the wallet holds; the page adds what to do (§8):
  - "NGN 150,000.00 is owed for 2024/2025; nothing is refunded until it is paid (by the wallet where your own money may pay it,
    otherwise on your Fees page)." ("… for 2024/2025 and earlier sessions; …" when there are several);
  - "What is owed for earlier sessions is being worked out again; nothing is refunded until it is known." (a list read from a stale
    summary);
  - "The 2025/2026 fees are not yet cleared in full; the wallet pays them first."

  The refund opens once the sessions owed are paid in full, by the wallet or on the Fees page.
- **A session of the calendar.** `finance.request_withdrawal` refuses a session that is not on the calendar (`WALLET_REFUND_SESSION`);
  the API refuses one not shaped `NNNN/NNNN` with the same code. A page later than the current session is not refused as a session, but
  it refunds no own money while the current session is unpaid. `finance.approve_withdrawal` checks again, and refuses own money while
  the current session is unpaid (`WALLET_REFUND_NOT_AVAILABLE: The {session} fees are not yet cleared in full; the wallet pays them
  first.`).
- **Never the money kept back for the current session** (the default Q-F): the refund's cap is the wallet less the overpaid money kept
  back (`finance.overpaid_kept_back`), as on the past door.
- **The old portal's own money is refundable from any session's page.** `LEGACY_OUTSTANDING` and `LEGACY_WALLET` are counted over every
  session, as `OVERPAID` has been since V781 (`self_refundable`, and their rows of `finance.withdrawal_sources`), within the tests above.
  A top-up stays with its session, and is refundable only up to what that source still holds over every session (it may have paid
  another session's fees).
- **Still:** the page's session paid in full, nothing awaiting the Bursary, the policy's refundable natures (never a grant), the
  two-officer approval and payment.
- **One account read a page.** The wallet page reads `finance.wallet_past_payable(student, session)` once. That read gives:
  - the owed rows, every one of which is passed to `finance.withdrawal_eligibility_with` and `withdrawal_sources_with`;
  - the page's session's row whenever that session is on the account, from whose `periods` the API reads `sessionOnHistoricalAccount`.

  The first build read the account a second time for that flag whenever the page's session was owed. The request, the approval and the
  payment of a refund read the account live (`withdrawal_eligibility`, one student). The NELFUND desk's student list reads the kept
  historical summary instead (`finance.nelfund_student_rows`), never an account a row; a stale student reads as not known (§5.5).
- **Money already applied is never refunded:** the applied entries leave the wallet; both doors subtract what a pending refund holds;
  the approval and the payment re-check the balance as before.

## 11. Readers that change

| Function | What V795 changes |
|---|---|
| `finance.confirm_payment` | A `School fees <S> (historical)` payment's confirmation says "Your school fees for S are settled in full." or "NGN x remains for S." from the historical account, never from today's position. This also corrects the gateway's historical payments, which said "settled in full" from today's level. A school-fee payment confirmed for a session the wallet paid after its reference was drawn, leaving the session in credit, is held for the Bursary (`finance.wallet_retired_payment`, §14) and its e-mail says so. |
| `finance.historical_review` | An OUTSTANDING FEES payment credited to the wallet (`legacy_outstanding_payment.status = 'CREDITED'`) no longer makes a period `PAYMENT_UNDER_REVIEW`: it is the wallet's money. `historical_other_payments` still lists it for the desk. |
| `finance.apply_wallet` | Refuses a session on the historical account (`WALLET_PAST_USE_OUTSTANDING`); spends only `wallet_usable`'s money (§3); holds the session's receipt counter before it reads; waits for a payment on its way (`WALLET_PAYMENT_IN_PROGRESS`); retires the session's open school-fee references before it draws its own. |
| `finance.topup_eligibility` | The shortfall is measured against what `wallet_usable` lets the wallet pay of the session, not every source's balance. |
| `finance.withdrawal_eligibility`, `withdrawal_sources`, `nelfund_student_rows`, `request_withdrawal`, `approve_withdrawal` | §10. |
| `finance.reset_wallet` | Takes the student's wallet lock first, and refuses a wallet with an APPLIED entry whose payment stands (`WALLET_RESET_APPLIED`) or a `LEGACY_OUTSTANDING` or `LEGACY_WALLET` credit (`WALLET_RESET_LEGACY`). A reset deletes every entry; the old payment's link to its credit is `ON DELETE CASCADE`, so it would read waiting and be credited a second time while the payment it funded stood. A wallet of top-ups alone is still reset. |
| `finance.propose_refund` | Refuses a refund against a reference paid from the wallet (`REFUND_WALLET_PAID`): a correction of it is a wallet matter. |
| `finance.decide_overpayments` | Its refund is never raised against a wallet-paid reference. When the session's portal payments (less what is refunded of them) do not cover the excess, the rest was paid from the wallet. That excess is refunded in cash, with no source, only when every naira the wallet paid the session is of a nature the Bursar's refund policy allows (`refund_natures`: LOAN and SELF); the reason then names the wallet's payment ("(paid from the wallet: MOAUM-FEE-…)"). A grant's money, or money of unknown origin, among it holds the student (counted held) to be decided by hand (the default Q-A). CARRY is unchanged. |
| `finance.historical_reference` | Takes the session's `overpay:<student>:<S>` lock first, so a reference is never drawn beside a wallet payment in flight (§14). |
| `finance.initiate_payment_swap` | For a credited OUTSTANDING FEES payment, takes the student's wallet lock after locking the payment row (`decide_payment_swap`'s order), so the automatic use or a press sees the open swap or has finished first. |
| `finance.reset_legacy_payments` | Opens a reload marker (`finance.legacy_reload_pending`) for each session whose school-fee records it deleted. |
| `finance.legacy_outstanding_payment_rows` | The status filter `CREDITED_ON_WALLET` (stale students included). |
| Notices | New `WALLET_PAST_FEES_APPLIED` (not mandatory). `LEGACY_OUTSTANDING_CREDITED` and `LEGACY_WALLET_POSTED` say the money also pays fees owed from earlier sessions, only where the University has not reworded them; `LEGACY_OUTSTANDING_CREDITED` says whom the automatic use reaches. |

Not changed: `finance.gl_sync`, `historical_rows_read`, `new_reference`, `position` (and so `has_arrears`, the registration gates and
the Fees page's arrears line), V781's overpaid reading, and `payment_reallocation_check`. REALLOC_LINKED already stops a credited
OUTSTANDING FEES payment being reallocated into school fees, so the wallet stays that money's only route.

## 12. The ledger, the statement, corrections

- **General ledger** (`gl_sync` unchanged): the wallet payment posts Dr 2100 Student deposits & wallet / Cr 4010 School fees, tagged with
  session S and dated the confirmation day, as every wallet payment of fees does. The `LEGACY_OUTSTANDING` credit was Dr 3900 Opening
  balance / suspense / Cr 2100 (V545, V583). Said, not changed: the old OUTSTANDING FEES payment itself is categorised *Other*, so if
  the sync journals it, it posts Dr 1010 / Cr 4090 Other income, and the same money is income on 4090 and again on 4010 until the
  Bursary settles 3900 from Accounting → Wallet opening balance (V552). This is V631's, the same for a credit applied to the current
  session; the live ledger's state was not seen.
- **Statement:** each APPLIED entry is a line under session S with its source; the session's cash flow (`wallet_cashflow`) matches what
  was applied.
- **Corrections:** a wallet-paid reference is refused by the archive (`PAR_WALLET`), reallocation (`REALLOC_WALLET`), the payment swap
  (`SWAP_WALLET`) and, from V795, a cash refund (`REFUND_WALLET_PAID`). A receipt of the wallet is never "through a bank"
  (`receipt_through_bank` false).
- **A swap of a credited old-portal payment.** While the swap awaits the Bursar, the money pays nothing (`UNDER_CORRECTION`, §3). The
  automatic use waits, and a press is refused. A swap opened after the money was spent keeps V710's rule (the default Q-B): it
  completes with the wallet owing (`FROM_WALLET_OWES`, `WALLET_OWED_AFTER_SWAP`). The session the money paid stays cleared, the other
  student's wallet holds the money, and the debt is shown on the wallet and paid back through `wallet_debt_reference`.
- **A session that later owes less** (an approved waiver, an assessment lowered, a correction made after the wallet paid) shows a
  credit on the historical account. It is found on Historical Fees & Clearance → Students, filter *Credit / overpayment*, and in the
  reports as period status CREDIT. The Bursary refunds the account's credit by hand on Refunds & Credits, against a school-fee payment
  of the session other than the wallet's; the wallet-paid one is refused `REFUND_WALLET_PAID`. There is no wallet "unapply" (§19).
- **Two engines.** V781's Overpaid list prices a session at the student's level today and reads no waiver or historical assessment. It
  shows such a past session only when the session has fee lines at that level today (the live-shaped copy has none before 2025/2026),
  and then with its own figure, held `PAST_SESSION` and never decided there. The historical account is where the credit is read.
  Reading a past session's excess from the account is V781's follow-up.

## 13. What never happens, and what stops it

| Never | What stops it |
|---|---|
| The same money counted twice as school fees | The OUTSTANDING FEES payment is never `School fees%`; a credited one is not reallocated (`REALLOC_LINKED`) and not credited again; the reset no longer deletes the credit (`WALLET_RESET_LEGACY`) or a wallet whose payment stands (`WALLET_RESET_APPLIED`); a reference's APPLIED entries add up to its amount |
| A past session paid above what it owes | The figure read under the locks; the blocks of §6 (a correction, a reload, an old-portal payment on the desk, a payment on its way); the session's open references retired in the same transaction; the session's receipt counter held first; a reference drawn waits for the door (the overpay lock) and a stale one is refused at the checkout (`HFA_REFERENCE_STALE`) |
| A late payment left as a second payment nobody looks at | It is held for the Bursary (`finance.wallet_retired_payment`), the session under review, the student told the Bursary refunds it |
| Money already applied refunded | Both doors subtract pending refund holds; the refund's approval and payment re-check; `REFUND_WALLET_PAID` |
| Own money refunded while fees are owed | The refund reads the whole historical account whatever the page, and the student's current session first (§10) |
| A debt paid with money not the student's to use | A loan or a grant only for its own session; unknown origin never a past session; kept-back overpaid money never a past session, whichever source; money a swap names as another student's (`UNDER_CORRECTION`); a deceased or merged record refused; a wallet that owes gives nothing |
| A grant's money leaving as cash | `REFUND_WALLET_PAID`; an overpayment the wallet paid with a grant's money is held, never refunded in cash (`decide_overpayments`) |
| A past session priced at today's level | `apply_wallet` refuses it (`WALLET_PAST_USE_OUTSTANDING`); the confirmation's words read the account |
| The refund blocked by a debt nobody can pay | The refund's arrears are the account's |
| A wallet payment confirmed on a reference the student is paying at the bank | The door draws its own reference and retires the open ones; one being confirmed refuses the door; the current session's Apply does the same |
| A page that reads a historical account per row | `nelfund_student_rows` reads the summary; the card reads one wallet balance and one cheap read of the automatic use when the wallet is empty; `/me?view=core` untouched; the job is one session a transaction |

## 14. Races and locks

- **The lock order is V781's:** a session's `overpay:<student>:<S>` before the student's `wallet:<student>`, then the session's receipt
  counter. A second press, the Bursary's door, the job, an overpaid credit on the session (`finance.overpaid_credit_post`), a refund's
  request or approval and a reset all take one of these and wait; the second reads what the first did. A reset now takes the wallet
  lock too, so it waits for a payment in flight and then refuses `WALLET_RESET_APPLIED`. `finance.historical_reference` takes the
  session's overpay lock; `finance.initiate_payment_swap` takes the wallet lock after the payment row; the current session's Apply holds
  the session's receipt counter before it reads.
- **One session a transaction.** The automatic use pays one session a call, under that session's overpay lock, the student's wallet
  lock and that session's receipt counter; the transaction ends before the next session is tried.
  - The first build paid every owed session in one transaction, holding each session's counter until commit. A Quickteller collections
    import (`import_paydirect`) confirming a later session before an earlier one met it in a deadlock 5 times out of 5, the import
    usually the victim, and the whole report rolled back.
  - Now the job holds one counter at a time, and the import itself runs under `DeadlockRetry` (a rolled-back import recorded nothing).
  - The first build's up-front loop, every owed session's overpay lock taken oldest first, is gone with it.
  - *Apply to all* has always run one transaction a session.
- **A payment already on its way** is waited for (§6, and step 5 of §7).
- **A payment received twice** (W3; the default Q-G). A school-fee payment may be confirmed for a session the wallet paid after the
  payment's reference was drawn: a reference the wallet retired, or one that had expired, confirmed late by the gateway or the bank. If
  it leaves the session in credit on the historical account, it is recorded (the money was received) and held for the Bursary in
  `finance.wallet_retired_payment`:
  - the session is under review for the wallet while it is open;
  - the confirmation e-mail says "Your wallet had already paid the {S} school fees when this payment arrived; the Bursary refunds the
    NGN x paid twice." instead of "settled in full";
  - the dashboards list it (§9).

  The Bursary refunds it by hand on Refunds & Credits against **this** payment's reference, then settles the row with a note
  (`finance.wallet_retired_payment_settle`: the Students Account Officer, the Bursar or the Super Administrator; `WALLET_RETIRED_OFFICE`,
  `WALLET_RETIRED_NOTE`, `WALLET_RETIRED_DONE`). A late payment that only completes what the wallet left is not held. No money moves on
  its own.
- **A reference drawn while the wallet applies.** `finance.historical_reference` takes the session's overpay lock first. It waits for a
  wallet payment in flight and then finds the session paid (`HFA_NOTHING_OWED`), or the wallet waits for it and retires it. The API
  draws a reference in a transaction of its own before reading the page. A past session's open reference is listed only while its
  session owes. The checkout, the WebPAY start page and the PAYDirect validation refuse a stale one (`finance.historical_reference_check`,
  `HFA_REFERENCE_STALE`), when nothing is owed now or its amount is above what is owed. A session under review stops the wallet only,
  never the student's own card or bank payment. PAYDirect answers
  its usual "invalid customer".
- **A swap opened while the wallet applies.** The swap of a credited OUTSTANDING FEES payment takes the student's wallet lock. The
  automatic use either sees the open swap and pays nothing (the money `UNDER_CORRECTION`), or has paid first, and the swap then
  completes under V710's rule (§12). When the two meet at the same instant, the job's call may answer `NOTHING_HELD` rather than
  `UNDER_REVIEW`; nothing is paid, and the next call answers `UNDER_REVIEW`.
- **Proved on two real sessions** (on a fresh database of the final code). The first build's races, run again:
  - two presses;
  - a press and a refund request, either first;
  - a press and a refund approval;
  - a press and an overpaid credit on the session; either order is valid, and with timings the credit went first and ₦150,000 was
    applied;
  - a press and a gateway confirmation, both orders;
  - the job and a press;
  - the Bursary's door and a press;
  - the Bursar's credit of an OUTSTANDING FEES payment and the job;
  - two sessions at once;
  - a press and a reset, both orders;
  - a past press and the current Apply;
  - the lock-order race.

  The review's races:
  - a press and a late gateway confirmation: press first, the confirmation is held for the Bursary and the session is under review;
    confirmation first, the press is refused, nothing owed;
  - the job and a collections import: one session a transaction, no deadlock; the control, two sessions in one transaction, deadlocked;
  - a reference drawn and a press, both orders;
  - a swap and the job, both orders;
  - the same swap with its wallet lock removed: the job then paid ₦150,000 under the open swap, against nothing with the lock.

  There was no deadlock but the control's, and the money was consistent every time.

## 15. API

| Request | Who | Answer |
|---|---|---|
| `GET /api/v1/me/outstanding-fees` | student | gains `wallet {balance, usable{session: amount}, blocks{session: code}, total, autoApply, autoSources, onlinePayment, autoReach}`. `total` is what *Apply to all* would take at most, own money counted once. `autoReach` is `finance.wallet_past_auto_reach`. The current session's block may be `PAYMENT_IN_PROGRESS`. An empty wallet gets empty `usable` and `blocks` and `total` 0, with no read beyond the balance and the automatic use's. A past session's open reference is listed only while its session owes |
| `POST /api/v1/me/outstanding-fees/wallet` `{session, amount?}` | student (open while the biodata gate holds) | the card's body read again, in its own transaction after the payment commits, with `applied {session, door: HISTORICAL\|CURRENT, amount, reference, receiptNo, outstandingLeft}`; `reread: true` (and no card fields) if that read failed; refusals as §6–§7, and `HFA_PERIOD` for no session |
| `POST /api/v1/me/outstanding-fees/wallet-all` | student (open while the biodata gate holds) | the card's body with `applied[]`, `skipped[{session, code, detail}]`, `appliedTotal`; 200 with `applied: []` when nothing was paid; once anything is paid, never an error: a later refusal is in `skipped` (`DATABASE_REFUSED`, `WALLET_BUSY` or the database's code); `reread` as above |
| `POST /api/v1/me/outstanding-fees/references`, `POST /api/v1/me/historical-fees/references` | student | as before; the reference is drawn and committed in its own transaction, then the page read; `HFA_NOTHING_OWED` when the wallet paid the session a moment before |
| `POST /api/v1/payments/checkout`, the WebPAY start page, the PAYDirect validation | student; the bank | refuse a stale past-session reference with `HFA_REFERENCE_STALE` (PAYDirect: "invalid customer") |
| `GET /api/v1/me/wallet` | student | gains `pastFees {owed, usable, autoApply, autoSources, onlinePayment, autoReach, notForPast[{sourceCode, sourceName, nature, amount, why}], sessions[{session, owed, usable, block}]}`, `sessionOnHistoricalAccount`, `currentUsable`, `currentWhyNot` and `currentBlock`. `pastFees.owed` and `sessions` cover every session the account owes. `NOTHING_USABLE` is sent only while the wallet holds money. `eligibility.arrears` and `reason` read the whole account (§10). With no `session`, the student's own calendar's current session (also for `POST /me/wallet/apply`, `/topup-reference` and `/withdrawal`) |
| `POST /api/v1/me/wallet/apply` | student | gains `applied` (the confirmed reference's amount) and `split`; `WALLET_PAYMENT_IN_PROGRESS`; the database refuses a past session (`WALLET_PAST_USE_OUTSTANDING`) |
| `POST /api/v1/me/wallet/withdrawal` | student | `WALLET_REFUND_SESSION` for a session not of the calendar (not `NNNN/NNNN`: the API; off the calendar: the database) |
| `GET /api/v1/me/fees` | student | gains `walletOwn` (own money on the wallet less a pending refund's hold; only when ₦0.01 or more) |
| `GET /api/v1/nelfund/student/statement?number=&session=` | the desk's readers | gains `pastFees` (as `/me/wallet`'s; each row also `studentBlock` and `bursaryPayable`, and `block` is the office's: `ONLINE_OFF` never, `NOTHING_USABLE` when money is held and none may pay), `balances`, `canApplyPast` |
| `POST /api/v1/nelfund/student/apply-past` `{number, session, amount?, reason}` | bursar, studentaccounts, super | `{applied{…, split}, ledger}`, the payment committed first and `ledger` read after it (`reread: true` if that read failed); `WALLET_PAST_REASON`, `WAL_NO_STUDENT`, the door's refusals (never `HFA_ONLINE_OFF`); 403 for another office |
| `GET` / `PUT /api/v1/nelfund/policy` | readers / bursar, super | gains `apply_past_auto`, `apply_past_sources` and (read only) `online_payment`; PUT takes `applyPastAuto`, `applyPastSources` (absent: unchanged) |
| `GET /api/v1/nelfund/wallet-past/figures` | the desk's readers | `{studentsHeld, amountHeld, appliedToPast, appliedPayments, appliedStudents, autoApply, autoSources, onlinePayment, staleHolders, autoMoney, latePayments}` |
| `GET /api/v1/nelfund/wallet-past/late-payments?open=` | the desk's readers | the payments received twice (§14), open first: `{id, reference, studentId, number, name, session, amount, credit, walletReferences, foundAt, settledAt, settledBy, settledOffice, settleNote}` |
| `POST /api/v1/nelfund/wallet-past/late-payments/{id}/settle` `{note}` | studentaccounts, bursar, super | the row settled; `WALLET_RETIRED_OFFICE` (403), `WALLET_RETIRED_NOTE`, `WALLET_RETIRED_DONE` |
| `GET /api/v1/finance/legacy-fees/reload-pending` | finance readers | the reload markers (§9), open first, newest first, at most 100: `{session, resetAt, resetBy, records, clearedAt, clearedBy, clearedOffice, clearedNote}` |
| `POST /api/v1/finance/legacy-fees/reload-done` `{session, note}` | bursar, super | the cleared marker; `LEGACY_RELOAD_OFFICE` (403), `LEGACY_RELOAD_NOTE`, `LEGACY_RELOAD_NONE` |
| `GET /api/v1/finance/historical/students/{id}` | where `payments` is returned | gains `wallet {balance, usable{session: amount}, number, lookUp, owing}` |
| `GET /api/v1/finance/legacy-reconciliation/outstanding-payments` and the answer of `…/{id}/decide` | as before | the student's first credited row gains `wallet_credited`, `wallet_applied`, `applied_to`, `on_wallet`, `past_owed`, `past_status` (`BEING_WORKED_OUT` for a stale student); `status=CREDITED_ON_WALLET` |

A field whose value is null is left out of the answer (the portal's Jackson setting). A session is routed by
`finance.historical_session_owed` (`periods > 0`), which runs without JIT; V723's outstanding-fees reference door reads it too.
`PaymentsService.importPaydirect` (the Quickteller collections upload) runs under `DeadlockRetry`.

## 16. Database

`db/V795__wallet_money_settles_the_outstanding_fees_of_past_sessions.sql`.

- `finance.wallet_setting`: `apply_past_auto boolean NOT NULL DEFAULT true`, `apply_past_sources text[] NOT NULL DEFAULT
  {LEGACY_OUTSTANDING,OVERPAID}`, `ck_ws_apply_past_sources`.
- Two tables, both on the audit spine (`audit.attach`):
  - `finance.legacy_reload_pending(session PRIMARY KEY, reset_at, reset_by, records, cleared_at, cleared_by, cleared_office,
    cleared_note)`: a session whose old-portal school-fee records a reset deleted, open until the Bursar marks the reload complete
    (never by an upload (one upload may be one of several loads of the session));
  - `finance.wallet_retired_payment(id, payment_id UNIQUE, reference, student_id, session, amount, credit, wallet_references, found_at,
    settled_at, settled_by, settled_office, settle_note)`: a payment received twice, held for the Bursary.
- New functions:
  - the policy: `finance.wallet_past_office_applies(office)` and `set_wallet_past_policy(auto, sources)`;
  - the reading: `wallet_usable_of(student, session, sources)`, `wallet_usable(student, session)`, `wallet_usable_by_session(student,
    sessions[])`, `historical_session_owed(student, session)` (periods, owed, pending, credit), `wallet_past_owed(student, before)`,
    `wallet_current_cleared(student, session)`, `wallet_past_auto_reach(student)`, `wallet_payment_on_its_way(student, session)`,
    `wallet_past_hold(student, session)` and `wallet_past_payable(student, session DEFAULT NULL)` (with `periods`);
  - the refund: `withdrawal_eligibility_with(student, session, past_owed, past_sessions)` and `withdrawal_sources_with(…)`;
  - the doors and the job: `apply_wallet_outstanding(…)`, `apply_wallet_outstanding_auto(student)` (one row, with `go_on`),
    `wallet_past_holders(after, limit)` and `wallet_past_refresh(student)`;
  - the Bursary's figures: `wallet_past_figures()` (with `stale_holders`, `auto_money`) and `legacy_outstanding_wallet_use(students[])`;
  - the corrections: `legacy_reload_done(session, note)`, `wallet_retired_payment_settle(id, note)` and
    `historical_reference_check(reference)`.
- Triggers: `trg_wallet_past_stale` (AFTER INSERT on `finance.wallet_entry`, a credit of own money), `trg_wallet_past_fee_lines_ins`,
  `_upd`, `_del` (statement-level on `finance.fee_schedule`), `trg_historical_stale_payment_del` (statement-level AFTER DELETE on
  `finance.payment_reference`).
- Restated by anchor from their live text, each anchor asserted to occur exactly once: `finance.withdrawal_eligibility`,
  `withdrawal_sources`, `nelfund_student_rows`, `request_withdrawal`, `approve_withdrawal`, `historical_review`, `confirm_payment`,
  `apply_wallet`, `topup_eligibility`, `reset_wallet`, `propose_refund`, `decide_overpayments`, `initiate_payment_swap`,
  `historical_reference`, `reset_legacy_payments`, `legacy_upload_approve`, `legacy_outstanding_payment_rows`.
- Every set-based V795 function runs with `jit = off` (CI's PostgreSQL 17 has JIT on), the one-session account read among them, which
  the gateway's confirmation and the current session's Apply call. `nelfund_student_rows` too.
- The migration applies no money and works nothing out. It marks, once, the population students holding own money to be worked out
  again (§5.5); the automatic use runs from the API's job.

## 17. Cost

The first build was measured against main on a live-shaped copy with a made-up 2024/2025 fee structure: nine interleaved before and
after rounds on a heavily loaded machine (medians; absolute times noisy).

| Read | Main | V795, first build |
|---|---|---|
| The wallet page, all its database reads (p90 82 → 181 ms) | 25 ms | 91 ms |
| The one historical account read that replaces the two refund reads | 8 ms | 60 ms |
| The outstanding card, empty wallet (one balance read) | 0.1 ms | 0.1 ms |
| The outstanding card, money on the wallet and a past session owed | — | +45 ms (the payable read), +1 ms (the usable read) |

That measure left out a second account read the API made for `sessionOnHistoricalAccount` whenever the page's session was owed. The
review's fix removes it (§10), and reads what holds a session once a session instead of three and six times
(`wallet_past_payable`'s inner rows are materialized). The card's wallet read is one more pass of the historical engine for a student
whose wallet holds money.

The review round was measured on the same kind of copy, with 40 sampled students: seven interleaved rounds, the first build against
the final code, median / p90 in ms.

| Read | First build | Final |
|---|---|---|
| The wallet page | 45.6 / 106.2 | 29.2 / 79.8 |
| The outstanding card, money on the wallet | 47.7 / 134.0 | 46.6 / 130.6 |
| `wallet_past_payable` | 15.9 | 15.5 |
| `wallet_past_payable` + `withdrawal_eligibility_with` + `withdrawal_sources_with` | 26.1 | 22.1 |
| `wallet_past_auto_reach` (new) | — | 0.1 |
| `topup_eligibility` | 4.6 | 4.8 |
| `wallet_past_holders(NULL, 100)`, cold / warm | — | 81 / 1.7 |
| `wallet_past_figures()`, cold / warm | — | 29 / 1.2 |

`GET /me?view=core` is untouched. `withdrawal_eligibility` and `withdrawal_sources` cost an account read each: they are called where
one student acts, never on the page.

## 18. The owner's decisions, and the defaults the University may change

The owner decided on 1 December 2026:

| # | Question | Decision | Who changes it |
|---|---|---|---|
| Q1 | Who applies the money | The student's press, the Bursary's door (the Students Account Officer or the Bursar, one officer, a reason), and **automatically**, for old-portal outstanding fees payments and overpaid school fees, behind a Bursar switch that ships **on** | The Bursar, on Sources & Wallets → Overview (on or off, and which of the two sources) |
| Q2 | Which debt first | The oldest past session first, first semester before second; the current session last; money kept back for the current session never spent on the past. The automatic use keeps the order strictly (it waits on a held oldest session, Q-E); the student's *Apply to all* passes over a session it cannot pay | A migration |
| Q3 | May NELFUND or a grant pay a past session | No: own money only; a loan or a grant pays only the session it was credited for; money of unknown origin never a past session | A migration |

The investigation's defaults, standing until the University says otherwise:

| # | Default | What another answer would take |
|---|---|---|
| Q4 | What is owed for a past session is the historical account's figure, and the wallet refund's arrears test reads it. `position.has_arrears` (registration, the Fees page's arrears line, the clearance gates) is unchanged | Moving the registration gates to the account is a follow-up of its own |
| Q5 | The Bursar's "settled with the Bursary" switch stops the student's press and the automatic use, not the Bursary's door | A migration |
| Q6 | A graduated or refund-only student's past debts are paid from the wallet first, by the student's press or the Bursary's door, and the refund waits for them; only a deceased or merged record is excluded. The automatic use reaches only the students the historical summary keeps (Q-C) | A migration |
| Q7 | The student's own money (old-portal outstanding fees payments, the old e-wallet, overpaid school fees) is refunded once the student's **current** session is paid and nothing is owed on the historical account, whichever session's page asks; old-portal and e-wallet money is counted over every session; a top-up stays with its session | A migration |
| Q8 | A session the account does not assess (before the assessment start, before admission) is paid nothing and blocks no refund | The Bursar's assessment start decides what is owed |
| Q9 | A session under review is refused until the review ends (widened by the review: a correction open, a reload, an old-portal payment on the desk, a payment received twice, §6); a credited OUTSTANDING FEES payment no longer puts a period under review | A migration |
| Q10 | A cash refund of a wallet-paid reference is refused | Allowing it only when every applied entry of the reference is own money would be a migration |

The review's defaults (taken on 1 December 2026, to be confirmed by the University):

| # | Default | What another answer would take |
|---|---|---|
| Q-A | An overpaid excess only the wallet's money covers is refunded in cash only for the natures the Bursar's refund policy allows (`refund_natures`: LOAN, SELF), the reason naming the wallet's payment; one paid with a grant's money (or money of unknown origin) is held, to be decided by hand | The Bursar's refund natures on Sources & Wallets → Overview narrow it (taking LOAN off holds a loan-paid excess too); holding every wallet-paid excess, or refunding a grant's, would be a migration |
| Q-B | No settling period before the automatic use takes an old-portal credit; a credit whose payment has a two-officer swap (or an archive) open is not used (`UNDER_CORRECTION`); a swap after the money was used keeps V710's rule: the wallet owes | A settling period (days after the credit) or a swap that reverses the wallet payment instead would be a migration; the second changes V710's rule |
| Q-C | The automatic use does not reach deferred, suspended or departed holders; their pages and the Bursary's lookup and figures say so (`autoReach`), and the student's press and the Bursary's door still work | Reaching them would be a migration (the holders' list, the tile and the desk's filter would read their accounts live) |
| Q-D | An old-portal OUTSTANDING FEES payment still WAITING, RETURNED or VERIFIED on the legacy desk holds its session (`UNDER_REVIEW`) | A migration |
| Q-E | The automatic use waits on a held oldest session (strictly oldest first); the student's own *Apply to all* may pass over it | Passing over it would be a migration |
| Q-F | Money kept back for the current session is reserved against the whole wallet, on V781's refund and on V795's door alike | A migration |
| Q-G | A payment the gateway or the bank confirms late on a reference the wallet retired is held for the Bursary, which refunds it by hand; no money moves on its own. **Not yet decided by the owner** | Crediting it back to the wallet on its own would be a migration |

## 19. Not in V795

- **The current session's automatic use** (V781's stage 2): the automatic use touches past sessions only; overpaid money is applied to
  the current session's fees by the student's Apply.
- **A wallet "unapply"**: a two-officer reversal of an APPLIED entry with its payment archived. An excess a correction leaves on a session
  the wallet paid is refunded by hand (§12).
- **`position.has_arrears`** still prices past sessions at today's level for the registration gates and the Fees page's arrears line
  (Q4). A student may read arrears there that the account does not hold, or the other way round.
- **A past session's excess read from the historical account** for the Overpaid desk (V781's follow-up; §12).
- **Telling the students who already hold such money, once, that the automatic use is on.** Each payment tells the student; applying
  V795 sends nothing.
- **Codes for two refusals** that reach *Apply to all* uncoded (the screening's "SCHOOL FEES UNAVAILABLE", and a reference amount above
  the balance): they are recorded as `DATABASE_REFUSED` with the database's words.
- **A press that applies less when the job got there first.** A student's press names the amount the page showed; after the job has
  paid part of it, the press is refused `HFA_PAY_AMOUNT` and the page reads itself again (§5.1), rather than applying what is left.
- **`historical_review`'s reading of other payments** still labels an entry session *Payment under review* for a Post-UTME application
  fee; this is older than V795, and the wallet's hold does not copy it (§6).
- **Production's figures.** Which past sessions production assesses, for how much, and whether its online-payment switch is on were not
  seen; until the Bursar states a past session's lines or an assessment, the wallet answers `WALLET_PAST_NOT_ON_ACCOUNT` for it, and
  under Q4 the refund is then open instead.

## 20. Tests

- **`db/check.sql`, block V795** (45 properties; `\set EXPECTED 1076` with V796 on main). It runs on a made-up world: sessions 9793/9794, 9794/9795 and
  the calendar's 9795/9796, fee lines of their own, an assessment start set inside the block, every write undone. The first build's
  properties:
  - (1a–1d) the screenshot before and after, owing less and more than the wallet holds;
  - (2) never more than the account owes, an amount named applied exactly;
  - (3a–3b) the Fund's loan, a grant and unknown money never pay a past session, credited for it they do, and the reading equals what
    the door applies;
  - (4a–4c) a pending refund's money spent by neither door, kept-back overpaid money never on a past session, a wallet that owes gives
    nothing;
  - (5a–5c) the automatic use oldest first, never the old e-wallet, a top-up or a loan, one session a call, waiting on a held oldest
    session while the student's press pays a newer one;
  - (6) the routing both ways;
  - (7) each review block, and the payment once it ends;
  - (8) a payment on its way: a checkout 10 minutes, 75 minutes and a day and an hour old while the sweep asks, two hours old within
    the hanging desk's hours, a claim, a notification; and the cases that no longer stop it;
  - (9) the Bursar's online switch;
  - (10) the readers: the ledger, the cash flow, the statement, the receipt, the correction refusals;
  - (11) money never counted twice;
  - (12) the refund's arrears are the whole account's, on the debt's own page too;
  - (13) a deceased and a merged record refused, a graduate's debt paid;
  - (14) the policy and the reconciliation desk's reading;
  - (15) every set-based function without JIT;
  - (16) a gateway payment of a past session worded from the account.

  The review added:
  - (17a–17c) the refund refused from every page, the made-up session, after the automatic use, and for a graduate's award session, at
    request and approval;
  - (18a–18b) the summary kept fresh in both orders of credit and fee lines, and worked out again after a payment;
  - (19a–19c) a late confirmation held for the Bursary, a reference drawn under the overpay lock and a stale one, the current session's
    Apply waiting;
  - (20a–20c) a correction open, the reload and an old-portal payment on the desk holding the session;
  - (21) a swap before and after the automatic use;
  - (22) an overpayment the wallet paid, from a loan and from a grant;
  - (23a–23c) the top-up's shortfall, kept-back money reserved against the whole wallet, unknown money between sessions;
  - (24a–24b) the refund's words and the job's reach;
  - (25) the page's one read.

  Deliberately broken copies of the new and restated functions were each caught: 72 for the first build, and 57 for the review round.
  For the review round, 56 were caught by check.sql; the swap without its wallet lock was caught on two real sessions, since check.sql
  cannot interleave. Proved on a fresh database migrated with `db/migrate.sh` (a second run applies nothing): `verify.sql` green, 1,053
  properties holding, the demo twice green. A JIT run of the whole check found no V795 plan above the cost limit without `jit = off`.
- **Races** on two real sessions: §14.
- **`WalletPastFeesIT`** (14 tests, over HTTP on a fresh database). The first build's five:
  - the screenshot's student pays the past session from the old portal's money, and the remainder is refundable from the current page;
  - a gated student pays from the wallet, and the current session is routed to its own door;
  - the Students Account Officer applies with a reason, and the online switch stops only the student;
  - two presses, the Bursary's door and the job at one instant pay the session once;
  - the automatic use pays the oldest session first, only while the switch is on.

  The review's nine:
  - the refund waits on the whole account whatever the page, and again at approval;
  - the current session's Apply says what it may apply, and a payment on its way stops it;
  - a graduate's award session is paid among the past sessions;
  - an empty wallet is not told its money cannot pay, and the automatic use says whom it reaches;
  - a stale reference is neither offered nor paid;
  - a payment arriving after the wallet paid is held for the Bursary;
  - the reload is marked complete by the Bursar;
  - *Apply to all* never answers an error after a session is paid;
  - the job pays one session a transaction, so a collections import passes it.

  Run against the API as it was before the review, every new or adapted case fails. The whole suite on a fresh database is green: unit
  117 of 117, integration 570 of 570 in 267 classes.
- **Frontend:** `lib/wallet-past.test.ts` (38 tests) and `lib/legacy-reconciliation.test.ts` (1). Run against the screens' rules before
  the review, each test of a review fix fails. `npm test` 1,118 passing, `tsc` and `eslint` clean, the webpack build green.
