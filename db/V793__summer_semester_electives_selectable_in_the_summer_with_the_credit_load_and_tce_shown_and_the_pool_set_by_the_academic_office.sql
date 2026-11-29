-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V793 · Electives in the Summer Semester: selectable within the credit load, TCE shown, the pool set by the Academic Office
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's brief of 29 November 2026 (Summer Semester elective course registration): a student registered for the Summer
--  Semester wants to complete their Total Credit Earned (TCE) and should not be kept from the electives their programme offers.
--
--  Why electives were unavailable. registration.summer_selectable (V779, V787) builds the Summer's pool from three sources only: the
--  courses detected as owed (registration.carryovers), the courses the Academic Office names for one student
--  (registration.summer_authorisation) and the programme's structure — and the structure leg excludes every offer whose basis is
--  Elective, Deficiency or Research ("an elective or deficiency course is never offered by the structure", V689). An elective is
--  never a carry-over (a failed elective is an F: V242, V689), so no elective could be in the pool unless the Office authorised it
--  student by student; summer_select then refused it with SUMMER_COURSE_NOT_AVAILABLE. The restriction is a gap in the pool, not a
--  rule of the University: nothing in the registration engine refuses an elective in the third semester.
--
--  What this migration does:
--    · the pool gains a fourth source, registration.summer_elective_pool: the programme's own Elective offers (the programme's
--      approved structure, up to the student's Summer level and the programme's final level, the curriculum and specialisation rules
--      of the structure leg) plus the courses the Academic Office allows for a programme, department, faculty or the whole
--      University and level (registration.summer_elective_rule, ALLOW), less those it withdraws (DENY); never a GST/EPS, SIWES, ended
--      or DMO course; a course whose prerequisites are enforced (V482) and unmet is shown with its reason;
--    · an elective is the selection's own basis (ELECTIVE), confirmed on selection by the pool (verified via ELECTIVE_POOL: there is
--      no "owed" to verify), registered with the entry type ELECTIVE, charged the Summer course fee like any course; the Academic Office
--      may still reject one, and a pass on record takes one back as for any selection;
--    · the credit load: registration.summer_unit_cap is the maximum the existing academic policy gives the student (registration.
--      unit_rule: the level's maximum, the probation ceiling), tightened — never loosened — by the Summer's own maximum
--      (summer_period.max_units); a call that selects an elective is refused when the units already held and the units chosen would
--      exceed it (SUMMER_UNIT_CEILING); a call that selects only owed courses is judged as before, so no existing student loses a course;
--    · TCE: registration.summer_tce reads the TCE the portal already calculates (assessment.student_cumulative to the end of the
--      session's second semester), the applicable requirement, the units held in the Summer (electives apart) and the projection. The
--      requirement is NEVER invented: the Academic Office records it in catalogue.programme_tce_requirement with the reference of the approved
--      document that states it; for a College programme the minimum total credit units the College rules already hold (college.programme_rule) stand where
--      none is recorded; where there is neither the page says so and shows no remainder;
--    · the Academic Office's controls: switch electives off for a Summer, set its credit-unit maximum, allow or deny electives by
--      programme, department, faculty and level, record the TCE requirement of a programme, and read the elective report beside the
--      compulsory one (registration.summer_elective_report); the verification queue already filters on basis.
--
--  Restated, by anchor and presence-checked (each anchor exactly once, so any order with the migrations that read these functions
--  gives the same text): registration.summer_selectable, summer_select, summer_materialize, summer_selection_move, summer_confirmation,
--  summer_summary (each charge line carries its course's basis and how it was confirmed, so an elective is not called "confirmed outstanding" on the fees panel),
--  summer_roster and summer_report (an elective is not counted among the courses the results confirm as owed, nor among the selections with no result).
--  Nothing is rewritten of what a student already holds: no row of summer_selection, summer_charge, an entry or a result is touched.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V793: electives in the Summer Semester', true);

-- ── 0 · the restating helper: every anchor exactly once, or nothing is written ──────────────────────────────────────────────────────
CREATE FUNCTION pg_temp.v793_restate(p_fn regprocedure, p_pairs text[]) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i int; a text; b text; n int;
BEGIN
    FOR i IN 1 .. cardinality(p_pairs) BY 2 LOOP
        a := replace(p_pairs[i], E'\r', ''); b := replace(p_pairs[i + 1], E'\r', '');
        n := (length(d) - length(replace(d, a, ''))) / length(a);
        IF n <> 1 THEN
            RAISE EXCEPTION 'V793: % is not as it was left (anchor % is there % times, once expected: %)', p_fn, (i + 1) / 2, n, left(a, 90);
        END IF;
        d := replace(d, a, b);
    END LOOP;
    EXECUTE d;
END $f$;

-- ── 1 · the schema ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- 1.1 · an elective is a basis of its own, confirmed by the pool
DO $$
DECLARE v_con text; v_n int;
BEGIN
    SELECT count(*), min(c.conname) INTO v_n, v_con FROM pg_constraint c
     WHERE c.conrelid = 'registration.summer_selection'::regclass AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) LIKE '%basis%CARRY_OVER%AUTHORISED%STUDENT_SELECTED%';
    IF v_n <> 1 THEN RAISE EXCEPTION 'V793: the basis check of registration.summer_selection is not as V779 left it (% found)', v_n; END IF;
    EXECUTE format('ALTER TABLE registration.summer_selection DROP CONSTRAINT %I', v_con);
    SELECT count(*), min(c.conname) INTO v_n, v_con FROM pg_constraint c
     WHERE c.conrelid = 'registration.summer_selection'::regclass AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) LIKE '%verified_via%RESULTS%AUTHORISATION%OFFICER%' AND pg_get_constraintdef(c.oid) NOT LIKE '%state%';
    IF v_n <> 1 THEN RAISE EXCEPTION 'V793: the verified_via check of registration.summer_selection is not as V779 left it (% found)', v_n; END IF;
    EXECUTE format('ALTER TABLE registration.summer_selection DROP CONSTRAINT %I', v_con);
    SELECT count(*), min(c.conname) INTO v_n, v_con FROM pg_constraint c
     WHERE c.conrelid = 'registration.summer_charge'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%basis%CARRY_OVER%AUTHORISED%STUDENT_SELECTED%';
    IF v_n <> 1 THEN RAISE EXCEPTION 'V793: the basis check of registration.summer_charge is not as V779 left it (% found)', v_n; END IF;
    EXECUTE format('ALTER TABLE registration.summer_charge DROP CONSTRAINT %I', v_con);
END $$;
ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_summer_selection_basis
    CHECK (basis IN ('CARRY_OVER', 'AUTHORISED', 'STUDENT_SELECTED', 'ELECTIVE'));
ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_summer_selection_via
    CHECK (verified_via IN ('RESULTS', 'AUTHORISATION', 'OFFICER', 'ELECTIVE_POOL'));
ALTER TABLE registration.summer_charge ADD CONSTRAINT ck_summer_charge_basis
    CHECK (basis IS NULL OR basis IN ('CARRY_OVER', 'AUTHORISED', 'STUDENT_SELECTED', 'ELECTIVE'));
-- an elective is confirmed by the pool and by nothing else: the one basis that carries that way of confirming
ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_summer_selection_pool
    CHECK (verified_via IS DISTINCT FROM 'ELECTIVE_POOL' OR (basis = 'ELECTIVE' AND state = 'CONFIRMED_OUTSTANDING'));
-- an elective is never owed (V689): it carries no "where I owe it"
ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_summer_selection_elective_origin
    CHECK (basis <> 'ELECTIVE' OR (original_session IS NULL AND original_semester IS NULL AND original_source IS NULL));
ALTER TABLE registration.summer_charge ADD CONSTRAINT ck_summer_charge_elective_origin
    CHECK (basis IS DISTINCT FROM 'ELECTIVE' OR (original_session IS NULL AND original_semester IS NULL));
COMMENT ON CONSTRAINT ck_summer_selection_basis ON registration.summer_selection IS
  'V793: how a course came in — CARRY_OVER (owed by the results), AUTHORISED (named by the Academic Office), STUDENT_SELECTED (the student''s own choice from the structure) or ELECTIVE (an elective the pool allows).';

-- 1.2 · the Summer's own switches: electives open, and a credit-unit maximum that may only tighten the policy
ALTER TABLE registration.summer_period
    ADD COLUMN electives_open boolean NOT NULL DEFAULT true,
    ADD COLUMN max_units integer CHECK (max_units IS NULL OR max_units BETWEEN 1 AND 60);
COMMENT ON COLUMN registration.summer_period.electives_open IS
  'V793: whether the Summer offers electives (the programme''s own and the Academic Office''s pool); off, no elective is offered. A selection already made stands.';
COMMENT ON COLUMN registration.summer_period.max_units IS
  'V793: the most credit units a student may hold in this Summer once an elective is chosen (NULL: the existing academic policy''s maximum alone). It tightens the policy (registration.unit_rule: the level''s maximum, the probation ceiling), never loosens it.';

-- 1.3 · the elective pool the Academic Office sets: a course allowed or denied for a programme, department, faculty or the University, at a level
CREATE TABLE registration.summer_elective_rule (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session      text NOT NULL REFERENCES policy.academic_session(name),
    course_code  text NOT NULL REFERENCES catalogue.course(code) ON UPDATE CASCADE ON DELETE CASCADE,
    effect       text NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    scope        text NOT NULL CHECK (scope IN ('UNIVERSITY', 'FACULTY', 'DEPARTMENT', 'PROGRAMME')),
    scope_code   text,
    level        integer CHECK (level IS NULL OR (level BETWEEN 100 AND 700 AND level % 100 = 0)),
    reason       text NOT NULL CHECK (length(btrim(reason)) >= 10),
    added_by     uuid NOT NULL, added_office text NOT NULL, added_at timestamptz NOT NULL DEFAULT now(),
    withdrawn_at timestamptz, withdrawn_by uuid, withdrawn_office text, withdrawn_reason text,
    CONSTRAINT ck_elective_rule_scope CHECK ((scope = 'UNIVERSITY') = (scope_code IS NULL)),
    CONSTRAINT ck_elective_rule_withdrawn CHECK ((withdrawn_at IS NULL) = (withdrawn_by IS NULL) AND (withdrawn_at IS NULL OR length(btrim(coalesce(withdrawn_reason, ''))) >= 10))
);
CREATE UNIQUE INDEX uq_summer_elective_rule_live ON registration.summer_elective_rule
    (session, course_code, effect, scope, coalesce(scope_code, ''), coalesce(level, 0)) WHERE withdrawn_at IS NULL;
CREATE INDEX ix_summer_elective_rule_session ON registration.summer_elective_rule (session) WHERE withdrawn_at IS NULL;
COMMENT ON TABLE registration.summer_elective_rule IS
  'V793: the Academic Office''s elective pool for a Summer — a course ALLOWED (a student of the scope, at the level, may select it as an elective though it is not one of their programme''s) or DENIED (withdrawn from the scope, even where the programme offers it) for a programme, department, faculty or the whole University, at one level or at every level. A rule is withdrawn, never deleted; it governs new selections only.';
SELECT audit.attach('registration.summer_elective_rule');

-- 1.4 · the TCE requirement of a programme, as the Academic Office records it from the approved document — the portal holds none, and none is invented
CREATE TABLE catalogue.programme_tce_requirement (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    programme_code text NOT NULL REFERENCES ref.programme(code) ON UPDATE CASCADE ON DELETE CASCADE,
    curriculum  text CHECK (curriculum IS NULL OR curriculum IN ('CCMAS', 'BMAS')),
    tce_units   integer NOT NULL CHECK (tce_units BETWEEN 1 AND 400),
    reference   text NOT NULL CHECK (length(btrim(reference)) >= 3),
    set_by      uuid NOT NULL, set_office text NOT NULL, set_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_programme_tce_requirement UNIQUE NULLS NOT DISTINCT (programme_code, curriculum)
);
COMMENT ON TABLE catalogue.programme_tce_requirement IS
  'V793: the Total Credit Earned a programme requires, as stated by the approved document named in reference, for one curriculum (CCMAS or BMAS) or for every curriculum (NULL; a curriculum''s own row wins). Recorded by the Academic Office; the Summer''s TCE view reads it and never supplies a figure of its own.';
SELECT audit.attach('catalogue.programme_tce_requirement');
-- a programme merge (V574) classes every column that names a programme: the requirement is the programme's own setting, so it moves to the kept
-- programme unless that one already holds a requirement for the same curriculum (which then stays on the archived old code)
INSERT INTO ref.programme_reference (tab, col, policy, note)
VALUES ('catalogue.programme_tce_requirement', 'programme_code', 'MOVE_UNLESS_HELD', 'the Total Credit Earned a programme requires (V793)');

-- ── 2 · the readers ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/* the electives a student may consider for a Summer: the programme's own Elective offers (V663's rule of what a programme binds a student to:
   from the entry level up to the lower of the Summer level and the programme's final level, the curriculum and specialisation of the structure)
   and the courses the Academic Office ALLOWS for the student's programme, department, faculty or the University at the student's level, less
   those it DENIES; never a GST/EPS, SIWES, DMO or ended course. blocked says why a course listed may not be taken (ELECTIVE_PREREQUISITE
   where prerequisites are enforced and unmet). Nothing is returned for a student with no Summer, or where the Summer's electives are off. */
CREATE FUNCTION registration.summer_elective_pool(p_student uuid, p_session text)
RETURNS TABLE(course_code text, lvl integer, origin text, blocked text)
LANGUAGE plpgsql STABLE SET jit = off AS $$
DECLARE s record; per registration.summer_period; v_level int; v_final int; v_dept text; v_fac text; v_enf boolean;
BEGIN
    SELECT st.id, st.programme_code, st.entry_level, st.curriculum_track INTO s FROM people.student st WHERE st.id = p_student;
    IF s.id IS NULL THEN RETURN; END IF;
    SELECT * INTO per FROM registration.summer_period WHERE session = p_session;
    IF NOT FOUND OR NOT per.electives_open THEN RETURN; END IF;
    v_level := registration.summer_level(p_student);
    v_final := coalesce(finance.final_level(s.programme_code), 400);
    SELECT pr.dept_code, coalesce(d.faculty_code, pr.faculty_code) INTO v_dept, v_fac
      FROM ref.programme pr LEFT JOIN ref.department d ON d.code = pr.dept_code WHERE pr.code = s.programme_code;
    v_enf := registration.prerequisite_mode() = 'ENFORCED';
    RETURN QUERY
    WITH own AS (
        SELECT co.course_code AS code, min(co.level) AS lv
          FROM catalogue.course_offer co CROSS JOIN registration.flex_rule() pol
         WHERE co.programme_code = s.programme_code AND co.basis = 'Elective'
           AND co.level >= coalesce(s.entry_level, 100) AND co.level <= least(v_final, v_level)
           AND (pol.curriculum_open OR co.track IS NULL OR s.curriculum_track IS NULL OR co.track = s.curriculum_track)
           AND (NOT EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x WHERE x.course_code = co.course_code AND x.programme_code = co.programme_code AND x.level = co.level)
                OR EXISTS (SELECT 1 FROM catalogue.course_offer_specialisation x JOIN people.student_specialisation ss ON ss.specialisation_id = x.specialisation_id AND ss.student_id = p_student
                            WHERE x.course_code = co.course_code AND x.programme_code = co.programme_code AND x.level = co.level))
         GROUP BY co.course_code),
    -- a rule names a programme by the code it had when the rule was made: a programme merged into another, or given a new code (ref.programme_alias, V574, V716),
    -- is still the one the rule names
    rules AS (
        SELECT r.course_code AS code, r.effect FROM registration.summer_elective_rule r
         WHERE r.session = p_session AND r.withdrawn_at IS NULL AND (r.level IS NULL OR r.level = v_level)
           AND (r.scope = 'UNIVERSITY'
                OR (r.scope = 'FACULTY' AND r.scope_code = v_fac)
                OR (r.scope = 'DEPARTMENT' AND r.scope_code = v_dept)
                OR (r.scope = 'PROGRAMME' AND (r.scope_code = s.programme_code
                                               OR r.scope_code IN (SELECT a.alias_code FROM ref.programme_alias a WHERE a.programme_code = s.programme_code AND a.ended_at IS NULL))))),
    cand AS (
        SELECT o.code, o.lv, 'PROGRAMME'::text AS origin FROM own o
        UNION ALL
        SELECT r.code, NULL::int, 'POOL' FROM rules r WHERE r.effect = 'ALLOW' AND r.code NOT IN (SELECT o.code FROM own o)),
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
                WHEN EXISTS (SELECT 1 FROM catalogue.course_twin t
                               JOIN registration.summer_charge ch ON ch.student_id = p_student AND ch.session = p_session AND ch.kind = 'COURSE' AND ch.state <> 'CANCELLED'
                                                                 AND ch.course_code = CASE WHEN t.bsu_code = c.code THEN t.moau_code ELSE t.bsu_code END
                              WHERE t.unlinked_at IS NULL AND c.code IN (t.bsu_code, t.moau_code)) THEN 'ELECTIVE_TWIN_HELD'
                WHEN v_enf AND coalesce(cardinality(registration.prerequisites_unmet(p_student, c.code)), 0) > 0 THEN 'ELECTIVE_PREREQUISITE' END
      FROM cand c JOIN catalogue.course k ON k.code = c.code
     WHERE NOT EXISTS (SELECT 1 FROM rules x WHERE x.code = c.code AND x.effect = 'DENY')
       AND k.state <> 'ENDED' AND k.kind <> 'GST' AND NOT coalesce(k.industrial_training, false) AND k.code NOT LIKE 'DMO %'
     ORDER BY c.code, (c.origin = 'POOL');
