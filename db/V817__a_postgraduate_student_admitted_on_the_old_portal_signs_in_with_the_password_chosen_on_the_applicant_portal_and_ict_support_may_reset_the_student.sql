-- ═════════════════════════════════════════════════════════════════════════════════════
--  V817 · a postgraduate student admitted on the old portal signs in with the password chosen on the applicant portal,
--         and ICT Support may reset the student's password
-- ═════════════════════════════════════════════════════════════════════════════════════
--  The owner's word (9 December 2026), with the screenshot of a postgraduate applicant's application page (admitted on the old portal and put on
--  the register by V712: admission number MOAUM/ADM/25/000011, "Sign in to the student portal with the admission number and the password you chose
--  here"): "pdg admitted student cant login nor change password". The student door and the forced change page work for the designed path (the
--  admission number is the first password while the student account is on it, and the password the applicant chooses is carried to it). Three things
--  made it fail for a student who followed the page, each reproduced on a made-up applicant:
--  1 · The carry (admissions.pg_applicant_password_carried, V709) copied a newly chosen applicant password to the student account only when the
--      account still held the applicant's OLD hash and had never been signed into. A School or ICT reset of the applicant's password (V706, V710,
--      V714: the applicant's hash only) between the admission and the choice, or a first sign-in of the student on the admission number that was left
--      without choosing, broke it: the page said "the password you chose here", the student door answered "That number and password do not match",
--      five tries locked the account for fifteen minutes (the admission number as well), and the only Change Password the student could reach was the
--      applicant portal's, which never reached the student account. From V817 the chosen password is carried to a student account that is still on its
--      first password (must change, no temporary password, no ICT reset) whatever its hash and whether or not it was signed into; an account whose
--      student chose a student password, or that holds a temporary password, or that ICT reset to the default credential, is left as it is.
--  2 · The accounts already diverged are repaired once (admissions.pg_repair_student_passwords, which can be run again): a student account still on its
--      first password whose applicant has signed in and chosen a password of their own takes that password, the lock cleared.
--      A password an applicant chose before the applicant portal refused such a thing that IS the student's own admission or matriculation number is never
--      carried or repaired (the student door refuses a person's own number for ever once it is a chosen password, V428): the account stays on its first password
--      and the admission number opens it. (admissions.pg_password_is_a_student_number compares the stored hash, which cannot be read back, with the number as
--      typed, in capitals, in small letters and with its first letter capitalised (Moaum/adm/…) or every word capitalised (Moaum/Adm/…), each with a space before or after it: the shapes a keyboard makes; the student
--      door refuses any case or trimmed variant, so a variant this list does not hold can still be carried: ICT Support's reset, which these students now have,
--      puts such an account back on its first password.)
--  3 · ICT Support's default-credential reset was refused for such a student for ever (iam.student_reset_check and helpdesk.bulk_reset_check:
--      RESET_NO_MATRIC, and RESET_STATUS because ADMITTED is not a status the policy lists), although the student door already opens on the admission
--      number as the first password. A postgraduate student with an admission number, no matriculation number yet and the status ADMITTED passes both
--      checks now; every other student is judged as before.
--  Restated by presence-checked anchors from the live text; applied twice the migration changes nothing.
-- ═════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'ict', true),
       set_config('moaum.reason', 'V817: postgraduate students admitted on the old portal sign in with the chosen password, ICT Support may reset them', true);

