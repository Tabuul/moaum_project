-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V804 · JUPEB: an old-portal payment of a fee already paid on this portal is put on the record as paid twice, owed back to the
--         student, and refunded by the Bursary
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 7 December 2026: "route the duplicate old-portal payments to refund". Since V803 the old portal's JUPEB
--  students pay the status checking fee, the acceptance fee and school fees on this portal; one who had in fact paid a fee on the old
--  portal has paid it twice once the old portal's payments are uploaded (V347). The upload listed that payment as "already stands paid
--  on the portal; nothing is posted twice" (EXISTS) and kept no trace of it: real money the student paid, off the record, with no way to
--  give it back.
--
--  1. The old-portal payments upload (jupeb.import_old_portal_payments, restated in full) judges a payment of a fee that already stands
--     paid on a payment made on this portal (the same fee; a full school fee against an instalment, either way) as OWED_BACK: it is put
--     on the record as money received — a confirmed jupeb.fee_reference of the new kind PAID_TWICE, on the channel 'Old portal', on
--     the day it was paid — which no fee reads (jupeb.school_fees, jupeb.paid_at and every reading of what a student has paid read the
--     six fee kinds by name), with its jupeb.legacy_payment row saying which fee it duplicated and the payment the fee stands on
--     (outcome OWED_BACK, duplicates). The whole of it is owed back: the fee stays exactly as the payments made here settle it (a
--     balance still owed is paid here as before). The student is told and gives the bank account on the Payments tab
--     (jupeb.refund_account, jupeb.give_refund_account); the Bursary raises the refund from the list of payments owed back
--     (jupeb.owed_back, jupeb.propose_owed_back_refund: never more than is still owed back on it, a second officer approves, as every
--     refund), and the student is told when it is paid (jupeb.claim_refund_paid). Nothing is refunded by the upload.
--  2. A fee is owed back once. What is not routed to refund, because nobody can tell from the file that money came in twice: a second
--     old-portal payment of a fee that stands on another old-portal payment, or on an earlier row of the same file, or already owed back;
--     a payment of the same fee, amount and day as one already on the record under another reference; a fee whose payment here already
--     has a refund raised at the desk — REVIEW, for the JUPEB Office to check with the bank and the old portal; a reference already on
--     the record, written another way (its letters and digits the same), under any student — EXISTS, as the same reference always was.
--     The rows of one call are judged against one another, and the upload locks each student it posts to. A reference drawn here and
--     confirmed only after the old portal's payment of the same fee was put on the record is the payment made twice (jupeb.confirm_fee).
--     The pair is one debt: the payment the fee stands on is not refunded at the desk while its payment made twice is owed back and the
--     student is in study (finance.jupeb_refund_refusal, at the proposal and the approval), what is raised on it counts against what is
--     owed back, and every route raising a refund on one payment waits for the others (finance.propose_refund).
--  3. A status the old portal wrote as "Unpaid", "Not successful", "Unconfirmed" or "Incomplete" was read as successful (the words
--     were looked for anywhere in it): success is now one of those words standing alone however it is separated, never with a word that
--     undoes it ("not", "pending", "reversed", "refunded", "no payment"). A payment that did not succeed is never posted, still less owed
--     back.
--  A payment owed back is left out of a withdrawal's refund claim (jupeb.refundable_payments): it is refunded on its own.
-- ════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════

SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'V804: an old-portal JUPEB payment of a fee already paid here is owed back and refunded', true);

-- ── 1 · the record of a payment made twice ────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE jupeb.fee_reference DROP CONSTRAINT IF EXISTS fee_reference_kind_check;
ALTER TABLE jupeb.fee_reference ADD CONSTRAINT fee_reference_kind_check
    CHECK (kind = ANY (ARRAY['APPLICATION', 'STATUS_CHECKING', 'ACCEPTANCE', 'SCHOOL_FIRST', 'SCHOOL_SECOND', 'SCHOOL_FULL', 'PAID_TWICE']));
COMMENT ON COLUMN jupeb.fee_reference.kind IS
  'The JUPEB fee a payment is for. V804: PAID_TWICE — an old-portal payment of a fee that already stood paid on this portal, money received and owed back to the student (jupeb.owed_back); it pays no fee.';

