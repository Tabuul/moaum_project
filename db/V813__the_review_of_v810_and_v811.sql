-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V813 · The review of V810 and V811
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The owner's "fix the review findings and push" of 8 December 2026. A review of the pushed change (four lenses, each finding judged
--  by a skeptic who tried to refute it) confirmed these in the database; each is fixed here, the functions V810 and V811 defined being
--  replaced whole (nothing else restates them) and the two V810 restated by anchor restated again by presence-checked anchors:
--
--    MBBS cohorts (V810)
--    · An inactive cohort was left out of the session roll-over, so making it active again moved its members back a session (they had
--      moved on with V733's own loop, free of the cohort) or could not be done at all: now an inactive cohort's session moves one on at
--      the roll-over as an active one's does (its members, free, move by V733's loop as before), and a cohort that follows the MBBS
--      session takes the MBBS session as it is made active again.
--    · The roll-over moved every member to the cohort's next session, so one already ahead of the cohort was moved back behind their own
--      registration; now only a member in step with the cohort moves with it, never one ahead.
--    · A member the roll-over kept back (a College year still open) was never moved on by a later roll-over and fell two sessions behind;
--      now an active cohort's member standing behind it moves one session on from their own at each roll-over (never into the target,
--      once a target, a year still open keeping them), as V733 moves every student in a session of their own.
--    · A cohort calendar row replaced the College Calendar's semester whole: a row with a start date alone reopened a semester the College
--      had closed (no end), and the begun semester was read the same way; now each date is the cohort's where it states one, else the
--      College Calendar's.
--    · A promotion let the officer tick a member the Board had provisionally told to repeat, resit or withdraw (only confirmed decisions
--      held); now a provisional REPEAT, RESIT, WITHDRAW, APPEAL or pending decision holds them too.
--    · A student's own choice of session, an office's one-student setting and a matriculation did not take the cohorts' lock, so one could
--      interleave with an assignment and leave a member out of step; now they take it.
--    · A cohort's status change recorded its act without the outcome; now completed with the status and the members moved.
--
--    The payment enquiry (V811)
--    · The reversals compared every SETTLED gateway event with every PAYDirect reversal notice (10 s for 20,000 events and 10 notices on
--      a copy) on every enquiry call and every Master report: now joined on the log id itself (ix_ge_paydirect_log_id), and the Master
--      report passes its period's references alone.
--    · A Bursary resolution reads "the payment stands" only when it does not deny it: "does not stand", "cannot stand" leave the reversal.
--    · The old portal's E-Wallet was counted twice: the top-up (an imported payment, category WALLET) and the fee paid from it (an imported
--      payment whose note gives the method E-Wallet). Now the part of such a fee the student's earlier imported top-ups cover (date-
--      ordered) is wallet money, shown with "settled from the wallet", and only the rest is received (most of the old wallet's fees,
--      whose top-ups were never imported).
--    · Refunds that name no source payment (an overpayment no single payment covers, V781) reached no figure: shown apart on the cards
--      and taken off Net received. The funders' credits into students' wallets (NELFUND, sponsors), whose fees settle from the wallet and
--      so read no money received, are shown apart too.
--    · A superseded reference was in the results' count and pages but out of the cards' count: now out of both unless asked for.
--
--    The fixes reviewed in turn (a checker for each part, every gap or regression it found put to a skeptic) — fixed here too:
--    · An archived cohort was left out of the roll-over as an inactive one had been: its session moves on too.
--    · The roll-over's act on a cohort did not count the members behind it that it moved: it does (behindMoved).
--    · The matriculation trigger read the cohort FOR SHARE while holding the student's row, the reverse of a cohort act's order (a
--      deadlock with a removal or a transfer): the matriculation writers take the cohorts' lock before any student's row, and the
--      trigger never waits for it.
--    · A resolution's words still decided a reversal ("the reversal stands", "won't stand"; "not genuine, the payment stands" read as a
--      denial): the Bursary's decision is recorded as it resolves the reversal (finance.gateway_event.payment_stands, set by
--      finance.resolve_gateway_event's three-argument form); a resolution recorded before V813 is read by the phrase "the payment
--      stands" alone.
--    · The old wallet's cover did not floor the balance as V736 does, so a payment made before the top-ups on file took from them: now
--      read as V736 reads the wallet; from the wallet's own rows by an index (ix_pref_legacy_wallet), for the students the filters name.
--    · An export summed the covered part as received: the rows carry it (finance.enquiry_rows made again with wallet_covered).
--    · A superseded reference's detail answered 404 and a search by its reference found nothing: a reference asked for by name is found.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V813: the review of V810 and V811', true);

