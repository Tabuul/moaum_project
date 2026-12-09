-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- V815 · what the income per line item report costs on the generated volume of income_volume.sql (see income_volume.md).
--     psql -d <scratch> -f api/scripts/perf/income_volume_measure.sql > measure.txt
-- Everything runs inside a transaction that is rolled back. Each statement runs three times on the one connection and the third
-- (warm) time is the one to read; jit is off as the portal runs it. Run nothing else on the server while it runs.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP 1
\pset pager off
\timing on
SET jit = off;
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-0000000000a1', true), set_config('moaum.actor_office', 'bursar', true);

\echo '== the volume (rows in each window)'
SELECT to_char(date_trunc('month', confirmed_at AT TIME ZONE 'Africa/Lagos'), 'YYYY-MM') AS month, count(*) AS confirmed
  FROM finance.payment_reference WHERE confirmed_at >= timestamptz '2024-01-01 00:00+01' AND confirmed_at < timestamptz '2025-01-01 00:00+01' GROUP BY 1 ORDER BY 1;

-- a helper to time a statement three times and return the last: the timings are psql's own (\timing)
\echo '== 1. income_report, every dimension, by window (each three times; read the third)'
\set dims 'ARRAY[''ALL'',''ITEM'',''MONTH'',''QUARTER'',''FACULTY'',''DEPARTMENT'',''PROGRAMME'',''SESSION'']'
\set day '''{"from":"2024-11-12","to":"2024-11-12"}'''
\set peak '''{"from":"2024-10-01","to":"2024-10-31"}'''
\set quiet '''{"from":"2025-08-01","to":"2025-08-31"}'''
\set quarter '''{"from":"2024-10-01","to":"2024-12-31"}'''
\set year '''{"from":"2024-01-01","to":"2024-12-31"}'''
\set five '''{"from":"2022-10-01","to":"2027-08-31"}'''
\echo '-- one day'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:day::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:day::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:day::jsonb, now(), :dims);
\echo '-- the peak month (October 2024)'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:peak::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:peak::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:peak::jsonb, now(), :dims);
\echo '-- a quiet month (August 2025)'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quiet::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quiet::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quiet::jsonb, now(), :dims);
\echo '-- one quarter (Q4 2024)'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quarter::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quarter::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:quarter::jsonb, now(), :dims);
\echo '-- one calendar year (2024)'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:year::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:year::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:year::jsonb, now(), :dims);
\echo '-- all five sessions, no session filter (every dimension)'
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:five::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:five::jsonb, now(), :dims);
SELECT count(*), sum(n) FILTER (WHERE dim = 'ALL') AS payments FROM finance.income_report(:five::jsonb, now(), :dims);
\echo '-- ALL and ITEM only: the year, the five sessions (the cost of the roll-ups apart)'
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:five::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:five::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:five::jsonb, now(), ARRAY['ALL','ITEM']);

\echo '== 2. income_lines (the table and cards) for the same windows and for the previous period (the comparison)'
\set prev '''{"from":"2024-09-01","to":"2024-09-30"}'''
SELECT count(*) FROM finance.income_lines(:day::jsonb, now());
SELECT count(*) FROM finance.income_lines(:day::jsonb, now());
SELECT count(*) FROM finance.income_lines(:day::jsonb, now());
SELECT count(*) FROM finance.income_lines(:peak::jsonb, now());
SELECT count(*) FROM finance.income_lines(:peak::jsonb, now());
SELECT count(*) FROM finance.income_lines(:peak::jsonb, now());
SELECT count(*) FROM finance.income_lines(:prev::jsonb, now());
SELECT count(*) FROM finance.income_lines(:prev::jsonb, now());
SELECT count(*) FROM finance.income_lines(:prev::jsonb, now());
SELECT count(*) FROM finance.income_lines(:quarter::jsonb, now());
SELECT count(*) FROM finance.income_lines(:quarter::jsonb, now());
SELECT count(*) FROM finance.income_lines(:quarter::jsonb, now());
SELECT count(*) FROM finance.income_lines(:year::jsonb, now());
SELECT count(*) FROM finance.income_lines(:year::jsonb, now());
SELECT count(*) FROM finance.income_lines(:year::jsonb, now());
SELECT count(*) FROM finance.income_lines(:five::jsonb, now());
SELECT count(*) FROM finance.income_lines(:five::jsonb, now());
SELECT count(*) FROM finance.income_lines(:five::jsonb, now());