ALTER TABLE jupeb.legacy_payment ADD COLUMN IF NOT EXISTS outcome text NOT NULL DEFAULT 'POSTED';
ALTER TABLE jupeb.legacy_payment ADD COLUMN IF NOT EXISTS duplicates uuid REFERENCES jupeb.fee_reference(id);
-- the link kept on the payment made twice itself, whichever way it came (the old-payments upload, or a payment here confirmed after the
-- old portal's of the same fee was put on the record): the fee it duplicated and the payment that fee stands on
ALTER TABLE jupeb.fee_reference ADD COLUMN IF NOT EXISTS paid_twice_of text;
ALTER TABLE jupeb.fee_reference ADD COLUMN IF NOT EXISTS duplicates uuid REFERENCES jupeb.fee_reference(id);
DO $v804_ck2$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_jupeb_fee_paid_twice' AND conrelid = 'jupeb.fee_reference'::regclass) THEN
        ALTER TABLE jupeb.fee_reference ADD CONSTRAINT ck_jupeb_fee_paid_twice
            CHECK ((kind = 'PAID_TWICE') = (paid_twice_of IS NOT NULL) AND (kind = 'PAID_TWICE') = (duplicates IS NOT NULL)
                   AND (paid_twice_of IS NULL OR paid_twice_of IN ('APPLICATION', 'STATUS_CHECKING', 'ACCEPTANCE', 'SCHOOL_FIRST', 'SCHOOL_SECOND', 'SCHOOL_FULL')));
    END IF;
END $v804_ck2$;
CREATE INDEX IF NOT EXISTS ix_jupeb_fee_duplicates ON jupeb.fee_reference (duplicates) WHERE duplicates IS NOT NULL;
COMMENT ON COLUMN jupeb.fee_reference.paid_twice_of IS 'V804: of a payment made twice (PAID_TWICE), the fee it duplicated.';
COMMENT ON COLUMN jupeb.fee_reference.duplicates IS 'V804: of a payment made twice (PAID_TWICE), the payment the fee stands on.';
DO $v804_ck$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_jupeb_legacy_outcome' AND conrelid = 'jupeb.legacy_payment'::regclass) THEN
        ALTER TABLE jupeb.legacy_payment ADD CONSTRAINT ck_jupeb_legacy_outcome
            CHECK (outcome IN ('POSTED', 'OWED_BACK') AND (outcome = 'OWED_BACK') = (duplicates IS NOT NULL));
    END IF;
END $v804_ck$;
COMMENT ON COLUMN jupeb.legacy_payment.outcome IS
  'V804: POSTED — the old-portal payment pays its fee (kind); OWED_BACK — the fee already stood paid on this portal when it was uploaded: put on the record as PAID_TWICE and owed back to the student (duplicates: the payment the fee stands on).';
COMMENT ON COLUMN jupeb.legacy_payment.duplicates IS 'V804: for a payment owed back, the confirmed payment on this portal its fee stands on.';

-- the account a payment owed back is refunded into: the student's, given on the JUPEB portal (a withdrawal's claim keeps its own)
CREATE TABLE IF NOT EXISTS jupeb.refund_account (
    application_id uuid PRIMARY KEY REFERENCES jupeb.application(id),
    bank_name      text NOT NULL CHECK (length(btrim(bank_name)) BETWEEN 2 AND 120),
    account_name   text NOT NULL CHECK (length(btrim(account_name)) BETWEEN 2 AND 200),
    account_number text NOT NULL CHECK (account_number ~ '^[0-9]{10}$'),
    given_at       timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE jupeb.refund_account IS
  'V804: the bank account a JUPEB student gives for the refund of a payment owed back (paid twice); checked against the bank list as a claim''s is (jupeb.trg_claim_account_checked), copied onto each refund raised to it.';
DO $v804_tbl$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_refund_account_checked' AND tgrelid = 'jupeb.refund_account'::regclass) THEN
        CREATE TRIGGER trg_refund_account_checked BEFORE INSERT OR UPDATE OF bank_name, account_number ON jupeb.refund_account
            FOR EACH ROW EXECUTE FUNCTION jupeb.trg_claim_account_checked();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_jupeb_refund_account' AND tgrelid = 'jupeb.refund_account'::regclass) THEN
        PERFORM audit.attach('jupeb.refund_account');
    END IF;
END $v804_tbl$;
GRANT SELECT ON jupeb.refund_account TO app_auditor;
GRANT SELECT, INSERT, UPDATE ON jupeb.refund_account TO app_admissions, app_finance;

-- ── 2 · the old-portal payments upload ────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION jupeb.import_old_portal_payments(p_rows jsonb, p_dmy boolean, p_commit boolean, p_file text, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE r jsonb; out_rows jsonb := '[]'::jsonb; n_valid int := 0; n_invalid int := 0; n_exists int := 0; n_review int := 0; n_applied int := 0; n_owed int := 0;
        v_row int; v_app jupeb.application; v_appno text; v_ref text; v_norm text; v_purpose text; v_kind text; v_amount numeric; v_date date; v_status text;
        v_state text; v_reason text; v_seen text[] := '{}'; v_batch text; v_fee uuid; v_fee_ref text; v_amount_raw text; v_total numeric;
        v_settle jupeb.fee_reference; v_twin text; v_same text; v_in_file boolean; v_posted text[] := '{}'; v_fee_words text; v_owed text; v_refunded text;
BEGIN
    IF p_commit THEN v_batch := jupeb.batch_ref('OLD_PORTAL_PAYMENTS'); END IF;
    FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) LOOP
        v_row := nullif(r->>'row', '')::int;
        v_appno := upper(btrim(coalesce(r->>'appNo', '')));
        v_ref := btrim(coalesce(r->>'reference', ''));
        v_norm := upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'));
        v_purpose := btrim(coalesce(r->>'purpose', ''));
        v_status := btrim(regexp_replace(upper(coalesce(r->>'status', '')), '[^A-Z0-9]+', ' ', 'g'));   -- V804: "PAYMENT_SUCCESSFUL" reads as two words
        v_amount_raw := regexp_replace(coalesce(r->>'amount', ''), '[^0-9.]', '', 'g');
        v_amount := CASE WHEN v_amount_raw ~ '^[0-9]+(\.[0-9]+)?$' THEN v_amount_raw::numeric END;
        BEGIN v_date := jupeb.legacy_date(r->>'date', p_dmy); EXCEPTION WHEN others THEN v_date := NULL; END;
        v_kind := coalesce(nullif(upper(btrim(coalesce(r->>'kind', ''))), ''), jupeb.legacy_kind(v_purpose || ' ' || coalesce(r->>'semester', '')));
        v_app := NULL;
        SELECT * INTO v_app FROM jupeb.application a
         WHERE (upper(a.application_no) = v_appno OR upper(a.legacy_ref) = v_appno) AND v_appno <> ''
         ORDER BY (upper(a.legacy_ref) = v_appno) DESC, a.created_at DESC LIMIT 1;
        -- V804: the upload locks the student it judges, so two uploads, or an upload and itself, see each other's postings
        IF p_commit AND v_app.id IS NOT NULL THEN PERFORM 1 FROM jupeb.application WHERE id = v_app.id FOR UPDATE; END IF;
        -- "school fees" that names no instalment is the full fee only when it covers it; otherwise it is asked which
        v_total := NULL;
        IF v_kind = 'SCHOOL_ANY' AND v_app.id IS NOT NULL AND v_amount IS NOT NULL THEN
            SELECT sf.total INTO v_total FROM jupeb.school_fees(v_app.id) sf;
            IF v_total IS NOT NULL AND v_amount >= v_total THEN v_kind := 'SCHOOL_FULL'; END IF;
        END IF;
        v_state := 'VALID'; v_reason := NULL; v_settle := NULL; v_twin := NULL; v_same := NULL; v_in_file := false; v_owed := NULL; v_refunded := NULL;
        v_fee_words := lower(replace(coalesce(v_kind, ''), '_', ' '));
        IF v_appno = '' OR v_ref = '' THEN
            v_state := 'INVALID'; v_reason := 'The App No and the payment reference are required.';
        -- V804: success is one of these words standing alone ("Unpaid", "Unconfirmed" are not), never with a word that undoes it ("not paid",
        -- "pending confirmation", "paid - reversed", "successful, refunded", "no payment")
        ELSIF v_status <> '' AND NOT (v_status ~ '\m(SUCCESS|SUCCESSFUL|SUCCESSFULLY|PAID|APPROVED|COMPLETE|COMPLETED|CONFIRMED)\M'
                                     AND v_status !~ '\m(NOT|NEVER|PENDING|AWAIT\w*|REVERS\w*|REFUND\w*|FAIL\w*|DECLIN\w*|CANCEL\w*|VOID\w*)\M'
                                     AND v_status !~ '\mNO (PAYMENT|SUCCESS\w*|PAID)\M') THEN
            v_state := 'INVALID'; v_reason := 'The old portal says the payment was not successful (' || lower(v_status) || '); only a successful payment is posted.';
        ELSIF v_amount IS NULL OR v_amount <= 0 THEN
            v_state := 'INVALID'; v_reason := 'The amount cannot be read.';
        ELSIF v_date IS NULL THEN
            v_state := 'INVALID'; v_reason := 'The payment date cannot be read.';
        ELSIF v_kind = 'SCHOOL_ANY' AND v_app.id IS NOT NULL THEN
            v_state := 'REVIEW'; v_reason := 'School fees of ' || v_amount::text || ' that do not say which instalment' || coalesce(' and are less than the full fee of ' || v_total::text, '')
                                            || '; write first or second instalment in the Purpose (or Semester) column.';
        ELSIF v_kind IS NULL OR v_kind NOT IN ('APPLICATION', 'STATUS_CHECKING', 'ACCEPTANCE', 'SCHOOL_FIRST', 'SCHOOL_SECOND', 'SCHOOL_FULL', 'SCHOOL_ANY') THEN
            v_state := 'REVIEW'; v_reason := 'What the payment was for cannot be read from "' || v_purpose || '"; correct the purpose (application, acceptance, school fees first or second instalment).';
        ELSIF v_app.id IS NULL THEN
            v_state := 'UNMATCHED'; v_reason := 'No JUPEB student carries App No ' || v_appno || ' (students are matched by the App No only, never by name).';
        ELSIF v_norm = ANY (v_seen) THEN   -- V804: the same reference however written
            v_state := 'DUPLICATE'; v_reason := 'The same reference appears earlier in the file.';
        ELSIF EXISTS (SELECT 1 FROM jupeb.legacy_payment l WHERE upper(l.old_reference) = upper(v_ref)) THEN
            v_state := 'EXISTS'; v_reason := 'This payment is already on the record.';
        ELSE
            -- V804: the same reference written another way (its letters and digits the same) is the same payment
            SELECT l.old_reference INTO v_same FROM jupeb.legacy_payment l
             WHERE upper(regexp_replace(l.old_reference, '[^A-Za-z0-9]', '', 'g')) = v_norm LIMIT 1;
            -- the payment a fee stands on already: one of the same fee (a full school fee against an instalment, either way), never one owed back;
            -- one made on this portal before one from the old portal
            SELECT f.* INTO v_settle FROM jupeb.fee_reference f
             WHERE f.application_id = v_app.id AND f.confirmed_at IS NOT NULL AND f.kind <> 'PAID_TWICE'
               AND (f.kind = v_kind OR (v_kind LIKE 'SCHOOL_%' AND f.kind = 'SCHOOL_FULL') OR (v_kind = 'SCHOOL_FULL' AND f.kind LIKE 'SCHOOL_%'))
             ORDER BY (f.channel = 'Old portal'), f.confirmed_at LIMIT 1;
            -- the same fee, amount and day already on the record from the old portal under another reference
            SELECT l.old_reference INTO v_twin FROM jupeb.legacy_payment l
             WHERE l.application_id = v_app.id AND l.kind = v_kind AND l.amount = v_amount AND l.paid_on = v_date LIMIT 1;
            -- an earlier row of this file that pays the same fee
            v_in_file := EXISTS (SELECT 1 FROM unnest(v_posted) p
                                  WHERE split_part(p, '|', 1) = v_app.id::text
                                    AND (split_part(p, '|', 2) = v_kind OR (v_kind LIKE 'SCHOOL_%' AND split_part(p, '|', 2) = 'SCHOOL_FULL')
                                         OR (v_kind = 'SCHOOL_FULL' AND split_part(p, '|', 2) LIKE 'SCHOOL_%')));
            -- a payment of this fee already owed back for the student (paid twice), by an earlier upload or a payment here
            SELECT t.reference INTO v_owed FROM jupeb.fee_reference t
             WHERE t.application_id = v_app.id AND t.kind = 'PAID_TWICE'
               AND (t.paid_twice_of = v_kind OR (v_kind LIKE 'SCHOOL_%' AND t.paid_twice_of = 'SCHOOL_FULL') OR (v_kind = 'SCHOOL_FULL' AND t.paid_twice_of LIKE 'SCHOOL_%'))
             LIMIT 1;
            -- a refund raised on the payment the fee stands on, other than a withdrawal's claim
            IF v_settle.id IS NOT NULL THEN
                SELECT rf.reference INTO v_refunded FROM finance.refund rf
                 WHERE rf.source_reference = v_settle.reference AND rf.state <> 'REJECTED'
                   AND NOT EXISTS (SELECT 1 FROM jupeb.refund_claim_refund x WHERE x.refund_id = rf.id)
                 LIMIT 1;
            END IF;
            IF v_same IS NOT NULL THEN
                v_state := 'EXISTS'; v_reason := 'This payment is already on the record (as ' || v_same || ').';
            ELSIF v_in_file THEN
                v_state := 'REVIEW'; v_reason := 'A second payment of the ' || v_fee_words || ' earlier in this file: check with the bank whether the student paid twice. Nothing is posted or refunded from this row.';
            ELSIF v_owed IS NOT NULL THEN
                v_state := 'REVIEW'; v_reason := 'A payment of the ' || v_fee_words || ' made twice is already owed back to the student (' || v_owed
                    || '): a further old-portal payment of it is checked with the bank first. Nothing is posted or refunded from this row.';
            ELSIF v_twin IS NOT NULL THEN
                v_state := 'REVIEW'; v_reason := 'A payment of this fee, amount and date is already on the record from the old portal (' || v_twin
                    || '). If it is the same payment written another way, leave this row out; if the student paid twice, check with the bank first. Nothing is posted or refunded from this row.';
            ELSIF v_settle.id IS NOT NULL AND v_settle.channel IS DISTINCT FROM 'Old portal' AND v_refunded IS NOT NULL THEN
                v_state := 'REVIEW'; v_reason := 'The ' || v_fee_words || ' stands on ' || v_settle.reference || ', and refund ' || v_refunded
                    || ' is raised on that payment already: check whether this old-portal payment is the money given back before anything more is. Nothing is posted or refunded from this row.';
            ELSIF v_settle.id IS NOT NULL AND v_settle.channel IS DISTINCT FROM 'Old portal' THEN
                v_state := 'OWED_BACK';
                v_reason := 'Paid twice: the ' || v_fee_words || ' already stands paid on this portal (' || v_settle.reference || ', ' || v_settle.amount::text || ', '
                    || to_char(v_settle.confirmed_at AT TIME ZONE 'Africa/Lagos', 'DD Mon YYYY') || ')'
                    || CASE WHEN v_kind = 'SCHOOL_FULL' AND v_settle.kind <> 'SCHOOL_FULL'
                            THEN ' — paid in full on the old portal, the ' || CASE v_settle.kind WHEN 'SCHOOL_FIRST' THEN 'first' ELSE 'second' END
                                 || ' instalment paid here; any balance is still paid here'
                            WHEN v_kind LIKE 'SCHOOL_%' AND v_kind <> 'SCHOOL_FULL' AND v_settle.kind = 'SCHOOL_FULL' THEN ' — the full school fee was paid here'
                            ELSE '' END
                    || '. This payment of ' || v_amount::text || ' goes on the record as paid twice, owed back to the student; the Bursary refunds it.';
            ELSIF v_settle.id IS NOT NULL THEN
                v_state := 'REVIEW';
                v_reason := 'A second old-portal payment of the ' || v_fee_words || ' (the fee stands on ' || v_settle.reference
                    || '): check with the bank whether the student paid twice. Nothing is posted or refunded from this row.';
            END IF;
        END IF;
        v_seen := v_seen || v_norm;
        IF v_state = 'VALID' THEN n_valid := n_valid + 1; v_posted := v_posted || (v_app.id::text || '|' || v_kind);
        ELSIF v_state = 'OWED_BACK' THEN n_owed := n_owed + 1; v_posted := v_posted || (v_app.id::text || '|' || v_kind);
        ELSIF v_state = 'REVIEW' THEN n_review := n_review + 1;
        ELSIF v_state IN ('EXISTS', 'DUPLICATE') THEN n_exists := n_exists + 1; ELSE n_invalid := n_invalid + 1; END IF;
        IF p_commit AND v_state IN ('VALID', 'OWED_BACK') THEN
            v_fee_ref := 'JUPEB-OLD-' || left(v_norm, 40);
            IF EXISTS (SELECT 1 FROM jupeb.fee_reference f WHERE f.reference = v_fee_ref) THEN
                v_fee_ref := v_fee_ref || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
            END IF;
            INSERT INTO jupeb.fee_reference (application_id, kind, reference, amount, session, semester, expires_at, confirmed_at, channel, paid_twice_of, duplicates)
            VALUES (v_app.id, CASE WHEN v_state = 'OWED_BACK' THEN 'PAID_TWICE' ELSE v_kind END, v_fee_ref, v_amount, v_app.session,
                    CASE WHEN v_state = 'VALID' THEN CASE v_kind WHEN 'SCHOOL_FIRST' THEN 1 WHEN 'SCHOOL_SECOND' THEN 2 END END,
                    v_date::timestamptz, v_date::timestamptz, 'Old portal',
                    CASE WHEN v_state = 'OWED_BACK' THEN v_kind END, CASE WHEN v_state = 'OWED_BACK' THEN v_settle.id END)
            RETURNING id INTO v_fee;
            INSERT INTO jupeb.legacy_payment (batch_ref, row_no, old_reference, app_no, application_id, kind, purpose, amount, paid_on, fee_reference_id, raw, imported_by,
                                              outcome, duplicates)
            VALUES (v_batch, v_row, v_ref, v_appno, v_app.id, v_kind, nullif(v_purpose, ''), v_amount, v_date, v_fee, r, p_actor,
                    CASE WHEN v_state = 'OWED_BACK' THEN 'OWED_BACK' ELSE 'POSTED' END, CASE WHEN v_state = 'OWED_BACK' THEN v_settle.id END);
            IF v_state = 'OWED_BACK' THEN
                PERFORM jupeb.app_event(v_app.id, 'PAID_TWICE', 'Old-portal payment ' || v_ref || ' (' || v_fee_words || ', ' || v_amount::text
                    || ') paid twice: the fee stands on ' || v_settle.reference || '; owed back, for the Bursary to refund');
                PERFORM jupeb.tell(v_app.id, 'A JUPEB payment of yours is owed back to you',
                    'Your old-portal payment of ' || chr(8358) || to_char(v_amount, 'FM999,999,990.00') || ' for the JUPEB ' || v_fee_words || ' (' || v_ref
                    || ') is now on your record. You had already paid that fee on the JUPEB portal, so the University owes this payment back to you. '
                    || 'Sign in to the JUPEB portal and give the bank account on the Payments tab; the Bursary refunds it.');
            ELSE
                PERFORM jupeb.app_event(v_app.id, 'LEGACY_PAYMENT', 'Old-portal payment ' || v_ref || ' (' || v_fee_words || ', ' || v_amount::text || ') put on the record');
            END IF;
            n_applied := n_applied + 1;
        END IF;
        out_rows := out_rows || jsonb_build_array(jsonb_build_object('row', v_row, 'appNo', v_appno, 'reference', v_ref, 'kind', v_kind, 'amount', v_amount,
                     'date', v_date, 'status', v_state, 'reason', v_reason, 'applicationId', v_app.id,
                     'name', CASE WHEN v_app.id IS NOT NULL THEN v_app.surname || ', ' || v_app.first_name END,
                     'standsOn', CASE WHEN v_state = 'OWED_BACK' THEN v_settle.reference END));
    END LOOP;
    IF p_commit THEN
        INSERT INTO jupeb.import_batch (ref, kind, file_name, rows, applied, result, imported_by, imported_office)
        VALUES (v_batch, 'OLD_PORTAL_PAYMENTS', p_file, jsonb_array_length(coalesce(p_rows, '[]'::jsonb)), n_applied,
                jsonb_build_object('valid', n_valid, 'owedBack', n_owed, 'review', n_review, 'exists', n_exists, 'invalid', n_invalid), p_actor,
                nullif(current_setting('moaum.actor_office', true), ''));
    END IF;
    RETURN jsonb_build_object('rows', out_rows, 'valid', n_valid, 'owedBack', n_owed, 'review', n_review, 'exists', n_exists, 'invalid', n_invalid,
                              'committed', p_commit, 'ref', v_batch, 'applied', n_applied);
END $function$;
COMMENT ON FUNCTION jupeb.import_old_portal_payments(jsonb, boolean, boolean, text, uuid) IS
  'V347: the old JUPEB portal''s payments, judged row by row (a preview writes nothing) and each successful one posted once by App No. V804: a payment of a fee already paid on this portal is OWED_BACK (posted as PAID_TWICE, owed back, refunded by the Bursary); a second old-portal payment of a fee, or one of the same fee, amount and day under another reference, is REVIEW; a reference already on the record written another way is EXISTS; success is a word standing alone, never beside "not"; the rows of one file are judged against one another; each student posted to is locked.';

-- ── 3 · a payment owed back is refunded on its own, not on a withdrawal's claim ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION jupeb.refundable_payments(p_app uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
AS $function$
    SELECT coalesce(jsonb_agg(jsonb_build_object('reference', f.reference, 'kind', f.kind, 'amount', f.amount, 'channel', f.channel,
                                                 'paidOn', (f.confirmed_at AT TIME ZONE 'Africa/Lagos')::date) ORDER BY f.confirmed_at), '[]'::jsonb)
      FROM jupeb.fee_reference f WHERE f.application_id = p_app AND f.confirmed_at IS NOT NULL
       AND f.kind <> 'PAID_TWICE'   -- V804: a payment owed back is refunded on its own (jupeb.owed_back)
$function$;

-- ── 4 · the payments owed back, the account, the refund ──────────────────────────────────────────────────────────────────────────
-- every payment owed back, with the fee it duplicated, the payment the fee stands on, the refunds raised on it and what is still owed
CREATE OR REPLACE FUNCTION jupeb.owed_back(p_app uuid DEFAULT NULL)
 RETURNS TABLE(application_id uuid, application_no text, name text, session text, reference text, amount numeric, paid_on date, old_reference text,
               fee text, stands_on text, stands_on_amount numeric, stands_on_channel text, stands_on_date date,
               raised numeric, refunded numeric, owed numeric, refunds jsonb, account_given boolean)
 LANGUAGE sql
 STABLE
AS $function$
    SELECT a.id, a.application_no, upper(a.surname) || ', ' || a.first_name || coalesce(' ' || a.middle_name, ''), a.session,
           f.reference, f.amount, (f.confirmed_at AT TIME ZONE 'Africa/Lagos')::date, l.old_reference, f.paid_twice_of,
           s.reference, s.amount, s.channel, (s.confirmed_at AT TIME ZONE 'Africa/Lagos')::date,
           coalesce(rr.raised, 0), coalesce(rr.refunded, 0),
           -- the pair is one debt: what is raised on the payment the fee stands on (other than a withdrawal's claim) is given back already
           greatest(f.amount - coalesce(rr.raised, 0) - coalesce(sr.raised, 0), 0), coalesce(rr.list, '[]'::jsonb),
           ra.application_id IS NOT NULL
      FROM jupeb.fee_reference f
      JOIN jupeb.application a ON a.id = f.application_id
      LEFT JOIN jupeb.legacy_payment l ON l.fee_reference_id = f.id
      LEFT JOIN jupeb.fee_reference s ON s.id = f.duplicates
      LEFT JOIN jupeb.refund_account ra ON ra.application_id = a.id
      LEFT JOIN LATERAL (
          SELECT sum(rf.amount) FILTER (WHERE rf.state <> 'REJECTED') AS raised, sum(rf.amount) FILTER (WHERE rf.state = 'PAID') AS refunded,
                 jsonb_agg(jsonb_build_object('id', rf.id, 'reference', rf.reference, 'amount', rf.amount, 'state', rf.state, 'proposedAt', rf.proposed_at,
                                              'approvedAt', rf.approved_at, 'paidAt', rf.paid_at, 'paidOn', rf.paid_on, 'paidReference', rf.paid_reference,
                                              'rejectedWhy', rf.rejected_why) ORDER BY rf.proposed_at) AS list
            FROM finance.refund rf WHERE rf.source_reference = f.reference) rr ON true
      LEFT JOIN LATERAL (
          SELECT sum(rf.amount) AS raised FROM finance.refund rf
           WHERE rf.source_reference = s.reference AND rf.state <> 'REJECTED' AND NOT EXISTS (SELECT 1 FROM jupeb.refund_claim_refund x WHERE x.refund_id = rf.id)) sr ON true
     WHERE f.kind = 'PAID_TWICE' AND f.confirmed_at IS NOT NULL AND (p_app IS NULL OR f.application_id = p_app)
     ORDER BY f.confirmed_at, f.reference
$function$;
COMMENT ON FUNCTION jupeb.owed_back(uuid) IS
  'V804: the JUPEB payments owed back (PAID_TWICE): the fee each duplicated and the payment that fee stands on (fee_reference.paid_twice_of, duplicates), the refunds raised on it (finance.refund by source reference) and what is still owed back — the pair one debt, so a refund on the payment the fee stands on (other than a withdrawal''s claim) counts; whether the student has given the account.';

-- the student gives (or changes) the account, while a payment of theirs is owed back and no refund to it is awaiting approval or payment
CREATE OR REPLACE FUNCTION jupeb.give_refund_account(p_app uuid, p_bank text, p_name text, p_number text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    PERFORM 1 FROM jupeb.application WHERE id = p_app FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM jupeb.fee_reference f WHERE f.application_id = p_app AND f.kind = 'PAID_TWICE' AND f.confirmed_at IS NOT NULL) THEN
        RAISE EXCEPTION 'JUPEB_OWED_BACK_NONE: no payment of yours is owed back' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM jupeb.fee_reference f JOIN finance.refund rf ON rf.source_reference = f.reference
                WHERE f.application_id = p_app AND f.kind = 'PAID_TWICE' AND rf.state IN ('PROPOSED', 'APPROVED')) THEN
        RAISE EXCEPTION 'JUPEB_REFUND_LOCKED: the Bursary has raised a refund to the account you gave; it is being paid' USING ERRCODE = '23514',
            HINT = 'Ask the Bursary if the account must change.';
    END IF;
    INSERT INTO jupeb.refund_account (application_id, bank_name, account_name, account_number, given_at)
    VALUES (p_app, btrim(p_bank), btrim(p_name), btrim(p_number), now())
    ON CONFLICT (application_id) DO UPDATE SET bank_name = EXCLUDED.bank_name, account_name = EXCLUDED.account_name,
                                               account_number = EXCLUDED.account_number, given_at = now();
    PERFORM jupeb.app_event(p_app, 'REFUND_DETAILS_GIVEN', 'Account for the refund of a payment owed back given by the candidate');
END $function$;
COMMENT ON FUNCTION jupeb.give_refund_account(uuid, text, text, text) IS
  'V804: the student''s account for the refund of a payment owed back (JUPEB_OWED_BACK_NONE without one; JUPEB_REFUND_LOCKED while a refund to it awaits approval or payment).';

-- the Bursary raises the refund of a payment owed back: never more than is still owed back on it; a second officer approves it, as every refund
CREATE OR REPLACE FUNCTION jupeb.propose_owed_back_refund(p_reference text, p_amount numeric, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
AS $function$
DECLARE f jupeb.fee_reference; a jupeb.application; ac jupeb.refund_account; v_ref text := upper(btrim(coalesce(p_reference, ''))); v_owed numeric; v_rf text; v_id uuid;
        v_app uuid;
BEGIN
    -- the student first (the lock jupeb.give_refund_account takes, so the account read is the one the student last gave), then the payment
    v_app := (SELECT x.application_id FROM jupeb.fee_reference x WHERE upper(x.reference) = v_ref AND x.kind = 'PAID_TWICE');
    IF v_app IS NOT NULL THEN PERFORM 1 FROM jupeb.application WHERE id = v_app FOR UPDATE; END IF;
    SELECT * INTO f FROM jupeb.fee_reference x WHERE upper(x.reference) = v_ref AND x.kind = 'PAID_TWICE' AND x.confirmed_at IS NOT NULL FOR UPDATE;
    IF f.id IS NULL THEN
        RAISE EXCEPTION 'JUPEB_OWED_BACK_REFERENCE: % is not a JUPEB payment owed back', v_ref USING ERRCODE = '23514';
    END IF;
    SELECT * INTO ac FROM jupeb.refund_account x WHERE x.application_id = f.application_id;
    IF ac.application_id IS NULL THEN
        RAISE EXCEPTION 'JUPEB_REFUND_DETAILS: the student has not given the account the refund is paid into' USING ERRCODE = '23514',
            HINT = 'The student gives it on the Payments tab of the JUPEB portal.';
    END IF;
    IF length(btrim(coalesce(p_reason, ''))) < 5 THEN RAISE EXCEPTION 'JUPEB_REFUND_REASON: say why the refund is owed' USING ERRCODE = '23514'; END IF;
    v_owed := coalesce((SELECT o.owed FROM jupeb.owed_back(f.application_id) o WHERE o.reference = f.reference), 0);
    IF p_amount IS NULL OR p_amount <= 0 OR p_amount > v_owed THEN
        RAISE EXCEPTION 'JUPEB_REFUND_AMOUNT: % is owed back on %; % is asked', v_owed, f.reference, p_amount USING ERRCODE = '23514';
    END IF;
    SELECT * INTO a FROM jupeb.application WHERE id = f.application_id;
    v_rf := finance.propose_refund(NULL, upper(a.surname) || ' ' || a.first_name || coalesce(' ' || a.middle_name, '') || ' (JUPEB ' || a.application_no || ')',
                                   btrim(p_reason), p_amount, ac.bank_name, ac.account_name, right(ac.account_number, 4), f.reference);
    v_id := (SELECT id FROM finance.refund WHERE reference = v_rf);
    INSERT INTO finance.refund_account (refund_id, bank_name, account_name, account_number, given_at, given_by, bank_code, source)
    VALUES (v_id, ac.bank_name, ac.account_name, ac.account_number, ac.given_at, NULL, (finance.bank_of(ac.bank_name)).code, 'JUPEB')
    ON CONFLICT (refund_id) DO NOTHING;
    PERFORM jupeb.app_event(f.application_id, 'REFUND_PROPOSED', 'Refund ' || v_rf || ' of the payment owed back ' || f.reference || ' raised by the Bursary, awaiting approval');
    RETURN v_id;
END $function$;
COMMENT ON FUNCTION jupeb.propose_owed_back_refund(text, numeric, text) IS
  'V804: the Bursary raises the refund of a JUPEB payment owed back (PAID_TWICE) to the account the student gave — never more than is still owed back on it (JUPEB_REFUND_AMOUNT); a second officer approves it as every refund (finance.approve_refund).';

-- the student is told when a refund is paid: a withdrawal's claim (V350) or, since V804, a payment owed back
CREATE OR REPLACE FUNCTION jupeb.claim_refund_paid()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE v_app uuid;
BEGIN
    IF NEW.state = 'PAID' AND OLD.state IS DISTINCT FROM 'PAID' THEN
        v_app := (SELECT c.application_id FROM jupeb.refund_claim_refund x JOIN jupeb.refund_claim c ON c.id = x.claim_id WHERE x.refund_id = NEW.id);
        IF v_app IS NOT NULL THEN
            PERFORM jupeb.app_event(v_app, 'REFUND_PAID', 'Refund ' || NEW.reference || ' paid by the Bursary'
                || coalesce(' on ' || to_char(NEW.paid_on, 'FMDD FMMonth YYYY'), '') || coalesce(', transfer reference ' || NEW.paid_reference, ''));
            PERFORM jupeb.tell(v_app, 'Your JUPEB refund has been paid',
                'The Bursary has paid a refund of the JUPEB fees you paid into the account you gave'
                || coalesce(' on ' || to_char(NEW.paid_on, 'FMDD FMMonth YYYY'), '') || coalesce('; the bank transfer reference is ' || NEW.paid_reference, '')
                || '. Sign in to the JUPEB portal for the details.');
        ELSE
            -- V804: the refund of a payment owed back (paid twice)
            v_app := (SELECT f.application_id FROM jupeb.fee_reference f WHERE f.reference = NEW.source_reference AND f.kind = 'PAID_TWICE');
            IF v_app IS NOT NULL THEN
                PERFORM jupeb.app_event(v_app, 'REFUND_PAID', 'Refund ' || NEW.reference || ' of the payment owed back ' || NEW.source_reference || ' paid by the Bursary'
                    || coalesce(' on ' || to_char(NEW.paid_on, 'FMDD FMMonth YYYY'), '') || coalesce(', transfer reference ' || NEW.paid_reference, ''));
                PERFORM jupeb.tell(v_app, 'Your JUPEB payment owed back has been refunded',
                    'The Bursary has refunded ' || chr(8358) || to_char(NEW.amount, 'FM999,999,990.00') || ' of the payment you made twice ('
                    || NEW.source_reference || ') into the account you gave' || coalesce(' on ' || to_char(NEW.paid_on, 'FMDD FMMonth YYYY'), '')
                    || coalesce('; the bank transfer reference is ' || NEW.paid_reference, '') || '. Sign in to the JUPEB portal for the details.');
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END $function$;

-- Internal Audit's Paid-out report names the JUPEB application of a payment owed back, as it names a claim's
DO $v804_paidout$
DECLARE d text := replace(pg_get_functiondef('finance.paid_out(date,date)'::regprocedure), E'\r', '');
        a1 text := $a$          LEFT JOIN jupeb.application ja ON ja.id = jc.application_id$a$;
        b1 text := $b$          LEFT JOIN jupeb.fee_reference jt ON jt.reference = rf.source_reference AND jt.kind = 'PAID_TWICE'   -- V804: a payment owed back
          LEFT JOIN jupeb.application ja ON ja.id = coalesce(jc.application_id, jt.application_id)$b$;
        c1 int;
BEGIN
    IF position('-- V804: a payment owed back' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V804: finance.paid_out is not as it was read (the JUPEB anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v804_paidout$;

-- ── 5 · a payment here confirmed after the old portal's payment of the same fee is the one made twice ──────────────────────────────
-- The old-payments upload judges what it finds standing; a reference drawn here earlier and confirmed only after the old portal's payment
-- of that fee was put on the record (a bank teller confirmed by the Bursar, a late gateway notice) would have paid the fee a second time,
-- counted as paid and owed back to nobody. It is now the payment made twice: owed back, as one the upload finds.
DO $v804_confirm$
DECLARE d text := replace(pg_get_functiondef('jupeb.confirm_fee(text,text)'::regprocedure), E'\r', '');
        a1 text := $a$    IF fr.id IS NULL THEN RETURN 'already confirmed'; END IF;$a$;
        b1 text := $b$    IF fr.id IS NULL THEN RETURN 'already confirmed'; END IF;
    -- V804: the fee already stands on an old-portal payment put on the record: this one is the payment made twice, owed back
    IF fr.kind <> 'PAID_TWICE' THEN
        SELECT o.* INTO v_old FROM jupeb.fee_reference o
         WHERE o.application_id = fr.application_id AND o.id <> fr.id AND o.confirmed_at IS NOT NULL AND o.channel = 'Old portal' AND o.kind <> 'PAID_TWICE'
           AND (o.kind = fr.kind OR (fr.kind LIKE 'SCHOOL_%' AND o.kind = 'SCHOOL_FULL') OR (fr.kind = 'SCHOOL_FULL' AND o.kind LIKE 'SCHOOL_%'))
         ORDER BY o.confirmed_at LIMIT 1;
        IF v_old.id IS NOT NULL THEN
            UPDATE jupeb.fee_reference SET kind = 'PAID_TWICE', paid_twice_of = fr.kind, duplicates = v_old.id, semester = NULL WHERE id = fr.id;
            PERFORM jupeb.app_event(fr.application_id, 'PAID_TWICE', 'Payment ' || fr.reference || ' (' || lower(replace(fr.kind, '_', ' ')) || ', ' || fr.amount::text
                || ') confirmed after the old portal''s payment of the same fee (' || v_old.reference || ') was put on the record: paid twice, owed back, for the Bursary to refund');
            PERFORM jupeb.tell(fr.application_id, 'A JUPEB payment of yours is owed back to you',
                'Your payment of ' || chr(8358) || to_char(fr.amount, 'FM999,999,990.00') || ' (' || fr.reference || ') is confirmed, but the same fee was already paid on '
                || 'the old portal and is on your record, so the University owes this payment back to you. Sign in to the JUPEB portal and give the bank account on the '
                || 'Payments tab; the Bursary refunds it.');
            RETURN 'confirmed';
        END IF;
    END IF;$b$;
        c1 int;
BEGIN
    IF position('-- V804: the fee already stands on an old-portal payment' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V804: jupeb.confirm_fee is not as it was read (the anchor is there % times)', c1; END IF;
    d := replace(d, a1, b1);
    d := replace(d, 'DECLARE fr jupeb.fee_reference;', 'DECLARE fr jupeb.fee_reference; v_old jupeb.fee_reference;');
    EXECUTE d;
END $v804_confirm$;

-- ── 6 · one debt, one refund ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- The payment a JUPEB fee stands on, when a payment of that fee was made twice, is not refunded while the student is in study (the fee
-- stays owed and stands on it): the payment made twice is the one refunded. A withdrawn student's claim refunds what was paid, as before.
CREATE OR REPLACE FUNCTION finance.jupeb_refund_refusal(p_reference text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE v_twice text;
BEGIN
    SELECT t.reference INTO v_twice FROM jupeb.fee_reference s JOIN jupeb.application a ON a.id = s.application_id
      JOIN jupeb.fee_reference t ON t.duplicates = s.id AND t.kind = 'PAID_TWICE'
     WHERE s.reference = upper(btrim(coalesce(p_reference, ''))) AND a.state <> 'WITHDRAWN' LIMIT 1;
    IF v_twice IS NOT NULL THEN
        RAISE EXCEPTION 'REFUND_JUPEB_STANDS_ON: the JUPEB fee stands on payment %; the payment made twice, %, is the one refunded', upper(btrim(p_reference)), v_twice
            USING ERRCODE = '23514', HINT = 'Refund the payment owed back on the JUPEB list of payments made twice (Refunds).';
    END IF;
END $function$;
COMMENT ON FUNCTION finance.jupeb_refund_refusal(text) IS
  'V804: refuses a refund of the payment a JUPEB fee stands on while a payment of that fee made twice (PAID_TWICE) is owed back and the student is not withdrawn: the payment made twice is the one refunded (finance.propose_refund, finance.approve_refund).';

-- every route raising a refund on one payment (the desk, a withdrawal's claim, a payment owed back) waits for the other: what is raised is
-- read once the other has written; and the JUPEB refusal, at the proposal and the approval
DO $v804_refund$
DECLARE d text := replace(pg_get_functiondef('finance.propose_refund(uuid,text,text,numeric,text,text,text,text)'::regprocedure), E'\r', '');
        a1 text := $a$        PERFORM finance.iut_refund_refusal(v_src);$a$;
        b1 text := $b$        PERFORM finance.iut_refund_refusal(v_src);
        -- V804: the payment a JUPEB fee stands on while a payment of that fee made twice is owed back
        PERFORM finance.jupeb_refund_refusal(v_src);$b$;
        a2 text := $a$        PERFORM 1 FROM finance.refund WHERE source_reference = v_src FOR UPDATE;$a$;
        b2 text := $b$        PERFORM pg_advisory_xact_lock(hashtext('refund:' || v_src));   -- V804: one raising on a payment at a time, whichever route
        PERFORM 1 FROM finance.refund WHERE source_reference = v_src FOR UPDATE;$b$;
        c1 int; c2 int;
BEGIN
    IF position('-- V804: the payment a JUPEB fee stands on' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    c2 := (length(d) - length(replace(d, a2, ''))) / length(a2);
    IF c1 <> 1 OR c2 <> 1 THEN RAISE EXCEPTION 'V804: finance.propose_refund is not as it was read (the anchors are there % and % times)', c1, c2; END IF;
    EXECUTE replace(replace(d, a1, b1), a2, b2);
END $v804_refund$;

DO $v804_approve$
DECLARE d text := replace(pg_get_functiondef('finance.approve_refund(uuid)'::regprocedure), E'\r', '');
        a1 text := $a$    PERFORM finance.iut_refund_refusal(r.source_reference);   -- V766: the payment that settled a transfer application$a$;
        b1 text := $b$    PERFORM finance.iut_refund_refusal(r.source_reference);   -- V766: the payment that settled a transfer application
    PERFORM finance.jupeb_refund_refusal(r.source_reference);   -- V804: the payment a JUPEB fee stands on while its payment made twice is owed back$b$;
        c1 int;
BEGIN
    IF position('-- V804: the payment a JUPEB fee stands on' in d) > 0 THEN RETURN; END IF;   -- already made
    c1 := (length(d) - length(replace(d, a1, ''))) / length(a1);
    IF c1 <> 1 THEN RAISE EXCEPTION 'V804: finance.approve_refund is not as it was read (the anchor is there % times)', c1; END IF;
    EXECUTE replace(d, a1, b1);
END $v804_approve$;
