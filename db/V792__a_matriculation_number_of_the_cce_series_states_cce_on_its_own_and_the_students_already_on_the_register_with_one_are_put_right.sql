-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V792 · a matriculation number of the CCE series states CCE on its own, and the students already on the register with one are put right
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The user's word (29 November 2026), after V790: "see matriculation number format of cce students BSU/CCE/PT/PHL/22/418 — this alone should
--  also place them in cce [the Centre], I reupload the file but it didn't update them, cce dashboard still reads 0 students".
--
--  The University's own matriculation number says which students the Centre matriculated: the old portal's BSU/CCE/PT/<department>/<yy>/<number>
--  (and, once the Registry sets the CCE route's segment, the portal's own MOAU/<segment>/…). V790 filed a student CCE when the file stated it (an Entry Mode, a Route, a Study Mode); a file that carried only
--  the number — as the 18 part-time Philosophy students' did, their Entry Mode column being UTME or silent — was still filed UTME and full-time.
--
--  1 · people.matric_states_cce(matric): whether a matriculation number is the Centre's — the old portal's CCE and PT as two consecutive parts, always
--      (BSU/CCE/PT/PHL/22/418); or, where the Registry has set the CCE route's segment (V381: printed after the University code, MOAU/CCE/…), that
--      segment as the part after the University code; any case. The route's series is a numbering run that never appears in a number and is not read.
--  2 · The Student biography upload (people.upload_states_cce, now reading the row's matric), the Students upload (its V381 reading plus the
--      matric) and the upload preview (both kinds) read such a number as CCE: a new student is filed CCE and part-time, whatever the Entry Mode
--      column says (never a postgraduate programme's row, on either tab); a student already on the portal is re-filed exactly as V790 re-files one a
--      file states CCE for — only by the Academic Office or the Registry, never one with the traces of full-time study.
--  3 · people.repair_cce_by_matric(): the students ALREADY on the register with a matriculation number of the CCE series, filed UTME and
--      full-time and active, who people.cce_refile_blocker finds nothing against (not matriculated by the portal, no placement the portal
--      recorded, no registration, result, payment, hostel place, …), are filed CCE and part-time — once, as this file is applied, so the
--      students an earlier upload filed UTME are counted without another upload and whichever office the uploader was. The migration is the
--      Academic Office's actor, as every repair of the register has been; the route guard of V379 asks for that office and a reason, and has them.
--      Run again, it finds nothing to do.
--  Restated by anchor from the live text of people.import_students_rows (the CCE reading) and people.preview_register_upload (the students
--  kind), each fragment exactly once (a fragment already replaced is left).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V792: a matriculation number of the CCE series states CCE', true);

-- ── 1 · what the matriculation number says ──
CREATE OR REPLACE FUNCTION people.matric_states_cce(p_matric text) RETURNS boolean LANGUAGE sql STABLE AS $fn$
    SELECT strpos(n.m, '/CCE/PT/') > 0
           OR coalesce(split_part(n.m, '/', 3) = (SELECT r.matric_segment FROM policy.study_route r WHERE r.code = 'CCE'), false)
      FROM (SELECT '/' || replace(upper(btrim(coalesce(p_matric, ''))), '-', '/') || '/' AS m) n
$fn$;
COMMENT ON FUNCTION people.matric_states_cce(text) IS
  'V792: whether a matriculation number is of the Centre for Continuing Education''s — the old portal''s CCE and PT as two consecutive parts, always (BSU/CCE/PT/PHL/22/418); or, where the Registry has set the CCE route''s segment (policy.study_route.matric_segment, V381), that segment as the part after the University code (MOAU/CCE/…); any case. The route''s series (a numbering run) never appears in a number and is not read.';

-- ── 2 · the Student biography upload's reading gains the matriculation number (V790's function, restated whole) ──
CREATE OR REPLACE FUNCTION people.upload_states_cce(p_row jsonb) RETURNS boolean LANGUAGE sql STABLE AS $fn$
    WITH r AS (
        SELECT upper(btrim(coalesce(p_row->>'entryMode', p_row->>'entry_mode', p_row->>'mode_entry', ''))) AS mode,
               btrim(coalesce(p_row->>'programme', p_row->>'programmeCode', p_row->>'programme_code', p_row->>'course', '')) AS prog,
               upper(btrim(coalesce(p_row->>'matric', p_row->>'matricNo', p_row->>'matric_no', p_row->>'matno', p_row->>'regNo', ''))) AS matric)
    SELECT (r.mode IN ('CCE', 'PART TIME', 'PART-TIME', 'PART_TIME') OR r.mode LIKE '%CONTINUING%'
            OR people.matric_states_cce(r.matric)
            OR (r.mode IN ('', 'UTME')
                AND (upper(coalesce(p_row->>'route', p_row->>'admissionRoute', p_row->>'admission_route', '')) ~ '(CCE|CONTINUING)'
                     OR upper(coalesce(p_row->>'studyMode', p_row->>'study_mode', '')) ~ 'PART')))
           AND coalesce((SELECT p.category <> 'POST GRADUATE' FROM ref.programme p WHERE upper(p.code) = upper(r.prog) OR upper(p.name) = upper(r.prog)
                          ORDER BY (upper(p.code) = upper(r.prog)) DESC, p.archived, p.code LIMIT 1), true)
      FROM r
