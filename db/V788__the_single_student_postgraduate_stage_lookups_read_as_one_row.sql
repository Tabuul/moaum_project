-- V788. The single-student postgraduate stage lookups read as one row (the student 504 outage of 26–27 November 2026).
--
-- The developer's proposed migration (diagnosed on a snapshot copy of production with production's statistics), numbered and
-- carried into the repository as written; V785 (the API's per-student fee cache, the stage reader asked only for a postgraduate,
-- jit = off) stays: it made each call cheaper but left the 1,000-row estimate below, which is the cause.
--
-- What happened. From 26 Nov 2026 12:51 UTC (an automatic re-analyze of finance.fee_schedule), finance.due_for_semester
-- spent about 300 MB of temporary files and up to 90 s per call. Its CTE `me` was estimated at 1000 rows (actual 1),
-- because admissions.pg_fee_stages_of is declared ROWS 1000 and is read in a LEFT JOIN LATERAL. Believing `me` large,
-- the planner hashed finance.fee_schedule (one session's lines) x every ref.programme row (1.7 million rows) for each
-- student. Proven on a snapshot copy of production with production's statistics.
--
-- What is changed here: in the four fee functions that read ONE student's stage, the lookup is read as at most one row:
--   LEFT JOIN LATERAL (SELECT x.stage_code, x.category FROM admissions.pg_fee_stages_of(...) x LIMIT 1) pgs ON true
-- The reader returns at most one row per student asked about (checked: 11,284 postgraduates, max 1 row each), and each
-- of these calls asks about one student (or nobody), so LIMIT 1 changes no result: only the estimate (1, not 1000).
-- The stage readers themselves (ROWS 1000) and their bulk callers (fee_profiles, pg_unstated, pg_unstated_by_stage,
-- historical_rows_read, ...) are NOT touched. Each function is restated from its live text by anchor (asserted to occur
-- exactly once), so nothing else in it changes; SET jit = off, owner, grants and comments are kept.
-- Run again, it finds the change made and does nothing.
--
-- Rollback (by hand, if ever needed): the DO block at the end of this file, commented out.
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'bursar', true),
       set_config('moaum.reason', 'the single-student postgraduate stage lookups read as one row', true);

DO $vlim$
DECLARE
    fn    regprocedure;
    d     text;
    old_a text;
    new_a text;
    n     int;
BEGIN
    FOREACH fn IN ARRAY ARRAY['finance.due_for_semester(uuid,text,integer)'::regprocedure,
                              'finance.fee_stated(uuid,text)'::regprocedure,
                              'finance.session_fee_total(uuid,text)'::regprocedure,
                              (SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
                                WHERE s.nspname = 'finance' AND p.proname = 'charges_of_as')] LOOP
        d := pg_get_functiondef(fn);
        IF position(' x LIMIT 1) pgs ON true' IN d) > 0 THEN
            RAISE NOTICE '%: already reads the stage lookup as one row', fn;
            CONTINUE;
        END IF;
        -- due_for_semester (V785 form) asks with a CASE; the others ask with ARRAY[s.id]
        old_a := CASE WHEN position($a$ELSE '{}'::uuid[] END) x) pgs ON true$a$ IN d) > 0
                      THEN $a$ELSE '{}'::uuid[] END) x) pgs ON true$a$
                      ELSE $a$admissions.pg_fee_stages_of(p_session, ARRAY[s.id]) x) pgs ON true$a$ END;
        new_a := replace(old_a, ' x) pgs ON true', ' x LIMIT 1) pgs ON true');
        n := (length(d) - length(replace(d, old_a, ''))) / length(old_a);
        IF n <> 1 THEN
            RAISE EXCEPTION '%: the stage lookup is not as expected (found % times, expected 1); nothing changed', fn, n;
        END IF;
        EXECUTE replace(d, old_a, new_a);
        RAISE NOTICE '%: stage lookup now LIMIT 1', fn;
    END LOOP;
END $vlim$;

COMMIT;

-- ROLLBACK (do not run as part of the migration):
-- DO $undo$ DECLARE fn regprocedure; d text; BEGIN
--   FOREACH fn IN ARRAY ARRAY['finance.due_for_semester(uuid,text,integer)'::regprocedure, 'finance.fee_stated(uuid,text)'::regprocedure,
--                             'finance.session_fee_total(uuid,text)'::regprocedure,
--                             (SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
--                               WHERE s.nspname = 'finance' AND p.proname = 'charges_of_as')] LOOP
--     d := pg_get_functiondef(fn);
--     IF position(' x LIMIT 1) pgs ON true' IN d) > 0 THEN EXECUTE replace(d, ' x LIMIT 1) pgs ON true', ' x) pgs ON true'); END IF;
--   END LOOP; END $undo$;
