package ng.edu.moaum.portal.summer;

import static ng.edu.moaum.portal.summer.SummerAccess.READERS;
import static ng.edu.moaum.portal.summer.SummerAccess.SETTERS;
import static ng.edu.moaum.portal.summer.SummerAccess.nz;

import java.nio.charset.StandardCharsets;
import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * V793 — electives in the Summer Semester: what the Academic Office sets (whether the Summer offers electives, its credit-unit maximum,
 * the courses allowed or denied for a programme, department, faculty or the University at a level, the Total Credit Earned a programme
 * requires) and the report that holds the electives apart from every other course. The rules are the database's
 * (registration.summer_elective_pool, summer_elective_rule_set, summer_set_electives, summer_elective_report,
 * catalogue.set_programme_tce_requirement): this class carries the request to them, holds a reader to the unit the server gives them
 * (a Head of Department's department, a Dean's faculty), and says what the database said. The student's own side is SummerController's
 * (GET /me/summer: the pool and the TCE).
 */
@RestController
class SummerElectivesController {

    private static final List<String> GROUPS = List.of("ALL", "FACULTY", "DEPARTMENT", "PROGRAMME", "LEVEL", "COURSE");

    private final JdbcClient jdbc;
    private final OfficeScope scope;

    SummerElectivesController(JdbcClient jdbc, OfficeScope scope) {
        this.jdbc = jdbc;
        this.scope = scope;
    }

    public record RuleIn(@NotBlank @Size(max = 20) String course, @NotBlank @Pattern(regexp = "^(ALLOW|DENY)$") String effect,
                         @NotBlank @Pattern(regexp = "^(UNIVERSITY|FACULTY|DEPARTMENT|PROGRAMME)$") String scope, @Size(max = 20) String scopeCode,
                         @Min(100) @Max(700) Integer level, @NotBlank @Size(max = 600) String reason) {
    }

    public record Why(@NotBlank @Size(max = 600) String reason) {
    }

    public record SettingsIn(@NotNull Boolean open, @Min(1) @Max(60) Integer maxUnits, @NotBlank @Size(max = 600) String reason) {
    }

    public record TceIn(@NotBlank @Size(max = 10) String programme, @Pattern(regexp = "^(CCMAS|BMAS)?$") String curriculum, @NotNull @Min(1) @Max(400) Integer units,
                        @NotBlank @Size(max = 300) String reference, @NotBlank @Size(max = 600) String reason) {
    }

    /* ── what the Academic Office reads and sets ── */

    /** the Summer's elective controls: the switches (electives open, the credit-unit maximum), the rules that stand and those withdrawn,
     *  and the undergraduate programmes a rule, an offer list or a requirement may name */
    @GetMapping("/api/v1/summer/{session}/{year}/electives")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> controls(@PathVariable String session, @PathVariable String year) {
        OfficeScope.Bound b = SummerAccess.readerBound(scope);
        String s = session + "/" + year;
        Map<String, Object> p = jdbc.sql("SELECT session, electives_open, max_units, max_courses, state FROM registration.summer_period WHERE session = :s")
                .param("s", s).query().listOfRows().stream().findFirst().orElse(null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", s);
        out.put("period", p);
        // the programmes a rule, an offer list and a requirement may name: the undergraduate programmes of the register, and for a reader held to
        // a unit (a Head of Department's department, a Dean's faculty) only those of the unit, as everywhere else on the desk
        out.put("programmes", jdbc.sql("""
                SELECT p.code, p.name FROM ref.programme p LEFT JOIN ref.department d ON d.code = p.dept_code
                 WHERE p.category = 'UNDER GRADUATE' AND NOT coalesce(p.archived, false)
                   AND (cast(:fac AS text) IS NULL OR upper(d.faculty_code) = upper(cast(:fac AS text)))
                   AND (cast(:dept AS text) IS NULL OR upper(p.dept_code) = upper(cast(:dept AS text)))
                   AND (cast(:prog AS text) IS NULL OR upper(p.code) = upper(cast(:prog AS text)))
                 ORDER BY p.name
                """).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR).param("prog", b.prog(), Types.VARCHAR).query().listOfRows());
        out.put("rules", jdbc.sql("""
                SELECT r.id, r.course_code, k.title, k.units, r.effect, r.scope, r.scope_code, r.level, r.reason, r.added_at, r.added_office,
                       r.withdrawn_at, r.withdrawn_reason,
                       CASE r.scope WHEN 'FACULTY' THEN (SELECT f.name FROM ref.faculty f WHERE f.code = r.scope_code)
                                    WHEN 'DEPARTMENT' THEN (SELECT d.name FROM ref.department d WHERE d.code = r.scope_code)
                                    WHEN 'PROGRAMME' THEN (SELECT pr.name FROM ref.programme pr WHERE pr.code = r.scope_code) END AS scope_name
                  FROM registration.summer_elective_rule r JOIN catalogue.course k ON k.code = r.course_code
                 WHERE r.session = :s ORDER BY (r.withdrawn_at IS NOT NULL), r.effect DESC, r.scope, r.scope_code NULLS FIRST, r.course_code
                """).param("s", s).query().listOfRows());
        return out;
    }

