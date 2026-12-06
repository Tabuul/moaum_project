-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V802 · SIWES at the level the programme takes it (300, 400, 500 Level), and a student a session behind included by the Academic Office
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 6 December 2026: "some department go on it at 400 level, especially 5 years course but some 5 years courses do it
--  in their 300 level too; allow the configuration of SIWES settings to consider some programmes that undertake their IT in 400 level; also
--  some students that did deferment in the old portal that step down a session too needs to register for their SIWES" — with the Head of
--  Radiography's letter (RAD 416, Clinical Posting/SIWES, 400 Level), and "charge RAD 416 ... every SIWES course is charged": the fee stays
--  on every SIWES course, RAD 416 with it (V777); what changes is where the SIWES desk can bind.
--
--  1. The level is the programme's, course by course. V752 kept one level for a session (registration.siwes_period.level, CHECK = 300), so
--     the desk bound only 300 Level students and refused a 400 Level course (SIWES_COURSE_LEVEL). A programme's SIWES course is set per
--     curriculum (registration.siwes_course), and Industrial Chemistry takes it at 300 Level on CCMAS (ICH 390) and at 400 Level on BMAS
--     (ICH 440): the level goes on that row. registration.siwes_course.level is the level at which the programme's own structure carries
--     the course (catalogue.course_offer; the course's own level when its structure does not carry it), 300 Level or above —
--     registration.siwes_course_level(programme, course) — and every row made before V802 is a 300 Level one (each was set or recognised
--     under V776's 300 Level rule). registration.siwes_slot_level(programme, curriculum) is the level of the row the student's curriculum
--     reads (registration.siwes_course_of's very order), and, before any row is set, the lowest level at which the programme's structure
--     carries a Second Semester SIWES course for that curriculum, else 300. The students SIWES binds (registration.siwes_applies) are a
--     configured programme's students at that level; the roster, the unmapped cohorts, the reasons (NOT_SIWES_LEVEL in place of
--     NOT_300_LEVEL), the desk's recognition (found, choices, elsewhere, the courses written down automatically where the semester is a V503
--     attachment semester), Set course, the SIWES registration (its level and units) and "SIWES already passed" read it. The SIWES semester
--     stays the Second Semester (every 400 Level SIWES course of the catalogue is a Second Semester course but two debriefs), and what binding
--     means is V752's: the semester holds the SIWES course alone. So a programme whose SIWES semester also carries other required courses
--     (Radiography's RAD 416 beside sixteen 400 Level courses) is better left unconfigured: its students pay the fee and register the course
--     on Course Registration with their other courses (V777), as they do today; the desk says what binding would hold before the course is
--     taken. No desk write — a course set, replaced or taken away, for the curriculum or another one the student reads — moves the SIWES
--     level of a student who has paid or registered (SIWES_COURSE_LEVEL_IN_USE; registration.siwes_levels_held, siwes_levels_moved), and
--     nothing is written down automatically that would.
--  2. A student a session behind. A student who deferred (on the old portal or the portal) or was stepped down and whose SIWES course lies
--     below their level now can neither pay (they hold the course nowhere, owe no failed attempt, and their level's structure carries none)
--     nor add it (SIWES_NOT_IN_REACH). The Academic Office includes such a student for the session on the SIWES desk
--     (registration.siwes_allowance: the student, the course below their level, why), in the session that is theirs — registration.siwes_allow,
--     siwes_allowance_end, siwes_allowances, siwes_allow_options and siwes_allowance_candidates, which lists the students the record suggests (a
--     deferment fee paid on the old portal or a deferment on the portal that is over, a SIWES course of their programme below their level, no
--     SIWES course on the portal's records, none they can pay for already; an earlier SIWES payment and a missing portal history said beside
--     them); an included student's course is in reach of the fee (registration.siwes_reach: ALLOWED), so they pay on the SIWES page and
--     register it on Course Registration. A SIWES course a portal deferment set aside, still set aside and due, is in reach on its own
--     (DEFERRED: registration.siwes_deferred). Nothing else of the fee changes.
--  No payment, credit, refund, reference, registration or entry row is written or changed.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V802: SIWES at the level the programme takes it; a student a session behind included', true);

-- ── 1 · the level of a programme's SIWES course ─────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE registration.siwes_course ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 300;
DO $v802_ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_siwes_course_level' AND conrelid = 'registration.siwes_course'::regclass) THEN
        ALTER TABLE registration.siwes_course ADD CONSTRAINT ck_siwes_course_level CHECK (level >= 300 AND level % 100 = 0);
    END IF;
END $v802_ck$;
COMMENT ON COLUMN registration.siwes_course.level IS
  'V802: the level at which the programme''s students take this SIWES course (300 Level or above): the level its own structure carries it at (catalogue.course_offer), else the course''s own level; registration.siwes_course_level. 300 for every row made before V802. A configured programme''s students at this level are the ones SIWES binds.';
COMMENT ON COLUMN registration.siwes_period.level IS
  'V752''s one level for the session (300). Not read since V802: the level is each programme''s, on its SIWES course (registration.siwes_course.level, registration.siwes_slot_level).';
COMMENT ON TABLE registration.siwes_period IS
  'V752: SIWES registration of a session — its state (a DRAFT binds nobody), its registration window and its training period. Set by the Academic Office. The level is each configured programme''s (V802: registration.siwes_slot_level); the semester is the Second.';

/* the level at which a programme takes a SIWES course: where its own structure carries the course at 300 Level or above, that level (the
   course's own catalogue level when the structure carries it at several, else the lowest); where its structure carries the course only
   below 300 Level, none (SIWES I at 200 Level is not the SIWES the desk binds); where its structure does not carry it, the course's own
   level when it is 300 or above */
CREATE OR REPLACE FUNCTION registration.siwes_course_level(p_programme text, p_course text) RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = p_programme AND co.course_code = c.code) THEN
            (SELECT CASE WHEN bool_or(co.level = c.level) THEN c.level ELSE min(co.level) END
               FROM catalogue.course_offer co
              WHERE co.programme_code = p_programme AND co.course_code = c.code AND co.level >= 300)
        WHEN c.level >= 300 THEN c.level
    END
      FROM catalogue.course c WHERE c.code = p_course;
$$;
COMMENT ON FUNCTION registration.siwes_course_level(text, text) IS
  'V802: the level at which a programme takes a SIWES course — the level its own structure carries it at, 300 or above (the course''s own level among several, else the lowest), or the course''s own level (300 or above) when the structure does not carry it; NULL when the structure carries it only below 300 Level or the course is below 300 Level.';

/* the level at which SIWES binds a programme's students of a curriculum: the level of the SIWES course the curriculum reads
   (registration.siwes_course_of's very order); before any is set, the lowest level at which the programme's structure carries a live
   Second Semester SIWES course for the curriculum (its own curriculum's first), else 300 */
CREATE OR REPLACE FUNCTION registration.siwes_slot_level(p_programme text, p_curriculum text) RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT coalesce(
        (SELECT sc.level
           FROM registration.siwes_course sc
          WHERE sc.programme_code = p_programme
            AND (sc.curriculum IS NULL OR p_curriculum IS NULL OR sc.curriculum = p_curriculum OR registration.curriculum_open())
          ORDER BY (sc.curriculum IS NOT DISTINCT FROM p_curriculum) DESC, (sc.curriculum IS NULL) DESC, sc.curriculum DESC
          LIMIT 1),
        (SELECT co.level
           FROM catalogue.course_offer co
           JOIN catalogue.course c ON c.code = co.course_code
          WHERE co.programme_code = p_programme AND co.level >= 300
            AND c.industrial_training AND c.state <> 'ENDED' AND catalogue.runs_in(c.semester, c.both_semesters, 2)
            AND (c.curriculum IS NULL OR p_curriculum IS NULL OR c.curriculum = p_curriculum OR registration.curriculum_open())
          ORDER BY (c.curriculum IS NOT DISTINCT FROM p_curriculum) DESC, (c.curriculum IS NULL) DESC, co.level
          LIMIT 1),
        300);
$$;
COMMENT ON FUNCTION registration.siwes_slot_level(text, text) IS
  'V802: the level at which SIWES binds a programme''s students of a curriculum — the level of the SIWES course their curriculum reads (registration.siwes_course.level, in registration.siwes_course_of''s order); before one is set, the lowest level at which the programme''s structure carries a live Second Semester SIWES course for the curriculum; else 300.';

-- ── 2 · who SIWES binds, and why not ────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION registration.siwes_applies(p_student uuid, p_session text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (
        SELECT 1
          FROM people.student s
          JOIN registration.siwes_programme sp ON sp.session = p_session AND sp.programme_code = s.programme_code
          JOIN registration.siwes_period p ON p.session = sp.session AND p.state <> 'DRAFT'
          JOIN ref.programme pr ON pr.code = s.programme_code
         WHERE s.id = p_student AND s.status IN ('ACTIVE', 'PROBATION')
           AND pr.category = 'UNDER GRADUATE' AND NOT people.is_postgraduate(s.entry_mode, pr.category) AND s.entry_mode <> 'CCE'
           -- V802: the level the programme takes SIWES at, for the student's curriculum (registration.siwes_slot_level), not the session's one 300
           AND registration.siwes_level(s.id, p_session) = registration.siwes_slot_level(s.programme_code, s.curriculum_version)
           AND NOT registration.siwes_passed(s.id, p_session)
           AND (EXISTS (SELECT 1 FROM catalogue.course c
                         WHERE c.code = registration.siwes_course_of(s.programme_code, s.curriculum_version) AND c.state <> 'ENDED')
                OR registration.siwes_registered(s.id, p_session)
                OR EXISTS (SELECT 1 FROM finance.siwes_standing(s.id, p_session) x WHERE x.source = 'PORTAL')));
$$;
COMMENT ON FUNCTION registration.siwes_applies(uuid, text) IS
  'V752: SIWES binds the student''s Second Semester of the session — a student in study (ACTIVE or PROBATION), a period not in draft, the programme configured for the session, a live SIWES course mapped for the student''s programme and curriculum (or a portal SIWES payment that stands or a SIWES registration made: a student who paid on the portal or registered stays bound; an old-portal payment alone does not), the student at the level the programme takes SIWES at (V802: registration.siwes_slot_level — 300, 400 or 500, the level of the programme''s SIWES course; the operational level in the current session, people.level_in otherwise), an undergraduate, not CCE, no SIWES course passed before. The menu, the course check, the unit rule, the submission, the gate, the support checks and the entry trigger read it first; a student it does not bind keeps V503''s attachment semester.';

/* V802: the reasons, the level the programme takes SIWES at given (the roster reads it once for each programme and curriculum) */
CREATE OR REPLACE FUNCTION registration.siwes_reasons_at(p_student uuid, p_session text, p_level integer, p_passed boolean, p_slot integer) RETURNS text[] LANGUAGE sql STABLE AS $$
    SELECT array_remove(ARRAY[
               CASE WHEN pr.category IS DISTINCT FROM 'UNDER GRADUATE' OR people.is_postgraduate(s.entry_mode, pr.category) THEN 'NOT_UNDERGRADUATE' END,
               CASE WHEN s.entry_mode = 'CCE' THEN 'CCE' END,
               CASE WHEN s.status NOT IN ('ACTIVE', 'PROBATION') THEN 'NOT_IN_STUDY' END,
               -- V802: the level the programme takes SIWES at (300, 400 or 500), not 300 alone
               CASE WHEN p_level IS DISTINCT FROM p_slot THEN 'NOT_SIWES_LEVEL' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM registration.siwes_programme sp WHERE sp.session = p_session AND sp.programme_code = s.programme_code)
                    THEN 'NOT_CONFIGURED' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM registration.siwes_period p WHERE p.session = p_session AND p.state <> 'DRAFT') THEN 'NO_PERIOD' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM catalogue.course c WHERE c.code = registration.siwes_course_of(s.programme_code, s.curriculum_version)
                                        AND c.state <> 'ENDED') THEN 'NO_COURSE' END,
               CASE WHEN p_passed THEN 'ALREADY_PASSED' END], NULL)
      FROM people.student s LEFT JOIN ref.programme pr ON pr.code = s.programme_code
     WHERE s.id = p_student;
