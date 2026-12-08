-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V810 · The MBBS session and MBBS cohorts, kept by the College
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The owner's master prompt of 8 December 2026, "DYNAMIC ACADEMIC SESSION, STUDENT COHORT/BATCH MANAGEMENT AND FACULTY FINANCIAL QUERY
--  SYSTEM", with "note this is for mbbs only; don't touch/change main university session settings only for mbbs" — modules A and B
--  (the MBBS session and MBBS cohorts); module C, the Finance Controller's payment enquiry, is V811. Three questions asked and answered:
--  the enquiry stays College-wide with a cohort filter; a cohort's promotion follows the Board ("Board decides"); a cohort's
--  registration period gates registration ("Yes, it gates").
--
--  What stood before: V733 gave every MBBS student a session of their own (people.study_session — one row, none = the University's),
--  chosen by the student within the rules or set by an office one student at a time, read by every reader of a student's session and
--  moved one on by the session roll-over. Nothing held a session for the programme, nothing grouped students: "cohort" meant the
--  Registry's entry-session cohort (V331), the College's year of a level (college.cohort, V249) or V738's first session. On the live-
--  shaped copy 400 Level MBBS holds the 2021/2022 (55), 2022/2023 (103) and 2023/2024 (3) entrants — students at one level who are not
--  one group — and no student yet stands in a session of their own.
--
--  Now:
--    The MBBS session (college.programme_session): the College's session for a programme it runs, beside the University's, which is never
--      written (policy.academic_session, policy.semester, the University's roll-over of everyone else and the session transition are
--      untouched). NULL is the University's; a named session stands behind it within the programme's allowance (sessions_behind_max, now
--      set on the desk). Set with a reason by the College, the Academic Office or the Registry (a second officer's stale change refused),
--      planned ahead, every change kept (college.programme_session_event). It moves only the cohorts that follow it, with their members;
--      a student in no cohort is never moved by it ("do not assume every student of a programme is in one session"), and when nobody
--      would move the act is refused unless acknowledged.
--    MBBS cohorts (college.batch; "batch" because college.cohort is V249's function): name, code, programme (one the College runs —
--      MBBS only by construction), admission year, entry session, session (follows the MBBS session, the University's, or an approved
--      session behind), level, expected graduation year, description, status, created by and when. A student is in one cohort at a time
--      (college.batch_member); every join, transfer, removal, promotion, hold and session move is kept (college.batch_member_event), every
--      act with its before, after and counts (college.batch_act). Assigning never changes the admission year, entry session, matriculation
--      number, a registration, a result or a payment.
--    A cohort's session is written where every reader already looks — each studying member's people.study_session (approval COHORT, the
--      cohort named on the event) — so registration, fees, examination cards, results and the academic position follow with no reader
--      re-plumbed. An act on many students never places one where the rules a student is held to refuse it (V733's: before entry, too far
--      behind, behind their registration, their level registered elsewhere, another level registered there): a cohort's session moves
--      every studying member or none; an assignment skips and lists the refused. A member whose College year is still open in another
--      session (a resit, an appeal, a decision pending) stays in it (HELD). A member of an active cohort no longer chooses a session alone
--      nor is one set for them alone (STUDY_SESSION_COHORT); the MBBS Coordinator sets a student of their own level only.
--    Promotion: the Board decides — a confirmed PROMOTE moves (ticked by default), no decision moves only when the officer ticks it, a
--      confirmed REPEAT, RESIT, WITHDRAW, APPEAL or pending decision never; at 100 Level the College's 100 Level rule (college.decide_100).
--      The session roll-over no longer promotes a member of an active cohort by arithmetic (it could promote twice after the Board's
--      PROMOTE, or promote a student told to repeat); V733's own-session loop now counts the level allowed to the session the student moves
--      into, not the University's target.
--    The session roll-over keeps the lag: the MBBS session and every active cohort standing behind move one session on (once a target),
--      their members with them; a cohort in the University's session keeps a member whose College year is open in the outgoing session.
--    A cohort's calendar (college.batch_semester): semester dates (behind the University, the College's semester for its students), a
--      course-registration period that narrows the registration gate, add/drop and the College year's registration — never opening what
--      the University's or the College's semester closes — and its examination and result-processing periods.
--    Readers: each member read in their own session (registered, results awaited, the Professional result awaited, school fees PAID /
--      PART_PAID / NOT_PAID / NO_CHARGE / NOT_STATED and a payment pending at the gateway — never read as unpaid), the dashboard, and the
--      student picker (programme, admission year, entry session, level, previous level, status, numbers, existing cohort, session).
--    Who: the College desk (Provost, College Secretary), the Academic Office, the Registry and the Faculty Officer of the programme's
--      faculty keep cohorts; the MBBS Coordinator moves students of their own level; the Dean of the programme's faculty, the Vice-
--      Chancellor's offices, Records, ICT and the Bursary read (college.batch_access — the College offices are not held to the College
--      by OfficeScope, so the database holds them). Every act takes one lock with the roll-over (college.batch_lock).
--
--  Left to the University: the Board's decisions are the only promoting authority for a cohort member at 200 to 600 Level; the College
--  states the MBBS fee lines of any session behind the University's that its cohorts stand in (as V733 left it).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V810: the MBBS session and MBBS cohorts', true);

-- ── 1 · a cohort's session is written where every reader of a student's session already looks (people.study_session, V733) ──────
ALTER TABLE people.study_session DROP CONSTRAINT study_session_approval_check;
ALTER TABLE people.study_session ADD CONSTRAINT study_session_approval_check
    CHECK (approval IN ('NOT_REQUIRED', 'SET_BY_OFFICE', 'ROLL_OVER', 'COHORT'));
ALTER TABLE people.study_session_event DROP CONSTRAINT study_session_event_approval_check;
ALTER TABLE people.study_session_event ADD CONSTRAINT study_session_event_approval_check
    CHECK (approval IN ('NOT_REQUIRED', 'SET_BY_OFFICE', 'ROLL_OVER', 'COHORT'));
-- the cohort whose act made the change (none for a student's own choice or an office's one-student setting); the cohort is never deleted
ALTER TABLE people.study_session_event ADD COLUMN batch_id uuid;
COMMENT ON COLUMN people.study_session_event.batch_id IS
  'V810: the MBBS cohort (college.batch) whose act — its session set, the MBBS session it follows, the session roll-over — moved the student; NULL for the student''s own choice or one office''s setting.';

/* a history row is written once (a deletion cascading from its parent excepted) */
CREATE FUNCTION college.row_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'COLLEGE_HISTORY_KEPT: % is written once and kept', TG_TABLE_NAME USING ERRCODE = '23514';
END $$;

-- ── 2 · the MBBS session: the College's session for the programme, never the University's setting ───────────────────────────────
CREATE TABLE college.programme_session (
    programme_code  text PRIMARY KEY REFERENCES college.programme_rule(programme_code),
    session         text REFERENCES policy.academic_session(name) ON UPDATE CASCADE,   -- NULL: the University's current session
    planned_session text CHECK (planned_session ~ '^\d{4}/\d{4}$'),                      -- the next MBBS session planned (it may not be on the calendar yet)
    planned_from    date,
    planned_note    text,
    rolled_over_to  text,                                                                 -- the University's roll-over target it last moved for (a re-run moves it once)
    set_at          timestamptz NOT NULL DEFAULT now(),
    set_by          uuid,
    set_office      text,
    reason          text
);
COMMENT ON TABLE college.programme_session IS
  'V810: the MBBS session — the academic session the College runs a programme of its own (college.programme_rule: MBBS) in, beside the University''s, which it never changes. NULL: the University''s current session; a named session: behind it (at most programme_rule.sessions_behind_max). It is the session new cohorts take and the cohorts that follow it move with (college.batch.follows_programme); a student is moved only through a cohort. The session roll-over keeps the lag (college.follow_roll_over).';
SELECT audit.attach('college.programme_session');

CREATE TABLE college.programme_session_event (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    programme_code  text NOT NULL,
    kind            text NOT NULL CHECK (kind IN ('SET', 'PLANNED', 'PLAN_CLEARED', 'ROLL_OVER', 'ALLOWANCE')),
    from_session    text,            -- NULL: the University's session
    to_session      text,            -- NULL: the University's session
    planned_session text,
    planned_from    date,
    behind_from     smallint,
    behind_to       smallint,
    batches_moved   integer NOT NULL DEFAULT 0,
    students_moved  integer NOT NULL DEFAULT 0,
    university      text,            -- the University's current session at the time
    roll_over_to    text,
    at              timestamptz NOT NULL DEFAULT clock_timestamp(),
    by_person       uuid,
    office          text,
    reason          text
);
CREATE INDEX ix_programme_session_event ON college.programme_session_event (programme_code, at DESC);
COMMENT ON TABLE college.programme_session_event IS
  'V810: every change of the MBBS session, its planned next session and its allowance behind the University, written once — the previous and new value, the cohorts and students it moved, when, by whom, as which office and why.';
SELECT audit.attach('college.programme_session_event');
CREATE TRIGGER trg_programme_session_event_kept BEFORE UPDATE OR DELETE ON college.programme_session_event
    FOR EACH ROW EXECUTE FUNCTION college.row_kept();

INSERT INTO college.programme_session (programme_code, session, set_office, reason)
SELECT r.programme_code, NULL, 'academic', 'V810: the MBBS session starts as the University''s; the College sets its own'
  FROM college.programme_rule r ON CONFLICT DO NOTHING;

-- ── 3 · MBBS cohorts ("batches": college.cohort is V249's function of a level's year) ──────────────────────────────────────────
CREATE TABLE college.batch (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code                     text NOT NULL CONSTRAINT ck_batch_code CHECK (code ~ '^[A-Z0-9][A-Z0-9/_.-]{1,29}$'),
    name                     text NOT NULL CONSTRAINT ck_batch_name CHECK (length(btrim(name)) BETWEEN 3 AND 120),
    programme_code           text NOT NULL REFERENCES college.programme_rule(programme_code),   -- a programme the College runs (MBBS) only
    entry_session            text NOT NULL CONSTRAINT ck_batch_entry CHECK (entry_session ~ '^\d{4}/\d{4}$'),
    admission_year           integer NOT NULL CONSTRAINT ck_batch_admission_year CHECK (admission_year BETWEEN 1900 AND 9999),
    session                  text REFERENCES policy.academic_session(name) ON UPDATE CASCADE,  -- NULL: the University's current session
    follows_programme        boolean NOT NULL DEFAULT false,
    level                    integer NOT NULL REFERENCES college.level(level),
    expected_graduation_year integer CONSTRAINT ck_batch_graduation CHECK (expected_graduation_year BETWEEN 1900 AND 9999),
    description              text CONSTRAINT ck_batch_description CHECK (length(description) <= 2000),
    status                   text NOT NULL DEFAULT 'ACTIVE' CONSTRAINT ck_batch_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
    rolled_over_to           text,
    created_at               timestamptz NOT NULL DEFAULT now(),
    created_by               uuid NOT NULL,
    created_office           text NOT NULL,
    updated_at               timestamptz NOT NULL DEFAULT now(),
    updated_by               uuid,
    updated_office           text,
    CONSTRAINT ck_batch_graduation_after CHECK (expected_graduation_year IS NULL OR expected_graduation_year > admission_year)
);
CREATE UNIQUE INDEX ux_batch_code ON college.batch (code);
CREATE UNIQUE INDEX ux_batch_name ON college.batch (lower(btrim(name)));
CREATE INDEX ix_batch_programme ON college.batch (programme_code, status);
COMMENT ON TABLE college.batch IS
  'V810: an MBBS cohort (batch) — a group of students of a programme the College runs, kept by the College with its own name and code, admission year and entry session, current academic session (NULL: the University''s; a named session behind it is written to each studying member''s people.study_session), level, expected graduation year and status. Students at one level may stand in different cohorts and sessions. Faculty and department are the programme''s, never stored.';
SELECT audit.attach('college.batch');

CREATE TABLE college.batch_member (
    student_id     uuid PRIMARY KEY REFERENCES people.student(id) ON DELETE CASCADE,   -- one cohort at a time
    batch_id       uuid NOT NULL REFERENCES college.batch(id),
    joined_at      timestamptz NOT NULL DEFAULT now(),
    joined_by      uuid NOT NULL,
    joined_office  text NOT NULL,
    reason         text,
    act_id         uuid
);
CREATE INDEX ix_batch_member_batch ON college.batch_member (batch_id);
COMMENT ON TABLE college.batch_member IS
  'V810: the cohort a student is in now (one at a time). Joining, a transfer or leaving never changes the admission year, entry session, matriculation number, a registration, a result or a payment; every change is in college.batch_member_event.';
SELECT audit.attach('college.batch_member');

CREATE TABLE college.batch_member_event (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id    uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    matric_no     text,
    kind          text NOT NULL CHECK (kind IN ('ASSIGNED', 'TRANSFERRED', 'REMOVED', 'LEFT_PROGRAMME', 'PROMOTED', 'HELD', 'SESSION_MOVED', 'OUT_OF_STEP', 'SYNCED')),
    from_batch    uuid,
    to_batch      uuid,
    level_from    integer,
    level_to      integer,
    session_from  text,
    session_to    text,
    act_id        uuid,
    at            timestamptz NOT NULL DEFAULT clock_timestamp(),
    by_person     uuid,
    office        text,
    reason        text,
    detail        text
);
CREATE INDEX ix_batch_member_event_student ON college.batch_member_event (student_id, at);
CREATE INDEX ix_batch_member_event_batch ON college.batch_member_event (coalesce(to_batch, from_batch), at DESC);
CREATE INDEX ix_batch_member_event_act ON college.batch_member_event (act_id) WHERE act_id IS NOT NULL;
COMMENT ON TABLE college.batch_member_event IS
  'V810: every change of a student''s cohort, written once — assigned, transferred (from and to), removed, left the programme, promoted or held by a cohort promotion, moved with the cohort''s session, out of step with it — with the level and session before and after, the act, when, by whom, as which office and why.';
SELECT audit.attach('college.batch_member_event');
CREATE TRIGGER trg_batch_member_event_kept BEFORE UPDATE OR DELETE ON college.batch_member_event
    FOR EACH ROW EXECUTE FUNCTION college.row_kept();

CREATE TABLE college.batch_act (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id    uuid REFERENCES college.batch(id),
    kind        text NOT NULL CHECK (kind IN ('CREATE', 'UPDATE', 'STATUS', 'ASSIGN', 'TRANSFER', 'REMOVE', 'SESSION', 'PROMOTE', 'CALENDAR', 'ROLL_OVER', 'MBBS_SESSION')),
    before      jsonb,
    after       jsonb,
    counts      jsonb NOT NULL DEFAULT '{}'::jsonb,
    reason      text,
    at          timestamptz NOT NULL DEFAULT clock_timestamp(),
    by_person   uuid,
    office      text
);
CREATE INDEX ix_batch_act_batch ON college.batch_act (batch_id, at DESC);
CREATE INDEX ix_batch_act_at ON college.batch_act (at DESC);
COMMENT ON TABLE college.batch_act IS
  'V810: every act on a cohort, written once — created, changed, its status, students assigned, transferred or removed, its session set, a promotion, its calendar, the roll-over — with the values before and after, the counts (the summary the officer is shown), when, by whom, as which office and why.';
SELECT audit.attach('college.batch_act');
/* an act is written when it starts and completed once when it ends (its outcome and counts); never changed after */
CREATE FUNCTION college.batch_act_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' AND pg_trigger_depth() > 1 THEN RETURN OLD; END IF;
    IF TG_OP = 'UPDATE' AND OLD.after IS NULL AND OLD.counts = '{}'::jsonb
       AND NEW.id = OLD.id AND NEW.batch_id IS NOT DISTINCT FROM OLD.batch_id AND NEW.kind = OLD.kind AND NEW.before IS NOT DISTINCT FROM OLD.before
       AND NEW.reason IS NOT DISTINCT FROM OLD.reason AND NEW.at = OLD.at AND NEW.by_person IS NOT DISTINCT FROM OLD.by_person
       AND NEW.office IS NOT DISTINCT FROM OLD.office THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'COLLEGE_HISTORY_KEPT: a cohort''s act is written once and completed once' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER trg_batch_act_kept BEFORE UPDATE OR DELETE ON college.batch_act
    FOR EACH ROW EXECUTE FUNCTION college.batch_act_kept();

