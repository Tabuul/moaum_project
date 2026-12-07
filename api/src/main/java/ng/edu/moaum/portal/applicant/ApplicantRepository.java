package ng.edu.moaum.portal.applicant;

import ng.edu.moaum.portal.shared.FileObjects;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The applicant's rows (V021), read and written through the database's own functions. */
@Repository
class ApplicantRepository {

    private final FileObjects files;
    private final JdbcClient jdbc;

    ApplicantRepository(FileObjects files, JdbcClient jdbc) {
        this.jdbc = jdbc;
        this.files = files;
    }

    Map<String, Object> lookup(String session, String jambKey) {
        return jdbc.sql("SELECT * FROM admissions.applicant_lookup(:s, :k)").param("s", session).param("k", jambKey).query().singleRow();
    }

    UUID register(String session, String jambKey, String email, String phone, String hash) {
        return jdbc.sql("SELECT admissions.register_applicant(:s, :k, :e, :p, :h)")
                .param("s", session).param("k", jambKey).param("e", email).param("p", phone).param("h", hash)
                .query(UUID.class).single();
    }

    /** V687: mustChangePassword and tempExpiresAt — a temporary password from the University stands until the applicant chooses their own;
     *  V737: legacyNo — the old portal's application number of a preliminary applicant brought across (admissions.prelim_legacy_application) */
    record Account(UUID id, String session, UUID candidateId, String jambKey, String email, String phone, String passwordHash,
                   int failedAttempts, OffsetDateTime lockedUntil, UUID applicationId, String applicationNo, String surname, String otherNames,
                   boolean mustChangePassword, OffsetDateTime tempExpiresAt, String legacyNo) {
    }

    private static final String ACCOUNT = """
            SELECT a.id, a.session, a.candidate_id, a.jamb_key, a.email, a.phone, a.password_hash, a.failed_attempts, a.locked_until,
                   p.id AS application_id, p.application_no, c.surname, c.other_names, a.must_change_password, a.temp_expires_at,
                   (SELECT l.legacy_application_no FROM admissions.prelim_legacy_application l WHERE l.application_id = p.id) AS legacy_no
              FROM admissions.applicant_account a
              JOIN admissions.application p ON p.account_id = a.id
              JOIN admissions.candidate c ON c.id = a.candidate_id
            """;

    /** by application number, by email, or by JAMB number — whatever the applicant has to hand; V737: or, for a preliminary applicant
     *  brought from the old portal, the old portal's application number, however its letters and spaces are typed. This portal's own
     *  identifiers win: an old number that is also another account's number, JAMB number or email never opens the other account (the
     *  coalesce, because a NULL would sort first) */
    Optional<Account> byIdentifier(String identifier) {
        String id = identifier == null ? "" : identifier.trim();
        return jdbc.sql(ACCOUNT + """
                 WHERE lower(a.email) = lower(:id) OR a.jamb_key = upper(:id) OR p.application_no = upper(:id)
                    OR p.id = (SELECT l.application_id FROM admissions.prelim_legacy_application l WHERE upper(btrim(l.legacy_application_no)) = upper(btrim(:id)))
                 ORDER BY coalesce(lower(a.email) = lower(:id) OR a.jamb_key = upper(:id) OR p.application_no = upper(:id), false) DESC
                 LIMIT 1
                """).param("id", id).query(Account.class).optional();
    }

    Optional<Account> byId(UUID id) {
        return jdbc.sql(ACCOUNT + " WHERE a.id = :id").param("id", id).query(Account.class).optional();
    }

    void failed(UUID account, int attempts, OffsetDateTime lockedUntil) {
        jdbc.sql("UPDATE admissions.applicant_account SET failed_attempts = :n, locked_until = :until WHERE id = :id")
                .param("n", attempts).param("until", lockedUntil, Types.TIMESTAMP_WITH_TIMEZONE).param("id", account).update();
    }

    void signedIn(UUID account) {
        jdbc.sql("UPDATE admissions.applicant_account SET failed_attempts = 0, locked_until = NULL, last_signed_in_at = now() WHERE id = :id")
                .param("id", account).update();
    }

