-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V811 · The Finance Controller's payment enquiry: every payment of the College queried, summed, charted, traced and exported;
--         what is owed against what is verified; who looked
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The owner's word of 8 December 2026: the Faculty Financial Controller queries, analyses and reports every payment category of the
--  faculty — school fees, GST, EPS, SIWES, Summer, late registration, acceptance, application and Post-UTME, postgraduate fees,
--  deferment, transfer, transcript, certificate, hostel and the rest, the list read from the payment configuration — by date (Today,
--  Yesterday, This week, This month, Previous month, This academic session, a range), session, semester, faculty, department, programme,
--  level, MBBS cohort, admission year, categories, purpose, status, channel, gateway, reference, receipt, amount, name, matriculation and
--  JAMB number, gender and student status; with cards that follow every filter, charts that click through, an outstanding-payment
--  enquiry (pending never counted as unpaid, part payments with expected, paid and balance), a transaction's detail with its refunds and
--  reversals, Excel and PDF that match the filters exactly, never an initiated transaction counted as revenue, never a payment row
--  overwritten, the Controller never seeing another faculty (the Bursar the whole University), and every query, view and export audited.
--  The owner chose: College-wide, as the Controller's desks are today, with an MBBS cohort filter.
--
--  What stood before: the Payments Query (finance.payments_query, V112/V573/V670) reads confirmed student payments only, ≤ 500 rows (its
--  exports held those alone), by the hard-coded V112 categories, with no status, gateway, refund or reversal; Financial Analytics is held
--  to the College by a hard-coded 'CHS' and its summary joined refunds on the refund's own reference (never a payment's); the Master
--  report's status (reporting.master_payments, V650) read any PAYDirect reversal notice on a reference as a reversal and never read the
--  Bursary's reversal of an applicant fee; no reader set expected obligations against verified payments with pending apart; nothing
--  recorded who looked at payments.
--
--  From V811 (all reads; nothing writes a payment):
--  1 · finance.enquiry_base — every payment row of the five payers (students, applicants, postgraduate applicants, JUPEB, inter-university
--      transfer applicants, as reporting.payments reads them, archived payments never), held to the filters the API bounded (a College
--      office to its College's faculties, finance.enquiry_filter_of) and frozen at an as-of time so every page and export of one enquiry read
--      the same rows; one status a row (finance.enquiry_status: REVERSED, REFUNDED, PART_REFUNDED, SUCCESSFUL, PENDING, EXPIRED — "expired
--      unpaid", never failed money — and SUPERSEDED, an unpaid reference the payer replaced by a later paid one, left out of every count);
--      a reversal as finance.enquiry_reversals reads it (the Bursary's reversal of an applicant fee, V420; a PAYDirect reversal carrying the
--      Payment Log Id of the payment's own SETTLED event, not resolved by the Bursary as standing); money received as
--      finance.enquiry_received reads it (confirmed, not reversed, a revenue category, never a CARRIED credit nor a 'NELFUND wallet'
--      settlement — those two are shown apart); one gateway a row (finance.enquiry_gateway).
--  2 · finance.enquiry_summary — the cards and every breakdown in one pass; finance.enquiry_rows — keyset pages (5,000 at most) with names,
--      labels, the level as at the payment's session, the cohort and the gateway for the page alone; finance.enquiry_payer and
--      finance.enquiry_detail — one payment with its gateway events, checkouts, refunds, reversal and corrections, its payer's faculty read
--      first so the API refuses it to an office out of scope.
--  3 · finance.outstanding_enquiry — expected, verified paid and balance a payer for the categories that keep an obligation, NOT_STATED and
--      NO_CHARGE decided before PAID, PENDING apart; school fees read for each student in their own current session.
--  4 · finance.enquiry_access — the append-only log of every query, figures, outstanding enquiry, detail and export (one row an export).
--  5 · reporting.master_payments decides REVERSED and the rest by the same rule (restated by anchor), in its own five words.
--
--  Measured on the live-shaped copy (lv805, PostgreSQL 18, the drafts as pg_temp functions, warm; the machine was shared, so the
--  spread of several runs is given; a connection's first call costs 1–3 s more, planning and compiling):
--    the College (its one faculty, every session: 41,554 payment rows; 39,449 of students):
--      figures and every breakdown (finance.enquiry_summary) 0.43–1.1 s (one session 0.42 s) · first page of 50 with the count 0.52–0.72 s ·
--      an export page of 5,000 rows 0.74 s · a reference's row 0.13–0.16 s · outstanding school fees (6,638 students, 451 fee profiles, the
--      same payable and paid as finance.session_positions, the Fee Report's) 1.1–2.4 s · GST 0.09–0.37 s · SIWES 0.5–0.96 s · Summer 0.17 s;
--    the University in its current session (97,457 rows): figures 3.0–4.8 s · first page 1.3–1.6 s; outstanding school fees for the whole
--      University (48,335 students) about 15 s.
--  What it took to get there: the base is an SQL function inlined into its callers (as a plpgsql function its 41,554 rows were
--  materialised twice: 2–4 s for the College's figures); the breakdowns roll up rows folded once on their dimensions, the level worked out
--  once a student and session; the outstanding enquiry is not planned for custom (force_custom_plan made its once-a-profile and
--  once-a-student calls plan again at every call: 11–16 s), and asks finance.fee_stated only of a profile no FEE line charges.
--
--  Left to the University: the old portal's payment labels the categories do not recognise fall to Other (on the live-shaped copy 12,555
--  payments of the College, NGN 138M — "ACCEPTANCE LETTER (legacy)", "ADMISSION CHECKING (legacy)" and the like): the enquiry shows Other
--  broken down by those labels; giving them a category is the Bursar's decision on the Analytics categories screen (it changes Analytics
--  and the Master report too), so no category pattern is seeded here. A Bursary resolution of a PAYDirect reversal event that keeps the
--  payment says so in words ("the payment stands …"): the enquiry then reads the payment as not reversed.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'V811: the Finance Controller''s payment enquiry', true);

-- ── 1 · who queried, viewed and exported payments: the enquiry's access log ───────────────────────────────────────────────────────
CREATE TABLE finance.enquiry_access (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    at         timestamptz NOT NULL DEFAULT clock_timestamp(),
    person_id  uuid NOT NULL,
    office     text NOT NULL REFERENCES ref.office (code),
    kind       text NOT NULL CHECK (kind IN ('QUERY', 'SUMMARY', 'OUTSTANDING', 'DETAIL', 'EXPORT')),
    filters    jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(filters) = 'object'),
    row_count  bigint CHECK (row_count >= 0),
    reference  text,
    export_id  uuid,
    format     text CHECK (format IN ('XLSX', 'PDF')),
    ip         text CHECK (length(ip) <= 45),
    CONSTRAINT ck_enquiry_access_export CHECK ((kind = 'EXPORT') = (export_id IS NOT NULL) AND (kind = 'EXPORT') = (format IS NOT NULL)),
    CONSTRAINT ck_enquiry_access_detail CHECK (kind <> 'DETAIL' OR reference IS NOT NULL)
);
COMMENT ON TABLE finance.enquiry_access IS
  'V811: each use of the payment enquiry — a query of payments (QUERY), its figures (SUMMARY), an outstanding-payment enquiry (OUTSTANDING), one payment''s detail (DETAIL), an export (EXPORT: one row an export, written as its first page is read, with the number of rows it holds) — the person and office (from the audit context), the filters as the API bounded them (the College''s faculties included), the rows, the reference viewed, and the address the request came from (ClientAddress); append-only, read by Internal Audit.';
CREATE INDEX ix_enquiry_access_at ON finance.enquiry_access (at DESC);
CREATE INDEX ix_enquiry_access_person ON finance.enquiry_access (person_id, at DESC);
CREATE UNIQUE INDEX ux_enquiry_access_export ON finance.enquiry_access (export_id) WHERE export_id IS NOT NULL;
SELECT audit.exempt('finance.enquiry_access', 'V811: the append-only log of who queried, viewed and exported payments on the payment enquiry — itself the record of reads, read by Internal Audit');
GRANT SELECT ON finance.enquiry_access TO app_auditor, app_reporting;

CREATE FUNCTION finance.enquiry_access_kept() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    RAISE EXCEPTION 'ENQUIRY_ACCESS_KEPT: the payment enquiry''s access log is kept as it was written' USING ERRCODE = '42501';
END
$fn$;
CREATE TRIGGER trg_enquiry_access_kept BEFORE UPDATE OR DELETE ON finance.enquiry_access
    FOR EACH ROW EXECUTE FUNCTION finance.enquiry_access_kept();
CREATE TRIGGER trg_enquiry_access_no_truncate BEFORE TRUNCATE ON finance.enquiry_access
    FOR EACH STATEMENT EXECUTE FUNCTION finance.enquiry_access_kept();

/* a use of the enquiry recorded for the person and office acting (the audit context the API sets on every transaction); an export once */
CREATE FUNCTION finance.log_enquiry_access(p_kind text, p_filters jsonb, p_rows bigint, p_reference text, p_export uuid, p_format text, p_ip text)
RETURNS uuid LANGUAGE plpgsql AS $fn$
DECLARE v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_id uuid;
BEGIN
    IF v_actor IS NULL OR v_office IS NULL THEN
        RAISE EXCEPTION 'ENQUIRY_ACCESS_ACTOR: a use of the payment enquiry is recorded for a person acting in an office' USING ERRCODE = '42501';
    END IF;
    INSERT INTO finance.enquiry_access (person_id, office, kind, filters, row_count, reference, export_id, format, ip)
    VALUES (v_actor, v_office, upper(p_kind), coalesce(p_filters, '{}'::jsonb), p_rows, nullif(upper(btrim(p_reference)), ''), p_export, upper(p_format), left(p_ip, 45))
    ON CONFLICT (export_id) WHERE export_id IS NOT NULL DO NOTHING
    RETURNING id INTO v_id;
    RETURN v_id;
END
$fn$;
COMMENT ON FUNCTION finance.log_enquiry_access(text, jsonb, bigint, text, uuid, text, text) IS
  'V811: records a use of the payment enquiry for the acting person and office — the kind, the filters as bounded, the rows, the reference, the export (once: a second record of one export id is ignored) and the address; returns the row''s id (NULL for an export already recorded).';

-- ── 2 · the rules every reader of a payment row applies: its status, what counts as received, its gateway ───────────────────────
/* a payment row's status, one rule for the payment enquiry and the Master report (reporting.master_payments maps it to its own five words):
   REVERSED before all (the reversal helper decides it: an applicant fee the Bursary reversed, or a confirmed payment Interswitch reversed);
   a confirmed payment is REFUNDED when the refunds paid against it reach its amount, PART_REFUNDED below that, SUCCESSFUL with none;
   an unconfirmed one is PENDING while its reference may still be paid, EXPIRED after, and SUPERSEDED when the payer paid the same purpose
   in the same session by a later reference (left out of every count) */
CREATE FUNCTION finance.enquiry_status(p_confirmed boolean, p_expired boolean, p_amount numeric, p_refunded numeric, p_reversed boolean, p_superseded boolean)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
    SELECT CASE WHEN coalesce(p_reversed, false) THEN 'REVERSED'
                WHEN coalesce(p_confirmed, false) AND coalesce(p_refunded, 0) > 0 AND coalesce(p_refunded, 0) >= p_amount THEN 'REFUNDED'
                WHEN coalesce(p_confirmed, false) AND coalesce(p_refunded, 0) > 0 THEN 'PART_REFUNDED'
                WHEN coalesce(p_confirmed, false) THEN 'SUCCESSFUL'
                WHEN NOT coalesce(p_expired, false) THEN 'PENDING'
                WHEN coalesce(p_superseded, false) THEN 'SUPERSEDED'
                ELSE 'EXPIRED' END
$fn$;
COMMENT ON FUNCTION finance.enquiry_status(boolean, boolean, numeric, numeric, boolean, boolean) IS
  'V811: the status of a payment row — REVERSED, REFUNDED, PART_REFUNDED, SUCCESSFUL, PENDING, EXPIRED ("expired unpaid", never failed money) or SUPERSEDED (an unpaid reference the payer replaced by a later paid one for the same purpose and session); the payment enquiry and reporting.master_payments read it alike.';

/* money received: a confirmed payment not reversed, of a category that is revenue (never the Bursary's gateway test), and new money — a
   CARRIED row is an overpayment moved on from an earlier session (V781) and a 'NELFUND wallet' row spends money received as a wallet top-up
   (V795): both are shown apart, never added to it */
CREATE FUNCTION finance.enquiry_received(p_status text, p_revenue boolean, p_channel text)
RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
    SELECT coalesce(p_status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED'), false) AND coalesce(p_revenue, true)
           AND coalesce(p_channel, '') NOT IN ('CARRIED', 'NELFUND wallet')
$fn$;
COMMENT ON FUNCTION finance.enquiry_received(text, boolean, text) IS
  'V811: whether a payment row is money received — confirmed and not reversed (SUCCESSFUL, PART_REFUNDED or REFUNDED), its category revenue (GATEWAY_TEST is not), its channel neither CARRIED (an overpayment carried from an earlier session) nor NELFUND wallet (wallet money already received as a top-up, spent).';

/* the gateway a row came by when no gateway said so: by its channel — the old portal, a hand or bank confirmation, the wallet, a carried credit */
CREATE FUNCTION finance.enquiry_channel_bucket(p_channel text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
    SELECT CASE WHEN p_channel IS NULL OR btrim(p_channel) = '' THEN NULL
                WHEN p_channel = 'CARRIED' THEN 'CARRIED'
                WHEN p_channel ~* 'wallet' THEN 'WALLET'
                WHEN p_channel ~* '^(legacy|old[- ]portal)' THEN 'LEGACY'
                ELSE 'MANUAL/BANK' END
$fn$;

/* one gateway a row: the gateway of the latest settled gateway event of a confirmed row, else the latest checkout opened on the reference,
   else the channel's bucket */
CREATE FUNCTION finance.enquiry_gateway(p_reference text, p_confirmed boolean, p_channel text)
RETURNS text LANGUAGE sql STABLE AS $fn$
    SELECT coalesce(
        CASE WHEN p_confirmed THEN (SELECT e.gateway FROM finance.gateway_event e
                                     WHERE e.reference = p_reference AND e.outcome IN ('SETTLED', 'ALREADY_SETTLED')
                                     ORDER BY e.received_at DESC LIMIT 1) END,
        (SELECT a.gateway FROM finance.gateway_attempt a WHERE a.reference = p_reference ORDER BY a.opened_at DESC LIMIT 1),
        finance.enquiry_channel_bucket(p_channel))
$fn$;
COMMENT ON FUNCTION finance.enquiry_gateway(text, boolean, text) IS
  'V811: the one gateway of a payment row — the gateway of its latest SETTLED or ALREADY_SETTLED event when confirmed, else of the latest checkout opened on the reference, else the channel''s bucket (LEGACY, MANUAL/BANK, WALLET, CARRIED).';

/* the reversals: (a) an applicant fee the Bursary reversed (V420: the reference loses its confirmation; the amount and the confirmation
   reversed are the reversal's), (b) a confirmed payment Interswitch reversed on PAYDirect — the reversal carries the Payment Log Id of the
   SETTLED gateway event of that very payment (a reversal of a second payment on the same reference, ALREADY_SETTLED, does not reverse the
   first; one on a reference never confirmed reverses nothing), and the Bursary has not resolved the reversal's event saying the payment
   stands. p_refs NULL reads every reference. */
CREATE FUNCTION finance.enquiry_reversals(p_refs text[])
RETURNS TABLE(reference text, kind text, amount numeric, confirmed_at timestamptz, reversed_at timestamptz, log_id text)
LANGUAGE sql STABLE AS $fn$
    SELECT DISTINCT ON (y.reference) y.reference, y.kind, y.amount, y.confirmed_at, y.reversed_at, y.log_id FROM (
        SELECT v.reference, 'BURSARY_REVERSAL' AS kind, v.amount, v.confirmed_at, v.reversed_at, NULL::text AS log_id
          FROM admissions.fee_reversal v
         WHERE p_refs IS NULL OR v.reference = ANY (p_refs)
        UNION ALL
        SELECT e.reference, 'GATEWAY_REVERSAL', c.amount, c.confirmed_at, x.received_at, x.payment_log_id
          FROM finance.paydirect_inbox x
          JOIN finance.gateway_event e ON e.outcome = 'SETTLED' AND e.gateway_ref IS NOT NULL AND e.reference IS NOT NULL
                                      AND finance.log_id_key(e.gateway_ref) IN (finance.log_id_key(x.payment_log_id), finance.log_id_key(x.payment ->> 'OriginalPaymentLogId'))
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
                              AND s.resolved_at IS NOT NULL AND s.resolution ~* '\mstands?\M')) y
     ORDER BY y.reference, y.reversed_at DESC
$fn$;
COMMENT ON FUNCTION finance.enquiry_reversals(text[]) IS
  'V811: the payments reversed — BURSARY_REVERSAL, an applicant fee confirmed in error and reversed by the Bursary (admissions.fee_reversal: its amount and the confirmation reversed), and GATEWAY_REVERSAL, a confirmed payment whose PAYDirect reversal (finance.paydirect_inbox.is_reversal) carries the Payment Log Id of the payment''s own SETTLED gateway event (finance.log_id_key), unless the Bursary resolved the reversal''s gateway event with words saying the payment stands. NULL reads every reference.';

-- ── 3 · the filtered rows, worked out once on narrow columns ──────────────────────────────────────────────────────────────────────
/* Every payment row of the five payers (students, applicants, postgraduate applicants, JUPEB and inter-university transfer applicants,
   as reporting.payments reads them), held to the filters p_f as the API bounded them, as it stood at p_as_of: a reference generated after
   it is not in the set and a payment confirmed after it reads unconfirmed, so every page and every export of one enquiry read the same
   rows. Archived payments are never in it (V670). The columns are the narrow ones every figure needs; names, labels and the gateway are
   the page's (finance.enquiry_rows). p_level works the level out (finance.enquiry_level) for a breakdown by it; a level filter always does.
   Keys of p_f: facs (the College's faculties, forced by the API), fac, dept, prog, session, from, to (Lagos days of the payment date —
   confirmed, else generated), semester, level, cohort, adm (entry session), cats (category codes), purpose, status (statuses), channel,
   gateway, ref (the portal or the gateway reference), receipt, amin, amax, name, number, jamb, sex, sstatus (the payer's status), src, q. */
/* the filters of an enquiry as the API bounded them, parsed once: read at plan time (an immutable function of a constant), so a filter
   not asked costs nothing */
CREATE TYPE finance.enquiry_filter AS (facs text[], fac text, dept text, prog text, session text, d_from date, d_to date, semester integer, level integer,
                                       cohort uuid, adm text, cats text[], purpose text, status text[], channel text, gateway text, ref text, ref_raw text,
                                       receipt text, amin numeric, amax numeric, name text, number text, jamb text, sex text, sstatus text, src text, q text);
COMMENT ON TYPE finance.enquiry_filter IS 'V811: the payment enquiry''s filters, parsed from the jsonb the API sends (finance.enquiry_filter_of).';

CREATE FUNCTION finance.enquiry_filter_of(p_f jsonb)
RETURNS finance.enquiry_filter LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE f finance.enquiry_filter;
BEGIN
    f.facs := CASE WHEN jsonb_typeof(p_f -> 'facs') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(p_f -> 'facs')) END;
    f.fac := nullif(btrim(p_f ->> 'fac'), '');
    f.dept := nullif(btrim(p_f ->> 'dept'), '');
    f.prog := nullif(btrim(p_f ->> 'prog'), '');
    f.session := nullif(btrim(p_f ->> 'session'), '');
    f.d_from := nullif(btrim(p_f ->> 'from'), '')::date;
    f.d_to := nullif(btrim(p_f ->> 'to'), '')::date;
    f.semester := nullif(btrim(p_f ->> 'semester'), '')::int;
    f.level := nullif(btrim(p_f ->> 'level'), '')::int;
    f.cohort := nullif(btrim(p_f ->> 'cohort'), '')::uuid;
    f.adm := nullif(btrim(p_f ->> 'adm'), '');
    f.cats := CASE WHEN jsonb_typeof(p_f -> 'cats') = 'array' AND jsonb_array_length(p_f -> 'cats') > 0 THEN ARRAY(SELECT upper(jsonb_array_elements_text(p_f -> 'cats'))) END;
    f.purpose := upper(nullif(btrim(p_f ->> 'purpose'), ''));
    f.status := CASE WHEN jsonb_typeof(p_f -> 'status') = 'array' AND jsonb_array_length(p_f -> 'status') > 0 THEN ARRAY(SELECT upper(jsonb_array_elements_text(p_f -> 'status'))) END;
    f.channel := nullif(btrim(p_f ->> 'channel'), '');
    f.gateway := nullif(btrim(p_f ->> 'gateway'), '');
    f.ref := upper(nullif(btrim(p_f ->> 'ref'), ''));
    f.ref_raw := nullif(btrim(p_f ->> 'ref'), '');
    f.receipt := upper(nullif(btrim(p_f ->> 'receipt'), ''));
    f.amin := nullif(btrim(p_f ->> 'amin'), '')::numeric;
    f.amax := nullif(btrim(p_f ->> 'amax'), '')::numeric;
    f.name := nullif(btrim(p_f ->> 'name'), '');
    f.number := upper(nullif(btrim(p_f ->> 'number'), ''));
    f.jamb := upper(nullif(btrim(p_f ->> 'jamb'), ''));
    f.sex := upper(left(nullif(btrim(p_f ->> 'sex'), ''), 1));
    f.sstatus := upper(nullif(btrim(p_f ->> 'sstatus'), ''));
    f.src := upper(nullif(btrim(p_f ->> 'src'), ''));
    f.q := nullif(btrim(p_f ->> 'q'), '');
    RETURN f;
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_filter_of(jsonb) IS
  'V811: the payment enquiry''s filters parsed from the jsonb the API sends — facs, fac, dept, prog, session, from, to, semester, level, cohort, adm, cats, purpose, status, channel, gateway, ref, receipt, amin, amax, name, number, jamb, sex, sstatus, src, q.';

CREATE FUNCTION finance.enquiry_base(p_f jsonb, p_as_of timestamptz, p_level boolean DEFAULT false)
RETURNS TABLE(src text, payment_id uuid, reference text, receipt_no text, label text, category text, purpose_code text, revenue boolean,
              amount numeric, at_key timestamptz, generated_at timestamptz, confirmed_at timestamptz, expires_at timestamptz, channel text,
              session text, semester integer, student_id uuid, payer_key text, faculty_code text, dept_code text, programme_code text,
              level integer, refunded numeric, reversed boolean, status text, received boolean)
LANGUAGE sql STABLE
AS $fn$
    WITH
    pm AS MATERIALIZED (SELECT m.kind, m.purpose, m.code, finance.purpose_semester(m.purpose) AS sem FROM finance.category_memo m),
    rf AS MATERIALIZED (SELECT x.source_reference AS reference, sum(x.amount) AS amount FROM finance.refund x
                         WHERE x.state = 'PAID' AND x.source_reference IS NOT NULL GROUP BY x.source_reference),
    rv AS MATERIALIZED (SELECT x.reference, x.kind, x.amount, x.confirmed_at FROM finance.enquiry_reversals(NULL) x),
    cy AS MATERIALIZED (SELECT c.years, c.into_years FROM policy.cancelled_years() c(years, into_years)),
    cs AS MATERIALIZED (SELECT c.admissions, c.firsts FROM policy.cohort_starts() c(admissions, firsts)),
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
           finance.enquiry_received(z.st, z.revenue, z.channel)
      FROM (SELECT y.*, finance.enquiry_status(y.conf IS NOT NULL, y.expires_at <= p_as_of, y.amount, y.refunded, y.reversed, y.sup) AS st FROM y) z
      CROSS JOIN LATERAL (SELECT finance.enquiry_filter_of(p_f) AS f) q
     WHERE ((q.f).d_from IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date >= (q.f).d_from)
       AND ((q.f).d_to IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date <= (q.f).d_to)
       AND ((q.f).amin IS NULL OR z.amount >= (q.f).amin) AND ((q.f).amax IS NULL OR z.amount <= (q.f).amax)
       AND ((q.f).status IS NULL OR z.st = ANY ((q.f).status))
       AND ((q.f).gateway IS NULL OR finance.enquiry_gateway(z.reference, z.conf IS NOT NULL, z.channel) = (q.f).gateway)
$fn$;

-- ── 4 · the cards and every breakdown in one statement; the page of rows; one payment's detail ─────────────────────────────────────
/* The figures of an enquiry, worked out from its rows once (GROUPING SETS): dim ALL (the cards), MONTH (Lagos), DEPARTMENT, PROGRAMME,
   LEVEL (as at the payment's session), CATEGORY, OTHER (the purposes the categories read as Other, by their own label), COHORT (the MBBS
   cohort the payer is in now), STATUS, SESSION, and PAYERS (distinct payers of money received, STUDENT and APPLICANT — counted in one
   grouping set alone). n counts every row but the superseded references; ok the confirmed payments not reversed; received is money received
   (finance.enquiry_received); refunded the refunds paid against rows not reversed, each up to its amount; net_refunded the part of it against
   money received; reversed the amount reversed; wallet and carried the payments settled from the wallet and carried from an earlier session
   (never received). */
CREATE FUNCTION finance.enquiry_summary(p_f jsonb, p_as_of timestamptz)
RETURNS TABLE(dim text, key text, n bigint, ok bigint, pending bigint, expired bigint, superseded bigint, reversed_n bigint, refunded_n bigint,
              received numeric, refunded numeric, net_refunded numeric, reversed numeric, wallet numeric, carried numeric)
LANGUAGE plpgsql STABLE
SET plan_cache_mode TO 'force_custom_plan'
SET jit TO 'off'
AS $fn$
#variable_conflict use_column
BEGIN
RETURN QUERY
    WITH b AS MATERIALIZED (
        SELECT x.src, x.payer_key, x.dept_code, x.programme_code, x.level, x.category, x.label, x.status, x.session, x.amount, x.refunded, x.received,
               x.channel, x.student_id, x.at_key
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
               coalesce(sum(b.amount) FILTER (WHERE b.received), 0) AS received,
               coalesce(sum(least(b.refunded, b.amount)) FILTER (WHERE b.status <> 'REVERSED'), 0) AS refunded,
               coalesce(sum(least(b.refunded, b.amount)) FILTER (WHERE b.received), 0) AS net_refunded,
               coalesce(sum(b.amount) FILTER (WHERE b.status = 'REVERSED'), 0) AS reversed,
               coalesce(sum(b.amount) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'NELFUND wallet'), 0) AS wallet,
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
         GROUP BY GROUPING SETS ((), (c.month), (c.dept_code), (c.programme_code), (c.level), (c.category), (c.other_label), (c.cohort), (c.status), (c.session)))
    SELECT g.dim, g.key, coalesce(g.n, 0), coalesce(g.ok, 0), coalesce(g.pending, 0), coalesce(g.expired, 0), coalesce(g.superseded, 0), coalesce(g.reversed_n, 0),
           coalesce(g.refunded_n, 0), g.received, g.refunded, g.net_refunded, g.reversed, g.wallet, g.carried
      FROM g WHERE NOT (g.dim = 'OTHER' AND g.key IS NULL)
    UNION ALL
    -- the distinct payers of money received, students and applicants apart: one grouping, one pass
    SELECT 'PAYERS', x.kind, count(DISTINCT x.payer_key), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
      FROM (SELECT CASE WHEN b.src = 'STUDENT' THEN 'STUDENT' ELSE 'APPLICANT' END AS kind, b.payer_key FROM b WHERE b.received) x
     GROUP BY x.kind;
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_summary(jsonb, timestamptz) IS
  'V811: the payment enquiry''s cards and breakdowns (by month, department, programme, level, category, the Other category''s own labels, MBBS cohort, status, session) and its distinct payers of money received (students, applicants), from one pass over finance.enquiry_base.';

