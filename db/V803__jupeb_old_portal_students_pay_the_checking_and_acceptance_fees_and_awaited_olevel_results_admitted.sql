-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V803 · JUPEB: the old portal's students pay the admission fees the old portal never took; an applicant whose O'Level result is
--         awaited (AR) is admitted and supplies the result later
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 6 December 2026: "Jupeb legacy applicant upload did not pay for checking admission and also acceptance
--  letter on the old portal, but during upload it creates those records for them as though they paid; enable them to pay all the
--  outstanding fee, and school fees; also accept awaiting result AR to be giving admission also, they will provide their results as
--  time goes on".
--
--  1. The old portal's students (jupeb.application.legacy_source = 'OLD_PORTAL', V345). The upload makes each one a STUDENT and writes no
--     payment, yet jupeb.status_checking read any STUDENT as having checked (may_check through "student"): their admission status, status
--     slip and admission letter opened free, and the checking fee could not be paid at all once the session's checking window closed
--     (JUPEB_CHECKING_CLOSED). From V803, while such a student is in study (not COMPLETED):
--       · the status checking fee is owed until it is paid: may_pay whatever the window (their admission was the old portal's; the window
--         is the new applicants'), and may_check — the admission status, the status slip, the admission letter — only once it is paid;
--       · the acceptance fee follows it, as for every applicant (jupeb.new_fee_reference's own rule: acceptance once the status reads
--         ADMITTED), and the acceptance letter follows the acceptance fee (unchanged);
--       · school fees follow both (JUPEB_OLD_PORTAL_FEES_FIRST), as an applicant's follow acceptance;
--       · they stay STUDENT: their classes, subjects, attendance and the rest go on; what they owe stops nothing it did not stop already
--         (the examination clearance reads the school fee, V354/V365).
--     A school fee is frozen on the record the first time it is charged (V342), on the category the record gives; an old-portal student
--     whose programme the upload did not carry reads as Non-Science, so a Science student would have been charged, and frozen at, the
--     lower fee. A school fee is now charged only once the category can be told — the programme, the stream or the category on record
--     (JUPEB_PROGRAMME_FIRST): such a student registers their subject combination first, which sets the stream (V345's
--     jupeb.register_subjects); a combination that names no area sets none, and the fee is then charged as before V803 rather than held
--     for good. What holds a school fee back is one rule, jupeb.school_fee_hold, read by the fee, its reminder and the pages. The
--     reminders are as V347 left them — none for an old-portal student while no old-portal payment of theirs is on the record — save
--     that the school-fee reminder waits while the fee is held, never asking for a fee the portal refuses. Nothing else about who pays
--     what, the amounts or the upload changes; the old portal's payments, put on the record (V347's upload), are read as paid as before.
--  2. An applicant whose O'Level result is awaited (AR): jupeb.olevel took AR, but jupeb.olevel_check counted it as no credit, so the
--     application could not be submitted (JUPEB_INCOMPLETE), and nothing after submission reads O'Level. From V803 an awaited subject counts
--     toward the requirement provisionally: five credits including English Language and Mathematics, at no more than two sittings, counting
--     the subjects awaited, meets it provisionally (jupeb.olevel_check: awaiting, awaiting_subjects, provisional); a sitting whose every
--     subject is awaited needs no result slip at submission (jupeb.olevel_sitting_awaited). The JUPEB Office decides eligibility and
--     admission as it always has. Once the result is released the candidate supplies it on the portal at any stage after submission —
--     the grade of each subject entered as AR, under the same sitting, body, number and year (jupeb.supply_awaited_results; a grade already
--     released is never changed there), and the sitting's result slip (jupeb.awaited_result_upload_open) — and the JUPEB Office verifies
--     the slip as any document; a sitting whose slip was on file at submission (some grades released) has that slip asked again once its
--     awaited grades are supplied. English and Mathematics are one subject each however a sitting spells them, so an awaited subject is
--     never counted beside its own credit. A grade entered wrongly is corrected by the JUPEB Office, with a reason, on the record
--     (jupeb.correct_olevel_grade; AR again sends it back to the candidate). A result that falls short is shown to the JUPEB Office as not
--     meeting the requirement, and the admission letter says so; nothing is decided on its own.
--  No payment, reference, refund, registration or decision is written or changed by this migration.
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'jupeb', true),
       set_config('moaum.reason', 'V803: the old portal''s JUPEB students pay the admission fees; an awaited O''Level result admitted', true);

