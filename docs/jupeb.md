# The JUPEB programme (V339, V341–V345, V347–V356)

The JUPEB module takes a candidate from application to admission, payment, studentship, subject registration, the
official JUPEB examination number and the published result. It uses the portal's existing services rather than new
copies of them.

| Who | Where | What they do |
|---|---|---|
| Applicant / student | `/jupeb/apply`, then `/jupeb/portal` | Apply, sign in, pay the application fee, complete the guided application (personal, O'Level, documents, programme and subject combination, review and submit), check the admission status, accept, pay school fees, register subjects, see attendance, the exam number and results, download documents, raise support tickets |
| JUPEB Office (office `jupeb`) | `/jupeb` and its menu | Review, return, decide eligibility, admit (one or in bulk after a preview), screening, classes, subjects and combinations (disable and reactivate what the University does not offer), course units, examination numbers, results, attendance (registers, instructors, minimum), settings, payments (read only) |
| Lecturer | Lecturer menu → JUPEB Attendance | Take attendance for the JUPEB subjects and classes the JUPEB Office assigned them, and nothing else |
| Bursary | `/finance/jupeb-fees`, `/jupeb/payments` | Set every JUPEB fee (application, status checking, acceptance, school fees); confirm a bank payment from the teller |
| Director of ICT | Portal Windows → Application Registration Control | Open, close, schedule and extend the **JUPEB application** window and the **JUPEB admission status checking** window |
| Super Administrator | the JUPEB group in its menu | Everything the JUPEB Office and the Bursar do |

## Implementation map

### Reused

| Concern | Existing piece | How JUPEB uses it |
|---|---|---|
| Sign-in | `/api/auth/sign-in` (one door), `TokenIssuer`, `platform.session` | `JUPEB/APP/YYYY/NNNNNN`, or the email — or, for a student uploaded from the old portal, its App No (`legacy_ref`), which is also their first password until they choose one (V718) — signs in at `/api/v1/jupeb/sign-in`. The token's office is `applicant` and its subject is the candidate's JUPEB application. |
| Payments | `PaymentsService` / `PaymentsRepository`: gateways, checkout, verify, webhooks, reconciler | `jupebReference`/`confirmJupeb` join the reference chain beside the PG one. Kinds `JUPEB_APPLICATION`, `JUPEB_STATUS_CHECKING`, `JUPEB_ACCEPTANCE`, `JUPEB_SCHOOL_FIRST/SECOND/FULL`. An entitlement is the confirmed reference itself, never a flag the page sets. |
| Windows | `policy.portal_window`, `window_state`, `window_act`, `ApplicationWindows` | Types `JUPEB_APPLICATION` and `JUPEB_ADMISSION_STATUS_CHECKING` (V342). Both are **closed until the Director first opens them**. |
| Files | `FileObjects` (private object store, or bytes in the database) | Documents are private. No URL is stored. They are streamed only to their owner, the JUPEB Office, or (the passport only) an instructor of a subject the student takes; uncached and sandboxed. `?format=jpeg` converts a PNG passport for the PDFs. |
| Notices | `platform.queue_notice` (email, SMS) | Every step tells the candidate — without revealing the admission decision before it may be read. |
| Audit | `audit.attach` and attribution | Every JUPEB and attendance table is on the spine, except the account and reset tokens (password hashes) and the document bytes. |
| Support | `helpdesk.submit/route`, `TicketNotifier` | Requester kind `JUPEB`, queue `JUPEB_SUPPORT` (office `jupeb`) and category `JUPEB`. |
| Documents | `PdfDocument` (letterhead, footer, passport slot) | `/jupeb/pdf/{doc}`: acknowledgement, summary, status slip, admission letter, acceptance letter, school fees invoice, receipts, registration slip, statement of result — each with the passport at the top right. |
| Exports | `brandedXlsx` | Every list exports with S/N first. |

### Kept apart, deliberately

- **A JUPEB candidate is not put on `people.student`.** The undergraduate register is tied to matriculation. A single
  record, `jupeb.application`, carries the person from applicant to student to result.
- **JUPEB subjects are not catalogue courses.** The Board examines JUPEB subjects; the units printed on the statement
  (BIO 001 …) are `jupeb.subject_unit`.
- **The O'Level is stored separately.** The undergraduate O'Level store is keyed on JAMB records.
- **Practice tests are the JUPEB module's own (V347).** The University's CBT engine (V322) is bound to `people.student`
  and the catalogue's course offerings, which a JUPEB candidate does not have; reusing it would mean putting candidates on
  the undergraduate register. `jupeb.practice_*` is a small engine of its own: never a result, never an examination.
- **Attendance is a new engine (schema `attendance`).** The University's register (`registration.attendance`) records
  only present/absent for undergraduate offerings. The engine is shaped by context (JUPEB now) for later reuse.

## Rules (all on the server)

- **Application.** Accepted only while the window is open. The short form asks for names, sex, date of birth, NIN,
  email, phone, password, and the programme: **Science or Non-Science** (V341 wrote Arts; V342 carried those over). The
  number `JUPEB/APP/<year>/<6 digits>` is permanent.
- **The guided application (V342, V678).** Six steps — the application fee, personal information, O'Level, documents,
  programme and subject combination, review and submit — judged by `jupeb.step_status`, field by field. Save & Continue
  saves the step and moves on only when it is complete; the candidate resumes at the first incomplete step.
- **The application fee first (V678, 27 October 2026).** Nothing of the application is taken until the fee is confirmed:
  the portal opens on the fee step and keeps the others locked, and the server refuses a step's save
  (`jupeb.require_fee_first`, `JUPEB_FEE_FIRST`) for a draft, or an application returned for correction, with no
  confirmed fee. A candidate who started before V678 without paying keeps what they entered and continues from it once the
  fee is confirmed. The password, profile, announcements and support stay open. A JUPEB (or postgraduate) candidate who
  reaches an `/applicant` address is sent to their own portal instead of "application account … not found".
- **O'Level sittings.** The candidate declares one or two sittings. Each sitting has its examination body, number and
  year; the same result is not entered twice; combined, five credits (A1–C6) with English and Mathematics. **Each sitting's
  result is its own document, and both are required.**
- **A result awaited (AR, V803).** A subject sat whose result is not yet released is entered with the grade AR. An awaited
  subject counts toward the requirement provisionally: five credits including English and Mathematics, at no more than two
  sittings, counting the subjects awaited (and not a credit at the other sitting), meets it **provisionally**
  (`jupeb.olevel_check`: `awaiting`, `awaiting_subjects`, `provisional`; a fail not awaited still fails); the step says so and
  the application is submitted. A sitting whose every subject is awaited needs no result slip at submission
  (`jupeb.olevel_sitting_awaited`); a sitting with any grade released does. The JUPEB Office sees the O'Level as *Awaiting
  result (AR) in …* (amber) on the record and on the Applications list (column O'Level, filter *Result awaited*), and
  decides eligibility and admission as for anyone — nothing after submission reads the O'Level. The admission letter states
  the condition while the admission stands on the awaited result, and once a result on record falls short it says so rather
  than printing a plain offer. English and Mathematics are one subject each however a sitting spells them ("English",
  "General Mathematics"), so an awaited subject is never counted beside its own credit. Once released, the candidate supplies it on their
  portal (Overview → *Your O'Level result awaited*) at any stage after submission: the grade of each subject entered as AR,
  in its own sitting, body, number and year (`jupeb.supply_awaited_results`, `PUT /api/v1/jupeb/me/olevel/awaited`;
  `JUPEB_OLEVEL_NOT_AWAITED` for a grade already released; `JUPEB_OLEVEL_GRADE`, `_TWICE`, `_NONE`,
  `JUPEB_OLEVEL_ON_THE_FORM` for a draft or returned application, which edits its O'Level step; the candidate confirms they
  checked each grade against the result before saving), written on the record as `OLEVEL_RESULT_SUPPLIED`; then the
  sitting's result slip on the Documents tab — open for a sitting on record with none on file (`jupeb.awaited_result_upload_open`;
  `OLEVEL_RESULT_UPLOADED`), and, for a sitting whose slip was on file at submission (some grades released, showing AR), asked
  again: that slip is set to *Replacement required* as the grades are supplied — which the JUPEB Office verifies as any
  document. A grade entered wrongly is corrected by the JUPEB Office on the record (O'Level panel → *Correct a grade…*:
  `jupeb.correct_olevel_grade`, `POST /api/v1/jupeb/office/applications/{id}/olevel/correct`, the JUPEB Office only, a reason
  required, the candidate told, `OLEVEL_CORRECTED`; AR again sends the subject back to the candidate to supply). A result
  released below the requirement reads *does not meet it* (red) for the JUPEB Office; nothing is decided on its own.
- **Programme and subject combination.** The candidate chooses Science or Non-Science and one **offered** combination
  of it (Science: the Science and Engineering areas; Non-Science: every other; no area suits both). The application is
  complete only with one while any is offered for the programme. The student registers it — or another offered one
  of the programme — after activation, and only its three subjects.
- **What is offered.** The Board's 46 combinations (SC-001 to SC-046, 2026) and their 17 subjects are seeded. A
  combination is offered while it and its three subjects are active. The JUPEB Office disables a subject or a combination
  the University does not offer and reactivates it later, singly or several at once, with an optional reason kept on the
  audit spine (`POST /office/{subjects|combinations}/offered`, `jupeb.set_offered`). Nothing is deleted. A candidate
  holding a combination that stops being offered, before registering, is told to choose another; registered subjects
  are kept.
- **Submission** needs every step complete, including the application fee.
- **Decisions.** Eligibility needs a reason when the answer is no; a return needs what to correct; admission is
  Admitted, Not admitted or Pending; bulk admission previews every row first. An admission that is accepted or has a
  school fee paid is not withdrawn (`JUPEB_ADMISSION_PAID`).
- **Admission status checking (V342).** Closed until the Director of ICT opens it. A submitted applicant whose fee is
  confirmed pays the status checking fee (the Bursary's, ₦1,000 by default) **once** while it is open, then reads the
  status as often as they like: ADMITTED, NOT ADMITTED, PENDING, PROCESSING or REQUIRES REVIEW. Until then the
  candidate's record masks the decision (state shows as under review; letters and fees are not issued).
- **Acceptance (V342).** An applicant whose checked status is ADMITTED pays the acceptance fee (₦15,000 by default). The
  acceptance letter is issued only on its confirmed reference; school fees open only after it.
- **Fees (the Bursary's).** Application ₦15,000; status checking ₦1,000; acceptance ₦15,000; school fee by programme
  (Science pays the Science fee, Non-Science the other) and indigene status (Benue by default): ₦180,000, ₦195,000,
  ₦200,000, ₦215,000; 70% then 30%; frozen on the candidate when first charged. The JUPEB Office sees the amounts and
  cannot change them. A payment reference carries the session's year (`MOAUM-JUPEBAPP-2026-000001`, V342): the count
  restarts each session, and V339's form (`MOAUM-JUPEBAPP-000001`) would collide with the next session's.
- **Activation.** A candidate becomes a student when the Bursary's threshold is met; where screening is required,
  school fees open only after the candidate is cleared.
- **Examination numbers.** Imported by application number, never by name alone; a surname that disagrees is held for
  review; one invalid row stops the commit; a number already held changes only with a reason.
- **Results and the statement of result.** Grades A–F (5 … 0), with X (absent), Q (cancelled) and W (withheld) at 0.
  The grade point is out of 3 × 5 + 1 = 16: one point is added when all three subjects are passed (A–E). The statement
  follows the Board's sample: name (surname first), examination number, examination month and year (a JUPEB setting),
  "<year> JUPEB EXAM (A-Level Equivalent)", subject / grade letter / grade point, Grade Point = n/16, the key, the
  alteration warning, the authorised signature, and a note of each subject's course units. Candidates see results only
  after publication.
- **Attendance (V342).** A register is a subject (and class) on a day, for a session and semester; its class list is
  the active students registered for the subject (in the class). Marks are PRESENT, ABSENT, LATE or EXCUSED with a time
  and remark; mark all present; one save. A saved mark is corrected only with a reason (`attendance.mark_change`); a
  locked register only by the JUPEB Office, whose unlock needs a reason. A lecturer sees only what they are assigned
  (`attendance.instructor`), checked on every call. The rate is (present + late) ÷ (classes − excused). A minimum
  percentage is the JUPEB Office's setting; **while none is set, nobody is judged.** Students see their own attendance
  only.
- **Students registered on the old portal (V345).** JUPEB → Old-Portal Students (or the button on Applications) reads the
  old portal's export (App No, First/Middle Name, Surname, Sex, LGA, Phone No, State, Date of Birth, NIN, Email; Programme
  and Combination when present). Every row is judged first and nothing is written on the preview: App No, names and a valid,
  unused email are required (a row to correct is skipped and exported for correction); an unreadable phone, NIN, sex or
  date is left blank and said; a student already on the portal is skipped, so the same file can be uploaded again. Dates are
  read day/month/year unless the office says otherwise (upload the file as the old portal gave it: Excel may turn 9/1/2004
  into 1 September). The session is chosen from every session of the University's calendar up to JUPEB's current one
  (none cancelled or merged), with any session already holding JUPEB records: a past session such as 2025/2026 is offered
  though nothing is in it yet (25 Oct 2026; the list had held only the sessions with records and the current one).
  An App No that a preliminary applicant brought from the old portal signs in with is INVALID (V755), in the preview and at
  the upload: one number never opens two accounts. The rest of the file imports.
  Each student becomes an active JUPEB student of the session chosen, with the old App No as the
  application number and username, marked as from the old portal; a **temporary password** is generated for each, shown to
  the office once in a downloadable login sheet (never stored readable, never emailed), and must be changed at first sign-in;
  since V718 the **application number itself is the first password** of a student who has not yet chosen one (compared at the
  door — `jupeb.first_password_opens` — never hashed into the account; a temporary password from ICT Support's desk (or the JUPEB Office's) takes
  precedence once issued: the number typed against an account that holds one is told so — `AUTH_TEMP_PASSWORD_ISSUED`, or
  `AUTH_TEMP_PASSWORD_SPENT` once it has lapsed or been used — and is no failure counted; and the reset link, like the change of
  password, refuses the number as the chosen one, `JUPEB_PASSWORD_IS_NUMBER`), and the one sign-in page tries the JUPEB door
  for an old-portal-shaped number such as S007202609174486 after the staff and postgraduate doors — and, when no door opens,
  answers with the refusal of the door that knows the account (locked, a temporary password) rather than the staff door's;
  each student can also be emailed a seven-day link to set their own password. Nothing else is announced while the records
  are written; no fee reminder reaches them (V347). Their programme is set by the combination they register.
- **What the old portal's students pay here (V803).** The upload makes each student a STUDENT and writes no payment; the old
  portal took neither the admission status checking fee nor the acceptance fee from them. While such a student is in study
  (not COMPLETED) both are owed: the checking fee is payable on the Admission tab whatever the session's checking window
  (the window is the new applicants'), and their admission status, status slip and admission letter open once it is paid
  (`jupeb.status_checking`); the acceptance fee follows it, then the acceptance letter, as for every applicant; school fees
  follow both (`JUPEB_OLD_PORTAL_FEES_FIRST`). They stay students throughout — classes, subjects and attendance go on; the
  examination clearance reads the school fee as before. A school fee is frozen on the record the first time it is charged, so
  none is charged until the programme can be told (`JUPEB_PROGRAMME_FIRST`): a student whose programme the upload did not
  carry registers the subject combination first, which sets it (a combination naming no area sets none, and the fee is then
  charged as before V803 rather than held for good). What holds a school fee back is one rule, `jupeb.school_fee_hold`
  (`OLD_PORTAL_FEES`, `PROGRAMME`), which the API gives the pages as `school_fee_hold` with `fee_category_open`. Their
  Payments tab shows the summary (checking and acceptance *Unpaid*), the pay buttons, why a school fee waits, no school-fee
  amount — and no invoice — until the programme is on record, and a word that a fee already paid on the old portal is not
  paid again but put on the record (Old-Portal Payments). Their admission letter's steps are a student's: the acceptance fee,
  then the school fee (after the combination where the programme is not on record), with no screening clause. The Applications list shows their application fee as *Old portal*, *Owed* under Checked and
  Accepted, and the filter *From the old portal: still owing a fee here*; the export has *Still owes (old portal)*. A student
  whose checking fee the old portal's payments upload put on the record reads their status as before; one whose studies are
  completed is asked nothing. The reminders are as V347 left them — none while no old-portal payment of theirs is on the
  record — save that the school-fee reminder waits while the fee is held (`jupeb.due_reminders`), never asking for a fee the
  portal refuses; no reminder names the checking or acceptance fee.
- **A student uploaded from the old portal uploads their own passport photograph and documents (V814, 8 December 2026).** The
  old portal's upload (V345) brings no document, and the Office could put a passport on the record (the old-portal passports,
  matched by the App No) but the student could upload nothing — the upload door was open only to a draft or returned application,
  a document the Office asked to be replaced and the awaited O'Level slip (V803) — so the identity card, which carries the
  photograph, waited on the Office for every one of them. Now such a student (`legacy_source` set, not WITHDRAWN: a student, a
  completed one and a deferred one) uploads on the Documents page, as an applicant of this portal does: the passport photograph,
  the O'Level result of each sitting the record declares, the NIN slip, the birth certificate and the certificate of state of
  origin (PDF, JPEG or PNG, at most 5 MB, the passport an image). One rule, `jupeb.old_portal_upload_open(application, kind,
  sitting)`, decides it for the upload door and for the document list the page is built from (`old_portal_open` on each line):
  a file is taken while what is on file is not VERIFIED — nothing yet, an upload awaiting review, one under review, one rejected
  or one the Office asked to be replaced — and a VERIFIED document (the old-portal passports the Office loaded, which it holds
  as verified, included) is changed only after the Office asks for a replacement (`REPLACEMENT_REQUIRED`), as for every other
  applicant; the door answers `JUPEB_DOCUMENT_VERIFIED` otherwise, and locks the document's row before it reads the rule, so a
  verification made at the same instant is never undone by the upload after it. An upload is `UPLOADED` for the Office to verify
  on the record page as ever, and the record's timeline says it (`DOCUMENT_UPLOADED`). Because a student may replace what nobody has
  verified, an Office decision names the file it was made on (`seen`, the upload time the record showed; the page sends it): a
  decision made on a file since replaced is refused, `JUPEB_DOCUMENT_CHANGED`, the page shows the new file, and the officer decides
  again — a verification never lands on a file the officer did not see. Removing a document stays with the draft
  application. The student's overview and identity-card pages say what is still missing, the passport photograph first
  (`lib/jupeb-documents`), and the identity card's refusal for a missing photograph points them to the Documents page. Such a
  student is already a STUDENT, so no upload reaches the Office's *Awaiting review* count: the Applications list's *From the
  old portal* filter finds them instead — *Documents uploaded, to verify* (a document `UPLOADED` or `UNDER_REVIEW`) and *No
  passport photograph yet* (`owes=DOCUMENTS_TO_VERIFY`, `owes=NO_PASSPORT`). Nobody
  else changes: a student of this portal uploads as before and cannot after admission. **Left as it was:** such a student cannot
  enter the O'Level grades (the application's O'Level step is closed after submission), so an uploaded result slip is checked by
  the Office against the slip itself, and a second O'Level sitting is a line of the list only when the record declares two
  (or has two entered). `check.sql` V814 P1–P4; `JupebOldPortalDocumentsIT`; `jupeb-documents.test.ts`.
- **An upload filed under the wrong session (V659).** JUPEB → Old-Portal Students → *Uploaded into the wrong session* lists every
  old-portal upload with the sessions its students are now in. *Move…* asks for the session they belong to (one of the same list
  as the upload) and a reason, and *Check the students* judges each before anything is written: a student moves with the subjects
  registered and the payments of the session left (references and amounts unchanged), leaves that session's class (to be placed in
  one of the new session's) and has any paper stating the old session revoked, to be printed again; the move and its reason go on the
  student's timeline (`SESSION_MOVED`). A student who applied on this portal, is withdrawn, is registered with the Board, has
  results, CA scores or attendance in the old session, or whose login already has a record in the session asked stays where they
  are, and the page says why. `jupeb.move_old_portal_students`, `jupeb.old_portal_sessions`; `GET /office/old-portal-students/batches`,
  `POST /office/old-portal-students/move` (the JUPEB Office and the platform). Nothing is announced to the students.
- **The Director of ICT and the Database Operators too (V680, 27 October 2026).** The Old-Portal Students page — the upload with
  logins, the passport photographs and the move between sessions — and the Old-Portal Payments page are also in the Director of
  ICT's and the Database Operators' Academic menus (*JUPEB Old-Portal Students*, *JUPEB Old-Portal Payments*), the students' upload
  among the Database Operators' quick actions. A Database Operator works them only on a grant over the whole University
  (`SCOPE_UNIVERSITY` otherwise); `jupeb.move_old_portal_students` takes `ict` and `dbops` beside `jupeb`; the upload reads its
  sessions from `GET /office/old-portal-students/sessions`, not the JUPEB Office's dashboard; the students' names on the payments
  page open their applications for the JUPEB Office alone. The rest of the JUPEB desk stays the JUPEB Office's.
- **The list for examination numbers (V345).** JUPEB → Examination Numbers → *List for the Board*: the active students whose
  three subjects are registered (without a number, or everyone), downloadable in **Excel** (columns Application Number,
  Surname, …, JUPEB Examination Number — the very columns the examination-number upload reads, so the Board's returned list
  is uploaded as it is) and **PDF** (landscape, on the letterhead, with signature lines). Students not yet registered are
  counted, not listed.
- **The Board's result sheet (V403).** JUPEB → Examination Numbers → *The Board's result sheet*: the sheet as the Board
  sends it (S/N, JUPEB NUMBER, SURNAME, OTHER Names, then a column per subject in the Board's codes — ACC AGR BIO BUS CHM
  CRS ECN FRE GRY GOV HST IGB ISS LIT MAT MUS PHY VSA YOR — graded A–F, X, Q or W where the candidate sat). One upload
  gives each candidate the **JUPEB number**, the **combination and subjects the Board graded** and the **grades**
  (`jupeb.import_board_results`), previewed first, as every JUPEB import:
  - the candidate is found by the JUPEB number already on record, else by name — the surname and the other names as words,
    in any order — among the active and completed students; a name matching no one or more than one is held for review with
    the candidates it may be, and the office adds an *Application Number* column to those rows and uploads again;
  - the three graded subjects must be one of the Board's combinations; the Board's word stands: a registered subject the
    Board did not examine becomes the one it did (the registration re-pointed, never deleted; continuous assessment and
    attendance stay as history), and the column graded decides the option — CRS or ISS, IGB or YOR; a subject that already
    has a recorded result is not turned into another (held for review);
  - a candidate holding a different JUPEB number, or a different grade, is changed only with the row's *Reason*;
  - the grades stay unpublished until the office publishes them on Results; nothing is written while a row is invalid,
    and rows held for review are left as they are and listed on the batch (BOARD_RESULTS).
- **Documents viewed in a pop-up.** On the office's record and the candidate's own pages an uploaded document opens over the
  page (previous/next, rotate and actual size for photos, download, open in a new tab, and the office's Verify / Problem).
- **Acting on the attendance minimum (V344).** The JUPEB Office's policy (Attendance → Minimum attendance) has the minimum,
  an optional **warning band** (a student above the minimum by fewer than so many points is *close to the minimum*) and the
  **classes counted before a warning** (default 3, so one early absence is not a 0%). `attendance.jupeb_standing(session)` gives
  every student's rate per subject and semester against it. A student below the minimum sees it on their dashboard; the
  office sees it on the Standing tab (below / close / everyone, with export), on the record and as a dashboard tile; and the
  student is warned by email on the reminder **Attendance below the minimum** (its own start, spacing, cap and SMS; at most one
  reminder a day), or at once from the Standing tab. With no minimum set nobody is below it or warned. What a shortfall means
  for the examination is the University's decision; the portal only reports and warns.
- **Verifiable papers (V343).** The acknowledgement, admission status slip, admission and acceptance letters, registration
  slip, statement of result and receipts carry a QR and a code (`XXXX-XXXX-XXXX`, 60 random bits) issued by the server for
  the record as it stands (`jupeb.issue_paper`); the same paper printed again for an unchanged record keeps its code. The
  public page `/verify/jupeb/{code}` (and `/verify/jupeb` to type one) shows what the paper printed and whether the record
  still says it: **genuine and current**, **genuine but superseded** (a corrected grade, a changed combination, a withdrawn
  admission — the record now is shown), or **not genuine** (unknown, or revoked by the JUPEB Office with a reason). Only what
  the paper itself shows is disclosed — never the NIN, date of birth, email or phone. An unpublished statement carries no code.
- **Change requests after submission (V343).** The candidate (or the JUPEB Office at the desk) asks — never changes — to
  **withdraw**, **defer** an accepted, not yet activated admission to one of the next two sessions, **change the combination**
  (until the Board's examination number or a result exists; registered subjects follow the new combination), or **change the
  programme** (until a school fee is charged). A reason of at least ten characters; one request open at a time; the candidate
  may cancel it. The JUPEB Office approves (the change is judged again on the record as it then stands) or declines with a
  note the candidate reads. Withdrawal sets WITHDRAWN (record kept; refunds are the Bursary's own decision); deferment sets
  DEFERRED until the office resumes it in the later session, where the candidate is admitted again with what they paid.
  Every step is on the trail and emailed.
- **Reminders (V343).** Each morning at 10:00 (Africa/Lagos) the portal reminds a candidate with an unfinished step — the
  application fee unpaid, paid but not submitted (or a correction not resubmitted), no passport photograph, admission status
  not checked while checking is open, acceptance fee unpaid, school fee unpaid or a balance outstanding — at most one reminder a
  day, each kind on the JUPEB Office's rule (days after it began, every how many days, at most how many times, and SMS too or
  not). Application-step reminders only while the application window is open. Every reminder is logged; JUPEB settings show
  the rules, who is due now, and "send due reminders now".

- **ICT Support on JUPEB records (V347).** The same desk, capabilities and support ledger as the students' (V346). An agent
  reaches JUPEB records through a live posting on the JUPEB Support queue, a University-wide posting, or a posting on the JUPEB
  Office (`helpdesk.agent_reaches_jupeb`), and does only what those postings carry (`helpdesk.agent_jupeb_capabilities`; the
  Head of the desk, the Director of ICT, admin and super have all). An agent without that reach gets *not found*. The acts:
  read the record (the documents and fees only with their capabilities); correct the contact details with a reason; reset the
  password — the JUPEB portal's own one-hour link, or, on the candidate's own ticket only, a random 12-character temporary
  password (bcrypt, never recorded, shown once) that works for one sign-in within 24 hours and is changed at it (a second sign-in
  with it is refused `AUTH_TEMP_PASSWORD_SPENT`; the record says when a student uploaded from the old portal is still on the
  application number as the first password, V718, which a temporary password from the desk replaces for good); ask the gateway again about a JUPEB payment through `PaymentsService.verify`
  (never a payment created or marked paid); re-apply the activation a confirmed school fee earns (`jupeb.activate_if_due`);
  raise a ticket for the candidate; escalate to the JUPEB Office, the Bursary or the Director of ICT. Every act is a row of
  `helpdesk.support_action` with `jupeb_application_id` (and no `student_id`), on the ticket's timeline when there is one; the
  candidate is told. The ticket screen's "send password reset" is refused for a JUPEB ticket (`SUPPORT_JUPEB_RESET`): it is
  the University's own reset and must not reach another account through a shared email.
- **The JUPEB Office resets a candidate's portal password (7 December 2026, no migration).** The owner's "add jupeb password
  reset to jupeb office". The Office's menu has **Password Reset** (`/jupeb/passwords`): the officer finds the candidate in any
  session by the application number, the old portal's App No (however typed), the examination number, the email, the phone or
  the name (word by word, in any order, a middle name not in the way; three characters at least; the first 25 matches, the
  screen saying when there are more), sees how the password stands as the JUPEB door reads it (the candidate's
  own; the application number as an old-portal student's first password, V718; a temporary password standing, or used or
  lapsed; a lock), and resets it. The candidate's record carries the same as its **Portal password** panel. The two methods are
  ICT Support's, done by the same code (`JupebPasswords.sendLink` / `issueTemporary`, which ICT Support's door now calls too):
  a one-hour, single-use link emailed to the candidate in the Office's name (the password is untouched until the link is used,
  and no session ends), or a random 12-character temporary password shown once to the officer and never recorded, for one
  sign-in within 24 hours, changed at it — the candidate's present password stops working, the lock and failed attempts are
  cleared, every session of the account ends, and the candidate is told by email (and SMS) without the password. A reason
  (five characters at least) is required and goes on the candidate's timeline as `OFFICE_PASSWORD_RESET` under the officer
  ("Password reset by the JUPEB Office"; the candidate sees the timeline too, so the reason should say how their identity was
  confirmed and nothing private); the desk lists the Office's resets of the last 30 days. The Office needs no support ticket:
  the candidate is at the Office, and the temporary password is handed over there. One account can hold a candidate's
  applications of several sessions, so the reset is the account's (the screen says so). Reads are jupeb, super and admin;
  resets jupeb and super. There is no "back to the application number" method, as at ICT Support (V718's design). The JUPEB
  door's refusals about a temporary password (`AUTH_TEMP_PASSWORD_ISSUED`, `AUTH_TEMP_PASSWORD_SPENT`, and the remedy of
  `AUTH_BAD_CREDENTIALS`) name both desks that give one, the JUPEB Office or ICT Support, and send the candidate to either.
  Left to the University: the officer who issues a temporary password can sign in as the candidate with it — as an ICT
  Support agent can, and as the Bursary can with the default credential (docs/student-password-reset.md) — and a candidate's
  portal holds the bank account a refund is paid into; the timeline row, the candidate's email and SMS are the trace. Asking
  for the candidate's ticket or a second officer, or holding a refund account recorded soon after such a reset, is the
  University's decision.
- **Old-portal payments (V347).** The old JUPEB portal's payment export — App No, reference, purpose (or a semester column),
  amount, date, status — is judged row by row (a preview writes nothing), then each successful payment of a student found by
  the old App No (never by name) is posted once as a confirmed `jupeb.fee_reference` on the channel `Old portal`, with its old
  reference kept in `jupeb.legacy_payment` (unique). A failed or pending row, an unreadable amount or date, an unknown App No
  or a repeated reference (however written) is listed and never posted (V804: a status is a success only when one of the words —
  successful, paid, completed, confirmed, approved — stands alone however it is separated ("PAYMENT_SUCCESSFUL" is one), and
  never with a word that undoes it: "Unpaid", "Not paid", "Unsuccessful", "Unconfirmed", "Incomplete", "Pending confirmation",
  "Paid - Reversed", "Successful, refunded", "No payment" are not). A fee already paid (V804):
  - **on this portal** (the same fee, or a full school fee against an instalment, either way): the old payment is OWED_BACK —
    put on the record as money received, a confirmed `jupeb.fee_reference` of kind `PAID_TWICE` on the channel `Old portal`,
    which pays no fee (every reading of what a student has paid reads the six fee kinds by name), its `legacy_payment` saying the
    fee it duplicated and the payment that fee stands on (`outcome` OWED_BACK, `duplicates`). The whole old payment is owed back;
    the fee stays as the payments made here settle it (a balance still owed is paid here). The student is told, and gives the bank
    account on Payments (*Paid twice: owed back to you*; `jupeb.give_refund_account`, `PUT /api/v1/jupeb/me/refund-account`, the
    number checked against the bank list, locked while a refund to it awaits approval or payment, `JUPEB_REFUND_LOCKED`). The
    Bursary raises the refund on the Refunds page (*JUPEB payments made twice — owed back*; `jupeb.owed_back`,
    `jupeb.propose_owed_back_refund`, `GET /api/v1/jupeb/fees/owed-back`, `POST /api/v1/jupeb/fees/owed-back/{reference}/refund`,
    the Bursar or super only): never more than is still owed back on the payment (`JUPEB_REFUND_AMOUNT`), never to no account
    (`JUPEB_REFUND_DETAILS`), never of the payment a fee stands on (`JUPEB_OWED_BACK_REFERENCE`); a second officer approves it
    and it is marked paid as every refund, the student told (`REFUND_PAID`) and Internal Audit's Paid-out report naming the
    application. A payment owed back is never on a withdrawal's refund claim (`jupeb.refundable_payments`). A fee is owed back
    once: the pair is one debt, so the payment the fee stands on is not refunded at the general desk while its payment made
    twice is owed back and the student is in study (`finance.jupeb_refund_refusal`, `REFUND_JUPEB_STANDS_ON`, at the proposal
    and the approval; a withdrawn student's claim refunds it as before), what is raised on it counts against what is owed back,
    and every route raising a refund on one payment waits for the others. A reference drawn here and confirmed only after the old
    portal's payment of the same fee was put on the record (a teller confirmed, a late gateway notice) is likewise the payment made
    twice (`jupeb.confirm_fee`): owed back, the fee standing on the old payment.
  - **on another old-portal payment**, or **earlier in the same file**, or **already owed back** (a further payment of a fee
    made twice), or a payment of the same fee, amount and day already on the record under another reference, or a fee whose
    payment here already has a refund raised at the desk: REVIEW — check with the bank and the old portal; nothing is posted or
    refunded from the row.
  - A reference already on the record, written another way (its letters and digits the same), under any student, is EXISTS, as
    the same reference always was. The rows of one call are judged against one another (the screen sends 500 at a time and
    lists, after the upload, every row the upload itself held back), and the upload locks each student it posts to. "School fees" naming no instalment is the full fee
  only when the amount covers the student's school fee; otherwise it is listed for the office to say which. The amount is the
  old portal's receipt; the Bursary's fee settings are not changed. Once a student's old payments are on the record the daily
  fee reminders resume for what is still owed, and the student's Payments page shows the balance and the pay buttons. The
  second instalment is charged as the balance the Bursary's fee leaves owing (`jupeb.new_fee_reference`): for a first share
  paid here that is exactly the second share; for an old-portal instalment of another amount it is what remains, so no
  balance is ever left without a way to pay it (and none is charged once the fee is paid).
- **The student's own details (V347).** Phone, contact and permanent addresses, guardian and next of kin are the student's to
  update from My Profile (the phone is never blanked; each change on the trail as `CONTACT_UPDATED`). Name, sex, date of birth,
  NIN, nationality, state of origin and LGA are asked of the JUPEB Office as a `CORRECT_DETAILS` change request — each field
  with its present and corrected value — and applied only when the Office approves; a school fee already charged stays as it
  was charged.
- **Timetable (V347).** Weekly slots of a subject in a session and semester, for one class or every class; a class is never
  booked twice in the same hour (`JUPEB_SLOT_CLASH`; since V351 a room either — see below); the lecturer shown is the instructor assigned on Attendance. The student
  sees the slots of their own subjects and class, and prints them.
- **Practice tests (V347).** A test of one subject with a question bank uploaded from Excel or CSV (question, options A–E,
  answer, explanation — each row checked), opened only with questions. An attempt draws its questions at random, is timed and
  marked by the server (an attempt past its time is marked on the next read); the answer key and explanations reach the student
  only after submission and only where the test shows them; attempts are limited per student. Never a result.
- **Reports (V347).** For a session: applications by state, programme, combination, state of origin and class; confirmed fees by
  kind and month (old-portal payments counted apart) and the school-fee position; attendance and results by subject; practice.
  Each table in Excel and PDF. Read only — the Bursary's figures are not changed.

- **Documents kept (V348).** The file migration job's orphan sweep had removed every JUPEB document and passport from the
  bucket an hour after upload (the JUPEB table was not on its list and had no foreign key). The sweep now asks the catalogue
  for every `object_id` column, every such column references `platform.file_object`, and the eleven documents lost are in
  `jupeb.document_lost` and marked for re-upload; a submitted candidate replaces a document marked for replacement from
  Documents.
- **Announcements (V349).** The JUPEB Office publishes a notice to a session's candidates — everyone, those not yet admitted,
  the admitted, the active students, one class, one combination or one programme — after seeing how many it will reach. It
  shows on each reached candidate's dashboard at once (pinned first, until it expires), with an unread count in the side menu,
  and is emailed and texted (the title and a pointer to the portal) when the Office asks. A withdrawn application is reached by
  nothing. A notice is withdrawn with a reason, never deleted; an email or a text already sent is not called back.
- **Practice questions with formulas and images (V349).** Formulas are written between dollar signs (`$x^2$`, `$H_2O$`,
  `$\frac{1}{2}mv^2$`, `$\sqrt{b^2-4ac}$`, `$\alpha$`, `$\to$`, `$30^\circ$`) in the question, the options and the
  explanation, and drawn by the portal's own elements (`lib/mathtext.ts`, `MathText`) — never as HTML; the exports write them
  plainly (x², H₂O, 1/2mv²). A question may carry one PNG or JPEG of up to 1 MB, kept privately like the documents and shown to
  the office and to a student only inside an attempt that drew the question. The office types a question one at a time with
  a live preview, or uploads a bank as before. A question already answered is never rewritten: an edit makes a new version
  (taking the image along) and the attempts that used the old one keep it.
- **The identity card (V349).** An active student with a passport photograph on file has a card — the University's card design,
  marked JUPEB — whose QR carries a code issued like the other papers (`ID_CARD`) and verified at `/verify/jupeb/{code}`; the
  verification shows the name, the application number, the session, the programme and the combination, never the NIN, the date
  of birth or a contact. The examination number is printed but is not part of what the code states, so its arrival does not void
  a card. The student sees their card; the JUPEB Office issues and prints cards for a class or those chosen (true to size, front
  and back), and replaces a lost card — the old code is revoked with the reason and stops verifying.
- **Report charts (V349).** The Reports page opens on a Dashboard of charts: the session's applications by stage, the programmes,
  the largest combinations and states of origin, fees confirmed by month, the school-fee position, attendance and grades by
  subject, and the practice scores.

- **Refunds on withdrawal (V350).** A withdrawal that takes effect opens a refund claim (`jupeb.refund_claim`) in the Bursary's
  queue with every fee the candidate paid on the portal; the candidate gives the account (bank, name, ten-digit number) on
  Payments. The Bursary decides under its own rules, on the Refunds page: it raises a refund against one of the payments —
  `finance.propose_refund`, so it then waits for a second officer's approval and is marked paid, exactly like any other refund
  (`jupeb.refund_claim_refund` links them) — or declines the claim with a reason the candidate reads. No refund exceeds what was
  paid on a payment, counting the refunds already raised against it (a rule now for every refund, not only JUPEB's). The
  account number is whole only to the Bursary. The candidate is told when the claim opens, when it is declined and when a
  refund is paid — never the amount or the account. A reset of the operational data that clears the refunds clears the links.
  (V804: a payment made twice — on the old portal and here — is refunded on its own, not on a claim: see *Old-portal payments*.)
- **Practice results and advice (V350).** The JUPEB Office dashboard lists every student who practised — tests, attempts,
  average, best, the last attempt and each subject's average — weakest first, with the Office's own "only below N%" filter and
  when each was last advised; each student's record shows their attempts. "Advise" sends a notice to that one student
  (announcement audience `STUDENT`), on their dashboard and, when asked, by email and text, with the advice written first from
  their results and edited by the Office.
- **The day book (V350)** names the JUPEB admission status checking and acceptance fees (they read as school fees before).
- **The JUPEB programme's own current session (V351).** The JUPEB session used to follow the University's current academic
  session. The JUPEB programme runs to its own calendar, so the JUPEB Office names its current session on Settings
  (`jupeb.setting.current_session`, on the default row): new applications are filed under it (so its application and
  status-checking windows and its fees apply to them) and every JUPEB screen opens on it (`policy.application_session('JUPEB…')`, hence `jupeb.current_session()`); cleared, the
  University's applies again. The University's own current session is never changed by it. Set to **2026/2027** by V351, as the
  JUPEB Office asked. Changing it later moves no one: an application stays in the session it was filed under.
- **The intake made under 2025/2026, re-filed (V352).** Until V351 the JUPEB session was the University's 2025/2026, so the
  JUPEB windows the Director of ICT opened in October 2026 and the applications made on the portal since were filed under
  2025/2026 while the programme running is 2026/2027. V352 re-filed them under 2026/2027, as the JUPEB Office asked: the JUPEB
  application and admission-status-checking windows with their history and the Director's dates (the move is on the window's
  history); every application made on the portal (not an old-portal upload, not a deferred admission) with its subject
  registrations and its payments — a payment keeps its reference, amount, channel and date, only the session it is counted in
  changes, and the school fee already charged stays as charged; and the empty attendance register held since September for
  every class. The papers issued for a moved application stated 2025/2026, so each was revoked with the reason; printed again
  it is issued with a new code (the identity card too, when the student opens it). The application keeps its number and
  admission reference; its trail records the move and the candidate was told by email and text.
- **The Board's timetable (V351).** A slot carries the course as the Board's timetable prints it (`GEO 001`, kept upper case with
  one space) and whether it is a practical. The office and the students see the week as the University prints it — the days down
  the side, the hours across, `GEO 001 (LR8)`, `PHY PRACTICAL (LAB)`, BREAK for an hour no lecture of the programme uses (a student's own week keeps the
  programme's day, so an hour free only for them is blank, not a break) — and print it as the branded
  PDF. Lectures of different subjects run side by side (each student takes three); what is refused is a room holding two
  lectures at once (`LR 8` and `lr8` are one room) or a class, when a slot names one, booked twice. The office checks its week
  against the Board's rules: every course at least three hours, every practical at least two, every slot with its room. V351 put
  the 2026/2027 first-semester timetable on the record (56 slots, for every class) where the Board's sheet writes MAT, VSA and
  CRS for the subjects MTH, VAR and CRS/ISS; on Wednesday 12:00–1:00 the sheet puts ACC 002 and GOV 002 both in LR8, so GOV 002's
  room is left for the office to confirm.
- **The Board's syllabus 2027–2031 (V353).** Loaded from the JUPEB Office's workbook (JUPEB_2027-2031_Extracted_Courses_and_
  Syllabus.xlsx), its sheets checked against one another first — the same 77 courses, codes, titles and semesters on each.
  The courses are the subjects' course units (V342's `jupeb.subject_unit`, the list the statement of result prints — not a
  second list), each now with its semester, credit units, objectives and topics (`jupeb.unit_topic`, 946 rows in the order
  printed). Each of the Board's 19 subjects (`jupeb.board_subject`, J121 … J155) sits under the portal subject it is taught as —
  Economics is J133 with courses ECN, Geography J134 GRY, History J123 HST, Mathematics J154 MAT, Visual Art J128 VSA; the
  portal's "Christian / Islamic Religious Studies" is the Board's CRS or ISS and "Igbo / Yoruba" IGB or YOR: the student
  chooses which they take on Subjects (until the examination number is assigned; the office after that, with a reason), and
  their courses, the statement's note and the Board's list follow the choice. Biology as the syllabus's Biology section has
  it (the JUPEB Office's decision): BIO 002 Botany in the first semester, BIO 003 Microbiology in the second — V342's sample
  statement had them the other way round. A combination's courses are its subjects' units: MAT 004A (Applied Mathematics) for
  Science and Engineering combinations, MAT 004B (Applied Business Mathematics) for the others — the syllabus offers them as
  alternatives without saying who takes which, so the content decides it. The catalogue page lists each subject's courses with
  their syllabus and each combination's courses (one Excel of every combination's); the student's Subjects tab lists theirs.
  The timetable names its courses as the syllabus does (the JUPEB Office's decision: ECO 001 became ECN 001, GEO 001 GRY 001),
  and a slot's course is one of its subject's units, taught in that semester.
- **The session calendar (V354).** The JUPEB Board's calendar for 2026/2027 (36 events, from the JUPEB Office's
  "2026-2027 JUPEB SESSION CALENDAR.pdf") is on the record (`jupeb.calendar_event`), with the University's own JUPEB events
  beside it, on the Calendar page; a session's calendar is copied forward as the plan of the next — every date and every year
  its titles name a year on, marked planned until the office confirms it against the Board's own. A few events carry a mark
  the portal works from: teaching starts (28 September 2026 — the first semester's lectures count from it), the second semester
  starts (the University's own date: the Board leaves it to each Foundation School, so it is never invented — until it is added
  the semester stays the first), the Board's registration of candidates (13 November 2026 – 29 January 2027, shown with the
  clearance), the examinations (lectures stop counting there), the results. The dashboard shows what comes next; the students
  see the events the office marks for them.
- **Rooms (V354).** A list of rooms (`jupeb.room`: LR7 … LR17 and LAB from the timetable, with seats when given); a lecture names
  one, so one room is never written two ways, and a venue not on the list is refused (`JUPEB_ROOM_UNKNOWN`); a closed room takes
  no new lecture; a renamed room renames its lectures. A lecture with more students than its room's seats is flagged.
- **A semester copied (V354).** A session's semester is copied into an empty one (the next semester or session): into the
  other semester each course moves on to the course in the same place (GRY 001 → GRY 003; MAT 002 → MAT 004A, with MAT 004B
  noted); classes are found again by name in another session. The office can tell a subject's students of a change to their
  lectures (an announcement to audience `SUBJECT`, on the dashboard and by email).
- **The lectures due (V354).** Every timetabled lecture on every teaching day — from teaching's start by the calendar (and
  the day the lecture was put on the timetable) until the examinations — is recorded, open, not held (with the reason), due
  today, missed or to come (`jupeb.lectures_due`). A register is now one lecture (`attendance.register.slot_ref`): a subject
  with two lectures a day (a lecture and a practical) has a register for each, opened from the lecture on its weekday by its
  instructor or the office; a register opened by hand for the day becomes the lecture's. A lecture not held is not opened, and
  one whose attendance is taken is not called not held; the office withdraws a "not held". The Attendance page opens on the
  lectures; the office sees the semester's unrecorded ones.
- **Clearance for the examination (V354).** Each active student against what sitting the Board's examination needs
  (`jupeb.exam_clearance`): three subjects registered and the option of an either/or subject chosen, a passport photograph,
  the required documents verified, the school fee paid in full, attendance at the minimum (only once the JUPEB Office sets a
  minimum — never assumed), and the examination number. On the Examination page with what is outstanding said plainly; the
  office tells each student not cleared what is outstanding on their own record; the student sees their own on the dashboard.
  Nothing is changed by it — each item is put right where it belongs.
- **Before the current session changes (V354).** On Settings, choosing another JUPEB session shows what still stands in the
  one it leaves (windows open, applications in progress, results, fees outstanding, registers not locked, calendar events
  ahead) and what the next has (on the University's calendar, windows, the Bursary's fees, timetable, calendar, classes,
  deferred admissions to resume). Nothing moves on its own.
- **The lecturer's workspace (V354).** JUPEB Teaching, for a lecturer the JUPEB Office assigned: their subjects (and classes),
  today's lectures each opening its register, the semester's unrecorded ones, the week, their students' attendance and practice
  in the subject, the courses and their syllabus, and notices to the students of a subject (and class) they teach — on the
  dashboard and by email, never by text; the office sees every notice. Nothing else is theirs to read.
- **Registering the candidates with the Board (V355).** On Board & Examination, each active student of the session: not sent
  (ready, or what is missing said plainly — the option of an either/or subject, the passport photograph, sex, date of birth,
  NIN, phone, state and LGA), or the Board's stage the office records from the Board's portal (sent, confirmed, correction
  asked — with what the Board asks —, corrected, withdrawn — with why). What was sent is kept with its fingerprint, so a record
  changed since it was sent is flagged with the facts that changed, before the Board's data-alignment deadline (and its
  penalty date) on the calendar. The office exports the records to send (ready; changed; or every one sent) to Excel with
  every fact the Board asks for, and the passport photographs as a ZIP of JPEGs named by application number. The Board's own
  upload format is not invented — the export carries the facts for the office to key or paste in. Every stage is on the
  student's record. Nothing is sent to the Board by the portal.
- **Syllabus coverage (V355).** Taking a lecture's register, its instructor (or the office) ticks the topics of the course's
  syllabus the lecture covered — a timetabled lecture its course's, a register opened by hand the subject's courses of the
  semester; a locked register only by the office. Each course's coverage (topics covered of its syllabus, the lectures
  recorded, the last time, its lecturers) on Attendance → Coverage for the office before the Board's monitoring of lectures,
  and on JUPEB Teaching for a lecturer's own subjects.