/* a page of the enquiry's rows, newest first (or oldest, or by amount), by keyset — the sort key and payment id of the last row read
   (p_after_key, p_after_id) — over the set as it stood at p_as_of; match_count is the whole set's (on the first page, p_count) and every
   name, label, level and gateway is worked out for the page alone */
CREATE FUNCTION finance.enquiry_rows(p_f jsonb, p_as_of timestamptz, p_sort text, p_after_key numeric, p_after_id uuid, p_limit integer, p_count boolean)
RETURNS TABLE(match_count bigint, match_total numeric, sort_key numeric, src text, payment_id uuid, reference text, receipt_no text, number text, surname text, other_names text,
              faculty_code text, faculty text, dept_code text, department text, programme_code text, programme text, level integer, cohort text,
              session text, semester integer, category text, category_label text, purpose_code text, purpose_label text, purpose text,
              amount numeric, refunded numeric, paid_on timestamptz, generated_at timestamptz, confirmed_at timestamptz, expires_at timestamptz,
              channel text, gateway text, gateway_reference text, status text, received boolean)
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
    WITH b AS MATERIALIZED (SELECT x.* FROM finance.enquiry_base(p_f, p_as_of, false) x),
    tot AS (SELECT count(*) AS n, coalesce(sum(b.amount) FILTER (WHERE b.received), 0) AS t FROM b WHERE p_count),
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
           pg.status, pg.received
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
  'V811: a page of the payment enquiry (at most 5,000 rows) by keyset on (sort key, payment id) — date_desc (the default), date_asc, amount_desc, amount_asc — over finance.enquiry_base as it stood at p_as_of; match_count and match_total (money received) of the whole set when p_count; names, labels, the level as at the payment''s session, the MBBS cohort, the gateway and the gateway''s reference for the page''s rows alone.';