END $$;
COMMENT ON FUNCTION registration.summer_elective_pool(uuid, text) IS
  'V793: the electives a student may consider for a Summer — the programme''s own Elective offers (entry level up to the lower of the Summer level and the final level; the curriculum and specialisation of the structure) plus the courses the Academic Office ALLOWS for the programme, department, faculty or University at the student''s Summer level, less those it DENIES; never GST/EPS, SIWES, DMO or ended; blocked is ELECTIVE_RESULT_AWAITED for a course registered earlier (in any session or Summer, or any semester of this session) with no published result at or after the registration, or a held one, ELECTIVE_TWIN_HELD where its twin code is already held in this Summer, and ELECTIVE_PREREQUISITE where prerequisites are enforced and unmet. A rule''s programme is resolved through ref.programme_alias. Empty where the Summer''s electives are off.';

/* the most credit units a student may hold in the Summer once an elective is chosen: the existing academic policy's maximum for the student
   (registration.unit_rule at the recorded level, semester 3; the probation ceiling for a student whose standing is probation or advised to
   withdraw), tightened by the Summer's own maximum — never loosened by it. NULL: no maximum is stated anywhere. */
CREATE FUNCTION registration.summer_unit_cap(p_student uuid, p_session text) RETURNS integer LANGUAGE plpgsql STABLE SET jit = off AS $$
DECLARE s record; u record; st record; per registration.summer_period; v_pol integer;
BEGIN
    SELECT x.id, x.current_level INTO s FROM people.student x WHERE x.id = p_student;
    IF s.id IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO per FROM registration.summer_period WHERE session = p_session;
    SELECT * INTO u FROM registration.unit_rule(p_student, s.current_level, p_session, 3);
    IF FOUND THEN
        -- a SIWES semester's exact load is no cap on the Summer: the level's own maximum then
        v_pol := CASE WHEN u.basis = 'SIWES' THEN (SELECT l.max_units FROM policy.level_limit l WHERE l.level = s.current_level) ELSE u.max_units END;
        SELECT * INTO st FROM assessment.student_standing(p_student);
        IF FOUND AND st.standing IN ('PROBATION', 'ADVISED_TO_WITHDRAW') AND u.probation_max_units IS NOT NULL THEN
            v_pol := least(coalesce(v_pol, u.probation_max_units), u.probation_max_units);
        END IF;
    END IF;
    RETURN CASE WHEN per.max_units IS NULL THEN v_pol WHEN v_pol IS NULL THEN per.max_units ELSE least(per.max_units, v_pol) END;