- **Continuous assessment (V355).** The JUPEB Office sets the session's parts (a test, an assignment …) and the most each is
  marked out of — never assumed; a maximum is never set below a score already entered, and a part taken off is set aside with
  its scores kept. Each subject's sheet is entered by its lecturers (their own classes' students only) or the office; a score
  above its part's maximum is refused, a cleared score kept empty, never deleted. The office locks a subject when final for
  the Board (due on the calendar); locked, nothing is entered; unlocked only with a reason, kept with who and when. The student
  sees their assessment subject by subject only once locked. Excel of any sheet.
- **Reminders from the calendar (V355).** The daily reminder job also reads the calendar's marked deadlines: the students
  (of a session event marked for them) a week and a day before; the JUPEB Office staff 14, 7 and 1 days before each marked
  date, with where the office stands (Board registration not sent, changed or to correct; assessment not locked or
  incomplete; the examination timetable not published); the lecturers 14, 7 and 2 days before the assessment is due, if a
  subject of theirs is incomplete. Each reminder once, logged; nothing personal in a notice.
- **The examination timetable and admit cards (V355).** The Board's timetable uploaded from its sheet (the subject by the
  portal's code, the Board's code or prefix — CRS, ISS — or its title; the paper; CBT, written, practical or oral; the date and
  hours, a spreadsheet's date and time cells read too; the centre) or entered paper by paper; a row that cannot be read is
  named and left. Published, each student sees their own papers (of an either/or subject, the option they sit), and a student
  cleared for the examination with an examination number prints an admit card: who they are, the photograph, the Board's
  number, the subjects and the papers, with a verification code — refused otherwise. The card's code verifies the subjects and
  the examination's dates, not the papers' hours, so a moved paper does not void it.