/* who a reference's payment belongs to, for the scope check before its detail is read: the faculty of the payer's programme (NULL for a
   payer of no programme the portal knows), and the student when there is one */
CREATE FUNCTION finance.enquiry_payer(p_reference text)
RETURNS TABLE(src text, payment_id uuid, faculty_code text, student_id uuid)
LANGUAGE sql STABLE AS $fn$
    SELECT 'STUDENT', r.id, p.faculty_code, r.student_id
      FROM finance.payment_reference r JOIN people.student st ON st.id = r.student_id LEFT JOIN ref.programme p ON p.code = st.programme_code
     WHERE r.reference = upper(btrim(p_reference)) AND r.archived_at IS NULL
    UNION ALL
    SELECT 'APPLICANT', fr.id, p.faculty_code, s.id
      FROM admissions.fee_reference fr JOIN admissions.application a ON a.id = fr.application_id JOIN admissions.candidate c ON c.id = a.candidate_id
      LEFT JOIN people.student s ON s.candidate_id = c.id
      LEFT JOIN (SELECT DISTINCT ON (pn.name) pn.name, pn.code FROM ref.programme pn ORDER BY pn.name, pn.archived, pn.code) pnm ON pnm.name = c.programme
      LEFT JOIN ref.programme p ON p.code = pnm.code
     WHERE fr.reference = upper(btrim(p_reference))
    UNION ALL
    SELECT 'PG', fr.id, p.faculty_code, pa.student_id
      FROM admissions.pg_fee_reference fr JOIN admissions.pg_application pa ON pa.id = fr.application_id LEFT JOIN ref.programme p ON p.code = pa.programme_code
     WHERE fr.reference = upper(btrim(p_reference))
    UNION ALL
    SELECT 'JUPEB', jf.id, p.faculty_code, NULL::uuid
      FROM jupeb.fee_reference jf JOIN jupeb.application ja ON ja.id = jf.application_id LEFT JOIN ref.programme p ON p.code = ja.programme_code
     WHERE jf.reference = upper(btrim(p_reference))
    UNION ALL
    SELECT 'IUT', f.id, p.faculty_code, a.student_id
      FROM admissions.iut_fee_reference f JOIN admissions.iut_application a ON a.id = f.application_id LEFT JOIN ref.programme p ON p.code = a.programme_code
     WHERE f.reference = upper(btrim(p_reference))
    LIMIT 1
