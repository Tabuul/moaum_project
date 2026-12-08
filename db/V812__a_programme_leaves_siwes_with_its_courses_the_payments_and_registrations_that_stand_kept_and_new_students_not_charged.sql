-- ═════════════════════════════════════════════════════════════════════════════════════
--  V812 · a programme leaves SIWES with its courses: the payments and registrations that stand are kept, new students are not charged
-- ═════════════════════════════════════════════════════════════════════════════════════
--  The owner's word (8 December 2026), with a screenshot of the SIWES desk's row for B.Sc. Radiography and Radiation Science (C49411, 400 Level, RAD 416
--  Clinical Posting/SIWES set for BMAS and read for CCMAS): "i want to remove this course from the list of siwes registration", and, asked what should
--  happen to the students who paid or registered, "radiography dont pay for siwes is a free registration" — "Their payment and registration stand; new
--  students are not charged". Until now no sequence of presses could do it: the desk's Remove refuses while any student of the programme has paid or
--  registered (SIWES_PROGRAMME_IN_USE), "Not a SIWES course" refuses while the course is set for a programme or any student paid, registered or holds it
--  on a registration that stands on the fee (SIWES_COURSE_IN_USE), the desk's course row cannot be cleared while students stand, and RAD 474, the
--  CCMAS clinical course of the same programme, is a second SIWES course by its title. From V812:
--  1 · registration.siwes_end_programme(programme, reason, apply, courses, shared_ok): one act of the Academic Office, a preview first (apply false: what it
--      would end, the sessions the programme leaves, who stands, what is refused) and then the same call applied (a reason of ten characters or more). It
--      takes the programme out of every planned and current session, clears its desk course rows, ends the inclusions made for its courses, and takes its
--      SIWES courses off the SIWES courses (by default every marked course its structure carries at 300 Level or above and every course its desk rows name;
--      a subset may be named). A course another programme also carries (in its structure at any level, or as its desk course) is refused (SIWES_COURSE_SHARED)
--      unless the officer says it may stop being charged for that programme too (shared_ok); even then a course that is another programme's desk course,
--      while that programme keeps another SIWES course and has students who paid or registered, is refused (SIWES_COURSE_SHARED_IN_USE: its desk course is set
--      to the other course first, so nobody is left bound to a SIWES semester with no course); a course whose students are registered in the attachment
--      semester it makes (V503) is refused.
--      What stands is untouched: no payment, SIWES registration, link (registration.siwes_course_entry) or entry is written, so every money guard
--      (finance.siwes_stands_on and the refund, correction, archive, never-received and reset doors, which read the registration and the link, never the marker
--      or the desk) keeps protecting a payment a registration stands on; a student who paid and registered nothing keeps a payment the Bursary may refund on
--      request; the students held on the course unpaid are no longer asked; a new student registers it free, with the programme's other required courses.
--  2 · catalogue.course remembers the take-off (siwes_declined_at, siwes_declined_by, siwes_declined_why; a check that a declined course is not marked):
--      catalogue.course_marks_siwes no longer marks a declined course whatever its title says (a retitle, a workbook upload), and a new row made under the same
--      shown code (a separate course: catalogue.separate_course, an upload that separates) takes the take-off with it, so a split by curriculum does not charge again;
--      registration.siwes_mark_course stamps the take-off (off) and clears it (on: the course is added to the SIWES courses again). Before, V776's trigger
--      marked it again when a title was edited away from SIWES and back, which would have charged Radiography again silently.
--  3 · registration.entry_siwes_only: an entry on a payment (a registration.siwes_course_entry link) whose class moves to another class of the same course
--      keeps its link whether or not the course is still a SIWES course (V777 moved it only for a marked course: after a take-off the link kept the old class
--      and the guards, which read the live entry on it, went blind to a registration that stands).
--  The plain doors are unchanged: Remove on the desk and "Not a SIWES course" keep their refusals; the act is the way to end a programme whose students stand.
--  The three functions are restated by presence-checked anchors from their live text; applied twice the migration changes nothing.
-- ═════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V812: a programme leaves SIWES with its courses, what stands kept', true);

