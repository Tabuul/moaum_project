-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V797 · an elective registered before, whose result is not published yet, is selectable in the Summer like every other course
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word (6 December 2026, with the phone screenshot of a 400 Level student's Summer Semester page, the Available electives
--  table, two of its rows reading "You registered it before and its result is not published yet" in place of the ELECTIVE pill): "remove this
--  'you registered it before and its result is not published yet' for all the summer semester registration".
--
--  The words are the reason ELECTIVE_RESULT_AWAITED (V793). V787 (27 November 2026: "remove result awaited policy from summer registration so
--  student pick any course and register, no restriction for summer registration") took the awaited restriction off every course of the pool;
--  V793, two days later, brought one back for the electives alone — an elective registered earlier (in any session, semester or Summer, or this
--  session's First or Second Semester) with no published result at or after the registration, or a held one (INCOMPLETE, WITHHELD, MALPRACTICE),
--  was refused as "taken again on top of itself". Nothing else in the Summer refuses a course because its result is awaited: not the selection,
--  the reference, the payment, the registration of the paid course, the retry or the Academic Office's desk — and no registration-engine trigger
--  reads results. From V797 the elective is a course like any other:
--  1 · registration.summer_selectable no longer answers ELECTIVE_RESULT_AWAITED (the leg of its reason chain is taken off);
--  2 · registration.summer_elective_pool no longer reads the registration history (its res, held and held_all readings go, and with them the
--      first reason of its blocked column): what blocks an elective is its twin code already held in this Summer (ELECTIVE_TWIN_HELD) and an
--      enforced prerequisite (ELECTIVE_PREREQUISITE), which the awaited reason used to hide where both held.
--  The evidence word "Result awaited" (RESULT_AWAITED) stays on every row, as V787 left it: it is what the Academic Office reads, and a result that
--  publishes later still takes the selection back (an unpaid one) or flags it for the Office (a paid one, PASSED_ON_RECORD). An elective stays
--  confirmed by the pool at selection (V793); the examination gate, the fee, the credit-unit cap and the twin rule are as they were. A pass
--  already on record still refuses it (PASSED); a course held under an INCOMPLETE, WITHHELD or MALPRACTICE outcome is now selectable too, as a
--  compulsory course is.
--  Restated from their live text by presence-checked anchors (each fragment exactly once; a function already restated is left).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V797: an elective whose result is awaited is selectable in the Summer', true);

-- ── 1 · the pool's reason chain ──
DO $v797_sel$
DECLARE d text := replace(pg_get_functiondef('registration.summer_selectable(uuid,text)'::regprocedure), E'\r', '');
        a0 text := $a$
                    WHEN x.src = 'ELECTIVE' AND x.ev = 'RESULT_AWAITED' THEN 'ELECTIVE_RESULT_AWAITED'$a$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('ELECTIVE_RESULT_AWAITED' in d) = 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, '');
    ELSE RAISE EXCEPTION 'V797: registration.summer_selectable(uuid,text) is not as it was read (the awaited leg: the anchor is there % times)', c; END IF;
END $v797_sel$;

-- ── 2 · the elective pool's reading of the registration history ──
DO $v797_pool$
DECLARE d text := replace(pg_get_functiondef('registration.summer_elective_pool(uuid,text)'::regprocedure), E'\r', '');
        a0 text := $a$r.code NOT IN (SELECT o.code FROM own o)),
    -- the courses of the registration history that are not settled: registered (approved) in an earlier semester, session or Summer, or in any semester of this session
    -- (an entry on the Summer's own registration with no charge, put there by ICT Support, too), with no published result at or after that registration, or one
    -- held. They are neither owed nor passed, so they are not taken again on top of themselves: the ordinary registration's rule (REG_RESULT_AWAITED), and a missing
    -- result is never read as a failure. A course with a published result at or after the registration, a failure too, is not held.
    res AS (SELECT x.course_code AS code, x.session, x.semester FROM assessment.student_results(p_student) x WHERE x.published AND x.outcome IN ('GRADED', 'ABSENT')),
    held AS (
        SELECT DISTINCT o.course_code AS code
          FROM registration.course_registration r
          JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
          JOIN catalogue.offering o ON o.id = e.offering_id
         WHERE r.student_id = p_student AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED')
           AND r.session <= p_session
           AND NOT EXISTS (SELECT 1 FROM res WHERE res.code = o.course_code AND (res.session, res.semester) >= (r.session, r.semester))),
    held_all AS (
        SELECT h.code FROM held h
        UNION SELECT CASE WHEN t.bsu_code = h.code THEN t.moau_code ELSE t.bsu_code END
                FROM held h JOIN catalogue.course_twin t ON t.unlinked_at IS NULL AND h.code IN (t.bsu_code, t.moau_code))
    SELECT DISTINCT ON (c.code) c.code, c.lv, c.origin,
           CASE WHEN c.code IN (SELECT ha.code FROM held_all ha) THEN 'ELECTIVE_RESULT_AWAITED'
                -- the same course under its twin code is already held in this Summer
                WHEN EXISTS (SELECT 1 FROM catalogue.course_twin t$a$;
        b0 text := $b$r.code NOT IN (SELECT o.code FROM own o))
    SELECT DISTINCT ON (c.code) c.code, c.lv, c.origin,
           -- a course registered earlier whose result is not published is NOT held back (V797): the Summer lets a student pick any course, as V787 made it for the
           -- compulsory courses; only the twin code held in this Summer and an enforced prerequisite remain
           CASE WHEN EXISTS (SELECT 1 FROM catalogue.course_twin t$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('held_all' in d) = 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V797: registration.summer_elective_pool(uuid,text) is not as it was read (the registration history: the anchor is there % times)', c; END IF;
END $v797_pool$;

COMMENT ON FUNCTION registration.summer_selectable(uuid, text) IS
  'V779, V787, V793, V797: the courses a student may select for the Summer of a session, each with the evidence the results give, the units the programme gives it, the course as it was taken (V771), the selection and its verification, selectable or why not (COURSE_UNKNOWN, COURSE_ENDED, ALREADY_REGISTERED, ALREADY_SELECTED, DECIDED_NOT_OUTSTANDING, DECIDED_REJECTED, SIWES_OWN_PAGE, PASSED, and ELECTIVE_TWIN_HELD (an elective, or the twin code of one held) and ELECTIVE_PREREQUISITE) and the fee. The pool is the programme''s structure up to its final level (never bounded by the level on record), the courses detected as owed, the courses the Academic Office named and, since V793, the electives the programme offers and the Academic Office allows (source ELECTIVE, basis ELECTIVE). A missing result is never a pass and never proof of nothing owed. A course whose result of this session is awaited is selectable, an elective too (V787, V797); its evidence reads Result awaited.';
COMMENT ON FUNCTION registration.summer_elective_pool(uuid, text) IS
  'V793, V797: the electives a student may consider for a Summer — the programme''s own Elective offers (entry level up to the lower of the Summer level and the final level; the curriculum and specialisation of the structure) plus the courses the Academic Office ALLOWS for the programme, department, faculty or University at the student''s Summer level, less those it DENIES; never GST/EPS, SIWES, DMO or ended; blocked is ELECTIVE_TWIN_HELD where its twin code is already held in this Summer, and ELECTIVE_PREREQUISITE where prerequisites are enforced and unmet (V797: a course registered earlier with no published result is not held back). A rule''s programme is resolved through ref.programme_alias. Empty where the Summer''s electives are off.';

COMMIT;

-- Rollback (by hand): restate the two functions from V793's text (the ELECTIVE_RESULT_AWAITED leg of summer_selectable's reason chain, and the res, held and
-- held_all readings with the first WHEN of summer_elective_pool's blocked CASE).
