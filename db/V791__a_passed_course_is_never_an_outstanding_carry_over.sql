-- V791. A passed course is never an outstanding carry-over.
--
-- The owner's master prompt of 29 November 2026 ("FIX CLEARED CARRY-OVER COURSES STILL APPEARING IN STUDENT COURSE REGISTRATION"):
-- a course the student has passed — its result uploaded and published — is no longer an outstanding carry-over anywhere: not in the
-- courses offered, the registration, its checks, the outstanding totals, the fees, the slips, the reports or the dashboards. A pass
-- clears and the history is kept (rule A); a failure stays owed (B); a result not yet published is never read as a pass, and a sitting
-- whose result is pending is told apart from a failure (C); a correction from a fail to a pass is recalculated (D).
--
-- What V791 changes (V789 already holds the rule in one place, registration.carryover_attempts_all, and every reader reads the
-- wrapper registration.carryover_attempts):
--   catalogue.course_identity_pairs / course_identity_codes   a course's identity: its own code, its live BSU-/MOAU- twin
--                                 (catalogue.course_twin) and the codes merged into it or it into (catalogue.course_alias), either way
--   registration.carryover_attempts_all   rule A: a published GRADED pass (points > 0) of any code of the course's identity, at ANY
--                                 sitting, before or after the failure, clears every failure of it (V771 cleared only an earlier failure)
--   the readers with their own copy of the rule agree with it, restated by text (each anchor asserted to occur once, V789's markers
--                                 kept): carryover_students, summer_carry_students, summer_evidence, carryovers_at, finance.gst_eps_rows,
--                                 carryover_history (owed on the owed attempt only), course_context (passed, declared, unrecorded),
--                                 passed_codes, summer_passed
--   registration.carryover_states   rule C: an owed course retaken since, its result pending (RETAKE_PENDING: a later sitting, or a
--                                 re-sit or special of the failed class, not yet published), published without the student or never
--                                 sheeted in a session the student has moved on from (RETAKE_NO_RESULT) or exempted (RETAKE_EXEMPTED), is
--                                 still owed and said apart from a plain failure (FAILED)
--   registration.registration_carry_states (and _many)   the state of every CARRYOVER entry of a registration, read live (OWED,
--                                 PASSED_HERE, PASSED_LATER, CLEARED_LATER_BY_TRANSFER, CLEARED_BY_PASS, CLEARED_BY_TRANSFER, SPILLOVER,
--                                 DECLARED, SUMMER, NOT_OWED): every screen's label; on a locked registration, or an approved one whose add
--                                 and drop has closed, what cleared the course is judged against the registration's own period (a later
--                                 pass never makes it "not required"); _many reads a list set-based over registration.carryover_pairs_of
--   the draft (student_choose), the submission, the reset, the student's drop and the office's drop take a carry-over the student has
--                                 passed as they take one a transfer cleared (V789): on positive evidence only, never on the absence of a
--                                 result; the fee readers (GST/EPS, the spillover semester, SIWES, V781's overpaid desk through
--                                 finance.fee_profiles_of) and the report readers leave out a stale one (cleared before its registration,
--                                 no mark), and the spillover card counts it apart (notRequiredCourses); neither drop door takes a Summer
--                                 course the results placed (the office's door no course of a Summer registration), nor the office's a
--                                 carry-over sat while owed and passed or cleared later; a marked one is examination history
--   registration.carryover_recheck   a queue the result events fill — one row a student for each writing statement (a score written on a
--                                 published sheet, a sheet published or unpublished, a registration approved with a published result on
--                                 it, an entry put back on an approved registration over a published mark, a twin or an alias linked) and
--                                 the sweep: registration.carryover_recheck_run (by student, one at a time, never while a reconciliation is
--                                 applied) takes a stale carry-over off a draft — the one act done on its own
--   the reconciliation: carryover_reconcile_preview (ENTRIES: the stored carry-overs a pass or a transfer cleared — dropped only when
--                                 cleared before the registration in a semester not closed, a Summer course left to the Summer desk;
--                                 REVIEW: the owed courses a person must look at, never acted on), prepare (a batch, CRC/yyyy/nnnnnn, one at
--                                 a time a session), apply (a second officer: each entry re-checked and marked DROPPED, never deleted),
--                                 cancel, batches, rows; and the write-once registration.carryover_event
-- Nothing is cleared, dropped or deleted by the migration; the students with a carry-over on a draft are queued for the re-check.
-- The owner's decisions are the recommended defaults: PUBLISHED alone clears (a result at RECORDS or SENATE is pending); a later F on a
-- course already passed is cleared and listed for review; a course whose retake is pending is still placed (it is owed) and labelled
-- pending; the old portal's 5 + 5, 0 + 0 and imported 39s are read as the marks they are and listed for review; the Academic Office or
-- the Registry prepares, and a second officer of those offices applies.
-- Every set-based function runs with jit = off; the rule's root stays inlinable SQL with no SET.
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V791: a passed course is never an outstanding carry-over', true);

-- ── 0 · presence checks: V789 is applied, and each text V791 restates holds its anchor exactly once ─────────────────────
DO $c$ BEGIN
    IF to_regprocedure('registration.carryover_attempts_all(uuid)') IS NULL OR to_regprocedure('registration.carryover_cleared_now(uuid,text)') IS NULL
       OR NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid = 'registration.carryover_history(uuid)'::regprocedure AND 'cleared_by' = ANY (p.proargnames)) THEN
        RAISE EXCEPTION 'V791: V789 (the carry-over rule in one place, carryover_history''s cleared_by) is not applied';
    END IF;
END $c$;
CREATE FUNCTION pg_temp.v791_once(p_def text, p_anchor text, p_what text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
    IF p_anchor IS NULL OR length(p_anchor) = 0 OR (length(p_def) - length(replace(p_def, p_anchor, ''))) / length(p_anchor) <> 1 THEN
        RAISE EXCEPTION 'V791: % is not as it was left (an anchor is not there exactly once)', p_what;
    END IF;
END $f$;
-- a function restated by text: each anchor found exactly once and replaced, the result created, the marker 'V791:' counted in it and
-- V789's markers kept as they were (V789's own check counts them)
CREATE FUNCTION pg_temp.v791_edit(p_fn regprocedure, p_edits text[], p_markers integer) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i integer; n integer; src text; v789 integer;
BEGIN
    IF coalesce(array_length(p_edits, 1), 0) = 0 OR array_length(p_edits, 1) % 2 <> 0 THEN
        RAISE EXCEPTION 'V791: the edits of % come in pairs', p_fn;
    END IF;
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = p_fn;
    v789 := (length(src) - length(replace(src, 'V789:', ''))) / 5;
    IF (length(src) - length(replace(src, 'V791:', ''))) / 5 <> 0 THEN
        RAISE EXCEPTION 'V791: % already carries a V791 marker', p_fn;
    END IF;
    FOR i IN 1 .. array_length(p_edits, 1) / 2 LOOP
        PERFORM pg_temp.v791_once(d, p_edits[2 * i - 1], p_fn::text || ' (anchor ' || i || ': ' || left(p_edits[2 * i - 1], 60) || ')');
        d := replace(d, p_edits[2 * i - 1], p_edits[2 * i]);
    END LOOP;
    EXECUTE d;
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = p_fn;
    n := (length(src) - length(replace(src, 'V791:', ''))) / 5;
    IF n <> p_markers THEN
        RAISE EXCEPTION 'V791: % did not take its edit (% markers, % expected)', p_fn, n, p_markers;
    END IF;
    IF (length(src) - length(replace(src, 'V789:', ''))) / 5 <> v789 THEN
        RAISE EXCEPTION 'V791: % lost a V789 marker', p_fn;
    END IF;
END $f$;

-- ── 1 · the tables ─────────────────────────────────────────────────────────────────────────────────────────────────
-- the re-check queue: a row for each student a result event may have cleared a carry-over of (a draft's carry-over the results placed
-- is the one thing the re-check acts on) — one row a student for each writing statement that names them, so a student is often queued
-- more than once and the re-check claims students, not rows. No key on the student: a writer only ever inserts (never waits on another
-- writer's row), and the re-check removes exactly the rows it claimed, so an event that commits while a re-check runs is kept for the next
CREATE TABLE registration.carryover_recheck (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id  uuid NOT NULL,
    reason      text NOT NULL CHECK (reason IN ('SCORE', 'SHEET_STAGE', 'REGISTRATION_APPROVED', 'ENTRY', 'TWIN', 'ALIAS', 'MIGRATION', 'SWEEP')),
    queued_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_carryover_recheck_student ON registration.carryover_recheck (student_id, id);
COMMENT ON TABLE registration.carryover_recheck IS
  'V791: the students a result event (a score on a published sheet, a sheet published or unpublished, a registration approved with a published result, an entry put back on an approved registration whose class holds a published mark, a twin or alias linked) or the sweep may have cleared a draft''s carry-over for — one row a student a writing statement; registration.carryover_recheck_run claims students, takes the passed carry-overs off, and removes the rows it claimed.';
SELECT audit.exempt('registration.carryover_recheck', 'V791: a work queue of student ids written by the result triggers; every act the re-check takes is audited on registration.entry and written to registration.carryover_event');

CREATE SEQUENCE registration.carryover_reconcile_seq;

CREATE TABLE registration.carryover_reconcile_batch (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ref               text NOT NULL UNIQUE CHECK (ref ~ '^CRC/[0-9]{4}/[0-9]{6}$'),
    scope             jsonb NOT NULL,
    state             text NOT NULL DEFAULT 'PREPARED' CHECK (state IN ('PREPARED', 'APPLIED', 'CANCELLED')),
    rows              integer NOT NULL DEFAULT 0,
    prepared_by       uuid NOT NULL,
    prepared_office   text NOT NULL,
    prepared_at       timestamptz NOT NULL DEFAULT clock_timestamp(),
    note              text,
    applied_by        uuid,
    applied_office    text,
    applied_at        timestamptz,
    cancelled_by      uuid,
    cancelled_office  text,
    cancelled_at      timestamptz,
    cancel_reason     text,
    counts            jsonb NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT ck_crc_applied CHECK ((state = 'APPLIED') = (applied_at IS NOT NULL)
                                     AND (applied_at IS NULL OR (applied_by IS NOT NULL AND applied_by <> prepared_by))),
    CONSTRAINT ck_crc_cancelled CHECK ((state = 'CANCELLED') = (cancelled_at IS NOT NULL)
                                       AND (cancelled_at IS NULL OR length(btrim(coalesce(cancel_reason, ''))) >= 10))
);
CREATE INDEX ix_crc_batch_state ON registration.carryover_reconcile_batch (state, prepared_at DESC);
COMMENT ON TABLE registration.carryover_reconcile_batch IS
  'V791: a reconciliation of stored carry-overs that are no longer owed — prepared by one officer of the Academic Office or the Registry from the preview (a snapshot of its rows), applied by a second, or cancelled; APPLIED and CANCELLED are final.';
CREATE FUNCTION registration.carryover_reconcile_batch_kept() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF coalesce(current_setting('moaum.maintenance', true), '') = 'on' THEN RETURN OLD; END IF;
        RAISE EXCEPTION 'CRC_KEPT: a carry-over reconciliation is kept; a prepared one is cancelled, never deleted' USING ERRCODE = '23514';
    END IF;
    IF OLD.state <> 'PREPARED' OR NEW.id <> OLD.id OR NEW.ref <> OLD.ref OR NEW.scope <> OLD.scope OR NEW.prepared_by <> OLD.prepared_by
       OR NEW.prepared_office <> OLD.prepared_office OR NEW.prepared_at <> OLD.prepared_at THEN
        RAISE EXCEPTION 'CRC_KEPT: % is % and is not changed', OLD.ref, lower(OLD.state) USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $f$;
CREATE TRIGGER trg_crc_batch_kept BEFORE UPDATE OR DELETE ON registration.carryover_reconcile_batch
    FOR EACH ROW EXECUTE FUNCTION registration.carryover_reconcile_batch_kept();
SELECT audit.attach('registration.carryover_reconcile_batch');

CREATE TABLE registration.carryover_reconcile_row (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id            uuid NOT NULL REFERENCES registration.carryover_reconcile_batch(id) ON DELETE CASCADE,
    student_id          uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    registration_id     uuid,
    offering_id         uuid,
    course_code         text NOT NULL,
    code_as_taken       text,
    title               text,
    session             text,
    semester            integer,
    registration_status text,
    entry_type          text,
    entry_status        text,
    failed_in           text,                               -- the last (deciding) published failure
    first_failed_in     text,                               -- the first published failure under the course's own code
    result              jsonb,
    carry_state         text NOT NULL,
    action              text NOT NULL CHECK (action IN ('DROP_NOT_OWED', 'KEEP_CLEARED', 'REVIEW')),
    review_kind         text CHECK (review_kind IN ('NOT_OWED_NO_PASS', 'SUMMER_DECISION', 'IDENTITY_UNCERTAIN', 'PLACEHOLDER_MARK', 'OVERWRITTEN_PASS',
                                                    'IMPORTED_39', 'RETAKE_NO_RESULT', 'LATER_FAIL_AFTER_PASS')),
    reason              text NOT NULL,
    fee_note            text,
    outcome             text CHECK (outcome IN ('APPLIED', 'SKIPPED_CHANGED')),
    outcome_reason      text,
    decided_at          timestamptz,
    CONSTRAINT uq_crc_row UNIQUE NULLS NOT DISTINCT (batch_id, student_id, course_code, offering_id),
    CONSTRAINT ck_crc_row_outcome CHECK ((outcome IS NULL) = (decided_at IS NULL) AND (outcome IS NULL OR action = 'DROP_NOT_OWED'))
);
CREATE INDEX ix_crc_row_entry ON registration.carryover_reconcile_row (registration_id, offering_id);
COMMENT ON TABLE registration.carryover_reconcile_row IS
  'V791: the rows of a reconciliation as the preview showed them when it was prepared (every action; only DROP_NOT_OWED is acted on) and, once applied, what became of each: APPLIED or SKIPPED_CHANGED with why. A row is decided once.';
CREATE FUNCTION registration.carryover_reconcile_row_kept() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF pg_trigger_depth() > 1 OR coalesce(current_setting('moaum.maintenance', true), '') = 'on' THEN RETURN OLD; END IF;   -- a cascade
        RAISE EXCEPTION 'CRC_ROW_KEPT: a row of a carry-over reconciliation is kept as it was prepared' USING ERRCODE = '23514';
    END IF;
    IF OLD.outcome IS NULL AND NEW.outcome IS NOT NULL
       AND (to_jsonb(NEW) - ARRAY['outcome', 'outcome_reason', 'decided_at']) = (to_jsonb(OLD) - ARRAY['outcome', 'outcome_reason', 'decided_at']) THEN
        RETURN NEW;
    END IF;
    -- the student's id moving with a merge of records (a cascade) is the one other change
    IF pg_trigger_depth() > 1 AND (to_jsonb(NEW) - 'student_id') = (to_jsonb(OLD) - 'student_id') THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'CRC_ROW_KEPT: a row of a carry-over reconciliation is decided once and otherwise kept as it was prepared' USING ERRCODE = '23514';
END $f$;
CREATE TRIGGER trg_crc_row_kept BEFORE UPDATE OR DELETE ON registration.carryover_reconcile_row
    FOR EACH ROW EXECUTE FUNCTION registration.carryover_reconcile_row_kept();
SELECT audit.attach('registration.carryover_reconcile_row');

CREATE TABLE registration.carryover_event (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id       uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    registration_id  uuid,
    offering_id      uuid,
    course_code      text NOT NULL,
    action           text NOT NULL CHECK (action IN ('TAKEN_OFF_DRAFT', 'DROPPED_NOT_OWED')),
    via              text NOT NULL CHECK (via IN ('RECHECK', 'RECONCILE', 'CHOOSE', 'RESET')),
    batch_id         uuid REFERENCES registration.carryover_reconcile_batch(id) ON DELETE CASCADE,
    reason           text NOT NULL,
    at               timestamptz NOT NULL DEFAULT clock_timestamp(),
    actor            uuid DEFAULT nullif(nullif(current_setting('moaum.actor_id', true), ''), '00000000-0000-0000-0000-000000000000')::uuid,
    office           text DEFAULT nullif(current_setting('moaum.actor_office', true), ''),
    CONSTRAINT ck_cre_batch CHECK ((via = 'RECONCILE') = (batch_id IS NOT NULL))
);
CREATE INDEX ix_cre_student ON registration.carryover_event (student_id, at);
CREATE INDEX ix_cre_batch ON registration.carryover_event (batch_id) WHERE batch_id IS NOT NULL;
COMMENT ON TABLE registration.carryover_event IS
  'V791: the write-once history of every stored carry-over taken off a draft (the re-check, a save, a reset) or dropped by a reconciliation because it is no longer owed — never changed or deleted (it goes with the student).';
CREATE FUNCTION registration.carryover_event_kept() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    IF TG_OP = 'DELETE' AND (pg_trigger_depth() > 1 OR coalesce(current_setting('moaum.maintenance', true), '') = 'on') THEN RETURN OLD; END IF;   -- a cascade
    IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND (to_jsonb(NEW) - 'student_id') = (to_jsonb(OLD) - 'student_id') THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'CRE_KEPT: the carry-over history is not changed or deleted' USING ERRCODE = '23514';
END $f$;
CREATE TRIGGER trg_cre_kept BEFORE UPDATE OR DELETE ON registration.carryover_event
    FOR EACH ROW EXECUTE FUNCTION registration.carryover_event_kept();
SELECT audit.attach('registration.carryover_event');

DO $g$
DECLARE rl text;
BEGIN
    FOREACH rl IN ARRAY ARRAY['app_auditor', 'app_acrecords', 'app_reporting', 'app_registration'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rl) THEN
            EXECUTE format('GRANT SELECT ON registration.carryover_reconcile_batch, registration.carryover_reconcile_row, registration.carryover_event TO %I', rl);
        END IF;
    END LOOP;
END $g$;

-- ── 2 · a course's identity (F1): one reading, SQL with no SET, read by every V791 change that matches a pass to a failure ──
-- (course_identity_pairs is inlined where it is read in FROM; course_identity_codes, a scalar with an aggregate, is never inlined: it runs
-- once a call, so a reader over many rows reads it once a course — a MATERIALIZED step — never once a pair of rows). After
-- catalogue.merge_course no stored result carries the merged code (its classes move to the kept code), so the alias pairs matter only for
-- a code given as text (a selection, a code as taken, a code an office types)
-- every live pair of codes that are one course, both ways: a BSU- code and its MOAU- twin, a code merged into another and the code it
-- was merged into
CREATE FUNCTION catalogue.course_identity_pairs() RETURNS TABLE(code text, other text) LANGUAGE sql STABLE AS $f$
    SELECT t.bsu_code, t.moau_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL
    UNION ALL SELECT t.moau_code, t.bsu_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL
    UNION ALL SELECT a.alias_code, a.course_code FROM catalogue.course_alias a WHERE a.alias_code <> a.course_code
    UNION ALL SELECT a.course_code, a.alias_code FROM catalogue.course_alias a WHERE a.alias_code <> a.course_code
$f$;
-- the codes of one course: its own and each code paired with it (distinct, sorted); a code with no pair is itself alone
CREATE FUNCTION catalogue.course_identity_codes(p_code text) RETURNS text[] LANGUAGE sql STABLE AS $f$
    SELECT array_agg(DISTINCT k.code ORDER BY k.code)
      FROM (SELECT p_code AS code
            UNION ALL SELECT x.other FROM catalogue.course_identity_pairs() x WHERE x.code = p_code) k
     WHERE k.code IS NOT NULL
$f$;

-- ── 3 · rule A in the rule's one place (F1) ──────────────────────────────────────────────────────────────────────────
SELECT pg_temp.v791_edit('registration.carryover_attempts_all(uuid)'::regprocedure, ARRAY[
$a$       AND NOT EXISTS (SELECT 1 FROM r g
                        WHERE g.course_code = f.course_code AND g.outcome = 'GRADED' AND g.points > 0
                          AND (g.session, g.semester) > (f.session, f.semester))$a$,
$b$       -- V791: a published pass of the course under any code of its identity (catalogue.course_identity_codes: its live twin, a code
       --       merged into it or it into), at ANY sitting — before or after the failure — clears every failure of it (rule A)
       AND NOT EXISTS (SELECT 1 FROM unnest(catalogue.course_identity_codes(f.course_code)) i(code)
                         JOIN r g ON g.course_code = i.code
                        WHERE g.outcome = 'GRADED' AND g.points > 0)$b$], 1);

-- ── 4 · every parallel copy of the rule agrees with it ─────────────────────────────────────────────────────────────────
-- the Head of Department's figure (V573: it equals registration.carryovers student by student)
SELECT pg_temp.v791_edit('registration.carryover_students(text)'::regprocedure, ARRAY[
$a$    -- each course's last failure and last pass, in order ('2024/2025:02'): a failure is owed when no pass comes after it, so the
    -- course is owed when its last failure is not followed by a pass$a$,
$b$    -- each course's last failure and last pass, in order ('2024/2025:02'; a transfer's cut reads the last failure)
    -- V791: the course is owed when it is failed and never passed, under any code of its identity, at any sitting (rule A)$b$,
$a$              FROM res r GROUP BY r.student_id, r.course_code)
    SELECT DISTINCT a.student_id$a$,
$b$              FROM res r GROUP BY r.student_id, r.course_code),
    -- V791: the codes each student counts as passed: every code passed and every code of its identity (catalogue.course_identity_pairs)
    passed AS (SELECT p.student_id, p.course_code AS code FROM agg p WHERE p.last_pass IS NOT NULL
               UNION SELECT p.student_id, x.other FROM agg p JOIN catalogue.course_identity_pairs() x ON x.code = p.course_code WHERE p.last_pass IS NOT NULL),
    -- V791: the failed courses not passed, each with the elective rule exactly as registration.is_elective_for reads it (K1): first the
    --       entry's basis — the latest entry of the course the student holds that is not a carry-over, deferred or repeat and carries a
    --       basis (or was made as an elective or a GST course), read by the student's own index — then the programme's structure, then
    --       the course's kind (below)
    cand AS MATERIALIZED (
        SELECT a.*,
               (SELECT registration.entry_category(e.entry_type, c.kind, e.basis) = 'ELECTIVE'
                  FROM registration.course_registration r
                  JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                           AND e.entry_type NOT IN ('CARRYOVER', 'DEFERRED', 'REPEAT') AND (e.basis IS NOT NULL OR e.entry_type IN ('ELECTIVE', 'GST'))
                  JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = a.course_code
                  JOIN catalogue.course c ON c.code = o.course_code
                 WHERE r.student_id = a.student_id
                 ORDER BY r.session DESC, r.semester DESC LIMIT 1) AS elective
          FROM agg a
         WHERE a.last_fail IS NOT NULL AND NOT EXISTS (SELECT 1 FROM passed q WHERE q.student_id = a.student_id AND q.code = a.course_code))
    SELECT DISTINCT a.student_id$b$,
$a$     WHERE a.last_fail IS NOT NULL AND (a.last_pass IS NULL OR a.last_pass <= a.last_fail)$a$,
$b$     WHERE a.last_fail IS NOT NULL AND NOT EXISTS (SELECT 1 FROM passed q WHERE q.student_id = a.student_id AND q.code = a.course_code)$b$,
$a$      FROM agg a
      JOIN st ON st.id = a.student_id
$a$,
$b$      FROM cand a   -- V791: the candidates, each with its entry's basis
      JOIN st ON st.id = a.student_id
$b$,
$a$       AND NOT coalesce((SELECT bool_or(co.basis = 'Elective') FROM catalogue.course_offer co$a$,
$b$       -- V791: the entry's basis first (registration.is_elective_for's order)
       AND NOT coalesce(a.elective,
                        (SELECT bool_or(co.basis = 'Elective') FROM catalogue.course_offer co$b$], 5);

-- the owed (student, course) pairs themselves, for one department or (NULL) every department, in one pass over the sheets (the
-- University-wide carry-over report): carryover_students' own text as just restated, the course kept with its catalogue title (as
-- registration.carryovers reads it) and the units of its last failed attempt (carryovers' units) — so its students are exactly
-- carryover_students' and the two can never read the rule apart
DO $cp$
DECLARE d text := replace(pg_get_functiondef('registration.carryover_students(text)'::regprocedure), E'\r', '');
        a1 text := 'FUNCTION registration.carryover_students(p_dept text)';
        a2 text := ' RETURNS TABLE(student_id uuid)';
        a3 text := $a$         WHERE p.dept_code = p_dept AND s.status IN ('ACTIVE', 'PROBATION')),$a$;
        a4 text := E'    SELECT DISTINCT a.student_id\n';
        a5 text := E'        SELECT st.id AS student_id, r.session, r.semester, o.id AS offering_id, o.course_code\n';
        a6 text := 'SELECT x.student_id, x.session, x.semester, x.offering_id, x.course_code, sh.stage,';
        a7 text := 'SELECT f.student_id, f.course_code, f.session, f.semester,';
        a8 text := $a$ FILTER (WHERE r.passed) AS last_pass$a$;
BEGIN
    PERFORM pg_temp.v791_once(d, a1, 'registration.carryover_students (its head)');
    PERFORM pg_temp.v791_once(d, a2, 'registration.carryover_students (its return)');
    PERFORM pg_temp.v791_once(d, a3, 'registration.carryover_students (its students)');
    PERFORM pg_temp.v791_once(d, a4, 'registration.carryover_students (its result)');
    PERFORM pg_temp.v791_once(d, a5, 'registration.carryover_students (its entries)');
    PERFORM pg_temp.v791_once(d, a6, 'registration.carryover_students (its sittings)');
    PERFORM pg_temp.v791_once(d, a7, 'registration.carryover_students (its results)');
    PERFORM pg_temp.v791_once(d, a8, 'registration.carryover_students (its last pass)');
    d := replace(d, a1, 'FUNCTION registration.carryover_pairs(p_dept text DEFAULT NULL::text)');
    d := replace(d, a2, ' RETURNS TABLE(student_id uuid, course_code text, title text, units integer)');
    d := replace(d, a3, $b$         WHERE (p_dept IS NULL OR p.dept_code = p_dept) AND s.status IN ('ACTIVE', 'PROBATION')),$b$);
    d := replace(d, a4, E'    SELECT DISTINCT a.student_id, a.course_code, (SELECT cc.title FROM catalogue.course cc WHERE cc.code = a.course_code), a.fail_units\n');
    d := replace(d, a5, E'        SELECT st.id AS student_id, r.session, r.semester, o.id AS offering_id, o.course_code, e.units\n');
    d := replace(d, a6, 'SELECT x.student_id, x.session, x.semester, x.offering_id, x.course_code, x.units, sh.stage,');
    d := replace(d, a7, 'SELECT f.student_id, f.course_code, f.session, f.semester, f.units,');
    d := replace(d, a8, $b$ FILTER (WHERE r.passed) AS last_pass,
                   (array_agg(r.units ORDER BY r.session DESC, r.semester DESC) FILTER (WHERE r.failed))[1] AS fail_units$b$);
    EXECUTE d;
