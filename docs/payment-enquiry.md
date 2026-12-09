# Payment enquiry and outstanding payments (V811)

The Finance Controller of the College queries, analyses and reports every payment of the College's faculties; the Bursar, the Students
Account Officer, Internal Audit and the Deputy Director of Audit do the same over the University, and (V815) a Faculty Financial
Controller over the faculty its grant names. Two screens:

- **Payment enquiry** (`/finance/enquiry`, menu *Finance → Payment enquiry*): every payment the filters match, the figures, the charts,
  each payment's detail, and Excel and PDF exports.
- **Outstanding payments** (`/finance/enquiry/outstanding`, menu *Finance → Outstanding payments*): for a category that keeps an
  obligation, what each payer is expected to pay, what is verified as paid, and the balance.

Internal Audit reads who used them on *Export log → Payment enquiry access* (`/audit/exports?tab=enquiry`).

Nothing on either screen writes a payment, a reference, a refund or a reversal.

## Who may read, and the scope

| Office | Reads |
|---|---|
| Finance Controller (`financecontroller`) | The faculties of the College its grant names (scope kind `college`; the College of Health Sciences when the grant names none). The API forces the faculty set (`OfficeScope.actingCollegeFaculties`); a faculty, department, programme or MBBS cohort of another faculty is refused (`SCOPE_COLLEGE`, 422). |
| Faculty Financial Controller (`facultyfinance`, V815) | The one faculty its grant names (scope kind `faculty`; a grant with no faculty is refused when it is made). The API forces the faculty (`OfficeScope.bound`); another faculty, department or programme is refused (`SCOPE_FACULTY`, 422), as is a cohort of another faculty. A grant that names no live faculty reads nothing (the screen says so); there is no fall-back to a staff record. |
| Bursar, Students Account Officer, Internal Audit, Deputy Director of Audit | The University. With no session, no dates and no reference, receipt or number asked, the University's current session is read (`policy.university_current_session()`), and the screen says so. A Students Account Officer to whom the Bursar has assigned categories (V815) reads those categories only, here and on Outstanding payments (`SCOPE_CATEGORY`, 422, for another; a payment's detail in another category is refused, 403). None assigned reads every category. |

Every other office is refused (403). **V815: the Super Administrator is no longer a reader** (the bypass is closed: `OFFICE_super` is not in
`PaymentEnquiryController.READERS`, and the super menu no longer lists the two screens); super keeps reading the access log, without the
search terms of the people searched for. **The acting office decides** (V815): every endpoint refuses unless the office the request acts as
(`X-Active-Office`, else the token's first office) is one of the reader offices (`IncomeAccess.READER_OFFICES`: bursar, studentaccounts,
financecontroller, facultyfinance, audit, deputyaudit) — a token that carries a finance office and ICT, acting as ICT, reads nothing and is
not bound to the College. One Java class builds the filters for every endpoint (`EnquiryFilters`): the rows, the figures, the
outstanding enquiry, the detail, the exports and the option lists. Every response carries `applied`, the filters as the API bounded them
(the College's faculties, or the faculty of a Faculty Financial Controller, included); the exports print their heading from it. The
screens word the scope from the office (`options.scope.label`: the College's faculties, the faculty's name, or the University).

**A payment's detail** reads the payer's faculty first (`finance.enquiry_payer`). A College office is refused a payment of another
faculty, of an applicant to another faculty's programme, of a JUPEB candidate or of a postgraduate applicant with no programme (any payer
whose faculty the portal does not know), before the student's own reach is checked (`StudentReach`).

## What it reads

`finance.enquiry_base` reads the five payers as `reporting.payments` does — students (`finance.payment_reference`, at the student's
programme), applicants (`admissions.fee_reference`, the programme by its name), postgraduate applicants, JUPEB candidates and
inter-university transfer applicants. **An archived payment never appears** (V670). Categories are the Bursary's configured
`finance.payment_category` (through `finance.category_memo`), never a list in the code. The semester of a student's payment is
`finance.purpose_semester(purpose)`; a JUPEB payment keeps its own. The level is the student's level as at the payment's session:
`people.enrolment` for the student and session, else `reporting.level_in_session` as the view reads it.

Every page and export of one enquiry reads the set **as it stood when its first page was read** (the `asOf` the first page returns): a
reference generated afterwards is not in it, and a payment confirmed afterwards reads unconfirmed. Pages are read by keyset on the sort
key (the payment date — confirmed, else generated — or the amount) and the payment id, so a row is never read twice or skipped.

## The status of a payment