$$;

CREATE OR REPLACE FUNCTION registration.siwes_reasons_of(p_student uuid, p_session text, p_level integer, p_passed boolean) RETURNS text[] LANGUAGE sql STABLE AS $$
    SELECT array_remove(ARRAY[
               CASE WHEN pr.category IS DISTINCT FROM 'UNDER GRADUATE' OR people.is_postgraduate(s.entry_mode, pr.category) THEN 'NOT_UNDERGRADUATE' END,
               CASE WHEN s.entry_mode = 'CCE' THEN 'CCE' END,
               CASE WHEN s.status NOT IN ('ACTIVE', 'PROBATION') THEN 'NOT_IN_STUDY' END,
               -- V802: the level the programme takes SIWES at (300, 400 or 500), not 300 alone
               CASE WHEN p_level IS DISTINCT FROM registration.siwes_slot_level(s.programme_code, s.curriculum_version) THEN 'NOT_SIWES_LEVEL' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM registration.siwes_programme sp WHERE sp.session = p_session AND sp.programme_code = s.programme_code)
                    THEN 'NOT_CONFIGURED' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM registration.siwes_period p WHERE p.session = p_session AND p.state <> 'DRAFT') THEN 'NO_PERIOD' END,
               CASE WHEN NOT EXISTS (SELECT 1 FROM catalogue.course c WHERE c.code = registration.siwes_course_of(s.programme_code, s.curriculum_version)
                                        AND c.state <> 'ENDED') THEN 'NO_COURSE' END,
               CASE WHEN p_passed THEN 'ALREADY_PASSED' END], NULL)
      FROM people.student s LEFT JOIN ref.programme pr ON pr.code = s.programme_code
     WHERE s.id = p_student;
$$;

CREATE OR REPLACE FUNCTION registration.siwes_reason_words(p_reasons text[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(string_agg(CASE x
               WHEN 'NOT_UNDERGRADUATE' THEN 'SIWES registration is for undergraduates'
               WHEN 'CCE' THEN 'students of the Centre for Continuing Education do not register SIWES here'
               WHEN 'NOT_IN_STUDY' THEN 'the student is not in study'
               WHEN 'NOT_SIWES_LEVEL' THEN 'SIWES is registered at the level the programme takes it'
               WHEN 'NOT_300_LEVEL' THEN 'SIWES is registered at 300 Level'
               WHEN 'NOT_CONFIGURED' THEN 'the programme does not take part in SIWES registration this session'
               WHEN 'NO_PERIOD' THEN 'SIWES registration is not set for the session'
               WHEN 'NO_COURSE' THEN 'the programme''s SIWES course is not set'
               WHEN 'ALREADY_PASSED' THEN 'a SIWES course is already passed'
               WHEN 'NO_SIWES_COURSE' THEN 'the programme carries no SIWES course at the student''s level, and none is held, owed or included'
               ELSE lower(replace(x, '_', ' ')) END, '; ' ORDER BY i), 'not eligible')
      FROM unnest(p_reasons) WITH ORDINALITY u(x, i);
$$;

/* the students, of those named, who passed a SIWES course before the session: the programme's SIWES course (of any curriculum, set at the
   student's level) or a SIWES course at the level the programme takes SIWES at (V802: registration.siwes_slot_level — by the catalogue, or
   by the programme's structure),
   with a published pass. A pass of another level's SIWES course (SIWES I at 200 Level, a 300 Level SIWES of a programme that takes it again
   at 400) does not count. The level of each student is read once */
CREATE OR REPLACE FUNCTION registration.siwes_passed_among(p_session text, p_students uuid[]) RETURNS TABLE(student_id uuid) LANGUAGE sql STABLE AS $$
    WITH st AS MATERIALIZED (SELECT s.id, s.programme_code, s.curriculum_version FROM people.student s WHERE s.id = ANY (p_students)),
    -- the level read once for each programme and curriculum
    lv AS MATERIALIZED (SELECT g.programme_code, g.curriculum_version, registration.siwes_slot_level(g.programme_code, g.curriculum_version) AS lvl
                          FROM (SELECT DISTINCT st.programme_code, st.curriculum_version FROM st) g)
    SELECT DISTINCT k.student_id
      FROM (SELECT sl.id AS student_id, o.id AS offering_id
              FROM (SELECT st.id, st.programme_code, lv.lvl
                      FROM st JOIN lv ON lv.programme_code IS NOT DISTINCT FROM st.programme_code AND lv.curriculum_version IS NOT DISTINCT FROM st.curriculum_version) sl
              JOIN registration.course_registration r ON r.student_id = sl.id AND r.status IN ('APPROVED', 'LOCKED') AND r.session < p_session
              JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
              JOIN catalogue.offering o ON o.id = e.offering_id
              JOIN catalogue.course c ON c.code = o.course_code
             WHERE (c.industrial_training
                    AND (c.level = sl.lvl
                         OR EXISTS (SELECT 1 FROM catalogue.course_offer co
                                     WHERE co.course_code = c.code AND co.programme_code = sl.programme_code AND co.level = sl.lvl)))
                -- the programme's SIWES course of any curriculum, taken at the student's level (another curriculum's at another level is not theirs)
                OR EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = sl.programme_code AND sc.course_code = c.code AND sc.level = sl.lvl)
            OFFSET 0) k
     WHERE EXISTS (SELECT 1 FROM assessment.course_final(k.student_id, k.offering_id) cf WHERE cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0);
$$;

/* the cohorts of a session's configured programmes that no SIWES course reaches: their students in study at the level the programme takes
   SIWES at (undergraduates, not CCE, SIWES not passed) whose programme and curriculum map to no live course */
CREATE OR REPLACE FUNCTION registration.siwes_unmapped(p_session text)
RETURNS TABLE(programme_code text, programme text, curriculum text, students bigint) LANGUAGE sql STABLE AS $$
    WITH g AS MATERIALIZED (   -- each configured programme's curricula with no live course, their level read once
        SELECT k.programme_code, k.curriculum, registration.siwes_slot_level(k.programme_code, k.curriculum) AS lvl
          FROM (SELECT DISTINCT sp.programme_code, s.curriculum_version AS curriculum
                  FROM registration.siwes_programme sp JOIN people.student s ON s.programme_code = sp.programme_code
                 WHERE sp.session = p_session AND s.status IN ('ACTIVE', 'PROBATION') AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')) k
         WHERE NOT EXISTS (SELECT 1 FROM catalogue.course c WHERE c.code = registration.siwes_course_of(k.programme_code, k.curriculum) AND c.state <> 'ENDED'))
    SELECT p.code, p.name, s.curriculum_version, count(*)
      FROM g
      JOIN ref.programme p ON p.code = g.programme_code
      JOIN people.student s ON s.programme_code = g.programme_code AND s.curriculum_version IS NOT DISTINCT FROM g.curriculum
     WHERE s.status IN ('ACTIVE', 'PROBATION') AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')
       AND NOT people.is_postgraduate(s.entry_mode, p.category)
       AND registration.siwes_level(s.id, p_session) = g.lvl
       AND NOT registration.siwes_passed(s.id, p_session)
     GROUP BY p.code, p.name, s.curriculum_version;
$$;

-- the desk's roster: the configured programmes' students at the level each takes SIWES at (read once for each programme and curriculum)
CREATE OR REPLACE FUNCTION registration.siwes_roster(p_session text)
RETURNS TABLE(student_id uuid, matric_no text, name text, programme_code text, programme text, dept_code text, department text, faculty_code text, faculty text, level integer, curriculum text, eligible boolean, reasons text[], course_code text, paid boolean, payment_source text, payment_reference text, receipt_no text, paid_at timestamp with time zone, amount numeric, registered boolean, registered_at timestamp with time zone, registered_course text, registration_status text)
LANGUAGE sql STABLE AS $$
    WITH slot AS MATERIALIZED (
        SELECT k.programme_code, k.curriculum, registration.siwes_slot_level(k.programme_code, k.curriculum) AS lvl
          FROM (SELECT DISTINCT sp.programme_code, s.curriculum_version AS curriculum
                  FROM registration.siwes_programme sp JOIN people.student s ON s.programme_code = sp.programme_code
                 WHERE sp.session = p_session AND s.status IN ('ACTIVE', 'PROBATION') AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')) k),
    cand AS MATERIALIZED (
        SELECT s.id, registration.siwes_level(s.id, p_session) AS level, sl.lvl
          FROM registration.siwes_programme sp
          JOIN people.student s ON s.programme_code = sp.programme_code
          JOIN slot sl ON sl.programme_code = s.programme_code AND sl.curriculum IS NOT DISTINCT FROM s.curriculum_version
         WHERE sp.session = p_session AND s.status IN ('ACTIVE', 'PROBATION') AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')),
    pop AS MATERIALIZED (
        SELECT c.id, c.level, c.lvl FROM cand c WHERE c.level = c.lvl
        UNION
        SELECT sr.student_id, registration.siwes_level(sr.student_id, p_session), registration.siwes_slot_level(s.programme_code, s.curriculum_version)
          FROM registration.siwes_registration sr JOIN people.student s ON s.id = sr.student_id WHERE sr.session = p_session),
    passed AS MATERIALIZED (SELECT x.student_id FROM registration.siwes_passed_among(p_session, ARRAY(SELECT pop.id FROM pop)) x)
    SELECT s.id, s.matric_no, upper(btrim(s.surname)) || coalesce(', ' || nullif(btrim(s.other_names), ''), ''),
           s.programme_code, pr.name, d.code, d.name, fa.code, fa.name,
           pop.level, s.curriculum_version,
           cardinality(rs.reasons) = 0, rs.reasons, registration.siwes_course_of(s.programme_code, s.curriculum_version),
           pd.reference_id IS NOT NULL, pd.source, pd.reference, pd.receipt_no, pd.confirmed_at, pd.amount,
           coalesce(sr.live, false), sr.registered_at, sr.course_code, CASE WHEN sr.id IS NULL THEN NULL WHEN sr.live THEN sr.status ELSE 'DROPPED' END
      FROM pop
      JOIN people.student s ON s.id = pop.id
      LEFT JOIN ref.programme pr ON pr.code = s.programme_code
      LEFT JOIN ref.department d ON d.code = pr.dept_code
      LEFT JOIN ref.faculty fa ON fa.code = coalesce(d.faculty_code, pr.faculty_code)
      CROSS JOIN LATERAL (SELECT registration.siwes_reasons_at(s.id, p_session, pop.level, EXISTS (SELECT 1 FROM passed WHERE passed.student_id = s.id), pop.lvl) AS reasons) rs
      LEFT JOIN LATERAL (SELECT * FROM finance.siwes_paid(s.id, p_session)) pd ON true
      LEFT JOIN LATERAL (SELECT x.id, x.registered_at, x.course_code, cr.status,
                                EXISTS (SELECT 1 FROM registration.entry e WHERE e.registration_id = x.course_registration_id AND e.offering_id = x.offering_id
                                          AND e.status NOT IN ('DROPPED', 'WITHDRAWN')) AS live
                           FROM registration.siwes_registration x JOIN registration.course_registration cr ON cr.id = x.course_registration_id
                          WHERE x.student_id = s.id AND x.session = p_session) sr ON true;
$$;

-- ── 3 · the desk's recognition of a programme's SIWES course, at any level of 300 or above, in the Second Semester ─────────────────────
DROP FUNCTION IF EXISTS registration.siwes_course_candidates(text, text);
CREATE FUNCTION registration.siwes_course_candidates(p_programme text, p_curriculum text)
RETURNS TABLE(course_code text, origin text, units integer, top boolean, level integer) LANGUAGE sql STABLE AS $$
    WITH own AS (
        SELECT c.code, coalesce(co.units, c.units) AS units, co.level,
               -- V802: of one curriculum's courses at two levels, the lower level's is the head (the SIWES of a programme that also
               -- takes it at 300 Level stays its 300 Level course, as before V802); the office takes the other with Set course
               rank() OVER (ORDER BY (c.curriculum IS NOT DISTINCT FROM p_curriculum) DESC, (c.state = 'LIVE') DESC, co.level,
                                     coalesce(co.units, c.units) DESC,
                                     (c.dept_code IS NOT DISTINCT FROM pr.dept_code) DESC,
                                     (c.curriculum IS NULL) DESC, c.curriculum DESC) AS rk,
               max(coalesce(co.units, c.units)) OVER (PARTITION BY (c.state = 'LIVE'), co.level) AS stand_max
          FROM catalogue.course_offer co
          JOIN catalogue.course c ON c.code = co.course_code
          JOIN ref.programme pr ON pr.code = co.programme_code
         -- V802: the level the programme's own structure carries it at, 300 or above (was 300 alone)
         WHERE co.programme_code = p_programme AND co.level >= 300
           AND c.industrial_training AND c.state <> 'ENDED' AND catalogue.runs_in(c.semester, c.both_semesters, 2)
           AND (c.curriculum IS NULL OR p_curriculum IS NULL OR c.curriculum = p_curriculum OR registration.curriculum_open())),
    dept AS (
        SELECT c.code, c.units, c.state, c.level
          FROM ref.programme p
          JOIN catalogue.course c ON c.dept_code = p.dept_code
         WHERE p.code = p_programme AND c.level >= 300
           AND c.industrial_training AND c.state <> 'ENDED' AND catalogue.runs_in(c.semester, c.both_semesters, 2)
           AND (c.curriculum IS NULL OR p_curriculum IS NULL OR c.curriculum = p_curriculum OR registration.curriculum_open())
           AND (c.owner_programme IS NULL OR c.owner_programme = p_programme)
           AND NOT EXISTS (SELECT 1 FROM catalogue.course_offer o2 WHERE o2.course_code = c.code)
           AND NOT EXISTS (SELECT 1 FROM catalogue.course_offer o3 JOIN catalogue.course c3 ON c3.code = o3.course_code
                            WHERE o3.programme_code = p_programme AND c3.industrial_training AND c3.state <> 'ENDED'))
    -- the head stands only where it is also the course of most units among its live (or not live) peers: a course labelled for the
    -- student's curriculum does not beat an unlabelled course of more units — with both candidates the programme waits and the desk lists them;
    -- of two courses of one curriculum at two levels (Pharm.D's PAA 399 and PAA 499) the lower level's is the head, and the desk lists both
    SELECT o.code, 'STRUCTURE'::text, o.units, o.rk = 1 AND o.units = o.stand_max, o.level FROM own o
    UNION ALL
    SELECT d.code, 'DEPARTMENT'::text, d.units, (d.state = 'LIVE' OR NOT EXISTS (SELECT 1 FROM dept l WHERE l.state = 'LIVE')), d.level FROM dept d;
$$;
COMMENT ON FUNCTION registration.siwes_course_candidates(text, text) IS
  'V776: the SIWES courses the catalogue offers a programme''s curriculum — its own structure''s (STRUCTURE) else its department''s (DEPARTMENT) live Second Semester SIWES courses; top marks the ones it would recognise. V802: at any level of 300 or above (level: the level the structure carries it at).';

CREATE OR REPLACE FUNCTION registration.siwes_course_json(p_code text, p_programme text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('id', c.id, 'code', c.code, 'title', c.title, 'state', c.state,
                              -- V802: the level the programme takes it at, and its units there
                              'level', coalesce(registration.siwes_course_level(p_programme, c.code), c.level),
                              'units', coalesce(catalogue.units_for(c.code, p_programme, coalesce(registration.siwes_course_level(p_programme, c.code), c.level)), c.units))
      FROM catalogue.course c WHERE c.code = p_code;
$$;

/* the SIWES courses a programme's structure carries that the desk cannot bind: those of the First Semester, and those below 300 Level */
CREATE OR REPLACE FUNCTION registration.siwes_courses_elsewhere(p_programme text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'title', c.title, 'level', co.level,
                                                 'semester', CASE WHEN c.both_semesters THEN 'BOTH' WHEN c.semester = 1 THEN 'FIRST' ELSE 'SECOND' END)
                              ORDER BY co.level, c.code), '[]'::jsonb)
      FROM catalogue.course_offer co
      JOIN catalogue.course c ON c.code = co.course_code
     WHERE co.programme_code = p_programme AND c.industrial_training AND c.state <> 'ENDED'
       AND NOT (co.level >= 300 AND catalogue.runs_in(c.semester, c.both_semesters, 2));
$$;

CREATE OR REPLACE FUNCTION registration.siwes_course_list() RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', c.id, 'code', c.code, 'title', c.title, 'units', c.units, 'level', c.level,
               'semester', CASE WHEN c.both_semesters THEN 'BOTH' WHEN c.semester = 1 THEN 'FIRST' WHEN c.semester = 2 THEN 'SECOND' ELSE c.semester::text END,
               'state', c.state, 'curriculum', c.curriculum,
               'departmentCode', d.code, 'department', d.name,
               'byTitle', catalogue.reads_as_siwes(c.title),
               'marked', c.industrial_training,   -- false: listed only because it is set as a programme's SIWES course on the desk
               -- V802: a Second Semester course of 300 Level or above can be a programme's SIWES course (was 300 Level alone)
               'recognised', c.state <> 'ENDED' AND c.level >= 300 AND catalogue.runs_in(c.semester, c.both_semesters, 2),
               'programmes', coalesce((SELECT jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'level', co.level) ORDER BY p.name, co.level)
                                         FROM catalogue.course_offer co JOIN ref.programme p ON p.code = co.programme_code
                                        WHERE co.course_code = c.code), '[]'::jsonb),
               'setFor', coalesce((SELECT jsonb_agg(jsonb_build_object('code', sc.programme_code, 'curriculum', sc.curriculum, 'level', sc.level,
                                                                       'source', CASE sc.origin WHEN 'DESK' THEN 'SET' ELSE sc.origin END)
                                                    ORDER BY sc.programme_code, sc.curriculum)
                                     FROM registration.siwes_course sc WHERE sc.course_code = c.code), '[]'::jsonb),
               'attachmentFor', coalesce((SELECT jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name, 'level', co.level, 'semester', x.sem)
                                                           ORDER BY p.name, co.level, x.sem)
                                            FROM catalogue.course_offer co
                                            JOIN ref.programme p ON p.code = co.programme_code
                                           CROSS JOIN (VALUES (1), (2)) x(sem)
                                           WHERE co.course_code = c.code AND c.state <> 'ENDED' AND c.industrial_training
                                             AND catalogue.runs_in(c.semester, c.both_semesters, x.sem)
                                             AND registration.siwes_units(co.programme_code, co.level, x.sem) IS NOT NULL
                                             AND registration.siwes_units_without(co.programme_code, co.level, x.sem, c.code) IS DISTINCT FROM
                                                 registration.siwes_units(co.programme_code, co.level, x.sem)), '[]'::jsonb))
             ORDER BY d.name NULLS LAST, c.code), '[]'::jsonb)
      FROM catalogue.course c LEFT JOIN ref.department d ON d.code = c.dept_code
     WHERE c.industrial_training OR EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.course_code = c.code);
