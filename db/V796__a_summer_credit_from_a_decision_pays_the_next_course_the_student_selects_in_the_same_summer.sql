-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V796 · A paid Summer course the Academic Office takes off: its fee, held as a Summer credit, pays the next course the student
--         selects in the same Summer — automatically
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The owner's question of 1 December 2026, with a screenshot of the Summer verification queue (PHY 105 paid, BIO 101 unpaid):
--  "what happened when you reject a Summer semester's registered course — would the student lose the paid money, or use it to apply
--  for another course", and their answer "YES BUILD IT" to the offer to make the credit pay the next course by itself.
--
--  What happened until now (V779). A paid course the Academic Office found not outstanding or rejected was taken off the registration
--  (the entry withdrawn by the removal route, never deleted), its charge cancelled, and the money it had paid held as ONE open Summer
--  credit (registration.summer_credit, source DECISION) on the payment, for the Bursar to apply or refund. Nothing moved by itself:
--  a student who then selected another course was charged its fee again, and the Bursar had to settle the first credit by hand.
--  Only the PROGRAMME fee came back by itself (summer_select reinstated it from its own credit).
--
--  What this migration does.
--    · registration.summer_credit_apply(student, session) pays a course fee the student owes with a credit a decision held, whole fee
--      for whole fee: for each of the student's unpaid (DUE) Summer course charges, oldest first (those of one call by course code),
--      the OLDEST open credit that came of a decision on a COURSE charge, of exactly the same amount, on a payment that still stands as
--      the Summer payment of this student and session, is closed as applied and the course charge is paid FROM THAT SAME PAYMENT
--      (state PAID, paid_reference_id the payment, paid_at its confirmation), so the money of the payment stays what it was — paid
--      charges plus open credits equal the confirmed payment, as before. The credit says which charge it paid (applied_charge_id, a
--      new column: the portal reads that, never the words of its note). The course is then registered exactly as a course the payment
--      paid is (registration.summer_materialize; a failure to register is a Summer issue for the Academic Office, never a lost payment).
--      It pays nothing, and the student pays as before, when: the programme fee is not paid (a course is never paid before it: the
--      programme fee's own credit is reinstated first, in the same call); the amounts differ (the Bursary republished a fee); the
--      credit was a payment beyond its charges (source PAYMENT), a credit of the programme fee, or was settled by the Bursar; the
--      payment was archived, moved off the Summer or is not this student's; a refund stands against the payment or the bank reported
--      it reversed (the money is claimed: the refund desk and the archive read the same two facts); the course has ended in the
--      catalogue (it cannot be registered) or is no longer outstanding.
--    · it runs where the student's course charge comes into being or the credit does: at the end of registration.summer_select (the
--      next course the student selects) and, for the courses a student had already selected and not paid, at the end of a batch of
--      decisions in registration.summer_verify (the credit that decision made pays them at once; a course the same batch rejects
--      was cancelled already and is not paid). It never stops the selection or the decision: whatever fails leaves the credit open
--      for the Bursar and writes a Summer issue, and the Academic Office's Retry (registration.summer_issue_retry) tries the credit
--      again with the registration. The student is told in the notice of the decision what was used and what is left.
--    · the order of the locks is the portal's: the student, then the student's unconfirmed Summer references, then the charges, then
--      the credit's payment and the credit. summer_select always took them so; summer_verify now does (before, it took the charges
--      and a confirmation of the student's live reference, which takes the reference first, could deadlock with the credit pass or
--      overwrite a charge the pass had just paid), and so does the helper.
--    · a credit applied to a course is that course's paid fee, never reopened by the Bursar (SUMMER_CREDIT_APPLIED_TO_COURSE: the
--      same money would be a PAID charge and an open credit); if that course is later found not outstanding, its fee becomes a credit
--      of its own (a new credit, keyed on the new charge and the payment), as for any paid course.
--    · the refusals that read "the Bursar recorded a Summer credit of this payment as applied; that money is spent" (the payment
--      correction desk and the payment archive) no longer count such a credit: the money is not spent, it moved from one charge of
--      the payment to another and is still held by a paid charge or an open credit of the same payment, each guarded as before.
--    · registration.summer_account says courseCredit, courseCreditCount and courseCreditUsable (the open credits of a decision on a
--      course, and those of exactly the published course fee) beside credit; registration.summer_select says paidFromCredit and
--      paidFromCreditCourses; registration.summer_verify says appliedFromCredit.
--  Not changed: what a student who owes a course PAYS when no credit of the same amount stands (a new payment pays the programme fee
--  and every course owed, as before; an open credit then stays for the Bursar); the Bursar's refund and apply-by-hand doors; Summer
--  fees, charges, selections and registrations already held (no row is rewritten); a credit of the programme fee.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V796: a Summer credit of a decision pays the next course', true);