- **Practice by topic, and mock examinations (V355).** A practice question is tagged to its course and syllabus topic (in the
  upload, the columns Course and Topic — its S/N); a course or topic the syllabus lacks is refused. A student sees their
  topics, weakest first; a lecturer and the office see a subject's (a class's, or all). A mock examination is a practice test
  sat once within its window (the CBT mocks on the calendar); its score, marking and answers are held until the office releases
  the results. Mocks run on the JUPEB practice engine — the University's CBT engine serves registered University students only.
- **The next session from the last (V356).** On Settings, "Plan the next session" shows, for each item, what the session it
  comes from holds and what the next already holds: numbering and screening (not its dates, the examination month or results),
  the classes, the calendar (a year on, marked planned), the timetable (both semesters), the parts of the continuous
  assessment, the minimum attendance and the lecturers' assignments (a lecturer no longer in service is not carried). The JUPEB
  Office carries an item only when it says so, never over what the next session has of its own; the lectures and lecturers
  that name classes wait for the classes (matched by name). Every carry is on the record (`jupeb.session_rollover`). The
  fees are the Bursary's alone: its JUPEB fees page offers to carry the last session's own fees, unchanged, into a session on
  the University's calendar that has none. The application windows are shown and stay the Director of ICT's. Students and
  applications are never moved.
