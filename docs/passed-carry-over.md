# A passed course is never an outstanding carry-over (V791)

The owner's master prompt of 29 November 2026, "Fix cleared carry-over courses still appearing in student course registration": a
course the student has passed, on a result uploaded and approved through the results workflow, is no longer an outstanding carry-over
anywhere the portal reads one: the courses offered, the registration and its checks, the outstanding totals, the fees, the slips, the
reports and the dashboards. §9 lists every reader; three read the stored entry type on purpose and say so (the GST/EPS permit, the
examination card and the minimum-load exemption), and two stored copies are put right by their own owners (§8). The owner's four rules:

- **A.** A course the student has passed is cleared. Its history is kept.
- **B.** A course the student failed and has not passed stays a carry-over.
- **C.** A course with no result yet is never read as passed and never cleared on its own; a result still on its way is shown apart
  from a failure.
- **D.** A result corrected from a fail to a pass is recalculated and the course cleared, with the history kept.

Courses are matched by their identity, not by a code string alone, and an uncertain match goes to the Academic Office for review.
Existing students are put right by a preview, then an apply by a second officer; nothing deletes a registration, a result or a
payment. V791 ships in the same release as V789 (transfer carry-over clearance, [transfer-carry-over-clearance.md](transfer-carry-over-clearance.md))
and applies after it. The owner's five questions were answered with the recommended defaults (§11); each stands until the University
says otherwise. An independent review of the first build (31 findings) was fixed in the same migration before the release, and so was
a second review of those fixes (29 findings); what each changed is said where it applies.

> **Figures in this document.** The counts quoted were read on the live-shaped copy of 22 October 2026, with aggregates only: the
> causes during the investigation of 29 November 2026, before V791 existed, and V791's effect on a copy of it migrated to the release
> (§1, *V791 applied to the copy*). That copy predates course registration on the new portal, so it undercounts the stored carry-over
> labels of live by construction. What the reconciliation finds on live is not known until its preview is run there (§7, §10).

## 1. What was wrong

A carry-over is decided by `registration.carryovers(student)`, read afresh from the published results on every call (V666). For most
students that decision was right: on the copy, 16,200 of the 24,414 owed course-student pairs (5,616 students) had no evidence of a
pass of any kind. The owner's complaint came from four other places.

**1. The label on a registration was a stored copy.** When the registration menu placed an owed course on a draft, it wrote the entry
with `entry_type = 'CARRYOVER'`. Nothing read that entry again when a pass was published later: the draft's save and the reset kept
it, the student's drop refused it ("a carryover cannot be dropped; it must be repeated"), and no trigger on the results touched it.
So once a retake's pass reached the portal, `carryovers()` cleared the course at once, but the 2025/2026 registration still showed it
in red under *Your registered courses*, on the course form, in the registration history and in the dashboard's *Registered
Carry-Overs*, and it could not be dropped. Before submission the page hid such an entry altogether (in no list and in no unit total),
so the page's unit meter disagreed with the server's.

**2. Two defects in the rule.**

- *A pass cleared only a failure before it.* `carryover_attempts` cleared an F only with a published pass strictly later
  (`(g.session, g.semester) > (f.session, f.semester)`). Every other "passed" reader (the course check, the carry-over picker, the
  Summer) accepted a pass from any sitting. So a course passed in 2023/2024 and failed again in 2024/2025 was placed automatically,
  shown *CLEARED* in the picker, and refused as already passed by the course check: 57 pairs, 24 students on the copy, almost all
  on the old portal's CA 5 + exam 5.
- *A course was matched by its exact catalogue code.* A pass under the course's twin or alias did not clear it. On the copy, 59
  owed pairs (59 students) have a published pass of another code with the same title. 20 of them (EDU 103 owed, BSU-EDU 103 passed,
  both "Philosophy of Education") were sat in the same semester under one base code: a duplicate result, which the duplicate results
  desk resolves keeping the pass (V702), after which the rule clears the course. None of the 59 can be linked as twins or merged on the
  course pool (the catalogue refuses each pair), so the other 39 are the University's to decide (§10). No twin or alias was recorded
  on the copy.

The same "strictly later" test was copied into five other readers: the Head of Department's carry-over figure
(`carryover_students`), the Summer's candidates and evidence (`summer_carry_students`, `summer_evidence`), the broadsheet's carry-over
remark as of a period (`carryovers_at`) and the GST/EPS carry-over fee (`finance.gst_eps_rows`). The carry-over report of the API read
its own SQL.

**3. Words that announced carry-overs nobody owed.** The Semester Results page said every F of the semester "will be added to your next
registration automatically", although an elective is never owed and a course passed later is not: on the copy, 3,616 of the 28,415 F
rows it named (2,116 students) were not owed. The carry-over picker counted *No result on portal* and *No record on portal* under
*ONLY OUTSTANDING (N)*, beside the courses actually failed.

**4. Pending looked like failure.** A course retaken in 2025/2026 whose result was not yet published was shown as a plain outstanding
carry-over (688 students on the copy), and so was one retaken earlier whose retake never reached the portal (1,351 students). Rule C
was kept (nothing was cleared), but no screen said "retaken, result pending".

### The owed pairs on the copy, by cause

Each pair is counted once, in the first class it fits, in this order.

| Cause | Pairs | Students | What V791 does |
|---|---|---|---|
| A published pass of the same code **before** the deciding F | 57 | 24 | Cleared by Rule A; listed for review as `LATER_FAIL_AFTER_PASS` |
| A published pass under another code with the same title | 59 | 59 | Never cleared on its own: `IDENTITY_UNCERTAIN` for the Academic Office, the reason naming what can be done (the duplicate results desk, a merge on All Courses or on the department's course page, a title to correct first, or the University's decision); once the record holds the two as one course, the rule follows |
| The deciding F replaced an earlier **pass** version on the same sheet | 29 | 18 | Owed; `OVERWRITTEN_PASS` for review (the upload ledger and an amendment put it right) |
| Retaken in 2024/2025 or before, and that retake has no result on the portal | 2,936 | 1,351 | Owed; shown *no result on the portal* (`RETAKE_NO_RESULT`) |
| Retaken in 2025/2026 only, result not yet published | 1,288 | 688 | Owed; shown *result pending* (`RETAKE_PENDING`) |
| The deciding F is the old portal's CA 5 + exam 5 | 2,645 | 1,185 | Owed, read as the mark it is; `PLACEHOLDER_MARK` for review |
| The deciding F is CA 0 + exam 0 | 955 | 595 | The same |
| The deciding F is an imported 39 (never graced) | 245 | 237 | Owed; `IMPORTED_39` for review |
| Failed, never retaken or retaken without a pass, no other evidence | 16,200 | 5,616 | Owed, as before (Rule B) |

The 18 results-placed carry-over entries on the copy (6 students, all 2025/2026) included one already stale: a course now an elective
for the student. The live number of stale entries is unknown: it is every carry-over the menu placed on a 2025/2026 registration since
22 October whose pass was published afterwards.

### V791 applied to the copy

On the live-shaped copy of 22 October 2026, migrated to the release and then to V791 (aggregates only):

| | Before V791 | After V791 |
|---|---|---|
| Owed course-student pairs (`registration.carryovers()`) | 24,414 | 24,357 |
| Students owing at least one course | 6,847 | 6,847 |

- **57 pairs of 24 students are no longer owed**: each a course passed before its deciding F (Rule A at any sitting), and each listed
  on the review as `LATER_FAIL_AFTER_PASS`; 52 of the 57 later Fs are the old portal's 5 + 5.
- **No pair became owed.**
- **The identity cleared nothing on the copy**: it holds no twin and no alias, so the 59 same-title pairs stay owed and are listed
  `IDENTITY_UNCERTAIN`: 20 of them resolvable on the duplicate results desk, the rest the University's question.
