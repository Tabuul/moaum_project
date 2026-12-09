# The Quick Operational Manual (V387)

Every signed-in person has a short manual of their own on the dashboard they already use: what to click, what to
enter, what to confirm and what result to expect — nothing more. It is built on the portal as it is, not beside it.

## What it reuses

| Need | Reused |
|---|---|
| Who the reader is | the one sign-in and the token's acting office (`OFFICE_…`); the sidebar the portal names beside it (a postgraduate's `pgstudent`, a JUPEB applicant's) |
| Finer grants | a support posting's capabilities (`helpdesk.agent_capabilities`, V334): a procedure bound to a capability is read only by a posting that carries it |
| Menu and page names | `frontend/src/lib/menus.ts` and the Shell's route map: a step names a menu item by its id (`{menu:t/matriculation-manage}`) and the portal shows the item's **current** label as a link to its page |
| Print and PDF | the central document system (V320): `printDocument` for the browser, `PdfDocument` for the download — the University's header, the edition, page numbers |
| Audit | `audit.attach` on `manual.procedure` and `manual.edition`; versions and readings kept beside the spine |

## The reader

- **Where**: the `Manual` button at the top of every dashboard (next to *Search records*) opens `/manual`; on a page that has
  procedures of its own a `How to…` list sits beside it (the server's answer for the route and office, nothing a page decides).
- **What**: the published procedures bound to the reader's keys — the office, its sidebar, and *everyone* — grouped by category
  (Dashboard, Account, Students, Payments, Admissions, Academics, Results, Exams, Support, Reports, Settings). A procedure is a
  title, a one-line purpose, numbered steps (a control in `backticks`, a menu item as its current label and link) and the expected result.
- **Search manual**: procedure, menu, action or keyword, over the resolved labels. Categories filter.
- `Print` and `Download PDF` (role, office, edition, date, contents, page numbers). `?p=<key>` opens one procedure.
- Readings (open, search, procedure, print, PDF) are recorded on `manual.view` (audit-exempt, written once).

Who sees what is the database's: `manual.procedures_for(keys, capabilities)`. A Bursary officer never reads the Director of
ICT's procedures; an ICT Support Agent without `MANAGE_REGISTRATION` on a posting does not read *Add a course to a student's registration*.

## Manual Management

`/manual/admin` (Super Administrator, System Administrator, Director of ICT; menu *Administration → Manual Management*):

- `New procedure` / `Edit`: title, key, purpose, category, the offices that may perform it, a capability where one gates it, the
  menu item it lives on, the contextual page, the steps (`Insert menu item` writes a reference), the expected result, the order.
  The screen names any reference the portal does not carry for those offices before it is saved. A new procedure is a **draft**.
- `Publish`, `Unpublish`, `Archive` (with a reason), `Restore`. An edit of a published procedure keeps it published and keeps the
  previous version (`manual.procedure_version`); an archived one is restored before it is edited.
- `Preview as…` any office or sidebar. `↑`/`↓` order within a category.
- The **edition** (`manual.edition`): 1.0 at birth; a minor step on every publication, unpublication, archiving, restoring and
  edit of a published procedure; `Release a new edition` steps the major. The dashboard always shows the current one — nobody
  downloads anything to stay current.

## The first edition

223 procedures seeded by V387 from the portal as wired (the sidebars, the screens' own control labels, `docs/manual`): everyone
(sign in, reset, change password, tickets, notifications, search), students and postgraduate students, applicants, lecturers,
Heads of Department, Deans, exams officers (programme and faculty), Faculty Officers, Exams & Records, the Academic Office, the
Registrar and Deputy Registrar, the Bursar, the Director of ICT, ICT Support Agents (capability-bound), the Head of ICT Support
Desk, the Super and System Administrators, GST and EPS, JUPEB, the CCE, the Postgraduate School and Housing / Student Affairs.

The build checks the seed: `frontend/src/lib/manual.test.ts` reads V387 and refuses a `{menu:…}` that is not on the sidebar of
every office the procedure is bound to, or that has no page. `db/check.sql` holds the V387 property (filtering, capabilities,
draft/publish/edit/archive/restore, the refusals, the edition, readings and audit). `ManualIT` exercises the API.

## API

`GET /api/v1/manual[?menu=&q=]` · `GET /api/v1/manual/context?route=` · `POST /api/v1/manual/views` — any signed-in office.
`GET /api/v1/manual/admin[?q=&state=]` · `GET /admin/preview?office=&menu=&capabilities=` · `POST /admin/procedures` ·
`PUT /admin/procedures/{id}` · `POST /admin/procedures/{id}/{PUBLISH|UNPUBLISH|ARCHIVE|RESTORE}` · `GET /admin/procedures/{id}/versions` ·
`PUT /admin/order` · `POST /admin/edition` — Super Administrator, System Administrator, Director of ICT.

## The income report procedures (V815)

Two procedures describe the Income per line item report for the offices that read it. They use menu references only (`{menu:t/incomereport}`,
`{menu:t/incomesettings}`), so the portal shows each office's own label for the item (*Income per Line Item*, *College Income Report*,
*Faculty Income Report*, *Income Report Settings*); the build check (`manual.test.ts`) refuses a reference that is not on the sidebar of every
office a procedure is bound to, so the menu entries (`menus.ts`) and the procedures must land together. The procedure rows themselves are
not seeded by V815 (no migration of this change writes them): the text below is what they should say when the Quick Operational Manual's procedures are added.

**Read the income per line item report** — category Reports; offices `bursar`, `studentaccounts`, `financecontroller`, `facultyfinance`
(Internal Audit's offices may be bound to it too); purpose: see what the University has received, line by line, for a period.

1. Open {menu:t/incomereport}.
2. Choose the `Period` (a quarter or a half asks the year; an academic session asks the session; `Custom dates` asks `From` and `To`).
   Tick `Compare with the previous period` to see the change.
3. Narrow it if you need to with the filters (session means the session the payments were made *for*; faculty, department, programme, category
   and the others). Your office has already fixed what you may read: a Faculty Financial Controller reads one faculty, the College Finance
   Controller the College, a Students Account Officer the categories the Bursar assigned.
4. Press `Generate Report`. After any change the buttons that print or export stay off until you press it again.
5. Read the table: each line is a kind of payment, COUNT is the payments that brought in money and AMOUNT their money. Below it are the cards
   and the figures behind the total: refunds, refunds that name no payment, reversals, net, and what was settled from the wallet or carried
   (shown apart, never added). Press a line to see exactly the payments it counts.
6. Press `Preview Report`, `Print Report`, `Export PDF` or `Export Excel` for a file; `Download Consolidated Report` for a workbook with a sheet
   for each faculty, department or programme. Every print or export is recorded under your name before it is made.

Expected result: a report headed `INCOME PER LINE ITEMS FROM <date> TO <date>` whose lines add up to the grand total; if it does not reconcile,
the page says so and no file is made.

**Name the lines of the income report and assign categories** — category Settings; offices `bursar` (and, for the names only, `ict`, `admin`,
`super`).

1. Open {menu:t/incomesettings}.
2. In `Report names`, type the name a category carries on the report (capitals, no code), give the reason and press `Save`. A name that is
   another category's is refused unless you are the Bursar.
3. In `Categories for Students Account Officers`, tick the categories an officer may read, give the reason and press `Save`. No category ticked
   means every category; to remove the last one, confirm "Remove every restriction? This officer will see all categories."

Expected result: the report names the lines as you set them, and the officer's next read is held to the categories you assigned (the
enquiry, Outstanding payments and the report only; the older finance screens still show every category).