- **The access review (V356).** Every JUPEB endpoint was checked against who may reach it (office, Bursary, lecturer, student,
  ICT Support, the public verifier): each is guarded on the server; a student reads and changes only their own record, a
  lecturer only their subjects and classes, ICT Support only through postings that reach JUPEB records; documents and images
  are private, sniffed for their type and served with `nosniff` and a sandbox; SQL takes its values as parameters; exports are
  text cells; no notice carries a password, a NIN or an account number; a verification code carries 60 random bits. Fixed: a
  temporary password opens the portal only to change it — refused on the server for anything else; a new password, a reset
  and a temporary password from ICT Support or the JUPEB Office end the account's other sessions (and its other reset links); a reset link is
  spent once even when used twice at once; "forgot password" sends one link in two minutes and five an hour, with the same
  answer either way; a lecturer of some classes sees their classes' practice by topic, not every class's. Also fixed, found by
  the review: a reset link always failed (a timestamp read wrongly), and a locked account's sign-in failed instead of saying it
  was locked.

## API

- **Public:** `/api/v1/jupeb/options`, `/apply`, `/sign-in`, `/forgot`, `/reset`. A public door reads no token (Oct 2026):
  the portal's browser side forwards whatever session cookie the browser holds to every call, and a token whose session the
  server had ended (idle, or signed out elsewhere) or that was past its time was refused with 401 before the door was
  reached, so the application form failed on submission with "The request failed" for a candidate whose earlier session had
  lapsed or on a computer another person had signed in on. Every public door of the API (`SecurityConfig.PUBLIC_DOORS`) now
  answers from its own rules whatever the request carries; the candidate's doors still refuse an ended session
  (`SESSION_ENDED`, `SESSION_EXPIRED_IDLE`).
