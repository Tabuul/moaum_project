-- V789. Former-department carry-overs cleared after an underperformance transfer with a level step-down.
--
-- The owner's master prompt of 23 November 2026 (section A): a student transferred from one department or programme to another for
-- academic underperformance, with the level stepped down, the transfer approved and completed in the portal, no longer registers the
-- carry-over courses of the former department. They are cleared for registration purposes — never by deleting a registration, a
-- result, a mark, a GPA or CGPA or any history — while the new programme's own carry-overs stay owed; the act is recorded, audited,
-- idempotent and held by the database, with a desk for the Academic Office, the Registry and the Director of ICT (who reads, re-checks
-- and asks, but never decides), and the transfers already made are reconciled on a review screen where an ambiguous case is flagged,
-- never cleared. The owner's decisions: the ground is recorded by an officer with the Senate or committee reference, AND a recorded
-- level drop is required (both facts, never inferred); existing transfers are classified on the review screen; a cleared carry-over
-- is cleared everywhere carry-overs count, graduation clearance included.
--
-- What V789 adds (all in registration):
--   transfer_clearance            one row per completed transfer (an effected inter-departmental transfer, a completed academic-transfer
--                                 swap, a restored old-portal transfer): its recorded facts — the ground and reference, the step-down and
--                                 its basis, the effective period — and its state (UNCLASSIFIED, NOT_ELIGIBLE, NO_STEP_DOWN, REVIEW,
--                                 CLEARED, REVOKED); ref TCL/YYYY/NNNNNN
--   transfer_clearance_course     one line per former-department carry-over course as identified, with its verdict (CLEARED, KEPT_NEW_
--                                 PROGRAMME, KEPT_GENERAL, REVIEW) — the only thing the carry-over readers' filter reads; kept as found
--   transfer_clearance_event      the write-once history (the owner's audit record)
--   transfer_clearance_request    the Director of ICT asks, an academic office decides (TCR-YYYY-NNNNN)
-- The carry-over rule keeps one root: registration.carryover_attempts_all holds V771's rule verbatim; registration.carryover_attempts
-- reads it less what a clearance in force covers (registration.cleared_carryovers), so every reader of the rule follows; the readers with
-- their own copy of it (carryovers_at, carryover_students, summer_carry_students), the declared set, the picker, the draft, the drop,
-- the history and Summer's evidence are restated by text, each anchor asserted to occur once. Nothing is cleared by the migration: it
-- only lists the completed transfers already on the portal (none on a fresh database) for the review screen.
-- Every set-based function runs with jit = off (CI's PostgreSQL 17 compiles a statement a never-analysed database estimates above
-- 100,000, once a call); the readers' root stays inlinable SQL with no SET.
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V789: former-department carry-overs cleared after an underperformance transfer', true);

-- ── 0 · presence checks: what V789 restates is as main left it ─────────────────────────────────────────────────────
CREATE FUNCTION pg_temp.v789_md5(p regprocedure, p_md5 text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
    IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = p), E'\r', '')) IS DISTINCT FROM p_md5 THEN
        RAISE EXCEPTION 'V789: % is not as it was left', p;
    END IF;
END $f$;
CREATE FUNCTION pg_temp.v789_once(p_def text, p_anchor text, p_what text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
    IF p_anchor IS NULL OR length(p_anchor) = 0 OR (length(p_def) - length(replace(p_def, p_anchor, ''))) / length(p_anchor) <> 1 THEN
        RAISE EXCEPTION 'V789: % is not as it was left (an anchor is not there exactly once)', p_what;
    END IF;
END $f$;
-- a function restated by text: each anchor found exactly once and replaced, the result created, and the marker 'V789:' counted in it
CREATE FUNCTION pg_temp.v789_edit(p_fn regprocedure, p_edits text[], p_markers integer) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i integer; n integer; src text;
BEGIN
    IF coalesce(array_length(p_edits, 1), 0) = 0 OR array_length(p_edits, 1) % 2 <> 0 THEN
        RAISE EXCEPTION 'V789: the edits of % come in pairs', p_fn;
    END IF;
    FOR i IN 1 .. array_length(p_edits, 1) / 2 LOOP
        PERFORM pg_temp.v789_once(d, p_edits[2 * i - 1], p_fn::text || ' (anchor ' || i || ': ' || left(p_edits[2 * i - 1], 60) || ')');
        d := replace(d, p_edits[2 * i - 1], p_edits[2 * i]);
    END LOOP;
    EXECUTE d;
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = p_fn;
    n := (length(src) - length(replace(src, 'V789:', ''))) / 5;
    IF n <> p_markers THEN
        RAISE EXCEPTION 'V789: % did not take its edit (% markers, % expected)', p_fn, n, p_markers;
    END IF;
END $f$;
SELECT pg_temp.v789_md5('registration.carryover_attempts(uuid)', '7da0541c007aa9ce3f07e8891d8a8302');
SELECT pg_temp.v789_md5('registration.carryover_history(uuid)', 'c20e9c03ee1229ecf5aab97df1060709');
-- §2.7: the Summer evidence check is V779's four values
DO $c$ BEGIN
    IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'summer_selection_evidence_evidence_check'
         AND conrelid = 'registration.summer_selection_evidence'::regclass)
       IS DISTINCT FROM $k$CHECK ((evidence = ANY (ARRAY['RESULT_FAILED'::text, 'RESULT_PASSED'::text, 'RESULT_AWAITED'::text, 'NO_RESULT'::text])))$k$ THEN
        RAISE EXCEPTION 'V789: registration.summer_selection_evidence''s evidence check is not as it was left';
    END IF;
END $c$;

-- ── 1 · the tables ─────────────────────────────────────────────────────────────────────────────────────────────────
CREATE SEQUENCE registration.transfer_clearance_seq;
CREATE SEQUENCE registration.transfer_clearance_request_seq;

CREATE TABLE registration.transfer_clearance (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ref                 text NOT NULL UNIQUE CHECK (ref ~ '^TCL/[0-9]{4}/[0-9]{6}$'),
    student_id          uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    source_kind         text NOT NULL CHECK (source_kind IN ('IDT', 'SWAP', 'RESTORE')),
    source_id           uuid NOT NULL,
    source_ref          text NOT NULL,
    approval_status     text NOT NULL CHECK (approval_status IN ('EFFECTED', 'COMPLETED', 'RESTORED')),
    approved_at         timestamptz NOT NULL,
    approved_on         date,
    approved_by         uuid,
    approved_office     text,
    transfer_reason     text,
    recorded_late       boolean NOT NULL DEFAULT false,
    from_programme      text NOT NULL,
    from_dept           text,
    from_faculty        text,
    from_level          integer,
    transfer_to_programme text NOT NULL,
    to_programme        text NOT NULL REFERENCES ref.programme(code) ON UPDATE CASCADE,
    to_dept             text,
    to_faculty          text,
    to_level            integer,
    effective_session   text NOT NULL CHECK (effective_session ~ '^[0-9]{4}/[0-9]{4}$'),
    effective_semester  integer NOT NULL CHECK (effective_semester IN (1, 2)),
    semester_basis      text NOT NULL CHECK (semester_basis IN ('TRANSFER_RECORD', 'REGISTRATION', 'DEFAULT', 'OFFICER')),
    exclusion           text CHECK (exclusion IN ('POSTGRADUATE', 'COLLEGE', 'SAME_PROGRAMME', 'GRADUATED')),
    ground              text CHECK (ground IN ('UNDERPERFORMANCE', 'OTHER')),
    ground_reference    text,
    ground_note         text,
    ground_via          text CHECK (ground_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST')),
    classified_by       uuid,
    classified_office   text,
    classified_at       timestamptz,
    level_basis         text CHECK (level_basis IN ('TRANSFER_RECORD', 'LEVEL_DECISION', 'APPROVAL_DOCUMENT')),
    level_explicit      boolean NOT NULL DEFAULT false,
    level_decision_id   uuid REFERENCES people.cohort_decision(id) ON DELETE CASCADE,
    previous_level      integer,
    new_level           integer,
    state               text NOT NULL DEFAULT 'UNCLASSIFIED'
                        CHECK (state IN ('UNCLASSIFIED', 'NOT_ELIGIBLE', 'NO_STEP_DOWN', 'REVIEW', 'CLEARED', 'REVOKED')),
    review_reason       text CHECK (review_reason IN ('MOVED_SINCE', 'LEVEL_RESTORED')),
    applied_at          timestamptz,
    applied_via         text CHECK (applied_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP')),
    revoked_at          timestamptz,
    revoked_by          uuid,
    revoked_office      text,
    revoked_reason      text,
    carried_at          timestamptz,
    carried_by          uuid,
    carried_office      text,
    carried_reason      text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_tcl_ground CHECK (ground IS NULL OR (classified_by IS NOT NULL AND length(btrim(coalesce(ground_note, ''))) >= 10)),
    CONSTRAINT ck_tcl_reference CHECK (ground IS DISTINCT FROM 'UNDERPERFORMANCE' OR length(btrim(coalesce(ground_reference, ''))) BETWEEN 3 AND 120),
    CONSTRAINT ck_tcl_level CHECK (level_basis IS NULL OR (previous_level IS NOT NULL AND new_level IS NOT NULL AND new_level < previous_level)),
    CONSTRAINT ck_tcl_decision CHECK ((level_basis IS NOT DISTINCT FROM 'LEVEL_DECISION') = (level_decision_id IS NOT NULL)),
    CONSTRAINT ck_tcl_explicit CHECK ((level_basis IS NULL AND NOT level_explicit) OR (level_basis = 'TRANSFER_RECORD' AND NOT level_explicit)
                                      OR (level_basis IN ('LEVEL_DECISION', 'APPROVAL_DOCUMENT') AND level_explicit)),
    CONSTRAINT ck_tcl_document CHECK (level_basis IS DISTINCT FROM 'APPROVAL_DOCUMENT' OR source_kind = 'RESTORE' OR (source_kind = 'SWAP' AND recorded_late)),
    CONSTRAINT ck_tcl_cleared CHECK (state <> 'CLEARED' OR (ground = 'UNDERPERFORMANCE' AND level_basis IS NOT NULL AND applied_at IS NOT NULL)),
    CONSTRAINT ck_tcl_revoked CHECK ((state = 'REVOKED') = (revoked_at IS NOT NULL)),
    CONSTRAINT ck_tcl_review CHECK ((state = 'REVIEW') = (review_reason IS NOT NULL)),
    CONSTRAINT ck_tcl_excluded CHECK (exclusion IS NULL OR state IN ('NOT_ELIGIBLE', 'CLEARED'))
);
CREATE UNIQUE INDEX ux_tcl_source ON registration.transfer_clearance (source_kind, source_id);
CREATE INDEX ix_tcl_student ON registration.transfer_clearance (student_id);
CREATE INDEX ix_tcl_state ON registration.transfer_clearance (state, updated_at DESC);
COMMENT ON TABLE registration.transfer_clearance IS
  'V789: one row per completed transfer (an effected inter-departmental transfer, a completed academic-transfer swap, a restored old-portal transfer) — the facts recorded for its carry-over clearance (the ground with the Senate or committee reference, the step-down and its basis, the effective period) and its state. CLEARED is in force only while the student is on to_programme.';
SELECT audit.attach('registration.transfer_clearance');

CREATE TABLE registration.transfer_clearance_course (
    clearance_id    uuid NOT NULL REFERENCES registration.transfer_clearance(id) ON DELETE CASCADE,
    student_id      uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    course_code     text NOT NULL REFERENCES catalogue.course(code) ON UPDATE CASCADE ON DELETE CASCADE,
    code_as_taken   text,
    title           text NOT NULL,
    units           integer,
    first_session   text NOT NULL,
    first_semester  integer NOT NULL CHECK (first_semester BETWEEN 1 AND 3),
    last_session    text NOT NULL,
    last_semester   integer NOT NULL CHECK (last_semester BETWEEN 1 AND 3),
    attempts        integer NOT NULL DEFAULT 1,
    found_verdict   text NOT NULL CHECK (found_verdict IN ('CLEARED', 'KEPT_NEW_PROGRAMME', 'KEPT_GENERAL', 'REVIEW')),
    review_reason   text CHECK (review_reason IN ('OPTIONAL_IN_NEW_PROGRAMME', 'EQUIVALENT_IN_NEW_PROGRAMME', 'NEW_DEPARTMENT_COURSE', 'NEITHER_PROGRAMME')),
    equivalent_code text,
    verdict         text NOT NULL CHECK (verdict IN ('CLEARED', 'KEPT_NEW_PROGRAMME', 'KEPT_GENERAL', 'REVIEW')),
    basis           text CHECK (basis IN ('FORMER_PROGRAMME', 'FORMER_DEPARTMENT', 'OFFICER')),
    found_by        text NOT NULL CHECK (found_by IN ('APPLY', 'SWEEP', 'OFFICER')),
    found_at        timestamptz NOT NULL DEFAULT clock_timestamp(),
    cleared_at      timestamptz,
    cleared_session text,
    cleared_by      uuid,
    cleared_office  text,
    undone_at       timestamptz,
    undone_by       uuid,
    undone_office   text,
    undone_reason   text,
    PRIMARY KEY (clearance_id, course_code),
    CONSTRAINT ck_tcc_review CHECK ((found_verdict = 'REVIEW') = (review_reason IS NOT NULL)),
    CONSTRAINT ck_tcc_basis CHECK ((verdict = 'CLEARED') = (basis IS NOT NULL)),
    CONSTRAINT ck_tcc_cleared CHECK ((verdict = 'CLEARED') = (cleared_at IS NOT NULL AND cleared_session IS NOT NULL)),
    CONSTRAINT ck_tcc_undone CHECK (undone_at IS NULL OR (verdict = 'CLEARED' AND length(btrim(coalesce(undone_reason, ''))) >= 10))
);
CREATE INDEX ix_tcc_live ON registration.transfer_clearance_course (student_id, course_code) WHERE verdict = 'CLEARED' AND undone_at IS NULL;
COMMENT ON TABLE registration.transfer_clearance_course IS
  'V789: one line per former-department carry-over course a transfer clearance identified, kept as it was found (found_verdict) with its current verdict; a CLEARED line not undone, of a clearance in force, standing (first owed before the effective period, or added by an officer), is what the carry-over readers leave out.';
CREATE FUNCTION registration.transfer_clearance_course_kept() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    IF TG_OP = 'DELETE' THEN
        -- a cascade (the clearance, the student or the course going) or maintenance
        IF pg_trigger_depth() > 1 OR coalesce(current_setting('moaum.maintenance', true), '') = 'on' THEN RETURN OLD; END IF;
        RAISE EXCEPTION 'TCL_LINE_KEPT: a line of a transfer clearance is kept as it was found; only its verdict is corrected' USING ERRCODE = '23514';
    END IF;
    -- the course's code alone (a rename's cascade, or catalogue.merge_course's own UPDATE: a clash of two lines is the key's unique_violation)
    IF NEW.course_code IS DISTINCT FROM OLD.course_code AND (to_jsonb(NEW) - 'course_code') = (to_jsonb(OLD) - 'course_code') THEN
        RETURN NEW;
    END IF;
    -- or the verdict and its own columns alone
    IF NEW.course_code = OLD.course_code
       AND (to_jsonb(NEW) - ARRAY['verdict', 'basis', 'cleared_at', 'cleared_session', 'cleared_by', 'cleared_office',
                                  'undone_at', 'undone_by', 'undone_office', 'undone_reason'])
         = (to_jsonb(OLD) - ARRAY['verdict', 'basis', 'cleared_at', 'cleared_session', 'cleared_by', 'cleared_office',
                                  'undone_at', 'undone_by', 'undone_office', 'undone_reason']) THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'TCL_LINE_KEPT: a line of a transfer clearance is kept as it was found; only its verdict is corrected' USING ERRCODE = '23514';
END $f$;
CREATE TRIGGER trg_tcc_kept BEFORE UPDATE OR DELETE ON registration.transfer_clearance_course
    FOR EACH ROW EXECUTE FUNCTION registration.transfer_clearance_course_kept();
SELECT audit.attach('registration.transfer_clearance_course');

CREATE TABLE registration.transfer_clearance_event (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    clearance_id  uuid NOT NULL REFERENCES registration.transfer_clearance(id) ON DELETE CASCADE,
    student_id    uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    at            timestamptz NOT NULL DEFAULT clock_timestamp(),
    act           text NOT NULL CHECK (act IN ('DISCOVERED', 'CLASSIFIED', 'CLEARED', 'TOPPED_UP', 'STATE_CHANGED', 'COURSE_CLEARED', 'COURSE_RESTORED',
                                               'REVOKED', 'CARRIED_FORWARD', 'REQUESTED', 'REQUEST_DECIDED', 'REQUEST_WITHDRAWN', 'DRAFT_PURGED',
                                               'SUMMER_FLAGGED')),
    from_state    text,
    to_state      text,
    course_code   text,
    reason        text,
    reference     text,
    via           text NOT NULL CHECK (via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP', 'MIGRATION', 'TRIGGER')),
    actor         uuid,
    office        text,
    request_id    uuid,
    facts         jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX ix_tce_clearance ON registration.transfer_clearance_event (clearance_id, at);
COMMENT ON TABLE registration.transfer_clearance_event IS
  'V789: the write-once history of a transfer clearance — discovery, the ground recorded, each clearance and top-up (facts: the owner''s audit record), each course cleared or restored, revocation, carry-forward, requests, draft purges and Summer flags; never changed or deleted (it goes with the clearance when the student goes).';
CREATE FUNCTION registration.transfer_clearance_event_kept() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    IF TG_OP = 'DELETE' AND (pg_trigger_depth() > 1 OR coalesce(current_setting('moaum.maintenance', true), '') = 'on') THEN RETURN OLD; END IF;   -- a cascade
    RAISE EXCEPTION 'TCL_EVENT_KEPT: the history of a transfer clearance is not changed or deleted' USING ERRCODE = '23514';
END $f$;
CREATE TRIGGER trg_tce_kept BEFORE UPDATE OR DELETE ON registration.transfer_clearance_event
    FOR EACH ROW EXECUTE FUNCTION registration.transfer_clearance_event_kept();
SELECT audit.attach('registration.transfer_clearance_event');

CREATE TABLE registration.transfer_clearance_request (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ref              text NOT NULL UNIQUE CHECK (ref ~ '^TCR-[0-9]{4}-[0-9]{5,}$'),
    clearance_id     uuid NOT NULL REFERENCES registration.transfer_clearance(id) ON DELETE CASCADE,
    student_id       uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    action           text NOT NULL CHECK (action IN ('CLEAR_COURSE', 'RESTORE_COURSE', 'REVOKE', 'LOOK_AGAIN')),
    course_code      text REFERENCES catalogue.course(code) ON UPDATE CASCADE ON DELETE CASCADE,
    reason           text NOT NULL CHECK (length(btrim(reason)) >= 10),
    state            text NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'APPLIED', 'DECLINED', 'WITHDRAWN')),
    requested_by     uuid NOT NULL,
    requested_office text NOT NULL,
    requested_at     timestamptz NOT NULL DEFAULT clock_timestamp(),
    decided_by       uuid,
    decided_office   text,
    decided_at       timestamptz,
    decision_note    text,
    CONSTRAINT ck_tcr_course CHECK ((action IN ('CLEAR_COURSE', 'RESTORE_COURSE')) = (course_code IS NOT NULL)),
    CONSTRAINT ck_tcr_decided CHECK (state = 'PENDING' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE UNIQUE INDEX ux_tcr_pending ON registration.transfer_clearance_request (clearance_id, action, coalesce(course_code, '')) WHERE state = 'PENDING';
CREATE INDEX ix_tcr_clearance ON registration.transfer_clearance_request (clearance_id);
COMMENT ON TABLE registration.transfer_clearance_request IS
  'V789: a correction of a transfer clearance asked for by the Director of ICT (clear or restore a course, revoke, look again) and decided by the Academic Office, the Registrar or the Deputy Registrar — never by the officer who asked.';
SELECT audit.attach('registration.transfer_clearance_request');

-- a transfer clearance's programme moves with the student (a merge of programmes, V574)
INSERT INTO ref.programme_reference (tab, col, policy, note)
VALUES ('registration.transfer_clearance', 'to_programme', 'MOVE', 'V789: the programme a transfer clearance holds for moves with the student');

DO $g$
DECLARE rl text;
BEGIN
    FOREACH rl IN ARRAY ARRAY['app_auditor', 'app_acrecords', 'app_reporting', 'app_registration'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = rl) THEN
            EXECUTE format('GRANT SELECT ON registration.transfer_clearance, registration.transfer_clearance_course, registration.transfer_clearance_event, registration.transfer_clearance_request TO %I', rl);
        END IF;
    END LOOP;
END $g$;

-- the student's notice (sent once a clearance, the first time it clears a course)
INSERT INTO platform.notice_template (key, label, purpose, email_subject, email_body, sms_body, portal_title, portal_body, variables, mandatory, priority)
VALUES ('TRANSFER_CARRYOVERS_CLEARED', 'Former-department carry-overs cleared',
        'To a student whose transfer for academic underperformance, with the level stepped down, cleared carry-overs of the former department',
        'Former-department carry-overs cleared after your transfer',
        E'Dear [FIRST_NAME],\n\nYour transfer from [FORMER_PROGRAMME] to [NEW_PROGRAMME] was approved for academic underperformance with your level set to [NEW_LEVEL] Level ([REFERENCE]). [COUNT] carry-over course(s) of your former department are cleared from the [EFFECTIVE_SESSION] session ([CLEARANCE_REF]): you do not register them again, nor a later sitting of them. Carry-overs your new programme requires stay with you.\n\nYour results, grades and CGPA are unchanged and every attempt stays on your transcript. The courses are listed on the Carry-overs page.\n\nSign in: [PORTAL_URL]\n\n[UNIVERSITY_SHORT]',
        '[UNIVERSITY_SHORT]: [COUNT] carry-over(s) of your former department were cleared after your transfer ([REFERENCE]). Results unchanged. See Carry-overs on the portal.',
        'Former-department carry-overs cleared',
        '[COUNT] carry-over course(s) of your former department were cleared by your transfer ([REFERENCE]) from [EFFECTIVE_SESSION]. You do not register them again; your results and CGPA are unchanged.',
        ARRAY['FIRST_NAME', 'FORMER_PROGRAMME', 'NEW_PROGRAMME', 'NEW_LEVEL', 'REFERENCE', 'CLEARANCE_REF', 'COUNT', 'EFFECTIVE_SESSION', 'PORTAL_URL', 'UNIVERSITY_SHORT'],
        false, 'NORMAL')
ON CONFLICT (key) DO NOTHING;

-- §2.7: V779's Summer evidence gains the word for a course a transfer cleared
ALTER TABLE registration.summer_selection_evidence DROP CONSTRAINT summer_selection_evidence_evidence_check;
ALTER TABLE registration.summer_selection_evidence ADD CONSTRAINT summer_selection_evidence_evidence_check
    CHECK (evidence = ANY (ARRAY['RESULT_FAILED', 'RESULT_PASSED', 'RESULT_AWAITED', 'NO_RESULT', 'CLEARED_BY_TRANSFER']));

-- ── 2 · the readers' root (inlinable SQL, STABLE, no SET: a SET would stop the planner inlining it into every reader) ──────────
-- R1: V771's rule, verbatim, under its own name: the owed attempts before any transfer clearance
DO $r1$
DECLARE d text := replace(pg_get_functiondef('registration.carryover_attempts(uuid)'::regprocedure), E'\r', '');
BEGIN
    PERFORM pg_temp.v789_once(d, 'FUNCTION registration.carryover_attempts(p_student uuid)', 'registration.carryover_attempts (its head)');
    EXECUTE replace(d, 'FUNCTION registration.carryover_attempts(p_student uuid)', 'FUNCTION registration.carryover_attempts_all(p_student uuid)');
END $r1$;

-- is the course required by the programme for the student (D7 rule 2: bound not as an elective, of the student's track and specialisation; its live twin too)
-- (before R3, which reads it: a SQL function is parsed when it is created)
CREATE FUNCTION registration.transfer_clearance_required(p_student uuid, p_programme text, p_course text) RETURNS boolean LANGUAGE sql STABLE AS $f$
    WITH me AS (
        SELECT s.curriculum_track AS track,
               (SELECT ss.specialisation_id FROM people.student_specialisation ss
                  JOIN catalogue.programme_specialisation ps ON ps.id = ss.specialisation_id AND ps.programme_code = p_programme
                 WHERE ss.student_id = p_student LIMIT 1) AS spec
          FROM people.student s WHERE s.id = p_student),
    codes AS (SELECT p_course AS code
              UNION SELECT t.moau_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL AND t.bsu_code = p_course
              UNION SELECT t.bsu_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL AND t.moau_code = p_course)
    SELECT EXISTS (
        SELECT 1 FROM catalogue.course_offer co CROSS JOIN registration.flex_rule() pol CROSS JOIN me
         WHERE co.programme_code = p_programme AND co.course_code IN (SELECT k.code FROM codes k) AND co.basis <> 'Elective'
           AND (pol.curriculum_open OR co.track IS NULL OR me.track IS NULL OR co.track = me.track)
           AND (NOT EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x WHERE x.course_code = co.course_code AND x.programme_code = p_programme AND x.level = co.level)
                OR EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x WHERE x.course_code = co.course_code AND x.programme_code = p_programme
                              AND x.level = co.level AND x.specialisation_id = me.spec)))
$f$;

-- R3: the courses a clearance in force covers for one student (a SQL function is parsed when it is created, so R3 comes before R2).
-- whole_course is read now, not as found: a course the new programme did not require at the act clears every attempt only while the
-- programme the clearance holds for still does not require it; once its structure binds the course, only the attempts before the cut
-- stay cleared and a failure after it is the new programme's (C4 of the review)
CREATE FUNCTION registration.cleared_carryovers(p_student uuid)
RETURNS TABLE(course_code text, cut_session text, cut_semester integer, whole_course boolean, cleared_session text, clearance_id uuid, clearance_ref text)
LANGUAGE sql STABLE AS $f$
    SELECT k.course_code, c.effective_session, c.effective_semester,
           (k.found_verdict <> 'KEPT_NEW_PROGRAMME' AND NOT registration.transfer_clearance_required(k.student_id, c.to_programme, k.course_code)),
           k.cleared_session, c.id, c.ref
      FROM registration.transfer_clearance_course k
      JOIN registration.transfer_clearance c ON c.id = k.clearance_id AND c.state = 'CLEARED'
      JOIN people.student s ON s.id = c.student_id AND s.programme_code = c.to_programme   -- in force (D9)
     WHERE k.student_id = p_student AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
       -- the line stands (D8): its course first owed before the cut, or a course an officer cleared
       AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
$f$;

-- R4: the same for every student (the set readers)
CREATE FUNCTION registration.cleared_carryover_set()
RETURNS TABLE(student_id uuid, course_code text, cut_session text, cut_semester integer, whole_course boolean, cleared_session text, clearance_id uuid, clearance_ref text)
LANGUAGE sql STABLE AS $f$
    SELECT k.student_id, k.course_code, c.effective_session, c.effective_semester,
           (k.found_verdict <> 'KEPT_NEW_PROGRAMME' AND NOT registration.transfer_clearance_required(k.student_id, c.to_programme, k.course_code)),
           k.cleared_session, c.id, c.ref
      FROM registration.transfer_clearance_course k
      JOIN registration.transfer_clearance c ON c.id = k.clearance_id AND c.state = 'CLEARED'
      JOIN people.student s ON s.id = c.student_id AND s.programme_code = c.to_programme   -- in force (D9)
     WHERE k.verdict = 'CLEARED' AND k.undone_at IS NULL
       AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
$f$;

-- R2: the rule every reader reads — the owed attempts less what a clearance in force covers
CREATE OR REPLACE FUNCTION registration.carryover_attempts(p_student uuid)
RETURNS TABLE(course_code text, title text, units integer, failed_in text, session text, semester integer)
LANGUAGE sql STABLE AS $f$
    SELECT a.course_code, a.title, a.units, a.failed_in, a.session, a.semester
      FROM registration.carryover_attempts_all(p_student) a
     -- V789: an attempt a transfer cleared is not owed — every attempt of a former-department course the new programme does not
     --       require, and the attempts before the transfer's effective period of one it does (cleared by an officer)
     WHERE NOT EXISTS (SELECT 1 FROM registration.cleared_carryovers(p_student) k
                        WHERE k.course_code = a.course_code
                          AND (k.whole_course OR (a.session, a.semester) < (k.cut_session, k.cut_semester)))
     ORDER BY a.course_code, a.session, a.semester;
$f$;

-- R5: cleared, and not owed again by a later attempt (only a line the new programme requires can be owed again)
CREATE FUNCTION registration.carryover_cleared_now(p_student uuid, p_course text) RETURNS boolean
LANGUAGE sql STABLE AS $f$
    SELECT EXISTS (SELECT 1 FROM registration.cleared_carryovers(p_student) k WHERE k.course_code = p_course)
       AND NOT EXISTS (SELECT 1 FROM registration.carryover_attempts(p_student) a WHERE a.course_code = p_course)
$f$;

-- R6: the courses whose failure ON a broadsheet of the period is not owed, because a clearance covers it as of that period — the sheet's
-- own sittings, by the rule carryovers_at applies to the earlier ones (S2): the whole course cleared, the period at or after the cut and
-- in or after the session the course was cleared in. The broadsheet's remark (CO:) leaves these out of the sheet's own failures (C11)
CREATE FUNCTION registration.carryovers_cleared_at(p_student uuid, p_session text, p_semester integer)
RETURNS TABLE(course_code text, clearance_ref text)
LANGUAGE sql STABLE AS $f$
    SELECT DISTINCT ON (k.course_code) k.course_code, k.clearance_ref
      FROM registration.cleared_carryovers(p_student) k
     WHERE k.whole_course AND (p_session, p_semester) >= (k.cut_session, k.cut_semester) AND p_session >= k.cleared_session
     ORDER BY k.course_code, k.clearance_ref
$f$;

-- ── 3 · the readers restated by text ─────────────────────────────────────────────────────────────────────────────────
-- S1: the history says which clearance cleared a course (one column more: dropped and created, as V771 did)
DO $s1$
DECLARE d text := replace(pg_get_functiondef('registration.carryover_history(uuid)'::regprocedure), E'\r', '');
        a1 text := $a$code_as_taken text, course_title text)$a$;
        a2 text := $a$owed AS (SELECT DISTINCT a.course_code FROM registration.carryover_attempts(p_student) a)$a$;
        a3 text := $a$           coalesce(cc.title, x.title)   -- the course as the catalogue holds it now: the heading its attempts sit under$a$;
        n int; src text; cmt text;
BEGIN
    PERFORM pg_temp.v789_once(d, a1, 'registration.carryover_history (its return)');
    PERFORM pg_temp.v789_once(d, a2, 'registration.carryover_history (owed)');
    PERFORM pg_temp.v789_once(d, a3, 'registration.carryover_history (the title)');
    d := replace(d, a1, $b$code_as_taken text, course_title text, cleared_by text)$b$);
    d := replace(d, a2, a2 || $b$,
    cl AS (SELECT DISTINCT ON (k.course_code) k.course_code, k.clearance_ref FROM registration.cleared_carryovers(p_student) k
            ORDER BY k.course_code, k.clearance_ref)$b$);
    d := replace(d, a3, $b$           coalesce(cc.title, x.title),  -- the course as the catalogue holds it now: the heading its attempts sit under
           -- V789: the reference of the transfer clearance that cleared the course (never one passed since: that is "cleared since")
           CASE WHEN x.course_code NOT IN (SELECT o.course_code FROM owed o)
                 AND NOT EXISTS (SELECT 1 FROM r p WHERE p.course_code = x.course_code AND p.published AND p.outcome = 'GRADED' AND p.points > 0)
                THEN (SELECT c2.clearance_ref FROM cl c2 WHERE c2.course_code = x.course_code) END$b$);
    cmt := obj_description('registration.carryover_history(uuid)'::regprocedure, 'pg_proc');
    DROP FUNCTION registration.carryover_history(uuid);
    EXECUTE d;
    EXECUTE format('COMMENT ON FUNCTION registration.carryover_history(uuid) IS %L',
                   coalesce(cmt || ' ', '') || 'V789: cleared_by — the transfer clearance (TCL/…) that cleared the course, for a course failed and never passed that a transfer cleared.');
    SELECT p.prosrc INTO src FROM pg_proc p WHERE p.oid = 'registration.carryover_history(uuid)'::regprocedure;
    n := (length(src) - length(replace(src, 'V789:', ''))) / 5;
    IF n <> 1 THEN RAISE EXCEPTION 'V789: registration.carryover_history did not take its edit (% markers)', n; END IF;
