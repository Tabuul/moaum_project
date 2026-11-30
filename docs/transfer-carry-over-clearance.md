# Former-department carry-overs cleared after a transfer for academic underperformance (V789)

The owner's master prompt of 23 November 2026, "Automatic clearance of former department carry-over courses following
departmental transfer due to underperformance", and the owner's four decisions of the same day:

- **O1.** The Summer first. Done: V779 was on main before V789.
- **O2.** The ground ("academic underperformance") is recorded by an officer, with the Senate or committee reference. A recorded level
  drop is also required. Both are recorded facts; neither is inferred. Existing transfers are classified on a review screen.
- **O3.** A cleared carry-over is cleared everywhere carry-overs count, graduation clearance included. Results, grades, GPA and CGPA
  are never touched.
- **O4.** Summer money is V779's: a paid Summer course later found not owed becomes a Summer credit the Bursar settles.

> **Figures in this document.** The counts quoted were read on the copy of the live database of 22 October 2026 (`lv643pre`,
> ledger at V637), with aggregates only, before V789 existed. Each is labelled "on the 22 October copy" where it stands; none was
> read again on a copy with V789 applied. The cost of the rule and the plan figures are in `docs/performance-audit.md`.

## 1. What the rule does

A student who moves to another department or programme for academic underperformance, and whose level is stepped down as part of
the move, no longer registers the carry-overs of the former department. Once the transfer is completed on the portal, and an officer
has recorded the ground (with the Senate or committee reference) and the step-down is on record, the former department's carry-overs
stop being owed: they are not placed on a registration, not required, not counted as outstanding for graduation, and not offered as
carry-overs in the Summer. The carry-overs the new programme requires stay owed. Nothing is deleted: every registration, result,
mark, grade, GPA, CGPA, transfer and level decision stays as it was. The clearance is one recorded act per transfer, kept with the
reasons, the officers and the courses it covers, and shown to the student, to the offices that decide it and to the Director of ICT.

## 2. Who the rule reads

### The three transfer sources

The rule reads the transfers the portal already completes. No second transfer system is built.

| Source | Completed when | Recorded on |
|---|---|---|
| **IDT** (inter-departmental transfer, the student's application) | the application reaches EFFECTED (the Academic Office's final approval at REG_OK, or the `/effect` path no screen calls) | `people.transfer_application` |
| **SWAP** (programme swap of kind *Academic transfer*) | the swap is COMPLETED with kind `ACADEMIC_TRANSFER` and change PROGRAMME or PROGRAMME_AND_LEVEL. This covers the single swap form, the bulk swap, the student edit page and the bulk inter-departmental transfer (V587) | `people.programme_swap` |
| **RESTORE** (a transfer approved on the old portal, restored) | a `people.prior_transfer` row is recorded (V669, V686, V730; single or a TRR batch; with or without its swap). Its swap, of kind `APPROVED_TRANSFER_RESTORED`, is not a source of its own | `people.prior_transfer` |

Not read by the rule:

- a swap of kind *Legacy migration correction* or *Programme correction*: the student was never in the "former" programme (V578), and
  V669's placement-conflict Apply is one of these;
- a swap that changes the level alone;
- a programme merge (V574) and a programme code correction (V716): the same programme under another code;
- an inter-university transfer (V588, V763, V766): there is no former department of this University;
- V696's hold and its release by V730: a level, never a transfer;
- a postgraduate student's change of programme by the School (V719): see the exclusions below.

A change of programme inside one department is in the rule's scope: the owner's words are "department or programme". Which courses
go is decided course by course (§3).

### The two recorded facts

