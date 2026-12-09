package ng.edu.moaum.portal.finance;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

/**
 * V815: who reads the payment reports (the payment enquiry, Outstanding payments and the income per line item report) and what the
 * ACTING office holds each reader to. Authority is checked against every office the token carries; a person who holds a reader office
 * and another one could otherwise read in the other one, so every enquiry and report endpoint also pins the ACTING office
 * (X-Active-Office, else the first office) to {@link #READER_OFFICES}.
 *
 * <p>What each office is held to (always the server's, never a parameter): the Bursar and Internal Audit read the University; a
 * Students Account Officer the University, within the payment categories the Bursar assigned (none assigned: every category); the
 * College's Finance Controller the College's faculties; a Faculty Financial Controller one faculty (OfficeScope.bound, V815).
 * Super Administrator, ICT and Administrator are not readers: they keep the report names and the grants of the offices, not the money.
 */
@Component
class IncomeAccess {

    /** who reads the payment enquiry, Outstanding payments and the income report */
    static final String READERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_financecontroller','OFFICE_facultyfinance','OFFICE_audit','OFFICE_deputyaudit')";
    /** the same offices, for the check of the acting office */
    static final Set<String> READER_OFFICES = Set.of("bursar", "studentaccounts", "financecontroller", "facultyfinance", "audit", "deputyaudit");
    /** who names the lines of the report (the database checks the office again: REPORT_LABEL_OFFICE) */
    static final String LABEL_SETTERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_ict','OFFICE_admin','OFFICE_super')";
    /** the same offices, for the check of the acting office */
    static final Set<String> SETTER_OFFICES = Set.of("bursar", "ict", "admin", "super");
    /** who assigns payment categories to a Students Account Officer (the database checks the office again: REPORT_GRANT_OFFICE) */
    static final String GRANTORS = "hasAnyAuthority('OFFICE_bursar')";
    /** who reads the access log of the enquiry and the report: Internal Audit, and Super Administrator (with the searched terms left out) */
    static final Set<String> AUDITOR_OFFICES = Set.of("audit", "deputyaudit", "super");

    private final JdbcClient jdbc;
    private final OfficeScope scope;

    IncomeAccess(JdbcClient jdbc, OfficeScope scope) {
        this.jdbc = jdbc;
        this.scope = scope;
    }

    /** the office the request acts in, or null */
    String office() {
        return AuditContextHolder.current().map(c -> c.actorOffice()).orElse(null);
    }

    /** refuses (403) unless the acting office is one that reads the payment reports */
    void pin() {
        String o = office();
        if (o == null || !READER_OFFICES.contains(o)) {
            throw new AccessDeniedException("The payment reports are read in a Bursary, College or Faculty finance office or Internal Audit; switch to it.");
        }
    }

    /** refuses (403) unless the acting office is one that names the lines of the report */
    void pinSetters() {
        String o = office();
        if (o == null || !SETTER_OFFICES.contains(o)) {
            throw new AccessDeniedException("The report names are read where they are set: in the Bursary, or as ICT, the Administrator or the Super Administrator; switch to that office.");
        }
    }

    /** refuses (403) unless the acting office reads the access log */
    void pinAuditors() {
        String o = office();
        if (o == null || !AUDITOR_OFFICES.contains(o)) {
            throw new AccessDeniedException("The access log is read in the Internal Audit office; switch to it.");
        }
    }

    /** the payment categories the Bursar assigned to the acting Students Account Officer; empty for every other office and for an
     *  officer with none assigned (every category) */
    List<String> assignedCategories() {
        if (!"studentaccounts".equals(office())) {
            return List.of();
        }
        java.util.UUID actor = scope.actorId();
        if (actor == null) {
            return List.of();
        }
        return jdbc.sql("SELECT unnest(finance.report_categories_of(:p))").param("p", actor).query(String.class).list();
    }

    /** true when the acting office is a Faculty Financial Controller's (held to one faculty) */
    boolean facultyBound() {
        return scope.actingFacultyOffice() && "facultyfinance".equals(office());
    }