One function decides it for the enquiry and for the Master report (`finance.enquiry_status`; the Master report's
`reporting.master_payments` maps it to its own five words with `finance.enquiry_master_status`):

| Status | Words on screen | Rule |
|---|---|---|
| `REVERSED` | Reversed | (a) an applicant fee the Bursary reversed (V420, `admissions.fee_reversal`: the amount and the confirmation reversed are the reversal's), or (b) a confirmed payment whose PAYDirect reversal (`finance.paydirect_inbox.is_reversal`) carries the Payment Log Id of the **SETTLED** gateway event of that very payment (`finance.log_id_key`) — a reversal of a reference never confirmed reverses nothing, and a reversal of a second payment on the same reference (an `ALREADY_SETTLED` event) does not reverse the first. If the Bursary resolves the reversal's gateway event deciding that the payment stands, the payment is not read as reversed. V813: the decision is recorded as the event is resolved (*Payment gateways* or *Hanging payments* → Resolve on a PAYDirect reversal asks "Does the payment stand?" — STANDS or REVERSED; `finance.gateway_event.payment_stands`), never read from the words; a resolution recorded before V813 (none on the live-shaped copy) is read by the phrase *"the payment stands"* alone. `finance.enquiry_reversals` decides it. |
| `REFUNDED` | Refunded | confirmed, and the refunds **paid** against it (`finance.refund.source_reference`, state `PAID`) reach its amount |
| `PART_REFUNDED` | Part refunded | confirmed, refunds paid but below its amount (counts as successful) |
| `SUCCESSFUL` | Successful | confirmed, not archived |
| `PENDING` | Pending | not confirmed, its reference not expired — a reference, not money |
| `EXPIRED` | Expired unpaid | not confirmed, expired — never "failed money" |
| `SUPERSEDED` | Superseded | an expired reference the payer replaced by a later confirmed reference of the same purpose and session; left out of every count and (V813) of the results unless the Status filter asks for it or the reference is asked for by name (a payment's detail, a search by its reference) |

Gateway failures (`finance.gateway_event` outcomes `NOT_SUCCESSFUL`, `GATEWAY_ERROR` and the rest) appear in the payment's detail, never
as an amount on a card.

**The gateway of a row** (`finance.enquiry_gateway`): the gateway of its latest `SETTLED` or `ALREADY_SETTLED` event when confirmed,
else of the latest checkout opened on the reference (`finance.gateway_attempt`), else a bucket from its channel — `LEGACY` (the old
portal), `MANUAL/BANK` (a hand or bank confirmation), `WALLET`, `CARRIED`. The filter offers exactly those values.

## Every figure

| Card | Definition |
|---|---|
| Total received | Σ amount of rows that are money received (`finance.enquiry_received`): confirmed and not reversed (successful, part refunded or refunded), of a category whose `revenue` is true (never the Bursary's `GATEWAY_TEST`), and channel neither `CARRIED` (an overpayment carried from an earlier session, V781 — no new money) nor `NELFUND wallet` (money already received as a wallet top-up, spent, V795). A wallet top-up is money received. V813: a fee the old portal's E-Wallet paid (an imported `Legacy` row whose note gives the method E-Wallet) is received only beyond what the wallet held on file before it, read as the old wallet desk reads it (V736: in date order, a day's top-ups before that day's payments, a top-up whose day is not known first, and a payment beyond what the wallet held taking nothing of a later top-up) (`finance.enquiry_legacy_wallet_covered`); the covered part is wallet money. |
| Net received | Total received − the refunds paid against those rows (each up to the row's amount) − (V813) the refunds paid that name no source payment |
| Successful | count of confirmed rows not reversed |
| Pending | count of pending rows |
| Expired unpaid | count of expired rows (superseded ones left out) |
| Refunded | Σ least(refunds paid, amount) over rows that are not reversed; V813: the refunds paid that name no source payment (an overpayment no single payment covers, V781), for the students in scope and the dates or session asked, are shown on the card apart. V815: with an `item` asked for, those refunds (and the funders' credits below) are not shown — they belong to no item — so an enquiry opened from a line of the income report shows that line's own figures |
| Reversed | Σ amount over reversed rows |
| Students who paid | distinct students with money received; applicants who paid are counted apart |
| Students yet to pay | only when **one** category that keeps an obligation is chosen: that category's NOT_PAID + PART_PAID payers in scope (pending apart), linked to Outstanding payments. Otherwise the card says why it cannot be counted. |
| Settled from the wallet · carried from an earlier session | Σ amount of confirmed rows of those channels, and (V813) the covered part of the old portal's E-Wallet fees — shown, never added to received |
| Credited by funders (V813) | Σ of the funders' credits (NELFUND, a sponsor: a funding source of nature LOAN or GRANT) into the wallets of the students in scope — the fees they settle read no money received, so the money is shown here. V815: not shown while an `item` is asked for (see Refunded) |

Every breakdown — by month (Lagos), department, programme, level, category, MBBS cohort (the cohort the student is in now,
`college.batch_member`), status (successful and failed) and session — is worked out in the same pass (`finance.enquiry_summary`), and a
click on a bar or a slice sets that filter. **The Other category** is broken down by the payments' own labels.

## Outstanding payments

`finance.outstanding_enquiry(category, session, semester, filters)` — one row a payer in scope, with expected, paid (verified: confirmed,
not archived), balance and a status. **NOT_STATED and NO_CHARGE are decided before PAID**: nothing is read as paid because nothing is due.

| Status | Meaning |
|---|---|
| NOT_STATED | the fee is not stated: nobody owes or has paid by it |
| NO_CHARGE | nothing is charged (not required; a fee of 0) |
| PAID | paid in full |
| PART_PAID | part paid; *pending* when a reference for it is open too |
| PENDING | nothing paid yet, a reference open and unexpired — a payment may be on its way; never counted as not paid |
| NOT_PAID | nothing paid, no reference open |

| Category | Read from |
|---|---|
| School fees | ACTIVE and PROBATION students, and ADMITTED students whose entry session is the session (the School Fees Report's population). Each student is read in **their own current session** (`people.student_current_session` — an MBBS student may stand a session behind); a session asked keeps the students whose own session it is. Payable and paid as `finance.session_positions` reads them (the Fee Report), by the scoped readers `finance.fee_profiles_of`, `fee_sums_of`, `session_payments_of`, with `finance.fee_stated` once a fee profile. **Refunds are not netted**, as the Fee Report reads it. A past session is not this engine's: the Historical Fees account reads it (V720). |
| GST (EPS) | the kept GST/EPS population (`finance.gst_population_kept_of`), worked out first by the API (`GstPopulationKeeper`); the screen shows when, and that a payment of the last minutes may still read unpaid. One GST/EPS fee. |
| SIWES | the students SIWES binds (`registration.siwes_roster`) and those holding a SIWES course unpaid (`registration.siwes_entries_unpaid`), against the published SIWES fee |
| Summer Semester | the Summer charges (`registration.summer_charge`, DUE or PAID); a DUE charge with an open reference (`summer_reference_charge`) is pending |
| Acceptance | released offers (`admissions.acceptance_fee_monitor`) — applicants: faculty, department, programme and search only |
| Transfer | inter-departmental transfer applications (`people.transfer_fee_monitor`); refunds netted; an old-portal payment still awaiting its application is a credit, not an obligation, and is left out |
| Hostel | the session's hostel allocations; a HELD allocation within its hold is pending |

Every other category — deferment, transcript, identity card, convocation, library fine, wallet top-up, the transfer application and the
rest — is **payments only**: no expected obligation is kept, so who is yet to pay cannot be counted. The screen lists them.

## Exports

Excel and PDF are built in the browser from the API's pages, through the portal's branded exports (crest, the University's heading, a
serial, the export log of V523):

- the first page of an export asks `export=XLSX` or `export=PDF`; the API counts the matching rows first and **refuses** an Excel above
  50,000 rows or a PDF above 5,000 (`ENQUIRY_EXPORT_TOO_LARGE`: "N payments match; narrow the filters to … or fewer") — never a part;
- it returns an export id; the later pages carry it, the first page's `asOf` and the last row read, so the export holds exactly the rows
  the first page counted (the screen checks the count and saves nothing if it differs). V813: a later page must continue the person's
  own recorded first page — the export id for an export, the `queryId` the first page of a query returns for its later pages — with the
  same filters, time and order, or it is refused (`ENQUIRY_PAGE`, `ENQUIRY_EXPORT_UNKNOWN`); only an export's pages may hold 5,000 rows;
- amounts are numbers; the workbook has one sheet with the applied filters, the figures of exactly the exported rows, the as-of time and
  "N of N matching" above the frozen, filterable table, its letterhead dated with the time. V813: each row carries the part of an
  old-portal E-Wallet fee the wallet covers (`wallet_covered`), so the export's "Total received" is the cards' and the heading shows
  "Paid from the old portal's wallet (not received)";
- the PDF carries the heading, the College's faculties (or the University), the filters, the generation date and time, the figures, the
  table, a total row of money received, and *Prepared by* the signed-in officer.

## The access log

`finance.enquiry_access` (append-only; no update, delete or truncate; audit-exempt as itself the record of reads) records each use, in a
transaction of its own after the read: the person, the office, the kind — `QUERY` (the first page of a query), `SUMMARY` (its figures),
`OUTSTANDING` (V813: every page of the list, its page number with it), `DETAIL` (a payment opened), `EXPORT` (one row an export, written as
its first page is read, with the rows it holds), and (V815) `INCOME_REPORT` (a read, a print, an Excel or PDF export, or the consolidated
workbook of the income report; `filters.action` says which, and `docs/income-report.md` how it is bound to the read) —
the filters as bounded (with the time and order of a query), the rows, the reference, the export id and format, and the address the
request came from (`ClientAddress`). A use that cannot be recorded is not answered. V813: the reads run in a read-only transaction of
their own and the use is recorded after it, so a request never holds two connections; the GST population is brought up to date before. Internal Audit, the Deputy Director of Audit and super read it
(`GET /api/v1/audit/enquiry-access`); V815: the acting office must be one of those three (a token that carries `super` or `audit` and acts as
another office reads none of it), and acting as super the search terms of each row (`name`, `number`, `jamb`, `q`, `ref`, `receipt`) are
left out of its filters — the log holds the names and numbers of the people searched for, which super does not need.

## API

| Endpoint | What it does |
|---|---|
| `GET /api/v1/finance/enquiry/options` | the filter choices, held to the scope: sessions, faculties, departments, programmes, MBBS cohorts, the configured categories (each marked whether it keeps an obligation), purposes, statuses, channels, gateways, student statuses |
| `GET /api/v1/finance/enquiry/payments` | a page of rows (keyset: `sort`, `after`, `asOf`, `limit` ≤ 200, ≤ 5,000 for an export), `matchCount` and `matchTotal` on the first page, `next`, `asOf`, `applied`; `export=XLSX|PDF` begins an export, `exportId` continues one |
| `GET /api/v1/finance/enquiry/summary` | the cards and breakdowns, and "yet to pay" when one obligation category is chosen |
| `GET /api/v1/finance/enquiry/payments/{reference}` | one payment with its gateway events and checkouts, refunds, reversal, reversal notices, swaps, reallocations and archive reviews |
| `GET /api/v1/finance/enquiry/outstanding` | `category`, `session`, `semester`, `state`, `page`, `size`; the totals by status, the rows, the categories that are payments only |
| `GET /api/v1/audit/enquiry-access` | the access log, for Internal Audit |

The filters: `from`, `to` (Lagos days of the payment date), `session`, `semester`, `faculty`, `dept`, `programme`, `level`, `cohort` (an
MBBS cohort, `college.batch`), `adm` (entry session), `category` (several), `purpose`, `status` (several), `channel`, `gateway`, `ref` (the
portal's or the gateway's reference), `receipt`, `amin`, `amax`, `name`, `number` (matriculation or admission number), `jamb`, `sex`,
`sstatus` (student status), `src` (payer), `q` (search). V815 adds two, which the income report opens its lines with and the screen shows as
chips above the results (the filter bar has no input for them): `item` (a line of the income report, upper case, up to 120 characters: the
rows whose item, `finance.income_item_label`, it is) and `received` (`1` or `true`: only the payments that brought in money — received, and
more than the old portal's wallet covers of an E-Wallet fee — so the rows opened are the line's COUNT and their "Total received" its
AMOUNT). A page-level `asOf` (the report's time) makes the enquiry read at the report's instant; the screen shows a chip to drop it.

## Performance

Measured on the live-shaped copy (the migration's header has the details): the College's figures 0.4–1.1 s, a page 0.5–0.7 s, an export
page of 5,000 rows 0.7 s, outstanding school fees for the College 1.1–2.4 s; the University's current session 3–5 s for the figures. The
base is an SQL function inlined into its callers; the heavier functions are on `platform.statement_screen` and run with JIT off.

## Left to the University

- **Old-portal labels read as Other.** On the live-shaped copy the College has 12,555 payments (NGN 138M) whose old-portal labels the
  categories do not recognise ("ACCEPTANCE LETTER (legacy)", "ADMISSION CHECKING (legacy)" and the like). The enquiry shows Other broken
  down by those labels. Giving them a category is the Bursar's decision on the Analytics categories screen (*Financial analytics →
  Categories*: a pattern on the category) — it changes Financial Analytics and the Master report too, so V811 seeds none. Recommended.
- **A PAYDirect reversal found not to stand.** V813: the Bursary records the decision as it resolves the reversal (STANDS or REVERSED);
  a resolution recorded before V813 is read by the phrase "the payment stands" alone. Nothing to decide.
