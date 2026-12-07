# CCE — the Centre for Continuing Education

CCE is a **regular, part-time, six-year undergraduate route** inside the University Portal. A CCE student is an ordinary
`people.student` — same programme catalogue, same finance, registration, results, documents and sign-in — distinguished by
three facts on the record and one rule of the calendar:

```
CCE = admission route CCE (entry_mode) + study mode PART_TIME + the Centre for Continuing Education (unit CCE)
      + the CCE session, one session behind the undergraduate session by default (configurable)
```

It is not JUPEB, not postgraduate, not a short course, and it has no portal of its own.

---

## A. Architecture assessment — what the portal already has, and what CCE does with it

| # | Area | What exists | What CCE does |
|---|------|-------------|---------------|
| 1 | **Admission** | `admissions.candidate` → `applicant_account` → `application` (APP/yy/nnnnnn) → fee references → submission → decision (`OFFERED / WAITING / NOT_OFFERED`) released → status checking → undertaking + acceptance fee → online screening → `people.intake_one` puts the candidate on the register (admission number). The decision path is built around Post-UTME screening (score released before a decision; a checking window and fee before the status is read). | **Reused end to end.** A CCE candidate is an `admissions.candidate` with `entry_mode = 'CCE'`, linked to the CCE list row it came from. The Post-UTME-only steps (screening score, checking fee/window) do not apply to a CCE application; in their place the Centre's own review (below) produces the same `decision` and the same release. |
| 2 | **JAMB import** | `caps_batch` / `caps_row` (the CAPS list): Academic Office loads JAMB's list; a candidate registers only if their number is on it (`applicant_lookup`, `register_applicant`). Reconciliation blocks ghost admissions. | The CCE list follows the same principle (only a listed number may apply) but carries different columns (date of birth, phone, email, programme, O'Level notes) and needs NEW / EXISTING / UPDATED / DUPLICATE / REQUIRES REVIEW / INVALID reconciliation, so it gets its own staging tables (`admissions.cce_batch`, `cce_batch_row`) and pool (`admissions.cce_candidate`). The UTME CAPS reconciliation is left untouched. |
| 3 | **Applicant** | Sign-in by application number, email or JAMB number (session-independent), JWT office `applicant`; the applicant portal (`/applicant/*`); O'Level rows per application (`screening_olevel`: WAEC/NECO/NABTEB/OTHER), documents with review (`application_document`: PENDING/ACCEPTED/REJECTED), passport and date of birth as attachments. | Reused: a CCE applicant signs in like any applicant; the shell shows a CCE menu (no Post-UTME items). The application form uses the same O'Level rows (with a sitting number, one or two sittings) and the same documents. |
| 4 | **Programme** | `ref.programme` (code `C#####`, `UNDER GRADUATE` / `POST GRADUATE`, `duration_years`, `final_level`). | **No duplicate programmes.** A CCE offering of a programme is a row in `ref.programme_route` (programme × route): duration (6 years by default, from the route), final level, active. |
| 5 | **Study mode** | None. `people.enrolment.mode` exists but is unused for this; `SANDWICH` is an entry mode. | New `people.student.study_mode` (`FULL_TIME` default, `PART_TIME`); a CCE student is always `PART_TIME`. |
| 6 | **Admission route** | `people.student.entry_mode` (UTME, DIRECT_ENTRY, TRANSFER, POSTGRADUATE, JUPEB, SANDWICH); fee lines match on it. | `CCE` added as an entry mode. Changing a student's route or study mode is refused except to the Academic Office / Registry with a reason. |
| 7 | **Academic session** | `policy.academic_session` (one CURRENT); `policy.university_current_session()`, `intake_session()`, `application_session(type)` (V378); PG has its own current session, JUPEB its own (V351); `people.academic_context(student)` gives the session a student stands in. Session arithmetic by name (`session_after`, `sessions_elapsed`), skipping cancelled sessions. | **No second session system.** A route row (`policy.study_route`, `CCE`) carries the offset (−1) and an optional override set by the Academic Office. `policy.route_session('CCE')` = the override, else the undergraduate session shifted by the offset — so when undergraduate moves to 2027/2028, CCE moves to 2026/2027 by itself. `policy.resolve_session(route, study_mode, programme)` is the one resolver; `people.academic_context` uses it for CCE students. Nothing is moved between sessions. |
| 8 | **Course registration** | `registration.student_menu(student, session, semester)` over `catalogue.course_offer` (programme × level) and `catalogue.offering` (course × session × semester, unique). The session is chosen by the caller. | **Phase 2.** CCE studies in a session undergraduates have already finished, so CCE must have its own offerings (a stream on `catalogue.offering`), or CCE scores would land on undergraduate score sheets already approved for that session. Until phase 2, course registration refuses a CCE student with that reason. |
| 9 | **Finance** | `finance.fee_schedule` lines by session, level, entry mode, faculty, programme, fee group, semester, indigene; applicant fees per session (`admissions.applicant_fee`); one payment gateway and reference model. | Applicant fees for CCE stated separately (`admissions.route_fee`: application, portal charge, acceptance), used by the existing fee references. School fees (phase 2): lines with entry mode `CCE`; generic lines stop applying to CCE students so full-time fees never reach them. |
| 10 | **Student activation** | `people.intake_one(candidate)` — admission number, programme, entry session; screening answers become biodata. | Reused; it now keeps `entry_mode = 'CCE'`, sets `PART_TIME`, and the entry session is the CCE session the candidate was admitted for. |
| 11 | **Attendance** | Two: `registration.attendance` (per offering, present/absent) for courses; `attendance.register/mark` (PRESENT/ABSENT/LATE/EXCUSED, slots, locking) for JUPEB only. | Phase 2: the register/mark model opened to course offerings, used by CCE evening classes. |
| 12 | **Results** | Score sheets per offering and exam sitting, the approval chain, publication, amendments, carryovers. | Phase 2: CCE offerings give CCE sheets of their own in the CCE session; nothing else changes. |
| 13 | **Matriculation** | Formats (`people.matric_format`), series (`people.matric_series`, transaction-safe numbering), batches. | Phase 3: a CCE series/format configured, never hard-coded. |
| 14 | **RBAC** | Offices (`ref.office`, authority `OFFICE_<code>`), scope by office (`OfficeScope`), every rule enforced in the database function or the controller. | New office **`cce` — Centre for Continuing Education** (scope: CCE records only). The prompt's permissions map onto offices: see C. |
| 15 | **Documents** | `credentials.issued` (signed, versioned letters), `lib/document` (PDF in the browser, branded). | The admission letter carries the route, study mode and the Centre. |
| 16 | **Academic Office dashboard** | Menu `academic` with Admissions, Students, Reports groups. | A **CCE Management** group added. |
| 17 | **Timetable** | `catalogue.class_slot` (weekday, start, end, venue, kind) per offering; no fixed periods. | Phase 2: evening slots on CCE offerings; the times are whatever the Centre enters. |
| 18 | **Reporting** | Admission pipeline counts, registers, cohort positions (`people.academic_position`, V331). | CCE counts on the CCE desk now; cohort positions use the route's duration and session in phase 2. |

