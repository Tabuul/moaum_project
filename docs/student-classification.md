# Student classification and the Student Query (V469)

Every learner the portal holds is classified once, from structured fields, and every student list, figure and export reads
that one classification.

## Where each dimension comes from

| Dimension | Source | Configured by |
|---|---|---|
| Programme type | an office's decision (`people.classification_decision`), else the entry mode, else the programme's category — the order `finance.programme_type_for` has used for payments since V409 | `finance.programme_type` (code, label = name, description, active, ord = display order, uuid `id`, `entry_modes`, `programme_categories`, `allowed_categories`, `default_centre`, `offices`) |
| Admission route | the entry mode the record carries (`ref.admission_route.entry_mode`), or the decision's route | `ref.admission_route` |
| Study mode | the student's own `people.student.study_mode` (FULL_TIME, PART_TIME, SANDWICH, EVENING, WEEKEND, DISTANCE_LEARNING, OTHER) | the Academic Office or the Registry, with a reason |
| Centre | `people.student.centre_code` when recorded, else the programme type's `default_centre` | `ref.centre` (MAIN_CAMPUS, CCE, SANDWICH_CENTRE, ADIKPO, OTHER) |

Nothing is read from a programme or department name, a matriculation or JAMB number, a username or an admission year.

A register student nothing claims (**UNCLASSIFIED**), or whose type does not admit the programme's category (**CONFLICTING**
— a POSTGRADUATE entry mode on an undergraduate programme, say), **requires classification**: it is counted in no type and
waits on *Student Classification* for the Academic Office, the Deputy Registrar, the Registrar or the platform to decide.
On the live-shaped copy (15 Oct 2026) that is three records: two MBBS students and one B.Sc. Accounting student whose entry
mode reads POSTGRADUATE.

## The learners

`people.learner` is every learner in one shape, without a second student table:

- the register (`people.student`, merged duplicates left out), with its classification and academic position;
- the JUPEB learners (`jupeb.application`, from admission on — ADMITTED, STUDENT, COMPLETED, DEFERRED, or WITHDRAWN after
  activation), type JUPEB, no faculty or department;
- the admitted Preliminary learners (`admissions.prelim_review` ADMITTED), typed by their programme's own `programme_type`
  and shown under their target programme — never as undergraduates.

A JUPEB or Preliminary learner who later joins the register keeps the earlier record: the office records the progression on
the student's record (*Record progression*), the event (`PRELIMINARY_TO_UNDERGRADUATE`, `JUPEB_TO_UNDERGRADUATE`) goes on
`people.programme_type_event` and the earlier row reads PROGRESSED. A correction is an event there too; every decision is
kept, a later one superseding an earlier.

## Who sees what

The scope is the server's (`StudentQueryService.scope`), never the request's: a filter outside the scope returns nothing.

| Office | Scope |
|---|---|
| Registrar, Deputy Registrar, Academic Office, Exams and Records, Director of ICT, VC, DVC, Bursar, Super Administrator, System Administrator | the University |
| Dean, Faculty Officer | their faculty |
| Head of Department, Examinations Officer | their department |
| Provost, College Secretary, Finance Controller | the College of Health Sciences |
| School of Postgraduate Studies (Dean, Secretary) | POSTGRADUATE |
| Centre for Continuing Education | CCE |
| JUPEB Office | JUPEB |
| Preliminary Science Office | PRELIMINARY |
| Sandwich Programme Office (new office, V469) | SANDWICH |

The fee filter is for the offices that read a student's school fees (the record's own list, V360). The GST and EPS offices,
the hostel and the ICT Support Desk keep their own screens, each limited to what it serves.

## Screens

- **Student Query** (`/student-query`): student type first (the cards apply it), then admission route → centre → faculty →
  department → programme → session → level → status, and each type's own filters (PG type, Preliminary type and target,
  JUPEB combination and subject); quick queries; the filters applied, each removable, and Clear all; a server-side search as
  one types (name, matric, JAMB, application number, student ID); Excel and PDF headed `STUDENT TYPE: …` with the filters.
