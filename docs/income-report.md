# Income per line item (V815)

The University-wide report of the money the portal has received, one line for each kind of payment: SN, ITEM, COUNT, AMOUNT, a grand total,
the figures behind it, a comparison with the previous period, charts, a consolidated report by faculty, department or programme, and
print, PDF and Excel. It is built on the payment enquiry (V811, V813; `docs/payment-enquiry.md`): the same payments, the same statuses, the
same scope rules, one reader of the ledger, so the report and the enquiry give one total.

- **Income per line item** (`/finance/income`, menu *Finance → Income per Line Item*; for the College Finance Controller *College Income
  Report*, for a Faculty Financial Controller *Faculty Income Report*).
- **Income report settings** (`/finance/income/settings`, menu *Income Report Settings*): the names of the report's lines, and which
  categories each Students Account Officer reads.

Nothing on the report writes a payment, a reference, a refund or a reversal (the settings screen writes names and category sets, below). The file is built in the browser
from the one answer the server gave.

## Who reads, and what each is held to

| Acting office | Reads | Held to |
|---|---|---|
| Bursar (`bursar`; the Deputy Bursar holds this office) | the University | nothing |
| Students Account Officer (`studentaccounts`; a Bursary Officer holds this office) | the University | the categories the Bursar assigned to the person; none assigned reads every category. A category asked outside the set is refused (`SCOPE_CATEGORY`, 422), a payment of another category opens 403 |
| College Finance Controller (`financecontroller`) | the College of the grant (the College of Health Sciences when it names none) | the College's faculties, forced by the API; a faculty, department, programme or cohort outside is refused (`SCOPE_COLLEGE`, 422) |
| Faculty Financial Controller (`facultyfinance`, new) | the one faculty of the grant | the faculty, forced by the API (`SCOPE_FACULTY`, 422 for another faculty, department, programme or cohort); a grant that names no live faculty reads nothing and the screen says why; no fall-back to a staff record |
| Internal Audit (`audit`), Deputy Director of Audit (`deputyaudit`) | the University, read only | nothing |

Nobody else reads it: the Super Administrator, ICT and the administrator are **not** readers, of the report, its exports, its drill-down or
(the bypass is closed) the payment enquiry; nor are the Provost, the College Secretary, the Dean or the Faculty Officer. They keep granting
offices (Users & Roles, as before) and naming the lines (below); the Super Administrator keeps reading the enquiry's access log, without
the search terms of the people searched for.