END $cp$;

-- the same owed pairs for the students named, whatever their status (the many-registration reader's one pass, review round 2 Q1):
-- carryover_pairs' own text with its students taken from the array, so the two can never read the rule apart
DO $po$
DECLARE d text := replace(pg_get_functiondef('registration.carryover_pairs(text)'::regprocedure), E'\r', '');
        a1 text := 'FUNCTION registration.carryover_pairs(p_dept text DEFAULT NULL::text)';
        a2 text := $a$         WHERE (p_dept IS NULL OR p.dept_code = p_dept) AND s.status IN ('ACTIVE', 'PROBATION')),$a$;
BEGIN
    PERFORM pg_temp.v791_once(d, a1, 'registration.carryover_pairs (its head)');
    PERFORM pg_temp.v791_once(d, a2, 'registration.carryover_pairs (its students)');
    d := replace(d, a1, 'FUNCTION registration.carryover_pairs_of(p_students uuid[])');
    d := replace(d, a2, $b$         WHERE s.id = ANY (p_students)),$b$);
    EXECUTE d;
END $po$;

-- Summer's "owes a carry-over" (keeps its jit = off: pg_get_functiondef carries the SET)
SELECT pg_temp.v791_edit('registration.summer_carry_students(uuid[])'::regprocedure, ARRAY[
$a$    SELECT DISTINCT x.student_id
      FROM registration.summer_results_of('9999/9999', p_students) x
     WHERE x.fails > 0 AND (x.passes = 0 OR (x.last_pass_session, x.last_pass_semester) <= (x.last_fail_session, x.last_fail_semester))$a$,
$b$    -- V791: a course failed and never passed, under any code of its identity, at any sitting (rule A)
    WITH res AS MATERIALIZED (SELECT * FROM registration.summer_results_of('9999/9999', p_students)),
    passed AS (SELECT p.student_id, p.course_code AS code FROM res p WHERE p.passes > 0
               UNION SELECT p.student_id, i.other FROM res p JOIN catalogue.course_identity_pairs() i ON i.code = p.course_code WHERE p.passes > 0)
    SELECT DISTINCT x.student_id
      FROM res x
     WHERE x.fails > 0 AND NOT EXISTS (SELECT 1 FROM passed q WHERE q.student_id = x.student_id AND q.code = x.course_code)$b$], 1);

-- Summer's evidence is already order-free (a pass counted, its twin's too); every code of the identity now counts
SELECT pg_temp.v791_edit('registration.summer_evidence(text,uuid[])'::regprocedure, ARRAY[
$a$    tp AS (SELECT t.bsu_code AS code, t.moau_code AS other FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL
           UNION ALL SELECT t.moau_code, t.bsu_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL),$a$,
$b$    -- V791: every code of the course's identity (catalogue.course_identity_pairs: the live twin, a code merged into it or it into)
    tp AS (SELECT i.code, i.other FROM catalogue.course_identity_pairs() i),$b$], 1);

-- the broadsheet's carry-overs as of a period
SELECT pg_temp.v791_edit('registration.carryovers_at(uuid,text,integer,boolean)'::regprocedure, ARRAY[
$a$       AND NOT EXISTS (
            SELECT 1 FROM assessment.student_results(p_student) g
             WHERE g.course_code = f.course_code AND g.published AND g.outcome = 'GRADED' AND g.points > 0
               AND (g.session, g.semester) > (f.session, f.semester)
               AND CASE WHEN p_inclusive THEN (g.session, g.semester) <= (p_session, p_semester)
                        ELSE (g.session, g.semester) <  (p_session, p_semester) END)$a$,
$b$       -- V791: a published pass under any code of the course's identity at any sitting up to the period (before it, or at it when
       --       inclusive) clears it, whether it came before or after the failure (rule A); the passes are read once
       AND NOT (f.course_code = ANY (ARRAY(
            SELECT i.code FROM assessment.student_results(p_student) g
             CROSS JOIN LATERAL unnest(catalogue.course_identity_codes(g.course_code)) i(code)
             WHERE g.published AND g.outcome = 'GRADED' AND g.points > 0
               AND CASE WHEN p_inclusive THEN (g.session, g.semester) <= (p_session, p_semester)
                        ELSE (g.session, g.semester) <  (p_session, p_semester) END)))$b$], 1);

-- (the GST/EPS carry-over fee is restated in 6b, with the stale carry-over its registered courses leave out)

-- the carry-over history: owed on the attempt that is owed, never on a pass or a sitting with no result; a sitting held for the Senate or
-- exempted is said as it is (rule C: pending is told apart from a failure)
SELECT pg_temp.v791_edit('registration.carryover_history(uuid)'::regprocedure, ARRAY[
$a$WHEN x.published THEN 'FAILED'$a$,
$b$WHEN x.published AND x.outcome IN ('WITHHELD', 'INCOMPLETE', 'MALPRACTICE') THEN 'HELD'   -- V791: held for the Senate (V422), or exempted: neither a failure nor a pass
                WHEN x.published AND x.outcome = 'EXEMPTED' THEN 'EXEMPTED'
                WHEN x.published THEN 'FAILED'$b$,
$a$    owed AS (SELECT DISTINCT a.course_code FROM registration.carryover_attempts(p_student) a),$a$,
$b$    -- V791: the owed attempts, each with its sitting
    owed AS MATERIALIZED (SELECT DISTINCT a.course_code, a.session, a.semester FROM registration.carryover_attempts(p_student) a),$b$,
$a$           x.course_code IN (SELECT o.course_code FROM owed o),
           x.code_as_taken,$a$,
$b$           -- V791: owed is the attempt's own: a failure or an absence of a course still owed (a pass, a pending sitting: never)
           EXISTS (SELECT 1 FROM owed o WHERE o.course_code = x.course_code AND o.session = x.session AND o.semester = x.semester),
           x.code_as_taken,$b$,
$a$                 AND NOT EXISTS (SELECT 1 FROM r p WHERE p.course_code = x.course_code AND p.published AND p.outcome = 'GRADED' AND p.points > 0)$a$,
$b$                 AND NOT EXISTS (SELECT 1 FROM unnest(catalogue.course_identity_codes(x.course_code)) i(code) JOIN r p ON p.course_code = i.code
                                  WHERE p.published AND p.outcome = 'GRADED' AND p.points > 0)   -- V791: nor passed under a code of its identity$b$], 4);

-- the record the registration engine and the picker read: passed, declared and unrecorded read the identity
SELECT pg_temp.v791_edit('registration.course_context(uuid,text,integer,boolean)'::regprocedure, ARRAY[
$a$           AND NOT EXISTS (SELECT 1 FROM r y WHERE y.course_code = x.course_code AND y.published AND y.outcome = 'GRADED' AND y.points > 0)$a$,
$b$           -- V791: nor one passed under any code of its identity
           AND NOT EXISTS (SELECT 1 FROM unnest(catalogue.course_identity_codes(x.course_code)) i(code) JOIN r y ON y.course_code = i.code
                            WHERE y.published AND y.outcome = 'GRADED' AND y.points > 0)$b$,
$a$           AND NOT EXISTS (SELECT 1 FROM r x WHERE x.course_code = co.course_code)$a$,
$b$           -- V791: nor of any code of its identity (its live twin, a code merged into it or it into)
           AND NOT EXISTS (SELECT 1 FROM unnest(catalogue.course_identity_codes(co.course_code)) i(code) JOIN r x ON x.course_code = i.code)$b$,
$a$    SELECT coalesce((SELECT array_agg(DISTINCT x.course_code) FROM r x WHERE x.published AND x.outcome = 'GRADED' AND x.points > 0), '{}'::text[]),$a$,
$b$    -- V791: passed is every code of a passed course's identity
    SELECT coalesce((SELECT array_agg(DISTINCT i.code) FROM r x CROSS JOIN LATERAL unnest(catalogue.course_identity_codes(x.course_code)) i(code)
                      WHERE x.published AND x.outcome = 'GRADED' AND x.points > 0), '{}'::text[]),$b$], 3);

-- the passes the prerequisites and the specialisation read
SELECT pg_temp.v791_edit('registration.passed_codes(uuid,text[])'::regprocedure, ARRAY[
$a$    SELECT coalesce(array_agg(DISTINCT o.course_code), '{}'::text[])
      FROM registration.course_registration r$a$,
$b$    -- V791: a code counts as passed when a code of its identity is passed (catalogue.course_identity_codes): asked about some codes,
    --       each is answered by its own identity; asked about none, every code of every passed course's identity
    WITH ask AS (SELECT DISTINCT a.code, i.code AS id FROM unnest(p_among) a(code) CROSS JOIN LATERAL unnest(catalogue.course_identity_codes(a.code)) i(code)),
    p AS (SELECT DISTINCT o.course_code
      FROM registration.course_registration r$b$,
$a$       AND (p_among IS NULL OR o.course_code = ANY (p_among))
       AND cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0$a$,
$b$       AND (p_among IS NULL OR o.course_code IN (SELECT k.id FROM ask k))
       AND cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0)
    SELECT coalesce(array_agg(DISTINCT z.code), '{}'::text[])
      FROM (SELECT k.code FROM ask k JOIN p ON p.course_code = k.id WHERE p_among IS NOT NULL
            UNION ALL
            SELECT i.code FROM p CROSS JOIN LATERAL unnest(catalogue.course_identity_codes(p.course_code)) i(code) WHERE p_among IS NULL) z$b$], 1);

-- the Summer's "already passed"
SELECT pg_temp.v791_edit('registration.summer_passed(uuid,text,text)'::regprocedure, ARRAY[
$a$                      AND (r.course_code = p_course
                           OR r.course_code IN (SELECT CASE WHEN t.bsu_code = p_course THEN t.moau_code ELSE t.bsu_code END
                                                  FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL AND p_course IN (t.bsu_code, t.moau_code))));$a$,
$b$                      -- V791: the course under any code of its identity (its live twin, a code merged into it or it into)
                      AND r.course_code IN (SELECT unnest(catalogue.course_identity_codes(p_course))));$b$], 1);

-- ── 5 · a pass, a failure and a pending sitting, read once each (rule C) ───────────────────────────────────────────────
-- the latest published pass of a course under any code of its identity, as assessment.student_results reads a pass (an approved or
-- locked registration, a registered or approved entry, the final sitting published and graded above 0 points)
CREATE FUNCTION registration.carryover_pass_of(p_student uuid, p_course text)
RETURNS TABLE(session text, semester integer, course_code text, offering_id uuid, registration_id uuid, grade text, total integer)
LANGUAGE sql STABLE ROWS 1 SET jit = off AS $f$
    SELECT r.session, r.semester, o.course_code, o.id, r.id, cf.grade, cf.total
      FROM registration.course_registration r
      JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
      JOIN catalogue.offering o ON o.id = e.offering_id
      CROSS JOIN LATERAL assessment.course_final(p_student, o.id) cf
     WHERE r.student_id = p_student AND r.status IN ('APPROVED', 'LOCKED')
       AND o.course_code IN (SELECT unnest(catalogue.course_identity_codes(p_course)))
       AND cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0
     ORDER BY r.session DESC, r.semester DESC, o.course_code
     LIMIT 1
$f$;

-- the latest such pass strictly before a period (a sitting): what cleared a carry-over before the registration that holds it was made
CREATE FUNCTION registration.carryover_pass_before(p_student uuid, p_course text, p_session text, p_semester integer)
RETURNS TABLE(session text, semester integer, course_code text, offering_id uuid, registration_id uuid, grade text, total integer)
LANGUAGE sql STABLE ROWS 1 SET jit = off AS $f$
    SELECT r.session, r.semester, o.course_code, o.id, r.id, cf.grade, cf.total
      FROM registration.course_registration r
      JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
      JOIN catalogue.offering o ON o.id = e.offering_id
      CROSS JOIN LATERAL assessment.course_final(p_student, o.id) cf
     WHERE r.student_id = p_student AND r.status IN ('APPROVED', 'LOCKED') AND (r.session, r.semester) < (p_session, p_semester)
       AND o.course_code IN (SELECT unnest(catalogue.course_identity_codes(p_course)))
       AND cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0
     ORDER BY r.session DESC, r.semester DESC, o.course_code
     LIMIT 1
$f$;

-- the latest published failure (a graded F or an absence) of a course under its own code: the attempt carryovers() reports as failed_in
CREATE FUNCTION registration.carryover_failure_of(p_student uuid, p_course text)
RETURNS TABLE(session text, semester integer, offering_id uuid, registration_id uuid, sheet_id uuid, ca integer, exam integer, total integer,
              grade text, outcome text)
LANGUAGE sql STABLE ROWS 1 SET jit = off AS $f$
    SELECT r.session, r.semester, o.id, r.id, cf.sheet_id, cf.ca, cf.exam, cf.total,
           CASE WHEN cf.outcome = 'ABSENT' THEN 'F' ELSE cf.grade END, cf.outcome
      FROM registration.course_registration r
      JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
      JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = p_course
      CROSS JOIN LATERAL assessment.course_final(p_student, o.id) cf
     WHERE r.student_id = p_student AND r.status IN ('APPROVED', 'LOCKED')
       AND cf.stage = 'PUBLISHED' AND (cf.outcome = 'ABSENT' OR (cf.outcome = 'GRADED' AND cf.points = 0))
     ORDER BY r.session DESC, r.semester DESC
     LIMIT 1
$f$;

-- the first published failure of a course under its own code ('2023/2024 semester 1', as failed_in reads): where it was originally failed
CREATE FUNCTION registration.carryover_first_failed_in(p_student uuid, p_course text) RETURNS text LANGUAGE sql STABLE SET jit = off AS $f$
    SELECT r.session || ' semester ' || r.semester
      FROM registration.course_registration r
      JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
      JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = p_course
      CROSS JOIN LATERAL assessment.course_final(p_student, o.id) cf
     WHERE r.student_id = p_student AND r.status IN ('APPROVED', 'LOCKED')
       AND cf.stage = 'PUBLISHED' AND (cf.outcome = 'ABSENT' OR (cf.outcome = 'GRADED' AND cf.points = 0))
     ORDER BY r.session, r.semester
     LIMIT 1
$f$;