END $s1$;

-- S2: the broadsheet's carry-overs as of a period keep what was true then
SELECT pg_temp.v789_edit('registration.carryovers_at(uuid,text,integer,boolean)'::regprocedure, ARRAY[
$a$       AND NOT registration.is_elective_for(p_student, f.course_code)
$a$,
$b$       AND NOT registration.is_elective_for(p_student, f.course_code)
       -- V789: an attempt a transfer cleared is not carried into a period at or after the transfer's effective period that lies in or
       --       after the session the course was cleared in
       AND NOT EXISTS (SELECT 1 FROM registration.cleared_carryovers(p_student) k
                        WHERE k.course_code = f.course_code
                          AND (k.whole_course OR (f.session, f.semester) < (k.cut_session, k.cut_semester))
                          AND (p_session, p_semester) >= (k.cut_session, k.cut_semester)
                          AND p_session >= k.cleared_session)
$b$], 1);

-- S3: the Head of Department's figure (V573: it equals registration.carryovers student by student)
SELECT pg_temp.v789_edit('registration.carryover_students(text)'::regprocedure, ARRAY[
$a$     WHERE a.last_fail IS NOT NULL AND (a.last_pass IS NULL OR a.last_pass <= a.last_fail)$a$,
$b$     WHERE a.last_fail IS NOT NULL AND (a.last_pass IS NULL OR a.last_pass <= a.last_fail)
       -- V789: nor a course a transfer cleared (the whole course, or a last failure before the transfer's effective period)
       AND NOT EXISTS (SELECT 1 FROM registration.cleared_carryover_set() k
                        WHERE k.student_id = a.student_id AND k.course_code = a.course_code
                          AND (k.whole_course OR a.last_fail < k.cut_session || ':' || lpad(k.cut_semester::text, 2, '0')))$b$], 1);
ALTER FUNCTION registration.carryover_students(text) SET jit = off;

-- S4: the declared set (V611) leaves out a course a transfer cleared
SELECT pg_temp.v789_edit('registration.course_context(uuid,text,integer,boolean)'::regprocedure, ARRAY[
$a$           AND NOT EXISTS (SELECT 1 FROM r y WHERE y.course_code = x.course_code AND y.published AND y.outcome = 'GRADED' AND y.points > 0)),$a$,
$b$           AND NOT EXISTS (SELECT 1 FROM r y WHERE y.course_code = x.course_code AND y.published AND y.outcome = 'GRADED' AND y.points > 0)
           -- V789: nor one a transfer cleared (the whole course, or a registration before the transfer's effective period)
           AND NOT EXISTS (SELECT 1 FROM registration.cleared_carryovers(p_student) k
                            WHERE k.course_code = x.course_code AND (k.whole_course OR (x.session, x.semester) < (k.cut_session, k.cut_semester)))),$b$], 1);

-- S5: the picker shows a cleared course as CLEARED_BY_TRANSFER: always shown, never selectable
SELECT pg_temp.v789_edit('registration.carry_over_candidates(uuid,text,integer)'::regprocedure, ARRAY[
$a$DECLARE s people.student; ctx record; v_failed text[]; v_spill boolean;$a$,
$b$DECLARE s people.student; ctx record; v_failed text[]; v_spill boolean; v_cleared jsonb;$b$,
$a$    v_failed := ARRAY(SELECT cv.course_code FROM registration.carryovers(p_student) cv);$a$,
$b$    v_failed := ARRAY(SELECT cv.course_code FROM registration.carryovers(p_student) cv);
    -- V789: the former-department carry-overs a transfer cleared (none owed now), by course, with the clearance's reference
    v_cleared := (SELECT coalesce(jsonb_object_agg(k.course_code, k.clearance_ref), '{}'::jsonb)
                    FROM (SELECT DISTINCT ON (c2.course_code) c2.course_code, c2.clearance_ref FROM registration.cleared_carryovers(p_student) c2
                           WHERE NOT (c2.course_code = ANY (v_failed)) ORDER BY c2.course_code, c2.clearance_ref) k);$b$,
$a$                    WHEN c.code = ANY (v_failed) THEN 'OUTSTANDING'$a$,
$b$                    WHEN v_cleared ? c.code THEN 'CLEARED_BY_TRANSFER'
                    WHEN c.code = ANY (v_failed) THEN 'OUTSTANDING'$b$,
$a$                WHEN x.crefusal IS NOT NULL THEN regexp_replace(x.crefusal, '^[A-Z_]+: ', '')$a$,
$b$                WHEN x.cstatus = 'CLEARED_BY_TRANSFER' THEN 'Cleared by your transfer (' || (v_cleared ->> x.code) || '): not required in your new programme'
                WHEN x.crefusal IS NOT NULL THEN regexp_replace(x.crefusal, '^[A-Z_]+: ', '')$b$,
$a$OR x.cstatus IN ('OUTSTANDING', 'NO_RESULT', 'AWAITED'))$a$,
$b$OR x.cstatus IN ('OUTSTANDING', 'NO_RESULT', 'AWAITED', 'CLEARED_BY_TRANSFER'))$b$], 1);