**The acting office decides.** Every endpoint of the report and of the enquiry refuses (403) unless the office the request acts as
(`X-Active-Office`, else the token's first office) is one of the readers above. A token that carries `financecontroller` and `ict`, acting as
`ict`, reads nothing — it is neither a reader nor bound to the College. Every scope above is forced by the server from the acting office:
the browser sends no scope, and a `facs`, `fac`, `cats`, `paid`, `received` or `item` parameter the report does not read is never read.

**What is not in the report's reach.** The Payments Query, Financial Analytics and the Master report still admit what they always did
(including ICT, admin and super): a category restriction is real on the payment enquiry, Outstanding payments and this report only, and the
settings screen says so in words. A trigger refuses a super, ICT or admin account granting **itself** `bursar`, `studentaccounts`,
`financecontroller` or `facultyfinance` (`OFFICE_SELF_GRANT`), recorded on the audit spine; the Registrar, the Vice-Chancellor and ICT can still
grant any office to **another** person. The brief's wish that ICT or system roles never reach financial data is therefore met for the two
finance screens and for self-service, not for the older desks nor for a grant made by another officer.

## The period

A period is chosen on the report, and every date is worked out on the server from the Lagos date (the browser's clock is never used).

| Period | Window |
|---|---|
| Today, Yesterday | that day |
| Current week, Previous week | Monday to Sunday |
| Current month, Previous month | the first to the last day |
| Current quarter, Previous quarter; First to Fourth quarter | calendar quarters (January–March, ...) |
| First half, Second half of the year | January–June, July–December |
| Current calendar year, Previous calendar year, Calendar year | January 1 to December 31 |
| Current academic session, Previous academic session, Academic session | the window of a session on `policy.academic_session` (below) |
| Custom dates | `from` to `to` as typed (at most 3,660 days) |

- **A Lagos day.** A payment belongs to the Lagos day of its confirmation (`confirmed_at`), both ends of the window inclusive, to the
  microsecond: 00:00:00 of the first day is in, the instant before it is out, 23:59:59.999999 of the last day is in.
- **Open periods are partial.** A period whose end is today or later is cut at today and marked partial (a partial day is today itself; on the
  last day of a month or a year the report is still partial). A custom range keeps the end typed and is marked partial when it reaches today.
  A period that has not begun is refused (`INCOME_PERIOD_FUTURE`, 422). A quarter or half chosen with **no year** is the latest that has begun
  (the fourth quarter, chosen in March, is October–December of last year; the controls say "Fourth quarter of 2025").
- **Academic-session windows tile the calendar.** A session's window starts the day after the previous session's `ends_on` when that day is
  before its own `starts_on`, else on its own `starts_on`; it ends on its `ends_on`; the current one is cut at today. The seeds leave a gap
  (2025/2026 ends 31 August 2026, 2026/2027 starts 1 October 2026): 1–30 September 2026 belong to **2026/2027**, the session that money is
  collected towards, and the report says so ("The window starts on …, the day after the previous academic session ended"). Sessions may also
  overlap in dates (V377), so a payment dated inside two windows is in both session reports. The exact way to ask "payments *for* a session" is
  the **Session** filter, which is a separate filter (the payment's own session). Decision recorded as OWNER question 8.2.
- **The comparison** is with the whole previous unit: the day before, the week before, the month before, the quarter before (the first
  quarter with the fourth of the year before), the half before, the year before, the session before (`policy.session_before`); a custom
  period with the same number of days immediately before it. A partial current period is compared with the whole of the previous one, and the
  column headers, the Percent cells, the print and the workbook say "to date". A session with no earlier session on the register has no
  comparison and the report says why.
- **Dates in the heading** are ISO: `INCOME PER LINE ITEMS FROM 2026-10-01 TO 2026-10-31`. Amounts are `₦1,234,567.00` on screen and print;
  in Excel they are numbers (`"₦"#,##0.00`; COUNT `#,##0`).

## What is counted, and what is not

The unit is a **payment reference**: one reference is one transaction, a student who pays three times counts three, and a gateway that calls
back twice (a second notification, an `ALREADY_SETTLED` event) leaves the count where it was.

| Figure | Rule |
|---|---|
| COUNT of a line | the references that **brought in money** (`received` below): the payments that are confirmed, not reversed, of a revenue category, whose channel is neither `CARRIED` nor `NELFUND wallet`, and more than the old portal's wallet covers of an E-Wallet fee |
| AMOUNT of a line | Σ (amount − the part the old wallet covered) over those references |
| Gross | Σ of the lines (never a separate figure) |
| Refunds | Σ least(refunded, amount) over the received payments, as the enquiry's `net_refunded` (a refund is never more than the payment, and is dated by the payment, not by the day it was paid) |
| Refunds naming no payment | refunds paid that name no source payment (an overpayment no single payment covers, V781), dated by the day the refund was **paid**, and shown apart: they belong to no line |
| Reversals | payments the Bursary or Interswitch reversed (an applicant fee confirmed in error and reversed; a PAYDirect reversal of the payment's own settlement), unless the Bursary resolved the reversal deciding that the payment stands. They sit **beside** the gross, never taken from it, and an item that only has a reversal is listed apart |
| Net | gross − refunds − refunds naming no payment (the enquiry's "Net received") |
| Students who paid, Applicants who paid | distinct payers with money received, the two kinds apart (a student whose only payment this period was an old-portal E-Wallet fee the wallet wholly covered is a payer here and has no counted transaction: the card says "including students whose fees were paid from the wallet") |
| Payment categories | the number of lines shown (a line can join several configured categories and old-portal descriptions) |

**Never income.** A pending or expired reference (not collections), a superseded one, a reversed payment, a payment settled from NELFUND's
wallet or carried from an earlier session, an archived payment. The portal holds no failed, abandoned or chargeback records, so none are
reported and none are invented; the report says so in its notes.

**Shown apart, never added.** The money of the **wallet**: the payments of channel `NELFUND wallet` and the part of an old-portal E-Wallet fee
that the student's earlier imported top-ups cover (that money was already counted as the top-up); what was **carried**; the **funders'
credits** (NELFUND, a sponsor) into students' wallets — `finance.wallet_entry` rows, not payments; and the payers the portal cannot place in
a faculty (**unattributed**, University offices only).

**The old portal's wallet** is read as V813 reads it: a fee paid from the E-Wallet is received only beyond the top-ups imported before it
(date order, a day's top-ups first, the balance floored at nil). Most of the old wallet's fees have no imported top-up, so they count as
received in full. The report cannot tell which of those were really paid from an unimported top-up. A fee of 15,000 with 10,000 covered counts
once, with AMOUNT 5,000, and 10,000 in the wallet line; a wholly covered fee is in neither COUNT nor AMOUNT.

### The lines

A line is a **report name**. A payment in a configured category (`finance.payment_category`) is named by the category's report name
(`report_label`, else its label tidied: capitals, single spaces, no code); a payment of the category `OTHER` (the old portal's descriptions,
which the categories do not recognise) is named by its own description, cleaned. Lines are ordered alphabetically (`ORDER BY item`), SN runs 1 to N.

- The names the Bursar sees at the start, for those of these categories that exist on the register, are: SCHOOL FEES, ACCEPTANCE LETTER, ADMISSION CHECKING, APPLICATION FEES, DEFERMENT FEES, E-WALLET
  TOP-UP, GST FEES, SIWES, SUMMER SEMESTER REGISTRATION FEES, PG APPLICATION, HOSTEL APPLICATION FEES, PG ADMISSION CHECKING, PG ACCEPTANCE
  LETTER, INTER-DEPARTMENTAL TRANSFER FEES, INTER-UNIVERSITY TRANSFER FEES, EPS PAYMENTS, LATE REGISTRATION FEES, COURSE REGISTRATION FEES,
  TRANSCRIPT PAYMENTS, EXAMINATION FEES. Every other category, and any the Bursar adds later, reads its own label in capitals: **nothing is
  hard-coded in code**, a new category appears on the report with no deploy. "OUTSTANDING FEES", "PG READMISSION FEE", "HOSTEL CLEARANCE",
  "PLAGIARISM TEST" and "CERTIFICATE AND DOCUMENT VERIFICATION FEES" are not seeded (no such category exists): they appear when the old portal's
  description or a category the Bursar adds carries the name (OWNER question 8.3).
- **Consolidation.** The old portal's `ACCEPTANCE LETTER (legacy)` and the portal's own acceptance fee are one line. The cleaning removes a
  trailing `(LEGACY)`, a trailing session (`2025/2026`) and semester (`· first semester`), folds `MAKE UP` to `MAKEUP`, and drops a
  description that holds a matriculation, admission or application number, a long digit run, an e-mail address or a telephone number
  (the line then reads UNCLASSIFIED PAYMENTS; the raw text stays in the enquiry's detail only). A bare numeric item code the Bursary's put-right
  of V498 knows is read as its description; one it does not know falls in UNCLASSIFIED PAYMENTS.
  `SCHOOL FEES` and `SCHOOL FEES MAKEUP` stay two lines (two names).
- **No Pay Point codes.** The portal's payment data and code hold none (an `S001`-style token). The cleaning is defensive: it strips a leading
  `S\d{3}` or digit-code token and a standalone `S\d{3}` word from a name, a Bursar's report name may not contain one, and the answers, the
  print and the workbook are scanned for one in the tests. Whether any live old-portal text holds such a token cannot be established without
  live rows; if one does, it is stripped.
- A configured category's name is never cleaned beyond the tidy, so two categories the Bursar names "SCHOOL FEES - FIRST SEMESTER" and
  "SCHOOL FEES - SECOND SEMESTER" stay two lines, and what the settings screen returns is what the report shows. The old SCHOOL FEES MAKEUP and
  GST FEES MAKEUP of the old portal were joined to SCHOOL FEES and GST FEES by the import (V725) and cannot be separated again.

## The page

Controls: the period, the year, the session or the dates by what the period needs; "Compare with the previous period"; the enquiry's filter
bar (session — "payments made *for* that session", faculty, department, programme, level, cohort, category, purpose, status, channel,
gateway, amount range, sex, student status, payer); **Generate Report**, **Preview Report**, **Print Report**, **Export PDF**, **Export
Excel**, **Download Consolidated Report**. The status filter offers only SUCCESSFUL, PART_REFUNDED and REFUNDED (a pending, expired or reversed
payment is not income: `INCOME_STATUS`, 422). The report has no default session: it is dated by its period.

The document: the heading `INCOME PER LINE ITEMS FROM … TO …` once, the scope line, the parameters, the table, then the cards (Total
transactions, Total gross collections, Total refunds, Total reversals, Total net collections, Payment categories, Students who paid), the
figures behind it (gross, refunds, refunds naming no payment when not nil, reversals, net, the wallet and carried lines, funders'
credits, unattributed payers, the lines that have only a reversal), the comparison, the charts (by item, month, quarter, faculty, department,
programme, session; a click opens the enquiry or the report narrowed), the notes, and a warning when the report does not reconcile.

- **States.** After any change of the controls the six file and print buttons are disabled until **Generate Report** is pressed, with the line
  "Generate the report to apply your changes". A report that does not reconcile disables them and the files are not built ("NOT FOR ISSUE").
  A grant that names no faculty shows a notice and no table. A window over 400 days leaves the month, quarter, faculty, department,
  programme and session series out unless **series=1** is asked for; an empty report disables the files.
- **Drill-down.** Every item is a link to the payment enquiry with `item`, `received=1`, the period, the filters and the report's `asOf`: the
  enquiry shows exactly COUNT rows, and "Total received" is the line's AMOUNT, even while the period is open, because both are read at the
  report's instant (a chip says "As of … (the report's time)" and can be dropped). The enquiry's cards for an item carry no refund naming
  no payment and no funders' credit: they belong to no item.
- **Consolidated report.** One workbook: the overall sheets, then a sheet for each faculty (a University office), each department (a
  College or a faculty office, or when a faculty is chosen) or each programme (when a department is chosen), then the notes. The scopes are the
  payer's **current** programme's, not the programme at payment time. A payer in no known faculty is a scope of its own, last, University
  offices only. More than 60 scopes is refused (`INCOME_CONSOLIDATED_TOO_WIDE`): narrow by faculty or department.

## Print, PDF and Excel

The file is built in the browser from the **one** answer the server gave; the browser never recomputes a figure.

- **Print and PDF.** The University's letterhead (the crest and the name in capitals), the heading, the scope, the parameters (with the
  server's Lagos times of generation and of `asOf`), the table, the figures, the comparison when ticked, the notes **once**, and the footer.
  The heading row of the table repeats on every page, SN is continuous, the grand total is the last row, no row is split across a page. Every
  text from the data is escaped. **Export PDF is the browser's Save as PDF of the same document**: whether the page numbers "Page X of Y" are
  drawn depends on the browser, and the browser walk records which of Chrome, Edge and Firefox show them (see "Not done, and why").
- **Excel.** Sheet **Income**: the letterhead in column B, the header `SN | ITEM | COUNT | AMOUNT`, the lines, `GRAND TOTAL` (bold); the header
  is frozen, the filter's range stops above the grand total, the print titles repeat the header, A4 portrait fit to width; COUNT and AMOUNT are
  numbers (`#,##0`; `"₦"#,##0.00`). Sheet **Figures** (gross, refunds, reversals and net by line, and the lines that belong to no item),
  **Comparison** (when ticked), **Parameters and notes** (the filters, then the notes). The consolidated workbook has a sheet for each scope
  (the sheet name is the scope's, at most 31 characters, free of `\ / ? * [ ] :`, unique).
- **Every print or export is audited before it is made.** See "The access log".

## The access log

Every read of the report is recorded once, **after** the read, in `finance.enquiry_access` as kind `INCOME_REPORT` with
`filters.action = GENERATE` and the bounded filters, the resolved dates, the printed totals (`items, count, gross, refunds, unsourcedRefunds,
reversals, net`), `asOf`, the number of lines and the address of the request. A refused request (403, `SCOPE_*`, a bad period) records nothing.
The answer carries that row's `accessId`. A print, a PDF or an Excel export posts `{accessId, action}` to `POST /api/v1/finance/income/audit`;
the server copies the stored row with the new action (`PRINT`, `EXPORT_XLSX`, `EXPORT_PDF`) — the same filters, dates, totals and rows, never
what the browser says — and the browser builds the file only after that answer; when it fails the file is not made ("This export could not be
recorded, so it was not made."). The id must be the caller's own GENERATE row of the last 24 hours (`INCOME_AUDIT_UNKNOWN`, 422, otherwise).
The consolidated workbook is logged by the `/consolidated` read itself (`EXPORT_CONSOLIDATED`). The browser's `platform.export_log` row is
written as well. Internal Audit reads the rows on *Export log → Payment enquiry access*, where the kind *Income report* names the action
("generated", "printed", "Excel", "PDF", "consolidated Excel"). **Honest limit:** a person who copies the figures off the screen, or who
calls `/report` and builds a file by hand without the audit call, is seen as a read only.

## Settings

- **Report names** (the Bursar, ICT, admin and super): the name a category carries on the report. Capitals, 2–80 characters, letters, digits and
  `& / ( ) . , ' + -`, no Pay Point code, not all digits, a reason of 3–300 characters; the Bursar's blank resets it. The name is tidied as the report tidies it, until nothing more changes (a trailing full stop or dash and a leading item code are dropped, however many codes lead), and what is stored, judged against the other categories and returned is that name, so the settings screen, the filter choices and the report line always read alike. A name equal to **another
  category's** is refused (`REPORT_LABEL_COLLISION`) unless the Bursar saves it: two categories that are one line on purpose are the Bursar's
  decision. The category `OTHER` is never named. A save takes as long as a category save (the classification memo is rebuilt over the ledger).
- **Categories for Students Account Officers** (the Bursar only; never super or ICT): one set a person, replaced as a whole (the categories no
  longer listed are ended, never deleted); a reason; no set means every category. Taking the last category away, or sending an empty set, asks
  "Remove every restriction? This officer will see all categories." and is refused without `clear: true` (`REPORT_GRANT_CLEAR_CONFIRM`). The
  set lapses with the person's `studentaccounts` grant and returns with it. The category `OTHER` is "Old-portal and unclassified payments": an
  officer assigned ACCEPTANCE reads the portal's acceptance payments but not the old-portal acceptance rows (category OTHER) unless OTHER is also
  assigned. The panel says: "This narrows the officer's Payment enquiry, Outstanding payments and Income report only. The officer's other finance
  screens (Payments query, Financial analytics, Master report) still show every category."
- **Offices.** `facultyfinance`, "Faculty Financial Controller" (scope kind `faculty`, a faculty required to grant it). The two Faculty
  desks do not interfere: `iam.acting_faculty` is keyed by the acting office, so a person who is Dean of one faculty and Faculty Financial
  Controller of another reads each desk's own faculty. The College's Finance Controller stays `financecontroller`.

## API

All under `/api/v1/finance/income`. The report, its options, the consolidated read and the audit post are pinned to the acting reader office
(403 otherwise). The settings endpoints (`GET /settings`, `PUT /report-labels/{code}`, `PUT /officers/{personId}/categories`) are open to the offices that
may set them (`@PreAuthorize`). `GET /settings` is then pinned to the ACTING office (403 unless it is the Bursar, ICT, admin or super), and the
two writes are judged again by the database functions behind them, which read the acting office and refuse with 42501 otherwise (the Bursar alone
assigns categories; the Bursar, and ICT, admin and super, name lines). Errors: `INCOME_PERIOD`, `INCOME_PERIOD_FUTURE`,
`INCOME_SESSION_UNKNOWN`, `INCOME_STATUS`, `INCOME_AUDIT_ACTION`, `INCOME_AUDIT_UNKNOWN`, `INCOME_CONSOLIDATED_TOO_WIDE`, `ENQUIRY_FILTER`,
`ENQUIRY_AS_OF`, `SCOPE_COLLEGE`, `SCOPE_FACULTY`, `SCOPE_CATEGORY`, `REPORT_LABEL_*`, `REPORT_GRANT_*`.

| Endpoint | What it does |
|---|---|
| `GET /options` | the filter choices held to the scope, `periods`, `statuses`, `sessionDates`, `currentSession`, `today`, `office`, `scope`, `canConfigure` |
| `GET /report` | the report: `title`, `period`, `scope`, `filters`, `items`, `total`, `cards`, `apart`, `series`, `comparison`, `reconciliation`, `notes`, `applied`, `asOf`, `accessId` |
| `GET /consolidated` | the same header, `overall`, `scopeKind`, `scopes`, `reconciliation`; logs EXPORT_CONSOLIDATED |
| `POST /audit` | `{accessId, action}`: records a print or export from the stored read |
| `GET /settings` | the names and the category choices (acting as the Bursar, ICT, admin or super); the officers with their categories only when acting as the Bursar |
| `PUT /report-labels/{code}` | `{reportLabel, reason}` → `{code, effective}` |
| `PUT /officers/{personId}/categories` | `{categories, reason, clear}` (the Bursar) |

Request parameters of `/report` and `/consolidated`: `period` (default `this_month`), `year`, `periodSession`, `from`, `to`, `compare`, `series`,
`asOf`, and the enquiry's filters `faculty, dept, programme, session, semester, level, cohort, adm, category, purpose, status, channel, gateway,
amin, amax, sex, sstatus, src`. The search terms (`ref, receipt, name, number, jamb, q, sort`) and `item`, `received` are not read: a summary is
not a search.

## The database

One migration, `V815` (the report is `finance.income_report`, one pass over `finance.enquiry_base` with a literal `paid` filter, so the
Lagos-day window becomes an index condition on every source table). New: `finance.payment_category.report_label`; `finance.income_item_tidy`,
`income_item_clean`, `income_item_label`, `set_report_label`; `finance.income_report`, `income_lines`, `income_apart` (the refunds naming no
payment and the funders' credits, a copy of V813's cards proved equal to them); `finance.report_category_grant` (append-only, written only through
`set_report_categories`; `REPORT_GRANT_DOOR`), `report_categories_of`, `report_officers`; the office `facultyfinance`; the kind `INCOME_REPORT` of
`finance.enquiry_access`; `platform.statement_screen` rows for the three functions. Edited by presence-checked anchors, never wholesale:
`finance.enquiry_filter_of` (the keys `item`, `received`, `paid`), `enquiry_base` (seven anchors: the date pushdown on every source and the two
filters), `enquiry_summary` (an item leaves out the figures that belong to no item), `iam.acting_faculty`, `iam.office_scope_state`,
`iam.office_assignment_scope` (the faculty office and the self-grant guard). A fragment the migration inserts sits between `-- V815:` and
`-- /V815` lines so a property can remove it and compare with the pre-V815 function.

## Why this total is not that one

- **Financial Analytics** (`t/finanalytics`) reads by the database's time zone, includes carried and wallet payments, and has no reversal
  logic: its totals can differ. It is untouched.
- **The general ledger** (V670) treats wallet and refunds differently: the report will not equal a GL income account.
- **The old portal's wallet.** Most E-Wallet fees have no imported top-up and count as received in full (see above).
- **Possible double charges.** Old-portal records the portal lists as possible double charges (V561, V498) are real payment rows until the Bursary
  withdraws them, so COUNT and AMOUNT include them; the report does not read those lists.
- **Refunds are mirrored, not corrected.** A refund paid against a fee the old wallet wholly covered still reduces net (its line has COUNT 0 and is
  listed apart), and a refund of a **part**-covered fee takes the full refund off: fee 15,000 with 10,000 covered (the gross holds 5,000) and a refund of
  15,000 gives that line a net of −10,000 although the University kept nothing. The enquiry does the same; both change together if the University
  decides otherwise (OWNER question 8.4).
- **Read as it stands now.** `asOf` freezes only the confirmation times. A category edit (a pattern, `active`, a report name), a later refund,
  reversal or Bursary decision, and the old wallet's cover change a re-run of an old period; the access log keeps the totals printed.

## Not done, and why

1. No failed, abandoned or chargeback figures: the portal holds none (EXPIRED means expired unpaid; gateway failures are events in a payment's
   detail, never an amount). A pending or expired reference is never revenue.
2. School fees makeup and GST fees makeup cannot be separated for payments already imported (above).
3. Wallet-settled fees and NELFUND credits are apart, not SCHOOL FEES income (above).
4. Payers whose programme cannot be resolved (an applicant to a programme not on the register, a JUPEB or postgraduate applicant with no programme)
   are in University totals and in the `Not attributed` bucket of the faculty, department and programme series, and in no faculty's, department's or
   college's report. Faculty, department and programme are the payer's **current** programme.
5. A payment is dated by its confirmation (Lagos day); a refund by the payment's date (a refund naming no payment by the day it was paid). Old-portal
   confirmation dates are written as UTC midnight of the stated day, and undated rows take the upload moment.
6. **PDF page numbers.** "Export PDF" is the browser's Save as PDF. Which browsers draw "Page X of Y" is not verified in this repository; the walk
   records what Chrome, Edge and Firefox show and this section states only that. A server PDF with page numbers would be WinAnsi-only and was not
   chosen (OWNER question 8.6). The heading repeats on every page, SN is continuous and the grand total is last everywhere.
7. A Students Account Officer's categories narrow the three screens named, not the older desks (OWNER question 8.7).
8. The audit of an export is the browser's report of it: bound to the read that made it (above), but a person who copies the figures is not seen.
9. The portal cannot tell a Deputy Bursar from the Bursar, nor a Bursary Officer from a Students Account Officer (no new offices were made).
   A Dean who is also the faculty's finance controller is granted `facultyfinance` as well.
10. Pay Point codes are not present in the portal's data (above).
11. **Performance is proven on generated volume** (400,000 payments), not on the live ledger; see "Measured".
12. Quarters are calendar quarters, the week starts on Monday, "current" periods are capped at today and partial, session windows tile the
    calendar and may overlap.
13. Not built: a server-side PDF, a scheduled or e-mailed report, a stored issued-report register number (the serial is the browser's), the
    Provost and College Secretary as readers, per-category access for other offices, Excel for more than the consolidated cap, charts by gender,
    level or channel (the filters exist).
14. A **second College** is not on the register; the College Finance Controller's scope is proved against the other faculties of the University.

## Measured

Measured by the DATABASE builder on a scratch PostgreSQL 18 database of **generated** volume (60,000 students, 438,100 payments, 70,000 applicant fees,
five sessions; the generator is `api/scripts/perf/income_volume.sql`, the timings `income_volume_measure.sql`, the runner note `income_volume.md`), warm,
`jit = off`, on a shared machine. These are timings of the SQL functions, not of the whole HTTP call, and the live ledger has not been measured (no
live-shaped copy exists here); a live window may be faster or slower.

The contract the numbers are held to (§4.6 of the spec) is about 50 microseconds per paid row plus 1.5 seconds fixed (the old wallet's cover, the
reversals, the refunds and the CTE overheads):

| Window | `income_report`, every roll-up | Limit | Measured |
|---|---|---|---|
| one day | | (floor) | 1.69 s |
| the peak month | | ≤ 5 s | 2.78 s |
| a quarter | | ≤ 8 s | 2.59 s |
| a calendar year | | ≤ 12 s | 4.51 s |
| the five sessions, no session filter | | ≤ 30 s | 18.05 s |
| `income_lines` against `income_report` | | ≤ 70% of the same window's report | **not met**: about as costly (the roll-ups cost almost nothing) |
| the comparison (the previous period's `income_lines`) | | ≤ the report's own `income_lines` | met |
| the first page of a drill-down | | ≤ 2 s | **not met**: 2.3 to 3.1 s (it was 41 s before the date test was dropped from the outer filter when `received` or `paid` is asked) |
| the whole `/report?compare=1` call | | ≤ report + lines of its two windows + 1 s | not measured over HTTP |

Measured again on 9 December 2026, after the review fixes, on the same generated volume, warm, `jit = off`. The SQL statements ran on a **shared** server
(another session was working on it, so they are noisier than the table above; the three runs of each statement are given): one day 3.0, 1.6, 1.1 s; the peak
month 3.1, 6.9, 15.5 s; a quarter 5.8, 5.5, 5.6 s; a calendar year 9.6, 26.0, 9.5 s; the five sessions 23.3, 22.2, 25.7 s; the table and cards of a window
(`income_lines`) 2.2 to 3.5 s for a day, month or quarter and 20 to 43 s for the five sessions with the comparison; the first page of a drill-down 2.2 to
6.8 s; the gateway filter over a quarter 35 to 43 s. The peak month and the year swung most between runs: read them as "within the limit when the server is
quiet". The whole HTTP call (`GET /report`, the Bursar, a quiet server and the same volume) took: a month 3 s (with the comparison 5 to 6 s), a quarter 4 s, a
calendar year 4 s (8 s), a session 3 to 5 s (9 s). A first run of the HTTP calls, made while the integration tests were running on the same server, took 58 to 86 s for
a month and ran past the portal's 90-second limit with the comparison: the report is as slow as the server is busy, and the live ledger, which has not been
measured, may differ.

Two more things the measurements showed:

- **The gateway filter is slow.** A quarter filtered by gateway took 40 to 52 seconds, against 2.5 to 3 seconds unfiltered: the gateway of a row is read per
  row. Filtering by gateway is allowed and correct, and slow on a large window; narrow the dates first.
- **V813's payment-enquiry summary** read its scope as `student_id IN (SELECT …)`, which plans a nested loop of minutes over tens of thousands of students
  (the College summary took about 30 seconds, the University's more than a minute on this volume). V815 repairs it in place (one array, read once, its own
  marker in the migration): the College summary then took 6.8 seconds. The University's summary over **all sessions with no filter**, which is 511,000 rows
  here, still took 108 seconds; the portal asks University readers for the current session when none is given, so the page does not make that call.

## Decisions the owner may change (the default is built)

1. **Self-grant guard** (8.1): super, ICT and admin cannot grant themselves a finance reader office. Default on.
2. **Session windows** (8.2): the window starts the day after the previous session ended. Alternative: the session's own dates only.
3. **Names of the lines** (8.3): the categories of the list above that exist carry those names; the brief's other names are not seeded.
4. **Refunds against wallet-covered fees** (8.4): mirrored from the enquiry. Alternative: the received part only (changes the enquiry too).
5. **Comparison on paper** (8.5): printed and exported when ticked. Alternative: screen only.
6. **PDF page numbers** (8.6): the browser's Save as PDF. Alternative: a server PDF.
7. **Students Account Officers** (8.7): none assigned means every category; the restriction covers the enquiry, Outstanding payments and this
   report only.

## Tests

`IncomePeriodsTest` (every preset and boundary, the session windows), `IncomeReportIT` (the figures to the kobo over invented payments in a year
nothing else touches; every reader office and every refused one; the acting-office pin; forged parameters; the Lagos day to the microsecond;
the periods; the comparison; the consolidated report; the drill-down of every line and the `asOf`; the access log and its audit call),
`IncomeSettingsIT` (the names, the category sets, the self-grant guard), `PaymentEnquiryIT` (super refused, the pin, the faculty office, the
keys `item` and `received`, the log read by super without search terms), the V815 block of `db/check.sql`, the frontend unit tests of
`lib/income-report*.ts` and `lib/xlsx-write.ts`. The brief's acceptance tests 1–24 are each mapped to one of these in the build report. Nothing is
claimed here that the run of a test has not shown: the results are in the build report.
