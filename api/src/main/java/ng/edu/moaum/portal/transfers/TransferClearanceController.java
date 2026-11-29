package ng.edu.moaum.portal.transfers;

import java.nio.charset.StandardCharsets;
import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;
import ng.edu.moaum.portal.shared.OfficeScope;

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
 * V789: Transfer carry-over clearance. A student transferred to another department or programme for academic underperformance, with
 * the level stepped down, no longer registers the carry-overs of the former department: each completed transfer (an effected
 * inter-departmental transfer, a completed academic-transfer swap, a restored transfer) is a clearance (registration.transfer_clearance,
 * TCL/YYYY/NNNNNN) that applies once two facts are recorded — the ground, with the Senate or committee reference, and the step-down —
 * and lists the former department's courses it cleared and those it kept (the new programme's own, General Studies, the ones for review).
 * Results, grades, GPA and CGPA are never changed.
 *
 * <p>The desk: the list by tab (needs review, cleared, not cleared by this rule, revoked, all) and its counts, one clearance with every
 * fact behind it, the classification (previewed first), corrections of a course, revocation, carrying forward to the student's current
 * programme, the re-check and the CSV of the list (logged). The Academic Office, the Registrar, the Deputy Registrar and the Super
 * Administrator decide; the Director of ICT reads everything, runs the re-check (which applies only what officers have recorded) and asks
 * for a correction, which an academic office decides — never the officer who asked. A Head of Department and a Dean read the transfers
 * from or into their department or faculty. Every rule is the database's (registration.transfer_clearance_*); a write runs in a
 * transaction of its own, run again on a passing clash (DeadlockRetry).
 */
@RestController
@RequestMapping("/api/v1/transfer-clearances")
class TransferClearanceController {

    static final String READERS = "hasAnyAuthority('OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super','OFFICE_ict','OFFICE_hod','OFFICE_dean')";
    static final String DECIDERS = "hasAnyAuthority('OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super')";
    static final String REQUESTERS = "hasAnyAuthority('OFFICE_ict','OFFICE_super')";
    static final String RECHECKERS = "hasAnyAuthority('OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super','OFFICE_ict')";
    /** the offices that record a ground and decide a clearance (also read by the transfer doors: TransferBatchController) */
    static final Set<String> CLASSIFIERS = Set.of("academic", "registrar", "dregistrar", "super");
    static final Set<String> REQUEST_OFFICES = Set.of("ict", "super");
    static final Set<String> RECHECK_OFFICES = Set.of("academic", "registrar", "dregistrar", "super", "ict");
    static final List<String> TABS = List.of("REVIEW", "CLEARED", "NOT_ELIGIBLE", "REVOKED", "ALL");
    /** the CSV's rows at most; one more is asked for, so a longer list is refused rather than cut */
    static final int EXPORT_ROWS = 5000;
    /** Appendix B's header line, written as it is */
    static final String CSV_HEADER = "Student,Matric no,Former department,New department,Former programme,New programme,Previous level,New level,"
            + "Step-down recorded by,Reason for transfer,Transfer's own reason,Approval reference,Transfer reference,Transfer approval,Effective session,"
            + "Effective semester,Carry-overs identified,Cleared,Kept (new programme),Kept (GST/EPS),For review,Restored,Courses cleared,Applied on,"
            + "Ground recorded by,Applied by,Clearance status";
    /** V5's columns, in the header's order */
    static final List<String> CSV_COLUMNS = List.of("student", "matric_no", "former_department", "new_department", "former_programme", "new_programme",
            "previous_level", "new_level", "step_down_recorded_by", "reason_for_transfer", "transfers_own_reason", "approval_reference", "transfer_reference",
            "transfer_approval", "effective_session", "effective_semester", "carry_overs_identified", "cleared", "kept_new_programme", "kept_general",
            "for_review", "restored", "courses_cleared", "applied_on", "ground_recorded_by", "applied_by", "clearance_status");

    private final JdbcClient jdbc;
    private final OfficeScope scope;
    private final TransactionTemplate tx;

    TransferClearanceController(JdbcClient jdbc, OfficeScope scope, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.scope = scope;
        this.tx = new TransactionTemplate(transactions);
    }

    /* ── the bodies ── */