\echo '== 3. the dimensions of the consolidated workbook (faculty, department, programme by line) for a year'
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','FACULTY_ITEM','DEPARTMENT_ITEM','PROGRAMME_ITEM']);
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','FACULTY_ITEM','DEPARTMENT_ITEM','PROGRAMME_ITEM']);
SELECT count(*) FROM finance.income_report(:year::jsonb, now(), ARRAY['ALL','FACULTY_ITEM','DEPARTMENT_ITEM','PROGRAMME_ITEM']);

\echo '== 4. the drill-down: the first page of the biggest line of the peak month, with its count'
SELECT l.key, l.n INTO TEMP biggest FROM finance.income_lines(:peak::jsonb, now()) l WHERE l.dim = 'ITEM' ORDER BY l.n DESC LIMIT 1;
SELECT * FROM biggest;
SELECT count(*), max(match_count), max(match_total) FROM finance.enquiry_rows((:peak)::jsonb || jsonb_build_object('item', (SELECT key FROM biggest), 'received', true), now(), 'date_desc', NULL, NULL, 50, true);
SELECT count(*), max(match_count), max(match_total) FROM finance.enquiry_rows((:peak)::jsonb || jsonb_build_object('item', (SELECT key FROM biggest), 'received', true), now(), 'date_desc', NULL, NULL, 50, true);
SELECT count(*), max(match_count), max(match_total) FROM finance.enquiry_rows((:peak)::jsonb || jsonb_build_object('item', (SELECT key FROM biggest), 'received', true), now(), 'date_desc', NULL, NULL, 50, true);

\echo '== 5. the enquiry as V813 left it: summary and first page for a session, new keys absent — the function V815 restated against the same function with its fragments cut out'
DO $$
DECLARE d text;
BEGIN
  d := replace(pg_get_functiondef('finance.enquiry_base(jsonb,timestamptz,boolean)'::regprocedure), E'\r', '');
  EXECUTE replace(replace(regexp_replace(d, E'\n-- V815:\n.*?\n-- /V815\n', E'\n', 'gs'), '(q.f).paid OR (q.f).received OR (z.at_key', '(z.at_key'), 'FUNCTION finance.enquiry_base(', 'FUNCTION pg_temp.enquiry_base_pre815(');
  d := replace(pg_get_functiondef('finance.enquiry_summary(jsonb,timestamptz)'::regprocedure), E'\r', '');
  d := replace(d, E'AND (qf.f).q IS NULL\n-- V815:\nAND (qf.f).item IS NULL\n-- /V815\nAS ok FROM qf)', 'AND (qf.f).q IS NULL AS ok FROM qf)');
  d := replace(d, 'FUNCTION finance.enquiry_summary(', 'FUNCTION pg_temp.enquiry_summary_pre815(');
  d := replace(d, 'finance.enquiry_base(', 'pg_temp.enquiry_base_pre815(');
  EXECUTE d;
