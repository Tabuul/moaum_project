-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V795 · Wallet money settles the outstanding school fees of past sessions
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The owner's request of 1 December 2026, with a student's wallet page: her old-portal OUTSTANDING FEES payments of 2024/2025 were
--  credited to her wallet as her own money (LEGACY_OUTSTANDING), her 2025/2026 fees are settled, and the money sat unused — the wallet
--  could pay only the session the page asked for, priced at today's level (finance.apply_wallet), while the debt of 2024/2025 lives on
--  the historical account (V720), and the refund card said "There are fees owed from a previous session" from a third reading that
--  agrees with neither. "Enable the wallet to see that money and apply to outstanding fee not just current fee."
--
--  The owner's decisions (1 December 2026):
--    · Who: the student's press, the Bursary's door (the Students Account Officer or the Bursar: one officer, a reason of ten
--      characters), and the portal on its own (finance.apply_wallet_outstanding_auto, a job, one student a transaction) for the old
--      portal's outstanding fees payments and overpaid school fees, behind a Bursar switch that ships ON (wallet_setting.apply_past_auto,
--      apply_past_sources).
--    · Whose money: the student's own only for a past session (LEGACY_OUTSTANDING, OVERPAID less what a decision above the excess keeps back
--      for the current session, LEGACY_WALLET, a top-up); the Fund's loan and a sponsor's grant pay only their own session; money of unknown
--      origin never a past one; money a refund awaiting the Bursary holds, never.
--    · Order: the oldest past session first (first semester before second, the historical engine's own allocation); the current session
--      last (through finance.apply_wallet, unchanged in what it prices).
--    · The historical account is what is owed (V720's authority): the door pays sum(outstanding) of a session on it, never more, never a
--      session under review (open evidence, an archived school-fee payment not settled, an assessment or a waiver pending), never while a
--      payment of the session is on its way (a card checkout the gateway sweep still asks about, a bank-branch claim, a PAYDirect notification not settled);
--      the wallet refund's arrears test reads that account too (finance.position.has_arrears, read by registration and the Fees page, is
--      unchanged — a follow-up); the Bursar's "settled with the Bursary" switch (historical_setting.online_payment) stops the student's
--      press and the automatic use, not the Bursary's door; a graduated or refund-only student's debts are paid first (a deceased or merged
--      record never); the old portal's outstanding fees and e-wallet money are refundable from any session's page, as overpaid school fees
--      are since V781; a cash refund of a wallet-paid reference is refused.
--
--  What is recorded is exactly what a wallet payment of fees is today, so every reader already counts it: one payment reference of the
--  session (purpose 'School fees <S> (historical)', the historical door's own), confirmed by finance.confirm_payment on the channel
--  'NELFUND wallet' (the general ledger's Dr 2100 / Cr school fees, the statement, the receipt, the corrections' PAR_WALLET,
--  REALLOC_WALLET and SWAP_WALLET), and one APPLIED wallet entry per source with that reference and session.
--
--  Restated by anchor from their live text, each anchor asserted to occur exactly once: finance.historical_review (a payment credited to
--  the wallet is not "under review"), finance.withdrawal_eligibility (its body becomes withdrawal_eligibility_with, the arrears test the
--  historical account's), finance.withdrawal_sources (likewise, withdrawal_sources_with), finance.nelfund_student_rows (the desk reads the
--  historical summary, never an account a row), finance.confirm_payment (a historical payment worded from the historical account),
--  finance.apply_wallet (a past session refused, the usable money read), finance.reset_wallet (no wipe of applied or old-portal money),
--  finance.propose_refund (no cash refund of a wallet-paid reference), finance.decide_overpayments (its refund never raised against a
--  wallet-paid reference), finance.legacy_outstanding_payment_rows (a filter of credited money still on the wallet while fees are owed).
--  Not changed: finance.gl_sync, historical_rows_read, new_reference, position, the V781 overpaid engine (historical_reference only takes the
--  session's overpay lock first, and historical_reference_check refuses a stale reference at the checkout and PAYDirect).
--
--  The review of 1 December 2026 (W1-W31, the owner's defaults Q-A to Q-F), in place: the automatic use pays one session a call — the oldest
--  owed, waiting on it when it is held (Q-E), reaching only a record the historical summary keeps (Q-C) — so a job transaction never holds two
--  sessions' receipt counters (the collections import's deadlock); the wallet waits for a payment the gateway sweep still asks about
--  (finance.wallet_payment_on_its_way, the current session's Apply too, which now retires the session's open references), for a correction
--  open on a payment of the session, the old portal's records being reloaded (finance.legacy_reload_pending), an old-portal outstanding fees
--  payment still on the Bursary's desk (Q-D) and money a two-officer swap names as someone else's (UNDER_CORRECTION; Q-B keeps V710's rule
--  after the fact); a payment confirmed late on a reference the wallet retired is held for the Bursary (finance.wallet_retired_payment; Q-G,
--  not yet decided by the owner, by default: no money moves on its own); the refund reads the whole historical account and the student's
--  current session whichever page asks, on a session of the calendar, never the money kept back for the current session (Q-F), in words
--  that never tell a student to apply what may not pay; an overpayment only the wallet's money covers is refunded in cash only for a loan or
--  the student's own money, naming the wallet's payment (Q-A); a reference drawn takes the session's overpay lock; the historical summary
--  the job and the Bursary's figures read is marked stale by a credit of own money, a fee line of a past session and the old fees reset, and
--  worked out again after a wallet payment commits (finance.wallet_past_refresh).
--
--  The migration works nothing out and applies no money (it only marks the holders of own money to be worked out again): the automatic use
--  runs from the API's job. Every catching block re-raises a deadlock, a serialization failure and a lock not had in time (V762's rule).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'V795: wallet money settles the outstanding school fees of past sessions (the owner, 1 December 2026)', true);

-- an anchor must be there exactly once before it is replaced (V781's v781_once)
CREATE FUNCTION pg_temp.v795_once(p_def text, p_anchor text, p_what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF p_anchor IS NULL OR length(p_anchor) = 0 OR (length(p_def) - length(replace(p_def, p_anchor, ''))) / length(p_anchor) <> 1 THEN
        RAISE EXCEPTION 'V795: % is not as it was left (an anchor is not there exactly once)', p_what;
    END IF;
END $$;
-- a multi-line text of this file read with LF line ends whatever the checkout did to it
CREATE FUNCTION pg_temp.v795_lf(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT replace(p, chr(13), '') $$;

-- ── 1 · the Bursar's switch for the automatic use, and who may use the Bursary's door ──
ALTER TABLE finance.wallet_setting
    ADD COLUMN apply_past_auto boolean NOT NULL DEFAULT true,
    ADD COLUMN apply_past_sources text[] NOT NULL DEFAULT ARRAY['LEGACY_OUTSTANDING', 'OVERPAID'],
    ADD CONSTRAINT ck_ws_apply_past_sources CHECK (apply_past_sources <@ ARRAY['LEGACY_OUTSTANDING', 'OVERPAID']);
COMMENT ON COLUMN finance.wallet_setting.apply_past_auto IS
'V795: whether the portal applies a student''s own money to the school fees owed for past sessions on its own (finance.apply_wallet_outstanding_auto, the API''s job), oldest session first. The owner''s decision of 1 December 2026: on. The Bursar turns it off (finance.set_wallet_past_policy); the student''s press and the Bursary''s door are not affected.';
COMMENT ON COLUMN finance.wallet_setting.apply_past_sources IS
'V795: the sources the automatic use applies — the old portal''s outstanding fees payments (LEGACY_OUTSTANDING) and overpaid school fees (OVERPAID, less what a decision above the excess keeps back for the current session). The old e-wallet balance, a top-up, a loan and a grant are never applied automatically.';

CREATE FUNCTION finance.wallet_past_office_applies(p_office text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $fn$
    SELECT coalesce(p_office, '') IN ('studentaccounts', 'bursar', 'super')
$fn$;
COMMENT ON FUNCTION finance.wallet_past_office_applies(text) IS
'V795: the offices that apply a student''s wallet money to school fees owed for a past session on the student''s behalf (the Bursary''s door): the Students Account Officer, the Bursar and the Super Administrator. One officer, with a reason; no money leaves the University.';

CREATE FUNCTION finance.set_wallet_past_policy(p_auto boolean, p_sources text[])
 RETURNS finance.wallet_setting LANGUAGE plpgsql AS $fn$
DECLARE r finance.wallet_setting; v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), '');
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'WALLET_ACTOR_REQUIRED: the wallet policy is set by a person' USING ERRCODE = '23514'; END IF;
    IF coalesce(v_office, '') NOT IN ('bursar', 'super') THEN
        RAISE EXCEPTION 'WALLET_PAST_POLICY_OFFICE: the automatic use of wallet money on past fees is switched by the Bursar' USING ERRCODE = '42501';
    END IF;
    IF p_sources IS NOT NULL AND NOT (p_sources <@ ARRAY['LEGACY_OUTSTANDING', 'OVERPAID']) THEN
        RAISE EXCEPTION 'WALLET_PAST_POLICY_SOURCES: only the old portal''s outstanding fees payments (LEGACY_OUTSTANDING) and overpaid school fees (OVERPAID) are applied automatically' USING ERRCODE = '23514';
    END IF;
    UPDATE finance.wallet_setting
       SET apply_past_auto = coalesce(p_auto, apply_past_auto), apply_past_sources = coalesce(p_sources, apply_past_sources),
           updated_by = v_actor, updated_office = v_office, updated_at = now()
     WHERE one RETURNING * INTO r;
    RETURN r;
END $fn$;
COMMENT ON FUNCTION finance.set_wallet_past_policy(boolean, text[]) IS
'V795: the Bursar switches the automatic use of wallet money on school fees owed for past sessions on or off, and names its sources (of LEGACY_OUTSTANDING and OVERPAID); NULL leaves a value as it is.';

-- ── 1b · what the wallet waits for (the review of 1 December 2026): the old portal's records of a session being reloaded, and a payment
--        received after the wallet had paid its session ──
CREATE TABLE finance.legacy_reload_pending (
    session        text PRIMARY KEY,
    reset_at       timestamptz NOT NULL DEFAULT now(),
    reset_by       uuid,
    records        integer NOT NULL DEFAULT 0,
    cleared_at     timestamptz,
    cleared_by     uuid,
    cleared_office text,
    cleared_note   text
);
COMMENT ON TABLE finance.legacy_reload_pending IS
'V795: a session whose old-portal school-fee records the Bursary reset to load them again (finance.reset_legacy_payments, "Start over") and has not yet said the reload is complete (cleared_at). While it is open the wallet does not pay that session for a student whose reset school-fee record is not back (finance.wallet_past_hold: UNDER_REVIEW): the account would read owed for money the old portal took. Cleared by the Bursar (finance.legacy_reload_done) or by the approval of an Old Fees upload of the session; a later reset opens it again.';

CREATE TABLE finance.wallet_retired_payment (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id        uuid NOT NULL UNIQUE,
    reference         text NOT NULL,
    student_id        uuid NOT NULL,
    session           text NOT NULL,
    amount            numeric(14,2) NOT NULL,
    credit            numeric(14,2) NOT NULL,
    wallet_references text[] NOT NULL DEFAULT '{}',
    found_at          timestamptz NOT NULL DEFAULT now(),
    settled_at        timestamptz,
    settled_by        uuid,
    settled_office    text,
    settle_note       text
);
CREATE INDEX ix_wallet_retired_payment_student ON finance.wallet_retired_payment (student_id, session) WHERE settled_at IS NULL;
SELECT audit.attach('finance.legacy_reload_pending');
SELECT audit.attach('finance.wallet_retired_payment');
COMMENT ON TABLE finance.wallet_retired_payment IS
'V795: a school-fee payment (card, bank, PAYDirect) confirmed for a session the wallet had already paid after the payment''s reference was drawn — a reference the wallet retired, or one that had expired — that left the session in credit on the historical account: the money was received twice. Held for the Bursary (the owner''s default of 1 December 2026: no money moves on its own): the session is under review for the wallet while it is open, the student is told the Bursary refunds what was paid twice, and the Bursary refunds it by hand against this payment''s own reference and settles the row (finance.wallet_retired_payment_settle).';

-- ── 2 · which wallet money may pay a session's school fees: the one source rule, read by the doors, the pages and the job ──
CREATE FUNCTION finance.wallet_usable_of(p_student uuid, p_session text, p_sources text[])
 RETURNS TABLE(source_code text, source_name text, nature text, available numeric, usable numeric, why_not text, ord integer)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    WITH ctx AS MATERIALIZED (
        SELECT people.student_current_session(p_student) AS cur,
               -- the session the API stands the student in when no session is current (between sessions): money of unknown origin pays it
               coalesce(people.student_current_session(p_student), policy.university_current_session()) AS cur_or_last,
               (SELECT ws.apply_order FROM finance.wallet_setting ws WHERE ws.one) AS apply_order,
               greatest(finance.wallet_balance(p_student)
                        - coalesce((SELECT sum(w.amount) FROM finance.wallet_withdrawal w
                                     WHERE w.student_id = p_student AND w.state IN ('REQUESTED', 'APPROVED')), 0), 0) AS cap,
               -- the old portal's outstanding fees money whose credited payment a two-officer correction has open (a swap to another student
               -- awaiting the Bursar, an archive not settled): it pays nothing until the correction is decided
               coalesce((SELECT sum(lo.amount) FROM finance.legacy_outstanding_payment lo
                          WHERE lo.student_id = p_student AND lo.status = 'CREDITED'
                            AND (EXISTS (SELECT 1 FROM finance.payment_swap w WHERE w.payment_id = lo.payment_id AND w.status = 'PENDING_APPROVAL')
                                 OR EXISTS (SELECT 1 FROM finance.payment_archive a WHERE a.payment_id = lo.payment_id AND a.settled_at IS NULL))), 0) AS in_corr),
    g AS (SELECT b.* FROM finance.wallet_balances(p_student) b),
    s AS (SELECT b.* FROM finance.wallet_balances_session(p_student, p_session) b),
    c AS (
        SELECT g.source_code, g.source_name, g.nature, g.available, g.held, greatest(g.available - g.held, 0) AS free,
               -- a loan or a grant pays only its own session: what of it was credited for the session asked (and is still held over all)
               CASE WHEN g.nature IN ('LOAN', 'GRANT') THEN least(greatest(g.available - g.held, 0), coalesce(greatest(s.available - s.held, 0), 0)) END AS own_session,
               -- overpaid school fees, for any session but the current one: less what a decision above the excess keeps back for it (V781 G1)
               CASE WHEN g.source_code = 'OVERPAID' AND p_session IS DISTINCT FROM x.cur THEN finance.overpaid_refundable(p_student) END AS not_kept,
               CASE WHEN g.source_code = 'LEGACY_OUTSTANDING' THEN least(x.in_corr, greatest(g.available - g.held, 0)) ELSE 0 END AS corr,
               (p_sources IS NOT NULL AND NOT (g.source_code = ANY (p_sources))) AS left_out,
               -- money of unknown origin pays only the current session (or a later one), never a past one
               (g.nature NOT IN ('SELF', 'LOAN', 'GRANT') AND coalesce(p_session < x.cur_or_last, true)) AS unknown_past,
               row_number() OVER (ORDER BY coalesce(array_position(x.apply_order, g.nature), 9), (g.source_code = 'NELFUND') DESC,
                                           CASE g.source_code WHEN 'LEGACY_OUTSTANDING' THEN 1 WHEN 'OVERPAID' THEN 2 WHEN 'LEGACY_WALLET' THEN 3 WHEN 'SELF' THEN 4 ELSE 5 END,
                                           g.source_code)::int AS ord
          FROM g CROSS JOIN ctx x LEFT JOIN s ON s.source_code = g.source_code),
    f AS (
        SELECT c.*, CASE WHEN c.left_out OR c.unknown_past THEN 0
                         WHEN c.own_session IS NOT NULL THEN c.own_session
                         WHEN c.not_kept IS NOT NULL THEN least(c.not_kept, c.free)
                         ELSE greatest(c.free - c.corr, 0) END AS fig
          FROM c),
    -- never more in all than the wallet holds less what refunds awaiting the Bursary hold (a wallet owing gives nothing); for any session but the
    -- current one, less the overpaid money kept back for the current session too, whichever source would otherwise take it (the owner's Q-F)
    capped AS (
        SELECT f.*, least(f.fig, greatest(x.cap - coalesce((SELECT sum(greatest(c2.free - c2.not_kept, 0)) FROM c c2 WHERE c2.not_kept IS NOT NULL), 0)
                                          - coalesce(sum(f.fig) OVER (ORDER BY f.ord ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0), 0)) AS use
          FROM f CROSS JOIN ctx x)
    SELECT k.source_code, k.source_name, k.nature, k.available, k.use,
           CASE WHEN k.use >= k.available THEN NULL
                WHEN k.left_out THEN 'NOT_AUTOMATIC'
                WHEN k.unknown_past THEN 'UNKNOWN_ORIGIN'
                WHEN k.own_session IS NOT NULL AND k.own_session < k.free THEN 'ANOTHER_SESSION'
                WHEN k.not_kept IS NOT NULL AND k.not_kept < k.free THEN 'KEPT_FOR_CURRENT_SESSION'
                WHEN k.corr > 0 THEN 'UNDER_CORRECTION'
                WHEN k.held > 0 AND k.free < k.available THEN 'REFUND_PENDING'
                WHEN k.use < k.fig THEN 'WALLET_OWES' END,
           k.ord
      FROM capped k
     ORDER BY k.ord
$fn$;
COMMENT ON FUNCTION finance.wallet_usable_of(uuid, text, text[]) IS
'V795: which wallet money may pay the school fees of a session, source by source, in the order it is applied (ord: the policy''s natures, the Fund first among loans, then the old portal''s outstanding fees payments, overpaid school fees, the old e-wallet, a top-up): the student''s own money for any session (overpaid school fees less what a decision above the excess keeps back for the current session, for any other session — and that kept money is reserved against the whole wallet, so no other source spends it); a loan or a grant only what was credited for that session; money of unknown origin only the current session (or, between sessions, the last one) or a later one; the old portal''s outstanding fees money not while a swap or an archive of its credited payment is open; never what a refund awaiting the Bursary holds; never more in all than the wallet holds. p_sources, when given, limits it to those sources (the automatic use). why_not says why a source gives less than it holds: NOT_AUTOMATIC, UNKNOWN_ORIGIN, ANOTHER_SESSION, KEPT_FOR_CURRENT_SESSION, UNDER_CORRECTION, REFUND_PENDING, WALLET_OWES.';

CREATE FUNCTION finance.wallet_usable(p_student uuid, p_session text)
 RETURNS TABLE(source_code text, source_name text, nature text, available numeric, usable numeric, why_not text, ord integer)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT u.* FROM finance.wallet_usable_of(p_student, p_session, NULL::text[]) u
$fn$;
COMMENT ON FUNCTION finance.wallet_usable(uuid, text) IS
'V795: which wallet money may pay the school fees of a session, source by source (finance.wallet_usable_of over every source). Read by finance.apply_wallet (the current session), finance.apply_wallet_outstanding (a past one), the wallet page and the outstanding fees card.';

CREATE FUNCTION finance.wallet_usable_by_session(p_student uuid, p_sessions text[])
 RETURNS TABLE(session text, usable numeric)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT x.s, coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable(p_student, x.s) u), 0)
      FROM unnest(p_sessions) WITH ORDINALITY x(s, n)
     ORDER BY x.n
$fn$;
COMMENT ON FUNCTION finance.wallet_usable_by_session(uuid, text[]) IS
'V795: what the wallet may pay of each session named, in naira (the outstanding fees card''s "Use my wallet"). Each figure stands alone: own money counted for one session is the same money counted for the next.';

-- ── 3 · what is owed for past sessions, and what stops the wallet paying it ──
-- one session of the historical account, read without JIT whoever calls it (the gateway's confirmation and the current session's Apply run with
-- JIT on; on a database never analysed the account's statement is planned above jit_above_cost, CI's PostgreSQL 17 would compile it)
CREATE FUNCTION finance.historical_session_owed(p_student uuid, p_session text)
 RETURNS TABLE(periods integer, owed numeric, pending boolean, credit numeric)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT count(*)::int, coalesce(sum(x.outstanding) FILTER (WHERE x.outstanding > 0), 0),
           coalesce(bool_or(x.pending_id IS NOT NULL OR x.status IN ('REQUIRES_REVIEW', 'PENDING_APPROVAL')), false),
           coalesce(sum(x.credit) FILTER (WHERE x.credit > 0), 0)
      FROM finance.historical_account(p_student) x WHERE x.session = p_session
$fn$;
COMMENT ON FUNCTION finance.historical_session_owed(uuid, text) IS
'V795: one session of the student''s historical account: how many periods it has there (none: the session is not on the account), what is owed (periods with an outstanding balance), whether a period requires review or has an assessment pending, and the credit (paid above what was assessed). Without JIT, whoever calls it.';

CREATE FUNCTION finance.wallet_past_owed(p_student uuid, p_before text)
 RETURNS TABLE(owed numeric, sessions text[])
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT coalesce(sum(x.outstanding), 0), coalesce(array_agg(DISTINCT x.session ORDER BY x.session), '{}'::text[])
      FROM finance.historical_account(p_student) x
     WHERE x.outstanding > 0 AND (p_before IS NULL OR x.session < p_before)
$fn$;
COMMENT ON FUNCTION finance.wallet_past_owed(uuid, text) IS
'V795: what the student''s historical account owes for the sessions before p_before (every session on it when NULL), and those sessions, oldest first. The wallet refund''s arrears test (finance.withdrawal_eligibility, the whole account) and the automatic use''s sessions.';

-- the owner's Q7 as given: the student's own money is refunded once the student's CURRENT session is paid (and nothing is owed on the account)
CREATE FUNCTION finance.wallet_current_cleared(p_student uuid, p_session text)
 RETURNS boolean LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT CASE WHEN c.cur IS NULL OR p_session IS NOT DISTINCT FROM c.cur THEN true
                -- a graduate's (or a departed student's) current session is not charged at today's level: the historical account says what is owed
                WHEN NOT EXISTS (SELECT 1 FROM people.student s WHERE s.id = p_student AND s.status IN ('ACTIVE', 'PROBATION')) THEN true
                ELSE coalesce((SELECT p.paid_in_full FROM finance.position(p_student, c.cur) p), true) END
      FROM (SELECT people.student_current_session(p_student) AS cur) c
$fn$;
COMMENT ON FUNCTION finance.wallet_current_cleared(uuid, text) IS
'V795: whether a refund of the student''s own wallet money asked on p_session''s page may go ahead as far as the current session goes: always on the current session''s own page (its own test is the page''s), and from another session''s page only while the current session of a studying student (ACTIVE or PROBATION) is paid in full — the wallet pays it first. A graduate''s debts, the award session''s among them, are the historical account''s.';

-- whether the automatic use reaches the student at all (the owner's Q-C): the Bursar's switch on, a record of the historical summary's
-- population (studying, on probation, graduated or an approved graduand), neither merged nor deceased
CREATE FUNCTION finance.wallet_past_auto_reach(p_student uuid)
 RETURNS boolean LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT coalesce((SELECT ws.apply_past_auto FROM finance.wallet_setting ws WHERE ws.one), false)
       AND EXISTS (SELECT 1 FROM people.student s
                    WHERE s.id = p_student AND s.duplicate_of IS NULL AND s.status IS DISTINCT FROM 'DECEASED'
                      AND finance.historical_population(s.status, s.id, s.entry_session))
$fn$;
COMMENT ON FUNCTION finance.wallet_past_auto_reach(uuid) IS
'V795: whether the portal''s automatic use of wallet money on past fees reaches this student (the owner''s Q-C of 1 December 2026): the Bursar''s switch on and a record the historical summary keeps (studying, on probation, graduated, an approved graduand), not merged, not deceased. A deferred, suspended or departed student''s money is applied by their own press or the Bursary''s door. One cheap read: the pages'' autoReach.';

-- a payment of the session on its way, for a past session and the current one alike: what the gateway sweep still asks about, what the
-- hanging desk has not yet called abandoned, a bank-branch claim standing, a PAYDirect notification not settled
CREATE FUNCTION finance.wallet_payment_on_its_way(p_student uuid, p_session text)
 RETURNS boolean LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT EXISTS (
        SELECT 1 FROM finance.payment_reference r
         WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'School fees%'
           AND r.confirmed_at IS NULL AND r.archived_at IS NULL
           AND (EXISTS (
                    -- the reference's latest gateway attempt
                    SELECT 1 FROM (SELECT g.gateway, g.opened_at, g.checks FROM finance.gateway_attempt g
                                    WHERE g.reference = r.reference ORDER BY g.opened_at DESC LIMIT 1) g
                     WHERE -- opened within the hanging desk's abandon hours (an hour at the least): it may still be paid
                           g.opened_at > now() - greatest(interval '60 minutes',
                                                          make_interval(hours => coalesce((SELECT h.abandon_hours FROM finance.hanging_setting h WHERE h.id), 24)))
                           -- or the sweep still asks the gateway about it (three days, twelve checks, not PAYDirect) and the gateway has not said
                           -- it was not paid, nor was the payer told with nothing validated since (finance.abandoned_checkouts' NOT_PAID and
                           -- TOLD_NO_ANSWER, read for this one reference)
                        OR (g.opened_at > now() - interval '3 days' AND g.checks < 12 AND g.gateway <> 'paydirect'
                            AND coalesce((SELECT v.outcome FROM finance.gateway_event v
                                           WHERE v.reference = r.reference AND v.source IN ('SWEEP', 'VERIFY')
                                             AND coalesce(v.last_at, v.received_at) >= g.opened_at
                                           ORDER BY coalesce(v.last_at, v.received_at) DESC LIMIT 1), '-') <> 'NOT_SUCCESSFUL'
                            AND NOT EXISTS (SELECT 1 FROM finance.payer_told t
                                             WHERE t.reference = r.reference AND t.case_code = 'HANGING'
                                               AND t.told_at <= now() - make_interval(hours => coalesce((SELECT h.abandon_hours FROM finance.hanging_setting h WHERE h.id), 24))
                                               AND NOT EXISTS (SELECT 1 FROM finance.gateway_event v
                                                                WHERE v.reference = r.reference AND v.source = 'VALIDATE' AND v.outcome = 'VALID'
                                                                  AND coalesce(v.last_at, v.received_at) > t.told_at))))
                OR EXISTS (SELECT 1 FROM finance.paydirect_claim pc WHERE pc.reference = r.reference AND pc.not_found_at IS NULL)
                OR EXISTS (SELECT 1 FROM finance.paydirect_inbox i WHERE i.reference = r.reference AND i.state <> 'SETTLED' AND NOT i.is_reversal)))
$fn$;
COMMENT ON FUNCTION finance.wallet_payment_on_its_way(uuid, text) IS
'V795: whether a payment of a session''s school fees is on its way, so the wallet waits for it (the past door, the automatic use and the current session''s Apply): an unconfirmed school-fee reference of the student and session whose latest gateway attempt was opened within the hanging desk''s abandon hours (an hour at the least), or that the gateway sweep still asks about (three days, twelve checks, not PAYDirect) unless the gateway answered not paid or the payer was told with nothing validated since; a bank-branch claim not marked not found; a PAYDirect notification not settled.';

CREATE FUNCTION finance.wallet_past_hold(p_student uuid, p_session text)
 RETURNS text LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT CASE
        -- under review: evidence open, a school-fee payment archived and not settled, an assessment or a waiver not decided
        WHEN EXISTS (SELECT 1 FROM finance.historical_payment_evidence e
                      WHERE e.student_id = p_student AND e.session = p_session AND e.state IN ('SUBMITTED', 'MORE_INFORMATION_REQUIRED'))
          OR EXISTS (SELECT 1 FROM finance.payment_archive a
                      WHERE a.student_id = p_student AND a.session = p_session AND a.settled_at IS NULL AND a.purpose LIKE 'School fees%')
          OR EXISTS (SELECT 1 FROM finance.historical_assessment h
                      WHERE h.student_id = p_student AND h.session = p_session AND h.state IN ('DRAFT', 'PENDING_BURSAR_APPROVAL', 'RETURNED_FOR_CORRECTION'))
          OR EXISTS (SELECT 1 FROM finance.historical_waiver w
                      WHERE w.student_id = p_student AND w.session = p_session AND w.state = 'PENDING_BURSAR_APPROVAL')
          -- a correction of a payment of the session open (V781's own reading of one): a reallocation from or to the session awaiting approval
          -- or returned, a swap of a school-fee payment of the session from or to the student awaiting the Bursar
          OR EXISTS (SELECT 1 FROM finance.payment_reallocation q
                      WHERE q.student_id = p_student AND q.status IN ('PENDING_APPROVAL', 'RETURNED') AND (q.from_session = p_session OR q.to_session = p_session))
          OR EXISTS (SELECT 1 FROM finance.payment_swap w
                      WHERE w.status = 'PENDING_APPROVAL' AND w.session = p_session AND w.purpose LIKE 'School fees%'
                        AND (w.from_student = p_student OR w.to_student = p_student))
          -- evidence verified against a payment that does not yet count for the session: the correction it calls for (V683) is still to come
          OR EXISTS (SELECT 1 FROM finance.historical_payment_evidence e
                      WHERE e.student_id = p_student AND e.session = p_session AND e.state = 'VERIFIED'
                        AND (finance.historical_evidence_payment_state(e.payment_id, e.student_id, e.session) IN ('NOT_SCHOOL_FEES', 'OTHER_STUDENT', 'OTHER_SESSION', 'NOT_CONFIRMED')
                             OR (finance.historical_evidence_payment_state(e.payment_id, e.student_id, e.session) = 'ARCHIVED'
                                 AND EXISTS (SELECT 1 FROM finance.payment_archive a WHERE a.payment_id = e.payment_id AND a.settled_at IS NULL))))
          -- the old portal's school-fee records of the session reset to be loaded again, and one of the student's not back yet
          OR EXISTS (SELECT 1 FROM finance.legacy_reload_pending m
                      WHERE m.session = p_session AND m.cleared_at IS NULL
                        AND EXISTS (SELECT 1 FROM finance.legacy_payment_reset l
                                     WHERE l.student_id = p_student AND l.session = p_session AND l.purpose LIKE 'School fees%'
                                       AND NOT EXISTS (SELECT 1 FROM finance.payment_reference x WHERE x.reference = l.reference)))
          -- an old-portal OUTSTANDING FEES payment of the session still with the Bursary's desk (waiting, returned or verified, not yet credited)
          OR EXISTS (SELECT 1 FROM finance.payment_reference r LEFT JOIN finance.legacy_outstanding_payment lo ON lo.payment_id = r.id
                      WHERE r.student_id = p_student AND r.session = p_session AND r.channel = 'Legacy' AND r.purpose ~* '^outstanding'
                        AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL AND coalesce(lo.status, 'WAITING') IN ('WAITING', 'RETURNED', 'VERIFIED'))
          -- a payment received after the wallet had paid the session, held for the Bursary
          OR EXISTS (SELECT 1 FROM finance.wallet_retired_payment t WHERE t.student_id = p_student AND t.session = p_session AND t.settled_at IS NULL)
        THEN 'UNDER_REVIEW'
        WHEN finance.wallet_payment_on_its_way(p_student, p_session) THEN 'PAYMENT_IN_PROGRESS' END
$fn$;
COMMENT ON FUNCTION finance.wallet_past_hold(uuid, text) IS
'V795: why the wallet may not pay a past session now, beside what the historical account itself says (a period requiring review or an assessment pending): UNDER_REVIEW — payment evidence open, a school-fee payment archived and not settled, an assessment or a waiver not decided, a reallocation or a swap of a payment of the session open, evidence verified against a payment that does not yet count, the old portal''s records of the session being reloaded (finance.legacy_reload_pending) with one of the student''s not back, an old-portal OUTSTANDING FEES payment of the session still with the Bursary''s desk, a payment received twice held for the Bursary (finance.wallet_retired_payment) — or PAYMENT_IN_PROGRESS (finance.wallet_payment_on_its_way); NULL when neither.';

CREATE FUNCTION finance.wallet_past_payable(p_student uuid, p_session text DEFAULT NULL)
 RETURNS TABLE(session text, owed numeric, usable numeric, payable boolean, bursary_payable boolean, block text, periods integer)
 LANGUAGE plpgsql STABLE SET jit = off AS $fn$
#variable_conflict use_column
DECLARE v_closed boolean; v_online boolean;
BEGIN
    SELECT (s.duplicate_of IS NOT NULL OR s.status = 'DECEASED') INTO v_closed FROM people.student s WHERE s.id = p_student;
    IF NOT FOUND THEN RETURN; END IF;
    v_online := coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false);
    RETURN QUERY
    WITH acc AS MATERIALIZED (SELECT x.session, x.outstanding, x.pending_id, x.status FROM finance.historical_account(p_student) x),
    owe AS (SELECT a.session, coalesce(sum(a.outstanding) FILTER (WHERE a.outstanding > 0), 0) AS owed,
                   bool_or(a.pending_id IS NOT NULL OR a.status IN ('REQUIRES_REVIEW', 'PENDING_APPROVAL')) AS pend, count(*)::int AS periods
              FROM acc a GROUP BY a.session),
    -- what the wallet may pay and what holds it, read once a session (never inlined into the rows below: each would read them again)
    r AS MATERIALIZED (
          SELECT o.session, o.owed, o.pend, o.periods,
                 least(o.owed, coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable(p_student, o.session) u), 0)) AS usable,
                 finance.wallet_past_hold(p_student, o.session) AS hold
            FROM owe o WHERE o.owed > 0),
    b AS (SELECT r.*, CASE WHEN v_closed THEN 'CLOSED'
                           WHEN r.pend OR r.hold = 'UNDER_REVIEW' THEN 'UNDER_REVIEW'
                           WHEN r.hold = 'PAYMENT_IN_PROGRESS' THEN 'PAYMENT_IN_PROGRESS'
                           WHEN NOT v_online THEN 'ONLINE_OFF' END AS block
            FROM r),
    rows_ AS (
        SELECT b.session AS s, b.owed AS o, b.usable AS u, b.block IS NULL AND b.usable >= 0.01 AS p,
               (b.block IS NULL OR b.block = 'ONLINE_OFF') AND b.usable >= 0.01 AS bp, b.block AS bl, b.periods AS n
          FROM b
        UNION ALL   -- the page's session, on the account with nothing owed there: shown so the page knows it is on the account (one read)
        SELECT o.session, 0::numeric, 0::numeric, false, false, NULL::text, o.periods
          FROM owe o WHERE p_session IS NOT NULL AND o.session = p_session AND NOT (o.owed > 0))
    SELECT x.s, x.o, x.u, x.p, x.bp, x.bl, x.n FROM rows_ x ORDER BY x.s;