$fn$;
COMMENT ON FUNCTION finance.enquiry_payer(text) IS
  'V811: the payer of a reference — its source, payment id, the faculty of the payer''s programme (NULL when the portal knows none: a College office is refused it) and the student — read before a payment''s detail so the office''s scope is checked first. An archived payment has none.';

/* one payment, as the enquiry reads it, with everything that happened to it: the gateway's words and checkouts (gateway failures appear
   here, never as an amount), the refunds and the reversal, the corrections (swaps, reallocations, archive reviews) — no personal data of
   another person */
CREATE FUNCTION finance.enquiry_detail(p_reference text)
RETURNS jsonb
LANGUAGE plpgsql STABLE
SET jit TO 'off'
AS $fn$
DECLARE v_ref text := upper(btrim(p_reference)); v_row jsonb; v_pid uuid;
BEGIN
    SELECT to_jsonb(x) INTO v_row FROM finance.enquiry_rows(jsonb_build_object('ref', v_ref), now(), 'date_desc', NULL, NULL, 5, false) x
     WHERE x.reference = v_ref LIMIT 1;
    IF v_row IS NULL THEN RETURN NULL; END IF;
    v_pid := (v_row ->> 'payment_id')::uuid;
    RETURN v_row - 'match_count' - 'match_total' - 'sort_key' || jsonb_build_object(
        'events', coalesce((SELECT jsonb_agg(jsonb_build_object('at', e.received_at, 'gateway', e.gateway, 'source', e.source, 'event', e.event, 'outcome', e.outcome,
                                                                'status', e.status, 'amount', e.amount, 'gateway_reference', e.gateway_ref, 'times', e.times,
                                                                'resolved_at', e.resolved_at, 'resolution', e.resolution) ORDER BY e.received_at)
                              FROM finance.gateway_event e WHERE e.reference = v_ref), '[]'::jsonb),
        'attempts', coalesce((SELECT jsonb_agg(jsonb_build_object('at', a.opened_at, 'gateway', a.gateway, 'kind', a.kind, 'checked_at', a.checked_at, 'checks', a.checks) ORDER BY a.opened_at)
                                FROM finance.gateway_attempt a WHERE a.reference = v_ref), '[]'::jsonb),
        'refunds', coalesce((SELECT jsonb_agg(jsonb_build_object('reference', f.reference, 'amount', f.amount, 'state', f.state, 'proposed_at', f.proposed_at,
                                                                 'approved_at', f.approved_at, 'paid_on', f.paid_on, 'paid_at', f.paid_at, 'reason', f.reason) ORDER BY f.proposed_at)
                               FROM finance.refund f WHERE f.source_reference = v_ref), '[]'::jsonb),
        'reversals', coalesce((SELECT jsonb_agg(jsonb_build_object('kind', x.kind, 'amount', x.amount, 'confirmed_at', x.confirmed_at, 'reversed_at', x.reversed_at))
                                 FROM finance.enquiry_reversals(ARRAY[v_ref]) x), '[]'::jsonb),
        'reversal_notices', coalesce((SELECT jsonb_agg(jsonb_build_object('at', i.received_at, 'amount', i.amount, 'state', i.state, 'log_id', i.payment_log_id) ORDER BY i.received_at)
                                        FROM finance.paydirect_inbox i WHERE i.reference = v_ref AND i.is_reversal), '[]'::jsonb),
        'swaps', coalesce((SELECT jsonb_agg(jsonb_build_object('ref', s.swap_ref, 'kind', s.kind, 'status', s.status, 'amount', s.amount, 'session', s.session,
                                                               'initiated_at', s.initiated_at, 'executed_at', s.executed_at) ORDER BY s.initiated_at)
                             FROM finance.payment_swap s WHERE s.payment_id = v_pid), '[]'::jsonb),
        'reallocations', coalesce((SELECT jsonb_agg(jsonb_build_object('ref', r.realloc_ref, 'kind', r.kind, 'status', r.status, 'amount', r.amount, 'from_purpose', r.from_purpose,
                                                                       'from_session', r.from_session, 'to_purpose', r.to_purpose, 'to_session', r.to_session,
                                                                       'initiated_at', r.initiated_at, 'executed_at', r.executed_at) ORDER BY r.initiated_at)
                                     FROM finance.payment_reallocation r WHERE r.payment_id = v_pid), '[]'::jsonb),
        'archives', coalesce((SELECT jsonb_agg(jsonb_build_object('ref', a.archive_ref, 'state', a.state, 'outcome', a.outcome, 'reason_code', a.reason_code,
                                                                  'archived_at', a.archived_at, 'settled_at', a.settled_at) ORDER BY a.archived_at)
                                FROM finance.payment_archive a WHERE a.payment_id = v_pid), '[]'::jsonb));