-- ── 1 · admission status checking: the old portal's students owe the fee and may pay it at any time ──────────────────────────────
-- Restated in full. For every other application each column is exactly what it was (V342): the old-portal branch is the only addition.
CREATE OR REPLACE FUNCTION jupeb.status_checking(p_app uuid)
 RETURNS TABLE(valid boolean, window_state text, window_open boolean, paid boolean, paid_at timestamp with time zone, may_pay boolean, may_check boolean, accepted boolean, status text)
 LANGUAGE sql
 STABLE
AS $function$
    WITH a AS (SELECT * FROM jupeb.application WHERE id = p_app),
    w AS (SELECT ws.state FROM a CROSS JOIN LATERAL policy.window_state('JUPEB_ADMISSION_STATUS_CHECKING', a.session, NULL) ws),
    v AS (SELECT a.state NOT IN ('DRAFT', 'WITHDRAWN') AND a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL AS valid,
                 jupeb.paid_at(a.id, 'STATUS_CHECKING') AS paid_at, jupeb.paid_at(a.id, 'ACCEPTANCE') IS NOT NULL AS accepted,
                 a.state IN ('STUDENT', 'COMPLETED') AS student, a.state,
                 /* V803: a student the old portal admitted, in study: the fee the old portal never took is owed — payable whatever the
                    window (the window is the new applicants'), and the status is read once it is paid */
                 coalesce(a.legacy_source = 'OLD_PORTAL' AND a.state <> 'COMPLETED', false) AS owes_old
            FROM a),
    k AS (SELECT v.*, w.state AS ws,
                 CASE WHEN v.owes_old THEN v.paid_at IS NOT NULL
                      ELSE (v.paid_at IS NOT NULL AND w.state = 'OPEN') OR v.accepted OR v.student END AS sees
            FROM v, w)
    SELECT k.valid, k.ws, k.ws = 'OPEN', k.paid_at IS NOT NULL, k.paid_at,
           k.valid AND k.paid_at IS NULL AND (k.ws = 'OPEN' OR k.owes_old),
           k.valid AND k.sees,
           k.accepted,
           CASE WHEN k.valid AND k.sees THEN
                CASE WHEN k.state IN ('ADMITTED', 'STUDENT', 'COMPLETED') THEN 'ADMITTED'
                     WHEN k.state IN ('NOT_ADMITTED', 'INELIGIBLE') THEN 'NOT_ADMITTED'
                     WHEN k.state = 'PENDING' THEN 'PENDING'
                     WHEN k.state = 'RETURNED' THEN 'REQUIRES_REVIEW'
                     ELSE 'PROCESSING' END END
      FROM k
$function$;
COMMENT ON FUNCTION jupeb.status_checking(uuid) IS
  'V342: admission status checking of a JUPEB application — valid once submitted with the fee paid; payable while the session''s window is open; the status read once paid (in the window), accepted or a student. V803: a student the old portal admitted (legacy_source OLD_PORTAL), in study, owes the fee: payable whatever the window, the status read once it is paid.';

