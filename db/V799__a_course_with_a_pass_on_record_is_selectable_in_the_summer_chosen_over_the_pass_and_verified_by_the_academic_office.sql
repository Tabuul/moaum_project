-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V799 · a course with a pass on record is selectable in the Summer, chosen over the pass and verified by the Academic Office
-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word (6 December 2026), with a student's screenshot of the Summer page's course table (a row "ENG 203 ... Result on record:
--  passed ... Passed", with no checkbox): "allow all the courses to be selected even when Result on record: passed". Until now a course whose pass
--  was published read PASSED (registration.summer_selectable) and could not be selected; and had it been selectable the portal would have taken
--  it straight back (registration.summer_reconcile_core, summer_selection_passed and the payment reference's summer_course_outstanding: an unpaid
--  selection became Not outstanding by the results, a paid one was flagged PASSED_ON_RECORD), refused the Academic Office's Confirm over it
--  (SUMMER_PASSED_CONFIRM) and counted it at the examination gate for ever (registration.summer_unverified). From V799:
--  1 · registration.summer_selectable no longer refuses a course for a pass on record (the evidence stays RESULT_PASSED, so the page still
--      says "Result on record: passed"); every other refusal stands first (ended, already selected or registered, decided, SIWES).
--  2 · registration.summer_select stamps a selection made while a pass is on record (registration.summer_selection.selected_over_pass): it is
--      PENDING_VERIFICATION whatever brought the course in (the programme's structure, an elective of the pool, the Academic Office's naming) so
--      the Office always sees it; it is charged the ordinary course fee; a passed course holds no units back under the credit-unit cap.
--  3 · A stamped selection is never taken back or flagged for the pass that was on record when it was chosen: summer_reconcile_core (rule a),
--      summer_selection_passed (also called by the payment reference's draw) and summer_course_outstanding (what the reference, its payment and
--      the credit's use read) leave it. A pass published AFTER a course with none on record was chosen is exactly as before: an unpaid
--      selection is taken back, a paid one is flagged PASSED_ON_RECORD, and Confirm (SUMMER_PASSED_CONFIRM) and Keep (SUMMER_PASSED_KEEP) stay
--      refused over it.
--  4 · registration.summer_verify may Confirm a stamped selection (the Office decides it as it decides any); Not outstanding and Reject are as
--      for every course (V779, V796: a paid course's entry is withdrawn, its fee held as a Summer credit, final in that Summer).
--  5 · registration.summer_unverified (the examination gate) counts a paid stamped selection while it is Pending, never because of the published
--      pass: Confirm or a decision takes it out of the count.
--  6 · The entry of a confirmed stamped course is typed CURRENT, not CARRYOVER (registration.summer_selection_move, summer_materialize): the
--      course is not owed, so no carry-over machinery reads it.
--  7 · A course the student removed (Remove) and chooses again over a pass goes back to PENDING_VERIFICATION even if it stood confirmed; a
--      selection with no live charge (removed) is neither taken back nor flagged by a pass published later, so the student may choose the
--      course again; a stamped selection whose pass is withdrawn and whose results then show a failure is confirmed as owed and loses its mark
--      (its entry is typed CARRYOVER as the owed course it now is).
--  The migration restates nine functions by presence-checked anchors from their live text (each fragment exactly once; a function already
--  restated is left; applied twice it changes nothing). What it does not change: the results engine counts every attempt in the CGPA and adds
--  the units of the second pass to the Total Credit Earned again (assessment.student_gpa), as the gate's own warning says.
-- ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V799: a course with a pass on record is selectable in the Summer', true);

-- ── 1 · the mark ──
ALTER TABLE registration.summer_selection ADD COLUMN IF NOT EXISTS selected_over_pass boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN registration.summer_selection.selected_over_pass IS
  'V799: true when the course was chosen while a pass of it was on record (the student chose it knowing, and the Academic Office verifies it). Such a selection is never taken back or flagged for that pass; a pass published after a choice is not this.';
DO $v799_ddl$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'registration.summer_selection'::regclass AND conname = 'ck_sel_over_pass') THEN
        ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_sel_over_pass CHECK (NOT selected_over_pass OR review_flag IS DISTINCT FROM 'PASSED_ON_RECORD');
    END IF;
END $v799_ddl$;

-- ── 2 · the restatements ──
-- ── 3 · registration.summer_selectable ──
DO $v799_f1$
DECLARE d text := replace(pg_get_functiondef('registration.summer_selectable(uuid,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$                    WHEN x.ev = 'RESULT_PASSED' THEN 'PASSED'
$v799a1$];
        b text[] := ARRAY[
          $v799b1$                    -- V799: a pass on record no longer refuses a course: it is chosen over the pass and the Academic Office verifies it (summer_select stamps it)
$v799b1$];
        i int; n int;
BEGIN
    IF position($v799m0$V799: a pass on record no longer refuses$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_selectable(uuid,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f1$;

-- ── 4 · registration.summer_select ──
DO $v799_f2$
DECLARE d text := replace(pg_get_functiondef('registration.summer_select(uuid,text,text[],jsonb)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$v_pc uuid; v_cr uuid; v_ref uuid; v_paid_at timestamptz; v_pay jsonb := '{}'::jsonb; v_perr text;$v799a1$,
          $v799a2$v_src := v_row ->> 'source'; v_ev := v_row ->> 'evidence'; v_units := (v_row ->> 'units')::int;$v799a2$,
          $v799a3$            IF v_src = 'ELECTIVE' THEN v_state := 'CONFIRMED_OUTSTANDING'; v_via := 'ELECTIVE_POOL';$v799a3$,
          $v799a4$original_source, decided_by, decided_office, decided_at, created_by)$v799a4$,
          $v799a5$CASE WHEN v_via IS NOT NULL THEN CASE WHEN v_via = 'AUTHORISATION' THEN a.granted_at ELSE now() END END, who)$v799a5$,
          $v799a6$            UPDATE registration.summer_selection SET units = v_units,
$v799a6$,
          $v799a7$WHERE p.source IN ('CARRY_OVER', 'AUTHORISED') AND p.selectable AND p.status = 'OUTSTANDING';$v799a7$,
          $v799a8$WHERE (v_pool -> u.code ->> 'source') NOT IN ('CARRY_OVER', 'AUTHORISED')
$v799a8$,
          $v799a9$WHERE id = sel.id RETURNING * INTO sel;
        END IF;
        INSERT INTO registration.summer_selection_evidence$v799a9$];
        b text[] := ARRAY[
          $v799b1$v_pc uuid; v_cr uuid; v_ref uuid; v_paid_at timestamptz; v_pay jsonb := '{}'::jsonb; v_perr text; v_over boolean;$v799b1$,
          $v799b2$v_src := v_row ->> 'source'; v_ev := v_row ->> 'evidence'; v_units := (v_row ->> 'units')::int;
        v_over := v_ev = 'RESULT_PASSED' OR registration.summer_passed(p_student, c, p_session);   -- V799: a pass on record when it is chosen$v799b2$,
          $v799b3$            IF v_over THEN v_state := 'PENDING_VERIFICATION'; v_via := NULL;   -- V799: the Academic Office verifies a course chosen over a pass, whatever brought it in
            ELSIF v_src = 'ELECTIVE' THEN v_state := 'CONFIRMED_OUTSTANDING'; v_via := 'ELECTIVE_POOL';$v799b3$,
          $v799b4$original_source, decided_by, decided_office, decided_at, created_by, selected_over_pass)$v799b4$,
          $v799b5$CASE WHEN v_via IS NOT NULL THEN CASE WHEN v_via = 'AUTHORISATION' THEN a.granted_at ELSE now() END END, who, v_over)$v799b5$,
          $v799b6$            UPDATE registration.summer_selection SET units = v_units, selected_over_pass = v_over,
$v799b6$,
          $v799b7$WHERE p.source IN ('CARRY_OVER', 'AUTHORISED') AND p.selectable AND p.status = 'OUTSTANDING' AND p.evidence IS DISTINCT FROM 'RESULT_PASSED';$v799b7$,
          $v799b8$WHERE ((v_pool -> u.code ->> 'source') NOT IN ('CARRY_OVER', 'AUTHORISED') OR (v_pool -> u.code ->> 'evidence') = 'RESULT_PASSED')
$v799b8$,
          $v799b9$WHERE id = sel.id RETURNING * INTO sel;
            -- V799: chosen again over a pass: a selection that stood confirmed goes back to the Academic Office, which verifies every course chosen over a pass
            IF v_over AND sel.state = 'CONFIRMED_OUTSTANDING' THEN
                PERFORM registration.summer_selection_move(sel.id, 'PENDING_VERIFICATION', 'SYSTEM', 'REOPENED', 'Chosen again over a pass on record: the Academic Office verifies it', NULL,
                                                           registration.summer_current_batch(), v_ev, 'NONE', NULL, NULL);
                SELECT * INTO sel FROM registration.summer_selection WHERE id = sel.id;
            END IF;
        END IF;
        INSERT INTO registration.summer_selection_evidence$v799b9$];
        i int; n int;
BEGIN
    IF position($v799m0$V799: a pass on record when it is chosen$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_select(uuid,text,text[],jsonb) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f2$;

-- ── 5 · registration.summer_selection_passed ──
DO $v799_f3$
DECLARE d text := replace(pg_get_functiondef('registration.summer_selection_passed(uuid,text,text,boolean,boolean)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$IF NOT FOUND OR NOT registration.summer_passed(p_student, p_course, p_session) THEN RETURN 'NONE'; END IF;$v799a1$];
        b text[] := ARRAY[
          $v799b1$IF NOT FOUND OR s.selected_over_pass OR NOT registration.summer_passed(p_student, p_course, p_session) THEN RETURN 'NONE'; END IF;   -- V799: a pass known when the course was chosen takes nothing back
    -- V799: a selection the student took back (no live charge) has nothing to take back or flag: it is left as it is and the student may choose the course again
    IF NOT p_charge_cancelled AND NOT EXISTS (SELECT 1 FROM registration.summer_charge c WHERE c.student_id = p_student AND c.session = p_session AND c.course_code = p_course
                                                AND c.kind = 'COURSE' AND c.state IN ('DUE', 'PAID')) THEN RETURN 'NONE'; END IF;$v799b1$];
        i int; n int;
BEGIN
    IF position($v799m0$s.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_selection_passed(uuid,text,text,boolean,boolean) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f3$;

-- ── 6 · registration.summer_course_outstanding ──
DO $v799_f4$
DECLARE d text := replace(pg_get_functiondef('registration.summer_course_outstanding(uuid,text,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$       AND NOT registration.summer_passed(p_student, p_course, p_session)
$v799a1$];
        b text[] := ARRAY[
          $v799b1$       AND (NOT registration.summer_passed(p_student, p_course, p_session)
            OR EXISTS (SELECT 1 FROM registration.summer_selection x WHERE x.student_id = p_student AND x.session = p_session AND x.course_code = p_course
                        AND x.selected_over_pass AND x.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING')))   -- V799: chosen over the pass, so the pass does not contradict it
$v799b1$];
        i int; n int;
BEGIN
    IF position($v799m0$x.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_course_outstanding(uuid,text,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f4$;

-- ── 7 · registration.summer_verify ──
DO $v799_f5$
DECLARE d text := replace(pg_get_functiondef('registration.summer_verify(uuid[],text,text,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$IF p_decision = 'CONFIRM' AND v_ev = 'RESULT_PASSED' THEN$v799a1$];
        b text[] := ARRAY[
          $v799b1$IF p_decision = 'CONFIRM' AND v_ev = 'RESULT_PASSED' AND NOT s.selected_over_pass THEN   -- V799: a course chosen over the pass may be confirmed$v799b1$];
        i int; n int;
BEGIN
    IF position($v799m0$AND NOT s.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_verify(uuid[],text,text,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f5$;

-- ── 8 · registration.summer_unverified ──
DO $v799_f6$
DECLARE d text := replace(pg_get_functiondef('registration.summer_unverified(text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$x.verified_via   -- V798: a student's claim alone is not a flag here$v799a1$,
          $v799a2$OR EXISTS (SELECT 1 FROM res WHERE res.student_id = l.student_id AND res.passes > 0$v799a2$];
        b text[] := ARRAY[
          $v799b1$x.verified_via, x.selected_over_pass   -- V798: a student's claim alone is not a flag here$v799b1$,
          $v799b2$OR EXISTS (SELECT 1 FROM res WHERE res.student_id = l.student_id AND res.passes > 0 AND NOT l.selected_over_pass   -- V799: the pass a course was chosen over does not count it$v799b2$];
        i int; n int;
BEGIN
    IF position($v799m0$l.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_unverified(text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f6$;

-- ── 9 · registration.summer_reconcile_core ──
DO $v799_f7$
DECLARE d text := replace(pg_get_functiondef('registration.summer_reconcile_core(text,uuid[])'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$        IF r.evidence = 'RESULT_PASSED' THEN
$v799a1$,
          $v799a2$        ELSIF r.evidence = 'RESULT_FAILED' AND s.state = 'PENDING_VERIFICATION' THEN
            PERFORM registration.summer_selection_move(s.id, 'CONFIRMED_OUTSTANDING', 'RESULTS', 'CONFIRMED',$v799a2$];
        b text[] := ARRAY[
          $v799b1$        IF r.evidence = 'RESULT_PASSED' AND NOT s.selected_over_pass THEN   -- V799: a pass known when the course was chosen is left alone
$v799b1$,
          $v799b2$        ELSIF r.evidence = 'RESULT_FAILED' AND s.state = 'PENDING_VERIFICATION' THEN
            UPDATE registration.summer_selection SET selected_over_pass = false WHERE id = s.id AND selected_over_pass;   -- V799: owed now, no longer a repeat of a pass: its entry is typed as the owed course it is
            PERFORM registration.summer_selection_move(s.id, 'CONFIRMED_OUTSTANDING', 'RESULTS', 'CONFIRMED',$v799b2$];
        i int; n int;
BEGIN
    IF position($v799m0$AND NOT s.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_reconcile_core(text,uuid[]) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f7$;

-- ── 10 · registration.summer_selection_move ──
DO $v799_f8$
DECLARE d text := replace(pg_get_functiondef('registration.summer_selection_move(uuid,text,text,text,text,text,text,text,text,numeric,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$WHEN p_to = 'CONFIRMED_OUTSTANDING' THEN 'CARRYOVER' ELSE 'CURRENT' END;$v799a1$];
        b text[] := ARRAY[
          $v799b1$WHEN p_to = 'CONFIRMED_OUTSTANDING' AND NOT s.selected_over_pass THEN 'CARRYOVER' ELSE 'CURRENT' END;   -- V799: a course chosen over a pass is not owed$v799b1$];
        i int; n int;
BEGIN
    IF position($v799m0$AND NOT s.selected_over_pass$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_selection_move(uuid,text,text,text,text,text,text,text,text,numeric,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f8$;

-- ── 11 · registration.summer_materialize ──
DO $v799_f9$
DECLARE d text := replace(pg_get_functiondef('registration.summer_materialize(uuid,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v799a1$sl.basis AS sel_basis FROM registration.summer_charge ch$v799a1$,
          $v799a2$WHEN c.sel_state = 'PENDING_VERIFICATION' THEN 'CURRENT' ELSE 'CARRYOVER' END$v799a2$];
        b text[] := ARRAY[
          $v799b1$sl.basis AS sel_basis, sl.selected_over_pass AS sel_over FROM registration.summer_charge ch$v799b1$,
          $v799b2$WHEN c.sel_state = 'PENDING_VERIFICATION' OR coalesce(c.sel_over, false) THEN 'CURRENT' ELSE 'CARRYOVER' END$v799b2$];
        i int; n int;
BEGIN
    IF position($v799m0$sel_over$v799m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V799: registration.summer_materialize(uuid,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v799_f9$;

COMMIT;

-- Rollback (by hand): restate the nine functions from V798's text (registration.summer_selectable, summer_select, summer_selection_passed, summer_course_outstanding, summer_verify,
-- summer_unverified, summer_reconcile_core, summer_selection_move, summer_materialize); the column and ck_sel_over_pass may stay (every row false).