END
$fn$;
COMMENT ON FUNCTION finance.enquiry_detail(text) IS
  'V811: one payment as the payment enquiry reads it (its row, status, gateway and gateway reference, receipt) with its gateway events (failures included, never counted as money) and checkouts, the refunds paid or proposed against it, its reversal, the PAYDirect reversal notices on it, and the swaps, reallocations and archive reviews of it. NULL for a reference the enquiry has no row of (an archived payment).';

-- ── 5 · what is owed against what is paid: the outstanding-payment enquiry ────────────────────────────────────────────────────────
/* The categories that keep an obligation, each read by its own engine for the population in scope (p_f: facs, fac, dept, prog, level,
   cohort, adm, sex, sstatus, q), one row a payer:
     NOT_STATED  the fee is not stated, so nobody owes or has paid by it      NO_CHARGE  nothing is charged (not required, a fee of 0)
     PAID        paid in full                                                  PART_PAID  part paid (pending: a reference for it is open too)
     PENDING     nothing paid yet but a reference is open and unexpired — a payment may be on its way; never counted as unpaid
     NOT_PAID    nothing paid, no reference open
   NOT_STATED and NO_CHARGE are decided before PAID: nothing is read as paid because nothing is due. "paid" is verified money (confirmed, not
   archived); the school-fees engine does not net refunds (the transfer engine does), as the Fee Report reads it.
     SCHOOL_FEES  ACTIVE and PROBATION students, and ADMITTED students whose entry session is the session — each read in their own current
                  session (people.student_current_session: an MBBS student may stand a session behind); p_session keeps the students
                  whose own session it is. Payable and paid as finance.session_positions reads them (the Fee Report), by the scoped readers
                  (finance.fee_profiles_of, fee_sums_of, session_payments_of), the fee stated once a fee profile (finance.fee_stated).
     GST (EPS)    the kept GST/EPS population (finance.gst_population_kept_of; the API keeps it first) — one GST/EPS fee.
     SIWES        the students SIWES binds (registration.siwes_roster) and those holding a SIWES course unpaid (siwes_entries_unpaid).
     SUMMER_SEMESTER  the Summer charges (registration.summer_charge, DUE or PAID; a DUE charge with an open reference is pending).
     ACCEPTANCE   the released offers (admissions.acceptance_fee_monitor) — applicants: faculty, department, programme and search only.
     TRANSFER     inter-departmental transfer applications (people.transfer_fee_monitor; an old-portal payment still awaiting its
                  application is a credit, not an obligation, and is left out).
     HOSTEL       the session's hostel allocations (a HELD allocation within its hold is pending).
   Every branch is held to the faculties in scope by the payer's programme. */
CREATE FUNCTION finance.outstanding_enquiry(p_category text, p_session text, p_semester integer, p_f jsonb)
RETURNS TABLE(category text, person_id uuid, src text, number text, surname text, other_names text, faculty_code text, dept_code text, programme_code text,
              level integer, session text, expected numeric, paid numeric, balance numeric, status text, pending boolean, open_reference text, note text)
LANGUAGE plpgsql STABLE
-- not force_custom_plan: the readers it calls once a student or a fee profile (people.student_current_session, finance.fee_stated) would be
-- planned again at every call (7.5 s instead of 0.5 s for the College's 416 fee profiles on the live-shaped copy)
SET plan_cache_mode TO 'auto'
SET jit TO 'off'
AS $fn$
#variable_conflict use_column
DECLARE
    v_cat text := upper(btrim(coalesce(p_category, '')));
    v_facs text[] := CASE WHEN jsonb_typeof(p_f -> 'facs') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(p_f -> 'facs')) END;
    v_fac text := nullif(btrim(p_f ->> 'fac'), '');
    v_dept text := nullif(btrim(p_f ->> 'dept'), '');
    v_prog text := nullif(btrim(p_f ->> 'prog'), '');
    v_level int := nullif(btrim(p_f ->> 'level'), '')::int;
    v_cohort uuid := nullif(btrim(p_f ->> 'cohort'), '')::uuid;
    v_adm text := nullif(btrim(p_f ->> 'adm'), '');
    v_sex text := upper(left(nullif(btrim(p_f ->> 'sex'), ''), 1));
    v_sstatus text := upper(nullif(btrim(p_f ->> 'sstatus'), ''));
    v_q text := nullif(btrim(p_f ->> 'q'), '');
    v_session text := coalesce(nullif(btrim(p_session), ''), CASE WHEN v_cat <> 'SCHOOL_FEES' THEN policy.university_current_session() END);
    v_ids uuid[];
    v_all uuid[];
    v_s text;
