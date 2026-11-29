-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V794 · a CCE student's courses are their programme's at their level, opened as they open their registration, whatever the state of the CCE session
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The user's word (29 November 2026, with the screen of a 200 Level CCE student on Course Registration, Second semester of 2024/2025): "CCE
--  Students course registration should carry the course for undergraduate for those programmes at those levels". The screen read "Registration
--  is not yet open for this semester: … opens when the Centre for Continuing Education's classes for it are set up", and no course was listed.
--
--  A CCE student is offered the Centre's classes (catalogue.offering, stream CCE) of the courses their programme carries at their level
--  (catalogue.course_offer: programme × level — registration.student_menu has always read exactly that). The list was empty because no class of the
--  stream existed, and nothing made one:
--    · the student's own registration page opens the classes of their level as it is read (V655, registration.open_student_classes), but that
--      function judged the SESSION by its undergraduate state and refused one that is CLOSED — and the CCE session is, by its rule, the undergraduate
--      session minus one: it is closed on the undergraduate calendar the moment the Centre's students can register in it. For a CCE student it
--      opened nothing, ever;
--    · the Centre's own button (catalogue.cce_open_classes) opens only the courses of programmes ACTIVE on ref.programme_route — a programme whose
--      students were merely uploaded (the part-time Philosophy students of the 2022/2023 intake) is on no route and got nothing from it;
--    · the CCE gate (registration.cce_gate) refused first, whatever the Centre's calendar said, while no class of the semester existed — so even a
--      semester the Centre had opened read "classes … are set up".
--  From V794:
--  1 · registration.student_class_candidates(student, semester): the courses a student's classes are made of — the programme's courses at the
--      student's level (every curriculum while curricula are open, V590) and the student's carry-overs, taught in the semester. One reading, for the
--      opener, the gate and the Centre's button, as V655 read it.
--  2 · registration.cce_session_ok(session): a session the Centre registers in — on the calendar, not cancelled or merged, the CCE route's session or
--      the one after it (the rule of catalogue.cce_class_session), whatever its undergraduate state.
--  3 · registration.cce_calendar_gate(session, semester): V380's gate WITHOUT its first test — the Directorate of ICT's CCE window, then the Centre's
--      calendar (policy.route_semester): the one thing that says WHEN a CCE student may register. registration.cce_gate now ends in it.
--  4 · registration.cce_classes_may_open(student, session, semester): whether classes can open for a student — the Centre's session, on the register, a course of
--      their programme at their level (or a carry-over) taught in the semester; what the gate asks.
--  5 · registration.open_student_classes: for a CCE student the session is judged by registration.cce_session_ok and the semester by the Centre's
--      calendar and ICT's window — the classes of the student's level open as the registration page is read once the Centre has opened the semester
--      (never before, never in another session, never on the undergraduate state); every other student is judged as V655 judged them.
--  6 · registration.cce_gate: "the Centre's classes … are set up" is said only where no class of the semester exists AND none can open for the
--      student (no course of their programme at their level runs in the semester, the session is not the Centre's, the student is not on the
--      register); a student whose courses can open is told what the calendar says — not yet open, closed, the window closed — which is the
--      truth and what the Centre can do something about.
--  7 · catalogue.cce_open_classes: the Centre's button also opens the courses of the programmes and levels its students are on (not only
--      the programmes ACTIVE on the route), so the desk and the student's page agree.
--  Nothing else changes: the stream guard, the calendar, the window, the unit load, the fees, the approvals, the Summer and SIWES doors, the
--  classes of the full-time and postgraduate streams. The opener and the button are patched in place from their live text, each fragment exactly
--  once (a fragment already replaced is left); the gate is restated whole, after its V380 text has been found as it was.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V794: a CCE student''s courses are their programme''s at their level', true);

-- ── 1 · the courses a student's classes are made of ──
CREATE OR REPLACE FUNCTION registration.student_class_candidates(p_student uuid, p_semester integer)
RETURNS TABLE(code text) LANGUAGE sql STABLE AS $fn$
    WITH s AS (SELECT * FROM people.student WHERE id = p_student),
    cand AS (
        SELECT co.course_code AS code
          FROM s JOIN catalogue.course_offer co ON co.programme_code = s.programme_code AND co.level = s.current_level
                                               AND (registration.curriculum_open() OR co.track IS NULL OR s.curriculum_track IS NULL OR co.track = s.curriculum_track)
        UNION
        SELECT cv.course_code FROM registration.carryovers(p_student) cv)
    SELECT DISTINCT c.code
      FROM cand JOIN catalogue.course c ON c.code = cand.code
     WHERE c.state <> 'ENDED' AND c.code NOT LIKE 'DMO %'
       AND catalogue.runs_in(c.semester, c.both_semesters, p_semester)
