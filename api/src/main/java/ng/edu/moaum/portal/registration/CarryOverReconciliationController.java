package ng.edu.moaum.portal.registration;

import java.nio.charset.StandardCharsets;
import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.platform.AttributedTransactionManager;
import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * V791: the carry-overs already on students' registrations put right — a course the student has passed is never an outstanding
 * carry-over (registration.carryovers reads a published pass at any sitting, of any code of the course's identity), yet a carry-over the
 * results placed on a registration before the pass was published stays stored as one. The live readings (the registration page's
 * carryState, the dashboard, the slip) already say "Not required — passed …"; this desk takes such an entry off a registration that has
 * gone past its draft, which nothing does on its own: a preview first (every results-placed carry-over of a session that is not owed now,
 * with the owner's columns — the student, the course as taken, where it was failed, its status, the result, the proposed action and why;
 * or, in REVIEW mode, the owed courses whose evidence an officer should look at: an identity uncertain, a placeholder mark, an overwritten
 * pass, an imported 39, a retake without a result, a later failure after a pass), then a batch prepared by one officer (CRC/YYYY/N, the
 * preview's rows as they stood) and applied by a second: each DROP_NOT_OWED row re-checked at that moment by the apply's own test (the
 * entry still there and still a carry-over the results placed, not owed now, no mark on its class, the registration not LOCKED, its
 * semester not closed, and the pass or transfer that cleared it earlier than the registration's own sitting) and the entry's status set
 * to DROPPED with an event (never deleted; never a registration, a result or a payment), or skipped with why (SKIPPED_CHANGED). It is
 * the apply's own write, not the office drop's door: that door's checks (the add/drop window among them) do not apply. A carry-over that
 * was owed when it was registered and passed later, or one on a closed semester's registration, is history: the preview keeps it
 * (KEEP_CLEARED) and the apply never drops it. A batch applied twice changes nothing the second time.
 *
 * <p>The Academic Office, the Registrar, the Deputy Registrar and the Super Administrator prepare, apply and cancel; the Director of ICT
 * reads the preview and the batches too. Every rule is the database's (registration.carryover_reconcile_*), which checks the acting
 * office again and refuses the officer who prepared a batch its apply (42501 CRC_SAME_OFFICER); a write runs in a transaction of its own,
 * run again on a passing clash (DeadlockRetry). The defaults it takes are the University's to change (docs/passed-carry-over.md): only a
 * PUBLISHED result clears, and a fee paid for a course dropped stands until the refund or reallocation desk decides it (fee_note).
 */
@RestController
@RequestMapping("/api/v1/carry-over-reconciliation")
class CarryOverReconciliationController {

    static final String READERS = "hasAnyAuthority('OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super','OFFICE_ict')";
    static final String DECIDERS = "hasAnyAuthority('OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super')";
    /** the offices that prepare, apply and cancel a batch (the database's own list: CRC_OFFICE) */
    static final Set<String> DECIDE_OFFICES = Set.of("academic", "registrar", "dregistrar", "super");
    static final Set<String> MODES = Set.of("ENTRIES", "REVIEW");
    /** the columns of a row the CSV leaves out: the record's own ids, which an officer never reads */
    static final Set<String> CSV_SKIP = Set.of("student_id", "registration_id", "offering_id", "batch_id", "id");

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final TransactionTemplate read;

    CarryOverReconciliationController(JdbcClient jdbc, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.read = new TransactionTemplate(transactions);
        this.read.setReadOnly(true);
    }

    /** the batch's scope and the officer's note */
    public record PrepareIn(@Size(max = 20) String session, @Size(max = 40) String programme, @Size(max = 40) String department, UUID studentId,
                            @Size(max = 600) String note) {
    }

    public record CancelIn(@Size(max = 600) String reason) {
    }

    /* ── helpers ── */

    private static String office() {
        return AuditContextHolder.current().map(c -> c.actorOffice()).orElse("");
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String mode(String mode) {
        String m = mode == null || mode.isBlank() ? "ENTRIES" : mode.trim().toUpperCase(Locale.ROOT);
        if (!MODES.contains(m)) {
            throw new DomainRuleViolation("CRC_MODE", "The preview is of ENTRIES (the carry-overs on registrations) or REVIEW (the owed courses to look at).",
                    new DomainRuleViolation.Remedy("Choose ENTRIES or REVIEW.", "You"));
        }
        return m;
    }

    /** what the acting office may do on the desk */
    private static Map<String, Object> may() {
        boolean d = DECIDE_OFFICES.contains(office());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("prepare", d);
        m.put("apply", d);
        m.put("cancel", d);
        return m;
    }

    private static final tools.jackson.databind.ObjectMapper JSON = new tools.jackson.databind.ObjectMapper();

    private static Map<String, Object> object(String text) {
        if (text == null || text.isBlank()) return new LinkedHashMap<>();
        Map<String, Object> m = JSON.readValue(text, new tools.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() { });
        return m == null ? new LinkedHashMap<>() : m;
    }

    private static List<Map<String, Object>> list(String text) {
        if (text == null || text.isBlank()) return List.of();
        List<Map<String, Object>> l = JSON.readValue(text, new tools.jackson.core.type.TypeReference<List<Map<String, Object>>>() { });
        return l == null ? List.of() : l;
    }

    /** the session the preview reads: the one asked for, else the University's current session (never one written here) */
    private String sessionOr(String session) {
        String s = blank(session);
        if (s != null && !s.matches("[0-9]{4}/[0-9]{4}")) {
            throw new DomainRuleViolation("CRC_SESSION", "A session is named YYYY/YYYY.", new DomainRuleViolation.Remedy("Choose the session.", "You"));
        }
        return s != null ? s : jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
    }

    /** the preview's rows, as the database gives them (each column under its own name, in its own order) */
    private List<Map<String, Object>> previewRows(String session, String programme, String department, UUID student, String mode) {
        // the preview walks a session's registrations: CI's PostgreSQL has JIT on and plans it above the threshold on a database never analysed
        jdbc.sql("SET LOCAL jit = off").update();
        return list(jdbc.sql("""
                SELECT coalesce(json_agg(row_to_json(x) ORDER BY x.ordinality), '[]'::json)::text
                  FROM registration.carryover_reconcile_preview(CAST(:ses AS text), CAST(:prog AS text), CAST(:dept AS text), CAST(:st AS uuid),
                                                                CAST(:mode AS text)) WITH ORDINALITY x
                """).param("ses", session, Types.VARCHAR).param("prog", blank(programme), Types.VARCHAR).param("dept", blank(department), Types.VARCHAR)
                .param("st", student, Types.OTHER).param("mode", mode).query(String.class).single())
                .stream().map(r -> { Map<String, Object> m = new LinkedHashMap<>(r); m.remove("ordinality"); return m; }).toList();
    }

    /** how many rows propose each action, and (REVIEW) each kind of review */
    static Map<String, Object> counts(List<Map<String, Object>> rows) {
        Map<String, Long> byAction = new java.util.TreeMap<>();
        Map<String, Long> byKind = new java.util.TreeMap<>();
        for (Map<String, Object> r : rows) {
            Object a = r.get("action");
            if (a != null) byAction.merge(String.valueOf(a), 1L, Long::sum);
            Object k = r.get("review_kind");
            if (k != null) byKind.merge(String.valueOf(k), 1L, Long::sum);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("byAction", byAction);
        out.put("byReviewKind", byKind);
        return out;
    }

    /* ── the preview (a read: nothing written), and the same rows as a CSV (logged) ── */

    /** what the officer is told when the preview runs past the portal's read limit */
    static final String NARROW = "Narrow the preview to a programme, a department or one student and read it again; "
            + "a review of a whole department can take a minute.";

    /**
     * The preview (review P17): a read-only transaction, so the portal's read limit (90 s) holds it — it once ran as a write so that its
     * CSV branch could log the export, and a department's REVIEW ran for minutes holding one of the portal's few connections. Past the
     * limit the answer is the portal's QUERY_TOO_LONG problem asking the officer to narrow it (a programme, a department, a student).
     */
    @GetMapping("/preview")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> preview(@RequestParam(required = false) String session, @RequestParam(required = false) String programme,
                                @RequestParam(required = false) String department, @RequestParam(required = false) UUID studentId,
                                @RequestParam(required = false) String mode, @RequestParam(required = false) String format,
                                HttpServletRequest request) {
        if (format != null && !format.isBlank() && !"json".equalsIgnoreCase(format.trim())) {
            // format=csv is the export's own handler (below); any other spelling is not guessed at
            throw new DomainRuleViolation("CRC_FORMAT", "The preview is read as JSON, or as a CSV with format=csv.",
                    new DomainRuleViolation.Remedy("Ask for format=csv, or leave the format out.", "You"));
        }
        String m = mode(mode);
        String ses = sessionOr(session);
        request.setAttribute(AttributedTransactionManager.READ_NARROWING_ATTRIBUTE, NARROW);
        List<Map<String, Object>> rows = previewRows(ses, programme, department, studentId, m);
        Map<String, Object> sc = new LinkedHashMap<>();
        sc.put("session", ses);
        sc.put("programme", blank(programme));
        sc.put("department", blank(department));
        sc.put("studentId", studentId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("mode", m);
        out.put("session", ses);
        out.put("scope", sc);
        out.put("rows", rows);
        out.put("total", rows.size());
        out.put("counts", counts(rows));
        out.put("may", may());
        return out;
    }

    /** the same rows as a CSV, its download logged (platform.log_export): its own handler on the same address — the rows read in a
     *  read-only transaction (the read limit holds it, as the JSON read), then the download logged in a short write of its own */
    @GetMapping(path = "/preview", params = "format=csv")
    @PreAuthorize(READERS)
    ResponseEntity<byte[]> previewCsv(@RequestParam(required = false) String session, @RequestParam(required = false) String programme,
                                      @RequestParam(required = false) String department, @RequestParam(required = false) UUID studentId,
                                      @RequestParam(required = false) String mode, HttpServletRequest request) {
        String m = mode(mode);
        request.setAttribute(AttributedTransactionManager.READ_NARROWING_ATTRIBUTE, NARROW);
        String ses = read.execute(s -> sessionOr(session));
        List<Map<String, Object>> rows = read.execute(s -> previewRows(ses, programme, department, studentId, m));
        String name = "carry-over-reconciliation-" + m.toLowerCase(Locale.ROOT) + "-" + (ses == null ? "session" : ses.replace('/', '-')) + ".csv";
        tx.execute(s -> jdbc.sql("""
                SELECT platform.log_export('Carry-over reconciliation — ' || CAST(:mode AS text), 'CSV', CAST(:n AS integer),
                       jsonb_build_object('Mode', CAST(:mode AS text), 'Session', CAST(:ses AS text), 'Programme', CAST(:prog AS text),
                                          'Department', CAST(:dept AS text), 'Student', CAST(:st AS text)),
                       '/api/v1/carry-over-reconciliation/preview', NULL)
                """).param("mode", m).param("n", rows.size()).param("ses", ses, Types.VARCHAR).param("prog", blank(programme), Types.VARCHAR)
                .param("dept", blank(department), Types.VARCHAR).param("st", studentId == null ? null : studentId.toString(), Types.VARCHAR)
                .query().listOfRows());
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .header("Cache-Control", "no-store").body(csv(rows).getBytes(StandardCharsets.UTF_8));
    }

    /** the rows as a CSV: the columns the database gives, in its order, but the record's own ids, each headed in words */
    static String csv(List<Map<String, Object>> rows) {
        StringBuilder out = new StringBuilder("﻿");
        if (rows.isEmpty()) {
            return out.append("No rows\r\n").toString();
        }
        List<String> cols = rows.get(0).keySet().stream().filter(k -> !CSV_SKIP.contains(k)).toList();
        for (int i = 0; i < cols.size(); i++) {
            if (i > 0) out.append(',');
            out.append(cell(header(cols.get(i))));
        }
        out.append("\r\n");
        for (Map<String, Object> r : rows) {
            for (int i = 0; i < cols.size(); i++) {
                if (i > 0) out.append(',');
                Object v = r.get(cols.get(i));
                out.append(cell(v instanceof Map<?, ?> m ? resultWords(m) : v instanceof List<?> ? JSON.writeValueAsString(v) : v));
            }
            out.append("\r\n");
        }
        return out.toString();
    }

    /** the historical result (the preview's result object) in words: the pass that cleared the course, the failure that decided it, or
     *  the transfer clearance; any other object as its JSON */
    static String resultWords(Map<?, ?> m) {
        Object kind = m.get("kind");
        String sitting = m.get("session") == null ? "" : m.get("session") + (m.get("semester") == null ? "" : " semester " + m.get("semester"));
        if ("PASS".equals(kind)) {
            return ("Passed " + sitting + (m.get("courseCode") == null ? "" : " (" + m.get("courseCode") + ")")
                    + (m.get("grade") == null ? "" : ", grade " + m.get("grade")) + (m.get("total") == null ? "" : ", total " + m.get("total"))).trim();
        }
        if ("FAIL".equals(kind)) {
            String marks = m.get("ca") == null && m.get("exam") == null ? "" : " (CA " + m.get("ca") + " + exam " + m.get("exam") + ")";
            return ("ABSENT".equals(m.get("outcome")) ? "Absent " + sitting : ("Failed " + sitting + (m.get("grade") == null ? "" : ", grade " + m.get("grade"))
                    + (m.get("total") == null ? "" : ", total " + m.get("total")) + marks)).trim();
        }
        if ("TRANSFER".equals(kind)) {
            return "Cleared by the transfer" + (m.get("clearanceRef") == null ? "" : " " + m.get("clearanceRef"));
        }
        return JSON.writeValueAsString(m);
    }

    /** a column's heading: the owner's words where the column is one of theirs, else its name in words */
    static String header(String column) {
        return switch (column) {
            case "student_name", "name", "student" -> "Student";
            case "matric_no", "matric" -> "Matric no";
            case "course_code" -> "Course code";
            case "code_as_taken" -> "Code as taken";
            case "title" -> "Title as taken";
            case "first_failed_in" -> "Originally failed in";
            case "failed_in" -> "Last failed in";
            case "programme_code" -> "Programme";
            case "session" -> "Registration session";
            case "semester" -> "Registration semester";
            case "registration_status" -> "Registration status";
            case "entry_type" -> "Entry type";
            case "entry_status" -> "Entry status";
            case "result" -> "Historical result";
            case "carry_state" -> "Carry state";
            case "action" -> "Proposed action";
            case "review_kind" -> "Review kind";
            case "reason" -> "Reason";
            case "fee_note" -> "Fee note";
            default -> {
                String w = column.replace('_', ' ').trim();
                yield w.isEmpty() ? column : Character.toUpperCase(w.charAt(0)) + w.substring(1);
            }
        };
    }

    /** a CSV cell as the house writes one: quoted when it holds a comma, a quote or a line break; a text starting =, +, - or @ kept
     *  from a spreadsheet's formula reading */
    static String cell(Object v) {
        if (v == null) return "";
        String s = String.valueOf(v);
        if (!(v instanceof Number) && !s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0) {
            s = "'" + s;
        }
        boolean quote = s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\r') >= 0 || s.indexOf('\n') >= 0;
        return quote ? "\"" + s.replace("\"", "\"\"") + "\"" : s;
    }

    /* ── a batch prepared (the ENTRIES preview of the scope, kept as it stood) ── */

    @PostMapping("/prepare")
    @PreAuthorize(DECIDERS)
    Map<String, Object> prepare(@Valid @RequestBody PrepareIn body) {
        String ses = blank(body.session());
        if (ses != null && !ses.matches("[0-9]{4}/[0-9]{4}")) {
            throw new DomainRuleViolation("CRC_SESSION", "A session is named YYYY/YYYY.", new DomainRuleViolation.Remedy("Choose the session.", "You"));
        }
        return DeadlockRetry.inTransaction(tx, () -> {
            jdbc.sql("SET LOCAL jit = off").update();
            return object(jdbc.sql("""
                    SELECT registration.carryover_reconcile_prepare(CAST(:ses AS text), CAST(:prog AS text), CAST(:dept AS text), CAST(:st AS uuid),
                                                                    CAST(:note AS text))::text
                    """).param("ses", ses, Types.VARCHAR).param("prog", blank(body.programme()), Types.VARCHAR)
                    .param("dept", blank(body.department()), Types.VARCHAR).param("st", body.studentId(), Types.OTHER)
                    .param("note", blank(body.note()), Types.VARCHAR).query(String.class).single());
        });
    }

    /* ── the batches, newest first ── */

    @GetMapping("/batches")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> batches(@RequestParam(defaultValue = "50") int limit, @RequestParam(defaultValue = "0") int offset) {
        int per = Math.max(1, Math.min(limit, 200));
        List<Map<String, Object>> rows = list(jdbc.sql("""
                SELECT coalesce(json_agg(row_to_json(x) ORDER BY x.ordinality), '[]'::json)::text
                  FROM registration.carryover_reconcile_batches(CAST(:l AS integer), CAST(:o AS integer)) WITH ORDINALITY x
                """).param("l", per).param("o", Math.max(0, offset)).query(String.class).single())
                .stream().map(r -> { Map<String, Object> m = new LinkedHashMap<>(r); m.remove("ordinality"); return m; }).toList();
        // every row carries the count of all the batches (the function's total): said once, beside the page
        Object total = rows.isEmpty() ? null : rows.get(0).get("total");
        rows = rows.stream().map(r -> { Map<String, Object> m = new LinkedHashMap<>(r); m.remove("total"); return m; }).toList();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", rows);
        out.put("total", total instanceof Number n ? Long.valueOf(n.longValue()) : rows.isEmpty() && offset <= 0 ? Long.valueOf(0L) : null);
        out.put("limit", per);
        out.put("offset", Math.max(0, offset));
        out.put("may", may());
        return out;
    }

    /* ── one batch, with its rows ── */

    @GetMapping("/batches/{id}")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> batch(@PathVariable UUID id) {
        String b = jdbc.sql("""
                SELECT (to_jsonb(b) || jsonb_build_object('prepared_by_name', helpdesk.person_name(b.prepared_by),
                                                         'applied_by_name', helpdesk.person_name(b.applied_by),
                                                         'cancelled_by_name', helpdesk.person_name(b.cancelled_by)))::text
                  FROM registration.carryover_reconcile_batch b WHERE b.id = :id
                """).param("id", id).query(String.class).optional().orElse(null);
        if (b == null) throw new NotFound("carry-over reconciliation batch", id.toString());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("batch", object(b));
        out.put("rows", list(jdbc.sql("""
                SELECT coalesce(json_agg(row_to_json(x) ORDER BY x.ordinality), '[]'::json)::text
                  FROM registration.carryover_reconcile_rows(:id) WITH ORDINALITY x
                """).param("id", id).query(String.class).single())
                .stream().map(r -> { Map<String, Object> m = new LinkedHashMap<>(r); m.remove("ordinality"); return m; }).toList());
        out.put("may", may());
        return out;
    }

    /* ── applied by a second officer, or cancelled ── */

    /** a batch that is not there is answered not found (the database's own refusal, CRC_NO_BATCH, is the last word on a race) */
    private void exists(UUID id) {
        if (!jdbc.sql("SELECT EXISTS (SELECT 1 FROM registration.carryover_reconcile_batch WHERE id = :id)").param("id", id).query(Boolean.class).single()) {
            throw new NotFound("carry-over reconciliation batch", id.toString());
        }
    }

    @PostMapping("/batches/{id}/apply")
    @PreAuthorize(DECIDERS)
    Map<String, Object> apply(@PathVariable UUID id) {
        exists(id);
        return DeadlockRetry.inTransaction(tx, () -> {
            jdbc.sql("SET LOCAL jit = off").update();
            return object(jdbc.sql("SELECT registration.carryover_reconcile_apply(:id)::text").param("id", id).query(String.class).single());
        });
    }

    @PostMapping("/batches/{id}/cancel")
    @PreAuthorize(DECIDERS)
    Map<String, Object> cancel(@PathVariable UUID id, @Valid @RequestBody(required = false) CancelIn body) {
        exists(id);
        return DeadlockRetry.inTransaction(tx, () -> object(jdbc.sql("SELECT registration.carryover_reconcile_cancel(:id, CAST(:r AS text))::text")
                .param("id", id).param("r", body == null ? null : blank(body.reason()), Types.VARCHAR).query(String.class).single()));
    }
}