    void event(String identifier, UUID account, String outcome, String ip) {
        jdbc.sql("INSERT INTO admissions.applicant_event (account_id, identifier, outcome, ip) VALUES (:a, :i, :o, :ip)")
                .param("a", account, Types.OTHER).param("i", identifier == null ? "" : identifier).param("o", outcome).param("ip", ip, Types.VARCHAR).update();
    }

    void openSession(byte[] id, UUID account, Instant absoluteEnd) {
        jdbc.sql("INSERT INTO platform.session (id, person_id, active_office, absolute_end) VALUES (:id, :p, 'applicant', :end)")
                .param("id", id).param("p", account).param("end", absoluteEnd.atOffset(java.time.ZoneOffset.UTC)).update();
    }

    void endSession(byte[] id, UUID account) {
        jdbc.sql("UPDATE platform.session SET ended_at = now(), ended_reason = 'signed out' WHERE id = :id AND person_id = :p AND ended_at IS NULL")
                .param("id", id).param("p", account).update();
    }

    /* ── the application ── */

    Optional<Map<String, Object>> application(UUID applicationId) {
        return jdbc.sql("""
                SELECT a.*, admissions.application_stage(a.id) AS stage,
                       c.surname, c.other_names, c.programme, c.entry_mode, c.entry_level, c.offer_state, c.jamb_reg_no,
                       r.sex, r.state_of_origin, r.lga, r.aggregate AS utme, b.list_kind,
                       (SELECT p.code FROM ref.programme p WHERE p.name = c.programme ORDER BY p.archived, p.code LIMIT 1) AS programme_code,
                       -- an index course (22 Oct 2026): a programme the Academic Office states sits the Post-UTME examination this session
                       coalesce(admissions.screened_by_exam(a.session,
                           (SELECT p.code FROM ref.programme p WHERE p.name = c.programme ORDER BY p.archived, p.code LIMIT 1)), false) AS index_programme,
                       (SELECT f.name FROM ref.programme p JOIN ref.faculty f ON f.code = p.faculty_code WHERE p.name = c.programme ORDER BY p.archived, p.code LIMIT 1) AS faculty_name,
                       (SELECT d.payload ->> 'dob' FROM admissions.attachment d WHERE d.candidate_id = c.id AND d.kind = 'DATE_OF_BIRTH' ORDER BY d.arrived_at DESC LIMIT 1) AS dob,
                       (SELECT platform.read_date(d.payload ->> 'dob')::text FROM admissions.attachment d WHERE d.candidate_id = c.id AND d.kind = 'DATE_OF_BIRTH' ORDER BY d.arrived_at DESC LIMIT 1) AS dob_iso,   -- V721: read day first
                       acc.email, acc.phone,
                       s.admission_no, s.matric_no, s.programme_code AS student_programme, s.id AS student_id,
                       sb.label AS batch_label, sb.held_on, sb.starts_at, sb.ends_at, sb.venue, sb.state AS batch_state,
                       cc.name AS centre_name, cc.location AS centre_location, cc.address AS centre_address, cr.name AS room_name,
                       px.name AS exam_name, px.checkin_minutes, px.instructions AS exam_instructions, px.venue_instructions, px.contact AS exam_contact,
                       a.putme_token, sa.attendance, sa.exam_status, sa.checked_in_at, w.label AS workstation
                  FROM admissions.application a
                  JOIN admissions.applicant_account acc ON acc.id = a.account_id
                  JOIN admissions.candidate c ON c.id = a.candidate_id
                  LEFT JOIN admissions.caps_row r ON r.id = c.admitted_from
                  LEFT JOIN admissions.caps_batch b ON b.id = r.batch_id
                  LEFT JOIN people.student s ON s.candidate_id = c.id
                  LEFT JOIN admissions.screening_batch sb ON sb.id = a.screening_batch_id
                  LEFT JOIN admissions.cbt_centre cc ON cc.id = sb.centre_id
                  LEFT JOIN admissions.cbt_room cr ON cr.id = sb.room_id
                  LEFT JOIN admissions.putme_exam px ON px.id = sb.exam_id
                  LEFT JOIN admissions.screening_assignment sa ON sa.application_id = a.id AND sa.state = 'ACTIVE'
                  LEFT JOIN admissions.cbt_workstation w ON w.id = sa.workstation_id
                 WHERE a.id = :id
                """).param("id", applicationId).query().listOfRows().stream().findFirst();
    }

