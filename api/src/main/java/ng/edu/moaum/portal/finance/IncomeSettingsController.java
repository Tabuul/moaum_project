package ng.edu.moaum.portal.finance;

import java.sql.Types;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.postgresql.util.PSQLException;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * V815: the two settings of the income report. The Bursar (and ICT, the Administrator and the Super Administrator, who keep the
 * configuration of the portal and not its money) name the lines of the report — how a payment category is called on it; the Bursar alone
 * assigns payment categories to a Students Account Officer, whose Payment enquiry, Outstanding payments and income report are then held to
 * them. Both are changes recorded on the audit spine (the tables are audited), and the database checks the acting office again.
 */
@RestController
class IncomeSettingsController {

    private static final Pattern CODED = Pattern.compile("^([A-Z][A-Z0-9_]{3,60}): (.+)$", Pattern.DOTALL);

    private final JdbcClient jdbc;
    private final IncomeAccess access;
    private final ObjectMapper json;

    IncomeSettingsController(JdbcClient jdbc, IncomeAccess access, ObjectMapper json) {
        this.jdbc = jdbc;
        this.access = access;
        this.json = json;
    }

    /* ── what the screen shows ── */

    @GetMapping("/api/v1/finance/income/settings")
    @PreAuthorize(IncomeAccess.LABEL_SETTERS)
    @Transactional(readOnly = true)
    Map<String, Object> settings() {
        access.pinSetters();
        boolean bursar = "bursar".equals(access.office());
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> labels = new ArrayList<>();
        for (Map<String, Object> r : jdbc.sql("""
                SELECT c.code, c.label, c.report_label, c.active, c.revenue, c.ord,
                       finance.income_item_label(c.code, c.report_label, c.label, '') AS effective
                  FROM finance.payment_category c WHERE c.code <> 'OTHER' ORDER BY c.ord, c.code
                """).query().listOfRows()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", r.get("code"));
            m.put("label", r.get("label"));
            m.put("reportLabel", r.get("report_label"));
            m.put("effective", r.get("effective"));
            m.put("active", r.get("active"));
            m.put("revenue", r.get("revenue"));
            m.put("ord", r.get("ord"));
            labels.add(m);
        }
        out.put("labels", labels);
        List<Map<String, Object>> officers = new ArrayList<>();
        if (bursar) {
            for (Map<String, Object> r : jdbc.sql("SELECT person_id, surname, given_names, staff_number, categories FROM finance.report_officers()").query().listOfRows()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("personId", r.get("person_id"));
                m.put("name", r.get("surname") + ", " + r.get("given_names"));
                m.put("staffNumber", r.get("staff_number"));
                m.put("categories", strings(r.get("categories")));
                officers.add(m);
            }
        }
        out.put("officers", officers);
        List<Map<String, Object>> categories = new ArrayList<>();
        for (Map<String, Object> r : jdbc.sql("SELECT code, label FROM finance.payment_category ORDER BY ord, code").query().listOfRows()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("code", r.get("code"));
            m.put("label", "OTHER".equals(r.get("code")) ? EnquiryOptions.OTHER_WORDS : r.get("label"));
            categories.add(m);
        }
        out.put("categories", categories);
        out.put("canGrant", bursar);
        return out;
    }

    /* ── the name of a category on the report ── */

    record LabelBody(String reportLabel, String reason) {
    }

    @PutMapping("/api/v1/finance/income/report-labels/{code}")
    @PreAuthorize(IncomeAccess.LABEL_SETTERS)
    @Transactional
    Map<String, Object> setLabel(@PathVariable String code, @RequestBody LabelBody body) {
        String c = code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
        String effective = refused(() -> jdbc.sql("SELECT finance.set_report_label(:c, :l, :r)").param("c", c)
                .param("l", body == null ? null : body.reportLabel(), Types.VARCHAR).param("r", body == null ? null : body.reason(), Types.VARCHAR)
                .query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("code", c);
        out.put("effective", effective);
        return out;
    }

    /* ── the categories a Students Account Officer reads ── */

    record CategoriesBody(List<String> categories, String reason, Boolean clear) {
    }

    @PutMapping("/api/v1/finance/income/officers/{personId}/categories")
    @PreAuthorize(IncomeAccess.GRANTORS)
    @Transactional
    Map<String, Object> setCategories(@PathVariable UUID personId, @RequestBody CategoriesBody body) {
        List<String> cats = body == null ? null : body.categories();
        String[] array = cats == null ? null : cats.toArray(String[]::new);
        String result = refused(() -> jdbc.sql("SELECT array_to_json(finance.set_report_categories(:p, CAST(:c AS text[]), :r, :x))::text")
                .param("p", personId).param("c", array, Types.ARRAY).param("r", body == null ? null : body.reason(), Types.VARCHAR)
                .param("x", body != null && Boolean.TRUE.equals(body.clear())).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("personId", personId);
        out.put("categories", json.readValue(result, new TypeReference<List<String>>() { }));
        return out;
    }

    /**
     * Runs a call to a function that refuses with a named rule: a refusal of the data (SQLSTATE 22023, "REPORT_LABEL_COLLISION: ...")
     * becomes the 422 of its own code; a refusal of the office (42501) and every other error reach the portal's handler as they are.
     */
    private <T> T refused(java.util.function.Supplier<T> call) {
        try {
            return call.get();
        } catch (DataAccessException e) {
            for (Throwable t = e; t != null; t = t.getCause()) {
                if (t instanceof PSQLException pg && "22023".equals(pg.getSQLState()) && pg.getServerErrorMessage() != null) {
                    String message = pg.getServerErrorMessage().getMessage();
                    Matcher m = message == null ? null : CODED.matcher(message);
                    if (m != null && m.matches()) {
                        String hint = pg.getServerErrorMessage().getHint();
                        throw new DomainRuleViolation(m.group(1), m.group(2),
                                hint == null ? null : new DomainRuleViolation.Remedy(hint, "Bursar"));
                    }
                }
                if (t.getCause() == t) break;
            }
            throw e;
        }
    }

    private static List<String> strings(Object v) {
        if (v == null) return List.of();
        try {
            Object arr = v instanceof java.sql.Array a ? a.getArray() : v;
            if (arr instanceof Object[] os) {
                List<String> out = new ArrayList<>();
                for (Object o : os) if (o != null) out.add(String.valueOf(o));
                return out;
            }
        } catch (java.sql.SQLException e) {
            return List.of();
        }
        return List.of();
    }
}
