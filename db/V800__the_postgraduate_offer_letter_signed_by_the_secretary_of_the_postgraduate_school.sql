-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  V800 · The postgraduate offer letter signed by the Secretary of the Postgraduate School, the name and the signature as settings
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
--  The University's word of 6 December 2026, with the scan of the Secretary's signature: "Ajuma Isaac Ugbabe, Secretary, Postgraduate
--  School — add pg secretary signature to the postgraduate admission letter; give me a settings to configure their signature and name".
--
--  The postgraduate CONFIRMATION OF OFFER OF ADMISSION (frontend lib/pg-offer-pdf, the applicant's /pg/offer/pdf and the PG student's
--  /student/pg-offer/pdf) printed "Ajuma Isaac Ugbabe / Secretary, Postgraduate School" typed into the code, with no signature: changing
--  the name meant a release, and the space above it was left for a hand signature that a downloaded letter never gets. The undergraduate
--  letter of admission has had both as settings since V283 (its document template) and V759 (the signature uploaded for the signatory the
--  template names). From V800 the postgraduate letter is drawn the same way:
--
--  · a document kind of its own, PG_ADMISSION_LETTER ("Postgraduate offer of admission"; never issued into the credential store, never
--    requested — the API's KINDS do not hold it), whose template (credentials.document_template, version 1 below) states the title, the
--    session line, the six notes the letter has always printed and the signatory — Ajuma Isaac Ugbabe, Secretary, Postgraduate School, as
--    the letter printed until now. The letter is drawn with the version in force whenever it is opened, as the undergraduate letter is, so
--    every postgraduate letter, those of applicants who accepted earlier included, prints the signatory and signature in force;
--  · the signature is V759's (credentials.signatory_signature, by the name's key): the letter prints the signature held for the name its
--    template names, none when none is held (the space left for a hand signature, as before);
--  · who sets them: the offices that keep the document templates (V759: the Registrar, the Deputy Registrar, the Academic Office, super),
--    and now the Postgraduate School (the Dean's and the Secretary's offices, pgschool and pgsecretary) for its own letter only —
--    credentials.signature_office_for(office, key) gives a School office the signature of a signatory the postgraduate letter names (in any
--    of its versions) and no template of another document names (in any version: those signatures are the Registry's, and the School must
--    not borrow one by typing its owner's name); credentials.set_signatory_signature and credentials.remove_signatory_signature read it in
--    place of credentials.signature_office (restated from their live text by presence-checked anchors);
--  · credentials.set_pg_letter_signatory(name, title): the signatory's name and title, put in force as a new version of the postgraduate
--    letter's template (the wording carried over from the version in force; the same name and title change nothing). The School may not
--    name a signatory another document names (PG_LETTER_SIGNATORY_TAKEN); the Registry may;
--  · credentials.pg_letter_template(): the version in force, as the letter reads it;
--  · credentials.require_signature_office(name): the office refusal, asked by the API before it stores an upload's images;
--  · credentials.letter_signature_of(name, kind): what a letter prints above its signatory — a signature the School uploaded prints on
--    its own letter only, so should the Registry later name that person on another letter, that letter prints none until the Registry
--    uploads it.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════════
BEGIN;
SELECT set_config('moaum.actor_id', '00000000-0000-0000-0000-000000000000', true),
       set_config('moaum.actor_office', 'registrar', true),
       set_config('moaum.reason', 'V800: the postgraduate offer letter signed by the Secretary of the Postgraduate School', true);

-- ── 1 · the kind, on the policy (the template's key) ───────────────────────────────────────────────────────────────────────────
DO $v800_kind$
BEGIN
    IF position('PG_ADMISSION_LETTER' in coalesce((SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
                                                      WHERE c.conrelid = 'credentials.document_policy'::regclass AND c.conname = 'ck_dp_kind'), '')) = 0 THEN
        ALTER TABLE credentials.document_policy DROP CONSTRAINT IF EXISTS ck_dp_kind;
        ALTER TABLE credentials.document_policy ADD CONSTRAINT ck_dp_kind CHECK (kind IN ('DEGREE_CERTIFICATE', 'TRANSCRIPT', 'SESSIONAL_TRANSCRIPT',
            'MINI_TRANSCRIPT', 'ACADEMIC_STATEMENT', 'ADMISSION_LETTER', 'SCREENING_FORMS', 'PG_ADMISSION_LETTER'));
    END IF;
END $v800_kind$;
-- never issued, never requested, never charged: the row is the template's key and what Document settings lists
INSERT INTO credentials.document_policy (kind, label, billable, fee, self_service, sla_days, number_prefix, graduates_only, public_fields)
VALUES ('PG_ADMISSION_LETTER', 'Postgraduate offer of admission', false, 0, false, 0, 'PGA', false, ARRAY['holder', 'programme', 'faculty', 'session'])
ON CONFLICT (kind) DO NOTHING;

-- ── 2 · the template: what the letter has printed until now, word for word ─────────────────────────────────────────────────────
INSERT INTO credentials.document_template (kind, version, title, subtitle, signatory_name, signatory_title, second_name, second_title, footer, remarks)
SELECT 'PG_ADMISSION_LETTER', 1, 'CONFIRMATION OF OFFER OF ADMISSION:', '{session} ACADEMIC SESSION',
       'Ajuma Isaac Ugbabe', 'Secretary, Postgraduate School', NULL, NULL, NULL,
       E'This offer of admission is provisional; only candidates successful at the screening exercise will be registered.\n'
       || E'Successfully screened candidates are to proceed and pay the appropriate charges immediately to validate their admission.\n'
       || E'There shall be physical screening of certificates at the Postgraduate School.\n'
       || E'Should any problem be discovered with your credentials in the course of your study, you will be required to withdraw from the University.\n'
       || E'Bring the originals of all uploaded documents for screening.\n'
       || 'Congratulations on your admission.'
 WHERE NOT EXISTS (SELECT 1 FROM credentials.document_template WHERE kind = 'PG_ADMISSION_LETTER');

-- ── 3 · who keeps the postgraduate letter's signatory ──────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION credentials.pg_letter_office(p_office text) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
    SELECT coalesce(p_office IN ('pgschool', 'pgsecretary'), false)
$$;
COMMENT ON FUNCTION credentials.pg_letter_office(text) IS
  'V800: true for an office of the Postgraduate School (the Dean''s, pgschool; the Secretary''s, pgsecretary), which keeps the signatory and the signature of the postgraduate offer letter (PG_ADMISSION_LETTER) and of no other document';

CREATE OR REPLACE FUNCTION credentials.signature_office_for(p_office text, p_key text) RETURNS boolean LANGUAGE sql STABLE AS $$
    -- the offices that keep the document templates keep every signature (V759); a School office keeps the signature of a signatory its
    -- own letter names, in any of its versions, that no other document's template names in any version — those are the Registry's
    SELECT credentials.signature_office(p_office)
        OR (credentials.pg_letter_office(p_office) AND p_key IS NOT NULL
            AND EXISTS (SELECT 1 FROM credentials.document_template t
                         WHERE t.kind = 'PG_ADMISSION_LETTER' AND credentials.signatory_key(t.signatory_name) = p_key)
            AND NOT EXISTS (SELECT 1 FROM credentials.document_template t
                             WHERE t.kind <> 'PG_ADMISSION_LETTER' AND credentials.signatory_key(t.signatory_name) = p_key))
$$;
COMMENT ON FUNCTION credentials.signature_office_for(text, text) IS
  'V800: whether an office may upload, replace or remove the signature held for a signatory (p_key = credentials.signatory_key of the name): the offices that keep the document templates for any (credentials.signature_office), the Postgraduate School for a signatory the postgraduate offer letter names in any version and no other document''s template names in any version';

-- the upload and the removal read it in place of credentials.signature_office (V759), from their live text
DO $v800_set$
DECLARE d text := replace(pg_get_functiondef('credentials.set_signatory_signature(text,bytea,uuid,text,bytea,uuid,integer,integer)'::regprocedure), E'\r', '');
        a0 text := $a$IF who IS NULL OR NOT credentials.signature_office(office) THEN
        RAISE EXCEPTION 'SIGNATORY_SIGNATURE_OFFICE: a signature on the University''s documents is uploaded by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office)'$a$;
        b0 text := $b$IF who IS NULL OR NOT credentials.signature_office_for(office, v_key) THEN
        -- V800: and the Postgraduate School, for the signatory its own offer letter names
        RAISE EXCEPTION 'SIGNATORY_SIGNATURE_OFFICE: a signature on the University''s documents is uploaded by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office); the Postgraduate School uploads only the signature of the signatory its offer letter names'$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('credentials.signature_office_for(office, v_key)' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V800: credentials.set_signatory_signature is not as it was read (the office check: the anchor is there % times)', c; END IF;
END $v800_set$;

DO $v800_remove$
DECLARE d text := replace(pg_get_functiondef('credentials.remove_signatory_signature(text)'::regprocedure), E'\r', '');
        a0 text := $a$IF who IS NULL OR NOT credentials.signature_office(office) THEN
        RAISE EXCEPTION 'SIGNATORY_SIGNATURE_OFFICE: a signature on the University''s documents is removed by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office)'$a$;
        b0 text := $b$IF who IS NULL OR NOT credentials.signature_office_for(office, credentials.signatory_key(p_name)) THEN
        -- V800: and the Postgraduate School, for the signatory its own offer letter names
        RAISE EXCEPTION 'SIGNATORY_SIGNATURE_OFFICE: a signature on the University''s documents is removed by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office); the Postgraduate School removes only the signature of the signatory its offer letter names'$b$;
        c int;
BEGIN
    c := (length(d) - length(replace(d, a0, ''))) / length(a0);
    IF position('credentials.signature_office_for(office, credentials.signatory_key(p_name))' in d) > 0 THEN NULL;   -- already made
    ELSIF c = 1 THEN EXECUTE replace(d, a0, b0);
    ELSE RAISE EXCEPTION 'V800: credentials.remove_signatory_signature is not as it was read (the office check: the anchor is there % times)', c; END IF;
END $v800_remove$;

COMMENT ON FUNCTION credentials.set_signatory_signature(text, bytea, uuid, text, bytea, uuid, integer, integer) IS
  'V759, V800: upload or replace the signature of the signatory a document template names (p_name, matched by credentials.signatory_key): the image as uploaded (bytes or file-store object) and its type, the JPEG on white the PDF prints (bytes or object) and its width and height in pixels (1 to 800); a replacement takes the next version — the offices that keep the document templates, and the Postgraduate School for the signatory its offer letter names (credentials.signature_office_for)';
COMMENT ON FUNCTION credentials.remove_signatory_signature(text) IS
  'V759, V800: remove the signature held for a signatory (matched by credentials.signatory_key): the row and its trail stay, the images are cleared and the version rises; documents naming the signatory then leave the space for a hand signature — the offices that keep the document templates, and the Postgraduate School for the signatory its offer letter names (credentials.signature_office_for)';

-- the same refusal, asked by the API before it stores an upload's files: a refused upload leaves nothing in the file store
CREATE OR REPLACE FUNCTION credentials.require_signature_office(p_name text) RETURNS void LANGUAGE plpgsql STABLE AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; office text := nullif(current_setting('moaum.actor_office', true), '');
BEGIN
    IF who IS NULL OR NOT credentials.signature_office_for(office, credentials.signatory_key(p_name)) THEN
        RAISE EXCEPTION 'SIGNATORY_SIGNATURE_OFFICE: a signature on the University''s documents is uploaded by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office); the Postgraduate School uploads only the signature of the signatory its offer letter names'
              USING ERRCODE = '42501';
    END IF;
END $$;
COMMENT ON FUNCTION credentials.require_signature_office(text) IS
  'V800: refuses (42501, SIGNATORY_SIGNATURE_OFFICE) as credentials.set_signatory_signature would when the acting office may not set the signature of p_name — asked before the upload''s images are stored, so a refused upload leaves nothing in the file store';

-- ── 4 · the version in force, as the letter reads it ───────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION credentials.pg_letter_template()
RETURNS SETOF credentials.document_template LANGUAGE sql STABLE ROWS 1 AS $$
    -- the newest version marked in force; the newest of all when none is marked (as Document settings reads a kind)
    SELECT t.* FROM credentials.document_template t WHERE t.kind = 'PG_ADMISSION_LETTER'
     ORDER BY t.active DESC, t.version DESC LIMIT 1
$$;
COMMENT ON FUNCTION credentials.pg_letter_template() IS
  'V800: the postgraduate offer letter''s template in force (PG_ADMISSION_LETTER): its title, session line, notes and signatory, as every postgraduate offer letter is drawn whenever it is opened';

-- what a letter of a kind prints above its signatory: the signature held for the name — except that one the Postgraduate School uploaded
-- prints on the School's own letter only. The School may upload for a name no other document names YET; should the Registry later
-- name that person on its own letter, that letter prints nothing above the name until the Registry uploads (or re-uploads) the
-- signature itself, and Document settings says why
CREATE OR REPLACE FUNCTION credentials.letter_signature_of(p_name text, p_kind text)
RETURNS SETOF credentials.signatory_signature LANGUAGE sql STABLE ROWS 1 AS $$
    SELECT s.* FROM credentials.signatory_signature_of(p_name) s
     WHERE p_kind = 'PG_ADMISSION_LETTER' OR NOT credentials.pg_letter_office(s.set_office)
$$;
COMMENT ON FUNCTION credentials.letter_signature_of(text, text) IS
  'V800: the signature a letter of kind p_kind prints above the signatory p_name (credentials.signatory_signature_of), except that one the Postgraduate School uploaded prints only on its offer letter (PG_ADMISSION_LETTER): another letter naming that person prints none until the Registry uploads it';

-- ── 5 · the signatory's name and title, as a new version of the template ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION credentials.set_pg_letter_signatory(p_name text, p_title text)
RETURNS credentials.document_template LANGUAGE plpgsql AS $$
DECLARE who uuid := nullif(current_setting('moaum.actor_id', true), '')::uuid; office text := nullif(current_setting('moaum.actor_office', true), '');
        v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        v_title text := btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g'));
        cur credentials.document_template; t credentials.document_template;
BEGIN
    IF who IS NULL OR NOT (credentials.pg_letter_office(office) OR credentials.signature_office(office)) THEN
        RAISE EXCEPTION 'PG_LETTER_SIGNATORY_OFFICE: the signatory of the postgraduate offer letter is set by the Postgraduate School, or by the offices that keep the document templates (the Registrar, the Deputy Registrar or the Academic Office)'
              USING ERRCODE = '42501';
    END IF;
    IF v_name = '' THEN
        RAISE EXCEPTION 'PG_LETTER_SIGNATORY_NAME: say who signs the postgraduate offer letter, by name' USING ERRCODE = '23514';
    END IF;
    IF v_title = '' THEN
        RAISE EXCEPTION 'PG_LETTER_SIGNATORY_TITLE: say the signatory''s title, as it is printed under the name (for example "Secretary, Postgraduate School")' USING ERRCODE = '23514';
    END IF;
    IF length(v_name) > 120 OR length(v_title) > 120 THEN
        RAISE EXCEPTION 'PG_LETTER_SIGNATORY_TOO_LONG: the name and the title are at most 120 characters each (the name is %, the title %)', length(v_name), length(v_title)
              USING ERRCODE = '23514';
    END IF;
    -- one new version at a time: the kind's versions locked, then the one in force read afresh
    PERFORM 1 FROM credentials.document_template x WHERE x.kind = 'PG_ADMISSION_LETTER' FOR UPDATE;
    SELECT * INTO cur FROM credentials.pg_letter_template();
    IF cur.id IS NULL THEN
        RAISE EXCEPTION 'PG_LETTER_TEMPLATE_MISSING: the postgraduate offer letter has no template; the migration V800 states its first version'
              USING ERRCODE = 'P0002';
    END IF;
    -- the same signatory and title change nothing (no new version, no trail)
    IF cur.active AND cur.signatory_name = v_name AND cur.signatory_title = v_title THEN
        RETURN cur;
    END IF;
    -- a School office may not put on its letter a NEW signatory another document names: that signature is the Registry's (V759). The
    -- signatory in force stays the School's to retitle, even one the Registry placed there that another document names too
    IF NOT credentials.signature_office(office)
       AND credentials.signatory_key(v_name) IS DISTINCT FROM credentials.signatory_key(cur.signatory_name)
       AND EXISTS (SELECT 1 FROM credentials.document_template x
                    WHERE x.kind <> 'PG_ADMISSION_LETTER' AND credentials.signatory_key(x.signatory_name) = credentials.signatory_key(v_name)) THEN
        RAISE EXCEPTION 'PG_LETTER_SIGNATORY_TAKEN: "%" signs another of the University''s documents; the Registry puts that signatory on the postgraduate offer letter', v_name
              USING ERRCODE = '23514';
    END IF;
    UPDATE credentials.document_template x SET active = false WHERE x.kind = 'PG_ADMISSION_LETTER' AND x.active;
    INSERT INTO credentials.document_template (kind, version, title, subtitle, signatory_name, signatory_title, second_name, second_title, footer, remarks)
    VALUES ('PG_ADMISSION_LETTER', (SELECT max(x.version) + 1 FROM credentials.document_template x WHERE x.kind = 'PG_ADMISSION_LETTER'),
            cur.title, cur.subtitle, v_name, v_title, cur.second_name, cur.second_title, cur.footer, cur.remarks)
    RETURNING * INTO t;
    PERFORM credentials.log(NULL, NULL, NULL, 'TEMPLATE_VERSION', NULL, 'PG_ADMISSION_LETTER v' || t.version, 'Signatory: ' || v_name || ', ' || v_title);
    RETURN t;
END $$;
COMMENT ON FUNCTION credentials.set_pg_letter_signatory(text, text) IS
  'V800: put in force a new version of the postgraduate offer letter''s template naming p_name (p_title printed under it), the wording carried over from the version in force; the same name and title return the version in force unchanged — the Postgraduate School (never a new signatory another document names; the signatory in force it may retitle) or the offices that keep the document templates';

COMMIT;