CREATE TABLE college.batch_semester (
    batch_id             uuid NOT NULL REFERENCES college.batch(id),
    session              text NOT NULL REFERENCES policy.academic_session(name) ON UPDATE CASCADE,
    ordinal              integer NOT NULL CHECK (ordinal BETWEEN 1 AND 3),
    starts_on            date,
    ends_on              date,
    registration_opens   date,
    registration_closes  date,
    exams_from           date,
    exams_to             date,
    results_from         date,
    results_to           date,
    set_at               timestamptz NOT NULL DEFAULT now(),
    set_by               uuid,
    set_office           text,
    reason               text,
    PRIMARY KEY (batch_id, session, ordinal),
    CONSTRAINT ck_batch_semester_span CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on > starts_on),
    CONSTRAINT ck_batch_semester_registration CHECK (registration_closes IS NULL OR registration_opens IS NULL OR registration_closes >= registration_opens),
    CONSTRAINT ck_batch_semester_registration_opens CHECK (registration_closes IS NULL OR registration_opens IS NOT NULL),
    CONSTRAINT ck_batch_semester_exams CHECK (exams_to IS NULL OR exams_from IS NULL OR exams_to >= exams_from),
    CONSTRAINT ck_batch_semester_results CHECK (results_to IS NULL OR results_from IS NULL OR results_to >= results_from)
);
COMMENT ON TABLE college.batch_semester IS
  'V810: a cohort''s own calendar for a session — each semester''s dates, its course-registration period (which opens and closes registration for the cohort''s students: registration.cohort_window), its examination period and its result-processing period. A semester with no row reads the College Calendar (college.semester) of the cohort''s session and level.';
SELECT audit.attach('college.batch_semester');

GRANT SELECT ON college.programme_session, college.programme_session_event, college.batch, college.batch_member, college.batch_member_event,
                college.batch_act, college.batch_semester TO app_auditor, app_reporting;

-- ── 4 · who acts, one act at a time ────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION college.actor() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('moaum.actor_id', true), '')::uuid $$;
CREATE FUNCTION college.actor_office() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('moaum.actor_office', true), '') $$;

/* every act on the MBBS session or a cohort, and the session roll-over, takes this one lock first — so a transfer, a session move, a
   promotion and the roll-over never read each other's half-written members (and never lock cohorts and students in two orders) */
CREATE FUNCTION college.batch_lock() RETURNS void LANGUAGE sql AS $$ SELECT pg_advisory_xact_lock(hashtext('college.batch')) $$;

/* the level an acting MBBS Coordinator is held to (V250's grant), NULL for every other office */
CREATE FUNCTION college.acting_level() RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN college.actor_office() = 'mbbscoordinator' THEN coalesce(iam.coordinator_level(college.actor()), -1) END
$$;

/* whether the acting office may act on a programme's cohorts, and how: 'WRITE' (the College desk, the Academic Office, the Registry,
   the Faculty Officer of the programme's own faculty), 'MEMBERS' (the MBBS Coordinator: students at their level, to and from cohorts
   at their level), 'READ' (the Dean of the programme's faculty, the Vice-Chancellor's offices, Records, ICT, the Finance Controller
   and the Bursary for the cohort filter), NULL otherwise */
CREATE FUNCTION college.batch_access(p_programme text) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN o IN ('academic', 'registrar', 'dregistrar', 'provost', 'collegesecretary', 'super') THEN 'WRITE'
        WHEN o = 'facultyofficer' AND iam.acting_faculty(college.actor(), 'facultyofficer')
                                      = (SELECT p.faculty_code FROM ref.programme p WHERE p.code = p_programme) THEN 'WRITE'
        WHEN o = 'mbbscoordinator' THEN 'MEMBERS'
        WHEN o = 'dean' AND iam.acting_faculty(college.actor(), 'dean') = (SELECT p.faculty_code FROM ref.programme p WHERE p.code = p_programme) THEN 'READ'
        WHEN o IN ('vc', 'dvc', 'records', 'ict', 'admin', 'financecontroller', 'bursar', 'studentaccounts', 'audit', 'deputyaudit') THEN 'READ'
    END FROM (SELECT college.actor_office() AS o) x
$$;

/* the act's office may write (or, for 'MEMBERS', move students) — the reason of ten characters or more; the act's reason on the
   audit spine even when the caller sent none */
CREATE FUNCTION college.batch_may(p_programme text, p_need text, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE a text := college.batch_access(p_programme);
BEGIN
    IF college.actor() IS NULL THEN
        RAISE EXCEPTION 'a cohort is kept by a person' USING ERRCODE = '23514';
    END IF;
    IF a IS NULL OR a = 'READ' OR (p_need = 'WRITE' AND a <> 'WRITE') THEN
        RAISE EXCEPTION 'COHORT_OFFICE: %', CASE WHEN p_need = 'WRITE'
            THEN 'MBBS cohorts are kept by the College (the Provost, the College Secretary), the Academic Office, the Registry or the Faculty Officer of the programme''s faculty'
            ELSE 'students are moved between MBBS cohorts by the College, the Academic Office, the Registry, the Faculty Officer of the programme''s faculty or the MBBS Coordinator at their level' END
            USING ERRCODE = '23514';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'COHORT_REASON: an act on a cohort says why (ten characters or more)' USING ERRCODE = '23514';
    END IF;
    PERFORM set_config('moaum.reason', left(btrim(p_reason), 500), true);
END $$;

-- ── 5 · the sessions a programme, a cohort and a student may stand in ──────────────────────────────────────────────────────────
/* the University's current session or a CURRENT/CLOSED session before it on the calendar, never cancelled or merged, at most the
   programme's allowance behind, never before the cohort's entry session — each selectable or with why not (the calendar's half of
   V733's people.study_session_options; a student's registrations are read per student below) */
CREATE FUNCTION college.session_options(p_programme text, p_entry text DEFAULT NULL)
RETURNS TABLE(session text, state text, starts_on date, is_university boolean, selectable boolean, why text)
LANGUAGE sql STABLE AS $$
    WITH uni AS (SELECT a.name, a.starts_on FROM policy.academic_session a WHERE a.name = policy.university_current_session()),
         rule AS (SELECT coalesce((SELECT r.sessions_behind_max FROM college.programme_rule r WHERE r.programme_code = p_programme), 0) AS behind),
         floor AS (SELECT policy.session_before(u.name, r.behind) AS name FROM uni u CROSS JOIN rule r)
    SELECT a.name, a.state, a.starts_on, a.name = u.name, w.why IS NULL, w.why
      FROM policy.academic_session a CROSS JOIN uni u CROSS JOIN floor f
      CROSS JOIN LATERAL (SELECT CASE
            WHEN p_entry IS NOT NULL AND a.name < p_entry THEN 'BEFORE_ENTRY'
            WHEN f.name IS NOT NULL AND a.name < f.name THEN 'TOO_FAR_BEHIND'
        END AS why) w
     WHERE (a.state IN ('CURRENT', 'CLOSED') OR a.name = u.name)
       AND a.merged_into IS NULL
       AND a.starts_on <= u.starts_on
       AND a.name >= coalesce(least(p_entry, f.name), f.name, p_entry, a.name)
     ORDER BY a.starts_on DESC;
$$;
COMMENT ON FUNCTION college.session_options(text, text) IS
  'V810: the sessions the MBBS session or a cohort may be set to — the University''s current session and CURRENT or CLOSED sessions before it on the calendar, never cancelled or merged, at most the programme''s sessions_behind_max behind, never before the cohort''s entry session — each selectable or why not (BEFORE_ENTRY, TOO_FAR_BEHIND).';

/* the session a cohort stands in (NULL stored: the University's current session) */
CREATE FUNCTION college.batch_session(p_batch uuid) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce(b.session, policy.university_current_session()) FROM college.batch b WHERE b.id = p_batch
$$;

/* the MBBS session of a programme (NULL stored: the University's current session) */
CREATE FUNCTION college.programme_session_of(p_programme text) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT coalesce((SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = p_programme), policy.university_current_session())
$$;

/* the active cohort a student is in (an ACTIVE cohort governs its members' session), else NULL */
CREATE FUNCTION college.batch_of(p_student uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT bm.batch_id FROM college.batch_member bm JOIN college.batch b ON b.id = bm.batch_id
     WHERE bm.student_id = p_student AND b.status = 'ACTIVE'
$$;

/* how moving one student to a session would stand (p_target NULL: the University's current session) — NULL: it may be written;
   ALREADY: they stand in it; NOT_STUDYING: no session of one's own is kept for them (V733: ADMITTED, graduated, deferred …), nothing
   is written; HELD: a College year of theirs is still open (OPEN or RESIT) in another session, so they stay in it (a resit, an
   appeal, a decision pending); otherwise the reason it cannot: V733's refusals (NOT_COLLEGE_PROGRAMME, OWN_CALENDAR, NO_ENTRY_SESSION)
   and, unless p_calendar_only, the calendar's and the student's registrations' (NOT_APPROVED, BEFORE_ENTRY, TOO_FAR_BEHIND,
   BEHIND_YOUR_REGISTRATION, LEVEL_REGISTERED_ELSEWHERE, REGISTERED_AT_ANOTHER_LEVEL — an act on many students never places one where
   the rules a student is held to would refuse it; one student's exception is an office's on the MBBS Academic Sessions desk). The
   session roll-over passes p_calendar_only: it moves a cohort one session on as V733 moves every student in a session of their own. */
CREATE FUNCTION college.member_move_check(p_student uuid, p_target text, p_calendar_only boolean DEFAULT false) RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE v_ref text := people.study_session_refusal(p_student); v_uni text := policy.university_current_session();
        v_to text := coalesce(p_target, v_uni); o record;
BEGIN
    IF v_ref = 'NOT_STUDYING' THEN RETURN 'NOT_STUDYING'; END IF;
    IF v_ref IS NOT NULL THEN RETURN v_ref; END IF;
    -- p_target NULL: no session of one's own (the University's); a named session is kept as named
    IF people.own_session(p_student) IS NOT DISTINCT FROM p_target THEN RETURN 'ALREADY'; END IF;
    IF EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = p_student AND e.state IN ('OPEN', 'RESIT') AND e.session <> v_to) THEN
        RETURN 'HELD';
    END IF;
    SELECT * INTO o FROM people.study_session_options(p_student) x WHERE x.session = v_to;
    IF NOT FOUND THEN RETURN 'NOT_APPROVED'; END IF;
    IF o.why IN ('BEFORE_ENTRY', 'TOO_FAR_BEHIND') THEN RETURN o.why; END IF;
    IF NOT p_calendar_only AND o.why IS NOT NULL THEN RETURN o.why; END IF;
    RETURN NULL;
END $$;
COMMENT ON FUNCTION college.member_move_check(uuid, text, boolean) IS
  'V810: whether one student may be moved to a session by a cohort''s act — NULL (yes), ALREADY, NOT_STUDYING (nothing is written), HELD (a College year still open in another session keeps them in it) or why not (V733''s refusals and rules; the session roll-over reads the calendar''s alone).';

/* write a session for many students at once — V733's people.study_session_apply, set-based: each student's row (none for the
   University's session), one event each (with the cohort), the past-session fee account marked to be read again, the academic
   positions recomputed once for all; only the students whose session changes are touched */
CREATE FUNCTION college.apply_member_sessions(p_batch uuid, p_ids uuid[], p_target text, p_approval text, p_reason text, p_roll_over_to text, p_act uuid)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who uuid := college.actor(); v_office text := college.actor_office(); v_uni text := policy.university_current_session();
        v_store text := p_target;   -- NULL: no session of one's own (the University's); a named session kept as named
        v_ids uuid[]; n int;
BEGIN
    IF who IS NULL THEN RAISE EXCEPTION 'a session is set by a person' USING ERRCODE = '23514'; END IF;
    -- the students whose stored session changes, locked in id order
    SELECT array_agg(s.id ORDER BY s.id) INTO v_ids
      FROM (SELECT s.id FROM people.student s WHERE s.id = ANY (p_ids) ORDER BY s.id FOR UPDATE) s
      LEFT JOIN people.study_session ss ON ss.student_id = s.id
     WHERE ss.session IS DISTINCT FROM v_store;
    IF v_ids IS NULL THEN RETURN 0; END IF;
    INSERT INTO people.study_session_event (student_id, matric_no, programme_code, from_session, to_session, level, by_person, office, approval, reason, roll_over_to, batch_id)
    SELECT s.id, s.matric_no, s.programme_code, ss.session, v_store, s.current_level, who, v_office, p_approval, nullif(btrim(p_reason), ''), p_roll_over_to, p_batch
      FROM people.student s LEFT JOIN people.study_session ss ON ss.student_id = s.id WHERE s.id = ANY (v_ids);
    INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason)
    SELECT s.id, s.matric_no, 'SESSION_MOVED', p_batch, p_batch, s.current_level, s.current_level, coalesce(ss.session, v_uni), coalesce(v_store, v_uni), p_act, who, v_office, nullif(btrim(p_reason), '')
      FROM people.student s LEFT JOIN people.study_session ss ON ss.student_id = s.id WHERE s.id = ANY (v_ids);
    IF v_store IS NULL THEN
        DELETE FROM people.study_session WHERE student_id = ANY (v_ids);
    ELSE
        INSERT INTO people.study_session (student_id, session, level, set_at, set_by, set_office, approval, reason)
        SELECT s.id, v_store, s.current_level, now(), who, v_office, p_approval, nullif(btrim(p_reason), '') FROM people.student s WHERE s.id = ANY (v_ids)
        ON CONFLICT (student_id) DO UPDATE SET session = EXCLUDED.session, level = EXCLUDED.level, set_at = EXCLUDED.set_at,
               set_by = EXCLUDED.set_by, set_office = EXCLUDED.set_office, approval = EXCLUDED.approval, reason = EXCLUDED.reason;
    END IF;
    INSERT INTO finance.historical_stale (student_id) SELECT unnest(v_ids) ON CONFLICT (student_id) DO UPDATE SET marked_at = now();
    PERFORM people.refresh_academic_positions(v_ids);
    n := cardinality(v_ids);
    RETURN n;
END $$;
COMMENT ON FUNCTION college.apply_member_sessions(uuid, uuid[], text, text, text, text, uuid) IS
  'V810: a cohort''s session written for its students at once, as V733''s people.study_session_apply writes one — the row (none for the University''s session), one people.study_session_event each naming the cohort, a SESSION_MOVED cohort event, the past-session fee account marked stale and the academic positions recomputed once. Only students whose stored session changes are touched.';

-- ── 6 · moving a cohort's members to its session ───────────────────────────────────────────────────────────────────────────────
/* each member of a cohort and how moving them to p_target would stand (NULL: the University's session) */
CREATE FUNCTION college.batch_move_preview(p_batch uuid, p_target text, p_calendar_only boolean DEFAULT false)
RETURNS TABLE(student_id uuid, matric_no text, name text, level integer, status text, own_session text, outcome text, why text)
LANGUAGE sql STABLE AS $$
    SELECT s.id, s.matric_no, s.surname || ', ' || s.other_names, s.current_level, s.status,
           coalesce(people.own_session(s.id), policy.university_current_session()),
           CASE WHEN c.v IS NULL THEN 'MOVE' WHEN c.v IN ('ALREADY', 'HELD', 'NOT_STUDYING') THEN c.v ELSE 'BLOCKED' END,
           CASE WHEN c.v IS NULL OR c.v IN ('ALREADY', 'NOT_STUDYING') THEN NULL ELSE c.v END
      FROM college.batch_member bm JOIN people.student s ON s.id = bm.student_id
      CROSS JOIN LATERAL (SELECT college.member_move_check(s.id, p_target, p_calendar_only) AS v) c
     WHERE bm.batch_id = p_batch
     ORDER BY s.current_level, s.surname, s.other_names;
$$;

/* move a cohort's members to p_target: MOVE written, HELD recorded (they stay), NOT_STUDYING untouched; while any member is
   BLOCKED nothing moves when p_refuse_blocked (an act of an officer: all or nothing) — the roll-over records them OUT_OF_STEP */
CREATE FUNCTION college.batch_move_members(p_batch uuid, p_target text, p_calendar_only boolean, p_approval text, p_reason text,
                                           p_roll_over_to text, p_act uuid, p_refuse_blocked boolean) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v_move uuid[]; v_held uuid[]; v_blocked uuid[]; v_why jsonb; n_already int; n_ns int; v_moved int := 0;
        who uuid := college.actor(); v_office text := college.actor_office(); v_uni text := policy.university_current_session();
