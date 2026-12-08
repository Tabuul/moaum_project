package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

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
 * V810 — the MBBS session and MBBS cohorts through the API (the owner's master prompt of 8 December 2026, "for MBBS only; don't touch
 * the main University session settings"): the College sets the MBBS session (refused while it would move nobody, unless acknowledged),
 * the University's session untouched; creates a cohort a session behind; finds MBBS students by filters; previews and assigns them (another
 * programme's student refused) — their session follows the cohort's everywhere a /me page reads and they no longer choose it alone; a
 * second cohort at the same level in the University's session; a transfer refused until asked as one, then made with the history kept;
 * the dashboard and the member lists; a promotion the officer ticks; a calendar whose registration period narrows registration; offices
 * that may not act refused (a reader by its authority, a Dean of another faculty by the database); Internal Audit reads every act. The
 * test opens two sessions of its own, makes the later CURRENT and puts the calendar, the MBBS session and its cohorts back.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class MbbsCohortIT {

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

    static Map<String, Object> body(Object... kv) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    @Test
    void theCollegeKeepsMbbsCohortsInTheirOwnSessionsWhileTheUniversitysSessionIsUntouched() {
        String before = "2972/2973", latest = "2973/2974";
        it.session(before, 2972);
        it.session(latest, 2973);
        String beforeState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", before).query(String.class).single();
        String latestState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", latest).query(String.class).single();
        String previousCurrent = jdbc.sql("SELECT name FROM policy.academic_session WHERE state = 'CURRENT' ORDER BY starts_on DESC LIMIT 1").query(String.class).optional().orElse(null);
        String mbbs = jdbc.sql("SELECT programme_code FROM college.programme_rule ORDER BY programme_code LIMIT 1").query(String.class).single();
        String other = jdbc.sql("SELECT p.code FROM ref.programme p WHERE p.category = 'UNDER GRADUATE' AND NOT p.archived AND NOT college.runs_programme(p.code) ORDER BY p.code LIMIT 1")
                .query(String.class).single();
        int n = it.freeDraw(1000, 9000, k -> List.of("ZZCOHA" + k, "ZZCOHB" + k, "ZZCOHC" + k, "ZZCOHX" + k, "MOAU/V810/" + k, "MOAU/V810/" + (k + 1),
                "MOAU/V810/" + (k + 2), "MOAU/V810/" + (k + 3)));
        String codeA = "ITA" + n, codeB = "ITB" + n;
        try {
            it.db(() -> {
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE name = :n").param("n", before).update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT', senate_minute = coalesce(senate_minute, 'SEN/IT/810') WHERE name = :n").param("n", latest).update();
                jdbc.sql("UPDATE college.programme_session SET session = NULL, rolled_over_to = NULL WHERE programme_code = :p").param("p", mbbs).update();
                jdbc.sql("UPDATE college.programme_rule SET sessions_behind_max = 1 WHERE programme_code = :p").param("p", mbbs).update();
                return null;
            });
            UUID a1 = it.student("ZZCOHA" + n, mbbs, null, "MOAU/V810/" + n, 300);
            UUID a2 = it.student("ZZCOHB" + n, mbbs, null, "MOAU/V810/" + (n + 1), 300);
            UUID a3 = it.student("ZZCOHC" + n, mbbs, null, "MOAU/V810/" + (n + 2), 300);
            UUID plain = it.student("ZZCOHX" + n, other, null, "MOAU/V810/" + (n + 3), 300);
            it.db(() -> jdbc.sql("UPDATE people.student SET entry_session = :e, entry_level = 100 WHERE id IN (:a, :b, :c, :d)")
                    .param("e", before).param("a", a1).param("b", a2).param("c", a3).param("d", plain).update());

            String provost = it.officer("provost", "college", "CHS");
            String audit = ItSupport.token("audit");

            // ── the MBBS session: the University's now; alone it moves nobody — refused unless acknowledged; the University's untouched ──
            Map<String, Object> ms = it.get(provost, "/api/v1/college/mbbs-session").getBody();
            assertThat(ms).containsEntry("session", latest).containsEntry("own", false).containsEntry("university", latest);
            ResponseEntity<Map> nobody = it.call(provost, HttpMethod.POST, "/api/v1/college/mbbs-session",
                    body("session", before, "expected", "UNIVERSITY", "reason", "The MBBS programme runs one session behind"));
            assertThat(nobody.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(nobody.getBody())).contains("MBBS_SESSION_MOVES_NOBODY");
            ResponseEntity<Map> acked = it.call(provost, HttpMethod.POST, "/api/v1/college/mbbs-session",
                    body("session", before, "expected", "UNIVERSITY", "acknowledge", true, "reason", "The MBBS programme runs one session behind"));
            assertThat(acked.getStatusCode().value()).as(String.valueOf(acked.getBody())).isEqualTo(200);
            assertThat(acked.getBody()).containsEntry("session", before).containsEntry("own", true);
            assertThat(jdbc.sql("SELECT policy.university_current_session()").query(String.class).single()).isEqualTo(latest);
            assertThat(jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", latest).query(String.class).single()).isEqualTo("CURRENT");
            ResponseEntity<Map> stale = it.call(provost, HttpMethod.POST, "/api/v1/college/mbbs-session",
                    body("session", "UNIVERSITY", "expected", "UNIVERSITY", "acknowledge", true, "reason", "A second officer with an old page"));
            assertThat(String.valueOf(stale.getBody())).contains("MBBS_SESSION_MOVED");

            // ── a cohort following the MBBS session (one behind), and one in the University's, both at 300 Level ──
            ResponseEntity<Map> made = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts", body("code", codeA, "name", "MBBS IT cohort A " + n,
                    "entrySession", before, "level", 300, "followsMbbsSession", true, "expectedGraduationYear", 2978, "reason", "The IT entrants of " + before));
            assertThat(made.getStatusCode().value()).as(String.valueOf(made.getBody())).isEqualTo(200);
            Map<String, Object> cohortA = (Map<String, Object>) made.getBody().get("cohort");
            String idA = String.valueOf(cohortA.get("id"));
            assertThat(cohortA).containsEntry("session", before).containsEntry("own_session", true).containsEntry("follows_mbbs_session", true)
                    .containsEntry("faculty_code", jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = :p").param("p", mbbs).query(String.class).single());
            Map<String, Object> cohortB = (Map<String, Object>) it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts", body("code", codeB,
                    "name", "MBBS IT cohort B " + n, "entrySession", before, "level", 300, "session", "UNIVERSITY", "reason", "The IT entrants kept with the University"))
                    .getBody().get("cohort");
            String idB = String.valueOf(cohortB.get("id"));
            assertThat(cohortB).containsEntry("session", latest).containsEntry("own_session", false);
            // ── an edit sends back the version it read, at the database's own precision; a stale one is refused (V813) ──
            String version = String.valueOf(((Map<String, Object>) it.get(provost, "/api/v1/college/cohorts/" + idB).getBody().get("cohort")).get("updated_at"));
            ResponseEntity<Map> edited = it.call(provost, HttpMethod.PUT, "/api/v1/college/cohorts/" + idB, body("code", codeB, "name", "MBBS IT cohort B " + n,
                    "entrySession", before, "level", 300, "description", "Kept with the University", "expectedUpdatedAt", version, "reason", "The cohort's description written"));
            assertThat(edited.getStatusCode().value()).as(String.valueOf(edited.getBody())).isEqualTo(200);
            ResponseEntity<Map> stale2 = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idB + "/status",
                    body("status", "INACTIVE", "expectedUpdatedAt", version, "reason", "An officer with the page read before the edit"));
            assertThat(String.valueOf(stale2.getBody())).contains("COHORT_CHANGED");
            assertThat(it.call(ItSupport.token("bursar"), HttpMethod.POST, "/api/v1/college/cohorts", body("code", "ITZ" + n, "name", "Not the Bursar's",
                    "entrySession", before, "level", 300, "reason", "The Bursar may read, not keep")).getStatusCode().value()).isEqualTo(403);
            ResponseEntity<Map> otherDean = it.get(it.officer("dean", "faculty", "SC"), "/api/v1/college/cohorts");
            assertThat(otherDean.getStatusCode().value()).isEqualTo(422);
            assertThat(String.valueOf(otherDean.getBody())).contains("COHORT_OFFICE");
            // V813: MBBS Cohorts is on a Dean's and a Faculty Officer's menu for the faculty that runs the programme alone
            String mbbsFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = :p").param("p", mbbs).query(String.class).single();
            assertThat(it.get(it.officer("dean", "faculty", "SC"), "/api/v1/iam/me").getBody()).doesNotContainKey("flags");
            assertThat(String.valueOf(it.get(it.officer("dean", "faculty", mbbsFaculty), "/api/v1/iam/me").getBody().get("flags"))).contains("mbbscohorts");
            assertThat(String.valueOf(it.get(it.officer("facultyofficer", "faculty", mbbsFaculty), "/api/v1/iam/me").getBody().get("flags"))).contains("mbbscohorts");
            assertThat(it.get(ItSupport.token("bursar"), "/api/v1/iam/me").getBody()).doesNotContainKey("flags");

            // ── the students found by filters, previewed and assigned; another programme's refused ──
            Map<String, Object> found = it.get(provost, u -> u.path("/api/v1/college/cohorts/candidates").queryParam("cohort", "NONE")
                    .queryParam("q", "MOAU/V810/" + n).build()).getBody();
            assertThat(((List<Map<String, Object>>) found.get("rows"))).extracting(r -> r.get("student_id")).containsExactly(a1.toString());
            Map<String, Object> ids = it.get(provost, u -> u.path("/api/v1/college/cohorts/candidates/ids").queryParam("entrySession", before)
                    .queryParam("level", "300").queryParam("cohort", "NONE").build()).getBody();
            assertThat((List<String>) ids.get("ids")).contains(a1.toString(), a2.toString(), a3.toString()).doesNotContain(plain.toString());
            Map<String, Object> preview = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idA + "/assign/preview",
                    body("ids", List.of(a1, a2, plain), "transfer", false)).getBody();
            assertThat((Map<String, Object>) preview.get("counts")).containsEntry("JOIN", 2).containsEntry("REFUSED", 1);
            ResponseEntity<Map> assigned = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idA + "/assign",
                    body("ids", List.of(a1, a2, plain), "transfer", false, "reason", "The IT entrants assigned to their cohort"));
            assertThat(assigned.getStatusCode().value()).as(String.valueOf(assigned.getBody())).isEqualTo(200);
            assertThat(assigned.getBody()).containsEntry("joined", 2).containsEntry("refused", 1).containsEntry("sessionMoved", 2);
            assertThat(String.valueOf(assigned.getBody().get("refusedList"))).contains("NOT_THE_PROGRAMME");
            assertThat(it.get(student(a1), "/api/v1/me").getBody()).containsEntry("session", before);
            Map<String, Object> mine = it.get(student(a1), "/api/v1/me/study-session").getBody();
            assertThat((Map<String, Object>) mine.get("cohort")).containsEntry("code", codeA).containsEntry("session", before);
            ResponseEntity<Map> choose = it.call(student(a1), HttpMethod.POST, "/api/v1/me/study-session", Map.of("session", latest));
            assertThat(String.valueOf(choose.getBody())).contains("STUDY_SESSION_COHORT");
            assertThat(it.get(student(plain), "/api/v1/me").getBody()).containsEntry("session", latest);

            // ── a transfer: refused as a plain assignment, made as a transfer, the history kept ──
            Map<String, Object> plainAssign = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idB + "/assign",
                    body("ids", List.of(a1, a3), "transfer", false, "reason", "Into the University-session cohort")).getBody();
            assertThat(plainAssign).containsEntry("joined", 1).containsEntry("refused", 1);
            assertThat(String.valueOf(plainAssign.get("refusedList"))).contains("IN_ANOTHER_COHORT");
            Map<String, Object> transferred = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idB + "/assign",
                    body("ids", List.of(a1), "transfer", true, "reason", "Transferred to the University-session cohort")).getBody();
            assertThat(transferred).containsEntry("transferred", 1).containsEntry("sessionMoved", 1);
            assertThat(it.get(student(a1), "/api/v1/me").getBody()).containsEntry("session", latest);
            List<Map<String, Object>> events = (List<Map<String, Object>>) it.get(provost, "/api/v1/college/cohorts/student/" + a1).getBody().get("events");
            assertThat(events).extracting(e -> e.get("kind")).contains("ASSIGNED", "TRANSFERRED", "SESSION_MOVED");
            assertThat(jdbc.sql("SELECT entry_session || '/' || matric_no FROM people.student WHERE id = :s").param("s", a1).query(String.class).single())
                    .isEqualTo(before + "/MOAU/V810/" + n);

            // ── the dashboard and the member lists ──
            Map<String, Object> pageA = it.get(provost, "/api/v1/college/cohorts/" + idA).getBody();
            Map<String, Object> dash = (Map<String, Object>) pageA.get("dashboard");
            assertThat(dash).containsEntry("total", 1).containsEntry("studying", 1);
            Map<String, Object> listed = it.get(provost, "/api/v1/college/cohorts/" + idB + "/members?show=studying").getBody();
            assertThat(listed).containsEntry("count", 2);
            assertThat(it.get(provost, "/api/v1/college/cohorts/" + idB + "/members?show=nonsense").getStatusCode().value()).isEqualTo(422);

            // ── a promotion: no Board decision, ticked by the officer ──
            Map<String, Object> pp = it.get(provost, "/api/v1/college/cohorts/" + idA + "/promote/preview").getBody();
            assertThat((Map<String, Object>) pp.get("counts")).containsEntry("NO_DECISION", 1);
            ResponseEntity<Map> promoted = it.call(provost, HttpMethod.POST, "/api/v1/college/cohorts/" + idA + "/promote",
                    body("ticked", List.of(a2), "reason", "Promoted on the College Board's word"));
            assertThat(promoted.getStatusCode().value()).as(String.valueOf(promoted.getBody())).isEqualTo(200);
            assertThat((Map<String, Object>) promoted.getBody().get("done")).containsEntry("promoted", 1);
            assertThat(jdbc.sql("SELECT current_level FROM people.student WHERE id = :s").param("s", a2).query(Integer.class).single()).isEqualTo(400);

            // ── the cohort's calendar: a registration period not yet open narrows registration ──
            ResponseEntity<Map> cal = it.call(provost, HttpMethod.PUT, "/api/v1/college/cohorts/" + idA + "/calendar", body("session", before, "ordinal", 1,
                    "startsOn", LocalDate.now().minusDays(10).toString(), "endsOn", LocalDate.now().plusDays(60).toString(),
                    "registrationOpens", LocalDate.now().plusDays(3).toString(), "registrationCloses", LocalDate.now().plusDays(20).toString(),
                    "reason", "The cohort registers from next week"));
            assertThat(cal.getStatusCode().value()).as(String.valueOf(cal.getBody())).isEqualTo(200);
            assertThat(jdbc.sql("SELECT registration.registration_gate(:s, :ses, 1)").param("s", a2).param("ses", before).query(String.class).single())
                    .startsWith("Course registration for your cohort");

            // ── Internal Audit reads every act ──
            assertThat(it.get(provost, "/api/v1/audit/cohort-changes").getStatusCode().value()).isEqualTo(403);
            ResponseEntity<List> acts = it.getList(audit, "/api/v1/audit/cohort-changes");
            assertThat(acts.getStatusCode().value()).isEqualTo(200);
            assertThat(String.valueOf(acts.getBody())).contains(codeA, codeB, "ASSIGN", "TRANSFER", "PROMOTE", "CALENDAR", "MBBS_SESSION");
            assertThat(jdbc.sql("SELECT count(*) FROM audit.entries WHERE subject_type = 'college.batch' AND source_ip IS NOT NULL").query(Long.class).single()).isPositive();
        } finally {
            it.db(() -> {
                jdbc.sql("UPDATE college.batch SET status = 'ARCHIVED' WHERE code IN (:a, :b)").param("a", codeA).param("b", codeB).update();
                jdbc.sql("DELETE FROM college.batch_member WHERE batch_id IN (SELECT id FROM college.batch WHERE code IN (:a, :b))").param("a", codeA).param("b", codeB).update();
                jdbc.sql("DELETE FROM people.study_session WHERE session IN (:x, :y)").param("x", before).param("y", latest).update();
                jdbc.sql("UPDATE college.programme_session SET session = NULL WHERE programme_code = :p").param("p", mbbs).update();
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", latestState).param("n", latest).update();
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", beforeState).param("n", before).update();
                if (previousCurrent != null && !previousCurrent.equals(latest)) jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT' WHERE name = :n").param("n", previousCurrent).update();
                return null;
            });
        }
    }
}
