-- ═════════════════════════════════════════════════════════════════════════════════════
--  V807 · a Summer course the Academic Office rejected or found not outstanding is chosen again by the student and goes back to Pending verification
-- ═════════════════════════════════════════════════════════════════════════════════════
--  The University's word (7 December 2026), with a student's screenshot of the Summer page's compulsory courses (ENG 203, REGISTERED, "Confirmed by
--  results (failed)"; and a second course of another code and title, "ENG 203 BMAS", with no result on record, "Rejected by the Academic Office",
--  reason "wrong course selection"): "allow all this courses and rejected courses to be re-registered or selected for summer semester, because of
--  same course code but different course title allow them to repick or select those courses". Until now a course the Academic Office decided against
--  (Rejected, or found Not outstanding) stayed on the student's page for good, with the reasons DECIDED_REJECTED / DECIDED_NOT_OUTSTANDING and no
--  box to tick (registration.summer_selectable), and registration.summer_select refused it (SUMMER_COURSE_REFUSED). From V807:
--  1 · registration.summer_selectable no longer gives those two reasons for a course the student's pool still holds: it is selectable, and the row
--      keeps what it said (verification REJECTED / NOT_OUTSTANDING, the Office's reason, status TAKEN_OFF when it was paid and taken off). The
--      two reasons are still given in the two cases where choosing the course again is not the student's to do: (a) nothing but the decided
--      selection holds the course in the pool now (the programme no longer offers it, the Office's authorisation was revoked, the elective rule was
--      withdrawn): the student may choose it again only if the Academic Office authorises it; (b) the course was taken off the registration by
--      someone other than the Summer decision (the Director of ICT's removal, adopted by the decision): that removal stands.
--  2 · registration.summer_select, for a decided selection the student chooses again, sends it back to PENDING_VERIFICATION through
--      registration.summer_selection_move (via SYSTEM, action REOPENED), the earlier decision's words kept in the history row's reason, before it
--      makes the new course charge: the Academic Office decides it again (it is not confirmed by the choice; the results may confirm it at the next
--      reconcile as they confirm any pending selection). The course's own origin columns are no longer written for an ELECTIVE selection (the
--      check ck_summer_selection_elective_origin). A decided course reserves no credit-unit room under the elective cap (v_res), and the units of
--      a decided course chosen in the call are counted (v_add): the owed courses' reservation is of courses the Office holds owed.
--  3 · registration.summer_materialize brings a course back whose entry a Summer decision took off the registration (an entry_removal, state APPLIED,
--      decision note 'Summer Semester course verification', named by the selection's removal_ref): when the student's new charge is paid (by a payment
--      or by the Summer credit of the earlier payment, registration.summer_credit_apply), the selection lets go of the removal, the removal is marked
--      UNDONE as the Director of ICT's undo marks one, and the entry returns with the type and units of the selection. Without it the entry could not
--      come back (registration.entry_removal_holds raises RCR_REMOVED, which materialize writes down as an issue and leaves the course paid and not
--      registered) and a second rejection of the same course would meet the live removal (ux_entry_removal_live).
--  4 · (review round) the credit-unit cap is judged also when a decided course of any source is chosen while an elective is held (the end state no longer
--      depends on the order of the calls); the programme fee is reinstated from its credit only while no refund or bank reversal claims the payment
--      (as the course credit already was); the REOPENED history row names who decided (the Academic Office, or the portal from the results); the
--      removal's undone_by is a staff person only (a student's own choice leaves it empty); and a returning entry has its own SUMMER_REGISTERED notice.
--  What is not changed: the Academic Office still cannot reopen or confirm a paid decided course (registration.summer_verify, SUMMER_DECIDED_PAID);
--  the student's own choice is the way back. The three functions are restated by presence-checked anchors from their live text (each fragment
--  exactly once; a function already restated is left; applied twice it changes nothing). No table, column or constraint is added.
-- ═════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V807: a Summer course the Academic Office decided against is chosen again by the student', true);