-- S6: every save takes a cleared carry-over off the draft (V512's precedent)
SELECT pg_temp.v789_edit('registration.student_choose(uuid,uuid[])'::regprocedure, ARRAY[
$a$       AND registration.gst_course_hold(r.student_id, r.session, o.course_code) IS NOT NULL;$a$,
$b$       AND registration.gst_course_hold(r.student_id, r.session, o.course_code) IS NOT NULL;
    -- V789: a carry-over a transfer cleared (and not owed again since) comes off the draft — never one ICT Support put on the student's ticket
    DELETE FROM registration.entry e USING catalogue.offering o
     WHERE e.registration_id = p_registration AND o.id = e.offering_id AND e.entry_type = 'CARRYOVER' AND e.support_override_at IS NULL
       AND e.status <> 'WITHDRAWN' AND r.semester IN (1, 2) AND registration.carryover_cleared_now(r.student_id, o.course_code);$b$], 1);

-- S7: the student may drop a carry-over a transfer cleared
SELECT pg_temp.v789_edit('registration.student_drop(uuid,text,integer,uuid)'::regprocedure, ARRAY[
$a$    IF e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED' AND NOT registration.siwes_sheds(p_student, p_session, p_semester) THEN$a$,
$b$    -- V789: a carry-over a transfer cleared is not owed: the student may drop it
    IF e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED' AND NOT registration.siwes_sheds(p_student, p_session, p_semester)
       AND NOT registration.carryover_cleared_now(p_student, (SELECT o.course_code FROM catalogue.offering o WHERE o.id = p_offering)) THEN$b$], 1);

-- S8: ICT Support's and the Student edit page's drop (the office door) takes a carry-over a transfer cleared as the student's own drop
-- does (S7) — the ticketed one D11 keeps on a draft included; one still owed is refused as before (C8 and C10 of the review)
SELECT pg_temp.v789_edit('registration.support_drop_checks(uuid,text,integer,uuid)'::regprocedure, ARRAY[
$a$              OR registration.siwes_sheds(p_student, p_session, p_semester);   -- V752: it waits for a later semester$a$,
$b$              OR registration.siwes_sheds(p_student, p_session, p_semester)   -- V752: it waits for a later semester
              -- V789: a carry-over a transfer cleared (not owed again since) is not owed: the office drops it as the student may (S7)
              OR (e.entry_type = 'CARRYOVER' AND registration.carryover_cleared_now(p_student, v_code));$b$,
$a$    message := CASE WHEN passed AND e.added_as = 'CARRY_OVER_DECLARED' THEN$a$,
$b$    message := CASE WHEN passed AND e.entry_type = 'CARRYOVER' AND e.added_as IS DISTINCT FROM 'CARRY_OVER_DECLARED'
                         AND NOT registration.siwes_sheds(p_student, p_session, p_semester) AND registration.carryover_cleared_now(p_student, v_code)
                    THEN coalesce(v_code, 'The course') || ' is a carry-over the student''s transfer cleared: not owed, so it may be dropped.'
                    WHEN passed AND e.added_as = 'CARRY_OVER_DECLARED' THEN$b$], 1);

-- S9: Summer's "cleared of every owed course" (keeps its jit = off: pg_get_functiondef carries the SET)
SELECT pg_temp.v789_edit('registration.summer_carry_students(uuid[])'::regprocedure, ARRAY[
$a$     WHERE x.fails > 0 AND (x.passes = 0 OR (x.last_pass_session, x.last_pass_semester) <= (x.last_fail_session, x.last_fail_semester))$a$,
$b$     WHERE x.fails > 0 AND (x.passes = 0 OR (x.last_pass_session, x.last_pass_semester) <= (x.last_fail_session, x.last_fail_semester))
       -- V789: nor one a transfer cleared (the whole course, or a last failure before the transfer's effective period)
       AND NOT EXISTS (SELECT 1 FROM registration.cleared_carryover_set() k WHERE k.student_id = x.student_id AND k.course_code = x.course_code
                         AND (k.whole_course OR (x.last_fail_session, x.last_fail_semester) < (k.cut_session, k.cut_semester)))$b$], 1);

-- S10: Summer's evidence for a failed course a transfer cleared is its own word, so the reconcile takes none of its branches for it
SELECT pg_temp.v789_edit('registration.summer_evidence(text,uuid[])'::regprocedure, ARRAY[
$a$                WHEN coalesce(j.fails, 0) > 0
                     AND NOT registration.is_elective_for(j.sid, j.code)$a$,
$b$                -- V789: a failed course a transfer cleared (D12): not owed, and not "no result" either
                WHEN coalesce(j.fails, 0) > 0 AND registration.carryover_cleared_now(j.sid, j.code) THEN 'CLEARED_BY_TRANSFER'
                WHEN coalesce(j.fails, 0) > 0
                     AND NOT registration.is_elective_for(j.sid, j.code)$b$], 1);

-- ── 4 · the clearance's core ─────────────────────────────────────────────────────────────────────────────────────────
-- §3.7: who may do what (the office the request carries); Java holds the same sets
CREATE FUNCTION registration.transfer_clearance_may(p_what text) RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT CASE p_what
               WHEN 'DECIDE'  THEN x.o IN ('academic', 'registrar', 'dregistrar', 'super')
               WHEN 'REQUEST' THEN x.o IN ('ict', 'super')
               WHEN 'RECHECK' THEN x.o IN ('academic', 'registrar', 'dregistrar', 'super', 'ict')
               WHEN 'READ'    THEN x.o IN ('academic', 'registrar', 'dregistrar', 'super', 'ict', 'hod', 'dean')
               ELSE false END
      FROM (SELECT coalesce(nullif(current_setting('moaum.actor_office', true), ''), '') AS o) x
$f$;

-- the person acting (the system's all-zero actor is nobody)
CREATE FUNCTION registration.transfer_clearance_actor() RETURNS uuid LANGUAGE sql STABLE AS $f$
    SELECT nullif(nullif(current_setting('moaum.actor_id', true), ''), '00000000-0000-0000-0000-000000000000')::uuid
$f$;

-- C23: the office's refusal, raised before anything is written (Java calls it first at a transfer door that carries a ground)
CREATE FUNCTION registration.transfer_clearance_office_or_refuse(p_what text DEFAULT 'DECIDE') RETURNS void LANGUAGE plpgsql STABLE AS $f$
BEGIN
    IF registration.transfer_clearance_may(coalesce(p_what, 'DECIDE')) THEN RETURN; END IF;
    IF p_what = 'REQUEST' THEN
        RAISE EXCEPTION 'TCL_REQUEST_OFFICE: a correction of a transfer clearance is asked for by the Director of ICT' USING ERRCODE = '42501';
    ELSIF p_what = 'RECHECK' THEN
        RAISE EXCEPTION 'TCL_RECHECK_OFFICE: the re-check is run by the Academic Office, the Registry or the Director of ICT' USING ERRCODE = '42501';
    END IF;
    RAISE EXCEPTION 'TCL_OFFICE: the ground of a transfer is recorded, and its carry-over clearance corrected, by the Academic Office, the Registrar or the Deputy Registrar'
        USING ERRCODE = '42501';
END $f$;

-- the words of the states and exclusions (lib/transfer-clearance.ts STATE_WORD and EXCLUSION_WORD, the same words)
CREATE FUNCTION registration.transfer_clearance_state_word(p_state text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
    SELECT CASE p_state WHEN 'UNCLASSIFIED' THEN 'Ground not recorded' WHEN 'NOT_ELIGIBLE' THEN 'Not cleared by this rule'
                        WHEN 'NO_STEP_DOWN' THEN 'No step-down on record' WHEN 'REVIEW' THEN 'For review' WHEN 'CLEARED' THEN 'Cleared'
                        WHEN 'REVOKED' THEN 'Revoked' ELSE p_state END
$f$;
CREATE FUNCTION registration.transfer_clearance_exclusion_word(p_exclusion text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
    SELECT CASE p_exclusion WHEN 'POSTGRADUATE' THEN 'A postgraduate student' WHEN 'COLLEGE' THEN 'Now on a College programme (its own carry-over rules)'
                            WHEN 'SAME_PROGRAMME' THEN 'The same programme' WHEN 'GRADUATED' THEN 'Graduated' ELSE p_exclusion END
$f$;

-- C1: who the rule leaves out (D3), in this order
CREATE FUNCTION registration.transfer_clearance_exclusion(p_student uuid, p_from text, p_to text) RETURNS text LANGUAGE sql STABLE AS $f$
    SELECT CASE
               WHEN s.status = 'GRADUATED' THEN 'GRADUATED'
               WHEN people.is_postgraduate(s.entry_mode, pt.category) OR pt.category = 'POST GRADUATE' OR pf.category = 'POST GRADUATE' THEN 'POSTGRADUATE'
               -- the NEW programme only: a move out of a College programme is in scope (D3)
               WHEN college.runs_programme(coalesce(ref.programme_now(p_to), p_to)) THEN 'COLLEGE'
               WHEN coalesce(ref.programme_now(p_from), p_from) = coalesce(ref.programme_now(p_to), p_to) THEN 'SAME_PROGRAMME' END
      FROM people.student s
      LEFT JOIN ref.programme pt ON pt.code = coalesce(ref.programme_now(p_to), p_to)
      LEFT JOIN ref.programme pf ON pf.code = coalesce(ref.programme_now(p_from), p_from)
     WHERE s.id = p_student
$f$;

-- every move of a student between programmes (any swap that changed the programme, an effected application, a restored transfer)
CREATE FUNCTION registration.transfer_clearance_moves(p_student uuid) RETURNS TABLE(kind text, id uuid, ref text, at timestamptz) LANGUAGE sql STABLE AS $f$
    SELECT 'SWAP'::text, w.id, w.swap_ref, coalesce(w.executed_at, w.decided_at, w.prepared_at)
      FROM people.programme_swap w WHERE w.student_id = p_student AND w.status = 'COMPLETED' AND w.change <> 'LEVEL'
    UNION ALL
    SELECT 'IDT'::text, t.id, 'IDT-' || upper(left(t.id::text, 8)), coalesce(t.effected_at, t.acad_at, t.applied_at)
      FROM people.transfer_application t WHERE t.student_id = p_student AND t.state = 'EFFECTED'
    UNION ALL
    SELECT 'RESTORE'::text, p.id, coalesce(nullif(btrim(p.reference), ''), 'Restored'), p.recorded_at
      FROM people.prior_transfer p WHERE p.student_id = p_student
$f$;

-- a swap made on a day is recorded late when it took effect in a session before this one: the session current that day by the calendar,
-- or the University's current session if that is earlier (a swap into the session the University still holds current is made in its own
-- time). The one reading of "late": C2 judges a swap by it, and the swap form asks the approval's levels by it (C20 of the review)
CREATE FUNCTION registration.transfer_clearance_late_before(p_on date DEFAULT NULL) RETURNS text LANGUAGE sql STABLE AS $f$
    SELECT least(coalesce(policy.session_current_on(coalesce(p_on, (now() AT TIME ZONE 'Africa/Lagos')::date)), policy.university_current_session()),
                 coalesce(policy.university_current_session(), policy.session_current_on(coalesce(p_on, (now() AT TIME ZONE 'Africa/Lagos')::date))))
$f$;

-- C2: the facts of a completed transfer this rule reads (D1), with D6's effective period; NULL for anything else
CREATE FUNCTION registration.transfer_clearance_source(p_kind text, p_source uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $f$
DECLARE w people.programme_swap; t people.transfer_application; pt people.prior_transfer;
        v_student uuid; v_ref text; v_status text; v_at timestamptz; v_on date; v_by uuid; v_office text; v_reason text; v_late boolean := false;
        v_from text; v_from_dept text; v_from_fac text; v_from_level int; v_to text; v_to_dept text; v_to_fac text; v_to_level int;
        v_s text; v_cut_s text; v_cut_n int; v_basis text; v_ls text; v_ln int;
BEGIN
    IF p_kind = 'SWAP' THEN
        SELECT * INTO w FROM people.programme_swap x
         WHERE x.id = p_source AND x.status = 'COMPLETED' AND x.kind = 'ACADEMIC_TRANSFER' AND x.change <> 'LEVEL';
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_student := w.student_id; v_ref := w.swap_ref; v_status := 'COMPLETED'; v_at := coalesce(w.executed_at, w.decided_at, w.prepared_at);
        v_by := w.decided_by; v_office := w.decided_office; v_reason := w.reason;
        v_from := w.from_programme; v_from_dept := w.from_dept; v_from_fac := w.from_faculty; v_from_level := w.from_level;
        v_to := w.to_programme; v_to_dept := w.to_dept; v_to_fac := w.to_faculty; v_to_level := w.to_level;
        v_s := w.effective_session;
        -- recorded late: it took effect in a session before the one current on the day it was made (its from_level is then the record's, not the level before the transfer)
        v_late := coalesce(w.effective_session < registration.transfer_clearance_late_before((v_at AT TIME ZONE 'Africa/Lagos')::date), false);
    ELSIF p_kind = 'IDT' THEN
        SELECT * INTO t FROM people.transfer_application x WHERE x.id = p_source AND x.state = 'EFFECTED';
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_student := t.student_id; v_ref := 'IDT-' || upper(left(t.id::text, 8)); v_status := 'EFFECTED';
        v_at := coalesce(t.effected_at, t.acad_at, t.applied_at);
        v_by := coalesce(t.acad_by, t.effected_by); v_office := CASE WHEN t.acad_by IS NOT NULL THEN 'academic' END;
        v_reason := t.reason || coalesce(' — Committee: ' || nullif(btrim(t.committee_note), ''), '');
        v_from := t.from_programme_code; v_from_level := t.from_level; v_to := t.to_programme_code; v_to_level := t.recommended_level;
        v_s := coalesce(policy.session_current_on((v_at AT TIME ZONE 'Africa/Lagos')::date), t.session);
    ELSIF p_kind = 'RESTORE' THEN
        SELECT * INTO pt FROM people.prior_transfer x WHERE x.id = p_source;
        IF NOT FOUND THEN RETURN NULL; END IF;
        v_student := pt.student_id;
        v_ref := coalesce(nullif(btrim(pt.reference), ''), (SELECT x.swap_ref FROM people.programme_swap x WHERE x.id = pt.swap_id), 'Restored');
        v_status := 'RESTORED'; v_at := pt.recorded_at; v_on := pt.approved_on; v_by := pt.recorded_by; v_office := pt.recorded_office; v_reason := pt.note;
        v_late := true;   -- its from_level is the record's on the day it was restored (F7)
        v_from := pt.from_programme; v_from_level := pt.from_level; v_to := pt.to_programme; v_to_level := pt.to_level;
        v_s := pt.effective_session;
    ELSE
        RETURN NULL;
    END IF;
    v_from_dept := coalesce(v_from_dept, (SELECT p.dept_code FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(v_from), v_from)));
    v_from_fac := coalesce(v_from_fac, (SELECT p.faculty_code FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(v_from), v_from)));
    v_to_dept := coalesce(v_to_dept, (SELECT p.dept_code FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(v_to), v_to)));
    v_to_fac := coalesce(v_to_fac, (SELECT p.faculty_code FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(v_to), v_to)));
    -- D6: the effective period
    IF p_kind = 'RESTORE' AND pt.effective_semester IN (1, 2) THEN
        v_cut_s := v_s; v_cut_n := pt.effective_semester; v_basis := 'TRANSFER_RECORD';
    ELSIF v_late THEN
        -- a restore with no semester, or a swap recorded late: the record was made long after the move, so a registration submitted
        -- before it may well be the new programme's — it says nothing of the period. The session's first semester, flagged
        -- SEMESTER_ASSUMED for the officer to state (C1 of the review); nothing failed in or after the session is cleared until then
        v_cut_s := v_s; v_cut_n := 1; v_basis := 'DEFAULT';
    ELSE
        -- the period right after the latest one at or after (S, 1) the student registered for before the transfer was completed
        SELECT r.session, r.semester INTO v_ls, v_ln FROM registration.course_registration r
         WHERE r.student_id = v_student AND (r.session, r.semester) >= (v_s, 1) AND r.submitted_at < v_at
         ORDER BY r.session DESC, r.semester DESC LIMIT 1;
        IF NOT FOUND THEN
            v_cut_s := v_s; v_cut_n := 1; v_basis := 'DEFAULT';
        ELSIF v_ln = 1 THEN
            v_cut_s := v_ls; v_cut_n := 2; v_basis := 'REGISTRATION';
        ELSE
            v_cut_s := policy.session_after(v_ls, 1); v_cut_n := 1; v_basis := 'REGISTRATION';   -- after the Second Semester or a Summer
        END IF;
    END IF;
    RETURN jsonb_build_object('kind', p_kind, 'source_id', p_source, 'source_ref', v_ref, 'student_id', v_student, 'approval_status', v_status,
        'approved_at', v_at, 'approved_on', v_on, 'approved_by', v_by, 'approved_office', v_office, 'transfer_reason', v_reason, 'recorded_late', v_late,
        'from_programme', v_from, 'from_dept', v_from_dept, 'from_faculty', v_from_fac, 'from_level', v_from_level,
        'to_programme', v_to, 'to_dept', v_to_dept, 'to_faculty', v_to_fac, 'to_level', v_to_level,
        'transfer_session', v_s, 'effective_session', v_cut_s, 'effective_semester', v_cut_n, 'semester_basis', v_basis);
END $f$;

-- C3: the candidate of a completed transfer (idempotent on the source; never raises for the shape of the data)
CREATE FUNCTION registration.transfer_clearance_on_transfer(p_kind text, p_source uuid, p_via text) RETURNS uuid LANGUAGE plpgsql AS $f$
DECLARE f jsonb; v_id uuid; v_excl text; v_ref text; v_student uuid; v_to text;
BEGIN
    SELECT c.id INTO v_id FROM registration.transfer_clearance c WHERE c.source_kind = p_kind AND c.source_id = p_source;
    IF FOUND THEN RETURN v_id; END IF;
    f := registration.transfer_clearance_source(p_kind, p_source);
    IF f IS NULL THEN RETURN NULL; END IF;
    v_student := (f ->> 'student_id')::uuid;
    v_to := coalesce(ref.programme_now(f ->> 'to_programme'), f ->> 'to_programme');
    v_excl := registration.transfer_clearance_exclusion(v_student, f ->> 'from_programme', f ->> 'to_programme');
    v_ref := 'TCL/' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY') || '/' || lpad(nextval('registration.transfer_clearance_seq')::text, 6, '0');
    BEGIN   -- a record this table cannot hold (a programme no longer in the register, a session not in its shape) never stops the transfer
    INSERT INTO registration.transfer_clearance (ref, student_id, source_kind, source_id, source_ref, approval_status, approved_at, approved_on, approved_by,
           approved_office, transfer_reason, recorded_late, from_programme, from_dept, from_faculty, from_level, transfer_to_programme, to_programme,
           to_dept, to_faculty, to_level, effective_session, effective_semester, semester_basis, exclusion, state)
    VALUES (v_ref, v_student, p_kind, p_source, f ->> 'source_ref', f ->> 'approval_status', (f ->> 'approved_at')::timestamptz, (f ->> 'approved_on')::date,
            (f ->> 'approved_by')::uuid, f ->> 'approved_office', f ->> 'transfer_reason', (f ->> 'recorded_late')::boolean,
            f ->> 'from_programme', f ->> 'from_dept', f ->> 'from_faculty', (f ->> 'from_level')::int, f ->> 'to_programme', v_to,
            f ->> 'to_dept', f ->> 'to_faculty', (f ->> 'to_level')::int, f ->> 'effective_session', (f ->> 'effective_semester')::int, f ->> 'semester_basis',
            v_excl, CASE WHEN v_excl IS NOT NULL THEN 'NOT_ELIGIBLE' ELSE 'UNCLASSIFIED' END)
    ON CONFLICT (source_kind, source_id) DO NOTHING
    RETURNING id INTO v_id;
    EXCEPTION WHEN check_violation OR not_null_violation OR foreign_key_violation THEN
        RAISE WARNING 'transfer clearance: the % transfer % was not listed (%)', p_kind, p_source, SQLERRM;
        RETURN NULL;
    END;
    IF v_id IS NULL THEN   -- made meanwhile by another session
        SELECT c.id INTO v_id FROM registration.transfer_clearance c WHERE c.source_kind = p_kind AND c.source_id = p_source;
        RETURN v_id;
    END IF;
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, to_state, reason, reference, via, facts)
    VALUES (v_id, v_student, 'DISCOVERED', CASE WHEN v_excl IS NOT NULL THEN 'NOT_ELIGIBLE' ELSE 'UNCLASSIFIED' END, v_excl, f ->> 'source_ref',
            CASE WHEN p_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP', 'MIGRATION', 'TRIGGER') THEN p_via ELSE 'SWEEP' END, f);
    RETURN v_id;
END $f$;

-- C4: the clearance of a source, made when it is not there yet
CREATE FUNCTION registration.transfer_clearance_for_source(p_kind text, p_source uuid) RETURNS uuid LANGUAGE plpgsql AS $f$
DECLARE v_id uuid;
BEGIN
    SELECT c.id INTO v_id FROM registration.transfer_clearance c WHERE c.source_kind = p_kind AND c.source_id = p_source;
    IF FOUND THEN RETURN v_id; END IF;
    v_id := registration.transfer_clearance_on_transfer(p_kind, p_source, 'TRIGGER');
    IF v_id IS NULL THEN
        RAISE EXCEPTION 'TCL_SOURCE: that is not a completed transfer this rule reads: an effected inter-departmental transfer, a completed academic-transfer swap or a restored transfer'
            USING ERRCODE = '23514';
    END IF;
    RETURN v_id;
END $f$;

-- a step-down reversed (D9): a later LEVEL_CORRECTION of the student from the new level back to the previous level or above
CREATE FUNCTION registration.transfer_clearance_reversed(p_student uuid, p_decision uuid, p_after timestamptz, p_previous integer, p_new integer)
RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT p_previous IS NOT NULL AND p_new IS NOT NULL AND EXISTS (
        SELECT 1 FROM people.cohort_decision d
         WHERE d.student_id = p_student AND d.rule = 'LEVEL_CORRECTION' AND d.previous_level = p_new AND d.new_level >= p_previous
           AND d.decided_at > coalesce((SELECT x.decided_at FROM people.cohort_decision x WHERE x.id = p_decision), p_after))
$f$;

-- C5: the step-down decisions an officer may link (D5), never linked by the design itself
CREATE FUNCTION registration.transfer_clearance_level_decisions(p_id uuid)
RETURNS TABLE(decision_id uuid, decided_at timestamptz, session text, semester integer, previous_level integer, new_level integer, reason text,
              officer_name text, office text, before_transfer boolean, linkable boolean, why_not text)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
#variable_conflict use_column
DECLARE c registration.transfer_clearance; v_ts text; v_prev timestamptz; v_skip uuid;
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RETURN; END IF;
    v_ts := coalesce(registration.transfer_clearance_source(c.source_kind, c.source_id) ->> 'transfer_session', c.effective_session);
    -- a restored transfer's own swap is the same move
    v_skip := CASE WHEN c.source_kind = 'RESTORE' THEN (SELECT pt.swap_id FROM people.prior_transfer pt WHERE pt.id = c.source_id) END;
    -- the student's previous completed move
    SELECT max(m.at) INTO v_prev FROM registration.transfer_clearance_moves(c.student_id) m
     WHERE m.at < c.approved_at AND NOT (m.kind = c.source_kind AND m.id = c.source_id) AND m.id IS DISTINCT FROM v_skip;
    RETURN QUERY
    WITH d AS (
        SELECT x.* FROM people.cohort_decision x
         WHERE x.student_id = c.student_id AND x.rule = 'LEVEL_CORRECTION' AND x.new_level < x.previous_level
           AND (v_prev IS NULL OR x.decided_at > v_prev)),
    w AS (
        SELECT d.id AS did, d.decided_at AS dat, d.session AS dses, d.semester AS dsem, d.previous_level AS dprev, d.new_level AS dnew,
               d.reason AS dreason, d.officer AS dofficer, d.actor_office AS doffice, d.decided_at < c.approved_at AS before_t,
               (SELECT r.decided_at FROM people.cohort_decision r
                 WHERE r.student_id = c.student_id AND r.rule = 'LEVEL_CORRECTION' AND r.previous_level = d.new_level AND r.new_level >= d.previous_level
                   AND r.decided_at > d.decided_at ORDER BY r.decided_at LIMIT 1) AS reversed_at,
               (SELECT m.ref FROM registration.transfer_clearance_moves(c.student_id) m
                 WHERE NOT (m.kind = c.source_kind AND m.id = c.source_id) AND m.id IS DISTINCT FROM v_skip
                   AND m.at > c.approved_at AND m.at < d.decided_at ORDER BY m.at LIMIT 1) AS moved_ref,
               (SELECT o.decided_at FROM people.cohort_decision o
                 WHERE o.student_id = c.student_id AND o.id <> d.id AND o.decided_at > d.decided_at AND o.decided_at < c.approved_at
                 ORDER BY o.decided_at LIMIT 1) AS between_at
          FROM d),
    y AS (
        SELECT w.*, CASE
                   WHEN w.dofficer IS NULL THEN 'made by no officer'
                   WHEN w.reversed_at IS NOT NULL THEN 'reversed by a correction of ' || to_char(w.reversed_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY')
                   WHEN NOT w.before_t AND w.moved_ref IS NOT NULL THEN 'the student moved again before it (' || w.moved_ref || ')'
                   WHEN w.before_t AND w.dses IS DISTINCT FROM v_ts THEN 'made in ' || coalesce(w.dses, 'no session') || ', not the session the transfer took effect in'
                   WHEN w.before_t AND w.dnew IS DISTINCT FROM c.to_level
                        THEN 'it set ' || w.dnew || ' Level, the transfer placed the student at ' || coalesce(c.to_level::text, 'an unrecorded') || ' Level'
                   WHEN w.before_t AND w.between_at IS NOT NULL
                        THEN 'another level decision of ' || to_char(w.between_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY') || ' lies between it and the transfer'
               END AS why
          FROM w)
    SELECT y.did, y.dat, y.dses, y.dsem, y.dprev, y.dnew, y.dreason, helpdesk.person_name(y.dofficer), y.doffice, y.before_t, y.why IS NULL, y.why
      FROM y ORDER BY y.dat DESC;
END $f$;

-- C6: which courses are former-department carry-overs (D7), one decision per course
CREATE FUNCTION registration.transfer_clearance_identify(p_id uuid, p_effective_semester integer DEFAULT NULL, p_effective_session text DEFAULT NULL)
RETURNS TABLE(course_code text, code_as_taken text, title text, units integer, first_session text, first_semester integer, last_session text,
              last_semester integer, attempts integer, verdict text, basis text, review_reason text, equivalent_code text)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
#variable_conflict use_column
DECLARE c registration.transfer_clearance; v_cut_s text; v_cut_n int; v_tp text; v_td text; v_track text; v_spec uuid; v_fps text[]; v_fds text[];
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RETURN; END IF;
    v_cut_s := coalesce(p_effective_session, c.effective_session);
    v_cut_n := coalesce(p_effective_semester, c.effective_semester);
    SELECT s.programme_code, s.curriculum_track INTO v_tp, v_track FROM people.student s WHERE s.id = c.student_id;
    v_td := (SELECT p.dept_code FROM ref.programme p WHERE p.code = v_tp);
    v_spec := (SELECT ss.specialisation_id FROM people.student_specialisation ss
                 JOIN catalogue.programme_specialisation ps ON ps.id = ss.specialisation_id AND ps.programme_code = v_tp
                WHERE ss.student_id = c.student_id LIMIT 1);
    -- the former programmes: this transfer's, and those of the student's earlier cleared clearances (A→B cleared, then B→C)
    v_fps := ARRAY(SELECT DISTINCT z.f FROM (
                SELECT coalesce(ref.programme_now(c.from_programme), c.from_programme) AS f
                UNION SELECT coalesce(ref.programme_now(o.from_programme), o.from_programme) FROM registration.transfer_clearance o
                 WHERE o.student_id = c.student_id AND o.id <> c.id AND o.state = 'CLEARED' AND o.approved_at < c.approved_at) z WHERE z.f IS NOT NULL);
    v_fds := ARRAY(SELECT DISTINCT z.d FROM (SELECT c.from_dept AS d UNION SELECT p.dept_code FROM ref.programme p WHERE p.code = ANY (v_fps)) z WHERE z.d IS NOT NULL);
    RETURN QUERY
    WITH r AS MATERIALIZED (SELECT * FROM assessment.student_results(c.student_id)),
    owed AS (SELECT a.course_code, a.session, a.semester FROM registration.carryover_attempts_all(c.student_id) a),
    -- a course whose FIRST owed attempt lies before the cut (H1: per course, not per attempt)
    cand AS (SELECT x.* FROM (
               SELECT o.course_code, count(*)::int AS n,
                      (array_agg(o.session ORDER BY o.session, o.semester))[1] AS fs, (array_agg(o.semester ORDER BY o.session, o.semester))[1] AS fn,
                      (array_agg(o.session ORDER BY o.session DESC, o.semester DESC))[1] AS ls,
                      (array_agg(o.semester ORDER BY o.session DESC, o.semester DESC))[1] AS ln
                 FROM owed o GROUP BY o.course_code) x
              WHERE (x.fs, x.fn) < (v_cut_s, v_cut_n)),
    tw AS (SELECT t.bsu_code AS code, t.moau_code AS other FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL
           UNION ALL SELECT t.moau_code, t.bsu_code FROM catalogue.course_twin t WHERE t.unlinked_at IS NULL),
    bnd AS (SELECT co.course_code, co.basis, co.track, co.level FROM catalogue.course_offer co WHERE co.programme_code = v_tp),
    req AS (SELECT DISTINCT b.course_code FROM bnd b CROSS JOIN registration.flex_rule() pol
             WHERE b.basis <> 'Elective'
               AND (pol.curriculum_open OR b.track IS NULL OR v_track IS NULL OR b.track = v_track)
               AND (NOT EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x WHERE x.course_code = b.course_code AND x.programme_code = v_tp AND x.level = b.level)
                    OR EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x WHERE x.course_code = b.course_code AND x.programme_code = v_tp
                                  AND x.level = b.level AND x.specialisation_id = v_spec))),
    fbnd AS (SELECT DISTINCT co.course_code FROM catalogue.course_offer co WHERE co.programme_code = ANY (v_fps)),
    lastrow AS (SELECT DISTINCT ON (x.course_code) x.course_code, x.code_as_taken, x.title, x.units
                  FROM r x JOIN owed o ON o.course_code = x.course_code AND o.session = x.session AND o.semester = x.semester
                 WHERE x.published
                 ORDER BY x.course_code, x.session DESC, x.semester DESC),
    v AS (
        SELECT k.code, k.title AS ktitle, k.units AS kunits, x.n, x.fs, x.fn, x.ls, x.ln, eq.k2,
               CASE WHEN k.kind = 'GST' OR k.general_office IS NOT NULL THEN 'KEPT_GENERAL'
                    WHEN k.code IN (SELECT q.course_code FROM req q)
                         OR EXISTS (SELECT 1 FROM tw WHERE tw.code = k.code AND tw.other IN (SELECT q.course_code FROM req q)) THEN 'KEPT_NEW_PROGRAMME'
                    WHEN k.code IN (SELECT b.course_code FROM bnd b)
                         OR EXISTS (SELECT 1 FROM tw WHERE tw.code = k.code AND tw.other IN (SELECT b.course_code FROM bnd b)) THEN 'R:OPTIONAL_IN_NEW_PROGRAMME'
                    WHEN eq.k2 IS NOT NULL THEN 'R:EQUIVALENT_IN_NEW_PROGRAMME'
                    WHEN k.dept_code = v_td AND NOT (v_td = ANY (v_fds)) THEN 'R:NEW_DEPARTMENT_COURSE'
                    WHEN k.code IN (SELECT f.course_code FROM fbnd f)
                         OR EXISTS (SELECT 1 FROM tw WHERE tw.code = k.code AND tw.other IN (SELECT f.course_code FROM fbnd f)) THEN 'C:FORMER_PROGRAMME'
                    WHEN k.dept_code = ANY (v_fds) AND k.dept_code IS DISTINCT FROM v_td THEN 'C:FORMER_DEPARTMENT'
                    ELSE 'R:NEITHER_PROGRAMME' END AS w
          FROM cand x
          JOIN catalogue.course k ON k.code = x.course_code
          LEFT JOIN LATERAL (
               SELECT b.course_code AS k2 FROM bnd b JOIN catalogue.course c2 ON c2.code = b.course_code
                WHERE b.course_code <> k.code
                  AND (catalogue.shown_code(b.course_code) = catalogue.shown_code(k.code)
                       OR b.course_code = catalogue.twin_by_code(k.code)
                       OR (length(catalogue.title_key(k.title)) >= 6 AND catalogue.title_key(c2.title) = catalogue.title_key(k.title)))
                ORDER BY b.course_code LIMIT 1) eq ON true)
    SELECT v.code, lr.code_as_taken, coalesce(lr.title, v.ktitle), coalesce(lr.units, v.kunits), v.fs, v.fn, v.ls, v.ln, v.n,
           CASE WHEN v.w LIKE 'R:%' THEN 'REVIEW' WHEN v.w LIKE 'C:%' THEN 'CLEARED' ELSE v.w END,
           CASE WHEN v.w LIKE 'C:%' THEN substr(v.w, 3) END,
           CASE WHEN v.w LIKE 'R:%' THEN substr(v.w, 3) END,
           CASE WHEN v.w = 'R:EQUIVALENT_IN_NEW_PROGRAMME' THEN v.k2 END
      FROM v LEFT JOIN lastrow lr ON lr.course_code = v.code
     ORDER BY v.code;
END $f$;

-- what C7 would make of a clearance as given (shared by C7 and the preview, C12): {state, exclusion, review_reason, level_basis, previous_level, new_level}
CREATE FUNCTION registration.transfer_clearance_would_be(c registration.transfer_clearance) RETURNS jsonb LANGUAGE plpgsql STABLE AS $f$
DECLARE v_prog text; v_status text; v_excl text; v_basis text := c.level_basis; v_prev int := c.previous_level; v_new int := c.new_level;
        v_state text; v_reason text;
BEGIN
    SELECT s.programme_code, s.status INTO v_prog, v_status FROM people.student s WHERE s.id = c.student_id;
    IF c.state = 'REVOKED' THEN   -- until it is classified again (C9)
        RETURN jsonb_build_object('state', 'REVOKED', 'exclusion', c.exclusion, 'review_reason', NULL,
                                  'level_basis', c.level_basis, 'previous_level', c.previous_level, 'new_level', c.new_level);
    END IF;
    IF c.state = 'CLEARED' THEN   -- exclusions are not read for a cleared clearance (D20); a move makes it not in force, not another state (D9)
        IF registration.transfer_clearance_reversed(c.student_id, c.level_decision_id, c.approved_at, c.previous_level, c.new_level) THEN
            RETURN jsonb_build_object('state', 'REVIEW', 'exclusion', NULL, 'review_reason', 'LEVEL_RESTORED',
                                      'level_basis', c.level_basis, 'previous_level', c.previous_level, 'new_level', c.new_level);
        END IF;
        RETURN jsonb_build_object('state', 'CLEARED', 'exclusion', c.exclusion, 'review_reason', NULL,
                                  'level_basis', c.level_basis, 'previous_level', c.previous_level, 'new_level', c.new_level);
    END IF;
    -- a basis the transfer record gave is worked out again; one an officer stated is kept (C9 validated it)
    IF NOT c.level_explicit THEN v_basis := NULL; v_prev := NULL; v_new := NULL; END IF;
    v_excl := registration.transfer_clearance_exclusion(c.student_id, c.from_programme, c.to_programme);
    IF v_excl IS NOT NULL THEN
        v_state := 'NOT_ELIGIBLE';
    ELSIF c.ground IS NULL THEN
        v_state := 'UNCLASSIFIED';
    ELSIF c.ground = 'OTHER' THEN
        v_state := 'NOT_ELIGIBLE';
    ELSIF v_prog IS DISTINCT FROM c.to_programme THEN
        v_state := 'REVIEW'; v_reason := 'MOVED_SINCE';
    ELSE
        -- TRANSFER_RECORD: the transfer's own act lowered the level, recorded in its own time — never a restore or a late swap (D5)
        IF NOT c.level_explicit AND NOT c.recorded_late AND c.to_level IS NOT NULL AND c.from_level IS NOT NULL AND c.to_level < c.from_level THEN
            v_basis := 'TRANSFER_RECORD'; v_prev := c.from_level; v_new := c.to_level;
        END IF;
        IF v_basis IS NULL THEN
            v_state := 'NO_STEP_DOWN';
        ELSIF registration.transfer_clearance_reversed(c.student_id, c.level_decision_id, c.approved_at, v_prev, v_new) THEN
            v_state := 'REVIEW'; v_reason := 'LEVEL_RESTORED';
        ELSE
            v_state := 'CLEARED';
        END IF;
    END IF;
    RETURN jsonb_build_object('state', v_state, 'exclusion', v_excl, 'review_reason', v_reason, 'level_basis', v_basis, 'previous_level', v_prev, 'new_level', v_new);
END $f$;

-- C7: the state, evaluated (the caller holds the locks); one STATE_CHANGED event when the state changes
CREATE FUNCTION registration.transfer_clearance_evaluate(p_id uuid, p_via text DEFAULT 'REVIEW') RETURNS text LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; w jsonb; v_system boolean := coalesce(p_via, 'REVIEW') IN ('SWEEP', 'MIGRATION', 'TRIGGER');
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    w := registration.transfer_clearance_would_be(c);
    IF w ->> 'state' IS NOT DISTINCT FROM c.state AND w ->> 'exclusion' IS NOT DISTINCT FROM c.exclusion
       AND w ->> 'review_reason' IS NOT DISTINCT FROM c.review_reason AND w ->> 'level_basis' IS NOT DISTINCT FROM c.level_basis
       AND (w ->> 'previous_level')::int IS NOT DISTINCT FROM c.previous_level AND (w ->> 'new_level')::int IS NOT DISTINCT FROM c.new_level THEN
        RETURN c.state;
    END IF;
    UPDATE registration.transfer_clearance x
       SET state = w ->> 'state', exclusion = w ->> 'exclusion', review_reason = w ->> 'review_reason', level_basis = w ->> 'level_basis',
           previous_level = (w ->> 'previous_level')::int, new_level = (w ->> 'new_level')::int,
           applied_via = CASE WHEN w ->> 'state' = 'CLEARED' AND x.applied_at IS NULL
                              THEN CASE WHEN p_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP') THEN p_via ELSE 'SWEEP' END
                              ELSE x.applied_via END,
           applied_at = CASE WHEN w ->> 'state' = 'CLEARED' THEN coalesce(x.applied_at, now()) ELSE x.applied_at END,
           updated_at = now()
     WHERE x.id = p_id;
    IF w ->> 'state' IS DISTINCT FROM c.state THEN
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, reason, via, actor, office)
        VALUES (p_id, c.student_id, 'STATE_CHANGED', c.state, w ->> 'state', coalesce(w ->> 'review_reason', w ->> 'exclusion'),
                CASE WHEN p_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP', 'MIGRATION', 'TRIGGER') THEN p_via ELSE 'REVIEW' END,
                CASE WHEN v_system THEN NULL ELSE registration.transfer_clearance_actor() END,
                CASE WHEN v_system THEN NULL ELSE nullif(current_setting('moaum.actor_office', true), '') END);
    END IF;
    -- a clearance that stops clearing (the step-down reversed: REVIEW, LEVEL_RESTORED) makes its courses owed again: the completion cache
    -- follows at once, as it does when one clears (C8 step 4), is revoked or corrected (C5 of the review)
    IF c.state = 'CLEARED' AND w ->> 'state' IS DISTINCT FROM 'CLEARED' THEN
        PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
    END IF;
    RETURN w ->> 'state';
END $f$;

-- the counts of a clearance's standing lines (D8), as every answer gives them; writes nothing
CREATE FUNCTION registration.transfer_clearance_tally(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $f$
    SELECT jsonb_build_object('state', c.state, 'inForce', c.state = 'CLEARED' AND s.programme_code = c.to_programme,
               'cleared', count(k.course_code) FILTER (WHERE k.verdict = 'CLEARED' AND k.undone_at IS NULL),
               'kept', count(k.course_code) FILTER (WHERE k.verdict IN ('KEPT_NEW_PROGRAMME', 'KEPT_GENERAL')),
               'review', count(k.course_code) FILTER (WHERE k.verdict = 'REVIEW'),
               'restored', count(k.course_code) FILTER (WHERE k.verdict = 'CLEARED' AND k.undone_at IS NOT NULL),
               'newLines', 0, 'draftEntriesRemoved', 0, 'summerFlagged', 0, 'told', false)
      FROM registration.transfer_clearance c
      JOIN people.student s ON s.id = c.student_id
      LEFT JOIN registration.transfer_clearance_course k ON k.clearance_id = c.id
            AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
     WHERE c.id = p_id
     GROUP BY c.id, c.state, s.programme_code, c.to_programme
$f$;

-- D11: a cleared carry-over (not owed again since) comes off the student's DRAFT and RETURNED registrations — never a withdrawn entry
-- nor one ICT Support put on the student's ticket; returns what came off
CREATE FUNCTION registration.transfer_clearance_purge(p_student uuid) RETURNS text[] LANGUAGE plpgsql AS $f$
DECLARE v text[];
BEGIN
    WITH d AS (
        DELETE FROM registration.entry e USING registration.course_registration r, catalogue.offering o
         WHERE r.id = e.registration_id AND o.id = e.offering_id AND r.student_id = p_student AND r.status IN ('DRAFT', 'RETURNED')
           AND r.semester IN (1, 2)   -- a Summer registration's entries are its selections', decided on the Summer desk (D12)
           AND e.entry_type = 'CARRYOVER' AND e.support_override_at IS NULL AND e.status <> 'WITHDRAWN'
           AND registration.carryover_cleared_now(p_student, o.course_code)
        RETURNING o.course_code, r.session, r.semester)
    SELECT coalesce(array_agg(d.course_code || ' (' || d.session || ' semester ' || d.semester || ')' ORDER BY d.session, d.semester, d.course_code), '{}')
      INTO v FROM d;
    RETURN v;
END $f$;

-- D12: a live Summer selection of a cleared course keeps its state; its evidence is stored and it is flagged for the Academic Office —
-- once a selection for a clearance: a selection this clearance flagged before (its SUMMER_FLAGGED or COURSE_CLEARED event names it) is
-- never flagged again, so a flag the Office has decided is not raised again, while one made while the clearance was out of force (revoked,
-- the student on another programme, the step-down reversed) is flagged when it comes back into force (C24 of the review)
CREATE FUNCTION registration.transfer_clearance_flag_summer(p_id uuid, p_courses text[]) RETURNS uuid[] LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; r record; v uuid[] := '{}';
BEGIN
    IF p_courses IS NULL OR cardinality(p_courses) = 0 THEN RETURN v; END IF;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    FOR r IN SELECT sel.id FROM registration.summer_selection sel
              WHERE sel.student_id = c.student_id AND sel.course_code = ANY (p_courses)
                AND sel.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING')
                AND EXISTS (SELECT 1 FROM registration.summer_charge ch
                             WHERE ch.student_id = sel.student_id AND ch.session = sel.session AND ch.kind = 'COURSE' AND ch.course_code = sel.course_code
                               AND ch.state <> 'CANCELLED')
                AND registration.carryover_cleared_now(sel.student_id, sel.course_code)
                AND NOT EXISTS (SELECT 1 FROM registration.transfer_clearance_event e
                                 WHERE e.clearance_id = p_id AND e.act IN ('SUMMER_FLAGGED', 'COURSE_CLEARED')
                                   AND (coalesce(e.facts -> 'selections', '[]'::jsonb) ? sel.id::text OR coalesce(e.facts -> 'summer_flagged', '[]'::jsonb) ? sel.id::text))
                -- one already flagged for this evidence (by V779's reconcile, say) is left as it is
                AND NOT (sel.needs_review AND sel.review_flag = 'EVIDENCE_CHANGED'
                         AND EXISTS (SELECT 1 FROM registration.summer_selection_evidence ev WHERE ev.selection_id = sel.id AND ev.evidence = 'CLEARED_BY_TRANSFER'))
              ORDER BY sel.session, sel.course_code LOOP
        INSERT INTO registration.summer_selection_evidence AS ev (selection_id, evidence, evidence_at) VALUES (r.id, 'CLEARED_BY_TRANSFER', now())
        ON CONFLICT (selection_id) DO UPDATE SET evidence = EXCLUDED.evidence, evidence_at = EXCLUDED.evidence_at
         WHERE ev.evidence IS DISTINCT FROM EXCLUDED.evidence;
        IF registration.summer_selection_flag(r.id, 'EVIDENCE_CHANGED', NULL, 'CLEARED_BY_TRANSFER',
                'Cleared by transfer ' || c.ref || ': a former-department carry-over, not owed in the new programme', 'SYSTEM') THEN
            v := v || r.id;
        END IF;
    END LOOP;
    RETURN v;
END $f$;

-- the owner's §5 audit record (Appendix B): the facts of a CLEARED or TOPPED_UP event
CREATE FUNCTION registration.transfer_clearance_record(p_id uuid, p_via text) RETURNS jsonb LANGUAGE sql STABLE AS $f$
    SELECT jsonb_build_object(
        'student_name', s.surname || ', ' || s.other_names,
        'matric_no', coalesce(s.matric_no, s.admission_no),
        'former_department', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.from_dept), c.from_dept),
        'new_department', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.to_dept), c.to_dept),
        'former_programme', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(c.from_programme), c.from_programme)), c.from_programme),
        'new_programme', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = c.to_programme), c.to_programme),
        'previous_level', c.previous_level, 'new_level', c.new_level, 'level_basis', c.level_basis,
        'reason_for_transfer', CASE c.ground WHEN 'UNDERPERFORMANCE' THEN 'Academic underperformance: ' WHEN 'OTHER' THEN 'Not for academic underperformance: ' ELSE '' END
                               || coalesce(c.ground_note, ''),
        'transfer_reason', c.transfer_reason,
        'approval_reference', c.ground_reference,
        'transfer_reference', c.source_ref,
        'effective_session', c.effective_session, 'effective_semester', c.effective_semester,
        'courses_cleared', coalesce((SELECT jsonb_agg(jsonb_build_object('course_code', k.course_code, 'code_as_taken', k.code_as_taken, 'title', k.title, 'units', k.units,
                                                                         'first_session', k.first_session, 'first_semester', k.first_semester,
                                                                         'last_session', k.last_session, 'last_semester', k.last_semester) ORDER BY k.course_code)
                                       FROM registration.transfer_clearance_course k
                                      WHERE k.clearance_id = c.id AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
                                        AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))), '[]'::jsonb),
        'applied_at', c.applied_at,
        'applied_by', CASE WHEN coalesce(p_via, 'SWEEP') IN ('SWEEP', 'MIGRATION', 'TRIGGER') OR registration.transfer_clearance_actor() IS NULL
                           THEN 'System: ' || coalesce(p_via, 'SWEEP') ELSE helpdesk.person_name(registration.transfer_clearance_actor()) END,
        'recorded_by', helpdesk.person_name(c.classified_by) || coalesce(' (' || c.classified_office || ')', ''))
      FROM registration.transfer_clearance c JOIN people.student s ON s.id = c.student_id
     WHERE c.id = p_id