BEGIN
    IF v_cat = 'EPS' THEN v_cat := 'GST'; END IF;
    -- the students in scope (a duplicate record never owes)
    IF v_cat IN ('SCHOOL_FEES', 'GST', 'SIWES', 'SUMMER_SEMESTER', 'TRANSFER', 'HOSTEL') THEN
        v_all := ARRAY(
            SELECT st.id FROM people.student st JOIN ref.programme p ON p.code = st.programme_code
             WHERE st.duplicate_of IS NULL
               AND (v_facs IS NULL OR p.faculty_code = ANY (v_facs)) AND (v_fac IS NULL OR p.faculty_code = v_fac)
               AND (v_dept IS NULL OR p.dept_code = v_dept) AND (v_prog IS NULL OR p.code = v_prog)
               AND (v_level IS NULL OR st.current_level = v_level) AND (v_adm IS NULL OR st.entry_session = v_adm)
               AND (v_sex IS NULL OR upper(left(coalesce(st.sex, 'U'), 1)) = v_sex) AND (v_sstatus IS NULL OR st.status = v_sstatus)
               AND (v_cohort IS NULL OR EXISTS (SELECT 1 FROM college.batch_member bm WHERE bm.student_id = st.id AND bm.batch_id = v_cohort))
               AND (v_q IS NULL OR st.matric_no ILIKE '%' || v_q || '%' OR st.admission_no ILIKE '%' || v_q || '%'
                    OR concat_ws(' ', st.surname, st.other_names) ILIKE '%' || v_q || '%' OR concat_ws(' ', st.other_names, st.surname) ILIKE '%' || v_q || '%'));
    END IF;

    IF v_cat = 'SCHOOL_FEES' THEN
        -- each student in their own current session; the session asked keeps those whose own session it is
        FOR v_s, v_ids IN
            SELECT x.own, array_agg(x.id) FROM (
                SELECT st.id, st.status, st.entry_session, people.student_current_session(st.id) AS own
                  FROM people.student st WHERE st.id = ANY (v_all) AND st.status IN ('ACTIVE', 'PROBATION', 'ADMITTED')) x
             WHERE x.own IS NOT NULL AND (v_session IS NULL OR x.own = v_session)
               AND (x.status IN ('ACTIVE', 'PROBATION') OR x.entry_session = x.own)
             GROUP BY x.own ORDER BY x.own
        LOOP
            RETURN QUERY
            WITH prof AS MATERIALIZED (SELECT fp.student_id, fp.profile_key FROM finance.fee_profiles_of(v_s, v_ids) fp),
            sums AS MATERIALIZED (SELECT x.profile_key, x.due_before, x.due_upto, x.fee FROM finance.fee_sums_of(v_s, p_semester, v_ids) x),
            pay AS MATERIALIZED (SELECT x.student_id, x.total FROM finance.session_payments_of(v_s, v_ids) x),
            rep AS (SELECT DISTINCT ON (pr.profile_key) pr.profile_key, pr.student_id FROM prof pr ORDER BY pr.profile_key, pr.student_id),
            -- a profile a FEE line already charges is stated; finance.fee_stated is asked of the others alone (once a profile)
            stated AS MATERIALIZED (SELECT rep.profile_key,
                                           CASE WHEN coalesce(sm.fee, 0) > 0 THEN true ELSE finance.fee_stated(rep.student_id, v_s) END AS stated
                                      FROM rep LEFT JOIN sums sm ON sm.profile_key = rep.profile_key),
            open_ref AS (SELECT DISTINCT ON (r.student_id) r.student_id, r.reference FROM finance.payment_reference r
                          WHERE r.student_id = ANY (v_ids) AND r.session = v_s AND r.purpose LIKE 'School fees%' AND r.confirmed_at IS NULL
                            AND r.archived_at IS NULL AND r.expires_at > now()
                          ORDER BY r.student_id, r.generated_at DESC),
            pos AS (SELECT pr.student_id, coalesce(sd.stated, false) AS stated,
                           greatest(coalesce(s.due_upto, 0) - coalesce(s.due_before, 0), 0) AS payable,
                           CASE WHEN p_semester IS NULL THEN coalesce(py.total, 0)
                                ELSE least(greatest(coalesce(py.total, 0) - coalesce(s.due_before, 0), 0), greatest(coalesce(s.due_upto, 0) - coalesce(s.due_before, 0), 0)) END AS paid_now,
                           o.reference AS open_reference
                      FROM prof pr LEFT JOIN sums s ON s.profile_key = pr.profile_key LEFT JOIN stated sd ON sd.profile_key = pr.profile_key
                      LEFT JOIN pay py ON py.student_id = pr.student_id LEFT JOIN open_ref o ON o.student_id = pr.student_id)
            SELECT 'SCHOOL_FEES', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, st.current_level, v_s,
                   CASE WHEN q.stated THEN q.payable ELSE 0 END, q.paid_now,
                   CASE WHEN q.stated THEN finance.fee_owed(q.payable, q.paid_now) ELSE 0 END,
                   CASE WHEN NOT q.stated THEN 'NOT_STATED'
                        WHEN q.payable = 0 THEN 'NO_CHARGE'
                        WHEN NOT finance.fee_short(q.payable, q.paid_now) THEN 'PAID'
                        WHEN q.paid_now > 0 THEN 'PART_PAID'
                        WHEN q.open_reference IS NOT NULL THEN 'PENDING'
                        ELSE 'NOT_PAID' END,
                   q.stated AND q.payable > 0 AND finance.fee_short(q.payable, q.paid_now) AND q.open_reference IS NOT NULL,
                   q.open_reference, NULL::text
              FROM pos q JOIN people.student st ON st.id = q.student_id JOIN ref.programme pr ON pr.code = st.programme_code;
        END LOOP;
        RETURN;
    END IF;

    IF v_cat = 'GST' THEN
        RETURN QUERY
        SELECT 'GST', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, coalesce(k.level, st.current_level), v_session,
               CASE WHEN k.required AND k.stated THEN k.fee ELSE 0 END, k.paid,
               CASE WHEN k.required AND k.stated AND k.pay_state NOT IN ('PAID', 'EXEMPT') THEN greatest(k.fee - k.paid, 0) ELSE 0 END,
               CASE WHEN NOT k.required THEN 'NO_CHARGE'
                    WHEN NOT k.stated THEN 'NOT_STATED'
                    WHEN k.fee = 0 OR k.pay_state = 'EXEMPT' THEN 'NO_CHARGE'
                    WHEN k.pay_state = 'PAID' THEN 'PAID'
                    WHEN k.paid > 0 THEN 'PART_PAID'
                    WHEN k.pay_state = 'PENDING' THEN 'PENDING'
                    ELSE 'NOT_PAID' END,
               k.required AND k.stated AND k.pay_state = 'PENDING', CASE WHEN k.pay_state = 'PENDING' THEN k.reference END,
               CASE WHEN NOT k.required THEN k.gst_reason END
          FROM finance.gst_population_kept_of(v_session, p_semester) k JOIN people.student st ON st.id = k.student_id JOIN ref.programme pr ON pr.code = st.programme_code
         WHERE k.student_id = ANY (v_all);
        RETURN;
    END IF;

    IF v_cat = 'SIWES' THEN
        RETURN QUERY
        WITH fee AS (SELECT f.amount FROM finance.siwes_fee f WHERE f.session = v_session AND f.state = 'PUBLISHED'),
        ro AS (SELECT x.student_id, bool_or(x.paid) AS paid, max(x.amount) AS amount FROM registration.siwes_roster(v_session) x GROUP BY x.student_id),
        un AS (SELECT DISTINCT x.student_id FROM registration.siwes_entries_unpaid(v_session) x),
        who AS (SELECT ro.student_id, ro.paid, ro.amount FROM ro UNION SELECT un.student_id, false, NULL::numeric FROM un WHERE un.student_id NOT IN (SELECT ro.student_id FROM ro)),
        open_ref AS (SELECT DISTINCT ON (r.student_id) r.student_id, r.reference FROM finance.payment_reference r
                      WHERE r.session = v_session AND r.purpose ~* '^siwes' AND r.confirmed_at IS NULL AND r.archived_at IS NULL AND r.expires_at > now()
                        AND r.student_id IN (SELECT who.student_id FROM who)
                      ORDER BY r.student_id, r.generated_at DESC)
        SELECT 'SIWES', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, st.current_level, v_session,
               coalesce((SELECT fee.amount FROM fee), 0), CASE WHEN w.paid THEN coalesce(w.amount, (SELECT fee.amount FROM fee), 0) ELSE 0 END,
               CASE WHEN w.paid OR (SELECT fee.amount FROM fee) IS NULL THEN 0 ELSE (SELECT fee.amount FROM fee) END,
               CASE WHEN (SELECT fee.amount FROM fee) IS NULL THEN 'NOT_STATED'
                    WHEN (SELECT fee.amount FROM fee) = 0 THEN 'NO_CHARGE'
                    WHEN w.paid THEN 'PAID'
                    WHEN o.reference IS NOT NULL THEN 'PENDING'
                    ELSE 'NOT_PAID' END,
               NOT w.paid AND o.reference IS NOT NULL, o.reference, NULL::text
          FROM who w JOIN people.student st ON st.id = w.student_id JOIN ref.programme pr ON pr.code = st.programme_code LEFT JOIN open_ref o ON o.student_id = w.student_id
         WHERE w.student_id = ANY (v_all);
        RETURN;
    END IF;

    IF v_cat = 'SUMMER_SEMESTER' THEN
        RETURN QUERY
        WITH ch AS (SELECT c.student_id, coalesce(sum(c.amount) FILTER (WHERE c.state IN ('DUE', 'PAID')), 0) AS expected,
                           coalesce(sum(c.amount) FILTER (WHERE c.state = 'PAID'), 0) AS paid,
                           (array_agg(r.reference ORDER BY r.generated_at DESC) FILTER (WHERE c.state = 'DUE' AND r.reference IS NOT NULL))[1] AS open_reference
                      FROM registration.summer_charge c
                      LEFT JOIN LATERAL (SELECT q.reference, q.generated_at FROM registration.summer_reference_charge l
                                           JOIN finance.payment_reference q ON q.id = l.reference_id
                                          WHERE l.charge_id = c.id AND q.confirmed_at IS NULL AND q.archived_at IS NULL AND q.expires_at > now()
                                          ORDER BY q.generated_at DESC LIMIT 1) r ON c.state = 'DUE'
                     WHERE c.session = v_session AND c.student_id = ANY (v_all)
                     GROUP BY c.student_id)
        SELECT 'SUMMER_SEMESTER', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, st.current_level, v_session,
               ch.expected, ch.paid, greatest(ch.expected - ch.paid, 0),
               CASE WHEN ch.expected = 0 THEN 'NO_CHARGE' WHEN ch.paid >= ch.expected THEN 'PAID' WHEN ch.paid > 0 THEN 'PART_PAID'
                    WHEN ch.open_reference IS NOT NULL THEN 'PENDING' ELSE 'NOT_PAID' END,
               ch.paid < ch.expected AND ch.open_reference IS NOT NULL, ch.open_reference, NULL::text
          FROM ch JOIN people.student st ON st.id = ch.student_id JOIN ref.programme pr ON pr.code = st.programme_code;
        RETURN;
    END IF;

    IF v_cat = 'TRANSFER' THEN
        RETURN QUERY
        SELECT 'TRANSFER', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, st.current_level, coalesce(m.session, v_session),
               coalesce(m.fee_due, 0), coalesce(m.paid_total, 0), coalesce(m.balance, 0),
               CASE WHEN m.band = 'FEE_NOT_STATED' THEN 'NOT_STATED'
                    WHEN m.band IN ('CLOSED', 'NO_FEE') THEN 'NO_CHARGE'
                    WHEN m.band IN ('PAID_IN_FULL', 'SETTLED_IN_PARTS', 'OVERPAID') THEN 'PAID'
                    WHEN m.band = 'PART_PAID' THEN 'PART_PAID'
                    WHEN m.band = 'PENDING' THEN 'PENDING'
                    ELSE 'NOT_PAID' END,
               coalesce(m.pending, false), NULL::text, m.state
          FROM people.transfer_fee_monitor(v_session) m JOIN people.student st ON st.id = m.student_id JOIN ref.programme pr ON pr.code = st.programme_code
         WHERE m.student_id = ANY (v_all) AND m.band IS DISTINCT FROM 'AWAITING_APPLICATION';
        RETURN;
    END IF;

    IF v_cat = 'HOSTEL' THEN
        RETURN QUERY
        SELECT 'HOSTEL', st.id, 'STUDENT', coalesce(st.matric_no, st.admission_no), st.surname, st.other_names, pr.faculty_code, pr.dept_code, pr.code, st.current_level, al.session,
               coalesce(al.fee_amount, 0), CASE WHEN al.fee_status = 'PAID' THEN coalesce(al.fee_amount, 0) ELSE 0 END,
               CASE WHEN coalesce(al.fee_status, 'PAYABLE') = 'PAYABLE' THEN coalesce(al.fee_amount, 0) ELSE 0 END,
               CASE WHEN al.fee_status = 'NO_CHARGE' OR coalesce(al.fee_amount, 0) = 0 THEN 'NO_CHARGE'
                    WHEN al.fee_status = 'PAID' THEN 'PAID'
                    WHEN al.state = 'HELD' AND (al.held_until IS NULL OR al.held_until > now()) THEN 'PENDING'
                    ELSE 'NOT_PAID' END,
               coalesce(al.fee_status, 'PAYABLE') = 'PAYABLE' AND al.state = 'HELD' AND (al.held_until IS NULL OR al.held_until > now()), al.reference, al.state
          FROM hostel.allocation al JOIN people.student st ON st.id = al.student_id JOIN ref.programme pr ON pr.code = st.programme_code
         WHERE al.student_id = ANY (v_all) AND al.session = v_session AND al.ended_at IS NULL AND al.lapsed_at IS NULL AND al.declined_at IS NULL;
        RETURN;
    END IF;

    IF v_cat = 'ACCEPTANCE' THEN
        RETURN QUERY
        SELECT 'ACCEPTANCE', m.application_id, 'APPLICANT', coalesce(m.admission_no, m.application_no), m.surname, m.other_names, p.faculty_code, p.dept_code, p.code,
               NULL::int, v_session, coalesce(m.fee_due, 0), coalesce(m.paid_total, 0), coalesce(m.balance, 0),
               CASE WHEN m.fee_due IS NULL THEN 'NOT_STATED'
                    WHEN m.fee_due = 0 THEN 'NO_CHARGE'
                    WHEN m.band IN ('CONFIRMED_WITHOUT_REFERENCE', 'OVERPAID', 'SETTLED_IN_PARTS', 'PAID_IN_FULL') THEN 'PAID'
                    WHEN m.band = 'PART_PAID' THEN 'PART_PAID'
                    WHEN m.band = 'PENDING' THEN 'PENDING'
                    ELSE 'NOT_PAID' END,
               m.open_reference IS NOT NULL AND m.band IN ('PART_PAID', 'PENDING'), m.open_reference, m.band
          FROM admissions.acceptance_fee_monitor(v_session) m
          LEFT JOIN ref.programme p ON p.code = m.programme_code
         WHERE (v_facs IS NULL OR p.faculty_code = ANY (v_facs)) AND (v_fac IS NULL OR p.faculty_code = v_fac)
           AND (v_dept IS NULL OR p.dept_code = v_dept) AND (v_prog IS NULL OR p.code = v_prog)
           AND v_level IS NULL AND v_cohort IS NULL AND v_sstatus IS NULL
           AND (v_q IS NULL OR m.application_no ILIKE '%' || v_q || '%' OR m.admission_no ILIKE '%' || v_q || '%' OR m.jamb_reg_no ILIKE '%' || v_q || '%'
                OR concat_ws(' ', m.surname, m.other_names) ILIKE '%' || v_q || '%');
        RETURN;
    END IF;
    RAISE EXCEPTION 'ENQUIRY_NO_OBLIGATION: no obligation is kept for %; only its payments can be read', p_category USING ERRCODE = '22023';
