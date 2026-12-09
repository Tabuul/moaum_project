-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- V815 · The University-wide income per line item report, built on the payment enquiry's engine.
--
-- The Bursar asked for one official statement of what the University received, line by line (school fees, acceptance letters,
-- admission checking, GST fees ...), for any period, with counts, amounts, refunds, reversals and the wallet apart, reconciled to the
-- naira with the payment enquiry (V811/V813) so that no two screens ever give two totals for one set of payments.
--
--   1 · finance.enquiry_access learns the kind INCOME_REPORT (the report's reads and exports are recorded like the enquiry's).
--   2 · the enquiry's filter type learns three keys: item (the report line a drill-down opens), received (only the rows that brought
--       in money: received and more than the old portal's wallet covers) and paid (internal: every row that was ever paid); with
--       received or paid the date window is pushed into every source table's confirmation index (sargable), nothing else changes
--       when the keys are absent (every added predicate is TRUE).
--   3 · the report's lines: finance.payment_category.report_label (how a category is named on the report, seeded for the 19 known
--       categories), finance.income_item_tidy / income_item_clean / income_item_label (the item of a payment row: a configured
--       category's report name, or the old portal's own description cleaned of codes, sessions, semesters and personal data),
--       finance.set_report_label (the Bursary names a line).
--   4 · finance.income_apart (refunds that name no payment and the funders' credits, shown apart as the enquiry shows them),
--       finance.income_report (one pass, every roll-up) and finance.income_lines (the table and the cards).
--   5 · finance.report_category_grant: the categories a Student Accounts Officer reads (the Bursar assigns them).
--   6 · the Faculty Financial Controller office (facultyfinance), the three iam functions that learn it by presence-checked
--       restatement, and a guard that stops super, ICT and admin granting THEMSELVES a finance reader office.
--
-- Every edit of a V811/V813 function is a presence-checked in-place edit by anchor against the text the database holds (counted: an
-- anchor not there exactly once stops the migration); a second run changes nothing. Nothing here writes a payment.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'ict', true),
       set_config('moaum.reason', 'V815: the income per line items report', true);

-- a restatement helper of this migration alone: the function as the database holds it, each anchor counted, the new text put in,
-- the function made again and re-read (a marker already there: nothing done). A temp function: gone with the session.
CREATE OR REPLACE FUNCTION pg_temp.v815_restate(p_sig text, p_marker text, p_anchors text[], p_news text[], p_tokens text[])
RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE d text := replace(pg_get_functiondef(p_sig::regprocedure), E'\r', ''); a text; n int; i int; t text;
BEGIN
    IF position(p_marker IN d) > 0 THEN RETURN 'already'; END IF;
    FOR i IN 1 .. cardinality(p_anchors) LOOP
        a := p_anchors[i];
        n := (length(d) - length(replace(d, a, ''))) / length(a);
        IF n <> 1 THEN
            RAISE EXCEPTION 'V815: % is not as it was read (anchor % is there % times)', p_sig, i, n;
        END IF;
    END LOOP;
    FOR i IN 1 .. cardinality(p_anchors) LOOP
        d := replace(d, p_anchors[i], p_news[i]);
    END LOOP;
    EXECUTE d;
    d := replace(pg_get_functiondef(p_sig::regprocedure), E'\r', '');
    IF position(p_marker IN d) = 0 THEN RAISE EXCEPTION 'V815: % was not restated', p_sig; END IF;
    FOREACH t IN ARRAY p_tokens LOOP
        IF position(t IN d) = 0 THEN RAISE EXCEPTION 'V815: % was restated without %', p_sig, t; END IF;
    END LOOP;
    RETURN 'restated';
END $fn$;

-- ── 1 · the access log learns a kind ────────────────────────────────────────────────────────────────────────────────────────────────
DO $v815_kind$
DECLARE c text; def text; kinds text;
BEGIN
    SELECT con.conname, pg_get_constraintdef(con.oid) INTO c, def FROM pg_constraint con
     WHERE con.conrelid = 'finance.enquiry_access'::regclass AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%''QUERY''%' AND pg_get_constraintdef(con.oid) ILIKE '%''OUTSTANDING''%'
       AND con.conname <> 'ck_enquiry_access_export';
    IF c IS NULL THEN RAISE EXCEPTION 'V815: the kind check of finance.enquiry_access was not found'; END IF;
    IF def LIKE '%INCOME_REPORT%' THEN RETURN; END IF;
    -- the kinds it already lists, read from the constraint (one another migration added is kept), and INCOME_REPORT
    SELECT string_agg(quote_literal(m[1]), ',' ORDER BY ord) INTO kinds
      FROM regexp_matches(def, '''([A-Z_]+)''', 'g') WITH ORDINALITY AS t(m, ord);
    EXECUTE format('ALTER TABLE finance.enquiry_access DROP CONSTRAINT %I', c);
    EXECUTE format('ALTER TABLE finance.enquiry_access ADD CONSTRAINT %I CHECK (kind IN (%s,''INCOME_REPORT''))', 'ck_enquiry_access_kind', kinds);
END $v815_kind$;
COMMENT ON TABLE finance.enquiry_access IS
  'V811/V815: each use of the payment enquiry and of the income report — a query of payments (QUERY), its figures (SUMMARY), an outstanding-payment enquiry (OUTSTANDING), one payment''s detail (DETAIL), an export (EXPORT: one row an export, written as its first page is read, with the number of rows it holds) and, from V815, a reading or an export of the income per line item report (INCOME_REPORT: its action — GENERATE, PRINT, EXPORT_XLSX, EXPORT_PDF, EXPORT_CONSOLIDATED — and the totals printed are in its filters) — the person and office (from the audit context), the filters as the API bounded them (the College''s faculties included), the rows, the reference viewed, and the address the request came from (ClientAddress); append-only, read by Internal Audit.';

-- ── 2 · the filter type: item, received, paid ───────────────────────────────────────────────────────────────────────────────────────
DO $v815_type$
DECLARE rel oid := (SELECT typrelid FROM pg_type WHERE oid = 'finance.enquiry_filter'::regtype); a record;
BEGIN
    FOR a IN SELECT * FROM (VALUES ('item', 'text'), ('received', 'boolean'), ('paid', 'boolean')) v(n, t) LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_attribute x WHERE x.attrelid = rel AND x.attname = a.n AND x.attnum > 0 AND NOT x.attisdropped) THEN
            EXECUTE format('ALTER TYPE finance.enquiry_filter ADD ATTRIBUTE %I %s', a.n, a.t);
        END IF;
    END LOOP;
END $v815_type$;

-- ── 3 · the report's names: a category's name on the report, and the item of a payment row ──────────────────────────────────────────
ALTER TABLE finance.payment_category ADD COLUMN IF NOT EXISTS report_label text NULL
    CHECK (report_label IS NULL OR (btrim(report_label) <> '' AND length(report_label) <= 80));
COMMENT ON COLUMN finance.payment_category.report_label IS 'V815: how the income report names the category''s payments (upper case, no codes); NULL = the label in capitals.';