$f$;

-- D15: the student's notice, once a clearance, the first time it clears a course — whether the act cleared it or an officer's correction
-- did (C6 of the review); nothing when no standing line is cleared, when an act or a correction already told, or when the notice is out
CREATE FUNCTION registration.transfer_clearance_tell(p_id uuid) RETURNS boolean LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; v_count int; v_vars jsonb; v_told boolean := false;
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RETURN false; END IF;
    SELECT count(*) INTO v_count FROM registration.transfer_clearance_course k
     WHERE k.clearance_id = p_id AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
       AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester));
    IF v_count = 0
       OR EXISTS (SELECT 1 FROM registration.transfer_clearance_event e WHERE e.clearance_id = p_id AND e.act IN ('CLEARED', 'TOPPED_UP', 'COURSE_CLEARED')
                    AND coalesce((e.facts ->> 'told')::boolean, false))
       OR EXISTS (SELECT 1 FROM platform.notice n WHERE n.event_key = 'TRANSFER_CARRYOVERS_CLEARED:' || p_id::text) THEN
        RETURN false;
    END IF;
    v_vars := jsonb_build_object(
        'FORMER_PROGRAMME', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(c.from_programme), c.from_programme)), c.from_programme),
        'NEW_PROGRAMME', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = c.to_programme), c.to_programme),
        'NEW_LEVEL', coalesce(c.new_level::text, ''), 'REFERENCE', coalesce(c.ground_reference, c.source_ref), 'CLEARANCE_REF', c.ref,
        'COUNT', v_count::text, 'EFFECTIVE_SESSION', c.effective_session);
    BEGIN
        v_told := coalesce(platform.tell_student(c.student_id, 'TRANSFER_CARRYOVERS_CLEARED', NULL, v_vars, 'TRANSFER_CARRYOVERS_CLEARED:' || p_id::text), 0) > 0;
    EXCEPTION
        WHEN deadlock_detected OR serialization_failure OR lock_not_available THEN RAISE;   -- the whole call runs again (DeadlockRetry, V762)
        WHEN OTHERS THEN
            RAISE NOTICE 'transfer clearance %: the student could not be told (%)', c.ref, SQLERRM;
    END;
    RETURN v_told;
END $f$;

-- C8: the act — the lines found, the drafts purged, Summer flagged, the completion refreshed, the history and the notice; a second call with
-- nothing new writes nothing
CREATE FUNCTION registration.transfer_clearance_apply(p_id uuid, p_via text) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE c registration.transfer_clearance; s people.student; v_student uuid; v_found_by text; v_cs text;
        v_new text[] := '{}'; v_new_cleared text[] := '{}'; n_kept int := 0; n_review int := 0; v_purged text[] := '{}'; v_flagged uuid[] := '{}';
        v_told boolean := false; v_last_into timestamptz; v_last_evt timestamptz; v_act text; v_system boolean; v_actor uuid; v_office text;
        v_ev_via text;
BEGIN
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR UPDATE;
    -- only a clearance in force; a graduated student's is frozen (D20)
    IF c.state <> 'CLEARED' OR s.programme_code IS DISTINCT FROM c.to_programme OR s.status = 'GRADUATED' THEN
        RETURN registration.transfer_clearance_tally(p_id);
    END IF;
    v_system := coalesce(p_via, 'SWEEP') IN ('SWEEP', 'MIGRATION', 'TRIGGER');
    v_actor := CASE WHEN v_system THEN NULL ELSE registration.transfer_clearance_actor() END;
    v_office := CASE WHEN v_system THEN NULL ELSE nullif(current_setting('moaum.actor_office', true), '') END;
    v_ev_via := CASE WHEN p_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST', 'SWEEP', 'MIGRATION', 'TRIGGER') THEN p_via ELSE 'SWEEP' END;
    v_found_by := CASE WHEN p_via = 'SWEEP' THEN 'SWEEP' ELSE 'APPLY' END;
    v_cs := coalesce(registration.transfer_clearance_late_before(), c.effective_session);   -- the session of the act: the calendar's, or the University's current session if earlier (one reading with C2's)
    -- 1. new lines (an existing line is never verdicted again: the first finding and an officer's corrections stand)
    WITH ins AS (
        INSERT INTO registration.transfer_clearance_course (clearance_id, student_id, course_code, code_as_taken, title, units, first_session, first_semester,
               last_session, last_semester, attempts, found_verdict, review_reason, equivalent_code, verdict, basis, found_by, cleared_at, cleared_session)
        SELECT p_id, c.student_id, i.course_code, i.code_as_taken, i.title, i.units, i.first_session, i.first_semester, i.last_session, i.last_semester,
               i.attempts, i.verdict, i.review_reason, i.equivalent_code, i.verdict, i.basis, v_found_by,
               CASE WHEN i.verdict = 'CLEARED' THEN now() END, CASE WHEN i.verdict = 'CLEARED' THEN v_cs END
          FROM registration.transfer_clearance_identify(p_id) i
        ON CONFLICT (clearance_id, course_code) DO NOTHING
        RETURNING course_code, verdict)
    SELECT coalesce(array_agg(ins.course_code ORDER BY ins.course_code), '{}'),
           coalesce(array_agg(ins.course_code ORDER BY ins.course_code) FILTER (WHERE ins.verdict = 'CLEARED'), '{}'),
           count(*) FILTER (WHERE ins.verdict IN ('KEPT_NEW_PROGRAMME', 'KEPT_GENERAL')), count(*) FILTER (WHERE ins.verdict = 'REVIEW')
      INTO v_new, v_new_cleared, n_kept, n_review FROM ins;
    -- 2. the drafts (D11)
    v_purged := registration.transfer_clearance_purge(c.student_id);
    IF cardinality(v_purged) > 0 THEN
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, via, actor, office, facts)
        VALUES (p_id, c.student_id, 'DRAFT_PURGED', v_ev_via, v_actor, v_office, jsonb_build_object('entries', to_jsonb(v_purged)));
    END IF;
    -- 3. Summer (D12): every course the clearance clears now, each live selection flagged once for this clearance (C24 of the review)
    v_flagged := registration.transfer_clearance_flag_summer(p_id, ARRAY(
                     SELECT k.course_code FROM registration.transfer_clearance_course k
                      WHERE k.clearance_id = p_id AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
                        AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))));
    IF cardinality(v_flagged) > 0 THEN
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, via, actor, office, facts)
        VALUES (p_id, c.student_id, 'SUMMER_FLAGGED', v_ev_via, v_actor, v_office, jsonb_build_object('selections', to_jsonb(v_flagged)));
    END IF;
    -- 5. the event: CLEARED the first time the state is CLEARED since it last moved into it, TOPPED_UP for new lines later
    SELECT max(e.at) FILTER (WHERE e.act = 'STATE_CHANGED' AND e.to_state = 'CLEARED'), max(e.at) FILTER (WHERE e.act = 'CLEARED')
      INTO v_last_into, v_last_evt FROM registration.transfer_clearance_event e WHERE e.clearance_id = p_id;
    v_act := CASE WHEN v_last_into IS NOT NULL AND (v_last_evt IS NULL OR v_last_evt < v_last_into) THEN 'CLEARED'
                  WHEN cardinality(v_new) > 0 THEN 'TOPPED_UP' END;
    -- 4. the completion cache, when anything moved
    IF v_act IS NOT NULL OR cardinality(v_purged) > 0 OR cardinality(v_flagged) > 0 THEN
        PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
    END IF;
    -- 6. the notice (D15): once a clearance, the first time it clears a course (an act that told is recorded as having told)
    IF v_act IS NOT NULL THEN
        v_told := registration.transfer_clearance_tell(p_id);
    END IF;
    IF v_act IS NOT NULL THEN
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, reference, via, actor, office, facts)
        VALUES (p_id, c.student_id, v_act, c.state, c.state, c.ground_reference, v_ev_via, v_actor, v_office,
                registration.transfer_clearance_record(p_id, v_ev_via) || jsonb_build_object('new_lines', to_jsonb(v_new), 'told', v_told));
    END IF;
    RETURN registration.transfer_clearance_tally(p_id)
        || jsonb_build_object('newLines', cardinality(v_new), 'draftEntriesRemoved', cardinality(v_purged), 'summerFlagged', cardinality(v_flagged),
                              'told', v_told,
                              'newLinesByVerdict', jsonb_build_object('cleared', cardinality(v_new_cleared), 'kept', n_kept, 'review', n_review));
END $f$;

-- step 6 of C9: is the call a repeat of what is recorded (B5)
CREATE FUNCTION registration.transfer_clearance_same_classify(c registration.transfer_clearance, p_ground text, p_reference text, p_note text,
    p_level_basis text, p_level_decision uuid, p_previous_level integer, p_new_level integer, p_effective_semester integer, p_effective_session text)
RETURNS boolean LANGUAGE sql STABLE AS $f$
    SELECT coalesce(
           p_ground = c.ground
       AND nullif(btrim(coalesce(p_reference, '')), '') IS NOT DISTINCT FROM c.ground_reference
       AND btrim(coalesce(p_note, '')) = c.ground_note
       AND ((p_level_basis IS NULL AND NOT c.level_explicit)
            OR (p_level_basis = c.level_basis AND c.level_explicit
                AND ((p_level_basis = 'LEVEL_DECISION' AND p_level_decision = c.level_decision_id)
                     OR (p_level_basis = 'APPROVAL_DOCUMENT' AND p_previous_level = c.previous_level
                         AND coalesce(p_new_level, c.to_level) = c.new_level))))
       AND (p_effective_semester IS NULL
            OR (c.semester_basis = 'OFFICER' AND coalesce(p_effective_session, c.effective_session) = c.effective_session
                AND p_effective_semester = c.effective_semester))
       AND c.state <> 'REVOKED', false)
$f$;

-- C9's checks (steps 1, 3, 4 and 5), shared with the preview: {refusal, sqlstate, basis: {level_basis, level_decision_id, previous_level, new_level, level_explicit}}
CREATE FUNCTION registration.transfer_clearance_check_classify(c registration.transfer_clearance, p_ground text, p_reference text, p_note text,
    p_level_basis text, p_level_decision uuid, p_previous_level integer, p_new_level integer, p_effective_semester integer, p_expected_state text,
    p_effective_session text)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $f$
DECLARE s people.student; v_ref text := nullif(btrim(coalesce(p_reference, '')), ''); v_now text; d record; v_from int[]; v_to int[]; v_new int; v_excl text;
BEGIN
    IF registration.transfer_clearance_actor() IS NULL THEN
        RETURN jsonb_build_object('refusal', 'TCL_ACTOR: a transfer''s ground is recorded by a person', 'sqlstate', '23514');
    END IF;
    IF NOT registration.transfer_clearance_may('DECIDE') THEN
        RETURN jsonb_build_object('refusal', 'TCL_OFFICE: the ground of a transfer is recorded, and its carry-over clearance corrected, by the Academic Office, the Registrar or the Deputy Registrar',
                                  'sqlstate', '42501');
    END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = c.student_id;
    IF p_expected_state IS NOT NULL AND p_expected_state <> c.state THEN
        RETURN jsonb_build_object('refusal', 'TCL_STATE_MOVED: this clearance has moved on since you opened it: it is now ' || lower(registration.transfer_clearance_state_word(c.state)),
                                  'sqlstate', '23514');
    END IF;
    IF s.status = 'GRADUATED' AND c.state = 'CLEARED' THEN
        RETURN jsonb_build_object('refusal', 'TCL_GRADUATED: the student has graduated: their clearance is kept as it was at graduation; put the graduation right first', 'sqlstate', '23514');
    END IF;
    -- who the rule leaves out, as it stands now (C1), never the exclusion stored at discovery: a graduation put right since brings the
    -- student back into the rule (C26 of the review); the evaluation then clears the stored word
    v_excl := registration.transfer_clearance_exclusion(c.student_id, c.from_programme, c.to_programme);
    IF v_excl IS NOT NULL THEN
        RETURN jsonb_build_object('refusal', 'TCL_EXCLUDED: this transfer is not cleared by this rule: ' || lower(registration.transfer_clearance_exclusion_word(v_excl)),
                                  'sqlstate', '23514');
    END IF;
    IF p_ground IS NULL OR p_ground NOT IN ('UNDERPERFORMANCE', 'OTHER') THEN
        RETURN jsonb_build_object('refusal', 'TCL_GROUND: say whether the transfer was for academic underperformance (UNDERPERFORMANCE) or not (OTHER)', 'sqlstate', '23514');
    END IF;
    IF length(btrim(coalesce(p_note, ''))) < 10 THEN
        RETURN jsonb_build_object('refusal', 'TCL_REASON: say why, in ten characters or more', 'sqlstate', '23514');
    END IF;
    IF p_ground = 'UNDERPERFORMANCE' AND (v_ref IS NULL OR length(v_ref) NOT BETWEEN 3 AND 120) THEN
        RETURN jsonb_build_object('refusal', 'TCL_REFERENCE: give the Senate or committee reference that approved the transfer for academic underperformance', 'sqlstate', '23514');
    END IF;
    IF v_ref IS NOT NULL AND length(v_ref) > 120 THEN
        RETURN jsonb_build_object('refusal', 'TCL_REFERENCE: give the Senate or committee reference that approved the transfer for academic underperformance', 'sqlstate', '23514');
    END IF;
    -- the session current today (the later of the calendar's and the University's): an officer states a period not after it (D6, and the
    -- words below; C7 of the review). A long-vacation transfer the registrations cut at the next session keeps that cut while no period is stated
    v_now := greatest(policy.session_current_on((now() AT TIME ZONE 'Africa/Lagos')::date), policy.university_current_session());
    IF (p_effective_semester IS NOT NULL AND p_effective_semester NOT IN (1, 2))
       OR (p_effective_session IS NOT NULL AND p_effective_semester IS NULL)
       OR (p_effective_session IS NOT NULL AND (NOT EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = p_effective_session AND a.state <> 'CANCELLED')
                                                OR p_effective_session > coalesce(v_now, p_effective_session)))
       -- a semester stated alone keeps the stored session, which must then not be after the current one either
       OR (p_effective_semester IS NOT NULL AND p_effective_session IS NULL AND c.effective_session > coalesce(v_now, c.effective_session)) THEN
        RETURN jsonb_build_object('refusal', 'TCL_SEMESTER: the transfer took effect in a session of the calendar, not after the current one, in the first or the second semester',
                                  'sqlstate', '23514');
    END IF;
    IF p_level_basis IS NULL THEN
        RETURN jsonb_build_object('refusal', NULL, 'basis', jsonb_build_object('level_basis', NULL, 'level_decision_id', NULL, 'previous_level', NULL, 'new_level', NULL, 'level_explicit', false));
    ELSIF p_level_basis = 'LEVEL_DECISION' THEN
        SELECT * INTO d FROM registration.transfer_clearance_level_decisions(c.id) x WHERE x.decision_id = p_level_decision AND x.linkable LIMIT 1;
        IF NOT FOUND THEN
            RETURN jsonb_build_object('refusal', 'TCL_LEVEL_DECISION: that level decision is not a step-down of this student made by an officer for this transfer (after it with no move between, or before it in its session at the level it placed the student), nor reversed since',
                                      'sqlstate', '23514');
        END IF;
        RETURN jsonb_build_object('refusal', NULL, 'basis', jsonb_build_object('level_basis', 'LEVEL_DECISION', 'level_decision_id', p_level_decision,
                                  'previous_level', d.previous_level, 'new_level', d.new_level, 'level_explicit', true));
    ELSIF p_level_basis = 'APPROVAL_DOCUMENT' THEN
        v_new := coalesce(p_new_level, c.to_level);
        v_from := coalesce(people.programme_levels(coalesce(ref.programme_now(c.from_programme), c.from_programme)), ARRAY[100, 200, 300, 400, 500, 600]);
        v_to := coalesce(people.programme_levels(c.to_programme), ARRAY[100, 200, 300, 400, 500, 600]);
        IF (c.source_kind = 'RESTORE' OR (c.source_kind = 'SWAP' AND c.recorded_late))
           AND p_previous_level = ANY (v_from) AND v_new = ANY (v_to) AND v_new < p_previous_level
           AND (c.to_level IS NULL OR v_new = c.to_level) THEN
            RETURN jsonb_build_object('refusal', NULL, 'basis', jsonb_build_object('level_basis', 'APPROVAL_DOCUMENT', 'level_decision_id', NULL,
                                      'previous_level', p_previous_level, 'new_level', v_new, 'level_explicit', true));
        END IF;
    END IF;
    RETURN jsonb_build_object('refusal', 'TCL_LEVEL_BASIS: the step-down is the transfer record''s, a level decision, or (for a restored or late-recorded transfer) the levels in the approval document, the new level below the previous and equal to the transfer''s',
                              'sqlstate', '23514');