$fn$;
COMMENT ON FUNCTION registration.student_class_candidates(uuid, integer) IS
  'V794: the courses a student''s classes are made of in a semester — the programme''s courses at the student''s level (every curriculum while curricula are open, V590) and the student''s carry-overs, not ended, not demonstration courses, taught in the semester; the reading registration.open_student_classes (V655), the CCE gate and the Centre''s Open classes share.';

-- ── 2 · a session the Centre registers in ──
CREATE OR REPLACE FUNCTION registration.cce_session_ok(p_session text)
RETURNS boolean LANGUAGE sql STABLE AS $fn$
    SELECT coalesce(EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = p_session AND a.state <> 'CANCELLED' AND a.merged_into IS NULL)
                    AND p_session IN (policy.route_session('CCE'), policy.session_after(policy.route_session('CCE'), 1)), false)
$fn$;
COMMENT ON FUNCTION registration.cce_session_ok(text) IS
  'V794: whether the Centre for Continuing Education registers its students in the session — on the calendar, not cancelled or merged, and the CCE route''s session or the one after it (as catalogue.cce_class_session), whatever its undergraduate state: the CCE session is the undergraduate session minus one, so it is closed on the undergraduate calendar while the Centre''s students register in it.';

-- ── 3 · when a CCE student may register: the window, then the Centre's calendar (V380's gate without its first test) ──
CREATE OR REPLACE FUNCTION registration.cce_calendar_gate(p_session text, p_semester integer)
RETURNS text LANGUAGE sql STABLE AS $fn$
    WITH rs AS (SELECT * FROM policy.route_semester WHERE route = 'CCE' AND session = p_session AND number = p_semester),
         w AS (SELECT CASE p_semester WHEN 1 THEN 'first' WHEN 2 THEN 'second' ELSE 'third' END AS ord)
    SELECT CASE
             WHEN pw.configured AND pw.state = 'CLOSED' THEN 'CCE course registration is currently closed for ' || p_session || ' ' || w.ord || ' semester.' || coalesce(' ' || pw.reason, '')
             WHEN pw.configured AND pw.state = 'SCHEDULED' THEN 'CCE course registration for ' || p_session || ' ' || w.ord || ' semester opens on ' || to_char(pw.opens_at AT TIME ZONE 'Africa/Lagos', 'FMDD FMMonth YYYY HH24:MI') || '.'
             WHEN pw.configured AND pw.state = 'EXPIRED' THEN 'CCE course registration for ' || p_session || ' ' || w.ord || ' semester closed on ' || to_char(coalesce(pw.late_until, pw.closes_at) AT TIME ZONE 'Africa/Lagos', 'FMDD FMMonth YYYY HH24:MI') || '.'
             WHEN pw.configured AND pw.state = 'OPEN' THEN NULL
             WHEN rs.id IS NULL THEN 'The Centre for Continuing Education has not yet opened the ' || w.ord || ' semester of ' || p_session || ' for registration.'
             WHEN rs.state = 'CLOSED' THEN 'The CCE ' || w.ord || ' semester of ' || p_session || ' is closed for registration.'
             WHEN rs.state = 'NOT_YET_OPEN' THEN 'The CCE ' || w.ord || ' semester of ' || p_session || ' is not yet open for registration'
                  || coalesce('; registration opens on ' || to_char(rs.registration_opens, 'FMDD FMMonth YYYY'), '') || '.'
             WHEN rs.registration_opens IS NOT NULL AND current_date < rs.registration_opens
                  THEN 'CCE course registration for the ' || w.ord || ' semester of ' || p_session || ' opens on ' || to_char(rs.registration_opens, 'FMDD FMMonth YYYY') || '.'
             WHEN coalesce(rs.late_registration_closes, rs.registration_closes) IS NOT NULL AND current_date > coalesce(rs.late_registration_closes, rs.registration_closes)
                  THEN 'CCE course registration for the ' || w.ord || ' semester of ' || p_session || ' closed on ' || to_char(coalesce(rs.late_registration_closes, rs.registration_closes), 'FMDD FMMonth YYYY') || '.'
             ELSE NULL END
      FROM w LEFT JOIN rs ON true LEFT JOIN LATERAL (SELECT * FROM policy.window_state('CCE_COURSE_REGISTRATION', p_session, p_semester)) pw ON true
$fn$;
COMMENT ON FUNCTION registration.cce_calendar_gate(text, integer) IS
  'V794: why CCE students may not register the semester now, or null when it is open — the Directorate of ICT''s CCE registration window when it has set one, else the Centre''s calendar (policy.route_semester); V380''s gate without its first test (the Centre''s classes set up). registration.cce_gate ends in it, and registration.open_student_classes opens a CCE student''s classes only while it is null.';