-- ── 0 · the restating helper: every anchor exactly once, or nothing is written ───────────────────────────────────────────────────
CREATE FUNCTION pg_temp.v796_restate(p_fn regprocedure, p_pairs text[]) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i int; a text; b text; n int;
BEGIN
    FOR i IN 1 .. cardinality(p_pairs) BY 2 LOOP
        a := replace(p_pairs[i], E'\r', ''); b := replace(p_pairs[i + 1], E'\r', '');
        n := (length(d) - length(replace(d, a, ''))) / length(a);
        IF n <> 1 THEN
            RAISE EXCEPTION 'V796: % is not as it was left (anchor % is there % times, once expected: %)', p_fn, (i + 1) / 2, n, left(a, 90);
        END IF;
        d := replace(d, a, b);
    END LOOP;
    EXECUTE d;
END $f$;

-- ── 1 · the credit says which charge it paid ───────────────────────────────────────────────────────────────────────────────────
ALTER TABLE registration.summer_credit ADD COLUMN applied_charge_id uuid REFERENCES registration.summer_charge(id) ON DELETE SET NULL;
COMMENT ON COLUMN registration.summer_credit.applied_charge_id IS
  'V796: the course charge this credit paid, written by registration.summer_credit_apply when the portal itself applies a decision''s credit to a course of the same Summer; such a credit is the paid fee of that course and is never reopened. The portal reads this column, never the words of settled_note (the Bursar''s own notes are free text).';

-- ── 2 · the credit pays the course ───────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION registration.summer_credit_apply(p_student uuid, p_session text) RETURNS jsonb
    LANGUAGE plpgsql SET jit TO 'off' AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        ch registration.summer_charge; cand record; v_pr finance.payment_reference; v_cr uuid; n int := 0; v_sum numeric := 0;
        v_codes jsonb := '[]'::jsonb; v_last uuid; v_rows int; v_err text;
        v_none constant jsonb := jsonb_build_object('count', 0, 'amount', 0, 'courses', '[]'::jsonb);
