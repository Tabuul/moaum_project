package ng.edu.moaum.portal.verify;

import ng.edu.moaum.portal.shared.CheckCodes;
import ng.edu.moaum.portal.shared.ClientAddress;
import ng.edu.moaum.portal.shared.FileObjects;
import ng.edu.moaum.portal.shared.Throttle;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Public receipt verification. A receipt's QR opens the verification page, which
 * asks this endpoint for the authoritative Bursary record. The record is the
 * truth; the printed receipt is only a view of it, so an altered or cloned
 * receipt is exposed when the payer, amount or date shown here does not match
 * the paper. Unauthenticated (see SecurityConfig): it returns only a confirmed
 * receipt, and only when the check code on the QR matches (V360: signed by the API) — so the
 * references cannot simply be enumerated to harvest names and amounts.
 */
@RestController
@RequestMapping("/api/v1/verify")
class VerifyController {

    private final FileObjects files;
    private final JdbcClient jdbc;
    private final Throttle throttle;
    private final CheckCodes codes;

    VerifyController(FileObjects files, JdbcClient jdbc, Throttle throttle, CheckCodes codes) {
        this.jdbc = jdbc;
        this.files = files;
        this.throttle = throttle;
        this.codes = codes;
    }

    /** V360: when the signed codes began — a document's old code is honoured only for a record that existed before it */
    private static final String CUT = "(SELECT cut_over_at FROM platform.check_code_cutover)";