-- each course registration.carryovers owes, with what has happened since its last owed failure: retaken and the result not yet published
-- (no sheet in a session still running, a sheet at ENTRY … SENATE, a result held for the Senate — WITHHELD, INCOMPLETE, MALPRACTICE —,
-- the registration not yet approved), or a re-sit or special examination of the failed class itself whose sheet holds the student's mark
-- and is not yet published — RETAKE_PENDING; retaken and the sheet published without the student (V421's NO_RESULT), or retaken in a
-- session the student has moved on from (before their own session: people.student_current_session, the CCE route, a session of their
-- own, the postgraduate calendar — V611's reading) with no sheet of the class at all — RETAKE_NO_RESULT; retaken and
-- published EXEMPTED (V422: not counted, and not a pass) — RETAKE_EXEMPTED; otherwise FAILED (a later sitting under another code of its
-- identity published as a failure or an absence is a failure too, read at that sitting). The course is owed in every case: only the words
-- differ. sitting_* is the later sitting (FAILED: the failure; a re-sit: the failed class's own period); stage is that sitting's
-- (NO_SHEET, ENTRY … SENATE, NO_RESULT, HELD, EXEMPTED, NOT_APPROVED; FAILED: PUBLISHED); failed_* is the last owed failure. The
-- student's later registrations are read once and each owed course's identity once (a MATERIALIZED step each), so the cost grows with
-- the courses owed, not with their square
CREATE FUNCTION registration.carryover_states(p_student uuid)
RETURNS TABLE(course_code text, state text, sitting_session text, sitting_semester integer, stage text, failed_session text, failed_semester integer)
LANGUAGE sql STABLE ROWS 10 SET jit = off AS $f$
    WITH a AS MATERIALIZED (SELECT x.course_code, x.session, x.semester FROM registration.carryover_attempts(p_student) x),
    -- the student's own session (a CCE student's is the Centre's, one behind the University; an MBBS student's may be their own): a
    -- session before it has ended for them, whatever the University's calendar says of it (read only when a later sitting is judged)
    me AS MATERIALIZED (SELECT coalesce(people.student_current_session(p_student), policy.university_current_session()) AS ses),
    owed AS MATERIALIZED (
        SELECT DISTINCT ON (a.course_code) a.course_code, a.session, a.semester, catalogue.course_identity_codes(a.course_code) AS ids
          FROM a ORDER BY a.course_code, a.session DESC, a.semester DESC),
    -- the student's sittings that could follow a failure: an entry not dropped or withdrawn on a submitted, approved or locked registration
    regs AS MATERIALIZED (
        SELECT r.session, r.semester, r.status AS reg_status, e.status AS entry_status, o.id AS offering_id, o.course_code
          FROM registration.course_registration r
          JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
          JOIN catalogue.offering o ON o.id = e.offering_id
         WHERE r.student_id = p_student AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED') AND EXISTS (SELECT 1 FROM owed)),
    later AS MATERIALIZED (
        SELECT DISTINCT ON (w.course_code) w.course_code, x.session, x.semester, x.reg_status, x.entry_status, x.offering_id
          FROM owed w
          JOIN regs x ON x.course_code = ANY (w.ids) AND (x.session, x.semester) > (w.session, w.semester)
         ORDER BY w.course_code, x.session DESC, x.semester DESC),
    -- a re-sit or special examination of the failed class itself (a second sheet of the same class), not yet published, holding the
    -- student's mark: what it decides is pending (assessment.course_final takes it once it is published)
    rs AS MATERIALIZED (
        SELECT DISTINCT ON (w.course_code) w.course_code, sh.stage
          FROM owed w
          JOIN registration.course_registration r ON r.student_id = p_student AND r.status IN ('APPROVED', 'LOCKED') AND r.session = w.session AND r.semester = w.semester
          JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
          JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = w.course_code
          JOIN assessment.score_sheet sh ON sh.offering_id = o.id AND sh.stage <> 'PUBLISHED'
          JOIN assessment.exam_session es ON es.id = sh.exam_session_id AND es.kind IN ('RESIT', 'SPECIAL')
         WHERE EXISTS (SELECT 1 FROM assessment.score sc WHERE sc.sheet_id = sh.id AND sc.student_id = p_student)
         ORDER BY w.course_code, (es.kind = 'SPECIAL') DESC, sh.id),
    j AS (
        SELECT w.course_code, w.session AS f_ses, w.semester AS f_sem, l.session AS l_ses, l.semester AS l_sem, l.reg_status, l.offering_id,
               cf.stage AS cf_stage, cf.outcome AS cf_outcome, rs.stage AS rs_stage,
               -- the later sitting's session has ended for the student (it is before their own session): a sheet that never came will
               -- not come of itself; the University's calendar (closed or archived) only when no session of theirs can be read
               coalesce(l.session < (SELECT m.ses FROM me m),
                        EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = l.session AND a.state IN ('CLOSED', 'ARCHIVED'))) AS ended
          FROM owed w
          LEFT JOIN later l ON l.course_code = w.course_code
          LEFT JOIN rs ON rs.course_code = w.course_code
          LEFT JOIN LATERAL (SELECT f.stage, f.outcome FROM assessment.course_final(p_student, l.offering_id) f WHERE l.offering_id IS NOT NULL OFFSET 0) cf ON true)
    SELECT j.course_code,
           CASE WHEN j.offering_id IS NULL THEN CASE WHEN j.rs_stage IS NOT NULL THEN 'RETAKE_PENDING' ELSE 'FAILED' END
                WHEN j.reg_status NOT IN ('APPROVED', 'LOCKED') THEN 'RETAKE_PENDING'
                WHEN j.cf_stage IS NULL THEN CASE WHEN j.ended THEN 'RETAKE_NO_RESULT' ELSE 'RETAKE_PENDING' END
                WHEN j.cf_stage <> 'PUBLISHED' THEN 'RETAKE_PENDING'
                WHEN j.cf_outcome IS NULL THEN 'RETAKE_NO_RESULT'
                WHEN j.cf_outcome IN ('GRADED', 'ABSENT') THEN 'FAILED'
                WHEN j.cf_outcome = 'EXEMPTED' THEN 'RETAKE_EXEMPTED'
                ELSE 'RETAKE_PENDING' END,
           coalesce(j.l_ses, j.f_ses), coalesce(j.l_sem, j.f_sem),
           CASE WHEN j.offering_id IS NULL THEN coalesce(j.rs_stage, 'PUBLISHED')
                WHEN j.reg_status NOT IN ('APPROVED', 'LOCKED') THEN 'NOT_APPROVED'
                WHEN j.cf_stage IS NULL THEN 'NO_SHEET'
                WHEN j.cf_stage <> 'PUBLISHED' THEN j.cf_stage
                WHEN j.cf_outcome IS NULL THEN 'NO_RESULT'
                WHEN j.cf_outcome IN ('GRADED', 'ABSENT') THEN 'PUBLISHED'
                WHEN j.cf_outcome = 'EXEMPTED' THEN 'EXEMPTED'
                ELSE 'HELD' END,
           j.f_ses, j.f_sem
      FROM j
     ORDER BY j.course_code
$f$;

-- ── 6 · the stored label (D-S1): positive evidence only ─────────────────────────────────────────────────────────────
-- the student holds a published pass of a code of the course's identity and the course is not owed now (inlinable: SQL, STABLE, no
-- SET); the pass is asked first — it reads only the course's own classes, and a course with none (every owed one) is answered there
CREATE FUNCTION registration.carryover_passed_now(p_student uuid, p_course text) RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT EXISTS (SELECT 1 FROM registration.carryover_pass_of(p_student, p_course))
       AND NOT EXISTS (SELECT 1 FROM registration.carryover_attempts(p_student) a WHERE a.course_code = p_course)
$f$;
-- not owed now on positive evidence: a transfer cleared it (V789), or the student has passed it
CREATE FUNCTION registration.carryover_not_owed_now(p_student uuid, p_course text) RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT registration.carryover_cleared_now(p_student, p_course) OR registration.carryover_passed_now(p_student, p_course)
$f$;
-- owed now: a failure of the course, under any code of its identity, is owed (the test registration_carry_states' OWED reads)
CREATE FUNCTION registration.carryover_owed_now(p_student uuid, p_course text) RETURNS boolean LANGUAGE sql STABLE SET jit = off AS $f$
    SELECT EXISTS (SELECT 1 FROM registration.carryover_attempts(p_student) a WHERE a.course_code = ANY (catalogue.course_identity_codes(p_course)))
$f$;
-- the words of that evidence, for the history
CREATE FUNCTION registration.carryover_not_owed_reason(p_student uuid, p_course text) RETURNS text LANGUAGE sql STABLE SET jit = off AS $f$
    SELECT coalesce(
        (SELECT 'Not owed: passed ' || p.session || ' ' || initcap(registration.semester_words(p.semester)) || ' (' || p.course_code
                || coalesce(', ' || p.grade, '') || ')'
           FROM registration.carryover_pass_of(p_student, p_course) p),
        (SELECT 'Not owed: cleared by the transfer (' || k.clearance_ref || ')'
           FROM registration.cleared_carryovers(p_student) k WHERE k.course_code = p_course ORDER BY k.clearance_ref LIMIT 1),
        'Not owed now')
$f$;

-- the save of a draft takes a carry-over the student has passed off it, as it takes one a transfer cleared (one statement); the course
-- comes out of what the save chooses too, so a screen that sends it back never meets the engine's "already passed"
SELECT pg_temp.v791_edit('registration.student_choose(uuid,uuid[])'::regprocedure, ARRAY[
$a$v_units int; v_spill boolean;$a$,
$b$v_units int; v_spill boolean; v_gone uuid[];$b$,
$a$    DELETE FROM registration.entry e USING catalogue.offering o
     WHERE e.registration_id = p_registration AND o.id = e.offering_id AND e.entry_type = 'CARRYOVER' AND e.support_override_at IS NULL
       AND e.status <> 'WITHDRAWN' AND r.semester IN (1, 2) AND registration.carryover_cleared_now(r.student_id, o.course_code);$a$,
$b$    -- V791: and one the student has passed since, under any code of its identity (positive evidence: a published pass, never the
    --       absence of a result), its class holding no mark of theirs; each written to the carry-over history. A carry-over already
    --       dropped (or withdrawn) is left as it is: it stays on the registration's record, as the re-check and the reconciliation leave it
    WITH gone AS (
    DELETE FROM registration.entry e USING catalogue.offering o
     WHERE e.registration_id = p_registration AND o.id = e.offering_id AND e.entry_type = 'CARRYOVER' AND e.support_override_at IS NULL
       AND e.status NOT IN ('DROPPED', 'WITHDRAWN') AND r.semester IN (1, 2) AND (registration.carryover_cleared_now(r.student_id, o.course_code)
            OR (registration.carryover_passed_now(r.student_id, o.course_code)
                AND NOT EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                                 WHERE sc.student_id = r.student_id AND sh.offering_id = o.id)))
     RETURNING e.offering_id, o.course_code),
    ev AS (
    INSERT INTO registration.carryover_event (student_id, registration_id, offering_id, course_code, action, via, reason)
    SELECT r.student_id, p_registration, g.offering_id, g.course_code, 'TAKEN_OFF_DRAFT', 'CHOOSE', registration.carryover_not_owed_reason(r.student_id, g.course_code)
      FROM gone g
     RETURNING offering_id)
    SELECT array_agg(ev.offering_id) INTO v_gone FROM ev;
    p_offerings := ARRAY(SELECT po.id FROM unnest(p_offerings) po(id) WHERE NOT (po.id = ANY (coalesce(v_gone, '{}'::uuid[]))));$b$], 1);

-- the student may drop a carry-over they have passed since (from a submitted registration, in the add/drop window; never one with a mark;
-- never a Summer course the results placed: the Summer Semester desk decides it, its fee and selection standing there)
SELECT pg_temp.v791_edit('registration.student_drop(uuid,text,integer,uuid)'::regprocedure, ARRAY[
$a$    -- V611: one the student declared (its result not on the portal) is dropped as it was added$a$,
$b$    -- V791: a Summer course the results placed (semester 3 of a Summer the student takes) is decided on the Summer Semester desk, passed
    --       or cleared since or not: Not outstanding there makes a paid fee a Summer credit and withdraws it (a drop here would leave the
    --       selection and its paid charge standing, and the next Summer payment would place the course again)
    IF e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED' AND p_semester = 3
       AND registration.is_summer_for(p_student, p_session, 3) THEN
        RAISE EXCEPTION '% is a Summer course: it is decided on the Summer Semester desk; it is not dropped here',
            (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering) USING ERRCODE = '23514';
    END IF;
    -- V611: one the student declared (its result not on the portal) is dropped as it was added$b$,
$a$       AND NOT registration.carryover_cleared_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering)) THEN$a$,
$b$       AND NOT (registration.carryover_cleared_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering))
                -- V791: nor one the student has passed since (a published pass of its identity): not owed, so the student may drop it
                OR registration.carryover_passed_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering))) THEN
        -- V791: one the results placed that is not owed now and has no pass on record (an elective now, say) is not dropped here either,
        --       but it is not "repeated": the student is told who takes it off
        IF e.added_as IS NULL AND NOT registration.carryover_owed_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering)) THEN
            RAISE EXCEPTION '% is not owed now but has no pass on record: it is not dropped here; if it should not be on the registration the Director of ICT takes it off on Course Registration Correction',
                (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering) USING ERRCODE = '23514';
        END IF;$b$], 3);

-- the office's drop (ICT Support, the Student edit page) takes it as the student's own drop does, and says so with the pass's sitting;
-- it never takes a Summer course (every course of a Summer registration is the Summer Semester desk's: the University's decision of 29
-- November 2026), nor a carry-over sat while owed and passed or cleared only later on an approved or locked registration (that
-- semester's record), and a marked carry-over is examination history whatever cleared it (its words say so beside NO_MARK)
SELECT pg_temp.v791_edit('registration.support_drop_checks(uuid,text,integer,uuid)'::regprocedure, ARRAY[
$a$DECLARE r registration.course_registration; e registration.entry; v_closed text; v_status text; v_gate text; lim policy.level_limit; v_units int; v_code text;$a$,
$b$DECLARE r registration.course_registration; e registration.entry; v_closed text; v_status text; v_gate text; lim policy.level_limit; v_units int; v_code text;
        v_marked boolean; v_summer boolean; v_later boolean := false; v_state text; v_cl_ses text; v_cl_sem int; v_ref text;   -- V791: rule 5's evidence$b$,
$a$    ord := 5; rule := 'NOT_CARRYOVER'; label := 'Not a carry-over or deferred course';
    passed := e.offering_id IS NULL OR e.entry_type NOT IN ('CARRYOVER', 'DEFERRED')$a$,
$b$    -- V791: read once for rule 5 and NO_MARK — a mark of the student on the class; a Summer course (semester 3 of a Summer the student
    --       takes: every course of it is the Summer desk's); on an approved (its add and drop closed) or locked registration, a carry-over
    --       the results placed that was owed when it was made and passed or cleared only later (registration.registration_carry_states)
    v_marked := EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id WHERE sc.student_id = p_student AND sh.offering_id = p_offering);
    v_summer := e.offering_id IS NOT NULL AND p_semester = 3 AND registration.is_summer_for(p_student, p_session, 3);
    IF e.offering_id IS NOT NULL AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND r.status IN ('APPROVED', 'LOCKED') THEN
        SELECT y.carry_state, y.cleared_session, y.cleared_semester, y.clearance_ref INTO v_state, v_cl_ses, v_cl_sem, v_ref
          FROM registration.registration_carry_states(r.id) y WHERE y.offering_id = p_offering;
        v_later := coalesce(v_state IN ('PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER'), false);
    END IF;
    ord := 5; rule := 'NOT_CARRYOVER'; label := 'Not a carry-over or deferred course';
    passed := NOT v_summer AND NOT v_later AND (e.offering_id IS NULL OR e.entry_type NOT IN ('CARRYOVER', 'DEFERRED')$b$,
$a$              OR (e.entry_type = 'CARRYOVER' AND registration.carryover_cleared_now(p_student, v_code));$a$,
$b$              OR (e.entry_type = 'CARRYOVER' AND (registration.carryover_cleared_now(p_student, v_code)
                  -- V791: or one the student has passed since (a published pass of its identity): not owed either
                  OR registration.carryover_passed_now(p_student, v_code))));$b$,
$a$    message := CASE WHEN passed AND e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED'
                         AND NOT registration.siwes_sheds(p_student, p_session, p_semester) AND registration.carryover_cleared_now(p_student, v_code)
                    THEN coalesce(v_code, 'The course') || ' is a carry-over the student''s transfer cleared: not owed, so it may be dropped.'$a$,
$b$    message := CASE -- V791: a Summer course is the Summer desk's; a carry-over sat while owed and passed or cleared later is the semester's record
                    WHEN v_summer
                    THEN coalesce(v_code, 'The course') || ' is a Summer course: it is decided on the Summer Semester desk (Not outstanding there makes a paid fee a Summer credit and withdraws the course); it is not dropped here.'
                    WHEN v_later
                    THEN coalesce(v_code, 'The course') || ' was owed when this registration was made and '
                         || CASE WHEN v_state = 'PASSED_LATER' THEN 'passed later (' || v_cl_ses || ' ' || initcap(registration.semester_words(v_cl_sem)) || ')'
                                 ELSE 'cleared later by the transfer (' || v_ref || ')' END
                         || ': it is this semester''s record and is not dropped.'
                    WHEN passed AND e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED'
                         AND NOT registration.siwes_sheds(p_student, p_session, p_semester) AND registration.carryover_passed_now(p_student, v_code)
                         AND EXISTS (SELECT 1 FROM registration.carryover_pass_of(p_student, v_code) p WHERE p.registration_id = r.id AND p.offering_id = p_offering)
                    -- V791: passed at this very sitting: its mark is examination history (NO_MARK refuses the drop)
                    THEN coalesce(v_code, 'The course') || ' is a carry-over the student passed at this sitting (' || p_session || ' '
                         || initcap(registration.semester_words(p_semester)) || '): not owed, and its mark is examination history.'
                    WHEN passed AND e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED'
                         AND NOT registration.siwes_sheds(p_student, p_session, p_semester) AND registration.carryover_passed_now(p_student, v_code)
                    -- V791: the pass named by its sitting; a mark of the student's on the class is examination history (NO_MARK refuses it)
                    THEN coalesce(v_code, 'The course') || ' is a carry-over the student has passed ('
                         || coalesce((SELECT p.session || ' ' || initcap(registration.semester_words(p.semester)) FROM registration.carryover_pass_of(p_student, v_code) p),
                                     'on a published result')
                         || CASE WHEN v_marked THEN '): not owed, but a mark of theirs is recorded in this class; it is examination history and is not dropped.'
                                 ELSE '): not owed, so it may be dropped.' END
                    WHEN passed AND e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED'
                         AND NOT registration.siwes_sheds(p_student, p_session, p_semester) AND registration.carryover_cleared_now(p_student, v_code)
                    THEN coalesce(v_code, 'The course') || ' is a carry-over the student''s transfer cleared: not owed, '
                         || CASE WHEN v_marked THEN 'and its mark here is examination history.' ELSE 'so it may be dropped.' END   -- V791: a marked one is not dropped$b$,
$a$    passed := NOT EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id WHERE sc.student_id = p_student AND sh.offering_id = p_offering);$a$,
$b$    passed := NOT v_marked;   -- V791: read once, above$b$,
$a$                    WHEN e.entry_type = 'CARRYOVER' THEN 'A carry-over cannot be dropped; it must be repeated.'$a$,
$b$                    -- V791: one the results placed, not owed now and never passed (an elective now, say): not repeated, and not dropped here
                    WHEN e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND NOT registration.carryover_owed_now(p_student, v_code)
                    THEN coalesce(v_code, 'The course') || ' is not owed now but has no pass on record: it is not dropped here; if it should not be on the registration the Director of ICT takes it off on Course Registration Correction.'
                    WHEN e.entry_type = 'CARRYOVER' THEN 'A carry-over cannot be dropped; it must be repeated.'$b$], 9);

-- a reset takes off a carry-over the results placed that is not owed now, with the courses chosen (the reset row records every course)
SELECT pg_temp.v791_edit('registration.student_reset(uuid,text,integer,text,text)'::regprocedure, ARRAY[
$a$           count(*) FILTER (WHERE (e.entry_type NOT IN ('CARRYOVER', 'DEFERRED') OR e.added_as = 'CARRY_OVER_DECLARED' OR v_spill) AND e.support_override_at IS NULL AND e.status <> 'WITHDRAWN')$a$,
$b$           -- V791: and a carry-over the results placed that is not owed now (passed since, or cleared by a transfer)
           count(*) FILTER (WHERE (e.entry_type NOT IN ('CARRYOVER', 'DEFERRED') OR e.added_as = 'CARRY_OVER_DECLARED' OR v_spill
                                   OR (e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND p_semester IN (1, 2)
                                       AND registration.carryover_not_owed_now(p_student, o.course_code)))
                            AND e.support_override_at IS NULL AND e.status <> 'WITHDRAWN')$b$,
$a$    DELETE FROM registration.entry WHERE registration_id = r.id AND support_override_at IS NULL AND status <> 'WITHDRAWN'   -- V772: a course taken off stays off
       AND (entry_type NOT IN ('CARRYOVER', 'DEFERRED') OR added_as = 'CARRY_OVER_DECLARED' OR v_spill);$a$,
$b$    -- V791: and a carry-over the results placed that is not owed now (positive evidence: passed since, or cleared by a transfer), each
    --       written to the carry-over history
    WITH gone AS (
    DELETE FROM registration.entry WHERE registration_id = r.id AND support_override_at IS NULL AND status <> 'WITHDRAWN'   -- V772: a course taken off stays off
       AND (entry_type NOT IN ('CARRYOVER', 'DEFERRED') OR added_as = 'CARRY_OVER_DECLARED' OR v_spill
            OR (entry_type = 'CARRYOVER' AND added_as IS NULL AND p_semester IN (1, 2)
                AND registration.carryover_not_owed_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = registration.entry.offering_id))))
     RETURNING offering_id, entry_type, added_as)
    INSERT INTO registration.carryover_event (student_id, registration_id, offering_id, course_code, action, via, reason)
    SELECT p_student, r.id, g.offering_id, o.course_code, 'TAKEN_OFF_DRAFT', 'RESET', registration.carryover_not_owed_reason(p_student, o.course_code)
      FROM gone g JOIN catalogue.offering o ON o.id = g.offering_id
     WHERE g.entry_type = 'CARRYOVER' AND g.added_as IS NULL AND NOT v_spill;$b$], 2);

