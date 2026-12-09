package ng.edu.moaum.portal.shared;

import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Scopes what a request may see to the office it is made in. A Head of Department
 * works within one department: their catalogue, their allocation, their courses.
 * The active office comes from the audit context (the X-Active-Office the request
 * carried); the department is the scope of their standing 'hod' grant.
 */
@Component
public class OfficeScope {

    private final JdbcClient jdbc;

    OfficeScope(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** the offices that work within a single department (their screens are bound to it): the Head of
     *  Department, the Examinations Officer, the SIWES Coordinator — and every lecturer, who belongs to one */
    private static final java.util.Set<String> DEPARTMENT_OFFICES = java.util.Set.of("hod", "exams", "siwes", "lecturer");

    /** the offices held over one programme (V318): the Programme Examinations Officer, whose grant names the programme */
    private static final java.util.Set<String> PROGRAMME_OFFICES = java.util.Set.of("exams");

    /**
     * The programme the acting Programme Examinations Officer holds, or null: the programme scope of
     * their standing 'exams' grant (V318). The grant carries the register's code (V316); a name
     * resolves to it too. An Examinations Officer granted over a department rather than a programme
     * has no programme and is bound to the department as before.
     */
    public String actingProgramme() {
        return AuditContextHolder.current().flatMap(c -> PROGRAMME_OFFICES.contains(c.actorOffice())
                ? jdbc.sql("""
                        SELECT p.code
                          FROM iam.office_assignment a
                          JOIN ref.programme p ON upper(btrim(p.code)) = upper(btrim(a.scope_id)) OR lower(btrim(p.name)) = lower(btrim(a.scope_id))
                         WHERE a.person_id = :p AND a.office_code = :office AND a.scope_kind = 'programme'
                           AND nullif(btrim(a.scope_id), '') IS NOT NULL
                           AND a.valid_from <= current_date AND (a.valid_to IS NULL OR a.valid_to >= current_date)
                         ORDER BY a.valid_from DESC, p.archived LIMIT 1
                        """).param("p", c.actorId()).param("office", c.actorOffice()).query(String.class).optional()
                : Optional.empty()).orElse(null);
    }

    /** true when the acting office is the lecturer's */
    public boolean actingLecturer() {
        return AuditContextHolder.current().map(c -> "lecturer".equals(c.actorOffice())).orElse(false);
    }

    /** true when the acting office is the MBBS Coordinator's (V250), an office held by level */
    public boolean actingCoordinator() {
        return AuditContextHolder.current().map(c -> "mbbscoordinator".equals(c.actorOffice())).orElse(false);
    }

    /** the level the acting MBBS Coordinator holds, or null when not acting as one (or the grant names no level) */
    public Integer actingLevel() {
        return AuditContextHolder.current().flatMap(c -> actingCoordinator()
                ? jdbc.sql("SELECT iam.coordinator_level(:p)").param("p", c.actorId()).query(Integer.class).optional()
                : Optional.empty()).orElse(null);
    }

    /** The acting office's scope, explained (V325): what its newest live grant holds, what the desk resolved to and
     *  through which source, and when the grant itself did not answer, the one reason — for the dashboards and
     *  Users &amp; Roles to show. Null when there is no acting office; {@code bounded=false} for an office that
     *  is not held over a department or a faculty. */
    public java.util.Map<String, Object> explain() {
        return AuditContextHolder.current().map(c -> {
            java.util.Map<String, Object> row = jdbc.sql("SELECT * FROM iam.office_scope_state(:p, :office)")
                    .param("p", c.actorId()).param("office", c.actorOffice()).query().listOfRows().stream().findFirst().orElse(java.util.Map.of());
            java.util.Map<String, Object> out = new java.util.LinkedHashMap<>();
            out.put("office", c.actorOffice());
            Object kind = row.get("bound_kind");
            out.put("bounded", kind != null);
            out.put("kind", kind);
            out.put("resolved", row.get("resolved_code") != null);
            out.put("code", row.get("resolved_code"));
            out.put("name", row.get("resolved_name"));
            out.put("source", row.get("source"));
            out.put("reason", row.get("reason"));
            out.put("programmeCode", row.get("programme_code"));
            out.put("programmeName", row.get("programme_name"));
            if (row.get("grant_id") != null) {
                java.util.Map<String, Object> grant = new java.util.LinkedHashMap<>();
                grant.put("id", row.get("grant_id"));
                grant.put("scopeKind", row.get("scope_kind"));
                grant.put("scopeId", row.get("scope_id"));
                grant.put("validFrom", day(row.get("valid_from")));
                grant.put("validTo", day(row.get("valid_to")));
                grant.put("instrument", row.get("instrument"));
                out.put("grant", grant);
            } else {
                out.put("grant", null);
            }
            return out;
        }).orElse(null);
    }

    /** a date column read as a row map, as the calendar day it is (never a timestamp shifted by the zone) */
    private static Object day(Object v) {
        return v instanceof java.sql.Date d ? d.toLocalDate() : v;
    }

    /** true when the request is being made in the Head-of-Department office */
    public boolean actingHod() {
        return AuditContextHolder.current().map(c -> "hod".equals(c.actorOffice())).orElse(false);
    }

    /** true when the acting office is bound to one department (Head of Department or SIWES Coordinator) */
    public boolean actingDepartmentOffice() {
        return AuditContextHolder.current().map(c -> DEPARTMENT_OFFICES.contains(c.actorOffice())).orElse(false);
    }

    /** the acting person, or null */
    public UUID actorId() {
        return AuditContextHolder.current().map(AuditContext::actorId).orElse(null);
    }

    /**
     * The department the acting HOD heads, or null (not acting as HOD, or no department can be
     * resolved). See {@link #actingDept()} for how the department is resolved.
     */
    public String actingHodDept() {
        return actingHod() ? actingDept() : null;
    }

    /**
     * The department the acting department-office (Head of Department or SIWES Coordinator) works in,
     * or null. The department is taken, in order of authority, from: the acting office's own
     * department scope; failing that, the person's home department as a lecturer (every teacher is on
     * the establishment scoped to their department, V135/V137); failing that, the home department on
     * their staff record. The grant may hold the department code OR its name — either resolves to the
     * code. Each source is tried in turn and the first that resolves to a LIVE department wins (V325:
     * iam.acting_department), so a grant whose scope has since ended does not hide the rest; the fallbacks
     * mean an office created without a department scope still works. {@link #explain()} says which source
     * answered, and why the grant itself did not.
     */
    public String actingDept() {
        return AuditContextHolder.current().flatMap(c -> DEPARTMENT_OFFICES.contains(c.actorOffice())
                ? jdbc.sql("SELECT iam.acting_department(:p, :office)")
                        .param("p", c.actorId()).param("office", c.actorOffice()).query(String.class).optional()
                : Optional.empty()).orElse(null);
    }

    /**
     * The department a screen should be scoped to. When the request is a department office's (HOD or
     * SIWES Coordinator), it is their own department (or a sentinel that matches nothing when none can
     * be resolved), so a department parameter they send is ignored; for any other office the requested
     * department stands.
     */
    public String scopedDept(String requested) {
        if (!actingDepartmentOffice()) {
            return requested;
        }
        String own = actingDept();
        return own != null ? own : "__none__";
    }

    /* ── the guard every scoped endpoint applies: the office's bound on faculty, department and programme ── */

    /** the faculty, department and programme a request is held to */
    public record Bound(String fac, String dept, String prog) {
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private String deptOfProgramme(String prog) {
        return jdbc.sql("SELECT dept_code FROM ref.programme WHERE upper(code) = upper(:p)").param("p", prog).query(String.class).optional().orElse(null);
    }

    private String facultyOfDept(String dept) {
        return jdbc.sql("SELECT faculty_code FROM ref.department WHERE upper(code) = upper(:d)").param("d", dept).query(String.class).optional().orElse(null);
    }

    private static DomainRuleViolation outside(String what, String where) {
        return new DomainRuleViolation("SCOPE_" + where.toUpperCase(), "That " + what + " is not in your " + where + ".",
                new DomainRuleViolation.Remedy("Choose from your own " + where + " in the bar; your office bounds what you see.", "You"));
    }

    /**
     * Holds a request's faculty, department and programme to the acting office's bound, whatever the
     * parameters say. A department office (Head of Department, Examinations Officer, SIWES Coordinator, a
     * lecturer) is held to its own department: a different department or a programme outside it is
     * refused, and an absent department is filled in. A faculty office (Dean, Faculty Officer) is held
     * to its faculty the same way. Every other office is passed through as asked. An office that
     * resolves to nothing is held to a sentinel that matches nothing.
     */
    public Bound bound(String fac, String dept, String prog) {
        fac = blank(fac);
        dept = blank(dept);
        prog = blank(prog);
        // V603: a College office is held to the College's faculties — a faculty, department or programme of another refused, and
        // with none named, the College's one faculty (a College of several asks which)
        if (actingCollegeOffice()) {
            java.util.List<String> own = actingCollegeFaculties();
            if (fac != null && own.stream().noneMatch(fac::equalsIgnoreCase)) throw outside("faculty", "college");
            if (dept != null) {
                String df = facultyOfDept(dept);
                if (df == null || own.stream().noneMatch(df::equalsIgnoreCase)) throw outside("department", "college");
            }
            if (prog != null) {
                String pd = deptOfProgramme(prog);
                String pf = pd == null ? null : facultyOfDept(pd);
                if (pf == null || own.stream().noneMatch(pf::equalsIgnoreCase)) throw outside("programme", "college");
            }
            String f = fac != null ? fac : own.isEmpty() ? "__none__" : own.size() == 1 ? own.get(0) : null;
            if (f == null) {
                throw new DomainRuleViolation("SCOPE_COLLEGE_FACULTY", "Choose one of the College's faculties.",
                        new DomainRuleViolation.Remedy("Your office is held to the College; pick its faculty in the bar.", "You"));
            }
            return new Bound(f, dept, prog);
        }
        // V640: a Database Operator is held to the scope of their grant — the University, or a faculty, a department or a programme
        if (actingOperator()) {
            String[] own = operatorScope();
            switch (own[0]) {
                case "institution" -> {
                    return new Bound(fac, dept, prog);
                }
                case "faculty" -> {
                    String f = own[1];
                    if (fac != null && !fac.equalsIgnoreCase(f)) throw outside("faculty", "faculty");
                    if (dept != null && !f.equalsIgnoreCase(String.valueOf(facultyOfDept(dept)))) throw outside("department", "faculty");
                    if (prog != null) {
                        String pd = deptOfProgramme(prog);
                        if (pd == null || !f.equalsIgnoreCase(String.valueOf(facultyOfDept(pd)))) throw outside("programme", "faculty");
                    }
                    return new Bound(f, dept, prog);
                }
                case "department" -> {
                    String d = own[1];
                    if (dept != null && !dept.equalsIgnoreCase(d)) throw outside("department", "department");
                    if (prog != null && !d.equalsIgnoreCase(String.valueOf(deptOfProgramme(prog)))) throw outside("programme", "department");
                    String f = "__none__".equals(d) ? "__none__" : facultyOfDept(d);
                    if (fac != null && f != null && !fac.equalsIgnoreCase(f)) throw outside("faculty", "department");
                    return new Bound(f, d, prog);
                }
                case "programme" -> {
                    String p = own[1];
                    if (prog != null && !prog.equalsIgnoreCase(p)) throw outside("programme", "programme");
                    String d = "__none__".equals(p) ? "__none__" : deptOfProgramme(p);
                    if (d == null) d = "__none__";
                    if (dept != null && !dept.equalsIgnoreCase(d)) throw outside("department", "programme");
                    String f = "__none__".equals(d) ? "__none__" : facultyOfDept(d);
                    if (fac != null && f != null && !fac.equalsIgnoreCase(f)) throw outside("faculty", "programme");
                    return new Bound(f, d, p);
                }
                default -> {
                    return new Bound("__none__", "__none__", "__none__");
                }
            }
        }
        if (actingDepartmentOffice()) {
            String own = actingDept();
            if (own == null) own = "__none__";
            // V318: a Programme Examinations Officer is held to their programme — another programme, in the
            // same department or not, is refused, and an absent programme is filled in
            String ownProg = actingProgramme();
            if (ownProg != null) {
                if (prog != null && !prog.equalsIgnoreCase(ownProg)) {
                    throw new DomainRuleViolation("SCOPE_PROGRAMME", "That programme is not yours.",
                            new DomainRuleViolation.Remedy("Your Examinations Officer grant names one programme; every desk reads that programme alone.", "You"));
                }
                prog = ownProg;
            }
            if (dept != null && !dept.equalsIgnoreCase(own)) throw outside("department", "department");
            if (prog != null && !own.equalsIgnoreCase(String.valueOf(deptOfProgramme(prog)))) throw outside("programme", "department");
            String f = "__none__".equals(own) ? "__none__" : facultyOfDept(own);
            if (fac != null && f != null && !fac.equalsIgnoreCase(f)) throw outside("faculty", "department");
            return new Bound(f, own, prog);
        }
        if (actingFacultyOffice()) {
            String ownF = actingFaculty();
            if (ownF == null) ownF = "__none__";
            if (fac != null && !fac.equalsIgnoreCase(ownF)) throw outside("faculty", "faculty");
            if (dept != null && !ownF.equalsIgnoreCase(String.valueOf(facultyOfDept(dept)))) throw outside("department", "faculty");
            if (prog != null) {
                String pd = deptOfProgramme(prog);
                if (pd == null || !ownF.equalsIgnoreCase(String.valueOf(facultyOfDept(pd)))) throw outside("programme", "faculty");
            }
            return new Bound(ownF, dept, prog);
        }
        return new Bound(fac, dept, prog);
    }

    /** the department a request is held to: the office's own for a department office, within the faculty for a faculty office */
    public String deptWithin(String requested) {
        return bound(null, requested, null).dept();
    }

    /** a course is read only within the office's bound: its owning department must be in scope */
    public void assertCourseInScope(String courseCode) {
        String dept = jdbc.sql("SELECT dept_code FROM catalogue.course WHERE upper(code) = upper(:c)").param("c", courseCode == null ? "" : courseCode.trim())
                .query(String.class).optional().orElse(null);
        if (dept == null) return;   // an unknown course is refused downstream as not found, not as out of scope
        bound(null, dept, null);
    }

    /** the offices that work within a single faculty: the Dean, the Faculty Officer, since V318 the Faculty Examinations Officer and,
     *  since V815, the Faculty Financial Controller (whose grant names its faculty; iam.acting_faculty reads that grant alone for it) */
    private static final java.util.Set<String> FACULTY_OFFICES = java.util.Set.of("dean", "facultyofficer", "facultyexams", "facultyfinance");

    /**
     * True when a department, a programme or a faculty is within the acting office's bound (V318): the
     * same test as {@link #bound(String, String, String)}, answered rather than thrown. An office bound
     * to nothing (no scope resolves) is within nothing.
     */
    public boolean within(String fac, String dept, String prog) {
        try {
            Bound b = bound(fac, dept, prog);
            return !"__none__".equals(b.fac()) && !"__none__".equals(b.dept());
        } catch (DomainRuleViolation outside) {
            return false;
        }
    }

    /** V603: the offices held to a college on the record and finance desks: the College of Health Sciences' Finance Controller
     *  (V227), the Bursar within the College — never the University's records or money */
    private static final java.util.Set<String> COLLEGE_OFFICES = java.util.Set.of("financecontroller");

    /** true when the acting office is held to a college */
    public boolean actingCollegeOffice() {
        return AuditContextHolder.current().map(c -> COLLEGE_OFFICES.contains(c.actorOffice())).orElse(false);
    }

    /**
     * V603: the faculties of the college the acting College office is held to — the college its live grant names (scope kind
     * college), else the College of Health Sciences, the University's one college; read on the server from the grant, never
     * from the request. Empty when not acting as a College office.
     */
    public java.util.List<String> actingCollegeFaculties() {
        return AuditContextHolder.current().filter(c -> COLLEGE_OFFICES.contains(c.actorOffice()))
                .map(c -> jdbc.sql("""
                        SELECT f.code FROM ref.faculty f
                         WHERE f.college_code = coalesce((SELECT upper(btrim(a.scope_id)) FROM iam.office_assignment a
                                                           WHERE a.person_id = :p AND a.office_code = :office AND a.scope_kind = 'college'
                                                             AND nullif(btrim(a.scope_id), '') IS NOT NULL
                                                             AND a.valid_from <= current_date AND (a.valid_to IS NULL OR a.valid_to >= current_date)
                                                           ORDER BY a.valid_from DESC LIMIT 1), 'CHS')
                         ORDER BY f.code
                        """).param("p", c.actorId()).param("office", c.actorOffice()).query(String.class).list())
                .orElse(java.util.List.of());
    }

    /** V640: true when the request is made in the Database Operations office */
    public boolean actingOperator() {
        return AuditContextHolder.current().map(c -> "dbops".equals(c.actorOffice())).orElse(false);
    }

    /**
     * V640: the scope the acting Database Operator's live grant holds them to, from the server's record (iam.dbops_scope):
     * {"institution", null}, {"faculty"|"department"|"programme", code} or {"none", null} — a scoped grant whose scope no longer
     * resolves reads nothing. {"institution", null} when not acting as a Database Operator.
     */
    public String[] operatorScope() {
        return AuditContextHolder.current().filter(c -> "dbops".equals(c.actorOffice()))
                .map(c -> jdbc.sql("SELECT kind, code FROM iam.dbops_scope(:p)").param("p", c.actorId())
                        .query((rs, i) -> new String[] {rs.getString("kind"), rs.getString("code") == null ? "__none__" : rs.getString("code")})
                        .single())
                .map(s -> "institution".equals(s[0]) ? new String[] {"institution", null} : s)
                .orElse(new String[] {"institution", null});
    }

    /**
     * V662: an act that reaches the whole University — a faculty created or removed, registration opened for a session, the
     * allocation desk, the old-portal migration — by a Database Operator needs a grant over the whole University; an operator held
     * to a faculty, department or programme is refused. Every other office passes as before.
     */
    public void requireUniversityOperator(String what) {
        if (!actingOperator()) return;
        String[] own = operatorScope();
        if (!"institution".equals(own[0])) {
            throw new DomainRuleViolation("SCOPE_UNIVERSITY", what + " reaches the whole University; your Database Operator grant is held to one "
                    + ("none".equals(own[0]) ? "scope that no longer resolves" : own[0]) + ".",
                    new DomainRuleViolation.Remedy("A Database Operator granted over the whole University does it, or the Directorate of ICT.", "Directorate of ICT"));
        }
    }

    /** true when the acting office is bound to one faculty (Dean or Faculty Officer) */
    public boolean actingFacultyOffice() {
        return AuditContextHolder.current().map(c -> FACULTY_OFFICES.contains(c.actorOffice())).orElse(false);
    }

    /**
     * The faculty the acting Dean or Faculty Officer works in, or null: the office's own faculty scope,
     * else the faculty of their staff-record home department. The grant may hold the faculty code OR
     * its name — either resolves to the code.
     */
    public String actingFaculty() {
        return AuditContextHolder.current().flatMap(c -> FACULTY_OFFICES.contains(c.actorOffice())
                ? jdbc.sql("SELECT iam.acting_faculty(:p, :office)")
                        .param("p", c.actorId()).param("office", c.actorOffice()).query(String.class).optional()
                : Optional.empty()).orElse(null);
    }

    /**
     * What a return should be scoped to for the acting office (V229 item 4): a Dean or Faculty Officer
     * sees their faculty, a Head of Department their department; every other office sees the whole
     * University (null). A scoped office that resolves to nothing gets a sentinel that matches nothing.
     */
    public record ReportScope(String facultyCode, String facultyName, String departmentCode, String departmentName,
                              java.util.Set<String> programmeNames) {
        public String label() {
            return departmentName != null ? "Department of " + departmentName : facultyName != null ? "Faculty of " + facultyName : "";
        }
    }

    public ReportScope reportScope() {
        if (actingDepartmentOffice()) {
            String d = actingDept();
            if (d == null) return new ReportScope("__none__", "__none__", "__none__", "__none__", java.util.Set.of());
            var row = jdbc.sql("""
                    SELECT d.code, d.name, f.code AS faculty_code, f.name AS faculty_name,
                           coalesce((SELECT array_agg(p.name) FROM ref.programme p WHERE p.dept_code = d.code), '{}') AS programmes
                      FROM ref.department d JOIN ref.faculty f ON f.code = d.faculty_code WHERE d.code = :d
                    """).param("d", d).query().singleRow();
            String[] progs = (String[]) toArray(row.get("programmes"));
            return new ReportScope((String) row.get("faculty_code"), (String) row.get("faculty_name"),
                    (String) row.get("code"), (String) row.get("name"), java.util.Set.of(progs));
        }
        if (actingFacultyOffice()) {
            String f = actingFaculty();
            if (f == null) return new ReportScope("__none__", "__none__", null, null, java.util.Set.of());
            String name = jdbc.sql("SELECT name FROM ref.faculty WHERE code = :f").param("f", f).query(String.class).single();
            return new ReportScope(f, name, null, null, null);
        }
        return null;
    }

    private static Object toArray(Object pgArray) {
        try {
            if (pgArray instanceof java.sql.Array a) return a.getArray();
        } catch (java.sql.SQLException ignored) { /* fall through */ }
        return pgArray instanceof String[] s ? s : new String[0];
    }
}