$$;

/* what binding holds at a level: whether the programme's Second Semester at it is V503's attachment semester (the SIWES course alone), and the
   other required courses it carries there */
CREATE OR REPLACE FUNCTION registration.siwes_semester_load(p_programme text, p_level integer) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('level', p_level,
                              'attachment', registration.siwes_units(p_programme, p_level, 2) IS NOT NULL,
                              'otherRequired', jsonb_build_object('courses', x.n, 'units', x.u))
      FROM (SELECT count(*) AS n, coalesce(sum(coalesce(o2.units, c2.units)), 0) AS u
              FROM catalogue.course_offer o2 JOIN catalogue.course c2 ON c2.code = o2.course_code
             WHERE o2.programme_code = p_programme AND o2.level = p_level AND o2.basis IN ('Core', 'GST')
               AND NOT c2.industrial_training AND c2.state <> 'ENDED' AND catalogue.runs_in(c2.semester, c2.both_semesters, 2)) x;
$$;
CREATE OR REPLACE FUNCTION registration.siwes_semester_load(p_programme text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT registration.siwes_semester_load(p_programme, registration.siwes_slot_level(p_programme, NULL));
$$;
COMMENT ON FUNCTION registration.siwes_semester_load(text, integer) IS
  'V802: what binding a programme at a level holds — whether its Second Semester at that level is V503''s attachment semester (the SIWES course alone) and the other required courses (Core, GST) it carries there.';

/* the SIWES level each student of a programme reads who has paid on the portal or registered SIWES in a session still to come or running that
   the programme takes part in (registration.siwes_in_use_students): read before a desk write, so that the write is refused when it moves any
   of them (registration.siwes_levels_moved) — whichever row moved it: the one rewritten, or another curriculum's added or taken away, which the
   student read (registration.siwes_course_of's order; curriculum_open) */
CREATE OR REPLACE FUNCTION registration.siwes_levels_held(p_programme text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(jsonb_object_agg(k.student_id::text, registration.siwes_slot_level(p_programme, k.curriculum)), '{}'::jsonb)
      FROM (SELECT DISTINCT u.student_id, u.curriculum
              FROM registration.siwes_programme sp
              JOIN policy.academic_session a ON a.name = sp.session AND a.state IN ('PLANNED', 'CURRENT')
              CROSS JOIN LATERAL registration.siwes_in_use_students(sp.session, p_programme) u
             WHERE sp.programme_code = p_programme) k;
$$;
CREATE OR REPLACE FUNCTION registration.siwes_levels_moved(p_programme text, p_before jsonb, OUT n integer, OUT words text) LANGUAGE sql STABLE AS $$
    SELECT count(*)::int, string_agg(DISTINCT b.value || ' Level to ' || coalesce(registration.siwes_slot_level(p_programme, s.curriculum_version)::text, 'none'), ', ')
      FROM jsonb_each_text(coalesce(p_before, '{}'::jsonb)) b JOIN people.student s ON s.id = b.key::uuid
     WHERE registration.siwes_slot_level(p_programme, s.curriculum_version) IS DISTINCT FROM b.value::int;
$$;
COMMENT ON FUNCTION registration.siwes_levels_held(text) IS
  'V802: the SIWES level (registration.siwes_slot_level) of each student of a programme who has paid on the portal or registered SIWES in a planned or current session it takes part in; registration.siwes_levels_moved names those a desk write moved.';

/* the SIWES course of a programme's curriculum, set on the desk: a course the programme takes at 300 Level or above, in the Second Semester;
   V802: its level is the level the programme takes it at (registration.siwes_course_level), and no write — a course set, replaced or taken
   away, for this curriculum or another — moves the SIWES level of a student who has paid or registered for SIWES (SIWES_COURSE_LEVEL_IN_USE) */
CREATE OR REPLACE FUNCTION registration.siwes_set_course(p_programme text, p_curriculum text, p_course text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_prog text := upper(btrim(coalesce(p_programme, ''))); v_cur text := upper(nullif(btrim(coalesce(p_curriculum, '')), ''));
        v_raw text := regexp_replace(upper(btrim(coalesce(p_course, ''))), '\s+', ' ', 'g'); c catalogue.course; p ref.programme;
        n int; v_sessions text; v_level int; v_before jsonb; mv record;
BEGIN
    PERFORM registration.siwes_office();
    SELECT * INTO p FROM ref.programme WHERE code = v_prog;
    IF p.code IS NULL THEN RAISE EXCEPTION 'SIWES_PROGRAMME: % is not a programme on the register', v_prog USING ERRCODE = '23514'; END IF;
    IF p.category <> 'UNDER GRADUATE' THEN
        RAISE EXCEPTION 'SIWES_NOT_UNDERGRADUATE: % is a postgraduate programme; SIWES registration is for undergraduates', p.name USING ERRCODE = '23514';
    END IF;
    IF v_cur IS NOT NULL AND v_cur NOT IN ('CCMAS', 'BMAS') THEN
        RAISE EXCEPTION 'SIWES_CURRICULUM: a curriculum is CCMAS or BMAS (or none, for every curriculum)' USING ERRCODE = '23514';
    END IF;
    -- V802: the SIWES levels of the students who have paid or registered, before the write (registration.siwes_levels_moved, after it)
    v_before := registration.siwes_levels_held(v_prog);
    IF v_raw = '' THEN
        DELETE FROM registration.siwes_course WHERE programme_code = v_prog AND curriculum IS NOT DISTINCT FROM v_cur;
        -- the students who paid or registered, in any session the programme takes part in, whom no live course would reach now
        SELECT count(DISTINCT u.student_id), string_agg(DISTINCT sp.session, ', ') INTO n, v_sessions
          FROM registration.siwes_programme sp
          CROSS JOIN LATERAL registration.siwes_in_use_students(sp.session, v_prog) u
         WHERE sp.programme_code = v_prog
           AND NOT EXISTS (SELECT 1 FROM catalogue.course k WHERE k.code = registration.siwes_course_of(v_prog, u.curriculum) AND k.state <> 'ENDED');
        IF n > 0 THEN
            RAISE EXCEPTION 'SIWES_COURSE_IN_USE: % student(s) of % have paid or registered for SIWES (%) and would be left with no SIWES course; the mapping is replaced by another course, never taken away',
                n, v_prog, v_sessions USING ERRCODE = '23514', HINT = 'Set another live Second Semester course for the programme instead.';
        END IF;
        -- V802: nor is it taken away where that moves a paid or registered student to another curriculum's row at another level
        SELECT * INTO mv FROM registration.siwes_levels_moved(v_prog, v_before);
        IF mv.n > 0 THEN
            RAISE EXCEPTION 'SIWES_COURSE_LEVEL_IN_USE: % student(s) of % have paid or registered for SIWES at the level the programme takes it; taking this course away would move them (%), and a SIWES level is never moved under them',
                mv.n, v_prog, mv.words USING ERRCODE = '23514', HINT = 'Set another course the programme takes at the same level, or wait until the session is over.';
        END IF;
        RETURN jsonb_build_object('programmeCode', v_prog, 'curriculum', v_cur, 'course', NULL);
    END IF;
    SELECT * INTO c FROM catalogue.course WHERE code = coalesce(catalogue.resolve_course_code(v_raw), v_raw);
    IF c.code IS NULL THEN
        RAISE EXCEPTION 'SIWES_COURSE_UNKNOWN: there is no course % in the catalogue; a SIWES course is an existing course, never one made here', v_raw
            USING ERRCODE = '23514', HINT = 'The department adds the course to the catalogue first.';
    END IF;
    IF c.state = 'ENDED' THEN
        RAISE EXCEPTION 'SIWES_COURSE_ENDED: % has ended and is not taught', c.code USING ERRCODE = '23514';
    END IF;
    IF NOT catalogue.runs_in(c.semester, c.both_semesters, 2) THEN
        RAISE EXCEPTION 'SIWES_COURSE_SEMESTER: % is taught in the first semester; the SIWES course is a Second Semester course', c.code USING ERRCODE = '23514';
    END IF;
    -- V802: the level the programme takes the course at, 300 Level or above (its own structure's, else the course's own): a course the
    -- structure carries only below 300 Level, or one below 300 Level, is not its SIWES course here (SIWES I at 200 Level)
    v_level := registration.siwes_course_level(v_prog, c.code);
    IF v_level IS NULL THEN
        IF EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = v_prog AND co.course_code = c.code) THEN
            RAISE EXCEPTION 'SIWES_COURSE_LEVEL: % is a course of % below 300 Level; SIWES registration is at 300 Level or above', c.code, p.name
                USING ERRCODE = '23514', HINT = 'Set the SIWES course the programme takes at 300, 400 or 500 Level.';
        END IF;
        RAISE EXCEPTION 'SIWES_COURSE_LEVEL: % is a % Level course; SIWES registration is at 300 Level or above', c.code, c.level
            USING ERRCODE = '23514', HINT = 'Set the SIWES course the programme takes at 300, 400 or 500 Level.';
    END IF;
    INSERT INTO registration.siwes_course (programme_code, curriculum, course_code, set_by, set_office, origin, level)
    VALUES (v_prog, v_cur, c.code, who, v_office, 'DESK', v_level)
    ON CONFLICT (programme_code, (coalesce(curriculum, ''))) DO UPDATE SET course_code = EXCLUDED.course_code, set_by = EXCLUDED.set_by,
           set_office = EXCLUDED.set_office, set_at = now(), origin = 'DESK', level = EXCLUDED.level;   -- V776: over a recognised course too
    -- V802: the write is refused where it moves the SIWES level of a student who has paid or registered (a session still to come or running):
    -- they were bound, or not, at the level they read, and would no longer be — whether this row moved or another curriculum's row they read
    -- was replaced by this one
    SELECT * INTO mv FROM registration.siwes_levels_moved(v_prog, v_before);
    IF mv.n > 0 THEN
        RAISE EXCEPTION 'SIWES_COURSE_LEVEL_IN_USE: % student(s) of % have paid or registered for SIWES at the level the programme takes it; % at % Level would move them (%), and a SIWES level is never moved under them',
            mv.n, v_prog, c.code, v_level, mv.words USING ERRCODE = '23514',
            HINT = 'Set another course the programme takes at the same level, or wait until the session is over.';
    END IF;
    RETURN jsonb_build_object('programmeCode', v_prog, 'curriculum', v_cur, 'course', registration.siwes_course_json(c.code, v_prog));
END $$;

/* V776's automatic writing of a programme's SIWES course, at the level the recognised course is taken at: only where that level's Second
   Semester is an attachment semester (V503: the SIWES course alone), from the programme's own structure, for every waiting curriculum or none,
   never while a planned or current session the programme takes part in has its period closed, never over a row already there */
CREATE OR REPLACE FUNCTION registration.siwes_pin_courses(p_programme text, p_only_course text DEFAULT NULL::text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE who uuid := coalesce(nullif(current_setting('moaum.actor_id', true), '')::uuid, '00000000-0000-0000-0000-000000000000');
        v_office text := coalesce(nullif(current_setting('moaum.actor_office', true), ''), 'academic');
        v_rows jsonb; v_keys int; v_waiting int; v_found int; v_touched int; v_courses int; n int := 0; v_only_level int; v_before jsonb;
BEGIN
    -- the row is the programme's for every session, so a programme that takes part in a planned or current session whose SIWES period is
    -- CLOSED is never written down by a desk act on another session: its cohort would be bound when nobody can pay or register
    IF EXISTS (SELECT 1 FROM registration.siwes_programme sp
                 JOIN registration.siwes_period pd ON pd.session = sp.session AND pd.state = 'CLOSED'
                 JOIN policy.academic_session a ON a.name = sp.session AND a.state IN ('PLANNED', 'CURRENT')
                WHERE sp.programme_code = p_programme) THEN RETURN 0; END IF;
    -- each curriculum the programme's students in study hold (none recorded: NULL; no student yet: every curriculum), whether a course reaches
    -- it already, the course the catalogue gives it, the level it is taken at and whether that level's Second Semester is an attachment
    -- semester — all read before anything is written
    SELECT coalesce(jsonb_agg(jsonb_build_object('curriculum', k.curriculum,
                                                 'reached', registration.siwes_course_of(p_programme, k.curriculum) IS NOT NULL,
                                                 'course', r.course_code, 'origin', r.origin, 'level', lv.level,
                                                 'attachment', lv.level IS NOT NULL AND registration.siwes_units(p_programme, lv.level, 2) IS NOT NULL)), '[]'::jsonb)
      INTO v_rows
      FROM (SELECT DISTINCT s.curriculum_version AS curriculum
              FROM people.student s
             WHERE s.programme_code = p_programme AND s.status IN ('ACTIVE', 'PROBATION') AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')
            UNION
            SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM people.student s
                                           WHERE s.programme_code = p_programme AND s.status IN ('ACTIVE', 'PROBATION')
                                             AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE'))) k
      LEFT JOIN LATERAL registration.siwes_course_recognised(p_programme, k.curriculum) r ON true
      LEFT JOIN LATERAL (SELECT registration.siwes_course_level(p_programme, r.course_code) AS level) lv ON true;
    SELECT count(*) FILTER (WHERE NOT (t->>'reached')::boolean),
           count(*) FILTER (WHERE NOT (t->>'reached')::boolean AND t->>'origin' = 'STRUCTURE' AND (t->>'attachment')::boolean),
           count(*) FILTER (WHERE NOT (t->>'reached')::boolean AND t->>'origin' = 'STRUCTURE' AND (t->>'attachment')::boolean AND t->>'course' = p_only_course),
           count(*), count(DISTINCT t->>'course') FILTER (WHERE NOT (t->>'reached')::boolean)
      INTO v_waiting, v_found, v_touched, v_keys, v_courses
      FROM jsonb_array_elements(v_rows) t;
    -- all or nothing: every waiting curriculum has a course of its own structure, at a level whose Second Semester is an attachment semester
    -- (not one: the desk shows what the catalogue offers and the office decides)
    IF v_waiting = 0 OR v_found < v_waiting THEN RETURN 0; END IF;
    -- with p_only_course: the course just marked gives a waiting curriculum its course, or has just made its semester an attachment semester
    IF p_only_course IS NOT NULL AND v_touched = 0 THEN
        v_only_level := registration.siwes_course_level(p_programme, p_only_course);
        IF v_only_level IS NULL
           OR registration.siwes_units_without(p_programme, v_only_level, 2, p_only_course) IS NOT DISTINCT FROM registration.siwes_units(p_programme, v_only_level, 2) THEN
            RETURN 0;
        END IF;
    END IF;
    v_before := registration.siwes_levels_held(p_programme);
    BEGIN
        IF v_waiting = v_keys AND v_courses = 1 AND NOT EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = p_programme) THEN
            INSERT INTO registration.siwes_course (programme_code, curriculum, course_code, set_by, set_office, origin, level)
            SELECT p_programme, NULL, min(t->>'course'), who, v_office, 'STRUCTURE', min((t->>'level')::int) FROM jsonb_array_elements(v_rows) t
            ON CONFLICT (programme_code, (coalesce(curriculum, ''))) DO NOTHING;
            GET DIAGNOSTICS n = ROW_COUNT;
        ELSE
            -- a row for each named waiting curriculum; the students with no curriculum recorded read the programme's other rows
            -- (registration.siwes_course_of): a row "for every curriculum" is not made from one curriculum's answer
            INSERT INTO registration.siwes_course (programme_code, curriculum, course_code, set_by, set_office, origin, level)
            SELECT p_programme, t->>'curriculum', t->>'course', who, v_office, 'STRUCTURE', (t->>'level')::int
              FROM jsonb_array_elements(v_rows) t
             WHERE NOT (t->>'reached')::boolean AND (t->>'curriculum' IS NOT NULL OR v_keys = 1)
             ORDER BY t->>'curriculum'
            ON CONFLICT (programme_code, (coalesce(curriculum, ''))) DO NOTHING;
            GET DIAGNOSTICS n = ROW_COUNT;
        END IF;
        -- V802: nothing is written down that moves the SIWES level of a student who has paid or registered: the desk shows it instead
        IF (SELECT m.n FROM registration.siwes_levels_moved(p_programme, v_before) m) > 0 THEN
            RAISE EXCEPTION 'V802_PIN_MOVES_PAID';
        END IF;
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'V802_PIN_MOVES_PAID' THEN RAISE; END IF;
        n := 0;
    END;
    RETURN n;
END $$;

-- the programmes waiting for a course whose own structure carries a course just marked SIWES: at whatever level of 300 or above it carries it
DO $v802_mark$
DECLARE d text := replace(pg_get_functiondef('registration.siwes_mark_course(text,boolean)'::regprocedure), E'\r', '');
        a0 text := $a$JOIN catalogue.course_offer co ON co.programme_code = sp.programme_code AND co.course_code = c.code AND co.level = 300$a$;
        b0 text := $b$JOIN catalogue.course_offer co ON co.programme_code = sp.programme_code AND co.course_code = c.code AND co.level >= 300   -- V802: any level of 300 or above$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('co.level >= 300   -- V802' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V802: registration.siwes_mark_course is not as it was read (the programmes to write down: the anchor is there % times)', c; END IF;
END $v802_mark$;

-- ── 4 · the desk's configuration, the period ────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION registration.siwes_period_json(p_session text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object('session', p.session, 'state', p.state, 'semester', p.semester,
                              -- V802: the levels the session's programmes take SIWES at (each programme's own, on its SIWES course)
                              'levels', coalesce((SELECT jsonb_agg(DISTINCT registration.siwes_slot_level(sp.programme_code, k.curriculum))
                                                    FROM registration.siwes_programme sp
                                                    CROSS JOIN (VALUES (NULL::text), ('CCMAS'), ('BMAS')) k(curriculum)
                                                   WHERE sp.session = p.session
                                                     AND (k.curriculum IS NULL OR EXISTS (SELECT 1 FROM registration.siwes_course sc
                                                                                           WHERE sc.programme_code = sp.programme_code AND sc.curriculum = k.curriculum))),
                                                 '[]'::jsonb),
                              'registrationOpens', p.registration_opens, 'registrationCloses', p.registration_closes,
                              'trainingStarts', p.training_starts, 'trainingEnds', p.training_ends, 'durationMonths', p.duration_months,
                              'note', p.note, 'setAt', p.set_at, 'setOffice', p.set_office)
      FROM registration.siwes_period p WHERE p.session = p_session;
$$;

CREATE OR REPLACE FUNCTION registration.siwes_config(p_session text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    WITH v AS (SELECT coalesce(nullif(btrim(coalesce(p_session, '')), ''), policy.university_current_session()) AS session),
    -- V776: each student's reasons read once (eligible is "no reason": asking the roster for both reads them twice a student)
    rost AS MATERIALIZED (SELECT x.programme_code, x.programme, x.curriculum, x.reasons
                            FROM v CROSS JOIN LATERAL registration.siwes_roster(v.session) x),
    ros AS (SELECT r.programme_code, count(*) FILTER (WHERE cardinality(r.reasons) = 0) AS eligible FROM rost r GROUP BY r.programme_code),
    -- V802: the curricula of the configured programmes' students at the level each takes SIWES at (was 300)
    grp AS MATERIALIZED (   -- each configured programme's curricula and levels held by its students in study, the SIWES level read once for each
        SELECT k.programme_code, k.curriculum, k.current_level, registration.siwes_slot_level(k.programme_code, k.curriculum) AS lvl
          FROM (SELECT DISTINCT s.programme_code, s.curriculum_version AS curriculum, s.current_level FROM v
                  JOIN registration.siwes_programme sp ON sp.session = v.session
                  JOIN people.student s ON s.programme_code = sp.programme_code AND s.status IN ('ACTIVE', 'PROBATION')
                                       AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE')) k),
    keys AS (SELECT sc.programme_code, sc.curriculum FROM registration.siwes_course sc
             UNION
             SELECT g.programme_code, g.curriculum FROM grp g WHERE g.current_level = g.lvl),
    -- V802: for a programme not yet taking part, the levels its structure carries a live Second Semester SIWES course at (300 or above), and
    -- whether any of them is an attachment semester
    lev AS (SELECT co.programme_code, array_agg(DISTINCT co.level ORDER BY co.level) AS levels
              FROM catalogue.course_offer co JOIN catalogue.course c ON c.code = co.course_code
             WHERE co.level >= 300 AND c.industrial_training AND c.state <> 'ENDED' AND catalogue.runs_in(c.semester, c.both_semesters, 2)
             GROUP BY co.programme_code)
    SELECT jsonb_build_object(
        'session', v.session,
        'period', registration.siwes_period_json(v.session),
        'programmes', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                       'code', p.code, 'name', p.name, 'departmentCode', d.code, 'department', d.name, 'facultyCode', fa.code, 'faculty', fa.name,
                       'eligible', coalesce(ros.eligible, 0),
                       'course', registration.siwes_course_json(registration.siwes_course_of(p.code, NULL), p.code),
                       -- V776: how the course is known (SET on the desk, or recognised: STRUCTURE, DEPARTMENT); with none, the course the
                       -- catalogue now gives the programme (found: one press takes it) or the several it offers (choices)
                       'source', registration.siwes_course_source(p.code, NULL),
                       'found', po.o->'found',
                       'choices', po.o->'choices',
                       'elsewhere', po.o->'elsewhere',
                       'curricula', coalesce((SELECT jsonb_agg(jsonb_build_object('curriculum', k.curriculum,
                                                                                  'mapped', EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = p.code
                                                                                                       AND sc.curriculum IS NOT DISTINCT FROM k.curriculum),
                                                                                  'course', registration.siwes_course_json(registration.siwes_course_of(p.code, k.curriculum), p.code),
                                                                                  'source', registration.siwes_course_source(p.code, k.curriculum),
                                                                                  'found', ko.o->'found',
                                                                                  'choices', ko.o->'choices',
                                                                                  'elsewhere', ko.o->'elsewhere',
                                                                                  -- V802: the level the curriculum takes SIWES at, and what binding holds there
                                                                                  'level', registration.siwes_slot_level(p.code, k.curriculum),
                                                                                  'load', registration.siwes_semester_load(p.code, registration.siwes_slot_level(p.code, k.curriculum)))
                                                         ORDER BY k.curriculum NULLS FIRST)
                                                FROM keys k CROSS JOIN LATERAL (SELECT registration.siwes_course_offer(p.code, k.curriculum) AS o) ko   -- V776: what the catalogue offers, read once
                                               WHERE k.programme_code = p.code), '[]'::jsonb))
                       || registration.siwes_semester_load(p.code)   -- V776: attachment (V503's SIWES semester), otherRequired {courses, units}; V802: level
                       ORDER BY p.name)
              FROM registration.siwes_programme sp
              JOIN ref.programme p ON p.code = sp.programme_code
              LEFT JOIN ref.department d ON d.code = p.dept_code
              LEFT JOIN ref.faculty fa ON fa.code = coalesce(d.faculty_code, p.faculty_code)
              LEFT JOIN ros ON ros.programme_code = p.code
              LEFT JOIN LATERAL (SELECT registration.siwes_course_offer(p.code, NULL) AS o) po ON true   -- V776: what the catalogue offers, read once
             WHERE sp.session = v.session), '[]'::jsonb),
        'candidates', coalesce((
            SELECT jsonb_agg(jsonb_build_object('code', p.code, 'name', p.name,
                                                -- V802: an attachment semester at any level the programme takes SIWES at, and those levels
                                                'attachment', EXISTS (SELECT 1 FROM unnest(coalesce(lv.levels, ARRAY[300])) l(level)
                                                                       WHERE registration.siwes_units(p.code, l.level, 2) IS NOT NULL),
                                                'levels', to_jsonb(coalesce(lv.levels, '{}'::integer[]))) ORDER BY p.name)
              FROM ref.programme p
              LEFT JOIN lev lv ON lv.programme_code = p.code
             WHERE p.category = 'UNDER GRADUATE' AND NOT p.archived
               AND NOT EXISTS (SELECT 1 FROM registration.siwes_programme sp WHERE sp.session = v.session AND sp.programme_code = p.code)), '[]'::jsonb),
        -- V776: the SIWES courses of the catalogue, and the cohorts of the configured programmes no live SIWES course reaches (of
        -- them, "paid" have paid or registered: they stay bound and wait for the course to register; the rest are not bound)
        'siwesCourses', registration.siwes_course_list(),
        'unreached', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                          'programmeCode', q.programme_code, 'programme', q.programme, 'curriculum', q.curriculum, 'students', q.n,
                                          'level', registration.siwes_slot_level(q.programme_code, q.curriculum),
                                          'paid', (SELECT count(*) FROM registration.siwes_in_use_students(v.session, q.programme_code) u
                                                    WHERE u.curriculum IS NOT DISTINCT FROM q.curriculum),
                                          'found', qo.o->'found', 'choices', qo.o->'choices', 'elsewhere', qo.o->'elsewhere')
                                        ORDER BY q.programme, q.curriculum)
                                 FROM (SELECT r.programme_code, r.programme, r.curriculum, count(*) AS n FROM rost r
                                        WHERE 'NO_COURSE' = ANY (r.reasons) AND r.reasons <@ ARRAY['NO_COURSE', 'NO_PERIOD']
                                        GROUP BY r.programme_code, r.programme, r.curriculum) q
                                 CROSS JOIN LATERAL (SELECT registration.siwes_course_offer(q.programme_code, q.curriculum, true) AS o) qo), '[]'::jsonb),
        'fee', (SELECT jsonb_build_object('amount', f.amount, 'state', f.state) FROM finance.siwes_fee f WHERE f.session = v.session),
        'sessions', coalesce((SELECT jsonb_agg(a.name ORDER BY a.name DESC) FROM policy.academic_session a
                               WHERE a.state <> 'CANCELLED' AND a.merged_into IS NULL), '[]'::jsonb))
      FROM v;