    /** the admission checking fee is still owed before the status can be read (V271, V295: whatever the decision) */
    boolean checkingDue(UUID applicationId) {
        return jdbc.sql("SELECT admissions.checking_due(:a)").param("a", applicationId).query(Boolean.class).single();
    }

    /** Admission Status Checking for the application (V295): the application, the Director of ICT's window, the fee, whether it
     *  is paid, what may be paid and checked, whether the decision may be read, and the checks so far — camelCased for the screens */
    static final String STATUS_CHECKING = """
            SELECT application_valid AS "applicationValid", window_state AS "windowState", window_open AS "windowOpen",
                   opens_at AS "opensAt", closes_at AS "closesAt", fee, fee_required AS "feeRequired", paid, paid_at AS "paidAt",
                   paid_reference AS "paidReference", open_reference AS "openReference", open_reference_expires AS "openReferenceExpires",
                   past, may_pay AS "mayPay", may_check AS "mayCheck", decision_visible AS "decisionVisible", reason,
                   checks, last_checked_at AS "lastCheckedAt", last_result AS "lastResult"
              FROM admissions.status_checking(:a)
            """;

    Map<String, Object> statusChecking(UUID applicationId) {
        return jdbc.sql(STATUS_CHECKING).param("a", applicationId).query().listOfRows().stream().findFirst().orElse(Map.of());
    }

