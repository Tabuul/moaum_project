-- ═════════════════════════════════════════════════════════════════════════════════════
--  V808 · the Academic Office reopens a Summer course the Director of ICT took off the registration; the student chooses it again
-- ═════════════════════════════════════════════════════════════════════════════════════
--  The owner's word (7 December 2026), on the question V807 left to him — a course the Academic Office rejected or found not outstanding, whose
--  entry the Director of ICT's removal had taken off, stayed closed to the student and neither the Office (SUMMER_DECIDED_PAID) nor ICT (SUMMER_REMOVAL_HELD)
--  could reopen it: "let ICT removed courses be reopened by the Academic Office". From V808:
--  1 · registration.summer_verify lets the Reopen of a decided selection through when the removal it names is not the Summer decision's own: an
--      entry_removal in state APPLIED whose decision note is not 'Summer Semester course verification' (the Director of ICT's removal, adopted by the decision).
--      The selection goes back to PENDING_VERIFICATION (REOPENED by the Office, as every Reopen); the fee of the course, held as a Summer credit by the decision,
--      stays a credit and pays the course when the student chooses it again (V796); the student is told the course is open to their choice again. Every other
--      refusal stands: Confirm of a decided paid course, Reopen of one the Summer decision itself took off (the student's own choice is the way back, V807), a change
--      from one decision to the other (SUMMER_DECIDED_PAID).
--      The Reopen is refused (SUMMER_NOT_IN_POOL, nothing changed) for a course the student's pool no longer holds — the programme does not offer it, the authorisation or the
--      elective rule that brought it in has gone — because, no longer kept on the page by the decision, it would vanish; the Office authorises the course first. While the
--      Summer registration is closed the student's notice says the course may be chosen when it opens.
--  2 · registration.summer_materialize, when the re-chosen course is paid, undoes the removal the selection names whatever its note (a selection that is not
--      decided names a removal only after a Reopen): the removal is marked UNDONE with the reason that the Academic Office reopened the course the Director had
--      taken off and the student chose it again and paid; the Director's own screen shows it. The student's choosing is therefore the act that puts the
--      entry back, never the Office's alone, and never without a payment (the credit of the earlier one or a new one).
--  The migration restates the two functions by presence-checked anchors from their live text (V807's for summer_materialize); applied twice it changes nothing.
--  What it does not change: the closed case the student meets until the Office reopens (summer_selectable still gives DECIDED_* for a decided course whose removal
--  is the Director's), the Director's undo of a removal no selection names, the Office's other decisions on a paid decided course.
-- ═════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V808: the Academic Office reopens a Summer course the Director of ICT took off the registration', true);

-- ── 1 · registration.summer_verify ──
DO $v808_f1$
DECLARE d text := replace(pg_get_functiondef('registration.summer_verify(uuid[],text,text,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v808a1$        v_changed boolean; v_withdrew boolean; v_pay jsonb; v_used jsonb := '{}'::jsonb; v_left jsonb := '{}'::jsonb; v_applied numeric := 0;
$v808a1$,
          $v808a2$            v_changed := false; v_withdrew := false; v_money := 'NONE'; v_credit := 0; v_removal := NULL;
$v808a2$,
          $v808a3$                    IF s.removal_ref IS NOT NULL OR EXISTS (SELECT 1 FROM registration.summer_credit cr JOIN registration.summer_charge c ON c.id = cr.source_charge_id
                                                             WHERE c.student_id = s.student_id AND c.session = s.session AND c.course_code = s.course_code) THEN
$v808a3$,
          $v808a4$            n_decided := n_decided + 1; v_credited := v_credited + v_credit;
$v808a4$,
          $v808a5$            -- the line the student is told, one notice for each student at the end
$v808a5$];
        b text[] := ARRAY[
          $v808b1$        v_changed boolean; v_withdrew boolean; v_pay jsonb; v_used jsonb := '{}'::jsonb; v_left jsonb := '{}'::jsonb; v_applied numeric := 0; v_ict boolean;
$v808b1$,
          $v808b2$            v_changed := false; v_withdrew := false; v_money := 'NONE'; v_credit := 0; v_removal := NULL; v_ict := false;
$v808b2$,
          $v808b3$                    -- V808: the Reopen of a decided course whose entry the Director of ICT's removal took off (the removal the decision adopted is not the Summer decision's own)
                    -- is the Academic Office's: the course goes back to Pending, its fee stays a Summer credit that pays it when the student chooses it again
                    v_ict := p_decision = 'REOPEN' AND s.removal_ref IS NOT NULL AND EXISTS (SELECT 1 FROM registration.entry_removal er
                                WHERE er.ref = s.removal_ref AND er.state = 'APPLIED' AND er.decision_note IS DISTINCT FROM 'Summer Semester course verification');
                    IF (s.removal_ref IS NOT NULL OR EXISTS (SELECT 1 FROM registration.summer_credit cr JOIN registration.summer_charge c ON c.id = cr.source_charge_id
                                                             WHERE c.student_id = s.student_id AND c.session = s.session AND c.course_code = s.course_code)) AND NOT v_ict THEN
$v808b3$,
          $v808b4$            IF v_ict THEN   -- V808: the student is told the course is open to their choice again — while the Summer registration is open
                v_lines := jsonb_set(v_lines, ARRAY[s.student_id::text], coalesce(v_lines -> s.student_id::text, '[]'::jsonb)
                                     || to_jsonb(s.course_code || CASE WHEN registration.summer_open(s.session) THEN ': reopened by the Academic Office, you may choose it again'
                                                                       ELSE ': reopened by the Academic Office; you may choose it when the Summer registration is open' END), true);
                v_sess := v_sess || jsonb_build_object(s.student_id::text, s.session);
            END IF;
            n_decided := n_decided + 1; v_credited := v_credited + v_credit;
$v808b4$,
          $v808b5$            -- V808: a reopened course the student's pool no longer holds would vanish from the page (only the decided selection kept it there): it is refused, and the Office authorises the
            -- course for the student first (the refusal undoes the Reopen: this is inside the decision's own block)
            IF v_ict AND NOT EXISTS (SELECT 1 FROM registration.summer_selectable(s.student_id, s.session) x WHERE x.course_code = s.course_code) THEN
                RAISE EXCEPTION 'SUMMER_NOT_IN_POOL: the course is no longer in the student''s pool (the programme does not offer it, or the authorisation or the elective rule that brought it in has gone): authorise it for the student first, then reopen it'
                    USING ERRCODE = '23514';
            END IF;
            -- the line the student is told, one notice for each student at the end
$v808b5$];
        i int; n int;
BEGIN
    IF position($v808m0$V808: the Reopen of a decided course whose entry the Director of ICT's removal took off$v808m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V808: registration.summer_verify(uuid[],text,text,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v808_f1$;

-- ── 2 · registration.summer_materialize ──
DO $v808_f2$
DECLARE d text := replace(pg_get_functiondef('registration.summer_materialize(uuid,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v808a1$ AND er.state = 'APPLIED' AND er.decision_note = 'Summer Semester course verification' AND er.registration_id = r.id$v808a1$,
          $v808a2$                           undo_reason = 'Summer Semester: the student chose the course again and paid it'
$v808a2$];
        b text[] := ARRAY[
          $v808b1$ AND er.state = 'APPLIED' AND er.registration_id = r.id   -- V808: whatever its note: a selection that is not decided names a removal only after a Reopen (the Summer decision's own, or the Director of ICT's reopened by the Academic Office)$v808b1$,
          $v808b2$                           undo_reason = CASE WHEN v_er.decision_note = 'Summer Semester course verification' THEN 'Summer Semester: the student chose the course again and paid it'
                                              ELSE 'Summer Semester: the Academic Office reopened the course the Director of ICT had taken off, and the student chose it again and paid it' END
$v808b2$];
        i int; n int;
BEGIN
    IF position($v808m0$V808: whatever its note: a selection that is not decided names a removal only after a Reopen$v808m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V808: registration.summer_materialize(uuid,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v808_f2$;

COMMIT;
-- Rollback (by hand): restate registration.summer_verify from V799's text and registration.summer_materialize from V807's.