-- one statement, only when something is to be named (a statement trigger rebuilds the category memo over the whole ledger: V427)
DO $v815_seed$
BEGIN
    IF EXISTS (SELECT 1 FROM finance.payment_category c
                 JOIN (VALUES ('SCHOOL_FEES'), ('ACCEPTANCE'), ('CHECKING'), ('APPLICATION'), ('DEFERMENT'), ('WALLET'), ('GST'), ('SIWES'),
                              ('SUMMER_SEMESTER'), ('PG_APPLICATION'), ('HOSTEL_APPLICATION'), ('PG_CHECKING'), ('PG_ACCEPTANCE'), ('TRANSFER'),
                              ('IUT_APPLICATION'), ('EPS'), ('LATE_REGISTRATION'), ('COURSE_REGISTRATION'), ('TRANSCRIPT'), ('EXAMINATION')) v(code) ON v.code = c.code
                WHERE c.report_label IS NULL) THEN
        UPDATE finance.payment_category c SET report_label = v.l
          FROM (VALUES ('SCHOOL_FEES', 'SCHOOL FEES'), ('ACCEPTANCE', 'ACCEPTANCE LETTER'), ('CHECKING', 'ADMISSION CHECKING'),
                       ('APPLICATION', 'APPLICATION FEES'), ('DEFERMENT', 'DEFERMENT FEES'), ('WALLET', 'E-WALLET TOP-UP'), ('GST', 'GST FEES'),
                       ('SIWES', 'SIWES'), ('SUMMER_SEMESTER', 'SUMMER SEMESTER REGISTRATION FEES'), ('PG_APPLICATION', 'PG APPLICATION'),
                       ('HOSTEL_APPLICATION', 'HOSTEL APPLICATION FEES'), ('PG_CHECKING', 'PG ADMISSION CHECKING'),
                       ('PG_ACCEPTANCE', 'PG ACCEPTANCE LETTER'), ('TRANSFER', 'INTER-DEPARTMENTAL TRANSFER FEES'),
                       ('IUT_APPLICATION', 'INTER-UNIVERSITY TRANSFER FEES'), ('EPS', 'EPS PAYMENTS'), ('LATE_REGISTRATION', 'LATE REGISTRATION FEES'),
                       ('COURSE_REGISTRATION', 'COURSE REGISTRATION FEES'), ('TRANSCRIPT', 'TRANSCRIPT PAYMENTS'), ('EXAMINATION', 'EXAMINATION FEES')) v(code, l)
         WHERE c.code = v.code AND c.report_label IS NULL;
    END IF;
END $v815_seed$;

/* the tidy of a name: upper case first (so a lower-case Pay Point code cannot slip past the strip), underscores to spaces, a Pay Point
   code (a leading S001 token, a leading digit code only when a separator follows it, a standalone S001 word) dropped, separators
   trimmed, spaces collapsed, at most 120 characters (the API cuts an item there, so every line stays drillable); '' when nothing is left */
CREATE OR REPLACE FUNCTION finance.income_item_tidy(p_text text)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$
    SELECT left(btrim(regexp_replace(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(
                     regexp_replace(replace(upper(coalesce(p_text, '')), '_', ' '),
                                    '^\s*S[0-9]{3}\M[\s\-:.–]*', ''),
                                  '^\s*[0-9]{3,6}\s*[\-:.–]+\s*', ''),
                               '\mS[0-9]{3}\M', '', 'g'),
                 '^[\s\-:.,–·]+|[\s\-:.,–·]+$', '', 'g'),
               '\s+', ' ', 'g')), 120)
$fn$;
COMMENT ON FUNCTION finance.income_item_tidy(text) IS
  'V815: a name as the income report shows it — upper case, no underscores, no Pay Point code (S001-style token, a digit code before a separator), separators trimmed, spaces collapsed, at most 120 characters; empty when nothing is left. The name of a configured category passes through this alone.';

/* the cleaner of the old portal's own text (category OTHER rows only; stored data is never touched): the tidy, then a trailing
   "(legacy)" and what follows it, a trailing session and a trailing semester (up to three rounds, either order), then a label that holds a
   matriculation / admission / application number, a digit run of seven or more, an e-mail address or a phone shape is dropped whole
   (personal data never reaches a report line), then the tidy again and "MAKE UP" folded to MAKEUP */
CREATE OR REPLACE FUNCTION finance.income_item_clean(p_raw text)
RETURNS text LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $fn$
DECLARE t text; u text; i int;
BEGIN
    u := upper(coalesce(p_raw, ''));
    IF u ~ '[A-Z]{2,8}/[A-Z0-9]{2,8}/[0-9]{2,4}/[0-9]{3,8}' OR u ~ '[0-9]{7,}' OR u ~ '@' OR u ~ '\+?[0-9][0-9 -]{9,}' THEN RETURN ''; END IF;
    t := finance.income_item_tidy(p_raw);
    t := regexp_replace(t, '\s*\(LEGACY\).*$', '');
    FOR i IN 1 .. 3 LOOP
        t := regexp_replace(t, '\s*[·,–-]?\s*[0-9]{4}\s*/\s*[0-9]{4}\s*$', '');
        t := regexp_replace(t, '\s*[·,–-]\s*(FIRST|SECOND|THIRD|SUMMER)?\s*SEMESTER\s*[0-9]?\s*$', '');
        t := regexp_replace(t, '\s*\(LEGACY\).*$', '');
    END LOOP;
    IF t ~ '[A-Z]{2,8}/[A-Z0-9]{2,8}/[0-9]{2,4}/[0-9]{3,8}' OR t ~ '[0-9]{7,}' OR t ~ '@' OR t ~ '\+?[0-9][0-9 -]{9,}' THEN RETURN ''; END IF;
    t := finance.income_item_tidy(t);
    RETURN regexp_replace(t, '\mMAKE[\s-]*UP\M', 'MAKEUP', 'g');
END $fn$;
COMMENT ON FUNCTION finance.income_item_clean(text) IS
  'V815: the old portal''s own description of a payment as one report line — upper case, no "(legacy)", no trailing session or semester, no Pay Point code, MAKE UP read MAKEUP; a text that holds a matriculation, admission or application number, a long digit run, an e-mail address or a phone number is dropped whole (empty), so personal data never becomes a line.';

/* the item of a payment row: a CONFIGURED category (on the register, not OTHER) is named by its report name — the tidy and nothing more,
   so what set_report_label returned is what the report shows; anything else (OTHER, a code not on the register) by the cleaned description,
   a bare number read through the old portal's item codes, and what cannot be named is UNCLASSIFIED PAYMENTS */
CREATE OR REPLACE FUNCTION finance.income_item_label(p_category text, p_report_label text, p_category_label text, p_raw text)
RETURNS text LANGUAGE sql STABLE AS $fn$
    SELECT CASE
        WHEN p_category IS NOT NULL AND p_category <> 'OTHER'
             AND coalesce(nullif(btrim(p_report_label), ''), nullif(btrim(p_category_label), '')) IS NOT NULL
            THEN coalesce(nullif(finance.income_item_tidy(coalesce(nullif(btrim(p_report_label), ''), nullif(btrim(p_category_label), ''))), ''), 'UNCLASSIFIED PAYMENTS')
        ELSE (SELECT CASE WHEN c.v = '' THEN 'UNCLASSIFIED PAYMENTS'
                          WHEN c.v ~ '^[0-9]+$' THEN (SELECT CASE WHEN x.v = '' OR x.v ~ '^[0-9]+$' THEN 'UNCLASSIFIED PAYMENTS' ELSE x.v END
                                                        FROM (SELECT finance.income_item_clean(finance.legacy_item_of(c.v)) AS v) x)
                          ELSE c.v END
                FROM (SELECT finance.income_item_clean(p_raw) AS v) c)
    END