-- ── 4 · whether a CCE student's classes can open ──
CREATE OR REPLACE FUNCTION registration.cce_classes_may_open(p_student uuid, p_session text, p_semester integer)
RETURNS boolean LANGUAGE sql STABLE AS $fn$
    SELECT registration.cce_session_ok(p_session)
           AND p_semester IN (1, 2, 3)
           AND EXISTS (SELECT 1 FROM people.student s WHERE s.id = p_student AND s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION'))
           AND EXISTS (SELECT 1 FROM registration.student_class_candidates(p_student, p_semester))
$fn$;
COMMENT ON FUNCTION registration.cce_classes_may_open(uuid, text, integer) IS
  'V794: whether classes can open for a CCE student in the semester — the session is the Centre''s (registration.cce_session_ok), the student is on the register, and a course of their programme at their level (or a carry-over) runs in the semester. The gate says "classes … are set up" only when this is false and no class exists.';

-- ── 5 · the student's classes opened as their registration is read: a CCE student by the Centre's calendar ──
DO $v794_open$
DECLARE d text := replace(pg_get_functiondef('registration.open_student_classes(uuid,text,integer)'::regprocedure), E'\r', '');
        c1 int; c2 int; ch boolean := false;
        a1 text := $a$    IF NOT EXISTS (SELECT 1 FROM policy.academic_session a
                    WHERE a.name = p_session AND a.state NOT IN ('CLOSED', 'ARCHIVED', 'CANCELLED') AND a.merged_into IS NULL) THEN
        RETURN 0;
    END IF;
    v_stream := people.student_stream(p_student);$a$;
        b1 text := $b$    v_stream := people.student_stream(p_student);
    IF v_stream = 'CCE' THEN
        -- V794: the Centre's student is judged by the Centre's session (the CCE session is closed on the undergraduate calendar by its own rule)
        -- and its calendar and window; the classes of the student's level open as the registration is read, once the semester is open
        IF NOT registration.cce_session_ok(p_session) OR registration.cce_calendar_gate(p_session, p_semester) IS NOT NULL THEN
            RETURN 0;
        END IF;
    ELSIF NOT EXISTS (SELECT 1 FROM policy.academic_session a
                       WHERE a.name = p_session AND a.state NOT IN ('CLOSED', 'ARCHIVED', 'CANCELLED') AND a.merged_into IS NULL) THEN
        RETURN 0;
    END IF;$b$;
        a2 text := $a$        WITH cand AS (
            SELECT co.course_code AS code FROM catalogue.course_offer co
             WHERE co.programme_code = s.programme_code AND co.level = s.current_level
               AND (registration.curriculum_open() OR co.track IS NULL OR s.curriculum_track IS NULL OR co.track = s.curriculum_track)
            UNION
            SELECT cv.course_code FROM registration.carryovers(p_student) cv)
        SELECT c.code
          FROM cand JOIN catalogue.course c ON c.code = cand.code
         WHERE c.state <> 'ENDED' AND c.code NOT LIKE 'DMO %'
           AND catalogue.runs_in(c.semester, c.both_semesters, p_semester)
           AND NOT EXISTS (SELECT 1 FROM catalogue.offering o$a$;
        b2 text := $b$        SELECT c.code
          FROM registration.student_class_candidates(p_student, p_semester) c   -- V794: the reading the gate and the Centre's button share
         WHERE NOT EXISTS (SELECT 1 FROM catalogue.offering o$b$;
BEGIN
    IF position('V794' in d) > 0 THEN NULL;   -- already made
    ELSE
        c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
        c2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
        IF c1 = 1 AND c2 = 1 THEN d := replace(replace(d, a1, b1), a2, b2); ch := true;
        ELSE RAISE EXCEPTION 'V794: registration.open_student_classes(uuid,text,integer) is not as it was read (the session test: the anchor is there % times; the candidate list: % times)', c1, c2; END IF;
    END IF;
    IF ch THEN EXECUTE d; END IF;
END $v794_open$;
COMMENT ON FUNCTION registration.open_student_classes(uuid, text, integer) IS
  'V655, V794: as a student''s registration is read, the classes of their level''s courses (every curriculum while curricula are open) and of their carry-overs, taught in the semester, opened where the session has none yet — a course is never tied to a session, and the recommended list holds every course of the level whenever it was bound. Opens for a student who registers: for a full-time or postgraduate student, in a session not closed, cancelled or merged; for a CCE student, in the Centre''s session (the CCE route''s or the next, whatever its undergraduate state) and only while the Centre''s calendar and the ICT window have the semester open. Returns how many opened.';

-- ── 6 · the gate: "classes set up" only where none exists and none can open; otherwise the Centre's calendar and window ──
DO $v794_gate$
DECLARE d text := replace(pg_get_functiondef('registration.cce_gate(uuid,text,integer)'::regprocedure), E'\r', '');
        c1 int; c2 int;
        a1 text := $a$             WHEN NOT EXISTS (SELECT 1 FROM catalogue.offering o WHERE o.session = p_session AND o.semester = p_semester AND o.stream = 'CCE')
                  THEN 'Course registration for the ' || w.ord || ' semester of ' || p_session || ' opens when the Centre for Continuing Education''s classes for it are set up.'$a$;
BEGIN
    IF position('V794' in d) > 0 THEN RETURN;   -- already made
    END IF;
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    c2 := (length(d) - length(replace(d, $a$             WHEN pw.configured AND pw.state = 'CLOSED' THEN 'CCE course registration is currently closed for '$a$, ''))) / length($a$             WHEN pw.configured AND pw.state = 'CLOSED' THEN 'CCE course registration is currently closed for '$a$);
    IF c1 <> 1 OR c2 <> 1 THEN
        RAISE EXCEPTION 'V794: registration.cce_gate(uuid,text,integer) is not as it was read (the classes test: the anchor is there % times; the window test: % times)', c1, c2;
    END IF;
    CREATE OR REPLACE FUNCTION registration.cce_gate(p_student uuid, p_session text, p_semester integer)
    RETURNS text LANGUAGE sql STABLE AS $fn$
        -- V794: "the Centre's classes are set up" only where no class of the semester exists and none can open for the student; every other
        -- word is the Directorate of ICT's window and the Centre's calendar (registration.cce_calendar_gate), as V380 said them
        SELECT CASE
                 WHEN NOT EXISTS (SELECT 1 FROM catalogue.offering o WHERE o.session = p_session AND o.semester = p_semester AND o.stream = 'CCE')
                      AND NOT registration.cce_classes_may_open(p_student, p_session, p_semester)
                      THEN 'Course registration for the ' || w.ord || ' semester of ' || p_session || ' opens when the Centre for Continuing Education''s classes for it are set up.'
                 ELSE registration.cce_calendar_gate(p_session, p_semester) END
          FROM (SELECT CASE p_semester WHEN 1 THEN 'first' WHEN 2 THEN 'second' ELSE 'third' END AS ord) w
    $fn$;
END $v794_gate$;
COMMENT ON FUNCTION registration.cce_gate(uuid, text, integer) IS
  'V380, V794: the CCE student''s door to course registration — "the Centre''s classes … are set up" only where no class of the semester exists and none can open for the student (no course of their programme at their level runs in the semester, the session is not the Centre''s, the student is not on the register); otherwise the Directorate of ICT''s CCE registration window (when it has set one), else the CCE calendar (registration.cce_calendar_gate).';

-- ── 7 · the Centre's button opens the programmes and levels its students are on, not only the programmes active on the route ──
DO $v794_button$
DECLARE d text := replace(pg_get_functiondef('catalogue.cce_open_classes(text,integer)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$           AND catalogue.runs_in(c.semester, c.both_semesters, p_semester) AND c.state <> 'ENDED' AND c.code NOT LIKE 'DMO %')
    INSERT INTO catalogue.offering (id, course_code, session, semester, stream)$a$;
        b0 text := $b$           AND catalogue.runs_in(c.semester, c.both_semesters, p_semester) AND c.state <> 'ENDED' AND c.code NOT LIKE 'DMO %'
        UNION
        -- V794: and what the Centre's students are on — each one's programme at their level (not only the programmes active on the route)
        SELECT DISTINCT cand.code
          FROM people.student st
          CROSS JOIN LATERAL registration.student_class_candidates(st.id, p_semester) cand
         WHERE st.entry_mode = 'CCE' AND st.status IN ('ADMITTED', 'ACTIVE', 'PROBATION'))
    INSERT INTO catalogue.offering (id, course_code, session, semester, stream)$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('V794' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V794: catalogue.cce_open_classes(text,integer) is not as it was read (the carry-over leg: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v794_button$;
COMMENT ON FUNCTION catalogue.cce_open_classes(text, integer) IS
  'V380, V386, V590, V794: every class the semester needs, opened at once — each course a programme active on the CCE route offers in the semester, each course of the programme and level a CCE student is on (V794: whether or not the programme is on the route), and each carry-over a CCE student owes; one already open stays. The student''s own page opens the classes of their level by itself once the Centre has opened the semester (registration.open_student_classes).';

COMMIT;

-- Rollback (by hand): registration.open_student_classes, registration.cce_gate and catalogue.cce_open_classes back to the texts of V655, V380 and V590
-- (their V794 fragments are marked V794); then DROP FUNCTION registration.cce_classes_may_open(uuid, text, integer), registration.cce_calendar_gate(text, integer),
-- registration.cce_session_ok(text), registration.student_class_candidates(uuid, integer).