BEGIN
    SELECT array_agg(p.student_id) FILTER (WHERE p.outcome = 'MOVE'),
           array_agg(p.student_id) FILTER (WHERE p.outcome = 'HELD'),
           array_agg(p.student_id) FILTER (WHERE p.outcome = 'BLOCKED'),
           count(*) FILTER (WHERE p.outcome = 'ALREADY'), count(*) FILTER (WHERE p.outcome = 'NOT_STUDYING')
      INTO v_move, v_held, v_blocked, n_already, n_ns
      FROM college.batch_move_preview(p_batch, p_target, p_calendar_only) p;
    SELECT coalesce(jsonb_object_agg(w.why, w.n), '{}'::jsonb) INTO v_why
      FROM (SELECT p.why, count(*) AS n FROM college.batch_move_preview(p_batch, p_target, p_calendar_only) p WHERE p.outcome = 'BLOCKED' GROUP BY p.why) w;
    IF p_refuse_blocked AND v_blocked IS NOT NULL THEN
        RAISE EXCEPTION 'COHORT_MEMBERS_CANNOT_MOVE: % member(s) of the cohort cannot stand in % (%); nothing was moved',
            cardinality(v_blocked), coalesce(p_target, v_uni || ' (the University''s session)'), v_why::text USING ERRCODE = '23514',
            HINT = 'Open the preview: transfer or remove those students first, or choose another session.';
    END IF;
    IF v_move IS NOT NULL THEN
        v_moved := college.apply_member_sessions(p_batch, v_move, p_target, p_approval, p_reason, p_roll_over_to, p_act);
    END IF;
    INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
    SELECT s.id, s.matric_no, CASE WHEN x.k = 'H' THEN 'HELD' ELSE 'OUT_OF_STEP' END, p_batch, p_batch, s.current_level, s.current_level,
           coalesce(people.own_session(s.id), v_uni), coalesce(p_target, v_uni), p_act, who, v_office, nullif(btrim(p_reason), ''),
           CASE WHEN x.k = 'H' THEN 'a College year still open in another session keeps the student in it'
                ELSE 'not moved with the cohort: ' || college.member_move_check(s.id, p_target, p_calendar_only) END
      FROM (SELECT unnest(v_held) AS id, 'H' AS k UNION ALL SELECT unnest(v_blocked), 'B') x JOIN people.student s ON s.id = x.id;
    RETURN jsonb_build_object('moved', v_moved, 'already', n_already, 'held', coalesce(cardinality(v_held), 0),
                              'notStudying', n_ns, 'blocked', coalesce(cardinality(v_blocked), 0), 'blockedWhy', v_why);
END $$;

-- ── 7 · a cohort: created, changed, its status ─────────────────────────────────────────────────────────────────────────────────
/* the session asked for a cohort or the MBBS session, as stored: NULL (or 'UNIVERSITY', or the University's current session's name)
   is the University's session; any other must be an approved session (college.session_options) */
CREATE FUNCTION college.session_asked(p_programme text, p_entry text, p_session text) RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE v text := nullif(upper(btrim(coalesce(p_session, ''))), ''); o record;
BEGIN
    IF v IS NULL OR v = 'UNIVERSITY' OR v = policy.university_current_session() THEN RETURN NULL; END IF;
    SELECT * INTO o FROM college.session_options(p_programme, p_entry) x WHERE x.session = v;
    IF NOT FOUND OR NOT o.selectable THEN
        RAISE EXCEPTION 'COHORT_SESSION_NOT_APPROVED: % is not a session % may stand in (%)', v, coalesce('a cohort entering in ' || p_entry, 'the MBBS session'),
            coalesce(o.why, 'not on the calendar as current or completed, or later than the University''s current session') USING ERRCODE = '23514',
            HINT = 'The University''s current session or a current or completed session before it, within the programme''s allowance behind it.';
    END IF;
    RETURN v;
END $$;

CREATE FUNCTION college.batch_json(p_batch uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('code', b.code, 'name', b.name, 'programme', b.programme_code, 'entrySession', b.entry_session,
                              'admissionYear', b.admission_year, 'session', coalesce(b.session, 'UNIVERSITY'), 'followsMbbsSession', b.follows_programme,
                              'level', b.level, 'expectedGraduationYear', b.expected_graduation_year, 'description', b.description, 'status', b.status)
      FROM college.batch b WHERE b.id = p_batch
$$;

CREATE FUNCTION college.create_batch(p_code text, p_name text, p_programme text, p_entry_session text, p_admission_year integer, p_level integer,
                                     p_session text, p_follows boolean, p_expected_graduation integer, p_description text, p_reason text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid; v_code text := upper(btrim(coalesce(p_code, ''))); v_name text := btrim(coalesce(p_name, '')); v_session text;
        v_entry text := btrim(coalesce(p_entry_session, ''));
BEGIN
    PERFORM college.batch_lock();
    IF NOT EXISTS (SELECT 1 FROM college.programme_rule r WHERE r.programme_code = p_programme) THEN
        RAISE EXCEPTION 'COHORT_NOT_COLLEGE_PROGRAMME: cohorts are kept for a programme the College runs on its own calendar (MBBS)' USING ERRCODE = '23514';
    END IF;
    PERFORM college.batch_may(p_programme, 'WRITE', p_reason);
    IF v_entry !~ '^\d{4}/\d{4}$' OR split_part(v_entry, '/', 2)::int <> split_part(v_entry, '/', 1)::int + 1 THEN
        RAISE EXCEPTION 'COHORT_ENTRY_SESSION: the entry session is written YYYY/YYYY (2021/2022)' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM college.batch b WHERE b.code = v_code) THEN
        RAISE EXCEPTION 'COHORT_CODE_TAKEN: another cohort is coded %', v_code USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM college.batch b WHERE lower(btrim(b.name)) = lower(v_name)) THEN
        RAISE EXCEPTION 'COHORT_NAME_TAKEN: another cohort is named %', v_name USING ERRCODE = '23514';
    END IF;
    v_session := CASE WHEN coalesce(p_follows, false) THEN (SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = p_programme)
                      ELSE college.session_asked(p_programme, v_entry, p_session) END;
    IF v_session IS NOT NULL AND v_session < v_entry THEN
        RAISE EXCEPTION 'COHORT_SESSION_NOT_APPROVED: the MBBS session % is before the cohort''s entry session %', v_session, v_entry USING ERRCODE = '23514';
    END IF;
    INSERT INTO college.batch (code, name, programme_code, entry_session, admission_year, session, follows_programme, level, expected_graduation_year,
                               description, created_by, created_office, updated_by, updated_office)
    VALUES (v_code, v_name, p_programme, v_entry, coalesce(p_admission_year, split_part(v_entry, '/', 1)::int), v_session, coalesce(p_follows, false),
            p_level, p_expected_graduation, nullif(btrim(coalesce(p_description, '')), ''), college.actor(), college.actor_office(), college.actor(), college.actor_office())
    RETURNING id INTO v_id;
    INSERT INTO college.batch_act (batch_id, kind, after, reason, by_person, office)
    VALUES (v_id, 'CREATE', college.batch_json(v_id), btrim(p_reason), college.actor(), college.actor_office());
    RETURN v_id;
EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    IF SQLERRM LIKE 'COHORT_%' OR SQLERRM LIKE 'COLLEGE_%' THEN RAISE; END IF;
    RAISE EXCEPTION 'COHORT_INVALID: %', SQLERRM USING ERRCODE = '23514',
        HINT = 'A code of 2 to 30 capital letters, digits or / _ . -; a name of 3 to 120 characters; a level of 100 to 600; an expected graduation year after the admission year.';
END $$;
COMMENT ON FUNCTION college.create_batch(text, text, text, text, integer, integer, text, boolean, integer, text, text) IS
  'V810: a new MBBS cohort — its code and name (each unique), programme (one the College runs), entry session and admission year, session (the MBBS session it follows, the University''s, or an approved session behind it), level, expected graduation year and description; recorded (college.batch_act CREATE).';

CREATE FUNCTION college.update_batch(p_batch uuid, p_code text, p_name text, p_entry_session text, p_admission_year integer, p_level integer,
                                     p_expected_graduation integer, p_description text, p_expected timestamptz, p_reason text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_before jsonb; v_code text := upper(btrim(coalesce(p_code, ''))); v_name text := btrim(coalesce(p_name, ''));
        v_entry text := btrim(coalesce(p_entry_session, ''));
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF p_expected IS NOT NULL AND b.updated_at <> p_expected THEN
        RAISE EXCEPTION 'COHORT_CHANGED: the cohort was changed by someone else since it was opened; open it again' USING ERRCODE = '23514';
    END IF;
    IF b.status = 'ARCHIVED' THEN RAISE EXCEPTION 'COHORT_ARCHIVED: an archived cohort is kept as it was; make it active or inactive first' USING ERRCODE = '23514'; END IF;
    IF EXISTS (SELECT 1 FROM college.batch x WHERE x.code = v_code AND x.id <> p_batch) THEN
        RAISE EXCEPTION 'COHORT_CODE_TAKEN: another cohort is coded %', v_code USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM college.batch x WHERE lower(btrim(x.name)) = lower(v_name) AND x.id <> p_batch) THEN
        RAISE EXCEPTION 'COHORT_NAME_TAKEN: another cohort is named %', v_name USING ERRCODE = '23514';
    END IF;
    IF p_level IS NOT NULL AND p_level <> b.level AND EXISTS (SELECT 1 FROM college.batch_member m WHERE m.batch_id = p_batch) THEN
        RAISE EXCEPTION 'COHORT_LEVEL_BY_PROMOTION: a cohort with students moves up a level by its promotion (the Board decides)' USING ERRCODE = '23514';
    END IF;
    IF v_entry !~ '^\d{4}/\d{4}$' THEN RAISE EXCEPTION 'COHORT_ENTRY_SESSION: the entry session is written YYYY/YYYY' USING ERRCODE = '23514'; END IF;
    IF b.session IS NOT NULL AND b.session < v_entry THEN
        RAISE EXCEPTION 'COHORT_ENTRY_SESSION: the cohort stands in %, before the entry session %', b.session, v_entry USING ERRCODE = '23514';
    END IF;
    v_before := college.batch_json(p_batch);
    UPDATE college.batch SET code = v_code, name = v_name, entry_session = v_entry, admission_year = coalesce(p_admission_year, admission_year),
           level = coalesce(p_level, level), expected_graduation_year = p_expected_graduation, description = nullif(btrim(coalesce(p_description, '')), ''),
           updated_at = clock_timestamp(), updated_by = college.actor(), updated_office = college.actor_office()
     WHERE id = p_batch;
    INSERT INTO college.batch_act (batch_id, kind, before, after, reason, by_person, office)
    VALUES (p_batch, 'UPDATE', v_before, college.batch_json(p_batch), btrim(p_reason), college.actor(), college.actor_office());
    RETURN college.batch_json(p_batch);
EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    IF SQLERRM LIKE 'COHORT_%' OR SQLERRM LIKE 'COLLEGE_%' THEN RAISE; END IF;
    RAISE EXCEPTION 'COHORT_INVALID: %', SQLERRM USING ERRCODE = '23514';
END $$;

/* ACTIVE (its session governs its members), INACTIVE or ARCHIVED (kept as it is; its members are free); made ACTIVE again, its
   members are brought to its session first — all or nothing */
