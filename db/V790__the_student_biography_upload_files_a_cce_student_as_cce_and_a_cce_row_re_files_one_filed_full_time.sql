-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V790 · a CCE student uploaded on the Student biography tab is filed CCE, and a row that states CCE re-files one wrongly filed full-time
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The user's word (29 November 2026), after the 18 part-time Philosophy students of the 2022/2023 intake were uploaded to Records → Migrate
--  from Old Portal on the Student biography tab: "after uploading is not counting cce students".
--
--  The cause, reproduced on a copy of main with made-up rows: the Student biography upload (people.import_biography_rows) did not know CCE. It
--  read an Entry Mode of CCE (or a Study Mode of Part time) as nothing it knew and filed the student UTME and FULL_TIME; every place the portal
--  counts the Centre's students reads entry_mode = 'CCE' (the CCE desk's students and programmes, the CCE classes and register counts, the
--  CCE fee lines, the portal windows), so the student was in none of them. The Students upload (core only) has read CCE since V381, but it
--  could not put the student right afterwards: an upload leaves an existing student's mode as it stands (people.upload_kept_mode re-files only
--  a postgraduate), so a student the biography upload had filed UTME stayed UTME whatever the file said.
--
--  1 · people.upload_states_cce(row): what makes a Student biography row a CCE student — an entry mode of CCE, PART TIME (or a CONTINUING
--      education wording); or, where the entry mode is silent or UTME, a route naming CCE or continuing education or a study mode that says
--      part-time. A Direct Entry, Transfer, JUPEB, Sandwich or postgraduate row with a part-time study mode stays that student's, and a
--      postgraduate programme's row is never CCE. The upload and its preview both read it. The Students (core only) upload keeps the reading
--      V381 gave it (its importer is restated only where it keeps an existing student's mode).
--  2 · The Student biography upload files a row that states CCE as CCE and PART_TIME (a new student; the check constraint ties the two).
--  3 · A row that states CCE re-files a student wrongly filed UTME, on either tab (people.upload_kept_mode, now given the student), when
--      people.cce_refile_blocker finds no reason not to: a student is moved onto the CCE route only by the Academic Office or the Registry
--      (the guard of V379, which stands: another office's upload leaves the student as filed) and with the reason V379 asks for, only a
--      student filed UTME and ACTIVE, one the portal did not matriculate, whose placement the portal did not record, and who has no course
--      registration, SIWES or Summer selection, result, computer-based test, payment or wallet entry, hostel allocation, deferment or
--      graduation record — the traces of a student who has studied or paid as a full-time student. A session enrolment is not one (the
--      Registry's "enrol current session" writes one for every active student). Nothing else is touched.
--  4 · The upload preview reads a biography file's CCE rows as the upload will, counts the new CCE students it files (newCce) and the students it
--      re-files (with the other entry-mode changes), and lists, with its reason, each student the file says is CCE whom the upload will not
--      re-file (cceHeld; the field 'entry mode held' in the changes). Nothing is hidden: a held student is told, not left as the failure
--      the user met.
--  5 · The trigger that keeps a student's stored position fresh (people.academic_position: the expected completion, the programme's length)
--      now also watches the entry mode and the study mode: a student moved onto the CCE route had kept the full-time position (four years
--      against the Centre's six) until another change touched the row. It covers the Academic Office's student edit page too.
--  Restated by anchor from the live text of people.import_students_rows (the mode it keeps), people.import_biography_rows and
--  people.preview_register_upload,
--  each fragment exactly once (a fragment already replaced is left; run again, the file finds its change made and does nothing).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V790: the register uploads file a CCE student as CCE', true);

-- ── 1 · what makes a Student biography row a CCE student ──
-- An entry mode of CCE (or Part time, or a continuing-education wording) says it. A route naming CCE or continuing education, or a study mode that says
-- part-time, says it only where the row's entry mode is silent or UTME: a Direct Entry, Transfer, JUPEB, Sandwich or postgraduate row with a part-time
-- study mode is that student, not a CCE one. A postgraduate programme's row is never CCE (the Centre takes undergraduates). The Students (core only)
-- upload keeps the reading V381 gave it.
CREATE OR REPLACE FUNCTION people.upload_states_cce(p_row jsonb) RETURNS boolean LANGUAGE sql STABLE AS $fn$
    WITH r AS (
        SELECT upper(btrim(coalesce(p_row->>'entryMode', p_row->>'entry_mode', p_row->>'mode_entry', ''))) AS mode,
               btrim(coalesce(p_row->>'programme', p_row->>'programmeCode', p_row->>'programme_code', p_row->>'course', '')) AS prog)
    SELECT (r.mode IN ('CCE', 'PART TIME', 'PART-TIME', 'PART_TIME') OR r.mode LIKE '%CONTINUING%'
            OR (r.mode IN ('', 'UTME')
                AND (upper(coalesce(p_row->>'route', p_row->>'admissionRoute', p_row->>'admission_route', '')) ~ '(CCE|CONTINUING)'
                     OR upper(coalesce(p_row->>'studyMode', p_row->>'study_mode', '')) ~ 'PART')))
           AND coalesce((SELECT p.category <> 'POST GRADUATE' FROM ref.programme p WHERE upper(p.code) = upper(r.prog) OR upper(p.name) = upper(r.prog)
                          ORDER BY (upper(p.code) = upper(r.prog)) DESC, p.archived, p.code LIMIT 1), true)
      FROM r
$fn$;
COMMENT ON FUNCTION people.upload_states_cce(jsonb) IS
  'V790: whether a Student biography upload row states a student of the Centre for Continuing Education — an entry mode of CCE (or Part time, or a continuing-education wording), or a route naming CCE or a study mode of part-time where the entry mode is silent or UTME; never a postgraduate programme''s row. The preview reads the same.';

-- ── 2 · why a student is not re-filed onto the CCE route by an upload ──
CREATE OR REPLACE FUNCTION people.cce_refile_blocker(p_student uuid) RETURNS text LANGUAGE plpgsql STABLE AS $fn$
DECLARE s record;
BEGIN
    SELECT st.entry_mode, st.status, st.matriculation_run INTO s FROM people.student st WHERE st.id = p_student;
    IF NOT FOUND THEN RETURN 'the student is not on the register'; END IF;
    IF coalesce(current_setting('moaum.maintenance', true), '') <> 'on'
       AND coalesce(nullif(current_setting('moaum.actor_office', true), ''), '') NOT IN ('academic', 'registrar', 'dregistrar', 'super') THEN
        RETURN 'only the Academic Office or the Registry moves a student onto the CCE route';
    END IF;
    IF nullif(btrim(coalesce(current_setting('moaum.reason', true), '')), '') IS NULL THEN RETURN 'a change of route is recorded with its reason'; END IF;
    IF s.entry_mode IS DISTINCT FROM 'UTME' THEN RETURN 'the student is filed ' || coalesce(s.entry_mode, 'with no entry mode') || ', not UTME'; END IF;
    IF s.status IS DISTINCT FROM 'ACTIVE' THEN RETURN 'the student is ' || lower(coalesce(s.status, 'of no status')) || ', not active'; END IF;
    IF s.matriculation_run IS NOT NULL THEN RETURN 'the portal matriculated the student'; END IF;
    IF people.placement_settled(p_student) IS NOT NULL THEN RETURN 'the portal recorded the student''s placement'; END IF;
    IF EXISTS (SELECT 1 FROM registration.course_registration x WHERE x.student_id = p_student) THEN RETURN 'the student has a course registration'; END IF;
    IF EXISTS (SELECT 1 FROM registration.siwes_registration x WHERE x.student_id = p_student) THEN RETURN 'the student has a SIWES registration'; END IF;
    IF EXISTS (SELECT 1 FROM registration.summer_selection x WHERE x.student_id = p_student) THEN RETURN 'the student has a Summer selection'; END IF;
    IF EXISTS (SELECT 1 FROM assessment.score x WHERE x.student_id = p_student) THEN RETURN 'the student has a result'; END IF;
    IF EXISTS (SELECT 1 FROM assessment.cbt_attempt x WHERE x.student_id = p_student) THEN RETURN 'the student has sat a computer-based test'; END IF;
    IF EXISTS (SELECT 1 FROM finance.payment_reference x WHERE x.student_id = p_student) THEN RETURN 'the student has a payment on record'; END IF;
    IF EXISTS (SELECT 1 FROM finance.wallet_entry x WHERE x.student_id = p_student) THEN RETURN 'the student has a wallet entry'; END IF;
    IF EXISTS (SELECT 1 FROM hostel.allocation x WHERE x.student_id = p_student) THEN RETURN 'the student has a hostel allocation'; END IF;
    IF EXISTS (SELECT 1 FROM people.deferment x WHERE x.student_id = p_student) THEN RETURN 'the student has a deferment'; END IF;
    IF EXISTS (SELECT 1 FROM records.graduand x WHERE x.student_id = p_student) THEN RETURN 'the student is on a graduation list'; END IF;
    RETURN NULL;
END $fn$;
COMMENT ON FUNCTION people.cce_refile_blocker(uuid) IS
  'V790: why an old-portal upload may not re-file this student onto the CCE route, as text; null when it may. The route is moved only by the Academic Office or the Registry (V379''s guard stands); only a student filed UTME and active, not matriculated by the portal, whose placement the portal did not record, and who has none of the traces of full-time study (a registration, a result, a payment, a hostel place, a deferment, a graduation record) — the students an upload made.';

-- ── 3 · the mode an upload leaves a student at ──
CREATE OR REPLACE FUNCTION people.upload_kept_mode(p_student uuid, p_old_mode text, p_new_mode text) RETURNS text LANGUAGE sql STABLE AS $fn$
    SELECT CASE WHEN p_new_mode = 'POSTGRADUATE' AND p_old_mode IS DISTINCT FROM 'POSTGRADUATE' AND p_old_mode IS DISTINCT FROM 'CCE'
                THEN 'POSTGRADUATE'
                WHEN p_new_mode = 'CCE' AND p_old_mode = 'UTME' AND people.cce_refile_blocker(p_student) IS NULL
                THEN 'CCE'
                ELSE p_old_mode END
$fn$;
COMMENT ON FUNCTION people.upload_kept_mode(uuid, text, text) IS
  'V790: the entry mode the Students and Student biography uploads leave a student at — re-filed POSTGRADUATE by a postgraduate programme''s row (never a CCE student), re-filed CCE by a row that states CCE when people.cce_refile_blocker finds no reason not to, otherwise as it stands.';

DO $v790_stu$
DECLARE d text := replace(pg_get_functiondef('people.import_students_rows(jsonb)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$                entry_mode = people.upload_kept_mode(people.student.entry_mode, EXCLUDED.entry_mode),$a$;
        b0 text := $b$                -- V790: a row that states CCE re-files a student wrongly filed full-time (people.cce_refile_blocker says when it may not)
                entry_mode = people.upload_kept_mode(people.student.id, people.student.entry_mode, EXCLUDED.entry_mode),
                study_mode = CASE WHEN people.upload_kept_mode(people.student.id, people.student.entry_mode, EXCLUDED.entry_mode) = 'CCE'
                                  THEN 'PART_TIME' ELSE people.student.study_mode END,$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF (length(d) - length(replace(d, b0, ''))) / length(b0) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.import_students_rows(jsonb) is not as it was read (students: the mode kept: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v790_stu$;

DO $v790_bio$
DECLARE d text := replace(pg_get_functiondef('people.import_biography_rows(jsonb)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$            IF v_mode NOT IN ('UTME', 'DIRECT_ENTRY', 'TRANSFER', 'POSTGRADUATE', 'JUPEB', 'SANDWICH') THEN v_mode := 'UTME'; END IF;$a$;
        b0 text := $b$            IF v_mode NOT IN ('UTME', 'DIRECT_ENTRY', 'TRANSFER', 'POSTGRADUATE', 'JUPEB', 'SANDWICH') THEN v_mode := 'UTME'; END IF;
            -- V790: the Student biography upload reads a CCE row as the Students upload does (it filed every such student UTME and full-time)
            IF people.upload_states_cce(r) THEN v_mode := 'CCE'; END IF;$b$;
        a1 text := $a$                                        status, matriculated_at)
            VALUES (gen_random_uuid(), v_matric, v_surname, v_others, v_sex, v_dob, v_state, v_jamb, v_prog_code, v_mode,
                    v_es, v_el, v_cl, 'ACTIVE', now())$a$;
        b1 text := $b$                                        status, matriculated_at, study_mode)
            VALUES (gen_random_uuid(), v_matric, v_surname, v_others, v_sex, v_dob, v_state, v_jamb, v_prog_code, v_mode,
                    v_es, v_el, v_cl, 'ACTIVE', now(), CASE WHEN v_mode = 'CCE' THEN 'PART_TIME' ELSE 'FULL_TIME' END)$b$;
        a2 text := $a$                entry_mode = people.upload_kept_mode(people.student.entry_mode, EXCLUDED.entry_mode),$a$;
        b2 text := $b$                -- V790: a row that states CCE re-files a student wrongly filed full-time (people.cce_refile_blocker says when it may not)
                entry_mode = people.upload_kept_mode(people.student.id, people.student.entry_mode, EXCLUDED.entry_mode),
                study_mode = CASE WHEN people.upload_kept_mode(people.student.id, people.student.entry_mode, EXCLUDED.entry_mode) = 'CCE'
                                  THEN 'PART_TIME' ELSE people.student.study_mode END,$b$;
        a3 text := $a$                   people.upload_kept_mode(people.student.entry_mode, EXCLUDED.entry_mode));$a$;
        b3 text := $b$                   people.upload_kept_mode(people.student.id, people.student.entry_mode, EXCLUDED.entry_mode));$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF (length(d) - length(replace(d, b0, ''))) / length(b0) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.import_biography_rows(jsonb) is not as it was read (biography: the mode read: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF (length(d) - length(replace(d, b1, ''))) / length(b1) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a1, b1); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.import_biography_rows(jsonb) is not as it was read (biography: the insert: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a2, ''))) / length(a2);
    IF (length(d) - length(replace(d, b2, ''))) / length(b2) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a2, b2); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.import_biography_rows(jsonb) is not as it was read (biography: the mode kept: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a3, ''))) / length(a3);
    IF (length(d) - length(replace(d, b3, ''))) / length(b3) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a3, b3); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.import_biography_rows(jsonb) is not as it was read (biography: the change test: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v790_bio$;

DO $v790_pre$
DECLARE d text := replace(pg_get_functiondef('people.preview_register_upload(text,jsonb)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$                    WHEN p_kind = 'biodata' AND n.mode_text = 'PG' THEN 'POSTGRADUATE'$a$;
        b0 text := $b$                    WHEN p_kind = 'biodata' AND people.upload_states_cce(n.x) THEN 'CCE'
                    WHEN p_kind = 'biodata' AND n.mode_text = 'PG' THEN 'POSTGRADUATE'$b$;
        a1 text := $a$               s.entry_mode AS old_mode,
               CASE WHEN p_kind = 'postgraduate' THEN 'POSTGRADUATE' ELSE people.upload_kept_mode(s.entry_mode, l.mode) END AS new_mode,$a$;
        b1 text := $b$               s.entry_mode AS old_mode,
               -- V790: a row that states CCE for a student filed otherwise, and why the upload does not re-file the student (null: it does)
               CASE WHEN p_kind <> 'postgraduate' AND l.mode = 'CCE' AND s.id IS NOT NULL AND s.entry_mode IS DISTINCT FROM 'CCE'
                    THEN people.cce_refile_blocker(s.id) END AS held,
               CASE WHEN p_kind = 'postgraduate' THEN 'POSTGRADUATE' ELSE people.upload_kept_mode(s.id, s.entry_mode, l.mode) END AS new_mode,$b$;
        a2 text := $a$              ('entry mode', c.old_mode, c.new_mode, 3)) f(field, old, new, rank)
         WHERE c.sid IS NOT NULL AND f.old IS DISTINCT FROM f.new)$a$;
        b2 text := $b$              ('entry mode', c.old_mode, c.new_mode, 3),
              ('entry mode held', c.old_mode, 'CCE: ' || c.held, 3)) f(field, old, new, rank)
         WHERE c.sid IS NOT NULL AND f.old IS DISTINCT FROM f.new AND (f.field <> 'entry mode held' OR c.held IS NOT NULL))$b$;
        a3 text := $a$        SELECT l.matric, s.id AS sid, btrim(coalesce(s.surname, '') || ', ' || coalesce(s.other_names, ''), ', ') AS name,$a$;
        b3 text := $b$        SELECT l.matric, l.mode AS file_mode, s.id AS sid, btrim(coalesce(s.surname, '') || ', ' || coalesce(s.other_names, ''), ', ') AS name,$b$;
        a4 text := $a$(SELECT 1 FROM changes x WHERE x.matric = c.matric)),$a$;
        b4 text := $b$(SELECT 1 FROM changes x WHERE x.matric = c.matric AND x.field <> 'entry mode held')),$b$;
        a5 text := $a$        'modeChanged', (SELECT count(*) FROM changes WHERE field = 'entry mode'),