BEGIN
    -- the portal's order of locks: the student, the student's unconfirmed Summer references (a confirmation takes its reference first, then the charges),
    -- then below the charges, the credit's payment and the credit. The selection and the decision hold the first two before they call this
    PERFORM 1 FROM people.student WHERE id = p_student FOR UPDATE;
    PERFORM 1 FROM finance.payment_reference r WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'Summer semester fees%'
               AND r.confirmed_at IS NULL AND r.archived_at IS NULL FOR UPDATE;
    -- a course is never paid before the programme fee: the fee's own credit is reinstated first by the selection
    IF NOT EXISTS (SELECT 1 FROM registration.summer_charge c WHERE c.student_id = p_student AND c.session = p_session AND c.kind = 'PROGRAMME' AND c.state = 'PAID') THEN
        RETURN v_none;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM registration.summer_credit x JOIN registration.summer_charge s ON s.id = x.source_charge_id AND s.kind = 'COURSE'
                    WHERE x.student_id = p_student AND x.session = p_session AND x.state = 'OPEN' AND x.source = 'DECISION') THEN
        RETURN v_none;
    END IF;
    -- the student's courses owed, oldest first (those of one call by course code); their credits, oldest first, each credit once
    FOR ch IN SELECT c.* FROM registration.summer_charge c
               WHERE c.student_id = p_student AND c.session = p_session AND c.kind = 'COURSE' AND c.state = 'DUE'
               ORDER BY c.created_at, c.course_code
    LOOP
        CONTINUE WHEN NOT registration.summer_course_outstanding(ch.student_id, ch.session, ch.course_code);
        -- a course that has ended cannot be registered: its fee is left owed (the draw of a reference takes it back)
        CONTINUE WHEN EXISTS (SELECT 1 FROM catalogue.course k WHERE k.code = ch.course_code AND k.state = 'ENDED');
        v_cr := NULL;
        FOR cand IN SELECT x.id, x.reference_id FROM registration.summer_credit x JOIN registration.summer_charge s ON s.id = x.source_charge_id AND s.kind = 'COURSE'
                     WHERE x.student_id = p_student AND x.session = p_session AND x.state = 'OPEN' AND x.source = 'DECISION' AND x.amount = ch.amount
                     ORDER BY x.created_at, x.id
        LOOP
            -- the payment first (a payment correction takes it before it takes its credits), then the credit, then the course charge below
            SELECT * INTO v_pr FROM finance.payment_reference WHERE id = cand.reference_id FOR UPDATE;
            CONTINUE WHEN NOT FOUND OR v_pr.confirmed_at IS NULL OR v_pr.archived_at IS NOT NULL OR v_pr.purpose NOT LIKE 'Summer semester fees%'
                       OR v_pr.student_id IS DISTINCT FROM p_student OR v_pr.session IS DISTINCT FROM p_session;
            -- the money is claimed while a refund stands against the payment or the bank reported it reversed (what the refund desk and the archive read)
            CONTINUE WHEN EXISTS (SELECT 1 FROM finance.refund f WHERE f.source_reference = v_pr.reference AND f.state <> 'REJECTED')
                       OR EXISTS (SELECT 1 FROM finance.paydirect_inbox b WHERE b.reference = v_pr.reference AND b.is_reversal);
            PERFORM 1 FROM registration.summer_credit x WHERE x.id = cand.id AND x.state = 'OPEN' FOR UPDATE;
            CONTINUE WHEN NOT FOUND;   -- the Bursar settled it, or a payment correction moved it, while this waited
            v_cr := cand.id;
            EXIT;
        END LOOP;
        CONTINUE WHEN v_cr IS NULL;
        UPDATE registration.summer_charge SET state = 'PAID', paid_at = v_pr.confirmed_at, paid_reference_id = v_pr.id WHERE id = ch.id AND state = 'DUE';
        GET DIAGNOSTICS v_rows = ROW_COUNT;
        CONTINUE WHEN v_rows = 0;
        UPDATE registration.summer_credit SET state = 'APPLIED', settled_at = now(), settled_by = who, applied_charge_id = ch.id,
               settled_note = 'Applied to the course fee of ' || ch.course_code || ': the student selected it in the same Summer, and this credit of a course the Academic Office took off, of the same amount, paid it'
         WHERE id = v_cr;
        n := n + 1; v_sum := v_sum + ch.amount; v_codes := v_codes || to_jsonb(ch.course_code); v_last := v_pr.id;
    END LOOP;
    IF n = 0 THEN RETURN v_none; END IF;
    PERFORM registration.summer_close_stale_references(p_student, p_session);
    -- registered as a payment registers what it pays; a failure is the Academic Office's to put right (the courses stay paid)
    BEGIN
        PERFORM registration.summer_materialize(p_student, p_session);
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
        INSERT INTO registration.summer_issue (student_id, session, reference_id, error) VALUES (p_student, p_session, v_last, v_err);
    END;
    RETURN jsonb_build_object('count', n, 'amount', v_sum, 'courses', v_codes);