END $f$;

-- C9: the ground (and, where needed, the step-down and the period) recorded by an officer; then evaluated and applied
CREATE FUNCTION registration.transfer_clearance_classify(p_id uuid, p_ground text, p_reference text, p_note text, p_level_basis text DEFAULT NULL,
    p_level_decision uuid DEFAULT NULL, p_previous_level integer DEFAULT NULL, p_new_level integer DEFAULT NULL, p_effective_semester integer DEFAULT NULL,
    p_expected_state text DEFAULT NULL, p_via text DEFAULT 'REVIEW', p_effective_session text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; v jsonb; b jsonb; v_student uuid; v_actor uuid := registration.transfer_clearance_actor();
        v_office text := nullif(current_setting('moaum.actor_office', true), ''); v_ref text := nullif(btrim(coalesce(p_reference, '')), '');
        v_note text := btrim(coalesce(p_note, '')); v_via text := CASE WHEN p_via IN ('TRANSFER_FORM', 'BULK', 'REVIEW', 'REQUEST') THEN p_via ELSE 'REVIEW' END;
        v_changed boolean; v_reset boolean; v_state text; v_res jsonb; v_keep_level boolean; v_after registration.transfer_clearance;
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    PERFORM 1 FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR UPDATE;
    v := registration.transfer_clearance_check_classify(c, p_ground, p_reference, p_note, p_level_basis, p_level_decision, p_previous_level, p_new_level,
                                                        p_effective_semester, p_expected_state, p_effective_session);
    IF v ->> 'refusal' IS NOT NULL THEN
        RAISE EXCEPTION '%', v ->> 'refusal' USING ERRCODE = coalesce(v ->> 'sqlstate', '23514');
    END IF;
    b := v -> 'basis';
    -- step 6: a repeat writes nothing
    IF registration.transfer_clearance_same_classify(c, p_ground, p_reference, p_note, p_level_basis, p_level_decision, p_previous_level, p_new_level,
                                                      p_effective_semester, p_effective_session) THEN
        RETURN jsonb_build_object('id', c.id, 'ref', c.ref, 'exclusion', c.exclusion, 'reviewReason', c.review_reason, 'levelBasis', c.level_basis,
                                  'effectiveSession', c.effective_session, 'effectiveSemester', c.effective_semester)
               || registration.transfer_clearance_tally(p_id) || jsonb_build_object('alreadyDone', true);
    END IF;
    -- step 7: the facts; a basis left to the transfer record keeps what C7 found there until C7 looks again
    v_keep_level := p_level_basis IS NULL AND NOT c.level_explicit;
    v_changed := p_ground IS DISTINCT FROM c.ground
              OR (p_level_basis IS NULL AND c.level_explicit)
              OR (p_level_basis IS NOT NULL AND (b ->> 'level_basis' IS DISTINCT FROM c.level_basis OR NOT c.level_explicit
                                                 OR (b ->> 'level_decision_id')::uuid IS DISTINCT FROM c.level_decision_id
                                                 OR (b ->> 'previous_level')::int IS DISTINCT FROM c.previous_level
                                                 OR (b ->> 'new_level')::int IS DISTINCT FROM c.new_level))
              OR (p_effective_semester IS NOT NULL AND (c.semester_basis <> 'OFFICER' OR coalesce(p_effective_session, c.effective_session) <> c.effective_session
                                                        OR p_effective_semester <> c.effective_semester));
    v_reset := c.state = 'REVOKED' OR (c.state = 'CLEARED' AND v_changed);
    UPDATE registration.transfer_clearance x SET
           ground = p_ground, ground_reference = v_ref, ground_note = v_note, ground_via = v_via,
           classified_by = v_actor, classified_office = v_office, classified_at = now(),
           level_basis = CASE WHEN v_keep_level THEN x.level_basis ELSE b ->> 'level_basis' END,
           level_decision_id = CASE WHEN v_keep_level THEN x.level_decision_id ELSE (b ->> 'level_decision_id')::uuid END,
           previous_level = CASE WHEN v_keep_level THEN x.previous_level ELSE (b ->> 'previous_level')::int END,
           new_level = CASE WHEN v_keep_level THEN x.new_level ELSE (b ->> 'new_level')::int END,
           level_explicit = CASE WHEN v_keep_level THEN x.level_explicit ELSE (b ->> 'level_explicit')::boolean END,
           effective_session = CASE WHEN p_effective_semester IS NOT NULL THEN coalesce(p_effective_session, x.effective_session) ELSE x.effective_session END,
           effective_semester = coalesce(p_effective_semester, x.effective_semester),
           semester_basis = CASE WHEN p_effective_semester IS NOT NULL THEN 'OFFICER' ELSE x.semester_basis END,
           -- B8: a revoked clearance, or a cleared one whose ground, basis or period changed, is evaluated again from the start
           state = CASE WHEN v_reset THEN 'UNCLASSIFIED' ELSE x.state END,
           review_reason = CASE WHEN v_reset THEN NULL ELSE x.review_reason END,
           exclusion = CASE WHEN v_reset THEN NULL ELSE x.exclusion END,
           revoked_at = NULL, revoked_by = NULL, revoked_office = NULL, revoked_reason = NULL,
           updated_at = now()
     WHERE x.id = p_id
    RETURNING * INTO v_after;
    -- step 8
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, reason, reference, via, actor, office, facts)
    VALUES (p_id, c.student_id, 'CLASSIFIED', c.state, v_after.state, v_note, v_ref, v_via, v_actor, v_office,
            jsonb_build_object(
                'before', jsonb_build_object('ground', c.ground, 'reference', c.ground_reference, 'level_basis', c.level_basis, 'level_explicit', c.level_explicit,
                                             'level_decision_id', c.level_decision_id, 'previous_level', c.previous_level, 'new_level', c.new_level,
                                             'effective_session', c.effective_session, 'effective_semester', c.effective_semester, 'semester_basis', c.semester_basis),
                'after', jsonb_build_object('ground', v_after.ground, 'reference', v_after.ground_reference, 'level_basis', v_after.level_basis,
                                            'level_explicit', v_after.level_explicit, 'level_decision_id', v_after.level_decision_id,
                                            'previous_level', v_after.previous_level, 'new_level', v_after.new_level, 'effective_session', v_after.effective_session,
                                            'effective_semester', v_after.effective_semester, 'semester_basis', v_after.semester_basis)));
    -- step 9
    v_state := registration.transfer_clearance_evaluate(p_id, v_via);
    v_res := CASE WHEN v_state = 'CLEARED' THEN registration.transfer_clearance_apply(p_id, v_via) ELSE registration.transfer_clearance_tally(p_id) END;
    -- a cleared clearance recorded again so that it no longer clears (another ground, no step-down): its courses are owed again, and the
    -- completion cache follows at once (C5 of the review; evaluate refreshes it when it moves a cleared clearance itself)
    IF v_reset AND c.state = 'CLEARED' AND v_state IS DISTINCT FROM 'CLEARED' THEN
        PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
    END IF;
    SELECT * INTO v_after FROM registration.transfer_clearance x WHERE x.id = p_id;
    RETURN jsonb_build_object('id', v_after.id, 'ref', v_after.ref, 'exclusion', v_after.exclusion, 'reviewReason', v_after.review_reason,
                              'levelBasis', v_after.level_basis, 'effectiveSession', v_after.effective_session, 'effectiveSemester', v_after.effective_semester)
           || v_res;
END $f$;