---

## B. The design, decided

1. **One student record.** No CCE tables duplicate `people.student`, finance, results or attendance. The CCE tables are the
   list (what JAMB sent), the review of each application, the route and its session mapping, and the programme × route terms.
2. **The session is resolved, never assumed.** `policy.route_session(route)`; `policy.resolve_session(route, study_mode,
   programme)`; a CCE candidate is filed under the CCE session chosen at import (default: the current CCE session); the
   student's entry session is that session and stays so.
3. **The list decides who may apply.** A number not on the committed CCE list cannot open a CCE application; the candidate
   proves who they are with the JAMB number and the date of birth on the list (so a number read off a notice board is not
   enough), and only while the Academic Office has the CCE application window open.
4. **Separation of duties.** The Centre reviews, asks for documents or verification, and recommends; an application is
   approved by someone other than the officer who recommended it (the Director of the Centre or the Academic Office); the
   Academic Office publishes the admission list. Every step is a database function under the signed-in officer, written to
   the review's own history and the audit spine.
5. **Six years is configuration.** `policy.study_route.default_duration_years = 6`; a programme may differ in
   `ref.programme_route.duration_years`. Expected completion = the CCE entry session + duration − 1 (+ deferments), never the
   undergraduate session; six years elapsing graduates nobody.

---

## C. Offices and permissions

| Permission (as asked) | Who |
|---|---|
| VIEW_CCE_CANDIDATES, VIEW_CCE_APPLICATIONS, VIEW_CCE_ADMISSION_LIST, VIEW_CCE_STUDENTS, VIEW_CCE_REPORTS, VIEW_CCE_IMPORT_HISTORY, VIEW_CCE_AUDIT | `cce`, `academic`, `registrar`, `super` |
| UPLOAD_CCE_CANDIDATE_LIST, IMPORT_CCE_CANDIDATES | `academic`, `super` |
| MANAGE_CCE_SESSION, programme × route terms, the application window | `academic`, `super` |
| REVIEW_CCE_APPLICATIONS, VERIFY_CCE_DOCUMENTS, RECOMMEND_CCE_ADMISSION | `cce`, `super` |
| APPROVE_CCE_ADMISSION | `cce` or `academic` — never the officer who recommended it |
| PUBLISH_CCE_ADMISSION | `academic`, `super` |
| EXPORT_CCE_REPORTS | the viewers above |

A `cce` officer sees CCE candidates, applications and students only — not the University's other students.

---

## D. Phases

**Phase 1 — V379 (this change): the route, the session, the list and admission.**
Office `cce`; `study_mode` and route `CCE` on the student and the candidate; `policy.study_route` with the session offset
and override; `ref.programme_route`; `policy.session_before`, `route_session`, `resolve_session`; the CCE list (template,
upload, column reading, validation, preview, commit, history, error report, withdrawal of a listed candidate); the CCE
application window; CCE applicant registration (JAMB number + date of birth); the application (biodata, contact, O'Level in
one or two sittings, documents, passport, programme confirmation, review and submission, acknowledgement); the Centre's
review (UNDER_REVIEW, DOCUMENTS_PENDING, VERIFICATION_REQUIRED, RECOMMENDED, APPROVED, NOT_ADMITTED, REJECTED) and the
Academic Office's publication (ADMITTED); CCE applicant fees; acceptance; the admission letter; intake onto the register as
a CCE, part-time student in the CCE session; the student's dashboard session; the Academic Office's CCE Management menu and
the Centre's desk; counts by status.

**Phase 2a — V380 (built): the CCE session in operation.** A stream on course offerings (the Centre's classes in the CCE
session), course registration through the engine on the CCE calendar and windows, the CCE course load, the evening timetable,
attendance on the register/mark model, CCE school-fee lines in use. See F.

**Phase 2b — still to build.** Examinations and CBT eligibility in the CCE session (an examination session of the CCE
stream), score sheets and the result chain on CCE classes, cohort positions and expected graduation from the route, deferment
on the CCE calendar.

**Phase 3 — the rest of the life cycle.** CCE matriculation series, transcript lines (study mode, route), graduation and
spillover reports, full CCE reporting with the mapped undergraduate session, old-portal CCE students imported.

---

## E. Phase 1 as built (V379)

**Screens.** Academic Office → *CCE Management* (`/cce`, `/cce/upload`, `/cce/imports`, `/cce/candidates`, `/cce/applications`,
`/cce/processing`, `/cce/admission-list`, `/cce/students`, `/cce/programmes`, `/cce/session`, `/cce/reports`, `/cce/history`);
the Centre for Continuing Education's own menu over the same screens (office `cce`, demo account `demo.cce`); the Bursar's
*CCE Applicant Fees* (`/cce/fees`); the public `/cce/apply`; the CCE applicant's `/applicant/cce` (menu `cceapplicant`, no
Post-UTME items), with the ordinary *Admission Status*, *Accept Your Offer* and letter; the CCE window on the Director of ICT's
*Application Windows*; the student dashboard's CCE line (part-time, the Centre, the CCE session beside undergraduate's, the
expected completion).