$fn$;
COMMENT ON FUNCTION finance.income_item_label(text, text, text, text) IS
  'V815: the income report line of a payment row — the report name of a configured category (its report_label, else its label, tidied), else the old portal''s cleaned description (a bare number read as the item it names), else UNCLASSIFIED PAYMENTS.';

CREATE OR REPLACE FUNCTION finance.set_report_label(p_code text, p_label text, p_reason text)
RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_code text := upper(btrim(coalesce(p_code, '')));
        v_label text; v_next text; v_i int; v_reason text := btrim(coalesce(p_reason, ''));
BEGIN
    IF v_actor IS NULL OR v_office IS NULL THEN
        RAISE EXCEPTION 'REPORT_LABEL_ACTOR: a report name is set by a person acting in an office' USING ERRCODE = '42501';
    END IF;
    IF v_office NOT IN ('bursar', 'ict', 'admin', 'super') THEN
        RAISE EXCEPTION 'REPORT_LABEL_OFFICE: the names of the income report''s lines are set by the Bursar (or ICT)' USING ERRCODE = '42501';
    END IF;
    IF v_code = 'OTHER' OR NOT EXISTS (SELECT 1 FROM finance.payment_category c WHERE c.code = v_code) THEN
        RAISE EXCEPTION 'REPORT_LABEL_CATEGORY: no payment category % can be named (the old portal''s own descriptions name their own lines)', v_code USING ERRCODE = '22023';
    END IF;
    IF length(v_reason) < 3 OR length(v_reason) > 300 THEN
        RAISE EXCEPTION 'REPORT_LABEL_REASON: say why the line is named so (3 to 300 characters)' USING ERRCODE = '22023';
    END IF;
    IF nullif(btrim(coalesce(p_label, '')), '') IS NULL THEN
        v_label := NULL;
    ELSE
        v_label := upper(btrim(regexp_replace(p_label, '\s+', ' ', 'g')));
        IF length(v_label) < 2 OR length(v_label) > 80 OR v_label !~ '^[A-Z0-9][A-Z0-9 &/().,''+-]*$'
           OR v_label ~ '(^|[^A-Z0-9])S[0-9]{3}([^A-Z0-9]|$)' OR v_label ~ '^[0-9 ]+$' THEN
            RAISE EXCEPTION 'REPORT_LABEL_INVALID: a line is named in 2 to 80 letters, digits and & / ( ) . , '' + - , starting with a letter or a digit, with no Pay Point code and not a number alone' USING ERRCODE = '22023';
        END IF;
        -- the name as the report shows it (a trailing full stop or dash is no part of a name, a leading item code is not kept): tidied until nothing
        -- more changes, because a name led by two item codes loses one a pass; what is stored is then a name the tidy leaves as it is, so the stored
        -- name, the name the collision test judges and the name the report shows are one, and it must still be a name
        FOR v_i IN 1 .. 40 LOOP
            v_next := finance.income_item_tidy(v_label);
            EXIT WHEN v_next = v_label;
            v_label := v_next;
        END LOOP;
        IF length(v_label) < 2 OR v_label ~ '^[0-9 ]+$' OR finance.income_item_tidy(v_label) <> v_label THEN
            RAISE EXCEPTION 'REPORT_LABEL_INVALID: a line is named in 2 to 80 letters, digits and & / ( ) . , '' + - , starting with a letter or a digit, with no Pay Point code and not a number alone' USING ERRCODE = '22023';
        END IF;
        IF v_office <> 'bursar' AND EXISTS (SELECT 1 FROM finance.payment_category c
                                             WHERE c.code <> v_code AND finance.income_item_label(c.code, c.report_label, c.label, '') = v_label) THEN
            RAISE EXCEPTION 'REPORT_LABEL_COLLISION: that name is already another category''s; only the Bursar merges two categories into one line' USING ERRCODE = '22023';
        END IF;
    END IF;
    UPDATE finance.payment_category SET report_label = v_label, stated_by = v_actor, updated_at = now() WHERE code = v_code;
    RETURN (SELECT finance.income_item_label(c.code, c.report_label, c.label, '') FROM finance.payment_category c WHERE c.code = v_code);
END $fn$;
COMMENT ON FUNCTION finance.set_report_label(text, text, text) IS
  'V815: names a payment category''s line on the income report (upper case, no Pay Point code, 2 to 80 characters; NULL or blank puts it back to its label), for the Bursar (or ICT); a name another category already has is the Bursar''s alone (a deliberate merge); returns the name exactly as the report shows it.';

-- ── 4 · the enquiry learns the keys (presence-checked, by anchor) ───────────────────────────────────────────────────────────────────
SELECT pg_temp.v815_restate('finance.enquiry_filter_of(jsonb)', $m$-- V815: the report's keys$m$,
    ARRAY[$a$f.q := nullif(btrim(p_f ->> 'q'), '');$a$],
    ARRAY[$a$f.q := nullif(btrim(p_f ->> 'q'), '');
    -- V815: the report's keys
    f.item := nullif(btrim(regexp_replace(upper(coalesce(p_f ->> 'item', '')), '\s+', ' ', 'g')), '');
    f.received := coalesce(p_f ->> 'received', '') = 'true';
    f.paid := coalesce(p_f ->> 'paid', '') = 'true';$a$],
    ARRAY['f.item :=', 'f.received :=', 'f.paid :=']);
COMMENT ON FUNCTION finance.enquiry_filter_of(jsonb) IS
  'V811/V815: the payment enquiry''s filters parsed from the jsonb the API sends — facs, fac, dept, prog, session, from, to, semester, level, cohort, adm, cats, purpose, status, channel, gateway, ref, receipt, amin, amax, name, number, jamb, sex, sstatus, src, q and, from V815, item (the income report''s line, upper case), received (only the rows that brought in money) and paid (internal: every row ever paid), the last two only for the text true.';

/* the rows: item (A6) and the received / paid tests (A7) join the filters; with received or paid the date window is also asked of each
   source table's confirmation date (A1-A5), a condition EQUAL to the outer Lagos-day test for a confirmed row (Africa/Lagos has no
   daylight saving: the Lagos day of an instant is inside d_from..d_to exactly when the instant is inside [d_from 00:00, d_to + 1 00:00)),
   so the partial indexes on confirmed_at serve a month's report; and for those two keys the outer test, which says the same thing again,
   is not asked (A10, A11): PostgreSQL multiplies the two, takes the rows of a month to be a few dozen instead of ten thousand and plans
   every later join as a nested loop over a whole CTE (41 seconds for the rows of one line of a month on 440,000 payments, 3 with the
   outer test left out). check.sql holds the two readings equal (the keyed rows against the rows with no key, on boundary days).
   Every predicate is TRUE with the keys absent. */