-- ── 1 · a cohort made active again takes the MBBS session it follows; the act completed with its outcome ──────────────────────
CREATE OR REPLACE FUNCTION college.set_batch_status(p_batch uuid, p_status text, p_expected timestamptz, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE b college.batch; v_act uuid; v_moved jsonb := '{}'::jsonb; v_to text := upper(btrim(coalesce(p_status, ''))); v_session text;
BEGIN
    PERFORM college.batch_lock();
    SELECT * INTO b FROM college.batch WHERE id = p_batch FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'COHORT_NOT_FOUND: no such cohort' USING ERRCODE = '23503'; END IF;
    PERFORM college.batch_may(b.programme_code, 'WRITE', p_reason);
    IF p_expected IS NOT NULL AND b.updated_at <> p_expected THEN
        RAISE EXCEPTION 'COHORT_CHANGED: the cohort was changed by someone else since it was opened; open it again' USING ERRCODE = '23514';
    END IF;
    IF v_to NOT IN ('ACTIVE', 'INACTIVE', 'ARCHIVED') THEN RAISE EXCEPTION 'COHORT_STATUS: ACTIVE, INACTIVE or ARCHIVED' USING ERRCODE = '23514'; END IF;
    IF v_to = b.status THEN RAISE EXCEPTION 'COHORT_UNCHANGED: the cohort is already %', lower(v_to) USING ERRCODE = '23514'; END IF;
    INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
    VALUES (p_batch, 'STATUS', jsonb_build_object('status', b.status, 'session', coalesce(b.session, 'UNIVERSITY')), btrim(p_reason), college.actor(), college.actor_office())
    RETURNING id INTO v_act;
    v_session := b.session;
    IF v_to = 'ACTIVE' THEN
        -- V813: a cohort that follows the MBBS session takes it as it is made active again (it may have moved while the cohort rested)
        IF b.follows_programme THEN
            v_session := (SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = b.programme_code);
            IF v_session IS NOT NULL AND v_session < b.entry_session THEN
                RAISE EXCEPTION 'COHORT_SESSION_NOT_APPROVED: the MBBS session % is before the cohort''s entry session %', v_session, b.entry_session USING ERRCODE = '23514';
            END IF;
        END IF;
        v_moved := college.batch_move_members(p_batch, v_session, false, 'COHORT', p_reason, NULL, v_act, true);
    END IF;
    UPDATE college.batch SET status = v_to, session = v_session, updated_at = clock_timestamp(), updated_by = college.actor(), updated_office = college.actor_office()
     WHERE id = p_batch;
    -- V813: the act completed with its outcome
    UPDATE college.batch_act SET after = jsonb_build_object('status', v_to, 'session', coalesce(v_session, 'UNIVERSITY')), counts = v_moved WHERE id = v_act;
    RETURN jsonb_build_object('act', v_act, 'status', v_to, 'members', v_moved);
END $$;

-- ── 2 · the roll-over: inactive cohorts too, members in step move with the cohort, one behind it moves one on ──────────────────
CREATE OR REPLACE FUNCTION college.follow_roll_over(p_to text, p_reason text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r record; m record; v_tgt text; v_t2 text; v_out text := policy.session_before(p_to, 1); v_act uuid; v_m jsonb; v_ids uuid[]; v_held uuid[];
        v_from text; n_mbbs int := 0; n_b int := 0; n_s int := 0; n_h int := 0; n_behind int := 0; n_bc int;
        v_why text := 'Session roll-over to ' || p_to || ': ' || btrim(coalesce(p_reason, ''));
BEGIN
    PERFORM college.batch_lock();
    FOR r IN SELECT * FROM college.programme_session ps WHERE ps.rolled_over_to IS DISTINCT FROM p_to ORDER BY ps.programme_code FOR UPDATE LOOP
        v_tgt := CASE WHEN r.session IS NOT NULL THEN policy.session_after(r.session, 1) END;
        IF v_tgt IS NOT NULL AND v_tgt < p_to AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = v_tgt AND a.state <> 'CANCELLED' AND a.merged_into IS NULL) THEN
            UPDATE college.programme_session SET session = v_tgt, rolled_over_to = p_to WHERE programme_code = r.programme_code;
            INSERT INTO college.programme_session_event (programme_code, kind, from_session, to_session, university, roll_over_to, by_person, office, reason)
            VALUES (r.programme_code, 'ROLL_OVER', r.session, v_tgt, policy.university_current_session(), p_to, college.actor(), college.actor_office(), v_why);
            n_mbbs := n_mbbs + 1;
        ELSE
            UPDATE college.programme_session SET rolled_over_to = p_to WHERE programme_code = r.programme_code;
        END IF;
    END LOOP;
    -- V813: an inactive or archived cohort's session moves on too (its members, free of it, move by V733's own loop), so making it
    -- active again never sends them back
    FOR r IN SELECT * FROM college.batch b WHERE b.status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED') AND b.rolled_over_to IS DISTINCT FROM p_to ORDER BY b.id FOR UPDATE LOOP
        INSERT INTO college.batch_act (batch_id, kind, before, reason, by_person, office)
        VALUES (r.id, 'ROLL_OVER', jsonb_build_object('session', coalesce(r.session, 'UNIVERSITY'), 'status', r.status), v_why, college.actor(), college.actor_office())
        RETURNING id INTO v_act;
        v_m := '{}'::jsonb;
        v_from := coalesce(r.session, v_out);   -- the cohort's session before the move (in the University's: the outgoing one)
        IF r.session IS NOT NULL THEN
            v_tgt := policy.session_after(r.session, 1);
            IF v_tgt < p_to AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = v_tgt AND a.state <> 'CANCELLED' AND a.merged_into IS NULL) THEN
                IF r.status = 'ACTIVE' THEN
                    -- V813: the members in step with the cohort (standing in its session) move with it — never one ahead of it; a College year
                    -- still open in their session keeps a member in it
                    SELECT array_agg(s.id ORDER BY s.id) FILTER (WHERE NOT EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id
                                                                                       AND e.state IN ('OPEN', 'RESIT') AND e.session <> v_tgt)),
                           array_agg(s.id ORDER BY s.id) FILTER (WHERE EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id
                                                                                   AND e.state IN ('OPEN', 'RESIT') AND e.session <> v_tgt))
                      INTO v_ids, v_held
                      FROM college.batch_member bm JOIN people.student s ON s.id = bm.student_id
                     WHERE bm.batch_id = r.id AND people.study_session_refusal(s.id) IS NULL AND people.own_session(s.id) = r.session
                       AND NOT EXISTS (SELECT 1 FROM people.study_session_event ev WHERE ev.student_id = s.id AND ev.roll_over_to = p_to);
                    IF v_ids IS NOT NULL THEN
                        n_s := n_s + college.apply_member_sessions(r.id, v_ids, v_tgt, 'ROLL_OVER', v_why, p_to, v_act);
                    END IF;
                    IF v_held IS NOT NULL THEN
                        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
                        SELECT s.id, s.matric_no, 'HELD', r.id, r.id, s.current_level, s.current_level, r.session, v_tgt, v_act, college.actor(), college.actor_office(), v_why,
                               'a College year still open keeps the student in ' || r.session
                          FROM people.student s WHERE s.id = ANY (v_held);
                        n_h := n_h + cardinality(v_held);
                    END IF;
                    v_m := jsonb_build_object('moved', coalesce(cardinality(v_ids), 0), 'held', coalesce(cardinality(v_held), 0));
                END IF;
                UPDATE college.batch SET session = v_tgt, rolled_over_to = p_to, updated_at = clock_timestamp() WHERE id = r.id;
                n_b := n_b + 1;
            ELSE
                UPDATE college.batch SET rolled_over_to = p_to WHERE id = r.id;
            END IF;
        ELSE
            IF r.status = 'ACTIVE' THEN
                SELECT array_agg(m2.student_id ORDER BY m2.student_id) INTO v_ids
                  FROM college.batch_member m2 JOIN people.student s ON s.id = m2.student_id
                 WHERE m2.batch_id = r.id AND people.study_session_refusal(s.id) IS NULL AND people.own_session(s.id) IS NULL
                   AND EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id AND e.state IN ('OPEN', 'RESIT') AND e.session = v_out);
                IF v_ids IS NOT NULL THEN
                    PERFORM college.apply_member_sessions(r.id, v_ids, v_out, 'COHORT', v_why || ' — a College year still open in ' || v_out || ' keeps the student in it', p_to, v_act);
                    INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, act_id, by_person, office, reason, detail)
                    SELECT s.id, s.matric_no, 'HELD', r.id, r.id, s.current_level, s.current_level, v_out, v_out, v_act, college.actor(), college.actor_office(), v_why,
                           'a College year still open in ' || v_out || ' keeps the student in it while the cohort moves with the University'
                      FROM people.student s WHERE s.id = ANY (v_ids);
                    n_h := n_h + cardinality(v_ids);
                    v_m := jsonb_build_object('held', cardinality(v_ids));
                END IF;
            END IF;
            UPDATE college.batch SET rolled_over_to = p_to WHERE id = r.id;
        END IF;
        -- V813: a member of an active cohort standing BEHIND it (kept back by an earlier roll-over, a resit, a repeated year) moves one session
        -- on from their own — never into the target, once a target, a year still open keeping them — as V733 moves every student in a
        -- session of their own; one ahead of the cohort is never touched
        n_bc := 0;
        IF r.status = 'ACTIVE' THEN
            FOR m IN SELECT s.id, ss.session AS own
                       FROM college.batch_member bm JOIN people.student s ON s.id = bm.student_id JOIN people.study_session ss ON ss.student_id = s.id
                      WHERE bm.batch_id = r.id AND people.study_session_refusal(s.id) IS NULL AND ss.session < v_from
                        AND NOT EXISTS (SELECT 1 FROM people.study_session_event ev WHERE ev.student_id = s.id AND ev.roll_over_to = p_to)
                      ORDER BY s.id LOOP
                v_t2 := policy.session_after(m.own, 1);
                IF v_t2 < p_to AND EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = v_t2 AND a.state <> 'CANCELLED' AND a.merged_into IS NULL)
                   AND NOT EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = m.id AND e.state IN ('OPEN', 'RESIT') AND e.session = m.own) THEN
                    n_bc := n_bc + college.apply_member_sessions(r.id, ARRAY[m.id], v_t2, 'ROLL_OVER', v_why || ' — behind the cohort, one session on', p_to, v_act);
                END IF;
            END LOOP;
        END IF;
        n_behind := n_behind + n_bc;
        -- the act's summary counts every member it moved, those behind the cohort too
        UPDATE college.batch_act SET after = jsonb_build_object('session', coalesce((SELECT b2.session FROM college.batch b2 WHERE b2.id = r.id), 'UNIVERSITY'),
                                                                 'status', r.status),   -- unchanged by the roll-over, so never read as cleared
                                     counts = CASE WHEN n_bc > 0 THEN v_m || jsonb_build_object('behindMoved', n_bc) ELSE v_m END
         WHERE id = v_act;
    END LOOP;
    RETURN jsonb_build_object('mbbsSessionMoved', n_mbbs, 'cohortsMoved', n_b, 'studentsMoved', n_s, 'studentsHeld', n_h, 'behindMovedOn', n_behind);
END $$;

-- ── 3 · a cohort's calendar row takes the place of the College Calendar's dates one by one ──────────────────────────────────────
CREATE OR REPLACE FUNCTION registration.college_semester(p_student uuid, p_session text, p_semester integer)
RETURNS TABLE(ordinal integer, starts_on date, ends_on date) LANGUAGE sql STABLE AS $$
    -- V813: each date is the cohort's where its calendar states one, else the College Calendar's (a cohort's start date alone never
    -- reopens a semester the College has closed)
    SELECT p_semester, coalesce(bs.starts_on, c.starts_on), coalesce(bs.ends_on, c.ends_on)
      FROM people.study_session ss
      JOIN people.student s ON s.id = ss.student_id
      LEFT JOIN college.semester c ON c.session = ss.session AND c.level = s.current_level AND c.ordinal = p_semester
      LEFT JOIN LATERAL (SELECT x.starts_on, x.ends_on
                           FROM college.batch_member bm
                           JOIN college.batch b ON b.id = bm.batch_id AND b.status = 'ACTIVE' AND b.session = ss.session
                           JOIN college.batch_semester x ON x.batch_id = b.id AND x.session = ss.session AND x.ordinal = p_semester
                          WHERE bm.student_id = ss.student_id) bs ON true
     WHERE ss.student_id = p_student AND ss.session = p_session
       AND p_session IS DISTINCT FROM policy.university_current_session()
       AND (c.id IS NOT NULL OR bs.starts_on IS NOT NULL OR bs.ends_on IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION registration.open_semester(p_student uuid, p_session text)
 RETURNS integer
 LANGUAGE sql
 STABLE
AS $function$
    SELECT CASE people.student_stream(p_student)
                WHEN 'CCE' THEN coalesce((SELECT max(rs.number) FROM policy.route_semester rs WHERE rs.route = 'CCE' AND rs.session = p_session AND rs.state = 'OPEN'), 1)
                WHEN 'PG' THEN coalesce((SELECT max(ps.number) FROM admissions.pg_semester ps WHERE ps.session = p_session AND ps.state = 'OPEN'), 1)
                -- V733: a session of one's own behind the University's: the College's latest semester of it begun for the student's level
                -- V810, V813: each semester's start the cohort's where its calendar states one, else the College Calendar's
                ELSE coalesce((SELECT max(o.ordinal) FROM people.study_session ss
                                 JOIN people.student s ON s.id = ss.student_id
                                 CROSS JOIN generate_series(1, 3) o(ordinal)
                                 LEFT JOIN college.semester c ON c.session = ss.session AND c.level = s.current_level AND c.ordinal = o.ordinal
                                 LEFT JOIN LATERAL (SELECT x.starts_on FROM college.batch_member bm
                                                      JOIN college.batch b ON b.id = bm.batch_id AND b.status = 'ACTIVE' AND b.session = ss.session
                                                      JOIN college.batch_semester x ON x.batch_id = b.id AND x.session = ss.session AND x.ordinal = o.ordinal
                                                     WHERE bm.student_id = ss.student_id) bs ON true
                                WHERE ss.student_id = p_student AND ss.session = p_session AND p_session IS DISTINCT FROM policy.university_current_session()
                                  AND coalesce(bs.starts_on, c.starts_on) <= current_date),
                              (SELECT max(sm.number) FROM policy.semester sm WHERE sm.session = p_session AND sm.state = 'OPEN'), 1) END
$function$;

-- ── 4 · a promotion: a provisional decision to hold holds too ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION college.batch_promote_preview(p_batch uuid)
RETURNS TABLE(student_id uuid, matric_no text, name text, level integer, status text, decision text, decision_state text, decision_session text,
              outcome text, tick boolean, tickable boolean)
LANGUAGE sql STABLE AS $$
    WITH b AS (SELECT * FROM college.batch WHERE id = p_batch)
    SELECT s.id, s.matric_no, s.surname || ', ' || s.other_names, s.current_level, s.status, d.outcome, d.state, d.session,
           o.outcome, o.outcome = 'PROMOTE', o.outcome IN ('PROMOTE', 'NO_DECISION')
      FROM b JOIN college.batch_member bm ON bm.batch_id = b.id JOIN people.student s ON s.id = bm.student_id
      LEFT JOIN LATERAL (
            SELECT x.outcome, x.state, x.session FROM (
                SELECT pd.outcome, pd.state, pd.session, pd.decided_on, 1 AS k FROM college.progression_decision pd
                 WHERE pd.student_id = s.id AND pd.from_level = b.level AND b.level >= 200
                UNION ALL
                SELECT d1.outcome, 'CONFIRMED', s.entry_session, NULL::date, 2 FROM college.decide_100(s.id) d1
                 WHERE b.level = 100 AND d1.outcome IS NOT NULL) x
             ORDER BY (x.state = 'CONFIRMED') DESC, x.session DESC, x.decided_on DESC NULLS LAST LIMIT 1) d ON true
      -- V813: a provisional decision of the Board to hold (it is on its way to confirmation) holds as a confirmed one does
      LEFT JOIN LATERAL (SELECT bool_or(pd.outcome IN ('REPEAT', 'RESIT', 'WITHDRAW_ADVISED', 'WITHDRAW_REQUIRED', 'APPEAL', 'CARRY_OVER_PENDING', 'MIN_YEARS_PENDING', 'GRADUATE')) AS held
                           FROM college.progression_decision pd
                          WHERE pd.student_id = s.id AND pd.from_level = b.level AND b.level >= 200 AND pd.state = 'PROVISIONAL') pv ON true
      CROSS JOIN LATERAL (SELECT CASE
            WHEN s.status NOT IN ('ACTIVE', 'PROBATION') THEN 'NOT_STUDYING'
            WHEN s.current_level = b.level + 100 THEN 'AT_TARGET'
            WHEN s.current_level <> b.level THEN 'OUT_OF_STEP'
            WHEN d.state = 'CONFIRMED' AND d.outcome IN ('REPEAT', 'RESIT', 'WITHDRAW_ADVISED', 'WITHDRAW_REQUIRED', 'APPEAL', 'CARRY_OVER_PENDING', 'MIN_YEARS_PENDING', 'GRADUATE') THEN 'HELD'
            WHEN coalesce(pv.held, false) THEN 'HELD'
            WHEN d.state = 'CONFIRMED' AND d.outcome = 'PROMOTE' THEN 'PROMOTE'
            ELSE 'NO_DECISION' END AS outcome) o
     ORDER BY CASE o.outcome WHEN 'PROMOTE' THEN 1 WHEN 'NO_DECISION' THEN 2 WHEN 'HELD' THEN 3 WHEN 'AT_TARGET' THEN 4 ELSE 5 END, s.surname, s.other_names;
$$;

-- ── 5 · a student's own choice, an office's one-student setting and a matriculation take the cohorts' lock ─────────────────────
CREATE OR REPLACE FUNCTION college.batch_member_matriculated() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_b uuid; v_s text; v_chk text;
BEGIN
    v_b := college.batch_of(NEW.id);
    IF v_b IS NULL THEN RETURN NULL; END IF;
    -- V813: the cohort's session read under the cohorts' lock, so no act on the cohort is under way and its session is read as the last
    -- act left it. The matriculation writers take the lock before they lock any student (as every cohort act takes it before its
    -- students), so here it is already held; a writer that did not take it is never made to wait for it here — it holds the student's
    -- row, which a cohort act holding the lock may be waiting for — and reads the session as it stands (V810)
    PERFORM pg_try_advisory_xact_lock(hashtext('college.batch'));
    SELECT b.session INTO v_s FROM college.batch b WHERE b.id = v_b;
    BEGIN
        v_chk := college.member_move_check(NEW.id, v_s);
        IF v_chk IS NULL THEN
            PERFORM college.apply_member_sessions(v_b, ARRAY[NEW.id], v_s, 'COHORT', 'Matriculated into the cohort''s session', NULL, NULL);
        ELSIF v_chk <> 'ALREADY' THEN
            INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, by_person, office, reason, detail)
            VALUES (NEW.id, NEW.matric_no, 'OUT_OF_STEP', v_b, v_b, NEW.current_level, NEW.current_level, people.own_session(NEW.id), v_s, college.actor(), college.actor_office(),
                    'Matriculated', 'not moved to the cohort''s session: ' || v_chk);
        END IF;
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO college.batch_member_event (student_id, matric_no, kind, from_batch, to_batch, level_from, level_to, session_from, session_to, by_person, office, reason, detail)
        VALUES (NEW.id, NEW.matric_no, 'OUT_OF_STEP', v_b, v_b, NEW.current_level, NEW.current_level, people.own_session(NEW.id), v_s, college.actor(), college.actor_office(),
                'Matriculated', 'not moved to the cohort''s session: ' || left(SQLERRM, 300));
    END;
    RETURN NULL;