END $fn$;
COMMENT ON FUNCTION finance.wallet_past_payable(uuid, text) IS
'V795: the past sessions the historical account owes, oldest first, with what the wallet may pay of each (usable, never above what is owed) and whether it may now: block CLOSED (a deceased or merged record), UNDER_REVIEW (finance.wallet_past_hold, or a period of the session requiring review or an assessment pending), PAYMENT_IN_PROGRESS, ONLINE_OFF (the Bursar''s switch: historical fees settled with the Bursary — the student and the automatic use stop, the Bursary''s door does not); payable for the student, bursary_payable for the Bursary''s door; periods, the session''s periods on the account. Given the page''s session (p_session), its row is there whenever it is on the account, owed or not (periods > 0): the page reads whether its session is paid through the historical account from this one read. One historical account read, the wallet''s money and the holds read once a session: called on a page open, never a row of a list.';

-- ── 4 · the refund's arrears test reads the historical account; the old portal's money refundable from any session's page ──
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.withdrawal_eligibility(uuid,text)'::regprocedure);
    a := $a$CREATE OR REPLACE FUNCTION finance.withdrawal_eligibility(p_student uuid, p_session text)$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (its head)');
    d := replace(d, a, $a$CREATE OR REPLACE FUNCTION finance.withdrawal_eligibility_with(p_student uuid, p_session text, p_past_owed numeric, p_past_sessions text[])$a$);
    a := ' STABLE' || chr(10) || 'AS $function$';
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (its settings)');
    d := replace(d, a, ' STABLE' || chr(10) || ' SET jit TO ''off''' || chr(10) || 'AS $function$');
    a := $a$        v_total numeric; v_wallet numeric;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (its declarations)');
    d := replace(d, a, a || $a$ v_arrears boolean := p_past_owed IS NULL OR p_past_owed >= 1;   -- V795: what the historical account owes (NULL: not known)
        v_cur_ok boolean;$a$);
    a := pg_temp.v795_lf($a$        v_self := v_self
            - coalesce((SELECT greatest(b.available - b.held, 0) FROM finance.wallet_balances_session(p_student, p_session) b WHERE b.source_code = 'OVERPAID'), 0)
            + finance.overpaid_refundable(p_student);$a$);
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (the overpaid money)');
    d := replace(d, a, pg_temp.v795_lf($a$        -- V795: the old portal's outstanding fees payments and e-wallet balance are refundable from whichever session is asked too, over every
        -- session; another source of the student's own money of the session asked never above what it still holds over every session (wallet
        -- money of one session may have paid another's fees)
        v_self := v_self
            - coalesce((SELECT sum(greatest(b.available - b.held, 0)) FROM finance.wallet_balances_session(p_student, p_session) b
                         WHERE b.nature = 'SELF' AND b.source_code IN ('OVERPAID', 'LEGACY_OUTSTANDING', 'LEGACY_WALLET')), 0)
            - coalesce((SELECT sum(greatest(greatest(b.available - b.held, 0) - greatest(coalesce(g.available - g.held, 0), 0), 0))
                          FROM finance.wallet_balances_session(p_student, p_session) b LEFT JOIN finance.wallet_balances(p_student) g ON g.source_code = b.source_code
                         WHERE b.nature = 'SELF' AND b.source_code NOT IN ('OVERPAID', 'LEGACY_OUTSTANDING', 'LEGACY_WALLET')), 0)
            + finance.overpaid_refundable(p_student)
            + coalesce((SELECT sum(greatest(g.available - g.held, 0)) FROM finance.wallet_balances(p_student) g
                         WHERE g.nature = 'SELF' AND g.source_code IN ('LEGACY_OUTSTANDING', 'LEGACY_WALLET')), 0);$a$));
    a := $a$    -- the Fund's money arrived after the session's fees were settled by other means: nothing of it was applied$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (the Fund after settlement)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: the student's own money (every session's) is refundable from another session's page only while the student's current session is
    -- paid in full: the wallet pays it first (the owner's Q7); the Fund's money and a grant keep the page session's own test
    v_cur_ok := finance.wallet_current_cleared(p_student, p_session);
    IF NOT v_cur_ok THEN v_self := 0; END IF;
$a$) || a);
    a := $a$    IF NOT pos.paid_in_full OR pos.has_arrears THEN v_nel := 0; v_self := 0; END IF;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (nothing refundable)');
    d := replace(d, a, $a$    IF NOT pos.paid_in_full OR v_arrears THEN v_nel := 0; v_self := 0; END IF;   -- V795: arrears are the historical account's$a$);
    -- V795 (the owner's Q-F): never more than the wallet holds less the overpaid money kept back for the current session's fees
    a := pg_temp.v795_lf($a$    v_wallet := finance.wallet_balance(p_student);
    IF v_nel + v_self > greatest(v_wallet, 0) THEN
        v_nel := least(v_nel, greatest(v_wallet, 0));
        v_self := least(v_self, greatest(v_wallet, 0) - v_nel);
    END IF;$a$);
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (the wallet''s cap)');
    d := replace(d, a, pg_temp.v795_lf($a$    v_wallet := finance.wallet_balance(p_student);
    IF v_nel + v_self > greatest(v_wallet - finance.overpaid_kept_back(p_student), 0) THEN   -- V795: less what is kept back for the current session
        v_nel := least(v_nel, greatest(v_wallet - finance.overpaid_kept_back(p_student), 0));
        v_self := least(v_self, greatest(v_wallet - finance.overpaid_kept_back(p_student), 0) - v_nel);
    END IF;$a$));
    a := $a$        (pos.paid_in_full AND NOT pos.has_arrears AND v_total > 0 AND NOT v_pending),$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (eligible)');
    d := replace(d, a, $a$        (pos.paid_in_full AND NOT v_arrears AND v_total > 0 AND NOT v_pending),$a$);
    a := $a$        v_total, pos.paid_in_full, pos.has_arrears, v_pending,$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (arrears)');
    d := replace(d, a, $a$        v_total, pos.paid_in_full, v_arrears, v_pending,$a$);
    a := $a$             WHEN pos.has_arrears THEN 'There are fees owed from a previous session.'$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_eligibility (the reason)');
    d := replace(d, a, pg_temp.v795_lf($a$             WHEN p_past_owed IS NULL THEN 'What is owed for earlier sessions is being worked out again; nothing is refunded until it is known.'
             WHEN v_arrears THEN 'NGN ' || to_char(p_past_owed, 'FM999,999,999,990.00') || ' is owed for '
                                 || CASE WHEN coalesce(cardinality(p_past_sessions), 0) = 0 THEN 'earlier sessions'
                                         WHEN cardinality(p_past_sessions) = 1 THEN p_past_sessions[1]
                                         ELSE p_past_sessions[cardinality(p_past_sessions)] || ' and earlier sessions' END
                                 || '; nothing is refunded until it is paid (by the wallet where your own money may pay it, otherwise on your Fees page).'
             WHEN NOT v_cur_ok AND v_nel + v_self <= 0 THEN 'The ' || people.student_current_session(p_student) || ' fees are not yet cleared in full; the wallet pays them first.'$a$));
    IF position('has_arrears' IN d) > 0 THEN RAISE EXCEPTION 'V795: finance.withdrawal_eligibility still reads position.has_arrears'; END IF;
    EXECUTE d;
END $v795$;
COMMENT ON FUNCTION finance.withdrawal_eligibility_with(uuid, text, numeric, text[]) IS
'V327 …, V714, V781, V795: what a student may have refunded for a session, given what the student''s historical account owes (p_past_owed, every session on it whatever the page; NULL when it is being worked out again — nothing is refunded; and the sessions owed, oldest first, to name them): nothing until the session is paid in full and nothing is owed on the account — the wallet pays the debts first; the student''s own money of the old portal (outstanding fees payments, the e-wallet) and overpaid school fees over every session, another source of their own money of the session never above what it still holds over every session, and from a page that is not the student''s current session only while that session is paid in full (finance.wallet_current_cleared); never more than the wallet holds in all less the overpaid money kept back for the current session''s fees. finance.withdrawal_eligibility reads the account live; a list (finance.nelfund_student_rows) passes the historical summary.';

CREATE OR REPLACE FUNCTION finance.withdrawal_eligibility(p_student uuid, p_session text)
 RETURNS TABLE(eligible boolean, balance numeric, cleared boolean, arrears boolean, pending boolean, reason text, nelfund_refundable numeric, self_refundable numeric, grant_held numeric, nelfund_after_settlement boolean, refund_natures text[])
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT w.* FROM finance.wallet_past_owed(p_student, NULL) o   -- V795 (review): the whole account, whatever the page
     CROSS JOIN LATERAL finance.withdrawal_eligibility_with(p_student, p_session, o.owed, o.sessions) w
$fn$;
COMMENT ON FUNCTION finance.withdrawal_eligibility(uuid, text) IS
'V327 …, V714, V781, V795: what a student may have refunded for a session (finance.withdrawal_eligibility_with), the arrears read live from the student''s whole historical account (finance.wallet_past_owed), whichever session''s page asks — never position.has_arrears, which priced past sessions at today''s level. One student.';

DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.withdrawal_sources(uuid,text)'::regprocedure);
    a := $a$CREATE OR REPLACE FUNCTION finance.withdrawal_sources(p_student uuid, p_session text)$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_sources (its head)');
    d := replace(d, a, $a$CREATE OR REPLACE FUNCTION finance.withdrawal_sources_with(p_student uuid, p_session text, p_past_owed numeric, p_past_sessions text[])$a$);
    a := $a$    WITH e AS (SELECT x.* FROM finance.withdrawal_eligibility(p_student, p_session) x WHERE x.cleared AND NOT x.arrears),$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_sources (the eligibility)');
    d := replace(d, a, $a$    WITH e AS (SELECT x.* FROM finance.withdrawal_eligibility_with(p_student, p_session, p_past_owed, p_past_sessions) x WHERE x.cleared AND NOT x.arrears),$a$);
    a := $a$        SELECT b.source_code, b.source_name, b.nature, greatest(b.available - b.held, 0), CASE WHEN b.source_code = 'SELF' THEN 0 ELSE 1 END, e.self_refundable$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_sources (own money of the session)');
    d := replace(d, a, $a$        SELECT b.source_code, b.source_name, b.nature,
               least(greatest(b.available - b.held, 0), coalesce((SELECT greatest(g.available - g.held, 0) FROM finance.wallet_balances(p_student) g WHERE g.source_code = b.source_code), 0)),   -- V795
               CASE WHEN b.source_code = 'SELF' THEN 0 ELSE 1 END, e.self_refundable$a$);
    a := $a$          FROM sess b CROSS JOIN e WHERE b.nature = 'SELF' AND b.source_code <> 'OVERPAID' AND 'SELF' = ANY (e.refund_natures)$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_sources (own money of the session, its sources)');
    d := replace(d, a, $a$          FROM sess b CROSS JOIN e WHERE b.nature = 'SELF' AND b.source_code NOT IN ('OVERPAID', 'LEGACY_OUTSTANDING', 'LEGACY_WALLET') AND 'SELF' = ANY (e.refund_natures)$a$);
    a := $a$          FROM finance.wallet_balances(p_student) b CROSS JOIN e WHERE b.source_code = 'OVERPAID' AND b.nature = 'SELF' AND 'SELF' = ANY (e.refund_natures)),$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.withdrawal_sources (overpaid money)');
    d := replace(d, a, pg_temp.v795_lf($a$          FROM finance.wallet_balances(p_student) b CROSS JOIN e WHERE b.source_code = 'OVERPAID' AND b.nature = 'SELF' AND 'SELF' = ANY (e.refund_natures)
        UNION ALL   -- V795: the old portal's outstanding fees payments and e-wallet balance, over every session
        SELECT b.source_code, b.source_name, b.nature, greatest(b.available - b.held, 0), 1, e.self_refundable
          FROM finance.wallet_balances(p_student) b CROSS JOIN e WHERE b.source_code IN ('LEGACY_OUTSTANDING', 'LEGACY_WALLET') AND b.nature = 'SELF' AND 'SELF' = ANY (e.refund_natures)),$a$));
    EXECUTE d;