-- the submission takes off what the save takes off (an office's submit — ICT Support's, the Student edit page's — calls this without a
-- save first, and a save can race an open result write): no submission carries a passed or cleared carry-over and its units on. The
-- registration is held first, as the re-check and the reconciliation's apply hold it before its entries: none of them deadlocks with another
SELECT pg_temp.v791_edit('registration.student_submit(uuid)'::regprocedure, ARRAY[
$a$    SELECT * INTO r FROM registration.course_registration WHERE id = p_registration;$a$,
$b$    SELECT * INTO r FROM registration.course_registration WHERE id = p_registration FOR NO KEY UPDATE;   -- V791: the registration before its entries$b$,
$a$    PERFORM registration.submit_checks(p_registration);$a$,
$b$    -- V791: a carry-over a transfer cleared, or one the student has passed since (a published pass of its identity, its class holding
    --       no mark of theirs), comes off before the submission — the save's own purge (student_choose), each written to the history
    WITH gone AS (
    DELETE FROM registration.entry e USING catalogue.offering o
     WHERE e.registration_id = p_registration AND o.id = e.offering_id AND e.entry_type = 'CARRYOVER' AND e.support_override_at IS NULL
       AND e.status NOT IN ('DROPPED', 'WITHDRAWN') AND r.semester IN (1, 2) AND (registration.carryover_cleared_now(r.student_id, o.course_code)
            OR (registration.carryover_passed_now(r.student_id, o.course_code)
                AND NOT EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                                 WHERE sc.student_id = r.student_id AND sh.offering_id = o.id)))
     RETURNING e.offering_id, o.course_code)
    INSERT INTO registration.carryover_event (student_id, registration_id, offering_id, course_code, action, via, reason)
    SELECT r.student_id, p_registration, g.offering_id, g.course_code, 'TAKEN_OFF_DRAFT', 'CHOOSE', registration.carryover_not_owed_reason(r.student_id, g.course_code)
      FROM gone g;
    PERFORM registration.submit_checks(p_registration);$b$], 2);

-- the state of every CARRYOVER entry of one registration, read live (the rule read once): what every screen labels it. On a locked
-- registration, or an approved one whose add and drop has closed (registration.add_drop_open, by the student's calendar) — a sitting the
-- record reads — what cleared the course is judged against the registration's own period: a pass or a transfer's cut AFTER it does not
-- make a carry-over the student was owing when they sat it "not required" (it reads PASSED_LATER or CLEARED_LATER_BY_TRANSFER); a draft,
-- returned or submitted registration, and an approved one while its add and drop is open (the student may still drop what no longer
-- binds them), is read as things stand now
--   OWED                       the course is owed now (under any code of its identity)                     "Carry-over"
--   PASSED_HERE                this entry's own sitting is a published pass                                "Carry-over · passed"
--   PASSED_LATER               sat while owed; passed at a later sitting (cleared_session/semester)        "Carry-over · passed later (…)"
--   CLEARED_LATER_BY_TRANSFER  sat while owed; a transfer cleared it after (clearance_ref)                 "Carry-over · cleared later by your transfer (…)"
--   CLEARED_BY_PASS            not owed: passed before the sitting (a draft: at any sitting)               "Not required — passed …"
--   CLEARED_BY_TRANSFER        not owed: a transfer cleared it (V789; clearance_ref)                       "Not required — cleared by your transfer (…)"
--   SPILLOVER                  a spillover registration's course (V674), not owed, not passed              "Spillover course"
--   DECLARED                   declared by the student (V611), not owed, not passed                        "Carry-over (declared)"
--   SUMMER                     a Summer course (V779: semester 3 of a Summer the student takes), not owed  "Summer course …"
--   NOT_OWED                   placed by the results, not owed now, no pass and no clearance (e.g. now an elective, V689)   "Not owed now"
CREATE FUNCTION registration.registration_carry_states(p_registration uuid)
RETURNS TABLE(offering_id uuid, course_code text, carry_state text, cleared_session text, cleared_semester integer, clearance_ref text, note text)
LANGUAGE sql STABLE ROWS 10 SET jit = off AS $f$
    WITH g AS MATERIALIZED (
        SELECT r.id, r.student_id, r.session, r.semester, r.status,
               (r.status = 'LOCKED' OR (r.status = 'APPROVED' AND NOT registration.add_drop_open(r.student_id, r.session, r.semester))) AS sat
          FROM registration.course_registration r WHERE r.id = p_registration),
    ent AS MATERIALIZED (
        SELECT e.offering_id, o.course_code, e.status, e.added_as, catalogue.course_identity_codes(o.course_code) AS ids
          FROM g
          JOIN registration.entry e ON e.registration_id = g.id AND e.entry_type = 'CARRYOVER'
          JOIN catalogue.offering o ON o.id = e.offering_id),
    -- the rule, read once (nothing more is read for a registration with no carry-over on it)
    owed AS MATERIALIZED (
        SELECT DISTINCT a.course_code FROM g CROSS JOIN LATERAL registration.carryover_attempts(g.student_id) a WHERE EXISTS (SELECT 1 FROM ent)),
    -- a transfer's clearance of each course, the earliest cut first
    cl AS MATERIALIZED (
        SELECT DISTINCT ON (k.course_code) k.course_code, k.clearance_ref, k.cut_session, k.cut_semester
          FROM g CROSS JOIN LATERAL registration.cleared_carryovers(g.student_id) k WHERE EXISTS (SELECT 1 FROM ent)
         ORDER BY k.course_code, k.cut_session, k.cut_semester, k.clearance_ref),
    sp AS MATERIALIZED (
        SELECT registration.spillover_registration(g.student_id, g.session) AS spill,
               g.semester = 3 AND registration.is_summer_for(g.student_id, g.session, 3) AS summer
          FROM g WHERE EXISTS (SELECT 1 FROM ent)),
    j AS (
        SELECT n.offering_id, n.course_code, n.added_as,
               EXISTS (SELECT 1 FROM owed w WHERE w.course_code = ANY (n.ids)) AS is_owed,
               -- the entry's own sitting, as assessment.student_results reads it
               coalesce(g.sat AND n.status IN ('REGISTERED', 'APPROVED')
                        AND (SELECT f.stage = 'PUBLISHED' AND f.outcome = 'GRADED' AND f.points > 0
                               FROM assessment.course_final(g.student_id, n.offering_id) f), false) AS here
          FROM ent n CROSS JOIN g),
    k AS (
        SELECT j.*, c.clearance_ref, c.cut_session, c.cut_semester, p.session AS p_ses, p.semester AS p_sem, pb.session AS b_ses, pb.semester AS b_sem,
               coalesce((c.cut_session, c.cut_semester) <= (g.session, g.semester), false) AS cut_before
          FROM j
          CROSS JOIN g
          LEFT JOIN cl c ON c.course_code = j.course_code
          -- the latest pass, and (a sitting) the latest before it: read only for a course not owed and not passed here (OFFSET 0 keeps
          -- the test a gate, so an owed course never reads them)
          LEFT JOIN LATERAL (SELECT q.session, q.semester FROM registration.carryover_pass_of(g.student_id, j.course_code) q
                              WHERE NOT j.is_owed AND NOT j.here OFFSET 0) p ON true
          LEFT JOIN LATERAL (SELECT q.session, q.semester FROM registration.carryover_pass_before(g.student_id, j.course_code, g.session, g.semester) q
                              WHERE g.sat AND p.session IS NOT NULL OFFSET 0) pb ON true)
    SELECT k.offering_id, k.course_code, x.state,
           CASE x.state WHEN 'CLEARED_BY_PASS' THEN CASE WHEN g.sat THEN k.b_ses ELSE k.p_ses END
                        WHEN 'PASSED_LATER' THEN k.p_ses WHEN 'PASSED_HERE' THEN g.session END,
           CASE x.state WHEN 'CLEARED_BY_PASS' THEN CASE WHEN g.sat THEN k.b_sem ELSE k.p_sem END
                        WHEN 'PASSED_LATER' THEN k.p_sem WHEN 'PASSED_HERE' THEN g.semester END,
           CASE WHEN x.state IN ('CLEARED_BY_TRANSFER', 'CLEARED_LATER_BY_TRANSFER') THEN k.clearance_ref END,
           CASE x.state WHEN 'OWED' THEN 'Carry-over'
                        WHEN 'PASSED_HERE' THEN 'Carry-over · passed'
                        WHEN 'PASSED_LATER' THEN 'Carry-over · passed later (' || k.p_ses || ' ' || initcap(registration.semester_words(k.p_sem)) || ')'
                        WHEN 'CLEARED_LATER_BY_TRANSFER' THEN 'Carry-over · cleared later by your transfer (' || k.clearance_ref || ')'
                        WHEN 'CLEARED_BY_PASS' THEN 'Not required — passed '
                             || CASE WHEN g.sat THEN k.b_ses || ' ' || initcap(registration.semester_words(k.b_sem))
                                     ELSE k.p_ses || ' ' || initcap(registration.semester_words(k.p_sem)) END
                        WHEN 'CLEARED_BY_TRANSFER' THEN 'Not required — cleared by your transfer (' || k.clearance_ref || ')'
                        WHEN 'SPILLOVER' THEN 'Spillover course'
                        WHEN 'DECLARED' THEN 'Carry-over (declared)'
                        WHEN 'SUMMER' THEN coalesce((SELECT CASE WHEN ss.basis = 'AUTHORISED' THEN 'Summer course — named by the Academic Office'
                                                                 WHEN ss.basis = 'STUDENT_SELECTED' AND ss.state = 'CONFIRMED_OUTSTANDING'
                                                                      THEN 'Summer course — confirmed outstanding by the Academic Office' END
                                                       FROM registration.summer_selection ss
                                                      WHERE ss.student_id = g.student_id AND ss.session = g.session AND ss.course_code = k.course_code),
                                                    'Summer course')
                        ELSE 'Not owed now' END
      FROM k
      CROSS JOIN g
      LEFT JOIN sp ON true
      CROSS JOIN LATERAL (SELECT CASE WHEN k.is_owed THEN 'OWED'
                                      WHEN k.here THEN 'PASSED_HERE'
                                      -- a sitting: nothing cleared it before; a pass, or a transfer, came after
                                      WHEN g.sat AND k.b_ses IS NULL AND NOT k.cut_before AND k.p_ses IS NOT NULL THEN 'PASSED_LATER'
                                      WHEN g.sat AND k.b_ses IS NULL AND NOT k.cut_before AND k.clearance_ref IS NOT NULL THEN 'CLEARED_LATER_BY_TRANSFER'
                                      WHEN CASE WHEN g.sat THEN k.b_ses ELSE k.p_ses END IS NOT NULL THEN 'CLEARED_BY_PASS'
                                      WHEN k.clearance_ref IS NOT NULL THEN 'CLEARED_BY_TRANSFER'
                                      WHEN coalesce(sp.spill, false) THEN 'SPILLOVER'
                                      WHEN k.added_as = 'CARRY_OVER_DECLARED' THEN 'DECLARED'
                                      WHEN coalesce(sp.summer, false) THEN 'SUMMER'
                                      ELSE 'NOT_OWED' END AS state) x
     ORDER BY k.course_code
$f$;

-- the same for many registrations at once (a list, a report): exactly registration_carry_states for each one named, set-based. Every
-- CARRYOVER entry of the registrations named is read once and the owed pairs of their students once (registration.carryover_pairs_of,
-- one pass over the sheets): an entry whose course, under any code of its identity, is owed is OWED ("Carry-over") — the first state the
-- single reader tests, which reads nothing else for it; a registration holding any entry not owed (a passed, cleared, spillover, declared,
-- Summer one: few) is read whole by registration_carry_states itself, so the two never read a state apart (review round 2, Q1)
CREATE FUNCTION registration.registration_carry_states_many(p_registrations uuid[])
RETURNS TABLE(registration_id uuid, offering_id uuid, course_code text, carry_state text, cleared_session text, cleared_semester integer,
              clearance_ref text, note text)
LANGUAGE sql STABLE ROWS 100 SET jit = off AS $f$
    WITH ent AS MATERIALIZED (
        SELECT r.id AS rid, r.student_id AS sid, e.offering_id, o.course_code
          FROM registration.course_registration r
          JOIN registration.entry e ON e.registration_id = r.id AND e.entry_type = 'CARRYOVER'
          JOIN catalogue.offering o ON o.id = e.offering_id
         WHERE r.id = ANY (p_registrations)),
    -- each course's identity, once
    codes AS MATERIALIZED (SELECT k.code, catalogue.course_identity_codes(k.code) AS ids FROM (SELECT DISTINCT n.course_code AS code FROM ent n) k),
    -- the owed pairs of the students holding them, in one pass
    owed AS MATERIALIZED (SELECT DISTINCT p.student_id, p.course_code FROM registration.carryover_pairs_of(ARRAY(SELECT DISTINCT n.sid FROM ent n)) p),
    -- the entries whose course is owed under a code of its identity (a hash join on the student and the code, never a scan per entry)
    ow AS MATERIALIZED (
        SELECT DISTINCT n.rid, n.offering_id
          FROM ent n
          JOIN codes k ON k.code = n.course_code
          CROSS JOIN LATERAL unnest(k.ids) i(code)
          JOIN owed w ON w.student_id = n.sid AND w.course_code = i.code),
    -- the registrations holding an entry not owed: the single reader's
    other AS MATERIALIZED (
        SELECT DISTINCT n.rid FROM ent n WHERE NOT EXISTS (SELECT 1 FROM ow WHERE ow.rid = n.rid AND ow.offering_id = n.offering_id))
    SELECT n.rid, n.offering_id, n.course_code, 'OWED'::text, NULL::text, NULL::integer, NULL::text, 'Carry-over'::text
      FROM ent n
     WHERE EXISTS (SELECT 1 FROM ow WHERE ow.rid = n.rid AND ow.offering_id = n.offering_id)
       AND NOT EXISTS (SELECT 1 FROM other x WHERE x.rid = n.rid)
    UNION ALL
    SELECT x.rid, y.offering_id, y.course_code, y.carry_state, y.cleared_session, y.cleared_semester, y.clearance_ref, y.note
      FROM other x CROSS JOIN LATERAL registration.registration_carry_states(x.rid) y
     ORDER BY 1, 3
$f$;

-- a stale carry-over entry: the student's course on that class is not owed now and was cleared BEFORE the registration's period (a
-- published pass of its identity strictly before it, or a transfer whose cut is at or before it), and no mark of the student is on the
-- class. The fee readers ask it only for a carry-over the results placed (added_as and support_override_at NULL): such an entry charges
-- nothing (a marked one, one passed at its own sitting or later, stays charged). One student's lookups, by their indexes, whoever calls
-- it: the whole-register GST read runs with enable_nestloop = off (V468), which a lookup inherited would turn into hash joins over whole
-- tables (652 calls, 54 s in a season on the live-shaped copy; 0.8 s with it on)
CREATE FUNCTION registration.carryover_entry_stale(p_student uuid, p_session text, p_semester integer, p_offering uuid) RETURNS boolean
LANGUAGE sql STABLE SET jit = off SET enable_nestloop = on AS $f$
    SELECT NOT EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                        WHERE sc.student_id = p_student AND sh.offering_id = p_offering)
       AND (EXISTS (SELECT 1 FROM registration.carryover_pass_before(p_student, o.course_code, p_session, p_semester))
            OR EXISTS (SELECT 1 FROM registration.cleared_carryovers(p_student) k
                        WHERE k.course_code = o.course_code AND (k.cut_session, k.cut_semester) <= (p_session, p_semester)))
       AND NOT registration.carryover_owed_now(p_student, o.course_code)
      FROM catalogue.offering o WHERE o.id = p_offering
$f$;

-- ── 6b · no charge for a stale carry-over (P4) ────────────────────────────────────────────────────────────────────────────
-- the GST/EPS carry-over fee: a GST/EPS course passed before the session, at any sitting, under any code of its identity, is not carried;
-- and a carry-over the results placed that a pass (or a transfer) cleared before its registration, with no mark, is not "registered" —
-- the session's stale carry-overs read once each (the entry's own type carried in ent), never as a join filter: the whole-register read
-- (gst_eps_rows_all, enable_nestloop = off) otherwise tests every pair of a student's entries (the master report's summary passed 400 s
-- in a registration season, review round 2's live-shaped measurement)
SELECT pg_temp.v791_edit('finance.gst_eps_rows(text,uuid)'::regprocedure, ARRAY[
$a$o.id AS offering_id, o.course_code
              FROM base b
              JOIN registration.course_registration cr ON cr.student_id = b.id AND cr.session <= p_session$a$,
$b$o.id AS offering_id, o.course_code,
                   e.entry_type, e.added_as, e.support_override_at   -- V791: the entry's own type (a stale carry-over is read from it)
              FROM base b
              JOIN registration.course_registration cr ON cr.student_id = b.id AND cr.session <= p_session$b$,
$a$o.id AS offering_id, o.course_code
              FROM registration.course_registration cr
              JOIN base b ON b.id = cr.student_id$a$,
$b$o.id AS offering_id, o.course_code,
                   e.entry_type, e.added_as, e.support_override_at
              FROM registration.course_registration cr
              JOIN base b ON b.id = cr.student_id$b$,
$a$    -- registration.carryovers_at's rule as of the session's start: failed, not passed since, never an elective
    carry AS ($a$,
$b$    -- V791: the GST/EPS codes each student counts as passed before the session: every code passed and every code of its identity
    pass_codes AS (SELECT g.student_id, g.course_code AS code FROM res g WHERE g.passed AND g.session < p_session
                   UNION SELECT g.student_id, i.other FROM res g JOIN catalogue.course_identity_pairs() i ON i.code = g.course_code
                          WHERE g.passed AND g.session < p_session),
    -- registration.carryovers_at's rule as of the session's start: failed, never passed before the session (at any sitting, under any
    -- code of its identity), never an elective
    carry AS ($b$,
$a$                 AND NOT EXISTS (SELECT 1 FROM res g
                                  WHERE g.student_id = f.student_id AND g.course_code = f.course_code AND g.passed
                                    AND (g.session, g.semester) > (f.session, f.semester) AND g.session < p_session)$a$,
$b$                 AND NOT EXISTS (SELECT 1 FROM pass_codes g WHERE g.student_id = f.student_id AND g.code = f.course_code)$b$,
$a$    reg AS (SELECT x.student_id, x.course_code FROM ent x WHERE x.session = p_session AND x.entry_status NOT IN ('DROPPED', 'WITHDRAWN') GROUP BY x.student_id, x.course_code),$a$,
$b$    -- V791: a stale carry-over (registration.carryover_entry_stale: cleared before its registration, no mark on its class) is not
    --       registered; the session's carry-overs the results placed are tested once each, by their own entry
    stale AS MATERIALIZED (
        SELECT x.student_id, x.session, x.semester, x.offering_id FROM ent x
         WHERE x.session = p_session AND x.entry_status NOT IN ('DROPPED', 'WITHDRAWN')
           AND CASE WHEN x.entry_type = 'CARRYOVER' AND x.added_as IS NULL AND x.support_override_at IS NULL
                    THEN registration.carryover_entry_stale(x.student_id, x.session, x.semester, x.offering_id) ELSE false END),
    reg AS (SELECT x.student_id, x.course_code FROM ent x WHERE x.session = p_session AND x.entry_status NOT IN ('DROPPED', 'WITHDRAWN')
              AND NOT EXISTS (SELECT 1 FROM stale k WHERE k.student_id = x.student_id AND k.session = x.session AND k.semester = x.semester
                                                      AND k.offering_id = x.offering_id)
            GROUP BY x.student_id, x.course_code),$b$], 3);

-- a spillover semester is charged when a course is registered in it (V616): never for a stale carry-over alone
SELECT pg_temp.v791_edit('finance.reg_semesters(uuid,text)'::regprocedure, ARRAY[
$a$               AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))$a$,
$b$               -- V791: a stale carry-over (cleared before the registration, no mark) registers nothing
               AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                              AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
                                   OR NOT registration.carryover_entry_stale(cr.student_id, cr.session, cr.semester, e.offering_id)))$b$], 1);
SELECT pg_temp.v791_edit('finance.fee_profiles(text)'::regprocedure, ARRAY[
$a$                 WHERE cr.session = p_session AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))$a$,
$b$                 -- V791: as finance.reg_semesters, a stale carry-over (cleared before the registration, no mark) registers nothing
                 WHERE cr.session = p_session AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                                             AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
                                                                  OR NOT registration.carryover_entry_stale(cr.student_id, cr.session, cr.semester, e.offering_id)))$b$], 1);
-- V781's per-student copy of it (the Bursar's overpaid school fees desk, its wallet credit and refund, legacy_credit_excess): "NULL: every
-- student, exactly finance.fee_profiles" — the same clause (review round 2, Q3)
SELECT pg_temp.v791_edit('finance.fee_profiles_of(text,uuid[])'::regprocedure, ARRAY[
$a$AND cr.session = p_session AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))$a$,
$b$AND cr.session = p_session AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                         -- V791: as finance.fee_profiles, a stale carry-over (cleared before the registration, no mark) registers nothing
                                         AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
                                              OR NOT registration.carryover_entry_stale(cr.student_id, cr.session, cr.semester, e.offering_id)))$b$], 1);

-- the spillover card: of the courses on a semester's registration, the carry-overs no longer required (stale: they register nothing), so
-- the card does not say "nothing is owed unless you register a course" beside a course on the registration (review round 2, Q13)
SELECT pg_temp.v791_edit('finance.spillover_panel(uuid,text)'::regprocedure, ARRAY[
$a$                                                 WHERE cr.student_id = p_student AND cr.session = p_session AND cr.semester = x.n),$a$,
$b$                                                 WHERE cr.student_id = p_student AND cr.session = p_session AND cr.semester = x.n),
                          -- V791: of them, the carry-overs the results placed that are no longer required (registration.carryover_entry_stale)
                          'notRequiredCourses', (SELECT count(*) FROM registration.course_registration cr
                                                   JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                                  WHERE cr.student_id = p_student AND cr.session = p_session AND cr.semester = x.n
                                                    AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.support_override_at IS NULL
                                                    AND registration.carryover_entry_stale(p_student, cr.session, cr.semester, e.offering_id)),$b$], 1);

