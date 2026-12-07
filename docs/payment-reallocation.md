# Payment reallocation and correction (V649)

A verified payment that was applied to the wrong purpose, session or semester is moved to the obligation it was meant for. It is a
controlled, audited correction. It is not a refund, not a new payment and not a gateway reversal, and it is never a way to type in
a balance.

The University's example: a student meant to pay school fees and paid under Inter-Departmental Transfer. The payment is verified.
The Bursary moves it to the student's school fees, and if it is less than the fee, the student pays only what is left.

## How the finance engine reads a payment

The portal keeps no stored invoice. Each obligation is read live, and each counts the confirmed payments of its purpose and session:

| Obligation | Fee | What counts towards it |
|---|---|---|
| School fees | the fee lines for the student's level and programme in the session (`finance.position`, `finance.charges`) | confirmed payments `School fees…` of the session |
| GST fee | the Bursar's statement (`finance.gst_entitlement`) | confirmed payments `GST fee …` of the session |
| Deferment application fee | `people.deferment_setting.fee` | a confirmed `people.deferment_fee` linked to the payment |
| SIWES registration fee (V809) | the fee the Bursary published for the session (`finance.siwes_fee_for`) | the one confirmed `SIWES registration fee…` payment of the session that stands (`finance.siwes_standing`) |

Every other purpose has no account: the payment is counted under it by its label, in the receipts, the reports and the ledger, and
nothing in the portal is owed on it (V809, below).

So a payment counts towards an obligation by its purpose and its session. A correction changes those two on the payment, and
nothing else, and only inside an approved correction that keeps the payment as it stood.

## What changes and what does not

Never changed: the payment reference, the amount, the student, the channel and gateway record (`finance.paydirect_inbox`, gateway
logs), the dates it was generated and confirmed, the receipt number. No payment is deleted, none is created, nothing is refunded and
no balance is typed in.