END $v795$;
COMMENT ON FUNCTION finance.withdrawal_sources_with(uuid, text, numeric, text[]) IS
'V781, V795: what each source of a wallet may give back as a refund now, given what the historical account owes before the session (finance.withdrawal_eligibility_with) — empty unless the session''s fees are cleared with nothing owed before it; the loan sources of the session''s view capped in all at what the eligibility reads for them; the student''s own money (a top-up first, never above what it holds over every session; overpaid school fees, the old portal''s outstanding fees payments and e-wallet over every session) capped in all at what it reads for that; only sources above zero.';

CREATE OR REPLACE FUNCTION finance.withdrawal_sources(p_student uuid, p_session text)
 RETURNS TABLE(source_code text, source_name text, nature text, refundable numeric)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    SELECT w.* FROM finance.wallet_past_owed(p_student, NULL) o   -- V795 (review): the whole account, whatever the page
     CROSS JOIN LATERAL finance.withdrawal_sources_with(p_student, p_session, o.owed, o.sessions) w
$fn$;
COMMENT ON FUNCTION finance.withdrawal_sources(uuid, text) IS
'V781, V795: what each source of a wallet may give back as a refund now (finance.withdrawal_sources_with), the arrears read live from the student''s whole historical account. A refund of a source never exceeds its figure here.';