-- ── 1 · registration.summer_selectable ──
DO $v807_f1$
DECLARE d text := replace(pg_get_functiondef('registration.summer_selectable(uuid,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v807a1$        SELECT DISTINCT ON (z.course_code) z.course_code, z.source
$v807a1$,
          $v807a2$        SELECT p.course_code AS code, p.source AS src, k.code AS k_code,$v807a2$,
          $v807a3$                    WHEN x.sel_state = 'NOT_OUTSTANDING' THEN 'DECIDED_NOT_OUTSTANDING'
                    WHEN x.sel_state = 'REJECTED' THEN 'DECIDED_REJECTED'
$v807a3$];
        b text[] := ARRAY[
          $v807b1$        SELECT DISTINCT ON (z.course_code) z.course_code, z.source, z.pr
$v807b1$,
          $v807b2$        SELECT p.course_code AS code, p.source AS src, p.pr AS pool_pr, k.code AS k_code,$v807b2$,
          $v807b3$                    -- V807: a course the Academic Office decided against is selectable again, and chosen again goes back to the Office (summer_select). It stays closed only when
                    -- nothing but the decided selection holds it in the pool now (pool_pr 4: the programme no longer offers it, the authorisation was revoked, the elective rule was
                    -- withdrawn: the Office may authorise it) or when the Summer decision did not take it off the registration (the Director of ICT's removal stands)
                    WHEN x.sel_state IN ('NOT_OUTSTANDING', 'REJECTED')
                         AND (x.pool_pr = 4 OR (x.removal_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM registration.entry_removal er
                                                                                            WHERE er.ref = x.removal_ref AND er.decision_note = 'Summer Semester course verification')))
                         THEN CASE x.sel_state WHEN 'NOT_OUTSTANDING' THEN 'DECIDED_NOT_OUTSTANDING' ELSE 'DECIDED_REJECTED' END
$v807b3$];
        i int; n int;
BEGIN
    IF position($v807m0$V807: a course the Academic Office decided against is selectable again$v807m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V807: registration.summer_selectable(uuid,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v807_f1$;

-- ── 2 · registration.summer_select ──
DO $v807_f2$
DECLARE d text := replace(pg_get_functiondef('registration.summer_select(uuid,text,text[],jsonb)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v807a1$             WHERE p.source IN ('CARRY_OVER', 'AUTHORISED') AND p.selectable AND p.status = 'OUTSTANDING' AND p.evidence IS DISTINCT FROM 'RESULT_PASSED';$v807a1$,
          $v807a2$             WHERE ((v_pool -> u.code ->> 'source') NOT IN ('CARRY_OVER', 'AUTHORISED') OR (v_pool -> u.code ->> 'evidence') = 'RESULT_PASSED')$v807a2$,
          $v807a3$                   original_session = coalesce(v_os, original_session),
                   original_semester = CASE WHEN v_os IS NOT NULL THEN v_on ELSE original_semester END,
                   original_source = CASE WHEN v_os IS NOT NULL THEN v_osrc ELSE original_source END,
$v807a3$,
          $v807a4$            -- V799: chosen again over a pass: a selection that stood confirmed goes back to the Academic Office, which verifies every course chosen over a pass
$v807a4$,
          $v807a5$    SELECT count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'ELECTIVE'), count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'STRUCTURE')
$v807a5$,
          $v807a6$                                           AND pr.purpose LIKE 'Summer semester fees%' AND pr.student_id = ch.student_id AND pr.session = ch.session
$v807a6$];
        b text[] := ARRAY[
          $v807b1$             WHERE p.source IN ('CARRY_OVER', 'AUTHORISED') AND p.selectable AND p.status = 'OUTSTANDING' AND p.evidence IS DISTINCT FROM 'RESULT_PASSED'
               AND coalesce(p.verification, '') NOT IN ('NOT_OUTSTANDING', 'REJECTED');   -- V807: a course the Office decided against is not owed, so it holds no room back$v807b1$,
          $v807b2$             WHERE ((v_pool -> u.code ->> 'source') NOT IN ('CARRY_OVER', 'AUTHORISED') OR (v_pool -> u.code ->> 'evidence') = 'RESULT_PASSED'
                    OR coalesce(v_pool -> u.code ->> 'verification', '') IN ('NOT_OUTSTANDING', 'REJECTED'))$v807b2$,
          $v807b3$                   original_session = CASE WHEN basis = 'ELECTIVE' THEN original_session ELSE coalesce(v_os, original_session) END,
                   original_semester = CASE WHEN basis <> 'ELECTIVE' AND v_os IS NOT NULL THEN v_on ELSE original_semester END,
                   original_source = CASE WHEN basis <> 'ELECTIVE' AND v_os IS NOT NULL THEN v_osrc ELSE original_source END,
$v807b3$,
          $v807b4$            -- V807: a course the Academic Office rejected or found not outstanding, chosen again by the student, goes back to the Academic Office, which decides it again
            -- (the earlier decision stays in the history: its reason is carried in this row's); the new charge below is made as for any course
            IF sel.state IN ('NOT_OUTSTANDING', 'REJECTED') THEN
                PERFORM registration.summer_selection_move(sel.id, 'PENDING_VERIFICATION', 'SYSTEM', 'REOPENED',
                        left('Chosen again by the student after '
                             || CASE WHEN sel.verified_via = 'RESULTS' THEN 'the portal took it back from the results'
                                     WHEN sel.state = 'REJECTED' THEN 'the Academic Office rejected it' ELSE 'the Academic Office found it not outstanding' END
                             || CASE WHEN nullif(btrim(coalesce(sel.decision_reason, '')), '') IS NOT NULL THEN ': ' || btrim(sel.decision_reason) ELSE '' END
                             || CASE WHEN sel.verified_via = 'RESULTS' THEN '. The results or the Academic Office decide it again' ELSE '. The Academic Office decides it again' END, 1000),
                        NULL, registration.summer_current_batch(), v_ev, 'NONE', NULL, NULL);
                SELECT * INTO sel FROM registration.summer_selection WHERE id = sel.id;
            END IF;
            -- V799: chosen again over a pass: a selection that stood confirmed goes back to the Academic Office, which verifies every course chosen over a pass
$v807b4$,
          $v807b5$    SELECT count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'ELECTIVE'),
           count(*) FILTER (WHERE (v_pool -> u.code ->> 'source') = 'STRUCTURE' OR coalesce(v_pool -> u.code ->> 'verification', '') IN ('NOT_OUTSTANDING', 'REJECTED'))   -- V807: a decided course chosen alone is judged by the cap too, so the end state does not depend on the order of the calls
$v807b5$,
          $v807b6$                                           AND pr.purpose LIKE 'Summer semester fees%' AND pr.student_id = ch.student_id AND pr.session = ch.session
                                           -- V807: the money is claimed while a refund stands against the payment or the bank reported it reversed, as summer_credit_apply reads it
                                           AND NOT EXISTS (SELECT 1 FROM finance.refund f WHERE f.source_reference = pr.reference AND f.state <> 'REJECTED')
                                           AND NOT EXISTS (SELECT 1 FROM finance.paydirect_inbox bx WHERE bx.reference = pr.reference AND bx.is_reversal)
$v807b6$];
        i int; n int;
BEGIN
    IF position($v807m0$V807: a course the Academic Office rejected or found not outstanding, chosen again by the student$v807m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V807: registration.summer_select(uuid,text,text[],jsonb) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v807_f2$;

-- ── 3 · registration.summer_materialize ──
DO $v807_f3$
DECLARE d text := replace(pg_get_functiondef('registration.summer_materialize(uuid,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $v807a1$v_prog text; v_err text; v_u int;$v807a1$,
          $v807a2$            v_off := NULL;
$v807a2$,
          $v807a3$            ON CONFLICT (registration_id, offering_id) DO UPDATE SET status = EXCLUDED.status;$v807a3$,
          $v807a4$            v_new := true;
$v807a4$,
          $v807a5$            'SUMMER_REGISTERED:' || r.id || ':' || v_n);$v807a5$];
        b text[] := ARRAY[
          $v807b1$v_prog text; v_err text; v_u int; v_er registration.entry_removal; v_ret text; v_back text := '';$v807b1$,
          $v807b2$            v_off := NULL; v_ret := NULL;
            -- V807: the entry of this course was taken off the registration by a Summer decision (Rejected, Not outstanding: an entry_removal in state APPLIED whose note is the
            -- Summer verification's, named by the selection) and the student has chosen the course again and paid: the selection lets go of the removal (which holds it while a
            -- selection names it), the removal is marked UNDONE as the Director of ICT's undo marks one, and the entry comes back below, with the type and units of the selection
            IF c.sel_id IS NOT NULL THEN
                SELECT er.* INTO v_er FROM registration.summer_selection sx
                  JOIN registration.entry_removal er ON er.ref = sx.removal_ref
                 WHERE sx.id = c.sel_id AND er.state = 'APPLIED' AND er.decision_note = 'Summer Semester course verification' AND er.registration_id = r.id
                   FOR UPDATE OF sx, er;
                IF FOUND THEN
                    UPDATE registration.summer_selection SET removal_ref = NULL, updated_at = now() WHERE id = c.sel_id;
                    UPDATE registration.entry_removal SET state = 'UNDONE', undone_by = (SELECT p.id FROM iam.person p WHERE p.id = nullif(current_setting('moaum.actor_id', true), '')::uuid),
                           undone_office = nullif(current_setting('moaum.actor_office', true), ''), undone_at = clock_timestamp(),
                           undo_reason = 'Summer Semester: the student chose the course again and paid it'
                     WHERE id = v_er.id;
                    v_ret := v_er.ref;
                    IF v_er.offering_id IS NOT NULL AND catalogue.class_examined(v_er.offering_id) THEN
                        PERFORM credentials.flag_documents(p_student, ARRAY['TRANSCRIPT', 'SESSIONAL_TRANSCRIPT', 'MINI_TRANSCRIPT', 'ACADEMIC_STATEMENT'],
                                                           'A course taken off the student''s registration was put back (' || v_er.ref || ')');
                    END IF;
                END IF;
            END IF;
$v807b2$,
          $v807b3$            ON CONFLICT (registration_id, offering_id) DO UPDATE SET status = EXCLUDED.status, entry_type = EXCLUDED.entry_type, units = EXCLUDED.units;   -- V807: a returning entry takes the selection's type and units$v807b3$,
          $v807b4$            v_new := true;
            v_back := v_back || coalesce(':' || v_ret, '');   -- V807: a returning entry has a notice of its own: its key carries the removal that was undone
$v807b4$,
          $v807b5$            'SUMMER_REGISTERED:' || r.id || ':' || v_n || v_back);$v807b5$];
        i int; n int;
BEGIN
    IF position($v807m0$V807: the entry of this course was taken off the registration by a Summer decision$v807m0$ in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V807: registration.summer_materialize(uuid,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v807_f3$;

COMMIT;
-- Rollback (by hand): restate registration.summer_selectable, summer_select and summer_materialize from V799's text (V797's for summer_selectable's pool, which V799 left as V797 made it).