-- C10: up to 200 transfers recorded at once with one ground, reference and note (D18), each on its own. Bulk never states levels or a
-- period, and never erases one an officer stated: a step-down stated (the approval's levels) or linked (a level decision) on the
-- transfer's page is recorded with the new ground as it stands, and a row whose stated step-down no longer holds is refused, never
-- reset (C15 of the review). A row's "cleared" counts the courses it clears now (none unless it is cleared and in force). A lost
-- deadlock, a serialization failure or a lock not had fails the whole call, which DeadlockRetry runs again (C14; V762's rule)
CREATE FUNCTION registration.transfer_clearance_classify_many(p_ids uuid[], p_ground text, p_reference text, p_note text) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE v_id uuid; v_res jsonb; v_done jsonb := '[]'::jsonb; v_refused jsonb := '[]'::jsonb; v_msg text; c registration.transfer_clearance; v_student uuid;
BEGIN
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF p_ids IS NULL OR cardinality(p_ids) = 0 OR cardinality(p_ids) > 200 THEN
        RAISE EXCEPTION 'TCL_BULK_SIZE: up to 200 transfers are recorded at once' USING ERRCODE = '23514';
    END IF;
    FOR v_id IN SELECT u.x FROM unnest(p_ids) WITH ORDINALITY u(x, o) WHERE u.x IS NOT NULL GROUP BY u.x ORDER BY min(u.o) LOOP
        BEGIN
            -- C9's lock order (the student, then the clearance), so the stated step-down read here is the one C9 records
            SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = v_id;
            IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
            PERFORM 1 FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
            SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = v_id FOR UPDATE;
            v_res := registration.transfer_clearance_classify(v_id, p_ground, p_reference, p_note,
                         CASE WHEN c.level_explicit THEN c.level_basis END, CASE WHEN c.level_explicit THEN c.level_decision_id END,
                         CASE WHEN c.level_explicit THEN c.previous_level END, CASE WHEN c.level_explicit THEN c.new_level END,
                         NULL, NULL, 'REVIEW', NULL);
            v_done := v_done || jsonb_build_array(jsonb_build_object('id', v_id, 'ref', v_res ->> 'ref', 'state', v_res ->> 'state',
                          'cleared', CASE WHEN coalesce((v_res ->> 'inForce')::boolean, false) THEN (v_res ->> 'cleared')::int ELSE 0 END));
        EXCEPTION WHEN check_violation OR insufficient_privilege OR no_data_found THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            v_refused := v_refused || jsonb_build_array(jsonb_build_object('id', v_id, 'ref', (SELECT c.ref FROM registration.transfer_clearance c WHERE c.id = v_id),
                             'code', split_part(v_msg, ':', 1), 'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
        END;
    END LOOP;
    RETURN jsonb_build_object('done', v_done, 'refused', v_refused);
END $f$;

-- C11: the bulk upload's Transfer Ground column, recorded right after people.prepare_transfer_batch (each row on its own; a refusal never undoes the transfer)
CREATE FUNCTION registration.transfer_clearance_classify_batch(p_batch uuid) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE b people.transfer_batch; r record; v_cell text; v_ground text; v_kind text; v_src uuid; v_to_level int; v_id uuid; v_res jsonb; v_msg text;
        v_rows jsonb := '[]'::jsonb; n int := 0; v_ref text; v_note text; v_sem int; v_ses text; v_lbt int; v_out jsonb;
BEGIN
    SELECT * INTO b FROM people.transfer_batch x WHERE x.id = p_batch;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer batch' USING ERRCODE = 'P0002'; END IF;
    FOR r IN SELECT x.* FROM people.transfer_batch_row x WHERE x.batch_id = p_batch AND x.status = 'PREPARED' ORDER BY x.row_no LOOP
        v_cell := people.transfer_cell(r.uploaded, 'transfer_ground', 'Transfer Ground');
        IF v_cell IS NULL THEN CONTINUE; END IF;
        v_ground := regexp_replace(upper(btrim(v_cell)), '[[:space:]-]+', '_', 'g');
        IF v_ground = 'INTER_DEPARTMENTAL' THEN CONTINUE; END IF;
        v_out := jsonb_build_object('row', r.row_no, 'studentId', r.student_id);
        IF v_ground NOT IN ('UNDERPERFORMANCE', 'ACADEMIC_UNDERPERFORMANCE') THEN
            v_rows := v_rows || jsonb_build_array(v_out || jsonb_build_object('code', 'TCL_GROUND',
                          'words', 'Transfer Ground reads ' || v_cell || ': leave it blank or write UNDERPERFORMANCE'));
            CONTINUE;
        END IF;
        v_src := NULL; v_to_level := NULL;
        IF b.kind = 'APPROVED_TRANSFER_RESTORED' THEN
            v_kind := 'RESTORE';
            -- the restored transfer that placed the student where they are now: this batch's first, then the latest recorded (F23.6)
            SELECT p.id, p.to_level INTO v_src, v_to_level FROM people.prior_transfer p JOIN people.student s ON s.id = p.student_id
             WHERE p.student_id = r.student_id AND coalesce(ref.programme_now(p.to_programme), p.to_programme) = s.programme_code
             ORDER BY (p.batch_id IS NOT DISTINCT FROM p_batch) DESC, p.recorded_at DESC LIMIT 1;
            IF v_src IS NULL THEN
                v_rows := v_rows || jsonb_build_array(v_out || jsonb_build_object('code', 'TCL_SOURCE', 'words', 'No restored transfer was found for this row'));
                CONTINUE;
            END IF;
        ELSE
            v_kind := 'SWAP'; v_src := r.swap_id;
            v_to_level := (SELECT w.to_level FROM people.programme_swap w WHERE w.id = r.swap_id);
        END IF;
        v_ref := coalesce(people.transfer_cell(r.uploaded, 'approval_ref', 'Approval Reference'), b.approval_ref);
        v_note := 'Bulk transfer ' || b.ref || ': ' || coalesce(people.transfer_cell(r.uploaded, 'reason', 'Reason'), b.reason);
        v_cell := btrim(coalesce(people.transfer_cell(r.uploaded, 'effective_semester', 'Effective Semester'), ''));
        v_sem := CASE WHEN v_cell IN ('1', '2') THEN v_cell::int END;
        v_ses := CASE WHEN v_sem IS NOT NULL THEN coalesce(people.transfer_cell(r.uploaded, 'effective_session', 'Effective Session'), b.effective_session) END;
        -- the level the approval says the student held before the transfer (never "Old Level", the record's level the upload checks require)
        v_cell := btrim(coalesce(people.transfer_cell(r.uploaded, 'level_before_transfer', 'Level Before Transfer'), ''));
        v_lbt := CASE WHEN v_cell ~ '^[1-9]00$' THEN v_cell::int END;
        IF v_lbt IS NOT NULL AND (v_to_level IS NULL OR v_lbt <= v_to_level) THEN v_lbt := NULL; END IF;
        BEGIN
            v_id := registration.transfer_clearance_for_source(v_kind, v_src);
        EXCEPTION WHEN check_violation OR no_data_found THEN   -- a lost deadlock or a lock not had fails the whole upload (C14)
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            v_rows := v_rows || jsonb_build_array(v_out || jsonb_build_object('code', split_part(v_msg, ':', 1), 'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
            CONTINUE;
        END;
        BEGIN
            v_res := registration.transfer_clearance_classify(v_id, 'UNDERPERFORMANCE', v_ref, v_note, CASE WHEN v_lbt IS NOT NULL THEN 'APPROVAL_DOCUMENT' END,
                         NULL, v_lbt, CASE WHEN v_lbt IS NOT NULL THEN v_to_level END, v_sem, NULL, 'BULK', v_ses);
            n := n + 1;
            v_rows := v_rows || jsonb_build_array(v_out || jsonb_build_object('clearanceId', v_id, 'ref', v_res ->> 'ref', 'state', v_res ->> 'state',
                          'cleared', CASE WHEN coalesce((v_res ->> 'inForce')::boolean, false) THEN (v_res ->> 'cleared')::int ELSE 0 END));
        EXCEPTION WHEN check_violation OR insufficient_privilege OR no_data_found THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            v_rows := v_rows || jsonb_build_array(v_out
                || coalesce((SELECT jsonb_build_object('clearanceId', c.id, 'ref', c.ref, 'state', c.state) FROM registration.transfer_clearance c WHERE c.id = v_id), '{}'::jsonb)
                || jsonb_build_object('code', split_part(v_msg, ':', 1), 'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
        END;
    END LOOP;
    RETURN jsonb_build_object('classified', n, 'rows', v_rows);
END $f$;

-- C12: what C9 would do, written nowhere
CREATE FUNCTION registration.transfer_clearance_preview(p_id uuid, p_ground text, p_reference text, p_note text, p_level_basis text, p_level_decision uuid,
    p_previous_level integer, p_new_level integer, p_effective_semester integer, p_effective_session text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SET jit = off AS $f$
DECLARE c registration.transfer_clearance; h registration.transfer_clearance; v jsonb; b jsonb; w jsonb; v_same boolean;
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    v := registration.transfer_clearance_check_classify(c, p_ground, p_reference, p_note, p_level_basis, p_level_decision, p_previous_level, p_new_level,
                                                        p_effective_semester, NULL, p_effective_session);
    b := v -> 'basis';
    v_same := v ->> 'refusal' IS NULL AND registration.transfer_clearance_same_classify(c, p_ground, p_reference, p_note, p_level_basis, p_level_decision,
                                                                                       p_previous_level, p_new_level, p_effective_semester, p_effective_session);
    h := c;
    IF v ->> 'refusal' IS NULL AND NOT v_same THEN
        h.ground := p_ground; h.ground_reference := nullif(btrim(coalesce(p_reference, '')), ''); h.ground_note := btrim(p_note);
        IF NOT (p_level_basis IS NULL AND NOT c.level_explicit) THEN
            h.level_basis := b ->> 'level_basis'; h.level_decision_id := (b ->> 'level_decision_id')::uuid; h.previous_level := (b ->> 'previous_level')::int;
            h.new_level := (b ->> 'new_level')::int; h.level_explicit := (b ->> 'level_explicit')::boolean;
        END IF;
        IF p_effective_semester IS NOT NULL THEN
            h.effective_session := coalesce(p_effective_session, c.effective_session); h.effective_semester := p_effective_semester; h.semester_basis := 'OFFICER';
        END IF;
        IF c.state IN ('CLEARED', 'REVOKED') THEN h.state := 'UNCLASSIFIED'; h.review_reason := NULL; h.exclusion := NULL; END IF;
    END IF;
    w := registration.transfer_clearance_would_be(h);
    RETURN jsonb_build_object(
        'refusal', v ->> 'refusal',
        'alreadyDone', v_same,
        'stateWouldBe', CASE WHEN v ->> 'refusal' IS NOT NULL THEN NULL WHEN v_same THEN c.state ELSE w ->> 'state' END,
        'reviewReasonWouldBe', CASE WHEN v ->> 'refusal' IS NULL AND NOT v_same THEN w ->> 'review_reason' END,
        'level', jsonb_build_object('basis', coalesce(w ->> 'level_basis', h.level_basis), 'previous', coalesce((w ->> 'previous_level')::int, h.previous_level),
                                    'new', coalesce((w ->> 'new_level')::int, h.new_level), 'decisionId', h.level_decision_id, 'explicit', h.level_explicit),
        'effective', jsonb_build_object('session', h.effective_session, 'semester', h.effective_semester, 'basis', h.semester_basis),
        'recordLevels', jsonb_build_object('from', c.from_level, 'to', c.to_level, 'recordedLate', c.recorded_late),
        'lines', coalesce((SELECT jsonb_agg(to_jsonb(i) || jsonb_build_object('alreadyLine',
                                    EXISTS (SELECT 1 FROM registration.transfer_clearance_course k WHERE k.clearance_id = p_id AND k.course_code = i.course_code))
                                    ORDER BY i.course_code)
                             FROM registration.transfer_clearance_identify(p_id, h.effective_semester, h.effective_session) i), '[]'::jsonb));
END $f$;

-- C13: an officer clears or restores one course (with a reason); a course with no line may be cleared when it is owed now and the new programme does not require it
CREATE FUNCTION registration.transfer_clearance_correct(p_id uuid, p_course text, p_action text, p_reason text, p_request uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; s people.student; k registration.transfer_clearance_course; i record; v_student uuid;
        v_actor uuid := registration.transfer_clearance_actor(); v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_code text := upper(btrim(coalesce(p_course, ''))); v_added boolean := false; v_purged text[] := '{}'; v_cs text; v_standing boolean;
        v_via text := CASE WHEN p_request IS NOT NULL THEN 'REQUEST' ELSE 'REVIEW' END; v_flag uuid[]; v_told boolean := false;
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    IF p_action IS NULL OR p_action NOT IN ('CLEAR', 'RESTORE') THEN
        RAISE EXCEPTION 'TCL_ACTION: say what is asked: CLEAR_COURSE, RESTORE_COURSE, REVOKE or LOOK_AGAIN (an officer: CLEAR or RESTORE)' USING ERRCODE = '23514';
    END IF;
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR UPDATE;
    IF s.status = 'GRADUATED' THEN
        RAISE EXCEPTION 'TCL_GRADUATED: the student has graduated: their clearance is kept as it was at graduation; put the graduation right first' USING ERRCODE = '23514';
    END IF;
    IF c.state <> 'CLEARED' OR s.programme_code IS DISTINCT FROM c.to_programme THEN
        RAISE EXCEPTION 'TCL_NOT_CLEARED: a course is cleared, restored or a clearance revoked or carried forward only on a cleared clearance (in force, for a correction)' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO k FROM registration.transfer_clearance_course x WHERE x.clearance_id = p_id AND x.course_code = v_code FOR UPDATE;
    IF p_action = 'CLEAR' THEN
        v_cs := coalesce(registration.transfer_clearance_late_before(), c.effective_session);   -- the session of the act: the calendar's, or the University's current session if earlier (one reading with C2's)
        IF k.course_code IS NOT NULL THEN
            IF k.verdict = 'KEPT_GENERAL' THEN
                RAISE EXCEPTION 'TCL_GENERAL: a General Studies course (GST or EPS) is not cleared by a transfer' USING ERRCODE = '23514';
            END IF;
            v_standing := k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester);
            IF NOT v_standing THEN
                RAISE EXCEPTION 'TCL_LINE_STATE: % lies outside the transfer''s effective period: correct the period first', v_code USING ERRCODE = '23514';
            END IF;
            IF k.verdict = 'CLEARED' AND k.undone_at IS NULL THEN
                RAISE EXCEPTION 'TCL_LINE_STATE: % is already cleared', v_code USING ERRCODE = '23514';
            END IF;
            UPDATE registration.transfer_clearance_course x
               SET verdict = 'CLEARED', basis = 'OFFICER', cleared_at = now(), cleared_session = v_cs, cleared_by = v_actor, cleared_office = v_office,
                   undone_at = NULL, undone_by = NULL, undone_office = NULL, undone_reason = NULL
             WHERE x.clearance_id = p_id AND x.course_code = v_code;
        ELSE
            -- a course retained because every failure of it lies after the cut (H1): owed now, and not one the new programme requires
            IF NOT EXISTS (SELECT 1 FROM registration.carryovers(c.student_id) cv WHERE cv.course_code = v_code) THEN
                RAISE EXCEPTION 'TCL_COURSE: % is not one of the courses this clearance found, nor owed by the student', v_code USING ERRCODE = '23514';
            END IF;
            SELECT * INTO i FROM registration.transfer_clearance_identify(p_id, 9, '9999/9999') x WHERE x.course_code = v_code LIMIT 1;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'TCL_COURSE: % is not one of the courses this clearance found, nor owed by the student', v_code USING ERRCODE = '23514';
            END IF;
            IF i.verdict = 'KEPT_GENERAL' THEN
                RAISE EXCEPTION 'TCL_GENERAL: a General Studies course (GST or EPS) is not cleared by a transfer' USING ERRCODE = '23514';
            END IF;
            IF i.verdict = 'KEPT_NEW_PROGRAMME' THEN
                RAISE EXCEPTION 'TCL_LINE_STATE: the new programme takes %: its failures after the transfer are its own', v_code USING ERRCODE = '23514';
            END IF;
            INSERT INTO registration.transfer_clearance_course (clearance_id, student_id, course_code, code_as_taken, title, units, first_session, first_semester,
                   last_session, last_semester, attempts, found_verdict, review_reason, equivalent_code, verdict, basis, found_by, cleared_at, cleared_session,
                   cleared_by, cleared_office)
            VALUES (p_id, c.student_id, v_code, i.code_as_taken, i.title, i.units, i.first_session, i.first_semester, i.last_session, i.last_semester, i.attempts,
                    i.verdict, i.review_reason, i.equivalent_code, 'CLEARED', 'OFFICER', 'OFFICER', now(), v_cs, v_actor, v_office);
            v_added := true;
        END IF;
        v_purged := registration.transfer_clearance_purge(c.student_id);
        v_flag := registration.transfer_clearance_flag_summer(p_id, ARRAY[v_code]);
        PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
        -- the notice (D15), when this is the first course the clearance clears (the act found none to clear: C6 of the review)
        v_told := registration.transfer_clearance_tell(p_id);
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, course_code, reason, via, actor, office, request_id, facts)
        VALUES (p_id, c.student_id, 'COURSE_CLEARED', c.state, c.state, v_code, btrim(p_reason), v_via, v_actor, v_office, p_request,
                jsonb_build_object('added_line', v_added, 'draft_entries', to_jsonb(v_purged), 'summer_flagged', to_jsonb(v_flag), 'told', v_told));
    ELSE
        IF k.course_code IS NULL THEN
            RAISE EXCEPTION 'TCL_COURSE: % is not one of the courses this clearance found, nor owed by the student', v_code USING ERRCODE = '23514';
        END IF;
        IF k.verdict <> 'CLEARED' OR k.undone_at IS NOT NULL THEN
            RAISE EXCEPTION 'TCL_LINE_STATE: % is already owed', v_code USING ERRCODE = '23514';
        END IF;
        UPDATE registration.transfer_clearance_course x
           SET undone_at = now(), undone_by = v_actor, undone_office = v_office, undone_reason = btrim(p_reason)
         WHERE x.clearance_id = p_id AND x.course_code = v_code;
        PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
        INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, course_code, reason, via, actor, office, request_id)
        VALUES (p_id, c.student_id, 'COURSE_RESTORED', c.state, c.state, v_code, btrim(p_reason), v_via, v_actor, v_office, p_request);
    END IF;
    SELECT * INTO k FROM registration.transfer_clearance_course x WHERE x.clearance_id = p_id AND x.course_code = v_code;
    RETURN jsonb_build_object('courseCode', v_code, 'verdict', k.verdict, 'undone', k.undone_at IS NOT NULL, 'addedLine', v_added,
                              'draftEntriesRemoved', cardinality(v_purged), 'told', v_told);
END $f$;

-- C14: a cleared clearance revoked (the lines stay, inert); classified again by C9
CREATE FUNCTION registration.transfer_clearance_revoke(p_id uuid, p_reason text, p_request uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; s people.student; v_student uuid; v_actor uuid := registration.transfer_clearance_actor();
        v_office text := nullif(current_setting('moaum.actor_office', true), '');
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR UPDATE;
    IF s.status = 'GRADUATED' THEN
        RAISE EXCEPTION 'TCL_GRADUATED: the student has graduated: their clearance is kept as it was at graduation; put the graduation right first' USING ERRCODE = '23514';
    END IF;
    IF c.state <> 'CLEARED' THEN
        RAISE EXCEPTION 'TCL_NOT_CLEARED: a course is cleared, restored or a clearance revoked or carried forward only on a cleared clearance (in force, for a correction)' USING ERRCODE = '23514';
    END IF;
    UPDATE registration.transfer_clearance x
       SET state = 'REVOKED', revoked_at = now(), revoked_by = v_actor, revoked_office = v_office, revoked_reason = btrim(p_reason), updated_at = now()
     WHERE x.id = p_id;
    PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, reason, via, actor, office, request_id)
    VALUES (p_id, c.student_id, 'REVOKED', 'CLEARED', 'REVOKED', btrim(p_reason), CASE WHEN p_request IS NOT NULL THEN 'REQUEST' ELSE 'REVIEW' END,
            v_actor, v_office, p_request);
    RETURN jsonb_build_object('id', c.id, 'ref', c.ref) || registration.transfer_clearance_tally(p_id);
END $f$;

-- C15: the Director of ICT asks for a correction (never decides it)
CREATE FUNCTION registration.transfer_clearance_request(p_id uuid, p_action text, p_course text, p_reason text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; v_actor uuid := registration.transfer_clearance_actor(); v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_code text := nullif(upper(btrim(coalesce(p_course, ''))), ''); v_ref text; v_id uuid; v_open text;
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    PERFORM registration.transfer_clearance_office_or_refuse('REQUEST');
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    IF p_action IS NULL OR p_action NOT IN ('CLEAR_COURSE', 'RESTORE_COURSE', 'REVOKE', 'LOOK_AGAIN') THEN
        RAISE EXCEPTION 'TCL_ACTION: say what is asked: CLEAR_COURSE, RESTORE_COURSE, REVOKE or LOOK_AGAIN (an officer: CLEAR or RESTORE)' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    IF p_action IN ('CLEAR_COURSE', 'RESTORE_COURSE') THEN
        IF v_code IS NULL
           OR (p_action = 'RESTORE_COURSE' AND NOT EXISTS (SELECT 1 FROM registration.transfer_clearance_course k WHERE k.clearance_id = p_id AND k.course_code = v_code))
           OR (p_action = 'CLEAR_COURSE' AND NOT EXISTS (SELECT 1 FROM registration.transfer_clearance_course k WHERE k.clearance_id = p_id AND k.course_code = v_code)
                                         AND NOT EXISTS (SELECT 1 FROM registration.carryovers(c.student_id) cv WHERE cv.course_code = v_code)) THEN
            RAISE EXCEPTION 'TCL_COURSE: % is not one of the courses this clearance found, nor owed by the student', coalesce(v_code, 'that course') USING ERRCODE = '23514';
        END IF;
    ELSE
        v_code := NULL;
    END IF;
    SELECT q.ref INTO v_open FROM registration.transfer_clearance_request q
     WHERE q.clearance_id = p_id AND q.action = p_action AND coalesce(q.course_code, '') = coalesce(v_code, '') AND q.state = 'PENDING';
    IF v_open IS NOT NULL THEN
        RAISE EXCEPTION 'TCL_REQUEST_OPEN: the same correction is already asked for (%)', v_open USING ERRCODE = '23514';
    END IF;
    v_ref := 'TCR-' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY') || '-' || lpad(nextval('registration.transfer_clearance_request_seq')::text, 5, '0');
    BEGIN
        INSERT INTO registration.transfer_clearance_request (ref, clearance_id, student_id, action, course_code, reason, requested_by, requested_office)
        VALUES (v_ref, p_id, c.student_id, p_action, v_code, btrim(p_reason), v_actor, coalesce(v_office, ''))
        RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
        SELECT q.ref INTO v_open FROM registration.transfer_clearance_request q
         WHERE q.clearance_id = p_id AND q.action = p_action AND coalesce(q.course_code, '') = coalesce(v_code, '') AND q.state = 'PENDING';
        RAISE EXCEPTION 'TCL_REQUEST_OPEN: the same correction is already asked for (%)', coalesce(v_open, 'another request') USING ERRCODE = '23514';
    END;
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, course_code, reason, reference, via, actor, office, request_id,
                                                       facts)
    VALUES (p_id, c.student_id, 'REQUESTED', c.state, c.state, v_code, btrim(p_reason), v_ref, 'REQUEST', v_actor, v_office, v_id,
            jsonb_build_object('action', p_action));
    RETURN v_ref;
END $f$;

-- C16: an academic office decides a request — never the officer who asked
CREATE FUNCTION registration.transfer_clearance_decide_request(p_request uuid, p_approve boolean, p_note text) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE q registration.transfer_clearance_request; c registration.transfer_clearance; v_student uuid; v_actor uuid := registration.transfer_clearance_actor();
        v_office text := nullif(current_setting('moaum.actor_office', true), ''); v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_res jsonb; v_state text;
BEGIN
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance_request x WHERE x.id = p_request;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such request' USING ERRCODE = 'P0002'; END IF;
    PERFORM 1 FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT x.* INTO c FROM registration.transfer_clearance x JOIN registration.transfer_clearance_request r ON r.clearance_id = x.id WHERE r.id = p_request FOR UPDATE OF x;
    SELECT * INTO q FROM registration.transfer_clearance_request x WHERE x.id = p_request FOR UPDATE;
    IF q.state <> 'PENDING' THEN
        RAISE EXCEPTION 'TCL_REQUEST_DECIDED: this request is already %', lower(q.state) USING ERRCODE = '23514';
    END IF;
    IF q.requested_by = v_actor THEN
        RAISE EXCEPTION 'TCL_REQUEST_OWN: the officer who asked does not decide their own request' USING ERRCODE = '23514';
    END IF;
    IF coalesce(p_approve, false) THEN
        IF q.action IN ('CLEAR_COURSE', 'RESTORE_COURSE') THEN
            v_res := registration.transfer_clearance_correct(q.clearance_id, q.course_code, CASE q.action WHEN 'CLEAR_COURSE' THEN 'CLEAR' ELSE 'RESTORE' END,
                                                             q.reason || ' — decided: ' || coalesce(v_note, 'approved'), q.id);
        ELSIF q.action = 'REVOKE' THEN
            v_res := registration.transfer_clearance_revoke(q.clearance_id, q.reason || ' — decided: ' || coalesce(v_note, 'approved'), q.id);
        END IF;
        v_state := 'APPLIED';
    ELSE
        IF v_note IS NULL OR length(v_note) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
        v_state := 'DECLINED';
    END IF;
    UPDATE registration.transfer_clearance_request x
       SET state = v_state, decided_by = v_actor, decided_office = v_office, decided_at = clock_timestamp(), decision_note = v_note
     WHERE x.id = p_request;
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, course_code, reason, reference, via, actor, office, request_id,
                                                       facts)
    VALUES (q.clearance_id, q.student_id, 'REQUEST_DECIDED', c.state, (SELECT x.state FROM registration.transfer_clearance x WHERE x.id = q.clearance_id),
            q.course_code, v_note, q.ref, 'REQUEST', v_actor, v_office, q.id, jsonb_build_object('action', q.action, 'approved', coalesce(p_approve, false), 'state', v_state));
    RETURN jsonb_build_object('ref', q.ref, 'state', v_state, 'result', v_res);
END $f$;

-- C17: the requester withdraws a pending request
CREATE FUNCTION registration.transfer_clearance_withdraw_request(p_request uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE q registration.transfer_clearance_request; v_actor uuid := registration.transfer_clearance_actor(); v_office text := nullif(current_setting('moaum.actor_office', true), '');
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    SELECT * INTO q FROM registration.transfer_clearance_request x WHERE x.id = p_request FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such request' USING ERRCODE = 'P0002'; END IF;
    IF q.requested_by IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'TCL_REQUEST_NOT_YOURS: a request is withdrawn by the officer who made it' USING ERRCODE = '23514';
    END IF;
    IF q.state <> 'PENDING' THEN
        RAISE EXCEPTION 'TCL_REQUEST_DECIDED: this request is already %', lower(q.state) USING ERRCODE = '23514';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    UPDATE registration.transfer_clearance_request x
       SET state = 'WITHDRAWN', decided_by = v_actor, decided_office = v_office, decided_at = clock_timestamp(), decision_note = btrim(p_reason)
     WHERE x.id = p_request;
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, course_code, reason, reference, via, actor, office, request_id)
    VALUES (q.clearance_id, q.student_id, 'REQUEST_WITHDRAWN', q.course_code, btrim(p_reason), q.ref, 'REQUEST', v_actor, v_office, q.id);
    RETURN jsonb_build_object('ref', q.ref, 'state', 'WITHDRAWN');
END $f$;

-- the completed transfers with no clearance row yet (D1)
CREATE FUNCTION registration.transfer_clearance_undiscovered() RETURNS TABLE(kind text, id uuid) LANGUAGE sql STABLE AS $f$
    SELECT 'SWAP'::text, w.id FROM people.programme_swap w
     WHERE w.status = 'COMPLETED' AND w.kind = 'ACADEMIC_TRANSFER' AND w.change <> 'LEVEL'
       AND NOT EXISTS (SELECT 1 FROM registration.transfer_clearance c WHERE c.source_kind = 'SWAP' AND c.source_id = w.id)
    UNION ALL
    SELECT 'IDT'::text, t.id FROM people.transfer_application t
     WHERE t.state = 'EFFECTED' AND NOT EXISTS (SELECT 1 FROM registration.transfer_clearance c WHERE c.source_kind = 'IDT' AND c.source_id = t.id)
    UNION ALL
    SELECT 'RESTORE'::text, p.id FROM people.prior_transfer p
     WHERE NOT EXISTS (SELECT 1 FROM registration.transfer_clearance c WHERE c.source_kind = 'RESTORE' AND c.source_id = p.id)
$f$;

-- C18: every completed transfer with no row is listed (UNCLASSIFIED or NOT_ELIGIBLE); nothing is cleared
CREATE FUNCTION registration.transfer_clearance_discover() RETURNS integer LANGUAGE plpgsql SET jit = off AS $f$
DECLARE r record; n int := 0; v_via text := CASE WHEN current_setting('moaum.tcl_via', true) = 'MIGRATION' THEN 'MIGRATION' ELSE 'SWEEP' END; v uuid;
BEGIN
    -- the anti-join read first, then the loop
    FOR r IN SELECT x.kind, x.id FROM (SELECT u.kind, u.id FROM registration.transfer_clearance_undiscovered() u) x ORDER BY x.kind, x.id LOOP
        v := registration.transfer_clearance_on_transfer(r.kind, r.id, v_via);
        IF v IS NOT NULL THEN n := n + 1; END IF;
    END LOOP;
    RETURN n;
END $f$;

-- C19: the re-check — discovery, then each clearance in force (or reversed) evaluated and topped up; SKIP LOCKED: a student being changed is counted busy
CREATE FUNCTION registration.transfer_clearance_sweep(p_dry_run boolean, p_student uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET jit = off AS $f$
DECLARE v_disc int := 0; v_checked int := 0; v_restored int := 0; v_busy int := 0; v_purged int := 0; v_flagged int := 0;
        l_cleared int := 0; l_kept int := 0; l_review int := 0; v_failed jsonb := '[]'::jsonb; v_students uuid[] := '{}'; r record; v_state text;
        v_res jsonb; v_msg text; v_got uuid; w jsonb; v_prog text; v_moved boolean; rc registration.transfer_clearance;
BEGIN
    IF NOT registration.transfer_clearance_may('RECHECK') THEN
        RAISE EXCEPTION 'TCL_RECHECK_OFFICE: the re-check is run by the Academic Office, the Registry or the Director of ICT' USING ERRCODE = '42501';
    END IF;
    IF coalesce(p_dry_run, true) THEN
        SELECT count(*) INTO v_disc FROM registration.transfer_clearance_undiscovered();
        FOR rc IN SELECT c.* FROM registration.transfer_clearance c JOIN people.student s ON s.id = c.student_id
                  WHERE (p_student IS NULL OR c.student_id = p_student) AND s.status <> 'GRADUATED'
                    AND (c.state = 'CLEARED' OR (c.state = 'REVIEW' AND c.review_reason = 'LEVEL_RESTORED')
                         -- an exclusion stored at discovery that no longer holds (a graduation put right since: C26 of the review)
                         OR (c.state = 'NOT_ELIGIBLE' AND c.exclusion IS NOT NULL
                             AND registration.transfer_clearance_exclusion(c.student_id, c.from_programme, c.to_programme) IS DISTINCT FROM c.exclusion))
                  ORDER BY c.student_id, c.approved_at, c.id LOOP
            v_checked := v_checked + 1;
            w := registration.transfer_clearance_would_be(rc);
            IF w ->> 'state' IS DISTINCT FROM rc.state THEN
                IF w ->> 'review_reason' = 'LEVEL_RESTORED' THEN v_restored := v_restored + 1; END IF;
                v_students := v_students || rc.student_id;
            END IF;
            v_prog := (SELECT s.programme_code FROM people.student s WHERE s.id = rc.student_id);
            IF w ->> 'state' = 'CLEARED' AND v_prog = rc.to_programme THEN
                SELECT l_cleared + count(*) FILTER (WHERE i.verdict = 'CLEARED'), l_kept + count(*) FILTER (WHERE i.verdict IN ('KEPT_NEW_PROGRAMME', 'KEPT_GENERAL')),
                       l_review + count(*) FILTER (WHERE i.verdict = 'REVIEW'), count(*) > 0
                  INTO l_cleared, l_kept, l_review, v_moved
                  FROM registration.transfer_clearance_identify(rc.id) i
                 WHERE NOT EXISTS (SELECT 1 FROM registration.transfer_clearance_course k WHERE k.clearance_id = rc.id AND k.course_code = i.course_code);
                IF v_moved THEN v_students := v_students || rc.student_id; END IF;
            END IF;
        END LOOP;
        RETURN jsonb_build_object('dryRun', true, 'discovered', v_disc, 'checked', v_checked, 'levelRestored', v_restored,
                                  'studentsChanged', (SELECT count(DISTINCT x) FROM unnest(v_students) x),
                                  'linesAdded', jsonb_build_object('cleared', l_cleared, 'kept', l_kept, 'review', l_review),
                                  'draftEntriesRemoved', 0, 'summerFlagged', 0, 'busy', 0, 'failed', '[]'::jsonb);
    END IF;
    v_disc := registration.transfer_clearance_discover();
    FOR r IN SELECT c.id, c.ref, c.student_id, c.state FROM registration.transfer_clearance c JOIN people.student s ON s.id = c.student_id
              WHERE (p_student IS NULL OR c.student_id = p_student) AND s.status <> 'GRADUATED'
                AND (c.state = 'CLEARED' OR (c.state = 'REVIEW' AND c.review_reason = 'LEVEL_RESTORED')
                     OR (c.state = 'NOT_ELIGIBLE' AND c.exclusion IS NOT NULL
                         AND registration.transfer_clearance_exclusion(c.student_id, c.from_programme, c.to_programme) IS DISTINCT FROM c.exclusion))
              ORDER BY c.student_id, c.approved_at, c.id LOOP
        v_checked := v_checked + 1;
        BEGIN
            v_got := NULL;
            SELECT s.id INTO v_got FROM people.student s WHERE s.id = r.student_id FOR NO KEY UPDATE SKIP LOCKED;
            IF v_got IS NULL THEN
                v_busy := v_busy + 1;
            ELSE
                PERFORM 1 FROM registration.transfer_clearance x WHERE x.id = r.id FOR UPDATE;
                v_state := registration.transfer_clearance_evaluate(r.id, 'SWEEP');
                IF v_state IS DISTINCT FROM r.state THEN
                    IF v_state = 'REVIEW' AND (SELECT x.review_reason FROM registration.transfer_clearance x WHERE x.id = r.id) = 'LEVEL_RESTORED' THEN
                        v_restored := v_restored + 1;
                    END IF;
                    v_students := v_students || r.student_id;
                END IF;
                IF v_state = 'CLEARED' THEN
                    v_res := registration.transfer_clearance_apply(r.id, 'SWEEP');
                    l_cleared := l_cleared + coalesce((v_res -> 'newLinesByVerdict' ->> 'cleared')::int, 0);
                    l_kept := l_kept + coalesce((v_res -> 'newLinesByVerdict' ->> 'kept')::int, 0);
                    l_review := l_review + coalesce((v_res -> 'newLinesByVerdict' ->> 'review')::int, 0);
                    v_purged := v_purged + coalesce((v_res ->> 'draftEntriesRemoved')::int, 0);
                    v_flagged := v_flagged + coalesce((v_res ->> 'summerFlagged')::int, 0);
                    IF coalesce((v_res ->> 'newLines')::int, 0) + coalesce((v_res ->> 'draftEntriesRemoved')::int, 0) + coalesce((v_res ->> 'summerFlagged')::int, 0) > 0 THEN
                        v_students := v_students || r.student_id;
                    END IF;
                END IF;
            END IF;
        -- a lost deadlock, a serialization failure or a lock not had fails the whole re-check (run again whole: C14 of the review, V762)
        EXCEPTION WHEN check_violation OR insufficient_privilege OR no_data_found OR foreign_key_violation OR unique_violation OR not_null_violation THEN
            GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
            v_failed := v_failed || jsonb_build_array(jsonb_build_object('ref', r.ref, 'code', split_part(v_msg, ':', 1),
                                                                         'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
        END;
    END LOOP;
    RETURN jsonb_build_object('dryRun', false, 'discovered', v_disc, 'checked', v_checked, 'levelRestored', v_restored,
                              'studentsChanged', (SELECT count(DISTINCT x) FROM unnest(v_students) x),
                              'linesAdded', jsonb_build_object('cleared', l_cleared, 'kept', l_kept, 'review', l_review),
                              'draftEntriesRemoved', v_purged, 'summerFlagged', v_flagged, 'busy', v_busy, 'failed', v_failed);
END $f$;

-- C20: the IDT step-down stated at the Academic Office's final approval, written on the transfer (D21) before people.approve_transfer applies it
CREATE FUNCTION registration.transfer_clearance_idt_level(p_application uuid, p_new_level integer) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE t people.transfer_application; v_cur int; v_levels int[];
BEGIN
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF registration.transfer_clearance_actor() IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    -- the order people.approve_transfer keeps: the application, then the student
    SELECT * INTO t FROM people.transfer_application x WHERE x.id = p_application FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer application' USING ERRCODE = 'P0002'; END IF;
    SELECT s.current_level INTO v_cur FROM people.student s WHERE s.id = t.student_id FOR NO KEY UPDATE;
    IF t.state <> 'REG_OK' THEN
        RAISE EXCEPTION 'TCL_IDT_STAGE: the level is stated at the Academic Office''s final approval' USING ERRCODE = '23514';
    END IF;
    v_levels := coalesce(people.programme_levels(t.to_programme_code), ARRAY[100, 200, 300, 400, 500, 600]);
    IF p_new_level IS NULL OR NOT (p_new_level = ANY (v_levels)) THEN
        RAISE EXCEPTION 'TCL_LEVEL_BASIS: % Level is not a level of the new programme', coalesce(p_new_level::text, 'no') USING ERRCODE = '23514';
    END IF;
    IF p_new_level >= v_cur THEN
        RAISE EXCEPTION 'TCL_LEVEL_BASIS: % Level is not below the student''s level (%)', p_new_level, v_cur USING ERRCODE = '23514';
    END IF;
    IF p_new_level >= t.from_level THEN
        RAISE EXCEPTION 'TCL_LEVEL_BASIS: % Level is not below the level the student applied from (%)', p_new_level, t.from_level USING ERRCODE = '23514';
    END IF;
    IF t.recommended_level IS NOT NULL AND t.recommended_level <> p_new_level THEN
        RAISE EXCEPTION 'TCL_LEVEL_BASIS: the committee recommended % Level', t.recommended_level USING ERRCODE = '23514';
    END IF;
    UPDATE people.transfer_application x SET recommended_level = p_new_level WHERE x.id = p_application AND x.recommended_level IS DISTINCT FROM p_new_level;
    RETURN jsonb_build_object('applicationId', p_application, 'recommendedLevel', p_new_level, 'previousLevel', t.from_level);
END $f$;

-- C21: the one call every single transfer door makes after its transfer function returns; a refusal never undoes the transfer (D19)
CREATE FUNCTION registration.transfer_clearance_at_transfer(p_kind text, p_source uuid, p_reference text, p_note text, p_previous_level integer DEFAULT NULL,
    p_new_level integer DEFAULT NULL, p_effective_semester integer DEFAULT NULL, p_effective_session text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE v_id uuid; v_res jsonb; v_msg text;
BEGIN
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    -- a refusal is answered; a lost deadlock, a serialization failure or a lock not had fails the door's whole call (C14 of the review)
    BEGIN
        v_id := registration.transfer_clearance_for_source(p_kind, p_source);
    EXCEPTION WHEN check_violation OR no_data_found THEN
        GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
        RETURN jsonb_build_object('refused', jsonb_build_object('code', split_part(v_msg, ':', 1), 'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
    END;
    BEGIN
        v_res := registration.transfer_clearance_classify(v_id, 'UNDERPERFORMANCE', p_reference, p_note,
                     CASE WHEN p_previous_level IS NOT NULL THEN 'APPROVAL_DOCUMENT' END, NULL, p_previous_level, p_new_level, p_effective_semester, NULL,
                     'TRANSFER_FORM', p_effective_session);
        RETURN v_res;
    EXCEPTION WHEN check_violation OR no_data_found THEN
        GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
        RETURN coalesce((SELECT jsonb_build_object('id', c.id, 'ref', c.ref, 'state', c.state) FROM registration.transfer_clearance c WHERE c.id = v_id), '{}'::jsonb)
               || jsonb_build_object('refused', jsonb_build_object('code', split_part(v_msg, ':', 1), 'words', btrim(substr(v_msg, position(':' IN v_msg) + 1))));
    END;
END $f$;

-- C22: a cleared clearance carried forward to the programme the student moved to since (a correction, or a transfer not for underperformance)
CREATE FUNCTION registration.transfer_clearance_carry_forward(p_id uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $f$
DECLARE c registration.transfer_clearance; s people.student; v_student uuid; v_actor uuid := registration.transfer_clearance_actor();
        v_office text := nullif(current_setting('moaum.actor_office', true), ''); v_cat text; v_res jsonb; v_dept text; v_fac text; v_req jsonb;
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'TCL_ACTOR: a transfer''s ground is recorded by a person' USING ERRCODE = '23514'; END IF;
    PERFORM registration.transfer_clearance_office_or_refuse('DECIDE');
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'TCL_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    SELECT x.student_id INTO v_student FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = v_student FOR NO KEY UPDATE;
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id FOR UPDATE;
    IF s.status = 'GRADUATED' THEN
        RAISE EXCEPTION 'TCL_GRADUATED: the student has graduated: their clearance is kept as it was at graduation; put the graduation right first' USING ERRCODE = '23514';
    END IF;
    IF c.state <> 'CLEARED' THEN
        RAISE EXCEPTION 'TCL_NOT_CLEARED: a course is cleared, restored or a clearance revoked or carried forward only on a cleared clearance (in force, for a correction)' USING ERRCODE = '23514';
    END IF;
    IF s.programme_code = c.to_programme THEN
        RAISE EXCEPTION 'TCL_CARRY_FORWARD: the student is on the programme this clearance holds for' USING ERRCODE = '23514';
    END IF;
    IF s.programme_code = coalesce(ref.programme_now(c.from_programme), c.from_programme) THEN
        RAISE EXCEPTION 'TCL_CARRY_FORWARD: the student is back on the former programme' USING ERRCODE = '23514';
    END IF;
    SELECT p.category, p.dept_code, p.faculty_code INTO v_cat, v_dept, v_fac FROM ref.programme p WHERE p.code = s.programme_code;
    IF people.is_postgraduate(s.entry_mode, v_cat) THEN
        RAISE EXCEPTION 'TCL_CARRY_FORWARD: the student''s programme is excluded: %', lower(registration.transfer_clearance_exclusion_word('POSTGRADUATE')) USING ERRCODE = '23514';
    END IF;
    IF college.runs_programme(s.programme_code) THEN
        RAISE EXCEPTION 'TCL_CARRY_FORWARD: the student''s programme is excluded: %', lower(registration.transfer_clearance_exclusion_word('COLLEGE')) USING ERRCODE = '23514';
    END IF;
    UPDATE registration.transfer_clearance x
       SET to_programme = s.programme_code, to_dept = v_dept, to_faculty = v_fac,
           carried_at = now(), carried_by = v_actor, carried_office = v_office, carried_reason = btrim(p_reason), updated_at = now()
     WHERE x.id = p_id;
    INSERT INTO registration.transfer_clearance_event (clearance_id, student_id, act, from_state, to_state, reason, via, actor, office, facts)
    VALUES (p_id, c.student_id, 'CARRIED_FORWARD', 'CLEARED', 'CLEARED', btrim(p_reason), 'REVIEW', v_actor, v_office,
            jsonb_build_object('before', jsonb_build_object('programme', c.to_programme, 'dept', c.to_dept, 'faculty', c.to_faculty),
                               'after', jsonb_build_object('programme', s.programme_code, 'dept', v_dept, 'faculty', v_fac)));
    v_res := registration.transfer_clearance_apply(p_id, 'REVIEW');
    PERFORM people.refresh_lifecycle_completion(ARRAY[c.student_id]);
    SELECT coalesce(jsonb_agg(k.course_code ORDER BY k.course_code), '[]'::jsonb) INTO v_req
      FROM registration.transfer_clearance_course k
     WHERE k.clearance_id = p_id AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
       AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
       AND registration.transfer_clearance_required(c.student_id, s.programme_code, k.course_code);
    RETURN v_res || jsonb_build_object('toProgramme', s.programme_code, 'requiredNow', v_req);
END $f$;

-- ── 5 · the screens' readers (plpgsql STABLE, jit = off; they write nothing) ─────────────────────────────────────────
-- every clearance with what the desk shows of it: names, standing-line counts (D8), the flags and the tab it is listed under
CREATE FUNCTION registration.transfer_clearance_rows(p_q text, p_fac text, p_dept text, p_prog text, p_session text)
RETURNS TABLE(id uuid, ref text, student_id uuid, student_name text, matric_no text, source_kind text, source_ref text, approval_status text,
              approved_at timestamptz, approved_on date, approved_by uuid, approved_office text, approved_by_name text,
              from_programme text, from_programme_name text, from_dept text, from_dept_name text, from_faculty text,
              to_programme text, to_programme_name text, to_dept text, to_dept_name text, to_faculty text, from_level integer, to_level integer,
              recorded_late boolean, previous_level integer, new_level integer, level_basis text, level_explicit boolean, level_decision_id uuid,
              effective_session text, effective_semester integer, semester_basis text, ground text, ground_reference text, ground_note text,
              transfer_reason text, classified_by uuid, classified_office text, applied_at timestamptz, applied_via text,
              state text, exclusion text, review_reason text, in_force boolean, identified integer, cleared integer, kept integer, kept_new integer,
              kept_general integer, review integer, restored integer, courses_cleared text, flags text[], in_review boolean, review_rank integer,
              updated_at timestamptz)
LANGUAGE sql STABLE AS $f$
    WITH q AS (SELECT nullif(btrim(coalesce(p_q, '')), '') AS q, nullif(btrim(coalesce(p_fac, '')), '') AS fac,
                      nullif(btrim(coalesce(p_dept, '')), '') AS dept, nullif(btrim(coalesce(p_prog, '')), '') AS prog,
                      nullif(btrim(coalesce(p_session, '')), '') AS ses),
    c AS (
        SELECT c.*, s.surname || ', ' || s.other_names AS sname, coalesce(s.matric_no, s.admission_no) AS smatric, s.programme_code AS sprog
          FROM registration.transfer_clearance c
          JOIN people.student s ON s.id = c.student_id
          CROSS JOIN q
         WHERE (q.fac IS NULL OR c.from_faculty = q.fac OR c.to_faculty = q.fac)
           AND (q.dept IS NULL OR c.from_dept = q.dept OR c.to_dept = q.dept)
           AND (q.prog IS NULL OR c.from_programme = q.prog OR c.to_programme = q.prog OR c.transfer_to_programme = q.prog)
           AND (q.ses IS NULL OR c.effective_session = q.ses)
           AND (q.q IS NULL OR (s.surname || ' ' || s.other_names) ILIKE '%' || q.q || '%' OR (s.other_names || ' ' || s.surname) ILIKE '%' || q.q || '%'
                OR s.matric_no ILIKE '%' || q.q || '%' OR s.admission_no ILIKE '%' || q.q || '%' OR c.ref ILIKE '%' || q.q || '%'
                OR c.source_ref ILIKE '%' || q.q || '%')),
    x AS (
        SELECT c.*, (c.state = 'CLEARED' AND c.sprog = c.to_programme) AS inf, l.*,
               EXISTS (SELECT 1 FROM registration.transfer_clearance_request rq WHERE rq.clearance_id = c.id AND rq.state = 'PENDING') AS openreq,
               EXISTS (SELECT 1 FROM registration.transfer_clearance d WHERE d.student_id = c.student_id AND d.id <> c.id
                          AND d.from_programme = c.from_programme AND d.transfer_to_programme = c.transfer_to_programme) AS dup
          FROM c
          LEFT JOIN LATERAL (
               SELECT count(*) FILTER (WHERE z.standing)::int AS n_ident,
                      count(*) FILTER (WHERE z.standing AND z.verdict = 'CLEARED' AND z.undone_at IS NULL)::int AS n_cleared,
                      count(*) FILTER (WHERE z.standing AND z.verdict = 'KEPT_NEW_PROGRAMME')::int AS n_kept_new,
                      count(*) FILTER (WHERE z.standing AND z.verdict = 'KEPT_GENERAL')::int AS n_kept_gen,
                      count(*) FILTER (WHERE z.standing AND z.verdict = 'REVIEW')::int AS n_review,
                      count(*) FILTER (WHERE z.standing AND z.verdict = 'CLEARED' AND z.undone_at IS NOT NULL)::int AS n_restored,
                      count(*) FILTER (WHERE NOT z.standing)::int AS n_outside,
                      string_agg(catalogue.shown_code(z.course_code), '; ' ORDER BY z.course_code)
                          FILTER (WHERE z.standing AND z.verdict = 'CLEARED' AND z.undone_at IS NULL) AS cleared_list,
                      bool_or(z.standing AND z.verdict = 'CLEARED' AND z.undone_at IS NULL
                              AND EXISTS (SELECT 1 FROM registration.course_registration r
                                            JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                            JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = z.course_code
                                           WHERE r.student_id = c.student_id AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED')
                                             AND NOT EXISTS (SELECT 1 FROM assessment.course_final(c.student_id, o.id) cf
                                                              WHERE cf.stage = 'PUBLISHED' AND cf.outcome IS NOT NULL))) AS still
                 FROM (SELECT k.*, (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester)) AS standing
                         FROM registration.transfer_clearance_course k WHERE k.clearance_id = c.id) z) l ON true),
    f AS (
        SELECT x.*,
               array_remove(ARRAY[
                   CASE WHEN x.state = 'UNCLASSIFIED' THEN 'GROUND_NOT_RECORDED' END,
                   CASE WHEN x.state = 'UNCLASSIFIED' AND NOT x.recorded_late AND x.to_level < x.from_level THEN 'STEP_DOWN_ON_RECORD' END,
                   CASE WHEN x.state IN ('UNCLASSIFIED', 'NO_STEP_DOWN') AND x.recorded_late AND NOT x.level_explicit AND x.to_level < x.from_level
                        THEN 'LEVELS_TO_CONFIRM' END,
                   CASE WHEN x.state = 'NO_STEP_DOWN' THEN 'STEP_DOWN_NOT_RECORDED' END,
                   CASE WHEN x.state = 'NO_STEP_DOWN' THEN
                        CASE WHEN EXISTS (SELECT 1 FROM registration.transfer_clearance_level_decisions(x.id) ld WHERE ld.linkable) THEN 'LEVEL_DECISION_TO_LINK' END END,
                   CASE WHEN x.state = 'REVIEW' AND x.review_reason = 'LEVEL_RESTORED' THEN 'LEVEL_RESTORED' END,
                   CASE WHEN x.sprog IS DISTINCT FROM x.to_programme THEN 'MOVED_SINCE' END,
                   CASE WHEN x.n_review > 0 THEN 'COURSES_TO_REVIEW' END,
                   CASE WHEN x.n_outside > 0 THEN 'LINES_OUTSIDE_PERIOD' END,
                   CASE WHEN x.semester_basis = 'DEFAULT' THEN 'SEMESTER_ASSUMED' END,
                   CASE WHEN x.openreq THEN 'OPEN_REQUEST' END,
                   CASE WHEN coalesce(x.still, false) THEN 'STILL_REGISTERED' END,
                   CASE WHEN x.dup THEN 'DUPLICATE_MOVE' END,
                   CASE WHEN x.carried_at IS NOT NULL THEN 'CARRIED_FORWARD' END], NULL) AS fl
          FROM x)
    SELECT f.id, f.ref, f.student_id, f.sname, f.smatric, f.source_kind, f.source_ref, f.approval_status, f.approved_at, f.approved_on,
           f.approved_by, f.approved_office, helpdesk.person_name(f.approved_by),
           f.from_programme, coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(f.from_programme), f.from_programme)), f.from_programme),
           f.from_dept, coalesce((SELECT d.name FROM ref.department d WHERE d.code = f.from_dept), f.from_dept), f.from_faculty,
           f.to_programme, coalesce((SELECT p.name FROM ref.programme p WHERE p.code = f.to_programme), f.to_programme),
           f.to_dept, coalesce((SELECT d.name FROM ref.department d WHERE d.code = f.to_dept), f.to_dept), f.to_faculty,
           f.from_level, f.to_level, f.recorded_late, f.previous_level, f.new_level, f.level_basis, f.level_explicit, f.level_decision_id,
           f.effective_session, f.effective_semester, f.semester_basis, f.ground, f.ground_reference, f.ground_note, f.transfer_reason,
           f.classified_by, f.classified_office, f.applied_at, f.applied_via,
           f.state, f.exclusion, f.review_reason, f.inf,
           coalesce(f.n_ident, 0), coalesce(f.n_cleared, 0), coalesce(f.n_kept_new, 0) + coalesce(f.n_kept_gen, 0), coalesce(f.n_kept_new, 0),
           coalesce(f.n_kept_gen, 0), coalesce(f.n_review, 0), coalesce(f.n_restored, 0), f.cleared_list, f.fl,
           (f.state IN ('UNCLASSIFIED', 'NO_STEP_DOWN', 'REVIEW') OR (f.inf AND (coalesce(f.n_review, 0) > 0 OR f.openreq))),
           CASE WHEN 'STEP_DOWN_ON_RECORD' = ANY (f.fl) THEN 0 WHEN f.state = 'NO_STEP_DOWN' THEN 1 WHEN f.state = 'REVIEW' THEN 2
                WHEN f.state = 'UNCLASSIFIED' THEN 3 ELSE 4 END,
           f.updated_at
      FROM f
$f$;

-- whether a row belongs to a tab of the desk
CREATE FUNCTION registration.transfer_clearance_in_tab(p_tab text, p_state text, p_in_review boolean) RETURNS boolean LANGUAGE sql IMMUTABLE AS $f$
    SELECT CASE upper(coalesce(nullif(btrim(p_tab), ''), 'REVIEW'))
               WHEN 'REVIEW' THEN p_in_review
               WHEN 'CLEARED' THEN p_state = 'CLEARED'
               WHEN 'NOT_ELIGIBLE' THEN p_state = 'NOT_ELIGIBLE'
               WHEN 'REVOKED' THEN p_state = 'REVOKED'
               WHEN 'ALL' THEN true
               ELSE false END
$f$;

-- V1: the desk's list
CREATE FUNCTION registration.transfer_clearance_list(p_tab text, p_q text, p_fac text, p_dept text, p_prog text, p_session text, p_limit integer, p_offset integer)
RETURNS TABLE(total bigint, id uuid, ref text, student_id uuid, student_name text, matric_no text, source_kind text, source_ref text, approval_status text,
              approved_at timestamptz, approved_on date, approved_by_name text, from_programme text, from_programme_name text, from_dept text,
              from_dept_name text, from_faculty text, to_programme text, to_programme_name text, to_dept text, to_dept_name text, to_faculty text,
              from_level integer, to_level integer, recorded_late boolean, previous_level integer, new_level integer, level_basis text,
              level_explicit boolean, effective_session text, effective_semester integer, semester_basis text, ground text, ground_reference text,
              state text, exclusion text, review_reason text, in_force boolean, identified integer, cleared integer, kept integer, review integer,
              restored integer, flags text[], updated_at timestamptz)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
DECLARE v_tab text := upper(coalesce(nullif(btrim(p_tab), ''), 'REVIEW'));
BEGIN
    RETURN QUERY
    SELECT count(*) OVER (), r.id, r.ref, r.student_id, r.student_name, r.matric_no, r.source_kind, r.source_ref, r.approval_status, r.approved_at,
           r.approved_on, r.approved_by_name, r.from_programme, r.from_programme_name, r.from_dept, r.from_dept_name, r.from_faculty, r.to_programme,
           r.to_programme_name, r.to_dept, r.to_dept_name, r.to_faculty, r.from_level, r.to_level, r.recorded_late, r.previous_level, r.new_level,
           r.level_basis, r.level_explicit, r.effective_session, r.effective_semester, r.semester_basis, r.ground, r.ground_reference, r.state,
           r.exclusion, r.review_reason, r.in_force, r.identified, r.cleared, r.kept, r.review, r.restored, r.flags, r.updated_at
      FROM registration.transfer_clearance_rows(p_q, p_fac, p_dept, p_prog, p_session) r
     WHERE registration.transfer_clearance_in_tab(v_tab, r.state, r.in_review)
     ORDER BY CASE WHEN v_tab = 'REVIEW' THEN r.review_rank ELSE 0 END,
              CASE WHEN v_tab = 'REVIEW' THEN r.approved_at END DESC,
              r.updated_at DESC, r.id
     LIMIT least(greatest(coalesce(p_limit, 50), 1), 200) OFFSET greatest(coalesce(p_offset, 0), 0);
END $f$;

-- V2: one row per tab, as the list counts them
CREATE FUNCTION registration.transfer_clearance_counts(p_fac text, p_dept text, p_prog text, p_session text) RETURNS TABLE(tab text, n bigint)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
BEGIN
    RETURN QUERY
    WITH r AS (SELECT x.state, x.in_review FROM registration.transfer_clearance_rows(NULL, p_fac, p_dept, p_prog, p_session) x)
    SELECT t.tab, (SELECT count(*) FROM r WHERE registration.transfer_clearance_in_tab(t.tab, r.state, r.in_review))
      FROM unnest(ARRAY['REVIEW', 'CLEARED', 'NOT_ELIGIBLE', 'REVOKED', 'ALL']) WITH ORDINALITY t(tab, o)
     ORDER BY t.o;
END $f$;

-- V3: one clearance, everything the detail screen shows
CREATE FUNCTION registration.transfer_clearance_detail(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET jit = off AS $f$
DECLARE c registration.transfer_clearance; s people.student; v_inf boolean; v_tp text; v_out jsonb;
BEGIN
    SELECT * INTO c FROM registration.transfer_clearance x WHERE x.id = p_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'TCL_NOT_FOUND: no such transfer clearance' USING ERRCODE = 'P0002'; END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = c.student_id;
    v_tp := s.programme_code;
    v_inf := c.state = 'CLEARED' AND s.programme_code = c.to_programme;
    v_out := jsonb_build_object(
        'clearance', to_jsonb(c) || jsonb_build_object(
            'student_name', s.surname || ', ' || s.other_names, 'matric_no', coalesce(s.matric_no, s.admission_no), 'admission_no', s.admission_no,
            'student_status', s.status, 'student_programme', s.programme_code, 'student_level', s.current_level,
            'student_programme_name', (SELECT p.name FROM ref.programme p WHERE p.code = s.programme_code),
            -- the student's programme now, as the detail screen names it ("Carry forward to …": C19 of the review)
            'programme_code', s.programme_code,
            'programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = s.programme_code), s.programme_code),
            'from_programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(c.from_programme), c.from_programme)), c.from_programme),
            'to_programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = c.to_programme), c.to_programme),
            'transfer_to_programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(c.transfer_to_programme), c.transfer_to_programme)), c.transfer_to_programme),
            'from_dept_name', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.from_dept), c.from_dept),
            'to_dept_name', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.to_dept), c.to_dept),
            'from_faculty_name', coalesce((SELECT f.name FROM ref.faculty f WHERE f.code = c.from_faculty), c.from_faculty),
            'to_faculty_name', coalesce((SELECT f.name FROM ref.faculty f WHERE f.code = c.to_faculty), c.to_faculty),
            'in_force', v_inf,
            'approved_by_name', helpdesk.person_name(c.approved_by), 'classified_by_name', helpdesk.person_name(c.classified_by),
            'revoked_by_name', helpdesk.person_name(c.revoked_by), 'carried_by_name', helpdesk.person_name(c.carried_by),
            'flags', (SELECT r.flags FROM registration.transfer_clearance_rows(c.ref, NULL, NULL, NULL, NULL) r WHERE r.id = c.id LIMIT 1)),
        'transfer', coalesce(registration.transfer_clearance_source(c.source_kind, c.source_id), '{}'::jsonb) || jsonb_build_object('transfer_reason', c.transfer_reason),
        'lines', coalesce((SELECT jsonb_agg(to_jsonb(k) || jsonb_build_object(
                     'standing', k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester),
                     'shown_code', catalogue.shown_code(k.course_code),
                     'required_now', registration.transfer_clearance_required(c.student_id, v_tp, k.course_code),
                     'cleared_by_name', helpdesk.person_name(k.cleared_by), 'undone_by_name', helpdesk.person_name(k.undone_by)) ORDER BY k.course_code)
                    FROM registration.transfer_clearance_course k WHERE k.clearance_id = c.id), '[]'::jsonb),
        'level_decisions', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY d.decided_at DESC) FROM registration.transfer_clearance_level_decisions(c.id) d), '[]'::jsonb),
        'found_since', CASE WHEN v_inf THEN coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.course_code) FROM registration.transfer_clearance_identify(c.id) i
                                                     WHERE NOT EXISTS (SELECT 1 FROM registration.transfer_clearance_course k WHERE k.clearance_id = c.id AND k.course_code = i.course_code)), '[]'::jsonb)
                       ELSE '[]'::jsonb END,
        'owed_now', coalesce((SELECT jsonb_agg(to_jsonb(o) || jsonb_build_object(
                         'shown_code', catalogue.shown_code(o.course_code),
                         'has_line', k.course_code IS NOT NULL,
                         'may_clear', v_inf AND s.status IS DISTINCT FROM 'GRADUATED' AND CASE
                              WHEN k.course_code IS NOT NULL THEN k.verdict <> 'KEPT_GENERAL' AND NOT (k.verdict = 'CLEARED' AND k.undone_at IS NULL)
                                   AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
                              ELSE NOT EXISTS (SELECT 1 FROM catalogue.course g WHERE g.code = o.course_code AND (g.kind = 'GST' OR g.general_office IS NOT NULL))
                                   AND NOT registration.transfer_clearance_required(c.student_id, v_tp, o.course_code) END) ORDER BY o.course_code)
                    FROM registration.carryovers(c.student_id) o
                    LEFT JOIN registration.transfer_clearance_course k ON k.clearance_id = c.id AND k.course_code = o.course_code), '[]'::jsonb),
        'impacts', jsonb_build_object(
            'draft_entries', coalesce((SELECT jsonb_agg(jsonb_build_object('course_code', o.course_code, 'session', r.session, 'semester', r.semester,
                                                                           'registration_status', r.status, 'ticketed', e.support_override_at IS NOT NULL)
                                                        ORDER BY r.session, r.semester, o.course_code)
                                         FROM registration.course_registration r
                                         JOIN registration.entry e ON e.registration_id = r.id AND e.entry_type = 'CARRYOVER' AND e.status <> 'WITHDRAWN'
                                         JOIN catalogue.offering o ON o.id = e.offering_id
                                        WHERE r.student_id = c.student_id AND r.status IN ('DRAFT', 'RETURNED')
                                          AND EXISTS (SELECT 1 FROM registration.cleared_carryovers(c.student_id) k WHERE k.course_code = o.course_code AND k.clearance_id = c.id)),
                                      '[]'::jsonb),
            'registered_entries', coalesce((SELECT jsonb_agg(jsonb_build_object('course_code', o.course_code, 'session', r.session, 'semester', r.semester,
                                                                                'status', r.status) ORDER BY r.session, r.semester, o.course_code)
                                              FROM registration.course_registration r
                                              JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                              JOIN catalogue.offering o ON o.id = e.offering_id
                                              JOIN registration.transfer_clearance_course k ON k.clearance_id = c.id AND k.course_code = o.course_code
                                                   AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
                                                   AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))
                                             WHERE r.student_id = c.student_id AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED')
                                               AND NOT EXISTS (SELECT 1 FROM assessment.course_final(c.student_id, o.id) cf WHERE cf.stage = 'PUBLISHED' AND cf.outcome IS NOT NULL)),
                                           '[]'::jsonb),
            'summer_selections', coalesce((SELECT jsonb_agg(jsonb_build_object('course_code', sel.course_code, 'session', sel.session, 'state', sel.state,
                                                  'charge_state', (SELECT ch.state FROM registration.summer_charge ch
                                                                    WHERE ch.student_id = sel.student_id AND ch.session = sel.session AND ch.kind = 'COURSE'
                                                                      AND ch.course_code = sel.course_code ORDER BY (ch.state = 'CANCELLED'), ch.created_at DESC LIMIT 1),
                                                  'evidence', (SELECT ev.evidence FROM registration.summer_selection_evidence ev WHERE ev.selection_id = sel.id),
                                                  'needs_review', sel.needs_review, 'review_flag', sel.review_flag) ORDER BY sel.session, sel.course_code)
                                             FROM registration.summer_selection sel
                                             JOIN registration.transfer_clearance_course k ON k.clearance_id = c.id AND k.course_code = sel.course_code
                                                  AND k.verdict = 'CLEARED' AND k.undone_at IS NULL
                                            WHERE sel.student_id = c.student_id), '[]'::jsonb)),
        'events', coalesce((SELECT jsonb_agg(to_jsonb(e) || jsonb_build_object('actor_name', helpdesk.person_name(e.actor)) ORDER BY e.at DESC, e.id)
                              FROM registration.transfer_clearance_event e WHERE e.clearance_id = c.id), '[]'::jsonb),
        'requests', coalesce((SELECT jsonb_agg(to_jsonb(q) || jsonb_build_object('requested_by_name', helpdesk.person_name(q.requested_by),
                                                                                 'decided_by_name', helpdesk.person_name(q.decided_by)) ORDER BY q.requested_at DESC)
                                FROM registration.transfer_clearance_request q WHERE q.clearance_id = c.id), '[]'::jsonb));
    RETURN v_out;