-- ── 2 · the fees a student draws: the checking fee without the window for the old portal's; school fees after both admission fees;
--       a school fee only once the category can be told ────────────────────────────────────────────────────────────────────────────
-- What holds a school fee back, read by jupeb.new_fee_reference (which refuses it), the reminders (which wait for it) and the pages
-- (which say it): OLD_PORTAL_FEES — a student the old portal admitted, in study, with the status checking fee or the acceptance fee
-- unpaid; PROGRAMME — a student whose programme is not on record and who has not registered a combination (the fee is Science or
-- Non-Science and frozen the first time it is charged; registering the combination sets the programme). A combination registered
-- that names no area sets none, and the fee is then charged as before V803 (Non-Science) rather than held for good.
CREATE OR REPLACE FUNCTION jupeb.school_fee_hold(p_app uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
    SELECT CASE
             WHEN coalesce(a.legacy_source = 'OLD_PORTAL' AND a.state NOT IN ('COMPLETED', 'WITHDRAWN'), false)
                  AND (jupeb.paid_at(a.id, 'STATUS_CHECKING') IS NULL OR jupeb.paid_at(a.id, 'ACCEPTANCE') IS NULL) THEN 'OLD_PORTAL_FEES'
             WHEN a.state = 'STUDENT' AND a.school_fee_total IS NULL AND a.fee_category IS NULL AND a.stream IS NULL AND a.programme_code IS NULL
                  AND a.subjects_registered_at IS NULL THEN 'PROGRAMME'
           END
      FROM jupeb.application a WHERE a.id = p_app
$function$;
COMMENT ON FUNCTION jupeb.school_fee_hold(uuid) IS
  'V803: what holds a JUPEB school fee back — OLD_PORTAL_FEES (a student the old portal admitted, in study, with the status checking or the acceptance fee unpaid), PROGRAMME (a student with no programme on record and no combination registered: the fee would be frozen on a guess), or NULL. jupeb.new_fee_reference refuses a school fee while it holds; the school-fee reminder waits for it.';

DO $v803_fee$
DECLARE d text := replace(pg_get_functiondef('jupeb.new_fee_reference(uuid,text)'::regprocedure), E'\r', '');
        a1 text := $a$IF NOT ck.window_open THEN RAISE EXCEPTION 'JUPEB_CHECKING_CLOSED$a$;
        b1 text := $b$IF NOT ck.may_pay THEN RAISE EXCEPTION 'JUPEB_CHECKING_CLOSED$b$;
        a2 text := $a$        st := jupeb.setting_of(a.session);$a$;
        b2 text := $b$        -- V803: what holds a school fee back (jupeb.school_fee_hold): the admission fees the old portal never took, then a programme not on record
        IF jupeb.school_fee_hold(p_app) = 'OLD_PORTAL_FEES' THEN
            RAISE EXCEPTION 'JUPEB_OLD_PORTAL_FEES_FIRST: the admission status checking fee and the acceptance fee were not paid on the old portal; pay them first, then the school fees' USING ERRCODE = '23514',
                HINT = 'Both are paid on the Admission tab of your JUPEB portal, the checking fee first.';
        ELSIF jupeb.school_fee_hold(p_app) = 'PROGRAMME' THEN
            RAISE EXCEPTION 'JUPEB_PROGRAMME_FIRST: your programme is not on record, and it decides whether you pay the Science or the Non-Science school fee' USING ERRCODE = '23514',
                HINT = 'Register your subject combination on the Subjects tab of your JUPEB portal first; then pay the school fee.';
        END IF;
        st := jupeb.setting_of(a.session);$b$;
        c1 int; c2 int;
BEGIN
    IF position('JUPEB_OLD_PORTAL_FEES_FIRST' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    c2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
    IF c1 <> 1 OR c2 <> 1 THEN
        RAISE EXCEPTION 'V803: jupeb.new_fee_reference is not as it was read (the anchors are there % and % times)', c1, c2;
    END IF;
    EXECUTE replace(replace(d, a1, b1), a2, b2);
END $v803_fee$;

-- the school-fee reminder of a student waits while the fee is held: it would ask for a fee the portal refuses (a student the old portal
-- admitted is reminded at all only once an old-portal payment of theirs is on the record, V347; that is unchanged)
DO $v803_remind$
DECLARE d text := replace(pg_get_functiondef('jupeb.due_reminders(timestamp with time zone,text)'::regprocedure), E'\r', '');
        a1 text := $a$          FROM a CROSS JOIN LATERAL jupeb.school_fees(a.id) sf WHERE a.state = 'STUDENT' AND sf.outstanding > 0$a$;
        b1 text := $b$          FROM a CROSS JOIN LATERAL jupeb.school_fees(a.id) sf WHERE a.state = 'STUDENT' AND sf.outstanding > 0
           AND jupeb.school_fee_hold(a.id) IS NULL   -- V803: never a reminder for a fee the portal refuses$b$;
        c1 int;
BEGIN
    IF position('-- V803: never a reminder for a fee the portal refuses' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V803: jupeb.due_reminders is not as it was read (the school-fee anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v803_remind$;

-- ── 3 · an awaited O'Level result (AR) counts toward the requirement provisionally ──────────────────────────────────────────────
-- The result gains three columns, so the function is made again (a plain SQL function: jupeb.step_status reads it by name, and
-- JupebView reads every column). Without an AR grade every column is exactly what V342 gave.
DO $v803_drop$
BEGIN
    IF to_regprocedure('jupeb.olevel_check(uuid)') IS NOT NULL
       AND position('provisional' in pg_get_function_result('jupeb.olevel_check(uuid)'::regprocedure)) = 0 THEN
        DROP FUNCTION jupeb.olevel_check(uuid);
    END IF;
END $v803_drop$;

CREATE OR REPLACE FUNCTION jupeb.olevel_check(p_app uuid)
 RETURNS TABLE(credits integer, english boolean, mathematics boolean, sittings integer, ok boolean, reasons text[],
               awaiting integer, awaiting_subjects text[], provisional boolean)
 LANGUAGE sql
 STABLE
AS $function$
    WITH best AS (
        SELECT upper(btrim(subject)) AS subject, min(btrim(subject)) AS shown,
               bool_or(grade IN ('A1', 'B2', 'B3', 'C4', 'C5', 'C6')) AS credit,
               bool_or(grade = 'AR') AS awaited
          FROM jupeb.olevel WHERE application_id = p_app GROUP BY upper(btrim(subject))
    ), per AS (
        SELECT sitting, count(DISTINCT exam_type) AS bodies, count(DISTINCT coalesce(exam_number, '')) AS numbers, count(DISTINCT coalesce(exam_year, 0)) AS years,
               bool_or(exam_number IS NULL OR btrim(exam_number) = '') AS no_number, bool_or(exam_year IS NULL) AS no_year,
               max(exam_type) AS body, max(upper(btrim(coalesce(exam_number, '')))) AS number
          FROM jupeb.olevel WHERE application_id = p_app GROUP BY sitting
    ), s AS (SELECT count(*)::int AS n, coalesce(bool_or(no_number), false) AS no_number, coalesce(bool_or(no_year), false) AS no_year,
                    coalesce(bool_or(bodies > 1 OR numbers > 1 OR years > 1), false) AS mixed,
                    count(*) = 2 AND count(DISTINCT body || '|' || number) = 1 AS twice
               FROM per),
    d AS (SELECT a.olevel_sittings AS declared FROM jupeb.application a WHERE a.id = p_app),
    /* V803: a subject awaited (AR) and not a credit at the other sitting — English and Mathematics one subject however each sitting
       spells them, so an awaited "English" is not counted beside a credit in "English Language" */
    nk AS (SELECT CASE WHEN subject ~ '^ENGLISH' THEN 'ENGLISH' WHEN subject ~ '^(MATHEMATICS|MATHS|GENERAL MATHEMATICS)' THEN 'MATHEMATICS' ELSE subject END AS k,
                  bool_or(credit) AS credit, bool_or(awaited) AS awaited, min(shown) AS shown
             FROM best GROUP BY 1),
    x AS (SELECT count(*) FILTER (WHERE credit)::int AS credits,
                 (SELECT count(*) FILTER (WHERE nk.awaited AND NOT nk.credit) FROM nk)::int AS awaiting,
                 (SELECT coalesce(array_agg(nk.shown ORDER BY nk.shown) FILTER (WHERE nk.awaited AND NOT nk.credit), '{}') FROM nk) AS awaiting_subjects,
                 coalesce(bool_or(credit) FILTER (WHERE subject ~ '^ENGLISH'), false) AS eng,
                 coalesce(bool_or(credit OR awaited) FILTER (WHERE subject ~ '^ENGLISH'), false) AS eng_or_awaited,
                 coalesce(bool_or(credit) FILTER (WHERE subject ~ '^(MATHEMATICS|MATHS|GENERAL MATHEMATICS)'), false) AS maths,
                 coalesce(bool_or(credit OR awaited) FILTER (WHERE subject ~ '^(MATHEMATICS|MATHS|GENERAL MATHEMATICS)'), false) AS maths_or_awaited
            FROM best),
    r AS (SELECT array_remove(ARRAY[
                CASE WHEN s.n = 0 THEN 'no O''Level result entered' END,
                CASE WHEN d.declared IS NOT NULL AND s.n > 0 AND s.n <> d.declared
                     THEN 'you declared ' || CASE d.declared WHEN 1 THEN 'one sitting' ELSE 'two sittings' END || ' but entered results for ' || CASE s.n WHEN 1 THEN 'one' ELSE 'two' END END,
                CASE WHEN s.no_number THEN 'each sitting needs its examination number' END,
                CASE WHEN s.no_year THEN 'each sitting needs its examination year' END,
                CASE WHEN s.mixed THEN 'every subject of a sitting has the same examination body, number and year' END,
                CASE WHEN s.twice THEN 'the two sittings are the same result' END,
                CASE WHEN s.n > 0 AND x.credits + x.awaiting < 5
                     THEN 'fewer than five credits (' || x.credits || CASE WHEN x.awaiting > 0 THEN ', and ' || x.awaiting || ' awaited' ELSE '' END || ')' END,
                CASE WHEN s.n > 0 AND NOT x.eng_or_awaited THEN 'no credit in English Language' END,
                CASE WHEN s.n > 0 AND NOT x.maths_or_awaited THEN 'no credit in Mathematics' END], NULL) AS reasons
            FROM s, x, d)
    SELECT x.credits, x.eng, x.maths, s.n, cardinality(r.reasons) = 0 AND s.n BETWEEN 1 AND 2, r.reasons,
           x.awaiting, x.awaiting_subjects,
           /* met only by counting what is awaited: the admission stands on the result */
           cardinality(r.reasons) = 0 AND s.n BETWEEN 1 AND 2 AND NOT (x.credits >= 5 AND x.eng AND x.maths)
      FROM x, s, r
$function$;
COMMENT ON FUNCTION jupeb.olevel_check(uuid) IS
  'V342: the JUPEB O''Level requirement — five credits including English Language and Mathematics, at no more than two sittings, each sitting one body, number and year. V803: a subject awaited (AR) counts toward it provisionally: ok with provisional true when the requirement is met only by counting awaiting (the subjects awaited and not a credit at the other sitting, awaiting_subjects).';

-- a sitting whose every subject is awaited: its result slip is not yet issued, so it is not asked for at submission
CREATE OR REPLACE FUNCTION jupeb.olevel_sitting_awaited(p_app uuid, p_sitting integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
    SELECT EXISTS (SELECT 1 FROM jupeb.olevel o WHERE o.application_id = p_app AND o.sitting = p_sitting)
       AND NOT EXISTS (SELECT 1 FROM jupeb.olevel o WHERE o.application_id = p_app AND o.sitting = p_sitting AND o.grade <> 'AR')
$function$;
COMMENT ON FUNCTION jupeb.olevel_sitting_awaited(uuid, integer) IS
  'V803: every subject of the sitting is awaited (AR): the sitting''s O''Level result slip is not asked for at submission; the candidate uploads it once released (jupeb.awaited_result_upload_open).';

DO $v803_steps$
DECLARE d text := replace(pg_get_functiondef('jupeb.step_status(uuid)'::regprocedure), E'\r', '');
        a1 text := $a$              WHERE NOT EXISTS (SELECT 1 FROM jupeb.document d WHERE d.application_id = p_app AND d.kind = q.kind AND coalesce(d.sitting, 0) = coalesce(q.sitting, 0)$a$;
        b1 text := $b$              WHERE NOT (q.kind = 'OLEVEL_RESULT' AND jupeb.olevel_sitting_awaited(p_app, q.sitting))   -- V803: not issued while the result is awaited
                AND NOT EXISTS (SELECT 1 FROM jupeb.document d WHERE d.application_id = p_app AND d.kind = q.kind AND coalesce(d.sitting, 0) = coalesce(q.sitting, 0)$b$;
        c1 int;
BEGIN
    IF position('-- V803: not issued while the result is awaited' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V803: jupeb.step_status is not as it was read (the documents anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v803_steps$;

-- ── 4 · the awaited result, supplied once released ───────────────────────────────────────────────────────────────────────────────
-- Only a subject entered as AR takes a grade here, in its own sitting (so under the same body, number and year); a grade already released
-- is never changed by the candidate after submission. While the application is a draft or returned, the O'Level step itself is edited.
CREATE OR REPLACE FUNCTION jupeb.supply_awaited_results(p_app uuid, p_grades jsonb)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
DECLARE a jupeb.application; g jsonb; v_sit int; v_sub text; v_grade text; v_id uuid; v_shown text; n int := 0; v_list text[] := '{}'; v_seen text[] := '{}';
        v_sits int[] := '{}'; v_docs int;
BEGIN
    SELECT * INTO a FROM jupeb.application WHERE id = p_app FOR UPDATE;
    IF a.id IS NULL THEN RAISE EXCEPTION 'no such JUPEB application' USING ERRCODE = '23503'; END IF;
    IF a.state IN ('DRAFT', 'RETURNED') THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_ON_THE_FORM: your application is with you: enter the grades on its O''Level step' USING ERRCODE = '23514';
    END IF;
    IF a.state = 'WITHDRAWN' THEN
        RAISE EXCEPTION 'JUPEB_WITHDRAWN: the application is withdrawn' USING ERRCODE = '23514';
    END IF;
    IF p_grades IS NULL OR jsonb_typeof(p_grades) <> 'array' OR jsonb_array_length(p_grades) = 0 THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_NONE: enter the released grade of at least one awaited subject' USING ERRCODE = '23514';
    END IF;
    FOR g IN SELECT x FROM jsonb_array_elements(p_grades) x LOOP
        v_sit := CASE WHEN coalesce(g->>'sitting', '') ~ '^[12]$' THEN (g->>'sitting')::int END;
        v_sub := upper(btrim(coalesce(g->>'subject', '')));
        v_grade := upper(btrim(coalesce(g->>'grade', '')));
        IF v_sit IS NULL OR v_sub = '' THEN
            RAISE EXCEPTION 'JUPEB_OLEVEL_NOT_AWAITED: each grade names its sitting (1 or 2) and subject' USING ERRCODE = '23514';
        END IF;
        IF (v_sit || '|' || v_sub) = ANY (v_seen) THEN
            RAISE EXCEPTION 'JUPEB_OLEVEL_TWICE: % of sitting % is entered twice', v_sub, v_sit USING ERRCODE = '23514';
        END IF;
        v_seen := v_seen || (v_sit || '|' || v_sub);
        IF v_grade NOT IN ('A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9') THEN
            RAISE EXCEPTION 'JUPEB_OLEVEL_GRADE: "%" is not a released grade; enter the grade on your result, A1 to F9', v_grade USING ERRCODE = '23514';
        END IF;
        v_id := NULL;
        SELECT o.id, btrim(o.subject) INTO v_id, v_shown FROM jupeb.olevel o
         WHERE o.application_id = p_app AND o.sitting = v_sit AND upper(btrim(o.subject)) = v_sub AND o.grade = 'AR'
         FOR UPDATE;
        IF v_id IS NULL THEN
            RAISE EXCEPTION 'JUPEB_OLEVEL_NOT_AWAITED: % of sitting % is not awaited on your record; only a subject entered as AR takes its grade here', v_sub, v_sit
                USING ERRCODE = '23514', HINT = 'A grade already on record is corrected by the JUPEB Office, with a reason, against your result slip.';
        END IF;
        UPDATE jupeb.olevel SET grade = v_grade WHERE id = v_id;
        n := n + 1;
        IF NOT v_sit = ANY (v_sits) THEN v_sits := v_sits || v_sit; END IF;
        v_list := v_list || (v_shown || ' ' || v_grade || ' (sitting ' || v_sit || ')');
    END LOOP;
    -- a sitting with grades released at submission had its slip on file then, showing AR: the released result is uploaded in its place
    UPDATE jupeb.document d SET status = 'REPLACEMENT_REQUIRED', reviewed_by = NULL, reviewed_at = now(),
           review_note = 'The released result of this sitting was entered: upload the released result in place of this one.'
     WHERE d.application_id = p_app AND d.kind = 'OLEVEL_RESULT' AND d.sitting = ANY (v_sits) AND d.status NOT IN ('REJECTED', 'REPLACEMENT_REQUIRED');
    GET DIAGNOSTICS v_docs = ROW_COUNT;
    PERFORM jupeb.app_event(p_app, 'OLEVEL_RESULT_SUPPLIED', 'Awaited O''Level result supplied: ' || array_to_string(v_list, ', ')
            || CASE WHEN v_docs > 0 THEN '; the released result slip is to be uploaded in place of the one on file' ELSE '' END);
    RETURN n;
END $function$;
COMMENT ON FUNCTION jupeb.supply_awaited_results(uuid, jsonb) IS
  'V803: the candidate supplies an awaited O''Level result once released, after submission — the grade of each subject entered as AR, in its own sitting ([{sitting, subject, grade}], A1 to F9); a grade already released is never changed here (the JUPEB Office corrects one: jupeb.correct_olevel_grade). A slip on file for a sitting supplied is asked again (REPLACEMENT_REQUIRED). Writes OLEVEL_RESULT_SUPPLIED on the record.';

-- the JUPEB Office corrects a grade on record after submission, with a reason (the result slip seen), on the record
CREATE OR REPLACE FUNCTION jupeb.correct_olevel_grade(p_app uuid, p_sitting integer, p_subject text, p_grade text, p_reason text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
DECLARE a jupeb.application; v_id uuid; v_old text; v_shown text; v_grade text := upper(btrim(coalesce(p_grade, '')));
BEGIN
    SELECT * INTO a FROM jupeb.application WHERE id = p_app FOR UPDATE;
    IF a.id IS NULL THEN RAISE EXCEPTION 'no such JUPEB application' USING ERRCODE = '23503'; END IF;
    IF a.state IN ('DRAFT', 'RETURNED') THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_ON_THE_FORM: the application is with the candidate, who corrects the O''Level step' USING ERRCODE = '23514';
    END IF;
    IF nullif(btrim(coalesce(p_reason, '')), '') IS NULL THEN
        RAISE EXCEPTION 'JUPEB_REASON: say why the grade is corrected (the result slip seen)' USING ERRCODE = '23514';
    END IF;
    IF v_grade NOT IN ('A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9', 'AR') THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_GRADE: "%" is not a grade; A1 to F9, or AR while the result is awaited', v_grade USING ERRCODE = '23514';
    END IF;
    SELECT o.id, o.grade, btrim(o.subject) INTO v_id, v_old, v_shown FROM jupeb.olevel o
     WHERE o.application_id = p_app AND o.sitting = p_sitting AND upper(btrim(o.subject)) = upper(btrim(coalesce(p_subject, '')))
     FOR UPDATE;
    IF v_id IS NULL THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_SUBJECT: % of sitting % is not on the record', btrim(coalesce(p_subject, '')), p_sitting USING ERRCODE = '23514';
    END IF;
    IF v_old = v_grade THEN
        RAISE EXCEPTION 'JUPEB_OLEVEL_SAME: % of sitting % is % already', v_shown, p_sitting, v_grade USING ERRCODE = '23514';
    END IF;
    UPDATE jupeb.olevel SET grade = v_grade WHERE id = v_id;
    PERFORM jupeb.app_event(p_app, 'OLEVEL_CORRECTED', v_shown || ' (sitting ' || p_sitting || ') ' || v_old || ' to ' || v_grade || ': ' || btrim(p_reason));
    RETURN v_old;
END $function$;
COMMENT ON FUNCTION jupeb.correct_olevel_grade(uuid, integer, text, text, text) IS
  'V803: the JUPEB Office corrects an O''Level grade on record after submission (a grade the candidate supplied wrongly, or AR again so the candidate supplies it), with the reason; returns the grade it was. Writes OLEVEL_CORRECTED on the record.';

-- the sitting's result slip, uploaded after submission: a sitting on record whose slip is not on file (the one an awaited sitting did not have)
CREATE OR REPLACE FUNCTION jupeb.awaited_result_upload_open(p_app uuid, p_sitting integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
    SELECT coalesce((
        SELECT a.state NOT IN ('DRAFT', 'RETURNED', 'WITHDRAWN')
           AND p_sitting BETWEEN 1 AND coalesce(a.olevel_sittings, 1)
           AND EXISTS (SELECT 1 FROM jupeb.olevel o WHERE o.application_id = a.id AND o.sitting = p_sitting)
           AND NOT EXISTS (SELECT 1 FROM jupeb.document d WHERE d.application_id = a.id AND d.kind = 'OLEVEL_RESULT' AND coalesce(d.sitting, 0) = p_sitting)
          FROM jupeb.application a WHERE a.id = p_app), false)
$function$;
COMMENT ON FUNCTION jupeb.awaited_result_upload_open(uuid, integer) IS
  'V803: after submission, an O''Level result slip may be uploaded for a declared sitting on record that has none on file — the sitting that was awaited at submission (every other sitting''s slip was required then). One the JUPEB Office asks to be replaced is replaced as before.';
