-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- V801 · A fee structure upload inserts its lines in ONE statement, not one statement a row
--
-- The Bursary's PG fee workbook of 6 December 2026 (UPDATED PG SCHOOL FEES ++.xlsx: 4,216 rows, 278 programmes, one sheet) was
-- stopped by the database ("it ran too long … after 30 s") on the upload window. Read on a copy of the live data, the file's
-- preview took 24 to 28 s and the upload itself (finance.import_fee_structure) 25 s, against the database's limit of 30 s. Where
-- the time went (4,216 lines, the copy's own server, each part measured with the others as they were):
--     the first pass over the rows (every name, stage and PG guard checked before anything changes) ........ about 2.5 s
--     the second pass: a lookup of the faculty, programme and fee group of each row and one INSERT a row ..... about 7 s
--     the row triggers of finance.fee_schedule on those inserts: audit 6 s, programme alias + PG guard 4 s
--     V795's statement-level trigger of the wallet (trg_wallet_past_fee_lines_ins), which fires ONCE A STATEMENT,
--       so once a row while the lines go in one at a time ................................................... about 5 s
-- A preview does the same work again beside two readings of the students with no fee stated (finance.fee_gaps, 1 to 3 s each).
--
-- What changes: the second pass is one statement. The same lookups, the same readings of the level, entry mode, semester,
-- indigeneship, spillover, kind, stage, fresh/returning, item and order, the same INSERT of the same columns, in the file's
-- order — but as one INSERT … SELECT over the rows, so the statement-level trigger of the wallet runs once, the lookups are one
-- plan and not one plpgsql round trip a row, and the counts it returns (rows, lines, faculties, no faculty, no programme, no
-- group, spillover, programmes) come from the same rows. The first pass, the refusals (FEE_STRUCTURE_UNKNOWN, _PG, _PARTIAL,
-- _SCOPE) and the lines ended are untouched, and so is every line stated: the migration splices only the second loop of the
-- function as the live database holds it, and refuses to apply (nothing written) unless it finds exactly the loop it expects.
--
-- What does not change: the row triggers (the audit of each line, the programme alias, the PG guard) still run for each line:
-- they are what keep the audit trail and the guard of the table. A file of 4,216 lines still takes the time of 4,216 audited lines
-- (about 10 s of the copy's 25 s), but no longer a round trip of lookups, an insert and a wallet statement for each.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'V801: a fee structure upload inserts its lines in one statement', true);

DO $v801$
DECLARE d text := replace(pg_get_functiondef('finance.import_fee_structure(text,jsonb,text,boolean)'::regprocedure), E'\r', '');
        s_marker text := E'    FOR r IN SELECT * FROM jsonb_array_elements(p_rows) LOOP\n        v_amt := nullif(regexp_replace(coalesce(r->>''amount'', ''''), ''[^0-9.]'', '''', ''g''), '''')::numeric;\n        IF v_amt IS NULL OR v_amt < 0 THEN CONTINUE; END IF;\n        n := n + 1;';
        e_marker text := E'    RETURN QUERY SELECT n, nl, cardinality(facs), nnf, nnp, nng, nsp, cardinality(progs);';
        i int; j int; n_s int; n_e int; blk text;
BEGIN
    n_s := (length(d) - length(replace(d, s_marker, ''))) / length(s_marker);
    n_e := (length(d) - length(replace(d, e_marker, ''))) / length(e_marker);
    IF n_s <> 1 OR n_e <> 1 THEN
        RAISE EXCEPTION 'V801: finance.import_fee_structure is not as V653/V681 left it (the second loop is there % times, the return % times; once each expected)', n_s, n_e;
    END IF;
    i := position(s_marker IN d);
    j := position(e_marker IN d);
    IF j <= i THEN RAISE EXCEPTION 'V801: the return comes before the second loop'; END IF;
    -- the second loop as it stands must be the one this migration was written against: the INSERT and its columns, once
    blk := substr(d, i, j - i);
    IF position('INSERT INTO finance.fee_schedule (session, item, amount, level, entry_mode, faculty_code, programme_code, fee_group, semester, indigene, ord, spillover, spill_year, kind,' IN blk) = 0
       OR position('pg_stage, fee_category)' IN blk) = 0 OR position('v_stage := finance.pg_stage_from_text(coalesce(r->>''pgStage'', r->>''pg_stage'', r->>''stage''));' IN blk) = 0 THEN
        RAISE EXCEPTION 'V801: the second loop of finance.import_fee_structure is not the one this migration was written against';
    END IF;
    d := substr(d, 1, i - 1) || $new$    -- V801: the lines of the file go in as ONE statement (the lookups, the readings and the INSERT of the loop this replaces, in the file's
    -- order), so the table's statement-level triggers run once and not once a row; the counts returned are those of the same rows
    WITH src AS MATERIALIZED (
        SELECT t.pos AS c_pos, t.r AS c_r, nullif(regexp_replace(coalesce(t.r->>'amount', ''), '[^0-9.]', '', 'g'), '')::numeric AS c_amt
          FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS t(r, pos)),
    c1 AS (
        SELECT s.c_pos, s.c_r, s.c_amt,
               btrim(coalesce(s.c_r->>'faculty', s.c_r->>'facultyCode', s.c_r->>'faculty_code', '')) AS c_fac,
               btrim(coalesce(s.c_r->>'programmeCode', s.c_r->>'programme_code', s.c_r->>'programme', s.c_r->>'program', '')) AS c_prog,
               btrim(coalesce(s.c_r->>'feeGroup', s.c_r->>'fee_group', s.c_r->>'group', '')) AS c_grp
          FROM src s WHERE s.c_amt IS NOT NULL AND s.c_amt >= 0),
    c2 AS (
        SELECT c1.*,
               -- the faculty, by code or name
               CASE WHEN c1.c_fac = '' THEN NULL ELSE coalesce(
                   (SELECT f.code FROM ref.faculty f WHERE upper(f.code) = upper(c1.c_fac) LIMIT 1),
                   (SELECT f.code FROM ref.faculty f WHERE upper(f.name) = upper(c1.c_fac) LIMIT 1),
                   (SELECT f.code FROM ref.faculty f WHERE upper(f.name) LIKE '%' || upper(c1.c_fac) || '%' LIMIT 1)) END AS c_fac_code,
               -- the programme, by code or name: the line is that programme's alone
               CASE WHEN c1.c_prog = '' THEN NULL ELSE coalesce(
                   (SELECT p.code FROM ref.programme p WHERE upper(p.code) = upper(c1.c_prog) LIMIT 1),
                   (SELECT p.code FROM ref.programme p WHERE upper(p.name) = upper(c1.c_prog) ORDER BY p.archived LIMIT 1)) END AS c_prog_code,
               -- the fee group, by code or name
               CASE WHEN c1.c_grp = '' THEN NULL ELSE coalesce(
                   (SELECT g.code FROM ref.fee_group g WHERE upper(g.code) = upper(c1.c_grp) LIMIT 1),
                   (SELECT g.code FROM ref.fee_group g WHERE upper(g.name) = upper(c1.c_grp) LIMIT 1)) END AS c_grp_code
          FROM c1),
    c3 AS (
        SELECT c2.*,
               -- a programme names its faculty; the faculty column is not needed beside it
               coalesce(c2.c_fac_code, (SELECT p.faculty_code FROM ref.programme p WHERE p.code = c2.c_prog_code)) AS c_fac_final,
               CASE WHEN nullif(regexp_replace(coalesce(c2.c_r->>'level', ''), '[^0-9]', '', 'g'), '')::int IN (100,200,300,400,500,600,700,800,900)
                    THEN nullif(regexp_replace(coalesce(c2.c_r->>'level', ''), '[^0-9]', '', 'g'), '')::int END AS c_level,
               CASE WHEN nullif(upper(replace(btrim(coalesce(c2.c_r->>'entryMode', c2.c_r->>'entry_mode', '')), ' ', '_')), '')
                         IN ('UTME','DIRECT_ENTRY','TRANSFER','POSTGRADUATE','JUPEB','SANDWICH','CCE')
                    THEN nullif(upper(replace(btrim(coalesce(c2.c_r->>'entryMode', c2.c_r->>'entry_mode', '')), ' ', '_')), '') END AS c_mode,
               CASE WHEN nullif(regexp_replace(coalesce(c2.c_r->>'semester', ''), '[^0-9]', '', 'g'), '')::int IN (1,2,3)
                    THEN nullif(regexp_replace(coalesce(c2.c_r->>'semester', ''), '[^0-9]', '', 'g'), '')::int END AS c_sem,
               CASE WHEN upper(btrim(coalesce(c2.c_r->>'indigene', ''))) LIKE 'IND%' THEN 'INDIGENE'
                    WHEN upper(btrim(coalesce(c2.c_r->>'indigene', ''))) LIKE 'NON%' OR upper(btrim(coalesce(c2.c_r->>'indigene', ''))) LIKE 'NN%' THEN 'NON_INDIGENE' END AS c_ind,
               finance.spill_year_of(c2.c_r->>'spillover', coalesce(c2.c_r->>'spillYear', c2.c_r->>'spill_year')) AS c_spill_year,   -- V613: SP1, SP2, SP3
               CASE WHEN upper(regexp_replace(btrim(coalesce(c2.c_r->>'kind', c2.c_r->>'type', '')), '[^A-Za-z]', '', 'g')) LIKE 'LATEPAY%' THEN 'LATE_PAYMENT'
                    WHEN upper(regexp_replace(btrim(coalesce(c2.c_r->>'kind', c2.c_r->>'type', '')), '[^A-Za-z]', '', 'g')) LIKE 'LATEREG%' THEN 'LATE_REGISTRATION'
                    ELSE 'FEE' END AS c_kind,
               -- V653: the stage and fresh/returning
               finance.pg_stage_from_text(coalesce(c2.c_r->>'pgStage', c2.c_r->>'pg_stage', c2.c_r->>'stage')) AS c_stage,
               finance.fee_category_from_text(coalesce(c2.c_r->>'feeCategory', c2.c_r->>'fee_category', c2.c_r->>'category')) AS c_cat,
               nullif(btrim(coalesce(c2.c_r->>'item', '')), '') AS c_item_cell
          FROM c2),
    c4 AS (
        SELECT c3.*,
               c3.c_spill_year IS NOT NULL OR lower(btrim(coalesce(c3.c_r->>'spillover', 'false'))) IN ('true', 't', '1', 'yes', 'y', 'spillover', 'spill') AS c_spill
          FROM c3),
    c5 AS MATERIALIZED (
        SELECT c4.*,
               coalesce(c4.c_item_cell,
                        CASE c4.c_kind WHEN 'LATE_PAYMENT' THEN 'Late payment fee' WHEN 'LATE_REGISTRATION' THEN 'Late registration fee'
                                       ELSE CASE WHEN c4.c_spill_year IS NOT NULL THEN 'School fees (spillover SP' || c4.c_spill_year || ')' WHEN c4.c_spill THEN 'School fees (spillover)' ELSE 'School fees' END END
                        || CASE WHEN c4.c_sem IS NULL THEN '' ELSE ' (semester ' || c4.c_sem || ')' END) AS c_item,
               coalesce(nullif(regexp_replace(coalesce(c4.c_r->>'ord', c4.c_r->>'order', ''), '[^0-9]', '', 'g'), '')::int,
                        coalesce(c4.c_sem, 1) + CASE WHEN c4.c_spill THEN 100 ELSE 0 END) AS c_ord
          FROM c4),
    ins AS (
        INSERT INTO finance.fee_schedule (session, item, amount, level, entry_mode, faculty_code, programme_code, fee_group, semester, indigene, ord, spillover, spill_year, kind,
                                          pg_stage, fee_category)
        SELECT p_session, c5.c_item, c5.c_amt, c5.c_level, c5.c_mode, c5.c_fac_final, c5.c_prog_code, c5.c_grp_code, c5.c_sem, c5.c_ind, c5.c_ord, c5.c_spill, c5.c_spill_year, c5.c_kind,
               c5.c_stage, c5.c_cat
          FROM c5 ORDER BY c5.c_pos
        RETURNING 1)
    SELECT (SELECT count(*) FROM c5), (SELECT count(*) FROM ins),
           (SELECT count(*) FROM c5 WHERE c5.c_fac <> '' AND c5.c_fac_code IS NULL),
           (SELECT count(*) FROM c5 WHERE c5.c_prog <> '' AND c5.c_prog_code IS NULL),
           (SELECT count(*) FROM c5 WHERE c5.c_grp <> '' AND c5.c_grp_code IS NULL),
           (SELECT count(*) FROM c5 WHERE c5.c_spill),
           coalesce((SELECT array_agg(DISTINCT c5.c_fac_final) FROM c5 WHERE c5.c_fac_final IS NOT NULL), '{}'::text[]),
           coalesce((SELECT array_agg(DISTINCT c5.c_prog_code) FROM c5 WHERE c5.c_prog_code IS NOT NULL), '{}'::text[])
      INTO n, nl, nnf, nnp, nng, nsp, facs, progs;
$new$ || substr(d, j);
    EXECUTE d;
END $v801$;

COMMIT;