    /** the classification (and its preview): the ground with the reference and the note, the step-down's basis where an officer states
     *  it (a level decision, or the approval document's levels), the effective period where an officer corrects it, and the state the
     *  officer read (a clearance moved on since is refused, TCL_STATE_MOVED) */
    public record ClassifyIn(@Pattern(regexp = "UNDERPERFORMANCE|OTHER") String ground, @Size(max = 120) String reference, @Size(max = 600) String note,
                             @Pattern(regexp = "LEVEL_DECISION|APPROVAL_DOCUMENT") String levelBasis, UUID levelDecisionId,
                             @Min(100) @Max(600) Integer previousLevel, @Min(100) @Max(600) Integer newLevel,
                             @Min(1) @Max(2) Integer effectiveSemester, @Pattern(regexp = "^[0-9]{4}/[0-9]{4}$") String effectiveSession,
                             @Size(max = 20) String expectedState) {
    }

    /** up to 200 clearances classified in one press with one ground, reference and note (a Senate minute listing students) */
    public record ClassifyManyIn(List<UUID> ids, @Pattern(regexp = "UNDERPERFORMANCE|OTHER") String ground, @Size(max = 120) String reference,
                                 @Size(max = 600) String note) {
    }

    public record ReasonIn(@Size(max = 600) String reason) {
    }

    /** the Director of ICT's request: clear or restore a course, revoke the clearance, or ask an officer to look at it again */
    public record RequestIn(@Pattern(regexp = "CLEAR_COURSE|RESTORE_COURSE|REVOKE|LOOK_AGAIN") String action, @Size(max = 40) String courseCode,
                            @Size(max = 600) String reason) {
    }

    public record DecideIn(@NotNull Boolean approve, @Size(max = 600) String note) {
    }

    /** the re-check: a dry run (what it would do, nothing written) unless dryRun is false; one student's clearances or every one */
    public record SweepIn(Boolean dryRun, UUID studentId) {
    }

    /* ── helpers ── */

    private static String office() {
        return AuditContextHolder.current().map(c -> c.actorOffice()).orElse("");
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String tab(String tab) {
        String t = tab == null || tab.isBlank() ? "REVIEW" : tab.trim().toUpperCase();
        return TABS.contains(t) ? t : "REVIEW";
    }

    /** what the acting office may do on the desk: record the ground (and correct, revoke, carry forward), ask for a correction, re-check */
    private static Map<String, Object> may() {
        String o = office();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("classify", CLASSIFIERS.contains(o));
        m.put("correct", CLASSIFIERS.contains(o));
        m.put("request", REQUEST_OFFICES.contains(o));
        m.put("recheck", RECHECK_OFFICES.contains(o));
        return m;
    }

    private static Map<String, Object> json(String text) {
        return TransferGround.json(text);
    }

    private static List<Object> jsonList(String text) {
        if (text == null || text.isBlank()) return List.of();
        List<Object> l = JSON.readValue(text, new tools.jackson.core.type.TypeReference<List<Object>>() { });
        return l == null ? List.of() : l;
    }

    private static final tools.jackson.databind.ObjectMapper JSON = new tools.jackson.databind.ObjectMapper();

    /** a Head of Department reads the transfers from or into the department, a Dean those from or into the faculty: one outside is
     *  refused TCL_SCOPE. An office the scope does not bound passes. A clearance that is not there is left to the caller (a GET answers
     *  not found, an act the database's TCL_NOT_FOUND) */
    private void inScope(UUID id) {
        OfficeScope.Bound b = scope.bound(null, null, null);
        if (b.fac() == null && b.dept() == null && b.prog() == null) {
            return;
        }
        Map<String, Object> c = jdbc.sql("""
                SELECT from_dept, to_dept, from_faculty, to_faculty, from_programme, to_programme, transfer_to_programme
                  FROM registration.transfer_clearance WHERE id = :id
                """).param("id", id).query().listOfRows().stream().findFirst().orElse(null);
        if (c == null) {
            return;
        }
        boolean ok;
        String where;
        if (b.dept() != null) {
            where = "department";
            ok = same(b.dept(), c.get("from_dept")) || same(b.dept(), c.get("to_dept"));
        } else if (b.fac() != null) {
            where = "faculty";
            ok = same(b.fac(), c.get("from_faculty")) || same(b.fac(), c.get("to_faculty"));
        } else {
            where = "programme";
            ok = true;
        }
        if (ok && b.prog() != null) {
            ok = same(b.prog(), c.get("from_programme")) || same(b.prog(), c.get("to_programme")) || same(b.prog(), c.get("transfer_to_programme"));
        }
        if (!ok) {
            throw new DomainRuleViolation("TCL_SCOPE", "That transfer is not in your " + where + ".",
                    new DomainRuleViolation.Remedy("Choose a transfer of your own " + where + "; your office bounds what you see.", "You"));
        }
    }

    private static boolean same(String mine, Object theirs) {
        return theirs != null && mine.equalsIgnoreCase(String.valueOf(theirs));
    }

    /** the list's rows (V1) for a page, each as JSON gives it (the flags a list), and the total the function counts */
    private record Page(List<Object> rows, long total) {
    }

    private Page page(String tab, String q, OfficeScope.Bound b, String session, int limit, int offset) {
        Map<String, Object> r = jdbc.sql("""
                SELECT coalesce(jsonb_agg(to_jsonb(x) - 'total' - 'ordinality' ORDER BY x.ordinality), '[]'::jsonb)::text AS rows, max(x.total) AS total
                  FROM registration.transfer_clearance_list(CAST(:tab AS text), CAST(:q AS text), CAST(:fac AS text), CAST(:dept AS text), CAST(:prog AS text),
                                                            CAST(:ses AS text), CAST(:limit AS integer), CAST(:offset AS integer)) WITH ORDINALITY x
                """).param("tab", tab).param("q", blank(q), Types.VARCHAR).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR)
                .param("prog", b.prog(), Types.VARCHAR).param("ses", blank(session), Types.VARCHAR).param("limit", limit).param("offset", offset)
                .query().singleRow();
        Object total = r.get("total");
        return new Page(jsonList(String.valueOf(r.get("rows"))), total instanceof Number n ? n.longValue() : -1);
    }

