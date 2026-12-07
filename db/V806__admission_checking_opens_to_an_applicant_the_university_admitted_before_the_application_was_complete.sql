-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V806 · Admission Status Checking opens to an applicant the University has admitted before their Post-UTME application was complete
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 7 December 2026, with the screenshot of an applicant whose Admission Status page read "Admission Status
--  Checking is for completed Post-UTME applications … Complete and submit your application" while the page beneath it read "Admission
--  decision released": "allow this applicants to pay for admission checking fee, also allow them to fill in the missing fee".
--
--  Why they were stuck. An applicant the University admits from JAMB's list (admissions.load_jamb_admissions, V081) or on the desk has
--  their decision released with no condition on the application: nothing asks that the application fee was paid or the form submitted.
--  But Admission Status Checking (V295) read a "valid" application only as fee confirmed AND submitted, so such an applicant was told
--  to complete the application before they could pay the admission checking fee (ADMISSION_CHECKING_NOT_ELIGIBLE, status
--  APPLICATION_INCOMPLETE) — and the button the page offered ("Complete and submit your application", /applicant/apply) led to the
--  Apply page, which reads the applicant's STAGE (admissions.application_stage, V270: a released decision leads, so stage 5 and
--  beyond) and showed "Your application was submitted on —, it can no longer be edited". A dead end either way. (The second half is
--  the screens' — frontend/src/app/applicant/Screens1.tsx and common.tsx, which now read the application fee's and the submission's
--  own timestamps; the stage, and everything that reads it, is untouched.)
--
--  From V806 an application whose admission decision the University has released is valid for Admission Status Checking whatever the
--  state of the fee and the form — for the Undergraduate (UTME and Direct Entry) route; the Centre for Continuing Education's and the
--  preliminary programmes' applicants, whose outcome is released only on a complete application, are read as before. Everything that
--  decides who may pay, check or read the decision goes through admissions.status_checking, so it follows at once: the reference for
--  the admission checking fee (admissions.new_fee_reference), the gateway, Quickteller and PAYDirect checkouts (may_pay), the check
--  (admissions.admission_status_checked), the status (admissions.admission_status: CHECKING_CLOSED while the Director of ICT's window
--  is shut, CHECKING_FEE_PENDING while it is open and the fee unpaid, never APPLICATION_INCOMPLETE once the decision is released),
--  the dashboard and the red note. The window and the fee are as before: the Director of ICT's window must be open for the session,
--  and the Bursary must have stated the checking fee; and the decision itself still shows only after the fee is paid and the check made.
--
--  Four places read the same rule on their own and are restated by the same words, so nobody is told one thing by one screen and
--  another by the next:
--    · admissions.status_checking_rows — the Director of ICT's report (valid, and through it the counts of eligible, paid, unpaid,
--      checked, admitted and the rest, so the report's revenue and its counts agree);
--    · admissions.tell_status_checking — who is told, by email and SMS, that checking opens, is extended or closes;
--    · admissions.admission_tracker — the applicant's "Admission status checked" step reads "now" for them, as for any valid applicant;
--    · policy.applicant_window_done — the closing reminders of the checking window: an unsubmitted application stood for "nothing for
--      this applicant to do here", and a decided applicant who has not yet checked now has the check to make.
--
--  What the missing fee and form still ask. The application fee is paid on /applicant/fee and the form completed and submitted on
--  /applicant/apply after the decision as before it: admissions.new_fee_reference ('APPLICATION'), admissions.confirm_fee and
--  admissions.submit_application read no decision, and none of them changes. Submitting after the decision leaves the decision, its
--  release, the offer and the programme exactly as they were (the decision leads the stage, V270). Nothing else in the database
--  changes: the stage, the decision's release, the acceptance, the letter and the register read no fee or form and are untouched.
--
--  Each function is restated in place, by presence: the migration refuses to run unless the text it replaces is there exactly once
--  (the repository's way since V729), so a later change to any of them is never undone by this file.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1 · admissions.status_checking: a released decision is a valid application (the Undergraduate route) ─────────────────────────
DO $$
DECLARE
    d text := pg_get_functiondef('admissions.status_checking(uuid)'::regprocedure);
    v_old text := '(a.fee_confirmed_at IS NOT NULL AND coalesce(a.submitted_at, (SELECT pre.submitted_at FROM pre)) IS NOT NULL) AS valid,';
    v_new text := '((a.fee_confirmed_at IS NOT NULL AND coalesce(a.submitted_at, (SELECT pre.submitted_at FROM pre)) IS NOT NULL)
                OR (a.decision_released_at IS NOT NULL AND NOT (SELECT yes FROM cce) AND NOT (SELECT yes FROM pre))) AS valid,   -- V806: a decision the University has released is a valid application for the Undergraduate route';