    /** the Elective offers of one programme as the Summer reads them (available, denied by a rule, ended, not offered) */
    @GetMapping("/api/v1/summer/{session}/{year}/electives/offered")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    List<Map<String, Object>> offered(@PathVariable String session, @PathVariable String year, @RequestParam String programme) {
        OfficeScope.Bound b = SummerAccess.readerBound(scope, null, null, programme);
        String prog = b.prog() != null ? b.prog() : programme.trim();
        return jdbc.sql("SELECT * FROM registration.summer_elective_offered(:s, :p)").param("s", session + "/" + year).param("p", prog).query().listOfRows();
    }

    @PostMapping("/api/v1/summer/{session}/{year}/electives/rules")
    @PreAuthorize(SETTERS)
    @Transactional
    Map<String, Object> addRule(@PathVariable String session, @PathVariable String year, @Valid @RequestBody RuleIn body) {
        UUID id = jdbc.sql("SELECT registration.summer_elective_rule_set(:s, :c, :e, :sc, :code, :l, :r)")
                .param("s", session + "/" + year).param("c", body.course().trim()).param("e", body.effect()).param("sc", body.scope())
                .param("code", nz(body.scopeCode()), Types.VARCHAR).param("l", body.level(), Types.INTEGER).param("r", body.reason().trim())
                .query(UUID.class).single();
        return Map.of("id", id);
    }

    @PostMapping("/api/v1/summer/{session}/{year}/electives/rules/{id}/withdraw")
    @PreAuthorize(SETTERS)
    @Transactional
    Map<String, Object> withdrawRule(@PathVariable String session, @PathVariable String year, @PathVariable UUID id, @Valid @RequestBody Why body) {
        // a rule belongs to its session: one of another session is no rule of this one
        boolean here = Boolean.TRUE.equals(jdbc.sql("SELECT EXISTS (SELECT 1 FROM registration.summer_elective_rule WHERE id = :id AND session = :s)")
                .param("id", id).param("s", session + "/" + year).query(Boolean.class).single());
        if (!here) {
            throw new ng.edu.moaum.portal.shared.NotFound("Summer elective rule", id.toString());
        }
        jdbc.sql("SELECT registration.summer_elective_rule_withdraw(:id, :r)").param("id", id).param("r", body.reason().trim()).query().listOfRows();
        return Map.of("id", id, "withdrawn", true);
    }

    /** whether the Summer offers electives, and the most credit units a student may hold once one is chosen */
    @PutMapping("/api/v1/summer/{session}/{year}/electives/settings")
    @PreAuthorize(SETTERS)
    @Transactional
    Map<String, Object> settings(@PathVariable String session, @PathVariable String year, @Valid @RequestBody SettingsIn body) {
        jdbc.sql("SELECT registration.summer_set_electives(:s, :o, :m, :r)").param("s", session + "/" + year).param("o", body.open())
                .param("m", body.maxUnits(), Types.INTEGER).param("r", body.reason().trim()).query().listOfRows();
        return controls(session, year);
    }

    /* ── the Total Credit Earned a programme requires ── */

    @GetMapping("/api/v1/summer/tce-requirements")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    List<Map<String, Object>> tceRequirements() {
        SummerAccess.readerBound(scope);
        return jdbc.sql("""
                SELECT r.id, r.programme_code, p.name AS programme, r.curriculum, r.tce_units, r.reference, r.set_at, r.set_office
                  FROM catalogue.programme_tce_requirement r JOIN ref.programme p ON p.code = r.programme_code ORDER BY p.name, r.curriculum NULLS FIRST
                """).query().listOfRows();
    }

    @PutMapping("/api/v1/summer/tce-requirements")
    @PreAuthorize(SETTERS)
    @Transactional
    Map<String, Object> setTce(@Valid @RequestBody TceIn body) {
        UUID id = jdbc.sql("SELECT catalogue.set_programme_tce_requirement(:p, :c, :u, :ref, :r)").param("p", body.programme().trim())
                .param("c", nz(body.curriculum()), Types.VARCHAR).param("u", body.units()).param("ref", body.reference().trim()).param("r", body.reason().trim())
                .query(UUID.class).single();
        return Map.of("id", id);
    }

    /** a recorded requirement removed, with a reason (the audit trail keeps what it was) */
    @PostMapping("/api/v1/summer/tce-requirements/{id}/remove")
    @PreAuthorize(SETTERS)
    @Transactional
    Map<String, Object> clearTce(@PathVariable UUID id, @Valid @RequestBody Why body) {
        jdbc.sql("SELECT catalogue.clear_programme_tce_requirement(:id, :r)").param("id", id).param("r", body.reason().trim()).query().listOfRows();
        return Map.of("id", id, "removed", true);
    }