    /* ── A1: the list ── */

    @GetMapping
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> list(@RequestParam(required = false) String tab, @RequestParam(required = false) String q,
                             @RequestParam(required = false) String fac, @RequestParam(required = false) String dept,
                             @RequestParam(required = false) String prog, @RequestParam(required = false) String session,
                             @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
        OfficeScope.Bound b = scope.bound(fac, dept, prog);
        String t = tab(tab);
        int per = Math.max(1, Math.min(size, 200));
        int from = Math.max(0, page) * per;
        Page p = page(t, q, b, session, per, from);
        long total = p.total();
        if (total < 0) {
            // a page past the end: the total read from the first row
            Page first = from == 0 ? p : page(t, q, b, session, 1, 0);
            total = Math.max(0, first.total());
        }
        Map<String, Object> counts = new LinkedHashMap<>();
        for (String k : TABS) counts.put(k, 0L);
        for (Map<String, Object> c : jdbc.sql("""
                SELECT tab, n FROM registration.transfer_clearance_counts(CAST(:fac AS text), CAST(:dept AS text), CAST(:prog AS text), CAST(:ses AS text))
                """).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR).param("prog", b.prog(), Types.VARCHAR)
                .param("ses", blank(session), Types.VARCHAR).query().listOfRows()) {
            counts.put(String.valueOf(c.get("tab")), c.get("n"));
        }
        Map<String, Object> sc = new LinkedHashMap<>();
        sc.put("fac", b.fac());
        sc.put("dept", b.dept());
        sc.put("prog", b.prog());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", p.rows());
        out.put("total", total);
        out.put("counts", counts);
        out.put("tab", t);
        out.put("page", Math.max(0, page));
        out.put("size", per);
        out.put("scope", sc);
        out.put("may", may());
        return out;
    }

    /* ── A12: the requests (before /{id}, which would otherwise read "requests" as an id) ── */

    @GetMapping("/requests")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> requests(@RequestParam(required = false) String state, @RequestParam(required = false) String fac,
                                 @RequestParam(required = false) String dept, @RequestParam(required = false) String prog) {
        OfficeScope.Bound b = scope.bound(fac, dept, prog);
        String st = state == null || state.isBlank() ? "PENDING" : state.trim().toUpperCase();
        String text = jdbc.sql("""
                SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.requested_at DESC), '[]'::jsonb)::text FROM (
                    SELECT q.id, q.ref, q.clearance_id, c.ref AS clearance_ref, s.surname || ', ' || s.other_names AS student_name,
                           coalesce(s.matric_no, s.admission_no) AS matric_no, q.action, q.course_code, q.reason, q.state,
                           -- review C18: who asked, so the desk offers Approve and Decline only on another officer's request and Withdraw
                           -- only on the officer's own (the database refuses the rest: TCL_REQUEST_OWN, TCL_REQUEST_NOT_YOURS)
                           q.requested_by, helpdesk.person_name(q.requested_by) AS requested_by_name, q.requested_office, q.requested_at,
                           helpdesk.person_name(q.decided_by) AS decided_by_name, q.decided_at, q.decision_note
                      FROM registration.transfer_clearance_request q
                      JOIN registration.transfer_clearance c ON c.id = q.clearance_id
                      JOIN people.student s ON s.id = q.student_id
                     WHERE (CAST(:st AS text) = 'ALL' OR q.state = CAST(:st AS text))
                       AND (CAST(:fac AS text) IS NULL OR upper(CAST(:fac AS text)) IN (upper(c.from_faculty), upper(c.to_faculty)))
                       AND (CAST(:dept AS text) IS NULL OR upper(CAST(:dept AS text)) IN (upper(c.from_dept), upper(c.to_dept)))
                       AND (CAST(:prog AS text) IS NULL OR upper(CAST(:prog AS text)) IN (upper(c.from_programme), upper(c.to_programme), upper(c.transfer_to_programme)))
                     ORDER BY q.requested_at DESC LIMIT 500) x
                """).param("st", st).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR).param("prog", b.prog(), Types.VARCHAR)
                .query(String.class).single();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", jsonList(text));
        out.put("may", may());
        return out;
    }

    /* ── A14: the list as a CSV, logged ── */

    @GetMapping("/export")
    @PreAuthorize(READERS)
    @Transactional
    ResponseEntity<byte[]> export(@RequestParam(required = false) String tab, @RequestParam(required = false) String q,
                                  @RequestParam(required = false) String fac, @RequestParam(required = false) String dept,
                                  @RequestParam(required = false) String prog, @RequestParam(required = false) String session) {
        OfficeScope.Bound b = scope.bound(fac, dept, prog);
        String t = tab(tab);
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT * FROM registration.transfer_clearance_export(CAST(:tab AS text), CAST(:q AS text), CAST(:fac AS text), CAST(:dept AS text),
                                                                    CAST(:prog AS text), CAST(:ses AS text), CAST(:limit AS integer))
                """).param("tab", t).param("q", blank(q), Types.VARCHAR).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR)
                .param("prog", b.prog(), Types.VARCHAR).param("ses", blank(session), Types.VARCHAR).param("limit", EXPORT_ROWS + 1).query().listOfRows();
        if (rows.size() > EXPORT_ROWS) {
            throw new DomainRuleViolation("TCL_EXPORT_SIZE", "More than 5,000 rows: filter the list before downloading.",
                    new DomainRuleViolation.Remedy("Choose a session, faculty or department.", "You"));
        }
        StringBuilder csv = new StringBuilder("﻿").append(CSV_HEADER).append("\r\n");
        for (Map<String, Object> r : rows) {
            for (int i = 0; i < CSV_COLUMNS.size(); i++) {
                if (i > 0) csv.append(',');
                csv.append(cell(r.get(CSV_COLUMNS.get(i))));
            }
            csv.append("\r\n");
        }
        jdbc.sql("""
                SELECT platform.log_export('Transfer carry-over clearance — ' || CAST(:tab AS text), 'CSV', CAST(:n AS integer),
                       jsonb_build_object('Tab', CAST(:tab AS text), 'Session', CAST(:ses AS text), 'Faculty', CAST(:fac AS text),
                                          'Department', CAST(:dept AS text), 'Programme', CAST(:prog AS text)),
                       '/api/v1/transfer-clearances/export', NULL)
                """).param("tab", t).param("n", rows.size()).param("ses", blank(session), Types.VARCHAR).param("fac", b.fac(), Types.VARCHAR)
                .param("dept", b.dept(), Types.VARCHAR).param("prog", b.prog(), Types.VARCHAR).query().listOfRows();
        String name = "transfer-carry-over-clearance-" + t.toLowerCase().replace('_', '-') + ".csv";
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .header("Cache-Control", "no-store").body(csv.toString().getBytes(StandardCharsets.UTF_8));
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

    /* ── A2: one clearance ── */

    @GetMapping("/{id}")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> one(@PathVariable UUID id) {
        boolean there = jdbc.sql("SELECT EXISTS (SELECT 1 FROM registration.transfer_clearance WHERE id = :id)").param("id", id).query(Boolean.class).single();
        if (!there) throw new NotFound("transfer clearance", id.toString());
        inScope(id);
        Map<String, Object> out = json(jdbc.sql("SELECT registration.transfer_clearance_detail(:id)::text").param("id", id).query(String.class).optional().orElse(null));
        out.put("may", may());
        return out;
    }

    /* ── A3: the classification previewed (a read: nothing written) ── */

    @PostMapping("/{id}/preview")
    @PreAuthorize(DECIDERS)
    @Transactional(readOnly = true)
    Map<String, Object> preview(@PathVariable UUID id, @Valid @RequestBody ClassifyIn body) {
        inScope(id);
        return json(jdbc.sql("""
                SELECT registration.transfer_clearance_preview(:id, CAST(:g AS text), CAST(:r AS text), CAST(:n AS text), CAST(:basis AS text),
                       CAST(:dec AS uuid), CAST(:prev AS integer), CAST(:new AS integer), CAST(:sem AS integer), CAST(:ses AS text))::text
                """).param("id", id).param("g", blank(body.ground()), Types.VARCHAR).param("r", blank(body.reference()), Types.VARCHAR)
                .param("n", blank(body.note()), Types.VARCHAR).param("basis", blank(body.levelBasis()), Types.VARCHAR)
                .param("dec", body.levelDecisionId(), Types.OTHER).param("prev", body.previousLevel(), Types.INTEGER).param("new", body.newLevel(), Types.INTEGER)
                .param("sem", body.effectiveSemester(), Types.INTEGER).param("ses", blank(body.effectiveSession()), Types.VARCHAR)
                .query(String.class).single());
    }

    /* ── A4: the classification recorded ── */

    @PostMapping("/{id}/classify")
    @PreAuthorize(DECIDERS)
    Map<String, Object> classify(@PathVariable UUID id, @Valid @RequestBody ClassifyIn body) {
        return DeadlockRetry.inTransaction(tx, () -> {
            inScope(id);
            return json(jdbc.sql("""
                    SELECT registration.transfer_clearance_classify(:id, CAST(:g AS text), CAST(:r AS text), CAST(:n AS text), CAST(:basis AS text),
                           CAST(:dec AS uuid), CAST(:prev AS integer), CAST(:new AS integer), CAST(:sem AS integer), CAST(:exp AS text), 'REVIEW',
                           CAST(:ses AS text))::text
                    """).param("id", id).param("g", blank(body.ground()), Types.VARCHAR).param("r", blank(body.reference()), Types.VARCHAR)
                    .param("n", blank(body.note()), Types.VARCHAR).param("basis", blank(body.levelBasis()), Types.VARCHAR)
                    .param("dec", body.levelDecisionId(), Types.OTHER).param("prev", body.previousLevel(), Types.INTEGER).param("new", body.newLevel(), Types.INTEGER)
                    .param("sem", body.effectiveSemester(), Types.INTEGER).param("exp", blank(body.expectedState()), Types.VARCHAR)
                    .param("ses", blank(body.effectiveSession()), Types.VARCHAR)
                    .query(String.class).single());
        });
    }

    /* ── A5: many classified at once, each on its own ── */

    @PostMapping("/classify")
    @PreAuthorize(DECIDERS)
    Map<String, Object> classifyMany(@Valid @RequestBody ClassifyManyIn body) {
        List<UUID> ids = body.ids() == null ? List.of() : body.ids().stream().filter(java.util.Objects::nonNull).distinct().toList();
        if (ids.isEmpty() || ids.size() > 200) {
            throw new DomainRuleViolation("TCL_BULK_SIZE", "up to 200 transfers are recorded at once",
                    new DomainRuleViolation.Remedy("Tick between 1 and 200 transfers.", "You"));
        }
        // the deciding offices are bound by no department or faculty, so no transfer is outside their scope
        return DeadlockRetry.inTransaction(tx, () -> json(jdbc.sql("""
                SELECT registration.transfer_clearance_classify_many(CAST(:ids AS uuid[]), CAST(:g AS text), CAST(:r AS text), CAST(:n AS text))::text
                """).param("ids", ids.stream().map(UUID::toString).toArray(String[]::new), Types.ARRAY)
                .param("g", blank(body.ground()), Types.VARCHAR).param("r", blank(body.reference()), Types.VARCHAR).param("n", blank(body.note()), Types.VARCHAR)
                .query(String.class).single()));
    }

    /* ── A6, A7: a course cleared by an officer, or its obligation restored ── */

    @PostMapping("/{id}/courses/{code}/clear")
    @PreAuthorize(DECIDERS)
    Map<String, Object> clearCourse(@PathVariable UUID id, @PathVariable String code, @Valid @RequestBody ReasonIn body) {
        return correct(id, code, "CLEAR", body);
    }

    @PostMapping("/{id}/courses/{code}/restore")
    @PreAuthorize(DECIDERS)
    Map<String, Object> restoreCourse(@PathVariable UUID id, @PathVariable String code, @Valid @RequestBody ReasonIn body) {
        return correct(id, code, "RESTORE", body);
    }

    private Map<String, Object> correct(UUID id, String code, String action, ReasonIn body) {
        return DeadlockRetry.inTransaction(tx, () -> {
            inScope(id);
            return json(jdbc.sql("SELECT registration.transfer_clearance_correct(:id, CAST(:c AS text), CAST(:a AS text), CAST(:r AS text), NULL)::text")
                    .param("id", id).param("c", code == null ? null : code.trim(), Types.VARCHAR).param("a", action)
                    .param("r", body == null ? null : blank(body.reason()), Types.VARCHAR).query(String.class).single());
        });
    }

    /* ── A8: revoked ── */

    @PostMapping("/{id}/revoke")
    @PreAuthorize(DECIDERS)
    Map<String, Object> revoke(@PathVariable UUID id, @Valid @RequestBody ReasonIn body) {
        return DeadlockRetry.inTransaction(tx, () -> {
            inScope(id);
            return json(jdbc.sql("SELECT registration.transfer_clearance_revoke(:id, CAST(:r AS text), NULL)::text")
                    .param("id", id).param("r", blank(body.reason()), Types.VARCHAR).query(String.class).single());
        });
    }

    /* ── A15: carried forward to the student's current programme ── */

    @PostMapping("/{id}/carry-forward")
    @PreAuthorize(DECIDERS)
    Map<String, Object> carryForward(@PathVariable UUID id, @Valid @RequestBody ReasonIn body) {
        return DeadlockRetry.inTransaction(tx, () -> {
            inScope(id);
            return json(jdbc.sql("SELECT registration.transfer_clearance_carry_forward(:id, CAST(:r AS text))::text")
                    .param("id", id).param("r", blank(body.reason()), Types.VARCHAR).query(String.class).single());
        });
    }

    /* ── A9, A10, A11: the Director of ICT asks, an academic office decides ── */

    @PostMapping("/{id}/requests")
    @PreAuthorize(REQUESTERS)
    Map<String, Object> request(@PathVariable UUID id, @Valid @RequestBody RequestIn body) {
        String ref = DeadlockRetry.inTransaction(tx, () -> {
            inScope(id);
            return jdbc.sql("SELECT registration.transfer_clearance_request(:id, CAST(:a AS text), CAST(:c AS text), CAST(:r AS text))")
                    .param("id", id).param("a", blank(body.action()), Types.VARCHAR).param("c", blank(body.courseCode()), Types.VARCHAR)
                    .param("r", blank(body.reason()), Types.VARCHAR).query(String.class).single();
        });
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ref", ref);
        return out;
    }

    @PostMapping("/requests/{requestId}/decide")
    @PreAuthorize(DECIDERS)
    Map<String, Object> decide(@PathVariable UUID requestId, @Valid @RequestBody DecideIn body) {
        return DeadlockRetry.inTransaction(tx, () -> json(jdbc.sql("SELECT registration.transfer_clearance_decide_request(:id, :a, CAST(:n AS text))::text")
                .param("id", requestId).param("a", body.approve()).param("n", blank(body.note()), Types.VARCHAR).query(String.class).single()));
    }

    @PostMapping("/requests/{requestId}/withdraw")
    @PreAuthorize(REQUESTERS)
    Map<String, Object> withdraw(@PathVariable UUID requestId, @Valid @RequestBody ReasonIn body) {
        return DeadlockRetry.inTransaction(tx, () -> json(jdbc.sql("SELECT registration.transfer_clearance_withdraw_request(:id, CAST(:r AS text))::text")
                .param("id", requestId).param("r", blank(body.reason()), Types.VARCHAR).query(String.class).single()));
    }

    /* ── A13: the re-check ── */

    @PostMapping("/sweep")
    @PreAuthorize(RECHECKERS)
    Map<String, Object> sweep(@Valid @RequestBody(required = false) SweepIn body) {
        boolean dry = body == null || body.dryRun() == null || body.dryRun();
        UUID student = body == null ? null : body.studentId();
        return DeadlockRetry.inTransaction(tx, () -> json(jdbc.sql("SELECT registration.transfer_clearance_sweep(:dry, CAST(:s AS uuid))::text")
                .param("dry", dry).param("s", student, Types.OTHER).query(String.class).single()));
    }
}
