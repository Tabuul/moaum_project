package ng.edu.moaum.portal.finance;

import java.sql.Types;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * V811, V815: the choices of the filter bar, held to the acting office — shared by the payment enquiry and the income report. The
 * College's Finance Controller is offered the College's faculties alone; a Faculty Financial Controller its one faculty; a Students
 * Account Officer with categories assigned those categories alone. Every category carries {@code item}, the name the income report
 * gives its lines (the report name the Bursar set, else the label in capitals, without codes).
 */
@Component
class EnquiryOptions {

    /** how the report names the payments of a category: its report name, else its label tidied (finance.income_item_tidy) */
    static final String ITEM_SQL = "coalesce(nullif(btrim(c.report_label), ''), finance.income_item_tidy(c.label))";
    /** the line that holds every payment no configured category names (category OTHER), said in words */
    static final String OTHER_WORDS = "Old-portal and unclassified payments";

    private final JdbcClient jdbc;
    private final IncomeAccess access;

    EnquiryOptions(JdbcClient jdbc, IncomeAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    /** the choices of the enquiry's filter bar: the active categories only */
    Map<String, Object> build(boolean college, String[] own) {
        return build(college, own, false);
    }

    /**
     * @param college          the acting office is a College office (the faculties in {@code own} are the College's)
     * @param own              the faculties the choices are held to (the College's, or a faculty office's own); null for the University
     * @param includeInactive  the report lists a retired category too: it can still hold income in a period
     */
    Map<String, Object> build(boolean college, String[] own, boolean includeInactive) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("college", college);
        out.put("collegeFaculties", college && own != null ? List.of(own) : List.of());
        out.put("currentSession", jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null));
        out.put("sessions", jdbc.sql("SELECT name FROM policy.academic_session ORDER BY name DESC").query(String.class).list());
        out.put("faculties", jdbc.sql("SELECT code, name FROM ref.faculty WHERE (CAST(:own AS text[]) IS NULL OR code = ANY (CAST(:own AS text[]))) ORDER BY name")
                .param("own", own, Types.ARRAY).query().listOfRows());
        out.put("departments", jdbc.sql("SELECT code, name, faculty_code FROM ref.department WHERE (CAST(:own AS text[]) IS NULL OR faculty_code = ANY (CAST(:own AS text[]))) ORDER BY name")
                .param("own", own, Types.ARRAY).query().listOfRows());
        out.put("programmes", jdbc.sql("""
                SELECT code, name, faculty_code, dept_code FROM ref.programme
                 WHERE NOT archived AND (CAST(:own AS text[]) IS NULL OR faculty_code = ANY (CAST(:own AS text[]))) ORDER BY name
                """).param("own", own, Types.ARRAY).query().listOfRows());
        out.put("cohorts", jdbc.sql("""
                SELECT b.id, b.code, b.name, b.programme_code, b.status, b.entry_session, b.level
                  FROM college.batch b JOIN ref.programme p ON p.code = b.programme_code
                 WHERE b.status <> 'ARCHIVED' AND (CAST(:own AS text[]) IS NULL OR p.faculty_code = ANY (CAST(:own AS text[])))
                 ORDER BY b.programme_code, b.entry_session DESC, b.code
                """).param("own", own, Types.ARRAY).query().listOfRows());
        // the categories as the Bursary configured them (never a list of our own), whether each keeps an obligation the outstanding enquiry reads,
        // and the name the income report gives its lines; a Students Account Officer with categories assigned is offered those alone
        List<String> assigned = access.assignedCategories();
        List<Map<String, Object>> cats = jdbc.sql("SELECT c.code, c.label, c.purpose, c.revenue, c.ord, c.active, " + ITEM_SQL + " AS item "
                + "FROM finance.payment_category c WHERE (c.active OR :all) AND (CAST(:assigned AS text[]) IS NULL OR c.code = ANY (CAST(:assigned AS text[]))) "
                + "ORDER BY c.ord, c.code")
                .param("all", includeInactive).param("assigned", assigned.isEmpty() ? null : assigned.toArray(String[]::new), Types.ARRAY)
                .query().listOfRows();
        List<String> obligations = new ArrayList<>();
        for (Map<String, Object> c : cats) {
            String code = String.valueOf(c.get("code"));
            boolean obligation = EnquiryFilters.OBLIGATIONS.contains(code);
            c.put("obligation", obligation);
            if ("OTHER".equals(code)) {
                c.put("item", OTHER_WORDS);
            }
            if (obligation && Boolean.TRUE.equals(c.get("active"))) {
                obligations.add(code);
            }
        }
        out.put("categories", cats);
        out.put("outstandingCategories", obligations);
        out.put("purposes", jdbc.sql("SELECT code, label FROM finance.payment_purpose WHERE active ORDER BY ord, code").query().listOfRows());
        out.put("statuses", EnquiryFilters.STATUSES);
        out.put("sources", EnquiryFilters.SOURCES);
        out.put("channels", jdbc.sql("""
                SELECT channel FROM finance.payment_reference WHERE confirmed_at IS NOT NULL AND archived_at IS NULL AND channel IS NOT NULL GROUP BY channel
                UNION SELECT channel FROM admissions.fee_reference WHERE confirmed_at IS NOT NULL AND channel IS NOT NULL GROUP BY channel
                ORDER BY 1
                """).query(String.class).list());
        List<String> gateways = new ArrayList<>(jdbc.sql("""
                SELECT gateway FROM finance.gateway_event WHERE outcome IN ('SETTLED', 'ALREADY_SETTLED') GROUP BY gateway
                UNION SELECT gateway FROM finance.gateway_attempt GROUP BY gateway ORDER BY 1
                """).query(String.class).list());
        gateways.addAll(EnquiryFilters.BUCKETS);
        out.put("gateways", gateways);
        out.put("studentStatuses", jdbc.sql("SELECT DISTINCT status FROM people.student WHERE status IS NOT NULL ORDER BY 1").query(String.class).list());
        out.put("levels", List.of(100, 200, 300, 400, 500, 600, 700, 800, 900));
        // what the acting office is held to, in words for the screens (a Faculty Financial Controller's enquiry does not say "the University")
        out.put("scope", access.scopeInfo());
        String office = access.office();
        out.put("office", office);
        out.put("officeLabel", office == null ? null : jdbc.sql("SELECT label FROM ref.office WHERE code = :c").param("c", office).query(String.class).optional().orElse(office));
        Map<String, Object> applied = new LinkedHashMap<>();
        applied.put("college", college);
        if (college && own != null) applied.put("facs", List.of(own));
        applied.put("facultyBound", access.facultyBound());
        out.put("applied", applied);
        return out;
    }
}