END $$;

DO $$
DECLARE d text; f text;
BEGIN
    d := replace(pg_get_functiondef('people.choose_study_session(uuid,text)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    -- V810: a student of an active MBBS cohort stands in the cohort''s session; the College moves the cohort\n', '')))
         / length(E'    -- V810: a student of an active MBBS cohort stands in the cohort''s session; the College moves the cohort\n') <> 1
       OR position('college.batch_lock' IN d) > 0 THEN
        RAISE EXCEPTION 'V813: people.choose_study_session is not as V810 left it';
    END IF;
    d := replace(d, E'    -- V810: a student of an active MBBS cohort stands in the cohort''s session; the College moves the cohort\n',
                    E'    PERFORM college.batch_lock();   -- V813: one act at a time with the cohorts\n'
                 || E'    -- V810: a student of an active MBBS cohort stands in the cohort''s session; the College moves the cohort\n');
    EXECUTE d;

    d := replace(pg_get_functiondef('people.set_study_session(uuid,text,text)'::regprocedure), E'\r', '');
    IF (length(d) - length(replace(d, E'    -- V810: one student of an active MBBS cohort is not set alone — the cohort''s session is theirs\n', '')))
         / length(E'    -- V810: one student of an active MBBS cohort is not set alone — the cohort''s session is theirs\n') <> 1
       OR position('college.batch_lock' IN d) > 0 THEN
        RAISE EXCEPTION 'V813: people.set_study_session is not as V810 left it';
    END IF;
    d := replace(d, E'    -- V810: one student of an active MBBS cohort is not set alone — the cohort''s session is theirs\n',
                    E'    PERFORM college.batch_lock();   -- V813: one act at a time with the cohorts\n'
                 || E'    -- V810: one student of an active MBBS cohort is not set alone — the cohort''s session is theirs\n');
    EXECUTE d;

    -- the writers that matriculate a student (ADMITTED to ACTIVE, which moves a cohort member into the cohort's session) take the
    -- cohorts' lock before they lock any student, in the order every cohort act takes them: the lock, then the students
    FOR f IN SELECT unnest(ARRAY['people.matric_batch_issue(uuid,uuid,text)', 'people.matriculate(text)', 'people.matriculate_student(uuid)']) LOOP
        d := replace(pg_get_functiondef(f::regprocedure), E'\r', '');
        IF (length(d) - length(replace(d, E'\nBEGIN\n', ''))) / length(E'\nBEGIN\n') <> 1 OR position('college.batch_lock' IN d) > 0 THEN
            RAISE EXCEPTION 'V813: % is not as V813 expects it', f;
        END IF;
        EXECUTE replace(d, E'\nBEGIN\n', E'\nBEGIN\n    PERFORM college.batch_lock();   -- V813: the cohorts'' lock before any student''s row\n');
    END LOOP;
END $$;


-- ── 6 · the payment enquiry (V811): reversals read by an equality and by the Bursary's recorded decision, the old portal's wallet ───
/* V813: whether a PAYDirect reversal stands is the Bursary's decision, recorded as it resolves the reversal's gateway event — not read
   from the words it writes. The words decided it under V811 ("stands" anywhere lifted the reversal), so "the reversal stands" or "the
   payment does not stand" put a reversed payment into money received; a resolution recorded before V813 (none on the live-shaped
   copy) is read by the phrase the manual gives, "the payment stands", alone. */
ALTER TABLE finance.gateway_event ADD COLUMN payment_stands boolean;
COMMENT ON COLUMN finance.gateway_event.payment_stands IS
  'V813: the Bursary''s decision on a reversal (outcome REVERSED) as it resolved it — true: the reversal was not genuine and the payment stands (money received); false: the reversal stands. NULL: not recorded (a resolution before V813 is read by the phrase "the payment stands").';

CREATE FUNCTION finance.resolve_gateway_event(p_event uuid, p_resolution text, p_payment_stands boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_outcome text;
BEGIN
    IF p_resolution IS NULL OR btrim(p_resolution) = '' THEN RAISE EXCEPTION 'an event is resolved with a reason on the record' USING ERRCODE = '23514'; END IF;
    SELECT e.outcome INTO v_outcome FROM finance.gateway_event e WHERE e.id = p_event AND e.resolved_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'no open event %', p_event USING ERRCODE = 'no_data_found'; END IF;
    IF p_payment_stands IS NOT NULL AND v_outcome <> 'REVERSED' THEN
        RAISE EXCEPTION 'GATEWAY_STANDS_NOT_REVERSAL: whether the payment stands is decided on a reversal only' USING ERRCODE = '23514';
    END IF;
    UPDATE finance.gateway_event SET resolved_at = now(), resolved_by = nullif(current_setting('moaum.actor_id', true), '')::uuid,
                                     resolution = btrim(p_resolution), payment_stands = p_payment_stands
     WHERE id = p_event;
END $$;
COMMENT ON FUNCTION finance.resolve_gateway_event(uuid, text, boolean) IS
  'V813: a gateway event resolved with the reason on the record and, on a reversal, the Bursary''s decision whether the payment stands (finance.gateway_event.payment_stands; NULL: not decided). The two-argument form (V037) records no decision.';

/* V813: the reversals joined on the log id itself (ix_ge_paydirect_log_id) — the V811 join compared every SETTLED event with every
   reversal notice (10 s for 20,000 events and 10 notices on a copy; 24 ms by the key) */
CREATE OR REPLACE FUNCTION finance.enquiry_reversals(p_refs text[])
RETURNS TABLE(reference text, kind text, amount numeric, confirmed_at timestamptz, reversed_at timestamptz, log_id text)
LANGUAGE sql STABLE AS $fn$
    SELECT DISTINCT ON (y.reference) y.reference, y.kind, y.amount, y.confirmed_at, y.reversed_at, y.log_id FROM (
        SELECT v.reference, 'BURSARY_REVERSAL' AS kind, v.amount, v.confirmed_at, v.reversed_at, NULL::text AS log_id
          FROM admissions.fee_reversal v
         WHERE p_refs IS NULL OR v.reference = ANY (p_refs)
        UNION ALL
        SELECT e.reference, 'GATEWAY_REVERSAL', c.amount, c.confirmed_at, x.received_at, x.payment_log_id
          FROM finance.paydirect_inbox x
          CROSS JOIN LATERAL (SELECT DISTINCT k.key FROM (VALUES (finance.log_id_key(x.payment_log_id)), (finance.log_id_key(x.payment ->> 'OriginalPaymentLogId'))) k(key)
                               WHERE k.key IS NOT NULL) kk
          JOIN finance.gateway_event e ON e.gateway = 'paydirect' AND e.gateway_ref IS NOT NULL AND finance.log_id_key(e.gateway_ref) = kk.key
                                      AND e.outcome = 'SETTLED' AND e.reference IS NOT NULL
          CROSS JOIN LATERAL (SELECT q.amount, q.confirmed_at FROM (
                    SELECT r.amount, r.confirmed_at FROM finance.payment_reference r WHERE r.reference = e.reference AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL
                    UNION ALL SELECT f.amount, f.confirmed_at FROM admissions.fee_reference f WHERE f.reference = e.reference AND f.confirmed_at IS NOT NULL
                    UNION ALL SELECT f.amount, f.confirmed_at FROM admissions.pg_fee_reference f WHERE f.reference = e.reference AND f.confirmed_at IS NOT NULL
                    UNION ALL SELECT f.amount, f.confirmed_at FROM jupeb.fee_reference f WHERE f.reference = e.reference AND f.confirmed_at IS NOT NULL
                    UNION ALL SELECT f.amount, f.confirmed_at FROM admissions.iut_fee_reference f WHERE f.reference = e.reference AND f.confirmed_at IS NOT NULL) q LIMIT 1) c
         WHERE x.is_reversal AND x.payment_log_id IS NOT NULL
           AND (p_refs IS NULL OR e.reference = ANY (p_refs))
           AND NOT EXISTS (SELECT 1 FROM finance.gateway_event s
                            WHERE s.gateway = 'paydirect' AND s.outcome = 'REVERSED' AND s.gateway_ref IS NOT NULL
                              AND finance.log_id_key(s.gateway_ref) = finance.log_id_key(x.payment_log_id)
                              AND s.resolved_at IS NOT NULL
                              AND coalesce(s.payment_stands, s.resolution ~* '\mpayment\s+(still\s+)?stands\M'))) y
     ORDER BY y.reference, y.reversed_at DESC
$fn$;
COMMENT ON FUNCTION finance.enquiry_reversals(text[]) IS
  'V811/V813: the payments reversed — BURSARY_REVERSAL, an applicant fee confirmed in error and reversed by the Bursary (admissions.fee_reversal), and GATEWAY_REVERSAL, a confirmed payment whose PAYDirect reversal (finance.paydirect_inbox.is_reversal) carries the Payment Log Id of the payment''s own SETTLED gateway event (joined by finance.log_id_key, indexed), unless the Bursary resolved the reversal''s gateway event deciding that the payment stands (V813: finance.gateway_event.payment_stands; a resolution recorded before V813, by the phrase "the payment stands"). NULL reads every reference.';

DO $v812_master$
DECLARE d text := replace(pg_get_functiondef('reporting.master_payments(text,date,date,jsonb)'::regprocedure), E'\r', '');
        a text := $a$    reversed AS (SELECT x.reference FROM finance.enquiry_reversals(NULL) x WHERE x.reference IN (SELECT v.reference FROM v)),$a$;
        b text := $b$    reversed AS (SELECT x.reference FROM finance.enquiry_reversals(ARRAY(SELECT v.reference FROM v)) x),   -- V813: the period's references alone$b$;
BEGIN
    IF (length(d) - length(replace(d, a, ''))) / length(a) <> 1 THEN
        RAISE EXCEPTION 'V813: reporting.master_payments is not as V811 left it';
    END IF;
    EXECUTE replace(d, a, b);
END $v812_master$;

/* the old portal's E-Wallet: the top-ups came in as payments (category WALLET, money received) and the fees paid from it came in as
   payments too (a 'Legacy' row whose note gives the method E-Wallet) — the same money twice. A fee paid from the old wallet is covered as
   far as what the wallet held on file before it reaches, read as V736 reads the wallet (finance.legacy_wallet_compute): in date order, a
   day's top-ups before that day's payments, a top-up whose day is not known before everything, and the running balance floored at nil
   wherever the wallet paid more than it held on file — that payment came from top-ups the export does not show and takes nothing of a
   later top-up. The covered part is wallet money (shown apart); the rest — most of the old wallet's fees, whose top-ups were never
   imported — is received. The wallet's rows are read by their own index (ix_pref_legacy_wallet), not by a pass over every payment,
   and only the students the enquiry names when it names them (a payment's detail, a number, a cohort): a student's cover is read from
   that student's own rows, so reading it for any set of students that holds every student of the rows gives the same figures. */
CREATE INDEX ix_pref_legacy_wallet ON finance.payment_reference (student_id)
 WHERE channel = 'Legacy' AND confirmed_at IS NOT NULL AND archived_at IS NULL
   AND (finance.legacy_wallet_is_topup(purpose) OR finance.legacy_wallet_method(note) = 'E-Wallet');
CREATE FUNCTION finance.enquiry_legacy_wallet_covered(p_students uuid[] DEFAULT NULL)
RETURNS TABLE(payment_id uuid, covered numeric) LANGUAGE plpgsql STABLE
SET plan_cache_mode TO 'force_custom_plan'
AS $fn$
BEGIN
RETURN QUERY
    WITH ev AS (
        SELECT r.id, r.student_id, r.reference, r.amount, r.confirmed_at, finance.legacy_wallet_is_topup(r.purpose) AS t,
               CASE WHEN finance.legacy_wallet_is_topup(r.purpose)
                         AND (r.confirmed_at AT TIME ZONE 'Africa/Lagos')::date >= (r.generated_at AT TIME ZONE 'Africa/Lagos')::date THEN '-infinity'::date
                    ELSE (r.confirmed_at AT TIME ZONE 'Africa/Lagos')::date END AS d
          FROM finance.payment_reference r
         WHERE r.channel = 'Legacy' AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL AND r.student_id IS NOT NULL
           AND (finance.legacy_wallet_is_topup(r.purpose) OR finance.legacy_wallet_method(r.note) = 'E-Wallet')
           AND (p_students IS NULL OR r.student_id = ANY (p_students))),
    run AS (
        SELECT ev.*, sum(CASE WHEN ev.t THEN ev.amount ELSE -ev.amount END)
                         OVER (PARTITION BY ev.student_id ORDER BY ev.d, ev.t DESC, ev.confirmed_at, ev.reference ROWS UNBOUNDED PRECEDING) AS s
          FROM ev),
    bal AS (
        -- what the wallet held on file before this payment: the running sum before it, less its lowest point below nil so far
        SELECT run.id, run.t, run.amount,
               (run.s + run.amount) - least(0, coalesce(min(run.s) OVER (PARTITION BY run.student_id ORDER BY run.d, run.t DESC, run.confirmed_at, run.reference
                                                                       ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0)) AS held
          FROM run)
    SELECT bal.id, least(bal.amount, bal.held) FROM bal WHERE NOT bal.t AND bal.held > 0;
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_legacy_wallet_covered(uuid[]) IS
  'V813: the part of each fee the old portal''s E-Wallet paid that what the wallet held on file before it covers, read as V736 reads the wallet (date order, a day''s top-ups first, the balance floored at nil) — wallet money already counted as the top-up, never received twice. p_students: those students alone (NULL: every student).';

-- the enquiry's rows carry the covered part of an old-wallet fee (a new column: the functions are made again)
DROP FUNCTION finance.enquiry_summary(jsonb, timestamptz);
DROP FUNCTION finance.enquiry_base(jsonb, timestamptz, boolean);
CREATE FUNCTION finance.enquiry_base(p_f jsonb, p_as_of timestamptz, p_level boolean DEFAULT false)
RETURNS TABLE(src text, payment_id uuid, reference text, receipt_no text, label text, category text, purpose_code text, revenue boolean,
              amount numeric, at_key timestamptz, generated_at timestamptz, confirmed_at timestamptz, expires_at timestamptz, channel text,
              session text, semester integer, student_id uuid, payer_key text, faculty_code text, dept_code text, programme_code text,
              level integer, refunded numeric, reversed boolean, status text, received boolean, wallet_covered numeric)
LANGUAGE sql STABLE
AS $fn$
    WITH
    pm AS MATERIALIZED (SELECT m.kind, m.purpose, m.code, finance.purpose_semester(m.purpose) AS sem FROM finance.category_memo m),
    rf AS MATERIALIZED (SELECT x.source_reference AS reference, sum(x.amount) AS amount FROM finance.refund x
                         WHERE x.state = 'PAID' AND x.source_reference IS NOT NULL GROUP BY x.source_reference),
    rv AS MATERIALIZED (SELECT x.reference, x.kind, x.amount, x.confirmed_at FROM finance.enquiry_reversals(NULL) x),
    cy AS MATERIALIZED (SELECT c.years, c.into_years FROM policy.cancelled_years() c(years, into_years)),
    cs AS MATERIALIZED (SELECT c.admissions, c.firsts FROM policy.cohort_starts() c(admissions, firsts)),
    -- V813: the part of an old-portal E-Wallet fee the student's imported top-ups cover (wallet money, never received twice) — for the
    -- students the filters name when they name them (every student of the rows among them: the student branch's own conditions), else all
    lw AS MATERIALIZED (
        SELECT w.payment_id, w.covered
          FROM (SELECT finance.enquiry_filter_of(p_f) AS f) q
          CROSS JOIN LATERAL finance.enquiry_legacy_wallet_covered(CASE
                WHEN (q.f).ref IS NOT NULL THEN ARRAY(SELECT r.student_id FROM finance.payment_reference r
                                                       WHERE r.student_id IS NOT NULL AND (r.reference = (q.f).ref
                                                             OR r.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)))
                WHEN (q.f).receipt IS NOT NULL THEN ARRAY(SELECT r.student_id FROM finance.payment_reference r WHERE r.student_id IS NOT NULL AND upper(r.receipt_no) = (q.f).receipt)
                WHEN (q.f).number IS NOT NULL THEN ARRAY(SELECT st.id FROM people.student st WHERE upper(st.matric_no) = (q.f).number OR upper(st.admission_no) = (q.f).number)
                WHEN (q.f).jamb IS NOT NULL THEN ARRAY(SELECT st.id FROM people.student st WHERE upper(btrim(st.jamb_reg_no)) = (q.f).jamb)
                WHEN (q.f).cohort IS NOT NULL THEN ARRAY(SELECT bm.student_id FROM college.batch_member bm WHERE bm.batch_id = (q.f).cohort)
                END) w),
    raw AS (
        -- students: their payments, as reporting.payments' student branch reads them, at the student's programme
        SELECT 'STUDENT'::text AS src, r.id, r.reference, r.receipt_no, r.purpose AS label,
               coalesce(km.code, finance.categorise(NULL, r.purpose)) AS cat,
               r.amount, r.generated_at, CASE WHEN r.confirmed_at <= p_as_of THEN r.confirmed_at END AS conf, r.expires_at, r.channel, r.session,
               CASE WHEN km.purpose IS NOT NULL THEN km.sem ELSE finance.purpose_semester(r.purpose) END AS sem,
               st.id AS student_id, st.id::text AS payer_key, p.faculty_code, p.dept_code, p.code AS prog,
               CASE WHEN (p_level OR (q.f).level IS NOT NULL) THEN coalesce(en.level, reporting.level_in_session(st.entry_level,
                        CASE WHEN st.entry_mode = ANY (ARRAY['CCE', 'POSTGRADUATE']) THEN st.entry_session
                             ELSE coalesce(cs.firsts[array_position(cs.admissions, left(st.entry_session, 4))], st.entry_session) END,
                        st.current_level, st.entry_mode, r.session, cy.years, cy.into_years)) END AS lvl,
               st.surname, st.other_names, st.matric_no AS n1, st.admission_no AS n2, st.jamb_reg_no AS jamb, st.sex, st.entry_session AS adm, st.status AS pstatus,
               CASE WHEN r.confirmed_at IS NULL OR r.confirmed_at > p_as_of THEN
                    EXISTS (SELECT 1 FROM finance.payment_reference o WHERE o.student_id = r.student_id AND o.session = r.session AND o.purpose = r.purpose
                               AND o.confirmed_at <= p_as_of AND o.archived_at IS NULL AND o.generated_at > r.generated_at) END AS sup,
               false AS rvb, NULL::timestamptz AS rv_conf
          FROM finance.payment_reference r
          JOIN people.student st ON st.id = r.student_id
          JOIN ref.programme p ON p.code = st.programme_code
          CROSS JOIN cy CROSS JOIN cs
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
          LEFT JOIN pm km ON km.kind = '' AND km.purpose = coalesce(r.purpose, '')
          LEFT JOIN people.enrolment en ON (p_level OR (q.f).level IS NOT NULL) AND en.student_id = st.id AND en.session = r.session
         WHERE r.archived_at IS NULL AND r.generated_at <= p_as_of
           AND ((q.f).ref IS NULL OR r.reference = (q.f).ref OR r.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)) AND ((q.f).receipt IS NULL OR upper(r.receipt_no) = (q.f).receipt)
           AND ((q.f).src IS NULL OR (q.f).src = 'STUDENT')
           AND ((q.f).facs IS NULL OR p.faculty_code = ANY ((q.f).facs)) AND ((q.f).fac IS NULL OR p.faculty_code = (q.f).fac)
           AND ((q.f).dept IS NULL OR p.dept_code = (q.f).dept) AND ((q.f).prog IS NULL OR p.code = (q.f).prog)
           AND ((q.f).session IS NULL OR r.session = (q.f).session)
           AND ((q.f).adm IS NULL OR st.entry_session = (q.f).adm)
           AND ((q.f).sex IS NULL OR upper(left(coalesce(st.sex, 'U'), 1)) = (q.f).sex)
           AND ((q.f).sstatus IS NULL OR st.status = (q.f).sstatus)
           AND ((q.f).jamb IS NULL OR upper(btrim(st.jamb_reg_no)) = (q.f).jamb)
           AND ((q.f).number IS NULL OR upper(st.matric_no) = (q.f).number OR upper(st.admission_no) = (q.f).number)
           AND ((q.f).cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = st.id AND bm.batch_id = (q.f).cohort))
        UNION ALL
        -- applicants (Post-UTME, Direct Entry, transfer, CCE, preliminary): the programme by its name (V769), the student once admitted
        SELECT 'APPLICANT', fr.id, fr.reference, fr.receipt_no, fr.kind, coalesce(km.code, finance.categorise(fr.kind, NULL)),
               coalesce(rv.amount, fr.amount), fr.generated_at, CASE WHEN fr.confirmed_at <= p_as_of THEN fr.confirmed_at END, fr.expires_at, fr.channel, a.session,
               NULL::int, s.id, coalesce(s.id::text, a.id::text), p.faculty_code, p.dept_code, p.code,
               c.entry_level, c.surname, c.other_names, s.matric_no, coalesce(s.admission_no, a.application_no), c.jamb_reg_no, coalesce(s.sex, cr.sex), a.session,
               coalesce(s.status, 'APPLICANT'),
               CASE WHEN fr.confirmed_at IS NULL OR fr.confirmed_at > p_as_of THEN
                    EXISTS (SELECT 1 FROM admissions.fee_reference o WHERE o.application_id = fr.application_id AND o.kind = fr.kind
                               AND o.confirmed_at <= p_as_of AND o.generated_at > fr.generated_at) END,
               rv.reference IS NOT NULL, rv.confirmed_at
          FROM admissions.fee_reference fr
          JOIN admissions.application a ON a.id = fr.application_id
          JOIN admissions.candidate c ON c.id = a.candidate_id
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
          LEFT JOIN admissions.caps_row cr ON cr.id = c.admitted_from
          LEFT JOIN people.student s ON s.candidate_id = c.id
          LEFT JOIN (SELECT DISTINCT ON (pn.name) pn.name, pn.code FROM ref.programme pn ORDER BY pn.name, pn.archived, pn.code) pnm ON pnm.name = c.programme
          LEFT JOIN ref.programme p ON p.code = pnm.code
          LEFT JOIN pm km ON km.kind = coalesce(fr.kind, '') AND km.purpose = ''
          LEFT JOIN rv ON rv.reference = fr.reference AND rv.kind = 'BURSARY_REVERSAL' AND fr.confirmed_at IS NULL
         WHERE fr.generated_at <= p_as_of
           AND ((q.f).src IS NULL OR (q.f).src = 'APPLICANT')
           AND ((q.f).ref IS NULL OR fr.reference = (q.f).ref OR fr.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)) AND ((q.f).receipt IS NULL OR upper(fr.receipt_no) = (q.f).receipt)
           AND ((q.f).facs IS NULL OR p.faculty_code = ANY ((q.f).facs)) AND ((q.f).fac IS NULL OR p.faculty_code = (q.f).fac)
           AND ((q.f).dept IS NULL OR p.dept_code = (q.f).dept) AND ((q.f).prog IS NULL OR p.code = (q.f).prog)
           AND ((q.f).session IS NULL OR a.session = (q.f).session)
           AND ((q.f).adm IS NULL OR a.session = (q.f).adm)
           AND ((q.f).sex IS NULL OR upper(left(coalesce(s.sex, cr.sex, 'U'), 1)) = (q.f).sex)
           AND ((q.f).sstatus IS NULL OR coalesce(s.status, 'APPLICANT') = (q.f).sstatus)
           AND ((q.f).jamb IS NULL OR upper(btrim(c.jamb_reg_no)) = (q.f).jamb)
           AND ((q.f).number IS NULL OR upper(s.matric_no) = (q.f).number OR upper(s.admission_no) = (q.f).number OR upper(a.application_no) = (q.f).number)
           AND ((q.f).cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = s.id AND bm.batch_id = (q.f).cohort))
        UNION ALL
        -- postgraduate applicants
        SELECT 'PG', fr.id, fr.reference, NULL, 'PG_' || fr.kind, coalesce(km.code, finance.categorise('PG_' || fr.kind, NULL)),
               fr.amount, fr.generated_at, CASE WHEN fr.confirmed_at <= p_as_of THEN fr.confirmed_at END, fr.expires_at, fr.channel, pa.session,
               NULL::int, pa.student_id, coalesce(pa.student_id::text, pa.id::text), p.faculty_code, p.dept_code, p.code,
               coalesce(s.current_level, pa.entry_level), ap.surname, ap.other_names, s.matric_no, coalesce(s.admission_no, pa.application_no), NULL, coalesce(s.sex, ap.sex), pa.session,
               coalesce(s.status, pa.state),
               CASE WHEN fr.confirmed_at IS NULL OR fr.confirmed_at > p_as_of THEN
                    EXISTS (SELECT 1 FROM admissions.pg_fee_reference o WHERE o.application_id = fr.application_id AND o.kind = fr.kind
                               AND o.confirmed_at <= p_as_of AND o.generated_at > fr.generated_at) END,
               false, NULL
          FROM admissions.pg_fee_reference fr
          JOIN admissions.pg_application pa ON pa.id = fr.application_id
          JOIN admissions.pg_applicant ap ON ap.id = pa.applicant_id
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
          LEFT JOIN people.student s ON s.id = pa.student_id
          LEFT JOIN ref.programme p ON p.code = pa.programme_code
          LEFT JOIN pm km ON km.kind = 'PG_' || fr.kind AND km.purpose = ''
         WHERE fr.generated_at <= p_as_of
           AND ((q.f).src IS NULL OR (q.f).src = 'PG')
           AND ((q.f).ref IS NULL OR fr.reference = (q.f).ref OR fr.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)) AND (q.f).receipt IS NULL
           AND ((q.f).facs IS NULL OR p.faculty_code = ANY ((q.f).facs)) AND ((q.f).fac IS NULL OR p.faculty_code = (q.f).fac)
           AND ((q.f).dept IS NULL OR p.dept_code = (q.f).dept) AND ((q.f).prog IS NULL OR p.code = (q.f).prog)
           AND ((q.f).session IS NULL OR pa.session = (q.f).session)
           AND ((q.f).adm IS NULL OR pa.session = (q.f).adm)
           AND ((q.f).sex IS NULL OR upper(left(coalesce(s.sex, ap.sex, 'U'), 1)) = (q.f).sex)
           AND ((q.f).sstatus IS NULL OR coalesce(s.status, pa.state) = (q.f).sstatus)
           AND (q.f).jamb IS NULL
           AND ((q.f).number IS NULL OR upper(s.matric_no) = (q.f).number OR upper(s.admission_no) = (q.f).number OR upper(pa.application_no) = (q.f).number)
           AND ((q.f).cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = pa.student_id AND bm.batch_id = (q.f).cohort))
        UNION ALL
        -- JUPEB
        SELECT 'JUPEB', jf.id, jf.reference, NULL, 'JUPEB_' || jf.kind, coalesce(km.code, finance.categorise('JUPEB_' || jf.kind, NULL)),
               jf.amount, jf.created_at, CASE WHEN jf.confirmed_at <= p_as_of THEN jf.confirmed_at END, jf.expires_at, jf.channel, jf.session,
               jf.semester, NULL::uuid, ja.id::text, p.faculty_code, p.dept_code, p.code,
               NULL::int, ja.surname, concat_ws(' ', nullif(btrim(ja.first_name), ''), nullif(btrim(ja.middle_name), '')), NULL, ja.application_no, NULL, ja.sex, ja.session,
               ja.state,
               CASE WHEN jf.confirmed_at IS NULL OR jf.confirmed_at > p_as_of THEN
                    EXISTS (SELECT 1 FROM jupeb.fee_reference o WHERE o.application_id = jf.application_id AND o.kind = jf.kind AND o.session IS NOT DISTINCT FROM jf.session
                               AND o.semester IS NOT DISTINCT FROM jf.semester AND o.confirmed_at <= p_as_of AND o.created_at > jf.created_at) END,
               false, NULL
          FROM jupeb.fee_reference jf
          JOIN jupeb.application ja ON ja.id = jf.application_id
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
          LEFT JOIN ref.programme p ON p.code = ja.programme_code
          LEFT JOIN pm km ON km.kind = 'JUPEB_' || jf.kind AND km.purpose = ''
         WHERE jf.created_at <= p_as_of
           AND ((q.f).ref IS NULL OR jf.reference = (q.f).ref OR jf.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)) AND (q.f).receipt IS NULL
           AND ((q.f).src IS NULL OR (q.f).src = 'JUPEB')
           AND ((q.f).facs IS NULL OR p.faculty_code = ANY ((q.f).facs)) AND ((q.f).fac IS NULL OR p.faculty_code = (q.f).fac)
           AND ((q.f).dept IS NULL OR p.dept_code = (q.f).dept) AND ((q.f).prog IS NULL OR p.code = (q.f).prog)
           AND ((q.f).session IS NULL OR jf.session = (q.f).session)
           AND ((q.f).adm IS NULL OR ja.session = (q.f).adm)
           AND ((q.f).sex IS NULL OR upper(left(coalesce(ja.sex, 'U'), 1)) = (q.f).sex)
           AND ((q.f).sstatus IS NULL OR ja.state = (q.f).sstatus)
           AND (q.f).jamb IS NULL AND (q.f).cohort IS NULL
           AND ((q.f).number IS NULL OR upper(ja.application_no) = (q.f).number)
        UNION ALL
        -- inter-university transfer applicants (V766)
        SELECT 'IUT', f.id, f.reference, f.receipt_no, 'IUT_APPLICATION', coalesce(km.code, finance.categorise('IUT_APPLICATION', NULL)),
               f.amount, f.created_at, CASE WHEN f.confirmed_at <= p_as_of THEN f.confirmed_at END, f.expires_at, f.channel, f.session,
               NULL::int, a.student_id, coalesce(a.student_id::text, a.id::text), p.faculty_code, p.dept_code, p.code,
               a.level, a.surname, a.other_names, s.matric_no, coalesce(s.admission_no, a.application_no), a.jamb_reg_no, a.sex, a.session,
               a.state,
               CASE WHEN f.confirmed_at IS NULL OR f.confirmed_at > p_as_of THEN
                    EXISTS (SELECT 1 FROM admissions.iut_fee_reference o WHERE o.application_id = f.application_id
                               AND o.confirmed_at <= p_as_of AND o.created_at > f.created_at) END,
               false, NULL
          FROM admissions.iut_fee_reference f
          JOIN admissions.iut_application a ON a.id = f.application_id
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
          LEFT JOIN people.student s ON s.id = a.student_id
          LEFT JOIN ref.programme p ON p.code = a.programme_code
          LEFT JOIN pm km ON km.kind = 'IUT_APPLICATION' AND km.purpose = ''
         WHERE f.created_at <= p_as_of
           AND ((q.f).ref IS NULL OR f.reference = (q.f).ref OR f.reference IN (SELECT e.reference FROM finance.gateway_event e WHERE e.gateway_ref = (q.f).ref_raw)) AND ((q.f).receipt IS NULL OR upper(f.receipt_no) = (q.f).receipt)
           AND ((q.f).src IS NULL OR (q.f).src = 'IUT')
           AND ((q.f).facs IS NULL OR p.faculty_code = ANY ((q.f).facs)) AND ((q.f).fac IS NULL OR p.faculty_code = (q.f).fac)
           AND ((q.f).dept IS NULL OR p.dept_code = (q.f).dept) AND ((q.f).prog IS NULL OR p.code = (q.f).prog)
           AND ((q.f).session IS NULL OR f.session = (q.f).session)
           AND ((q.f).adm IS NULL OR a.session = (q.f).adm)
           AND ((q.f).sex IS NULL OR upper(left(coalesce(a.sex, 'U'), 1)) = (q.f).sex)
           AND ((q.f).sstatus IS NULL OR a.state = (q.f).sstatus)
           AND ((q.f).jamb IS NULL OR upper(btrim(a.jamb_reg_no)) = (q.f).jamb)
           AND ((q.f).number IS NULL OR upper(s.matric_no) = (q.f).number OR upper(s.admission_no) = (q.f).number OR upper(a.application_no) = (q.f).number)
           AND ((q.f).cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = a.student_id AND bm.batch_id = (q.f).cohort))),
    y AS (
        SELECT w.*, coalesce(rf.amount, 0) AS refunded,
               (w.rvb OR (rv.reference IS NOT NULL AND rv.kind = 'GATEWAY_REVERSAL' AND w.conf IS NOT NULL)) AS reversed,
               coalesce(w.conf, w.rv_conf, w.generated_at) AS at_key,
               coalesce(cat.revenue, true) AS revenue, coalesce(cat.purpose, 'OTHER') AS purpose_code
          FROM raw w
          LEFT JOIN rf ON rf.reference = w.reference
          LEFT JOIN rv ON rv.reference = w.reference
          LEFT JOIN finance.payment_category cat ON cat.code = w.cat
          CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
         WHERE ((q.f).cats IS NULL OR w.cat = ANY ((q.f).cats))
           AND ((q.f).purpose IS NULL OR coalesce(cat.purpose, 'OTHER') = (q.f).purpose)
           AND ((q.f).semester IS NULL OR w.sem = (q.f).semester)
           AND ((q.f).level IS NULL OR w.lvl = (q.f).level)
           AND ((q.f).channel IS NULL OR w.channel = (q.f).channel)
           AND ((q.f).name IS NULL OR concat_ws(' ', w.surname, w.other_names) ILIKE '%' || (q.f).name || '%' OR concat_ws(' ', w.other_names, w.surname) ILIKE '%' || (q.f).name || '%')
           AND ((q.f).q IS NULL OR w.reference ILIKE '%' || (q.f).q || '%' OR w.receipt_no ILIKE '%' || (q.f).q || '%' OR w.n1 ILIKE '%' || (q.f).q || '%' OR w.n2 ILIKE '%' || (q.f).q || '%'
                OR w.jamb ILIKE '%' || (q.f).q || '%' OR concat_ws(' ', w.surname, w.other_names) ILIKE '%' || (q.f).q || '%'))
    SELECT z.src, z.id, z.reference, z.receipt_no, z.label, z.cat, z.purpose_code, z.revenue, z.amount, z.at_key, z.generated_at, z.conf, z.expires_at, z.channel,
           z.session, z.sem, z.student_id, z.payer_key, z.faculty_code, z.dept_code, z.prog, z.lvl, z.refunded, z.reversed, z.st,
           finance.enquiry_received(z.st, z.revenue, z.channel),
           CASE WHEN finance.enquiry_received(z.st, z.revenue, z.channel) THEN least(coalesce(lw.covered, 0), z.amount) ELSE 0 END   -- V813
      FROM (SELECT y.*, finance.enquiry_status(y.conf IS NOT NULL, y.expires_at <= p_as_of, y.amount, y.refunded, y.reversed, y.sup) AS st FROM y) z
      LEFT JOIN lw ON z.src = 'STUDENT' AND lw.payment_id = z.id
      CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
     WHERE ((q.f).d_from IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date >= (q.f).d_from)
       AND ((q.f).d_to IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date <= (q.f).d_to)
       AND ((q.f).amin IS NULL OR z.amount >= (q.f).amin) AND ((q.f).amax IS NULL OR z.amount <= (q.f).amax)
       AND ((q.f).status IS NULL OR z.st = ANY ((q.f).status))
       AND ((q.f).gateway IS NULL OR finance.enquiry_gateway(z.reference, z.conf IS NOT NULL, z.channel) = (q.f).gateway)