END $$;
COMMENT ON FUNCTION registration.summer_credit_apply(uuid, text) IS
  'V796: pays the student''s unpaid Summer course charges, oldest first, with the oldest open credit of a decision on a course of exactly the same amount, on a payment that still stands as this student''s Summer payment and that no refund or reversal claims: the charge is paid from that payment, the credit applied (applied_charge_id), the course registered. Only while the programme fee is paid; never a course that has ended or is no longer outstanding. Returns {count, amount, courses}. Called by summer_select, summer_verify (per credited student) and summer_issue_retry; takes the student, then the unconfirmed Summer references, then the rest.';

-- ── 3 · a credit applied to a course is that course's paid fee ───────────────────────────────────────────────────────────────────
CREATE FUNCTION registration.summer_credit_applied_kept() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'SUMMER_CREDIT_APPLIED_TO_COURSE: this credit paid the fee of a course the student selected; its money is that course''s paid fee and it is not reopened'
        USING ERRCODE = '23514';
END $$;
COMMENT ON FUNCTION registration.summer_credit_applied_kept() IS
  'V796: trigger function of trg_summer_credit_applied_kept — a DECISION credit the portal applied to a course (applied_charge_id set) is never reopened (SUMMER_CREDIT_APPLIED_TO_COURSE): the same money would be a PAID charge and an open credit.';
CREATE TRIGGER trg_summer_credit_applied_kept BEFORE UPDATE OF state ON registration.summer_credit
    FOR EACH ROW WHEN (OLD.state <> 'OPEN' AND NEW.state = 'OPEN' AND OLD.applied_charge_id IS NOT NULL)
    EXECUTE FUNCTION registration.summer_credit_applied_kept();
COMMENT ON TRIGGER trg_summer_credit_applied_kept ON registration.summer_credit IS
  'V796: a credit that paid a course the student selected (applied_charge_id) is not reopened (SUMMER_CREDIT_APPLIED_TO_COURSE).';

-- ── 4 · the selection, the decision and the Academic Office's retry call it ──────────────────────────────────────────────────────
SELECT pg_temp.v796_restate('registration.summer_select(uuid,text,text[],jsonb)'::regprocedure, ARRAY[
    $a$        v_pc uuid; v_cr uuid; v_ref uuid; v_paid_at timestamptz;$a$,
    $b$        v_pc uuid; v_cr uuid; v_ref uuid; v_paid_at timestamptz; v_pay jsonb := '{}'::jsonb; v_perr text;$b$,
    $a$    RETURN registration.summer_account(p_student, p_session) || jsonb_build_object('selected', n);$a$,
    $b$    -- V796: the money a decision held as a Summer credit pays the courses owed, whole fee for whole fee, from the payment it was made on
    -- (once the programme fee stands paid: reinstated above from its own credit, or paid). The selection never fails for it: what fails leaves the
    -- credit open for the Bursar and writes a Summer issue the Academic Office's Retry tries again
    BEGIN
        v_pay := registration.summer_credit_apply(p_student, p_session);
    EXCEPTION WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_perr = MESSAGE_TEXT;
        INSERT INTO registration.summer_issue (student_id, session, error) VALUES (p_student, p_session, 'V796: a credit could not pay the courses selected and unpaid: ' || v_perr);
    END;
    RETURN registration.summer_account(p_student, p_session)
           || jsonb_build_object('selected', n, 'paidFromCredit', coalesce((v_pay ->> 'amount')::numeric, 0), 'paidFromCreditCourses', coalesce(v_pay -> 'courses', '[]'::jsonb));$b$]);