SELECT pg_temp.v815_restate('finance.enquiry_base(jsonb,timestamptz,boolean)', $m$-- V815:$m$,
    ARRAY[
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'STUDENT')$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'APPLICANT')$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'PG')$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'JUPEB')$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'IUT')$a$,
      $a$AND ((q.f).purpose IS NULL OR coalesce(cat.purpose, 'OTHER') = (q.f).purpose)$a$,
      $a$AND ((q.f).status IS NULL OR z.st = ANY ((q.f).status))$a$,
      $a$WHERE ((q.f).d_from IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date >= (q.f).d_from)$a$,
      $a$AND ((q.f).d_to IS NULL OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date <= (q.f).d_to)$a$],
    ARRAY[
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'STUDENT')
-- V815:
AND (NOT ((q.f).paid OR (q.f).received) OR (r.confirmed_at IS NOT NULL AND ((q.f).d_from IS NULL OR r.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR r.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))))
-- /V815$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'APPLICANT')
-- V815:
AND (NOT ((q.f).paid OR (q.f).received) OR (fr.confirmed_at IS NOT NULL AND ((q.f).d_from IS NULL OR fr.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR fr.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos')))
                                     OR (rv.reference IS NOT NULL AND ((q.f).d_from IS NULL OR rv.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR rv.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))))
-- /V815$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'PG')
-- V815:
AND (NOT ((q.f).paid OR (q.f).received) OR (fr.confirmed_at IS NOT NULL AND ((q.f).d_from IS NULL OR fr.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR fr.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))))
-- /V815$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'JUPEB')
-- V815:
AND (NOT ((q.f).paid OR (q.f).received) OR (jf.confirmed_at IS NOT NULL AND ((q.f).d_from IS NULL OR jf.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR jf.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))))
-- /V815$a$,
      $a$AND ((q.f).src IS NULL OR (q.f).src = 'IUT')
-- V815:
AND (NOT ((q.f).paid OR (q.f).received) OR (f.confirmed_at IS NOT NULL AND ((q.f).d_from IS NULL OR f.confirmed_at >= (((q.f).d_from)::timestamp AT TIME ZONE 'Africa/Lagos')) AND ((q.f).d_to IS NULL OR f.confirmed_at < ((((q.f).d_to) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))))
-- /V815$a$,
      $a$AND ((q.f).purpose IS NULL OR coalesce(cat.purpose, 'OTHER') = (q.f).purpose)
-- V815:
AND ((q.f).item IS NULL OR finance.income_item_label(w.cat, cat.report_label, cat.label, w.label) = (q.f).item)
-- /V815$a$,
      $a$AND ((q.f).status IS NULL OR z.st = ANY ((q.f).status))
-- V815:
AND (NOT (q.f).received OR (finance.enquiry_received(z.st, z.revenue, z.channel) AND (coalesce(lw.covered, 0) = 0 OR z.amount > coalesce(lw.covered, 0))))
AND (NOT (q.f).paid OR z.conf IS NOT NULL OR z.rv_conf IS NOT NULL)
-- /V815$a$,
      $a$WHERE ((q.f).d_from IS NULL OR (q.f).paid OR (q.f).received OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date >= (q.f).d_from)$a$,
      $a$AND ((q.f).d_to IS NULL OR (q.f).paid OR (q.f).received OR (z.at_key AT TIME ZONE 'Africa/Lagos')::date <= (q.f).d_to)$a$],
    ARRAY['(q.f).paid', '(q.f).received', '(q.f).item', 'income_item_label', 'rv.confirmed_at >=', '(q.f).paid OR (q.f).received OR (z.at_key']);
COMMENT ON FUNCTION finance.enquiry_base(jsonb, timestamptz, boolean) IS
  'V811/V813/V815: every payment row of the five payers, held to the enquiry''s filters as it stood at p_as_of, with its status, whether it is money received and the part of an old-portal E-Wallet fee the student''s imported top-ups cover (wallet_covered: wallet money, never received twice). V815 adds the keys item (the income report line, finance.income_item_label), received (the rows that brought in money: received and more than the wallet covers) and paid (internal: every row ever paid, a fee the Bursary reversed included); with received or paid the date window is asked of each source table''s confirmation date as well (a sargable, necessary condition equal to the Lagos-day test). A caller inside a function must pass an argument built of IMMUTABLE operators over literals and parameters only (never jsonb_build_object, which is STABLE) or the filter is not read once.';

SELECT pg_temp.v815_restate('finance.enquiry_summary(jsonb,timestamptz)', $m$-- V815:$m$,
    ARRAY[$a$AND (qf.f).q IS NULL AS ok FROM qf)$a$],
    ARRAY[$a$AND (qf.f).q IS NULL
-- V815:
AND (qf.f).item IS NULL
-- /V815
AS ok FROM qf)$a$],
    ARRAY['(qf.f).item IS NULL']);
/* a repair of V813's own text: the two scope readings behind the cards' apart lines (refunds that name no payment, the funders' credits),
   `x.student_id IN (SELECT scope_st.id FROM scope_st)`, plan a nested loop of minutes over tens of thousands of students — more than a minute
   University-wide on 60,000 students and 15,000 refunds, and half a minute for the College; one array, read once, answers the same rows in
   about half a second (income_apart reads it so). Its own marker, so a function already carrying it is left as it is. */
SELECT pg_temp.v815_restate('finance.enquiry_summary(jsonb,timestamptz)', $m$rf.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st))$m$,
    ARRAY[$a$rf.student_id IN (SELECT scope_st.id FROM scope_st)$a$, $a$we.student_id IN (SELECT scope_st.id FROM scope_st)$a$],
    ARRAY[$a$rf.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st))$a$, $a$we.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st))$a$],
    ARRAY['we.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st))']);
COMMENT ON FUNCTION finance.enquiry_summary(jsonb, timestamptz) IS
  'V811/V813/V815: the payment enquiry''s cards and breakdowns from one pass over finance.enquiry_base; received net of an old-wallet fee''s covered part (shown with the wallet); untied_refunds (refunds paid that name no source payment) and funders (NELFUND and sponsors'' credits into students'' wallets) shown apart on the cards — and not while an income-report line (item) is asked for: those two belong to no line.';

-- ── 5 · the report: what is apart, the single pass and its wrapper ──────────────────────────────────────────────────────────────────
/* refunds that name no payment and the funders' credits (V813's own readings, copied from enquiry_summary and held equal to it by
   check.sql): shown apart on the report's cards, in no line. The students in scope are handed to the two readings as one array
   (= ANY (ARRAY(...))): V813's text, "IN (SELECT ...)", is planned as a nested loop that reads the whole refund table once for each
   student in scope (sixty thousand students and fifteen thousand refunds: minutes), because the planner takes the scope to be one row */