END $$;
COMMENT ON FUNCTION registration.summer_unit_cap(uuid, text) IS
  'V793: the most credit units a student may hold in a Summer once an elective is chosen — the existing academic policy''s maximum (registration.unit_rule at semester 3, the probation ceiling for a student on probation), tightened by summer_period.max_units, never loosened. NULL when no maximum is stated.';

/* the TCE requirement that applies to a student: the one the Academic Office recorded (the student's curriculum's own row, else the programme's for every
   curriculum), else the minimum total credit units the portal already holds for a College programme (college.programme_rule.min_total_cu, from the prospectus,
   edited on the College rules screen), else none */
CREATE FUNCTION catalogue.tce_requirement_of(p_student uuid) RETURNS TABLE(units integer, reference text, curriculum text, source text)
LANGUAGE sql STABLE AS $$
    SELECT q.units, q.reference, q.curriculum, q.source FROM (
        SELECT r.tce_units AS units, r.reference, r.curriculum, 'RECORDED'::text AS source, 1 AS pr, (r.curriculum IS NULL) AS generic
          FROM people.student s JOIN catalogue.programme_tce_requirement r ON r.programme_code = s.programme_code AND (r.curriculum IS NULL OR r.curriculum = s.curriculum_version)
         WHERE s.id = p_student
        UNION ALL
        SELECT c.min_total_cu, 'College programme rule: ' || c.degree || ', in force from ' || to_char(c.regs_effective_from, 'DD Mon YYYY'), NULL::text, 'COLLEGE_RULE', 2, true
          FROM people.student s JOIN college.programme_rule c ON c.programme_code = s.programme_code
         WHERE s.id = p_student) q
     ORDER BY q.pr, q.generic LIMIT 1;
$$;
COMMENT ON FUNCTION catalogue.tce_requirement_of(uuid) IS
  'V793: the Total Credit Earned the student''s programme requires, with the reference of the document that states it and its source — RECORDED (the Academic Office''s row: the student''s curriculum''s own, else the programme''s for every curriculum) or COLLEGE_RULE (the minimum total credit units the College rules already hold for the programme, college.programme_rule); no row when neither exists (the portal supplies no figure of its own).';

/* the TCE page of a student's Summer: the TCE the portal already calculates (the published results to the end of the session's second semester,
   assessment.student_cumulative), the requirement, what is held in the Summer — owed courses and electives apart — and the projection if every
   course held is passed. Never a figure of its own: no requirement recorded, none shown, no remainder. */
CREATE FUNCTION registration.summer_tce(p_student uuid, p_session text) RETURNS jsonb LANGUAGE plpgsql STABLE SET jit = off AS $$
DECLARE c record; q record; per registration.summer_period; v_cap integer; v_cur integer; v_other integer; v_el integer; v_other_n integer; v_el_n integer;
        v_reg_other integer; v_reg_el integer; v_proj integer; v_passed integer;