**The ground.** `UNDERPERFORMANCE` or `OTHER`, recorded by an officer of the Academic Office (`academic`), the Registrar (`registrar`),
the Deputy Registrar (`dregistrar`) or the Super Administrator (`super`), with a note of ten characters or more. *For academic
underperformance* also needs the Senate or committee reference that approved the transfer, of 3 to 120 characters. The portal never
reads the ground from free text (on the 22 October copy, none of the nine transfer applications' reasons held a performance word).
The transfer forms record *For academic underperformance* only, and only when the box is ticked; a transfer made with the box
unticked records nothing and is listed for review on the desk. No second officer is asked (the reference is the second authority:
"recorded by an officer with the Senate or committee reference").

**The step-down.** A recorded fact, never inferred. It has one of three bases (`level_basis`), and the record says whether an
officer stated it (`level_explicit`):

| Basis | Stated by | When it applies |
|---|---|---|
| `TRANSFER_RECORD` — *Levels on the transfer record* | the transfer itself | An IDT whose recommended level is below the level it was applied from (the Academic Office states it at the final approval, below). A swap recorded in its own time whose new level is below its old one. Never a restored transfer, never a swap recorded late |
| `LEVEL_DECISION` — *A level decision* | an officer, on the desk | A correction on the level desk (`people.cohort_decision`, rule `LEVEL_CORRECTION`, new level below the previous one, made by an officer, not reversed since) that the officer links to the transfer. It must be either **after** the transfer's completion, with no other move of the student between them; or **before** it (the officer corrected the level first, then made the transfer), in the session the transfer took effect in, after the student's previous move, setting exactly the level the transfer placed the student at, with no other level decision between it and the transfer |
| `APPROVAL_DOCUMENT` — *Levels in the approval document* | an officer, on the desk or on the restore form or upload | A restored transfer, or a swap recorded late (its effective session earlier than the session current on the day it was made: the calendar's, or the University's current session if that is earlier, `registration.transfer_clearance_late_before`; the single and the bulk swap forms judge it against the University's current session, which a session transition keeps one with the calendar's): the previous and new levels the approval named by the reference states. The new level must be the level the transfer placed the student at, when that is recorded. Owner question Q1 |

The portal never links a level decision to a transfer by itself, and the transfer doors no longer write a level decision.

**Why a restored or late-recorded transfer needs the approval's levels.** The portal never held such a student's level before the
transfer. A restored transfer's `from_level` is the record's level on the day it was restored, not the level before the move (V669
reads it from the record as it stood then), and the same holds for a swap recorded in a later session. A drop read from those two
numbers would be read from a stale record. So the desk shows the record's own levels beside the fields, flagged *Levels to state from
the approval* ("the levels on this record are those on the day it was recorded"), and never takes them by themselves.

A transfer with the ground but no recorded step-down reads **No step-down on record** (`NO_STEP_DOWN`) and clears nothing (the
owner's third test). The desk says why, lists the level decisions that could be linked and, for a restored or late transfer, offers
the approval's levels.

### Who the rule leaves out

Computed for each transfer, stored as the clearance's `exclusion` and shown on the desk as *Not cleared by this rule: …*. It is read
again, never taken from the stored word, at every act on the clearance and by the re-check: an exclusion that no longer holds (a
graduation put right since through the graduation correction route) no longer blocks the rule, and the evaluation clears the stored
word.

| Exclusion | When | Shown as |
|---|---|---|
| `GRADUATED` | the student's status is GRADUATED when the clearance is evaluated (one already cleared keeps its state, below) | Graduated |
| `POSTGRADUATE` | a postgraduate student (`people.is_postgraduate`), or either programme's category is POST GRADUATE. V719's changes by the School are their own route | A postgraduate student |
| `COLLEGE` | the **new** programme runs the College regime (`college.runs_programme`), whose own carry-over rules then govern the student | Now on a College programme (its own carry-over rules) |
| `SAME_PROGRAMME` | the programmes before and after are the same once a merge is followed (`ref.programme_now`) | The same programme |

**A move out of a College programme is in scope.** A move from MBBS to a B.Sc. at a lower level is the typical step-down for weak
results, decided at the College Dean's desk since V734. Once the student is on a programme outside the College they register on the
University's form, where every carry-over is placed whatever programme it belongs to, so the rule applies to them; the MBBS courses
are courses of the former programme. CCE students are in scope too: their classes read the same carry-over list (on the 22 October
copy there were none).

A clearance already **Cleared** when the student graduates keeps its state and is frozen (§11).

### The states of a clearance

| State | Shown as | Means |
|---|---|---|
| `UNCLASSIFIED` | Ground not recorded | A completed transfer the rule reads, with no ground recorded yet |
| `NOT_ELIGIBLE` | Not cleared by this rule (with the exclusion), or *Not for academic underperformance* | Excluded, or the ground recorded is `OTHER` |
| `NO_STEP_DOWN` | No step-down on record | The ground is recorded; no basis for a step-down is |
| `REVIEW` | For review: *Moved again since* (`MOVED_SINCE`) or *The step-down was reversed by a later correction* (`LEVEL_RESTORED`) | The student is no longer on the programme the transfer placed them on, or a later correction took them back to the previous level |
| `CLEARED` | Cleared (*Cleared (not in force: moved since)* when the student has moved since) | Both facts recorded: the former department's carry-overs are cleared |
| `REVOKED` | Revoked | An officer revoked it with a reason; its lines are inert until it is classified again |

The state is worked out each time the clearance is evaluated (`registration.transfer_clearance_evaluate`), in this order: a revoked
clearance stays revoked; a cleared one stays cleared unless its step-down was reversed (then `REVIEW`, `LEVEL_RESTORED`); an exclusion
makes it `NOT_ELIGIBLE`; no ground leaves it `UNCLASSIFIED`; the ground `OTHER` makes it `NOT_ELIGIBLE`; a student no longer on the
transfer's programme makes it `REVIEW`, `MOVED_SINCE`; no step-down basis makes it `NO_STEP_DOWN`; otherwise it is `CLEARED`. The
exclusions are not read for a clearance already cleared, so a student's graduation never turns a cleared clearance into one excluded.

## 3. Which courses go

### One decision per course

The candidates are the courses the student owes whose **first** owed attempt lies before the transfer's effective period (the "cut",
below). "Owed" is the portal's carry-over rule as it stands (V666, V689, V771): a published graded F or an absence, of a course that is
not an elective for the student, with no published pass after it (since V791, with no published pass at any sitting, under any code
of the course's identity: [passed-carry-over.md](passed-carry-over.md)). A course first failed after the cut is the new programme's
carry-over, not a former-department one.

Each candidate course gets one verdict, in this order (the first that applies decides):

| # | Verdict | When | Example (Department A, programme PA → Department B, programme PB, 300 → 200 Level) |
|---|---|---|---|
| 1 | `KEPT_GENERAL` — *Still owed: a General Studies course (GST/EPS)* | the course is of kind GST or has a general office | GST 111. University-wide, held by the GST fee and permit (V512, V690, V728) |
| 2 | `KEPT_NEW_PROGRAMME` — *Still owed: the new programme requires this course* | the new programme **requires** it (below) | B 201, a Core course of PB failed while in PA. The owner's §4: a carry-over that legitimately belongs to the new department |
| 3 | `REVIEW`, `OPTIONAL_IN_NEW_PROGRAMME` — *For review: the new programme takes this course only as an elective, or on another track or specialisation* | the new programme binds it but does not require it | A 207, which PB takes only as an Elective. Left alone it would still be placed: whether a course is an elective is read from the student's own registration first, and PA's Core stays Core |
| 4 | `REVIEW`, `EQUIVALENT_IN_NEW_PROGRAMME` — *For review: the new programme takes a course of the same family* (and the course) | the new programme binds another course of the same family: the same shown code (V646 variants), the BSU-/MOAU- twin by code, or the same title (a title key of six characters or more) | A 206 "Thermofluids II", while PB binds B 206 of that title. The other course is kept on the line (`equivalent_code`). Never cleared by the system |
| 5 | `REVIEW`, `NEW_DEPARTMENT_COURSE` — *For review: a course of the new department the new programme does not take* | owned by the student's department now, the departments differ, and the new programme does not bind it | B 202, a Department B course PB does not take |
| 6 | `CLEARED`, basis `FORMER_PROGRAMME` — *Cleared: a former-department carry-over* (*Taken by the former programme*) | bound to a former programme: the transfer's own, or the former programme of an earlier cleared transfer of the student (A → B cleared, then B → C: A's courses stay former courses) | A 201, a Core course of PA |
| 7 | `CLEARED`, basis `FORMER_DEPARTMENT` — (*A course of the former department*) | owned by a former department, and the departments differ | A 205, a Department A course no programme binds |
| 8 | `REVIEW`, `NEITHER_PROGRAMME` — *For review: neither programme takes this course* | anything else | C 101, a course of a third department. Never cleared by the system |

"Required by the new programme" means the student's programme now binds the course, or its live twin (`catalogue.course_twin`), at any
level, on a basis other than Elective, on the student's track (or with the curriculum open, or no track on either side) and, where the
binding names specialisations, the student's. "Bound" means any binding of the programme. A course for review stays owed until an
officer decides it.

### What a cleared line covers

A course the new programme does not require (verdicts 3 to 8), once cleared, by the system or by an officer, is **cleared whole**:
while the clearance is in force no attempt of it is owed, including a sitting after the transfer that the portal placed before the
clearance applied (until the ground is recorded, a former-department carry-over is still placed on the student's draft and cannot be
dropped), or one the student chose. A course the new programme requires (verdict 2), cleared by an officer, is cleared only for its
attempts before the cut: a failure after the transfer is the new programme's carry-over. `registration.cleared_carryovers` exposes
this as `whole_course`, **read now, not as found**: a course cleared whole stays so only while the programme the clearance holds for
still does not require it (`registration.transfer_clearance_required`). Once that programme's structure binds the course as required,
only its attempts before the cut stay cleared, and a failure after the cut is the new programme's carry-over.

### A course with no result on the portal is not cleared

Only owed courses are candidates. A course registered before the cut with no result on the portal (V611's declarable carry-over) is
not a registration obligation: the portal never places it, the student may declare it or not. So it is neither found nor counted as
cleared, and it stays declarable as before. For graduation it still waits for its result (§5).

### The effective period (the cut)

The cut is the first period of study in the new programme: `(effective_session, effective_semester)`.

1. **The session the transfer took effect in (S).** A swap and a restored transfer: their effective session. An IDT: the session
   current on the day it was effected (Africa/Lagos), else the application's session.
2. **The cut.**
   - A restored transfer that records its semester: `(S, that semester)`, basis *As the transfer record says* (`TRANSFER_RECORD`).
   - **A restored transfer with no semester, and a swap recorded late** (§2): `(S, 1)`, basis *Not recorded: taken as the first
     semester* (`DEFAULT`), flagged *Semester assumed* for the officer to state the period. Such a record is made long after the move
     (a restoration is made the day it is recorded; a late swap in a later session), so a registration submitted before it may well
     be the new programme's, and the registrations say nothing of the period: read from them, every registration the student made in
     the new programme in between would push the cut later, and failures first made there would be cleared as the former
     department's. Until an officer states the period, nothing first failed in or after S is cleared.
   - Otherwise (an IDT, and a swap recorded in its own time) the period right after the latest period, at or after `(S, 1)`, in
     which the student holds a course registration submitted before the transfer was completed (basis *The first period not
     registered before the transfer*, `REGISTRATION`): after a First Semester comes the Second; after a Second Semester or a Summer
     comes the next session's First. A transfer made in the long vacation, after both semesters were registered in the former
     programme, therefore cuts at the next session's First Semester, and every result of S is a former-department result.
   - With no such registration: `(S, 1)`, basis `DEFAULT`, flagged *Semester assumed*.
3. **An officer may state it** on the desk or on a transfer form (basis *Set by an officer*, `OFFICER`): a session of the calendar,
   not cancelled and not after the session current today (the later of the calendar's and the University's), and the First or the
   Second Semester (`TCL_SEMESTER` otherwise). The session after the current one is never stated, through the screen or the API. A
   semester stated alone keeps the stored session, which must then not be after the current one either; a cut the registrations
   placed at the next session (a long-vacation transfer) stands as it is while no period is stated.

The portal records no semester for an IDT or a swap, and a registration submitted before such an act, made at the time, was made in
the former programme; this is why their cut follows the registrations. A restored transfer or a late swap is not made at the time,
so its cut does not.

**A line stands** while its course's first owed attempt lies before the clearance's cut, or when an officer added it. When an officer
corrects the cut, the lines outside the new cut stop standing at once, with nothing rewritten (the desk shows them *Outside the
effective period (corrected)* and flags the clearance *Courses outside the corrected period*), and the courses a later cut brings in
are added at the next top-up. Moving the cut back makes the earlier lines stand again; no second line is written.

### Deferred courses

A course an approved deferment set aside was never failed and is not a carry-over. It is left as it is: still placed when due and not
droppable, whatever the programme. Owner question Q3.

## 4. What is never changed

- Results, marks, grades, GPA and CGPA; the published sheets and their history.
- Registrations, except a `CARRYOVER` entry of a cleared course still on a **draft or returned** registration (§5, *Drafts and the
  drop*). A submitted, approved or locked registration is history and is left as it stands.
- The transfer, the swap, the restored transfer and the application; their levels.
- Level decisions; the level on record.
- The carry-over history: every attempt stays on the student's history and transcript.
- Graduation's "awaiting a result". A registration of a cleared course with no published result still waits for its result (an F is
  then cleared) or for its removal through the existing Course Registration Correction (V772). Awaiting a result is a question of
  results being complete, read in two places (the completion check and the graduation audit, which must agree); V789 changes
  neither.

## 5. Where the clearance is read

**One root.** The carry-over rule is computed, never stored, and has one root, `registration.carryover_attempts(student)`. V789
keeps V771's rule word for word as `registration.carryover_attempts_all` and makes `carryover_attempts` that rule less the attempts a
clearance in force covers. A clearance is **in force** while it is Cleared and the student is on the programme it holds for (§11).
Every reader built on the root follows with no change of its own:

- the carry-over list (`registration.carryovers`) and so the student's dashboard, the carry-over page, the registration menu and
  draft (`student_menu`, `student_draft`, `student_choose`), the outstanding courses, Add Other Course and the course search and
  check, automatic approval, the classes opened for a CCE student's carry-overs (`catalogue.cce_open_classes`; the postgraduate
  one reads students the rule excludes), SIWES reach, the spillover panel and list;