    /** V360: a document printed before the signed codes, answered without the person's details: it is genuine, and the
     *  student prints it again for the full record — the old code could be made by anyone, so it names no one */
    private static Map<String, Object> limited(String document, Object number, String session, Integer semester) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("genuine", true);
        out.put("legacy", true);
        out.put("limited", true);
        out.put("document", document);
        out.put("number", number);
        if (session != null) out.put("session", session);
        if (semester != null) out.put("semester", semester);
        return out;
    }

    /** V359: every check answered here counts against the connection when it does not match — a page that checks the
     *  document in hand answers a handful, not a run of guessed references or codes; past the limit it is refused */
    private Map<String, Object> checked(HttpServletRequest request, java.util.function.Supplier<Map<String, Object>> answer) {
        String source = ClientAddress.of(request);
        throttle.refuse(Throttle.Door.VERIFY, source);
        Map<String, Object> out = answer.get();
        if (!Boolean.TRUE.equals(out.get("genuine"))) throttle.count(Throttle.Door.VERIFY, source);
        return out;
    }

    @GetMapping("/receipt/{reference}")
    @Transactional(readOnly = true)
    Map<String, Object> receipt(@PathVariable String reference, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> receiptAnswer(reference, c));
    }

    private Map<String, Object> receiptAnswer(String reference, String c) {
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT pr.reference, pr.receipt_no, pr.amount, pr.purpose, pr.session, pr.channel, pr.confirmed_at,
                       finance.payment_term(pr.id) AS term, pr.confirmed_at < (SELECT cut_over_at FROM platform.check_code_cutover) AS before_cutover,
                       (SELECT a.state FROM finance.payment_archive a WHERE a.payment_id = pr.id AND a.state <> 'RECONCILED' ORDER BY a.archived_at DESC LIMIT 1) AS archived_state,
                       trim(upper(s.surname) || ', ' || s.other_names) AS name, s.matric_no, pg.name AS programme,
                       people.receipt_level(pr.student_id, pr.session) AS level,   -- V672: the level the receipt itself prints
                       coalesce(
                         (SELECT 'data:' || coalesce(nullif(btrim(d.content_type), ''), 'image/jpeg') || ';base64,' || encode(b.content, 'base64')
                            FROM admissions.application_document d
                            JOIN admissions.application ap ON ap.id = d.application_id
                            JOIN admissions.application_document_blob b ON b.document_id = d.id
                           WHERE ap.candidate_id = s.candidate_id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL
                           ORDER BY d.id LIMIT 1),
                         (SELECT at.payload->>'dataUrl' FROM admissions.attachment at
                           WHERE at.kind = 'PASSPORT' AND jsonb_exists(at.payload, 'dataUrl')
                             AND (at.candidate_id = s.candidate_id
                                  OR (s.jamb_reg_no IS NOT NULL AND at.jamb_key = upper(btrim(s.jamb_reg_no))))
                           LIMIT 1)) AS passport,
                       (SELECT b.object_id FROM admissions.application_document d
                          JOIN admissions.application ap ON ap.id = d.application_id
                          JOIN admissions.application_document_blob b ON b.document_id = d.id
                         WHERE ap.candidate_id = s.candidate_id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL
                         ORDER BY d.id LIMIT 1) AS passport_object,
                       (SELECT at.object_id FROM admissions.attachment at
                         WHERE at.kind = 'PASSPORT' AND at.object_id IS NOT NULL
                           AND (at.candidate_id = s.candidate_id
                                OR (s.jamb_reg_no IS NOT NULL AND at.jamb_key = upper(btrim(s.jamb_reg_no))))
                         LIMIT 1) AS jamb_object
                  FROM finance.payment_reference pr
                  JOIN people.student s ON s.id = pr.student_id
                  LEFT JOIN ref.programme pg ON pg.code = s.programme_code
                 WHERE (upper(pr.reference) = upper(:ref) OR upper(coalesce(pr.receipt_no, '')) = upper(:ref))
                   AND pr.confirmed_at IS NOT NULL
                 LIMIT 1
                """).param("ref", reference).query().listOfRows();

        if (rows.isEmpty()) return applicantReceiptAnswer(reference, c);
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> row = rows.get(0);
        /* V360: the signed code; or the old one, on a payment confirmed before the change — the old receipt code needs the
           receipt number, printed only on the receipt itself, so its full answer stands */
        String ref = String.valueOf(row.get("reference"));
        String receiptNo = row.get("receipt_no") == null ? null : String.valueOf(row.get("receipt_no"));
        boolean keyed = codes.signed(c, CheckCodes.Kind.RECEIPT, ref, receiptNo);
        boolean legacy = !keyed && Boolean.TRUE.equals(row.get("before_cutover")) && CheckCodes.legacy(c, CheckCodes.Kind.RECEIPT, ref, receiptNo);
        if (!keyed && !legacy) { out.put("genuine", false); return out; }

        out.put("genuine", true);
        if (legacy) out.put("legacy", true);
        out.put("name", row.get("name"));
        out.put("matricNo", row.get("matric_no"));
        out.put("programme", row.get("programme"));
        out.put("level", row.get("level"));
        out.put("amount", row.get("amount"));
        out.put("purpose", row.get("purpose"));
        out.put("session", row.get("session"));
        out.put("term", row.get("term"));
        out.put("channel", row.get("channel"));
        out.put("confirmedOn", row.get("confirmed_at"));
        out.put("receiptNo", row.get("receipt_no"));
        // V670: a payment archived for review is a genuine record, but not counted until the Bursary verifies it
        if (row.get("archived_state") != null) {
            out.put("archived", true);
            out.put("archivedState", row.get("archived_state"));
        }
        out.put("passport", files.dataUrl((String) row.get("passport"),
                (UUID) (row.get("passport_object") != null ? row.get("passport_object") : row.get("jamb_object"))));
        return out;
    }

    /** the receipt of an applicant's fee — the Post-UTME (or CCE) application fee, the admission checking fee, the acceptance
     *  fee, or a postgraduate applicant's: the same page answers it, found by its reference (or an undergraduate receipt number),
     *  by the code signed over the reference — there was never an older code to honour */
    private Map<String, Object> applicantReceiptAnswer(String reference, String c) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT fr.reference, fr.receipt_no, fr.kind, fr.amount, fr.channel, fr.confirmed_at, a.session, a.application_no,
                       trim(upper(c.surname) || ', ' || c.other_names) AS name, c.programme,
                       -- V701: a preliminary or proficiency applicant's receipt names its programme, not the entry mode two programmes share
                       CASE WHEN c.entry_mode IN ('PRELIMINARY', 'PROFICIENCY')
                            THEN coalesce((SELECT pr.route FROM admissions.prelim_review pr WHERE pr.application_id = a.id), c.entry_mode)
                            ELSE c.entry_mode END AS entry_mode,
                       coalesce(
                         (SELECT 'data:' || coalesce(nullif(btrim(d.content_type), ''), 'image/jpeg') || ';base64,' || encode(b.content, 'base64')
                            FROM admissions.application_document d JOIN admissions.application_document_blob b ON b.document_id = d.id
                           WHERE d.application_id = a.id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL ORDER BY d.id LIMIT 1),
                         (SELECT at.payload->>'dataUrl' FROM admissions.attachment at
                           WHERE at.kind = 'PASSPORT' AND jsonb_exists(at.payload, 'dataUrl')
                             AND (at.candidate_id = c.id OR (c.jamb_reg_no IS NOT NULL AND at.jamb_key = upper(btrim(c.jamb_reg_no))))
                           LIMIT 1)) AS passport,
                       coalesce(
                         (SELECT b.object_id FROM admissions.application_document d JOIN admissions.application_document_blob b ON b.document_id = d.id
                           WHERE d.application_id = a.id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL ORDER BY d.id LIMIT 1),
                         (SELECT at.object_id FROM admissions.attachment at
                           WHERE at.kind = 'PASSPORT' AND at.object_id IS NOT NULL
                             AND (at.candidate_id = c.id OR (c.jamb_reg_no IS NOT NULL AND at.jamb_key = upper(btrim(c.jamb_reg_no))))
                           LIMIT 1)) AS passport_object
                  FROM admissions.fee_reference fr
                  JOIN admissions.application a ON a.id = fr.application_id
                  JOIN admissions.candidate c ON c.id = a.candidate_id
                 WHERE (upper(fr.reference) = upper(:ref) OR upper(coalesce(fr.receipt_no, '')) = upper(:ref)) AND fr.confirmed_at IS NOT NULL
                 ORDER BY upper(fr.reference) = upper(:ref) DESC
                 LIMIT 1
                """).param("ref", reference).query().listOfRows();
        if (rows.isEmpty()) {
            // a postgraduate applicant's fee: its own references, no receipt number, the passport among the application's documents
            rows = jdbc.sql("""
                    SELECT fr.reference, NULL::text AS receipt_no, fr.kind, fr.amount, fr.channel, fr.confirmed_at, a.session, a.application_no,
                           trim(upper(p.surname) || ', ' || p.other_names) AS name, g.name || coalesce(' (' || g.pg_award || ')', '') AS programme,
                           'POSTGRADUATE' AS entry_mode,
                           (SELECT 'data:' || coalesce(nullif(btrim(d.content_type), ''), 'image/jpeg') || ';base64,' || encode(d.bytes, 'base64')
                              FROM admissions.pg_document d WHERE d.application_id = a.id AND d.kind = 'PASSPORT' AND d.bytes IS NOT NULL
                             ORDER BY d.uploaded_at DESC LIMIT 1) AS passport,
                           (SELECT d.object_id FROM admissions.pg_document d WHERE d.application_id = a.id AND d.kind = 'PASSPORT' AND d.object_id IS NOT NULL
                             ORDER BY d.uploaded_at DESC LIMIT 1) AS passport_object
                      FROM admissions.pg_fee_reference fr
                      JOIN admissions.pg_application a ON a.id = fr.application_id
                      JOIN admissions.pg_applicant p ON p.id = a.applicant_id
                      JOIN ref.programme g ON g.code = a.programme_code
                     WHERE upper(fr.reference) = upper(:ref) AND fr.confirmed_at IS NOT NULL
                     LIMIT 1
                    """).param("ref", reference).query().listOfRows();
        }
        if (rows.isEmpty()) {
            // V766: an inter-university transfer applicant's fee: its own references, a receipt in the University's series, no passport;
            // named by its own kind (IUT_APPLICATION), as its receipt is — a Post-UTME transfer applicant's APPLICATION fee is another
            rows = jdbc.sql("""
                    SELECT f.reference, f.receipt_no, 'IUT_APPLICATION' AS kind, f.amount, f.channel, f.confirmed_at, a.session, a.application_no,
                           trim(upper(a.surname) || ', ' || a.other_names) AS name, p.name AS programme, 'TRANSFER' AS entry_mode,
                           NULL::text AS passport, NULL::uuid AS passport_object
                      FROM admissions.iut_fee_reference f
                      JOIN admissions.iut_application a ON a.id = f.application_id
                      LEFT JOIN ref.programme p ON p.code = a.programme_code
                     WHERE (f.reference = upper(btrim(:ref)) OR upper(coalesce(f.receipt_no, '')) = upper(btrim(:ref))) AND f.confirmed_at IS NOT NULL
                     ORDER BY f.reference = upper(btrim(:ref)) DESC
                     LIMIT 1
                    """).param("ref", reference).query().listOfRows();
        }
        if (rows.isEmpty() || !codes.signed(c, CheckCodes.Kind.APPLICANT_RECEIPT, String.valueOf(rows.get(0).get("reference")))) {
            out.put("genuine", false);
            return out;
        }
        Map<String, Object> row = rows.get(0);
        out.put("genuine", true);
        out.put("holder", "APPLICANT");
        out.put("reference", row.get("reference"));
        out.put("name", row.get("name"));
        out.put("applicationNo", row.get("application_no"));
        out.put("programme", row.get("programme"));
        out.put("feeKind", row.get("kind"));
        out.put("route", row.get("entry_mode"));
        out.put("amount", row.get("amount"));
        out.put("session", row.get("session"));
        out.put("channel", row.get("channel"));
        out.put("confirmedOn", row.get("confirmed_at"));
        out.put("receiptNo", row.get("receipt_no"));
        out.put("passport", files.dataUrl((String) row.get("passport"), (UUID) row.get("passport_object")));
        return out;
    }

    /**
     * Verify a student's examination card. The card's QR opens the public page, which asks this for
     * the authoritative permit: the student's name and PHOTO (so the invigilator confirms the face —
     * anti-impersonation), whether they are cleared for the examination, and the courses on the
     * approved registration for the session and semester (anti-clone: an edited card is exposed).
     */
    @GetMapping("/exam")
    @Transactional(readOnly = true)
    Map<String, Object> exam(@RequestParam String matric, @RequestParam String session,
                             @RequestParam(defaultValue = "1") int semester, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> examAnswer(matric, session, semester, c));
    }

    private Map<String, Object> examAnswer(String matric, String session, int semester, String c) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT s.id, trim(s.other_names || ' ' || s.surname) AS name, s.matric_no, coalesce(s.matric_no, s.admission_no) AS number,
                       s.current_level, pg.name AS programme,
                       registration.exam_card_paid(s.id, :session) AS cleared,
                       (SELECT d.id FROM admissions.application_document d JOIN admissions.application a ON a.id = d.application_id
                         WHERE a.candidate_id = s.candidate_id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL
                         ORDER BY d.id LIMIT 1) AS passport_id
                  FROM people.student s LEFT JOIN ref.programme pg ON pg.code = s.programme_code
                 WHERE upper(s.matric_no) = upper(:m) OR (s.matric_no IS NULL AND upper(s.admission_no) = upper(:m)) LIMIT 1
                """).param("m", matric).param("session", session).query().listOfRows();
        if (rows.isEmpty()) { out.put("genuine", false); return out; }
        Map<String, Object> row = rows.get(0);
        String number = String.valueOf(row.get("number"));
        /* V360: the signed code; or the old one, only for a semester whose cards were released before the change — in full
           while that examination session is still open (the invigilator needs the face), and without the details after */
        if (!codes.signed(c, CheckCodes.Kind.EXAM, number, session, String.valueOf(semester))) {
            if (!CheckCodes.legacy(c, CheckCodes.Kind.EXAM, number, session, String.valueOf(semester))) { out.put("genuine", false); return out; }
            Map<String, Object> was = jdbc.sql("SELECT coalesce(bool_or(cards_released_at < " + CUT + "), false) AS released, "
                    + "coalesce(bool_or(cards_released_at < " + CUT + " AND state <> 'CLOSED'), false) AS still_open "
                    + "FROM assessment.exam_session WHERE session = :s AND semester = :sem")
                    .param("s", session).param("sem", semester).query().singleRow();
            if (!Boolean.TRUE.equals(was.get("released"))) { out.put("genuine", false); return out; }
            if (!Boolean.TRUE.equals(was.get("still_open"))) return limited("EXAM_CARD", number, session, semester);
            out.put("legacy", true);
        }
        java.util.UUID sid = (java.util.UUID) row.get("id");
        List<Map<String, Object>> courses = jdbc.sql("""
                SELECT c.code AS course_code, c.title, e.units, e.entry_type
                  FROM registration.course_registration r
                  JOIN registration.entry e ON e.registration_id = r.id AND e.status NOT IN ('DROPPED','WITHDRAWN')
                  JOIN catalogue.offering o ON o.id = e.offering_id JOIN catalogue.course c ON c.code = o.course_code
                 WHERE r.student_id = :s AND r.session = :session AND r.semester = :sem AND r.status <> 'DRAFT'
                 ORDER BY c.code
                """).param("s", sid).param("session", session).param("sem", semester).query().listOfRows();

        String photo = photo(sid, row.get("passport_id"));
        // V503, V567: a genuine card is valid only while the card's own rule holds (registration.exam_card_state: a submitted
        // registration carrying a course, a school-fees payment for the session) — as the GST & EPS permit's QR. The courses are the
        // card's (any registration submitted, never a dropped course) and "cleared" is the card's paid test (V567), not the scheme
        // V754: and whether a semester 3 was the session's Summer, so the page names it so
        // V756: "cleared" is the card's own paid test (the state's "cleared": a Summer card's is the Summer payment), so a valid Summer card
        // never reads as school fees not paid
        Map<String, Object> state = jdbc.sql("SELECT (st->>'available')::boolean AS available, st->>'code' AS code, st->>'reason' AS reason,"
                + " coalesce((st->>'summer')::boolean, false) AS summer, (st->>'cleared')::boolean AS cleared"
                + " FROM (SELECT registration.exam_card_state(:s, :session, :sem) AS st) x")
                .param("s", sid).param("session", session).param("sem", semester).query().singleRow();
        boolean valid = Boolean.TRUE.equals(state.get("available"));

        out.put("genuine", true);
        out.put("status", valid ? "VALID" : "NOT_VALID");
        if (!valid) {
            out.put("code", state.get("code"));
            out.put("reason", state.get("reason"));
        }
        out.put("name", row.get("name"));
        out.put("matricNo", row.get("matric_no"));
        out.put("programme", row.get("programme"));
        out.put("level", row.get("current_level"));
        out.put("session", session);
        out.put("semester", semester);
        out.put("summer", Boolean.TRUE.equals(state.get("summer")));
        out.put("cleared", state.get("cleared") != null ? state.get("cleared") : row.get("cleared"));   // V756: the card's own paid test
        out.put("photo", photo);
        out.put("courses", courses);
        return out;
    }

    /** the student's passport photograph as a data URL: the admission document, else the JAMB/attachment store; null for none */
    private String photo(java.util.UUID sid, Object pid) {
        String photo = null;
        if (pid != null) {
            List<Map<String, Object>> b = jdbc.sql("SELECT encode(content, 'base64') AS b64, object_id FROM admissions.application_document_blob WHERE document_id = :d")
                    .param("d", pid).query().listOfRows();
            if (!b.isEmpty() && b.get(0).get("b64") != null) photo = "data:image/jpeg;base64," + b.get(0).get("b64");
            else if (!b.isEmpty() && b.get(0).get("object_id") != null) photo = files.dataUrl(null, (UUID) b.get(0).get("object_id"));
        }
        if (photo == null) {
            // fall back to the JAMB/attachment store — a migrated or JAMB-loaded photo (no candidate document),
            // matched by the student's candidate or their own JAMB number, so it also shows at the exam hall
            List<Map<String, Object>> at = jdbc.sql("""
                    SELECT at.payload->>'dataUrl' AS url, at.object_id FROM people.student s
                      JOIN admissions.attachment at ON at.kind = 'PASSPORT' AND (jsonb_exists(at.payload, 'dataUrl') OR at.object_id IS NOT NULL)
                         AND (at.candidate_id = s.candidate_id
                              OR (s.jamb_reg_no IS NOT NULL AND at.jamb_key = upper(btrim(s.jamb_reg_no))))
                     WHERE s.id = :s LIMIT 1
                    """).param("s", sid).query().listOfRows();
            if (!at.isEmpty()) photo = files.dataUrl((String) at.get(0).get("url"), (UUID) at.get(0).get("object_id"));
        }
        return photo;
    }

    /**
     * V492: verify a student's GST & EPS examination permit by its reference. The permit's QR opens the public page, which asks
     * this for the University's record now: VALID with the name, the PHOTO and the GST and EPS courses on the student's approved
     * registration (an altered or stale permit is exposed by what it lists); REVOKED when the GST or EPS office withdrew it (the
     * date, never the reason); INVALID when it may no longer be issued (the registration reset or not approved, no GST or EPS
     * course, the GST fee or the Bursary's clearance not in order), in a few words; NOT_FOUND for no permit or a code that does
     * not match. The code is signed by the API over the reference, so references cannot be walked.
     */
    @GetMapping("/gst-eps-permit")
    @Transactional(readOnly = true)
    Map<String, Object> gstEpsPermit(@RequestParam String r, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> gstEpsPermitAnswer(r, c));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> gstEpsPermitAnswer(String reference, String c) {
        Map<String, Object> out = new LinkedHashMap<>();
        String ref = reference == null ? "" : reference.trim().toUpperCase(java.util.Locale.ROOT);
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT pm.reference, pm.student_id, pm.session, pm.semester, pm.revoked_at,
                       registration.gst_eps_permit_state(pm.student_id, pm.session, pm.semester)::text AS state,
                       (SELECT d.id FROM admissions.application_document d JOIN admissions.application a ON a.id = d.application_id
                         WHERE a.candidate_id = s.candidate_id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL
                         ORDER BY d.id LIMIT 1) AS passport_id
                  FROM registration.gst_eps_permit pm JOIN people.student s ON s.id = pm.student_id
                 WHERE pm.reference = :r
                """).param("r", ref).query().listOfRows();
        if (rows.isEmpty() || !codes.signed(c, CheckCodes.Kind.GST_EPS_PERMIT, ref)) {
            out.put("genuine", false);
            out.put("status", "NOT_FOUND");
            return out;
        }
        Map<String, Object> row = rows.get(0);
        Map<String, Object> state = PERMIT_JSON.readValue(String.valueOf(row.get("state")), Map.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> student = (Map<String, Object>) state.get("student");
        boolean revoked = row.get("revoked_at") != null;
        boolean valid = !revoked && Boolean.TRUE.equals(state.get("available"));
        out.put("genuine", true);
        out.put("status", revoked ? "REVOKED" : valid ? "VALID" : "INVALID");
        out.put("reference", row.get("reference"));
        out.put("name", student.get("name"));
        out.put("matricNo", student.get("matricNo"));
        out.put("programme", student.get("programme"));
        out.put("level", student.get("level"));
        out.put("session", row.get("session"));
        out.put("semester", row.get("semester"));
        out.put("summer", Boolean.TRUE.equals(state.get("summer")));   // V754: semester 3 of a session that had a Summer Semester
        if (revoked) out.put("revokedAt", row.get("revoked_at"));
        if (!valid && !revoked) out.put("reason", switch (String.valueOf(state.get("code"))) {
            // V589: the permit stands on the examination card's own terms (registered and paid) and the GST fee
            case "GST_EPS_PERMIT_NO_REGISTRATION", "GST_EPS_PERMIT_NOT_SUBMITTED" -> "The course registration it was issued for no longer stands.";
            case "GST_EPS_PERMIT_NO_COURSES" -> "The student's course registration carries no GST or EPS course.";
            case "GST_EPS_PERMIT_GST_PAYMENT" -> "The student's GST fee is not confirmed as paid.";
            case "GST_EPS_PERMIT_NOT_PAID" -> "The student's school fees for the session are not paid.";
            case "GST_EPS_PERMIT_NOT_IN_STUDY" -> "The student is not in study.";
            default -> "The permit may not be issued for this semester now.";
        });
        if (valid) {
            // the record's courses, without the internal ids or the entry kinds: what the invigilator compares the paper with
            List<Map<String, Object>> courses = new java.util.ArrayList<>();
            for (Object o : (List<?>) state.get("courses")) {
                Map<?, ?> x = (Map<?, ?>) o;
                Map<String, Object> co = new LinkedHashMap<>();
                for (String k : List.of("course_code", "title", "units", "course_type", "mode", "held_on", "starts_at", "ends_at", "venue")) co.put(k, x.get(k));
                courses.add(co);
            }
            out.put("courses", courses);
            // the photograph where the store answers; a permit is still verified, by its courses and name, when it does not
            String face = null;
            try {
                face = photo((UUID) row.get("student_id"), row.get("passport_id"));
            } catch (RuntimeException e) {
                face = null;
            }
            out.put("photo", face);
        }
        return out;
    }

    private static final tools.jackson.databind.ObjectMapper PERMIT_JSON = new tools.jackson.databind.ObjectMapper();

    /**
     * Verify a course registration form. The form's QR opens the public page, which asks this for the
     * University's own record: the student, the approved courses, the units and the approval date. The
     * record is the truth; the printed form is a view of it, so a form whose courses, units or approval
     * date do not match here is exposed. The check code the API signs (V360)
     * gates enumeration, and only an approved registration is returned.
     */
    @GetMapping("/registration")
    @Transactional(readOnly = true)
    Map<String, Object> registration(@RequestParam String matric, @RequestParam String session,
                                     @RequestParam(defaultValue = "1") int semester, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> registrationAnswer(matric, session, semester, c));
    }

    private Map<String, Object> registrationAnswer(String matric, String session, int semester, String c) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT r.id, trim(upper(s.surname) || ', ' || s.other_names) AS name, s.matric_no, coalesce(s.matric_no, s.admission_no) AS number,
                       pg.name AS programme, r.level, r.status, r.approved_at, r.submitted_at, registration.units_of(r.id) AS units,
                       coalesce(r.approved_at, r.submitted_at) < (SELECT cut_over_at FROM platform.check_code_cutover) AS before_cutover,
                       registration.is_summer_for(r.student_id, r.session, r.semester) AS summer
                  FROM registration.course_registration r
                  JOIN people.student s ON s.id = r.student_id
                  LEFT JOIN ref.programme pg ON pg.code = s.programme_code
                 WHERE (upper(s.matric_no) = upper(:m) OR (s.matric_no IS NULL AND upper(s.admission_no) = upper(:m)))
                   AND r.session = :session AND r.semester = :sem AND r.status IN ('APPROVED','LOCKED')
                 ORDER BY r.approved_at DESC NULLS LAST LIMIT 1
                """).param("m", matric).param("session", session).param("sem", semester).query().listOfRows();
        if (rows.isEmpty()) { out.put("genuine", false); return out; }
        Map<String, Object> row = rows.get(0);
        String number = String.valueOf(row.get("number"));
        // V360: the signed code; the old one only for a registration made before the change, and then without the details
        if (!codes.signed(c, CheckCodes.Kind.REG, number, session, String.valueOf(semester))) {
            if (Boolean.TRUE.equals(row.get("before_cutover")) && CheckCodes.legacy(c, CheckCodes.Kind.REG, number, session, String.valueOf(semester))) {
                return limited("REGISTRATION_FORM", number, session, semester);
            }
            out.put("genuine", false);
            return out;
        }
        java.util.UUID rid = (java.util.UUID) row.get("id");
        // a past course as the student took it: the title (and the code) an old-portal file stated, never today's catalogue
        // V779: a Summer course carries the state of its verification (the Academic Office's), never a word about money or reasons
        boolean summer = Boolean.TRUE.equals(row.get("summer"));
        // V791 (review P19): a carry-over carries what it is today (carryState: OWED, PASSED_HERE, PASSED_LATER, CLEARED_BY_PASS, …, as
        // registration.registration_carry_states reads it, once for the registration), so the page can say "now: not required" beside
        // the form's word; the state only — never a clearance reference or the student's note on a public answer
        List<Map<String, Object>> courses = jdbc.sql("""
                WITH cs AS MATERIALIZED (
                        SELECT x.offering_id, x.carry_state FROM registration.registration_carry_states(:r) x
                         WHERE EXISTS (SELECT 1 FROM registration.entry ce WHERE ce.registration_id = :r AND ce.entry_type = 'CARRYOVER'))
                SELECT c.code AS course_code, at.code_as_taken AS "codeAsTaken", coalesce(at.title, o.title, c.title) AS title, e.units, e.entry_type, c.kind,
                       sel.state AS verification, cs.carry_state AS "carryState"
                  FROM registration.entry e
                  JOIN catalogue.offering o ON o.id = e.offering_id JOIN catalogue.course c ON c.code = o.course_code
                  LEFT JOIN catalogue.course_as_taken at ON at.id = e.as_taken_id
                  LEFT JOIN registration.course_registration cr ON cr.id = e.registration_id
                  LEFT JOIN registration.summer_selection sel ON CAST(:summer AS boolean) AND sel.student_id = cr.student_id
                                                              AND sel.session = cr.session AND sel.course_code = c.code
                  LEFT JOIN cs ON e.entry_type = 'CARRYOVER' AND cs.offering_id = e.offering_id
                 WHERE e.registration_id = :r AND e.status IN ('REGISTERED','APPROVED')
                 ORDER BY (e.entry_type = 'CARRYOVER') DESC, c.code
                """).param("r", rid).param("summer", summer).query().listOfRows();
        out.put("genuine", true);
        out.put("name", row.get("name"));
        out.put("matricNo", row.get("matric_no"));
        out.put("programme", row.get("programme"));
        out.put("level", row.get("level"));
        out.put("session", session);
        out.put("semester", semester);
        out.put("summer", Boolean.TRUE.equals(row.get("summer")));   // V756: the student's Summer semester (a CCE or postgraduate semester 3 is their third)
        out.put("status", row.get("status"));
        out.put("approvedOn", row.get("approved_at"));
        out.put("units", row.get("units"));
        out.put("courses", courses);
        return out;
    }

    /**
     * Verify a semester results statement. The statement's QR opens the public page, which asks this for
     * the University's own record: the published grades, the semester and cumulative GPA, the class of
     * standing and the Senate approval date. Only published results are returned, and only when the
     * check code the API signs (V360) matches — so a statement whose grades or
     * GPA do not match here is exposed, and the records cannot be enumerated.
     */
    @GetMapping("/results")
    @Transactional(readOnly = true)
    Map<String, Object> results(@RequestParam String matric, @RequestParam String session,
                                @RequestParam(defaultValue = "1") int semester, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> resultsAnswer(matric, session, semester, c));
    }

    private Map<String, Object> resultsAnswer(String matric, String session, int semester, String c) {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> stu = jdbc.sql("""
                SELECT s.id, trim(upper(s.surname) || ', ' || s.other_names) AS name, s.matric_no, coalesce(s.matric_no, s.admission_no) AS number,
                       pg.name AS programme, people.level_in(s.id, :session, :sem) AS level,
                       registration.is_summer_for(s.id, :session, :sem) AS summer
                  FROM people.student s LEFT JOIN ref.programme pg ON pg.code = s.programme_code
                 WHERE upper(s.matric_no) = upper(:m) OR (s.matric_no IS NULL AND upper(s.admission_no) = upper(:m)) LIMIT 1
                """).param("m", matric).param("session", session).param("sem", semester).query().listOfRows();
        if (stu.isEmpty()) { out.put("genuine", false); return out; }
        Map<String, Object> s = stu.get(0);
        String number = String.valueOf(s.get("number"));
        boolean keyed = codes.signed(c, CheckCodes.Kind.RESULT, number, session, String.valueOf(semester));
        if (!keyed && !CheckCodes.legacy(c, CheckCodes.Kind.RESULT, number, session, String.valueOf(semester))) {
            out.put("genuine", false); return out;
        }
        java.util.UUID sid = (java.util.UUID) s.get("id");
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT course_code, code_as_taken, title, units, total, grade, points, outcome, published_at, senate_minute
                  FROM assessment.student_results(:s)
                 WHERE session = :session AND semester = :sem AND published
                 ORDER BY course_code
                """).param("s", sid).param("session", session).param("sem", semester).query().listOfRows();
        if (rows.isEmpty()) { out.put("genuine", false); return out; }
        /* V360: the old code only for results published before the change, and then without the grades — the old code
           could be made by anyone from a matric number */
        if (!keyed) {
            boolean before = Boolean.TRUE.equals(jdbc.sql("SELECT min(published_at) < " + CUT
                            + " FROM assessment.student_results(:s) WHERE session = :session AND semester = :sem AND published")
                    .param("s", sid).param("session", session).param("sem", semester).query(Boolean.class).optional().orElse(false));
            if (!before) { out.put("genuine", false); return out; }
            return limited("RESULTS_STATEMENT", number, session, semester);
        }
        List<Map<String, Object>> g = jdbc.sql("""
                SELECT gpa, cgpa FROM assessment.student_gpa(:s) WHERE session = :session AND semester = :sem LIMIT 1
                """).param("s", sid).param("session", session).param("sem", semester).query().listOfRows();
        Object gpa = g.isEmpty() ? null : g.get(0).get("gpa");
        Object cgpa = g.isEmpty() ? null : g.get(0).get("cgpa");
        String standing = null;
        if (cgpa != null) {
            standing = jdbc.sql("SELECT policy.class_of(:c)").param("c", cgpa).query(String.class).optional().orElse(null);
        }
        out.put("genuine", true);
        out.put("name", s.get("name"));
        out.put("matricNo", s.get("matric_no"));
        out.put("programme", s.get("programme"));
        out.put("level", s.get("level"));
        out.put("session", session);
        out.put("semester", semester);
        out.put("summer", Boolean.TRUE.equals(s.get("summer")));   // V754: the session's Summer semester, named so on the page
        out.put("gpa", gpa);
        out.put("cgpa", cgpa);
        out.put("standing", standing);
        out.put("approvedOn", rows.get(0).get("published_at"));
        out.put("senateMinute", rows.get(0).get("senate_minute"));
        out.put("rows", rows);
        return out;
    }

    /**
     * A kept return, by the verification code its printed footing carries (V229): what it is, the period,
     * when it was taken and by which office, how many rows, its totals, and whether it was filed — so the
     * figures on a filed copy can be checked against what the portal kept. Public, like a receipt.
     */
    @GetMapping("/report/{code}")
    @Transactional(readOnly = true)
    Map<String, Object> report(@PathVariable String code, HttpServletRequest request) {
        return checked(request, () -> reportAnswer(code));
    }

    private Map<String, Object> reportAnswer(String code) {
        String c = code == null ? "" : code.trim().toUpperCase().replaceAll("[^A-Z0-9]", "");
        return jdbc.sql("""
                SELECT s.title, s.subtitle, s.period, s.report, s.row_count, s.taken_at, s.taken_office,
                       s.totals::text AS totals, s.headers::text AS headers, s.filed_to, s.filed_at, s.verification_code
                  FROM reports.snapshot s WHERE s.verification_code = :c
                """).param("c", c).query().listOfRows().stream().findFirst()
                .map(r -> { Map<String, Object> m = new java.util.LinkedHashMap<>(); m.put("genuine", true); m.putAll(r); return m; })
                .orElse(Map.of("genuine", false));
    }

    /**
     * A Post-UTME examination slip, by the token its QR carries (V260): the candidate's name and PHOTO, the
     * batch, the day, the time, the centre, the room and the seat, and whether the candidate has been checked
     * in — so a cloned or altered slip is exposed at the door. Nothing is shown until the schedule is published.
     */
    @GetMapping("/putme/{token}")
    @Transactional(readOnly = true)
    Map<String, Object> putme(@PathVariable String token, HttpServletRequest request) {
        return checked(request, () -> putmeAnswer(token));
    }

    private Map<String, Object> putmeAnswer(String token) {
        String t = token == null ? "" : token.trim().toLowerCase().replaceAll("[^a-f0-9]", "");
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT a.id, a.application_no, c.surname || ', ' || c.other_names AS name, c.jamb_reg_no, c.programme, a.session,
                       b.label AS batch, b.held_on, b.starts_at, b.ends_at, b.state AS batch_state, coalesce(cc.name, b.venue) AS centre, cc.location, cr.name AS room, a.seat,
                       px.name AS exam, px.checkin_minutes, sa.attendance, sa.checked_in_at,
                       (SELECT d.id FROM admissions.application_document d WHERE d.application_id = a.id AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL ORDER BY d.id LIMIT 1) AS passport_id
                  FROM admissions.application a JOIN admissions.candidate c ON c.id = a.candidate_id
                  LEFT JOIN admissions.screening_batch b ON b.id = a.screening_batch_id
                  LEFT JOIN admissions.cbt_centre cc ON cc.id = b.centre_id LEFT JOIN admissions.cbt_room cr ON cr.id = b.room_id
                  LEFT JOIN admissions.putme_exam px ON px.id = b.exam_id
                  LEFT JOIN admissions.screening_assignment sa ON sa.application_id = a.id AND sa.state = 'ACTIVE'
                 WHERE a.putme_token = :t
                """).param("t", t).query().listOfRows();
        if (t.isEmpty() || rows.isEmpty() || rows.get(0).get("batch") == null || "DRAFT".equals(String.valueOf(rows.get(0).get("batch_state")))) {
            out.put("genuine", false); return out;
        }
        Map<String, Object> r = rows.get(0);
        out.put("genuine", true);
        for (String k : List.of("application_no", "name", "jamb_reg_no", "programme", "session", "batch", "held_on", "starts_at", "ends_at", "batch_state", "centre", "location", "room", "seat", "exam", "checkin_minutes", "attendance", "checked_in_at")) out.put(k, r.get(k));
        String photo = null;
        Object pid = r.get("passport_id");
        if (pid != null) {
            List<Map<String, Object>> b = jdbc.sql("SELECT encode(content, 'base64') AS b64, object_id FROM admissions.application_document_blob WHERE document_id = :d").param("d", pid).query().listOfRows();
            if (!b.isEmpty() && b.get(0).get("b64") != null) photo = "data:image/jpeg;base64," + b.get(0).get("b64");
            else if (!b.isEmpty() && b.get(0).get("object_id") != null) photo = files.dataUrl(null, (UUID) b.get(0).get("object_id"));
        }
        if (photo == null) {
            List<Map<String, Object>> at = jdbc.sql("""
                    SELECT at.payload->>'dataUrl' AS url, at.object_id FROM admissions.attachment at JOIN admissions.application a ON a.id = :a
                     WHERE at.kind = 'PASSPORT' AND (jsonb_exists(at.payload, 'dataUrl') OR at.object_id IS NOT NULL) AND at.candidate_id = a.candidate_id ORDER BY at.arrived_at DESC LIMIT 1
                    """).param("a", r.get("id")).query().listOfRows();
            if (!at.isEmpty()) photo = files.dataUrl((String) at.get(0).get("url"), (UUID) at.get(0).get("object_id"));
        }
        out.put("photo", photo);
        return out;
    }

    /**
     * A hostel allocation letter or clearance certificate, by the allocation reference its QR carries (V261): the student's
     * name and PHOTO, the hall, block, room and bed, the state of the stay and its clearance — so a forged or altered letter
     * is exposed at the porter's lodge. Nothing is shown for a hold that lapsed or an allocation that never was.
     *
     * <p>V359: and only with the allocation's own check code, which the letter's QR carries — the references run in
     * sequence, and without the code the page answered anyone's name, photograph and room for any of them. Without the
     * code, or with another, nothing is said about the reference, not even whether it exists; a letter printed before
     * the code was added is printed again by the student from the portal.
     */
    @GetMapping("/hostel/{ref}")
    @Transactional(readOnly = true)
    Map<String, Object> hostel(@PathVariable String ref, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> hostelAnswer(ref, c));
    }

    private Map<String, Object> hostelAnswer(String ref, String c) {
        String r = ref == null ? "" : ref.trim().toUpperCase().replaceAll("[^A-Z0-9-]", "");
        String code = c == null ? "" : c.trim().toLowerCase().replaceAll("[^0-9a-f]", "");
        Map<String, Object> out = new LinkedHashMap<>();
        if (code.isEmpty()) {
            out.put("genuine", false);
            out.put("codeMissing", true);
            return out;
        }
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT al.id, al.reference_no, al.verify_code, al.state, al.session, st.id AS student_id, st.surname || ', ' || st.other_names AS student_name, coalesce(st.matric_no, st.admission_no) AS student_number, p.name AS programme,
                       h.name AS hall_name, rm.block, rm.floor, rm.room_no, b.label AS bed_label, al.start_on, al.end_on, al.checked_in_at, al.checked_out_at, cl.reference AS clearance_ref, cl.state AS clearance_state
                  FROM hostel.allocation al JOIN people.student st ON st.id = al.student_id LEFT JOIN ref.programme p ON p.code = st.programme_code
                  JOIN hostel.room rm ON rm.id = al.room_id JOIN hostel.hall h ON h.code = rm.hall_code LEFT JOIN hostel.bed b ON b.id = al.bed_id LEFT JOIN hostel.clearance cl ON cl.allocation_id = al.id
                 WHERE al.reference_no = :r AND al.state NOT IN ('HELD','LAPSED','DECLINED','CANCELLED')
                """).param("r", r).query().listOfRows();
        if (r.isEmpty() || rows.isEmpty() || !MessageDigest.isEqual(String.valueOf(rows.get(0).get("verify_code")).getBytes(StandardCharsets.UTF_8),
                code.getBytes(StandardCharsets.UTF_8))) {
            out.put("genuine", false);
            return out;
        }
        Map<String, Object> row = rows.get(0);
        out.put("genuine", true);
        for (String k : List.of("reference_no", "state", "session", "student_name", "student_number", "programme", "hall_name", "block", "floor", "room_no", "bed_label", "start_on", "end_on", "checked_in_at", "checked_out_at", "clearance_ref", "clearance_state")) out.put(k, row.get(k));
        String photo = null;
        List<Map<String, Object>> b = jdbc.sql("""
                SELECT encode(bl.content, 'base64') AS b64 FROM admissions.application_document d JOIN admissions.application_document_blob bl ON bl.document_id = d.id
                  JOIN admissions.application a ON a.id = d.application_id JOIN people.student st ON st.candidate_id = a.candidate_id
                 WHERE st.id = :s AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL ORDER BY d.id LIMIT 1
                """).param("s", row.get("student_id")).query().listOfRows();
        if (!b.isEmpty() && b.get(0).get("b64") != null) photo = "data:image/jpeg;base64," + b.get(0).get("b64");
        out.put("photo", photo);
        return out;
    }

    /**
     * V415: a clearance certificate — fresh or final — by its reference (a query value: it holds slashes) and the check code its QR carries. Without the code,
     * or with another, nothing is said, not even whether the reference exists; with it, only the reference, the clearance,
     * the session, its status and the student's name, number and programme.
     */
    @GetMapping("/clearance")
    @Transactional(readOnly = true)
    Map<String, Object> clearance(@RequestParam(required = false) String ref, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> clearanceAnswer(ref, c));
    }

    private Map<String, Object> clearanceAnswer(String ref, String c) {
        String r = ref == null ? "" : ref.trim().toUpperCase().replaceAll("[^A-Z0-9/]", "");
        String code = c == null ? "" : c.trim().toLowerCase().replaceAll("[^0-9a-f]", "");
        Map<String, Object> out = new LinkedHashMap<>();
        if (code.isEmpty()) {
            out.put("genuine", false);
            out.put("codeMissing", true);
            return out;
        }
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM clearance.verify(:r, :c)").param("r", r).param("c", code).query().listOfRows();
        if (r.isEmpty() || rows.isEmpty()) {
            out.put("genuine", false);
            return out;
        }
        out.put("genuine", true);
        out.putAll(rows.get(0));
        return out;
    }

    /* ── V286 · the two printed QR codes that led nowhere ── */

    /** the deferment approval letter: the University's record of the deferment, by its reference — and, since V435, only with the
     *  check code the letter's QR carries: the references run in sequence, and without the code the page answered anyone's name,
     *  number and deferment for any of them. Without the code, or with another, nothing is said about the reference. */
    @GetMapping("/deferment/{reference}")
    @Transactional(readOnly = true)
    Map<String, Object> deferment(@PathVariable String reference, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> defermentAnswer(reference, c));
    }

    private Map<String, Object> defermentAnswer(String reference, String c) {
        String r = reference == null ? "" : reference.trim().toUpperCase();
        String code = c == null ? "" : c.trim().toLowerCase().replaceAll("[^0-9a-f]", "");
        Map<String, Object> out = new LinkedHashMap<>();
        if (code.isEmpty()) {
            out.put("genuine", false);
            out.put("codeMissing", true);
            return out;
        }
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT d.verify_code, d.reference, d.state, d.kind, d.session, d.semester, d.return_session, d.return_semester, d.return_on, d.decided_at, d.period_from, d.extension_semesters,
                       st.surname || ', ' || st.other_names AS student_name, coalesce(st.matric_no, st.admission_no) AS student_number, p.name AS programme, f.name AS faculty
                  FROM people.deferment d JOIN people.student st ON st.id = d.student_id LEFT JOIN ref.programme p ON p.code = st.programme_code LEFT JOIN ref.faculty f ON f.code = p.faculty_code
                 WHERE upper(d.reference) = :r AND d.state IN ('APPROVED', 'ACTIVE', 'COMPLETED')
                """).param("r", r).query().listOfRows();
        if (r.isEmpty() || rows.isEmpty() || !MessageDigest.isEqual(String.valueOf(rows.get(0).get("verify_code")).getBytes(StandardCharsets.UTF_8),
                code.getBytes(StandardCharsets.UTF_8))) {
            out.put("genuine", false);
            return out;
        }
        out.put("genuine", true);
        out.putAll(rows.get(0));
        out.remove("verify_code");
        return out;
    }

    /**
     * A student identity card, by its card number and the code signed over it — the address the card desk prints in the card's QR.
     * Genuine only for the card in force: the student's name, number, programme and photograph, so a card with another
     * face or another name is exposed at the gate. A card reported lost, or replaced, says so and names no one; without the code,
     * or with another, nothing is said about the number.
     */
    @GetMapping("/idcard")
    @Transactional(readOnly = true)
    Map<String, Object> idCard(@RequestParam(required = false) String no, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> idCardAnswer(no, c));   // a card number holds slashes, so it comes as a query value
    }

    /**
     * V439: a staff identity card, by its card number and the code signed over it — the address its QR carries. Genuine only for the
     * card in force: the name, staff number, department and photograph; a card lost, replaced or out of date says so and names no one;
     * without the code, or with another, nothing is said about the number.
     */
    @GetMapping("/staffcard")
    @Transactional(readOnly = true)
    Map<String, Object> staffCard(@RequestParam(required = false) String no, @RequestParam(required = false) String c, HttpServletRequest request) {
        return checked(request, () -> staffCardAnswer(no, c));
    }

    private Map<String, Object> staffCardAnswer(String cardNo, String c) {
        String no = cardNo == null ? "" : cardNo.trim();
        Map<String, Object> out = new LinkedHashMap<>();
        if (c == null || c.isBlank()) {
            out.put("genuine", false);
            out.put("codeMissing", true);
            return out;
        }
        if (no.isEmpty() || !codes.signed(c.trim(), CheckCodes.Kind.STAFF_CARD, no)) {
            out.put("genuine", false);
            return out;
        }
        // V754: the department as the card prints it (the HR record, else the office held, else the office's unit)
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT c.card_no, c.state, c.issued_at, c.valid_to, c.ended_at, c.valid_to < current_date AS expired, p.id AS person_id,
                       p.surname || ', ' || p.given_names AS staff_name, p.staff_number, credentials.staff_card_department(p.id) AS department,
                       NOT credentials.staff_in_service(p.id) AS left_service
                  FROM credentials.staff_identity_card c JOIN iam.person p ON p.id = c.person_id
                 WHERE c.card_no = :n
                """).param("n", no).query().listOfRows();
        if (rows.isEmpty()) {
            out.put("genuine", false);
            return out;
        }
        Map<String, Object> row = rows.get(0);
        // V765: a staff card is valid while its holder is in service — deactivated on the portal or out of service in HR, it is not
        boolean left = Boolean.TRUE.equals(row.get("left_service"));
        if (!"ISSUED".equals(row.get("state")) || Boolean.TRUE.equals(row.get("expired")) || left) {
            out.put("genuine", false);
            out.put("card_no", row.get("card_no"));
            out.put("state", left ? "LEFT" : "ISSUED".equals(row.get("state")) ? "EXPIRED" : row.get("state"));
            out.put("ended_at", row.get("ended_at"));
            out.put("valid_to", row.get("valid_to"));
            return out;
        }
        out.put("genuine", true);
        for (String k : List.of("card_no", "state", "issued_at", "valid_to", "staff_name", "staff_number", "department")) out.put(k, row.get(k));
        String photo = null;
        List<Map<String, Object>> ph = jdbc.sql("SELECT content_type, content, object_id FROM hrm.staff_photo WHERE person_id = :p")
                .param("p", row.get("person_id")).query().listOfRows();
        if (!ph.isEmpty()) {
            byte[] bytes = files.resolve((byte[]) ph.get(0).get("content"), (UUID) ph.get(0).get("object_id"));
            if (bytes != null) photo = "data:" + ph.get(0).get("content_type") + ";base64," + java.util.Base64.getEncoder().encodeToString(bytes);
        }
        out.put("photo", photo);
        return out;
    }

    private Map<String, Object> idCardAnswer(String cardNo, String c) {
        String no = cardNo == null ? "" : cardNo.trim();
        Map<String, Object> out = new LinkedHashMap<>();
        if (c == null || c.isBlank()) {
            out.put("genuine", false);
            out.put("codeMissing", true);
            return out;
        }
        if (no.isEmpty() || !codes.signed(c.trim(), CheckCodes.Kind.ID_CARD, no)) {
            out.put("genuine", false);
            return out;
        }
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT c.card_no, c.state, c.issued_at, c.valid_to, c.ended_at, c.ended_reason, c.valid_to < current_date AS expired, s.id AS student_id,
                       s.surname || ', ' || s.other_names AS student_name, s.matric_no AS student_number, p.name AS programme, f.name AS faculty
                  FROM credentials.identity_card c JOIN people.student s ON s.id = c.student_id
                  LEFT JOIN ref.programme p ON p.code = s.programme_code LEFT JOIN ref.faculty f ON f.code = p.faculty_code
                 WHERE c.card_no = :n
                """).param("n", no).query().listOfRows();
        if (rows.isEmpty()) {
            out.put("genuine", false);
            return out;
        }
        Map<String, Object> row = rows.get(0);
        if (!"ISSUED".equals(row.get("state")) || Boolean.TRUE.equals(row.get("expired"))) {
            out.put("genuine", false);
            out.put("card_no", row.get("card_no"));
            out.put("state", "ISSUED".equals(row.get("state")) ? "EXPIRED" : row.get("state"));
            out.put("ended_at", row.get("ended_at"));
            out.put("valid_to", row.get("valid_to"));
            return out;
        }
        out.put("genuine", true);
        // V754: the student card no longer prints the level, so the check does not answer it
        for (String k : List.of("card_no", "state", "issued_at", "valid_to", "student_name", "student_number", "programme", "faculty")) out.put(k, row.get(k));
        String photo = null;
        List<Map<String, Object>> b = jdbc.sql("""
                SELECT encode(bl.content, 'base64') AS b64 FROM admissions.application_document d JOIN admissions.application_document_blob bl ON bl.document_id = d.id
                  JOIN admissions.application a ON a.id = d.application_id JOIN people.student st ON st.candidate_id = a.candidate_id
                 WHERE st.id = :s AND d.kind = 'PASSPORT' AND d.superseded_at IS NULL ORDER BY d.id LIMIT 1
                """).param("s", row.get("student_id")).query().listOfRows();
        if (!b.isEmpty() && b.get(0).get("b64") != null) photo = "data:image/jpeg;base64," + b.get(0).get("b64");
        out.put("photo", photo);
        return out;
    }

    /** the postgraduate offer letter: the application, the programme and the offer, by the number on the letter and the token its QR carries */
    @GetMapping("/pg-offer/{applicationNo}")
    @Transactional(readOnly = true)
    Map<String, Object> pgOffer(@PathVariable String applicationNo, @RequestParam(required = false) String t, HttpServletRequest request) {
        return checked(request, () -> pgOfferAnswer(applicationNo, t));
    }

    private Map<String, Object> pgOfferAnswer(String applicationNo, String t) {
        String no = applicationNo == null ? "" : applicationNo.trim().toUpperCase();
        Map<String, Object> out = new LinkedHashMap<>();
        boolean keyed = codes.signed(t, CheckCodes.Kind.PG_OFFER, no);
        if (!keyed && !CheckCodes.legacy(t, CheckCodes.Kind.PG_OFFER, no)) { out.put("genuine", false); return out; }
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT ap.application_no, ap.session, ap.state, ap.entry_level, ap.spgs_decided_at AS offered_on, ap.acceptance_confirmed_at AS accepted_on,
                       ap.acceptance_confirmed_at < (SELECT cut_over_at FROM platform.check_code_cutover) AS before_cutover,
                       a.surname || ', ' || a.other_names AS applicant_name, p.name AS programme, p.pg_award AS award, f.name AS faculty, d.name AS department
                  FROM admissions.pg_application ap JOIN admissions.pg_applicant a ON a.id = ap.applicant_id
                  LEFT JOIN ref.programme p ON p.code = ap.programme_code LEFT JOIN ref.faculty f ON f.code = p.faculty_code LEFT JOIN ref.department d ON d.code = p.dept_code
                 WHERE upper(ap.application_no) = :n AND ap.acceptance_confirmed_at IS NOT NULL
                """).param("n", no).query().listOfRows();
        if (no.isEmpty() || rows.isEmpty()) { out.put("genuine", false); return out; }
        // V360: the old code only for an offer accepted before the change, and then without the applicant's details
        if (!keyed) {
            if (!Boolean.TRUE.equals(rows.get(0).get("before_cutover"))) { out.put("genuine", false); return out; }
            return limited("PG_OFFER", rows.get(0).get("application_no"), String.valueOf(rows.get(0).get("session")), null);
        }
        out.put("genuine", true);
        out.putAll(rows.get(0));
        out.remove("before_cutover");
        return out;
    }

    /**
     * V766: the acknowledgement of a submitted inter-university transfer application, by the code signed over its number. An
     * application number carries slashes (IUT/APP/2026/000001), and an encoded slash (%2F) in a path is refused by the request
     * firewall, so the number is read as the rest of the path, slashes and all, or as the query parameter {@code no}. It attests the
     * submission only: who applied, for what, from where and when — never the application's state or a decision.
     */
    @GetMapping({"/transfer-application", "/transfer-application/{*number}"})
    @Transactional(readOnly = true)
    Map<String, Object> transferApplication(@PathVariable(required = false) String number, @RequestParam(required = false) String no,
                                            @RequestParam(required = false) String t, HttpServletRequest request) {
        String n = no != null && !no.isBlank() ? no : number == null ? "" : number.replaceFirst("^/+", "");
        return checked(request, () -> transferApplicationAnswer(n, t));
    }

    private Map<String, Object> transferApplicationAnswer(String applicationNo, String t) {
        String no = applicationNo == null ? "" : applicationNo.trim().toUpperCase();
        Map<String, Object> out = new LinkedHashMap<>();
        if (no.isEmpty() || !codes.signed(t, CheckCodes.Kind.IUT_ACKNOWLEDGEMENT, no)) { out.put("genuine", false); return out; }
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT a.application_no, a.surname || ', ' || a.other_names AS applicant_name, a.session, p.name AS programme, a.level,
                       coalesce(u.name, a.university_named) AS university, a.submitted_at AS submitted_on
                  FROM admissions.iut_application a
                  LEFT JOIN ref.programme p ON p.code = a.programme_code
                  LEFT JOIN ref.university u ON u.code = a.university_code
                 WHERE a.application_no = :n AND a.submitted_at IS NOT NULL
                """).param("n", no).query().listOfRows();
        if (rows.isEmpty()) { out.put("genuine", false); return out; }
        out.put("genuine", true);
        out.putAll(rows.get(0));
        return out;
    }
}