BEGIN
    SELECT * INTO per FROM registration.summer_period WHERE session = p_session;
    SELECT cu.tcr, cu.tce INTO c FROM assessment.student_cumulative(p_student, p_session, 2) cu;
    v_cur := coalesce(c.tce, 0);
    SELECT * INTO q FROM catalogue.tce_requirement_of(p_student);
    SELECT coalesce(sum(x.units) FILTER (WHERE x.basis <> 'ELECTIVE'), 0), coalesce(sum(x.units) FILTER (WHERE x.basis = 'ELECTIVE'), 0),
           count(*) FILTER (WHERE x.basis <> 'ELECTIVE'), count(*) FILTER (WHERE x.basis = 'ELECTIVE'),
           coalesce(sum(x.units) FILTER (WHERE x.basis <> 'ELECTIVE' AND ch.state = 'PAID' AND registration.summer_entered(x.student_id, x.session, x.course_code)), 0),
           coalesce(sum(x.units) FILTER (WHERE x.basis = 'ELECTIVE' AND ch.state = 'PAID' AND registration.summer_entered(x.student_id, x.session, x.course_code)), 0),
           -- a course held that a pass on record has since overtaken (a past-results upload, a correction) is already in the TCE: never counted twice
           coalesce(sum(x.units) FILTER (WHERE registration.summer_passed(x.student_id, x.course_code, x.session)), 0)
      INTO v_other, v_el, v_other_n, v_el_n, v_reg_other, v_reg_el, v_passed
      FROM registration.summer_selection x
      JOIN registration.summer_charge ch ON ch.student_id = x.student_id AND ch.session = x.session AND ch.course_code = x.course_code AND ch.kind = 'COURSE' AND ch.state IN ('DUE', 'PAID')
     WHERE x.student_id = p_student AND x.session = p_session;
    v_cap := registration.summer_unit_cap(p_student, p_session);
    v_proj := v_cur + v_other + v_el - v_passed;
    RETURN jsonb_build_object(
        'session', p_session,
        'electivesOpen', coalesce(per.electives_open, false),
        'current', v_cur, 'tcr', coalesce(c.tcr, 0),
        'requirement', CASE WHEN q.units IS NULL THEN NULL ELSE jsonb_build_object('units', q.units, 'reference', q.reference, 'curriculum', q.curriculum, 'source', q.source) END,
        'remaining', CASE WHEN q.units IS NULL THEN NULL ELSE greatest(q.units - v_cur, 0) END,
        'met', CASE WHEN q.units IS NULL THEN NULL ELSE v_cur >= q.units END,
        'otherUnits', v_other, 'otherCourses', v_other_n, 'electiveUnits', v_el, 'electiveCourses', v_el_n,
        'registeredUnits', v_reg_other + v_reg_el, 'registeredElectiveUnits', v_reg_el, 'passedHeldUnits', v_passed,
        'projected', v_proj,
        'projectedRemaining', CASE WHEN q.units IS NULL THEN NULL ELSE greatest(q.units - v_proj, 0) END,
        'projectedMet', CASE WHEN q.units IS NULL THEN NULL ELSE v_proj >= q.units END,
        'cap', v_cap, 'unitsHeld', v_other + v_el, 'capRemaining', CASE WHEN v_cap IS NULL THEN NULL ELSE greatest(v_cap - v_other - v_el, 0) END,
        'periodMaxUnits', per.max_units);
END $$;
COMMENT ON FUNCTION registration.summer_tce(uuid, text) IS
  'V793: a student''s TCE for a Summer — the Total Credit Earned the portal already calculates (published results to the end of the session''s second semester), the programme''s requirement (the Academic Office''s record, else the College programme rule; none is supplied), the units held in the Summer (owed courses and electives apart), the projection if every course held is passed, and the credit-unit cap with what is left of it.';

/* a course of the student's Summer is on the registration: a live entry on the semester-3 registration of the session */
CREATE FUNCTION registration.summer_entered(p_student uuid, p_session text, p_course text) RETURNS boolean LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM registration.course_registration r
                     JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                     JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = p_course
                    WHERE r.student_id = p_student AND r.session = p_session AND r.semester = 3);
$$;
COMMENT ON FUNCTION registration.summer_entered(uuid, text, text) IS 'V793: whether a course stands on the student''s Summer registration (a live entry on the semester-3 registration of the session).';

/* what the Academic Office reads of the programme's own electives: each Elective offer of the programmes asked, with whether a rule of the
   session denies it for the programme (at any level) — the pool the students of a programme start from */
CREATE FUNCTION registration.summer_elective_offered(p_session text, p_programme text)
RETURNS TABLE(programme_code text, programme text, level integer, course_code text, title text, units integer, state text, rule_id uuid)
LANGUAGE sql STABLE SET jit = off AS $$
    SELECT co.programme_code, pr.name, co.level, co.course_code, k.title, coalesce(co.units, k.units)::int,
           CASE WHEN d.id IS NOT NULL THEN 'DENIED' WHEN k.state = 'ENDED' THEN 'ENDED' WHEN k.kind = 'GST' OR coalesce(k.industrial_training, false) THEN 'NOT_OFFERED' ELSE 'AVAILABLE' END, d.id
      FROM catalogue.course_offer co
      JOIN ref.programme pr ON pr.code = co.programme_code
      LEFT JOIN ref.department dp ON dp.code = pr.dept_code
      JOIN catalogue.course k ON k.code = co.course_code
      LEFT JOIN LATERAL (SELECT r.id FROM registration.summer_elective_rule r
                          WHERE r.session = p_session AND r.withdrawn_at IS NULL AND r.effect = 'DENY' AND r.course_code = co.course_code
                            AND (r.scope = 'UNIVERSITY' OR (r.scope = 'FACULTY' AND r.scope_code = coalesce(dp.faculty_code, pr.faculty_code))
                                 OR (r.scope = 'DEPARTMENT' AND r.scope_code = pr.dept_code)
                                 OR (r.scope = 'PROGRAMME' AND (r.scope_code = pr.code OR r.scope_code IN (SELECT a.alias_code FROM ref.programme_alias a WHERE a.programme_code = pr.code AND a.ended_at IS NULL))))
                          ORDER BY r.added_at LIMIT 1) d ON true
     WHERE co.basis = 'Elective' AND co.programme_code = p_programme AND pr.category = 'UNDER GRADUATE'
     ORDER BY co.level, co.course_code;
$$;
COMMENT ON FUNCTION registration.summer_elective_offered(text, text) IS
  'V793: the Elective offers of a programme as the Summer reads them — AVAILABLE, DENIED (by a rule of the session, with its id), ENDED or NOT_OFFERED (GST/EPS or SIWES).';

/* the Summer's elective report beside the compulsory one: for each group, the students and the courses, units and fees of the electives and of every
   other course (owed, authorised or chosen from the structure) held separately; live courses only (a charge DUE or PAID); registered is PAID and entered */
CREATE FUNCTION registration.summer_elective_report(p_session text, p_group text, p_faculty text, p_dept text, p_programme text, p_level integer)
RETURNS TABLE(group_code text, group_name text, students_selecting bigint, students_electives bigint, students_other bigint,
              elective_courses bigint, elective_units bigint, elective_registered_courses bigint, elective_registered_units bigint, elective_fees_paid numeric, elective_fees_due numeric,
              other_courses bigint, other_units bigint, other_registered_courses bigint, other_registered_units bigint, other_fees_paid numeric, other_fees_due numeric)