- the absence report (`assessment.absence_carryovers`);
- the Summer's eligibility and pool (`summer_eligibility`, `summer_courses`, `summer_selectable`);
- graduation's **outstanding** courses (`people.lifecycle_completion_rows`; its cache `people.lifecycle_completion`, which the
  clearance refreshes for the student whenever it clears or restores a course, is revoked or carried forward, or stops clearing;
  the graduation verdict, the Bursar's final clearance, the graduation candidates).

**Readers that kept their own copy of the rule** get the same test:

| Reader | What it feeds | What V789 adds |
|---|---|---|
| `registration.carryovers_at` | the broadsheet's "CO:" remark | the clearance, **as of the period** (below) |
| `registration.carryover_students` | the Head of Department's home figure (students with carry-overs; kept a few minutes in the figure cache) | the clearance; it still equals the carry-over list student by student (V573) |
| `registration.summer_carry_students` | the Summer's "cleared of every owed course" | the clearance |
| `GET /api/v1/reports/carryovers` | the *Outstanding carryovers* return | the clearance |
| `registration.course_context` | the courses a student may declare (V611) | a cleared course is not declarable; it falls into the awaited list, which is not changed |
| `registration.carryover_history` | the carry-over page's history and the full record's *Carry-over history* | a column `cleared_by`: the reference of the clearance that cleared the course (never for one passed since) |
| `registration.carry_over_candidates` | the carry-over picker | the status `CLEARED_BY_TRANSFER` (below) |
| `registration.summer_evidence` | the Summer's result evidence | the word `CLEARED_BY_TRANSFER` (below) |

`finance.gst_eps_rows` (GST and EPS only, never cleared), the Summer's result counts and the programme history are not changed.

**The picker.** A cleared course is listed with the status *CLEARED BY TRANSFER* and the reason "Cleared by your transfer (TCL/…):
not required in your new programme". It can never be ticked.