    /* ── the report: electives and every other course apart ── */

    private List<Map<String, Object>> rows(String s, String group, OfficeScope.Bound b, Integer level) {
        return jdbc.sql("SELECT * FROM registration.summer_elective_report(:s, :g, :fac, :dept, :prog, :level)")
                .param("s", s).param("g", group).param("fac", b.fac(), Types.VARCHAR).param("dept", b.dept(), Types.VARCHAR)
                .param("prog", b.prog(), Types.VARCHAR).param("level", level, Types.INTEGER).query().listOfRows();
    }

    private static String group(String group) {
        String g = group == null || group.isBlank() ? "ALL" : group.trim().toUpperCase();
        if (!GROUPS.contains(g)) {
            throw new DomainRuleViolation("SUMMER_REPORT_GROUP", "The elective report is grouped by one of " + String.join(", ", GROUPS) + ".",
                    new DomainRuleViolation.Remedy("Choose how to group the report.", "You"));
        }
        return g;
    }

    /** the Summer's electives beside every other course: students, courses, units, registered, fees — overall or by faculty, department,
     *  programme, level or course, within the caller's unit */
    @GetMapping("/api/v1/summer/{session}/{year}/electives/report")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> report(@PathVariable String session, @PathVariable String year, @RequestParam(required = false) String group,
                               @RequestParam(required = false) String faculty, @RequestParam(required = false) String dept,
                               @RequestParam(required = false) String programme, @RequestParam(required = false) Integer level) {
        String s = session + "/" + year;
        String g = group(group);
        OfficeScope.Bound b = SummerAccess.readerBound(scope, faculty, dept, programme);
        SummerAccess.noJit(jdbc);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", s);
        out.put("group", g);
        out.put("rows", rows(s, g, b, level).stream().map(SummerAccess::camel).toList());
        Map<String, Object> sc = new LinkedHashMap<>();
        sc.put("office", SummerAccess.office());
        sc.put("faculty", b.fac());
        sc.put("dept", b.dept());
        out.put("scope", sc);
        out.put("at", java.time.Instant.now().toString());
        return out;
    }

    /** the elective report as a CSV, recorded on the export log in the same transaction */
    @GetMapping("/api/v1/summer/{session}/{year}/electives/report/export")
    @PreAuthorize(READERS)
    @Transactional
    ResponseEntity<byte[]> exportReport(@PathVariable String session, @PathVariable String year, HttpServletRequest request,
                                        @RequestParam(required = false) String group, @RequestParam(required = false) String faculty,
                                        @RequestParam(required = false) String dept, @RequestParam(required = false) String programme,
                                        @RequestParam(required = false) Integer level) {
        String s = session + "/" + year;
        String g = group(group);
        OfficeScope.Bound b = SummerAccess.readerBound(scope, faculty, dept, programme);
        SummerAccess.noJit(jdbc);
        List<Map<String, Object>> rows = rows(s, g, b, level);
        SummerAccess.Csv csv = new SummerAccess.Csv("Group", "Name", "Students selecting", "Students with electives", "Students with other courses",
                "Elective courses", "Elective units", "Elective courses registered", "Elective units registered", "Elective fees paid", "Elective fees due",
                "Other courses", "Other units", "Other courses registered", "Other units registered", "Other fees paid", "Other fees due");
        for (Map<String, Object> r : rows) {
            csv.row(r.get("group_code"), r.get("group_name"), r.get("students_selecting"), r.get("students_electives"), r.get("students_other"),
                    r.get("elective_courses"), r.get("elective_units"), r.get("elective_registered_courses"), r.get("elective_registered_units"),
                    r.get("elective_fees_paid"), r.get("elective_fees_due"), r.get("other_courses"), r.get("other_units"), r.get("other_registered_courses"),
                    r.get("other_registered_units"), r.get("other_fees_paid"), r.get("other_fees_due"));
        }
        Map<String, Object> filters = new LinkedHashMap<>();
        filters.put("session", s);
        filters.put("group", g);
        if (b.fac() != null) filters.put("faculty", b.fac());
        if (b.dept() != null) filters.put("dept", b.dept());
        if (b.prog() != null) filters.put("programme", b.prog());
        if (level != null) filters.put("level", level);
        jdbc.sql("SELECT platform.log_export(:r, 'CSV', :n, CAST(:f AS jsonb), :s, NULL)")
                .param("r", "Summer elective report").param("n", csv.rows())
                .param("f", SummerAccess.JSON.writeValueAsString(filters)).param("s", request.getRequestURI())
                .query(Object.class).single();
        return ResponseEntity.ok().contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"summer-" + SummerAccess.fileSession(s) + "-electives.csv\"")
                .header("Cache-Control", "no-store").body(csv.bytes());
    }
}