-- ── 0 · a chosen password that is the student's own number ──
CREATE OR REPLACE FUNCTION admissions.pg_password_is_a_student_number(p_hash text, p_student uuid) RETURNS boolean LANGUAGE sql STABLE AS $v817$
    SELECT coalesce(bool_or(p_hash = crypt(v.n, p_hash)), false)
      FROM people.student st
     CROSS JOIN LATERAL (SELECT DISTINCT x || sp AS n
                           FROM (SELECT st.admission_no AS a UNION ALL SELECT st.matric_no) q(a)
                           CROSS JOIN LATERAL (VALUES (btrim(q.a)), (upper(btrim(q.a))), (lower(btrim(q.a))), (initcap(lower(btrim(q.a)))), (upper(left(btrim(q.a), 1)) || lower(substr(btrim(q.a), 2)))) f(x)
                           CROSS JOIN (VALUES (''), (' ')) t(sp)
                          WHERE x IS NOT NULL AND x <> ''
                         UNION
                         SELECT sp || x FROM (SELECT st.admission_no AS a UNION ALL SELECT st.matric_no) q(a)
                           CROSS JOIN LATERAL (VALUES (btrim(q.a)), (upper(btrim(q.a))), (lower(btrim(q.a))), (initcap(lower(btrim(q.a)))), (upper(left(btrim(q.a), 1)) || lower(substr(btrim(q.a), 2)))) f(x)
                           CROSS JOIN (VALUES (' ')) t(sp)
                          WHERE x IS NOT NULL AND x <> '') v
     WHERE st.id = p_student
$v817$;
ALTER FUNCTION admissions.pg_password_is_a_student_number(text, uuid) COST 10000;
COMMENT ON FUNCTION admissions.pg_password_is_a_student_number(text, uuid) IS
  'V817: whether a password hash is the student''s own admission or matriculation number, as typed, in capitals, in small letters, with the first letter capitalised or every word capitalised, with a space before or after it (the student door refuses a person''s own number as a chosen password for ever)';