-- the SIWES fee (V777) follows a SIWES course held: never a stale carry-over
SELECT pg_temp.v791_edit('registration.siwes_reach(uuid,text)'::regprocedure, ARRAY[
$a$          JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
          JOIN catalogue.offering o ON o.id = e.offering_id$a$,
$b$          JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                   -- V791: a stale carry-over (cleared before the registration, no mark) is not held
                                   AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
                                        OR NOT registration.carryover_entry_stale(s.id, cr.session, cr.semester, e.offering_id))
          JOIN catalogue.offering o ON o.id = e.offering_id$b$], 1);
SELECT pg_temp.v791_edit('registration.siwes_entries_unpaid(text)'::regprocedure, ARRAY[
$a$     WHERE c.industrial_training AND c.state <> 'ENDED' AND registration.siwes_fee_subject(s.id)$a$,
$b$     WHERE c.industrial_training AND c.state <> 'ENDED' AND registration.siwes_fee_subject(s.id)
       -- V791: a stale carry-over (cleared before the registration, no mark) is not a SIWES course held
       AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
            OR NOT registration.carryover_entry_stale(s.id, cr.session, cr.semester, e.offering_id))$b$], 1);

-- ── 6c · the reports count a carry-over the student owes or sits, never a stale one (P8) ───────────────────────────────────
-- a counted carry-over: a CARRYOVER entry whose state (registration.registration_carry_states) is OWED, PASSED_HERE, PASSED_LATER,
-- CLEARED_LATER_BY_TRANSFER or DECLARED; one cleared before its registration, not owed, a Summer or a spillover course is not. The GST
-- permit (V728's repeat sitting), the examination card and the minimum-load exemption read the stored type as before.
-- A function whose columns change is dropped and created again with its comment (nothing in the database depends on it by reference)
CREATE FUNCTION pg_temp.v791_edit_columns(p_fn regprocedure, p_edits text[], p_markers integer) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i integer; n integer; src text; cmt text := obj_description(p_fn, 'pg_proc');
        sig text := p_fn::text;
BEGIN
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = p_fn;
    IF (length(src) - length(replace(src, 'V791:', ''))) / 5 <> 0 THEN RAISE EXCEPTION 'V791: % already carries a V791 marker', p_fn; END IF;
    FOR i IN 1 .. array_length(p_edits, 1) / 2 LOOP
        PERFORM pg_temp.v791_once(d, p_edits[2 * i - 1], p_fn::text || ' (anchor ' || i || ': ' || left(p_edits[2 * i - 1], 60) || ')');
        d := replace(d, p_edits[2 * i - 1], p_edits[2 * i]);
    END LOOP;
    EXECUTE 'DROP FUNCTION ' || sig;
    EXECUTE d;
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = sig::regprocedure;
    n := (length(src) - length(replace(src, 'V791:', ''))) / 5;
    IF n <> p_markers THEN RAISE EXCEPTION 'V791: % did not take its edit (% markers, % expected)', sig, n, p_markers; END IF;
    IF cmt IS NOT NULL THEN
        EXECUTE format('COMMENT ON FUNCTION %s IS %L', sig, cmt || ' V791: carry_over (and the carry_state column) counts a carry-over the student owes or sits — never one cleared before its registration, not owed, a Summer or a spillover course.');
    END IF;
END $f$;

-- the course registration report: carry_over (and its CARRY_OVER filters) by the state, and the state itself
SELECT pg_temp.v791_edit_columns('reporting.course_registration_rows(text,integer,jsonb)'::regprocedure, ARRAY[
$a$ eligible boolean)
 LANGUAGE sql$a$,
$b$ eligible boolean, carry_state text)
 LANGUAGE sql$b$,
$a$    x AS (
        SELECT s.id AS student_id,$a$,
$b$    x0 AS (
        SELECT s.id AS student_id,$b$,
$a$e.entry_type = 'CARRYOVER' AS carry_over, e.added_as,$a$,
$b$e.entry_type = 'CARRYOVER' AS carry_typed, e.added_as,$b$,
$a$
    SELECT x.*, CASE WHEN x.category IN ('GST', 'EPS') THEN x.holds_permit ELSE x.holds_card END AS eligible
      FROM x CROSS JOIN f$a$,
$b$,
    -- V791: the state of each carry-over listed (registration.registration_carry_states_many, read once for the registrations listed)
    cs AS MATERIALIZED (SELECT k.registration_id, k.offering_id, k.carry_state
                          FROM registration.registration_carry_states_many(ARRAY(SELECT DISTINCT x0.registration_id FROM x0 WHERE x0.carry_typed)) k),
    x AS (SELECT x0.*, k.carry_state,
                 x0.carry_typed AND coalesce(k.carry_state IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED'), false) AS carry_over
            FROM x0 LEFT JOIN cs k ON k.registration_id = x0.registration_id AND k.offering_id = x0.offering_id)
    SELECT x.student_id, x.matric_no, x.jamb_no, x.full_name, x.sex, x.faculty_code, x.faculty, x.dept_code, x.department, x.programme_code, x.programme,
           x.programme_category, x.admission_route, x.study_mode, x.centre_code, x.level, x.session, x.semester, x.registration_id, x.registration_status,
           x.submitted_at, x.approved_at, x.offering_id, x.course_code, x.shown_code, x.course_title, x.units, x.category, x.course_kind, x.curriculum,
           x.course_dept, x.entry_type, x.entry_status, x.carry_over, x.added_as, x.holds_card, x.holds_permit,
           CASE WHEN x.category IN ('GST', 'EPS') THEN x.holds_permit ELSE x.holds_card END AS eligible, x.carry_state
      FROM x CROSS JOIN f$b$,
$a$AND (f.reg_type IS NULL OR (f.reg_type = 'CARRY_OVER') = x.carry_over)$a$,
$b$AND (f.reg_type IS NULL OR CASE f.reg_type WHEN 'CARRY_OVER' THEN x.carry_over
                                                WHEN 'NOT_REQUIRED' THEN x.carry_typed AND NOT x.carry_over
                                                ELSE NOT x.carry_typed END)   -- V791: CURRENT is a course not registered as a carry-over; a carry-over not counted is its own type$b$], 2);
DO $cm$
DECLARE c text := obj_description('reporting.course_registration_rows(text,integer,jsonb)'::regprocedure, 'pg_proc');
        a text := 'type (CURRENT or CARRY_OVER, V663)';
BEGIN
    PERFORM pg_temp.v791_once(c, a, 'reporting.course_registration_rows (its comment)');
    EXECUTE format('COMMENT ON FUNCTION reporting.course_registration_rows(text,integer,jsonb) IS %L',
                   replace(c, a, 'type (CURRENT or CARRY_OVER, V663; V791: NOT_REQUIRED — a carry-over registered but not counted: cleared before its registration, not owed, a Summer or a spillover course; CURRENT is every course not registered as a carry-over)'));
END $cm$;

-- the examination readiness (and the master report that reads it): the carry-overs counted by the state
SELECT pg_temp.v791_edit('reporting.exam_readiness(text,integer,text,text,text,integer,text,text,text)'::regprocedure, ARRAY[
$a$    reg AS MATERIALIZED (
        SELECT r.student_id, r.id, r.status, r.level,$a$,
$b$    -- V791: the state of each carry-over on the semester's registrations (registration.registration_carry_states_many, read once)
    cs AS MATERIALIZED (
        SELECT k.registration_id, k.offering_id, k.carry_state
          FROM registration.registration_carry_states_many(ARRAY(
                   SELECT r.id FROM registration.course_registration r
                    WHERE r.session = p_session AND r.semester = p_semester AND r.student_id IN (SELECT st.student_id FROM st)
                      AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = r.id AND e.entry_type = 'CARRYOVER'
                                     AND e.status NOT IN ('DROPPED', 'WITHDRAWN')))) k),
    reg AS MATERIALIZED (
        SELECT r.student_id, r.id, r.status, r.level,$b$,
$a$count(e.offering_id) FILTER (WHERE e.status NOT IN ('DROPPED', 'WITHDRAWN') AND e.entry_type = 'CARRYOVER')::int AS carryovers,$a$,
$b$count(e.offering_id) FILTER (WHERE e.status NOT IN ('DROPPED', 'WITHDRAWN') AND e.entry_type = 'CARRYOVER'
                                            AND k.carry_state IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED'))::int AS carryovers,$b$,
$a$          LEFT JOIN catalogue.offering o ON o.id = e.offering_id
         WHERE r.session = p_session AND r.semester = p_semester$a$,
$b$          LEFT JOIN catalogue.offering o ON o.id = e.offering_id
          LEFT JOIN cs k ON k.registration_id = r.id AND k.offering_id = e.offering_id
         WHERE r.session = p_session AND r.semester = p_semester$b$,
$a$max(e.entry_type) FILTER (WHERE e.status NOT IN ('DROPPED', 'WITHDRAWN') AND o.course_code = p_course) AS course_entry_type$a$,
$b$max(CASE WHEN e.entry_type = 'CARRYOVER' AND k.carry_state NOT IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED')
                            THEN 'CARRYOVER/' || k.carry_state ELSE e.entry_type END)   -- V791: a carry-over not counted says its state
                   FILTER (WHERE e.status NOT IN ('DROPPED', 'WITHDRAWN') AND o.course_code = p_course) AS course_entry_type$b$], 2);

-- the examination attendance list of a class: each carry-over's state; the sheet's carryOver by it
SELECT pg_temp.v791_edit_columns('assessment.attendance_list(uuid,text,text,text)'::regprocedure, ARRAY[
$a$ eligibility text)
 LANGUAGE sql$a$,
$b$ eligibility text, carry_state text)
 LANGUAGE sql$b$,
$a$FROM catalogue.offering o JOIN catalogue.course c ON c.code = o.course_code WHERE o.id = p_offering)$a$,
$b$FROM catalogue.offering o JOIN catalogue.course c ON c.code = o.course_code WHERE o.id = p_offering),
    -- V791: the state of each carry-over of the class listed, read once for the class (registration.registration_carry_states_many)
    cs AS MATERIALIZED (
        SELECT k.registration_id, k.carry_state
          FROM registration.registration_carry_states_many(ARRAY(
                   SELECT e.registration_id FROM registration.entry e
                     JOIN registration.course_registration r ON r.id = e.registration_id AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED')
                    WHERE e.offering_id = p_offering AND e.entry_type = 'CARRYOVER' AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))) k
         WHERE k.offering_id = p_offering)$b$,
$a$ELSE CASE WHEN ci.student_id IS NOT NULL THEN 'CARD' ELSE 'NO_CARD' END END
      FROM o$a$,
$b$ELSE CASE WHEN ci.student_id IS NOT NULL THEN 'CARD' ELSE 'NO_CARD' END END,
           -- V791: a carry-over's state (registration.registration_carry_states), NULL for any other course
           cs.carry_state
      FROM o$b$,
$a$      LEFT JOIN registration.gst_eps_permit pm ON pm.student_id = s.id AND pm.session = o.session AND pm.semester = o.semester AND pm.revoked_at IS NULL
     WHERE$a$,
$b$      LEFT JOIN registration.gst_eps_permit pm ON pm.student_id = s.id AND pm.session = o.session AND pm.semester = o.semester AND pm.revoked_at IS NULL
      LEFT JOIN cs ON cs.registration_id = r.id AND e.entry_type = 'CARRYOVER'
     WHERE$b$], 2);
SELECT pg_temp.v791_edit('assessment.issue_attendance_sheet(uuid,integer,text,text,text,text)'::regprocedure, ARRAY[
$a$'carryOver', l.entry_type = 'CARRYOVER',
$a$,
$b$'carryOver', l.entry_type = 'CARRYOVER'   -- V791: a carry-over the student owes or sits, never a stale one
                                                                 AND coalesce(l.carry_state IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED'), false),
                                                 'carryState', l.carry_state,
$b$], 1);

-- the student's timetable: a carry-over is one the student owes or sits (the registration's states read once, not once a slot)
SELECT pg_temp.v791_edit('registration.student_timetable(uuid,text,integer)'::regprocedure, ARRAY[
$a$    SELECT DISTINCT s.weekday,$a$,
$b$    -- V791: the state of each carry-over on the registration, read once (registration.registration_carry_states)
    WITH cs AS MATERIALIZED (
        SELECT y.offering_id, y.carry_state
          FROM registration.course_registration r0 CROSS JOIN LATERAL registration.registration_carry_states(r0.id) y
         WHERE r0.student_id = p_student AND r0.session = p_session AND r0.semester = p_semester)
    SELECT DISTINCT s.weekday,$b$,
$a$p.surname || ', ' || p.given_names, e.entry_type = 'CARRYOVER'
$a$,
$b$p.surname || ', ' || p.given_names, e.entry_type = 'CARRYOVER'   -- V791: owed or sat, never a stale one
           AND coalesce(cs.carry_state IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED'), false)
$b$,
$a$      LEFT JOIN iam.person p ON p.id = o.lecturer_id$a$,
$b$      LEFT JOIN iam.person p ON p.id = o.lecturer_id
      LEFT JOIN cs ON cs.offering_id = e.offering_id$b$], 2);

-- ── 7 · recalculation on result events (rule D): a queue the events fill, a re-check that drains it ─────────────────────────
-- queue the students among those named who hold a carry-over the results placed on a draft (or a returned registration) of semester 1
-- or 2 — the one stored thing that must move when a result changes; one row a student a writing statement. plpgsql with a generic plan
-- (each score statement calls it, often with nobody to queue: an empty call returns at once, a full one is not planned again)
CREATE FUNCTION registration.carryover_recheck_queue(p_students uuid[], p_reason text) RETURNS integer LANGUAGE plpgsql
SET jit = off SET plan_cache_mode = force_generic_plan AS $f$
DECLARE k integer;
BEGIN
    IF coalesce(cardinality(p_students), 0) = 0 THEN RETURN 0; END IF;
    WITH q AS (
        INSERT INTO registration.carryover_recheck (student_id, reason)
        SELECT s.id, p_reason
          FROM (SELECT DISTINCT u AS id FROM unnest(p_students) u WHERE u IS NOT NULL) s
         WHERE EXISTS (SELECT 1 FROM registration.course_registration r
                         JOIN registration.entry e ON e.registration_id = r.id
                        WHERE r.student_id = s.id AND r.status IN ('DRAFT', 'RETURNED') AND r.semester IN (1, 2)
                          AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.support_override_at IS NULL
                          AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))
         ORDER BY s.id
        RETURNING 1)
    SELECT count(*)::int INTO k FROM q;
    RETURN k;
END $f$;

-- a score written (a new version: an entry, an upload, an amendment, a re-import) on a published sheet
CREATE FUNCTION registration.carryover_recheck_on_score() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    PERFORM registration.carryover_recheck_queue(
        ARRAY(SELECT DISTINCT n.student_id FROM n JOIN assessment.score_sheet sh ON sh.id = n.sheet_id WHERE sh.stage = 'PUBLISHED'), 'SCORE');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_carryover_recheck_score_ins AFTER INSERT ON assessment.score
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_score();
CREATE TRIGGER trg_carryover_recheck_score_upd AFTER UPDATE ON assessment.score
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_score();

-- a sheet published, or taken back from publication: every student with a score on it
CREATE FUNCTION registration.carryover_recheck_on_sheet() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    PERFORM registration.carryover_recheck_queue(
        ARRAY(SELECT DISTINCT sc.student_id FROM n JOIN o ON o.id = n.id JOIN assessment.score sc ON sc.sheet_id = n.id
               WHERE (n.stage = 'PUBLISHED') IS DISTINCT FROM (o.stage = 'PUBLISHED')), 'SHEET_STAGE');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_carryover_recheck_sheet AFTER UPDATE ON assessment.score_sheet
    REFERENCING OLD TABLE AS o NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_sheet();

-- a registration approved (or locked) with a published result of the student on it: a pass the results did not read becomes visible
CREATE FUNCTION registration.carryover_recheck_on_registration() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    PERFORM registration.carryover_recheck_queue(
        ARRAY(SELECT DISTINCT n.student_id FROM n JOIN o ON o.id = n.id
               WHERE n.status IN ('APPROVED', 'LOCKED') AND o.status NOT IN ('APPROVED', 'LOCKED')
                 AND EXISTS (SELECT 1 FROM registration.entry e
                               JOIN assessment.score_sheet sh ON sh.offering_id = e.offering_id AND sh.stage = 'PUBLISHED'
                               JOIN assessment.score sc ON sc.sheet_id = sh.id AND sc.student_id = n.student_id
                              WHERE e.registration_id = n.id)), 'REGISTRATION_APPROVED');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_carryover_recheck_registration AFTER UPDATE ON registration.course_registration
    REFERENCING OLD TABLE AS o NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_registration();

-- a twin linked or unlinked, an alias written: the students holding a draft's carry-over of either code
CREATE FUNCTION registration.carryover_recheck_on_identity() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    IF TG_TABLE_NAME = 'course_twin' THEN
        PERFORM registration.carryover_recheck_queue(
            ARRAY(SELECT DISTINCT r.student_id
                    FROM (SELECT n.bsu_code AS code FROM n UNION SELECT n.moau_code FROM n) k
                    JOIN catalogue.offering o ON o.course_code = k.code
                    JOIN registration.entry e ON e.offering_id = o.id AND e.entry_type = 'CARRYOVER'
                    JOIN registration.course_registration r ON r.id = e.registration_id AND r.status IN ('DRAFT', 'RETURNED')), 'TWIN');
    ELSE
        PERFORM registration.carryover_recheck_queue(
            ARRAY(SELECT DISTINCT r.student_id
                    FROM (SELECT n.alias_code AS code FROM n UNION SELECT n.course_code FROM n) k
                    JOIN catalogue.offering o ON o.course_code = k.code
                    JOIN registration.entry e ON e.offering_id = o.id AND e.entry_type = 'CARRYOVER'
                    JOIN registration.course_registration r ON r.id = e.registration_id AND r.status IN ('DRAFT', 'RETURNED')), 'ALIAS');
    END IF;
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_carryover_recheck_twin_ins AFTER INSERT ON catalogue.course_twin
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_identity();
CREATE TRIGGER trg_carryover_recheck_twin_upd AFTER UPDATE ON catalogue.course_twin
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_identity();
CREATE TRIGGER trg_carryover_recheck_alias_ins AFTER INSERT ON catalogue.course_alias
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_identity();
CREATE TRIGGER trg_carryover_recheck_alias_upd AFTER UPDATE ON catalogue.course_alias
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_identity();

-- an entry put on, or back on, an approved or locked registration whose class holds a published mark of the student — a removal undone
-- (V772), a duplicate decision undone (V702), an upload loaded again after its rollback (the result already on record, no score written)
-- — makes that mark the record's again: a pass the results did not read becomes visible (an entry on a draft is not a sitting)
CREATE FUNCTION registration.carryover_recheck_on_entry() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    IF TG_OP = 'INSERT' THEN
        PERFORM registration.carryover_recheck_queue(
            ARRAY(SELECT DISTINCT r.student_id FROM n
                    JOIN registration.course_registration r ON r.id = n.registration_id AND r.status IN ('APPROVED', 'LOCKED')
                   WHERE n.status IN ('REGISTERED', 'APPROVED')
                     AND EXISTS (SELECT 1 FROM assessment.score_sheet sh JOIN assessment.score sc ON sc.sheet_id = sh.id AND sc.student_id = r.student_id
                                  WHERE sh.offering_id = n.offering_id AND sh.stage = 'PUBLISHED')), 'ENTRY');
    ELSE
        PERFORM registration.carryover_recheck_queue(
            ARRAY(SELECT DISTINCT r.student_id FROM n
                    JOIN registration.course_registration r ON r.id = n.registration_id AND r.status IN ('APPROVED', 'LOCKED')
                   WHERE n.status IN ('REGISTERED', 'APPROVED')
                     AND NOT EXISTS (SELECT 1 FROM o WHERE o.registration_id = n.registration_id AND o.offering_id = n.offering_id
                                                       AND o.status IN ('REGISTERED', 'APPROVED'))
                     AND EXISTS (SELECT 1 FROM assessment.score_sheet sh JOIN assessment.score sc ON sc.sheet_id = sh.id AND sc.student_id = r.student_id
                                  WHERE sh.offering_id = n.offering_id AND sh.stage = 'PUBLISHED')), 'ENTRY');
    END IF;
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_carryover_recheck_entry_ins AFTER INSERT ON registration.entry
    REFERENCING NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_entry();
CREATE TRIGGER trg_carryover_recheck_entry_upd AFTER UPDATE ON registration.entry
    REFERENCING OLD TABLE AS o NEW TABLE AS n FOR EACH STATEMENT EXECUTE FUNCTION registration.carryover_recheck_on_entry();

-- the sweep: every student holding a carry-over the results placed on a draft or a returned registration (semesters 1 and 2) and not
-- queued already — the backstop for an event no trigger could see (a save deciding on a snapshot taken while a result's transaction was
-- still open); the API's schedule calls it, then the re-check
CREATE FUNCTION registration.carryover_recheck_sweep() RETURNS integer LANGUAGE plpgsql SET jit = off AS $f$
BEGIN
    RETURN registration.carryover_recheck_queue(
        ARRAY(SELECT DISTINCT r.student_id
                FROM registration.course_registration r
                JOIN registration.entry e ON e.registration_id = r.id
               WHERE r.status IN ('DRAFT', 'RETURNED') AND r.semester IN (1, 2) AND e.entry_type = 'CARRYOVER'
                 AND e.added_as IS NULL AND e.support_override_at IS NULL AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                 AND NOT EXISTS (SELECT 1 FROM registration.carryover_recheck q WHERE q.student_id = r.student_id)), 'SWEEP');
END $f$;