- **Candidate** (`OFFICE_applicant`, scoped to the token's application): `/api/v1/jupeb/me`, plus `/biodata`,
  `/choice` (programme and combination), `/olevel`, `/documents/{kind}?sitting=` (with `/content`; V814: a student uploaded from the old portal uploads here too, `JUPEB_DOCUMENT_VERIFIED` once the Office has verified the document),
  `/fee-reference?kind=`, `/submit`, `/register-subjects`, `/attendance`, `/papers`, `/requests` (with `/{id}/cancel`),
  `/support`, and (V347) `/contact`, `/corrections`, `/timetable`, `/practice` (with `/{test}/start`, `/attempts/{id}`,
  `/attempts/{id}/answers/{question}`, `/attempts/{id}/submit`), and (V349) `/announcements` (with `/{id}/read`),
  `/practice/attempts/{id}/questions/{question}/image`, `/id-card`, and (V803) `/olevel/awaited` (PUT); the JUPEB Office (V803)
  `/applications/{id}/olevel/correct`, and the Applications list's `olevel` (AWAITING, MET, NOT_MET) and `owes` (OLD_PORTAL).
- **Public verification:** `/api/v1/verify/jupeb/{code}`.
- **JUPEB Office:** `/api/v1/jupeb/office/...`, including `/subjects/offered`, `/combinations/offered`,
  `/subjects/{code}/units`, `/applications/{id}/papers`, `/papers/{code}/revoke`, `/requests`, `/applications/{id}/requests`,
  `/requests/{id}/decide`, `/applications/{id}/resume`, `/reminders` (with `/due`, `/run`, `/{kind}`), and (V347)
  `/old-portal-payments` (with `/import`), `/timetable` (with `/{id}`, `/{id}/remove`), `/practice-tests` (with `/{id}`,
  `/{id}/questions`, `/{id}/questions/{q}/remove`) and `/reports?session=`, and (V349) `/announcements` (with `/reach`,
  `/{id}/withdraw`), `/practice-tests/{id}/questions/add`, `/practice-tests/{id}/questions/{q}` (PUT), `.../{q}/image` (with
  `/remove`), `/id-cards` (with `/issue`, `/{id}/replace`), `/password-reset?q=` and `/applications/{id}/password` (GET, POST;
  7 December 2026), and (V351) `/settings/current-session` (PUT), and (V353) `/syllabus`,
  `/units/{id}/syllabus`, `/combinations/units`, `/combinations/{code}/units`, `/applications/{id}/subject-option` (PUT), and (V354)
  `/calendar` (with `/{id}`, `/{id}/remove`, `/copy`, `/confirm`), `/rooms` (with `/{id}`), `/timetable/copy`, `/clearance` (with
  `/tell`), `/settings/session-check`, and (V355) `/board` (with `/mark`, `/export?which=ready|changed|sent`, `/photos.zip`),
  `/ca/components` (PUT), `/ca/sheet`, `/ca/scores` (PUT), `/ca/lock`, `/ca/unlock`, `/exams` (with `/upload`, `/{id}` PUT,
  `/{id}/remove`, `/publish`), `/applications/{id}/exams`, `/practice-topics`, `/practice-tests/{id}/release`,
  `/practice-tests/{id}/topics`, and (V356) `/rollover?from=&to=` (with `/{item}` POST). Reads are for jupeb, super and admin;
  writes for jupeb and super.
- **ICT Support (V347):** `/api/v1/helpdesk/support/jupeb` (search), `/{id}?ticket=`, `/{id}/contact`, `/{id}/password`,
  `/{id}/payments/{reference}/verify`, `/{id}/refresh`, `/{id}/tickets`, `/{id}/escalate` — for agents whose postings reach
  JUPEB records.
- **Attendance:** `/api/v1/attendance/jupeb/...` — options, registers, marks, lock/unlock, changes, photo, reports,
  instructors, policy, and (V354) `/lectures`, `/slots/{id}/register`, `/slots/{id}/not-held` (with `/withdraw`, the office's),
  and (V355) `/registers/{id}/topics` (GET, PUT), `/coverage`.
  Lecturers are scoped by assignment.
- **The lecturer (V354):** `/api/v1/jupeb/teaching` (with `/subjects/{id}/students`, `/units/{id}/syllabus`, `/notices`,
  `/notices/{id}/withdraw`, and (V355) `/ca` (GET, PUT), `/topics`) — `OFFICE_lecturer` only, their own assignments.
- **The student (V353–V355):** `/api/v1/jupeb/me/units` (with `/{id}/syllabus`), `/subject-option` (PUT), `/calendar`, `/clearance`,
  `/exams`, `/ca`, `/practice/topics`.
- **Fees:** `/api/v1/jupeb/fees` (and, V356, `/carry`). Reads for bursar, jupeb, super, admin and audit; writes, bank
  confirmations and carrying a session's fees for bursar and super.

## Tests

- `PublicDoorsIT` (Oct 2026): the public doors — JUPEB options, apply and sign-in among them — answer from their own rules
  with an ended session's token or a token that is not one, while a door that needs a session still refuses the ended one.
- `JupebIT` runs the journey: windows, applying, signing in, the guided steps, two sittings with their own documents,
  the passport as JPEG, choosing an offered combination (and refusing one disabled or of the other programme), the
  office disabling and reactivating subjects and combinations, status checking (masked, closed, ₦1,000 once), acceptance
  (₦15,000, before school fees), fees, activation, registration, examination numbers, results, support, and RBAC.
- `JupebAttendanceIT`: a lecturer's scope, the class list, marking, corrections with reasons, locking, the office's
  override, photographs, the student's own attendance, reports and the minimum.
- `JupebIT` also covers V343: the acknowledgement's code and its public verification, change requests (reason, one at a time,
  declined with a note, cancelled), the statement of result superseded after a correction, a revoked slip, and the reminder
  rules, preview and run.
- `JupebAttendanceIT` also covers V344: the policy's band and classes, the standing list (office and admin only), the warning
  sent once and not again the same day, and the student's own standing.
- `JupebIT.oldPortalStudentsAreUploadedWithLogins` covers the old-portal upload (preview, bad email, the login once, sign-in
  on the old App No — with the application number as the first password however typed, refused as the new password and by the
  reset link, opening nothing once a password is chosen (V718) — and with the temporary password, the forced password change,
  re-upload skipped, no fee reminder); `applicationToResult` the Board list.
- `JupebOldPortalFeesIT` covers V803 through the API: an old-portal student pays the status checking fee with the window
  closed, then the acceptance fee, the school fee refused before both and before the programme; an applicant with results
  awaited submits without the awaited sitting's slip, is admitted, supplies the released grades (a released one refused) and
  uploads the slip after submission, the JUPEB Office corrects a grade with a reason, the paid-up student leaves the "still owing"
  list and a portal applicant is never on it. `db/check.sql` holds the rules (V803 P1–P5, R1–R5).
- `JupebIT.supportOldPaymentsSelfServiceTimetablePracticeAndReports` covers V347: the student's contact details (and the phone
  kept), a correction asked and approved, the old portal's payments (Bursary refused, preview, a failed row, an ambiguous
  "school fees", posted once, not twice, then the second instalment charged as the balance it leaves), a slot and its clash, a practice test (opened only with questions, no key before
  submission, scored, attempts limited, no result written), the reports (Bursary refused), and ICT Support on the record (no
  reach → not found, the contact correction on the ledger, a capability not granted refused, the temporary password only on
  the candidate's ticket, one sign-in, never recorded; the application number typed against it told `AUTH_TEMP_PASSWORD_ISSUED`
  while it stands and `AUTH_TEMP_PASSWORD_SPENT` after, no failure of the account's counted, the email with the number only
  "do not match" — V718).