-- ── 1 · the take-off is remembered ──
ALTER TABLE catalogue.course ADD COLUMN IF NOT EXISTS siwes_declined_at timestamptz,
                             ADD COLUMN IF NOT EXISTS siwes_declined_by uuid,
                             ADD COLUMN IF NOT EXISTS siwes_declined_why text;
COMMENT ON COLUMN catalogue.course.siwes_declined_at IS
  'V812: when the Academic Office took the course off the SIWES courses (the course reads as SIWES by its title and is not marked): the title trigger marks it no more until it is added to the SIWES courses again';
DO $v812_ddl$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'catalogue.course'::regclass AND conname = 'ck_course_siwes_declined') THEN
        ALTER TABLE catalogue.course ADD CONSTRAINT ck_course_siwes_declined CHECK (siwes_declined_at IS NULL OR NOT industrial_training);
    END IF;
END $v812_ddl$;

-- ── 2 · catalogue.course_marks_siwes ──
DO $v812_f1$
DECLARE d text := replace(pg_get_functiondef('catalogue.course_marks_siwes()'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v812a1$    IF catalogue.reads_as_siwes(NEW.title) AND (TG_OP = 'INSERT' OR NOT catalogue.reads_as_siwes(OLD.title)) THEN
$v812a1$];
        b text[] := ARRAY[
          $v812b1$    -- V812: a course the Academic Office took off the SIWES courses stays off whatever its title says, until it is added there again
    -- and a new row under the shown code of a declined course (a separate course by curriculum, an upload that separates) takes the take-off with it,
    -- unless the writer marked the row itself (a separate course made from a course that is a SIWES course keeps what it was made from)
    IF TG_OP = 'INSERT' AND NEW.siwes_declined_at IS NULL AND NOT coalesce(NEW.industrial_training, false) AND catalogue.reads_as_siwes(NEW.title) THEN
        SELECT d.siwes_declined_at, d.siwes_declined_by, d.siwes_declined_why INTO NEW.siwes_declined_at, NEW.siwes_declined_by, NEW.siwes_declined_why
          FROM catalogue.course d
         WHERE d.siwes_declined_at IS NOT NULL AND d.code <> NEW.code AND catalogue.shown_code(d.code) = catalogue.shown_code(NEW.code)
         ORDER BY d.siwes_declined_at DESC LIMIT 1;
        IF NEW.siwes_declined_at IS NOT NULL THEN NEW.industrial_training := false; END IF;
    END IF;
    IF catalogue.reads_as_siwes(NEW.title) AND NEW.siwes_declined_at IS NULL AND (TG_OP = 'INSERT' OR NOT catalogue.reads_as_siwes(OLD.title)) THEN
$v812b1$];
        i int; n int;
BEGIN
    IF position($v812m0$V812: a course the Academic Office took off the SIWES courses stays off whatever its title says$v812m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V812: catalogue.course_marks_siwes() is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v812_f1$;

-- ── 3 · registration.siwes_mark_course: the take-off is stamped, the putting back clears it ──
DO $v812_f2$
DECLARE d text := replace(pg_get_functiondef('registration.siwes_mark_course(text,boolean)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v812a1$        UPDATE catalogue.course SET industrial_training = true WHERE code = c.code AND NOT industrial_training;
$v812a1$,
          $v812a2$        UPDATE catalogue.course SET industrial_training = false WHERE code = c.code AND industrial_training;
$v812a2$];
        b text[] := ARRAY[
          $v812b1$        -- V812: added to the SIWES courses again, the take-off is forgotten
        UPDATE catalogue.course SET industrial_training = true, siwes_declined_at = NULL, siwes_declined_by = NULL, siwes_declined_why = NULL
         WHERE code = c.code AND (NOT industrial_training OR siwes_declined_at IS NOT NULL);
$v812b1$,
          $v812b2$        -- V812: the take-off is remembered: the title trigger marks the course no more until it is added again
        UPDATE catalogue.course SET industrial_training = false, siwes_declined_at = now(), siwes_declined_by = nullif(current_setting('moaum.actor_id', true), '')::uuid,
               siwes_declined_why = coalesce(nullif(btrim(current_setting('moaum.reason', true)), ''), 'taken off the SIWES courses by the Academic Office')
         WHERE code = c.code AND (industrial_training OR siwes_declined_at IS NULL);
$v812b2$];
        i int; n int;
BEGIN
    IF position($v812m0$V812: the take-off is remembered$v812m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V812: registration.siwes_mark_course(text,boolean) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v812_f2$;

-- ── 4 · registration.entry_siwes_only: a link follows its entry's class to another class of the same course, whatever the marker says now ──
DO $v812_f3$
DECLARE d text := replace(pg_get_functiondef('registration.entry_siwes_only()'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v812a1$    IF NOT r.siwes THEN RETURN NEW; END IF;
$v812a1$];
        b text[] := ARRAY[
          $v812b1$    -- V812: a payment a registration stands on keeps its link when the entry's class moves to another class of the same course, even after the course was taken off
    -- the SIWES courses (the guards read the live entry on the linked class: a link left on the old class would leave a registration that stands unseen)
    IF TG_OP = 'UPDATE' AND OLD.status IN ('REGISTERED', 'APPROVED') AND NEW.offering_id <> OLD.offering_id
       AND r.course_code IS NOT DISTINCT FROM (SELECT p.course_code FROM catalogue.offering p WHERE p.id = OLD.offering_id)
       AND EXISTS (SELECT 1 FROM registration.siwes_course_entry x WHERE x.course_registration_id = NEW.registration_id AND x.offering_id = OLD.offering_id) THEN
        DELETE FROM registration.siwes_course_entry WHERE course_registration_id = NEW.registration_id AND offering_id = NEW.offering_id;
        UPDATE registration.siwes_course_entry SET offering_id = NEW.offering_id, course_code = r.course_code
         WHERE course_registration_id = NEW.registration_id AND offering_id = OLD.offering_id;
        RETURN NEW;
    END IF;
    IF NOT r.siwes THEN RETURN NEW; END IF;
$v812b1$];
        i int; n int;
BEGIN
    IF position($v812m0$V812: a payment a registration stands on keeps its link when the entry's class moves$v812m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V812: registration.entry_siwes_only() is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v812_f3$;

-- ── 5 · registration.siwes_end_programme: the act, previewed and applied ──
CREATE OR REPLACE FUNCTION registration.siwes_end_programme(p_programme text, p_reason text, p_apply boolean DEFAULT false, p_courses text[] DEFAULT NULL, p_shared_ok boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql AS $v812$
DECLARE v_prog text := upper(btrim(coalesce(p_programme, ''))); v_reason text := btrim(coalesce(p_reason, '')); v_name text; v_sessions text[];
        v_asked text[] := NULL; v_courses text[] := '{}'::text[]; v_list jsonb := '[]'::jsonb; v_refusals jsonb := '[]'::jsonb; v_facts jsonb;
        v_who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_touched text[]; c record; v_shared text[]; v_attach int; v_where text;
        v_ref jsonb; v_code text; v_fsess text[]; rs record; v_n int;
BEGIN
    PERFORM registration.siwes_office();
    SELECT p.name INTO v_name FROM ref.programme p WHERE p.code = v_prog;
    IF v_name IS NULL THEN
        RAISE EXCEPTION 'SIWES_PROGRAMME_UNKNOWN: there is no programme %', coalesce(nullif(v_prog, ''), 'with no code') USING ERRCODE = '23514';
    END IF;
    IF coalesce(p_apply, false) AND length(v_reason) < 10 THEN
        RAISE EXCEPTION 'SIWES_END_REASON: say why the programme leaves SIWES, in ten characters or more: the audit trail keeps it' USING ERRCODE = '23514';
    END IF;
    IF p_courses IS NOT NULL THEN
        SELECT coalesce(array_agg(DISTINCT regexp_replace(upper(btrim(x)), '\s+', ' ', 'g')) FILTER (WHERE btrim(x) <> ''), '{}') INTO v_asked FROM unnest(p_courses) x;
    END IF;
    -- the planned and current sessions the programme takes part in (a closed session's row is history and stays)
    SELECT coalesce(array_agg(sp.session ORDER BY sp.session), '{}') INTO v_sessions
      FROM registration.siwes_programme sp JOIN policy.academic_session a ON a.name = sp.session AND a.state IN ('PLANNED', 'CURRENT') WHERE sp.programme_code = v_prog;
    -- the courses: those the programme's desk rows name, and the marked courses its structure carries at 300 Level or above
    FOR c IN
        SELECT k.code, k.title, k.units, k.semester, k.both_semesters, k.industrial_training AS marked,
               EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = v_prog AND sc.course_code = k.code) AS at_desk,
               (SELECT array_agg(DISTINCT sc.curriculum ORDER BY sc.curriculum) FROM registration.siwes_course sc
                 WHERE sc.programme_code = v_prog AND sc.course_code = k.code AND sc.curriculum IS NOT NULL) AS curricula
          FROM catalogue.course k
         WHERE k.state <> 'ENDED'
           AND (EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = v_prog AND sc.course_code = k.code)
                OR (k.industrial_training AND EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = v_prog AND co.course_code = k.code AND co.level >= 300)))
         ORDER BY k.code
    LOOP
        IF v_asked IS NOT NULL AND NOT (c.code = ANY (v_asked)) THEN CONTINUE; END IF;
        -- the other programmes that carry the course, on the desk or not, at any level, or have it as their desk course: unmarking is global (V777 charges every
        -- undergraduate who registers a marked course), so they stop being charged for it too
        SELECT array_agg(DISTINCT q.programme_code ORDER BY q.programme_code) INTO v_shared
          FROM (SELECT co.programme_code FROM catalogue.course_offer co JOIN ref.programme pr ON pr.code = co.programme_code
                 WHERE co.course_code = c.code AND co.programme_code <> v_prog AND pr.category = 'UNDER GRADUATE' AND NOT coalesce(pr.archived, false)
                UNION SELECT sc.programme_code FROM registration.siwes_course sc WHERE sc.course_code = c.code AND sc.programme_code <> v_prog) q;
        -- V503: the programme semesters whose only required load is this course are attachment semesters: their students could not submit the semester without it
        SELECT count(DISTINCT r.student_id), string_agg(DISTINCT co.programme_code || ' at ' || co.level || ' Level', ', ') INTO v_attach, v_where
          FROM catalogue.course_offer co
          JOIN people.student s ON s.programme_code = co.programme_code
          JOIN registration.course_registration r ON r.student_id = s.id AND r.level = co.level
          JOIN policy.academic_session a ON a.name = r.session AND a.state IN ('PLANNED', 'CURRENT')
         WHERE co.course_code = c.code AND catalogue.runs_in(c.semester, c.both_semesters, r.semester)
           AND registration.siwes_units(co.programme_code, co.level, r.semester) IS NOT NULL
           AND registration.siwes_units_without(co.programme_code, co.level, r.semester, c.code) IS DISTINCT FROM registration.siwes_units(co.programme_code, co.level, r.semester)
           AND EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED'));
        v_code := NULL;
        IF coalesce(cardinality(v_shared), 0) > 0 AND NOT coalesce(p_shared_ok, false) THEN
            v_code := 'SIWES_COURSE_SHARED';
            v_refusals := v_refusals || jsonb_build_object('code', v_code, 'course', c.code,
                'message', c.code || ' is also carried by ' || array_to_string(v_shared, ', ') || ': ending it stops charging their students the SIWES fee for it too');
        ELSIF v_attach > 0 THEN
            v_code := 'SIWES_COURSE_IN_USE';
            v_refusals := v_refusals || jsonb_build_object('code', v_code, 'course', c.code,
                'message', v_attach || ' student(s) of ' || v_where || ' are registered in the attachment semester ' || c.code || ' makes; it stays a SIWES course');
        ELSE
            v_courses := v_courses || c.code;
        END IF;
        v_list := v_list || jsonb_build_object('code', c.code, 'title', c.title, 'units', c.units, 'curricula', coalesce(to_jsonb(c.curricula), '[]'::jsonb), 'marked', c.marked,
                                               'atDesk', c.at_desk, 'sharedWith', coalesce(to_jsonb(v_shared), '[]'::jsonb), 'refusal', v_code);
    END LOOP;
    -- shared_ok clears another programme's desk row for a course that stops being a SIWES course; where that programme keeps another SIWES course (it stays on
    -- the desk) and has students who paid or registered, they would be bound to a SIWES semester with no course to register: refused, its desk course is set first
    IF coalesce(p_shared_ok, false) AND cardinality(v_courses) > 0 THEN
        FOR rs IN
            SELECT sc.programme_code AS pc, array_agg(DISTINCT sc.course_code ORDER BY sc.course_code) AS cs
              FROM registration.siwes_course sc
             WHERE sc.programme_code <> v_prog AND sc.course_code = ANY (v_courses)
               AND EXISTS (SELECT 1 FROM catalogue.course_offer o JOIN catalogue.course k ON k.code = o.course_code
                            WHERE o.programme_code = sc.programme_code AND o.level >= 300 AND k.industrial_training AND k.state <> 'ENDED' AND NOT (k.code = ANY (v_courses)))
             GROUP BY sc.programme_code
        LOOP
            SELECT count(DISTINCT s.id) INTO v_n FROM people.student s
             WHERE s.programme_code = rs.pc
               AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.state IN ('PLANNED', 'CURRENT')
                            AND (EXISTS (SELECT 1 FROM registration.siwes_registration x WHERE x.student_id = s.id AND x.session = a.name)
                                 OR EXISTS (SELECT 1 FROM registration.siwes_course_entry x WHERE x.student_id = s.id AND x.session = a.name)
                                 OR EXISTS (SELECT 1 FROM finance.siwes_standing(s.id, a.name))));
            CONTINUE WHEN v_n = 0;
            v_code := 'SIWES_COURSE_SHARED_IN_USE';
            v_courses := ARRAY(SELECT x FROM unnest(v_courses) x WHERE NOT (x = ANY (rs.cs)));
            v_list := (SELECT coalesce(jsonb_agg(CASE WHEN e ->> 'code' = ANY (rs.cs) THEN e || jsonb_build_object('refusal', v_code) ELSE e END ORDER BY ord), '[]'::jsonb)
                         FROM jsonb_array_elements(v_list) WITH ORDINALITY t(e, ord));
            v_refusals := v_refusals || jsonb_build_object('code', v_code, 'course', rs.cs[1], 'courses', to_jsonb(rs.cs), 'programme', rs.pc,
                'message', rs.pc || ' has ' || array_to_string(rs.cs, ', ') || ' as its SIWES course and keeps another SIWES course, and ' || v_n
                           || ' of its students have paid or registered: set its SIWES course to the other course first, so that they are not left bound to a SIWES semester with no course');
        END LOOP;
    END IF;
    IF v_asked IS NOT NULL AND EXISTS (SELECT 1 FROM unnest(v_asked) x WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e WHERE e ->> 'code' = x)) THEN
        RAISE EXCEPTION 'SIWES_END_COURSE_NOT_OF_PROGRAMME: % is not a SIWES course of % (its desk rows and its marked structure courses at 300 Level and above are)',
            (SELECT string_agg(x, ', ') FROM unnest(v_asked) x WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e WHERE e ->> 'code' = x)), v_prog
            USING ERRCODE = '23514';
    END IF;
    -- who stands, counted before anything is written: over every planned and current session (the programme need not be on the desk for its students to stand)
    SELECT coalesce(array_agg(a.name), '{}') INTO v_fsess FROM policy.academic_session a WHERE a.state IN ('PLANNED', 'CURRENT');
    v_facts := jsonb_build_object(
        'paidOrRegistered', (SELECT count(DISTINCT s.id) FROM people.student s
                              WHERE s.programme_code = v_prog
                                AND EXISTS (SELECT 1 FROM unnest(v_fsess) f(session)
                                             WHERE EXISTS (SELECT 1 FROM registration.siwes_registration x WHERE x.student_id = s.id AND x.session = f.session)
                                                OR EXISTS (SELECT 1 FROM registration.siwes_course_entry x
                                                            JOIN registration.entry e ON e.registration_id = x.course_registration_id AND e.offering_id = x.offering_id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                                           WHERE x.student_id = s.id AND x.session = f.session)
                                                OR EXISTS (SELECT 1 FROM finance.siwes_standing(s.id, f.session)))),
        'siwesPageRegistrations', (SELECT count(DISTINCT x.student_id) FROM registration.siwes_registration x JOIN people.student st ON st.id = x.student_id AND st.programme_code = v_prog
                                    WHERE x.session = ANY (v_fsess)),
        'standingOnTheFee', (SELECT count(DISTINCT x.student_id) FROM registration.siwes_course_entry x
                               JOIN people.student sp ON sp.id = x.student_id AND sp.programme_code = v_prog
                               JOIN policy.academic_session a ON a.name = x.session AND a.state IN ('PLANNED', 'CURRENT')
                               JOIN catalogue.offering o ON o.id = x.offering_id AND o.course_code = ANY (v_courses)
                               JOIN registration.entry e ON e.registration_id = x.course_registration_id AND e.offering_id = x.offering_id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')),
        'heldUnpaid', (SELECT count(DISTINCT u.student_id) FROM unnest(v_fsess) s(session) CROSS JOIN LATERAL registration.siwes_entries_unpaid(s.session) u
                        WHERE u.course_code = ANY (v_courses) AND u.programme_code = v_prog),
        'openReferences', (SELECT count(DISTINCT r.student_id) FROM finance.payment_reference r JOIN people.student st ON st.id = r.student_id AND st.programme_code = v_prog
                            WHERE finance.is_siwes_purpose(r.purpose) AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now() AND r.session = ANY (v_fsess)));
    IF NOT coalesce(p_apply, false) THEN
        RETURN jsonb_build_object('programme', v_prog, 'name', v_name, 'apply', false, 'applied', false, 'sessions', to_jsonb(v_sessions), 'courses', v_list,
                                  'facts', v_facts, 'refusals', v_refusals,
                                  'nothing', cardinality(v_sessions) = 0 AND jsonb_array_length(v_list) = 0 AND NOT EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = v_prog));
    END IF;
    IF jsonb_array_length(v_refusals) > 0 THEN
        v_ref := v_refusals -> 0;
        RAISE EXCEPTION '%: %', v_ref ->> 'code', v_ref ->> 'message' USING ERRCODE = '23514',
            HINT = CASE v_ref ->> 'code' WHEN 'SIWES_COURSE_SHARED' THEN 'Say that it may stop being charged for those programmes too, or leave the course out of this act.'
                                         WHEN 'SIWES_COURSE_SHARED_IN_USE' THEN 'Set that programme''s SIWES course to its other SIWES course first, or leave the course out of this act.'
                                         ELSE 'Those students finish the semester first.' END;
    END IF;
    IF cardinality(v_sessions) = 0 AND cardinality(v_courses) = 0 AND NOT EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = v_prog) THEN
        RETURN jsonb_build_object('programme', v_prog, 'name', v_name, 'apply', true, 'applied', false, 'sessions', '[]'::jsonb, 'courses', v_list, 'facts', v_facts,
                                  'refusals', '[]'::jsonb, 'nothing', true);
    END IF;
    PERFORM set_config('moaum.reason', left('SIWES ended for ' || v_prog || ': ' || v_reason, 500), true);
    -- the desk's rows: the programme's own, and those that name a course that stops being one (the other programmes' only with shared_ok, checked above)
    WITH gone AS (DELETE FROM registration.siwes_course sc WHERE sc.programme_code = v_prog OR sc.course_code = ANY (v_courses) RETURNING sc.programme_code)
    SELECT array_agg(DISTINCT gone.programme_code) INTO v_touched FROM gone;
    -- the students the Academic Office included for those courses (a session behind) are included no more
    UPDATE registration.siwes_allowance al
       SET ended_at = now(), ended_by = coalesce(v_who, '00000000-0000-0000-0000-000000000000'), ended_office = coalesce(nullif(current_setting('moaum.actor_office', true), ''), 'academic'),
           end_reason = 'the course is no longer a SIWES course'
     WHERE al.course_code = ANY (v_courses) AND al.ended_at IS NULL;
    -- the courses stop being SIWES courses, and it is remembered
    UPDATE catalogue.course SET industrial_training = false, siwes_declined_at = now(), siwes_declined_by = v_who, siwes_declined_why = v_reason
     WHERE code = ANY (v_courses) AND (industrial_training OR siwes_declined_at IS NULL);
    -- the programme leaves the planned and current sessions; so does any other programme the ending left with no SIWES course (no desk row, no marked course in its structure at 300 Level or
    -- above): nobody stays held to a course that is not set; a closed session's row is history and stays
    DELETE FROM registration.siwes_programme sp USING policy.academic_session a
     WHERE a.name = sp.session AND a.state IN ('PLANNED', 'CURRENT')
       AND (sp.programme_code = v_prog
            OR ((sp.programme_code = ANY (coalesce(v_touched, '{}'::text[]))
                 OR EXISTS (SELECT 1 FROM catalogue.course_offer o WHERE o.programme_code = sp.programme_code AND o.level >= 300 AND o.course_code = ANY (v_courses)))
                AND NOT EXISTS (SELECT 1 FROM registration.siwes_course x WHERE x.programme_code = sp.programme_code)
                AND NOT EXISTS (SELECT 1 FROM catalogue.course_offer o JOIN catalogue.course k ON k.code = o.course_code
                                 WHERE o.programme_code = sp.programme_code AND o.level >= 300 AND k.industrial_training AND k.state <> 'ENDED')));
    RETURN jsonb_build_object('programme', v_prog, 'name', v_name, 'apply', true, 'applied', true, 'sessions', to_jsonb(v_sessions), 'courses', v_list,
                              'facts', v_facts, 'refusals', '[]'::jsonb, 'nothing', false);
END $v812$;
COMMENT ON FUNCTION registration.siwes_end_programme(text, text, boolean, text[], boolean) IS
  'V812: the Academic Office takes a programme out of SIWES with its SIWES courses (preview with apply false): payments, SIWES registrations, links and entries that stand are not touched; a course is remembered as declined';

COMMIT;
-- Rollback (by hand): DROP FUNCTION registration.siwes_end_programme(text, text, boolean, text[], boolean); restate catalogue.course_marks_siwes (V776), registration.siwes_mark_course
-- (V802) and registration.entry_siwes_only (V802) from their earlier text; ALTER TABLE catalogue.course DROP CONSTRAINT ck_course_siwes_declined, DROP COLUMN siwes_declined_at, siwes_declined_by, siwes_declined_why.