-- the re-check (the API's schedule calls it as the system actor): claims every queue row of up to p_limit STUDENTS (the oldest queued
-- first), takes off each one's drafts (and returned registrations; semesters 1 and 2) every carry-over the results placed whose class
-- holds no mark of theirs and whose course is not owed now on positive evidence — passed since or cleared by a transfer —, writes one
-- history row each, and removes the rows it claimed (a row queued while it runs stays for the next call). One re-check at a time, and
-- never while a reconciliation is applied (the two take one transaction lock): a second call returns at once ({busy: true}). The
-- registration row is held FOR NO KEY UPDATE before its entry, the order the submission (the student's, ICT Support's, the Student edit
-- page's) and the apply keep too, and which a student's save (its foreign-key checks hold the row FOR KEY SHARE) never waits on: none of
-- them deadlocks with another, and an entry taken off first is simply not found. Anything on a submitted, approved or locked registration
-- is the reconciliation's
CREATE FUNCTION registration.carryover_recheck_run(p_limit integer DEFAULT 200) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE v_students uuid[]; v_ids bigint[]; s uuid; x record; n_off int := 0; n_left int; v_why text;
BEGIN
    IF NOT pg_try_advisory_xact_lock(hashtext('registration.carryover_recheck_run')) THEN
        RETURN jsonb_build_object('claimed', 0, 'students', 0, 'takenOff', 0, 'left', (SELECT count(*) FROM registration.carryover_recheck), 'busy', true);
    END IF;
    v_students := ARRAY(SELECT q.student_id FROM registration.carryover_recheck q GROUP BY q.student_id ORDER BY min(q.id)
                         LIMIT greatest(coalesce(p_limit, 200), 1));
    v_ids := ARRAY(SELECT q.id FROM registration.carryover_recheck q WHERE q.student_id = ANY (v_students) ORDER BY q.id FOR UPDATE);
    FOREACH s IN ARRAY v_students LOOP
        FOR x IN SELECT r.id AS registration_id, e.offering_id, o.course_code
                   FROM registration.course_registration r
                   JOIN registration.entry e ON e.registration_id = r.id
                   JOIN catalogue.offering o ON o.id = e.offering_id
                  WHERE r.student_id = s AND r.status IN ('DRAFT', 'RETURNED') AND r.semester IN (1, 2)
                    AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.support_override_at IS NULL
                    AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                  ORDER BY r.id, e.offering_id LOOP
            -- the cheap test first: a mark of theirs on the class keeps the entry (examination history)
            CONTINUE WHEN EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                                   WHERE sc.student_id = s AND sh.offering_id = x.offering_id);
            CONTINUE WHEN NOT registration.carryover_not_owed_now(s, x.course_code);
            -- still a draft, held while its entry is taken off
            PERFORM 1 FROM registration.course_registration r WHERE r.id = x.registration_id AND r.status IN ('DRAFT', 'RETURNED') FOR NO KEY UPDATE;
            CONTINUE WHEN NOT FOUND;
            v_why := registration.carryover_not_owed_reason(s, x.course_code);
            DELETE FROM registration.entry e
             WHERE e.registration_id = x.registration_id AND e.offering_id = x.offering_id AND e.entry_type = 'CARRYOVER'
               AND e.added_as IS NULL AND e.support_override_at IS NULL AND e.status NOT IN ('DROPPED', 'WITHDRAWN');
            IF FOUND THEN
                INSERT INTO registration.carryover_event (student_id, registration_id, offering_id, course_code, action, via, reason)
                VALUES (s, x.registration_id, x.offering_id, x.course_code, 'TAKEN_OFF_DRAFT', 'RECHECK', v_why);
                n_off := n_off + 1;
            END IF;
        END LOOP;
    END LOOP;
    DELETE FROM registration.carryover_recheck q WHERE q.id = ANY (v_ids);
    SELECT count(*) INTO n_left FROM registration.carryover_recheck;
    RETURN jsonb_build_object('claimed', coalesce(cardinality(v_ids), 0), 'students', coalesce(cardinality(v_students), 0), 'takenOff', n_off, 'left', n_left);
END $f$;

-- ── 8 · the reconciliation of the students already on the portal (preview → authorised apply) ─────────────────────────────
-- who may do what (the office the request carries): DECIDE prepares, applies and cancels; READ previews and lists. Java holds the same sets
CREATE FUNCTION registration.carryover_reconcile_may(p_what text) RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT CASE p_what
               WHEN 'DECIDE' THEN x.o IN ('academic', 'registrar', 'dregistrar', 'super')
               WHEN 'READ'   THEN x.o IN ('academic', 'registrar', 'dregistrar', 'super', 'ict')
               ELSE false END
      FROM (SELECT coalesce(nullif(current_setting('moaum.actor_office', true), ''), '') AS o) x
$f$;
CREATE FUNCTION registration.carryover_reconcile_office_or_refuse(p_what text DEFAULT 'DECIDE') RETURNS void LANGUAGE plpgsql STABLE AS $f$
BEGIN
    IF registration.carryover_reconcile_may(coalesce(p_what, 'DECIDE')) THEN RETURN; END IF;
    IF p_what = 'READ' THEN
        RAISE EXCEPTION 'CRC_READ_OFFICE: the carry-over reconciliation is read by the Academic Office, the Registry and the Director of ICT' USING ERRCODE = '42501';
    END IF;
    RAISE EXCEPTION 'CRC_OFFICE: a carry-over reconciliation is prepared, applied and cancelled by the Academic Office, the Registrar or the Deputy Registrar'
        USING ERRCODE = '42501';
END $f$;
-- the person acting (the system's all-zero actor is nobody)
CREATE FUNCTION registration.carryover_reconcile_actor() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT nullif(nullif(current_setting('moaum.actor_id', true), ''), '00000000-0000-0000-0000-000000000000')::uuid
$f$;

-- ENTRIES: every carry-over the results placed (not on an ICT Support ticket), not dropped or withdrawn, on a registration of the session
-- (of the programme, the department or the student when given), whose state is not OWED, PASSED_HERE, PASSED_LATER,
-- CLEARED_LATER_BY_TRANSFER, DECLARED, SPILLOVER or SUMMER — what it is and what the reconciliation proposes:
--   DROP_NOT_OWED   cleared by a pass or a transfer BEFORE the registration's own sitting (it was never owed on it), no mark on its class,
--                   the registration not locked, its semester not closed, not a Summer course
--   KEEP_CLEARED    cleared, but the semester is closed, the registration locked, a mark recorded, or what cleared it came after the
--                   registration (owed when it was registered): history, kept as it is
--   REVIEW          SUMMER_DECISION (a Summer course: the Summer desk decides it) or NOT_OWED_NO_PASS (not owed, not passed)
-- The owed courses are read once a student and a registration whose every carry-over is owed (the usual case) is not read further
CREATE FUNCTION registration.carryover_reconcile_entries(p_session text, p_programme text, p_department text, p_student uuid)
RETURNS TABLE(student_id uuid, student_name text, matric_no text, programme_code text, registration_id uuid, offering_id uuid, course_code text,
              code_as_taken text, title text, session text, semester integer, registration_status text, entry_type text, entry_status text,
              failed_in text, first_failed_in text, result jsonb, carry_state text, action text, review_kind text, reason text, fee_note text)
LANGUAGE sql STABLE SET jit = off AS $f$
    WITH regs AS MATERIALIZED (
        SELECT r.id, r.student_id, r.session, r.semester, r.status
          FROM registration.course_registration r
          JOIN people.student s ON s.id = r.student_id
          LEFT JOIN ref.programme p ON p.code = s.programme_code
         WHERE r.session = p_session
           AND (p_student IS NULL OR r.student_id = p_student)
           AND (p_programme IS NULL OR s.programme_code = p_programme)
           AND (p_department IS NULL OR p.dept_code = p_department)
           AND EXISTS (SELECT 1 FROM registration.entry e
                        WHERE e.registration_id = r.id AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.support_override_at IS NULL
                          AND e.status NOT IN ('DROPPED', 'WITHDRAWN'))),
    -- the carry-overs the results placed on them, each course's identity read once
    ce AS MATERIALIZED (
        SELECT g.id AS rid, g.student_id AS sid, o.course_code AS code
          FROM regs g
          JOIN registration.entry e ON e.registration_id = g.id AND e.entry_type = 'CARRYOVER' AND e.added_as IS NULL AND e.support_override_at IS NULL
                                   AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
          JOIN catalogue.offering o ON o.id = e.offering_id),
    codes AS MATERIALIZED (SELECT k.code, catalogue.course_identity_codes(k.code) AS ids FROM (SELECT DISTINCT ce.code FROM ce) k),
    -- the owed courses, read once a student
    owed AS MATERIALIZED (
        SELECT DISTINCT s.sid, a.course_code FROM (SELECT DISTINCT ce.sid FROM ce) s CROSS JOIN LATERAL registration.carryover_attempts(s.sid) a),
    -- the registrations holding a carry-over that is not owed now: the only ones with anything to show
    cand AS MATERIALIZED (
        SELECT DISTINCT ce.rid FROM ce JOIN codes k ON k.code = ce.code
         WHERE NOT EXISTS (SELECT 1 FROM owed w WHERE w.sid = ce.sid AND w.course_code = ANY (k.ids))),
    rg AS MATERIALIZED (
        SELECT g.*, registration.semester_closed(g.student_id, g.session, g.semester) AS closed,
               g.semester = 3 AND registration.is_summer_for(g.student_id, g.session, 3) AS summer
          FROM regs g WHERE g.id IN (SELECT c.rid FROM cand c)),
    st AS MATERIALIZED (
        SELECT g.id AS rid, g.student_id AS sid, g.session AS ses, g.semester AS sem, g.status AS rstatus, g.closed, g.summer,
               cs.offering_id AS oid, cs.course_code AS code, cs.carry_state AS cstate, cs.cleared_session, cs.cleared_semester, cs.clearance_ref
          FROM rg g CROSS JOIN LATERAL registration.registration_carry_states(g.id) cs
         WHERE cs.carry_state NOT IN ('OWED', 'PASSED_HERE', 'PASSED_LATER', 'CLEARED_LATER_BY_TRANSFER', 'DECLARED', 'SPILLOVER', 'SUMMER')),
    c AS MATERIALIZED (
        SELECT st.*, e.entry_type AS etype, e.status AS estatus, at.code_as_taken AS as_taken, coalesce(at.title, o.title, cc.title) AS ctitle,
               cc.kind, s.surname, s.other_names, s.matric_no AS matric, s.admission_no, s.programme_code AS prog,
               EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                        WHERE sc.student_id = st.sid AND sh.offering_id = st.oid) AS marked,
               -- what cleared it came before the registration's own sitting (so it was never owed on it)
               CASE st.cstate WHEN 'CLEARED_BY_PASS' THEN EXISTS (SELECT 1 FROM registration.carryover_pass_before(st.sid, st.code, st.ses, st.sem))
                              WHEN 'CLEARED_BY_TRANSFER' THEN EXISTS (SELECT 1 FROM registration.cleared_carryovers(st.sid) k
                                                                       WHERE k.course_code = st.code AND (k.cut_session, k.cut_semester) <= (st.ses, st.sem))
                              ELSE false END AS before
          FROM st
          JOIN registration.entry e ON e.registration_id = st.rid AND e.offering_id = st.oid
          JOIN catalogue.offering o ON o.id = st.oid
          JOIN people.student s ON s.id = st.sid
          LEFT JOIN catalogue.course cc ON cc.code = st.code
          LEFT JOIN catalogue.course_as_taken at ON at.id = e.as_taken_id
         WHERE e.added_as IS NULL AND e.support_override_at IS NULL AND e.status NOT IN ('DROPPED', 'WITHDRAWN')),
    d AS (
        SELECT c.*,
               CASE WHEN c.cstate NOT IN ('CLEARED_BY_PASS', 'CLEARED_BY_TRANSFER') OR c.summer THEN 'REVIEW'
                    WHEN c.closed IS NULL AND c.rstatus <> 'LOCKED' AND NOT c.marked AND c.before THEN 'DROP_NOT_OWED'
                    ELSE 'KEEP_CLEARED' END AS act,
               CASE WHEN c.cstate NOT IN ('CLEARED_BY_PASS', 'CLEARED_BY_TRANSFER') THEN 'NOT_OWED_NO_PASS'
                    WHEN c.summer THEN 'SUMMER_DECISION' END AS rkind,
               ps.session AS p_ses, ps.semester AS p_sem, ps.course_code AS p_code, ps.grade AS p_grade, ps.total AS p_total,
               fl.session AS f_ses, fl.semester AS f_sem, fl.grade AS f_grade, fl.total AS f_total, fl.ca AS f_ca, fl.exam AS f_exam, fl.outcome AS f_outcome,
               registration.carryover_first_failed_in(c.sid, c.code) AS ff
          FROM c
          LEFT JOIN LATERAL registration.carryover_pass_of(c.sid, c.code) ps ON c.cstate = 'CLEARED_BY_PASS'
          LEFT JOIN LATERAL registration.carryover_failure_of(c.sid, c.code) fl ON true)
    SELECT d.sid, d.surname || ', ' || d.other_names, coalesce(d.matric, d.admission_no), d.prog, d.rid, d.oid, d.code, d.as_taken, d.ctitle,
           d.ses, d.sem, d.rstatus, d.etype, d.estatus,
           CASE WHEN d.f_ses IS NOT NULL THEN d.f_ses || ' semester ' || d.f_sem END, d.ff,
           CASE d.cstate
                WHEN 'CLEARED_BY_PASS' THEN jsonb_build_object('kind', 'PASS', 'session', d.p_ses, 'semester', d.p_sem, 'courseCode', d.p_code,
                                                               'grade', d.p_grade, 'total', d.p_total)
                WHEN 'CLEARED_BY_TRANSFER' THEN jsonb_build_object('kind', 'TRANSFER', 'clearanceRef', d.clearance_ref)
                ELSE CASE WHEN d.f_ses IS NOT NULL THEN jsonb_build_object('kind', 'FAIL', 'session', d.f_ses, 'semester', d.f_sem, 'grade', d.f_grade,
                                                                           'total', d.f_total, 'ca', d.f_ca, 'exam', d.f_exam, 'outcome', d.f_outcome) END END,
           d.cstate, d.act, d.rkind,
           CASE WHEN d.cstate = 'CLEARED_BY_PASS' THEN 'Passed ' || d.p_ses || ' ' || initcap(registration.semester_words(d.p_sem)) || ' ('
                                                       || d.p_code || coalesce(', ' || d.p_grade, '') || '): not owed'
                WHEN d.cstate = 'CLEARED_BY_TRANSFER' THEN 'Cleared by the transfer (' || d.clearance_ref || '): not owed'
                ELSE 'Not owed now (no published failure of it stands: e.g. it is an elective of the programme now) and not passed: the drop doors refuse it; '
                     || 'if it should not be on the registration the Director of ICT takes it off on Course Registration Correction' END
           || CASE WHEN d.act = 'DROP_NOT_OWED' THEN '; no mark is recorded on this registration, so it is dropped (kept on the record as dropped)'
                   WHEN d.act = 'KEEP_CLEARED' THEN
                        CASE WHEN d.closed IS NOT NULL THEN '; the semester is closed, so its registration is kept as history'
                             WHEN d.rstatus = 'LOCKED' THEN '; the registration is locked, so it is kept as history (its label reads cleared)'
                             WHEN d.marked THEN '; a mark is recorded on this registration, so it is kept as history (its label reads cleared)'
                             WHEN d.cstate = 'CLEARED_BY_PASS' THEN '; it was owed when registered and passed later, so it is kept as history'
                             ELSE '; it was owed when registered and cleared by the transfer later, so it is kept as history' END
                   WHEN d.rkind = 'SUMMER_DECISION' THEN '; a Summer course is decided on the Summer desk (the Academic Office decides it Not outstanding '
                                                         || 'there: a paid fee becomes a Summer credit and the entry is withdrawn)'
                   ELSE '' END,
           -- what the fees say of it: a stale carry-over (every DROP_NOT_OWED row is one) already charges nothing on the student's own
           -- readers, so dropping it moves no money; each fee it touches is said, joined (review round 2, Q14)
           CASE WHEN d.act = 'DROP_NOT_OWED' THEN nullif(concat_ws('; ',
                -- the GST/EPS fee of the session: another GST/EPS course still requires it, or none does
                CASE WHEN d.kind = 'GST' AND coalesce((SELECT ge.paid > 0 FROM finance.gst_entitlement(d.sid, d.ses) ge), false) THEN
                     coalesce((SELECT 'The GST fee paid for ' || d.ses || ' still covers ' || string_agg(DISTINCT x.course_code, ', ' ORDER BY x.course_code)
                                      || ': dropping ' || d.code || ' moves no money'
                                 FROM finance.gst_eps_rows(d.ses, d.sid) x WHERE x.counts AND x.course_code <> d.code HAVING count(*) > 0),
                              'The GST fee paid for ' || d.ses || ' is required by no GST/EPS course of the session (' || d.code
                              || CASE WHEN d.cstate = 'CLEARED_BY_TRANSFER' THEN ' was cleared by the transfer' ELSE ' was passed' END
                              || ' before this registration and charges nothing on it): the payment is on the GST/EPS desk''s review now, which decides '
                              || '(a refund or a reallocation); dropping it moves no money') END,
                -- the SIWES fee the entry stands on (V777)
                CASE WHEN EXISTS (SELECT 1 FROM registration.siwes_course_entry x WHERE x.course_registration_id = d.rid AND x.offering_id = d.oid) THEN
                     'The SIWES registration fee paid for ' || d.ses || ' stands on this course: '
                     || coalesce((SELECT 'it still covers ' || string_agg(DISTINCT y.course_code, ', ' ORDER BY y.course_code)
                                    FROM registration.siwes_course_entry y
                                    JOIN registration.entry e ON e.registration_id = y.course_registration_id AND e.offering_id = y.offering_id
                                                             AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                   WHERE y.student_id = d.sid AND y.session = d.ses AND NOT (y.course_registration_id = d.rid AND y.offering_id = d.oid)
                                  HAVING count(*) > 0),
                                 'once dropped it stands on no SIWES course; the refund desk may refund it whole') END,
                -- a spillover semester is charged when a course registers it (V616, V697); this one registers nothing
                CASE WHEN finance.is_spillover(d.sid)
                          AND NOT EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = d.rid AND e.offering_id <> d.oid AND e.status NOT IN ('DROPPED', 'WITHDRAWN')) THEN
                     CASE WHEN EXISTS (SELECT 1 FROM finance.payment_reference r
                                        WHERE r.student_id = d.sid AND r.session = d.ses AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL
                                          AND r.purpose LIKE 'School fees%' AND finance.purpose_semester(r.purpose) = d.sem)
                          THEN 'This is the only course of the spillover semester, but a school fees payment names the semester, so the semester stays charged; dropping it moves no money'
                          ELSE 'This is the only course of the spillover semester; '
                               || CASE WHEN d.cstate = 'CLEARED_BY_TRANSFER' THEN 'cleared by the transfer' ELSE 'passed' END
                               || ' before this registration, it registers nothing, so the semester''s spillover school fee is not charged for it; dropping it moves no money' END END), '') END
      FROM d
     ORDER BY coalesce(d.matric, d.admission_no), d.code, d.ses, d.sem
$f$;

-- one student's owed courses a person must look at (and the later failures of a course already passed that rule A clears), one row
-- a course and a reason — never acted on: IDENTITY_UNCERTAIN (a published pass under another code with the same catalogue title, not
-- linked as a twin or an alias: the reason says what can be done — the duplicate results desk, a merge on All Courses or on the
-- department's course page, a title to correct first, or the University's decision), PLACEHOLDER_MARK (the deciding F is an imported CA 5 + exam 5 or 0 + 0), OVERWRITTEN_PASS (an earlier version on
-- the deciding sheet was a pass), IMPORTED_39 (an imported total one short of the pass mark, never graced), RETAKE_NO_RESULT (retaken,
-- published without the student), LATER_FAIL_AFTER_PASS (passed, then failed: not owed under rule A, the later mark to be checked).
-- The student's results are read once and each failed course's identity once
CREATE FUNCTION registration.carryover_review_of(p_student uuid)
RETURNS TABLE(course_code text, review_kind text, carry_state text, session text, semester integer, registration_id uuid, offering_id uuid,
              failed_in text, first_failed_in text, result jsonb, reason text)
