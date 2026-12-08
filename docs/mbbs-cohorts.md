# The MBBS session and MBBS cohorts (V810)

The owner's master prompt of 8 December 2026, "Dynamic academic session, student cohort/batch management and faculty financial query
system", with the owner's note: "this is for MBBS only; don't touch/change main university session settings, only for MBBS". Modules A
(the MBBS session) and B (cohorts) are V810; module C, the Finance Controller's payment enquiry, is V811 (docs/payment-enquiry.md).

Three decisions were asked and answered on 8 December 2026:
- the payment enquiry stays College-wide (every College programme, as the Controller reads today), with an MBBS cohort filter;
- a cohort's promotion follows the Board ("Board decides");
- a cohort's registration period gates registration ("Yes, it gates").

## What stood before

- V733 gave each MBBS student a session of their own (`people.study_session`: one row, none = the University's), chosen by the student
  within the rules or set by an office one student at a time (docs/mbbs-academic-session.md). Every reader of "a student's session"
  follows it: registration, fees, the examination card, results, the academic position, the roll-over.
- Nothing held a session for the programme and nothing grouped students. "Cohort" already meant three other things: the Registry's
  entry-session cohort (V331, `/cohorts`), the College's year of a level (`college.cohort(level, session)`, V249) and V738's first session.
- On the live-shaped copy 400 Level MBBS holds the 2021/2022 (55), 2022/2023 (103) and 2023/2024 (3) entrants — students at one level
  who are not one group.

## The MBBS session

- `college.programme_session`: the College's session for a programme it runs (`college.programme_rule`: MBBS). NULL is the University's
  current session; a named session stands behind it, at most the programme's allowance (`sessions_behind_max`, 0–3, now set on the desk).
- **The University's session is never written**: `policy.academic_session`, `policy.semester`, `policy.university_current_session()`,
  the session transition and the University's roll-over of every other student are untouched.
- Set by the College (Provost, College Secretary), the Academic Office or the Registry, with a reason of ten characters or more and a
  confirmation that names the cohorts and students it moves. The page sends the session it read; a second officer whose page is stale is
  refused (`MBBS_SESSION_MOVED`).
- **It moves only the cohorts that follow it** (`college.batch.follows_programme`), with their students. A student in no cohort is never
  moved by it — the owner's "do not assume that every student in a programme automatically belongs to the same academic session". When
  nobody would move, the change is refused (`MBBS_SESSION_MOVES_NOBODY`, saying how many studying MBBS students are in no cohort) unless
  the officer confirms that the MBBS session alone changes.
- The next MBBS session may be planned (a session after the present one, a date and a note); a plan changes nothing until the College
  sets it.
- Every change is kept (`college.programme_session_event`: SET, PLANNED, PLAN_CLEARED, ALLOWANCE, ROLL_OVER), with the cohorts and
  students it moved, when, by whom, as which office and why.

## Cohorts

A cohort (`college.batch` — "batch" in the database because `college.cohort` is V249's function) has a code and a name (each unique), a
programme the College runs (so MBBS only by construction; its faculty and department are the programme's, never stored), an admission
year and entry session, a session (follows the MBBS session, the University's, or an approved session behind), a level, an expected
graduation year (the projection — admission year plus the programme's years — is shown when none is set), a description and a status
(Active, Inactive, Archived), with who created it and when.

- **One cohort at a time** (`college.batch_member`). Joining, a transfer or leaving never changes the admission year, entry session,
  matriculation number, a registration, a result or a payment.
- **Students at one level may stand in different cohorts and sessions.**
- **History** (`college.batch_member_event`): ASSIGNED, TRANSFERRED (from and to), REMOVED, LEFT_PROGRAMME, PROMOTED, HELD,
  SESSION_MOVED, OUT_OF_STEP, SYNCED — the level and session before and after, the act, when, by whom, as which office, why. Every act
  (`college.batch_act`) keeps its before, after and counts — the summary the officer is shown.

### A cohort's session is its members' session

A cohort's session is written where every reader of a student's session already looks — each studying member's `people.study_session`
(approval `COHORT`, the cohort named on the event). So registration, fees, the examination card, results and the academic position
follow with no reader changed.

- **Never where the rules refuse a student.** An act on many students never places one where V733's rules would refuse them: before
  entry, too far behind, behind their registration, their level registered elsewhere, another level registered there. A cohort's
  session moves every studying member or none (`COHORT_MEMBERS_CANNOT_MOVE`: transfer or remove them first); an assignment skips and
  lists the refused.
- **A College year still open elsewhere holds a member.** A member whose year is OPEN or RESIT in another session (a resit, an appeal, a
  decision pending) stays in it (`HELD`). "Bring members to the cohort's session" moves them once the rules allow.
- **The student no longer chooses alone.** A member of an active cohort is refused a session of their own choosing
  (`STUDY_SESSION_COHORT`), and an office does not set one member's session alone; the College moves the cohort, or transfers or removes
  the student.
- **The MBBS Coordinator** sets a session only for a student of their own level (`STUDY_SESSION_NOT_YOUR_LEVEL`).
- **Who has no session row.** A member who is not studying (ADMITTED, graduated, deferred …) keeps none. When an admitted member
  matriculates, they take the cohort's session where the rules allow, else it is recorded `OUT_OF_STEP`; a matriculation run is never
  stopped by a cohort. V813: the matriculation writers (a batch issued, a run, one student) take the cohorts' lock before any student's
  row, as every cohort act does, so a matriculation and a cohort act never wait on each other in a circle.
- **Leaving the programme.** A change of programme or entry mode off the College's calendar ends the membership (`LEFT_PROGRAMME`).

### Choosing and assigning students

- **Filters:** programme, admission year (the admission number's year, else the entry session's), entry session, current level,
  previous level (their level in the session before their own), status (or "studying"), matriculation or admission number, existing
  cohort (any, none, or one), academic session, and name or number. Faculty and department are fixed: the programme's.
- **Selection:** tick individual students, the page, or "Select all N matching" (at most 3,000).
- **Preview:** each student, the cohort they are in now, and the outcome — JOIN, TRANSFER, ALREADY or REFUSED with why — with how their
  session would stand (MOVE, ALREADY, HELD, NOT_STUDYING) and LEVEL_DIFFERS when their level is not the cohort's.
- **Then:** a reason, confirm, and the summary (joined, transferred, refused with the list, sessions moved, held).
- **Transfer** is the same act with "transfer" chosen. A student in another cohort is refused as a plain assignment
  (`IN_ANOTHER_COHORT`), so a transfer is always meant.

### Promotion: the Board decides

The preview reads each member's Board decision for the cohort's level (at 100 Level, the College's 100 Level rule, `college.decide_100`):

| Outcome | Rule |
|---|---|
| PROMOTE | a confirmed PROMOTE, still at the level — ticked |
| NO_DECISION | no confirmed decision yet — the officer may tick |
| HELD | a confirmed REPEAT, RESIT, WITHDRAW_ADVISED or REQUIRED, APPEAL, CARRY_OVER_PENDING or MIN_YEARS_PENDING — never promoted here |
| AT_TARGET, OUT_OF_STEP, NOT_STUDYING | left as they are |

- The cohort's level moves up by one, and the ticked members' levels move with it. A department hold's cap is read back and reported.
- The session is not moved by a promotion: the cohort's session moves by its own act or by the roll-over.
- A cohort in its final year is not promoted (`COHORT_FINAL_LEVEL`); the Board's decisions graduate it.
- V813: a provisional decision of the Board to hold (REPEAT, RESIT, WITHDRAW, APPEAL, pending) holds as a confirmed one does.
- **Changed in V810:** the session roll-over no longer promotes a member of an active cohort by arithmetic. It could promote a student
  twice after the Board's PROMOTE, or promote one the Board told to repeat. A student in no cohort is promoted as before. V733's
  own-session loop now counts the level allowed to the session the student moves into, not the University's target.

### The session roll-over keeps the lag

When the University rolls over (ICT's act, `people.roll_over_session`):

- The MBBS session and every active cohort standing behind the University's move one session on — never into the target, once for a
  target — and their studying members move with them.
- A member whose College year is still open stays in that session.
- A cohort in the University's session needs nothing, but a member whose College year is still open in the outgoing session is kept in
  it.
- V813: only a member in step with the cohort moves with it, never one ahead of it; a member behind the cohort (kept back by an earlier
  roll-over, a resit, a repeated year) moves one session on from their own, as V733 moves every student in a session of their own.
- V813: an inactive or archived cohort's session moves on too (its members, free of it, move by V733's loop), and a cohort that
  follows the MBBS session takes it as it is made active again — making a cohort active never sends its members back.
- V813: the roll-over's act on a cohort counts every member it moved (`moved`, `held`, and `behindMoved` for those behind the cohort).
- The roll-over's result carries what it did (`cohorts`).

### A cohort's calendar and its registration period

`college.batch_semester`: for a session and semester, the cohort's semester dates, its course-registration period, its examination
period and its result-processing period. Each date the cohort states takes the place of the College Calendar's (`college.semester`) of
the cohort's session and level; a date it leaves blank reads the College Calendar's (V813: a start date alone never reopens a semester the
College closed, and the semester begun is read semester by semester).

- **Behind the University**, the cohort's semester dates are the College's semester for its students: the semester's state, lectures
  and add/drop.
- **The registration period narrows registration** — the registration gate, add/drop and the College year's registration. It never
  opens what the University's or the College's semester closes; the message names the cohort and the date.
- **Students only.** A student registering a College year outside the period is refused (`COHORT_REGISTRATION_CLOSED`); an office
  registering for a student is not.

### The dashboard

Each member is read in their own session:

- total, studying, inactive and graduated, and out of step with the cohort's session;
- by level, by session, by sex and by status;
- registered — courses, or the College year;
- course results not yet published, and a Professional examination result awaited at the end of a College year;
- school fees: PAID, PART_PAID, NOT_PAID, NO_CHARGE or NOT_STATED (the fee is not set, so nobody owes or has paid by it), and a payment
  pending at the gateway — shown apart, never counted as unpaid.

Every figure opens the member list behind it; the list exports to Excel and PDF.

## Who

| Office | May |
|---|---|
| Provost, College Secretary, Academic Office, Registry (registrar, dregistrar), super | everything: the MBBS session, its allowance and plan, cohorts, their students, session, promotion, calendar |
| Faculty Officer of the programme's own faculty (BAMS) | cohorts, their students, session, promotion, calendar (not the MBBS session) |
| MBBS Coordinator | read the cohorts of their level; assign, transfer and remove students of their level to and from cohorts of their level |
| Dean of the programme's faculty, VC, DVC, Records, ICT, admin, the Finance Controller, Bursar, Students Account Officer, Internal Audit | read (the *MBBS Cohorts* menu item: the College desk, the Academic Office, the Registry, super, the MBBS Coordinator, the Finance Controller, and the Faculty Officer and the Dean of the programme's faculty alone — V813: shown to them only, `/me` `flags`; the others reach a cohort from the payment enquiry's cohort filter or a link) |
| Internal Audit, super | every act (`GET /api/v1/audit/cohort-changes`, the audit screen's tab) |

- **Held in the database.** The College offices are not held to the College by OfficeScope, so the database holds every act
  (`college.batch_may`) and every read (`college.batch_read_check`) to these offices. A Dean or Faculty Officer of another faculty is
  refused (`COHORT_OFFICE`).
- **One act at a time.** Every act and the roll-over take one lock (`college.batch_lock`), so a transfer, a session move, a promotion
  and the roll-over never read each other's half-written members.
- **The audit spine.** Every table is on it, and its rows now carry the person's address, not the proxy's (`AuditContextFilter` reads
  `ClientAddress`).

## API

- `GET`, `POST /api/v1/college/mbbs-session`
- `GET /api/v1/college/mbbs-session/preview`
- `POST /api/v1/college/mbbs-session/allowance` and `/plan`
- `GET`, `POST /api/v1/college/cohorts`
- `GET /api/v1/college/cohorts/options`, `/dashboard`, `/candidates` and `/candidates/ids`
- `GET`, `PUT /api/v1/college/cohorts/{id}`
- `POST /api/v1/college/cohorts/{id}/status`
- `GET /api/v1/college/cohorts/{id}/members?show=` (`{id}` may be `all`)
- `POST /api/v1/college/cohorts/{id}/assign/preview`, `/assign` and `/remove`
- `GET /api/v1/college/cohorts/{id}/session/preview`; `POST /api/v1/college/cohorts/{id}/session` and `/sync`
- `GET /api/v1/college/cohorts/{id}/promote/preview`; `POST /api/v1/college/cohorts/{id}/promote`
- `PUT /api/v1/college/cohorts/{id}/calendar`
- `GET /api/v1/college/cohorts/{id}/history`
- `GET /api/v1/college/cohorts/student/{student}`
- `GET /api/v1/audit/cohort-changes`

The study-session pages (`/api/v1/me/study-session`, `/api/v1/study-sessions/student`) also return the student's `cohort` and the
`mbbsSession`.

## Screens

- **MBBS cohorts** (`/college/cohorts`): the MBBS session panel, the cohorts and the dashboard of every cohort.
- **MBBS cohort** (`/college/cohorts/{id}`): dashboard, members, assign students, session, promote, calendar, history.
- **The student's dashboard and the MBBS Academic Sessions desk** say when the cohort sets the session.

## Tests

- check.sql, the V810 block:
  - (1) the MBBS session alone moves nobody; assign, transfer and refusals; one member's session is the cohort's;
  - (2) all-or-nothing session moves, cohorts following the MBBS session, the allowance and the plan;
  - (3) promotion;
  - (4) the registration period;
  - (5) the roll-over keeps the lag;
  - (6) the dashboard, the picker, scope, leaving the programme, matriculation.
- `MbbsCohortIT`.

## Left to the University

- At 200 to 600 Level, the Board's decisions are the only promoting authority for a cohort member.
- The College states the MBBS fee lines of any session behind the University's that its cohorts stand in, as under V733.