CREATE OR REPLACE FUNCTION finance.income_apart(p_f jsonb, p_as_of timestamptz)
RETURNS TABLE(untied numeric, funders numeric)
LANGUAGE sql STABLE
SET plan_cache_mode TO 'force_custom_plan'
AS $fn$
    WITH qf AS (SELECT finance.enquiry_filter_of(p_f) AS f),
    apart AS (SELECT ((qf.f).cats IS NULL OR 'SCHOOL_FEES' = ANY ((qf.f).cats)) AND (qf.f).status IS NULL AND ((qf.f).src IS NULL OR (qf.f).src = 'STUDENT')
                     AND (qf.f).ref IS NULL AND (qf.f).receipt IS NULL AND (qf.f).amin IS NULL AND (qf.f).amax IS NULL AND (qf.f).purpose IS NULL
                     AND (qf.f).channel IS NULL AND (qf.f).gateway IS NULL AND (qf.f).semester IS NULL AND (qf.f).level IS NULL AND (qf.f).q IS NULL
                     AND (qf.f).item IS NULL AS ok FROM qf),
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
    ut AS (SELECT coalesce(sum(rf.amount), 0) AS amount FROM finance.refund rf CROSS JOIN qf
            WHERE rf.state = 'PAID' AND rf.source_reference IS NULL AND rf.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st))
              AND coalesce(rf.paid_at, rf.approved_at, rf.proposed_at) <= p_as_of
              AND ((qf.f).d_from IS NULL OR coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) >= (qf.f).d_from)
              AND ((qf.f).d_to IS NULL OR coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) <= (qf.f).d_to)
              AND ((qf.f).session IS NULL OR EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = (qf.f).session
                                                        AND coalesce(rf.paid_on, (rf.paid_at AT TIME ZONE 'Africa/Lagos')::date) BETWEEN a.starts_on AND a.ends_on))),
    fu AS (SELECT coalesce(sum(we.amount), 0) AS amount FROM finance.wallet_entry we
             JOIN finance.funding_source fs ON fs.code = we.source_code AND fs.nature IN ('LOAN', 'GRANT') CROSS JOIN qf
            WHERE we.kind = 'CREDIT' AND we.student_id = ANY (ARRAY(SELECT scope_st.id FROM scope_st)) AND we.at <= p_as_of
              AND ((qf.f).session IS NULL OR we.session = (qf.f).session)
              AND ((qf.f).d_from IS NULL OR (we.at AT TIME ZONE 'Africa/Lagos')::date >= (qf.f).d_from)
              AND ((qf.f).d_to IS NULL OR (we.at AT TIME ZONE 'Africa/Lagos')::date <= (qf.f).d_to))
    SELECT (SELECT ut.amount FROM ut), (SELECT fu.amount FROM fu)
$fn$;
COMMENT ON FUNCTION finance.income_apart(jsonb, timestamptz) IS
  'V815: the two figures the payment enquiry shows apart because no payment row holds them — refunds paid that name no source payment (V781) and the funders'' credits (NELFUND, sponsors) into students'' wallets — read by V813''s own rules (enquiry_summary''s untied_refunds and funders), none while the filters make that reading false (a category without school fees, a status, a source other than students, a purpose, channel, gateway, semester, level, search word or report line).';

/* one pass over every payment that was ever paid in the window (finance.enquiry_base with the internal key paid, the date window pushed
   into the confirmation indexes), rolled up on every dimension asked for.
   The argument of enquiry_base is built of IMMUTABLE operators over literals and parameters only (never jsonb_build_object, which is
   STABLE), so the filter is read once, not per row. */
CREATE OR REPLACE FUNCTION finance.income_report(p_f jsonb, p_as_of timestamptz, p_dims text[] DEFAULT ARRAY['ALL', 'ITEM'])
RETURNS TABLE(dim text, key text, scope text,
              n bigint, amount numeric, refunded numeric, reversed_n bigint, reversed numeric,
              wallet_n bigint, wallet numeric, carried_n bigint, carried numeric,
              payers bigint, applicants bigint, categories text[],
              untied numeric, funders numeric)
LANGUAGE plpgsql STABLE
SET plan_cache_mode TO 'force_custom_plan'
SET jit TO 'off'
AS $fn$
#variable_conflict use_column
DECLARE v_dims text[] := coalesce(p_dims, ARRAY['ALL', 'ITEM']);
BEGIN
RETURN QUERY
    WITH b AS MATERIALIZED (
        SELECT x.src, x.payer_key, x.category,
               CASE WHEN x.category = 'OTHER' OR x.category NOT IN (SELECT c.code FROM finance.payment_category c) THEN coalesce(x.label, '') ELSE '' END AS label,
               x.status, x.amount, x.refunded, x.received, x.channel, x.wallet_covered,
               coalesce(x.faculty_code, '') AS fac, coalesce(x.dept_code, '') AS dept, coalesce(x.programme_code, '') AS prog, coalesce(x.session, '') AS ses,
               to_char(x.at_key AT TIME ZONE 'Africa/Lagos', 'YYYY-MM') AS month, to_char(x.at_key AT TIME ZONE 'Africa/Lagos', 'YYYY"-Q"Q') AS quarter
          FROM finance.enquiry_base((p_f - 'received') || '{"paid": true}'::jsonb, p_as_of, false) x),
    pre AS MATERIALIZED (
        SELECT b.category, b.label, b.fac, b.dept, b.prog, b.ses, b.month, b.quarter,
               count(*) FILTER (WHERE b.received AND (b.wallet_covered = 0 OR b.amount > b.wallet_covered)) AS n,
               coalesce(sum(b.amount - b.wallet_covered) FILTER (WHERE b.received AND (b.wallet_covered = 0 OR b.amount > b.wallet_covered)), 0) AS amount,
               coalesce(sum(least(b.refunded, b.amount)) FILTER (WHERE b.received), 0) AS refunded,
               count(*) FILTER (WHERE b.status = 'REVERSED') AS reversed_n,
               coalesce(sum(b.amount) FILTER (WHERE b.status = 'REVERSED'), 0) AS reversed,
               count(*) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'NELFUND wallet')
                 + count(*) FILTER (WHERE b.received AND b.wallet_covered > 0) AS wallet_n,
               coalesce(sum(b.amount) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'NELFUND wallet'), 0)
                 + coalesce(sum(b.wallet_covered) FILTER (WHERE b.received), 0) AS wallet,
               count(*) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'CARRIED') AS carried_n,
               coalesce(sum(b.amount) FILTER (WHERE b.status IN ('SUCCESSFUL', 'PART_REFUNDED', 'REFUNDED') AND b.channel = 'CARRIED'), 0) AS carried
          FROM b GROUP BY 1, 2, 3, 4, 5, 6, 7, 8),
    im AS MATERIALIZED (
        SELECT d.category, d.label, finance.income_item_label(d.category, c.report_label, c.label, d.label) AS item
          FROM (SELECT DISTINCT pre.category, pre.label FROM pre) d LEFT JOIN finance.payment_category c ON c.code = d.category),
    ap AS MATERIALIZED (SELECT a.untied, a.funders FROM finance.income_apart(p_f - 'received' - 'paid', p_as_of) a WHERE 'ALL' = ANY (v_dims))
    SELECT 'ALL'::text, NULL::text, NULL::text, coalesce(sum(pre.n), 0)::bigint, coalesce(sum(pre.amount), 0), coalesce(sum(pre.refunded), 0),
           coalesce(sum(pre.reversed_n), 0)::bigint, coalesce(sum(pre.reversed), 0), coalesce(sum(pre.wallet_n), 0)::bigint, coalesce(sum(pre.wallet), 0),
           coalesce(sum(pre.carried_n), 0)::bigint, coalesce(sum(pre.carried), 0),
           (SELECT count(DISTINCT b.payer_key) FILTER (WHERE b.received AND b.src = 'STUDENT') FROM b)::bigint,
           (SELECT count(DISTINCT b.payer_key) FILTER (WHERE b.received AND b.src <> 'STUDENT') FROM b)::bigint,
           NULL::text[], coalesce((SELECT ap.untied FROM ap), 0), coalesce((SELECT ap.funders FROM ap), 0)
      FROM pre HAVING 'ALL' = ANY (v_dims)
    UNION ALL
    SELECT 'ITEM', im.item, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, array_agg(DISTINCT pre.category ORDER BY pre.category) FILTER (WHERE pre.n > 0), 0::numeric, 0::numeric
      FROM pre JOIN im ON im.category = pre.category AND im.label = pre.label WHERE 'ITEM' = ANY (v_dims) GROUP BY im.item
    UNION ALL
    SELECT 'MONTH', pre.month, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'MONTH' = ANY (v_dims) GROUP BY pre.month
    UNION ALL
    SELECT 'QUARTER', pre.quarter, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'QUARTER' = ANY (v_dims) GROUP BY pre.quarter
    UNION ALL
    SELECT 'FACULTY', pre.fac, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'FACULTY' = ANY (v_dims) GROUP BY pre.fac
    UNION ALL
    SELECT 'DEPARTMENT', pre.dept, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'DEPARTMENT' = ANY (v_dims) GROUP BY pre.dept
    UNION ALL
    SELECT 'PROGRAMME', pre.prog, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'PROGRAMME' = ANY (v_dims) GROUP BY pre.prog
    UNION ALL
    SELECT 'SESSION', pre.ses, NULL, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, NULL::text[], 0::numeric, 0::numeric
      FROM pre WHERE 'SESSION' = ANY (v_dims) GROUP BY pre.ses
    UNION ALL
    SELECT 'FACULTY_ITEM', im.item, pre.fac, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, array_agg(DISTINCT pre.category ORDER BY pre.category) FILTER (WHERE pre.n > 0), 0::numeric, 0::numeric
      FROM pre JOIN im ON im.category = pre.category AND im.label = pre.label WHERE 'FACULTY_ITEM' = ANY (v_dims) GROUP BY pre.fac, im.item
    UNION ALL
    SELECT 'DEPARTMENT_ITEM', im.item, pre.dept, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, array_agg(DISTINCT pre.category ORDER BY pre.category) FILTER (WHERE pre.n > 0), 0::numeric, 0::numeric
      FROM pre JOIN im ON im.category = pre.category AND im.label = pre.label WHERE 'DEPARTMENT_ITEM' = ANY (v_dims) GROUP BY pre.dept, im.item
    UNION ALL
    SELECT 'PROGRAMME_ITEM', im.item, pre.prog, sum(pre.n)::bigint, sum(pre.amount), sum(pre.refunded), sum(pre.reversed_n)::bigint, sum(pre.reversed), sum(pre.wallet_n)::bigint, sum(pre.wallet),
           sum(pre.carried_n)::bigint, sum(pre.carried), 0::bigint, 0::bigint, array_agg(DISTINCT pre.category ORDER BY pre.category) FILTER (WHERE pre.n > 0), 0::numeric, 0::numeric
      FROM pre JOIN im ON im.category = pre.category AND im.label = pre.label WHERE 'PROGRAMME_ITEM' = ANY (v_dims) GROUP BY pre.prog, im.item;