SELECT pg_temp.v796_restate('registration.summer_verify(uuid[],text,text,text)'::regprocedure, ARRAY[
    $a$        v_changed boolean; v_withdrew boolean;$a$,
    $b$        v_changed boolean; v_withdrew boolean; v_pay jsonb; v_used jsonb := '{}'::jsonb; v_left jsonb := '{}'::jsonb; v_applied numeric := 0;$b$,
    -- the student, then their unconfirmed Summer references, then the charges: the order of the selection and of a confirmation of a reference
    $a$            PERFORM 1 FROM people.student WHERE id = v_sid FOR UPDATE;$a$,
    $b$            PERFORM 1 FROM people.student WHERE id = v_sid FOR UPDATE;
            -- V796: then the student's unconfirmed Summer references, as summer_select takes them and as a confirmation of one does (the reference, then the charges):
            -- the decision, and the credit it applies, wait for a confirmation in flight and are never in a cycle with it
            PERFORM 1 FROM finance.payment_reference r
             WHERE r.student_id = v_sid AND r.session = (SELECT x.session FROM registration.summer_selection x WHERE x.id = v_id)
               AND r.purpose LIKE 'Summer semester fees%' AND r.confirmed_at IS NULL AND r.archived_at IS NULL FOR UPDATE;$b$,
    $a$    -- one notice for each student for the batch$a$,
    $b$    -- V796: the credit a decision made pays, at once, the courses the student had selected and not paid (the courses this batch decided against were
    -- cancelled above and are not paid); it never stops a decision: whatever fails leaves the credit open for the Bursar, with a Summer issue the Academic
    -- Office's Retry tries again. What it pays may be an older credit of the student's as well as the one this batch made
    FOR nr IN SELECT k AS sid FROM jsonb_each(v_cred) AS j(k, v) LOOP
        BEGIN
            v_pay := registration.summer_credit_apply(nr.sid::uuid, v_sess ->> nr.sid);
            IF (v_pay ->> 'count')::int > 0 THEN
                v_used := v_used || jsonb_build_object(nr.sid, v_pay);
                v_applied := v_applied + (v_pay ->> 'amount')::numeric;
                -- the student's notice says it, on the portal too (the notice's lines are all the portal shows)
                v_lines := jsonb_set(v_lines, ARRAY[nr.sid], coalesce(v_lines -> nr.sid, '[]'::jsonb)
                    || to_jsonb('₦' || to_char((v_pay ->> 'amount')::numeric, 'FM999,999,990.00') || ' of the Summer credit you hold has paid the fee of '
                                || (SELECT string_agg(x, ', ') FROM jsonb_array_elements_text(v_pay -> 'courses') x) || ', which you had selected and not paid: you owe nothing more for it'), true);
            END IF;
        EXCEPTION WHEN OTHERS THEN
            GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
            INSERT INTO registration.summer_issue (student_id, session, error) VALUES (nr.sid::uuid, v_sess ->> nr.sid, 'V796: a credit could not pay the courses selected and unpaid: ' || v_err);
        END;
        -- what is still held after it, for the sentence that says what is left
        v_left := v_left || jsonb_build_object(nr.sid, coalesce((registration.summer_account(nr.sid::uuid, v_sess ->> nr.sid) ->> 'credit')::numeric, 0));
    END LOOP;
    -- one notice for each student for the batch$b$,
    $a$' of what you paid is held as a Summer credit; the Bursary applies it to your next Summer or refunds it. Nothing is refunded automatically.'$a$,
    $b$' of what you paid is held as a Summer credit.'
                                                  || CASE WHEN v_used ? nr.sid
                                                          THEN ' ₦' || to_char((v_used -> nr.sid ->> 'amount')::numeric, 'FM999,999,990.00') || ' of the Summer credit you hold has already paid the fee of '
                                                               || (SELECT string_agg(x, ', ') FROM jsonb_array_elements_text(v_used -> nr.sid -> 'courses') x)
                                                               || ', which you had selected and not paid.'
                                                          ELSE '' END
                                                  || CASE WHEN coalesce((v_left ->> nr.sid)::numeric, 0) > 0
                                                          THEN ' What is left pays the next course you select in this Summer Semester when its fee is the same (the programme fee too, if none of your courses stands); what is never used, the Bursary applies to your next Summer or refunds.'
                                                          ELSE '' END
                                                  || ' Nothing is refunded automatically.'$b$,
    $a$'credited', v_credited, 'withdrawn', n_withdrawn, 'refused', v_refused);$a$,
    $b$'credited', v_credited, 'appliedFromCredit', v_applied, 'withdrawn', n_withdrawn, 'refused', v_refused);$b$]);