CREATE FUNCTION college.set_batch_status(p_batch uuid, p_status text, p_expected timestamptz, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; v_moved jsonb := '{}'::jsonb; v_to text := upper(btrim(coalesce(p_status, '')));
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF p_expected IS NOT NULL AND b.updated_at <> p_expected THEN
        RAISE EXCEPTION 'COHORT_CHANGED: the cohort was changed by someone else since it was opened; open it again' USING ERRCODE = '23514';
    END IF;
    IF v_to NOT IN ('ACTIVE', 'INACTIVE', 'ARCHIVED') THEN RAISE EXCEPTION 'COHORT_STATUS: ACTIVE, INACTIVE or ARCHIVED' USING ERRCODE = '23514'; END IF;
    IF v_to = b.status THEN RAISE EXCEPTION 'COHORT_UNCHANGED: the cohort is already %', lower(v_to) USING ERRCODE = '23514'; END IF;
    INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
    VALUES (p_batch, 'STATUS', jsonb_build_object('status', b.status), btrim(p_reason), college.actor(), college.actor_office()) RETURNING id INTO v_act;
    IF v_to = 'ACTIVE' THEN
        v_moved := college.batch_move_members(p_batch, b.session, false, 'COHORT', p_reason, NULL, v_act, true);
    END IF;
    UPDATE college.batch SET status = v_to, updated_at = clock_timestamp(), updated_by = college.actor(), updated_office = college.actor_office() WHERE id = p_batch;
    RETURN jsonb_build_object('act', v_act, 'status', v_to, 'members', v_moved);
END $$;

-- ── 8 · students into, between and out of cohorts ──────────────────────────────────────────────────────────────────────────────
/* each student asked and how assigning them to the cohort would stand: JOIN, TRANSFER (from another cohort), ALREADY (in it), or
   REFUSED with why; with how their session would stand (MOVE, ALREADY, HELD, NOT_STUDYING) and a warning (LEVEL_DIFFERS) */
CREATE FUNCTION college.batch_assign_preview(p_batch uuid, p_ids uuid[], p_transfer boolean)
RETURNS TABLE(student_id uuid, matric_no text, admission_no text, name text, level integer, status text, from_batch uuid, from_batch_name text,
              own_session text, outcome text, why text, session_outcome text, warning text)
LANGUAGE sql STABLE AS $$
    WITH b AS (SELECT * FROM college.batch WHERE id = p_batch),
         ids AS (SELECT DISTINCT x AS id FROM unnest(p_ids) x WHERE x IS NOT NULL),
         lv AS (SELECT college.acting_level() AS mine)
    SELECT i.id, s.matric_no, s.admission_no, s.surname || ', ' || s.other_names, s.current_level, s.status, bm.batch_id, ob.name,
           coalesce(people.own_session(s.id), policy.university_current_session()),
           CASE WHEN r.why IS NOT NULL THEN 'REFUSED' WHEN bm.batch_id = b.id THEN 'ALREADY' WHEN bm.batch_id IS NOT NULL THEN 'TRANSFER' ELSE 'JOIN' END,
           r.why,
           CASE WHEN r.why IS NULL AND bm.batch_id IS DISTINCT FROM b.id THEN coalesce(m.v, 'MOVE') END,
           CASE WHEN s.current_level IS DISTINCT FROM b.level THEN 'LEVEL_DIFFERS' END
      FROM ids i CROSS JOIN b CROSS JOIN lv
      LEFT JOIN people.student s ON s.id = i.id
      LEFT JOIN college.batch_member bm ON bm.student_id = i.id
      LEFT JOIN college.batch ob ON ob.id = bm.batch_id
      CROSS JOIN LATERAL (SELECT CASE WHEN s.id IS NULL OR bm.batch_id = b.id THEN NULL
                                      ELSE college.member_move_check(s.id, b.session) END AS v) m0
      CROSS JOIN LATERAL (SELECT CASE WHEN m0.v IN ('ALREADY', 'HELD', 'NOT_STUDYING') THEN m0.v END AS v) m
      CROSS JOIN LATERAL (SELECT CASE
            WHEN s.id IS NULL THEN 'NO_STUDENT'
            WHEN bm.batch_id = b.id THEN NULL
            WHEN s.duplicate_of IS NOT NULL THEN 'DUPLICATE_RECORD'
            WHEN s.programme_code IS DISTINCT FROM b.programme_code THEN 'NOT_THE_PROGRAMME'
            WHEN lv.mine IS NOT NULL AND (s.current_level <> lv.mine OR coalesce(ob.level, lv.mine) <> lv.mine) THEN 'LEVEL_NOT_YOURS'
            WHEN bm.batch_id IS NOT NULL AND NOT p_transfer THEN 'IN_ANOTHER_COHORT'
            WHEN m0.v IS NOT NULL AND m0.v NOT IN ('ALREADY', 'HELD', 'NOT_STUDYING') THEN m0.v
        END AS why) r
     ORDER BY 10, s.current_level, s.surname, s.other_names;
$$;
COMMENT ON FUNCTION college.batch_assign_preview(uuid, uuid[], boolean) IS
  'V810: the preview of assigning (or transferring) students to a cohort — each student, the cohort they are in now, JOIN / TRANSFER / ALREADY / REFUSED (NO_STUDENT, DUPLICATE_RECORD, NOT_THE_PROGRAMME, LEVEL_NOT_YOURS for the MBBS Coordinator, IN_ANOTHER_COHORT, V733''s refusals, a session the rules refuse them), how their session would stand and LEVEL_DIFFERS where their level is not the cohort''s.';

CREATE FUNCTION college.batch_assign(p_batch uuid, p_ids uuid[], p_transfer boolean, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; v_join uuid[]; v_move uuid[]; v_held uuid[]; n_joined int := 0; n_transferred int := 0; v_moved int := 0;
        v_refused jsonb; n_already int; n_refused int; n_ns int; who uuid := college.actor(); v_office text := college.actor_office();
        v_uni text := policy.university_current_session();
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'MEMBERS', p_reason);
    IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'COHORT_NOT_ACTIVE: students join an active cohort; this one is %', lower(b.status) USING ERRCODE = '23514'; END IF;
    IF college.acting_level() IS NOT NULL AND b.level <> college.acting_level() THEN
        RAISE EXCEPTION 'COHORT_NOT_YOUR_LEVEL: the MBBS Coordinator moves students of their own level (%) only; this cohort is at % Level', college.acting_level(), b.level USING ERRCODE = '23514';
    END IF;
    IF coalesce(cardinality(p_ids), 0) = 0 THEN RAISE EXCEPTION 'COHORT_NO_STUDENTS: choose the students first' USING ERRCODE = '23514'; END IF;
    IF cardinality(p_ids) > 3000 THEN RAISE EXCEPTION 'COHORT_TOO_MANY: at most 3,000 students in one act (% chosen)', cardinality(p_ids) USING ERRCODE = '23514'; END IF;
    INSERT INTO college.batch_act (batch_id, kind, reason, by_person, office)
    VALUES (p_batch, CASE WHEN p_transfer THEN 'TRANSFER' ELSE 'ASSIGN' END, btrim(p_reason), who, v_office) RETURNING id INTO v_act;
    -- the preview, read once
    CREATE TEMP TABLE v810_pv ON COMMIT DROP AS SELECT * FROM college.batch_assign_preview(p_batch, p_ids, p_transfer);
    SELECT array_agg(p.student_id ORDER BY p.student_id) FILTER (WHERE p.outcome IN ('JOIN', 'TRANSFER')),
           array_agg(p.student_id) FILTER (WHERE p.outcome IN ('JOIN', 'TRANSFER') AND p.session_outcome = 'MOVE'),
           array_agg(p.student_id) FILTER (WHERE p.outcome IN ('JOIN', 'TRANSFER') AND p.session_outcome = 'HELD'),
           count(*) FILTER (WHERE p.outcome = 'JOIN'), count(*) FILTER (WHERE p.outcome = 'TRANSFER'),
           count(*) FILTER (WHERE p.outcome = 'ALREADY'), count(*) FILTER (WHERE p.outcome = 'REFUSED'),
           count(*) FILTER (WHERE p.outcome IN ('JOIN', 'TRANSFER') AND p.session_outcome = 'NOT_STUDYING')
      INTO v_join, v_move, v_held, n_joined, n_transferred, n_already, n_refused, n_ns FROM v810_pv p;
    SELECT coalesce(jsonb_agg(jsonb_build_object('student', x.student_id, 'matric', x.matric_no, 'name', x.name, 'why', x.why) ORDER BY x.name), '[]'::jsonb)
      INTO v_refused FROM (SELECT * FROM v810_pv p WHERE p.outcome = 'REFUSED' ORDER BY p.name LIMIT 200) x;
    IF v_join IS NOT NULL THEN
        -- the cohorts students are transferred from are locked too (in id order), so no act on them reads a half-moved member
        PERFORM 1 FROM college.batch ob WHERE ob.id IN (SELECT p.from_batch FROM v810_pv p WHERE p.outcome = 'TRANSFER') ORDER BY ob.id FOR UPDATE;
        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason)
        SELECT p.student_id, p.matric_no, CASE WHEN p.outcome = 'TRANSFER' THEN 'TRANSFERRED' ELSE 'ASSIGNED' END, p.from_batch, p_batch, p.level, p.level,
               p.own_session, p.own_session, v_act, who, v_office, btrim(p_reason)
          FROM v810_pv p WHERE p.outcome IN ('JOIN', 'TRANSFER');
        INSERT INTO college.batch_member (student_id, batch_id, joined_at, joined_by, joined_office, reason, act_id)
        SELECT unnest(v_join), p_batch, now(), who, v_office, btrim(p_reason), v_act
        ON CONFLICT (student_id) DO UPDATE SET batch_id = EXCLUDED.batch_id, joined_at = EXCLUDED.joined_at, joined_by = EXCLUDED.joined_by,
               joined_office = EXCLUDED.joined_office, reason = EXCLUDED.reason, act_id = EXCLUDED.act_id;
    END IF;
    IF v_move IS NOT NULL THEN
        v_moved := college.apply_member_sessions(p_batch, v_move, b.session, 'COHORT', p_reason, NULL, v_act);
    END IF;
    IF v_held IS NOT NULL THEN
        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
        SELECT s.id, s.matric_no, 'HELD', p_batch, p_batch, s.current_level, s.current_level, coalesce(people.own_session(s.id), v_uni), coalesce(b.session, v_uni),
               v_act, who, v_office, btrim(p_reason), 'a College year still open in another session keeps the student in it'
          FROM people.student s WHERE s.id = ANY (v_held);
    END IF;
    UPDATE college.batch_act SET counts = jsonb_build_object('asked', cardinality(p_ids), 'joined', n_joined, 'transferred', n_transferred,
               'already', n_already, 'refused', n_refused, 'sessionMoved', v_moved, 'held', coalesce(cardinality(v_held), 0), 'notStudying', n_ns),
           after = jsonb_build_object('refused', v_refused)
     WHERE id = v_act;
    DROP TABLE v810_pv;
    RETURN jsonb_build_object('act', v_act, 'asked', cardinality(p_ids), 'joined', n_joined, 'transferred', n_transferred, 'already', n_already,
                              'refused', n_refused, 'refusedList', v_refused, 'sessionMoved', v_moved, 'held', coalesce(cardinality(v_held), 0),
                              'notStudying', n_ns, 'session', coalesce(b.session, v_uni));
END $$;
COMMENT ON FUNCTION college.batch_assign(uuid, uuid[], boolean, text) IS
  'V810: students assigned (or, with p_transfer, transferred from another cohort) to a cohort in one transaction — the preview''s JOIN and TRANSFER rows join, each recorded (ASSIGNED / TRANSFERRED with the cohort before), their session written to the cohort''s (a College year still open elsewhere holds them: HELD; a student not studying keeps none); REFUSED rows are skipped and listed. Nothing else of the student changes.';

/* students taken out of a cohort: the membership ends (REMOVED); their session stays as it is — theirs and the offices' to change again */
CREATE FUNCTION college.batch_remove(p_batch uuid, p_ids uuid[], p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; n int; v_mine int := college.acting_level();
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'MEMBERS', p_reason);
    IF v_mine IS NOT NULL AND b.level <> v_mine THEN
        RAISE EXCEPTION 'COHORT_NOT_YOUR_LEVEL: the MBBS Coordinator moves students of their own level (%) only; this cohort is at % Level', v_mine, b.level USING ERRCODE = '23514';
    END IF;
    INSERT INTO college.batch_act (batch_id, kind, reason, by_person, office) VALUES (p_batch, 'REMOVE', btrim(p_reason), college.actor(), college.actor_office())
    RETURNING id INTO v_act;
    WITH gone AS (
        DELETE FROM college.batch_member m USING people.student s
         WHERE m.batch_id = p_batch AND m.student_id = ANY (p_ids) AND s.id = m.student_id AND (v_mine IS NULL OR s.current_level = v_mine)
        RETURNING m.student_id, s.matric_no, s.current_level)
    INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason)
    SELECT g.student_id, g.matric_no, 'REMOVED', p_batch, g.current_level, g.current_level, people.own_session(g.student_id), people.own_session(g.student_id),
           v_act, college.actor(), college.actor_office(), btrim(p_reason)
      FROM gone g;
    GET DIAGNOSTICS n = ROW_COUNT;
    UPDATE college.batch_act SET counts = jsonb_build_object('asked', coalesce(cardinality(p_ids), 0), 'removed', n) WHERE id = v_act;
    RETURN jsonb_build_object('act', v_act, 'asked', coalesce(cardinality(p_ids), 0), 'removed', n);
END $$;

-- ── 9 · a cohort's session ─────────────────────────────────────────────────────────────────────────────────────────────────────
/* the cohort's session set (p_follows: the MBBS session, whatever it is), its studying members moved with it — all or nothing */
CREATE FUNCTION college.set_batch_session(p_batch uuid, p_session text, p_follows boolean, p_expected timestamptz, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_to text; v_act uuid; v_moved jsonb;
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF p_expected IS NOT NULL AND b.updated_at <> p_expected THEN
        RAISE EXCEPTION 'COHORT_CHANGED: the cohort was changed by someone else since it was opened; open it again' USING ERRCODE = '23514';
    END IF;
    IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'COHORT_NOT_ACTIVE: an inactive or archived cohort keeps its session' USING ERRCODE = '23514'; END IF;
    v_to := CASE WHEN coalesce(p_follows, false) THEN (SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = b.programme_code)
                 ELSE college.session_asked(b.programme_code, b.entry_session, p_session) END;
    IF v_to IS NOT NULL AND v_to < b.entry_session THEN
        RAISE EXCEPTION 'COHORT_SESSION_NOT_APPROVED: % is before the cohort''s entry session %', v_to, b.entry_session USING ERRCODE = '23514';
    END IF;
    IF v_to IS NOT DISTINCT FROM b.session AND coalesce(p_follows, false) = b.follows_programme THEN
        RAISE EXCEPTION 'COHORT_UNCHANGED: the cohort already stands in %', coalesce(v_to, policy.university_current_session() || ' (the University''s session)') USING ERRCODE = '23514';
    END IF;
    INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
    VALUES (p_batch, 'SESSION', jsonb_build_object('session', coalesce(b.session, 'UNIVERSITY'), 'followsMbbsSession', b.follows_programme), btrim(p_reason),
            college.actor(), college.actor_office()) RETURNING id INTO v_act;
    v_moved := college.batch_move_members(p_batch, v_to, false, 'COHORT', p_reason, NULL, v_act, true);
    UPDATE college.batch SET session = v_to, follows_programme = coalesce(p_follows, false), updated_at = clock_timestamp(),
           updated_by = college.actor(), updated_office = college.actor_office() WHERE id = p_batch;
    UPDATE college.batch_act SET after = jsonb_build_object('session', coalesce(v_to, 'UNIVERSITY'), 'followsMbbsSession', coalesce(p_follows, false)), counts = v_moved
     WHERE id = v_act;
    RETURN jsonb_build_object('act', v_act, 'session', coalesce(v_to, policy.university_current_session()), 'own', v_to IS NOT NULL, 'members', v_moved);
END $$;
COMMENT ON FUNCTION college.set_batch_session(uuid, text, boolean, timestamptz, text) IS
  'V810: a cohort''s session set — the MBBS session it follows, the University''s, or an approved session behind it — and every studying member moved with it in one transaction (people.study_session, COHORT); refused while any member cannot stand in it by the rules a student is held to (COHORT_MEMBERS_CANNOT_MOVE); a member whose College year is still open elsewhere stays (HELD, recorded).';

-- ── 10 · the MBBS session: set, planned, its allowance ─────────────────────────────────────────────────────────────────────────
CREATE FUNCTION college.programme_session_may(p_reason text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF college.actor() IS NULL THEN RAISE EXCEPTION 'the MBBS session is set by a person' USING ERRCODE = '23514'; END IF;
    IF coalesce(college.actor_office(), '') NOT IN ('academic', 'registrar', 'dregistrar', 'provost', 'collegesecretary', 'super') THEN
        RAISE EXCEPTION 'MBBS_SESSION_OFFICE: the MBBS session is set by the College (the Provost, the College Secretary), the Academic Office or the Registry' USING ERRCODE = '23514';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'MBBS_SESSION_REASON: a change of the MBBS session says why (ten characters or more)' USING ERRCODE = '23514';
    END IF;
    PERFORM set_config('moaum.reason', left(btrim(p_reason), 500), true);
END $$;

/* what setting the MBBS session would do: the cohorts that follow it, each member's outcome counted, and the MBBS students it would
   NOT move (in no cohort, or in a cohort with its own session) — the confirmation says all of it */
CREATE FUNCTION college.programme_session_preview(p_programme text, p_session text) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE v_to text := college.session_asked(p_programme, NULL, p_session); v_uni text := policy.university_current_session(); v jsonb;
BEGIN
    SELECT jsonb_build_object(
        'programme', p_programme,
        'current', coalesce((SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = p_programme), v_uni),
        'currentOwn', (SELECT ps.session IS NOT NULL FROM college.programme_session ps WHERE ps.programme_code = p_programme),
        'target', coalesce(v_to, v_uni), 'targetOwn', v_to IS NOT NULL, 'university', v_uni,
        'cohorts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.name, 'level', b.level,
                                     'session', coalesce(b.session, v_uni), 'moves', c.moves, 'already', c.already, 'held', c.held,
                                     'notStudying', c.ns, 'blocked', c.blocked, 'blockedWhy', c.why) ORDER BY b.level, b.name)
                               FROM college.batch b
                               CROSS JOIN LATERAL (SELECT count(*) FILTER (WHERE p.outcome = 'MOVE') AS moves, count(*) FILTER (WHERE p.outcome = 'ALREADY') AS already,
                                                          count(*) FILTER (WHERE p.outcome = 'HELD') AS held, count(*) FILTER (WHERE p.outcome = 'NOT_STUDYING') AS ns,
                                                          count(*) FILTER (WHERE p.outcome = 'BLOCKED') AS blocked,
                                                          (SELECT jsonb_object_agg(q.why, q.n) FROM (SELECT p2.why, count(*) AS n FROM college.batch_move_preview(b.id, v_to) p2
                                                                                                     WHERE p2.outcome = 'BLOCKED' GROUP BY p2.why) q) AS why
                                                     FROM college.batch_move_preview(b.id, v_to) p) c
                              WHERE b.programme_code = p_programme AND b.status = 'ACTIVE' AND b.follows_programme), '[]'::jsonb),
        'otherCohorts', (SELECT count(*) FROM college.batch b WHERE b.programme_code = p_programme AND b.status = 'ACTIVE' AND NOT b.follows_programme),
        'inOtherCohorts', (SELECT count(*) FROM college.batch_member m JOIN college.batch b ON b.id = m.batch_id JOIN people.student s ON s.id = m.student_id
                            WHERE b.programme_code = p_programme AND b.status = 'ACTIVE' AND NOT b.follows_programme AND s.status IN ('ACTIVE', 'PROBATION')),
        'inNoCohort', (SELECT count(*) FROM people.student s WHERE s.programme_code = p_programme AND s.status IN ('ACTIVE', 'PROBATION')
                          AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE') AND s.duplicate_of IS NULL AND college.batch_of(s.id) IS NULL))
      INTO v;
    RETURN v;
END $$;

CREATE FUNCTION college.set_programme_session(p_programme text, p_session text, p_expected text, p_acknowledge boolean, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ps college.programme_session; v_to text; v_uni text := policy.university_current_session(); b record; v_moved jsonb; n_b int := 0; n_s int := 0;
        v_pv jsonb; v_cohorts jsonb := '[]'::jsonb; v_act uuid;
BEGIN
    PERFORM college.batch_lock();
    PERFORM college.programme_session_may(p_reason);
    SELECT * INTO ps FROM college.programme_session WHERE programme_code = p_programme FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'MBBS_SESSION_NOT_COLLEGE_PROGRAMME: the College keeps a session of its own for MBBS only' USING ERRCODE = '23514'; END IF;
    IF p_expected IS NOT NULL AND upper(btrim(p_expected)) <> coalesce(ps.session, 'UNIVERSITY') THEN
        RAISE EXCEPTION 'MBBS_SESSION_MOVED: the MBBS session was changed by someone else (it is now %); open it again', coalesce(ps.session, v_uni || ', the University''s') USING ERRCODE = '23514';
    END IF;
    v_to := college.session_asked(p_programme, NULL, p_session);
    IF v_to IS NOT DISTINCT FROM ps.session THEN
        RAISE EXCEPTION 'MBBS_SESSION_UNCHANGED: the MBBS session is already %', coalesce(v_to, v_uni || ' (the University''s)') USING ERRCODE = '23514';
    END IF;
    v_pv := college.programme_session_preview(p_programme, p_session);
    IF NOT coalesce(p_acknowledge, false)
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_pv->'cohorts') c WHERE (c->>'moves')::int > 0) THEN
        RAISE EXCEPTION 'MBBS_SESSION_MOVES_NOBODY: no student would move — % studying MBBS student(s) are in no cohort and % in cohorts with a session of their own; a student moves with a cohort that follows the MBBS session',
            v_pv->>'inNoCohort', v_pv->>'inOtherCohorts' USING ERRCODE = '23514',
            HINT = 'Assign the students to cohorts that follow the MBBS session first, or confirm that the MBBS session alone changes.';
    END IF;
    FOR b IN SELECT * FROM college.batch x WHERE x.programme_code = p_programme AND x.status = 'ACTIVE' AND x.follows_programme ORDER BY x.id FOR UPDATE LOOP
        IF v_to IS NOT NULL AND v_to < b.entry_session THEN
            RAISE EXCEPTION 'COHORT_SESSION_NOT_APPROVED: the cohort % (entry %) follows the MBBS session and cannot stand in %; set its own session first', b.name, b.entry_session, v_to
                USING ERRCODE = '23514';
        END IF;
        INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
        VALUES (b.id, 'MBBS_SESSION', jsonb_build_object('session', coalesce(b.session, 'UNIVERSITY')), btrim(p_reason), college.actor(), college.actor_office())
        RETURNING id INTO v_act;
        v_moved := college.batch_move_members(b.id, v_to, false, 'COHORT', p_reason, NULL, v_act, true);
        UPDATE college.batch SET session = v_to, updated_at = clock_timestamp(), updated_by = college.actor(), updated_office = college.actor_office() WHERE id = b.id;
        UPDATE college.batch_act SET after = jsonb_build_object('session', coalesce(v_to, 'UNIVERSITY')), counts = v_moved WHERE id = v_act;
        n_b := n_b + 1; n_s := n_s + (v_moved->>'moved')::int;
        v_cohorts := v_cohorts || jsonb_build_object('id', b.id, 'name', b.name, 'members', v_moved);
    END LOOP;
    UPDATE college.programme_session SET session = v_to, set_at = now(), set_by = college.actor(), set_office = college.actor_office(), reason = btrim(p_reason)
     WHERE programme_code = p_programme;
    INSERT INTO college.programme_session_event (programme_code, kind, from_session, to_session, batches_moved, students_moved, university, by_person, office, reason)
    VALUES (p_programme, 'SET', ps.session, v_to, n_b, n_s, v_uni, college.actor(), college.actor_office(), btrim(p_reason));
    RETURN jsonb_build_object('session', coalesce(v_to, v_uni), 'own', v_to IS NOT NULL, 'previous', coalesce(ps.session, v_uni), 'cohortsMoved', n_b,
                              'studentsMoved', n_s, 'cohorts', v_cohorts, 'inNoCohort', (v_pv->>'inNoCohort')::int, 'inOtherCohorts', (v_pv->>'inOtherCohorts')::int);