END
$fn$;
COMMENT ON FUNCTION finance.outstanding_enquiry(text, text, integer, jsonb) IS
  'V811: the outstanding-payment enquiry — for SCHOOL_FEES (each student in their own current session, as the Fee Report reads payable and paid), GST (EPS), SIWES, SUMMER_SEMESTER, ACCEPTANCE, TRANSFER and HOSTEL, one row a payer in scope with expected, paid (verified), balance and a status: NOT_STATED, NO_CHARGE (both decided before PAID), PAID, PART_PAID (pending when a reference is open too), PENDING (nothing paid, a reference open — never counted as unpaid) or NOT_PAID. Any other category keeps no obligation (ENQUIRY_NO_OBLIGATION).';

/* the categories whose obligation the outstanding enquiry reads */
CREATE FUNCTION finance.enquiry_obligation_categories()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $fn$
    SELECT ARRAY['SCHOOL_FEES', 'GST', 'EPS', 'SIWES', 'SUMMER_SEMESTER', 'ACCEPTANCE', 'TRANSFER', 'HOSTEL']
$fn$;

-- ── 6 · the Master report reads a payment's status by the same rule (reporting.master_payments, restated by anchor) ────────────────
/* Its five words stay its own (SUCCESSFUL, PENDING, FAILED for an expired reference, REVERSED, REFUNDED); what changes is how REVERSED
   is decided: V650 read any PAYDirect reversal notice on a reference — a reversal of a reference never confirmed, or of a second payment
   on it, reversed the payment — and never read the Bursary's reversal of an applicant fee (an expired reference then, read as FAILED).
   Now finance.enquiry_reversals decides it and finance.enquiry_status the rest, so the Master report and the payment enquiry agree row by row. */
