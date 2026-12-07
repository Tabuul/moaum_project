# GST & EPS owed only for a course the student must take (V366)

The brief: *"A student should never see a GST or EPS fee simply because they are a student."* The fee must follow
the student's actual GST/EPS course requirement for the session — the programme's own offerings at their level, a
carryover — and be enforced at the backend, not by hiding a card. This note is the implementation report the brief
asked for.

## 1. Root cause

`finance.gst_required` (V314) asked one question: *does the student's programme list any course of kind GST at
their current level?* It never asked whether that course runs in the session (`catalogue.offering`), whether the
student has already passed it, or whether they carry one over. Everything else read that answer:

| Symptom | Why |
|---|---|
| A student whose curriculum lists a GST/EPS course at their level owed the fee in a session that does not run it, or after passing it | the curriculum binding alone made them "required" |
| A 300/400-level student carrying GST 101 over read **NOT REQUIRED** on the dashboard, yet registration demanded the fee | the dashboard read `gst_required` (no GST at 300); the gate on the carryover entry did not ask `gst_required` at all |
| With the whole-registration rule on, misjudged students were held on **every** course | production has had `finance.gst_setting.required_for_all = true` since 6 Oct 2026 (set by the Bursar) |
| Any student could open a GST fee reference for themselves | `finance.new_gst_reference` never asked whether the fee was owed |
| The GST and EPS dashboards counted the same "required" students | one flag for both offices; the EPS desk counted GST-only students as its own |

There is no GST/EPS line in the school-fee schedule (`finance.fee_schedule`) on Railway, so the school-fee position
was not part of the problem.

## 2. Reused, not rebuilt

Course catalogue and course offering (`catalogue.course`, `catalogue.course_offer`, `catalogue.offering`,
`catalogue.bind_offer`/`unbind_offer` with history), the registration engine (`registration.student_menu`,
`student_choose`, `student_add`, `student_submit`, `registration.carryovers_at`'s rule, `is_elective_for`), result
resolution (`assessment.course_final`, `assessment.latest_scores`), the GST fee and rule (`finance.gst_fee`,
`finance.gst_fee_for`, `finance.gst_setting`), the ledger (`finance.payment_reference`, refunds), the CBT engine
(`assessment.cbt_eligibility` → `registration.gst_gate`), the support desk (`SupportAccess`, `finance.entitlement_state`),
the audit spine and RBAC. No new table; no second fee, payment, registration or result engine.

## 3. Database changes (V366)

| Object | Change |
|---|---|
| `finance.gst_eps_rows(session, student)` | **new** — the engine: the GST-kind courses that concern each student in a session, with source, whether owed, status. One student, or the whole register when none is named. |
| `finance.gst_eps_reason(...)` | **new** — the reason code. |
| `finance.gst_eps_eligibility(student, session)` | **new** — one student's GST and EPS requirement, reasons, courses owed, carryovers, completed. |
| `finance.gst_eps_explain(student, session)` | **new** — "why is this student paying GST/EPS?" as JSON. |
| `finance.gst_required` | restated on the engine (signature unchanged, so `assessment.cbt_candidates` follows). |
| `finance.gst_entitlement` | `required` from the engine; new state `EXEMPT` (₦0 stated); `NOT_REQUIRED` before `NOT_STATED`; new columns `gst_required`, `eps_required`, `reason`, `gst_reason`, `eps_reason`, `review`. |
| `finance.new_gst_reference` | refuses `GST_NOT_REQUIRED`; `GST_EXEMPT` for a ₦0 fee. |
| `registration.gst_gate` | holds only a student the fee is owed by; the whole-registration rule never holds anyone else. |
| `registration.student_menu` | a GST-kind course of the programme at the level that the student already passed in an earlier session is not offered again. |
| `finance.gst_population` | rebuilt on the engine (one pass over the register): per-office requirement, reason, carryover, completed, courses owed, `review`; semester narrows "owed" to the courses run in it. |
| `finance.entitlement_state` | carries `gstRequired`, `epsRequired`, `gstFeeRequired`, `gstReason`, `gstReview` for the support desk. |

Identifiers stay UUIDs; nothing is stored, so there is no cache to invalidate: a change of programme, level,
offering, registration, result or payment is read the next time anything asks.

## 4. The eligibility algorithm

For each undergraduate in good standing (status ADMITTED, ACTIVE or PROBATION; programme category UNDER GRADUATE):

1. **Level in the session** — the current level for the current and later sessions (as the registration menu reads
   it); the level they registered at for an earlier session; never guessed.
2. **COURSE_OFFERING** — each GST-kind course `catalogue.course_offer` binds to the programme at that level (track
   and curriculum version as the menu reads them, course not ENDED).
3. **CARRYOVER** — each GST-kind course failed before the session (published, graded, 0 points), not passed since,
   and not an elective to the programme — the rule of `registration.carryovers_at`, whatever the student's level now.
4. **REGISTERED** — each GST-kind course on the student's registration for the session (not dropped).
5. Results are resolved exactly as `assessment.course_final` resolves them (a published special or re-sit the
   student sat over the main sitting), read set-based: each sheet's scores once.
6. A course is **owed this session** when it is on the registration, or it runs in the session
   (`catalogue.offering`) and is a carryover or a programme course not already passed.
7. **GST required** = some GST course owed; **EPS required** = some EPS course owed; the **GST fee is owed** when GST
   is required, or EPS is required and the GST payment covers EPS (`finance.gst_setting.covers_eps`). There is no EPS
   fee, as before.

Since V366: the student's own session is the one the level is read from (V733: a College-run programme's student may stand in
a session of their own; V805: a CCE student stands in the Centre's session, `policy.route_session('CCE')`, or the later session
they entered in, as the portal stands them, and is read at their level there alone — any other session at the level of their
registration in it, and a later session they have not registered in owes nothing, not even a carry-over); a course *runs* for a student when it runs on
their stream — the full-time classes for a full-time student, the Centre's classes for a CCE student (V380 had left CCE
students out; V805 brings them in: docs/cce.md section P); and a spillover student owes nothing for the programme's courses (V711).