- **The migration took under a second** (0.68 s for the first build, 0.9 s with the review's fixes) and queued 1 student with a
  results-placed carry-over on a draft for the re-check. It cleared, dropped and deleted nothing itself.

The other causes of the table above (pending retakes, retakes with no result, placeholder marks, imported 39s, overwritten passes) are
unchanged by the rule, as rules B and C require: they wait for the University's data (§10).

## 2. The rule

### A pass at any sitting clears

V789 made `registration.carryover_attempts_all(student)` the one root of the rule (V771's text under that name) and
`carryover_attempts` the wrapper that takes away what a transfer clearance covers; every reader reads the wrapper. **V791 changes the
root only.** A course is owed when the student has a failure of it (a graded F, or an absence, V422) on a published result, and **no
published graded pass of any code of the course's identity at any sitting**, before or after the failure. Everything else is kept
exactly, and the root stays plain SQL that the planner folds into each reader:

- **Published only.** A sheet at any stage from ENTRY to SENATE clears nothing (Rule C). The stage that clears is *Published*
  (owner question Q1).
- **The latest version.** A score amended through the amendment chain (V358) or replaced by an upload is read at its latest version,
  so a correction from a fail to a pass clears the course at once, and one back to a fail owes it again (Rule D).
- **A failed elective is never a carry-over** (V689); **an absence is a failure** (V422).
- **A transfer's clearance** (V789) applies on top of the rule, unchanged.

**A later F on a course already passed** is no longer owed (owner question Q2). On the copy every such case was a pass in 2023/2024
followed by an F in 2024/2025, 52 of 57 on the old portal's 5 + 5; the course check already refused to register a passed course
again (`REG_ALREADY_PASSED`). Each is listed on the reconciliation's review (`LATER_FAIL_AFTER_PASS`) for the Academic Office to look
at; the result itself is not touched.

### The course's identity

A pass is matched to a failure by the course's identity, read in one place: `catalogue.course_identity_codes(code)` (over
`catalogue.course_identity_pairs()`), the course's catalogue code, its linked BSU-/MOAU- twin (`catalogue.course_twin`, not unlinked)
and the codes merged into it or it into (`catalogue.course_alias`), both ways. `course_identity_codes` is a scalar with an aggregate,
which the planner never folds into a caller: every reader over many rows reads it once a course, never once a pair of rows.

- **A renamed course** keeps its results: a code correction cascades to its classes (V692, V713).
- **A result uploaded under an old code** is resolved to the course it belongs to by the upload (V771's course as taken), so it is
  already under the catalogue code.
- **A merged course** (`catalogue.merge_course`) moves every class to the kept code, so no stored result carries the merged code
  afterwards; the alias matters only for a code given as text (a selection, a code as taken, a code an office types).
- **A code shared by separate courses** (V646) stays separate courses: a pass of one never clears the other.
- **The same title under a code not linked** is never cleared by the portal. The review lists it (`IDENTITY_UNCERTAIN`, naming the
  other code), and its reason says what can be done, by what the two codes are: a pass sat in the failure's own semester under one
  base code (`assessment.base_course_code`) is a duplicate result, resolved on the duplicate results desk keeping the pass (V702). A
  merge is named only on `catalogue.merge_course`'s own evidence, with nothing blocking it (not a BSU-/MOAU- pair, no two different
  curricula or general-studies offices, neither code ended, no class of both in one period), and on the screen that lists the pair: the same code
  written differently or a session copy of it, *All Courses* (its duplicate codes, `catalogue.duplicate_codes`); the same title written
  the same way, at one level and semester, owned by one department, in one curriculum, that department's course page (*Duplicate
  courses*, *Merge into*; the reason names the department); the same, but the titles written differently (a comma, "Intro" for
  "Introduction"), one title corrected first (*Change code or title*, on the course's page), after which the department's page lists
  the two. Anything else is the University's to decide. No twin link is ever advised: no screen links two catalogue courses since
  V402 (two API doors still can, §11), and the portal records no other equivalence (§11). Once the record holds the two as one course,
  the rule follows without anything else being done. (The first build named "the course pool" for every same-title pair of one level
  and department, including pairs `merge_course` refuses and pairs no screen lists; the second review narrowed it.)

### Every reader agrees

Each reader that kept its own copy of the rule was restated to agree with `registration.carryovers()`, student by student:

| Reader | What changed |
|---|---|
| `registration.carryover_students` (the Head of Department's figure) | a course failed and never passed, under any code of its identity, at any sitting; an elective read as `registration.is_elective_for` reads it (the student's own entry's basis first, then the programme's structure, then the course's kind) |
| `registration.carryover_pairs(department)` (new; the carry-over report) | the owed (student, course) pairs of a department's active and probation students, or of every department's when none is named, in one pass over the sheets, each with the catalogue title and the units of its last failed attempt: `carryover_students`' own text with the course kept, so the two never read the rule apart. On the live-shaped copy of 22 October 2026 it equals `carryovers()` pair for pair over every active and probation student (24,355 pairs of 6,845 students, title and units included, no difference) |
| `registration.summer_carry_students` (the Summer's candidates) | a course failed and never passed, under any code of its identity, at any sitting |
| `registration.summer_evidence` (the evidence beside a Summer selection) | already order-free; now every code of the identity counts, not only the twin |
| `registration.carryovers_at` (the broadsheet's carry-over remark as of a period) | a pass up to the period (before it, or at it when the period is included) clears, whatever its order |
| `finance.gst_eps_rows` (the GST/EPS carry-over fee) | a pass before the session clears, whatever its order, under any code of the identity; and a stale carry-over on a registration is not a registered course (§6) |
| `registration.carryover_history` (every attempt) | `owed` is true only on the attempt that is owed (a failure or an absence of a course still owed); a passed attempt, or a sitting with no result, is never owed; a course passed under a code of its identity is not said to be cleared by a transfer; `result` says a sitting held for the Senate (`HELD`: withheld, incomplete, malpractice, V422) or exempted (`EXEMPTED`) as it is, never `FAILED`, so the values are `PASSED`, `HELD`, `EXEMPTED`, `FAILED` (a graded F or an absence), `REGISTERED`, `NO_RESULT` and `AWAITED` |
| `registration.course_context` (the course check, the carry-over picker, Add Other Course) | *passed* is every code of a passed course's identity; the declared and unrecorded courses read the identity too |
| `registration.passed_codes` (prerequisites, the specialisation) and `registration.summer_passed` (the Summer: what marks a course chosen over a pass, V799, and what takes back a pass published after the choice) | the course's identity |
| `GET /api/v1/reports/carryovers` (the carry-over report) | reads `carryover_pairs` once for its scope instead of its own SQL; the same answer shape, with the time the figures were worked out (§9, API) |

Nothing is stored by the rule: every one of these is read from the results when it is called, so a publication, an upload, an
amendment, an approval or a correction changes what each says at once.

## 3. A result on its way is not a failure (Rule C)

Every owed course carries a state, read by `registration.carryover_states(student)` from the student's latest registration of the
course (under any code of its identity) after the failure that owes it:

| State | When | The student reads |
|---|---|---|
| `RETAKE_PENDING` | registered again on a registration submitted, approved or locked, the entry registered or approved, and the result not published: no sheet yet in a session still running for the student (`NO_SHEET`), a sheet from ENTRY to SENATE, the registration not yet approved (`NOT_APPROVED`), or a published sheet whose result for the student is held for the Senate (withheld, incomplete, malpractice: `HELD`); or a re-sit or special examination of the failed class itself whose sheet holds the student's mark and is not yet published (its sitting is the failure's own) | Retaken {session} {semester}: result pending |
| `RETAKE_NO_RESULT` | that sitting's sheet is published without the student (V421's *No result*), or the sitting's session has ended for the student and no score sheet of the class ever reached the portal (`NO_SHEET`). A session has ended for the student when it is before their own session (`people.student_current_session`: a CCE student's is the Centre's, one behind the University's; an MBBS student's may be a session of their own; a postgraduate's the postgraduate calendar's); only when no session of theirs can be read does the University's calendar decide (closed or archived) | Retaken {session} {semester}: no result on the portal |
| `RETAKE_EXEMPTED` | that sitting is published *Exempted* (V422: not counted, and not a pass) | Retaken {session} {semester}: exempted, not a pass |
| `FAILED` | otherwise, including a later sitting under another code of the identity (a linked twin) published as an F or an absence, read at that sitting | the session and semester failed in |

The function also gives the sitting's session, semester and stage, and the failure that owes the course. The course stays owed in every
state: it is never cleared or taken out of `carryovers()` until a pass is published. Only the words differ (the pill reads *Result
pending*, *No result on the portal*, *Exempted, still owed* or *Outstanding*). A course whose retake is pending is still placed on the
next registration by the menu (owner question Q3); if the pass is published while it sits on a draft, the re-check takes it off (§4).

The review moved three readings here: a retake with no sheet in a session that has ended reads *no result on the portal*, not *result
pending* (on the live-shaped copy of 22 October 2026, 322 owed courses had such a retake on an approved 2024/2025 registration); a
re-sit or special examination of the failed class reads *result pending* until it is published; and an exempted retake reads as what it
is. The second review found that "ended" read the University's calendar, so a CCE or own-session student's retake in the session they
are still in read *no result on the portal* and was listed for upload; it now reads the student's own session (none such on the copy).
The student's later registrations are read once and each owed course's identity once, so the cost grows with the courses owed, not
with their square: on the same copy a student owing 37 courses is read in 24–44 ms (0.5–0.7 s before the review).

## 4. The carry-over on a registration

### Its label is read, not stored

Every carry-over entry of a registration (`entry_type = 'CARRYOVER'`, whatever its status) carries a state, read by
`registration.registration_carry_states(registration)` (one call a registration; the rule is read once for it, and nothing more for a
registration that holds no carry-over), in this order:

| State | When | Shown to the student (the pill, and the words beside the course) |
|---|---|---|
| `OWED` | the course is owed now (under any code of its identity) | *Carry-over* (red) |
| `PASSED_HERE` | this entry's own sitting is a published pass (a sitting: below) | *Carry-over · passed*, "Passed at this sitting" |
| `PASSED_LATER` | a sitting: the course was owed when the student sat it (nothing cleared it before the registration's own session and semester), and a published pass came after | *Carry-over*, "Passed later — {session} {semester}" |
| `CLEARED_LATER_BY_TRANSFER` | the same, cleared by a transfer whose cut came after the sitting | *Carry-over*, "Cleared later by your transfer (TCL/…)" |
| `CLEARED_BY_PASS` | not owed: on a sitting, a pass before it; on any other registration, a pass at any sitting (read as things stand now) | *Not required*, "Not required — passed {session} {semester}" |
| `CLEARED_BY_TRANSFER` | not owed: cleared by a transfer for academic underperformance (V789; on a sitting, its cut at or before it; on any other registration, whenever its cut) | *Not required*, "Not required — cleared by your transfer (TCL/…)" |
| `SPILLOVER` | a course of a spillover registration (V674), not owed and not passed | *Spillover*, "Spillover course" |
| `DECLARED` | a course the student declared (V611), not owed and not passed | *Carry-over (declared)*, "A carry-over you declared (no result on the portal)" |
| `SUMMER` | a course of the Summer the student takes (semester 3, V779), not owed, not passed, not spillover or declared (a Summer course chosen over a pass is typed `CURRENT`, never `CARRYOVER`, V799, so it is no carry-over entry and has no state here) | *Summer course*, with "Summer course — named by the Academic Office" or "Summer course — confirmed outstanding by the Academic Office" where its selection says so |
| `NOT_OWED` | placed by the results, not owed now, with no pass and no clearance (for example now an elective, V689) | *Not owed now*, "Not owed now; the Academic Office reviews it" |

A sitting is read as the record reads it. A **sitting** is a locked registration, or an approved one whose add and drop has closed
(`registration.add_drop_open`, by the student's own calendar: the Centre's for a CCE student, the postgraduate or an MBBS student's
own, otherwise the semester's; a past registration with no semester on the calendar is a sitting). On a sitting what cleared the
course is judged against the registration's own session and semester, so a carry-over the student was owing when they sat it is never
called "not required" by a pass, or a transfer's cut, that came later: it stays a carry-over of that sitting's record (counted in the
history, printed as one); nothing takes it off by itself, neither drop door takes it (the office's refuses it, below), and the
reconciliation keeps it. A draft, a returned or a submitted registration, and an approved one while its add and drop is still open, is
read as things stand now: a carry-over the student may still drop while add and drop is open is never called a sitting's record.
(The first build read every registration as things stand now and called a carry-over sat and failed, then passed at a later sitting,
"Not required"; it also called every confirmed Summer course a declared carry-over. The first review fixed both, reading every approved
registration as a sitting; the second found that this took the Drop away from a carry-over a transfer cleared after the registration
was submitted the moment the Head of Department approved it, with add and drop still open, while the note still said to drop it.)

The stored `entry_type` is not changed: it records how the course came onto the registration. Every screen and report that labels or
counts a carry-over reads the state instead (§5, §9); a report counts as a carry-over only `OWED`, `PASSED_HERE`, `PASSED_LATER`,
`CLEARED_LATER_BY_TRANSFER` and `DECLARED`.

### What may be done with a carry-over no longer owed

Only on positive evidence, a pass published or a transfer's clearance, never on the absence of a result
(`registration.carryover_not_owed_now(student, course)`: `carryover_cleared_now`, V789, or `carryover_passed_now`, V791: the course is
not owed and a published pass of a code of its identity stands):

- **On a draft or a returned registration** (first or second semester), it comes off at the next save (`student_choose`, in the same
  statement as V789's purge, while its class holds no mark of the student's), at the submission (`student_submit`, which runs the same
  purge first, so an office's submit on the student's behalf carries no such course either), at a reset (*Reset course registration*,
  `student_reset`), and by the re-check below without anything being pressed. Each is written to the carry-over history
  (`registration.carryover_event`, `TAKEN_OFF_DRAFT`, by `CHOOSE` for the save and the submission, `RESET` or `RECHECK`). A carry-over
  already dropped stays as it is through a save, a submission and the re-check (a save writes nothing about it); a reset clears it with
  the chosen courses, as the reset clears every chosen or declared course, dropped ones included (V491, V611; only a withdrawn one is
  left, V772), and the reset's record keeps it, as dropped.
- **On a submitted or approved registration while add and drop is open**, the student may drop it (`student_drop`). The office's drop
  takes it too and says why (`support_drop_checks`): "{code} is a carry-over the student has passed ({session} {semester}): not owed, so
  it may be dropped." It is offered on ICT Support's student profile (*Drop* beside a carry-over not required, its class holding no
  mark) and on the Academic Office's Student edit page, which shows each rule's label and the engine's words. A carry-over with a mark
  of the student's on its class is examination history and is never dropped (`NO_MARK`), and the words say so whatever cleared it:
  passed at this very sitting, "{code} is a carry-over the student passed at this sitting ({session} {semester}): not owed, and its mark
  is examination history."; passed at another sitting, "{code} is a carry-over the student has passed ({session} {semester}): not owed,
  but a mark of theirs is recorded in this class; it is examination history and is not dropped."; cleared by a transfer, "{code} is a
  carry-over the student's transfer cleared: not owed, and its mark here is examination history." (Until the second review the last two
  said "so it may be dropped" beside the `NO_MARK` refusal.)
- **A carry-over of a sitting's record** (`PASSED_LATER` or `CLEARED_LATER_BY_TRANSFER`: a sitting above) is refused by the office's
  drop, with or without an academic override: "{code} was owed when this registration was made and passed later ({session}
  {Semester}): it is this semester's record and is not dropped." (or "… cleared later by the transfer (TCL/…): …"). The student's own
  drop never meets one: it needs add and drop open and refuses a locked registration. (Until the second review the office's drop judged
  only "not owed now", so the Student edit page's *Remove*, with the override once add and drop had closed, could take a sitting out of
  the student's results and carry-over history.)
- **A Summer course** is decided on the Summer Semester desk (*Not outstanding* there makes a paid fee a Summer credit and withdraws
  the course), not by a drop. The office's drop refuses every course of a Summer registration (semester 3 of a Summer
  the student takes, `registration.is_summer_for`), passed since or not, with or without an override, as the University decided on 29
  November 2026: "{code} is a Summer course: it is decided on the Summer Semester desk (Not outstanding there makes a paid fee a Summer
  credit and withdraws the course); it is not dropped here."; ICT Support's profile and the Student edit page draw no *Drop* or
  *Remove* for it and say "Decided on the Summer Semester desk". The student's own drop refuses a Summer carry-over the results placed
  ("{code} is a Summer course: it is decided on the Summer Semester desk; it is not dropped here"); another course of a Summer
  registration is dropped by the student as it was before V791 (§11). (Until the second review an office could drop a paid Summer
  carry-over passed since, and the next Summer payment put it back.) A Summer course chosen over a pass (V799) is typed `CURRENT`
  (`ELECTIVE` for an elective), also after the Academic Office confirms it: it is not owed, so it is no carry-over entry and this
  reconciliation never lists it as one (a failed re-sit of it is a later F after a pass, which the review lists as `LATER_FAIL_AFTER_PASS`;
  if its pass is withdrawn and the results then show a failure, the course is owed and its entry is typed as any owed course, V799).
- **A carry-over not owed and never passed** (`NOT_OWED`, for example now an elective) is refused by both drop doors with its own words:
  "{code} is not owed now but has no pass on record: it is not dropped here; if it should not be on the registration the Director of
  ICT takes it off on Course Registration Correction". Nothing takes it off by itself, and it counts; the Director of ICT's Course
  Registration Correction (V772) is the one door that does.
- **On a registration no longer open to change**, a carry-over cleared before the registration stays, reading *Not required — passed …*:
  the reconciliation (§7) drops it where its semester is not closed, the registration is not locked, its class holds no mark for the
  student and it is not a Summer course, once a second officer applies. One owed when it was registered and passed or cleared later
  on a sitting (`PASSED_LATER`, `CLEARED_LATER_BY_TRANSFER`) is history: the reconciliation keeps it, no screen offers its Drop and the
  office's drop refuses it.
- **A declared carry-over** (V611) is the student's own: dropped as it was added, never read by a fee or a total as owed.

A carry-over that is still owed is never taken off, and a result still on its way never takes anything off.

### Kept right: the re-check queue

What is stored, the draft, is put right by a queue rather than by every reader:

- **The queue** `registration.carryover_recheck` (a student and why: `SCORE`, `SHEET_STAGE`, `REGISTRATION_APPROVED`, `ENTRY`, `TWIN`,
  `ALIAS`, `MIGRATION`, `SWEEP`). Only a student who holds a results-placed carry-over on a draft or a returned registration is queued.
  A writing statement adds one row for each student it names, so a busy upload queues the same student more than once; the re-check
  counts students, not rows.
- **The triggers**, one statement each, with no work for each row: a score written or amended on a published sheet; a sheet moved to or
  from *Published*; a registration approved or locked that carries a published result of the student; a course put on, or back on, an
  approved or locked registration whose class holds a published mark of the student (`ENTRY`: a removal undone, V772; a duplicate
  decision undone, V702; an upload loaded again after its rollback, where the result is already on record and no score is written); a
  twin linked or unlinked, an alias written. The queue function returns at once when a statement names nobody, and is never planned
  again for each statement.
- **The sweep** `registration.carryover_recheck_sweep()` queues every student holding a results-placed carry-over on a draft or a
  returned registration who is not queued already (`SWEEP`): the backstop for a draft saved while a result's transaction was still open,
  which no trigger can see.
- **The job** `registration.carryover_recheck_run(limit)` claims every queue row of up to `limit` students (the oldest queued first),
  and for each student takes off every results-placed carry-over no longer owed (on positive evidence) whose class holds no mark of
  theirs from their draft and returned registrations, writing one event each; it removes exactly the rows it claimed (a row queued
  while it runs waits for the next call) and answers `{claimed, students, takenOff, left}` (`claimed` and `left` count queue rows). One
  re-check runs at a time, and never while a reconciliation is being applied (the two take one transaction lock): a second call while
  one runs, or while an apply runs, answers at once with `busy: true`, claims nothing and is made again at the next tick. It holds the
  registration row before its entries, the order the submission (the student's, ICT Support's, the Student edit page's) and the apply
  keep too, in a way a student's save never waits on: none of them deadlocks with another, and an entry taken off first is simply not
  found. That is the only automatic act: anything on a submitted, approved or locked registration is left for the reconciliation.
  (Until the second review the submission's purge took the entries first and the apply did not wait for the re-check, so an office's
  submit could deadlock with the re-check or an apply, and the re-check with an apply across two students; each was shown on two real
  sessions and is gone, §Tests.)
- **The schedule.** The API runs it every 60 seconds (`moaum.carryover-recheck-seconds`, environment
  `MOAUM_CARRYOVER_RECHECK_SECONDS`; 0 turns it off, and the integration tests set 0 and run it themselves), first 75 seconds after a
  start: 200 students a call, and another call in the same tick while each takes a full 200 and rows are left (at most 25 calls), one
  instance at a time, as the system acting for the Academic Office ("carry-over re-check after a result"). The sweep runs before it at
  the first tick and then once an hour. It logs the students checked and what it took off, and never fails the scheduler.
- **When V791 is applied**, the students with a results-placed carry-over on a draft are queued (the migration's notice gives their
  number); nothing is taken off by the migration itself.

## 5. What the student and the offices see

Every screen reads the states of §3 and §4 from the API; the screens never decide what is owed.

- **Course Registration, *Your registered courses*.** The pill of each carry-over by its state (§4): red *Carry-over* for one owed;
  muted *Not required* with its words for one cleared, with a **Drop** button where the server allows it; *Carry-over · passed*,
  *Carry-over* with "passed later — …" on a registration the student no longer changes, *Carry-over (declared)*, *Spillover*, *Summer
  course*, *Not owed now*. A carry-over no longer owed is shown before submission too, and the unit meter counts exactly what the server
  counts. On a draft, the courses kept that today's menu no longer lists "count in your total until they come off" only where one of
  them does come off; a closed add and drop says "Drop it when add and drop opens, or ask ICT Support to take it off (if its class
  already holds a mark for you, the Directorate of ICT takes it off through Course Registration Correction)."; a locked registration's
  cleared course "stays on it as the semester's record, and you are not asked to take it again". The transfer's note (V789) follows the
  server's state: it tells the student to drop only a course read *Not required — cleared by your transfer*, which the add and drop
  panel offers to drop, and of one read *Cleared later by your transfer* it says "… was owed when this registration was made and
  cleared later by your transfer: it stays on it as the semester's record, and you are not asked to take it again."
- **The spillover card** (V616, V697) counts a course no longer required apart: a semester whose registration holds only such courses
  reads "Courses registered 1 (not required)" and *Nothing owed: course not required*, and says "The course on it is no longer required
  of you (passed or cleared before it was registered), so it charges no spillover fee. Nothing is owed for it unless you register
  another course in it …"; the registration page says the same of the semester being registered, and never "the registration is
  submitted once it is paid" of a registration already submitted or approved (`finance.spillover_panel`'s `notRequiredCourses`).
- **The dashboard.** *Registered Carry-Overs* counts the owed carry-overs of the current semester's registration (the semester open on
  the student's own calendar, no longer the first semester's always), never a dropped or withdrawn entry. *Outstanding Carry-Overs*
  names each course with its state's words: "… — failed on a published result", "… — retaken {session} {semester}: result pending;
  still owed until a pass is published", "… no result on the portal" or "… exempted, not a pass".