END
$fn$;
COMMENT ON FUNCTION finance.income_report(jsonb, timestamptz, text[]) IS
  'V815: the income per line item report in one pass over finance.enquiry_base (every row ever paid in the window: the internal key paid), rolled up on the dimensions asked for — ALL, ITEM, MONTH, QUARTER, FACULTY, DEPARTMENT, PROGRAMME, SESSION and FACULTY_ITEM, DEPARTMENT_ITEM, PROGRAMME_ITEM. n counts the payment references that brought in money (received and more than the old wallet covers) and amount sums what was received of them (amount less the wallet''s covered part), so the report and the enquiry give one total; refunded is the enquiry''s net_refunded; reversals, the wallet (NELFUND settlements and the covered part of an old-portal wallet fee) and carried credits are shown apart, never inside amount; the ALL row also carries the distinct payers, the applicants, and the two figures no payment row holds (refunds naming no payment, the funders'' credits).';

CREATE OR REPLACE FUNCTION finance.income_lines(p_f jsonb, p_as_of timestamptz)
RETURNS TABLE(dim text, key text, scope text,
              n bigint, amount numeric, refunded numeric, reversed_n bigint, reversed numeric,
              wallet_n bigint, wallet numeric, carried_n bigint, carried numeric,
              payers bigint, applicants bigint, categories text[],
              untied numeric, funders numeric)
LANGUAGE sql STABLE
AS $fn$ SELECT * FROM finance.income_report(p_f, p_as_of, ARRAY['ALL', 'ITEM']) $fn$;
COMMENT ON FUNCTION finance.income_lines(jsonb, timestamptz) IS
  'V815: the income report''s cards and table — the ALL row and one row for each line item (finance.income_report on ALL and ITEM).';

INSERT INTO platform.statement_screen (function_name, screens, note) VALUES
  ('finance.income_report', 'Income per line item (figures, charts, consolidated)', 'V815: one pass over the paid payments of the period'),
  ('finance.income_lines', 'Income per line item (table and cards)', 'V815'),
  ('finance.income_apart', 'Income per line item (refunds naming no payment, funders)', 'V815')
ON CONFLICT (function_name) DO UPDATE SET screens = EXCLUDED.screens, note = EXCLUDED.note, set_at = now();

-- ── 6 · the categories a Student Accounts Officer reads on the report (the Bursar assigns them) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS finance.report_category_grant (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id     uuid NOT NULL REFERENCES iam.person (id),
    category_code text NOT NULL REFERENCES finance.payment_category (code),
    granted_by    uuid NOT NULL,
    granted_at    timestamptz NOT NULL DEFAULT now(),
    reason        text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 300),
    ended_at      timestamptz NULL,
    ended_by      uuid NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_report_category_grant_live ON finance.report_category_grant (person_id, category_code) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_report_category_grant_person ON finance.report_category_grant (person_id) WHERE ended_at IS NULL;
DO $v815_attach$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'finance.report_category_grant'::regclass AND tgname = 'trg_audit_finance_report_category_grant') THEN
        PERFORM audit.attach('finance.report_category_grant');
    END IF;
END $v815_attach$;
COMMENT ON TABLE finance.report_category_grant IS
  'V815: the payment categories a Student Accounts Officer (studentaccounts) reads on the income report, the payment enquiry and Outstanding payments, assigned by the Bursar alone (finance.set_report_categories); none live for a person = every category. Rows are never deleted: a category taken away is ended (ended_at, ended_by). Audited.';

CREATE OR REPLACE FUNCTION finance.report_grant_door() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    IF TG_LEVEL = 'STATEMENT' OR TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'REPORT_GRANT_DOOR: a category grant is ended, never deleted' USING ERRCODE = '42501';
    END IF;
    IF coalesce(current_setting('moaum.report_grant_door', true), '') <> 'on' THEN
        RAISE EXCEPTION 'REPORT_GRANT_DOOR: the categories a Student Accounts Officer reads are set through finance.set_report_categories, by the Bursar' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL
           OR (NEW.id, NEW.person_id, NEW.category_code, NEW.granted_by, NEW.granted_at, NEW.reason) IS DISTINCT FROM (OLD.id, OLD.person_id, OLD.category_code, OLD.granted_by, OLD.granted_at, OLD.reason) THEN
            RAISE EXCEPTION 'REPORT_GRANT_DOOR: a grant changes only by being ended' USING ERRCODE = '42501';
        END IF;
    END IF;
    RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS trg_report_grant_door ON finance.report_category_grant;
