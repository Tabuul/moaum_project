-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V809 · Payment reallocation & correction: every purpose is a destination, and the GST, deferment and transfer payments may be moved
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 7 December 2026, with the screenshot of the Bursary's Payment reallocation & correction dialog, whose
--  Purpose list showed every purpose but three greyed "— paid through its own request": "allow bursar to change any payment …
--  from gst to siwes, from inter-department transfer to another purpose, from deferment to another purpose, activate all the
--  options for them to be changing it".
--
--  What stood in the way (V649, V727):
--    · only School fees, the GST fee and the Deferment application fee were destinations — the engine kept an account of those three
--      and built a label (finance.reallocation_purpose_text) for no other, so a payment could not be moved onto SIWES or onto anything else;
--    · a payment was refused (REALLOC_LINKED) when something else stood on it: an old-portal GST payment reconciled, a GST payment the
--      Bursary had decided on the GST fee review, the fee of a deferment request already made, an old-portal transfer payment or the fee of
--      a transfer application that stands, a hostel or transcript payment.
--
--  From V809:
--  1 · Every purpose of the catalogue that has a label is a destination but the wallet top-up (the wallet is credited by its own ledger
--      entry, which no correction writes; and a wallet payment is refused as a source already). Three kinds:
--        · the engine keeps an account — School fees, the GST fee, the Deferment fee, and now the SIWES registration fee (the fee the
--          Bursary published for the session, paid in one: REALLOC_SIWES_NOT_STATED, REALLOC_SIWES_PAID — one SIWES payment already stands
--          for the session — and REALLOC_SIWES_SHORT, as the GST fee's rules are). The payment comes to stand exactly as a SIWES payment
--          does, by the triggers that already follow a label (a registered SIWES course held unpaid stands on it);
--        · the payment is held as the student's open Summer credit in the session it is put on (a payment confirmed as a Summer payment
--          with no charge to pay is held the same way; it does not pay a Summer course by itself — the Bursary refunds it or moves it); the
--          identity card replacement fee counts at once, by its label, as the card's reader reads it — so the Bursary must have stated the
--          fee and the payment must cover it (REALLOC_ID_CARD_NOT_STATED, _SHORT);
--        · every other purpose is a classification: the payment is counted under it in the receipts and the reports, and the dialog says
--          the engine keeps no account of what is owed on it and that nothing is created for it (no hostel booking, no transcript
--          request, no library settlement, no transfer credit — the office that keeps those does that there).
--      Each purpose has a label the reports read back as that purpose (finance.reallocation_purpose_text; a purpose the Bursary adds later
--      has none until a migration gives it one, and is not offered); the nine purposes with no label rule of their own (the application,
--      admission checking and acceptance fees, which the categories read by kind only, and the screening, late school fees, course
--      registration, examination, hostel application and change of programme fees) are given one, precise enough to touch no label already
--      on record (finance.payment_category: checked on the live-shaped copy).
--  2 · The refusals on a payment something stands on become what the Bursary is told, not what stops it, for the three families the
--      University named — the correction says what the payment stood behind and records it in the correction's flags:
--        · an old-portal GST payment reconciled, and a GST payment the Bursary decided on the review — the GST readers count a payment by
--          its label alone, so the reconciliation and the decision are left as they stand and read again if the payment is moved back;
--        · the fee of a deferment request — the request, made or only opened, keeps its record of the fee (a draft can be submitted only on
--          a confirmed fee, so a fee set aside would strand it: the rule is the University's, the correction does not touch the request);
--        · an old-portal transfer payment, or the fee of an inter-departmental transfer application that has not been completed — the
--          transfer counts a payment by its link, whatever its label says, so the correction sets the link aside (people.transfer_payment,
--          and the old-portal list's row, which reads NOT_COUNTED), keeps it in the correction (before_state.detached) and a reversal puts
--          it back; a transfer fee that only changes session keeps its link, an old-portal one is set aside whatever it becomes.
--      Kept as refusals, because the money is spent or something stands on the payment that no label can free: a payment refunded,
--      reversed, from or into the wallet, a gateway test, merged, archived, unverified; an old-portal outstanding payment already
--      credited to the wallet; a SIWES fee a registered SIWES course stands on; a SIWES or Summer credit the Bursar settled; Summer
--      courses a payment has paid; a bank check open on a SIWES payment; a hostel bed or a transcript request the payment paid (a payment
--      whose label a correction put on is no longer refused, so it can be put back); a replacement identity card printed on a payment
--      (one payment, one card); a carried-forward overpayment record (not money received, as the archive desk reads it); and, as V727
--      keeps it, a transfer already completed (a completed transfer keeps what paid for it).
--  3 · The check tells the officer, before the correction is made, what the payment stood behind and what the destination does not do
--      (warnings), and whether a ledger journal will be posted (ledger); a SIWES payment leaving reads the fee as paid as the session
--      still holds it; locks are taken in one order (the student's SIWES sessions by name, then the payment's own, then the student's
--      old-portal transfers lock, before the payment's row).
--
--  Each function is restated in place by presence (the way of V729): the migration refuses to run unless every text it replaces is there
--  exactly once, so a later change to any of them is never undone by this file. Each statement on finance.payment_category makes the
--  reports' memo of labels again (eight seconds on the live-shaped copy), so there are two of them.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'V809: every purpose a destination of a payment correction', true);

-- ── 0 · the restating helper: every anchor exactly once, or nothing is written ─────────────────────────────────────────────────
CREATE FUNCTION pg_temp.v809_restate(p_fn regprocedure, p_pairs text[]) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE d text := replace(pg_get_functiondef(p_fn), E'\r', ''); i int; a text; b text; n int;
BEGIN
    FOR i IN 1 .. cardinality(p_pairs) BY 2 LOOP
        a := replace(p_pairs[i], E'\r', ''); b := replace(p_pairs[i + 1], E'\r', '');
        n := (length(d) - length(replace(d, a, ''))) / length(a);
        IF n <> 1 THEN
            RAISE EXCEPTION 'V809: % is not as it was left (anchor % is there % times, once expected: %)', p_fn, (i + 1) / 2, n, left(a, 90);
        END IF;
        d := replace(d, a, b);
    END LOOP;
    EXECUTE d;
END $f$;

-- ── 1 · the labels the reports read back as their purpose ──────────────────────────────────────────────────────────────────────────
-- the three kind-only categories gain a label rule (a label that begins "<name> fee" and then a space or ends: no old-portal label does)
-- (each statement on this table makes the reports' memo of labels again: eight seconds on the live-shaped copy, so two statements, not four)
UPDATE finance.payment_category
   SET pattern = CASE code WHEN 'APPLICATION' THEN '^application fee( |$)'
                           WHEN 'CHECKING'    THEN '^admission status checking fee( |$)'
                           WHEN 'ACCEPTANCE'  THEN '^acceptance fee( |$)' END
 WHERE code IN ('APPLICATION', 'CHECKING', 'ACCEPTANCE') AND pattern IS NULL;
-- the six purposes with no category at all
INSERT INTO finance.payment_category (code, label, kinds, pattern, ord, revenue, active, purpose)
SELECT v.code, v.label, '{}', v.pattern, v.ord, true, true, v.purpose
  FROM (VALUES
        ('SCREENING',           'Screening fee',               '^screening fee( |$)',               111, 'SCREENING_FEE'),
        ('LATE_SCHOOL_FEES',    'Late school fees',            '^late school fees( |$)',            112, 'LATE_SCHOOL_FEES'),
        ('COURSE_REGISTRATION', 'Course registration fee',     '^course registration fee( |$)',     113, 'COURSE_REGISTRATION'),
        ('EXAMINATION',         'Examination fee',             '^examination fee( |$)',             114, 'EXAMINATION'),
        ('HOSTEL_APPLICATION',  'Hostel application fee',      '^hostel application fee( |$)',      115, 'HOSTEL_APPLICATION'),
        ('CHANGE_OF_PROGRAMME', 'Change of programme fee',     '^change of programme fee( |$)',     116, 'CHANGE_OF_PROGRAMME')) v(code, label, pattern, ord, purpose)
 WHERE NOT EXISTS (SELECT 1 FROM finance.payment_category c WHERE c.code = v.code);

-- ── 2 · the label of every purpose ─────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION finance.reallocation_purpose_text(p_code text, p_session text, p_semester integer)
RETURNS text LANGUAGE sql IMMUTABLE AS $f$
    SELECT CASE p_code
        WHEN 'SCHOOL_FEES' THEN 'School fees ' || p_session || CASE p_semester WHEN 1 THEN ' · first semester' WHEN 2 THEN ' · second semester' ELSE '' END
        WHEN 'GST_FEE' THEN 'GST fee ' || p_session
        WHEN 'DEFERMENT_FEE' THEN 'Deferment application fee'
        -- V809: the labels the doors of the portal write for the purpose where one exists, else the catalogue's name
        WHEN 'SIWES_FEE' THEN 'SIWES registration fee ' || p_session
        WHEN 'SUMMER_SEMESTER' THEN 'Summer semester fees, ' || p_session
        WHEN 'ID_CARD' THEN 'Identity card replacement fee'
        WHEN 'HOSTEL_FEE' THEN 'Hostel accommodation ' || p_session
        WHEN 'HOSTEL_DAMAGE' THEN 'Hostel accommodation damage ' || p_session
        WHEN 'HOSTEL_APPLICATION' THEN 'Hostel application fee ' || p_session
        WHEN 'TRANSCRIPT_FEE' THEN 'Transcript fee ' || p_session
        WHEN 'LIBRARY_FINE' THEN 'Library fine ' || p_session
        WHEN 'TRANSFER_FEE' THEN 'Inter-departmental transfer fee ' || p_session
        WHEN 'EPS_FEE' THEN 'EPS fee ' || p_session
        WHEN 'LATE_REGISTRATION' THEN 'Late registration fee ' || p_session
        WHEN 'CERTIFICATE_FEE' THEN 'Certificate fee ' || p_session
        WHEN 'CONVOCATION_FEE' THEN 'Convocation fee ' || p_session
        WHEN 'APPLICATION' THEN 'Application fee ' || p_session
        WHEN 'ADMISSION_STATUS_CHECK' THEN 'Admission status checking fee ' || p_session
        WHEN 'ACCEPTANCE_FEE' THEN 'Acceptance fee ' || p_session
        WHEN 'SCREENING_FEE' THEN 'Screening fee ' || p_session
        WHEN 'LATE_SCHOOL_FEES' THEN 'Late school fees ' || p_session
        WHEN 'COURSE_REGISTRATION' THEN 'Course registration fee ' || p_session
        WHEN 'EXAMINATION' THEN 'Examination fee ' || p_session
        WHEN 'CHANGE_OF_PROGRAMME' THEN 'Change of programme fee ' || p_session
        WHEN 'OTHER' THEN 'Other payment ' || p_session END
$f$;
COMMENT ON FUNCTION finance.reallocation_purpose_text(text, text, integer) IS
  'The label a payment corrected onto a purpose carries (V649; V809 for every purpose but the wallet top-up): the one the reports and the readers of the purpose read back as that purpose.';

-- ── 3 · the destinations: every purpose that has a label, but the wallet top-up ───────────────────────────────────────────────
-- (a purpose the Bursary adds later has no label until a migration gives it one, so it is not offered: finance.reallocation_purpose_text)
CREATE OR REPLACE FUNCTION finance.reallocation_destinations()
RETURNS TABLE(code text, label text, supported boolean, how text) LANGUAGE sql STABLE AS $f$
    SELECT p.code, p.label, p.code <> 'WALLET_TOP_UP' AND finance.reallocation_purpose_text(p.code, '2000/2001', NULL) IS NOT NULL,
           CASE
               WHEN p.code = 'SCHOOL_FEES' THEN 'Counts towards the session''s school fees; any balance is paid through the normal payment page'
               WHEN p.code = 'GST_FEE' THEN 'Pays the session''s GST fee (and EPS, where the GST fee covers it); the payment must cover what is left of the fee'
               WHEN p.code = 'DEFERMENT_FEE' THEN 'Pays the deferment application fee; the payment must cover the fee'
               WHEN p.code = 'SIWES_FEE' THEN 'Pays the session''s SIWES registration fee (one payment covers every SIWES course of the session); the Bursary must have published the fee and the payment must cover it'
               WHEN p.code = 'SUMMER_SEMESTER' THEN 'Held as the student''s open Summer credit for the session, as a Summer payment no charge uses is; it does not pay a Summer course by itself (the Bursary refunds it on the Summer credits desk, or moves it)'
               WHEN p.code = 'ID_CARD' THEN 'Counts as the student''s identity card replacement fee: the Bursary must have stated the fee, the payment must cover it, and one payment pays one card'
               WHEN p.code = 'WALLET_TOP_UP' THEN 'The wallet is credited by its own ledger entry, never by a correction; a payment is not moved onto it here'
               WHEN p.code IN ('HOSTEL_FEE', 'HOSTEL_DAMAGE', 'HOSTEL_APPLICATION') THEN
                    'Counted as ' || p.label || ' in the receipts and the reports; no account is kept of what is owed on it and no hostel booking, charge or application is created or settled by a correction'
               WHEN p.code = 'TRANSCRIPT_FEE' THEN 'Counted as a transcript fee in the receipts and the reports; no transcript request is created or marked paid by a correction'
               WHEN p.code = 'LIBRARY_FINE' THEN 'Counted as a library fine in the receipts and the reports; no loan''s fine is settled by a correction'
               WHEN p.code = 'TRANSFER_FEE' THEN 'Counted as an inter-departmental transfer fee in the receipts and the reports; no transfer application is credited by a correction (the old-portal transfers desk and the application''s own fee do that)'
               WHEN finance.reallocation_purpose_text(p.code, '2000/2001', NULL) IS NULL THEN 'This purpose has no label the portal reads yet; a payment is not moved onto it here'
               ELSE 'Counted as ' || p.label || ' in the receipts and the reports; the engine keeps no account of what is owed on it' END
      FROM finance.payment_purpose p
     WHERE p.active AND p.code <> 'GATEWAY_TEST'
     ORDER BY p.ord, p.code
$f$;
COMMENT ON FUNCTION finance.reallocation_destinations() IS
  'The purposes of the catalogue a payment may be corrected onto, and how each counts (V649; V809: every one that has a label but the wallet top-up).';

-- ── 4 · the SIWES registration fee has an account ──────────────────────────────────────────────────────────────────────────────────
SELECT pg_temp.v809_restate('finance.reallocation_account(uuid,text,text,uuid)'::regprocedure, ARRAY[
    $a$    END IF;
    RETURN NULL;$a$,
    $b$    ELSIF p_code = 'SIWES_FEE' THEN   -- V809: the fee the Bursary published for the session, one standing payment covering it
        v_fee := coalesce(finance.siwes_fee_for(p_session), 0);
        SELECT coalesce(max(x.amount), 0) INTO v_held FROM finance.siwes_standing(p_student, p_session) x
         WHERE NOT x.open_credit AND x.reference_id IS DISTINCT FROM p_exclude;
        RETURN jsonb_build_object('code', p_code, 'kind', 'SINGLE_FEE', 'stated', finance.siwes_fee_for(p_session) IS NOT NULL, 'fee', v_fee, 'paid', v_held,
            'balance', greatest(v_fee - v_held, 0), 'held', v_held > 0);
    END IF;
    RETURN NULL;$b$]);

-- ── 5 · the check ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
SELECT pg_temp.v809_restate('finance.payment_reallocation_check(uuid,text,text,integer,uuid,text)'::regprocedure, ARRAY[
    -- what the Bursary is told (warnings) beside what refuses
    $a$        v_prog record;
BEGIN
    SELECT * INTO r FROM finance.payment_reference WHERE id = p_payment;$a$,
    $b$        v_prog record; warnings text[] := '{}'; v_xw_always text; v_xw_unless text;   -- V809: what the Bursary is told of a payment something stands on, which no longer refuses it
BEGIN
    SELECT * INTO r FROM finance.payment_reference WHERE id = p_payment;$b$,
    $a$        refusals := refusals || 'REALLOC_LINKED: the payment is reconciled as an old-portal GST payment (Old GST Payments)'::text;$a$,
    $b$        warnings := warnings || 'LINKED_GST_RECONCILED: the payment is reconciled as an old-portal GST payment (Old GST Payments); that reconciliation is left as it stands'::text;$b$,
    $a$        refusals := refusals || 'REALLOC_LINKED: the Bursary has decided this GST payment (kept or refunded) on the GST fee review'::text;$a$,
    $b$        warnings := warnings || ('LINKED_GST_DECIDED: the Bursary decided this GST payment on the GST fee review ('
            || coalesce((SELECT CASE x.decision WHEN 'KEEP' THEN 'kept' ELSE 'to be refunded' END FROM finance.gst_payment_review x WHERE x.reference = r.reference), 'decided')
            || '); that decision is left as it stands');$b$,
    -- the fee of a deferment request: it stays with the request (a draft, once opened, can be submitted only on a confirmed fee: set aside, it could never be)
    $a$        refusals := refusals || 'REALLOC_LINKED: the payment is the fee of a deferment request already made'::text;$a$,
    $b$        warnings := warnings || 'LINKED_DEFERMENT_REQUEST: the payment is the fee of a deferment request already made or opened; the request stands and keeps its record of the fee, which the correction does not touch'::text;$b$,
    -- an inter-departmental transfer: a completed transfer keeps what paid for it (V727); every other link is set aside, and said
    $a$    IF EXISTS (SELECT 1 FROM people.legacy_transfer_payment l WHERE l.payment_id = r.id AND l.status IN ('LINKED', 'AWAITING_APPLICATION', 'USED')) THEN
        refusals := refusals || 'REALLOC_LINKED: the payment is an old-portal inter-departmental transfer payment that counts toward a transfer (Old-portal transfers); it is decided there first'::text;
    END IF;$a$,
    $b$    IF EXISTS (SELECT 1 FROM people.legacy_transfer_payment l WHERE l.payment_id = r.id
                  AND (l.status = 'USED' OR (l.status = 'LINKED' AND EXISTS (SELECT 1 FROM people.transfer_application a WHERE a.id = l.application_id AND a.state = 'EFFECTED')))) THEN
        refusals := refusals || 'REALLOC_LINKED: the payment paid for an inter-departmental transfer already completed (Old-portal transfers); a completed transfer keeps what paid for it'::text;
    ELSIF EXISTS (SELECT 1 FROM people.legacy_transfer_payment l WHERE l.payment_id = r.id AND l.status IN ('LINKED', 'AWAITING_APPLICATION')) THEN
        v_xw_always := 'LINKED_TRANSFER: the payment is an old-portal inter-departmental transfer payment that counts toward a transfer (Old-portal transfers); the correction sets that link aside, so the transfer no longer counts it (a reversal puts it back)';
    END IF;$b$,
    $a$    SELECT t.id, t.state INTO v_ta FROM people.transfer_application t
     WHERE (t.fee_reference = r.reference OR t.id IN (SELECT tp.application_id FROM people.transfer_payment tp WHERE tp.payment_id = r.id)) AND t.state IN ('APPLIED', 'FROM_OK', 'TO_OK', 'REG_OK', 'APPROVED', 'RECOMMENDED', 'EFFECTED') LIMIT 1;
    IF v_ta.id IS NOT NULL THEN
        refusals := refusals || ('REALLOC_LINKED: the payment is the fee of an inter-departmental transfer application that stands (' || lower(replace(v_ta.state, '_', ' '))
                                 || '); it is withdrawn first');
    END IF;$a$,
    $b$    SELECT t.id, t.state INTO v_ta FROM people.transfer_application t
     WHERE (t.fee_reference = r.reference OR t.id IN (SELECT tp.application_id FROM people.transfer_payment tp WHERE tp.payment_id = r.id))
     ORDER BY (t.state = 'EFFECTED') DESC, (t.state IN ('APPLIED', 'FROM_OK', 'TO_OK', 'REG_OK', 'APPROVED', 'RECOMMENDED')) DESC LIMIT 1;
    IF v_ta.id IS NOT NULL AND v_ta.state = 'EFFECTED' THEN   -- V727: a completed transfer keeps what paid for it
        refusals := refusals || 'REALLOC_LINKED: the payment is the fee of an inter-departmental transfer already completed; a completed transfer keeps what paid for it'::text;
    ELSIF v_ta.id IS NOT NULL THEN
        v_xw_unless := 'LINKED_TRANSFER: the payment is the fee of an inter-departmental transfer application (' || lower(replace(v_ta.state, '_', ' '))
                       || '); the correction sets that link aside, so the application no longer counts the payment and its fee reads unpaid until it is paid again (a reversal puts it back)';
        IF EXISTS (SELECT 1 FROM people.transfer_payment tp WHERE tp.payment_id = r.id AND tp.source = 'OLD_PORTAL') THEN v_xw_always := coalesce(v_xw_always, v_xw_unless); END IF;
    END IF;$b$,
    -- a replacement identity card printed on a payment is that payment's (one payment, one card); a carried-forward credit is not money received
    $a$    IF EXISTS (SELECT 1 FROM finance.payment_swap x WHERE x.payment_id = r.id AND x.status = 'PENDING_APPROVAL') THEN$a$,
    $b$    IF EXISTS (SELECT 1 FROM credentials.identity_card c WHERE c.replacement_payment_id = r.id) THEN   -- V809: one payment, one card
        refusals := refusals || 'REALLOC_LINKED: the payment paid for a replacement identity card printed on it; it is not moved'::text;
    END IF;
    IF r.channel = 'CARRIED' THEN   -- V809: the record of an overpayment carried from an earlier session is not money received (as the archive desk reads it, V670)
        refusals := refusals || 'REALLOC_CARRIED: the record is an overpayment carried from an earlier session, not money received; the overpayment decision is set aside instead'::text;
    END IF;
    IF EXISTS (SELECT 1 FROM finance.payment_swap x WHERE x.payment_id = r.id AND x.status = 'PENDING_APPROVAL') THEN$b$,
    -- a payment whose hostel or transcript label a correction put on has no request behind it
    $a$    IF r.channel IS DISTINCT FROM 'Legacy' AND r.purpose ~* '^(hostel accommodation|transcript)' THEN$a$,
    $b$    IF r.channel IS DISTINCT FROM 'Legacy' AND r.purpose ~* '^(hostel accommodation|transcript)'
       AND NOT EXISTS (SELECT 1 FROM finance.payment_reallocation x WHERE x.payment_id = r.id AND x.status = 'COMPLETED' AND x.kind = 'REALLOCATION'
                          AND x.to_purpose = r.purpose) THEN   -- V809: the label a correction put on is no request's$b$,
    -- the SIWES and identity card fees' rules, and what a destination without an account of its own is told
    $a$                END IF;
            END IF;
        END IF;
        -- V781: an overpayment decision is taken on the session's school fees as they stood: the payment leaves only while what is paid above the$a$,
    $b$                END IF;
            ELSIF v_code = 'SIWES_FEE' THEN   -- V809: the fee the Bursary published, paid in one, one payment for the session
                IF NOT (v_dst->>'stated')::boolean OR v_fee <= 0 THEN
                    refusals := refusals || ('REALLOC_SIWES_NOT_STATED: the Bursary has published no SIWES registration fee for ' || v_session);
                ELSIF (v_dst->>'held')::boolean THEN
                    refusals := refusals || ('REALLOC_SIWES_PAID: a SIWES registration fee already stands for ' || v_session || '; one payment covers every SIWES course of the session');
                ELSIF r.amount < v_fee THEN
                    refusals := refusals || ('REALLOC_SIWES_SHORT: the SIWES registration fee is paid in one: NGN ' || to_char(v_fee, 'FM999,999,999,990.00')
                                             || ' is due and this payment is NGN ' || to_char(r.amount, 'FM999,999,999,990.00'));
                END IF;
            ELSIF v_code = 'ID_CARD' THEN   -- V809: the card's reader counts any payment of the label, so the fee and the amount are judged here
                IF coalesce(credentials.id_card_replacement_fee(), 0) <= 0 THEN
                    refusals := refusals || 'REALLOC_ID_CARD_NOT_STATED: the Bursary has stated no identity card replacement fee'::text;
                ELSIF r.amount < credentials.id_card_replacement_fee() THEN
                    refusals := refusals || ('REALLOC_ID_CARD_SHORT: the identity card replacement fee is paid in one: NGN ' || to_char(credentials.id_card_replacement_fee(), 'FM999,999,999,990.00')
                                             || ' is due and this payment is NGN ' || to_char(r.amount, 'FM999,999,999,990.00'));
                END IF;
            END IF;
            IF v_code = 'SUMMER_SEMESTER' THEN
                warnings := warnings || 'DESTINATION_SUMMER_CREDIT: the payment is held as the student''s open Summer credit for the session, as a Summer payment no charge uses is; it does not pay a Summer course by itself (the Bursary refunds it on the Summer credits desk, or moves it), and a Summer course already paid is not changed'::text;
            ELSIF v_code IN ('HOSTEL_FEE', 'HOSTEL_DAMAGE', 'HOSTEL_APPLICATION', 'TRANSCRIPT_FEE', 'LIBRARY_FINE', 'TRANSFER_FEE') AND v_code <> v_from_code THEN   -- (a payment already of the purpose keeps its record)
                warnings := warnings || ('DESTINATION_NO_RECORD: the payment is counted as ' || v_text || ' in the receipts and the reports, but no '
                    || CASE v_code WHEN 'TRANSCRIPT_FEE' THEN 'transcript request' WHEN 'LIBRARY_FINE' THEN 'library fine' WHEN 'TRANSFER_FEE' THEN 'transfer application'
                                   ELSE 'hostel booking, charge or application' END
                    || ' is created or settled by a correction; the office that keeps it finishes it there');
            END IF;
        END IF;
        -- V781: an overpayment decision is taken on the session's school fees as they stood: the payment leaves only while what is paid above the$b$,
    -- a SIWES payment leaving: what the session holds without it is read, not worked out (a second payment is a credit that holds nothing)
    $a$        v_src_after := (v_src->>'paid')::numeric - CASE WHEN r.confirmed_at IS NOT NULL THEN r.amount ELSE 0 END;$a$,
    $b$        v_src_after := CASE WHEN v_from_code = 'SIWES_FEE'
                            THEN (finance.reallocation_account(s.id, v_from_code, r.session, r.id)->>'paid')::numeric
                            ELSE (v_src->>'paid')::numeric - CASE WHEN r.confirmed_at IS NOT NULL THEN r.amount ELSE 0 END END;$b$,
    -- the transfer's link is told when it will be set aside: always for an old-portal one, otherwise unless the payment stays a transfer fee
    $a$    -- the obligation the payment leaves
    v_src := finance.reallocation_account(s.id, v_from_code, r.session, NULL);$a$,
    $b$    IF v_xw_always IS NOT NULL THEN
        warnings := warnings || v_xw_always;
    ELSIF v_xw_unless IS NOT NULL AND coalesce(v_code, '') <> 'TRANSFER_FEE' THEN
        warnings := warnings || v_xw_unless;
    END IF;
    -- the obligation the payment leaves
    v_src := finance.reallocation_account(s.id, v_from_code, r.session, NULL);$b$,
    -- the ledger: whether the correction posts a journal, said before it is made
    $a$    RETURN jsonb_build_object('ok', cardinality(refusals) = 0, 'refusals', to_jsonb(refusals),$a$,
    $b$    RETURN jsonb_build_object('ok', cardinality(refusals) = 0, 'refusals', to_jsonb(refusals), 'warnings', to_jsonb(warnings),
        'ledger', CASE WHEN v_text IS NULL THEN NULL ELSE jsonb_build_object(
                      'posted', EXISTS (SELECT 1 FROM finance.gl_journal g WHERE g.source_type = 'PAYMENT' AND g.source_ref = r.reference AND g.status = 'POSTED'),
                      'from', finance.gl_income_account(finance.payment_category(r.purpose)), 'to', finance.gl_income_account(finance.payment_category(v_text)),
                      'moves', EXISTS (SELECT 1 FROM finance.gl_journal g WHERE g.source_type = 'PAYMENT' AND g.source_ref = r.reference AND g.status = 'POSTED')
                               AND (finance.gl_income_account(finance.payment_category(r.purpose)) <> finance.gl_income_account(finance.payment_category(v_text))
                                    OR r.session <> v_session)) END,$b$]);

-- ── 6 · the decision ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
SELECT pg_temp.v809_restate('finance.decide_payment_reallocation(uuid,text,text,boolean)'::regprocedure, ARRAY[
    $a$        v_same boolean; v_fee numeric; v_student people.student; v_balance numeric; v_surplus numeric; v_dfee numeric;
BEGIN$a$,
    $b$        v_same boolean; v_fee numeric; v_student people.student; v_balance numeric; v_surplus numeric; v_dfee numeric;
        v_detached jsonb := '[]'::jsonb; v_prev jsonb; tp record; e jsonb;   -- V809
BEGIN$b$,
    -- locks, in one order everywhere: the student's SIWES sessions by name (a correction onto or off the SIWES fee, or between two sessions of it, and the
    -- opposite one of the same student, never wait on each other), the payment's own SIWES session (V762), then the student's transfer lock; all before the
    -- payment's row
    $a$    PERFORM finance.siwes_lock_payment(x.payment_id);   -- V762: a SIWES payment's student SIWES lock before its row$a$,
    $b$    IF x.to_purpose_code = 'SIWES_FEE' OR finance.is_siwes_purpose(x.from_purpose) THEN   -- V809
        PERFORM finance.siwes_lock(x.student_id, least(x.from_session, x.to_session));
        IF x.from_session <> x.to_session THEN PERFORM finance.siwes_lock(x.student_id, greatest(x.from_session, x.to_session)); END IF;
    END IF;
    PERFORM finance.siwes_lock_payment(x.payment_id);   -- V762: a SIWES payment's student SIWES lock before its row
    IF EXISTS (SELECT 1 FROM people.transfer_payment t WHERE t.payment_id = x.payment_id)
       OR EXISTS (SELECT 1 FROM people.legacy_transfer_payment l WHERE l.payment_id = x.payment_id) THEN
        PERFORM pg_advisory_xact_lock(hashtext('legacy-transfer:' || x.student_id::text));   -- V809: as the old-portal transfers' own writers (V727) take it
    END IF;$b$,
    -- what counts the payment whatever its label says is set aside first; what the payment becomes is made after the label
    $a$    -- the payment counts towards the purpose and session it was meant for; nothing else of it changes
    UPDATE finance.payment_reference SET purpose = x.to_purpose, session = x.to_session WHERE id = r.id;$a$,
    $b$    -- V809: an inter-departmental transfer counts a payment by its link, whatever its label says: a payment leaving the transfer fee (an old-portal
    -- one, whatever it becomes) is set aside from the transfer and from the old-portal list, kept in the correction so that a reversal puts it back
    FOR tp IN SELECT t.* FROM people.transfer_payment t WHERE t.payment_id = r.id AND (x.to_purpose_code <> 'TRANSFER_FEE' OR t.source = 'OLD_PORTAL') LOOP
        v_detached := v_detached || jsonb_build_object('kind', 'TRANSFER_PAYMENT', 'row', to_jsonb(tp));
    END LOOP;
    DELETE FROM people.transfer_payment WHERE payment_id = r.id AND (x.to_purpose_code <> 'TRANSFER_FEE' OR source = 'OLD_PORTAL');
    FOR tp IN SELECT l.* FROM people.legacy_transfer_payment l WHERE l.payment_id = r.id AND l.status IN ('LINKED', 'AWAITING_APPLICATION') LOOP
        v_detached := v_detached || jsonb_build_object('kind', 'LEGACY_TRANSFER_PAYMENT', 'row', to_jsonb(tp));
    END LOOP;
    UPDATE people.legacy_transfer_payment
       SET status = 'NOT_COUNTED', application_id = NULL, match_method = NULL,
           reason = 'Moved by payment correction ' || x.realloc_ref || ': it now counts as ' || x.to_purpose
     WHERE payment_id = r.id AND status IN ('LINKED', 'AWAITING_APPLICATION');

    -- the payment counts towards the purpose and session it was meant for; nothing else of it changes
    UPDATE finance.payment_reference SET purpose = x.to_purpose, session = x.to_session WHERE id = r.id;
    -- V809: a payment put on the Summer Semester of a session is held as the student's open Summer credit there (as one confirmed with no charge to pay
    -- is); one held for another session was settled as moved by the trigger that follows the payment, and is not the credit of this one
    IF x.to_purpose_code = 'SUMMER_SEMESTER'
       AND NOT EXISTS (SELECT 1 FROM registration.summer_credit c WHERE c.reference_id = r.id AND c.session = x.to_session AND c.state = 'OPEN') THEN
        INSERT INTO registration.summer_credit (student_id, session, reference_id, amount, note)
        VALUES (x.student_id, x.to_session, r.id, r.amount, 'Held by payment correction ' || x.realloc_ref);
    END IF;
    -- V809: a reversal puts back what its correction set aside (a link whose application has gone is not)
    IF x.kind = 'REVERSAL' THEN
        SELECT c.before_state->'detached' INTO v_prev FROM finance.payment_reallocation c WHERE c.id = x.reverses;
        FOR e IN SELECT j FROM jsonb_array_elements(coalesce(v_prev, '[]'::jsonb)) j LOOP
            IF e->>'kind' = 'TRANSFER_PAYMENT' AND EXISTS (SELECT 1 FROM people.transfer_application a WHERE a.id = (e->'row'->>'application_id')::uuid) THEN
                INSERT INTO people.transfer_payment
                SELECT * FROM jsonb_populate_record(NULL::people.transfer_payment, e->'row')
                ON CONFLICT (payment_id) DO NOTHING;
            ELSIF e->>'kind' = 'LEGACY_TRANSFER_PAYMENT' THEN
                UPDATE people.legacy_transfer_payment l
                   SET status = e->'row'->>'status', match_method = e->'row'->>'match_method', reason = e->'row'->>'reason',
                       application_id = CASE WHEN EXISTS (SELECT 1 FROM people.transfer_application a WHERE a.id = (e->'row'->>'application_id')::uuid)
                                             THEN (e->'row'->>'application_id')::uuid END
                 WHERE l.payment_id = r.id AND l.status = 'NOT_COUNTED';
            END IF;
        END LOOP;
    END IF;$b$,
    -- the reconciliation of a payment that becomes a SIWES payment or a Summer credit
    $a$       OR (x.to_purpose_code = 'DEFERMENT_FEE' AND NOT EXISTS (SELECT 1 FROM people.deferment_fee f WHERE f.reference = x.reference AND f.state = 'CONFIRMED')) THEN$a$,
    $b$       OR (x.to_purpose_code = 'DEFERMENT_FEE' AND NOT EXISTS (SELECT 1 FROM people.deferment_fee f WHERE f.reference = x.reference AND f.state = 'CONFIRMED'))
       OR (x.to_purpose_code = 'SIWES_FEE' AND x.to_purpose_code <> x.from_purpose_code
           AND NOT EXISTS (SELECT 1 FROM finance.siwes_standing(x.student_id, x.to_session) s WHERE s.reference_id = r.id))   -- V809
       OR (x.to_purpose_code = 'SUMMER_SEMESTER'
           AND NOT EXISTS (SELECT 1 FROM registration.summer_credit c WHERE c.reference_id = r.id AND c.session = x.to_session AND c.state = 'OPEN')) THEN$b$,
    -- what the correction set aside is kept with it
    $a$           before_state = jsonb_build_object('source', v_src_before, 'destination', v_dst_before, 'received', v_cash_before),$a$,
    $b$           before_state = jsonb_build_object('source', v_src_before, 'destination', v_dst_before, 'received', v_cash_before, 'detached', v_detached),$b$,
    -- the flags: what the payment stood behind, what the correction set aside
    $a$    IF v_surplus > 0 THEN v_flags := v_flags || 'DESTINATION_OVERPAID'::text; END IF;$a$,
    $b$    IF v_surplus > 0 THEN v_flags := v_flags || 'DESTINATION_OVERPAID'::text; END IF;
    v_flags := v_flags || coalesce((SELECT array_agg(DISTINCT split_part(w, ':', 1)) FROM jsonb_array_elements_text(coalesce(chk->'warnings', '[]'::jsonb)) w), '{}'::text[]);   -- V809
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_detached) j WHERE j->>'kind' IN ('TRANSFER_PAYMENT', 'LEGACY_TRANSFER_PAYMENT')) THEN v_flags := v_flags || 'TRANSFER_LINK_SET_ASIDE'::text; END IF;$b$]);

COMMENT ON FUNCTION finance.payment_reallocation_check(uuid, text, text, integer, uuid, text) IS
  'The check of a payment correction (V649). V809: every purpose that has a label, but the wallet top-up, is a destination (the SIWES registration fee has an account of its own); what a payment stood behind, which no longer refuses it, comes back as warnings, and whether the correction posts a journal as ledger.';

COMMIT;