Reason codes (per office): `…_REQUIRED_COURSE_OFFERING`, `…_REQUIRED_CARRYOVER`, `…_REQUIRED_REGISTERED`,
`…_ALREADY_COMPLETED`, `…_COURSE_NOT_OFFERED`, `…_NOT_APPLICABLE`; and `PROGRAMME_NOT_ELIGIBLE`,
`STUDENT_NOT_ACTIVE`, `EPS_NOT_COVERED_BY_GST_FEE`. Course status: OUTSTANDING, REGISTERED, COMPLETED, FAILED,
ALREADY_PASSED, NOT_OFFERED.

## 5. GST, EPS and carryovers

- **GST** follows the offerings: normally 100 and 200 level because that is where programmes bind GST courses; a 300+
  student owes GST only through a carryover or a binding at that level. No level is hard-coded.
- **EPS** follows its own bindings: a 300-level EPS course offered to selected programmes is owed by those programmes'
  300-level students alone. One canonical course, many bindings — no duplicate courses.
- **Carryovers** override the level: a 300- or 400-level student who failed GST 101 owes it (and the fee) in any
  session that runs it, until it is passed; once passed it is never owed again and the menu stops offering it.
- **Programme change** — read live from `people.student`, so the approved programme is the one used at once.

## 6. Payment entitlement