END $$;
COMMENT ON FUNCTION college.set_programme_session(text, text, text, boolean, text) IS
  'V810: the MBBS session set by the College, the Academic Office or the Registry — the University''s or an approved session behind it (never the University''s own setting); the active cohorts that follow it move with their studying members, all or nothing; the MBBS students in no cohort (or in a cohort with a session of its own) do not move, and when nobody would the act is refused unless acknowledged. Two officers at once: the one whose expected session is no longer the stored one is refused.';

/* how many sessions behind the University's current session a session stands (0: the University's own) */
CREATE FUNCTION college.sessions_behind(p_session text) RETURNS integer LANGUAGE plpgsql STABLE AS $$
DECLARE v_uni text := policy.university_current_session(); k int;
BEGIN
    IF p_session IS NULL OR p_session = v_uni THEN RETURN 0; END IF;
    FOR k IN 1..6 LOOP IF policy.session_before(v_uni, k) = p_session THEN RETURN k; END IF; END LOOP;
    RETURN NULL;
END $$;

CREATE FUNCTION college.set_programme_allowance(p_programme text, p_behind integer, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r college.programme_rule; v_lag int;
BEGIN
    PERFORM college.batch_lock();
    PERFORM college.programme_session_may(p_reason);
    SELECT * INTO r FROM college.programme_rule WHERE programme_code = p_programme FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'MBBS_SESSION_NOT_COLLEGE_PROGRAMME: the College keeps a session of its own for MBBS only' USING ERRCODE = '23514'; END IF;
    IF p_behind IS NULL OR p_behind NOT BETWEEN 0 AND 3 THEN RAISE EXCEPTION 'MBBS_ALLOWANCE: 0 to 3 sessions behind the University''s' USING ERRCODE = '23514'; END IF;
    IF p_behind = r.sessions_behind_max THEN RAISE EXCEPTION 'MBBS_ALLOWANCE_UNCHANGED: the allowance is already %', p_behind USING ERRCODE = '23514'; END IF;
    SELECT max(coalesce(college.sessions_behind(x.s), 9)) INTO v_lag FROM (
        SELECT ps.session AS s FROM college.programme_session ps WHERE ps.programme_code = p_programme AND ps.session IS NOT NULL
        UNION ALL SELECT b.session FROM college.batch b WHERE b.programme_code = p_programme AND b.status = 'ACTIVE' AND b.session IS NOT NULL) x;
    IF coalesce(v_lag, 0) > p_behind THEN
        RAISE EXCEPTION 'MBBS_ALLOWANCE_IN_USE: the MBBS session or an active cohort stands % session(s) behind the University''s; the allowance cannot be less', v_lag USING ERRCODE = '23514';
    END IF;
    UPDATE college.programme_rule SET sessions_behind_max = p_behind WHERE programme_code = p_programme;
    INSERT INTO college.programme_session_event (programme_code, kind, behind_from, behind_to, university, by_person, office, reason)
    VALUES (p_programme, 'ALLOWANCE', r.sessions_behind_max, p_behind, policy.university_current_session(), college.actor(), college.actor_office(), btrim(p_reason));
    RETURN jsonb_build_object('behindFrom', r.sessions_behind_max, 'behindTo', p_behind);
END $$;

/* the next MBBS session planned (or the plan cleared: p_planned NULL) — a note on the calendar the College works to; it changes no
   session until the College sets it */
CREATE FUNCTION college.plan_programme_session(p_programme text, p_planned text, p_from date, p_note text, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ps college.programme_session; v text := nullif(btrim(coalesce(p_planned, '')), '');
BEGIN
    PERFORM college.batch_lock();
    PERFORM college.programme_session_may(p_reason);
    SELECT * INTO ps FROM college.programme_session WHERE programme_code = p_programme FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'MBBS_SESSION_NOT_COLLEGE_PROGRAMME: the College keeps a session of its own for MBBS only' USING ERRCODE = '23514'; END IF;
    IF v IS NOT NULL AND (v !~ '^\d{4}/\d{4}$' OR split_part(v, '/', 2)::int <> split_part(v, '/', 1)::int + 1) THEN
        RAISE EXCEPTION 'MBBS_PLAN: a session is written YYYY/YYYY' USING ERRCODE = '23514';
    END IF;
    IF v IS NOT NULL AND v <= college.programme_session_of(p_programme) THEN
        RAISE EXCEPTION 'MBBS_PLAN_NOT_AHEAD: the planned session comes after the MBBS session (%)', college.programme_session_of(p_programme) USING ERRCODE = '23514';
    END IF;
    IF v IS NULL AND ps.planned_session IS NULL THEN RAISE EXCEPTION 'MBBS_PLAN_UNCHANGED: no session is planned' USING ERRCODE = '23514'; END IF;
    UPDATE college.programme_session SET planned_session = v, planned_from = CASE WHEN v IS NULL THEN NULL ELSE p_from END,
           planned_note = CASE WHEN v IS NULL THEN NULL ELSE nullif(btrim(coalesce(p_note, '')), '') END
     WHERE programme_code = p_programme;
    INSERT INTO college.programme_session_event (programme_code, kind, from_session, to_session, planned_session, planned_from, university, by_person, office, reason)
    VALUES (p_programme, CASE WHEN v IS NULL THEN 'PLAN_CLEARED' ELSE 'PLANNED' END, ps.session, ps.session, coalesce(v, ps.planned_session),
            CASE WHEN v IS NULL THEN ps.planned_from ELSE p_from END, policy.university_current_session(), college.actor(), college.actor_office(), btrim(p_reason));
    RETURN jsonb_build_object('planned', v, 'from', p_from);
END $$;

-- ── 11 · a cohort's promotion: the Board decides ───────────────────────────────────────────────────────────────────────────────
/* each member and how the cohort's promotion would stand for them — the owner's word: the Board decides. AT_TARGET: already at the
   next level (the Board's confirmed PROMOTE raises it); PROMOTE: a confirmed PROMOTE (or, at 100 Level, the College's 100 Level rule:
   college.decide_100) and still at the level — ticked; NO_DECISION: no confirmed decision yet — the officer may tick; HELD: a
   confirmed REPEAT, RESIT, WITHDRAW_ADVISED/REQUIRED, APPEAL, CARRY_OVER_PENDING or MIN_YEARS_PENDING (at 100 Level the rule's
   WITHDRAW_ADVISED) — never promoted here; OUT_OF_STEP: at another level; NOT_STUDYING */
CREATE FUNCTION college.batch_promote_preview(p_batch uuid)
RETURNS TABLE(student_id uuid, matric_no text, name text, level integer, status text, decision text, decision_state text, decision_session text,
              outcome text, tick boolean, tickable boolean)
LANGUAGE sql STABLE AS $$
    WITH b AS (SELECT * FROM college.batch WHERE id = p_batch)
    SELECT s.id, s.matric_no, s.surname || ', ' || s.other_names, s.current_level, s.status, d.outcome, d.state, d.session,
           o.outcome, o.outcome = 'PROMOTE', o.outcome IN ('PROMOTE', 'NO_DECISION')
      FROM b JOIN college.batch_member bm ON bm.batch_id = b.id JOIN people.student s ON s.id = bm.student_id
      LEFT JOIN LATERAL (
            SELECT x.outcome, x.state, x.session FROM (
                SELECT pd.outcome, pd.state, pd.session, pd.decided_on, 1 AS k FROM college.progression_decision pd
                 WHERE pd.student_id = s.id AND pd.from_level = b.level AND b.level >= 200
                UNION ALL
                SELECT d1.outcome, 'CONFIRMED', s.entry_session, NULL::date, 2 FROM college.decide_100(s.id) d1
                 WHERE b.level = 100 AND d1.outcome IS NOT NULL) x
             ORDER BY (x.state = 'CONFIRMED') DESC, x.session DESC, x.decided_on DESC NULLS LAST LIMIT 1) d ON true
      CROSS JOIN LATERAL (SELECT CASE
            WHEN s.status NOT IN ('ACTIVE', 'PROBATION') THEN 'NOT_STUDYING'
            WHEN s.current_level = b.level + 100 THEN 'AT_TARGET'
            WHEN s.current_level <> b.level THEN 'OUT_OF_STEP'
            WHEN d.state = 'CONFIRMED' AND d.outcome = 'PROMOTE' THEN 'PROMOTE'
            WHEN d.state = 'CONFIRMED' AND d.outcome IN ('REPEAT', 'RESIT', 'WITHDRAW_ADVISED', 'WITHDRAW_REQUIRED', 'APPEAL', 'CARRY_OVER_PENDING', 'MIN_YEARS_PENDING', 'GRADUATE') THEN 'HELD'
            ELSE 'NO_DECISION' END AS outcome) o
     ORDER BY CASE o.outcome WHEN 'PROMOTE' THEN 1 WHEN 'NO_DECISION' THEN 2 WHEN 'HELD' THEN 3 WHEN 'AT_TARGET' THEN 4 ELSE 5 END, s.surname, s.other_names;
$$;
COMMENT ON FUNCTION college.batch_promote_preview(uuid) IS
  'V810: the preview of a cohort''s promotion — each member, the Board''s decision for the cohort''s level (at 100 Level the College''s 100 Level rule) and AT_TARGET / PROMOTE (ticked) / NO_DECISION (the officer may tick) / HELD (never here) / OUT_OF_STEP / NOT_STUDYING.';

CREATE FUNCTION college.batch_promote(p_batch uuid, p_ticked uuid[], p_expected timestamptz, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; v_final int; v_promote uuid[]; v_done uuid[]; v_capped uuid[]; n_held int; n_at int; n_out int; n_ns int;
        v_def boolean; who uuid := college.actor(); v_office text := college.actor_office(); v_uni text := policy.university_current_session();
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF p_expected IS NOT NULL AND b.updated_at <> p_expected THEN
        RAISE EXCEPTION 'COHORT_CHANGED: the cohort was changed by someone else since it was opened; open it again' USING ERRCODE = '23514';
    END IF;
    IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'COHORT_NOT_ACTIVE: an inactive or archived cohort is not promoted' USING ERRCODE = '23514'; END IF;
    v_final := coalesce(finance.final_level(b.programme_code), 600);
    IF b.level >= v_final THEN
        RAISE EXCEPTION 'COHORT_FINAL_LEVEL: the cohort is in its final year (% Level); the Board''s decisions graduate it', b.level USING ERRCODE = '23514';
    END IF;
    CREATE TEMP TABLE v810_pp ON COMMIT DROP AS SELECT * FROM college.batch_promote_preview(p_batch);
    SELECT array_agg(p.student_id ORDER BY p.student_id) FILTER (WHERE p.tickable AND p.student_id = ANY (coalesce(p_ticked, '{}'::uuid[]))),
           count(*) FILTER (WHERE p.outcome = 'HELD' OR (p.tickable AND NOT p.student_id = ANY (coalesce(p_ticked, '{}'::uuid[])))),
           count(*) FILTER (WHERE p.outcome = 'AT_TARGET'), count(*) FILTER (WHERE p.outcome = 'OUT_OF_STEP'), count(*) FILTER (WHERE p.outcome = 'NOT_STUDYING')
      INTO v_promote, n_held, n_at, n_out, n_ns FROM v810_pp p;
    INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
    VALUES (p_batch, 'PROMOTE', jsonb_build_object('level', b.level), btrim(p_reason), who, v_office) RETURNING id INTO v_act;
    IF v_promote IS NOT NULL THEN
        v_def := people.defer_positions();
        PERFORM 1 FROM people.student s WHERE s.id = ANY (v_promote) ORDER BY s.id FOR UPDATE;
        UPDATE people.student SET current_level = b.level + 100 WHERE id = ANY (v_promote) AND current_level = b.level;
        -- a department hold caps a raise silently (trg_student_hold_level): read the level back
        SELECT array_agg(s.id) FILTER (WHERE s.current_level = b.level + 100), array_agg(s.id) FILTER (WHERE s.current_level <> b.level + 100)
          INTO v_done, v_capped FROM people.student s WHERE s.id = ANY (v_promote);
        IF v_def THEN PERFORM people.refresh_deferred_positions(); END IF;
    END IF;
    INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
    SELECT p.student_id, p.matric_no, CASE WHEN p.student_id = ANY (coalesce(v_done, '{}'::uuid[])) THEN 'PROMOTED' ELSE 'HELD' END, p_batch, p_batch, b.level,
           CASE WHEN p.student_id = ANY (coalesce(v_done, '{}'::uuid[])) THEN b.level + 100 ELSE b.level END,
           coalesce(people.own_session(p.student_id), v_uni), coalesce(people.own_session(p.student_id), v_uni), v_act, who, v_office, btrim(p_reason),
           CASE WHEN p.student_id = ANY (coalesce(v_done, '{}'::uuid[])) THEN coalesce('the Board''s ' || p.decision, 'ticked by the officer, no Board decision')
                WHEN p.student_id = ANY (coalesce(v_capped, '{}'::uuid[])) THEN 'held at the level a department hold allows'
                WHEN p.outcome = 'HELD' THEN 'the Board''s ' || p.decision
                ELSE 'not ticked' END
      FROM v810_pp p WHERE p.outcome IN ('PROMOTE', 'NO_DECISION', 'HELD');
    UPDATE college.batch SET level = b.level + 100, updated_at = clock_timestamp(), updated_by = who, updated_office = v_office WHERE id = p_batch;
    UPDATE college.batch_act SET after = jsonb_build_object('level', b.level + 100),
           counts = jsonb_build_object('promoted', coalesce(cardinality(v_done), 0), 'held', n_held + coalesce(cardinality(v_capped), 0),
                                       'heldByHold', coalesce(cardinality(v_capped), 0), 'atTarget', n_at, 'outOfStep', n_out, 'notStudying', n_ns)
     WHERE id = v_act;
    DROP TABLE v810_pp;
    RETURN jsonb_build_object('act', v_act, 'level', b.level + 100, 'promoted', coalesce(cardinality(v_done), 0), 'held', n_held + coalesce(cardinality(v_capped), 0),
                              'heldByHold', coalesce(cardinality(v_capped), 0), 'atTarget', n_at, 'outOfStep', n_out, 'notStudying', n_ns);
END $$;
COMMENT ON FUNCTION college.batch_promote(uuid, uuid[], timestamptz, text) IS
  'V810: a cohort moves up a level — the members ticked among PROMOTE and NO_DECISION (college.batch_promote_preview) move up with it (a department hold''s cap read back), the Board''s HELD never; each recorded (PROMOTED / HELD with why). The session is not moved here: the cohort''s session moves by its own act or the session roll-over. A cohort in its final year is not promoted (graduation is the Board''s).';

-- ── 12 · a cohort's calendar ───────────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION college.set_batch_semester(p_batch uuid, p_session text, p_ordinal integer, p_starts date, p_ends date, p_reg_opens date, p_reg_closes date,
                                           p_exams_from date, p_exams_to date, p_results_from date, p_results_to date, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_before jsonb; v_after jsonb;
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF NOT EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = p_session AND a.merged_into IS NULL AND a.state <> 'CANCELLED') THEN
        RAISE EXCEPTION 'COHORT_CALENDAR_SESSION: % is not a session on the calendar', p_session USING ERRCODE = '23514';
    END IF;
    IF p_session < b.entry_session THEN RAISE EXCEPTION 'COHORT_CALENDAR_SESSION: % is before the cohort''s entry session', p_session USING ERRCODE = '23514'; END IF;
    SELECT to_jsonb(x) - 'batch_id' - 'set_at' - 'set_by' - 'set_office' - 'reason' INTO v_before
      FROM college.batch_semester x WHERE x.batch_id = p_batch AND x.session = p_session AND x.ordinal = p_ordinal;
    IF num_nonnulls(p_starts, p_ends, p_reg_opens, p_reg_closes, p_exams_from, p_exams_to, p_results_from, p_results_to) = 0 THEN
        DELETE FROM college.batch_semester WHERE batch_id = p_batch AND session = p_session AND ordinal = p_ordinal;
    ELSE
        INSERT INTO college.batch_semester (batch_id, session, ordinal, starts_on, ends_on, registration_opens, registration_closes, exams_from, exams_to,
                                            results_from, results_to, set_at, set_by, set_office, reason)
        VALUES (p_batch, p_session, p_ordinal, p_starts, p_ends, p_reg_opens, p_reg_closes, p_exams_from, p_exams_to, p_results_from, p_results_to,
                now(), college.actor(), college.actor_office(), btrim(p_reason))
        ON CONFLICT (batch_id, session, ordinal) DO UPDATE SET starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on,
               registration_opens = EXCLUDED.registration_opens, registration_closes = EXCLUDED.registration_closes, exams_from = EXCLUDED.exams_from,
               exams_to = EXCLUDED.exams_to, results_from = EXCLUDED.results_from, results_to = EXCLUDED.results_to, set_at = EXCLUDED.set_at,
               set_by = EXCLUDED.set_by, set_office = EXCLUDED.set_office, reason = EXCLUDED.reason;
    END IF;
    SELECT to_jsonb(x) - 'batch_id' - 'set_at' - 'set_by' - 'set_office' - 'reason' INTO v_after
      FROM college.batch_semester x WHERE x.batch_id = p_batch AND x.session = p_session AND x.ordinal = p_ordinal;
    INSERT INTO college.batch_act (batch_id, kind, before, after, reason, by_person, office)
    VALUES (p_batch, 'CALENDAR', coalesce(v_before, jsonb_build_object('session', p_session, 'ordinal', p_ordinal)),
            coalesce(v_after, jsonb_build_object('session', p_session, 'ordinal', p_ordinal, 'cleared', true)), btrim(p_reason), college.actor(), college.actor_office());
    RETURN coalesce(v_after, jsonb_build_object('cleared', true));
EXCEPTION WHEN check_violation THEN
    IF SQLERRM LIKE 'COHORT_%' OR SQLERRM LIKE 'COLLEGE_%' THEN RAISE; END IF;
    RAISE EXCEPTION 'COHORT_CALENDAR_DATES: %', CASE
        WHEN SQLERRM LIKE '%registration_opens%' THEN 'a registration period that closes says when it opens'
        WHEN SQLERRM LIKE '%registration%' THEN 'registration closes on or after the day it opens'
        WHEN SQLERRM LIKE '%span%' THEN 'a semester ends after it starts'
        WHEN SQLERRM LIKE '%exams%' THEN 'the examinations end on or after the day they begin'
        WHEN SQLERRM LIKE '%results%' THEN 'result processing ends on or after the day it begins'
        ELSE SQLERRM END USING ERRCODE = '23514';
END $$;
COMMENT ON FUNCTION college.set_batch_semester(uuid, text, integer, date, date, date, date, date, date, date, date, text) IS
  'V810: a semester of a cohort''s calendar — its dates, its course-registration period (which opens and closes registration for the cohort''s students), its examination and result-processing periods; all blank clears the semester (the College Calendar applies again); recorded with before and after.';

/* the cohort's studying members brought to its session where the rules allow (after a roll-over held them while a College year was
   open, or a student matriculated into it) — the others listed (HELD, OUT_OF_STEP); never all or nothing */
CREATE FUNCTION college.sync_batch_members(p_batch uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; v_moved jsonb;
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF b.status <> 'ACTIVE' THEN RAISE EXCEPTION 'COHORT_NOT_ACTIVE: an inactive or archived cohort keeps its members as they are' USING ERRCODE = '23514'; END IF;
    INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
    VALUES (p_batch, 'SESSION', jsonb_build_object('session', coalesce(b.session, 'UNIVERSITY'), 'sync', true), btrim(p_reason), college.actor(), college.actor_office())
    RETURNING id INTO v_act;
    v_moved := college.batch_move_members(p_batch, b.session, false, 'COHORT', p_reason, NULL, v_act, false);
    UPDATE college.batch_act SET after = jsonb_build_object('session', coalesce(b.session, 'UNIVERSITY'), 'sync', true), counts = v_moved WHERE id = v_act;
    RETURN jsonb_build_object('act', v_act, 'members', v_moved);
END $$;

-- ── 13 · the session roll-over keeps the MBBS session's and every cohort's lag ─────────────────────────────────────────────────
/* called by people.roll_over_session (once a target: rolled_over_to): the MBBS session and each active cohort standing behind the
   University's move one session on — never into the target — as V733 moves every student in a session of their own; a cohort's
   studying members move with it (a College year still open elsewhere holds a member: HELD; one the calendar refuses: OUT_OF_STEP);
   a cohort standing in the University's session needs nothing, but a member whose College year is still open in the outgoing
   session is kept in it (written as their own session, HELD). The level is the Board's and the cohort's promotion's, never this. */
CREATE FUNCTION college.follow_roll_over(p_to text, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r record; v_tgt text; v_out text := policy.session_before(p_to, 1); v_act uuid; v_m jsonb; v_ids uuid[];
        n_mbbs int := 0; n_b int := 0; n_s int := 0; n_h int := 0; v_why text := 'Session roll-over to ' || p_to || ': ' || btrim(coalesce(p_reason, ''));
BEGIN
    PERFORM college.batch_lock();
    FOR r IN SELECT * FROM college.programme_session ps WHERE ps.rolled_over_to IS DISTINCT FROM p_to ORDER BY ps.programme_code FOR UPDATE LOOP
        v_tgt := CASE WHEN r.session IS NOT NULL THEN policy.session_after(r.session, 1) END;
        IF v_tgt IS NOT NULL AND v_tgt < p_to AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = v_tgt AND a.state <> 'CANCELLED' AND a.merged_into IS NULL) THEN
            UPDATE college.programme_session SET session = v_tgt, rolled_over_to = p_to WHERE programme_code = r.programme_code;
            INSERT INTO college.programme_session_event (programme_code, kind, from_session, to_session, university, roll_over_to, by_person, office, reason)
            VALUES (r.programme_code, 'ROLL_OVER', r.session, v_tgt, policy.university_current_session(), p_to, college.actor(), college.actor_office(), v_why);
            n_mbbs := n_mbbs + 1;
        ELSE
            UPDATE college.programme_session SET rolled_over_to = p_to WHERE programme_code = r.programme_code;
        END IF;
    END LOOP;
    FOR r IN SELECT * FROM college.batch b WHERE b.status = 'ACTIVE' AND b.rolled_over_to IS DISTINCT FROM p_to ORDER BY b.id FOR UPDATE LOOP
        INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
        VALUES (r.id, 'ROLL_OVER', jsonb_build_object('session', coalesce(r.session, 'UNIVERSITY')), v_why, college.actor(), college.actor_office()) RETURNING id INTO v_act;
        v_m := '{}'::jsonb;
        IF r.session IS NOT NULL THEN
            v_tgt := policy.session_after(r.session, 1);
            IF v_tgt < p_to AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = v_tgt AND a.state <> 'CANCELLED' AND a.merged_into IS NULL) THEN
                v_m := college.batch_move_members(r.id, v_tgt, true, 'ROLL_OVER', v_why, p_to, v_act, false);
                UPDATE college.batch SET session = v_tgt, rolled_over_to = p_to, updated_at = clock_timestamp() WHERE id = r.id;
                n_b := n_b + 1; n_s := n_s + coalesce((v_m->>'moved')::int, 0); n_h := n_h + coalesce((v_m->>'held')::int, 0) + coalesce((v_m->>'blocked')::int, 0);
            ELSE
                UPDATE college.batch SET rolled_over_to = p_to WHERE id = r.id;
            END IF;
        ELSE
            SELECT array_agg(m.student_id ORDER BY m.student_id) INTO v_ids
              FROM college.batch_member m JOIN people.student s ON s.id = m.student_id
             WHERE m.batch_id = r.id AND people.study_session_refusal(s.id) IS NULL AND people.own_session(s.id) IS NULL
               AND EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id AND e.state IN ('OPEN', 'RESIT') AND e.session = v_out);
            IF v_ids IS NOT NULL THEN
                PERFORM college.apply_member_sessions(r.id, v_ids, v_out, 'COHORT', v_why || ' — a College year still open in ' || v_out || ' keeps the student in it', p_to, v_act);
                INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
                SELECT s.id, s.matric_no, 'HELD', r.id, r.id, s.current_level, s.current_level, v_out, v_out, v_act, college.actor(), college.actor_office(), v_why,
                       'a College year still open in ' || v_out || ' keeps the student in it while the cohort moves with the University'
                  FROM people.student s WHERE s.id = ANY (v_ids);
                n_h := n_h + cardinality(v_ids);
                v_m := jsonb_build_object('held', cardinality(v_ids));
            END IF;
            UPDATE college.batch SET rolled_over_to = p_to WHERE id = r.id;
        END IF;
        UPDATE college.batch_act SET after = jsonb_build_object('session', coalesce((SELECT b2.session FROM college.batch b2 WHERE b2.id = r.id), 'UNIVERSITY')), counts = v_m
         WHERE id = v_act;
    END LOOP;
    RETURN jsonb_build_object('mbbsSessionMoved', n_mbbs, 'cohortsMoved', n_b, 'studentsMoved', n_s, 'studentsHeld', n_h);
END $$;
COMMENT ON FUNCTION college.follow_roll_over(text, text) IS
  'V810: the session roll-over''s part for the College — the MBBS session and every active cohort standing behind the University''s move one session on (never into the target; once a target), their studying members with them (a College year still open elsewhere holds one); a cohort in the University''s session keeps a member whose College year is still open in the outgoing session in it. Levels are never moved here.';

DO $$
DECLARE d text; n int;
BEGIN
    -- the session roll-over: one lock with every cohort act; the College's part first; members of an active cohort are not promoted by
    -- arithmetic (the Board's decisions and the cohort's promotion move their level) nor moved by V733's loop (their cohort moves them);
    -- V733's own loop counts the level allowed to the session the student moves into, not the University's target
    d := replace(pg_get_functiondef('people.roll_over_session(text,text,text)'::regprocedure), E'\r', '');
    n := (length(d) - length(replace(d, '       AND NOT EXISTS (SELECT 1 FROM people.study_session ss WHERE ss.student_id = s.id)   -- V733: a session of their own moves below', '')))
         / length('       AND NOT EXISTS (SELECT 1 FROM people.study_session ss WHERE ss.student_id = s.id)   -- V733: a session of their own moves below');
    IF n <> 2
       OR (length(d) - length(replace(d, 'people.counted_sessions(s.entry_session, p_to_session)', ''))) / length('people.counted_sessions(s.entry_session, p_to_session)') <> 2
       OR position('    v_to := policy.session_year(p_to_session);' IN d) = 0
       OR position('v_own int := 0; v_moved int := 0;' IN d) = 0
       OR position(E'           AND NOT EXISTS (SELECT 1 FROM people.study_session_event ev WHERE ev.student_id = s.id AND ev.roll_over_to = p_to_session)\n' IN d) = 0
       OR position(E'    -- V733: a student in a session of their own (an MBBS student behind the University) moves one session on from it — never into\n' IN d) = 0
       OR position('''promoted'', v_promoted, ''promoted_own_session''' IN d) = 0
       OR position('college.follow_roll_over' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: people.roll_over_session is not as V733 left it';
    END IF;
    d := replace(d, '    v_to := policy.session_year(p_to_session);', '    PERFORM college.batch_lock();   -- V810: one act at a time with the MBBS cohorts
    v_to := policy.session_year(p_to_session);');
    d := replace(d, '       AND NOT EXISTS (SELECT 1 FROM people.study_session ss WHERE ss.student_id = s.id)   -- V733: a session of their own moves below',
                    '       AND NOT EXISTS (SELECT 1 FROM people.study_session ss WHERE ss.student_id = s.id)   -- V733: a session of their own moves below
       AND college.batch_of(s.id) IS NULL   -- V810: a member of an active MBBS cohort: the Board and the cohort''s promotion move the level');
    d := replace(d, 'people.counted_sessions(s.entry_session, p_to_session)', 'people.counted_sessions(s.entry_session, x.tgt)');
    d := replace(d, 'v_own int := 0; v_moved int := 0;', 'v_own int := 0; v_moved int := 0; v_cohort jsonb;');
    d := replace(d, E'           AND NOT EXISTS (SELECT 1 FROM people.study_session_event ev WHERE ev.student_id = s.id AND ev.roll_over_to = p_to_session)\n',
                    E'           AND NOT EXISTS (SELECT 1 FROM people.study_session_event ev WHERE ev.student_id = s.id AND ev.roll_over_to = p_to_session)\n'
                 || E'           AND college.batch_of(s.id) IS NULL   -- V810: a member of an active MBBS cohort moves with the cohort\n');
    d := replace(d, E'    -- V733: a student in a session of their own (an MBBS student behind the University) moves one session on from it — never into\n',
                    E'    -- V810: the MBBS session and the active MBBS cohorts move one session on, keeping their lag (their members with them)\n'
                 || E'    v_cohort := college.follow_roll_over(p_to_session, p_reason);\n\n'
                 || E'    -- V733: a student in a session of their own (an MBBS student behind the University) moves one session on from it — never into\n');
    d := replace(d, '''promoted'', v_promoted, ''promoted_own_session''', '''cohorts'', v_cohort, ''promoted'', v_promoted, ''promoted_own_session''');
    EXECUTE d;
END $$;

-- ── 14 · a cohort's registration period narrows registration for its students ─────────────────────────────────────────────────
/* the course-registration period of the cohort a student is in, for a session and semester — only an active cohort whose session is
   that session, only a semester whose registration opening is dated */
CREATE FUNCTION registration.cohort_window(p_student uuid, p_session text, p_semester integer)
RETURNS TABLE(batch_id uuid, batch_name text, registration_opens date, registration_closes date) LANGUAGE sql STABLE AS $$
    SELECT b.id, b.name, bs.registration_opens, bs.registration_closes
      FROM college.batch_member bm
      JOIN college.batch b ON b.id = bm.batch_id AND b.status = 'ACTIVE'
      JOIN college.batch_semester bs ON bs.batch_id = b.id AND bs.session = p_session AND bs.ordinal = p_semester AND bs.registration_opens IS NOT NULL
     WHERE bm.student_id = p_student AND coalesce(b.session, policy.university_current_session()) = p_session
$$;
COMMENT ON FUNCTION registration.cohort_window(uuid, text, integer) IS
  'V810: the course-registration period an MBBS cohort''s calendar sets for its students in its session (college.batch_semester) — it narrows the registration gate, add/drop and the College year''s registration; none: the College Calendar and the University''s windows as before.';

/* why the cohort's registration period refuses registration today, or NULL */
CREATE FUNCTION registration.cohort_gate(p_student uuid, p_session text, p_semester integer) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN current_date < w.registration_opens
                     THEN 'Course registration for your cohort (' || w.batch_name || ') opens on ' || to_char(w.registration_opens, 'DD Month YYYY')
                          || ' for the ' || CASE p_semester WHEN 1 THEN 'first' WHEN 2 THEN 'second' ELSE 'third' END || ' semester of ' || p_session || '.'
                WHEN w.registration_closes IS NOT NULL AND current_date > w.registration_closes
                     THEN 'Course registration for your cohort (' || w.batch_name || ') closed on ' || to_char(w.registration_closes, 'DD Month YYYY')
                          || ' for the ' || CASE p_semester WHEN 1 THEN 'first' WHEN 2 THEN 'second' ELSE 'third' END || ' semester of ' || p_session || '.' END
      FROM registration.cohort_window(p_student, p_session, p_semester) w
$$;

/* a student refused registering a College year outside the cohort's registration period (an office registering for a student is not) */
CREATE FUNCTION college.batch_registration_check(p_student uuid, p_session text, p_ordinal integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE m text;
BEGIN
    IF coalesce(college.actor_office(), '') <> 'student' THEN RETURN; END IF;
    m := registration.cohort_gate(p_student, p_session, p_ordinal);
    IF m IS NOT NULL THEN RAISE EXCEPTION 'COHORT_REGISTRATION_CLOSED: %', m USING ERRCODE = '23514'; END IF;
END $$;

DO $$
DECLARE d text;
BEGIN
    -- the registration gate: the University's, CCE's, the School's or the College's semester first, as before; then a cohort's own
    -- registration period narrows it (never opens what they close)
    d := replace(pg_get_functiondef('registration.registration_gate(uuid,text,integer)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    SELECT CASE\n', ''))) / length(E'    SELECT CASE\n') <> 1
       OR (length(d) - length(replace(d, E'           END\n      FROM w LEFT JOIN sm ON true', ''))) / length(E'           END\n      FROM w LEFT JOIN sm ON true') <> 1
       OR position('registration.cohort_gate' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: registration.registration_gate is not as V756 left it';
    END IF;
    d := replace(d, E'    SELECT CASE\n', E'    SELECT coalesce(CASE\n');
    d := replace(d, E'           END\n      FROM w LEFT JOIN sm ON true',
                    E'           END, registration.cohort_gate(p_student, p_session, p_semester))   -- V810: an MBBS cohort''s registration period narrows it\n      FROM w LEFT JOIN sm ON true');
    EXECUTE d;

    -- add/drop: open only while the cohort's registration period is (where its calendar dates one)
    d := replace(pg_get_functiondef('registration.add_drop_open(uuid,text,integer)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    SELECT CASE people.student_stream(p_student)\n', ''))) / length(E'    SELECT CASE people.student_stream(p_student)\n') <> 1
       OR (length(d) - length(replace(d, E'                          ELSE registration.add_drop_open(p_session, p_semester) END END\n', '')))
          / length(E'                          ELSE registration.add_drop_open(p_session, p_semester) END END\n') <> 1
       OR position('registration.cohort_gate' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: registration.add_drop_open is not as V791 left it';
    END IF;
    d := replace(d, E'    SELECT CASE people.student_stream(p_student)\n', E'    SELECT (CASE people.student_stream(p_student)\n');
    d := replace(d, E'                          ELSE registration.add_drop_open(p_session, p_semester) END END\n',
                    E'                          ELSE registration.add_drop_open(p_session, p_semester) END END)\n'
                 || E'           AND registration.cohort_gate(p_student, p_session, p_semester) IS NULL   -- V810: an MBBS cohort''s registration period\n');
    EXECUTE d;

    -- the College year's registration (200 to 600 Level): a student outside the cohort's registration period is refused; a student of an
    -- active cohort registers in the cohort's session (their own), never one they name
    d := replace(pg_get_functiondef('college.register_semester(uuid,uuid,integer)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    IF sm.registered_at IS NOT NULL THEN RETURN ''already registered''; END IF;\n', '')))
         / length(E'    IF sm.registered_at IS NOT NULL THEN RETURN ''already registered''; END IF;\n') <> 1
       OR position('batch_registration_check' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: college.register_semester is not as V249 left it';
    END IF;
    d := replace(d, E'    IF sm.registered_at IS NOT NULL THEN RETURN ''already registered''; END IF;\n',
                    E'    IF sm.registered_at IS NOT NULL THEN RETURN ''already registered''; END IF;\n'
                 || E'    PERFORM college.batch_registration_check(p_student, e.session, p_ordinal);   -- V810: an MBBS cohort''s registration period\n');
    EXECUTE d;

    d := replace(pg_get_functiondef('college.register_level(uuid,text)'::regprocedure), E'\r', '');
    IF position(E'        v_session := coalesce(nullif(btrim(p_session), ''''), college.level_session(s.current_level));\n' IN d) = 0
       OR position(E'    -- a clinical year: whole, on the first semester''s fees\n' IN d) = 0
       OR position('batch_registration_check' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: college.register_level is not as V603 left it';
    END IF;
    d := replace(d, E'        v_session := coalesce(nullif(btrim(p_session), ''''), college.level_session(s.current_level));\n',
                    E'        v_session := coalesce(nullif(btrim(p_session), ''''),\n'
                 || E'                              CASE WHEN college.batch_of(p_student) IS NOT NULL THEN people.student_current_session(p_student) END,   -- V810\n'
                 || E'                              college.level_session(s.current_level));\n'
                 || E'        -- V810: a student of an active MBBS cohort registers the year in the cohort''s session (their own), never another they name\n'
                 || E'        IF college.actor_office() = ''student'' AND college.batch_of(p_student) IS NOT NULL\n'
                 || E'           AND v_session IS DISTINCT FROM people.student_current_session(p_student) THEN\n'
                 || E'            RAISE EXCEPTION ''COHORT_SESSION: your cohort stands in %; your year is registered in it'', people.student_current_session(p_student) USING ERRCODE = ''23514'';\n'
                 || E'        END IF;\n');
    d := replace(d, E'    -- a clinical year: whole, on the first semester''s fees\n',
                    E'    PERFORM college.batch_registration_check(p_student, e.session, 1);   -- V810: an MBBS cohort''s registration period\n'
                 || E'    -- a clinical year: whole, on the first semester''s fees\n');
    EXECUTE d;

    -- one student of an active MBBS cohort does not choose a session alone, nor is one set by an office alone: the cohort's session is
    -- theirs (the College moves the cohort, or transfers or removes the student); the MBBS Coordinator sets a student of their own level only
    d := replace(pg_get_functiondef('people.choose_study_session(uuid,text)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'\n    SELECT * INTO o FROM people.study_session_options(p_student) x WHERE x.session = p_session;\n', '')))
         / length(E'\n    SELECT * INTO o FROM people.study_session_options(p_student) x WHERE x.session = p_session;\n') <> 1
       OR position('STUDY_SESSION_COHORT' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: people.choose_study_session is not as V733 left it';
    END IF;
    d := replace(d, E'\n    SELECT * INTO o FROM people.study_session_options(p_student) x WHERE x.session = p_session;\n',
                    E'\n    -- V810: a student of an active MBBS cohort stands in the cohort''s session; the College moves the cohort\n'
                 || E'    IF college.batch_of(p_student) IS NOT NULL THEN\n'
                 || E'        RAISE EXCEPTION ''STUDY_SESSION_COHORT: your session is your cohort''''s (%); the College moves the cohort'', (SELECT b.name FROM college.batch b WHERE b.id = college.batch_of(p_student)) USING ERRCODE = ''23514'';\n'
                 || E'    END IF;\n'
                 || E'    SELECT * INTO o FROM people.study_session_options(p_student) x WHERE x.session = p_session;\n');
    EXECUTE d;

    d := replace(pg_get_functiondef('people.set_study_session(uuid,text,text)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    -- back to the University''s session is always open to an office', '')))
         / length(E'    -- back to the University''s session is always open to an office') <> 1
       OR position('STUDY_SESSION_COHORT' IN d) > 0 THEN
        RAISE EXCEPTION 'V810: people.set_study_session is not as V733 left it';
    END IF;
    d := replace(d, E'    -- back to the University''s session is always open to an office',
                    E'    -- V810: one student of an active MBBS cohort is not set alone — the cohort''s session is theirs\n'
                 || E'    IF college.batch_of(p_student) IS NOT NULL THEN\n'
                 || E'        RAISE EXCEPTION ''STUDY_SESSION_COHORT: this student stands in their cohort''''s session (%); move the cohort, or transfer or remove the student first'', (SELECT b.name FROM college.batch b WHERE b.id = college.batch_of(p_student)) USING ERRCODE = ''23514'';\n'
                 || E'    END IF;\n'
                 || E'    -- V810: the MBBS Coordinator sets the session of a student of their own level only\n'
                 || E'    IF v_office = ''mbbscoordinator'' AND (SELECT s.current_level FROM people.student s WHERE s.id = p_student) IS DISTINCT FROM iam.coordinator_level(nullif(current_setting(''moaum.actor_id'', true), '''')::uuid) THEN\n'
                 || E'        RAISE EXCEPTION ''STUDY_SESSION_NOT_YOUR_LEVEL: the MBBS Coordinator sets the session of a student of their own level'' USING ERRCODE = ''23514'';\n'
                 || E'    END IF;\n'
                 || E'    -- back to the University''s session is always open to an office');
    EXECUTE d;
END $$;

/* the College's semester a student standing behind the University reads (V733): their cohort's own semester dates first, where its
   calendar dates them; else the College Calendar's of the session and level — the semester's span (its state, lectures, add/drop) */
CREATE OR REPLACE FUNCTION registration.college_semester(p_student uuid, p_session text, p_semester integer)
RETURNS TABLE(ordinal integer, starts_on date, ends_on date) LANGUAGE sql STABLE AS $$
    SELECT x.ordinal, x.starts_on, x.ends_on FROM (
        SELECT bs.ordinal, bs.starts_on, bs.ends_on, 1 AS k
          FROM people.study_session ss
          JOIN college.batch_member bm ON bm.student_id = ss.student_id
          JOIN college.batch b ON b.id = bm.batch_id AND b.status = 'ACTIVE' AND b.session = ss.session
          JOIN college.batch_semester bs ON bs.batch_id = b.id AND bs.session = ss.session AND bs.ordinal = p_semester AND bs.starts_on IS NOT NULL
         WHERE ss.student_id = p_student AND ss.session = p_session
           AND p_session IS DISTINCT FROM policy.university_current_session()
        UNION ALL
        SELECT c.ordinal, c.starts_on, c.ends_on, 2
          FROM people.study_session ss
          JOIN people.student s ON s.id = ss.student_id
          JOIN college.semester c ON c.session = ss.session AND c.level = s.current_level AND c.ordinal = p_semester
         WHERE ss.student_id = p_student AND ss.session = p_session
           AND p_session IS DISTINCT FROM policy.university_current_session()) x
     ORDER BY x.k LIMIT 1;
$$;
COMMENT ON FUNCTION registration.college_semester(uuid, text, integer) IS
  'V733/V810: the College''s semester of a student''s own session behind the University''s — their MBBS cohort''s own semester dates where its calendar states them, else the College Calendar''s (college.semester) of the session and level; it opens and closes their registration in that session in place of the University''s semester, which is closed. A cohort''s registration period narrows it further (registration.cohort_window).';

CREATE OR REPLACE FUNCTION registration.open_semester(p_student uuid, p_session text)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$
    SELECT CASE people.student_stream(p_student)
                WHEN 'CCE' THEN coalesce((SELECT max(rs.number) FROM policy.route_semester rs WHERE rs.route = 'CCE' AND rs.session = p_session AND rs.state = 'OPEN'), 1)
                WHEN 'PG' THEN coalesce((SELECT max(ps.number) FROM admissions.pg_semester ps WHERE ps.session = p_session AND ps.state = 'OPEN'), 1)
                -- V733: a session of one's own behind the University's: the College's latest semester of it begun for the student's level
                -- V810: their MBBS cohort's own semester dates first
                ELSE coalesce((SELECT max(bs.ordinal) FROM people.study_session ss
                                 JOIN college.batch_member bm ON bm.student_id = ss.student_id
                                 JOIN college.batch b ON b.id = bm.batch_id AND b.status = 'ACTIVE' AND b.session = ss.session
                                 JOIN college.batch_semester bs ON bs.batch_id = b.id AND bs.session = ss.session AND bs.starts_on <= current_date
                                WHERE ss.student_id = p_student AND ss.session = p_session AND p_session IS DISTINCT FROM policy.university_current_session()),
                              (SELECT max(c.ordinal) FROM people.study_session ss JOIN people.student s ON s.id = ss.student_id
                                 JOIN college.semester c ON c.session = ss.session AND c.level = s.current_level AND c.starts_on <= current_date
                                WHERE ss.student_id = p_student AND ss.session = p_session AND p_session IS DISTINCT FROM policy.university_current_session()),
                              (SELECT max(sm.number) FROM policy.semester sm WHERE sm.session = p_session AND sm.state = 'OPEN'), 1) END
$function$;

/* the calendar a student's semester is read on (V733) — a cohort's registration period, where its calendar dates one, is the
   registration period shown (the state and the lectures stay the semester's) */
CREATE OR REPLACE FUNCTION registration.calendar_semester(p_student uuid, p_session text, p_semester integer)
 RETURNS TABLE(state text, registration_opens date, registration_closes date, late_registration_closes date, fresh_registration_from date, lectures_from date, lectures_to date, calendar text)
 LANGUAGE sql
 STABLE
AS $function$
    SELECT x.state,
           CASE WHEN cw.batch_id IS NOT NULL THEN cw.registration_opens ELSE x.registration_opens END,
           CASE WHEN cw.batch_id IS NOT NULL THEN cw.registration_closes ELSE x.registration_closes END,
           CASE WHEN cw.batch_id IS NOT NULL THEN cw.registration_closes ELSE x.late_registration_closes END,
           x.fresh_registration_from, x.lectures_from, x.lectures_to, x.calendar
      FROM (
        SELECT rs.state, rs.registration_opens, rs.registration_closes, rs.late_registration_closes, NULL::date AS fresh_registration_from, rs.lectures_from, rs.lectures_to, 'CCE' AS calendar
          FROM policy.route_semester rs
         WHERE people.student_stream(p_student) = 'CCE' AND rs.route = 'CCE' AND rs.session = p_session AND rs.number = p_semester
        UNION ALL
        -- V389: the School of Postgraduate Studies' semester
        SELECT ps.state, ps.registration_opens, ps.registration_closes, ps.registration_closes, NULL::date, ps.lectures_from, ps.lectures_to, 'PG'
          FROM admissions.pg_semester ps
         WHERE people.student_stream(p_student) = 'PG' AND ps.session = p_session AND ps.number = p_semester
        UNION ALL
        -- V733: a session of one's own behind the University's: the College's semester of it for the student's level (V810: their cohort's first)
        SELECT CASE WHEN c.starts_on IS NULL OR current_date < c.starts_on THEN 'NOT_YET_OPEN'
                    WHEN c.ends_on IS NOT NULL AND current_date > c.ends_on THEN 'CLOSED' ELSE 'OPEN' END,
               c.starts_on, c.ends_on, c.ends_on, NULL::date, c.starts_on, c.ends_on, 'COLLEGE'
          FROM registration.college_semester(p_student, p_session, p_semester) c
         WHERE people.student_stream(p_student) = 'REGULAR'
        UNION ALL
        SELECT sm.state, sm.registration_opens, sm.registration_closes, sm.late_registration_closes, sm.fresh_registration_from, sm.lectures_from, sm.lectures_to, 'FULL_TIME'
          FROM policy.semester sm
         WHERE people.student_stream(p_student) = 'REGULAR' AND sm.session = p_session AND sm.number = p_semester
           AND NOT EXISTS (SELECT 1 FROM registration.college_semester(p_student, p_session, p_semester))) x
      LEFT JOIN LATERAL registration.cohort_window(p_student, p_session, p_semester) cw ON true
$function$;

-- ── 15 · a student who leaves the programme leaves the cohort; one who matriculates takes the cohort's session ─────────────────
CREATE FUNCTION college.batch_member_left_programme() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m college.batch_member;
BEGIN
    SELECT * INTO m FROM college.batch_member WHERE student_id = NEW.id;
    IF FOUND AND (people.study_session_refusal(NEW.id) IN ('NOT_COLLEGE_PROGRAMME', 'OWN_CALENDAR')
                  OR NEW.programme_code IS DISTINCT FROM (SELECT b.programme_code FROM college.batch b WHERE b.id = m.batch_id)) THEN
        DELETE FROM college.batch_member WHERE student_id = NEW.id;
        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, level_from, level_to, session_from, session_to, by_person, office, reason)
        VALUES (NEW.id, NEW.matric_no, 'LEFT_PROGRAMME', m.batch_id, NEW.current_level, NEW.current_level, people.own_session(NEW.id), people.own_session(NEW.id),
                college.actor(), college.actor_office(), 'Programme or entry mode changed to ' || coalesce(NEW.programme_code, '?') || ' / ' || coalesce(NEW.entry_mode, '?'));
    END IF;
    RETURN NULL;
END $$;
CREATE TRIGGER trg_batch_member_left_programme AFTER UPDATE OF programme_code, entry_mode ON people.student
    FOR EACH ROW WHEN (OLD.programme_code IS DISTINCT FROM NEW.programme_code OR OLD.entry_mode IS DISTINCT FROM NEW.entry_mode)
    EXECUTE FUNCTION college.batch_member_left_programme();

/* a member admitted and now matriculated (ADMITTED → ACTIVE/PROBATION) takes the cohort's session where the rules allow; otherwise it
   is recorded OUT_OF_STEP for the College — never refused: a matriculation run is never stopped by a cohort */
CREATE FUNCTION college.batch_member_matriculated() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_b uuid := college.batch_of(NEW.id); v_s text; v_chk text;
BEGIN
    IF v_b IS NULL THEN RETURN NULL; END IF;
    SELECT b.session INTO v_s FROM college.batch b WHERE b.id = v_b;
    BEGIN
        v_chk := college.member_move_check(NEW.id, v_s);
        IF v_chk IS NULL THEN
            PERFORM college.apply_member_sessions(v_b, ARRAY[NEW.id], v_s, 'COHORT', 'Matriculated into the cohort''s session', NULL, NULL);
        ELSIF v_chk <> 'ALREADY' THEN
            INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, by_person, office, reason, detail)
            VALUES (NEW.id, NEW.matric_no, 'OUT_OF_STEP', v_b, v_b, NEW.current_level, NEW.current_level, people.own_session(NEW.id), v_s, college.actor(), college.actor_office(),
                    'Matriculated', 'not moved to the cohort''s session: ' || v_chk);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, by_person, office, reason, detail)
        VALUES (NEW.id, NEW.matric_no, 'OUT_OF_STEP', v_b, v_b, NEW.current_level, NEW.current_level, people.own_session(NEW.id), v_s, college.actor(), college.actor_office(),
                'Matriculated', 'not moved to the cohort''s session: ' || left(SQLERRM, 300));
    END;
    RETURN NULL;
END $$;
CREATE TRIGGER trg_batch_member_matriculated AFTER UPDATE OF status ON people.student
    FOR EACH ROW WHEN (OLD.status = 'ADMITTED' AND NEW.status IN ('ACTIVE', 'PROBATION'))
    EXECUTE FUNCTION college.batch_member_matriculated();

-- ── 16 · what the screens read ─────────────────────────────────────────────────────────────────────────────────────────────────
/* the office may read a programme's cohorts at all (college.batch_access), else refused — the College offices are not held to the
   College by OfficeScope, so the database holds them to the programmes the College runs */
CREATE FUNCTION college.batch_read_check(p_programme text) RETURNS void LANGUAGE plpgsql STABLE AS $$
BEGIN
    IF college.batch_access(p_programme) IS NULL THEN
        RAISE EXCEPTION 'COHORT_OFFICE: MBBS cohorts are read by the College, the Academic Office, the Registry, the programme''s faculty, the Vice-Chancellor''s offices, Records, ICT and the Bursary'
            USING ERRCODE = '23514';
    END IF;
END $$;

/* a student's admission year: the year of the admission number (MOAUM/ADM/YY/…), else the entry session's first year */
CREATE FUNCTION college.admission_year_of(p_admission_no text, p_entry_session text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(2000 + (substring(p_admission_no FROM '^MOAUM/ADM/(\d{2})/'))::int, nullif(split_part(coalesce(p_entry_session, ''), '/', 1), '')::int)
$$;

/* every member of a cohort (p_batch NULL: every cohort not archived) with what the dashboard counts — read in each member's own
   session (people.student_current_session: the cohort's, or the University's); the MBBS Coordinator reads the cohorts of their level */
CREATE FUNCTION college.batch_member_rows(p_batch uuid)
RETURNS TABLE(batch_id uuid, batch_code text, batch_name text, batch_level integer, student_id uuid, matric_no text, admission_no text, jamb_reg_no text,
              name text, sex text, level integer, status text, entry_session text, admission_year integer, session text, own_session boolean,
              in_step boolean, joined_at timestamptz, studying boolean, graduated boolean, registered boolean, results_awaited integer,
              professional_awaited boolean, fees text, fees_pending boolean)
LANGUAGE sql STABLE AS $$
    WITH bs AS (SELECT b.* FROM college.batch b WHERE (p_batch IS NULL AND b.status <> 'ARCHIVED') OR b.id = p_batch),
         lv AS (SELECT college.acting_level() AS mine)
    SELECT bs.id, bs.code, bs.name, bs.level, s.id, s.matric_no, s.admission_no, s.jamb_reg_no, s.surname || ', ' || s.other_names, s.sex, s.current_level, s.status,
           s.entry_session, college.admission_year_of(s.admission_no, s.entry_session), x.ses, people.own_session(s.id) IS NOT NULL,
           x.ses = coalesce(bs.session, policy.university_current_session()) OR NOT x.studying, m.joined_at, x.studying, s.status = 'GRADUATED',
           x.studying AND (EXISTS (SELECT 1 FROM registration.course_registration r WHERE r.student_id = s.id AND r.session = x.ses AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED'))
                           OR EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id AND e.session = x.ses
                                         AND (e.registered_at IS NOT NULL OR EXISTS (SELECT 1 FROM college.enrolment_semester es WHERE es.enrolment_id = e.id AND es.registered_at IS NOT NULL)))),
           -- the courses of their own session registered and approved whose result is not yet published (only that session's are read)
           CASE WHEN x.studying THEN (SELECT count(*)::int FROM registration.course_registration r
                                        JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
                                        LEFT JOIN LATERAL assessment.course_final(s.id, e.offering_id) cf ON true
                                       WHERE r.student_id = s.id AND r.session = x.ses AND r.status IN ('APPROVED', 'LOCKED')
                                         AND NOT coalesce(cf.stage = 'PUBLISHED' AND cf.outcome IS NOT NULL, false)) END,
           x.studying AND EXISTS (SELECT 1 FROM college.enrolment e JOIN college.professional_exam pe ON pe.level = e.level
                                   WHERE e.student_id = s.id AND e.state IN ('OPEN', 'RESIT') AND e.registered_at IS NOT NULL AND college.year_reached_final(e.level, e.session)
                                     AND EXISTS (SELECT 1 FROM college.exam_subject es WHERE es.exam_id = pe.id
                                                  AND NOT EXISTS (SELECT 1 FROM college.exam_result er WHERE er.student_id = e.student_id AND er.subject_id = es.id
                                                                     AND er.session = e.session AND er.passed IS NOT NULL))),
           -- school fees: the payment enquiry's engine (V811) reads every member in their own session at once; none here before it
           NULL::text, false
      FROM bs JOIN college.batch_member m ON m.batch_id = bs.id JOIN people.student s ON s.id = m.student_id CROSS JOIN lv
      CROSS JOIN LATERAL (SELECT people.student_current_session(s.id) AS ses, s.status IN ('ACTIVE', 'PROBATION') AS studying) x
     WHERE lv.mine IS NULL OR bs.level = lv.mine
     ORDER BY bs.level, bs.name, s.current_level, s.surname, s.other_names;
$$;
COMMENT ON FUNCTION college.batch_member_rows(uuid) IS
  'V810: a cohort''s members (or every cohort''s not archived) with what the cohort dashboard counts, each read in the member''s own session: studying, graduated, registered (courses or the College year), course results not yet published, a Professional examination result awaited at the end of a College year, school fees (NOT_STATED, NO_CHARGE, PAID, PART_PAID, NOT_PAID) and a payment pending at the gateway (never read as unpaid).';

CREATE FUNCTION college.batch_dashboard(p_batch uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
DECLARE v jsonb; v_prog text;
BEGIN
    v_prog := coalesce((SELECT b.programme_code FROM college.batch b WHERE b.id = p_batch), (SELECT min(r.programme_code) FROM college.programme_rule r));
    PERFORM college.batch_read_check(v_prog);
    WITH r AS MATERIALIZED (SELECT * FROM college.batch_member_rows(p_batch))
    SELECT jsonb_build_object(
        'total', (SELECT count(*) FROM r),
        'studying', (SELECT count(*) FROM r WHERE r.studying),
        'inactive', (SELECT count(*) FROM r WHERE NOT r.studying AND NOT r.graduated),
        'graduated', (SELECT count(*) FROM r WHERE r.graduated),
        'outOfStep', (SELECT count(*) FROM r WHERE NOT r.in_step),
        'registered', (SELECT count(*) FROM r WHERE r.studying AND r.registered),
        'notRegistered', (SELECT count(*) FROM r WHERE r.studying AND NOT r.registered),
        'resultsAwaited', (SELECT count(*) FROM r WHERE r.studying AND r.results_awaited > 0),
        'professionalAwaited', (SELECT count(*) FROM r WHERE r.professional_awaited),
        'fees', jsonb_build_object('paid', (SELECT count(*) FROM r WHERE r.fees = 'PAID'), 'partPaid', (SELECT count(*) FROM r WHERE r.fees = 'PART_PAID'),
                                   'notPaid', (SELECT count(*) FROM r WHERE r.fees = 'NOT_PAID'), 'pending', (SELECT count(*) FROM r WHERE r.fees_pending),
                                   'noCharge', (SELECT count(*) FROM r WHERE r.fees = 'NO_CHARGE'), 'notStated', (SELECT count(*) FROM r WHERE r.fees = 'NOT_STATED')),
        'byLevel', coalesce((SELECT jsonb_agg(jsonb_build_object('level', x.level, 'n', x.n) ORDER BY x.level) FROM (SELECT r.level, count(*) AS n FROM r GROUP BY r.level) x), '[]'::jsonb),
        'bySession', coalesce((SELECT jsonb_agg(jsonb_build_object('session', x.session, 'n', x.n) ORDER BY x.session DESC) FROM (SELECT r.session, count(*) AS n FROM r WHERE r.studying GROUP BY r.session) x), '[]'::jsonb),
        'bySex', coalesce((SELECT jsonb_agg(jsonb_build_object('sex', coalesce(x.sex, 'U'), 'n', x.n) ORDER BY x.sex) FROM (SELECT r.sex, count(*) AS n FROM r GROUP BY r.sex) x), '[]'::jsonb),
        'byStatus', coalesce((SELECT jsonb_agg(jsonb_build_object('status', x.status, 'n', x.n) ORDER BY x.n DESC) FROM (SELECT r.status, count(*) AS n FROM r GROUP BY r.status) x), '[]'::jsonb),
        'byCohort', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.batch_id, 'name', x.batch_name, 'level', x.batch_level, 'n', x.n) ORDER BY x.batch_level, x.batch_name)
                              FROM (SELECT r.batch_id, r.batch_name, r.batch_level, count(*) AS n FROM r GROUP BY 1, 2, 3) x), '[]'::jsonb))
      INTO v;
    RETURN v;
END $$;

/* the students a cohort may be given — MBBS students (the programmes the College runs), filtered: programme, admission year, entry
   session, current level, previous level (their level in the session before their own), status (or STUDYING), matriculation or
   admission number, existing cohort (an id, NONE or ANY), academic session (their own or the University's), name or number; paged;
   the MBBS Coordinator sees their level's students only */
CREATE FUNCTION college.batch_candidates(p_f jsonb, p_limit integer, p_offset integer)
RETURNS TABLE(student_id uuid, matric_no text, admission_no text, jamb_reg_no text, name text, sex text, level integer, previous_level integer, status text,
              entry_session text, admission_year integer, session text, own_session boolean, batch_id uuid, batch_name text, total bigint)
LANGUAGE sql STABLE AS $$
    WITH lv AS (SELECT college.acting_level() AS mine),
         base AS (
            SELECT s.*, x.ses, college.admission_year_of(s.admission_no, s.entry_session) AS adm_year, bm.batch_id AS cur_batch,
                   (SELECT e.level FROM people.enrolment e WHERE e.student_id = s.id AND e.session = policy.session_before(x.ses, 1)) AS prev_level
              FROM people.student s
              CROSS JOIN lv
              CROSS JOIN LATERAL (SELECT people.student_current_session(s.id) AS ses) x
              LEFT JOIN college.batch_member bm ON bm.student_id = s.id
             WHERE s.programme_code IN (SELECT r.programme_code FROM college.programme_rule r)
               AND s.duplicate_of IS NULL
               AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')
               AND (nullif(p_f->>'programme', '') IS NULL OR s.programme_code = p_f->>'programme')
               AND (lv.mine IS NULL OR s.current_level = lv.mine)
               AND (nullif(p_f->>'level', '') IS NULL OR s.current_level = (p_f->>'level')::int)
               AND (nullif(p_f->>'entrySession', '') IS NULL OR s.entry_session = p_f->>'entrySession')
               AND (nullif(p_f->>'status', '') IS NULL OR (p_f->>'status' = 'STUDYING' AND s.status IN ('ACTIVE', 'PROBATION')) OR s.status = p_f->>'status')
               AND (nullif(p_f->>'matric', '') IS NULL OR upper(s.matric_no) LIKE '%' || upper(btrim(p_f->>'matric')) || '%')
               AND (nullif(p_f->>'admission', '') IS NULL OR upper(s.admission_no) LIKE '%' || upper(btrim(p_f->>'admission')) || '%')
               AND (nullif(p_f->>'q', '') IS NULL OR (upper(s.surname || ' ' || s.other_names) LIKE '%' || upper(btrim(p_f->>'q')) || '%'
                                                     OR upper(s.other_names || ' ' || s.surname) LIKE '%' || upper(btrim(p_f->>'q')) || '%'
                                                     OR upper(coalesce(s.matric_no, '')) = upper(btrim(p_f->>'q')) OR upper(coalesce(s.admission_no, '')) = upper(btrim(p_f->>'q'))
                                                     OR upper(coalesce(s.jamb_reg_no, '')) = upper(btrim(p_f->>'q'))))
               AND (nullif(p_f->>'cohort', '') IS NULL OR p_f->>'cohort' = 'ANY'
                    OR (p_f->>'cohort' = 'NONE' AND bm.batch_id IS NULL)
                    OR (p_f->>'cohort' NOT IN ('ANY', 'NONE') AND bm.batch_id::text = p_f->>'cohort'))),
         f AS (SELECT b.* FROM base b
                WHERE (nullif(p_f->>'admissionYear', '') IS NULL OR b.adm_year = (p_f->>'admissionYear')::int)
                  AND (nullif(p_f->>'session', '') IS NULL OR b.ses = p_f->>'session')
                  AND (nullif(p_f->>'previousLevel', '') IS NULL OR b.prev_level = (p_f->>'previousLevel')::int))
    SELECT f.id, f.matric_no, f.admission_no, f.jamb_reg_no, f.surname || ', ' || f.other_names, f.sex, f.current_level, f.prev_level, f.status,
           f.entry_session, f.adm_year, f.ses, people.own_session(f.id) IS NOT NULL, f.cur_batch, (SELECT b.name FROM college.batch b WHERE b.id = f.cur_batch),
           count(*) OVER ()
      FROM f
     ORDER BY f.current_level, f.surname, f.other_names, f.id
     LIMIT greatest(1, least(coalesce(p_limit, 50), 3001)) OFFSET greatest(0, coalesce(p_offset, 0));
$$;
COMMENT ON FUNCTION college.batch_candidates(jsonb, integer, integer) IS
  'V810: the MBBS students the cohort desk may choose from, by programme, admission year, entry session, level, previous level, status, matriculation or admission number, existing cohort, academic session or name, paged with the matching count (the MBBS Coordinator: their level''s students).';

-- the functions the read-only API connection uses
ALTER FUNCTION college.batch_member_rows(uuid) SET jit = off;
ALTER FUNCTION college.batch_dashboard(uuid) SET jit = off;
ALTER FUNCTION college.batch_candidates(jsonb, integer, integer) SET jit = off;

COMMIT;