- `JupebIT.theOfficeResetsACandidatesPortalPassword` covers the Office's reset (7 December 2026): the candidate found by the
  number however typed and by name word by word (with a middle name, in any order), two letters of the name finding nobody and
  three finding the candidate, the standing as the door reads it (never the hash or the full email); the Bursar refused, the
  admin office reading and refused a reset, a reason too short refused, an unknown method `JUPEB_RESET_METHOD`, an unknown
  record not found; the link (one unused reset of the account for an hour, the email in the Office's name, no session ended,
  the password unchanged); the temporary password (12 characters, never stored, the session and the old password ended, a
  lock lifted, the door's refusals naming the JUPEB Office or ICT Support, one sign-in with the change forced, then
  `AUTH_TEMP_PASSWORD_SPENT`, the notice without the password); both resets on the timeline under the officer with the reason,
  and on the desk's list.
- `JupebIT.announcementsPracticeImagesAndIdentityCard` covers V349: a notice refused to the Bursary, its reach told first and
  matched, a class notice not reaching another class, the unread count and its reading, a withdrawn notice gone; a typed
  question with a formula, a refused question and a refused fake PNG, the image seen by the office and by the student only in
  their attempt, an answered question versioned with its image and the past attempt unchanged; the card refused without a
  photograph, the same code twice, verified without the NIN or contacts, the office's list and issue, a replaced card no longer
  verifying. `FileSweepIT` covers V348.