-- the Academic Office's Retry of a Summer issue tries the credit again with the registration
SELECT pg_temp.v796_restate('registration.summer_issue_retry(uuid)'::regprocedure, ARRAY[
    $a$    PERFORM registration.summer_materialize(i.student_id, i.session);$a$,
    $b$    -- V796: a credit that could not pay a course selected and unpaid is tried again (it registers what it pays itself)
    PERFORM registration.summer_credit_apply(i.student_id, i.session);
    PERFORM registration.summer_materialize(i.student_id, i.session);$b$]);

-- ── 5 · what is applied to a course is not spent money ───────────────────────────────────────────────────────────────────────────
SELECT pg_temp.v796_restate('finance.payment_reallocation_check(uuid,text,text,integer,uuid,text)'::regprocedure, ARRAY[
    $a$x.settled_note NOT LIKE 'Moved by a payment correction: %'$a$,
    $b$x.settled_note NOT LIKE 'Moved by a payment correction: %' AND x.applied_charge_id IS NULL$b$]);
SELECT pg_temp.v796_restate('finance.payment_archive_refusals(uuid)'::regprocedure, ARRAY[
    $a$x.settled_note NOT LIKE 'Moved by a payment correction: %'$a$,
    $b$x.settled_note NOT LIKE 'Moved by a payment correction: %' AND x.applied_charge_id IS NULL$b$]);