- **Student Classification** (`/student-query/classification`): the data-quality report and the learners to be decided.
- **Student population** cards on the Registrar's, Academic Office's, ICT, VC, Dean's, Head's and PG School's dashboards: the total and
  a card for each student type, then — under *Programme limit and level* — the students **within the programme limit** and a card for
  each **level on record**, 100 to 400 Level always and 500 and 600 Level where students stand at them (the five- and six-year
  programmes). *Within the programme limit* is the portal's own *Not spillover*: the current students the cohort engine does not place
  past their programme's length (`people.academic_position`, Student Cohorts; position `NORMAL`, `NOT_APPLICABLE` or none), so the
  newly admitted, JUPEB learners (they have no length) and postgraduates (no postgraduate programme carries a length in the cohort
  engine, so each reads `NORMAL`; the School of Postgraduate Studies follows their normal and maximum periods on its own Stages screens,
  which place about half of them past the normal length on the live-shaped copy) are counted in it. A level card counts the current
  students at that level **who are within the programme limit** — the same students *Within programme limit* counts, by level — and says
  under the figure how many students in spillover it leaves out, and how many of the students it counts are admitted and not yet
  matriculated (on the live-shaped copy 6,249 of the 15,427 at 100 Level are the new intake): most spillover students stand at the
  programme's final level (10,321 of the 10,718 undergraduates in spillover on the live-shaped copy; the 400 Level card reads 8,080 with
  "8,966 in spillover, not counted" under it, and the Student Query lists 17,046 at 400 Level with the spillover left in), the few the
  Academic Office has not yet brought to their level stand below it (365 on the copy, the *Level corrections* waiting on the Registrar's
  and Academic Office's dashboards), so a level's figure is never read as the whole level. The owner's word of 7 December 2026 ("the level
  tiles should count only students within the limit") replaced the first reading, which counted every student at the level. The level
  cards add up to the students within the limit who stand at levels 100 to 600 and *Within programme limit* to everyone not past the
  length, so on the University-wide card the two do not sum to each other and neither is the total (postgraduates at levels 700 to 900,
  JUPEB learners with no level and the records awaiting a classification are in no level
  card). Every card opens the Student Query with the filters it was counted with — *Within programme limit*
  `status=CURRENT&spillover=NONE`, a level `level=N&status=CURRENT&spillover=NONE` — so the list agrees with the card. Counts are of current students
  within the office's scope, the type aside like the total.
  The figures are not the other screens' figures, which count other populations under similar words: Student Cohorts → *Within
  programme* is the position `NORMAL` alone (37,601 on the copy against 43,960 here), Reconciliation's *Within normal duration* is the
  narrower recommendation of the lifecycle reconciliation (16,909: final-year students, those the engine cannot judge and the newly
  admitted are not in it), the Cohorts and dashboard notes *in a spillover year* (8,662) leave out the 2,059 at the spillover limit that
  the card counts as spillover (10,721), the Bursary's *Spillover students* are those charged as spillover (10,359), and the *Students by
  level* chart on the overview and Student Statistics count the active register (9,178 at 100 Level).
  The API: `GET /api/v1/stats/students/query/summary?population=true` adds `withinLimit`, `spillover` (the two add up to `total`, in
  every scope — an office of one programme type leaves out the records the total leaves out) and `levels` (`level`, `count`,
  `withinLimit`, `spillover`, `admitted` — of those within the limit, which is every admitted student while the engine places them at `NOT_APPLICABLE`; `count` is both parts, every student at the level; every level the register holds, the postgraduate 700 to 900 too, the cards taking 100 to 600 and showing `withinLimit`) from
  a fifth grouping of the same single pass over the register. Only the dashboards' card asks for it: it makes the pass join the cohort
  position, which the Student Query page does not need, so without `population` the summary is what it was. An office whose students
  stand at no level from 100 to 600 (the School of Postgraduate Studies, the JUPEB office) shows no level cards, and an office of one
  programme type shows *Within programme limit* only when some of its students are past the limit.
- **Student Statistics** gains the student-type filter and a by-type table; the student record shows the type and its history.

## Not done here

- Inter-departmental transfer is a route an office may set by decision; the register keeps no entry mode for it.
- No sandwich students, Adikpo centre records or study modes beyond full- and part-time exist on the live copy yet.