-- the NELFUND desk's list reads the kept historical summary, never a historical account a row (the 27 November 2026 outage pattern); a summary
-- being worked out again reads as not known (nothing refundable), never as nothing owed
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.nelfund_student_rows(text,text,text)'::regprocedure);
    a := ' STABLE' || chr(10) || 'AS $function$';
    PERFORM pg_temp.v795_once(d, a, 'finance.nelfund_student_rows (its settings)');
    d := replace(d, a, ' STABLE' || chr(10) || ' SET jit TO ''off''' || chr(10) || 'AS $function$');   -- a list over the funded population: never JIT
    a := $a$          CROSS JOIN LATERAL finance.withdrawal_eligibility(s.id, p_session) w$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.nelfund_student_rows (the eligibility)');
    d := replace(d, a, pg_temp.v795_lf($a$          LEFT JOIN finance.historical_summary hs ON hs.student_id = s.id   -- V795: what the historical account owes, as last worked out
          CROSS JOIN LATERAL finance.withdrawal_eligibility_with(s.id, p_session,
                                CASE WHEN EXISTS (SELECT 1 FROM finance.historical_stale hx WHERE hx.student_id = s.id) THEN NULL   -- being worked out again
                                     ELSE coalesce(hs.outstanding, 0) END, NULL::text[]) w$a$));
    EXECUTE d;
END $v795$;

-- a refund is asked on a session of the calendar up to the student's current one; the approval re-reads the current session's test
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.request_withdrawal(uuid,text,numeric,text,text,text,text)'::regprocedure);
    a := $a$    PERFORM pg_advisory_xact_lock(hashtext('wallet:' || p_student::text));$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.request_withdrawal (the wallet lock)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: a refund is asked on a session of the calendar (a made-up page reads nothing owed for it); a later page than the student's current
    -- one refunds no own money while the current session is unpaid (finance.wallet_current_cleared, in the eligibility)
    IF p_session IS NULL OR NOT EXISTS (SELECT 1 FROM policy.academic_session x WHERE x.name = p_session) THEN
        RAISE EXCEPTION 'WALLET_REFUND_SESSION: % is not a session of the calendar; a refund is asked on one', coalesce(p_session, 'no session')
            USING ERRCODE = '23514';
    END IF;
$a$) || a);
    EXECUTE d;

    d := pg_get_functiondef('finance.approve_withdrawal(uuid)'::regprocedure);
    a := $a$    SELECT * INTO elig FROM finance.withdrawal_eligibility(r.student_id, r.session);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.approve_withdrawal (the eligibility)');
    d := replace(d, a, a || pg_temp.v795_lf($a$
    -- V795: the student's own money is not refunded from another session's page while the student's current session is not paid in full (the
    -- request's own hold is counted back below, so the source's figure alone would let it through)
    IF (SELECT fs.nature FROM finance.funding_source fs WHERE fs.code = r.source_code) = 'SELF' AND NOT finance.wallet_current_cleared(r.student_id, r.session) THEN
        RAISE EXCEPTION 'WALLET_REFUND_NOT_AVAILABLE: The % fees are not yet cleared in full; the wallet pays them first.', people.student_current_session(r.student_id)
            USING ERRCODE = '23514';
    END IF;$a$));
    EXECUTE d;
END $v795$;

-- ── 5 · a payment credited to the wallet is the wallet's money, not a payment awaiting review on the historical desk ──
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.historical_review(uuid[])'::regprocedure);
    a := $a$              AND r.purpose NOT LIKE 'School fees%' AND r.purpose ~* '(outstanding|tuition|school|jamb|utme)'$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.historical_review (the other payments)');
    d := replace(d, a, a || chr(10) || $a$              AND NOT EXISTS (SELECT 1 FROM finance.legacy_outstanding_payment lo WHERE lo.payment_id = r.id AND lo.status = 'CREDITED')   -- V795: the wallet's money$a$);
    EXECUTE d;
END $v795$;

-- ── 6 · a historical payment is worded from the historical account, never from today's level ──
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.confirm_payment(text,text,text)'::regprocedure);
    a := $a$DECLARE r finance.payment_reference; v_no text; reach record; pos record; v_trn text;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.confirm_payment (its declarations)');
    d := replace(d, a, a || ' v_hist numeric; v_twice numeric;');
    a := $a$    SELECT * INTO pos FROM finance.position(r.student_id, r.session);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.confirm_payment (the position)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: a past session paid on its historical account is worded from that account (the level the student had then, its assessments and
    -- waivers), never from today's position
    IF r.purpose LIKE 'School fees % (historical)' THEN
        SELECT h.owed INTO v_hist FROM finance.historical_session_owed(r.student_id, r.session) h;
        SELECT * INTO pos FROM finance.position(r.student_id, r.session) WHERE false;
    ELSE
        SELECT * INTO pos FROM finance.position(r.student_id, r.session);
    END IF;
    -- V795 (review): a school-fee payment of a session the wallet paid after this reference was drawn (a reference the wallet retired, or one
    -- that had expired, confirmed late by the gateway or the bank) that leaves the session in credit on the historical account: the money was
    -- received twice. It stands (the money was received) and is held for the Bursary, never left as a second payment nobody looks at: the
    -- wallet stops on the session and the Bursary refunds what was paid twice against this payment (the owner's default of 1 December 2026)
    IF r.purpose LIKE 'School fees%' AND p_channel IS DISTINCT FROM 'NELFUND wallet' AND r.student_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM finance.payment_reference w
                    WHERE w.student_id = r.student_id AND w.session = r.session AND w.channel = 'NELFUND wallet'
                      AND w.purpose = 'School fees ' || r.session || ' (historical)' AND w.confirmed_at IS NOT NULL AND w.archived_at IS NULL
                      AND w.generated_at >= r.generated_at AND w.id <> r.id) THEN
        SELECT h.credit INTO v_twice FROM finance.historical_session_owed(r.student_id, r.session) h;
        IF coalesce(v_twice, 0) >= 1 THEN
            INSERT INTO finance.wallet_retired_payment (payment_id, reference, student_id, session, amount, credit, wallet_references)
            VALUES (r.id, r.reference, r.student_id, r.session, r.amount, v_twice,
                    ARRAY(SELECT w.reference FROM finance.payment_reference w
                           WHERE w.student_id = r.student_id AND w.session = r.session AND w.channel = 'NELFUND wallet'
                             AND w.purpose = 'School fees ' || r.session || ' (historical)' AND w.confirmed_at IS NOT NULL AND w.archived_at IS NULL
                             AND w.generated_at >= r.generated_at AND w.id <> r.id ORDER BY w.generated_at))
            ON CONFLICT (payment_id) DO NOTHING;
        ELSE
            v_twice := NULL;
        END IF;
    END IF;$a$));
    a := $a$                WHEN pos.balance = 0 THEN 'Your charges for ' || r.session || ' are settled in full.'$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.confirm_payment (the words)');
    d := replace(d, a, pg_temp.v795_lf($a$                WHEN coalesce(v_twice, 0) >= 1 THEN
                     'Your wallet had already paid the ' || r.session || ' school fees when this payment arrived; the Bursary refunds the NGN '
                     || to_char(v_twice, 'FM999,999,999,990.00') || ' paid twice.'
                WHEN r.purpose LIKE 'School fees % (historical)' THEN
                     CASE WHEN v_hist < 1 THEN 'Your school fees for ' || r.session || ' are settled in full.'
                          ELSE 'NGN ' || v_hist::text || ' remains for ' || r.session || '.' END
$a$) || a);
    EXECUTE d;
END $v795$;

-- ── 7 · the current session's door: a past session refused, and only the money it may use ──
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.apply_wallet(uuid,text,numeric)'::regprocedure);
    a := $a$    v_bal := finance.wallet_balance(p_student);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.apply_wallet (the balance)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: a past session on the student's historical account is paid there (finance.apply_wallet_outstanding), at the level the student had
    -- then; it is never priced here at today's level
    IF (SELECT h.periods FROM finance.historical_session_owed(p_student, p_session) h) > 0 THEN
        RAISE EXCEPTION 'WALLET_PAST_USE_OUTSTANDING: % is a past session on your historical account; pay it from the fees owed from earlier sessions on the wallet page', p_session
            USING ERRCODE = '23514', HINT = 'The wallet pays a past session''s school fees as the historical account states them, oldest session first.';
    END IF;
    -- V795 (review): the session's receipt counter held before anything is read, as on the past door: a confirmation of one of the session's
    -- references waits for this one (and is read by it when it came first)
    IF p_session IS NOT NULL THEN
        INSERT INTO platform.number_series (kind, scope, session, next_value) VALUES ('RECEIPT', 'UNIVERSITY', p_session, 1)
        ON CONFLICT (kind, scope, session) DO NOTHING;
        PERFORM 1 FROM platform.number_series n WHERE n.kind = 'RECEIPT' AND n.scope = 'UNIVERSITY' AND n.session = p_session FOR UPDATE;
    END IF;
    -- V795 (review): a payment of the session on its way (a card checkout, a bank-branch payment, a bank notification) stops the wallet, as on
    -- the past door: the two would pay the session twice
    IF finance.wallet_payment_on_its_way(p_student, p_session) THEN
        RAISE EXCEPTION 'WALLET_PAYMENT_IN_PROGRESS: a payment of the % school fees is on its way (a card checkout, a bank-branch payment or a bank notification); the wallet waits for it', p_session
            USING ERRCODE = '23514', HINT = 'Try again once the payment is confirmed, or once the gateway has said it was not paid.';
    END IF;
    -- V795: the money the wallet may use for the session (finance.wallet_usable): never what a refund awaiting the Bursary holds, a loan or a grant
    -- only for its own session
    v_bal := coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable(p_student, p_session) u), 0);$a$));
    a := $a$    v_ref := finance.new_reference(p_student, p_session, v_amount, NULL);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.apply_wallet (its reference)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795 (review): the session's open school-fee references retired, as on the past door: a reference the student might still pay by card
    -- or at the bank is never confirmed beside this payment; one another transaction holds is a payment being confirmed now
    WITH o AS (SELECT r.id FROM finance.payment_reference r
                WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'School fees%'
                  AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now()
                FOR UPDATE SKIP LOCKED)
    UPDATE finance.payment_reference r SET expires_at = least(r.expires_at, now()) FROM o WHERE r.id = o.id;
    IF EXISTS (SELECT 1 FROM finance.payment_reference r
                WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'School fees%'
                  AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now()) THEN
        RAISE EXCEPTION 'WALLET_PAYMENT_IN_PROGRESS: a payment of the % school fees is being confirmed now; the wallet waits for it', p_session USING ERRCODE = '23514';
    END IF;