$a$;
        b5 text := $b$        'modeChanged', (SELECT count(*) FROM changes WHERE field = 'entry mode'),
        'cceHeld', (SELECT count(*) FROM changes WHERE field = 'entry mode held'),
        'newCce', (SELECT count(*) FROM cmp WHERE sid IS NULL AND file_mode = 'CCE'),
$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF (length(d) - length(replace(d, b0, ''))) / length(b0) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: the mode as read: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF (length(d) - length(replace(d, b1, ''))) / length(b1) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a1, b1); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: the mode kept: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a2, ''))) / length(a2);
    IF (length(d) - length(replace(d, b2, ''))) / length(b2) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a2, b2); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: the changes: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a3, ''))) / length(a3);
    IF (length(d) - length(replace(d, b3, ''))) / length(b3) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a3, b3); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: the mode of the file: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a4, ''))) / length(a4);
    IF (length(d) - length(replace(d, b4, ''))) / length(b4) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a4, b4); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: unchanged: the anchor is there % times)', c; END IF;
    c := (length(d) - length(replace(d, a5, ''))) / length(a5);
    IF (length(d) - length(replace(d, b5, ''))) / length(b5) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a5, b5); ch := true;
    ELSE RAISE EXCEPTION 'V790: people.preview_register_upload(text,jsonb) is not as it was read (preview: the counts: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v790_pre$;