**API.** `/api/v1/cce/*` (module `cce`, `CceDeskController`): `overview`, `session-mapping` (GET, PUT), `programmes` (GET, PUT
`/{code}`), `batches` (GET, POST preview; `/{id}`, `/{id}/rows`, `/{id}/report.csv`, `/{id}/commit`, `/{id}/discard`),
`candidates` (+ `/{id}/standing`), `applications` (+ `/{id}`, `/{id}/documents/{doc}`, `/{id}/documents/{doc}/review`,
`/{id}/act`), `admission-list`, `publish`, `students`, `history`, `fees` (GET, PUT). The applicant's: `POST
/api/v1/applicant/cce/lookup`, `POST /api/v1/applicant/cce/register` (public, limited per connection); `GET /me/cce`, `PUT
/me/cce/biodata`, `PUT /me/cce/olevel`, `POST /me/cce/programme`; documents, fee references and submission through the ordinary
`/me/documents`, `/me/fee-references`, `/me/submit`. `GET /api/v1/public/application-windows` carries `cce`.

**Codes.** `CCE_SESSION_OFFICE`, `CCE_SESSION_REASON`, `CCE_SESSION_UNKNOWN`, `CCE_PROGRAMME_OFFICE`,
`CCE_PROGRAMME_NOT_UNDERGRADUATE`, `CCE_OFFICE`, `CCE_LIST_ALREADY_LOADED`, `CCE_LIST_NOT_PREVIEW`, `CCE_LIST_ADMITTED`,
`CCE_NOT_LISTED`, `CCE_REGISTERED`, `CCE_PROGRAMME_CLOSED`, `APPLICATION_CLOSED`, `CCE_DATE_OF_BIRTH`, `CCE_OLEVEL_*`,
`CCE_NOT_EDITABLE`, `CCE_INCOMPLETE`, `CCE_DOCUMENTS_UNVERIFIED`, `CCE_OLEVEL_CREDIT`, `CCE_APPROVE_OWN`, `CCE_PUBLISHED`,
`CCE_NO_CHECKING_FEE` (no longer raised since V404), `CCE_FEE_NOT_STATED`, `CCE_FEE_FIRST` (V404), `STUDENT_ROUTE_LOCKED`, `STUDENT_ROUTE_REASON`.

**Fees.** A CCE student is charged only the school-fee lines the Bursary states for entry mode `CCE`: a line naming no entry
mode is the full-time students' (the undergraduate fees of the very session CCE runs in included) and never reaches a CCE
student (`finance.charges_of_as`, `session_fee_total`, `due_for_semester`, `fee_stated`, `fee_sums`); the fee-structure upload
takes `CCE` as an entry mode; and a session before the portal's fee schedule began counts as "stated" only for students billed
on the old portal, never for a CCE student. The student's fees page lists only the sessions whose lines are theirs.

**Decided by default (say if the University wants otherwise).** The applicant proves who they are with the JAMB number *and*
the date of birth on the list (a number read off a notice board is not enough); a list row without a date of birth is not
loaded. The approving officer is never the recommending officer; the Director of the Centre or the Academic Office approves;
the Academic Office publishes. A CCE applicant needs no checking window of the Director of ICT's; since V404 they pay the CCE
admission checking fee the Bursary states, once the Centre's outcome is published (see H). The Centre's review is the screening, so the online screening is not asked of a CCE applicant. The
passport is a JPEG (it goes on the CCE admission letter). Course registration refused a CCE student until phase 2 gave CCE
its own offerings in the CCE session (V380); since V794 the classes open as the student's registration is read (section O).

**Tests.** check.sql — the V379 property (the whole path in the database; 223 properties with V383); `CceIT` (the whole path through the API, with the office and
identity refusals); the applicant, admission, status-checking, window, student-portal, offers and calendar ITs unchanged;
`admission-letter-pdf.test.ts` (the CCE letter).

---

## F. Phase 2a as built (V380)

**The stream.** `catalogue.offering.stream` is `REGULAR` (every existing class) or `CCE`; a course has one class per session,
semester and stream (`UNIQUE (course_code, session, semester, stream)`). Every lookup of a class by course, session and
semester names its stream — the menu (`registration.student_menu` offers a CCE student only CCE classes and a full-time student
only full-time ones), the full-time openings (`open_course_registration`, the catalogue's live-course openings, the GST office's,
the allocation import, the legacy results import), the HOD's allocation desk and counts, the dean's and provost's counts, the CBT
offering list, the support desk's course search (the student's own stream) and the class list (`?stream=`, `REGULAR` unless
asked). The database refuses a registration entry whose class is not the student's stream (`REGISTRATION_STREAM`), and the
support desk's checks refuse it before that (`OFFERING_PERIOD`).

**The CCE calendar.** `policy.route_semester` (route, session, semester: state `NOT_YET_OPEN`/`OPEN`/`CLOSED`, lectures,
registration, late registration, examinations), set by the Centre or the Academic Office (`policy.set_route_semester`); opened
only in the CCE session; set for the CCE session and the one after it; a change to a semester already set says why; every change
in the route's history. The student's calendar (`registration.calendar_semester`, `open_semester`, `add_drop_open(student, …)`,
`semester_closed`) is the CCE calendar for a CCE student and the full-time calendar for every other; the missed semesters that
lead to a voluntary withdrawal are read from it. `policy.archive_session` refuses a session the CCE session still studies in.

**The windows.** `CCE_COURSE_REGISTRATION` and `CCE_SCHOOL_FEES_PAYMENT`, the Directorate of ICT's, beside the full-time
two on Portal Windows (`policy.window_type_for(student, type)`); unset, each is open and the CCE calendar decides. A CCE
student's gate (`registration.cce_gate`): the Centre's classes set up, then the CCE window if ICT set one, else the calendar (since V794 the first test applies only where no class exists and none can open for the student: section O).
The late registration and late payment fees read the student's own window. ICT's notices reach only the window's students.

**The course load.** `policy.route_level_limit` — the units a CCE student registers within per level, stated by the Academic
Office (`policy.set_route_level_limit`, with the instrument); none is seeded, so until one is stated the University's
`policy.level_limit` applies. Every reader of the range goes through `registration.unit_limit(student, level)`: submission,
add, the support checks, the HOD's approval and the approvals desk, the student's registration screen and probation ceiling.

**The classes.** `catalogue.cce_open_classes(session, semester)` opens a class for every course an active CCE programme offers in
that semester (for a track still carrying a CCE student, or any track) and every carry-over a CCE student owes from it;
`cce_add_class` adds one; `cce_withdraw_class` withdraws one nobody has used (no registration, sheet, register, material,
examination or record refers to it). The Centre allocates the lecturer and second examiner (any lecturer of the University) with
`catalogue.allocate_offering`, whose load and automatic score sheet now keep to the class's own stream; the HOD's allocation
desk refuses a CCE class (`ALLOC_CCE`).

**The evening timetable.** `policy.route_period` — the periods offered as quick picks (seeded with the University's four
examples, 4–6, 5–7, 6–8 and 7–9 pm, as data the Centre edits or retires); a lecture may be at any time. A CCE class's slots are
the Centre's or the Academic Office's (`CCE_SLOT_OFFICE`); no venue or lecturer is in two CCE classes at once
(`CCE_SLOT_VENUE_CLASH`, `CCE_SLOT_LECTURER_CLASH`, the check serialised per session and semester so two lectures saved at the
same moment cannot both pass); `catalogue.cce_clashes` reports what is left (a lecturer allocated after the slots, a
programme-level's two core classes at once, a venue on the full-time timetable of the undergraduate session).

**Attendance.** `attendance.register` opened to course classes (context `COURSE`, the class as the subject, a slot of the class
as the lecture): present, absent, late, excused; a saved mark corrected with its reason; locked by the lecturer; reopened by the
Centre or the Academic Office with a reason. The class list is the students registered on the class (submitted, approved or
locked). `attendance.course_summary` (a student's classes), `attendance.course_report` (by stream, session, semester, faculty,
department, programme, course and date range) and the Centre's policy (`attendance.set_cce_policy`: a minimum — none unless the
Centre sets one — a warning band, the lectures before judging, and whether students read their own attendance). The department's
attendance screen for full-time classes keeps `registration.attendance`.

**Fees.** An uploaded fee structure replaces only the lines of its own kind (`finance.import_fee_structure`): a CCE structure the
CCE lines, a full-time structure every other line; the Bursar's page states CCE lines (entry mode CCE), filters full-time and CCE
lines, uploads a cross-tab as the CCE structure, and clears one kind (`?kind=CCE|FULL_TIME`). Until V805 the GST/EPS fee was the
full-time students' (`finance.gst_eps_rows`, `gst_population`, the GST runs read full-time classes only) and a CCE student's GST and
EPS courses were registered without it; from V805 a CCE student owes and pays it as every undergraduate does (section P). The student's dashboard and registration screen say when the CCE fees are not yet stated.

**Screens.** The CCE desk: `/cce/calendar` (and the course load), `/cce/classes`, `/cce/timetable`, `/cce/registrations`,
`/cce/attendance`, `/cce/school-fees` (the Bursar's too); a lecturer's `/cce/teaching` (CCE Evening Classes: the classes, the
class list, each lecture's register); the lecturer's *My Teaching* marks CCE classes; Portal Windows shows the CCE windows; the
HOD's dashboard counts the department's CCE registrations awaiting approval in the CCE session; the student's registration,
dashboard, timetable and attendance read the CCE calendar, windows and registers.

**API.** `/api/v1/cce/calendar` (GET; PUT `/{session}/{number}`), `/course-load` (GET; PUT `/{level}`), `/classes` (GET, POST;
`/open`, `/{id}/withdraw`, `/{id}/teaching`, `/{id}/slots`, `/{id}/slots/{slot}/end`), `/lecturers`, `/courses`, `/timetable`,
`/periods` (GET, PUT), `/registrations`, `/attendance` (GET; PUT `/policy`; POST `/registers/{id}/unlock`), `/school-fees`;
`/api/v1/cce/teaching` (GET; `/classes/{id}`, `/classes/{id}/registers`, `/registers/{id}`, `/registers/{id}/marks`,
`/registers/{id}/lock`). `/api/v1/finance/sessions/{s}/{y}/schedule/clear?kind=`. `/api/v1/registration/class-list?stream=`.

**Codes.** `REGISTRATION_STREAM`, `CCE_CALENDAR_SEMESTER`, `CCE_CALENDAR_STATE`, `CCE_CALENDAR_SESSION`, `CCE_CALENDAR_DATES`,
`CCE_CALENDAR_REASON`, `CCE_CLASS_SEMESTER`, `CCE_CLASS_SESSION`, `CCE_CLASS_COURSE`, `CCE_CLASS_NOT_CCE`, `CCE_CLASS_REASON`,
`CCE_CLASS_IN_USE`, `CCE_LECTURER`, `CCE_PERIOD_TIMES`, `CCE_PERIOD_LABEL`, `CCE_SLOT_OFFICE`, `CCE_SLOT_TIMES`,
`CCE_SLOT_VENUE_CLASH`, `CCE_SLOT_LECTURER_CLASH`, `CCE_LOAD_LEVEL`, `CCE_LOAD_RANGE`, `ATT_OFFERING`, `ALLOC_CCE`, and the CCE
reason of `SESSION_ARCHIVE_REFUSED`.

**Decided by default (say if the University wants otherwise).** The Head of Department of the programme approves a CCE
registration, as every other; the Centre allocates the lecturers of its classes; a CCE class's register lists the students whose
registration is submitted, approved or locked (so the first lectures are marked before approval); the CCE calendar and the
attendance policy are the Centre's or the Academic Office's, the CCE course load the Academic Office's; no minimum attendance
and no CCE course load are invented; the four evening periods are seeded as editable data; the GST/EPS fee did not reach a
CCE student (the Bursary was to state any such charge as a CCE line) — reversed by V805 on the owner's word (section P).

**Kept apart on purpose until phase 2b.** Examination sessions, the score sheets they release, CBT offerings and the
allocation's automatic sheet stay on full-time classes (`stream = 'REGULAR'`); results of CCE classes, CBT for CCE, cohort
positions on the route and deferment on the CCE calendar come with the CCE examination step.

**Tests.** check.sql — the V380 property (classes, menu and the stream guard, calendar and windows, the course load, timetable
and clashes, the register, fee structures by kind, the late fee and GST fee, examination sessions, archiving; 224 with V383);
the V379 property's registration gate now reads the Centre's classes. `CceClassesIT` (the whole of it through the API, rerunnable
on one database). Every IT that upserts a class names the new key.

## G. Phase 2b and 3 as built (V381)

**Examinations on the one chain.** `assessment.exam_session.stream` (REGULAR | CCE; the unique key is now session, semester,
kind and stream): ICT sets a CCE examination session beside the full-time one of the same session, semester and kind, on the
same Examination Sessions screen ("Students: CCE (part-time)"). Opening, releasing sheets and the allocation's automatic sheet
read the class's own stream; a trigger refuses a score sheet against the other stream's session (`EXAM_STREAM`). The sheets move
on the same desks; the broadsheet, the Senate schedule and a Senate minute read one stream at a time (`?stream=CCE`; the full-time
students' by default), and the results desk tags a CCE sheet. The student's examination card lists the papers of the student's own
stream in the CCE session; CBT lists the Centre's classes beside the full-time ones, marked.

**Attendance and the examination.** `attendance.policy.bars_exams` — off unless the Centre (or the Academic Office) turns it on,
and refused without a minimum (`CCE_ATTENDANCE_BAR`). Where it is on, `attendance.exam_bar` names a student below the minimum:
CBT refuses them at the start (`CBT_ATTENDANCE`), the card marks the paper "Barred: attendance" (on screen and on the PDF), and
an excused lecture is not counted against anyone. Nothing is invented: no minimum, no bar, by default.

**Progression.** The academic position reads a CCE student in the CCE session (`policy.route_session('CCE')`), on the programme's
CCE length and final level (`ref.programme_route_terms`), with spillover counted past it; six years passing graduates nobody.
The stored position of every CCE student is recomputed when V381 runs, and again whenever the CCE session mapping, the route's
default length or a programme's CCE terms change (`people.refresh_route_positions`).
Deferment dates come from the CCE calendar (`people.period_start`, `period_end`, `deferment_return`); the programme timeline and
the deferment tick read the CCE semesters. The Centre's desk has **Examinations** (its exam sessions and where each CCE class's
sheet stands) and **Progression** (each CCE student's entry, length, expected completion, spillover, registration now).

**Matriculation.** `policy.study_route.matric_series` and `matric_segment`, set by the Registry or the Academic Office on the
Matriculation number format screen (Study routes) with a reason kept in the route's history (`people.set_route_matric`;
`CCE_MATRIC_SERIES`, `CCE_MATRIC_SEGMENT`, `CCE_MATRIC_REASON`). A segment, when set, is printed after the University code
(MOAU/CCE/…); a series, when set, gives the CCE students their own run, drawn under the same lock as every series. Blank: the
programme's series and no segment, as for everyone. Numbers already issued never change.

**Records.** The statement and transcripts carry the study mode, the route and the CCE length (a full-time record is unchanged);
the old-portal student upload reads a route or study-mode column and brings such a student over as CCE and part-time.

**Departments reach their own classes.** The class register and timetable endpoints (`/api/v1/registration/offerings/{id}/…`)
now check the class: a lecturer reaches the classes they teach, a department or faculty office its own department's or faculty's,
the University's offices any — another department's class is refused (`SCOPE_DEPARTMENT`), a lecturer not teaching it 403. A CCE
class's attendance is taken on its register (`ATT_CCE_REGISTER`).

**API.** `/api/v1/cce/exams`, `/api/v1/cce/progression`; `/api/v1/cce/attendance/policy` takes `barsExams`;
`/api/v1/results/exam-sessions` takes `stream`; `/api/v1/results/broadsheet|senate?stream=`; `/api/v1/results/senate/minute`
takes `stream`; `/api/v1/matriculation/config` lists `routes`, PUT `/routes/{code}`.

**Tests.** check.sql — the V381 property (sheets by stream, the stream guard, the card, the bar, the position and spillover,
deferment dates, the matriculation series and segment, the statement, the import; 226). `CceExamsIT` (through the API,
rerunnable). `StudentPortalIT` now acts as the Head of the course's own department.

---

## H. CCE applicant fees and documents (V404)

**Three fees, all the Bursary's.** Bursary → *CCE applicant fees* (`/cce/fees`) states, per CCE session, the application fee
(with any portal charge), the **admission checking fee** and the acceptance fee (`admissions.route_fee.checking_fee`;
`admissions.set_route_fee(session, route, application, portal, acceptance, checking)` — a statement without the checking fee is
refused, `CCE_FEE_AMOUNT`; only the Bursar or super). A session without its own statement carries the last stated one, as
before. Nothing in the code states an amount: for the University's figures (application ₦10,000, checking ₦3,000, acceptance
₦10,000) the Bursary enters them once per session. A row stated before V404 has no checking fee: owed, and not payable until
the Bursary states it — the applicant is told so on Admission Status.

**The order an applicant follows.** The Academic Office loads the CCE list → the listed candidate registers with the JAMB number
and date of birth and signs in → **pays the application fee first** → the form opens once the payment is confirmed (or at once
where the Bursary charges nothing): details, O'Level, documents, programme → submits → the Centre reviews and the Academic
Office publishes → **checking opens to the applicant when the outcome of their application is published**; they pay the
admission checking fee once and read the outcome → accept and pay the acceptance fee. Before the fee, the form and the document
upload are refused (`CCE_FEE_FIRST`, in `admissions.cce_require_editable` and the applicant API). Before publication, the
checking fee is refused (`ADMISSION_CHECKING_CLOSED`), so nobody pays to read "not yet decided".

**Documents.** The passport (JPEG), the O'Level result of each sitting, the **birth certificate** (or declaration of age) and the
**certificate of state of origin** — all required before submission (`admissions.cce_application_problems`). Applications
submitted before V404 keep what they have; one the Centre sends back is completed under these rules.

**One engine.** CCE checking runs through the ordinary admission status checking (`admissions.status_checking`,
`new_fee_reference` kind `CHECKING`, `confirm_fee`, `admission_status_checked`): no second payment or verification path.

**Tests.** check.sql — the V379 property restated (fee first, the two certificates, checking closed until published, the
checking fee paid to read), and the V404 property (the three fees and their refusals, fee-first, the documents asked, a fee of
nothing, a checking fee never stated; 244). `CceIT` follows the same path through the API.

---

## I. Readiness, missing documents and the checking fee named (V412)

**Go-live readiness.** A *CCE admission* panel for the CCE session (`admissions.cce_readiness`): the three CCE applicant fees
stated by the Bursary (application, admission checking, acceptance), the CCE list loaded, programmes offered to CCE, and the
CCE application window. Fees not stated are *blocking* once CCE is in use (a list loaded, the window open or applications
filed) and a warning before that. `/api/v1/platform/status` carries `cce` (session and yes/no answers only), as last read: at most five minutes old, read in the
background and never on every probe (`readinessReadAt` says when).

**Missing documents.** The Centre's applications list has a *Documents* column: how many required documents an application
lacks (`admissions.cce_missing_documents`: not uploaded, or rejected) and how many wait to be checked. On an application,
*Ask for the missing documents* sends it back to the applicant naming exactly those (`admissions.cce_ask_missing`, the
review's own REQUEST_DOCUMENTS step: the Centre only; `CCE_NOTHING_MISSING` when nothing is). *Ask for missing documents* on
the list does it for every submitted or reviewed application of the session (`cce_ask_missing_all`); a recommended one is
left for the Centre to ask on the application itself, so no recommendation is undone in bulk. This is how applications
submitted before V404 are asked for the birth certificate and the certificate of state of origin.

**Wording.** A CCE applicant's checking receipt, email and SMS say "CCE admission checking" (`confirm_fee`), and the receipt
PDF names the CCE fee. The Director of ICT's admission checking report and totals are the Post-UTME, Direct Entry and transfer
applicants' (`status_checking_rows(session)`; the CCE ones with `status_checking_rows(session, true)`); the page says how many
CCE applications of the session are left out.

**Tests.** check.sql — the V412 property; `CceIT` (nothing missing is refused, the session ask asks nobody, a lecturer is
refused, readiness reads the CCE fees).

---

## J. What is owed, collected and outstanding; the current session (V414)

**The applicant's page** opens with *What you still have to do* (`admissions.cce_outstanding`), in order: the application fee
(until it is settled), the form (while it is their draft), what the Centre asked for, the CCE admission checking fee (once the
outcome is published; owed and not payable while the Bursary has not stated it), the acceptance fee (once the offer is read,
unless declined or lapsed). Nothing outstanding says so, and why. The printed acknowledgement lists every fee paid with its
receipt number and reference, and every document with where the Centre has it (accepted, to replace, not yet checked).

**The Bursary's dashboard** shows the CCE applicant fees of the CCE session on its desk (set, not set, carried), and a warning
when CCE is in use and the fees — or the checking fee alone — are not set, with *State the CCE fees*. `/api/v1/cce/fees`
carries `readiness` (V412's `cce_readiness`).

**The Centre's reports** carry *CCE applicant fees collected*: application, admission checking and acceptance, how many paid
and how much, by programme and by day, between two dates if given, with an Excel export (`GET /api/v1/cce/reports/fees`; the
Centre, the Academic Office, the Registry and the Bursary read it).

**The current session.** `policy.university_current_session()` is the CURRENT session; else the latest CLOSED or ARCHIVED;
else the PLANNED session whose dates hold today; else the latest PLANNED — never a DRAFT or CANCELLED one. The CCE session
(`policy.route_session`) follows it.

**Tests.** check.sql — the V414 property; `CceIT` (outstanding first and last, fees collected, receipts, the fee screen's
readiness).

---

## K. Reminders to CCE applicants (V418)

An applicant who stops with a step outstanding (V414's `admissions.cce_outstanding`) is reminded of the earliest one, by
email and — where the rule says — SMS, with the link to the page for that step: the application fee and the form (the CCE
application), what the Centre asked for, the CCE admission checking fee (Admission Status), the acceptance fee (Accept your
offer). Each morning at 10:30 (Africa/Lagos) the API sends the reminders due (`admissions.cce_send_reminders`, job
`CceReminders`); the Centre can also send them at once.

**The rules** (`admissions.cce_reminder_rule`, the Centre's or the Academic Office's): per step, on or off, the first reminder
so many days after the step began (the account opened; the fee settled; the Centre asked; the outcome published; the offer
read), then every so many days, at most so many times, SMS or email only. Seeded: the fees 2 / 3 / 3, the form and what the
Centre asked 3 / 4 / 3, all by SMS too. At most one reminder a day to anyone; the application fee and the form only while
the CCE application window is open; a fee only once the Bursary has stated it; nobody withdrawn from the list, rejected or
not admitted. Every reminder is logged (`admissions.cce_reminder_log`: the step, when, by SMS too, by the schedule or by the
Centre).

**Screen.** The Centre's *Admission Processing* page: the rules (and *Change*), who is due now, what was sent, and *Send the
due reminders now*. API: `GET /api/v1/cce/reminders`, `PUT /api/v1/cce/reminders/{step}`, `POST /api/v1/cce/reminders/send`.

**Tests.** check.sql — the V418 property (due after the days, email and SMS with the link, not twice a day, not before the
interval, not beyond the times, not while off or the window closed, the form once paid, the offices); `CceIT`.

---

## L. Who is waiting on the applicant; a payment confirmed in error (V420)

**The Centre's list** has a *Waiting on the applicant* column and filter (`?waiting=ANY` or a step — `APPLICATION_FEE`,
`FORM`, `CENTRE_ASKED`, `CHECKING_FEE`, `ACCEPTANCE_FEE`): the same `admissions.cce_outstanding` the applicant reads, so the
Centre can telephone those the reminders have not moved. An application shows *What the applicant still has to do*, each
step with how often and when the applicant was last reminded of it, beside their phone and email.

**A payment confirmed in error** (a bank payment confirmed against the wrong applicant's reference) is reversed by the
Bursary on Payment Investigation — see [applicant-fee-reversal.md](applicant-fee-reversal.md). A CCE applicant whose
application fee is reversed finds the form shut again until the fee is paid.

---

## M. CCE students uploaded from the old portal (V790)

The Centre's part-time students of earlier intakes come over on **Records → Migrate from Old Portal**. A student is filed
`entry_mode = CCE`, `study_mode = PART_TIME`, ACTIVE, and every place that counts the Centre's students (the desk's *Students* and
*Programmes*, the classes and register counts, the fee lines, the portal windows) reads that entry mode.

**What went wrong before V790.** The **Student biography (full)** tab did not know CCE: it read an Entry Mode of CCE as nothing it knew and
filed the student UTME and full-time, so the Centre counted none of them (the part-time Philosophy students of the 2022/2023 intake, 29
November 2026). The **Students (core only)** tab has read CCE since V381, but it could not put a student right afterwards: an upload leaves an
existing student's mode as it stands.

**What makes a row CCE.**

| Tab | A row is a CCE student when |
|---|---|
| Student biography (full) | its **Entry Mode** is CCE (or *Part time*, or reads *continuing education*); or, where the Entry Mode is silent or UTME, its **Route** (or *Admission Route*) names CCE or continuing education, or its **Study Mode** says part-time. A Direct Entry, Transfer, JUPEB, Sandwich or postgraduate row with a part-time Study Mode is that student, not a CCE one; a postgraduate programme's row is never CCE (`people.upload_states_cce`) |
| Students (core only) | as V381 read it: the Entry Mode, the Route or the Study Mode says so, whatever the Entry Mode (unchanged) |

**What an upload does with such a row.**

| The file says CCE | A student not on the portal | A student on the portal filed UTME | A student already CCE |
|---|---|---|---|
| either tab | filed CCE and part-time, by any migrating office | re-filed CCE and part-time — only when the upload is the Academic Office's or the Registry's (`academic`, `registrar`, `dregistrar`, `super`) and `people.cce_refile_blocker` finds no reason not to | stays CCE |
| the file says nothing of CCE | filed as the row says | as it stands | stays CCE (a row never moves a student off the route) |

`people.cce_refile_blocker(student)` says in words why a student is **not** re-filed; null means the upload may. A student is moved onto
the CCE route only by the Academic Office or the Registry — V379's guard stands, and the maintenance setting stands in for the office as it
does there — with the reason V379 asks for, only when filed UTME and ACTIVE, not matriculated by the portal (`matriculation_run` empty), with no
placement the portal recorded, and with none of the traces of a student who has studied or paid as a full-time student: a course
registration, a SIWES registration or Summer selection, a result, a computer-based test, a payment or wallet entry, a hostel allocation,
a deferment, a graduation record. A session enrolment is **not** one (the Registry's *Enrol current session* writes one for every active
student, so it would shut out every student an upload made). Any other student is left as filed and told.

**The preview says so.** Before a biography or students file goes up, the upload preview counts the CCE rows it reads like the upload will:
the new CCE students it files (*New students … of them CCE*, `newCce`), a re-filed student as a change of *entry mode* (red, as any change of
programme or mode is); a student the upload will **not** re-file is listed as *entry mode held* with the reason, in the downloadable list of
changes, and the page says how many (`cceHeld`). An upload by another office (ICT, Records, a Database Operator) therefore skips no row and
leaves a student already on the portal as filed; **the Registry or the Academic Office uploads the same file again to move them**.

**The position follows the route.** A student's stored position (`people.academic_position`: expected completion, the programme's length)
reads the route; the trigger that keeps it fresh now also watches `entry_mode` and `study_mode`, so a student moved onto CCE — by an
upload, or by the Academic Office on the student's edit page (study mode first, then entry mode) — has the Centre's six years, not the
programme's four, at once.

**Where the Centre's students show.** The desk's *CCE students* tab lists one session's entrants (the Centre's current session) unless *every
session* is ticked; it says how many CCE students (matching the search) the register holds in other sessions, so an earlier intake is not mistaken
for missing. On the *Overview*, the **STUDENTS** tile is the register's count — the Centre's students in every session, admitted, active or on probation —
and opens the list of every session; **ENTERED THIS SESSION** is the admission funnel's last stage for the session picked (those admitted for that
session, with the acceptances and matriculations beside it: pick the intake's own session to see an earlier intake there), and the by-programme table
is the JAMB list's, in which an uploaded student never appears.

**Filing a Centre file.** Use the Student biography (full) tab with *Entry Mode* `CCE` (or *Entry Mode* `UTME` and a *Study Mode* column of
`Part time`); the *Programme* is the programme's code or its exact name; the *Entry Session* is the session of admission (`2022/2023`). A
student's matriculation number is required (a JAMB number in its place is set aside).

---

## N. The matriculation number says CCE (V792)

The Centre's students carry their own numbers: the old portal's **`BSU/CCE/PT/<department>/<yy>/<number>`** (for example
`BSU/CCE/PT/PHL/22/418` — the parts `CCE` and `PT` one after the other) and, once the Registry sets the CCE route's **segment** on the matriculation
screen (`policy.study_route.matric_segment`, printed after the University code: `MOAU/CCE/…`, section F), the portal's own. Either states CCE **on its
own** (`people.matric_states_cce`; any case). The old portal's pair is always read, whatever the Registry configures; the route's *series* (`matric_series`)
is a numbering run that never appears in a number and is not read.

- **The uploads.** The Student biography and the Students tab, and their preview, file a new student with such a number CCE and part-time whatever the
  Entry Mode column says (the old portal's export said UTME, and an explicit Direct Entry, Transfer, JUPEB or Sandwich is overridden too: the number is
  the University's), and re-file one already on the portal exactly as a file that states CCE does (section M: the Academic Office or the Registry uploading
  it, and the student with none of the traces of full-time study). A number never files a postgraduate programme's row CCE, on either tab; a department
  that happens to be coded CCE (`MOAUM/CCE/22/0001`) is not the series, which needs the `PT` part (or the Registry's segment). A file's number has the
  matric shape the uploads already require (slashes between the parts).
- **The register as it stands.** `people.repair_cce_by_matric()` ran once when V792 was applied: every student on the register with such a number, filed
  UTME and full-time and active, whom `people.cce_refile_blocker` finds nothing against (section M), was filed CCE and part-time, each re-checked at the
  update and their positions refreshed together — the students an earlier upload had filed full-time are counted without another upload, whichever office
  uploaded them. The migration is the Academic Office's actor, with a reason, as the route guard of V379 asks. A student it did not move has a registration, a
  result, a payment, a hostel place or another trace of full-time study, or is on probation (only an active student is moved); the Academic Office moves
  such a student on the student's edit page (study mode first, then entry mode), with a reason.
- **The desk.** The Overview's STUDENTS tile now counts them (section M).

## O. A CCE student's courses are their programme's at their level (V794)

The Centre's students register on the courses **their programme carries at their level** (the programme's course structure, `catalogue.course_offer`:
programme × level — the list a full-time student of that programme and level reads), as **classes of the Centre's stream** (`catalogue.offering.stream =
CCE`, section F). What was missing was the class: the student's own registration page opens the classes of their level as it is read
(`registration.open_student_classes`, V655) but judged the *session* by its undergraduate state and refused one that is **CLOSED** — and the CCE session
is, by its own rule, the undergraduate session minus one (`policy.route_session('CCE')`): it is closed on the undergraduate calendar the moment the
Centre's students can register in it. So for a CCE student nothing ever opened by itself; the gate read "opens when the Centre for Continuing
Education's classes for it are set up" until the Centre pressed *Open the classes* — and that button opened only the programmes **active on the CCE
route** (`ref.programme_route`), which a programme whose students were merely uploaded (the part-time Philosophy students of the 2022/2023 intake) is not.

- **The page opens the classes.** For a CCE student `registration.open_student_classes` judges the session with `registration.cce_session_ok` — on
  the calendar, not cancelled or merged, the CCE route's session or the one after it (the rule of `catalogue.cce_class_session`), whatever its
  undergraduate state — and the semester with the Centre's calendar and ICT's window (`registration.cce_calendar_gate`): once the Centre has opened
  the semester, the classes of the student's level's courses and of their carry-overs, taught in the semester, open as the page is read
  (`registration.student_class_candidates`, the one reading the opener, the gate and the Centre's button share). Never before the semester is open,
  never in another session, never in ICT Support's read-only view; a full-time or postgraduate student is judged as before.
- **The gate says what the calendar says.** `registration.cce_gate` says "the Centre's classes … are set up" only where no class of the semester
  exists **and** none can open for the student (no course of their programme at their level runs in the semester, the session is not the Centre's, the
  student is not on the register). A student whose courses can open is told what the Centre can act on: the Centre has not yet opened the semester,
  it is not yet open (and from when), it is closed, or the Directorate of ICT's CCE window is closed. The Centre's calendar and the window still decide
  **when** registration is open; this changes only that the classes no longer wait for the Centre to press a button.
- **The Centre's button agrees.** `catalogue.cce_open_classes` also opens the courses of the programme and level each CCE student is on, whether or not
  the programme is active on the route (a route programme still opens at every level). The desk's banner on *CCE course registration* now reports the
  calendar's and the window's word (`registration.cce_calendar_gate`), not one student's gate.
- **Allocation.** A class that opens this way has no lecturer and no timetable slot: the Centre allocates and schedules it as any other CCE class (the
  HOD's allocation desk still refuses a CCE class, `ALLOC_CCE`), and no score sheet follows until a lecturer is allocated and a CCE examination session
  of the semester is open with its sheets released. The Centre can withdraw a class nobody used (`catalogue.cce_withdraw_class`), but a class of a course
  that a CCE student's programme carries at their level opens again the next time one of them reads their registration while the semester is open:
  to stop it, take the course out of the programme's structure (or end it), not the class. The classes the Centre's *programmes* of the route reach at
  other levels are opened only by the button.
- **What the student still meets after the classes appear** (none of it changes here): the Centre's calendar for the session and semester; the CCE
  school-fee lines the Bursary states for the student's level (entry mode CCE) and the payments on the portal; the unit range (the University's until the
  Academic Office states a CCE course load, section F); and the level on the student's record. The list is the courses of the level the record shows.
  The record's level is moved by the undergraduate roll-over and by the level desk; the cohort engine's own reading of the level for a CCE student can
  differ from it, and the level desk shows both — check the level there when a list looks like the wrong year's.
- **Left out, said.** ICT Support's read-only view and the Registry's late-registration desk never open classes: until the student first reads their own
  registration page (or the Centre presses *Open the classes*) they show an open gate and an empty list for a CCE student, and for a semester the Centre
  has closed on its calendar no page opens anything — ask the Centre to open its classes. A GST or EPS course the student has already passed was not hidden from a CCE student's list as it is from a full-time one (the
  GST/EPS fee, and the reading that hides a passed course, were the full-time students'; `add by code` still refused it) — from V805 it is hidden alike (section P); the Summer semester and the
  SIWES fee remain as V756 and V777 left them for the Centre's students.

**Tests.** check.sql — the V794 block (six properties: the closed CCE session and a programme on no route; the calendar and the window; "classes … are
set up" only where none can open, the Centre's session; the full-time student as before; the Centre's button; the functions carrying the change) with the
new functions broken in turn (the carry-over leg of the shared reading is pinned by its text here and by the carry-over integration tests), and the V380 property's gate expectation moved (the semester open and the student's classes able to open: the gate is open);
`CceOwnClassesIT` (the whole of it through the API in a CCE session the undergraduate calendar has closed).

## P. The GST fee reaches CCE students (V805)

**Asked.** The owner's word of 7 December 2026, "GST PAYMENT SHOULD INCLUDE CCE PROGRAMME TOO", with a screenshot of the Bursar's GST
fee rule (*State the GST fee for 2024/2025*; the entry modes All entrants, UTME, Direct Entry, Transfer, JUPEB and Sandwich, no CCE).
V380 had left the Centre's students out of the GST/EPS fee on purpose (section F); V805 brings them in.

**Now.**
- **Owed as by everyone.** A CCE student owes the GST fee for the GST/EPS courses of their programme at their level, their GST/EPS
  carry-overs and the GST/EPS courses they register, exactly as a full-time undergraduate in good standing (`finance.gst_eps_rows`): a
  course passed before is not owed, a student in spillover owes nothing for the programme's courses, and one shown on the registration
  page or added as a carry-over is paid for first (`gst_payable_courses`, `gst_carry_payable`). The 400 Level exception of V645 (a final-year
  student who owes only for a lower-level GST course registers the rest unpaid) holds for them too (`registration.gst_history_only`).
- **On the Centre's classes.** A course is offered to a CCE student when the session runs it as a class of the Centre (stream CCE), the
  classes a CCE student registers on; a full-time class of it owes them nothing, and a class of the Centre owes a full-time student
  nothing. The Centre's classes open as the student reads the registration page or the Centre presses *Open the classes* (section O), so a
  CCE student is first asked for the fee there.
- **In the Centre's session.** A CCE student stands in the Centre's session (`policy.route_session('CCE')`, one behind the University's
  by default) — or in the later session they entered in, as the portal stands them (`StudentPortalService.sessionOf`) — so the fee they
  owe and pay is the one stated for that session, read at their level on the record. Any other session is read at the level of their
  registration there, as a past session is read for everyone: the Centre may open its classes a session ahead (the University's own,
  where a general rule usually stands), and a CCE student owes nothing there until registering in it — not even a carry-over the Centre
  runs there.
- **The fee.** The most specific live rule of the session prices a CCE student, as everyone. The Bursar states the Centre's fee on *Fee
  Setup → GST fee* for the Centre's session with **entry mode CCE** (now offered; `finance.gst_fee` and `finance.state_gst_fee` accept it):
  such a rule reaches no full-time student. A rule with no entry mode (*Every undergraduate*) prices CCE students too, and, stated for the
  Centre's session, it also prices every full-time student who owes GST in that session (their registrations of it), as it always did —
  so the panel names the Centre's session and, on it (when it is not the University's current one), warns before such a rule with how many
  full-time students owing GST there have no fee stated (once a rule for CCE is in effect, it says the CCE students stay at it). The
  Bursar's panel and the GST/EPS desk name a fee for the session only when a rule reaches every undergraduate; with scoped rules alone (a
  rule for CCE, say) they list the rules by scope. As for every entry mode, a level, faculty or programme rule outranks an entry-mode
  rule: to price CCE students of one level apart, state a rule for that level with entry mode CCE. With no rule for the Centre's session
  nothing is owed and nothing is held (*No GST fee stated*), as for everyone.
- **What follows.** The registration gate (the GST/EPS course, and every course where the Bursary requires the fee for the whole
  registration), the GST & EPS page and its reference, the GST & EPS examination permit, the CBT and the GST/EPS desk's students
  (`gst_population`) all read the same answer, so a CCE student is held, asked, counted and freed by the one payment as a full-time student
  is. A GST or EPS course the student has passed is hidden from their registration list as from a full-time one's. The desk is read a
  session at a time: choose the Centre's session there to see the CCE students' fee.
- **Left to the full-time classes.** The GST/EPS desk's course table (`finance.gst_course_stats`) and its note of courses *not opened*
  (`catalogue.gst_offering_gaps`) read the full-time classes, as they always did — the Centre's classes stay on the CCE desk, with their
  lecturers and sheets (section F). The note now says a course not opened is one its *full-time* students owe nothing for.
- **What stands.** No payment is moved and no entry is taken off. A CCE student's registration already approved stands. One still
  submitted is approved as it stands where the Head of Department approves; under automatic approval (V491 set the Centre's session to it)
  it is approved only when it passes every rule, so one carrying an unpaid GST/EPS course is kept for review with GST_PAYMENT_REQUIRED
  when it is judged again (*Judge the waiting registrations now*, *Validate again*, the switch to automatic) until the fee is paid, as a
  full-time student's is (docs/course-registration-approval.md).
  An unpaid GST/EPS course on a registration is owed, holds the GST & EPS examination permit and shows on the desk's *registered, not paid*
  list (V690, V691). A draft is gated again whenever it is saved (a removal included) or submitted, as everyone's. The desk's kept
  population is marked out of date by the migration, so its next read counts the CCE students.
- **No CCE line doubles it.** The GST fee is paid on GST & EPS; a CCE school-fee line that carried a GST item would charge it twice, so the
  Bursary ends any such line.

**Tests.** check.sql — the V805 block (one property: the general rule then the CCE rule; an unknown mode refused; a full-time class alone
owes the CCE student nothing and a Centre's class alone owes the full-time student nothing; owed, held at the GST course and at every course,
shown, offered as a carry-over a level above, issued the CCE rule's amount and freed once paid; the desk at the CCE rule; in the Centre's
session behind the University's, read at the student's level, as a full-time student of a session of their own (V733) is; in the session
after it, owing nothing until registered there, a carry-over included, and owing it once registered; an entrant of that later session
standing in it; the 400 Level exception, with the Centre's session behind and ahead of the University's, in the session after it, and
reading the level of a registration in a session not the student's own (drafted at 300, the record at 400); in spillover owing nothing),
broken in turn by 18 altered copies of the edits, every one failing it; the V380 property's GST expectation restated;
`GstEpsIT.aCceStudentOwesTheGstFeeOnTheCentresClassAtTheRuleThatNamesCce` (the Centre's session set to the test's own and put back; the CCE
rule through the API; the fee page's Centre's session and its counts of the CCE students and the rest with no fee stated, before and after
the rule for CCE; the CCE student's own GST & EPS page opening on the Centre's session, the course owed on the Centre's class, the reference
and the desk row; run twice on one database); `lib/gst-cce.test.ts` (the panel's words, a rule for CCE in effect, the scope words).