LANGUAGE sql STABLE ROWS 10 SET jit = off AS $f$
    WITH res AS MATERIALIZED (SELECT x.* FROM assessment.student_results(p_student) x WHERE x.published),
    cs AS MATERIALIZED (SELECT k.* FROM registration.carryover_states(p_student) k),
    -- each failed course: its last failure, its first, and its identity
    lastf AS MATERIALIZED (
        SELECT DISTINCT ON (x.course_code) x.course_code, x.session, x.semester, x.grade, x.ca, x.exam, x.total,
               catalogue.course_identity_codes(x.course_code) AS ids
          FROM res x WHERE x.outcome IN ('GRADED', 'ABSENT') AND x.points = 0
         ORDER BY x.course_code, x.session DESC, x.semester DESC),
    firstf AS MATERIALIZED (
        SELECT DISTINCT ON (x.course_code) x.course_code, x.session || ' semester ' || x.semester AS ff
          FROM res x WHERE x.outcome IN ('GRADED', 'ABSENT') AND x.points = 0
         ORDER BY x.course_code, x.session, x.semester),
    passes AS MATERIALIZED (SELECT x.course_code, x.session, x.semester, x.grade FROM res x WHERE x.outcome = 'GRADED' AND x.points > 0),
    -- the deciding failure of each owed course, with its latest score version
    fl AS MATERIALIZED (
        SELECT c.course_code, c.state, f.session, f.semester, f.registration_id, f.offering_id, f.sheet_id, f.grade, f.total, f.ca, f.exam, f.outcome,
               lv.imported, lv.ca AS v_ca, lv.exam AS v_exam, lv.total AS v_total, lv.version,
               (SELECT min(b.low) FROM policy.grade_band b
                 WHERE b.version_id = coalesce(policy.in_force('grading', policy.grading_scope(f.offering_id), current_date),
                                               policy.in_force('grading', 'UNIVERSITY', current_date)) AND b.points > 0) AS floor
          FROM cs c
          CROSS JOIN LATERAL registration.carryover_failure_of(p_student, c.course_code) f
          LEFT JOIN LATERAL (SELECT s.imported, s.ca, s.exam, s.total, s.version FROM assessment.score s
                              WHERE s.sheet_id = f.sheet_id AND s.student_id = p_student ORDER BY s.version DESC LIMIT 1) lv ON true),
    -- a pass under another code of the same catalogue title, not one course with the owed one: what can be done with the two codes. A
    -- merge is named only on catalogue.merge_course's own evidence, nothing blocking it, and where a screen offers it (review round 2, Q5):
    -- the same code written differently or a session copy (All Courses lists the pair, catalogue.duplicate_codes); the same title written
    -- the same way, level, semester and owning department, one curriculum (one group of the department's Duplicate courses panel); the
    -- same title written differently there (once one title is corrected the panel groups them); otherwise the University's question
    ident AS MATERIALIZED (
        SELECT c.course_code, u.course_code AS p_code, u.session, u.semester, u.grade, oc.dept_code AS owner,
               CASE WHEN f.session IS NOT NULL AND (u.session, u.semester) = (f.session, f.semester)
                         AND assessment.base_course_code(u.course_code) = assessment.base_course_code(c.course_code) THEN 'DUPLICATE'
                    WHEN NOT ((oc.code ~ '^BSU-' AND pc.code ~ '^MOAU-') OR (oc.code ~ '^MOAU-' AND pc.code ~ '^BSU-'))
                         AND (oc.curriculum IS NULL OR pc.curriculum IS NULL OR oc.curriculum = pc.curriculum)
                         AND (oc.general_office IS NULL OR pc.general_office IS NULL OR oc.general_office = pc.general_office)
                         AND oc.state <> 'ENDED' AND pc.state <> 'ENDED'
                         AND NOT EXISTS (SELECT 1 FROM catalogue.offering mo JOIN catalogue.offering ko ON ko.session = mo.session AND ko.semester = mo.semester
                                                                                                     AND ko.stream = mo.stream AND ko.course_code = oc.code
                                          WHERE mo.course_code = pc.code)
                    THEN CASE WHEN oc.code NOT LIKE 'DMO %' AND pc.code NOT LIKE 'DMO %'
                                   AND (catalogue.code_key(oc.code) = catalogue.code_key(pc.code)
                                        OR catalogue.code_key(catalogue.session_copy_base(pc.code)) = catalogue.code_key(oc.code)
                                        OR catalogue.code_key(catalogue.session_copy_base(oc.code)) = catalogue.code_key(pc.code)) THEN 'MERGE_CODE'
                              WHEN oc.level = pc.level AND oc.semester = pc.semester AND oc.dept_code IS NOT NULL AND oc.dept_code = pc.dept_code
                                   AND coalesce(oc.curriculum, '') = coalesce(pc.curriculum, '')
                                   AND lower(regexp_replace(btrim(oc.title), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(pc.title), '\s+', ' ', 'g')) THEN 'MERGE_TITLE'
                              WHEN oc.level = pc.level AND oc.semester = pc.semester AND oc.dept_code IS NOT NULL AND oc.dept_code = pc.dept_code
                                   AND coalesce(oc.curriculum, '') = coalesce(pc.curriculum, '') THEN 'TITLE_WRITTEN'
                              ELSE 'UNIVERSITY' END
                    ELSE 'UNIVERSITY' END AS how
          FROM cs c
          JOIN lastf lf ON lf.course_code = c.course_code
          JOIN catalogue.course oc ON oc.code = c.course_code
          LEFT JOIN fl f ON f.course_code = c.course_code
          CROSS JOIN LATERAL (SELECT x.course_code, x.session, x.semester, x.grade FROM passes x JOIN catalogue.course pc ON pc.code = x.course_code
                               WHERE x.course_code <> c.course_code AND NOT (x.course_code = ANY (lf.ids))
                                 AND catalogue.title_key(pc.title) = catalogue.title_key(oc.title)
                               ORDER BY x.session DESC, x.semester DESC, x.course_code LIMIT 1) u
          JOIN catalogue.course pc ON pc.code = u.course_code),
    flag AS (
        SELECT fl.course_code, 'PLACEHOLDER_MARK'::text AS kind, fl.session, fl.semester, fl.registration_id, fl.offering_id,
               'The deciding F is the old portal''s CA ' || fl.v_ca || ' + exam ' || fl.v_exam || ', imported: what it means is the University''s to confirm' AS why
          FROM fl WHERE fl.outcome = 'GRADED' AND fl.imported AND ((fl.v_ca = 5 AND fl.v_exam = 5) OR (fl.v_ca = 0 AND fl.v_exam = 0))
        UNION ALL
        SELECT fl.course_code, 'IMPORTED_39', fl.session, fl.semester, fl.registration_id, fl.offering_id,
               'The deciding F is an imported ' || coalesce(fl.v_ca + fl.v_exam, fl.v_total) || ', one short of the pass mark: an imported mark is never graced'
          FROM fl WHERE fl.outcome = 'GRADED' AND fl.imported AND fl.floor IS NOT NULL AND coalesce(fl.v_ca + fl.v_exam, fl.v_total) = fl.floor - 1
        UNION ALL
        SELECT fl.course_code, 'OVERWRITTEN_PASS', fl.session, fl.semester, fl.registration_id, fl.offering_id,
               'An earlier version on the deciding sheet was a pass (' || ov.mark || '); the latest version (' || coalesce((fl.v_ca + fl.v_exam)::text, fl.v_total::text, fl.outcome)
               || ') replaced it: the upload ledger says which mark stands'
          FROM fl
          CROSS JOIN LATERAL (SELECT max(coalesce(s.ca + s.exam, s.total)) AS mark FROM assessment.score s
                               WHERE s.sheet_id = fl.sheet_id AND s.student_id = p_student AND s.version < fl.version AND s.outcome = 'GRADED'
                                 AND coalesce(s.ca + s.exam, s.total) >= fl.floor) ov
         WHERE ov.mark IS NOT NULL
        UNION ALL
        SELECT c.course_code, 'RETAKE_NO_RESULT', c.sitting_session, c.sitting_semester, NULL::uuid, NULL::uuid,
               'Retaken ' || c.sitting_session || ' ' || initcap(registration.semester_words(c.sitting_semester))
               || CASE WHEN c.stage = 'NO_SHEET' THEN ': no score sheet of the class reached the portal and its session has ended; the result is to be uploaded'
                       ELSE ': the published result does not hold the student; the result is to be uploaded' END
          FROM cs c WHERE c.state = 'RETAKE_NO_RESULT'
        UNION ALL
        SELECT i.course_code, 'IDENTITY_UNCERTAIN', i.session, i.semester, NULL::uuid, NULL::uuid,
               'Passed ' || i.p_code || ' (' || i.session || ' ' || initcap(registration.semester_words(i.semester)) || coalesce(', ' || i.grade, '') || '), '
               || CASE i.how
                       WHEN 'DUPLICATE' THEN 'in the semester ' || i.course_code || ' was failed, under one base code: resolve it on the duplicate results desk keeping the pass (V702); the rule follows'
                       WHEN 'MERGE_CODE' THEN 'a course of the same title whose code is ' || i.course_code || '''s written differently (or a session copy of it): '
                                              || 'if they are one course, merge them on All Courses (its duplicate codes); the rule follows'
                       WHEN 'MERGE_TITLE' THEN 'a course of the same title and level as ' || i.course_code || ': if they are one course, merge them on the '
                                               || 'department''s course page (Duplicate courses, ' || i.owner || '); the rule follows'
                       WHEN 'TITLE_WRITTEN' THEN 'a course of the same level as ' || i.course_code || ' whose title is written differently: once one title is '
                                                 || 'corrected (Change code or title, on the course''s page) the department''s course page (Duplicate courses, '
                                                 || i.owner || ') can merge them; the rule follows'
                       ELSE 'a course of the same title as ' || i.course_code || ' that the portal does not hold as one course: the University decides whether they are one course' END
          FROM ident i),
    -- rule A: the last failure of a course with no pass of its own code after it but a pass of its identity before it
    clr AS MATERIALIZED (SELECT DISTINCT k.course_code FROM registration.cleared_carryovers(p_student) k),
    lfap AS (
        SELECT f.course_code, f.session, f.semester, f.grade AS f_grade, f.ca AS f_ca, f.exam AS f_exam, f.total AS f_total,
               p.course_code AS p_code, p.session AS p_ses, p.semester AS p_sem, p.grade AS p_grade
          FROM lastf f
          CROSS JOIN LATERAL (SELECT y.course_code, y.session, y.semester, y.grade FROM passes y
                               WHERE y.course_code = ANY (f.ids) AND (y.session, y.semester) < (f.session, f.semester)
                               ORDER BY y.session DESC, y.semester DESC LIMIT 1) p
         WHERE NOT EXISTS (SELECT 1 FROM passes y WHERE y.course_code = f.course_code AND (y.session, y.semester) > (f.session, f.semester))
           AND NOT EXISTS (SELECT 1 FROM cs c WHERE c.course_code = f.course_code)
           AND NOT EXISTS (SELECT 1 FROM clr k WHERE k.course_code = f.course_code)
           AND NOT registration.is_elective_for(p_student, f.course_code))
    SELECT g.course_code, g.kind, 'OWED', g.session, g.semester, g.registration_id, g.offering_id,
           fl.session || ' semester ' || fl.semester, ff.ff,
           CASE WHEN fl.session IS NOT NULL THEN jsonb_build_object('kind', 'FAIL', 'session', fl.session, 'semester', fl.semester, 'grade', fl.grade,
                                                                    'total', fl.total, 'ca', fl.ca, 'exam', fl.exam, 'outcome', fl.outcome) END,
           g.why
      FROM flag g LEFT JOIN fl ON fl.course_code = g.course_code LEFT JOIN firstf ff ON ff.course_code = g.course_code
    UNION ALL
    SELECT l.course_code, 'LATER_FAIL_AFTER_PASS', 'CLEARED_BY_PASS', l.session, l.semester, f.registration_id, f.offering_id,
           l.session || ' semester ' || l.semester, ff.ff,
           jsonb_build_object('kind', 'PASS', 'session', l.p_ses, 'semester', l.p_sem, 'courseCode', l.p_code, 'grade', l.p_grade),
           'Passed ' || l.p_code || ' ' || l.p_ses || ' ' || initcap(registration.semester_words(l.p_sem)) || coalesce(' (' || l.p_grade || ')', '')
           || ', then failed ' || l.session || ' ' || initcap(registration.semester_words(l.semester))
           || coalesce(' (' || coalesce((l.f_ca || ' + ' || l.f_exam), l.f_total::text) || ')', '')
           || ': not owed (a pass clears the course); the later mark is to be checked'
      FROM lfap l
      LEFT JOIN firstf ff ON ff.course_code = l.course_code
      LEFT JOIN LATERAL registration.carryover_failure_of(p_student, l.course_code) f ON true
$f$;

CREATE FUNCTION registration.carryover_reconcile_review(p_programme text, p_department text, p_student uuid)
RETURNS TABLE(student_id uuid, student_name text, matric_no text, programme_code text, registration_id uuid, offering_id uuid, course_code text,
              code_as_taken text, title text, session text, semester integer, registration_status text, entry_type text, entry_status text,
              failed_in text, first_failed_in text, result jsonb, carry_state text, action text, review_kind text, reason text, fee_note text)
LANGUAGE sql STABLE SET jit = off AS $f$
    WITH sts AS MATERIALIZED (
        SELECT s.id, s.surname, s.other_names, coalesce(s.matric_no, s.admission_no) AS matric, s.programme_code
          FROM people.student s LEFT JOIN ref.programme p ON p.code = s.programme_code
         WHERE CASE WHEN p_student IS NOT NULL THEN s.id = p_student
                    ELSE s.status IN ('ACTIVE', 'PROBATION', 'DEFERRED')
                         AND (p_programme IS NULL OR s.programme_code = p_programme)
                         AND (p_department IS NULL OR p.dept_code = p_department) END
           -- a student with a failure has a score row that is an absence or below the highest pass mark (a cheap superset, read by its index)
           AND EXISTS (SELECT 1 FROM assessment.score sc WHERE sc.student_id = s.id
                          AND (sc.outcome = 'ABSENT' OR (sc.outcome = 'GRADED' AND coalesce(sc.ca + sc.exam, sc.total) < 50)))),
    v AS MATERIALIZED (SELECT t.id AS sid, x.* FROM sts t CROSS JOIN LATERAL registration.carryover_review_of(t.id) x)
    SELECT t.id, t.surname || ', ' || t.other_names, t.matric, t.programme_code, v.registration_id, v.offering_id, v.course_code,
           at.code_as_taken, coalesce(at.title, cc.title), v.session, v.semester, r.status, e.entry_type, e.status,
           v.failed_in, v.first_failed_in, v.result, v.carry_state, 'REVIEW', v.review_kind, v.reason, NULL::text
      FROM v
      JOIN sts t ON t.id = v.sid
      LEFT JOIN catalogue.course cc ON cc.code = v.course_code
      LEFT JOIN registration.course_registration r ON r.id = v.registration_id
      LEFT JOIN registration.entry e ON e.registration_id = v.registration_id AND e.offering_id = v.offering_id
      LEFT JOIN catalogue.course_as_taken at ON at.id = e.as_taken_id
     ORDER BY t.matric, v.course_code, v.review_kind
$f$;

-- the preview (the owner's columns): ENTRIES by default (the session defaults to the University's current session), REVIEW for a
-- programme, a department or a student
CREATE FUNCTION registration.carryover_reconcile_preview(p_session text DEFAULT NULL, p_programme text DEFAULT NULL, p_department text DEFAULT NULL,
                                                         p_student uuid DEFAULT NULL, p_mode text DEFAULT 'ENTRIES')
RETURNS TABLE(student_id uuid, student_name text, matric_no text, programme_code text, registration_id uuid, offering_id uuid, course_code text,
              code_as_taken text, title text, session text, semester integer, registration_status text, entry_type text, entry_status text,
              failed_in text, first_failed_in text, result jsonb, carry_state text, action text, review_kind text, reason text, fee_note text)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
DECLARE v_mode text := upper(coalesce(nullif(btrim(p_mode), ''), 'ENTRIES'));
        v_session text := coalesce(nullif(btrim(p_session), ''), policy.university_current_session());
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('READ');
    IF v_mode = 'ENTRIES' THEN
        RETURN QUERY SELECT * FROM registration.carryover_reconcile_entries(v_session, nullif(btrim(p_programme), ''), nullif(btrim(p_department), ''), p_student);
    ELSIF v_mode = 'REVIEW' THEN
        IF nullif(btrim(p_programme), '') IS NULL AND nullif(btrim(p_department), '') IS NULL AND p_student IS NULL THEN
            RAISE EXCEPTION 'CRC_SCOPE: the review is read for a programme, a department or a student' USING ERRCODE = '23514';
        END IF;
        RETURN QUERY SELECT * FROM registration.carryover_reconcile_review(nullif(btrim(p_programme), ''), nullif(btrim(p_department), ''), p_student);
    ELSE
        RAISE EXCEPTION 'CRC_MODE: the preview is ENTRIES or REVIEW' USING ERRCODE = '23514';
    END IF;
END $f$;

-- prepare: the ENTRIES preview of the scope snapshot into a batch (rows of every action; only DROP_NOT_OWED is acted on). Prepares of one
-- session run one at a time (every scope lies within a session), so two prepared at once cannot both hold the same entries
CREATE FUNCTION registration.carryover_reconcile_prepare(p_session text DEFAULT NULL, p_programme text DEFAULT NULL, p_department text DEFAULT NULL,
                                                         p_student uuid DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE v_actor uuid := registration.carryover_reconcile_actor(); v_id uuid := gen_random_uuid(); v_ref text; n int; n_drop int; n_keep int; n_rev int;
        v_session text := coalesce(nullif(btrim(p_session), ''), policy.university_current_session()); v_pending text;
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('DECIDE');
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'CRC_ACTOR: a carry-over reconciliation is prepared by a named officer' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('registration.carryover_reconcile_prepare:' || coalesce(v_session, '')));
    v_ref := 'CRC/' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY') || '/' || lpad(nextval('registration.carryover_reconcile_seq')::text, 6, '0');
    INSERT INTO registration.carryover_reconcile_batch (id, ref, scope, prepared_by, prepared_office, note)
    VALUES (v_id, v_ref, jsonb_strip_nulls(jsonb_build_object('session', v_session, 'programme', nullif(btrim(p_programme), ''),
                                                              'department', nullif(btrim(p_department), ''), 'studentId', p_student)),
            v_actor, current_setting('moaum.actor_office', true), nullif(btrim(p_note), ''));
    INSERT INTO registration.carryover_reconcile_row (batch_id, student_id, registration_id, offering_id, course_code, code_as_taken, title, session, semester,
                                                      registration_status, entry_type, entry_status, failed_in, first_failed_in, result, carry_state, action,
                                                      review_kind, reason, fee_note)
    SELECT v_id, x.student_id, x.registration_id, x.offering_id, x.course_code, x.code_as_taken, x.title, x.session, x.semester,
           x.registration_status, x.entry_type, x.entry_status, x.failed_in, x.first_failed_in, x.result, x.carry_state, x.action, x.review_kind, x.reason, x.fee_note
      FROM registration.carryover_reconcile_entries(v_session, nullif(btrim(p_programme), ''), nullif(btrim(p_department), ''), p_student) x;
    GET DIAGNOSTICS n = ROW_COUNT;
    SELECT count(*) FILTER (WHERE y.action = 'DROP_NOT_OWED'), count(*) FILTER (WHERE y.action = 'KEEP_CLEARED'), count(*) FILTER (WHERE y.action = 'REVIEW')
      INTO n_drop, n_keep, n_rev FROM registration.carryover_reconcile_row y WHERE y.batch_id = v_id;
    IF n_drop = 0 THEN
        RAISE EXCEPTION 'CRC_NOTHING: nothing in this scope is to be dropped (% row(s) to keep or review are on the preview)', n USING ERRCODE = '23514';
    END IF;
    -- an entry a batch still prepared holds is decided by that batch first
    SELECT b.ref INTO v_pending
      FROM registration.carryover_reconcile_row x
      JOIN registration.carryover_reconcile_row y ON y.registration_id = x.registration_id AND y.offering_id = x.offering_id AND y.batch_id <> x.batch_id
                                                  AND y.action = 'DROP_NOT_OWED' AND y.outcome IS NULL
      JOIN registration.carryover_reconcile_batch b ON b.id = y.batch_id AND b.state = 'PREPARED'
     WHERE x.batch_id = v_id AND x.action = 'DROP_NOT_OWED'
     ORDER BY b.ref LIMIT 1;
    IF v_pending IS NOT NULL THEN
        RAISE EXCEPTION 'CRC_PENDING: % is prepared for some of these entries; it is applied or cancelled first', v_pending USING ERRCODE = '23514';
    END IF;
    UPDATE registration.carryover_reconcile_batch SET rows = n, counts = jsonb_build_object('drop', n_drop, 'keep', n_keep, 'review', n_rev) WHERE id = v_id;
    RETURN jsonb_build_object('batchId', v_id, 'ref', v_ref, 'rows', n, 'drop', n_drop, 'keep', n_keep, 'review', n_rev);
END $f$;

-- apply: a second officer; each DROP_NOT_OWED row re-checked live as it is now — still on the registration as a carry-over the results
-- placed, still cleared before the registration's sitting, no mark, the registration not locked, its semester not closed, not a Summer
-- course — and the entry marked DROPPED (never deleted; no registration, result or payment is touched), or skipped with why; one
-- transaction; a batch applied once. It runs while no re-check runs (it waits for the re-check's transaction lock, and a re-check started
-- meanwhile answers busy), so the two never hold two students' registrations in opposite orders; each registration row is held FOR NO KEY
-- UPDATE before its entries, as the submission and the re-check hold it (a student's save, whose foreign-key checks hold it FOR KEY SHARE,
-- never deadlocks with it); an entry a drop, a save or a submission took off first is skipped with what became of it, never counted
CREATE FUNCTION registration.carryover_reconcile_apply(p_batch uuid) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE b registration.carryover_reconcile_batch; v_actor uuid := registration.carryover_reconcile_actor(); g record; x record;
        n_app int := 0; n_skip int := 0; v_why text; v_now registration.entry;
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('DECIDE');
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'CRC_ACTOR: a carry-over reconciliation is applied by a named officer' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO b FROM registration.carryover_reconcile_batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CRC_NO_BATCH: no such carry-over reconciliation' USING ERRCODE = '23503'; END IF;
    IF b.state = 'APPLIED' THEN
        RETURN jsonb_build_object('batchId', b.id, 'ref', b.ref, 'alreadyApplied', true, 'applied', coalesce((b.counts ->> 'applied')::int, 0),
                                  'skipped', coalesce((b.counts ->> 'skipped')::int, 0));
    END IF;
    IF b.state = 'CANCELLED' THEN
        RAISE EXCEPTION 'CRC_CANCELLED: % was cancelled; a new one is prepared', b.ref USING ERRCODE = '23514';
    END IF;
    IF v_actor = b.prepared_by THEN
        RAISE EXCEPTION 'CRC_SAME_OFFICER: % was prepared by you; a second officer applies it', b.ref USING ERRCODE = '42501';
    END IF;
    IF coalesce(current_setting('moaum.reason', true), '') = '' THEN
        PERFORM set_config('moaum.reason', 'Carry-over reconciliation ' || b.ref || ': a stored carry-over no longer owed is dropped', true);
    END IF;
    -- one at a time with the re-check (its transaction lock, waited for): the two never meet two students' registrations in opposite orders
    PERFORM pg_advisory_xact_lock(hashtext('registration.carryover_recheck_run'));
    FOR g IN SELECT DISTINCT y.registration_id FROM registration.carryover_reconcile_row y
              WHERE y.batch_id = b.id AND y.action = 'DROP_NOT_OWED' AND y.outcome IS NULL ORDER BY 1 LOOP
        PERFORM 1 FROM registration.course_registration r WHERE r.id = g.registration_id FOR NO KEY UPDATE;
        FOR x IN SELECT y.student_id, y.offering_id, y.course_code, y.reason, r.status AS reg_status, r.session AS reg_session, r.semester AS reg_semester,
                        e.status AS entry_status, e.entry_type AS etype, e.added_as, e.support_override_at, cs.carry_state AS now_state,
                        EXISTS (SELECT 1 FROM assessment.score sc JOIN assessment.score_sheet sh ON sh.id = sc.sheet_id
                                 WHERE sc.student_id = y.student_id AND sh.offering_id = y.offering_id) AS marked
                   FROM registration.carryover_reconcile_row y
                   LEFT JOIN registration.course_registration r ON r.id = y.registration_id
                   LEFT JOIN registration.entry e ON e.registration_id = y.registration_id AND e.offering_id = y.offering_id
                   LEFT JOIN registration.registration_carry_states(g.registration_id) cs ON cs.offering_id = y.offering_id
                  WHERE y.batch_id = b.id AND y.registration_id = g.registration_id AND y.action = 'DROP_NOT_OWED' AND y.outcome IS NULL
                  ORDER BY y.offering_id LOOP
            v_why := CASE WHEN x.reg_status IS NULL OR x.entry_status IS NULL THEN 'the course is no longer on the registration'
                          WHEN x.entry_status IN ('DROPPED', 'WITHDRAWN') THEN 'the course is already ' || lower(x.entry_status)
                          WHEN registration.semester_closed(x.student_id, x.reg_session, x.reg_semester) IS NOT NULL THEN 'the semester is closed; its registrations are history'
                          WHEN x.reg_status = 'LOCKED' THEN 'the registration is locked'
                          WHEN x.reg_semester = 3 AND registration.is_summer_for(x.student_id, x.reg_session, 3) THEN 'a Summer course is decided on the Summer desk'
                          WHEN x.marked THEN 'a mark is recorded on its class since'
                          WHEN x.etype <> 'CARRYOVER' OR x.added_as IS NOT NULL OR x.support_override_at IS NOT NULL THEN 'the entry is no longer a carry-over the results placed'
                          WHEN x.now_state IS DISTINCT FROM 'CLEARED_BY_PASS' AND x.now_state IS DISTINCT FROM 'CLEARED_BY_TRANSFER'
                               THEN 'it is ' || coalesce(lower(replace(x.now_state, '_', ' ')), 'not a carry-over') || ' now'
                          WHEN x.now_state = 'CLEARED_BY_PASS'
                               AND NOT EXISTS (SELECT 1 FROM registration.carryover_pass_before(x.student_id, x.course_code, x.reg_session, x.reg_semester))
                               THEN 'it was passed after this registration (it was owed when registered)'
                          WHEN x.now_state = 'CLEARED_BY_TRANSFER'
                               AND NOT EXISTS (SELECT 1 FROM registration.cleared_carryovers(x.student_id) k
                                                WHERE k.course_code = x.course_code AND (k.cut_session, k.cut_semester) <= (x.reg_session, x.reg_semester))
                               THEN 'it was cleared by the transfer after this registration (it was owed when registered)' END;
            IF v_why IS NULL THEN
                UPDATE registration.entry SET status = 'DROPPED'
                 WHERE registration_id = g.registration_id AND offering_id = x.offering_id AND entry_type = 'CARRYOVER' AND added_as IS NULL
                   AND support_override_at IS NULL AND status NOT IN ('DROPPED', 'WITHDRAWN');
                IF NOT FOUND THEN
                    -- a drop, a save or a submission came first (this new statement sees what it committed): say which
                    SELECT * INTO v_now FROM registration.entry e WHERE e.registration_id = g.registration_id AND e.offering_id = x.offering_id;
                    v_why := CASE WHEN NOT FOUND THEN 'the course is no longer on the registration'
                                  WHEN v_now.status IN ('DROPPED', 'WITHDRAWN') THEN 'the course is already ' || lower(v_now.status)
                                  ELSE 'the entry is no longer a carry-over the results placed' END;
                END IF;
            END IF;
            IF v_why IS NULL THEN
                UPDATE registration.carryover_reconcile_row SET outcome = 'APPLIED', decided_at = clock_timestamp()
                 WHERE batch_id = b.id AND student_id = x.student_id AND course_code = x.course_code AND offering_id = x.offering_id;
                INSERT INTO registration.carryover_event (student_id, registration_id, offering_id, course_code, action, via, batch_id, reason)
                VALUES (x.student_id, g.registration_id, x.offering_id, x.course_code, 'DROPPED_NOT_OWED', 'RECONCILE', b.id, x.reason);
                n_app := n_app + 1;
            ELSE
                UPDATE registration.carryover_reconcile_row SET outcome = 'SKIPPED_CHANGED', outcome_reason = v_why, decided_at = clock_timestamp()
                 WHERE batch_id = b.id AND student_id = x.student_id AND course_code = x.course_code AND offering_id = x.offering_id;
                n_skip := n_skip + 1;
            END IF;
        END LOOP;
    END LOOP;
    UPDATE registration.carryover_reconcile_batch
       SET state = 'APPLIED', applied_by = v_actor, applied_office = current_setting('moaum.actor_office', true), applied_at = clock_timestamp(),
           counts = counts || jsonb_build_object('applied', n_app, 'skipped', n_skip)
     WHERE id = b.id;
    RETURN jsonb_build_object('batchId', b.id, 'ref', b.ref, 'alreadyApplied', false, 'applied', n_app, 'skipped', n_skip);
END $f$;

CREATE FUNCTION registration.carryover_reconcile_cancel(p_batch uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE b registration.carryover_reconcile_batch; v_actor uuid := registration.carryover_reconcile_actor();
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('DECIDE');
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'CRC_ACTOR: a carry-over reconciliation is cancelled by a named officer' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO b FROM registration.carryover_reconcile_batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'CRC_NO_BATCH: no such carry-over reconciliation' USING ERRCODE = '23503'; END IF;
    IF b.state = 'CANCELLED' THEN RETURN jsonb_build_object('batchId', b.id, 'ref', b.ref, 'alreadyCancelled', true); END IF;
    IF b.state <> 'PREPARED' THEN
        RAISE EXCEPTION 'CRC_APPLIED: % is applied and is not cancelled', b.ref USING ERRCODE = '23514';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN
        RAISE EXCEPTION 'CRC_REASON: say why the reconciliation is cancelled (at least 10 characters)' USING ERRCODE = '23514';
    END IF;
    UPDATE registration.carryover_reconcile_batch
       SET state = 'CANCELLED', cancelled_by = v_actor, cancelled_office = current_setting('moaum.actor_office', true), cancelled_at = clock_timestamp(),
           cancel_reason = btrim(p_reason)
     WHERE id = b.id;
    RETURN jsonb_build_object('batchId', b.id, 'ref', b.ref, 'alreadyCancelled', false);
END $f$;

CREATE FUNCTION registration.carryover_reconcile_batches(p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid, ref text, scope jsonb, state text, rows integer, counts jsonb, note text, prepared_by uuid, prepared_by_name text,
              prepared_office text, prepared_at timestamptz, applied_by uuid, applied_by_name text, applied_office text, applied_at timestamptz,
              cancelled_by uuid, cancelled_by_name text, cancelled_office text, cancelled_at timestamptz, cancel_reason text, total bigint)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('READ');
    RETURN QUERY
    SELECT b.id, b.ref, b.scope, b.state, b.rows, b.counts, b.note,
           b.prepared_by, (SELECT p.surname || ', ' || p.given_names FROM iam.person p WHERE p.id = b.prepared_by), b.prepared_office, b.prepared_at,
           b.applied_by, (SELECT p.surname || ', ' || p.given_names FROM iam.person p WHERE p.id = b.applied_by), b.applied_office, b.applied_at,
           b.cancelled_by, (SELECT p.surname || ', ' || p.given_names FROM iam.person p WHERE p.id = b.cancelled_by), b.cancelled_office, b.cancelled_at,
           b.cancel_reason, count(*) OVER ()
      FROM registration.carryover_reconcile_batch b
     ORDER BY b.prepared_at DESC, b.ref DESC
     LIMIT greatest(coalesce(p_limit, 50), 1) OFFSET greatest(coalesce(p_offset, 0), 0);
END $f$;

CREATE FUNCTION registration.carryover_reconcile_rows(p_batch uuid)
RETURNS TABLE(batch_id uuid, student_id uuid, student_name text, matric_no text, programme_code text, registration_id uuid, offering_id uuid,
              course_code text, code_as_taken text, title text, session text, semester integer, registration_status text, entry_type text,
              entry_status text, failed_in text, first_failed_in text, result jsonb, carry_state text, action text, review_kind text, reason text,
              fee_note text, outcome text, outcome_reason text, decided_at timestamptz, entry_status_now text)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
BEGIN
    PERFORM registration.carryover_reconcile_office_or_refuse('READ');
    RETURN QUERY
    SELECT y.batch_id, y.student_id, s.surname || ', ' || s.other_names, coalesce(s.matric_no, s.admission_no), s.programme_code,
           y.registration_id, y.offering_id, y.course_code, y.code_as_taken, y.title, y.session, y.semester, y.registration_status, y.entry_type,
           y.entry_status, y.failed_in, y.first_failed_in, y.result, y.carry_state, y.action, y.review_kind, y.reason, y.fee_note, y.outcome, y.outcome_reason,
           y.decided_at,
           e.status
      FROM registration.carryover_reconcile_row y
      JOIN people.student s ON s.id = y.student_id
      LEFT JOIN registration.entry e ON e.registration_id = y.registration_id AND e.offering_id = y.offering_id
     WHERE y.batch_id = p_batch
     ORDER BY coalesce(s.matric_no, s.admission_no), y.course_code, y.session, y.semester;
END $f$;

-- ── 9 · the students with a carry-over on a draft are queued for the re-check (nothing is taken off by the migration) ─────────
DO $q$
DECLARE n int;
BEGIN
    n := registration.carryover_recheck_queue(ARRAY(SELECT DISTINCT r.student_id FROM registration.course_registration r
                                                      JOIN registration.entry e ON e.registration_id = r.id
                                                     WHERE r.status IN ('DRAFT', 'RETURNED') AND r.semester IN (1, 2) AND e.entry_type = 'CARRYOVER'
                                                       AND e.added_as IS NULL AND e.support_override_at IS NULL AND e.status NOT IN ('DROPPED', 'WITHDRAWN')),
                                              'MIGRATION');
    RAISE NOTICE 'V791: % student(s) with a carry-over on a draft queued for the re-check', n;
END $q$;

-- ── 10 · the root stays inlinable and every set-based function runs without JIT ─────────────────────────────────────────
DO $p$
DECLARE r record;
BEGIN
    FOR r IN SELECT p.oid::regprocedure AS fn, p.proconfig, l.lanname, p.provolatile, p.proisstrict, p.prosecdef
               FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
              WHERE p.oid IN ('registration.carryover_attempts_all(uuid)'::regprocedure, 'catalogue.course_identity_pairs()'::regprocedure,
                              'catalogue.course_identity_codes(text)'::regprocedure, 'registration.carryover_passed_now(uuid,text)'::regprocedure,
                              'registration.carryover_not_owed_now(uuid,text)'::regprocedure) LOOP
        IF r.proconfig IS NOT NULL OR r.lanname <> 'sql' OR r.provolatile <> 's' OR r.proisstrict OR r.prosecdef THEN
            RAISE EXCEPTION 'V791: % must stay an inlinable SQL reader (STABLE, no SET, not strict, not security definer)', r.fn;
        END IF;
    END LOOP;
    FOR r IN SELECT x.fn::regprocedure AS fn, p.proconfig
               FROM unnest(ARRAY['registration.carryover_pass_of(uuid,text)', 'registration.carryover_failure_of(uuid,text)',
                                 'registration.carryover_states(uuid)', 'registration.carryover_not_owed_reason(uuid,text)',
                                 'registration.registration_carry_states(uuid)', 'registration.carryover_recheck_queue(uuid[],text)',
                                 'registration.carryover_recheck_on_score()', 'registration.carryover_recheck_on_sheet()',
                                 'registration.carryover_recheck_on_registration()', 'registration.carryover_recheck_on_identity()',
                                 'registration.carryover_recheck_run(integer)', 'registration.carryover_reconcile_entries(text,text,text,uuid)',
                                 'registration.carryover_review_of(uuid)', 'registration.carryover_reconcile_review(text,text,uuid)',
                                 'registration.carryover_reconcile_preview(text,text,text,uuid,text)',
                                 'registration.carryover_reconcile_prepare(text,text,text,uuid,text)', 'registration.carryover_reconcile_apply(uuid)',
                                 'registration.carryover_reconcile_cancel(uuid,text)', 'registration.carryover_reconcile_batches(integer,integer)',
                                 'registration.carryover_reconcile_rows(uuid)', 'registration.carryover_pairs(text)',
                                 'registration.carryover_students(text)', 'registration.summer_carry_students(uuid[])',
                                 'registration.summer_evidence(text,uuid[])', 'registration.carryover_pass_before(uuid,text,text,integer)',
                                 'registration.carryover_first_failed_in(uuid,text)', 'registration.carryover_owed_now(uuid,text)',
                                 'registration.registration_carry_states_many(uuid[])', 'registration.carryover_entry_stale(uuid,text,integer,uuid)',
                                 'registration.carryover_recheck_on_entry()', 'registration.carryover_recheck_sweep()',
                                 'registration.carryover_pairs_of(uuid[])']) x(fn)
               JOIN pg_proc p ON p.oid = x.fn::regprocedure LOOP
        IF NOT ('jit=off' = ANY (coalesce(r.proconfig, '{}'))) THEN
            RAISE EXCEPTION 'V791: % must run with jit = off', r.fn;
        END IF;
    END LOOP;
END $p$;

-- ── 11 · what each is ───────────────────────────────────────────────────────────────────────────────────────────────
COMMENT ON FUNCTION registration.carryover_attempts_all(uuid) IS
  'V789: the owed attempts before any transfer clearance — the rule itself; readers read registration.carryover_attempts. V791: rule A — a published pass of any code of the course''s identity (catalogue.course_identity_codes), at any sitting, before or after the failure, clears every failure of it.';
COMMENT ON FUNCTION catalogue.course_identity_pairs() IS
  'V791: every live pair of codes that are one course, both ways — a BSU- code and its MOAU- twin (catalogue.course_twin, not unlinked), a code merged into another and the code it was merged into (catalogue.course_alias)';
COMMENT ON FUNCTION catalogue.course_identity_codes(text) IS
  'V791: the codes of one course — its own and each code paired with it (catalogue.course_identity_pairs), distinct and sorted; the one identity reading every V791 change that matches a pass to a failure reads';
COMMENT ON FUNCTION registration.carryover_pairs(text) IS
  'V791: the owed (student, course) pairs of a department''s active and probation students, or of every department''s (NULL), in one pass, with the course''s catalogue title and the units of its last failed attempt — registration.carryover_students'' own text with the course kept (its students are carryover_students''; the elective rule read as registration.is_elective_for reads it)';
COMMENT ON FUNCTION registration.carryover_pass_of(uuid, text) IS 'V791: the latest published pass of a course under any code of its identity (as assessment.student_results reads a pass)';
COMMENT ON FUNCTION registration.carryover_pass_before(uuid, text, text, integer) IS 'V791: the latest published pass of a course under any code of its identity strictly before a period (what cleared a carry-over before the registration holding it)';
COMMENT ON FUNCTION registration.carryover_failure_of(uuid, text) IS 'V791: the latest published failure (a graded F or an absence) of a course under its own code, with its sheet';
COMMENT ON FUNCTION registration.carryover_first_failed_in(uuid, text) IS 'V791: the first published failure of a course under its own code (''2023/2024 semester 1''): where it was originally failed';
COMMENT ON FUNCTION registration.carryover_owed_now(uuid, text) IS 'V791: a failure of the course, under any code of its identity, is owed now';
COMMENT ON FUNCTION registration.carryover_states(uuid) IS
  'V791: each course registration.carryovers owes, with what happened since its last owed failure — FAILED (a later failure under a code of its identity too), RETAKE_PENDING (retaken, the result not published: no sheet in a session still running, ENTRY … SENATE, held for the Senate, the registration not approved; or a re-sit or special of the failed class not yet published), RETAKE_NO_RESULT (published without the student, or no sheet in a session the student has moved on from — before their own session, people.student_current_session) or RETAKE_EXEMPTED (published exempted: not a pass); the course is owed in every case';
COMMENT ON FUNCTION registration.carryover_passed_now(uuid, text) IS 'V791: the course is not owed now and the student holds a published pass of a code of its identity';
COMMENT ON FUNCTION registration.carryover_not_owed_now(uuid, text) IS 'V791: not owed now on positive evidence — cleared by a transfer (V789) or passed';
COMMENT ON FUNCTION registration.carryover_not_owed_reason(uuid, text) IS 'V791: the words of that evidence, for the carry-over history';
COMMENT ON FUNCTION registration.registration_carry_states(uuid) IS
  'V791: the state of every CARRYOVER entry of a registration, read live — OWED, PASSED_HERE, PASSED_LATER, CLEARED_LATER_BY_TRANSFER, CLEARED_BY_PASS, CLEARED_BY_TRANSFER, SPILLOVER, DECLARED, SUMMER, NOT_OWED — with the student''s words; on a locked registration, or an approved one whose add and drop has closed, what cleared the course is judged against its own period (an approved one in its add and drop is read as things stand)';
COMMENT ON FUNCTION registration.registration_carry_states_many(uuid[]) IS 'V791: registration.registration_carry_states for many registrations at once (a list, a report), each with its registration — set-based: an entry owed (registration.carryover_pairs_of, one pass) is OWED, a registration holding any other is read by the single reader';
COMMENT ON FUNCTION registration.carryover_pairs_of(uuid[]) IS
  'V791: the owed (student, course) pairs of the students named, whatever their status, in one pass — registration.carryover_pairs'' own text with its students taken from the array (for each student exactly the courses of registration.carryover_attempts)';
COMMENT ON FUNCTION registration.carryover_entry_stale(uuid, text, integer, uuid) IS
  'V791: a carry-over entry no fee reads — not owed now, cleared before its registration''s period (a pass of its identity, or a transfer''s cut), no mark of the student on its class';
COMMENT ON FUNCTION registration.carryover_recheck_queue(uuid[], text) IS 'V791: queue the students named who hold a carry-over the results placed on a draft (one row a student a call)';
COMMENT ON FUNCTION registration.carryover_recheck_sweep() IS 'V791: queue every student holding a carry-over the results placed on a draft who is not queued already (the backstop the schedule calls)';
COMMENT ON FUNCTION registration.carryover_recheck_run(integer) IS
  'V791: the re-check — claims every queue row of up to p_limit students, takes a carry-over no longer owed (passed since, or cleared by a transfer; no mark on its class) off their drafts, writes the history, removes the rows it claimed; one at a time';
COMMENT ON FUNCTION registration.carryover_reconcile_entries(text, text, text, uuid) IS 'V791: the ENTRIES preview — stored carry-overs that are not owed, with the proposed action (dropped only when cleared before the registration, in a semester not closed)';
COMMENT ON FUNCTION registration.carryover_review_of(uuid) IS 'V791: one student''s carry-overs for review (identity, placeholder marks, overwritten passes, imported 39s, retakes with no result, later failures after a pass)';
COMMENT ON FUNCTION registration.carryover_reconcile_review(text, text, uuid) IS 'V791: the REVIEW preview of a programme, a department or a student';
COMMENT ON FUNCTION registration.carryover_reconcile_preview(text, text, text, uuid, text) IS 'V791: the reconciliation preview (ENTRIES or REVIEW), the owner''s columns';
COMMENT ON FUNCTION registration.carryover_reconcile_prepare(text, text, text, uuid, text) IS 'V791: a batch prepared from the ENTRIES preview (CRC/yyyy/nnnnnn)';
COMMENT ON FUNCTION registration.carryover_reconcile_apply(uuid) IS 'V791: a batch applied by a second officer — each row re-checked, the entry DROPPED (never deleted) or skipped with why; once';
COMMENT ON FUNCTION registration.carryover_reconcile_cancel(uuid, text) IS 'V791: a prepared batch cancelled with a reason';
COMMENT ON FUNCTION registration.carryover_reconcile_batches(integer, integer) IS 'V791: the reconciliation batches, newest first';
COMMENT ON FUNCTION registration.carryover_reconcile_rows(uuid) IS 'V791: a batch''s rows with the student and what became of each';

COMMIT;