$fn$;
COMMENT ON FUNCTION finance.enquiry_base(jsonb, timestamptz, boolean) IS
  'V811/V813: every payment row of the five payers, held to the enquiry''s filters as it stood at p_as_of, with its status, whether it is money received and (V813) the part of an old-portal E-Wallet fee the student''s imported top-ups cover (wallet_covered: wallet money, never received twice).';

CREATE FUNCTION finance.enquiry_summary(p_f jsonb, p_as_of timestamptz)
RETURNS TABLE(dim text, key text, n bigint, ok bigint, pending bigint, expired bigint, superseded bigint, reversed_n bigint, refunded_n bigint,
              received numeric, refunded numeric, net_refunded numeric, reversed numeric, wallet numeric, carried numeric,
              untied_refunds numeric, funders numeric)
LANGUAGE plpgsql STABLE
SET plan_cache_mode TO 'force_custom_plan'
SET jit TO 'off'
AS $fn$
#variable_conflict use_column
BEGIN
RETURN QUERY
    WITH b AS MATERIALIZED (
        SELECT x.src, x.payer_key, x.dept_code, x.programme_code, x.level, x.category, x.label, x.status, x.session, x.amount, x.refunded, x.received,
               x.channel, x.student_id, x.at_key, x.wallet_covered
          FROM finance.enquiry_base(p_f, p_as_of, false) x),
    -- a student's level as at the payment's session, worked out once a student and session (finance.enquiry_level's rule)
    cy AS (SELECT c.years, c.into_years FROM policy.cancelled_years() c(years, into_years)),
    cs AS (SELECT c.admissions, c.firsts FROM policy.cohort_starts() c(admissions, firsts)),
    lv AS MATERIALIZED (
        SELECT ss.student_id, ss.session,
               coalesce(en.level, reporting.level_in_session(st.entry_level,
                        CASE WHEN st.entry_mode = ANY (ARRAY['CCE', 'POSTGRADUATE']) THEN st.entry_session
                             ELSE coalesce(cs.firsts[array_position(cs.admissions, left(st.entry_session, 4))], st.entry_session) END,
                        st.current_level, st.entry_mode, ss.session, cy.years, cy.into_years)) AS level
          FROM (SELECT DISTINCT b.student_id, b.session FROM b WHERE b.src = 'STUDENT') ss
          JOIN people.student st ON st.id = ss.student_id
          CROSS JOIN cy CROSS JOIN cs
          LEFT JOIN people.enrolment en ON en.student_id = ss.student_id AND en.session = ss.session),
    -- the rows folded once on every dimension a breakdown reads (a few thousand at most), then rolled up by each
    pre AS MATERIALIZED (
        SELECT to_char(b.at_key AT TIME ZONE 'Africa/Lagos', 'YYYY-MM') AS month, b.dept_code, b.programme_code,
               CASE WHEN b.src = 'STUDENT' THEN lv.level ELSE b.level END AS level, b.category,
               CASE WHEN b.category = 'OTHER' THEN coalesce(b.label, '(no purpose)') END AS other_label, bm.batch_id::text AS cohort, b.status, b.session,
               count(*) FILTER (WHERE b.status <> 'SUPERSEDED') AS n,
               count(*) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED')) AS ok,
               count(*) FILTER (WHERE b.status = 'PENDING') AS pending,
               count(*) FILTER (WHERE b.status = 'EXPIRED') AS expired,
               count(*) FILTER (WHERE b.status = 'SUPERSEDED') AS superseded,
               count(*) FILTER (WHERE b.status = 'REVERSED') AS reversed_n,
               count(*) FILTER (WHERE b.status IN ('PART_REFUNDED', 'REFUNDED')) AS refunded_n,
               coalesce(sum(b.amount - b.wallet_covered) FILTER (WHERE b.received), 0) AS received,   -- V813: an old-wallet fee's covered part apart
               coalesce(sum(least(b.refunded, b.amount)) FILTER (WHERE b.status <> 'REVERSED'), 0) AS refunded,
               coalesce(sum(least(b.refunded, b.amount)) FILTER (WHERE b.received), 0) AS net_refunded,
               coalesce(sum(b.amount) FILTER (WHERE b.status = 'REVERSED'), 0) AS reversed,
               coalesce(sum(b.amount) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'NELFUND wallet'), 0)
                 + coalesce(sum(b.wallet_covered) FILTER (WHERE b.received), 0) AS wallet,
               coalesce(sum(b.amount) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'CARRIED'), 0) AS carried
          FROM b LEFT JOIN college.batch_member bm ON bm.student_id = b.student_id
                 LEFT JOIN lv ON b.src = 'STUDENT' AND lv.student_id = b.student_id AND lv.session = b.session
         GROUP BY 1, 2, 3, 4, 5, 6, 7, 8, 9),
    g AS (
        SELECT CASE WHEN GROUPING(c.month) = 0 THEN 'MONTH' WHEN GROUPING(c.dept_code) = 0 THEN 'DEPARTMENT' WHEN GROUPING(c.programme_code) = 0 THEN 'PROGRAMME'
                    WHEN GROUPING(c.level) = 0 THEN 'LEVEL' WHEN GROUPING(c.category) = 0 THEN 'CATEGORY' WHEN GROUPING(c.other_label) = 0 THEN 'OTHER'
                    WHEN GROUPING(c.cohort) = 0 THEN 'COHORT' WHEN GROUPING(c.status) = 0 THEN 'STATUS' WHEN GROUPING(c.session) = 0 THEN 'SESSION'
                    ELSE 'ALL' END AS dim,
               coalesce(c.month, c.dept_code, c.programme_code, c.level::text, c.category, c.other_label, c.cohort, c.status, c.session) AS key,
               sum(c.n)::bigint AS n, sum(c.ok)::bigint AS ok, sum(c.pending)::bigint AS pending, sum(c.expired)::bigint AS expired,
               sum(c.superseded)::bigint AS superseded, sum(c.reversed_n)::bigint AS reversed_n, sum(c.refunded_n)::bigint AS refunded_n,
               coalesce(sum(c.received), 0) AS received, coalesce(sum(c.refunded), 0) AS refunded, coalesce(sum(c.net_refunded), 0) AS net_refunded,
               coalesce(sum(c.reversed), 0) AS reversed, coalesce(sum(c.wallet), 0) AS wallet, coalesce(sum(c.carried), 0) AS carried
          FROM pre c
         GROUP BY GROUPING SETS ((), (c.month), (c.dept_code), (c.programme_code), (c.level), (c.category), (c.other_label), (c.cohort), (c.status), (c.session))),
    -- V813: money no row of the enquiry holds, shown apart on the cards (school fees, students in scope): refunds paid that name no source
    -- payment (an overpayment no single payment covers, V781; one the Bursary raised without a source) and the credits of the funders
    -- (NELFUND, a sponsor: LOAN or GRANT) into students' wallets, whose fees are settled from the wallet and so read no money received
    qf AS (SELECT finance.enquiry_filter_of(p_f) AS f),
    apart AS (SELECT ((qf.f).cats IS NULL OR 'SCHOOL_FEES' = ANY ((qf.f).cats)) AND (qf.f).status IS NULL AND ((qf.f).src IS NULL OR (qf.f).src = 'STUDENT')
                     AND (qf.f).ref IS NULL AND (qf.f).receipt IS NULL AND (qf.f).amin IS NULL AND (qf.f).amax IS NULL AND (qf.f).purpose IS NULL
                     AND (qf.f).channel IS NULL AND (qf.f).gateway IS NULL AND (qf.f).semester IS NULL AND (qf.f).level IS NULL AND (qf.f).q IS NULL AS ok FROM qf),
    scope_st AS (SELECT s.id FROM people.student s JOIN ref.programme p ON p.code = s.programme_code CROSS JOIN qf CROSS JOIN apart
                  WHERE apart.ok
                    AND ((qf.f).facs IS NULL OR p.faculty_code = ANY ((qf.f).facs)) AND ((qf.f).fac IS NULL OR p.faculty_code = (qf.f).fac)
                    AND ((qf.f).dept IS NULL OR p.dept_code = (qf.f).dept) AND ((qf.f).prog IS NULL OR p.code = (qf.f).prog)
                    AND ((qf.f).adm IS NULL OR s.entry_session = (qf.f).adm) AND ((qf.f).sex IS NULL OR upper(left(coalesce(s.sex, 'U'), 1)) = (qf.f).sex)
                    AND ((qf.f).sstatus IS NULL OR s.status = (qf.f).sstatus)
                    AND ((qf.f).cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = s.id AND bm.batch_id = (qf.f).cohort))
                    AND ((qf.f).number IS NULL OR upper(s.matric_no) = (qf.f).number OR upper(s.admission_no) = (qf.f).number)
                    AND ((qf.f).jamb IS NULL OR upper(btrim(s.jamb_reg_no)) = (qf.f).jamb)
                    AND ((qf.f).name IS NULL OR concat_ws(' ', s.surname, s.other_names) ILIKE '%' || (qf.f).name || '%' OR concat_ws(' ', s.other_names, s.surname) ILIKE '%' || (qf.f).name || '%')),
    untied AS (SELECT coalesce(sum(rf.amount), 0) AS amount FROM finance.refund rf CROSS JOIN qf
                WHERE rf.state = 'PAID' AND rf.source_reference IS NULL AND rf.student_id IN (SELECT scope_st.id FROM scope_st)
                  AND coalesce(rf.paid_at, rf.approved_at, rf.proposed_at) <= p_as_of
                  AND ((qf.f).d_from IS NULL OR coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) >= (qf.f).d_from)
                  AND ((qf.f).d_to IS NULL OR coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) <= (qf.f).d_to)
                  AND ((qf.f).session IS NULL OR EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = (qf.f).session
                                                            AND coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) BETWEEN a.starts_on AND a.ends_on))),
    funders AS (SELECT coalesce(sum(we.amount), 0) AS amount FROM finance.wallet_entry we
                  JOIN finance.funding_source fs ON fs.code = we.source_code AND fs.nature IN ('LOAN', 'GRANT') CROSS JOIN qf
                 WHERE we.kind = 'CREDIT' AND we.student_id IN (SELECT scope_st.id FROM scope_st) AND we.at <= p_as_of
                   AND ((qf.f).session IS NULL OR we.session = (qf.f).session)
                   AND ((qf.f).d_from IS NULL OR (we.at AT TIME ZONE 'Africa/Lagos')::date >= (qf.f).d_from)
                   AND ((qf.f).d_to IS NULL OR (we.at AT TIME ZONE 'Africa/Lagos')::date <= (qf.f).d_to))
    SELECT g.dim, g.key, coalesce(g.n, 0), coalesce(g.ok, 0), coalesce(g.pending, 0), coalesce(g.expired, 0), coalesce(g.superseded, 0), coalesce(g.reversed_n, 0),
           coalesce(g.refunded_n, 0), g.received, g.refunded, g.net_refunded, g.reversed, g.wallet, g.carried,
           CASE WHEN g.dim = 'ALL' THEN (SELECT untied.amount FROM untied) ELSE 0 END, CASE WHEN g.dim = 'ALL' THEN (SELECT funders.amount FROM funders) ELSE 0 END
      FROM g WHERE NOT (g.dim = 'OTHER' AND g.key IS NULL)
    UNION ALL
    -- the distinct payers of money received, students and applicants apart: one grouping, one pass
    SELECT 'PAYERS', x.kind, count(DISTINCT x.payer_key), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
      FROM (SELECT CASE WHEN b.src = 'STUDENT' THEN 'STUDENT' ELSE 'APPLICANT' END AS kind, b.payer_key FROM b WHERE b.received) x
     GROUP BY x.kind;
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_summary(jsonb, timestamptz) IS
  'V811/V813: the payment enquiry''s cards and breakdowns from one pass over finance.enquiry_base; received net of an old-wallet fee''s covered part (shown with the wallet); untied_refunds (refunds paid that name no source payment) and funders (NELFUND and sponsors'' credits into students'' wallets) shown apart on the cards.';