CREATE TRIGGER trg_report_grant_door BEFORE INSERT OR UPDATE OR DELETE ON finance.report_category_grant
    FOR EACH ROW EXECUTE FUNCTION finance.report_grant_door();
DROP TRIGGER IF EXISTS trg_report_grant_no_truncate ON finance.report_category_grant;
CREATE TRIGGER trg_report_grant_no_truncate BEFORE TRUNCATE ON finance.report_category_grant
    FOR EACH STATEMENT EXECUTE FUNCTION finance.report_grant_door();
COMMENT ON FUNCTION finance.report_grant_door() IS
  'V815: the door of finance.report_category_grant — a write outside finance.set_report_categories (which sets moaum.report_grant_door for its own transaction after its office check) is refused, nothing is deleted or truncated, and a live grant changes only by being ended.';

CREATE OR REPLACE FUNCTION finance.report_categories_of(p_person uuid)
RETURNS text[] LANGUAGE sql STABLE AS $fn$
    SELECT coalesce(array_agg(g.category_code ORDER BY g.category_code), '{}'::text[]) FROM finance.report_category_grant g WHERE g.person_id = p_person AND g.ended_at IS NULL
$fn$;
COMMENT ON FUNCTION finance.report_categories_of(uuid) IS
  'V815: the payment categories assigned to a Student Accounts Officer for the income report (sorted); empty = none assigned = every category.';

CREATE OR REPLACE FUNCTION finance.set_report_categories(p_person uuid, p_categories text[], p_reason text, p_clear boolean DEFAULT false)
RETURNS text[] LANGUAGE plpgsql AS $fn$
DECLARE v_actor uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid;
        v_office text := nullif(current_setting('moaum.actor_office', true), '');
        v_reason text := btrim(coalesce(p_reason, ''));
        v_new text[]; v_old text[];
BEGIN
    IF v_actor IS NULL OR v_office IS NULL THEN
        RAISE EXCEPTION 'REPORT_GRANT_ACTOR: the categories an officer reads are set by a person acting in an office' USING ERRCODE = '42501';
    END IF;
    IF v_office <> 'bursar' THEN
        RAISE EXCEPTION 'REPORT_GRANT_OFFICE: the categories a Student Accounts Officer reads are assigned by the Bursar alone' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext('report_grant:' || p_person::text));
    IF NOT EXISTS (SELECT 1 FROM iam.office_assignment a WHERE a.person_id = p_person AND a.office_code = 'studentaccounts'
                      AND a.valid_from <= current_date AND (a.valid_to IS NULL OR a.valid_to >= current_date)) THEN
        RAISE EXCEPTION 'REPORT_GRANT_PERSON: that person holds no Student Accounts Officer grant' USING ERRCODE = '22023';
    END IF;
    IF length(v_reason) < 3 OR length(v_reason) > 300 THEN
        RAISE EXCEPTION 'REPORT_GRANT_REASON: say why (3 to 300 characters)' USING ERRCODE = '22023';
    END IF;
    SELECT coalesce(array_agg(DISTINCT upper(btrim(c)) ORDER BY upper(btrim(c))), '{}'::text[]) INTO v_new
      FROM unnest(coalesce(p_categories, '{}'::text[])) c WHERE nullif(btrim(c), '') IS NOT NULL;
    IF EXISTS (SELECT 1 FROM unnest(v_new) c WHERE NOT EXISTS (SELECT 1 FROM finance.payment_category k WHERE k.code = c)) THEN
        RAISE EXCEPTION 'REPORT_GRANT_CATEGORY: a payment category named is not on the register' USING ERRCODE = '22023';
    END IF;
    v_old := finance.report_categories_of(p_person);
    IF cardinality(v_new) = 0 THEN
        IF cardinality(v_old) = 0 THEN RETURN '{}'::text[]; END IF;
        IF NOT coalesce(p_clear, false) THEN
            RAISE EXCEPTION 'REPORT_GRANT_CLEAR_CONFIRM: this officer would then see every category; confirm to clear' USING ERRCODE = '22023';
        END IF;
    END IF;
    PERFORM set_config('moaum.report_grant_door', 'on', true);
    UPDATE finance.report_category_grant g SET ended_at = now(), ended_by = v_actor
     WHERE g.person_id = p_person AND g.ended_at IS NULL AND NOT (g.category_code = ANY (v_new));
    INSERT INTO finance.report_category_grant (person_id, category_code, granted_by, reason)
    SELECT p_person, c, v_actor, v_reason FROM unnest(v_new) c
     WHERE NOT EXISTS (SELECT 1 FROM finance.report_category_grant g WHERE g.person_id = p_person AND g.category_code = c AND g.ended_at IS NULL);
    PERFORM set_config('moaum.report_grant_door', 'off', true);
    RETURN finance.report_categories_of(p_person);
END $fn$;
COMMENT ON FUNCTION finance.set_report_categories(uuid, text[], text, boolean) IS
  'V815: the Bursar''s assignment of the payment categories a Student Accounts Officer reads on the income report (and the enquiry): replaces the set atomically (codes no longer listed are ended, new ones added, unchanged ones left), refuses any other office, a person with no Student Accounts Officer grant, an unknown category and a short reason; an empty set for an officer who holds some needs p_clear (the officer would then read every category).';

CREATE OR REPLACE FUNCTION finance.report_officers()
RETURNS TABLE(person_id uuid, surname text, given_names text, staff_number text, categories text[])
LANGUAGE sql STABLE AS $fn$
    SELECT p.id, p.surname, p.given_names, p.staff_number, finance.report_categories_of(p.id)
      FROM iam.person p
     WHERE EXISTS (SELECT 1 FROM iam.office_assignment a WHERE a.person_id = p.id AND a.office_code = 'studentaccounts'
                      AND a.valid_from <= current_date AND (a.valid_to IS NULL OR a.valid_to >= current_date))
     ORDER BY p.surname, p.given_names, p.id
$fn$;
COMMENT ON FUNCTION finance.report_officers() IS
  'V815: the people who hold a live Student Accounts Officer grant, with the payment categories the Bursar assigned them (empty = every category).';

GRANT SELECT ON finance.report_category_grant TO app_auditor, app_reporting;

-- ── 7 · the Faculty Financial Controller, and who may grant a finance office ────────────────────────────────────────────────────────
INSERT INTO ref.office (code, label, scope_kind) VALUES ('facultyfinance', 'Faculty Financial Controller', 'faculty') ON CONFLICT (code) DO NOTHING;

/* the three functions that read a faculty office's faculty (V325) learn the new office, KEYED by the office acting: the old three offices
   read exactly what they read before (a person who is Dean of one faculty and Faculty Financial Controller of another reads each desk's
   own faculty), the new office reads its own grant alone (no staff-record fallback: a faculty unresolved reads nothing) */
