# 02 — Administrator Manual

**MOAUM Unified University Portal** — Rev. Fr. Moses Orshio Adasu University, Makurdi
Directorate of ICT · Documentation package, volume 02 · Repository state: commit `8c2b6fa`, migrations V001–V263

**Audience.** Super Administrator (`super`), System Administrator (`admin`), Director of ICT (`ict`) and ICT Support Agents (`ictagent`), Registrar (`registrar`) and Deputy Registrar (Academic Affairs) (`dregistrar`), Academic Officer (`academic`), Exams and Records (`records`), Bursar (`bursar`) and the Finance Controller of the College of Health Sciences (`financecontroller`), Director of Internal Audit (`audit`) and Deputy Director of Audit (`deputyaudit`), Director of Human Resource Management (`hrm`), Dean (`pgschool`) and Secretary (`pgsecretary`) of the School of Postgraduate Studies, Provost (`provost`), College Secretary (`collegesecretary`) and MBBS Coordinator (`mbbscoordinator`), Deputy Registrar (Housing, Welfare, Passages) (`housing`), Vice-Chancellor (`vc`) and Deputy Vice-Chancellor (Academic) (`dvc`), and the documents office (the Registry and Exams and Records officers who work `/credentials/documents`).

**How to read this volume.** Every screen is named by its menu label and page title, with its URL in backticks. Every procedure is numbered. Every feature carries a status where it matters — **IMPLEMENTED**, **PARTIALLY IMPLEMENTED**, **CONFIGURED BUT UNUSED**, **PLACEHOLDER** or **NOT IMPLEMENTED** — and nothing unfinished is presented as finished. Where a screenshot belongs, a marker `> **Screenshot Required:**` names the page, the URL and what the picture must show. The complete office × module matrix is in *04 Role and Permission Matrix*; the screen-by-screen map is in *05 Module Navigation Guide*; end-to-end workflows are in *06 Workflows*; the technical background (environment variables, deployment, jobs) is in *03 Technical Documentation*.

**Demo accounts.** `docs/demo-accounts.md` in the repository lists a demonstration sign-in for every office (`demo.<office>`) and demonstration students and an applicant, created by `bash db/demo.sh`. The password is printed in that file, not here. A live system removes them with "Remove demo data only" on the platform dashboard (§3.11.6).

---

## Table of contents

1. [Administration model](#1-administration-model)
   1.1 [Offices, not roles](#11-offices-not-roles) · 1.2 [Grants, scope and instruments](#12-grants-scope-and-instruments) · 1.3 [The acting office](#13-the-acting-office) · 1.4 [The audit spine and the reason header](#14-the-audit-spine-and-the-reason-header) · 1.5 [Maker–checker where it exists](#15-makerchecker-where-it-exists) · 1.6 [What the Super Administrator can and cannot do](#16-what-the-super-administrator-can-and-cannot-do) · 1.7 [Menus and guards do not always agree](#17-menus-and-guards-do-not-always-agree)
2. [Initial setup guide](#2-initial-setup-guide)
   2.1 [The order of setup](#21-the-order-of-setup) · 2.2 [Bootstrap the first account](#22-bootstrap-the-first-account) · 2.3 [People, sign-ins and offices](#23-people-sign-ins-and-offices) · 2.4 [Academic sessions, semesters, the CURRENT session and unit limits](#24-academic-sessions-semesters-the-current-session-and-unit-limits) · 2.5 [Faculties, departments and programmes](#25-faculties-departments-and-programmes) · 2.6 [Courses, course structures and opening registration](#26-courses-course-structures-and-opening-registration) · 2.7 [Grading policy](#27-grading-policy) · 2.8 [Fee schedules, instalments, clearance scheme and the other fees](#28-fee-schedules-instalments-clearance-scheme-and-the-other-fees) · 2.9 [Payment gateways](#29-payment-gateways) · 2.10 [Mail server, SMS provider and relays](#210-mail-server-sms-provider-and-relays) · 2.11 [The notice pipeline](#211-the-notice-pipeline) · 2.12 [Matriculation number format](#212-matriculation-number-format) · 2.13 [Admission settings and the Post-UTME examination](#213-admission-settings-and-the-post-utme-examination) · 2.14 [Document policies and templates](#214-document-policies-and-templates) · 2.15 [Hostel inventory, window and rules](#215-hostel-inventory-window-and-rules) · 2.16 [Help desk categories, SLA and auto-close](#216-help-desk-categories-sla-and-auto-close) · 2.17 [Clearance units and purposes](#217-clearance-units-and-purposes) · 2.18 [API keys register](#218-api-keys-register) · 2.19 [NDPA register](#219-ndpa-register) · 2.20 [Go-live readiness](#220-go-live-readiness)
3. [Daily administration by office](#3-daily-administration-by-office)
   3.1 [Registry](#31-registry-registrar-and-deputy-registrar-academic-affairs) · 3.2 [Academic Office](#32-academic-office) · 3.3 [Exams and Records](#33-exams-and-records) · 3.4 [Bursary](#34-bursary) · 3.5 [Internal Audit](#35-internal-audit) · 3.6 [Human Resource Management](#36-human-resource-management) · 3.7 [School of Postgraduate Studies](#37-school-of-postgraduate-studies) · 3.8 [College of Health Sciences](#38-college-of-health-sciences) · 3.9 [Housing](#39-housing) · 3.10 [Documents office](#310-documents-office) · 3.11 [ICT Directorate](#311-ict-directorate) · 3.12 [Super Administrator and System Administrator](#312-super-administrator-and-system-administrator) · 3.13 [Vice-Chancellor and DVC (oversight)](#313-vice-chancellor-and-deputy-vice-chancellor-oversight) · 3.14 [Linkages & Partnerships and the Legal Officer](#314-linkages--partnerships-and-the-legal-officer)
4. [Periodic administration](#4-periodic-administration)
5. [Configuration guide](#5-configuration-guide)
6. [Audit trail and compliance](#6-audit-trail-and-compliance)
7. [Reports catalogue for administrators](#7-reports-catalogue-for-administrators)
8. [Administrator troubleshooting](#8-administrator-troubleshooting)
9. [Quick start](#9-quick-start)

---

## 1. Administration model

### 1.1 Offices, not roles

The portal has no "roles" in the usual sense. A person holds **offices**. An office is a row of `ref.office` (34 rows: 32 staff offices plus `applicant` and `student`; `db/verify.sql` refuses a deployment whose register does not hold exactly 34). Each office has a code, a label and a **scope kind** that says what a grant of it is bounded to:

| Scope kind | Meaning | Offices |
|---|---|---|
| `platform` | The whole service | `super`, `admin`, `ict`, `ictagent` |
| `institution` | The whole University | `vc`, `dvc`, `registrar`, `dregistrar`, `academic`, `records`, `bursar`, `audit`, `hrm`, `pgschool`, `pgsecretary`, `extexaminer`, `housing`, `student`, `applicant` |
| `college` | One college | `provost`, `collegesecretary`, `financecontroller` |
| `faculty` | One faculty | `dean`, `facultyofficer`, `facultyexams` |
| `department` | One department | `hod`, `siwes` |
| `programme` | One programme | `exams` |
| `course` | Own courses | `lecturer` |
| `unit` | One administrative unit | `deputyaudit`, `services`, `security`, `library` |
| `level` | One level, 200–600 | `mbbscoordinator` |

Every API endpoint carries a guard that names the offices allowed to call it. The guard is the truth; the menu is a convenience. The full module × office matrix derived from every guard is in *04 Role and Permission Matrix*, and this volume cites it rather than repeating it. No screen edits `ref.office`; offices are added by migration.

### 1.2 Grants, scope and instruments

A person (`iam.person`) is created once. Each office they hold is a **grant** (`iam.office_assignment`) with a `valid_from`, an optional `valid_to`, a scope (`scope_kind` + `scope_id`) and an **instrument** — the letter or minute under which the office is held. A grant without an instrument is refused by the database ("An office is held under a letter or minute; none was given."). A grant is never deleted: it is **ended** with a date and a reason (`iam.end_grant`), and the reason goes on the record.

Scope is not in the sign-in token. It is applied per request by `shared/OfficeScope.java`: a department office (`hod`, `exams`, `siwes`, `lecturer`) is held to its department — the grant's scope, else the person's `lecturer` grant's department, else `hrm.staff_record.home_department`; a faculty office (`dean`, `facultyofficer`) to its faculty. An office that resolves to nothing is bound to the sentinel `__none__` and sees nothing, which is why a Head of Department whose grant carries no department sees "Your Head-of-Department office is not tied to a department yet".

> **Warning:** Scope is enforced only where a controller calls `OfficeScope`. Dossier findings name four surfaces that are **not** office-bound in code: `GET /student/records/{view}` (the Records & Queries tabs take the scope from the URL), `/students/{id}` (any reader office may open any student), the faculty-list query/confirm actions under Matriculation, and the University-wide transfer list at `/transfers`. Administrators should know this when granting reader offices.

### 1.3 The acting office

A person may hold several offices. At sign-in the token carries every live office as an authority; the browser keeps one **acting office** in the readable cookie `moaum_office` and sends it on every request as `X-Active-Office`. The "Signed in as" select at the top of the sidebar changes the acting office; it is a cookie change only, and the API refuses any office the token does not carry ("The office 'x' is not one this token carries").

Two consequences matter to administrators:

- A grant made today takes effect at the person's **next sign-in** (the token is minted with the offices as of sign-in).
- A request with **no** acting office may read but not write: the database refuses the write and the API answers **403 `NO_ACTING_OFFICE`** (§1.4).

The session itself lasts 12 hours (`platform.session.absolute_end`), is refused after an API restart ("The portal was updated. Sign in again." — the *session floor*), and locks after five failed passwords for fifteen minutes.

### 1.4 The audit spine and the reason header

Every state table that is not expressly exempt carries an `AFTER INSERT OR UPDATE OR DELETE` trigger, `audit.record()`, which writes a hash-chained entry naming the **actor**, the **acting office**, the **reason** and the **correlation id** — and which **refuses the write** when the transaction carries no actor and office (SQLSTATE 23514 "unattributed change to schema.table — no audit context on this transaction"). The application places those settings at the start of every transaction from the request's `AuditContext`; `ProblemHandler` turns the refusal into 403 `NO_ACTING_OFFICE` with the remedy "Send X-Active-Office with one of the offices your token carries."

Every write the screens make also sends an **`X-Reason`** header. The reason is stored on the audit entry and, on most administrative screens, is also the text of the success toast ("Fee item stated for 2026/2027: School fees"). Modals that ask "Reason, as it will read in the log" are asking for this text. Exempt tables (credentials, password hashes, gateway keys, mail/SMS secrets, session rows, blobs, the notice outbox's own log) are listed with a written reason in `audit.exemption`; the events *about* them (a key set, a password reset) are on the spine. Section 6 describes the entry, the chain and the screens that read it.

### 1.5 Maker–checker where it exists

The portal enforces four-eyes in specific places, and in two different ways. Where it is **by person** the database compares `moaum.actor_id`, so one person holding several offices still cannot approve their own act. Where it is **by office** the rule is that a different office must act, not necessarily a different person.

| Where | Rule | Enforced by | Status |
|---|---|---|---|
| Bank credits (`/finance/exceptions`) | Proposer ≠ approver | SQL by person (`ck_bc_two_people`) | IMPLEMENTED |
| Refunds (`/finance/refunds`) | Raiser ≠ approver; paid only after approval | SQL by person (`ck_rf_two_people`) | IMPLEMENTED |
| Wallet withdrawals (`/finance/nelfund?tab=withdrawals`) | Approver ≠ payer | SQL by person | IMPLEMENTED |
| Payroll runs (`/payroll`) | Builder ≠ approver | SQL by person | IMPLEMENTED (engine) — see §3.6 for the honest status of payroll |
| Requisitions (`/finance/requisitions`) | Raiser ≠ approver | SQL by person (`ck_rq_two_people`) | IMPLEMENTED |
| Payment vouchers (`/vouchers`) | No person acts twice in the chain (BR-006); each desk signed by its office | SQL by person and by acting office | IMPLEMENTED |
| Results approval chain (`/results/chain`, `/results/approvals`) | The person who took the previous stage may not take the next (BR-006); the office-per-stage map is **UI only** | SQL by person; office map in `Sheets.DESK` only | IMPLEMENTED (person) / PARTIALLY IMPLEMENTED (office) |
| Digital documents release (`/credentials/documents/requests/{id}`) | The officer who produced the document does not release it | SQL by person (V262) | IMPLEMENTED |
| Carry-over reconciliation (`/carry-over-reconciliation`, V791) | The officer who prepared a batch does not apply it (`CRC_SAME_OFFICER`) | SQL by person | IMPLEMENTED |
| Deferments (`/deferments/{id}`) | Bursary → HOD → Faculty → Academic Office (forwarding) → DVC (final approval), each at its own stage | SQL `people.deferment_office_may` + Java `may()` + bound | IMPLEMENTED (V264) |
| Office grants (`/people`) | None — any of six grantor offices may grant any office, including `super` | — | NOT IMPLEMENTED (no two-person rule) |
| Data reset / remove demo (platform dashboard) | A typed word and a reason; no second approver | SQL | IMPLEMENTED (single officer) |

### 1.6 What the Super Administrator can and cannot do

`super` is a platform office, not a master key. It is named on most guards but **omitted from several**, and where it is omitted the API refuses it regardless of menu or intent. The matrix in *04 Role and Permission Matrix* is authoritative; the list below is what an administrator most often trips over.

**Super Administrator can:** create people, credentials and grants (including granting itself any office); write the academic calendar; create, import, archive and delete structure (with `ict`); configure mail, SMS, gateways and API keys; read the audit trail and the security posture; run matriculation configuration (`MatricFormatController.CONFIG`); act on the CBT question bank; run every hostel desk; act on deferments at any stage (REGISTRY group); confirm PG fees, decide PG applications at every desk and admit; record HR movements, build and approve payroll; post journals; raise and pay vouchers and sign audit desks (`super` bypasses the desk-office check); issue library loans; act as the clinic; reset data.

**Super Administrator cannot** (the guard omits `super`):

| Act | Who may | Guard |
|---|---|---|
| Load, commit or withdraw a JAMB CAPS list | `academic`, `registrar` — and the *acting* office must be one of them | `AdmissionsController.LOADERS`, `CapsIntakeService.requireUploadingOffice` |
| Record decisions, release scores or decisions, seat legacy screening batches | `academic`, `registrar`, `dregistrar` | `ApplicantsController.OFFICE` |
| Edit admission settings | `academic`, `registrar`, `dregistrar` | `AdmissionSettingsController.SECRETARIAT` |
| Write a student's biodata, change status, correct level, run the intake | `academic`, `registrar`, `dregistrar` | `StudentController.WRITERS` |
| Run matriculation or issue a single number | `academic`, `registrar`, `dregistrar` | `MatriculationController.RUNNERS` |
| Approve or return a course registration | `hod` (and `super`) — note `super` **is** allowed here | `HOD_APPROVES` |
| Record the Senate minute that publishes results | `registrar`, `dregistrar` | `ResultsController` line 256 |
| Create or open an examination session | `records`, `academic`, `registrar`, `dregistrar` | `EXAMS` |
| Enter marks on a score sheet | `lecturer`, `exams`, `academic` | `ENTRY` |
| Sign a clearance unit | `academic`, `registrar`, `dregistrar`, `dean`, `hod`, `bursar`, `library`, `services`, `housing` | `ClearanceController.SIGNERS` |
| Run the degree audit or approve the graduation list | audit: `academic`, `registrar`, `dregistrar`, `records`; approve: `registrar`, `dregistrar`, `academic` | `GraduationController` |
| State fee lines, confirm a reference, put the clearance scheme in force | `bursar`, `super` — allowed | `FinanceController.BURSARY` |
| Release, reissue or issue a digital document | `registrar`, `dregistrar`, `academic` | `DocumentsController.SIGNERS` |
| Revoke a digital document | `registrar`, `vc` (also a CHECK constraint on the recorded office) | `REVOKERS`, `ck_revoke_office` |
| Take the College's Professional-examination results as an examiner | College desk offices and College department offices | `CollegeController.EXAMINERS` (super **is** in DESK) |
| Read an applicant's O'Level screening score | `academic` only | `OlevelController.SCORE_OFFICE` |
| Act as a document requester's Registry clearance recorder | `academic`, `registrar`, `dregistrar`, `records` | `ApplicantsController.REGISTRY` |

> **Tip:** When `super` is refused, the answer is a 403 with the office list in the problem body. The remedy is never to grant `super` more power in the database; it is to grant the person the office the act belongs to, under an instrument, from `/people`.

### 1.7 Menus and guards do not always agree

The menus (`frontend/src/lib/menus.ts`) were drawn from the prototype and are not generated from the guards. Known mismatches an administrator will meet:

| Symptom | Cause | Status |
|---|---|---|
| Registrar opens "Audit Trail" and sees a 403 notice | `/api/v1/audit/entries` admits `ict, admin, super, audit, deputyaudit, vc` only | NOT IMPLEMENTED (menu only) |
| Finance Controller (CHS) and PG Secretary open "Fee Setup and Schedule" and the reads fail | `FinanceController.READERS` excludes `financecontroller`, `pgsecretary`, `deputyaudit` | PARTIALLY IMPLEMENTED |
| HOD / Support Services open "Requisitions", Library / Support Services open "Stores", Support Services open "Alumni" and get 403 on the data | those offices are not in the module guards | PARTIALLY IMPLEMENTED |
| The calendar and examination sessions have one owner | Session & Semester Setup and Examination Sessions are the Director of ICT's, under Portal Management; every other office reads them, and the Registrar, the Deputy Registrar and the Super Administrator may still make a planned session current (by the URL `/calendar`) | IMPLEMENTED |
| "Verify a Card" (Chief Security Officer's home) has no URL | route id `t/idverify` is not in `Shell.tsx` ROUTES | PLACEHOLDER |
| Menu items "Platform & Integrations", "Setup Console", "Movements" (HR home) open the office's dashboard at `/` | home ids resolve to `/`; the titles come from the prototype | IMPLEMENTED (dashboard) — titles stale |
| Numbered badges in the menu ("7", "12", "!") | fixtures in `menus.ts`; the Shell shows only live counts from `iam/me.waiting` | Not rendered |

---

## 2. Initial setup guide

This section is written in the order a new deployment needs. Every step is one that exists on the portal today. Where the University's configuration is seeded by migration and has no screen, the step says so and names the table so that ICT can change it by a new migration (never by editing an applied one — the migration runner stops the deployment when an applied file's SHA-256 changes).

### 2.1 The order of setup

| # | Step | Screen | Who (guard) | Depends on |
|---|---|---|---|---|
| 1 | Environment and secrets on the API service (`MOAUM_AUTH_HMAC_SECRET` ≥ 32 bytes, `MOAUM_CONFIG_KEY`, `MOAUM_PORTAL_URL`, database URL) | Railway service variables — see *03 Technical Documentation* | ICT | — |
| 2 | Bootstrap the first account | `/login/first` | Whoever holds the HMAC secret | 1 |
| 3 | People, sign-ins, offices | `/people`, `/people/lecturers`, `/people/staff` | Registrar, DR(AA), ICT, admin, super (readers/grantors vary) | 2 |
| 4 | Sessions, semesters, the CURRENT session, unit limits | `/calendar` | ict (making a session current: ict, registrar, dregistrar, super) | 3 |
| 5 | Faculties, departments, programmes | `/structure/faculties`, `/structure/departments`, `/structure/programmes` | `ict` only | 3 |
| 6 | Course structures, department courses, open registration | `/catalogue/upload`, `/catalogue`, `/catalogue/structure` | `ict` (uploads); HOD/academic/Registry (courses) | 4, 5 |
| 7 | Grading policy — seeded; confirm | (none) | ICT by migration | — |
| 8 | Fee schedule, clearance scheme, applicant/PG/transfer fees | `/finance/fees` | Bursar, super | 4, 5 |
| 9 | Payment gateways | `/finance/gateways` | keys: ict, admin, super | 1 |
| 10 | Mail server, SMS gateway | `/platform/mail`, `/platform/sms` | ict, admin, super | 1 (`MOAUM_CONFIG_KEY`) |
| 11 | Matriculation number format | `/matriculation/config` | academic, registrar, dregistrar, super | 5 |
| 12 | Admission settings, load cut-off, O'Level grading, Post-UTME examination | `/admissions/settings`, `/admissions/putme/setup` | academic, registrar, dregistrar | 4, 5, 8 |
| 13 | Document policies and templates | `/credentials/documents/settings` | registrar, dregistrar, academic, super | — |
| 14 | Hostel inventory, window and rules | `/hostel/inventory`, `/hostel/window` | housing, services, registrar, admin, super | 4, 8 |
| 15 | Help desk categories, SLA, auto-close | `/helpdesk/settings` | ict, admin, super | — |
| 16 | Clearance units — seeded; confirm | (none) | ICT by migration | — |
| 17 | API keys register (register only) | `/api-keys` | ict, admin, super | — |
| 18 | NDPA register — seeded activities; log requests | `/governance` | registrar, dregistrar, ict, super | — |
| 19 | Go-live readiness check | `/readiness` | super, ict, admin, registrar, dregistrar, academic, bursar | all |
| 20 | Remove demo data | platform dashboard `/` (ict, super) | super, ict | — |

The repository's `docs/go-live-readiness.md` orders the same work as a checklist; the live equivalent is `/readiness` (§2.20).

### 2.2 Bootstrap the first account

**Status: IMPLEMENTED.** The bootstrap runs once, while `iam.credential` is empty.

```text
/login
 → "First account"
 → Create the first account  (/login/first)
```

1. Open `/login/first`.
2. Fill **Bootstrap secret** — the value of `MOAUM_AUTH_HMAC_SECRET` on the API service ("It is checked, never stored here"). It travels as the header `X-Bootstrap-Secret`.
3. Fill **Surname**, **Given names**, **Staff number** (optional), **Username** ("The staff number or an email address"), **Password** (at least ten characters).
4. Press **Create and sign in**.

Outcome: the person is created and granted four offices under the instrument "Bootstrap of the portal, Directorate of ICT" — `registrar` (institution), `academic` (institution), `ict` (platform), `super` (platform) — the credential is set, and the browser is signed in as `registrar` and taken to `/people`. A second attempt answers `AUTH_BOOTSTRAPPED` ("The portal already has accounts; the first one is made once."); a wrong secret answers `AUTH_BOOTSTRAP_SECRET`.

> **Screenshot Required:** Create the first account — `/login/first` — the six fields and the "Create and sign in" button, with the hint under Bootstrap secret visible.

> **Note:** The bootstrap person holds `registrar` and `academic`. Real office holders should be created next (§2.3) and the bootstrap person's institutional grants ended with a reason once the Registrar and the Academic Officer are on the portal.

### 2.3 People, sign-ins and offices

**Status: IMPLEMENTED.** Screen: Users & Roles — `/people` (menu: super, ict, admin under Administration; dashboard shortcuts `/people?new=person` and `/people?new=grant` for ict, admin, super, registrar, dregistrar).

Guards: readers `registrar, dregistrar, hrm, ict, admin, super, audit`; credentials `registrar, dregistrar, ict, admin, super`; grantors `registrar, dregistrar, vc, super, ict, admin`.

> **Screenshot Required:** Users & roles — `/people` — the four tiles, the "People on the register" table with the State pills and the three action buttons, and the "Staff accounts and the offices they hold" panel.

**2.3.1 Create a person.**

1. Press **+ New person**.
2. **Surname** and **Given names** (required); **Staff number** (optional, unique — the database answers 409 `ALREADY_EXISTS` on a duplicate); **Email** ("Where a password reset and notices are sent"); **Phone** (optional, for SMS).
3. Save → toast "Person created".

**2.3.2 Give a sign-in.** In the person's row press **Create account** (or **Reset password** later).

1. **Username** — the staff number lower-cased is prefilled; an email address is also accepted; at least three characters; unique ("'x' already signs somebody else in.").
2. **First password** — at least ten characters and not containing the username. **Generate** fills in twelve random characters with none of the look-alikes (0/O, 1/l/I) and shows them so they can be read out; **Show**/**Hide** toggles what is typed.
3. Save → toast "Account created by the Registry". The credential is flagged `must_change`; at first sign-in the holder is sent to **Your password** (`/account/password`) and must choose a password of ten or more characters. The first password is told to the person out of band; the portal never writes it anywhere.

**2.3.3 Grant an office.** Press **Grant an office** on the row (or **+ Grant an office** in the lower panel, or the dashboard's shortcut, which open the form with nobody chosen: type a surname or a staff number in **Person** and pick from the list; **Grant** stays disabled until a person is chosen). The form says whether the person already has a sign-in and how many offices they hold now. An account with no office reaches nothing, so a member of non-academic staff loaded by §2.3.7 needs both: **Create account** (§2.3.2) and **Grant an office** (the office of their unit: Bursary, Registry, Library, Security, Support Services…); the credential form says so when the person holds no office.

| Field | Rule |
|---|---|
| Office | From `ref.office`; choosing one presets "Bounded to" from its scope kind |
| Which one | The faculty, department, programme or course code; a unit; a level 200–600 for the MBBS Coordinator; blank for the University or the platform |
| From / To | An acting grant must carry a To date; `valid_to ≥ valid_from` |
| Authority for the grant | Required. Free text, e.g. "Registrar, memo REG/2026/318" |

Outcome: toast "<office> granted under <instrument>"; the grant appears in "Staff accounts and the offices they hold" with Bounded to, Granted by, From and To. The grantor is always the acting person, never a typed name.

Rules the database applies: an `mbbscoordinator` grant must be `scope_kind = level` in 200–600 and the person must already hold a `lecturer` office in a College department ("Grant the lecturer's office in a College department first"); `IAM_NO_SUCH_OFFICE`, `IAM_GRANT_NEEDS_INSTRUMENT`.

**2.3.4 End a grant.** Press **End** on the grant: "Ended with effect from" (today when blank) and "Reason, as it will read in the log" (required). The grant is kept with its `valid_to`; it is never deleted.

**2.3.5 Contact details.** **Contact** on the row sets Email and Phone (`PUT /iam/persons/{id}/contact`). This is the address a password reset goes to; a staff account with no email is emailed only if its username is itself an email.

**2.3.6 Bulk onboarding of teaching staff.** Upload Lecturers — `/people/lecturers` (super, ict, admin). **Status: IMPLEMENTED.** Download the template (columns **PNO, Full Names, Sex, Date of 1st Appt, Department, Present Rank, Phone No, CONUASS**), fill it and upload the `.xlsx`. The file needs PNO, Full Names and Department columns. Each row becomes a person + a sign-in (username and first password both `P<PNO>`, `must_change`) + a `lecturer` office at the home department + an establishment record (`hrm.staff_record`). Rows are sent 25 at a time; the import is idempotent, so re-uploading fills gaps; rows whose department does not exist are reported ("Create these departments first, then re-upload"). The panel below lists teaching staff on record with **Add staff**, **Edit** and **Delete** on each row, and **Delete selected** for the ticked rows (V656, §2.3.8).

> **Warning:** The lecturer import issues predictable first passwords (`P<PNO>`). Tell each lecturer to sign in and change it promptly; anyone who knows a PNO could sign in first.

**2.3.7 Bulk load of non-academic staff.** Upload Non-Academic Staff — `/people/staff` (registrar, dregistrar, hrm, ict, admin, super). **Status: IMPLEMENTED.** Template columns **PNO, Full Names, Sex, Date of 1st Appt, Department, Present Rank, Phone No, CONTISS**. **Check a File (.xlsx)** runs a dry run (rows read, would be added, already on record, "Not placed, as spelt in the sheet: …" for unit spellings the unit register does not know); then **Load All n Rows** or **Load the n Placed Rows**. No sign-in and no office are issued by this loader; it creates the person and the establishment record only. Unit spellings live in `ref.unit_alias`, added by ICT by migration. **Add staff** adds one person through the same import (the unit picked from the register or typed as a known spelling; the date of first appointment from a date field); each row has **Delete**, and ticked rows **Delete selected** (V656, §2.3.8).

**2.3.8 Deleting staff, teaching and non-academic (V656).** **Delete** on a row, or **Delete selected**, opens a dialog that first asks the server what each person is tied to: every record that points at them (a class taught or examined, allocation history, a score or decision recorded, a ticket, a payslip or leave request, an identity card), a sign-in made or tried, a change made on the portal. A person tied to nothing (added by mistake, never used) is **deleted permanently**. A person tied to anything is **deactivated**: off every list, sign-in refused, every office grant ended yesterday, open sessions ended, and everything they did kept as it was. **What to do** chooses *Delete where possible, deactivate the rest* (recommended), *Deactivate only*, or *Delete only* (a tied person is then left as they are). A **reason** is required (added in error, a duplicate, left the University, deceased, or other, described). Refused, and left as they are: yourself; anyone holding a live office other than lecturer (Head of Department, Dean, …: end it on Users & roles first); anyone who is also a student. Teaching staff are deleted by the Registry and the Directorate of ICT (as their sign-ins); non-academic staff also by Human Resources. **Removed staff**, below each list, shows every deletion, deactivation and restoration with who, when, why and what tied them; **Restore** on a deactivation puts the person back on the list, able to sign in, with the offices the deactivation ended reopened (once; a deletion cannot be restored, the person is added again). Adding a staff id that belongs to a deactivated person is refused with a pointer to Restore. The record of changes (`iam.staff_change`) is never altered.

**2.3.8 What is not on the portal.** Ending a *person* (a leaver) from the UI — **NOT IMPLEMENTED**; `iam.person.ended_on` is read by sign-in but no endpoint in the IAM module sets it. Listing or ending another person's sessions — **NOT IMPLEMENTED** (only the caller's own sessions have endpoints, and no screen calls them). Keycloak single sign-on with MFA — **IMPLEMENTED in code, NOT DEPLOYED**; it appears on the sign-in card only when `MOAUM_SSO_ISSUER`, `MOAUM_SSO_CLIENT_ID` and `MOAUM_SSO_CLIENT_SECRET` are set (`docs/keycloak.md`).

### 2.4 Academic sessions, semesters, the CURRENT session and unit limits

**Status: IMPLEMENTED.** Screen: Session & Semester Setup — `/calendar?session=YYYY/YYYY` (menu: the Director of ICT's Portal Management; every change — sessions, semesters, unit limits, closing, archiving, roll-over, enrol-all — is `ict` alone, and the API refuses every other office). Making a planned session current, with its Senate minute, is open to `ict`, `registrar`, `dregistrar` and `super` (the Registry and the Super Administrator reach the screen by its URL). Reads are open to any signed-in person, and to everyone but the Director of ICT the screen is read only. Until 29 September 2026 the Academic Office held this screen; it now reads it.

```text
Portal Management
 → Session & Semester Setup   (/calendar)
```

> **Screenshot Required:** Session & semester setup — `/calendar` — the four tiles, the "Academic sessions" table with State pills, the "Semesters of <session>" table and the "Levels and unit limits" panel.

**2.4.1 Create a session.** Press **+ New session**.

| Field | Rule |
|---|---|
| Session | `YYYY/YYYY` (client check "The session has to be named as the University names one"); locked on edit |
| Opens / Closes | `ends_on > starts_on`; no two sessions may overlap (`ex_session_no_overlap`) |
| Semesters | "2" or "3 (Summer semester)" |
| Senate minute | Required before the state may be Current |
| State | Planned / Current / Closed |

Rules: exactly one session is CURRENT (`uq_session_one_current`); CURRENT requires a non-blank Senate minute (`CAL_MINUTE_REQUIRED` — "A session stays planned until its Senate minute is recorded against it, and none was given."); saving with State = Current calls make-current and closes whatever else was current in the same transaction. "End this session" in the modal footer asks a reason and closes the session.

**2.4.2 Semester windows.** Press **+ New semester** or **Edit windows** on a semester.

| Field | What it does |
|---|---|
| Semester | First / Second / (Third) — number 1–3 |
| State | Not yet open / Open / Closed |
| Lectures from / to | Informational dates (order checked) |
| Registration opens | "Makes the course form writable for cleared students." |
| Registration closes | "Freezes the register — and the register is what every score sheet is generated over." |
| Late registration closes | The add/drop window and the date after which a held script lapses |
| Examinations from / to | "Locks the examination roll." |
| Score sheets due | "What the escalation clock counts from." |
| Result query window | Free text (the actual window is seven calendar days from publication, fixed in SQL) |

> **Note:** Setting the examination dates here does **not** open an examination session; that is done under Examination Sessions (`/examinations/sessions`, §3.3.1). The Go-Live Readiness gate "A semester is open" reads the semester State on this screen.

**2.4.3 Levels and unit limits.** Press **+ New level** or **Edit** on a level: Level (the select offers 100–600; the database also holds 700–900, editable only through an existing row's Edit), Applies to (All programmes / MBBS, LL.B and other five-year programmes / One programme), Minimum and Maximum units per semester, Maximum units on probation (blank = probation pronounced but no unit cut), Carryover counts (Yes/No), Senate minute. Seeded rows: 100–400 "All programmes" 18–24; 500 "MBBS, LL.B and other five-year programmes" 18–24; 600 "MBBS" 18–24; 700 PGD 9–48; 800 Master's 6–48; 900 MPhil/Doctoral 0–48; `probation_max_units` is NULL for every row, so the probation unit ceiling is **CONFIGURED BUT UNUSED** until a value is set.

**2.4.4 Roll-over and enrol-all.** At the top of the screen: **Roll into <session>** (confirm) runs `people.roll_over_session` — promotes continuing students one level into the new session (opened as PLANNED if new), needs the word ROLLOVER and a reason, and is idempotent; **Enrol all into <session>** backfills `people.enrolment` rows for the loaded cohort. Both are periodic acts (§4.1).

### 2.5 Faculties, departments and programmes

**Status: IMPLEMENTED — Director of ICT only.** Since commit `8c2b6fa` the API guard `UPLOADERS` names `ict` alone for creating, importing, editing, archiving and deleting faculties, departments and programmes, and the three screens act for that office only ("This desk is for the Directorate of ICT…" otherwise). Menu (ict, Academic group): Upload or Create Faculties `/structure/faculties`, Upload or Create Departments `/structure/departments`, Upload or Create Programmes `/structure/programmes`.

| Screen | Form fields | Import file (`.xlsx`; departments also `.csv`) | Delete rule | Export serial |
|---|---|---|---|---|
| Faculties | Code (fixed on edit), Name | Code, Name | Only when no department or programme hangs on it | FAC |
| Departments | Code, Name, Faculty (code or name) | Code, Name, Faculty | Only when no programme and no course | DEP |
| Programmes | Code `^C[0-9]{5}$`, Name, Faculty, Department (optional; blank = the faculty), Category UNDER GRADUATE / POST GRADUATE, Minimum score | same columns | Only if nothing hangs on it; **Archive/Restore** keeps the code | PRG |

Each screen has **Download template**, **Upload … (.xlsx)** (reporting saved / bad_code / no_faculty / rows with no name), a table with edit and delete icons, and **Download Excel** / **Download PDF** (branded, S/N first, names A–Z).

> **Screenshot Required:** Upload or Create Programmes — `/structure/programmes` — the add form, the upload button and the table with the archived pill and Archive/Restore actions.

> **Note:** The programme code is JAMB's course code (`C` + five digits). The matriculation number's faculty segment, programme code and series are configured separately on `/matriculation/config` (§2.12), and a new programme carries **no** matriculation programme code until the Registry gives it one.

### 2.6 Courses, course structures and opening registration

Three screens share this work. Only the first is ICT's.

**2.6.1 Upload course structure — `/catalogue/upload` (ict).** **Status: IMPLEMENTED.**

1. Choose the **Programme** (searchable) and the **Curriculum** (CCMAS — MOAU cohorts / CCMAS — BSU cohort / BMAS / CCMAS any cohort).
2. **Download template** — columns **Course Code, Course Title, Units, Status, Level, Semester, Lecture Hours, Practical Hours**. A workbook may also carry `programme_code` and `course_category` / `curriculum` columns to load many programmes at once. A CCMAS `.docx` is also accepted and is parsed by its headings ("100 Level", "First Semester") and tables.
3. Choose the file; the preview shows Courses read / Levels / With a code the rule rejects; programmes not on the register are held back and listed ("Download the list").
4. Press **Load N courses** — one import per programme + curriculum group.

As implemented (`catalogue.import_courses_rows`): programme resolved by code or name ("no programme is coded or named X"); the course code is normalised (the table CHECK is wider than the create form's `ABC 123` rule, so `BSU-SOC-101`-style codes import); units capped at 12; level defaults 100 (only 100–600 kept); semester defaults 1; Status letter C/R/E/G → kind Core/Required/Elective/GST; the course is upserted (an existing LIVE/ENDED state is kept; BOARD/SENATE is lifted to LIVE) together with its structure row (`catalogue.course_offer`); each row is in a savepoint so one bad row is counted, not fatal.

Also on this screen: **Open course registration for a session** (Session `YYYY/YYYY`, Semester) — creates an offering for every non-ended course of that semester bound to some programme (`registration.open_course_registration`; "no academic session % on the calendar — open the session first"; idempotent); **All courses — Excel/PDF** (serial CAT: Faculty, Programme Code, Programme, Level, Semester, Course Code, Title, Units, Kind, Basis, Curriculum); **View loaded courses**.

> **Screenshot Required:** Upload course structure — `/catalogue/upload` — programme and curriculum selects, the preview panel after a file is chosen, and the "Open course registration for a session" panel.

> **Note:** The screen's explanatory note still says "and HODs" may upload; only `ict` can. The opening of registration is also allowed to `super, admin, hod, dean, academic, registrar, dregistrar` by guard, but the only button is on this ICT screen.

**2.6.2 Department courses — `/catalogue?dept=` (HOD; also dean, academic, dregistrar, registrar, admin, super).** **Status: IMPLEMENTED.** **+ New course** (Code "Three letters, a space, three digits — e.g. CSC 311; or BSU- or MOAU- before them — e.g. BSU-PHY 106" (V592), Units 0–12, Title, Level 100–600, Semester, Kind Core Courses/Required/Elective/GST) creates a course in state **BOARD** ("… created — at the Faculty Board"); **Make live** lifts it to LIVE (only `academic, registrar, dregistrar, super` may make a course LIVE through the direct upsert path; the department's own **Make N Live** button uses `courses/live-all`); **End** / **Restore**; the **Curriculum** select per course (shared / CCMAS / BMAS) and the **CA / Exam** split (`ca_max`, default 40 — "CA 40 / Exam 60", "CA 30 / Exam 70" as bulk buttons); a **Duplicate courses** panel with **End N duplicate courses**. A course not bound to any programme shows the red pill "Not bound to any programme — no student sees it at registration". The SENATE state exists in the CHECK but nothing sets it — **CONFIGURED BUT UNUSED**.

**2.6.3 Programme structure — `/catalogue/structure?prog=`.** **Status: IMPLEMENTED.** **Bind a course into the structure**: course search (≥ 2 characters, University-wide), Level, Basis Core/Elective/Borrowed/GST (defaults to Borrowed when another department owns it), Track ("Every track" or one of `policy.curriculum_track`: BMAS, CCMAS_BSU, CCMAS_MOAU). Per level the panel shows unit totals against `policy.level_limit` with "core alone exceeds the N-unit maximum" / "under the N-unit minimum" warnings. **Remove** ends the binding whether or not students are registered on the course: each keeps the registration as it was made (units, type, basis), and the binding goes on the record with the registrations it carried (V620).

> **Note:** The **industrial-training flag** on a course (`catalogue.course.industrial_training`, a SIWES course) is the switch for the SIWES registration fee (V776, V777). Every course flagged and not ended carries the ₦4,000 SIWES registration fee — once a session for each student, paid before the course is registered, whatever the programme, level or semester — and it is also what makes a semester with no other required course a SIWES semester (V503). **Status: IMPLEMENTED.** A course whose title reads SIWES, Industrial Training, Industrial Attachment or Industrial Work Experience is flagged as it is added to the catalogue or retitled; the Academic Office and the Registry add or take off others on **SIWES registration** `/siwes/registration` (panel *SIWES courses*; `PUT /api/v1/siwes/admin/siwes-courses`). Adding a course starts charging it at once; the students who hold it already are not judged again but are asked the fee (those who have paid are linked to their payment as it is added). A course is not taken off while it is a programme's SIWES course, while students have paid or registered it, or while a student holds it in a session still to come or running on a registration that stands on the fee (`SIWES_COURSE_IN_USE`); a programme's SIWES courses are taken off while students have paid or registered only by **End SIWES…** (below, V812). A course taken off stays off **whatever its title says** (V812: the take-off is remembered, `catalogue.course.siwes_declined_at`, `siwes_declined_by`, `siwes_declined_why`; a new course whose title reads SIWES, made unmarked under its shown code, takes it with it) until the Academic Office adds it again; before V812 it stayed off only while its title stood. A SIWES course placed on a student's registration is refused until the fee is paid (`SIWES_UNPAID`; `SIWES_FEE_NOT_SET` until the Bursary has published the session's fee; `SIWES_NOT_IN_REACH` for a student whose programme carries none at the student's level and who holds, owes, deferred and is included for none). Since V802 a programme's SIWES course, set on the same desk for a curriculum or for every curriculum, carries the level the programme takes it at (`registration.siwes_course.level`: 300, 400 or 500, from the programme's structure), and SIWES binds a configured programme's students at that level, in the Second Semester; **Set course** takes a Second Semester course the programme takes at 300 Level or above (`SIWES_COURSE_LEVEL` below that; `SIWES_COURSE_LEVEL_IN_USE` for a move to another level under students who have paid or registered). A programme whose SIWES semester also carries other required courses (Radiography's RAD 416 did, beside sixteen 400 Level courses) is better left unconfigured, because binding means the semester holds the SIWES course alone: its students pay the fee and register the course on Course Registration. (The 6 December 2026 answer was to charge RAD 416; the owner's word of 8 December 2026 reversed it for Radiography, and **End SIWES…**, below, is how the Academic Office makes the course free.) The desk's **Students included** tab (V802) is where the Academic Office includes a student a session behind, after a deferment or a step down, for a SIWES course below their level, and ends an inclusion with a reason. See `docs/siwes-registration.md`.

> **Note:** **A programme leaves SIWES — End SIWES… (V812, 8 December 2026).** **Status: IMPLEMENTED.** The owner's word of 8 December 2026, with the desk's row for B.Sc. Radiography and Radiation Science (RAD 416 set for BMAS and read for CCMAS, the buttons Set course and Remove): "i want to remove this course from the list of siwes registration", and "radiography dont pay for siwes is a free registration"; what students already paid and registered stands, and new students are not charged. Until V812 no sequence of presses could do it: **Remove** refuses while any student of the programme has paid or registered (`SIWES_PROGRAMME_IN_USE`), **Not a SIWES course** refuses while the course is set for a programme or students have paid or registered (`SIWES_COURSE_IN_USE`), and RAD 474, the CCMAS clinical course, is a second SIWES course by its title. Those refusals stay. **End SIWES…** on the programme's row (Academic Office, Registrar, Deputy Registrar, Super Administrator; `POST /api/v1/siwes/admin/programmes/end`, `registration.siwes_end_programme`) is the act: **preview first**, which writes nothing (the planned and current sessions the programme leaves; each course that would stop being a SIWES course, ticked, with the other programmes that also carry it, on the desk or not; who stands, always among the programme's own students, counted over every planned and current session whether or not the programme is on the desk: those who have paid or registered (an old-portal payer included; a course registered on Course Registration counts only while its entry is not dropped or withdrawn), those registered on the SIWES page, those whose registration of a course to be taken off, made on Course Registration, stands on the fee (those registered on the SIWES page are counted apart, not in this number, and a student of another programme who holds a shared course is not counted), those held on the course unpaid, and those with an unpaid payment reference that has not expired; the course refusals), then **apply with a reason of ten characters or more** (`SIWES_END_REASON`; the audit trail keeps it). It takes the programme out of every planned and current session, clears its desk course rows, ends the inclusions made for its courses, and takes its SIWES courses off the SIWES courses, by default every one its desk rows name and every marked course its structure carries at 300 Level or above (for Radiography, RAD 416 and RAD 474 are both ticked; the officer unticks one to leave it a charged SIWES course). Taking a course off is global, since V777 charges every undergraduate who registers a marked course, so a **shared** course (one that any other undergraduate programme carries in its structure at any level, or that another programme has as its desk course, whether or not that programme is on the desk or takes part in any session) is refused (`SIWES_COURSE_SHARED`) unless the officer says it may stop being charged for those programmes too; even then a shared course that is another programme's desk course is refused while that programme keeps another SIWES course and some of its students have paid or registered (`SIWES_COURSE_SHARED_IN_USE`, naming that programme and every course of its desk rows the act would clear: the Academic Office first sets that programme's SIWES course to its other SIWES course on the desk with Set course, then presses End SIWES… again); and a course whose students are registered in the attachment semester it makes is refused (`SIWES_COURSE_IN_USE`) until they finish the semester. **What stands:** no payment, SIWES registration, link or entry is written, so the Bursary's guards keep protecting a payment a registration stands on; students held on the course unpaid are no longer asked and leave the Bursary's Unpaid courses list; new students register the course on Course Registration free, with the programme's other required courses; a payment reference drawn and not paid can no longer be paid; a student who paid and registered nothing keeps a payment the Bursary may refund on request, and one who registered keeps both, the payment refundable only after the registration is dropped. A course taken off is remembered and is not marked again by a retitle or an upload, and a new course whose title reads SIWES, made unmarked under its shown code (Separate course of a course taken off, a structure upload row that separates, a course made under a code another title holds), takes the take-off with it, so the split of RAD 416 by BMAS and CCMAS does not charge Radiography again; a separate course made from a course that is still a SIWES course arrives marked and keeps its marker. A course that stops being a SIWES course leaves **SIWES Supervision** and the Head of Department's count of students with no supervisor, whichever session; supervisors already assigned and marks recorded are untouched. Open for the Academic Office and the owner: RAD 474 goes with RAD 416 by default and the Academic Office confirms it on the screen; whether the Radiography students who paid are to be refunded is the Bursary's and the owner's to decide, and needs the registration dropped first. See `docs/siwes-registration.md`.

### 2.7 Grading policy

**Status: IMPLEMENTED as seeded rows; there is no administrative screen.** The grading scheme, the classification bands and the effective-dated `policy.version` rows are inserted by migration and read by every result, GPA and class computation. No controller writes `policy.grade_band`, `policy.classification_band` or `policy.version`.

| Table | Seeded values |
|---|---|
| `policy.version` | grading UNIVERSITY from 2015-10-01, instrument `SEN/2015/44`; classification UNIVERSITY from 2015-10-01, `SEN/2015/44`; clearance (demo) from 2026-09-25, `BUR/DEMO/1` |
| `policy.grade_band` | A 70–100 = 5.00; B 60–69 = 4.00; C 50–59 = 3.00; D 45–49 = 2.00; E 40–44 = 1.00; F 0–39 = 0.00 |
| `policy.classification_band` | First Class Honours 4.50–5.00; Second Class (Upper) 3.50–4.49; Second Class (Lower) 2.40–3.49; Third Class 1.50–2.39; Pass 1.00–1.49 — **no band below 1.00**, so the class of standing is blank ("—") for a CGPA under 1.0 |
| Grace mark | A raw total exactly one mark below the lowest passing band (39) becomes 40 (`assessment.grace_total`) |

Two honest caveats: grades are computed under the scheme in force at `current_date`, not at the publication date (only one scheme is seeded, so the difference is moot today); and the student's Semester Results PDF prints a hard-coded grading key rather than reading the table. A change of scheme is a new migration that inserts a new `policy.version` and bands with a later validity range.

### 2.8 Fee schedules, instalments, clearance scheme and the other fees

**Status: IMPLEMENTED.** Screen: Fee Setup and Schedule — `/finance/fees?session=` (menu: bursar; also admin as "Fee Schedules", financecontroller and pgsecretary — see §1.7 for their read failure). Acting: `bursar` or `super`; every other office reads.

```text
Finance
 → Fee Setup and Schedule   (/finance/fees)
```

> **Screenshot Required:** Fee Setup and Schedule — `/finance/fees` — the four tiles, the clearance-scheme note, "The charges for <session>" table with filters, and the applicant / postgraduate / transfer fee panels lower down.

**2.8.1 How a charge is computed.** A student is never charged a typed figure. `finance.charges(student, session)` sums every live schedule line whose filters are blank or match the student: level (ignored for a spillover student), entry mode, faculty of the programme, programme, fee group (`ref.fee_group`: UG, PG, GST, EPS by programme category), indigene (state of origin against `finance.fee_setting.home_state`, default Benue), spillover (a student past the programme's final level and not GRADUATED), and semester (a line tagged semester n counts once semester n is OPEN on the calendar — charges accumulate as semesters open; with no OPEN semester everything up to semester 3 applies). The position (`finance.position`) gives due, paid (confirmed references whose purpose begins "School fees"), balance, instalments paid (2 when settled, 1 when at least half is paid), `paid_in_full` and arrears (any earlier session with a live schedule whose charges exceed its payments). Registration for a semester needs the fees up to and including that semester paid in full (`finance.semester_cleared`). **V616, V664:** a spillover student owes a semester's spillover lines only once a course of that semester is on a registration of theirs (a whole-session spillover line once any semester is), so the first semester's payment covers the second only where it was more than the first's; a course added to their registration after it is submitted or approved (add and drop, the carry-over picker, ICT Support) waits for that semester's fee — refused REG_SEMESTER_FEES_DUE with what is outstanding, due and paid — and a registration with no course on it is not submitted (REG_NO_COURSES). The student's Fees page and Course Registration show each semester's fee, paid, outstanding and state (docs/spillover-registration-by-semester.md). **V361:** until a line applies to the student for the session, nothing is cleared against it — course registration refuses ("the school fees of … are not stated yet"); to make a group free, state a ₦0 line for it. **V667:** a student's results are released semester by semester — once the session's RESULTS rule releases them, or else once the fees up to that semester are paid (a balance carried from an earlier session still blocks everything) — so a balance on the second semester no longer hides the first semester's or earlier sessions' results; the withheld semester is named with what is outstanding (docs/results-released-by-semester.md). **V362:** the same holds for the examination card, results, the identity card and every other clearance — from the first session the portal's fee schedule covers (earlier sessions were the old portal's and stay as they were); Bursary › Unpaid Registrations lists the registrations made without the semester's fees cleared.

**2.8.2 State a fee line.** Press **Add an item**.

| Field | Options / rule |
|---|---|
| Payment item | One of `ref.fee_item` (SCHOOL_FEES, ACCEPTANCE, REGISTRATION, DEVELOPMENT, LIBRARY, ICT, MEDICAL, SPORTS, EXAMINATION, LABORATORY, HOSTEL, GST, EPS, POST_UTME, ID_CARD, CONVOCATION, READMISSION) or "Other (type a name)…" |
| Amount | Naira; required; ≥ 0 |
| Session | Which session the charge is for |
| Semester | Whole session / First / Second (the modal has no Third; the filter does) |
| Programme group | Every group / UG / PG / GST / EPS |
| Level | Every level, or the levels the programme structure has (`finance.fee_levels_of`: the programmes ticked, else the faculty's, else every programme's; 700 PGD, 800 Master's, 900 Doctoral). A level outside it is refused (FEE_LEVEL_NOT_IN_STRUCTURE, V648) |
| Entry mode | Every mode / UTME / DIRECT_ENTRY / TRANSFER / POSTGRADUATE |
| Faculty, Programmes | Choosing a faculty lists its programmes as checkboxes; one line is stated per ticked programme |

**State the item** posts one line per ticked programme (X-Reason "Fee item stated for <session>: <item> · <code>"). "Clear the <session> schedule" ends every line for the session after a typed confirmation.

**2.8.2a View, edit, remove, deactivate and history (V648).** Each line of the table (S/N, Item, Faculty, Department, Programme, Level, Semester, Amount, Status) has **View** (the line and its use), **Edit**, **Remove** (Bursar's office) or **Deactivate** (archive), and **History**. The database decides whether a line has been used (`finance.fee_line_usage`): never used, charged to students now, used by invoices (payment references), by payments, or by the ledger. **Remove** checks first ("Checking financial dependencies…"): a line never used is removed permanently; any other shows "Remove not permitted — used by financial records" (or charged to students) and offers **Deactivate fee structure**, which archives it: ended, kept on record and no longer charged. A reason is required (added in error, wrong level, duplicate, wrong programme, faculty, session or semester, replaced by a corrected structure, other with a description). Tick lines and **Remove selected** to see "3 fee structures selected · 2 can be removed · 1 … will be archived instead" before confirming. **Edit** corrects a line never used for an invoice in place; a line invoices were made under is versioned — the line it was is kept, archived, and the corrected line is stated beside it — so every invoice and payment keeps its amount. A level outside the programme structure is flagged ("Not in the structure") and filtered by Level → Outside the programme structure. Filters: faculty, programme, level, status (active, archived, removed, all), use, semester, spillover, students. Grants (`finance.fee_setup_grant`): the Bursar's office and the platform hold all; the Students Account Officer states, edits and deactivates but does not remove; the reading offices view, read the history and export. No payment, reference, receipt, gateway transaction, wallet entry or ledger entry is ever deleted or changed. See docs/school-fees-setup-edit-remove.md.

**2.8.3 Upload the approved fees structure** (Bursar only). "Council's approved table, in one upload." Two shapes are read in the browser: the faculty × level cross-tab (a block per faculty with 1st and 2nd Semester rows, a column per level split Indigene / Non-indigene; a band like "100/200DE" means 100 Level plus 200 Level Direct Entry; a "spill" column gives spillover lines) or the flat table with columns **Faculty, Level, Entry mode, Semester, Indigene, Amount**. A third shape, the College of Health Sciences' sheet, is read as it is: a block per programme (MBBS, NURSING …) whose title row carries its level bands (100L/200DE, 200L … 600L/SP), the Indigenes / Non-Indigene row, then 1ST, 2ND and TOTAL rows; each block is matched to a programme or faculty and the Bursar confirms or changes the match. Entry modes are stated on every line (100L/200DE: 100 Level UTME and Transfer, 200 Level Direct Entry; 200L: UTME and Transfer; 300 and up: all three; /SP: the spillover line), and where 1ST + 2ND do not make the TOTAL the TOTAL is used and the cells are named. Accepts `.xlsx` (every sheet is read) or `.csv`. **Nothing is changed until the Bursar has seen what the upload would do** (V535): for each faculty or programme the lines new, changed, the same and ended, every amount that changes, any faculty that would be left with no fee, and the students with no fee stated before and after. The upload then replaces **only the faculties and programmes in the file** (the default) or, chosen on purpose, **the whole session's structure** — refused (FEE_STRUCTURE_PARTIAL) while the file leaves out a faculty with lines in force, until the Bursar ticks that those faculties' lines end. A faculty or programme name the portal does not hold refuses the whole upload (FEE_STRUCTURE_UNKNOWN); no line is made for every student by a misspelt name. **V653:** the flat table also takes **PG stage** (800 B — Year 2, 900 D …) and **Fresh or returning**; postgraduate rows are checked before anything changes (FEE_STRUCTURE_PG names the rows; since V681 every programme at once, one a line, with its rows, its stages, what is wrong and — where a stage is not of the programme's qualification — what its name reads as), an undergraduate row never ends a stage line, and **Download as an upload sheet** gives the session's lines in this layout to edit and upload back. See docs/fee-uploads.md.

**2.8.4 Put the clearance scheme in force.** Until a scheme is in force, **no payment releases anything** and every gate that asks fails closed ("no clearance scheme in force for UNIVERSITY on <date> — D-Q4 is unanswered"). Press **Put the recommended scheme in force**: Instrument (required, e.g. `BUR/2026/04`) and From (blank = today). The recommended scheme: the first instalment (half the session charge) opens REGISTRATION, ID_CARD and LIBRARY; payment in full opens EXAMINATION, RESULTS, TRANSCRIPT and CONVOCATION; HOSTEL is never gated; arrears block everything. Two schemes may not overlap in time. Only this recommended scheme can be put in force from the screen; a different rule set would be a migration. The local audit database carries a demo scheme `BUR/DEMO/1` from 2026-09-25.

**2.8.5 Applicant · Post-UTME fees** (per session). Post-UTME screening fee, Portal and payment charge, Acceptance fee, Admission checking fee → **State the applicant fees** (`PUT /admissions/sessions/{s}/{y}/applicant-fees`; guard `academic, registrar, dregistrar, bursar, ict, admin, super`). Defaults when unstated: 2,000 / 300 / 25,000 / 0. There is no success toast; the page refreshes.

**2.8.6 Postgraduate · application & acceptance fees** (per session). PG application fee, PG acceptance fee, PG checking fee → **State the postgraduate fees** (`PUT /pg/sessions/{s}/{y}/fees`; guard `bursar, pgsecretary, pgschool, super`). Defaults: 20,000 / 50,000 / 3,000. No toast and no refresh on save.

**2.8.7 Inter-departmental transfer · processing fee.** **Set the transfer fee** (`PUT /finance/transfer-fee`). There is no default: until it is set a student can apply to transfer but cannot pay, so no transfer can proceed.

**2.8.8 Hostel fee.** The accommodation fee per session is stated on the hostel window (`/hostel/window`, §2.15), not here.

**2.8.10 Historical school fees and the graduate's financial clearance (V654).** Status: IMPLEMENTED. Historical Fees & Clearance — `/finance/historical` (`bursar, studentaccounts`; `audit, deputyaudit` and the Registry read). A graduate's (or approved graduand's) **historical account** reads every session and semester from the assessment start to the graduation session at the student's level in that session — never today's fees: an approved assessment, else the session's fee lines, else **Requires historical review** (nothing owed until an amount is approved). Payments are the session's confirmed school fees, first semester first. **Overview** figures open their graduates; **Students** searches by name, matric, JAMB, admission or application number; **Review fees** opens the account (session totals, each semester, assessments, payments, reallocations, the final clearance, **Print statement**, and **Print financial clearance certificate** once the Bursary stage is cleared). On a period: **Create historical assessment** (amount, components, source from the list, supporting reference, reason ≥ 20 characters, evidence) → **Submit for Bursar approval**; the Bursar (never the officer who made it) **Approve**s, **Return for correction** or **Reject**s with a note; an approved assessment is changed only by **Correct historical assessment** (a new one supersedes it). **Cohort assessment** previews a session/semester/scope (fee structure found, already assessed, pending, requires assessment) and assesses the rest in one batch HFA-B/… the Bursar decides. **Reports**: historical fees by session and semester, and graduates' financial clearance (Excel, PDF). **Assessment start**: the session assessment begins at (default: the first session with a fee structure); move it back after stating older sessions in 2.8.3. The final clearance's Bursary stage is refused while anything is outstanding, for review or pending. Graduates see the official amounts on their fees page and **Pay outstanding school fees** online. See `docs/historical-school-fees.md`. **V665:** Senate's approval approves the award and starts the final clearance; the student becomes GRADUATED when the Bursar, last, clears the Bursary stage on the clearance desk (**Clear student…** → **Confirm clearance & graduate**, which reads the account afresh and waits for nothing to be owed or pending). **Waive or adjust** on an owing period proposes a waiver or adjustment (reason, the approval it rests on, evidence) that another Bursar officer approves under **Waivers and adjustments**; **Reconciliation runs** read a population's financial clearance at once (CLEARANCE-RECON/…, Excel and PDF). See `docs/graduation-at-final-clearance.md`. **V668:** **Ready to Graduate** (`/clearance/ready`, the Bursar's menu) lists the final clearances waiting only on the Bursary, ready first; select the students (or every ready one) and **Confirm clearance & graduate** — each is checked again and graduated or refused with the reason. A College Board "Graduate" after the Final MBBS now approves the award and starts the final clearance like a Senate award. The Registry's change of status no longer accepts GRADUATED, and the degree certificate is printed only for a graduated record. Students see their final clearance and what they owe under My Clearance → Your graduation. **V683:** a graduate who paid a semester their history shows as unpaid gives **payment evidence** from their fees page (amount, day, how paid, the receipt, teller or transaction number, files). **Payment evidence** on Historical Fees & Clearance lists it by state; **Review** shows the payments on record it may be — the payment its number names, the graduate's payments of the session, their archived ones, or one found by another number — and **Verify against this** links it to one (it never counts by itself: the window says whether that payment counts or must be put right on the Payment Archive, a payment swap or a payment reallocation). **Ask for more information** and **Reject** need a reason the graduate reads. A semester with evidence, an archived school-fee payment or a payment under another purpose reads **Payment under review** beside its status.

**2.8.9 What is not configurable here.** `ref.fee_group`, `ref.fee_item`, `finance.fee_setting.home_state` and the chart of accounts (`finance.gl_account`, 33 seeded accounts) have no screen.

### 2.9 Payment gateways

**Status: IMPLEMENTED** (Paystack, Flutterwave, Quickteller WebPAY and Pay on Quickteller are covered by `PaymentsIT`; WebPAY and the Pay on Quickteller reference check and notification are implemented to Interswitch's published forms but **unverified against the live biller** until Interswitch points the biller at the portal; the collections import is implemented). Screen: Payment Gateways — `/finance/gateways` (menu: bursar, ict, admin). Monitoring, testing and verifying: `bursar, ict, admin, super`. **Setting keys: `ict`, `admin`, `super` only.**

```text
Finance
 → Payment Gateways   (/finance/gateways)
```

> **Screenshot Required:** Payment gateways — `/finance/gateways` — the "Configured gateways" table with Mode and Status pills and the webhook addresses, and the "Configure the keys" cards showing "Live key set / Test key set / No dashboard key" pills.

**2.9.1 Set a key.** In "Configure the keys":

- **Paystack**: paste the **Secret key** (`sk_test_…` or `sk_live_…`) → **Set the key**. Mode (Test/Live) is read from the key's prefix.
- **Flutterwave**: **Secret key** (`FLWSECK_TEST-…` or `FLWSECK-…`) and **Webhook secret hash** ("The same value you set on the Flutterwave webhook page"). Without the hash the status reads "Secret set, hash missing — webhooks refused".
- **Quickteller Business (Interswitch)**: Client ID, Client secret, Merchant code, Pay item ID and the **Sandbox (test)** checkbox → **Set the configuration**. The four values are stored together as one encrypted document.
- **Pay on Quickteller (biller page)** (V299): **Service username** and **Service password** (at least eight characters) → **Set the credentials**. They are the pair agreed with Interswitch for the payment notification; a notification that does not carry them is kept on the log and not believed. The username's last four are shown; the password never. They may instead be set as the service variables `MOAUM_PAYDIRECT_USERNAME` and `MOAUM_PAYDIRECT_PASSWORD`.

Each key is encrypted at rest with `MOAUM_CONFIG_KEY` (falling back to `MOAUM_AUTH_HMAC_SECRET`), used in preference to the service variables `MOAUM_PAYSTACK_SECRET`, `MOAUM_FLUTTERWAVE_SECRET`, `MOAUM_FLUTTERWAVE_HASH`, and **never displayed again** — the screen shows only the mode, the last four characters, when and by whom it was set. **Clear** turns the gateway off unless a service variable is set. Without a config key the save answers "The portal has no passphrase to encrypt a gateway key with."

**2.9.2 Point the gateway's webhook at the portal.** The "Configured gateways" table prints the webhook address per gateway (the portal URL with `moaum-portal` replaced by `moaum-api` plus the webhook path). Paystack: Settings → API Keys & Webhooks; every event is signed with the secret (`x-paystack-signature`, HMAC-SHA512). Flutterwave: Settings → Webhooks, with the secret hash. Quickteller's notification is never trusted; the reference is re-queried.

**2.9.3 Pay on Quickteller — the biller page (V299).** Interswitch's arrangement for the University: the portal sends the payer to the biller's own Quickteller page with the payment reference in `cid` and, optionally, the amount — `https://quickteller.com/bsum?cid=<reference>&amount=<amount>`. The reference is the portal's own, unchanged (`MOAUM-APP-…`, `MOAUM-FEE-…`, `MOAUM-PGAPP-…`). The "Pay on Quickteller" panel (`bursar, ict, admin, super` edit; the readers see it) holds:

- **The two billers**, routed by College as WebPAY is: MAIN (code 04255101, `https://quickteller.com/bsum`) for every department, and CHS (04263001, `https://quickteller.com/chsbsu`) for a payer whose programme is in the College of Health Sciences — while the College's biller is **In use**; when it is not, the College's payers pay the University's biller. Each biller has **Send payers here** (off until switched on) and **Carry the amount in the link** (on). A College of Health Sciences payer is never sent to the University's biller while the College's own is in use but switched off. The **Quickteller page** is only an Interswitch page — https, a quickteller.com (or interswitchng.com) address, a path and nothing after it; any other link is refused (`QUICKTELLER_LINK`). The card shows the link a payer is sent to before it is saved.
- **The address to give Interswitch** for the biller (Oct 2026): the **single URL** `…/api/v1/payments/paydirect/interswitch`, which takes both the **reference check** (PayDirect customer validation) and the **payment notification** — Interswitch asks a biller that takes both for one address; each message says which it is by its root element (`CustomerInformationRequest`, `PaymentNotificationRequest`). Should Interswitch take them separately, `…/api/v1/payments/paydirect/validate` and `…/api/v1/payments/paydirect/notify` still answer. All are at the API's address as the API states it (`MOAUM_API_URL`; through the portal, `…/api/bff/api/v1/…`, when the API has none of its own — the portal lets exactly these three doors through without a session). Opened in a browser, each says it is reachable. On AWS the load balancer forwards `/api/v1/payments/paydirect/*` to the API, so `MOAUM_API_URL` is the portal's own address (`https://portal.moaum.edu.ng`), not `…/api` — with `…/api` the desk shows `…/api/api/v1/…`, which reaches the portal's sign-in page instead of the API — and so would a payer returning from Quickteller WebPAY, whose start and return links are built on the same address.
- **Quickteller's reference checks**: the last fifty questions Quickteller asked and what the portal answered (valid, with the amount; or refused, with why — already paid, expired, checking closed, not the portal's).
- **The collections report import** (§3.4.6), for payments whose notification did not arrive.

**Go-live order:** (1) give Interswitch the two addresses for biller 04255101 (and 04263001 for the College) and agree a service username and password for the notification; (2) the Directorate of ICT sets them in "Configure the keys" (§2.9.1); (3) the Bursary ticks **Send payers here** and saves; (4) test with a small payment before announcing it. Until step 2, notifications are refused (Status 1, logged as *Bad signature*) and payments wait for the collections import.

**2.9.4 Test the gateway.** "Open a test checkout" for a demo student (the field is prefilled with the demo number `MOAUM/MTC/24/9903`) and ₦100 on a wired gateway; the purpose "Gateway test" counts for nothing against fees. "Verify with the gateway" asks about any portal reference; "Run the sweep now" runs the reconciliation sweep by hand.

**2.9.5 How settlement works.** A callback is a hint. The portal verifies the signature, re-reads the amount, and confirms only when the paid amount is at least what the reference asks; a short payment is logged (`SHORT_PAID`) and left open; an unknown reference is logged (`UNKNOWN_REFERENCE`); a bad signature is discarded and logged. Every ten minutes (`moaum.payments.sweep-every-ms`, default 600 000) the sweep asks the gateways about every checkout opened in the last three days, older than five minutes, with fewer than twelve checks. The student's "check again" runs the same verification on demand. A settlement confirms through `finance.confirm_payment` and sends the receipt by email and SMS.

### 2.10 Mail server, SMS provider and relays

**Status: IMPLEMENTED** (delivery itself depends on what is configured). Keepers: `ict`, `admin`, `super`.

```text
Administration
 → Mail Server    (/platform/mail)
 → SMS Gateway    (/platform/sms)
```

**2.10.1 Mail Server — `/platform/mail`.** Three panels — SMTP, IMAP, POP — each with Server, Port (1–65535) and Encryption (STARTTLS / SSL / NONE; defaults `smtp.office365.com` 587 STARTTLS, `outlook.office365.com` 993 SSL, 995 SSL), and "The account": Username (the full email address), From address, Password or app password (pasted once; the pill reads "Password set" / "No password"). **Save the settings**; **Clear the password**. The password is encrypted with `MOAUM_CONFIG_KEY` (or the HMAC secret) and decrypted only inside the dispatcher; if neither key is set the screen shows the red note "No passphrase to encrypt the password with" and refuses the save (`MAIL_NO_CONFIG_KEY`). Only the SMTP part is used for sending; IMAP/POP are stored.

> **Note:** The footer of this screen still says SMTP sending "arrives with the mail transport … once the SMTP transport is enabled on the API". That text is stale: the dispatcher already sends through SMTP when the settings are complete.

> **Screenshot Required:** Mail Server — `/platform/mail` — the SMTP panel and "The account" panel with the "Password set" pill.

**2.10.2 SMS Gateway — `/platform/sms`.** Username, Sender ID (≤ 11 characters), API key (pasted once), checkbox "Send SMS notices through eBulkSMS" → **Save the settings**; **Clear the API key**. The provider is fixed (`EBULKSMS`); numbers are normalised to `234…` at send time.

**2.10.3 HTTP relays (alternative to SMTP/eBulkSMS).** If the University runs its own mail or SMS relay, set on the API service `MOAUM_NOTICES_EMAIL_URL`, `MOAUM_NOTICES_SMS_URL`, `MOAUM_NOTICES_TOKEN`, `MOAUM_NOTICES_EMAIL_FORMAT` (generic | resend), `MOAUM_NOTICES_SMS_FORMAT` (generic | termii), `MOAUM_NOTICES_EMAIL_FROM`, `MOAUM_NOTICES_SMS_FROM`. Email goes by SMTP when the Mail settings are complete, else by the email relay; SMS by eBulkSMS when enabled, else by the SMS relay.

### 2.11 The notice pipeline

**Status: IMPLEMENTED.** Every module writes what it intends to send into one transactional outbox, `platform.notice`, through `platform.queue_notice(channel, recipient, subject, body, about_kind, about_id)` inside its own transaction (a blank recipient queues nothing). The dispatcher (`NoticeDispatcher`) runs every `MOAUM_NOTICES_EVERY_MS` (default 60 000 ms, first run after 15 s), takes up to 50 QUEUED rows with fewer than five attempts, oldest first, and sends each. Success → SENT with `sent_at` and the provider reference; failure → attempts + 1 and the error; the fifth failure → FAILED. If neither SMTP nor eBulkSMS nor a relay is configured the dispatcher logs once and returns, and **notices stay QUEUED**. Attachments (kept returns) travel in `platform.notice_attachment` (≤ 15 MB).

Screen: Notifications / Notification Channels — `/notices` (read: ict, admin, super, registrar; requeue: ict, admin, super). Tiles Waiting / Sent today / Failed / Sent, all time; "Providers"; "The outbox" (When, To, Notice, Channel, Attempts, State Sent / Failed + error + **Requeue** / Queued); **Put all n failed back in the queue** (resets attempts to 0 for FAILED rows only).

> **Warning:** The "Providers" panel on `/notices` reflects only the HTTP relay variables. It can read "No provider is wired, so nothing is being sent" while SMTP or eBulkSMS delivery is in fact working — **PARTIALLY IMPLEMENTED** indicator. Judge delivery by the Sent/Failed counts and the platform dashboard's outbox panel, not by that sentence.

Recipients read the same rows: staff at My notifications (`/me/notices`), students on their Notifications page, applicants on their overview. Which events send what is catalogued per module in *05 Module Navigation Guide*; the notable **silences** are course-registration approval/return, results publication, transfers, biodata decisions, status changes, clearance holds, HR decisions, and every expenditure and GL act — none of these queue a notice.

### 2.12 Matriculation number format

**Status: IMPLEMENTED (V263).** Screen: Matriculation Number Format — `/matriculation/config` (menu: academic, dregistrar, registrar; configuration guard `academic, registrar, dregistrar, super`; readers include dvc, vc, records, dean, hod, facultyofficer, ict, admin).

```text
Students
 → Matriculation
 → Matriculation Number Format   (/matriculation/config)
```

> **Screenshot Required:** Matriculation number format — `/matriculation/config` — the PageHead with the live pattern, the warning about programmes set to carry a code with none, the four tiles, "The format rule" panel, and the Series and Programmes tables.

**2.12.1 The rule.** The number is built by `people.matric_components` from the single row `people.matric_format`:

```text
{UNIVERSITY}/{FACULTY}/{PROGRAMME}/{YY}/{SEQUENCE}
 MOAU      / AD      / ACC       / 26 / 13568        → MOAU/AD/ACC/26/13568
 MOAU      / MBBS    / (none)    / 26 / 6096         → MOAU/MBBS/26/6096
 MOAU      / PHRM    / (none)    / 26 / 200          → MOAU/PHRM/26/200
```

- **University code** — default `MOAU`, letters only (`^[A-Z]{2,6}$`).
- **Faculty segment** — when the rule's Faculty code box is on: the programme's own faculty segment if it has one, else the faculty's matric code, else the faculty code.
- **Programme segment** — when the rule's Programme code box is on **and** the programme is configured to carry a code: the programme's code. A programme configured to carry a code but given none is a **problem** and the run refuses.
- **Year** — the last two digits of the student's entry session.
- **Sequence** — the next number in the series the programme, else the faculty, else `GENERAL` belongs to; padded to `sequence_digits` (0–8; 0 = no padding).
- Segments are joined by the separator (`/` or `-`) and empty segments are removed — there is never an empty `//`.

"The format rule" panel: University code, Separator, Sequence padding, checkboxes Faculty code / Programme code / Year of entry / Sequence (always on), Note → **Save the rule**, with live samples.

**2.12.2 Series.** A series is a named counter. `Last number issued` only ever moves forward ("Series X has issued up to N; it does not go back." — `MATRIC_SERIES_BACK`); a series may be made inactive, and an inactive series is a problem for every programme on it. Seeded by V263 (values on the audited database have advanced by demo issues):

| Series code | Name (seed) | Last issued (seed) | Belongs to |
|---|---|---|---|
| ADMIN | Administration and Management series | 13556 | Faculty of Management Sciences (segment AD) |
| COLLEGE | College series — Basic and Applied Medical Sciences, and Medicine and Surgery | 6093 | Faculty of Basic and Applied Medical Sciences (segment BM); MBBS (own segment MBBS) |
| PHARMACY | Pharmacy series | 198 | Faculty of Pharmaceutical Sciences (segment PHRM) |
| ARCHITECTURE | Architecture series | 76 | Architecture (segment AC) |
| GENERAL | General series — every other faculty | 85631 | AR, CM (segment CS), ED, ES, LW (segment LAW), SC, SS, TI (segment TS); Biochemistry (own segment SC) |

**Add a series** / **Edit**: Code (`[A-Z][A-Z0-9_]{1,20}`), Name, Last number issued, Note, Active.

**2.12.3 Faculties.** Each faculty row: Segment (`[A-Z0-9]{2,6}`) and Series. Seeded: MS→AD/ADMIN, BAMS→BM/COLLEGE, PS→PHRM/PHARMACY, CM→CS/GENERAL, LW→LAW/GENERAL, TI→TS/GENERAL, AC→AC/ARCHITECTURE, and AR, ED, ES, SC, SS on GENERAL with their own codes.

**2.12.4 Programmes.** Filter by faculty, search; each row shows Faculty segment, Programme code, Carries code, Series, and **Next number** or a problem pill. **Edit**: "This programme carries a programme code in the number", Programme code, Own faculty segment, Series. Seeded: 62 undergraduate programmes carry a code (e.g. ACC, CMP, MTH); Medicine and Surgery (C00061) carries **no** code but its own faculty segment `MBBS`; Doctor of Pharmacy, LL.B and every postgraduate programme carry none; 21 undergraduate programmes carry none "until the Registry gives it one"; Biochemistry (C64548) has its own segment SC on GENERAL.

**2.12.5 The rules to respect.**

1. **Never invent a code.** A programme the schedule does not name carries no programme segment until the Registry configures one. The run refuses a programme set to carry a code with none ("Programme % is configured to carry a code but has none; give it one or set it to carry none") — and the whole run rolls back.
2. **A series never goes back.** A number already on the register or in the history is passed over, never reused ("the sequence is spent, never reused"); after 1,000 tries the run reports "no free number in series %".
3. **Numbers are permanent.** `people.matric_is_immutable` refuses any change to `matric_no` ("the matriculation number % is permanent and is not changed"); `people.matric_history` is written once and refuses UPDATE unless the maintenance switch is on. There is no correction screen by design.
4. The sign-in door accepts the new form beside the old (`MOAUM/DEPT/YY/NNNN`); the hint on the sign-in card that names "who the number looks like" is stale for the new form but routing is correct.

Exports: **Excel** / **PDF** of the configuration (serial MAT; S/N first; columns Faculty, Programme, Programme Ref, Faculty Segment, Programme Code, Carries Code, Series, Next Number, Problem). "Numbers issued most recently" lists the last 25 history rows; the history search endpoint (`GET /matriculation/config/history?q=`) and the per-student preview (`/preview/{studentId}`) exist but have **no screen** — PARTIALLY IMPLEMENTED.

**2.12.x Matriculation Management (V267).** **Status: IMPLEMENTED.** Screen: Matriculation Management — `/matriculation/manage?session=&fac=` (menu: academic, registrar, dregistrar and facultyofficer, Students group; also from Number format). Readers add dvc, vc, records, dean, ict, admin, super; preparers (generate, validate, correct, drop, mark ready) academic, registrar, dregistrar, facultyofficer — a Faculty Officer or Dean is held to their own faculty by the office scope and never sees the all-faculties view; issuers (issue, cancel) academic, registrar, dregistrar.

*The rule.* Generating a matriculation number is preparation; issuing it is the official act. Nothing reaches a student record until an authorised officer confirms the issue.

*Faculty view.* Choose the session and the faculty (Programme, Status and Search narrow it on the server; the search reads name, student ID, admission, application and matriculation numbers, programme and series). KPI tiles — Eligible, Prepared, Pending, Already matriculated, Numbers generated, Numbers issued, Conflicts, Faculty list — each a door to its list. Students are grouped by programme (collapsible), each group a table S/N · Student ID · Student Name · Programme · Year · Series · Proposed Matric No. · Status · Validation · Action, names A–Z. Eligible means admitted, no number, an approved course registration and settled fees for the session, not under query on the faculty list, and a buildable number under the configured rule; anyone else is *Pending* with the reason.

*The batch.* **Generate Matriculation Numbers** opens (or reuses) the faculty's one open batch — reference `MAT/YYYY/NNN` from the run series — and proposes a number for every eligible student (or one programme) from the V263 rule, reserving each sequence in its series so no other batch or the straggler act can take it; the series' `last_issued` does not move. Every row is validated (student exists, admitted, no number, in the faculty and programme, eligible; shape, the student's own segments, positive sequence, unique against the register, the history and other batches' reservations, no duplicate within the batch, series active) and re-validated at every act. **Fix / Edit** corrects a proposed number with a required reason — validated the same way, the previous value, who and when kept on the batch's edit history — and **Drop** takes a student off with a reason, releasing the number. **Mark ready for issuance** needs zero conflicts. States: DRAFT → GENERATED (under review) → READY FOR ISSUANCE → ISSUED, or CANCELLED (reason required; reserved numbers released; an issued batch is never cancelled).

*All faculties.* The Registry's tab: Final matriculation review tiles (faculties, programmes, students prepared, valid, conflicts, already matriculated, ready, issued) and a table per faculty with Prepared · Valid · Conflicts · Issued and the batch state; **Issue** per ready batch or **Confirm & Issue every READY batch**.

*Issuing.* From the final review (session, faculty, students, valid, conflicts, ready) → the confirmation dialog listing what happens → **Confirm & Issue** (`POST …/issue {confirm:true}`; refused without the confirmation, on any batch not READY, or while a conflict stands). One transaction over the batch: each student verified again, the number written to the history and the register, the series moved forward, status ADMITTED → ACTIVE with its status change, the sign-in identity moved from the admission number to the matriculation number on the same account with the same password (`people.student_username_change`), the reservation released, the notice sent ("you are officially matriculated … your matriculation number is now your portal sign-in username"). A single failure issues nothing. The completion dialog shows Successfully matriculated / Failed / Username updates and the post-issuance verification (number on the record, status active, history, username history, uniqueness). With **Separation of duties** on (Number format), the officer who generated or marked the batch ready cannot issue it.

*After.* The student signs in with the matriculation number; the admission number no longer opens the portal. Student 360 shows a Matriculation panel — the number, the date, the batch, and Before / After (username, status, number) with the username history. Tabs *Batches* (every batch with its officers and counts), *Issued* (S/N · Matric No. · Student Name · Faculty · Department · Programme · Session · Username · Issued · Batch; filters faculty, programme, batch, search) and *Pending* (S/N · Student · Faculty · Programme · Reason).

*Reports* (Excel and PDF, S/N first, names A–Z): Faculty Matriculation Report, Programme Matriculation Report (per group), Issued Matriculation Numbers, All-Faculty Matriculation Report, Pending Matriculation Report.

> **Screenshot Required:** Matriculation Management — `/matriculation/manage?fac=MS` — the eight tiles, the batch panel with Mark ready / Final review & issue, and a programme group with proposed numbers and their validation.

### 2.13 Admission settings and the Post-UTME examination

**Status: IMPLEMENTED.** Screen: Admission Settings — `/admissions/settings?session=` (menu: academic, badge "!" when the next PLANNED session has no in-force policy). Writers: `academic, registrar, dregistrar`; readers add dean, hod, dvc, vc, records, ict, admin, super.

```text
Admissions
 → Admission Settings   (/admissions/settings)
```

> **Screenshot Required:** Admission settings — `/admissions/settings` — the in-force / DRAFT note, "The four selection criteria", "The ratios and the caps", the programme table, and the "Put the settings in force" panel with the Central Admissions Committee minute field.

**2.13.1 Create the session's settings.** With none: **Begin from <previous>** (copies) or type the NUC quota and **Create the <session> settings** (defaults: weighting UTME 70 / Post-UTME 30, UTME:DE 80:20, Science:Arts 60:40, ELG cap 50, department share 80, index 6/2, MPF and screening required).

**2.13.2 The panels.**

| Panel | Fields / rule |
|---|---|
| The aggregate score | UTME weight and Post-UTME weight — must total 100 (`ADM_WEIGHTS`) |
| The four selection criteria | National Merit, State Merit, Equality of LGA, Locality — percentages must total 100 (guidelines 10 / 35 / 30 / 25); `policy_findings` names "The selection criteria do not total 100%" |
| The ratios and the caps | UTME:DE, Science:Arts, ELG ceiling, department share |
| Catchment local governments | Textarea of LGAs |
| NUC approved quota | Positive integer; programme quotas should total it ("The programme quotas do not total the NUC approved quota") |
| Faculty UTME:Direct-Entry split | Per faculty; Education is 60:40, every other faculty the session's ratio (`ADM_RATIO_SUM`) |
| Every programme the University runs | Cut-off, O'Level requirement, UTME subjects, Direct Entry, Places; per-row edit, close/reopen; the rule modal takes Cut-off of its own (1–400), Programme quota, requirement texts, Relevant O'Level subjects, Required UTME subjects ("comma = all, '/' = any-one-of, 'N of A/B/C'"), Direct Entry subjects, DE passes required, Compulsory-credit exceptions |
| Findings | Everything that blocks putting the settings in force |
| Direct Entry fit (V773, a tab of its own: "Preliminary Fit rules — a guide only") | The rules the Direct Entry candidates workbook reads a candidate's **Preliminary Fit** by: the University's default for every programme and a programme's own rule (§2.13.9) |
| Put the settings in force | **Central Admissions Committee minute** (e.g. `CAC/2026/07`), refused while any finding stands |

Once IN_FORCE the weights, ratios, criteria, cut-offs and subject rules are frozen (`ADM_SETTINGS_IN_FORCE` "The … settings are in force under … and are not edited."); quotas, catchment, relevant O'Level subjects, UTME/DE subject sets, the Direct Entry fit rules and programme closures remain editable. `SUPERSEDED` is in the CHECK but never set.

**2.13.3 General UTME cut-off for loading the JAMB lists** (`LoadCutoff.tsx`, 0–400). "No UTME list can be loaded until this is stated." Rows under it are read but not loaded (`caps_row_excluded`, BELOW_CUTOFF).

**2.13.4 O'Level grading for the screening score.** Points per grade A1–F9 (defaults A1 6 … C6 1, D7–F9 0), subjects counted (default 5), one-sitting bonus (10) and two-sitting bonus (6), and **Programmes screened by examination** (the "index" programmes whose Post-UTME score comes from the CBT/uploaded score rather than the O'Level computation) — add/remove. Compulsory credits default to English and Mathematics; a programme may waive one through an allowance.

**2.13.5 Post-UTME CBT examination — `/admissions/putme/setup`** (from Post-UTME CBT Schedule `/admissions/putme`; OFFICE `academic, registrar, dregistrar, super`). **Status: IMPLEMENTED.**

| Panel | Fields / rule |
|---|---|
| The examination | Name (required), First day, Last day, Report before (minutes, 0–240; default 30), Sitting (minutes, 10–600; default 120), Buffer between batches (default 30), Registration deadline, Batching strategy (PROGRAMME / DEPARTMENT / FACULTY / ALPHABETICAL / APPLICATION_NO / BALANCED), Keep a programme together, Enquiries contact, Examination instructions, Venue instructions |
| CBT centres and rooms | **Add a centre**: Code `^[A-Z0-9-]{2,12}$`, Name, Location, Address, Contact person, Contact phone or email, State; rooms: Code, Name, Capacity 1–2000, Workstations ≤ capacity, State (workstations "Computer 001…" are numbered on save; a toggle grid marks a workstation operational or not) |
| Centres this examination uses, Examination days, Time slots | Days: add/remove dates; Slots: Code, From, To (auto-suggested from duration + buffer; "Slot X ends before it starts." refused) |
| Places | days × slots × rooms; capacity = operational workstations else room capacity |

Places cannot be changed under a published schedule. Centres and rooms are University-wide and reused across sessions. `keep_programme`, `registration_deadline` and `kind` are saved but **not read** by generation or eligibility — CONFIGURED BUT UNUSED. Running the cycle is §3.2.2.

**2.13.6 Eligibility rules and the Programme Eligibility register (V266).** **Status: IMPLEMENTED.** The automatic admission course suggestion engine reads every submitted applicant against the settings above and nothing else — no requirement is hard-coded and no equivalence is invented.

*The rules.* The per-programme rule modal carries three more fields, editable whether the settings are DRAFT or in force: **Required O'Level subjects for eligibility (checked)** in the shared grammar (comma = all required; `A/B` = any one of; `N of A/B/C` = any N of a set), a **Minimum grade** for those subjects (default C6), and **Additional screening** (free text — an aptitude test, an interview, a medical; when stated, a candidate who meets the academic rules reads ACADEMICALLY ELIGIBLE — ADDITIONAL SCREENING REQUIRED). English and Mathematics remain the compulsory credits (§2.13.4), the credit count is the rule's `olevel_credits` (default five) and the sittings combined are its `olevel_sittings` (default two; one means the best single sitting is read). The UTME combination is the **Required UTME subjects (checked)** set; the score is read against the greatest of the programme's cut-off (or the faculty's) and the session's load cut-off; Direct Entry candidates are read against the DE subject set and the captured award. A new **Subject equivalencies** panel states, one per line, `Required subject = Accepted subject`, optionally `@OLEVEL` or `@UTME`; the engine honours these and only these. Every change to any of these tables moves the policy's **rules version**, and every evaluation records the version it was read under; the next opening of a stale reading re-evaluates it.

*The register* — **Programme Eligibility** `/admissions/eligibility?session=` (menu: academic and registrar, Admissions group; also from the Admissions page). Readers: academic, registrar, dregistrar, records, bursar, ict, admin, super, dvc, vc; acting office (recalculate, request, decide): academic, registrar, dregistrar, super. Tiles: Applicants evaluated, Eligible (with the screening-required count), Not eligible, Alternatives available, No eligible alternative, Pending verification, Change requests open, Stale evaluations. Filters and search run on the server: Eligibility (Eligible / Not eligible / Alternatives available / No alternatives / Pending verification / Change requested / Not evaluated), Faculty, Department, Programme applied, Recommended programme, Mode, and a search over name, JAMB number, application number, programme, faculty and department. The table shows Applicant, Applied programme, Eligibility, Failed requirements, Suggested programmes and any change request; **View Matching Details** opens the applicant's O'Level and UTME on record, the check-by-check table for the applied programme, the suggested programmes (eligible first, same faculty first; a checkbox shows every programme evaluated for diagnostics), each with its own table and a **Request Change** on the applicant's behalf, the change requests and the trail. **Evaluate the unevaluated** reads every submitted application that has no current evaluation, fifty at a time with the count remaining shown on the button (the page keeps calling until none remains; closing it stops the run, and what is done stays done). It is quiet by default — a first mass reading of an existing intake queues no notices; applicants are told on submission and on a later change of verdict (`notify=true` on the endpoint runs it as the system's reading and tells them). **Recalculate all** and the per-row **Recalculate** are the officer's own act. A candidate whose applied programme is refused is told once per change of verdict, never that admission is guaranteed.

*Change of programme.* A request — the applicant's, for a programme the engine listed, or the Office's — sits on the **Programme change requests** queue as REQUESTED; **Approve** re-reads the candidate's eligibility for the programme at that moment, changes the application's programme on the record, re-evaluates under PROGRAMME_CHANGE and tells the applicant; **Reject** requires a reason and tells the applicant. One open request per application; none once the Board's decision is released — after it, the programme changes during the screening (§2.13.7) or by an admission correction on Programme Changes (§2.13.8). Nothing here admits anybody or moves an offer. A request of kind CORRECTION shows here with an *Admission correction* mark and is decided on Programme Changes.

*Reports* (Excel and PDF, S/N first, names A–Z): the register as filtered, **Candidates not eligible for the applied programme** (Applicant, Applied Programme, Reason, Alternatives), **Alternative programme suggestions** (Applicant, Original Programme, Suggested Programme, Eligibility) and the statistics sheet.

*Trail.* `admissions.eligibility_event` (write-once): EVALUATED, RECOMMENDATION_GENERATED, RECOMMENDATION_VIEWED (each officer opening), PROGRAMME_CHANGE_REQUESTED / APPROVED / REJECTED, with the policy version and the trigger (SUBMISSION, SYSTEM, OFFICER, APPLICANT, DATA_CHANGE, POLICY_CHANGE, PROGRAMME_CHANGE).

> **Screenshot Required:** Programme Eligibility — `/admissions/eligibility` — the eight tiles, the filter bar, the register with Failed requirements and Suggested programmes, and the View Matching Details modal.

**2.13.7 Online screening and the admission lifecycle (V269).** **Status: IMPLEMENTED.** Screen: Screening Review — `/admissions/screening-review?session=` (menu: academic and registrar, Admissions group; from the pipeline tiles on Admissions). Readers: academic, registrar, dregistrar, records, dean, facultyofficer (bound to their faculty), hod, dvc, vc, ict, admin, super; deciding: academic, registrar, dregistrar, super.

*The policy.* Per session: on or off, from when (an applicant who accepted before the switch is not held), the documents and the fields the form requires, instructions. Every session with admission settings screens from 26 September 2026. Edited under **Screening policy** on the desk.

*The form* is the Registry's paper screening on the application: answers on the student biodata catalogue (the forms' fields the catalogue lacked were added — maiden name, number of children, hobbies, postal address, parent's profession and income, primary and secondary school with fees per term, graduation years, A-Level institution, working experience, memberships), the institutions attended, the O'Level results as declared beside JAMB's, the documents on the existing application document (kinds widened), the declaration, a write-once trail. Opened on acceptance (SCR/YYYY/NNNNNN), saved as a draft, submitted only when every required field and document and at least one O'Level row stand; read-only after; the applicant and the Academic Office are told.

*The desk.* Tiles — Total, Pending (not submitted), Pending review, In review, Successful, Unsuccessful, Returned, Change of programme requested, Completed, Overdue (undecided seven days after submission) — each a door to its list; filters status, faculty, department, programme, submitted between, search over name, JAMB, application and screening numbers and programme, on the server. **Review** opens the form in full: the tracker, what is on record (sex, date of birth, state, UTME score and subjects), every section of answers, the institutions, the O'Level declared beside JAMB's, the documents (opened through the office's authorised door), the change requests, the trail. Decisions: **Approve screening** (the application is cleared — the journey's stage 7 —, the answers go onto the student record, the applicant is told they may pay school fees and register), **Unsuccessful** (reason required; the eligibility engine reads the record and lists the programmes the candidate qualifies for; the applicant is told the reason and the count), **Request correction** (note required; the form returns to the applicant). Excel and PDF of the queue as filtered.

*The gates.* Where the policy requires it: no school-fee reference (`finance.new_reference`) and no course registration for a student whose screening is not successful and whose change of programme is not approved ("SCHOOL FEES UNAVAILABLE" / "COURSE REGISTRATION UNAVAILABLE"); Matriculation Management names the screening as the pending reason. Students who came onto the register without an application of this portal are not held.

*Change of programme after an unsuccessful screening.* The existing change-of-programme queue (Programme Eligibility, §2.13.6) takes the applicant's request after the Board's decision only in that case, once; the Office's approval moves the candidate and the student on the register (not yet matriculated) to the new programme, clears the application and tells the applicant that the acceptance fee — paid once, for the admission — is not charged again (`admissions.acceptance_entitlement`).

*The lifecycle.* `admissions.admission_status(application)` gives the status (ADMITTED, ACCEPTANCE_PENDING, SCREENING_PENDING / IN_PROGRESS / RETURNED / SUBMITTED, CHANGE_OF_PROGRAMME_REQUIRED / PENDING, REGISTER_PENDING, SCHOOL_FEES_PENDING, COURSE_REGISTRATION_PENDING, MATRICULATION_PENDING, MATRICULATED; NOT_ADMITTED, DECLINED, PENDING before), the label, the next action and its door; `admission_tracker` the steps. The Admissions page carries the pipeline tiles (JAMB admissions uploaded and matched, admitted, acceptance pending and paid, screening pending / to review / successful / unsuccessful, change of programme requested and approved, school fees paid, registered, ready for matriculation, matriculated), each a door.

*Matriculation broadcast.* On Matriculation Management → Batches, **Broadcast** on an issued batch sends every student the matriculation message (name, number, faculty, department, programme, session, the sign-in instruction; no password) by email and SMS and records the send (`people.matric_broadcast`); **Retry failed** sends again only where the notice failed.

> **Screenshot Required:** Screening Review — `/admissions/screening-review` — the ten tiles, the queue, and the review dialog with the O'Level declared beside JAMB's and the three decision buttons.

**2.13.8 Programme Changes: the register, and the admission corrected after the fees (V297).** **Status: IMPLEMENTED.** Screen: Programme Changes — `/admissions/programme-changes?session=` (menu: Academic Office and Registrar, Admissions group; Deputy Registrar, Super Administrator and Bursar, Students group; Vice-Chancellor, Academic group). Readers: academic, registrar, dregistrar, records, bursar, ict, admin, super, dvc, vc. Recommending a correction: academic, registrar, dregistrar, super. Deciding a correction: registrar, dregistrar, vc, super — never the officer who recommended it. Deciding an ordinary change from this page: academic, registrar, dregistrar, super.

*The register.* One row per applicant of the session whose programme was changed by an approved request: the programme applied for (the first change's "from", with its faculty), the programme held now, the reason and note, the **stage** — *Before the decision* (the Office's request), *Applicant's request*, *At screening* (V284) or *Admission correction* —, who recommended it and who approved it and when, the eligibility override where there was one, where the admission stands today (awaiting the decision, offered, accepted, screened successful, on the register, school fees paid, courses registered, matriculated), and for a correction the school fees paid, due before and due after. An applicant changed twice appears once, with every change in order under **Details**. Tiles: Applicants moved, Before the decision, At screening, Admission corrections, Awaiting a decision, School fees to follow up (a correction that left a balance owed or an excess to credit). Filters: stage, reason, faculty now, programme applied for, approved from/to, search (name, JAMB number, application number, programme, reason, note). **Excel** and **PDF** of the register as filtered (S/N, Applicant, JAMB No., Application No., Programme Applied For, Faculty (Applied), Programme Now, Faculty (Now), Reason, Note, Stage, Recommended By, Approved By, Approved On, Admission Now, School Fees).

*Awaiting a decision.* Every change and correction recommended and not yet decided, with its reason and recommender. A correction opens **Review and approve**: the reason, the recommender, the eligibility then and now, and what it will do (the fees before and after, the courses to return, the letter to reissue); **Approve and correct the admission** or **Reject** (a reason is required and the recommending office is told).

*The admission correction.* An error found in an admission after the Board's decision — offered, accepted, screened successful, on the register, with school fees paid or courses registered — is corrected here. **Correct an admission** finds the applicant by name, JAMB number or application number and names the road each takes: the ordinary change before the decision or while the screening is open (Programme Eligibility, the screening desk); an admission correction from the decision to matriculation; an inter-departmental transfer (SAIC, then Senate; §3.14 of the user manual) once the student is matriculated or has results or a locked registration on the programme; none for an application not offered or declined. For a correction the officer chooses the programme — the engine's verdict on it is read at once, with the reasons when it is refused; only the Registrar's offices may recommend a refused programme, by override with its reason — sees what the correction would do, chooses the reason (the configured reasons, including the new *Error discovered in the admission*) and describes the error found (required). The Registrar and the Deputy Registrar are told a correction awaits them; the applicant is not told until it is decided.

*What the approval does.* The route and the eligibility are read again at that moment (a student matriculated since is refused, `CORRECTION_TRANSFER`; an admission whose programme changed since, `CORRECTION_STALE`). The candidate's and the student's programme change (the original stays on the request and the trail). Every payment stays: the acceptance fee stands; school fees already paid remain on the student and count against the new programme's fees — the fees due before and after and the amount paid are recorded on the correction, the student's fee position becomes the new programme's (a balance to pay appears on their fees page), and the Bursary is told when the fees changed (an excess is credited to the wallet or refunded through Refunds & Credits). Course registrations on the old programme are returned to the student with their courses dropped (a note says to register the new programme's). A matriculation number proposed on the old programme is dropped from its batch. The admission letter is reissued as a new version under the same number and the screening forms regenerated; the earlier versions answer REPLACED to the public verifier. The screening form's remarks and both trails record it (ADMISSION_CORRECTION_RECOMMENDED, ADMISSION_CORRECTED, ADMISSION_CORRECTION_REJECTED). The applicant is told the new programme, faculty and department, the reason, the fee position and the next steps.

*Refusals*, each named: `CORRECTION_NOT_NEEDED` (the ordinary change applies), `CORRECTION_TRANSFER` (matriculated, or results recorded), `CORRECTION_NO_ADMISSION` (not offered, or declined), `CORRECTION_NOTE_REQUIRED`, `CORRECTION_REASON`, `CORRECTION_RECOMMENDER`, `CORRECTION_APPROVER`, `CORRECTION_SAME_OFFICER`, `CORRECTION_STALE`. Programme Eligibility's detail offers **Correct this admission** once the decision is released on an offer, and the screening desk points here once the screening is successful.

> **Screenshot Required:** Programme Changes — `/admissions/programme-changes` — the six tiles, the Awaiting a decision queue with a correction, the register, and the Correct an admission dialog with the fee position before and after.

*Reversing an accidental decline (V758).* An applicant who declined the offer by mistake asks for it back. On **Offers and the waiting list** (`/admissions/offers`), a declined place that is still free shows **Reverse the decline** to the Academic Office and the Registrar's office (Deputy Registrar and super too). Give the reason (the applicant's request and how it was received, at least 20 characters). If the acceptance deadline has passed, also give a **new acceptance date** for this offer (today to 120 days ahead; it is asked for only then); the offer does not lapse before it while the session has a deadline. The offer then stands again: the candidate goes back to the state the decline left (admitted or proposed) and to the programme the Board offered (where JAMB's course was followed while the offer stood declined — the difference from CAPS is then corrected on Programme Changes), an offer whose undertaking was signed and acceptance fee confirmed meanwhile is accepted at once, the place leaves the freed places, the reversal is recorded with the reason (`admissions.decline_reversal`, and on the audit trail), and the applicant is told by e-mail and SMS. A waiting-list promotion and a reversal of the same place never both stand: the promotion locks the place and finds it taken back. (V760) A reversal whose undertaking and acceptance fee were completed while declined accepts the offer at once and asks no date; the screen names the programme the offer comes back on before you confirm; a candidate whose JAMB list was withdrawn and re-uploaded meanwhile is re-linked to the live row; a JAMB-course follow running during a list commit reads the offer again and leaves a reversed one as offered. *Refusals*: `DECLINE_REVERSAL_OFFICE`, `DECLINE_REVERSAL_REASON`, `DECLINE_REVERSAL_DEADLINE` (no new date after the deadline), `DECLINE_REVERSAL_DATE` (a date before the deadline has passed, in the past, or more than 120 days away), `DECLINE_REVERSAL_LIST_WITHDRAWN` (the JAMB list that admitted the candidate was withdrawn meanwhile), and `DECLINE_REVERSAL_PLACE_FILLED` — once the place has been given to someone from the waiting list the decline stands, so the programme never goes over its quota (the University's decision of 13 November 2026). `POST /api/v1/admissions/offers/applications/{id}/reverse-decline` `{reason, acceptBy}`.

**2.13.9 Direct Entry Preliminary Fit (V773).** **Status: IMPLEMENTED.** Screen: Admission Settings → the **Direct Entry fit** tab. Readers as the settings; writers `academic, registrar, dregistrar` (`SECRETARIAT`), whether the settings are DRAFT or in force — a correction, like the subject sets.

*What it is.* The Direct Entry candidates workbook (§3.2.1) gives every candidate on JAMB's Direct Entry list a **Preliminary Fit** — Relevant, Partly relevant, Not relevant or Check manually — with its reason, read from the qualification that counts (the candidate's highest score) against these rules. It is a preliminary guide for the Admissions Committee, not a decision: it never changes the rank, the qualified test or the Board's decision, and nothing else in the portal reads it. The note on the tab says so: "A preliminary guide for the Admissions Committee".

*The rules.* A rule states, for each of six qualifications — 1st Degree (Nigerian or foreign), University Diploma, Higher National Diploma (HND), National Diploma (ND), Nigeria Certificate in Education (NCE) and A'Level (GCE, IJMB, JUPEB) — the disciplines it counts, the class from which the qualification is Relevant and from which it is Partly relevant, the related disciplines with their own two classes, and what any other discipline reads. **The University's default** (Pil "set for <session>", or a grey "built-in" when the session states none) applies to every programme; **Save the default** writes it. **Programmes with a rule of their own** lists each programme whose own rule replaces the default whole — all six qualifications —, with the rule in words, an edit button and **Back to the default** (after a confirm). **Give a programme its own rule** chooses a programme without one and opens the editor on a copy of the default, the programme's Direct Entry requirement shown above it. The editor has a card per qualification: Disciplines "Any discipline" / "These disciplines" (one per line or comma-separated, "/" between alternatives) / "None"; "Relevant at" and "Partly relevant at" a class "or better", or "Never" (the NCE in points, 0–15); Related disciplines with their two classes; "Any other discipline" Relevant / Partly relevant / Not relevant / Check manually. The A'Level card: "Subjects counted" — the programme's Direct Entry subjects where set, else any — or "These subjects"; "Relevant: n passes at A–E or better" and "Partly relevant: n passes at … or better". Under the editor stand the words the server makes of the saved rule, the same words as the workbook's Fit Criteria sheet.

*The default* (seeded for 2026/2027; the same rule is built in for a session that states none): a degree in any discipline Relevant at 2nd Class Lower or better, Partly relevant at 3rd Class, Not relevant at Pass; a University Diploma in the programme's own discipline Relevant at Credit or Distinction, Partly relevant at Merit or Pass, in any other discipline Check manually; an HND, ND or NCE Partly relevant (acceptance to be confirmed by the Faculty); an A'Level, IJMB or JUPEB Relevant with three passes (A–E), Partly relevant with two, otherwise Not relevant (F is a fail) — and where the programme has a Direct Entry subject set, its own subjects counted: all passed Relevant, one short Partly relevant. The default checks no combination where the programme sets none, and its reasons say only what was checked ("combination not checked: no Direct Entry subject set for <programme>", "any discipline accepted under the University's default rule"). A qualification with no grades released, a qualification type CAPS left blank (unless the grades already fail) and an empty grade window read Check manually.

*Pharmacy's own rule* (DOCTOR OF PHARMACY, C73770, seeded from the Pharmacy sheet's Fit Criteria): a degree in a core discipline (Chemistry, Biochemistry, Pharmacology, Microbiology, Physiology, Anatomy, Medical Laboratory Science, Nursing, Biology, Zoology) Relevant at First Class or 2nd Class Upper, Partly relevant at 2nd Class Lower, Not relevant below; a related discipline (Physics, Forestry, Botany/Plant Science, Agriculture/Agricultural Science, Food Science, Biomedical Technology, Laboratory Technology) Partly relevant at 2nd Class Lower or better, Not relevant below; any other degree Not relevant; an ND or HND in Pharmaceutical Technology Partly relevant, in another discipline Not relevant; a University Diploma or NCE Check manually; an A'Level in Biology (or Zoology or Botany), Chemistry and Physics Relevant when all three are passed at A–C, Partly relevant when all are passed with a D or an E, Not relevant with an F or a subject missing. LL.B (LAW) follows the default: a Diploma in Law is the programme's own discipline, and a candidate who already holds a Law degree is asked why a second is sought.

*Refusals* (422, remedy for the Central Admissions Committee): `ADM_DE_FIT_KINDS` (each of the six qualifications once), `ADM_DE_FIT_OTHER`, `ADM_DE_FIT_RANGE` (a class or a number of points the qualification can reach), `ADM_DE_FIT_ORDER` ("Relevant cannot start below Partly relevant."), `ADM_DE_FIT_PASSES` (both lines of the A'Level card), `ADM_DE_FIT_LIST` (1 to 60 disciplines or subjects of at most 120 characters each). **Begin from <previous>** (§2.13.1) copies the default and every programme's own rule to the new session.

*The O'Level on the workbook.* Each programme's O'Level columns are its **Relevant O'Level subjects** (English Language and Mathematics when none are set), in the order the O'Level requirement names them. The O'Level check asks for a credit (A1–C6) in the session's compulsory subjects — English Language and Mathematics, matched by subject, so Literature in English is not English Language — and in the programme's **Required O'Level subjects for eligibility** (§2.13.6), and for the rule's credit count within its sittings. V773 sets no required O'Level subjects: the eligibility engine reads them for every entry mode, so they are the Academic Office's to set. Until they are set, the Pharmacy sheet does not ask for Physics, Chemistry and Biology, nor the Law sheet for Literature in English. The check never changes the Fit.

### 2.14 Document policies and templates

**Status: IMPLEMENTED (V262; the admission letter's template V283 and its signature V759).** Screen: Policies & templates — `/credentials/documents/settings` (reached from Documents Office `/credentials/documents`; configuration guard `registrar, dregistrar, academic, super`; other readers see "You are reading these settings").

> **Screenshot Required:** Policies & templates — `/credentials/documents/settings` — the "Policies by document kind" table and the policy modal with the "Fields shown to a stranger on verification" checkboxes.

**2.14.1 Policies by document kind** (seeded by V262 and confirmed on the audited database):

| Kind | Label | Billable | Fee | SLA (days) | Self-service | Prefix | Graduates only | Public fields |
|---|---|---|---|---|---|---|---|---|
| DEGREE_CERTIFICATE | Degree certificate | no | 0 | 10 | no | CERT | yes | holder, programme, award, classOfDegree, faculty, department, graduationSession, graduationDate |
| TRANSCRIPT | Official full transcript | yes | blank → `finance.transcript_fee(session)` (the fee schedule) | 5 | no | TRN | no | holder, programme, faculty, department, award, classOfDegree, graduationSession |
| SESSIONAL_TRANSCRIPT | Sessional transcript | yes | 2,000 | 3 | no | STR | no | holder, programme, faculty, department, session |
| MINI_TRANSCRIPT | Mini-transcript | no | 0 | 1 | yes | MTR | no | holder, programme, faculty, department |
| ACADEMIC_STATEMENT | Statement of academic record | no | 0 | 1 | yes | ASR | no | holder, programme, faculty, department, level |

**Edit** a policy: Label, Fee (blank = fee schedule for TRANSCRIPT, zero otherwise; disabled when not billable), Urgent processing fee, Physical delivery fee, International delivery fee, Standard processing (working days), Urgent processing (days), "Mini-transcript covers" (current semester / selected semester / selected session / cumulative), Billable, Self-service, Graduates only, Active, and the checkboxes for the fields a stranger may see on verification (holder, matricNo, programme, award, classOfDegree, faculty, department, graduationSession, graduationDate, session, level, standing, cgpa — "Never shown: date of birth, address, phone, email, finances, internal identifiers. Results are never on the public page."). Number format is `PREFIX/YYYY/NNNNNN` with the prefix `^[A-Z]{2,6}$`. A free self-service kind is generated and released the moment the student requests it. A degree certificate is never requested; the Registry issues it.

**2.14.2 Templates.** One version in force per kind; **New template version**: Document, Title, Subtitle, Signatory and title, Second signatory and title, Footer, Official remarks → **Put in force**. The Document list offers the kinds drawn from a template — the five above, since V759 the **Letter of provisional admission** (ADMISSION_LETTER), whose remarks box is labelled **Notes** ("One note a line. {session}, {from} and {date} are filled from the record."), and since V800 the **Postgraduate offer of admission** (PG_ADMISSION_LETTER, §2.14.4), whose **Notes** box fills {session} alone ("One note a line. {session} is filled from the application."); its Title and Subtitle are set within the margins and its Footer is printed over the verification line. Every document already issued stays under the version it was issued with, except the admission letter: it is printed with the version in force whenever it is opened, the letters issued earlier included. Seeded v1 signatories: certificate — The Registrar / The Vice-Chancellor; transcript — The Registrar; sessional, mini and statement — Deputy Registrar (Exams and Records) / Exams and Records; admission letter (V283) — Andrew Aondoakaa Anjah, MAUA, MIMC, Deputy Registrar, Admissions, Examinations and Records, For: Registrar.

**2.14.3 The admission letter's signature (V759).** The signature printed above the signatory's name on the admission letter is a setting, uploaded on this screen; it is no longer a file in the code (until V759 the letter looked for `public/signatures/registrar.jpg`, which was never lodged, so every letter printed with the space empty). The panel **Admission letter signature** names the signatory the admission letter's template in force states, shows the signature as the letter prints it (the JPEG on white), or "No signature uploaded: the letter leaves the space for a hand signature", and says: "Printed above the name on every admission letter that names this signatory, including letters already issued. If a later version of the template names someone else, upload that person's signature."

| Action | Who | What happens |
|---|---|---|
| **Upload a signature** / **Replace the signature** | registrar, dregistrar, academic, super (the template offices; the database refuses any other office, `SIGNATORY_SIGNATURE_OFFICE`) | A PNG or JPEG of at most 1 MB (1,000,000 bytes), cropped close to the ink; a transparent PNG prints best; at least 300 pixels wide fills the space (a smaller scan prints smaller). The browser checks the type and the size before sending. Kept as uploaded and as a JPEG on white of at most 800 pixels a side (a phone's photograph put upright as its EXIF orientation says); each in the file store when one is configured, in the row otherwise. A replacement is a new version. |
| **Remove the signature** | the same offices | Asks first ("Remove the signature?"): the letters print with the space above the name left for a hand signature, the letters already issued included. The row and its audit trail stay; the version rises; a signature can be uploaded again. |
| Read the panel | every office that reads the templates | The signature and "Version N, uploaded {date}, by {name}". |

On the letter the signature keeps its proportions within 140 × 48 points, standing just above the name where the name starts, clear of the notes and the QR, and never enlarged beyond 150 dots an inch. A signature belongs to the **signatory**, matched by name with case, spacing and the spaces beside punctuation set aside (`credentials.signatory_key`): a later template version naming someone else prints nobody's until that person's signature is uploaded, and the earlier signatory's is listed under **Other signatures held** ("Kept for signatories the admission letter's template in force does not name. They print on no letter now, and print again if a later version of the template names that signatory. Removing one changes no letter."). The signature is never public: the offices that read the templates see it here, and an applicant or student receives it only inside their own letter. Refusals (422 unless stated): `SIGNATORY_SIGNATURE_FORMAT` (not a PNG or JPEG), `SIGNATORY_SIGNATURE_TOO_LARGE` ("The signature is 1.01 MB (1,000,001 bytes); the limit is 1 MB (1,000,000 bytes)."), `SIGNATORY_SIGNATURE_UNREADABLE` (does not decode, smaller than 60 × 20 pixels, or claims more than 16,000,000 pixels), `SIGNATORY_SIGNATURE_UNKNOWN` (no template names that signatory), `SIGNATORY_SIGNATURE_NAME`, `SIGNATORY_SIGNATURE_IMAGE`, `SIGNATORY_SIGNATURE_NONE` (nothing to remove).

> **Screenshot Required:** Policies & templates — `/credentials/documents/settings` — the Admission letter signature panel with a signature uploaded, and the "Remove the signature?" confirmation.

**2.14.4 The postgraduate offer letter's signatory and signature (V800).** The postgraduate **Confirmation of offer of admission** (`/pg/offer/pdf`, `/student/pg-offer/pdf`) is drawn from its own template, **Postgraduate offer of admission** (`PG_ADMISSION_LETTER`). Version 1, stated by V800, prints what the letter printed before: Ajuma Isaac Ugbabe, Secretary, Postgraduate School, under the title, the session line and the six notes. The signature uploaded for that signatory stands above the name, as on the admission letter (§2.14.3). The Postgraduate School keeps the signatory and the signature on its own page, **Offer Letter Signatory** (`/admissions/postgraduate/offer-letter`, menu Admissions of the Dean and the Secretary):

| Action | Who | What happens |
|---|---|---|
| **Change the signatory** (Name, Title) | pgschool, pgsecretary, registrar, dregistrar, academic, super (the page is read by these and the offices that read Document settings) | A new version of the template in force, the wording carried over; the same name and title change nothing. A School office may not name a new signatory another document names (`PG_LETTER_SIGNATORY_TAKEN`), but may retitle the signatory in force whoever placed them. A refusal is said inside the dialog. |
| **Upload a signature** / **Replace the signature** / **Remove the signature** | the same; a School office only for a signatory its letter names and no other document names (the database's `credentials.signature_office_for`) | As §2.14.3: a PNG or JPEG of at most 1 MB; a replacement is a new version; a removal keeps the row and the trail. An upload over a signatory the letter no longer names is refused (`PG_LETTER_SIGNATORY_CHANGED`); a refused office is refused before anything is stored. The page shows the signature as the letter prints it (the JPEG on white), never the file as uploaded. |

Every postgraduate offer letter is drawn with the template in force whenever it is opened, so a change reaches the letters of applicants who accepted earlier too. The notes are changed here on **New template version** (Document "Postgraduate offer of admission"). On this screen the School's signatory is not listed under **Other signatures held**: the panel names them and links to the School's page. A signature's line names the office it was uploaded from. A signature the Postgraduate School uploaded prints on the postgraduate letter only (`credentials.letter_signature_of`): should the admission letter come to name that signatory, it prints nothing above the name, the panel says **Not printed** and asks the Registry to upload the signature itself (**Replace the signature**). See `docs/pg-offer-letter-signatory.md`.

> **Screenshot Required:** Offer Letter Signatory — `/admissions/postgraduate/offer-letter` — the Signatory and Signature panels with a signature uploaded.

> **Note:** The "signature" on an issued document is a SHA-256 content hash, not a cryptographic signature (`credentials.signing_key` holds no row). A document is tamper-evident only against the University's own store; offline verification is **NOT IMPLEMENTED**.

### 2.15 Hostel inventory, window and rules

**Status: IMPLEMENTED (V030 + V261; the Dean of Student Affairs, `dsa`, since V290).** Actors: `dsa, services, housing, registrar, admin, super`. The Dean of Student Affairs runs the hostels and lands on the Hostel Dashboard `/hostel`; the University's workbook is uploaded at Hostel Setup → Import Hostels & Rooms `/hostel/import`. Menu (housing, Accommodation group): Hostel Dashboard `/hostel`, Application Window & Rules `/hostel/window`, Hostel Inventory `/hostel/inventory`, Applications & Waitlist, Occupancy & Check-in, Checkout & Clearance. **No hall and no window is seeded**; the halls on the audited database are integration-test residue.

**2.15.1 Inventory — `/hostel/inventory`.**

| Modal | Fields / rule |
|---|---|
| A new hostel | Code (2–8 letters/digits, upper-cased, required), Type (`hostel.hall_kind`: UNDERGRADUATE, POSTGRADUATE, STAFF, INTERNATIONAL, MEDICAL, SPECIAL_NEEDS, OTHER), Name (required), Gender (Mixed/Female/Male), Campus, Location, Description |
| A block | Hostel, Block code (≤ 12, required), Name (default "Block X"), Floors 1–30 |
| A room | Hostel, Block (required; a block named here is auto-created), Floor (0 = ground), Room number (required), Capacity (beds) 1–12 (required), Room type ("From the capacity": SINGLE 1, DOUBLE 2, TRIPLE 3, QUADRUPLE 4, SIX_BED 6, EIGHT_BED 8, OTHER 12), Gender restriction ("As the hostel"), State (Available / Maintenance / Closed / Reserved), Note — saving numbers the beds "Bed 1…n"; lowering the capacity marks surplus beds OUT_OF_SERVICE |
| Generate rooms | Hostel, Block, Floor, Number prefix (e.g. "A-"), From number, To number, Beds per room, Room type — at most 500 in a run, lower to higher |
| An asset | Asset tag (required), Asset type (required), Hostel, Room, Quantity, Condition (NEW … DISPOSED), Date acquired, Value, Note |
| Facilities of a room | A quantity per facility (15 seeded codes: Bed, Mattress, Wardrobe, Reading table, Chair, Fan, Air conditioner, Bathroom, Toilet, Water supply, Power supply, Generator, Internet / Wi-Fi, Fire extinguisher, Security system); 0 removes |
| Close / Reopen | For a hall, block, room (State Maintenance / Closed / Reserved) — Reason required; afterwards a red notice lists occupants affected, each to be transferred from their allocation page |

Exports: **Excel**, **PDF** ("Hostel Inventory"), **Bed list (Excel)**. The reference lists (hall kinds, room types, facilities, the nine clearance requirements) are seeded and edited only in SQL.

> **Screenshot Required:** Hostel inventory — `/hostel/inventory` — the hostel filter, the officer buttons, the five tiles and the Rooms table with Edit / Facilities / Close actions.

**2.15.2 Application window & rules — `/hostel/window`** (one row per session, `hostel.session_setting`).

| Panel | Fields |
|---|---|
| Fee, dates and stay | Accommodation fee (₦, required — "Zero is a fee; blank is not."), Hold window (hours, 1–720; default 72 — how long a bed is held for payment), Maximum applications (blank = no limit), Applications open / close (dates), Window state (Draft — not visible / Open / Closed / Allocated), Stay from / to, Allocation method (BALLOT default, FIRST_COME, LEVEL, FACULTY, PROGRAMME, SPECIAL_NEEDS, MANUAL), "The desk reviews each application before allocation", "Keep a waiting list; a lapsed bed passes to the next name" |
| Who is eligible | Student status checkboxes (default ACTIVE, ADMITTED, PROBATION), Levels 100–900 (none = every level), Faculties (none = every faculty), Kinds of hall open this session, "Course registration for the session submitted", "No unsettled hostel damage charge or uncleared stay" |
| Hostel rules and regulations | Textarea (≤ 20,000 characters); every change makes a new **rules version** the student acknowledges again before accepting a bed |

Buttons: **Save the window / Create the window**, **Save and open applications**, **Save and close applications**. Creating or opening a window emails and texts every student in an eligible status ("Hostel applications are open") when there are at most 5,000 of them. After the draw the method and seed are on the record; dates and rules may still change.

The hold clock runs hourly at minute 5 (`moaum.hostel.cron`, default `0 5 * * * *`, Africa/Lagos) and lapses unpaid holds, passing the bed to the next name on the list. Running the session is §3.9.

### 2.16 Help desk categories, SLA and auto-close

**Status: IMPLEMENTED.** Screen: ICT Support Settings — `/helpdesk/settings` (Director: `ict, admin, super`).

**Categories.** Eleven are seeded with their fields and suggested priority: PAYMENT (HIGH; payment_reference*, payment_date*, payment_type* choice, amount*), LOGIN (HIGH; account_type*, username*, error*, started_on), REGISTRATION (NORMAL; session*, semester*, programme, level*, course_code, course_title), RESULTS (NORMAL), EXAMINATIONS (HIGH), PORTAL (NORMAL), EMAIL (NORMAL), ACCOUNT (NORMAL), NETWORK (NORMAL), GENERAL (NORMAL), OTHER (LOW). **New Category** / **Edit**: Name (≤ 120), Code (made from the name; `^[A-Z][A-Z0-9_]{1,30}$`; fixed once created), Order, Handled as (priority), Description, What to attach, "Open for new tickets", and the field list (Label, Key `^[a-z][a-z0-9_]{0,30}$`, Type Text / Date / Number / Choice / Academic session / Semester / Level, Required, Hint, Options for a Choice). A category is deactivated, never deleted.

**The SLA by priority.** First response (h, 1–720) and Resolution (h, 1–2160) per priority; seeded LOW 72/240, NORMAL 24/120, HIGH 8/48, URGENT 2/24; the resolution time is at least the first-response time.

**Closing and notice.** "Close a resolved ticket automatically after" N days (blank = Off; 1–90) and "Email every agent and the Director when a new ticket arrives" (seeded on). The auto-closer runs hourly and is inactive while the days are blank — **IMPLEMENTED, off by default**.

Agents are people who hold the `ictagent` office (or `ict`, `admin`, `super`); grant it from `/people` before assigning tickets ("only an ICT Support Agent or the Director of ICT takes a ticket").

### 2.17 Clearance units and purposes

**Status: seeded; no screen.** `clearance.unit` holds eight units in order — BURSARY (`bursar`), DEPARTMENT (`hod`), FACULTY (`dean`), LIBRARY (`library`), HEALTH (`services`), HOSTEL (`services`; `housing` also signs since V261), WORKS "Works and Maintenance" (`services`), ALUMNI "Alumni and Convocation" (`registrar`). `ref.clearance_purpose` holds CONVOCATION, EXAMINATION, HOSTEL, ID_CARD, LIBRARY, REGISTRATION, RESULTS, TRANSCRIPT. The Clearance screen (`/clearance`) offers CONVOCATION by default and takes another purpose only from the URL (`?purpose=`) — PARTIALLY IMPLEMENTED on screen. Registrar, Deputy Registrar (AA) and the Academic Officer may sign any unit; every other signer signs only the unit whose `office_code` is their acting office. Automatic clearance from the library or Bursary position is **NOT IMPLEMENTED** — every unit signs by hand; the hostel module writes a HOSTEL item on the CONVOCATION purpose when a hostel clearance completes.

### 2.18 API keys register

**Status: register IMPLEMENTED; API-key authentication, scopes and quotas NOT IMPLEMENTED.** Screen: Integrations / API Management — `/api-keys` (ict, admin, super). **+ Register a consumer** (Client name, Owner, Scopes space-separated, Daily quota); per consumer **Issue a key** (days until expiry, max 366) → the plaintext `mk_…` key is shown once and only its SHA-256 and last four characters are kept; **Revoke**; **Deprecate** (revokes every live key). "Due to rotate" means expiring within 14 days.

> **Warning:** Nothing in the API authenticates a request by API key. The security chain accepts JWTs alone; scopes and quotas are stored, never enforced; the screen's wording "rate-limited" is aspirational. Register consumers for the record, but do not hand a key to an integrator expecting it to open anything today.

### 2.19 NDPA register

**Status: IMPLEMENTED for reading the processing register, completing a DPIA, and logging/advancing data-subject requests; adding or editing a processing activity is NOT IMPLEMENTED (migration only).** Screen: Data Governance — `/governance` (writers `registrar, dregistrar, ict, super`; readers add audit, deputyaudit, vc, dvc, admin).

- **Record of processing activities** — seven seeded rows (Automated admission scoring — DPIA OUTSTANDING; Biometric identity verification at CBT — COMPLETE; CBT proctoring and session logging — OUTSTANDING; Health records — COMPLETE; Payment and financial records, Staff personnel and payroll records, Student academic records — NOT REQUIRED). **Mark done** moves OUTSTANDING → COMPLETE.
- **Data-subject rights requests** — Log a request (Type Access / Rectification / Erasure / Portability / Objection, Requester, Due — defaults to 30 days) → reference `DSR-YYYY-NNNN`; **Start** (→ IN_PROGRESS), **Complete**. REFUSED exists in the CHECK but cannot be reached from the screen. Overdue rows turn red; there is no reminder.

### 2.20 Go-live readiness

**Status: IMPLEMENTED.** Screen: Go-Live Readiness — `/readiness?session=` (menu: admin; guard `super, ict, admin, registrar, dregistrar, academic, bursar`). Session select (must be `dddd/dddd`, else the hard-coded `2026/2027`); tiles Ready / Blocking / To review / Total checks; each gate with a pill and a **Fix** link:

| Gate | Reads | Blocking when |
|---|---|---|
| Applicant fee set | `admissions.applicant_fee_rule` | unstated |
| Admission policy in force | `session_policy` | none IN_FORCE |
| Session on the calendar | `policy.academic_session` | absent (warn unless CURRENT) |
| A semester is open | `policy.semester` | none OPEN |
| School-fee schedule set | `finance.fee_schedule` | no live line |
| Clearance scheme in force | `policy.version` | none |
| Demo data removed | surname DEMO / DMO-DMC courses | present |
| Exam-screened programmes set | `screening_exam_programme` | never blocks |
| Payment gateway configured | keys | none (TEST = warn) |
| Email (SMTP) configured | `platform.mail_settings.smtp_host` | blank |
| SMS configured | `platform.sms_settings` enabled and keyed | not |

> **Screenshot Required:** Go-Live Readiness — `/readiness` — the four tiles and the list of gates with Ready / Check / Blocking pills and Fix links.

---

## 3. Daily administration by office

Each subsection opens with the office's dashboard and what its figures compute, names the queues to watch, then gives the procedures with navigation, fields, validations and outcomes. Dashboards are read models over other modules' tables; nothing is entered on them. Every office's Overview group also has **Search** (`/search`: students, staff, courses, credentials; every search for a person is written to `people.search_log`).

### 3.1 Registry (Registrar and Deputy Registrar (Academic Affairs))

**Dashboard — `/` (RegistrarDashboard; the DR(AA) sees the AcademicDashboard).** A static note "The NDPA Compliance Audit Return is due on 31 March"; the student statistics panel; tiles **Students on the register** (`/student/students` count), **Staff on the register** (`/iam/persons`, with accounts), **Senate business** (sheets in the approval chain, from `/results/sheets`), **Credentials in hand**; a "Registry business" table (admissions cycle, matriculation, convocation, and a static row for the name of the University); a "Council and Senate" table whose rows are **PLACEHOLDER** ("No sitting recorded").

> **Screenshot Required:** Registrar dashboard — `/` (acting as Registrar) — the tiles and the "Registry business" table.

**Queues to watch.** Deferments forwarded to the DVC (`/deferments`, status filter WAITING DVC ACTION; the DVC's approval is final); transfers at the Registrar desk (`/transfers` tab Registrar); documents awaiting release (`/credentials/documents` tile "Awaiting release"); results waiting at SENATE (`/results/senate` for the DR(AA); `/results/approvals` "Senate Business" for the Registrar); faculty lists not confirmed (`/matriculation`); course registration removals held for a result (`/registration/corrections`, Waiting for the Registry, §3.1.10); the returns due register (`/reports`).

**3.1.1 Matriculation — run and single issue.** Status: IMPLEMENTED. Runners `academic, registrar, dregistrar`.

```text
Students
 → Matriculation                 (/matriculation?session=)
 → Open (a faculty)              (/matriculation/faculty/{code}?session=)
```

1. Open **Matriculation**. The headline note says whether the run may start: "N faculty lists are not confirmed, so the run cannot start" / "Every faculty list is confirmed — the run may start" / "Nobody is on a faculty list for … yet". Tiles: Registered students, Confirmed by Faculty Officers, Faculties outstanding, Numbers issued.
2. For each faculty press **Open**. The list is generated (never typed) from ADMITTED students with an APPROVED registration in the session. Columns Admission number, Name, Department, Units (red below the 100-level minimum of 18), Fees ("—", not computed on this screen — **PLACEHOLDER**), State.
3. **Query** a name (Reason; "Who clears it": Faculty Officer / Bursary / Head of Department / Academic Office) or **Withdraw query**. A queried student is held back from the run.
4. **Confirm N students to the Academic Office** (officers `academic, registrar, dregistrar, facultyofficer`; a second confirm answers `MAT_ALREADY_CONFIRMED`). No faculty scope is enforced in code on this screen.
5. Back on **Matriculation**, press **Run matriculation for N students**. In one transaction, for every un-queried student whose fees for the session are paid in full (`finance.position(...).paid_in_full`), ordered by department and surname: the next number is drawn from the configured series, the student becomes ACTIVE with a status change citing the run reference `MAT/YYYY/NNN` and reason "Matriculated", the issue is written once to `people.matric_history`, and the student is emailed and texted "Your matriculation number". If nobody qualifies: "nobody on a confirmed list has both paid the fees and registered for %; there is nothing to matriculate". A configuration problem (a code missing, an inactive series) rolls the whole run back.
6. **Issue number** on one row (a straggler who has since paid and registered) runs the same steps for one student: refused unless ADMITTED, registered for the entry session and paid in full.

> **Note:** The "What the run does" text on the run screen still describes per-department sequences (`MOAUM/MTC/26/1874`); the number actually follows the V263 rule (§2.12). "Export the list" on a faculty page is a plain CSV, not the branded export.

**3.1.2 The student record (Student 360) — status changes, level correction, portal account.** Status: IMPLEMENTED. Writers `academic, registrar, dregistrar`.

```text
Students
 → Student Records   (/students)
 → Details           (/students/{id})
```

- **Change status**: To (ACTIVE, PROBATION, DEFERRED, SUSPENDED, RUSTICATED, WITHDRAWN, EXPELLED, TRANSFERRED_OUT, GRADUATED, DECEASED, DORMANT, VOLUNTARY_WITHDRAWAL), **Instrument** (required — "a change of status is made on an instrument — the Senate minute, the letter, the Registrar's decision — and none was cited"), Reason. Any status other than ADMITTED requires a matriculation number (`ck_student_active_has_matric`), so ADMITTED → ACTIVE is done by matriculation, not here. The change is written to `people.status_change`. No notice is sent.
- **Correct level**: level 100–600 and a reason; a plain update, no status_change row.
- **Portal account**: prompt for an eight-character first password; opens or resets the student's sign-in (`registrar, dregistrar, academic, records, ict, super`); enabled only when a matric number exists; the student must change the password at first sign-in.
- **Biodata**: the Registry writes any open field directly; locked fields (`university_email`, `senatorial_district`) are refused.
- Two panels on `/students` for `academic, registrar, dregistrar, ict, super`: **Migrated from the old portal** — "Clear the N not yet cleared" inserts CLEARED items for every purpose and unit for students with a number but no matriculation run; **Voluntary withdrawals** — "Close all N due" / per-row "Close" applies VOLUNTARY_WITHDRAWAL to students with four consecutive closed semesters without an approved registration, under the instrument "University regulation: four consecutive semesters without course registration".

> **Note:** V360: the Finance card shows the session's school fees as the student sees them (charge, paid, outstanding, arrears) to the offices that read fees; the Academic standing card shows the CGPA and standing from the published results. Records & queries: fees (the fee schedule's charge and the confirmed school-fee payments per student, for the offices that read fees) and attendance (as the lecturers marked it; no minimum applied, none being configured for University courses) are served; the students view shows the CGPA for a scope of up to 1,500 students; every view is held to the office's own bound.

**3.1.3 Biodata Changes queue — `/students/biodata-changes`.** Status: **CONFIGURED BUT UNUSED — unusable today.** The screen (tiles Awaiting evidence / Approved / Refused / Self-service changes; actions Approve with evidence, Refuse with "The decision, in words", Ask for evidence) and its endpoints work, but nothing can create a request: `ref.biodata_field` has no `approval` tier and the code path that would ask for a change is never called. The queue is always empty. The menu badge "4" is a fixture.

**3.1.4 Inter-departmental transfers.** Status: IMPLEMENTED (pipeline); the older committee/Senate path has endpoints but no screen. Screen: Inter-Departmental Transfer — `/transfers` (academic, hod, registrar). Stages: APPLIED (fee must be paid) → current-department HOD → new-department HOD → **Registrar/DR(AA)** → Academic Office, which effects the change of programme and level on the register. The Registrar's act is **Approve** or **Decline** (reason) on the Registrar tab; approve is refused before the fee is confirmed. **Record an application** (Student number, Course applied for, Reason, UTME score) captures a paper case (`academic, registrar, dregistrar, super`). No notice is sent at any stage. The approval letter the student prints cites a hard-coded ₦10,000 and Senate/SAIC wording — **PARTIALLY IMPLEMENTED**. **V789:** at the final approval (REG_OK), on the application's page `/transfers/{id}` (the list's **Approve** carries no ground), the Academic Office may record the transfer as one for academic underperformance (the Senate or committee reference, a note) and state **Step the level down to**: the level is written on the application as its recommended level before the approval runs, and the former department's carry-overs are cleared in the same act (§3.2.9).

**3.1.5 Deferments.** Status: IMPLEMENTED (V259, revised by V264). Screens: Deferments — `/deferments`, review `/deferments/{id}`, Students Due to Resume `/deferments/returns`, Forwarding Batches `/deferments/batches`. The chain is Bursary → Head of Department → Faculty → Academic Office → DVC, and the DVC's approval (with a required comment) is final (V265). The Registry (`registrar`, `dregistrar`, `super`) reads the whole chain, may forward with the Academic Office, is the only desk (with the Academic Office) that may **Cancel**, and confirms returns. The Academic Office (`academic`, and the Registry) sees every stage, downloads an application only once the faculty has approved it (the API refuses earlier), and forwards the faculty-approved list to the DVC in a numbered batch (**Forward Approved Applications to DVC**). The DVC's approval applies the academic effect in the same transaction: the courses of the period are marked DEFERRED (never failed), the CGPA is untouched, the programme timeline is extended by the period deferred, the entry session and matriculation number stand; the approval letter is issued and the student told. The daily clock (06:20 Africa/Lagos) brings the period into force, sets the student DEFERRED, refuses registration by trigger for the period, reminds 14 days before the return and flags overdue returns 30 days after; on the confirmed return the deferred courses become due on the registration form. The **fee** is stated by the Bursary on Fee Setup (Deferment · application fee); the limits (`max_sessions` 2, `allow_extension`, `reminder_days` 14, `overdue_after_days` 30) are set through `PUT /api/v1/deferments/settings` (Registry) — **no screen** yet; the reason list is a table. The approval letter's QR points to `/verify/deferment`, which **does not exist** — NOT IMPLEMENTED. Desk exports: Excel/PDF (serial DEF, S/N first); the Academic Office's export contains faculty-approved applications only.

**3.1.6 Revoking a document.** Status: IMPLEMENTED. Only `registrar` or `vc`, and only citing a minute. Issued documents — `/credentials/documents/register` → **Open** the document → **Revoke**: Reason (required) and **Instrument (the minute)** (required, e.g. `SEN/2026/118`). Every secure-link token is revoked, the student is told, and the document verifies as REVOKED from then on with a diagonal watermark on any print. The Registrar (and DR(AA), Academic Officer) may also **Reissue (new version)** — the old version verifies as REPLACED — and **Authorise and release** requests (§3.10).

**3.1.7 Graduands and the Senate list.** Status: PARTIALLY IMPLEMENTED (audit) / IMPLEMENTED (approval). Screen: Graduation — `/graduation` (menu: academic, dean, dvc, records, vc, pgschool, pgsecretary; the Registrar reaches it by URL). **Run the degree audit for <session>** (`academic, registrar, dregistrar, records`) computes, for every student enrolled at the final level, the CGPA over published results and any unmet requirement — but the audit checks only "every registered course published" and CGPA ≥ 1.00; the curriculum rules the screen names (core courses, credit minima, GST, project) are **not** checked. **Send the list to Senate** (`registrar, dregistrar, academic`) takes the Senate minute and marks every passing graduand APPROVED, sets each GRADUATED with the minute as instrument, and emails and texts "Senate has approved your award". Final levels are hard-coded (600 for MBBS, 500 for LL.B and Pharmacy, 400 otherwise).

**3.1.8 Statistics and returns.** Student Statistics — `/stats` (money figures for MONEY offices including the Registrar); Reports & Returns — `/reports` where the Registrar owns admissions, enrolment and registration returns (due 31 December and 31 March/31 August) and keeps, files and emails copies (§4.8, §7).

**3.1.9 Also the Registrar's.** People console (§2.3); Data Governance (§2.19); the printed certificate register (`/credentials/certificates`, §3.10.6); Post-UTME CBT Schedule and Admissions read screens; Staff Records and Recruitment (with HRM, §3.6); Senate Business (`/results/approvals`) where the Registrar records the minute that publishes result sets (§3.3.4).

**3.1.10 Course registration corrections held for a result, and old-portal uploads (V771, V772).** Status: IMPLEMENTED. When the Director of ICT takes a wrongly counted course off a student's registration and the course carries a result (any mark, F or ABS included), the removal waits for the Registrar or the Deputy Registrar (the University's decision of 15 November 2026). The officer who asked never decides it, whatever office they hold (`RCR_SAME_PERSON`).

```text
Academic (Registrar) / Students (Deputy Registrar)
 → Course Registration Correction   (/registration/corrections → Waiting for the Registry)
Academic
 → Old Portal Uploads               (/records/migration/uploads)
```

- **Waiting for the Registry** lists each held removal: the reference, the student (a Senate-approved graduate marked), the course with its units and how it came onto the registration, the session, the result, the reason, and who asked and when. **Open** shows the student's registration.
- **Confirm** (a note optional): the course is withdrawn from the registration, its mark stays on its sheet as history, and issued transcripts are flagged for review. Refused when the course has changed since it was asked for (`RCR_STALE`): decline and let the Director ask again.
- **Decline** (a note of ten characters or more, `RCR_NOTE`): the course keeps counting; the request stays on the record with the note.
- **Old Portal Uploads** lists every confirmed upload of the old portal's course registration and past results. Its report names the **Senate-approved graduates** whose units a corrected file changed. Their approved CGPA and class of degree stay as approved: the graduation audit keeps an approved graduand's CGPA. The report shows the CGPA from the record now beside the one before, for the Registry to consider.

**3.1.11 Summer Semester verification (V779).** Status: IMPLEMENTED. The Registrar and the Deputy Registrar (Academic Affairs) verify the courses final-year and spillover students select for the Summer Semester, beside the Academic Office, and may set the period, identify, tell, open the examinations and record an override. The screen, the queue and the rules are in §3.2.8.

**3.1.12 Transfer carry-over clearance (V789).** Status: IMPLEMENTED. The Registrar and the Deputy Registrar (Academic Affairs) record a transfer's ground, link or state its step-down, correct a course, revoke, carry forward and decide the Director of ICT's requests, beside the Academic Office (§3.2.9); a request is never decided by the officer who asked it (`TCL_REQUEST_OWN`). Menu: Students → **Transfer carry-over clearance**.

**3.1.13 Carry-over reconciliation (V791).** Status: IMPLEMENTED. The Registrar and the Deputy Registrar (Academic Affairs) prepare and apply batches beside the Academic Office (§3.2.10); a batch is never applied by the officer who prepared it (`CRC_SAME_OFFICER`). Menu: Students → **Carry-over reconciliation**.

### 3.2 Academic Office

**Dashboard — `/` (AcademicDashboard, shared with the DR(AA), Exams and Records and the DVC).** A leading note on result sets and transcripts, the student statistics panel, tiles, "Committed admission list" (from the CAPS cycle), "Registration, by faculty" (the "Blocked at the Bursary" column shows "—"), and "Credentials in hand" whose "verification requests" row still says "Public verification arrives with its module" — stale text; public verification exists.

**Queues to watch.** The menu badges that are live: Matriculation "!" (current-session ADMITTED students without a number), Admission Settings "!" (no in-force policy for the next PLANNED session), Clearance, Transcripts, Certificates, Biodata Changes (always zero), Approvals. Also: "n admitted candidates are not yet on the register" on `/admissions`; sheets holding a faculty on `/examinations/sessions`.

**3.2.1 The undergraduate admissions cycle.** Status: IMPLEMENTED end to end, with the caveats named per step. Offices: settings `academic, registrar, dregistrar`; CAPS loads `academic, registrar` acting as such; decisions, releases and screening `academic, registrar, dregistrar`.

```text
Admissions
 → Admission Settings                 (/admissions/settings)
 → Upload Applicants and Candidates    (/admissions/caps)
 → Upload Passport, DOB & O'Level      (/admissions/candidate-data)
 → Post-UTME CBT Schedule              (/admissions/putme)
 → Upload PUTME Score                  (/admissions/scores)
 → Compute PUTME Score                 (/admissions/computed-screening)
 → Merit List                          (/admissions/merit)
 → Direct Entry Screening              (/admissions/de-screening)
 → Report on Admissions                (/admissions)
```

1. **Put the settings in force** and state the **General UTME cut-off** (§2.13). No UTME list loads without both.
2. **Load the CAPS list** (`/admissions/caps`). Choose the UTME (100 Level) or Direct Entry (200 Level) `.xlsx` (JAMB's raw `RG_NUM/CO_NAME…` layout or the office layout). The parsed list shows blocking findings ("n rows cannot be accepted, so none of the file is written"), JAMB course names the alias list does not carry (map them with **AliasMapper** → the programme's JAMB alias), and "Under the cut-off — read, not loaded". **Load the list** writes a *held* batch; rows are sent in chunks. **Does the list reconcile?** shows the five findings; **Commit** is refused while any finding other than "On the CAPS list, no candidate record" and "Matched, programme differs from CAPS — admitted" is non-zero ("the admission list does not reconcile: …"). Since V757 an admitted candidate whose course JAMB changed after the offer does not hold the commit: the list commits, the candidate keeps the programme offered and is named under "Does the list reconcile?" until the admission is corrected on Programme Changes (recommended by the Academic Office, approved by the Registrar's office). **Withdraw** needs a reason and is refused once a student holds an admission number from the list. Committing re-attaches any passports, dates of birth or O'Level results already uploaded.
3. **Record the candidate data** (`/admissions/candidate-data`): passports (the JAMB number is read from the filename; images ≤ 64 KB are stored, larger ones by metadata only), the date-of-birth `.xlsx`, and the O'Level `.xlsx` (one row per subject). The O'Level screening points are computed per candidate and are shown to the Academic Office only. **Duplicate check (V298).** The O'Level file is checked twice. Before anything is recorded the screen reads the file itself and names what it repeats: a candidate with two results for one examination (the same examining body, year and series — the school's May/June, or the private Nov/Dec GCE — under different exam numbers or grades), an exam number given to more than one candidate, a result repeated, a subject listed twice. As it is recorded, every sitting is checked against the record: **the same result again** (the same body and exam number however it is written — spaces, dashes and slashes ignored — or the same examination with the same grades) is not recorded twice; **a second result for one examination** is *held*, not recorded, so the sitting count, the bonus and the eligibility engine's two-sitting rule are never misled; **an exam number already on another applicant's record in the session** is recorded (it is what JAMB sent for this candidate) and *flagged*. A candidate's result sent again under the same name is skipped when it is the same or brings nothing new, and recorded beside the first — and checked — when it has changed. The answer says how many were recorded, skipped, held and flagged. **Duplicate O'Level uploads** (the foot of the O'Level tab) lists the findings — held and open first, every finding on a tick — with the candidate, what the upload carried and what it met on record; the Academic Office, the Registrar or the Deputy Registrar decides a held one — **Keep on record** or **Use uploaded** (the result on record is removed and the uploaded one recorded in its place; eligibility is read again) — and records the **verification** of a shared exam number, always with how it was verified (the examining body, the certificate, the result checker); Excel of the list. A candidate's O'Level view shows their findings, and those of anyone sent their exam number.
4. **Screening.** For exam-screened programmes, set up and run the CBT (§3.2.2) or seat legacy batches on the desk (`/admissions` → ApplicantsDesk → **New batch** / **Seat the submitted** / **Hall list**). Scores arrive by **Upload PUTME Score** (`/admissions/scores`: CSV `key, score` with the JAMB or application number; rows out of 0–100 or already released are reported; **Score remaining as zero** for stragglers; **Clear uploaded Post-UTME scores** after typing `CLEAR SCORES`) or by entering one CBT score on the application modal. For non-index programmes and Direct Entry, **Compute PUTME Score** → **Enter O'Level as Post-UTME score**. Then **Release the scores** (stamps `score_released_at` for every seated or scored application and notifies each applicant).
5. **Merit list** (`/admissions/merit`): pick the programme; the pool, eligibility ("No Eng/Maths credit" / "Below cut-off" / "Not scored") and the proposed offers by basis NM → SM → ELG → LOCALITY up to each criterion's percentage of the programme's UTME quota are computed by `admissions.merit_list`; **Record the merit list** writes OFFERED / WAITING / NOT_OFFERED per application. **Record all programmes** on `/admissions` does the same for every programme. Direct Entry candidates are excluded from the merit list by design ("UTME only for now") and are decided one by one.
6. **Decisions** on the desk (`/admissions`, eye icon on an applicant): Decision (OFFERED / WAITING / NOT_OFFERED), Basis (NM / SM / ELG / LOCALITY / PLWD / OTHER — "an offer is made on a basis"), Note. Refused when the score is unreleased, when the decision was already released, or when a compulsory O'Level credit is missing. **Release decisions** stamps `decision_released_at`, moves PROPOSED candidates with an OFFERED decision to ADMITTED and notifies each applicant that a decision is released — not what it is (V295): the applicant reads it through Admission Status Checking (§3.11.9), which the Director of ICT opens. Alternatively upload **Admission status from JAMB** (registration number, name, course, admission status): every "Accept…" row with an application is offered and released with the basis from JAMB's category — with **no applicant notice**.
7. **Bring N candidates onto the register** on `/admissions` runs the intake (`people.intake`): a `people.student` row for every ADMITTED or ACCEPTED candidate not yet on it, admission number `MOAUM/ADM/YY/NNNNNN`. It runs on ADMITTED — before acceptance — and refuses (409) a candidate whose programme name is not one the University runs.
8. **Reconsiderations** (`/admissions`): non-qualified candidates with five credits and an open programme they qualify for; **Suggest** emails "Your … admission — a suggested programme". **Programme Eligibility** (`/admissions/eligibility`, §2.13.6) is the rule-based reading of every submitted applicant against the settings, with the failed requirements, the suggested programmes and the change-of-programme queue.
9. **Reset the JAMB list for <session>** (double confirm) deletes the session's intake — candidates, applications, accounts, references, screening — and detaches students. Destructive; guarded only by the browser confirms.

*Direct Entry qualifications and the screening sheet (V773).* **Status: IMPLEMENTED.**

- **Upload the CAPS grade windows** (Direct Entry Screening, `/admissions/de-screening`; the Academic Office or the Registrar — others read "Uploading is the Academic Office's or the Registrar's.", and a person who holds one of the two offices while acting as another is refused, `ADM_DE_UPLOAD_OFFICE`). One file holds at most 2,000 candidates' rows. The file is a workbook in the layout of the Direct Entry candidates sheet the Admissions Committee builds from CAPS: the header row is the one whose column A reads "S/N" and that carries a REG NO. column, below any title or note; the Pharmacy sheet's and the Law sheet's spellings are both read ("Grades" or "Grades by Subject", "Year" or "Exam Year", "Qualification Type" or "Qualification Type (Grade Window)"). Each row is matched by its REG NO. to the candidate on JAMB's live Direct Entry list for the session, registered on the portal or not; the programme is the one on the CAPS row, not the sheet's title. Choosing the file shows a **preview** — tiles Read, To record, Unchanged, Skipped, With warnings, and every row with its outcome and its problems — and records nothing. An ERROR skips the row: "Not on JAMB's live Direct Entry list for <session>"; "On JAMB's list for <session> as UTME, not Direct Entry"; "Qualification type not read: …"; "REG NO. on lines … with different details; none of them recorded". A WARNING records it: on JAMB's list under another programme than the one chosen on the page; a grade or a class not read; a discipline or a class not given; a subject named twice (the first recorded; an NCE double major keeps both); "Qualification type blank in CAPS (recorded as Not stated)"; "Grade window empty in CAPS (recorded as Not available)"; "Repeated row: recorded once". **Record <n>** then records each candidate's qualification once: the candidate's qualification of the same type (a JUPEB replaces a JUPEB) — an earlier upload's, or one typed by hand — is replaced; one typed by hand of another type is kept; an earlier upload's of another type is removed. A candidate an earlier file named and this one does not is left as recorded. The CAPS values the file carries (Qualification, Grade, Has 5 Credits?, IsCleared, Status, Age, Age Qualified?, Admission Category) are kept as read. The same file twice changes nothing. The portal's own download has the same layout and can be read back, but it is not CAPS's file: each row would record the qualification the sheet shows (the one that counts) as the upload's, removing the candidate's other uploaded qualification, and would keep the CAPS columns as the sheet printed them — where the portal had filled them from its own records (the age, the status, Has 5 Credits?, IsCleared) they would no longer follow those records; a "Not recorded" row is skipped. Upload the grade windows from CAPS, not the download.
- **Type or correct a qualification by hand** on the same screen: GCE A'Level, IJMB, JUPEB, NCE, ND, HND, 1st Degree (Nigeria Universities), 1st Degree (Other Country Universities) or University Diploma — a degree or diploma by its discipline and class, an A'Level or NCE by its subjects and grades —, each with the year, the institution and the exam or matric number. A candidate the screening list does not show (not yet registered on the portal) is found with **Find a candidate on JAMB's Direct Entry list by REG NO.** and corrected with the same form; a corrected re-upload is the other way. An uploaded "Not stated" or "Not available" qualification may be removed, not typed.
- **Download the screening sheet** on `/admissions`, panel **Direct Entry candidates with qualifications** (the admissions readers): for one programme or every programme (a workbook each in one ZIP, with the summary by programme), everyone on JAMB's live Direct Entry list for the programme, registered or not, with the CAPS values, the qualification that counts and its score, the Preliminary Fit and its reason (§2.13.9), the O'Level held (the portal's own record of JAMB's O'Level download) and the O'Level check — ranked by the score, ties by name. Sheets: DE Candidates, Summary (computed counts), Fit Criteria (the rules in force for the programme in words). The rows are values, not formulas.
- **The score.** A qualification's score is its points as a percentage of its own maximum, and the candidate's highest score is the one that counts: A'Level, IJMB and JUPEB, the three subjects at A 5, B 4, C 3, D 2, E 1 (A* as A), plus 1 when none is a fail (of 16); a degree, First Class 5, 2nd Class Upper 4, 2nd Class Lower 3, 3rd Class 2, Pass 1 (of 5); HND, Distinction 5, Upper Credit 4, Lower Credit 3, Pass 2 (of 5); ND, Distinction 4, Upper Credit 3, Lower Credit 2, Pass 1 (of 4); University Diploma, Distinction 4, Credit 3, Merit 2, Pass 1 (of 4); NCE, three subjects at Distinction 5, Credit 4, Merit 3, Pass 2 (of 15). No grades released, no score: listed after those with one. The JAMB return's Direct Entry list (V764) is ranked the same way now — every qualification together, by score — and its DE POINTS cell shows the score beside the points ("15/16 (93.75%)"); its columns, the qualified test and the decisions are as they were.

What has **no screen**: the Registry's recording of an applicant's six clearance documents (`PUT …/clearance/{item}`), applicant document review, and office confirmation of an applicant's fee reference — all PARTIALLY IMPLEMENTED (endpoints only). Offer lapse and waiting-list promotion are **NOT IMPLEMENTED** (the `LAPSED` state is never set although applicant text promises it).

> **Screenshot Required:** Upload Applicants and Candidates — `/admissions/caps` — the two upload cards, a parsed list with its findings and the "Lists loaded for <session>" table with held/committed states.

**3.2.2 Post-UTME CBT scheduling and the door.** Status: IMPLEMENTED (V260). Screen: Post-UTME CBT Schedule — `/admissions/putme` (OFFICE `academic, registrar, dregistrar, super`; DOOR adds `records, ict`).

1. **Setup** (§2.13.5). Eligibility needs an exam-screened programme list; otherwise "No programme is named as screened by examination this session, so nobody is eligible".
2. **Generate Batches**: places = days × slots × rooms; candidates READY_FOR_SCHEDULING (paid, submitted, programme exam-screened) are dealt by the strategy into batches `B001…` with seats `001…`. The exam moves to SCHEDULING_IN_PROGRESS; batches are DRAFT — candidates see no slip yet.
3. Read the **Validation report** (errors CAPACITY, DUPLICATE, ROOM_CLASH, INELIGIBLE, UNPAID, UNSUBMITTED, UNPLACED_BATCH; warnings UNSCHEDULED, REVIEW, NO_WORKSTATION). Fix on **Candidates** (`/admissions/putme/candidates`: **Move n to a batch** with a reason, **Unschedule n**, **Confirm** a schedule review after a programme change, **Trail**).
4. **Publish and notify** (disabled while errors stand): every batch becomes PUBLISHED, the exam SCHEDULED, and each candidate is emailed and texted "Your Post-UTME examination schedule"; the slip with its QR appears on the applicant's Screening Slip page.
5. On the day, **Check-in Desk** (`/admissions/putme/checkin`): scan the slip's QR (or type the application or JAMB number) → **Find** → verdicts "Seated today · batch B, seat NNN" (→ **Check in**), "Not seated in any batch", "Seated on {day}, not today", "Already checked in at … A second arrival on this slip is an impersonation", "Disqualified". Then **Seated, started** / **Completed** / **Absent** / **Disqualify** (remarks required). A batch page offers **Postpone** / **Cancel batch** (reason; unseats everyone and notifies if published) and the attendance sheet (Excel/print).
6. **Mark completed** when the sitting is over (ONGOING is a state nothing sets automatically — PARTIALLY IMPLEMENTED).

Public verification of a slip is at `/verify/putme/{token}` — genuine only for a published batch.

**3.2.3 Calendar.** §2.4 — Session & Semester Setup and Examination Sessions moved to the Director of ICT's Portal Management; the Academic Office reads both.

**3.2.4 Registration desk.** Status: IMPLEMENTED (approval is the HOD's). The Academic Office's "Registered Students" (`/registration/class-list`) shows the roll of an offering with its clearance flag, the attendance register and timetable slots; the registration approval queue on `/results/approvals` lists submitted registrations for every department, but **Approve / Return** are enabled for `hod` (and `super`) only — the Academic Office reads. There is **no overload mechanism**: a registration above the level maximum can neither be submitted nor approved; the hints that mention an HOD overload describe nothing that exists.

**3.2.5 Results desks and Senate.** The Academic Office creates and opens examination sessions (§3.3.1) and may enter marks (`ENTRY`), but it holds **no stage** of the approval chain in the UI map, so on `/results/approvals` ("Results to Senate") and `/results/chain` it reads. Recording the minute is the Registrar's and DR(AA)'s (§3.3.4).

**3.2.6 Clearance, documents, transcripts, certificates.** The Academic Officer signs **any** clearance unit (§2.17), works every stage of the digital-document pipeline including release (§3.10), and the legacy transcript queue.

**3.2.7 Reports.** Owner of no return itself, but a reader and runner of enrolment, registration, carryovers, admissions and revenue returns, and a keeper of copies (§7).

**3.2.8 Summer Semester (V735 to V756, V779).** Status: IMPLEMENTED. Summer Semester — `/summer` (Academic → **Summer Semester**; the Bursar finds it under Students). Full account: `docs/summer-semester.md`. Who may **set and decide**: the Academic Office, the Registrar, the Deputy Registrar and the Super Administrator (the database checks the office again: `SUMMER_OFFICE`). Who **reads**: those, the Head of Department (the department), the Dean (the faculty), the Bursar and the Students Account Officer (the latter's menu item is new in V779), the Director of ICT, the Vice-Chancellor and the Deputy Vice-Chancellor. A reader is held to the unit of the active office, whatever other offices the token carries, and a selection outside it is not found.

```text
Academic
 → Summer Semester   (/summer?view=…)
      Verification · Students · Reports · Courses · Period and acts
```

The Summer is open to every final-year student and every spillover student, by their academic status; it is no longer limited to students with a detected carry-over. A student selects the courses they believe they owe, pays, and is registered; the Office verifies each selection afterwards. The page opens on **Verification** for the offices that verify and on **Students** for the readers (`?view=`).

1. **Period and acts** (once, before the window).
   - Set the period: state, registration window, examination and results dates, the categories (three boxes: Final-year, Spillover, Authorised), programmes and levels where the Summer is to be limited (the Summer level of a student, the greater of the level on record and the engine's, is what a level limit reads), and a **course ceiling** (1 to 60, with a reason) if one is wanted. A ceiling never takes a course away from a student who holds more.
   - **Identify the eligible**: in calls of 2,000 students until none is left. The desk shows the students read, those left and the eligible, and "with results counted", which is every student read (each one's published results are counted); how many hold no published result is the report's **Missing historical results**. An identification re-reads every student identified before it (the first after V779 reads them all). The roster's "As identified" date and the report's Missing historical results move only with an identification (or an authorisation, which re-reads that one student at once): a student's selection writes no candidate row.
   - **Authorise** a student for an approved academic reason, with the courses it names; the authorisation list and the "Paid, not yet registered" panel (with **Retry**) are as before. **Withdrawing an authorisation** takes no course back by itself and is not silent: at the next reconcile (the student's Summer page, or **Reconcile with results**) each selection it brought in that is still selected or registered, and that the Office has not decided since, is flagged for the Office (`EVIDENCE_CHANGED`, worded on the queue "The authorisation it rested on no longer stands: decide"), one confirmed by the authorisation goes back to **Pending**, an unpaid one keeps its charge until the Office decides it, and the examination gate counts a paid one confirmed by the authorisation at once, before any reconcile, until the Office decides it.
   - **Tell** the eligible (OPEN), those not registered (CLOSING) and the registered (TIMETABLE). Each call tells one tranche and the desk repeats until none remains. At the mailbox's pace (30 a minute, 10,000 a day: `docs/mail-sending.md`) the 18,588 eligible students of the live-shaped copy migrated to main take two days of e-mail.
2. **Verification** (while the window is open and after).
   - **Reconcile with results** first, whenever results have been uploaded since: it reads every selection's evidence again, confirms by results what failed, takes back an unpaid course whose pass was published after it was chosen (and tells the student), and flags a paid one (`PASSED_ON_RECORD`); a course chosen over a pass, and a course the student removed, are left alone (V799, below). It is its own request, so a refusal of an examination act never undoes it.
   - Filter the queue (faculty, department, programme, level, status, evidence, **Needs review**, **Clarification asked**, basis, payment) and read each row's evidence and basis. **Detected failures confirm themselves** (Academically confirmed outstanding, by results) and need no officer; the queue's work is the **Pending** selections and the **flagged** ones.
   - **A course chosen over a pass** (V799). A student may select a course whose pass is on record. It reads *Result on record: passed*, carries the label *Chosen over a pass* and waits **Pending**, whatever brought it in (an elective and a course the Office named included), and also when the student removed it and chose it again: a selection that stood Confirmed goes back to Pending (its history reads "Chosen again over a pass: the Academic Office verifies it", by the portal), so every course chosen over a pass reaches the queue Pending. The label is not a flag: the row is not in *Needs review*; the Pending tab or the evidence filter finds it. For a pass held under a code merged into the course the student's picker reads *No result on record* and the label sits beside it until the next **Reconcile with results** writes the evidence. **Confirm** is allowed for it, and only for a course chosen over its pass; decide **Not outstanding** or **Reject** as for any course (a paid one: the entry withdrawn, the fee held as a Summer credit, final for the Office in that Summer; the student may choose the course again, V807). The portal never takes it back or flags it for that pass, and the examination gate counts it only while it is Pending; the one exception is a Pending one whose pass is later withdrawn and whose results then show a failure: the reconcile confirms it by results as owed and clears the label. Confirm asks no reason, so *Select all N matching* with Confirm confirms these with the rest: filter the evidence to *Result on record: passed* first. A repeat of a passed course is a new attempt that counts in the CGPA; its units are added to the Total Credit Earned again when its result is published (the Summer page's projection leaves them out), and a failed re-sit is not a carry-over but appears on *Owed courses to review* (§3.2.10) as a later failure after a pass (`LATER_FAIL_AFTER_PASS`). **A pass published after the choice** is as it was for a course that has its charge (an unpaid one taken back, a paid one flagged) and does nothing to a course the student removed (the student may choose it again). A course the portal took back is decided for that Summer: since V807 it reads *Found not outstanding from your results: you may choose it again* in the Status column of the student's page, because the portal decided it (the older words, *Found not outstanding by the Academic Office*, appear only where the course can no longer be chosen), Confirm over it is refused, and Reopen gives it back: the selection is Pending again with no charge, the next reconcile leaves it, and the student may choose it again. Since V807 the student may also choose it again without a Reopen, as any decided course: it goes back to Pending, marked chosen over the pass, and Confirm is then allowed.
   - Tick rows and press **Confirm**, **Not outstanding…**, **Reject…** or **Reopen**; or **Select all N matching** (up to 5,000), which decides in calls of 200 and shows what was refused. **Not outstanding** and **Reject** need a reason of ten characters or more: **the student reads it**. The dialog previews "N courses, M paid: ₦X will be held as Summer credit and the entries withdrawn". ₦X is summed from the rows ticked: the course fee of each paid one, and the student's paid programme fee as well when the rows ticked are all of that student's standing courses (the decision then credits the programme fee too). **Select all N matching** states the rule in words, without a figure. A staff note stays on the history and is never shown to the student.
   - The detail drawer shows the evidence rows (the student's results of the course and of its twin), the history, the student's other selections and **Ask the student** (10 to 500 characters; the student answers with a note).
   - What a decision does to money (§3.4.15): an unpaid selection loses its charge; a **paid** one has its entry withdrawn through the Director of ICT's removal route, its charge cancelled and its fee made a **Summer credit**, which the portal applies by itself to another course of the same Summer the student selects or had selected and not paid (V796), and the Bursar settles where it did not, and which pays the same course again if the student chooses it again (V807). A decision on a paid course is **final for the Office** in V779 (`SUMMER_DECIDED_PAID`: the Office cannot confirm it, nor reopen it unless the Director of ICT's removal took its entry off, V808, below); the student's choosing the course again is the way back (V807, below).
   - **A course the Office rejected or found not outstanding may be chosen again by the student** (V807, the owner's word of 7 December 2026: "allow all this courses and rejected courses to be re-registered or selected for summer semester"). The course has a tick box on the student's page, with the Office's decision and reason still shown; chosen again, its selection goes back to **Pending** (a `REOPENED` row of history by the portal, whose reason says *after the Academic Office rejected it* or *found it not outstanding* for an officer's decision and *after the portal took it back from the results* for one the results made, and carries the earlier decision), never confirmed by the choice, and it reaches the queue's Pending tab, where the Office decides it again where the results do not show a failure of the course; nothing messages the Office. A **paid** course chosen again: its programme fee is reinstated from its own credit and the course is paid at once from its own credit of the same fee when those credits are still open and no refund or bank reversal claims their payment, and the entry returns (the Summer decision's removal is marked UNDONE in the same step that registers the paid course, its *undone by* being the person only where a staff person acts and empty for the student's own choice, and the entry takes the type and units of the selection, `CURRENT` while Pending; the student is sent a new *Registered* notice); if the Bursar already refunded or applied the credit, or it paid another course, the student pays the fee again by reference and the payment's confirmation registers the course. A second rejection works as the first: a new `RCR-…` removal, a new credit, a new notice, and the history of both. The course stays closed (the page still reads *Found not outstanding by the Academic Office* or *Rejected by the Academic Office*, without a tick box) only where a **paid** course is no longer in the student's pool (the programme no longer offers it, the authorisation was revoked, the elective rule was withdrawn: authorise it again; an unpaid one drops off the page, and a choice of it is refused `SUMMER_COURSE_NOT_AVAILABLE`) or its entry was taken off by the Director of ICT and the decision adopted that removal: the student is told to ask their department, and the Office **reopens** it (V808, below); until then the Office's Confirm is refused with `SUMMER_DECIDED_PAID` and the Director's undo with `SUMMER_REMOVAL_HELD` (`docs/summer-semester.md`). A **claim** the student made before the decision (V798) comes back flagged *The student says they passed it*: Keep it with a reason, decide it Not outstanding or Reject; Confirm and Reopen are refused while it stands. A course whose results show a failure (evidence `RESULT_FAILED`, any carry-over) is confirmed by the results at the student's page's own reconcile or the next **Reconcile with results**, with no officer, so a re-chosen course waits for the Office only where the results do not show a failure; the Office may reject it again. Each cycle (reject, choose again, reject) leaves history and a credit; the Office has no way to close a course to a student, and once a course has been paid and taken off the registration in the session, the Office's Confirm and Reopen of it (the Reopen of a course whose removal is the Director's excepted, V808) stay refused in every later cycle, even while the re-chosen course is unpaid again (the refusal's words say the course was paid, which fits only the first cycle). A decided course chosen again while the student holds an elective is judged by the credit-unit cap like any course of the student's own choosing: a decided carry-over chosen alone after an elective is refused if the total passes the cap.
   - **The Academic Office reopens a course the Director of ICT took off** (V808, the owner's word of 7 December 2026: "let ICT removed courses be reopened by the Academic Office"). A paid course the Director of ICT took off the registration and the Office then decided against (Not outstanding or Rejected, the decision adopting the removal) is closed to the student until the Office presses **Reopen** on its row. The Reopen is allowed for it when the removal the selection names is an applied removal whose note is not the Summer decision's own ("Summer Semester course verification"); it asks no reason. It is refused (`SUMMER_NOT_IN_POOL`, nothing changed) for a course the student's pool no longer holds (the programme no longer offers it, the authorisation was revoked or the elective rule was withdrawn), because a reopened course the pool does not hold would drop off the student's page: authorise the course for the student first, then reopen it. The selection goes back to **Pending** (a `REOPENED` row of history by the Office), the fee the decision held stays a Summer credit, the entry stays withdrawn, and the student's review notice says "reopened by the Academic Office, you may choose it again" (while the Summer registration is closed it says "reopened by the Academic Office; you may choose it when the Summer registration is open": the Reopen is allowed then, the student can choose the course only when the registration opens, and nothing tells them when it does); the course has a tick box again while the registration is open. When the student chooses it and it is paid, at once from that credit or by a new payment, the portal marks the Director's removal UNDONE (Course Registration Correction lists it as *Put back*, with the reason that the Academic Office reopened the course and the student chose it again and paid it, and no name) and the entry returns. Still refused (`SUMMER_DECIDED_PAID`): Confirm of a decided paid course, a change from one decision to the other, and the Reopen of a course the Summer decision itself took off (the student's own choice is its way back, V807). The Director's own undo of the removal is refused (`SUMMER_REMOVAL_HELD`) until the student has chosen the course again and paid it: a Reopen alone does not release it. The Reopen dialog on the queue says which courses it reopens and that a course the pool no longer holds is refused until the Office authorises it; a call that includes several kinds reopens the courses the rule allows and returns the others in the refusals (`SUMMER_DECIDED_PAID`, `SUMMER_NOT_IN_POOL`), the rest of the call standing, and the student's notice names only the courses reopened under this rule. The Reopen reads only the removal's state and note, so a removal of a course that carries a mark, which the Registry confirmed, is reopened in the same way. A course the Director removed and the Office has not yet decided carries the flag `ENTRY_REMOVED` and is decided as before (`docs/summer-semester.md`).
   - Refusals per selection come back in the list of what was refused: `SUMMER_PASSED_CONFIRM` (a pass was published after the course was chosen: decide Not outstanding or Rejected, or leave it flagged; a course chosen over a pass may be confirmed, V799), `SUMMER_PASSED_KEEP` (Keep registered over any pass on record, even one the course was chosen over: decide Not outstanding or Rejected), `SUMMER_CLAIM_OPEN` (the student says they passed this course: keep it with a reason, or decide it Not outstanding or Rejected) and `SUMMER_NO_CLAIM` (Keep registered, with no waiting claim), `SUMMER_ENTRY_REMOVED` (the Director of ICT took the course off: decide Not outstanding or Rejected, or ask the Director to undo the removal), `SUMMER_HAS_RESULT` (a mark is on record for the course: the Director of ICT requests its removal on Course Registration Correction (§3.11.10) and the Registrar or Deputy Registrar confirms it; then record the decision), `SUMMER_CHARGE_NO_PAYMENT` (the payment is not on the record: the Bursary checks it), `SUMMER_SELECTION_UNKNOWN` (no such selection).
3. **Students** (the roster) and **Reports**: filters by faculty, department, programme, level, category, payment state and registration status; the roster's scope is **Selected** (the default), **Eligible** or **Everyone**. The report groups the figures by faculty, department, programme, level or category. Each downloads as CSV from the server (at most 100,000 rows) and **leaves a row on the export log** (§6), within the reader's scope.
4. **Close the registration, then open the examinations.** The examinations cannot be opened while the registration window is open (`SUMMER_REGISTRATION_OPEN`: close it, or wait for its closing date). The desk shows the **live count of paid courses not yet verified** (Pending, flagged, or with a pass published after the course was chosen) before each act. **Open the examinations** and **Release the score sheets** are refused while that count is above zero (`SUMMER_VERIFICATION_PENDING`): decide the courses, or press **Override** and record why the examinations may go ahead (ten characters or more). The override lets that act through while the count has not grown; a payment confirmed after the examinations open still registers its course, appears in the count and in the queue, and refuses the next act again. A warning band shows while the examinations are open. The gate cannot be stepped around on Examination Sessions (§3.3.1): the Summer's examination session keeps its session, semester, type and stream once it has been opened or its sheets released (`SUMMER_EXAM_IDENTITY`).
5. Examinations, score sheets and results follow the existing chain (§3.3).

A paid, unverified Summer course also holds the student off the graduation queue until it is decided or its result publishes (Graduands and the Senate list, §3.1.7).

> **Screenshot Required:** Summer Semester — `/summer` — the Verification queue with its filter chips, the bulk bar and the Not outstanding dialog with the credit preview.

**3.2.9 Transfer carry-over clearance (V789).** Status: IMPLEMENTED. Full account: `docs/transfer-carry-over-clearance.md`. A student who moves department or programme for academic underperformance, with the level stepped down, no longer registers the former department's carry-overs once two facts are recorded: the **ground** (*For academic underperformance*, with the Senate or committee reference and a note) and the **step-down**. Nothing is inferred: a transfer with no ground recorded, or no step-down on record, clears nothing. Results, grades, GPA, CGPA, registrations (other than a draft's carry-over entries), transfers and level decisions are never changed. Who **decides**: the Academic Office, the Registrar, the Deputy Registrar and the Super Administrator (the database checks the office again: `TCL_OFFICE`, 403). Who **reads**: those, the Director of ICT, the Head of Department (transfers into or out of the department) and the Dean (the faculty).

```text
Students (Administration for the Super Administrator)
 → Transfer carry-over clearance   (/transfer-clearance; one transfer: /transfer-clearance/{id})
      Needs review · Cleared · Not cleared by this rule · Revoked · All
```

1. **Record the ground at the transfer, where you can.** The forms carry a section *Academic underperformance* for the deciding offices: the single and bulk programme swap (kind *Academic transfer*), the restoration of a transfer approved on the old portal (with *Levels in the approval document*), and the inter-departmental transfer's final approval (with **Step the level down to**). The bulk inter-departmental transfer reads the template's **Transfer Ground** column, and the restoration's **Level Before Transfer**. The ground is recorded in the same transaction as the transfer. The office, the reference and the note are checked first and refuse the whole act; anything refused after the transfer is made never undoes it, and the result line says "The transfer is made. The ground was not recorded: <words>. Record it on Transfer carry-over clearance."
2. **Work *Needs review*.** Every completed transfer (an effected application, a completed academic-transfer swap, a restored transfer) is listed the moment it completes, and those that existed before V789 were listed when it was applied. The transfers whose own record shows a step-down come first (only the ground is missing). Open one and, in **Record the ground**: choose the ground, give the reference and note, choose the step-down source (*As the transfer record shows*; *A level decision* from the level desk, offered only where it can be linked, the others greyed with why; or *Levels in the approval document* for a restored or late-recorded transfer, whose own levels are only shown), and the effective period if it is wrong. **Preview**, then **Record**. A voluntary transfer is recorded *Not for academic underperformance*. Many at once: tick them on a page (50 a page; a change of page, tab or filter clears the ticks, so a longer list is recorded a page at a time) and **Record the ground for the ticked** (one reference and note; never levels or a period, and a step-down already stated on a transfer's page is kept).
3. **Read the courses.** Each course found has a verdict: *Cleared* (a course of the former programme or department), *Still owed* (the new programme requires it; a GST/EPS course), or *For review* (an elective in the new programme, a course of the same family in it, a course of the new department it does not take, or neither programme's). Decide the ones for review: **Clear** or leave owed. **Restore the obligation** puts a cleared course back. A course the student owes that the rule did not find (every failure after the transfer) can be cleared under *Owed now, not found by the rule*, unless the new programme requires it. Each needs a reason of ten characters or more.
4. **Decide the Director of ICT's requests** on the desk's panel *Corrections asked for* (approve or decline with a note; never your own).
5. **Re-check now** after an old-portal results upload, or wait for the hourly re-check: courses failed in the former department that arrive later are added and cleared.
6. **When a student moves again.** A correction or a transfer not for underperformance takes the clearance out of force (the courses are owed again). **Carry forward to <programme>** (reason required) keeps them cleared on the student's programme now; then check the courses marked *Required by the current programme*. A student whose level was put back by a correction reads *For review: the step-down was reversed*.
7. **Download CSV** for the record the owner asked for (27 columns, at most 5,000 rows, on the export log).

A graduated student's clearance is kept as it was (`TCL_GRADUATED`). Old-portal movers with no transfer recorded must first be restored (§3.1.4, Restore). The owner's open questions: Q1 (levels from the approval document for restored and late transfers: yes by default), Q2 (the old portal's transfer list: not supplied), Q3 (deferred courses: left as they are).

> **Screenshot Required:** Transfer carry-over clearance — `/transfer-clearance` — the Needs review tab with its flags, and a transfer's Record the ground form after a preview.

**3.2.10 Carry-over reconciliation: a passed course is never an outstanding carry-over (V791).** Status: IMPLEMENTED. Full account: `docs/passed-carry-over.md`. Since V791 a published pass of a course at **any** sitting (before or after the failure), and under any code of the course's identity (its linked twin, a code merged into it), clears the carry-over; a result on its way (no sheet yet, or a sheet from ENTRY to SENATE) never does, and is shown as *result pending*. The rule is read live, so every screen follows a publication, an upload or an amendment at once. What does not follow by itself is a carry-over the registration menu already placed on a registration (`entry_type = 'CARRYOVER'`): on a draft or a returned registration the save, the submission, a reset or the re-check queue takes it off (within a minute of the result, or after the hourly sweep); on a submitted, approved or locked registration it stays. Its label is read against the registration's own sitting (a locked registration, or an approved one whose add and drop has closed; until then it is read as things stand): one cleared before the registration reads *Not required — passed {session} {semester}* until the student drops it in add and drop or this desk reconciles it; one the student owed when they sat it and passed (or a transfer cleared) later reads *Carry-over* "Passed later — …" and is that semester's record: no screen offers its Drop, the office's drop on ICT Support's profile and the Student edit page refuses it with or without an override ("… was owed when this registration was made and passed later (…): it is this semester's record and is not dropped."), and this desk never drops it. A carry-over whose class holds a mark of the student's is examination history and is never dropped, whatever cleared it. A Summer course is never dropped by the office: every course of a Summer registration is decided on the Summer Semester desk (the University's decision of 29 November 2026), and both pages say "Decided on the Summer Semester desk" in place of *Drop* / *Remove*. A stale carry-over charges no GST/EPS, spillover or SIWES fee while it stands, and the Bursar's overpaid school fees desk reads it the same way. Nothing here deletes a registration, an entry, a result or a payment.

```text
Students (Administration for the Super Administrator)
 → Carry-over reconciliation   (/carry-over-reconciliation; one batch: /carry-over-reconciliation/{batchId})
      Carry-overs on registrations · Owed courses to review · Batches
```

1. **Preview a scope** of the session (by default the University's current session) on the tab **Carry-overs on registrations** (the mode ENTRIES): pick a department, a programme or one student, or press **Read the whole session** (the desk never reads the whole session by default: every registration of it is read against the record, which can take a minute or more). The batches are shown at once. The preview runs under the portal's 90-second read limit; a scope too wide for it is stopped with "Narrow the preview to a programme, a department or one student and read it again …". Each row is a carry-over placed by the results on a registration of the session whose course is no longer owed and that is not a carry-over of the record (not passed at or after its sitting, not declared, not a spillover or a Summer course), with the owner's columns: student, matriculation number, course code and title as taken, where it was first failed and where last ("First … · last …"), the previous status (entry type and status, registration status), the result that decides (the pass and its grade), the proposed action and the reason; and the state, the review kind and the fee note. The actions: `DROP_NOT_OWED` (cleared by a pass or a transfer **before** the registration's own session and semester, no mark for the student on the class, the registration not locked, its semester not closed, not a Summer course: apply drops the entry), `KEEP_CLEARED` (the semester is closed, the registration locked, a mark recorded, or what cleared it came after the registration: nothing changes, it is history, and the reason says which), `REVIEW` with `SUMMER_DECISION` (a paid Summer course found passed: decided on the Summer Semester desk, where *Not outstanding* makes its fee a Summer credit and withdraws the entry) or `NOT_OWED_NO_PASS` (not owed, no pass and no clearance: the drop doors refuse it; if it should not be on the registration the Director of ICT takes it off on Course Registration Correction, otherwise it stays and counts). **Download CSV** gives the same columns ("Last failed in", "Originally failed in").
2. **Prepare a batch** with a note. The preview is snapshotted (`CRC/YYYY/NNNNNN`, *Prepared*); only its `DROP_NOT_OWED` rows will be acted on. A scope with nothing to drop is refused (`CRC_NOTHING`), and so is one whose entries another prepared batch still holds (`CRC_PENDING`: apply or cancel that one first). Prepares of one session run one at a time, so two officers pressing at once never hold the same entries twice.
3. **A second officer applies it.** Another officer of the Academic Office, the Registrar, the Deputy Registrar or the Super Administrator opens the batch under **Batches**, reads its rows and presses **Apply** (shown disabled to the preparer, with why; the database refuses `CRC_SAME_OFFICER`). Apply runs in one transaction, after any re-check that is running (the two run one at a time): each `DROP_NOT_OWED` row is checked again as it stands, and is either applied (the entry's status set to DROPPED, never deleted, one event) or skipped as `SKIPPED_CHANGED` with why (the semester closed since, the registration locked, a Summer course, a mark entered, the course owed again, passed or cleared only after the registration; "the course is already dropped" or "… withdrawn" when a drop or a correction came first, "the course is no longer on the registration" when a save or a submission took it off). Applying again changes nothing (`alreadyApplied`).
4. **Or cancel it** with a reason of ten characters or more (`CRC_REASON`); an applied batch is not cancelled (`CRC_APPLIED`), and a cancelled one is not applied (`CRC_CANCELLED`).
5. **Work Owed courses to review** (the mode REVIEW) by programme, department or student (`CRC_SCOPE` without one): for the students in study with a failure on record, the courses still owed (and those cleared from a later failure) that need a person — `IDENTITY_UNCERTAIN` (a pass under another code with the same title; the reason names the one remedy the two codes allow: a pass sat in the failure's semester under one base code is a duplicate, resolved on Duplicate Results keeping the pass; a merge only where `catalogue.merge_course` would make it and on the screen that lists the pair — the same code written differently or a session copy on **All Courses** (`/catalogue/all`, its duplicate codes), the same title, level, semester, owning department and curriculum on that department's course page (`/catalogue?dept=…`, *Duplicate courses*, **Merge into**; the reason names the department), the same but with the titles written differently once one title is corrected (**Change code or title**) and then on that page; otherwise the University decides whether they are one course. No twin link is advised: no screen links two catalogue courses since V402 (`POST /api/v1/catalogue/twins` and `/twins/link-all` still can; a course failed under both codes of a linked pair is owed under each, a question left to the University). The rule follows each), `PLACEHOLDER_MARK` (the old portal's 5 + 5 or 0 + 0), `OVERWRITTEN_PASS` (a pass version replaced on the sheet), `IMPORTED_39`, `RETAKE_NO_RESULT` (the retake's result never reached the portal, or no sheet of it came in a session the student has moved on from: upload it), `LATER_FAIL_AFTER_PASS` (cleared by the rule; check the pass stands). Review is never applied: each is put right by its evidence.

**When.** Once after V791 is applied, for the current session, department by department; again after a large past results upload, for the session whose registrations hold the courses (only a semester not yet closed is acted on). A dropped entry's fee is never moved here, and since every entry this desk drops already charges nothing, the row's fee note says that dropping it moves no money and what becomes of each fee it touches (joined with "; "): for GST/EPS, that the fee "still covers" another GST/EPS course of the session, or that it "is required by no GST/EPS course of the session (… was passed before this registration and charges nothing on it): the payment is on the GST/EPS desk's review now, which decides (a refund or a reallocation)"; for SIWES, that the fee still covers another SIWES course or that "the refund desk may refund it whole"; for the only course of a spillover semester, that, passed (or cleared by the transfer) before this registration, "it registers nothing, so the semester's spillover school fee is not charged for it", or that a school fees payment names the semester, "so the semester stays charged". The refund desk, the payment reallocation and the GST/EPS desk decide. The owner's questions, answered by default: Q1 (only *Published* clears), Q2 (a later F on a passed course is cleared and listed for review), Q3 (a retake pending is still placed, labelled), Q4 (5 + 5, 0 + 0 and imported 39s are read as marks and listed for review), Q5 (these offices prepare; a second officer applies).

> **Screenshot Required:** Carry-over reconciliation — `/carry-over-reconciliation` — the Carry-overs on registrations tab with its actions, and a prepared batch opened by a second officer before Apply.

### 3.3 Exams and Records

**Dashboard — `/`**: the AcademicDashboard (§3.2). Menu (records): Post-UTME CBT Schedule, Validation Desk, Result Pipeline, College of Health Sciences, Migrate from Old Portal, Broadsheets, Senate Schedule, Publication, Approval Chain, Graduation Records, Deferments (read), Documents Office, Transcripts, Certificates, Records & Queries, Reports.

**3.3.1 Examination sessions.** Status: IMPLEMENTED (the CLOSED state is never set). Screen: Examination Sessions — `/examinations/sessions`, under the Director of ICT's Portal Management (create/edit/open: `ict` alone; Exams & Records, the Academic Office and every office that reads results see the sessions and the submission monitor, read only).

1. **Create an examination session**: Academic session, Semester (First/Second/Third), Type (Main examination / Re-sit / Special), Examinations begin, Examinations end, Score sheets due. Rules: the examinations end after they begin; the sheets are due after the examinations end; one session per (academic session, semester, type).
2. **Open the session** (or **Save as a draft** then **Open**): one score sheet is generated per offering of the session and semester **that already has a lecturer**; "N score sheets generated; M courses have no lecturer and generated none." A lecturer allocated later gets a sheet at once while the session is OPEN. For RESIT/SPECIAL a sheet is made only where the MAIN sheet is PUBLISHED.
3. **Edit** — once sheets exist only the dates change. The Summer's examination session (semester 3, Main examination, regular stream, of a session with a Summer Semester) cannot have its academic session, semester, type or stream changed once it has been opened or its sheets released, and no other opened or released session can be changed into it (`SUMMER_EXAM_IDENTITY`): the Summer's examination gate (§3.2.8) binds that row.
4. The **Submission monitor** (by faculty: expected, submitted, verified, past the Board, outstanding) and "The N sheets holding the Faculty of X" (Course, Lecturer, Days late, Escalated to HOD under six days late else Dean) with **Remind**.

> **Note:** **Remind** and **Escalate** (V359) send for real: the reminder to the lecturer of record by email and text, the escalation — once the sheet is past its due date — to the Head of Department (first five days late), then the Dean (a GST or EPS course to its own office), the lecturer told. Each kind at most once a day on a sheet. The screen says who was reached; a person with no email or phone on record is told on their own lists when they sign in. Staff phone numbers and emails come from the person record, else the staff profile — keep them filled.

> **Screenshot Required:** Examination sessions — `/examinations/sessions` — the create panel, the sessions table with Open/Draft pills and the Submission monitor.

**3.3.2 The Validation Desk (RECORDS stage).** Status: IMPLEMENTED. Screen: Result Desk — `/results/desk`. Exams and Records holds the RECORDS stage: sheets arriving from the Faculty Board, "Send on to Senate" with **Forward N sets to Senate** (each sheet where the desk may act, the person did not take the previous stage, and the fail rate is ≤ 50%). Individual sheets are reviewed on `/results/chain?sheet=` (**Validate** / **Return to the lecturer** with the reason). The database enforces completeness, the minute and "not the same person twice"; the office-per-stage rule is UI only (§1.5).

**3.3.3 Broadsheets.** Status: IMPLEMENTED. `/results/broadsheet` — by programme, level, session and semester: the Examination Reporting Sheet (summary of results, key, courses, Dean/HOD signature blocks), the sheet table with CUR/CUE/WGP/GPA and cumulative figures, remarks in Senate's wording (CO:, Fail:, TO GO ON PROBATION, ADVISED TO WITHDRAW, PENDING, PASS, DID NOT REGISTER FOR THIS SEMESTER), the probation and advised-to-withdraw lists from 200 level. **Download Excel** (two sheets, serial BRD) and **Download PDF** (a print window). "Withheld set shows as withheld" in the screen text is **NOT IMPLEMENTED** — there is no withheld-set concept in the data.

**3.3.4 Senate schedule and publication.** Status: IMPLEMENTED. `/results/senate` (records, dregistrar, dvc) and `/results/publish` (records): by faculty — Sets, Candidates, At Senate, Published, Outstanding, Recommendation. **Record the minute and release** / **Release to candidates on the minute** (Minute number e.g. `SEN/2026/…`, Faculty or every faculty) is enabled for **`registrar` and `dregistrar` only**; Exams and Records reads the schedule and cannot press the button. Publication advances every sheet at SENATE in scope to PUBLISHED, each in its own transaction, and lists refusals (typically BR-006: the same person validated at RECORDS). **Publication does not notify students** (NOT IMPLEMENTED); students see the result the moment it is published, subject to the results fee gate. "Print the schedule" exists in the desk text but there is **no export**.

**3.3.5 Clearance and graduation.** Exams and Records reads clearance (not a signer), runs the degree audit (§3.1.7) but does not approve the list, and reads Graduation Records.

**3.3.6 Transcripts queue (legacy) — `/credentials/transcripts`.** Status: IMPLEMENTED (kept beside the V262 pipeline). Tiles Open requests, Held at clearance, Breaching SLA (over 5 working days), Average turnaround. Per request: **Record payment** (signers), "Blocked — {unit}", **Produce & verify** (`records`, `academic`, `registrar`, `dregistrar` — generation and verification in one act), **Sign & release** (signers `registrar, dregistrar, academic` — Exams and Records cannot release). "View verification" is a button with no handler. A request can be raised on a student's behalf only through the API — no screen.

**3.3.7 Documents office.** Exams and Records works validation, generation, quality check, deliveries and completion in the V262 pipeline (§3.10) but is not a signer (no release, no certificate issue).

**3.3.8 Migrate from Old Portal — `/records/migration`** (records, ict). Legacy uploads of students, registrations, results and postgraduate records belong to the results module's `MIGRATE` guard; the "cleared on arrival" panel is the register's. Migrated sheets carry the minute "Migrated from the legacy portal". Details in *06 Workflows*. Since V771 a course registration file goes up only after its check and a confirmation with a reason, as one upload (`PRU-…`) with its report on Old Portal Uploads (`/records/migration/uploads`, which Exams and Records reads). An upload by Exams and Records adds what is missing and leaves a course on record that differs as it is (`AS_TAKEN_DIFFERS`); the Directorate of ICT uploads the correction (§3.11.5).

### 3.4 Bursary

**Dashboard — `/` (BursarDashboard).** Headline note: "{n} settlement exception(s) are open" (→ Open the investigation / Reconciliation), or "No clearance scheme is in force" (→ State the scheme), or "No settlement exception is open". Student statistics panel. Tiles: **Collected this session** (confirmed school-fee references), **Collected today** ("{n} confirmation(s)"), **Exceptions open** ("{n} hanging at a gateway"), **Gateways live**. Panels "Collection by faculty" (Faculty, Collected, Students paid, Rate), "The desk" (Fee schedule and scheme, References awaiting confirmation, Hanging at a gateway, Bank credits, NELFUND, Held scripts — the NELFUND and Held scripts pills are hard-coded "Open"), "Recent confirmations" (last seven days).

> **Screenshot Required:** Bursar dashboard — `/` (acting as Bursar) — the headline note, the four tiles and "The desk" table.

**Queues to watch.** References waiting on the bank's record (`/finance/fees`); hanging payments and events that need a person (`/finance/hanging`); unmatched bank credits and proposals awaiting a second officer (`/finance/exceptions`); refunds awaiting approval (`/finance/refunds`); NELFUND suspense (`/finance/nelfund?tab=match`); withdrawals (`?tab=withdrawals`); vouchers cleared to pay (`/vouchers`); payroll runs to approve or pay (`/payroll`); students a held script waits on (`/finance/held-scripts`); returns due day 10 monthly (`/reports`).

**3.4.1 Confirm a bank-branch or transfer payment against a reference.** Status: IMPLEMENTED. `/finance/fees` → "References waiting on the bank's record" → **Confirm** → Channel (Bank transfer / Bank branch / USSD / Card; required), Note (teller number, transaction reference) → **Confirm the payment**. The receipt number `RCT-YYYY-NNNNN` is issued at once and the student is emailed and texted. A manual confirm always confirms the reference amount — it cannot short-pay. Unknown reference → 409 "no reference X was generated by this portal".

**3.4.2 Money with no reference — bank credits (maker–checker).** Status: IMPLEMENTED. Payment Investigation — `/finance/exceptions` (`bursar`, `super`).

1. **Record the credit**: Received on, Bank (required), Teller slip or draft number (required), Amount (> 0), Payer named on the slip, Note → state UNMATCHED. The bank record is never altered afterwards.
2. On an unmatched row: "Reference to post to" and "On what evidence" → **Propose**. Rules: a portal-generated reference, not already confirmed, credit ≥ reference amount ("A part payment is applied against a reference for the part").
3. A **different** officer presses **Approve and post** (the proposer sees "Your proposal — another officer approves"); the posting runs the ordinary confirmation with channel "Bank branch" and sends the receipt. **Reject** (reason) returns the credit to UNMATCHED. REVERSED is in the CHECK but no function sets it.

**3.4.3 Gateway exceptions and hanging payments.** Status: IMPLEMENTED. Hanging Payments — `/finance/hanging` (`bursar, ict, admin, super`): checkouts opened in the last three days with nothing confirmed — **Ask the gateway** now; "Needs a person" lists UNKNOWN_REFERENCE ("Generated and abandoned, paid against another institution's code, or forged — the desk officer chooses"), SHORT_PAID and GATEWAY_ERROR events with **Resolve** (a free-text resolution on the record). The webhook and verification log on `/finance/gateways` shows every event with its signature and outcome.

**3.4.4 Reconciliation against the bank statement.** Status: IMPLEMENTED. Settlement reconciliation — `/finance/reconcile` (`bursar, audit, deputyaudit, super` may check). For each confirmed payment in the window (default last 30 days): **Matched** (optional bank reference) or **Flag** (note required) → an append-only `payment_reconciliation` row. The server panel "Exceptions requiring action" links gateway events to Hanging Payments and bank credits to Payment Investigation. Known defect: on this page the error toast fires on every load, including successful ones (`ReconcileLedger.tsx:45`).

**3.4.5 Refunds (maker–checker).** *(Overpaid school fees have their own desk since V781, §3.4.14; Refunds & Credits points to it above the old Overpaid panel.)* Status: IMPLEMENTED (the payout is recorded, not executed). Refunds & Credits — `/finance/refunds` (`bursar`, `super`). **+ Raise a refund**: From a payment reference (optional; **Fetch** fills payer and amount and checks against the confirmed payment — a refund cannot exceed what was paid), Paid to (required), Reason (required), Amount (> 0), Bank, Account name, Account (last 4) → PROPOSED (`RF-YYYY-NNNN`). A different officer **Approve**s (or **Reject**s with a reason); then **Mark paid** once the money has left. A raiser sees "Awaiting another approver" on their own row.

**3.4.6 Quickteller collections import.** Status: IMPLEMENTED (V080; V299). `/finance/gateways` → "Pay on Quickteller" → paste the report's rows — with Interswitch's own header row (Customer Reference, Amount, Payment Log Id, Payment Date, Channel, Customer Name …) or without one (then reference, amount, settlement reference, date, channel, payer) → **Import and match n rows**: a reference the portal generated (applicant, student or postgraduate) is confirmed with channel "Quickteller PayDirect" when the amount covers what it asks; a short amount is kept open as *Short — open* and not confirmed; duplicates by (biller, settlement reference) are skipped; unknown references are stored as *Not the portal's*. Result: "Imported n: m confirmed, s short and kept open, u not the portal's, d already imported".

**3.4.7 Legacy fees and payment history imports.** Status: IMPLEMENTED. Old Fees History — `/finance/legacy-fees` (`bursar, super, admin`): template **Matriculation Number, Session, Semester, Amount Paid, Paid On, Receipt No, Note**; Amount blank = cleared in full against the schedule; preview then **Load n rows** (chunks of 500; idempotent on `MOAUM-LEG-…`); tiles Rows read / Settled / No such student / Nothing to settle. Payment History Upload — `/finance/payments-history` (`bursar, super, ict, admin`): template **Matriculation Number, Session, Amount, Purpose, Payment Date, Channel, Reference, Receipt No**; chunks of 400; a row already on record is skipped; no student is notified; a blank session files under LEGACY.

**Possible bank double charges, checked against the bank's list (V684).** On Old Fees History, **Possible bank double charges** lists one student's old-portal payments of the same day, fee and amount under two payment numbers. A Bursary officer checks them one at a time (**Check with the bank…**), or many at once under **Check against the bank's list**:
1. **Upload the bank's list…** (Excel or CSV with a payment-reference column; a bank statement's narration also works) and set **Payments from … to …**, the days the list covers in full.
2. **Evidence**: name the statement or report → **Preview**. Each group of those days reads *Every payment on the list*, *Not all on the list* (the records not on it are to be withdrawn), or is left for a check by hand (*None on the list*, *Less on the list*, *No payment number*).
3. **Record n checks and raise m withdrawals** (`BLC/YYYY/NNNNNN`).
4. Another Bursary officer opens the list (**View**, **Excel**) and chooses **Approve all…** (each record archived, never deleted, and the student told) or **Reject all…** with a reason. The officer who recorded the list may **Cancel all…** instead.
See `docs/old-fees-double-charges.md`.

**3.4.8 NELFUND, wallets and funding sources.** Status: IMPLEMENTED. Sources & Wallets — `/finance/nelfund` (Bursary `bursar, admin, super`; Registry offices may match rows).

- **Load a remittance**: The Fund's reference (e.g. `NLF/2026/0918`), Received on, Note, and the rows (template **Matriculation Number, Name, Amount**, or pasted) → **Load and match**: each row is matched on the register; matched rows credit the student's wallet; unmatched rows go to **Suspense** owned by the Registry (no such number) or the Bursary (withdrawn/graduated/bad amount).
- **Suspense** (`?tab=match`): Registry offices **Credit** a row with "Number on the register" and one line of evidence; the Bursary **Reverse**s to the Fund with a reason.
- **The Fund's decisions** (`?tab=status`): paste number, name, decision (approved / not approved / pending), reason → **Load the list**; correctable refusals (BVN, institution code, name mismatch) are flagged so each student sees the field to fix.
- **Credit a student's wallet** (number, source, amount, reason) and **Reset wallet to zero** (confirm + reason; deletes every entry — destructive). From V795 a wallet whose money paid school fees that stand (`WALLET_RESET_APPLIED`) or that holds an old-portal outstanding fees or e-wallet credit (`WALLET_RESET_LEGACY`) is not reset.
- **Look up a student's wallet → Fees owed from earlier sessions** (V795; §3.4.16): the past sessions the student owes on the historical account, what the wallet may pay each and what stops it; **Apply** for the Students Account Officer, the Bursar and the Super Administrator, with a reason.
- **Withdrawals** (`?tab=withdrawals`): **Approve** / **Decline** (reason); a **different** officer **Mark paid** with the bank transfer reference — "the officer who approved a withdrawal does not also pay it". The portal records the payout; it does not move the money.
- **Sources** (`/finance/sources` or the tab): Code, Name, Nature (Loan — repaid / Grant — never repaid / Own money), Sponsor, Holding account, Sort order, Note; seeded NELFUND (LOAN), SCHOLARSHIP (GRANT), SELF.
- **Report** (`?tab=report`): funded, applied, withdrawn, held; by source; by nature; cash-flow reconciliation ("The wallet reconciles with school payments" or "does not reconcile — investigate"). No Excel/PDF export on any NELFUND tab.

**3.4.9 General ledger sync and books.** Status: IMPLEMENTED, unused so far (0 journals on the audited database); sync is manual. Accounting & Books — `/finance/accounting` (`bursar`, `super` post). The note "{n} transaction(s) not yet on the books" → **Post them now** (or **Sync**) posts every confirmed payment, paid refund and paid voucher once (`uq_gl_journal_source`); income categories map to accounts 4010–4090, voucher kinds to 5100–5900. Tabs: Overview (chart of 33 accounts), Trial balance (In balance / Out of balance), Income & expenditure, Balance sheet, Journal book (**Lines**, **Reverse** with a reason — a mirror journal), Account ledger. **New journal**: Date, Narrative, lines of Account + Debit or Credit (at least two; must balance; "A line names an account that is not on the chart."). Everything is cash-basis. No scheduler calls the sync.

**3.4.10 Fee setup, hostel/applicant/PG fees.** §2.8 and §2.15. The hostel fee is on the housing window; the Bursary confirms hostel references like any other, and a confirmed hostel reference confirms the bed.

**3.4.11 Reports.** Payments Query — `/finance/payments` (filters session, faculty, department, programme, level 100–600, category, channel, dates; **Export Excel** / **Export PDF**, serial PAY, S/N first — only the rows loaded on the page); Transactions & Accounts — `/finance/ledger` (day book by date range; "Export the journal" downloads a branded `.xlsx` despite the `.csv` name); College Payment Report — `/college/payments` (§3.8); Reports & Returns — revenue (day 10 monthly), funding, expenditure and income-expenditure returns; Held Scripts — `/finance/held-scripts` (read-only, no export).

**3.4.12 Also the Bursar's.** Payment vouchers (raise and pay, §3.5.2), Budget (`/finance/budget`: **Set a cost centre's budget** per financial year; commitment at voucher clearance), Tenders (`/finance/tenders`: open, record bids, score on the technical threshold, award — a lower responsive bid requires the Board's reason — cancel), Requisitions (approve, raise PO, close), Stores & assets (`/stores`), Payroll (read; build/approve is HRM's), Financial Clearance (sign the BURSARY unit at `/clearance`).

**3.4.13 Payments archived for review.** Status: IMPLEMENTED (V670). Archived Payments — `/finance/payment-archive` (archive, investigate and propose: `studentaccounts`, `bursar`; decide: `bursar`, never the proposer; read and export: also `audit`, `deputyaudit`, `super`). A payment that appears twice, stands on a student who did not make it, or is not verified is **archived, never deleted**: it keeps its reference, amount, date, gateway record and receipt, and from that moment counts nowhere — not in the student's paid figure or balance, not for registration, results, GST/EPS, exam card or clearance, not in revenue, collections, the day book or any report. Its ledger posting moves from income to **2400 Payments under review** (the bank keeps the money). The student is told it is under review; their fees page shows "₦X payment is currently under verification and is not included in your verified payment balance", and its receipt is withheld.

1. **Archive a payment**: find it (reference, receipt, old-portal number, gateway or transaction reference, matriculation/JAMB/application number or name) → Reason (the Bursary's list; *Duplicate payment* asks for the payment it repeats) → What was found (20+ characters) → confirmation → **Archive for review** (`PAR/YYYY/NNNNNN`). A payment tied to something that stands (a refund, a wallet, an open swap or correction, an overpayment decision, a deferment request, a transfer application) is settled first.
2. **Record the investigation**: a note and items of evidence, each **strong** (gateway payer, gateway/bank reference, the reference the student generated, JAMB/matriculation/application number, old-portal crosswalk, bank statement) or **supporting** (name, phone, e-mail, date, amount), and files (PDF/JPEG/PNG, 5 MB).
3. **Propose the settlement**: *Restore* (genuine, the student's own), *Reallocate to its true owner* (strong evidence only — never a name alone; opens a school-fees payment swap), *Confirm a duplicate* (only on an identifier the two records share or strong evidence — never the same amount, day or student alone), *Confirm never received* (strong evidence).
4. **Decide** (a Bursar officer other than the proposer): **Approve** executes at once — restored or reallocated payments count again and their income returns from 2400; a duplicate or a payment never received stays archived for good with its posting reversed — or **Return for correction** / **Reject** with a reason.

The tiles show verified active revenue against the archived amount; the doors (open, duplicates, wrong student, ownership pending, awaiting the Bursar, reconciled, never received, unresolved) filter the list. **Possible duplicates** lists pairs that share a gateway reference, transaction reference or old-portal number, and — marked "supporting only" — pairs that share only the student, amount and day. Exports: **Download Excel / PDF** (S/N first, the archived amount stated apart). Old Fees History's withdrawals of records twice and of payments never received now archive the record for good instead of deleting it. Bursar dashboard tile: **Archived / under review**. See `docs/payment-archive.md`.

**3.4.14 Overpaid school fees (V781).** Status: IMPLEMENTED. Overpaid School Fees — `/finance/overpaid` (Finance for the Bursar; Payment
Management for the Students Account Officer; read: the finance readers, Audit, Registry, Academic, ICT, VC and DVC). The Bursar's and the
Students Account Officer's dashboards carry the panel **Overpaid school fees** for the dashboard's session. Full account:
`docs/overpaid-school-fees.md`.

1. **Open a session** (the select; the current one by default). "Figures as of …" says when the list was worked out; a session never
   worked out reads "Not yet worked out for {session}" until the Bursar or the Students Account Officer presses **Refresh**.
2. **Read the causes.** Five tiles: *Paid twice on the portal*, *Paid on the old portal and the new*, *Paid twice on the old portal*,
   *Several payments above the charge*, *Paid above the fee line*. **Check the fee setup first** is the fee-line group: most of it is a
   fee-setup question, and no "all" button touches it. A row held for a reason (fourteen of them, shown beside the student with what
   clears each) is neither credited, refunded nor carried.
3. **Request a wallet credit** (Students Account Officer, Bursar). Tick students (a row that is not an exact repeated payment is ticked
   alone) or filter to one paid-twice cause and nothing else (no state, held, repeat, faculty, department or search filter) and press **Credit all ready: {cause}** — the cause as a whole, every ready student of it in every faculty and department. Give the reason (ten characters or more), tick
   "I have looked at the payments behind these students' excess" and, for one student who is not an exact repeat, "The fee setup for this
   student's programme and level, and the payments, were checked". One batch (`OCR/YYYY/NNNNNN`), each student a request for the whole
   undecided excess; nothing is credited.
4. **Approve** (a Bursar officer other than the requester), from the dashboard (**Approve** beside the batch) or the desk's
   **Approvals** tab: confirm the count and the amount, and the wallet of each student is credited and the student told. Requests an
   approval cannot credit are left with their reason and not tried again in the pass. **Return** or **Reject** with a note of ten
   characters or more (no student is told); the requester **withdraws** a returned request and requests the student again.
5. **Refund** (Bursar): the same selection, the same ticks; a refund is raised for each on Refunds & Credits and runs the usual two-officer
   road.
6. **Excel** downloads the filtered list.

The approval **pays no fees**: the credit stays on the student's wallet until the student applies it on the Wallet page or asks there for a
refund; from V795 the portal applies it on its own to the fees the student owes for **past** sessions while the Bursar's automatic use is on
(§3.4.16). A decision above what is paid (a charge that rose after it) is listed "Decided above the excess" and kept back from refunds; it
is not paid back automatically. Overpayments are reconciled while the session is the students' current one: a past session is listed
held. A hand credit of source OVERPAID on Sources & Wallets is refused, and so is a wallet reset over one.

**3.4.15 Summer Semester fees and credits (V735, V739, V751, V779).** Status: IMPLEMENTED. Summer Semester Fees — `/finance/summer-fees` (Finance for the Bursar; School Fees for the Students Account Officer; read: the Academic Office, the Registry and ICT). Full account: `docs/summer-semester.md`.

1. **State the fees** for a session (a programme fee once a student and a fee a course, for every programme or one; ₦50,000 and ₦5,000 are the defaults a statement starts from). A statement starts as a **DRAFT**, which is never charged. The Students Account Officer may state and delete drafts. Only the **Bursar** (or the Super Administrator) **publishes** it, and **withdraws** one with a reason. A published statement is never changed. A charge keeps the figure it was made at. **Until a statement is published no student can select a Summer course** (`SUMMER_FEE_NOT_PUBLISHED`).
2. **Collections** for each session show the programme fees and the course fees apart. The student sees the charges itemised, with the formula the portal worked out (for example ₦50,000 + 4 × ₦5,000 = ₦70,000).
3. **Credits.** A Summer credit is money a student has paid and the Summer no longer holds. Two kinds are listed, each with its **source**, the reason, the course and the state of its selection:
   - **PAYMENT**: a payment confirmed after its course was passed, withdrawn or no longer offered, or a surplus over what was owed (V739 to V743);
   - **DECISION** (V779): a paid course the Academic Office found **Not outstanding** or **Rejected**, made when the entry was withdrawn: one credit for each cancelled paid charge. **The programme fee** becomes one credit of its own whenever the student's last course goes, by a decision or by any other route (the student takes back an unpaid course, the window closes, the draw or the reconcile takes back a course whose pass was published after it was chosen): a paid programme fee is never left standing with no course. It is listed with "Programme fee" as its course and **PROGRAMME FEE** as its source, with the note saying which course went last. **The portal never refunds automatically.** The Bursar settles it, unless the portal has already applied it to a course of the same Summer (V796: the credit then shows APPLIED with the course it paid and is not reopened). It pays the same course again when the student chooses it again (V807; a course the Director of ICT took off, once the Academic Office has reopened it, V808): the credit then shows APPLIED with that course, and there is nothing for the Bursar to settle. The programme fee's own credit is used the same way, and only while no refund or bank reversal claims its payment, as the course's credit already was.
4. **Settle a credit** on the credits panel:
   - **Refunded**: at any time, through the existing refund process (the credit records it);
   - **Applied**: by hand only while another paid charge still stands on the same payment (a part of it), else `SUMMER_CREDIT_MOVE_IT`: a credit that is the **whole** of its payment is applied by **moving the payment** on **Payment Reallocation & Correction**, which settles the credit as applied with the move as its note. Once the last paid charge of a payment has gone and its credit is still open, nothing holds the payment, so the correction may move it;
   - **Reopen** (with a reason) a credit settled by hand in error, while its payment still stands as the Summer payment. A credit that a reinstatement of the programme fee closed (item 6) is not reopened (`SUMMER_CREDIT_REINSTATED`): its money pays the programme fee again, and the panel shows "Pays the programme fee: not reopened" in place of **Reopen**.
5. **A decision's credit pays the same Summer's other courses by itself (V796).** When a student selects a course, or the Office's decision leaves a course selected and unpaid, an open credit of a decision on a course, of exactly the course fee, on a payment that still stands as the Summer payment, pays it from that payment (registered, nothing owed), once the programme fee is paid; the credit shows as applied with "Applied to the course fee of …" and **cannot be reopened**. The Bursar's own doors (refund, apply by hand) are unchanged and still settle what is never used. **Applied to the next Summer is accounting, not a discount.** The next Summer's charges are not credit-aware: an applied credit records where the money went and does not by itself reduce the next Summer's fee (V739 and V751 did not either). The portal does not hold a payment that has only an open decision credit left against a correction; the University may ask for that hold after the merge.
6. **A student who selects a course again** in the same Summer before the Bursar has settled the programme-fee credit has that programme fee put back from the same payment and is not charged twice; the credit is closed as applied ("Reinstated as the programme fee: …") and cannot be reopened. Once the Bursar has settled it, a new programme fee is charged. A programme fee put back this way and cancelled again (the student's last course goes once more) is credited again, as a new open credit. The money is never lost or counted twice: a student's paid Summer charges plus open Summer credits always equal their confirmed Summer payments.

**3.4.16 Wallet money on fees owed from earlier sessions (V795).** Status: IMPLEMENTED. Sources & Wallets — `/finance/nelfund`
(*NELFUND Reports & Wallets* on the Students Account Officer's menu) → **Look up a student's wallet**; the switch on the **Overview** tab;
the dashboards' panel *Wallets and fees owed from earlier sessions*. Full account: `docs/wallet-pays-outstanding-fees.md`.

What is owed for a past session is the historical account's figure (Historical Fees & Clearance), never today's fee position. Money on a
student's wallet pays it oldest session first, recorded as that session's school fees (`School fees <S> (historical)`, channel
`NELFUND wallet`, a receipt of the session's series). The student's own money (old-portal outstanding fees payments, overpaid school fees,
the old e-wallet, top-ups) pays any session; NELFUND money and a grant only the session they were credited for; money of unknown origin
never a past session; money a refund awaiting the Bursary holds, never.

1. **Look the student up** (number) on Sources & Wallets: *Fees owed from earlier sessions* lists each session with *Owed*, *Wallet may pay*
   and *Stops it*, in the office's words: *Under review: …* (payment evidence, an archived payment, an assessment or a waiver not yet
   decided, a payment correction, old-portal records being reloaded, an old-portal outstanding fees payment awaiting the Bursary, or a
   payment received twice), *A payment for this session is on its way*, *Record closed (deceased or merged): the Bursary settles its
   wallet by hand*, *Nothing on this wallet may pay this session*, *Nothing on this wallet*, or *Students may not apply it themselves
   now; the Bursary may* (the Bursar's switch "settled with the Bursary" stops the student, not this door). The pill says how the
   automatic use stands for this student: *Applied automatically: …* (the sources), *Not applied automatically for this student* (a
   deferred, suspended or departed student, or a wallet holding none of the sources), *Automatic use off*, or *Automatic use stopped:
   settled with the Bursary*. From a student's account on Historical Fees & Clearance, **Look up the wallet** opens it on that student
   (shown to the offices the lookup admits; not to the School of Postgraduate Studies' offices).
2. **Apply** (Students Account Officer, Bursar, Super Administrator): an amount (blank: what the wallet may pay, never more than owed), a
   **reason of ten characters or more**, and the confirmation that names the session, the amount and the money it is taken from. One
   officer is enough: no money leaves the University. The reason is kept with the payment and on the audit trail; the student is told
   (`WALLET_PAST_FEES_APPLIED`). The Bursary's door works while historical fees are "settled with the Bursary" (that switch stops the
   student and the automatic use only); a session under review or with a payment on its way is refused until it is not. A refused Apply
   looks the student up again: the figures may have moved.
3. **The automatic use** (Bursar, on Overview: *Students' own money on fees owed from earlier sessions* — "Applied automatically, oldest
   session first", with old-portal outstanding fees payments and overpaid school fees ticked, or "Applied only when the student or the
   Bursary presses Apply"). It ships **on** by the owner's decision of 1 December 2026. The portal's job then runs every fifteen minutes
   for each student whose wallet holds such money while the historical summary says they owe, or while the summary is being worked out
   again: one session a transaction, the oldest owed first and strictly (it waits while that session is under review or has a payment
   on its way); never the old e-wallet, a top-up, NELFUND money or a grant. It reaches students in study, on probation or graduated
   (and approved graduands); a deferred, suspended or departed student's wallet is applied from the lookup. While historical fees are
   "settled with the Bursary" it applies nothing, and the policy says it is stopped.
4. **Watch the dashboard panel**: *Own money on wallets while past fees are owed* (the students the historical summary keeps and says owe,
   their own money, how much of it is of the kinds applied on their own, and "N more being worked out again" for students whose summary
   is stale), *Applied to past fees*, *Automatic use* (On with its sources, Off, or Stopped) and, when one is open, *Paid after the wallet
   paid*. On Legacy Financial Reconciliation → Outstanding fees payments, the filter **Credited, still on the wallet while fees are owed**
   lists the credited old-portal payments whose money waits; the student's first credited row says where the money was applied, with
   the receipt (the report's three columns are per student, given once).
5. **A payment received twice** (the dashboard's list *Payments that arrived after the wallet paid their session*): a card, bank or
   PAYDirect payment of a session confirmed after the wallet had paid it, leaving the session in credit. The session is held for the
   wallet and the student is told the Bursary refunds what was paid twice. Refund it by hand on Refunds & Credits against **that
   payment's** reference (the wallet's own payment is refused `REFUND_WALLET_PAID`), then press **Settled** with a note of ten characters
   or more (Students Account Officer, Bursar, Super Administrator; `WALLET_RETIRED_NOTE`, `WALLET_RETIRED_DONE`, `WALLET_RETIRED_OFFICE`
   403). No money moves on its own: that is the default the University may change.
6. **After an Old Fees "Start over"** (Old Fees History → *Start over* → *Sessions being loaded again*): each session whose school-fee
   records the reset deleted is listed. Until the reload is marked complete, the wallet does not pay that session for a student whose
   record is not back. Once the export is loaded again, the Bursar (or the Super Administrator) presses **Reload complete** with a note
   of ten characters or more (`LEGACY_RELOAD_NOTE`, `LEGACY_RELOAD_NONE`, `LEGACY_RELOAD_OFFICE` 403); an upload never clears it, since one upload may
   be one of several loads of the session.

Refusals: `WALLET_PAST_NOT_ON_ACCOUNT` (the session is not on the historical account: the current session is paid with the wallet's own
Apply; a session before the assessment start owes nothing here), `WALLET_PAST_NOTHING_OWED`, `WALLET_PAST_UNDER_REVIEW`,
`WALLET_PAYMENT_IN_PROGRESS`, `WALLET_NOTHING_TO_APPLY` (naming each source that may not pay and why), `HFA_PAY_AMOUNT`,
`WALLET_PAST_CLOSED` (a deceased or merged record: settle its wallet by hand), `WALLET_PAST_REASON`, `WALLET_PAST_OFFICE` (403). The refund's
"fees owed from a previous session" now reads the whole historical account, whichever session's page asks, and names the session and the
amount ("NGN x is owed for S; nothing is refunded until it is paid (by the wallet where your own money may pay it, otherwise on your Fees
page)."); the student's own money is refunded from another session's page only while the current session is paid in full, and the
approval checks it again; a refund is asked on a session of the calendar (`WALLET_REFUND_SESSION`). Old-portal outstanding fees and
e-wallet money is refundable from any session's page; money kept back for the current session never is. A cash refund of a wallet-paid
reference is refused on Refunds & Credits (`REFUND_WALLET_PAID`). An overpayment the wallet paid is refunded by the overpaid decision
(`finance.decide_overpayments`, REFUND) only when the money the wallet paid is of a nature the refund policy allows (a loan, own
money), the reason naming the wallet's payment; one a grant paid is held for a decision by hand. The defaults the review took (Q-A to Q-G) are listed in
`docs/wallet-pays-outstanding-fees.md` §18; the University may change any of them.

### 3.5 Internal Audit

**Dashboard — `/` (AuditDashboard for `audit` and `deputyaudit`).** The security posture (audit entries with shard count, unattached tables, failed sign-ins in 7 days, last audit entry), a 12-row recent-activity feed from the audit trail, and links. The Director's home menu item is **Payment Vouchers** (`/vouchers`).

**What Internal Audit reads.** Status: IMPLEMENTED (read-only over other modules).

| Screen | URL | What it shows |
|---|---|---|
| Audit Log | `/audit` | The audit trail (§6.2); `audit` and `deputyaudit` are in the OVERSIGHT guard |
| Revenue & Student Income | `/audit/revenue?session=` | Fees collected, confirmed today, still owed, open exceptions (from `/finance/bursary`) and revenue by category (from `/reports/revenue`); default session hard-coded `2026/2027` |
| Staff Movements | `/audit/staff` | The establishment and the pay runs (built by / approved by) — the title "Staff movements" is stale; the screen shows the roll and the runs |
| Assets Register | `/audit/assets` | `stores/assets` with "Never verified" and "Overdue verification" (> 1 year) tiles |
| Payroll Variance | `/payroll/variance?period=` | Joined / Left / Changed / Net change between consecutive runs |
| Ledger, Reconciliation | `/finance/ledger`, `/finance/reconcile` | The day book; and the reconciliation attestation, which audit may perform (`RECONCILERS`) |
| Reports & Returns, registers, statistics money figures | `/reports`, `/reports/students`, `/reports/staff` | Revenue, expenditure, income-expenditure returns; kept copies |

**3.5.1 Payment vouchers — the pre-payment audit chain.** Status: IMPLEMENTED. `/vouchers`. The Bursary raises (What it is for, Payee, Amount, Kind Salary/Contract/Overhead/Claim/Grant, Source IGR/SUBVENTION/TETFUND/GRANT/OTHER, Cost centre) → `PV/YYYY/NNNN` at WITH_DIRECTOR. The Director of Internal Audit (acting as `audit`) **Sign & advance**s → WITH_DEPUTY (acting `deputyaudit`) → WITH_AUDITOR (`audit` or `deputyaudit`) → CLEARED → the Bursary **Mark paid**. At any audit desk: **Query** (the finding and the office it is sent to — the voucher cannot move until **Answer query**), **Reject** (reason). No person acts twice in the chain (BR-006 by person); each desk is signed by its office ("this desk is signed by deputyaudit, not by audit"). Budget is consumed at clearance. There is no voucher PDF.

**3.5.2 Verifying assets.** `/stores` (Fixed assets tab) → **Verify** stamps today's date (`bursar, audit, deputyaudit, super`); the Assets Register desk itself is table-only.

### 3.6 Human Resource Management

**Dashboard — `/` (HrDashboard; title stale: "Staff movements").** Headline: "{n} leave request(s) awaiting a decision" (→ Open leave), else "{n} movement(s) are approved, awaiting an instrument" (→ Issue instruments), else "Nothing is waiting on the directorate". Tiles (links): Staff on the establishment → `/reports/staff`; Leave to decide → `/hr/leave`; Instruments to issue → `/hr/movements`; Open vacancies → `/hr/recruitment`. Panels "Leave to decide", "Movements awaiting an instrument", "HR desks" (the "Staff records" link goes to `/people/lecturers`, not `/staff`).

> **Warning — the honest status of HR and payroll.** The payroll engine (build, approve by a second officer, pay, cancel, payslip snapshots with 8% pension and PAYE bands, variance) is **IMPLEMENTED**, but **nothing in the API or the migrations inserts `hrm.employment`** — the establishment the payroll is built over is populated only by the demo seed. There is no screen to add a member of staff to the establishment, set a grade/step, bank or pension details; an APPOINTMENT movement requires an existing employment and cannot create one. Grades (`hrm.grade`: CONTISS 6/7/9/13/15 and CONUASS 1/3/5/7, steps 1–2) and leave types are seeded with no screen. Payroll is therefore **PARTIALLY IMPLEMENTED** as a University payroll, and there is no payslip PDF and no bank schedule. Leave self-service works only for a person with an employment serving today (V770: ACTIVE, or ending by an exit still to take effect, and not suspended).

**3.6.1 Staff records.** Staff Records — `/staff` (read-only establishment: Staff, Grade, Category, Monthly gross, Bank, Status; the name opens the whole-person staff record pop-up with offices, profile, teaching, leave); Staff register — `/reports/staff` (filters and a branded Excel of every `iam.person` with a staff number; §7); Upload Non-Academic Staff — `/people/staff` (§2.3.7); Department staff lists are the HODs'.

**3.6.2 Movements.** Status: IMPLEMENTED (RETURNED unused; no letter). Open a Movement — `/hr/movements`. **Open the movement** (`hrm, registrar, super`): Staff number, Movement type (17: Appointment, Confirmation of appointment, Promotion, Upgrading, Conversion, Transfer, Secondment, Acting appointment, Redesignation, Leave of absence, Sabbatical, Suspension, Reinstatement, Retirement, Resignation, Disengagement, Dismissal), Effective from, New grade and step (for Promotion/Upgrading/Conversion) or What it changes, Reason / minute → REQUESTED. A second officer (`hrm, registrar, dregistrar, vc, dvc, super`) **Approve**s or **Decline**s; then **Issue instrument** (`MOAUM/R/ACA/YYYY/NNNN`) makes it real from the effective date: promotions change grade/step; retirement, resignation, disengagement and dismissal end the employment; suspension suspends; reinstatement reactivates. "Approved is not implemented until the letter exists."

**3.6.3 Leave.** Leave Requests — `/hr/leave` (`hrm, hod, dean, dregistrar, registrar, super`; a HOD sees only staff whose home department is theirs). **Approve** (no confirmation) or **Decline** (reason). Balance is derived from approvals against the type's entitlement (ANNUAL 30, CASUAL 7, SICK 14, MATERNITY 112, PATERNITY 14, COMPASSIONATE 7, EXAMINATION 14, STUDY_PAID 1095, LEAVE_ABSENCE 365 unpaid); an annual approval that would exceed the balance is refused. No notice is sent on a decision.

**3.6.4 Payroll runs.** `/payroll` (`hrm`, `super`). **Build the run** (Month, Note) over everyone in service on the establishment for at least one day of the month (V770: an exit taking effect after the month's first day is paid the whole month, one dated the 1st and every month after it not at all; nobody is paid for a month before their appointment; a suspended employment is not paid, nor one suspended before its exit was entered; one payslip a person) → DRAFT ("{n} payslips built — gross ₦x, net ₦y"); a **different** HRM officer **Approve**s; **Mark paid** once salaries are disbursed; **Cancel** (reason) a DRAFT or APPROVED run. One non-cancelled run per month. Payslips (basic, allowances, gross, pension, PAYE, net) appear to staff on `/me` only when the run is APPROVED or PAID. Payroll Variance — `/payroll/variance`.

**3.6.5 Recruitment and appraisal.** Recruitment — `/hr/recruitment` (`hrm, registrar, super`): advertise a vacancy (Post, Department, Advertised criteria, Grade, Category, Closes on), record applications, **Score** and **Shortlist**; vacancy states are set by a free-text prompt and there are no Invite / Offer / Appoint buttons and no link from APPOINTED to an employment — **PARTIALLY IMPLEMENTED**. Appraisal & promotion — `/hr/appraisal` (`hrm, registrar, dean, hod, super`): the promotion view (years on grade, ≥ 3 years rule, APER, publications) and **Record the appraisal** (Staff number, APER grade A–E, Publications, Self score, Supervisor score, Note).

### 3.7 School of Postgraduate Studies

**Dashboards — `/`.** *Dean (pgschool):* a lead note ("{n} applications recommended by a faculty, awaiting the School" → Decide them; or "{n} applicants have accepted an offer, ready to admit" → Admit them), the statistics panel, tiles Applications / Awaiting the School / Offered / To admit / PG students, pipeline tiles (Active students, On research, Awaiting defence, Finishing, Graduation eligible, Graduated), "Latest applications", "By programme". *Secretary (pgsecretary):* "{n} items wait on the Secretary", tiles To register / Fees to confirm / Exams pending / Clearances, and lists of registrations to endorse, live fee references with a **Confirm fee** button (channel "bank"), and theses awaiting clearance.

> **Screenshot Required:** PG School dashboard — `/` (acting as Dean, School of Postgraduate Studies) — the lead note, the tiles and the pipeline tiles.

**3.7.1 PG calendar.** Status: IMPLEMENTED (windows are informational — nothing enforces the registration dates). Calendar — `/admissions/postgraduate/calendar` (`pgschool, pgsecretary, super`). **Setup new session** (Session `YYYY/YYYY`, Semesters 2 or 3, Opens, Closes, State PLANNED/CURRENT/CLOSED, Note); **Make current** (closes the previous CURRENT); **Set windows** per semester (Registration opens/closes, Lectures from/to, Exams from/to, Results due, State). Every PG desk defaults to the School's CURRENT session, else the University's. On the audited database no PG session is CURRENT — choose the session explicitly on each desk.

**3.7.2 Applications and decisions.** Status: IMPLEMENTED. Admissions — `/admissions/postgraduate` (readers `pgschool, pgsecretary, academic, registrar, dregistrar, dean, hod, dvc, vc, super`). Table with **Download Excel** (serial PGAPP, S/N first). **Details** opens the application: passport, bio-data, institutions, proposal, referees (with attestations once received), documents (**View all as one PDF**), notes from each desk, "A note for the decision", and the buttons by stage:

| Stage | Button | Who |
|---|---|---|
| SUBMITTED | **Department: recommend / Decline** | `hod` (own department), `academic`, `super` |
| DEPT_RECOMMENDED | **Faculty: recommend / Decline** | `dean` (own faculty), `academic`, `super` |
| FAC_RECOMMENDED | **Offer a place / Refuse** | `pgschool`, `pgsecretary`, `super` — emails "A decision on your MOAUM postgraduate application" (the applicant pays the checking fee to read it) |
| OFFERED | **Record acceptance** | SPGS (acceptance is otherwise settled by the applicant's confirmed acceptance fee) |
| ACCEPTED | **Admit onto the register** | `pgschool`, `pgsecretary`, `registrar`, `super` — writes the `people.student` row (admission number, entry mode POSTGRADUATE, level 700/800/900 by award), the contact, and the student account with the applicant's password; idempotent |

Declines are terminal; there is no reopen or appeal endpoint. Nothing notifies the HOD, Dean or School when an application arrives — check the desk. **Confirm fee** (Secretary's home, or `bursar`) confirms an application, checking or acceptance reference by hand; the gateway confirms the rest.

**3.7.3 Coursework.** Status: IMPLEMENTED. Courses — `/admissions/postgraduate/courses` (`hod, academic, pgschool, pgsecretary, super`): **Upload the course catalogue** (template `PG courses template.xlsx`: Programme, Course Code, Title, Units, Kind, Semester; units 0–12; kind Core/Elective/Research/Deficiency) or **Add a course**. Course Results — `/admissions/postgraduate/results`: per session/semester/programme, **Endorse registration**, CA and Exam per course → grade on the postgraduate scale (A 70+, B 60–69, C 50–59, F < 50; deficiency courses earn no credit; CA + exam ≤ 100 by CHECK). No department scope is applied on this desk.

**3.7.4 Research stages, panels and awards.** Status: IMPLEMENTED (supervisors/panel: add only — PARTIALLY IMPLEMENTED). Research Desk — `/admissions/postgraduate/research[?stage=]` (`pgschool, pgsecretary, super`). Per candidate: **Supervisors** (name, First/Second/Co, external), **Panel of examiners** (name, role Chair/HOD, External examiner, Supervisor, Co-supervisor, Internal examiner, PGSR, PG Coordinator), and **Advance** in order — Record proposal submitted → Approve proposal → Record seminar (+PGSR) → Register title (+Originality %, required) → Constitute panel → Record draft submission → Record viva (+Score %, outcome PASS_CLEAN / PASS_MINOR / PASS_MAJOR / SECOND_ORAL / FAIL) → Corrections required (+due) or Record final submission → Clear for binding → Recommend to Senate → Record Senate award. Out of order: "This record is at 'x'; y follows 'z'." **Withdraw candidate** is terminal. Documents submitted by the candidate are versioned; **Accept** / **Return** (what to correct). Every stage change emails the student.

Thesis Clearance — `/admissions/postgraduate/clearance` (Secretary): **Clear for binding** (plagiarism ≤ 20% shown green). School Board — `/admissions/postgraduate/board` (Dean): **Recommend**; **Record Award** enabled only after a **Senate minute** is typed — `pg_award` writes the graduand row, sets the student GRADUATED and emails "Senate has approved your award". The award button on the Research Desk sends no minute and always fails with `PG_AWARD_MINUTE`; use the Board page. An award needs a matriculated student.

**3.7.5 PG students, examiners roster, Secretary's read-only desks.** PG Students — `/admissions/postgraduate/students`: register with standing (Good ≥ 2.50 / Probation / New) and an **Action…** select (Defer, Withdraw, Reinstate, Readmit) that prompts for the instrument. External Examiners (School roster) — `/admissions/postgraduate/examiners`: list and **Appoint an examiner** (Name, Institution, Field, Tenure) — no edit, end or deactivate (PARTIALLY IMPLEMENTED); this roster is separate from the external-examiner workspace at `/examiners` (assignments, rubrics, activation) which the School also uses. Secretary: Registration (`/registration`), Course Examinations (`/examinations`), Results to Senate (`/senate`) — read-only summaries. Coursework and research desks have **no Excel/PDF exports**.

**3.7.6 PG fees.** §2.8.6 (`/finance/fees`, PG card; the Secretary's menu links there but the fee page's finance reads fail for that office — §1.7; the PG card itself calls the PG endpoint).

**3.7.7 Stages, cycles, extension and restart (V651).** Status: IMPLEMENTED. Stages & Cycles — `/admissions/postgraduate/stages` (`pgschool, pgsecretary`; "PG Stages & Restarts" for `hod`, own department). A student is read by stage: PGD 700 Level, 700 Extension; Masters 800 A — Year 1, 800 B — Year 2, 800 C — Extension; PhD 900 A to 900 C, 900 D — Extension 1, 900 E — Extension 2 (the Dean changes the years in **Stage setup**). The first stage of a cycle is **fresh**, every later one **returning**. Tabs: **By stage** (counts by stage, fresh/returning, registered, paid); **Students** (filter by stage, category, recommendation, recorded or calculated; tick students and **Record the stage for** the session: the calculated stage is recorded — an extension stage only by the Dean, the Secretary's answer being "need the Dean's approval"; **Close as exhausted**; **History**); **Restarts** (the Head of Department requests and recommends, the Dean approves: cycle 2 opens at the first stage, fresh, cycle 1 kept with its stages); **Reconciliation** (existing students previewed with a confidence, then **Record the selected** or record all — cycle 1, HIGH and MEDIUM only); **Data quality**. Progression is never automatic. The PG School dashboard shows fresh, returning, on extension and past the maximum period; the student's full record (Progression tab) shows every cycle. Fees: a fee line may name a **Postgraduate stage** or **Fresh or returning** students, and the **Postgraduate fee structure** panel on `/finance/fees` states a stage's components with the total previewed (§2.8.2a). See `docs/pg-stages-cycles.md`.

**3.7.8 Legacy PG migration (V675).** Status: IMPLEMENTED. Legacy Migration — `/admissions/postgraduate/migration` (migrate: `pgschool, pgsecretary, academic, ict, dbops, super` — V679: the Director of ICT and a Database Operator over the whole University, from their Academic menus (PG Legacy Migration) and the Legacy PG migration figures on their dashboards; read: also `registrar, dregistrar, bursar`; ICT Support has no access). Old-portal applicants are migrated, never made to apply again. **Download PG applicant migration template** (not admitted on the old portal) or **Download admitted PG applicant migration template** (admitted there: admission, acceptance, screening, school fees): the data sheet's columns are the PG application's own fields (required ones marked \*), with drop-downs and sheets of this portal's faculties, departments, PG programmes, specialisations, sessions and the old portal's status words, and a Guide sheet with a made-up example. **Upload filled template** (.xlsx, up to 20,000 rows): the rows go to the server 500 at a time and are checked 1,000 at a time (the dry run writes nothing but each row's verdict); the batch gets a reference **PG-MIG/YYYY/NNNNNN**. The preview counts Total rows, New applicants, Existing applicants, Admitted applicants, Already students, Duplicates, Conflicts, Programmes not mapped, Missing required data and Ready to import, and lists every row (row and sheet row, applicant, old and new number, programme, session, admission status, match, status, the error or warning with its suggested correction, the proposed action: Create new / Update existing / Reconcile / Link to the student), filtered and paged on the server. **Download error report** (Excel). **Check again** after mapping. **Import N ready rows**: 250 rows a chunk, each checked again as it is imported, the counts real; **Set aside** (a reason) keeps what was imported. A row held as a possible same person (same surname with the same phone or birth date, or a PG student of the same name) is imported only after **A new applicant** with a reason, or with the new application or matriculation number given.

The rules: the old application number is kept beside this portal's own (PG/YY/NNNNNN, from its own series) and both find the applicant (**Find an applicant**, the PG desk's list, the applicant's sign-in and "Forgot password"); a person is matched by the new number, the old number, the email (the sign-in), a matriculation number or the old number a student already carries (V203) — never created twice; a programme is read from the School's mapping, this portal's code or the exact name among running PG programmes, its faculty and department checked — never created (**Programme mapping**: map an old programme with a reason; withdraw); a state moves forward only (Submitted … Admitted (offer) → Accepted → On the register), never back; an application or acceptance fee **Verified** is posted as a confirmed fee reference under its old reference (channel Old portal), an application fee only **Paid** is posted the same way at the import (V783, the University's word of 24 November 2026: the fee clears on its own) when its amount reaches the session's application fee, its reference is on none of the portal's other ledgers and was not rejected by an officer, and the applicant has paid the application fee nowhere else — the application's trail says so and the applicant's migration notice says the fee is recorded; an application fee that fails a check is held for review with its reason shown on **Old-portal fees**, and so is every acceptance fee only **Paid** — the applicant is not asked to pay it again (PG_FEE_UNDER_REVIEW) and **Old-portal fees** lets the Bursary or the PG Secretary, not the officer who uploaded it, verify (posting it, accepting the offer, and admitting the applicant if the old portal cleared them at screening) or reject it; school fees are listed for the Bursary's old-portal payments upload and never posted here; a screening decided on the old portal is recorded as such (historical, completed) and, cleared, admits the applicant to the register through the usual admission; an admission decided on the old portal needs no checking fee. Old document references show as MIGRATION_DOCUMENT_MISSING until **Attach file** (PDF; passport JPEG/PNG; 8 MB). Each migrated applicant is told once (email and SMS; their new and old numbers and how to sign in — since V709 either number is the first password and they choose their own at once, and "Forgot password" is the way back in — never a password). An admitted one signs in to the student portal on the admission number; V817 carries the password chosen on the applicant portal to the student account while it is still on its first password, and lets ICT Support reset such a student, with no matriculation number yet, to the admission number. The PG School dashboards carry the **Legacy PG migration** cards, each opening its records. **Migration history**: every batch, with Excel. A batch and its rows are never deleted. See `docs/pg-legacy-migration.md`.

**Application fee payments uploaded in the Old Fees History layout (V786).** The University's word of 24 November 2026: the payment sheet of PG applicants' application fees, in the Bursary's Old Fees History layout, is uploaded as it is on the **Old-portal fees** tab (from PG Legacy Migration, or the Bursar's Old PG Application Fees). Seven offices may upload it — `pgschool, pgsecretary, academic, ict, dbops, super, bursar` (a Database Operator on a grant over the whole University); any other office is refused. The first column (Matriculation Number) holds the applicant's PG application number (PG/YY/NNNNNN) or the number the old portal gave it; Session, Semester, Level and Channel are read and not used (the fee is judged against the application's own session, and a different session in the file is noted on the row); Amount and Reference are required; Purpose/Payment Item must read PG APPLICATION. Choosing the file runs a **Check** — it writes nothing and answers each row as the upload will — and only then does the screen offer **Upload and clear** (when the Check found a payment that will clear or be held), which records one batch of kind FEES (PG-MIG/YYYY/NNNNNN) in the **Migration history**; a tick box tells each applicant whose fee clears that it is recorded. A file is an Excel workbook of at most 2,000 payments. Each row answers one of ten words. **CLEARED**: the fee is posted exactly as V783 posts a Paid application fee, and the applicant is emailed once. **HELD**: recorded, and waiting on **Old-portal fees** with its reason for the Bursary or the PG Secretary (never the officer who uploaded it), because the amount is below the session's application fee, the reference is another fee's, is on another ledger of the portal or was rejected on another application, the applicant has paid the application fee on another application, or an application fee is already confirmed for this one — the rules of V783, one predicate. **ALREADY**: already recorded and posted. Refused, and written nowhere: **NOT_APPLICATION_FEE** (the item is not a PG application fee), **NO_REFERENCE**, **NO_AMOUNT**, **NOT_FOUND** (no PG application has the number), **IS_STUDENT** (a student's number: the Bursary's Old Fees History upload records students' payments, and it finds the payer among students only, which is why it holds a PG applicant's row as "no student"), **CONFLICT** (the reference is recorded for another applicant) and **REJECTED** (an officer rejected this payment on this application; an upload does not put it back). The same file again records nothing twice: a payment already posted is ALREADY, and a held one has its clearing tried once more, since what held it may have changed. See `docs/pg-legacy-migration.md`.

### 3.8 College of Health Sciences

**Dashboard — `/college/dashboard`** (Provost, College Secretary; the Finance Controller sees the Student Payment Report here). "Welcome, {name}"; the statistics panel; tiles **Students**, **Years open**, **Awaiting the Board**, **Postings this session**; "What waits on the College" (The Board, Results, Registration, Calendar, Senate, Appointment — each with **Open**); "The session by level"; "The rotation this session" (400 level up); "Fees this session" (first/second semester cleared, year registered); "Decisions confirmed most recently"; "The MBBS Coordinators" (level, holder, since; "Not appointed"); "The College's desks lately" (audit spine, 90 days). The separate `/api/v1/provost/dashboard` endpoint has **no screen** — CONFIGURED BUT UNUSED. **MBBS Coordinator dashboard — `/college/coordinator`**: the coordinator's level, cohorts, students, "What waits on you", results by subject.

> **Screenshot Required:** College dashboard — `/college/dashboard` — the tiles, "What waits on the College" and "The MBBS Coordinators" panel.

**3.8.1 College calendar.** Status: IMPLEMENTED. `/college/calendar?session=` (edit: `provost, collegesecretary, academic, registrar, dregistrar, admin, super`). Per level a table Semester / Weeks / Subjects / Starts / Ends → **Save**; **Date from the first semester** fills by the prospectus weeks; **Copy {previous}'s dates, a year on**; **Save all N**. An end before a start is refused. Results for a level open only once its last dated semester has started ("The N Level year … has not reached its final semester") — and an **undated** level is treated as reached, so date every level.

**3.8.2 Postings and logbooks.** Status: IMPLEMENTED. Postings — `/college/postings?session=&level=` (300 level up): pick a posting, tick students, Rotation group, Supervisor (College staff), Starts, Ends → **Allocate N students**; per allocation begin / complete / mark incomplete / **Withdraw** (only while ALLOCATED). Logbooks — `/college/supervision`: procedures (Observe/Perform, **Verify**), cases clerked, attendance (LECTURE/PRACTICAL/CLINICAL/TUTORIAL/TEST/OTHER), mandatory events — written by the supervisor or a desk office.

**3.8.3 Professional examinations and results.** Status: IMPLEMENTED. Professional Examinations — `/college/examinations?session=&exam=` (CPE at 200, PE1–PE4 at 300–600; subjects CA 30 / examination 70 / pass 50, clinical where set, attendance minimum 75 for CPE and PE1, 70 for PE2/PE3, none for PE4). **Open the year for a student** (matriculation number). Candidate panel: attempt (FIRST / RESIT / REPEAT / SENATE_APPEAL); per subject CA, Examination, Clinical, Attendance % → **Save the results** (barred and failed below the attendance minimum). Score Sheet — `/college/scoresheets`: **Download the score sheet** per cohort, **Upload the filled sheet** (preview with flags: not in the cohort, not fully registered, over range, attendance missing, clinical missing, barred), **Save**, **Download the marked sheet**. Examiners are the College's own departments (`COLLEGE_NOT_EXAMINER`); the MBBS Coordinator acts at their level only.

> **Warning:** The College score-sheet workbooks carry the letterhead of another university ("Moshood Abiola University of Science and Technology, Abeokuta", `ScoreSheets.tsx:18`) — a defect to be fixed before the exports are used officially.

**3.8.4 Board confirmation and appeals.** Status: IMPLEMENTED. When every subject of a candidate is resulted the rule gives a **provisional** decision (PROMOTE / GRADUATE at 600 / RESIT / REPEAT / WITHDRAW_ADVISED / WITHDRAW_REQUIRED / APPEAL at PE4). The desk may **Change the provisional decision** (only while provisional; Board minute; carry-overs GST/EPS only). On the examinations page, **Board minute** → **Confirm N decisions**: PROMOTE raises `current_level` by 100; RESIT keeps the year open as RESIT; WITHDRAW_* changes the student's status to WITHDRAWN citing the Board minute; GRADUATE sets GRADUATED, "with Honours" when every Professional carried a distinction. After a confirmed APPEAL at 600 level, **Record Senate's approval of the appeal** (Senate minute) opens the appeal attempt. The "ready for Senate" reconciliation is a read; nothing crosses to the University results chain. **No notice** reaches the student for any College decision — NOT IMPLEMENTED. The 100-level College rule (every non-GST course ≥ 50) is read-only advice; it records no withdrawal.

**3.8.5 Student Payment Report.** Status: IMPLEMENTED (V256). `/college/payments` (`financecontroller, provost, collegesecretary, bursar, registrar, dregistrar, academic, dvc, vc, super`): Academic session, Period (session or semester), Department, Programme, Level, Payment status (FULLY_PAID / PART_PAYMENT / NOT_PAID / NO_CHARGE), Search; **Excel** / **PDF** (serial CHSPAY, S/N first) for the report, the summary and by programme.

**3.8.6 Configuration the College cannot change on screen.** The examinations, subjects, assessment items, programme rule, levels, semester templates, blocks, postings, rotation groups, procedure requirements, attendance rules and mandatory events are seeded (V245/V248/V249) and read-only in the API — **NOT IMPLEMENTED** as administration; only the calendar is editable.

### 3.9 Housing

**Dashboard — `/hostel?session=`** (Accommodation desk; `housing`, `services`, `registrar`, `admin`, `super` act; bursar, dregistrar, academic, ict, audit, vc, dvc read). Window notice with state pill and, for officers, **Generate Allocation** (hidden once drawn or when MANUAL; disabled with no free bed or nobody approved) and **Lapse expired holds**; twelve tiles (Total beds, Occupied, Reserved, Available, Under maintenance, Students accommodated, Applications, Allocated, Waitlisted, Checked out, Pending clearance, Open maintenance), "Waiting at this desk" (applications to review, students to check in, transfer requests, checkout requests, clearances in progress, maintenance open), charts, and "Occupancy by hostel, in figures" with **Excel / PDF** (serial HST).

> **Screenshot Required:** Accommodation desk — `/hostel` — the window notice with Generate Allocation, the twelve tiles and "Waiting at this desk".

**The lifecycle desk, in order.** Status: IMPLEMENTED (V261; end-to-end tested).

1. **Inventory and window** (§2.15); open the window.
2. **Applications & Waitlist — `/hostel/applications`**: filters by standing, faculty, department, programme, level, search; per row **Approve**, **Reject** (reason), **Correction** (reason; the student withdraws and applies again), **Withdraw**, **History**, **Allocate** (a named free bed with a reason — "Every check the allocation run makes is made here"); bulk **Approve N / Waitlist N / Reject N**; **Download Excel / PDF** (17 columns). Review is needed only when the window says so.
3. **Generate the allocation** (dashboard): the preview says how many are eligible, seated and waitlisted; a BALLOT needs a **Published seed** of at least six characters; priority categories go first, then the method's order; a bed is picked preferring the hall, room type and block asked for; those who find no bed are UNSUCCESSFUL with a draw position. A draw runs once per session; late applicants are seated by hand.
4. **Holds**: a fee > 0 makes a HELD allocation with `held_until` = allocated + hold hours; the student generates the payment reference and pays; the Bursary or gateway confirms and the bed is CONFIRMED. The hourly clock (or **Lapse expired holds**) lapses unpaid holds and offers the bed to the next name.
5. **Occupancy & Check-in — `/hostel/occupancy`**: Beds board, Students, To check in, Checkout requested; **Excel / PDF**. Open an allocation (`/hostel/allocations/{id}`): **Check in** (Condition Good/Fair/Damaged, Remarks — refused on a hold or before the student accepts under the rules), **Transfer** (free bed, reason), **Cancel** (reason; not once checked in), **Raise a damage charge** (Asset, Damage, repair/replacement cost, Charge to the student — above zero becomes a payment reference on the student's fees page), **Checkout inspection** (condition, cleanliness, keys and access card returned, damages, remarks — opens the clearance).
6. **Checkout & Clearance — `/hostel/clearance`**: tabs Clearances, Checkout requests (**Inspect**), Transfer requests (**Decide**: bed to move to, or reason), Maintenance (**Update**: Raised/Assigned/Fixed/Closed, priority, assigned to, note). On the allocation page decide each of the nine requirements **Clear / Hold / Waive / N/A** (remarks required for Hold and Waive; settling a charge marks its item), **Complete clearance** when nothing is PENDING — CLEARED ends the stay and writes the HOSTEL unit of the convocation clearance; NOT_CLEARED writes a HELD item naming what is outstanding and may be **Reopen**ed later. **Excel / PDF** per tab.
7. **Student accommodation history — `/hostel/students/{id}`** and the write-once trail on every allocation.

Every turn emails and texts the student, and the desk (every holder of `housing` or `services`) is emailed on applications to review, fee confirmations, declines, transfer and checkout requests and maintenance.

> **Note:** The porter's verification page `/verify/hostel/{ref}?c=…` (V359) shows the record only with the check code the letter's QR carries; the reference alone names no one. A letter printed before V359 has no code: the student prints it again from the portal (Hostel → Allocation letter).

### 3.10 Documents office

The V262 digital-documents system is worked by the Registry and Exams and Records officers. Guards: readers `academic, registrar, dregistrar, records, dvc, vc, bursar, ict, admin, super, audit`; OFFICE (start, generate, QC, cancel, complete, deliveries, resend, clear flag) `academic, registrar, dregistrar, records`; SIGNERS (release, reissue, issue certificates) `registrar, dregistrar, academic`; REVOKERS `registrar, vc`; CONFIG `registrar, dregistrar, academic, super`.

**Dashboard — Documents Office `/credentials/documents`.** Tiles, each a filtered link: New requests (paid, not started), Payment pending (₦ outstanding), Held at clearance, Processing, Quality check, Awaiting release, Ready for delivery, Delivered, Breaching SLA, Certificates issued (N graduates awaiting), Transcripts issued, Revoked · reissued · flagged. Charts: Requests by stage; Verification and downloads in 30 days ("suspected forgeries" = codes checked three or more times that were never issued); Revenue by document kind; Processing (average days payment → release). Panels **Graduates awaiting a digital certificate** and **Documents flagged after the record changed**.

> **Screenshot Required:** Documents office — `/credentials/documents` — the twelve tiles, the charts and the "Graduates awaiting a digital certificate" panel with Issue buttons.

**3.10.1 The request pipeline.** Status: IMPLEMENTED. Document requests — `/credentials/documents/requests` (filters Stage, Document, Payment, Delivery, Faculty, Department, Programme, Search; **Excel / PDF** "Document Requests", 16 columns) → **Process / Check / Release / Deliver / Open** → the request page `/credentials/documents/requests/{id}`:

| Stage | Act | Rule |
|---|---|---|
| AWAITING_PAYMENT | (wait) | Payment confirmation stamps the SLA due date; nothing starts before `paid_at` |
| READY / HELD_AT_CLEARANCE / CORRECTION | **Validate the record** | Findings: ERROR — no matric number, programme not on the list, EXPELLED/RUSTICATED, no published result, certificate not GRADUATED / no Senate award / convocation clearance incomplete, transcript clearance incomplete; WARNING — unpublished registered courses, not yet graduated, award not approved. Held at clearance until the unit clears the student |
| PROCESSING (validation ok) | **Generate the document** | Builds the statement from the authoritative record, numbers it `PREFIX/YYYY/NNNNNN` vN, hashes it |
| GENERATED | **Quality check** — Approve / Request correction / Reject (note) | Correction regenerates as a new version |
| VERIFIED | **Authorise and release** (signers) | **The officer who produced the document may not release it** — the button is disabled for the producer. Opens the deliveries: the student's token (50 uses, 30 days), a recipient email link (10 uses, 30 days), a courier record |
| RELEASED | **Update** a physical delivery (state, courier, tracking), **Resend link** for an email delivery | Every delivery DELIVERED (or the student's token spent) → DELIVERED |
| RELEASED / DELIVERED | **Mark completed** | |
| AWAITING_PAYMENT / READY / HELD | **Cancel** | Also the student's right |

The student is emailed and texted at each turn; the desk is emailed for a free non-self-service request and on a delivery failure. Free self-service kinds (mini-transcript, statement of record) are generated and released at once without the desk.

**3.10.2 Degree certificates — single, bulk, revoke, reissue.** Status: IMPLEMENTED. On the office dashboard, "Graduates awaiting a digital certificate" lists graduated, Senate-approved students with no active certificate; **Issue** (signers; cleared only) or tick and **Issue N certificate(s)** — the run is all-or-nothing ("One that fails the checks stops the run"). Gates: GRADUATED, Senate-approved award, convocation clearance complete; "an active degree certificate already stands; revoke or reissue it". The PDF follows the University's own certificate layout with a QR and the verification code. Revoke (Registrar/VC, minute) and Reissue (signers, reason) are on the register (§3.1.6). A published result or an award change after issue **flags** the document ("A result of the student changed after issue"); **Review** then **Clear the flag** or reissue.

**3.10.3 Register and verification log.** Issued documents — `/credentials/documents/register`: tabs **Documents** (kind, number, version, flagged pill, holder, status Valid/Revoked/Replaced, code, downloads and verifications; **PDF** per document, logged as an office download; **Excel / PDF** "Issued Documents") and **Verification log** (When, Key, Result, Document, Holder, Source IP; PDF "Document Verifications"). Public verification is at `/verify/document/{key}` (code or number; 40 lookups per 15 minutes per IP; every lookup logged; answers VALID / REVOKED / REPLACED / NOT FOUND / INVALID with the policy's public fields only).

**3.10.4 Policies and templates.** §2.14.

**3.10.5 The legacy transcript queue.** §3.3.6 — kept beside the pipeline; its produce is generation and verification in one act, so its release still follows.

**3.10.6 The printed certificate register and stationery.** Status: IMPLEMENTED. Certificates — `/credentials/certificates` (academic, records, registrar): **Print a certificate** (Graduand from the awaiting list, Stationery batch — the next unused serial is taken) → `MOAUM/C/YY/NNNNN` PRINTED; **Collected**, **Hold** (reason), **Reissue** (signers; "carries the affidavit and police report reference"); **+ New batch** (Batch, Received on, First serial, Last serial), **Spoiled one**. The stationery "return" endpoint has no button; the certificate REVOKED status is never set.

**3.10.7 Identity cards.** Status: IMPLEMENTED (issue and report lost) — `/credentials/idcards` (issuers `library`, `security`, `super`): "Waiting for a card" (matriculated students with no live card; released by the ID_CARD clearance rule — at the first instalment under the recommended scheme) → **Issue the card / Issue a replacement** (`MOAUM/ID/YY/NNNNN`, valid four years); **Report lost**. There is no printing, no collection record and **no card verification** ("Verify a Card" is a menu item without a page). The staff card (V439, V698) is issued and printed by the Security Unit, one card in force per member of staff, valid while its holder is in service (V765: no end date — the cards in force on 15 November 2026 lost theirs); it ends when replaced or reported lost, and the check address answers "carried by someone who has left the University" once its holder is deactivated on the portal or out of service in HR (every employment ended, from the exit's effective date — V768; the Identity Completion report and the blood-group confirmation read service the same way).

### 3.11 ICT Directorate

The Director of ICT (`ict`) and ICT Support Agents (`ictagent`) work two things: the help desk, and the platform itself. `ict` also holds Portal Management — Session & Semester Setup (§2.4), Payment & Registration Windows, Admission Status Checking (§3.11.9) and Examination Sessions (§3.3.1) — the structure uploads (§2.5–2.6), the People console (§2.3), gateway keys (§2.9), mail and SMS (§2.10), Post-UTME check-in (DOOR), the migration desk with its confirmed uploads (§3.11.5) and Course Registration Correction (§3.11.10).

**Dashboard — `/` (PlatformDashboard for `ict` and `super`).** Student statistics; course-structure upload coverage (tiles and two panels from `/catalogue/upload-coverage`); "People and access" (people on record, with a sign-in, live grants, grants ending within 30 days; **+ New person**, **+ Grant an office**, **Open the people console**); tiles **The service** (up/down, commit), **The database** (reachable, migrations applied, latest), **2025/2026 admission settings** (a hard-coded label from the prototype health check), **Acting as**; "What is actually true" (Service, Started, Latest migration, Actor, Acting office, Offices held, `API_URL`); "The outbox" (email/SMS provider wired?, waiting / sent / failed / sent in the last day, the recent 50); "Danger zone — reset uploaded data"; a closing note "How attribution works".

> **Screenshot Required:** Platform dashboard — `/` (acting as Director of ICT) — "What is actually true", the outbox panel and the Danger zone.

**3.11.1 The help desk queue.** Status: IMPLEMENTED (V251; email only; end-to-end tested). ICT Support Desk — `/helpdesk` (agents `ictagent, ict, admin, super`).

KPI tiles: **Total tickets**; **New** (SUBMITTED); **Opened**; **In progress** (+ reopened); **Unassigned**; **High priority**; **Overdue** ("N past first response · N escalated" — against the SLA hours by priority); **Average resolution** ("First response … · N% within SLA"). "With you" (the agent's own, by due); filter bar (Search — number, subject, name, matric/staff number, email, payment reference; Status; Category; Priority; Agent; Raised from/to); the queue sorted by Updated / Raised / Priority / Status / Due / Number; **Take** (self-assign an unassigned ticket) and **Open**; "Lately on the desk"; Director-only "Agent workload" and "Tickets by category".

> **Screenshot Required:** ICT Support Desk — `/helpdesk` — the KPI tiles, the filter bar and the queue with Take / Open.

**Working a ticket — `/helpdesk/tickets/{id}`.** Opening the page **opens** a SUBMITTED ticket (OPENED; the requester is emailed).

| Act | Rule / effect |
|---|---|
| **Accept the Ticket / Take It Over**, **Assign to an Agent / Reassign** (agent, note) | Only a holder of `ictagent`/`ict`/`admin`/`super` can be assigned ("only an ICT Support Agent or the Director of ICT takes a ticket"); the agent is emailed; refused on a CLOSED ticket |
| **Start Work** | OPENED / REOPENED → IN_PROGRESS; sets the first-response time |
| **Escalate** (to another agent, director first; reason ≥ 5) | Records a person; does not change the assignment; the person is emailed |
| Priority select | Low / Normal / High / Urgent (the category's suggestion at submission) |
| **Internal Note** / **Update to the Requester** | Notes are seen by the desk only; updates are emailed to the requester and shown on their ticket; attachments may be marked internal (PDF/JPEG/PNG ≤ 5 MB, sniffed; ≤ 10 per ticket) |
| **Resolve** (summary ≥ 5, details ≥ 20) | IN_PROGRESS → RESOLVED ("a ticket is resolved from in progress" — start work first); the requester is emailed and may **Confirm Resolution** or **Reopen** |
| **Close as Resolved** | RESOLVED → CLOSED, reason "Closed by the desk after the resolution" |
| **Close on a Reason** (≥ 5) | Any non-closed status → CLOSED |
| **Reopen** (reason ≥ 5) | RESOLVED or CLOSED → REOPENED; the assigned agent (else every agent) is emailed |

The ticket history is written once. The auto-closer closes RESOLVED tickets after the configured quiet spell (off by default). A requester may hold at most ten open tickets. Satisfaction rating is **NOT IMPLEMENTED** — the requester's confirm-or-reopen is the only signal.

**Reports — `/helpdesk/reports`.** Filters (Raised from/to, Category, Priority, Agent, Faculty, Department); tiles Tickets, Overdue, Average first response, Average resolution (% within SLA); monthly volume (raised vs resolved, 12 months); breakdowns by status, category, priority, requester kind, faculty, department; "Tickets by agent"; "The SLA in force". **Download the Report** is a plain **CSV** (not the branded Excel).

**Public tracking — `/track`.** Ticket number + the email the ticket was raised with; throttled to 12 lookups per 15 minutes per IP and per email; shows standing and non-internal history, no names.

**3.11.2 Platform status, migrations, readiness.** `GET /api/v1/platform/status` (public: service, commit, started at, database reachable, migrations applied, latest migration) feeds the dashboard tiles. Data Migration — `/migrations` (guard `ict, admin, super`; menu: super): tiles Migrations applied / Latest / Running commit / Started; the ledger `public.schema_migration` (filename, applied, by, checksum). Its second note says a legacy data migration "is not shown here because none has been run" — the legacy console is **PLACEHOLDER**. Go-Live Readiness — §2.20.

**3.11.3 Sessions.** There is **no screen** to list or end sessions. The API offers a person their own sessions (`GET /api/v1/auth/sessions`, `POST …/{id}/end`) with no page — PARTIALLY IMPLEMENTED; ending another person's session is NOT IMPLEMENTED. The practical control is the **session floor**: every restart of the API refuses every earlier session ("The portal was updated. Sign in again."). Sign-in defence figures are on `/security` (§3.12.4).

**3.11.4 Mail, SMS and the outbox.** §2.10–2.11. Failed notices are requeued from `/notices`; a stuck outbox is diagnosed in §8.

**3.11.5 Structure uploads and legacy migration.** §2.5–2.6; Migrate from Old Portal — `/records/migration` (ict, records).

Since V771 (15 November 2026) the old portal's course registration and past results are recorded as the student took each course
(`docs/past-results-upload.md`). Only the Directorate of ICT's offices (ict, super, a Database Operator granted over the University)
correct what is already on record from a file; another migrating office's file adds only what is missing.

```text
Academic
 → Migrate from Old Portal   (/records/migration)          2 · Course registration, 3 · Past results
 → Old Portal Uploads        (/records/migration/uploads)  every confirmed upload and its report
```

1. **Download template** and fill it from the old portal's export. Course registration: Matriculation Number, Course Code,
   **Course Title**, **Credit Units**, **Category**, Level, Session, Semester; Past results adds CA, Exam, Total, Outcome. Credit
   units come only from a Credit Units (or CU) column: the old portal's own Units column is a status code (1 GST, 2 core, 3
   elective, 0 carry-over), and a file that carries it without credit units is stopped. Category is Core, Elective, GST or
   Carry-over (2, 3, 1, 0 are read too). A row missing its title, credit units or category is refused and listed; nothing is taken
   from today's catalogue.
2. **Upload** the file. It is checked against the record first and nothing is written. Read **Before this file goes up**: what
   will be added, corrected or left as on record; the courses as the file has them against today's catalogue; the students whose
   CGPA changes; and the Senate-approved graduates in the file. Rows to look at say what to do. A code shared by more than one
   course is identified by its title, and a code whose title is new to its course is listed.
3. **Upload it**, give the reason (ten characters or more) and, where listed, tick **I have checked these titles**. The upload
   opens as `PRU-YYYY-NNNNN`, every batch loads under it, and it closes COMPLETE. After a failed batch, **Resume** carries on under
   the same upload; **Stop here and close the upload** closes it INCOMPLETE, and what loaded stands.
4. **Open the upload's report** (Old Portal Uploads). It holds every change with what was there before, each student's CGPA and
   units counted before and after, and the Senate-approved graduates, whose approved CGPA and class of degree stay as approved, for
   the Registry (§3.1.10). Export the changes to Excel.

A re-upload never puts the file's course over a result entered on the portal (`UNITS_ON_PORTAL`), over units a Senate amendment
set (`UNITS_BY_AMENDMENT`), or back onto a registration a course was taken off (`REMOVED_ON_RECORD`, `REMOVAL_PENDING`). The
catalogue is never changed by an upload.

**3.11.6 Data reset and demo removal.** Status: IMPLEMENTED (single officer, typed word, reason). On the platform dashboard, "Danger zone — reset uploaded data" (`super`, `ict`): **Remove demo courses only…** and **Remove demo data only…** (type `REMOVE DEMO`), **Reset ALL uploaded data…** (type `RESET` and a reason). `platform.reset_operational_data` attributes every deletion to the actor; there is no second approver and no undo.

**3.11.7 Release, Disaster Recovery and Cloud pages — their true status.**

| Page | URL | Status |
|---|---|---|
| Release Pipeline | `/release` | **PLACEHOLDER** — static text; "does not surface its own live build or deploy status"; calls only `/iam/me`. CI (`.github/workflows/ci.yml`) and Railway's "Wait for CI" are the real pipeline (*03 Technical Documentation*) |
| Disaster Recovery / Backups & Recovery | `/disaster-recovery` | Drill log **IMPLEMENTED** (§6.8); the "Recovery objectives" table (RPO ≤ 15 min, RTO ≤ 4 h, nightly restore verification, daily off-site replication, two drills a year) is **typed in the page, not measured**; backup telemetry NOT IMPLEMENTED — the page says so |
| Cloud Readiness | `/cloud` | **PLACEHOLDER** — static notes, "not wired to live … telemetry" |
| `/ethics` | (no menu) | **PLACEHOLDER** — two static panels |

**3.11.8 Security Posture — `/security`** (ict, admin, super, vc; API also audit, deputyaudit, security, registrar, dregistrar, dvc). Tiles Audit entries (with shard count), Unattached tables, Failed sign-ins 7 days, Last audit entry; "Sign-in defence" (staff events only); "Accounts drawing failed attempts". The panel text "verified nightly across every shard… A nightly job recomputes the chain" is **not true** — no such job exists (§6.5).

**3.11.9 Admission Status Checking.** Status: IMPLEMENTED (V295). Screen: Admission Status Checking — `/ict/admission-checking?session=YYYY/YYYY` (menu: the Director of ICT's Portal Management; also under Admissions for the Academic Office, the Registrar and the System Administrator, who read it). Every applicant of a session whose Post-UTME application is valid — the application fee confirmed and the application submitted (an imported applicant carries both), or the decision on it released by the University before it was complete (V806: an applicant admitted from JAMB's list or on the desk, whose application fee or form is still to come) — may pay the **admission checking fee** and check their admission status while checking is open, whether admitted, not admitted or not yet decided: the admission decision is the output of a check, never its condition. The window is the third on V288's architecture (`ADMISSION_STATUS_CHECKING`), for the whole admission exercise of a session — no semester and no late period (`WINDOW_CHECKING_SESSION`) — and is **closed until the Director first opens it**. Open, close, reopen, schedule, extend, shorten and edit it with a reason (required to close, reopen or shorten); each act supersedes the rule before it, is kept in the history with the Director, the reason and the dates, and — on opening, reopening, extending and closing — is told to the session's valid applicants who are not already on their way to acceptance (email and SMS). Only `ict` acts (`POST /api/v1/portal-windows/ADMISSION_STATUS_CHECKING`); `ict, academic, registrar, dregistrar, admin, super` read.

```text
Portal Management
 → Admission Status Checking   (/ict/admission-checking)
```

- **The fee** is the Bursary's (Fee Setup → Applicant · Post-UTME fees → Admission checking fee, §2.8.5). It is paid once for the exercise, on the existing reference, gateway and receipt (`MOAUM-CHK-…`): a reference still open is returned rather than a second one issued; a second payment is refused (`ADMISSION_CHECKING_PAID`); a payment that fails or is not confirmed does not count; the gateway refuses to take a checking fee while checking is closed or once it is paid (`ADMISSION_CHECKING_NOT_PAYABLE`), though a payment confirmed at the bank still stands. Checking again later — pending today, decided tomorrow — costs nothing.
- **The refusals** the applicant (and the API) meets: `ADMISSION_CHECKING_NOT_ELIGIBLE` (no valid application: neither paid for and submitted nor decided), `ADMISSION_CHECKING_CLOSED`, `ADMISSION_CHECKING_FEE_UNPAID`; before an offer is checked and read, the acceptance fee, the undertaking and the decline are refused alike (`ADMISSION_STATUS_NOT_CHECKED`), so no refusal says whether there is an offer, and nothing the applicant reads (status, tracker, documents, offer state) shows the decision.
- **The status** comes from the released decision as before — Admitted (congratulated by email and SMS on the first reading, then the acceptance workflow), Waiting list, Not admitted, or Pending (no decision released yet). Every check is kept in `admissions.status_check` with the result it returned. An applicant who has read an offer and started the acceptance continues whatever the window.
- **The page**: tiles Status, Checking fee, Eligible applicants, Paid, Checked, Admitted (with not admitted, waiting and pending), Revenue and Last act; the window card with **Open now / Close now / Reopen now**, **Schedule**, **Extend**, **Shorten**, **Edit window** (a closing asks "Are you sure you want to close admission status checking for …?"); the **Report** — every application of the session with its applicant, programme, faculty and department, checking fee (PAID / NOT PAID / NOT ELIGIBLE), paid on and reference, checks and last checked, and the authoritative admission status — filtered by faculty, department, programme, gender, payment status, admission status, checked or not and a date range (paid or checked), exported to Excel or PDF; and the **History** (exported to Excel). The confirmed checking fees are also in Financial Analytics (the CHECKING kind) with every other payment.

**3.11.10 Course Registration Correction.** Status: IMPLEMENTED (V772, 15 November 2026; `docs/course-registration-correction.md`). The Director of ICT takes one student's wrongly counted course off one registration, with a reason: an elective the student never chose, registered by an old-portal upload, say. The course, the curriculum and every other student's registration are untouched. Only `ict` and `super` take a course off, cancel or undo; the database checks the acting office again (`RCR_OFFICE`).

```text
Academic
 → Course Registration Correction   (/registration/corrections)
```

1. **Find the student** by matriculation number; choose the **session and semester** from their registrations.
2. Read the registration's courses: each with the code as taken, its units, status, category (electives marked), **how it came**
   (chosen by the student, added by an office, late registration by the Registry, old portal upload, carry-over the results state,
   deferred course, or not recorded — read from the record), its result and any removal.
3. **Remove** a counted course. The confirmation shows the student, programme, level, session, semester, course code, title and
   units, the registration status, how it came and the result. Tick the same course on the student's other registrations to take
   it off under the same reason (a carry-over its result gave rise to). Give the reason: ten characters or more.
4. **Take it off** (no result): withdrawn at once (APPLIED). **Ask the Registry** (a result of any kind, F or ABS included): held
   (PENDING), still counting, until the Registrar or the Deputy Registrar confirms or declines it (§3.1.10). Two classes of one
   course both marked are decided on Duplicate Results instead (`RCR_USE_DUPLICATES`).
5. **Undo** on *Corrections of this student*: cancels a held removal (CANCELLED) or puts an applied one back as it stood (UNDONE).

**A paid Summer Semester course (V779).** It is a counted course like any other, with two differences. Taken off **without a result**, the removal is applied at once and the Summer selection is **flagged `ENTRY_REMOVED`** for the Academic Office, which decides it (Not outstanding or Reject adopts the removal and makes the Summer credit), so a paid course is never dropped silently. An undo of that removal does not clear the flag by itself: the next **Reconcile with results** (on the Summer desk, or the student's own Summer page) finds the entry live again and clears it, and until then the Summer's examination gate counts the course. A removal that a Summer decision made, or adopted, **cannot be undone or cancelled** (`SUMMER_REMOVAL_HELD`) by the Director; the portal itself lets go of a Summer decision's removal, and the entry returns, when the student has chosen the course again in the Summer and paid it (V807). A course the Director removed and the Office then decided against is reopened by the Academic Office (V808): the removal stays until the student has chosen the course again and paid it, and the portal then marks it UNDONE, which the Director sees on Course Registration Correction as put back. **With a result**, the Academic Office's decision on the paid course is refused (`SUMMER_HAS_RESULT`) until the Director has asked for the removal and the Registry has confirmed it; the Office then records its decision on the withdrawn entry and the selection takes that removal's reference.
   Nothing else puts the course back, except that a Summer decision's removal of a paid Summer course is marked UNDONE by the portal when the student chooses the course again and pays it (V807), and so is the Director's own removal that a Summer decision adopted, once the Academic Office has reopened the course (V808). A student's save and an old-portal upload are refused (`RCR_REMOVED`, `REMOVED_ON_RECORD`).

A course taken off no longer counts on the transcript, the CGPA, the broadsheet, the GST/EPS fee lists or the result monitor's
exceptions; the mark stays on its sheet as history. Issued transcripts and statements are flagged for review when the class was
examined, and the student's change history on Student Edit lists every removal. For a Senate-approved graduate the approved CGPA
and class of degree stay.

**3.11.11 Transfer carry-over clearance: investigate, re-check, ask (V789).** Status: IMPLEMENTED (`docs/transfer-carry-over-clearance.md`). The owner's word: the Director of ICT investigates a case where the portal wrongly kept a student's former-department carry-overs after a transfer for academic underperformance, without authority to alter results or override academic approvals.

```text
Students
 → Transfer carry-over clearance   (/transfer-clearance)
```

- **Read** every transfer and its courses, flags and history (*Needs review* shows what is missing: the ground, the step-down, a course for review).
- **Re-check now** (the whole desk) or **Re-check this student** (one transfer): a dry run first, then **Apply**. It lists completed transfers not yet on the desk and adds the courses found since (a late result, a course the old portal's upload brought) to the clearances officers have already recorded. It records no ground and decides nothing.
- **Ask** an officer, with a reason of ten characters or more: *Ask for a correction* on a course (clear it, including a course the student owes that the rule did not find; or restore it), *Ask for a revocation*, or *Ask an officer to look again*. Each request has a reference `TCR-YYYY-NNNNN`, waits on the desk's panel *Corrections asked for* for the Academic Office or the Registry, and may be withdrawn by you while it waits. The same request is not asked twice (`TCL_REQUEST_OPEN`).
- **Not yours** (`TCL_OFFICE`, 403): recording the ground, clearing or restoring a course, revoking, carrying forward, deciding a request. A transfer you prepare (a swap, a bulk transfer) is made as before, but its ground is not recorded: the form does not show the section, and a bulk file's Transfer Ground column is ignored (`"clearance": {"skipped": "TCL_OFFICE"}`).

The hourly re-check (`TransferClearanceWatch`, §5) runs the same re-check as the system.

**3.11.12 Carry-over reconciliation: read, and the re-check queue (V791).** Status: IMPLEMENTED (`docs/passed-carry-over.md`). The Director of ICT reads **Carry-over reconciliation** `/carry-over-reconciliation` — the preview in both modes, the batches and their rows, the CSV — and prepares or applies nothing (`CRC_OFFICE`, 403). When a student reports a passed course still shown as a carry-over: open the preview for that student. A row there is the Academic Office's to apply; a course in *Review* names what is missing (a result to upload, a duplicate to resolve, two codes the University must judge, a mark to explain); nothing on the student's results is changed from this desk. A carry-over reading *Not owed now* (no pass on record) is refused by every drop; if it should not be on the registration, the Director of ICT takes it off on **Course Registration Correction** (§3.11.10, V772). On the student's profile ICT Support sees each carry-over's state and has **Drop** for one not required whose class holds no mark (`support_drop_checks` judges it as for any course); it has none for a course of a Summer registration ("Decided on the Summer Semester desk": the drop refuses it, override or not) or for a carry-over of a semester's record (passed or cleared after a sitting the student owed it at: refused, override or not). The re-check queue (`registration.carryover_recheck`) is drained every 60 seconds by `CarryOverRecheckWatch` (§5), 200 students a call: it takes a passed carry-over off a draft or a returned registration on its own, and only that; one re-check runs at a time, and never while a reconciliation is being applied (a call made meanwhile answers *busy* and runs at the next tick); once an hour (and at its first run) the sweep queues every student holding a results-placed carry-over on a draft first, the backstop for a draft saved while a result was being written. A submit pressed on the student's profile, or on the Student edit page, that meets a passing clash is run again by itself (`DeadlockRetry`).

### 3.12 Super Administrator and System Administrator

`super` shares the Platform dashboard with `ict`; `admin` has its own home, the **Administrator Dashboard** — `/admin` (the institutional read model with a Scope row — The University / each faculty — re-cutting tiles Students, Result sets past Senate, Collected this session, Fees outstanding; the "Academic pipeline" donut with links Chase the chain / To Senate / Unraised sheets; the "Money" table; "By faculty" bars), plus Go-Live Readiness and the Institutional Overview.

> **Screenshot Required:** Administrator dashboard — `/admin` — the Scope row, the tiles and the Academic pipeline donut.

**3.12.1 Accounts and offices.** Users & Roles — `/people` (§2.3). `admin` and `super` are grantors and credential setters; ICT holds the two bulk loaders. **There is no two-person rule on grants** (§1.5).

**3.12.2 Sessions and the calendar.** Session & Semester Setup — `/calendar` is the Director of ICT's, under Portal Management (§2.4); the Super Administrator may still make a planned session current there, by its URL. For sign-in sessions see §3.11.3.

**3.12.3 Audit trail.** Audit Log — `/audit` (§6.2). `super`, `admin`, `ict`, `vc`, `audit`, `deputyaudit` may read it; the Registrar's menu item is refused by the guard.

**3.12.4 Security page — claims that are not true.** On `/security`: the audit chain is **not** verified nightly (only `db/check.sql` calls `audit.verify_chain`); "Unattached tables > 0" on a developer database is integration-test residue in `public`, and should be 0 on production. On `/audit`: the closing note claims refused database writes are on the trail — they are not (a refused write is rolled back with its audit row; only explicit `REFUS…` actions and failed sign-ins appear). On `/api-keys`: "rate-limited" and "scoped" are stored, not enforced. On `/disaster-recovery`: the objectives are typed text.

**3.12.5 API keys.** §2.18. **3.12.6 Notification Channels.** `/notices` (§2.11). **3.12.7 Data Migration.** `/migrations` (§3.11.2). **3.12.8 Backups & Recovery.** `/disaster-recovery` (§6.8). **3.12.9 Governance.** `/governance` (§2.19). **3.12.10 Help desk.** The System Administrator is an agent and a Director for settings (§3.11.1, §2.16).

**3.12.11 Where `admin` differs from `super`.** `admin` is on more menus (39 items against 30) but on fewer guards: it reads rather than acts in course registration, matriculation, results, documents, transfers, the CBT bank and clearance, and is not a calendar writer, not a hostel actor beyond the write guard it does hold, and not in the structure `UPLOADERS`. Consult the per-office summary in *04 Role and Permission Matrix* before assuming an act is available.

### 3.13 Vice-Chancellor and Deputy Vice-Chancellor (oversight)

**Institutional Overview — `/overview?session=&sem=`** (VC home; also admin, dvc, registrar): the statistics panel; tiles Students on the register (ACTIVE), Result sets expected, Past Senate (%), Never submitted; Returns overdue / due within 30 days; donuts "Where the n result sets stand" and "Students by level"; "Results by faculty" (with the faculty furthest behind named); "The semester week by week"; "Students by faculty"; the grade spread A–F with a note when F ≥ 15%. KPI definitions: results per faculty over MAIN-kind examination sessions — expected = sheets, submitted = stage ≠ ENTRY, approved = PUBLISHED; grades = latest score per (sheet, student) on PUBLISHED sheets, banded at 70/60/50/45/40 after the grace mark.

**What the VC acts on.** Senate Business — `/results/approvals` (read; the minute is the Registrar's); Graduation (read); Audit Trail, Data Governance (read), Security Posture; Budget (read); revoking a digital document (with the Registrar); HR movement approvals (`vc`, `dvc`); transfers (`dvc` in the legacy Senate path only — no screen). The DVC additionally reads the Senate Schedule, Result Pipeline and Broadsheets, and Deferments are on the DVC's list since V264: the DVC gives the final approval of forwarded applications with a comment (`/deferments`, tiles Pending approval · Approved · Rejected · Returned · Total received). Neither office can keep or file a return except through the snapshot readers' guard, which both hold.

> **Screenshot Required:** Institutional overview — `/overview` — the tiles and the "Where the result sets stand" and "Results by faculty" panels.

### 3.14 Linkages & Partnerships and the Legal Officer

**Collaboration & partnerships — `/partnerships`** (V658; home of `linkages`, "Director, Linkages & Partnerships", and of `legal`, "University Legal Officer"; on the menus of the VC, DVC, Deans, Heads of Department, Registrar, Deputy Registrar, Bursar, PG School, ICT, Student Affairs, Academic Office, Internal Audit, Deputy Audit and Super Administrator). Organisations propose a collaboration on the public form `/partnerships/collaboration` (linked from the sign-in page; no account), receive a reference `PTN/YYYY/NNNNNN` and a private status link, and answer requests there.

- **Linkages office:** screens, routes (desks and routing rules in Settings), assigns an owner, asks reviewers (a Dean for a faculty, a Head for a department, the Registrar, Bursar, DVC, PG School, ICT, Student Affairs, Academic Office), requests information, runs due diligence, submits for approval, prepares agreements, records activities and outcomes, closes; runs the report (Excel of ten sheets, PDF) and the settings (form open, response times in working days, text and file limits, drafts kept, expiry alert window, contact).
- **Vice-Chancellor (DVC for the VC):** approves or declines a proposal pending approval, and approves an agreement after legal review.
- **Legal Officer:** sees the proposals it is asked to review (added on due diligence and on an agreement), marks due-diligence checks, clears or returns an agreement at legal review.
- **Reviewing offices:** see only what they are asked to review, within their faculty or department, and give a recommendation with a comment.
- **Audit:** reads every proposal and the reports.

Refusals the desk shows: `PTN_OWNER_REQUIRED` (accept needs an owner), `PTN_DD_OPEN` / `PTN_DD_REQUIRED` (approval held by pending or missing due diligence), `PTN_AGREEMENT_DOCUMENT` (execute needs the signed copy), `PTN_NOT_PERMITTED` (an office outside its grant or reach), `PTN_REASON` (a decline, close or legal note needs its reason). The flags on a proposal are prompts for review, never legal conclusions. Details: `docs/partnerships.md`.

> **Screenshot Required:** Collaboration & partnerships — `/partnerships` — the dashboard tiles; a proposal's page with its actions and the Due diligence tab.

---

## 4. Periodic administration

### 4.1 New session setup checklist

| # | Act | Screen | Office | Notes |
|---|---|---|---|---|
| 1 | Create the session (Opens, Closes, Semesters) as PLANNED | `/calendar` | ict | No overlap with any session, including test residue |
| 2 | Record the Senate minute and make it CURRENT | `/calendar` → Edit → State Current, or the transition | ict / registrar / dregistrar / super | Closes the previous CURRENT in the same transaction |
| 3 | Create the semesters with windows; open the first | `/calendar` → + New semester | ict | Registration opens/closes, late registration closes, examinations, sheets due |
| 4 | Roll the register into the new session | `/calendar` → Roll into <session> | ict | Promotes continuing students one level; idempotent |
| 5 | Enrol all into the session | `/calendar` → Enrol all | ict | Creates `people.enrolment` rows the degree audit and finalist lists depend on |
| 6 | State the fee schedule (or upload the approved structure); confirm the clearance scheme is still in force | `/finance/fees` | bursar / super | "No charge is stated" blocks every payment |
| 7 | State applicant, PG and hostel fees for the session | `/finance/fees`, `/hostel/window` | bursar; housing | Defaults apply for applicant and PG fees; the hostel window must exist |
| 8 | Open course registration for semester 1 | `/catalogue/upload` → Open course registration | ict (button); others by API | Creates the offerings students register on |
| 9 | Allocate teaching (HODs) | `/allocate` | hod / dean / academic / Registry / admin / super | Needed before an examination session generates sheets |
| 10 | Admission settings for the coming intake in force; matriculation configuration checked | `/admissions/settings`, `/matriculation/config` | academic / Registry | Badges "!" on the Academic Office menu |
| 11 | PG calendar session and semesters; make current | `/admissions/postgraduate/calendar` | pgschool / pgsecretary | Every PG desk defaults to it |
| 12 | College calendar: date every level's semesters | `/college/calendar` | College desk | An undated level lets results in at any time |
| 13 | Help desk, mail, SMS, gateways still wired | `/readiness` | admin / ict | Read the gates |

### 4.2 New semester

1. `/calendar` → **Edit windows** on the semester → State **Open**; registration opens/closes; late registration closes (this date also lapses held scripts); examinations from/to; score sheets due.
2. `/catalogue/upload` → **Open course registration for a session** for the semester.
3. When examinations approach: `/examinations/sessions` → **Create an examination session** (MAIN) and **Open the session** — after allocation, so that sheets generate.
4. At the end: set the semester State **Closed** on `/calendar`. Voluntary-withdrawal counting (`registration.closed_semesters`) reads closed semesters.

### 4.3 Admission cycle

§3.2.1 in order: settings in force (CAC minute) → load cut-off → CAPS lists loaded and committed → candidate data → screening (CBT or scores) → release scores → merit lists recorded → decisions released (or JAMB's status list) → intake to the register → acceptance and clearance (applicant side) → the new students appear on the faculty lists once they register and pay.

### 4.4 Matriculation

1. Confirm the configuration: `/matriculation/config` warns "N programme(s) are set to carry a code and have none"; every series active; the Registry has given codes to any new programme.
2. Faculty Officers confirm their lists (`/matriculation/faculty/{code}`) after queries are cleared.
3. The Academic Office or the Registry runs the session (`/matriculation` → **Run matriculation for N students**); stragglers by **Issue number** later.
4. The issued numbers are on the write-once history; the students are emailed and texted; identity cards can now be issued (`/credentials/idcards`) once the ID_CARD clearance rule is met.

### 4.5 Results processing calendar

| When | Act | Screen | Who |
|---|---|---|---|
| Before examinations | Open the MAIN examination session (dates, sheets due) | `/examinations/sessions` | records / academic / Registry |
| During marking | Lecturers enter or upload marks and **Submit and attest**; held scripts for unregistered candidates | `/results/sheets/{id}` | lecturers |
| Sheets due | Read the Submission monitor; chase late sheets by other means (Remind is a placeholder) | `/examinations/sessions` | records |
| Chain | VERIFICATION (exams) → DEPT_BOARD (hod) → FACULTY_SCRUTINY (facultyexams) → FACULTY_COMPILATION (facultyofficer) → FACULTY_BOARD (dean) → RECORDS (records) → SENATE | `/results/desk`, `/results/approvals`, `/results/chain` | each desk |
| Senate | Record the minute; sets refused for BR-006 are re-recorded by another holder of the office | `/results/senate`, `/results/publish`, `/results/approvals` | registrar / dregistrar |
| After publication | Result queries answered within the 7-day window (a CORRECTED query has no mechanical correction path — a PUBLISHED sheet cannot be returned or amended); RESIT / SPECIAL sessions for candidates who failed or were absent | `/results/queries`, `/examinations/sessions` | hod / exams; records |
| Documents | Flagged transcripts reviewed when a result changes after issue | `/credentials/documents` | documents office |

### 4.6 Graduation and certificates

1. `/calendar` — the graduating session's finalists need `people.enrolment` rows (roll-over / enrol-all).
2. `/graduation` → **Run the degree audit** → review exceptions → **Send the list to Senate** with the minute (students become GRADUATED and are told).
3. Convocation clearance: each unit clears or holds on `/clearance` (BURSARY, DEPARTMENT, FACULTY, LIBRARY, HEALTH, HOSTEL, WORKS, ALUMNI); the hostel clearance writes its own HOSTEL item.
4. `/credentials/documents` → **Issue N certificate(s)** (digital, all-or-nothing) and, for paper, `/credentials/certificates` → **Print a certificate** against a stationery batch; **Collected** on hand-over.
5. Alumni register (`/alumni`) lists the Senate-approved graduands.

### 4.7 Hostel window per session

`/hostel/window` (create with the fee, hold hours, dates, method, eligibility, rules; **Save and open applications**) → review (`/hostel/applications`) → **Generate Allocation** (seed for a ballot) → holds, payments, acceptance → check-in → at the end of the stay checkout inspections, charges, clearance → **Save and close applications** was done at the draw; the next session gets a new window. Inventory changes (closed rooms, maintenance) at any time with the affected occupants transferred.

### 4.8 Statistics and the returns due register

Reports & Returns — `/reports?session=`: the **Due register** lists every return with Owner, Frequency, Last due, Next due and State (Overdue · n days after a 14-day grace; Due; Kept · not filed; Filed; On demand). Seeded schedule (`reports.catalogue`): admissions 31 Dec (registrar), enrolment 31 Dec (registrar), registration 31 Mar and 31 Aug (registrar), carryovers 31 Oct (records), staff-ratio 31 Dec (hrm), postgraduate 30 Nov (pgschool), revenue day 10 monthly (bursar), funding 31 Dec (bursar), expenditure and income-expenditure day 10 monthly (bursar); students and staff registers on demand. For each: **Run** → the branded document → **Keep a copy** (a snapshot with a verification code checkable at `/verify/report/<code>`) → **Mark as filed** (Filed with: NUC / JAMB / Council / State treasury / Senate / Management / School Board; once only) → **Email this return** (1–20 addresses; PDF and workbook attached; needs the outbox provider). Deans, Faculty Officers and HODs run and read returns cut to their scope but cannot keep a copy. No reminder is sent for a due return — NOT IMPLEMENTED; read the register. Student Statistics (`/stats`) is live and cached 60 s per scope.

### 4.9 NDPA return

The Registrar dashboard's note that the NDPA Compliance Audit Return is due on 31 March is static text; the portal holds the material for it on `/governance` (the processing register with DPIA states and the DSR log with due dates) and on `/audit`. Complete outstanding DPIAs (**Mark done**), close data-subject requests (**Start** / **Complete**), and export nothing — the governance screen has no export beyond the table's Print button.

### 4.10 The Summer Semester of a session (V779)

| # | Act | Screen | Office | Notes |
|---|---|---|---|---|
| 1 | Set the period PLANNED (or OPEN) with its window, examination and results dates, categories, programmes and levels, and a ceiling if wanted | `/summer` → Period and acts | academic / registrar / dregistrar / super | Categories: Final-year, Spillover, Authorised. A programme limit is how the College programmes are kept out |
| 2 | State and publish the fees | `/finance/summer-fees` | studentaccounts or bursar states; bursar publishes | Nothing can be selected until published |
| 3 | Identify the eligible (calls of 2,000) | `/summer` → Period and acts | as 1 | Reads every final-year and spillover student; shows the students read, left and eligible ("with results counted" is every student read) |
| 4 | Tell the eligible, set the period OPEN | `/summer` | as 1 | Tranches repeated until none remains; the mailbox's pace is the limit |
| 5 | Allocate lecturers to the Summer classes | `/allocate` (semester: Summer) | hod / dean / academic / Registry | As for any class |
| 6 | Reconcile with results, then verify | `/summer` → Verification | as 1 | Repeat the reconcile after each results upload |
| 7 | Close the registration; settle the credits of decisions | `/summer`; `/finance/summer-fees` | as 1; bursar | The examinations cannot be opened while the window is open |
| 8 | Date the examinations, tell the registered, open the examinations, release the sheets | `/summer` → Period and acts | as 1 | Refused while a paid course is unverified, unless an override is recorded |

### 4.11 Transfers for academic underperformance (V789)

| # | Act | Screen | Office | Notes |
|---|---|---|---|---|
| 1 | Once, after V789 is applied: work the transfers V789 listed | `/transfer-clearance` → Needs review | academic / registrar / dregistrar / super | Those whose record shows a step-down first; a page of ticked rows at once under one Senate minute; voluntary ones *Not for academic underperformance* |
| 2 | Each transfer as it is approved: tick *Academic underperformance* on the form | the swap, restore and IDT final-approval forms; the bulk template's Transfer Ground | as 1 | Recorded in the same act; a transfer made without it waits on the desk |
| 3 | After each old-portal results upload | `/transfer-clearance` → Re-check now | as 1, or ict | Or leave it to the hourly re-check |
| 4 | Decide the Director of ICT's requests | `/transfer-clearance` → Corrections asked for | as 1 | Never one's own |
| 5 | Old-portal movers with no transfer recorded | Restore a transfer approved on the old portal (single or bulk, with Transfer Ground, Approval Reference and Level Before Transfer) | as 1 | Owner question Q2: the old portal's list is not supplied |

### 4.12 Carry-overs no longer owed on registrations (V791)

| # | Act | Screen | Office | Notes |
|---|---|---|---|---|
| 1 | Once, after V791 is applied: reconcile the current session | `/carry-over-reconciliation` → Carry-overs on registrations → Prepare a batch | academic / registrar / dregistrar / super | A second officer applies; only `DROP_NOT_OWED` rows are acted on |
| 2 | Review by programme or department | `/carry-over-reconciliation` → Owed courses to review | as 1; ict reads | Nothing is applied from it: resolve a duplicate result, upload a result, explain a mark, or put a same-title pair to the University |
| 3 | After a large past results upload | `/carry-over-reconciliation` → Preview the session whose registrations hold the courses | as 1 | Only open semesters are acted on. Drafts need nothing: the re-check queue (and its hourly sweep) takes their passed carry-overs off |
| 4 | A paid Summer course found passed (`SUMMER_DECISION`) | the Summer Semester desk `/summer` → *Not outstanding* | academic | Never dropped by the reconciliation; the fee becomes a Summer credit. A course chosen over a pass (V799) is a `CURRENT` entry, not a carry-over, and is not listed as one; a failed re-sit of it is a later F after a pass and appears on *Owed courses to review* as `LATER_FAIL_AFTER_PASS`, to be checked and never applied |
| 5 | Give the University's data (the retakes' results, what 5 + 5 and 0 + 0 meant, whether imported 39s are graced, which same-title pairs are one course) | the past results upload; Duplicate Results; All Courses or the department's course page (*Duplicate courses*), as the review's reason names | academic, records | `docs/passed-carry-over.md` §10 and §11 |

---

## 5. Configuration guide

Every configurable item found in the audit, in one table. "Screen" means an administrative page edits it; "migration" means only ICT can change it by a new migration file; "env" means a service variable on the API (names only). Seeded values are those of V001–V263; where the audited database differs (demo issues, test residue) the seed is given.

| Item | Where | Who | Default / seeded value | Notes |
|---|---|---|---|---|
| Offices (`ref.office`) | migration | ICT | 34 rows (32 staff + applicant + student) | `verify.sql` asserts 34 |
| Units and unit spellings (`ref.unit`, `ref.unit_alias`) | migration | ICT | seeded register | Used by the non-academic staff loader; "ended, never deleted" |
| Colleges, faculties, departments, programmes (`ref.*`) | `/structure/*` | `ict` | seeded structure (12 faculties, 1 college) | Programme code `^C[0-9]{5}$`; category UNDER/POST GRADUATE; archive keeps the code |
| JAMB course aliases (`ref.jamb_alias`) | `/admissions/caps` AliasMapper | academic, registrar | seeded names | Programme's JAMB alias |
| Academic sessions | `/calendar` | ict (made current also by registrar, dregistrar, super) | none CURRENT on the audited DB | One CURRENT; minute required; no overlap |
| Semesters and windows | `/calendar` | ict | — | States NOT_YET_OPEN/OPEN/CLOSED; late-registration date drives add/drop and held-script lapse |
| Level unit limits (`policy.level_limit`) | `/calendar` | ict | 100–400 18–24; 500/600 18–24; 700 9–48; 800 6–48; 900 0–48; probation ceiling NULL | Select offers 100–600 only |
| Curriculum tracks (`policy.curriculum_track`) | migration | ICT | BMAS, CCMAS_BSU, CCMAS_MOAU | Assigned to students by trigger (`people.track_for`) |
| Grading scheme, classification bands, policy versions | migration | ICT | SEN/2015/44 bands (§2.7) | No screen; grades computed at `current_date` |
| Clearance scheme | `/finance/fees` → Put the recommended scheme in force | bursar, super | demo `BUR/DEMO/1` from 2026-09-25 | Only the recommended rule set from the screen; no overlap |
| Fee schedule lines | `/finance/fees` | bursar, super | 6 live lines (demo) | Filters level / entry mode / faculty / programme / fee group / semester / indigene / spillover |
| Fee groups and fee items (`ref.fee_group`, `ref.fee_item`) | migration | ICT | UG, PG, GST, EPS; 17 items | — |
| Home state for indigene fees (`finance.fee_setting.home_state`) | migration | ICT | Benue | — |
| Transfer processing fee (`finance.fee_setting.transfer_fee`) | `/finance/fees` | bursar, super | NULL (no default) | Transfers cannot be paid until set |
| Applicant fees (`admissions.applicant_fee`) | `/finance/fees` | academic, registrar, dregistrar, bursar, ict, admin, super | 2,000 / 300 / 25,000 / 0 when unstated | Per session |
| PG fees (`admissions.pg_fee`) | `/finance/fees` | bursar, pgsecretary, pgschool, super | 20,000 / 50,000 / 3,000 when unstated | Per session |
| Hostel window (`hostel.session_setting`) | `/hostel/window` | housing, services, registrar, admin, super | none seeded; hold 72 h; BALLOT; review off; waitlist on; refuse debt on | Rules text versioned |
| Hostel inventory (halls, blocks, rooms, beds, assets, facilities) | `/hostel/inventory` | same | none seeded | Hall kinds, room types, facility codes, clearance requirements seeded by migration only |
| Hostel hold clock (`moaum.hostel.cron`) | env/property | ICT | `0 5 * * * *` Africa/Lagos | — |
| Payment gateway keys (`finance.gateway_credential`) | `/finance/gateways` or env `MOAUM_PAYSTACK_SECRET`, `MOAUM_FLUTTERWAVE_SECRET`, `MOAUM_FLUTTERWAVE_HASH` | ict, admin, super | none | Encrypted with `MOAUM_CONFIG_KEY`; never shown |
| Quickteller billers (`finance.paydirect_biller`) | `/finance/gateways` → Pay on Quickteller | bursar, ict, admin, super | MAIN 04255101 `https://quickteller.com/bsum`; CHS 04263001 `https://quickteller.com/chsbsu`; both in use; **Send payers here off**; amount in link on | Routed by College; the link only an Interswitch page |
| Quickteller notification credentials (`finance.gateway_credential` `paydirect`) | `/finance/gateways` → Configure the keys, or env `MOAUM_PAYDIRECT_USERNAME`, `MOAUM_PAYDIRECT_PASSWORD` | ict, admin, super | none | Encrypted; without them no notification is believed |
| Sweep interval (`moaum.payments.sweep-every-ms`) | property | ICT | 600,000 ms | — |
| Chart of accounts (`finance.gl_account`) | migration | ICT | 33 accounts | GL sync is manual |
| Funding sources (`finance.funding_source`) | `/finance/sources` | bursar, admin, super | NELFUND (loan), SCHOLARSHIP (grant), SELF | — |
| Budgets per cost centre | `/finance/budget` | bursar, super | none | Cost centres are free text |
| Mail server (`platform.mail_settings`) | `/platform/mail` | ict, admin, super | office365 hosts/ports; no account | Needs `MOAUM_CONFIG_KEY` |
| SMS gateway (`platform.sms_settings`) | `/platform/sms` | ict, admin, super | eBulkSMS; disabled | Sender ≤ 11 |
| Notice relays and cadence | env `MOAUM_NOTICES_*` | ICT | every 60 s, first after 15 s | — |
| Portal URL for links (`MOAUM_PORTAL_URL` / `moaum.portal-url`) | env | ICT | the Railway production URL | Reset links, referee links, tracking line |
| Auth secret, config key (`MOAUM_AUTH_HMAC_SECRET`, `MOAUM_CONFIG_KEY`) | env | ICT | — | HMAC secret ≥ 32 bytes or the API refuses to start |
| SSO (`MOAUM_SSO_*`) | env | ICT | unset — button hidden | Coded, not deployed |
| Session length, lockout, password minima | code constants | — | 12 h; 5 failures / 15 min; staff 10, student/reset 8 | Not configurable |
| Matriculation format (`people.matric_format`) | `/matriculation/config` | academic, registrar, dregistrar, super | MOAU; faculty, programme, year, sequence on; `/`; padding 0 | Single row |
| Matriculation series (`people.matric_series`) | `/matriculation/config` | same | ADMIN 13556, COLLEGE 6093, PHARMACY 198, ARCHITECTURE 76, GENERAL 85631 | Forward only |
| Faculty segments/series, programme codes (`ref.faculty.matric_*`, `ref.programme.matric_*`) | `/matriculation/config` | same | per the Registry's schedule (§2.12) | Never inferred |
| Admission settings (`admissions.session_policy` and children) | `/admissions/settings` | academic, registrar, dregistrar | 2025/2026 DRAFT seeded (quota 10198, 70/30, 80:20, 60:40, criteria 10/35/30/25) | Frozen once IN_FORCE under a CAC minute |
| Load cut-off, O'Level grading, compulsory credits, exam-screened programmes | `/admissions/settings` | same | none for real sessions — defaults apply | — |
| Post-UTME examination, centres, rooms, slots, days | `/admissions/putme/setup` | academic, registrar, dregistrar, super | test residue only | Centres reused across sessions |
| Biodata fields and tiers (`ref.biodata_field`) | migration | ICT | 72 fields; two locked | No `approval` tier exists |
| Deferment application fee (`people.deferment_setting.fee`) | Fee Setup → Deferment · application fee (`PUT /api/v1/deferments/settings`) | Bursar | ₦10,000 | Zero waives the fee |
| Deferment limits and reasons (`people.deferment_setting`, `deferment_reason`) | `PUT /api/v1/deferments/settings` (limits); migration (reasons) | Registry; ICT | max 2 sessions; extension on; remind 14 d; overdue after 30 d; 9 reasons | No screen for the limits or the reasons |
| Deferment clock (`moaum.deferments.cron`) | property | ICT | `0 20 6 * * *` Africa/Lagos | — |
| Transfer carry-over clearance re-check (`moaum.transfer-clearance.sweep-cron`, `moaum.transfer-clearance.enabled`; V789) | property | ICT | `0 35 * * * *` Africa/Lagos; enabled `true` | Hourly: lists completed transfers not yet on the desk and adds the courses found since to recorded clearances; the integration tests set `enabled=false` |
| Wallet money on past fees, the automatic use (`finance.wallet_setting.apply_past_auto`, `apply_past_sources`; V795) | Sources & Wallets → Overview → the wallet policy | Bursar, super | on; `{LEGACY_OUTSTANDING,OVERPAID}` | Only those two sources may be chosen (`ck_ws_apply_past_sources`); off stops only the automatic use, not the student's Apply or the Bursary's door |
| Wallet past fees job (`moaum.wallet-past-apply-seconds`, environment `MOAUM_WALLET_PAST_APPLY_SECONDS`; `moaum.wallet-past-apply-initial-ms`; V795) | property | ICT | 900 seconds; first run after 120,000 ms | One instance; pages of 200 students from `finance.wallet_past_holders`, one session a transaction (at most 12 a student a pass), the student's summary worked out again after; at most 60 s of work a tick; 0 turns it off; the integration tests set 0 |
| Carry-over re-check (`moaum.carryover-recheck-seconds`, environment `MOAUM_CARRYOVER_RECHECK_SECONDS`; V791) | property | ICT | 60 seconds | Drains `registration.carryover_recheck`, 200 students a call and up to 25 calls a tick: takes a carry-over no longer owed off drafts and returned registrations, and nothing else; the sweep runs at the first tick and then hourly; 0 turns both off; the integration tests set 0 |
| Clearance units and purposes | migration | ICT | 8 units; 8 purposes | — |
| Document policies (`credentials.document_policy`) | `/credentials/documents/settings` | registrar, dregistrar, academic, super | five kinds (§2.14) | Number prefix `^[A-Z]{2,6}$` |
| Document templates (`credentials.document_template`) | same | same | v1 per kind | Issued documents keep their version; the admission letter prints with the version in force |
| Admission letter signature (`credentials.signatory_signature`, V759) | same, panel "Admission letter signature" | same (enforced in the database) | none | PNG or JPEG, at most 1 MB; one a signatory, by name (§2.14.3) |
| Postgraduate offer letter signatory and signature (`PG_ADMISSION_LETTER` template, `credentials.signatory_signature`, V800) | `/admissions/postgraduate/offer-letter` | pgschool, pgsecretary, registrar, dregistrar, academic, super (enforced in the database) | Ajuma Isaac Ugbabe, Secretary, Postgraduate School; no signature | §2.14.4 |
| Verification throttle | code | — | 40 / 15 min per IP (documents); 12 / 15 min (ticket tracking) | Receipt/exam/registration/results/report checks rely on tokens; hostel has neither |
| Stationery batches (`credentials.stationery_batch`) | `/credentials/certificates` | academic, records, registrar | none | Serial range per batch |
| Help desk categories, SLA, auto-close, notify-agents | `/helpdesk/settings` | ict, admin, super | 11 categories; LOW 72/240, NORMAL 24/120, HIGH 8/48, URGENT 2/24; auto-close off; notify on | — |
| Library rule (`library.setting`) | `/library/circulation` | library, super | 14 days; ₦50/day; 3 items; 1 renewal | — |
| PG course catalogue (`admissions.pg_course`) | `/admissions/postgraduate/courses` | hod, academic, pgschool, pgsecretary, super | 4 demo rows | — |
| PG calendar | `/admissions/postgraduate/calendar` | pgschool, pgsecretary, super | seeded from the University calendar; none CURRENT | Windows informational |
| PG examiner roster (`admissions.pg_examiner`) | `/admissions/postgraduate/examiners` | pgschool, pgsecretary, super | 2 demo rows | Add only |
| External-examiner rubrics (`extexam.rubric`, `criterion`) | `/examiners/rubrics` | academic, dregistrar, pgschool, admin, super | UG_DEFAULT (80+20, 13 criteria); PG_DEFAULT (70+30, 9) | Criteria deactivated, never deleted |
| Examiner reminder cron | code | — | 07:15 Africa/Lagos | — |
| College calendar (`college.semester`) | `/college/calendar` | College desk offices | undated | The only editable College configuration |
| College examinations, subjects, postings, rules | migration | ICT | seeded V245/V248/V249 | Read-only in the API |
| Course CA/exam split (`catalogue.course.ca_max`) | `/catalogue` | hod and owners | 40 | — |
| Industrial-training flag on a course (the SIWES courses: each carries the SIWES registration fee) | `/siwes/registration` (panel SIWES courses); by title as a course is added or retitled | academic, registrar, dregistrar, super | V155–V157 seed; V776 by title | Taking one off by the plain door is refused while students hold it; a course taken off stays off whatever its title says until added again (V812, `catalogue.course.siwes_declined_at`, `siwes_declined_by`, `siwes_declined_why`) |
| A programme's SIWES ended with its courses (`registration.siwes_end_programme`, V812) | `/siwes/registration` (a programme's row: End SIWES…; preview, then apply with a reason of ten characters or more) | academic, registrar, dregistrar, super (enforced in the database) | not pressed at deploy: the Academic Office presses it, programme by programme | Payments, registrations, links and entries that stand are never touched; a course another programme carries (at any level, or as its desk course) is refused unless allowed (`SIWES_COURSE_SHARED`), and even then while that programme's students who have paid or registered would be left with no course (`SIWES_COURSE_SHARED_IN_USE`); a course making an attachment semester students are registered in is refused (`SIWES_COURSE_IN_USE`) |
| A programme's SIWES course and the level SIWES binds it at (`registration.siwes_course`, `level`, V802) | `/siwes/registration` (Configuration: Set course, Use it) | academic, registrar, dregistrar, super (enforced in the database) | the seven programmes of V752 at 300 Level; every row made before V802 reads 300 | The level is the programme's structure's, 300 or above; never moved under students who have paid or registered (`SIWES_COURSE_LEVEL_IN_USE`) |
| Students included for a session's SIWES fee (`registration.siwes_allowance`, V802) | `/siwes/registration` (tab Students included) | academic, registrar, dregistrar, super include and end; the desk's readers read (a unit office its own unit's) | none | One session, one course, a reason; ended with a reason, never deleted |
| SIWES registration fee (`finance.siwes_fee`) | `/finance/fees` (Fee Setup → SIWES fee) | bursar, studentaccounts state it; bursar publishes | ₦4,000 for 2025/2026, published; a DRAFT for each planned session (V777) | No fee published, no SIWES course registered |
| Teaching load ceiling | code | — | 12 units per semester | Overload saved deliberately |
| Result query window | code | — | 7 calendar days from publication | — |
| Reports catalogue and due dates (`reports.catalogue`) | migration | ICT | 12 returns (§4.8) | `lib/report.ts` must be kept in step by hand |
| NDPA processing activities (`governance.processing_activity`) | migration | ICT | 7 rows | DPIA state editable on screen |
| DR objectives | page text | — | RPO ≤ 15 min; RTO ≤ 4 h | Not measured |
| API consumers and keys (`apimgmt.*`) | `/api-keys` | ict, admin, super | none | Register only |
| Audit exemptions (`audit.exemption`) | migration | ICT | 50 rows with reasons | Reason > 20 characters required |

---

## 6. Audit trail and compliance

### 6.1 What `audit.record` stores

Every attached table's trigger writes one row of `audit.entries` (partitioned by month, `audit.entries_YYYYMM`; partitions are pre-created through 2028-08) with: `occurred_at`; `period` and `shard` (0–15, from `hashtext(subject)`); `seq` within the shard; `actor_id` and `actor_office` (from the transaction-local settings `moaum.actor_id`, `moaum.actor_office`); `action` — the trigger argument (a domain-prefixed name such as `admissions:commit` where a module named one) or the bare `INSERT` / `UPDATE` / `DELETE`; `subject_type` (the table) and `subject_id` (the row's uuid, else an md5-derived uuid over its primary key); `before_state` and `after_state` as full-row JSON; `reason` (the `X-Reason` header); `correlation_id` (the `X-Correlation-Id` the request carried or was given; every problem response echoes it); `source_ip`; `prev_hash` and `entry_hash`.

The application side: `AttributedTransactionManager` sets the five values at the start of every transaction that has an `AuditContext`; `CorrelationIdFilter` accepts or mints the id and puts it in the log MDC. Scheduled jobs run under a synthetic actor and the office the module names (notice dispatch and the auto-closer as `ict`, the deferment clock as `registrar`, the hostel clock as `housing`, examiner reminders as `academic`, gateway settlements as `bursar`).

### 6.2 Reading the trail — the Audit Trail screen and its guard

Audit Log / Audit Trail — `/audit?action=&office=`. Guard `OVERSIGHT`: `ict, admin, super, audit, deputyaudit, vc` (the Registrar's menu item is refused — §1.7). Tiles **Entries on the record** (audit entries + staff sign-in events + student sign-in events), **Today**, **Actors today**, **Refusals today** (entries whose action contains "REFUS" plus failed sign-ins). Filters **Domain** (the part of the action before `:`, over the last 30 days, plus `auth`) and **Acting office** (last 30 days). Table When, Actor (the name, or what the row was where it names no one — see the paragraph after this one), Office (the acting office, or "Sign-in · Staff / Student / Applicant" on a sign-in row), Action (a sign-in outcome in words, its code in the tooltip; red for a refusal: it matches refus / denied / blocked, or is a wrong password, an unrecognised number or username, a locked account or no portal account), Subject (the type — "Sign-in", "Student sign-in" or the table — and the first 8 characters of the id), Reason; "Most recent n" (200, at most 500). `before_state` / `after_state` are stored but **not shown** on the screen; there is **no export** of the trail.

**Who and which office on a sign-in row (1 December 2026).** The two sign-in logs have no acting office — a sign-in happens before an office is chosen, and a student has none — so their rows have none in the data (`actor_office` is empty) and the screen no longer says "No office" for them. It says **Sign-in · Staff**, **Sign-in · Student**, **Sign-in · Applicant** or **Sign-in · Post-UTME CBT candidate**: the API gives each sign-in row an `account_kind` — `staff` where the id is on the staff register (`iam.person`), `student` where it is on the student register (`people.student`; the student's own log is always a student's), else the office of the session the event belongs to (`platform.session.active_office`: an applicant's or a candidate's), else nothing, and then the row says only **Sign-in**. Names are read from both registers, so a student's sign-out or idle expiry (which the staff door's log holds under the student's id) and a student's own writes show the student's name. A sign-in that names no one says what it was in the Actor column — **An applicant**, **A Post-UTME CBT candidate**, **Not a known account** (a number or username that matched no account) or **Unknown account** — and **System** is left to a write of the audit store made by no person (a scheduled job, a public form). The two portals the audit store gives no office to are named **Student portal** and **Applicant or public form** (an applicant's own write, a partnership enquiry and an external referee's reference are all recorded as `applicant`), in the table, in the Acting office filter and on the Internal Audit dashboard's feed alike. The outcome is said in words — `auth:UNKNOWN` reads *Number or username not recognised* (the identifier typed matched no account that can sign in: no such number or username, a staff account that has ended, or a student record with no number to sign in on; what was typed is in the Reason column), `auth:BAD_PASSWORD` *Wrong password*, `auth:SIGNED_OUT` *Signed out*, `auth:EXPIRED_IDLE` *Session ended: inactive*, `auth:TEMP_PASSWORD_SPENT` *Temporary password expired or already used (refused)* — with the code in the cell's tooltip and in the search; a refused sign-in is shown as a refusal as the tile **Refusals today** counts it (a wrong password, an unrecognised number or username, a locked account, no portal account; a refusal that is not on the tile, such as an expired temporary password or a held portal, says *refused* or *held* in its words instead). The Domain filter still lists `auth` and reads the code; the Acting office filter lists the offices of writes only. Password resets by ICT Support, the Students Account Officer and the Bursar are one outcome (`PASSWORD_RESET_BY_SUPPORT`) and read *Password reset by an officer*; the support ledger says which office.

> **Screenshot Required:** Audit trail — `/audit` — the four tiles, the Domain and Acting office filters and the table with an `auth:` row and a domain-prefixed row.

### 6.3 Sign-in events

Staff sign-ins are `iam.sign_in_event` rows (outcomes written: SIGNED_IN, BAD_PASSWORD, UNKNOWN, LOCKED, MUST_CHANGE, SIGNED_OUT, ENDED, EXPIRED_IDLE; a student's or an applicant's sign-out and idle expiry are written here too, under their own ids), written **before** a refusal is thrown, in their own transaction, so the lockout counter survives the rollback. Student sign-ins are `iam.student_event` (UNKNOWN, NO_ACCOUNT, BAD_PASSWORD, LOCKED, CARRIED_OVER, SIGNED_IN, PASSWORD_CHANGED, OPENED_BY_REGISTRY, with IP); applicant sign-ins `admissions.applicant_event`. On `/audit` they appear as action `auth:<outcome>` (said in words, see §6.2) with the username or IP in the Reason column; `/security` sums the last seven days of staff events ("Sign-in defence") and names the accounts drawing failed attempts. Credential events (SET, RESET, CHANGED) are on the spine.

### 6.4 Refused writes

A write refused by the database is rolled back together with any audit row — the spine is an AFTER trigger in the same transaction. Therefore **a refused write leaves no entry**, whatever the closing note on `/audit` says. What does appear: actions a module records explicitly with a `REFUS…` name, failed sign-ins, and bad-signature gateway events (kept in `finance.gateway_event`, not the spine). The 403 `NO_ACTING_OFFICE` a caller receives is the visible trace of an unattributed write; its correlation id is in the API log.

### 6.5 The hash chain and how it is verified

`entry_hash = sha256(canonical(entry) || prev_hash)`; `audit.chain_head(period, shard)` holds the last hash and sequence and is locked `FOR UPDATE` on every write. `audit.verify_chain(period)` recomputes every shard and reports `ok`, `first_break`, `broke_at`.

**Honest status:** the chain is verified **only by `db/check.sql`**, which CI runs against a fresh database (the "FOUNDATION GREEN" gate). There is **no nightly job**, no verification on the production database and no report screen — the Security Posture's "verified nightly across every shard" is untrue. `audit.unattached()` lists tables outside `audit` and `reporting` with neither an exemption nor a trigger; `db/verify.sql` runs after every deploy and raises if any application role holds DELETE, if anything may write to `audit.*`, or if an unattributed write is not refused. A periodic production run of `SELECT * FROM audit.verify_chain(period)` by ICT is the only way to detect a break today — **NOT IMPLEMENTED** as a scheduled control.

### 6.6 Retention

No retention or purge is implemented for the audit trail, sign-in events, notices, verification logs or download logs; monthly partitions accumulate. The reset actions (§3.11.6) delete operational data and record each deletion; they do not touch `audit.entries`. Gateway payloads are kept when under 20,000 characters.

### 6.7 NDPA register and DSR log

§2.19. Writers `registrar, dregistrar, ict, super`. A DSR carries no subject id and links to no record; completing one needs no note. Processing activities change only by migration.

### 6.8 DR drill log

Disaster Recovery / Backups & Recovery — `/disaster-recovery` (record: `ict`, `super`). "Record a drill": Drill (Restore verification / Full DR drill / Failover / Backup), Run on (defaults to today), Outcome (Passed / Partial / Failed), RPO achieved, RTO achieved, Note → `governance.dr_drill` (on the spine). Tiles Last restore verification / Last full DR drill / Drills on record / Failed drills. Backup telemetry and measured RPO/RTO are **NOT IMPLEMENTED**; the objectives table is static.

### 6.9 Deployment integrity

The migration runner (`db/migrate.sh`) keeps `public.schema_migration` (filename, SHA-256, applied at, by) and **stops the deployment when an applied file has changed**; a fix is always a new V-file. `db/verify.sql` asserts the invariants above plus the office count, the programme count and the presence of the 2025/2026 admission settings. The ledger is readable on `/migrations`.

---

## 7. Reports catalogue for administrators

Branded Excel and print exports put **S/N** as the first column, generated at export time, and sort names A–Z. "Print" means the browser's print-to-PDF of a branded document or a print window; "server PDF" means a PDF built by a route. CSV-only exports are marked.

| Report | Module | Offices (run) | Filters | PDF | Excel | Data source |
|---|---|---|---|---|---|---|
| Admissions return | reports | academic, registrar, dregistrar, records, dvc, vc, ict, admin, super (+ dean/facultyofficer/hod read) | session | print | yes | `/admissions/sessions/{s}/cycle` |
| Enrolment return | reports | same | session; scope-cut for deans/HODs | print | yes | `people.student` by entry session |
| Registration (cause) return | reports | same | session, semester | print | yes | `registration.registration_cause` |
| Carryovers return | reports | same | (as at today) | print | yes | published `course_final` with 0 points |
| Staff ratio return | reports | + hrm | session | print | yes | `hrm.staff_record` × live teaching offices |
| Postgraduate return | reports | + pgschool, pgsecretary | PG session | print | yes | `admissions.pg_*` |
| Revenue return | reports | bursar, registrar, dregistrar, academic, audit, ict, admin, super, vc, dvc | session | print | yes | confirmed references by purpose + applicant fees |
| Funding return | reports | same | session | print | yes | `/funding/sessions/{s}/report` |
| Expenditure return | reports | same | year (from the session) | print | yes | `expenditure.budget_performance` |
| Income & expenditure return | reports | same | calendar year | print | yes | `finance.income_expenditure` + budget |
| Kept copy of any return | reports | snapshot readers (vc, dvc, registrar, dregistrar, academic, records, bursar, audit, deputyaudit, hrm, ict, admin, super, pgschool, pgsecretary) | — | server PDF (emailed) + print | yes | `reports.snapshot`; verification code at `/verify/report/<code>` |
| Student register | reports | snapshot readers + dean, facultyofficer, hod | faculty, department, programme, level, sex, status, entry mode, entry session, search | print (≤ 5,000 rows, else PARTIAL) | yes (all rows, 500 at a time) | `people.student` |
| Staff register | reports | same | faculty, department, rank, category, status, office held, search | print | yes (16 columns) | `iam.person` + `hrm.*` |
| Student statistics and drill-down | stats | registrar, dregistrar, bursar, academic, records, ict, admin, super, dvc, vc, pgschool, pgsecretary, provost, collegesecretary, financecontroller, dean, facultyofficer, hod, exams (money for MONEY offices) | session, semester, faculty, department, programme, level, status, degree, figure | branded print | yes | `reporting.student_positions` |
| Payments query | finance | bursar and finance readers | session, faculty, department, programme, level, category, channel, dates | branded print | yes (loaded rows only) | confirmed `finance.payment_reference` |
| Day book / ledger | finance | finance readers | date range | — | yes (branded, despite the `.csv` name) | `finance.day_book` |
| College Student Payment Report / Summary / by Programme | college | financecontroller, provost, collegesecretary, bursar, registrar, dregistrar, academic, dvc, vc, super | session, period, department, programme, level, status, search | branded print | yes | `finance.payment_position` |
| Fee schedule | finance | bursar (readers) | faculty, semester, spillover | print window | plain xlsx | `finance.fee_schedule` |
| Hostel: Occupancy by Hall, Inventory, Bed list, Applications, Bed Board / Occupancy — Students, Clearance, Checkout requests, Transfer requests | hostel | hostel actors and readers | per screen | branded print | yes | `hostel.*` |
| Hostel allocation letter, clearance certificate | hostel | student (own) | — | server PDF with QR | — | `hostel.allocation`, `clearance` |
| Summer Semester verification queue, students roster and report (V779) | summer | academic, registrar, dregistrar, hod, dean, bursar, studentaccounts, ict, vc, dvc, super (scope-cut for hod and dean) | session; faculty, department, programme, level (the Summer level), category, state, evidence, payment, registration, search | — | CSV from the server (at most 100,000 rows), recorded on the export log | `registration.summer_queue`, `summer_roster`, `summer_report` |
| Summer Semester registration confirmation (V779) | summer | student (own) | session | server PDF; QR once registered | — | `registration.summer_confirmation` |
| Deferments desk list | deferments | desk offices (bound) | session, semester, type, status, faculty, department, programme, search | branded print | yes | `people.deferment` |
| Deferment approval letter | deferments | student; desk in bound | — | server PDF (QR points to a route that does not exist) | — | — |
| Matriculation number configuration | matriculation | readers | faculty, search | branded print | yes | `people.matric_config_rows()` |
| Faculty matriculation list | matriculation | readers | — | — | **CSV only** | `people.faculty_list_rows` |
| Class list, attendance register, examination roll | registration | readers of the roll | course, session, semester | — | **CSV only** | `registration.*` |
| Score-sheet template and marked sheet | results | sheet readers | — | server PDF (marked sheet, landscape) | yes (both) | `assessment.score` |
| Upload validation report | results | lecturer / entry offices | — | — | **CSV only** | client validation |
| Broadsheet / Examination Reporting Sheet | results | readers, programme in bound | programme, level, session, semester | print window | yes (two sheets, serial BRD) | computed |
| Semester Results statement, Result broadsheet, Exam card, Course form, Receipt, Identity card (student) | studentportal | student (own) | — | server PDF (QR where noted) | — | — |
| Faculties, Departments, Programmes | catalogue | ict (readers) | — | branded print | yes (FAC/DEP/PRG) | `ref.*` |
| Courses offered to a programme; whole catalogue | catalogue | readers | programme/curriculum | branded print | yes (CRS/CAT) | `catalogue.*` |
| Post-UTME: batches, candidates, attendance sheet per batch | admissions (putme) | readers / office | session, filters | branded print | yes (CBT) | `screening_batch`, `screening_assignment` |
| JAMB admission template | admissions | academic, registrar | programme or all | — | yes (JAMB's own layout, five sheets) | `admissions.*` |
| JAMB admission template, Direct Entry (V764) | admissions | academic, admin, bursar, dregistrar, ict, records, registrar, super | programme or all | — | yes (JAMB's own layout, five sheets; ranked by the score of the qualification — its points as a percentage of its own maximum, V773 —, DE POINTS showing both) | `admissions.de_template` |
| Direct Entry candidates with qualifications (V773) | admissions | academic, admin, bursar, dregistrar, ict, records, registrar, super | programme or every programme (ZIP, with the summary by programme) | — | yes (the Admissions Committee's layout: DE Candidates, Summary, Fit Criteria; computed values, no formulas; S/N the place on JAMB's list) | `admissions.de_candidates` |
| Computed Post-UTME; Screened summary/detail/all-O'Level | admissions | academic, super (computed); readers | programme, faculty | branded print | yes (CPU) | `non_sitter_post_utme`, screening views |
| Screening register non-index scores | admissions | readers | — | — | **CSV only** | — |
| Postgraduate applications (V694: date of application, documents, times applied) | pgadmissions | readers | session; documents complete / pending / paid, not uploaded / fee unpaid; applied more than once; order | — | yes (PGAPP) | `pg_application`, `pg_document_state`, `pg_session_duplicates` |
| Merged application documents; application summary; application form (V694, the desk's); offer letter | pgadmissions | desk; applicant | — | server PDF | — | — |
| Examiner reports (8 kinds) | examiners | desk offices in reach | session, faculty, department, programme, examiner, status, dates | — | **CSV only** | `extexam.*` |
| ICT support report | helpdesk | ict, admin, super | dates, category, priority, agent, faculty, department | — | **CSV only** | `helpdesk.*` |
| Graduates Awaiting Certificate; Document Requests; Issued Documents; Document Verifications | credentials | documents readers | per screen | branded print | yes (DOC; verifications PDF only) | `credentials.*` |
| Degree certificate, transcripts, statement of record | credentials | student, office, recipient | — | server PDF with QR and code | — | `credentials.issued` |
| Clearance held list | clearance | readers | purpose, scope | — | **CSV only** | `clearance.item` |
| HOD fee lists (cleared / owing) | hod | hod | — | — | download | `finance.position` |
| Wallet / NELFUND report | wallet | readers | session | none | none | `finance.funding_summary` |
| Payroll, payslips, vouchers, budget, tenders, requisitions, stores, GL statements, reconciliation, bank credits, refunds, audit trail, governance | finance / expenditure / hrm / auditlog / governance | — | — | table Print only | none | — |

---

## 8. Administrator troubleshooting

Each problem: what the screen says, why, and the remedy. Problem responses are RFC 7807 bodies with `title`, `detail`, `remedy.message`, `remedy.who` and a `correlationId`; the `ProblemNotice` banner shows them and the toast repeats the title.

**403 `NO_ACTING_OFFICE` — "This request names no acting office, so it may read but not change anything."**
The write reached the database with no `moaum.actor_office`. Causes: the `moaum_office` cookie is missing or blank (choose an office in "Signed in as"); the person has no live office at all; a batch or script forgot to set a context. Remedy: pick an acting office and retry; for a person, grant the office on `/people` and have them sign out and in.

**403 "The office 'x' is not one this token carries: […]" — office not held.**
The cookie names an office the token lacks — typically a grant that ended, or a grant made after sign-in. Remedy: sign out and in (the token is minted with the offices as of sign-in). If the office should be held, check the grant's From/To on `/people`.

**403 with an office list, e.g. "You do not have access to that" on a screen the menu offered.**
The guard omits the acting office (§1.6–1.7). Remedy: act as the office the guard names, or have the Registry grant it under an instrument. Do not try to widen `super`.

**422 `DATABASE_RULE_REFUSED` with a remedy line.**
A SQL rule raised 23514; the message is the rule's own text and the HINT is the remedy — e.g. "a change of status is made on an instrument … and none was cited" (fill Instrument), "the run cannot start: Faculty of X has not confirmed its list" (confirm the list), "the first semester school fees for 2026/2027 are not fully paid" (the student pays), "no clearance scheme in force … D-Q4 is unanswered" (Bursar puts the scheme in force), "the registration carries N units; at L level the range is a to b" (adjust courses — there is no overload), "A session stays planned until its Senate minute is recorded against it" (fill the minute). Remedy: do what the HINT says; the row was not written.

**422 `VALIDATION_FAILED` with `violations[]`.** A field failed bean validation (length, range, pattern). Correct the named field.

**409 `ALREADY_EXISTS` — duplicates.** A unique key: a staff number already on `iam.person`; a username already signing somebody in; a second CURRENT session; a second application account for a JAMB number or email; "a transfer application is already in progress"; "an application for % already stands" (hostel); "a pay run for <Month> already exists"; "reference X is already confirmed" on a bank-credit proposal (raise a wallet credit or refund instead). Remedy: find and use the existing row.

**409 `REFERENCE_MISSING`.** A foreign key: "no reference X was generated by this portal" (money sent against a reference the portal never minted — it did not reach the University's record; record it as a bank credit if it is in the account); a candidate whose programme name is not on `ref.programme` during intake (create or rename the programme, then re-run); "no active consumer to issue a key to".

**"unattributed change to schema.table — no audit context on this transaction".**
Seen only in the API log or from SQL run by hand: a write without `SET LOCAL moaum.actor_id / moaum.actor_office`. Every application path sets them; a hand-run SQL fix must set them too (`SET LOCAL moaum.actor_id = '<person uuid>'; SET LOCAL moaum.actor_office = 'ict';`) or the trigger refuses.

**Notices stuck QUEUED.**
`/notices` shows Waiting rising and Sent today at zero. No provider: on the API, either Mail Server (`/platform/mail`: host, username, password, and `MOAUM_CONFIG_KEY` set), or SMS Gateway enabled with a key, or the relay URLs. The API log says "notices: no email account…". Once fixed the dispatcher drains 50 a minute. Rows FAILED with `AuthenticationFailedException` or "provider answered 4xx": wrong password or token — fix, then **Put all n failed back in the queue**. A staff reset mail never arrives: the person has no email (`/people` → Contact).

**Gateway callback not settling.**
Check `/finance/gateways` "Webhook and verification log": no event at all → the gateway dashboard's webhook URL is wrong (copy the address printed on the screen) or outbound network is blocked; `BAD_SIGNATURE` → the secret (Paystack) or hash (Flutterwave) on the gateway differs from the portal's; `SHORT_PAID` → the payer paid less than the reference asks (generate a reference for the part); `UNKNOWN_REFERENCE` → paid against another institution's code or a reference the portal never minted (resolve on the record); `GATEWAY_ERROR` → the gateway did not answer (the sweep retries every ten minutes up to twelve times; or **Ask the gateway now**). "Card and USSD payment arrive when a payment gateway is wired" on the student's side → no key set. "The portal has no passphrase to encrypt a gateway key with" → set `MOAUM_CONFIG_KEY`.

**Matriculation run refused.**
"the run cannot start: Faculty of X has not confirmed its list" → every faculty with registered students must confirm on `/matriculation/faculty/{code}`. "the matriculation number cannot be built: Programme … is configured to carry a code but has none" → on `/matriculation/config` give the programme its code or set it to carry none; the whole run rolled back, nothing was issued. Series inactive → set the series Active. "Series X has issued up to N; it does not go back." → a counter cannot be lowered; if the Registry's schedule is genuinely lower, that is a records question, not a configuration one. A student on a confirmed list got no number → under query, or fees not paid in full (the list's Fees column shows "—"; check `/stats` or the student's fees).

**Deploy blocked by an edited migration.**
`db/migrate.sh` compares each applied file's SHA-256 with `public.schema_migration` and stops the deployment when one differs ("an edited migration must be refused" is also a CI gate). Remedy: restore the applied file to its recorded content and put the change in a new `V264__…` file. Never edit an applied migration.

**Session floor after deploy — "The portal was updated. Sign in again."**
Every session issued before the API instance started is refused by design. Nothing to fix; warn users before a deploy. If the frontend's `/iam/me` check cannot reach the API at all, page navigations are let through and BFF calls fail instead — check the API's `/actuator/health`.

**"That username and password do not match an account." / "This account is locked after repeated failures; try again after HH:MM."**
Unknown username, an ended person, or a wrong password; the fifth failure locks for fifteen minutes. Remedy: `/people` → **Reset password** (sets a new first password and clears the lock). Note the lock time is in the server's time zone.

**"No portal account has been opened for this number yet."** A migrated student with no applicant account behind them: Student 360 → **Portal account** (needs a matric number).

**Readiness "Blocking".** Follow each **Fix** link; "Session on the calendar" needs a CURRENT session under a Senate minute; "A semester is open" is the semester State on `/calendar`, not the examination session.

**HOD or Dean sees "not tied to a department / faculty yet".** The grant carries no scope and the person has no lecturer grant or staff record department. `/people` → **Grant an office** with "Which one" filled (end the unscoped grant with a reason).

**A screen shows figures that are wrong by up to a minute.** Student statistics are cached 60 s per scope. Menu badges like "7" or "12" are prototype fixtures and never render; only live `waiting` counts show.

**422 `SUMMER_VERIFICATION_PENDING` when opening the Summer's examinations or releasing its score sheets.**
"N paid Summer course(s) are not verified yet; a student who sits a course they already passed gets a lower new attempt, and every attempt counts in the CGPA." N is live: Pending, flagged (a student's claim that they passed a paid carry-over alone is not counted, V798: answer it from the queue's banner and the Needs review filter with Keep registered, Not outstanding or Reject), or with a pass published after the course was chosen (a paid course chosen over a pass counts while Pending only, V799). Remedy: **Reconcile with results**, then decide the selections on Verification (Confirm clears a flag of `EVIDENCE_CHANGED`; Not outstanding or Reject clears `PASSED_ON_RECORD` and `ENTRY_REMOVED`; any of the three takes a course chosen over a pass out of the count); or **Override** with a reason of ten characters or more. A payment confirmed after an override that adds a course makes the gate refuse again.

**422 `SUMMER_REGISTRATION_OPEN` when opening the Summer's examinations.**
The registration window is still open (the period OPEN and today between its dates): a payment after the examinations open would put an unverified course on the score sheets. Remedy: set the period CLOSED, or wait for its closing date.

**422 `SUMMER_EXAM_IDENTITY` when editing an examination session.**
The row is the Summer's examination session (semester 3, Main examination, regular stream, of a session with a Summer) and has been opened or has its sheets released, or the edit would make an opened or released row the Summer's. Its session, semester, type and stream stay as they are, so the Summer's examination gate cannot be stepped around. Remedy: change the dates only; a different sitting is a new examination session.

**422 `SUMMER_CREDIT_REINSTATED` or `SUMMER_CREDIT_APPLIED_TO_COURSE` when reopening a Summer credit** (the credit a reinstatement of the programme fee closed; the credit the portal applied to a course, V796).
The credit was closed because the student selected a course again and its money now pays the reinstated programme fee. Reopening it would count the same payment twice. Remedy: none needed; if the student's courses go again, the programme fee is credited again as a new open credit.

**A Summer decision refused for one student in a batch.**
The rest of the batch stands. `SUMMER_PASSED_CONFIRM` (a pass was published after the course was chosen: decide Not outstanding or Reject; a course chosen over a pass may be confirmed, V799), `SUMMER_ENTRY_REMOVED` (the Director of ICT removed the course), `SUMMER_HAS_RESULT` (a mark is on record: the removal goes through Course Registration Correction, §3.11.10), `SUMMER_DECIDED_PAID` (the Office cannot confirm a decision on a paid course, nor reopen one the Summer decision itself took off; the student's choosing the course again is the way back, V807; the Reopen of a course whose removal is the Director of ICT's is allowed, V808; it holds in every later cycle once a course has been paid and taken off, even while the re-chosen course is unpaid again), `SUMMER_NOT_IN_POOL` (the Reopen of a course whose removal is the Director of ICT's, when the student's pool no longer holds the course: authorise it for the student first, then reopen it, V808), `SUMMER_CHARGE_NO_PAYMENT` (the payment is missing from the record: the Bursary checks), `SUMMER_REASON` (ten characters or more).

**A student says there is no Summer Semester in the menu, or no course can be selected.**
`registration.summer_area` shows it only to a student of an undergraduate regular programme whose status is active and who is in their final year or in spillover (or authorised), in a session that has a Summer; a student whom the engine puts at their final level but whose recorded level is lower is included. No course can be selected before the Bursary has published the fees, after the window closes, or when the programme or level limit of the period excludes the student (`PROGRAMME_NOT_IN_SUMMER`, `LEVEL_NOT_IN_SUMMER`; the level read is the Summer level). The Office may authorise a student for an approved academic reason. A course the Office rejected or found not outstanding is selectable again (V807); one that still reads *Found not outstanding by the Academic Office* or *Rejected by the Academic Office* with no tick box is a paid course no longer in the student's pool (authorise it again; an unpaid one drops off the page) or was taken off the registration by the Director of ICT, whose removal the decision adopted and which stands (no office can put that one back).

**A paid Summer course is not on the registration.**
The registration could not take it (for example a course that ended after it was selected). A both-semesters course the student already holds in the First or Second Semester of the session is not a cause: its Summer entry registers. The payment stands, and the course is listed under "Paid, not yet registered": **Retry** after the cause is put right, or decide it (Not outstanding or Reject: the fee becomes a Summer credit).

**422 `WALLET_RESET_APPLIED` or `WALLET_RESET_LEGACY` on Reset wallet to zero (V795).**
The wallet's money paid school fees that stand, or it holds an old-portal outstanding fees or e-wallet credit. A reset would delete the
entries and leave the payment with nothing behind it, or let the old payment be credited a second time. Correct the payment first; the
old portal's money is used on the student's fees or refunded from the wallet, never wiped.

**422 `REFUND_WALLET_PAID` on Refunds & Credits (V795).**
The payment was made from the student's wallet. It is not refunded in cash: the student's own money left on the wallet is refunded from
the wallet (the student asks on the Wallet page; Sources & Wallets → Refunds), and NELFUND or grant money never leaves as cash.

**A student's wallet holds money but a past session is not paid (V795).**
Look the student up on Sources & Wallets: *Stops it* says why:
- the session under review: evidence, an archived payment, an assessment or a waiver awaiting a decision; a reallocation or a swap of a
  payment of the session open; evidence verified against a payment not yet corrected; the old portal's records being reloaded after a
  Start over (mark the reload complete); an old-portal outstanding fees payment of the session still on the legacy desk; or a payment
  received twice;
- a payment on its way: a card or bank checkout the gateway sweep still asks about, or opened within the hanging desk's abandon hours
  (24 by default), a bank claim, a notification not settled;
- the switch "settled with the Bursary": apply it yourself;
- nothing on the wallet that may pay that session: NELFUND or a grant of another session, money of unknown origin, overpaid money kept
  for the current session, or old-portal money whose payment has a swap or an archive open.

A session the historical account does not list (before the assessment start) owes nothing there. The automatic use waits on the oldest
session owed while it is held, and pays no newer one. It reaches only students the historical summary covers (active, probation,
graduated, approved graduands); for a deferred, suspended or departed student, apply it from the lookup. A student whose summary is
being worked out again is listed for it and counted apart on the tile.

**The Summer's e-mails are slow to arrive.**
The 18,588 eligible students of the live-shaped copy migrated to main take two days of e-mail at the mailbox's pace (30 a minute, 10,000 a day; the daily cap binds); the OPEN and CLOSING notices go at low priority so receipts and password resets are not queued behind them (`docs/mail-sending.md`).

---

## 9. Quick start

### 9.1 New Administrator (Registrar, Deputy Registrar, Academic Officer, Bursar) — first 10 things

1. Sign in at `/login` with the staff number or email; change the first password at `/account/password` (ten characters or more, not your username).
2. Look at "Signed in as" — confirm the acting office; every write you make is attributed to it and carries the reason you type.
3. Open `/calendar`: is there a CURRENT session with a Senate minute and an OPEN semester? If not, nothing registers and nothing is charged.
4. Open `/finance/fees` (Bursar): is a fee schedule stated for the session and a clearance scheme in force? Without them no payment releases anything.
5. Open `/people`: confirm your own grant carries the right scope and instrument, and that the HODs and Deans you rely on have scoped grants.
6. Open `/readiness`: read the gates and fix the blocking ones with the Bursary and ICT.
7. Open `/reports`: read the Due register for the returns your office owns and their next due dates.
8. Open `/matriculation/config` (Registry / Academic Office): check every programme has the code the Registry's schedule gives it and that no series is inactive.
9. Open `/admissions/settings` (Academic Office): put the coming session's settings in force under the CAC minute before any CAPS list is loaded.
10. Read §1.6 and *04 Role and Permission Matrix* for your office before asking ICT for "more rights" — most refusals are the guard doing its job.

### 9.2 New ICT Officer — first 10 things

1. Confirm the service variables on the API: `MOAUM_AUTH_HMAC_SECRET` (≥ 32 bytes), `MOAUM_CONFIG_KEY`, `MOAUM_PORTAL_URL`, the database URL; on the frontend `PORTAL_API_URL`. Never set `PORTAL_API_TOKEN` in production.
2. Open the platform dashboard at `/` as `ict`: read "What is actually true" — service up, database reachable, latest migration.
3. Open `/migrations`: the ledger must match the repository's `db/` folder; an edited applied file stops the next deploy.
4. Open `/platform/mail` and `/platform/sms`: set the SMTP account (or the relay variables) and the eBulkSMS key; then watch `/notices` — Waiting must fall and Sent today rise.
5. Open `/finance/gateways`: set the gateway keys (never share or display them), copy the webhook addresses to the gateway dashboards, run a ₦100 test checkout and see the event land with a valid signature.
6. Open `/people`: create the office holders and grant them under instruments; use `/people/lecturers` and `/people/staff` for the bulk loads; tell lecturers to change `P<PNO>` at once.
7. Open `/structure/faculties`, `/structure/departments`, `/structure/programmes`, then `/catalogue/upload`: load the structure (only `ict` can), then open course registration for the session.
8. Open `/helpdesk/settings`: confirm categories and SLA hours, decide the auto-close days, and grant `ictagent` to the desk staff; then work `/helpdesk` daily.
9. Open `/security` and `/audit`: understand what is and is not true there (no nightly chain check; refused writes are not on the trail); run `audit.verify_chain` on production by hand on a schedule of your own.
10. Before go-live: `/readiness` all green, "Remove demo data only" on the platform dashboard, and a note to every user that a deploy signs everyone out.

---

*End of volume 02. Cross-references: 01 User Manual (students, applicants, lecturers, general staff) · 03 Technical Documentation · 04 Role and Permission Matrix · 05 Module Navigation Guide · 06 Workflows · 07 API Reference · 08 Database Reference · 09 Feature Status Report.*