BEGIN
    IF (length(d) - length(replace(d, v_old, ''))) / length(v_old) <> 1 THEN
        RAISE EXCEPTION 'V806: admissions.status_checking is not as V701 left it (the validity line is not there once)';
    END IF;
    EXECUTE replace(d, v_old, v_new);
END $$;
COMMENT ON FUNCTION admissions.status_checking(uuid) IS
  'Admission Status Checking for an application (V295, V404, V446, V701): the application, the Director of ICT''s window, the fee, whether it is paid, what may be paid and checked and whether the decision may be read. V806: an Undergraduate application whose decision the University has released is valid whatever the state of its application fee and form.';

-- ── 2 · admissions.status_checking_rows: the Director of ICT's report reads validity the same way ───────────────────────────────
DO $$
DECLARE
    d text := pg_get_functiondef('admissions.status_checking_rows(text,boolean)'::regprocedure);
    v_old text := '(a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL),';
    v_new text := '((a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL) OR (a.decision_released_at IS NOT NULL AND NOT coalesce(p_cce, false))),   -- V806: as admissions.status_checking reads it';
BEGIN
    IF (length(d) - length(replace(d, v_old, ''))) / length(v_old) <> 1 THEN
        RAISE EXCEPTION 'V806: admissions.status_checking_rows is not as V701 left it (the validity column is not there once)';
    END IF;
    EXECUTE replace(d, v_old, v_new);
END $$;

-- ── 3 · admissions.tell_status_checking: they are told when checking opens, is extended or closes ──────────────────────────────
DO $$
DECLARE
    d text := pg_get_functiondef('admissions.tell_status_checking(text,text)'::regprocedure);
    v_old text := 'WHERE a.session = p_session AND a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL';
    v_new text := 'WHERE a.session = p_session
                AND ((a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL)
                     OR (a.decision_released_at IS NOT NULL   -- V806: a decision the University has released (the Undergraduate route)
                         AND NOT EXISTS (SELECT 1 FROM admissions.candidate x WHERE x.id = a.candidate_id AND x.entry_mode IN (''CCE'', ''PRELIMINARY'', ''PROFICIENCY''))))';
BEGIN
    IF (length(d) - length(replace(d, v_old, ''))) / length(v_old) <> 1 THEN
        RAISE EXCEPTION 'V806: admissions.tell_status_checking is not as V295 left it (the audience is not there once)';
    END IF;
    EXECUTE replace(d, v_old, v_new);
END $$;

-- ── 4 · admissions.admission_tracker: "Admission status checked" is theirs to do now ──────────────────────────────────────────────
DO $$
DECLARE
    d text := pg_get_functiondef('admissions.admission_tracker(uuid)'::regprocedure);
    v_old text := 'WHEN a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL THEN ''now'' ELSE ''todo'' END);';
    v_new text := 'WHEN (a.fee_confirmed_at IS NOT NULL AND a.submitted_at IS NOT NULL) OR (a.decision_released_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM admissions.candidate x WHERE x.id = a.candidate_id AND x.entry_mode IN (''CCE'', ''PRELIMINARY'', ''PROFICIENCY''))) THEN ''now'' ELSE ''todo'' END);   -- V806';
BEGIN
    IF (length(d) - length(replace(d, v_old, ''))) / length(v_old) <> 1 THEN
        RAISE EXCEPTION 'V806: admissions.admission_tracker is not as V724 left it (the ADMISSION_STATUS step is not there once)';
    END IF;
    EXECUTE replace(d, v_old, v_new);
END $$;

-- ── 5 · policy.applicant_window_done: the closing reminders of the checking window reach them until they have checked ───────────
DO $$
DECLARE
    d text := pg_get_functiondef('policy.applicant_window_done(text,text,uuid)'::regprocedure);
    v_old text := E'WHEN p_type = ''ADMISSION_STATUS_CHECKING'' THEN\n            coalesce((SELECT a.submitted_at IS NULL FROM admissions.application a WHERE a.id = p_application), true)';
    v_new text := E'WHEN p_type = ''ADMISSION_STATUS_CHECKING'' THEN\n            coalesce((SELECT a.submitted_at IS NULL AND a.decision_released_at IS NULL FROM admissions.application a WHERE a.id = p_application), true)   -- V806: a decided applicant has the check to make';
BEGIN
    IF (length(d) - length(replace(d, v_old, ''))) / length(v_old) <> 1 THEN
        RAISE EXCEPTION 'V806: policy.applicant_window_done is not as V701 left it (the ADMISSION_STATUS_CHECKING branch is not there once)';
    END IF;
    EXECUTE replace(d, v_old, v_new);
END $$;

COMMIT;