$a$) || a);
    a := pg_temp.v795_lf($a$        SELECT w.source_code, w.available, w.nature FROM finance.wallet_balances(p_student) w
         WHERE w.available > 0
         ORDER BY coalesce(array_position(v_order, w.nature), 9), (w.source_code = 'NELFUND') DESC, w.source_code$a$);
    PERFORM pg_temp.v795_once(d, a, 'finance.apply_wallet (the sources)');
    d := replace(d, a, pg_temp.v795_lf($a$        SELECT w.source_code, trunc(w.usable, 2) AS available, w.nature FROM finance.wallet_usable(p_student, p_session) w   -- V795
         WHERE trunc(w.usable, 2) > 0
         ORDER BY w.ord$a$));
    EXECUTE d;

    -- the shortfall a top-up may fill is measured against what the wallet may pay of the session, not every source's balance (V795 review)
    d := pg_get_functiondef('finance.topup_eligibility(uuid,text)'::regprocedure);
    a := $a$    v_short := greatest(coalesce(pos.balance, 0) - v_wallet, 0);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.topup_eligibility (the shortfall)');
    d := replace(d, a, $a$    v_short := greatest(coalesce(pos.balance, 0) - coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable(p_student, p_session) u), 0), 0);   -- V795: what the wallet may pay of the session$a$);
    EXECUTE d;
END $v795$;
COMMENT ON FUNCTION finance.apply_wallet(uuid, text, numeric) IS
'The wallet applied to the session charge (V033, by source since V327): what is outstanding, up to what the wallet may use for the session (V795: finance.wallet_usable — never money a refund awaiting the Bursary holds; a loan or a grant only for its own session), taken source by source in the policy''s order — one APPLIED entry per source consumed, one reference, confirmed through the same path as every payment, the split on the note. V795: a past session on the student''s historical account is refused (WALLET_PAST_USE_OUTSTANDING): finance.apply_wallet_outstanding pays it; a payment of the session on its way stops it (WALLET_PAYMENT_IN_PROGRESS, finance.wallet_payment_on_its_way); under the session''s receipt counter it retires the session''s open school-fee references before it draws its own.';

-- ── 8 · the door: wallet money applied to the school fees owed for a past session ──
CREATE FUNCTION finance.apply_wallet_outstanding(p_student uuid, p_session text, p_amount numeric, p_how text, p_reason text DEFAULT NULL, p_sources text[] DEFAULT NULL)
 RETURNS TABLE(applied numeric, reference text, receipt_no text, outstanding_left numeric, split text)
 LANGUAGE plpgsql SET jit = off AS $fn$
#variable_conflict use_column
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; office text := nullif(current_setting('moaum.actor_office', true), '');
        v_how text := upper(btrim(coalesce(p_how, ''))); v_reason text := nullif(btrim(coalesce(p_reason, '')), ''); v_sources text[] := p_sources;
        s people.student; st finance.wallet_setting; v_rows int; v_owed numeric; v_pend boolean; v_hold text; v_usable numeric; v_amount numeric;
        v_ref text; v_matric text; b record; v_left numeric; v_take numeric; v_split text := ''; v_by text; v_told text; v_receipt text; v_after numeric;
        v_balance numeric; v_not text; v_locked int;
BEGIN
    IF v_how NOT IN ('STUDENT', 'BURSARY', 'AUTOMATIC') THEN
        RAISE EXCEPTION 'WALLET_PAST_HOW: wallet money is applied at the student''s request, by the Bursary or automatically (STUDENT, BURSARY, AUTOMATIC), not %', coalesce(p_how, 'nobody')
            USING ERRCODE = '23514';
    END IF;
    IF who IS NULL OR office IS NULL THEN
        RAISE EXCEPTION 'WALLET_PAST_ACTOR: wallet money is applied by the student, an officer or the portal''s job acting for the Bursary' USING ERRCODE = '23514';
    END IF;
    IF v_how = 'BURSARY' THEN
        IF NOT finance.wallet_past_office_applies(office) THEN
            RAISE EXCEPTION 'WALLET_PAST_OFFICE: a student''s wallet money is applied to their fees by the Students Account Officer or the Bursar' USING ERRCODE = '42501';
        END IF;
        IF length(coalesce(v_reason, '')) < 10 THEN
            RAISE EXCEPTION 'WALLET_PAST_REASON: say why the wallet money is applied for the student (ten characters or more)' USING ERRCODE = '23514';
        END IF;
    END IF;
    IF v_how = 'AUTOMATIC' THEN   -- the automatic use: only while the Bursar's switch is on, and only its sources
        SELECT * INTO st FROM finance.wallet_setting w WHERE w.one;
        IF NOT coalesce(st.apply_past_auto, false) THEN
            RAISE EXCEPTION 'WALLET_PAST_AUTO_OFF: the automatic use of wallet money on past fees is switched off by the Bursar' USING ERRCODE = '23514';
        END IF;
        v_sources := ARRAY(SELECT x FROM unnest(coalesce(p_sources, st.apply_past_sources)) x WHERE x = ANY (st.apply_past_sources));
    END IF;
    IF p_session IS NULL OR NOT EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = p_session) THEN
        RAISE EXCEPTION 'WALLET_PAST_NOT_ON_ACCOUNT: % is not a session of the calendar', coalesce(p_session, 'no session') USING ERRCODE = '23514';
    END IF;

    -- the student's money and the session's fees, in V781's order (finance.overpaid_credit_post): an overpayment decision or credit of the
    -- session, another press, the job, a refund request or approval all wait for this one and read what it did
    PERFORM pg_advisory_xact_lock(hashtext('overpay:' || p_student::text || ':' || p_session));
    PERFORM pg_advisory_xact_lock(hashtext('wallet:' || p_student::text));
    SELECT * INTO s FROM people.student x WHERE x.id = p_student;
    IF NOT FOUND THEN RAISE EXCEPTION 'no such student' USING ERRCODE = '23503'; END IF;
    IF s.duplicate_of IS NOT NULL OR s.status = 'DECEASED' THEN
        RAISE EXCEPTION 'WALLET_PAST_CLOSED: the record is %; its wallet money is not applied to fees', CASE WHEN s.duplicate_of IS NOT NULL THEN 'merged into another' ELSE 'of a student recorded as deceased' END
            USING ERRCODE = '23514', HINT = 'The Bursary settles a closed record''s wallet by hand.';
    END IF;
    -- the automatic use reaches only a record the historical summary keeps (the owner's Q-C): a deferred, suspended or departed student's money is
    -- applied by their own press or the Bursary's door
    IF v_how = 'AUTOMATIC' AND NOT finance.historical_population(s.status, s.id, s.entry_session) THEN
        RAISE EXCEPTION 'WALLET_PAST_OUT_OF_REACH: the automatic use does not reach a % student; the student''s press or the Bursary applies the wallet', lower(coalesce(s.status, 'unknown'))
            USING ERRCODE = '23514';
    END IF;
    IF v_how <> 'BURSARY' AND NOT coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) THEN
        RAISE EXCEPTION 'HFA_ONLINE_OFF: historical school fees are settled with the Bursary' USING ERRCODE = '23514',
            HINT = 'The Bursary applies the wallet money for the student (Students Account Officer or Bursar).';
    END IF;
    -- the session's receipt counter held before anything is read: a confirmation of one of the session's references waits for this one
    -- (and is read by it when it came first), so the two never hold each other's row
    INSERT INTO platform.number_series (kind, scope, session, next_value) VALUES ('RECEIPT', 'UNIVERSITY', p_session, 1)
    ON CONFLICT (kind, scope, session) DO NOTHING;
    PERFORM 1 FROM platform.number_series n WHERE n.kind = 'RECEIPT' AND n.scope = 'UNIVERSITY' AND n.session = p_session FOR UPDATE;

    -- what the historical account owes for the session, read under the locks (the authority: V720)
    SELECT h.periods, h.owed, h.pending INTO v_rows, v_owed, v_pend FROM finance.historical_session_owed(p_student, p_session) h;
    IF v_rows = 0 THEN
        RAISE EXCEPTION 'WALLET_PAST_NOT_ON_ACCOUNT: % is not on the student''s historical account', p_session USING ERRCODE = '23514',
            HINT = 'The current session''s fees are paid with the wallet''s Apply (finance.apply_wallet); a past session the Bursar has not assessed owes nothing here.';
    END IF;
    IF coalesce(v_owed, 0) < 1 THEN
        RAISE EXCEPTION 'WALLET_PAST_NOTHING_OWED: nothing is owed for % on the historical account', p_session USING ERRCODE = '23514';
    END IF;
    v_hold := finance.wallet_past_hold(p_student, p_session);
    IF v_pend OR v_hold = 'UNDER_REVIEW' THEN
        RAISE EXCEPTION 'WALLET_PAST_UNDER_REVIEW: the % school fees are under review with the Bursary (payment evidence, an archived payment, an assessment or a waiver not yet decided, a payment correction open, old-portal records being reloaded, an old-portal outstanding fees payment awaiting the Bursary, or a payment received twice); the wallet pays them once the review ends', p_session
            USING ERRCODE = '23514';
    END IF;
    IF v_hold = 'PAYMENT_IN_PROGRESS' THEN
        RAISE EXCEPTION 'WALLET_PAYMENT_IN_PROGRESS: a payment of the % school fees is on its way (a card checkout, a bank-branch payment or a bank notification); the wallet waits for it', p_session
            USING ERRCODE = '23514', HINT = 'Try again once the payment is confirmed, or once the gateway has said it was not paid.';
    END IF;
    IF p_amount IS NOT NULL AND (p_amount <= 0 OR p_amount > v_owed) THEN
        RAISE EXCEPTION 'HFA_PAY_AMOUNT: pay up to % for %, the balance owed', to_char(v_owed, 'FM999,999,999,990.00'), p_session USING ERRCODE = '23514';
    END IF;
    v_usable := coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable_of(p_student, p_session, v_sources) u), 0);
    v_amount := trunc(least(coalesce(p_amount, v_owed), v_owed, v_usable), 2);
    IF v_amount < 0.01 THEN
        SELECT string_agg(u.source_name || ' (' || CASE u.why_not WHEN 'NOT_AUTOMATIC' THEN 'not applied automatically'
                                                                 WHEN 'UNKNOWN_ORIGIN' THEN 'its origin is not known'
                                                                 WHEN 'ANOTHER_SESSION' THEN 'it is for another session'
                                                                 WHEN 'KEPT_FOR_CURRENT_SESSION' THEN 'kept for the current session''s fees'
                                                                 WHEN 'REFUND_PENDING' THEN 'held for a refund awaiting the Bursary'
                                                                 WHEN 'UNDER_CORRECTION' THEN 'a correction of its payment is open'
                                                                 ELSE 'the wallet owes money' END || ')', '; ' ORDER BY u.ord)
          INTO v_not FROM finance.wallet_usable_of(p_student, p_session, v_sources) u WHERE u.available > 0 AND u.why_not IS NOT NULL;
        RAISE EXCEPTION 'WALLET_NOTHING_TO_APPLY: nothing on the wallet may pay the % school fees%', p_session, coalesce(': ' || v_not, ': the wallet holds nothing')
            USING ERRCODE = '23514', HINT = 'The student''s own money pays any session; a loan or a grant only its own session.';
    END IF;

    -- the session's open school-fee references retired: a reference the student might still pay at the bank is never confirmed beside this
    -- one; a reference another transaction holds is a payment being confirmed now
    WITH o AS (SELECT r.id FROM finance.payment_reference r
                WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'School fees%'
                  AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now()
                FOR UPDATE SKIP LOCKED)
    UPDATE finance.payment_reference r SET expires_at = least(r.expires_at, now()) FROM o WHERE r.id = o.id;
    SELECT count(*) INTO v_locked FROM finance.payment_reference r
     WHERE r.student_id = p_student AND r.session = p_session AND r.purpose LIKE 'School fees%'
       AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now();
    IF v_locked > 0 THEN
        RAISE EXCEPTION 'WALLET_PAYMENT_IN_PROGRESS: a payment of the % school fees is being confirmed now; the wallet waits for it', p_session USING ERRCODE = '23514';
    END IF;

    -- the reference: the historical door's own purpose, drawn here (never finance.historical_reference, which hands back an open one)
    v_matric := coalesce(s.matric_no, s.admission_no, 'X');
    FOR v_try IN 1..50 LOOP
        v_ref := 'MOAUM-FEE-' || regexp_replace(right(v_matric, 7), '[^0-9A-Z]', '', 'g') || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
        INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at)
        VALUES (p_student, p_session, v_ref, 'School fees ' || p_session || ' (historical)', v_amount, now() + interval '24 hours')
        ON CONFLICT (reference) DO NOTHING;
        EXIT WHEN FOUND;
        v_ref := NULL;
    END LOOP;
    IF v_ref IS NULL THEN
        RAISE EXCEPTION 'FEE_REFERENCE_EXHAUSTED: no free payment reference was found for % in fifty draws', v_matric USING ERRCODE = '23514';
    END IF;

    v_by := CASE v_how WHEN 'STUDENT' THEN 'by the student' WHEN 'AUTOMATIC' THEN 'automatically by the portal'
                       ELSE 'by the Bursary (' || office || ') for the student: ' || v_reason END;
    v_told := CASE v_how WHEN 'STUDENT' THEN 'at your request' WHEN 'AUTOMATIC' THEN 'automatically by the portal' ELSE 'by the Bursary' END;
    v_left := v_amount;
    FOR b IN SELECT u.source_code, u.source_name, trunc(u.usable, 2) AS usable FROM finance.wallet_usable_of(p_student, p_session, v_sources) u
              WHERE trunc(u.usable, 2) > 0 ORDER BY u.ord
    LOOP
        EXIT WHEN v_left <= 0;
        v_take := least(b.usable, v_left);
        INSERT INTO finance.wallet_entry (student_id, session, kind, amount, reference, note, source_code)
        VALUES (p_student, p_session, 'APPLIED', v_take, v_ref, 'Applied to the ' || p_session || ' outstanding school fees from ' || b.source_name || ' · ' || v_by,
                CASE WHEN b.source_code = 'UNATTRIBUTED' THEN NULL ELSE b.source_code END);
        v_split := v_split || CASE WHEN v_split = '' THEN '' ELSE '; ' END || b.source_code || ' ' || v_take::text;
        v_left := v_left - v_take;
    END LOOP;
    IF v_left > 0 THEN
        RAISE EXCEPTION 'WALLET_SHORT: the wallet''s sources add up to less than NGN %', v_amount USING ERRCODE = '23514';
    END IF;
    PERFORM finance.confirm_payment(v_ref, 'NELFUND wallet', 'applied ' || v_by || ' from the wallet to the ' || p_session || ' outstanding school fees: ' || v_split);
    SELECT r.receipt_no INTO v_receipt FROM finance.payment_reference r WHERE r.reference = v_ref;
    SELECT h.owed INTO v_after FROM finance.historical_session_owed(p_student, p_session) h;

    -- the student told; a notice that cannot be sent never undoes the payment
    BEGIN
        v_balance := finance.wallet_balance(p_student);
        PERFORM platform.tell_student(p_student, 'WALLET_PAST_FEES_APPLIED', NULL,
            jsonb_build_object('AMOUNT', 'NGN ' || to_char(v_amount, 'FM999,999,999,990.00'), 'SESSION', p_session, 'RECEIPT', v_receipt,
                               'OUTSTANDING_LEFT', 'NGN ' || to_char(v_after, 'FM999,999,999,990.00'),
                               'BALANCE', 'NGN ' || to_char(coalesce(v_balance, 0), 'FM999,999,999,990.00'), 'HOW', v_told),
            'wallet-past:' || v_ref);
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE IN ('40P01', '40001', '55P03') THEN RAISE; END IF;
        RAISE NOTICE 'wallet past fees %: the student could not be told (%)', v_ref, SQLERRM;
    END;
    RETURN QUERY SELECT v_amount, v_ref, v_receipt, v_after, v_split;