- `JupebIT.withdrawalRefundsThroughTheBursaryAndPracticeResults` covers V350: the practice results (average, subjects, the
  Bursary refused), the advice reaching that student alone and dated on the list; the withdrawal opening the claim, no refund
  without the account, a short account number refused, the account masked except to the Bursary, the office refused a refund,
  more than was paid refused (alone and in all), the maker refused as checker, a raised claim not declined nor its account
  changed, the second officer approving and paying, the claim then paid, the events, and the Bursary's list naming the JUPEB
  number.
- `JupebIT.ownCurrentSessionAndTheBoardsTimetable` covers V351: the current session named only by the JUPEB Office (the Bursary
  refused, 2031/2033 refused), the JUPEB windows following it and the University's not, cleared back to the University's; a
  course code kept as the Board prints it, a practical side by side in another room, the same room (written differently)
  refused.
- V352 is a one-off re-filing with nothing to move on a brand-new database; it was run against a copy shaped like production
  (the Director's windows with a superseded one, two portal students with card payments, subjects and papers, an old-portal
  student, a deferred admission, three registers): the windows open for 2026/2027, the two students moved with their payments
  and the school fee unchanged, the others left, twelve papers revoked and a reprint issued afresh, the second instalment
  charged in 2026/2027 for what is left, a new applicant numbered under 2026, and a second run moving nothing.