Changed, inside the correction only: `finance.payment_reference.purpose` and `.session` — what the payment counts towards. The label
is the one every reader of the destination counts: `School fees 2026/2027 · first semester`, `GST fee 2026/2027`, `Deferment
application fee`. Since V809 the correction also writes down, in its own `before_state`, the few links that count a payment whatever
its label says and that it sets aside (an inter-departmental transfer's link), puts
them back when it is reversed, and holds a payment put on the Summer Semester as the student's open Summer credit (below).

The ledger keeps its original journal. Where the payment is posted, a reclassification journal (`source_type` `REALLOCATION`,
`source_ref` the correction's reference) debits the income account it was booked to and credits the one it belongs to, each line
with its session. It has no bank line, so the bank and the University's money received are the same before and after: the
correction is never counted as new revenue. A payment not yet on the ledger is posted later by the sync under its corrected purpose.

## Destinations

`finance.reallocation_destinations()` lists the University's payment purposes (`finance.payment_purpose`, V409), each with whether a
payment may be moved onto it:

- **School fees** — any amount. The balance after is the fee less everything paid, this payment included; it is paid through the
  student's normal payment page. A surplus is not absorbed.
- **GST fee** — paid in one. The payment must cover what is left of the fee, the fee must be stated, and the GST fee must be owed
  by the student or shown to them (V643). The GST engine entitles on any GST payment, so a partial move is refused rather than
  granting the entitlement early.
- **Deferment application fee** — paid in one. The payment must cover the fee, the student must be eligible to defer, and they must
  not hold a paid, unused deferment fee already. The deferment door then opens as it does after a normal payment.
- **SIWES registration fee** (V809) — paid in one, one payment for the session (the fee covers every SIWES course of it). The
  Bursary must have published the fee (`REALLOC_SIWES_NOT_STATED`), no SIWES payment may already stand for the session
  (`REALLOC_SIWES_PAID`), and the payment must cover the fee (`REALLOC_SIWES_SHORT`). The payment comes to stand exactly as one the
  student paid on the SIWES page does: the triggers that follow a payment's label link it to a registered SIWES course held unpaid.
- **Identity card replacement fee** (V809) — the card's reader counts any payment of its label, so the Bursary must have stated the
  fee (`REALLOC_ID_CARD_NOT_STATED`) and the payment must cover it (`REALLOC_ID_CARD_SHORT`); one payment pays one card, so a payment
  a card was printed on is never moved on (`REALLOC_LINKED`).
- **Every other purpose but the wallet top-up** (V809) — see *Every purpose a destination* below.

The level is the student's own level in the destination session (`people.level_in`). It is shown, never chosen from a list: a
level that is wrong in the session is put right on the level desk. The faculty, department and programme are the student's own.

## Eligibility (`finance.payment_reallocation_check`)

Refusals, each with its code:

- not on record (`REALLOC_NOT_FOUND`); not confirmed — pending, failed or expired (`REALLOC_NOT_VERIFIED`)
- a refund stands against it (`REALLOC_REFUNDED`); Interswitch reported it reversed (`REALLOC_REVERSED`)
- from or into a wallet (`REALLOC_WALLET`); a gateway test (`REALLOC_NOT_A_FEE`)
- tied to something that stands (`REALLOC_LINKED`): an old-portal outstanding payment credited to the wallet, the SIWES fee of a
  SIWES course that stands registered, a SIWES or Summer credit the Bursar settled, Summer courses the payment has paid, a hostel
  bed or transcript request the payment paid (a payment whose hostel or transcript label a correction put on is no request's), a
  replacement identity card printed on it, a transfer already completed (`EFFECTED`, or an old-portal payment `USED`: a completed
  transfer keeps what paid for it, V727); a carried-forward overpayment record is not money received (`REALLOC_CARRIED`).
  V809: an old-portal GST reconciliation, a GST payment the Bursary decided, the fee of a deferment request, an old-portal
  transfer payment and the fee of an inter-departmental transfer application that has not been completed are no longer refused:
  the check tells the officer (below)
- an open swap or correction of it (`REALLOC_OPEN`); already corrected (`REALLOC_ALREADY` — a further correction is a reversal)
- the student's record merged (`REALLOC_STUDENT_MERGED`)
- the destination: an unknown purpose (`REALLOC_PURPOSE_UNKNOWN`), the wallet top-up or a purpose with no label yet (`REALLOC_PURPOSE_UNSUPPORTED`), a session not on
  the calendar or a semester it does not have (`REALLOC_SESSION_UNKNOWN`, `REALLOC_SEMESTER_UNKNOWN`), the same as now
  (`REALLOC_SAME`), no school fees stated (`REALLOC_FEES_NOT_STATED`), the GST and deferment rules above (`REALLOC_GST_…`,
  `REALLOC_DEFERMENT_…`), an overpayment decision the payment leaving the session's school fees would uncover
  (`REALLOC_OVERPAYMENT_DECISION`; V781: less than is decided or requested would remain above the charge, see below), the SIWES
  and identity card rules above (`REALLOC_SIWES_…`, `REALLOC_ID_CARD_…`)

A payment credited to the wrong student goes through the payment swap (V527), not here.

## The workflow

1. **Initiate** (`finance.initiate_payment_reallocation`) — the Students Account Officer or the Bursar: the payment, the
   destination, what was wrong (wrong purpose, session, semester or level, an old-portal migration, a reconciliation, other), a
   reason of twenty characters or more, the evidence and the confirmation. It waits as `PENDING_APPROVAL`, the destination's fee,
   what was paid towards it, the balance and any surplus recorded.
2. **Decide** (`finance.decide_payment_reallocation`) — a Bursar officer other than the initiator:
   - **Return** for correction (with a note): `RETURNED`; the initiator or the Bursar changes and sends it again
     (`finance.resubmit_payment_reallocation`), or cancels it.
   - **Reject** (with a reason): `REJECTED`; nothing changes.
   - **Approve** (with the confirmation): executed in the same transaction. The correction and the payment are locked and every
     check is made again; the payment's purpose and session change; a deferment fee is given or set aside; the ledger is
     reclassified; both obligations and the student's money received are read before and after and reconciled (received
     unchanged, the source down and the destination up by exactly the amount) — or `REALLOC_RECONCILIATION` rolls everything back.
     A check that no longer holds marks it `FAILED` and changes nothing.
3. **Cancel** (`finance.cancel_payment_reallocation`) — the initiator or the Bursar, while it is open.
4. **Reverse** — a completed correction is never edited. The Bursar initiates a reversal (kind `REVERSAL`) that puts the payment
   back on the purpose and session it carried; another Bursar officer decides it; the original is then `REVERSED`.

Idempotency: the correction row is locked while it is decided, a decided one refuses a second decision (`REALLOC_DECIDED`), and two
partial unique indexes allow one open correction and one completed correction per payment, even when two requests race.

Separation of duties is enforced in the database: the initiator never decides (`REALLOC_SAME_OFFICER`), and the Students Account
Officer never decides (`REALLOC_OFFICE`).

## Permissions

The portal has no permission table; each endpoint names its offices and the database checks again.

| The brief's permission | Who |
|---|---|
| VIEW_PAYMENT_REALLOCATION, VIEW_PAYMENT_REALLOCATION_HISTORY | Bursar, Students Account Officer, Internal Audit, Deputy Audit, super |
| INITIATE, EDIT (a returned one), CANCEL, EXPORT | Bursar, Students Account Officer |
| REVIEW, APPROVE, EXECUTE (one act), RETURN, REJECT, REVERSE | Bursar — another officer than the initiator |

## Follow-ups (flags)

- `BALANCE_TO_PAY` — a balance is left; the student pays it on the normal payment page.
- `DESTINATION_OVERPAID` — a surplus; carried forward or refunded on the Bursary's own overpayment and refund screens (Refunds &
  Credits).
- `SOURCE_REGISTRATION_UNCLEARED` — the session the payment left has a course registration its school fees no longer clear.
- `SOURCE_GST_UNPAID` — the session the payment left owes the GST fee and no longer has it paid.
- V809, from what the check told the officer: `LINKED_GST_RECONCILED`, `LINKED_GST_DECIDED`, `LINKED_DEFERMENT_REQUEST`,
  `LINKED_TRANSFER` (what the payment stood behind), `TRANSFER_LINK_SET_ASIDE` (the transfer link the correction set aside),
  `DESTINATION_NO_RECORD` and `DESTINATION_SUMMER_CREDIT` (what the destination does or does not create).

## Records

| Table | What it holds |
|---|---|
| `finance.payment_reallocation` | `REA/<year>/<number>`, UUID key: the payment as it stood, the student and where they sit, the original and the destination (purpose, code, session, semester, level), the destination's fee, paid before, balance after, surplus, what was wrong and why, the evidence, who initiated, returned and decided it and when, the accounts before and after, the ledger journal, the flags, the failure. On the audit spine. |
| `finance.payment_reallocation_evidence` | Supporting files (PDF, JPEG, PNG, 5 MB), in the file store where there is one. |
| `finance.payment_reallocation_event` | The timeline, written once: initiated, resubmitted, returned, evidence added, approved, rejected, cancelled, execution started, allocation removed, allocation created, ledger reclassified, completed, failed, reversed — each with the actor, office and source IP. |

The old-portal reset (V499, V631) keeps a payment under a correction, so reloading the export neither undoes nor doubles it.

## Notices

`FEE_PAYMENT_PURPOSE_CORRECTED`, through the notice engine (`platform.tell_student`), once the correction has completed: the
reference, the amount, where it was applied, where it now counts, the correction's number and the balance.

## API (`/api/v1/finance/payment-reallocations`, `PaymentReallocationController`)

| Method and path | Who | What |
|---|---|---|
| `GET /destinations` | readers | The purposes, each supported or not (every one but the wallet top-up, V809), and how it counts |
| `GET /payments?q=&session=&purpose=&status=&from=&to=&amount=` | initiators | A student's payments by reference, receipt, old-portal number, matriculation, JAMB, admission or application number, the record's id or name; thirty at most, newest first, each with whether it may be corrected |
| `GET /periods?payment=` | initiators | The calendar's sessions with the student's level in each, the semesters and whether school fees are stated |
| `GET /check?payment=&purpose=&session=&semester=` | initiators | The check, with the student, the obligation left and the one met, `warnings` (V809: what the payment stood behind and what the destination does not do) and `ledger` (whether a journal will be posted: `posted`, `from`, `to`, `moves`) |
| `POST /` | initiators | Initiate |
| `POST /{id}/resubmit` | initiators | Change and send again one returned |
| `POST /{id}/evidence`, `GET /{id}/evidence/{file}` | initiators, readers | Supporting files |
| `POST /{id}/decide` | Bursar | `decision` (`APPROVE`, `RETURN`, `REJECT`), `note`, `confirmed` |
| `POST /{id}/cancel` | initiators | `reason` |
| `POST /{id}/reverse` | Bursar | `reason`, `confirmed` |
| `GET /{id}` | readers | The correction, the student, both obligations now, `refusalsNow` and `warningsNow` while it is open, the timeline, the evidence and the payment's history of corrections and swaps |
| `GET /` | readers | The list by status, search, session, purpose, faculty, department, programme, level and dates, newest first, with counts; `all=true` for export |

The student record (`GET /api/v1/finance/payment-swaps/of/{student}`) and the student's own corrections
(`GET /api/v1/me/payment-corrections`) list completed corrections beside swaps (direction `PURPOSE`). The receipt
(`GET /api/v1/me/fees/receipts/{reference}`) carries the correction standing on the payment.

## Screens

- **Payment Reallocation & Correction** (`/finance/payment-reallocations`, route `t/paymentrealloc`), on the Bursar's and the
  Students Account Officer's menus beside School Fees Payment Swaps, and Internal Audit's and Deputy Audit's: the figures by
  status, the filters, the list newest first, Excel and PDF (S/N first). **New correction**: find the payment; change the payment
  purpose or correct the academic period; the session with the student's level; the semester; **Calculate** (the fee, already
  paid, the amount reallocated, the balance to pay or the surplus, and the obligation the payment leaves); what was wrong, the
  reason, the evidence and files; **Preview correction** with the confirmation; **Submit for approval**. Where the check has
  something to say that does not refuse the correction, a note — *Read before you submit* — says it above the reason (and
  *Read before you decide* on the open correction), and the preview says whether the ledger will move the income and between which
  accounts; for a purpose the engine keeps no account of, the card says so instead of showing a fee and a balance. A correction opens
  with everything above and the officer's actions; the flags that only record what was left or set aside read *Recorded with this
  correction*, the others *To follow up*.
