# Programme swap (V578, V633)

*20 Oct 2026; one officer since 22 Oct 2026 (V633).* Students who changed programme before or during the migration from the old portal arrived under the programme
they had left, so the register, the statistics, the fee lines and the class lists still read them in the old department. The
programme swap is the office's correction of a student's **current** placement — faculty, department, programme and level —
with the old placement kept. **Academic Office → Programme Swap** and **Director of ICT → Programme Swap** (`/programme-swap`);
the Registrar, the Deputy Registrar and the Super Administrator have it too.

It is not a transfer (the student's own application, with a fee, both departments, the Registry and the Senate — V070), not the
record move (a postgraduate record off an undergraduate programme — V548), and not a new admission. It changes
`people.student.programme_code` and `current_level` and nothing else.

## How it works

1. **Mismatches.** `people.programme_mismatches` reads the live register and flags the records whose placement looks wrong,
   from what the record itself says:
   - the department segment of the matriculation number (`MOAU/SC/CSC/26/12345` → `CSC`) against the programme's
     (`ref.programme.matric_code`, or the segment most of that programme's own students carry);
   - the department that owns most of the courses on the latest approved registration against the programme's department;
   - the programme the JAMB candidate was admitted to against the current one.

   Two signals agreeing on another department: **CONFIRMED**. One: **POSSIBLE**. Two that disagree: **REQUIRES REVIEW**. Nothing
   is changed by a finding. An officer records what they made of it (`people.programme_mismatch_review`: under review,
   confirmed, requires documentation, no action required); a swap sets *swap required* and *swapped*. The detector reads the
   whole register in a few seconds, so the desk reads it through the figure cache (five minutes) with **Run the detector again**.

2. **Check.** `people.programme_swap_check(student, programme, level, session)` says, before anything is written, what the
   swap would do and what stands in its way. Refused: a record that is not live; a programme not on the register or archived; a
   programme of another category (a postgraduate record onto a postgraduate programme is the V548 record move); a level the
   programme does not have (`people.programme_levels`); a session the University does not have; a transfer under way; a swap
   already pending; a change of programme requested at the admission desk; the same placement. To look at (the deciding officer
   sees them): a level below one the student has an approved registration at; a level the cohort engine reads differently; a
   jump of more than a year; a change of faculty; the CCE route. Also shown: the session's fee lines under each programme (nothing
   charged), and the session's registered courses the new programme does not offer and its core courses not registered.

3. **Make the swap.** `people.prepare_programme_swap` — the Academic Office, the Registry, the Director of ICT or super, with the
   kind (legacy migration correction, programme correction, academic transfer recorded) and a reason of ten characters or more.
   The check must pass. The swap gets a reference `PSW/YYYY/NNNNNN` and is decided at once by the same officer (V633, the
   University's word of 22 October 2026: no second level of approval — the officer who initiates the swap moves the student):
   the check runs again on the record as it stands, the programme and level are set, the student row before and after and the
   registration impact are kept on the swap, the finding reads *swapped*, and the student is told (`PROGRAMME_SWAP_COMPLETED`:
   the new placement and whom to ask, no migration detail). The swap is `COMPLETED` when the call returns, with the officer as
   its preparer and its decider. Evidence (PDF, JPEG, PNG up to 5 MB) is kept with the swap, before or after it is made, in the
   file store where there is one. **Bulk:** many students onto one programme and level, each checked and made on its own, at
   once; those refused are listed with the reason.

4. **A swap left pending from before V633.** `people.decide_programme_swap` — approved and executed at once, or rejected with a
   note — by any officer who may make a swap, the one who prepared it included (the two-officer rule and the constraint
   `ck_programme_swap_other_officer` are gone; the Director of ICT decides any kind). The check runs again on the record as it
   stands: a record that changed since fails the swap (`FAILED`, nothing written; make it again). The officer who prepared it,
   the Academic Office or the Registry cancels it while pending. A batch of such swaps is decided at once or swap by swap.

## What stays

The matriculation number (immutable by trigger), the JAMB and admission numbers, the account, the registrations and their
courses, the results, the payments and receipts, the documents and the support history keep their rows. The cohort position
refreshes by its own trigger. The register, the statistics, the query engine, the class lists, the fee lines and the examination
card read the new placement because they read `people.student`. The registration is never pruned: the Academic Office reviews
it with the impact the swap recorded. (Since V789 one thing follows an academic transfer recorded for underperformance, and it is
the clearance's act, not the swap's: a carry-over of the former department it clears comes off the student's draft or returned
registration. See [V789](#v789--an-academic-transfer-for-underperformance) below.)

## Where the old placement shows

`people.programme_history(student)` reads every placement a record has had — the original admission (the candidate's programme,
or the programme the record held before its first recorded move), transfers effected, record moves, swaps completed, and any
other change of programme the audit chain holds — oldest first, the current one marked. The full record (Student 360°) shows it
on the Admission tab, with the original admission programme on the Overview where the record has moved since; the swap desk
shows it on every student and every swap. The swap report (Swaps tab) filters by old programme, so a student is found under the
programme they left.

## API

`/api/v1/programme-swaps`: `GET /summary`, `GET /mismatches` (scope, class, review, q, level, status, page), `POST
/mismatches/{student}/review`, `GET /structure`, `GET /students/{id}`, `POST /check`, `POST /` (prepare), `POST /bulk`, `GET /`
(filters: status, session, fac, dept, from, to, level, kind, fromDate, toDate, q), `GET /{id}`, `POST /{id}/evidence`, `GET
/{id}/evidence/{e}`, `POST /{id}/decide`, `POST /{id}/cancel`, `POST /batches/{batch}/decide`. Every student named is held to the
office's bound (`StudentReach`); a Head of Department or Dean elsewhere, and a student, are refused.

## Tests

`ProgrammeSwapIT`, `TransferBatchIT`; `lib/programme-swap.test.ts`; check.sql V578 and V587 (as V633 has them), V633.

## V719 — a postgraduate student's programme changed by the School

The School of Postgraduate Studies (offices `pgschool`, `pgsecretary`) changes a postgraduate student's programme on the
student edit page (Placement), by the same swap: `people.programme_swap_office_prepares_for(office, student)` admits the School
for a postgraduate student alone (`people.is_postgraduate`); for anyone else's record the swap refuses them (`PSW_OFFICE`), as
it refuses a postgraduate record on an undergraduate programme (`PSW_CATEGORY`). The API's preparers and the structure the
picker is filled from (`/api/v1/programme-swaps/structure`, which now carries each postgraduate programme's degree type,
`award`) admit the School too.

A completed swap of a postgraduate student carries the admission record with it: `admissions.pg_application.programme_code`
is set to the new programme (a specialisation of the old programme is let go), the application number, state, decision,
dates, payments and documents untouched, and a `PROGRAMME_CHANGED` event is written on the application's own history naming
the swap, the programmes before and after and the reason. The postgraduate portal, the fee references and the School's desks
read the application's programme, so they follow.

On the page a postgraduate student is moved among the approved postgraduate programmes alone, each named with its degree type;
the programme chosen is read out (faculty, department, degree type, code); the change is checked, a reason given, then
confirmed in a dialog that sets the current placement against the proposed one before anything is written; the swap reference
is notified on success, the refusal on failure. Tests: `PgProgrammeChangeIT`, check.sql V719, `lib/programme-swap.test.ts`.

## V721 — the School's report of programme changes

`GET /api/v1/programme-swaps?postgraduate=true` lists the swaps of postgraduate students alone; the School of Postgraduate
Studies (`pgschool`, `pgsecretary`) may read the list and is held to that scope whatever it asks. The page
`/admissions/postgraduate/programme-changes` (menu: PG Management › Programme Changes; ICT: PG Programme Changes) shows each
change — the student, the programmes before and after, the level, the effective session, the reason, who made it and when, the
state — with the swap report's Excel and print, filtered by state, session, dates and a search carried in the address.

## V789 — an academic transfer for underperformance

*24 Nov 2026.* A swap of kind *Academic transfer* is one of the three transfer sources of
[Transfer carry-over clearance](transfer-carry-over-clearance.md): when the move is for academic underperformance and the level is
stepped down, the carry-overs of the former department stop being owed. A *Legacy migration correction* or a *Programme correction*
is not a transfer and is never read; nor is a swap that changes the level alone.

- **Listed at once.** A completed academic-transfer swap is listed on the clearance desk the moment it completes (trigger
  `trg_tcl_swap_completed`), *Ground not recorded* until the ground is recorded.
- **The ground on the form.** For the Academic Office, the Registrar, the Deputy Registrar and the Super Administrator, the single
  swap (`/programme-swap/{id}`, kind *Academic transfer* only) and the bulk swap (*Swap selected*) carry a section *Academic
  underperformance*: the box "This transfer is for academic underperformance (the carry-overs of the former department are cleared
  once the level is stepped down)", the Senate or committee reference, a note of ten characters or more, and optionally the effective
  period. The form reads "Level: 300 → 200 (a step-down)" or "Level unchanged: nothing is cleared unless the level is stepped down".
  A swap whose effective session is earlier than the current session is a **late record** (the calendar's session on the day it is
  made, or the University's current session if that is earlier: `registration.transfer_clearance_late_before`, the database's one
  reading; the single and the bulk swap forms compare with the University's current session, which a session transition keeps one
  with the calendar's, and with the database's session wherever the API sends it): its levels are the record's on the day it was made, so the form asks instead for the previous and new
  levels the approval states (*Levels in the approval document*). The bulk swap does the same for a batch into an earlier session: one
  level before the transfer for the batch, as its new level is; left unstated, each transfer is listed *No step-down on record* and its
  levels are stated on its own page on the clearance desk. The
  Director of ICT, who makes swaps too, does not see the section: recording the ground is an academic decision.
- **In the same transaction.** `POST /api/v1/programme-swaps` and `POST /api/v1/programme-swaps/bulk` take an optional `ground`
  (`{ground: "UNDERPERFORMANCE", reference, note, previousLevel, newLevel, effectiveSemester, effectiveSession}`). The office,
  the reference, the note and the kind are checked **before** the swap is made (`TCL_OFFICE` 403; `TCL_REFERENCE`, `TCL_REASON`;
  `TCL_GROUND_KIND`: "A ground is recorded on an academic transfer only."). After the swap the ground is recorded
  (`registration.transfer_clearance_at_transfer`), and the answer carries `clearance`: its state and the courses cleared, or
  `{refused: {code, words}}` — a refusal at that point never undoes the swap, and the result line says "The transfer is made. The
  ground was not recorded: <words>. Record it on Transfer carry-over clearance." In a bulk swap each student's row carries its own.
- **The step-down of a swap.** Recorded in its own time, a swap whose new level is below its old one carries the step-down on its own
  record (*Levels on the transfer record*). The approval's levels are accepted only for a late record; sent for another swap, the swap is
  made and the ground is not recorded (`TCL_LEVEL_BASIS`), and the desk lists it with *Step-down on the transfer record*.
- **`@Valid`.** The prepare, restore and bulk doors now validate their bodies (they did not before); the records they already took
  carry no constraint that refuses anything new.

A swap made later that moves the student again (a correction, or a transfer not for underperformance) takes the clearance out of force;
an officer may carry it forward to the new programme. See the clearance's own document.