$$;

-- ── 5 · registering the bound semester at the student's level; the unit rule; the eligibility's level ─────────────────────────────────
DO $v802_register$
DECLARE d text := replace(pg_get_functiondef('registration.siwes_register(uuid)'::regprocedure), E'\r', '');
        a1 text := $a$VALUES (gen_random_uuid(), p_student, v_session, 2, 300, 'DRAFT')$a$;
        b1 text := $b$VALUES (gen_random_uuid(), p_student, v_session, 2, s.current_level, 'DRAFT')   -- V802: the student's level (SIWES binds them at it)$b$;
        a2 text := $a$v_units := coalesce(catalogue.units_for(v_code, s.programme_code, 300), (SELECT k.units FROM catalogue.course k WHERE k.code = v_code));$a$;
        b2 text := $b$v_units := coalesce(catalogue.units_for(v_code, s.programme_code, registration.siwes_slot_level(s.programme_code, s.curriculum_version)),   -- V802: at the programme's SIWES level
                      (SELECT k.units FROM catalogue.course k WHERE k.code = v_code));$b$;
        a3 text := $a$VALUES (p_student, v_session, 300, 2, r.id, v_off, v_code,$a$;
        b3 text := $b$VALUES (p_student, v_session, registration.siwes_slot_level(s.programme_code, s.curriculum_version), 2, r.id, v_off, v_code,   -- V802: the level SIWES binds at$b$;
        c1 int; c2 int; c3 int;
BEGIN
    IF position('-- V802: the student''s level (SIWES binds them at it)' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    c2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
    c3 := (length(d) - length(replace(d, a3, ''))) / length(a3);
    IF c1 <> 1 OR c2 <> 1 OR c3 <> 1 THEN
        RAISE EXCEPTION 'V802: registration.siwes_register is not as it was read (the anchors are there %, % and % times)', c1, c2, c3;
    END IF;
    EXECUTE replace(replace(replace(d, a1, b1), a2, b2), a3, b3);
END $v802_register$;

DO $v802_units$
DECLARE d text := replace(pg_get_functiondef('registration.unit_rule_base(uuid,integer,text,integer)'::regprocedure), E'\r', '');
        a0 text := $a$THEN (SELECT coalesce(catalogue.units_for(k.code, st.programme_code, 300), k.units)$a$;
        b0 text := $b$THEN (SELECT coalesce(catalogue.units_for(k.code, st.programme_code, p_level), k.units)   -- V802: at the registration's level (the programme's SIWES level)$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('-- V802: at the registration''s level' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V802: registration.unit_rule_base is not as it was read (the SIWES units: the anchor is there % times)', c; END IF;
END $v802_units$;

DO $v802_elig$
DECLARE d text := replace(pg_get_functiondef('registration.siwes_eligibility(uuid,text)'::regprocedure), E'\r', '');
        a0 text := $a$        'level', CASE WHEN v_mode = 'COURSE' THEN NULL::integer ELSE registration.siwes_level(p_student, v_session) END,$a$;
        b0 text := $b$        'level', CASE WHEN v_mode = 'COURSE' THEN NULL::integer ELSE registration.siwes_level(p_student, v_session) END,
        -- V802: the level at which the student's programme takes SIWES, for their curriculum (300, 400 or 500)
        'siwesLevel', registration.siwes_slot_level(s.programme_code, s.curriculum_version),$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('''siwesLevel''' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V802: registration.siwes_eligibility is not as it was read (the level: the anchor is there % times)', c; END IF;
END $v802_elig$;

-- ── 6 · a student a session behind, included by the Academic Office ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS registration.siwes_allowance (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id    uuid NOT NULL REFERENCES people.student(id) ON DELETE CASCADE,
    session       text NOT NULL REFERENCES policy.academic_session(name),
    course_code   text NOT NULL REFERENCES catalogue.course(code) ON UPDATE CASCADE ON DELETE CASCADE,
    reason        text NOT NULL CONSTRAINT ck_siwes_allowance_reason CHECK (length(btrim(reason)) >= 3),
    set_by        uuid NOT NULL,
    set_office    text NOT NULL,
    set_at        timestamptz NOT NULL DEFAULT now(),
    ended_at      timestamptz,
    ended_by      uuid,
    ended_office  text,
    end_reason    text,
    CONSTRAINT ck_siwes_allowance_end CHECK ((ended_at IS NULL) = (ended_by IS NULL) AND (ended_at IS NULL OR length(btrim(coalesce(end_reason, ''))) >= 3))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_siwes_allowance ON registration.siwes_allowance (student_id, session, course_code) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_siwes_allowance_session ON registration.siwes_allowance (session) WHERE ended_at IS NULL;
COMMENT ON TABLE registration.siwes_allowance IS
  'V802: a student the Academic Office includes for a session''s SIWES fee — one whose SIWES course lies below their level now (a deferment on the old portal or the portal, a step down) and who holds it nowhere, owes no failed attempt of it and whose level''s structure carries none: the course is in reach (registration.siwes_reach: ALLOWED), so the student pays on the SIWES page and registers it on Course Registration. Ended, never deleted (ended_at, with why).';
DO $v802_audit$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'registration.siwes_allowance'::regclass AND tgname LIKE 'trg_audit%') THEN
        PERFORM audit.attach('registration.siwes_allowance');
    END IF;
END $v802_audit$;
GRANT SELECT ON registration.siwes_allowance TO app_auditor, app_reporting;

/* the SIWES courses a portal deferment set aside that are due now: still set aside (people.deferred_courses: DEFERRED — not registered since,
   not completed), the deferment over (due), set aside in a session before this one or its First Semester; cheap first, for a student with none */
CREATE OR REPLACE FUNCTION registration.siwes_deferred(p_student uuid, p_session text) RETURNS TABLE(course_code text, units integer) LANGUAGE sql STABLE AS $$
    SELECT d.course_code, d.units
      FROM people.deferred_courses(p_student) d
      JOIN catalogue.course c ON c.code = d.course_code AND c.industrial_training AND c.state <> 'ENDED'
     WHERE EXISTS (SELECT 1 FROM people.deferred_course x JOIN catalogue.course k ON k.code = x.course_code AND k.industrial_training
                    WHERE x.student_id = p_student)
       AND d.status = 'DEFERRED' AND d.due
       AND (d.original_session < p_session OR (d.original_session = p_session AND d.original_semester = 1));
$$;
COMMENT ON FUNCTION registration.siwes_deferred(uuid, text) IS
  'V802: the SIWES courses a portal deferment set aside that are due in the session — still set aside (people.deferred_courses: DEFERRED), the deferment over, set aside before the session or in its First Semester. In reach of the fee (registration.siwes_reach: DEFERRED).';

/* the student's reach of the fee (V777), with two more: a course the Academic Office includes the student for (ALLOWED) and a SIWES course a
   portal deferment set aside and now due (DEFERRED); a course of either already passed is read as passed, as a structure's is */
CREATE OR REPLACE FUNCTION registration.siwes_reach(p_student uuid, p_session text)
RETURNS TABLE(course_code text, title text, units integer, level integer, semester integer, basis text, state text, why text, held boolean, passed boolean)
LANGUAGE sql STABLE AS $$
    WITH s AS (
        SELECT st.id, st.programme_code, st.curriculum_version, st.current_level
          FROM people.student st
         WHERE st.id = p_student AND registration.siwes_fee_judged(st.id, p_session)),
    h AS (
        SELECT c.code, e.units, cr.level, cr.semester
          FROM s
          JOIN registration.course_registration cr ON cr.student_id = s.id AND cr.session = p_session
          JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                   -- V791: a stale carry-over (cleared before the registration, no mark) is not held
                                   AND (e.entry_type <> 'CARRYOVER' OR e.added_as IS NOT NULL OR e.support_override_at IS NOT NULL
                                        OR NOT registration.carryover_entry_stale(s.id, cr.session, cr.semester, e.offering_id))
          JOIN catalogue.offering o ON o.id = e.offering_id
          JOIN catalogue.course c ON c.code = o.course_code AND c.industrial_training AND c.state <> 'ENDED'),
    owed AS (
        SELECT c.code, k.units, c.level, c.semester
          FROM s
         CROSS JOIN LATERAL registration.carryovers(s.id) k
          JOIN catalogue.course c ON c.code = k.course_code AND c.industrial_training AND c.state <> 'ENDED'),
    -- V802: a SIWES course a portal deferment set aside, still set aside (not registered since, not completed) and due (the deferment over),
    -- as the registration menu reads it (people.deferred_courses)
    dfr AS (
        SELECT c.code, x.units, coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level) AS level, c.semester
          FROM s
          CROSS JOIN LATERAL registration.siwes_deferred(s.id, p_session) x
          JOIN catalogue.course c ON c.code = x.course_code),
    -- V802: a course the Academic Office includes the student for, in the session (registration.siwes_allowance)
    alw AS (
        SELECT c.code, coalesce(catalogue.units_for(c.code, s.programme_code, registration.siwes_course_level(s.programme_code, c.code)), c.units) AS units,
               coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level) AS level, c.semester
          FROM s
          JOIN registration.siwes_allowance a ON a.student_id = s.id AND a.session = p_session AND a.ended_at IS NULL
          JOIN catalogue.course c ON c.code = a.course_code AND c.industrial_training AND c.state <> 'ENDED'),
    str AS (
        SELECT c.code, coalesce(co.units, c.units) AS units, co.level, c.semester
          FROM s
          JOIN catalogue.course_offer co ON co.programme_code = s.programme_code AND co.level = s.current_level
          JOIN catalogue.course c ON c.code = co.course_code AND c.industrial_training AND c.state <> 'ENDED'
         WHERE c.curriculum IS NULL OR s.curriculum_version IS NULL OR c.curriculum = s.curriculum_version OR registration.curriculum_open()),
    u AS (
        SELECT h.code, h.units, h.level, h.semester, 'HELD'::text AS why, 1 AS rk FROM h
        UNION ALL SELECT owed.code, owed.units, owed.level, owed.semester, 'CARRYOVER', 2 FROM owed
        UNION ALL SELECT dfr.code, dfr.units, dfr.level, dfr.semester, 'DEFERRED', 3 FROM dfr
        UNION ALL SELECT alw.code, alw.units, alw.level, alw.semester, 'ALLOWED', 4 FROM alw
        UNION ALL SELECT str.code, str.units, str.level, str.semester, 'STRUCTURE', 5 FROM str),
    d AS (SELECT DISTINCT ON (u.code) u.* FROM u ORDER BY u.code, u.rk)
    SELECT c.code, c.title, d.units, coalesce(d.level, c.level), coalesce(d.semester, c.semester),
           (SELECT o2.basis FROM catalogue.course_offer o2, s WHERE o2.course_code = c.code AND o2.programme_code = s.programme_code ORDER BY o2.level LIMIT 1),
           c.state, d.why, d.why = 'HELD',
           d.why IN ('STRUCTURE', 'DEFERRED', 'ALLOWED') AND EXISTS (
               SELECT 1 FROM registration.course_registration r2
                 JOIN registration.entry e2 ON e2.registration_id = r2.id AND e2.status IN ('REGISTERED', 'APPROVED')
                 JOIN catalogue.offering o3 ON o3.id = e2.offering_id AND o3.course_code = c.code
                WHERE r2.student_id = p_student AND r2.status IN ('APPROVED', 'LOCKED') AND r2.session < p_session
                  AND EXISTS (SELECT 1 FROM assessment.course_final(r2.student_id, o3.id) cf
                               WHERE cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0))
      FROM d JOIN catalogue.course c ON c.code = d.code
     ORDER BY coalesce(d.semester, c.semester), coalesce(d.level, c.level), c.code;
$$;

/* the student's SIWES page is in the menu where the Academic Office includes them for the current session, or where a portal deferment set a
   SIWES course aside (cheap first: the student a fee subject) */
CREATE OR REPLACE FUNCTION registration.siwes_allowed_area(p_student uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT registration.siwes_fee_subject(p_student)
       AND (EXISTS (SELECT 1 FROM registration.siwes_allowance a
                     WHERE a.student_id = p_student AND a.ended_at IS NULL AND a.session = people.student_current_session(p_student))
            OR EXISTS (SELECT 1 FROM registration.siwes_deferred(p_student, people.student_current_session(p_student))));
$$;

DO $v802_area$
DECLARE d text := replace(pg_get_functiondef('registration.siwes_area(uuid)'::regprocedure), E'\r', '');
        a0 text := $a$        OR registration.siwes_at_level(p_student)$a$;
        b0 text := $b$        -- V802: a student the Academic Office includes for the session (a deferment, a step down), or whose deferment set a SIWES course aside
        OR registration.siwes_allowed_area(p_student)
        OR registration.siwes_at_level(p_student)$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('registration.siwes_allowed_area(p_student)' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V802: registration.siwes_area is not as it was read (the level reach: the anchor is there % times)', c; END IF;
END $v802_area$;

CREATE OR REPLACE FUNCTION registration.siwes_fee_refusal(p_student uuid, p_session text, p_course text) RETURNS text LANGUAGE sql STABLE AS $$
    SELECT CASE
        WHEN NOT registration.siwes_fee_open(p_session)
            THEN 'SIWES_FEE_NOT_SET: the Bursary has not published the SIWES registration fee for ' || p_session
                 || '; ' || p_course || ' is registered once it is published and paid'
        WHEN NOT (registration.siwes_eligible(p_student, p_session) OR registration.siwes_in_reach(p_student, p_session))
            THEN 'SIWES_NOT_IN_REACH: ' || p_course || ' is a SIWES course and carries the SIWES registration fee for ' || p_session
                 || ', but your programme carries no SIWES course at your level, so the fee cannot be paid for it'
                 -- V802: a student a session behind is included by the Academic Office
                 || '; a student whose SIWES course lies below their level (a deferment, a step down) is included by the Academic Office'
        ELSE 'SIWES_UNPAID: the SIWES registration fee for ' || p_session || ' is not paid; ' || p_course || ' is registered once it is'
    END;
$$;

DO $v802_hint$
DECLARE d text := replace(pg_get_functiondef('registration.entry_siwes_only()'::regprocedure), E'\r', '');
        a0 text := $a$WHEN 'SIWES_NOT_IN_REACH' THEN 'Your programme carries no SIWES course at your level; the Academic Office adds the course to the programme, then the SIWES registration fee is paid and the course registered.'$a$;
        b0 text := $b$WHEN 'SIWES_NOT_IN_REACH' THEN 'Your programme carries no SIWES course at your level; the Academic Office adds the course to the programme, or includes you on the SIWES desk when your SIWES course lies below your level (a deferment, a step down); then the SIWES registration fee is paid and the course registered.'$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('includes you on the SIWES desk' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V802: registration.entry_siwes_only is not as it was read (the hint: the anchor is there % times)', c; END IF;
END $v802_hint$;

CREATE OR REPLACE FUNCTION registration.siwes_allowance_json(p_id uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT jsonb_build_object(
               'id', a.id, 'studentId', s.id, 'matricNo', coalesce(s.matric_no, s.admission_no),
               'name', upper(btrim(s.surname)) || coalesce(', ' || nullif(btrim(s.other_names), ''), ''),
               'programmeCode', s.programme_code, 'programme', pr.name, 'departmentCode', pr.dept_code,
               'facultyCode', (SELECT coalesce(dp.faculty_code, pr.faculty_code) FROM ref.department dp WHERE dp.code = pr.dept_code),
               'level', s.current_level, 'curriculum', s.curriculum_version,
               'session', a.session,
               'course', jsonb_build_object('code', c.code, 'title', c.title, 'state', c.state, 'marked', c.industrial_training,
                                            'level', coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level), 'semester', c.semester),
               'reason', a.reason, 'setAt', a.set_at, 'setOffice', a.set_office, 'setBy', finance.siwes_person_name(a.set_by),
               'endedAt', a.ended_at, 'endedOffice', a.ended_office, 'endedBy', finance.siwes_person_name(a.ended_by), 'endReason', a.end_reason,
               'paid', EXISTS (SELECT 1 FROM finance.siwes_paid(s.id, a.session)),
               'held', EXISTS (SELECT 1 FROM registration.course_registration cr
                                 JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                 JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = a.course_code
                                WHERE cr.student_id = s.id AND cr.session = a.session))
      FROM registration.siwes_allowance a
      JOIN people.student s ON s.id = a.student_id
      LEFT JOIN ref.programme pr ON pr.code = s.programme_code
      JOIN catalogue.course c ON c.code = a.course_code
     WHERE a.id = p_id;
$$;

/* the Academic Office includes a student for their current session's SIWES fee: an undergraduate in study (not CCE) whom SIWES does not bind,
   for a live SIWES course of their programme (its structure carries it, or it is set as its SIWES course) that they have not passed and that
   is not in their reach already */
/* a published pass of the course in a registration of the student before the session (the test registration.siwes_reach applies to a course of
   its structure, read for any course) */
CREATE OR REPLACE FUNCTION registration.siwes_course_passed(p_student uuid, p_course text, p_session text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM registration.course_registration r2
                     JOIN registration.entry e2 ON e2.registration_id = r2.id AND e2.status IN ('REGISTERED', 'APPROVED')
                     JOIN catalogue.offering o3 ON o3.id = e2.offering_id AND o3.course_code = p_course
                    WHERE r2.student_id = p_student AND r2.status IN ('APPROVED', 'LOCKED') AND r2.session < p_session
                      AND EXISTS (SELECT 1 FROM assessment.course_final(r2.student_id, o3.id) cf
                                   WHERE cf.stage = 'PUBLISHED' AND cf.outcome = 'GRADED' AND cf.points > 0));
$$;

DROP FUNCTION IF EXISTS registration.siwes_allow(uuid, text, text);
CREATE OR REPLACE FUNCTION registration.siwes_allow(p_student uuid, p_course text, p_reason text, p_session text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_raw text := regexp_replace(upper(btrim(coalesce(p_course, ''))), '\s+', ' ', 'g'); s people.student; c catalogue.course;
        v_session text; v_id uuid; v_level int;
BEGIN
    PERFORM registration.siwes_office();
    IF length(btrim(coalesce(p_reason, ''))) < 3 THEN
        RAISE EXCEPTION 'SIWES_ALLOW_REASON: say why the student is included (a deferment, a step down), in a few words' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO s FROM people.student WHERE id = p_student;
    IF s.id IS NULL THEN RAISE EXCEPTION 'SIWES_NO_STUDENT: no such student' USING ERRCODE = 'P0002'; END IF;
    IF NOT registration.siwes_fee_subject(s.id) THEN
        RAISE EXCEPTION 'SIWES_ALLOW_STUDENT: % is not an undergraduate in study (or is of the Centre for Continuing Education); the SIWES fee is not theirs', coalesce(s.matric_no, s.admission_no)
            USING ERRCODE = '23514';
    END IF;
    v_session := people.student_current_session(s.id);
    PERFORM registration.siwes_session_ok(v_session);
    -- the session the desk shows is the student's own: an inclusion is for the session that is theirs
    IF nullif(btrim(coalesce(p_session, '')), '') IS NOT NULL AND btrim(p_session) IS DISTINCT FROM v_session THEN
        RAISE EXCEPTION 'SIWES_ALLOW_SESSION: the student''s session is %, not %; a student is included for the session that is theirs', v_session, btrim(p_session)
            USING ERRCODE = '23514', HINT = 'Choose the session ' || v_session || ' on the desk.';
    END IF;
    SELECT * INTO c FROM catalogue.course WHERE code = coalesce(catalogue.resolve_course_code(v_raw), v_raw);
    IF c.code IS NULL OR NOT c.industrial_training OR c.state = 'ENDED' THEN
        RAISE EXCEPTION 'SIWES_ALLOW_COURSE: % is not a live SIWES course of the catalogue', coalesce(nullif(v_raw, ''), '(no course)') USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = s.programme_code AND co.course_code = c.code)
       AND NOT EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = s.programme_code AND sc.course_code = c.code) THEN
        RAISE EXCEPTION 'SIWES_ALLOW_COURSE: % is not a SIWES course of the student''s programme (%)', c.code, s.programme_code USING ERRCODE = '23514',
            HINT = 'Include the student for the SIWES course their programme''s structure carries.';
    END IF;
    -- the same inclusion again changes nothing (its course is in reach by it now)
    SELECT a.id INTO v_id FROM registration.siwes_allowance a
     WHERE a.student_id = s.id AND a.session = v_session AND a.course_code = c.code AND a.ended_at IS NULL;
    IF v_id IS NOT NULL THEN RETURN registration.siwes_allowance_json(v_id); END IF;
    IF registration.siwes_applies(s.id, v_session) THEN
        RAISE EXCEPTION 'SIWES_ALLOW_NOT_NEEDED: SIWES binds the student''s Second Semester of %; their SIWES course is registered on the SIWES page', v_session
            USING ERRCODE = '23514';
    END IF;
    -- a course below the student's level now: a course at or above it is their level's (in reach as it is) or not yet theirs (Course
    -- Registration would refuse it: REG_HIGHER_LEVEL)
    v_level := coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level);
    IF v_level >= s.current_level THEN
        RAISE EXCEPTION 'SIWES_ALLOW_LEVEL: % is taken at % Level and the student is at % Level; a student is included for a SIWES course below their level', c.code, v_level, s.current_level
            USING ERRCODE = '23514';
    END IF;
    IF registration.siwes_course_passed(s.id, c.code, v_session) THEN
        RAISE EXCEPTION 'SIWES_ALLOW_PASSED: the student has passed %', c.code USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM registration.siwes_reach(s.id, v_session) x WHERE x.course_code = c.code AND NOT x.passed) THEN
        RAISE EXCEPTION 'SIWES_ALLOW_NOT_NEEDED: % is in the student''s reach already (held, owed, deferred or at their level); they pay and register it as it is', c.code
            USING ERRCODE = '23514';
    END IF;
    INSERT INTO registration.siwes_allowance (student_id, session, course_code, reason, set_by, set_office)
    VALUES (s.id, v_session, c.code, btrim(p_reason), coalesce(who, '00000000-0000-0000-0000-000000000000'), coalesce(v_office, 'academic'))
    ON CONFLICT (student_id, session, course_code) WHERE ended_at IS NULL DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
        SELECT a.id INTO v_id FROM registration.siwes_allowance a
         WHERE a.student_id = s.id AND a.session = v_session AND a.course_code = c.code AND a.ended_at IS NULL;
    END IF;
    RETURN registration.siwes_allowance_json(v_id);
END $$;
COMMENT ON FUNCTION registration.siwes_allow(uuid, text, text, text) IS
  'V802: the Academic Office (academic, registrar, dregistrar, super) includes a student for their current session''s SIWES fee (p_session, when given, must be that session: SIWES_ALLOW_SESSION) — an undergraduate in study, not CCE, whom SIWES does not bind, for a live SIWES course of their programme below their level now (SIWES_ALLOW_LEVEL), not passed and not in their reach already (SIWES_ALLOW_REASON, SIWES_ALLOW_STUDENT, SIWES_ALLOW_COURSE, SIWES_ALLOW_NOT_NEEDED, SIWES_ALLOW_PASSED). The course is then in reach (registration.siwes_reach: ALLOWED): the student pays on the SIWES page and registers it on Course Registration. The same again changes nothing.';

/* an inclusion ended (never deleted): the student is no longer in reach of that course by it. A payment made meanwhile stands (a payment is
   never lost; the fee gate accepts a SIWES course once paid) */
CREATE OR REPLACE FUNCTION registration.siwes_allowance_end(p_id uuid, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
        a registration.siwes_allowance;
BEGIN
    PERFORM registration.siwes_office();
    IF length(btrim(coalesce(p_reason, ''))) < 3 THEN
        RAISE EXCEPTION 'SIWES_ALLOW_REASON: say why the inclusion ends, in a few words' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO a FROM registration.siwes_allowance WHERE id = p_id FOR UPDATE;
    IF a.id IS NULL THEN RAISE EXCEPTION 'SIWES_ALLOW_UNKNOWN: no such inclusion' USING ERRCODE = 'P0002'; END IF;
    IF a.ended_at IS NOT NULL THEN
        RAISE EXCEPTION 'SIWES_ALLOW_ENDED: the inclusion ended on % (%)', a.ended_at::date, a.end_reason USING ERRCODE = '23514';
    END IF;
    UPDATE registration.siwes_allowance SET ended_at = now(), ended_by = coalesce(who, '00000000-0000-0000-0000-000000000000'),
           ended_office = coalesce(v_office, 'academic'), end_reason = btrim(p_reason)
     WHERE id = a.id;
    RETURN registration.siwes_allowance_json(a.id);
END $$;

CREATE OR REPLACE FUNCTION registration.siwes_allowances(p_session text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    SELECT coalesce(jsonb_agg(registration.siwes_allowance_json(a.id) ORDER BY a.ended_at IS NOT NULL, a.set_at DESC), '[]'::jsonb)
      FROM registration.siwes_allowance a WHERE a.session = p_session;
$$;

/* the students the record suggests the Academic Office includes, in the session that is theirs: an undergraduate in study (not CCE) who paid a
   deferment fee on the old portal or holds a deferment on the portal, whose programme's structure carries a live SIWES course at 300 Level or
   above but below their level now, who has never registered a SIWES course, holds no inclusion, and whom SIWES does not bind — with the course
   suggested (their own curriculum's first, the lowest level) */
CREATE OR REPLACE FUNCTION registration.siwes_allowance_candidates(p_session text) RETURNS jsonb LANGUAGE sql STABLE AS $$
    WITH dfee AS MATERIALIZED (
        SELECT r.student_id, string_agg(DISTINCT r.session, ', ' ORDER BY r.session) AS sessions
          FROM finance.payment_reference r
         WHERE r.purpose ILIKE 'DEFERMENT FEE%' AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL
         GROUP BY r.student_id),
    -- a deferment on the portal that is over (completed, or in force with its return date passed): one only approved is not behind them yet
    dport AS MATERIALIZED (
        SELECT d.student_id, string_agg(DISTINCT d.reference, ', ') AS refs
          FROM people.deferment d
         WHERE d.state = 'COMPLETED' OR (d.state = 'ACTIVE' AND d.return_on IS NOT NULL AND current_date >= d.return_on)
         GROUP BY d.student_id),
    who AS MATERIALIZED (
        SELECT s.id, s.programme_code, s.curriculum_version, s.current_level, f.sessions AS fee_sessions, p.refs AS deferments
          FROM people.student s
          LEFT JOIN dfee f ON f.student_id = s.id
          LEFT JOIN dport p ON p.student_id = s.id
          JOIN ref.programme pr ON pr.code = s.programme_code
         WHERE (f.student_id IS NOT NULL OR p.student_id IS NOT NULL)
           AND s.status IN ('ACTIVE', 'PROBATION') AND pr.category = 'UNDER GRADUATE' AND NOT people.is_postgraduate(s.entry_mode, pr.category)
           AND s.entry_mode IS DISTINCT FROM 'CCE'
           AND people.student_current_session(s.id) = p_session),
    -- the course suggested: the programme's own SIWES course for the student's curriculum (registration.siwes_course_of) where it lies below
    -- their level, else a live course of their structure below it, their own curriculum's first, the lowest level, a live course before one
    -- not live (a BOARD or SENATE course)
    pick AS (
        SELECT DISTINCT ON (w.id) w.*, c.code, c.title, coalesce(registration.siwes_course_level(w.programme_code, c.code), c.level) AS course_level
          FROM who w
          JOIN catalogue.course c ON c.industrial_training AND c.state <> 'ENDED'
         WHERE (c.code = registration.siwes_course_of(w.programme_code, w.curriculum_version)
                OR (EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = w.programme_code AND co.course_code = c.code AND co.level >= 300)
                    AND (c.curriculum IS NULL OR w.curriculum_version IS NULL OR c.curriculum = w.curriculum_version OR registration.curriculum_open())))
           AND coalesce(registration.siwes_course_level(w.programme_code, c.code), c.level) < w.current_level
         ORDER BY w.id, (c.code IS NOT DISTINCT FROM registration.siwes_course_of(w.programme_code, w.curriculum_version)) DESC, (c.state = 'LIVE') DESC,
                  (c.curriculum IS NOT DISTINCT FROM w.curriculum_version) DESC, coalesce(registration.siwes_course_level(w.programme_code, c.code), c.level), c.code)
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'studentId', s.id, 'matricNo', coalesce(s.matric_no, s.admission_no),
               'name', upper(btrim(s.surname)) || coalesce(', ' || nullif(btrim(s.other_names), ''), ''),
               'programmeCode', s.programme_code, 'programme', pr.name, 'departmentCode', pr.dept_code,
               'facultyCode', (SELECT coalesce(dp.faculty_code, pr.faculty_code) FROM ref.department dp WHERE dp.code = pr.dept_code),
               'level', k.current_level, 'curriculum', k.curriculum_version,
               'course', jsonb_build_object('code', k.code, 'title', k.title, 'level', k.course_level),
               'defermentFeeSessions', k.fee_sessions, 'deferments', k.deferments,
               'paid', EXISTS (SELECT 1 FROM finance.siwes_paid(s.id, p_session)),
               -- what the record holds that the office weighs before including: the sessions the student paid SIWES in (the portal's or the old
               -- portal's: they may have taken it there), and whether the portal holds any registration of theirs (the old portal's history is
               -- loaded only in part: no SIWES course on the portal's records is not proof that none was taken)
               'siwesPaidSessions', (SELECT string_agg(DISTINCT r.session, ', ' ORDER BY r.session) FROM finance.payment_reference r
                                      WHERE r.student_id = s.id AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL AND finance.is_siwes_purpose(r.purpose)),
               'portalHistory', EXISTS (SELECT 1 FROM registration.course_registration cr WHERE cr.student_id = s.id))
             ORDER BY pr.name, s.matric_no), '[]'::jsonb)
      FROM pick k
      JOIN people.student s ON s.id = k.id
      LEFT JOIN ref.programme pr ON pr.code = s.programme_code
     WHERE NOT EXISTS (SELECT 1 FROM registration.course_registration cr
                         JOIN registration.entry e ON e.registration_id = cr.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                         JOIN catalogue.offering o ON o.id = e.offering_id
                         JOIN catalogue.course c2 ON c2.code = o.course_code AND c2.industrial_training
                        WHERE cr.student_id = k.id)
       AND NOT EXISTS (SELECT 1 FROM registration.siwes_allowance a WHERE a.student_id = k.id AND a.session = p_session AND a.ended_at IS NULL)
       AND NOT registration.siwes_applies(k.id, p_session)
       -- nor one who can pay the fee already (a SIWES course in their reach, whichever: once paid, the fee covers every SIWES course they register)
       AND NOT registration.siwes_in_reach(k.id, p_session);
$$;
/* one student, as the desk includes them: who they are, their session, whether SIWES binds them, and the live SIWES courses of their programme
   (its structure's, or set as its SIWES course) with the level the programme takes each at, its semester, and whether it is in their reach
   already, passed or included */
CREATE OR REPLACE FUNCTION registration.siwes_allow_options(p_student uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$
    WITH s AS (SELECT st.*, people.student_current_session(st.id) AS session FROM people.student st WHERE st.id = p_student),
    r AS (SELECT x.* FROM s CROSS JOIN LATERAL registration.siwes_reach(s.id, s.session) x)
    SELECT jsonb_build_object(
               'studentId', s.id, 'matricNo', coalesce(s.matric_no, s.admission_no),
               'name', upper(btrim(s.surname)) || coalesce(', ' || nullif(btrim(s.other_names), ''), ''),
               'programmeCode', s.programme_code, 'programme', pr.name, 'departmentCode', pr.dept_code,
               'facultyCode', (SELECT coalesce(dp.faculty_code, pr.faculty_code) FROM ref.department dp WHERE dp.code = pr.dept_code),
               'level', s.current_level, 'curriculum', s.curriculum_version, 'status', s.status, 'session', s.session,
               'subject', registration.siwes_fee_subject(s.id),
               'bound', coalesce(registration.siwes_applies(s.id, s.session), false),
               'courses', coalesce((SELECT jsonb_agg(jsonb_build_object(
                                               'code', c.code, 'title', c.title, 'units', c.units,
                                               'level', coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level),
                                               'semester', c.semester, 'curriculum', c.curriculum,
                                               'inReach', EXISTS (SELECT 1 FROM r WHERE r.course_code = c.code AND NOT r.passed),
                                               'why', (SELECT r.why FROM r WHERE r.course_code = c.code),
                                               'passed', registration.siwes_course_passed(s.id, c.code, s.session),
                                               'included', EXISTS (SELECT 1 FROM registration.siwes_allowance a WHERE a.student_id = s.id AND a.session = s.session
                                                                      AND a.course_code = c.code AND a.ended_at IS NULL),
                                               -- V802: what siwes_allow would say: NOT_BELOW (at or above the student's level), PASSED, IN_REACH,
                                               -- INCLUDED, else null (it can be included)
                                               'refusal', CASE WHEN coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level) >= s.current_level THEN 'NOT_BELOW'
                                                               WHEN registration.siwes_course_passed(s.id, c.code, s.session) THEN 'PASSED'
                                                               WHEN EXISTS (SELECT 1 FROM registration.siwes_allowance a WHERE a.student_id = s.id AND a.session = s.session
                                                                              AND a.course_code = c.code AND a.ended_at IS NULL) THEN 'INCLUDED'
                                                               WHEN EXISTS (SELECT 1 FROM r WHERE r.course_code = c.code AND NOT r.passed) THEN 'IN_REACH' END)
                                           ORDER BY coalesce(registration.siwes_course_level(s.programme_code, c.code), c.level), c.code)
                                      FROM catalogue.course c
                                     WHERE c.industrial_training AND c.state <> 'ENDED'
                                       AND (EXISTS (SELECT 1 FROM catalogue.course_offer co WHERE co.programme_code = s.programme_code AND co.course_code = c.code)
                                            OR EXISTS (SELECT 1 FROM registration.siwes_course sc WHERE sc.programme_code = s.programme_code AND sc.course_code = c.code))),
                                   '[]'::jsonb))
      FROM s LEFT JOIN ref.programme pr ON pr.code = s.programme_code;
$$;

COMMENT ON FUNCTION registration.siwes_allowance_candidates(text) IS
  'V802: the students the record suggests the Academic Office includes for the session''s SIWES fee — in study, a deferment fee paid on the old portal or a deferment on the portal, a SIWES course of their programme below their level now, no SIWES course on the portal''s records, no inclusion, not bound, no SIWES course in their reach — with the course suggested (the programme''s own SIWES course first, a live course first) and what the office weighs (the sessions SIWES was paid in, whether the portal holds their registrations).';