-- ── 4 · a change of route refreshes the student's stored position ──
-- people.academic_position (the expected completion, the programme's length, the session the student is in) reads the route, but the trigger that
-- keeps it fresh watched the status, level, entry session, entry level, programme and matric number only: a student moved onto CCE (by an upload now,
-- or by the Academic Office on the student's edit page) kept the full-time position (four years) until something else touched the row.
DO $v790_trg$
BEGIN
    IF (SELECT pg_get_triggerdef(t.oid) FROM pg_trigger t WHERE t.tgrelid = 'people.student'::regclass AND t.tgname = 'trg_position_student') NOT LIKE '%study_mode%' THEN
        DROP TRIGGER trg_position_student ON people.student;
        CREATE TRIGGER trg_position_student AFTER UPDATE OF status, current_level, entry_session, entry_level, programme_code, matric_no, entry_mode, study_mode ON people.student
            FOR EACH ROW WHEN (old.status IS DISTINCT FROM new.status OR old.current_level IS DISTINCT FROM new.current_level
                               OR old.entry_session IS DISTINCT FROM new.entry_session OR old.entry_level IS DISTINCT FROM new.entry_level
                               OR old.programme_code IS DISTINCT FROM new.programme_code OR old.matric_no IS DISTINCT FROM new.matric_no
                               OR old.entry_mode IS DISTINCT FROM new.entry_mode OR old.study_mode IS DISTINCT FROM new.study_mode)
            EXECUTE FUNCTION people.position_touch();
    END IF;
END $v790_trg$;

COMMIT;

-- Rollback (by hand, the three functions restated from V669 and V459, then):
--   DROP FUNCTION people.upload_kept_mode(uuid, text, text);
--   DROP FUNCTION people.cce_refile_blocker(uuid);
--   DROP FUNCTION people.upload_states_cce(jsonb);
--   and trg_position_student back to UPDATE OF status, current_level, entry_session, entry_level, programme_code, matric_no (the WHEN without the last two tests).
-- A student the upload filed CCE stays CCE (the Academic Office moves one off the route on the student's edit page, with a reason).
