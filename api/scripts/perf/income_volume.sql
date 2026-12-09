-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- V815 · generated volume for the income per line item report (the report's performance is measured on it; see income_volume.md).
--
-- NOT a migration and NEVER run on a shared or live database: it writes some 600,000 rows. Run it once, on its own scratch database that
-- `db/migrate.sh` (or the V1-V815 files applied in order) has migrated, as a PostgreSQL superuser:
--     psql -v ON_ERROR_STOP=1 -d <scratch> -f api/scripts/perf/income_volume.sql
-- then measure with income_volume_measure.sql. The volume is GENERATED, not live: its shape is the one the brief and the live-shaped copy
-- of V811 give (see the figures below) and every figure measured on it says so.
--
--   60,000 students over the register's undergraduate programmes; 5 sessions (2022/2023 ... 2026/2027, the last one current);
--   about 400,000 payment references (83% confirmed; 4% of the confirmed ones part-refunded; 0.3% reversed through PAYDirect; 2% carried
--   from an earlier session; 3% settled from NELFUND's wallet; 12 portal purposes and 40 old-portal descriptions), the timing PEAKED
--   (30% of a session's payments in its first two months, 70% over the other ten; the current session's all in its first 70 days);
--   40,000 old-portal wallet rows (top-ups and fees paid from the wallet) for 3% of the students; 70,000 applicants' fees; 6,000
--   postgraduate, 4,000 JUPEB and 800 inter-university transfer fees; refunds that name no payment and funders' credits.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP 1
\timing on
SET synchronous_commit = off;
SET maintenance_work_mem = '512MB';
SELECT setseed(0.815);
-- the load alone runs without triggers or foreign-key checks (superuser); the table constraints (CHECK) still apply
SET session_replication_role = replica;
BEGIN;

-- 1 · sessions (the register holds the two of the migrations; the three earlier ones are added)
INSERT INTO policy.academic_session (id, name, starts_on, ends_on, state)
SELECT gen_random_uuid(), y || '/' || (y + 1), make_date(y, 10, 1), make_date(y + 1, 8, 31), 'PLANNED' FROM generate_series(2022, 2026) y
ON CONFLICT (name) DO NOTHING;

-- 2 · students: 60,000 over the register's undergraduate programmes
CREATE TEMP TABLE perf_prog AS SELECT p.code, row_number() OVER (ORDER BY p.code)::int AS rn FROM ref.programme p WHERE p.category = 'UNDER GRADUATE' AND NOT coalesce(p.archived, false);
CREATE TEMP TABLE perf_np AS SELECT count(*)::int AS n FROM perf_prog;
INSERT INTO people.student (id, admission_no, matric_no, surname, other_names, programme_code, entry_mode, entry_session, entry_level, current_level, status, matriculated_at, sex)
SELECT gen_random_uuid(), 'MOAUM/ADM/22/' || lpad(g::text, 6, '0'), 'MOAUM/PRF/22/' || g, 'PERFSTUDENT', 'Income ' || g, pp.code, 'UTME',
       (2022 + g % 5) || '/' || (2023 + g % 5), 100, 100 * (1 + g % 4), 'ACTIVE', timestamptz '2022-10-01 12:00+01', CASE WHEN g % 2 = 0 THEN 'F' ELSE 'M' END
  FROM generate_series(1, 60000) g CROSS JOIN perf_np JOIN perf_prog pp ON pp.rn = 1 + (g % perf_np.n);
CREATE TEMP TABLE perf_st AS SELECT s.id, row_number() OVER (ORDER BY s.matric_no)::int AS rn FROM people.student s WHERE s.surname = 'PERFSTUDENT';
CREATE INDEX ON perf_st (rn);

-- 3 · the payments students made
CREATE TEMP TABLE perf_purpose (id int PRIMARY KEY, purpose text, weight int, amount numeric, with_session boolean);
INSERT INTO perf_purpose VALUES
  (1, 'School fees', 38, 250000, true), (2, 'Acceptance fee', 6, 50000, true), (3, 'Transcript fee', 3, 15000, false), (4, 'GST fee', 5, 20000, true),
  (5, 'SIWES registration fee', 2, 4000, true), (6, 'Course registration fee', 6, 10000, true), (7, 'Late registration fee', 2, 5000, true), (8, 'EPS fee', 2, 12000, true),
  (9, 'Examination fee', 4, 8000, true), (10, 'Hostel application fee', 3, 6000, true), (11, 'Wallet top-up', 5, 100000, false), (12, 'Summer Semester fees', 2, 30000, true);
CREATE TEMP TABLE perf_wheel AS SELECT p.id, sum(p.weight) OVER (ORDER BY p.id) - p.weight AS lo, sum(p.weight) OVER (ORDER BY p.id) AS hi FROM perf_purpose p;
-- the old portal's own descriptions: 40 (several with a trailing semester or session, a Pay Point code or MAKE UP)
CREATE TEMP TABLE perf_old (id int PRIMARY KEY, label text);
INSERT INTO perf_old SELECT g, l FROM (SELECT row_number() OVER ()::int AS g, l FROM unnest(ARRAY[
  'ACCEPTANCE LETTER (legacy)', 'OUTSTANDING FEES (legacy) · semester 1', 'OUTSTANDING FEES (legacy) · semester 2', 'S001 OUTSTANDING FEES (legacy)', 'OUTSTANDING FEES MAKE UP (legacy)',
  'HOSTEL FEES (legacy)', 'HOSTEL FEES (legacy) · semester 1', 'LATE REGISTRATION (legacy)', 'TRANSCRIPT (legacy)', 'CERTIFICATE (legacy)', 'ID CARD (legacy)', 'LIBRARY FINE (legacy)',
  'SIWES (legacy)', 'EPS FEES (legacy)', 'GST FEES MAKE UP (legacy)', 'GST FEES (legacy) · semester 2', 'SCHOOL FEES MAKE UP (legacy)', 'CHANGE OF PROGRAMME (legacy)',
  'ADMISSION CHECKING (legacy)', 'APPLICATION FEES (legacy)', 'S002 DEFERMENT FEES (legacy)', 'MEDICAL EXAMINATION (legacy)', 'SPORTS FEES (legacy)', 'CAUTION DEPOSIT (legacy)',
  'DEPARTMENTAL DUES (legacy)', 'FACULTY DUES (legacy)', 'PRACTICAL FEES (legacy)', 'LABORATORY FEES (legacy)', 'FIELD TRIP (legacy)', 'PROJECT FEES (legacy)',
  'SUMMER FEES (legacy)', 'CARRY OVER FEES (legacy)', 'RESIT FEES (legacy)', 'REMEDIAL FEES (legacy)', 'CONVOCATION (legacy)', 'GRADUATION GOWN (legacy)',
  'STUDENT UNION DUES (legacy)', 'INSURANCE (legacy)', 'IDENTITY CARD REPLACEMENT (legacy)', 'RE-ADMISSION (legacy)']) l) q;
-- every payment: its student, its session, its day and instant (peaked in the first two months of a session), its purpose and its amount
CREATE TEMP TABLE perf_pay AS
WITH g AS (SELECT n, 1 + (random() * 59999)::int AS st, n % 5 AS si, random() AS r_peak, random() AS r_day, random() AS r_sec, random() AS r_pur, random() AS r_conf, random() AS r_kind, random() AS r_old, random() AS r_chan
             FROM generate_series(1, 400000) n)
SELECT g.n, g.st, g.si, (2022 + g.si) || '/' || (2023 + g.si) AS session,
       make_date(2022 + g.si, 10, 1) + CASE WHEN g.si = 4 THEN (g.r_day * 69)::int                                              -- the current session: its first 70 days
                                            WHEN g.r_peak < 0.30 THEN (g.r_day * 60)::int                                         -- October and November
                                            ELSE 61 + (g.r_day * 302)::int END AS day,                                           -- the other ten months
       g.r_sec, g.r_pur, g.r_conf, g.r_kind, g.r_old, g.r_chan
  FROM g;
INSERT INTO finance.payment_reference (id, student_id, session, reference, purpose, amount, generated_at, expires_at, confirmed_at, confirmed_by, channel, note, receipt_no)
SELECT gen_random_uuid(), st.id, p.session, 'PERF-' || p.n,
       CASE WHEN p.r_old < 0.10 THEN (SELECT o.label FROM perf_old o WHERE o.id = 1 + (p.r_kind * 39)::int)
            ELSE pu.purpose || CASE WHEN pu.with_session THEN ' ' || p.session ELSE '' END END,
       CASE WHEN p.r_old < 0.10 THEN 5000 + (p.r_sec * 90000)::int ELSE pu.amount END,
       ts.t, ts.t + interval '2 days',
       CASE WHEN p.r_conf < 0.83 THEN ts.t + (p.r_sec * 180)::int * interval '1 minute' END,
       CASE WHEN p.r_conf < 0.83 THEN '00000000-0000-0000-0000-0000000000f1'::uuid END,
       CASE WHEN p.r_conf >= 0.83 THEN NULL
            WHEN p.r_old < 0.10 THEN 'Legacy'
            WHEN p.r_chan < 0.02 THEN 'CARRIED' WHEN p.r_chan < 0.05 THEN 'NELFUND wallet'
            WHEN p.r_chan < 0.55 THEN 'Quickteller · Bank' WHEN p.r_chan < 0.85 THEN 'WebPAY' ELSE 'BANK_BRANCH' END,
       CASE WHEN p.r_old < 0.10 AND p.r_conf < 0.83 THEN 'Legacy import · Bank' END,
       CASE WHEN p.r_conf < 0.83 THEN 'PRC-' || p.n END
  FROM perf_pay p CROSS JOIN LATERAL (SELECT (p.day::timestamp + (p.r_sec * 86399)::int * interval '1 second') AT TIME ZONE 'Africa/Lagos' AS t) ts
  JOIN perf_st st ON st.rn = p.st
  JOIN perf_wheel w ON (p.r_pur * 78)::numeric >= w.lo AND (p.r_pur * 78)::numeric < w.hi
  JOIN perf_purpose pu ON pu.id = w.id;

-- 4 · the old portal's wallet: 40,000 rows — for 1,800 students, 11 top-ups each, every one followed the next day by a fee paid from the wallet
INSERT INTO finance.payment_reference (id, student_id, session, reference, purpose, amount, generated_at, expires_at, confirmed_at, confirmed_by, channel, note, receipt_no)
SELECT gen_random_uuid(), st.id, (2022 + (k % 5)) || '/' || (2023 + (k % 5)), 'PERFW-' || s || '-' || k || '-' || x.kind,
       CASE WHEN x.kind = 'T' THEN 'E-WALLET TOP-UP (legacy)' ELSE 'School fees (legacy)' END,
       CASE WHEN x.kind = 'T' THEN 40000 + (s % 7) * 5000 ELSE 35000 + (s % 7) * 5000 END,
       t.t, t.t + interval '1 day', t.t, '00000000-0000-0000-0000-0000000000f1'::uuid, 'Legacy',
       CASE WHEN x.kind = 'T' THEN 'Legacy import · Bank' ELSE 'Legacy import · E-Wallet' END, 'PRCW-' || s || '-' || k || '-' || x.kind
  FROM generate_series(1, 1800) s CROSS JOIN generate_series(0, 10) k CROSS JOIN (VALUES ('T'), ('F')) x(kind)
  JOIN perf_st st ON st.rn = s * 33
  CROSS JOIN LATERAL (SELECT (timestamptz '2022-10-05 10:00+01' + (k * 150 + (s % 30) + CASE WHEN x.kind = 'F' THEN 1 ELSE 0 END) * interval '1 day') AS t) t
 WHERE t.t < timestamptz '2026-12-01 00:00+01';

-- 5 · refunds (4% of the confirmed payments, a third of the payment each), refunds that name no payment, funders' credits, PAYDirect reversals
INSERT INTO finance.refund (id, reference, student_id, payer, reason, amount, state, proposed_by, approved_by, approved_at, paid_at, paid_by, source_reference, paid_on)
SELECT gen_random_uuid(), 'RF-PERF-' || r.reference, r.student_id, 'Student', 'generated volume', round(r.amount / 3), 'PAID', '00000000-0000-0000-0000-0000000000f2'::uuid, '00000000-0000-0000-0000-0000000000f3'::uuid,
       r.confirmed_at + interval '3 days', r.confirmed_at + interval '4 days', '00000000-0000-0000-0000-0000000000f3'::uuid, r.reference, (r.confirmed_at + interval '4 days')::date
  FROM finance.payment_reference r WHERE r.confirmed_at IS NOT NULL AND r.reference LIKE 'PERF-%' AND r.channel NOT IN ('CARRIED', 'NELFUND wallet') AND hashtext(r.reference) % 25 = 0 AND r.amount >= 3;
INSERT INTO finance.refund (id, reference, student_id, payer, reason, amount, state, proposed_by, approved_by, approved_at, paid_at, paid_by, paid_on)
SELECT gen_random_uuid(), 'RF-PERFU-' || g, st.id, 'Student', 'generated volume: an overpayment', 5000 + (g % 20) * 1000, 'PAID', '00000000-0000-0000-0000-0000000000f2'::uuid, '00000000-0000-0000-0000-0000000000f3'::uuid,
       t.t, t.t, '00000000-0000-0000-0000-0000000000f3'::uuid, t.t::date
  FROM generate_series(1, 1500) g JOIN perf_st st ON st.rn = g * 40 CROSS JOIN LATERAL (SELECT timestamptz '2022-11-01 10:00+01' + (g * 1.1) * interval '1 day' AS t) t WHERE t.t < now();
INSERT INTO finance.wallet_entry (id, student_id, session, kind, amount, reference, note, at, source_code)
SELECT gen_random_uuid(), st.id, (2022 + (g % 5)) || '/' || (2023 + (g % 5)), 'CREDIT', 60000 + (g % 5) * 10000, 'NEL-PERF-' || g, 'NELFUND remittance (generated volume)',
       timestamptz '2022-11-01 10:00+01' + (g % 1500) * interval '1 day', 'NELFUND'
  FROM generate_series(1, 2000) g JOIN perf_st st ON st.rn = g * 25;
-- 0.3% of the confirmed payments reversed through PAYDirect: the settled event and the reversal that names its log id
INSERT INTO finance.gateway_event (id, gateway, source, event, reference, gateway_ref, amount, signature_ok, outcome, received_at)
SELECT gen_random_uuid(), 'paydirect', 'WEBHOOK', 'notification', r.reference, 'LOGPERF' || lpad(row_number() OVER (ORDER BY r.reference)::text, 8, '0'), r.amount, true, 'SETTLED', r.confirmed_at + interval '1 minute'
  FROM finance.payment_reference r WHERE r.confirmed_at IS NOT NULL AND r.reference LIKE 'PERF-%' AND r.channel NOT IN ('CARRIED', 'NELFUND wallet', 'Legacy') AND hashtext(r.reference) % 333 = 0;
INSERT INTO finance.paydirect_inbox (id, payment_log_id, is_reversal, reference, amount, payment, state, received_at)
SELECT gen_random_uuid(), e.gateway_ref, true, e.reference, -e.amount, '{"IsReversal": "True"}'::jsonb, 'SETTLED', e.received_at + interval '1 day' FROM finance.gateway_event e WHERE e.gateway_ref LIKE 'LOGPERF%';

-- 6 · applicants: 70,000 application and checking fees (the Bursary reversed 1%)
CREATE TEMP TABLE perf_app AS
SELECT g, gen_random_uuid() AS cand, gen_random_uuid() AS acct, gen_random_uuid() AS app, (2022 + g % 5) || '/' || (2023 + g % 5) AS session, pp.code, (SELECT p.name FROM ref.programme p WHERE p.code = pp.code) AS pname
  FROM generate_series(1, 70000) g CROSS JOIN perf_np JOIN perf_prog pp ON pp.rn = 1 + (g % perf_np.n);
INSERT INTO admissions.candidate (id, session, jamb_reg_no, surname, other_names, programme, entry_mode, entry_level, offer_state, sex)
SELECT cand, session, '22' || lpad(g::text, 10, '0'), 'PERFAPPLICANT', 'Applicant ' || g, pname, 'UTME', 100, 'PROPOSED', 'F' FROM perf_app;
INSERT INTO admissions.applicant_account (id, session, candidate_id, jamb_key, email, phone, password_hash)
SELECT acct, session, cand, '22' || lpad(g::text, 10, '0'), 'zz.perf' || g || '@example.com', '0803' || lpad(g::text, 7, '0'), 'SET_ON_FIRST_LOGIN' FROM perf_app;
INSERT INTO admissions.application (id, account_id, candidate_id, session, application_no)
SELECT app, acct, cand, session, 'APP/22/' || (900000 + g) FROM perf_app;
INSERT INTO admissions.fee_reference (id, application_id, kind, reference, amount, generated_at, expires_at, confirmed_at, confirmed_by, channel, receipt_no)
SELECT gen_random_uuid(), a.app, CASE WHEN a.g % 4 = 0 THEN 'CHECKING' ELSE 'APPLICATION' END, 'PERFA-' || a.g, CASE WHEN a.g % 4 = 0 THEN 3000 ELSE 5000 END,
       t.t, t.t + interval '2 days', CASE WHEN a.g % 100 <> 0 THEN t.t + interval '20 minutes' END, CASE WHEN a.g % 100 <> 0 THEN '00000000-0000-0000-0000-0000000000f1'::uuid END,
       CASE WHEN a.g % 100 <> 0 THEN 'Quickteller · Bank' END, CASE WHEN a.g % 100 <> 0 THEN 'PRCA-' || a.g END
  FROM perf_app a CROSS JOIN LATERAL (SELECT (make_date(2022 + a.g % 5, 3, 1) + (hashtext('a' || a.g) & 255) % 150)::timestamp AT TIME ZONE 'Africa/Lagos' + (hashtext('b' || a.g) & 65535) % 86000 * interval '1 second' AS t) t
 WHERE t.t < now();
-- the Bursary reverses one confirmed fee in a hundred (V420): its confirmation is kept in the reversal and taken off the fee
INSERT INTO admissions.fee_reversal (fee_reference_id, application_id, reference, kind, amount, confirmed_at, confirmed_by, channel, receipt_no, reason, reversed_by, reversed_office)
SELECT f.id, f.application_id, f.reference, f.kind, f.amount, f.confirmed_at, f.confirmed_by, f.channel, f.receipt_no, 'generated volume', '00000000-0000-0000-0000-0000000000f3'::uuid, 'bursar'
  FROM admissions.fee_reference f WHERE f.reference LIKE 'PERFA-%' AND f.confirmed_at IS NOT NULL AND hashtext(f.reference) % 100 = 0;
UPDATE admissions.fee_reference f SET confirmed_at = NULL, confirmed_by = NULL, channel = NULL, receipt_no = NULL, expires_at = least(f.expires_at, f.generated_at + interval '1 hour')
 WHERE f.id IN (SELECT v.fee_reference_id FROM admissions.fee_reversal v WHERE v.reference LIKE 'PERFA-%');

-- 7 · postgraduate (6,000), JUPEB (4,000) and inter-university transfer (800) applicants' fees
CREATE TEMP TABLE perf_pgprog AS SELECT p.code, row_number() OVER (ORDER BY p.code)::int AS rn FROM ref.programme p WHERE p.category = 'POST GRADUATE' AND NOT coalesce(p.archived, false) AND p.dept_code IS NOT NULL;
CREATE TEMP TABLE perf_npg AS SELECT count(*)::int AS n FROM perf_pgprog;
CREATE TEMP TABLE perf_pga AS SELECT g, gen_random_uuid() AS a, gen_random_uuid() AS ap, (2022 + g % 5) || '/' || (2023 + g % 5) AS session, pp.code
  FROM generate_series(1, 6000) g CROSS JOIN perf_npg JOIN perf_pgprog pp ON pp.rn = 1 + (g % perf_npg.n);
INSERT INTO admissions.pg_applicant (id, session, surname, other_names, email, password_hash, contact_address)
SELECT a, session, 'PERFPG', 'Applicant ' || g, 'zz.perfpg' || g || '@example.com', '$2a$12$checkcheckcheckcheckcheckcheckcheckcheckcheckcheckche', 'No. 1 Perf Road' FROM perf_pga;
INSERT INTO admissions.pg_application (id, applicant_id, session, application_no, programme_code, entry_level, state, submitted_at)
SELECT ap, a, session, 'PG/22/' || (900000 + g), code, 800, 'SUBMITTED', now() FROM perf_pga;
INSERT INTO admissions.pg_fee_reference (application_id, kind, reference, amount, generated_at, expires_at, confirmed_at, channel)
SELECT p.ap, 'APPLICATION', 'PERFPG-' || p.g, 10000, t.t, t.t + interval '2 days', t.t + interval '30 minutes', 'BANK'
  FROM perf_pga p CROSS JOIN LATERAL (SELECT (make_date(2022 + p.g % 5, 4, 1) + (hashtext('p' || p.g) & 255) % 120)::timestamp AT TIME ZONE 'Africa/Lagos' AS t) t WHERE t.t < now();
CREATE TEMP TABLE perf_ju AS SELECT g, gen_random_uuid() AS ac, gen_random_uuid() AS ap, (2022 + g % 5) || '/' || (2023 + g % 5) AS session FROM generate_series(1, 4000) g;
INSERT INTO jupeb.account (id, email, password_hash) SELECT ac, 'zz.perfju' || g || '@example.com', '$2a$12$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz12345' FROM perf_ju;
INSERT INTO jupeb.application (id, account_id, session, application_no, surname, first_name, email, state)
SELECT ap, ac, session, 'JUPEB/APP/22/' || (900000 + g), 'PERFJU', 'Candidate ' || g, 'zz.perfju' || g || '@example.com', 'ADMITTED' FROM perf_ju;
INSERT INTO jupeb.fee_reference (application_id, kind, reference, amount, session, created_at, expires_at, confirmed_at, channel)
SELECT j.ap, CASE WHEN j.g % 3 = 0 THEN 'ACCEPTANCE' ELSE 'APPLICATION' END, 'PERFJU-' || j.g, 15000, j.session, t.t, t.t + interval '2 days', t.t + interval '30 minutes', 'BANK'
  FROM perf_ju j CROSS JOIN LATERAL (SELECT (make_date(2022 + j.g % 5, 5, 1) + (hashtext('j' || j.g) & 255) % 100)::timestamp AT TIME ZONE 'Africa/Lagos' AS t) t WHERE t.t < now();
CREATE TEMP TABLE perf_iu AS SELECT g, gen_random_uuid() AS ac, gen_random_uuid() AS ap, (2022 + g % 5) || '/' || (2023 + g % 5) AS session, pp.code
  FROM generate_series(1, 800) g CROSS JOIN perf_np JOIN perf_prog pp ON pp.rn = 1 + (g % perf_np.n);
INSERT INTO admissions.iut_account (id, email, phone, password_hash) SELECT ac, 'zz.perfiu' || g || '@example.com', '0805' || lpad(g::text, 7, '0'), '$2a$12$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz12345' FROM perf_iu;
INSERT INTO admissions.iut_application (id, account_id, session, application_no, jamb_reg_no, surname, other_names, sex, date_of_birth, other_matric_no, other_programme, other_level,
                                        other_entry_session, other_cgpa, other_cgpa_scale, programme_code, level, reason, university_named, state)
SELECT ap, ac, session, 'IUT/APP/' || left(session, 4) || '/' || lpad(g::text, 6, '0'), '22' || lpad(g::text, 10, '0') || 'AB', 'PERFIU', 'Applicant ' || g, 'F', date '2000-01-01', 'PRF/' || g, 'Perf programme', 200,
       (left(session, 4)::int - 1) || '/' || left(session, 4), 3.5, 5, code, 200, 'Generated volume: a transfer from another university', 'Perf University', 'DRAFT'
  FROM perf_iu;
INSERT INTO admissions.iut_fee_reference (application_id, reference, amount, session, created_at, expires_at, confirmed_at, channel, receipt_no)
SELECT i.ap, 'MOAUM-IUTAPP-' || left(i.session, 4) || '-' || lpad(i.g::text, 6, '0'), 20000, i.session, t.t, t.t + interval '2 days', t.t + interval '30 minutes', 'BANK', 'PRCI-' || i.g
  FROM perf_iu i CROSS JOIN LATERAL (SELECT (make_date(2022 + i.g % 5, 6, 1) + (hashtext('i' || i.g) & 255) % 90)::timestamp AT TIME ZONE 'Africa/Lagos' AS t) t WHERE t.t < now();
COMMIT;

-- 8 · after the load, and before any timing: the classification memo (the load had no triggers: without it every row falls back to finance.categorise()
-- per row, a cost the live ledger does not pay), the planner's statistics, and jit off as the portal runs
RESET session_replication_role;
SELECT finance.refresh_category_memo();
ANALYZE;
SELECT 'payment_reference' AS "table", count(*) AS rows, count(confirmed_at) AS confirmed FROM finance.payment_reference
UNION ALL SELECT 'refund', count(*), count(paid_at) FROM finance.refund
UNION ALL SELECT 'applicant fees', count(*), count(confirmed_at) FROM admissions.fee_reference
UNION ALL SELECT 'pg fees', count(*), count(confirmed_at) FROM admissions.pg_fee_reference
UNION ALL SELECT 'jupeb fees', count(*), count(confirmed_at) FROM jupeb.fee_reference
UNION ALL SELECT 'iut fees', count(*), count(confirmed_at) FROM admissions.iut_fee_reference
UNION ALL SELECT 'legacy wallet rows', count(*), count(*) FROM finance.payment_reference WHERE channel = 'Legacy' AND reference LIKE 'PERFW-%'
UNION ALL SELECT 'students', count(*), count(*) FROM people.student WHERE surname = 'PERFSTUDENT';
