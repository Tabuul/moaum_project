package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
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
 * V794, through the API: a CCE student's courses are their programme's at their level, opened as their registration page is read, whatever the
 * state of the CCE session on the undergraduate calendar (the CCE session is the undergraduate session minus one, so it is CLOSED there while the
 * Centre's students register in it) and whether or not the programme is on the CCE route. The Centre's calendar still decides when: a semester it
 * has not opened says so and opens nothing; once it opens the semester the student's page lists the courses and the student registers them. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class CceOwnClassesIT {

    // a session of its own for each run (one no test has opened), so the test reruns on one database: its calendar, its classes and its registrations are its own
    int year;
    String SESSION;

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    String stateBefore;
    final String academic = ItSupport.token("academic");
    final String centre = ItSupport.token("cce");

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        year = it.freeYear(2300, 2900);
        SESSION = year + "/" + (year + 1);
        it.session(SESSION, year);
    }

    @AfterEach
    void tearDown() {
        it.call(academic, HttpMethod.PUT, "/api/v1/cce/session-mapping", Map.of("offset", -1, "reason", "integration test: back to one session behind"));
        // the session goes back to the state it had: the latest CLOSED session is "the University's current session" to every other test
        if (stateBefore != null) {
            it.db(() -> jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :s").param("st", stateBefore).param("s", SESSION).update());
        }
    }

    private Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private static List<String> menuCodes(Map<String, Object> view) {
        return ((List<Map<String, Object>>) view.get("menu")).stream().map(m -> String.valueOf(m.get("course_code"))).filter(c -> c.startsWith("CCW ")).sorted().toList();
    }

    @Test
    void aCceStudentOfAProgrammeOnNoRouteReadsTheirProgrammesCoursesAtTheirLevelInAClosedCceSession() {
        String n = String.format("%06d", Math.abs(UUID.randomUUID().getMostSignificantBits() % 1_000_000L));
        ok(it.call(academic, HttpMethod.PUT, "/api/v1/cce/session-mapping", Map.of("offset", -1, "override", SESSION, "reason", "integration test: the CCE session " + SESSION)));
        // the CCE session as the undergraduate calendar holds it: closed
        stateBefore = it.db(() -> jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :s").param("s", SESSION).query(String.class).single());
        it.db(() -> jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE name = :s").param("s", SESSION).update());
        // a programme the Centre has not put on its route, whose students were merely uploaded; its structure carries two second-semester courses at 200 Level
        String programme = it.db(() -> jdbc.sql("""
                SELECT p.code FROM ref.programme p
                 WHERE p.category = 'UNDER GRADUATE' AND NOT coalesce(p.archived, false) AND p.dept_code IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM ref.programme_route r WHERE r.programme_code = p.code AND r.route = 'CCE')
                 ORDER BY p.code LIMIT 1
                """).query(String.class).single());
        UUID cceStudent = UUID.randomUUID();
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state)
                    SELECT x.code, x.title, 3, x.sem, 200, p.dept_code, 'Core', 'LIVE'
                      FROM ref.programme p, (VALUES ('CCW 201', 'Evening one', 1), ('CCW 202', 'Evening two', 2), ('CCW 203', 'Evening three', 2)) x(code, title, sem)
                     WHERE p.code = :p ON CONFLICT (code) DO NOTHING
                    """).param("p", programme).update();
            jdbc.sql("""
                    INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis)
                    VALUES ('CCW 201', :p, 200, 'Core'), ('CCW 202', :p, 200, 'Core'), ('CCW 203', :p, 200, 'Core') ON CONFLICT DO NOTHING
                    """).param("p", programme).update();
            jdbc.sql("""
                    INSERT INTO people.student (id, admission_no, matric_no, surname, other_names, programme_code, entry_mode, study_mode, entry_session, entry_level, current_level, status, matriculated_at)
                    VALUES (:c, :ca, :cm, 'ZZOWNCLASS', 'Invented', :p, 'CCE', 'PART_TIME', :s, 100, 200, 'ACTIVE', now())
                    """).param("c", cceStudent).param("ca", "MOAUM/ADM/61/" + n).param("cm", "BSU/CCE/PT/ZZW/61/" + n).param("p", programme).param("s", SESSION).update();
            return null;
        });
        String student = TestTokens.token(cceStudent, List.of("student"));

        // (1) the Centre has not opened the semester: the student is told so (the calendar's word, not "classes … are set up") and nothing opens
        Map<String, Object> before = ok(it.get(student, "/api/v1/me/registration?semester=2"));
        assertThat(before.get("session")).isEqualTo(SESSION);
        assertThat(((Map) before.get("window")).get("gate")).asString().contains("has not yet opened the second semester of " + SESSION);
        assertThat(menuCodes(before)).isEmpty();
        assertThat(jdbc.sql("SELECT count(*) FROM catalogue.offering WHERE session = :s AND course_code LIKE 'CCW %'").param("s", SESSION).query(Integer.class).single()).isZero();

        // (2) the Centre opens the semester on its calendar — and does not press Open the classes
        String today = LocalDate.now().toString();
        ok(it.call(centre, HttpMethod.PUT, "/api/v1/cce/calendar/" + SESSION + "/2", Map.of("state", "OPEN",
                "registrationOpens", LocalDate.now().minusDays(1).toString(), "registrationCloses", LocalDate.now().plusDays(30).toString(), "lecturesFrom", today,
                "reason", "integration test: the semester opened for registration")));

        // (3) the student's page: the courses of the programme at the level, as classes of the Centre's stream; the gate is open
        Map<String, Object> view = ok(it.get(student, "/api/v1/me/registration?semester=2"));
        assertThat(((Map) view.get("window")).get("gate")).isNull();
        assertThat(((Map) view.get("window")).get("open")).isEqualTo(true);
        assertThat(((Map) view.get("window")).get("cce")).isEqualTo(true);
        assertThat(menuCodes(view)).containsExactly("CCW 202", "CCW 203");
        assertThat(jdbc.sql("SELECT string_agg(DISTINCT stream, ',') FROM catalogue.offering WHERE session = :s AND course_code LIKE 'CCW %'").param("s", SESSION).query(String.class).single()).isEqualTo("CCE");

        // (4) the student registers them; the Centre's desk lists the classes and says the calendar lets students register
        List<Object> offerings = ((List<Map<String, Object>>) view.get("menu")).stream().filter(m -> String.valueOf(m.get("course_code")).startsWith("CCW ")).map(m -> (Object) m.get("offering_id")).toList();
        Map<String, Object> chosen = ok(it.call(student, HttpMethod.PUT, "/api/v1/me/registration", Map.of("session", SESSION, "semester", 2, "offerings", offerings)));
        assertThat((List) ((Map) chosen.get("registration")).get("entries")).hasSize(2);
        Map<String, Object> classes = ok(it.get(centre, "/api/v1/cce/classes?session=" + SESSION + "&semester=2"));
        assertThat(((List<Map<String, Object>>) classes.get("classes")).stream().map(c -> String.valueOf(c.get("course_code"))).filter(c -> c.startsWith("CCW ")).sorted().toList())
                .containsExactly("CCW 202", "CCW 203");
        Map<String, Object> regs = ok(it.get(centre, "/api/v1/cce/registrations?session=" + SESSION + "&semester=2"));
        assertThat(regs.get("gate")).isNull();

        // (5) the first semester the Centre has not opened stays closed to the student, and still opens nothing
        Map<String, Object> first = ok(it.get(student, "/api/v1/me/registration?semester=1"));
        assertThat(((Map) first.get("window")).get("open")).isEqualTo(false);
        assertThat(menuCodes(first)).isEmpty();
        assertThat(jdbc.sql("SELECT count(*) FROM catalogue.offering WHERE session = :s AND semester = 1 AND course_code LIKE 'CCW %'").param("s", SESSION).query(Integer.class).single()).isZero();
    }
}