-- the rows carry the covered part of an old-wallet fee, so an export's "Total received" is the cards' (a new column: made again)
DROP FUNCTION finance.enquiry_rows(jsonb, timestamptz, text, numeric, uuid, integer, boolean);
CREATE FUNCTION finance.enquiry_rows(p_f jsonb, p_as_of timestamptz, p_sort text, p_after_key numeric, p_after_id uuid, p_limit integer, p_count boolean)
RETURNS TABLE(match_count bigint, match_total numeric, sort_key numeric, src text, payment_id uuid, reference text, receipt_no text, number text, surname text, other_names text,
              faculty_code text, faculty text, dept_code text, department text, programme_code text, programme text, level integer, cohort text,
              session text, semester integer, category text, category_label text, purpose_code text, purpose_label text, purpose text,
              amount numeric, refunded numeric, paid_on timestamptz, generated_at timestamptz, confirmed_at timestamptz, expires_at timestamptz,
              channel text, gateway text, gateway_reference text, status text, received boolean, wallet_covered numeric)
LANGUAGE plpgsql STABLE
SET plan_cache_mode TO 'force_custom_plan'
SET jit TO 'off'
AS $fn$
#variable_conflict use_column
DECLARE
    v_asc boolean := coalesce(p_sort, 'date_desc') IN ('date_asc', 'amount_asc');
    v_amount boolean := coalesce(p_sort, 'date_desc') IN ('amount_asc', 'amount_desc');
    v_limit int := least(greatest(coalesce(p_limit, 50), 1), 5000);