LANGUAGE sql STABLE SET jit = off SET plan_cache_mode = force_custom_plan AS $$
    WITH live AS (
        SELECT x.student_id, x.course_code, x.units, (x.basis = 'ELECTIVE') AS elective, ch.state AS cstate, ch.amount,
               (ch.state = 'PAID' AND EXISTS (SELECT 1 FROM registration.course_registration r JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED', 'WITHDRAWN')
                                                JOIN catalogue.offering o ON o.id = e.offering_id AND o.course_code = x.course_code
                                               WHERE r.student_id = x.student_id AND r.session = x.session AND r.semester = 3)) AS reg
          FROM registration.summer_selection x
          JOIN registration.summer_charge ch ON ch.student_id = x.student_id AND ch.session = x.session AND ch.course_code = x.course_code AND ch.kind = 'COURSE' AND ch.state IN ('DUE', 'PAID')
         WHERE x.session = p_session),
    b AS (
        SELECT l.*, f.code AS fcode, f.name AS fname, d.code AS dcode, d.name AS dname, s.programme_code AS pcode, pr.name AS pname, k.title AS ctitle,
               greatest(s.current_level, coalesce(ap.computed_level, 0)) AS slevel
          FROM live l
          JOIN people.student s ON s.id = l.student_id
          LEFT JOIN people.academic_position ap ON ap.student_id = s.id
          LEFT JOIN ref.programme pr ON pr.code = s.programme_code
          LEFT JOIN ref.department d ON d.code = pr.dept_code
          LEFT JOIN ref.faculty f ON f.code = coalesce(d.faculty_code, pr.faculty_code)
          LEFT JOIN catalogue.course k ON k.code = l.course_code
         WHERE (p_faculty IS NULL OR f.code = p_faculty) AND (p_dept IS NULL OR d.code = p_dept) AND (p_programme IS NULL OR s.programme_code = p_programme)
           AND (p_level IS NULL OR greatest(s.current_level, coalesce(ap.computed_level, 0)) = p_level)),
    g AS (
        SELECT b.*,
               CASE coalesce(p_group, 'ALL') WHEN 'FACULTY' THEN coalesce(b.fcode, '-') WHEN 'DEPARTMENT' THEN coalesce(b.dcode, '-') WHEN 'PROGRAMME' THEN coalesce(b.pcode, '-')
                    WHEN 'LEVEL' THEN coalesce(b.slevel::text, '-') WHEN 'COURSE' THEN b.course_code ELSE 'ALL' END AS gcode,
               CASE coalesce(p_group, 'ALL') WHEN 'FACULTY' THEN coalesce(b.fname, 'No faculty') WHEN 'DEPARTMENT' THEN coalesce(b.dname, 'No department')
                    WHEN 'PROGRAMME' THEN coalesce(b.pname, 'No programme') WHEN 'LEVEL' THEN coalesce(b.slevel::text || ' Level', 'No level')
                    WHEN 'COURSE' THEN b.course_code || ' ' || coalesce(b.ctitle, '') ELSE 'Every student' END AS gname
          FROM b)
    SELECT g.gcode, min(g.gname),
           count(DISTINCT g.student_id)::bigint, (count(DISTINCT g.student_id) FILTER (WHERE g.elective))::bigint, (count(DISTINCT g.student_id) FILTER (WHERE NOT g.elective))::bigint,
           (count(*) FILTER (WHERE g.elective))::bigint, coalesce(sum(g.units) FILTER (WHERE g.elective), 0)::bigint,
           (count(*) FILTER (WHERE g.elective AND g.reg))::bigint, coalesce(sum(g.units) FILTER (WHERE g.elective AND g.reg), 0)::bigint,
           coalesce(sum(g.amount) FILTER (WHERE g.elective AND g.cstate = 'PAID'), 0), coalesce(sum(g.amount) FILTER (WHERE g.elective AND g.cstate = 'DUE'), 0),
           (count(*) FILTER (WHERE NOT g.elective))::bigint, coalesce(sum(g.units) FILTER (WHERE NOT g.elective), 0)::bigint,
           (count(*) FILTER (WHERE NOT g.elective AND g.reg))::bigint, coalesce(sum(g.units) FILTER (WHERE NOT g.elective AND g.reg), 0)::bigint,
           coalesce(sum(g.amount) FILTER (WHERE NOT g.elective AND g.cstate = 'PAID'), 0), coalesce(sum(g.amount) FILTER (WHERE NOT g.elective AND g.cstate = 'DUE'), 0)
      FROM g GROUP BY g.gcode ORDER BY g.gcode;
$$;
COMMENT ON FUNCTION registration.summer_elective_report(text, text, text, text, text, integer) IS
  'V793: the Summer''s figures with the electives and every other course held apart — for each group (ALL, FACULTY, DEPARTMENT, PROGRAMME, LEVEL or COURSE) in scope the students selecting, those with electives and those with other courses, and the live courses, units, registered courses and units and the fees paid and due of each kind. The scope arguments are the server''s.';

-- ── 3 · the writers: the Academic Office or the Registry alone ─────────────────────────────────────────────────────────────────
CREATE FUNCTION registration.summer_elective_rule_set(p_session text, p_course text, p_effect text, p_scope text, p_scope_code text, p_level integer, p_reason text)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_code text := upper(btrim(regexp_replace(coalesce(p_course, ''), '\s+', ' ', 'g'))); k catalogue.course; v_scope text := upper(btrim(coalesce(p_scope, ''))); v_sc text := nullif(btrim(coalesce(p_scope_code, '')), '');
        v_id uuid;
BEGIN
    IF who IS NULL OR v_office IS NULL OR v_office NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RAISE EXCEPTION 'SUMMER_OFFICE: the Summer Semester is set by the Academic Office or the Registry' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM registration.summer_period WHERE session = p_session) THEN
        RAISE EXCEPTION 'NO_SUMMER: the Summer Semester of % is not set', p_session USING ERRCODE = '23514';
    END IF;
    IF p_effect IS NULL OR p_effect NOT IN ('ALLOW', 'DENY') THEN RAISE EXCEPTION 'SUMMER_ELECTIVE_RULE: a rule allows or denies a course' USING ERRCODE = '23514'; END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'SUMMER_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    SELECT * INTO k FROM catalogue.course WHERE code = v_code;
    IF NOT FOUND THEN RAISE EXCEPTION 'SUMMER_ELECTIVE_COURSE: % is not a course of the catalogue', v_code USING ERRCODE = '23514'; END IF;
    IF p_effect = 'ALLOW' AND (k.state = 'ENDED' OR k.kind = 'GST' OR coalesce(k.industrial_training, false) OR k.code LIKE 'DMO %') THEN
        RAISE EXCEPTION 'SUMMER_ELECTIVE_COURSE: % cannot be an elective of the Summer (an ended, GST/EPS, SIWES or DMO course is registered on its own terms)', v_code USING ERRCODE = '23514';
    END IF;
    IF v_scope NOT IN ('UNIVERSITY', 'FACULTY', 'DEPARTMENT', 'PROGRAMME') THEN RAISE EXCEPTION 'SUMMER_ELECTIVE_SCOPE: a rule is for a programme, a department, a faculty or the University' USING ERRCODE = '23514'; END IF;
    IF (v_scope = 'UNIVERSITY') <> (v_sc IS NULL)
       OR (v_scope = 'FACULTY' AND NOT EXISTS (SELECT 1 FROM ref.faculty f WHERE f.code = v_sc))
       OR (v_scope = 'DEPARTMENT' AND NOT EXISTS (SELECT 1 FROM ref.department d WHERE d.code = v_sc))
       OR (v_scope = 'PROGRAMME' AND NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = v_sc AND p.category = 'UNDER GRADUATE')) THEN
        RAISE EXCEPTION 'SUMMER_ELECTIVE_SCOPE: name the % of the rule (the University takes none)', lower(v_scope) USING ERRCODE = '23514';
    END IF;
    IF p_level IS NOT NULL AND (p_level NOT BETWEEN 100 AND 700 OR p_level % 100 <> 0) THEN RAISE EXCEPTION 'SUMMER_ELECTIVE_LEVEL: a level is 100, 200, 300 … or none' USING ERRCODE = '23514'; END IF;
    PERFORM set_config('moaum.reason', 'V793 Summer elective rule: ' || btrim(p_reason), true);
    BEGIN
        INSERT INTO registration.summer_elective_rule (session, course_code, effect, scope, scope_code, level, reason, added_by, added_office)
        VALUES (p_session, v_code, p_effect, v_scope, v_sc, p_level, btrim(p_reason), who, v_office) RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'SUMMER_ELECTIVE_RULE_EXISTS: that rule already stands for % in %', v_code, p_session USING ERRCODE = '23514';
    END;
    RETURN v_id;
END $$;
COMMENT ON FUNCTION registration.summer_elective_rule_set(text, text, text, text, text, integer, text) IS
  'V793: the Academic Office or the Registry allows or denies a course as an elective of the Summer for a programme, department, faculty or the University, at one level or all, with a reason. A rule governs new selections only; refusals SUMMER_OFFICE, NO_SUMMER, SUMMER_ELECTIVE_RULE, SUMMER_REASON, SUMMER_ELECTIVE_COURSE, SUMMER_ELECTIVE_SCOPE, SUMMER_ELECTIVE_LEVEL, SUMMER_ELECTIVE_RULE_EXISTS.';

CREATE FUNCTION registration.summer_elective_rule_withdraw(p_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), ''); n int;
BEGIN
    IF who IS NULL OR v_office IS NULL OR v_office NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RAISE EXCEPTION 'SUMMER_OFFICE: the Summer Semester is set by the Academic Office or the Registry' USING ERRCODE = '42501';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'SUMMER_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    PERFORM set_config('moaum.reason', 'V793 Summer elective rule withdrawn: ' || btrim(p_reason), true);
    UPDATE registration.summer_elective_rule SET withdrawn_at = now(), withdrawn_by = who, withdrawn_office = v_office, withdrawn_reason = btrim(p_reason)
     WHERE id = p_id AND withdrawn_at IS NULL;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 THEN RAISE EXCEPTION 'SUMMER_ELECTIVE_RULE: no such standing rule' USING ERRCODE = '23514'; END IF;