    /** the faculty the acting Faculty Financial Controller is held to: its grant's, or a sentinel that matches nothing */
    String forcedFaculty() {
        String f = scope.actingFaculty();
        return f == null ? "__none__" : f;
    }

    /** the faculties the choices of the acting office are held to: the College's, a Faculty Financial Controller's own, or null (the
     *  University's: every faculty) */
    String[] ownFaculties() {
        if (scope.actingCollegeOffice()) {
            return scope.actingCollegeFaculties().toArray(String[]::new);
        }
        return facultyBound() ? new String[] {forcedFaculty()} : null;
    }

    /** a payment's payer is read only inside the unit the acting office is held to (the payer's faculty is read first; a payer of no
     *  faculty the portal knows belongs to no College and no faculty) */
    void assertPayerInScope(String payerFaculty) {
        if (scope.actingCollegeOffice()) {
            if (payerFaculty == null || scope.actingCollegeFaculties().stream().noneMatch(payerFaculty::equalsIgnoreCase)) {
                throw new AccessDeniedException("This payment is outside the College; this office reads the College's payments alone.");
            }
        } else if (facultyBound()) {
            if (payerFaculty == null || !payerFaculty.equalsIgnoreCase(forcedFaculty())) {
                throw new AccessDeniedException("This payment is outside your faculty; this office reads its faculty's payments alone.");
            }
        }
    }

    /** a payment is read only in a category the acting Students Account Officer was assigned (none assigned: every category) */
    void assertCategoryAllowed(String categoryCode) {
        List<String> assigned = assignedCategories();
        if (!assigned.isEmpty() && (categoryCode == null || !assigned.contains(categoryCode))) {
            throw new AccessDeniedException("This payment's category is not one assigned to you.");
        }
    }

    /**
     * What the acting office is held to, for the screens and the report: {kind: UNIVERSITY | COLLEGE | FACULTY, label, faculties,
     * faculty: {code, name} | null, categoriesAssigned: [codes] | null, unresolved}. {@code unresolved}: a faculty office whose grant names
     * no faculty on the register (or a college with none): it reads nothing, and the screen says why.
     */
    Map<String, Object> scopeInfo() {
        Map<String, Object> m = new LinkedHashMap<>();
        List<String> assigned = assignedCategories();
        if (scope.actingCollegeOffice()) {
            List<String> facs = scope.actingCollegeFaculties();
            List<String> names = new ArrayList<>();
            for (String code : facs) {
                names.add(jdbc.sql("SELECT name FROM ref.faculty WHERE code = :c").param("c", code).query(String.class).optional().orElse(code));
            }
            m.put("kind", "COLLEGE");
            m.put("label", names.isEmpty() ? "The College" : "The College: " + String.join(", ", names));
            m.put("faculties", facs);
            m.put("faculty", null);
            m.put("unresolved", facs.isEmpty());
        } else if (facultyBound()) {
            String code = scope.actingFaculty();
            String name = code == null ? null : jdbc.sql("SELECT name FROM ref.faculty WHERE code = :c").param("c", code).query(String.class).optional().orElse(null);
            boolean resolved = code != null && name != null;
            m.put("kind", "FACULTY");
            m.put("label", resolved ? name : "Faculty not resolved");
            m.put("faculties", resolved ? List.of(code) : List.of());
            Map<String, Object> faculty = null;
            if (resolved) {
                faculty = new LinkedHashMap<>();
                faculty.put("code", code);
                faculty.put("name", name);
            }
            m.put("faculty", faculty);
            m.put("unresolved", !resolved);
        } else {
            m.put("kind", "UNIVERSITY");
            m.put("label", "Entire University");
            m.put("faculties", List.of());
            m.put("faculty", null);
            m.put("unresolved", false);
        }
        m.put("categoriesAssigned", assigned.isEmpty() ? null : assigned);
        return m;
    }
}
