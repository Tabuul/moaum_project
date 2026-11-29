package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
 * V793 — electives in the Summer Semester (the University's brief of 29 November 2026), through the API: a final-year student reads the
 * programme's own electives apart from the compulsory courses, selects one (confirmed by the pool, never waiting for the Academic Office)
 * and sees their Total Credit Earned, the requirement the Academic Office recorded (none is invented) and the projection move; another
 * programme's elective is refused until the Academic Office allows it for the programme, and is gone again when the rule is withdrawn;
 * the Summer's credit-unit maximum refuses an elective that would pass it; the Academic Office switches electives off; a student who
 * is neither final-year nor spillover keeps the restriction; the Bursary and a student may not set what the Academic Office sets; the
 * elective report holds the electives apart from every other course and exports as a CSV recorded on the export log.
 * The test makes its session CURRENT (an IT database has none of its own) and puts the calendar back.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class SummerElectivesIT {

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
    }

    String student(UUID id) {
        return TestTokens.token(id, List.of("student"));
    }

    private static Map<String, Object> row(List<Map<String, Object>> rows, String code) {
        return rows.stream().filter(x -> code.equals(x.get("course_code"))).findFirst().orElse(null);
    }

    private static Map<String, Object> tce(Map<String, Object> mine) {
        return (Map<String, Object>) mine.get("tce");
    }

    /** the undergraduate programmes the controls name, for the reader who asked */
    private static List<String> programmeCodes(Map<String, Object> controls) {
        return ((List<Map<String, Object>>) controls.get("programmes")).stream().map(x -> String.valueOf(x.get("code"))).toList();
    }

    @Test
    void aFinalYearStudentSelectsElectivesWithinTheCreditLoadAndSeesTheirTceWhileTheAcademicOfficeSetsThePool() {
        int y = it.freeYear(3100, 3900, 1, 1);
        String before = (y - 1) + "/" + y, session = y + "/" + (y + 1);
        it.session(before, y - 1);
        it.session(session, y);
        String beforeState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", before).query(String.class).single();
        String sessionState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", session).query(String.class).single();
        String previousCurrent = jdbc.sql("SELECT name FROM policy.academic_session WHERE state = 'CURRENT' ORDER BY starts_on DESC LIMIT 1").query(String.class).optional().orElse(null);
        String px = it.freeCoursePrefix("Z");
        String core = px + " 401", e1 = px + " 301", e2 = px + " 402", e3 = px + " 303";
        String yy = String.format("%02d", y % 100);
        int n = it.freeDraw(1000, 9000, k -> List.of("ZZELECA" + k, "ZZELECD" + k, "MOAU/" + px + "/" + yy + "/" + k, "MOAU/" + px + "/" + yy + "/" + (k + 1)));
        String prog = jdbc.sql("""
                SELECT 'C' || lpad(k::text, 5, '0') FROM generate_series(97000, 99999) k
                 WHERE NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = 'C' || lpad(k::text, 5, '0'))
                 ORDER BY random() LIMIT 1
                """).query(String.class).single();
        String prog2 = jdbc.sql("""
                SELECT 'C' || lpad(k::text, 5, '0') FROM generate_series(97000, 99999) k
                 WHERE NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = 'C' || lpad(k::text, 5, '0')) AND 'C' || lpad(k::text, 5, '0') <> :p
                 ORDER BY random() LIMIT 1
                """).param("p", prog).query(String.class).single();
        String matricA = "MOAU/" + px + "/" + yy + "/" + n, matricD = "MOAU/" + px + "/" + yy + "/" + (n + 1);
        String dept = jdbc.sql("SELECT dept_code FROM ref.programme WHERE category = 'UNDER GRADUATE' AND dept_code IS NOT NULL AND NOT archived ORDER BY code LIMIT 1")
                .query(String.class).single();
        try {
            it.db(() -> {
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE name = :n").param("n", before).update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT', senate_minute = coalesce(senate_minute, 'SEN/IT/793') WHERE name = :n").param("n", session).update();
                for (String p : List.of(prog, prog2)) {
                    jdbc.sql("""
                            INSERT INTO ref.programme (code, name, dept_code, faculty_code, category, min_score, final_level, duration_years, matric_code)
                            SELECT :p, 'B.Sc. Summer electives IT ' || :p, d.code, d.faculty_code, 'UNDER GRADUATE', 0, 400, 4, :x FROM ref.department d WHERE d.code = :d
                            ON CONFLICT (code) DO NOTHING
                            """).param("p", p).param("d", dept).param("x", px).update();
                }
                for (Object[] c : new Object[][] {{core, 3, 1, 400, "Core"}, {e1, 3, 1, 300, "Elective"}, {e2, 2, 2, 400, "Elective"}, {e3, 2, 1, 300, "Elective"}}) {
                    jdbc.sql("INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state) VALUES (:c, 'Summer electives IT ' || :c, :u, :s, :l, :d, :k, 'LIVE') ON CONFLICT (code) DO NOTHING")
                            .param("c", c[0]).param("u", c[1]).param("s", c[2]).param("l", c[3]).param("d", dept).param("k", c[4]).update();
                }
                jdbc.sql("INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES (:c, :p, 400, 'Core')").param("c", core).param("p", prog).update();
                jdbc.sql("INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES (:c, :p, 300, 'Elective')").param("c", e1).param("p", prog).update();
                jdbc.sql("INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES (:c, :p, 400, 'Elective')").param("c", e2).param("p", prog).update();
                jdbc.sql("INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES (:c, :p, 300, 'Elective')").param("c", e3).param("p", prog2).update();
                return null;
            });
            UUID a = it.student("ZZELECA" + n, prog, null, matricA, 400);
            UUID d = it.student("ZZELECD" + n, prog, null, matricD, 200);
            it.db(() -> {
                jdbc.sql("UPDATE people.student SET entry_session = :e WHERE id IN (:a, :d)").param("e", before).param("a", a).param("d", d).update();
                return null;
            });
            String path = "/api/v1/summer/" + session;
            String academic = ItSupport.token("academic");
            String bursar = ItSupport.token("bursar");

            // ── the Academic Office sets the Summer; the Bursary states the fees and the Bursar publishes them ──
            Map<String, Object> period = Map.of("state", "OPEN", "registrationOpens", LocalDate.now().minusDays(1).toString(), "registrationCloses", LocalDate.now().plusDays(10).toString(),
                    "examsFrom", LocalDate.now().plusDays(20).toString(), "examsTo", LocalDate.now().plusDays(25).toString(), "resultsDue", LocalDate.now().plusDays(30).toString(),
                    "categories", List.of("FINAL_YEAR", "SPILLOVER", "BEYOND_DURATION", "AUTHORISED"), "reason", "The Summer of the session, Senate approved");
            assertThat(it.call(academic, HttpMethod.PUT, path, period).getStatusCode().value()).isEqualTo(200);
            ResponseEntity<Map> stated = it.call(ItSupport.token("studentaccounts"), HttpMethod.POST, "/api/v1/finance/summer-fees",
                    Map.of("session", session, "programme", prog, "programmeFee", 50000, "courseFee", 5000, "reason", "The Summer fees approved by management"));
            assertThat(stated.getStatusCode().value()).as(String.valueOf(stated.getBody())).isEqualTo(200);
            assertThat(it.call(bursar, HttpMethod.POST, "/api/v1/finance/summer-fees/" + stated.getBody().get("id") + "/publish", Map.of()).getStatusCode().value()).isEqualTo(200);

            // ── the student reads the compulsory course and, apart, the programme's own electives; another programme's is not there ──
            Map<String, Object> mine = it.get(student(a), "/api/v1/me/summer?session=" + session).getBody();
            List<Map<String, Object>> courses = (List<Map<String, Object>>) mine.get("courses");
            assertThat(courses).filteredOn(x -> "ELECTIVE".equals(x.get("source"))).extracting(x -> x.get("course_code")).containsExactlyInAnyOrder(e1, e2);
            assertThat(courses).filteredOn(x -> !"ELECTIVE".equals(x.get("source"))).extracting(x -> x.get("course_code")).containsExactly(core);
            assertThat(courses).extracting(x -> x.get("course_code")).doesNotContain(e3);
            assertThat(courses).filteredOn(x -> "ELECTIVE".equals(x.get("source"))).allSatisfy(x -> assertThat(x).containsEntry("selectable", true).containsEntry("basis", "ELECTIVE").doesNotContainKey("verification"));
            // the TCE: what the portal calculates (nothing yet), no requirement of the portal's own, the cap the academic policy gives the level
            Map<String, Object> t0 = tce(mine);
            int policyMax = jdbc.sql("SELECT max_units FROM policy.level_limit WHERE level = 400").query(Integer.class).single();
            assertThat(t0).containsEntry("current", 0).containsEntry("electivesOpen", true).containsEntry("cap", policyMax).containsEntry("electiveUnits", 0);
            assertThat(t0).doesNotContainKeys("requirement", "remaining", "met");

            // ── an elective is selected, confirmed by the pool, charged the Summer course fee; the TCE projection moves ──
            ResponseEntity<Map> chosen = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e1)));
            assertThat(chosen.getStatusCode().value()).as(String.valueOf(chosen.getBody())).isEqualTo(200);
            Map<String, Object> picked = row((List<Map<String, Object>>) chosen.getBody().get("courses"), e1);
            assertThat(picked).containsEntry("status", "SELECTED").containsEntry("basis", "ELECTIVE").containsEntry("verification", "CONFIRMED_OUTSTANDING").containsEntry("verified_via", "ELECTIVE_POOL");
            assertThat(new BigDecimal(String.valueOf(((Map<String, Object>) chosen.getBody().get("account")).get("due")))).isEqualByComparingTo("55000");
            assertThat(tce(chosen.getBody())).containsEntry("electiveUnits", 3).containsEntry("electiveCourses", 1).containsEntry("projected", 3).containsEntry("unitsHeld", 3).containsEntry("otherUnits", 0);
            assertThat((Map<String, Object>) chosen.getBody().get("summary")).containsEntry("selected", 1).containsEntry("pending", 0)
                    // an elective is confirmed by the pool, not by the results: the summary counts it apart from the courses the results confirm (V793, third review)
                    .containsEntry("confirmed", 0).containsEntry("electives", 1);

            // ── an elective of another programme is refused; the Academic Office allows it for the programme and withdraws that again ──
            ResponseEntity<Map> unrelated = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e3)));
            assertThat(unrelated.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(unrelated.getBody())).contains("SUMMER_COURSE_NOT_AVAILABLE");
            Map<String, Object> allow = Map.of("course", e3, "effect", "ALLOW", "scope", "PROGRAMME", "scopeCode", prog, "reason", "The department allows this elective for its students");
            assertThat(it.call(student(a), HttpMethod.POST, path + "/electives/rules", allow).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(bursar, HttpMethod.POST, path + "/electives/rules", allow).getStatusCode().value()).isEqualTo(403);
            ResponseEntity<Map> ruled = it.call(academic, HttpMethod.POST, path + "/electives/rules", allow);
            assertThat(ruled.getStatusCode().value()).as(String.valueOf(ruled.getBody())).isEqualTo(200);
            String rule = String.valueOf(ruled.getBody().get("id"));
            assertThat(row((List<Map<String, Object>>) it.get(student(a), "/api/v1/me/summer?session=" + session).getBody().get("courses"), e3))
                    .containsEntry("source", "ELECTIVE").containsEntry("selectable", true);
            List<Map<String, Object>> rules = (List<Map<String, Object>>) it.get(bursar, path + "/electives").getBody().get("rules");
            assertThat(rules).extracting(x -> x.get("course_code"), x -> x.get("effect"), x -> x.get("scope")).contains(org.assertj.core.groups.Tuple.tuple(e3, "ALLOW", "PROGRAMME"));
            assertThat(it.call(academic, HttpMethod.POST, path + "/electives/rules", allow).getStatusCode().value()).isEqualTo(422);   // the same rule twice
            assertThat(it.call(student(a), HttpMethod.POST, path + "/electives/rules/" + rule + "/withdraw", Map.of("reason", "a student has no say here")).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(academic, HttpMethod.POST, path + "/electives/rules/" + rule + "/withdraw", Map.of("reason", "The department withdraws it again")).getStatusCode().value()).isEqualTo(200);
            assertThat((List<Map<String, Object>>) it.get(student(a), "/api/v1/me/summer?session=" + session).getBody().get("courses")).extracting(x -> x.get("course_code")).doesNotContain(e3);
            assertThat(it.call(academic, HttpMethod.POST, path + "/electives/rules/" + rule + "/withdraw", Map.of("reason", "The department withdraws it once more")).getStatusCode().value()).isEqualTo(422);

            // ── the credit load: a Summer maximum of four units refuses a second elective (3 held + 2 > 4); lifted, it is taken ──
            Map<String, Object> cap = new HashMap<>(Map.of("open", true, "reason", "A Summer maximum of four credit units"));
            cap.put("maxUnits", 4);
            assertThat(it.call(student(a), HttpMethod.PUT, path + "/electives/settings", cap).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(academic, HttpMethod.PUT, path + "/electives/settings", cap).getStatusCode().value()).isEqualTo(200);
            assertThat(tce(it.get(student(a), "/api/v1/me/summer?session=" + session).getBody())).containsEntry("cap", Math.min(4, policyMax)).containsEntry("capRemaining", 1);
            ResponseEntity<Map> over = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e2)));
            assertThat(over.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(over.getBody())).contains("SUMMER_UNIT_CEILING");
            cap.put("maxUnits", null);
            assertThat(it.call(academic, HttpMethod.PUT, path + "/electives/settings", cap).getStatusCode().value()).isEqualTo(200);
            ResponseEntity<Map> second = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e2)));
            assertThat(second.getStatusCode().value()).as(String.valueOf(second.getBody())).isEqualTo(200);
            assertThat(tce(second.getBody())).containsEntry("electiveUnits", 5).containsEntry("electiveCourses", 2).containsEntry("projected", 5);

            // ── the requirement: recorded by the Academic Office alone, with the document that states it; the remainder follows it ──
            Map<String, Object> requirement = new HashMap<>(Map.of("programme", prog, "units", 130, "reference", "Programme document, page 12", "reason", "Recorded from the approved programme document"));
            assertThat(it.call(bursar, HttpMethod.PUT, "/api/v1/summer/tce-requirements", requirement).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(student(a), HttpMethod.PUT, "/api/v1/summer/tce-requirements", requirement).getStatusCode().value()).isEqualTo(403);
            ResponseEntity<Map> recorded = it.call(academic, HttpMethod.PUT, "/api/v1/summer/tce-requirements", requirement);
            assertThat(recorded.getStatusCode().value()).as(String.valueOf(recorded.getBody())).isEqualTo(200);
            Map<String, Object> t1 = tce(it.get(student(a), "/api/v1/me/summer?session=" + session).getBody());
            assertThat((Map<String, Object>) t1.get("requirement")).containsEntry("units", 130).containsEntry("reference", "Programme document, page 12");
            assertThat(t1).containsEntry("remaining", 130).containsEntry("met", false).containsEntry("projected", 5).containsEntry("projectedRemaining", 125).containsEntry("projectedMet", false);
            requirement.put("units", 0);   // no units at all: the request is refused before it reaches the database
            assertThat(it.call(academic, HttpMethod.PUT, "/api/v1/summer/tce-requirements", requirement).getStatusCode().value()).isEqualTo(400);
            requirement.put("units", 130);
            requirement.put("programme", "NOPROG");   // a programme that is not an undergraduate one of the register: the database refuses
            ResponseEntity<Map> noProgramme = it.call(academic, HttpMethod.PUT, "/api/v1/summer/tce-requirements", requirement);
            assertThat(noProgramme.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(noProgramme.getBody())).contains("TCE_PROGRAMME");
            List<Map<String, Object>> recordedList = (List<Map<String, Object>>) (List<?>) it.getList(bursar, "/api/v1/summer/tce-requirements").getBody();
            assertThat(recordedList).extracting(x -> x.get("programme_code"), x -> x.get("tce_units")).contains(org.assertj.core.groups.Tuple.tuple(prog, 130));
            String reqId = String.valueOf(recordedList.stream().filter(x -> prog.equals(x.get("programme_code"))).findFirst().orElseThrow().get("id"));

            // ── an elective taken off the selection takes its units off the projection ──
            ResponseEntity<Map> off = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/unselect", Map.of("session", session, "course", e1));
            assertThat(off.getStatusCode().value()).isEqualTo(200);
            assertThat(tce(off.getBody())).containsEntry("electiveUnits", 2).containsEntry("projected", 2).containsEntry("projectedRemaining", 128);

            // ── a student who is neither final-year nor spillover keeps the restriction ──
            ResponseEntity<Map> notEligible = it.call(student(d), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e1)));
            assertThat(notEligible.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(notEligible.getBody())).contains("SUMMER_NOT_ELIGIBLE");

            // ── the Academic Office switches electives off: none is offered or selected, and an elective already selected stands ──
            Map<String, Object> closed = new HashMap<>(Map.of("open", false, "reason", "No electives this Summer, for the test"));
            closed.put("maxUnits", null);
            assertThat(it.call(academic, HttpMethod.PUT, path + "/electives/settings", closed).getStatusCode().value()).isEqualTo(200);
            Map<String, Object> shut = it.get(student(a), "/api/v1/me/summer?session=" + session).getBody();
            assertThat(tce(shut)).containsEntry("electivesOpen", false);
            assertThat((List<Map<String, Object>>) shut.get("courses")).filteredOn(x -> "ELECTIVE".equals(x.get("source"))).extracting(x -> x.get("course_code")).containsExactly(e2);
            ResponseEntity<Map> refused = it.call(student(a), HttpMethod.POST, "/api/v1/me/summer/select", Map.of("session", session, "courses", List.of(e1)));
            assertThat(refused.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(refused.getBody())).contains("SUMMER_COURSE_NOT_AVAILABLE");
            closed.put("open", true);
            assertThat(it.call(academic, HttpMethod.PUT, path + "/electives/settings", closed).getStatusCode().value()).isEqualTo(200);

            // ── the elective report holds the electives apart from every other course; the CSV is recorded on the export log ──
            Map<String, Object> report = it.get(academic, path + "/electives/report?group=COURSE").getBody();
            List<Map<String, Object>> reportRows = (List<Map<String, Object>>) report.get("rows");
            Map<String, Object> e2Row = reportRows.stream().filter(x -> e2.equals(x.get("groupCode"))).findFirst().orElseThrow();
            assertThat(e2Row).containsEntry("electiveCourses", 1).containsEntry("otherCourses", 0).containsEntry("electiveUnits", 2);
            assertThat(it.get(student(a), path + "/electives/report").getStatusCode().value()).isEqualTo(403);
            assertThat(it.get(academic, path + "/electives/report?group=NONSENSE").getStatusCode().value()).isEqualTo(422);
            long exportsBefore = jdbc.sql("SELECT count(*) FROM platform.export_log WHERE report = 'Summer elective report' AND format = 'CSV'").query(Long.class).single();
            ResponseEntity<byte[]> csv = it.getBytes(academic, path + "/electives/report/export?group=COURSE");
            assertThat(csv.getStatusCode().value()).isEqualTo(200);
            assertThat(String.valueOf(csv.getHeaders().getContentType())).startsWith("text/csv");
            String text = new String(csv.getBody(), StandardCharsets.UTF_8);
            assertThat(text).startsWith("﻿Group,Name,Students selecting,Students with electives,Students with other courses").contains(e2);
            assertThat(jdbc.sql("SELECT count(*) FROM platform.export_log WHERE report = 'Summer elective report' AND format = 'CSV'").query(Long.class).single()).isEqualTo(exportsBefore + 1);

            // ── the Academic Office removes the requirement; the student is told none is recorded again ──
            assertThat(it.call(student(a), HttpMethod.POST, "/api/v1/summer/tce-requirements/" + reqId + "/remove", Map.of("reason", "a student has no say here")).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(academic, HttpMethod.POST, "/api/v1/summer/tce-requirements/" + reqId + "/remove", Map.of("reason", "The document was superseded, for the test")).getStatusCode().value()).isEqualTo(200);
            assertThat(tce(it.get(student(a), "/api/v1/me/summer?session=" + session).getBody())).doesNotContainKeys("requirement", "remaining");

            // ── the programme's own electives, as the Academic Office reads them ──
            List<Map<String, Object>> offered = (List<Map<String, Object>>) (List<?>) it.getList(academic, path + "/electives/offered?programme=" + prog).getBody();
            assertThat(offered).extracting(x -> x.get("course_code"), x -> x.get("state")).containsExactlyInAnyOrder(org.assertj.core.groups.Tuple.tuple(e1, "AVAILABLE"), org.assertj.core.groups.Tuple.tuple(e2, "AVAILABLE"));

            // ── readers are held to their unit: a Head of Department and a Dean read the programmes, the offer list and the report of their own department and faculty,
            //    another department's or faculty's reader reads none of them, and none of them sets anything ──
            String faculty = jdbc.sql("SELECT faculty_code FROM ref.department WHERE code = :d").param("d", dept).query(String.class).single();
            String otherDept = jdbc.sql("SELECT d.code FROM ref.department d WHERE d.ended_on IS NULL AND d.faculty_code <> :f ORDER BY d.code LIMIT 1").param("f", faculty).query(String.class).single();
            String otherFaculty = jdbc.sql("SELECT faculty_code FROM ref.department WHERE code = :d").param("d", otherDept).query(String.class).single();
            String hod = it.officer("hod", "department", dept), otherHod = it.officer("hod", "department", otherDept);
            String dean = it.officer("dean", "faculty", faculty), otherDean = it.officer("dean", "faculty", otherFaculty);
            for (String own : List.of(hod, dean)) {
                assertThat(programmeCodes(it.get(own, path + "/electives").getBody())).contains(prog, prog2);
                assertThat(it.getList(own, path + "/electives/offered?programme=" + prog).getStatusCode().value()).isEqualTo(200);
                List<Map<String, Object>> ownRows = (List<Map<String, Object>>) it.get(own, path + "/electives/report?group=COURSE").getBody().get("rows");
                assertThat(ownRows).extracting(x -> x.get("groupCode")).contains(e2);
            }
            for (String other : List.of(otherHod, otherDean)) {
                assertThat(programmeCodes(it.get(other, path + "/electives").getBody())).doesNotContain(prog, prog2);
                assertThat(it.get(other, path + "/electives/offered?programme=" + prog).getStatusCode().value()).isEqualTo(422);   // a problem answer, not a list
                List<Map<String, Object>> otherRows = (List<Map<String, Object>>) it.get(other, path + "/electives/report?group=COURSE").getBody().get("rows");
                assertThat(otherRows).extracting(x -> x.get("groupCode")).doesNotContain(e2);
                assertThat(new String(it.getBytes(other, path + "/electives/report/export?group=COURSE").getBody(), StandardCharsets.UTF_8)).doesNotContain(e2);
            }
            // a reader asking for another unit by name is refused by the scope, not shown it; and no reader of a unit sets anything
            assertThat(it.get(hod, path + "/electives/report?dept=" + otherDept).getStatusCode().value()).isEqualTo(422);
            assertThat(it.get(dean, path + "/electives/report?faculty=" + otherFaculty).getStatusCode().value()).isEqualTo(422);
            assertThat(it.call(hod, HttpMethod.POST, path + "/electives/rules", allow).getStatusCode().value()).isEqualTo(403);
            assertThat(it.call(dean, HttpMethod.PUT, path + "/electives/settings", closed).getStatusCode().value()).isEqualTo(403);
        } finally {
            it.db(() -> {
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", sessionState).param("n", session).update();
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", beforeState).param("n", before).update();
                if (previousCurrent != null && !previousCurrent.equals(session)) jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT' WHERE name = :n").param("n", previousCurrent).update();
                return null;
            });
        }
    }
}