END $$;
COMMENT ON FUNCTION registration.summer_elective_rule_withdraw(uuid, text) IS
  'V793: a standing elective rule withdrawn, with a reason (the row is kept); new selections follow the rules that stand.';

CREATE FUNCTION registration.summer_set_electives(p_session text, p_open boolean, p_max_units integer, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
BEGIN
    IF who IS NULL OR v_office IS NULL OR v_office NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RAISE EXCEPTION 'SUMMER_OFFICE: the Summer Semester is set by the Academic Office or the Registry' USING ERRCODE = '42501';
    END IF;
    IF p_open IS NULL THEN RAISE EXCEPTION 'SUMMER_ELECTIVES: say whether the Summer offers electives' USING ERRCODE = '23514'; END IF;
    IF p_max_units IS NOT NULL AND p_max_units NOT BETWEEN 1 AND 60 THEN
        RAISE EXCEPTION 'SUMMER_UNITS_RANGE: the Summer''s credit-unit maximum is 1 to 60, or none (the policy''s maximum then stands)' USING ERRCODE = '23514';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'SUMMER_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    IF NOT EXISTS (SELECT 1 FROM registration.summer_period WHERE session = p_session) THEN
        RAISE EXCEPTION 'NO_SUMMER: the Summer Semester of % is not set', p_session USING ERRCODE = '23514';
    END IF;
    PERFORM set_config('moaum.reason', 'V793 Summer electives: ' || btrim(p_reason), true);
    UPDATE registration.summer_period SET electives_open = p_open, max_units = p_max_units, set_by = who, set_office = v_office, set_at = now() WHERE session = p_session;
END $$;
COMMENT ON FUNCTION registration.summer_set_electives(text, boolean, integer, text) IS
  'V793: the Academic Office''s switches for the Summer''s electives — whether any is offered, and the most credit units a student may hold once an elective is chosen (1 to 60, or none: the policy''s maximum alone). A maximum above the policy''s never loosens it; a selection already made stands.';

CREATE FUNCTION catalogue.set_programme_tce_requirement(p_programme text, p_curriculum text, p_units integer, p_reference text, p_reason text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_cur text := nullif(upper(btrim(coalesce(p_curriculum, ''))), ''); v_id uuid;
BEGIN
    IF who IS NULL OR v_office IS NULL OR v_office NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RAISE EXCEPTION 'TCE_OFFICE: the credit requirement of a programme is recorded by the Academic Office or the Registry' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM ref.programme WHERE code = p_programme AND category = 'UNDER GRADUATE') THEN
        RAISE EXCEPTION 'TCE_PROGRAMME: % is not an undergraduate programme', coalesce(p_programme, '?') USING ERRCODE = '23514';
    END IF;
    IF v_cur IS NOT NULL AND v_cur NOT IN ('CCMAS', 'BMAS') THEN RAISE EXCEPTION 'TCE_CURRICULUM: a curriculum is CCMAS or BMAS, or none for both' USING ERRCODE = '23514'; END IF;
    IF p_units IS NULL OR p_units NOT BETWEEN 1 AND 400 THEN RAISE EXCEPTION 'TCE_UNITS: the credit requirement is 1 to 400 units' USING ERRCODE = '23514'; END IF;
    IF length(btrim(coalesce(p_reference, ''))) < 3 THEN RAISE EXCEPTION 'TCE_REFERENCE: name the approved document that states the requirement' USING ERRCODE = '23514'; END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'SUMMER_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    PERFORM set_config('moaum.reason', 'V793 TCE requirement: ' || btrim(p_reason), true);
    INSERT INTO catalogue.programme_tce_requirement (programme_code, curriculum, tce_units, reference, set_by, set_office)
    VALUES (p_programme, v_cur, p_units, btrim(p_reference), who, v_office)
    ON CONFLICT ON CONSTRAINT uq_programme_tce_requirement DO UPDATE SET tce_units = EXCLUDED.tce_units, reference = EXCLUDED.reference,
           set_by = EXCLUDED.set_by, set_office = EXCLUDED.set_office, set_at = now()
    RETURNING id INTO v_id;
    RETURN v_id;
END $$;
COMMENT ON FUNCTION catalogue.set_programme_tce_requirement(text, text, integer, text, text) IS
  'V793: the Academic Office or the Registry records the Total Credit Earned an undergraduate programme requires, for one curriculum or both, with the reference of the approved document that states it; recording it again replaces it (the audit trail keeps what it was).';

CREATE FUNCTION catalogue.clear_programme_tce_requirement(p_id uuid, p_reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_office text := nullif(current_setting('moaum.actor_office', true), ''); n int;
BEGIN
    IF who IS NULL OR v_office IS NULL OR v_office NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RAISE EXCEPTION 'TCE_OFFICE: the credit requirement of a programme is recorded by the Academic Office or the Registry' USING ERRCODE = '42501';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'SUMMER_REASON: say why, in ten characters or more' USING ERRCODE = '23514'; END IF;
    PERFORM set_config('moaum.reason', 'V793 TCE requirement removed: ' || btrim(p_reason), true);
    DELETE FROM catalogue.programme_tce_requirement WHERE id = p_id;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n = 0 THEN RAISE EXCEPTION 'TCE_UNKNOWN: no such requirement' USING ERRCODE = '23514'; END IF;
END $$;
COMMENT ON FUNCTION catalogue.clear_programme_tce_requirement(uuid, text) IS 'V793: a recorded TCE requirement removed, with a reason (the audit trail keeps it).';

-- ── 4 · the pool and the writers of the Summer, restated by anchor ─────────────────────────────────────────────────────────────────
-- 4.1 · registration.summer_selectable: the elective pool is a fourth source; an elective's own reasons say why one is not offered now
SELECT pg_temp.v793_restate('registration.summer_selectable(uuid,text)'::regprocedure, ARRAY[
    $a$    pool AS ($a$,
    $b$    elec AS MATERIALIZED (SELECT * FROM registration.summer_elective_pool(p_student, p_session)),
    -- the twin codes of the courses held as electives: a course and its twin are one course
    eltw AS (SELECT DISTINCT CASE WHEN t.bsu_code = hc.course_code THEN t.moau_code ELSE t.bsu_code END AS course_code
               FROM registration.summer_charge hc
               JOIN registration.summer_selection hs ON hs.student_id = hc.student_id AND hs.session = hc.session AND hs.course_code = hc.course_code AND hs.basis = 'ELECTIVE'
               JOIN catalogue.course_twin t ON t.unlinked_at IS NULL AND hc.course_code IN (t.bsu_code, t.moau_code)
              WHERE hc.student_id = p_student AND hc.session = p_session AND hc.kind = 'COURSE' AND hc.state <> 'CANCELLED'),
    pool AS ($b$,
    $a$                UNION ALL SELECT st.course_code, 'STRUCTURE', 3 FROM struct st$a$,
    $b$                UNION ALL SELECT st.course_code, 'STRUCTURE', 3 FROM struct st
                UNION ALL SELECT ep.course_code, 'ELECTIVE', 3 FROM elec ep$b$,
    $a$CASE sl.basis WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' ELSE 'STRUCTURE' END$a$,
    $b$CASE sl.basis WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' WHEN 'ELECTIVE' THEN 'ELECTIVE' ELSE 'STRUCTURE' END$b$,
    $a$ORDER BY z.course_code, z.pr)$a$,
    $b$ORDER BY z.course_code, z.pr, (z.source = 'ELECTIVE'))$b$,
    $a$st.level AS st_level, st.pbasis,$a$,
    $b$coalesce(st.level, ep.lvl) AS st_level, coalesce(st.pbasis, CASE WHEN ep.course_code IS NOT NULL THEN 'Elective' END) AS pbasis, ep.blocked AS ep_blocked,$b$,
    $a$          LEFT JOIN struct st ON st.course_code = p.course_code$a$,
    $b$          LEFT JOIN struct st ON st.course_code = p.course_code
          LEFT JOIN elec ep ON ep.course_code = p.course_code$b$,
    $a$WHEN x.ev = 'RESULT_PASSED' THEN 'PASSED' END AS why$a$,
    $b$WHEN x.ev = 'RESULT_PASSED' THEN 'PASSED'
                    WHEN x.src = 'ELECTIVE' AND x.ev = 'RESULT_AWAITED' THEN 'ELECTIVE_RESULT_AWAITED'
                    WHEN x.src = 'ELECTIVE' AND x.ep_blocked IS NOT NULL THEN x.ep_blocked
                    WHEN x.src <> 'ELECTIVE' AND x.code IN (SELECT w.course_code FROM eltw w) THEN 'ELECTIVE_TWIN_HELD' END AS why$b$,
    $a$coalesce(y.sel_basis, CASE y.src WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' ELSE 'STUDENT_SELECTED' END)$a$,
    $b$coalesce(y.sel_basis, CASE y.src WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' WHEN 'ELECTIVE' THEN 'ELECTIVE' ELSE 'STUDENT_SELECTED' END)$b$]);
COMMENT ON FUNCTION registration.summer_selectable(uuid, text) IS
  'V779, V787, V793: the courses a student may select for the Summer of a session, each with the evidence the results give, the units the programme gives it, the course as it was taken (V771), the selection and its verification, selectable or why not (COURSE_UNKNOWN, COURSE_ENDED, ALREADY_REGISTERED, ALREADY_SELECTED, DECIDED_NOT_OUTSTANDING, DECIDED_REJECTED, SIWES_OWN_PAGE, PASSED, and ELECTIVE_RESULT_AWAITED, ELECTIVE_TWIN_HELD (an elective, or the twin code of one held) and ELECTIVE_PREREQUISITE) and the fee. The pool is the programme''s structure up to its final level (never bounded by the level on record), the courses detected as owed, the courses the Academic Office named and, since V793, the electives the programme offers and the Academic Office allows (source ELECTIVE, basis ELECTIVE). A missing result is never a pass and never proof of nothing owed. A course owed whose result of this session is awaited is selectable (V787); an elective held this session and awaiting its result is not.';

-- 4.2 · registration.summer_select: an elective is confirmed by the pool, within the credit load
SELECT pg_temp.v793_restate('registration.summer_select(uuid,text,text[],jsonb)'::regprocedure, ARRAY[
    $a$        a registration.summer_authorisation; sel registration.summer_selection;$a$,
    $b$        a registration.summer_authorisation; sel registration.summer_selection; v_cap integer; v_held integer; v_add integer; v_res integer; v_el integer := 0; v_ss integer := 0; v_holds boolean;$b$,
    $a$    SELECT * INTO a FROM registration.summer_authorisation WHERE session = p_session AND student_id = p_student AND revoked_at IS NULL;$a$,
    $b$    -- V793: the credit load. The cap is judged when the load this call leaves holds an elective: a call that chooses a new elective, or a course of the student's own
    -- choosing from the structure while an elective is held. The units of the courses the student is known to owe (a detected failure, a course the Academic Office
    -- named) and has not yet selected are kept back, so an elective never takes the room an owed course needs and the end state is the same whatever the order of the
    -- calls; an owed course is itself never refused by the cap. A course and its twin code are one course: two of them are not chosen together.
    SELECT count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'ELECTIVE'), count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'STRUCTURE')
      INTO v_el, v_ss FROM unnest(v_codes) u(code)
     WHERE NOT EXISTS (SELECT 1 FROM registration.summer_charge ch WHERE ch.student_id = p_student AND ch.session = p_session AND ch.kind = 'COURSE'
                          AND ch.course_code = u.code AND ch.state <> 'CANCELLED');
    IF v_el > 0 AND EXISTS (SELECT 1 FROM unnest(v_codes) c1(code) JOIN unnest(v_codes) c2(code) ON c1.code < c2.code
                              JOIN catalogue.course_twin t ON t.unlinked_at IS NULL AND ((t.bsu_code = c1.code AND t.moau_code = c2.code) OR (t.bsu_code = c2.code AND t.moau_code = c1.code))
                             WHERE (v_pool -> c1.code ->> 'source') = 'ELECTIVE' OR (v_pool -> c2.code ->> 'source') = 'ELECTIVE') THEN
        RAISE EXCEPTION 'SUMMER_TWIN_IN_CALL: a course and its twin code are one course: choose one of them' USING ERRCODE = '23514';
    END IF;
    SELECT EXISTS (SELECT 1 FROM registration.summer_selection x JOIN registration.summer_charge ch ON ch.student_id = x.student_id AND ch.session = x.session
                      AND ch.course_code = x.course_code AND ch.kind = 'COURSE' AND ch.state <> 'CANCELLED'
                    WHERE x.student_id = p_student AND x.session = p_session AND x.basis = 'ELECTIVE') INTO v_holds;
    IF v_el > 0 OR (v_ss > 0 AND v_holds) THEN
        v_cap := registration.summer_unit_cap(p_student, p_session);
        IF v_cap IS NOT NULL THEN
            SELECT coalesce(sum(x.units), 0) INTO v_held FROM registration.summer_selection x
              JOIN registration.summer_charge ch ON ch.student_id = x.student_id AND ch.session = x.session AND ch.course_code = x.course_code AND ch.kind = 'COURSE' AND ch.state <> 'CANCELLED'
             WHERE x.student_id = p_student AND x.session = p_session;
            SELECT coalesce(sum(p.units), 0) INTO v_res FROM registration.summer_selectable(p_student, p_session) p
             WHERE p.source IN ('CARRY_OVER', 'AUTHORISED') AND p.selectable AND p.status = 'OUTSTANDING';
            SELECT coalesce(sum((v_pool -> u.code ->> 'units')::int), 0) INTO v_add FROM unnest(v_codes) u(code)
             WHERE (v_pool -> u.code ->> 'source') NOT IN ('CARRY_OVER', 'AUTHORISED')
               AND NOT EXISTS (SELECT 1 FROM registration.summer_charge ch WHERE ch.student_id = p_student AND ch.session = p_session AND ch.kind = 'COURSE'
                                  AND ch.course_code = u.code AND ch.state <> 'CANCELLED');
            IF v_held + v_res + v_add > v_cap THEN
                RAISE EXCEPTION 'SUMMER_UNIT_CEILING: the Summer allows at most % credit units once an elective is chosen; you hold %, % are kept for the courses you owe, and this call adds %', v_cap, v_held, v_res, v_add
                    USING ERRCODE = '23514', HINT = 'Choose fewer electives, or take an elective off before choosing another.';
            END IF;
        END IF;
    END IF;
    SELECT * INTO a FROM registration.summer_authorisation WHERE session = p_session AND student_id = p_student AND revoked_at IS NULL;$b$,
    $a$v_basis := CASE v_src WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' ELSE 'STUDENT_SELECTED' END;$a$,
    $b$v_basis := CASE v_src WHEN 'CARRY_OVER' THEN 'CARRY_OVER' WHEN 'AUTHORISED' THEN 'AUTHORISED' WHEN 'ELECTIVE' THEN 'ELECTIVE' ELSE 'STUDENT_SELECTED' END;$b$,
    $a$IF v_ev = 'RESULT_FAILED' OR v_src = 'CARRY_OVER' THEN v_state := 'CONFIRMED_OUTSTANDING'; v_via := 'RESULTS';$a$,
    $b$IF v_src = 'ELECTIVE' THEN v_state := 'CONFIRMED_OUTSTANDING'; v_via := 'ELECTIVE_POOL';
            ELSIF v_ev = 'RESULT_FAILED' OR v_src = 'CARRY_OVER' THEN v_state := 'CONFIRMED_OUTSTANDING'; v_via := 'RESULTS';$b$,
    $a$CASE v_via WHEN 'AUTHORISATION' THEN a.granted_office WHEN 'RESULTS' THEN 'system' END,$a$,
    $b$CASE v_via WHEN 'AUTHORISATION' THEN a.granted_office WHEN 'RESULTS' THEN 'system' WHEN 'ELECTIVE_POOL' THEN 'system' END,$b$,
    $a$            IF v_via = 'RESULTS' THEN$a$,
    $b$            IF v_via = 'ELECTIVE_POOL' THEN
                PERFORM registration.summer_review_row(sel.id, registration.summer_current_batch(), 'CONFIRMED', 'PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING', 'SYSTEM',
                                                       v_ev, 'Allowed by the Summer elective pool: an elective of the programme or one the Academic Office allows', NULL, 'NONE', NULL, NULL);
            ELSIF v_via = 'RESULTS' THEN$b$,
    $a$nor among your outstanding or authorised courses)$a$,
    $b$nor among your outstanding, authorised or elective courses)$b$,
    $a$        IF (v_row ->> 'original_source') = 'RESULTS' THEN$a$,
    $b$        IF v_src = 'ELECTIVE' THEN
            NULL; -- an elective is never owed: it carries no place of failure, whatever the results or the student say
        ELSIF (v_row ->> 'original_source') = 'RESULTS' THEN$b$]);
COMMENT ON FUNCTION registration.summer_select(uuid, text, text[], jsonb) IS
  'V779, V793: the student selects courses for the Summer: each a course of the programme''s structure, a detected failure, an authorised course or an elective the pool allows, selectable now, at most 30 distinct in a call and within the period''s optional ceiling of courses; a call that leaves an elective held is refused when the units held, the units kept back for the courses the student is known to owe and the units chosen would pass the credit load (SUMMER_UNIT_CEILING: the policy''s maximum, tightened by the Summer''s own; an owed course is never refused by it, and the end state does not depend on the order of the calls); a course and its twin code are not chosen together when either is an elective (SUMMER_TWIN_IN_CALL), nor one after the other (the twin of a course held as an elective is not selectable: ELECTIVE_TWIN_HELD); an elective carries no place of failure; one selection for a course for ever (a course the results confirm is confirmed, one the Office named confirmed, an elective confirmed by the pool, every other pending the Academic Office''s verification); a due COURSE charge at the published fee; the programme fee once a Summer, or, while the credit a decision left of it is unsettled, that money reinstated as a new paid programme charge on its payment. p_origin says where the student owes a course: [{"course","session","semester"}]. Refusals SUMMER_CLOSED, SUMMER_NOT_ELIGIBLE, SUMMER_FEE_NOT_PUBLISHED, SUMMER_NO_COURSE, SUMMER_TOO_MANY, SUMMER_CEILING, SUMMER_UNIT_CEILING, SUMMER_TWIN_IN_CALL, SUMMER_ORIGIN_INVALID, SUMMER_COURSE_NOT_AVAILABLE, SUMMER_COURSE_REFUSED.';

-- 4.3 · the registration a paid Summer makes: an elective's entry is of the type ELECTIVE
SELECT pg_temp.v793_restate('registration.summer_materialize(uuid,text)'::regprocedure, ARRAY[
    $a$sl.state AS sel_state FROM registration.summer_charge ch$a$,
    $b$sl.state AS sel_state, sl.basis AS sel_basis FROM registration.summer_charge ch$b$,
    $a$CASE WHEN c.sel_state = 'PENDING_VERIFICATION' THEN 'CURRENT' ELSE 'CARRYOVER' END$a$,
    $b$CASE WHEN c.sel_basis = 'ELECTIVE' THEN 'ELECTIVE' WHEN c.sel_state = 'PENDING_VERIFICATION' THEN 'CURRENT' ELSE 'CARRYOVER' END$b$]);

-- 4.4 · a decision moves the entry's type — an elective's stays ELECTIVE
SELECT pg_temp.v793_restate('registration.summer_selection_move(uuid,text,text,text,text,text,text,text,text,numeric,text)'::regprocedure, ARRAY[
    $a$v_type := CASE WHEN p_to = 'CONFIRMED_OUTSTANDING' THEN 'CARRYOVER' ELSE 'CURRENT' END;$a$,
    $b$v_type := CASE WHEN s.basis = 'ELECTIVE' THEN 'ELECTIVE' WHEN p_to = 'CONFIRMED_OUTSTANDING' THEN 'CARRYOVER' ELSE 'CURRENT' END;$b$]);

-- 4.5 · the printed confirmation names an elective as one
SELECT pg_temp.v793_restate('registration.summer_confirmation(uuid,text)'::regprocedure, ARRAY[
    $a$CASE s.basis WHEN 'CARRY_OVER' THEN 'Carry-over' WHEN 'AUTHORISED' THEN 'Authorised course' ELSE 'Student-selected course' END AS category_label$a$,
    $b$CASE s.basis WHEN 'CARRY_OVER' THEN 'Carry-over' WHEN 'AUTHORISED' THEN 'Authorised course' WHEN 'ELECTIVE' THEN 'Elective course' ELSE 'Student-selected course' END AS category_label$b$]);

-- 4.6 · the student's summary gives each charge line its course's basis, so an elective is not called "confirmed outstanding" on the fees panel
SELECT pg_temp.v793_restate('registration.summer_summary(uuid,text)'::regprocedure, ARRAY[
    $a$'state', z.state, 'verification', z.verification)$a$,
    $b$'state', z.state, 'verification', z.verification, 'basis', z.sbasis, 'verifiedVia', z.svia)$b$,
    $a$c.state, s.state AS verification$a$,
    $b$c.state, s.state AS verification, s.basis AS sbasis, s.verified_via AS svia$b$,
    $a$'confirmed', (SELECT count(*) FROM sl WHERE live AND state = 'CONFIRMED_OUTSTANDING'),$a$,
    $b$'confirmed', (SELECT count(*) FROM sl WHERE live AND state = 'CONFIRMED_OUTSTANDING' AND basis <> 'ELECTIVE'),
        'electives', (SELECT count(*) FROM sl WHERE live AND basis = 'ELECTIVE'),$b$]);