- **Semester Results** (the slip of one semester). The note that courses "will be added to your next registration automatically" names
  only the courses `carryovers()` owes, by code, never an elective failed or a course passed at another sitting; those are listed under
  it as "failed here, but not a carry-over now — your record does not owe it". The slip's PDF prints no carry-over note.
- **The Results page** names in its carry-over note each owed course with where it was last failed and, for a retake, its state
  ("CODE (2024/2025 semester 1; retaken 2025/2026 First Semester: result pending)", "…: no result on the portal", "…: exempted, not a
  pass"), from the states `GET /api/v1/me/results` now sends; it has no "failed here" line. The **Carry-over page** says the same of
  each owed course. With nothing owed it says "No published result has a fail against you in a course you have not passed. A pass at
  any sitting, before or after the fail, settles it."; its *Cleared since* panel lists every course failed on a published result and
  passed at some sitting, "Passed at a sitting: no longer a carry-over", and of a course whose last result is a fail after its pass,
  "Passed {session} semester {n}; a later fail does not make it a carry-over again (the Academic Office reviews it)". The carry-over
  history calls a sitting held for the Senate "Held for the Senate, result pending" and an exempted one "Exempted, not a pass", never
  "Failed"; the staff full record's export says in its *Now* column what the course is now ("Carry-over" while any attempt of it is
  owed, "Cleared by transfer TCL/…", or "Cleared"), never what the attempt is. (The first build's words described V666's order
  rule, "a fail that a later pass has not settled", "Failed before, passed since".)
- **The carry-over picker.** *ONLY OUTSTANDING (N)* counts the courses failed and not passed. A course with no result on the portal
  (*No result on portal*, *No record on portal*) is listed under its own heading, "No result on the portal — add it only if you did
  not pass it".
- **Registration History** labels each carry-over by its state and counts one owed, passed at that sitting, passed (or cleared by the
  transfer) after it, or declared; one not required, not owed now, a spillover or a Summer course is not counted. A carry-over dropped
  or taken off (withdrawn) reads "Dropped" or "Taken off" in grey, its state's words kept on the line, and is counted nowhere, nor in
  *Courses registered*.
- **The course form.** On the web form only an owed carry-over is marked "· C/O"; one not owed now shows its pill's words in the Type
  column and its line under the title. **The course form's PDF** types every carry-over alike, "Carry-over" ("Carry-over · GST" for a
  GST/EPS one, V512; "Summer" for a Summer course), so paper printed on any date agrees with the record on the type; the line under the
  code says the state: "carryover" in red for one owed, otherwise the state's words in grey ("not required: passed 2024/2025 second
  semester", "passed later: 2025/2026 first semester", "passed at this sitting").
