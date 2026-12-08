# MOAUM Unified University Portal — Module and Navigation Guide

**Volume 05 of the documentation package** · Rev. Fr. Moses Orshio Adasu University, Makurdi · Directorate of ICT

This volume is the map of the portal. It describes how the sidebar and the office menus work, lists every office's menu as it is actually wired, catalogues every module against one fixed template, documents every screen the portal serves, and closes with the catalogues of dashboards, reports, generated documents and notifications. Everything here was read from the code and the database as they stand at commit `8c2b6fa` (migrations V001–V263). Where a menu item, a button or a piece of on-screen text promises something the code does not do, this volume says so.

Cross-references: sign-in, day-to-day use and troubleshooting are in *01 User Manual*; setup and administration in *02 Administrator Manual*; architecture and configuration in *03 Technical Documentation*; the authority behind every screen in *04 Role and Permission Matrix*; the end-to-end business flows in *06 Workflows*; every endpoint in *07 API Reference*; every table in *08 Database Reference*; the consolidated status matrix in *09 Feature Status Report*.

## Table of contents

1. [How navigation works](#1-how-navigation-works)
   1. [The Shell](#11-the-shell)
   2. [Menu sections and their vocabulary](#12-menu-sections-and-their-vocabulary)
   3. [The home route and the office dashboards](#13-the-home-route-and-the-office-dashboards)
   4. [Titles, breadcrumbs and badges](#14-titles-breadcrumbs-and-badges)
   5. [The office switcher](#15-the-office-switcher)
   6. [The fallback menu](#16-the-fallback-menu)
   7. [Search](#17-search)
   8. [Journey menus for students and applicants](#18-journey-menus-for-students-and-applicants)
   9. [Menu items that do not work as labelled](#19-menu-items-that-do-not-work-as-labelled)
2. [Complete navigation map, office by office](#2-complete-navigation-map-office-by-office)
3. [Module catalogue](#3-module-catalogue)
4. [Screen-by-screen documentation](#4-screen-by-screen-documentation)
5. [Dashboards and KPIs](#5-dashboards-and-kpis)
6. [Reports and exports catalogue](#6-reports-and-exports-catalogue)
7. [Generated documents catalogue](#7-generated-documents-catalogue)
8. [Notifications catalogue](#8-notifications-catalogue)

---

## 1 How navigation works

### 1.1 The Shell

Every signed-in staff screen renders inside one component, the Shell (`frontend/src/components/proto/Shell.tsx`). The Shell draws three things:

- the **sidebar** on the left — the University crest, a "Signed in as" office selector, the acting office's menu folded into groups, a collapse control, and a foot with the sign-out button;
- the **top bar** — a menu button (on narrow screens), the breadcrumb, the page title and subtitle, the identity chip and the "Search records" button;
- the **content column**, where the page itself renders.

The sidebar is 244 px wide and collapses to 62 px (icons only). Below 900 px it becomes an off-canvas drawer opened by the menu button; below 760 px tiles stack two-up and tables scroll sideways. Printing hides the Shell entirely, so a printed page shows only the document.

The sidebar's content is chosen in this order (`Shell.tsx:313-320`):

1. a menu the API handed down with `/api/v1/iam/me` (used for a postgraduate student, who gets the School's menu);
2. the office menu for the acting office (`frontend/src/lib/menus.ts`, keyed by office code);
3. the **fallback** menu for an office that has no menu of its own (§1.6).

Each menu item is a *route id* such as `t/matriculation` or `s/fees`. The Shell's `ROUTES` table maps a route id to a URL. An item whose id is the menu's **home** resolves to `/`. An item whose id is in neither the home nor `ROUTES` renders as a button that shows the notice "*{label}* is still the prototype's screen"; such items are marked **(placeholder)** in §2.

> **Note:** The menus are written by hand. The API's guards are the law. A menu item can therefore open a page whose data calls the API refuses with 403; the page then shows a `ProblemNotice` and the toast "You do not have access to that". Every such item is marked **(refused by API)** in §2, and the full list with the guard that refuses it is in *04 Role and Permission Matrix*, §4.1.

### 1.2 Menu sections and their vocabulary

Staff menus use a fixed vocabulary of group names. Not every office has every group.

| Group | What it holds |
|---|---|
| **Overview** | The office's home (Dashboard, Setup Console, Platform & Integrations, Movements, Payment Vouchers, Card Printing, Verify a Card, Clinic, ICT Support Desk, Scrutiny Desk…), Student Statistics, Institutional Overview, Go-Live Readiness and Search. |
| **Academic** | Calendar and sessions, examination sessions, results desks and the approval chain, broadsheets, Senate schedule, publication, graduation, courses and structure, course spaces, teaching allocation, external examiners, College of Health Sciences, postgraduate desks. |
| **Students** | The register and Student 360, records & queries, matriculation, deferments, transfers, biodata changes, clearance, class lists, SIWES supervision, documents office, transcripts, certificates, hostel (housing), PG students. |
| **Admissions** | Admission settings, CAPS upload, candidate data, screening, Post-UTME CBT schedule and scores, merit list, Direct Entry screening, admissions report, postgraduate admissions. |
| **Finance** | Fee setup, payments, gateways, hanging payments, investigation, refunds, funding sources and NELFUND, vouchers, payroll, budget, tenders, requisitions, accounting, ledger, reconciliation, held scripts, College payment report. |
| **Staff** | Staff records, recruitment, leave, appraisal, movements, department staff, the two staff uploads. |
| **Services** | Circulation, stores, alumni, card printing/collection, hostel (support services). |
| **Accommodation** | The housing desk's six hostel screens. |
| **Reports** | Reports & Returns, Student Register, Staff Register. |
| **Administration** | Users & Roles, notification channels, data migration, platform, integrations/API keys, audit trail, security posture, backups/DR, governance, mail server, SMS gateway, release pipeline, cloud readiness, the ICT help desk screens. |
| **History** | (Lecturer only) Score Sheet History, Course History. |
| **Me** | Leave & Payslip, My Profile, ICT Support Tickets. |

Student menus use **Start here / Academic / Learning / Services / Account** (undergraduate) and **Overview / Academic / Finance / Research / Documents / Communication / Graduation / Profile** (postgraduate). The applicant menu uses **My application / Screening / Admission**; the postgraduate applicant **My application**; the external examiner **External Examiner**.

### 1.3 The home route and the office dashboards

`/` is a router (`frontend/src/app/page.tsx`). It reads `/api/v1/iam/me`, redirects single-purpose offices to their own home, and renders one of about eighteen office dashboards for the rest:

| Acting office | What `/` does |
|---|---|
| `applicant` | redirect → `/applicant` |
| `student` | redirect → `/student` (or `/college/student` for a College of Health Sciences student from 200 Level) |
| `admin` | redirect → `/admin` (Administrator Dashboard) |
| `vc` | redirect → `/overview` (Institutional Overview) |
| `library` | redirect → `/credentials/idcards` (Card Printing) |
| `provost`, `collegesecretary`, `financecontroller` | redirect → `/college/dashboard` |
| `mbbscoordinator` | redirect → `/college/coordinator` |
| `ictagent` | redirect → `/helpdesk` |
| `extexaminer` | redirect → `/examiner` |
| `dsa` | redirect → `/hostel` (Hostel Dashboard) |
| `ict`, `super` | Platform dashboard |
| `academic`, `dregistrar`, `records`, `dvc` | Academic dashboard |
| `registrar` | Registrar dashboard |
| `bursar` | Bursar dashboard |
| `lecturer` | Lecturer dashboard |
| `hod` | HOD dashboard |
| `dean`, `facultyofficer` | Dean dashboard |
| `exams`, `facultyexams` | Exams dashboard |
| `hrm` | HR dashboard |
| `services` | Clinic dashboard |
| `security` | Security dashboard |
| `audit`, `deputyaudit` | Audit dashboard |
| `housing` | Housing dashboard |
| `siwes` | SIWES dashboard |
| `pgschool` | PG School dashboard |
| `pgsecretary` | PG Secretary dashboard |
| any other | generic Office dashboard (placeholder, hard-coded "Session 2026/2027" tile) |

The session a dashboard uses is the CURRENT one from `/api/v1/ref/sessions`; when no session is CURRENT the literal `2026/2027` is used. §5 lists every dashboard's tiles.

### 1.4 Titles, breadcrumbs and badges

The page title and subtitle come from `frontend/src/lib/titles.ts` (the prototype's titles) overridden by the Shell's `OVERRIDES` table; a page may also pass a live title. Several subtitles are static prototype text — for example the student's Fees page says "2026/2027 session", Recruitment says "2026 cycle", Appraisal says "2026 exercise", Budget says "Financial year 2026" and Payment Investigation says "Unmatched settlement · teller slip BR/44821" — and are flagged where they occur in §4.

The breadcrumb reads *group › item* when the item label differs from the page title.

Badges on menu items are the **waiting counts** the API returns in `iam/me.waiting`: persons without a credential (`t/users`), pending biodata changes, admissions, clearance, transcripts, certificates and approvals counts, a "!" on Admission Settings when the next planned session has no policy in force, and a "!" on Matriculation when admitted students of the current session have no number. A closed group shows the sum of its items' counts. The badge fixtures written in `menus.ts` itself (for instance "7" on Hanging Payments or "12" on Reconciliation) are never rendered.

### 1.5 The office switcher

A person holding several offices chooses the acting office from the "Signed in as" select at the top of the sidebar. The choice is written to the `moaum_office` cookie and the page refreshes; every request then carries that office as `X-Active-Office`, and the API refuses an office the token does not carry. Switching office does not update `platform.session.active_office` (it is set once at sign-in); attribution on the audit spine follows the header, so it is still correct. Grants take effect at the next sign-in.

### 1.6 The fallback menu

An office the prototype drew no menu for gets the Shell's `FALLBACK` menu, labelled "Office": **Records** (Search, Dashboard) and **Me** (Leave & Payslip). At commit `8c2b6fa` exactly one office is in this position: the **Deputy Director of Audit** (`deputyaudit`). That office acts in payment vouchers, reconciliation, expenditure reads and reports, and reads the audit log, but reaches those screens only by typing the URL. Its Search item is refused by the API (§1.7).

### 1.7 Search

`/search` is on every staff menu, on the top bar as "Search records ⌘/", and on the `/` keyboard shortcut. It finds students, staff, courses and credentials by matriculation number, name, staff number, course code or verification code, writes every searched term to `people.search_log` ("Every search for a person is recorded against your account"), and opens the student or staff record. Its data call is `/api/v1/student/search`, guarded by the student module's readers. Ten offices carry the menu item but are refused: Provost, College Secretary, Finance Controller, MBBS Coordinator, Dean SPGS, Secretary SPGS, Support Services, SIWES Coordinator, ICT Support Agent and the Deputy Director of Audit (fallback). The "Open" button on a course hit and the "Verify" button on a credential hit are disabled ("The course screens are not on the portal yet" / "Verification is not on the portal yet").

### 1.8 Journey menus for students and applicants

Students and applicants do not choose an office. A student's menu is a journey: **Start here** (Dashboard, School Fees — Pay First), **Academic**, **Learning**, **Services**, **Account**. A postgraduate student receives the School's menu from the API (`me.menu`) instead. An applicant's menu follows the ten stages of the application — **My application**, **Screening**, **Admission** — and each screen tells the applicant what the next step is. A postgraduate applicant has a three-item menu whose third item, "Application Summary", is a PDF route rather than a page, and whose home id (`pg/home`) has no route — the portal opens at `/pg/portal`.

### 1.9 Menu items that do not work as labelled

Beyond the "(refused by API)" items of §2, four kinds of item mislead:

- **Placeholders** — items with no route: Platform / Platform & Integrations (`t/platform`) in the Administration group of the Super Administrator and the System Administrator (for the Director of ICT it is the home and resolves to `/`); the Chief Security Officer's "Verify a Card" (`t/idverify`) is that office's home and so resolves to `/`, but no card-verification screen exists anywhere.
- **Mislabelled** — the Examinations Officer's "CBT Sessions" opens the results module's Examination Sessions screen; there is no CBT delivery. The HRM home is titled "Staff movements" although it is the HR dashboard. "Cash Office & Assets" on the Bursar's menu opens the same Payment Investigation page as "Payment Investigation".
- **Duplicated** — Score Sheets, Score Entry and Upload Results (bulk) on the HOD and Dean menus all open `/results/sheets`; Card Collection and Lost & Replacement on the Security menu both open `/credentials/idcards`.
- **Partially refused** — Reports & Returns for a Dean, Faculty Officer or HOD opens, and the returns run cut to scope, but the due register, kept copies and "Keep a copy" are refused.

---

## 2 Complete navigation map, office by office

Each tree below is the office's menu exactly as `frontend/src/lib/menus.ts` lists it, group by group, with the URL the Shell resolves for the item. **Home** items resolve to `/` (the office dashboard of §1.3). Items are marked **(refused by API)** when the page's data calls are refused for that office (see *04 Role and Permission Matrix*, §4.1) and **(placeholder)** when no route exists. Route ids are given in the office heading only where they matter.

### 2.1 Super Administrator (`super`)

```text
Super Administrator — home: Setup Console → /
Overview
 → Setup Console → /  (home; renders the Platform dashboard)
 → Student Statistics → /stats
 → Search → /search
Academic
 → Post-UTME CBT Schedule → /admissions/putme
 → College of Health Sciences → /college
 → Result Pipeline → /results/pipeline
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Summer Semester → /summer
 → Summer Semester Fees → /finance/summer-fees
Students
 → Deferments → /deferments
 → Records & Queries → /records
Staff
 → Upload Lecturers → /people/lecturers
 → Upload Non-Academic Staff → /people/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Administration
 → Users & Roles → /people
 → Notification Channels → /notices
 → Data Migration → /migrations
 → Platform → (placeholder — no route; shows "Platform is still the prototype's screen")
 → Integrations → /api-keys
 → Audit Log → /audit
 → Security → /security
 → Backups & Recovery → /disaster-recovery
 → Governance → /governance
 → ICT Support Desk → /helpdesk
 → ICT Support Reports → /helpdesk/reports
 → ICT Support Settings → /helpdesk/settings
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Carry-over reconciliation → /carry-over-reconciliation  (V791)
Me
 → ICT Support Tickets → /tickets
```

### 2.2 System Administrator (`admin`)

```text
System Administrator — home: Administrator Dashboard → /admin
Overview
 → Administrator Dashboard → /admin
 → Student Statistics → /stats
 → Go-Live Readiness → /readiness
 → Institutional Overview → /overview
 → Search → /search
Academic
 → Teaching Allocation → /allocate
 → Approval Chain → /results/chain
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
Students
 → Records & Queries → /records
 → Clearance → /clearance
 → Student Records → /students
Admissions
 → Post-UTME CBT Schedule → /admissions/putme
 → Post-UTME Scores → /admissions/scores
 → Admissions → /admissions
Finance
 → Payment Gateways → /finance/gateways
 → Accounting & Books → /finance/accounting
 → Transactions & Accounts → /finance/ledger
 → Reconciliation → /finance/reconcile
 → Payment Investigation → /finance/exceptions
 → Fee Schedules → /finance/fees
Staff
 → Upload Lecturers → /people/lecturers
 → Upload Non-Academic Staff → /people/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Administration
 → Mail Server → /platform/mail
 → SMS Gateway → /platform/sms
 → Users & Roles → /people
 → Platform & Integrations → (placeholder — no route)
 → Security Posture → /security
 → Audit Trail → /audit
 → Data Governance → /governance
 → ICT Support Desk → /helpdesk
 → ICT Support Reports → /helpdesk/reports
 → ICT Support Settings → /helpdesk/settings
Me
 → ICT Support Tickets → /tickets
```

### 2.3 Director of ICT (`ict`)

```text
Director of ICT — home: Platform & Integrations → /
Overview
 → Platform & Integrations → /  (home; Platform dashboard)
 → Student Statistics → /stats
 → Search → /search
Academic
 → Upload or Create Faculties → /structure/faculties
 → Upload or Create Programmes → /structure/programmes
 → Upload or Create Departments → /structure/departments
 → Upload or Create Courses → /catalogue/upload
 → Migrate from Old Portal → /records/migration
 → Old Portal Uploads → /records/migration/uploads  (V771)
 → Course Registration Correction → /registration/corrections  (V772)
 → Summer Semester → /summer
Students
 → Student Records → /students
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Carry-over reconciliation → /carry-over-reconciliation  (V791)
Admissions
 → Post-UTME CBT Schedule → /admissions/putme
 → Post-UTME Scores → /admissions/scores
Portal Management
 → Session & Semester Setup → /calendar
 → Payment & Registration Windows → /ict/windows
 → Admission Status Checking → /ict/admission-checking
 → Examination Sessions → /examinations/sessions
Finance
 → Payment Gateways → /finance/gateways
Staff
 → Upload Lecturers → /people/lecturers
 → Upload Non-Academic Staff → /people/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Administration
 → Users & Roles → /people
 → Mail Server → /platform/mail
 → SMS Gateway → /platform/sms
 → Notifications → /notices
 → Security Posture → /security
 → API Management → /api-keys
 → Release Pipeline → /release  (static page)
 → Disaster Recovery → /disaster-recovery
 → Cloud Readiness → /cloud  (static page)
 → Audit Trail → /audit
 → Data Governance → /governance
 → ICT Support Desk → /helpdesk
 → ICT Support Reports → /helpdesk/reports
 → ICT Support Settings → /helpdesk/settings
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.4 ICT Support Agent (`ictagent`)

```text
ICT Support Agent — home: ICT Support Desk → /helpdesk
Overview
 → ICT Support Desk → /helpdesk
 → Search → /search  (refused by API)
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.5 Vice-Chancellor (`vc`)

```text
Vice-Chancellor — home: Institutional Overview → /overview
Overview
 → Institutional Overview → /overview
 → Student Statistics → /stats
 → Search → /search
Academic
 → Senate Business → /results/approvals
 → Graduation → /graduation
 → Research → /research/projects  (research grants register)
 → Summer Semester → /summer
Finance
 → Budget → /finance/budget
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Administration
 → Audit Trail → /audit
 → Data Governance → /governance
 → Security Posture → /security
Me
 → ICT Support Tickets → /tickets
```

### 2.6 Deputy Vice-Chancellor (Academic) (`dvc`)

```text
DVC (Academic) — home: Dashboard → /  (Academic dashboard)
Overview
 → Dashboard → /
 → Institutional Overview → /overview
 → Search → /search
Academic
 → Result Pipeline → /results/pipeline
 → Senate Schedule → /results/senate
 → Broadsheets → /results/broadsheet
 → Graduation → /graduation
 → Summer Semester → /summer
Students
 → Records & Queries → /records
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.7 Registrar (`registrar`)

```text
Registrar — home: Dashboard → /  (Registrar dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Institutional Overview → /overview
 → Search → /search
Academic
 → College of Health Sciences → /college
 → Senate Business → /results/approvals
 → Course Registration Correction → /registration/corrections  (V772: decide removals held for a result)
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Old Portal Uploads → /records/migration/uploads  (V771)
 → Summer Semester → /summer
Students
 → Deferments → /deferments
 → Matriculation → /matriculation
 → Matriculation Management → /matriculation/manage
 → Matriculation Number Format → /matriculation/config
 → Records & Queries → /records
 → Inter-Departmental Transfer → /transfers
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Carry-over reconciliation → /carry-over-reconciliation  (V791)
 → Student Records → /students
 → Biodata Changes → /students/biodata-changes
 → Certificates → /credentials/certificates
 → Clearance → /clearance
 → Documents Office → /credentials/documents
 → Transcripts → /credentials/transcripts
Admissions
 → Post-UTME CBT Schedule → /admissions/putme
 → Admissions → /admissions
 → Programme Eligibility → /admissions/eligibility
 → Programme Changes → /admissions/programme-changes
 → Screening Review → /admissions/screening-review
 → Admitted List → /admissions/applicants
Staff
 → Staff Records → /staff  (refused by API — payroll readers exclude registrar)
 → Recruitment → /hr/recruitment
 → Upload Non-Academic Staff → /people/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Administration
 → Data Governance → /governance
 → Audit Trail → /audit  (refused by API — auditlog OVERSIGHT excludes registrar)
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

> **Note:** The Registrar may also open Admission Settings, CAPS upload, candidate data, screening, PUTME scores, the merit list, Direct Entry screening (`/admissions/…`), Session & Semester Setup (`/calendar`) and the hostel desk (`/hostel`) by URL; the API admits the office but the menu does not list them.

### 2.8 Deputy Registrar (Academic Affairs) (`dregistrar`)

```text
Deputy Registrar (Academic Affairs) — home: Dashboard → /  (Academic dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search
Academic
 → Senate Schedule → /results/senate
 → Post-UTME CBT Schedule → /admissions/putme
 → Result Pipeline → /results/pipeline
 → Approval Chain → /results/chain
 → Broadsheets → /results/broadsheet
 → Old Portal Uploads → /records/migration/uploads  (V771)
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Summer Semester → /summer
Students
 → Deferments → /deferments
 → Matriculation → /matriculation
 → Matriculation Management → /matriculation/manage
 → Matriculation Number Format → /matriculation/config
 → Clearance → /clearance
 → Student Records → /students
 → Records & Queries → /records
 → Documents Office → /credentials/documents
 → Transcripts → /credentials/transcripts
 → Course Registration Correction → /registration/corrections  (V772: decide removals held for a result)
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Carry-over reconciliation → /carry-over-reconciliation  (V791)
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Staff
 → Upload Non-Academic Staff → /people/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.9 Academic Office (`academic`)

```text
Academic Office — home: Dashboard → /  (Academic dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search
Academic
 → College of Health Sciences → /college
 → Graduation → /graduation
 → Results to Senate → /results/approvals
 → Approval Chain → /results/chain
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Old Portal Uploads → /records/migration/uploads  (V771)
 → Summer Semester → /summer
Students
 → Deferments → /deferments
 → Matriculation → /matriculation
 → Matriculation Management → /matriculation/manage
 → Matriculation Number Format → /matriculation/config
 → Records & Queries → /records
 → Student Records → /students
 → Biodata Changes → /students/biodata-changes
 → Registered Students → /registration/class-list
 → Inter-Departmental Transfer → /transfers
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Carry-over reconciliation → /carry-over-reconciliation  (V791)
 → Clearance → /clearance
 → Documents Office → /credentials/documents
 → Transcripts → /credentials/transcripts
 → Certificates → /credentials/certificates
Admissions
 → Admission Settings → /admissions/settings
 → Programme Eligibility → /admissions/eligibility
 → Programme Changes → /admissions/programme-changes
 → Screening Review → /admissions/screening-review
 → Upload Applicants and Candidates → /admissions/caps
 → Upload Passport, DOB & O'Level → /admissions/candidate-data
 → Migrate Old-Portal Applicants → /admissions/migrate
 → Compute PUTME Score → /admissions/computed-screening
 → Screening Register → /admissions/screening
 → Post-UTME CBT Schedule → /admissions/putme
 → Upload PUTME Score → /admissions/scores
 → Merit List → /admissions/merit
 → Direct Entry Screening → /admissions/de-screening
 → Postgraduate Admissions → /admissions/postgraduate
 → Report on Post-UTME Registration → /admissions/applicants
 → Report on Admissions → /admissions
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.10 Exams and Records (`records`)

```text
Exams & Records — home: Dashboard → /  (Academic dashboard)
Overview
 → Dashboard → /
 → Search → /search
Academic
 → Post-UTME CBT Schedule → /admissions/putme
 → Validation Desk → /results/desk
 → Result Pipeline → /results/pipeline
 → College of Health Sciences → /college
 → Migrate from Old Portal → /records/migration
 → Old Portal Uploads → /records/migration/uploads  (V771)
 → Broadsheets → /results/broadsheet
 → Senate Schedule → /results/senate
 → Publication → /results/publish
 → Approval Chain → /results/chain
 → Graduation Records → /graduation
Students
 → Deferments → /deferments
 → Documents Office → /credentials/documents
 → Transcripts → /credentials/transcripts
 → Certificates → /credentials/certificates
 → Records & Queries → /records
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.11 Bursar (`bursar`)

```text
Bursar — home: Dashboard → /  (Bursar dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search
Students
 → Financial Clearance → /clearance
 → Records & Queries → /records
 → Summer Semester → /summer
Finance
 → Held Scripts → /finance/held-scripts
 → College Payment Report → /college/payments
 → Fee Setup and Schedule → /finance/fees
 → Old Fees History → /finance/legacy-fees
 → Payment Gateways → /finance/gateways
 → Hanging Payments → /finance/hanging
 → Payment Investigation → /finance/exceptions
 → Payments Query → /finance/payments
 → Payment History Upload → /finance/payments-history
 → Refunds & Credits → /finance/refunds
 → Funding Sources → /finance/sources
 → Sources & Wallets → /finance/nelfund
 → NELFUND Applicants → /finance/nelfund?tab=status
 → Match a Remittance → /finance/nelfund?tab=match
 → Payment Vouchers → /vouchers
 → Payroll → /payroll
 → Budget → /finance/budget
 → Tenders → /finance/tenders
 → Cash Office & Assets → /finance/exceptions  (same page as Payment Investigation)
 → Accounting & Books → /finance/accounting
 → Transactions & Accounts → /finance/ledger
 → Reconciliation → /finance/reconcile
 → Summer Semester Fees → /finance/summer-fees
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.12 Finance Controller, College of Health Sciences (`financecontroller`)

```text
Finance Controller (CHS) — home: Dashboard → /college/dashboard  (renders the Student Payment Report)
Overview
 → Dashboard → /college/dashboard
 → Student Statistics → /stats
 → Search → /search  (refused by API)
Finance
 → Student Payment Report → /college/payments
 → Fee Setup and Schedule → /finance/fees  (refused by API — finance READERS exclude financecontroller)
Academic
 → College Overview → /college
 → Professional Examinations → /college/examinations
 → College Calendar → /college/calendar
Students
 → Postings → /college/postings
 → Logbooks → /college/supervision
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.13 Director of Internal Audit (`audit`)

```text
Director of Internal Audit — home: Payment Vouchers → /  (Audit dashboard)
Overview
 → Payment Vouchers → /
 → Search → /search
Students
 → Records & Queries → /records
Finance
 → A Voucher in Full → /vouchers
 → Revenue & Student Income → /audit/revenue
 → Ledger → /finance/ledger
 → Reconciliation → /finance/reconcile
 → Payroll Variance → /payroll/variance
 → Assets Register → /audit/assets
Staff
 → Staff Movements → /audit/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.14 Deputy Director of Audit (`deputyaudit`) — fallback menu

```text
Office (fallback) — home: Dashboard → /  (Audit dashboard)
Records
 → Search → /search  (refused by API)
 → Dashboard → /
Me
 → Leave & Payslip → /me
```

> **Note:** The office has no menu of its own. It may act on `/vouchers` (WITH_DEPUTY and WITH_AUDITOR desks), `/finance/reconcile`, `/finance/ledger`, `/finance/accounting` (read), `/stores` (read), `/finance/tenders` and `/finance/budget` (read), `/reports`, `/audit` and `/governance` (read) by typing the URL. Status: PARTIALLY IMPLEMENTED (menu missing).

### 2.15 Director of Human Resource Management (`hrm`)

```text
Director of HRM — home: Movements → /  (HR dashboard; titled "Staff movements")
Overview
 → Movements → /
 → Search → /search
Students
 → Records & Queries → /records
Finance
 → Payroll → /payroll
Staff
 → Open a Movement → /hr/movements
 → Staff Records → /staff
 → Recruitment → /hr/recruitment
 → Leave Requests → /hr/leave
 → Appraisal → /hr/appraisal
 → Upload Non-Academic Staff → /people/staff
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.16 Provost, College of Health Sciences (`provost`)

```text
Provost (CHS) — home: Dashboard → /college/dashboard
Overview
 → Dashboard → /college/dashboard
 → Student Statistics → /stats
 → Search → /search  (refused by API)
Academic
 → Student Payment Report → /college/payments
 → College Overview → /college
 → Professional Examinations → /college/examinations
 → College Calendar → /college/calendar
Students
 → Deferments → /deferments
 → Postings → /college/postings
 → Logbooks → /college/supervision
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.17 College Secretary, College of Health Sciences (`collegesecretary`)

```text
College Secretary (CHS) — home: Dashboard → /college/dashboard
Overview
 → Dashboard → /college/dashboard
 → Student Statistics → /stats
 → Search → /search  (refused by API)
Academic
 → Student Payment Report → /college/payments
 → College Overview → /college
 → Professional Examinations → /college/examinations
 → College Calendar → /college/calendar
Students
 → Deferments → /deferments
 → Postings → /college/postings
 → Logbooks → /college/supervision
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.18 MBBS Coordinator, College of Health Sciences (`mbbscoordinator`)

```text
MBBS Coordinator — home: Dashboard → /college/coordinator
Overview
 → Dashboard → /college/coordinator
 → Search → /search  (refused by API)
Academic
 → Score Sheet → /college/scoresheets
 → Professional Examination → /college/examinations
 → College Calendar → /college/calendar
 → College Overview → /college
Students
 → Postings → /college/postings
 → Logbooks → /college/supervision
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.19 Dean (`dean`)

```text
Dean — home: Dashboard → /  (Dean dashboard)
Overview
 → Dashboard → /
 → Search → /search
Academic
 → Teaching Allocation → /allocate
 → Result Desk → /results/desk
 → Faculty Board → /results/approvals
 → Result Pipeline → /results/pipeline
 → Broadsheet → /results/broadsheet
 → Approval Chain → /results/chain
 → Graduation List → /graduation
 → Score Entry → /results/sheets
 → Upload Results (bulk) → /results/sheets  (same page)
 → My Score Sheets → /results/sheets  (same page)
 → Who May Register It → /eligibility
 → Course Spaces → /lms
 → Upload Material → /lms?tab=upload
 → Research in the Faculty → /research/projects  (refused by API — grants readers exclude dean)
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Summer Semester → /summer
Students
 → Deferments → /deferments
 → Faculty Clearance → /clearance
 → Records & Queries → /records
 → Students → /students
 → Registered Students → /registration/class-list
 → Transfer carry-over clearance → /transfer-clearance  (V789)
Admissions
 → PG Admissions → /admissions/postgraduate
Finance
 → Faculty Budget → /finance/budget  (refused by API — budget readers exclude dean)
 → Requisitions → /finance/requisitions
Reports
 → Reports & Returns → /reports  (returns open cut to scope; due register and "Keep a copy" refused by API)
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.20 Faculty Officer (`facultyofficer`)

```text
Faculty Officer — home: Result Desk → /  (Dean dashboard)
Overview
 → Result Desk → /
 → Search → /search
Academic
 → Result Pipeline → /results/pipeline
 → Broadsheet → /results/broadsheet
 → Approval Chain → /results/chain
 → Score Sheets → /results/sheets
Students
 → Deferments → /deferments
 → Records & Queries → /records
 → Students → /students
 → Registered Students → /matriculation  (the faculty-list desk of matriculation)
Reports
 → Reports & Returns → /reports  (due register and "Keep a copy" refused by API)
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.21 Faculty Examinations Officer (`facultyexams`)

```text
Faculty Exams Officer — home: Scrutiny Desk → /  (Exams dashboard)
Overview
 → Scrutiny Desk → /
 → Search → /search
Academic
 → Result Pipeline → /results/pipeline
 → Broadsheet → /results/broadsheet
 → Approval Chain → /results/chain
 → Score Sheets → /results/sheets
 → Examinations → /examinations/sessions
Students
 → Records & Queries → /records
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.22 Head of Department (`hod`)

```text
Head of Department — home: Dashboard → /  (HOD dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search
Academic
 → Teaching Allocation → /allocate
 → Department Courses → /catalogue
 → Programme Structure → /catalogue/structure
 → Result Desk → /results/desk
 → Departmental Approvals → /results/approvals
 → Result Queries → /results/queries
 → Result Pipeline → /results/pipeline
 → Broadsheet → /results/broadsheet
 → Approval Chain → /results/chain
 → Score Sheets → /results/sheets
 → Score Entry → /results/sheets  (same page)
 → Upload Results (bulk) → /results/sheets  (same page)
 → Who May Register It → /eligibility
 → Course Spaces → /lms
 → Upload Material → /lms?tab=upload
 → My Teaching & Timetable → /me/teaching
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
 → Summer Semester → /summer
Students
 → Deferments → /deferments
 → Department Clearance → /clearance
 → Inter-Departmental Transfer → /transfers
 → Transfer carry-over clearance → /transfer-clearance  (V789)
 → Records & Queries → /records
 → SIWES Supervision → /siwes
 → Registered Students → /registration/class-list
 → Students → /students
Admissions
 → PG Admissions → /admissions/postgraduate
Finance
 → Requisitions → /finance/requisitions  (refused by API — requisition readers/raisers exclude hod)
Staff
 → Department Staff → /hod/staff
 → Leave Requests → /hr/leave
 → Appraisal → /hr/appraisal
Reports
 → Reports & Returns → /reports  (due register and "Keep a copy" refused by API)
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.23 Examinations Officer (Programme) (`exams`)

```text
Exams Officer — home: Dashboard → /  (Exams dashboard)
Overview
 → Dashboard → /
 → Search → /search
Academic
 → CBT Sessions → /examinations/sessions  (mislabelled: opens the results Examination Sessions; no CBT delivery exists)
 → Question Bank → /exams/question-bank
 → Score Sheets → /results/sheets
 → Approval Chain → /results/chain
 → Verification Queue → /results/approvals
 → Result Queries → /results/queries
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
Students
 → Records & Queries → /records
 → Examination Roll → /registration/class-list
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.24 Lecturer (`lecturer`)

```text
Lecturer — home: Dashboard → /  (Lecturer dashboard)
Overview
 → Dashboard → /
 → Notifications → /me/notices
 → Search → /search
Academic
 → My Courses & Timetable → /me/teaching
 → Score Sheets → /results/sheets
 → Course Spaces → /lms
 → Upload Material → /lms?tab=upload
 → My Projects → /research/projects  (refused by API — grants readers exclude lecturer)
Students
 → Registered Students → /registration/class-list
 → Postings I Supervise → /college/supervision
 → My SIWES Students → /me/siwes
History
 → Score Sheet History → /results/sheets/history
 → Course History → /me/courses
Me
 → My Profile → /me/profile
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.25 SIWES Coordinator (`siwes`)

```text
SIWES Coordinator — home: Dashboard → /  (SIWES dashboard)
Overview
 → Dashboard → /
 → Search → /search  (refused by API)
Students
 → SIWES Supervision → /siwes
 → My SIWES Students → /me/siwes
Me
 → ICT Support Tickets → /tickets
```

### 2.26 Dean, School of Postgraduate Studies (`pgschool`)

```text
Dean, Postgraduate School — home: Dashboard → /  (PG School dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search  (refused by API)
Academic
 → Courses → /admissions/postgraduate/courses
 → Calendar → /admissions/postgraduate/calendar
 → School Board → /admissions/postgraduate/board
 → Course Results → /admissions/postgraduate/results
 → External Examiners → /admissions/postgraduate/examiners  (the School's roster)
 → Examination Panels → /admissions/postgraduate/research?stage=DRAFT_SUBMITTED
 → Graduation List → /graduation  (refused by API — graduation readers exclude pgschool)
 → Results Broadsheet → /results/broadsheet  (refused by API — results READERS exclude pgschool)
 → Research Desk → /admissions/postgraduate/research
 → Thesis Clearance → /admissions/postgraduate/clearance
 → External Examiners → /examiners  (the University's external-examiner workspace)
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
Students
 → Deferments → /deferments
 → PG Students → /admissions/postgraduate/students
Admissions
 → Admissions → /admissions/postgraduate
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.27 Secretary, School of Postgraduate Studies (`pgsecretary`)

```text
Secretary, Postgraduate School — home: Dashboard → /  (PG Secretary dashboard)
Overview
 → Dashboard → /
 → Student Statistics → /stats
 → Search → /search  (refused by API)
Academic
 → Courses → /admissions/postgraduate/courses
 → Calendar → /admissions/postgraduate/calendar
 → Registration → /admissions/postgraduate/registration
 → Course Examinations → /admissions/postgraduate/examinations
 → Research Seminars → /admissions/postgraduate/research?stage=PROPOSAL_APPROVED
 → Panels & Viva → /admissions/postgraduate/research?stage=DRAFT_SUBMITTED
 → External Examiners → /admissions/postgraduate/examiners
 → Thesis Clearance → /admissions/postgraduate/clearance
 → Course Results → /admissions/postgraduate/results
 → Results to Senate → /admissions/postgraduate/senate
 → Results Broadsheet → /results/broadsheet  (refused by API)
 → Graduation List → /graduation  (refused by API)
 → External Examiners → /examiners
 → Examiner Appointments → /examiners/appointments
 → Project Assignments → /examiners/projects
 → Assessments → /examiners/assignments
 → Examiner Reports → /examiners/reports
Students
 → Deferments → /deferments
 → PG Students → /admissions/postgraduate/students
Admissions
 → Admissions → /admissions/postgraduate
Finance
 → Fees → /finance/fees  (refused by API — finance READERS exclude pgsecretary; PG fees are set through the PG card on that page, which the office cannot load)
Reports
 → Reports & Returns → /reports
 → Student Register → /reports/students
 → Staff Register → /reports/staff
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.28 External Examiner (`extexaminer`)

```text
External Examiner — home: Dashboard → /examiner
External Examiner
 → Dashboard → /examiner
 → My Projects → /examiner/projects
 → Pending Reviews → /examiner/projects?filter=pending
 → Submitted Reviews → /examiner/projects?filter=submitted
 → My Profile → /examiner/profile
```

### 2.29 Deputy Registrar (Housing, Welfare and Passages) (`housing`)

```text
Housing & Welfare — home: Housing & Welfare → /  (Housing dashboard)
Overview
 → Housing & Welfare → /
 → Search → /search
Students
 → Records & Queries → /records
Staff
 → Staff Records → /staff  (refused by API — payroll readers exclude housing)
Accommodation
 → Hostel Dashboard → /hostel
 → Application Window & Rules → /hostel/window
 → Hostel Inventory → /hostel/inventory
 → Applications & Waitlist → /hostel/applications
 → Occupancy & Check-in → /hostel/occupancy
 → Checkout & Clearance → /hostel/clearance
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.30 Dean of Student Affairs (`dsa`)

```text
Dean of Student Affairs — home: Hostel Dashboard → /hostel
Overview
 → Hostel Dashboard → /hostel
 → Search → /search
Hostel Setup
 → Hostels, Rooms & Categories → /hostel/inventory
 → Import Hostels & Rooms → /hostel/import
 → Application Window & Rules → /hostel/window
Allocation & Occupancy
 → Applications & Waitlist → /hostel/applications
 → Occupancy & Check-in → /hostel/occupancy
 → Special Allocations → /hostel/special
 → Checkout, Transfers & Clearance → /hostel/clearance
 → Discipline & Room Swaps → /hostel/discipline
Reports
 → Occupancy Accountability → /hostel/accountability
 → Hostel Fees (read) → /hostel/finance
 → Audit Trail → /audit
 → Partnerships → /partnerships
 → Identity Completion → /identity/completion
Me
 → Support Escalations → /helpdesk/office
 → My Profile → /me/profile
 → My Identity → /me/identity
```

The Dean lands on the hostel dashboard itself (`/` redirects to `/hostel`, `lib/home-routes.ts`), where the blood-group and staff identity prompts of the dashboard are asked. The University's hostel workbook is uploaded at **Hostel Setup → Import Hostels & Rooms** (also the **Import** button on the dashboard): read and previewed in the browser, then committed without duplicates (V290, V705).

### 2.31 Support Services (`services`)

```text
Support Services — home: Clinic → /clinic
Overview
 → Clinic → /clinic
 → Search → /search  (refused by API)
Students
 → Student Clearance → /clearance
 → Hostel Accommodation → /hostel
Finance
 → Requisitions → /finance/requisitions  (refused by API)
 → Tenders → /finance/tenders  (refused by API)
Services
 → Library Circulation → /library/circulation
 → Stores & Assets → /stores  (refused by API)
 → Alumni Register → /alumni  (refused by API — alumni readers exclude services)
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.32 Chief Security Officer (`security`)

```text
Chief Security Officer — home: Verify a Card → /  (Security dashboard)
Overview
 → Verify a Card → /  (placeholder label — no card-verification screen exists; the home renders the Security dashboard)
 → Search → /search
Students
 → Records & Queries → /records
Services
 → Card Collection → /credentials/idcards
 → Lost & Replacement → /credentials/idcards  (same page)
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.33 Librarian (`library`)

```text
Librarian — home: Card Printing → /credentials/idcards
Overview
 → Card Printing → /credentials/idcards
 → Search → /search
Students
 → Records & Queries → /records
 → Library Clearance → /clearance
Services
 → Circulation → /library/circulation
 → Stock & Acquisitions → /stores  (refused by API — stores readers exclude library)
Me
 → Leave & Payslip → /me
 → ICT Support Tickets → /tickets
```

### 2.34 Student — undergraduate (`student`)

```text
Student — home: Dashboard → /student
Start here
 → Dashboard → /student
 → School Fees — Pay First → /student/fees
Academic
 → Deferment → /student/deferment
 → Course Registration → /student/register
 → Summer Semester → /student/summer   (only while the Summer is the student's, V735, V779)
 → Registration History → /student/registration-history
 → Results → /student/results
 → Result Broadsheet → /student/broadsheet
 → Result Query → /student/query
 → Carryover → /student/carryover
 → Inter-Departmental Transfer → /student/transfer
 → My Documents → /student/documents
Learning
 → My Courses → /student/courses
 → Timetable → /student/timetable
 → Attendance → /student/attendance
 → Examinations → /student/exams
Services
 → Wallet & Funding → /student/wallet
 → Hostel → /student/hostel
 → Library → /student/library
 → Identity Card → /student/idcard
 → Health → /student/health
 → Help & Requests → /student/support
 → ICT Support Tickets → /tickets
Account
 → Profile → /student/profile
 → Biodata → /student/biodata
 → Notifications → /student/notifications
```

A College of Health Sciences student from 200 Level lands on `/college/student` (views Dashboard / Fees & payments / Course registration / Postings & logbook / Results history) and keeps the same menu.

### 2.35 Postgraduate student (`pgstudent` menu, office `student`)

```text
Postgraduate Student — home: Dashboard → /student
Overview
 → Dashboard → /student
Academic
 → Deferment → /student/deferment
 → Course Registration & Results → /student/pg-courses
 → Academic Progress → /student/pg-progress
 → My Documents → /student/documents
Finance
 → School Fees & Payments → /student/fees
 → Wallet & Funding → /student/wallet
Research
 → Research & Thesis → /student/research
Documents
 → Identity Card → /student/idcard
 → Library → /student/library
Communication
 → Notifications → /student/notifications
 → Help & Requests → /student/support
 → ICT Support Tickets → /tickets
Graduation
 → Graduation & Clearance → /student/graduation
Profile
 → My Profile → /student/profile
 → Biodata → /student/biodata
 → Health → /student/health
```

### 2.36 Applicant (`applicant`)

```text
Applicant — home: Overview → /applicant
My application
 → Overview → /applicant
 → Application Form → /applicant/apply
 → Application Fee → /applicant/fee
Screening
 → Screening Slip → /applicant/screening
 → Screening Result → /applicant/score
Admission
 → Admission Status → /applicant/status
 → Accept Your Offer → /applicant/accept
 → Document Clearance → /applicant/clearance
 → Matriculation → /applicant/matric
```

### 2.37 Postgraduate applicant (`pgapplicant` menu, office `applicant`)

```text
Postgraduate Applicant — home: pg/home (no route — placeholder; the portal opens at /pg/portal)
My application
 → Dashboard → /pg/portal
 → Apply Form → /pg/apply
 → Application Summary → /pg/summary/pdf  (a PDF route, not a page)
```

### 2.38 Screens on no menu

The following real screens are reached from buttons, links, QR codes or by URL only: `/students/{id}` (Student 360), `/deferments/{id}` and `/deferments/returns`, `/matriculation/faculty/{code}`, `/results/sheets/{id}`, `/examiners/{id}`, `/examiners/projects/{id}`, `/examiners/assignments/{id}`, `/examiners/rubrics`, `/examiner/projects/{id}`, `/lms/{offering}`, `/hostel/allocations/{id}`, `/hostel/students/{id}`, `/helpdesk/tickets/{id}`, `/tickets/new`, `/tickets/{id}`, `/support` (Help & requests desk — on no office menu at all), `/credentials/documents/requests`, `/credentials/documents/requests/{id}`, `/credentials/documents/register`, `/credentials/documents/settings`, `/admissions/putme/setup`, `/admissions/putme/candidates`, `/admissions/putme/batches/{id}`, `/admissions/putme/checkin`, `/admissions/screened`, `/admissions/screening/{batch}`, `/reports/{slug}/view`, `/reports/snapshots/{id}`, `/stats/students`, `/transfers/memo`, `/college/student`, `/student/form`, `/student/receipt/{reference}`, `/student/results/{session}/{semester}`, `/student/courses/{offering}`, `/student/transfer/letter/{id}`, `/account/password`, `/me/notices` (menu item on the lecturer menu only), `/ethics` (static), and the public pages `/login`, `/login/first`, `/login/forgot`, `/login/reset`, `/login/activate`, `/apply`, `/pg/referee/{token}`, `/track`, `/documents/d/{token}` and every `/verify/…` page.

---

## 3 Module catalogue

Every module is described against the same 22 points, as a two-column table, followed by one implementation-status line. "None" means nothing exists in the code for that point. Office codes are those of *04 Role and Permission Matrix*; guard constant names are the ones in the controllers. Every state table named is on the audit spine unless stated (see *08 Database Reference*).

### 3.1 Dashboard and home

| Point | Content |
|---|---|
| Purpose | `/` routes each office to its home and renders a read-only dashboard over the office's own modules; `/overview` and `/admin` draw the institutional read model as charts. |
| Users / roles | Every signed-in office; `/api/v1/reporting/overview` is `MANAGEMENT` (ict, admin, super, vc, dvc, registrar, dregistrar, academic, audit, bursar); HOD/Dean homes read `/hod/dashboard` (hod) and `/dean/dashboard` (dean, facultyofficer, super); the Provost dashboard endpoint has no frontend. |
| Navigation | Overview → Dashboard (every menu, various labels) → `/`; Administrator Dashboard → `/admin`; Institutional Overview → `/overview` (admin, dvc, registrar, vc). |
| Dashboard | This module *is* the dashboards; see §5 for every tile. |
| Main features | Office routing; ~18 office dashboards; StatsPanel (student statistics) embedded on Platform, Registrar, Academic, Bursar, HOD, PG and Overview; Overview charts (result sets, students by level/faculty, week-by-week, grade spread); Administrator scope re-cut by faculty. |
| Create | None. |
| View | Tiles, tables and charts; "desks" link panels. |
| Edit | None (the Platform dashboard hosts the People shortcuts and the Danger zone, which belong to §3.5 and §3.56). |
| Delete / deactivate | None. |
| Search | None (the top-bar search is §3.4). |
| Filters | Session and semester pickers on `/overview`; Scope buttons (University / faculty) on `/admin`. |
| Reports | None; tiles link to the returns and registers. |
| Export | DTable Print only; charts are inline SVG. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | None. |
| Validation rules | None. |
| Security | No scope cut on `/reporting/overview` (VC-level offices only); HOD/Dean homes resolve their unit from the grant scope, else the lecturer grant, else the staff record ("not tied to a department yet" when none). |
| Audit trail | Reads only. |
| Related modules | Every module; Statistics (§3.55); Reports (§3.54). |
| Common errors | "Your Head-of-Department office is not tied to a department yet" / "Your Dean office is not tied to a faculty yet"; an empty Overview when no session is CURRENT or no examination session is open. |
| Troubleshooting | Set the scope on the office grant (Users & Roles → Grant an office → "Which one"); make a session CURRENT on `/calendar`; open the examination session. |

**Status:** IMPLEMENTED — office routing, Overview and Administrator desks; PLACEHOLDER — the generic Office dashboard (hard-coded "Session 2026/2027"), the Registrar dashboard's "Council and Senate" sittings ("No sitting recorded") and its static NDPA-due note; PARTIALLY IMPLEMENTED — the Bursar dashboard's NELFUND and Held-scripts pills are always "Open", the HR dashboard's "Staff records" link opens `/people/lecturers`, and the Provost dashboard read model has no page.

### 3.2 Sign-in and account

| Point | Content |
|---|---|
| Purpose | One sign-in door for staff, students, applicants and postgraduate applicants; HS256 JWT bound to a server-side session; forgot/reset; forced change of a first password; Keycloak SSO with MFA (coded); bootstrap of the first account. |
| Users / roles | Public: sign-in, bootstrap, offices, forgot, reset, SSO start/callback, student/applicant/PG sign-in. Any signed-in person: sign-out, own sessions, change password. Student only: `/student-auth/sign-out`, `/student-auth/change-password`. Registry opens a student account (registrar, dregistrar, academic, records, ict, super). |
| Navigation | No menu item; `/login` and its links ("Forgot your password?", "First account", "Post UTME Registration", "Postgraduate application", "Verify a payment or receipt"); `/account/password` after a `mustChange` sign-in; sign-out in the sidebar foot. |
| Dashboard | None. |
| Main features | Identifier-shape routing to the right door; lockout (5 failures → 15 minutes); 12-hour session; deploy floor (sessions issued before the API restarted are refused); applicant password carried over to the student account; migrated students sign in with their own number as first password; reset token hashed, one hour, single use. |
| Create | Bootstrap (`/login/first`) creates the first person with registrar, academic, ict and super. |
| View | Sign-in hint names what the identifier looks like. |
| Edit | Change password (staff ≥ 10 characters, not containing the username; student ≥ 8). |
| Delete / deactivate | Sign-out ends the session; an ended person (`iam.person.ended_on`) is refused at the door. |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | None. |
| Notifications | "Reset your MOAUM password" (email + SMS) on a forgot request. Sign-in, lockout, change and bootstrap send nothing. |
| Approval workflow | None. |
| Statuses | `iam.sign_in_event.outcome`: SIGNED_IN, BAD_PASSWORD, UNKNOWN, LOCKED, SIGNED_OUT written (MUST_CHANGE, ENDED never written); credential events SET, RESET, CHANGED. |
| Validation rules | Username 3–200 lower-case, unique; bcrypt cost 12 (`$2…$12$`); `X-Active-Office` must be one of the token's offices; session id 32 bytes. |
| Security | Token in an httpOnly cookie (`moaum_session`); office in a readable cookie; CSRF disabled (stateless API); per-connection limits on `/auth/forgot`, `/auth/reset` and sign-in (V359); a Registrar cannot end another person's session; `/api/v1/platform/status` is public. |
| Audit trail | `iam.credential_event` attached; sign-in events are the log itself (exempt); failed attempts are written before the refusal so the lockout survives the rollback. |
| Related modules | Identity & accounts (§3.5); Applicant portal (§3.18); PG applicant portal (§3.19); External examiners (§3.22 — activation). |
| Common errors | "That username and password do not match an account."; "This account is locked after repeated failures; try again after HH:MM."; "No portal account has been opened for this number yet."; "The portal was updated. Sign in again."; "The office 'x' is not one this token carries"; "This reset link has expired or was already used." |
| Troubleshooting | Users & Roles → Reset password clears a lock; Student 360 → Portal account opens a student account; sign out and in after a grant changes; a reset mail needs an email on the person and a mail provider (§3.3). |

**Status:** IMPLEMENTED — password sign-in, one-door routing, student/applicant doors, forgot/reset, forced change, bootstrap, deploy floor; IMPLEMENTED (code) / NOT DEPLOYED — Keycloak SSO; PARTIALLY IMPLEMENTED — own-sessions list and end (backend only); NOT IMPLEMENTED — rate limiting, Registrar ending another's session; the sign-in card's matric-number hint regex predates the V263 number format.

### 3.3 Notices (outbox and my notifications)

| Point | Content |
|---|---|
| Purpose | The transactional outbox every module writes to (`platform.queue_notice`), the dispatcher that sends by SMTP, eBulkSMS or an HTTP relay, the office screens that show the outbox and retry failures, and the recipient's own list. |
| Users / roles | Outbox read: ict, admin, super, registrar; retry: ict, admin, super; mail/SMS settings `KEEPERS` = ict, admin, super; `/me/notices` any authenticated non-student; students read theirs on `/student/notifications` and the dashboard. |
| Navigation | Administration → Notifications (ict) / Notification Channels (super) → `/notices`; Mail Server → `/platform/mail`; SMS Gateway → `/platform/sms` (ict, admin); Overview → Notifications → `/me/notices` (lecturer only); Account → Notifications → `/student/notifications`. |
| Dashboard | Tiles Waiting / Sent today / Failed / Sent, all time; the Platform dashboard's "The outbox" panel. |
| Main features | Queue → dispatch every `MOAUM_NOTICES_EVERY_MS` (60 s) in batches of 50, up to 5 attempts; SMTP with branded HTML; eBulkSMS with 234-normalised numbers; generic/Termii/Resend relays; attachments up to 15 MB (kept returns); requeue of FAILED rows. |
| Create | Only modules create notices. |
| View | Outbox table (When, To, Notice, Channel, Attempts, State); `/me/notices` with All / This week / By email / Not delivered tiles and expandable bodies. |
| Edit | Mail and SMS settings (host, port, encryption, account, password/API key pasted once). |
| Delete / deactivate | "Clear the password" / "Clear the API key"; SMS "Send SMS notices through eBulkSMS" checkbox. |
| Search | `/me/notices` search box and Channel filter. |
| Filters | Channel (Email and SMS / Email / SMS). |
| Reports | None. |
| Export | DTable Print only. |
| Notifications | This module is the transport; it originates none. |
| Approval workflow | None. |
| Statuses | `platform.notice.state` QUEUED → SENT / FAILED (after the fifth failure); channel EMAIL / SMS. |
| Validation rules | Encryption STARTTLS/SSL/NONE; ports 1–65535; sender id ≤ 11; a blank recipient queues nothing; a password needs `MOAUM_CONFIG_KEY` (or the HMAC secret) to encrypt. |
| Security | Secrets encrypted at rest with pgcrypto; screens learn only "set"; outcome written as NOBODY/`ict` "notice dispatch". |
| Audit trail | `platform.notice`, `notice_attachment` attached; settings tables exempt, their SET/CLEARED events attached. |
| Related modules | Every module that notifies (§8); Platform (§3.56). |
| Common errors | Notices stay "Queued" (no provider); "Failed" with `provider answered 4xx` or `AuthenticationFailedException`; "No passphrase to encrypt the password with". |
| Troubleshooting | Set SMTP on Mail Server or enable eBulkSMS or set the relay URLs; fix the credential and "Put all n failed back in the queue"; set `MOAUM_CONFIG_KEY`. |

**Status:** IMPLEMENTED — outbox, dispatcher, settings screens, my notifications; PARTIALLY IMPLEMENTED — the outbox screen's "provider wired" indicator reads only the relay URLs (it can say "No provider is wired" while SMTP/eBulkSMS are delivering) and the Mail Server footer note about SMTP "not yet enabled" is stale; CONFIGURED BUT UNUSED — `platform.idempotency_key`, `platform.processed_event`.

### 3.4 Search

| Point | Content |
|---|---|
| Purpose | One box that finds a student, a member of staff, a course or a credential and opens the record. |
| Users / roles | The menu item is on every staff menu; the data call `/api/v1/student/search` is guarded by the student module's readers (academic, registrar, dregistrar, dvc, vc, records, dean, hod, exams, facultyexams, facultyofficer, ict, admin, super, bursar, library, security, housing, hrm, audit, lecturer). |
| Navigation | Overview → Search → `/search`; top bar "Search records ⌘/"; the `/` key. |
| Dashboard | None; hit counts on the kind tabs. |
| Main features | Kind tabs Everything / Students / Staff / Courses / Credentials; "Exact match on {identifier}" note with Open; recent searches (localStorage); every search logged. |
| Create | None. |
| View | Per-kind panels (Identifier, Name, Detail, Status, Action); student and staff rows open modals. |
| Edit | None. |
| Delete / deactivate | None. |
| Search | The whole module. |
| Filters | `?kind=`. |
| Reports | None; `people.search_log` has no reader ("the Registrar reviews the log quarterly" is a comment, not a screen). |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | None. |
| Validation rules | LIKE wildcards escaped. |
| Security | Refused for provost, collegesecretary, financecontroller, mbbscoordinator, pgschool, pgsecretary, services, siwes, ictagent and deputyaudit although the item is on their menus; available to lecturer, security and hrm. |
| Audit trail | `people.search_log` (kind, term, hits) attached. |
| Related modules | Student records (§3.23); Staff (§3.46); Public verification (§3.53). |
| Common errors | "You do not have access to that" for the ten refused offices; course "Open" and credential "Verify" buttons disabled. |
| Troubleshooting | Search as an office in the reader list; verify a credential at `/verify/document` instead. |

**Status:** IMPLEMENTED — students and staff; PARTIALLY IMPLEMENTED — course and credential hits found but their buttons are disabled with stale text; menu/guard mismatch for ten offices.

### 3.5 Identity and accounts (Users & Roles, staff uploads)

| Point | Content |
|---|---|
| Purpose | Create a person, give them a sign-in, grant offices under an instrument with a scope, end grants, onboard teaching and non-academic staff in bulk. |
| Users / roles | `READERS` registrar, dregistrar, hrm, ict, admin, super, audit; `CREDENTIALS` registrar, dregistrar, ict, admin, super; `GRANTORS` registrar, dregistrar, vc, super, ict, admin; `STAFF_LOADERS` registrar, dregistrar, hrm, ict, admin, super; lecturer import ict, super, admin, registrar, dregistrar. |
| Navigation | Administration → Users & Roles → `/people` (super, ict, admin); Staff → Upload Lecturers → `/people/lecturers` (super, ict, admin); Staff → Upload Non-Academic Staff → `/people/staff` (super, ict, admin, registrar, dregistrar, hrm); Platform dashboard shortcuts `/people?new=person`, `/people?new=grant`. |
| Dashboard | Tiles Accounts / Staff accounts / Holding two offices / Grants expiring in 30 days; "People and access" panel on the Platform dashboard. |
| Main features | New person; Contact; Create/Reset credential (first password ≥ 10, `must_change`); Grant an office with scope kind and "Which one"; End a grant with a dated reason; lecturer import (person + sign-in `P<PNO>` + lecturer office + establishment record, chunks of 25, idempotent); non-academic dry run then load (no sign-in, no office); edit/delete lecturers; unit register. |
| Create | POST `/iam/persons`; `/iam/persons/{id}/office-assignments`; `PUT …/credential`; `/iam/lecturers/import`; `/iam/staff/import`. |
| View | "People on the register" and "Staff accounts and the offices they hold"; "Teaching staff on record" (first 500); "Non-Academic Staff" and "The Unit Register" tabs. |
| Edit | Contact; Edit lecturer (department move re-scopes the office); Reset password. |
| Delete / deactivate | End a grant (never deleted); Delete selected lecturers (kept when they already teach). Ending a person from the UI is NOT IMPLEMENTED. |
| Search | "Find a person" (name, staff number, username); lecturer search; staff search. |
| Filters | None beyond search. |
| Reports | Staff register (§3.54). |
| Export | The nominal-roll templates "Nominal roll template - Academic (Teaching) staff.xlsx", "… - Senior non-teaching staff.xlsx" and "… - Junior staff.xlsx" (the roll's columns and an Instructions sheet); "Download the result (.xlsx)" of a roll's check or upload. |
| Notifications | None (the first password is told out of band). |
| Approval workflow | None — any grantor may grant any office including `super`; no two-person rule. |
| Statuses | Person: active / ended; grant: live while `valid_from ≤ today ≤ valid_to`; credential pills Active / Locked / "Password to change" / "No account". |
| Validation rules | Instrument required ("An office is held under a letter or minute; none was given."); scope kind ∈ institution, college, faculty, department, programme, course, unit, platform, level; `valid_to ≥ valid_from`; MBBS Coordinator grant must be `level` 200–600 held by a College lecturer; staff number unique (409). |
| Security | Grantor is the acting person, never the body; `GET /iam/persons` exposes username, lock state and last sign-in to seven reader offices; lecturer import issues predictable first passwords with `must_change`. |
| Audit trail | `iam.person`, `iam.office_assignment`, `iam.credential_event` attached; `iam.credential` exempt (holds the hash). |
| Related modules | Sign-in (§3.2); HRM (§3.45 — `hrm.staff_record` written by the importers); every scoped office. |
| Common errors | "'x' is not one of the offices in ref.office."; "n with no matching department"; rows "Not placed"; person cannot sign in ("No account", future `valid_from`, signed in before the grant). |
| Troubleshooting | Create the department first and re-upload; ask ICT for a unit alias; "Create account"; sign out and in. |

**Status:** IMPLEMENTED — people console, grants, credentials, both uploads, scope enforcement in code, waiting badges; NOT IMPLEMENTED — ending a person (leaver) from the UI; PLACEHOLDER — `/me` appraisal/appointment/increment tiles.

### 3.6 Audit trail and security posture

| Point | Content |
|---|---|
| Purpose | Read the hash-chained audit spine (every attached table's before/after with actor, office, reason and correlation id) together with sign-in events; read the spine's health and the sign-in defence; the Internal Audit directorate's read-only desks over finance, payroll and assets. |
| Users / roles | `OVERSIGHT` for `/audit/entries` and `/facets`: ict, admin, super, audit, deputyaudit, vc; `/governance/security`: ict, audit, deputyaudit, security, registrar, vc, dvc, admin, super; `/audit/revenue|staff|assets` read finance, payroll and stores endpoints (audit office). |
| Navigation | Administration → Audit Log / Audit Trail → `/audit` (super, ict, admin, vc; registrar — refused); Security / Security Posture → `/security` (super, ict, admin, vc); Finance → Revenue & Student Income `/audit/revenue`, Assets Register `/audit/assets`; Staff → Staff Movements `/audit/staff` (audit). |
| Dashboard | Tiles Entries on the record / Today / Actors today / Refusals today; posture tiles Audit entries / Unattached tables / Failed sign-ins 7 days / Last audit entry; the Audit and Security dashboards at `/`. |
| Main features | Facets by domain (`split_part(action, ':', 1)`) and acting office over 30 days; "Most recent n" (200, max 500); sign-in rows as `auth:<outcome>`, said in words and with an office of "Sign-in · Staff / Student / Applicant"; posture with "Sign-in defence" and "Accounts drawing failed attempts". |
| Create | None (the spine writes itself). |
| View | When, Actor (name; a sign-in that names no one says what it was; "System" only for a write by no person), Office, Action (a sign-in outcome in words, code in the tooltip; red pill for a refusal), Subject (type — "Sign-in" / "Student sign-in" for the two logs — and the first 8 chars of the id), Reason. |
| Edit | None — "The audit trail cannot be edited through the application". |
| Delete / deactivate | None; no application role holds DELETE anywhere (`verify.sql`). |
| Search | None. |
| Filters | Domain, Acting office (query parameters). |
| Reports | None; no chain-verification report screen. |
| Export | DTable Print only. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | None. |
| Validation rules | `audit.exempt` needs a reason longer than 20 characters; office on an entry non-empty ≤ 32; shard 0–15. |
| Security | `before_state/after_state` stored but not shown; credentials, gateway keys and mail/SMS settings are exempt so secrets never enter the trail; a refused (rolled-back) write leaves **no** entry despite the screen's note. |
| Audit trail | `audit.entries` partitioned by month, 16 shards, `entry_hash = sha256(canonical ‖ prev_hash)`; `audit.verify_chain` exists but is called only by `db/check.sql`. |
| Related modules | Every module; Platform (§3.56 — `NO_ACTING_OFFICE` problem). |
| Common errors | 403 "This request names no acting office, so it may read but not change anything."; "no such office: x"; Registrar sees "You don't have access to this screen" on `/audit`. |
| Troubleshooting | Choose an office in the sidebar; developer databases show integration-test residue as "Unattached tables". |

**Status:** IMPLEMENTED — spine, trail screen, posture, audit desks; PARTIALLY IMPLEMENTED — "refusals on the trail" (only explicit REFUS actions and failed sign-ins); NOT IMPLEMENTED — nightly chain verification (claimed on the Security screen), Registrar access to `/audit` (menu only); `/audit/revenue` defaults to a hard-coded `2026/2027`.

### 3.7 API keys (Integrations / API Management)

| Point | Content |
|---|---|
| Purpose | A register of external API consumers with hashed, expiring keys shown once. |
| Users / roles | `OPERATORS` ict, admin, super. |
| Navigation | Administration → Integrations (super) / API Management (ict) → `/api-keys`. |
| Dashboard | Tiles Consumers (active/total) / Live keys / Due for rotation (within 14 days). |
| Main features | Register a consumer (name, owner, space-separated scopes, daily quota); issue a key (`mk_<48 hex>`, 1–366 days, shown once); revoke; deprecate. |
| Create | `POST /apimgmt/consumers`; `POST /consumers/{id}/keys`. |
| View | One panel per consumer; key table (`••••last4`, issued, expires, state). |
| Edit | None. |
| Delete / deactivate | Revoke a key; Deprecate a consumer (revokes its live keys). |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Consumer ACTIVE / DEPRECATED; key Live / "Due to rotate" / Expired / Revoked. |
| Validation rules | Name and owner ≤ 120, scopes ≤ 400, all required ("a consumer is named, owned and scoped"); "no active consumer to issue a key to"; "no live key to revoke". |
| Security | Keys hashed (SHA-256) at rest — but **no request path authenticates by API key**; scopes and quotas are stored, never enforced. |
| Audit trail | `apimgmt.consumer`, `apimgmt.key` attached. |
| Related modules | None. |
| Common errors | "no active consumer to issue a key to"; lost plaintext (never recoverable). |
| Troubleshooting | Revoke and issue another. |

**Status:** IMPLEMENTED — the register; NOT IMPLEMENTED — API-key authentication, scope and quota enforcement (the screen's "rate-limited" wording is aspirational).

### 3.8 Governance, NDPA and disaster recovery

| Point | Content |
|---|---|
| Purpose | The NDPA record of processing activities with DPIA state, the data-subject rights request log with statutory due dates, and the DR drill log; three explanatory framework pages. |
| Users / roles | `READERS` registrar, dregistrar, ict, audit, deputyaudit, vc, dvc, admin, super; `WRITERS` (DPIA, DSR) registrar, dregistrar, ict, super; `ICT` (record a drill) ict, super. |
| Navigation | Administration → Governance / Data Governance → `/governance` (super, ict, admin, registrar, vc); Backups & Recovery / Disaster Recovery → `/disaster-recovery` (super, ict); Cloud Readiness → `/cloud`, Release Pipeline → `/release` (ict); `/ethics` on no menu. |
| Dashboard | Tiles Processing activities / DPIAs outstanding / Open subject requests / Overdue requests; DR tiles Last restore verification / Last full DR drill / Drills on record / Failed drills. |
| Main features | Mark a DPIA done; log a DSR (`DSR-YYYY-NNNN`, due in 30 days by default); Start and Complete a DSR; record a drill with RPO/RTO achieved. |
| Create | `POST /governance/dsr`; `POST /governance/dr`. |
| View | Record of processing activities; DSR table (Reference, Type, Requester, Due, Status); drill log; static "Recovery objectives" table. |
| Edit | DPIA state OUTSTANDING → COMPLETE; DSR advance. No endpoint adds or edits a processing activity. |
| Delete / deactivate | None. |
| Search | None. |
| Filters | None. |
| Reports | None; the Registrar dashboard's "NDPA Compliance Audit Return is due on 31 March" is static text. |
| Export | DTable Print only. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | DPIA NOT_REQUIRED / OUTSTANDING / COMPLETE; DSR RECEIVED → IN_PROGRESS → COMPLETED (REFUSED allowed but unreachable from the screen); drill kind RESTORE_VERIFY / FULL_DR / FAILOVER / BACKUP, outcome PASSED / FAILED / PARTIAL. |
| Validation rules | Requester ≤ 200, note ≤ 400, state ≤ 20; reference unique. |
| Security | A DSR can be completed without a note; no link to the subject's record. |
| Audit trail | `governance.processing_activity`, `dsr`, `dr_drill` attached. |
| Related modules | Platform (§3.56). |
| Common errors | "Mark done" invisible (office not a writer); 422 `DATABASE_RULE_REFUSED` on a state outside the CHECK. |
| Troubleshooting | Act as registrar, dregistrar, ict or super. |

**Status:** IMPLEMENTED — register read, DPIA completion, DSR log, drill log; NOT IMPLEMENTED — backup telemetry and RPO/RTO measurement (objectives are typed in the TSX), adding processing activities, DSR REFUSED, reminders; PLACEHOLDER — `/cloud`, `/release`, `/ethics`.

### 3.9 Academic calendar and sessions

| Point | Content |
|---|---|
| Purpose | The session/semester calendar every module reads: the CURRENT session under a Senate minute, each semester's windows (lectures, registration, late registration, examinations, results due, query window), the unit limits per level, the yearly roll-over and the enrol-all backfill. |
| Users / roles | Read: any authenticated user; `WRITERS` academic, registrar, dregistrar, super, ict. |
| Navigation | Portal Management → Session & Semester Setup → `/calendar` (the Director of ICT's; everyone else reads it, and the Registrar, the Deputy Registrar and the Super Administrator reach it by URL to make a planned session current). |
| Dashboard | Tiles Current session / Current semester / Registration (Open/Closed) / Score sheets due. |
| Main features | New/Edit session (state Planned/Current/Closed, Senate minute); End/Reopen; semester windows; level unit limits; "Roll into {session}" (promotes continuing students; word ROLLOVER + reason); "Enrol all into {session}". |
| Create | `PUT /calendar/sessions/{s}`; `PUT …/semesters/{n}`; `PUT /calendar/levels/{level}`. |
| View | Academic sessions table (Opens, Closes, Senate minute, Students, State); Semesters of {session}; Levels and unit limits. |
| Edit | Sessions, semesters, levels; `make-current` with a minute. |
| Delete / deactivate | End this session (`/close`) with a reason; Reopen. |
| Search | None. |
| Filters | `?session=`. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None (the Senate minute is typed). |
| Statuses | Session PLANNED / CURRENT / CLOSED (exactly one CURRENT; no overlap); semester NOT_YET_OPEN / OPEN / CLOSED. |
| Validation rules | Name `dddd/dddd`; `ends_on > starts_on`; CURRENT needs a non-blank minute ("A session stays planned until its Senate minute is recorded against it, and none was given."); semesters 1–3; date-order checks; level 100–900, `max ≥ min ≥ 0`. |
| Security | Readable by every office including students; writes by five offices. |
| Audit trail | `policy.academic_session`, `policy.semester`, `policy.level_limit` attached. |
| Related modules | Registration (§3.13 — windows and limits); Results (§3.30); Finance (§3.36 — semester-tagged charges); Deferments (§3.25); Readiness (§3.56). |
| Common errors | Overlap 422 (`ex_session_no_overlap`); second CURRENT 409; Readiness "No semester is open". |
| Troubleshooting | Fill the Senate minute; fix the dates (integration-test residue sessions can overlap); set a semester OPEN here — exam dates do not open the examination session (§3.30). |

**Status:** IMPLEMENTED; PARTIALLY IMPLEMENTED — no menu item for registrar/dregistrar/ict; the level select offers 100–600 only (700–900 rows are edited through their existing-row Edit); `probation_max_units` is NULL for every level (the probation ceiling is CONFIGURED BUT UNUSED).

### 3.10 Reference data and academic structure

| Point | Content |
|---|---|
| Purpose | Faculties, departments and programmes — the structure ladder every module reads, created, uploaded, archived or removed by the Director of ICT alone. |
| Users / roles | `UPLOADERS` = ict only (create, import, delete, archive); `READERS` every academic office; `/ref/structure`, `/ref/sessions`, `/ref/courses` any authenticated user, pruned to the caller's scope. |
| Navigation | Academic → Upload or Create Faculties `/structure/faculties`, Departments `/structure/departments`, Programmes `/structure/programmes` (ict). |
| Dashboard | Upload-coverage tiles on the Platform dashboard (`/catalogue/upload-coverage`). |
| Main features | Add/Edit form; template download; .xlsx/.csv upload (`ref.import_*`); archive/restore a programme; delete only when nothing hangs on it. |
| Create | `POST /catalogue/faculties|departments|programmes` (upsert) and `/import`. |
| View | Tables Code / Name / Departments / Programmes; Code / Programme / Faculty / Department / Category / Min. |
| Edit | Same form (code locked on edit). |
| Delete / deactivate | Delete icon (disabled while the unit has children); Archive/Restore a programme (`ref.set_programme_archived`). |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | Branded Excel and PDF (serials FAC, DEP, PRG; S/N first, names A–Z). |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Programme archived / live; category UNDER GRADUATE / POST GRADUATE. |
| Validation rules | Programme code `^C[0-9]{5}$`; department needs a faculty; "still has N programme(s)" blocks a delete. |
| Security | ICT-only at the API since commit `8c2b6fa`; the course-upload note still names HODs (stale). |
| Audit trail | `ref.faculty`, `ref.department`, `ref.programme` attached; `ref.office` migration-seeded, no screen. |
| Related modules | Courses & catalogue (§3.11); Matriculation format (§3.24 — `matric_code`, `matric_series` on faculty/programme); Admissions (§3.17 — JAMB aliases). |
| Common errors | "no programme is coded or named X"; "the programme % has no department on the register to own its courses"; import counters `bad_code`, `no_faculty`. |
| Troubleshooting | Upload faculties → departments → programmes in that order; set the programme's department. |

**Status:** IMPLEMENTED.

### 3.11 Courses and catalogue

| Point | Content |
|---|---|
| Purpose | Courses owned by a department (BOARD → LIVE → ENDED), the programme structure that binds courses to a programme at a level on a basis and for a curriculum track, the bulk course-structure upload (.docx/.xlsx), duplicate clean-up, curriculum and CA/exam split tagging, and opening course registration for a session. |
| Users / roles | Structure upload `POST /catalogue/import` ict only; `OWNERS` (course/structure writes) hod, dean, academic, dregistrar, registrar, admin, super — an HOD confined to their department; `OPENERS` (open registration) ict, super, admin, hod, dean, academic, registrar, dregistrar; `READERS` add lecturer, exams, facultyexams, facultyofficer, records, dvc, vc. |
| Navigation | Academic → Upload or Create Courses → `/catalogue/upload` (ict); Department Courses → `/catalogue` (hod); Programme Structure → `/catalogue/structure` (hod); Who May Register It → `/eligibility` (hod, dean). |
| Dashboard | Tiles Courses owned / Live / Awaiting approval / Live, no lecturer; structure tiles Courses bound / Levels / Borrowed / Without a semester. |
| Main features | New course (BOARD); Make live / End / Restore; Make N Live; Duplicate courses panel with "End N duplicate courses"; bulk "Set to CCMAS/BMAS" and "CA 40 / Exam 60" / "CA 30 / Exam 70"; per-course Curriculum and CA/Exam selects; bind/remove a course in a structure with basis Core/Elective/Borrowed/GST and track; CCMAS .docx parsed by headings; multi-programme .xlsx; "Open course registration for a session"; whole-catalogue export. |
| Create | `POST /catalogue/courses`; `POST /structure/bind`; `POST /catalogue/import`. |
| View | Department courses table (binding pills, Lecturer, State); structure per level with unit totals and min/max warnings; eligibility table (Programme, Department, Faculty, Level, Basis, Registered, Relation). |
| Edit | Curriculum tag, CA split, live/end/restore. |
| Delete / deactivate | End a course (soft, `ended_on`); Remove a binding (refused while students are registered on it this session). |
| Search | Course search across the University (≥ 2 characters) when binding. |
| Filters | Level / Semester / Kind / Programme; Track. |
| Reports | `GET /catalogue/upload-coverage` (Platform dashboard). |
| Export | Branded Excel/PDF: courses offered to a programme (CRS), the whole catalogue (CAT); templates for each upload. |
| Notifications | None. |
| Approval workflow | None in practice — courses go BOARD → LIVE directly; SENATE is never written. |
| Statuses | `catalogue.course.state` BOARD / SENATE / LIVE / ENDED; kind Core / Required / Elective / GST; curriculum CCMAS / BMAS / null; tracks BMAS, CCMAS_BSU, CCMAS_MOAU. |
| Validation rules | Form code `^((BSU|MOAU)-)?[A-Z]{3} [0-9]{3}$` after `catalogue.normal_code` (V592: "a course code is three letters, a space and three digits (CSC 311), or the same after BSU- or MOAU- (BSU-PHY 106, MOAU-PHY 106)"); units 0–12; unique code; basis in four; ENDED course not bindable; `ca_max` 0–100 (default 40); import keeps LIVE/ENDED, lifts BOARD/SENATE to LIVE. |
| Security | HOD confinement (`assertHodOwns` → "A Head of Department manages the catalogue of their own department only."); structure uploads ICT-only. |
| Audit trail | `catalogue.course`, `course_offer`, `offering` attached; the bulk offering insert of open-registration runs with the audit trigger disabled. |
| Related modules | Reference data (§3.10); Registration (§3.13 — the menu); Allocation (§3.12); Results (§3.30 — `ca_max`). |
| Common errors | "Not bound to any programme — no student sees it at registration"; "N students … are registered on … this session; the binding stays while they are."; form refuses codes like `BSU-SOC 101` that the import accepts. |
| Troubleshooting | Bind the course on the structure; open registration for the session/semester; a CCMAS-tagged course is hidden from a BMAS student. |

**Status:** IMPLEMENTED; CONFIGURED BUT UNUSED — the SENATE course state; PARTIALLY IMPLEMENTED — direct course/offer/offering upserts under `/registration/…` (backend only); the course-upload note naming HODs is stale; the eligibility page title is fixed to "Who may register CSC 311".

### 3.12 Course allocation

| Point | Content |
|---|---|
| Purpose | Name the lead lecturer (who owns the score sheet), an optional second examiner (verifier) and co-lecturers for each offering of a session and semester; a 12-unit load ceiling unless saved as an overload; allocation creates the score sheet when the examination session is OPEN. |
| Users / roles | `ALLOCATORS` hod, dean, academic, dregistrar, registrar, admin, super (HOD bound to their department); `HISTORY_READERS` add lecturer, exams, facultyexams, facultyofficer, records; `/allocation/departments` any authenticated. |
| Navigation | Academic → Teaching Allocation → `/allocate` (hod, dean, admin); lecturer: History → Course History → `/me/courses`, Academic → My Courses & Timetable → `/me/teaching`. |
| Dashboard | Tiles Courses / Unassigned / No second examiner / Lecturers; HOD home tile "Courses without a Lecturer". |
| Main features | Assign/Manage modal with load "Current / After this" (red above 12), "Lecturers from other departments" checkbox, second examiner (cannot be the lead), co-lecturers; "Save as an overload (N units)". |
| Create | `POST /allocation/{offering}` `{lecturer, secondExaminer, overload}`; `POST /{offering}/teachers`. |
| View | Table Course / Level / Units / Registered / Lecturers / Second examiner; history by scope (me / department). |
| Edit | Manage the same modal. |
| Delete / deactivate | Remove a co-lecturer (`DELETE /{offering}/teachers/{lecturer}`). |
| Search | Lecturer search by name or staff number in the modal. |
| Filters | Department, Session, Semester, Level. |
| Reports | None ("reported to the Dean" for overloads is a HINT only). |
| Export | None. |
| Notifications | None. |
| Approval workflow | None; overload is a deliberate second button, not an approval. |
| Statuses | None (columns on `catalogue.offering`); a sheet appears once an exam session is OPEN. |
| Validation rules | "an allocation names the lecturer who teaches it"; "the second examiner cannot be the lecturer"; "this assignment puts the lecturer at N units, over the approved maximum of 12" unless overload; `ALLOC_ENDED`; `ALLOC_BUSY` after an 8 s lock wait; `ALLOC_DEPT` "A Head of Department allocates only courses that belong to their own department." |
| Security | Cross-department assignment allowed on purpose; HOD bound in code. |
| Audit trail | `catalogue.offering`, `offering_teacher` attached. |
| Related modules | Results (§3.30); LMS (§3.14); Courses (§3.11); Registration class list (§3.13). |
| Common errors | "over the approved maximum of 12"; sheet missing after allocation (no OPEN exam session); "No lecturer is on record for this department". |
| Troubleshooting | Save as an overload or choose another lecturer; open the examination session; grant a `lecturer` office scoped to the department or tick "Lecturers from other departments". |

**Status:** IMPLEMENTED; NOT IMPLEMENTED — overload report to the Dean.

### 3.13 Course registration, class lists, attendance and timetable

| Point | Content |
|---|---|
| Purpose | The student's course registration per session and semester from the menu the structure and offerings produce, with carryovers imposed; HOD approval or return; the class list, attendance register and timetable slots of an offering; the student's timetable and attendance rate. |
| Users / roles | Student (`OFFICE_student`) drafts, submits, adds, drops; approve/return hod, super (own department); desk list `DEPARTMENT` hod, lecturer, dean, facultyofficer, academic, registrar, dregistrar, super; class-list `READERS` (department offices held to their courses, a lecturer to their allocations); attendance and slots lecturer, hod, dean, super; `APPROVERS` may create/submit for a student (backend only). |
| Navigation | Student: Academic → Course Registration `/student/register`, Registration History, Learning → My Courses, Timetable `/student/timetable`, Attendance `/student/attendance`; staff: Students → Registered Students / Examination Roll → `/registration/class-list` (academic, dean, exams, hod, lecturer); Departmental Approvals → `/results/approvals` (hod; the registration panel appears there for the desk offices). |
| Dashboard | Class-list tiles Registered / owning department / Other programmes / Cleared to sit; HOD home "Registrations to approve"; Dean home "Registration by department". |
| Main features | Semester switcher; gate card (status, register, financial clearance, window); Core/GST and Elective pick lists; units meter against `policy.level_limit`; carryovers fixed; Save the draft / Submit for approval; Add or drop within the window; HOD Approve / Return with a reason; class list with Clearance flag; attendance (All present / None, per student, "Record N of M present"); timetable slots (Day, Kind, From, To, Venue); examination slot (results module). |
| Create | `PUT /me/registration`; `POST /me/registration/submit\|add\|drop`; `POST /registration/offerings/{id}/attendance\|slots`. |
| View | Registration approvals table (Student, Programme, Level, Semester, Courses, Units of range, Submitted); class list (Matriculation number, Name, Programme, Level, Basis, Attendance "—", Clearance); student timetable and attendance (below 75 % "At risk"). |
| Edit | The student edits while DRAFT or RETURNED; add/drop after submission. |
| Delete / deactivate | Drop an entry (→ DROPPED); end a slot. |
| Search | None. |
| Filters | Scope bar (faculty, department, programme, course, session, semester). |
| Reports | `registration.registration_cause` feeds the Registration return (§3.54). |
| Export | Class list, attendance register and examination roll as plain CSV (not branded). |
| Notifications | None — submit, approve and return send nothing; the student reads a return on the registration screen. |
| Approval workflow | DRAFT → SUBMITTED → APPROVED (HOD) or RETURNED (with comment) → resubmitted; LOCKED exists but nothing sets it. |
| Statuses | `course_registration.status` DRAFT / SUBMITTED / APPROVED / RETURNED / LOCKED; `entry.status` REGISTERED / APPROVED / DROPPED / WITHDRAWN; `entry_type` CURRENT / CARRYOVER / REPEAT / ELECTIVE / GST / BORROWED. |
| Validation rules | Status ADMITTED/ACTIVE/PROBATION ("A student who is … does not register."); per-semester fee gate `finance.semester_cleared` ("the first semester school fees for … are not fully paid"); units within the level range ("the registration carries % units; at % level the range is % to %"); probation ceiling when set; deferment gate ("REGISTRATION UNAVAILABLE: your deferment for % is approved…"); SIWES semester carries exactly the SIWES units; a SIWES course (a course flagged as industrial training) is placed on an undergraduate's registration in study only once the session's SIWES registration fee is paid, whatever the programme, level or semester, unless the Academic Office has taken the course off the SIWES courses, a whole programme's among them (V812: Radiography's RAD 416 on the owner's word of 8 December 2026; it is then an ordinary course and registers free) (`SIWES_UNPAID`; `SIWES_FEE_NOT_SET` until the Bursary publishes the fee; `SIWES_NOT_IN_REACH` where the programme carries none at the student's level and the student holds, owes, deferred and is included for none — V777, V802: a student whose SIWES course lies below their level after a deferment or a step down is included by the Academic Office on the SIWES desk's Students included tab); add/drop window = semester OPEN and before `late_registration_closes`; a carryover cannot be dropped (except one the student declared, V611; any in a semester SIWES sheds, V752; and one a transfer cleared, V789: `registration.carryover_cleared_now`); a marked course cannot be dropped; return needs a comment. |
| Security | HOD approval bound to the department; a lecturer reads the class list of own courses only; `POST /registration/course-registrations` (office-created) inserts entries without menu validation. |
| Audit trail | `registration.course_registration`, `entry`, `attendance`, `catalogue.class_slot` attached; deferment gate and held-script release triggers. |
| Related modules | Courses (§3.11); Calendar (§3.9); Finance (§3.36); Deferments (§3.25); Results (§3.30 — rolls, held scripts); LMS (§3.14 — the roll). |
| Common errors | "add and drop is not open for …"; "that course is not offered to your programme at your level this semester"; "No core course is offered to your programme this semester yet"; "This registration is in another department."; "The industrial-training semester carries exactly N units". |
| Troubleshooting | Pay the semester's fees; open registration for the session (§3.11); bind the course; obtain a return from the HOD to edit a submitted form; there is no HOD overload mechanism despite the hint text. |

**Status:** IMPLEMENTED; NOT IMPLEMENTED — HOD overload approval, notifications; CONFIGURED BUT UNUSED — LOCKED status, probation unit ceiling; PARTIALLY IMPLEMENTED — office-created registration (backend only); the registration-history text "the Faculty Officer approved" is wrong (approval is the HOD's); the roll's Attendance column is always "—".

### 3.14 Course spaces (LMS)

| Point | Content |
|---|---|
| Purpose | Every offering with approved registrations is a course space: material (file ≤ 5 MB or link, draft or published), assignments with a weight in the 40-mark CA, submissions marked with feedback, engagement flags, and promotion of the gradebook total into the score sheet's CA column. |
| Users / roles | `TEACHERS` lecturer, hod, dean, academic, super (`requireTeaches`: the allocated lecturer, second examiner or co-lecturer; hod/dean/academic/super on any space); students on the roll under `/me/courses/**`. |
| Navigation | Academic → Course Spaces → `/lms`, Upload Material → `/lms?tab=upload` (lecturer, hod, dean); `/lms/{offering}`; student Learning → My Courses → `/student/courses`, `/student/courses/{offering}`. |
| Dashboard | Tiles Materials published / Assignments / Submissions / Never opened the space. |
| Main features | Upload course material (Title, Week, Kind Notes/Slides/Reading/Video/Audio/Other, Description, file or address, publish now or draft); Publish / Withdraw; assignments (title, closes, weight % of CA, kind Individual/Pairs/Group, brief, marked out of, late window hours, late penalty %); Mark/Review submissions; "Promote CA total to the score sheet" (only at ENTRY); engagement panel (High risk / Watch / On track). Student: read (every read counted), submit or replace (until marked), see marks and feedback. |
| Create | `POST /lms/offerings/{o}/materials`, `…/assignments`; student `POST /me/courses/assignments/{id}/submit`. |
| View | Published material (Item, Week, Size, Read by, state); Assignments; submissions modal; student space (materials read %, assignments due). |
| Edit | Mark and feedback; publish/withdraw. |
| Delete / deactivate | Withdraw material (`/end`). |
| Search | None. |
| Filters | Session on `/lms`. |
| Reports | None; the engagement note says it "feeds the early-warning report" — no such report exists. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Material draft → published → ended; assignment open → closed → late window → ended; submission unmarked / marked / late. |
| Validation rules | Types pdf, jpeg, png, text, csv, docx, pptx, xlsx, zip, mp3, mp4; 1 byte–5 MB; material needs a file or a link; weight 1–40; out_of 1–1000; penalty 0–100; late hours 0–720; "this submission is marked; it is not replaced"; "you are not registered and approved for this course"; promotion refused when "no score sheet exists for this offering yet" or "the score sheet has left the lecturer". |
| Security | Files served inline without `nosniff`/sandbox headers (unlike deferment documents); no virus or similarity check. |
| Audit trail | `lms.material`, `assignment`, `submission` attached; `lms.access` and the blobs are not. |
| Related modules | Allocation (§3.12); Registration (§3.13); Results (§3.30 — `lms.promote_ca` writes a score version). |
| Common errors | "This course space belongs to the lecturer the department allocated."; "A file is between 1 byte and 5 MB". |
| Troubleshooting | Ask the HOD to allocate; open the examination session before promoting; link large files by address. |

**Status:** IMPLEMENTED (0 rows in the local database); NOT IMPLEMENTED — similarity check, notifications, early-warning report.

### 3.15 Library

| Point | Content |
|---|---|
| Purpose | A small circulation system: catalogue items with accessioned copies, loans under one rule (loan days, fine per day, items at once, renewals), returns that post a fine, reservations, renewals, fine references paid through the Bursary, and the library standing read by clearance. |
| Users / roles | `DESK` library, services, admin, super; waive a fine and restate the rule: library, super; readers add registrar, dregistrar, academic, bursar, ict, audit; student: own loans, reservations and fine references. |
| Navigation | Services → Circulation → `/library/circulation` (library, services); student Services → Library → `/student/library`. |
| Dashboard | Tiles Copies in stock / On loan / Overdue / Fines unpaid. |
| Main features | Issue / Return / Renew by accession and patron number; "Look the patron up"; waive with a reason; catalogue add (Title, Author, Edition, Year, ISBN, Subject, Kind Book/Journal/Thesis/Audiovisual/Reference, Shelf, accession numbers); the rule in force; student Renew, "Generate the reference" for a fine, catalogue search and "Join the waiting list". |
| Create | `PUT /library/items`; `POST /library/loans`; `POST /me/library/reservations`. |
| View | Circulation today; Overdue; Fines unpaid; catalogue. |
| Edit | `PUT /library/setting` (librarian only). |
| Delete / deactivate | Copy LOST / WITHDRAWN (with a reason); no item delete. |
| Search | Catalogue `?q=`; patron lookup. |
| Filters | None. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Copy AVAILABLE / ON_LOAN / RESERVED / LOST / WITHDRAWN; reservation WAITING / READY / FULFILLED (CANCELLED, EXPIRED never set); fine standing / settled / waived. |
| Validation rules | Accession `^[A-Z]{2,5}/[0-9]{4,8}$`; no overdue item, fewer than `max_loans`, no unpaid fine before an issue; a RESERVED copy only to its reserver; renew not beyond `max_renewals`, not overdue, nobody waiting; reserve only when no copy is on the shelf; rule CHECKs loan_days 1–120, max_loans 1–20, max_renewals 0–5. |
| Security | Students reach only their own loans; fine settlement depends on `finance.confirm_payment` calling `library.settle_by_reference`. |
| Audit trail | `library.item`, `copy`, `loan`, `reservation`, `setting` attached. |
| Related modules | Finance (§3.37 — fine references); Clearance (§3.28 — the LIBRARY unit is signed manually). |
| Common errors | "the patron has % overdue item(s)"; "an unpaid fine stands against the patron"; "no fine stands against this loan"; `LIB_NO_PATRON`. |
| Troubleshooting | Return the overdue item; settle or waive the fine. |

**Status:** IMPLEMENTED (unused in the local data: 0 items); CONFIGURED BUT UNUSED — reservation expiry/cancel; NOT IMPLEMENTED — automatic library clearance from standing (the student screen implies it).

### 3.16 SIWES / industrial training

| Point | Content |
|---|---|
| Purpose | A SIWES course (`industrial_training` flag) is supervised: assign a supervisor per registered student; the supervisor records an assessment out of 40 and the coordinator a practical mark out of 60 onto the offering's ordinary score sheet; GRADED only when both parts stand. |
| Users / roles | `ASSIGNERS` hod, siwes, academic, registrar, dregistrar, admin, super (department offices confined); supervisor endpoints any authenticated with ownership (`SIWES_NOT_YOUR_STUDENT`). |
| Navigation | Students → SIWES Supervision → `/siwes` (hod, siwes); My SIWES Students → `/me/siwes` (lecturer, siwes); SIWES dashboard at `/`. |
| Dashboard | Tiles Students / Supervisors assigned / Score sheet state / Course. |
| Main features | Session, Semester and SIWES course pickers; supervisor select per student; Practical /60 input with Save (a change prompts for the reason); supervisor's Assessment /40 on `/me/siwes`. |
| Create | `PUT …/supervisor`; `PUT …/practical`; `PUT /siwes/mine/students/{s}/score`. |
| View | Table Matric / Name / Programme / Supervisor / Assessment / Practical / Total. |
| Edit | A changed own part needs a reason (`SIWES_AMENDMENT_SAYS_WHY`). |
| Delete / deactivate | None. |
| Search | Searchable supervisor select. |
| Filters | Session, semester, offering. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | Inherits the score sheet's chain (§3.30). |
| Statuses | Score outcome GRADED (both parts) / INCOMPLETE; sheet must be at ENTRY. |
| Validation rules | Marks 0–40 / 0–60; `SIWES_NO_SHEET` "The SIWES score sheet is not open yet."; `SIWES_SHEET_NOT_AT_ENTRY`. |
| Security | Department scoping; supervisors score only assigned students. |
| Audit trail | `assessment.siwes_supervisor` attached; marks in `assessment.score`. |
| Related modules | Results (§3.30); Registration (§3.13 — SIWES semester units). |
| Common errors | "No SIWES course this session and semester"; "The SIWES score sheet is not open yet." |
| Troubleshooting | Open the examination session; a SIWES course needs the `industrial_training` flag, set by its title as the course is added or retitled or by the Academic Office on SIWES Registration (V776, §4.6.4); a course the Academic Office has taken off the SIWES courses (Not a SIWES course, or End SIWES… for a whole programme, V812) is no longer listed here, in any session, and stays off whatever its title says until it is added again. |

**Status:** IMPLEMENTED — assignment, both marks, flagging a course as industrial training on the SIWES Registration desk (V776), taking a programme and its courses out of SIWES (V812); NOT IMPLEMENTED — logbooks/placement records.

### 3.17 Undergraduate admissions

| Point | Content |
|---|---|
| Purpose | The office side of the UTME/Direct Entry cycle: admission settings put in force under a Central Admissions Committee minute; the load cut-off; CAPS lists loaded, committed or withdrawn; passports, dates of birth and O'Level recorded; screening seated and scored (legacy batches or the V260 CBT schedule with centres, rooms, slots, days, batches, publish, check-in by QR); merit lists, Board decisions and releases; the JAMB status list; intake to the register with admission numbers; Direct Entry screening; old-portal migration; reconsiderations. |
| Users / roles | `LOADERS` academic, registrar (CAPS, merit, DE awards, JAMB list, programme aliases); `READERS` academic, registrar, dregistrar, dvc, vc, records, ict, admin, super; `OFFICE` academic, registrar, dregistrar (decisions, releases, batches, scores); `CONFIRMERS` + bursar; `REGISTRY` + records (clearance recording); `IMPORTERS` + ict, super; `SCORE_UPLOADERS` academic, registrar, dregistrar, ict, admin, super; `/post-utme-computed` academic, super; settings `SECRETARIAT` academic, registrar, dregistrar (readers add dean, hod); intake `StudentController.WRITERS` academic, registrar, dregistrar; CBT `OFFICE` academic, registrar, dregistrar, super; `DOOR` academic, registrar, dregistrar, records, ict, super. |
| Navigation | Academic Office → Admissions group (fourteen items, §2.9, including Programme Eligibility `/admissions/eligibility`); Registrar → Post-UTME CBT Schedule, Admissions, Programme Eligibility, Admitted List; ict/admin → CBT Schedule, Post-UTME Scores (admin also Admissions); records, dregistrar, super → CBT Schedule; sub-pages `/admissions/putme/{setup,candidates,checkin,batches/{id}}`, `/admissions/screened`, `/admissions/screening/{batch}` from buttons. |
| Dashboard | Report on Admissions tiles Applications / Screened / Offers issued / Accepted; ApplicantsDesk tiles; CBT dashboard tiles, validation report and breakdowns; Academic dashboard "Committed admission list". |
| Main features | Settings (weights 70/30, ratios, four criteria, quotas, catchment, per-programme cut-off/quota/subject rules, O'Level grading, exam-screened programmes, "Put in force" with a CAC minute, "Begin from {previous}"); load cut-off; CAPS parse in the browser, alias mapper, load/commit/withdraw/reset; candidate data uploads; legacy screening batches and hall lists; CBT exam setup, generate, publish and notify, move, unschedule, postpone/cancel, attendance sheet, check-in desk; scores per application, bulk CSV, zero missing, from O'Level, release, clear; merit list (UTME only) and "Record all programmes"; decision modal; release decisions; JAMB status upload; "Bring N candidates onto the register" (intake); DE award capture, and (V773) the CAPS grade windows uploaded on Direct Entry Screening (preview, record, the same file twice changing nothing) with a candidate found by REG NO.; the Direct Entry candidates with qualifications workbook (score, Preliminary Fit, O'Level check) and the Direct Entry fit rules on Admission Settings; migrate old-portal applicants; reconsideration suggestions; **Programme Eligibility** (V266): every submitted applicant read against the settings — verdict, failed requirements, suggested programmes, server-side search and filters, View Matching Details, Recalculate / Evaluate the unevaluated, the programme-change queue (Approve revalidates and changes the programme; Reject needs a reason), three reports; **Programme Changes** (V297): the register of applicants moved from the programme applied for, and the admission corrected after the decision, even after school fees; the rule modal's required O'Level subjects, minimum grade and additional screening; the Subject equivalencies panel. |
| Create | Many (see §4.17–4.20); the intake `POST /api/v1/student/intake/{session}` is wired at `Admissions.tsx:49`. |
| View | Screening register, screened pool, hall list, applicants report, merit table, DE table, candidates table, batch page. |
| Edit | Settings while DRAFT (quotas, catchment, subject sets and closures remain editable in force); programme names/aliases; CBT places until publish. |
| Delete / deactivate | Withdraw a CAPS batch (reason, no student admitted from it); Reset the JAMB list (destructive, double confirm); Clear uploaded scores (type `CLEAR SCORES`); close a programme; cancel a CBT batch; reset migrated applicants. |
| Search | Programme type-aheads; applicant search (name or JAMB); candidate search on the CBT desk; check-in box (QR, application or JAMB number). |
| Filters | Faculty, Programme, Entry mode; CBT Standing, Faculty, Department, Programme, Batch, Centre. |
| Reports | Report on Admissions, Report on Post-UTME Registration, Screening Register, Screened pool, Computed Post-UTME, JAMB admission template (five-sheet workbook; the UTME list or, V764, the Direct Entry list), Direct Entry candidates with qualifications (V773; DE Candidates, Summary, Fit Criteria; a programme or every programme in a ZIP), admissions cycle return (§3.54). |
| Export | Branded Excel/print: Computed Post-UTME (CPU), Screened, CBT batches (CBT), candidates, attendance sheets; CSVs (non-index scores, awaiting scores); templates; JAMB template in JAMB's own layout; the Direct Entry candidates workbook in the Admissions Committee's layout (V773). |
| Notifications | To the applicant only (§8): screening slip, CBT schedule published/changed/withdrawn/postponed/cancelled, scores released, decision released, reconsideration suggestion. `load_jamb_admissions` notifies nobody; no office is notified of anything. |
| Approval workflow | Settings DRAFT → IN_FORCE (minute, zero findings); CAPS held → committed / withdrawn; candidate PROPOSED → ADMITTED → ACCEPTED / DECLINED / WITHDRAWN (LAPSED never set); decision OFFERED / WAITING / NOT_OFFERED with basis NM / SM / ELG / LOCALITY / PLWD / OTHER; CBT exam DRAFT → CONFIGURING → OPEN_FOR_SCHEDULING → SCHEDULING_IN_PROGRESS → SCHEDULED → ONGOING → COMPLETED / CANCELLED; batch DRAFT → PUBLISHED → POSTPONED / CANCELLED. |
| Statuses | As above, plus attendance NOT_CHECKED_IN → CHECKED_IN → PRESENT / ABSENT / DISQUALIFIED; eligibility NOT_ELIGIBLE, PAYMENT_PENDING, DOCUMENT_PENDING, READY_FOR_SCHEDULING, SCHEDULED, RESCHEDULE_REQUIRED, EXAM_COMPLETED…; DE screening NO_RULE / UNVERIFIED / MET / SHORT; Direct Entry upload rows RECORDED / UNCHANGED / SKIPPED / REPEATED and Preliminary Fit Relevant / Partly relevant / Not relevant / Check manually (V773). |
| Validation rules | Weights and criteria total 100; quotas total the NUC quota; UTME list needs settings in force and a load cut-off; commit refused while `reconcile` findings stand; a decision needs a released score where there is one to release (an examination programme's, or a score entered — V729) and, without one, a submitted UTME application on JAMB's current list (V731); for OFFERED, a basis and the compulsory credits (the programme's O'Level allowances read by its code, V731); scores only for a seated, unreleased candidate; CBT publish needs zero validation errors; a move, unschedule, postpone or cancel carries a reason; check-in only at a published batch, once. |
| Security | O'Level score returned only to the Academic Office; CAPS load checks the acting office in code; `reset-intake` guarded only by browser confirms; `/api/v1/verify/putme/{token}` public and unthrottled. |
| Audit trail | Most `admissions.*` tables attached; `caps_row`, `olevel_*`, `rule_subject*`, `selection_criterion`, `suggestion_sent`, applicant account/event, blobs not; `putme_event` write-once. |
| Related modules | Applicant portal (§3.18); Finance (§3.36 — applicant fees); Student records (§3.23 — intake); Reports (§3.54). |
| Common errors | "No admission settings are in force"; "No general UTME cut-off is stated for loading…"; "Not a programme the University runs: C…"; "the admission list does not reconcile"; "an offer is made on a basis"; "the schedule cannot be published: …"; "already checked in at HH:MM". |
| Troubleshooting | Put settings in force; state the load cut-off; map the JAMB course name; fix the named reconcile findings; release scores before the merit list; publish the CBT batches; treat a second arrival as impersonation. |

**Status:** IMPLEMENTED — settings, CAPS, candidate data, screening (legacy and CBT), scores, merit (UTME only), decisions, JAMB list, intake, DE screening, migration, reconsideration suggest, public slip verification; PARTIALLY IMPLEMENTED — applicant document review and Registry clearance recording (endpoints without screens, so applicant stage 7 is unreachable from the UI), office fee confirmation, notify-all reconsiderations; CONFIGURED BUT UNUSED — `SUPERSEDED` settings, `LAPSED` candidates, `CAPS_API` source, CBT `keep_programme`/`registration_deadline`; NOT IMPLEMENTED — offer lapse and waiting-list promotion (UI text promises it).

### 3.17A Admission Status Checking (V295)

| Point | Content |
|---|---|
| Purpose | Whether every applicant with a valid Post-UTME application of a session — the application fee confirmed and the application submitted, or (V806) the decision on it released by the University — may pay the admission checking fee and check their admission status, admitted, not admitted or not yet decided; the Director of ICT's window for the admission exercise, and the report of who is eligible, who has paid and who has checked. |
| Users / roles | Acts: `ict` alone (`POST /api/v1/portal-windows/ADMISSION_STATUS_CHECKING`). Reads (`CHECKING_READERS`): ict, academic, registrar, dregistrar, admin, super. Applicants pay and check from their own portal (§3.18). |
| Navigation | ICT → Portal Management → Admission Status Checking `/ict/admission-checking`; Academic Office, Registrar and System Administrator → Admissions → Admission Status Checking (read only). |
| Dashboard | Tiles Status, Checking fee, Eligible applicants, Paid, Checked, Admitted, Revenue, Last act. |
| Main features | Open / Close / Reopen now, Schedule, Extend, Shorten, Edit window (dates on the server's clock in Africa/Lagos; a reason for closing, reopening and shortening); closed until first opened; no semester, no late period; the applicants told on opening, reopening, extension and closing (email and SMS). |
| Report | Every application of the session: applicant, programme, faculty, department, checking fee (PAID / NOT PAID / NOT ELIGIBLE), paid on and reference, checks, first and last checked, the authoritative admission status (ADMITTED / NOT ADMITTED / WAITING LIST / PENDING). |
| Filters | Session; faculty, department, programme; gender; payment status; admission status; checked or not; a date range on the payment or the last check. |
| Export | Report to Excel or PDF (first 5,000 rows); the history to Excel. |
| Statuses | Window OPEN / CLOSED / SCHEDULED / EXPIRED; applicant APPLICATION_INCOMPLETE / CHECKING_CLOSED / CHECKING_FEE_PENDING, then the status the check returns. |
| Validation rules | `WINDOW_CHECKING_SESSION` (a semester or late period named); a reason for close, reopen, shorten; `ADMISSION_CHECKING_NOT_ELIGIBLE`, `_CLOSED`, `_FEE_UNPAID`, `_PAID`, `_NOT_PAYABLE` (gateway); `ADMISSION_STATUS_NOT_CHECKED` for the acceptance fee, the undertaking and the decline before the offer is read. |
| Audit trail | `policy.portal_window` and its events (the act, the dates, the reason, the Director); `admissions.status_check` (each check with its result, the window's state and the reference paid on); the fee references and receipts. |
| Related modules | Applicant portal (§3.18); Payment & Registration Windows (V288); Finance — the CHECKING kind in Financial Analytics; Undergraduate admissions (§3.17). |

### 3.18 Applicant portal (undergraduate)

| Point | Content |
|---|---|
| Purpose | A JAMB-admitted candidate registers with the JAMB number alone and is carried through ten computed stages: account → application fee → submitted form → screening slip → released score → released decision → accepted offer → cleared documents → fees paid and registered → matriculated. |
| Users / roles | Applicant only (`OFFICE_applicant`); public lookup, register, sign-in, forgot, reset. |
| Navigation | `/apply` (public), then My application → Overview `/applicant`, Application Form, Application Fee; Screening → Screening Slip, Screening Result; Admission → Admission Status, Accept Your Offer, Document Clearance, Matriculation. |
| Dashboard | Overview: passport card, tiles Application number / Programme applied for / UTME score / Stage n of 10, the **Admission status** section (V295: not available yet / closed / open · fee not paid → Pay now / open · ready to check → Check status; once an offer is read, the admission in brief), the ten-step rail, "Dates that matter", "Notices sent to you". |
| Main features | Lookup on every keystroke once the number is shaped; biodata read-only from CAPS; next of kin; declaration and submit; fee references (`MOAUM-APP-…`, `MOAUM-ACC-…`, 24 h) paid by card/USSD/PayDirect/bank; slip with QR once the batch is published; result with aggregate breakdown and merit position; status, undertaking, acceptance fee, decline; six-item clearance checklist (read-only); admission and matric number display; **Programme eligibility** (V266) on the Screening page once the online screening is decided, successful or not (not on the Overview since 6 December 2026) — the verdict with its reasons, View eligibility details, the programmes the applicant may be eligible for with Request Change, Recalculate. |
| Create | `POST /applicant/register`; `POST /me/fee-references`; `POST /me/submit`; `POST /me/accept`; `POST /me/decline`; `POST /me/eligibility/change` (a programme the engine listed only). |
| View | Every screen renders from one `GET /api/v1/applicant/me`. |
| Edit | Next of kin until submission; PASSPORT replaceable after submission (API only). |
| Delete / deactivate | Decline the offer (reversed by the Academic Office while the place is free, V758). |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | Application form PDF, examination slip PDF (QR), admission letter PDF (after acceptance). |
| Notifications | Email + SMS at account creation, reset, fee confirmed (receipt), slip ready, CBT schedule changes, scores released, decision released, place held, clearance query, cleared; reconsideration email. Nothing on decline or submission. |
| Approval workflow | Stage 0–9 computed by `admissions.application_stage`. |
| Statuses | Candidate `offer_state` PROPOSED / ADMITTED / ACCEPTED / DECLINED / WITHDRAWN / LAPSED; clearance item NOT_PRESENTED / VERIFIED / QUERY; document PENDING / ACCEPTED / REJECTED. |
| Validation rules | JAMB number `^\d{12}[A-Z]{2,3}$`; email; phone 11 digits from 0; password ≥ 8; "the form opens when the application fee is confirmed"; "the next of kin is not given"; declaration ticked; acceptance needs both the undertaking and the fee; clearance opens after acceptance; 6/6 VERIFIED clears. |
| Security | Public endpoints limited per connection (V359: look-up 60, registration 30, sign-in 30 wrong passwords, forgot 20, reset 20 per fifteen minutes); 12-hour JWT; lockout 5/15 min; reset token hashed, one hour; documents served inline; the applicant never sees an unreleased score or decision nor the O'Level score. |
| Audit trail | `application`, `fee_reference`, `application_document`, `clearance_document` attached; `applicant_account`, `applicant_event`, `password_reset` not. |
| Related modules | Admissions (§3.17); Payments (§3.37); Sign-in (§3.2); Student records (§3.23). |
| Common errors | "Nobody can be verified yet…"; "That number is not on the list JAMB sent the University"; "An application account already exists for this number"; slip "not published yet"; letter 409 "Accept your offer first". |
| Troubleshooting | Load and commit the CAPS list; publish the CBT batches; complete the undertaking and the acceptance fee. |

**Status:** IMPLEMENTED; PARTIALLY IMPLEMENTED — document upload (API only, no control on any screen); NOT IMPLEMENTED (by design) — O'Level entry by the applicant; the Matriculation page's format text (`MOAUM/dept/YY/NNNN`) predates V263.

### 3.19 Postgraduate admissions and PG applicant portal

| Point | Content |
|---|---|
| Purpose | A postgraduate applicant applies directly (no JAMB): programme, account, `PG/YY/NNNNNN` and an application-fee reference in one call; after payment completes first degree, qualifications, referees (each emailed a private link), documents and passport; department → faculty → School decisions; checking fee releases the decision; acceptance fee accepts; admit writes the student row and account; the School's own calendar. |
| Users / roles | Public: programmes, apply, status, sign-in, referee; applicant token (`applicant`); `READERS` pgschool, pgsecretary, academic, registrar, dregistrar, dean, hod, dvc, vc, super; `DEPT` hod, academic, super; `FACULTY` dean, academic, super; `SPGS` pgschool, pgsecretary, super; `ADMIT` + registrar; `CONFIRMERS` pgsecretary, bursar, super; `FEES` bursar, pgsecretary, pgschool, super; calendar write pgschool, pgsecretary, super. HOD/Dean bound to their unit (`inBound`). |
| Navigation | `/pg/apply` (public), `/pg/portal`, `/pg/referee/{token}`; Admissions → Admissions / PG Admissions / Postgraduate Admissions → `/admissions/postgraduate` (pgschool, pgsecretary, hod, dean, academic); Academic → Calendar → `/admissions/postgraduate/calendar` (pgschool, pgsecretary); PG fees card on `/finance/fees`. |
| Dashboard | PG School home (applications, awaiting the School, offered, to admit, PG students, pipeline tiles); PG Secretary home (to register, fees to confirm, exams pending, clearances; ConfirmFee buttons); desk tiles Applications / Submitted / Dept recommended / Faculty recommended / Offered / Admitted. |
| Main features | Three-step apply wizard; status check by number + email with the decision mask; portal stepper (Academic record, Referees, Documents, Passport); PayByCard for three fee kinds; summary PDF and email; offer PDF after the acceptance fee; desk DetailPanel with per-stage buttons and merged documents PDF; calendar sessions and semester windows. |
| Create | `POST /pg/apply`; `/pg/first-degree`, `/qualifications`, `/referees`, `/documents`, `/passport`; `PUT /pg/calendar/sessions/{s}/{y}`. |
| View | Applications table with Excel; DetailPanel; History. |
| Edit | Referees re-saved (unsent rows re-created with new tokens); calendar. |
| Delete / deactivate | `DELETE /pg/documents/{id}`; declines are terminal. |
| Search | Programme combobox; status check. |
| Filters | Session. |
| Reports | Postgraduate return (§3.54). |
| Export | "Postgraduate applications" branded Excel (serial PGAPP); merged documents PDF; summary PDF; offer PDF. |
| Notifications | Email only: received, fee confirmed, School decided, decision ready, accepted, admitted, referee request, reference received, summary. Nothing to the HOD, Dean or School. |
| Approval workflow | SUBMITTED → DEPT_RECOMMENDED / DEPT_DECLINED → FAC_RECOMMENDED / FAC_DECLINED → OFFERED / NOT_OFFERED → ACCEPTED → ADMITTED. |
| Statuses | As above plus the `DECISION_LOCKED` mask; fee kinds APPLICATION / CHECKING / ACCEPTANCE; calendar PLANNED / CURRENT / CLOSED. |
| Validation rules | Programme POST GRADUATE; one application per email (`PG_APP_EXISTS`); password 6–100; fee gates (`PG_FEE_NOT_YET`, `PG_FEE_UNPAID`); documents PDF ≤ 8 MB, passport JPEG/PNG ≤ 4 MB; decision order enforced in SQL; a reference must belong to the application. |
| Security | HOD/Dean scope on the record; documents served sandboxed to the applicant; the offer-letter QR has no verifier; six-character passwords. |
| Audit trail | `pg_application` (+ trail trigger), `pg_referee`, `pg_prior_degree`, fees, calendar attached; `pg_applicant`, `pg_document` exempt. |
| Related modules | PG coursework (§3.20); Payments (§3.37); Fees (§3.36); Student records (§3.23). |
| Common errors | "An application already exists for this email."; "Pay the application fee before uploading your documents."; "Offer letter not available yet"; "This application is for another department's programme…"; decision buttons missing (wrong stage or session). |
| Troubleshooting | Sign in with the existing email; pay and "I've paid — check now"; confirm the ACCEPTANCE reference; choose the session explicitly (no PG session is CURRENT locally). |

**Status:** IMPLEMENTED; PARTIALLY IMPLEMENTED — offer-letter QR (no verify endpoint), PG calendar windows (informational; nothing enforces them); PLACEHOLDER — the `pg/home` route; NOT IMPLEMENTED — reopening a declined application, desk-side notices.

### 3.20 Postgraduate coursework

| Point | Content |
|---|---|
| Purpose | The School's own course catalogue per programme; a postgraduate registers per session and semester; HOD/School endorses; CA and examination marks graded on the PG scale (A 70+, B 60–69, C 50–59, F < 50); GPA/CGPA with deficiency courses excluded; the Secretary's read-only Registration, Examinations and Senate desks; the PG students register with status changes. |
| Users / roles | Student (POSTGRADUATE); `DESK` hod, academic, pgschool, pgsecretary, super (no department scope); Secretary desks `READERS` pgsecretary, pgschool, academic, registrar, dregistrar, super; register: admissions READERS; status change: SPGS. |
| Navigation | Academic → Courses `/admissions/postgraduate/courses`, Course Results `/results`, Registration `/registration`, Course Examinations `/examinations`, Results to Senate `/senate` (pgsecretary), Students → PG Students `/students`; pgstudent Academic → Course Registration & Results `/student/pg-courses`, Academic Progress `/student/pg-progress`. HOD and Academic Office have the API right but no menu entry. |
| Dashboard | Register tiles PG students / PGD / Master's / Doctoral / On probation; Secretary tiles. |
| Main features | Course upload template and import; Add a course; Endorse registration; per-course CA/Exam Save; student checkbox registration with mode Full-time/Part-time; progress checklist (advisory); Defer/Withdraw/Reinstate/Readmit with an instrument. |
| Create | `POST /pg/coursework/courses[/import]`; `POST /pg/coursework/register`; `POST /pg/coursework/score`; `POST /pg/students/{id}/status`. |
| View | All postgraduate courses; registrations (Student, Programme, Mode, Courses, GPA, Status); register (CGPA, Standing, Research stage). |
| Edit | Scores upsert per entry; registration replaced while unscored. |
| Delete / deactivate | None (courses have `active`; no UI toggles it). |
| Search | None. |
| Filters | Programme, Session, Semester; register Programme, Level, Gender, Entry session, Standing. |
| Reports | Postgraduate return. |
| Export | Course template only; no Excel of registrations, results, register or Senate list. |
| Notifications | None. |
| Approval workflow | Registration DRAFT / SUBMITTED / ENDORSED (endorse has no precondition). |
| Statuses | Mode FULL_TIME / PART_TIME; standing NEW / GOOD / PROBATION (< 2.50); student ACTIVE / DEFERRED / WITHDRAWN. |
| Validation rules | Units 0–12; kind CORE/ELECTIVE/DEFICIENCY/RESEARCH; semester 1–2; `ck_pg_score_total` 0–100 (CA + exam); deferment gate trigger; `PG_NOT_STUDENT`. |
| Security | A HOD may endorse and score any PG registration; `pg_research_event.by_person` left null. |
| Audit trail | `pg_course`, `pg_registration(_entry)`, `pg_score` attached. |
| Related modules | PG admissions (§3.19); PG research (§3.21); Deferments (§3.25); Documents (§3.51 — PG transcripts). |
| Common errors | "No courses listed for this semester yet"; "REGISTRATION UNAVAILABLE: your deferment…"; 23514 on `ck_pg_score_total`. |
| Troubleshooting | Upload the programme's catalogue; note the student screen offers semesters 1–2 only. |

**Status:** IMPLEMENTED; NOT IMPLEMENTED — exports, menu access for HOD/academic, PG registration-window enforcement; CA/exam weighting is text only.

### 3.21 Postgraduate research and awards

| Point | Content |
|---|---|
| Purpose | One research record per candidate through supervision, proposal, seminar, title with plagiarism figure, panel, draft, viva, corrections, final submission, the Secretary's clearance, the Board's recommendation and Senate's award (graduand row, GRADUATED); every document kept by kind and version; the School's roster of external examiners. |
| Users / roles | Student (own record, documents); `SCHOOL` pgschool, pgsecretary, super (pipeline, supervisors, panel, actions, review); roster read by admissions READERS, add by SPGS. |
| Navigation | Academic → Research Desk `/admissions/postgraduate/research` (pgschool), Research Seminars `?stage=PROPOSAL_APPROVED` (pgsecretary), Examination Panels / Panels & Viva `?stage=DRAFT_SUBMITTED`, Thesis Clearance `/clearance`, School Board `/board` (pgschool), External Examiners `/examiners`; pgstudent Research → Research & Thesis `/student/research`. |
| Dashboard | Pipeline tiles In the pipeline / Supervision / Proposal / Seminar & title / Examination / Awarded; Board tiles Awaiting the Board / With Senate / Awarded. |
| Main features | Stage select (16); detail with Supervisors (add), Panel (add), Advance buttons per stage, Withdraw candidate, document Accept/Return; Board Recommend and Record Award (Senate minute); clearance "Clear for binding"; roster "Appoint an examiner"; student Save topic / Submit proposal / Submit Document (PDF/.docx ≤ 25 MB). |
| Create | `POST /pg/research/{id}/supervisor|panel-member|action`; `/me/proposal`; `/me/documents`; `POST /pg/examiners`. |
| View | Pipeline table; milestones; documents table; roster. |
| Edit | Topic until proposal approval (`PG_TOPIC_LOCKED`). |
| Delete / deactivate | Withdraw (terminal). No supervisor end/replace, no panel member removal, no roster edit. |
| Search | None. |
| Filters | Stage. |
| Reports | Postgraduate return (researching, awarded). |
| Export | None. |
| Notifications | Email to the student on every stage change ("Your research: {stage words}"); nothing on endorsement, scores, document review, or to supervisors/panel. |
| Approval workflow | REGISTERED → SUPERVISED → PROPOSAL_SUBMITTED → PROPOSAL_APPROVED → SEMINAR_HELD → TITLE_REGISTERED → PANEL_CONSTITUTED → DRAFT_SUBMITTED → VIVA_HELD → (CORRECTIONS →) FINAL_SUBMITTED → CLEARED → AWARD_RECOMMENDED → AWARDED; WITHDRAWN. |
| Statuses | Document SUBMITTED / ACCEPTED / RETURNED; viva outcome PASS_CLEAN / PASS_MINOR / PASS_MAJOR / SECOND_ORAL / FAIL; degree kind PROJECT / DISSERTATION / THESIS. |
| Validation rules | `PG_STAGE_ORDER` "This record is at 'x'; y follows 'z'."; plagiarism figure required to register the title; viva needs score and outcome; award needs a Senate minute and a matriculated student; document stage gates (`PG_DRAFT_EARLY`, `PG_FINAL_EARLY`); PDF/.docx sniffed. |
| Security | Documents served sandboxed; SCHOOL sees all. |
| Audit trail | `pg_research` (+ trail trigger), supervisors, panel, events, documents attached; blobs exempt. |
| Related modules | Graduation (§3.29 — `records.graduand`); External examiners (§3.22 — project link); Documents (§3.51). |
| Common errors | "An award is recorded on a Senate minute." from the Research desk's own award button (it sends no minute — use the Board page); "an award is recorded for a matriculated student"; "The draft is submitted for examination once your title is registered." |
| Troubleshooting | Record the award on the School Board page; matriculate first. |

**Status:** IMPLEMENTED — lifecycle, documents, award; PARTIALLY IMPLEMENTED — supervisors/panel (add only), PG examiner roster (list and add only), extexam link; CONFIGURED BUT UNUSED — routes `t/pgsupervision`, `t/pgproposals`, `t/pgtheses`.

### 3.22 External examiners

| Point | Content |
|---|---|
| Purpose | Record an external examiner, invite by a one-use fourteen-day link, activate an account (office `extexaminer`), record appointments, register final-year projects (UG or PG), release documents, assign projects on a rubric by a deadline, receive scored assessments, lock or reopen, extend, reassign, withdraw; a morning job reminds and flags overdue reviews; eight reports. |
| Users / roles | `DESK` academic, dregistrar, registrar, exams, hod, dean, pgschool, pgsecretary, admin, super (department/faculty offices reach their own unit); `FORM` academic, dregistrar, pgschool, admin, super (rubrics); `EXAMINER` extexaminer (must be ACTIVE); public invitation/activate. |
| Navigation | Academic → External Examiners `/examiners`, Examiner Appointments `/examiners/appointments`, Project Assignments `/examiners/projects`, Assessments `/examiners/assignments`, Examiner Reports `/examiners/reports` (ten offices); `/examiners/rubrics` from buttons; examiner menu Dashboard `/examiner`, My Projects, Pending Reviews, Submitted Reviews, My Profile; `/login/activate`. |
| Dashboard | Tiles Examiners / Assigned projects / Pending reviews / Submitted; Overdue reviews panel; examiner workspace tiles Assigned / Pending / Submitted / Overdue. |
| Main features | New External Examiner (18 fields, "Send the invitation email now"); Send/Resend Invitation; Suspend/Deactivate/Set Active; Edit; Record an Appointment; Keep File (CV/photo); Register a Project (candidate type-ahead over finalists and postgraduates); documents Release/Withhold and upload; Assign (examiner, form, deadline); Extend, Reassign, Withdraw; Approve and Lock, Reopen; rubric forms and criteria; examiner Save Draft / Submit Assessment; My Profile. |
| Create | `POST /examiners`, `/{id}/appointments`, `/projects`, `/assignments`, `/rubrics`, `/rubrics/{id}/criteria`. |
| View | Register; record with tabs Projects / Appointments / History; projects; assessments; assessment detail; reports. |
| Edit | Record; profile; criteria; deadline. |
| Delete / deactivate | Status SUSPENDED / INACTIVE (ends the office grant); End an appointment; Withdraw an assignment; Set a rubric inactive; criteria deactivated, never deleted. |
| Search | Register search; projects search; assignments search; candidate and supervisor type-aheads. |
| Filters | Session; status; examiner; "Overdue only"; report filters (Session, Faculty, Department, Programme, Examiner, Status, dates). |
| Reports | Eight kinds (External Examiner, Project Assessment, Examiner Workload, Department Assessment, Programme Assessment, Pending Review, Overdue Review, Submitted Assessment). |
| Export | CSV downloads (not branded Excel); no PDF. |
| Notifications | Email: invitation, activation (to the inviter and academic), appointment, assigned/reassigned/withdrawn, deadline changed, reminder (≤ 3 days), overdue (examiner and desk), submitted/resubmitted (desk and examiner), reopened, locked. No SMS. |
| Approval workflow | Assignment ASSIGNED → IN_REVIEW → SUBMITTED → LOCKED; REOPENED (version + 1); REASSIGNED / WITHDRAWN. |
| Statuses | Examiner INVITED / PENDING_ACTIVATION / ACTIVE / SUSPENDED / INACTIVE; appointment ACTIVE / ENDED (SUSPENDED never set); assessment DRAFT / SUBMITTED / LOCKED / REOPENED; recommendation PASS / PASS_WITH_CORRECTIONS / REASSESSMENT / FAIL. |
| Validation rules | `EXAMINER_EXISTS`; invitation 14 days, one use; password ≥ 10 not containing the email; files sniffed (CV/photo ≤ 5 MB; project docs ≤ 25 MB); one project per (student, session); assign needs an ACTIVE examiner, deadline ≥ today, an active rubric; submit needs every criterion scored, none over maximum, a recommendation and general comments ≥ 20 characters; reopen and status changes need a reason ≥ 5. |
| Security | Token-hash activation; examiner reaches only own live assignments and released documents; suspension ends the grant; grade from `policy.grade_of` (the UG scheme) even on PG rubrics. |
| Audit trail | `extexam.*` attached; `extexam.event` write-once; `invitation` and blobs exempt. |
| Related modules | Sign-in (§3.2); PG research (§3.21); Results (§3.30 — moderation feed reads `assessment.score`). |
| Common errors | "Your examiner appointment is not active."; "This invitation link has expired or was already used."; "This project is with that examiner already."; examiner sees "No documents released yet". |
| Troubleshooting | Resend the invitation; release the report on the project page; reminders need the mail dispatcher. |

**Status:** IMPLEMENTED (end-to-end test `ExaminersIT`); PARTIALLY IMPLEMENTED — moderation feed (no UI), PG roster link, PG research ↔ project result flow; NOT IMPLEMENTED — appointment letter and assessment PDF.

### 3.23 Student records, Student 360 and Records & Queries

| Point | Content |
|---|---|
| Purpose | The register of every admitted student (`people.student`), assembled live into a Student 360 record; the Registry's few writes (intake, status on an instrument, level correction, biodata, portal account, voluntary withdrawals, migrated clearance); the Records & Queries workbench over students, registration, results, examinations, allocation and clearance. |
| Users / roles | `READERS` academic, registrar, dregistrar, dvc, vc, records, dean, hod, exams, facultyexams, facultyofficer, ict, admin, super, bursar, library, security, housing, hrm, audit, lecturer; `WRITERS` academic, registrar, dregistrar; migrated clearance and withdrawals + ict, super; portal account registrar, dregistrar, academic, records, ict, super. |
| Navigation | Students → Students / Student Records → `/students` (academic, admin, dean, dregistrar, facultyofficer, hod, ict, registrar); Records & Queries → `/records` (eighteen offices); Student 360 `/students/{id}` from any list. |
| Dashboard | Migrated tiles On the register / Cleared everywhere / Not yet cleared; Voluntary withdrawals Due now / Closed so far. |
| Main features | Scope bar and "Find a student"; Student 360 with Change status (instrument required), Correct level, Portal account (first password), Finance card (V360: the session's fees, to the offices that read them), Academic standing (V360: CGPA and standing), eight clearance units, Registration, Record history, Biodata sections with per-field "From JAMB"/"Needs approval" badges; "Clear the N not yet cleared"; "Close all N due" voluntary withdrawals; Records tabs students / registration / fees / results / exams / allocation / clearance / attendance. |
| Create | Intake `POST /student/intake/{s}/{y}` (button on `/admissions`). |
| View | Register table (Matriculation no., Name, Programme, Level, Status); Student 360; records views. |
| Edit | `PUT …/biodata/{field}` (open fields; locked refused); status; level. |
| Delete / deactivate | Status change to WITHDRAWN, EXPELLED, TRANSFERRED_OUT, DECEASED, VOLUNTARY_WITHDRAWAL etc. — never a delete. |
| Search | Matriculation number, admission number or name (LIMIT 2000). |
| Filters | Faculty, department, programme, level, session; records course and semester. |
| Reports | Student register (§3.54). |
| Export | None on `/students` or `/records` (DTable only). |
| Notifications | None — status changes, biodata decisions and withdrawals send nothing. |
| Approval workflow | Biodata change PENDING → EVIDENCE_ASKED → APPROVED / REFUSED (see §3.27 — no producer). |
| Statuses | ADMITTED, ACTIVE, PROBATION, DEFERRED, SUSPENDED, RUSTICATED, WITHDRAWN, EXPELLED, TRANSFERRED_OUT, GRADUATED, DECEASED, DORMANT, VOLUNTARY_WITHDRAWAL. |
| Validation rules | Any status but ADMITTED needs a matric number; matric and admission numbers immutable ("the matriculation number % is permanent and is not changed"); instrument required; level in hundreds up to the final year with a reason; phone `^0[0-9]{10}$`. |
| Security | `/student/records/{view}` builds its scope from request parameters only (a HOD can read another department's rows by editing the URL); `/students/{id}` readable by every reader for any student. |
| Audit trail | `people.student`, `student_contact`, `biodata`, `biodata_change`, `status_change`, `enrolment`, `document`, `search_log` attached. |
| Related modules | Admissions (§3.17 — intake); Matriculation (§3.24); Sign-in (§3.2); Clearance (§3.28); Finance (§3.37). |
| Common errors | "a change of status is made on an instrument … and none was cited"; ADMITTED→ACTIVE by hand fails `ck_student_active_has_matric`; "No portal account has been opened for this number yet." |
| Troubleshooting | Matriculate instead of setting ACTIVE; open the portal account from Student 360 (needs a matric number). |

**Status:** IMPLEMENTED — register, 360 (V360: Finance and CGPA cards), status, level, biodata write, voluntary withdrawals, migrated clearance, portal account, every records tab (V360: fees, attendance, the CGPA column; held to the office's bound); NOT IMPLEMENTED — a search-log reader.

### 3.24 Matriculation and the matriculation number format

| Point | Content |
|---|---|
| Purpose | Turn ADMITTED students into ACTIVE ones by issuing the permanent matriculation number: generated faculty lists confirmed by Faculty Officers, one run per session in one transaction, single issue for stragglers, and since V263 a configured rule `MOAU/{FACULTY}/{PROGRAMME}/{YY}/{SEQUENCE}` with named series whose counters only move forward and a write-once history. |
| Users / roles | `READERS` academic, registrar, dregistrar, dvc, vc, records, dean, hod, facultyofficer, ict, admin, super; `OFFICERS` (query, withdraw, confirm) academic, registrar, dregistrar, facultyofficer; `RUNNERS` academic, registrar, dregistrar; `CONFIG` academic, registrar, dregistrar, super. |
| Navigation | Students → Matriculation → `/matriculation` (academic, dregistrar, registrar); Registered Students → `/matriculation` (facultyofficer); Matriculation Number Format → `/matriculation/config` (academic, dregistrar, registrar); `/matriculation/faculty/{code}` from Open. |
| Dashboard | Tiles Registered students / Confirmed by Faculty Officers / Faculties outstanding / Numbers issued; config tiles Series / Programmes with a code / Carrying none / Numbers issued on record. |
| Main features | Faculty lists table with Open; Query (reason + who clears it) / Withdraw query; "Confirm N students to the Academic Office"; "Issue number" per student; "Run matriculation for N students"; format rule (University code, separator, padding, components); series with "Last number issued — moves forward only"; faculty segment and series; per-programme code, own segment, series and next number; recent issues. |
| Create | `POST /matriculation/sessions/{s}/{y}/run`; `POST …/students/{id}/matriculate`; `PUT /matriculation/config/format|series/{code}|faculties/{code}|programmes/{code}`. |
| View | Faculty list (Admission number, Name, Department, Units, Fees "—", State); numbers issued most recently (25). |
| Edit | Configuration only; a number is never edited. |
| Delete / deactivate | Series can be set inactive. |
| Search | Programme search on the config screen. |
| Filters | Faculty filter; `?session=` (defaults to a hard-coded 2026/2027). |
| Reports | Matriculation Number Configuration. |
| Export | Config branded Excel/PDF (serial MAT, S/N first); faculty list CSV (not branded). |
| Notifications | "Your matriculation number" (email + SMS) on issue; nothing on query, confirm or configuration. |
| Approval workflow | Faculty list DRAFT → CONFIRMED; the run needs every faculty with rows confirmed. |
| Statuses | List state; student ADMITTED → ACTIVE with a status_change citing the run ref `MAT/YYYY/NNN`. |
| Validation rules | Run refuses an unconfirmed faculty; a student is issued only when ADMITTED, registered (APPROVED/LOCKED for the entry session) and `finance.position.paid_in_full`; number built from the format row (empty segments removed); "the sequence is spent, never reused" — a number on the register or in the history is passed over; series `last_issued` cannot go back; a programme set to carry a code must have one; University code `^[A-Z]{2,6}$`; codes `[A-Z0-9]{2,6}`; series `[A-Z][A-Z0-9_]{1,20}`; padding 0–8; separator "/" or "-". |
| Security | No faculty scope in code (a Faculty Officer can confirm any faculty's list by URL); history immutable by trigger. |
| Audit trail | `people.faculty_list`, `faculty_list_query`, `matriculation_run`, `matric_format`, `matric_series`, `matric_history` (write-once) attached. |
| Related modules | Registration (§3.13); Finance (§3.36); Student records (§3.23); Reference data (§3.10). |
| Common errors | "the run cannot start: Faculty of X has not confirmed its list"; "the matriculation number cannot be built: Programme … is configured to carry a code but has none" (the whole run rolls back); "the school fees for … are not settled"; "Series X has issued up to N; it does not go back." |
| Troubleshooting | Confirm every list; give the programme a code or set it to carry none on the format screen; the list's Fees column does not show who is unpaid — the run checks `finance.position`. |

**Status:** IMPLEMENTED — lists, run, single issue, V263 rule, series, history (seeded series: Administration 13556, College 6093, Pharmacy 198, Architecture 76, General 85631 in `db/V263`); PARTIALLY IMPLEMENTED — preview and history-search endpoints without UI; PLACEHOLDER — the faculty list's Fees column; the run screen's "What the run does" text still describes per-department sequences.

### 3.25 Deferments

> **Revised by V264 (26 September 2026):** the application fee (₦10,000, Bursary-stated) is paid through the existing payment reference before the form opens; the chain is now **Bursary → Head of Department → Faculty → Academic Office (forwards in batches DEF-DVC-YYYY-NNNNN; downloads only faculty-approved applications) → DVC (comment required; **final approval**, V265)**; the final approval marks the period's courses DEFERRED (never failed), leaves the CGPA untouched and extends the expected completion by the period deferred; deferred courses become due on the registration form on the return; supporting documents open in a modal viewer; the desk is searched on the server; new screens `/deferments/batches` and the filtered `/deferments/returns`; the Bursar and the DVC now hold the Deferments menu item. The entry below describes the V259 baseline where it differs; see *06 Workflows* §7.1 and *09 Feature Status* §3.21 for the current rules.

| Point | Content |
|---|---|
| Purpose | A matriculated student defers a semester or a session; the request passes department, faculty and Registry, or is returned, rejected or cancelled; a daily clock brings an approved period into force (status DEFERRED, registration refused by trigger), reminds before the return and the desk confirms the return; an approval letter PDF. |
| Users / roles | Student (own); `DESK` hod, dean, facultyofficer, academic, registrar, dregistrar, records, pgschool, pgsecretary, provost, collegesecretary, super, admin, bound by unit (department, faculty, PG, College, University); stage rules (`may`): hod at SUBMITTED, dean/facultyofficer at DEPT_RECOMMENDED, Registry (academic, registrar, dregistrar, super) approve at either recommended state; cancel Registry only; tick registrar, dregistrar, academic, ict, super. |
| Navigation | Academic → Deferment → `/student/deferment` (student, pgstudent); Students → Deferments → `/deferments` (twelve offices); `/deferments/{id}`, `/deferments/returns` from the desk. |
| Dashboard | Desk tiles Total / Pending / Under review / Approved / Rejected / Active deferments / Returning / Overdue returns; "Waiting at this desk". |
| Main features | Three-step student wizard (request, documents, review with declaration), Withdraw Request; desk list with filters and breakdowns; Review with "This desk's act" buttons (Recommend to the Faculty / Recommend to the Registry / Approve Deferment / Request Correction / Reject / Cancel Request / Confirm Return); Students Due to Return; Approval Letter. |
| Create | `POST /me/deferments`, `PUT /me/deferments/{id}`, `POST …/documents`, `POST …/submit`. |
| View | Deferment history; request, documents, student's record (status, standing, fees, registrations, previous deferments), desks, history. |
| Edit | While DRAFT or CORRECTION_REQUIRED. |
| Delete / deactivate | Cancel (Registry) / Withdraw (student, from an in-review state). |
| Search | Desk search. |
| Filters | Session, Semester, Type, Status, Faculty/Department/Programme (per bound); returns All/Due/Overdue/Upcoming. |
| Reports | Desk list. |
| Export | Branded Excel/PDF (serial DEF, S/N first: Deferment Number, Student ID, Student Name, Faculty, Department, Programme, Type, Session, Semester, Status, Request Date, Approval Date, Expected Return). |
| Notifications | Email + SMS to the student at every turn and email to the department/faculty/Registry desks (§8). |
| Approval workflow | DRAFT → SUBMITTED → DEPT_RECOMMENDED → FAC_RECOMMENDED → APPROVED → ACTIVE → COMPLETED; CORRECTION_REQUIRED, REJECTED, CANCELLED. |
| Statuses | Return status UPCOMING / DUE / OVERDUE / RETURNED; reference `DEF-YYYY-NNNNN`. |
| Validation rules | Eligibility (matriculated, not graduated/withdrawn/suspended, one live request, ≤ `max_sessions` 2); explanation ≥ 20 characters when required; a document for MEDICAL/MATERNITY/EMPLOYMENT; declaration; documents PDF/JPEG/PNG ≤ 5 MB, at most six; reject and correction carry a note; a deferment in force is not cancelled. |
| Security | Bound enforced on every desk read and act; documents sniffed and served sandboxed; the letter's QR points to `/verify/deferment/{reference}`, which does not exist. |
| Audit trail | `people.deferment`, `deferment_document`, `deferment_event` (write-once), reasons, setting attached. |
| Related modules | Registration (§3.13 — gate); PG coursework (§3.20 — gate); College (§3.35 — gate); Student records (§3.23 — status). |
| Common errors | "Deferment is asked for once you are matriculated…"; "You already have a deferment request…"; "This request is submitted; approve is not this desk's act at that stage."; "This deferment is outside your office's bound". |
| Troubleshooting | The department recommends first; set the HOD/Dean grant scope; run `POST /deferments/tick` when the clock has not fired. |

**Status:** IMPLEMENTED (clock 06:20 Africa/Lagos); NOT IMPLEMENTED — public verification of the letter, settings/reasons screen; CONFIGURED BUT UNUSED — document `verified_at/by`.

### 3.26 Inter-departmental transfers

| Point | Content |
|---|---|
| Purpose | A matriculated active student applies to move to another programme; pays the Bursary-set fee; current-department HOD, new-department HOD, Registrar and Academic Office approve in turn; the change of programme is effected on the register; the matriculation number never changes. An older committee/Senate path is still exposed by the API. |
| Users / roles | Student; `READERS` hod, academic, registrar, dregistrar, dvc, vc, ict, admin, super; `APPROVERS` hod, registrar, dregistrar, academic, super stage-checked; `OFFICERS` (paper application) academic, registrar, dregistrar, super; committee/Senate/withdraw/effect endpoints have no screen. |
| Navigation | Academic → Inter-Departmental Transfer → `/student/transfer`; Students → Inter-Departmental Transfer → `/transfers` (academic, hod, registrar); `/transfers/memo?type=`, `/student/transfer/letter/{id}`. |
| Dashboard | Student tiles Your department / Processing fee / Applications; office tiles for the four desks. |
| Main features | Apply (programme, reason, UTME score); "Pay the fee online"; seven-stage tracker; office tabs Current dept / New dept / Registrar / Academic / Completed / Declined / All with Approve / Decline; Record an application; memo document; approval letter. |
| Create | `POST /me/transfer`; `POST /me/transfer/{id}/fee`; `POST /transfers`. |
| View | Table Student / From → To / Entry · UTME · CGPA / Reason / Stage. |
| Edit | None. |
| Delete / deactivate | Decline with a reason. |
| Search | Searchable programme list. |
| Filters | Stage tabs. |
| Reports | Memo (recommended / withdrawn lists) for the DVC/SAIC. |
| Export | Print only. |
| Notifications | None. |
| Approval workflow | APPLIED → FROM_OK → TO_OK → REG_OK → EFFECTED; DECLINED; committee path RECOMMENDED / NOT_RECOMMENDED / APPROVED / WITHDRAWN. |
| Statuses | As above. |
| Validation rules | Matriculated and ACTIVE/PROBATION; reason non-blank; target ≠ own, not archived; one live application; the fee must be set ("the inter-departmental transfer fee has not been set by the Bursary") and confirmed before the first approval and before effecting. |
| Security | The office list is University-wide for every reader; buttons are stage-scoped and the server re-checks. |
| Audit trail | `people.transfer_application` attached. |
| Related modules | Finance (§3.36 — `fee_setting.transfer_fee`); Student records (§3.23); Transfer carry-over clearance (§3.59, V789: at the Academic Office's final approval the transfer may be recorded as one for academic underperformance, with **Step the level down to**). |
| Common errors | "Transfers are not open yet"; "This application is not ready at your desk. Awaiting payment."; "a transfer application is already in progress for this student". |
| Troubleshooting | Set the transfer fee on Finance → Fees; the student's menu shows the old structure until the next registration opens for the new programme. |

**Status:** IMPLEMENTED — application, fee, four-desk pipeline, decline, paper application; PARTIALLY IMPLEMENTED — committee/Senate/withdraw/effect (API only), the approval letter (hard-coded ₦10,000 and Senate/SAIC wording); NOT IMPLEMENTED — notifications.

### 3.27 Biodata changes

| Point | Content |
|---|---|
| Purpose | A queue where the Registry approves, refuses or asks for evidence on a student's requested change to an approval-tier biodata field. |
| Users / roles | Readers as §3.23; deciders academic, registrar, dregistrar. |
| Navigation | Students → Biodata Changes → `/students/biodata-changes` (academic with badge, registrar). |
| Dashboard | Tiles Awaiting evidence / Approved / Refused / Self-service changes. |
| Main features | Approve with evidence; Refuse (decision text required); Ask for evidence. |
| Create | None from any screen — `ref.biodata_field` holds only `open` and `locked` tiers; `askForChange` is never called. |
| View | Table Student / Field / From / To / Evidence / Action. |
| Edit | Decide once (`STU_CHANGE_DECIDED`). |
| Delete / deactivate | None. |
| Search | None. |
| Filters | `?state=`. |
| Reports | None. |
| Export | None. |
| Notifications | None (the screen text "the student is notified" is not implemented). |
| Approval workflow | PENDING → EVIDENCE_ASKED → APPROVED / REFUSED. |
| Statuses | As above. |
| Validation rules | Blank decision refused. |
| Security | Deciders only; readers see the queue. |
| Audit trail | `people.biodata_change` attached. |
| Related modules | Student records (§3.23); Student portal biodata. |
| Common errors | An always-empty queue. |
| Troubleshooting | None possible until a field carries the `approval` tier. |

**Status:** CONFIGURED BUT UNUSED — the screen and endpoints work but nothing can create a request.

### 3.28 Clearance

| Point | Content |
|---|---|
| Purpose | Independent sign-offs per purpose by eight units (BURSARY, DEPARTMENT, FACULTY, LIBRARY, HEALTH, HOSTEL, WORKS, ALUMNI): CLEARED or HELD naming the item; the latest position per unit; a student is clear when no unit's position is other than CLEARED. |
| Users / roles | Readers academic, registrar, dregistrar, dvc, vc, records, dean, hod, exams, facultyexams, facultyofficer, bursar, library, services, ict, admin, super (scope bound); `SIGNERS` academic, registrar, dregistrar (any unit), dean, hod, bursar, library, services, housing (own unit; housing also HOSTEL). |
| Navigation | Students → Clearance / Financial Clearance / Faculty Clearance / Department Clearance / Library Clearance / Student Clearance → `/clearance` (academic, admin, bursar, dean, dregistrar, hod, library, registrar, services). |
| Dashboard | Tiles Candidates for clearance / Fully cleared / Outstanding at one unit / Outstanding at two or more; "Where candidates are held". |
| Main features | Candidates table with one ✓/✗ column per unit; candidate panel with Clear / Hold ("What is outstanding"); "Clear the selected candidates"; "Export the held list"; "Notify held candidates" (stub). |
| Create | `POST /clearance/students/{id}/{unit}/clear|hold`. |
| View | Positions per purpose. |
| Edit | Rows are appended; `superseded_by` exists but nothing sets it. |
| Delete / deactivate | None. |
| Search | None. |
| Filters | Scope bar; `?purpose=` (CONVOCATION by default; EXAMINATION, HOSTEL, ID_CARD, LIBRARY, REGISTRATION, RESULTS, TRANSCRIPT by URL only). |
| Reports | None. |
| Export | Held list CSV. |
| Notifications | None — "Notify held candidates" returns 202 "The notification module is not on the portal yet; nothing was sent." |
| Approval workflow | None (independent sign-offs). |
| Statuses | Item HELD / CLEARED. |
| Validation rules | A hold names its item; "the X clears against its own record; Y does not sign for it". |
| Security | Unit/office scoping on signing; positions of any student readable by every reader. |
| Audit trail | `clearance.unit`, `clearance.item` attached; migrated clearances carry no officer. |
| Related modules | Documents (§3.51 — CONVOCATION and TRANSCRIPT gates); Hostel (§3.47 — writes the HOSTEL item); Graduation (§3.29); Registration class list (§3.13 — EXAMINATION flag). |
| Common errors | "A hold names the specific item outstanding."; migrated students show CLEARED everywhere with no officer. |
| Troubleshooting | Sign as the unit's office or as the Registry. |

**Status:** IMPLEMENTED — clear/hold/positions; PLACEHOLDER — Notify held candidates; PARTIALLY IMPLEMENTED — purposes other than CONVOCATION (URL only); NOT IMPLEMENTED — automatic clearance from library/bursary standing.

### 3.29 Graduation and alumni

| Point | Content |
|---|---|
| Purpose | The degree audit over finalists (CGPA over published results, first unpublished course), the graduand row with any unmet requirement, Senate approval on a minute (GRADUATED, notice), the classification summary and the alumni register. |
| Users / roles | View academic, registrar, dregistrar, dvc, vc, records, dean, hod, ict, admin, super (scope bound); audit academic, registrar, dregistrar, records; approve registrar, dregistrar, academic; alumni readers registrar, dregistrar, academic, records, vc, dvc, audit, deputyaudit, admin, super. |
| Navigation | Academic → Graduation / Graduation List / Graduation Records → `/graduation` (academic, dean, dvc, pgschool, pgsecretary, records, vc); Services → Alumni Register → `/alumni` (services — refused); pgstudent Graduation → `/student/graduation`; UG dashboard tile. |
| Dashboard | Tiles Finalists / Audit passed / Outstanding requirement / Awaiting clearance; alumni tiles On the register / Graduating sessions / Latest cohort / Showing. |
| Main features | "Run the degree audit for S"; exceptions table; classification summary by band; "Send the list to Senate" with a minute; alumni search and filters; student graduation steps, award panel and the eight-unit convocation clearance table. |
| Create | `POST /graduation/sessions/{s}/{y}/audit`, `/approve`. |
| View | Exceptions (Student, Programme, Unmet requirement, CGPA); alumni (Name, Matric number, Programme (award), Faculty, Class, Session). |
| Edit | None. |
| Delete / deactivate | None. |
| Search | Alumni search (client-side). |
| Filters | Session scope; alumni faculty and session. |
| Reports | None (DTable only). |
| Export | None. |
| Notifications | "Senate has approved your award" (email + SMS) to each graduand. |
| Approval workflow | `records.graduand.senate_state` AWAITING → APPROVED (REFERRED never set). |
| Statuses | As above; student → GRADUATED. |
| Validation rules | Minute required; APPROVED needs no unmet and a CGPA; final level hard-coded (600 MBBS, 500 LL.B/Pharmacy, else 400); unmet = "{course} not graded" / "No published result on the record" / "CGPA x — below pass threshold" (< 1.00). |
| Security | Scope bound on view; approval by three offices. |
| Audit trail | `records.graduand` attached; `trg_graduand_flags_documents` flags issued documents on change. |
| Related modules | Results (§3.30); Clearance (§3.28); Documents (§3.51 — certificates); PG research (§3.21 — `pg_award` writes graduands). |
| Common errors | "No degree audit has been run for S"; "the graduation list is approved on a Senate minute, and none was cited"; a finalist missing (no `people.enrolment` row at the final level). |
| Troubleshooting | Run roll-over/enrol-all on the calendar so enrolments exist. |

**Status:** PARTIALLY IMPLEMENTED — the audit checks only "every registered course published" and CGPA ≥ 1.00 (the screen claims core, credit-minimum, GST and project rules); IMPLEMENTED — Senate approval, classification, alumni register, student view; CONFIGURED BUT UNUSED — REFERRED; menu/guard mismatch for Support Services.

### 3.30 Results and score sheets

| Point | Content |
|---|---|
| Purpose | Examination sessions (MAIN, RESIT, SPECIAL) whose opening generates one score sheet per allocated offering; CA and examination marks entered or uploaded, submitted and attested; the nine-stage approval chain to PUBLISHED on a Senate minute; total, grade and points computed from the grading scheme with a one-mark grace; marks versioned; the computed broadsheet; the Senate schedule and publication. |
| Users / roles | `READERS` academic, registrar, dregistrar, dvc, vc, records, dean, hod, exams, facultyexams, facultyofficer, lecturer, ict, admin, super; `DESKS` lecturer, exams, hod, facultyexams, facultyofficer, dean, records, registrar, dregistrar, academic; `ENTRY` lecturer, exams, academic; `EXAMS` (sessions) records, academic, registrar, dregistrar; minute registrar, dregistrar. Stage→office map (`Sheets.DESK`) drives the UI only. |
| Navigation | Portal Management → Examination Sessions (the Director of ICT's; others read it) / CBT Sessions / Examinations → `/examinations/sessions`; Score Sheets / Score Entry / Upload Results (bulk) / My Score Sheets → `/results/sheets`; Score Sheet History → `/results/sheets/history`; Result Desk / Scrutiny Desk / Validation Desk → `/results/desk`; Departmental Approvals / Faculty Board / Verification Queue / Results to Senate / Senate Business → `/results/approvals`; Approval Chain → `/results/chain`; Result Pipeline → `/results/pipeline`; Broadsheet(s) → `/results/broadsheet`; Senate Schedule → `/results/senate`; Publication → `/results/publish`. |
| Dashboard | Exam-sessions tiles Open sessions / Courses examined / Candidates / Sheets due; submission monitor; desk tiles On this desk now / Not yet arrived / Sent on / Published; pipeline counts per stage; broadsheet tiles Candidates / Mean GPA / Passed every course / Carrying over. |
| Main features | Create/open/edit an examination session; sheet list with stage pills; score entry with template download, upload with whole-file validation, Save the draft, Submit and attest; held scripts panel (§3.31); Desk with "Forward N sets to {next}"; Approvals queue with Approve / Return / Remind; Chain ladder with per-stage act and the minute modal; Pipeline; Broadsheet with Senate lists and remarks; Senate schedule "Record the minute and release"; Publication "Release to candidates on the minute". |
| Create | `POST /results/exam-sessions` (+ open); `PUT /results/sheets/{id}/scores`; `POST /sheets/{id}/advance`; `POST /results/senate/minute`. |
| View | Roll table (S/N, Matriculation number, Name, Programme, Lv, CA, Exam, Total, Grade, Points, Outcome); "Marks on this sheet"; ladder of decisions. |
| Edit | A saved mark is locked until the sheet is returned; an amended row needs a reason; exam-session dates editable, keys fixed once sheets exist. |
| Delete / deactivate | None; CLOSED exam session never set. |
| Search | PickSheet list; DTable search. |
| Filters | Session, Semester, Standing (history); scope bar with course (approvals); programme/level/session/semester (broadsheet); faculty (senate). |
| Reports | Submission monitor; broadsheet ("Examination reporting sheet"); Senate schedule by faculty. |
| Export | Score-sheet template (xlsx/csv), marked sheet (xlsx/pdf, landscape, no QR), validation report CSV, broadsheet Excel (serial BRD) and print PDF. |
| Notifications | None on publication; Remind/Escalate send by email and text and are kept (V359); `trg_score_flags_documents` flags issued documents when a score changes. |
| Approval workflow | ENTRY → VERIFICATION (exams) → DEPT_BOARD (hod) → FACULTY_SCRUTINY (facultyexams) → FACULTY_COMPILATION (facultyofficer) → FACULTY_BOARD (dean) → RECORDS (records) → SENATE (registrar/dregistrar, minute) → PUBLISHED; RETURN to ENTRY with a comment from any stage but ENTRY/PUBLISHED. |
| Statuses | Sheet stage as above; exam session DRAFT / OPEN (CLOSED unused); score outcome GRADED / ABSENT / WITHHELD / INCOMPLETE / MALPRACTICE / EXEMPTED. |
| Validation rules | Every candidate needs a mark or an outcome before submit; BR-006 "you approved the previous stage of this sheet; another desk must approve this one"; a minute to publish; marks within the course split (`ca_max`, default 40); `RES_MARK_ON_RECORD`; `RES_AMENDMENT_SAYS_WHY`; exam dates in order; one session per (session, semester, kind); grace 39 → 40. |
| Security | The office-per-stage rule is not enforced in SQL (any DESKS office can advance any stage through the API); a DESKS office can publish a single sheet by passing the minute at SENATE; lecturer ownership checked on every read/write. |
| Audit trail | `assessment.exam_session`, `score_sheet`, `score` (append-only versions), `decision` (write-once), `exam_timetable` attached. |
| Related modules | Allocation (§3.12); Registration (§3.13 — rolls); Grading policy (§3.30 note); Held scripts (§3.31); Result queries (§3.32); Student results/exam cards (§3.33); Documents (§3.51). |
| Common errors | "N registered candidate(s) on this sheet have no mark and no outcome"; "A saved mark is on the record; the lecturer does not change it on their own"; "a result reaches a student on the Senate minute that approved it, and none was cited"; "{code} is not allocated to you in {session}"; upload "was not accepted — N lines refused, nothing written". |
| Troubleshooting | Give every roll row an outcome; ask for a Return to amend; another holder of the office records the minute; allocate the offering so the sheet is generated. |

Grading policy note: `policy.grade_band` A 70–100 (5), B 60–69 (4), C 50–59 (3), D 45–49 (2), E 40–44 (1), F 0–39 (0) under `SEN/2015/44`; classification First 4.50–5.00, 2:1 3.50–4.49, 2:2 2.40–3.49, Third 1.50–2.39, Pass 1.00–1.49 (no band under 1.00, so the class is "—"); GPA/CGPA by `assessment.student_gpa`; probation/advised-to-withdraw by `assessment.standing_of`. No screen edits these tables; grades are computed under the scheme in force at `current_date`.

**Status:** IMPLEMENTED — sessions, entry, upload, chain, broadsheet, Senate release, re-sits; PLACEHOLDER — Remind/escalate, the Chain screen's "Raise an amendment" and "View as a student" buttons (no handler), "withheld set" text on the Senate screen; PARTIALLY IMPLEMENTED — second examiner acting at VERIFICATION (the stage belongs to the `exams` office; the second examiner only gains read access); NOT IMPLEMENTED — publication notices, printing the Senate schedule, an amendment path for a PUBLISHED sheet.

### 3.31 Held scripts

| Point | Content |
|---|---|
| Purpose | A mark from a candidate who sat without being on the roll is held against the sheet by matriculation number; released into the sheet as a new score version when the registration is approved; lapses at the semester's late-registration date; the Bursary reads who is waiting and what they owe. |
| Users / roles | Hold/withdraw `ENTRY` lecturer, exams, academic (no ownership check); read: results readers + bursar; owing list bursar, academic, registrar, dregistrar, exams, hod, dean, records, vc, dvc, admin, super. |
| Navigation | The "Scripts from candidates not on the roll" panel on `/results/sheets/{id}`; Finance → Held Scripts → `/finance/held-scripts` (bursar). |
| Dashboard | Bursary tiles Students / Scripts held / Still owing / Closing within 14 days. |
| Main features | Hold the script (number, outcome, CA, Exam, note); template and bulk upload (all-or-nothing); Withdraw; Bursary list with Closes, Due, Paid, Balance. |
| Create | `POST /results/sheets/{id}/held`, `/held/bulk`. |
| View | Held table (Standing pills Held / Released / Lapsed / Withdrawn). |
| Edit | None. |
| Delete / deactivate | Withdraw a still-held script. |
| Search | None. |
| Filters | None. |
| Reports | The owing list. |
| Export | Held-scripts template (xlsx); the Bursary list has no export. |
| Notifications | "Your {code} script is held until you register" (email + SMS). |
| Approval workflow | None. |
| Statuses | HELD → RELEASED / LAPSED / WITHDRAWN. |
| Validation rules | "no student on the register is numbered X"; "X is on the roll of {code}; enter the mark on the sheet"; "late registration for this semester closed on {date}"; split checks; one held script per sheet and student. |
| Security | Any lecturer can hold on any sheet id; a release can add a score to a sheet already past ENTRY or PUBLISHED. |
| Audit trail | `assessment.held_script` attached. |
| Related modules | Results (§3.30); Registration (§3.13 — release triggers); Finance (§3.37 — owing). |
| Common errors | As above; a held mark that never releases is LAPSED. |
| Troubleshooting | The Registry can move `late_registration_closes` on the calendar. |

**Status:** IMPLEMENTED; NOT IMPLEMENTED — ownership check for holding, an export of the owing list.

### 3.32 Result queries

| Point | Content |
|---|---|
| Purpose | For seven days after publication a student queries one mark (EXAM, CA or an absence); the department answers UPHELD, CORRECTED or CLOSED and the student is told. |
| Users / roles | Read/answer `DEPARTMENT` hod, lecturer, exams, dean, records, academic, registrar, super (department offices bound); student raises and reads own. |
| Navigation | Academic → Result Queries → `/results/queries` (hod, exams); student Academic → Result Query → `/student/query`. |
| Dashboard | Tiles Open / Shown / Corrected / Upheld; student tiles Window / Your queries / Answered / Marks corrected. |
| Main features | Answer modal (Finding, Answer text); student Raise a query (Course, Which mark, What you say is wrong). |
| Create | `POST /me/queries`; `POST /results/queries/{id}/answer`. |
| View | Reference `QRY-YYYY-NNNNN`, Student, Course, Mark on the sheet, What they said, State. |
| Edit | None (one answer). |
| Delete / deactivate | None. |
| Search | None. |
| Filters | Open / Answered / All. |
| Reports | None. |
| Export | None. |
| Notifications | "Your result query {ref} is answered" (email) and an SMS; the department is not told of a new query. |
| Approval workflow | RAISED → UPHELD / CORRECTED / CLOSED. |
| Statuses | As above; part EXAM / CA / ABSENT. |
| Validation rules | "no mark of yours is on this sheet"; window = PUBLISHED and `published_at + 7 days`; "a query on this mark is already open"; a query names its part and says what is wrong; answered in words. |
| Security | A student can only query a sheet carrying a score of theirs. |
| Audit trail | `assessment.result_query` attached. |
| Related modules | Results (§3.30). |
| Common errors | "the query window for this course is not open" (the HINT says "five working days"; the window is seven calendar days). |
| Troubleshooting | CORRECTED has no mechanical effect — a PUBLISHED sheet cannot be returned or amended. |

**Status:** IMPLEMENTED — raise, answer, notify; NOT IMPLEMENTED — the correction path after CORRECTED (UI text promises it), a notice to the department.

### 3.33 Examination sessions and examination cards (student side)

| Point | Content |
|---|---|
| Purpose | The student sees only what Senate published: per-semester results with the desk each unpublished sheet is on, GPA/CGPA and class of standing, a Statement of Results PDF with a QR, a broadsheet PDF, carryovers, the examination card with timetabled papers and an examination card PDF; the Examinations Office sets an offering's examination slot. |
| Users / roles | Student; exam slot `EXAMS` exams, facultyexams, records, academic, registrar, super (on the class-list desk); verification public. |
| Navigation | Academic → Results `/student/results`, Result Broadsheet `/student/broadsheet`, Carryover `/student/carryover`; Learning → Examinations `/student/exams`; slip `/student/results/{session}/{semester}`; slot on `/registration/class-list`. |
| Dashboard | Tiles This semester / Cumulative / Standing / Units this semester. |
| Main features | Results with "Where it is" stage per course; Academic summary (CUR, CUE, WGP, GPA, TCR, TCE, TWGP, LCGPA, CGPA); Download result slip; Print broadsheet; carryover list and "How a repeat is scored"; examination card per open exam session (Course, Date & time, Venue, Status Withheld / Card ready / Awaiting slot); Download exam card; Print the card. |
| Create | `PUT /results/offerings/{id}/exam-slot`. |
| View | As above. |
| Edit | None. |
| Delete / deactivate | None. |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | Semester Results PDF (QR to `/verify/results`, check code), Result broadsheet PDF (no QR), Examination card PDF (QR to `/verify/exam`). |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Withheld / Card ready / Awaiting slot; results withheld per session when the clearance scheme says so. |
| Validation rules | Results redacted server-side when `finance.clears(…,'RESULTS')` is false under a scheme in force; PDFs refuse 409 "Withheld" / "Nothing published" / "No approved registration" / "Not cleared for examinations". |
| Security | Stateless SHA-256 check codes on the QR; `/api/v1/verify/**` unthrottled. |
| Audit trail | Reads only (`assessment.exam_timetable` attached). |
| Related modules | Results (§3.30); Finance (§3.36 — scheme); Public verification (§3.53); Documents (§3.51 — transcripts). |
| Common errors | "Your results are withheld until your fees are settled"; "Not yet timetabled"; statement 409 "Nothing published". |
| Troubleshooting | Pay under the scheme's RESULTS rule; the Examinations Office sets the slot on the class-list desk. |

**Status:** IMPLEMENTED; PLACEHOLDER — the "Official transcript" button ("Arrives with the credentials module" — transcripts are under My Documents); the statement PDF's grading key is hard-coded, not read from policy.

### 3.34 CBT question bank

| Point | Content |
|---|---|
| Purpose | A per-course bank of multiple-choice questions tagged by topic, difficulty and marks with a blueprint count. There is no CBT examination: no test, paper assembly, delivery or scoring exists. |
| Users / roles | `READERS` lecturer, hod, exams, facultyexams, dean, academic, registrar, admin, super; `AUTHORS` lecturer, hod, exams, dean, super; no course or department scope. |
| Navigation | Academic → Question Bank → `/exams/question-bank` (exams); lecturers have no menu item. |
| Dashboard | Tiles Course / Active questions / Topics / Marks available; Blueprint (Topic × Easy/Medium/Hard). |
| Main features | Author a question (stem, four options, correct answer, topic, difficulty, marks); Retire / Restore. |
| Create | `POST /cbt/questions`. |
| View | Courses table; questions list. |
| Edit | None (retire and re-author). |
| Delete / deactivate | Retire (`active=false`). |
| Search | None. |
| Filters | `?course=`. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Active / Retired. |
| Validation rules | At least two options; answer within the options; difficulty EASY/MEDIUM/HARD; marks > 0; stem ≤ 2000. |
| Security | Any reader sees every course's bank. |
| Audit trail | `assessment.question` attached. |
| Related modules | Results (§3.30 — the lecturer's sheet list carries a question count). |
| Common errors | `CBT_OPTIONS`, `CBT_ANSWER`. |
| Troubleshooting | None. |

**Status:** IMPLEMENTED — the bank; NOT IMPLEMENTED — editing a question, CBT tests, scoping; the Examinations Officer's "CBT Sessions" menu item opens the results Examination Sessions.

### 3.35 College of Health Sciences (MB;BS)

| Point | Content |
|---|---|
| Purpose | From 200 Level a College student runs on the College's own years: semester-by-semester registration on that semester's fees, dated by the College calendar; postings with supervisors and logbooks from 400 Level; one Professional examination per level (CPE, PE1–PE4) with subjects marked CA + examination (+ clinical), pass judged by rule, provisional progression decisions confirmed by the College Academic Board on a minute (promote, resit, repeat, withdraw, graduate with Honours), Senate appeal after the Final; the 100 Level rule; the Student Payment Report. |
| Users / roles | `DESK` provost, collegesecretary, academic, registrar, dregistrar, admin, super; `DESK_OR_COORDINATOR` + mbbscoordinator; `EXAMINERS` DESK + lecturer, hod, exams, mbbscoordinator (College departments only); `READERS` + financecontroller, records, dean, hod, lecturer, exams, vc, dvc; `SUPERVISORS` lecturer, hod, exams + DESK (own posting); `PAYMENT_READERS` financecontroller, provost, collegesecretary, bursar, registrar, dregistrar, academic, dvc, vc, super; MBBS Coordinator bound to one level. |
| Navigation | College offices: Dashboard `/college/dashboard` (or `/college/coordinator`), Student Payment Report `/college/payments`, College Overview `/college`, Professional Examinations `/college/examinations`, College Calendar `/college/calendar`, Postings `/college/postings`, Logbooks `/college/supervision`, Score Sheet `/college/scoresheets` (coordinator); Academic → College of Health Sciences → `/college` (academic, records, registrar, super); Bursar → College Payment Report; lecturer → Postings I Supervise; student `/college/student`. |
| Dashboard | Tiles Students / Years open / Awaiting the Board / Postings this session; "What waits on the College"; "The session by level"; "The rotation this session"; "Fees this session"; coordinator tiles Level / Cohorts running / Students at the level / Awaiting the Board. |
| Main features | Register a year or semester (student or "Open the year for a student"); calendar dates per level with "Copy {prev}'s dates, a year on"; postings allocate/begin/complete/withdraw; logbook procedures, cases, attendance, mandatory events with Verify; results per subject and attempt; CA items; provisional decision override; "Confirm N decisions" with a Board minute; Senate appeal minute; score-sheet workbook download/upload/marked; payment report with Excel/PDF. |
| Create | `POST /college/register`, `/enrol`, `/allocations`, `/exams/{code}/results[/bulk]`, `/assessments`, `/exams/{code}/decisions|confirm|appeals`, logbook posts. |
| View | Candidates table with one column per subject and a Decision pill; overview; cohorts. |
| Edit | Decision while PROVISIONAL; allocations; calendar. |
| Delete / deactivate | Withdraw an allocation while ALLOCATED. |
| Search | Student search on postings; payment report search. |
| Filters | Session, Examination, Level, Posting, Show filters; payment report Period, Department, Programme, Level, Payment status. |
| Reports | Student Payment Report / Summary / by Programme; results and decisions CSV; reconciliation "ready for Senate" (read). |
| Export | Payment report branded Excel/print (serial CHSPAY, S/N first); score-sheet template and marked sheet (xlsx — **letterhead constant names "Moshood Abiola University of Science and Technology, Abeokuta"**); results CSV. |
| Notifications | None. |
| Approval workflow | Decision PROVISIONAL → CONFIRMED (Board minute); year OPEN → RESIT / CLOSED. |
| Statuses | Enrolment kind REGULAR / REPEAT / APPEAL, state OPEN / RESIT / CLOSED; attempt FIRST / RESIT / REPEAT / SENATE_APPEAL; outcome PROMOTE / RESIT / REPEAT / WITHDRAW_ADVISED / WITHDRAW_REQUIRED / APPEAL / GRADUATE; posting allocation ALLOCATED → IN_PROGRESS → COMPLETED / INCOMPLETE. |
| Validation rules | CA out of 30, examination out of 70, pass 50, attendance minimum (75 / 70 / none) bars; clinical component where the subject has one; results only once the year "reached final" (true when undated); a decision waits on every subject; the Board confirms on a minute; fees per semester (`finance.semester_cleared`); deferment gate; 100 Level: every non-GST course ≥ 50 else WITHDRAW_ADVISED (read-only advice). |
| Security | College examiner check binds department offices to College departments; `GET /assessments` reads any College student's CA for any EXAMINERS office; bulk results save the good rows of a partly refused sheet. |
| Audit trail | All `college.*` attached; `college.carry_over`, `college.project`, `college.department_unit` have no writer. |
| Related modules | Finance (§3.36 — semester fees); Deferments (§3.25); Student records (§3.23 — status changes); Statistics (§3.55). |
| Common errors | "The N Level year … has not reached its final semester"; "the N Level fees for {session} semester k are not yet cleared"; "the student has a College year still open"; "The MBBS Coordinator acts at N Level; this is M Level". |
| Troubleshooting | Date the level on the College calendar; pay the semester's fees; confirm the previous year's decisions. |

**Status:** IMPLEMENTED — years, calendar, postings, logbooks, examinations, decisions, Board confirmation, Honours, appeal, payment report, coordinator binding; PARTIALLY IMPLEMENTED — 100 Level rule (advice only, no withdrawal act), reconciliation to Senate (read only; nothing crosses to the University chain), CA items (not combined automatically); CONFIGURED BUT UNUSED — `carry_over`, `project`, `department_unit`, the Provost dashboard endpoint; NOT IMPLEMENTED — notifications, editing exam/subject/posting configuration; the score-sheet letterhead defect.

### 3.36 Finance: fee setup and the clearance scheme

| Point | Content |
|---|---|
| Purpose | State what each student owes for a session (fee lines with filters on level, entry mode, faculty, programme, fee group, semester, indigene and spillover), upload Council's approved structure in one go, put the clearance scheme in force, and state the applicant, postgraduate and transfer fees. |
| Users / roles | `FinanceController.READERS` bursar, registrar, dregistrar, academic, audit, ict, admin, super, vc, dvc; `BURSARY` (write) bursar, super; applicant fees `FEESETTERS` academic, registrar, dregistrar, bursar, ict, admin, super; PG fees bursar, pgsecretary, pgschool, super. |
| Navigation | Finance → Fee Setup and Schedule → `/finance/fees` (bursar; financecontroller and pgsecretary — refused); Fee Schedules → `/finance/fees` (admin). |
| Dashboard | Tiles Items stated / Charge to everybody / Confirmed this session / References waiting. |
| Main features | Add an item modal (Payment item, Amount, Session, Semester, Programme group, Level, Entry mode, Faculty, Programmes); End a line; "Upload approved fees (.xlsx / .csv)" (cross-tab, the College's programme blocks or one-row-per-fee; shown with its effect first; replaces only the faculties and programmes in the file, or the whole session on purpose); "Clear the {session} schedule"; "Confirm" a waiting reference against the bank's record; "Put the recommended scheme in force" (instrument, from); Applicant · Post-UTME fees; Postgraduate fees; Inter-departmental transfer fee. |
| Create | `POST /finance/sessions/{s}/{y}/schedule`; `POST …/fee-structure`; `POST /finance/clearance-scheme`; `PUT /admissions/sessions/{s}/{y}/applicant-fees`; `PUT /pg/sessions/{s}/{y}/fees`; `PUT /finance/transfer-fee`. |
| View | The charges table (Item, Applies to, Amount); references waiting. |
| Edit | `PUT …/schedule/{id}` (keeps only the first ticked programme). |
| Delete / deactivate | End (soft, `ended_at`); Clear the schedule. |
| Search | None. |
| Filters | Faculty, Semester, Spillover, per page. |
| Reports | None. |
| Export | "Download Excel" (plain `buildXlsx`, not branded) and a hand-built print window. |
| Notifications | None from this screen (confirming a reference sends the receipt, §3.37). |
| Approval workflow | None. |
| Statuses | Fee line live / ended; scheme in force by date range. |
| Validation rules | Level 100–900; semester 1–2 in the modal (the filter offers three); amount ≥ 0; a scheme must not overlap another; the charge engine applies a line when every filter is blank or matches; charges accumulate as semesters open. |
| Security | The page's data calls are 403 for financecontroller and pgsecretary although both menus route them here. |
| Audit trail | `finance.fee_schedule`, `fee_setting`, `policy.version`/`clearance_rule` attached. |
| Related modules | Payments (§3.37); Registration (§3.13 — semester gate); Applicant portal (§3.18); PG admissions (§3.19); Transfers (§3.26); Matriculation (§3.24). |
| Common errors | "no charge is stated for 2026/2027 yet"; a student's due is 0 (no matching line or no OPEN semester); "no clearance scheme in force … D-Q4 is unanswered". |
| Troubleshooting | State lines or upload the structure; open a semester; put the scheme in force. |

**Status:** IMPLEMENTED — lines, charges engine, structure upload, scheme, references confirm, applicant/PG/transfer fees; PARTIALLY IMPLEMENTED — access for Finance Controller and Secretary SPGS (menu only); hard-coded fallback session "2026/2027"; no success toast on applicant and PG fee saves; `ord` never editable.

### 3.37 Payments, references and the Bursary desks

| Point | Content |
|---|---|
| Purpose | Mint payment references (`MOAUM-FEE-…`, 24 h), confirm them (gateway, Bursary against a bank record, import, wallet), issue receipt numbers, answer every student's position, and run the Bursary desks: payments query, day book, bank credits (maker–checker), refunds (maker–checker), reconciliation attestation, hanging payments, held scripts owing. |
| Users / roles | Student (`/me/fees…`); readers as §3.36; `BURSARY` bursar, super; `RECONCILERS` bursar, audit, deputyaudit, super; refunds readers bursar, super, audit, admin, writers bursar, super. |
| Navigation | Student Start here → School Fees — Pay First `/student/fees`, receipt `/student/receipt/{reference}`; Bursar Finance → Payments Query `/finance/payments`, Transactions & Accounts `/finance/ledger`, Payment Investigation / Cash Office & Assets `/finance/exceptions`, Refunds & Credits `/finance/refunds`, Reconciliation `/finance/reconcile`, Hanging Payments `/finance/hanging`, Held Scripts `/finance/held-scripts`; admin and audit variants (§2). |
| Dashboard | Student tiles Session charge / Paid / Outstanding; Bursar dashboard; page tiles (Payments matched, Total collected; Collected / By card / By bank / From the wallet; Open / Proposed / Posted / Cash ceiling; Awaiting approval / Approved, to pay / Paid / All; Gateway settled / Matched / Exceptions / Hanging; Hanging now / Resolved without a person / Needs a person / The sweep). |
| Main features | Instalment chooser and "Generate a reference for ₦x"; PayByCard; Payment History with Receipt; receipt document with QR; payments query with breakdowns; day book with "Export the journal"; bank credit Record → Propose → Approve and post / Reject; refund Raise → Approve → Mark paid / Reject; reconcile Matched / Flag; hanging "Ask the gateway"; event Resolve. |
| Create | `POST /me/fees/references`; `POST /finance/bank-credits`; `POST /finance/refunds`; `POST /finance/reconciliation/{ref}/check`; `POST /finance/references/{ref}/confirm`. |
| View | Payment History (Paid / Awaiting confirmation / Expired); receipt; day book; payments; credits; refunds; reconciliation ledger. |
| Edit | None (rows are appended). |
| Delete / deactivate | Reject a proposal or a refund. |
| Search | None (filters only). |
| Filters | Payments: session, faculty, department, programme, level (100–600 hard-coded), category, channel, dates; ledger and reconcile: from/to; credits: Open / Posted / All; refunds by state. |
| Reports | Payments query; day book; reconciliation; Bursary tiles (`/finance/bursary`); revenue return (§3.54). |
| Export | Payments query branded Excel/PDF (serial PAY, S/N first, rows loaded on the page only); ledger "journal" export (branded xlsx despite the `.csv` name); receipt PDF with QR and check code. |
| Notifications | "Your payment is confirmed" (email) and "MOAUM: payment {ref} confirmed, receipt {no}." (SMS) on every confirmation path; nothing for credits, refunds or reconciliation. |
| Approval workflow | Bank credit UNMATCHED → PROPOSED → POSTED (a different officer) / back to UNMATCHED; refund PROPOSED → APPROVED (different officer) → PAID / REJECTED. |
| Statuses | Reference OPEN / EXPIRED / CONFIRMED (derived); receipt `RCT-YYYY-NNNNN`; reconciliation MATCHED / DISCREPANCY; gateway event outcomes SETTLED, ALREADY_SETTLED, UNKNOWN_REFERENCE, SHORT_PAID, NOT_SUCCESSFUL, IGNORED, BAD_SIGNATURE, GATEWAY_ERROR. |
| Validation rules | "no charge is stated for … yet"; "the amount X is more than the balance of Y"; unknown reference 23503; confirmation idempotent and by a person; a proposal needs a reason, a portal reference, an amount ≥ the reference and not already confirmed; "the officer who proposed a posting does not approve it"; a refund ≤ what was paid; a discrepancy needs a note. |
| Security | Public receipt verification token-gated (first 12 hex of SHA-256(`reference|receiptNo`)); maker–checker enforced by CHECK constraints and actor checks; a manual confirm cannot short-pay. |
| Audit trail | `finance.payment_reference`, `bank_credit`, `refund`, `payment_reconciliation` (append-only) attached. |
| Related modules | Fee setup (§3.36); Gateways (§3.38); Wallet (§3.42); Hostel, Library, Documents (purpose references); Held scripts (§3.31). |
| Common errors | "reference X is already confirmed"; "Money against a settled reference is a duplicate"; the ReconcileLedger error toast that fires on every successful load (bug). |
| Troubleshooting | Raise a wallet credit or refund instead of a second posting; a part payment needs a reference for the part. |

**Status:** IMPLEMENTED; NOT IMPLEMENTED — bank-credit REVERSED state; refund payout is recorded, not executed; two client bugs (reconcile toast; Hanging "Resolve" failure shows nothing).

### 3.38 Payment gateways

| Point | Content |
|---|---|
| Purpose | Hosted checkouts on Paystack, Flutterwave and Quickteller WebPAY; **Pay on Quickteller** (V299) — the payer sent to the University's biller page on quickteller.com with the portal's own reference in `cid` (and the amount), Quickteller's reference check and payment notification answered by the portal; signed webhooks, verification, a ten-minute sweep over hanging attempts, encrypted keys, the Quickteller billers and the collections import. |
| Users / roles | Checkout applicant, student; verify any authenticated for own reference, bursar/ict/admin/super/audit for any; `BURSARY` bursar, ict, admin, super (test checkout, sweep, resolve, Quickteller collections import, the billers and their **Send payers here** switch); `READERS` + audit, deputyaudit, registrar, vc, dvc; keys and the Quickteller notification credentials ict, admin, super; webhooks, `/payments/quickteller/start`, `/quickteller/return`, `/payments/paydirect/interswitch` (both messages, Oct 2026), `/paydirect/validate` and `/paydirect/notify` public. |
| Navigation | Finance → Payment Gateways → `/finance/gateways` (bursar, admin, ict); Hanging Payments (§3.37). |
| Dashboard | Tiles Gateways live / Events today / Settled, all time / Exceptions open. |
| Main features | Configured gateways table (Mode Live/Test/Off, webhook address, "Wired"); **Pay on Quickteller** panel — the two addresses to give Interswitch (reference check, payment notification) with Copy, the billers MAIN 04255101 `quickteller.com/bsum` and CHS 04263001 `quickteller.com/chsbsu` (code, name, Quickteller page, In use, **Send payers here**, **Carry the amount in the link**, the link a payer is sent to), Quickteller's last fifty reference checks, "Import and match" collections; key cards (Paystack, Flutterwave with hash, Quickteller WebPAY merchant JSON, **Pay on Quickteller service username and password**); "Open a test checkout"; "Verify with the gateway"; "Run the sweep now"; webhook and verification log with Resolve. |
| Create | `PUT /payments/gateways/{gateway}/key` (`paydirect` = the notification credentials); `PUT /payments/paydirect/billers/{scope}`; `POST /payments/paydirect/import`; `POST /payments/test-checkout`; Interswitch: `POST /payments/paydirect/interswitch` (either message, Oct 2026), `POST /payments/paydirect/validate`, `POST /payments/paydirect/notify`. |
| View | Log (When, Gateway, Event, Reference, Amount, Signature, Result). |
| Edit | Replace a key / configuration. |
| Delete / deactivate | Clear a key (the gateway turns off unless a service variable is set). |
| Search | None. |
| Filters | None. |
| Reports | Events (last 200), hanging, collections — on screen only. |
| Export | None. |
| Notifications | None of its own (a settlement triggers §3.37). |
| Approval workflow | None. |
| Statuses | Mode TEST / LIVE / OFF; biller In use / Send payers here; collection MATCHED / UNMATCHED / DUPLICATE / SHORT_PAID; reference checks VALID / INVALID; outcomes as §3.37 plus REVERSED. |
| Validation rules | Signature before parsing (Paystack HMAC-SHA512, Flutterwave `verif-hash`; Quickteller WebPAY re-queried; a Quickteller notification only with its service username and password, else Status 1); amount ≥ owed else SHORT_PAID; idempotent confirmation; a reversal kept for the Bursary; `PAY_ALREADY_CONFIRMED`, `PAY_REFERENCE_EXPIRED`, `PAY_NO_EMAIL`, `PAY_GATEWAY_NOT_WIRED`, `PAY_QUICKTELLER_OFF`, `QUICKTELLER_LINK` (a pay link only on an Interswitch host), `QUICKTELLER_REDIRECT_NEEDS_LINK`, `PAY_PD_CREDENTIALS`; a key needs `MOAUM_CONFIG_KEY`. |
| Security | Keys encrypted with pgcrypto and never returned; webhooks unthrottled; `/payments/quickteller/start` exposes reference, amount and payer to whoever holds the reference; `/payments/paydirect/validate` answers the payer's surname, first name and the amount for a payable reference to whoever holds it, and nothing for any other; no credential is ever written to the log; the XML reader refuses a DOCTYPE. |
| Audit trail | `gateway_event` (Quickteller's reference checks as source `VALIDATE`), `gateway_attempt`, `gateway_credential_event`, `paydirect_*` attached; `gateway_credential` exempt. |
| Related modules | Payments (§3.37); Applicant portal (§3.18); PG portal (§3.19); Wallet (§3.42). |
| Common errors | "Card and USSD payment arrive when a payment gateway is wired to the portal."; "A card checkout needs an email address on your record"; "Pay on Quickteller is not offered for this payment."; webhook 401; a notification answered Status 1 (credentials not set or not matching). |
| Troubleshooting | Set a secret; add an email under Profile; match the secret/hash on the gateway dashboard. |

**Status:** IMPLEMENTED (tested) — Paystack, Flutterwave, keys, sweep, test checkout, Pay on Quickteller (link, reference check, notification, collections import; `PaymentsIT`); IMPLEMENTED, UNVERIFIED AGAINST LIVE — Quickteller WebPAY hosted page and requery, and Pay on Quickteller until Interswitch points the biller at the portal; the PayDirect query API was withdrawn (27 September 2026); the test form prefills demo student `MOAUM/MTC/24/9903`.

### 3.39 Receipts

| Point | Content |
|---|---|
| Purpose | The Bursary's official receipt for a confirmed payment reference, on screen and as a PDF with a QR and a check code that opens the public ledger record. |
| Users / roles | Student (own); public verification. |
| Navigation | Payment History → Receipt → `/student/receipt/{reference}`; PDF `/student/receipt/{reference}/pdf`; `/verify/receipt/{reference}?c=`; `/verify` entry page. |
| Dashboard | None. |
| Main features | Receipt number, date, passport, payer, matric, programme · level, session, semester, Being payment for, TOTAL RECEIVED, channel, gateway or teller reference, Verification block; "Download PDF". |
| Create | Issued by `finance.confirm_payment` (`RCT-<year>-NNNNN`). |
| View | As above; unconfirmed → "This payment is not confirmed yet". |
| Edit / Delete | None. |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | PDF (A4, microtext band, "Issued by the portal on …"). |
| Notifications | The confirmation email carries the receipt number. |
| Approval workflow | None. |
| Statuses | Confirmed / not confirmed. |
| Validation rules | PDF 409 "Not confirmed". |
| Security | Verification token first 12 hex of SHA-256(`reference|receiptNo`); without it `{genuine:false}`. |
| Audit trail | Reads only. |
| Related modules | Payments (§3.37); Public verification (§3.53). |
| Common errors | "Not verified — No confirmed receipt matches this code." |
| Troubleshooting | Check the reference and code; a receipt is real only if it appears on the verify page. |

**Status:** IMPLEMENTED.

### 3.40 Legacy fees and payment history

| Point | Content |
|---|---|
| Purpose | Clear returning students' past school-fees history (amount paid or "cleared in full" per session/semester) and load the old portal's confirmed payment history as it was. |
| Users / roles | Legacy fees bursar, super, admin; payment history `MIGRATORS` bursar, super, ict, admin. |
| Navigation | Finance → Old Fees History → `/finance/legacy-fees`; Payment History Upload → `/finance/payments-history` (bursar). |
| Dashboard | Result tiles Rows read / Settled / No such student / Nothing to settle. |
| Main features | Template downloads; browser parsing; preview (first 200 rows); "Load n rows" in chunks of 500 / 400; idempotent on derived references (`MOAUM-LEG-…`, `MIGR-…`). V795: under *Start over*, *Sessions being loaded again* (Session, Deleted, Started over, Where it stands) with a note and **Reload complete** for the Bursar and the Super Administrator; until then the wallet does not pay such a session for a student whose record is not back. |
| Create | `POST /finance/legacy-fees {rows}`; `POST /finance/payments/import {rows}`; V795: `POST /finance/legacy-fees/reload-done {session, note}` (read: `GET /finance/legacy-fees/reload-pending`). |
| View | Preview table. |
| Edit / Delete | None. |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | Templates "Old fees history template.xlsx", "Payment history template.xlsx". |
| Notifications | None (no student is notified of an imported payment). |
| Approval workflow | None. |
| Statuses | Counters rows / cleared / no_student / no_due; rows / imported / duplicate / no_student / bad_amount / skipped. |
| Validation rules | Session `YYYY/YYYY`; a blank amount means settle in full against the schedule; rows without a matching student are counted, never created; a blank session is filed under LEGACY. |
| Security | Every import is the officer's act on the spine. |
| Audit trail | `finance.payment_reference` rows attached. |
| Related modules | Payments (§3.37); Student records (§3.23 — migrated students). |
| Common errors | "That file needs at least Matriculation Number and Amount columns."; `no_due` (no amount and no schedule). |
| Troubleshooting | Migrate the students first; state an amount or a schedule. |

**Status:** IMPLEMENTED; no success toasts on either upload.

### 3.41 NELFUND and funding sources

| Point | Content |
|---|---|
| Purpose | Load the Fund's remittance files, match rows to students, reverse money to the Fund, load the Fund's decision list, credit a wallet from a named source, approve and pay withdrawals, keep the sources of funding, read the funding report. |
| Users / roles | `BURSARY` bursar, admin, super; match a row bursar, registrar, dregistrar, academic, super; `READERS` + audit, deputyaudit, ict, vc, dvc. |
| Navigation | Finance → Funding Sources `/finance/sources`; Sources & Wallets `/finance/nelfund`; NELFUND Applicants `?tab=status`; Match a Remittance `?tab=match` (bursar); tabs Withdrawals, Sources, Report. |
| Dashboard | Tiles Received this session / Allocated to students / Unallocated / Reversed to the Fund; status tiles Applied / Approved / Not approved / Still with the Fund; report tiles Funded / Applied to school fees / Withdrawn / Held in wallets. |
| Main features | Load a remittance (template, upload or paste); Credit a student's wallet; Look up a student's wallet with "Reset wallet to zero"; Suspense Credit (Registry) / Reverse (Bursary); Load the Fund's list; withdrawals Approve / Decline / Mark paid; sources add/edit/turn off; report by source, by nature, cash-flow reconciliation. |
| Create | `POST /nelfund/batches`, `/nelfund/credit`, `/nelfund/status`; `POST /funding/sources`. |
| View | Batches; unmatched rows with owner; refusal reasons; withdrawal requests; statement. |
| Edit | Sources (same code edits). |
| Delete / deactivate | Reverse a row; Reset a wallet (destructive, reason); turn a source off. |
| Search | Statement lookup by number. |
| Filters | Session; tabs. |
| Reports | Funding report (`/funding/sessions/{s}/report`), also on `/reports/funding/view`. |
| Export | None on any NELFUND tab; remittance template. |
| Notifications | None from these desks (a matched credit applied to fees sends the payment confirmation). |
| Approval workflow | Withdrawal REQUESTED → APPROVED (Bursary) → PAID (a different officer) / REJECTED. |
| Statuses | Row MATCHED / UNMATCHED / REVERSED; Fund status APPROVED / NOT_APPROVED / PENDING (correctable flag). |
| Validation rules | "A remittance is rows: matriculation number, name, amount."; a hand match says on what evidence; a credit needs a reason and a known source; "the wallet has been applied; NGN X cannot be reversed"; "the officer who approved a withdrawal does not also pay it". |
| Security | Numbers passed as query parameters (they contain "/"); the portal records the Fund's decisions, never makes them. |
| Audit trail | `finance.nelfund_batch`, `nelfund_row`, `nelfund_status`, `funding_source`, `wallet_withdrawal` attached. |
| Related modules | Wallet (§3.42); Payments (§3.37). |
| Common errors | "No student carries the number X."; "row … is not in suspense". |
| Troubleshooting | Unmatched rows owned by the Registry need the identity confirmed then matched with a note; arrears block a withdrawal until legacy fees are imported. |

**Status:** IMPLEMENTED; RECORD ONLY — the payout of a withdrawal; the Sources tab duplicates `/finance/sources` with different code validation and no Note field.

### 3.42 Wallet

| Point | Content |
|---|---|
| Purpose | An append-only student ledger fed by NELFUND, grants, Bursary credits and top-ups; applied to the session's school-fee balance (which confirms a reference on channel "NELFUND wallet") and, from V795, to the school fees owed for past sessions as the historical account states them, oldest first (`docs/wallet-pays-outstanding-fees.md`); a surplus withdrawn to a bank account once the current session is paid and nothing is owed on the historical account for any session. |
| Users / roles | Student (`OFFICE_student`). |
| Navigation | Services → Wallet & Funding → `/student/wallet` (student, pgstudent). |
| Dashboard | Tiles Wallet balance / Funded / Applied to your invoices / Outstanding on your account; funding by source cards. |
| Main features | NELFUND status note (approved / not approved with the field to fix / pending); "Apply ₦x to my fees" (from V795 for what the wallet may pay the session, with a note naming what may not); V795: the panel "Fees owed from earlier sessions" ("Fees owed on your historical account" when it holds the page's session) (Session, Owed, Your wallet may pay, "Apply ₦x to {session}", the block's words, or "Nothing on your wallet: pay this session on your Fees page") and "Apply ₦x to all, oldest first"; statement; top-up reference + PayByCard; withdrawal request (bank, account number, account name). |
| Create | `POST /me/wallet/apply`, `/topup-reference`, `/withdrawal`; V795: `POST /me/outstanding-fees/wallet`, `/me/outstanding-fees/wallet-all`. |
| View | Statement (Date, Entry, Source, Reference, In, Out, Balance). |
| Edit / Delete | None. |
| Search | None. |
| Filters | `?session=`. |
| Reports | None. |
| Export | None. |
| Notifications | The payment confirmation on apply/top-up. |
| Approval workflow | Withdrawal (§3.41). |
| Statuses | Entry kinds CREDIT, TOPUP, APPLIED, REVERSED, REFUND; withdrawal REQUESTED / APPROVED / PAID / REJECTED. |
| Validation rules | Eligibility: session paid in full, no arrears, balance > 0, no pending withdrawal; "A top-up is for an amount."; "A withdrawal names the bank, the account number and the account name."; no client check that the amount ≤ balance. |
| Security | Students never see another wallet. |
| Audit trail | `finance.wallet_entry` attached (append-only except the Bursary reset). |
| Related modules | NELFUND (§3.41); Payments (§3.37). |
| Common errors | "Not available yet" with the API's reason. |
| Troubleshooting | Clear the session's fees and arrears first. |

**Status:** IMPLEMENTED.

### 3.43 General ledger (Accounting & Books)

| Point | Content |
|---|---|
| Purpose | A cash-basis double-entry set of books over the finance desk's money: chart of 33 accounts, sync of confirmed payments / paid refunds / paid vouchers, manual journals and reversals, trial balance, income & expenditure, balance sheet, account ledger. |
| Users / roles | Readers as finance READERS + deputyaudit; posting (sync, journal, reverse) bursar, super. |
| Navigation | Finance → Accounting & Books → `/finance/accounting` (bursar, admin). |
| Dashboard | Tiles Cash & bank on the books / Income this year / Expenditure this year / Surplus (deficit). |
| Main features | "Post them now" / Sync; tabs Overview, Trial balance, Income & expenditure, Balance sheet, Journal book, Account ledger; New journal (balanced lines); Reverse (mirror journal with a reason). |
| Create | `POST /finance/accounting/sync`, `/journals`, `/journals/{id}/reverse`. |
| View | Statements and the journal book. |
| Edit | None (postings are never edited). |
| Delete / deactivate | Reversal only. |
| Search | None. |
| Filters | Account, from/to on the ledger tab. |
| Reports | Trial balance; income & expenditure (also `/reports/income-expenditure/view`); balance sheet. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Journal POSTED / REVERSED; source MANUAL / AUTO. |
| Validation rules | "A journal needs at least two lines."; "Each line is a debit or a credit, and positive."; "The journal does not balance: debits X ≠ credits Y."; "A line names an account that is not on the chart."; a source transaction posts once. |
| Security | Posting by two offices. |
| Audit trail | `finance.gl_journal`, `gl_posting` (write-once) attached. |
| Related modules | Payments (§3.37); Expenditure (§3.44); Reports (§3.54). |
| Common errors | "does not balance"; "No such account." |
| Troubleshooting | Use postable codes from the chart. |

**Status:** IMPLEMENTED, unused so far (0 journals locally; sync is manual — no scheduler); the journal line `narration` has no input.

### 3.44 Expenditure: vouchers, budget, tenders, requisitions, stores and assets

| Point | Content |
|---|---|
| Purpose | Every University payment passes Internal Audit before money moves (voucher chain with queries and BR-006); budgets per cost centre with commitment accounting; tenders scored on a technical threshold before price; requisitions whose method follows the value; a consumables store and a fixed-asset register the audit directorate verifies; research grants (API only). |
| Users / roles | Vouchers: readers bursar, audit, deputyaudit, super, admin, vc; raise/pay bursar, super; advance/query/reject audit, deputyaudit, super (desk checked by acting office in SQL). Budget set bursar, super. Tenders writes bursar, super. Requisitions raise bursar, ict, registrar, hrm, dean, super; approve/po/close/reject bursar, super. Stores writes bursar, super; asset verify bursar, audit, deputyaudit, super. Grants write bursar, dvc, super. |
| Navigation | Audit Overview → Payment Vouchers `/` and Finance → A Voucher in Full `/vouchers`, Assets Register `/audit/assets`; Bursar → Payment Vouchers, Budget `/finance/budget`, Tenders `/finance/tenders`; dean/vc → Budget (dean refused); dean/hod/services → Requisitions `/finance/requisitions` (hod, services refused); library/services → Stores `/stores` (both refused); `/research/projects` (dean, lecturer refused; vc works). |
| Dashboard | Tiles On the audit desk / Queries open / Cleared to pay / All; Budget / Committed / Spent / Over budget; Open tenders / Awarded / All; Awaiting approval / Approved / Value awaiting / Requisitions; Inventory items / Below reorder / Fixed assets / Not verified in a year. |
| Main features | Raise a voucher; Sign & advance; Query; Answer query; Reject; Mark paid; Set a cost centre's budget; Open a tender, Record a bid, Score, Award, Cancel; Raise a requisition, Approve, Raise PO, Close, Reject; Add an inventory item, Adjust; Add a fixed asset, Verify, Condition. |
| Create | `POST /expenditure/vouchers|budget|tenders|requisitions`; `POST /stores/items|assets`; `POST /research/grants`. |
| View | Voucher trail; budget performance; bids ranked; requisitions; inventory and register. |
| Edit | Budget upsert; condition; adjust. |
| Delete / deactivate | Reject a voucher or requisition; cancel a tender; asset DISPOSED. |
| Search | None. |
| Filters | Voucher stage; financial year; tender/requisition state; store tabs. |
| Reports | Budget performance (`/reports/expenditure/view`); voucher trail; income & expenditure against budget. |
| Export | None on these pages (DTable Print). |
| Notifications | None. |
| Approval workflow | Voucher WITH_DIRECTOR → WITH_DEPUTY → WITH_AUDITOR → CLEARED → PAID (REJECTED from any non-final stage; an open query blocks); requisition RAISED → APPROVED (second person) → PO_RAISED → CLOSED / REJECTED; tender ADVERTISED → EVALUATED → AWARDED / CANCELLED. |
| Statuses | Method QUOTATION (< ₦2.5m) / RESTRICTED_TENDER (≤ ₦25m) / OPEN_BIDDING (tender codes RESTRICTED / OPEN differ); asset condition GOOD / FAIR / POOR / DISPOSED; grant PROPOSED / ACTIVE / COMPLETED / CLOSED / SUSPENDED. |
| Validation rules | "no person acts twice on a voucher (BR-006)"; "this desk is signed by audit, not by <office>"; pay only when CLEARED by the Bursary; budget available = budget − committed − spent; a non-responsive bid carries its reason; a lower responsive bid needs the Board's reason; store quantity ≥ 0. |
| Security | Free-text prompts for Query, Reject, Adjust, Condition; no PO or voucher document. |
| Audit trail | `expenditure.*` attached; `voucher_act` append-only. |
| Related modules | General ledger (§3.43 — paid vouchers sync); Reports (§3.54); HRM (§3.45). |
| Common errors | 403 on Requisitions/Stores for HOD, services, library; "a query stands against PV/…"; store adjust with text becomes `NaN`. |
| Troubleshooting | Route to another auditor; answer the open query; act as an office in the guard. |

**Status:** IMPLEMENTED — vouchers, budget, tenders, requisitions, stores, assets; PARTIALLY IMPLEMENTED — menu offices without API access (hod, services, library), the audit asset-verification page (read-only although the endpoint exists), research grants (backend without a working page); the Tenders page has an empty placeholder tile.

### 3.45 Human resources and payroll

| Point | Content |
|---|---|
| Purpose | The establishment (one live employment per person on a seeded grade/step), monthly pay runs with payslips (8 % pension, PAYE bands) under maker–checker, leave against typed entitlements, seventeen staff movements implemented only when an instrument is issued, recruitment vacancies and scored applicants, APER appraisal with promotion eligibility, the whole-person staff record. |
| Users / roles | Payroll readers hrm, bursar, audit, deputyaudit, admin, super, vc, dvc; build/approve/pay/cancel hrm, super; leave approvers hrm, hod (own department), dean, dregistrar, registrar, audit, admin, super; movements raise/issue hrm, registrar, super, approve hrm, registrar, dregistrar, vc, dvc, super; recruitment hrm, registrar, super; appraisal record hrm, registrar, dean, hod, super; staff record read 18 offices; `/me/leave*`, `/me/payslips` any authenticated. |
| Navigation | hrm: Overview → Movements `/`, Finance → Payroll `/payroll`, Staff → Open a Movement `/hr/movements`, Staff Records `/staff`, Recruitment `/hr/recruitment`, Leave Requests `/hr/leave`, Appraisal `/hr/appraisal`; bursar → Payroll; audit → Payroll Variance `/payroll/variance`, Staff Movements `/audit/staff`; hod → Leave, Appraisal; registrar → Recruitment, Staff Records (refused); housing → Staff Records (refused); every staff office Me → Leave & Payslip `/me`. |
| Dashboard | HR home tiles Staff on the establishment / Leave to decide / Instruments to issue / Open vacancies; payroll tiles Runs / Awaiting approval / Approved, to pay / Last net paid; leave, movement, recruitment and appraisal tiles. |
| Main features | Build the run (month), Approve, Mark paid, Cancel; payslips table; variance JOINED / LEFT / CHANGED; leave Approve / Decline; Open a movement (17 types, new grade and step), Approve, Decline, Issue instrument (`MOAUM/R/ACA/YYYY/NNNN`); Advertise a vacancy, Record an application, Score, Shortlist, State; Record an appraisal; self-service Request leave / Cancel and payslips. |
| Create | `POST /payroll/runs`; `POST /me/leave`; `POST /hr/movements`; `POST /hr/vacancies`, `…/applicants`; `POST /hr/appraisal`. |
| View | Establishment (Staff, Grade, Category, Monthly gross, Bank, Status); runs and payslips; promotion candidates; staff record pop-up with photo. |
| Edit | Appraisal upsert per person and cycle; vacancy state; applicant assess. |
| Delete / deactivate | Cancel a run; Decline; movements RETIREMENT/RESIGNATION/DISENGAGEMENT/DISMISSAL end the employment. |
| Search | None. |
| Filters | Leave tabs Awaiting / Approved / Declined / All; movement tabs; `?period=`; `?cycle=`. |
| Reports | Payroll variance; establishment; staff register and staff ratio (§3.54). |
| Export | None (DTable Print); no payslip PDF, no bank schedule. |
| Notifications | None. |
| Approval workflow | Run DRAFT → APPROVED (different person) → PAID / CANCELLED; leave REQUESTED → APPROVED / DECLINED / CANCELLED; movement REQUESTED → APPROVED → IMPLEMENTED / DECLINED (RETURNED unused). |
| Statuses | Employment ACTIVE / SUSPENDED / ENDED; vacancy OPEN / SHORTLISTING / INTERVIEW / OFFER / CLOSED / CANCELLED; applicant APPLIED / SHORTLISTED / RESERVE / REJECTED / INVITED / OFFERED / DECLINED / APPOINTED; appraisal SELF / SUPERVISOR / MODERATED. |
| Validation rules | "the officer who built a pay run does not approve it"; one run per month; every employment serving on a day of the month is paid (V770: ACTIVE, or ended by an exit taking effect after the month's first day — the exit's month in full; not one suspended, nor one suspended before its exit was entered; nobody for a month before their appointment; one payslip a person); one pending leave per person; days ≤ the type's max ("ANNUAL allows at most 30 day(s)"); annual balance; a movement needs an existing employment ("no employment on record for this person"); grade/step from the seeded 18 rows. |
| Security | HOD scoping depends on `staff_record.home_department`; vacancy state and assess accept any string satisfying the CHECK. |
| Audit trail | `hrm.*` attached; `staff_photo` exempt. |
| Related modules | Identity (§3.5 — importers write `staff_record`); Staff directory (§3.46); Expenditure (§3.44). |
| Common errors | "only a serving member of staff may request leave" (no employment serving today — ACTIVE, or ending on a date still to come; not suspended, nor suspended before its exit was entered, V770); "the leave runs past the last day of service (…): an exit takes effect on …"; "a pay run for <Month> already exists"; HOD sees no leave (no home department). |
| Troubleshooting | Real staff are not on the establishment unless seeded — **nothing in the API or migrations inserts `hrm.employment`** except `demo.sql`. |

**Status:** IMPLEMENTED (engine) but PARTIALLY IMPLEMENTED as payroll — no way to add staff to the establishment, set bank details or grades from the portal, no other deductions, no payslip PDF; PARTIALLY IMPLEMENTED — recruitment (free-form states, no link to employment; only Shortlist is a button); PLACEHOLDER — `/me` Appraisal / Appointment / Next increment tiles; wrong titles on `/audit/staff` and the HR home ("Staff movements").

### 3.46 Staff directory, profile and staff identity cards

| Point | Content |
|---|---|
| Purpose | "Who am I on this portal and under what instrument" (`/staff/me`), the member of staff's own academic profile (CV) and photograph, the establishment list, the department staff list, the staff register and the staff identity card PDF. |
| Users / roles | `/staff/me`, `/staff/profile` any authenticated (actor = token subject); `/payroll/staff` payroll readers; `/hod/staff` hod; staff register readers (§3.54). |
| Navigation | Me → Leave & Payslip `/me` (record, offices held; the staff card is printed by the card desk, V439, V698); My Profile `/me/profile` (lecturer menu; linked from `/me`); Staff → Staff Records `/staff`; Department Staff `/hod/staff`; Reports → Staff Register `/reports/staff`; `/staff/idcard/pdf[?id=]`. |
| Dashboard | `/me` tiles Leave taken / Leave remaining / Last payslip / Appraisal ("—"); `/staff` tiles On the roll / Academic / Non-academic / Monthly gross; department tiles Staff on the establishment / Hold a teaching office / Professors. |
| Main features | Profile panels Photograph, Who you are, Research, Research output, Engagement and recognition; "Save profile"; offices held with instrument; staff record pop-up from lists. |
| Create | None. |
| View | Establishment; department staff (Name, Rank, No., Sex, Teaching, Status). |
| Edit | `PUT /staff/profile`; `PUT /staff/profile/photo` (JPEG/PNG ≤ 2 MB). |
| Delete / deactivate | None. |
| Search | Staff register search (name, staff number or email). |
| Filters | Register: Faculty, Department, Rank, Category, Status, Office held. |
| Reports | Staff register. |
| Export | Staff register branded Excel (16 columns) and print view; staff card PDF. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Employment status; offices live flag. |
| Validation rules | Photo type and size; list fields must be JSON arrays; email regex in the DB; no format check on ORCID/URL. |
| Security | The staff card is the one in the register (V439, V698): its number `MOAUM/SID/YY/NNNNN`, valid while its holder is in service (V765: no end date, none printed); a PNG photo prints blank. |
| Audit trail | `hrm.staff_profile` attached. |
| Related modules | HRM (§3.45); Identity (§3.5); Reports (§3.54). |
| Common errors | "You are signed in, but the Registry has no record of you yet"; 409 "No staff number" on the card. |
| Troubleshooting | The Registry creates the person with a staff number. |

**Status:** IMPLEMENTED — record, profile, photo, lists, register, the staff card register (V439, V698; valid while its holder is in service, V765) and its PDF; PLACEHOLDER — the `/me` Appraisal/Appointment/Next increment tiles and a stale header comment.

### 3.47 Hostel accommodation

| Point | Content |
|---|---|
| Purpose | A student's whole stay on the record: inventory of halls, blocks, rooms and beds (a bed is a row); the session's window with fee, hold hours, eligibility rules and allocation method; applications with preferences and a roommate; desk review; the allocation run (seven methods, ballot from a published seed); holds that lapse and pass to the waiting list; the fee through an ordinary payment reference; acceptance under versioned rules; porter's check-in; transfers; maintenance; checkout inspection, damage charges and the hostel clearance that signs the HOSTEL unit. |
| Users / roles | `OFFICE` services, housing, registrar, admin, super; `READERS` + bursar, dregistrar, academic, ict, audit, vc, dvc; student under `/me/hostel…`; no hall-level scope. |
| Navigation | housing Accommodation → Hostel Dashboard `/hostel`, Application Window & Rules `/hostel/window`, Hostel Inventory `/hostel/inventory`, Applications & Waitlist `/hostel/applications`, Occupancy & Check-in `/hostel/occupancy`, Checkout & Clearance `/hostel/clearance`; services Students → Hostel Accommodation `/hostel`; student Services → Hostel `/student/hostel`; `/hostel/allocations/{id}`, `/hostel/students/{id}`; PDFs `/student/hostel/letter`, `/student/hostel/clearance`; `/verify/hostel/{ref}`. |
| Dashboard | Twelve tiles (Total beds, Occupied, Reserved, Available, Under maintenance, Students accommodated, Applications, Allocated, Waitlisted, Checked out, Pending clearance, Open maintenance); "Waiting at this desk"; seven charts; Housing dashboard at `/`. |
| Main features | Window (fee, hold window 1–720 h, dates, method, review required, waiting list, eligibility by status/level/faculty/hall kind, registration required, refuse hostel debt, rules text with version); inventory with Generate rooms (≤ 500) and close/reopen with affected occupants; applications review (Approve / Reject / Correction / Waitlist, bulk), Allocate into a named free bed; Generate Allocation (seed for BALLOT), Lapse expired holds; bed board and student views; allocation page Check in, Transfer, Cancel, Checkout inspection, Raise a damage charge, clearance items Clear / Hold / Waive / N/A, Complete, Reopen; transfer decisions; maintenance Update; student Apply, Pay, Accept (rules acknowledgement), Decline, Withdraw, Request transfer, Request checkout, maintenance, letters. |
| Create | `PUT /hostel/sessions/{s}/{y}/window`, `/hostel/halls-full|blocks|rooms-full|assets`, `POST /hostel/rooms/generate`; `POST …/applications/{id}/allocate|review|withdraw`, `…/draw`, `…/lapse`; `POST /hostel/allocations/{id}/checkin|transfer|inspect|charge|cancel`; student `POST /me/hostel/apply-full|fee-reference|accept|decline|transfer|checkout|maintenance-full`. |
| View | Applications table (17 columns exportable); occupancy Beds / Students / To check in / Checkout requested; clearances, checkout requests, transfer requests, maintenance tabs; history and trail. |
| Edit | Window (dates and rules after the draw); inventory; maintenance state/priority/assignee; delivery of clearance items. |
| Delete / deactivate | Close a hall/block/room/bed with a reason; Cancel an allocation; Withdraw an application; retire an asset. |
| Search | Applications and occupancy search (name, ID, application number, programme). |
| Filters | Standing, Faculty, Department, Programme, Level; Hostel, Block, Status, Gender; clearance status. |
| Reports | Occupancy by hostel in figures; bed board. |
| Export | Branded Excel/PDF (serial HST, S/N first): Hostel Occupancy by Hall, Hostel Inventory, Hostel Bed Inventory, Hostel Applications, Hostel Bed Board / Occupancy — Students, Hostel Clearance, Checkout Requests, Transfer Requests; allocation letter and clearance certificate PDFs with QR. |
| Notifications | Email + SMS to the student and email to the desk at every turn (§8 lists 24 events). |
| Approval workflow | Application APPLIED → ALLOCATED → CONFIRMED; LAPSED / UNSUCCESSFUL / WITHDRAWN / REJECTED; allocation HELD → CONFIRMED → ACCEPTED → CHECKED_IN → CHECKED_OUT; DECLINED / LAPSED / CANCELLED / TRANSFERRED; clearance PENDING → CLEARED / NOT_CLEARED. |
| Statuses | Window DRAFT / OPEN / CLOSED / ALLOCATED; transfer request SUBMITTED / UNDER_REVIEW / APPROVED / REJECTED / COMPLETED; maintenance RAISED / ASSIGNED / FIXED / CLOSED; occupancy OCCUPIED / RESERVED / MAINTENANCE / OUT_OF_SERVICE / AVAILABLE. |
| Validation rules | Eligibility messages ("A student whose status is {x} is not eligible", "Course registration for {s} has not been submitted", "An unsettled hostel damage charge of NGN {x} stands"…); one application per session; the draw runs once from a seed ≥ 6 characters; a hold expires at `allocated + hold_hours`; fee before acceptance; rules acknowledged before acceptance; check-in only on a confirmed, accepted allocation; a transfer/cancel/closure carries a reason; "% requirement(s) still pending" before completion; hall code `^[A-Z0-9]{2,8}$`; room beds 1–12. |
| Security | `/api/v1/verify/hostel/{ref}?c=` (V359) answers the record only with the allocation's own check code the QR carries, and is throttled with the other verification endpoints |
| Audit trail | All `hostel.*` attached; `hostel.event` write-once. |
| Related modules | Payments (§3.37 — `hostel.confirm_by_reference`); Clearance (§3.28 — HOSTEL item); Public verification (§3.53). |
| Common errors | "Accommodation for {session} is not open yet"; "Generate Allocation" disabled; "the draw for … was run on …"; "nobody checks in on a hold"; "Complete clearance" disabled. |
| Troubleshooting | Create and open the window; add rooms or approve applications; seat late applicants manually; confirm the fee; decide every item. |

**Status:** IMPLEMENTED (end-to-end test `HostelIT`; hourly hold clock); IMPLEMENTED but UNUSED BY THE UI — the V030 legacy endpoints; no menu for registrar/admin/super; category claims are not verified by the system; `CANCELLED` transfer state never set.

### 3.48 ICT help desk (tickets)

| Point | Content |
|---|---|
| Purpose | A student or member of staff raises a ticket (`TICK-YYYY-NNNNN`) with a category's own fields and up to ten attachments; the desk opens, works, resolves with a written resolution, and closes (requester confirms, desk closes on a reason, or auto-close after a quiet spell); internal notes the requester never sees; SLA hours by priority; reports; public tracking by number and email. |
| Users / roles | `REQUESTER` any signed-in non-applicant with a person record; `AGENTS` ictagent, ict, admin, super; `DIRECTOR` ict, admin, super. |
| Navigation | Administration → ICT Support Desk `/helpdesk`, ICT Support Reports `/helpdesk/reports`, ICT Support Settings `/helpdesk/settings` (ict, admin, super); ictagent Overview → ICT Support Desk; every staff office and student Me/Services → ICT Support Tickets `/tickets`; `/tickets/new`, `/tickets/{id}`, `/helpdesk/tickets/{id}`; public `/track`. |
| Dashboard | Desk KPIs Total tickets / New / Opened / In progress / Unassigned / High priority / Overdue / Average resolution; "With you"; Director's Agent workload and Tickets by category; requester tiles Open / Awaiting your confirmation / Closed / All. |
| Main features | Submit a New Ticket (category, dynamic fields, subject, description, attachments); Track a Ticket; requester Confirm Resolution / Reopen / Close This Ticket / Add an update; desk queue with server-side search, filters, sort, paging, Take; ticket Accept / Assign / Start Work / Resolve / Close as Resolved / Reopen / Escalate / priority / Close on a Reason; Internal Note vs Update to the Requester; categories editor with fields; SLA by priority; auto-close days; "Email every agent and the Director when a new ticket arrives". |
| Create | `POST /helpdesk/my/tickets` (+ attachments); `POST /helpdesk/admin/categories`. |
| View | Queue; ticket with conversation and history; reports. |
| Edit | `PUT /helpdesk/admin/categories/{id}`; `PUT /helpdesk/admin/settings`; priority. |
| Delete / deactivate | A category is deactivated, never deleted. |
| Search | Queue search (number, subject, name, matric/staff number, email, payment reference, username). |
| Filters | Status, Category, Priority, Agent, Raised from/To; report filters add Faculty, Department. |
| Reports | Tickets, Overdue, Average first response, Average resolution; monthly volume; breakdowns by status, category, priority, requester, faculty, department, agent. |
| Export | "Download the Report" CSV (not branded); no PDF, no printed ticket. |
| Notifications | Email only (§8): received, new ticket to agents, opened/status change, assigned, escalated, resolved, closed, reopened, agent update, requester update. |
| Approval workflow | SUBMITTED → OPENED → IN_PROGRESS → RESOLVED → CLOSED; REOPENED. |
| Statuses | As above; priority LOW / NORMAL / HIGH / URGENT; SLA seeded LOW 72/240 h, NORMAL 24/120, HIGH 8/48, URGENT 2/24. |
| Validation rules | Subject ≤ 200, description ≤ 8000, email reachable, required category fields, "ten tickets are open already"; resolution summary ≥ 5 and details ≥ 20; reasons ≥ 5; attachments PDF/JPEG/PNG ≤ 5 MB, sniffed, ≤ 10; tracking 12 lookups per 15 minutes per IP and email. |
| Security | Requesters never read internal notes or files; attachments served sandboxed; the public track answers with no names. |
| Audit trail | `helpdesk.*` attached; `ticket_event` write-once; blobs exempt. |
| Related modules | Notices (§3.3); Identity (§3.5 — `ictagent` office). |
| Common errors | `HELPDESK_NOT_A_MEMBER`; "a ticket is resolved from in progress"; "only an ICT Support Agent or the Director of ICT takes a ticket"; tracking "No ticket with that number was raised with that email address." |
| Troubleshooting | Create the person record; Start Work first; grant the `ictagent` office. |

**Status:** IMPLEMENTED (end-to-end test `HelpdeskIT`; auto-close off by default); NOT IMPLEMENTED — satisfaction rating.

### 3.49 Help & Requests (service requests to an office)

| Point | Content |
|---|---|
| Purpose | A student's one-line request to one of eight offices (Registry, Bursary, ICT, Library, Student Services, Academic Office, My department, Housing) with detail and up to six documents; the office answers on the record, resolving or keeping open; the student is told. |
| Users / roles | Student; `OFFICES` registrar, dregistrar, bursar, ict, library, services, academic, hod, housing, admin, super — each sees only requests addressed to its own code (admin, super, ict see all). |
| Navigation | Services → Help & Requests → `/student/support` (student, pgstudent); the office desk `/support` is on no menu. |
| Dashboard | Desk tiles Open (oldest age) / Answered still open / Resolved / All. |
| Main features | Raise a new request (office pills, subject, detail, documents); desk Answer modal with "This resolves the request." |
| Create | `POST /me/requests` (+ documents); `POST /support/requests/{id}/answer`. |
| View | Your requests; desk table. |
| Edit / Delete | None; no student reply. |
| Search | None. |
| Filters | None. |
| Reports | None. |
| Export | None. |
| Notifications | "Your request {ref} is resolved" / "…has an answer" (email + SMS); none to the office. |
| Approval workflow | OPEN → RESOLVED or WITH_OFFICE (CLOSED never set). |
| Statuses | As above; reference `SR-YYYY-NNNNN`. |
| Validation rules | Office in the eight; "say what the problem is, in one line"; five open requests at most; ≤ 6 documents, PDF/JPEG/PNG ≤ 2 MB (no magic-byte sniffing). |
| Security | Ownership and office checks; `dregistrar` is in the guard but cannot be addressed (desk always empty); a HOD sees every "hod" request, not only their department's; documents served without `nosniff`/sandbox. |
| Audit trail | `platform.service_request`, `request_document` attached. |
| Related modules | ICT help desk (§3.48 — separate by design); Student portal. |
| Common errors | "five requests are open already"; an office sees nothing (requests are per office code). |
| Troubleshooting | Open `/support` directly. |

**Status:** IMPLEMENTED — raise and answer; PARTIALLY IMPLEMENTED — the office desk is on no menu; NOT IMPLEMENTED — student reply, HOD department scope, reminders; CONFIGURED BUT UNUSED — CLOSED.

### 3.50 Clinic (University Health Services)

| Point | Content |
|---|---|
| Purpose | A minimal clinic record: booking or walk-in, triaged waiting list, opening the record (logged), concluding with an outcome the student sees, a referral, a clinical note that never leaves the clinic, and a fitness status; consent to blood group, genotype and allergies. |
| Users / roles | `CLINIC` services, super; student for `/me/health…`. |
| Navigation | Overview → Clinic → `/clinic` (services, home); student Services → Health → `/student/health`. |
| Dashboard | Tiles Encounters today / Awaiting triage / Referrals this month / Fitness recorded. |
| Main features | Patient arrives (number, presenting complaint, triage); Look the patient up; Booked with Arrived; Waiting list with See now / Open; Conclude the visit (Outcome, Referred to, Fitness, Clinical note). |
| Create | `POST /health/visits`; student booking `POST /me/health/appointments`. |
| View | Waiting list, concluded today, earlier visits. |
| Edit | Consent / restrict (student). |
| Delete / deactivate | Student cancels a BOOKED appointment. |
| Search | Patient lookup. |
| Filters | None. |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Appointment BOOKED → SEEN / CANCELLED (MISSED unused); visit WAITING → IN_CONSULTATION → DONE (LEFT unused); fitness PENDING / FIT / UNFIT / FIT_WITH_CONDITIONS. |
| Validation rules | "say why you want to be seen"; "choose a time ahead"; one booked appointment; "the patient is already on the waiting list"; "a visit is concluded with its outcome"; triage URGENT / STANDARD / ROUTINE. |
| Security | Every record read is logged and shown to the patient; notes returned only to the clinician; no dedicated clinician office. |
| Audit trail | `health.profile`, `appointment`, `visit` attached; `note` and `record_access` exempt with stated reasons. |
| Related modules | Clearance (§3.28 — HEALTH unit signed by services manually). |
| Common errors | "Nobody carries the number X"; "an appointment already stands". |
| Troubleshooting | Use the matric or admission number as issued. |

**Status:** IMPLEMENTED — booking, arrival, triage, open, conclude, fitness; NOT IMPLEMENTED — pharmacy/dispensing ("Pharmacy stock is not on the portal"), prescriptions, lab, medical certificates, notifications, exports; CONFIGURED BUT UNUSED — MISSED, LEFT.

### 3.51 Documents, certificates and transcripts

| Point | Content |
|---|---|
| Purpose | Digital academic documents (V262) on the credential store: a policy per kind (degree certificate, official full transcript, sessional transcript, mini-transcript, statement of academic record); versioned templates; the statement built from the authoritative result record and kept byte for byte with a SHA-256 hash, a Crockford verification code and a number `PREFIX/YYYY/NNNNNN`; the request pipeline (invoice, validation, generation, quality check, release by a second officer, delivery by expiring tokens or courier, completion); degree certificates issued singly or in a run; revoke on a minute; reissue as a new version; flags when a result or award changes; the student's library; the legacy transcript queue and the printed certificate register. |
| Users / roles | `READERS` academic, registrar, dregistrar, records, dvc, vc, bursar, ict, admin, super, audit; `OFFICE` academic, registrar, dregistrar, records; `SIGNERS` registrar, dregistrar, academic; `REVOKERS` registrar, vc; `CONFIG` registrar, dregistrar, academic, super; student under `/me/documents…`; the producer never releases (BR-006). |
| Navigation | Students → Documents Office `/credentials/documents` (academic, records, registrar, dregistrar) with sub-pages `/requests`, `/requests/{id}`, `/register`, `/settings`; Transcripts `/credentials/transcripts`; Certificates `/credentials/certificates` (academic, records, registrar); student Academic → My Documents `/student/documents`; `/student/transcript` redirects there; public `/verify/document`, `/documents/d/{token}`. |
| Dashboard | Twelve tiles (New requests, Payment pending, Held at clearance, Processing, Quality check, Awaiting release, Ready for delivery, Delivered, Breaching SLA, Certificates issued, Transcripts issued, Revoked · reissued · flagged); charts Requests by stage, Verification and downloads (30 days), Revenue by kind, Processing time; "Graduates awaiting a digital certificate"; "Documents flagged after the record changed". |
| Main features | Request wizard (kind, delivery Digital/Physical/Both, copies 1–10, urgent, international, recipient, purpose, fee review); PayByCard; Download PDF; Secure link (7 days); Timeline with Cancel; office Validate the record / Generate the document / Quality check / Authorise and release / Mark completed / Cancel; deliveries Update, Resend link; register Reissue / Revoke (reason + minute) / Clear the flag; policies and template versions; Issue / Issue N certificate(s); legacy queue Record payment / Produce & verify / Sign & release; printed certificate register with stationery batches, Collected / Hold / Reissue / Spoiled one. |
| Create | `POST /me/documents/requests`; `POST /documents/certificates[/bulk]`; `POST /documents/templates`; `POST /credentials/certificates`; `POST /me/documents/{id}/link`. |
| View | Requests (16 columns), issued documents (14 columns), verification log, versions, trail, downloads. |
| Edit | `PUT /documents/policies/{kind}`; delivery state, courier, tracking. |
| Delete / deactivate | Cancel a request (AWAITING_PAYMENT / READY / HELD_AT_CLEARANCE); Revoke (REVOKERS); Reissue supersedes (old REPLACED). |
| Search | Requests and register search (name, ID, request, document number or code). |
| Filters | Stage, Document, Payment, Delivery, Faculty, Department, Programme; register Kind, Status, Flagged. |
| Reports | Dashboard figures; revenue by month; verification log. |
| Export | Branded Excel/PDF (serial DOC, S/N first): Graduates Awaiting Certificate, Document Requests, Issued Documents, Document Verifications (PDF); generated document PDFs (certificate after the University's own layout; transcripts and statements with QR and code; REVOKED / REPLACED watermarks). |
| Notifications | Email + SMS to the student and email to the desk (§8: submitted, processing, generated, QC, released, delivery failed/done, cancelled, certificate issued, revoked, reissued, flagged, link resent). Identity cards, the printed register and the legacy queue send none. |
| Approval workflow | AWAITING_PAYMENT / HELD_AT_CLEARANCE / READY → PROCESSING → GENERATED → VERIFIED / CORRECTION / REJECTED → RELEASED → DELIVERED → COMPLETED; CANCELLED. Free self-service kinds (mini-transcript, statement) are generated and RELEASED at once. |
| Statuses | Document ACTIVE / REVOKED / REPLACED (+ flag); delivery NOT_SENT / READY / SENT / DELIVERED / FAILED / EXPIRED / RESENT and PROCESSING / DISPATCHED / IN_TRANSIT / DELIVERED / RETURNED; printed certificate PRINTED → COLLECTED / HELD / REISSUED (REVOKED never set). |
| Validation rules | A matriculation number ("Matriculation comes first."); graduates-only kinds; a sessional transcript names its session with a published result; recipient for a third party; address for physical; one identical request per day; validation ERRORs (no matric, programme not on the list, EXPELLED/RUSTICATED, no published result, certificate: not GRADUATED / no Senate-approved award / convocation clearance incomplete, transcript: TRANSCRIPT clearance incomplete); "request % is not paid; processing begins at payment"; "the officer who produced a transcript does not sign it"; "an active degree certificate already stands"; bulk issue rolls back on the first refusal; a reissue and a revoke carry a reason (revoke also the minute). |
| Security | Public verification throttled 40 lookups / 15 minutes per IP, every lookup logged, only the policy's public fields shown, results never; secure-link tokens 24 bytes with expiry and use limits, revoked with the document; the "signature" is a hash — no cryptographic signing (`credentials.signing_key` empty). |
| Audit trail | `credentials.issued`, `revocation`, `transcript_request`, policies, templates, `event` (write-once), `delivery`, `download_token`, `certificate`, `stationery_batch` attached; `download_log`, `verification`, `lookup_miss` exempt. |
| Related modules | Results (§3.30); Graduation (§3.29); Clearance (§3.28); Payments (§3.37 — "Transcript {ref}" references); PG coursework and research (§3.20–21); Public verification (§3.53). |
| Common errors | "a document is issued against a matriculation number"; "Payment pending"; "Held at clearance"; "Generate the document" disabled (ERROR findings); "Authorise and release" disabled (you produced it); "Too many verifications from this source". |
| Troubleshooting | Matriculate; pay the reference; clear the holding unit; another signer releases; resend an expired link. |

**Status:** IMPLEMENTED (end-to-end tests `DocumentsIT`, `CredentialsIT`) — policies, templates, wizard, pipeline, deliveries, certificates, revoke/reissue, flags, verification, register, PDFs; NOT IMPLEMENTED — cryptographic signing / offline verification; IMPLEMENTED (kept) — the legacy transcript queue (its "View verification" button does nothing; no screen raises a request on a student's behalf); printed certificate `/stationery/{id}/return` has no button.

### 3.52 Identity cards (student)

| Point | Content |
|---|---|
| Purpose | Issue a student identity card keyed on the matriculation number once the Bursary's position releases ID_CARD, record loss and replacement, and give the student a printable copy. |
| Users / roles | `READERS` library, security, registrar, dregistrar, academic, records, ict, super; `ISSUERS` library, security, super; student `/me/id-card`. |
| Navigation | Overview → Card Printing → `/credentials/idcards` (library, home); Services → Card Collection / Lost & Replacement → same page (security); student Services → Identity Card `/student/idcard`; PDF `/student/idcard/pdf`. |
| Dashboard | Tiles Waiting for a card / Live cards / Lost or replaced / Issued today. |
| Main features | "Waiting for a card" (matriculated ADMITTED/ACTIVE/PROBATION/DORMANT students without a live card) with Issue the card / Issue a replacement; "Cards issued" with Report lost; student card preview, "Open the printable copy", "Report it lost", "Request a replacement" (→ Help & Requests). |
| Create | `POST /credentials/identity-cards/students/{id}/issue`. |
| View | Card number `MOAUM/ID/YY/NNNNN`, issued, valid to (four years), state. |
| Edit | None. |
| Delete / deactivate | Report lost (`…/lost`; a new card marks the old REPLACED). |
| Search | Matric or surname. |
| Filters | None. |
| Reports | None. |
| Export | Student card PDF (front/back, Code-128 barcode of the matric number, QR text `MOAUM ID {serial}` — not a URL). |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | ISSUED → LOST / REPLACED (RETURNED never set); one live card per student. |
| Validation rules | "an identity card is keyed on the matriculation number, and % has none yet"; "the Bursary has not cleared this student for the identity card in {session}" (`finance.clears(…,'ID_CARD')`, released at the first instalment under the recommended scheme). |
| Security | No card verification exists (the CSO's "Verify a Card" is a label only); no collection record. |
| Audit trail | `credentials.identity_card` attached. |
| Related modules | Finance scheme (§3.36); Matriculation (§3.24); Staff cards (§3.46). |
| Common errors | 409 "No identity card issued" on the PDF; "waits on the Bursary's clearance". |
| Troubleshooting | Pay the first instalment; matriculate. |

**Status:** IMPLEMENTED — issue, report lost, replacement, PDF; PLACEHOLDER — "Verify a Card"; Blood group, Graduates and the kin phone print as "—"; NOT IMPLEMENTED — collection recording, card verification.

### 3.53 Public verification

| Point | Content |
|---|---|
| Purpose | Every printed or downloadable artefact carries a QR or a code that opens a public page reading the University's own record. |
| Users / roles | Public (`/api/v1/verify/**`, `/api/v1/helpdesk/track` permit-all). |
| Navigation | `/verify` (payment form + camera Scanner), `/verify/receipt/{reference}?c=`, `/verify/exam`, `/verify/registration`, `/verify/results`, `/verify/report/{code}`, `/verify/putme/{token}`, `/verify/hostel/{ref}`, `/verify/document[/{key}]`, `/documents/d/{token}`, `/track`; the Documents office links "Public verification page". |
| Dashboard | None. |
| Main features | Nine checks; a shared card layout with a green "Genuine …" or red "Not verified" note and the footer "This page reads the University's register directly…". |
| Create / Edit / Delete | None. |
| View | The record's public fields (photographs as data URIs where the endpoint returns them). |
| Search | The key or code typed on `/verify` and `/verify/document`. |
| Filters | None. |
| Reports | Verification log on the documents register. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Document VALID / REVOKED / REPLACED / NOT FOUND / INVALID; others genuine / not verified. |
| Validation rules | Receipt, exam, registration and results need a SHA-256 check token; report by its code; PUTME by an opaque token; document by a 128-bit code or number; secure link by a 192-bit token with expiry and use limit; hostel by reference alone. |
| Security | Document verification throttled 40 / 15 min per IP; ticket tracking 12 / 15 min per IP and email; V359: the token-gated endpoints throttled too (40 checks that do not match per connection in fifteen minutes) (the token stops enumeration) and **neither token nor throttle** on `/verify/hostel/{ref}`. |
| Audit trail | Document verifications and downloads logged (exempt tables); others unlogged. |
| Related modules | Receipts (§3.39), Results (§3.33), Registration (§3.13), Reports (§3.54), Admissions CBT (§3.17), Hostel (§3.47), Documents (§3.51), Help desk (§3.48). |
| Common errors | "Not verified" when the code or session does not match or nothing is published; "That QR is not a MOAUM verification code." |
| Troubleshooting | Type the reference and check code exactly as printed. |

**Status:** IMPLEMENTED (all nine routes); NOT IMPLEMENTED — identity-card verification, deferment-letter verification (`/verify/deferment` printed on the letter does not exist), PG offer-letter verification, rate limiting on the token-gated and hostel endpoints.

### 3.54 Reports and returns

| Point | Content |
|---|---|
| Purpose | The returns desk: twelve standard returns with a due register, each run as a branded printable document with an Excel download, a "Keep a copy" snapshot with a verification code, filing, and emailing with the PDF and workbook attached; the student and staff registers; trends. |
| Users / roles | `ENROLMENT_READERS` academic, registrar, dregistrar, records, dvc, vc, ict, admin, super, dean, facultyofficer, hod; `REVENUE_READERS` bursar, registrar, dregistrar, academic, audit, ict, admin, super, vc, dvc; `PG_READERS` + pgschool, pgsecretary; `STAFF_RATIO_READERS` + hrm; snapshots/due register `READERS` vc, dvc, registrar, dregistrar, academic, records, bursar, audit, deputyaudit, hrm, ict, admin, super, pgschool, pgsecretary (not dean, facultyofficer, hod); registers `READERS` + dean, facultyofficer, hod; returns cut to the Dean's faculty or the HOD's department. |
| Navigation | Reports → Reports & Returns `/reports`, Student Register `/reports/students`, Staff Register `/reports/staff` (seventeen offices); `/reports/{slug}/view`, `/reports/snapshots/{id}` from buttons. |
| Dashboard | Tiles Overdue / Due within 30 days / Kept copies / Filed; register tiles Matched / Active / Female–Male / Postgraduate (students) and Matched / Academic / Active / Female–Male (staff). |
| Main features | Due register (Return, Owner, Frequency, Last due, Next due, State, Run/Open); Registers; Kept copies; Standard reports; Trends; a return view with "Keep a copy", "Download Excel", "Print / Save as PDF"; kept copy with "Mark as filed" and "Email this return"; register filters, paging (100), "Download Excel (n rows)", "Print / Save as PDF" (5 000-row cap, PARTIAL beyond). |
| Create | `POST /reports/snapshots`; `…/{id}/file`; `…/{id}/email`. |
| View | Twelve returns: admissions, enrolment, registration, carryovers, staff-ratio, postgraduate, revenue, funding, expenditure, income-expenditure, students, staff. |
| Edit | None (filing once). |
| Delete / deactivate | None. |
| Search | Register search (students: name, matric, admission or JAMB number; staff: name, staff number or email). |
| Filters | Reporting session; register filters (Faculty, Department, Programme, Level, Sex, Status, Entry mode, Entry session / Faculty, Department, Rank, Category, Status, Office held). |
| Reports | This module. |
| Export | Crest-branded `.xlsx` per return (built in the browser); print-to-PDF; kept copies additionally a server-built PDF for email; `students-register-<date>.xlsx`, `staff-register-<date>.xlsx`. |
| Notifications | "<title> · <period> — Rev. Fr. Moses Orshio Adasu University" to each address typed (1–20), with attachments ≤ 15 MB. No due/overdue reminders. |
| Approval workflow | None. |
| Statuses | Due register ON_DEMAND / FILED / TAKEN / OVERDUE (14 days' grace) / DUE; snapshot filed or not. |
| Validation rules | Frequency MONTHLY (day 1–28) / PER_SEMESTER / PER_SESSION (1–3 dates) / ON_DEMAND; filing once (409 "This snapshot is already filed, or does not exist"); "Give at least one email address"; "At most twenty recipients at a time". |
| Security | Money figures stripped for non-money offices in statistics; scope cut by name matching. |
| Audit trail | `reports.snapshot` (write-once except filing), `reports.catalogue` attached. |
| Related modules | Statistics (§3.55); Public verification (§3.53 — `/verify/report/{code}`); every module the returns read. |
| Common errors | "Your office reads this return; the office that owns it keeps and files the copy."; an emailed return stays "queued" (no provider); PARTIAL on the printed register. |
| Troubleshooting | The owning office keeps the copy; configure the outbox; narrow filters or use Excel. |

**Status:** IMPLEMENTED; NOT IMPLEMENTED (by guard) — Keep a copy for dean/facultyofficer/hod; NOT IMPLEMENTED — due-return reminders; the client list of returns (`lib/report.ts`) must be kept in step with `reports.catalogue` by hand.

### 3.55 Student statistics

| Point | Content |
|---|---|
| Purpose | One engine (V257) every dashboard reads: students in study with their fee position and registration; drill-down to the rows behind any figure. |
| Users / roles | `READERS` registrar, dregistrar, bursar, academic, records, ict, admin, super, dvc, vc, pgschool, pgsecretary, provost, collegesecretary, financecontroller, dean, facultyofficer, hod, exams; amounts only for `MONEY` offices (bursar, financecontroller, registrar, dregistrar, super, admin, pgschool, pgsecretary, provost, collegesecretary, dvc, vc); PG offices see `is_pg`, CHS offices `is_chs`, faculty/department offices their unit. |
| Navigation | Overview → Student Statistics → `/stats` (fourteen offices); `/stats/students?which=` from any figure; the compact StatsPanel on dashboards. |
| Dashboard | Tiles All students / School fees paid / Course registered / Paid but not registered / Not paid / No charge stated / Not registered; donuts Payment status, Registration status; bars by faculty, department, programme, degree type. |
| Main features | Scope filter bar; actions Paid Not Registered / Not Paid / All Students; tables By faculty / department / programme / degree type with every cell a link; Quick actions; detail with server-side search and Figure select, 50 per page. |
| Create / Edit / Delete | None. |
| View | Detail row: S/N, Student + number + degree, Programme + dept + faculty, Level, Fees pill (Paid / Part payment / Not paid / No charge), [Payable, Paid, Outstanding], Last payment + reference, Registration pill, Registered date, Open → `/students/{id}`. |
| Search | Student ID, name, programme, department, faculty or payment reference. |
| Filters | session, semester, fac, dept, prog, level, status, degree. |
| Reports | The figures. |
| Export | Export Excel / Export PDF (branded, serial `MOAUM/STAT/…`, S/N first, names A–Z; every row fetched 500 at a time). |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | `pay_status` NO_CHARGE / FULLY_PAID / PART_PAYMENT / NOT_PAID; registered = SUBMITTED/APPROVED/LOCKED (UG), SUBMITTED/ENDORSED (PG) or College enrolment registered. |
| Validation rules | Population = ACTIVE, PROBATION, ADMITTED; summary cached 60 s per bound and filters. |
| Security | Amounts stripped server-side for non-money offices. |
| Audit trail | Read model (`reporting` schema, exempt). |
| Related modules | Finance (§3.36–37); Registration (§3.13); College (§3.35); Dashboards (§3.1). |
| Common errors | "No students found"; a figure stale by up to a minute. |
| Troubleshooting | Wait for the cache; check the scope bar. |

**Status:** IMPLEMENTED.

### 3.56 Platform status, readiness, migrations, release and data reset

| Point | Content |
|---|---|
| Purpose | What is actually true about the service (status, database, migration ledger), go-live gates, mail and SMS credentials (§3.3), the notice outbox (§3.3), the guarded data-reset actions, and the static framework pages. |
| Users / roles | `/platform/status` public; `/platform/migrations` ict, admin, super; `/platform/readiness` super, ict, admin, registrar, dregistrar, academic, bursar; reset/remove-demo super, ict. |
| Navigation | ict/super home → `/` (Platform dashboard); Administration → Data Migration `/migrations` (super), Release Pipeline `/release`, Cloud Readiness `/cloud`, Disaster Recovery `/disaster-recovery` (ict/super; §3.8); admin Overview → Go-Live Readiness `/readiness`; `/healthz`. |
| Dashboard | Tiles The service / The database / "2025/2026 admission settings" (hard-coded label) / Acting as; "What is actually true"; "The outbox"; course-structure coverage; "People and access"; Readiness tiles Ready / Blocking / To review / Total checks. |
| Main features | Migration ledger (Migration, Applied, By, Checksum); readiness gates (Applicant fee set, Admission policy in force, Session on the calendar, A semester is open, School-fee schedule set, Clearance scheme in force, Demo data removed, Exam-screened programmes set, Payment gateway configured, Email (SMTP) configured, SMS configured) with "Fix" links; Danger zone "Remove demo courses only…", "Remove demo data only…" (type `REMOVE DEMO`), "Reset ALL uploaded data…" (type `RESET` + reason). |
| Create / Edit | None beyond §3.3 settings. |
| Delete / deactivate | The three reset actions (recorded on the spine; no second approver). |
| View | Ledger; gates. |
| Search / Filters | Readiness `?session=` (`dddd/dddd`, defaults to 2026/2027). |
| Reports | None. |
| Export | None. |
| Notifications | None. |
| Approval workflow | None. |
| Statuses | Gate Ready / Check / Blocking. |
| Validation rules | Reset words; a reason for a full reset; "a data reset is made by a person". |
| Security | `/platform/status` discloses commit, start time, migration count and latest filename; a typed word is the only guard on the resets. |
| Audit trail | Deletions attributed to the actor by the functions. |
| Related modules | Notices (§3.3); Governance/DR (§3.8); Calendar (§3.9); Fees (§3.36); Gateways (§3.38); Admissions (§3.17). |
| Common errors | Readiness "Blocking" rows; "type RESET to confirm clearing all uploaded data". |
| Troubleshooting | Follow each "Fix" link; "Session on the calendar" needs a CURRENT session under a minute. |

**Status:** IMPLEMENTED — status, ledger, readiness, resets; PLACEHOLDER — the legacy-migration text on `/migrations`, `/cloud`, `/release`, `/ethics`; hard-coded default session and admission-settings label.

### 3.57 Legacy data migration (records)

| Point | Content |
|---|---|
| Purpose | Bring the old portal's record over: student biography or core students, postgraduate students, course registration, past results (final under a legacy minute), PG registration/results/research, JAMB numbers, passport photos, and the migrated students' clearance. Since V771 (15 November 2026) the undergraduate registration and results record each course as the student took it — the file's code, Course Title, Credit Units and Category — under a confirmed upload with its own record, ledger and report. |
| Users / roles | The results controller's `MIGRATE` guard (with a Database Operator granted over the University); past results `PAST_RESULTS` (ict, dbops, super); the screen names "the ICT Directorate, the Examinations Officer, HODs and Records". Only the Directorate of ICT's offices (ict, super, dbops over the University) correct a course already on record; the others add what is missing. The uploads' reports: ict, dbops, super, records, academic, registrar, dregistrar. |
| Navigation | Academic → Migrate from Old Portal → `/records/migration` (ict, records, dbops); Old Portal Uploads → `/records/migration/uploads` (ict, dbops, records, academic, registrar, dregistrar). |
| Dashboard | Result tiles per upload kind (created, updated, no student, skipped…); for registration and results also units, codes or titles and categories corrected, courses as taken recorded, and what was left as on record. |
| Main features | Eleven segmented tabs (1 · Student biography (full), 1 · Students (core only), 1 · Postgraduate students, 2 · Course registration, 3 · Past results, PG · registration, PG · results, PG · research, 4 · JAMB numbers, 5 · Passport photos, 6 · Clearance); Download template; Session (fallback) and Semester (fallback); batch upload with progress; skipped rows download; passport upload matched by JAMB number in the filename; the migrated-clearance panel. The Student biography and Students tabs both file a student of the Centre for Continuing Education (Entry Mode CCE; on the biography tab also a Route naming CCE or a Study Mode of part-time where the Entry Mode is silent or UTME) as CCE and part-time (V790); a student already on the portal as UTME is re-filed by the Academic Office's or the Registry's upload only, the preview listing each it will not re-file with the reason. Registration and results: the header read first (a bare Units column, the old portal's status code, stops the file; Course Code, Course Title, Credit Units and Category required); the check against the record before anything goes up; the confirmation with a reason; one upload `PRU-YYYY-NNNNN` closed complete or incomplete; Resume or Stop after a failed batch. |
| Create | `POST /api/v1/results/legacy/*`, `/student/students/migrated/clear`; `POST /legacy/uploads` (open) and `/legacy/uploads/{id}/finish` (close). |
| View | Counters and notes; Old Portal Uploads: every confirmed upload and one upload's report. |
| Edit / Delete | None; re-uploading updates rather than duplicates. A registration or results file corrects a course already on record (units, code or title, category) when the Directorate of ICT uploads it — never over a result entered on the portal, a Senate units amendment or a course taken off the registration. |
| Search | Old Portal Uploads: the tables' own search. |
| Filters | None. |
| Reports | The upload's report: changes by kind and in order with what was there before, each student's CGPA and units counted before and after, the Senate-approved graduates for the Registry. |
| Export | Templates; "Download the skipped rows" / "Download the skipped numbers"; "Download every row's status" (the check) and "Download these rows" (after the upload); the upload's changes to branded Excel (serial PRU). |
| Notifications | None. |
| Approval workflow | None; a registration or results file goes up only after its check and a confirmation with a reason (ten characters or more) and, where a code's title is new to its course, those titles ticked. |
| Statuses | Upload: RUNNING · COMPLETE · INCOMPLETE. Each row: ADDED, ALREADY_ON_RECORD, UNITS_CORRECTED, AS_TAKEN_CORRECTED, CATEGORY_CORRECTED, AS_TAKEN_LINKED, UNITS_ON_PORTAL, UNITS_BY_AMENDMENT, AS_TAKEN_DIFFERS, REMOVED_ON_RECORD, REMOVAL_PENDING, COURSE_ON_RECORD_ELSEWHERE, AS_TAKEN_MISSING, AS_TAKEN_INVALID, COURSE_AMBIGUOUS, DUPLICATE_CONFLICT and the earlier ones (see `docs/past-results-upload.md`). |
| Validation rules | A matriculation number must be the University's own or a legacy old-portal number; order Students → Registration → Results; a result import creates the missing registration entry. Credit units 0–12 from a Credit Units (or CU) column only; Category Core, Elective, GST or Carry-over (2, 3, 1, 0); a course identified by its code and title, never the code alone (`COURSE_AMBIGUOUS`). |
| Security | Migrated students sign in with their number as both username and password and must choose a real one at first sign-in. An upload is loaded and closed only by the officer who opened it (`LEGACY_UPLOAD_OWN`). |
| Audit trail | Every import is the officer's act; bulk clearance inserts run with the audit trigger disabled. Each confirmed upload is audited (`assessment.past_upload`) with its ledger of every change and what was there before (`past_upload_change`) and each student's CGPA before and after (`past_upload_student`). |
| Related modules | Student records (§3.23); Results (§3.30); PG coursework/research (§3.20–21); Legacy fees (§3.40); Course Registration Correction (§4.6.5). |
| Common errors | "N rows had no valid matriculation number and were not uploaded"; "Your office may not migrate records."; "The file's Units column is not credit units."; "The file has no Course Title column."; `LEGACY_UPLOAD_REQUIRED`, `LEGACY_UPLOAD_STATE`, `LEGACY_UPLOAD_REASON`. |
| Troubleshooting | Fix the numbers at source and re-upload (idempotent). A row left as on record says what to do; a course held by more than one course is written under its own code. |

**Status:** IMPLEMENTED (Migrations screen note about a legacy migration console remains a placeholder); the course as taken, the confirmed uploads and their reports (V771) IMPLEMENTED.

---

### 3.58 Summer Semester (V735, V779)

| Point | Content |
|---|---|
| Purpose | A third academic period of a session for final-year and spillover students. They select the courses they believe they still owe, from both semesters, pay the Summer fees and are registered; the Academic Office verifies each selection against the record in one of four states; a paid course found not outstanding or rejected becomes a Summer credit, which pays another course of the same Summer by itself where it can (V796), or the same course again when the student chooses it again (V807), and the Bursar settles where it did not. |
| Users / roles | Student (own). Setters (`SETTERS`): academic, registrar, dregistrar, super. Readers (`READERS`): those and hod, dean, bursar, studentaccounts, ict, vc, dvc, held to their scope. Fees: `FEE_SETTERS` bursar, studentaccounts, super; `FEE_APPROVERS` bursar, super. |
| Navigation | Student: Academic → Summer Semester → `/student/summer`. Offices: Academic → Summer Semester → `/summer` (the Bursar: Students → Summer Semester; the Students Account Officer from V779); Summer Semester Fees → `/finance/summer-fees` (bursar: Finance; studentaccounts: School Fees; super: Academic). |
| Dashboard | The student's Summer card (`/me/summer/card`); the desk's strip of figures on Students. |
| Main features | Eligibility from academic status (set-based); the pool (structure, detected, authorised); itemised fees; register and pay before verification; four verification states; the verification queue with bulk decisions; Summer credits; reconcile with results; examination gate with an override; roster, report and CSV; printed confirmation. |
| Create | `POST /me/summer/select`; `PUT /summer/{s}/{y}`; `PUT …/ceiling`; `POST …/identify`; `POST …/authorise`; `POST …/selections/decide`; `POST …/selections/{id}/clarify`; `POST …/exams/{act}/override`; `POST /finance/summer-fees`. |
| View | `GET /me/summer`, `/me/summer/card`, `/me/summer/confirmation`; `GET /summer/periods`, `…/period` (one Summer with the live unverified count and the overrides, for Period and acts), `…/students`, `…/selections`, `…/selections/{id}`, `…/report`, `…/courses`. |
| Edit | A period; the ceiling; a student's note; a decision on an unpaid selection (Reopen). The Office cannot reopen a decision on a paid course the Summer decision itself took off (`SUMMER_DECIDED_PAID`), nor, in a later cycle, one on a course once paid and taken off, even while it is unpaid again; the student may choose the course again (V807), and the selection goes back to Pending. It reopens one whose entry the Director of ICT's removal took off (V808) while the student's pool still holds the course (`SUMMER_NOT_IN_POOL`: authorise it first): the selection goes back to Pending, the fee stays a Summer credit and the student chooses the course again, when the registration is open (the notice says so when it is closed). |
| Delete / deactivate | A student takes back an unpaid course (`unselect`; the row stays, a pass published afterwards changes nothing for it and the course may be chosen again, V799); a draft fee is deleted. Selections and history are never deleted. |
| Search | Roster: matriculation number, name, programme. Queue: the same. Picker: code, title, the course as taken. |
| Filters | Faculty, department, programme, level (the Summer level), category, status, evidence, flag, basis, payment, registration, scope (Selected, Eligible, Everyone). |
| Reports | `summer_report` by faculty, department, programme, level, category or overall. |
| Export | CSV from the server for the queue, the roster and the report; each recorded on the export log. |
| Notifications | SUMMER_OPEN, SUMMER_CLOSING (low priority), SUMMER_REGISTERED, SUMMER_TIMETABLE, SUMMER_COURSE_REVIEWED (§8). |
| Approval workflow | Verification (§Statuses). Not a maker–checker: one officer decides, and the decision is on the history. |
| Statuses | Selection: PENDING_VERIFICATION, CONFIRMED_OUTSTANDING, NOT_OUTSTANDING, REJECTED (`verified_via` RESULTS, AUTHORISATION, OFFICER); a selection made while a pass is on record carries `selected_over_pass` (V799) and is Pending until the Office decides it. Charge: DUE, PAID, CANCELLED. Credit: OPEN, APPLIED, REFUNDED (source PAYMENT, DECISION). Period: PLANNED, OPEN, CLOSED. |
| Validation rules | At most 30 different courses a call; a ceiling of 1 to 60; a reason of ten characters or more for Not outstanding, Reject, an override and a ceiling; a clarification of 10 to 500 characters; a student's note of at most 500. |
| Security | The database checks the acting office again on every act of the setters: `SUMMER_OFFICE` is 403 from a decision, a clarification, the reconcile, the ceiling, an override, identify and tell, and 422 from setting the period, authorising and retrying (as before V779); readers are held to the active office's unit; a read-write call in ICT Support's view is refused (`SUPPORT_VIEW_READ_ONLY`). |
| Audit trail | Every Summer table is attached to the spine except `summer_selection_evidence` (a cache); `summer_selection_review` is write-once history. |
| Related modules | Registration (§3.13), SIWES (§3.16), Results (§3.30), Examination sessions (§3.33), Finance (§3.36 to §3.37), Notices (§3.3). |
| Common errors | `SUMMER_VERIFICATION_PENDING`, `SUMMER_REGISTRATION_OPEN`, `SUMMER_COURSE_NOT_AVAILABLE`, `SUMMER_COURSE_REFUSED`, `SUMMER_DECIDED_PAID`, `SUMMER_HAS_RESULT`. |
| Troubleshooting | *02* §8 (the gate, a refused decision, a paid course not registered). |

**Status:** IMPLEMENTED — selecting, paying, verification, the credits, the gate, the reports and the confirmation (V779). A decision's credit pays the same Summer's next course by itself (V796); a student may choose a course the Office decided against again, and its selection goes back to Pending (V807); the Office reopens a course the Director of ICT took off, and the student chooses it again (V808). NOT IMPLEMENTED — a reversal of a decision on a paid course by the Office, a course the Director of ICT took off excepted (the student's own choice is the way back); a credit applied automatically to the NEXT Summer's fee; a hold on a payment that has only an open decision credit.

### 3.59 Transfer carry-over clearance (V789)

| Point | Content |
|---|---|
| Purpose | A student who moves to another department or programme for academic underperformance, with the level stepped down, no longer registers the former department's carry-overs once an officer has recorded the ground (with the Senate or committee reference) and the step-down is on record. The carry-overs the new programme requires stay owed. Results, grades, GPA, CGPA, registrations (other than a draft's carry-over entries), transfers and level decisions are never changed. `docs/transfer-carry-over-clearance.md`. |
| Users / roles | Deciders (`DECIDERS`): academic, registrar, dregistrar, super. Readers (`READERS`): those and ict, hod, dean (HOD and Dean held to the department or faculty, either side of the transfer). Requesters (`REQUESTERS`): ict, super. Re-checkers (`RECHECKERS`): the deciders and ict. The student reads their own. |
| Navigation | Students → Transfer carry-over clearance → `/transfer-clearance` (academic, registrar, dregistrar, ict, hod, dean); Administration → Transfer carry-over clearance (super); a row → `/transfer-clearance/{id}`. The ground on the forms: `/programme-swap/{id}` (swap and restore), the bulk swap, `/transfers/{id}` (the IDT final approval), `/transfers/bulk`. The student: Carryover `/student/carryover`, Course Registration `/student/register`. |
| Dashboard | None of its own; the tab counts on the desk. |
| Main features | Every completed transfer listed (an effected application, a completed academic-transfer swap, a restored transfer); the ground recorded on the transfer form or on the desk (one at a time after a preview, or the ticked rows of a page at once); the step-down from the transfer record, a linked level decision, or the approval's levels for a restored or late transfer; course-by-course verdicts; corrections, revocation, carry forward; the Director of ICT's requests; the re-check (on the desk and hourly); CSV. |
| Create | `POST /transfer-clearances/{id}/classify`; `POST /transfer-clearances/classify` (many); `POST …/{id}/requests`; the transfer doors' optional `ground`. A clearance itself is made by the transfer (a trigger on each source) or by the re-check. |
| View | `GET /transfer-clearances?tab=…`, `GET …/{id}`, `GET …/requests`, `POST …/{id}/preview` (writes nothing); `GET /me/transfer-clearance`. |
| Edit | Record the ground again (with `expectedState`); `…/courses/{code}/clear` and `…/restore`; `…/revoke`; `…/carry-forward`; `…/requests/{id}/decide` and `…/withdraw`. |
| Delete / deactivate | None. **Revoke** makes a clearance inert (the courses owed again); lines and history are never deleted (`TCL_LINE_KEPT`, `TCL_EVENT_KEPT`). |
| Search | Name, matriculation or admission number, the `TCL/…` reference, the transfer's reference. |
| Filters | Tab (Needs review, Cleared, Not cleared by this rule, Revoked, All), effective session, faculty, department, programme (either side of the transfer). |
| Reports | The desk's list and counts. |
| Export | CSV from the server (`GET /transfer-clearances/export`), 27 columns, at most 5,000 rows, UTF-8 with a byte-order mark, on the export log. |
| Notifications | `TRANSFER_CARRYOVERS_CLEARED`, once a clearance, the first time it clears a course (§8). |
| Approval workflow | One deciding officer records the ground; the Director of ICT's requests are decided by a deciding officer other than the one who asked. |
| Statuses | Clearance: UNCLASSIFIED, NOT_ELIGIBLE, NO_STEP_DOWN, REVIEW (MOVED_SINCE, LEVEL_RESTORED), CLEARED, REVOKED. Course: CLEARED, KEPT_NEW_PROGRAMME, KEPT_GENERAL, REVIEW (OPTIONAL_IN_NEW_PROGRAMME, EQUIVALENT_IN_NEW_PROGRAMME, NEW_DEPARTMENT_COURSE, NEITHER_PROGRAMME). Request: PENDING, APPLIED, DECLINED, WITHDRAWN. |
| Validation rules | A note or reason of ten characters or more; a Senate or committee reference of 3 to 120 characters for *For academic underperformance*; a step-down below the previous level and equal to the level the transfer placed the student at; the ticked rows of one page at once (50; the API takes 200 a call); the effective session written `YYYY/YYYY`, the semester 1 or 2. |
| Security | The database checks the acting office again on every act (403 `TCL_OFFICE`, `TCL_REQUEST_OFFICE`, `TCL_RECHECK_OFFICE`); a HOD's or Dean's id outside the unit is refused `TCL_SCOPE`; a request is never decided by the officer who asked (`TCL_REQUEST_OWN`). |
| Audit trail | The four tables are attached to the spine; `transfer_clearance_event` is the write-once history (the owner's record of each clearance). |
| Related modules | Inter-departmental transfers (§3.26), Programme swap and the bulk transfer, Course registration (§3.13), Results (§3.30), Graduation, the Summer Semester (§3.58: the evidence word `CLEARED_BY_TRANSFER`). |
| Common errors | `TCL_REFERENCE`, `TCL_REASON`, `TCL_LEVEL_BASIS`, `TCL_LEVEL_DECISION`, `TCL_STATE_MOVED`, `TCL_GRADUATED`, `TCL_GENERAL`, `TCL_REQUEST_OWN`, `TCL_OFFICE`. |
| Troubleshooting | A former-department carry-over still placed: the ground or the step-down is not recorded, or the course is one the new programme requires or a GST/EPS course (*01* §3.14). A late result: **Re-check now** or wait for the hourly re-check. |

**Status:** IMPLEMENTED (V789). Left to the owner (defaults stand): Q1 the levels from the approval document for restored and late transfers (yes), Q2 the old portal's transfer list (not supplied: its movers are restored first), Q3 a former programme's deferred courses (left as they are).

### 3.60 Carry-over reconciliation (V791)

| Point | Content |
|---|---|
| Purpose | A course the student has passed is never an outstanding carry-over (V791, `docs/passed-carry-over.md`). The rule and every label are read live, so a carry-over the registration menu placed on a registration whose pass, sat before it, was published later reads *Not required — passed …* at once; this desk takes such an entry off a registration past its draft (a draft's comes off by itself) in a semester not closed, keeps as history one owed when it was registered and passed later, and lists the owed courses whose evidence a person must look at. Nothing is deleted. |
| Users / roles | Deciders (`DECIDERS`): academic, registrar, dregistrar, super. Readers (`READERS`): those and ict. No office scope: every student of the session. |
| Navigation | Students → Carry-over reconciliation → `/carry-over-reconciliation` (academic, registrar, dregistrar, ict); Administration → Carry-over reconciliation (super); a batch → `/carry-over-reconciliation/{batchId}`. |
| Dashboard | None of its own; the preview's counts by action and by review kind. |
| Main features | The preview in two modes (*Carry-overs on registrations*, the default; *Owed courses to review*, for a programme, a department or a student) with the owner's columns and the action proposed for each row; a batch prepared from the first mode by one officer and applied by another, each row re-checked; cancel with a reason; the CSV. |
| Create | `POST /carry-over-reconciliation/prepare` (a batch `CRC/YYYY/NNNNNN`). |
| View | `GET /carry-over-reconciliation/preview?mode=…`, `GET …/batches`, `GET …/batches/{id}`. |
| Edit | `POST …/batches/{id}/apply`; `POST …/batches/{id}/cancel`. A row is decided once; a batch is never edited. |
| Delete / deactivate | None. A batch is cancelled, never deleted (`CRC_KEPT`); an applied entry is set DROPPED, never deleted. |
| Search | The student by matriculation number or name (picked from the matches). |
| Filters | Session (the current one by default), department, programme, student; the mode. A department, a programme or a student is picked before anything is read; the whole session is read only on **Read the whole session** (*Carry-overs on registrations* only). |
| Reports | The preview and the batches. |
| Export | CSV from the server (`GET …/preview?…&format=csv`), the preview's columns headed in words ("Last failed in", "Originally failed in" among them), UTF-8 with a byte-order mark, read under the portal's read limit and recorded on the export log. |
| Notifications | None. |
| Approval workflow | Two officers, by person: the preparer never applies (`CRC_SAME_OFFICER`). |
| Statuses | Batch: PREPARED, APPLIED, CANCELLED. Row action: DROP_NOT_OWED, KEEP_CLEARED, REVIEW. Row outcome: APPLIED, SKIPPED_CHANGED. Review kind: NOT_OWED_NO_PASS, SUMMER_DECISION, IDENTITY_UNCERTAIN, PLACEHOLDER_MARK, OVERWRITTEN_PASS, IMPORTED_39, RETAKE_NO_RESULT, LATER_FAIL_AFTER_PASS. Entry state: OWED, PASSED_HERE, PASSED_LATER, CLEARED_LATER_BY_TRANSFER, CLEARED_BY_PASS, CLEARED_BY_TRANSFER, SPILLOVER, DECLARED, SUMMER, NOT_OWED. |
| Validation rules | A session written `YYYY/YYYY` (`CRC_SESSION`); the mode ENTRIES or REVIEW (`CRC_MODE`); the format JSON or CSV (`CRC_FORMAT`); REVIEW needs a programme, a department or a student (`CRC_SCOPE`); a batch has something to drop (`CRC_NOTHING`) and no entry another prepared batch holds (`CRC_PENDING`; prepares of one session run one at a time); a cancel reason of ten characters or more (`CRC_REASON`). Only a carry-over cleared before its registration, in a semester not closed, on a registration not locked, with no mark and not a Summer course, is proposed for dropping, and the apply checks it all again. |
| Security | The database checks the acting office again on every act (403 `CRC_OFFICE`, `CRC_READ_OFFICE`); a named officer only (`CRC_ACTOR`). |
| Audit trail | The batch, its rows and `registration.carryover_event` (write-once) are attached to the spine; the entry's DROPPED is audited on `registration.entry`. |
| Related modules | Course registration (§3.13), Results (§3.30), Transfer carry-over clearance (§3.59), the Summer Semester (§3.58: a paid Summer course found passed is decided there, `SUMMER_DECISION`), Course Registration Correction (a carry-over not owed with no pass on record), Duplicate Results, All Courses and the department's course page (*Duplicate courses*) (the identity remedies), GST/EPS and SIWES fees (the fee notes). |
| Common errors | `CRC_SAME_OFFICER`, `CRC_NOTHING`, `CRC_PENDING`, `CRC_SCOPE`, `CRC_OFFICE`; 503 `QUERY_TOO_LONG` for a preview too wide for the read limit ("Narrow the preview to a programme, a department or one student …"). |
| Troubleshooting | A passed course still on a submitted registration as a carry-over: passed before the registration, it reads *Not required*; the student drops it while add and drop is open, or this desk drops it while the semester is open. Passed after the registration's sitting (a locked registration, or an approved one whose add and drop has closed), it reads *Carry-over*, "Passed later — …": history, which this desk never drops, no screen offers to drop and the office's drop refuses, override or not; on an approved registration whose add and drop is still open it reads *Not required* and the student drops it. A Summer course: the Summer Semester desk, never a drop. *Not owed now*: the drops refuse it; the Director of ICT takes it off on Course Registration Correction if it should not be there. A course the student says they passed still owed: open *Owed courses to review* for the student; the review kind names the evidence missing (*01* §9.2). A preview that stops: narrow it. |

**Status:** IMPLEMENTED (V791). Left to the University (defaults stand): Q1 only PUBLISHED clears, Q2 a later F on a passed course is cleared and listed for review, Q3 a pending retake is still placed, Q4 the old portal's 5 + 5, 0 + 0 and imported 39s read as marks and listed for review, Q5 these offices prepare and a second officer applies. Decided by the University on 29 November 2026: the office's drop refuses every course of a Summer registration; the course form and its public check may say whether a carry-over was passed. Open: a course failed under both codes of a linked twin pair (no screen links one, `POST /api/v1/catalogue/twins` and `/twins/link-all` still can), and whether the student may drop a course of another type on a Summer registration.

## 4 Screen-by-screen documentation

Every page in `frontend/src/app` is documented below, grouped by module. Each entry gives the page name (menu label or page title), the navigation path, the URL, the purpose, who can access it (the offices whose menus list it, and the API guard that actually decides), the layout, the fields where the page has a form, the actions with the endpoint each calls, what happens after each action, the messages the page shows, a security note and the screenshot that a later edition should carry. Conventions that apply to every page and are not repeated: every table is a `DTable` (client-side search above 8 rows, paging 10/25/50/100/All, a footer "Print" that prints the table with the University's name and the date); every write carries an `X-Reason` header whose text is also the success toast; an API refusal renders a `ProblemNotice` (title, detail, "What to do: remedy — office") and a red toast; no `page.tsx` redirects by office — rights are hidden client-side by the acting office and enforced by the API.

Route ids that are pure aliases are noted once and not repeated: `s/pay` and `s/receipt` resolve to `/student/fees`; `s/slip` resolves to `/student/results`; `t/sheet`, `t/bulk`, `t/scores` resolve to `/results/sheets`; `t/exams`/`t/examsession` to `/examinations/sessions`; `t/exception`/`t/cashdesk` to `/finance/exceptions`; `t/feesched`/`t/feesetup` to `/finance/fees`; `t/idcards`/`t/idlost` to `/credentials/idcards`; `t/pv`/`t/prepayment` to `/vouchers`; `t/matlist`/`t/matriculation` to `/matriculation`; `t/channels`/`t/notify` to `/notices`; `t/student`/`t/students` to `/students`; `t/review`/`t/chain` to `/results/chain`; `t/nelfund`/`t/nelstatus`/`t/nelmatch` to `/finance/nelfund`; `t/pgpanels`, `t/pgseminars`, `t/pgproposals`, `t/pgsupervision`, `t/pgtheses`, `t/pgresearch` to `/admissions/postgraduate/research`; `x/pending`/`x/submitted`/`x/projects` to `/examiner/projects`; `r/upload`/`t/lms` to `/lms`. `/student/transcript` is a redirect to `/student/documents?new=TRANSCRIPT`; `pg/summary` is a PDF route with no page.

### 4.1 Sign-in and account

#### 4.1.1 Sign in

```text
(public) → /login
```
**URL** `/login` · **Purpose** One door for staff, students, applicants and postgraduate applicants. · **Who** Public. · **Layout** Two columns: brand panel (crest, University name, static "12 faculties · 1 college · 1992 established") and the sign-in card.

| Field | Description | Required | Validation |
|---|---|---|---|
| Your number or email address | Staff number, matriculation/admission number, JAMB number, application number or email; a live hint names who it looks like | Yes | Shape decides the door (`api/auth/sign-in/route.ts`) |
| Password | Show/hide eye | Yes | — |

| Action | What it does | Endpoint |
|---|---|---|
| Sign in | Routes to the right door, sets `moaum_session` and `moaum_office`, goes home or to `/account/password` (`mustChange`) / `/student/profile?change=1` | `POST /api/auth/sign-in` → `/api/v1/auth/sign-in`, `/student-auth/sign-in`, `/applicant/sign-in` or `/pg/sign-in` |
| Sign in with the University's single sign-on | Only when SSO is configured | `/api/auth/sso/start` |
| Forgot your password? / First account / Post UTME Registration / Postgraduate application / Verify a payment or receipt | Links | `/login/forgot`, `/login/first`, `/apply`, `/pg/apply`, `/verify` |

**Messages** "Five failed attempts lock an account for fifteen minutes…" (footer); "That username and password do not match an account."; "This account is locked after repeated failures; try again after HH:MM."; "Single sign-on did not complete" (`?sso=`). · **Security** httpOnly session cookie; lockout 5/15 min; no rate limit; the matric-number hint regex predates V263 (a new-format number is labelled as a staff number but still routed correctly).

> **Screenshot Required:** Sign in — `/login` — the card with the identifier hint visible.

#### 4.1.2 Create the first account

```text
/login → First account → /login/first
```
**URL** `/login/first` · **Purpose** Bootstrap the first person once. · **Who** Public, guarded by the bootstrap secret. · **Layout** One form card.

| Field | Description | Required | Validation |
|---|---|---|---|
| Bootstrap secret | "The value of MOAUM_AUTH_HMAC_SECRET on the API service. It is checked, never stored here." | Yes | Must equal the secret; refused once accounts exist |
| Surname, Given names | — | Yes | — |
| Staff number | Optional | No | — |
| Username | "The staff number or an email address…" | Yes | ≥ 3 |
| Password | "At least ten characters" | Yes | ≥ 10, not the username |

| Action | What it does | Endpoint |
|---|---|---|
| Create and sign in | Creates the person with registrar, academic, ict and super; signs in as registrar; goes to `/people` | `POST /api/auth/bootstrap` (secret in `X-Bootstrap-Secret`) |

**Messages** "The bootstrap secret is not right."; "The portal already has accounts; the first one is made once." · **Security** One-time; afterwards grant offices from `/people`.

> **Screenshot Required:** Create the first account — `/login/first` — the empty form.

#### 4.1.3 Forgot password / Choose a new password

```text
/login → Forgot your password? → /login/forgot → (emailed link) → /login/reset?token=…
```
**URLs** `/login/forgot`, `/login/reset` · **Purpose** Self-service reset for staff, students, applicants and PG applicants. · **Who** Public. · **Layout** One field, one button; the reset page has two password fields.

| Field | Description | Required | Validation |
|---|---|---|---|
| Staff number, matriculation number, application number, email or JAMB number | The identifier | Yes | Resolved STAFF → STUDENT → APPLICANT → PGAPPLICANT |
| New password / Type it again | On `/login/reset` | Yes | ≥ 8; must match ("The two do not match.") |

| Action | What it does | Endpoint |
|---|---|---|
| Send the reset link | Always answers 202; queues email and SMS when an account matched | `POST /api/auth/forgot` |
| Save the new password | Consumes the token once, clears the lockout and `must_change` | `POST /api/auth/reset` |

**Messages** "If that names an account, a reset link is on its way"; "Your password has been changed"; "This link is incomplete"; "This reset link has expired or was already used." · **Security** Token hashed (SHA-256), one hour, single use; no rate limit; the reset minimum (8) is shorter than the staff policy (10).

> **Screenshot Required:** Forgot password — `/login/forgot` — the field and the green note after submission.

#### 4.1.4 Activate an examiner account

```text
(emailed invitation) → /login/activate?token=…
```
**URL** `/login/activate` · **Purpose** An invited external examiner chooses a password. · **Who** Public with a valid token. · **Layout** Invitation text ("Dear {name} ({institution}), the University invites you to serve as an External Examiner for {appointment}… Your username will be {email}.") and two password fields (≥ 10, not containing the email). · **Actions** Activate → `POST /api/v1/examiners/activate` (writes the credential, grants `extexaminer`, sets ACTIVE, emails the desk) → "Your examiner account is active" → Sign In. · **Messages** "This invitation link has expired or was already used." · **Security** 14-day, single-use token hash.

> **Screenshot Required:** Activate an examiner account — `/login/activate` — the invitation text and password fields.

#### 4.1.5 Your password

```text
(after a first sign-in with a Registry-set password) → /account/password
```
**URL** `/account/password` · **Purpose** Forced change of a first password. · **Who** Any signed-in staff person. · **Layout** Inside the Shell; a note "Choose a password of your own — The Registry set the one you signed in with, so it changes now…". · **Fields** Current password (required), New password (≥ 10, not the username), New password, again (must match). · **Actions** Change the password → `POST /api/auth/change-password` (`X-Reason: password changed by the person`) → continues to the page originally requested. · **Messages** `AUTH_PASSWORD_SHORT`, `AUTH_PASSWORD_IS_USERNAME`; current password mismatch. · **Security** Rewrites the credential with `must_change=false`.

> **Screenshot Required:** Your password — `/account/password` — the note and the three fields.

### 4.2 Home, dashboards and search

#### 4.2.1 Home (`/`)

```text
Overview → Dashboard (label varies by office) → /
```
**URL** `/` · **Purpose** Route to the office's home and render its dashboard (§1.3, §5). · **Who** Every signed-in person; each dashboard reads its own module's endpoints. · **Layout** A leading `Note` stating the one thing waiting, `Tiles`, panels with tables, a "desks" panel of links; the Platform dashboard also hosts the People shortcuts, the outbox and the Danger zone (§4.4.1). · **Actions** Links to the desks; on the Platform dashboard "+ New person", "+ Grant an office", "Open the people console", and the three reset actions (see §4.4.1). · **Messages** "Your Head-of-Department office is not tied to a department yet" / "Your Dean office is not tied to a faculty yet"; per-panel empty states. · **Security** Scope from the grant, the lecturer grant or the staff record.

> **Screenshot Required:** Home — `/` — the Registrar dashboard with the "Registry business" table.

#### 4.2.2 Administrator Dashboard

```text
Overview → Administrator Dashboard → /admin
```
**URL** `/admin` · **Purpose** The institutional read model with a scope re-cut. · **Who** admin (menu); `/reporting/overview` `MANAGEMENT`. · **Layout** Scope button row (The University / each faculty); tiles Students, Result sets past Senate, Collected this session, Fees outstanding; "Academic pipeline" donut with links "Chase the chain" / "To Senate" / "Unraised sheets"; "Money" table (Ledger / Chase / Report / Reconcile links); "By faculty" bars. · **Actions** Links only. · **Security** No scope cut on the endpoint.

> **Screenshot Required:** Administrator Dashboard — `/admin` — scope row and the Academic pipeline donut.

#### 4.2.3 Institutional Overview

```text
Overview → Institutional Overview → /overview
```
**URL** `/overview?session=&sem=` · **Purpose** Where every result set stands, students by level and faculty, the semester week by week, the grade spread. · **Who** admin, dvc, registrar, vc (menu); `MANAGEMENT`. · **Layout** PeriodPicker; StatsPanel; tiles Students on the register (→ `/reports/students`), Result sets expected, Past Senate (%), Never submitted; tiles Returns overdue / Returns due within 30 days; donuts "Where the n result sets stand", "Students by level"; stacked bars "Results by faculty" with a red note naming the faculty furthest behind; table "Results by faculty, in figures"; line chart "The semester week by week"; bars "Students by faculty"; grade spread A–F with a note when F ≥ 15 %. · **Actions** Period picker; links. · **Messages** Per panel, e.g. "No score sheet exists for … yet".

> **Screenshot Required:** Institutional Overview — `/overview` — the two donuts and the results-by-faculty bars.

#### 4.2.4 Search

```text
Overview → Search → /search   (or the top-bar "Search records ⌘/")
```
**URL** `/search?q=&kind=` · **Purpose** Find a student, staff member, course or credential. · **Who** Every staff menu; `/api/v1/student/search` refuses provost, collegesecretary, financecontroller, mbbscoordinator, pgschool, pgsecretary, services, siwes, ictagent, deputyaudit. · **Layout** Search box (placeholder "Matriculation number, name, staff number, course code or verification code"), kind tabs with counts, a no-query state with "What you can search for" and "Recent searches", a red note "Every search for a person is recorded against your account", an "Exact match on {identifier}" note with "Open {name}", one panel per kind (Identifier, Name, Detail, Status, Action). · **Actions** Search → `GET /student/search?q=`; Open (student/staff modal); course "Open" and credential "Verify" are disabled. · **Messages** Disabled titles "The course screens are not on the portal yet" / "Verification is not on the portal yet". · **Security** Each search written to `people.search_log`.

> **Screenshot Required:** Search — `/search?q=` — results with the kind tabs and an exact-match note.

### 4.3 Identity, accounts and the "Me" pages

#### 4.3.1 Users & roles

```text
Administration → Users & Roles → /people
```
**URL** `/people` (`?q=`, `?new=person|grant`) · **Purpose** People, credentials and office grants. · **Who** super, ict, admin (menu); `READERS` registrar, dregistrar, hrm, ict, admin, super, audit; writes per §3.5. · **Layout** Red note "A role is granted by the Registrar, recorded here, and reviewed"; tiles Accounts / Staff accounts / Holding two offices / Grants expiring in 30 days; panel "People on the register" with "Find a person"; panel "Staff accounts and the offices they hold".

| Field (modal) | Description | Required | Validation |
|---|---|---|---|
| New person: Surname, Given names | — | Yes | — |
| Staff number | "Optional; the number the University issued" (`MOAUM/STF/`) | No | Unique (409) |
| Email / Phone | "Where a password reset and notices are sent" / "for SMS notices" | No | — |
| Grant: Office | From `GET /iam/offices`; presets "Bounded to" | Yes | In `ref.office` |
| Which one | "The faculty, department, programme or course code; blank for the University or the platform" | Per scope kind | MBBS Coordinator must be a level 200–600 |
| From / To | "An acting grant must carry one." | From | `valid_to ≥ valid_from` |
| Authority for the grant | Placeholder "Registrar, memo REG/2026/318" | Yes | Non-blank |
| Credential: Username | "The staff number or an email address" | Yes | 3–200, unique |
| First password | — | Yes | ≥ 10 |
| End: Ended with effect from / Reason, as it will read in the log | Today when blank / required | Reason | — |

| Action | What it does | Endpoint |
|---|---|---|
| + New person | Creates the person | `POST /iam/persons` |
| Contact | Sets email/phone | `PUT /iam/persons/{id}/contact` |
| Create account / Reset password | Sets or resets the credential with `must_change` | `PUT /iam/persons/{id}/credential` |
| Grant an office / + Grant an office | Dated grant under an instrument | `POST /iam/persons/{id}/office-assignments` |
| End | Ends a grant | `POST /iam/persons/{id}/office-assignments/{grant}/end` |

**Workflow** A grant takes effect at the person's next sign-in. · **Messages** "Person created"; "<office> granted under <instrument>"; "Account created by the Registry" / "Password reset by the Registry"; "An office is held under a letter or minute; none was given."; "'x' already signs somebody else in." · **Security** Any grantor may grant any office; the first password is told out of band.

> **Screenshot Required:** Users & roles — `/people` — the two panels and the Grant an office modal.

#### 4.3.2 Upload Lecturers

```text
Staff → Upload Lecturers → /people/lecturers
```
**URL** `/people/lecturers` · **Purpose** Upload the nominal roll of teaching staff (V750): a new lecturer becomes a person + sign-in + lecturer office + establishment record, and someone already on record has only what their record lacks filled from the roll (V761). · **Who** super, ict, admin (menu); registrar, dregistrar also allowed. · **Layout** RoleLine "Onboarding teaching staff"; info note; panel "Upload the nominal roll": "Download template" (the roll's 17 columns — SNO, FIRST NAME, MIDDLE NAME, LAST-SURNAME, PNO, SEX, DATE OF BIRTH, E-MAIL-PERSONAL, PHONE NO, LGA, STATE, DATE OF 1ST APPT-RANK, DATE OF CONFIRMATION, DATE OF LAST PROMOTION, PRESENT RANK, DEPARTMENT, FAC-COLL-DIR — and an Instructions sheet), "Check a file (.xlsx or .docx)" (the template, the Word roll as issued, or the old sheet with Full Names and CONUASS), "Upload: n new, m to update" after the check, progress "Checking n of m…" / "Uploading n of m…", the line "Read as the teaching staff roll: the headings at row n, n rows to send"; result tiles New / To update / Unchanged / Will not be loaded (after the upload: Added / Updated / Unchanged / Not loaded); panel "What the upload will do, row by row" (after: "… did …") with tabs New and to update, Not written, Not loaded, Not resolved, On the portal, not on this roll, and "Download the result (.xlsx)"; panel "Teaching staff on record" (search, checkboxes, Add staff, Delete selected (n), Edit modal: PNO locked, Department, Surname, Given names, Sex, Present rank, Phone, CONUASS, Email; pills Active / First password set / Issued / No sign-in; first 500 rows). · **Actions** Check → chunks of 25 to `POST /iam/lecturers/import {rows, dryRun: true, claimed}` (claimed: the e-mail addresses earlier chunks gave, so the check says what the upload will do) and `POST /iam/staff/roll-absent {kind: ACADEMIC, numbers}`; Upload → the same rows with `dryRun: false`; Add staff → one row of the roll, checked first; Edit → `PUT /iam/lecturers/{id}`; Delete / Delete selected → `POST /iam/staff/remove/preview` then `POST /iam/staff/remove` (V656). · **Rules** Found by the staff number alone, never by name; for someone on record the names, sex, date of birth, LGA, state, the dates, rank, department and faculty are written only where the record has none (V761 — NA on record is none; a different value on record is kept and listed under Not written as differing (the Edit form corrects the names, sex, rank, phone, e-mail and department; ICT anything else); the department and faculty are one detail: placed elsewhere, the whole posting is kept and listed once as "Current posting: the roll's … differs from the one on the portal, which is kept (…)", placed in the same place, only the missing part filled — a faculty alone on record takes a department of that faculty — and a faculty stated against the department's listed, not written; the salary scale and step one detail, listed once as "Salary scale and step"; a date and the note in its place one detail); their sign-in, password and offices are never touched — a department filled beside a lecturer office open in another department leaves the office there ("Lecturer office stays in …: the roll places them in … — an upload moves no office (move it on the Edit form)"); the Edit form and the Add form still move it; e-mail and phone only filled where the portal has none (else listed under Not written); a blank or NA cell never erases; a name left blank or written as a query is not written ("First name blank on the roll — kept as on record", "Middle name on the roll is a query (…) — not written"); dates day first; NA or a note allowed in the confirmation and last-promotion dates. · **Messages** "No heading row of a staff list in that file."; "This is the senior non-teaching staff roll (CURRENT POSTING). Upload it on the non-academic staff desk." (or the junior roll, JP-NO and CURRENT POSTING, or the old non-teaching sheet, CONTISS); "Not on the portal, as the roll spells the department: …"; a staff number on record as non-teaching staff shown under Not loaded with its row; "Pnnn is on this upload already, at row n". · **Security** Username the staff id, first password the staff id with `must_change`; a password already set is never reset.

> **Screenshot Required:** Upload Lecturers — `/people/lecturers` — result tiles after an upload.

#### 4.3.3 Non-Academic Staff

```text
Staff → Upload Non-Academic Staff → /people/staff
```
**URL** `/people/staff` · **Purpose** Upload the nominal rolls of senior and junior non-teaching staff (V750) into the unit register; someone already on record has only what their record lacks filled (V761); no sign-ins issued. · **Who** super, ict, admin, registrar, dregistrar, hrm. · **Layout** RoleLine; info note; panel "Upload the nominal roll": "Senior non-teaching staff template" (PNO) and "Junior staff template" (JP-NO) — 16 columns each: SNO, FIRST NAME, MIDDLE NAME, LAST-SURNAME, PNO or JP-NO, SEX, DATE OF BIRTH, E-MAIL, PHONE NO, LGA, STATE, DATE OF 1ST APPT-RANK, DATE OF CONFIRMATION, DATE OF LAST PROMOTION, PRESENT RANK, CURRENT POSTING, with an Instructions sheet; "Check a file (.xlsx or .docx)" (the template, the Word roll as issued, or the old sheet with Full Names and CONTISS); "Upload: n new, m to update"; the tiles, tabs and "Download the result (.xlsx)" of §4.3.2; tabs "Non-Academic Staff" (Staff id, Name, Placed in, As the roll spelt it, Rank, Scale, First appointed; ≤ 500) and "The Unit Register" (Unit, Kind, Under, Campus, Staff, Spellings known). · **Actions** Check → `POST /iam/staff/import {rows, dryRun: true, claimed}` in chunks of 100 and `POST /iam/staff/roll-absent {kind: NON_ACADEMIC, numbers}`; Upload → the same without dry run; Add staff (Cadre: Senior staff (PNO) or Junior staff (JP-NO)) → one row, checked first. · **Rules** A junior is `JP` + the JP-NO digits, a series of its own, never merged with the P number of the same digits (the JP-NO heading tells the junior roll, whatever its title line says); someone on record has only what the record lacks filled, as on §4.3.2 (V761), the current posting (unit, department, faculty) one detail in place of the department and faculty — the same place only when the most specific place on record (unit, else department, else faculty) is the roll's, so a faculty office is never moved into a department; "On the portal, not on this roll" in the file's series (P or JP), nobody ended by it. · **Messages** "{n} added · {n} updated · {n} unchanged"; "Not on the portal, as the roll spells the posting: …"; "This is the teaching staff roll (DEPARTMENT and FAC-COLL-DIR). Upload it on the teaching staff desk." (or the old teaching-staff sheet, CONUASS); a staff number on record as teaching staff shown under Not loaded with its row; "This desk is for the Registry, Human Resources and the Directorate of ICT". · **Security** Creates person + `hrm.staff_record`, never an employment, a sign-in or an office.

> **Screenshot Required:** Non-Academic Staff — `/people/staff` — dry-run result with "Not placed" spellings.

#### 4.3.4 Leave & Payslip (`/me`)

```text
Me → Leave & Payslip → /me
```
**URL** `/me` · **Purpose** You as an employee: record, offices held, payslips, leave. · **Who** Every staff office; `/staff/me`, `/me/payslips`, `/me/leave` any authenticated. · **Layout** Tiles Leave taken (30 − balance; hard-coded 30) / Leave remaining / Last payslip / Appraisal ("—", "Staff module, not yet on the portal"); panel "My record" (Staff number, Office, Unit, Appointment "—", Grade, Next increment "—"; button "Edit my profile" — the staff identity card is printed by the card desk, V439, V698); "Payslips" (Month, Gross, Pension, PAYE, Net, Stage); "Offices held" (Office, Scope, Instrument, From, Until); "Leave" panel.

| Field | Description | Required | Validation |
|---|---|---|---|
| Type | "{name} (max {n}d[, unpaid])", default ANNUAL | Yes | Days ≤ the type's max |
| From / To | Dates | Yes | No client check that To ≥ From |
| Cover | "Who takes your duties, if required" | No | ≤ 200 |
| Note | Optional | No | ≤ 600 |

| Action | What it does | Endpoint |
|---|---|---|
| Request leave | Opens a REQUESTED request | `POST /me/leave` |
| Cancel | Cancels a REQUESTED/APPROVED request (confirm) | `POST /me/leave/{id}/cancel` |
| Staff card (the card desk) | Prints the card in force — not from `/me` (V439, V698); valid while its holder is in service (V765) | `/staff/idcard/pdf?id=` |

**Messages** "Your leave request is with your office."; "Leave is for serving staff"; "You are signed in, but the Registry has no record of you yet"; "No payslip yet". · **Security** Only APPROVED/PAID runs show.

> **Screenshot Required:** Leave & Payslip — `/me` — tiles, My record and the Leave panel.

#### 4.3.5 My Profile

```text
Me → My Profile → /me/profile   (lecturer menu; "Edit my profile" from /me)
```
**URL** `/me/profile` · **Purpose** The staff member's own academic profile and photograph. · **Who** Any authenticated (actor = token subject). · **Layout** Panels Photograph (JPEG/PNG ≤ 2 MB), Who you are (Email, Phone contact, Department, Faculty, Current responsibility, ORCID), Research (Google Scholar profile, Areas of research interest, Master's / PhD candidates graduated), Research output (Publications, Grants obtained, Patents, Innovations — one per line), Engagement and recognition (collaborations, conferences, assignments, achievements, contributions). · **Actions** Upload/Replace photograph → `PUT /staff/profile/photo`; Save profile → `PUT /staff/profile` (whole upsert). · **Messages** "Photograph updated."; "A photograph is a JPEG or PNG image."; "Profile updated"; "Every field is optional. What you leave blank is saved as empty, not guessed." · **Security** No format check on email/ORCID/URL beyond the DB email regex.

> **Screenshot Required:** My Profile — `/me/profile` — the Photograph and Who you are panels.

#### 4.3.6 Notifications (`/me/notices`)

```text
Overview → Notifications → /me/notices   (lecturer menu; other offices by URL)
```
**URL** `/me/notices` · **Purpose** The notices sent to the signed-in person. · **Who** Any authenticated non-student. · **Layout** Tiles All / This week / By email / Not delivered; filters Search and Channel (Email and SMS / Email / SMS); expandable notices with pills Delivered / Waiting to send / Not delivered. · **Actions** Read only (`GET /me/notices?limit=200`).

> **Screenshot Required:** Notifications — `/me/notices` — the list with a notice expanded.

#### 4.3.7 Course History and My Courses & Timetable

```text
History → Course History → /me/courses ; Academic → My Courses & Timetable → /me/teaching
```
**URLs** `/me/courses`, `/me/teaching?session=` · **Purpose** Every course allocated to the person (with class size and where its results reached) and this session's teaching. · **Who** lecturer (both), hod (`/me/teaching`); `GET /allocation/history?scope=me`, `GET /me/teaching` (any authenticated). · **Layout** Course History: PageHead with actions "This Session's Timetable" and "Score Sheet History"; tiles; filters Session, Semester, Level, Role; panel "Courses" with row links "Students" (class list) and "Sheets" (score sheet history); note "A past class is read as it stood". My Teaching: Session field; tiles; panel "Your teaching this session". · **Messages** "Nothing has been allocated to you yet"; "Nothing is allocated to you for {session}".

> **Screenshot Required:** Course History — `/me/courses` — the filters and the Courses table.

#### 4.3.8 My SIWES Students

```text
Students → My SIWES Students → /me/siwes
```
**URL** `/me/siwes` · **Purpose** The supervisor's own SIWES students and their assessment out of 40. · **Who** lecturer, siwes; `GET /siwes/mine` any authenticated (ownership on write). · **Layout** Table of assigned students with an Assessment /40 input. · **Actions** Save → `PUT /siwes/mine/students/{id}/score` (a changed mark asks why). · **Messages** `SIWES_NOT_YOUR_STUDENT`; "The SIWES score sheet is not open yet."

> **Screenshot Required:** My SIWES Students — `/me/siwes` — the table with one mark entered.

#### 4.3.9 My Support Tickets, Submit a ticket, A ticket

```text
Me → ICT Support Tickets → /tickets → Submit a New Ticket → /tickets/new ; row → /tickets/{id}
```
**URLs** `/tickets`, `/tickets/new`, `/tickets/{id}` · **Purpose** The requester's tickets. · **Who** Every staff office and students (student shell for students); `REQUESTER` = any signed-in non-applicant with a person record. · **Layout** `/tickets`: tiles Open / Awaiting your confirmation / Closed / All; green notice "N ticket(s) have been marked as resolved"; table Ticket, Subject ("With {agent}"), Category, Status, Priority, Raised, Last updated; actions Submit a New Ticket, Track a Ticket. `/tickets/new`: panels "Who you are" (read-only from the account; Email required; Phone), "What it is about" (Category with "Handled as {priority}", dynamic fields), "The problem" (Subject ≤ 200, Description ≤ 8000, Attachments PDF/JPEG/PNG ≤ 5 MB, up to five). `/tickets/{id}`: header pills; state notice; panels What you reported, Your details, The conversation (textarea "Add an update for the desk", file attach), Attachments, History.

| Action | What it does | Endpoint |
|---|---|---|
| Submit the Ticket | Creates the ticket, then uploads each file | `POST /helpdesk/my/tickets`, `POST …/{id}/attachments` |
| Confirm Resolution | RESOLVED → CLOSED | `POST …/{id}/confirm` |
| Reopen Ticket | RESOLVED → REOPENED (reason ≥ 5) | `POST …/{id}/reopen` |
| Close This Ticket | Withdraws while open | `POST …/{id}/close` |
| Add an update | Comment the desk sees | `POST …/{id}/comments` |

**Messages** "Your ticket number is TICK-…"; "You have not raised a ticket yet…"; "A closed ticket takes no more updates"; "ten tickets are open already". · **Security** Internal notes and internal files never reach the requester.

> **Screenshot Required:** Submit a ticket — `/tickets/new` — a category chosen with its dynamic fields.

### 4.4 Platform and administration

#### 4.4.1 Platform dashboard (`/` for ict and super)

```text
Overview → Platform & Integrations (ict) / Setup Console (super) → /
```
**URL** `/` · **Purpose** What is actually true about the service; people shortcuts; the outbox; data reset. · **Who** ict, super. · **Layout** StatsPanel; course-structure coverage tiles and panels; "People and access" (counts, "+ New person", "+ Grant an office", "Open the people console"); tiles The service (up/down, commit), The database (reachable, migrations applied, latest), "2025/2026 admission settings" (hard-coded label), Acting as; panel "What is actually true" (Service, Started, Latest migration, Actor, Acting office, Offices held; `API_URL`); "The outbox" (providers wired?, waiting/sent/failed, recent 50); "Danger zone — reset uploaded data" (super, ict).

| Action | What it does | Endpoint |
|---|---|---|
| Remove demo courses only… (type `REMOVE DEMO`) | Deletes DMO-DMC courses | `POST /platform/remove-demo-courses` |
| Remove demo data only… (type `REMOVE DEMO`) | Deletes demo students and accounts | `POST /platform/remove-demo` |
| Reset ALL uploaded data… (type `RESET` + reason) | `platform.reset_operational_data` | `POST /platform/reset-data` |

**Messages** "type RESET to confirm clearing all uploaded data"; "a data reset is made by a person". · **Security** Typed word only; no second approver; every deletion attributed on the spine.

> **Screenshot Required:** Platform dashboard — `/` (as Director of ICT) — "What is actually true" and the outbox panel.

#### 4.4.2 Data Migration

```text
Administration → Data Migration → /migrations
```
**URL** `/migrations` · **Purpose** The migration ledger. · **Who** super (menu); ict, admin, super (guard). · **Layout** Tiles Migrations applied / Latest / Running commit / Started; table Migration, Applied, By, Checksum (first 12 hex); a note that a legacy data migration "is not shown here because none has been run" (placeholder). · **Actions** None.

> **Screenshot Required:** Data Migration — `/migrations` — tiles and the ledger table.

#### 4.4.3 Go-Live Readiness

```text
Overview → Go-Live Readiness → /readiness
```
**URL** `/readiness?session=` · **Purpose** Gates before go-live. · **Who** admin (menu); super, ict, admin, registrar, dregistrar, academic, bursar (guard). · **Layout** Session select; tiles Ready / Blocking / To review / Total checks; the gate list (Applicant fee set, Admission policy in force, Session on the calendar, A semester is open, School-fee schedule set, Clearance scheme in force, Demo data removed, Exam-screened programmes set, Payment gateway configured, Email (SMTP) configured, SMS configured) with pills Ready / Check / Blocking and a "Fix" link. · **Actions** Fix links. · **Security** Session must be `dddd/dddd` else 2026/2027.

> **Screenshot Required:** Go-Live Readiness — `/readiness` — the gate list with mixed pills.

#### 4.4.4 Mail Server

```text
Administration → Mail Server → /platform/mail
```
**URL** `/platform/mail` · **Purpose** SMTP/IMAP/POP account for outgoing notices. · **Who** ict, admin (menu); `KEEPERS` ict, admin, super.

| Field | Description | Required | Validation |
|---|---|---|---|
| SMTP / IMAP / POP Server, Port, Encryption | Defaults smtp.office365.com 587 STARTTLS, outlook.office365.com 993 SSL, 995 SSL | SMTP for sending | Port 1–65535; STARTTLS/SSL/NONE |
| Username | "The full email address" | Yes | — |
| From address | — | No | — |
| Password or app password | Pasted once | For sending | Needs `MOAUM_CONFIG_KEY` |

| Action | What it does | Endpoint |
|---|---|---|
| Save the settings | Encrypts and stores | `PUT /platform/mail` |
| Clear the password | Removes it | `POST /platform/mail/clear-password` |

**Messages** Pill "Password set" / "No password"; red "No passphrase to encrypt the password with — Set MOAUM_CONFIG_KEY…"; the footer note about SMTP "not yet enabled" is stale. · **Security** Decrypted only inside the dispatcher.

> **Screenshot Required:** Mail Server — `/platform/mail` — the three server panels and the account panel.

#### 4.4.5 SMS Gateway

```text
Administration → SMS Gateway → /platform/sms
```
**URL** `/platform/sms` · **Purpose** eBulkSMS credentials. · **Who** ict, admin (menu); `KEEPERS`. · **Fields** Username; Sender ID (≤ 11); API key (pasted once); checkbox "Send SMS notices through eBulkSMS". · **Actions** Save the settings → `PUT /platform/sms`; Clear the API key. · **Messages** `SMS_NO_CONFIG_KEY`.

> **Screenshot Required:** SMS Gateway — `/platform/sms` — the form with the enable checkbox.

#### 4.4.6 Notifications / Notification Channels (the outbox)

```text
Administration → Notifications (ict) / Notification Channels (super) → /notices
```
**URL** `/notices` · **Purpose** The outbox and its providers. · **Who** ict, super (menu); read ict, admin, super, registrar; retry ict, admin, super. · **Layout** Note "No provider is wired, so nothing is being sent" when neither relay URL is set (it ignores SMTP/eBulkSMS settings); tiles Waiting / Sent today / Failed / Sent, all time; panel "Providers"; "The outbox" (When, To, Notice, Channel, Attempts, State Sent / Failed + error + Requeue / Queued). · **Actions** Requeue; "Put all n failed back in the queue" → `POST /platform/notices/retry-failed`. · **Security** Bodies visible to four offices.

> **Screenshot Required:** Notifications — `/notices` — tiles and the outbox table.

#### 4.4.7 Integrations / API Management

```text
Administration → Integrations (super) / API Management (ict) → /api-keys
```
**URL** `/api-keys` · **Purpose** Consumer and key register. · **Who** ict, super (menu); `OPERATORS` ict, admin, super. · **Layout** Note "Every client is named, scoped and rate-limited, and no key lives longer than a year" (aspirational); tiles Consumers / Live keys / Due for rotation; one panel per consumer with a key table. · **Fields** Client name, Owner, Scopes ("Space-separated, e.g. catalogue:read verify:read"), Daily quota (optional); "Days until this key expires (max 366):" prompt (default 365). · **Actions** + Register a consumer → `POST /apimgmt/consumers`; Issue a key → `POST /consumers/{id}/keys` (modal "The key, shown once"); Revoke → `POST /keys/{id}/revoke`; Deprecate → `POST /consumers/{id}/deprecate`. · **Messages** "No consumer is registered…"; "No key issued yet."; "no active consumer to issue a key to". · **Security** Nothing authenticates by these keys.

> **Screenshot Required:** Integrations — `/api-keys` — a consumer panel with the one-time key modal.

#### 4.4.8 Audit Trail / Audit Log

```text
Administration → Audit Trail / Audit Log → /audit
```
**URL** `/audit?action=&office=` · **Purpose** Read the spine and sign-in events. · **Who** super, ict, admin, vc (work); registrar (menu, refused). · **Layout** Note "The audit trail cannot be edited through the application"; tiles Entries on the record / Today / Actors today / Refusals today; filters Domain and Acting office; table When, Actor, Action, Subject, Reason; "Most recent n". · **Actions** Filter (navigates with query parameters). · **Messages** "No entry matches this filter."; the closing note that refused writes are on the trail is not how the spine works. · **Security** Before/after state not shown.

> **Screenshot Required:** Audit Trail — `/audit` — tiles, the two filters and the entries table.

#### 4.4.9 Security / Security Posture

```text
Administration → Security / Security Posture → /security
```
**URL** `/security` · **Purpose** The spine's health and sign-in defence. · **Who** super, ict, admin, vc (menu); guard adds audit, deputyaudit, security, registrar, dvc. · **Layout** Note on unattached tables; tiles Audit entries (shard count), Unattached tables, Failed sign-ins 7 days, Last audit entry; panel "The audit spine" (its "verified nightly" text is unfounded); "Sign-in defence" (Signed in / Wrong password / Unknown username / Locked out); "Accounts drawing failed attempts". · **Actions** None.

> **Screenshot Required:** Security posture — `/security` — tiles and the sign-in defence table.

#### 4.4.10 Data Governance

```text
Administration → Governance / Data Governance → /governance
```
**URL** `/governance` · **Purpose** NDPA register, DPIAs, DSRs. · **Who** super, ict, admin, registrar, vc (menu); readers/writers per §3.8. · **Layout** RoleLine; tiles Processing activities / DPIAs outstanding / Open subject requests / Overdue requests; "Record of processing activities" (Activity, Lawful basis, Sensitive, Retention, DPIA pill, "Mark done"); "Data-subject rights requests" (Reference, Type, Requester, Due, Status, Start / Complete); "Log a data-subject request".

| Field | Description | Required | Validation |
|---|---|---|---|
| Type | Access / Rectification / Erasure / Portability / Objection | Yes | CHECK |
| Requester | — | Yes | ≤ 200 |
| Due | "Defaults to 30 days" | No | Date |

| Action | What it does | Endpoint |
|---|---|---|
| Mark done | DPIA → COMPLETE | `POST /governance/register/{id}/dpia` |
| Log the request | `DSR-YYYY-NNNN` | `POST /governance/dsr` |
| Start / Complete | RECEIVED → IN_PROGRESS → COMPLETED | `POST /governance/dsr/{id}/advance` |

**Messages** "<ref> logged"; "The register is empty."; "No data-subject request has been logged…". · **Security** REFUSED unreachable; no activity add/edit.

> **Screenshot Required:** Data Governance — `/governance` — the three panels.

#### 4.4.11 Disaster Recovery / Backups & Recovery

```text
Administration → Disaster Recovery / Backups & Recovery → /disaster-recovery
```
**URL** `/disaster-recovery` · **Purpose** The DR drill log against stated objectives. · **Who** ict, super. · **Layout** Note "A backup that has never been restored is not a backup … Continuous backup telemetry is not wired into the portal yet"; tiles Last restore verification / Last full DR drill / Drills on record / Failed drills; static "Recovery objectives" table (RPO ≤ 15 min · 5 min for results & finance; RTO ≤ 4 hours; nightly restore verification; daily off-site replication; twice-yearly full drill — typed in the TSX); "Drill log"; form "Record a drill" (Drill kind, Run on, Outcome Passed/Partial/Failed, RPO achieved, RTO achieved, Note). · **Actions** Record a drill → `POST /governance/dr`. · **Security** Objectives are not measured.

> **Screenshot Required:** Disaster recovery — `/disaster-recovery` — the objectives table and the drill form.

#### 4.4.12 Cloud Readiness, Release Pipeline, Ethics

```text
Administration → Cloud Readiness → /cloud ; Release Pipeline → /release ; (no menu) /ethics
```
**URLs** `/cloud`, `/release`, `/ethics` · **Purpose** Explanatory framework pages. · **Who** ict (menu; `/ethics` by URL); any signed-in person (they call only `/iam/me`). · **Layout** Static notes and bullet lists; each says it is "not wired to live … telemetry", "does not surface its own live build or deploy status", "describes the process rather than showing counts"; `/ethics` says "A live application queue and a populated repository arrive with the research-administration module". · **Actions** None. **Status** PLACEHOLDER.

> **Screenshot Required:** Release Pipeline — `/release` — the static page, to show it carries no live figures.

#### 4.4.13 Revenue & Student Income, Staff Movements (audit), Assets Register

```text
Finance → Revenue & Student Income → /audit/revenue ; Staff → Staff Movements → /audit/staff ; Finance → Assets Register → /audit/assets
```
**URLs** `/audit/revenue?session=`, `/audit/staff`, `/audit/assets` · **Purpose** The Internal Audit directorate's read-only desks. · **Who** audit (menu); the pages read `/finance/bursary`, `/reports/revenue`, `/payroll/staff`, `/payroll/runs`, `/stores/assets`. · **Layout** Revenue: tiles Fees collected / Confirmed today / Still owed / Open exceptions and "Revenue by category" (default session hard-coded 2026/2027). Staff: note "The roll and the payroll, read together"; tiles On the establishment / Academic / Monthly gross / Last payroll paid; panels "Pay runs" (Month, Staff, Gross, Deductions, Net, Stage, Approved by) and "Establishment" (Status is today's (V770: Active while serving — an exit still to come shows "Active · leaving <date>", the exit's effective date —, Suspended while in service but not serving, Ended once out)) — titled "Staff movements", which does not match its content. Assets: headline note on assets not verified within a year; tiles Assets on the register / Book value / Never verified / Overdue verification; "Fixed-asset register" (Tag, Asset, Location, Cost, Condition, Last verified). · **Actions** None (the verify endpoint exists but this page has no button).

> **Screenshot Required:** Assets Register — `/audit/assets` — the register with a "Never" in red.

### 4.5 Calendar, structure, catalogue and allocation

#### 4.5.1 Session & Semester Setup

```text
Portal Management → Session & Semester Setup → /calendar
```
**URL** `/calendar?session=YYYY/YYYY` · **Purpose** Sessions, semester windows, level unit limits, roll-over, enrol-all. · **Who** ict (menu, and `WRITERS`: every change); `TRANSITIONERS` ict, registrar, dregistrar, super (make a planned session current); read any, the controls hidden from everyone but the Director of ICT. · **Layout** Panels "Roll the register into a new session", "Match the loaded cohort to this session", info note, tiles Current session / Current semester / Registration / Score sheets due, "Academic sessions" (+ New session), "Semesters of {session}" (+ New semester), pointer "Open the examination session", "Levels and unit limits" (+ New level).

| Field (modals) | Description | Required | Validation |
|---|---|---|---|
| Session | Locked on edit; placeholder `2027/2028` | Yes | `dddd/dddd` ("The session has to be named as the University names one") |
| Opens / Closes | Dates | Yes | `ends_on > starts_on`; no overlap |
| Semesters | "2" / "3 (Summer semester)" | Yes | 1–3 |
| Senate minute | Placeholder `SEN/2027/…` | For CURRENT | Non-blank |
| State | Planned / Current / Closed | Yes | One CURRENT |
| Semester windows: Lectures from/to, Registration opens/closes, Late registration closes, Examinations from/to, Score sheets due, Result query window | Hints explain each gate | — | Date-order CHECKs |
| Level, Applies to, Minimum/Maximum units, Maximum units on probation, Carryover counts, Senate minute | Level select 100–600 | — | `max ≥ min ≥ 0` |

| Action | What it does | Endpoint |
|---|---|---|
| Roll into {session} | Promotes continuing students (word ROLLOVER + reason) | `POST /calendar/sessions/{s}/roll-over` |
| Enrol all into {session} | Backfills enrolments | `POST …/enrol-all` |
| Save the change | Upserts; State=Current also makes current | `PUT /calendar/sessions/{s}` (+ `POST …/make-current`) |
| End this session | Closes with a reason | `POST …/close` |
| Edit windows / Save | Semester upsert | `PUT …/semesters/{n}` |
| Edit level / Save | Level limit upsert | `PUT /calendar/levels/{level}` |

**Messages** "n continuing students promoted…"; "n students enrolled … · already were · eligible"; "A session stays planned until its Senate minute is recorded against it, and none was given." · **Security** Every change on the spine with the acting office.

> **Screenshot Required:** Session & semester setup — `/calendar` — the sessions table and the Edit session modal.

#### 4.5.2 Upload or Create Faculties / Departments / Programmes

```text
Academic → Upload or Create Faculties → /structure/faculties ; Departments → /structure/departments ; Programmes → /structure/programmes
```
**URLs** `/structure/faculties`, `/structure/departments`, `/structure/programmes` · **Purpose** Maintain the reference structure. · **Who** ict (menu and API). · **Layout** RoleLine; Add/Edit form; "Download template"; upload button; table with edit and delete icons; "Download Excel" / "Download PDF".

| Field | Description | Required | Validation |
|---|---|---|---|
| Code | Locked when editing | Yes | Programme `^C[0-9]{5}$` |
| Name | — | Yes | — |
| Faculty (departments, programmes) | Code or name / select | Yes | Must exist |
| Department (programmes) | "blank = the faculty" | No | — |
| Category (programmes) | UNDER GRADUATE / POST GRADUATE | Yes | — |
| Minimum score (programmes) | — | No | — |

| Action | What it does | Endpoint |
|---|---|---|
| Save | Upsert | `POST /catalogue/faculties|departments|programmes` |
| Upload (.xlsx / .csv) | Bulk import | `…/import` |
| Delete | Only when empty | `DELETE …/{code}` |
| Archive / Restore (programmes) | Keeps the code | `POST /programmes/{code}/archive` |
| Download Excel / PDF | Branded, serials FAC / DEP / PRG | — |

**Messages** "N faculties saved · M rows had no name"; "still has N programme(s)…"; "This desk is for the Directorate of ICT…". 

> **Screenshot Required:** Programmes — `/structure/programmes` — the form and the table with an archived pill.

#### 4.5.3 Upload or Create Courses (course structure upload)

```text
Academic → Upload or Create Courses → /catalogue/upload
```
**URL** `/catalogue/upload` · **Purpose** Load a programme's course structure from a CCMAS .docx or an .xlsx; open course registration; export the catalogue. · **Who** ict (menu; the note still names HODs). · **Layout** Programme (searchable), Curriculum select (CCMAS — MOAU cohorts / CCMAS — BSU cohort / BMAS / CCMAS any cohort), "Download template" (Course Code, Course Title, Units, Status, Level, Semester, Lecture Hours, Practical Hours), "View loaded courses", "Choose the course document (.docx or .xlsx)", preview (Courses read / Levels / With a code the rule rejects), "Load N courses"; panel "Open course registration for a session" (Session, Semester); "All courses — Excel/PDF". · **Actions** Load → one `POST /catalogue/import` per programme+curriculum group; Open registration → `POST /catalogue/open-registration`; exports (serials CAT, CRS). · **Messages** "N courses opened for …"; held-back programmes listed with "Download the list"; "no programme is coded or named X". · **Security** Structure upload ICT-only; open-registration bulk insert runs with the audit trigger disabled.

> **Screenshot Required:** Upload or Create Courses — `/catalogue/upload` — the preview panel after a file is chosen.

#### 4.5.4 Department Courses

```text
Academic → Department Courses → /catalogue
```
**URL** `/catalogue?dept=` · **Purpose** A department's courses: create, make live, end, restore, tag, split, duplicates. · **Who** hod (menu, own department); `OWNERS`. · **Layout** Department picker (fixed for an HOD); filters Level / Semester / Kind / Programme; "Make N Live"; "+ New course"; tiles Courses owned / Live / Awaiting approval / Live, no lecturer; "Duplicate courses" panel; bulk buttons "Set to CCMAS/BMAS", "CA 40 / Exam 60", "CA 30 / Exam 70"; table Code, Title (binding pills or red "Not bound to any programme — no student sees it at registration"), Units, Semester, Level, Kind, Curriculum select, CA / Exam select, Lecturer, State, Make live / End / Restore.

| Field (New course) | Description | Required | Validation |
|---|---|---|---|
| Code | "Three letters, a space, three digits — e.g. CSC 311; or BSU- or MOAU- before them — e.g. BSU-PHY 106" | Yes | `^((BSU|MOAU)-)?[A-Z]{3} [0-9]{3}$` after `catalogue.normal_code` (V592; `bsu-phy106` reads `BSU-PHY 106`), unique |
| Units | — | Yes | 0–12 |
| Title | — | Yes | Non-blank |
| Level, Semester, Kind | 100–600; First/Second; Core Courses / Required / Elective / GST | Yes | — |

| Action | What it does | Endpoint |
|---|---|---|
| Create | BOARD state; "… created — at the Faculty Board" | `POST /catalogue/courses` |
| Make live / End / Restore | State changes (live creates the current offering when bound) | `/courses/{code}/live`, `/end`, `/restore` |
| Make N Live | All BOARD/SENATE of the department | `/courses/live-all?dept` |
| End N duplicate courses | Keeps the least messy code | `/duplicates/end?dept` |
| Curriculum / Split (row or bulk) | Tags | `/courses/{code}/curriculum`, `/split`, `/curriculum/bulk`, `/split/bulk` |

**Messages** `CAT_CODE` "a course code is three letters, a space and three digits (CSC 311), or the same after BSU- or MOAU- (BSU-PHY 106, MOAU-PHY 106) — % fits neither" (V592); "a course with the code % already exists". · **Security** `assertHodOwns` on every write.

> **Screenshot Required:** Department Courses — `/catalogue` — the table with binding pills and the duplicate panel.

#### 4.5.5 Programme Structure

```text
Academic → Programme Structure → /catalogue/structure
```
**URL** `/catalogue/structure?prog=` · **Purpose** Bind courses into a programme at a level on a basis and track. · **Who** hod (menu); `OWNERS`. · **Layout** Programme picker, Track filter; tiles Courses bound / Levels / Borrowed / Without a semester; "Bind a course into the structure" (course search ≥ 2 chars, Level, Basis Core/Elective/Borrowed/GST — Borrowed by default when another department owns it, Track "Every track" or a track); per-level panels with unit totals and warnings "core alone exceeds the N-unit maximum" / "under the N-unit minimum"; rows Code, Title, Units, Basis, Track, Owner, State, Remove. · **Actions** Bind → `POST /structure/bind`; Remove → `DELETE /structure/bind?programme&course&level`. · **Messages** "N students of P at L level are registered on C this session; the binding stays while they are."

> **Screenshot Required:** Programme Structure — `/catalogue/structure` — a level panel with unit totals.

#### 4.5.6 Who May Register It

```text
Academic → Who May Register It → /eligibility
```
**URL** `/eligibility?dept&course` · **Purpose** The eligible programme-and-level set of a course. · **Who** hod, dean (menu); catalogue readers. · **Layout** Department and course pickers; tiles Owning department / Eligible cohorts / Registered / From other departments; table Programme, Department, Faculty, Level, Basis, Registered, Relation (`GET /catalogue/courses/{code}/eligibility`). · **Actions** Read-only. · **Note** The page title in `titles.ts` is fixed to "Who may register CSC 311".

> **Screenshot Required:** Who May Register It — `/eligibility` — the table for one course.

#### 4.5.7 Teaching Allocation

```text
Academic → Teaching Allocation → /allocate
```
**URL** `/allocate` · **Purpose** Lead lecturer, second examiner and co-lecturers per offering. · **Who** hod, dean, admin (menu); `ALLOCATORS`. · **Layout** Scope bar (Department, Session, Semester, Level); tiles Courses / Unassigned / No second examiner / Lecturers; table Course, Level, Units, Registered, Lecturers, Second examiner, Action (Assign in urgent style, else Manage); note "Assigning the lead lecturer does four things at once".

| Field (modal) | Description | Required | Validation |
|---|---|---|---|
| Lead lecturer | Radio list with search "Search a lecturer by name or staff number…"; "Lecturers from other departments" checkbox; Current load / After this | Yes | Load ≤ 12 unless overload |
| Second examiner | "Verifies the marks. Cannot be the lead." | No | ≠ lead |
| Co-lecturers | Chips; "Add a co-lecturer" | No | Not the lead |

| Action | What it does | Endpoint |
|---|---|---|
| Save the lead & second examiner / Save as an overload (N units) | Allocates; creates the sheet when the exam session is OPEN | `POST /allocation/{offering}` |
| Add co-lecturer / Remove | Co-lecturer rows | `POST /{offering}/teachers`, `DELETE /{offering}/teachers/{lecturer}` |

**Messages** "{code} assigned to {name}…"; "No course is offered for {dept} in {session}…"; "The portal did not answer within 30 seconds"; `ALLOC_ENDED`; `ALLOC_BUSY`. · **Security** HOD bound; cross-department pool allowed.

> **Screenshot Required:** Teaching allocation — `/allocate` — the Assign modal with load figures.

### 4.6 Registration, course spaces, library and SIWES

#### 4.6.1 Registered Students / Examination Roll (class list and offering desk)

```text
Students → Registered Students / Examination Roll → /registration/class-list
```
**URL** `/registration/class-list` · **Purpose** The roll of an offering, attendance, timetable slots and the examination slot. · **Who** academic, dean, exams, hod, lecturer (menu); `READERS` with course/allocation scope. · **Layout** Scope bar with course; tiles Registered / owning department / Other programmes / Cleared to sit; buttons "Download class list", "Attendance register", "Examination roll" (CSV); table Matriculation number, Name, Programme, Level, Basis, Attendance ("—"), Clearance (Cleared / Blocked — fees); warning listing students not cleared; panels Attendance (date, All present / None, checkboxes, "Record N of M present", "Rate so far"), Timetable slots (Day, Kind Lecture/Practical/Tutorial, From, To, Venue; End), Examination slot (Date, Start, End, Venue). · **Actions** Record attendance → `POST /registration/offerings/{id}/attendance`; Add slot → `POST …/slots`; End → `POST …/slots/{slot}/end`; Set exam slot → `PUT /results/offerings/{id}/exam-slot`. · **Messages** "X is not allocated to you in S; a lecturer reads the class list of their own courses only."

> **Screenshot Required:** Registered Students — `/registration/class-list` — the roll with the Clearance column and the attendance panel.

#### 4.6.2 Course Spaces and a course space

```text
Academic → Course Spaces → /lms → Open the space → /lms/{offering}
```
**URLs** `/lms`, `/lms?tab=upload`, `/lms/{offering}` · **Purpose** Materials, assignments, marking, engagement, CA promotion. · **Who** lecturer, hod, dean (menu); `TEACHERS` with `requireTeaches`. · **Layout** `/lms`: table Course, Enrolled, Materials, Assignments, "Open the space" / "Upload material". `/lms/{offering}`: tiles Materials published / Assignments / Submissions / Never opened the space; "Upload course material"; "Published material"; "Assignments" (table + form); "Promote CA total to the score sheet"; "Engagement — students at risk"; note "Similarity check is not on the portal".

| Field | Description | Required | Validation |
|---|---|---|---|
| Title, Week, Kind, Description | Kind Notes/Slides/Reading/Video/Audio/Other | Title, Kind | — |
| File / Or an address | "up to 5 MB here" | One of the two | Types list; 1 byte–5 MB |
| Publish to the N registered students now | Unticked = draft | No | — |
| New assignment title, Closes, Weight % of CA, Kind, Brief, Marked out of, Late window hours, Late penalty % | — | Title, Closes, Weight | Weight 1–40; out_of 1–1000; hours 0–720; penalty 0–100 |
| Mark, Feedback | Per submission | Mark | ≥ 0 |

| Action | What it does | Endpoint |
|---|---|---|
| Upload | Creates material (draft or published) | `POST /lms/offerings/{o}/materials` |
| Publish / Withdraw | State change | `…/materials/{id}/publish`, `/end` |
| Create assignment | — | `POST …/assignments` |
| Mark / Review | Saves mark and feedback | `…/assignments/{a}/submissions/{s}/mark` |
| Promote CA total to the score sheet | Writes CA (≤ 40) as a new score version, MAIN sheet at ENTRY only | `POST …/promote-ca` |

**Messages** "No course is allocated to you in S…"; "no score sheet exists for this offering yet"; "the score sheet has left the lecturer; the gradebook is not promoted into it". · **Security** Files served without sandbox headers.

> **Screenshot Required:** Course space — `/lms/{offering}` — the material upload panel and the engagement panel.

#### 4.6.3 Circulation (library desk)

```text
Services → Circulation / Library Circulation → /library/circulation
```
**URL** `/library/circulation?patron=&q=` · **Purpose** Issue, return, renew, reserve, fines, catalogue, the rule. · **Who** library, services (menu); `DESK` + admin, super; readers per §3.15. · **Layout** RoleLine; tiles Copies in stock / On loan / Overdue / Fines unpaid; panel "Issue, return, renew"; "Circulation today"; "Overdue"; "Fines unpaid"; "Catalogue"; "The rule in force".

| Field | Description | Required | Validation |
|---|---|---|---|
| Accession number | e.g. CSC/004182 | Yes | `^[A-Z]{2,5}/[0-9]{4,8}$` |
| Patron | "Matriculation, admission or staff number" | Yes | Exactly one patron |
| Catalogue item: Title, Author, Edition, Year, ISBN, Subject, Kind, Shelf, Accession numbers of the copies | Kind Book/Journal/Thesis/Audiovisual/Reference | Title | — |
| Rule: Loan days, Fine per day, Items at once, Renewals | Librarian only | — | 1–120; ≥ 0; 1–20; 0–5 |

| Action | What it does | Endpoint |
|---|---|---|
| Issue / Return / Renew | Loan lifecycle | `POST /library/loans`, `/returns`, `…/renew` |
| Waive | Fine waived with a reason (prompt) | `POST /library/loans/{id}/waive` |
| Add item | Catalogue upsert with copies | `PUT /library/items` |
| Save the rule | — | `PUT /library/setting` |

**Messages** "Returned N days late — fine ₦x posted"; issue refusals of §3.15. 

> **Screenshot Required:** Circulation — `/library/circulation` — the issue/return panel and the patron standing.

#### 4.6.4 SIWES Supervision

```text
Students → SIWES Supervision → /siwes
```
**URL** `/siwes?session&sem&offering` · **Purpose** Assign supervisors and record the practical mark. · **Who** hod, siwes (menu); `ASSIGNERS`. · **Layout** Session, Semester, SIWES course pickers; tiles Students / Supervisors assigned / Score sheet / Course; table Matric, Name, Programme, Supervisor (searchable select), Assessment /40, Practical /60 (input + Save), Total; inputs disabled unless the sheet is at ENTRY. · **Actions** Assign → `PUT /siwes/offerings/{o}/students/{s}/supervisor`; Save → `PUT …/practical` (a change prompts "Why is X's practical mark changing…"). · **Messages** "No SIWES course this session and semester"; `SIWES_NO_SHEET`.

> **Screenshot Required:** SIWES Supervision — `/siwes` — the table with supervisors assigned.

**Related screen: SIWES Registration (the SIWES registration desk).**

```text
Academic → SIWES Registration → /siwes/registration   (Academic Office, Head of Department, Dean, Deputy Registrar (Academic Affairs), DVC (Academic), Super Administrator, Registrar, Director of ICT, Vice-Chancellor)
Students → SIWES Registration → /siwes/registration   (SIWES Coordinator, Bursar, Students Account Officer, Faculty Officer)
```
**URL** `/siwes/registration` · **Purpose** The Academic Office configures a session's SIWES registration (V752, V776, V777, V802, V812): the period, the programmes taking part, each programme's SIWES course and the level it is taken at, the SIWES courses of the catalogue (each carries the ₦4,000 fee), the students included for a session's fee (Students included), the SIWES courses held with no SIWES payment (Unpaid courses, for the Bursary). · **Who** setters academic, registrar, dregistrar, super; readers the setters and bursar, dean, dvc, facultyofficer, hod, ict, siwes, studentaccounts, vc (a department or faculty office reads its own unit). · **Buttons on a programme's row under *Programmes taking SIWES*** · **Set course** → `PUT /siwes/admin/courses` (a Second Semester course of 300 Level or above; never moved under students who have paid or registered); **Remove** → `DELETE /siwes/admin/programmes` (refused, `SIWES_PROGRAMME_IN_USE`, while any student of the programme has paid or registered); **End SIWES…** (V812) → `POST /siwes/admin/programmes/end`: it opens the preview (`apply` false: the sessions the programme leaves, each course that would stop being a SIWES course, ticked, with the other programmes that also carry it and why it would be refused, and who stands, among the programme's own students, over every planned and current session whether or not the programme is on the desk: paid or registered, registered on the SIWES page, standing on the fee through a course to be taken off that was registered on Course Registration (the SIWES-page registrations are counted apart), held unpaid, open references that have not expired), the officer unticks any course to leave it a SIWES course, may allow a shared course to stop being charged for the other programmes too (`sharedOk`; a shared course that is another programme's desk course and would leave that programme's students with no course is shown refused and unticked, with every other course of that programme's desk rows the act would clear, and the officer sets that programme's SIWES course first), writes a reason of ten characters or more and applies it. It takes the programme out of every planned and current session, clears its desk course rows, ends the inclusions made for its courses and takes the courses off the SIWES courses; payments, SIWES registrations, links and entries that stand are not touched. · **Panel *SIWES courses*** · **Add** / **Not a SIWES course** → `PUT /siwes/admin/siwes-courses` (`Not a SIWES course` keeps its refusal `SIWES_COURSE_IN_USE`; a course taken off stays off whatever its title says until it is added again, and a new course whose title reads SIWES, made unmarked under the shown code of a course taken off, takes the take-off with it). · **Messages** `SIWES_COURSE_SHARED`, `SIWES_COURSE_SHARED_IN_USE`, `SIWES_COURSE_IN_USE`, `SIWES_END_REASON`, `SIWES_END_COURSE_NOT_OF_PROGRAMME`, `SIWES_PROGRAMME_UNKNOWN`, `SIWES_OFFICE`. · **Security** the Academic Office, the Registrar, the Deputy Registrar and the Super Administrator act (the database checks the office again). · Full account: `docs/siwes-registration.md`.

#### 4.6.5 Course Registration Correction

```text
Academic → Course Registration Correction → /registration/corrections   (Director of ICT, Registrar)
Students → Course Registration Correction → /registration/corrections   (Deputy Registrar)
```
**URL** `/registration/corrections[?matric=]` · **Purpose** The Director of ICT takes one student's wrongly counted course off one registration, with a reason (V772, `docs/course-registration-correction.md`); a course with a result is held for the Registrar or the Deputy Registrar, who confirm or decline it on the same page. · **Who** ict (Academic group), registrar (Academic group), dregistrar (Students group) (menu); API readers ict, super, registrar, dregistrar; take off, cancel and undo ict, super; decide registrar, dregistrar, super — never the officer who asked. · **Layout** Note "One student's course, taken off one registration"; tabs **Find a student** and **Waiting for the Registry** (with its count; the Registry opens on it). Find a student: panel "Find the student" (Matriculation number, Search); the student's panel (Matriculation number, Programme, Level, Status; the note "Senate-approved graduate — the approved CGPA stays"; "Session and semester", the student's registrations newest first with level, status and courses counted); a note "Correction RCR-… recorded" after a request; panel "Courses on the registration · {session} · {semester}" (n counted of m) with Course (the code as taken, today's beneath where it differs), Title, Units, Status, Category (Elective pill), How it came, Result, Removal (reference and state), Remove; panel "Corrections of this student" with Reference, Course, Session, Was, How it came, Result, State, Asked, Decided or undone, Reason, Undo. Waiting for the Registry: Reference, Student (Senate-approved graduate pill), Course (title, units, how it came), Session, Result, Reason, Asked, and Confirm / Decline / Open / Undo.

| Field (Take off) | Description | Required | Validation |
|---|---|---|---|
| Student Name, Matriculation Number, Programme, Level, Academic Session, Semester, Course Code, Course Title, Course Unit, Registration Status, How it came, Result | The summary shown before the course is taken off | — | — |
| The same course on the student's other registrations | Tick to take it off under the same reason (a carry-over the result gave rise to); one not counted, or with a removal standing, cannot be ticked | No | Counted, no live removal |
| Why the course is taken off | Placeholder "e.g. An elective the student never chose, registered by the old-portal upload" | Yes | Ten characters or more (`RCR_REASON`) |
| Note on the decision / Why it is declined | Confirm: optional; Decline: required | Decline | Ten characters or more (`RCR_NOTE`) |
| Why it is undone | Undo (cancel a held removal, put an applied one back) | Yes | Ten characters or more |

| Action | What it does | Endpoint |
|---|---|---|
| Search | The student and their registrations | `GET /api/v1/registration/corrections/student?matric=` |
| Choose the session and semester | The registration's courses | `GET …/entries?student&session&semester` |
| Take it off / Take them off / Ask the Registry | Without a result: withdrawn at once (APPLIED); with a result: held (PENDING) | `POST /api/v1/registration/corrections` |
| Confirm the removal / Decline it | APPLIED (withdrawn, the mark kept on its sheet) or DECLINED | `POST …/{id}/decide` |
| Cancel it / Put it back | CANCELLED (held) or UNDONE (applied; the entry back as it stood) | `POST …/{id}/undo` |
| (lists) | The student's corrections; the Registry's queue | `GET …?student=`, `GET …?state=PENDING` |

**Messages** "No student found"; "{groupRef}: held for the Registrar or the Deputy Registrar."; "{groupRef}: taken off {name}'s registration."; "{ref} confirmed: … is withdrawn from …'s registration; the mark stays on its sheet."; "{ref} declined: … keeps counting."; "{ref} cancelled: … keeps counting."; "{ref} undone: … is back on the registration as it stood."; refusals `RCR_OFFICE`, `RCR_DECIDER`, `RCR_REASON`, `RCR_NOT_COUNTED`, `RCR_OPEN`, `RCR_USE_DUPLICATES`, `RCR_SAME_PERSON`, `RCR_STALE`, `RCR_NOTE`, `RCR_STATE`. · **Security** The database re-checks the acting office; the officer who asked never decides (`RCR_SAME_PERSON`, whatever office they hold); a removal sticks — only its undo puts the course back (`RCR_REMOVED`), except that the portal marks a Summer decision's removal of a paid Summer course UNDONE when the student chooses the course again and pays it (V807), and so the Director's own removal that a decision adopted once the Academic Office has reopened the course (V808).

> **Screenshot Required:** Course Registration Correction — `/registration/corrections` — a student's registration with the Remove action and the take-off confirmation.

#### 4.6.6 Summer Semester (office desk)

```text
Academic → Summer Semester → /summer   (academic, registrar, dregistrar, dvc, vc, hod, dean, ict, super)
Students → Summer Semester → /summer   (bursar)
```
**URL** `/summer?view=&session=&…` · **Purpose** Run the Summer Semester: set the period, identify and tell the eligible, verify students' selections, read the roster and the figures, open the examinations (V735, V739 to V756, V779; `docs/summer-semester.md`). · **Who** setters and readers as in §3.58, each reader held to its scope. · **Layout** The session buttons; five views — **Verification** (the default for the offices that verify), **Students** (the default for the readers), **Reports**, **Courses**, **Period and acts**; the server renders only the view asked for. No page heading: the Shell title reads "Summer semester".

| Field | Description | Required | Validation |
|---|---|---|---|
| Period: State, Registration opens, Registration closes, Examinations from, to, Results due | The Summer's window and dates | State; both registration dates to OPEN | Closes on or after opens; exams to on or after from; results due on or after exams to |
| Categories | Three boxes: Final-year, Spillover (writes SPILLOVER and BEYOND_DURATION), Authorised | At least one | |
| Programmes, Levels | Limit the Summer (blank: every programme, every level). A level limit is read against the Summer level | No | |
| Course ceiling and its reason | The most courses a student may hold live in the Summer | No | 1 to 60 or none; a reason of ten characters or more (`SUMMER_CEILING_RANGE`, `SUMMER_REASON`) |
| Verification filters | Faculty, Department, Programme, Level, Status, Evidence, Flag, Basis, Payment, search; "Select all N matching" | No | |
| Reason (Not outstanding, Reject) and Staff note | The reason is shown to the student; the note is not | Reason | Ten characters or more (`SUMMER_REASON`) |
| Ask the student | A question on one selection | Yes | 10 to 500 characters (`SUMMER_NOTE`) |
| Override: Reason | Why the examinations may go ahead with paid courses unverified | Yes | Ten characters or more |
| Roster filters | Faculty, Department, Programme, Level, Category, Payment, Registration, Scope | No | |

| Action | What it does | Endpoint |
|---|---|---|
| Period and acts (opened) | The period, the live count of paid courses not yet verified and the overrides | `GET …/period` |
| Save the period; Course ceiling | Sets the Summer; the ceiling | `PUT /summer/{s}/{y}`; `PUT …/ceiling` |
| Identify the eligible | A tranche of up to 2,000 students; repeated until none is left | `POST …/identify` |
| Authorise / withdraw; Retry | A student by an approved reason; a paid course the registration could not take. A withdrawal takes no course back: the next reconcile flags each selection the authorisation brought in (`EVIDENCE_CHANGED`) and sends one it confirmed back to Pending, for the Office to decide | `POST …/authorise`; `POST /summer/issues/{id}/retry` |
| Tell | A tranche of OPEN, CLOSING or TIMETABLE notices; repeated with `after = next` | `POST …/tell` |
| Reconcile with results | Reads the evidence again, a tranche at a time | `POST …/reconcile` |
| Confirm / Not outstanding / Reject / Reopen | Up to 200 selections a call; refusals listed. Confirm is refused over a pass published after the course was chosen (`SUMMER_PASSED_CONFIRM`) and allowed over a pass the course was chosen over (V799). A decision on a paid course cannot be confirmed, nor reopened (`SUMMER_DECIDED_PAID`) unless the Director of ICT's removal took its entry off, in which case, while the student's pool still holds the course (`SUMMER_NOT_IN_POOL` otherwise), the Reopen goes back to Pending and the student chooses the course again when the registration is open (V808); a course the student chooses again after a decision is Pending, and the Office decides it again where the results do not show a failure of it (V807). The Not outstanding and Reject dialog previews the money held as Summer credit, from the rows ticked (`charge_amount`, `programme_fee_paid`, `courses_standing` of each queue row) | `POST …/selections/decide` |
| Open (drawer), Ask the student | The evidence, the history, the student's other selections; a question; the label *Chosen over a pass* (V799) where the student chose the course with a pass on record | `GET …/selections/{id}`; `POST …/clarify` |
| Open the examinations; Release the score sheets; Override | The examination session; refused while paid courses are unverified. Its session, semester, type and stream cannot be changed on Examination Sessions once it is opened or released (`SUMMER_EXAM_IDENTITY`) | `POST …/exams/{open\|release-sheets}`; `…/override` |
| Export CSV | The queue (with *Chosen over a pass* after *Needs review*, V799: the columns after it move one place to the right), the roster, the report | `GET …/selections/export`, `…/students/export`, `…/report/export` |

**Messages** "SUMMER_VERIFICATION_PENDING: N paid Summer course(s) are not verified yet; a student who sits a course they already passed gets a lower new attempt, and every attempt counts in the CGPA" (hint: "Verify them on the Summer desk, or record why the examinations may go ahead."); "SUMMER_REGISTRATION_OPEN: the Summer registration is still open; a payment after the examinations open would put an unverified course on the score sheets"; "SUMMER_DECIDED_PAID: the course was paid and has been taken off the registration; its fee is a Summer credit for the Bursary"; "SUMMER_HAS_RESULT: a mark is already on record for this course; the Director of ICT requests its removal on Course Registration Correction and the Registrar or Deputy Registrar confirms; then record this decision".

> **Screenshot Required:** Summer Semester — `/summer` — the Verification queue with its bulk bar, and the Period and acts view with the live unverified count.

### 4.7 Undergraduate admissions

#### 4.7.1 Admission settings

```text
Students → Matriculation Management → /matriculation/manage
```
**URL** `/matriculation/manage?session=&fac=&prog=&status=&q=&tab=` · **Purpose** The matriculation exercise faculty by faculty (V267): eligible students by programme, numbers proposed and reserved, reviewed, corrected with a reason, marked ready, issued on confirmation — the number becoming the sign-in username. · **Who** academic, registrar, dregistrar, facultyofficer (menu; the officer bound to their faculty); readers dvc, vc, records, dean, ict, admin, super. · **Layout** PageHead (Matriculation run, Number format, Excel / PDF); scope bar (Academic session, Faculty, Programme, Status, Search + Load Students); tabs Faculty view / All faculties / Batches / Issued / Pending / Conflicts; eight tiles; the batch panel (Generate, Validate, Mark ready, Final review & issue, Cancel, Batch record); programme groups with the student table (Edit / Fix / Drop); modals for the correction, the drop, the cancellation, the final review, the confirmation, the completion and the batch record.

```text
Admissions → Screening Review → /admissions/screening-review
```
**URL** `/admissions/screening-review?session=&state=&fac=&dept=&prog=&q=&from=&to=` · **Purpose** The screening officers' desk (V269): the online screening forms of accepted applicants, counted, filtered and searched on the server; one form in full; the decision. · **Who** academic, registrar (menu); readers dregistrar, records, dean, facultyofficer (own faculty), hod, dvc, vc, ict, admin, super; deciding academic, registrar, dregistrar, super. · **Layout** PageHead (Admissions, Programme Eligibility, Screening policy, Excel / PDF); ten tiles; filter bar; the queue (Review / Open); the review dialog (tracker, on record, the sections, institutions, O'Level declared beside JAMB's, documents, change requests, trail; Approve screening / Unsuccessful / Request correction / Mark in review); the policy dialog.

```text
Admission → Admission Progress → /applicant/admission · Admission → Online Screening → /applicant/clearance
```
**Purpose** The applicant's admission in one place (congratulations, the details, the status and next step, the acceptance entitlement, the tracker) and the online screening form (sections A–C, documents, declaration, the outcome and the change of programme). · **Who** applicant.

```text
Admissions → Admission Settings → /admissions/settings
```
**URL** `/admissions/settings?session=` · **Purpose** The session's admission policy, the load cut-off and the O'Level grading. · **Who** academic (menu; registrar and dregistrar by URL — `SECRETARIAT`); readers add dean, hod, dvc, vc, records, ict, admin, super. · **Layout** Without settings: "No admission settings exist for {session}" with "Begin from {previous}" or a NUC quota box and "Create the {session} settings". With settings: RoleLine; note "in force" or "a DRAFT, and nothing may be admitted under them"; tiles; panels The aggregate score, The four selection criteria, The ratios and the caps, Catchment local governments, NUC approved quota, Faculty UTME:Direct-Entry split, Every programme the University runs (per-row rule modal), Findings, Questions the guidelines raise, Put the {session} settings in force; General UTME cut-off for loading the JAMB lists; O'Level grading for the screening score. Tab **Direct Entry fit** ("Preliminary Fit rules — a guide only", V773, before "Put in force"): note "A preliminary guide for the Admissions Committee" (the fit never changes the rank, the qualified test or the Board's decision, and may be corrected while the settings are in force); panel "The University's default" (Pil "set for {session}", or grey "built-in" when the session states none) with the editor and "Save the default"; panel "Programmes with a rule of their own" (count on the right; table Programme, the rule in words, edit, "Back to the default") and "Give a programme its own rule" (choose a programme without one, then the editor in a wide modal on a copy of the default, the programme's Direct Entry requirement above it). The editor: one card per qualification — 1st Degree (Nigerian or foreign), University Diploma, Higher National Diploma (HND), National Diploma (ND), Nigeria Certificate in Education (NCE), A'Level (GCE, IJMB, JUPEB) —, and under it the words the server returns for the saved rule.

| Field | Description | Required | Validation |
|---|---|---|---|
| UTME / Post-UTME weights | Paragraph 2.6 | Yes | Total 100 (`ADM_WEIGHTS`) |
| NM / SM / ELG / LOCALITY percentages | The four criteria | Yes | Total 100 |
| UTME:DE, Science:Arts ratios; ELG cap; department share | — | Yes | Sums; `ADM_RATIO_PAIR` |
| NUC approved quota; faculty quotas | — | Yes | `nuc_quota > 0`; programme quotas total the NUC quota |
| Catchment local governments | Textarea | No | — |
| Programme rule: Cut-off of its own, Programme quota, requirement texts, Relevant O'Level subjects, Required UTME subjects, Direct Entry subjects, DE passes required, Compulsory-credit exceptions | Syntax "comma = all, '/' = any-one-of, 'N of A/B/C'" | — | Cut-offs 1–400; credits 1–9 |
| Central Admissions Committee minute | Placeholder CAC/2026/07 | To put in force | Zero findings |
| General UTME cut-off | "of 400" | Before a UTME list loads | 0–400 |
| O'Level grading: points per grade A1–F9, subjects counted, one-/two-sitting bonus, Programmes screened by examination | — | — | — |
| Direct Entry fit, a degree / diploma / ND / HND / NCE card (V773) | Disciplines "Any discipline" / "These disciplines" (textarea, one per line or comma-separated, "/" alternatives) / "None"; "Relevant at" and "Partly relevant at" a class "or better", or "Never" (NCE: points 0–15); "Related disciplines" with its two selects; "Any other discipline" Relevant / Partly relevant / Not relevant / Check manually | All six cards, once each | `ADM_DE_FIT_KINDS`, `ADM_DE_FIT_RANGE` (a class the qualification can reach; NCE 0–15), `ADM_DE_FIT_ORDER` (Relevant not below Partly relevant), `ADM_DE_FIT_OTHER`, `ADM_DE_FIT_LIST` (1–60 disciplines of ≤ 120 characters) |
| Direct Entry fit, the A'Level card (V773) | "Subjects counted": "The programme's Direct Entry subjects where set, else any" / "These subjects"; "Relevant: [n] passes at [A–E] or better"; "Partly relevant: [n] passes at [A–E] or better" (no "Never") | Both lines | `ADM_DE_FIT_PASSES` (1–9 passes, A–E); "These subjects" with an empty list `ADM_DE_FIT_LIST` |

| Action | What it does | Endpoint |
|---|---|---|
| Create / Begin from | `PUT …/policy` / `POST …/policy/start-from/{from}` (V773: the Direct Entry fit rules copied too) | admissions |
| Save panels | Policy parts; catchment | `PUT …/policy…`, `PUT …/policy/catchment` |
| Put in force | Freezes weights, ratios, criteria, cut-offs, subject rules | `POST …/policy/in-force` |
| Save the load cut-off | — | `PUT …/load-cutoff` |
| Save O'Level grading | — | `PUT …/olevel-grading` |
| Save the default (Direct Entry fit, V773) | Replaces the University's default rule for every programme (six rows); DRAFT or in force | `GET` / `PUT …/policy/de-fit` |
| Give a programme its own rule / edit (V773) | Replaces the programme's own rule whole (six rows) | `PUT …/policy/programmes/{code}/de-fit` |
| Back to the default (V773) | Confirm; removes the programme's own rule | `PUT …/policy/programmes/{code}/de-fit` `{rows: []}` |

**Messages** "The selection criteria do not total 100%"; "The programme quotas do not total the NUC approved quota"; "The {session} settings are in force under {minute} and are not edited."; "No UTME list can be loaded until this is stated"; (V773) "A rule states each of the six qualifications once: DEGREE, UNIVERSITY_DIPLOMA, HND, ND, NCE, A_LEVEL."; "{qualification}: Relevant cannot start below Partly relevant."; "A'Level: state the passes and the grade for Relevant and for Partly relevant (1–9 passes, A–E); other qualifications take no passes." · **Security** Session defaults to 2026/2027. The Direct Entry fit is saved by `SECRETARIAT` (academic, registrar, dregistrar) only; other readers see the editor disabled. Reasons sent: "Direct Entry Preliminary Fit default saved ({session})", "Direct Entry Preliminary Fit rule saved for {programme} ({session})".

> **Screenshot Required:** Admission settings — `/admissions/settings` — the criteria and ratios panels with the Findings panel.

#### 4.7.2 Upload Applicants and Candidates (CAPS)

```text
Admissions → Upload Applicants and Candidates → /admissions/caps
```
**URL** `/admissions/caps` · **Purpose** Load, commit and withdraw JAMB's UTME and Direct Entry lists. · **Who** academic (menu; registrar by URL — `LOADERS`). · **Layout** Two upload cards UTME (100 Level) and Direct Entry (200 Level) with "Choose the … file…" (.xlsx) and "Use the sample instead"; parsed list with tiles, blocking findings, AliasMapper ("JAMB course names the alias list does not carry"), "Under the cut-off — read, not loaded", the list table; "Load the {kind} list"; "Commit"; "Lists loaded for {session}" (Kind, File, Rows, Downloaded, Loaded, By, State held/committed/withdrawn; Commit, Withdraw); "Does the list reconcile?"; "One course code, two names" (programme edit modal); "Reset the JAMB list for {session}".

| Action | What it does | Endpoint |
|---|---|---|
| Map an alias | JAMB name → programme | `PUT /programmes/{code}/jamb-alias` |
| Load the list | Batch + rows in chunks | `POST /caps-batches`, `…/rows` |
| Commit | Refused while findings stand | `POST /caps-batches/{id}/commit` |
| Withdraw | Modal "Why the list is withdrawn" | `POST /caps-batches/{id}/withdraw` |
| Reset the JAMB list | Double confirm; destructive | `POST …/reset-intake` |

**Messages** "n rows cannot be accepted, so none of the file is written"; "Not a programme the University runs: …"; "the admission list does not reconcile: …"; "a list is withdrawn for a reason, and none was given". · **Security** UTME load disabled until settings are in force; acting office checked in code.

> **Screenshot Required:** CAPS upload — `/admissions/caps` — a parsed list with the alias mapper.

#### 4.7.3 Upload Passport, DOB & O'Level (candidate data)

```text
Admissions → Upload Passport, DOB & O'Level → /admissions/candidate-data
```
**URL** `/admissions/candidate-data` · **Purpose** Record JAMB's passports, dates of birth and O'Level downloads. · **Who** academic (menu); `WRITERS` academic, registrar, dregistrar. · **Layout** Panels for passports (multiple images named by JAMB number; ≤ 64 KB stored as data URL, larger by metadata), date-of-birth file (.xlsx), O'Level file (.xlsx, one row per subject); "As the register stands"; passport gallery with search and programme filter; "Results recorded, and the screening score they carry" with an eye → OlevelView modal (score details to the Academic Office only; the candidate's duplicate findings, V298); the in-file **Duplicate check** note on a chosen O'Level file (two results for one examination, an exam number given to two candidates, results and subjects repeated); **Duplicate O'Level uploads** (V298: four tiles — held, open, same result sent again, decided —, the findings with Keep on record / Use uploaded / Record verification, each with a note; Excel). · **Actions** Record → `POST …/candidate-data {kind, items}` (re-attaches to committed candidates; answers `recorded`, `skipped`, `duplicates`); decide a finding → `POST …/candidate-data/olevel-duplicates/{id}/{KEEP|USE|VERIFIED} {note}`. · **Messages** "Named, not guessed at"; ambiguous dates flagged. · **Security** O'Level score returned only when acting as `academic`.

> **Screenshot Required:** Candidate data — `/admissions/candidate-data` — the three panels and the gallery.

#### 4.7.4 Report on Admissions (the admissions desk)

```text
Admissions → Programme Eligibility → /admissions/eligibility
 → Screening Review → /admissions/screening-review
```
**URL** `/admissions/eligibility?session=` · **Purpose** The automatic admission course suggestion engine's register (V266): every submitted applicant against the session's admission settings — the verdict on the applied programme, the failed requirements, the suggested programmes, the programme-change queue and the reports. · **Who** academic, registrar (menu); readers dregistrar, records, bursar, ict, admin, super, dvc, vc; acting academic, registrar, dregistrar, super. · **Layout** PageHead with Admissions / Admission Settings links, Evaluate the unevaluated, Recalculate all, Excel / PDF; eight tiles; filter bar (Eligibility, Faculty, Department, Programme applied, Recommended programme, Mode, Search); "Applicant eligibility" table (S/N, Applicant, Applied programme, Eligibility, Failed requirements, Suggested programmes, Change, View Matching Details / Recalculate); "Programme change requests" (Approve / Reject / Details); "Reports" (Candidates not eligible, Alternative programme suggestions, Statistics); the details modal (O'Level and UTME on record, check tables, suggested programmes with View Eligibility Details and Request Change, change requests, trail).

```text
Admissions → Programme Changes → /admissions/programme-changes
```
**URL** `/admissions/programme-changes?session=&app=` · **Purpose** The programme change register and the admission correction (V297): every applicant of the session now on a programme other than the one applied for — applied for, now, reason, stage, recommender, approver, admission today, fees — and the correction of an admission found in error after the Board's decision, even after school fees (`?app=` opens the correction on that application, from Programme Eligibility or the screening desk). · **Who** academic, registrar (Admissions menu); dregistrar, super, bursar (Students menu); vc (Academic menu); readers records, ict, admin, dvc; recommending a correction academic, registrar, dregistrar, super; deciding a correction registrar, dregistrar, vc, super (never its recommender). · **Layout** PageHead (session, Correct an admission, Excel / PDF); six tiles (Applicants moved, Before the decision, At screening, Admission corrections, Awaiting a decision, School fees to follow up); "Awaiting a decision" (Review and approve / Approve / Reject); filter bar (Stage, Reason, Faculty now, Programme applied for, Approved from, Approved to, Search); "Applicants moved from the programme they applied for" (S/N, Applicant, Applied for, Now, Reason, Stage, Approved, Admission now, School fees, Details); the Details dialog (both programmes, the reason, the recommendation and the approval, eligibility and override, what a correction did, every change in order); the Correct an admission dialog (find the applicant → the road → the programme, the engine's verdict, the fee position before and after, the courses and letter affected → reason, what was found in error, override reason → Recommend the correction); the decision dialog. · **Messages** `CORRECTION_NOT_NEEDED`, `CORRECTION_TRANSFER`, `CORRECTION_NO_ADMISSION`, `CORRECTION_NOTE_REQUIRED`, `CORRECTION_APPROVER`, `CORRECTION_SAME_OFFICER`, `CORRECTION_STALE`; "A rejection carries its reason."

> **Screenshot Required:** Programme Changes — `/admissions/programme-changes` — the tiles, the queue, the register and the Correct an admission dialog.

```text
Admissions → Report on Admissions / Admissions → /admissions
```
**URL** `/admissions` · **Purpose** The cycle, intake to the register, merit lists, the applicants desk, decisions, the JAMB template and status upload, reconsiderations. · **Who** academic, admin, registrar (menu); readers/OFFICE per §3.17. · **Layout** Tiles Applications / Screened / Offers issued / Accepted; red note "n admitted candidates are not yet on the register" with the intake button; "Programmes — merit lists" with "Record all programmes"; "JAMB reconciliation"; ApplicantsDesk (tiles, "Screening batches" with New batch modal — Batch label, Date, Starts, Ends, Venue, Capacity —, "Seat the submitted", "Hall list", "Release scores"; "Applicants" table with "Release decisions" and an eye → application modal with "CBT score, of 100" and "The Board's decision" — Decision, Basis, Note; "The list that goes back to JAMB" (the list — UTME list or Direct Entry list, V764 — and the programme, or every programme) → "Download for JAMB"; "Direct Entry candidates with qualifications" (V773; right "The Admissions Committee's screening sheet"; a programme search — "{name} · {on the list}", or "Every programme, a workbook each (ZIP)" — and "Download"); "Admission status from JAMB" upload); Reconsiderations (select + "Suggest").

| Action | What it does | Endpoint |
|---|---|---|
| Bring N candidates onto the register | `people.intake` — admission numbers | `POST /api/v1/student/intake/{session}` (`Admissions.tsx:49`) |
| Record all programmes | Merit for every programme with a submitted application, one request a programme, counted off; a programme refused is listed with the rule's words and the others stand (V729) | `GET /merit/programmes`, then `POST /merit/record` for each |
| New batch / Seat the submitted | Legacy screening | `POST …/screening-batches`, `assign_screening` |
| Release scores / Release decisions | Stamps release, notifies | `…/screening-scores/release`, `…/decisions/release` |
| Save CBT score / Save decision | Per application | `PUT …/screening-score`, `PUT …/decision` |
| Download for JAMB | Five-sheet workbook; every programme a workbook each in one ZIP with the session's summary by programme | `GET …/jamb-template?programme=` (UTME list) |
| Download for JAMB, Direct Entry list (V764) | The same five sheets for Direct Entry ("DE ADMISSION TEMPLATE <programme> <session>.xlsx"; every programme with a Direct Entry candidate in "DE ADMISSION TEMPLATES EVERY PROGRAMME <session>.zip", with "DE ADMISSION SUMMARY ALL PROGRAMMES <session>.xlsx" — the summary and Programme_Summary — beside the workbooks): Admission_Summary (Total Applicants on JAMB's Direct Entry list, Registered, Qualified, Non-Qualified, Total Quota, "DE Quota (n%)" — the share the faculty's or session's UTME:DE ratio leaves —, Number On Merit List, the quota distribution over the Direct Entry share, the LGA analysis, the ranking rule), Merit_List (OFFERED), Other_Qualified_Cases (WAITING, or qualified with no decision yet), Non_Qualified_Cases and Ranked_sheet (with DE REMARKS, the reasons); columns SN, RANK, REG_NO, NAME, GENDER, STATE, LGA, ENTRY LEVEL, QUALIFICATION, INSTITUTION, YEAR, SUBJ1–3 and grades, DE POINTS, OTHER QUALIFICATIONS, DE REQUIREMENT, ENG GRADE, MATHS GRADE, SITTINGS, GRADES NOT READ, GENERAL REMARKS. Every registered Direct Entry applicant is a row, ranked (V773) by the score of the qualification that counts — its points as a percentage of its own maximum, every qualification together, highest first, ties by name, a qualification without grades after those with a score, nothing captured last: A'Level, IJMB and JUPEB, the three subjects at A 5, B 4, C 3, D 2, E 1 (A* as A), plus 1 when none is a fail (of 16); a degree, First Class 5, 2nd Class Upper 4, 2nd Class Lower 3, 3rd Class 2, Pass 1 (of 5); HND, Distinction 5, Upper Credit 4, Lower Credit 3, Pass 2 (of 5); ND, Distinction 4, Upper Credit 3, Lower Credit 2, Pass 1 (of 4); University Diploma, Distinction 4, Credit 3, Merit 2, Pass 1 (of 4); NCE, three subjects at Distinction 5, Credit 4, Merit 3, Pass 2 (of 15); the qualification that counts is the candidate's highest score; DE POINTS shows the points with their maximum and the score ("15/16 (93.75%)"), the RANKING note on the summary the same rule; a fail (F, U, O, Fail, Absent) counts nothing; a grade that cannot be read on its own qualification's scale (a letter on an HND, since V773) counts nothing and is named under GRADES NOT READ with its qualification; not qualified: not submitted, the programme not on the University's list, not on JAMB's current Direct Entry list, no settings in force, the programme not admitting, no qualification captured, subjects short of the programme's Direct Entry requirement, the O'Level not uploaded or without a compulsory credit | `GET …/de-template?programme=` |
| Download, Direct Entry candidates with qualifications (V773) | One programme: "DE CANDIDATES {programme} {session}.xlsx"; every programme, three at a time ("Building n of N"): "DE CANDIDATES WITH QUALIFICATIONS EVERY PROGRAMME {session}.zip" with "DE CANDIDATES SUMMARY ALL PROGRAMMES {session}.xlsx" (Programme_Summary: candidates, registered, the four fits, not cleared, Has 5 Credits? = False, O'Level pass / problem / none, a TOTAL row) — the session written with "-" for "/". Everyone on JAMB's live Direct Entry list for the programme, registered or not, ranked by score then name. **DE Candidates**: row 1 the title "JAMB CAPS {session}: Direct Entry Candidates for {PROGRAMME}, with Qualification Details", row 2 the source note, headers in row 4 in three coloured blocks — CAPS (navy): S/N (the candidate's place on JAMB's list, alphabetical), REG NO., Name, State, LGA, Sex, Qualification, Grade, Has 5 Credits?, IsCleared, Status, Age, Age Qualified?, Admission Category, Registered (Yes/No); qualification (dark green): Qualification Type, Discipline / Subject Combination, Grades, Points Obtained, Max Points, Total Weighted Score (two decimals), Class / Points, Institution, Year, Exam / Matric No., Preliminary Fit (filled: Relevant green, Partly relevant amber, Not relevant red, Check manually blue), Reason, Other Notes; O'Level (purple): O'Level Results, O'Level Sittings, one column per subject of the programme's Relevant O'Level subjects (English Language and Mathematics when none are set; a credit green, any other grade — "—" not held, "A/R" — red), Key Credits (of k), O'Level Check (a pass green, a problem amber, none grey). The CAPS values are the upload's where it carried them, else the portal's (IsCleared from the CAPS list, Age from the date-of-birth upload, Has 5 Credits? from the O'Level held, Status from JAMB's admission-status upload or the offer, Admission Category from JAMB's or the decision's basis). **Summary**: total, by qualification type, by preliminary fit, flags (NOT CLEARED in CAPS, Has 5 Credits? = False, Not registered on the portal), the O'Level check outcomes. **Fit Criteria**: the rule in force for the programme in words (its own, or the University's default), the Institution, O'Level, Preliminary Fit and Ranking notes | `GET …/de-candidates/programmes`, `GET …/de-candidates?programme=` |
| Upload JAMB status | `load_jamb_admissions` in chunks | `POST …/jamb-admissions` |
| Suggest | Reconsideration email | `POST …/reconsiderations/suggest` |

**Messages** "The acceptance fee is not set for this session"; "the decision was released on … and stands"; "a compulsory O'Level credit is missing: …". · **Security** Intake runs on ADMITTED as well as ACCEPTED candidates.

> **Screenshot Required:** Report on Admissions — `/admissions` — the cycle tiles and the intake note.

#### 4.7.5 Report on Post-UTME Registration / Admitted List

```text
Admissions → Report on Post-UTME Registration / Admitted List → /admissions/applicants
```
**URL** `/admissions/applicants` · **Purpose** Who on the committed list has registered. · **Who** academic, registrar (menu); `READERS`. · **Layout** Filters Faculty, Programme, Entry mode, "Find an applicant"; tiles On the committed list / Registered for post-UTME / Not yet registered / Showing; "Admitted by programme"; "Applicants" table (first 200). · **Actions** Read-only.

> **Screenshot Required:** Report on Post-UTME Registration — `/admissions/applicants` — tiles and the breakdown.

#### 4.7.6 Merit List

```text
Admissions → Merit List → /admissions/merit
```
**URL** `/admissions/merit` · **Purpose** Rank and record a programme's UTME merit list. · **Who** academic (menu); record academic, registrar. · **Layout** Programme type-ahead; tiles pool/eligible/proposed; table #, Candidate, JAMB, Entry, UTME, Post-UTME, Aggregate, Basis, Eligible (else "No Eng/Maths credit" / "Below cut-off" / "Not scored"), Proposed. · **Actions** Record the merit list → `POST /merit/record` (confirm). · **Security** Direct Entry excluded ("UTME only for now").

> **Screenshot Required:** Merit List — `/admissions/merit` — a ranked table with bases.

#### 4.7.7 Direct Entry Screening

```text
Admissions → Direct Entry Screening → /admissions/de-screening
```
**URL** `/admissions/de-screening` · **Purpose** Capture DE awards — by hand, or (V773) from the CAPS grade windows uploaded in the Direct Entry candidates layout — and judge the subject combination. · **Who** academic (menu); `LOADERS` (academic, registrar) upload and record; the others read "Uploading is the Academic Office's or the Registrar's." · **Layout** Panel "Upload the CAPS grade windows" (V773, above "Choose a programme"): the sub line "A workbook in the layout of the Direct Entry candidates sheet: each row's qualification is recorded for the candidate on JAMB's live Direct Entry list; a qualification typed here by hand is kept unless the file carries the same kind."; a file input (.xlsx); on choosing, the preview — tiles Read, To record, Unchanged, Skipped, With warnings; the parser's problems in a note ("Line n: REG NO. blank; not sent"); a table Line, REG NO., Candidate ("Not on JAMB's list" for a row off it), Programme, Outcome (a Pil: "To record" — "Recorded" once recorded —, "Unchanged", "Skipped", "Repeated", for RECORDED / UNCHANGED / SKIPPED / REPEATED), Problems (each on its own line, ERROR red, WARNING amber) —; "Record {n}" (disabled when nothing would be recorded); the field "Find a candidate on JAMB's Direct Entry list by REG NO." with "Find", which opens the capture form for that candidate, registered or not, whatever programme is chosen. Then the programme type-ahead; table Candidate, JAMB, Level, Subjects, Status (NO_RULE / UNVERIFIED / MET / SHORT); inline form. An uploaded "Not stated in CAPS" or "Not available" award shows with its label and may be removed, not typed.

| Field | Description | Required | Validation |
|---|---|---|---|
| Qualification (basis) | GCE A'Level / IJMB - A'Level / JUPEB - A'Level / Nigeria Certificate in Education (NCE) / National Diploma (ND) / Higher National Diploma (HND) / 1st Degree (Nigeria Universities) / 1st Degree (Other Country Universities) / University Diploma (V773 adds the last three; the select shows the labels) | Yes | — |
| Year awarded, Awarding body / institution | — | No | — |
| Exam / matric no. (V773) | Every qualification | No | ≤ 60 characters |
| Discipline, Class (V773; a degree, University Diploma, ND or HND, in place of the subjects) | Class is free text with the qualification's class names offered ("2nd Class Upper", "Upper Credit", …) | One of the two | `DE_AWARD_EMPTY` "A degree or diploma needs its discipline or its class; an A'Level or NCE at least one subject." |
| Subjects offered (A'Level, IJMB, JUPEB, NCE) | One per line, grade after `=`, `:` or `,`; a subject typed twice is kept once, except on an NCE (a double major counts both) | At least one | `DE_AWARD_EMPTY` |

**The upload (V773)** The file's header row is the first whose column A reads "S/N" and that carries a REG NO. column; the Pharmacy sheet's and the Law sheet's header spellings are both read, and so is the same header spelt another way ("Subject Grades", "Exam/Matric No", "Discipline/Subject Combination"). A sheet whose header row has no Grades column, or no column for the qualification's type, is not read at all — the screen says which column is missing and nothing on record is changed (read as blank, its rows would be recorded over the grades already held). A degree's or a diploma's Grades cell is cut at its first colon ("Law: 2:1" is Law, 2:1); a cell that holds the class alone is the class, never the discipline. Each row is matched by REG NO. to the candidate on JAMB's live Direct Entry list of the session; the programme is the CAPS row's. The preview records nothing. ERRORs skip a row: "Not on JAMB's live Direct Entry list for {session}"; "On JAMB's list for {session} as {entry mode}, not Direct Entry"; "Qualification type not read: {type}"; "REG NO. on lines {a, b…} with different details; none of them recorded". WARNINGs record it: "On JAMB's list under {name} ({code}), not {chosen programme}"; "Grade not read: {subject} {grade}"; "Class not read: {class}"; "Discipline not given"; "Class not given"; "{subject} named twice; the first recorded" (not on an NCE); "Qualification type blank in CAPS (recorded as Not stated)"; "Grade window empty in CAPS (recorded as Not available)"; "Repeated row: recorded once"; the parser's notes ("{header} not read: {value}", "More than one discipline in Grades; the first recorded"). Recording replaces the candidate's qualification of the same type, whoever recorded it, removes an earlier upload's of another type and keeps one typed by hand of another type; the CAPS values the file carries (Qualification, Grade, Has 5 Credits?, IsCleared, Status, Age, Age Qualified?, Admission Category) are kept for the Direct Entry candidates workbook. The same file twice changes nothing ("0 recorded, n unchanged, …"). A file of more than 2,000 candidates' rows is refused in the browser ("The file holds {n} candidates' rows; one upload takes at most 2,000." — "Split it by programme and upload each part."); a person who holds the Academic Office or the Registrar's while acting as another office is refused on recording (422 `ADM_DE_UPLOAD_OFFICE`). The portal's own download has the same layout and can be read back, but it is not CAPS's file: each row would record the qualification the sheet shows (the one that counts) as the upload's, removing the candidate's other uploaded qualification, and would keep the CAPS columns as the sheet printed them — where the portal had filled them from its own records (the age, the status, Has 5 Credits?, IsCleared) they would no longer follow those records; a "Not recorded" row is skipped. Upload the grade windows from CAPS, not the download.

**Actions** Save/Update the record → `POST /de-awards`; Remove → `DELETE /de-awards/{id}`; preview an upload → `POST …/de-candidates/upload/preview` (reason "Preview of a Direct Entry qualification upload"); Record {n} → `POST …/de-candidates/upload` (reason "Direct Entry qualifications uploaded from {filename} ({n} rows)"; toast "{recorded} recorded, {unchanged} unchanged, {skipped} skipped"); Find → `GET …/de-candidates/lookup?regNo=` (404 "a Direct Entry candidate on JAMB's list with REG NO. …").

> **Screenshot Required:** Direct Entry Screening — `/admissions/de-screening` — a row with the inline form open.

#### 4.7.8 Upload PUTME Score / Post-UTME Scores

```text
Admissions → Upload PUTME Score / Post-UTME Scores → /admissions/scores
```
**URL** `/admissions/scores` · **Purpose** Bulk Post-UTME scores, zeroing, release, clearing. · **Who** academic, admin, ict (menu); `SCORE_UPLOADERS`; release `OFFICE`. · **Layout** "Programmes whose Post-UTME scores must be uploaded" (Registered/Scored/Released/Awaiting/Status; "Download all awaiting", "Score remaining as zero"); "Post-UTME scores" textarea/CSV (`key, score`; "Download template", "Load a CSV", "Upload n scores"; reconciliation table No applicant match / Score already released / Score out of 0–100); "Release the scores"; "Clear uploaded Post-UTME scores" (programme + type `CLEAR SCORES`). · **Actions** `POST …/screening-scores/upload`, `…/zero-missing`, `…/release`, `…/clear`. · **Messages** "Type CLEAR SCORES to confirm…"; `APP_SCORE_LOCKED`.

> **Screenshot Required:** Upload PUTME Score — `/admissions/scores` — the reconciliation table after an upload.

#### 4.7.9 Compute PUTME Score (computed Post-UTME)

```text
Admissions → Compute PUTME Score → /admissions/computed-screening
```
**URL** `/admissions/computed-screening` · **Purpose** Non-index programmes and Direct Entry scored from O'Level + UTME. · **Who** academic (menu); `/post-utme-computed` academic, super; from-olevel academic, super, ict, admin, registrar, dregistrar. · **Layout** Table Candidate, JAMB, Programme, Mode, O'Level, UTME, Computed, Basis; "Enter O'Level as Post-UTME score"; "Download Excel", "Print / PDF"; audit table "Why a programme appears here — or does not". · **Actions** `POST …/screening-scores/from-olevel`; exports (serial CPU, branded).

> **Screenshot Required:** Compute PUTME Score — `/admissions/computed-screening` — the computed table.

#### 4.7.10 Screening Register, Screened pool, Hall list

```text
Admissions → Screening Register → /admissions/screening ; (from /admissions) → /admissions/screened ; (from a batch) → /admissions/screening/{batch}
```
**URLs** `/admissions/screening`, `/admissions/screened`, `/admissions/screening/{batch}` · **Purpose** Every submitted candidate with UTME, O'Level /100, Post-UTME, screening score and source; the per-faculty/course screened summary with drill-down; a legacy batch's hall list with photographs. · **Who** academic (menu); `READERS`. · **Layout** Register table with a "Non-index Post-UTME scores" CSV; Screened summary (Applied, Screened, Quota, Cut-off) and detail (RegNo, Name, Sex, State, UTME, Meets cut-off, O'Level uploaded, points, Compulsory (Eng & Maths)); hall list in seat order with "Print the hall list". · **Exports** Excel/print of summary, detail and "O'Level screening — all programmes".

> **Screenshot Required:** Screened pool — `/admissions/screened` — the summary with a programme expanded.

#### 4.7.11 Migrate Old-Portal Applicants

```text
Admissions → Migrate Old-Portal Applicants → /admissions/migrate
```
**URL** `/admissions/migrate` · **Purpose** Import old-portal applicants as fee-confirmed, submitted applications, with their email and phone number (V296). · **Who** academic (menu); `IMPORTERS`. · **Layout** Requires the applicant fee to be stated; "Contacts of the migrated applicants" (migrated / with an email / with a phone / without either, and **Download the applicants still without an email or phone** in the template's shape); "Re-run the migration from scratch"; **Download the template** (JAMB Number, Email, Phone Number) and the .xlsx/.csv chooser; tiles Rows read / With a usable email / With a usable phone / Receipt amount, a warning when the file has no Email or Phone column or an email on several rows, the first rows with each cell as read (the first usable email; the first Nigerian mobile number, 0803…, 803…, +234 803…); "Import n applicants" in parallel chunks then `link-held`; result tiles Imported / Contacts updated / Already on record / Still on a placeholder / Not imported; "Download them" (the contacts not used, with why) and "rows not imported". · **Actions** `POST …/import-applicants`, `GET …/import-applicants/contacts`, `…/link-held`, `…/reset-migrated`. · **Security** Accounts are created with the `SET_ON_FIRST_LOGIN` sentinel (JAMB number as first password); an applicant already migrated takes the file's contacts, an account the applicant opened keeps its own; an email stays on one account.

> **Screenshot Required:** Migrate Old-Portal Applicants — `/admissions/migrate` — result tiles.

#### 4.7.12 Post-UTME CBT Schedule (dashboard)

```text
Admissions/Academic → Post-UTME CBT Schedule → /admissions/putme
```
**URL** `/admissions/putme?session=` · **Purpose** The examination event: generate, validate, publish, monitor. · **Who** academic, registrar, ict, admin, records, dregistrar, super (menu); `READERS`; `OFFICE` for acts. · **Layout** Session select; buttons Setup, Candidates, Check-in Desk; exam note with state pill; tiles; Validation report; "Where the candidates stand"; by faculty / day / centre / programme; Batches table (S/N, Batch, Day, Time, Centre · room, Capacity, Assigned, Checked in, State) with Excel/print. · **Actions** Generate Batches / Generate again → `POST …/putme/generate`; Publish and notify → `…/publish`; Reopen for scheduling / Mark completed → `…/exam/state` (modal with "Note for the record"). · **Messages** "No programme is named as screened by examination this session, so nobody is eligible"; "the schedule cannot be published: {errors}"; "nothing to publish: generate the batches first".

> **Screenshot Required:** Post-UTME CBT Schedule — `/admissions/putme` — the validation report and batches table.

#### 4.7.13 Examination setup (CBT)

```text
/admissions/putme → Setup → /admissions/putme/setup
```
**URL** `/admissions/putme/setup` · **Purpose** The exam, centres, rooms, workstations, days, slots, places. · **Who** `OFFICE`.

| Field | Description | Required | Validation |
|---|---|---|---|
| Name | The examination | Yes | Unique per session |
| First day, Last day | — | Yes | `ck_pe_dates` |
| Report before (minutes), Sitting (minutes), Buffer between batches | Defaults 30 / 120 / 30 | Yes | 0–240; 10–600 |
| Registration deadline | Stored, not read | No | — |
| Batching strategy | PROGRAMME / DEPARTMENT / FACULTY / ALPHABETICAL / APPLICATION_NO / BALANCED | Yes | — |
| Keep a programme together | Stored, not read | No | — |
| Enquiries contact, Examination instructions, Venue instructions | Text | No | — |
| Centre: Code, Name, Location, Address, Contact person, Contact phone or email, State | — | Code, Name | Code `^[A-Z0-9-]{2,12}$` |
| Room: Code, Name, Capacity, Workstations, State | Workstations numbered on save | Code, Capacity | 1–2000; workstations ≤ capacity |
| Days; Slots (Code, From, To) | Auto-suggest from duration + buffer | — | "Slot X ends before it starts." |

**Actions** Create/Save the examination → `PUT …/putme/exam`; Add a centre / rooms / workstation toggles → `PUT …/workstations/{id}`; days and slots add/remove. · **Messages** "Places cannot be changed under a published schedule".

> **Screenshot Required:** Examination setup — `/admissions/putme/setup` — the examination form and the Places table.

#### 4.7.14 Candidates (CBT)

```text
/admissions/putme → Candidates → /admissions/putme/candidates
```
**URL** `/admissions/putme/candidates` · **Purpose** Every candidate's standing, moves, unscheduling, review confirmation, trail. · **Who** `READERS`; acts `OFFICE`. · **Layout** Filters Standing (Everyone / Eligible / Ready, not seated / Scheduled / each status), Faculty, Department, Programme, Batch, Centre, Search; paged table with checkboxes; Excel/PDF. · **Actions** Move n to a batch (Batch, Reason) → `POST …/putme/move`; Unschedule n (Reason) → `…/unschedule`; Confirm (schedule review) → `…/confirm-schedule`; Trail modal. · **Messages** "a move carries its reason"; "ROOM CAPACITY EXCEEDED: batch B is full (n of n)"; "the candidate is not eligible for seating: {why}".

> **Screenshot Required:** Candidates — `/admissions/putme/candidates` — the filter bar and a selection with "Move n to a batch".

#### 4.7.15 A batch (CBT)

```text
/admissions/putme → Batches → /admissions/putme/batches/{id}
```
**URL** `/admissions/putme/batches/{id}` · **Purpose** One batch's seats, attendance sheet, marking. · **Who** `READERS`; acts `OFFICE`, marking `DOOR`. · **Layout** Header with state pill; buttons Move n to another batch, Postpone, Cancel batch (Reason), Attendance sheet (Excel), Print attendance sheet, Check-in desk; seats table with photograph, attendance, examination status, signature line, Mark (Attendance, Examination, Remarks "Required for a disqualification"). · **Actions** `POST …/batches/{id}/state`; `POST …/putme/attendance`. · **Messages** "Candidates are not told and see no slip until the schedule is published"; "say why the batch is postponed".

> **Screenshot Required:** Batch — `/admissions/putme/batches/{id}` — seats with photographs.

#### 4.7.16 Check-in desk (CBT)

```text
/admissions/putme → Check-in Desk → /admissions/putme/checkin
```
**URL** `/admissions/putme/checkin` · **Purpose** Check candidates in by scanning the slip's QR. · **Who** `DOOR` academic, registrar, dregistrar, records, ict, super. · **Layout** One autofocused box "Slip QR, application number or JAMB number"; Find; record card; verdicts "Not seated in any batch", "Seated on {day}, not today", "Already checked in at … A second arrival on this slip is an impersonation", "Disqualified", or green "Seated today · batch B, seat NNN" with Check in; then Seated, started / Completed / Absent / Disqualify; "Sitting today" list. · **Actions** `GET …/putme/lookup?key=`; `POST …/putme/checkin`; `POST …/putme/attendance`. · **Messages** "batch B is draft; check-in is at a published batch".

> **Screenshot Required:** Check-in desk — `/admissions/putme/checkin` — a green "Seated today" verdict.

### 4.8 Applicant portal

#### 4.8.1 Post UTME Registration

```text
/login → Post UTME Registration → /apply
```
**URL** `/apply?session=` · **Purpose** Create the application account from the JAMB number. · **Who** Public. · **Layout** Two-column login card headed "Post UTME Registration".

| Field | Description | Required | Validation |
|---|---|---|---|
| JAMB registration number | Placeholder `202699176777GF`, max 15 | Yes | `^\d{12}[A-Z]{2,3}$`; lookup on each keystroke |
| Surname and other names / Programme you chose | Read-only from CAPS | — | — |
| Email address | "Did you mean gmail.com?" hint | Yes | Email regex |
| Phone number | 0803…, +234 803… or 803… | Yes | 11 digits from 0 |
| Choose a password / Confirm password | Show/hide | Yes | ≥ 8; match |

| Action | What it does | Endpoint |
|---|---|---|
| (typing) | Lookup states nolist / none / found / registered / closed | `POST /api/v1/applicant/lookup` |
| Continue | Creates the account and signs in | `POST /api/auth/applicant/register` |

**Messages** "Nobody can be verified yet, and so nobody is let through"; "That number is not on the list JAMB sent the University"; "The University is not admitting into {programme} this session"; "An application account already exists for this number". · **Security** Public; no rate limit.

> **Screenshot Required:** Post UTME Registration — `/apply` — the found state with the read-only name and programme.

#### 4.8.2 Overview (applicant dashboard)

```text
My application → Overview → /applicant
```
**URL** `/applicant` · **Purpose** Stage rail and everything at a glance. · **Who** applicant. · **Layout** Passport card; tiles Application number / Programme applied for / UTME score / Entry / Stage n of 10, and **Post-UTME score** with the note "Your screening result" (*See your full result*) only once the admission is decided and a score of the examination is released (V617: nothing of a score before the decision); "what next" note with a button; the ten-step "Your application" rail; "Dates that matter"; "Notices sent to you". · **Actions** Links; PayByCard when a reference is open. 

> **Screenshot Required:** Applicant Overview — `/applicant` — the stage rail.

#### 4.8.3 Application Form

```text
My application → Application Form → /applicant/apply
```
**URL** `/applicant/apply` · **Purpose** Biodata (from JAMB), next of kin, O'Level as sent, review and submit. · **Who** applicant. · **Layout** Fee not confirmed: "The form opens when your application fee is confirmed"; fee confirmed, form not submitted: pills 1 Biodata · 2 O'Level · 3 Review; submitted: "Your application was submitted on …", "What you submitted", "Print / Download (PDF)". V806: read from the application's own fee and submission, not from the stage, which a released decision leads (stage 5 and beyond says nothing of either), so an applicant admitted before they paid or submitted still finds the form after the decision.

| Field | Description | Required | Validation |
|---|---|---|---|
| Next of kin — name and phone | Saved on blur | Yes | Non-blank ("the next of kin is not given") |
| Declaration | "I declare that the particulars I have given are true…" | Yes | Ticked |

**Actions** Save and come back later; Submit application → `POST /me/submit {declaration:true}`; PDF → `/applicant/apply/pdf`. · **Security** No document upload control exists on this screen.

> **Screenshot Required:** Application Form — `/applicant/apply` — the Review and submit step.

#### 4.8.4 Application Fee

```text
My application → Application Fee → /applicant/fee
```
**URL** `/applicant/fee?paid=` · **Purpose** Generate and pay the application reference. · **Who** applicant. · **Layout** "Application and screening fee" table (Post-UTME screening fee + Portal and payment charge = Total payable); "Your payment reference" (`MOAUM-APP-…`, 24 h); "How you can pay"; after confirmation "Payment confirmed — ₦… received" and a Receipt panel. · **Actions** Generate a reference → `POST /me/fee-references {kind:"APPLICATION"}`; Pay ₦… by card or USSD (PayByCard) — or Quickteller, which shows *Continue to Quickteller* (the University's biller page in a new tab, `cid` = the reference, and the amount) and "I've paid — check now" → `GET /payments/state`. · **Messages** "the application fee is already confirmed"; "Not confirmed yet" after Quickteller; "Pay on Quickteller is not offered for this payment."

> **Screenshot Required:** Application Fee — `/applicant/fee` — an open reference with the pay button.

#### 4.8.5 Screening Slip

```text
Screening → Screening Slip → /applicant/screening
```
**URL** `/applicant/screening` · **Purpose** The slip once the batch is published. · **Who** applicant. · **Layout** "Your examination schedule has not been published yet" or the slip (report time = batch start − check-in minutes; attendance pill; QR to `/verify/putme/{token}`; Batch, Date, Report by, Examination time, Centre, Room, Seat, Workstation, Bring; instructions). · **Actions** Download slip (PDF) → `/applicant/screening/slip` (409 "No examination slip yet" before scheduling); See your screening result (once the admission is decided). · **Messages** "Your batch has been postponed/cancelled".

> **Screenshot Required:** Screening Slip — `/applicant/screening` — the slip with the QR.

#### 4.8.6 Screening Result

```text
Screening → Screening Result → /applicant/score
```
**URL** `/applicant/score` · **Purpose** UTME, Post-UTME and aggregate against the cut-off. · **Who** applicant. · **Layout** Held until the admission is decided (21 Oct 2026): the menu item appears only with a decision the applicant may read, and the page says "Your screening result is shown once your admission is decided" with Admission status (the Overview shows no score before then either, V617); the API gives the cut-off and the merit position only then. Once decided: before release — and always, for a programme screened without the examination (V610) — "Scores are released when every batch has been screened"; after: tiles UTME (of 400, scaled), Post-UTME screening (source CBT / EXAM / OLEVEL / NONE), Aggregate, Departmental cut-off; "How your aggregate was calculated"; "Where you stand"; "If you think this score is wrong". · **Actions** None.

> **Screenshot Required:** Screening Result — `/applicant/score` — the four tiles and the calculation panel.

#### 4.8.7 Admission Status

```text
Admission → Admission Status → /applicant/status
```
**URL** `/applicant/status` · **Purpose** Admission Status Checking (V295): the applicant's admission status, checked while the Director of ICT has checking open, whatever the decision. · **Who** applicant with a valid Post-UTME application (fee confirmed and submitted, or — V806 — the decision released). · **Layout** Until an offer is read: "Admission Status Checking is for completed Post-UTME applications" (the missing step as a button; not shown once the decision is released) / a note "Your Post-UTME application fee is not paid" or "… form is not submitted" with its button, above the states below, for an applicant admitted before the application was complete (V806) / "Admission Status Checking is currently closed" (the opening date when scheduled; the fee paid, if paid; the last check) / "Admission Status Checking is open" with the admission checking fee, **Pay now** and the reference with PayByCard / the result of the check made on opening — "Admission pending", "Waiting list" or "Not admitted" with **Check again** and *Your checks* — or "Congratulations! You have been offered admission" → **Continue to acceptance**; below, the rail and "What your status can be". Once the offer is read: the green "Offer of provisional admission" card with its acceptance state. The Overview always carries an **Admission status** section (not available yet / closed / open · fee not paid → Pay now / open · ready to check → Check status). · **Actions** Pay now (`POST /applicant/me/fee-references {kind: CHECKING}`), the check (`POST /applicant/me/admission/checked`, made on opening and by Check again), Accept your offer (→ `/applicant/accept`, which says "Check your admission status first" until the offer is read); Print Offer Letter → `/applicant/status/letter` (after acceptance; 409 "No offer to print" / "Accept your offer first").

> **Screenshot Required:** Admission Status — `/applicant/status` — the offer card.

#### 4.8.8 Accept Your Offer

```text
Admission → Accept Your Offer → /applicant/accept
```
**URL** `/applicant/accept?paid=` · **Purpose** Sign the undertaking and pay the acceptance fee, or decline. · **Who** applicant. · **Layout** "To accept, you must do both" table; Undertaking text with checkbox "I have read the undertaking and I accept it."; PayByCard when a reference is open; after both: "Offer accepted — ₦… received" and a Receipt ("Non-refundable: Yes"). · **Actions** Sign the undertaking → `POST /me/accept {undertaking:true}`; Generate a reference for ₦… → `POST /me/fee-references {kind:"ACCEPTANCE"}`; Decline this offer (confirm "Decline this offer? Your place may then be given to someone else, and a decline is reversed only while it has not been.") → `POST /me/decline`. · **Messages** "there is no offer to accept"; "this offer was declined on …".

> **Screenshot Required:** Accept Your Offer — `/applicant/accept` — the undertaking and the two requirements.

#### 4.8.9 Document Clearance

```text
Admission → Document Clearance → /applicant/clearance
```
**URL** `/applicant/clearance` · **Purpose** The six originals the Registry verifies in person. · **Who** applicant (read). · **Layout** "Clearance opens when you have accepted your offer"; six-row Documents table (O'Level certificate or statement of result, Birth certificate or declaration of age, Local government identification, JAMB admission letter, Medical fitness certificate, Passport photographs (six copies)) each Not presented / Verified / Query; "n of 6 verified"; "You are cleared" with "What happens next"; "Nothing is paid at clearance, to anyone." · **Actions** None (the Registry's recording endpoint has no screen — stage 7 is unreachable from the UI).

> **Screenshot Required:** Document Clearance — `/applicant/clearance` — the six-row table.

#### 4.8.10 Matriculation (applicant)

```text
Admission → Matriculation → /applicant/matric
```
**URL** `/applicant/matric` · **Purpose** Registration-before-matriculation explained; the admission number; later the matric number. · **Who** applicant. · **Layout** "What you carry now" (admission number or "Not issued yet."); "What you will be issued" (format table — shows the pre-V263 `MOAUM / dept / YY / NNNN` description); step list; once issued "Matriculation number issued" and "Your application account is now your student account". · **Actions** None.

> **Screenshot Required:** Matriculation (applicant) — `/applicant/matric` — "What you carry now".

### 4.9 Postgraduate School

#### 4.9.1 Apply for a postgraduate programme

```text
/login → Postgraduate application → /pg/apply
```
**URL** `/pg/apply` · **Purpose** Public three-step application; status check. · **Who** Public. · **Layout** Branded login-style frame; wizard 1 Programme (searchable combobox grouped by faculty), 2 Your details, 3 Account; "Check your application" card.

| Field | Description | Required | Validation |
|---|---|---|---|
| Programme | From `/api/v1/pg/programmes`; research hint | Yes | POST GRADUATE |
| Surname, Other names, Sex, Date of birth, State of origin → Local government, Email, Phone | Phone placeholder `08030000000` | Surname, Other names, Email | Surname ≤ 80; email ≤ 160 |
| Password / Confirm password | "At least six characters" | Yes | 6–100; match |
| Proposed topic / Summary of the proposed research | Research programmes only | No | — |
| Application number + Email (status check) | — | Yes | Both needed |

| Action | What it does | Endpoint |
|---|---|---|
| Create account & continue | `PG/YY/NNNNNN` + application-fee reference; "Sign in to pay and continue application" | `POST /api/v1/pg/apply` |
| Check | State label with the decision mask | `GET /api/v1/pg/status` |

**Messages** "Choose a programme to continue."; "An application already exists for this email."; "No application matches that number and email."

> **Screenshot Required:** Apply for a postgraduate programme — `/pg/apply` — step 1 with the programme picker.

#### 4.9.2 Your postgraduate application (portal)

```text
My application → Dashboard → /pg/portal
```
**URL** `/pg/portal?paid=` · **Purpose** Pay, complete the record, read the decision, accept, download the offer. · **Who** applicant (PG). · **Layout** Header note with state; tiles Programme / Application fee / Documents n/7 / Stage; decision gate panels (checking fee, acceptance fee, offer PDF, not offered); "Application fee" with PayByCard; Application and Bio-data grids; Progress (seven steps); "Complete your application" stepper (Academic record, Referees, Documents, Passport); "Application summary"; "A note from the School"; "You are now a student of the University"; History.

| Field | Description | Required | Validation |
|---|---|---|---|
| First degree: Institution, Degree / award, Field of study, Class of degree, CGPA, Year awarded | — | — | — |
| Other qualifications rows: kind, Institution, Award, Field, Class, CGPA, Year | MASTERS/PGD/HND/ND/NCE/PHD/OTHER | — | — |
| Referees: name, Email, Phone number, Institution, Position | ≤ 5; sent a private link | Email for a request | — |
| Documents | One PDF per kind (7 kinds; Higher degree certificate multiple) | — | PDF ≤ 8 MB |
| Passport | JPEG/PNG | — | ≤ 4 MB |

| Action | What it does | Endpoint |
|---|---|---|
| Pay / I've paid — check now | Fee reference of the current step | `POST /pg/fee-reference?kind=`, `/payments/verify` |
| Save academic record / qualifications / referees / documents / passport | Stepper writes | `POST /pg/first-degree`, `/qualifications`, `/referees`, `/documents` (+ `DELETE`), `/passport` |
| Download / print summary (PDF); Email me the summary | — | `/pg/summary/pdf`; `POST /pg/email-summary` |
| Download / print offer of admission (PDF) | After the acceptance fee | `/pg/offer/pdf` |

**Messages** "Pay the application fee first"; "The application fee could not be prepared"; "Confirming your payment…"; "Offer letter not available yet". · **Security** The offer's QR encodes text only (no verifier).

> **Screenshot Required:** Your postgraduate application — `/pg/portal` — tiles and the stepper.

#### 4.9.3 Referee form

```text
(emailed link) → /pg/referee/{token}
```
**URL** `/pg/referee/{token}` · **Purpose** A referee's attestation, once. · **Who** Public with a token. · **Fields** Relationship to the applicant*, How long have you known the applicant?*, Academic attestation* (≤ 4000), Recommendation, Your recommendation* (I recommend / with reservation / do not recommend). · **Actions** Submit reference → `POST /api/v1/pg/referee/{token}`. · **Messages** "Once submitted, a reference cannot be changed."; "Thank you — your reference has been received"; "This reference link is not valid."; "This reference has already been submitted."

> **Screenshot Required:** Referee form — `/pg/referee/{token}` — the form header naming the applicant.

#### 4.9.4 PG admissions desk

```text
Admissions → Admissions / PG Admissions / Postgraduate Admissions → /admissions/postgraduate
```
**URL** `/admissions/postgraduate?session=` · **Purpose** Applications by stage; department, faculty and School decisions; acceptance; admit. · **Who** pgschool, pgsecretary, hod, dean, academic (menu); `READERS`; decision guards per §3.19; HOD/Dean bound. · **Layout** Info note; Session select; six tiles; table (S/N, Applicant + number, Programme, Level, First degree, Stage, Details) with "Download Excel"; DetailPanel (passport, Bio-data, Institutions attended, Research proposal, Referees, Documents with "View all as one PDF" / "Download" and per-document "View PDF", desk notes, "A note for the decision (optional)", action buttons, History).

| Action | What it does | Endpoint |
|---|---|---|
| Department: recommend / Decline | SUBMITTED → DEPT_RECOMMENDED / DEPT_DECLINED | `POST /pg/applications/{id}/dept-decision` |
| Faculty: recommend / Decline | → FAC_RECOMMENDED / FAC_DECLINED | `…/faculty-decision` |
| Offer a place / Refuse | → OFFERED / NOT_OFFERED (emails the applicant) | `…/spgs-decision` |
| Record acceptance | → ACCEPTED | `…/accept` |
| Admit onto the register | → ADMITTED; student row and account | `…/admit` |

**Messages** "No postgraduate application has been submitted for {session} yet."; "This application is for another department's programme; …"; toast e.g. "Offered {name} a place on {programme}". · **Export** "Postgraduate applications" (serial PGAPP, S/N first).

> **Screenshot Required:** PG admissions desk — `/admissions/postgraduate` — the tiles and a DetailPanel with decision buttons.

#### 4.9.5 Postgraduate calendar

```text
Academic → Calendar → /admissions/postgraduate/calendar
```
**URL** `/admissions/postgraduate/calendar` · **Purpose** The School's sessions and semester windows. · **Who** pgschool, pgsecretary. · **Layout** Tiles Current session / Current semester / Sessions on record; Sessions table (Edit, Make current); Setup new session modal (Session, Semesters 2 or 3, Opens, Closes, State, Note); "Semesters — {session}" with Set/Edit windows (Registration opens/closes, Lectures from/to, Exams from/to, Results due, State). · **Actions** `PUT /pg/calendar/sessions/{s}/{y}`, `POST …/make-current`, `PUT …/semesters/{n}`. · **Messages** "The session name reads like 2026/2027."; "No sessions yet. Set one up to start the PG calendar." · **Note** Windows are informational; nothing enforces them.

> **Screenshot Required:** Postgraduate calendar — `/admissions/postgraduate/calendar` — the sessions table.

#### 4.9.6 Courses (PG catalogue)

```text
Academic → Courses → /admissions/postgraduate/courses
```
**URL** `/admissions/postgraduate/courses` · **Purpose** The School's course catalogue per programme. · **Who** pgschool, pgsecretary (menu); `DESK` hod, academic, pgschool, pgsecretary, super. · **Layout** Programme select; "Upload the course catalogue" (Download template; Upload courses (.xlsx / .csv)); "All postgraduate courses" or the programme's "Courses" (Code, Title, Units, Type, Semester, Status); "Add a course" (Course code, Title, Units, Type Core/Elective/Research/Deficiency, Semester First/Second). · **Actions** `POST /pg/coursework/courses/import`; `POST /pg/coursework/courses`. · **Messages** "{n} courses added, {m} updated · {k} rows had a programme that did not match one on record · {s} skipped."; "The file needs Programme, Course Code and Title columns."

> **Screenshot Required:** Courses — `/admissions/postgraduate/courses` — a programme's course list and the add form.

#### 4.9.7 Course Results (PG)

```text
Academic → Course Results → /admissions/postgraduate/results
```
**URL** `/admissions/postgraduate/results` · **Purpose** Endorse registrations and record CA/exam marks. · **Who** pgschool, pgsecretary (menu); `DESK`. · **Layout** Session text box, Semester, Programme filter; table Student, Programme, Mode, Courses, GPA, Status, Open; detail with "Endorse registration" and per-course CA / Exam inputs with Save (Total and Grade computed). · **Actions** `POST /pg/coursework/registrations/{id}/endorse`; `POST /pg/coursework/score`. · **Messages** "No registration for this session and semester."

> **Screenshot Required:** Course Results — `/admissions/postgraduate/results` — a registration opened with marks.

#### 4.9.8 PG Students register

```text
Students → PG Students → /admissions/postgraduate/students
```
**URL** `/admissions/postgraduate/students` · **Purpose** Every postgraduate with CGPA, standing and research stage; status changes. · **Who** pgschool, pgsecretary (menu); admissions READERS; status SPGS. · **Layout** Clickable tiles PG students / PGD / Master's / Doctoral / On probation; selects Programme, Level, Gender, Entry session, Standing; table Student, Programme, Level, Sex, Status (+ FT/PT), CGPA, Standing, Research stage; editors get an "Action…" select (Defer, Withdraw, Reinstate, Readmit) prompting for the instrument. · **Actions** `POST /pg/students/{id}/status`. 

> **Screenshot Required:** PG Students — `/admissions/postgraduate/students` — tiles and the register.

#### 4.9.9 Research Desk / Research Seminars / Examination Panels

```text
Academic → Research Desk → /admissions/postgraduate/research ; Research Seminars → ?stage=PROPOSAL_APPROVED ; Examination Panels / Panels & Viva → ?stage=DRAFT_SUBMITTED
```
**URL** `/admissions/postgraduate/research?stage=` · **Purpose** The research pipeline and every act on a candidate's record. · **Who** pgschool, pgsecretary (menu); `SCHOOL`. · **Layout** Count tiles; "Research pipeline" table (Candidate, Programme, Kind, Stage, Supervisors, Updated) with a stage select; detail panel: milestone key-values; Supervisors (inline add: name, role First/Second/Co, external); Panel of examiners (inline add with roles); Advance buttons (Record proposal submitted, Approve proposal, Record seminar (+PGSR), Register title (+Originality %), Constitute panel, Record draft submission, Record viva (+Score %, outcome), Corrections required (+due date) / Record final submission, Clear for binding, Recommend to Senate, Record Senate award); Withdraw candidate; "Documents submitted by the candidate" with Accept / Return; Milestones. · **Actions** `POST /pg/research/{id}/supervisor`, `/panel-member`, `/action`, `/documents/{docId}/review`. · **Messages** "Not constituted yet — six for a Master's, seven for a PhD (Policy 24.3)"; "This record is at 'x'; y follows 'z'."; this desk's own award button always fails with `PG_AWARD_MINUTE`.

> **Screenshot Required:** Research Desk — `/admissions/postgraduate/research` — a candidate's detail with the Advance buttons.

#### 4.9.10 School Board

```text
Academic → School Board → /admissions/postgraduate/board
```
**URL** `/admissions/postgraduate/board` · **Purpose** Recommend cleared candidates and record Senate's award. · **Who** pgschool (menu); `SCHOOL`. · **Layout** Tiles Awaiting the Board / With Senate / Awarded; Cleared → Recommend; Recommended → "Senate minute" field + Record Award; "Awarded this session" (every AWARDED row). · **Actions** `POST /pg/research/{id}/action` (RECOMMEND; AWARD with `senateMinute`). · **Messages** "an award is recorded on a Senate minute, and none was cited"; "an award is recorded for a matriculated student; % has no matriculation number".

> **Screenshot Required:** School Board — `/admissions/postgraduate/board` — the Recommended list with the minute field.

#### 4.9.11 Thesis clearance, Registration & matriculation, Course examinations, Results to Senate

```text
Academic → Thesis Clearance → /admissions/postgraduate/clearance ; Registration → /registration ; Course Examinations → /examinations ; Results to Senate → /senate
```
**URLs** `/admissions/postgraduate/clearance`, `/registration`, `/examinations`, `/senate` · **Purpose** The Secretary's desks: clear a final thesis for binding; fresh students' mode, acceptance fee, registration and matriculation link; per-course results recorded / partly / awaited; computed results to Senate and awards. · **Who** pgschool, pgsecretary (clearance); pgsecretary (the other three); `READERS` pgsecretary, pgschool, academic, registrar, dregistrar, super. · **Layout** Clearance: "Awaiting clearance" (Candidate, Programme, Work + topic, Final submitted, Plagiarism pill ≤ 20 % green, Viva pill, "Clear for binding") and "Cleared for binding". Registration: tiles To register / Registered / Part-time / Lapsed; "Fresh postgraduate students" with a Matriculate link to `/matriculation`; "Semester renewal". Examinations: tiles Courses sat / Results recorded / Results awaited / Candidates; per-course states. Senate: tiles To Senate / Awarded / Coursework results / Pending computation; "Computed results to Senate"; "Awarded this session". · **Actions** Clear for binding → `POST /pg/research/{id}/action` (CLEAR); others read-only.

> **Screenshot Required:** Thesis clearance — `/admissions/postgraduate/clearance` — the awaiting list with plagiarism pills.

#### 4.9.12 External Examiners (School roster)

```text
Academic → External Examiners → /admissions/postgraduate/examiners
```
**URL** `/admissions/postgraduate/examiners` · **Purpose** The School's roster of appointed examiners. · **Who** pgschool, pgsecretary. · **Layout** Table Name, Institution, Field, Tenure, Active/Ended; "Appoint an examiner" (Name*, Institution*, Field / specialization, Tenure from, Tenure to). · **Actions** `POST /pg/examiners`. · **Note** No edit, end or deactivate action exists; not linked to panels.

> **Screenshot Required:** External Examiners (roster) — `/admissions/postgraduate/examiners` — the table and the appoint form.

### 4.10 External examiners (University workspace)

#### 4.10.1 External Examiners (register)

```text
Academic → External Examiners → /examiners
```
**URL** `/examiners` · **Purpose** The register, dashboard and creation of examiners. · **Who** academic, admin, dean, dregistrar, exams, hod, pgschool, pgsecretary, registrar, super (menu); `DESK` (reach by unit). · **Layout** PageHead actions New Examiner, Project Assignments, Reports; Session select; tiles Examiners / Assigned projects / Pending reviews / Submitted; "Overdue reviews"; "The register" (search, status filter; Examiner/email, Institution, Specialisation, Status, Projects, Overdue, Sign-in, Open); "Projects by examiner"; "Reviews by department"; "Recent assignments".

| Field (New External Examiner) | Description | Required | Validation |
|---|---|---|---|
| Title, First name, Middle name, Last name | — | First, Last | — |
| Email | "Becomes the username" | Yes | Regex; unique (`EXAMINER_EXISTS`) |
| Phone, Institution, Department, Position or rank, Area of specialisation, Highest qualification, Professional qualifications | — | Institution | — |
| Years of academic experience | — | No | 0–70 |
| Country (default Nigeria), State or region, ORCID | — | No | — |
| Notes for the desk | "Never shown to the examiner" | No | — |
| Send the invitation email now | "the link works once and for fourteen days" | No | — |

**Actions** Create → `POST /examiners` (then the record). · **Messages** "No external examiner is on the register yet. Record one and send the invitation."

> **Screenshot Required:** External Examiners — `/examiners` — tiles and the register.

#### 4.10.2 Examiner record

```text
/examiners → Open → /examiners/{id}
```
**URL** `/examiners/{id}` · **Purpose** Act on one examiner. · **Who** `DESK`. · **Layout** "Act on the record" buttons; profile grid ("On the PG roster" pill); "CV and photo" with Keep File; tabs Projects / Appointments (End) / History.

| Action | What it does | Endpoint |
|---|---|---|
| Send Invitation / Resend Invitation | New 14-day token; email | `POST /examiners/{id}/invite` |
| Suspend or Deactivate / Set Active | Modal Standing + Reason ≥ 5; ends/re-grants the office | `POST /examiners/{id}/status` |
| Edit Record | All fields | `PUT /examiners/{id}` |
| Record an Appointment | Academic session*, Semester, Examination period, Faculty*, Department*, Programme, Appointment starts*/ends*, Letter or minute | `POST /examiners/{id}/appointments` |
| Keep File | PDF → CV, image → PHOTO, ≤ 5 MB | `POST /examiners/{id}/files` |
| End (appointment) | `window.prompt` | `POST /examiners/appointments/{id}/end` |
| Assign a Project | Link, disabled unless ACTIVE | `/examiners/projects?assign={id}` |

**Messages** "A suspended or inactive examiner is not invited."; "Suspending or deactivating an examiner records the reason."

> **Screenshot Required:** Examiner record — `/examiners/{id}` — the action bar and profile grid.

#### 4.10.3 Examiner Appointments

```text
Academic → Examiner Appointments → /examiners/appointments
```
**URL** `/examiners/appointments` · **Purpose** Appointments by session. · **Who** the ten DESK offices. · **Layout** Session chips; table Examiner (+status), Session, Unit, Programme, From, To, Projects, Status, Open. · **Actions** Read-only.

> **Screenshot Required:** Examiner Appointments — `/examiners/appointments` — the table with session chips.

#### 4.10.4 Project Assignments

```text
Academic → Project Assignments → /examiners/projects
```
**URL** `/examiners/projects?assign=` · **Purpose** Register projects and assign examiners. · **Who** `DESK`. · **Layout** Actions Register a Project, Every Assignment, Assessment Criteria; Session select and Search; table Candidate, Project, Programme, Supervisor, Session, Documents (red when 0), Examiners, Assign, Open.

| Field (Register a Project) | Description | Required | Validation |
|---|---|---|---|
| Candidate | Type-ahead over finalists and postgraduates within reach | Yes | One project per (student, session) |
| Academic session, Project type, Submission date | — | Session | — |
| Project title | Pre-filled from a PG topic | Yes | ≤ 400 |
| Abstract, Keywords, Project course code, Co-supervisor, Supervisor | Supervisor type-ahead or typed | No | Abstract ≤ 8000 |
| Assign: External examiner, Assessment form, Review deadline, Examination date | Active examiners only; default form for the kind | Examiner, Deadline | Deadline ≥ today; active rubric |

**Actions** `POST /examiners/projects`; `POST /examiners/assignments`. · **Messages** "No document released yet"; "This project is with that examiner already."

> **Screenshot Required:** Project Assignments — `/examiners/projects` — the table with an Assign modal.

#### 4.10.5 Project

```text
/examiners/projects → Open → /examiners/projects/{id}
```
**URL** `/examiners/projects/{id}` · **Purpose** Documents release and the project's examiners. · **Who** `DESK` within reach. · **Layout** Project grid; "Documents for external examination" (Release/Withhold toggle; upload row Kind Project proposal / Final project report / Source code / Presentation / Supporting document, File PDF/Word/PowerPoint/ZIP ≤ 25 MB); "Examiners" table; History; "Assign an Examiner" modal. · **Actions** `POST /projects/{id}/documents`; `PUT /projects/{id}/documents/{doc}`; `POST /examiners/assignments`. · **Messages** "Only what is released here reaches an examiner".

> **Screenshot Required:** Project — `/examiners/projects/{id}` — the documents panel with release toggles.

#### 4.10.6 Assessments and one assessment

```text
Academic → Assessments → /examiners/assignments → Open → /examiners/assignments/{id}
```
**URLs** `/examiners/assignments`, `/examiners/assignments/{id}` · **Purpose** Every assignment; extend, reassign, withdraw; read, lock or reopen an assessment. · **Who** `DESK`. · **Layout** Tiles Assignments shown / Pending / Overdue / Submitted; filter bar (Search, Session, Status, Examiner, "Overdue only"); rows with Extend / Reassign / Withdraw / Open. Detail: state note with Approve and Lock / Reopen; panels The assignment, Documents the examiner was given, The assessment (per-section tables, subtotals, comments, Final recommendation), History; "The desk never types a score."

| Action | What it does | Endpoint |
|---|---|---|
| Extend | New deadline*, Reason | `POST /assignments/{id}/deadline` |
| Reassign | New examiner*, Deadline, Reason* ≥ 5 | `POST /assignments/{id}/reassign` |
| Withdraw | Reason* | `POST /assignments/{id}/withdraw` |
| Approve and Lock | SUBMITTED → LOCKED (confirm) | `POST /assessments/{id}/lock` |
| Reopen | Reason ≥ 5; version + 1 | `POST /assessments/{id}/reopen` |

**Messages** "A locked assessment is not reassigned."; "only a submitted assessment is locked".

> **Screenshot Required:** Assessment — `/examiners/assignments/{id}` — the scored sections and the lock button.

#### 4.10.7 Examiner Reports

```text
Academic → Examiner Reports → /examiners/reports
```
**URL** `/examiners/reports?kind=` · **Purpose** Eight report kinds. · **Who** `DESK`. · **Layout** Kind buttons (External Examiner, Project Assessment, Examiner Workload, Department Assessment, Programme Assessment, Pending Review, Overdue Review, Submitted Assessment); filters Session, Faculty, Department, Programme, Examiner, Status, Assigned from/to; table; Download (CSV). · **Messages** "Nothing in this scope yet."

> **Screenshot Required:** Examiner Reports — `/examiners/reports` — the kind buttons and a table.

#### 4.10.8 Assessment Criteria (rubrics)

```text
/examiners/projects → Assessment Criteria → /examiners/rubrics
```
**URL** `/examiners/rubrics` · **Purpose** Forms and criteria (WRITTEN and DEFENCE sections). · **Who** `FORM` academic, dregistrar, pgschool, admin, super (others read-only). · **Layout** One panel per rubric (kind, Active/Inactive, usage); section tables; "Add a Line" (Criterion*, Guidance, Maximum mark*, Section, Order, Active); "New Form" (Name*, For UG/PG, Has a defence section, Note). · **Actions** `POST /rubrics`, `POST /rubrics/{id}/criteria`, `PUT /criteria/{id}`, Set Inactive/Active. · **Messages** "Changing a maximum affects assessments in draft; a submitted assessment keeps the marks it was given."

> **Screenshot Required:** Assessment Criteria — `/examiners/rubrics` — the UG default form.

#### 4.10.9 Examiner Workspace, My Projects, Review, My Profile

```text
External Examiner → Dashboard → /examiner ; My Projects → /examiner/projects ; Start Review → /examiner/projects/{id} ; My Profile → /examiner/profile
```
**URLs** `/examiner`, `/examiner/projects[?filter=pending|submitted]`, `/examiner/projects/{id}`, `/examiner/profile` · **Purpose** The examiner's own assignments, review form and profile. · **Who** extexaminer (ACTIVE). · **Layout** Workspace: "Welcome, {name}"; tiles Assigned projects / Pending reviews / Submitted / Overdue; red overdue note; Upcoming deadlines; Recent assignments; Recently submitted; Your appointment. My Projects: Candidate, Project title ("{n} documents" or "No documents released yet"), Programme, Supervisor, Session, Submitted, Deadline, Status; Start Review / Continue Review / View Assessment. Review: state note; The candidate; The project; Documents (released only); "Assessment · {rubric}" with per-line Score (red "Over {max}") and Comment; "Comments and recommendation" (General comments* ≥ 20, Strengths, Weaknesses, Recommendations, Required corrections, Final recommendation* Pass / Pass subject to corrections / Reassessment required / Fail); History. Profile: read-only record and "Keep current" fields.

| Action | What it does | Endpoint |
|---|---|---|
| Save Draft | Keeps scores and comments | `PUT /examiners/me/projects/{id}/assessment` |
| Submit Assessment / Resubmit Assessment | Enabled when complete; confirm "Submit this assessment?" | `PUT` then `POST …/assessment/submit` |
| Save profile | — | `PUT /examiners/me/profile` |

**Messages** "Total: Computed from the scores; it is not typed."; "Reopened by the University on … {reason}"; "every criterion is scored before submission; still unscored: …". · **Security** Released documents only; notes never returned.

> **Screenshot Required:** Review — `/examiner/projects/{id}` — a section table with scores and the submit button.

### 4.11 Student records, matriculation, deferments, transfers, clearance, graduation

#### 4.11.1 Students / Student Records

```text
Students → Students / Student Records → /students
```
**URL** `/students` · **Purpose** The register in scope; migrated clearance; voluntary withdrawals. · **Who** academic, admin, dean, dregistrar, facultyofficer, hod, ict, registrar (menu); `READERS` (scope bound). · **Layout** Scope bar (faculty, department, programme, level, session); "Find a student" (placeholder "Matriculation number, admission number or name"); table Matriculation no., Name, Programme, Level, Status, Details; for academic/registrar/dregistrar/ict/super: "Migrated from the old portal" (tiles; "Clear the N not yet cleared") and "Voluntary withdrawals" (tiles Due now / Closed so far; "Close all N due", per-row Close). · **Actions** `POST /student/students/migrated/clear?from=100&to=400`; `POST /student/students/voluntary-withdrawals/close {studentIds, instrument}` (instrument "University regulation: four consecutive semesters without course registration"). · **Messages** "Nobody is on the register in this scope"; "Nothing on the register matches “q”".

> **Screenshot Required:** Students — `/students` — the scope bar, the two panels and the register.

#### 4.11.2 Student 360

```text
/students → Details → /students/{id}
```
**URL** `/students/{id}` · **Purpose** One student's whole record. · **Who** `READERS` (any student id); writes academic, registrar, dregistrar; portal account registrar, dregistrar, academic, records, ict, super. · **Layout** Header (passport, name, number, programme, level, entry, status pill); buttons Change status, Correct level, Portal account; cards Finance ("NOT YET SERVED" placeholder), Academic standing (CGPA "—", Units registered), Clearances (eight units); Registration panel; Record history; Biodata sections (Identity, Personal, Contact, Origin & sponsorship, Parents or guardian, Next of kin & guarantor, Health, Bank account, Documents, Change history).

| Field | Description | Required | Validation |
|---|---|---|---|
| Change status: To, Instrument, Reason | Select of statuses; warning that ACTIVE comes from matriculation | Instrument | Non-blank; matric required beyond ADMITTED |
| Correct level: Level, Reason | 100–600 | Reason | Hundreds up to the final year |
| Portal account: first password | Prompt (eight characters) | Yes | ≥ 8; needs a matric number |
| Biodata fields | Badged "From JAMB" (locked) or "Needs approval" | — | Open fields saved; locked refused |

| Action | What it does | Endpoint |
|---|---|---|
| Change status | `people.change_status` | `POST /student/students/{id}/status` |
| Correct level | Plain update (no status_change row) | `PUT /student/students/{id}/level` |
| Portal account | Opens/resets the student account | `PUT /student-auth/accounts/{id}` |
| Save / Save and continue → | Per-field writes | `PUT …/biodata/{field}` |

**Messages** "a change of status is made on an instrument … and none was cited"; "the matriculation number % is permanent and is not changed". · **Security** Readable by every reader for any id. · **V789** The full record's Results tab shows a panel *Transfer carry-over clearance* (each clearance, its state, levels, reference, date and courses) and a pill "Cleared by transfer TCL/…" on the carry-over history rows a transfer cleared (`GET /student/students/{id}/full/results`, `transferClearance`).

> **Screenshot Required:** Student 360 — `/students/{id}` — header, the three cards and the Change status modal.

#### 4.11.3 Biodata Changes

```text
Students → Biodata Changes → /students/biodata-changes
```
**URL** `/students/biodata-changes?state=` · **Purpose** Decide requested biodata changes (a queue that stays empty — §3.27). · **Who** academic, registrar (menu); deciders academic, registrar, dregistrar. · **Layout** Tiles Awaiting evidence / Approved / Refused / Self-service changes; table Student, Field, From, To, Evidence, Action. · **Actions** Approve with evidence, Refuse (modal "The decision, in words"), Ask for evidence → `POST /student/biodata-changes/{id}/{decision}`. · **Messages** "You are reading this queue, not deciding on it".

> **Screenshot Required:** Biodata Changes — `/students/biodata-changes` — the empty queue with tiles.

#### 4.11.4 Records & Queries

```text
Students → Records & Queries → /records
```
**URL** `/records?view=` · **Purpose** One scoped workbench over students, registration, fees, results, exams, allocation, clearance, attendance. · **Who** eighteen offices (menu); `READERS`. · **Layout** Tabs students | registration | fees | results | exams | allocation | clearance | attendance over one scope bar (with course and semester). · **Actions** Read; the allocation Assign/Reassign button is disabled ("Course assignment is not on the portal yet"). · **Messages** Fees and attendance return the stale not-served sentences. · **Security** Scope from request parameters only.

> **Screenshot Required:** Records & Queries — `/records?view=registration` — the tab strip and a table.

#### 4.11.5 Migrate from Old Portal

```text
Academic → Migrate from Old Portal → /records/migration
```
**URL** `/records/migration` · **Purpose** Bring students, registration, results, PG records, JAMB numbers, passports and clearance over (§3.57). · **Who** ict, records, dbops (menu); `MIGRATE`; the 3 · Past results and PG · results tabs only for `PAST_RESULTS` (ict, dbops, super). · **Layout** Info note "Bring the record over from the old portal"; eleven segmented tabs; per tab a panel with Session (fallback), Semester (fallback), Download template, the upload button with progress ("Reading the file", "Preparing the rows", "Checking the file against the record", "Importing n of m"); result tiles and "Imported" note; "N rows had no valid matriculation number and were not uploaded" with "Download the skipped rows"; passports panel "Upload passport photos"; notes "Order matters, and re-uploading is safe" and "How migrated students sign in — no password reset needed"; the clearance tab's migrated panel.

The 2 · Course registration and 3 · Past results tabs record each course as the student took it (V771, `docs/past-results-upload.md`):

| Part | What it shows |
|---|---|
| Templates | 2 · Course registration: Matriculation Number, Course Code, Course Title, Credit Units, Category, Level, Session, Semester. 3 · Past results: the same, then CA, Exam, Total, Outcome. The PG tabs keep their Units column |
| Header read first | A units column with no Credit Units (or CU) column stops the file: "The file's Units column is not credit units." (the old portal's Units is a status code: 1 GST, 2 core, 3 elective, 0 carry-over). A file without a Course Code, Course Title, Credit Units or Category column stops: "The file has no … column(s)." |
| Before this file goes up (the check) | Tiles: rows read; new results or courses to add; existing updated or already on record; units, titles or codes, and categories corrected; courses as taken new / on record; units differing from the catalogue; students whose CGPA changes; Senate-approved graduates; invalid, missing or ambiguous; repeated in the file; will not load; registration discrepancies; left as on record; held (results). Notes on courses going onto a registration open on the portal, on codes whose title is new to the course, on the graduates in the file, and "What the file corrects, and what it leaves". Tables: Rows to look at (row in the file, the code, title, units and category uploaded, status, detail and what to do); The courses as the file has them (code as taken, title in the file, current title, units in the file, current units, units applied, session, semester, students, version, match); Students whose GPA or CGPA changes (CGPA and units counted before → after, the semesters whose GPA moves). Buttons: Upload it (or "Upload it — the rows that will not load are set aside"), Download every row's status, Cancel |
| The confirmation | Modal "Upload the past results" / "Upload the course registration": the file and rows, "one upload on the record"; the courses named by a code whose title is new to it (Code, Title in the file, Current title, Rows) with the tick "I have checked these titles"; "Why this file is loaded" (ten characters or more; on the upload's record with your name); Cancel, Upload it |
| After the upload | Tiles including Units corrected, Code or title corrected, Category corrected, Courses as taken recorded, Portal result stands — left, Senate's units — left, On record differently — left, Taken off — not brought back, Removal awaits the Registry, On record under another code, and the rows refused; the note "Recorded as upload PRU-YYYY-NNNNN" with **Open the upload's report** (→ `/records/migration/uploads?id=`); "N rows were not loaded, left as on record or corrected" with "Download these rows" |
| A failed batch | "Stopped at n of m rows" with **Resume from the failed batch** and **Stop here and close the upload** (closed incomplete; what loaded stands) |

**Actions** Check → `POST /api/v1/results/legacy/{registration|results}/preview` per batch (nothing written); Upload it → `POST /legacy/uploads {kind, fileName, rows, reason}`, then `POST /legacy/{registration|results} {session, semester, rows, uploadId}` per batch, then `POST /legacy/uploads/{id}/finish {complete}`; other tabs `POST /api/v1/results/legacy/{kind}` per batch; passports → legacy passports endpoint; Clear migrated. · **Messages** "This desk is for the ICT Directorate, the Examinations Officer, HODs and Records"; "Past results are uploaded by the Directorate of ICT or a Database Operator"; `LEGACY_UPLOAD_REQUIRED`, `LEGACY_UPLOAD_OWN`, `LEGACY_UPLOAD_STATE`, `LEGACY_UPLOAD_REASON`. · **Security** Only the Directorate of ICT's offices correct a course already on record; another office's file adds what is missing and lists the rest (`AS_TAKEN_DIFFERS`).

> **Screenshot Required:** Migrate from Old Portal — `/records/migration` — the tab strip and a result note.

> **Screenshot Required:** Migrate from Old Portal — `/records/migration` (3 · Past results) — the check "Before this file goes up" with its tiles and The courses as the file has them.

#### 4.11.6 Matriculation

```text
Students → Matriculation / Registered Students → /matriculation
```
**URL** `/matriculation?session=` · **Purpose** Faculty lists and the run. · **Who** academic, dregistrar, registrar, facultyofficer (menu); `READERS`; run `RUNNERS`. · **Layout** RoleLine; headline note; "The number follows the configured rule" note; tiles Registered students / Confirmed by Faculty Officers / Faculties outstanding / Numbers issued; "Faculty lists" (Faculty, Faculty Officer, Registered, Confirmed, State, Open); "What the run does" (stale pre-V263 text); "Held back from this run"; "Run matriculation for N students"; sample allocations after a run. · **Actions** Run → `POST /matriculation/sessions/{s}/{y}/run`. · **Messages** "N faculty lists are not confirmed, so the run cannot start"; "nobody on a confirmed list has both paid the fees and registered for %".

> **Screenshot Required:** Matriculation — `/matriculation` — tiles and the faculty lists table.

#### 4.11.7 Faculty list

```text
/matriculation → Open → /matriculation/faculty/{code}
```
**URL** `/matriculation/faculty/{code}?session=` · **Purpose** Query, confirm, issue. · **Who** `OFFICERS`; issue `RUNNERS`. · **Layout** Tiles Registered in the faculty / Under query / To be confirmed / State; table Admission number, Name, Department, Units (red below 18), Fees ("—"), State (Query / For matriculation), actions; "Confirm N students to the Academic Office"; "Export the list" (CSV).

| Field (Query modal) | Description | Required | Validation |
|---|---|---|---|
| Reason | — | Yes | Non-blank |
| Who clears it | Faculty Officer / Bursary / Head of Department / Academic Office | Yes | — |

**Actions** Query → `PUT …/queries/{studentId}`; Withdraw query; Confirm → `POST …/confirm`; Issue number → `POST …/students/{id}/matriculate`. · **Messages** "The X list for S is already confirmed."; "the student has not registered courses for %"; "the school fees for % are not settled". · **Security** No faculty scope in code.

> **Screenshot Required:** Faculty list — `/matriculation/faculty/{code}` — the list with a query pill.

#### 4.11.8 Matriculation number format

```text
Students → Matriculation Number Format → /matriculation/config
```
**URL** `/matriculation/config` · **Purpose** The V263 rule, series, faculty segments, programme codes, recent issues. · **Who** academic, dregistrar, registrar (menu); `CONFIG` + super; readers view only. · **Layout** PageHead with the live pattern and Excel/PDF; warning "N programme(s) are set to carry a code and have none"; tiles Series / Programmes with a code / Carrying none / Numbers issued on record; "The format rule"; "Series" table; "Faculties" table; "Programmes" table with faculty filter and search; "Numbers issued most recently".

| Field | Description | Required | Validation |
|---|---|---|---|
| University code | Default MOAU | Yes | `^[A-Z]{2,6}$` |
| Separator | "/" or "-" | Yes | CHECK |
| Sequence padding | 0–8 | Yes | CHECK |
| Faculty code / Programme code / Year of entry / Sequence | Component checkboxes (Sequence fixed on) | — | — |
| Series: Code, Name, Last number issued, Note, Active | "Moves forward only" | Code, Name | `[A-Z][A-Z0-9_]{1,20}`; never backwards |
| Faculty: Segment, Series | — | — | `[A-Z0-9]{2,6}` |
| Programme: carries a code, Programme code, Own faculty segment, Series | — | — | A code when set to carry one |

**Actions** Save the rule → `PUT /matriculation/config/format`; `PUT …/series/{code}`; `PUT …/faculties/{code}`; `PUT …/programmes/{code}`; exports (serial MAT, S/N first). · **Messages** "Series % has issued up to %; it does not go back."; "The programme is set to carry a code but none is given."

> **Screenshot Required:** Matriculation number format — `/matriculation/config` — the rule panel with live samples and the series table.

#### 4.11.9 Deferments desk, Review, Returns

```text
Students → Deferments → /deferments → row → /deferments/{id} ; Students Due to Return → /deferments/returns
```
**URLs** `/deferments`, `/deferments/{id}`, `/deferments/returns?status=` · **Purpose** Decide deferment requests within the office's bound; confirm returns. · **Who** twelve offices (menu); `DESK` with `may` by stage. · **Layout** Desk: PageHead with Students Due to Return, Download Excel, Download PDF; eight tiles; "Waiting at this desk"; filters Session, Semester, Type, Status, Faculty/Department/Programme, Search; full list; By programme / reason / faculty. Review: breadcrumb; PageHead with pills, Approval Letter, Student Record; "This desk's act" (Comment + buttons); The request; Supporting documents; The student's record; The desks; History. Returns: filter All/Due/Overdue/Upcoming; "Confirm Return" links.

| Action | What it does | Endpoint |
|---|---|---|
| Recommend to the Faculty / Recommend to the Registry / Approve Deferment / Request Correction / Reject / Cancel Request / Confirm Return | `people.deferment_decide` / `deferment_confirm_return` | `POST /deferments/{id}/{act}` |
| Approval Letter | PDF within bound | `/deferments/{id}/letter` |
| Download Excel / PDF | Branded desk list (serial DEF) | — |

**Messages** "Nothing waits at this desk"; "This request is submitted; approve is not this desk's act at that stage."; "This deferment is outside your office's bound…"; "The letter is issued once the deferment is approved."

> **Screenshot Required:** Deferment review — `/deferments/{id}` — "This desk's act" and the student's record panel.

#### 4.11.10 Inter-Departmental Transfer (office) and Memo

```text
Students → Inter-Departmental Transfer → /transfers ; (no menu) /transfers/memo?type=recommended|withdrawn
```
**URLs** `/transfers`, `/transfers/memo` · **Purpose** Approve or decline at each desk; record a paper application; print the SAIC memo. · **Who** academic, hod, registrar (menu); `READERS`; `APPROVERS` stage-checked; `OFFICERS` for paper applications. · **Layout** RoleLine; tiles for the four desks; tabs Current dept / New dept / Registrar / Academic / Completed / Declined / All; table Student, From → To, Entry · UTME · CGPA, Reason, Stage (fee reference paid/unpaid), Approve / Decline; "Record an application" (Student number, Course applied for, Reason, UTME score). Memo: "Recommended List of Inter-Departmental Transfer Candidates" or "Non-Recommended / Withdrawn…" for the DVC (Academic) / Chairman, SAIC, with a print toolbar. · **Actions** Approve → `POST /transfers/{id}/approve`; Decline (prompt) → `…/decline`; Record → `POST /transfers`. · **Messages** "This application is not ready at your desk. Awaiting payment."; "application % has no approval pending at this stage (%)". · **V789** At the Academic tab (REG_OK) the approval on the application's page `/transfers/{id}`, and only there, carries the section *Academic underperformance* for the offices that approve at REG_OK (academic and super): the box, the Senate or committee reference, the note and **Step the level down to** (the new programme's levels below the student's, `toLevels`/`currentLevel` from `GET /transfers/{id}`, preselected with the committee's recommended level). The level is written on the application before it is effected; the result line reads "Former-department carry-overs: <state>; <n> cleared (TCL/…)" (§4.11.16), or "…; nothing cleared" for a state other than Cleared. The list's **Approve** sends no ground and no level: a transfer approved from the list at REG_OK is effected as before and waits on Transfer carry-over clearance as *Ground not recorded*, where the ground is recorded; the step-down is then the committee's lower recommended level, if the application carries one (*Levels on the transfer record*), or a level decision the officer links, never a level written on the transfer afterwards (`TCL_IDT_STAGE`). To record the ground and the step-down in the act, open the application and approve there.

> **Screenshot Required:** Inter-Departmental Transfer — `/transfers` — the tabs and a row with Approve.

#### 4.11.11 Clearance

```text
Students → Clearance (label varies) → /clearance
```
**URL** `/clearance?purpose=&student=` · **Purpose** Per-unit clear/hold. · **Who** academic, admin, bursar, dean, dregistrar, hod, library, registrar, services (menu); readers/signers per §3.28. · **Layout** RoleLine; scope bar; tiles Candidates for clearance / Fully cleared / Outstanding at one unit / Outstanding at two or more; "Where candidates are held"; "Candidates" (checkbox, number, name, one ✓/✗ per unit, Cleared/Held); candidate panel (Gates per unit; unit select for multi-unit offices; Clear; Hold modal "What is outstanding"); "What clearance releases"; "Clear the selected candidates"; "Export the held list"; "Notify held candidates". · **Actions** `POST /clearance/students/{id}/{unit}/clear|hold`; `POST /clearance/notify-held` (202, nothing sent). · **Messages** "A hold names the specific item outstanding."; "the Library clears against its own record; hod does not sign for it"; "Nothing was sent".

> **Screenshot Required:** Clearance — `/clearance` — the candidates grid with unit columns.

#### 4.11.12 Graduation

```text
Academic → Graduation / Graduation List / Graduation Records → /graduation
```
**URL** `/graduation?session=` · **Purpose** Degree audit and Senate approval. · **Who** academic, dean, dvc, records, vc (work); pgschool, pgsecretary (menu, refused). · **Layout** RoleLine; scope bar; notes; tiles Finalists / Audit passed / Outstanding requirement / Awaiting clearance; "Degree audit exceptions" (Student, Programme, Unmet requirement, CGPA, Review); "Classification summary" (Class, Students, Share, CGPA range); "Run the degree audit for S"; "Send the list to Senate" (modal Senate minute e.g. "SEN/2027/…"). · **Actions** `POST /graduation/sessions/{s}/{y}/audit`; `…/approve`. · **Messages** "No degree audit has been run for S"; "the graduation list is approved on a Senate minute, and none was cited"; the screen's "checks every curriculum rule" claim is broader than the code.

> **Screenshot Required:** Graduation — `/graduation` — the exceptions table and classification summary.

#### 4.11.13 Alumni Register

```text
Services → Alumni Register → /alumni
```
**URL** `/alumni` · **Purpose** Senate-approved graduands. · **Who** services (menu — refused); readers registrar, dregistrar, academic, records, vc, dvc, audit, deputyaudit, admin, super. · **Layout** Tiles On the register / Graduating sessions / Latest cohort / Showing; search, faculty and session filters (client-side); table Name, Matric number, Programme (award), Faculty, Class, Session. · **Actions** Read-only.

> **Screenshot Required:** Alumni Register — `/alumni` — the table with filters.

#### 4.11.14 Department Staff

```text
Staff → Department Staff → /hod/staff
```
**URL** `/hod/staff` · **Purpose** The department's staff from HR records. · **Who** hod. · **Layout** Tiles Staff on the establishment / Hold a teaching office / Professors; table Name, Rank, No., Sex, Teaching, Status. · **Messages** "Your Head-of-Department office is not tied to a department yet".

> **Screenshot Required:** Department Staff — `/hod/staff` — tiles and the table.

#### 4.11.15 Old Portal Uploads

```text
Academic → Old Portal Uploads → /records/migration/uploads → an upload → /records/migration/uploads?id={id}
```
**URL** `/records/migration/uploads[?id=]` · **Purpose** The confirmed old-portal uploads of course registration and past results (V771), and one upload's report: every change it made with what was there before, the students whose CGPA moved, and the Senate-approved graduates for the Registry. · **Who** ict, dbops, records, academic, registrar, dregistrar (menu, next to Migrate from Old Portal where the office has it); API `UPLOAD_READERS` (the same and super; a Database Operator granted over the University). · **Layout** List: note "Each confirmed file is one upload on the record"; panel "Confirmed uploads" (the latest, newest first; Migrate from the old portal) with Upload (the PRU reference, a link), What (Past results / Course registration), File, Rows, State (Complete / Stopped part way / Running), Changes, Students, Graduates, Reason, Loaded by (name and office), Started, Finished; "No upload yet" when none. Report: All uploads and Migrate from the old portal; panel "Upload PRU-YYYY-NNNNN" with its state pill and What, File, Rows, Loaded by, Started, Finished, Reason (a note when it is still running or stopped part way); tiles Changes, Students (n whose CGPA moved), Senate-approved graduates ("approved CGPA kept — for the Registry") and one per kind of change (Course added, Units corrected, Code or title corrected, Recorded as taken, Category corrected, Approved again, Result posted, Result replaced, Class heading corrected); panel "Senate-approved graduates" (for the Registry; note "Their approved CGPA and class of degree stay as approved"): Matriculation number, Name, Programme, CGPA before, CGPA from the record now, Changes; panel "Students" (graduates first): Matriculation number, Name (Senate-approved graduate pill), Programme, CGPA before → after, Units counted before → after, Changes; panel "Changes" (the first 5,000 in order, with a note when there are more): #, Change, Matriculation number, Course, Session, Semester, Row, Was, Now. · **Actions** List → `GET /api/v1/results/legacy/uploads?limit=50`; report → `GET /legacy/uploads/{id}`; Excel → the changes as a branded workbook (serial PRU; the upload's reference, what, file, reason, loader and state at the head; Change, Matriculation number, Course, Session, Semester, Row in the file, Units was/now, Code was/now, Title was/now, Category was/now, Status was/now, Senate-approved graduate, When). · **Messages** "Unable to load the uploads"; "No such upload" (404); "This upload is still running"; "This upload stopped part way". · **Security** Read only; the uploads are opened and closed on Migrate from Old Portal by the officer who loads them.

> **Screenshot Required:** Old Portal Uploads — `/records/migration/uploads?id=` — an upload's tiles, the Senate-approved graduates and the Changes table.

#### 4.11.16 Transfer carry-over clearance (desk)

```text
Students → Transfer carry-over clearance → /transfer-clearance   (academic, registrar, dregistrar, ict, hod, dean)
Administration → Transfer carry-over clearance → /transfer-clearance   (super)
```
**URL** `/transfer-clearance?tab=&q=&session=&fac=&dept=&prog=&page=` · **Purpose** Every completed transfer and whether a transfer for academic underperformance, with the level stepped down, cleared the former department's carry-overs (V789, `docs/transfer-carry-over-clearance.md`). · **Who** as in §3.59; a Head of Department and a Dean see their unit's transfers only (the filters fixed). · **Layout** No page heading (the Shell title reads "Transfer carry-over clearance"); a note *What this desk does*; the filters; the tabs **Needs review (n)**, **Cleared (n)**, **Not cleared by this rule (n)**, **Revoked (n)**, **All (n)**; the list, 50 a page (the API serves at most 200 a call): Student (name, matriculation number), Former (department, programme), New (department, programme), Levels (the recorded drop, or the record's levels while none is recorded, with the basis), Effective (session, semester), Transfer approval (status, reference, date), Former carry-overs, Cleared (with *restored n*), Clearance status (the state and its flags); a row opens §4.11.17. For the deciders a tick column; for the deciders and the Director of ICT the panel **Corrections asked for**.

| Field | Description | Required | Validation |
|---|---|---|---|
| Search | Placeholder "Name, number or reference": the name, matriculation or admission number, `TCL/…`, the transfer's reference | No | |
| Effective session, Faculty, Department, Programme | Either side of the transfer; fixed for a HOD and a Dean | No | |
| Record the ground for the ticked: the ground, Senate or committee reference, Note | *For academic underperformance* or *Not for academic underperformance*; one reference and one note for every transfer ticked | Ground, Note; the reference for underperformance | The ticked rows of the page shown (50 a page; a change of page, tab or filter clears the ticks; the API takes 200 a call, `TCL_BULK_SIZE`); a note of ten characters or more; a reference of 3 to 120 characters |
| Note on the decision / Why it is declined / Why it is withdrawn | On a request | Decline, Withdraw | Ten characters or more |

| Action | What it does | Endpoint |
|---|---|---|
| (opened) | The tab's rows, the counts, the office's scope and what it may do | `GET /api/v1/transfer-clearances?tab=…` |
| Record the ground for the ticked | Each transfer is evaluated and applied on its own; the rows done (state; "<n> cleared", or "nothing cleared" for any state but Cleared) and refused are listed with the reason. Never states levels or a period, and keeps a step-down an officer already stated (the dialog's *Step-down* column marks it *kept*) | `POST /api/v1/transfer-clearances/classify` |
| Re-check now, then Apply | A dry run (how many would be listed, change state, and the courses by verdict), then the run itself | `POST /api/v1/transfer-clearances/sweep` `{dryRun}` |
| Download CSV | The tab and filters, one row a transfer, 27 columns | `GET /api/v1/transfer-clearances/export?…` |
| Approve / Decline; Withdraw (Corrections asked for) | A deciding officer decides a request (never their own: Approve and Decline are offered only on another officer's request, by the row's `requested_by`); the Director of ICT withdraws their own (Withdraw is offered on no other) | `POST …/requests/{id}/decide`, `…/withdraw`; the list `GET …/requests?state=PENDING` |

**Messages** "No transfer waits for review."; "No transfer matches these filters."; "TCL_EXPORT_SIZE: More than 5,000 rows: filter the list before downloading."; "TCL_SCOPE: That transfer is not in your department."; for a reader "Your office reads this list; the Academic Office and the Registry record the ground and correct a clearance." · **Security** The acts are refused 403 to any office but their own (`TCL_OFFICE`, `TCL_REQUEST_OFFICE`, `TCL_RECHECK_OFFICE`), in SQL as well as in the guard.

> **Screenshot Required:** Transfer carry-over clearance — `/transfer-clearance` — the Needs review tab with its flags and the bulk bar.

#### 4.11.17 One transfer's clearance

```text
/transfer-clearance → a row → /transfer-clearance/{id}
```
**URL** `/transfer-clearance/{id}` · **Purpose** One transfer: its recorded facts, its courses and their verdicts, the acts, the effects on registration and the history. · **Who** as §4.11.16; a reader outside the unit is refused `TCL_SCOPE`. · **Layout** Panels **The transfer** (the source: *Inter-departmental transfer*, *Programme swap (academic transfer)* or *Transfer restored from the old portal*; reference, approval, former and new faculty, department and programme, the record's levels, the effective session and semester with the basis, the transfer's own reason); **Recorded facts** (the ground, the step-down, the exclusion); **Record the ground** (deciders; not for a transfer the rule excludes); **Former-department carry-overs** (course, as taken, title, units, first and last failed, verdict, basis, cleared on and by, *Restored — owed again: …*, *Outside the effective period (corrected)*, *Required by the current programme*); **Found since the clearance** with *Owed now, not found by the rule* and **Carry forward to <programme>**; **Effects on registration** (draft entries, *Still registered*, Summer selections); **Owed now**; **History**. For a graduated student the acts are hidden: "Graduated: this clearance is kept as it was when the student graduated".

| Field | Description | Required | Validation |
|---|---|---|---|
| Ground | *For academic underperformance* / *Not for academic underperformance* | Yes | `TCL_GROUND` |
| Senate or committee reference | The minute or memo that approved the transfer | For underperformance | 3 to 120 characters (`TCL_REFERENCE`) |
| Note | Why | Yes | Ten characters or more (`TCL_REASON`) |
| Step-down source | *As the transfer record shows* (only when it shows a drop and was not recorded late); *A level decision* (the linkable decisions, "12 Nov 2026 · 300 → 200 · <reason> · <officer>", the others greyed with why not); *Levels in the approval document* (previous and new level, for a restored or late-recorded transfer, the record's own levels beside them) | For a clearance to apply | `TCL_LEVEL_BASIS`, `TCL_LEVEL_DECISION` |
| Effective period | Session and First / Second; *Leave as it is* by default | No | `TCL_SEMESTER` |
| Reason (Clear, Restore the obligation, Revoke, Carry forward, a request) | Why | Yes | Ten characters or more |

| Action | What it does | Endpoint |
|---|---|---|
| (opened) | The clearance, the transfer, the lines, the level decisions, the courses found since and owed now, the effects, the history, the requests | `GET /api/v1/transfer-clearances/{id}` |
| Preview | The state the transfer would reach and the courses with their verdicts; writes nothing | `POST …/{id}/preview` |
| Record | Open only after a preview with no refusal; refused if the clearance moved on since the page read it (`TCL_STATE_MOVED`); the same again changes nothing | `POST …/{id}/classify` |
| Clear / Restore the obligation | A line's verdict; a course owed now with no line gets an officer's line. The confirmation names the effect: "The student will no longer be asked to register ABC 201." / "ABC 201 will be owed by the student again, placed on their next registration." | `POST …/{id}/courses/{code}/clear`, `…/restore` |
| Revoke | A Cleared clearance becomes Revoked, every course owed again | `POST …/{id}/revoke` |
| Carry forward to <programme> | The cleared courses stay cleared on the student's programme now (named from the clearance's `programme_name`); the answer lists those it requires. Not offered to a student back on the former programme: the page says *Not in force: the student is back on the former programme* | `POST …/{id}/carry-forward` |
| Ask for a correction / Ask for a revocation / Ask an officer to look again / Ask for it to be cleared (ict) | A request `TCR-YYYY-NNNNN` for a deciding officer | `POST …/{id}/requests` |
| Re-check this student, then Apply | As the desk's, for one student | `POST /api/v1/transfer-clearances/sweep` `{dryRun, studentId}` |

**Messages** the refusals of `docs/transfer-carry-over-clearance.md` §12, among them "TCL_GENERAL: a General Studies course (GST or EPS) is not cleared by a transfer", "TCL_LINE_STATE: … required by the new programme: its failures after the transfer are its own", "TCL_GRADUATED: … put the graduation right first". · **Security** As §4.11.16; a reader sees the panels without the acts.

> **Screenshot Required:** One transfer's clearance — `/transfer-clearance/{id}` — Record the ground after a preview, and the Former-department carry-overs table.

#### 4.11.18 Carry-over reconciliation (desk)

```text
Students → Carry-over reconciliation → /carry-over-reconciliation   (academic, registrar, dregistrar, ict)
Administration → Carry-over reconciliation → /carry-over-reconciliation   (super)
```
**URL** `/carry-over-reconciliation?mode=&session=&dept=&prog=&sid=&sq=` · **Purpose** The carry-overs registrations still hold that the record no longer owes, and the owed courses whose evidence needs the Academic Office (V791, `docs/passed-carry-over.md`). · **Who** as in §3.60. · **Layout** No page heading (the Shell title reads "Carry-over reconciliation"); a note *What this desk does* ("A course the student has passed is not a carry-over. Where a registration still holds one as a carry-over, this desk lists it: prepare a batch for the scope, and another officer applies it — each carry-over not required is marked Dropped, never deleted. A carry-over on a closed semester's registration, and one owed when it was registered and passed later, is kept as history and never dropped; a paid Summer course is decided on the Summer Semester desk. Past sessions stay readable. A course only uncertain (a placeholder mark, another code with the same title, a retake with no result) is listed for review and never changed here."); the filters; the tabs **Carry-overs on registrations** and **Owed courses to review**; until a department, a programme or a student is picked, a note *Pick a programme, a department or a student* (on *Carry-overs on registrations* with **Read the whole session**); while the list is read, *Reading the list…* (the batches below are already shown; a review "can take a minute or more"); the preview panel, headed by the mode and its count, with the counts by action (to drop, kept as history, to review) and by review kind, and the rows: Student (name, matriculation number), Course as taken (the code it was taken under, "now …" where the catalogue's differs, the title, "On the {session} {semester} Semester registration"), Failed in ("First {first failure} · last {last failure}" where the course was failed more than once), Previous status (the entry's type and status, the registration's status, the state's pill), Historical result ("Passed B (62), 2024/2025 Second Semester, as …", "Failed F (10), …", "Cleared by the transfer (TCL/…)"), Proposed action (*Drop: not owed*, *Keep as history*, *Review*, with the review kind), Reason (the database's words, the remedy of the review kind, and "Fee: …" where a fee was paid); the **Batches** panel: Batch (`CRC/…`), Scope (with the note), Rows (with "n to drop · n kept as history · n to review", and once applied "n dropped · n skipped"), State (*Prepared: waits for a second officer*, *Applied*, *Cancelled*), Prepared (date, officer and office), Applied or cancelled (date, officer, the cancel reason).

| Field | Description | Required | Validation |
|---|---|---|---|
| Session | The session the preview reads; "(current)" beside the University's current session | No | the current session by default |
| Department, Programme | Any department, any programme (the programmes of the department chosen) | No | |
| Student | Placeholder "Matriculation number or name": found and taken at once when it matches one student, else picked from **Pick the student** | No | |
| Note (Prepare a batch) | Kept on the batch for the officer who applies it | No | 600 characters at most |
| Reason (Cancel the batch) | Kept on the batch | Yes | Ten characters or more (`CRC_REASON`), counted as typed |
| "I have read this batch's rows and want them applied." (Apply) | A tick before **Apply the batch** is pressed | Yes | |

| Action | What it does | Endpoint |
|---|---|---|
| (opened) | The last 50 batches at once; the preview of the scope and mode once one is picked (the page waits at most 85 seconds for it) | `GET …/batches?limit=50`, `GET /api/v1/carry-over-reconciliation/preview?…` |
| Read the whole session (*Carry-overs on registrations*, no narrower scope) | Reads every registration of the session (the address gains `all=1`) | `GET …/preview?session=…&mode=ENTRIES` |
| Download CSV | The preview's rows, headed in words | `GET …/preview?…&format=csv` |
| Prepare a batch (deciders; *Carry-overs on registrations* only, disabled with "Nothing in this scope is to be dropped") | The dialog says what the batch keeps ("… to drop, … kept as history, … to review. Nothing changes on any registration until another officer of the Academic Office or the Registry applies it; only the rows to drop are then acted on."); the answer "{ref} is prepared: n rows (…). Another officer of the Academic Office or the Registry applies it." with **Open the batch** | `POST …/prepare` |
| Apply (deciders; shown disabled to the officer who prepared it, with "You prepared this batch: another officer applies it.") | The confirmation says what it does ("Applying {ref} checks each of its n rows proposed for dropping again, now. A carry-over still on its registration, still not required (passed before that registration, or cleared by a transfer), its semester still open, with no mark for the student on the class and its registration not locked, is marked Dropped: it stays on the student's record and can be restored while the semester is open. A row that changed since (its semester closed, a Summer course, a course passed only after the registration, a mark recorded, the course gone) is skipped, with the reason. No registration, result or payment is deleted or changed … A fee note says what becomes of a fee the course carried; no money moves here. Applying it again changes nothing."); the answer "n carry-overs dropped; n skipped because they changed since. The list above is as it was read before the apply." with **Read the list again** | `POST …/batches/{id}/apply` |
| Cancel (deciders) | "Nothing on any registration changes": the batch is kept with its reason and never applied | `POST …/batches/{id}/cancel` |

After a prepare, an apply or a cancel only the batches are read again; the preview is read again when the officer asks.

**Messages** "Pick a programme, a department or a student" (no narrower scope chosen); "The list took too long to read" with the next narrower scope to pick (the browser's limit, or the portal's read limit: 503 `QUERY_TOO_LONG`, "Narrow the preview to a programme, a department or one student …"); the remedy of each review kind (`SUMMER_DECISION`: "Decide it on the Summer Semester desk (/summer) …"; `NOT_OWED_NO_PASS`: "… the Director of ICT takes it off on Course Registration Correction (/registration/corrections); otherwise it stays and counts."; `IDENTITY_UNCERTAIN`: the one remedy the row's reason names, on Duplicate Results (/results/monitor/duplicates); a merge on All Courses (/catalogue/all: its duplicate codes list the pair) for a code written differently or a session copy; a merge on the department's course page (/catalogue?dept=<the department the reason names>, *Duplicate courses*, **Merge into**) for the same title, level, semester, department and curriculum; a title to correct first (*Change code or title*, on the course's page) where the titles are written differently; or "the University decides whether they are one"; never a twin link); "No registration of this scope holds a carry-over the record no longer owes."; "Nothing of this scope waits for review."; "No batch is prepared yet."; for the Director of ICT "Your office reads this list; the Academic Office and the Registry prepare and apply."; the refusals of `docs/passed-carry-over.md` §12, among them "CRC_SAME_OFFICER: … was prepared by you; a second officer applies it".

> **Screenshot Required:** Carry-over reconciliation — `/carry-over-reconciliation` — the preview of a session with its counts, and the Batches panel.

#### 4.11.19 One reconciliation batch

```text
/carry-over-reconciliation → a batch → /carry-over-reconciliation/{batchId}
```
**URL** `/carry-over-reconciliation/{batchId}` · **Purpose** One batch: its scope, its officers and its rows, and what the apply did with each. · **Who** as §4.11.18. · **Layout** The batch's panel (Scope, Rows, Prepared, Applied or Cancelled, Note; the state's pill); **Apply the batch** and **Cancel the batch** for a prepared batch (with why not, for the officer who prepared it); **Back to the desk**; the rows grouped by action (*Drop: not owed*, *Keep as history*, *Review*), the same columns as the desk, and for an applied batch's rows to drop an **Outcome** column (*Dropped* or *Skipped: changed since* with the reason, and "On the registration now: …"). The rows carry the first and the last failure as the desk's do. · **Actions** as §4.11.18 (Apply, Cancel), `GET /api/v1/carry-over-reconciliation/batches/{id}`.

> **Screenshot Required:** One reconciliation batch — `/carry-over-reconciliation/{batchId}` — an applied batch with its Outcome column.

### 4.12 Results, examinations and the question bank

#### 4.12.1 Examination sessions

```text
Portal Management → Examination Sessions (the Director of ICT's) / CBT Sessions / Examinations → /examinations/sessions
```
**URL** `/examinations/sessions` · **Purpose** Create, open and monitor examination sessions. · **Who** ict (Portal Management), exams, facultyexams (menu); create/edit/open `EXAM_SESSIONS` ict alone — every other office that reads results sees the sessions and the monitor, with the controls hidden. · **Layout** Tiles Open sessions / Courses examined / Candidates / Sheets due; "Create an examination session"; "Examination sessions" (Session, Semester, Type, Examinations, Sheets due, Sheets, Outstanding, State; Edit, Open); Edit modal; "Submission monitor" (Faculty, Sheets expected, Submitted, Verified, Past the Board, Outstanding, progress); "The N sheets holding the Faculty of X" with Remind.

| Field | Description | Required | Validation |
|---|---|---|---|
| Academic session, Semester (First/Second/Third), Type (Main / Re-sit / Special) | Fixed once sheets exist | Yes | Unique triple (`EXAM_DUPLICATE`) |
| Examinations begin / end, Score sheets due | Dates | Yes | "The examinations end before they begin." / "The score sheets are due before the examinations end." |

| Action | What it does | Endpoint |
|---|---|---|
| Open the session / Save as a draft | Create (+ open → sheets generated) | `POST /results/exam-sessions` (+ `…/{id}/open`) |
| Save the dates | Edit | `PUT /results/exam-sessions/{id}` |
| Remind / Escalate | V359: sent by email and text, kept; the screen says who was reached | `POST /results/sheets/{id}/remind`, `/escalate`; `GET /chases` |

**Messages** "N score sheets generated; M courses have no lecturer and generated none."; "Only the dates can change"; `EXAM_CLOSED`.

> **Screenshot Required:** Examination sessions — `/examinations/sessions` — the create panel and the submission monitor.

#### 4.12.2 Score Sheets (list)

```text
Academic → Score Sheets / Score Entry / Upload Results (bulk) / My Score Sheets → /results/sheets
```
**URL** `/results/sheets` · **Purpose** The sheets of the session (a lecturer's own, or every sheet for other offices). · **Who** lecturer, hod, dean, exams, facultyexams, facultyofficer (menu); `READERS`. · **Layout** Filters Session, Semester; table Course, Candidates, Entered (red when short; "N scripts held"), Stage ("N days overdue", "Returned once/N times"), Second examiner, Continue/View; notes "This list is generated from the rolls, not typed beside them" and "A sheet that has left this desk is readable, not editable". · **Messages** "No sheet is assigned to you in this session…".

> **Screenshot Required:** Score Sheets — `/results/sheets` — the list with stage pills.

#### 4.12.3 Score entry (one sheet)

```text
/results/sheets → Continue → /results/sheets/{id}
```
**URL** `/results/sheets/{id}` · **Purpose** Enter, upload, save and attest marks; hold scripts. · **Who** `READERS` (read), `ENTRY` lecturer, exams, academic (write; lecturer must teach it). · **Layout** Header pill ("Complete — not yet submitted" / "Draft — N candidates without a mark" / stage); buttons Download the template, Marked sheet · Excel / · PDF, Upload a completed sheet, Save the draft, Submit and attest; roll table; tiles Candidates / From other programmes / CA out of / Second examiner; notes; "What happens when you attest"; the held-scripts panel.

| Field | Description | Required | Validation |
|---|---|---|---|
| CA — {caMax}, Exam — {examMax} | Per row; Enter/↓/↑ navigation | Both or neither | Within the split ("More than N") |
| Outcome | Graded / Absent / Withheld / Incomplete / Malpractice / Exempted | — | GRADED needs both marks |
| Reason, if amended | Only for a row on the record after a return | For a changed mark | Non-blank |
| Held script: Matriculation number, Outcome, CA, Exam, Note | Placeholder `BSU/SC/CMP/23/70049` | Number | Not on the roll; before the late-registration close |

| Action | What it does | Endpoint |
|---|---|---|
| Save the draft | Writes new score versions; unchanged rows skipped | `PUT /results/sheets/{id}/scores` |
| Upload a completed sheet | Whole-file validation; refused lines listed with "Download Validation Report"; off-roll candidates offered as held scripts | same, plus `…/held/bulk` |
| Submit and attest → I attest these marks | ENTRY → VERIFICATION | `POST /results/sheets/{id}/advance` |
| Hold the script / Withdraw | Held script lifecycle | `POST …/held`, `…/held/{id}/withdraw` |
| Download the template / Marked sheet | xlsx/csv; xlsx/pdf | `/results/sheets/{id}/template`, `/marked?format=` |

**Messages** "N marks are on the record and locked"; "Returned to you — every mark is open for amendment"; "{file} was not accepted — N lines refused, nothing written"; "Published under Senate minute X"; "Late registration has closed for this semester".

> **Screenshot Required:** Score entry — `/results/sheets/{id}` — the roll with marks, the header pill and the attest button.

#### 4.12.4 Score Sheet History

```text
History → Score Sheet History → /results/sheets/history
```
**URL** `/results/sheets/history` · **Purpose** A lecturer's sheets on record. · **Who** lecturer. · **Layout** Tiles Sheets on record / Published / In approval / Still with you; filters Session, Semester, Standing (Not started / In progress / Submitted — in approval / Published); table with Excel/PDF links to the marked sheet and Open/View.

> **Screenshot Required:** Score Sheet History — `/results/sheets/history` — tiles and the filtered table.

#### 4.12.5 Result Desk / Scrutiny Desk / Validation Desk

```text
Academic → Result Desk (label varies) → /results/desk
```
**URL** `/results/desk` · **Purpose** One office's stage of the chain and bulk forwarding. · **Who** hod, dean, facultyexams, facultyofficer, records (menu); `DESKS`. · **Layout** Office description (title, unit, arrives from, leaves for, may not, five "can" bullets) or "This office holds no stage of the result chain"; tiles On this desk now / Not yet arrived / Sent on / Published; "What this office may do"; "On this desk" (Open → chain; "You took the previous stage"); "Not yet arrived" (Stopped at / Waiting on / days late); "Send on to {next}" with "Forward N sets to {next}" (skips blocked sheets and fail rate > 50 %), or at SENATE "Record the Senate minute". · **Actions** Sequential `POST /results/sheets/{id}/advance`.

> **Screenshot Required:** Result Desk — `/results/desk` — "On this desk" and the forward button.

#### 4.12.6 Approvals queue (Results to Senate / Departmental Approvals / Faculty Board / Verification Queue / Senate Business)

```text
Academic → (label varies) → /results/approvals
```
**URL** `/results/approvals` · **Purpose** Approve or return sheets in scope; the HOD's registration approvals (§4.6.1 companion panel). · **Who** academic, dean, exams, hod, registrar, vc (menu); `DESKS`; registration panel for hod, lecturer, dean, facultyofficer, academic, registrar, dregistrar, super. · **Layout** Scope bar with course; tiles Expected sheets / Senate approved / In workflow / Not submitted; table Course (Re-sit/Special pill), Department, Students, Fail rate, Stage ("Not submitted" + lecturer + overdue; "With {who}"; "You approved the previous stage…"; "Fail rate above half the candidates — review before approving"), Action (Remind / Chain / Record Senate minute / Return / Approve / "Not available to you"); modal "Return the sheet to the lecturer" (field "Why it is returned"); panel "Course registrations submitted by students" (Student modal with Code, Course title, Units, Kind, Basis; Programme, Level, Semester, Courses, Units of range, Submitted; Approve / Return with prompt "What must the student change? They read this."). · **Actions** `POST /results/sheets/{id}/advance` / `…/return`; `POST /registration/course-registrations/{id}/approve|return`. · **Messages** "Nothing was sent" (remind); `RES_RETURN_SAYS_WHY`; `REG_RETURN_SAYS_WHY`. **V791** The registrations list carries each registration's courses and units with no type word and is waited for at most 30 seconds (past it the panel shows the problem instead of disappearing); opening a student reads that registration's courses with each carry-over's state ("Reading what each carry-over on it is now…", `GET /registration/course-registrations/{id}/entries`), the pill beside a carry-over then being its state's (*Carry-over*, *Not required*, …). The list's `dept=` is read, and a Dean or Faculty Officer is held to the faculty.

> **Screenshot Required:** Approvals — `/results/approvals` — the sheet queue and the registration panel.

#### 4.12.7 Approval chain

```text
Academic → Approval Chain → /results/chain?sheet=
```
**URL** `/results/chain?sheet=` · **Purpose** One sheet's ladder of decisions and the act at this stage. · **Who** academic, admin, dean, dregistrar, exams, facultyexams, facultyofficer, hod, records (menu); `READERS`; act `DESKS` by `mayAct`. · **Layout** PickSheet list without `?sheet`; tiles Course / Students / Fail rate / "Stage N of 6"; notes (published with "Raise an amendment" and "View as a student" — no handlers; "This stage is yours: {act}" with the approve verb and "Return to the lecturer"; "You performed the previous stage, so this one is not open to you"); the ladder; "What the rules require" (BR-004/BR-006; "engine version … GpaCalculator 2.1"); "Marks on this sheet" (Student, CA, Exam, Total, Grade, Point, "Amended — version N"); modal for the return reason or the Senate minute (placeholder "SEN/2026/…") → "Approve and publish". · **Actions** `POST /results/sheets/{id}/advance` (with `minute` at SENATE), `…/return`.

> **Screenshot Required:** Approval chain — `/results/chain?sheet=` — the ladder and the marks table.

#### 4.12.8 Result pipeline

```text
Academic → Result Pipeline → /results/pipeline
```
**URL** `/results/pipeline?at=n` · **Purpose** Where every set is, stage by stage. · **Who** dean, dregistrar, dvc, facultyexams, facultyofficer, hod, records, super (menu); `READERS`. · **Layout** Nine stages with "What happens here" / "What it cannot pass without"; counts; tiles; "Where every set is now"; note "A set is failing more than half its candidates" → "Open the queue". · **Actions** Links.

> **Screenshot Required:** Result pipeline — `/results/pipeline` — the stage strip with counts.

#### 4.12.9 Broadsheet

```text
Academic → Broadsheet / Broadsheets / Results Broadsheet → /results/broadsheet
```
**URL** `/results/broadsheet` · **Purpose** The Examination reporting sheet by programme, level, session and semester. · **Who** dean, dregistrar, dvc, facultyexams, facultyofficer, hod, records (work); pgschool, pgsecretary (menu, refused); programme bound for department/faculty offices. · **Layout** Scope bar; notes "The broadsheet is computed, not typed" and "A broadsheet is by programme and level…"; tiles Candidates / Mean GPA / Passed every course / Carrying over; "Examination reporting sheet" (cover, Summary of results, Key, Courses, signature blocks) with Download Excel / Download PDF; the sheet table (S/N, MATRIC NO., NAME OF CANDIDATE, course bands, CURRENT CUR/CUE/WGP/GPA, CUMULATIVE TCR/TCE/TWGP/LCGPA/CGPA, REMARKS); lists DIRECT ENTRY STUDENTS, PROBATION LIST / ADVISED TO WITHDRAW; "The grading scheme this sheet used"; "Classification". · **Actions** Exports (Excel two sheets, serial BRD; PDF via print window). · **Messages** Remarks "CO: …", "Fail: …", "TO GO ON PROBATION", "ADVISED TO WITHDRAW", "PENDING", "PASS", "DID NOT REGISTER FOR THIS SEMESTER"; "No approved registration at this level…".

> **Screenshot Required:** Broadsheet — `/results/broadsheet` — the reporting sheet cover and the first rows.

#### 4.12.10 Senate Schedule and Publication

```text
Academic → Senate Schedule → /results/senate ; Publication → /results/publish
```
**URLs** `/results/senate`, `/results/publish` · **Purpose** Record the Senate minute that publishes every set at SENATE in scope; release control. · **Who** records, dregistrar, dvc (senate); records (publish); minute registrar, dregistrar only. · **Layout** RoleLine; notes; tiles; "Senate schedule — {session} {semester} semester" by faculty (Sets, Candidates, At Senate, Published, Outstanding, Recommendation); on Publication the steps "What a release does, in order"; "Record the resolution" / "Release control" (Minute number placeholder "SEN/2026/…", Faculty) → "Record the minute and release" / "Release to candidates on the minute"; outcome note "N sets published under {minute}, M refused" with each refusal; "Minutes recorded". · **Actions** `POST /results/senate/minute {session, sem, fac?, minute}`. · **Messages** "Nothing is waiting at Senate in this scope."; "Nothing is published before the minute exists".

> **Screenshot Required:** Senate Schedule — `/results/senate` — the by-faculty table and the minute form.

#### 4.12.11 Result Queries

```text
Academic → Result Queries → /results/queries
```
**URL** `/results/queries?state=` · **Purpose** Answer students' queries. · **Who** hod, exams (menu); `DEPARTMENT`. · **Layout** Tiles Open / Shown / Corrected / Upheld; filter buttons Open / Answered / All; table Reference, Student, Course, Mark on the sheet, What they said, State, Answer; modal "Answer {ref}" (Finding Upheld / Corrected / Closed; Answer textarea "What was checked and what was found. The student reads this."; a CORRECTED note that correcting the mark is a separate act). · **Actions** Answer on the record → `POST /results/queries/{id}/answer`. · **Messages** "'x' is not an answer to a query."; "a query is answered in words".

> **Screenshot Required:** Result Queries — `/results/queries` — the table and the Answer modal.

#### 4.12.12 Question Bank

```text
Academic → Question Bank → /exams/question-bank
```
**URL** `/exams/question-bank?course=` · **Purpose** Author and retire multiple-choice questions. · **Who** exams (menu); readers/authors per §3.34. · **Layout** Courses table (Code, Title, Questions, Open); with a course: tiles Course / Active questions / Topics / Marks available; Blueprint; Questions (stem, "Answer: …", Topic, Difficulty, Marks, Active/Retired, Retire/Restore); "Author a question" (Question, four options with a "Correct answer" radio, Topic, Difficulty Easy/Medium/Hard, Marks). · **Actions** `POST /cbt/questions`; retire/restore. · **Messages** "A paper is assembled to a blueprint, not picked by hand"; `CBT_OPTIONS`; `CBT_ANSWER`.

> **Screenshot Required:** Question Bank — `/exams/question-bank?course=` — the blueprint and the author form.

#### 4.12.13 Held Scripts (Bursary)

```text
Finance → Held Scripts → /finance/held-scripts
```
**URL** `/finance/held-scripts` · **Purpose** Students a held script is waiting on, with what they owe. · **Who** bursar (menu); owing-list readers. · **Layout** Tiles Students / Scripts held / Still owing / Closing within 14 days; note "What this list is"; table Matriculation number, Name, Programme, Session, Courses held, Closes, Due, Paid, Balance. · **Actions** None. · **Messages** "No script is held anywhere…".

> **Screenshot Required:** Held Scripts — `/finance/held-scripts` — tiles and the table.

### 4.13 College of Health Sciences

#### 4.13.1 College dashboard and MBBS Coordinator dashboard

```text
Overview → Dashboard → /college/dashboard (Provost, College Secretary, Finance Controller) ; → /college/coordinator (MBBS Coordinator)
```
**URLs** `/college/dashboard`, `/college/coordinator` · **Purpose** The College's home; the coordinator's level. · **Who** provost, collegesecretary, financecontroller (the latter sees the Payment Report instead); mbbscoordinator. · **Layout** Dashboard: "Welcome, {name}" with buttons Professional Examinations / Postings / College Calendar / College Overview; StatsPanel; tiles Students / Years open / Awaiting the Board / Postings this session; "What waits on the College"; "The session by level"; "The rotation this session"; "Fees this session"; "Decisions confirmed most recently"; "The MBBS Coordinators"; "The College's desks lately". Coordinator: tiles Level / Cohorts running / Students at the level / Awaiting the Board; "Your doors"; "What waits on you"; "Results by subject"; "Cohorts at N Level". · **Actions** Links.

> **Screenshot Required:** College dashboard — `/college/dashboard` — "What waits on the College" and "The session by level".

#### 4.13.2 College Overview

```text
Academic → College Overview / College of Health Sciences → /college
```
**URL** `/college` · **Purpose** The levels, blocks and postings, the programme rule and progression. · **Who** academic, collegesecretary, financecontroller, mbbscoordinator, provost, records, registrar, super (menu); `READERS`. · **Layout** Tiles; "The levels" (Level, Phase, Students, Years open, Cohorts, Examination, Decisions, Calendar Dated/Undated, Open); "Blocks and postings"; "The programme, from the prospectus"; "Progression, as the rule applies it"; note "Still to confirm with the College". · **Actions** Links.

> **Screenshot Required:** College Overview — `/college` — "The levels" table.

#### 4.13.3 Professional Examinations

```text
Academic → Professional Examinations / Professional Examination → /college/examinations
```
**URL** `/college/examinations?session=&exam=` · **Purpose** Results, CA items, provisional decisions and the Board's confirmation. · **Who** College offices (menu); `EXAMINERS`, `DESK`; coordinator bound to a level. · **Layout** Scope Session, Examination; summary table; exam note (papers, subject weights, conflict notes); year-not-final note; tiles Cohort / Subject results / Decisions / Ready for Senate; "The College Academic Board confirms" (Board minute + "Confirm N decisions"); reconciliation note; "Results by subject"; "Candidates for {code}" with Show filters, "Open the year for a student" (Matriculation number), results CSV, the candidates table; candidate panel (attempt select; Subject / CA / Examination / Clinical / Attendance % / Total / Standing; "Save the {attempt} results"; "CA kept during the year" with Item + Score → Record; "Progression decision" with Decision select, Carry-overs, Board minute, "Change the provisional decision"; "Senate minute" → "Record Senate's approval of the appeal").

| Field | Description | Required | Validation |
|---|---|---|---|
| CA / Examination / Clinical / Attendance % | Per subject | CA and exam | 0–30; 0–70; 0–100 where the subject has a clinical part; 0–100 |
| Board minute | — | To confirm | "the Board confirms on a minute, and none was cited" |
| Decision, Carry-overs (GST / EPS only), Board minute | Override while PROVISIONAL | Decision | `COLLEGE_CONFIRMED`, `COLLEGE_UNDECIDED` |
| Senate minute | Appeal after PE4 | Yes | `COLLEGE_NO_APPEAL` |

**Actions** `POST /college/exams/{code}/results`, `/assessments`, `/exams/{code}/decisions`, `/confirm`, `/appeals`, `/enrol`. · **Messages** "The N Level year for the {session} cohort has not reached its final semester"; "{subject}: CA is out of 30."; "The crossing to Senate is a reconciliation, not a file drop".

> **Screenshot Required:** Professional Examinations — `/college/examinations` — the candidates table and a candidate panel.

#### 4.13.4 Score Sheet (College)

```text
Academic → Score Sheet → /college/scoresheets
```
**URL** `/college/scoresheets?session=&level=` · **Purpose** Workbook download, upload with preview, marked sheet. · **Who** mbbscoordinator (menu); `EXAMINERS`. · **Layout** Scope Cohort, Level; "Score sheets by level"; tiles; "Download the score sheet", "Upload the filled sheet" (preview flags "not in the N Level cohort", "not fully registered", "not a number", "is over", "attendance missing", "clinical mark missing", "barred at x% attendance", "no marks on the row"; Save), "Download the marked sheet"; "Marks entered for this sheet"; "The cohort as it stands". · **Actions** `POST /college/exams/{code}/results/bulk`. · **Warning** Both workbooks carry the letterhead constant "Moshood Abiola University of Science and Technology, Abeokuta" (`ScoreSheets.tsx:18`).

> **Screenshot Required:** Score Sheet — `/college/scoresheets` — the upload preview with flags.

#### 4.13.5 College Calendar

```text
Academic → College Calendar → /college/calendar
```
**URL** `/college/calendar?session=` · **Purpose** Date each level's semesters. · **Who** College offices (menu); edit `DESK`. · **Layout** Session; tiles Levels dated / Years open, undated / Running now / Unsaved changes; "Copy {prev}'s dates, a year on"; "Save all N"; "The session at a glance"; per-level tables (Semester, Weeks, Subjects, Starts, Ends, Standing, Save; "Date from the first semester"); "The University's semesters". · **Actions** `PUT /college/calendar`. · **Messages** "A semester ends after it starts."

> **Screenshot Required:** College Calendar — `/college/calendar` — a level's semester table.

#### 4.13.6 Postings

```text
Students → Postings → /college/postings
```
**URL** `/college/postings?session=&level=&posting=` · **Purpose** Allocate students to postings; run the rotation. · **Who** College offices (menu); `DESK`. · **Layout** Session, Level (≥ 300), Posting; postings table (Block, Posting, Tier, Weeks, Allocated, In progress, Completed, Supervisors, Open/Allocate); "Students at N Level · where each is on the rotation"; with a posting: "Students at this level not yet on it" (search, Tick all, Clear), "Allocate the ticked students" (Rotation group, Supervisor, Starts, Ends), "On {posting} in {session}" (Group, Supervisor, Starts, Ends, Standing; Edit, begin, complete, incomplete, Withdraw; bulk begin/complete). · **Actions** `POST /college/allocations`, `PUT /college/allocations/{id}` (state). · **Messages** "A posting ends after it starts."; "N of the students are not the College's: …".

> **Screenshot Required:** Postings — `/college/postings` — a posting opened with the allocate form.

#### 4.13.7 Logbooks / Supervision

```text
Students → Logbooks / Postings I Supervise → /college/supervision
```
**URL** `/college/supervision?session=&allocation=` · **Purpose** Procedures, cases, attendance and mandatory events per posting. · **Who** College offices, lecturer (menu); `SUPERVISORS` (own posting) or `DESK`. · **Layout** Session, "Student on a posting"; "Supervisors this session"; "The students you supervise"; requirements panels; for one allocation: Procedures (Procedure, Date, Mode Observe/Perform, Patient reference; Verify), Cases clerked, Attendance (Date, Activity, Timetable slot, Present), Mandatory events. · **Actions** `POST /college/allocations/{id}/procedures|cases|attendance|events`, verify. · **Messages** "This posting is supervised by someone else; only the supervisor, or the College's desk, writes its logbook."

> **Screenshot Required:** Logbooks — `/college/supervision` — the procedures panel for one student.

#### 4.13.8 Student Payment Report

```text
Finance/Academic → Student Payment Report / College Payment Report → /college/payments
```
**URL** `/college/payments` · **Purpose** Students' payment position by session or semester. · **Who** bursar, collegesecretary, financecontroller, provost (menu); `PAYMENT_READERS`. · **Layout** Filters Academic session, Period, Department, Programme, Level, Payment status (FULLY_PAID / PART_PAYMENT / NOT_PAID / NO_CHARGE), Search; tiles; "By programme" with Excel/PDF; "Students" table. · **Export** "Student Payment Report — College of Health Sciences", Summary and by Programme (serial CHSPAY, S/N first).

> **Screenshot Required:** Student Payment Report — `/college/payments` — filters, tiles and the by-programme panel.

#### 4.13.9 College student dashboard

```text
(a CHS student from 200 Level) / → /college/student?view=
```
**URL** `/college/student` · **Purpose** The College student's journey, registration, postings, results. · **Who** student (College). · **Layout** Views Dashboard / Fees & payments / Course registration / Postings & logbook / Results history; "Your journey to the MB.BS"; "{level} Level · {session}" steps with a "Pay … fees" link; Register {semester} / Register N Level · session; "100 Level · Pre-Medical" outcome; latest decision; carry-overs; "The examination ahead"; postings; fees by session; CA recorded; results history. · **Actions** `POST /college/register {session}`. · **Messages** "the N Level fees for {session} are not yet cleared"; "the College's 100 Level rule does not promote: {courses} below 50".

> **Screenshot Required:** College student dashboard — `/college/student` — the journey and the register button.

### 4.14 Finance, expenditure and human resources

#### 4.14.1 Fee Setup and Schedule / Fee Schedules

```text
Finance → Fee Setup and Schedule / Fee Schedules → /finance/fees
```
**URL** `/finance/fees?session=` · **Purpose** Fee lines, structure upload, scheme, reference confirmation, applicant/PG/transfer fees (§3.36). · **Who** bursar, admin (work); financecontroller, pgsecretary (menu, refused); `may` = bursar or super. · **Layout** Tiles Items stated / Charge to everybody / Confirmed this session / References waiting; clearance-scheme note; "The charges for {session}" (Session select, "Add an item", filters Faculty / Semester / Spillover / Per page, Download Excel / Download PDF, table Item / Applies to / Amount with Edit and End); "Upload the approved fees structure"; "Clear the {session} schedule"; "References waiting on the bank's record" (Confirm); "Applicant · Post-UTME fees"; "Postgraduate · application & acceptance fees"; "Inter-departmental transfer · processing fee".

| Field | Description | Required | Validation |
|---|---|---|---|
| Payment item / Item name | Fee item or "Other (type a name)…" | Yes | — |
| Amount | "In naira" | Yes | No format check |
| Session, Semester, Programme group, Level, Entry mode, Faculty, Programmes | Filters ("blank for every…") | — | Level 100–900; semester 1–2 |
| Confirm: Channel, Note | Bank transfer / Bank branch / USSD / Card | Channel | — |
| Scheme: Instrument, From | Placeholder "BUR/2026/04" | Instrument | No overlap |
| Applicant fees: Post-UTME screening fee, Portal and payment charge, Acceptance fee, Admission checking fee | Placeholders 2000 / 300 / 30000 / 0 | Screening fee | Digits |
| PG fees: application, acceptance, checking | Placeholders 20000 / 50000 / 3000 | — | — |
| Transfer processing fee | Placeholder 10000 | — | — |

| Action | What it does | Endpoint |
|---|---|---|
| State the item / Save changes | One POST per ticked programme; edit keeps the first | `POST/PUT /finance/sessions/{s}/{y}/schedule[/{id}]` |
| End | No confirmation | `POST …/schedule/{id}/end` |
| Upload approved fees (.xlsx / .csv) | Shows the effect (`POST …/fee-structure/preview`), then replaces only the faculties and programmes in the file, or the whole session on purpose | `POST …/fee-structure` |
| Clear the schedule | Modal | `POST …/schedule/clear` |
| Confirm the payment | Receipt issued; student told | `POST /finance/references/{ref}/confirm` |
| Put in force | Recommended scheme | `POST /finance/clearance-scheme` |
| State the applicant fees / State the postgraduate fees / Set the transfer fee | — | `PUT /admissions/sessions/{s}/{y}/applicant-fees`; `PUT /pg/sessions/{s}/{y}/fees`; `PUT /finance/transfer-fee` |

**Messages** "No charge is stated for {session}. Until one is, no student owes anything, no reference can be generated, and registration waits."; "Approved fees loaded"; "No clearance scheme is in force, so no payment releases anything"; "Nothing waits. A reference a student generates appears here until the bank's record is matched to it…".

> **Screenshot Required:** Fee Setup and Schedule — `/finance/fees` — the charges table and the item modal.

#### 4.14.2 Payments Query

```text
Finance → Payments Query → /finance/payments
```
**URL** `/finance/payments?…` · **Purpose** Confirmed student payments sliced by faculty, programme, level, category, channel and session. · **Who** bursar (menu); finance READERS. · **Layout** Intro note; "Query" panel (SearchSelects Session, Faculty, Department, Programme, Level 100–600, Payment category, Channel; From, To; "Clear filters"); tiles Payments matched / Total collected / Showing / Scope; "By payment category", "By faculty"; "Payments" (When, Payer, Programme, Level, Category, Channel, Amount, Receipt). · **Actions** Export Excel / Export PDF (branded, serial PAY; rows loaded on the page only). · **Messages** "No confirmed payment matches this query…".

> **Screenshot Required:** Payments Query — `/finance/payments` — filters, tiles and the breakdowns.

#### 4.14.3 Payment History Upload and Old Fees History

```text
Finance → Payment History Upload → /finance/payments-history ; Old Fees History → /finance/legacy-fees
```
**URLs** `/finance/payments-history`, `/finance/legacy-fees` · **Purpose** Load old-portal payment history; clear returning students' past fees. · **Who** bursar (menu); bursar, super, ict, admin / bursar, super, admin. · **Layout** Info notes; "Download template"; file button; preview (legacy, first 200 rows); "Load n rows"; result tiles and an ok note. · **Actions** `POST /finance/payments/import {rows}` in chunks of 400; `POST /finance/legacy-fees {rows}` in chunks of 500. · **Messages** "That file needs at least Matriculation Number and Amount columns."; "Fees history imported"; "{imported} payments were loaded before this batch was refused. The import is idempotent — fix and upload again."

> **Screenshot Required:** Old Fees History — `/finance/legacy-fees` — the preview panel and result tiles.

#### 4.14.4 Payment Gateways

```text
Finance → Payment Gateways → /finance/gateways
```
**URL** `/finance/gateways?paid=` · **Purpose** Providers, keys, routing, webhooks, Pay on Quickteller, test. · **Who** bursar, admin, ict (menu); `may` bursar/ict/admin/super, `mayConfigure` ict/admin/super. · **Layout** Info note "A secret key is written once and never read back"; tiles Gateways live / Events today / Settled, all time / Exceptions open; "Configured gateways" (Gateway, Mode, Channels, Webhook address, Status); "Pay on Quickteller" (the two addresses for Interswitch, the billers, Quickteller's reference checks, the collections import); "Configure the keys" (cards Pay on Quickteller credentials, Quickteller WebPAY, Paystack, Flutterwave); "Test the gateway"; "Webhook and verification log".

| Field | Description | Required | Validation |
|---|---|---|---|
| Secret key (Paystack / Flutterwave) | `sk_test_…` / `FLWSECK_TEST-…` | Yes | Blank refused |
| Webhook secret hash (Flutterwave) | Same value as on the Flutterwave webhook page | For webhooks | — |
| Quickteller (Interswitch WebPAY, V276): Merchant code, Pay item ID, Product ID (older profile, prefilled `6498`) and MAC key for the University; the same four for the College of Health Sciences (product prefilled `6207`, optional); Sandbox | Stored together as one JSON secret; the MAC keys never displayed | The University's merchant code and pay item, or its product id, pay item and MAC key; the College's likewise or not at all | `The Quickteller configuration needs the product id, the pay item id and the MAC key of the University's WebPAY merchant.` · `The MAC key is a hexadecimal string from Interswitch; this is not one.` |
| Pay on Quickteller: Service username, Service password | The pair agreed with Interswitch for the payment notification; the password never displayed | Both | `Quickteller's notification needs the service username and a password of at least eight characters.` |
| Biller code, Name, Quickteller page, In use, Send payers here, Carry the amount in the link (MAIN / CHS) | The link a payer is sent to is shown before saving | Code, Name | `QUICKTELLER_LINK` — only an Interswitch page (https, a quickteller.com address, a path, nothing after it); Send payers here needs the biller in use and its page |
| Collections report rows | Interswitch's report with its header row (Customer Reference, Amount, Payment Log Id, Payment Date, Channel, Customer Name) or without one (reference, amount, settlement reference, date, channel, payer) | — | Rows without a reference are left out |
| Test: Student, Amount, Gateway | Default `MOAUM/MTC/24/9903`, 100 | Yes | Live gateway |

| Action | What it does | Endpoint |
|---|---|---|
| Set / Replace the key (configuration, credentials) | Encrypted at rest | `PUT /payments/gateways/{gateway}/key` |
| Clear | Confirm; the gateway turns off unless a service variable is set | `POST …/{gateway}/clear-key` |
| Copy (address) | Copies the reference-check or notification address for Interswitch | — |
| Save (biller) | Code, name, page and the two switches | `PUT /payments/paydirect/billers/{scope}` |
| Import and match n rows | Collections report; a short amount kept open | `POST /payments/paydirect/import` |
| Open a test checkout | Redirects to the gateway | `POST /payments/test-checkout` |
| Verify with the gateway / Ask the gateway now | — | `POST /payments/verify` |
| Run the sweep now | — | `POST /payments/sweep` |
| Resolve (event) | Prompt "How was it resolved? It goes on the record." | `POST /payments/events/{id}/resolve` |

**Messages** "{gw} key set — {mode} key ending {last4}"; "Imported {n}: {m} matched, {u} unmatched, {d} already seen"; "No event has reached the portal yet…"; footer "A callback is a hint, not an instruction".

> **Screenshot Required:** Payment Gateways — `/finance/gateways` — the configured gateways table and a key card.

#### 4.14.5 Hanging Payments

```text
Finance → Hanging Payments → /finance/hanging
```
**URL** `/finance/hanging` · **Purpose** Checkouts with nothing confirmed; events needing a person. · **Who** bursar (menu); `may`. · **Layout** Info note "A payment that succeeded at the gateway has succeeded"; tiles Hanging now / Resolved without a person / Needs a person / The sweep ("Every 10 min", static); "Hanging at a gateway" (Opened, Payer, Reference, Gateway, Amount, Asked; "Ask the gateway"); "Needs a person" (When, Gateway, Reference, Amount, Why it hung; "Resolve"). · **Actions** `POST /payments/verify`; `POST /payments/events/{id}/resolve` (a failure shows nothing — bug). · **Messages** "Nothing is hanging…"; "Nothing waits on a person."

> **Screenshot Required:** Hanging Payments — `/finance/hanging` — the two panels.

#### 4.14.6 Payment Investigation / Cash Office & Assets

```text
Finance → Payment Investigation / Cash Office & Assets → /finance/exceptions
```
**URL** `/finance/exceptions?state=open|posted|all` · **Purpose** Bank credits without a reference: record, propose, approve, reject. · **Who** bursar, admin (menu); `may` bursar, super. · **Layout** Top note ("₦{open} is sitting in the University's account and belongs to somebody" / "No bank credit waits to be attributed"); tiles Open / Proposed, awaiting a second officer / Posted / Cash ceiling (static ₦1,000); state buttons; "Bank credits" (Received, Instrument, Payer named, Amount, State, Resolution); "Record a bank credit"; "Why it is a posting, never an edit". · **Subtitle** static "Unmatched settlement · teller slip BR/44821".

| Field | Description | Required | Validation |
|---|---|---|---|
| Received on, Bank, Teller slip or draft number, Amount, Payer named on the slip, Note | Placeholders "Zenith Bank, Makurdi", "BR/44821" | Bank, Instrument, Amount > 0 | Unique (bank, instrument) |
| Reference to post to, On what evidence | Per unmatched row | Both | Portal reference, unconfirmed, amount ≥ reference |

| Action | What it does | Endpoint |
|---|---|---|
| Record the credit | UNMATCHED | `POST /finance/bank-credits` |
| Propose | PROPOSED | `POST …/{id}/propose` |
| Approve and post | By a different officer; confirms the reference on "Bank branch" | `POST …/{id}/approve` |
| Reject | Prompt; back to UNMATCHED | `POST …/{id}/reject` |

**Messages** "Proposed — a second officer approves"; "Your proposal — another officer approves"; "the officer who proposed a posting does not approve it".

> **Screenshot Required:** Payment Investigation — `/finance/exceptions` — a proposed row and the record form.

#### 4.14.7 Refunds & Credits

```text
Finance → Refunds & Credits → /finance/refunds
```
**URL** `/finance/refunds?refund=` · **Purpose** Maker–checker refunds. · **Who** bursar (menu); `may` bursar, super. · **Layout** Info note; tiles Awaiting approval / Approved, to pay / Paid / All; "Refund requests" (Reference, Payer, Reason, Amount, Stage, Action); "+ Raise a refund".

| Field (Raise a refund) | Description | Required | Validation |
|---|---|---|---|
| From a payment reference + Fetch | Fills payer, amount, reason | No | Confirmed portal reference |
| Paid to, Reason, Amount (₦) | — | Yes | Amount > 0; ≤ paid on the source |
| Bank, Account name, Account (last 4) | Snapshotted | No | No length check |

| Action | What it does | Endpoint |
|---|---|---|
| Raise it | PROPOSED | `POST /finance/refunds` |
| Approve | Not your own | `POST …/{id}/approve` |
| Reject | Prompt | `POST …/{id}/reject` |
| Mark paid | Confirm | `POST …/{id}/pay` |

**Messages** "Awaiting another approver"; "the officer who raised a refund does not approve it"; "a refund of NGN X exceeds the NGN Y paid on Z".

> **Screenshot Required:** Refunds & Credits — `/finance/refunds` — the queue and the raise modal.

#### 4.14.7a Overpaid School Fees (V781)

```text
Finance → Overpaid School Fees → /finance/overpaid          (Bursar)
Payment Management → Overpaid School Fees → /finance/overpaid   (Students Account Officer)
```
**URL** `/finance/overpaid?session=&tab=&cause=&state=&held=&bulk=&faculty=&department=&q=&page=` · **Purpose** Reconcile school fees paid above the
charge: a wallet credit by two officers, or a refund. · **Who** menu: bursar, studentaccounts; reads: the finance readers; `may` request/refresh:
bursar, studentaccounts, super; approve/refund: bursar, super. · **Layout** the session select, "Figures as of …", **Refresh**; five cause tiles
(filters); tabs **Students**, **Approvals**, **Returned**. Students: filters (search, cause, state, held, exact repeat, faculty, department),
**Select all ready on this page**, **Credit to wallet** / **Credit all ready: {cause}**, **Refund**, **Excel**; the table (Student, Programme · level,
Charged, Paid, Excess, Cause, Payments, Held for, State; a checkbox that is disabled says why).

| Action | What it does | Endpoint |
|---|---|---|
| Refresh | works the session's list out again | `POST /finance/overpaid/refresh` |
| Credit to wallet | one batch of requests (the reason, the confirmation; the fee-setup tick for one student who is not an exact repeat) | `POST /finance/overpaid/credits/request`, again with the batch while more remain |
| Approve / Return / Reject | a batch or ticked requests, another Bursary officer | `POST /finance/overpaid/credits/decide`, again with `since` |
| Withdraw | the requester's open or returned requests | `POST /finance/overpaid/credits/withdraw` |
| Refund | refunds raised on Refunds & Credits | `POST /finance/overpaid/refund` |
| Excel | the filtered list | `GET /finance/overpaid/rows?…&export=true` |

**Messages** "Nothing is credited now: another Bursary officer approves."; "Your own request" (a request is never decided by the officer who made it);
"Not yet worked out for {session}".

> **Screenshot Required:** Overpaid School Fees — `/finance/overpaid` — the cause tiles, the Students table and the Credit to wallet modal.

#### 4.14.8 Funding Sources

```text
Finance → Funding Sources → /finance/sources
```
**URL** `/finance/sources` · **Purpose** The sources a wallet is funded from. · **Who** bursar (menu); `canEdit` bursar, admin, super. · **Layout** RoleLine; info note; "Funding sources" (Code, Name, Nature, Sponsor, Holding account, Active; Edit; Turn off/on); form "Add a source of income" (Code, Name, Nature Loan / Grant / Own money, Sponsor, Holding account, Sort order, Note); "Funding report" link. · **Actions** `POST /funding/sources`. · **Messages** "Only the Bursary, admin or super administrator can add or change a source of income."

> **Screenshot Required:** Funding Sources — `/finance/sources` — the list and the form.

#### 4.14.9 Sources & Wallets / NELFUND Applicants / Match a Remittance

```text
Finance → Sources & Wallets → /finance/nelfund ; NELFUND Applicants → ?tab=status ; Match a Remittance → ?tab=match
```
**URL** `/finance/nelfund?tab=batches|match|status|withdrawals|sources|report&session=&number=` · **Purpose** NELFUND remittances, suspense, the Fund's decisions, withdrawals, sources, the report; V795: *Look up a student's wallet* (`number=` opens it on a student) lists the fees owed from earlier sessions with **Apply** and a reason for the Students Account Officer, the Bursar and the Super Administrator (*Stops it* in the office's words; a pill for how the automatic use stands for the student), and the Overview's wallet policy carries the Bursar's switch for the automatic use (said stopped while historical fees are settled with the Bursary). · **Who** bursar (menu); `bursary` bursar/admin/super, `registry` for matching. · **Layout** Session select and tabs; per tab as §3.41.

| Field | Description | Required | Validation |
|---|---|---|---|
| The Fund's reference, Received on, Note, The rows | Placeholder "NLF/2026/0918"; template upload or paste | Reference, rows | matric, name, amount |
| Credit: Matriculation or admission number, Source of the funding, Amount, Reason | — | Number, Amount, Reason | Known source |
| Statement lookup: number | — | — | — |
| Suspense: Number on the register, Evidence, one line | Registry | Both | — |
| Fund's list rows | number, name, decision, reason | — | — |
| Withdrawal: Bank transfer ref | On Mark paid | No | — |

| Action | What it does | Endpoint |
|---|---|---|
| Load and match | Batch | `POST /nelfund/batches` |
| Credit the wallet | Attributed credit | `POST /nelfund/credit` |
| Show the history / Reset wallet to zero | Statement; destructive reset (confirm + reason) | `GET /nelfund/student/statement?number=`; `POST /nelfund/reset` |
| Credit (suspense) / Reverse | Match by hand / reverse to the Fund | `POST /nelfund/rows/{id}/match`, `…/reverse` |
| Load the list | Fund's decisions | `POST /nelfund/status` |
| Approve / Decline / Mark paid | Withdrawals | `POST /funding/withdrawals/{id}/approve|reject|pay` |
| Save the source | Duplicates `/finance/sources` | `POST /funding/sources` |

**Messages** "{ref}: {matched} matched, {unmatched} in suspense, ₦amount"; "{n} row(s) are money the University is holding that a student cannot see"; "The wallet reconciles with school payments" / "does not reconcile — investigate".

> **Screenshot Required:** Sources & Wallets — `/finance/nelfund` — the remittances tab with the suspense note.

#### 4.14.10 Reconciliation

```text
Finance → Reconciliation → /finance/reconcile
```
**URL** `/finance/reconcile` · **Purpose** Attest confirmed payments against the bank; see exceptions. · **Who** bursar, admin, audit (menu); `canCheck` bursar, audit, deputyaudit, super. · **Layout** Server tiles Gateway settled / Matched / Exceptions / Hanging; client tiles Confirmed in the window / Matched to the bank / Discrepancies / Not yet checked; "Confirmed payments to reconcile" (From/To; Reference, When, Payer, Amount, Bank / status, Action); "Exceptions requiring action"; "The other exception types, and how each resolves". · **Actions** Matched (prompt for the bank reference) / Flag (note required) → `POST /finance/reconciliation/{ref}/check`. · **Messages** "{ref} recorded as matched to the bank|a discrepancy"; a client bug fires an error toast on every successful load.

> **Screenshot Required:** Reconciliation — `/finance/reconcile` — the ledger with pills and the exceptions panel.

#### 4.14.11 Transactions & Accounts (day book)

```text
Finance → Transactions & Accounts / Ledger → /finance/ledger
```
**URL** `/finance/ledger?from=&to=` · **Purpose** Payment history and the day book. · **Who** bursar, admin, audit (menu); finance READERS; Refund link bursar, super. · **Layout** Tiles Collected / By card / By bank / From the wallet; "Filter" (From, To, Apply, "Export the journal"); "Transactions" (Reference, When, Payer, Purpose, Channel, Amount, Receipt, Refund). · **Actions** Export (branded xlsx despite the `.csv` name); Refund → `/finance/refunds?refund=`.

> **Screenshot Required:** Transactions & Accounts — `/finance/ledger` — tiles and the transactions table.

#### 4.14.12 Accounting & Books

```text
Finance → Accounting & Books → /finance/accounting
```
**URL** `/finance/accounting` · **Purpose** The general ledger. · **Who** bursar, admin (menu); `may` bursar, super. · **Layout** RoleLine; tiles Cash & bank on the books / Income this year / Expenditure this year / Surplus (deficit); sync note; tab bar Overview / Trial balance / Income & expenditure / Balance sheet / Journal book / Account ledger; "New journal", "Sync".

| Field (Post a journal) | Description | Required | Validation |
|---|---|---|---|
| Date, Narrative | Placeholder "e.g. Opening balances 2025/2026" | Narrative | ≤ 300 |
| Lines: Account, Debit, Credit | ≥ 2 lines; typing one clears the other | Yes | Balanced (|Dr−Cr| < 0.005); postable account |
| Reverse: Reason | — | Yes | ≤ 300 |

**Actions** Post them now / Sync → `POST /finance/accounting/sync`; Post the journal → `POST …/journals`; Reverse → `POST …/journals/{id}/reverse`; Show (account ledger) → `GET …/ledger?account&from&to`. · **Messages** "Debits must equal credits before you can post."; "No postings yet. Run Sync to bring the cash records onto the books."; "A reversal, not a delete".

> **Screenshot Required:** Accounting & Books — `/finance/accounting` — the trial balance tab and the journal modal.

#### 4.14.13 Budget

```text
Finance → Budget / Faculty Budget → /finance/budget
```
**URL** `/finance/budget?year=` · **Purpose** Cost-centre budgets with commitment accounting. · **Who** bursar, vc (work); dean (menu, refused); `may` bursar, super. · **Layout** Info note; Financial year select; "+ Set a cost centre's budget"; tiles Budget / Committed / Spent / Over budget; "Budget performance by cost centre" (Cost centre, Budget, Committed, Spent, Available, Utilisation); "Income and expenditure" against budget. · **Fields** Cost centre (required), Budget (₦) ≥ 0. · **Actions** Set the budget → `POST /expenditure/budget`. · **Subtitle** static "Financial year 2026".

> **Screenshot Required:** Budget — `/finance/budget` — the performance table with utilisation bars.

#### 4.14.14 Tenders

```text
Finance → Tenders → /finance/tenders
```
**URL** `/finance/tenders?t=` · **Purpose** Tenders, bids, scoring, award. · **Who** bursar (work); services (menu, refused); `may` bursar, super. · **Layout** Info note; tiles Open tenders / Awarded / All / (empty placeholder tile); "+ Open a tender"; "Tenders" (Reference, Subject, Estimate, Method, Bids, Stage; Evaluate); selected tender panel (bids table Bidder, Technical, Bid price, Responsive, Rank, Action; "+ Record a bid"; "Cancel the tender").

| Field | Description | Required | Validation |
|---|---|---|---|
| What is being procured, Estimate (₦), Cost centre, Technical threshold (%) | Threshold default 70 | Subject, Estimate > 0 | Method from the estimate |
| Bidder, Bid price (₦) | — | Yes | Price > 0 |
| Score: technical score, reason if not responsive | Prompts | Score | Reason when below threshold |

**Actions** Open it → `POST /expenditure/tenders`; Record it → `…/{id}/bids`; Score → `…/bids/{bid}/score`; Award (prompt when a lower responsive bid exists; confirm) → `…/{id}/award`; Cancel the tender → `…/{id}/cancel`.

> **Screenshot Required:** Tenders — `/finance/tenders?t=` — a tender with its ranked bids.

#### 4.14.15 Requisitions

```text
Finance → Requisitions → /finance/requisitions
```
**URL** `/finance/requisitions` · **Purpose** Procurement requisitions by value. · **Who** dean (menu, raise); hod, services (menu, refused); `mayRaise` bursar, ict, registrar, hrm, dean, super; `mayApprove` bursar, super. · **Layout** Info note; tiles Awaiting approval / Approved / PO / Value awaiting / Requisitions; "Requisitions" (Reference, Item, Cost centre, Value, Method, Stage, Action); "Raise a requisition" (Item, Cost centre, Description, Value (₦) with the method shown live). · **Actions** Raise it → `POST /expenditure/requisitions`; Approve / Reject (prompt) / Raise PO / Close → `…/{id}/approve|reject|po|close` (no confirmations). · **Messages** "This requisition cannot be approved by you."

> **Screenshot Required:** Requisitions — `/finance/requisitions` — the table and the raise form.

#### 4.14.16 Payment Vouchers / A Voucher in Full

```text
Overview → Payment Vouchers → / (audit) ; Finance → A Voucher in Full / Payment Vouchers → /vouchers
```
**URL** `/vouchers` · **Purpose** The pre-payment audit chain. · **Who** audit, bursar (menu); readers/actors per §3.44; `isBursar` bursar, super; `isAudit` audit, deputyaudit, super. · **Layout** Headline note; tiles On the audit desk / Queries open / Cleared to pay / All; "+ Raise a voucher" (Bursar); "Payment vouchers" (Voucher, What it is, Amount, Stage, Action).

| Field (Raise a voucher) | Description | Required | Validation |
|---|---|---|---|
| What it is for, Payee | Placeholder "TetFund laboratory block — first certificate" | Yes | ≤ 200 |
| Amount (₦) | Not filtered | Yes | > 0 |
| Kind, Source, Cost centre | Salary/Contract/Overhead/Claim/Grant; IGR/SUBVENTION/TETFUND/GRANT/OTHER | Kind, Source | — |

| Action | What it does | Endpoint |
|---|---|---|
| Raise it | WITH_DIRECTOR | `POST /expenditure/vouchers` |
| Sign & advance | Next desk (prompt for a note) | `POST …/{id}/advance` |
| Query / Answer query | Blocks / unblocks | `POST …/{id}/query`; `POST /vouchers/queries/{qid}/answer` |
| Reject | Prompt | `POST …/{id}/reject` |
| Mark paid | CLEARED → PAID (confirm) | `POST …/{id}/pay` |

**Messages** "Voucher {ref} raised — with the Director of Audit"; "You have acted on this one"; "no person acts twice on a voucher (BR-006)"; "this desk is signed by audit, not by <office>".

> **Screenshot Required:** Payment Vouchers — `/vouchers` — the queue with stage pills and the raise modal.

#### 4.14.17 Stores & Assets / Stock & Acquisitions

```text
Services → Stores & Assets / Stock & Acquisitions → /stores
```
**URL** `/stores` · **Purpose** Inventory and the fixed-asset register. · **Who** library, services (menu — both refused); writes bursar, super; verify also audit, deputyaudit. · **Layout** Tiles Inventory items / Below reorder / Fixed assets / Not verified in a year; tabs Inventory (Code, Item, Quantity, Reorder, Location, Adjust; "Add an inventory item") and Fixed assets (Tag, Asset, Location, Cost, Condition, Last verified, Verify, Condition; "Add a fixed asset"). · **Fields** Item: Code*, Item*, Unit, Opening quantity, Reorder level, Location; Asset: Asset tag*, Asset*, Category, Location, Acquired on, Cost (₦). · **Actions** `POST /stores/items`, `…/{id}/adjust` (prompt; unvalidated), `POST /stores/assets`, `…/{id}/verify`, `…/{id}/condition` (prompt GOOD / FAIR / POOR / DISPOSED).

> **Screenshot Required:** Stores & Assets — `/stores` — the fixed assets tab.

#### 4.14.18 Payroll

```text
Finance → Payroll → /payroll
```
**URL** `/payroll?run=` · **Purpose** Build, approve, pay and cancel monthly runs. · **Who** bursar, hrm (menu); `may` hrm, super. · **Layout** RoleLine; intro note; tiles Runs / Awaiting approval / Approved, to pay / Last net paid; "Build a run" (Month, Note; "Over everyone serving on the establishment during the month"); "Pay runs" (Month, Staff, Gross, Deductions, Net, Stage, Action); run detail "Payslips · {Month}" (tiles; Staff, Grade, Basic, Allowances, Gross, Pension, PAYE, Net). · **Actions** Build the run → `POST /payroll/runs`; Approve (not your own) → `…/{id}/approve`; Mark paid (confirm) → `…/{id}/pay`; Cancel (prompt) → `…/{id}/cancel`. · **Messages** "{n} payslips built — gross ₦x, net ₦y"; "A month is run once…"; "This run has no payslips — no staff were serving on the establishment in that month when it was built."

> **Screenshot Required:** Payroll — `/payroll` — the runs table and a run's payslips.

#### 4.14.19 Payroll Variance

```text
Finance → Payroll Variance → /payroll/variance
```
**URL** `/payroll/variance?period=` · **Purpose** This run against the last, explained by movements. · **Who** audit (menu); payroll readers. · **Layout** Note; Month select; tiles Joined / Left / Changed / Net change; "What moved" (Staff, Grade, Movement, Last month, This month, Change). · **Messages** "Nothing moved…"; "Select a month."

> **Screenshot Required:** Payroll Variance — `/payroll/variance` — tiles and the table.

#### 4.14.20 Staff Records (establishment)

```text
Staff → Staff Records → /staff
```
**URL** `/staff` · **Purpose** The establishment roll. · **Who** hrm (works); registrar, housing (menu, refused); payroll readers. · **Layout** Tiles On the roll / Academic / Non-academic / Monthly gross; "Establishment" (Staff, Grade, Category, Monthly gross, Bank ····last4, Status); Status is today's (V770: Active while serving — an exit still to come shows "Active · leaving <date>", the exit's effective date —, Suspended while in service but not serving, Ended once out); note "The payroll is built over this roll" (a run pays everyone serving on a day of its month, the exit's month in full; a suspended employment not). · **Actions** Name opens the staff record modal.

> **Screenshot Required:** Staff Records — `/staff` — tiles and the roll.

#### 4.14.21 Leave Requests

```text
Staff → Leave Requests → /hr/leave
```
**URL** `/hr/leave` · **Purpose** Decide staff leave. · **Who** hod, hrm (menu); approvers hrm, hod, dean, dregistrar, registrar, audit, admin, super (HOD scoped by home department). · **Layout** Tiles Awaiting decision / On leave today / Approved / Requests; tabs Awaiting / Approved / Declined / All; "Leave requests" (Staff, Type, Period, Days, Cover, Stage, Action). · **Actions** Approve → `POST /hr/leave/{id}/decide {approve:true}`; Decline (prompt) → same with the note. · **Messages** "{name}'s leave approved"; "the annual-leave balance does not cover N days".

> **Screenshot Required:** Leave Requests — `/hr/leave` — the Awaiting tab.

#### 4.14.22 Open a Movement

```text
Staff → Open a Movement → /hr/movements
```
**URL** `/hr/movements` · **Purpose** Staff movements from request to instrument. · **Who** hrm (menu); `mayOfficer` hrm, registrar, super; `mayApprove` + dregistrar, vc, dvc. · **Layout** Note "Approved is not implemented until the instrument exists"; tiles Awaiting approval / Approved no letter / Implemented / Movements; tabs Awaiting / To issue / Implemented / All; "Staff movements" (Staff, Movement, What changes, Effective, Stage, Action); "Open a movement".

| Field | Description | Required | Validation |
|---|---|---|---|
| Staff number | Placeholder "MOAUM/STAFF/016" | Yes | Existing employment |
| Movement type | 17 kinds (default Promotion) | Yes | — |
| Effective from | Date | Yes | — |
| New grade and step / What it changes | Per kind | One | Seeded grade/step |
| Reason / minute | Optional | No | — |

**Actions** Open the movement → `POST /hr/movements`; Approve → `…/{id}/approve`; Decline (prompt) → `…/{id}/decline`; Issue instrument (confirm) → `…/{id}/issue` (`MOAUM/R/ACA/YYYY/NNNN`). · **Messages** "Movement opened — it goes to a second officer"; "Instrument {instrument} issued — the record is changed".

> **Screenshot Required:** Open a Movement — `/hr/movements` — the tabs and the form.

#### 4.14.23 Recruitment

```text
Staff → Recruitment → /hr/recruitment
```
**URL** `/hr/recruitment?vacancy=` · **Purpose** Vacancies and scored applicants. · **Who** hrm, registrar (menu); `may` hrm, registrar, super. · **Layout** Tiles Open vacancies / Applications / Shortlisted / Posts; "Vacancies" (Post, Department, Applications, State, Action Open / State); "Advertise a vacancy" (Post, Department, Advertised criteria, Grade, Category, Closes on); vacancy view with candidates (Candidate, Qualification, Pubs, Teaching, Score, Stage; Score, Shortlist) and "Record an application" (Candidate name*, Qualification, E-mail, Phone, Publications, Teaching years). · **Actions** `POST /hr/vacancies`, `…/{id}/state` (free-text prompt), `…/{id}/applicants`, `POST /hr/applicants/{id}/assess`. · **Note** No Invite, Offer, Reject or Appoint buttons; subtitle static "2026 cycle".

> **Screenshot Required:** Recruitment — `/hr/recruitment` — the vacancies list and the advertise form.

#### 4.14.24 Appraisal & promotion

```text
Staff → Appraisal → /hr/appraisal
```
**URL** `/hr/appraisal?cycle=` · **Purpose** APER appraisal and the promotion view. · **Who** hod, hrm (menu); `may` hrm, registrar, dean, hod, super. · **Layout** Note "Promotion eligibility is computed, not argued"; tiles On the establishment / Meet the years rule / Appraised this cycle / Academic; "Promotion candidates" (Staff, Grade, Years on grade, APER, Pubs, Eligibility); "Record an appraisal" (Staff number, APER grade A–E, Publications, Self score, Supervisor score, Note). · **Actions** Record the appraisal → `POST /hr/appraisal` (state MODERATED). · **Note** Scores not capped at 100 client-side; subtitle static "2026 exercise".

> **Screenshot Required:** Appraisal & promotion — `/hr/appraisal` — the candidates table and the form.

#### 4.14.25 Summer Semester Fees

```text
Finance → Summer Semester Fees → /finance/summer-fees        (Bursar)
School Fees → Summer Semester Fees → /finance/summer-fees    (Students Account Officer)
Academic → Summer Semester Fees → /finance/summer-fees       (Super Administrator)
```
**URL** `/finance/summer-fees` · **Purpose** State, publish and withdraw the Summer's fees; read the collections; settle the Summer credits (V735, V739, V751, V779). · **Who** states and deletes a draft: bursar, studentaccounts, super; publishes, withdraws and settles: bursar, super; reads: those and academic, registrar, dregistrar, ict. · **Layout** Statements (session, programme or every programme, programme fee, course fee, state, effective from); Collections (programme fees and course fees apart); **Credits**, each with its source (payment or decision), reason, course and the selection's state.

| Action | What it does | Endpoint |
|---|---|---|
| State a fee | A DRAFT, never charged | `POST /finance/summer-fees` |
| Publish / Withdraw | Approve; withdraw with a reason | `POST …/{id}/publish`, `…/withdraw` |
| Delete | A draft only | `DELETE …/{id}` |
| Applied / Refunded | Record where a credit's money went | `POST /finance/summer-credits/{id}/settle` |
| Reopen | A credit settled by hand in error, while its payment stands as the Summer payment; never a credit a reinstatement of the programme fee closed (`SUMMER_CREDIT_REINSTATED`) nor one the portal applied to a course (`SUMMER_CREDIT_APPLIED_TO_COURSE`, V796) | `POST …/{id}/reopen` |

**Messages** "SUMMER_CREDIT_MOVE_IT" (a credit that is the whole of its payment is applied by moving the payment on Payment Reallocation & Correction); "SUMMER_FEE_KEPT: a published Summer fee is not changed; state a new one and withdraw this".

### 4.15 Hostel accommodation

#### 4.15.1 Accommodation desk (Hostel Dashboard)

```text
Accommodation → Hostel Dashboard → /hostel   (Support Services: Students → Hostel Accommodation)
```
**URL** `/hostel?session=` · **Purpose** The session's window, tiles, charts and the two runs. · **Who** housing, services (menu); `OFFICE` + registrar, admin, super by URL; `READERS`. · **Layout** PageHead "Accommodation" with Session select and buttons Window & Rules, Inventory, Applications, Occupancy, Checkout & Clearance; window notice with state pill; twelve tiles; "Waiting at this desk"; seven charts; "Occupancy by hostel, in figures" with Excel/PDF. · **Actions** Generate Allocation (modal with preview; Published seed ≥ 6 for BALLOT) → `POST /hostel/sessions/{s}/{y}/draw`; Lapse expired holds → `…/lapse`; "State the window" link. · **Messages** "{allocated} allocated · {unsuccessful} waitlisted · {priority} by priority"; "{n} hold(s) lapsed and passed on"; "No window is stated for {session}".

> **Screenshot Required:** Accommodation desk — `/hostel` — the window notice, tiles and "Waiting at this desk".

#### 4.15.2 Application window & rules

```text
Accommodation → Application Window & Rules → /hostel/window
```
**URL** `/hostel/window?session=` · **Purpose** Fee, dates, method, eligibility and rules. · **Who** housing (menu); `OFFICE`.

| Field | Description | Required | Validation |
|---|---|---|---|
| Accommodation fee (₦) | "Zero is a fee; blank is not." | Yes | ≥ 0 |
| Hold window (hours) | "A bed is held this long for payment" | Yes | 1–720 |
| Maximum applications, Applications open/close, Window state, Stay from/to | Draft / Open / Closed / Allocated | — | — |
| Allocation method | BALLOT, FIRST_COME, LEVEL, FACULTY, PROGRAMME, SPECIAL_NEEDS, MANUAL | Yes | "'X' is not an allocation method." |
| The desk reviews each application before allocation; Keep a waiting list | Checkboxes | — | — |
| Student status, Levels, Faculties, Kinds of hall, Course registration submitted, No unsettled hostel damage charge or uncleared stay | Eligibility | — | — |
| Hostel rules and regulations | Textarea ≤ 20000; "Version N — a change makes a new version" | — | — |

**Actions** Save the window / Create the window; Save and open applications; Save and close applications → `PUT /hostel/sessions/{s}/{y}/window`. · **Messages** "Window saved" / "Window opened|closed"; "You are reading this window"; "The allocation has been made — the method and the seed are on the record…".

> **Screenshot Required:** Application window — `/hostel/window` — the fee/dates panel and the eligibility panel.

#### 4.15.3 Hostel inventory

```text
Accommodation → Hostel Inventory → /hostel/inventory
```
**URL** `/hostel/inventory?session=` · **Purpose** Halls, blocks, rooms, beds, facilities, assets. · **Who** housing (menu); `OFFICE`. · **Layout** Hostel filter; buttons Add a hostel, Add a block, Add a room, Generate rooms, Excel, PDF, Bed list (Excel); tiles Beds / Occupied / Reserved / Available / Maintenance; tables Hostels, Blocks and floors, Rooms (S/N, hostel, block, floor, room, type, capacity, occupied, available, maintenance, state; Edit, Facilities, Close/Reopen), Assets.

| Field | Description | Required | Validation |
|---|---|---|---|
| Hostel: Code, Type, Name, Gender, Campus, Location, Description | Code upper-cased | Code, Name | `^[A-Z0-9]{2,8}$` |
| Block: Hostel, Block code, Name, Floors | — | Code | ≤ 12; floors 1–30 |
| Room: Hostel, Block, Floor, Room number, Capacity (beds), Room type, Gender restriction, State, Note | Beds numbered from the capacity | Block, Room number, Capacity | 1–12 |
| Generate rooms: Hostel, Block, Floor, Number prefix, From, To, Beds per room, Room type | ≤ 500 per run | Block | Lower to higher |
| Asset: Asset tag, Asset type, Hostel, Room, Quantity, Condition, Date acquired, Value, Note | — | Tag, Type | — |
| Close/Reopen: State (room), Reason | — | Reason when closing | — |
| Facilities: quantity per facility | 0 removes | — | — |

**Actions** `PUT /hostel/halls-full`, `/blocks`, `/rooms-full`, `/assets`; `POST /hostel/rooms/generate`; `POST /hostel/close?session=`; `PUT /hostel/rooms/{id}/facilities`. · **Messages** "Room saved; beds numbered"; "{n} occupant(s) are affected by the closure".

> **Screenshot Required:** Hostel inventory — `/hostel/inventory` — the rooms table and the room modal.

#### 4.15.4 Applications & waitlist

```text
Accommodation → Applications & Waitlist → /hostel/applications
```
**URL** `/hostel/applications?state=&…` · **Purpose** Review, seat, reject, correct, withdraw. · **Who** housing (menu); `OFFICE`. · **Layout** Filters Standing, Faculty, Department, Programme, Level, Search; "Waiting list" title with draw Position when `state=WAITLISTED`; rows (checkbox, S/N, Application/Position, Student, Programme, Preference, Eligibility, Standing, Allocation, actions); bulk Approve N / Waitlist N / Reject N; Download Excel / PDF.

| Action | What it does | Endpoint |
|---|---|---|
| Approve / Reject / Correction / Waitlist (row or bulk) | Review (reason for REJECTED/CORRECTION — "Say why.") | `POST …/applications/{id}/review`, `…/review-bulk` |
| Allocate | Free bed (by sex) + Reason | `POST …/applications/{id}/allocate` |
| Withdraw | — | `POST …/applications/{id}/withdraw` |
| History | Modal | — |

**Messages** "Allocated · {reference}"; "No application matches. Widen the filters."; "application % has not been approved at review".

> **Screenshot Required:** Applications & waitlist — `/hostel/applications` — the filter bar and rows with pills.

#### 4.15.5 Occupancy & check-in

```text
Accommodation → Occupancy & Check-in → /hostel/occupancy
```
**URL** `/hostel/occupancy?view=&…` · **Purpose** The bed board and student views. · **Who** housing (menu); `READERS`. · **Layout** Views Beds / Students / To check in / Checkout requested; filters Hostel, Block, Status, Faculty, Department, Programme, Level, Gender, Search; Excel/PDF; bed rows (room opens a room modal with facilities, assets, beds and occupants, maintenance, previous occupants); student rows with "Check in" or "Open". · **Actions** Links to the allocation page. · **Messages** "There are currently no beds matching these filters."

> **Screenshot Required:** Occupancy — `/hostel/occupancy` — the bed board with a room modal open.

#### 4.15.6 One allocation

```text
/hostel/occupancy → Open / Check in → /hostel/allocations/{id}
```
**URL** `/hostel/allocations/{id}` · **Purpose** Everything about one stay. · **Who** `OFFICE` (act), `READERS`. · **Layout** Header with state pill; action buttons; notices; panels The stay, Roommates, Inspections, Damage charges (Waive), Hostel clearance {ref} (items Clear / Hold / Waive / N/A; Complete clearance; Reopen; "Start clearance without inspection"), Transfer requests, Trail.

| Field (modals) | Description | Required | Validation |
|---|---|---|---|
| Check in: Condition, Remarks | Good/Fair/Damaged | — | Fee confirmed; rules accepted |
| Transfer: Free bed, Reason | — | Both | Same checks as seating |
| Cancel: Reason | — | Yes | Not CHECKED_IN |
| Checkout inspection: condition, cleanliness, Keys returned, Access card returned, Damages found, Remarks | — | — | CHECKED_IN |
| Damage charge: Asset, Damage, Estimated repair cost, Replacement cost, Charge to the student | "A charge above zero becomes a payment reference…" | Damage, Charge | ≥ 0 |
| Requirement: Remarks | For NOT_CLEARED / WAIVED | — | — |
| Transfer decision: Bed to move to / Reason | — | One | — |

**Actions** `POST /hostel/allocations/{id}/checkin|transfer|cancel|inspect|charge`; clearance item and completion endpoints; `POST /hostel/transfers/{id}`. · **Messages** "Inspection recorded; clearance opened"; "% requirement(s) still pending"; "a student checked in leaves through inspection and clearance".

> **Screenshot Required:** Allocation — `/hostel/allocations/{id}` — the action bar and the clearance panel.

#### 4.15.7 Checkout & clearance

```text
Accommodation → Checkout & Clearance → /hostel/clearance
```
**URL** `/hostel/clearance?session=` · **Purpose** Clearances, checkout requests, transfer requests, maintenance. · **Who** housing (menu); `OFFICE`. · **Layout** Tabs Clearances (n) / Checkout requests (n) / Transfer requests (n) / Maintenance (n); filters and search; Excel/PDF per tab; maintenance Update modal (State Raised/Assigned/Fixed/Closed, Priority, Assigned to, Note to the student). · **Actions** `POST /hostel/maintenance/{id}/update`; links to allocations. · **Messages** "No clearance record for {session}… A clearance starts at the checkout inspection."

> **Screenshot Required:** Checkout & clearance — `/hostel/clearance` — the Clearances tab.

#### 4.15.8 Student accommodation history

```text
/hostel/allocations/{id} → Accommodation history → /hostel/students/{id}
```
**URL** `/hostel/students/{id}` · **Purpose** Every session's stay, damage charges and trail for one student. · **Who** `READERS`. · **Layout** Read-only tables; link "Student record".

> **Screenshot Required:** Accommodation history — `/hostel/students/{id}` — the history table.

### 4.16 ICT help desk, Help & Requests, clinic

#### 4.16.1 ICT Support Desk (queue)

```text
Overview/Administration → ICT Support Desk → /helpdesk
```
**URL** `/helpdesk?…` · **Purpose** The agents' queue. · **Who** ictagent, ict, admin, super; `AGENTS`. · **Layout** KPI tiles Total tickets / New / Opened / In progress / Unassigned / High priority / Overdue / Average resolution; "With you"; filter bar (Search, Status, Category, Priority, Agent, Raised from / To; Search, Clear); queue with sort buttons (Updated / Raised / Priority / Status / Due / Number) and rows (Ticket, Requester, Category, Subject, Priority, Status, Agent, Due, Raised/updated, Take, Open); pager; "Lately on the desk"; Director-only "Agent workload" and "Tickets by category"; actions Reports and Analytics, Categories and SLAs, My Own Tickets. · **Actions** Take → `POST /helpdesk/tickets/{id}/assign {agentId: me}`.

> **Screenshot Required:** ICT Support Desk — `/helpdesk` — the KPI tiles and the queue.

#### 4.16.2 The desk's ticket

```text
/helpdesk → Open → /helpdesk/tickets/{id}
```
**URL** `/helpdesk/tickets/{id}` · **Purpose** Act on a ticket (opening the page opens a SUBMITTED ticket). · **Who** `AGENTS`. · **Layout** "Act on the ticket" (Accept the Ticket / Take It Over, Assign to an Agent / Reassign, Start Work, Resolve, Close as Resolved, Reopen, Escalate, priority select, Close on a Reason); due/first-response text; resolution note; Requester (with "Open the Student Record"), Issue details, Attachments (upload, "Internal (the requester does not see it)"), Conversation and history (Internal Note / Update to the Requester).

| Field | Description | Required | Validation |
|---|---|---|---|
| Assign: Agent, Note | Agents with open load | Agent | `is_agent` |
| Resolve: Resolution summary, Resolution details | — | Yes | ≥ 5 ≤ 300; ≥ 20 ≤ 8000 |
| Reopen / Close on a Reason / Escalate: Reason | — | Yes | ≥ 5 |
| Escalate to | Agents other than yourself, director first | Yes | — |
| Message | Internal Note or Update | Yes | "an update says something" |

**Actions** `GET /helpdesk/tickets/{id}` (auto-open); `POST …/assign`, `/status`, `/resolve`, `/reopen`, `/escalate`, `/priority`, `/comments`, `/attachments`. · **Messages** "a ticket is resolved from in progress; this one is …"; "a closed ticket is not assigned"; "the ticket is with that agent already".

> **Screenshot Required:** Desk ticket — `/helpdesk/tickets/{id}` — the action panel and the conversation tabs.

#### 4.16.3 ICT Support Reports and Settings

```text
Administration → ICT Support Reports → /helpdesk/reports ; ICT Support Settings → /helpdesk/settings
```
**URLs** `/helpdesk/reports`, `/helpdesk/settings` · **Purpose** Analytics; categories, SLA and auto-close. · **Who** ict, admin, super (`DIRECTOR`). · **Layout** Reports: filters Raised from/To, Category, Priority, Agent, Faculty, Department; tiles Tickets / Overdue / Average first response / Average resolution; "Monthly ticket volume"; breakdowns; "Tickets by agent"; "The SLA in force"; "Download the Report" (CSV). Settings: "Categories" table with New Category modal (Name*, Code, Order, Handled as, Description, What to attach, Open for new tickets, fields list with Label, Key, Type, Required, Hint, Options); "The SLA by priority" (First response (h), Resolution (h)); "Closing and notice" (auto-close days 1–90 or Off; notify agents on new). · **Actions** `POST|PUT /helpdesk/admin/categories[/{id}]`; `PUT /helpdesk/admin/settings`. · **Messages** "Every field needs a key and a label."; "Two fields share a key."; "A choice field lists its options."; `HELPDESK_SLA`.

> **Screenshot Required:** ICT Support Settings — `/helpdesk/settings` — the categories table and the SLA panel.

#### 4.16.4 Track an ICT Support Ticket

```text
/tickets → Track a Ticket → /track   (public)
```
**URL** `/track` · **Purpose** Public standing by number and email. · **Who** Public (throttled 12 / 15 min per IP and email). · **Fields** Ticket number, Email address. · **Actions** Track Ticket → `POST /api/v1/helpdesk/track`. · **Messages** "No ticket with that number was raised with that email address. Check both and try again."; "Too many lookups in a short time. Wait a quarter of an hour…"; "Closed without a resolution recorded".

> **Screenshot Required:** Track a ticket — `/track` — the result card.

#### 4.16.5 Help & requests (office desk)

```text
(no menu) → /support
```
**URL** `/support` · **Purpose** Answer students' requests addressed to the acting office. · **Who** `OFFICES` (each sees its own code; admin, super, ict see all). · **Layout** Tiles Open / Answered still open / Resolved / All; notice "A request that sits unanswered is the failure this queue exists to prevent"; table Reference, Student, Subject, Raised, Documents, State, Answer/Open; modal (detail, documents, "Your answer", checkbox "This resolves the request.", Answer and resolve / Answer, keep open). · **Actions** `POST /support/requests/{id}/answer {answer, resolved}`. · **Messages** "an answer says something".

> **Screenshot Required:** Help & requests desk — `/support` — the table and the answer modal.

#### 4.16.6 Clinic

```text
Overview → Clinic → /clinic
```
**URL** `/clinic?number=` · **Purpose** Arrival, triage, waiting list, consultation. · **Who** services (menu); `CLINIC` services, super. · **Layout** Notice "Clinical notes never leave this module"; tiles Encounters today / Awaiting triage / Referrals this month / Fitness recorded; "Patient arrives" (Number, Presenting complaint, Triage Urgent/Standard/Routine; "Add to the waiting list"; "Look the patient up"); "Booked" (Arrived); "Waiting list" (See now / Open); "Concluded today"; notice "Pharmacy stock is not on the portal"; consultation modal (Outcome*, Referred to, Fitness, Clinical note; Conclude the visit / Leave open). · **Actions** `POST /health/visits`; `POST /health/visits/{id}/open`; `POST /health/visits/{id}/conclude`. · **Messages** "Nobody carries the number X"; "the patient is already on the waiting list"; "a visit is concluded with its outcome".

> **Screenshot Required:** Clinic — `/clinic` — the arrival panel and the waiting list.

### 4.17 Documents, transcripts, certificates and identity cards

#### 4.17.1 Documents office

```text
Students → Documents Office → /credentials/documents
```
**URL** `/credentials/documents` · **Purpose** The office dashboard and certificate issue. · **Who** academic, dregistrar, records, registrar (menu); `READERS`; issue `SIGNERS`. · **Layout** Actions Requests, Issued documents, Policies & templates, Public verification page; twelve tiles; charts; "Graduates awaiting a digital certificate" (checkbox, student, programme, award, session, CGPA, class, Cleared/Held, Issue; "Issue N certificate(s)"; Excel/PDF); "Documents flagged after the record changed" (Review); revenue by month; link to "the earlier transcript queue". · **Actions** Issue → `POST /documents/certificates`; bulk → `POST …/certificates/bulk` ("One that fails the checks stops the run"). · **Messages** "No issued document is flagged".

> **Screenshot Required:** Documents office — `/credentials/documents` — the tiles and the graduates panel.

#### 4.17.2 Document requests

```text
/credentials/documents → Requests → /credentials/documents/requests
```
**URL** `/credentials/documents/requests?…` · **Purpose** The request queue. · **Who** `READERS`. · **Layout** Filters Stage, Document, Payment, Delivery, Faculty, Department, Programme, Search; rows (request ref + SLA pill, student, programme, document, payment, stage, delivery, requested; Process / Check / Release / Deliver / Open); Excel/PDF "Document Requests".

> **Screenshot Required:** Document requests — `/credentials/documents/requests` — the filter bar and rows.

#### 4.17.3 One request

```text
/credentials/documents/requests → Open → /credentials/documents/requests/{id}
```
**URL** `/credentials/documents/requests/{id}` · **Purpose** Work one request through its pipeline. · **Who** `OFFICE`; release `SIGNERS` (not the producer). · **Layout** Header with stage; action buttons; Steps; notices; validation findings; "The request"; "The document"; statement preview; "Deliveries" (Update, Resend link, Mark); "Timeline".

| Action | What it does | Endpoint |
|---|---|---|
| Validate the record | Findings (errors/warnings) | `POST /documents/requests/{id}/start` |
| Generate the document | New version numbered `PREFIX/YYYY/NNNNNN` | `…/generate` |
| Quality check | Approve / Request correction / Reject (+ note) | `…/qc` |
| Authorise and release | Second officer; opens deliveries | `…/release` |
| Mark completed / Cancel | — | `…/complete`, `…/cancel` |
| Update (delivery) | State, Courier, Tracking number, Note | `POST /documents/deliveries/{id}` |
| Resend link | Email deliveries only | `…/resend` |
| Document PDF | Office download (logged) | `/credentials/documents/register/{id}/pdf` |

**Messages** "The officer who produced a document does not release it"; "request % is not paid; processing begins at payment"; "request % is held at clearance"; `DOC_RESEND`.

> **Screenshot Required:** Document request — `/credentials/documents/requests/{id}` — the steps and the validation findings.

#### 4.17.4 Issued documents register

```text
/credentials/documents → Issued documents → /credentials/documents/register
```
**URL** `/credentials/documents/register` · **Purpose** Every issued document and the verification log. · **Who** `READERS`; reissue `SIGNERS`; revoke `REVOKERS`; clear flag `OFFICE`. · **Layout** Tabs Documents (n) / Verification log (n); filters Kind, Status, Flagged, Search; rows (kind, number, vN, Flagged, holder, programme/award/class, issued, status, verification code, "N dl · N ver", Open, PDF); modal with versions, trail and excerpts; Revoke modal (Reason*, Instrument (the minute)* placeholder "SEN/2026/118"); Reissue modal (Reason). · **Actions** `POST /documents/issued/{id}/revoke|reissue|clear-flag`. · **Messages** "Only the Registrar or the Vice-Chancellor revokes, and only citing a Senate or Council minute".

> **Screenshot Required:** Issued documents — `/credentials/documents/register` — the Documents tab with a revoked row.

#### 4.17.5 Document policies & templates

```text
/credentials/documents → Policies & templates → /credentials/documents/settings
```
**URL** `/credentials/documents/settings` · **Purpose** Policies per kind, template versions and (V759) the signature printed on the admission letter. · **Who** `CONFIG` registrar, dregistrar, academic, super (others read).

| Field | Description | Required | Validation |
|---|---|---|---|
| Label, Fee (₦), Urgent processing fee, Physical delivery fee, International delivery fee | Fee blank = fee schedule for TRANSCRIPT | — | Fee cleared when not billable |
| Standard processing (working days), Urgent processing (days) | — | — | — |
| Mini-transcript covers | current semester / selected semester / selected session / cumulative | — | CHECK |
| Billable, Self-service, Graduates only, Active | Checkboxes | — | — |
| Fields shown to a stranger on verification | holder, matricNo, programme, award, classOfDegree, faculty, department, graduationSession, graduationDate, session, level, standing, cgpa | — | Results never |
| Template: Document, Title, Subtitle, Signatory, Signatory's title, Second signatory, its title, Footer, Official remarks | New version deactivates the previous; Document lists the kinds drawn from a template, the admission letter (ADMISSION_LETTER, its remarks labelled Notes, one a line) among them | Title, Signatory, title | — |
| Admission letter signature (panel, V759): Upload a signature / Replace the signature, Remove the signature | The signature printed above the signatory the admission letter's template in force names, on every admission letter (the ones issued earlier included); shown as printed; "Other signatures held" lists any kept for a signatory the template in force does not name, each with Remove | — | PNG or JPEG by its first bytes, at most 1 MB (1,000,000 bytes), checked in the browser and again by the API; decodes; at least 60 × 20 pixels |

**Actions** `PUT /documents/policies/{kind}`; `POST /documents/templates` ("Put in force"); `GET /documents/signatures`, `GET /documents/signatures/image?name=&format=jpeg`, `PUT /documents/signatures` (upload or replace), `DELETE /documents/signatures?name=` (remove, after "Remove the signature?"). · **Messages** "You are reading these settings"; "Documents already issued keep the version they were issued with. An admission letter is printed with the version in force whenever it is opened."; "No signature uploaded: the letter leaves the space for a hand signature"; "Printed above the name on every admission letter that names this signatory, including letters already issued. If a later version of the template names someone else, upload that person's signature."; "Signature saved: every admission letter that names {signatory} prints it"; "Signature removed: the letters that name {signatory} leave the space for a hand signature"; the API's refusals `SIGNATORY_SIGNATURE_*` through the problem notice.

> **Screenshot Required:** Document policies — `/credentials/documents/settings` — the policies table and the policy modal.

> **Screenshot Required:** Admission letter signature — `/credentials/documents/settings` — the panel with a signature uploaded.

#### 4.17.6 Transcripts (legacy queue)

```text
Students → Transcripts → /credentials/transcripts
```
**URL** `/credentials/transcripts` · **Purpose** The earlier transcript queue. · **Who** academic, dregistrar, records, registrar (menu); legacy `OFFICE`/`SIGNERS`. · **Layout** Tiles Open requests / Held at clearance / Breaching SLA / Average turnaround; table Request, Student, Destination, Clearance ("3 of 3"), SLA day, Stage, Action. · **Actions** Record payment → `POST …/mark-paid`; Produce & verify → `…/produce`; Sign & release → `…/release`; "View verification" (no handler). · **Messages** "No transcript request is open… the Academic Office can raise one on a student's behalf through the API."

> **Screenshot Required:** Transcripts — `/credentials/transcripts` — the queue.

#### 4.17.7 Certificates (printed register)

```text
Students → Certificates → /credentials/certificates
```
**URL** `/credentials/certificates` · **Purpose** Printed certificates and security stationery. · **Who** academic, records, registrar (menu). · **Layout** Tiles Graduands {year} / Certificates printed / Collected / Security stock left; register (Certificate no. `MOAUM/C/YY/NNNNN`, Graduand, Award, Class, Status with Collected / Hold / Reissue); "Print a certificate" modal (Graduand, Stationery batch); notice about pre-30-December-2024 certificates issued as Benue State University; "Stationery control" (batch, serial range, issued, used, spoiled, returned; "Spoiled one"); "+ New batch" (Batch, Received on, First serial, Last serial). · **Actions** `POST /credentials/certificates`; collected / hold / reissue; batches. · **Messages** `CRED_NOT_GRADUATED`; `CRED_NOT_CLEARED`; `CRED_BATCH_EXHAUSTED`; `CRED_HOLD_SAYS_WHY`; `CRED_REISSUE_SAYS_WHY`.

> **Screenshot Required:** Certificates — `/credentials/certificates` — the register and stationery control.

#### 4.17.8 Card Printing / Card Collection / Lost & Replacement

```text
Overview → Card Printing (library) ; Services → Card Collection / Lost & Replacement (security) → /credentials/idcards
```
**URL** `/credentials/idcards` · **Purpose** Issue and report student identity cards. · **Who** library, security (menu); `ISSUERS` + super. · **Layout** Tiles Waiting for a card / Live cards / Lost or replaced / Issued today; notice on keying and release; "Waiting for a card" (search; Issue the card / Issue a replacement); "Cards issued" (card no, student, issued, valid to, Live/Lost/Replaced; Report lost via prompt). · **Actions** `POST /credentials/identity-cards/students/{id}/issue`; `…/lost`. · **Messages** "the Bursary has not cleared this student for the identity card in {session}".

> **Screenshot Required:** Card Printing — `/credentials/idcards` — the waiting list and the cards table.

#### 4.17.9 Secure recipient link

```text
(emailed secure link) → /documents/d/{token} → Open the document (PDF) → /documents/d/{token}/pdf
```
**URL** `/documents/d/{token}` · **Purpose** A recipient opens the document by an expiring token. · **Who** Public with the token (each visit spends a use). · **Layout** Green "{Kind} {number} — Issued to {holder}…" with "Open the document (PDF)" and "Verify it against the record"; or red "This link has expired" / "…used the permitted number of times" / "The document is revoked|replaced" / "This link is not valid". 

> **Screenshot Required:** Secure link — `/documents/d/{token}` — the green card.

### 4.18 Student portal

#### 4.18.1 Dashboard

```text
Start here → Dashboard → /student
```
**URL** `/student` · **Purpose** Standing, fee gate, session steps, quick tiles, notices. · **Who** student (a postgraduate sees the PG dashboard). · **Layout** Banners for ADVISED_TO_WITHDRAW / PROBATION; fee gate ("You are cleared to register" / "Action required" with "Pay now" and "See breakdown" / "What a payment releases is not yet stated for this session"); identity card with passport; "This session" steps (On the register → Course registration → Examination card); A **Summer Semester card** when the student is eligible or has selected a course (V779: category, next step, the counts of selected, pending, confirmed, not outstanding or rejected and registered courses, units and amount payable, **Print** once a course is selected, **Open**); Student details; quick tiles (My results, Fees & payments, Graduation or My documents, Deferment, Hostel, Course form — enabled only when APPROVED/LOCKED); carryover warning; "Notices sent to you". PG dashboard: coursework, research and documents summaries. **V791** The CARRY-OVER COURSES panel: *Registered Carry-Overs* is the server's count of the owed carry-overs on the current semester's registration (`registeredCarryOvers`, the registration's states read once; never a dropped or withdrawn entry, nor one passed since or cleared), linking to that semester's Course Registration; the outstanding carry-overs are named in their state's words ("… — failed on a published result.", "… — retaken {session} {semester}: result pending; still owed until a pass is published.", or "no result on the portal", "exempted, not a pass").

> **Screenshot Required:** Student dashboard — `/student` — the fee gate and the session steps.

#### 4.18.2 Fees & payments

```text
Start here → School Fees — Pay First → /student/fees
```
**URL** `/student/fees?session=&paid=` · **Purpose** The charge, references and payment history. · **Who** student. · **Layout** "Confirming your payment" card (after `?paid=`); tiles Session charge / Paid / Outstanding; status note; "The charge" (Item, Amount, Total); "Pay" (open reference with PayByCard, or the instalment chooser "First semester · ₦x" / "Full session · both semesters" / "Second semester" and "Generate a reference for ₦{amount}"); "Payment History" (Reference, Purpose, Amount, Status Paid / Awaiting confirmation / Expired, Receipt); session links. · **Actions** Generate → `POST /me/fees/references {session, amount}`; PayByCard → `POST /payments/checkout`; "I've paid — check now" → `POST /payments/verify`; Check again (reload). · **Messages** "No charge is stated for {session} yet"; "Course registration waits on this semester's school fees"; "Arrears from an earlier session stand against you…"; "the amount X is more than the balance of Y". · **Subtitle** static "2026/2027 session".

> **Screenshot Required:** Fees & payments — `/student/fees` — tiles, the charge table and the Pay panel.

#### 4.18.3 Payment receipt

```text
Payment History → Receipt → /student/receipt/{reference}
```
**URL** `/student/receipt/{reference}` · **Purpose** The receipt with a QR and check code. · **Who** student (own). · **Layout** "Payment confirmed on {date}"; the receipt document (Receipt number, Date, passport, Received from, Matriculation number, Programme, Session, Semester; Being payment for | Amount; TOTAL RECEIVED; Channel; Gateway or teller reference; Verification block with the QR and "Check code {token}"). · **Actions** Download PDF → `/student/receipt/{reference}/pdf`; Back to payments. · **Messages** "This payment is not confirmed yet".

> **Screenshot Required:** Payment receipt — `/student/receipt/{reference}` — the receipt with the QR.

#### 4.18.4 Course Registration

```text
Academic → Course Registration → /student/register
```
**URL** `/student/register?session&semester` · **Purpose** Draft, submit, add and drop. · **Who** student. · **Layout** Semester switcher (✓ for registered; warning "You have not registered First semester yet…"); gate card "You cannot register yet" (Student status, On the register, Financial clearance with "Pay ₦x", Registration window); SIWES notice, and a SIWES course locked ("SIWES fee required") until the SIWES registration fee is paid; locked/returned notices ("Submitted on … — with your Head of Department", "Approved on …" with Course form, "Returned to you" with the reason); "Add or drop courses" (Drop / Add); units meter "N of min–max credit units" (Below minimum / Over limit / Valid); "Outstanding carryovers"; "{level} Level Core Courses"; "Electives".

| Action | What it does | Endpoint |
|---|---|---|
| Save the draft | `registration.student_draft` + `student_choose` | `PUT /me/registration` |
| Submit for approval | Fee gate, unit range, deferment gate → SUBMITTED | `POST /me/registration/submit` |
| Add / Drop | Within the window | `POST /me/registration/add|drop` |

**Messages** "the first semester school fees for … are not fully paid"; "the registration carries N units; at 100 level the range is 18 to 24"; "add and drop is not open for …"; "a carryover cannot be dropped; it must be repeated". A course dropped, or taken off the registration by the Director of ICT (V772), starts unticked, so a later save never puts it back; one taken off is shown disabled with the pill Removed, its units struck through, and "Taken off your registration by the Directorate of ICT" — never ticked, never counted, not offered again in Add or drop. A past course shows the code it was taken under (V771). Since V789, a student whose transfer for academic underperformance cleared former-department carry-overs reads a note *Former-department carry-overs cleared* above the carry-over panel ("{n} carry-over course(s) of your former department were cleared by your transfer ({TCL/…}): …", with *See them*); the picker lists such a course as *CLEARED BY TRANSFER*, never tickable (`GET /me/transfer-clearance`, `GET /me/registration/carry-overs`); and "a carryover cannot be dropped" is not said of it: the add and drop panel offers **Drop** for a cleared carry-over the registration still holds (and the registered list marks it), the draft form lists and counts one today's menu no longer lists (a cleared one ICT Support placed on a ticket, say) with a **Drop** while add and drop is open, and the registration note names such courses and how each comes off (on the page while add and drop is open or when it opens; a locked registration is the semester's record: "The registration is locked: it stays on it as the semester's record, and you are not asked to take it again." and no door is promised). Since V791 each carry-over on the registration carries the server's state (`carryState`): the pill *Carry-over* (red) for one owed, *Carry-over · passed* ("passed at this sitting"), *Carry-over* with "passed later — {session} {semester}" or "cleared later by your transfer (TCL/…)" on a locked registration or an approved one whose add and drop has closed, *Not required* (muted, "Not required — passed {session} {semester}" or "Not required — cleared by your transfer (TCL/…)"), *Carry-over (declared)*, *Spillover*, *Summer course*, *Not owed now* ("Not owed now; the Academic Office reviews it"); a carry-over not required is shown before submission too ("… Remove it before you submit."), counted as the server counts it, and has **Drop** while add and drop is open ("Drop it while add and drop is open." / "Drop it when add and drop opens, or ask ICT Support to take it off (if its class already holds a mark for you, the Directorate of ICT takes it off through Course Registration Correction)."); the kept courses "count in your total until they come off" only where one of them can come off; an owed course retaken with no result yet reads "Failed {when failed} · retaken {session} {semester}: result pending". The transfer's note follows the server's state: it says to drop only a course read *Not required — cleared by your transfer* (the one the add and drop panel offers to drop), and of one read *Cleared later by your transfer* "… was owed when this registration was made and cleared later by your transfer: it stays on it as the semester's record, and you are not asked to take it again." (V791 review round 2). A spillover semester whose registration holds only courses no longer required reads *Nothing owed: course not required* and "The course on your … registration is no longer required of you (passed or cleared before it was registered), so it charges no spillover fee. Nothing is owed for the … until you register another course in it", and a registration already submitted or approved is never told it "is submitted once it is paid"; the spillover card (the dashboard and the fees page) counts such a course "1 (not required)". **ADD CARRY-OVER COURSES**: *ONLY OUTSTANDING (N)* counts the courses failed and not passed; the courses with no result on the portal are listed under "No result on the portal — add it only if you did not pass it" ("They are not counted as outstanding.").

> **Screenshot Required:** Course Registration — `/student/register` — the pick lists and the units meter.

#### 4.18.5 Course form

```text
/student/register → Course form → /student/form
```
**URL** `/student/form` · **Purpose** The approved registration as a document. · **Who** student (APPROVED/LOCKED only). · **Layout** Passport, name, matric, level, session, semester; table Course code, Course title, Lecturer, Unit, Type (carryovers first "· C/O"); TOTAL CREDIT UNITS; Verification (first 8 chars of the registration id). · **Actions** Download PDF → `/student/form/pdf`; Print. · **Messages** "The course form is issued when your registration is approved". **V791** Only an owed carry-over is marked "· C/O"; one not owed now shows its pill's words in the Type column and its line under the title. The PDF types every carry-over "Carry-over" ("Carry-over · GST" for a GST/EPS one; "Summer" for a Summer course) and writes the state under the code: "carryover" in red for one owed, otherwise in grey ("not required: passed 2024/2025 second semester", "passed later: 2025/2026 first semester", "passed at this sitting").

> **Screenshot Required:** Course form — `/student/form` — the document.

#### 4.18.6 Registration History, My Courses, a course space

```text
Academic → Registration History → /student/registration-history ; Learning → My Courses → /student/courses → /student/courses/{offering}
```
**URLs** `/student/registration-history`, `/student/courses`, `/student/courses/{offering}` · **Purpose** Registrations on record; course spaces; materials and assignments. · **Who** student (on the roll). · **Layout** History: tiles Registrations / Courses registered / Carryovers / Identifier; current session panels (Course code, Course title, Lecturer, Unit, Type, Status); "History — N earlier registrations" (text wrongly says "the Faculty Officer approved"). My Courses: one card per approved space (materials read %, assignments due) plus the history. Space: tiles; Materials (Open counts a read); Assignments with Submit/Replace modal (text and/or file ≤ 5 MB). · **Actions** `GET /me/courses/materials/{id}/content` or `POST …/read`; `POST /me/courses/assignments/{id}/submit`. · **Messages** "the assignment closed on % and the late window of % hours has passed"; "this submission is marked; it is not replaced". **V791** A carry-over's Status pill is its state (*Carry-over*, *Carry-over · passed*, *Carry-over* "Passed later — …", *Not required* with its line under the title, …), and the Carryovers tile counts those owed, passed at their sitting, passed or cleared by the transfer after it, or declared; a carry-over dropped or taken off reads "Dropped" or "Taken off" (grey) with its state's words kept under the title, and neither the Carryovers nor the Courses registered tile counts it.

> **Screenshot Required:** Course space (student) — `/student/courses/{offering}` — materials and an assignment modal.

#### 4.18.7 Timetable and Attendance

```text
Learning → Timetable → /student/timetable ; Attendance → /student/attendance
```
**URLs** `/student/timetable`, `/student/attendance` · **Purpose** Class slots and attendance rate (below 75 % "At risk"). · **Who** student. · **Layout** Read-only tables from `GET /me/timetable?semester`.

> **Screenshot Required:** Attendance — `/student/attendance` — the per-course rates.

#### 4.18.8 Results, Statement of results, Result Broadsheet, Carryover, Result Query, Examinations

```text
Academic → Results → /student/results → Semester Results → /student/results/{session}/{semester} ; Result Broadsheet → /student/broadsheet ; Carryover → /student/carryover ; Result Query → /student/query ; Learning → Examinations → /student/exams
```
**URLs** as above · **Purpose** Published results and GPA; the statement; the whole broadsheet; carryovers; a query; the examination card. · **Who** student. · **Layout** Results: notes ("Your results are withheld until your fees are settled", "N of your M courses are published", "All N courses are published under minute X — Released {date}"); tiles This semester / Cumulative / Standing / Units this semester; latest semester panel (Course, Units, Score, Grade, Points, Where it is, Taught by; Semester Results; disabled Official transcript); "Academic summary" (CUR…CGPA). Slip: GPA/CGPA banner, table, totals, "Download result slip". Broadsheet: tiles Name/Level/CGPA/Standing; per semester Course, Title, Unit, CA, Exam, Total, Grade, Point; "Print broadsheet". Carryover: note, tiles, table Course, Units, Failed in, Note; "How a repeat is scored". Since V789, while a transfer clearance is in force, a note *Former-department carry-overs cleared by your transfer* and a panel *Cleared by your transfer* (Course, Units, First failed, Last failed), read from `GET /me/carryovers/history` (`transferClearance`); *Cleared since* lists only the courses passed at a sitting (since V791 before or after the fail: "Passed at a sitting: no longer a carry-over"; one whose last result is a fail after its pass adds "Passed {session} semester {n}; a later fail does not make it a carry-over again (the Academic Office reviews it)"), and with nothing owed the Carryover page says "No published result has a fail against you in a course you have not passed. A pass at any sitting, before or after the fail, settles it."; an attempt held for the Senate reads "Held for the Senate, result pending", an exempted one "Exempted, not a pass". Query: window note; tiles; "Raise a query" (Course, Which mark EXAM/CA/ABSENT, "What you say is wrong"); "Your queries". Exams: scheme/cleared notes; per session Course, Date & time, Venue, Status; "Download exam card"; "Print the card". · **Actions** `POST /me/queries`; PDFs `/student/results/{s}/{n}/pdf`, `/student/broadsheet/pdf`, `/student/exams/card/pdf?session&semester`. · **Messages** "The query window is open until {date}"; "a query on this mark is already open"; 409 "Withheld", "Nothing published", "Not cleared for examinations". **V791** Semester Results names as carry-overs only the courses the record owes ("… will be added to your next registration automatically"), and under it the semester's failures not owed ("…: failed here, but not a carry-over now — your record does not owe it."); the Results page's note and the Carryover page say of a course retaken with its result pending "retaken {session} {semester}: result pending" (or "no result on the portal", "exempted, not a pass"), from the states `GET /me/results` sends.

> **Screenshot Required:** Results — `/student/results` — the tiles, latest semester panel and academic summary.

#### 4.18.9 Deferment (student)

```text
Academic → Deferment → /student/deferment
```
**URL** `/student/deferment` · **Purpose** Request, document, review, submit, withdraw. · **Who** student, pgstudent. · **Layout** State banner (active/approved with Approval Letter; correction/draft with Continue the Request; under review with Withdraw Request; not available with the reason; "You have used X of the Y session(s)"); three-step wizard; "Deferment history".

| Field | Description | Required | Validation |
|---|---|---|---|
| Deferment type, Academic session, Semester, Reason, Explanation | A semester / The whole academic session | Type, Session, Reason; Explanation when required | ≥ 20 characters when required |
| Supporting documents: kind, file | Medical / Financial / Official letter / Employer letter / Other | For document reasons | PDF/JPEG/PNG ≤ 5 MB, ≤ 6 |
| Declaration | "I confirm that the information provided … is accurate…" | Yes | Ticked |

**Actions** Save and Continue → `POST /me/deferments` / `PUT …/{id}`; Upload → `POST …/documents`; Submit Deferment Request → `POST …/submit`; Withdraw Request (prompt) → `POST …/cancel`; Approval Letter → `/student/deferment/letter/{id}`. · **Messages** "Deferment request DEF-… submitted successfully"; "Deferment is asked for once you are matriculated…"; "a medical deferment is supported by a document".

> **Screenshot Required:** Deferment — `/student/deferment` — the wizard's review step.

#### 4.18.10 Inter-Departmental Transfer (student) and letter

```text
Academic → Inter-Departmental Transfer → /student/transfer ; Approval letter → /student/transfer/letter/{id}
```
**URLs** `/student/transfer`, `/student/transfer/letter/{id}` · **Purpose** Apply, pay, follow the seven stages; print the letter. · **Who** student (matriculated, ACTIVE/PROBATION). · **Layout** Tiles Your department / Processing fee / Applications; "Your application" with the stages and "Pay the fee online" or "In progress — …"; "Your transfer is complete" with Approval letter; "Apply to transfer" (Course applied for, Reason, UTME score). Letter: printable approval letter (text cites Senate/SAIC and a hard-coded ₦10,000). · **Actions** `POST /me/transfer`; `POST /me/transfer/{id}/fee` then PayByCard. · **Messages** "Transfers are not open yet"; "You cannot apply to transfer right now"; "a transfer application is already in progress for this student".

> **Screenshot Required:** Inter-Departmental Transfer — `/student/transfer` — the stage tracker.

#### 4.18.11 My documents

```text
Academic → My Documents → /student/documents   (/student/transcript redirects here)
```
**URL** `/student/documents?new=` · **Purpose** Issued documents, secure links, requests and the wizard. · **Who** student, pgstudent. · **Layout** Actions Request a document, Verify a document; tiles Certificates / Transcripts & statements / Pending requests / Available downloads; "N request(s) in hand" with PayByCard; "Documents issued to you" (kind, number, issued, status, verification code, Download PDF, Secure link); "My document requests" (Timeline, Download); five-step wizard (Select document; Select delivery Digital / Physical / Both, Copies 1–10, Urgent, International; Recipient Myself / An institution / An employer / An embassy / A professional body / Another authorised recipient with Institution*, Department/unit, Recipient name, Recipient email, Their reference, Postal address*, Purpose; Review the fee; Confirm and submit). · **Actions** `POST /me/documents/requests`; `POST /me/documents/{id}/link {days:7}`; `/student/documents/{id}/pdf`; Cancel request (prompt) → `POST /me/documents/requests/{id}/cancel`. · **Messages** "Pay ₦X against reference …"; "The document was issued at once…"; "It is with Exams and Records"; "Valid for seven days; each use is logged".

> **Screenshot Required:** My documents — `/student/documents` — the issued list and the wizard's first step.

#### 4.18.12 Wallet & Funding

```text
Services → Wallet & Funding → /student/wallet
```
**URL** `/student/wallet?session=` · **Purpose** Balance, sources, apply, top up, withdraw. · **Who** student, pgstudent. · **Layout** Tiles Wallet balance / Funded / Applied to your invoices / Outstanding on your account; funding by source; NELFUND status note; position note with "Apply ₦x to {session}"; "Wallet statement"; "Top up the wallet" (Amount; "Generate the reference"; PayByCard); "Withdraw to your bank account" (Amount, Bank, Account number, Account name; "Request the withdrawal"). · **Actions** `POST /me/wallet/apply`, `/topup-reference`, `/withdrawal`; V795: `POST /me/outstanding-fees/wallet` (one session), `/me/outstanding-fees/wallet-all` (oldest first). · **Messages** "Your wallet covers what you owe"; "Not available yet" + reason; "Withdrawal of ₦x requested — the Bursary will review it."; V795: the panel "Fees owed from earlier sessions" (the automatic use in words, as it stands for the student; per session "Apply ₦x to {session}", "Payment under review", "A payment is already on its way", "Settled with the Bursary", "Your wallet's money cannot pay this session" or "Nothing on your wallet: pay this session on your Fees page"; "Not for the sessions above: …"); "₦x applied to your {session} school fees (receipt …)"; the refund panel titled "Refund of your own money", "NELFUND refund" or "Refund".

> **Screenshot Required:** Wallet & Funding — `/student/wallet` — tiles, the sources and the statement.

#### 4.18.13 Hostel (student)

```text
Services → Hostel → /student/hostel
```
**URL** `/student/hostel?session=` · **Purpose** Apply, pay, accept, check in, transfer, checkout, maintenance, letters. · **Who** student. · **Layout** Session select; one status notice by state (with the buttons that state allows); Steps Applied → Allocated → Fee paid → Accepted → Checked in → Checkout → Cleared; "Apply for accommodation" (Hall preferred, Room type preferred, Block preferred, Priority category, "What the category rests on", Special or medical accommodation need, Preferred roommate, Roommate note); "My allocation"; "Roommates"; "Maintenance and complaints" (fault kind, Urgency, What is wrong; "Send to the housing desk"); "Transfer requests"; "Hostel clearance"; "Hostel rules and regulations"; "Accommodation history"; "Trail"; modals (rules acknowledgement, decline/withdraw reason, transfer request, checkout request). · **Actions** `POST /me/hostel/apply-full`, `/fee-reference`, `/accept {rulesVersion}`, `/decline`, `/transfer`, `/checkout`, `/maintenance-full`; letters `/student/hostel/letter`, `/student/hostel/clearance`. · **Messages** "Hostel application submitted successfully."; "You are not eligible to apply this session" + reason; "A bed is held for you — N hours to pay"; "the hostel rules (version %) are acknowledged before the allocation is accepted".

> **Screenshot Required:** Hostel (student) — `/student/hostel` — the status notice, steps and application form.

#### 4.18.14 Library (student)

```text
Services → Library → /student/library
```
**URL** `/student/library?q=` · **Purpose** Loans, fines, reservations, catalogue. · **Who** student, pgstudent. · **Layout** On loan (Renew), Fines ("Generate the reference", then pay on Fees), Reservations, catalogue search with "Join the waiting list". · **Actions** `POST /me/library/loans/{id}/renew`, `…/fine-reference`, `POST /me/library/reservations`. · **Messages** "an overdue item is returned, not renewed"; "a copy is on the shelf; borrow it rather than reserving it".

> **Screenshot Required:** Library (student) — `/student/library` — loans and the catalogue search.

#### 4.18.15 Identity card (student)

```text
Services → Identity Card → /student/idcard
```
**URL** `/student/idcard` · **Purpose** The card as issued and the printable copy. · **Who** student, pgstudent. · **Layout** Status note; "Your identity card" (front and back preview; Card number, Valid to, Faculty, Department); "Open the printable copy" (ISSUED only); "Report it lost" (prompt); "Request a replacement" (→ Help & Requests); "Cards" (Card, Issued, Valid to, State). · **Actions** `POST /me/id-card/lost`; PDF `/student/idcard/pdf`. · **Messages** "A card is made after matriculation"; "Your card waits on the Bursary's clearance"; PDF 409 "No identity card issued".

> **Screenshot Required:** Identity card — `/student/idcard` — the preview and the Cards table.

#### 4.18.16 Health (student)

```text
Services → Health → /student/health
```
**URL** `/student/health` · **Purpose** Book or cancel an appointment, consent and restrict, read visits and the access log. · **Who** student, pgstudent. · **Layout** Appointment form and list; consent (blood group, genotype, allergies) and restrict; visits with outcomes and referrals; "who read your record". · **Actions** `POST /me/health/appointments`, cancel, `PUT /me/health/consent`, restrict. · **Messages** "choose a time ahead"; "an appointment already stands; cancel it before booking another".

> **Screenshot Required:** Health — `/student/health` — the booking form and visit list.

#### 4.18.17 Help & Requests (student)

```text
Services → Help & Requests → /student/support
```
**URL** `/student/support` · **Purpose** A request to one of eight offices with documents. · **Who** student, pgstudent. · **Layout** "Your requests" (Reference, Subject, Office, Raised, Documents, Status); "Raise a new request" (office pills; "What is the problem?"; "Anything more the office should know"; "Supporting documents" PDF/JPEG/PNG ≤ 2 MB, up to six; "Submit request"). · **Actions** `POST /me/requests` (+ `…/{id}/documents`). · **Messages** "Request SR-… is with {office} — N document(s) attached"; "five requests are open already".

> **Screenshot Required:** Help & Requests — `/student/support` — the office pills and the form.

#### 4.18.18 Profile, Biodata, Notifications

```text
Account → Profile → /student/profile ; Biodata → /student/biodata ; Notifications → /student/notifications
```
**URLs** `/student/profile?change=`, `/student/biodata`, `/student/notifications` · **Purpose** Contact and password; biodata sections; notices. · **Who** student, pgstudent. · **Layout** Profile: Phone, Personal email, Contact address; Current/New password; read-only Registry fields ("On the register since" always "—"); Biodata: the shared component (open fields save; locked refused); Notifications: list and "How we reach you" (channels always on). · **Actions** `PUT /me/contact`; `POST /student-auth/change-password`; `PUT /me/biodata/{field}`. · **Messages** "Choose your own password before you go on"; `STU_PHONE` "A Nigerian mobile number is eleven digits beginning with a zero."; `STU_FIELD_LOCKED`.

> **Screenshot Required:** Profile — `/student/profile` — the contact form and password fields.

#### 4.18.19 Graduation & Clearance (student)

```text
Graduation → Graduation & Clearance → /student/graduation   (UG: dashboard tile)
```
**URL** `/student/graduation` · **Purpose** The steps to the certificate and the eight-unit convocation clearance. · **Who** student, pgstudent. · **Layout** Steps (audit → Senate → cleared by every unit → certificate printed → collected); tiles; award panel; "Clearance for convocation" table; certificate panel. · **Actions** None.

> **Screenshot Required:** Graduation — `/student/graduation` — the steps and the clearance table.

#### 4.18.20 Course Registration & Results, Academic Progress, Research & Thesis (postgraduate)

```text
Academic → Course Registration & Results → /student/pg-courses ; Academic Progress → /student/pg-progress ; Research → Research & Thesis → /student/research
```
**URLs** `/student/pg-courses`, `/student/pg-progress`, `/student/research` · **Purpose** PG registration and results; eligibility checklist; the research record and documents. · **Who** student (POSTGRADUATE). · **Layout** Coursework: Session text box, Semester; "Results" (GPA/CGPA, Units passed, Standing); "Course registration" (checkboxes, Mode Full-time/Part-time, "Register these courses / Update registration"). Progress: tiles Units earned / Courses passed / CGPA / Graduation; meter; "Graduation eligibility" checklist (MET / PENDING / NOT_MET) — advisory. Research: progress steps; Supervision; Panel; Viva note; "Topic & proposal" (Research topic, Save topic, Submit proposal); "Documents" (kind, PDF/.docx ≤ 25 MB, Note, Submit Document); Milestones. · **Actions** `POST /pg/coursework/register`; `POST /pg/research/me/proposal`, `…/me/documents`. · **Messages** "Your registration is endorsed… Write to the department to change it."; "No courses listed for this semester yet"; "The topic can no longer be changed here once the proposal is approved."; "The draft is submitted for examination once your title is registered."

> **Screenshot Required:** Research & Thesis — `/student/research` — the progress steps and the documents panel.

#### 4.18.21 Summer Semester (student)

```text
Academic → Summer Semester → /student/summer         (only while the Summer is the student's)
Summer card on /student → Open | Print
```
**URL** `/student/summer?session=` · **Purpose** Select the courses the student believes they still owe, pay, follow each one's verification, print the confirmation (V735, V779). · **Who** student (undergraduate, regular programme, final-year, spillover or authorised); the menu item is shown by `registration.summer_area`. · **Layout** Four tiles (Summer and period; You, a category pill; Selected "N courses · U units"; Owed now and paid); the next-step note; the note on earlier results where nothing is detected; the period; **Fees and itemised calculation** (the programme fee, a row for each course, the formula, the total, the Pay block); **Select your courses** (search; Level, Semester and Show filters; rows grouped under "NNN Level"; columns Course, Title with the course as taken, Units, Level, Semester, Result evidence, Status, Fee, reason); a sticky bar "N selected · U units · ₦formula" with **Select N courses**; **My selections** (code, title, units, original semester and session, registration category, registration status, verification status with its source, reason, the Office's question and a reply box, Remove, totals); the registration and its confirmation; payments. A course whose evidence reads *Result on record: passed* has a tick box like any other (V799): ticking it chooses it over the pass, and the Academic Office decides it. A course the Academic Office rejected or found not outstanding has a tick box too (V807): the row shows the Office's decision and reason, and ticking it chooses the course again, which sends its selection back to Pending verification; a credit of the same fee still held pays it at once. A course the portal itself took back from the results reads *Found not outstanding from your results: you may choose it again* in the Status column. A course has no tick box, and reads *Found not outstanding by the Academic Office* or *Rejected by the Academic Office*, only where a paid one has left the student's pool (an unpaid one is not listed) or the Director of ICT's removal of it stands (the student is told to ask their department, which asks the Academic Office to reopen it, V808, once the pool holds the course; the course has a tick box once reopened, while the registration is open).

| Action | What it does | Endpoint |
|---|---|---|
| Select N courses | At most 30 different a call, each with an optional "Where did you owe it?" | `POST /me/summer/select` |
| Remove | An unpaid course | `POST /me/summer/unselect` |
| Pay | The reference for what is owed now | `POST /me/summer/reference` |
| Reply | The student's note on a selection | `POST /me/summer/note` |
| (after the page renders) | Read the evidence again; the page reads itself again only if something changed | `POST /me/summer/reconcile` |
| Print | The Summer Semester Registration Confirmation / Selection Summary | `GET /me/summer/confirmation` and `/student/summer/confirmation/pdf` |

**Messages** the next-step sentences ("Pay ₦70,000 to register the courses you selected."; "N course(s) registered, M waiting for the Academic Office to verify."; "Nothing more can be selected now."; "The Bursary has not published the Summer Semester fees yet."); "… is not a course you may register in the Summer Semester (it is not in your programme's structure, nor among your outstanding or authorised courses)"; "… cannot be registered (already selected)"; "Select up to 30 at a time; select the rest afterwards".

> **Screenshot Required:** Summer Semester — `/student/summer` — the picker, the itemised calculation and "My selections" with their verification pills.

### 4.19 Reports, registers and statistics

#### 4.19.1 Reports & returns

```text
Reports → Reports & Returns → /reports
```
**URL** `/reports?session=` · **Purpose** The due register, registers, kept copies, standard reports, trends. · **Who** seventeen offices (menu); readers per §3.54 (dean, facultyofficer, hod refused for the due register and snapshots). · **Layout** Tiles Overdue / Due within 30 days / Kept copies / Filed; "Due register" (Return, Owner, Frequency, Last due, Next due, State, Run/Open); "Session" (Reporting session); "Registers — view all"; "Kept copies" (Return, Period, Rows, Taken · by, Code, Filed, Open); "Standard reports"; Trends; "Enrolment by faculty". · **Actions** Run → `/reports/{slug}/view`; Open kept copy → `/reports/snapshots/{id}`. · **Messages** State pills "Overdue · n days", "Due today", "Due in n days", "Kept · not filed", "Filed", "On demand".

> **Screenshot Required:** Reports & returns — `/reports` — the due register.

#### 4.19.2 A return view (twelve slugs)

```text
/reports → Run → /reports/{admissions|enrolment|registration|carryovers|staff-ratio|postgraduate|revenue|funding|expenditure|income-expenditure|students|staff}/view
```
**URL** `/reports/{slug}/view?session=&sem=&due=` · **Purpose** The return as a branded document. · **Who** The slug's readers (`ENROLMENT_READERS`, `REVENUE_READERS`, `PG_READERS`, `STAFF_RATIO_READERS`; registers' readers), cut to scope. · **Layout** `ReportDoc` outside the Shell: crest, University name, title, subtitle (scope label), session, table with totals, footing note, "Issued by the portal on <date> · <office>", serial `MOAUM/RPT/yyyymmdd/hhmmss`; toolbar "← All returns", "Keep a copy", "Download Excel", "Print / Save as PDF". · **Actions** Keep a copy → `POST /reports/snapshots` ("Copy kept · verification code XXXX · open the kept copy"); Download Excel (crest-branded workbook built in the browser); Print. · **Messages** "Your office reads this return; the office that owns it keeps and files the copy."; the registration return's footing changes when no clearance scheme is in force.

> **Screenshot Required:** A return view — `/reports/enrolment/view` — the document with the toolbar.

#### 4.19.3 Kept copy

```text
/reports → Kept copies → Open → /reports/snapshots/{id}
```
**URL** `/reports/snapshots/{id}` · **Purpose** The snapshot as taken; filing; emailing. · **Who** snapshot `READERS`. · **Layout** The document ("Kept copy · taken <date> by <name> (<office>) · filed with <body> on <date> / not yet filed. Verification code <code> — check it at /verify/report/<code>"; serial `MOAUM/RPT/<code>`); toolbar "← All returns", status line, "Mark as filed" (modal "Filed with" with a datalist NUC / JAMB / Council / State treasury / Senate / Management / School Board; Note), "Email this return" (To — comma-separated; Message), "Download Excel", "Print / Save as PDF"; dispatch list. · **Actions** `POST /reports/snapshots/{id}/file`; `POST /reports/snapshots/[id]/email` (frontend builds the PDF and workbook) → `POST /api/v1/reports/snapshots/{id}/email`. · **Messages** "This snapshot is already filed, or does not exist"; "Give at least one email address"; "At most twenty recipients at a time".

> **Screenshot Required:** Kept copy — `/reports/snapshots/{id}` — the document header and toolbar.

#### 4.19.4 Student register and Staff register

```text
Reports → Student Register → /reports/students ; Staff Register → /reports/staff
```
**URLs** `/reports/students?…`, `/reports/staff?…` (print views `/reports/students/view`, `/reports/staff/view`) · **Purpose** Whole-register views, filterable, paged, exportable. · **Who** seventeen offices; registers `READERS` (scope cut for dean, facultyofficer, hod). · **Layout** Filter panel (students: Faculty, Department, Programme, Level, Sex, Status, Entry mode, Entry session; staff: Faculty, Department, Rank, Category, Status, Office held) and Search; buttons Search, Clear filters, "Download Excel (n rows)", "Print / Save as PDF"; tiles; table paged 100 (Previous/Next); rows open the student/staff modals. · **Actions** `GET /reports/registers/{kind}?…&page&size=100`; Excel fetches every row 500 at a time (`students-register-<date>.xlsx` / `staff-register-<date>.xlsx`, 16 staff columns); print view caps at 5 000 rows (PARTIAL beyond). · **Messages** "The export stopped after…"; "No member of staff on the register matches these filters."

> **Screenshot Required:** Student register — `/reports/students` — filters, tiles and the paged table.

#### 4.19.5 Student Statistics and the students behind a figure

```text
Overview → Student Statistics → /stats → (any figure) → /stats/students?which=
```
**URLs** `/stats?session=&semester=&fac=&dept=&prog=&level=&status=&degree=`, `/stats/students?which=&q=&page=` · **Purpose** The V257 engine and its drill-down. · **Who** fourteen offices (menu); stats `READERS`; amounts for `MONEY` offices. · **Layout** Stats: PageHead "Student Statistics" with actions Paid Not Registered / Not Paid / All Students; scope filter bar; StatTiles; donuts Payment status (with the registration-closes date) and Registration status; bar panels by faculty, department, programme, degree type; tables By faculty / department / programme / degree type; "Quick actions". Detail: breadcrumb; PageHead with Export Excel / Export PDF / Back to Statistics; Search and Figure select; table (S/N, Student, Programme, Level, Fees pill, [Payable, Paid, Outstanding], Last payment + reference, Registration pill, Registered date, Open); 50 per page. · **Actions** Exports (`brandedXlsx`/`brandedPrint`, serial `MOAUM/STAT/…`, S/N first, names A–Z). · **Messages** "No students found".

> **Screenshot Required:** Student Statistics — `/stats` — the tiles and the two donuts.

### 4.20 Public verification pages

#### 4.20.1 Verify a payment (landing) and receipt verification

```text
/login → Verify a payment or receipt → /verify → /verify/receipt/{reference}?c=
```
**URLs** `/verify`, `/verify/receipt/{reference}` · **Purpose** Check a receipt against the Bursary's ledger. · **Who** Public. · **Layout** `/verify`: fields Reference or receipt number (placeholder "e.g. MOAUM-FEE-370000-6912 or RCT-2025-00001") and Check code (placeholder "e.g. 185A1F24C8C3"); "Verify payment"; camera Scanner ("That QR is not a MOAUM verification code."). Receipt page: "Receipt verification" card — green "Genuine — this receipt is on the Bursary's ledger" with photo and a table (Received from, Matriculation number, Programme, Level, Being payment for, Session, Semester, Amount, Channel, Confirmed on, Receipt number) or red "Not verified — No confirmed receipt matches this code…". · **Endpoint** `GET /api/v1/verify/receipt/{reference}?c=`.

> **Screenshot Required:** Receipt verification — `/verify/receipt/{reference}?c=` — the genuine card.

#### 4.20.2 Examination card, registration and results verification

```text
(QR on the card / course form / statement) → /verify/exam ; /verify/registration ; /verify/results   (?m=&s=&sem=&c=)
```
**URLs** as above · **Purpose** Genuine examination card (name, photo, programme, level, cleared, courses), course form (APPROVED/LOCKED registration with courses and units; for semester 3 of a Summer student each course also carries its verification word, V779: "Pending verification" or "Confirmed outstanding", never "carry-over" for a pending one; since V791 a carry-over is typed "Carry-over" as the PDF types it, with a muted "On the record now: …" line under one not owed now, the state alone), statement of results (published grades, GPA, CGPA, class of standing, Senate minute). · **Who** Public with the SHA-256 check code. · **Layout** The shared card ("Genuine statement — this is the University's record" / "Not verified"). · **Endpoints** `GET /api/v1/verify/exam|registration|results`.

> **Screenshot Required:** Results verification — `/verify/results?m=&s=&sem=&c=` — the genuine card with grades.

#### 4.20.3 Kept-return verification

```text
(footing of a kept copy) → /verify/report/{code}
```
**URL** `/verify/report/{code}` · **Purpose** A kept return: title, scope, period, taken when and by which office, rows, totals, filed. · **Who** Public. · **Endpoint** `GET /api/v1/verify/report/{code}`.

> **Screenshot Required:** Kept-return verification — `/verify/report/{code}` — the card with the return's rows.

#### 4.20.4 Post-UTME slip verification

```text
(QR on the slip) → /verify/putme/{token}
```
**URL** `/verify/putme/{token}` · **Purpose** "Post-UTME examination slip verification". · **Who** Public. · **Layout** Green "Genuine slip — this is the University's record" (photo, name, application/JAMB numbers, programme, exam, Batch, Day, Time, Centre, Room, Seat, Attendance, "Checked in at …"); red "Genuine slip — but the batch is postponed/cancelled"; red "Not verified — No published examination slip matches this code". · **Security** No rate limit.

> **Screenshot Required:** Slip verification — `/verify/putme/{token}` — the genuine card.

#### 4.20.5 Hostel allocation verification

```text
(QR on the allocation letter / clearance certificate) → /verify/hostel/{ref}
```
**URL** `/verify/hostel/{ref}?c={code}` (V359: the check code from the QR; without it "This letter carries no check code" and nothing about the student) · **Purpose** "Hostel allocation verification" for the porter. · **Who** Public. · **Layout** Green "Genuine — this is the University's record" with photograph and cells Hostel, Block · floor, Room, Bed, State, Stay, Checked in, Clearance; or red "Not verified — No hostel allocation matches this reference. Treat the letter as not genuine." · **Security** No check token and no throttle over a sequential reference.

> **Screenshot Required:** Hostel verification — `/verify/hostel/{ref}` — the genuine card.

#### 4.20.6 University document verification

```text
/student/documents → Verify a document / Documents office → Public verification page → /verify/document?key= ; /verify/document/{key}
```
**URLs** `/verify/document`, `/verify/document/{key}` · **Purpose** Verify a certificate, transcript or statement by code or number. · **Who** Public (40 lookups / 15 min per IP). · **Layout** Field "Verification reference or document number"; "Verify document"; answers "VALID DOCUMENT — authentic and currently valid" / "REVOKED — this document was officially revoked" (date, instrument) / "REPLACED — a later version of this document is the official one" / "NOT FOUND — no document bears this reference" / "INVALID — the document could not be validated"; Document type, Number, Status, Issued on, Version, Issued by, Issuing institution and the policy's public fields; footer "Only fields the University has approved for public disclosure are shown." · **Endpoint** `GET /api/v1/verify/document[?key=|/{key}]`. · **Messages** "Too many verifications from this source; try again in a few minutes."

> **Screenshot Required:** Document verification — `/verify/document/{key}` — a VALID DOCUMENT answer.

---

## 5 Dashboards and KPIs

Every tile is computed on request from the modules' own tables (a *read model*); nothing is stored separately. Tiles marked **hard-coded** or **placeholder** do not read data. "Who sees it" names the office whose home renders the dashboard; the API guard of the underlying endpoint is given where it is narrower.

### 5.1 Home dashboards at `/`

| Dashboard | Metric | Definition | Data source | Who sees it |
|---|---|---|---|---|
| Platform | The service | up/down and the running commit | `GET /platform/status` (public) | ict, super |
| Platform | The database | reachable, migrations applied, latest migration | `platform/status` | ict, super |
| Platform | 2025/2026 admission settings | state of that session's admission settings — **hard-coded label** | `platform/status.admissionSettings2025_2026` | ict, super |
| Platform | Acting as | the acting office | `iam/me` | ict, super |
| Platform | Course-structure coverage | totals, by faculty, pending programmes | `GET /catalogue/upload-coverage` | ict, super (also admin, academic, registrar, dregistrar, dvc, vc, hod, dean by guard) |
| Platform | People and access | people on record, with a sign-in, live grants, grants ending within 30 days | `iam/persons`, `iam/office-assignments` | ict, admin, super, registrar, dregistrar |
| Platform | The outbox | email/SMS provider wired (relay URLs only), waiting / sent / failed / sent in the last day, recent 50 | `GET /platform/notices` | ict, super |
| Registrar | Students on the register | `people.student` rows in scope | `GET /student/students` | registrar |
| Registrar | Staff on the register | persons with a staff number, and with accounts | `GET /iam/persons` | registrar |
| Registrar | Senate business | score sheets in workflow | `GET /results/sheets` | registrar |
| Registrar | Credentials in hand | issued credentials | `credentials` reads | registrar |
| Registrar | Registry business table | admissions cycle, matriculation, convocation; "name of the University" — **static row** | admissions, matriculation, graduation reads | registrar |
| Registrar | Council and Senate table | "—" / "No sitting recorded" — **placeholder** | none | registrar |
| Registrar | NDPA return due 31 March | **static note** | none | registrar |
| Academic | Committed admission list | committed CAPS rows | admissions cycle | academic, dregistrar, records, dvc |
| Academic | Registration, by faculty | registered per faculty; "Blocked at the Bursary" column is "—" (**placeholder**) | registration reads | same |
| Academic | Credentials in hand | issued documents; "Public verification arrives with its module" row is **stale** | credentials reads | same |
| Bursar | Collected this session | confirmed school-fee references of the session | `GET /finance/bursary` `fees_collected` | bursar |
| Bursar | Collected today | today's confirmations and count | `finance/bursary.today`, `today_count` | bursar |
| Bursar | Exceptions open | unresolved gateway exceptions; hanging count | `GET /payments/bursary` | bursar |
| Bursar | Gateways live | wired gateways with mode | `payments/bursary` | bursar |
| Bursar | Collection by faculty | students, paid students, collected, due per faculty | `finance.collection_by_faculty(session)` | bursar |
| Bursar | The desk table | fee schedule and scheme, references awaiting confirmation, hanging, bank credits; **NELFUND and Held scripts pills always "Open" (hard-coded)** | mixed | bursar |
| Bursar | Recent confirmations | last seven days of the day book | `finance/bursary.recent` | bursar |
| Lecturer | Sheets, spaces, SIWES students | own sheets by stage, own course spaces, assigned SIWES students | `results/mine`, `lms/teaching`, `siwes/mine` | lecturer |
| HOD | Registrations to approve | SUBMITTED registrations of the department | `GET /hod/dashboard` | hod |
| HOD | Courses without a Lecturer | offerings with no lead | `hod/dashboard` | hod |
| HOD | SIWES without a supervisor | registered SIWES students unassigned | `hod/dashboard` | hod |
| HOD | Result sheets in progress | sheets not PUBLISHED | `hod/dashboard` | hod |
| HOD | Students / Courses / Result queries / Student requests | department counts | `hod/dashboard` | hod |
| HOD | Cleared for registration / owing | students by `finance.semester_cleared`, with downloadable lists | `GET /hod/fees?which=cleared|owing` | hod |
| HOD | At-risk students | PROBATION standing | `hod/dashboard` | hod |
| HOD | Lecturers' loads; allocation history | per lecturer | `hod/dashboard`, `allocation/history?scope=department` | hod |
| Dean | Registration by department; result pipeline; unallocated offerings; at-risk students | faculty-scoped counts | `GET /dean/dashboard` | dean, facultyofficer |
| Exams | Sheets at VERIFICATION and the monitor | scope counts | `results` reads | exams, facultyexams |
| HR | Staff on the establishment | employments serving today (V770: ACTIVE, or ending by an exit still to take effect, not suspended) | `GET /hr/dashboard` | hrm |
| HR | Leave to decide | REQUESTED leave | `hr/dashboard` | hrm |
| HR | Instruments to issue | APPROVED movements | `hr/dashboard` | hrm |
| HR | Open vacancies (n shortlisted) | OPEN vacancies | `hr/dashboard` | hrm |
| HR | Latest pay run footer | period, state, staff, net | `hr/dashboard` | hrm |
| Housing | Beds, occupancy, applications, waiting at the desk | as §5.2 Hostel | `hostel/sessions/{s}/dashboard` | housing |
| Clinic | Encounters today / Awaiting triage / Referrals this month / Fitness recorded | `health.visit`, `appointment`, `profile` | `GET /health/desk` | services |
| Security | Posture tiles | as `/security` | `GET /governance/security` | security |
| Audit | Posture tiles + recent activity (12 rows) | as `/security` + `audit/entries?limit=12` | `governance/security`, `audit/entries` | audit, deputyaudit |
| SIWES | Students / Supervisors assigned / Score sheet / Course | current SIWES offering | `siwes/offerings` | siwes |
| PG School | Applications / Awaiting the School / Offered / To admit / PG students; pipeline Active students / On research / Awaiting defence / Finishing / Graduation eligible / Graduated; latest applications; by programme | `admissions.pg_*` | `GET /pg/dashboard` | pgschool |
| PG Secretary | To register / Fees to confirm / Exams pending / Clearances; the three lists | PG tables | `GET /pg/secretary/dashboard` | pgsecretary |
| Generic Office | Session 2026/2027 — **hard-coded placeholder** | none | none | any office without a dashboard |
| Every management dashboard | StatsPanel (All students / School fees paid / Course registered / Paid but not registered / Not paid / No charge stated / Not registered) | `reporting.student_positions` | `GET /stats/students/summary` (stats `READERS`; amounts for `MONEY`) | Platform, Registrar, Academic, Bursar, HOD, PG dashboards, Overview, College dashboard |

### 5.2 Module dashboards

| Screen | Metric | Definition | Data source | Who sees it |
|---|---|---|---|---|
| `/admin` | Students / Result sets past Senate / Collected this session / Fees outstanding (per scope) | `people.student` ACTIVE; PUBLISHED sheets over expected; `finance.collection_by_faculty` | `GET /reporting/overview` | admin (`MANAGEMENT`) |
| `/admin` | Academic pipeline donut; Money table; By faculty bars | approved / in chain / never submitted; ledger links | same | admin |
| `/overview` | Students on the register; Result sets expected; Past Senate (%); Never submitted | `ReportingController.overview`: expected = MAIN sheets, submitted = stage ≠ ENTRY, approved = PUBLISHED | `reporting/overview` | vc, dvc, registrar, admin |
| `/overview` | Returns overdue / Returns due within 30 days | `reports.due_register` | `GET /reports/due` | same (snapshot `READERS`) |
| `/overview` | Donuts, results by faculty, week by week, students by faculty, grade spread A–F | weekly cumulative `submitted_at`/`published_at`; grades banded on `grace_total` at 70/60/50/45/40 on PUBLISHED sheets | `reporting/overview` | same |
| `/people` | Accounts / Staff accounts / Holding two offices / Grants expiring in 30 days | `iam.credential`, `iam.office_assignment` | `iam/persons`, `iam/office-assignments` | super, ict, admin |
| `/notices` | Waiting / Sent today / Failed / Sent, all time | `platform.notice.state` | `platform/notices` | ict, super (+ admin, registrar by guard) |
| `/api-keys` | Consumers / Live keys / Due for rotation | `apimgmt.*` | `apimgmt/consumers` | ict, admin, super |
| `/audit` | Entries on the record / Today / Actors today / Refusals today | `audit.entries` + sign-in events; refusals = action ILIKE '%REFUS%' + failed sign-ins | `audit/entries`, `audit/facets` | `OVERSIGHT` |
| `/security` | Audit entries (shards) / Unattached tables / Failed sign-ins 7 days / Last audit entry | `audit.chain_head`, `audit.unattached()`, `iam.sign_in_event` | `governance/security` | as guard |
| `/governance` | Processing activities / DPIAs outstanding / Open subject requests / Overdue requests | `governance.*` | `governance/register`, `dsr` | `READERS` |
| `/disaster-recovery` | Last restore verification / Last full DR drill / Drills on record / Failed drills | `governance.dr_drill` | `governance/dr` | ict, super |
| `/readiness` | Ready / Blocking / To review / Total checks | eleven gates | `platform/readiness` | as guard |
| `/calendar` | Current session / Current semester / Registration / Score sheets due | `policy.*` | `calendar` | any |
| `/catalogue` | Courses owned / Live / Awaiting approval / Live, no lecturer | `catalogue.course`, `offering` | `catalogue/courses?dept=` | `OWNERS`/`READERS` |
| `/catalogue/structure` | Courses bound / Levels / Borrowed / Without a semester | `catalogue.course_offer` | `catalogue/structure?prog=` | same |
| `/allocate` | Courses / Unassigned / No second examiner / Lecturers | `catalogue.offering` | `allocation?dept=` | `ALLOCATORS` |
| `/registration/class-list` | Registered / owning department / Other programmes / Cleared to sit | roll + `clearance.is_clear(…,'EXAMINATION')` | `registration/class-list` | `READERS` |
| `/lms/{offering}` | Materials published / Assignments / Submissions / Never opened the space | `lms.*` | `lms/offerings/{id}` | `TEACHERS` |
| `/library/circulation` | Copies in stock / On loan / Overdue / Fines unpaid | `library.*` | `library/desk` | `DESK`/readers |
| `/siwes` | Students / Supervisors assigned / Score sheet / Course | `assessment.siwes_supervisor`, `score_sheet` | `siwes/offerings` | `ASSIGNERS` |
| `/admissions` | Applications / Screened / Offers issued / Accepted | `admissions.application`, `candidate` | `admissions/sessions/{s}/cycle` | `READERS` |
| `/admissions` (desk) | Admitted applicants / References open / Documents to review / Decisions entered | applications | `…/applicants` | `READERS` |
| `/admissions/putme` | Eligibility counts, batches, checked in; validation errors/warnings | `putme_*`, `screening_*` | `…/putme` | `READERS` |
| `/pg/portal` | Programme / Application fee / Documents n/7 / Stage | own application | `pg/me` | applicant |
| `/admissions/postgraduate` | Applications / Submitted / Dept recommended / Faculty recommended / Offered / Admitted | `pg_application.state` | `pg/applications?session=` | `READERS` |
| `/admissions/postgraduate/students` | PG students / PGD / Master's / Doctoral / On probation | register + `pg_cgpa` (probation < 2.50) | `pg/students` | `READERS` |
| `/admissions/postgraduate/research` | In the pipeline / Supervision / Proposal / Seminar & title / Examination / Awarded | `pg_research.stage` | `pg/research` | `SCHOOL` |
| `/admissions/postgraduate/board` | Awaiting the Board / With Senate / Awarded | CLEARED / AWARD_RECOMMENDED / AWARDED | `pg/research` | `SCHOOL` |
| Secretary desks | To register / Registered / Part-time / Lapsed; Courses sat / Results recorded / Results awaited / Candidates; To Senate / Awarded / Coursework results / Pending computation | PG tables | `pg/secretary/*` | `READERS` |
| `/examiners` | Examiners (active · awaiting activation) / Assigned projects / Pending reviews / Submitted (locked · avg days) | `extexam.*` within reach | `examiners/dashboard` | `DESK` |
| `/examiners/assignments` | Assignments shown / Pending / Overdue / Submitted (locked) | `extexam.assignment` | `examiners/assignments` | `DESK` |
| `/examiner` | Assigned projects / Pending reviews (not started · in review) / Submitted / Overdue | own assignments | `examiners/me` | extexaminer |
| `/students` | Migrated: On the register / Cleared everywhere / Not yet cleared; Voluntary withdrawals: Due now / Closed so far | `student/students/migrated`, `voluntary-withdrawals` | as named | academic, registrar, dregistrar, ict, super |
| `/students/biodata-changes` | Awaiting evidence / Approved / Refused / Self-service changes | `people.biodata_change` (always empty) | `student/biodata-changes` | readers |
| `/matriculation` | Registered students / Confirmed by Faculty Officers / Faculties outstanding / Numbers issued | `people.faculty_list_rows`, runs | `matriculation/sessions/{s}` | `READERS` |
| `/matriculation/config` | Series / Programmes with a code / Carrying none / Numbers issued on record | `people.matric_series`, `ref.programme`, `matric_history` | `matriculation/config` | `READERS` |
| `/deferments` | Total / Pending / Under review / Approved / Rejected / Active deferments / Returning / Overdue returns | `people.deferment` within bound | `deferments/dashboard` | `DESK` |
| `/student/transfer`, `/transfers` | Your department / Processing fee / Applications; four desk counts | `people.transfer_application` | `me/transfer`, `transfers` | student; readers |
| `/clearance` | Candidates for clearance / Fully cleared / Outstanding at one unit / Outstanding at two or more | `clearance.position` | `clearance` | readers |
| `/graduation` | Finalists / Audit passed / Outstanding requirement / Awaiting clearance | `records.graduand`, clearance | `graduation/sessions/{s}` | readers |
| `/alumni` | On the register / Graduating sessions / Latest cohort / Showing | APPROVED graduands | `alumni` | readers |
| `/examinations/sessions` | Open sessions / Courses examined / Candidates / Sheets due; submission monitor | `assessment.exam_session`, `score_sheet` | `results/exam-sessions`, `…/monitor` | `READERS` |
| `/results/sheets/history` | Sheets on record / Published / In approval / Still with you | own sheets | `results/mine` | lecturer |
| `/results/desk` | On this desk now / Not yet arrived / Sent on / Published | sheets by stage in scope | `results/sheets` | `DESKS` |
| `/results/approvals` | Expected sheets / Senate approved / In workflow / Not submitted | sheets in scope | `results/sheets` | `DESKS` |
| `/results/chain` | Course / Students / Fail rate / Stage N of 6 | one sheet | `results/sheets/{id}` | `READERS` |
| `/results/broadsheet` | Candidates / Mean GPA / Passed every course / Carrying over | computed | `results/broadsheet` | `READERS` |
| `/results/senate`, `/results/publish` | Sets / Candidates / At Senate / Published / Outstanding per faculty | sheets at SENATE | `results/senate` | `READERS` |
| `/results/queries` | Open / Shown / Corrected / Upheld | `assessment.result_query` | `results/queries` | `DEPARTMENT` |
| `/exams/question-bank` | Course / Active questions (retired) / Topics / Marks available; blueprint | `assessment.question` | `cbt/questions` | `READERS` |
| `/finance/held-scripts` | Students / Scripts held / Still owing / Closing within 14 days | `assessment.held_scripts_owing()` + `finance.position` | `results/held/owing` | owing readers |
| `/college/dashboard` | Students / Years open / Awaiting the Board / Postings this session; the session by level; the rotation; fees this session | `college.*`, `finance.semester_cleared` | `college/dashboard`, `college/exams/summary` | provost, collegesecretary (financecontroller sees the Payment Report) |
| `/college/coordinator` | Level / Cohorts running / Students at the level / Awaiting the Board; results by subject | level-bound | `college/coordinator` | mbbscoordinator |
| `/college/examinations` | Cohort / Subject results / Decisions / Ready for Senate | `college.exam_result`, `progression_decision` | `college/exams/{code}/…` | `READERS` |
| `/college/payments` | Payment position tiles | `finance.payment_position` | `college/payments` | `PAYMENT_READERS` |
| `/finance/fees` | Items stated / Charge to everybody / Confirmed this session / References waiting | `finance.fee_schedule`, `payment_reference` | schedule, references | finance readers |
| `/finance/payments` | Payments matched / Total collected / Showing / Scope | confirmed references | `finance/payments` | finance readers |
| `/finance/gateways` | Gateways live / Events today / Settled, all time / Exceptions open | `gateway_event`, `gateway_credential` | `payments/bursary` | `READERS` |
| `/finance/hanging` | Hanging now / Resolved without a person / Needs a person / The sweep (**static "Every 10 min"**) | attempts and events | `payments/bursary` | `may` |
| `/finance/exceptions` | Open / Proposed / Posted / Cash ceiling (**hard-coded ₦1,000**) | `finance.bank_credit` | `finance/bank-credits` | bursar, admin |
| `/finance/refunds` | Awaiting approval / Approved, to pay / Paid / All (**static "Newest 300"**) | `finance.refund` | `finance/refunds` | refunds readers |
| `/finance/overpaid` | Five causes (students and the excess), Students / Approvals / Returned | `finance.overpaid_snapshot` (state read live), `finance.legacy_credit_request` | `finance/overpaid` | READERS |
| `/finance/nelfund` | Received this session / Allocated to students / Unallocated / Reversed to the Fund; Applied / Approved / Not approved / Still with the Fund; Funded / Applied to school fees / Withdrawn / Held in wallets | `nelfund_*`, `wallet_entry`, `funding_summary` | `nelfund/sessions/{s}`, `funding/sessions/{s}/report` | `READERS` |
| `/finance/reconcile` | Gateway settled / Matched / Exceptions / Hanging; Confirmed in the window / Matched to the bank / Discrepancies / Not yet checked | events; `payment_reconciliation` | `payments/bursary`, `finance/reconciliation` | readers |
| `/finance/ledger` | Collected / By card / By bank / From the wallet | `finance.day_book` | `finance/ledger` | readers |
| `/finance/accounting` | Cash & bank on the books / Income this year / Expenditure this year / Surplus (deficit) | `finance.gl_*` (accounts 1010/1020/1050) | `finance/accounting/overview` | readers |
| `/finance/budget` | Budget / Committed / Spent / Over budget | `expenditure.budget`, vouchers CLEARED/PAID | `expenditure/budget` | readers |
| `/finance/tenders` | Open tenders / Awarded / All / (**empty placeholder tile**) | `expenditure.tender` | `expenditure/tenders` | readers |
| `/finance/requisitions` | Awaiting approval / Approved / PO / Value awaiting / Requisitions | `expenditure.requisition` | `expenditure/requisitions` | readers |
| `/vouchers` | On the audit desk / Queries open / Cleared to pay / All | `expenditure.voucher`, `voucher_query` | `expenditure/vouchers` | readers |
| `/stores` | Inventory items / Below reorder / Fixed assets / Not verified in a year | `expenditure.store_item`, `asset` | `stores/items`, `stores/assets` | readers |
| `/audit/revenue` | Fees collected / Confirmed today / Still owed / Open exceptions (session **hard-coded 2026/2027**) | `finance/bursary`, `reports/revenue` | as named | audit |
| `/audit/staff` | On the establishment / Academic / Monthly gross / Last payroll paid | `hrm.employment`, `pay_run` | `payroll/staff`, `payroll/runs` | audit |
| `/audit/assets` | Assets on the register / Book value / Never verified / Overdue verification | `expenditure.asset` | `stores/assets` | audit |
| `/payroll` | Runs / Awaiting approval / Approved, to pay / Last net paid | `hrm.pay_run` | `payroll/runs` | readers |
| `/payroll/variance` | Joined / Left / Changed / Net change | `hrm.payslip` two runs | `payroll/variance` | readers |
| `/staff` | On the roll / Academic / Non-academic / Monthly gross | `hrm.employment` | `payroll/staff` | readers |
| `/hr/leave` | Awaiting decision / On leave today / Approved / Requests | `hrm.leave_request` | `hr/leave` | approvers |
| `/hr/movements` | Awaiting approval / Approved no letter / Implemented / Movements | `hrm.movement` | `hr/movements` | readers |
| `/hr/recruitment` | Open vacancies / Applications / Shortlisted / Posts | `hrm.vacancy`, `applicant` | `hr/vacancies` | `may` |
| `/hr/appraisal` | On the establishment / Meet the years rule / Appraised this cycle / Academic | `hrm.promotion_view` | `hr/appraisal` | readers |
| `/me` | Leave taken (**30 − balance, hard-coded 30**) / Leave remaining / Last payslip / Appraisal (**"—" placeholder**) | `hrm.leave_balance`, `payslip` | `me/leave`, `me/payslips` | any staff |
| `/hod/staff` | Staff on the establishment / Hold a teaching office / Professors | `hrm.staff_record`, offices | `hod/staff` | hod |
| `/hostel` | Total beds, Occupied, Reserved, Available, Under maintenance, Students accommodated, Applications, Allocated, Waitlisted, Checked out, Pending clearance, Open maintenance; waiting-at-desk counts; seven charts | `hostel.*` bed board and applications | `hostel/sessions/{s}/dashboard` | `READERS` |
| `/hostel/inventory` | Beds / Occupied / Reserved / Available / Maintenance | `hostel.bed`, allocations | `hostel/inventory` | `READERS` |
| `/helpdesk` | Total tickets / New / Opened / In progress / Unassigned / High priority / Overdue / Average resolution; agent workload; by category | `helpdesk.ticket`, SLA | `helpdesk/stats` | `AGENTS` (director panels `DIRECTOR`) |
| `/helpdesk/reports` | Tickets / Overdue / Average first response / Average resolution; monthly volume; breakdowns | same | `helpdesk/stats?…` | `DIRECTOR` |
| `/tickets` | Open / Awaiting your confirmation / Closed / All | own tickets | `helpdesk/my/tickets` | requester |
| `/support` | Open (oldest age) / Answered still open / Resolved / All | `platform.service_request` | `support/requests` | `OFFICES` |
| `/clinic` | Encounters today / Awaiting triage / Referrals this month / Fitness recorded | `health.*` | `health/desk` | `CLINIC` |
| `/credentials/documents` | New requests / Payment pending / Held at clearance / Processing / Quality check / Awaiting release / Ready for delivery / Delivered / Breaching SLA / Certificates issued / Transcripts issued / Revoked · reissued · flagged; charts; revenue by month; suspected forgeries | `credentials.*` | `documents/dashboard` | `READERS` |
| `/credentials/transcripts` | Open requests / Held at clearance / Breaching SLA / Average turnaround | legacy queue | `credentials/transcript-requests` | readers |
| `/credentials/certificates` | Graduands {year} / Certificates printed / Collected / Security stock left | `credentials.certificate`, `stationery_batch` | `credentials/certificates` | readers |
| `/credentials/idcards` | Waiting for a card / Live cards / Lost or replaced / Issued today | `credentials.identity_card` | `credentials/identity-cards` | `READERS` |
| `/student/documents` | Certificates / Transcripts & statements / Pending requests / Available downloads | own documents | `me/documents` | student |
| `/student/fees` | Session charge / Paid / Outstanding | `finance.charges`, `position` | `me/fees` | student |
| `/student/wallet` | Wallet balance / Funded / Applied to your invoices / Outstanding on your account | `finance.wallet_entry`, position | `me/wallet` | student |
| `/student/results` | This semester / Cumulative / Standing / Units this semester | `assessment.student_gpa`, `policy.class_of` | `me/results` | student |
| `/student/query` | Window / Your queries / Answered / Marks corrected | `assessment.result_query` | `me/queries` | student |
| `/student/registration-history` | Registrations / Courses registered / Carryovers / Identifier | `registration.*` | `me/registration-history` | student |
| `/student/pg-progress` | Units earned / Courses passed / CGPA / Graduation | `pg/coursework/summary` | same | PG student |
| `/applicant` | Application number / Programme applied for / UTME score / Stage n of 10 | `application_stage` | `applicant/me` | applicant |
| `/reports` | Overdue / Due within 30 days / Kept copies / Filed | `reports.due_register`, `snapshot` | `reports/due`, `reports/snapshots` | snapshot `READERS` |
| `/reports/students`, `/reports/staff` | Matched / Active / Female–Male / Postgraduate; Matched / Academic / Active / Female–Male | register rows | `reports/registers/{kind}` | registers `READERS` |
| `/stats` | All students / School fees paid / Course registered / Paid but not registered / Not paid / No charge stated / Not registered; donuts; bars | `reporting.student_positions` (ACTIVE, PROBATION, ADMITTED) | `stats/students/summary` | stats `READERS` |

---

## 6 Reports and exports catalogue

**S/N rule:** every export that goes through `frontend/src/lib/exportbrand.ts` (`brandedXlsx`, `brandedPrint`) puts **S/N** as the first column, generated at export time, prints the University's name and crest, a serial `MOAUM/<TAG>/yyyymmdd/hhmmss[-rr]`, and sorts names A–Z. Exports built with the plain `buildXlsx`, the `csv/download` helpers or a hand-built print window do **not** follow the S/N rule unless stated.

| Report | Module | Offices | Filters | PDF | Excel | CSV | Description | S/N rule |
|---|---|---|---|---|---|---|---|---|
| Admissions cycle return | Reports | `ENROLMENT_READERS` | session | Print | Branded workbook | — | Applications, screened, offered, accepted per programme | No (ReportDoc + `buildXlsx`) |
| Enrolment by faculty/programme/level | Reports | `ENROLMENT_READERS` (scope-cut) | session | Print | Branded workbook | — | Students by entry session, split M/F/unstated | No |
| Registration cause | Reports | `ENROLMENT_READERS` | session, semester | Print | Branded workbook | — | expected, registered, not registered, fee-blocked, cleared idle per programme | No |
| Carryovers | Reports | `ENROLMENT_READERS` | session (as at today) | Print | Branded workbook | — | Failed non-elective courses per faculty/programme/course; since V789 less the courses a transfer for academic underperformance cleared; since V791 read from the rule itself (a pass at any sitting, under any code of the course's identity, clears; `registration.carryover_pairs`), the figures kept a few minutes and dated ("Figures as at …"): one University-wide reading for every office that is not a department's (a Dean or a Faculty Officer is given its faculty's rows and totals from it), a department's own for a department office, on a pool of its own so no home page waits behind it; `?refresh=1` asks for a new reading once (the address then drops it), and a refresh not ready within a minute shows the kept figures, dated, with "A newer reading is being worked out" | No |
| Transfer carry-over clearance (V789) | Transfers | `TransferClearanceController.READERS` (hod, dean scope-cut) | tab, search, effective session, faculty, department, programme | — | — | Server-made, UTF-8 with BOM, ≤ 5,000 rows (`TCL_EXPORT_SIZE` above), on the export log, `transfer-carry-over-clearance-<tab>.csv` | One row a transfer: the owner's record (27 columns: the student, the programmes, the levels, the reasons, the references, the effective period, the course counts, the courses cleared, who recorded and applied it, the status) | No (a CSV) |
| Carry-over reconciliation (V791) | Course registration | `CarryOverReconciliationController.READERS` | mode, session, department, programme, student | — | — | Server-made, UTF-8 with BOM, on the export log, `carry-over-reconciliation-<mode>-<session>.csv` | The carry-overs on registrations no longer owed, or the owed courses to review, with the owner's columns, the proposed action and the fee note | No (server CSV) |
| Summer Semester verification queue, roster and report (V779) | Summer | `READERS` (hod, dean scope-cut) | faculty, department, programme, level, category, state, evidence, payment, registration, search | — | — | Server-made, UTF-8 with BOM, ≤ 100,000 rows, on the export log | Selections and their evidence; students by category, selection and payment; the figures by group | No (a server CSV) |
| Staff–student ratio | Reports | `STAFF_RATIO_READERS` | — | Print | Branded workbook | — | academic staff by rank bucket, students, ratio per department | No |
| Postgraduate return | Reports | `PG_READERS` | session | Print | Branded workbook | — | applications → offered → accepted → admitted; register; researching; awarded | No |
| Revenue by category | Reports | `REVENUE_READERS` | session | Print | Branded workbook | — | confirmed references by purpose + applicant fees | No |
| Funding report | Reports/Wallet | `REVENUE_READERS`, wallet readers | session | Print | Branded workbook | — | by source, cash-flow reconciliation | No |
| Expenditure (budget performance) | Reports/Expenditure | `REVENUE_READERS` | year | Print | Branded workbook | — | budget, committed, spent, available per cost centre | No |
| Income & expenditure | Reports/GL | `REVENUE_READERS` | year | Print | Branded workbook | — | GL income/expense with surplus and budget block | No |
| Student register | Reports | registers `READERS` (scope-cut) | faculty, department, programme, level, sex, status, entry mode, entry session, search | Print view (≤ 5 000 rows, PARTIAL beyond) | `students-register-<date>.xlsx` (all rows, 500 at a time) | — | Every `people.student` | Crest-branded; no S/N column |
| Staff register | Reports | registers `READERS` | faculty, department, rank, category, status, office held, search | Print view | `staff-register-<date>.xlsx` (16 columns) | — | Every person with a staff number | Crest-branded; no S/N column |
| Kept copy (snapshot) | Reports | snapshot `READERS` | — | Server PDF for email; print | Workbook | — | A return as taken, with verification code; emailed with both attached | As its return |
| Trends | Reports | readers except dean, facultyofficer, hod | — | — | — | — | Last three sessions and six months (on screen) | — |
| Student statistics detail | Statistics | stats `READERS` | session, semester, faculty, department, programme, level, status, degree, figure, search | `brandedPrint` | `brandedXlsx` | — | Students behind a figure with fee and registration position | **Yes** (serial STAT) |
| Payments query | Finance | finance readers | session, faculty, department, programme, level, category, channel, dates | `brandedPrint` | `brandedXlsx` (rows loaded on the page only) | — | Confirmed payments with breakdowns | **Yes** (PAY) |
| Day book / journal export | Finance | finance readers | from, to | — | Branded xlsx (named `.csv` in code) | — | Confirmed references in the window | Branded; no S/N |
| Fee schedule | Finance | finance readers | faculty, semester, spillover | Hand-built print window | Plain `buildXlsx` | — | The session's lines | No |
| Student Payment Report / Summary / by Programme | College | `PAYMENT_READERS` | session, period, department, programme, level, status, search | `brandedPrint` | `brandedXlsx` | — | Payment position of College students | **Yes** (CHSPAY) |
| Computed Post-UTME | Admissions | academic, super | session | `brandedPrint` | `brandedXlsx` | — | Non-index and DE candidates scored from O'Level + UTME | **Yes** (CPU) |
| Screened pool (summary, detail, all O'Level) | Admissions | `READERS` | session, programme | Print | Excel | — | Applied, screened, quota, cut-off; per-candidate detail | Branded where through `exportbrand` |
| Screening register non-index scores | Admissions | `READERS` | session | — | — | CSV | key, score pairs | No |
| Awaiting scores; score template; migration template and problem rows | Admissions | uploaders | — | — | Template xlsx | CSV | Working files | No |
| JAMB admission template | Admissions | `LOADERS` | programme or all | — | Five-sheet workbook in JAMB's layout | — | Admission_Summary, Merit_List, Other_Qualified_Cases, Non_Qualified_Cases, Ranked_sheet | No (JAMB layout) |
| JAMB admission template, Direct Entry (V764) | Admissions | `READERS` (academic, admin, bursar, dregistrar, ict, records, registrar, super) | programme or all | — | Five-sheet workbook in JAMB's layout, every registered Direct Entry applicant ranked by the score of their qualification (V773: its points as a percentage of its own maximum; DE POINTS "15/16 (93.75%)") | — | Admission_Summary, Merit_List, Other_Qualified_Cases, Non_Qualified_Cases, Ranked_sheet (Programme_Summary for every programme) | No (JAMB layout) |
| Direct Entry candidates with qualifications (V773) | Admissions | `READERS` (academic, admin, bursar, dregistrar, ict, records, registrar, super) | programme or every programme (ZIP) | — | The Admissions Committee's layout, no crest: DE Candidates (everyone on JAMB's live Direct Entry list, registered or not, ranked by score then name, with the CAPS values, the qualification, its score, the Preliminary Fit and reason, the O'Level by subject and the O'Level check), Summary, Fit Criteria (Programme_Summary for every programme) | — | Computed values, no formulas; the fit a guide, never a decision | S/N = the place on JAMB's list (alphabetical), rows in score order |
| Hall list (legacy batch) | Admissions | `READERS` | batch | Print | — | — | Seats with photographs | No |
| CBT batches | Admissions | `READERS` | session | `brandedPrint` | `brandedXlsx` | — | Batch, day, time, centre · room, capacity, assigned, checked in, state | **Yes** (CBT) |
| CBT candidates | Admissions | `READERS` | standing, faculty, department, programme, batch, centre, search | PDF | Excel | — | Every candidate's standing and seat | **Yes** |
| CBT attendance sheet (per batch) | Admissions | `READERS` | batch | Print | Excel | — | Photograph, attendance, signature line | Yes |
| Postgraduate applications | PG admissions | `READERS` | session | — | `brandedXlsx` | — | Application number, applicant, programme, award, department, faculty, level, session, fee, status, submitted | **Yes** (PGAPP) |
| PG course template | PG coursework | `DESK` | — | — | Template | — | Programme, Course Code, Title, Units, Kind, Semester | No |
| Examiner reports (8 kinds) | External examiners | `DESK` | session, faculty, department, programme, examiner, status, dates | — | — | CSV (three-line header) | Examiner, workload, department, programme, assessments, pending, overdue, submitted | No |
| Faculty list (matriculation) | Matriculation | `OFFICERS` | session, faculty | — | — | CSV | Admission number, Name, Department, Units, State | No |
| Matriculation Number Configuration | Matriculation | `READERS` | faculty, search | `brandedPrint` | `brandedXlsx` | — | S/N, Faculty, Programme, Programme Ref, Faculty Segment, Programme Code, Carries Code, Series, Next Number, Problem | **Yes** (MAT) |
| Deferments desk list | Deferments | `DESK` | session, semester, type, status, unit, search | `brandedPrint` | `brandedXlsx` | — | Deferment Number, Student ID, Student Name, Faculty, Department, Programme, Type, Session, Semester, Status, Request Date, Approval Date, Expected Return | **Yes** (DEF) |
| Held list | Clearance | readers | purpose, scope | — | — | CSV | Matriculation number, Name, Programme, unit states | No |
| Class list / Attendance register / Examination roll | Registration | `READERS` | course, session, semester | — | — | CSV | The offering's roll | No |
| Faculties / Departments / Programmes | Structure | ict | — | `brandedPrint` | `brandedXlsx` | — | Code, name, counts | **Yes** (FAC / DEP / PRG) |
| Courses offered to a programme; whole catalogue | Catalogue | ict | programme, curriculum | `brandedPrint` | `brandedXlsx` | — | Faculty, Programme Code, Programme, Level, Semester, Course Code, Title, Units, Kind, Basis, Curriculum | **Yes** (CRS / CAT) |
| Score-sheet template | Results | `ENTRY` | sheet | — | xlsx (also csv) | csv | S/N, Matriculation number, Name, Programme, Level, CA, Exam, Outcome with validations | Yes (S/N in the roll) |
| Marked sheet | Results | `READERS` | sheet | Landscape PDF | xlsx | — | Marks plus a performance summary; "The record is the register, not this print." | Yes |
| Upload validation report | Results | `ENTRY` | — | — | — | CSV | Line, Refused because | No |
| Held-scripts template | Results | `ENTRY` | — | — | xlsx | — | 30 blank lines | Yes |
| Broadsheet (Examination reporting sheet) | Results | `READERS` (programme bound) | programme, level, session, semester | Print window | Two-sheet workbook | — | Summary and Broadsheet with Senate lists | Serial BRD; S/N in the sheet |
| College score sheet / marked sheet | College | `EXAMINERS` | cohort, level | — | xlsx | — | Per-subject CA/Exam/Clinical/Attendance; marked with decisions — **wrong letterhead** | S/N present; letterhead defect |
| College results and decisions | College | `READERS` | exam, session | — | — | CSV | Candidates' results and decisions | No |
| Hostel Occupancy by Hall; Inventory; Bed Inventory; Applications (17 columns); Bed Board / Occupancy — Students; Clearance; Checkout Requests; Transfer Requests | Hostel | `READERS` | per screen | `brandedPrint` | `brandedXlsx` | — | As named | **Yes** (HST) |
| ICT support report | Help desk | `DIRECTOR` | dates, category, priority, agent, faculty, department | — | — | CSV | Report, Item, Tickets, Open, Done, Overdue, Average resolution (h) | No |
| Graduates Awaiting Certificate; Document Requests (16 columns); Issued Documents (14 columns); Document Verifications | Documents | `READERS` | per screen | `brandedPrint` | `brandedXlsx` (verifications PDF only) | — | As named | **Yes** (DOC) |
| Nominal roll templates: Academic (Teaching) staff; Senior non-teaching staff; Junior staff | Identity | loaders | — | — | Template (the roll's columns, then an Instructions sheet) | — | SNO, FIRST NAME, MIDDLE NAME, LAST-SURNAME, PNO (junior: JP-NO), SEX, DATE OF BIRTH, E-MAIL, PHONE NO, LGA, STATE, DATE OF 1ST APPT-RANK, DATE OF CONFIRMATION, DATE OF LAST PROMOTION, PRESENT RANK, then DEPARTMENT and FAC-COLL-DIR (17) or CURRENT POSTING (16) | No |
| Nominal roll check; Nominal roll upload | Identity | loaders | — | — | `brandedXlsx` | — | Row, Staff id, Name, What the upload will do / What happened, Changes, Not written, Not resolved, Problem; then each member of staff on the portal not on the roll | Serial ROLL; the file's Row in place of S/N |
| Payment history template; Old fees history template; NELFUND remittance template | Finance | bursar | — | — | Template | — | Working files with sample rows | No |
| Any DTable | every screen | as the screen | the table's own search | Iframe print (panel title, University name, date) | — | — | Whatever the table shows | No |

> **Note:** No export exists for: the audit trail, the outbox, the NELFUND tabs, the Bursary held-scripts list, payroll (no payslip PDF or bank schedule), vouchers, requisitions, tenders, budget, stores, the Senate schedule, the alumni register, the records workbench, the register list on `/students`, PG registrations/results/register/pipeline, or the examiner assessments (CSV summaries only).

---

## 7 Generated documents catalogue

All PDFs are drawn by Next.js route handlers with `frontend/src/lib/pdf-write.ts` and the crest header; the passport is embedded only as JPEG. "Verification" names the public page the QR or code opens.

| Document | Route | Who generates | When available | Contents | Verification | Versioning | Security |
|---|---|---|---|---|---|---|---|
| Application form | `/applicant/apply/pdf` | Applicant | Any time (says "Not yet submitted" before submission) | Passport, 11 biodata rows, O'Level sittings, submitted date, footer with APP number | None | None | Applicant's own token |
| Post-UTME examination slip | `/applicant/screening/slip` | Applicant | Once seated in a PUBLISHED batch (409 "No examination slip yet" before) | Exam name and session, passport, name, APP/JAMB, programme, POSTPONED/CANCELLED banner, Batch, Date, Report by, Examination, Centre, Room, Seat, Workstation, address, QR, instructions, what to bring | `/verify/putme/{token}` (public, unthrottled) | Token fixed per application | Photo and personal data on the public page |
| Admission letter | `/applicant/status/letter` | Applicant | After OFFERED released **and** accepted (409 "No offer to print" / "Accept your offer first") | "Office of the Registrar · Academic Affairs", Our ref, "OFFER OF PROVISIONAL ADMISSION" with level, programme, faculty, session, basis, provisional terms, "As screened" box, "Registrar / For: Vice-Chancellor" (since V283 the wording, signatory and notes of the ADMISSION_LETTER template in force; since V759 the signature uploaded for that signatory on Document settings above the name, else the space for a hand signature; also `/student/documents/admission/letter`) | None | None | — |
| PG application summary | `/pg/summary/pdf` | PG applicant | Any time | APPLICATION (passport), APPLICANT, QUALIFICATIONS, RESEARCH PROPOSAL, REFEREES, "Documents on file" | None | None | — |
| PG confirmation of offer of admission | `/pg/offer/pdf` | PG applicant | After the acceptance fee is confirmed (409 "Offer letter not available yet"); V800: signed with the signatory and signature set on `/admissions/postgraduate/offer-letter` | "(Postgraduate School)" under the address (6 December 2026; it read "(Office of the Registrar)" before), DATE, APPLICANT'S NAME, APPLICATION NUMBER, "CONFIRMATION OF OFFER OF ADMISSION", COURSE/PROGRAMME/FACULTY/LEVEL/DURATION, six notes, signed by the signatory of the template in force (V800: Ajuma Isaac Ugbabe, Secretary, Postgraduate School, with the signature uploaded for them), QR: the public verifier `/verify/pg-offer/{applicationNo}?t={code}` (V286, the code signed by the API since V360) | Public, by the application number and its code | None | — |
| PG merged documents | `GET /api/v1/pg/applications/{id}/documents.pdf` | PG admissions desk | Once documents exist | Every uploaded PDF concatenated plus the passport page | None | None | `READERS` |
| Course registration form | `/student/form/pdf` | Student | Registration APPROVED/LOCKED | Brand header, passport, name/matric/programme/level/session/semester/date, CODE · COURSE TITLE · UNIT · TYPE (carryovers first; since V791 every carry-over typed "Carry-over", with "carryover" in red under the code for one owed and the state's words in grey for one not owed now), total units, signature lines "Head of Department / Level Coordinator", "Dean of Faculty", registration id prefix | `/verify/registration?m&s&sem&c` (SHA-256 check code) | None | Public page only with the code |
| Summer Semester Registration Confirmation / Selection Summary (registration pending) / Selection Summary (payment outstanding) | `/student/summer/confirmation/pdf?session` | Student | A live selection in the Summer (404 otherwise) | Brand header, the student with category, the period, courses (S/N, code, title, units, original semester, registration category, registration status, verification status; decided rows struck with their reason), totals and the itemised formula, payments with receipt numbers, the notice on pending courses; the QR only once registered | QR → `/verify/registration` for semester 3 (genuine only for an APPROVED/LOCKED registration; each course shows its verification word) | None | Student's own token |
| Examination card | `/student/exams/card/pdf?session&semester` | Student | Approved registration and cleared for examinations (409 otherwise) | Crest watermark, matric watermarks, photo, candidate block, COURSE CODE · TITLE · UNIT · SIGN/INVIGILATOR, 8 instructions, 14 regulations | `/verify/exam?m&s&sem&c` | None | Check code |
| Semester Results (statement) | `/student/results/{session}/{semester}/pdf` | Student | A published semester and results not withheld (409 "Withheld" / "Nothing published") | "Semester Results · Exams & Records", COURSE / UNIT / SCORE / GRADE / POINTS, totals, Semester GPA / Cumulative GPA / Class of standing, SUMMARY line, GRADING key (**hard-coded**), "Approved by Senate on … · minute X" | `/verify/results?m&s&sem&c` + "Check code" | None | Check code |
| Result broadsheet (student) | `/student/broadsheet/pdf` | Student | Any published semester (409 "Withheld") | Per semester COURSE/TITLE/UNIT/CA/EXAM/TOTAL/GRADE/PT and the summary line | None | None | — |
| Payment receipt | `/student/receipt/{reference}/pdf` | Student | Reference confirmed (409 "Not confirmed") | "Official Payment Receipt · Bursary Department", passport, receipt no, date, payer block, BEING PAYMENT FOR/AMOUNT, TOTAL RECEIVED, channel, teller ref, microtext band, "SCAN TO VERIFY" | `/verify/receipt/{ref}?c=` (first 12 hex of SHA-256(reference‖receiptNo)) | None | Token-gated |
| Student identity card (printable copy) | `/student/idcard/pdf` | Student | A card ISSUED (409 "No identity card issued") | FRONT: name, matric, STUDENT tag, Faculty, Level, Programme, Blood group "—", Admitted, Graduates "—", session, valid to, serial; BACK: Code-128 barcode of the matric number, conditions, QR text `MOAUM ID {serial}`, emergency phone, "Registrar" | **None** | Card number | Not a verification URL |
| Staff identity card | `/staff/idcard/pdf[?id=]` | The card desk (a person never prints their own card) | A card in force on the staff number (V439, V698) | The card face as V748 lays it out, the card's number from the register and its QR; no validity printed (V765: valid while its holder is in service) | QR + check code → `/verify/staffcard` (LEFT once the holder is deactivated or out of service in HR, V765) | The card issued (`credentials.staff_identity_card`, no end date since V765) | — |
| Deferment approval letter | `/student/deferment/letter/{id}`; `/deferments/{id}/letter` | Student (own); desk within bound | APPROVED / ACTIVE / COMPLETED (409 "The letter is issued once the deferment is approved.") | Crest, "P.M.B 102119, Makurdi", REF/DATE, "DEFERMENT APPROVAL LETTER", student block, period, effective from, expected return, approved on/by, remarks, four notes, "Registrar" | QR/URL `/verify/deferment/{reference}` — **route does not exist** | None | Dead verification link |
| Inter-departmental transfer approval letter | `/student/transfer/letter/{id}` (printable page) | Student | After EFFECTED | Letter citing Senate/SAIC and a **hard-coded ₦10,000**, signed "Deputy Registrar, Academic Office for: Registrar" | None | None | Wording does not match the pipeline path |
| Transfer memo | `/transfers/memo?type=` | Office | Any time | "Recommended List of Inter-Departmental Transfer Candidates" / "Non-Recommended / Withdrawn…" for the DVC (Academic) / Chairman, SAIC | None | None | — |
| Hostel allocation letter | `/student/hostel/letter?session=` | Student | Fee confirmed (409 "No allocation letter" while HELD/LAPSED/DECLINED/CANCELLED) | "HOSTEL ALLOCATION LETTER", reference, Student…Fee columns, terms, instructions, rules (version, first 2600 chars), signature "Deputy Registrar (Housing, Welfare and Passages)" | `/verify/hostel/{reference_no}` (**no token, no throttle**) | Rules version printed | Enumerable reference |
| Hostel clearance certificate | `/student/hostel/clearance?session=` | Student | Clearance CLEARED (409 "No clearance certificate") | Student, programme, session, placing, checked in/out, each requirement with state and remarks, certifying paragraph | `/verify/hostel/{allocation ref}` | None | As above |
| Degree certificate (digital) | `/student/documents/{id}/pdf`; `/credentials/documents/register/{id}/pdf`; `/documents/d/{token}/pdf` | Signers issue; student, office, recipient download | GRADUATED + Senate APPROVED + convocation cleared | The University's own layout: crest, number, "REV. FR. MOSES ORSHIO ADASU UNIVERSITY / MAKURDI, BENUE STATE, NIGERIA", "This is to certify that", holder, award, class, seal and date, two signatories, QR and "Verify this certificate" with the code | `/verify/document/{code}` (throttled, logged) | Version n; REPLACED / REVOKED watermark | Hash-only integrity (no signing key); every download logged |
| Official full / sessional / mini transcript; Statement of academic record | same routes | Office pipeline; free kinds at once | Per policy (fee, clearance, published results) | Multi-page: matriculation number, programme, sessions and semesters with code, title, units, grade, points, GPA/CGPA, "GRADING SCALE", class of degree, footer "Not valid without the verification reference.", signatory, QR | `/verify/document/{code}` | Versioned; template version kept | As above |
| Kept return (snapshot) PDF | server-built in `POST /reports/snapshots/[id]/email` | Reports desk | When emailing a kept copy | The return as taken with the verification code | `/verify/report/{code}` | Snapshot is write-once | — |
| Return / register print views | `/reports/{slug}/view`, `/reports/students/view`, `/reports/staff/view` | Readers | Any time | Branded ReportDoc; registers capped at 5 000 rows (PARTIAL) | Kept copies only | — | — |
| Marked score sheet PDF | `/results/sheets/{id}/marked?format=pdf` | Results readers | Once anything is entered | Landscape A4 marks and performance summary; "The record is the register, not this print." | None | — | — |
| Broadsheet PDF | print window on `/results/broadsheet` | Readers | Any time | "Examination Reporting Sheet" cover and lists; serial BRD | None | — | — |
| Fee schedule PDF | print window on `/finance/fees` | Finance readers | Any time | Heading, subtitle, Item / Applies to / Amount | None | — | — |
| Any DTable print | every table | Any viewer | Any time | The table with the panel title, University name and date | None | — | — |

> **Planned / Not Yet Implemented:** payslip PDF, voucher PDF, purchase order, appointment or promotion letter, external-examiner appointment letter or assessment PDF, College transcript, result slip or Board schedule, ticket printout, identity-card verification page, deferment-letter verification page.

---

## 8 Notifications catalogue

Every notice is a `platform.notice` row queued by `platform.queue_notice` and dispatched by `NoticeDispatcher` (§3.3). Email goes by SMTP (Mail Server), an HTTP relay, or not at all; SMS by eBulkSMS or a relay. Recipient "student" means the addresses from `people.student_reach` (student contact, else the applicant account); "applicant" the applicant account's email and phone; "desk" the current holders of the named offices. Subjects are quoted as written in the code.

| Event | Trigger | Recipient | Channel | Subject | Module |
|---|---|---|---|---|---|
| Password reset requested | `PasswordResetService.forgot` | account holder | Email + SMS | "Reset your MOAUM password" | Sign-in |
| Summer Semester open (V735, V779; priority LOW) | `registration.summer_tell` (OPEN) | the eligible, in tranches | Email + SMS | "The Summer Semester of {session} is open" | Summer Semester |
| Summer Semester closing (priority LOW) | `registration.summer_tell` (CLOSING) | the eligible who have not paid | Email + SMS | "The Summer Semester registration of {session} closes on {date}" | Summer Semester |
| Summer fees paid, courses registered | `registration.summer_materialize` | student | Email + SMS | "Your Summer Semester registration of {session}" | Summer Semester |
| Summer Semester examinations dated | `registration.summer_tell` (TIMETABLE) | the registered | Email + SMS | "The Summer Semester examinations of {session}" | Summer Semester |
| Summer courses reviewed (V779; one for each decision batch) | `registration.summer_verify`, a reconcile take-back, `summer_clarify` | student | Email + SMS | "Your Summer Semester courses of {session} were reviewed" | Summer Semester |
| Former-department carry-overs cleared (V789; once a clearance, the first time it clears a course, by the act or by an officer's correction; not mandatory) | `registration.transfer_clearance_tell`, from `_apply` and `_correct` (`TRANSFER_CARRYOVERS_CLEARED`) | student | Email + SMS + portal | "Former-department carry-overs cleared after your transfer" | Transfer carry-over clearance |
| Applicant account created | `ApplicantService.register` | applicant | Email + SMS | "Your MOAUM applicant account" / "MOAUM applicant account" | Applicant portal |
| Applicant password reset asked | `ApplicantService.forgot` | applicant | Email + SMS | "Reset your MOAUM application password" | Applicant portal |
| Application / acceptance fee confirmed | `admissions.confirm_fee` | applicant | Email + SMS | "Your payment receipt · RCT-…" | Applicant portal |
| Seated in a legacy screening batch | `admissions.assign_screening` | applicant | Email + SMS | "Your screening slip is ready" | Admissions |
| CBT schedule published | `putme_publish` | each candidate in a DRAFT batch | Email + SMS | "Your Post-UTME examination schedule" | Admissions (CBT) |
| CBT seating moved (published batch) | `putme_move` | candidate | Email + SMS | "Your Post-UTME schedule has changed" | Admissions (CBT) |
| CBT seating withdrawn | `putme_unschedule` | candidate | Email + SMS | "Your Post-UTME seating has been withdrawn" | Admissions (CBT) |
| CBT batch postponed / cancelled | `putme_batch_state` | every candidate of a published batch | Email + SMS | "Your Post-UTME batch has been postponed/cancelled" | Admissions (CBT) |
| Screening scores released | `release_scores` | applicant | Email + SMS | "Post-UTME screening results released" (V617; the score is shown with the admission decision) | Admissions |
| Decision released | `release_decisions` | applicant | Email + SMS | "You have been offered provisional admission" / "You are on the waiting list" / "The admission decision on your application" | Admissions |
| Acceptance settled | `settle_acceptance` | applicant | Email + SMS | "Your place is held" | Applicant portal |
| Clearance query | `clear_document` (QUERY) | applicant | Email + SMS | "A query on your clearance documents" | Admissions |
| Cleared (6/6) | `clear_document` | applicant | Email + SMS | "You are cleared" | Admissions |
| Reconsideration suggestion | `ApplicantsController.suggestOne` / `notifySuggestions` | applicant | Email | "Your {session} admission — a suggested programme" | Admissions |
| PG application received | `pg_application_trail` (insert) | PG applicant | Email | "Your MOAUM postgraduate application has been received" | PG admissions |
| PG DRAFT → SUBMITTED (legacy path) | trail | PG applicant | Email | "Your MOAUM postgraduate application has been submitted" | PG admissions |
| PG application fee confirmed | trail | PG applicant | Email | "Your application fee is confirmed" | PG admissions |
| PG School decided | `PgAdmissionsController.spgsDecision` | PG applicant | Email | "A decision on your MOAUM postgraduate application" | PG admissions |
| PG checking fee confirmed | trail | PG applicant | Email | "Your admission decision is ready to view" | PG admissions |
| PG accepted | trail | PG applicant | Email | "Your offer of admission is accepted" | PG admissions |
| PG admitted | trail | PG applicant | Email | "You are admitted — your student record is open" | PG admissions |
| PG referee named | `PgPortalController.referees` | referee | Email | "Reference request — {applicant} (MOAUM Postgraduate)" | PG admissions |
| PG reference received | `pg_referee_trail` | PG applicant | Email | "A reference has been received" | PG admissions |
| PG summary requested | `emailSummary` | PG applicant | Email | "Your MOAUM postgraduate application summary" | PG admissions |
| PG research stage changed | `admissions.pg_research_trail` | PG student | Email | "Your research: {stage words}" | PG research |
| Examiner invitation / resend | `ExaminersController.invite` | examiner | Email | "External Examiner Appointment — {University}" | External examiners |
| Examiner account activated | `activate` | inviter + every `academic` holder | Email | "External examiner account activated — {name}" | External examiners |
| Examiner appointment recorded | `appoint` | examiner | Email | "External Examiner Appointment — …" | External examiners |
| Project assigned / reassigned to | `assign`, `reassign` | new examiner | Email | "New Project Assigned for Review — …" | External examiners |
| Project reassigned away / withdrawn | `reassign`, `withdraw` | old examiner / examiner | Email | "Project Assignment Withdrawn — …" | External examiners |
| Review deadline changed | `deadline` | examiner | Email | "Review Deadline Changed — …" | External examiners |
| Review reminder (≤ 3 days) | `ExaminerReminders` (07:15 Lagos) | examiner | Email | "Reminder: Project Review Deadline — …" | External examiners |
| Review overdue | `ExaminerReminders` | examiner; assigner + academic | Email | "Project Review Overdue — …" / "External examiner review overdue — {number}" | External examiners |
| Assessment submitted / resubmitted | `submit` | assigner + academic; examiner | Email | "External Examiner Assessment Submitted — {number}" / "Assessment Received — …" | External examiners |
| Assessment reopened | `reopen` | examiner | Email | "Assessment Reopened for Revision — …" | External examiners |
| Assessment locked | `lock` | examiner | Email | "Assessment Approved and Locked — …" | External examiners |
| Matriculation number issued | `people.matric_tell` | student | Email + SMS | "Your matriculation number" | Matriculation |
| Deferment submitted | `deferment_submit` | student; department `hod` | Email + SMS; Email | "Your deferment request has been received"; "A deferment request awaits the department" | Deferments |
| Department recommended | `deferment_decide RECOMMEND` | student; faculty `dean` | as above | "Your deferment request is recommended by the department"; "A deferment request awaits the faculty" | Deferments |
| Faculty recommended | `FAC_RECOMMEND` | student; `academic` | as above | "Your deferment request is recommended by the faculty"; "A deferment request awaits approval" | Deferments |
| Deferment approved | `APPROVE` | student | Email + SMS | "Your deferment request DEF-… has been approved" | Deferments |
| Deferment rejected | `REJECT` | student | Email + SMS | "Your deferment request has been rejected" | Deferments |
| Correction requested | `CORRECTION` | student | Email + SMS | "Your deferment request requires correction" | Deferments |
| Deferment cancelled | `CANCEL` | student | Email + SMS | "Your deferment request has been cancelled" | Deferments |
| Deferment in force | `deferments_tick` (06:20 Lagos) | student | Email + SMS | "Your deferment is now in force" | Deferments |
| Return approaching | `deferments_tick` | student; `hod` | Email + SMS; Email | "Your deferment is ending soon"; "A student is due to return from deferment" | Deferments |
| Return confirmed | `deferment_confirm_return` | student | Email + SMS | "Welcome back — your return from deferment is confirmed" | Deferments |
| Award approved by Senate | `records.approve_awards` | each graduand | Email + SMS | "Senate has approved your award" | Graduation |
| Script held | `HeldScriptsController.tellStudents` | student | Email + SMS | "Your {code} script is held until you register" | Held scripts |
| Result query answered | `assessment.answer_query` | student | Email; SMS | "Your result query {ref} is answered"; "Your result query is answered" | Result queries |
| Payment confirmed (every path) | `finance.confirm_payment` | student | Email; SMS | "Your payment is confirmed"; "MOAUM: payment {ref} confirmed, receipt {no}." | Payments |
| Kept return emailed | `SnapshotsController.email` | each address typed | Email (+ PDF and workbook) | "<title> · <period> — Rev. Fr. Moses Orshio Adasu University" | Reports |
| Hostel window created / opened | `HostelLifecycleController.window` (≤ 5 000 eligible) | every eligible student | Email + SMS | "Hostel applications are open" | Hostel |
| Hostel application received | `hostel.apply` | student | Email + SMS | "Your hostel application is in" | Hostel |
| Application awaits review | `hostel.apply` (requires_review) | desk (housing, services) | Email | "A hostel application awaits review" | Hostel |
| Review decided | `hostel.review` | student | Email + SMS | "Your hostel application is approved" / "…was not approved" / "…is on the waiting list" / "…needs a correction" | Hostel |
| Bed allocated | `hostel.draw`, `hostel.allocate` | student | Email + SMS | "You have been allocated a bed" | Hostel |
| Waitlisted by the draw | `hostel.draw` | student | Email + SMS | "Your hostel application is on the waiting list" | Hostel |
| Hold lapsed | `hostel.lapse_holds` (hourly) | student | Email + SMS | "Your hostel hold has lapsed" | Hostel |
| Bed offered from the list | `hostel.lapse_holds` | next student | Email + SMS | "A hostel bed has been offered to you" | Hostel |
| Hostel fee confirmed | `hostel.confirm_by_reference` | desk | Email | "A hostel fee has been confirmed" | Hostel |
| Allocation accepted | `hostel.accept` | student | Email + SMS | "Your hostel allocation is accepted" | Hostel |
| Allocation declined | `hostel.decline` | desk; student | Email; Email + SMS | "A hostel allocation was declined"; "Your hostel allocation is declined" | Hostel |
| Checked in | `hostel.checkin` | student | Email + SMS | "You are checked in" | Hostel |
| Transferred | `hostel.transfer` | student | Email + SMS | "Your hostel room has changed" | Hostel |
| Transfer requested | `hostel.request_transfer` | desk; student | Email; Email + SMS | "A room transfer is requested"; "Your transfer request is in" | Hostel |
| Transfer refused | `hostel.decide_transfer` | student | Email + SMS | "Your transfer request was not approved" | Hostel |
| Checkout requested | `hostel.request_checkout` | desk; student | Email; Email + SMS | "A checkout is requested"; "Your checkout request is in" | Hostel |
| Clearance started | `hostel.start_clearance` | student | Email + SMS | "Your hostel clearance has started" | Hostel |
| Damage charge | `hostel.charge` (> 0) | student | Email + SMS | "A hostel damage charge stands against you" | Hostel |
| Clearance complete / outstanding | `hostel.complete_clearance` | student | Email + SMS | "Your hostel clearance is complete" / "Your hostel clearance has outstanding items" | Hostel |
| Allocation cancelled by the desk | `hostel.cancel` | student | Email + SMS | "Your hostel allocation is cancelled" | Hostel |
| Maintenance raised | `HostelLifecycleController.raise` | desk | Email | "A hostel maintenance request" | Hostel |
| Maintenance fixed / closed | `HostelLifecycleController.maintenance` | student | Email + SMS | "Your maintenance request is fixed\|closed" | Hostel |
| Ticket submitted | `TicketNotifier.submitted` | requester; every agent + Director (if `notify_agents_on_new`) | Email | "ICT Support Ticket Received — {n}"; "New ICT support ticket {n} — {category}" | Help desk |
| Ticket opened / status changed | `statusChanged` | requester | Email | "Update on your ICT support ticket {n}" | Help desk |
| Ticket assigned / reassigned | `assigned` | the agent | Email | "Ticket assigned to you — {n}" / "Ticket reassigned to you — {n}" | Help desk |
| Ticket escalated | `escalated` | person escalated to | Email | "Ticket escalated to you — {n}" | Help desk |
| Ticket resolved | `resolved` | requester | Email | "Your ICT support ticket is resolved — {n}" | Help desk |
| Ticket closed (any actor, incl. auto-close) | `closed` | requester | Email | "Your ICT support ticket is closed — {n}" | Help desk |
| Ticket reopened | `reopened` | assigned agent, else every agent | Email | "Ticket reopened — {n}" | Help desk |
| Agent update (non-internal) | `agentUpdate` | requester | Email | "The ICT desk has an update on {n}" | Help desk |
| Requester update | `requesterUpdate` | assigned agent or the desk | Email | "Update from the requester — {n}" | Help desk |
| Service request answered | `platform.answer_request` | student | Email + SMS | "Your request {ref} is resolved" / "Your request {ref} has an answer" (SMS "Your request {ref}") | Help & Requests |
| Document request submitted | `credentials.request_document` | student; desk (free, non-self-service) | Email + SMS; Email | "Document request {ref} submitted"; "A document request awaits" | Documents |
| Processing started | `start_processing` | student | Email + SMS | "Document request {ref} is being processed" | Documents |
| Document generated | `produce_transcript` | student | Email + SMS | "Document request {ref}: document generated" | Documents |
| QC approved / correction / rejected | `qc_transcript` | student | Email + SMS | "Document request {ref} approved" / "…: correction in hand" / "… rejected" | Documents |
| Released | `release_transcript` | student; recipient email | Email + SMS; Email (secure link) | "Document request {ref}: your document is ready"; "An official document from Rev. Fr. Moses Orshio Adasu University" | Documents |
| Delivery failed / returned | `mark_delivery` | student; desk | Email + SMS; Email | "Delivery of {ref} failed"; "A document delivery failed" | Documents |
| All deliveries done | `mark_delivery` | student | Email + SMS | "Document request {ref} delivered" | Documents |
| Request cancelled | `cancel_request` | student | Email + SMS | "Document request {ref} cancelled" | Documents |
| Certificate issued | `issue_certificate` | student | Email + SMS | "Your digital certificate has been issued" | Documents |
| Document revoked | `revoke_document` | student | Email + SMS | "A document of yours has been revoked" | Documents |
| Document reissued | `reissue_document` | student | Email + SMS | "A document of yours has been reissued" | Documents |
| Document flagged | `flag_documents` | desk (records, academic) | Email | "An issued document may need review" | Documents |
| Secure link resent | `DocumentsController.resend` | recipient | Email | "An official document … (resent)" | Documents |

### 8.1 Events that send nothing

The following acts queue no notice, although several screens or hints imply otherwise:

- **Sign-in and accounts:** sign-in, lockout, password change, bootstrap; person created, credential set or reset (the first password is told out of band); office granted or ended.
- **Platform:** mail/SMS settings, outbox retry, readiness, data resets; governance DPIA and DSR acts; DR drills; API keys.
- **Calendar, structure and catalogue:** every act (session made current, roll-over, course created, bound, live, ended; registration opened).
- **Allocation:** allocating a lecturer; an overload ("reported to the Dean" is a HINT string only).
- **Registration:** submit, approve, return, add, drop; attendance; timetable slots. The student reads a return on the registration screen.
- **LMS:** material published, assignment set, submission marked, CA promoted.
- **Library:** issue, return, fine, waiver, reservation ready.
- **SIWES:** supervisor assigned, marks recorded.
- **Admissions:** JAMB status list upload (`load_jamb_admissions` releases decisions without notifying); offer decline; application submission; CAPS load/commit; settings in force; any notice to an office.
- **PG admissions and coursework:** new or advancing applications (nothing to the HOD, Dean or School); registration endorsement; scores; research document accepted/returned; anything to supervisors or panel members.
- **External examiners:** no SMS at all; nothing to the HOD or the PG School unless they assigned.
- **Student records:** status changes, level corrections, biodata decisions ("the student is notified" on the Biodata Changes screen is not implemented), voluntary withdrawals, migrated clearance.
- **Matriculation:** query, withdraw query, confirm, configuration changes.
- **Transfers:** every act (apply, fee, approvals, decline, effect).
- **Clearance:** clear, hold; "Notify held candidates" answers 202 "The notification module is not on the portal yet; nothing was sent."
- **Graduation:** the degree audit (only Senate approval notifies).
- **Results:** publication of a sheet (students are not told); Remind/escalate of a late lecturer (202, nothing sent); a raised query (the department is not told); returns and approvals in the chain.
- **College of Health Sciences:** registration, results, provisional or confirmed decisions, resit, repeat, withdrawal, graduation, postings, logbooks.
- **Finance:** fee schedule changes, bank credits, refunds, reconciliation, GL journals; imported legacy payments and payment history ("no student is notified" by design); NELFUND matching and reversals; withdrawals approved or paid.
- **Expenditure:** vouchers, queries, budgets, tenders, requisitions, stores, assets, grants.
- **HRM:** leave decisions, payslips, movements, instruments, recruitment, appraisal.
- **Hostel:** only the acts listed above notify; window edits after opening and inventory changes do not.
- **Help desk:** internal notes, priority changes, attachments; no SMS.
- **Help & Requests:** a raised request (the office is not told).
- **Clinic:** every act.
- **Documents:** payment confirmed on a request writes the trail only (the general payment confirmation covers it); identity cards, the printed certificate register and the legacy transcript queue send nothing.
- **Reports:** due or overdue returns (no reminder job).

> **Note:** All of the above hold whether or not a provider is configured. Where no SMTP, eBulkSMS or relay is configured, every notice in the first table also stays "Queued" in the outbox (§3.3).

---

*End of Volume 05. The implementation status of every item flagged here is consolidated in 09 Feature Status Report.*