- **Not required** → state `NOT_REQUIRED`; no reference can be opened; no outstanding balance; no gate.
- **Required, ₦0 stated** → `EXEMPT`; nothing to pay; courses register.
- **Required, unpaid** → `NOT_PAID`/`PENDING`; the gate holds the GST/EPS courses (and the whole registration where the
  Bursar's rule says so).
- **Paid though not required** (programme changed, a passed course, a payment made before V366) → stays `PAID`,
  flagged `review` (only in a session this portal runs GST/EPS in). Nothing is deleted, nothing refunded here; the
  Bursary decides through the existing refund workflow.

## 7. Registration, CBT, results

- `registration.gst_gate` is the one gate, raised by `student_choose`, `student_add`, `student_submit` and the ICT
  Support add checks — so no path around the API registers an unpaid student, and no student is held who owes nothing.
- The menu offers GST/EPS courses only through the programme's bindings at the level, carryovers and deferrals, and no
  longer offers a GST/EPS course already passed.
- CBT eligibility for a GST/EPS examination is unchanged in shape: registered on the offering (which only an applicable
  student can be) and the gate open. The candidate list is the offering's registrations.
- Results stay on the one pipeline; only registered students have sheets.

## 8. Screens

- **Student dashboard** — the GST & EPS card appears only when a course requires the fee (or a payment stands); it says
  which courses ("GST 101 (carryover)"); never a ₦0 card.
- **Student GST & EPS page** — why the fee is owed or not, each course with its source (programme course / carryover with
  the failed grade, "re-register") and status; a payment no course requires says the Bursary reviews it.
- **GST/EPS office dashboards** — eligible, paid, unpaid, registered, not registered, carryover, completed, not
  applicable (never counted unpaid), revenue and outstanding; per office.
- **GST/EPS students list** — filter by Required / Carryover / Completed / Not applicable / Paid, not required; a
  requirement column with the reason; **View eligibility** opens the whole answer.
- **GST/EPS courses** — where each course is offered (faculty, department, programme, level, basis, since), GST
  bindings at 300+ marked for checking, ended bindings with their reason; taking a programme off a course goes through
  `catalogue.unbind_offer` (refused while a student of it is registered on it this session; kept on the history).
- **Bursary (Fee Setup)** — the standing: applicable, paid, owing, not applicable, paid-not-required with the list.
- **ICT Support / CPO** — the payment tab shows the same eligibility answer, read only. The desk cannot mark a fee paid
  or create an obligation; payments stay with the Bursary, bindings with the Academic and GST/EPS offices.

## 9. RBAC and audit

- `/api/v1/me/gst` and `/api/v1/me/gst/reference` read the student from the token alone (no id in the path); a student
  cannot read another's answer or open a reference they do not owe (`GST_NOT_REQUIRED`).
- The office explanation `GET /api/v1/gst/{office}/students/{id}` and `GET /api/v1/gst/fee/review` are for the GST/EPS
  offices, Bursary, Registry, Academic, Records, ICT and the University's officers; the GST office reads its own desk
  only, as before. The support desk reads it through `SupportAccess` (`VIEW_PAYMENTS`).
- Changes to bindings now go through `catalogue.bind_offer`/`unbind_offer`, audited and kept on
  `catalogue.course_offer_history`; the fee and the rule stay Bursar-only and audited (V314).
- No eligibility override was added: the University's governance has not asked for one, and a missing course is fixed
  where it belongs — the binding (Academic / GST office) or the registration (ICT Support override, V346).

## 10. Tests

- `db/check.sql` property 210 — the brief's cases 1–15 at the database: 100/200 level owed; 300/400 level with nothing
  owed; GST carryover at 300; both passed at 400; repeating 100 level with GST passed (not owed, not on the menu); EPS at
  300 for programme A only; EPS carryover at 400; programme change B→A recalculated; a payment no course requires kept,
  flagged, no refund; no reference and no gate for a student who owes nothing, even under the whole-registration rule;
  the EPS student held then freed by the one GST payment; covers_eps off; the offices' population equal to the
  per-student answer for every case; semester 2 narrowing. 210 of 210 properties hold.
- `GstEligibilityIT` (API): not-applicable student — NOT_REQUIRED, reference refused, ordinary course registered under
  the whole-registration rule, no GST on the form; carryover at 300 — owed with its reason, on the form as a carryover,
  reference opens, the office and the support desk read the same answer; EPS at 300 for one programme only; the office
  counts not applicable and never unpaid; Bursary standing; a student cannot read the office's door.
- Existing suites green on V366: GstEpsIT, LegacyGstIT, CbtEngineIT, CbtExamIT, QuestionImportIT, JupebCbtIT,
  SupportStudentsIT, SupportResolutionIT, DefermentIT, PortalWindowsIT, ResultPipelineIT, ResultsIT,
  AdmissionLifecycleIT, AllocationImportIT, ModularityTests; StudentPortalIT and FinancialAnalyticsIT pass on their own
  (together in one database they collide on each other's fixture rows, not on V366).
- Frontend: type check, lint, 84 unit tests; browser check of the student page (carryover / nothing owed), the
  dashboard, the student list's eligibility view, the course bindings, the Bursary standing and the support desk.

## 11. Production: what to check, and the reconciliation

Nothing stored changes, so there is no data migration: the requirement is computed live, payments and registrations
stay as they are. What Railway showed on 8 Oct 2026 (read before V366):

- GST fee 2025/2026: ₦4,000 (one live rule); none stated for 2026/2027.
- `required_for_gst_eps = true`, **`required_for_all = true`**, `covers_eps = true`.
- GST-kind courses — GST office: 19 at 100, 8 at 200, **2 at 300, 1 at 400**; EPS office: 3 at 200, 4 at 300, 1 at 400.
- Programme bindings — GST at 300: **36 programmes**; GST at 400: 6; EPS at 300: 61 programmes; EPS at 400: 5; an EPS
  course bound at 100 level in 2 programmes.

**Before the deploy reaches students**, check that the session's GST/EPS courses are offered on the portal
(`catalogue.offering`). V366 requires the course to run in the session: if the GST office has not opened the
2025/2026 offerings, no student owes the GST fee for 2025/2026 until it does. The read-only queries:

```sql
-- 1. the GST/EPS offerings of each session (the requirement needs them)
SELECT o.session, c.general_office, o.semester, count(*) AS courses
  FROM catalogue.offering o JOIN catalogue.course c ON c.code = o.course_code AND c.kind = 'GST'
 GROUP BY 1, 2, 3 ORDER BY 1 DESC, 2, 3;

-- 2. the GST bindings at 300 level and above, to confirm each is intended (EPS at 300 is expected for selected programmes)
SELECT co.course_code, c.title, co.level, co.programme_code, p.name
  FROM catalogue.course_offer co
  JOIN catalogue.course c ON c.code = co.course_code AND c.kind = 'GST' AND c.general_office = 'GST'
  JOIN ref.programme p ON p.code = co.programme_code
 WHERE co.level >= 300 ORDER BY 1, 4;

-- after the deploy: who owes the fee now, by level, and who paid though nothing requires it
SELECT level, count(*) FILTER (WHERE required) AS owe, count(*) FILTER (WHERE NOT required) AS not_applicable,
       count(*) FILTER (WHERE gst_carryover OR eps_carryover) AS carryover, count(*) FILTER (WHERE review) AS paid_not_required
  FROM finance.gst_population('2025/2026', NULL) GROUP BY level ORDER BY level;

-- open GST references of students no course now requires: they lapse on their own expiry; nothing to delete
SELECT r.reference, r.student_id, r.amount, r.expires_at
  FROM finance.payment_reference r
 WHERE r.purpose LIKE 'GST fee %' AND r.confirmed_at IS NULL AND r.expires_at > now()
   AND NOT finance.gst_required(r.student_id, r.session);
```

The "paid, not required" list is also on the Bursary's Fee Setup page and at `GET /api/v1/gst/fee/review`.

## 12. V367 — refunds that count, the Bursary's decisions, the offices' own courses, the session's offerings

- **A refund that counts.** `finance.refund.reference` is the refund's own `RF-…` number; the payment it refunds is
  `source_reference`. Since V314 the GST entitlement, the population and the CBT candidate list matched a refund on the
  wrong column, so an approved GST refund never took the entitlement back. Payments now count net of the refunds
  approved or paid against them (`finance.gst_refunded`).
- **Paid, not required — decided.** The Bursary decides each such payment on Fee Setup: **Keep** (with a reason) or
  **Refund**, which proposes a refund against the payment through the refunds desk's maker–checker workflow
  (`finance.decide_gst_payment` → `finance.propose_refund`); a second officer approves it on Refunds & Credits. A
  decided payment leaves the review list; a rejected refund puts it back. Decisions: `finance.gst_payment_review`.
- **Only the office's own courses.** The course uploads mark a course of kind GST when a programme's structure gives it
  status G or a GST/EPS classification, and V314 filed every such course under the GST office by default. Departmental
  courses and EPS courses therefore sat on the GST office's dashboard, courses and CBT examinations, and from V366 in the
  GST fee. Now a course is the GST office's when its subject is a General Studies family (GST, GNS, GES), the EPS
  office's for an Entrepreneurship family (EPS, ENT) or an entrepreneurship title, and **no office's** otherwise: it
  stays with its department, owes no GST fee, and the examinations office examines it. Existing courses were
  reclassified by the rule (counts in the migration's notice; every change on the audit record), and their CBT
  examinations moved with them. The families are data (`catalogue.general_family`); on the courses page an office adds
  its families, takes a course its families miss, or gives a course back to its department as Core.
- **The session's offerings checked.** A course is owed only when it runs in the session, so the GST/EPS dashboards and
  courses pages name the office's courses bound to programmes but not opened for the session, with **Open them** (each in
  its own semester; refused for a closed session); the Bursary's standing names them too.
- **Gateways.** Finance → Gateways → *Test the gateways* asks each wired gateway about a reference that cannot exist
  (nothing charged, nothing written) and reads the answer: Ready, Key refused, Merchant unknown, Unexpected, No answer,
  Not wired. The pay buttons ask the same once: with no gateway wired they say how to pay at a bank instead.
- **Tests.** check.sql properties 211 (refund, review, offerings) and 212 (classification); GstEligibilityIT adds the
  classification, the open-all, the Bursary's decision and the gateway check at the API. FinancialAnalyticsIT moved to its
  own session (2081/2082) and cleans only its own rows, so it no longer collides with DefermentIT and StudentPortalIT.

## 13. V368 — uploads keep the classification, every move listed, old-portal refunds

- **A course upload no longer undoes V367.** A row classified EPS files a new or updated course under the EPS office
  (GST is still left to the code families). A course an office gave back to its department carries
  `catalogue.course.general_released_at`; a later upload's status G or GST classification leaves it Core, and a
  programme binding to it with basis GST is stored as Core. Taking the course again (claim) clears the mark.
- **Every move listed.** `catalogue.general_reclassification` keeps each move of a course between the GST office, the EPS
  office and its department: before and after, the cause (RULE = the V367 classification on deploy, CLAIM, RETURN,
  FAMILY, UPLOAD, EDIT), the reason, who and when. V367's moves were backfilled from the audit record; later ones are
  written by a trigger. On the GST/EPS courses page, *Courses moved to or from this office* lists the moves that touched
  the office, the unconfirmed first, with where each course stands now and **Confirm**, **This office's** (claim) or
  **Give back to its department** beside each. Confirming (`POST /api/v1/gst/{office}/reclassified/{id}/confirm`, the
  office itself) records who and when; nothing else changes.
- **Old-portal GST reconciliation.** `finance.legacy_gst_validate_one` and `finance.legacy_gst_resolve` matched a refund on
  the refund's own number, the same fault V367 fixed for the entitlement, so an old-portal payment from a student whose
  portal GST payment had been refunded came out DUPLICATE. They now match on `source_reference`; such a payment comes out
  MATCHED.
- **Tests.** check.sql property 213; GstEligibilityIT lists and confirms the moves (another office: 403 on the GST door,
  404 on its own).

## 14. V369 — courses passed by request, moves told, structure uploads previewed

- **By request.** A course the other office holds can no longer be taken with "This office's" (the claim refuses it:
  `GEN_OTHER_OFFICE`). The office that wants it asks, with a reason (`POST /api/v1/gst/{office}/courses/{code}/request`);
  the holding office accepts or declines on its courses page, and a decline says why
  (`POST /api/v1/gst/transfers/{id}/decide`). The Academic Office and the Super Administrator see the open requests on
  All Courses and may decide any. The office that asked may withdraw (`.../withdraw`). A request lapses when the course
  moves some other way first. An accepted request moves the course's CBT examinations with it. Requests are kept in
  `catalogue.general_transfer`.
- **Told.** A move an office makes to its own courses (its claim, its give-back, its family, an accepted request) is
  confirmed as it is made. A move someone else makes (an upload, the Academic Office giving a course back, an edit, a new
  course put on the office's desk) waits for the office. At commit, the office's holders get one email per transaction
  listing every course, which also shows on their notifications page. The GST/EPS dashboards show "Waiting on the
  courses page" with the moves to confirm and the requests to answer.
- **Previewed, and kept.** The programme structure upload (Upload or Create Courses) used to write each row's status
  over a course its department owns, so a structure marking an office's course C took it off the office's desk. It now
  leaves an office's course with the office (only the office gives a course back), and records its moves as an upload.
  Before loading, the page shows "GST and EPS: what loading this does", course by course: new to an office, to an office,
  marked general with no office, back to its department, kept with the office, kept with its department
  (`POST /api/v1/catalogue/import/placements`, `catalogue.structure_placements`, nothing written).
- **Tests.** check.sql property 214 (the preview matches the load, the upload keeps the office's course, one notice to
  the office, the request flow, a lapse, an own move confirmed); GstEligibilityIT covers the request flow at the API and
  the preview endpoint.

## 15. V370 — EPS in the structure upload, notices that reach, requests chased

- **EPS read whole.** The structure upload took a row's status by its first letter, so a status of EPS loaded the course
  as E, Elective. The status is now read whole: EPS (or a Classification column of EPS) makes the course general and
  files it with the EPS office when no office holds it yet; G, GST, or a Classification of GST is General Studies as
  before. An office's course stays the office's; the preview names a course the file says is EPS but the GST office
  holds.
- **Reached.** A notice to the GST, EPS or Academic Office goes by email to each holder with an email, and by a short
  text message (no course detail beyond the code) to each holder with only a phone. The GST/EPS dashboards name any
  holder with neither, or say that nobody holds the office (contact details are added on Users & Roles). Read-only check
  on any database:

  ```sql
  SELECT o AS office, r.name, r.email IS NOT NULL AS has_email, r.phone IS NOT NULL AS has_phone
    FROM unnest(ARRAY['GST', 'EPS', 'academic']) o CROSS JOIN LATERAL catalogue.general_office_reach(o) r
   ORDER BY 1, 2;
  ```

- **Chased.** Each morning at 07:40 (Lagos) a request between the offices that is still waiting is reminded once to the
  office that holds the course after the reminder days, and put to the Academic Office (both offices told) after the
  escalation days. A request is marked only when somebody was reached. The days (3 and 7 to begin with) are set by the
  Academic Office on All Courses (`GET/PUT /api/v1/gst/transfers/settings`); the requests list shows when each was
  reminded or sent on.
- **Tests.** check.sql property 215; GstEligibilityIT covers the setting, the chase and EPS in the preview.

## 16. V643 — a student shown a GST/EPS course pays the fee for it (23 October 2026)

The University reported a student refused with *"you are required to pay the GST fee of NGN 4000.00 for 2025/2026 before you
can register your courses"* who could not pay it. It asked that a student who sees a GST course on the registration page,
300 Level included, be able to pay.

**What went wrong.**
- Since V590 the registration menu lists the programme's courses at the student's level whatever the binding's track and the
  course's curriculum (the curricula are open).
- The engine (`finance.gst_eps_rows`) still owed a programme course only within the student's own curriculum. That was left
  on purpose: many programmes bind both curricula's GST courses at one level, and a student takes one set.
- So a student whose only GST/EPS course on the page was of the other curriculum owed nothing. GST & EPS said no payment was
  required, and the reference was refused (`GST_NOT_REQUIRED`).
- Saving that course beside others then failed with the message above. Once the course was on the registration being saved,
  the fee became owed (a course being taken counts), so the Bursary's *required for all registration* refused the next
  course. The save was undone, and the student was back to *no payment required*.
- On the live-shaped copy, 997 students saw a GST/EPS course and owed nothing: 984 at 400 Level (BMAS: GST 312, GST 412,
  ENT 412), 11 at 300 Level (BMAS: EPS 301, GST 312) and 2 at 100 Level.

**Now.** What is owed, course by course, is unchanged. Counting the menu's courses in the engine was tried and dropped: it
nearly doubled the engine's rows and its whole-register time (2.5 s to 24 s), and it listed both curricula's sets as owed.
- `finance.gst_payable_courses(student, session)` gives the GST/EPS courses the registration page shows the student. These
  are the programme's courses at the student's level (whatever the curriculum while the curricula are open), offered in the
  session in the student's stream and not already passed. It covers undergraduates in good standing (from V805 the CCE students too, on
  the Centre's classes: docs/cce.md section P).
- `finance.new_gst_reference` issues the fee to a student who owes it, or who is shown such a course.
- `finance.renew_reference` renews an expired GST reference on the same terms.
- `registration.gst_gate` holds such a course, not yet owed, until the fee is paid. The student is asked to pay at the course
  itself (*"before you can register GST courses"*); the save no longer fails on the course after it. Every other course
  registers as before.
- The API: `GET /api/v1/me/gst` adds `payable`, the courses shown.
- GST & EPS offers **PAY GST FEE** and names those courses ("held there until the fee is paid"), instead of "No GST or EPS
  payment is required". The dashboard's GST & EPS card shows for these students too (`lib/gst-payable.ts`).

A student who pays and registers the course then owes it as a course being taken, like every other student. One who pays and
never registers it stays on the Bursary's review of payments no course requires (V367). With the curricula kept apart again,
the course is not on the page: nothing is held and nothing is paid.

Tests: `check.sql` V643 (EXPECTED 469); `GstEligibilityIT.aGstCourseOfTheOtherCurriculumOnTheFormIsPaidForBeforeItRegisters`;
`lib/gst-payable.test.ts`.

## 17. V645 — a 400 Level student registers their courses whatever their GST history (23 October 2026)

**The report.** A 400 Level student (BSU/SC/MCB/22/64470, B.Sc. Microbiology, BMAS) was refused her second-semester courses:
*"you are required to pay the GST fee of NGN 4,000.00 for 2025/2026 before you can register your courses"*. The University's
word: *"ignore all GST course registration history and allow all 400 level students who doesn't register their GST in the past
to go ahead and register their courses"*.

**The cause.** She had never taken GST 111 (a 100-level course) and put it on her 2025/2026 first-semester registration. A
GST/EPS course being taken makes the session's GST fee owed (`REQUIRED_REGISTERED`), and the Bursary holds every course on the
fee (`finance.gst_setting.required_for_all`). So every departmental course of her final year was refused until the fee for
GST 111 was paid.

**Now.**
- `registration.gst_history_only(student, session)` is true when the student is at 400 Level and every GST/EPS course that
  makes the fee owed is of their history: a carry-over, or a course of an earlier level. None may be of their own level.
- `registration.gst_gate`: for such a student, the fee holds no course but a GST/EPS course. Their departmental courses
  register, and the registration submits, as if nothing were owed.

**Unchanged.**
- What is owed and paid: the GST desk, the fee, and the student's GST & EPS page.
- A GST/EPS course itself is held until the fee is paid, so the GST & EPS examination permit (V589, which reads the gate on
  each GST/EPS course) prints only once paid.
- A 400 Level student who owes for a GST/EPS course of their own level is held as before, and so is a student at any other
  level.

On the live-shaped copy, 62 unpaid 400 Level students were held for their GST history only and are no longer held; the reported
student's BIO 412 and MCB 402 open, while GST 111 and GST 412 still ask for the fee.

Tests: `check.sql` V645 (a 100-level GST course on a 400 Level student's registration: the core course open and the
registration submits, the GST course held; at 300 Level, or owing for a GST course of their own level, held as before).

## 18. V690 — a GST/EPS course added as a carry-over waits for the GST fee (28 October 2026)

The University's word, on a 400 Level student's approved registration carrying EPS 202 as "a carry-over you declared (no result on the
portal)" with the GST fee unpaid: "this student register EPS without paying GST fee … let the person pay for the GST fee, GST/EPS fee
is the same".

**The gap.** `registration.gst_gate` held a GST/EPS course until the fee was paid in two cases:
- when the fee was owed;
- not yet owed, when the course was one the registration page shows at the student's level (`finance.gst_payable_courses`, §16).

A GST/EPS course of an earlier level added through ADD CARRY-OVER (a declared carry-over, V611/V663) was neither, so it went
through. Only once it was registered did the fee become owed (REGISTERED).

**Now:**
- `finance.gst_carry_payable(student, session)` lists the GST/EPS courses a student may add as a carry-over: bound to their programme
  below their level (not below the entry level), of their track and curriculum, not passed, and not on the page's list.
- The gate holds each until the GST fee is paid.
- `new_gst_reference` and `renew_reference` accept such a student.
- The GST page offers the payment ("Adding a GST or EPS course as a carry-over? Pay the GST fee first"). The dashboard does not ask it
  of every such student.
- In ADD CARRY-OVER, a refused GST/EPS course comes with a link to pay.

**Already registered before this, unpaid.** The fee is owed (the registration makes it so), and the GST page asks for it. The
examination card and the GST & EPS permit wait for it. The registration page now names the course with the amount ("GST PAYMENT
REQUIRED"). Nothing is removed from a registration.

**Tests:**
- `check.sql` V690:
  - the gate holds the EPS carry-over and the add is refused with the amount;
  - a reference is issued and, paid, the course is added;
  - a direct-entry student who entered above it is not asked to pay;
  - a student who registered it before owes the fee.
- `GstDeclaredCarryOverIT`.
- `lib/gst-payable.test.ts` (`carryPayOffer`, `unpaidGstRegistered`).

## 19. V691 — the students registered without paying, listed and reminded; the carry-over flagged before it is ticked (28 October 2026)

After §18, the students who registered a GST/EPS course before it, without paying, owe the fee: the registration makes it owed. The GST
desk counted them on its dashboard ("registered without paying") but listed them nowhere, the Bursar's menu had no way to them, and
nothing told the students.

**The list.**
- `finance.gst_registered_unpaid(office, …)` is the one rule for the list and the dashboard figure: a GST course registered and owed,
  or an EPS course registered and owed while the GST fee covers EPS; the fee neither paid nor exempt.
- The GST office's list holds both, because one payment covers GST and EPS. The EPS office's list holds its own courses.
- On the GST and EPS students pages it is the list "Registered, GST fee unpaid" (`eligibility=UNPAID_REGISTERED`). It is also
  **GST Fee Unpaid** (`/gst/unpaid`, `t/gstunpaid`) in the GST office's and the Bursar's menus.
- Each student shows what they owe, and the list shows the total for every page. The Excel and PDF exports gain an Owed (₦) column.
- The dashboard's figure now uses the same rule, carries what it comes to (`registered_unpaid_owed`), and links to the list ("View
  and remind").

**The reminder.**
- **Send reminder** on the list sends the notice `GST_FEE_UNPAID_REGISTERED` (email, SMS and portal) to every student on it, up to
  5,000 per call. It names the courses on the registration, the session and the amount. API: `POST /api/v1/gst/{office}/students/remind`.
- `finance.gst_unpaid_remind` checks each student again before telling them:
  - still on the list;
  - no GST payment confirmed since the list was worked out;
  - a GST/EPS course still registered;
  - the fee stated.
- A student is told at most once a day: the notice's event key carries the Lagos date.
- Each student is answered: SENT, ALREADY_TODAY, NOT_UNPAID, NOT_REGISTERED, FEE_NOT_STATED, NOT_LISTED or NO_CONTACT.
- The GST office, the EPS office (its own list) and the Bursary send it. Anyone else is refused GST_REMIND_OFFICE.
- Each sending is written down in `finance.gst_unpaid_reminder`: the list, how many were asked for, told, already told that day and
  passed over, who sent it and when.

**The carry-over flagged before it is ticked.**
- In ADD CARRY-OVER, a GST/EPS course the GST fee holds (`registration.gst_gate`, as an add would be refused) comes marked `gst_held`
  with the fee to pay.
- The window says "GST fee first — ₦…" once, with PAY GST FEE, and marks each such course. The course cannot be ticked until the fee
  is paid; once paid, it is no longer marked.
- The server still refuses the add if the fee is unpaid (§18).
- `registration.gst_gate_many(student, session, courses)` is the gate over many courses at once. It reads the student's GST standing
  once, where asking the gate course by course read it again for each (about 1 s for 28 courses on a scratch database).
  `registration.gst_gate` is now that function over one course, so the rule lives in one place. On a scratch database the two
  agreed on every pair tried before the change: 2,814 student–course pairs, and 2,680 more with the whole registration held.

**Tests:**
- `check.sql` V691:
  - the GST office's list holds the EPS and the GST student, and the EPS office's holds the EPS student, with ₦4,000 owed;
  - the Registry is refused;
  - the Bursary's reminder tells the two unpaid students and passes over the payer and the student with nothing registered;
  - the same day again, one student is already told and the one who has paid since is passed over;
  - both sendings are written down;
  - the gate over many courses holds the GST and EPS carry-overs of a student with none registered, and not an unknown course.
- `GstUnpaidRegisteredIT`: the list for the GST office, the EPS office and the Bursary, the dashboard figure, 403 for the Registry
  and for the EPS office on the GST list, and the reminder sent once.
- `GstDeclaredCarryOverIT`: the EPS row flagged with the fee, and no longer flagged once paid.
- `lib/gst-unpaid.test.ts`, `lib/carry-over-gst.test.ts`.