BEGIN
RETURN QUERY
    -- V813: a superseded reference is left out of the rows (as out of the cards' count) unless the status filter asks for it or the
    -- reference is asked for by name (a payment's detail, a search by its reference)
    WITH b AS MATERIALIZED (SELECT x.* FROM finance.enquiry_base(p_f, p_as_of, false) x
                             WHERE x.status <> 'SUPERSEDED' OR 'SUPERSEDED' = ANY (coalesce((finance.enquiry_filter_of(p_f)).status, '{}'::text[]))
                                OR (finance.enquiry_filter_of(p_f)).ref IS NOT NULL),
    tot AS (SELECT count(*) AS n, coalesce(sum(b.amount - b.wallet_covered) FILTER (WHERE b.received), 0) AS t FROM b WHERE p_count),
    k AS (SELECT b.*, (CASE WHEN v_asc THEN -1 ELSE 1 END) * (CASE WHEN v_amount THEN b.amount ELSE extract(epoch FROM b.at_key) END) AS sk FROM b),
    pg AS MATERIALIZED (SELECT k.* FROM k WHERE p_after_id IS NULL OR (k.sk, k.payment_id) < (p_after_key, p_after_id)
            ORDER BY k.sk DESC, k.payment_id DESC LIMIT v_limit),
    -- the gateway of the page's rows, read for the page alone (finance.enquiry_gateway's rule, set-based)
    ge AS (SELECT DISTINCT ON (e.reference) e.reference, e.gateway, e.gateway_ref FROM finance.gateway_event e
            WHERE e.reference IN (SELECT pg.reference FROM pg) AND e.outcome IN ('SETTLED', 'ALREADY_SETTLED')
            ORDER BY e.reference, e.received_at DESC),
    ga AS (SELECT DISTINCT ON (a.reference) a.reference, a.gateway FROM finance.gateway_attempt a
            WHERE a.reference IN (SELECT pg.reference FROM pg) ORDER BY a.reference, a.opened_at DESC),
    cy AS (SELECT c.years, c.into_years FROM policy.cancelled_years() c(years, into_years)),
    cs AS (SELECT c.admissions, c.firsts FROM policy.cohort_starts() c(admissions, firsts))
    SELECT CASE WHEN p_count THEN (SELECT tot.n FROM tot) END, CASE WHEN p_count THEN (SELECT tot.t FROM tot) END, pg.sk, pg.src, pg.payment_id, pg.reference, pg.receipt_no, nm.number, nm.surname, nm.other_names,
           pg.faculty_code, f.name, pg.dept_code, d.name, pg.programme_code, pr.name, nm.level, bt.code,
           pg.session, pg.semester, pg.category, cat.label, pg.purpose_code, pp.label, pg.label,
           pg.amount, pg.refunded, pg.at_key, pg.generated_at, pg.confirmed_at, pg.expires_at,
           pg.channel, coalesce(CASE WHEN pg.confirmed_at IS NOT NULL THEN ge.gateway END, ga.gateway, finance.enquiry_channel_bucket(pg.channel)),
           CASE WHEN pg.confirmed_at IS NOT NULL THEN ge.gateway_ref END,
           pg.status, pg.received, pg.wallet_covered
      FROM pg
      CROSS JOIN cy CROSS JOIN cs
      LEFT JOIN LATERAL (
          SELECT coalesce(st.matric_no, st.admission_no) AS number, st.surname, st.other_names,
                 coalesce((SELECT e.level FROM people.enrolment e WHERE e.student_id = st.id AND e.session = pg.session),
                          reporting.level_in_session(st.entry_level,
                              CASE WHEN st.entry_mode = ANY (ARRAY['CCE', 'POSTGRADUATE']) THEN st.entry_session
                                   ELSE coalesce(cs.firsts[array_position(cs.admissions, left(st.entry_session, 4))], st.entry_session) END,
                              st.current_level, st.entry_mode, pg.session, cy.years, cy.into_years)) AS level
            FROM people.student st WHERE pg.src = 'STUDENT' AND st.id = pg.student_id
          UNION ALL
          SELECT coalesce(s.matric_no, s.admission_no, a.application_no), c.surname, c.other_names, c.entry_level
            FROM admissions.fee_reference fr JOIN admissions.application a ON a.id = fr.application_id JOIN admissions.candidate c ON c.id = a.candidate_id
            LEFT JOIN people.student s ON s.candidate_id = c.id
           WHERE pg.src = 'APPLICANT' AND fr.id = pg.payment_id
          UNION ALL
          SELECT coalesce(s.matric_no, s.admission_no, pa.application_no), ap.surname, ap.other_names, coalesce(s.current_level, pa.entry_level)
            FROM admissions.pg_fee_reference fr JOIN admissions.pg_application pa ON pa.id = fr.application_id JOIN admissions.pg_applicant ap ON ap.id = pa.applicant_id
            LEFT JOIN people.student s ON s.id = pa.student_id
           WHERE pg.src = 'PG' AND fr.id = pg.payment_id
          UNION ALL
          SELECT ja.application_no, ja.surname, concat_ws(' ', nullif(btrim(ja.first_name), ''), nullif(btrim(ja.middle_name), '')), NULL::int
            FROM jupeb.fee_reference jf JOIN jupeb.application ja ON ja.id = jf.application_id
           WHERE pg.src = 'JUPEB' AND jf.id = pg.payment_id
          UNION ALL
          SELECT coalesce(s.matric_no, s.admission_no, a.application_no), a.surname, a.other_names, a.level
            FROM admissions.iut_fee_reference f JOIN admissions.iut_application a ON a.id = f.application_id LEFT JOIN people.student s ON s.id = a.student_id
           WHERE pg.src = 'IUT' AND f.id = pg.payment_id
          LIMIT 1) nm ON true
      LEFT JOIN ge ON ge.reference = pg.reference
      LEFT JOIN ga ON ga.reference = pg.reference
      LEFT JOIN ref.faculty f ON f.code = pg.faculty_code
      LEFT JOIN ref.department d ON d.code = pg.dept_code
      LEFT JOIN ref.programme pr ON pr.code = pg.programme_code
      LEFT JOIN finance.payment_category cat ON cat.code = pg.category
      LEFT JOIN finance.payment_purpose pp ON pp.code = pg.purpose_code
      LEFT JOIN college.batch_member bm ON bm.student_id = pg.student_id
      LEFT JOIN college.batch bt ON bt.id = bm.batch_id
     ORDER BY pg.sk DESC, pg.payment_id DESC;
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_rows(jsonb, timestamptz, text, numeric, uuid, integer, boolean) IS
  'V811/V813: a page of the payment enquiry (at most 5,000 rows) by keyset on (sort key, payment id) — date_desc (the default), date_asc, amount_desc, amount_asc — over finance.enquiry_base as it stood at p_as_of; match_count and match_total (money received, net of an old-wallet fee''s covered part) on every row when p_count; wallet_covered: the part of an old-portal E-Wallet fee the wallet''s top-ups cover. A superseded reference is left out unless the status filter asks for it or the reference is asked for by name.';

COMMIT;
