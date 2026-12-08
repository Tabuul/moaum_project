-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- V814 — JUPEB: a student uploaded from the old portal uploads their own passport photograph and documents, as an applicant of this
--        portal does, and the JUPEB Office verifies them
--
--   The University's word (8 December 2026): "i want old jupeb legacy applicant migration to upload their passport, if possible reupload
--   their documents too, in other to be uniform with the applicant on the new portal".
--
--   WHAT WAS WRONG. An applicant of this portal uploads the passport photograph and the four documents (the O'Level result, the NIN
--   slip, the birth certificate, the certificate of state of origin) on the application's Documents step, and the JUPEB Office
--   verifies each. The old portal's upload (V345) makes the student a STUDENT at once, with no document: the Office could put a
--   passport on the record (the old-portal passports, matched by the App No) but the student could not upload anything — the upload
--   door is open only to a DRAFT or RETURNED application (a document the Office asks to be replaced, and the O'Level slip of an
--   awaited sitting, V803, are the two exceptions) — so a student's identity card (it carries the photograph) waited on the Office
--   for every one of them, and the documents of the application were never on file for any.
--
--   WHAT THIS MIGRATION DOES (one function; the rule it states is read by the API's upload door and by the document list the page is
--   built from, so the page offers an Upload button exactly where the door will take the file):
--
--     jupeb.old_portal_upload_open(application, kind, sitting) — true when
--       · the application came from the old portal (legacy_source set) and is not WITHDRAWN (a student, a completed student and a
--         deferred one may upload; a withdrawn one may not);
--       · the kind is an active document kind, and a sitting is named for the O'Level result alone and for no other kind (one of the
--         sittings the application declares, the first when none is stated — the same sittings jupeb.required_documents offers);
--       · the document is not already VERIFIED. Nothing on file, an upload awaiting review, one under review, one rejected and one the
--         Office asked to be replaced all take a file; a document the Office verified — the old-portal passports it loaded, as the
--         old portal held them, included — is replaced only after the Office asks (REPLACEMENT_REQUIRED), exactly as for every other
--         applicant. So the Office keeps the last word on what it has verified, and an upload never undoes a verification.
--     Nothing else changes: an applicant of this portal uploads as before (a draft or returned application, or a document asked to
--     be replaced), a student who did not come from the old portal cannot upload after admission, and removing a document stays
--     with the draft application.
--
--   WHAT IT DOES NOT DO (left as it was, said in docs/jupeb.md): the old-portal student still cannot enter the O'Level grades (that is
--   the application's O'Level step, closed after submission), so an uploaded result slip is checked by the Office against the result
--   slip itself; and a student's second O'Level sitting is a document line only when the record declares two sittings.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'ict', true),
       set_config('moaum.reason', 'V814: a student from the old portal uploads their own passport and documents', true);

CREATE OR REPLACE FUNCTION jupeb.old_portal_upload_open(p_app uuid, p_kind text, p_sitting integer)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
    SELECT coalesce((
        SELECT a.legacy_source IS NOT NULL
           AND a.state <> 'WITHDRAWN'
           AND k.code IS NOT NULL
           AND (k.code = 'OLEVEL_RESULT') = (p_sitting IS NOT NULL)
           AND (p_sitting IS NULL
                OR p_sitting BETWEEN 1 AND greatest(coalesce(a.olevel_sittings, (SELECT count(DISTINCT o.sitting) FROM jupeb.olevel o WHERE o.application_id = a.id)::int), 1))
           AND NOT EXISTS (SELECT 1 FROM jupeb.document d
                            WHERE d.application_id = a.id AND d.kind = k.code AND coalesce(d.sitting, 0) = coalesce(p_sitting, 0) AND d.status = 'VERIFIED')
          FROM jupeb.application a
          LEFT JOIN jupeb.document_kind k ON k.code = upper(btrim(p_kind)) AND k.active
         WHERE a.id = p_app), false)
$function$;
COMMENT ON FUNCTION jupeb.old_portal_upload_open(uuid, text, integer) IS
  'V814: a student uploaded from the old portal (legacy_source set, not WITHDRAWN) may upload an active document kind — the O''Level result for a declared sitting, any other kind with no sitting — while the document on file is not VERIFIED; a verified one (the old-portal passports the Office loaded included) is replaced only after the Office asks. The upload door and the document list read it.';

COMMIT;