-- 4.6b · the notice of the Academic Office's decision: an elective is not "academically confirmed outstanding" (it is not owed)
SELECT pg_temp.v793_restate('registration.summer_verify(uuid[],text,text,text)'::regprocedure, ARRAY[
    $a$CASE v_target WHEN 'CONFIRMED_OUTSTANDING' THEN 'academically confirmed outstanding'$a$,
    $b$CASE v_target WHEN 'CONFIRMED_OUTSTANDING' THEN CASE WHEN s.basis = 'ELECTIVE' THEN 'elective confirmed by the Academic Office' ELSE 'academically confirmed outstanding' END$b$]);

-- 4.7 · the desk's older readers do not count an elective as an owed course the results confirm: it is stored CONFIRMED_OUTSTANDING (the pool confirmed it) with no
-- result to read, so the roster's and the report's Confirmed and Selections-with-no-result columns would otherwise swell with courses that are neither; electives
-- stay in the courses and units selected and are reported apart by registration.summer_elective_report
SELECT pg_temp.v793_restate('registration.summer_roster(text,text,text,text,integer,text,text,text,text,text,integer,integer)'::regprocedure, ARRAY[
    $a$(count(*) FILTER (WHERE c.id IS NOT NULL AND x.state = 'CONFIRMED_OUTSTANDING'))::int AS confirmed,$a$,
    $b$(count(*) FILTER (WHERE c.id IS NOT NULL AND x.state = 'CONFIRMED_OUTSTANDING' AND x.basis <> 'ELECTIVE'))::int AS confirmed,$b$]);
SELECT pg_temp.v793_restate('registration.summer_report(text,text,text,text,text,integer,text,text,text,text)'::regprocedure, ARRAY[
    $a$(count(*) FILTER (WHERE c.id IS NOT NULL AND x.state = 'CONFIRMED_OUTSTANDING'))::bigint AS confirmed,$a$,
    $b$(count(*) FILTER (WHERE c.id IS NOT NULL AND x.state = 'CONFIRMED_OUTSTANDING' AND x.basis <> 'ELECTIVE'))::bigint AS confirmed,$b$,
    $a$(count(*) FILTER (WHERE c.id IS NOT NULL AND ev.evidence = 'NO_RESULT'))::bigint AS no_result$a$,
    $b$(count(*) FILTER (WHERE c.id IS NOT NULL AND ev.evidence = 'NO_RESULT' AND x.basis <> 'ELECTIVE'))::bigint AS no_result$b$]);

COMMIT;