    /** the online screening form is open for the applicant to edit: DRAFT, or RETURNED for correction (V269) */
    boolean screeningOpen(UUID applicationId) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM admissions.screening_form f WHERE f.application_id = :a AND f.state IN ('PENDING', 'IN_REVIEW', 'CORRECTION_REQUIRED'))")
                .param("a", applicationId).query(Boolean.class).single();
    }

    List<Map<String, Object>> sittings(String session, String jambKey) {
        return jdbc.sql("""
                SELECT st.id, st.exam_body, st.exam_type_raw, st.exam_year, st.exam_number,
                       (SELECT json_agg(json_build_object('subject', g.subject, 'grade', g.grade) ORDER BY g.subject)::text
                          FROM admissions.olevel_grade g WHERE g.sitting_id = st.id) AS subjects
                  FROM admissions.olevel_sitting st WHERE st.session = :s AND st.jamb_key = :k
                 ORDER BY st.exam_year NULLS LAST, st.ord
                """).param("s", session).param("k", jambKey).query().listOfRows();
    }

    List<Map<String, Object>> feeReferences(UUID applicationId) {
        // aliased to camelCase: the applicant screens read the API response as-is (no snake→camel
        // mapping), so expiresAt/confirmedAt must arrive named as the FeeReference type has them —
        // otherwise a just-generated reference is never shown (its expiresAt reads as undefined).
        return jdbc.sql("""
                SELECT id, kind, reference, amount,
                       generated_at AS "generatedAt", expires_at AS "expiresAt", confirmed_at AS "confirmedAt", channel, receipt_no AS "receiptNo"
                  FROM admissions.fee_reference WHERE application_id = :id ORDER BY generated_at DESC
                """).param("id", applicationId).query().listOfRows();
    }

    List<Map<String, Object>> documents(UUID applicationId) {
        return jdbc.sql("""
                SELECT id, kind, filename, content_type AS "contentType", bytes,
                       uploaded_at AS "uploadedAt", status, reviewed_at AS "reviewedAt", review_note AS "reviewNote"
                  FROM admissions.application_document WHERE application_id = :id AND superseded_at IS NULL ORDER BY kind
                """).param("id", applicationId).query().listOfRows();
    }

    /** JAMB's downloaded passport (V007) as a data URL, matched on the registration number — shown to the
     *  applicant when they have not uploaded one of their own. Small photographs only; null otherwise. */
    Optional<String> jambPassport(String session, String jambKey) {
        return jdbc.sql("""
                SELECT payload ->> 'dataUrl' AS u, object_id FROM admissions.attachment
                 WHERE session = :s AND jamb_key = :k AND kind = 'PASSPORT' AND (jsonb_exists(payload, 'dataUrl') OR object_id IS NOT NULL)
                 ORDER BY arrived_at DESC LIMIT 1
                """).param("s", session).param("k", jambKey).query().listOfRows().stream().findFirst()
                .map(r -> files.dataUrl((String) r.get("u"), (UUID) r.get("object_id")));
    }

    List<Map<String, Object>> clearance(UUID applicationId) {
        return jdbc.sql("SELECT item, state, note, decided_at AS \"decidedAt\" FROM admissions.clearance_document WHERE application_id = :id")
                .param("id", applicationId).query().listOfRows();
    }

    /** V401: the Bursary's rule for a session whose applicant fees are not stated — CARRY or REFUSE */
    String applicantFeePolicy() {
        return jdbc.sql("SELECT admissions.applicant_fee_policy()").query(String.class).single();
    }

    Map<String, Object> fees(String session) {
        return jdbc.sql("SELECT * FROM admissions.applicant_fee_rule(:s)").param("s", session).query().singleRow();
    }

    Optional<Map<String, Object>> screeningResult(UUID applicationId) {
        return jdbc.sql("SELECT * FROM admissions.screening_result(:id)").param("id", applicationId).query().listOfRows().stream().findFirst();
    }

    void nextOfKin(UUID applicationId, String text) {
        jdbc.sql("UPDATE admissions.application SET next_of_kin = :t WHERE id = :id AND submitted_at IS NULL")
                .param("t", text).param("id", applicationId).update();
    }

    String newFeeReference(UUID applicationId, String kind) {
        return jdbc.sql("SELECT admissions.new_fee_reference(:id, :k)").param("id", applicationId).param("k", kind).query(String.class).single();
    }

    UUID storeDocument(UUID applicationId, String kind, String filename, String contentType, byte[] content) {
        UUID id = UUID.randomUUID();
        jdbc.sql("UPDATE admissions.application_document SET superseded_at = now() WHERE application_id = :a AND kind = :k AND superseded_at IS NULL")
                .param("a", applicationId).param("k", kind).update();
        jdbc.sql("""
                INSERT INTO admissions.application_document (id, application_id, kind, filename, content_type, bytes)
                VALUES (:id, :a, :k, :f, :t, :b)
                """).param("id", id).param("a", applicationId).param("k", kind).param("f", filename).param("t", contentType).param("b", content.length).update();
        UUID oid = files.store("admissions.application_document", id, filename, contentType, content);
        jdbc.sql("INSERT INTO admissions.application_document_blob (document_id, content, object_id) VALUES (:id, :c, :o)")
                .param("id", id).param("c", oid == null ? content : null, Types.BINARY).param("o", oid, Types.OTHER).update();
        return id;
    }

    Optional<DocumentContent> documentContent(UUID documentId, UUID applicationId) {
        return jdbc.sql("""
                SELECT d.filename, d.content_type, b.content, b.object_id
                  FROM admissions.application_document d JOIN admissions.application_document_blob b ON b.document_id = d.id
                 WHERE d.id = :id AND (:a::uuid IS NULL OR d.application_id = :a)
                """).param("id", documentId).param("a", applicationId, Types.OTHER).query().listOfRows().stream().findFirst()
                .map(r -> new DocumentContent((String) r.get("filename"), (String) r.get("content_type"), files.resolve((byte[]) r.get("content"), (UUID) r.get("object_id"))));
    }

    String submit(UUID applicationId, String ip) {
        String out = jdbc.sql("SELECT admissions.submit_application(:id, :ip)").param("id", applicationId).param("ip", ip, Types.VARCHAR).query(String.class).single();
        // the eligibility engine (V266) reads the submitted application at once: the applied programme, and the alternatives when it is refused —
        // V806: but not for an application whose decision the University has already released (an applicant admitted before the form was
        // submitted): its engine notice, "does not meet the current admission requirements", is for an application still to be decided
        boolean decided = jdbc.sql("SELECT decision_released_at IS NOT NULL FROM admissions.application WHERE id = :id").param("id", applicationId).query(Boolean.class).single();
        if (!decided) {
            jdbc.sql("SELECT admissions.evaluate_application(:id, 'SUBMISSION', NULL)").param("id", applicationId).query(UUID.class).single();
        }
        return out;
    }

    String undertaking(UUID applicationId) {
        return jdbc.sql("SELECT admissions.sign_undertaking(:id)").param("id", applicationId).query(String.class).single();
    }

    String decline(UUID applicationId) {
        return jdbc.sql("SELECT admissions.decline_offer(:id)").param("id", applicationId).query(String.class).single();
    }

    /* ── the notices sent about this application (V025) ── */

    List<Map<String, Object>> notices(UUID applicationId) {
        return jdbc.sql("""
                SELECT id, channel, recipient, subject, body, created_at, state, sent_at
                  FROM platform.notice WHERE about_kind = 'application' AND about_id = :id ORDER BY created_at DESC LIMIT 30
                """).param("id", applicationId).query().listOfRows();
    }

    void queueNotice(String channel, String recipient, String subject, String body, UUID applicationId) {
        jdbc.sql("SELECT platform.queue_notice(:c, :r, :s, :b, 'application', :a)")
                .param("c", channel).param("r", recipient).param("s", subject).param("b", body).param("a", applicationId).query().singleRow();
    }

    /* ── the password reset (V025) — V714: on iam.password_reset (APPLICANT), the one table of every reset link the sign-in page's reset
          knows, as the general "Forgot password" (V058) and the Applicant Password Reset desk's link write; admissions.password_reset
          is no longer written ── */

    /** V359: the reset links asked for on one account in the last hour — by the applicant at either door, or by the desk */
    long recentResets(UUID account) {
        return jdbc.sql("SELECT count(*) FROM iam.password_reset WHERE subject_kind = 'APPLICANT' AND subject_id = :a AND created_at > now() - interval '1 hour'")
                .param("a", account).query(Long.class).single();
    }

    void newReset(UUID account, String tokenHash, Instant expires) {
        jdbc.sql("INSERT INTO iam.password_reset (subject_kind, subject_id, token_hash, expires_at) VALUES ('APPLICANT', :a, :h, :e)")
                .param("a", account).param("h", tokenHash).param("e", expires.atOffset(java.time.ZoneOffset.UTC)).update();
    }

    record Reset(UUID id, UUID accountId, OffsetDateTime expiresAt, OffsetDateTime usedAt) {
    }

    Optional<Reset> resetByHash(String tokenHash) {
        return jdbc.sql("SELECT id, subject_id AS account_id, expires_at, used_at FROM iam.password_reset WHERE token_hash = :h AND subject_kind = 'APPLICANT' ORDER BY created_at DESC LIMIT 1")
                .param("h", tokenHash).query(Reset.class).optional();
    }

    void useReset(UUID id) {
        jdbc.sql("UPDATE iam.password_reset SET used_at = now() WHERE id = :id").param("id", id).update();
    }

    /** V687: the applicant's own change — the password set (the change no longer required, the account unlocked), every other open
     *  session ended, the one making the change kept */
    void changeOwnPassword(UUID account, String hash, byte[] keepSession) {
        jdbc.sql("SELECT admissions.applicant_password_set(:id, :h)").param("h", hash).param("id", account).query().singleRow();
        if (keepSession == null) {
            jdbc.sql("UPDATE platform.session SET ended_at = now(), ended_reason = 'password changed' WHERE person_id = :id AND ended_at IS NULL")
                    .param("id", account).update();
        } else {
            jdbc.sql("UPDATE platform.session SET ended_at = now(), ended_reason = 'password changed' WHERE person_id = :id AND ended_at IS NULL AND id <> :sid")
                    .param("id", account).param("sid", keepSession).update();
        }
    }

    void setPassword(UUID account, String hash) {
        // V687: the applicant's own password — a temporary one spent, the change no longer required, the account unlocked
        jdbc.sql("SELECT admissions.applicant_password_set(:id, :h)").param("h", hash).param("id", account).query().singleRow();
        jdbc.sql("UPDATE platform.session SET ended_at = now(), ended_reason = 'password reset' WHERE person_id = :id AND ended_at IS NULL")
                .param("id", account).update();
    }

    /* ── V379: the CCE applicant ── */

    /** the CCE list's answer for a JAMB number and date of birth: nomatch, found, registered or closed, with the list's session */
    Map<String, Object> cceLookup(String jamb, java.time.LocalDate dob) {
        return jdbc.sql("SELECT * FROM admissions.cce_lookup(:j, :d)").param("j", jamb).param("d", dob).query().singleRow();
    }

    UUID cceRegister(String jamb, java.time.LocalDate dob, String email, String phone, String hash) {
        return jdbc.sql("SELECT admissions.cce_register(:j, :d, :e, :p, :h)").param("j", jamb).param("d", dob).param("e", email).param("p", phone)
                .param("h", hash).query(UUID.class).single();
    }

    /** V446: the review state of a Preliminary Science application, or empty for any other application */
    Optional<String> prelimState(UUID applicationId) {
        return jdbc.sql("SELECT state FROM admissions.prelim_review WHERE application_id = :a").param("a", applicationId).query(String.class).optional();
    }

    boolean prelimFeeSettled(UUID applicationId) {
        return Boolean.TRUE.equals(jdbc.sql("SELECT admissions.prelim_fee_settled(:a)").param("a", applicationId).query(Boolean.class).single());
    }

    /** the document kinds the application's programme asks for (the second sitting's only with two sittings) */
    List<String> prelimDocumentKinds(UUID applicationId) {
        return jdbc.sql("""
                SELECT d.kind FROM admissions.prelim_document d JOIN admissions.prelim_review r ON r.route = d.route
                 WHERE r.application_id = :a ORDER BY d.ord
                """).param("a", applicationId).query(String.class).list();
    }

    String prelimSubmit(UUID applicationId, String ip) {
        return jdbc.sql("SELECT admissions.prelim_submit(:a, :ip)").param("a", applicationId).param("ip", ip).query(String.class).single();
    }

    /** V701: the fees the Bursary stated for a preliminary or proficiency route */
    Map<String, Object> prelimFees(String session, String route) {
        return jdbc.sql("SELECT * FROM admissions.route_fee_rule(:s, :r)").param("s", session).param("r", route).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** V701: the route of a preliminary or proficiency application */
    Optional<String> prelimRoute(UUID applicationId) {
        return jdbc.sql("SELECT route FROM admissions.prelim_review WHERE application_id = :a").param("a", applicationId).query(String.class).optional();
    }

    /** the Centre's review state of a CCE application, or empty for any other application */
    Optional<String> cceState(UUID applicationId) {
        return jdbc.sql("SELECT state FROM admissions.cce_review WHERE application_id = :a").param("a", applicationId).query(String.class).optional();
    }

    Map<String, Object> cceListed(UUID applicationId) {
        return jdbc.sql("""
                SELECT l.session, l.jamb_reg_no, l.surname, l.first_name, l.middle_name, l.date_of_birth, l.sex, l.programme_code, p.name AS programme,
                       d.name AS department, f.name AS faculty, t.duration_years, t.study_mode, t.active AS programme_admitting,
                       (SELECT u.name FROM ref.unit u WHERE u.code = t.centre_unit) AS centre,
                       r.state, r.programme_confirmed_at, r.submitted_at, r.request_note, r.requested_at, r.published_at, r.decision_note
                  FROM admissions.application a JOIN admissions.candidate c ON c.id = a.candidate_id
                  JOIN admissions.cce_candidate l ON l.id = c.cce_candidate_id
                  JOIN admissions.cce_review r ON r.application_id = a.id
                  JOIN ref.programme p ON p.code = l.programme_code
                  LEFT JOIN ref.department d ON d.code = p.dept_code LEFT JOIN ref.faculty f ON f.code = p.faculty_code
                  CROSS JOIN LATERAL ref.programme_route_terms(l.programme_code, 'CCE') t
                 WHERE a.id = :a
                """).param("a", applicationId).query().singleRow();
    }

    List<Map<String, Object>> cceFields(UUID applicationId) {
        return jdbc.sql("""
                SELECT f.field, f.required, b.label, x.value FROM admissions.cce_form_fields() WITH ORDINALITY f(field, required, ord)
                  LEFT JOIN ref.biodata_field b ON b.field = f.field
                  LEFT JOIN admissions.screening_answer x ON x.application_id = :a AND x.field = f.field
                 ORDER BY f.ord
                """).param("a", applicationId).query().listOfRows();
    }

    List<Map<String, Object>> cceOlevel(UUID applicationId) {
        return jdbc.sql("""
                SELECT sitting, exam_body, exam_number, exam_year, subject, grade FROM admissions.screening_olevel
                 WHERE application_id = :a AND active ORDER BY sitting, ord
                """).param("a", applicationId).query().listOfRows();
    }

    List<Map<String, Object>> cceProblems(UUID applicationId) {
        return jdbc.sql("SELECT step, field, message FROM admissions.cce_application_problems(:a)").param("a", applicationId).query().listOfRows();
    }

    List<Map<String, Object>> cceEvents(UUID applicationId) {
        return jdbc.sql("""
                SELECT at, action, to_state, CASE WHEN action IN ('REQUEST_DOCUMENTS', 'REQUIRE_VERIFICATION', 'DOCUMENT_REJECTED', 'SUBMITTED', 'PROVIDED', 'REGISTERED') THEN note END AS note
                  FROM admissions.cce_review_event WHERE application_id = :a ORDER BY at
                """).param("a", applicationId).query().listOfRows();
    }

    /** V404: the CCE application fee is paid and confirmed, or nothing is charged: the form and the documents are open */
    boolean cceFeeSettled(UUID applicationId) {
        return Boolean.TRUE.equals(jdbc.sql("SELECT admissions.cce_fee_settled(:a)").param("a", applicationId).query(Boolean.class).single());
    }

    /** V413: what the CCE applicant still has to do, in order (admissions.cce_outstanding) */
    List<Map<String, Object>> cceOutstanding(UUID applicationId) {
        return jdbc.sql("SELECT item, label, detail, amount, href FROM admissions.cce_outstanding(:a)").param("a", applicationId).query().listOfRows();
    }

    Map<String, Object> cceFees(String session) {
        return jdbc.sql("SELECT * FROM admissions.route_fee_rule(:s, 'CCE')").param("s", session).query().listOfRows().stream().findFirst().orElse(null);
    }

    void cceBiodata(UUID applicationId, String fieldsJson) {
        jdbc.sql("SELECT admissions.cce_save_biodata(:a, :f::jsonb)").param("a", applicationId).param("f", fieldsJson).query(Integer.class).single();
    }

    void cceOlevelSave(UUID applicationId, String sittingsJson) {
        jdbc.sql("SELECT admissions.cce_save_olevel(:a, :s::jsonb)").param("a", applicationId).param("s", sittingsJson).query(Integer.class).single();
    }

    void cceConfirmProgramme(UUID applicationId) {
        jdbc.sql("SELECT admissions.cce_confirm_programme(:a)").param("a", applicationId).query().singleRow();
    }

    String cceSubmit(UUID applicationId, String ip) {
        return jdbc.sql("SELECT admissions.cce_submit(:a, :ip)").param("a", applicationId).param("ip", ip).query(String.class).single();
    }
}