$fn$;
COMMENT ON FUNCTION people.upload_states_cce(jsonb) IS
  'V790, V792: whether a Student biography upload row states a student of the Centre for Continuing Education — an entry mode of CCE (or Part time, or a continuing-education wording), a matriculation number of the CCE series (people.matric_states_cce), or a route naming CCE or a study mode of part-time where the entry mode is silent or UTME; never a postgraduate programme''s row. The preview reads the same.';

DO $v792_stu$
DECLARE d text := replace(pg_get_functiondef('people.import_students_rows(jsonb)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$               OR upper(coalesce(r->>'studyMode', r->>'study_mode', '')) ~ 'PART' THEN$a$;
        b0 text := $b$               OR upper(coalesce(r->>'studyMode', r->>'study_mode', '')) ~ 'PART'
               OR (people.matric_states_cce(v_matric) AND NOT EXISTS (SELECT 1 FROM ref.programme pp WHERE pp.code = v_prog_code AND pp.category = 'POST GRADUATE')) THEN   -- V792: a matriculation number of the Centre's series says it alone (never a postgraduate programme's row)$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF (length(d) - length(replace(d, b0, ''))) / length(b0) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V792: people.import_students_rows(jsonb) is not as it was read (students: the CCE reading: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v792_stu$;

DO $v792_pre$
DECLARE d text := replace(pg_get_functiondef('people.preview_register_upload(text,jsonb)'::regprocedure), E'\r', '');
        c int; ch boolean := false;
        a0 text := $a$                         OR upper(coalesce(n.x->>'studyMode', n.x->>'study_mode', '')) ~ 'PART') THEN 'CCE'$a$;
        b0 text := $b$                         OR upper(coalesce(n.x->>'studyMode', n.x->>'study_mode', '')) ~ 'PART'
                         OR (people.matric_states_cce(n.matric) AND NOT EXISTS (SELECT 1 FROM ref.programme pp WHERE pp.category = 'POST GRADUATE' AND (upper(pp.code) = upper(n.prog_text) OR upper(pp.name) = upper(n.prog_text))))) THEN 'CCE'$b$;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF (length(d) - length(replace(d, b0, ''))) / length(b0) = 1 THEN NULL;   -- already made
    ELSIF c = 1 THEN d := replace(d, a0, b0); ch := true;
    ELSE RAISE EXCEPTION 'V792: people.preview_register_upload(text,jsonb) is not as it was read (preview: the students kind: the anchor is there % times)', c; END IF;
    IF ch THEN EXECUTE d; END IF;
END $v792_pre$;

-- ── 3 · the students already on the register with a matriculation number of the CCE series ──
CREATE OR REPLACE FUNCTION people.repair_cce_by_matric() RETURNS integer LANGUAGE plpgsql AS $fn$
DECLARE s record; n integer := 0; k integer; v_mine boolean;
BEGIN
    v_mine := people.defer_positions();   -- the students' positions are refreshed once, together (V463)
    FOR s IN SELECT x.id FROM people.student x
              WHERE x.entry_mode = 'UTME' AND x.study_mode = 'FULL_TIME' AND x.status = 'ACTIVE' AND x.matric_no IS NOT NULL
                AND people.matric_states_cce(x.matric_no)
                AND NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = x.programme_code AND p.category = 'POST GRADUATE')
              ORDER BY x.matric_no
    LOOP
        IF people.cce_refile_blocker(s.id) IS NULL THEN
            UPDATE people.student SET entry_mode = 'CCE', study_mode = 'PART_TIME'
             WHERE id = s.id AND entry_mode = 'UTME' AND study_mode = 'FULL_TIME' AND status = 'ACTIVE';   -- as it was read
            GET DIAGNOSTICS k = ROW_COUNT;
            n := n + k;
        END IF;
    END LOOP;
    IF v_mine THEN PERFORM people.refresh_deferred_positions(); END IF;
    RETURN n;
END $fn$;
COMMENT ON FUNCTION people.repair_cce_by_matric() IS
  'V792: files CCE and part-time the students on the register with a matriculation number of the CCE series (people.matric_states_cce) who are filed UTME and full-time and active and whom people.cce_refile_blocker finds nothing against; returns how many. The route is moved only by the Academic Office or the Registry (the guard of V379), so it is run as one of them (the migration is), with a reason.';

DO $v792_repair$
DECLARE n integer;
BEGIN
    n := people.repair_cce_by_matric();
    RAISE NOTICE 'V792: % student(s) with a matriculation number of the CCE series filed CCE and part-time', n;
END $v792_repair$;

COMMIT;

-- Rollback (by hand): DROP FUNCTION people.repair_cce_by_matric(); the two importers' and the preview's fragments back to V790's text (the
-- "OR people.matric_states_cce(...)" lines out), people.upload_states_cce back to V790's body, then DROP FUNCTION people.matric_states_cce(text).
-- A student the repair filed CCE stays CCE (the Academic Office moves one off the route on the student's edit page, study mode first, with a reason).