- The student's fees page and the student record say when a payment was corrected; the receipt says it was corrected and that it
  is the same payment.

## Tests

- `check.sql` V649: the balance read with what was already paid; refusals (same, pending, refunded, the wallet top-up as a destination, unknown session,
  GST short, deferment short, a meaningless reason, no confirmation, open twice); separation of duties; return and resubmit;
  execution (the payment unchanged but for its purpose and session, the money received unchanged, the ledger reclassified with no
  bank line, the timeline); never twice; reversal; the next session; the deferment fee; the GST fee entitling only once executed;
  a rejection changing nothing.
- `PaymentReallocationIT`, at the API: the search, the sessions, the check, the refusals by office and reason, evidence, the
  initiator and the Students Account Officer refused a decision, two Bursar officers approving at once executing it once, the
  payment unchanged but for its purpose and session, the notice, the student's own fees page and receipt, the student's own
  corrections and another student's none, never twice, and the balance paid through the normal payment page.
- `check.sql` V809 (nine properties, each tried against deliberately broken copies of the migration): every purpose with a label but
  the wallet top-up a destination, a purpose with none not offered, and every label read back as its purpose; the SIWES fee (short,
  not published, accepted and standing, a second refused, the second SIWES payment of a session leaving the fee as paid as it was,
  reversed); a GST payment the Bursary decided and one reconciled on the old portal moved to SIWES; an inter-departmental transfer
  payment of an application that stands (and the old-portal list's row, awaiting its application too) moved with its link set aside
  and put back by the reversal; a completed transfer refused, a withdrawn one's link set aside, a transfer fee that only changes
  session keeping its link, an old-portal one set aside whatever it becomes; the fee of a deferment request already made and of one
  only opened (a draft: it can still be submitted); a hostel destination and its reversal beside a hostel payment of the portal and a carried-forward credit still
  refused; the Summer credit in the session it is put on (moved between Summer sessions, taken back and put on another); the
  identity card fee (not stated, short, counted, a card printed) and the examination fee with the ledger told before and posted
  after.
- `lib/payment-reallocations.test.ts`.

## Overpayment decisions (V781)

The refusal `REALLOC_OVERPAYMENT_DECISION` is arithmetic now, not the mere presence of a decision
(`finance.overpayment_decisions_covered`). A payment is refused its move **out of** a session's school fees only when, without it,
less would remain above the charge than is decided or requested there; a decided student's later duplicate can be moved. Money
arriving **into** a decided student's session is no longer refused: it is "a decided student pays again", listed again on the
Overpaid school fees desk for the new amount (`docs/overpaid-school-fees.md`). A reallocation from or into the session while it is
pending or returned holds the student's excess (`OPEN_CORRECTION`).

## Every purpose a destination, and the payments something stands on (V809)

The University's word of 7 December 2026: "allow bursar to change any payment … from gst to siwes, from inter-department transfer to
another purpose, from deferment to another purpose, activate all the options for them to be changing it". Until V809 only school
fees, the GST fee and the deferment fee were destinations, and a payment something else stood on was refused.

**Destinations.** Every purpose of the catalogue that has a label is a destination but the wallet top-up (the wallet is credited by
its own ledger entry, which no correction writes; a payment of the wallet is refused as a source, too). A purpose the Bursary adds
later has no label until a migration gives it one (`finance.reallocation_purpose_text`), so it is not offered. Three kinds, said by
the screen:

1. *The engine keeps an account* — school fees, the GST fee, the deferment fee and the SIWES fee: the fee, what is paid towards it,
   the balance or the surplus, and the rules above.
2. *Held, or counted by its label* — the Summer Semester: the payment is held as the student's open Summer credit **in the session
   it is put on** (as a Summer payment confirmed with no charge to pay is: a payment moved from one Summer session to another, or
   put on the Summer, taken back and put on another, is held in the new session and its old credit is settled as moved), which the
   Bursary refunds on the Summer credits desk or moves — it does **not** pay a Summer course by itself (only a decision's credit
   does, V796), and the screen says so. The identity card replacement fee counts at once, as the card's reader reads it.
3. *A classification* — every other purpose (the application, admission checking, acceptance, screening, late school, course
   registration, late registration, examination, EPS, certificate, convocation, hostel, transcript, library, transfer and change of
   programme fees, and Other): the payment is counted under it in the receipts and the reports, and the dialog says the engine
   keeps no account of what is owed on it. Where the purpose keeps a record of its own (a hostel booking, a transcript request, a
   library fine, a transfer application) the check warns, and the correction's flags say, that no such record is created or
   settled by a correction: the office that keeps it finishes it there.

Each purpose has the label the portal's doors write for it where there is one (`SIWES registration fee 2026/2027`, `Summer semester
fees, 2026/2027`, `Identity card replacement fee`, `Hostel accommodation 2026/2027`), else the catalogue's name and the session
(`Examination fee 2026/2027`). The reports read a label back as its purpose by `finance.payment_category` (the table): V809 gives a
label rule to the application, admission checking and acceptance fees (they were read by kind only) and a category to the
screening, late school fees, course registration, examination, hostel application and change of programme fees — a label that
begins with the name and then a space or the end, so no label on record changes category (checked on the live-shaped copy, 264,288
payments; the table's change makes the reports' memo of labels again, eight seconds on that copy, once for each of the two
statements).

**Payments something stands on.** The check no longer refuses (and now *tells*, in `warnings`, kept in the correction's flags):

| What the payment stood behind | What the correction does |
|---|---|
| an old-portal GST payment reconciled; a GST payment the Bursary decided on the review | nothing: the GST readers count a payment by its label alone, so the reconciliation and the decision are left as they stand and are read again if the payment is moved back |
| the fee of a deferment request already made, or only opened (a draft) | nothing: the request keeps its record of the fee, and a draft can still be submitted on it. Setting the fee aside would strand the student — a draft is submitted only on a confirmed fee, nothing relinks it to another, and the one-request rule blocks a new one — so the Bursar is told, and decides |
| an old-portal transfer payment, or the fee of an inter-departmental transfer application that has not been completed (applied, recommended, approved, withdrawn, declined …) | the transfer counts a payment by its link whatever the label says, so the link is set aside: the `people.transfer_payment` row is deleted and the old-portal list's row reads `NOT_COUNTED`; both are kept in the correction (`before_state.detached`) and a reversal puts them back. The application's fee reads unpaid until it is paid again. A transfer fee that only changes session keeps its link (and the check says nothing of it); an old-portal one is set aside whatever it becomes, because the old-portal reconciler would drop it at its next run |

Still refused, because the money is spent or something stands on the payment that no label can free: refunded, reversed, wallet,
gateway test, merged student, archived, unverified, an open swap or correction; an old-portal outstanding payment already credited
to the wallet; the SIWES fee of a SIWES course that stands registered; a SIWES or Summer credit the Bursar settled; Summer courses
a payment has paid; a bank check open on a SIWES payment; a hostel bed or transcript request the payment paid; **a transfer already
completed** (V727: a completed transfer keeps what paid for it); **a replacement identity card printed on the payment**; **a
carried-forward overpayment record** (`REALLOC_CARRIED`, not money received; as the archive desk reads it).

The ledger follows the label, as for every payment (`finance.payment_category(text)`, unchanged): a correction between two labels
the ledger books to one income account (the GST fee and the SIWES fee, both 4090) posts no journal and leaves the original journal's
narration on the old label; a purpose the function reads differently from the catalogue's `gl_account` (a hostel application fee is
read as an application fee, an admission checking fee as Other, as the old portal's payments of those names always were) is booked
where the function says. The check says before the correction is made whether a journal will be posted (`ledger`).

**Left as it is, and said.** A transfer application keeps its `fee_reference` after the link is set aside, so the transfer list still
shows the fee reference and the archive desk still refuses the payment while the application stands. A payment that leaves school
fees by a correction does not mark the student's historical summary stale (as for the GST and deferment fees since V649). The card's
printer (`credentials.id_card_replacement_take`) reads the payment without locking it: a print that had already chosen the payment
when the correction was approved can still consume it.

Concurrency: a correction onto or off the SIWES fee takes the student's SIWES locks in the order of the sessions' names (so two
opposite corrections of one student cannot wait on each other), then the payment's own (V762), before the payment's row; a correction
of a payment with a transfer link takes the student's old-portal transfers lock first, as the old-portal reconciler does (V727); the
reconciliation checks that the payment stands as a SIWES payment, or that the Summer credit exists in the destination session, or the
whole correction is rolled back.