END $fn$;
COMMENT ON FUNCTION finance.apply_wallet_outstanding(uuid, text, numeric, text, text, text[]) IS
'V795: the student''s wallet money applied to the school fees the historical account owes for a past session — at the student''s request (STUDENT), by the Bursary for them (BURSARY: the Students Account Officer, the Bursar or the Super Administrator, with a reason of ten characters) or automatically (AUTOMATIC: the Bursar''s switch on, its sources only). Under the student''s overpay lock of the session and wallet lock (V781''s order) and the session''s receipt counter, it reads afresh: never a session not on the account (WALLET_PAST_NOT_ON_ACCOUNT), never more than the account owes (WALLET_PAST_NOTHING_OWED, HFA_PAY_AMOUNT for an amount above it), never a session under review (WALLET_PAST_UNDER_REVIEW: finance.wallet_past_hold) or with a payment on its way (WALLET_PAYMENT_IN_PROGRESS), never money the session may not use (finance.wallet_usable_of; WALLET_NOTHING_TO_APPLY names why), never for a deceased or merged record (WALLET_PAST_CLOSED), never automatically for a record the historical summary does not keep (WALLET_PAST_OUT_OF_REACH); the Bursar''s online switch off stops the student and the automatic use (HFA_ONLINE_OFF), not the Bursary. It retires the session''s open school-fee references, draws its own reference (purpose ''School fees <S> (historical)''), writes one APPLIED entry per source and confirms the payment on the channel ''NELFUND wallet'' — recorded as every wallet payment of fees is, so the ledger, the statement, the receipt and the corrections read it — and tells the student (WALLET_PAST_FEES_APPLIED). A second call applies only what the first left.';

-- ── 9 · the automatic use, one session a call: the oldest past session owed (the API's job calls it again, a new transaction, while go_on) ──
CREATE FUNCTION finance.apply_wallet_outstanding_auto(p_student uuid)
 RETURNS TABLE(session text, applied numeric, reference text, outcome text, go_on boolean)
 LANGUAGE plpgsql SET jit = off AS $fn$
#variable_conflict use_column
DECLARE st finance.wallet_setting; s people.student; v_held numeric; v_s text; a record; v_code text; v_out text;
        v_applied numeric := 0; v_ref text; v_sessions text[]; v_more boolean := false;
BEGIN
    SELECT * INTO st FROM finance.wallet_setting w WHERE w.one;
    IF NOT coalesce(st.apply_past_auto, false) OR coalesce(cardinality(st.apply_past_sources), 0) = 0 THEN
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text, 'OFF'::text, false; RETURN;
    END IF;
    SELECT * INTO s FROM people.student x WHERE x.id = p_student;
    IF NOT FOUND OR s.duplicate_of IS NOT NULL OR s.status = 'DECEASED' THEN
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text, 'CLOSED'::text, false; RETURN;
    END IF;
    -- the owner's Q-C: only a record the historical summary keeps (studying, on probation, graduated, an approved graduand)
    IF NOT finance.historical_population(s.status, s.id, s.entry_session) THEN
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text, 'OUT_OF_REACH'::text, false; RETURN;
    END IF;
    IF NOT coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) THEN
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text, 'ONLINE_OFF'::text, false; RETURN;
    END IF;
    -- the automatic sources' money a past session may use (a past session: overpaid money less what is kept back for the current one)
    v_held := coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable_of(p_student, NULL, st.apply_past_sources) u), 0);
    IF v_held < 0.01 THEN
        -- money a two-officer correction holds (a swap or an archive of the credited payment open) waits for the decision
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text,
                            CASE WHEN EXISTS (SELECT 1 FROM finance.wallet_usable_of(p_student, NULL, st.apply_past_sources) u WHERE u.why_not = 'UNDER_CORRECTION')
                                 THEN 'UNDER_REVIEW' ELSE 'NOTHING_HELD' END, false;
        RETURN;
    END IF;
    -- the job acts for the Bursary (as PaymentsService.settle does) when its caller named nobody
    IF nullif(current_setting('moaum.actor_id', true), '') IS NULL THEN
        PERFORM set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true);
        PERFORM set_config('moaum.actor_office', 'bursar', true);
        PERFORM set_config('moaum.reason', 'V795: wallet money applied automatically to the school fees owed for a past session', true);
    END IF;
    -- the past sessions owed, oldest first: only the oldest is tried (the owner's order, strictly: a held oldest session waits, Q-E); the
    -- door reads everything again under the session's overpay lock and the student's wallet lock (V781's order), one session a transaction
    v_sessions := (SELECT o.sessions FROM finance.wallet_past_owed(p_student, NULL) o);
    IF coalesce(cardinality(v_sessions), 0) = 0 THEN
        RETURN QUERY SELECT NULL::text, 0::numeric, NULL::text, 'NOTHING_OWED'::text, false; RETURN;
    END IF;
    v_s := v_sessions[1];
    BEGIN
        SELECT * INTO a FROM finance.apply_wallet_outstanding(p_student, v_s, NULL, 'AUTOMATIC', NULL, st.apply_past_sources);
        v_applied := a.applied; v_ref := a.reference; v_out := 'APPLIED';
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE IN ('40P01', '40001', '55P03') THEN RAISE; END IF;
        v_code := substring(SQLERRM FROM '^([A-Z_]+):');
        v_out := CASE v_code WHEN 'WALLET_PAST_NOTHING_OWED' THEN 'NOTHING_OWED' WHEN 'WALLET_PAST_NOT_ON_ACCOUNT' THEN 'NOTHING_OWED'
                             WHEN 'WALLET_PAST_UNDER_REVIEW' THEN 'UNDER_REVIEW' WHEN 'WALLET_PAYMENT_IN_PROGRESS' THEN 'PAYMENT_IN_PROGRESS'
                             WHEN 'HFA_ONLINE_OFF' THEN 'ONLINE_OFF' WHEN 'WALLET_PAST_CLOSED' THEN 'CLOSED'
                             WHEN 'WALLET_PAST_OUT_OF_REACH' THEN 'OUT_OF_REACH'
                             WHEN 'WALLET_NOTHING_TO_APPLY' THEN 'NOTHING_HELD' WHEN 'WALLET_PAST_AUTO_OFF' THEN 'OFF' END;
        IF v_out IS NULL THEN RAISE; END IF;   -- not a reason of the student's: the job sees it
    END;
    -- more to do: another past session owed after this one, and money of the automatic sources left
    IF v_out = 'APPLIED' AND cardinality(v_sessions) > 1 THEN
        v_more := coalesce((SELECT sum(trunc(u.usable, 2)) FROM finance.wallet_usable_of(p_student, NULL, st.apply_past_sources) u), 0) >= 0.01;
    END IF;
    RETURN QUERY SELECT v_s, coalesce(v_applied, 0), v_ref, v_out, v_more;
END $fn$;
COMMENT ON FUNCTION finance.apply_wallet_outstanding_auto(uuid) IS
'V795: the automatic use (the owner''s decision of 1 December 2026): the student''s old-portal outstanding fees payments and overpaid school fees (wallet_setting.apply_past_sources) applied to the school fees owed for the OLDEST past session the historical account owes, through finance.apply_wallet_outstanding (AUTOMATIC) — one session a call, so one session a transaction (its overpay lock, then the student''s wallet lock, then its receipt counter: never two sessions'' counters held at once, the collections import''s deadlock of the review). Exactly one row: OFF (the Bursar''s switch), CLOSED, OUT_OF_REACH (not a record the historical summary keeps: deferred, suspended, departed — the owner''s Q-C), ONLINE_OFF, NOTHING_HELD, NOTHING_OWED, UNDER_REVIEW (the oldest session held, or the money under a two-officer correction), PAYMENT_IN_PROGRESS, APPLIED; go_on when it applied, another past session is owed and money of the automatic sources is left — the API''s job calls it again in a new transaction while go_on. A held oldest session stops it (strict oldest first, the owner''s Q-E); the student''s own "Apply to all" may pass over it. It never raises for a reason of the student''s; a deadlock or a lock not had is raised for the job to try again. Acts as the job''s nobody for the Bursary when the caller named no actor.';

CREATE FUNCTION finance.wallet_past_holders(p_after uuid, p_limit integer)
 RETURNS TABLE(student_id uuid, held numeric)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    WITH st AS MATERIALIZED (SELECT ws.apply_past_sources AS src,
                                    ws.apply_past_auto AND coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) AS on_
                               FROM finance.wallet_setting ws WHERE ws.one),
    per AS (SELECT e.student_id, e.source_code, sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END) AS net
              FROM finance.wallet_entry e CROSS JOIN st
             WHERE e.source_code = ANY (st.src) AND (p_after IS NULL OR e.student_id > p_after)
             GROUP BY e.student_id, e.source_code),
    hold AS (SELECT w.student_id, w.source_code, sum(w.amount) AS held
               FROM finance.wallet_withdrawal w CROSS JOIN st
              WHERE w.state IN ('REQUESTED', 'APPROVED') AND w.source_code = ANY (st.src) AND (p_after IS NULL OR w.student_id > p_after)
              GROUP BY w.student_id, w.source_code),
    tot AS (SELECT p.student_id, sum(greatest(p.net - coalesce(h.held, 0), 0)) AS held
              FROM per p LEFT JOIN hold h ON h.student_id = p.student_id AND h.source_code = p.source_code
             GROUP BY p.student_id)
    SELECT t.student_id, t.held
      FROM tot t JOIN people.student s ON s.id = t.student_id
     WHERE (SELECT st.on_ FROM st) AND t.held >= 0.01 AND s.duplicate_of IS NULL AND s.status IS DISTINCT FROM 'DECEASED'
       AND (EXISTS (SELECT 1 FROM finance.historical_summary hs WHERE hs.student_id = t.student_id AND hs.outstanding > 0)
            OR EXISTS (SELECT 1 FROM finance.historical_stale x WHERE x.student_id = t.student_id))
     ORDER BY t.student_id
     LIMIT greatest(coalesce(p_limit, 100), 1)
$fn$;
COMMENT ON FUNCTION finance.wallet_past_holders(uuid, integer) IS
'V795: the students the automatic use looks at, after p_after in id order (a page of p_limit): money of the automatic sources on the wallet (not held for a refund) and the historical summary owing, or the summary not yet worked out again (historical_stale — a wallet credit of the old portal''s or overpaid money, a fee line of a past session and the old fees reset mark the student). One grouped pass over the wallet''s entries; empty while the Bursar''s switch is off or historical fees are settled with the Bursary. A deferred, suspended or departed student the summary does not cover is reached by the student''s press and the Bursary''s door (the owner''s Q-C).';

-- the summary worked out again for one student, under the stale row's lock (finance.historical_refresh_stale's order): after a wallet payment
-- commits — the student's press, the Bursary's door, the automatic use — so the holders' list, the tile and the desks no longer count a debt
-- the wallet paid; never inside the payment (the receipt counter is not held for it)
CREATE FUNCTION finance.wallet_past_refresh(p_student uuid)
 RETURNS integer LANGUAGE plpgsql SET jit = off AS $fn$
BEGIN
    PERFORM 1 FROM finance.historical_stale x WHERE x.student_id = p_student FOR UPDATE;
    RETURN finance.historical_refresh(ARRAY[p_student]);
END $fn$;
COMMENT ON FUNCTION finance.wallet_past_refresh(uuid) IS
'V795: the student''s historical summary worked out again (finance.historical_refresh of one student), under the student''s stale row''s lock first, as finance.historical_refresh_stale orders them. The API calls it in its own short transaction after a wallet payment of past fees commits (the student''s press, the Bursary''s door, each student of the automatic use), so the holders'' list, the Bursary''s tile and the desks see the debt paid. Returns the summaries written (0 for a record outside the population).';

-- ── 10 · what the Bursary sees ──
CREATE FUNCTION finance.wallet_past_figures()
 RETURNS TABLE(holders integer, own_money numeric, applied_past numeric, applied_payments integer, applied_students integer, stale_holders integer, auto_money numeric)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    WITH src AS MATERIALIZED (SELECT ws.apply_past_sources AS a FROM finance.wallet_setting ws WHERE ws.one),
    own AS (
        SELECT e.student_id, sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END) AS net,
               sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END) FILTER (WHERE e.source_code = ANY (src.a)) AS auto_net
          FROM finance.wallet_entry e JOIN finance.funding_source fs ON fs.code = e.source_code CROSS JOIN src
         WHERE fs.nature = 'SELF' GROUP BY e.student_id),
    holding AS (SELECT o.student_id, o.net, greatest(coalesce(o.auto_net, 0), 0) AS auto_net FROM own o JOIN finance.historical_summary hs ON hs.student_id = o.student_id
                 WHERE o.net >= 0.01 AND hs.outstanding > 0),
    -- own money of a student whose summary is being worked out again and does not say they owe: not known yet
    unsure AS (SELECT o.student_id FROM own o JOIN finance.historical_stale x ON x.student_id = o.student_id
                WHERE o.net >= 0.01 AND NOT EXISTS (SELECT 1 FROM finance.historical_summary hs WHERE hs.student_id = o.student_id AND hs.outstanding > 0)),
    applied AS (SELECT r.student_id, r.reference, r.amount
                  FROM (SELECT DISTINCT e.reference FROM finance.wallet_entry e WHERE e.kind = 'APPLIED' AND e.reference IS NOT NULL) x
                  JOIN finance.payment_reference r ON r.reference = x.reference
                 WHERE r.purpose LIKE 'School fees % (historical)' AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL)
    SELECT (SELECT count(*)::int FROM holding), coalesce((SELECT sum(h.net) FROM holding h), 0),
           coalesce((SELECT sum(a.amount) FROM applied a), 0), (SELECT count(*)::int FROM applied), (SELECT count(DISTINCT a.student_id)::int FROM applied a),
           (SELECT count(*)::int FROM unsure), coalesce((SELECT sum(h.auto_net) FROM holding h), 0)