END $f$;

-- V4: a student's clearances — their own (in force, standing cleared lines) or the staff record's (every one)
CREATE FUNCTION registration.transfer_clearance_of_student(p_student uuid, p_all boolean) RETURNS jsonb LANGUAGE plpgsql STABLE SET jit = off AS $f$
BEGIN
    RETURN jsonb_build_object('clearances', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
                   'id', c.id, 'ref', c.ref, 'source_kind', c.source_kind, 'source_ref', c.source_ref, 'state', c.state, 'exclusion', c.exclusion,
                   'review_reason', c.review_reason, 'in_force', c.state = 'CLEARED' AND s.programme_code = c.to_programme,
                   'former_programme', c.from_programme,
                   'former_programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = coalesce(ref.programme_now(c.from_programme), c.from_programme)), c.from_programme),
                   'former_dept_name', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.from_dept), c.from_dept),
                   'new_programme', c.to_programme,
                   'new_programme_name', coalesce((SELECT p.name FROM ref.programme p WHERE p.code = c.to_programme), c.to_programme),
                   'new_dept_name', coalesce((SELECT d.name FROM ref.department d WHERE d.code = c.to_dept), c.to_dept),
                   'previous_level', c.previous_level, 'new_level', c.new_level, 'level_basis', c.level_basis,
                   'effective_session', c.effective_session, 'effective_semester', c.effective_semester,
                   'ground', c.ground, 'ground_reference', c.ground_reference, 'applied_at', c.applied_at,
                   'courses', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                  'course_code', k.course_code, 'shown_code', catalogue.shown_code(k.course_code), 'code_as_taken', k.code_as_taken,
                                  'title', k.title, 'units', k.units, 'first_session', k.first_session, 'first_semester', k.first_semester,
                                  'last_session', k.last_session, 'last_semester', k.last_semester, 'verdict', k.verdict, 'basis', k.basis,
                                  'review_reason', k.review_reason, 'equivalent_code', k.equivalent_code,
                                  'standing', k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester),
                                  'undone', k.undone_at IS NOT NULL) ORDER BY k.course_code)
                                  FROM registration.transfer_clearance_course k
                                 WHERE k.clearance_id = c.id
                                   AND (p_all OR (k.verdict = 'CLEARED' AND k.undone_at IS NULL
                                                  AND (k.found_by = 'OFFICER' OR (k.first_session, k.first_semester) < (c.effective_session, c.effective_semester))))),
                              '[]'::jsonb)) ORDER BY c.approved_at DESC, c.id)
          FROM registration.transfer_clearance c JOIN people.student s ON s.id = c.student_id
         WHERE c.student_id = p_student
           AND (coalesce(p_all, false) OR (c.state = 'CLEARED' AND s.programme_code = c.to_programme))), '[]'::jsonb));