-- ── 6 · the account says what a decision's credits could pay ─────────────────────────────────────────────────────────────────────
SELECT pg_temp.v796_restate('registration.summer_account(uuid,text)'::regprocedure, ARRAY[
    $a$        'registration', (SELECT jsonb_build_object('id', r.id, 'status', r.status,$a$,
    $b$        'courseCredit', (SELECT coalesce(sum(x.amount), 0) FROM registration.summer_credit x JOIN finance.payment_reference pr ON pr.id = x.reference_id
                              JOIN registration.summer_charge s ON s.id = x.source_charge_id AND s.kind = 'COURSE'
                             WHERE x.student_id = p_student AND x.session = p_session AND x.state = 'OPEN' AND x.source = 'DECISION'
                               AND pr.archived_at IS NULL AND pr.purpose LIKE 'Summer semester fees%'),   -- V796: what a decision on a course held; it pays the next course
        'courseCreditCount', (SELECT count(*) FROM registration.summer_credit x JOIN finance.payment_reference pr ON pr.id = x.reference_id
                               JOIN registration.summer_charge s ON s.id = x.source_charge_id AND s.kind = 'COURSE'
                              WHERE x.student_id = p_student AND x.session = p_session AND x.state = 'OPEN' AND x.source = 'DECISION'
                                AND pr.archived_at IS NULL AND pr.purpose LIKE 'Summer semester fees%'),
        'courseCreditUsable', (SELECT count(*) FROM registration.summer_credit x JOIN finance.payment_reference pr ON pr.id = x.reference_id
                                JOIN registration.summer_charge s ON s.id = x.source_charge_id AND s.kind = 'COURSE'
                               WHERE x.student_id = p_student AND x.session = p_session AND x.state = 'OPEN' AND x.source = 'DECISION'
                                 AND pr.archived_at IS NULL AND pr.purpose LIKE 'Summer semester fees%'
                                 AND x.amount = (SELECT f.course_fee FROM finance.summer_fee_for(p_student, p_session) f LIMIT 1)   -- those of exactly the published course fee
                                 AND NOT EXISTS (SELECT 1 FROM finance.refund rf WHERE rf.source_reference = pr.reference AND rf.state <> 'REJECTED')   -- on a payment no refund or reversal claims
                                 AND NOT EXISTS (SELECT 1 FROM finance.paydirect_inbox bk WHERE bk.reference = pr.reference AND bk.is_reversal)),
        'registration', (SELECT jsonb_build_object('id', r.id, 'status', r.status,$b$]);

-- ── 7 · the comments say what these now do ───────────────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
    EXECUTE format('COMMENT ON FUNCTION registration.summer_select(uuid,text,text[],jsonb) IS %L',
        obj_description('registration.summer_select(uuid,text,text[],jsonb)'::regprocedure, 'pg_proc')
        || ' V796: the charge may be PAID at once from the payment of a credit a decision held (registration.summer_credit_apply: the same amount, the programme fee paid); the answer carries paidFromCredit and paidFromCreditCourses; the call never fails for it.');
    EXECUTE format('COMMENT ON FUNCTION registration.summer_verify(uuid[],text,text,text) IS %L',
        obj_description('registration.summer_verify(uuid[],text,text,text)'::regprocedure, 'pg_proc')
        || ' V796: it takes the student, then the student''s unconfirmed Summer references, then the charges; at the end of the batch the credits it made (and the student''s older ones) pay, at once, the courses the student had selected and not paid (appliedFromCredit; a failure leaves the credit open and writes a Summer issue), so the money held for the Bursar is what that did not use.');
    EXECUTE format('COMMENT ON FUNCTION registration.summer_credit_reopen(uuid,text) IS %L',
        obj_description('registration.summer_credit_reopen(uuid,text)'::regprocedure, 'pg_proc')
        || ' V796: never a credit the portal itself applied to a course (applied_charge_id: SUMMER_CREDIT_APPLIED_TO_COURSE).');
    EXECUTE format('COMMENT ON FUNCTION registration.summer_issue_retry(uuid) IS %L',
        coalesce(obj_description('registration.summer_issue_retry(uuid)'::regprocedure, 'pg_proc') || ' ', '')
        || 'V796: the Academic Office''s Retry of a Summer issue also tries the student''s credits on the courses selected and unpaid before it registers.');
    EXECUTE format('COMMENT ON FUNCTION registration.summer_account(uuid,text) IS %L',
        coalesce(obj_description('registration.summer_account(uuid,text)'::regprocedure, 'pg_proc') || ' ', '')
        || 'V796: courseCredit, courseCreditCount and courseCreditUsable say what the open credits of decisions on courses hold and could pay.');
    EXECUTE format('COMMENT ON TABLE registration.summer_credit IS %L',
        obj_description('registration.summer_credit'::regclass, 'pg_class')
        || ' V796: a credit of a decision on a course may be applied by the portal itself to a course of the same Summer (applied_charge_id): then it is that course''s paid fee, never reopened.');
    EXECUTE format('COMMENT ON FUNCTION finance.payment_reallocation_check(uuid,text,text,integer,uuid,text) IS %L',
        obj_description('finance.payment_reallocation_check(uuid,text,text,integer,uuid,text)'::regprocedure, 'pg_proc')
        || ' V796: a Summer credit the portal applied to a course (applied_charge_id) is not money spent.');
    EXECUTE format('COMMENT ON FUNCTION finance.payment_archive_refusals(uuid) IS %L',
        obj_description('finance.payment_archive_refusals(uuid)'::regprocedure, 'pg_proc')
        || ' V796: a Summer credit the portal applied to a course (applied_charge_id) is not money spent.');
END $$;

COMMIT;