$fn$;
COMMENT ON FUNCTION finance.wallet_past_figures() IS
'V795: the Bursar''s and the Students Account Officer''s dashboard tiles: the students whose own money sits on the wallet while the historical summary says they owe past fees, and how much (auto_money: of it, the money of the automatic use''s sources; the rest — the old e-wallet, a top-up — is applied only on the student''s or the Bursary''s press); the students with own money whose summary is being worked out again (stale_holders: owed not known yet); and what the wallet has paid of past sessions'' fees (payments, students). One grouped pass over the wallet''s entries.';

CREATE FUNCTION finance.legacy_outstanding_wallet_use(p_students uuid[])
 RETURNS TABLE(student_id uuid, credited numeric, applied numeric, applied_to text, on_wallet numeric, past_owed numeric, past_status text)
 LANGUAGE sql STABLE SET jit = off AS $fn$
    WITH st AS (SELECT DISTINCT u AS id FROM unnest(p_students) u),
    e AS (SELECT e.student_id, e.kind, e.amount, e.reference FROM finance.wallet_entry e
           WHERE e.student_id IN (SELECT st.id FROM st) AND e.source_code = 'LEGACY_OUTSTANDING'),
    ap AS (SELECT e.student_id, r.session, r.receipt_no, sum(e.amount) AS amount
             FROM e JOIN finance.payment_reference r ON r.reference = e.reference
            WHERE e.kind = 'APPLIED' AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL
            GROUP BY e.student_id, r.session, r.receipt_no),
    h AS (SELECT w.student_id, sum(w.amount) AS held FROM finance.wallet_withdrawal w
           WHERE w.student_id IN (SELECT st.id FROM st) AND w.state IN ('REQUESTED', 'APPROVED') AND w.source_code = 'LEGACY_OUTSTANDING'
           GROUP BY w.student_id),
    sums AS (SELECT e.student_id,
                    coalesce(sum(e.amount) FILTER (WHERE e.kind IN ('CREDIT', 'TOPUP')), 0) AS credited,
                    coalesce(sum(e.amount) FILTER (WHERE e.kind IN ('CREDIT', 'TOPUP')), 0) - coalesce(sum(e.amount) FILTER (WHERE e.kind NOT IN ('CREDIT', 'TOPUP')), 0) AS net
               FROM e GROUP BY e.student_id)
    SELECT st.id, coalesce(sm.credited, 0),
           coalesce((SELECT sum(a.amount) FROM ap a WHERE a.student_id = st.id), 0),
           (SELECT string_agg('NGN ' || to_char(a.amount, 'FM999,999,999,990.00') || ' to ' || a.session || coalesce(' (' || a.receipt_no || ')', ''), '; ' ORDER BY a.session, a.receipt_no)
              FROM ap a WHERE a.student_id = st.id),
           greatest(coalesce(sm.net, 0) - coalesce(h.held, 0), 0),
           CASE WHEN sx.student_id IS NULL THEN hs.outstanding END,
           CASE WHEN sx.student_id IS NOT NULL THEN 'BEING_WORKED_OUT' ELSE hs.financial_status END
      FROM st LEFT JOIN sums sm ON sm.student_id = st.id LEFT JOIN h ON h.student_id = st.id
      LEFT JOIN finance.historical_summary hs ON hs.student_id = st.id
      LEFT JOIN finance.historical_stale sx ON sx.student_id = st.id
$fn$;
COMMENT ON FUNCTION finance.legacy_outstanding_wallet_use(uuid[]) IS
'V795: for Legacy Financial Reconciliation → Outstanding fees payments, what became of the students'' credited old-portal outstanding fees money: credited, applied (and to which sessions, with the receipts), still on the wallet (not held for a refund), and what the historical summary says they owe for past sessions — past_owed NULL when it is not known: the summary is being worked out again (past_status BEING_WORKED_OUT) or the student is outside the population it is kept for.';

-- the desk's filter: credited, still on the wallet while past fees are owed
DO $v795$
DECLARE d text; a text;
BEGIN
    d := pg_get_functiondef('finance.legacy_outstanding_payment_rows(text,text,text,text,text,integer,uuid)'::regprocedure);
    a := $a$                OR (p_status = 'TO_VERIFY' AND coalesce(c.status, 'WAITING') IN ('WAITING', 'RETURNED')))),$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.legacy_outstanding_payment_rows (the status filter)');
    d := replace(d, a, pg_temp.v795_lf($a$                OR (p_status = 'TO_VERIFY' AND coalesce(c.status, 'WAITING') IN ('WAITING', 'RETURNED'))
                -- V795: credited, still on the wallet while the historical summary says past fees are owed
                OR (p_status = 'CREDITED_ON_WALLET' AND c.status = 'CREDITED'
                    AND (EXISTS (SELECT 1 FROM finance.historical_summary hs WHERE hs.student_id = r.student_id AND hs.outstanding > 0)
                         OR EXISTS (SELECT 1 FROM finance.historical_stale hx WHERE hx.student_id = r.student_id))   -- owed, or being worked out again
                    AND (SELECT coalesce(sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END), 0)
                           FROM finance.wallet_entry e WHERE e.student_id = r.student_id AND e.source_code = 'LEGACY_OUTSTANDING') >= 0.01))),$a$));
    EXECUTE d;
END $v795$;

-- ── 11 · the guards: money never counted twice ──
DO $v795$
DECLARE d text; a text;
BEGIN
    -- a wallet whose money paid fees that stand, or holding the old portal's money, is not wiped: the old portal's payment would read waiting
    -- and be credited again while the payment it funded stays
    d := pg_get_functiondef('finance.reset_wallet(uuid)'::regprocedure);
    a := $a$    DELETE FROM finance.wallet_withdrawal WHERE student_id = p_student;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.reset_wallet');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: a wallet whose money paid fees that stand is not wiped: the payment would stay with nothing behind it on the wallet
    IF EXISTS (SELECT 1 FROM finance.wallet_entry e JOIN finance.payment_reference r ON r.reference = e.reference
                WHERE e.student_id = p_student AND e.kind = 'APPLIED' AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL) THEN
        RAISE EXCEPTION 'WALLET_RESET_APPLIED: this wallet''s money paid school fees that stand; a reset would leave the payment with nothing behind it' USING ERRCODE = '23514',
            HINT = 'The payment is corrected first; a wallet that paid fees is not wiped.';
    END IF;
    -- V795: nor one holding the old portal's money: the old payment would read waiting and be credited a second time
    IF EXISTS (SELECT 1 FROM finance.wallet_entry e WHERE e.student_id = p_student AND e.kind = 'CREDIT' AND e.source_code IN ('LEGACY_OUTSTANDING', 'LEGACY_WALLET')) THEN
        RAISE EXCEPTION 'WALLET_RESET_LEGACY: this wallet holds money of the old portal (an outstanding fees payment or the e-wallet); a reset would let it be credited again' USING ERRCODE = '23514',
            HINT = 'The credit is used on the student''s fees or refunded from the wallet; it is not wiped.';
    END IF;
$a$) || a);
    a := $a$    -- V781: a wallet holding a credit of overpaid school fees is not wiped: the overpayment would stay decided with no money behind it$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.reset_wallet (its first refusal)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: read under the student's wallet lock: a credit or a payment the wallet makes at the same moment is either seen here or waits
    PERFORM pg_advisory_xact_lock(hashtext('wallet:' || p_student::text));
$a$) || a);
    EXECUTE d;

    -- a wallet-paid reference is not refunded in cash: the money came from the wallet (a loan or a grant among it, perhaps)
    d := pg_get_functiondef('finance.propose_refund(uuid,text,text,numeric,text,text,text,text)'::regprocedure);
    a := $a$        -- V752: the SIWES fee a standing SIWES registration was made on; a SIWES payment refunded whole$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.propose_refund');
    d := replace(d, a, pg_temp.v795_lf($a$        -- V795: a payment made from the wallet is not refunded in cash: the money came from the wallet, and a loan or a grant never leaves as cash
        IF EXISTS (SELECT 1 FROM finance.payment_reference x WHERE x.reference = v_src AND x.channel = 'NELFUND wallet') THEN
            RAISE EXCEPTION 'REFUND_WALLET_PAID: payment % was made from the student''s wallet; it is not refunded in cash', v_src USING ERRCODE = '23514',
                HINT = 'A correction of a wallet payment is a wallet matter: the student''s own money left on the wallet is refunded from the wallet.';
        END IF;
$a$) || a);
    EXECUTE d;

    -- the refund of an overpayment is never raised against a wallet-paid reference; an excess only the wallet's money covers is refunded in
    -- cash only for the natures the Bursar's refund policy allows (a loan, the student's own: the owner's Q-A), naming the wallet's payment,
    -- and a grant's (or money of unknown origin) is held for the Bursary to decide by hand
    d := pg_get_functiondef('finance.decide_overpayments(text,text,uuid[],text,integer,text,boolean)'::regprocedure);
    a := $a$                       WHERE r.student_id = o.student_id AND r.session = p_session AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL AND r.purpose LIKE 'School fees%'$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.decide_overpayments (the payment refunded against)');
    d := replace(d, a, a || ' AND r.channel IS DISTINCT FROM ''NELFUND wallet''   -- V795');
    a := $a$        v_next text; o record; pos record; v_ref text; v_src text;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.decide_overpayments (its declarations)');
    d := replace(d, a, a || ' v_wallet_refs text;');
    a := $a$            v_rf := finance.propose_refund(o.student_id, o.name,$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.decide_overpayments (the refund raised)');
    d := replace(d, a, pg_temp.v795_lf($a$            -- V795 (review; the owner's Q-A): what the session's portal payments (less what is refunded of them) do not cover was paid from the
            -- wallet: refunded in cash only when every naira the wallet paid the session is of a nature the refund policy allows, naming the
            -- wallet's payment; otherwise the student is held (a grant's money never leaves as cash)
            v_wallet_refs := NULL;
            IF v_src IS NULL AND coalesce((SELECT sum(r.amount - coalesce((SELECT sum(f.amount) FROM finance.refund f WHERE f.source_reference = r.reference AND f.state <> 'REJECTED'), 0))
                                             FROM finance.payment_reference r
                                            WHERE r.student_id = o.student_id AND r.session = p_session AND r.confirmed_at IS NOT NULL AND r.archived_at IS NULL
                                              AND r.purpose LIKE 'School fees%' AND r.channel IS DISTINCT FROM 'NELFUND wallet'), 0) < v_amount THEN
                IF EXISTS (SELECT 1 FROM finance.payment_reference r JOIN finance.wallet_entry e ON e.reference = r.reference AND e.kind = 'APPLIED'
                             LEFT JOIN finance.funding_source fs ON fs.code = e.source_code
                            WHERE r.student_id = o.student_id AND r.session = p_session AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL
                              AND r.archived_at IS NULL AND r.purpose LIKE 'School fees%'
                              AND NOT (coalesce(fs.nature, '-') = ANY (coalesce((SELECT ws.refund_natures FROM finance.wallet_setting ws WHERE ws.one), '{}'::text[])))) THEN
                    nh := nh + 1; CONTINUE;
                END IF;
                v_wallet_refs := (SELECT string_agg(r.reference, ', ' ORDER BY r.confirmed_at, r.reference) FROM finance.payment_reference r
                                   WHERE r.student_id = o.student_id AND r.session = p_session AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL
                                     AND r.archived_at IS NULL AND r.purpose LIKE 'School fees%');
            END IF;
$a$) || a);
    a := $a$                        || to_char(pos.due, 'FM999,999,999,990.00') || '): ' || v_reason, v_amount, NULL, NULL, NULL, v_src);$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.decide_overpayments (the refund''s reason)');
    d := replace(d, a, $a$                        || to_char(pos.due, 'FM999,999,999,990.00') || '): ' || v_reason || coalesce(' (paid from the wallet: ' || v_wallet_refs || ')', ''), v_amount, NULL, NULL, NULL, v_src);$a$);
    EXECUTE d;

    -- a credited old-portal outstanding fees payment: the student's wallet held while its swap is opened, so the automatic use or a press either
    -- sees the open swap (and leaves the money: UNDER_CORRECTION) or has finished first (V710's rule then: the wallet owes)
    d := pg_get_functiondef('finance.initiate_payment_swap(uuid,uuid,text,text,boolean,uuid)'::regprocedure);
    a := $a$    SELECT * INTO r FROM finance.payment_reference WHERE id = p_payment FOR UPDATE;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.initiate_payment_swap (the payment locked)');
    d := replace(d, a, a || pg_temp.v795_lf($a$
    -- V795: the payment row first, then the wallet (decide_payment_swap's order)
    IF EXISTS (SELECT 1 FROM finance.legacy_outstanding_payment lo WHERE lo.payment_id = r.id AND lo.status = 'CREDITED') THEN
        PERFORM pg_advisory_xact_lock(hashtext('wallet:' || r.student_id::text));
    END IF;$a$));
    EXECUTE d;

    -- a reference of a past session drawn while the wallet pays it: the session's overpay lock first, so it waits for a door in flight and then
    -- sees the session paid (or the door waits for it and retires it)
    d := pg_get_functiondef('finance.historical_reference(uuid,text,numeric)'::regprocedure);
    a := $a$    SELECT coalesce(s.matric_no, s.admission_no, 'X') INTO v_matric FROM people.student s WHERE s.id = p_student;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.historical_reference (the student)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: the session's overpay lock (the wallet's door takes it first too): a reference is never drawn beside a wallet payment in flight
    PERFORM pg_advisory_xact_lock(hashtext('overpay:' || p_student::text || ':' || p_session));
$a$) || a);
    EXECUTE d;

    -- the old fees reset: each session whose school-fee records it deleted is being reloaded (finance.legacy_reload_pending)
    d := pg_get_functiondef('finance.reset_legacy_payments(text,text,integer)'::regprocedure);
    a := $a$    DROP TABLE pg_temp.legacy_reset_batch;$a$;
    PERFORM pg_temp.v795_once(d, a, 'finance.reset_legacy_payments (the batch dropped)');
    d := replace(d, a, pg_temp.v795_lf($a$    -- V795: each session whose school-fee records were deleted is being reloaded: the wallet does not pay it for a student whose record is not
    -- back until the Bursar says the reload is complete (finance.legacy_reload_done) — never by an upload, which may be one of several loads
    INSERT INTO finance.legacy_reload_pending AS m (session, reset_at, reset_by, records)
    SELECT b.session, now(), v_actor, count(*)::int FROM legacy_reset_batch b WHERE b.purpose LIKE 'School fees%' AND b.session IS NOT NULL GROUP BY b.session
    ON CONFLICT (session) DO UPDATE SET reset_at = now(), reset_by = EXCLUDED.reset_by,
        records = CASE WHEN m.cleared_at IS NULL THEN m.records + EXCLUDED.records ELSE EXCLUDED.records END,
        cleared_at = NULL, cleared_by = NULL, cleared_office = NULL, cleared_note = NULL;
$a$) || a);
    EXECUTE d;
END $v795$;

-- the Bursar says the reload of a session's old-portal records is complete (the Old Fees "Start over" screen)
CREATE FUNCTION finance.legacy_reload_done(p_session text, p_note text)
 RETURNS finance.legacy_reload_pending LANGUAGE plpgsql AS $fn$