- **The course form's public check** (`/verify/registration`) gives the same type word as the PDF, and under a carry-over not owed now
  a muted line with the record's state today ("On the record now: not required — passed at another sitting"); the public answer
  carries the state alone, never a clearance reference or a note. So the form and its check say whether a carry-over was passed at
  this or a later sitting, as the record does (the University's decision of 29 November 2026, §11).

The offices:

- **Registration approvals** (the Head of Department, `/results/approvals`). The list shows each registration's courses and units with
  no type word; opening one reads its courses with each carry-over's state ("Reading what each carry-over on it is now…"), and the
  pill beside each is its state's. The list waits at most 30 seconds, and says so instead of disappearing.
- **ICT Support's student profile** shows beside a carry-over not owed its state's pill and words, and draws **Drop** for one not
  required whose class holds no mark (`support_drop_checks` still judges every drop). **The Student edit page** shows each drop and add
  rule with its label and the engine's words. Neither draws *Drop* or *Remove* for a course of a Summer registration: each says
  "Decided on the Summer Semester desk" (§4).
- **The lists that mark a carry-over** (the examination attendance list, a class's roll on the CCE teaching desk) mark " ·
  carry-over" only for one the student owes or sits, and otherwise " · carry-over, not required", " · carry-over, not owed now", " ·
  spillover course" or " · Summer course"; the printed attendance sheet's " C/O" is printed for such a carry-over only (the issued
  sheet's `carryOver`). **The course registration report** types a row "CARRY-OVER" only for such a carry-over (on screen and in its
  export), and its *Type* filter has three values that divide the rows between them:
  *Carry-over* (a carry-over the record counts), *Carry-over not required, Summer or spillover* (`NOT_REQUIRED`: a course registered
  as a carry-over that is not counted) and *Current* (a course not registered as a carry-over); until the second review *Current* also
  returned the carry-overs not counted, which the same screen typed otherwise. The examination readiness and the master report's
  carry-over counts follow the same rule, and so does the readiness's course view, which words a carry-over not counted by its state
  ("Registered (carry-over, not required)", "(carry-over, not owed now)", "(spillover course)", "(Summer course)") where it said
  "Registered (Carryover)" from the stored type; so do the student's timetable and Database Operations' *Carry-overs*.
- **Database Operations' *Carry-overs*** (the query engine, source *Course registrations*) is read registration by registration, so it
  is offered to filter, sort, group or add up by, or exported, only for a query narrowed to a programme, a department or a student (a
  condition on the programme, the department, the matriculation or the JAMB number, named or among at most ten, or an office bound to
  a department or a programme); otherwise the server refuses it (422 `QUERY_NARROW`: "Carry-overs are read registration by
  registration: add a condition on the programme, the department or the student to filter, sort, add up or export them.") and the
  screen says so before it is run. A page on screen shows the column freely. *Carry-over entries (as registered)* is the stored count
  of carry-over entries standing, cheap to use anyhow.
- **The carry-over report** (`/reports/carryovers`) defines a carry-over as the rule does ("a course the student failed on a published
  result and has no published pass of, at any sitting, under its own code or one the record holds as the same course; an elective the
  programme does not require is not one") and says when its figures were worked out ("Figures as at {date}, {time}."), with "A newer
  reading is being worked out: open the report again in a minute." while one is. Every office that is not a department's (the
  University's offices, every Dean and Faculty Officer) reads one University-wide reading, a faculty's rows and totals taken from it; a
  department office reads its department alone. A page opened with `?refresh=1` asks for a new reading once and then takes the refresh
  out of its address, so a reload shows the figures kept.

## 6. Fees

The fees read the rule, so they follow §2: a cleared course is not charged as a carry-over. And a **stale** carry-over, one the results
placed whose course is not owed now, was cleared before its registration's own session and semester (a pass of its identity before
it, or a transfer whose cut is at or before it), and whose class holds no mark of the student (`registration.carryover_entry_stale`),
charges nothing while it sits on the registration:

- **GST/EPS carry-over fee** (`finance.gst_eps_rows`): a GST or EPS course passed before the session, at any sitting, under any code of
  its identity, is not carried; and a stale carry-over on a registration of the session is not a registered GST/EPS course, so it makes
  the fee required for nobody.
- **The spillover semester fee** (V616, V697: a spillover semester is charged when a course is registered in it): a semester that holds
  only stale carry-overs is not registered (`finance.reg_semesters`, and `finance.fee_profiles` alike), and V781's per-student copy,
  `finance.fee_profiles_of`, reads it the same way, so the Bursar's overpaid school fees desk (its wallet credit and refund, and
  `finance.legacy_credit_excess`) sees the charge the student's own readers see. A semester a school fees payment names stays charged,
  as V697 keeps it. The spillover card counts such a course apart (`notRequiredCourses`, §5). (The first build missed V781's copy, so
  the overpaid desk still charged the semester and hid the overpayment until the entry was dropped.)
- **The SIWES fee** (V777): a stale carry-over is not a SIWES course held (`registration.siwes_reach`), and not on the Bursary's
  *Unpaid courses* (`registration.siwes_entries_unpaid`). The refund guards (`finance.siwes_stands_on`, the link of a payment to its
  entry) still read the stored entry.
- **The Summer** (V779): a passed course is not a candidate (`summer_carry_students`), and its evidence reads
  `RESULT_PASSED` (*Result on record: passed*) where the page reads the pass under the course's own code or its live twin; since V799
  it is in the pool and selectable (`summer_passed` marks it, reading every code of the course's identity), chosen over the pass and
  verified by the Academic Office, and its entry is `CURRENT`, never a carry-over. A failed re-sit of such a course does not make it a
  carry-over (`registration.carryovers` never lists a passed course), but it is a later F on a course already passed, so it appears
  on this reconciliation's review (*Owed courses to review*) as `LATER_FAIL_AFTER_PASS`, as any later F after a pass does, for the
  Academic Office to look at: the V791 rule is unchanged, the review is read-only, and nothing is applied from it. The page's own
  evidence word (`registration.summer_selectable`) reads the course's own code and its live twin only, so a course passed under a
  merged code reads *No result on record* in the picker though the mark reads the whole identity; the stored evidence
  (`summer_evidence`) follows at the next reconcile.

A carry-over with a mark on its class, one passed at its own sitting and one passed after it stay charged as registered courses: the
student sat them. The fee readers ask the stale test only of a carry-over the results placed, a handful of entries; on the live-shaped
copy of 22 October 2026 they read no slower than before (for example the GST/EPS rows of 200 students in 2.8–7.7 s against 6.0–7.0 s,
and the spillover panel of 200 students in 1.5–2.6 s against 1.2–4.3 s, on a loaded machine). With a registration season placed on
the copy (15,664 carry-over entries on 5,217 registrations), the spillover panel with its count of courses no longer required read 200
students in 1.0–2.2 s (2.0–3.7 s without it: the difference is the machine's), and the whole-register GST/EPS read (behind the master
report and the GST/EPS desk) in 1.4 s, once the stale test runs with its own index lookups and the GST reader tests each carry-over of
the session once: before that the master report's summary passed 400 s in the season.

**No payment is moved, refunded or deleted by V791.** Where the reconciliation proposes to drop an entry, its *Fee note* says what
becomes of a fee the course touches. Every such entry is stale, so it already charges nothing: dropping it moves no money, and the note
says so. Each fee it touches is said, joined with "; " (a GST course that is also the only course of a spillover semester gets both):

- GST/EPS, the fee paid: "The GST fee paid for {session} still covers {codes}: dropping {code} moves no money" while another GST/EPS
  course of the session still requires it, otherwise "The GST fee paid for {session} is required by no GST/EPS course of the session
  ({code} was passed before this registration and charges nothing on it): the payment is on the GST/EPS desk's review now, which decides
  (a refund or a reallocation); dropping it moves no money" ("was cleared by the transfer" for one a transfer cleared).
- SIWES, a payment standing on the entry: "The SIWES registration fee paid for {session} stands on this course: it still covers
  {codes}", or "…: once dropped it stands on no SIWES course; the refund desk may refund it whole".
- The only course of a spillover semester: "This is the only course of the spillover semester; passed before this registration, it
  registers nothing, so the semester's spillover school fee is not charged for it; dropping it moves no money" ("cleared by the transfer
  before this registration" for one a transfer cleared), or, where a school fees payment names the semester, "This is the only course of
  the spillover semester, but a school fees payment names the semester, so the semester stays charged; dropping it moves no money".

(The first build's notes said the GST fee or the semester's spillover fee would stop being required "once dropped", a charge the stale
test had already removed, and a GST note hid the spillover one.)

A Summer course is never dropped here: it is decided on the Summer desk (§7). The existing desks decide every refund: the refund desk,
the payment reallocation (V649), the GST/EPS desk, the Summer credits (V779).

## 7. The reconciliation desk

```text
Students (Administration for the Super Administrator)
 → Carry-over reconciliation   (/carry-over-reconciliation; one batch: /carry-over-reconciliation/{batchId})
      Carry-overs on registrations (ENTRIES) · Owed courses to review (REVIEW) · Batches
```

**Who.** The Academic Office (`academic`), the Registrar (`registrar`), the Deputy Registrar (`dregistrar`) and the Super
Administrator (`super`) prepare, apply and cancel; the Director of ICT (`ict`) reads. **A batch is applied by an officer other than the
one who prepared it** (owner question Q5): the database compares the person, not the office (`CRC_SAME_OFFICER`). The database checks
the acting office on every act (`CRC_OFFICE`, `CRC_READ_OFFICE`, 403).

**What it does.** It lists the carry-over entries already on registrations that no longer hold, proposes what to do with each, and
does only that once a second officer applies it. It never deletes a registration, an entry, a result or a payment.

### The preview

Filters: session (by default the University's current session), programme, department, one student; the mode. The desk reads a
programme, a department or a student: the whole session is read only when the officer presses **Read the whole session** (every
registration of it is read against the record, which can take a minute or more). The batches are shown at once, without waiting for
the preview. The preview is a read under the portal's read limit (90 seconds): a scope too wide for it is stopped with "Narrow the
preview to a programme, a department or one student and read it again; a review of a whole department can take a minute.", and the
desk names the next narrower scope. On the live-shaped copy of 22 October 2026 the review of the largest department (1,199 students
with a failure on record) read in 33 seconds and that of the largest programme in 26 (69 and 64 before the review).

**Carry-overs on registrations** (the mode ENTRIES) lists every results-placed carry-over (`added_as` empty, not on an ICT Support
ticket), not dropped or withdrawn, on a registration of the session, whose state is not `OWED`, `PASSED_HERE`, `PASSED_LATER`,
`CLEARED_LATER_BY_TRANSFER`, `DECLARED`, `SPILLOVER` or `SUMMER`, with one proposed action each:

| Action | When | What apply does |
|---|---|---|
| `DROP_NOT_OWED` | cleared by a pass or a transfer **before** the registration's own session and semester (it was never owed on it), the class holds no mark for the student, the registration is not locked, its semester is not closed (`registration.semester_closed`), and it is not a Summer course | the entry's status becomes DROPPED |
| `KEEP_CLEARED` | cleared, but the semester is closed, the registration is locked, a mark is recorded on its class, or what cleared it came after the registration (it was owed when registered); the reason says which | nothing: it is history |
| `REVIEW` (`SUMMER_DECISION`) | a cleared carry-over on the Summer registration of a student who takes the Summer | nothing: a Summer course is decided on the Summer Semester desk (the Academic Office decides it *Not outstanding* there: a paid fee becomes a Summer credit and the entry is withdrawn) |
| `REVIEW` (`NOT_OWED_NO_PASS`) | not owed, with no pass and no clearance (for example now an elective) | nothing: the drop doors refuse it; if it should not be on the registration, the Director of ICT takes it off on Course Registration Correction (`/registration/corrections`), otherwise it stays and counts |

**Owed courses to review** (the mode REVIEW; it needs a programme, a department or a student: `CRC_SCOPE`) lists, for the students in
study (active, on probation or deferred) with a failure on record, the courses still owed that need a person to look at them, and those
Rule A cleared from a later failure. Its action is always `REVIEW`: nothing is applied from it.

| Kind | What it means | What puts it right |
|---|---|---|
| `IDENTITY_UNCERTAIN` | a published pass under another code with the same title (`catalogue.title_key`), not linked as twin or alias | the remedy the reason names (§2): a pass sat in the failure's semester under one base code is a duplicate, resolved on the duplicate results desk keeping the pass (V702); a code written differently or a session copy, merged on *All Courses* (its duplicate codes); the same title, level, semester, department and curriculum, merged on that department's course page (*Duplicate courses*, the department named in the reason); the same, its title written differently, one title corrected first (*Change code or title*), then merged there; otherwise the University decides whether they are one course. The rule follows each |
| `PLACEHOLDER_MARK` | the deciding F is an imported CA 5 + exam 5, or 0 + 0 | the University says what the old portal's mark meant (§10); a corrected result, uploaded or amended |
| `OVERWRITTEN_PASS` | an earlier version on the deciding sheet was a pass | the upload ledger shows which mark stands; an amendment where needed |
| `IMPORTED_39` | an imported total one short of the pass mark (39 on today's band), never graced | the University says whether imported 39s are graced (§10) |
| `RETAKE_NO_RESULT` | retaken, and the retake's published sheet does not carry the student, or no sheet of the retake ever came and its session has ended for the student (§3) | the retake's result uploaded through the past results upload (§10) |
| `LATER_FAIL_AFTER_PASS` | passed, then an F: cleared by Rule A | a check that the later mark is what it seems (often the old portal's 5 + 5) |

**Columns** (the owner's): student, matriculation number (the admission number while none is issued), programme, course code, code and
title as taken, the session and semester of the registration, the previous status (the registration's status, the entry's type and
status), where the course was **first** failed (the owner's "originally failed in") and where it was **last** failed (the failure that
decides the row; the desk shows "First … · last …" where they differ), the result that decides (the pass with its grade and total, or the
failure with its CA, exam, total and grade, or the transfer's reference), the carry-over state, the proposed action, the review kind, the
reason in words and the fee note. **Download CSV** gives the same columns headed in words, the record's own identifiers left out and the
result written in words ("Passed 2024/2025 semester 2 (CODE), grade B, total 62"), and is recorded on the export log.

### Prepare, then apply

1. **Preview** a programme, a department or a student (or the whole session) on *Carry-overs on registrations*. Read the rows; nothing
   is written.
2. **Prepare a batch** with a note. The ENTRIES preview of the scope is taken as it stands into a batch (`CRC/YYYY/NNNNNN`,
   *Prepared*), every row with its action and reason; only the `DROP_NOT_OWED` rows will be acted on. A scope with nothing to drop is
   refused (`CRC_NOTHING`), and so is one whose entries another prepared batch already holds (`CRC_PENDING`: that one is applied or
   cancelled first). Prepares of one session run one at a time, so two officers preparing at the same moment never both hold the same
   entries: the second is told `CRC_PENDING`.
3. **A second officer opens the batch** (*Batches*), reads its rows and presses **Apply**. For the preparer the button is shown
   disabled, with why ("You prepared this batch: another officer applies it."), and the database refuses it (`CRC_SAME_OFFICER`).
4. **Apply** runs in one transaction, the batch locked. It waits first for a re-check that is running (the two run one at a time on one
   lock; a re-check that starts during an apply answers `busy` and runs at the next tick), then takes each registration's row before
   its entries, as the submission and the re-check do, in a way a student's save never waits on: none of them deadlocks with another.
   Each `DROP_NOT_OWED` row is checked again as it is now: the entry still on the
   registration and not dropped or withdrawn, its semester not closed, the registration not locked, not a Summer course, no mark for
   the student on the class since, still a carry-over the results placed, still cleared by a pass or a transfer, and cleared before the
   registration's own sitting. A row that holds is applied (the entry's status set to DROPPED, one event `DROPPED_NOT_OWED` by
   `RECONCILE`); a row that no longer holds is skipped (`SKIPPED_CHANGED`, with why: "the semester is closed; its registrations are
   history", "the registration is locked", "a Summer course is decided on the Summer desk", "a mark is recorded on its class since", "it
   was passed after this registration (it was owed when registered)", "it was cleared by the transfer after this registration (it was
   owed when registered)"; and, for an entry that changed between the row's reading and its drop, "the course is already dropped" or
   "the course is already withdrawn" when a drop or a correction came first, "the course is no longer on the registration" when a save
   or a submission took it off, or "the entry is no longer a carry-over the results placed"; a skipped row writes no event and counts
   nothing). The batch reads *Applied*, with its counts. (Until the second review an entry the student had just dropped was said to be
   "no longer on the registration".)
5. **Applying again** changes nothing (`alreadyApplied`), and a row already decided is never decided again. A cancelled batch is not
   applied (`CRC_CANCELLED`).
6. **Cancel** a prepared batch instead, with a reason of ten characters or more (`CRC_REASON`); an applied batch is not cancelled
   (`CRC_APPLIED`).

A DROPPED entry stays on the registration's record (a save, a submission and the re-check leave it as it is; a reset clears it with the
chosen courses, the reset's record keeping it as dropped, §4), and can be put back as any dropped entry is while its semester is open
(ICT Support's restore, V621). No drop door changes a closed semester's registrations (only the Director of ICT's Course Registration
Correction takes a course off one, with a reason, V772), and the reconciliation never drops on one. Moving the University to a new
session does not close the old session's semesters: the Academic Office closes each on the calendar, and until then every door, this
desk included, treats it as open. A batch and its rows are on the audit trail and kept: a batch is cancelled, never deleted (`CRC_KEPT`), a row is
decided once and otherwise kept as it was prepared (`CRC_ROW_KEPT`), and the history `registration.carryover_event` is write-once
(`CRE_KEPT`).

### When to run it

- **Once, after V791 is applied**, for the current session, department by department (or the whole session): *Carry-overs on
  registrations*, prepare, apply. Then *Owed courses to review* by programme or department for the cases that need the University's
  data.
- **After a large results upload** of an earlier session (the retakes of §10), for the session whose registrations hold the courses.
  Only a semester not yet closed is acted on, and a carry-over owed when it was registered is history. The drafts need nothing: the
  re-check takes their stale carry-overs off by itself, on the queue's events and, for a draft no event could see, after the hourly
  sweep.

## 8. What is never changed

No result, score, version, grade, GPA or CGPA; no registration (only an entry's status, to DROPPED, on a registration of a semester not
closed and not locked, whose class has no mark for the student, and only by an applied batch, a student's drop or an office's drop); no
payment, fee, charge or wallet; no transfer, clearance or level decision. The stored `entry_type` of an entry stays as it was placed.
Every attempt stays in the carry-over history and on the transcript: the reconciliation drops only an entry that was never owed on its
registration, and never one with a mark. What comes off a draft or a returned registration is an entry not yet submitted, as V789's
purge and the draft's save always took off.

Not restated by V791: the stored copies other desks keep of what they last worked out. Each is put right by its own owner's act, as
before, and then reads the rule as V791 leaves it: the Summer's evidence beside a selection (`registration.summer_selection_evidence`,
by the Summer's reconcile) and the GST/EPS population (`finance.gst_population_kept`, when the GST desk works it out again). Two more
are said plainly:

- **Graduation.** The graduation verdict (`records.graduation_verdict`, and the graduation of a student) reads the completion check live
  and follows V791 at once. The stored completion check (`people.lifecycle_completion`, behind the Graduation Management carry-over
  count, the Student Query completion filter and the graduation candidates' reasons) is as last checked, with its time shown, until the
  student is reconciled again.
- **The College of Health Sciences.** The College's carry-over register (`college.carry_over`) is cleared on the College Academic
  Board's minute (`college.clear_carry_over`, V285) and does not read the rule: after a published pass the College student page still
  shows the course as carried over until the Board's minute clears it, and the reconciliation's review does not list it.

## 9. Where the rule is read

| Reader | Reads |
|---|---|
| The registration menu, the draft, class opening, automatic approval | `carryovers()` |
| *Your registered courses*, Registration History, the course form and its PDF | `registration_carry_states` |
| The course form's public check (`/verify/registration`) | `registration_carry_states` (the state alone) |
| Registration approvals (the registration opened), ICT Support's view of a registration | `registration_carry_states` |
| The dashboard (*Outstanding Carry-Overs*, *Registered Carry-Overs*), the registration page's outstanding courses | `carryovers()`, `carryover_states`, `registration_carry_states` |
| The carry-over page and its history, the Results page's note | `carryovers()`, `carryover_states`, `carryover_history` |
| The carry-over picker, Add Other Course, the course check | `course_context` (identity) |
| The Semester Results page's note | `carryovers()` |
| The Head of Department's figure | `carryover_students` |
| The carry-over report | `carryover_pairs`: one University-wide reading shared by every office that is not a department's (a faculty's rows and totals taken from it), a department's own for a department office, each kept a few minutes |
| The course registration report, its carry-over filters and its *Type* filter, the examination readiness (its counts and its course view) and the master report, the examination attendance list and its issued sheet, the student's timetable | `reporting.course_registration_rows`, `reporting.exam_readiness`, `assessment.attendance_list` and `issue_attendance_sheet`, `registration.student_timetable`, each by the state (`registration_carry_states` once for a registration, or `registration_carry_states_many` once for a list) |
| A class's roll on the CCE teaching desk, Database Operations' *Carry-overs* | `registration_carry_states_many`, `registration_carry_states` |
| The broadsheet's carry-over remark | `carryovers_at` |
| The GST/EPS carry-over fee, the spillover semester fee, the SIWES fee, the Bursar's overpaid school fees desk | `finance.gst_eps_rows`, `finance.reg_semesters`, `fee_profiles` and `fee_profiles_of`, `registration.siwes_reach` and `siwes_entries_unpaid` (§6) |
| The Summer's candidates, pool and evidence | `summer_carry_students`, `summer_passed`, `summer_evidence` |
| Prerequisites and the specialisation | `passed_codes` |
| The spillover panel, the completion check behind graduation | `carryovers()`; the panel's courses no longer required (`notRequiredCourses`) by `carryover_entry_stale` |
| The GST/EPS permit (V728's repeat sitting), the examination card, the minimum-load exemption | the stored entry type, on purpose: each is about the course being sat this semester, not about what is owed |
| The College's carry-over register | the College Academic Board's minute (§8) |

### The readers' time

A list reads its registrations' carry-over states in one pass (`registration_carry_states_many`): every carry-over entry once, the owed
pairs of their students once (`registration.carryover_pairs_of`, the owed pairs' own text over the students named), and only a
registration holding a carry-over that is not owed is read whole by the one-registration reader. The attendance list reads its class's
states once, the timetable a registration's once. (The first build read the whole rule once a registration, and the University-wide
course registration report, the examination readiness and the master report passed the portal's 90-second read limit in a
registration season.) Measured on one copy of the live-shaped data of 22 October 2026 with a registration season placed on it (each
owed course with a class in 2024/2025's first semester put on its student's registration of that semester as a carry-over: 15,664
carry-over entries on 5,217 registrations), on a machine running other work, the last column while the whole check suite ran alongside:

| Reader | Before V791 | With V791 |
|---|---|---|
| Course registration report, University-wide, a page of rows | 61.7 s | 28.8 s |
| Its summary / its courses, first semester | 91.5 s / 69.6 s | 54.0 s / 46.5 s |
| Its summary / its courses, all semesters | 171.2 s / 115.3 s | 86.4 s / 69.5 s |
| The largest department's page | 11.2 s | 8.0 s |
| Examination readiness / its summary | 35.7 s / 27.2 s | 58.7 s / 57.5 s |
| The master report's rows / summary | 28.1 s / 43.4 s | 55.1 s / 57.6 s |
| The attendance list of the largest class (4,067 students), twice | 0.31 s / 0.23 s | 8.3 s / 8.1 s |

On a quieter machine the same readers took 29.5 s (the page), 43.2 s and 36.2 s (first semester), 77.4 s and 58.8 s (all semesters),
6.7 s, 44.9 s and 44.8 s (readiness) and 45.7 s (the master report's rows). The closest to the read limit is the University-wide
summary of all semesters, which passed it before V791. The many-registration reader takes 4–7 s over the season's
5,217 registrations (161 s before the second review), the one-registration reader about 12 ms a registration. The carry-over report's
University-wide reading (`carryover_pairs` for every department) takes about 22 s of that.

## 10. The data the University must give

Most of the students who say "I wrote it and passed" are not a rule's fault: their result never reached the portal, or reached it as
a mark nobody has explained. None of these is cleared by the portal (Rule C); each is listed on the review for the Academic Office.

1. **Retakes with no result on the portal** (`RETAKE_NO_RESULT`; 1,351 students and 2,936 pairs on the copy, the top courses CHM 101,
   CHM 102, PHY 101, BIO 102, COS 101 and BIO 101). The earlier loader refused a whole mark entered in the exam column above 60 (V614's
   header; on the copy no imported mark with CA 0 has an exam above 60), so a B or an A written that way was never posted. Upload the
   2024/2025 results again through the past results upload (V614, V771), which takes such marks now; `assessment.past_upload_row`
   lists what each earlier upload refused or skipped. `carryovers()` clears on its own as each pass is posted, the re-check takes the
   course off drafts, and the reconciliation puts the rest right.
2. **What the old portal's CA 5 + exam 5, and 0 + 0, mean** (`PLACEHOLDER_MARK`; 5 + 5 decides 3,052 owed pairs of 1,405 students on
   the copy, 0 + 0 1,054 pairs of 668). 5 + 5 occurs 3,511 times among the latest graded scores; its neighbours are rare (4 + 6 53
   times, 3 + 5 42). The data cannot say whether it means no result, CA only or absent. Until the University says, it is read as the
   mark it is (owner question Q4).
3. **Whether an imported 39 is graced** (`IMPORTED_39`; 258 owed pairs of 250 students on the copy). The grace mark (39 becomes 40)
   is applied to portal marks only (V470). On the copy 40 occurs 23,283 times and 39 276 times, which suggests the old portal had
   already moderated most borderline marks.
4. **Whether each same-title pair is one course** (`IDENTITY_UNCERTAIN`; 59 pairs on the copy). The Academic Office resolves the 20
   same-semester duplicates on the duplicate results desk; the other 39 can be neither linked nor merged, and are the University's to
   decide (§11).
5. **Which mark stands where a pass was overwritten** (`OVERWRITTEN_PASS`; 29 pairs of 18 students on the copy, 28 of them now 5 + 5).
   The upload ledger shows each version; an amendment (V358) puts the right one last.

### To run on live, read only

The copy cannot show what stands on live. Run these in a read-only session (`SET default_transaction_read_only = on`); each gives
counts only.

```sql
-- Results approved in the results workflow but not yet published (shown as pending, never cleared)
SELECT sh.stage, count(*) FROM assessment.score_sheet sh JOIN catalogue.offering o ON o.id = sh.offering_id
 WHERE o.session >= '2025/2026' GROUP BY 1;

-- Published results on registrations the results reader does not read (a registration not approved, an entry not registered)
SELECT r.status, count(DISTINCT s.student_id) FROM assessment.score s
  JOIN assessment.score_sheet sh ON sh.id = s.sheet_id AND sh.stage = 'PUBLISHED'
  JOIN catalogue.offering o ON o.id = sh.offering_id JOIN registration.entry e ON e.offering_id = o.id
  JOIN registration.course_registration r ON r.id = e.registration_id AND r.student_id = s.student_id
 WHERE r.status NOT IN ('APPROVED','LOCKED') OR e.status NOT IN ('REGISTERED','APPROVED') GROUP BY 1;

-- Stale carry-over entries: placed by the results, the course no longer owed
SELECT r.session, r.semester, r.status, count(*), count(DISTINCT r.student_id)
  FROM registration.entry e JOIN registration.course_registration r ON r.id = e.registration_id
  JOIN catalogue.offering o ON o.id = e.offering_id
 WHERE e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.status NOT IN ('DROPPED','WITHDRAWN')
   AND NOT EXISTS (SELECT 1 FROM registration.carryovers(r.student_id) c WHERE c.course_code = o.course_code) GROUP BY 1,2,3;

-- What each past results upload refused or skipped, and what it replaced
SELECT status, count(*) FROM assessment.past_upload_row GROUP BY 1 ORDER BY 2 DESC;
```

The first two are what rule C keeps apart (a result approved but not published, a result on a registration the rule does not read). The
third, run before V791 is applied, is the stale-label count behind the owner's screen; run after, it also counts what the rule now
clears (a course passed before its failure, or under a twin or alias), and those passed only after their registration, which the
reconciliation keeps as history. The reconciliation's preview gives the same entries student by student, with the action for each. The
fourth says which uploads to run again (§10, item 1).

## 11. Left to the University

V791 took the recommended answer to each question. Each stands until the University says otherwise.

- **Q1. Which stage clears a carry-over?** *Default: Published only*, as before. A result at Records or Senate (which the broadsheet
  already counts) is shown as *result pending*, never as a pass. *If Records or Senate should clear*: the published test of the
  rule's root is widened, in one place.
- **Q2. A later F on a course already passed.** *Default: cleared*, and listed for review (`LATER_FAIL_AFTER_PASS`). *If it should
  stay owed*: the any-sitting test goes back to "after the last pass" for that case.
- **Q3. A course whose retake result is pending.** *Default: still placed* on the next registration by the menu, labelled *result
  pending*; the re-check takes it off a draft once a pass is published. *If it should wait*: the menu leaves out `RETAKE_PENDING`.
- **Q4. The old portal's 5 + 5 and 0 + 0, and imported 39s.** *Default: read as the marks they are*, and listed for review
  (`PLACEHOLDER_MARK`, `IMPORTED_39`). *With the University's word*: a corrected upload, or a rule for those marks.
- **Q5. Who prepares and who applies the reconciliation.** *Default*: the Academic Office, the Registrar, the Deputy Registrar or the
  Super Administrator prepares, and a second officer of those offices applies; the Director of ICT reads.

### Raised by the reviews (nothing changed until the University says)

- **An equivalence between two catalogue courses.** The portal holds two codes as one course only as a twin (no screen links two
  catalogue courses since V402, though two API doors still can: below) or a merge (refused unless `catalogue.merge_course` finds the
  two the same course). The owner asked to
  match "twins/equivalents": an audited equivalence link, set by two officers and read by the course's identity, would let the 39
  same-title pairs the University judges one course clear by the rule. Not built.
- **A failed elective that is no longer owed** (`NOT_OWED`) cannot be dropped by the student or an office (rule C: no pass on record);
  only the Director of ICT's Course Registration Correction takes it off. *If such a course should be droppable*: the drop doors read
  the elective rule as positive evidence.
- **An exemption after a failure.** A retake published *Exempted* is not a pass, so the course stays owed (`RETAKE_EXEMPTED`). *If an
  exemption should clear the course*: the rule's root counts it.
- **A course failed under both codes of a linked twin pair** is owed under each. The family rule (V402) does not apply to
  carry-overs, which come by their own code: a student failed under both codes has both placed, cannot drop either, and the desk lists
  neither; a pass of one at the registration's own sitting reads the other "passed later". This cannot arise while no pair is linked:
  none is on the live-shaped copy, and no screen links one since V402, though `POST /api/v1/catalogue/twins` and
  `/api/v1/catalogue/twins/link-all` still can. *If it should be closed in the code*: the two link doors are retired, or
  `catalogue.link_twin` refuses a pair while a student holds a published F under both codes, or the course check refuses a second code
  of one identity on a registration. (The first build gave two reasons for leaving it, the family rule and no link being possible;
  the second review showed both false.)
- **A course the student added to a Summer registration.** The office's drop refuses every course of a Summer registration and the
  student's own drop a Summer carry-over the results placed (§4); a course of another type on the Summer registration is still dropped
  by the student, as before V791, while a third-semester row of the calendar is open. *If it should be the Summer desk's alone*: the
  student's drop refuses it too.
- **The fee readers' time.** A stale carry-over charges nothing (§6), within the readers' time on the live-shaped copy; the fallback the
  review allowed (charging until the entry is dropped) was not needed.

### Decided by the University (29 November 2026)

- **A Summer course at the office's drop.** Every course of a Summer registration is refused by the office's drop, with or without an
  override, and decided on the Summer Semester desk (§4), rather than only the carry-overs V789 and V791 made droppable.
- **What the course form and its public check say.** The form, its PDF and its public check (`/verify/registration`) say whether a
  carry-over was passed at this or a later sitting ("passed at this sitting", "passed later: …", "On the record now: …"), because the
  form is the record's view; anyone holding the form's QR or check code reads it, as they read a reprinted form. *If the outcomes should
  come off*: the form and the check change together: the public answer sends a public word (not required, spillover, Summer) in place
  of the state, and both print a carry-over passed at or after its sitting as a plain "Carry-over".

## 12. Errors

A refusal raised in SQL as `CODE: words` reaches the screen as `{code, detail, remedy}`: SQLSTATE 42501 is answered 403 and 23514 is
answered 422, each with its code; 23503 is answered 409 with the code `REFERENCE_MISSING` and the words as the detail. A code the API
raises itself (a `DomainRuleViolation`) is 422; a batch id the desk does not hold is answered 404 before the database is asked.

| Code | HTTP | Words | Raised by |
|---|---|---|---|
| `CRC_OFFICE` | 403 | a carry-over reconciliation is prepared, applied and cancelled by the Academic Office, the Registrar or the Deputy Registrar | prepare, apply, cancel |
| `CRC_READ_OFFICE` | 403 | the carry-over reconciliation is read by the Academic Office, the Registry and the Director of ICT | the preview, the batches, a batch's rows |
| `CRC_ACTOR` | 403 | a carry-over reconciliation is prepared / applied / cancelled by a named officer | prepare, apply, cancel (the system is nobody) |
| `CRC_SAME_OFFICER` | 403 | {ref} was prepared by you; a second officer applies it | apply |
| `CRC_SCOPE` | 422 | the review is read for a programme, a department or a student | the preview in REVIEW |
| `CRC_MODE` | 422 | the preview is ENTRIES or REVIEW | the preview |
| `CRC_SESSION` | 422 | A session is named YYYY/YYYY. | the API, the preview and prepare |
| `CRC_FORMAT` | 422 | The preview is read as JSON, or as a CSV with format=csv. | the API, the preview |
| `CRC_NOTHING` | 422 | nothing in this scope is to be dropped (n row(s) to keep or review are on the preview) | prepare |
| `CRC_PENDING` | 422 | {ref} is prepared for some of these entries; it is applied or cancelled first | prepare |
| `CRC_CANCELLED` | 422 | {ref} was cancelled; a new one is prepared | apply |
| `CRC_APPLIED` | 422 | {ref} is applied and is not cancelled | cancel |
| `CRC_REASON` | 422 | say why the reconciliation is cancelled (at least 10 characters) | cancel |
| `CRC_NO_BATCH` | 409 (`REFERENCE_MISSING`) | no such carry-over reconciliation (the API answers an unknown id 404 first; this is the last word on a race) | apply, cancel |
| `CRC_KEPT`, `CRC_ROW_KEPT`, `CRE_KEPT` | 422 | a reconciliation, its rows and the carry-over history are kept | any other change of them |
| `QUERY_TOO_LONG` | 503 | the portal's read limit stopped the preview; the remedy (to *You*): "Narrow the preview to a programme, a department or one student and read it again; a review of a whole department can take a minute." | the preview and its CSV |
| `CARRYOVER_REPORT_PREPARING` | 503, `Retry-After: 120` | The carry-over figures are being worked out: reading every department's results takes a minute or more. (remedy: "Open the report again in a few minutes; the figures are kept once worked out, with the time they were read.") Only when no figures under an hour old are kept: otherwise those are given, with `refreshing` | the carry-over report |
| `QUERY_NARROW` | 422 | Carry-overs are read registration by registration: add a condition on the programme, the department or the student to filter, sort, add up or export them. (remedy, to *You*: "Add a condition on the programme, the department or the student (matriculation or JAMB number), or use Carry-over entries (as registered).") | Database Operations' query engine, *Carry-overs* used over a query not narrowed |
| `REPORT_TYPE` | 422 | A type is CURRENT, CARRY_OVER or NOT_REQUIRED (a carry-over no longer required, a Summer or a spillover course). | the course registration report's *Type* |
| (no code) | 422 | {code} is not owed now but has no pass on record: it is not dropped here; if it should not be on the registration the Director of ICT takes it off on Course Registration Correction | the student's drop (23514), and as the office drop's `NOT_CARRYOVER` rule |
| (no code) | 422 | {code} is a Summer course: it is decided on the Summer Semester desk; it is not dropped here | the student's drop of a Summer carry-over the results placed (23514); the office's drop says it of every course of a Summer registration as its `NOT_CARRYOVER` rule (§4) |
| `REG_RULE` | 422 | the office's drop with a rule that is not overridden failing: `NOT_CARRYOVER` for a Summer course, a carry-over of a sitting's record ("… was owed when this registration was made and passed later (…): it is this semester's record and is not dropped."), or one not owed and never passed; `NO_MARK` for a marked one | ICT Support's and the Student edit page's drop |

## API

`/api/v1/carry-over-reconciliation` (`registration/CarryOverReconciliationController`). Readers (`READERS`): academic, registrar,
dregistrar, super, ict. Deciders (`DECIDERS`): academic, registrar, dregistrar, super. The database checks the office again. Each write
runs in a transaction of its own, run again whole on a lost deadlock or serialization failure (`DeadlockRetry`).

| # | Call | Who | Answer |
|---|---|---|---|
| R1 | `GET /preview?session=&programme=&department=&studentId=&mode=ENTRIES\|REVIEW` | readers | `{mode, session, scope{session, programme, department, studentId}, rows[…], total, counts{byAction, byReviewKind}, may{prepare, apply, cancel}}`; each row has the 22 columns of `registration.carryover_reconcile_preview` (`failed_in`, the last failure, then `first_failed_in`, the first). The session defaults to the University's current session. A read-only transaction under the portal's 90-second read limit (503 `QUERY_TOO_LONG` past it, asking to narrow); a `format` other than `csv` or `json` is refused (`CRC_FORMAT`) |
| R2 | `GET /preview?…&format=csv` | readers | `text/csv`, UTF-8 with a byte-order mark, `carry-over-reconciliation-<mode>-<session>.csv`, the same rows without the ids, headed in words (Student, Matric no, Programme, Course code, Code as taken, Title as taken, Registration session, Registration semester, Registration status, Entry type, Entry status, Last failed in, Originally failed in, Historical result, Carry state, Proposed action, Review kind, Reason, Fee note); the historical result written in words ("Passed 2024/2025 semester 2 (CODE), grade B, total 62", "Failed 2023/2024 semester 1, grade F, total 10 (CA 5 + exam 5)", "Cleared by the transfer TCL/…"); its own handler on the same address: the rows read read-only under the same limit, then the download recorded on the export log in a short write of its own |
| R3 | `POST /prepare` `{session, programme, department, studentId, note}` | deciders | `{batchId, ref, rows, drop, keep, review}` |
| R4 | `GET /batches?limit=50&offset=0` | readers | `{rows[{id, ref, scope, state, rows, counts, note, prepared_by, prepared_by_name, prepared_office, prepared_at, applied_…, cancelled_…, cancel_reason}], total, limit, offset, may}`; newest first; `limit` at most 200 |
| R5 | `GET /batches/{id}` | readers | `{batch, rows[…, outcome, outcome_reason, decided_at, entry_status_now], may}`; the batch carries `prepared_by_name`, `applied_by_name`, `cancelled_by_name`; the rows carry `first_failed_in` too; 404 for an unknown id |
| R6 | `POST /batches/{id}/apply` | deciders | `{batchId, ref, alreadyApplied, applied, skipped}`; 404 for an unknown id |
| R7 | `POST /batches/{id}/cancel` `{reason}` | deciders | `{batchId, ref, alreadyCancelled}`; 404 for an unknown id |

**Readers that change.**

- `GET /api/v1/me/registration` and `GET /api/v1/me/registration-history`: each entry carries `carryState` (`OWED`, `PASSED_HERE`,
  `PASSED_LATER`, `CLEARED_LATER_BY_TRANSFER`, `CLEARED_BY_PASS`, `CLEARED_BY_TRANSFER`, `SPILLOVER`, `DECLARED`, `SUMMER`, `NOT_OWED`;
  null for an entry that is not a carry-over), `clearedSession`, `clearedSemester` (the pass for `CLEARED_BY_PASS` and `PASSED_LATER`,
  the registration's own sitting for `PASSED_HERE`), `clearanceRef` (the two transfer states) and `carryNote` (the database's words:
  "Carry-over", "Carry-over · passed", "Carry-over · passed later (2025/2026 Third Semester)", "Carry-over · cleared later by your
  transfer (TCL/…)", "Not required — passed …", "Not required — cleared by your transfer (TCL/…)", "Spillover course", "Carry-over
  (declared)", "Summer course …", "Not owed now"); the registration's `outstanding` courses carry `state`, `sittingSession`,
  `sittingSemester` and `sittingStage`.
- `GET /api/v1/me` (the dashboard): `carryovers` carry the same four fields; `registeredCarryOvers` is `{session, semester, count,
  courses[{offeringId, courseCode, title, units, carryState}]}`, the owed carry-overs of the semester open on the student's calendar,
  read once for the registration.
- `GET /api/v1/me/results`: `carryovers` carry the four fields too (`state` is `FAILED`, `RETAKE_PENDING`, `RETAKE_NO_RESULT` or
  `RETAKE_EXEMPTED`; `sittingStage` `PUBLISHED`, `NOT_APPROVED`, `NO_SHEET`, ENTRY … SENATE, `HELD`, `EXEMPTED` or `NO_RESULT`).
- `GET /api/v1/me/carryovers/history`: `owed` carries the four fields; the history's `owed` is per attempt (§2), and its `result` is
  `PASSED`, `HELD`, `EXEMPTED`, `FAILED`, `REGISTERED`, `NO_RESULT` or `AWAITED` (a screen shows a value it does not know in its own
  words, in grey, never as a failure).
- `GET /api/v1/me/fees` (the spillover panel): each semester of `spillover.semesters` gains `notRequiredCourses`, of its
  `registeredCourses` the carry-overs no longer required (§6).
- `GET /api/v1/registration/course-registrations` (the Head of Department's approvals): each entry is `{code, title, units, kind, type,
  status}`, with no carry fields (the rule is no longer read for every listed registration), and the `courses` text carries no type
  word ("ABC 101 (3), XYZ 202 (2)"). The `dept` filter is now read (it was ignored), a department office is held to its department and
  a faculty office (Dean, Faculty Officer) to its faculty.
- **New** `GET /api/v1/registration/course-registrations/{id}/entries` (the list's offices, held as the list is: `SCOPE_DEPARTMENT` or
  `SCOPE_FACULTY` outside the office's unit, 404 for an unknown id): `{registrationId, status, entries[{offeringId, code, title, units,
  kind, type, status, carryState, clearedSession, clearedSemester, clearanceRef, carryNote}]}`, the rule read once for the registration.
- `GET /api/v1/reports/carryovers`: read from `registration.carryover_pairs` instead of its own SQL; the answer's shape is kept and
  gains `at` (when the figures were worked out) and `refreshing` (a newer reading on its way). Every office that is not a department's
  (the University's offices, every Dean and Faculty Officer) shares one University-wide reading, worked out once with each faculty's
  totals in the same pass (GROUPING SETS): a faculty office is given that reading's rows of its faculty with the faculty's own totals,
  its `at` the University reading's, and a refresh by any of them refreshes all. A department office reads its department alone. A
  department office with no department, or a faculty office with no faculty, is answered at once with no rows, zero totals and `at`
  now. The figures are kept five minutes
  and then given while a newer reading is worked out, within the hour; `refresh=true` asks for a new reading. A request waits at most 60
  seconds for a reading: past it the kept figures are given (if under an hour old) with `refreshing: true`, a refresh included, and the
  reading goes on behind and is kept; 503 `CARRYOVER_REPORT_PREPARING` with `Retry-After: 120` only when nothing usable is kept. The
  readings run on a pool of their own (FigureCache's two threads for slow figures), never the shared one the Head of Department's,
  the Academic Office's and the Registrar's homes wait on, and one reading is cut at ten minutes. (The first build read the whole
  University once for each faculty, on the shared pool: four to six offices opening the report at once held a Head of Department's home
  past the load balancer's two minutes; and a refresh answered 503 whenever its reading outlasted the wait, even with fresh figures
  kept.)
- `GET /api/v1/reports/course-registrations` (and `/summary`, `/courses`, `/export`): `type` is `CURRENT`, `CARRY_OVER` or
  `NOT_REQUIRED` (also written `NOT-REQUIRED`), the three dividing the rows (§5); anything else 422 `REPORT_TYPE`.
- `GET /api/v1/verify/registration` (public): each course carries `carryState` (the state alone; null for a course that is not a
  carry-over).
- `GET /api/v1/helpdesk/support/students/{id}/registration`: each course of `current` carries `carry_state`, `added_as` and `summer`
  (true for every course of a Summer registration: no *Drop*); `GET /api/v1/student/students/{id}/edit/registration` (the Student edit
  page) carries `summer` too, and so does the `current` of every answer of either page's registration acts. Those acts (ICT Support's
  `…/registration/{verb}` and the Student edit page's `…/edit/registration/{verb}`) run in a transaction of their own, run again whole
  on a deadlock, a serialization failure or a lock not had in time (`DeadlockRetry`), as the student's own doors are.
- `GET /api/v1/cce/teaching/classes/{id}`: each student of the roll carries `carry_state`.
- Database Operations' query engine, source REGISTRATIONS: *Carry-overs* counts the standing carry-over entries in `OWED`,
  `PASSED_HERE`, `PASSED_LATER`, `CLEARED_LATER_BY_TRANSFER` or `DECLARED`. It is a heavy field (`heavy: true` in the sources'
  description): used as a condition, the sort, the group or its sum, or a column of an export (more than 1,000 rows), it needs the query
  narrowed (a condition on `programme`, `department`, `matric_no` or `jamb_no` with `eq`, or `in` with at most ten values, or an office
  bound to a department or a programme), else 422 `QUERY_NARROW`; the refusal is the same when such a definition is saved or issued.
  The new field `carryover_entries` (*Carry-over entries (as registered)*) counts the carry-over entries standing as stored.

**The re-check job** `registration/CarryOverRecheckWatch` (§4): `registration.carryover_recheck_run(200)`, at most 25 calls a tick, and
`registration.carryover_recheck_sweep()` once an hour.

## Database

All new objects are V791's; the restated functions are each checked to hold the text V789 (or the migration that last wrote them) left,
every anchor exactly once, V789's markers kept, before they are changed. Both reviews' fixes were made in the same migration before the
release.

- **Tables.** `registration.carryover_recheck` (the queue; exempt from the audit trail, a work list of ids; its reasons SCORE,
  SHEET_STAGE, REGISTRATION_APPROVED, ENTRY, TWIN, ALIAS, MIGRATION, SWEEP); `carryover_reconcile_batch` (`CRC/YYYY/NNNNNN` from
  `registration.carryover_reconcile_seq`, the year in Africa/Lagos; PREPARED, APPLIED, CANCELLED; the applier never the preparer,
  `ck_crc_applied`; a cancel reason of ten characters, `ck_crc_cancelled`; kept by `trg_crc_batch_kept`); `carryover_reconcile_row`
  (its own id; the preview's row as prepared, with `failed_in` and `first_failed_in`, unique on batch, student, course and class;
  `review_kind` one of the eight kinds; outcome APPLIED or SKIPPED_CHANGED, only on a `DROP_NOT_OWED` row; kept by `trg_crc_row_kept`);
  `carryover_event` (write-once, `trg_cre_kept`: action TAKEN_OFF_DRAFT or DROPPED_NOT_OWED, by RECHECK, RECONCILE, CHOOSE or RESET, a
  batch only by RECONCILE). The last three are on the audit trail.
- **Identity.** `catalogue.course_identity_pairs()`, `catalogue.course_identity_codes(code)`: plain SQL with no setting.
- **The root.** `registration.carryover_attempts_all` (Rule A), with `carryover_passed_now` and `carryover_not_owed_now`: plain SQL
  with no setting, so the planner folds them into each reader; the migration checks it.
- **Restated** (twenty-six functions with the root). The rule: `carryover_students`, `summer_carry_students`, `summer_evidence`, `carryovers_at`,
  `finance.gst_eps_rows`, `carryover_history` (its `result` with `HELD` and `EXEMPTED`), `course_context`, `passed_codes`,
  `summer_passed`. The doors: `student_choose`, `student_submit` (the registration held `FOR NO KEY UPDATE` before its purge),
  `student_drop` (a Summer carry-over the results placed refused), `support_drop_checks` (a Summer course, a sitting's record and a
  marked carry-over refused, with their words), `student_reset`. The fees: `finance.reg_semesters`, `finance.fee_profiles`,
  `finance.fee_profiles_of` (V781's per-student copy), `finance.spillover_panel` (`notRequiredCourses`), `registration.siwes_reach`,
  `registration.siwes_entries_unpaid` (and `gst_eps_rows`' registered courses, the session's carry-overs tested once each). The
  reports: `reporting.course_registration_rows` (a `carry_state` column added at the end; the `type` filter three ways),
  `reporting.exam_readiness` (`course_entry_type` `CARRYOVER/<state>` for a carry-over not counted), `assessment.attendance_list` (a
  `carry_state` column added at the end; the class's states read once), `assessment.issue_attendance_sheet` (each student's
  `carryState`), `registration.student_timetable` (a registration's states read once).
- **New readers.** `carryover_pairs(department)` (the owed pairs of a department, or of every department, with the title and the units
  of the last failed attempt, built from `carryover_students`' restated text), `carryover_pairs_of(students)` (the same text over the
  students named, whatever their status), `carryover_pass_of(student, course)` (the latest
  published pass of the identity), `carryover_pass_before(student, course, session, semester)` (the latest one strictly before a
  sitting), `carryover_failure_of(student, course)` (the latest published failure, with its sheet and marks),
  `carryover_first_failed_in(student, course)` (the first), `carryover_owed_now(student, course)`, `carryover_states(student)`,
  `carryover_not_owed_reason(student, course)` (the history's words), `registration_carry_states(registration)`,
  `registration_carry_states_many(registrations)` (the same for a list, set-based: an owed entry from the owed pairs of the students,
  read once; a registration holding any other read by the one-registration reader), `carryover_entry_stale(student, session, semester,
  class)` (the fee readers' test, §6; its own index lookups, `enable_nestloop = on`, whoever calls it). A one-row lookup is planned as
  one row, a set reader as a few (`ROWS`), so no caller hashes a whole table for it.
- **The queue.** `carryover_recheck_queue(students, reason)` (plpgsql with a generic plan, returning at once for nobody), the trigger
  functions `carryover_recheck_on_score`, `_on_sheet`, `_on_registration`, `_on_identity`, `_on_entry` and their ten statement triggers
  (`trg_carryover_recheck_score_ins`, `_score_upd` on `assessment.score`; `trg_carryover_recheck_sheet` on `assessment.score_sheet`;
  `trg_carryover_recheck_registration` on `registration.course_registration`; `trg_carryover_recheck_entry_ins`, `_entry_upd` on
  `registration.entry`; `trg_carryover_recheck_twin_ins`, `_twin_upd` on `catalogue.course_twin`; `trg_carryover_recheck_alias_ins`,
  `_alias_upd` on `catalogue.course_alias`), `carryover_recheck_sweep()` and `carryover_recheck_run(limit)`.
- **The reconciliation.** `carryover_reconcile_may(what)`, `_office_or_refuse(what)`, `_actor()`, `_entries(…)`,
  `carryover_review_of(student)` (a merge named on `merge_course`'s own evidence, §2), `carryover_reconcile_review(…)`, `_preview(…)`,
  `_prepare(…)` (one at a time a session), `_apply(batch)` (after the re-check's lock; a skipped row says what became of its entry),
  `_cancel(batch, reason)`, `_batches(limit, offset)`, `_rows(batch)`.
- **Without JIT.** Every set-based function it creates (twenty-nine), and the three restated readers the migration also checks
  (`carryover_students`, `summer_carry_students`, `summer_evidence`), runs with `jit = off` (CI's PostgreSQL compiles a statement estimated above its threshold on a database never analysed on every
  call); the migration checks it.

## Tests

**`db/check.sql`, the V791 section** (38 properties in five blocks, after V789's: A 13, B 2, C 3, D 13, E 7; with it the whole file
holds 1,010 properties on a database migrated from empty with `db/migrate.sh`, all holding in 12 minutes, and `db/verify.sql` and the
demo, run twice on the same database as CI runs them, are green): a made-up faculty (FZ791), department, two programmes, courses (a
BSU-/MOAU- twin pair, a code really merged into another, an old code as taken, two of one title) and two past sessions of its own, the
current session read from the database; blocks A, B, D and E undo their writes, block C reads the catalogue of functions and triggers.
The owner's ten scenarios are its first ten properties; where a scenario crosses the API it is a case of `PassedCarryOverIT` too.

| # | The owner's scenario | The property (`db/check.sql`, V791 block A, with block D) | `PassedCarryOverIT` |
|---|---|---|---|
| 1 | Failed in the first semester, passed in the second at the same level | not owed, the menu no longer places it (an owed course it still does), the picker says CLEARED | the retake published clears the stored carry-over (`CLEARED_BY_PASS`) |
| 2 | Passed in an earlier session, then an F (the old portal's 5 + 5) | not owed (a pass at any sitting clears), the history owes neither attempt, the picker says CLEARED, the review lists `LATER_FAIL_AFTER_PASS` with the pass | a student who passed and failed later is counted by no report |
| 3 | Failed and never passed | owed by every reader: the carry-overs, the Head of Department's figure, the Summer, the broadsheet, the history on its failure, the record, the outstanding list, the state FAILED, the draft's label OWED | the carry-over still owed stays on the draft and reads `OWED` |
| 4 | A result not yet published | a retake's pass at SENATE is never read as a pass: owed, `RETAKE_PENDING` with its stage and sitting; once published it clears; a retake published without the student is `RETAKE_NO_RESULT` and owed; a pending pass is no pass to any reader. Block D: a retake with no sheet in an ended session reads `RETAKE_NO_RESULT`, in the running one `RETAKE_PENDING`; a re-sit of the failed class pending; an exempted retake `RETAKE_EXEMPTED`, a withheld one held | the retake at RECORDS: the dashboard, the history and the Results page say `RETAKE_PENDING` with the sitting; published, cleared |
| 5 | Failed several times, then passed | cleared, every attempt still in the history (none owed), the passing carry-over entry reads `PASSED_HERE` and the failed carry-over sitting before it `PASSED_LATER` (never "not required"); block D: both failures shown, first and last | the history keeps both attempts and owes neither |
| 6 | One course under other codes and titles | a pass of its live twin, of a code really merged into it (`catalogue.merge_course`) or under its old code as taken clears it; a same-title course not linked stays owed and is listed `IDENTITY_UNCERTAIN` with the remedy its codes allow; unlinking the twin owes it again. Block D: a same-semester duplicate is the duplicate results desk's, and resolving it keeping the pass takes the course off; a course of another department is the University's question | |
| 7 | A correction from fail to pass | a new version on a published sheet: cleared at once, labelled `CLEARED_BY_PASS`, the student queued; the re-check takes it off the draft (the owed one stays) with one history row; both versions kept; a second re-check does nothing | the student queued and the re-check taking the carry-over off the draft, an event written; the next save taking one off |
| 8 | One upload does not affect another student | a publication and an upload queue only their own students (one row a student a statement), nobody without a draft carry-over, nobody for a mark on a sheet not published; another student's carry-over and draft as they were | another student with the same courses untouched by the apply |
| 9 | No charge for a cleared course | the GST carry-over fee does not carry a GST course passed before its later F; the Summer reads a course passed at any sitting, or under a merged code, as passed. Block D: a stale carry-over is not registered for the GST fee (a marked one is), a spillover semester holding only one is not charged, a SIWES course passed before is neither unpaid nor held | |
| 10 | Slips and reports | the stored carry-overs of a draft read live, each with the student's words. Block D: the course registration report, its carry-over filter and its three types, the examination readiness and its course view, the attendance list, the issued attendance sheet and the timetable count the owed carry-over and not the stale one, and the many-registration reader equals the one-registration reader row for row (owed, cleared, passed later, Summer, spillover and declared registrations) | the dashboard's *Registered Carry-Overs* counts the owed only; each course of the carry-over report counts exactly the students `carryovers()` owes, and a faculty's Dean is given the one University reading's rows of the faculty (another faculty's Dean none of them); the approvals list carries no state and the opened registration does, a faculty office held to its faculty; the course registration report's three types divide the carry-overs; the public check says each state; Database Operations and the CCE roll count only carry-overs still read as such |

The other properties:

- **Every copy agrees** (block A): the Head of Department's figure, the owed pairs of the department, of every department and of the
  students named (`carryover_pairs_of`), the Summer, the broadsheet as of a period, the history, the outstanding list, the states, the
  record and the GST/EPS carry-over fee each
  agree with `registration.carryovers()` student by student; block D adds the elective read by the student's own entry first (a Core
  registration of a course the structure calls elective is owed; the mirror is not), with the pairs' title and units.
- **The doors** (A, D): a save takes a passed carry-over off the draft though the screen sends it back (one CHOOSE row), a reset takes it
  off, a submission takes it off as the save does, a dropped carry-over stays dropped through a save (no history row); the office's drop
  names the pass, the student may drop it, never an owed one; a carry-over not owed and never passed is refused with who takes it off,
  and one passed at this sitting is examination history.
- **The review** (A) lists, and never acts on, an imported 5 + 5, an imported 39, a pass overwritten by a re-import, a retake published
  without the student, a pass under a same-titled code not linked, and a later F on a course already passed (a GST one too).
- **The reconciliation** (B, D): the preview lists the stored carry-overs a pass cleared (to drop, or kept as history where a mark is
  recorded), one not owed and not passed (for review) and a Summer course passed since (the Summer desk's); prepared by one officer and
  applied by a second, each row re-checked, the entry DROPPED and never deleted, with one history row; applied again, nothing changes;
  another programme's student untouched. Block D: a carry-over sat while owed and passed later, or failed twice then passed, reads
  `PASSED_LATER` and is never listed to drop; a stale one on a closed semester is kept (a scope holding only it has nothing to drop); a
  second-semester carry-over awaited and passed at the Summer is kept; a batch prepared while the semester was open and applied after
  it closed skips the row; Summer courses read `SUMMER` with their words, a later Summer payment changes nothing.
- **Its offices and guards** (B): the Director of ICT reads but does not prepare, a Head of Department does not read, the review needs a
  scope, nothing to drop is refused, a second batch of the same entries waits, the preparer does not apply, the history, the rows and an
  applied batch are not changed, a cancel needs a reason and a cancelled batch is not applied.
- **The queue** (D): an entry put back on an approved registration over a published pass queues the student (`ENTRY`), as does one
  inserted again with the mark on record; a draft's entry queues nobody; the sweep queues a draft holder once; one call drains several
  statements' rows of a student and counts one student.
- **The catalogue** (C): the rule's root stays inlinable (five plain SQL functions with no setting), the twenty-nine set-based V791
  functions run with `jit = off`, the ten queue triggers fire once a statement with a transition table, each of the twenty-six restated
  functions carries its V791 markers; the one-row lookups are planned as one row and the set readers as a few, the stale test keeps its
  own index lookups and the GST register reads it once an entry, and the queue function is plpgsql with a generic plan. The lock order
  (C3): the submission, the re-check and the apply hold the registration `FOR NO KEY UPDATE` before its entries (never `FOR UPDATE`);
  the apply waits for the re-check's lock first, drops only an entry still on the registration and says what became of one gone; a
  prepare takes its session's lock before it writes a batch.
- **The second review's fixes** (E), each on the made-up world with V789's transfer helpers: a transfer clearing a carry-over after
  the registration holding it was submitted reads cleared later by the transfer once that registration is approved with add and drop
  closed, or locked (never listed to drop, charging as sat, the office refusing it), and while add and drop is open reads not required,
  kept by the reconciliation, and the student drops it; a registration of the cut's period reads it not required, the reconciliation
  drops it and it charges nothing (E1). Every course of a Summer registration is the Summer desk's: the office's drop refuses a Summer
  carry-over passed since and one the Academic Office named, with or without an override, the student's drop the one the results
  placed, a later Summer payment changes nothing, and a First Semester carry-over passed since is still the office's to drop (E2). A
  carry-over sat while owed and passed in the next semester is not dropped by the office with or without an override, and one with a
  mark of the student's on its class is examination history, never "may be dropped" (E3). An apply meeting an entry dropped since it
  read its batch says the course is already dropped and writes one history row (E4). The fee note of a spillover semester's only
  course, a GST course passed before with the GST fee paid, names both fees, and the GST, spillover and session charge readers read
  the same before and after the apply (E5). A merge is named only on `merge_course`'s evidence and where a screen lists the pair; a
  title written differently is corrected first; a curriculum set on one code only, and a BSU- and a MOAU- code never linked, are the
  University's (E6). A retake with no sheet reads no result on the portal only once the student's own session has moved on: a CCE
  student and a student with a session of their own retaking in the University's closed session read pending (E7). Block D's
  properties grew with them: the stale spillover semester is registered by `fee_profiles_of` too and the card counts it (D5), the
  report's types, the readiness's course view and the issued sheet (D7), the history's held and exempted sittings (D11), and an approved
  registration read as things stand while its add and drop is open (D2).

**Deliberately broken copies.** The section was run against copies of the migration broken on purpose. In the first build: each
restatement reverted, alone where that still compiles and with the other edits of its function, and named breaks (the order test put
back in the root and in the owed pairs, the identity dropped, read one way or reading an unlinked twin, an unpublished pass read, a
pending retake read as failed, a purge on the absence of a result, the queue filled from any sheet or from nobody, an apply twice, by
the same officer, with no re-check or with the entry deleted, the offices widened, the history changed, the review's flags dropped);
every one was caught by at least one property but one equivalent change (`carryover_passed_now` without its owed test, which under Rule A
answers the same). After the review, 43 more, at least one for each fix (the sitting test, the Summer, the stale fee test, the
elective read, the report readers, the queue's entry triggers, its sweep and its students, the doors' words, the review's remedies,
the exemption and the re-verified retake readings, the first failure, the row estimates and the queue's plan), each caught by at
least one property. After the second review those 43 were made again against the final migration, with 37 more, at least one for
each of its fixes (the stale test without its own lookups and the GST register's join filter back, the owed pairs of the students
named, the many-registration reader's owed and mixed registrations, the sitting test put back to every approved registration, the
transfer's cleared-later reading and its stale test, V781's copy, the spillover card's count, the fee notes, the merge classes, the
Summer, sitting and marked guards of the drop doors, the submission's plain read, the lock order (a registration taken `FOR UPDATE`,
the apply's status guard, the prepare's session lock), the apply without the re-check's lock or with one reason for every entry gone,
the held and exempted history, the report's old *Type* filter, the readiness's stored type, the issued sheet's flag, the University's
calendar for an ended session): 80 of 80 caught, one of them (every same-title pair offered a merge) only once E6 gained a BSU-/MOAU-
pair. Two
earlier properties of `db/check.sql` (V666's history and V779's Summer candidates) encoded "a pass clears only a later F" and now read
the rule as V791 leaves it; V652's course registration report check now holds a declared carry-over, since the report no longer
counts a carry-over entry with no result behind it.

**Races**, each run on two real sessions with the first paused four seconds inside its transaction, on the final migration: a
student's save against the re-check (no deadlock; the save's one event, the re-check taking nothing off) and against the apply (the
apply's row skipped "the course is no longer on the registration"); two prepares of one session at once (the second told
`CRC_PENDING`, one batch); an office's submission against the re-check and against the apply (both submitted, one event, the apply's
row skipped); the re-check holding two students against an apply whose registrations sort the other way (the apply waits, then skips
both rows the re-check took off); a student's drop against the apply (the row skipped "the course is already dropped", no event). No
deadlock anywhere. On the first build both saves were killed by a deadlock and two batches were prepared; after the first review the
submission against the re-check and against the apply, and the re-check against the apply, still were.

**`PassedCarryOverIT`** (the API, a database with V791; green twice on one database): the cases above, and the reconciliation desk end to end: the preview of an
approved registration (a passed carry-over with no mark on its class `DROP_NOT_OWED`, one with a mark `KEEP_CLEARED`, one owed not
listed), the first and last failure and their CSV headings, the CSV, prepare by one officer, apply refused to the same officer
(`CRC_SAME_OFFICER`) and to the Director of ICT, applied by a second (the entry DROPPED and kept, an event written), a second apply
changing nothing; the dashboard's *Registered Carry-Overs* reading the registration's states once whatever join order the planner
picks; ICT Support's view of the registration, a declared carry-over passed since saying how it came (`added_as`), and both office
views saying which course is a Summer course, whose drop the office's rule refuses; a faculty office held to its faculty on the
approvals list and the registration's entries; the course registration report's three types; the sweep queuing a draft a result write
raced. `CarryOverOnceIT` and `TransferCarryOverClearanceIT` ask the carry-over report for a new reading,
`ExamAttendanceIT` reads the course registration report as V791 leaves it (its carry-over is one the student owes), and
`SpilloverSemesterRegistrationIT` reads the spillover panel's `notRequiredCourses`.
**`CarryOverReconciliationCsvTest`**: the CSV leaves the ids out, heads the columns in words (first and last failure), quotes its cells
and keeps a formula as text; the counts by action and review kind. **`StatementStoppedTest`**: a stopped preview asks the officer to
narrow it, and a figure still being worked out is answered 503 with when to ask again. **`FigureCacheTest`**: a request waits at most
its limit and the reading goes on and is kept; a slow figure never holds the shared pool; a refresh not ready in time is given the
figure kept. **`CarryOverReportScopeTest`**: every faculty office is given the one University reading kept to its faculty (one reading
for two faculties), a department reads its own and an office bound to nothing reads nothing. **`QueryEngineTest`**: *Carry-overs*
filtered, sorted, added up or exported needs the query narrowed, narrowed it is built, the stored count is free, the builder is told
which field is heavy. **`OfficeRegistrationRetryTest`**: the office's registration doors are run again on a passing clash.
**Frontend unit tests**: `lib/carry-state.test.ts` (every state's words, the counts, where a Drop is offered, the form's and the public
check's words, the history's status of a dropped or withdrawn carry-over), `lib/carry-reconcile.test.ts` (the desk's words and
remedies by merge class, its address and that it never reads the whole session by default, who may apply),
`lib/registration-entries.test.ts` (the approvals modal's read), `lib/support.test.ts` (ICT Support's Drop, none for a Summer course,
the Student edit page's rule words), `lib/course-registration-report.test.ts` (the three types), `lib/exam-readiness.test.ts` (the
course view's words), `lib/spillover.test.ts` (a course no longer required), `lib/dbops.test.ts` (the narrowed query),
`lib/full-record.test.ts` (the export's *Now*), `lib/transfer-clearance.test.ts` (a locked registration promises no door; the note
tells the student to drop only what the panel offers to drop) and `lib/carry-over.test.ts` (the picker's count and its no-result
heading; held and exempted sittings; a pass before a later fail).
