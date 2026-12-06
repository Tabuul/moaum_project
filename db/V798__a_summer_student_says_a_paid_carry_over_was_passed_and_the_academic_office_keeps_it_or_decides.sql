-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V798 · a Summer student says a paid carry-over was passed (its result is not on the portal yet), and the Academic Office keeps it or decides
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word (6 December 2026): "allow summer students to remove carryover courses they had but wrote the courses and passed but
--  the result of those carryovers are yet to be uploaded on the portal to clear those carry over courses, allow them to remove them instead of
--  auto registering it for them" — and, asked how a paid and registered one should go, "student asks, Office decides".
--
--  The Summer page registers nothing by itself: a student ticks each course, and a carry-over the results state is confirmed by those results at
--  the tick. An UNPAID selection the student has always been able to take back (registration.summer_unselect, the Remove button). A PAID one is
--  registered, and only the Academic Office could take it off — through a decision it had to find a reason for, with nothing in the portal that
--  told it a student says they passed. From V798:
--  1 · registration.summer_claim_passed(student, session, course, words): on a paid, registered, undecided CARRY-OVER of the student's own Summer
--      the student says "I passed this; its result is not on the portal yet" (ten to five hundred characters: when and where). The selection
--      STAYS registered, charged and paid; the claim is recorded (passed_claim_at, once per selection, never cleared), the words are kept in the
--      write-once history (PASSED_CLAIMED, by STUDENT) and in student_note, and the selection is flagged PASSED_CLAIMED so the Office's queue,
--      its Needs review count all see it with no other change (the examination gate does not count a claim alone: see 7).
--      It writes no charge, credit, entry, result or registration.carryovers: nothing is cleared on a student's word.
--  2 · The Academic Office answers with the acts it has: Not outstanding or Reject (unchanged: the entry is withdrawn through the removal route,
--      the fee is held as an open Summer credit for the Bursar, which V796 may use to pay another course, the student is told the reason), or
--      the new KEEP (registration.summer_verify, a reason of ten characters or more that the student reads): the course stays registered, the flag
--      goes, an open question is answered, the claim is answered. Keep is refused over a pass on record (SUMMER_PASSED_KEEP, as Confirm is:
--      decide Not outstanding or Rejected). Confirm and Reopen are refused over a waiting claim (SUMMER_CLAIM_OPEN) so a claim is never lost
--      without an answer. One claim per selection: after a keep the student cannot say it again (the Office may still decide Not outstanding later);
--      a claim and its answer are never taken back by a write (SUMMER_CLAIM_IMMUTABLE).
--  3 · A flag of another cause (a pass published later, a result that changed, the Director of ICT's removal) may replace the claim's flag; the
--      claim stays waiting in its own column and the flag comes back when the other clears (trigger registration.summer_claim_flag_follows).
--  4 · registration.summer_claims(student, session): what the student's page reads; registration.summer_claimable(student, session): the
--      courses the page offers the button for (the claim's own tests). registration.summer_unselect's hint on a paid course now points the
--      student at the claim.
--  7 · registration.summer_unverified (the examination gate) reads the claim's flag alone as no flag: one student's say-so never holds the
--      Summer examinations for everyone; the Office answers claims from its queue.
--  The migration restates registration.summer_verify, registration.summer_unselect and registration.summer_unverified by presence-checked anchors from their live text (each
--  fragment exactly once; a function already restated is left); the constraints are swapped only where they do not yet name the new values.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'academic', true),
       set_config('moaum.reason', 'V798: a Summer student says a paid carry-over was passed', true);

-- ── 1 · the columns, the flag's new cause, the history's new actions ──
ALTER TABLE registration.summer_selection
    ADD COLUMN IF NOT EXISTS passed_claim_at          timestamptz,   -- when the student said they passed it (never cleared: one claim per selection)
    ADD COLUMN IF NOT EXISTS passed_claim_kept_at     timestamptz,   -- when the Academic Office answered by keeping the course registered
    ADD COLUMN IF NOT EXISTS passed_claim_kept_reason text;          -- its reason (ten characters or more), which the student reads
COMMENT ON COLUMN registration.summer_selection.passed_claim_at IS
  'V798: when the student said they passed this paid course and its result is not on the portal yet; never cleared. A claim waits while passed_claim_kept_at is null and the state is Pending verification or Confirmed outstanding; a decision against the course (Not outstanding, Rejected) answers it.';
COMMENT ON COLUMN registration.summer_selection.passed_claim_kept_at IS 'V798: when the Academic Office kept the claimed course registered (summer_verify KEEP).';
COMMENT ON COLUMN registration.summer_selection.passed_claim_kept_reason IS 'V798: the reason the Academic Office gave for keeping it, ten characters or more; the student is shown it.';

DO $v798_ddl$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'registration.summer_selection'::regclass AND conname = 'summer_selection_review_flag_check'
                      AND pg_get_constraintdef(oid) LIKE '%PASSED_CLAIMED%') THEN
        ALTER TABLE registration.summer_selection DROP CONSTRAINT summer_selection_review_flag_check;
        ALTER TABLE registration.summer_selection ADD CONSTRAINT summer_selection_review_flag_check
            CHECK (review_flag = ANY (ARRAY['PASSED_ON_RECORD', 'EVIDENCE_CHANGED', 'ENTRY_REMOVED', 'PASSED_CLAIMED']));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'registration.summer_selection'::regclass AND conname = 'ck_sel_claim') THEN
        ALTER TABLE registration.summer_selection ADD CONSTRAINT ck_sel_claim CHECK (
            (passed_claim_kept_at IS NULL) = (passed_claim_kept_reason IS NULL)
            AND (passed_claim_kept_at IS NULL OR passed_claim_at IS NOT NULL)
            AND (passed_claim_kept_reason IS NULL OR length(btrim(passed_claim_kept_reason)) >= 10)
            AND (review_flag IS DISTINCT FROM 'PASSED_CLAIMED'
                 OR (passed_claim_at IS NOT NULL AND passed_claim_kept_at IS NULL AND state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING'))));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'registration.summer_selection_review'::regclass AND conname = 'summer_selection_review_action_check'
                      AND pg_get_constraintdef(oid) LIKE '%PASSED_CLAIMED%') THEN
        ALTER TABLE registration.summer_selection_review DROP CONSTRAINT summer_selection_review_action_check;
        ALTER TABLE registration.summer_selection_review ADD CONSTRAINT summer_selection_review_action_check
            CHECK (action = ANY (ARRAY['CONFIRMED', 'NOT_OUTSTANDING', 'REJECTED', 'REOPENED', 'CLARIFICATION_ASKED', 'CLARIFICATION_ANSWERED', 'FLAGGED', 'FLAG_CLEARED',
                                       'PASSED_CLAIMED', 'CLAIM_KEPT']));
    END IF;
END $v798_ddl$;

-- ── 2 · the flag follows the claim, whoever writes the row (a decision, a reconcile, a move, the Director of ICT's removal) ──
CREATE OR REPLACE FUNCTION registration.summer_claim_flag_follows() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    -- a claim and the Office's answer to it are never taken back by a write of any kind (the words are in the write-once history; summer_claim_passed and KEEP are the only writers)
    IF TG_OP = 'UPDATE' AND ((OLD.passed_claim_at IS NOT NULL AND NEW.passed_claim_at IS DISTINCT FROM OLD.passed_claim_at)
                             OR (OLD.passed_claim_kept_at IS NOT NULL AND NEW.passed_claim_kept_at IS DISTINCT FROM OLD.passed_claim_kept_at)) THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_IMMUTABLE: a student''s claim and the Academic Office''s answer to it are not changed' USING ERRCODE = '23514';
    END IF;
    IF NEW.passed_claim_at IS NOT NULL AND NEW.passed_claim_kept_at IS NULL AND NEW.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING') THEN
        IF NOT NEW.needs_review THEN NEW.needs_review := true; NEW.review_flag := 'PASSED_CLAIMED'; END IF;   -- a claim waiting is always in the Office's queue; a stronger flag is never overwritten
    ELSIF NEW.review_flag = 'PASSED_CLAIMED' THEN
        NEW.needs_review := false; NEW.review_flag := NULL;                                                   -- answered or decided: no flag of it stands
    END IF;
    RETURN NEW;
END $fn$;
COMMENT ON FUNCTION registration.summer_claim_flag_follows() IS
  'V798: keeps the flag of a student''s claim in step with the claim, whoever writes the selection: raised while a claim waits (said, not answered, still Pending verification or Confirmed outstanding) and no other flag stands, cleared once it is answered or the selection is decided; a flag of another cause is never overwritten, and comes back to this one when it clears.';
DROP TRIGGER IF EXISTS trg_summer_claim_flag ON registration.summer_selection;
CREATE TRIGGER trg_summer_claim_flag BEFORE INSERT OR UPDATE ON registration.summer_selection FOR EACH ROW EXECUTE FUNCTION registration.summer_claim_flag_follows();

-- ── 3 · the student's door ──
CREATE OR REPLACE FUNCTION registration.summer_claim_passed(p_student uuid, p_session text, p_course text, p_note text) RETURNS jsonb
LANGUAGE plpgsql SET jit TO 'off' AS $fn$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; v_course text := upper(regexp_replace(btrim(coalesce(p_course, '')), '\s+', ' ', 'g')); v_note text := btrim(coalesce(p_note, ''));
        s registration.summer_selection; ch registration.summer_charge; v_ev text; v_off uuid; v_batch text;
BEGIN
    -- the review counter first, as summer_verify takes it (it reads the batch before any student lock): the Office deciding a student's courses and the student's claim
    -- then never wait on each other in opposite orders
    v_batch := registration.summer_current_batch();
    -- a student speaks for themselves only
    IF who IS NULL OR who IS DISTINCT FROM p_student THEN
        RAISE EXCEPTION 'SUMMER_NOT_YOURS: that is not your selection' USING ERRCODE = '23514';
    END IF;
    IF length(v_note) NOT BETWEEN 10 AND 500 THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_NOTE: say in ten to five hundred characters where and when you passed it' USING ERRCODE = '23514';
    END IF;
    -- the student, then the selection: a decision of the Academic Office takes the same (a claim writes no charge, so it leaves the student's payment references alone)
    PERFORM 1 FROM people.student WHERE id = p_student FOR UPDATE;
    SELECT * INTO s FROM registration.summer_selection x WHERE x.student_id = p_student AND x.session = p_session AND x.course_code = v_course FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'SUMMER_NOT_YOURS: that is not your selection' USING ERRCODE = '23514'; END IF;
    IF s.state IN ('NOT_OUTSTANDING', 'REJECTED') THEN
        RAISE EXCEPTION 'SUMMER_DECIDED: the Academic Office has already decided this course; its reason is on your page' USING ERRCODE = '23514';
    END IF;
    IF s.passed_claim_at IS NOT NULL THEN
        RAISE EXCEPTION '%', CASE WHEN s.passed_claim_kept_at IS NULL THEN 'SUMMER_CLAIM_WAITING: you have told the Academic Office about ' || v_course || '; it will answer you'
                                  ELSE 'SUMMER_CLAIM_KEPT: the Academic Office has answered about ' || v_course || ': ' || s.passed_claim_kept_reason END USING ERRCODE = '23514';
    END IF;
    IF s.basis <> 'CARRY_OVER' THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_NOT_CARRY_OVER: % is not a carry-over of yours; the Academic Office verifies it', v_course USING ERRCODE = '23514';
    END IF;
    SELECT * INTO ch FROM registration.summer_charge c WHERE c.student_id = p_student AND c.session = p_session AND c.kind = 'COURSE' AND c.course_code = v_course AND c.state IN ('DUE', 'PAID');
    IF NOT FOUND THEN RAISE EXCEPTION 'SUMMER_NOT_SELECTED: % is not a selected course of your Summer Semester', v_course USING ERRCODE = '23514'; END IF;
    IF ch.state = 'DUE' THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_UNPAID: % is not paid for; take it back yourself with Remove', v_course USING ERRCODE = '23514', HINT = 'Use Remove on My selections: an unpaid course is taken back at once.';
    END IF;
    IF NOT registration.summer_entered(p_student, p_session, v_course) THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_NOT_REGISTERED: % is not on your registration yet; the Academic Office is putting that right', v_course USING ERRCODE = '23514';
    END IF;
    SELECT o.id INTO v_off FROM catalogue.offering o WHERE o.course_code = v_course AND o.session = p_session AND o.semester = 3 AND o.stream = 'REGULAR';
    IF v_off IS NOT NULL AND (SELECT r.has_result FROM registration.entry_result(p_student, v_off) r) THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_SAT: a mark of the Summer class of % is already on record', v_course USING ERRCODE = '23514';
    END IF;
    IF s.needs_review THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_FLAGGED: % already waits for the Academic Office to read it; it will answer you, and you need not say it', v_course USING ERRCODE = '23514';
    END IF;
    SELECT e.evidence INTO v_ev FROM registration.summer_evidence(p_session, ARRAY[p_student]) e WHERE e.selection_id = s.id;
    IF v_ev = 'RESULT_PASSED' THEN
        RAISE EXCEPTION 'SUMMER_CLAIM_ON_RECORD: a pass of % is on your record; the Academic Office decides it and you need not say it', v_course USING ERRCODE = '23514';
    END IF;
    -- the claim touches nothing of the record: no charge, credit, entry, result or registration.carryovers; the trigger raises the flag
    UPDATE registration.summer_selection SET passed_claim_at = now(), student_note = v_note, student_note_at = now(), updated_at = now() WHERE id = s.id;
    PERFORM registration.summer_review_row(s.id, v_batch, 'PASSED_CLAIMED', s.state, s.state, 'STUDENT', coalesce(v_ev, 'NO_RESULT'),
                                           'The student says they passed this course and its result is not on the portal', v_note, 'NONE', NULL, NULL);
    RETURN jsonb_build_object('course', v_course, 'claimedAt', now());
END $fn$;
COMMENT ON FUNCTION registration.summer_claim_passed(uuid, text, text, text) IS
  'V798: a Summer student says a paid, registered, undecided carry-over of their own was passed and its result is not on the portal yet (ten to five hundred characters, once for the selection). The selection stays registered, charged and paid; it is flagged PASSED_CLAIMED for the Academic Office, which keeps it with a reason (summer_verify KEEP) or decides it Not outstanding or Rejected; the words are kept in the write-once history. Refused, each as CODE: SUMMER_NOT_YOURS, SUMMER_CLAIM_NOTE, SUMMER_DECIDED, SUMMER_CLAIM_WAITING, SUMMER_CLAIM_KEPT, SUMMER_CLAIM_NOT_CARRY_OVER, SUMMER_NOT_SELECTED, SUMMER_CLAIM_UNPAID, SUMMER_CLAIM_NOT_REGISTERED, SUMMER_CLAIM_SAT, SUMMER_CLAIM_FLAGGED, SUMMER_CLAIM_ON_RECORD. Clears nothing on the record.';

-- ── 4 · what the student's page reads ──
CREATE OR REPLACE FUNCTION registration.summer_claims(p_student uuid, p_session text)
RETURNS TABLE(course_code text, claimed_at timestamptz, claim_note text, state text, kept_at timestamptz, kept_reason text) LANGUAGE sql STABLE AS $fn$
    SELECT x.course_code, x.passed_claim_at,
           (SELECT v.note FROM registration.summer_selection_review v WHERE v.selection_id = x.id AND v.action = 'PASSED_CLAIMED' ORDER BY v.at DESC LIMIT 1),
           CASE WHEN x.state IN ('NOT_OUTSTANDING', 'REJECTED') THEN 'DECIDED' WHEN x.passed_claim_kept_at IS NOT NULL THEN 'KEPT' ELSE 'WAITING' END,
           x.passed_claim_kept_at, x.passed_claim_kept_reason
      FROM registration.summer_selection x WHERE x.student_id = p_student AND x.session = p_session AND x.passed_claim_at IS NOT NULL
$fn$;
-- the courses the student may claim now: the same tests summer_claim_passed makes on the selection (carry-over basis, still Pending or Confirmed, not claimed yet, no flag
-- standing, the course fee paid, the course on the registration, no mark of the Summer class), so the page offers the button only where the database will take the claim
-- (the evidence on record is read by the page as it reads every course: a pass on record is refused there). The database decides again at the claim.
CREATE OR REPLACE FUNCTION registration.summer_claimable(p_student uuid, p_session text) RETURNS SETOF text LANGUAGE sql STABLE AS $fn$
    SELECT x.course_code
      FROM registration.summer_selection x
     WHERE x.student_id = p_student AND x.session = p_session AND x.basis = 'CARRY_OVER' AND x.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING')
       AND x.passed_claim_at IS NULL AND NOT x.needs_review
       AND EXISTS (SELECT 1 FROM registration.summer_charge c WHERE c.student_id = x.student_id AND c.session = x.session AND c.kind = 'COURSE' AND c.course_code = x.course_code AND c.state = 'PAID')
       AND registration.summer_entered(x.student_id, x.session, x.course_code)
       AND NOT EXISTS (SELECT 1 FROM catalogue.offering o
                        WHERE o.course_code = x.course_code AND o.session = x.session AND o.semester = 3 AND o.stream = 'REGULAR'
                          AND (SELECT r.has_result FROM registration.entry_result(x.student_id, o.id) r))
$fn$;
COMMENT ON FUNCTION registration.summer_claimable(uuid, text) IS
  'V798: the codes of the courses a student may claim as passed now in a Summer (what summer_claim_passed would take, bar the evidence on record): the page offers "I passed this course" for these and no other.';

COMMENT ON FUNCTION registration.summer_claims(uuid, text) IS
  'V798: the claims a student made in a Summer — the course, when, their words, and where it stands: WAITING for the Academic Office, KEPT (its reason) or DECIDED (the decision against the course: its reason is the selection''s decision_reason).';

-- ── 5 · summer_verify: the Office's new act, KEEP, and the two it may not use over a waiting claim ──
DO $v798_verify$
DECLARE d text := replace(pg_get_functiondef('registration.summer_verify(uuid[],text,text,text)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
          $a$p_decision NOT IN ('CONFIRM', 'NOT_OUTSTANDING', 'REJECT', 'REOPEN')$a$,
          $a$a Summer course is confirmed, found not outstanding, rejected or reopened'$a$,
          $a$IF p_decision IN ('NOT_OUTSTANDING', 'REJECT') AND length(btrim(coalesce(p_reason, ''))) < 10 THEN$a$,
          $a$            -- the table of what each decision does from each state$a$];
        b text[] := ARRAY[
          $b$p_decision NOT IN ('CONFIRM', 'NOT_OUTSTANDING', 'REJECT', 'REOPEN', 'KEEP')$b$,
          $b$a Summer course is confirmed, found not outstanding, rejected, reopened or kept'$b$,
          $b$IF p_decision IN ('NOT_OUTSTANDING', 'REJECT', 'KEEP') AND length(btrim(coalesce(p_reason, ''))) < 10 THEN$b$,
          $b$            -- V798: a claim the student made (they passed it; its result is not on the portal) is kept with a reason or decided; never confirmed or reopened over
            IF p_decision = 'KEEP' THEN
                IF NOT (s.passed_claim_at IS NOT NULL AND s.passed_claim_kept_at IS NULL AND s.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING')) THEN
                    RAISE EXCEPTION 'SUMMER_NO_CLAIM: the student has not said they passed this course, or the Academic Office has answered already' USING ERRCODE = '23514';
                END IF;
                IF v_ev = 'RESULT_PASSED' THEN
                    RAISE EXCEPTION 'SUMMER_PASSED_KEEP: a pass is on record for this course; decide Not outstanding or Rejected, or leave it flagged' USING ERRCODE = '23514';
                END IF;
                UPDATE registration.summer_selection SET passed_claim_kept_at = now(), passed_claim_kept_reason = btrim(p_reason), clarification_open = false, updated_at = now() WHERE id = s.id;
                PERFORM registration.summer_review_row(s.id, v_batch, 'CLAIM_KEPT', s.state, s.state, 'OFFICER', v_ev, btrim(p_reason), p_note, 'NONE', NULL, NULL);
                v_lines := jsonb_set(v_lines, ARRAY[s.student_id::text], coalesce(v_lines -> s.student_id::text, '[]'::jsonb)
                                     || to_jsonb(s.course_code || ': kept on your registration, ' || btrim(p_reason)), true);
                v_sess := v_sess || jsonb_build_object(s.student_id::text, s.session);
                n_decided := n_decided + 1;
                CONTINUE;
            END IF;
            IF p_decision IN ('CONFIRM', 'REOPEN') AND s.passed_claim_at IS NOT NULL AND s.passed_claim_kept_at IS NULL AND s.state IN ('PENDING_VERIFICATION', 'CONFIRMED_OUTSTANDING') THEN
                RAISE EXCEPTION 'SUMMER_CLAIM_OPEN: the student says they passed this course; keep it with a reason, or decide it Not outstanding or Rejected' USING ERRCODE = '23514';
            END IF;
            -- the table of what each decision does from each state$b$];
        i int; n int;
BEGIN
    IF position('SUMMER_CLAIM_OPEN' in d) > 0 THEN RETURN;   -- already made
    END IF;
    FOR i IN 1 .. cardinality(a) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V798: registration.summer_verify(uuid[],text,text,text) is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
END $v798_verify$;

-- ── 6 · a student who tries Remove on a paid course is told what to do instead ──
DO $v798_unselect$
DECLARE d text := replace(pg_get_functiondef('registration.summer_unselect(uuid,text,text)'::regprocedure), E'\r', '');
        a1 text := $a$HINT = 'A paid course stays registered; the University refunds no Summer fee without its approved policy.'$a$;
        b1 text := $b$HINT = 'A paid course stays registered; the University refunds no Summer fee without its approved policy. If it is a carry-over you passed and its result is not on the portal yet, say so on My selections: the Academic Office decides.'$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF position('say so on My selections' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a1, b1);
    ELSE RAISE EXCEPTION 'V798: registration.summer_unselect(uuid,text,text) is not as it was read (the hint: the anchor is there % times)', c; END IF;
END $v798_unselect$;

-- ── 7 · the examination gate does not count a student's waiting claim alone ──
-- registration.summer_unverified counts the paid, registered selections still Pending or flagged for review (and a pass published but not yet read). A claim waits in the
-- Office's queue (the banner, the Needs review tab, the export), but one student's say-so must never re-block the opening or release of the Summer examinations for
-- everyone once the Office has recorded its override (the count rising past the override refuses the act): the claim's flag alone (PASSED_CLAIMED) is read as no flag
-- here. Every other flag, a Pending state and a pass on record count as they did; a claimed carry-over with a pass published (read live, before any reconcile) counts.
DO $v798_gate$
DECLARE d text := replace(pg_get_functiondef('registration.summer_unverified(text)'::regprocedure), E'', '');
        a1 text := $a$SELECT x.id, x.student_id, x.course_code, x.state, x.needs_review, x.verified_via$a$;
        b1 text := $b$SELECT x.id, x.student_id, x.course_code, x.state, (x.needs_review AND x.review_flag IS DISTINCT FROM 'PASSED_CLAIMED') AS needs_review, x.verified_via   -- V798: a student's claim alone is not a flag here$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF position('V798: a student''s claim alone is not a flag here' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a1, b1);
    ELSE RAISE EXCEPTION 'V798: registration.summer_unverified(text) is not as it was read (the anchor is there % times)', c; END IF;
END $v798_gate$;

COMMIT;

-- Rollback (by hand): DROP TRIGGER trg_summer_claim_flag ON registration.summer_selection; DROP FUNCTION registration.summer_claim_flag_follows(), registration.summer_claim_passed(uuid, text, text, text),
-- registration.summer_claims(uuid, text), registration.summer_claimable(uuid, text); restate registration.summer_verify, registration.summer_unselect and registration.summer_unverified from V779/V796/V793's text; the three columns and the two constraints' extra values may stay.