DECLARE m finance.legacy_reload_pending; v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), ''); v_note text := btrim(coalesce(p_note, ''));
BEGIN
    IF v_actor IS NULL THEN RAISE EXCEPTION 'LEGACY_RELOAD_ACTOR: the reload is marked complete by a person' USING ERRCODE = '23514'; END IF;
    IF coalesce(v_office, '') NOT IN ('bursar', 'super') THEN
        RAISE EXCEPTION 'LEGACY_RELOAD_OFFICE: the Bursar marks the reload of the old portal''s records complete' USING ERRCODE = '42501';
    END IF;
    IF length(v_note) < 10 THEN
        RAISE EXCEPTION 'LEGACY_RELOAD_NOTE: say how the reload was checked (ten characters or more)' USING ERRCODE = '23514';
    END IF;
    UPDATE finance.legacy_reload_pending x SET cleared_at = now(), cleared_by = v_actor, cleared_office = v_office, cleared_note = left(v_note, 500)
     WHERE x.session = p_session AND x.cleared_at IS NULL RETURNING * INTO m;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'LEGACY_RELOAD_NONE: no reload of % is waiting to be marked complete', coalesce(p_session, 'no session') USING ERRCODE = '23514';
    END IF;
    RETURN m;
END $fn$;
COMMENT ON FUNCTION finance.legacy_reload_done(text, text) IS
'V795: the Bursar (or the Super Administrator) marks the reload of a session''s old-portal records complete after a reset (finance.reset_legacy_payments): the wallet pays the session again for students whose reset records did not come back. A note of ten characters or more says how the reload was checked.';

-- the Bursary settles a payment received twice (finance.wallet_retired_payment) once it has refunded it by hand
CREATE FUNCTION finance.wallet_retired_payment_settle(p_id uuid, p_note text)
 RETURNS finance.wallet_retired_payment LANGUAGE plpgsql AS $fn$
DECLARE t finance.wallet_retired_payment; v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), ''); v_note text := btrim(coalesce(p_note, ''));
BEGIN
    IF v_actor IS NULL OR NOT finance.wallet_past_office_applies(v_office) THEN
        RAISE EXCEPTION 'WALLET_RETIRED_OFFICE: a payment received twice is settled by the Students Account Officer or the Bursar' USING ERRCODE = '42501';
    END IF;
    IF length(v_note) < 10 THEN
        RAISE EXCEPTION 'WALLET_RETIRED_NOTE: say how the payment received twice was settled (the refund, ten characters or more)' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO t FROM finance.wallet_retired_payment x WHERE x.id = p_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'WALLET_RETIRED_NONE: no such payment received twice' USING ERRCODE = 'P0002'; END IF;
    IF t.settled_at IS NOT NULL THEN RAISE EXCEPTION 'WALLET_RETIRED_DONE: this payment received twice is already settled' USING ERRCODE = '23514'; END IF;
    UPDATE finance.wallet_retired_payment x SET settled_at = now(), settled_by = v_actor, settled_office = v_office, settle_note = left(v_note, 1000)
     WHERE x.id = p_id RETURNING * INTO t;
    RETURN t;
END $fn$;
COMMENT ON FUNCTION finance.wallet_retired_payment_settle(uuid, text) IS
'V795: the Students Account Officer or the Bursar settles a payment received after the wallet had paid its session (finance.wallet_retired_payment), once the Bursary has refunded what was paid twice by hand against that payment''s reference; the wallet then pays the session again if anything is owed there.';

-- a reference of a past session that may no longer be paid: for the checkout and the PAYDirect validation (a raw statement: without JIT here)
CREATE FUNCTION finance.historical_reference_check(p_reference text)
 RETURNS text LANGUAGE plpgsql STABLE SET jit = off AS $fn$
DECLARE r finance.payment_reference; h record;
BEGIN
    SELECT * INTO r FROM finance.payment_reference x WHERE x.reference = upper(btrim(coalesce(p_reference, '')));
    IF NOT FOUND OR r.purpose NOT LIKE 'School fees % (historical)' OR r.confirmed_at IS NOT NULL OR r.archived_at IS NOT NULL OR r.student_id IS NULL THEN RETURN NULL; END IF;
    SELECT * INTO h FROM finance.historical_session_owed(r.student_id, r.session);
    IF coalesce(h.owed, 0) < 1 THEN
        RETURN 'HFA_REFERENCE_STALE: nothing is owed for ' || r.session || ' now; this reference is no longer paid';
    END IF;
    IF r.amount > h.owed + 0.005 THEN
        RETURN 'HFA_REFERENCE_STALE: NGN ' || to_char(h.owed, 'FM999,999,999,990.00') || ' is owed for ' || r.session || ' now, less than this reference''s NGN '
               || to_char(r.amount, 'FM999,999,999,990.00') || '; draw a new reference for what is owed';
    END IF;
    RETURN NULL;
END $fn$;
COMMENT ON FUNCTION finance.historical_reference_check(text) IS
'V795: whether a past session''s reference (purpose ''School fees <S> (historical)'') may still be paid: NULL when it may (or the reference is another kind), else HFA_REFERENCE_STALE with why — nothing owed for the session now (the wallet paid it), or the reference''s amount above what is owed now (a session under review stops the wallet only, never the student''s own card or bank payment). The checkout and the PAYDirect validation refuse such a reference.';

-- ── 12 · the student told ──
INSERT INTO platform.notice_template (key, label, purpose, email_subject, email_body, sms_body, portal_title, portal_body, variables, mandatory, priority) VALUES
('WALLET_PAST_FEES_APPLIED', 'Wallet money applied to school fees owed for an earlier session',
 'To a student whose wallet money paid school fees owed for a past session: at their request, by the Bursary, or automatically by the portal',
 'Your wallet paid [AMOUNT] of your [SESSION] school fees',
 E'Dear [FIRST_NAME],\n\n[AMOUNT] of the money on your wallet was applied [HOW] to the school fees you owed for [SESSION]. Receipt [RECEIPT].\n\nStill owed for [SESSION]: [OUTSTANDING_LEFT]. Your wallet balance is now [BALANCE].\n\nThe receipt is on the Fees page of the portal: [PORTAL_URL]\n\n[UNIVERSITY_SHORT] Bursary',
 '[UNIVERSITY_SHORT]: [AMOUNT] from your wallet paid your [SESSION] school fees, receipt [RECEIPT]. Still owed for [SESSION]: [OUTSTANDING_LEFT]. Wallet balance [BALANCE].',
 'Your wallet paid fees owed for [SESSION]',
 '[AMOUNT] of your wallet money was applied [HOW] to the school fees you owed for [SESSION] (receipt [RECEIPT]). Still owed for [SESSION]: [OUTSTANDING_LEFT]. Wallet balance: [BALANCE].',
 ARRAY['FIRST_NAME','AMOUNT','SESSION','RECEIPT','OUTSTANDING_LEFT','BALANCE','HOW','UNIVERSITY_SHORT','PORTAL_URL'], false, 'NORMAL')
ON CONFLICT (key) DO NOTHING;

-- the credit notices say the money pays fees owed from earlier sessions too (only where the University has not reworded them)
UPDATE platform.notice_template
   SET email_body = replace(email_body, 'You can apply it to your school fees from the wallet page on the portal, and pay any shortfall through the gateway as usual.',
                            'You can apply it to your school fees, including fees owed from earlier sessions, from the wallet page on the portal, and pay any shortfall through the gateway as usual. While the Bursary''s automatic use is on, the portal applies it to fees owed from earlier sessions for you while you are studying, on probation or graduated.'),
       sms_body = replace(sms_body, 'Apply it to your fees on the portal.', 'It pays your fees, including fees owed from earlier sessions.'),
       portal_body = replace(portal_body, 'Apply it to your school fees from the wallet page.', 'It pays your school fees, including fees owed from earlier sessions: apply it from the wallet page.')
 WHERE key = 'LEGACY_OUTSTANDING_CREDITED' AND updated_by IS NULL;
UPDATE platform.notice_template
   SET email_body = replace(email_body, 'You can apply it to your [SESSION] school fees from the wallet page, and pay any shortfall through the gateway.',
                            'You can apply it to your [SESSION] school fees, or to school fees owed from earlier sessions, from the wallet page, and pay any shortfall through the gateway.'),
       portal_body = replace(portal_body, 'apply it to your [SESSION] school fees from the wallet page.', 'apply it to your [SESSION] school fees, or to fees owed from earlier sessions, from the wallet page.')
 WHERE key = 'LEGACY_WALLET_POSTED' AND updated_by IS NULL;

-- ── 13 · the historical summary kept fresh for the wallet (the review of 1 December 2026): the automatic use and the Bursary's figures read the
--        summary, so whatever changes a past debt of a student holding own money marks the student to be worked out again ──
-- a credit of the student's own money (the old portal's outstanding fees payments or e-wallet, overpaid school fees, a top-up)
CREATE FUNCTION finance.trg_wallet_past_stale() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    PERFORM finance.historical_mark(NEW.student_id);
    RETURN NULL;
END $fn$;
CREATE TRIGGER trg_wallet_past_stale AFTER INSERT ON finance.wallet_entry
    FOR EACH ROW WHEN (NEW.kind IN ('CREDIT', 'TOPUP') AND NEW.source_code IN ('LEGACY_OUTSTANDING', 'OVERPAID', 'LEGACY_WALLET', 'SELF'))
    EXECUTE FUNCTION finance.trg_wallet_past_stale();
COMMENT ON FUNCTION finance.trg_wallet_past_stale() IS
'V795: a credit of a student''s own money to the wallet (the old portal''s outstanding fees payments or e-wallet, overpaid school fees, a top-up) marks the student''s historical summary to be worked out again (finance.historical_mark): the automatic use and the Bursary''s figures then read what the account owes now, whenever the summary was last worked out.';

-- a fee line of a session on the historical account stated, changed or ended: the students holding own money are marked (a few; the summary
-- of everyone else is the historical desk's, as before)
CREATE FUNCTION finance.trg_wallet_past_fee_lines() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $fn$
DECLARE v_cur text := policy.university_current_session(); v_hit boolean := false;
BEGIN
    IF v_cur IS NULL THEN RETURN NULL; END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_hit := EXISTS (SELECT 1 FROM fee_lines_new n WHERE coalesce(n.kind, 'FEE') = 'FEE' AND n.session <= v_cur);
    END IF;
    IF NOT v_hit AND TG_OP IN ('UPDATE', 'DELETE') THEN
        v_hit := EXISTS (SELECT 1 FROM fee_lines_old o WHERE coalesce(o.kind, 'FEE') = 'FEE' AND o.session <= v_cur);
    END IF;
    IF v_hit THEN
        INSERT INTO finance.historical_stale (student_id)
        SELECT w.student_id
          FROM (SELECT e.student_id FROM finance.wallet_entry e JOIN finance.funding_source fs ON fs.code = e.source_code
                 WHERE fs.nature = 'SELF'
                 GROUP BY e.student_id HAVING sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END) >= 0.01) w
          JOIN people.student s ON s.id = w.student_id
         WHERE finance.historical_population(s.status, s.id, s.entry_session)
         ORDER BY w.student_id
        ON CONFLICT (student_id) DO UPDATE SET marked_at = now();
    END IF;
    RETURN NULL;
END $fn$;
CREATE TRIGGER trg_wallet_past_fee_lines_ins AFTER INSERT ON finance.fee_schedule
    REFERENCING NEW TABLE AS fee_lines_new FOR EACH STATEMENT EXECUTE FUNCTION finance.trg_wallet_past_fee_lines();
CREATE TRIGGER trg_wallet_past_fee_lines_upd AFTER UPDATE ON finance.fee_schedule
    REFERENCING OLD TABLE AS fee_lines_old NEW TABLE AS fee_lines_new FOR EACH STATEMENT EXECUTE FUNCTION finance.trg_wallet_past_fee_lines();
CREATE TRIGGER trg_wallet_past_fee_lines_del AFTER DELETE ON finance.fee_schedule
    REFERENCING OLD TABLE AS fee_lines_old FOR EACH STATEMENT EXECUTE FUNCTION finance.trg_wallet_past_fee_lines();
COMMENT ON FUNCTION finance.trg_wallet_past_fee_lines() IS
'V795: a school-fee line of a session up to the University''s current one stated, changed or ended (a statement at a time) marks the students holding own money on the wallet (of the historical summary''s population) to be worked out again: a summary worked out before the lines of a past session were stated would hide the debt from the automatic use and the Bursary''s figures. One grouped pass over the wallet''s entries (few students).';

-- a confirmed school-fee record deleted (the old fees reset): its student is marked, as a payment's arrival marks them
CREATE FUNCTION finance.trg_historical_stale_payment_gone() RETURNS trigger LANGUAGE plpgsql SET jit = off AS $fn$
BEGIN
    INSERT INTO finance.historical_stale (student_id)
    SELECT g.student_id
      FROM (SELECT DISTINCT o.student_id FROM payment_gone o
             WHERE o.student_id IS NOT NULL AND o.confirmed_at IS NOT NULL AND o.purpose LIKE 'School fees%') g
      JOIN people.student s ON s.id = g.student_id
     WHERE finance.historical_population(s.status, s.id, s.entry_session)
     ORDER BY g.student_id
    ON CONFLICT (student_id) DO UPDATE SET marked_at = now();
    RETURN NULL;
END $fn$;
CREATE TRIGGER trg_historical_stale_payment_del AFTER DELETE ON finance.payment_reference
    REFERENCING OLD TABLE AS payment_gone FOR EACH STATEMENT EXECUTE FUNCTION finance.trg_historical_stale_payment_gone();
COMMENT ON FUNCTION finance.trg_historical_stale_payment_gone() IS
'V795: a confirmed school-fee record deleted (the old fees reset, finance.reset_legacy_payments) marks its student''s historical summary to be worked out again, as a payment''s arrival does (V720): the account owes again until the record is loaded back. One statement at a time.';

-- once, now: every student of the population holding own money is worked out again before the automatic use's first run, whatever the
-- summaries say at deploy (a summary worked out before a past session's lines were stated reads nothing owed)
INSERT INTO finance.historical_stale (student_id)
SELECT w.student_id
  FROM (SELECT e.student_id FROM finance.wallet_entry e JOIN finance.funding_source fs ON fs.code = e.source_code
         WHERE fs.nature = 'SELF'
         GROUP BY e.student_id HAVING sum(CASE WHEN e.kind IN ('CREDIT', 'TOPUP') THEN e.amount ELSE -e.amount END) >= 0.01) w
  JOIN people.student s ON s.id = w.student_id
 WHERE finance.historical_population(s.status, s.id, s.entry_session)
 ORDER BY w.student_id
ON CONFLICT (student_id) DO UPDATE SET marked_at = now();

COMMIT;