**Drafts and the drop.** A `CARRYOVER` entry of a cleared course that is not owed again since (`registration.carryover_cleared_now`)
comes off the student's draft and returned registrations: when the clearance applies, at every top-up and on every save of the form
(the house's way since V512 to take a stated carry-over off a draft). An entry ICT Support added on a ticket stays (the ticket wins), and
a withdrawn entry is left. The student may **drop** such an entry from any registration they may still change: "a carryover cannot be
dropped; it must be repeated" is no longer said of it. The add and drop panel offers **Drop** for it while add and drop is open, and
the registered list marks it. The draft form lists and counts a carry-over the registration still holds that today's menu no longer
lists (a cleared one ICT Support placed on a ticket, say), as `registration.units_of` counts it, with a **Drop** while add and drop is
open and otherwise the words to drop it then or ask ICT Support; the registration note names such courses and how each comes off
(dropped on the page while add and drop is open, or when it opens; a locked registration is the semester's record: no drop door
changes it (the student's and the office's drops refuse `REGISTRATION_STATE`), and only the Director of ICT's Course Registration
Correction (V772) can take a course off it, with a reason; the note says the course stays on it and is not asked again, V791). Since
V791 the note follows the server's state of each course: it tells the student to drop only a course read *Not required — cleared by
your transfer* (`CLEARED_BY_TRANSFER`), which the add and drop panel offers to drop, and of one read *Cleared later by your transfer*
it says "… was owed when this registration was made and cleared later by your transfer: it stays on it as the semester's record, and
you are not asked to take it again." **ICT Support** (its student profile draws **Drop** for such a carry-over whose class holds no
mark, V791) **and the Academic Office's Student edit page** (the office's drop, `registration.support_drop_checks`, on a registration
that is not locked) drop such a carry-over as the student may, a ticketed one included: "<code> is a carry-over the student's transfer
cleared: not owed, so it may be dropped."; one whose class holds a mark of the student's is examination history, never dropped ("<code>
is a carry-over the student's transfer cleared: not owed, and its mark here is examination history.", V791). A not-cleared carry-over
still cannot be dropped, by the student or by an office. Since V791, on a locked registration, or an approved one whose add and drop
has closed (the semester's sitting), a clearance whose cut came after the registration's sitting reads *Carry-over* "Cleared later by
your transfer (…)" (`CLEARED_LATER_BY_TRANSFER`): the student sat it while it was owed, so it is that semester's record: no screen
offers its Drop, the office's drop refuses it ("<code> was owed when this registration was made and cleared later by the transfer
(TCL/…): it is this semester's record and is not dropped.") and the reconciliation keeps it. Until then, a registration submitted
before the transfer and approved by the Head of Department while add and drop is still open reads the course *Not required — cleared
by your transfer*, and the student drops it on the page ([passed-carry-over.md](passed-carry-over.md) §4).

**A voluntary registration.** A cleared course is never placed, required or offered as a carry-over. A student may still add it on
Add Other Course as an ordinary course where the flexible registration rule allows it (`registration.flex_rule().other_scope`; under the
default scope, PROGRAMME, a course of the former department is refused with `REG_NOT_AVAILABLE`).
Its result is recorded as any result is; while the clearance is in force a failure of a course cleared whole is not owed.

**Graduation.** A cleared course is not *Outstanding courses* (`OUTSTANDING_COURSES`), so it no longer refuses graduation
(`GRAD_CARRY_OVER`) and the final clearance's academic check follows. *Awaiting a result* is unchanged (§4).

**The broadsheet as of a period.** A broadsheet keeps what was true when its period ran. The "CO:" remark of a cleared course is left
off for a period only when that period is at or after the cut **and** in or after the session the course was cleared in
(`cleared_session`: the calendar's session on the day, or the University's current session when that is earlier — the reading that
decides whether a swap is recorded late, so a transfer recorded in its own session is cleared in that session). The same rule reads the sheet's own sittings: a failure **on** the sheet of a course cleared whole, in such a
period, names no "CO:" either, and that failure alone no longer makes the standing *Carryover* (the API's `ResultsRepository.clearedAsOf`
over `registration.cleared_carryovers`); the mark, the F, the units and the GPA stay exactly as they are. Reconciling a transfer from
years ago does not rewrite the broadsheets of the sessions between. A restored obligation or a revoked clearance shows the remark
again.

**The Summer (V779).**

- A cleared course leaves the Summer pool: the pool reads the carry-over list and the new programme's structure.
- The evidence of a cleared, failed course is `CLEARED_BY_TRANSFER` (*Cleared by a transfer: not owed*), never *No result on record*.
  The precedence is now PASSED, AWAITED, CLEARED_BY_TRANSFER, FAILED, NO_RESULT. The reconcile acts on a pass, a failure or no result
  only, so a cleared course's selection keeps its state, its entry type and any flag.
- A **live** selection of a newly cleared course (its course charge DUE or PAID; Pending verification or Confirmed outstanding) has
  its evidence stored as `CLEARED_BY_TRANSFER` and is flagged for the Academic Office (`EVIDENCE_CHANGED`, note "Cleared by transfer
  TCL/…: a former-department carry-over, not owed in the new programme"), once a selection for the clearance: every course the
  clearance clears when it applies is read, and a selection it flagged before is never flagged again (so a flag the Office decided is
  not raised again), while one made while the clearance was out of force (revoked, the student on another programme, the step-down
  reversed) is flagged when it comes back into force. One already flagged for this evidence is left as it is. The
  Office decides it on the Summer desk: *Not outstanding* (with V779's credit) or *Confirm* (the student takes it by choice). **V789
  moves no money.**

## 6. The desk

```text
Students (Administration for the Super Administrator)
 → Transfer carry-over clearance   (/transfer-clearance, and /transfer-clearance/{id} for one transfer)
```

On the menus of the Academic Office, the Registrar, the Deputy Registrar, the Super Administrator and the Director of ICT next to their
transfer items, and of the Head of Department and the Dean next to *Inter-Departmental Transfer*. The page opens with the note *What
this desk does*: "A student who transfers to another department or programme for academic underperformance, with the level stepped
down, no longer registers the carry-overs of the former department. Each completed transfer is listed here. The clearance applies once
two facts are recorded: the ground (with the Senate or committee reference) and the step-down. Results, grades and CGPA are never
changed."

**Who.** Deciding offices (*deciders*): the Academic Office, the Registrar, the Deputy Registrar and the Super Administrator. Readers:
those, the Director of ICT, the Head of Department and the Dean. A Head of Department reads only the transfers into or out of their
department, a Dean those of their faculty (`OfficeScope`), and opening another is refused (`TCL_SCOPE`: "That transfer is not in your
department." / "… faculty."). The database checks the acting office again on every act.

**Tabs.** *Needs review (n)* (Ground not recorded, No step-down on record, For review, and a Cleared clearance with a course still for
review or a correction asked for), *Cleared (n)*, *Not cleared by this rule (n)*, *Revoked (n)*, *All (n)*. In *Needs review*, the
transfers whose own record shows a step-down come first, then those with no step-down on record, then those for review, then those
with no ground, newest first; elsewhere, the latest changed first.

**Filters.** Search (name, matriculation or admission number, the TCL reference, the transfer's reference), effective session,
faculty, department, programme (either side of the transfer). A Head of Department's and a Dean's are fixed by their scope. A page
holds 50 rows (the API serves at most 200 a call).

**Columns.** Student (name, matriculation number) · Former (department, programme) · New (department, programme) · Levels (the
recorded drop, *previous → new*, or the record's levels while none is recorded, with the basis) · Effective (session, semester) ·
Transfer approval (status, reference, date) · Former carry-overs (identified) · Cleared (with *restored n* when any) · Clearance status
(the state and its flags). A row opens the detail.

**Flags.**

| Flag | Shown as | When |
|---|---|---|
| `GROUND_NOT_RECORDED` | Ground not recorded | the clearance is `UNCLASSIFIED` |
| `STEP_DOWN_ON_RECORD` | Step-down on the transfer record | `UNCLASSIFIED`, not recorded late, and the transfer's own record shows a lower level: only the ground is missing |
| `LEVELS_TO_CONFIRM` | Levels to state from the approval | recorded late, no basis stated, and the record's levels read as a drop |
| `STEP_DOWN_NOT_RECORDED` | No step-down recorded | `NO_STEP_DOWN` |
| `LEVEL_DECISION_TO_LINK` | A step-down decision to link | `NO_STEP_DOWN` and a level decision could be linked |
| `LEVEL_RESTORED` | Step-down reversed | `REVIEW`, `LEVEL_RESTORED` |
| `MOVED_SINCE` | Moved again since | the student's programme is not the one the clearance holds for |
| `COURSES_TO_REVIEW` | Courses to review | a standing line is for review |
| `LINES_OUTSIDE_PERIOD` | Courses outside the corrected period | a line no longer stands after the cut was corrected |
| `SEMESTER_ASSUMED` | Semester assumed | the cut's basis is `DEFAULT`: no registration placed it, or a restored transfer with no semester or a swap recorded late (§3) |
| `OPEN_REQUEST` | Correction asked for | a request of the Director of ICT waits |
| `STILL_REGISTERED` | A cleared course still registered, result awaited | a cleared course is an entry, not dropped or withdrawn, with no published result, on a submitted, approved or locked registration: graduation waits for that result (§4) |
| `DUPLICATE_MOVE` | Recorded twice | another clearance of the student has the same programmes |
| `CARRIED_FORWARD` | Carried forward | an officer carried the clearance forward (§11) |

**Record the ground for many at once** (deciders). Tick rows of the page (or *Select this page*) and press *Record the ground for the
ticked*: the ground (*For academic underperformance* / *Not for academic underperformance*), one reference (required for
underperformance) and one note. The ticks hold on the page shown: a page holds 50 transfers, and a change of page, tab or filter clears
them ("Ticks hold on this page only … a longer list, such as a Senate minute's, is recorded a page at a time"), so one press records at
most the 50 rows of a page; 200 is the API's limit a call (`TCL_BULK_SIZE`), never the screen's. Each transfer is evaluated and
applied on its own, and the answer lists the rows done (each with its state and "<n> cleared", or "nothing cleared" for any state but
Cleared) and the rows refused, each with its reason. This suits a Senate minute that lists students, and marks voluntary transfers
*Not for academic underperformance* quickly. Many at once never states levels or a period: a transfer that needs them stays *No
step-down on record* for its detail page. **A step-down an officer already stated** (a level decision linked, or the approval's
levels) **is kept**: the dialog shows each ticked row's step-down, marked *kept* where an officer stated it, and only a new one stated
on the transfer's own page replaces it. A ticked row whose stated step-down no longer holds (a linked decision reversed since, say)
is refused with that reason and left as it was, never reset to *No step-down on record*. A row's *cleared* counts the courses it
clears now: none unless the clearance is Cleared and in force. A lost deadlock, a serialization failure or a lock not had in time
fails the whole press, which the API runs again whole (`DeadlockRetry`); only a refusal is answered row by row.

**Re-check now** (deciders and the Director of ICT). A dry run first: how many completed transfers would be listed, how many
clearances would change state, and the courses that would be added by verdict. **Apply** then runs it: it lists the completed transfers
not yet on the desk, evaluates every Cleared clearance (and every one *For review* because its step-down was reversed) of a student not
graduated, and adds the courses found since. It applies only what officers have already recorded.

**Download CSV** (readers, within their scope). The rows of the tab and filters, one a transfer, at most 5,000 (above that,
`TCL_EXPORT_SIZE`: "More than 5,000 rows: filter the list before downloading."), UTF-8 with a byte-order mark, named
`transfer-carry-over-clearance-<tab>.csv`, recorded on the export log. Its header, literally:

```text
Student,Matric no,Former department,New department,Former programme,New programme,Previous level,New level,Step-down recorded by,Reason for transfer,Transfer's own reason,Approval reference,Transfer reference,Transfer approval,Effective session,Effective semester,Carry-overs identified,Cleared,Kept (new programme),Kept (GST/EPS),For review,Restored,Courses cleared,Applied on,Ground recorded by,Applied by,Clearance status
```

**Corrections asked for** (the requests panel, shown to deciders and to the Director of ICT): the corrections the Director asked for, decided or
withdrawn in place. Each row carries the officer who asked (A12's `requested_by` and `requested_by_name`): **Approve** and **Decline**
are offered only on another officer's request, and **Withdraw** only on the officer's own, on the desk and on the transfer's page (the
database refuses the rest: `TCL_REQUEST_OWN`, `TCL_REQUEST_NOT_YOURS`).
Each confirmation says what will happen, for example "Approve: ABC 201 will be owed by the student again."

### One transfer

1. **The transfer.** The source (*Inter-departmental transfer* / *Programme swap (academic transfer)* / *Transfer restored from the
   old portal*), its reference, the approval, approved on and by, the former and new faculty, department and programme, the levels on
   the record, the effective session and semester with their basis, and the transfer's own reason.
2. **Recorded facts.** The ground (the word, reference, note, who recorded it and in which office, when) or *Not recorded*; the
   step-down (the basis, previous → new, the linked decision) or *Not recorded*; the exclusion's words.
3. **Record the ground** (deciders; not for a transfer the rule excludes). The ground; the Senate or committee reference; the note (ten
   characters or more); the source of the step-down: *As the transfer record shows* (only when it shows a drop and was not recorded
   late), *A level decision* (the linkable decisions, each "12 Nov 2026 · 300 → 200 · <reason> · <officer>"; the others greyed with why
   not: "made by no officer", "reversed by a correction of <date>", "the student moved again before it (<ref>)", "made in <session>, not
   the session the transfer took effect in", "it set <n> Level, the transfer placed the student at <m> Level", "another level decision
   of <date> lies between it and the transfer"), or *Levels in the approval document* (a restored or late transfer: the previous and new
   levels, with the record's own levels beside them and the words "Levels on this record are those on the day it was recorded; state
   the levels in the approval"); and the effective period (*Leave as it is* by default). **Preview** shows the state the transfer would
   reach and the courses with their verdicts, writing nothing. **Record** is open only after a preview with no refusal, and is refused
   if the clearance moved on since the page read it (`TCL_STATE_MOVED`). Recording the same thing again changes nothing (the answer
   says it was already done).
4. **Former-department carry-overs.** Each line: the course (shown code, and the code as taken), title, units, first and last failed
   (session, semester), the verdict (with the course of the same family), the basis, cleared on and by, and its state: *Restored — owed
   again: <reason>*, *Outside the effective period (corrected)*, or *Required by the current programme* on a clearance carried forward.
   - Deciders: **Clear** a line for review or still owed ("The student will no longer be asked to register ABC 201."; for a course the
     new programme requires: "…; a failure after the transfer stays owed: the new programme takes this course"), and **Restore the
     obligation** on a cleared line ("ABC 201 will be owed by the student again, placed on their next registration."). Each needs a
     reason of ten characters or more. A General Studies course is never cleared (`TCL_GENERAL`).
   - The Director of ICT: **Ask for a correction** on a line, **Ask for a revocation** or **Ask an officer to look again** for the
     whole clearance.
   - None of these for a graduated student: "Graduated: this clearance is kept as it was when the student graduated".
5. **Found since the clearance** (in force only): the courses the rule finds that are not lines yet. **Re-check this student** (a
   dry run, then Apply). **Owed now, not found by the rule**: a course the student owes whose every failure lies after the cut, so the
   rule did not find it. A decider may **Clear** it (it gets an officer's line, which stands whatever the cut and clears the whole
   course), unless the new programme requires it ("the new programme takes <code>: its failures after the transfer are its own") or it
   is a General Studies course; the Director of ICT may **Ask for it to be cleared**. **Carry forward to <current programme>** (§11).
6. **Effects on registration.** Draft entries still holding a cleared course; *Still registered* rows ("Registered before the
   clearance; withdraw through Registration corrections if it must go"); Summer selections ("Flagged for the Academic Office on the
   Summer desk").
7. **Owed now.** What the student's carry-over list shows today.
8. **History.** Every act: date, act, from → to, course, reason, reference, by whom and in which office, the request's reference.

**Revoke** (deciders, a reason of ten characters or more): a Cleared clearance becomes Revoked, its lines inert, every course owed
again from the next read. Recording the ground again classifies it afresh (it starts from *Ground not recorded* and is evaluated).

### The ground on the transfer forms

Shown only to the deciding offices, as a section *Academic underperformance* with the box "This transfer is for academic
underperformance (the carry-overs of the former department are cleared once the level is stepped down)". Ticked, it asks for the
Senate or committee reference and a note, and optionally the effective period ("The transfer took effect in another period"). The
ground is recorded **in the same transaction** as the transfer, so the clearance applies at the moment of approval.

| Form | Where | The step-down |
|---|---|---|
| Programme swap, one student (kind *Academic transfer* only) | `/programme-swap/{id}` | A line "Level: 300 → 200 (a step-down)" or "Level unchanged: nothing is cleared unless the level is stepped down". A swap whose effective session is earlier than the current one is a late record: the form asks the approval's two levels instead |
| Bulk swap | `/programme-swap` → *Swap selected (n)* | As the single swap. A batch whose effective session is earlier than the current one is recorded late for every student: the form asks the approval's level before the transfer, one for the batch as its new level is (it must be above the new level), and says that left unstated each transfer is listed *No step-down on record* for its own page; a student the approval moved from another level is swapped on their own |
| Restore a transfer approved on the old portal | `/programme-swap/{id}?restore=1` | *Levels in the approval document* (previous and new, optional): "The levels on this record are those on the day it is restored. State the approval's levels for the step-down to be recorded" |
| Inter-departmental transfer, the Academic Office's final approval (REG_OK) | `/transfers/{id}` | *Step the level down to*: the new programme's levels below the student's (preselected with the committee's recommended level where there is one): "Recorded on the transfer as the level the student is admitted into" |

**The IDT's step-down is recorded on the transfer, never on the level desk.** The level stated at the final approval is written to the
application's recommended level (`registration.transfer_clearance_idt_level`), which the approval then applies to the record as it
always has, with no change to any registration. A correction on the level desk would instead carry the new level into every
registration of the session still at the old level, approved and locked ones with results included (V641), and relabel history. The
level must be a level of the new programme below the student's level and below the level the application was made from, and equal to
the committee's recommendation where there is one (`TCL_LEVEL_BASIS`); it is stated only at the final approval (`TCL_IDT_STAGE`). A
refused level stops the approval: the transfer is not effected, because the level was part of the act asked for. No screen calls
`/effect`; an IDT effected there is listed *Ground not recorded* (with *Step-down on the transfer record* when the committee
recommended a lower level).

**A refusal of the clearance never undoes the transfer.** The office (`TCL_OFFICE`, 403), a missing reference (`TCL_REFERENCE`), a
short note (`TCL_REASON`), a ground on a swap that is not an academic transfer (`TCL_GROUND_KIND`: "A ground is recorded on an academic
transfer only."), a ground at an IDT stage other than the final approval (`TCL_GROUND_STAGE`: "The ground is recorded at the Academic
Office's final approval.") and the IDT level are checked **before** the transfer is written, and refuse the whole request. Anything
decided after it (an exclusion, a step-down that does not hold, a swap that ended FAILED) is caught: the transfer stands, and the result
line reads "The transfer is made. The ground was not recorded: <words>. Record it on Transfer carry-over clearance." Otherwise it
reads "Former-department carry-overs: <state>; <n> cleared (TCL/…)" for a clearance Cleared, and "…: <state>; nothing cleared (TCL/…)"
for any other state, whatever lines it holds from before.

### The bulk upload (V587, V669)

**Bulk Inter-Departmental Transfer** (`/transfers/bulk`) gains a column **Transfer Ground** (`transfer_ground`), right after Transfer
Type: 18 columns. **UNDERPERFORMANCE** (or ACADEMIC UNDERPERFORMANCE; spaces and dashes are read as `_`) records the ground for the
row once its transfer is made, with the row's Approval Reference (else the batch's) and the note "Bulk transfer IDT/…: <the row's
Reason, else the batch's>"; a row's Effective Semester of 1 or 2 is the cut's semester. Blank (or INTER_DEPARTMENTAL) records nothing.
Any other value is reported on the row (`TCL_GROUND`: "Transfer Ground reads <value>: leave it blank or write UNDERPERFORMANCE").

The restoration template (*these transfers were approved on the old portal*) also gains **Level Before Transfer**
(`level_before_transfer`) after Approved On: 20 columns. **Old Level** stays the record's current level, as the upload's checks require
(`SOURCE_LEVEL_MISMATCH` otherwise). Level Before Transfer is the level the approval says the student held before the transfer; the
checks never read it, so it cannot make a row invalid. Filled above the New Level, it records the step-down as *Levels in the approval
document*. On a swap batch recorded in its own time the record's own levels carry the drop, and a Level Before Transfer is refused for
that row (`TCL_LEVEL_BASIS`, the transfer still made).

The page warns before the upload: Transfer Ground UNDERPERFORMANCE with no Approval Reference on the row or the batch ("… the ground
will not be recorded"), an unknown value, and a Level Before Transfer that is not above the New Level ("…: no step-down is recorded
from it"). Each row's result shows the clearance (state, courses cleared, or the refusal). The ground is recorded only when the
officer who uploads is a decider; for a batch the Director of ICT prepares, the two columns are ignored and the answer says so
(`"clearance": {"skipped": "TCL_OFFICE"}`). The transfers are made either way.

### The record (the owner's §5)

Every clearance is kept in `registration.transfer_clearance` (reference `TCL/YYYY/NNNNNN`, one for each transfer, unique by source),
its courses in `registration.transfer_clearance_course` (one line a course, as found, never changed except by an officer's verdict or a
course merge, `TCL_LINE_KEPT`), and every act in `registration.transfer_clearance_event` (write-once, `TCL_EVENT_KEPT`). The event of a
clearance applied or topped up carries the owner's record whole:

| The owner's field | Kept as |
|---|---|
| Student name; matriculation number | the student's record, and the event's `student_name`, `matric_no` |
| Former department; new department; former programme; new programme | the clearance's `from_dept`, `to_dept`, `from_programme`, `to_programme` (`transfer_to_programme` keeps the transfer's own), and the event's facts |
| Previous academic level; new academic level | `previous_level`, `new_level` (the recorded drop), with `level_basis`; `from_level`, `to_level` are the transfer record's |
| Reason for transfer | the ground and the officer's note, and the transfer's own words (`transfer_reason`) |
| Transfer approval reference | `ground_reference` (the Senate or committee's) and `source_ref` (PSW/…, IDT-…, the old portal's) |
| Effective academic session | `effective_session`, `effective_semester`, `semester_basis` |
| Former carry-over courses cleared | the standing cleared lines not restored (course, as taken, title, units, first and last failed) |
| Date clearance applied | `applied_at`; each line's `cleared_at`; each event's time |
| Authorised officer or system process | who recorded the ground and in which office; each event's actor and office (the system's acts have none and name their route: SWEEP, TRIGGER, TRANSFER_FORM); each line's `cleared_by` (none: the system) |

The student's record shows that the carry-overs were cleared by a transfer in three places: the student's own notes (§8), the full
record's panel, and each history row's `cleared_by`.

## 7. The Director of ICT

The owner's §6: the Director of ICT must be able to investigate a case where the portal wrongly kept former-department carry-overs, but
must not have unrestricted authority to alter academic results or override academic approvals.

The Director of ICT (`ict`) **may**:

- read the desk, every clearance and every line;
- run **Re-check now** and **Re-check this student**: they apply only what officers have already recorded, and are the technical
  remedy for a clearance that missed a course (a late result, a course found since);
- **ask** for a correction, with a reason of ten characters or more: clear a course (including a course the student owes that has no
  line), restore a course, revoke the clearance, or ask an officer to look again. Each request has a reference `TCR-YYYY-NNNNN`;
  the same request is not asked twice while it waits (`TCL_REQUEST_OPEN`); the Director may withdraw their own while it waits.

The Director of ICT **may not** record a ground, clear or restore a course, revoke, or carry forward (`TCL_OFFICE`, 403). Those acts
decide what a student must register and whether they may graduate: they are academic decisions. A request is decided by the Academic
Office, the Registrar or the Deputy Registrar (or the Super Administrator), never by the officer who asked it (`TCL_REQUEST_OWN`): the
shape of V772's Course Registration Correction, where ICT asks and the Registry decides. A decline needs a note of ten characters or
more; approving *Look again* records the decision, and the officer then records the ground afresh.

## 8. The student

**Carry-overs page** (`/student/carryover`). While a clearance is in force, a note *Former-department carry-overs cleared by your
transfer*: "Your transfer from {former programme} to {new programme}, approved for academic underperformance under {reference} with
your level set from {previous} to {new} Level, cleared {n} carry-over course(s) of your former department from {session} ({semester}).
You do not register them again. Your results, grades and CGPA are unchanged, and every attempt stays on your transcript." Below it, a
panel *Cleared by your transfer* (the transfer's reference · TCL/…): each course with its units and when it was first and last failed.
*Cleared since* lists only the courses passed since; a course a transfer cleared is not listed there.

**Course Registration** (`/student/register`). Above the carry-over panel, a note *Former-department carry-overs cleared*: "{n}
carry-over course(s) of your former department were cleared by your transfer ({TCL/…}): they are not added to your registration and you
are not asked to register them. Carry-overs of your new programme stay with you." with *See them*. The carry-over picker shows such a
course as *CLEARED BY TRANSFER*, never tickable. The dashboard's counts follow the server.

**The notice** `TRANSFER_CARRYOVERS_CLEARED` (*Former-department carry-overs cleared after your transfer*), by e-mail, SMS and the
portal, once for each clearance, the first time it clears at least one course, whether the act cleared it or an officer's
correction did (a *Clear* on a line or on a course owed but not found, or a request so approved, when the act itself found nothing to
clear; `registration.transfer_clearance_tell`, event key `TRANSFER_CARRYOVERS_CLEARED:<id>`; A6's answer carries `told`):

> Your transfer from [FORMER_PROGRAMME] to [NEW_PROGRAMME] was approved for academic underperformance with your level set to
> [NEW_LEVEL] Level ([REFERENCE]). [COUNT] carry-over course(s) of your former department are cleared from the [EFFECTIVE_SESSION]
> session ([CLEARANCE_REF]): you do not register them again, nor a later sitting of them. Carry-overs your new programme requires stay
> with you.

Courses added to the clearance later are shown on the page and not sent again. The notice is not mandatory (the template may be
switched off on Notification templates). A failure to queue it never stops the clearance.

## 9. Existing transfers

**Discovery.** The migration lists every completed transfer of the three sources (§2) as a clearance, `UNCLASSIFIED` or `NOT_ELIGIBLE`
(with the exclusion), and **clears nothing**: no ground is recorded anywhere before V789. Its notice gives the number listed and the
breakdown of those excluded. A fresh database lists none. From then on a trigger on each source lists a transfer the moment it is
completed (an effected application, a completed academic-transfer swap, a restored transfer), and the hourly re-check lists any it
missed.

**The review.** *Needs review* lists them, those whose own record shows a step-down first (they need only the ground). The Academic
Office records the ground transfer by transfer (with the step-down where the record does not carry it), or a page of ticked rows at
once under one Senate minute; marks voluntary transfers *Not for academic underperformance*; and leaves the ambiguous ones for review. A
transfer with no recorded ground or no recorded step-down is never cleared (the owner's §7).

**The old portal's transfers.** A student the old portal moved, with no transfer recorded on this portal, is not a transfer to the
rule: a matriculation number never places or clears a student (V669). Each must first be restored (**Restore a transfer approved on the
old portal**, one by one, or the bulk restore with Transfer Ground, Approval Reference and Level Before Transfer filled), and the
clearance applies as each row is restored. Owner question Q2.

**On the 22 October copy** (aggregates only; not re-measured):

| | |
|---|---|
| Completed transfers (what discovery would list) | **0**: no programme swap, no restored transfer (the table did not exist at V637), no effected application |
| Applications not completed (not candidates) | 9: 5 applied, with no recommended level; 4 recommended by the committee at 200 Level from 300. Once approved and effected, those 4 carry a step-down on their own record and need only the ground |
| Students whose matriculation number names another department, with no transfer recorded (`people.department_changed`'s test) | 628, of whom 54 owe 290 student-course pairs |
| The 290 pairs, read through the first draft of the rule with the former department's programmes standing in for the unknown former programme | 217 cleared (44 students), 37 still owed for the new programme (25), 24 General Studies (24), 1 a new-department course for review (1), 11 neither programme's, for review (6). None was owed only by the former department |
| The same pairs under the rule as built | about 21 move to review: of the 37 still owed for the new programme, 7 are bound to it only as Electives and 12 have no Core binding (for review unless a required binding exists); of the 217 cleared, 1 has a course of the same code family and 1 a course of the same title in the new programme. 18 of the 290 pairs (9 students) were failed in two or more sessions |
| Course twins recorded (`catalogue.course_twin`) | 0 |
| College programmes (`college.programme_rule`) | 1, MBBS: 1,707 students, of whom 93 owe 196 pairs on the University's form |
| Level decisions (`people.cohort_decision`); CCE students | 0; 0 |

These 628 are not candidates and are not counted by the desk until each is restored.

## 10. Later results, a reversed step-down and the hourly re-check

**Results that arrive later** (an old-portal upload, V771; a held result posted, V775) are covered by finding the courses again. The
top-up adds lines and never changes a line already found: the officer's corrections and the first finding stand. It runs at the act,
at every re-check from the desk, and hourly. A late former-department F is therefore owed for at most an hour before it is cleared and
taken off the drafts.

**The hourly re-check** (`TransferClearanceWatch`): at 35 minutes past each hour, Africa/Lagos (`moaum.transfer-clearance.sweep-cron`,
default `0 35 * * * *`; off with `moaum.transfer-clearance.enabled=false`, on by default; the integration tests turn it off). It runs
as the system, with the Academic Office as its office and "transfer clearance re-check" as its reason, one instance at a time. A
student whose record another act holds at that moment is skipped (`busy`) and taken at the next run; an error on one clearance is
reported with its reference and the run goes on. It logs a warning on failure, and the courses added when it adds any.

**A step-down reversed.** A later correction on the level desk that takes the student from the clearance's new level back to its
previous level or above (decided after the transfer's completion, or after the linked decision) means the owner's fourth condition no
longer holds. At the next evaluation (an act, a re-check, the hourly run) the clearance goes to *For review*, `LEVEL_RESTORED`, which
is not in force: the courses are owed again until an officer decides. A normal progression a year later is not a reversal: only a
`LEVEL_CORRECTION` back to the previous level or above is. A decision so reversed can no longer be linked. The gap is at most an hour,
as for late results.

## 11. Moving again, returning, merges, carry forward, a graduated student

**In force.** A Cleared clearance holds only while the student is on the programme it holds for (`to_programme`). Its lines are kept
and inert otherwise, and nothing is deleted:

- **A → B, then B → C.** The A → B clearance goes out of force. If B → C is itself an underperformance transfer, its own clearance reads
  A's courses as former-programme courses too (§3, step 6).
- **A → B, then back to A.** Out of force: the former programme's courses are owed again in it.
- **A programme merge** (V574) moves the clearance's programme with the student (programme reference policy MOVE), so it stays in force.
- **A correction** (a *Programme correction* or *Legacy migration correction* swap) or a transfer not for underperformance takes the
  clearance out of force. A decider may **carry it forward** to the student's programme now (*Carry forward to <programme>*, a reason
  required): "The cleared courses stay cleared on <programme>. Check the courses marked Required by the current programme afterwards."
  The transfer's own programme is kept; the lines stay as found, the new programme's top-up runs, and the answer lists the cleared
  courses the current programme requires, for the officer to restore where right. It is refused for a student back on the former
  programme, on the programme the clearance already holds for, or on a programme the rule excludes (`TCL_CARRY_FORWARD`). The page
  names the programme from the clearance's `programme_code` and `programme_name` (the student's programme now, A2) and does not offer
  the carry-forward to a student back on the former programme; it says instead *Not in force: the student is back on the former
  programme* ("The courses this transfer cleared are owed again: the student is on <former programme> once more, and nothing is
  carried forward to it.").

**A course merged or renamed.** A line follows its course: a code rename cascades and `catalogue.merge_course` moves the line to the
course kept. Two lines of one clearance meeting on one course are a merge conflict (`MERGE_CONFLICT`), as for any course merge. Anything
else that would change a line is refused (`TCL_LINE_KEPT`).

**A graduated student.** Graduation passed the graduation check on the clearance as it stood. Once the student is GRADUATED, correcting a
line, revoking, recording the ground again and carrying forward are refused (`TCL_GRADUATED`: "put the graduation right first"), and
neither the hourly run nor a re-check adds a line or evaluates the clearance again. An error is put right through the graduation
correction route first.

## 12. Errors

A refusal raised in SQL as `CODE: words` reaches the screen as `{code, detail, remedy}`. SQLSTATE 23514 and P0002 are answered 422;
42501 is answered 403. A code the API raises itself (a `DomainRuleViolation`) is 422.

| Code | HTTP | Words | Raised by |
|---|---|---|---|
| `TCL_ACTOR` | 422 | a transfer's ground is recorded by a person | the acts |
| `TCL_OFFICE` | 403 | the ground of a transfer is recorded, and its carry-over clearance corrected, by the Academic Office, the Registrar or the Deputy Registrar | every deciding act, and the transfer doors before the transfer is written |
| `TCL_REQUEST_OFFICE` | 403 | a correction of a transfer clearance is asked for by the Director of ICT | a request |
| `TCL_RECHECK_OFFICE` | 403 | the re-check is run by the Academic Office, the Registry or the Director of ICT | the re-check |
| `TCL_NOT_FOUND` | 422 | no such transfer clearance | the acts on an id |
| `TCL_SOURCE` | 422 | that is not a completed transfer this rule reads: an effected inter-departmental transfer, a completed academic-transfer swap or a restored transfer | the transfer doors (reported, the transfer kept); a bulk row ("No restored transfer was found for this row") |
| `TCL_EXCLUDED` | 422 | this transfer is not cleared by this rule: <exclusion> | recording the ground |
| `TCL_STATE_MOVED` | 422 | this clearance has moved on since you opened it: it is now <state> | recording the ground |
| `TCL_GRADUATED` | 422 | the student has graduated: their clearance is kept as it was at graduation; put the graduation right first | recording the ground on a cleared clearance, correcting, revoking, carrying forward |
| `TCL_GROUND` | 422 | say whether the transfer was for academic underperformance (UNDERPERFORMANCE) or not (OTHER) | recording the ground; a bulk row |
| `TCL_REFERENCE` | 422 | give the Senate or committee reference that approved the transfer for academic underperformance | recording the ground; the transfer doors; a bulk row |
| `TCL_REASON` | 422 | say why, in ten characters or more | every act with a reason or a note |
| `TCL_SEMESTER` | 422 | the transfer took effect in a session of the calendar, not after the current one, in the first or the second semester (the session current today, the later of the calendar's and the University's; a semester stated alone is held to the stored session) | recording the ground |
| `TCL_LEVEL_BASIS` | 422 | the step-down is the transfer record's, a level decision, or (for a restored or late-recorded transfer) the levels in the approval document, the new level below the previous and equal to the transfer's; at an IDT approval, a level of the new programme below the student's | recording the ground; the IDT final approval |
| `TCL_LEVEL_DECISION` | 422 | that level decision is not a step-down of this student made by an officer for this transfer (after it with no move between, or before it in its session at the level it placed the student), nor reversed since | recording the ground |
| `TCL_IDT_STAGE` | 422 | the level is stated at the Academic Office's final approval | the IDT approval |
| `TCL_NOT_CLEARED` | 422 | a course is cleared, restored or a clearance revoked or carried forward only on a cleared clearance (in force, for a correction) | correcting, revoking, carrying forward |
| `TCL_CARRY_FORWARD` | 422 | the student is on the programme this clearance holds for / is back on the former programme / is on a programme this rule excludes: <words> | carrying forward |
| `TCL_COURSE` | 422 | <code> is not one of the courses this clearance found, nor owed by the student | correcting; a request |
| `TCL_LINE_STATE` | 422 | <code> is already cleared / already owed / required by the new programme: its failures after the transfer are its own | correcting |
| `TCL_GENERAL` | 422 | a General Studies course (GST or EPS) is not cleared by a transfer | correcting |
| `TCL_ACTION` | 422 | say what is asked: CLEAR_COURSE, RESTORE_COURSE, REVOKE or LOOK_AGAIN (an officer: CLEAR or RESTORE) | correcting; a request |
| `TCL_REQUEST_OPEN` | 422 | the same correction is already asked for (<ref>) | a request |
| `TCL_REQUEST_DECIDED` | 422 | this request is already <state> | deciding, withdrawing |
| `TCL_REQUEST_OWN` | 422 | the officer who asked does not decide their own request | deciding |
| `TCL_REQUEST_NOT_YOURS` | 422 | a request is withdrawn by the officer who made it | withdrawing |
| `TCL_BULK_SIZE` | 422 | up to 200 transfers are recorded at once | many at once |
| `TCL_LINE_KEPT` | 422 | a line of a transfer clearance is kept as it was found; only its verdict is corrected | any other change of a line |
| `TCL_EVENT_KEPT` | 422 | the history of a transfer clearance is not changed or deleted | any change of the history |
| `TCL_SCOPE` | 422 | That transfer is not in your department. (… faculty.) Remedy: Choose a transfer of your own department; your office bounds what you see. | the API, for a Head of Department or Dean |
| `TCL_GROUND_KIND` | 422 | A ground is recorded on an academic transfer only. Remedy: Choose Academic transfer as the kind, or leave the ground out. | the swap doors |
| `TCL_GROUND_STAGE` | 422 | The ground is recorded at the Academic Office's final approval. Remedy: Record it on Transfer carry-over clearance once the transfer is effected. | the IDT approval |
| `TCL_EXPORT_SIZE` | 422 | More than 5,000 rows: filter the list before downloading. Remedy: Choose a session, faculty or department. | the CSV |
| `TCL_REFUSED` | — (in the answer; the transfer stands) | The carry-over clearance could not be recorded. (or the database's own words) | the transfer doors, for a refusal after the transfer that carries no code of its own |

## 13. Left to the owner

Each default stands until the owner answers.

- **Q1. A transfer approved on the old portal, or recorded late on the swap form: may an officer record the step-down from the approval
  document?** The portal never held such a student's level before the transfer; the restored transfer's and the late swap's
  `from_level` is the record's level on the day it was recorded, so the step-down cannot be proved from portal data. *Default: yes*,
  for restored and late-recorded transfers only (*Levels in the approval document*): the officer records the previous and new level the
  approval named by the reference states, and the new level must equal the level the transfer placed the student at; in bulk, the
  restore template's Level Before Transfer carries the previous level. *If no*: those transfers stay *No step-down on record* and are
  never cleared, because the rule requires a recorded step-down.
- **Q2. Will the University supply the old portal's transfer list, with the reasons and levels?** On the 22 October copy, 628 students
  carry a matriculation number of another department with no transfer recorded on the portal; the old portal's applications export
  was never supplied (V727). *Default*: they are left as they are, and the desk says how to restore them. With the export, the
  Academic Office restores them in bulk with Transfer Ground, Approval Reference and Level Before Transfer filled, and the clearance
  applies as each row is restored.
- **Q3. Should a former programme's deferred courses go with the transfer too?** A course set aside by an approved deferment (never
  failed) is placed when due and cannot be dropped, whatever the programme; after a transfer the former programme's deferred courses
  are still placed. *Default: no*, they stay as they are: the rule is about carry-overs, and a deferred course is not one. The Academic
  Office handles a case on the deferment desk. *If yes*: a later change adds them as lines of their own kind, under the same verdicts.

## API

`/api/v1/transfer-clearances` (`transfers/TransferClearanceController`). Readers: academic, registrar, dregistrar, super, ict, hod,
dean. Deciders: academic, registrar, dregistrar, super. Requesters: ict, super. Re-checkers: the deciders and ict. Every door reads
the office's bound; a reader's list is held to it and an id outside it is refused `TCL_SCOPE`. Reads are read-only transactions; every
write is retried whole if it loses a deadlock, a serialization failure or a lock not had in time: no per-row handler in the database
(the bulk record, the bulk upload's rows, the re-check's clearances, the transfer doors' ground) answers one of those as a refusal,
and the transfer doors that record a ground run in a transaction of their own under `DeadlockRetry`, so the transfer and its ground
are run again together.

| # | Call | Who | Answer |
|---|---|---|---|
| A1 | `GET ?tab=REVIEW\|CLEARED\|NOT_ELIGIBLE\|REVOKED\|ALL&q=&fac=&dept=&prog=&session=&page=&size=` | readers | `{rows, total, counts{REVIEW, CLEARED, NOT_ELIGIBLE, REVOKED, ALL}, page, size, scope{fac, dept, prog}, may{classify, correct, request, recheck}}`; size at most 200 |
| A2 | `GET /{id}` | readers | `{clearance, transfer, lines, level_decisions, found_since, owed_now, impacts{draft_entries, registered_entries, summer_selections}, events, requests, may}`; `clearance` carries `programme_code` and `programme_name`, the programme the student is on now; each request carries `requested_by` |
| A3 | `POST /{id}/preview` `{ground, reference, note, levelBasis, levelDecisionId, previousLevel, newLevel, effectiveSemester, effectiveSession}` | deciders | `{refusal, stateWouldBe, level{basis, previous, new, decisionId, explicit}, effective{session, semester, basis}, recordLevels{from, to, recordedLate}, lines[…, alreadyLine]}`; writes nothing |
| A4 | `POST /{id}/classify` (A3's body and `expectedState`) | deciders | `{id, ref, state, exclusion, reviewReason, levelBasis, effectiveSession, effectiveSemester, inForce, cleared, kept, review, restored, newLines, draftEntriesRemoved, summerFlagged, told}`; a repeat answers `alreadyDone: true` |
| A5 | `POST /classify` `{ids (1–200), ground, reference, note}` | deciders | `{done[{id, ref, state, cleared}], refused[{id, ref, code, words}]}`; a step-down an officer stated or linked is kept; `cleared` is 0 unless the row is Cleared and in force |
| A6 | `POST /{id}/courses/{code}/clear` `{reason}` | deciders | `{courseCode, verdict, undone, addedLine, draftEntriesRemoved}` |
| A7 | `POST /{id}/courses/{code}/restore` `{reason}` | deciders | the same |
| A8 | `POST /{id}/revoke` `{reason}` | deciders | the clearance's new state |
| A9 | `POST /{id}/requests` `{action: CLEAR_COURSE\|RESTORE_COURSE\|REVOKE\|LOOK_AGAIN, courseCode, reason}` | requesters | `{ref}` (`TCR-…`) |
| A10 | `POST /requests/{requestId}/decide` `{approve, note}` | deciders | `{ref, state, result}` |
| A11 | `POST /requests/{requestId}/withdraw` `{reason}` | requesters | the request's new state |
| A12 | `GET /requests?state=PENDING` | readers (scoped) | `{rows[{id, ref, clearance_id, clearance_ref, student_name, matric_no, action, course_code, reason, state, requested_by, requested_by_name, requested_office, requested_at, decided_by_name, decided_at, decision_note}]}`; `state` defaults to PENDING, `ALL` for every state |
| A13 | `POST /sweep` `{dryRun, studentId}` | re-checkers | `{dryRun, discovered, checked, levelRestored, studentsChanged, linesAdded{cleared, kept, review}, draftEntriesRemoved, summerFlagged, busy, failed[{ref, code, words}]}`; no body, or no `dryRun`, is a dry run |
| A14 | `GET /export?tab=&q=&fac=&dept=&prog=&session=` | readers (scoped) | the CSV (§6) |
| A15 | `POST /{id}/carry-forward` `{reason}` | deciders | the counts of A4 (`state`, `inForce`, `cleared` … `told`), `toProgramme` and `requiredNow[]` (the standing cleared courses the current programme requires) |

Bodies are validated before the database: a reference of at most 120 characters, a note or reason of at most 600, the ground
`UNDERPERFORMANCE` or `OTHER`, the level basis `LEVEL_DECISION` or `APPROVAL_DOCUMENT`, the semester 1 or 2, the session written
`YYYY/YYYY`, 1 to 200 ids (`TCL_BULK_SIZE`).

**The transfer doors** take an optional `ground` (`TransferGround`: `ground` = `UNDERPERFORMANCE`, `reference`, `note`, `newLevel`,
`previousLevel`, `effectiveSemester`, `effectiveSession`), and answer `clearance` (the clearance's counts, or `{refused: {code, words}}`):

| Door | The ground |
|---|---|
| `POST /api/v1/programme-swaps` | kind `ACADEMIC_TRANSFER` only (`TCL_GROUND_KIND`); `previousLevel`/`newLevel` are the approval's levels, accepted for a swap recorded late |
| `POST /api/v1/programme-swaps/bulk` | the same, for each student; each done row carries its `clearance` |
| `POST /api/v1/programme-swaps/restore-transfer` | `previousLevel`/`newLevel` are the approval's levels, optional |
| `POST /api/v1/transfers/{id}/approve` | at REG_OK only (`TCL_GROUND_STAGE`, also for a `newLevel` given without a ground); `newLevel` is written to the recommended level before the approval (`TCL_LEVEL_BASIS`, `TCL_IDT_STAGE`); the answer also carries `recommendedLevel` |
| `POST /api/v1/transfers/bulk` | no body change: the template's Transfer Ground and the restoration's Level Before Transfer; the answer of the request carries the batch's `clearance` (`{classified, rows[{row, studentId, clearanceId, ref, state, cleared, code, words}]}`, or `{skipped: "TCL_OFFICE"}`) |
| `POST /api/v1/transfers/{id}/effect` | unchanged |

Readers that change: `GET /api/v1/transfers/{id}` gains `toLevels` (the new programme's levels) and `currentLevel` (the student's);
`GET /api/v1/reports/carryovers` leaves cleared courses out; the full record's Results section (`GET
/api/v1/student/students/{id}/full/results`) gains `transferClearance` (every clearance of the student with its state and every line,
with `standing`), and its `carryHistory` rows carry `cleared_by`. The student: `GET /api/v1/me/transfer-clearance` (the clearances in
force, with their standing cleared courses) and `GET /api/v1/me/carryovers/history` gains `transferClearance` and `cleared_by` on its
rows; `GET /api/v1/me/registration/carry-overs` carries the status `CLEARED_BY_TRANSFER`. The Summer desk's queue passes the evidence word
through as it does the others, and the selections CSV (`GET /api/v1/summer/{session}/{year}/selections/export`) prints it as *Cleared
by a transfer: not owed* in its *Result evidence* column, as it prints the other four in words.

## Database

All in `registration`, created by V789, which restates no `admissions.*` or `finance.*` function.

- **Tables.** `transfer_clearance` (one a completed transfer; `TCL/YYYY/NNNNNN`; the recorded facts, the cut, the state);
  `transfer_clearance_course` (one a course found; write-once but for its verdict, `trg_tcc_kept`); `transfer_clearance_event`
  (write-once, `trg_tce_kept`; acts DISCOVERED, CLASSIFIED, CLEARED, TOPPED_UP, STATE_CHANGED, COURSE_CLEARED, COURSE_RESTORED,
  REVOKED, CARRIED_FORWARD, REQUESTED, REQUEST_DECIDED, REQUEST_WITHDRAWN, DRAFT_PURGED, SUMMER_FLAGGED); `transfer_clearance_request`
  (`TCR-YYYY-NNNNN`; PENDING, APPLIED, DECLINED, WITHDRAWN). Each is on the audit trail; the clearance's programme moves with a
  programme merge (`ref.programme_reference`, MOVE).
- **The root.** `carryover_attempts_all` (V771's rule, word for word), `cleared_carryovers(student)` and `cleared_carryover_set()`
  (the cleared courses in force, with the cut, `whole_course` read now by `transfer_clearance_required`, and `cleared_session`),
  `carryover_attempts` (the rule less them), `carryover_cleared_now(student, course)`, `carryovers_cleared_at(student, session,
  semester)` (the broadsheet's own failures). All plain SQL with no setting, so the planner folds them into each reader.
- **Restated** (each checked to be as it was left before it is changed): `carryover_history` (gains `cleared_by`), `carryovers_at`,
  `carryover_students`, `course_context`, `carry_over_candidates`, `student_choose`, `student_drop`, `support_drop_checks`,
  `summer_carry_students`, `summer_evidence`. `people.lifecycle_completion_rows` is not restated.
- **The acts and readers.** `transfer_clearance_may`, `_exclusion`, `_source`, `_on_transfer`, `_for_source`, `_level_decisions`,
  `_identify`, `_evaluate`, `_apply`, `_classify`, `_classify_many`, `_classify_batch`, `_preview`, `_correct`, `_revoke`, `_request`,
  `_decide_request`, `_withdraw_request`, `_discover`, `_sweep`, `_idt_level`, `_at_transfer`, `_carry_forward`, `_office_or_refuse`,
  `_tell` (the notice), `_late_before` (the one reading of a late swap),
  and the desk's `_list`, `_counts`, `_detail`, `_of_student`, `_export`. Every set-based one runs with `jit = off` (CI's PostgreSQL 17
  compiles a statement estimated above 100,000 on a never-analysed database on every call).
- **Triggers.** `trg_tcl_swap_completed` on `people.programme_swap`, `trg_tcl_application_effected` on `people.transfer_application`,
  `trg_tcl_prior_transfer_recorded` on `people.prior_transfer`: each lists the transfer the moment it is completed, nothing more.
- **The Summer's evidence** (`registration.summer_selection_evidence.evidence`) admits `CLEARED_BY_TRANSFER`.
- **The notice template** `TRANSFER_CARRYOVERS_CLEARED`.

## Tests

- **`db/check.sql`, the V789 block** (32 properties): the owner's five tests (an underperformance transfer with a step-down clears the
  former department's carry-overs; the new department's stay owed and old and new are not confused; no step-down, or no ground, clears
  nothing; results, grades, GPA, CGPA, registrations and history are kept; an existing transfer is reconciled and the ambiguous ones
  flagged, never cleared); one act, idempotent; a result posted later cleared by the re-check; a level decision linked, never inferred,
  and a reversal un-clearing; in force only on the new programme, and carried forward by an officer; offices, the Director of ICT,
  revoke and record again, a graduated student; drafts and the drop; every carry-over reader agreeing, graduation included; exclusions
  and corrections (a move out of the College cleared, a CCE student cleared); the readers folded into their callers and the set
  readers without JIT; the effective period following the registrations and an officer stating it; a live Summer selection keeping its
  state and flagged once; a course merge moving a line; a sitting after the transfer cleared with the course, and an officer clearing a
  retained course with no line. The first review added fourteen: a late-recorded transfer cut at the session's first semester; the
  re-check's dry run with a cleared clearance in scope; a course the new programme's structure binds since owed for its failure after
  the transfer; the completion cache following a clearance that stops clearing; the student told when the first course is an
  officer's; the stated period not after the current session; ICT Support's drop of a cleared carry-over; the broadsheet's own
  failures; a passing clash failing the whole call; the bulk record keeping a stated step-down; the detail naming the student's
  programme; one reading of a late swap; a Summer selection made while the clearance was out of force flagged when it is back; and an
  exclusion read as it stands. Made-up departments, programmes, courses, students and sessions only; every block undoes its writes.
- **`TransferCarryOverClearanceIT`** (eight tests): a swap with the ground clearing, and the student's results, carry-overs, picker,
  history, draft, the carry-over return and the full record reading it, and the office's drop taking a ticketed cleared carry-over but
  not an owed one; no step-down clearing nothing, and the Director of ICT refused the ground (403, no swap made); the IDT final
  approval stepping the level down on the transfer and clearing, with no level decision and every registration's level unchanged; the
  desk scoped and its CSV logged with the header above, the clearance naming the student's programme now; ICT asking and the Registry
  deciding, the request row naming who asked; an existing transfer reconciled, and the re-check's dry run over a cleared clearance
  writing nothing; the bulk template carrying the ground and the restoration's Level Before Transfer; the broadsheet of the
  transfer's own period naming no carry-over for a course it cleared.
- **Frontend unit tests**: `lib/transfer-clearance.test.ts` (every state, verdict, flag, act, basis and exclusion has its word; the
  student's note word for word), `lib/carry-over.test.ts`, `lib/transfer-bulk.test.ts` (Transfer Ground at column 14, 18 and 20
  columns, Level Before Transfer read back, the warnings), `lib/summer.test.ts` (the evidence word).