- `JupebIT.syllabusCoursesAndTheOptionOfAnEitherOrSubject` covers V353 and `JupebIT.calendarRoomsCopyNoticesClearanceAndSessionChecks`
  V354 (the calendar's mark kept to one event, planned forward and confirmed; rooms, one code a room; a semester copied; a
  subject's students told; the clearance and the notice of what is outstanding; the session checks);
  `JupebAttendanceIT.lecturesFromTheTimetableAndTheLecturersWorkspace` the lectures due, a register a lecture, not held, and
  the lecturer's workspace and notices, scoped.
- `JupebIT.boardRegistrationAssessmentExaminationTimetableAndMockExamination` covers V355: a record not ready (said plainly)
  and refused, completed and exported with its photograph in the ZIP, sent (the Bursary refused), changed since (the phone
  flagged), a correction refused without what the Board asks, corrected and matching again; the parts of the assessment (the
  Bursary refused), a score above its maximum refused, a maximum below a score refused, nothing to the student until locked,
  locked (twice refused, nothing entered), unlocked only with a reason, a score cleared kept empty; the timetable uploaded (a
  date cell and a fraction of a day read, an unknown subject named), nothing to the student until published, then their own
  papers (CRS, not ISS), the admit card refused until cleared with a number, then verified; a mock refused with two attempts,
  questions tagged (a course and a topic the syllabus lacks refused), the result held (not in the list, nor the weakest
  topics), one attempt only, released once (the Bursary refused), then scored with the topic, and a mock not yet open refused.
  `JupebAttendanceIT.topicsCoveredAndTheLecturersAssessment` the topics of a register (another course's refused, another
  lecturer not let in), the coverage scoped to the lecturer's subjects, and the lecturer's assessment (their class only, the
  maximum, another class refused, not once locked).
- `JupebIT.nextSessionFromTheLastAndPasswordsThatEndSessions` covers V356: the plan (the Bursary refused), classes carried once
  (the Bursary refused, a second carry refused), the fees refused to the office, an unknown item, an earlier session refused;
  the fees refused to the office and, for the Bursary, into a session not on the University's calendar (the carry itself is
  check.sql 200's); the history; a temporary password refused for anything but reading and
  changing it, a new password ending the other session, one forgotten-password link in two minutes, a reset link ending every
  session and the other links and refused a second time, and five failures locking the account with "locked" said.
- `check.sql` properties 185–200 cover the rules on a brand-new database.

## Not done

- **Document uploads accept PDF, JPEG or PNG up to 5 MB.** There is no virus scanning, as elsewhere on the portal.
- **The move into 200 level (direct entry) is not built.** It is a decision for the University.
- **The sign-in throttle by connection reads the first `X-Forwarded-For` entry**, as the portal's other public doors do; a
  forged header escapes that throttle, though not the five-failure lock on each account. A portal-wide trusted-proxy rule is
  the remedy, not a JUPEB one.
- **A reset link sits in the email outbox's body (`platform.notice`)**, as for every portal reset. No portal screen shows a
  notice's body (the outbox screen lists subjects only); only direct database access could read an unexpired link within its
  hour.