-- ── 1 · the carry ──
DO $v817_f1$
DECLARE d text := replace(pg_get_functiondef('admissions.pg_applicant_password_carried()'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v817a1$AND s.password_hash = OLD.password_hash AND s.last_signed_in_at IS NULL AND s.temp_expires_at IS NULL;$v817a1$];
        b text[] := ARRAY[
          $v817b1$AND s.temp_expires_at IS NULL
       -- V817: an account still on its first password takes the applicant's chosen password, whatever hash it holds and whether or not it was signed into
       -- (an applicant reset or a first sign-in left without choosing broke V709's rule); a student's own password, a temporary password and an ICT reset stay
       AND ((s.password_hash = OLD.password_hash AND s.last_signed_in_at IS NULL) OR (s.must_change AND s.support_reset_at IS NULL))
       AND NOT admissions.pg_password_is_a_student_number(NEW.password_hash, s.student_id);$v817b1$];
        i int; n int;
BEGIN
    IF position($v817m0$V817: an account still on its first password takes the applicant's chosen password$v817m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V817: admissions.pg_applicant_password_carried() is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v817_f1$;

-- ── 2 · the accounts already diverged ──
CREATE OR REPLACE FUNCTION admissions.pg_repair_student_passwords() RETURNS integer LANGUAGE plpgsql AS $v817$
DECLARE n integer;
BEGIN
    WITH fix AS (
        UPDATE iam.student_account s
           SET password_hash = p.password_hash, must_change = false, failed_attempts = 0, locked_until = NULL
          FROM admissions.pg_application ap
          JOIN admissions.pg_applicant p ON p.id = ap.applicant_id
         WHERE ap.student_id IS NOT NULL AND s.student_id = ap.student_id
           AND NOT p.must_change_password AND p.last_signed_in_at IS NOT NULL
           AND s.must_change AND s.temp_expires_at IS NULL AND s.support_reset_at IS NULL
           AND s.password_hash <> p.password_hash
           AND NOT admissions.pg_password_is_a_student_number(p.password_hash, s.student_id)
        RETURNING s.student_id)
    SELECT count(*) INTO n FROM fix;
    RETURN n;
END $v817$;
COMMENT ON FUNCTION admissions.pg_repair_student_passwords() IS
  'V817: a student account still on its first password (must change, no temporary password, no ICT reset) takes the password its applicant chose on the applicant portal (the applicant signed in and is not asked to change); answers how many were repaired; a second call finds none';

-- ── 3 · ICT Support's default-credential reset for an admitted postgraduate student with no matriculation number ──
DO $v817_f2$
DECLARE d text := replace(pg_get_functiondef('iam.student_reset_check(uuid)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v817a1$WHEN nullif(btrim(s.matric_no), '') IS NULL THEN 'RESET_NO_MATRIC'$v817a1$,
          $v817a2$WHEN NOT s.status = ANY (coalesce(g.student_reset_statuses, ARRAY['ACTIVE', 'PROBATION', 'DEFERRED', 'DORMANT', 'GRADUATED'])) THEN 'RESET_STATUS'$v817a2$];
        b text[] := ARRAY[
          $v817b1$-- V817: a postgraduate student on the register with an admission number and no matriculation number yet signs in on the admission number (the first password)
               WHEN nullif(btrim(s.matric_no), '') IS NULL AND NOT (s.entry_mode = 'POSTGRADUATE' AND s.status = 'ADMITTED' AND nullif(btrim(s.admission_no), '') IS NOT NULL) THEN 'RESET_NO_MATRIC'$v817b1$,
          $v817b2$WHEN NOT s.status = ANY (coalesce(g.student_reset_statuses, ARRAY['ACTIVE', 'PROBATION', 'DEFERRED', 'DORMANT', 'GRADUATED']))
                    AND NOT (s.entry_mode = 'POSTGRADUATE' AND s.status = 'ADMITTED' AND nullif(btrim(s.matric_no), '') IS NULL AND nullif(btrim(s.admission_no), '') IS NOT NULL) THEN 'RESET_STATUS'$v817b2$];
        i int; n int;
BEGIN
    IF position($v817m0$V817: a postgraduate student on the register with an admission number and no matriculation number yet$v817m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V817: iam.student_reset_check(uuid) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v817_f2$;

DO $v817_f3$
DECLARE d text := replace(pg_get_functiondef('helpdesk.bulk_reset_check(uuid,boolean,uuid[])'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v817a1$WHEN nullif(btrim(s.matric_no), '') IS NULL THEN 'RESET_NO_MATRIC'$v817a1$,
          $v817a2$WHEN NOT s.status = ANY (coalesce((SELECT g.student_reset_statuses FROM g), ARRAY['ACTIVE', 'PROBATION', 'DEFERRED', 'DORMANT', 'GRADUATED'])) THEN 'RESET_STATUS'$v817a2$];
        b text[] := ARRAY[
          $v817b1$-- V817: a postgraduate student on the register with an admission number and no matriculation number yet signs in on the admission number (the first password)
                    WHEN nullif(btrim(s.matric_no), '') IS NULL AND NOT (s.entry_mode = 'POSTGRADUATE' AND s.status = 'ADMITTED' AND nullif(btrim(s.admission_no), '') IS NOT NULL) THEN 'RESET_NO_MATRIC'$v817b1$,
          $v817b2$WHEN NOT s.status = ANY (coalesce((SELECT g.student_reset_statuses FROM g), ARRAY['ACTIVE', 'PROBATION', 'DEFERRED', 'DORMANT', 'GRADUATED']))
                         AND NOT (s.entry_mode = 'POSTGRADUATE' AND s.status = 'ADMITTED' AND nullif(btrim(s.matric_no), '') IS NULL AND nullif(btrim(s.admission_no), '') IS NOT NULL) THEN 'RESET_STATUS'$v817b2$];
        i int; n int;
BEGIN
    IF position($v817m0$V817: a postgraduate student on the register with an admission number and no matriculation number yet$v817m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V817: helpdesk.bulk_reset_check(uuid, boolean, uuid[]) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v817_f3$;

-- the accounts already diverged, once
SELECT admissions.pg_repair_student_passwords();

COMMIT;
-- Rollback (by hand): restate admissions.pg_applicant_password_carried (V709), iam.student_reset_check (V485) and helpdesk.bulk_reset_check (V559) from their earlier text;
-- DROP FUNCTION admissions.pg_repair_student_passwords(). The repaired accounts keep the password their applicant chose.