SELECT pg_temp.v815_restate('iam.acting_faculty(uuid,text)', $m$'facultyfinance'$m$,
    ARRAY[$a$AND a.office_code IN ('dean', 'facultyofficer', 'facultyexams') AND a.scope_kind = 'faculty'$a$,
          $a$WHERE sr.person_id = p_person$a$],
    ARRAY[$a$AND
-- V815:
((p_office IS DISTINCT FROM 'facultyfinance' AND a.office_code IN ('dean', 'facultyofficer', 'facultyexams')) OR (p_office = 'facultyfinance' AND a.office_code = 'facultyfinance'))
-- /V815
AND a.scope_kind = 'faculty'$a$,
          $a$WHERE sr.person_id = p_person
-- V815:
AND p_office IS DISTINCT FROM 'facultyfinance'
-- /V815$a$],
    ARRAY['p_office = ''facultyfinance''']);
SELECT pg_temp.v815_restate('iam.office_scope_state(uuid,text)', $m$'facultyfinance'$m$,
    ARRAY[$a$WHEN p_office IN ('dean', 'facultyofficer', 'facultyexams') THEN 'faculty' END;$a$,
          $a$a.office_code IN ('dean', 'facultyofficer', 'facultyexams') AND a.scope_kind = 'faculty'$a$],
    ARRAY[$a$WHEN p_office IN ('dean', 'facultyofficer', 'facultyexams', 'facultyfinance') THEN 'faculty' END;$a$,
          $a$((p_office IS DISTINCT FROM 'facultyfinance' AND a.office_code IN ('dean', 'facultyofficer', 'facultyexams')) OR (p_office = 'facultyfinance' AND a.office_code = 'facultyfinance')) AND a.scope_kind = 'faculty'$a$],
    ARRAY['p_office = ''facultyfinance''']);
SELECT pg_temp.v815_restate('iam.office_assignment_scope()', $m$OFFICE_SELF_GRANT$m$,
    ARRAY[$a$WHEN NEW.office_code IN ('dean', 'facultyofficer', 'facultyexams') THEN 'faculty' END;$a$,
          $a$/* V316/V317, unchanged: a register scope is stored as its code$a$],
    ARRAY[$a$WHEN NEW.office_code IN ('dean', 'facultyofficer', 'facultyexams', 'facultyfinance') THEN 'faculty' END;$a$,
          $a$-- V815:
    IF NEW.office_code IN ('bursar', 'studentaccounts', 'financecontroller', 'facultyfinance') THEN
        IF coalesce(current_setting('moaum.actor_office', true), '') IN ('super', 'ict', 'admin') THEN
            IF NEW.person_id::text = nullif(current_setting('moaum.actor_id', true), '') THEN
                IF TG_OP = 'INSERT' THEN
                    RAISE EXCEPTION 'OFFICE_SELF_GRANT: the % office cannot be granted to the person who is acting as %', NEW.office_code, current_setting('moaum.actor_office', true)
                        USING ERRCODE = '42501', HINT = 'Another officer (the Registrar) grants it; the grant is recorded on the audit spine.';
                END IF;
                IF TG_OP = 'UPDATE' THEN
                    IF OLD.office_code IS DISTINCT FROM NEW.office_code OR OLD.person_id IS DISTINCT FROM NEW.person_id
                       OR OLD.scope_kind IS DISTINCT FROM NEW.scope_kind OR OLD.scope_id IS DISTINCT FROM NEW.scope_id THEN
                        RAISE EXCEPTION 'OFFICE_SELF_GRANT: the % office cannot be granted to the person who is acting as %', NEW.office_code, current_setting('moaum.actor_office', true)
                            USING ERRCODE = '42501', HINT = 'Another officer (the Registrar) grants it; the grant is recorded on the audit spine.';
                    END IF;
                END IF;
            END IF;
        END IF;
    END IF;
    -- /V815
    /* V316/V317, unchanged: a register scope is stored as its code$a$],
    ARRAY['''facultyfinance''']);
-- the guard also reads a grant moved to another person
DROP TRIGGER IF EXISTS trg_office_assignment_scope ON iam.office_assignment;
CREATE TRIGGER trg_office_assignment_scope BEFORE INSERT OR UPDATE OF office_code, scope_kind, scope_id, person_id ON iam.office_assignment
    FOR EACH ROW EXECUTE FUNCTION iam.office_assignment_scope();
/* the holder acting as super, ICT or admin does not lengthen a finance grant of their own either (a later end, no end, an earlier start): ending or
   shortening it is theirs to do. A trigger of its own, on the two dates alone, so that ending a grant never re-reads the grant's scope. */
CREATE OR REPLACE FUNCTION iam.office_assignment_self_extension() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    IF NEW.office_code IN ('bursar', 'studentaccounts', 'financecontroller', 'facultyfinance')
       AND coalesce(current_setting('moaum.actor_office', true), '') IN ('super', 'ict', 'admin')
       AND NEW.person_id::text = nullif(current_setting('moaum.actor_id', true), '')
       AND ((NEW.valid_to IS DISTINCT FROM OLD.valid_to AND (NEW.valid_to IS NULL OR (OLD.valid_to IS NOT NULL AND NEW.valid_to > OLD.valid_to)))
            OR NEW.valid_from < OLD.valid_from) THEN
        RAISE EXCEPTION 'OFFICE_SELF_GRANT: the % office cannot be extended by the person who holds it while acting as %', NEW.office_code, current_setting('moaum.actor_office', true)
            USING ERRCODE = '42501', HINT = 'Another officer (the Registrar) extends it; the grant is recorded on the audit spine.';
    END IF;
    RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS trg_office_assignment_self_extension ON iam.office_assignment;
CREATE TRIGGER trg_office_assignment_self_extension BEFORE UPDATE OF valid_from, valid_to ON iam.office_assignment
    FOR EACH ROW EXECUTE FUNCTION iam.office_assignment_self_extension();
COMMENT ON FUNCTION iam.office_assignment_self_extension() IS
  'V815: a person acting as super, ICT or admin cannot lengthen (a later end, no end, an earlier start) a finance reader grant of their own; ending or shortening it is allowed.';
COMMENT ON FUNCTION iam.acting_faculty(uuid, text) IS
  'V325/V815: the faculty a person acts in for a faculty office — the faculty grant of the office (Dean, Faculty Officer, Faculty Examinations Officer; for the Faculty Financial Controller its own grant alone), else the faculty of the staff record''s home department (never for the Faculty Financial Controller).';
COMMENT ON FUNCTION iam.office_scope_state(uuid, text) IS
  'V325/V815: one person acting in one office — what the newest live grant holds, what the desk resolved to and through which source (OFFICE_GRANT, PROGRAMME_GRANT, LECTURER_GRANT, STAFF_RECORD), and when the grant itself did not answer, why: NO_LIVE_GRANT, GRANT_NOT_BOUNDED, SCOPE_BLANK, SCOPE_NOT_ON_REGISTER, SCOPE_ENDED; the Faculty Financial Controller reads its own faculty grant alone.';
COMMENT ON FUNCTION iam.office_assignment_scope() IS
  'V316/V317/V325/V815: a bounded office is granted over its bound — a department office over a department (the Examinations Officer also over a programme), a faculty office (the Faculty Financial Controller too) over a faculty — chosen from the register, whose code the grant then carries; anything else is refused with the remedy in the hint. V815: a person acting as super, ICT or admin cannot grant THEMSELVES the Bursar, Student Accounts Officer, Finance Controller or Faculty Financial Controller office (OFFICE_SELF_GRANT).';

COMMIT;
