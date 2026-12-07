-- V805 · The GST fee reaches CCE students, and a GST fee rule may name CCE.
--
-- The owner's word of 7 December 2026, "GST PAYMENT SHOULD INCLUDE CCE PROGRAMME TOO", with a screenshot of the Bursar's GST fee rule
-- (State the GST fee for 2024/2025; entry mode: All entrants, UTME, Direct Entry, Transfer, JUPEB, Sandwich — no CCE).
--
-- V380 had left the Centre for Continuing Education's students out of the GST/EPS fee on purpose ("the Bursary states any such charge as
-- a CCE line"): finance.gst_eps_rows, gst_payable_courses, gst_carry_payable and gst_population skipped entry mode CCE, the engine read
-- only the full-time classes, and finance.gst_fee could not name CCE. From V805 a CCE student owes, pays and is held for the GST fee
-- exactly as a full-time student is:
--   · the GST/EPS courses of the student's programme at their level, their GST/EPS carry-overs and the GST/EPS courses they register count
--     as they count for every undergraduate in good standing (spillover, passed courses, the menu's courses as before);
--   · a course is "offered" to a CCE student when the session runs it as a class of the Centre (stream CCE) — the classes a CCE student is
--     registered on — and to a full-time student, as before, when it runs as a full-time class;
--   · a CCE student stands in the Centre's session (policy.route_session('CCE'), one behind the University's by default) — or in the later
--     session they entered in, as the portal stands them (StudentPortalService.sessionOf) — so their GST fee is the one of that session,
--     read at their level on the record; any other session is read at the level of the student's registration there, as a past session is
--     read for everyone, and in a session after their own they have not registered in (the Centre may open its classes a session ahead,
--     the University's own) they owe nothing, not even a carry-over; the 400 Level exception of V645 (registration.gst_history_only) reads
--     the level the same way;
--   · the fee is the most specific live rule of the session, as for everyone: the general rule (Every undergraduate) prices a CCE student
--     until the Bursar states a rule for entry mode CCE, which now may be stated and reaches no full-time student (a general rule stated for
--     the Centre's session also prices the full-time students who owe GST in that session, as it always did; a level, faculty or programme
--     rule outranks an entry-mode rule, as for every entry mode);
--   · the registration gate, the GST & EPS page, the reference, the permit, the CBT and the GST/EPS desk all read the engine, so they follow.
-- No payment is moved and no entry is taken off: a CCE student's registration already approved stands; one still submitted is approved as
-- it stands where the Head approves, and under automatic approval is kept for review, when judged again, until the fee is paid, as a
-- full-time student's; an unpaid GST/EPS course on a registration is owed and listed as registered and not paid, as a full-time student's
-- is; a draft is gated again whenever it is saved or submitted, as everyone's. The desk's kept population is marked out of date so its next read counts the CCE students.

-- ── 1 · a GST fee rule may name CCE ────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE finance.gst_fee DROP CONSTRAINT IF EXISTS gst_fee_entry_mode_check;
ALTER TABLE finance.gst_fee ADD CONSTRAINT gst_fee_entry_mode_check
    CHECK (entry_mode IS NULL OR entry_mode IN ('UTME', 'DIRECT_ENTRY', 'TRANSFER', 'JUPEB', 'SANDWICH', 'CCE'));
COMMENT ON TABLE finance.gst_fee IS
  'The GST fee per session (V314), stated by the Bursar: a general rule, or one scoped to a level, an entry mode (UTME, Direct Entry, Transfer, JUPEB, Sandwich or, from V805, CCE), a faculty or a programme; the most specific live rule prices a student, a CCE student included (V805: the general rule until one names CCE). A new statement supersedes the old; a payment already confirmed keeps its own amount.';

DO $v805_state$
DECLARE d text := replace(pg_get_functiondef('finance.state_gst_fee(text,numeric,integer,text,text,text,date,text,uuid,text)'::regprocedure), E'\r', '');
        a1 text := $a$v_mode NOT IN ('UTME', 'DIRECT_ENTRY', 'TRANSFER', 'JUPEB', 'SANDWICH') THEN$a$;
        b1 text := $b$v_mode NOT IN ('UTME', 'DIRECT_ENTRY', 'TRANSFER', 'JUPEB', 'SANDWICH', 'CCE') THEN$b$;
        c1 int;
BEGIN
    IF position($m$'SANDWICH', 'CCE') THEN$m$ in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V805: finance.state_gst_fee is not as it was read (the entry-mode anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v805_state$;

-- ── 2 · the engine: CCE students too, each judged on the classes of their own stream, in their own session ─────────────────────────
DO $v805_rows$
DECLARE d text := replace(pg_get_functiondef('finance.gst_eps_rows(text,uuid)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
$a1$    WITH cur AS (SELECT coalesce(max(name), '') AS name FROM policy.academic_session WHERE state = 'CURRENT'),
$a1$,
$a2$        SELECT s.id, s.programme_code, s.curriculum_track, s.curriculum_version,
               CASE WHEN p_session >= coalesce(ss.session, cur.name) THEN s.current_level$a2$,
$a3$          CROSS JOIN cur
          LEFT JOIN people.study_session ss ON ss.student_id = s.id   -- V733$a3$,
$a4$         WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION')
           AND s.entry_mode IS DISTINCT FROM 'CCE'),   -- V380: the GST/EPS fee is the full-time students'; the Bursary states CCE fees as CCE lines$a4$,
$a5$WHERE p_session >= coalesce(people.own_session(b.id), cur.name) AND$a5$,
$a6$    offered AS (SELECT o.course_code, array_agg(o.semester ORDER BY o.semester) AS semesters, (array_agg(o.id ORDER BY o.semester))[1] AS offering_id
                  FROM catalogue.offering o JOIN gc ON gc.code = o.course_code
                 WHERE o.session = p_session AND o.stream = 'REGULAR'
                 GROUP BY o.course_code),$a6$,
$a7$      JOIN gc ON gc.code = o.course_code
      LEFT JOIN offered off ON off.course_code = o.course_code
$a7$,
$a8$               WHERE f.failed AND f.session < p_session
$a8$];
        b text[] := ARRAY[
$b1$    WITH cur AS (SELECT coalesce(max(name), '') AS name FROM policy.academic_session WHERE state = 'CURRENT'),
    -- V805: the Centre's session (policy.route_session), read once
    cce AS MATERIALIZED (SELECT policy.route_session('CCE') AS name),
$b1$,
$b2$        SELECT s.id, s.programme_code, s.curriculum_track, s.curriculum_version,
               -- V805: a CCE student takes the Centre's classes; a full-time student as before
               CASE WHEN s.entry_mode = 'CCE' THEN 'CCE' ELSE 'REGULAR' END AS stream,
               os.own AS own_session,
               -- V805: a CCE student owes nothing in a session after their own they have not registered in (the Centre may open its
               --       classes a session ahead: the University's own), not even a carry-over
               (s.entry_mode = 'CCE' AND p_session > os.own
                AND NOT EXISTS (SELECT 1 FROM registration.course_registration cr WHERE cr.student_id = s.id AND cr.session = p_session)) AS unbound,
               -- V805: and is read at their level in their own session alone, any other at the level of their registration there
               CASE WHEN p_session >= os.own AND (s.entry_mode IS DISTINCT FROM 'CCE' OR p_session = os.own) THEN s.current_level$b2$,
$b3$          CROSS JOIN cur CROSS JOIN cce
          LEFT JOIN people.study_session ss ON ss.student_id = s.id   -- V733
          -- V805: the session the student stands in — a CCE student the Centre's, or the later one they entered in, as the portal stands
          --       them (StudentPortalService.sessionOf); everyone else their own (V733) or the University's, as before
          CROSS JOIN LATERAL (SELECT CASE WHEN s.entry_mode = 'CCE' THEN coalesce(greatest(cce.name, s.entry_session), cur.name)
                                          ELSE coalesce(ss.session, cur.name) END AS own) os$b3$,
$b4$         WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION')),   -- V805: CCE students too (V380 had left them out)$b4$,
$b5$WHERE p_session >= b.own_session AND$b5$,
$b6$    -- V805: on each stream a student is registered on: the full-time classes, and the Centre's for a CCE student
    offered AS (SELECT o.course_code, o.stream, array_agg(o.semester ORDER BY o.semester) AS semesters, (array_agg(o.id ORDER BY o.semester))[1] AS offering_id
                  FROM catalogue.offering o JOIN gc ON gc.code = o.course_code
                 WHERE o.session = p_session AND o.stream IN ('REGULAR', 'CCE')
                 GROUP BY o.course_code, o.stream),$b6$,
$b7$      JOIN gc ON gc.code = o.course_code
      JOIN base bs ON bs.id = o.student_id
      LEFT JOIN offered off ON off.course_code = o.course_code AND off.stream = bs.stream   -- V805: a class of the student's own stream
$b7$,
$b8$               WHERE f.failed AND f.session < p_session AND NOT b.unbound   -- V805: none in a session a CCE student is not bound to
$b8$];
        n int;
BEGIN
    IF position('-- V805: the Centre''s session (policy.route_session), read once' in d) > 0 THEN RETURN; END IF;   -- already made
    FOR i IN 1 .. array_length(a, 1) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V805: finance.gst_eps_rows is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v805_rows$;
COMMENT ON FUNCTION finance.gst_eps_rows(text, uuid) IS
  'V366 and after; V767: the GST/EPS courses each student owes in a session (the register, or one student) — one student read by their own keys (their registrations, their latest scores), never through the register; V805: CCE students too, a course offered to them when it runs as a class of the Centre in the session, their own session the Centre''s (or a later one they entered in), read at their level there alone and owing nothing in a later session they have not registered in';

-- the 400 Level exception (V645) reads the session's level as the engine now does: a CCE student in the Centre's session at their level
DO $v805_history$
DECLARE d text := replace(pg_get_functiondef('registration.gst_history_only(uuid,text)'::regprocedure), E'\r', '');
        a1 text := $a$    WITH lv AS (SELECT CASE WHEN p_session >= coalesce(people.own_session(s.id), (SELECT max(name) FROM policy.academic_session WHERE state = 'CURRENT'), '')
                            THEN s.current_level
                            ELSE (SELECT max(cr.level) FROM registration.course_registration cr WHERE cr.student_id = s.id AND cr.session = p_session) END AS level
                  FROM people.student s WHERE s.id = p_student),$a$;
        b1 text := $b$    -- V805: the session the student stands in as the engine reads it (a CCE student: the Centre's, or the later one they entered in),
    --       a CCE student at their level there alone
    WITH lv AS (SELECT CASE WHEN p_session >= o.own AND (s.entry_mode IS DISTINCT FROM 'CCE' OR p_session = o.own)
                            THEN s.current_level
                            ELSE (SELECT max(cr.level) FROM registration.course_registration cr WHERE cr.student_id = s.id AND cr.session = p_session) END AS level
                  FROM people.student s
                  CROSS JOIN LATERAL (SELECT CASE WHEN s.entry_mode = 'CCE'
                                                  THEN coalesce(greatest(policy.route_session('CCE'), s.entry_session),
                                                                (SELECT max(name) FROM policy.academic_session WHERE state = 'CURRENT'), '')
                                                  ELSE coalesce(people.own_session(s.id), (SELECT max(name) FROM policy.academic_session WHERE state = 'CURRENT'), '') END AS own) o
                 WHERE s.id = p_student),$b$;
        c1 int;
BEGIN
    IF position('-- V805: the session the student stands in as the engine reads it' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V805: registration.gst_history_only is not as it was read (the level anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v805_history$;

-- ── 3 · the payment door: a CCE student shown a GST/EPS course, or who may add one as a carry-over, pays as everyone does ──────────────
DO $v805_payable$
DECLARE d text;
        f regprocedure;
        a1 text := $a$st.status IN ('ADMITTED', 'ACTIVE', 'PROBATION') AND st.entry_mode IS DISTINCT FROM 'CCE'),$a$;
        b1 text := $b$st.status IN ('ADMITTED', 'ACTIVE', 'PROBATION')),   -- V805: a CCE student too$b$;
        n int;
BEGIN
    FOREACH f IN ARRAY ARRAY['finance.gst_payable_courses(uuid,text)'::regprocedure, 'finance.gst_carry_payable(uuid,text)'::regprocedure] LOOP
        d := replace(pg_get_functiondef(f), E'\r', '');
        CONTINUE WHEN position('-- V805: a CCE student too' in d) > 0;   -- already made
        n := (length(d) - length(replace(d, a1, ''))) / length(a1);
        IF n <> 1 THEN RAISE EXCEPTION 'V805: % is not as it was read (the CCE anchor is there % times)', f, n; END IF;
        EXECUTE replace(d, a1, b1);
    END LOOP;
END $v805_payable$;
COMMENT ON FUNCTION finance.gst_payable_courses(uuid, text) IS
  'V643, V711: the GST/EPS courses the registration page shows a student in a session — the programme''s at their level, offered in the session in the student''s stream, not already passed; an undergraduate in good standing (V805: a CCE student too, on the Centre''s classes), never a spillover registration (who adds such a course as a carry-over: finance.gst_carry_payable). The GST fee is paid for them and they are held until it is.';

-- ── 4 · the GST/EPS desk counts the CCE students, priced by the rule that names them ───────────────────────────────────────────────
DO $v805_population$
DECLARE d text := replace(pg_get_functiondef('finance.gst_population(text,integer)'::regprocedure), E'\r', '');
        a1 text := $a$         WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION') AND s.entry_mode IS DISTINCT FROM 'CCE'),   -- V380$a$;
        b1 text := $b$         WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION')),   -- V805: CCE students too (V380 had left them out)$b$;
        a2 text := $a$                 WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION') AND s.entry_mode IS DISTINCT FROM 'CCE') k$a$;
        b2 text := $b$                 WHERE s.status IN ('ADMITTED', 'ACTIVE', 'PROBATION')) k   -- V805: and CCE$b$;
        n1 int; n2 int;
BEGIN
    IF position('-- V805: CCE students too' in d) > 0 THEN RETURN; END IF;   -- already made
    n1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    n2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
    IF n1 <> 1 OR n2 <> 1 THEN RAISE EXCEPTION 'V805: finance.gst_population is not as it was read (the CCE anchors are there % and % times)', n1, n2; END IF;
    EXECUTE replace(replace(d, a1, b1), a2, b2);
END $v805_population$;
COMMENT ON FUNCTION finance.gst_population(text, integer) IS
  'One row per undergraduate in good standing for a session (V314; V323; V366: required from finance.gst_eps_rows; V367: payments net of refunds, review until the Bursary decides; V805: CCE students too): the GST fee owed or not, each office''s requirement with its reason code, carryover, completed, the courses owed, the fee, what was paid and from which portal, the registrations, review.';

-- the desk's kept population was worked out without the CCE students: its next read works it out again
UPDATE finance.gst_population_state SET invalid = true, invalidated_at = clock_timestamp() WHERE NOT invalid;
