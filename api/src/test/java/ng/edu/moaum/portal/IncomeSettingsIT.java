package ng.edu.moaum.portal;

import static ng.edu.moaum.portal.IncomeHttp.INCOME;
import static ng.edu.moaum.portal.IncomeHttp.map;
import static ng.edu.moaum.portal.IncomeHttp.ok;
import static ng.edu.moaum.portal.IncomeHttp.refused;
import static ng.edu.moaum.portal.IncomeHttp.rows;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * V815: the income report's settings. The Bursar (and ICT, admin and super) names the lines of the report — a name is upper case, carries
 * no code, and is another category's only when the Bursar says so — and only the Bursar assigns categories to a Students Account Officer
 * (an officer with none reads every category; taking the last one away needs the Bursar's confirmation). A super, ICT or admin account
 * cannot grant itself a finance reader office, whoever else it grants it to. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class IncomeSettingsIT {

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    IncomeHttp http;
    final String bursar = ItSupport.token("bursar");
    final List<Runnable> undo = new ArrayList<>();

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        http = new IncomeHttp(port);
    }

    @AfterEach
    void putTheNamesBack() {
        for (Runnable r : undo) {
            try {
                r.run();
            } catch (RuntimeException ignored) {
                // a category no other test reads
            }
        }
        undo.clear();
    }

    private String category(String code, String label, String pattern) {
        ResponseEntity<Map> stated = it.call(bursar, HttpMethod.PUT, "/api/v1/analytics/finance/categories/" + code,
                Map.of("label", label, "pattern", pattern, "ord", 67, "revenue", true, "active", true));
        assertThat(stated.getStatusCode().value()).as(String.valueOf(stated.getBody())).isEqualTo(200);
        undo.add(() -> {
            Map<String, Object> reset = new java.util.LinkedHashMap<>();
            reset.put("reportLabel", null);
            reset.put("reason", "integration test");
            http.put(bursar, INCOME + "/report-labels/" + code, reset);
            it.call(bursar, HttpMethod.PUT, "/api/v1/analytics/finance/categories/" + code,
                    Map.of("label", label, "pattern", pattern, "ord", 67, "revenue", true, "active", false));
        });
        return code;
    }

    /** a person with a live Students Account Officer grant */
    private UUID officer() {
        UUID p = it.person(it.freeNumber("ZZ-INC-SAO-", 6), "ZZINCSAO");
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.office_assignment (id, person_id, office_code, scope_kind, scope_id, instrument, granted_by, valid_from)
                VALUES (gen_random_uuid(), :p, 'studentaccounts', 'institution', NULL, 'integration test', :p, current_date)
                """).param("p", p).update());
        return p;
    }

    @Test
    void theBursarAndIctNameTheLinesNobodyElseDoesAndANameBelongsToOneCategoryUnlessTheBursarMergesThem() {
        int n = it.freeDraw(1000, 10000, k -> List.of("ZZINCS" + k));
        String a = category("INCSA_" + n, "Settings alpha " + n, "^settings alpha " + n);
        String b = category("INCSB_" + n, "Settings beta " + n, "^settings beta " + n);
        String url = INCOME + "/report-labels/" + b;

        // the screen's list: every category but OTHER, with the name it carries on the report
        Map<String, Object> settings = ok(http.get(bursar, INCOME + "/settings"));
        List<Map<String, Object>> labels = rows(settings.get("labels"));
        assertThat(labels.stream().map(l -> String.valueOf(l.get("code")))).contains(a, b, "SCHOOL_FEES").doesNotContain("OTHER");
        Map<String, Object> alpha = labels.stream().filter(l -> a.equals(l.get("code"))).findFirst().orElseThrow();
        assertThat(alpha.get("effective")).isEqualTo(("Settings alpha " + n).toUpperCase());
        assertThat(alpha.get("reportLabel")).isNull();
        assertThat(rows(settings.get("categories")).stream().map(c -> String.valueOf(c.get("code")))).contains("OTHER");
        assertThat(settings.get("canGrant")).isEqualTo(true);

        // who may set a name: the Bursary, ICT, admin and super; a lecturer, the Finance Controller and an auditor may not
        for (String office : List.of("lecturer", "financecontroller", "audit", "studentaccounts")) {
            assertThat(http.put(ItSupport.token(office), url, Map.of("reportLabel", "NO ONES", "reason", "integration test")).getStatusCode().value()).as(office).isEqualTo(403);
            assertThat(http.get(ItSupport.token(office), INCOME + "/settings").getStatusCode().value()).as(office + " settings").isEqualTo(403);
        }
        // ICT sees the names and not the officers; it cannot assign categories
        Map<String, Object> ict = ok(http.get(ItSupport.token("ict"), INCOME + "/settings"));
        assertThat(rows(ict.get("officers"))).isEmpty();
        assertThat(ict.get("canGrant")).isEqualTo(false);

        // a name: upper case, normalised, returned as the report shows it
        ResponseEntity<Map> named = http.put(ItSupport.token("ict"), url, Map.of("reportLabel", "  beta   levy " + n, "reason", "integration test"));
        assertThat(named.getStatusCode().value()).as(String.valueOf(named.getBody())).isEqualTo(200);
        assertThat(named.getBody().get("code")).isEqualTo(b);
        assertThat(named.getBody().get("effective")).isEqualTo("BETA LEVY " + n);
        // the names a report may not carry are refused
        for (String bad : List.of("S001 BETA", "12345", "x", "A".repeat(81), "BETA <script>")) {
            ResponseEntity<Map> r = http.put(bursar, url, Map.of("reportLabel", bad, "reason", "integration test"));
            assertThat(r.getStatusCode().value()).as(bad).isEqualTo(422);
            assertThat(String.valueOf(r.getBody())).as(bad).contains("REPORT_LABEL_INVALID");
        }
        refused(http.put(bursar, url, Map.of("reportLabel", "BETA ONE " + n, "reason", "x")), 422, "REPORT_LABEL_REASON");
        refused(http.put(bursar, INCOME + "/report-labels/OTHER", Map.of("reportLabel", "SOMETHING", "reason", "integration test")), 422, "REPORT_LABEL_CATEGORY");
        refused(http.put(bursar, INCOME + "/report-labels/NO_SUCH_CATEGORY_" + n, Map.of("reportLabel", "SOMETHING", "reason", "integration test")), 422, "REPORT_LABEL_CATEGORY");

        // another category's name: refused for ICT, the Bursar may merge two categories into one line on purpose
        String alphaName = ("Settings alpha " + n).toUpperCase();
        refused(http.put(ItSupport.token("ict"), url, Map.of("reportLabel", alphaName, "reason", "integration test")), 422, "REPORT_LABEL_COLLISION");
        // the name is judged as the report shows it: the same name with a full stop is the same line, and a name that reads as a number alone is no name
        refused(http.put(ItSupport.token("ict"), url, Map.of("reportLabel", alphaName + ".", "reason", "integration test")), 422, "REPORT_LABEL_COLLISION");
        refused(http.put(ItSupport.token("ict"), url, Map.of("reportLabel", "1234-", "reason", "integration test")), 422, "REPORT_LABEL_INVALID");
        // a name led by two item codes is judged as the report shows it, not as one tidy pass leaves it
        refused(http.put(ItSupport.token("ict"), url, Map.of("reportLabel", "1234-5678-" + alphaName.toLowerCase(), "reason", "integration test")), 422, "REPORT_LABEL_COLLISION");
        refused(http.put(ItSupport.token("ict"), url, Map.of("reportLabel", "123-456-7890-", "reason", "integration test")), 422, "REPORT_LABEL_INVALID");
        ResponseEntity<Map> merged = http.put(bursar, url, Map.of("reportLabel", alphaName, "reason", "the two are one line on the report"));
        assertThat(merged.getStatusCode().value()).as(String.valueOf(merged.getBody())).isEqualTo(200);
        assertThat(merged.getBody().get("effective")).isEqualTo(alphaName);
    }

    @Test
    void theNamesAreReadWhereTheyAreSetNotInAnotherOfTheHoldersOffices() {
        // one person holding ICT and an office that has nothing to do with the report reads the settings acting as ICT, and is refused acting as the other
        String both = TestTokens.token(UUID.randomUUID(), List.of("ict", "lecturer"));
        refused(http.getAs(both, "lecturer", INCOME + "/settings"), 403, null);
        ok(http.getAs(both, "ict", INCOME + "/settings"));
        // the Bursar's office reads the officers; ICT's does not
        assertThat(ok(http.getAs(ItSupport.token("bursar"), "bursar", INCOME + "/settings")).get("canGrant")).isEqualTo(true);
    }

    @Test
    void onlyTheBursarAssignsCategoriesAndTheSetIsReplacedAtomicallyAndTheLastOneNeedsTheBursarsConfirmation() {
        UUID sao = officer();
        String url = INCOME + "/officers/" + sao + "/categories";
        String body = "integration test";

        // nobody but the Bursar: not super, not ict, not admin, not the officer
        for (String office : List.of("super", "ict", "admin", "studentaccounts", "lecturer")) {
            assertThat(http.put(ItSupport.token(office), url, Map.of("categories", List.of("GST"), "reason", body, "clear", false)).getStatusCode().value()).as(office).isEqualTo(403);
        }
        // the refusals of the database itself, as the Bursar
        refused(http.put(bursar, url, Map.of("categories", List.of("NO_SUCH_CATEGORY"), "reason", body, "clear", false)), 422, "REPORT_GRANT_CATEGORY");
        refused(http.put(bursar, url, Map.of("categories", List.of("GST"), "reason", "x", "clear", false)), 422, "REPORT_GRANT_REASON");
        UUID noGrant = it.person(it.freeNumber("ZZ-INC-NG-", 6), "ZZINCNG");
        refused(http.put(bursar, INCOME + "/officers/" + noGrant + "/categories", Map.of("categories", List.of("GST"), "reason", body, "clear", false)), 422, "REPORT_GRANT_PERSON");

        // a set, then another: what is no longer listed is ended, the answer is the set in order
        ResponseEntity<Map> first = http.put(bursar, url, Map.of("categories", List.of("SCHOOL_FEES", "GST"), "reason", body, "clear", false));
        assertThat(first.getStatusCode().value()).as(String.valueOf(first.getBody())).isEqualTo(200);
        assertThat((List<String>) first.getBody().get("categories")).containsExactly("GST", "SCHOOL_FEES");
        ResponseEntity<Map> second = http.put(bursar, url, Map.of("categories", List.of("gst", "ACCEPTANCE"), "reason", body, "clear", false));
        assertThat((List<String>) second.getBody().get("categories")).containsExactly("ACCEPTANCE", "GST");
        // the ended grant is kept, not deleted
        assertThat(jdbc.sql("SELECT count(*) FROM finance.report_category_grant WHERE person_id = :p AND category_code = 'SCHOOL_FEES' AND ended_at IS NOT NULL")
                .param("p", sao).query(Long.class).single()).isEqualTo(1L);
        assertThat(jdbc.sql("SELECT count(*) FROM finance.report_category_grant WHERE person_id = :p AND ended_at IS NULL").param("p", sao).query(Long.class).single()).isEqualTo(2L);
        // the Bursar's screen lists the officer with the set
        Map<String, Object> mine = rows(ok(http.get(bursar, INCOME + "/settings")).get("officers")).stream()
                .filter(o -> sao.toString().equals(String.valueOf(o.get("personId")))).findFirst().orElseThrow();
        assertThat((List<String>) mine.get("categories")).containsExactly("ACCEPTANCE", "GST");

        // an empty set is not an accident: refused until the Bursar confirms, then every restriction is gone
        refused(http.put(bursar, url, Map.of("categories", List.of(), "reason", body, "clear", false)), 422, "REPORT_GRANT_CLEAR_CONFIRM");
        assertThat((List<String>) ok(http.put(bursar, url, Map.of("categories", List.of(), "reason", body, "clear", true))).get("categories")).isEmpty();
        assertThat(jdbc.sql("SELECT count(*) FROM finance.report_category_grant WHERE person_id = :p AND ended_at IS NULL").param("p", sao).query(Long.class).single()).isZero();
        // an officer who has none is cleared with no fuss
        assertThat(http.put(bursar, url, Map.of("categories", List.of(), "reason", body, "clear", false)).getStatusCode().value()).isEqualTo(200);
        // the table is closed to a write that did not come through the door
        assertThat(jdbc.sql("SELECT count(*) FROM finance.report_category_grant WHERE person_id = :p").param("p", sao).query(Long.class).single()).isEqualTo(3L);
    }

    @Test
    void aSuperIctOrAdminAccountCannotGrantItselfAFinanceReaderOfficeButGrantsItToAnotherPersonAndTheFacultyOfficeNeedsItsFaculty() {
        for (String office : List.of("super", "ict", "admin")) {
            UUID self = it.person(it.freeNumber("ZZ-INC-SG-", 6), "ZZINCSG" + office.toUpperCase());
            UUID another = it.person(it.freeNumber("ZZ-INC-SG-", 6), "ZZINCSGO" + office.toUpperCase());
            String token = TestTokens.token(self, List.of(office));
            String grants = "/api/v1/iam/persons/" + self + "/office-assignments";
            for (String finance : List.of("bursar", "studentaccounts", "financecontroller")) {
                Map<String, Object> grant = new java.util.LinkedHashMap<>();
                grant.put("officeCode", finance);
                grant.put("scopeKind", finance.equals("financecontroller") ? "college" : "institution");
                if (finance.equals("financecontroller")) grant.put("scopeId", "CHS");
                grant.put("instrument", "IncomeSettingsIT");
                ResponseEntity<Map> r = http.post(token, grants, grant);
                assertThat(r.getStatusCode().is4xxClientError()).as(office + " granting itself " + finance + ": " + r.getBody()).isTrue();
                assertThat(String.valueOf(r.getBody())).as(office + " " + finance).contains("OFFICE_SELF_GRANT");
            }
            assertThat(jdbc.sql("SELECT count(*) FROM iam.office_assignment WHERE person_id = :p AND office_code IN ('bursar','studentaccounts','financecontroller')")
                    .param("p", self).query(Long.class).single()).as(office + " holds none of them").isZero();
            // the same grants to another person are accepted (the Registrar, Vice-Chancellor and ICT offices grant offices)
            ResponseEntity<Map> other = http.post(token, "/api/v1/iam/persons/" + another + "/office-assignments",
                    Map.of("officeCode", "studentaccounts", "scopeKind", "institution", "instrument", "IncomeSettingsIT"));
            assertThat(other.getStatusCode().value()).as(office + " granting another: " + other.getBody()).isEqualTo(201);
            // an office that is not a finance reader is not what the guard is about
            ResponseEntity<Map> lecturer = http.post(token, grants, Map.of("officeCode", "lecturer", "scopeKind", "department", "scopeId", "MTC", "instrument", "IncomeSettingsIT"));
            assertThat(lecturer.getStatusCode().value()).as(office + " granting itself lecturer: " + lecturer.getBody()).isEqualTo(201);
        }
        // the Faculty Financial Controller is granted over a faculty: none named is refused, one named is stored by its code
        UUID p = it.person(it.freeNumber("ZZ-INC-FF-", 6), "ZZINCFFG");
        String registrar = ItSupport.token("registrar");
        String grants = "/api/v1/iam/persons/" + p + "/office-assignments";
        ResponseEntity<Map> none = http.post(registrar, grants, Map.of("officeCode", "facultyfinance", "scopeKind", "institution", "instrument", "IncomeSettingsIT"));
        assertThat(none.getStatusCode().value()).as(String.valueOf(none.getBody())).isEqualTo(422);
        assertThat(String.valueOf(none.getBody())).contains("OFFICE_SCOPE_REQUIRED");
        String faculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = 'C00023'").query(String.class).single();
        ResponseEntity<Map> granted = http.post(registrar, grants, Map.of("officeCode", "facultyfinance", "scopeKind", "faculty", "scopeId", faculty, "instrument", "IncomeSettingsIT"));
        assertThat(granted.getStatusCode().value()).as(String.valueOf(granted.getBody())).isEqualTo(201);
        assertThat(granted.getBody().get("scopeId")).isEqualTo(faculty);
        // and the office exists on the register as the Faculty Financial Controller
        assertThat(jdbc.sql("SELECT label FROM ref.office WHERE code = 'facultyfinance'").query(String.class).single()).isEqualTo("Faculty Financial Controller");
        assertThat(jdbc.sql("SELECT scope_kind FROM ref.office WHERE code = 'facultyfinance'").query(String.class).single()).isEqualTo("faculty");
    }
}