CREATE FUNCTION finance.enquiry_master_status(p_status text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
    SELECT CASE p_status WHEN 'PART_REFUNDED' THEN 'SUCCESSFUL' WHEN 'EXPIRED' THEN 'FAILED' WHEN 'SUPERSEDED' THEN 'FAILED' ELSE p_status END
$fn$;
COMMENT ON FUNCTION finance.enquiry_master_status(text) IS
  'V811: the Master report''s word for a payment enquiry status — PART_REFUNDED is SUCCESSFUL there, EXPIRED and SUPERSEDED are FAILED (expired unpaid); the rest are the same.';

DO $v811_master$
DECLARE d text := replace(pg_get_functiondef('reporting.master_payments(text,date,date,jsonb)'::regprocedure), E'\r', '');
        a text[] := ARRAY[
$a1$    reversed AS (SELECT DISTINCT x.reference FROM finance.paydirect_inbox x WHERE x.is_reversal AND x.reference IN (SELECT v.reference FROM v)),$a1$,
$a2$               CASE WHEN rv.reference IS NOT NULL THEN 'REVERSED'
                    WHEN v.confirmed_at IS NOT NULL AND coalesce(rf.amount, 0) >= v.amount THEN 'REFUNDED'
                    WHEN v.confirmed_at IS NOT NULL THEN 'SUCCESSFUL'
                    WHEN v.expires_at IS NOT NULL AND v.expires_at <= now() THEN 'FAILED'
                    ELSE 'PENDING' END AS status,$a2$];
        b text[] := ARRAY[
$b1$    -- V811: a reversal as the payment enquiry reads it (finance.enquiry_reversals): the Bursary's reversal of an applicant fee, or a PAYDirect
    --       reversal of the very payment that confirmed the reference, not resolved as standing
    reversed AS (SELECT x.reference FROM finance.enquiry_reversals(NULL) x WHERE x.reference IN (SELECT v.reference FROM v)),$b1$,
$b2$               -- V811: the payment enquiry's rule (finance.enquiry_status), in the report's own words
               finance.enquiry_master_status(finance.enquiry_status(v.confirmed_at IS NOT NULL, v.expires_at <= now(), v.amount, rf.amount,
                                                                    rv.reference IS NOT NULL, false)) AS status,$b2$];
        n int;
BEGIN
    IF position('-- V811: a reversal as the payment enquiry reads it' in d) > 0 THEN RETURN; END IF;   -- already made
    FOR i IN 1 .. array_length(a, 1) LOOP
        n := (length(d) - length(replace(d, a[i], ''))) / length(a[i]);
        IF n <> 1 THEN RAISE EXCEPTION 'V811: reporting.master_payments is not as it was read (anchor % is there % times)', i, n; END IF;
        d := replace(d, a[i], b[i]);
    END LOOP;
    EXECUTE d;
    d := replace(pg_get_functiondef('reporting.master_payments(text,date,date,jsonb)'::regprocedure), E'\r', '');
    IF position('finance.enquiry_reversals(NULL)' in d) = 0 OR position('finance.enquiry_master_status(finance.enquiry_status(' in d) = 0 THEN
        RAISE EXCEPTION 'V811: reporting.master_payments was not restated';
    END IF;
END $v811_master$;
COMMENT ON FUNCTION reporting.master_payments(text, date, date, jsonb) IS
  'V650: the transactions of the Master report''s period, with their status, refunds and net amount; V811: the status by the payment enquiry''s rule (finance.enquiry_status, finance.enquiry_reversals) in the report''s own words — a PAYDirect reversal counts only against the payment it reverses, and an applicant fee the Bursary reversed reads REVERSED.';

-- ── 7 · the heavier readers named for a slow statement (V546); none of them writes ────────────────────────────────────────────────
INSERT INTO platform.statement_screen (function_name, screens, note) VALUES
  ('finance.enquiry_summary', 'Payment enquiry (cards and charts)', 'V811: one pass over the enquiry''s rows'),
  ('finance.enquiry_rows', 'Payment enquiry (results, exports) · a payment''s detail', 'V811: keyset pages over the enquiry''s rows'),
  ('finance.outstanding_enquiry', 'Outstanding payments', 'V811: expected against verified payments, by category'),
  ('finance.enquiry_detail', 'Payment enquiry (a payment''s detail)', 'V811')
ON CONFLICT (function_name) DO UPDATE SET screens = EXCLUDED.screens, note = EXCLUDED.note, set_at = now();

-- ── the MBBS cohorts' school fees (V810's dashboard) read by this engine ──
/* V810 left a cohort member's school fees to this migration: read per student they took minutes for a cohort on the live-shaped copy;
   the outstanding enquiry reads every member in their own session at once (NOT_STATED, NO_CHARGE, PAID, PART_PAID, PENDING, NOT_PAID —
   a payment pending at the gateway never counted as unpaid), so the cohort dashboard and the enquiry read alike */
CREATE OR REPLACE FUNCTION college.batch_member_rows(p_batch uuid)
RETURNS TABLE(batch_id uuid, batch_code text, batch_name text, batch_level integer, student_id uuid, matric_no text, admission_no text, jamb_reg_no text,
              name text, sex text, level integer, status text, entry_session text, admission_year integer, session text, own_session boolean,
              in_step boolean, joined_at timestamptz, studying boolean, graduated boolean, registered boolean, results_awaited integer,
              professional_awaited boolean, fees text, fees_pending boolean)
LANGUAGE sql STABLE AS $$
    WITH bs AS (SELECT b.* FROM college.batch b WHERE (p_batch IS NULL AND b.status <> 'ARCHIVED') OR b.id = p_batch),
         lv AS (SELECT college.acting_level() AS mine),
         -- V811: school fees from the payment enquiry's engine - every member in their own session, all at once (a cohort: its
         -- members; every cohort: the programmes the College runs)
         fee AS MATERIALIZED (
            SELECT o.person_id, o.status, o.pending FROM finance.outstanding_enquiry('SCHOOL_FEES', NULL, NULL, jsonb_build_object('cohort', p_batch)) o
             WHERE p_batch IS NOT NULL
            UNION ALL
            SELECT o.person_id, o.status, o.pending FROM college.programme_rule r
             CROSS JOIN LATERAL finance.outstanding_enquiry('SCHOOL_FEES', NULL, NULL, jsonb_build_object('prog', r.programme_code)) o
             WHERE p_batch IS NULL)
    SELECT bs.id, bs.code, bs.name, bs.level, s.id, s.matric_no, s.admission_no, s.jamb_reg_no, s.surname || ', ' || s.other_names, s.sex, s.current_level, s.status,
           s.entry_session, college.admission_year_of(s.admission_no, s.entry_session), x.ses, people.own_session(s.id) IS NOT NULL,
           x.ses = coalesce(bs.session, policy.university_current_session()) OR NOT x.studying, m.joined_at, x.studying, s.status = 'GRADUATED',
           x.studying AND (EXISTS (SELECT 1 FROM registration.course_registration r WHERE r.student_id = s.id AND r.session = x.ses AND r.status IN ('SUBMITTED', 'APPROVED', 'LOCKED'))
                           OR EXISTS (SELECT 1 FROM college.enrolment e WHERE e.student_id = s.id AND e.session = x.ses
                                         AND (e.registered_at IS NOT NULL OR EXISTS (SELECT 1 FROM college.enrolment_semester es WHERE es.enrolment_id = e.id AND es.registered_at IS NOT NULL)))),
           -- the courses of their own session registered and approved whose result is not yet published (only that session's are read)
           CASE WHEN x.studying THEN (SELECT count(*)::int FROM registration.course_registration r
                                        JOIN registration.entry e ON e.registration_id = r.id AND e.status IN ('REGISTERED', 'APPROVED')
                                        LEFT JOIN LATERAL assessment.course_final(s.id, e.offering_id) cf ON true
                                       WHERE r.student_id = s.id AND r.session = x.ses AND r.status IN ('APPROVED', 'LOCKED')
                                         AND NOT coalesce(cf.stage = 'PUBLISHED' AND cf.outcome IS NOT NULL, false)) END,
           x.studying AND EXISTS (SELECT 1 FROM college.enrolment e JOIN college.professional_exam pe ON pe.level = e.level
                                   WHERE e.student_id = s.id AND e.state IN ('OPEN', 'RESIT') AND e.registered_at IS NOT NULL AND college.year_reached_final(e.level, e.session)
                                     AND EXISTS (SELECT 1 FROM college.exam_subject es WHERE es.exam_id = pe.id
                                                  AND NOT EXISTS (SELECT 1 FROM college.exam_result er WHERE er.student_id = e.student_id AND er.subject_id = es.id
                                                                     AND er.session = e.session AND er.passed IS NOT NULL))),
           CASE WHEN x.studying THEN f.status END, x.studying AND coalesce(f.pending OR f.status = 'PENDING', false)
      FROM bs JOIN college.batch_member m ON m.batch_id = bs.id JOIN people.student s ON s.id = m.student_id CROSS JOIN lv
      CROSS JOIN LATERAL (SELECT people.student_current_session(s.id) AS ses, s.status IN ('ACTIVE', 'PROBATION') AS studying) x
      LEFT JOIN fee f ON f.person_id = s.id
     WHERE lv.mine IS NULL OR bs.level = lv.mine
     ORDER BY bs.level, bs.name, s.current_level, s.surname, s.other_names;
$$;
ALTER FUNCTION college.batch_member_rows(uuid) SET jit = off;

COMMIT;