END $f$;

-- V5: the CSV's rows (Appendix B's columns, in order), every value as the file prints it
CREATE FUNCTION registration.transfer_clearance_export(p_tab text, p_q text, p_fac text, p_dept text, p_prog text, p_session text, p_limit integer)
RETURNS TABLE(total bigint, student text, matric_no text, former_department text, new_department text, former_programme text, new_programme text,
              previous_level text, new_level text, step_down_recorded_by text, reason_for_transfer text, transfers_own_reason text,
              approval_reference text, transfer_reference text, transfer_approval text, effective_session text, effective_semester text,
              carry_overs_identified integer, cleared integer, kept_new_programme integer, kept_general integer, for_review integer, restored integer,
              courses_cleared text, applied_on text, ground_recorded_by text, applied_by text, clearance_status text)
LANGUAGE plpgsql STABLE SET jit = off AS $f$
DECLARE v_tab text := upper(coalesce(nullif(btrim(p_tab), ''), 'REVIEW'));
BEGIN
    RETURN QUERY
    SELECT count(*) OVER (), r.student_name, r.matric_no, r.from_dept_name, r.to_dept_name,
           r.from_programme_name || ' (' || r.from_programme || ')', r.to_programme_name || ' (' || r.to_programme || ')',
           r.previous_level::text, r.new_level::text,
           CASE r.level_basis
                WHEN 'TRANSFER_RECORD' THEN 'Levels on the transfer record'
                WHEN 'LEVEL_DECISION' THEN 'A level decision' || coalesce(' of ' || (SELECT to_char(d.decided_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY')
                                                                                          || coalesce(' by ' || helpdesk.person_name(d.officer), '')
                                                                                     FROM people.cohort_decision d WHERE d.id = r.level_decision_id), '')
                WHEN 'APPROVAL_DOCUMENT' THEN 'Levels in the approval document' || coalesce(', stated by ' || helpdesk.person_name(r.classified_by), '')
           END,
           CASE r.ground WHEN 'UNDERPERFORMANCE' THEN 'Academic underperformance: ' || coalesce(r.ground_note, '')
                         WHEN 'OTHER' THEN 'Not for academic underperformance: ' || coalesce(r.ground_note, '') END,
           r.transfer_reason, r.ground_reference, r.source_ref,
           initcap(lower(r.approval_status)) || ' ' || to_char(r.approved_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY')
               || coalesce(' by ' || helpdesk.person_name(r.approved_by), '') || coalesce(' (' || r.approved_office || ')', '')
               || coalesce('; approved on ' || to_char(r.approved_on, 'DD Mon YYYY'), ''),
           r.effective_session, CASE r.effective_semester WHEN 1 THEN 'First' WHEN 2 THEN 'Second' END,
           r.identified, r.cleared, r.kept_new, r.kept_general, r.review, r.restored, r.courses_cleared,
           to_char(r.applied_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY HH24:MI'),
           helpdesk.person_name(r.classified_by) || coalesce(' (' || r.classified_office || ')', ''),
           CASE WHEN r.applied_at IS NULL THEN NULL
                ELSE coalesce((SELECT helpdesk.person_name(e.actor) || coalesce(' (' || e.office || ')', '')
                                 FROM registration.transfer_clearance_event e
                                WHERE e.clearance_id = r.id AND e.act = 'CLEARED' AND e.actor IS NOT NULL ORDER BY e.at DESC LIMIT 1),
                              'System: ' || coalesce(r.applied_via, 'SWEEP')) END,
           registration.transfer_clearance_state_word(r.state) || CASE WHEN r.state = 'CLEARED' AND NOT r.in_force THEN ' (not in force)' ELSE '' END
      FROM registration.transfer_clearance_rows(p_q, p_fac, p_dept, p_prog, p_session) r
     WHERE registration.transfer_clearance_in_tab(v_tab, r.state, r.in_review)
     ORDER BY CASE WHEN v_tab = 'REVIEW' THEN r.review_rank ELSE 0 END,
              CASE WHEN v_tab = 'REVIEW' THEN r.approved_at END DESC,
              r.updated_at DESC, r.id
     LIMIT least(greatest(coalesce(p_limit, 5001), 1), 5001);
END $f$;

-- ── 6 · the triggers: a completed transfer becomes a candidate (C3) in the transaction that completes it ─────────────
CREATE FUNCTION registration.transfer_clearance_swap_completed() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    PERFORM registration.transfer_clearance_on_transfer('SWAP', NEW.id, 'TRIGGER');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_tcl_swap_completed AFTER UPDATE OF status ON people.programme_swap FOR EACH ROW
    WHEN (NEW.status = 'COMPLETED' AND OLD.status IS DISTINCT FROM 'COMPLETED' AND NEW.kind = 'ACADEMIC_TRANSFER' AND NEW.change <> 'LEVEL')
    EXECUTE FUNCTION registration.transfer_clearance_swap_completed();

CREATE FUNCTION registration.transfer_clearance_application_effected() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    PERFORM registration.transfer_clearance_on_transfer('IDT', NEW.id, 'TRIGGER');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_tcl_application_effected AFTER UPDATE OF state ON people.transfer_application FOR EACH ROW
    WHEN (NEW.state = 'EFFECTED' AND OLD.state IS DISTINCT FROM 'EFFECTED')
    EXECUTE FUNCTION registration.transfer_clearance_application_effected();

CREATE FUNCTION registration.transfer_clearance_prior_recorded() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
    PERFORM registration.transfer_clearance_on_transfer('RESTORE', NEW.id, 'TRIGGER');
    RETURN NULL;
END $f$;
CREATE TRIGGER trg_tcl_prior_transfer_recorded AFTER INSERT ON people.prior_transfer FOR EACH ROW
    EXECUTE FUNCTION registration.transfer_clearance_prior_recorded();

-- ── 7 · the transfers already on the portal are listed for the review screen; nothing is cleared (D17) ──────────────
DO $d$
DECLARE n int; b text;
BEGIN
    PERFORM set_config('moaum.tcl_via', 'MIGRATION', true);
    n := registration.transfer_clearance_discover();
    SELECT coalesce(string_agg(x.k || ' ' || x.c, ', ' ORDER BY x.k), 'none') INTO b
      FROM (SELECT coalesce(c.exclusion, CASE WHEN c.state = 'NOT_ELIGIBLE' THEN 'OTHER' END) AS k, count(*) AS c
              FROM registration.transfer_clearance c WHERE c.state = 'NOT_ELIGIBLE' GROUP BY 1) x;
    RAISE NOTICE 'V789: % completed transfer(s) listed for the transfer carry-over clearance desk; not cleared by the rule: %', n, b;
    PERFORM set_config('moaum.tcl_via', '', true);
END $d$;

-- ── 8 · the readers' root stays inlinable and every set-based function runs without JIT ─────────────────────────────
DO $p$
DECLARE r record;
BEGIN
    FOR r IN SELECT p.oid::regprocedure AS fn, p.proconfig, l.lanname, p.provolatile, p.proisstrict, p.prosecdef
               FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
              WHERE p.oid IN ('registration.carryover_attempts(uuid)'::regprocedure, 'registration.carryover_attempts_all(uuid)'::regprocedure,
                              'registration.cleared_carryovers(uuid)'::regprocedure, 'registration.cleared_carryover_set()'::regprocedure,
                              'registration.carryover_cleared_now(uuid,text)'::regprocedure) LOOP
        IF r.proconfig IS NOT NULL OR r.lanname <> 'sql' OR r.provolatile <> 's' OR r.proisstrict OR r.prosecdef THEN
            RAISE EXCEPTION 'V789: % must stay an inlinable SQL reader (STABLE, no SET, not strict, not security definer)', r.fn;
        END IF;
    END LOOP;
    FOR r IN SELECT x.fn::regprocedure AS fn, p.proconfig
               FROM unnest(ARRAY['registration.carryover_students(text)', 'registration.summer_carry_students(uuid[])',
                                 'registration.summer_evidence(text,uuid[])', 'registration.transfer_clearance_identify(uuid,integer,text)',
                                 'registration.transfer_clearance_apply(uuid,text)', 'registration.transfer_clearance_discover()',
                                 'registration.transfer_clearance_sweep(boolean,uuid)',
                                 'registration.transfer_clearance_list(text,text,text,text,text,text,integer,integer)',
                                 'registration.transfer_clearance_counts(text,text,text,text)', 'registration.transfer_clearance_detail(uuid)',
                                 'registration.transfer_clearance_export(text,text,text,text,text,text,integer)',
                                 'registration.transfer_clearance_level_decisions(uuid)',
                                 'registration.transfer_clearance_preview(uuid,text,text,text,text,uuid,integer,integer,integer,text)',
                                 'registration.transfer_clearance_of_student(uuid,boolean)',
                                 'registration.transfer_clearance_classify_batch(uuid)']) x(fn)
               JOIN pg_proc p ON p.oid = x.fn::regprocedure LOOP
        IF NOT ('jit=off' = ANY (coalesce(r.proconfig, '{}'))) THEN
            RAISE EXCEPTION 'V789: % must run with jit = off', r.fn;
        END IF;
    END LOOP;
END $p$;

-- ── 9 · what each function is ───────────────────────────────────────────────────────────────────────────────────────
COMMENT ON FUNCTION registration.carryover_attempts_all(uuid) IS
  'V789: the owed attempts before any transfer clearance — the rule itself (V771''s text); readers read registration.carryover_attempts';
DO $cm$
DECLARE cmt text := obj_description('registration.carryover_attempts(uuid)'::regprocedure, 'pg_proc');
BEGIN
    EXECUTE format('COMMENT ON FUNCTION registration.carryover_attempts(uuid) IS %L', coalesce(cmt || ' ', '')
        || 'V789: less what a transfer clearance in force covers (registration.cleared_carryovers); the rule itself is registration.carryover_attempts_all. Inlinable SQL, no SET.');
END $cm$;
COMMENT ON FUNCTION registration.cleared_carryovers(uuid) IS
  'V789: the courses a transfer clearance in force covers for one student (a CLEARED line not undone, standing, of a CLEARED clearance whose to_programme is the student''s programme), with the cut and whether the whole course is cleared (read now: not while the programme it holds for requires the course)';
COMMENT ON FUNCTION registration.cleared_carryover_set() IS
  'V789: registration.cleared_carryovers for every student (the set readers: the HOD figure, Summer, the carry-overs report)';
COMMENT ON FUNCTION registration.carryover_cleared_now(uuid, text) IS
  'V789: the course is cleared by a transfer and not owed again since (only a course the new programme requires can be owed again)';
COMMENT ON FUNCTION registration.carryovers_cleared_at(uuid, text, integer) IS
  'V789: the courses whose failure on a broadsheet of the period is not owed (the whole course cleared, the period at or after the cut and in or after the session it was cleared in) — the broadsheet''s remark leaves them out of the sheet''s own failures';
COMMENT ON FUNCTION registration.transfer_clearance_late_before(date) IS
  'V789: a swap made on the day is recorded late when its effective session is before this one (the calendar''s session that day, or the University''s current session if earlier) — C2''s reading, and the swap form''s';
COMMENT ON FUNCTION registration.transfer_clearance_tell(uuid) IS
  'V789 (D15): the student told once a clearance, the first time it clears a course (by the act or by an officer''s correction); true when told now';
COMMENT ON FUNCTION registration.transfer_clearance_may(text) IS
  'V789: may the office the request carries DECIDE (record the ground, correct, revoke, carry forward), REQUEST (ask for a correction), RECHECK or READ transfer clearances';
COMMENT ON FUNCTION registration.transfer_clearance_actor() IS 'V789: the person acting (the system''s all-zero actor is nobody)';
COMMENT ON FUNCTION registration.transfer_clearance_office_or_refuse(text) IS
  'V789 (C23): raises TCL_OFFICE, TCL_REQUEST_OFFICE or TCL_RECHECK_OFFICE (42501) when the office may not — called first at a transfer door that carries a ground';
COMMENT ON FUNCTION registration.transfer_clearance_state_word(text) IS 'V789: the words of a clearance state (lib/transfer-clearance.ts STATE_WORD)';
COMMENT ON FUNCTION registration.transfer_clearance_exclusion_word(text) IS 'V789: the words of an exclusion (lib/transfer-clearance.ts EXCLUSION_WORD)';
COMMENT ON FUNCTION registration.transfer_clearance_exclusion(uuid, text, text) IS
  'V789 (C1): who the rule leaves out — GRADUATED, POSTGRADUATE, COLLEGE (the new programme runs the College regime), SAME_PROGRAMME — or NULL';
COMMENT ON FUNCTION registration.transfer_clearance_moves(uuid) IS
  'V789: every completed move of a student between programmes (a swap that changed the programme, an effected application, a restored transfer)';
COMMENT ON FUNCTION registration.transfer_clearance_source(text, uuid) IS
  'V789 (C2): the facts of a completed transfer this rule reads, with its effective period (D6); NULL for anything else';
COMMENT ON FUNCTION registration.transfer_clearance_on_transfer(text, uuid, text) IS
  'V789 (C3): the clearance candidate of a completed transfer (UNCLASSIFIED, or NOT_ELIGIBLE with its exclusion), made once a source; never stops the transfer';
COMMENT ON FUNCTION registration.transfer_clearance_for_source(text, uuid) IS 'V789 (C4): the clearance of a source, made when it is not there yet (TCL_SOURCE otherwise)';
COMMENT ON FUNCTION registration.transfer_clearance_reversed(uuid, uuid, timestamptz, integer, integer) IS
  'V789: a recorded step-down reversed by a later LEVEL_CORRECTION from the new level back to the previous level or above (D9)';
COMMENT ON FUNCTION registration.transfer_clearance_level_decisions(uuid) IS
  'V789 (C5): the student''s step-down level decisions an officer may link to the transfer, each with why it may not when it may not';
COMMENT ON FUNCTION registration.transfer_clearance_required(uuid, text, text) IS
  'V789: the programme requires the course of the student (bound not as an elective, of the student''s track and specialisation, or its live twin)';
COMMENT ON FUNCTION registration.transfer_clearance_identify(uuid, integer, text) IS
  'V789 (C6): the former-department carry-over courses of a transfer (first owed before the effective period) with their verdict — CLEARED, KEPT_NEW_PROGRAMME, KEPT_GENERAL or REVIEW';
COMMENT ON FUNCTION registration.transfer_clearance_would_be(registration.transfer_clearance) IS
  'V789: the state C7 would give the clearance as it stands (shared with the preview)';
COMMENT ON FUNCTION registration.transfer_clearance_evaluate(uuid, text) IS
  'V789 (C7): the clearance evaluated and its state written (one STATE_CHANGED event when it changes); the caller holds the student''s and the clearance''s locks';
COMMENT ON FUNCTION registration.transfer_clearance_tally(uuid) IS 'V789: the counts of a clearance''s standing lines';
COMMENT ON FUNCTION registration.transfer_clearance_purge(uuid) IS
  'V789: a carry-over a transfer cleared (not owed again since) comes off the student''s DRAFT and RETURNED registrations — never a withdrawn entry nor one on an ICT Support ticket';
COMMENT ON FUNCTION registration.transfer_clearance_flag_summer(uuid, text[]) IS
  'V789: a live Summer selection of a cleared course keeps its state; its evidence becomes CLEARED_BY_TRANSFER and it is flagged for the Academic Office once for the clearance (V779''s credit path moves any money)';
COMMENT ON FUNCTION registration.transfer_clearance_record(uuid, text) IS 'V789: the owner''s audit record of a clearance (the facts of a CLEARED or TOPPED_UP event)';
COMMENT ON FUNCTION registration.transfer_clearance_apply(uuid, text) IS
  'V789 (C8): the act on a clearance in force — new lines found, drafts purged, Summer flagged, the completion refreshed, one event and the notice once; a second call with nothing new writes nothing';
COMMENT ON FUNCTION registration.transfer_clearance_same_classify(registration.transfer_clearance, text, text, text, text, uuid, integer, integer, integer, text) IS
  'V789: a classification repeats what is recorded (C9 step 6)';
COMMENT ON FUNCTION registration.transfer_clearance_check_classify(registration.transfer_clearance, text, text, text, text, uuid, integer, integer, integer, text, text) IS
  'V789: C9''s checks, shared with the preview — the refusal, or the step-down basis to record';
COMMENT ON FUNCTION registration.transfer_clearance_classify(uuid, text, text, text, text, uuid, integer, integer, integer, text, text, text) IS
  'V789 (C9): an officer records the ground (UNDERPERFORMANCE with the Senate or committee reference, or OTHER), where needed the step-down and the effective period; then the clearance is evaluated and applied';
COMMENT ON FUNCTION registration.transfer_clearance_classify_many(uuid[], text, text, text) IS
  'V789 (C10): up to 200 clearances recorded with one ground, reference and note, each on its own';
COMMENT ON FUNCTION registration.transfer_clearance_classify_batch(uuid) IS
  'V789 (C11): the bulk transfer upload''s Transfer Ground column recorded right after people.prepare_transfer_batch; a refusal never undoes a transfer';
COMMENT ON FUNCTION registration.transfer_clearance_preview(uuid, text, text, text, text, uuid, integer, integer, integer, text) IS
  'V789 (C12): what C9 would do, written nowhere';
COMMENT ON FUNCTION registration.transfer_clearance_correct(uuid, text, text, text, uuid) IS
  'V789 (C13): an officer clears or restores one course of a clearance in force, with a reason';
COMMENT ON FUNCTION registration.transfer_clearance_revoke(uuid, text, uuid) IS 'V789 (C14): a cleared clearance revoked (its lines stay, inert)';
COMMENT ON FUNCTION registration.transfer_clearance_request(uuid, text, text, text) IS 'V789 (C15): the Director of ICT asks for a correction (TCR-YYYY-NNNNN)';
COMMENT ON FUNCTION registration.transfer_clearance_decide_request(uuid, boolean, text) IS
  'V789 (C16): an academic office decides a request — never the officer who asked';
COMMENT ON FUNCTION registration.transfer_clearance_withdraw_request(uuid, text) IS 'V789 (C17): the requester withdraws a pending request';
COMMENT ON FUNCTION registration.transfer_clearance_undiscovered() IS 'V789: the completed transfers with no clearance row yet';
COMMENT ON FUNCTION registration.transfer_clearance_discover() IS
  'V789 (C18): every completed transfer with no clearance row is listed (UNCLASSIFIED or NOT_ELIGIBLE); nothing is cleared';
COMMENT ON FUNCTION registration.transfer_clearance_sweep(boolean, uuid) IS
  'V789 (C19): the re-check — discovery, then each cleared clearance (or one reversed) evaluated and topped up; a dry run writes nothing';
COMMENT ON FUNCTION registration.transfer_clearance_idt_level(uuid, integer) IS
  'V789 (C20): the IDT step-down stated at the Academic Office''s final approval, written to recommended_level before people.approve_transfer applies it';
COMMENT ON FUNCTION registration.transfer_clearance_at_transfer(text, uuid, text, text, integer, integer, integer, text) IS
  'V789 (C21): the ground recorded in the transaction of a transfer door; a refusal is answered, never undoes the transfer';
COMMENT ON FUNCTION registration.transfer_clearance_carry_forward(uuid, text) IS
  'V789 (C22): a cleared clearance carried forward to the programme the student moved to since, by a deciding officer with a reason';
COMMENT ON FUNCTION registration.transfer_clearance_rows(text, text, text, text, text) IS
  'V789: every clearance as the desk shows it (names, standing-line counts, flags, tab)';
COMMENT ON FUNCTION registration.transfer_clearance_in_tab(text, text, boolean) IS 'V789: a clearance belongs to a tab of the desk (REVIEW, CLEARED, NOT_ELIGIBLE, REVOKED, ALL)';
COMMENT ON FUNCTION registration.transfer_clearance_list(text, text, text, text, text, text, integer, integer) IS 'V789 (V1): the desk''s list';
COMMENT ON FUNCTION registration.transfer_clearance_counts(text, text, text, text) IS 'V789 (V2): the desk''s counts per tab';
COMMENT ON FUNCTION registration.transfer_clearance_detail(uuid) IS 'V789 (V3): one clearance, everything the detail screen shows';
COMMENT ON FUNCTION registration.transfer_clearance_of_student(uuid, boolean) IS
  'V789 (V4): a student''s clearances — their own (in force, standing cleared lines) or, p_all, every one for the staff record';
COMMENT ON FUNCTION registration.transfer_clearance_export(text, text, text, text, text, text, integer) IS 'V789 (V5): the desk''s CSV rows, Appendix B''s columns in order';
COMMENT ON FUNCTION registration.transfer_clearance_course_kept() IS 'V789: a line of a transfer clearance is kept as found; only its verdict (and a code rename or merge) changes';
COMMENT ON FUNCTION registration.transfer_clearance_event_kept() IS 'V789: the history of a transfer clearance is not changed or deleted';
COMMENT ON FUNCTION registration.transfer_clearance_swap_completed() IS 'V789 (T1): a completed academic-transfer swap becomes a clearance candidate';
COMMENT ON FUNCTION registration.transfer_clearance_application_effected() IS 'V789 (T2): an effected inter-departmental transfer becomes a clearance candidate';
COMMENT ON FUNCTION registration.transfer_clearance_prior_recorded() IS 'V789 (T3): a restored transfer becomes a clearance candidate';

COMMIT;