END $$;
\set cur '''{"session":"2026/2027"}'''
-- V813's own summary (University-wide, nothing named) reads the refunds that name no payment with an IN subselect that PostgreSQL plans as a
-- nested loop: on this volume it does not finish in a minute, with or without V815. Each statement below is held to 60 seconds and an
-- error does not stop the script (a savepoint is taken around each).
\set ON_ERROR_STOP off
\set ON_ERROR_ROLLBACK on
SET statement_timeout = '60s';
\echo '-- enquiry_summary, V815 (one run, 60 s at most)'
SELECT count(*) FROM finance.enquiry_summary(:cur::jsonb, now());
\echo '-- enquiry_summary, without V815 (one run, 60 s at most)'
SELECT count(*) FROM pg_temp.enquiry_summary_pre815(:cur::jsonb, now());
\echo '-- enquiry_summary, V815, a College (facs): the students in scope are few'
SELECT count(*) FROM finance.enquiry_summary((:cur)::jsonb || jsonb_build_object('facs', jsonb_build_array((SELECT f.code FROM ref.faculty f WHERE f.college_code IS NOT NULL ORDER BY f.code LIMIT 1))), now());
SET statement_timeout = 0;
\set ON_ERROR_STOP 1
\echo '-- enquiry_rows first page, V815 (3 times)'
SELECT count(*) FROM finance.enquiry_rows(:cur::jsonb, now(), 'date_desc', NULL, NULL, 50, true);
SELECT count(*) FROM finance.enquiry_rows(:cur::jsonb, now(), 'date_desc', NULL, NULL, 50, true);
SELECT count(*) FROM finance.enquiry_rows(:cur::jsonb, now(), 'date_desc', NULL, NULL, 50, true);
\echo '-- enquiry_base alone, V815 and without (the rows each reads, three times)'
SELECT count(*) FROM finance.enquiry_base(:cur::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base(:cur::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base(:cur::jsonb, now(), false);
SELECT count(*) FROM pg_temp.enquiry_base_pre815(:cur::jsonb, now(), false);
SELECT count(*) FROM pg_temp.enquiry_base_pre815(:cur::jsonb, now(), false);
SELECT count(*) FROM pg_temp.enquiry_base_pre815(:cur::jsonb, now(), false);

\echo '== 6. the old wallet'
\echo '-- the cover of every student (finance.enquiry_legacy_wallet_covered(NULL)), 3 times'
SELECT count(*) FROM finance.enquiry_legacy_wallet_covered(NULL);
SELECT count(*) FROM finance.enquiry_legacy_wallet_covered(NULL);
SELECT count(*) FROM finance.enquiry_legacy_wallet_covered(NULL);
\echo '-- enquiry_base for one day with the paid key (the floor: the window is tiny, what remains is the cover, the reversals and the overheads), 3 times'
SELECT count(*) FROM finance.enquiry_base((:day)::jsonb || '{"paid": true}'::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base((:day)::jsonb || '{"paid": true}'::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base((:day)::jsonb || '{"paid": true}'::jsonb, now(), false);
\echo '-- income_report ALL and ITEM for the peak month as a College (facs), 3 times'
SELECT count(*) FROM finance.income_report((SELECT (:peak)::jsonb || jsonb_build_object('facs', jsonb_build_array(f.code)) FROM ref.faculty f WHERE f.college_code IS NOT NULL ORDER BY f.code LIMIT 1), now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((SELECT (:peak)::jsonb || jsonb_build_object('facs', jsonb_build_array(f.code)) FROM ref.faculty f WHERE f.college_code IS NOT NULL ORDER BY f.code LIMIT 1), now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((SELECT (:peak)::jsonb || jsonb_build_object('facs', jsonb_build_array(f.code)) FROM ref.faculty f WHERE f.college_code IS NOT NULL ORDER BY f.code LIMIT 1), now(), ARRAY['ALL','ITEM']);

\echo '== 7. the filters that cost per row, each over a quarter with the others absent (ALL and ITEM; 3 times each)'
\set q4 '''{"from":"2024-10-01","to":"2024-12-31"}'''
SELECT count(*) FROM finance.income_report(:q4::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:q4::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report(:q4::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- level'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"level": 200}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"level": 200}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"level": 200}'::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- gateway'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"gateway": "PAYDIRECT"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"gateway": "PAYDIRECT"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"gateway": "PAYDIRECT"}'::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- name'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"name": "income 12"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"name": "income 12"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"name": "income 12"}'::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- q (a search word)'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"q": "perf"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"q": "perf"}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"q": "perf"}'::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- semester'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"semester": 1}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"semester": 1}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"semester": 1}'::jsonb, now(), ARRAY['ALL','ITEM']);
\echo '-- an amount range'
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"amin": 10000, "amax": 300000}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"amin": 10000, "amax": 300000}'::jsonb, now(), ARRAY['ALL','ITEM']);
SELECT count(*) FROM finance.income_report((:q4)::jsonb || '{"amin": 10000, "amax": 300000}'::jsonb, now(), ARRAY['ALL','ITEM']);

\echo '== 8. the plan evidence: the report''s own call (its argument read from its definition), index and rows read'
CREATE OR REPLACE FUNCTION pg_temp.k815_plan(p_f text, p_analyze boolean) RETURNS SETOF text LANGUAGE plpgsql AS $f$
DECLARE d text; b text; arg text;
BEGIN
  d := replace(pg_get_functiondef('finance.enquiry_base(jsonb,timestamptz,boolean)'::regprocedure), E'\r', '');
  arg := substring(replace(pg_get_functiondef('finance.income_report(jsonb,timestamptz,text[])'::regprocedure), E'\r', '') from 'finance\.enquiry_base\((.*?), p_as_of, false\)');
  b := substring(d from '\$function\$(.*)\$function\$');
  b := regexp_replace(b, '\mp_f\M', '(' || regexp_replace(arg, '\mp_f\M', quote_literal(p_f) || '::jsonb', 'g') || ')', 'g');
  b := regexp_replace(regexp_replace(b, '\mp_as_of\M', 'now()', 'g'), '\mp_level\M', 'false', 'g');
  RETURN QUERY EXECUTE 'EXPLAIN (' || CASE WHEN p_analyze THEN 'ANALYZE, BUFFERS, ' ELSE '' END || 'COSTS OFF, TIMING OFF) ' || b;
END $f$;
\echo '-- one day (the confirmation index, rows read)'
SELECT l FROM pg_temp.k815_plan('{"from":"2024-11-12","to":"2024-11-12"}', true) l WHERE l ~ '(Scan (on|using) (finance\.)?(payment_reference|ix_payment|fee_reference|pg_fee_reference|iut_fee_reference)|Rows Removed by Filter|Execution Time|Seq Scan on .*(reference|payment))';
\echo '-- the peak month'
SELECT l FROM pg_temp.k815_plan('{"from":"2024-10-01","to":"2024-10-31"}', true) l WHERE l ~ '(Scan (on|using) (finance\.)?(payment_reference|ix_payment|fee_reference|pg_fee_reference|iut_fee_reference)|Rows Removed by Filter|Execution Time|Seq Scan on .*(reference|payment))';
\echo '-- the control: the same day with the fragments of V815 cut out of the function (the whole ledger is read)'
DO $$
DECLARE d text;
BEGIN
  d := replace(pg_get_functiondef('finance.enquiry_base(jsonb,timestamptz,boolean)'::regprocedure), E'\r', '');
  EXECUTE replace(replace(regexp_replace(d, E'\n-- V815:\n.*?\n-- /V815\n', E'\n', 'gs'), '(q.f).paid OR (q.f).received OR (z.at_key', '(z.at_key'), 'FUNCTION finance.enquiry_base(', 'FUNCTION pg_temp.enquiry_base_pre815(');
END $$;
\echo '(the control timing of the cut-out function for the same day with paid, which it ignores: the rows are the day by the outer test)'
SELECT count(*) FROM pg_temp.enquiry_base_pre815('{"from":"2024-11-12","to":"2024-11-12"}'::jsonb, now(), false);
SELECT count(*) FROM pg_temp.enquiry_base_pre815('{"from":"2024-11-12","to":"2024-11-12"}'::jsonb, now(), false);
SELECT count(*) FROM pg_temp.enquiry_base_pre815('{"from":"2024-11-12","to":"2024-11-12"}'::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base('{"from":"2024-11-12","to":"2024-11-12","paid":true}'::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base('{"from":"2024-11-12","to":"2024-11-12","paid":true}'::jsonb, now(), false);
SELECT count(*) FROM finance.enquiry_base('{"from":"2024-11-12","to":"2024-11-12","paid":true}'::jsonb, now(), false);

\echo '== the size of pre and b for the peak month (the roll-up input and the rows it is read from)'
WITH b AS (SELECT x.category, CASE WHEN x.category = 'OTHER' OR x.category NOT IN (SELECT c.code FROM finance.payment_category c) THEN coalesce(x.label, '') ELSE '' END AS label,
                  coalesce(x.faculty_code, '') AS fac, coalesce(x.dept_code, '') AS dept, coalesce(x.programme_code, '') AS prog, coalesce(x.session, '') AS ses,
                  to_char(x.at_key AT TIME ZONE 'Africa/Lagos', 'YYYY-MM') AS month, to_char(x.at_key AT TIME ZONE 'Africa/Lagos', 'YYYY"-Q"Q') AS quarter
             FROM finance.enquiry_base('{"from":"2024-10-01","to":"2024-10-31","paid":true}'::jsonb, now(), false) x)
SELECT (SELECT count(*) FROM b) AS b_rows, (SELECT count(*) FROM (SELECT DISTINCT category, label, fac, dept, prog, ses, month, quarter FROM b) q) AS pre_rows;
ROLLBACK;
