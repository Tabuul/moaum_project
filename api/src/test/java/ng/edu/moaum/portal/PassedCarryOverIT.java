package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import ng.edu.moaum.portal.registration.CarryOverRecheckWatch;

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
 * V791 — a passed course is never an outstanding carry-over, through the API. Three courses of the test's own (X1, X2, X3: Core, 3 units,
 * 300 Level, First Semester), each student on C00023 at 400 Level and failing the courses named on a sheet published in a past session of
 * their own (P1), then retaking some in the next (P2); the registration that holds the stored carry-overs is this session's (the
 * University's current, its open semester) or a session of the test's own after P2 (S, open for registration: no calendar, no window).
 *
 * <ul>
 *   <li>A pending retake (P2's sheet at RECORDS with a passing mark) is still owed: the dashboard and the carry-over history say
 *       RETAKE_PENDING with the sitting, the registration says OWED; published, the course is cleared — the stored carry-over reads
 *       CLEARED_BY_PASS (P2, First Semester), the office's drop rule lets it go ("passed"), the dashboard's Registered Carry-Overs counts the
 *       current semester's owed carry-overs only, the history keeps both attempts and owes neither, the student is queued and the re-check
 *       takes the stale carry-over off the draft (an event written), the one still owed stays (owner's scenarios 1, 3, 4, 5, 7, 10).</li>
 *   <li>A pass published before the student saves the draft again: the next save takes it off (S6 extended).</li>
 *   <li>The reconciliation desk: the preview of an approved registration's carry-overs (one passed with no score on the class: DROP_NOT_OWED;
 *       one passed but scored on the class: KEEP_CLEARED; one still owed: not listed), the CSV, prepare by one officer, apply refused to the
 *       same officer (CRC_SAME_OFFICER) and to the Director of ICT, applied by a second — the entry DROPPED and kept, the other untouched,
 *       an event written — a second apply changes nothing, another student with the same courses untouched.</li>
 *   <li>The carry-over report reads the rule: each of the test's courses counts exactly the students registration.carryovers says owe it —
 *       with a student who passed a course and failed it later (owed by no rule since V791; the report's own SQL before it counted
 *       them), a course of Elective kind the student registered as Core (owed: the entry's basis decides first — review P7) and its
 *       mirror (review P29).</li>
 *   <li>Review round 1: /me/results says each owed course's state (P6); the dashboard's Registered Carry-Overs reads the registration's
 *       states once whatever join order the planner picks (P14); the approvals list carries no carry-over state and binds dept, the
 *       one registration's entries carry it (P16, P8); the public check of the course form says each carry-over's state (P19); ICT
 *       Support's view of the registration says each carry-over's state and how it came (P12); Database Operations counts only the
 *       carry-overs still read as carry-overs (P8), and so does a class's roll on the CCE teaching desk; the sweep queues a draft a
 *       result write raced, and the re-check then takes its passed carry-over off (P21).</li>
 *   <li>Review round 2: a faculty office is held to its faculty on the approvals list and the one registration's entries, and its
 *       carry-over report is the one University reading's rows of its faculty (Q25, Q4); the course registration report's three types
 *       partition the carry-overs (Q15); ICT Support's view says how a declared carry-over came even once a pass cleared it (Q25), and
 *       both office views say which course is a Summer course, whose drop the office's rule refuses (Q6).</li>
 * </ul>
 * Needs DATABASE_URL (a database with V791).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class PassedCarryOverIT {

    static final String DESK = "/api/v1/carry-over-reconciliation";
    static final String PROGRAMME = "C00023";

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    CarryOverRecheckWatch recheck;

    ItSupport it;

    /** the test's own courses, made once for the class, and the University's current session: X1–X3 Core; X4 of Elective kind, X5 of
     *  Core kind (the report's elective cases: what the student registered decides first) */
    record World(String x1, String x2, String x3, String x4, String x5, String cur, String dept) {
    }

    /** a test's own sessions: P1 (the failures), P2 (the retakes) and S (a registration session after them, open: no calendar, no
     *  window) — each test its own, so no student's score goes onto a sheet another test has published */
    record Ses(String p1, String p2, String s) {
    }

    static World w;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        if (w == null) {
            w = world();
        }
    }

    private World world() {
        String p = it.freeCoursePrefix("Z");
        String cur = jdbc.sql("SELECT policy.university_current_session()").query(String.class).single();
        String dept = jdbc.sql("SELECT dept_code FROM ref.programme WHERE code = :p").param("p", PROGRAMME).query(String.class).single();
        it.db(() -> jdbc.sql("""
                INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state) VALUES
                    (:p || ' 701', 'Zz passed carry-over one', 3, 1, 300, :d, 'Core', 'LIVE'),
                    (:p || ' 702', 'Zz owed carry-over two', 3, 1, 300, :d, 'Core', 'LIVE'),
                    (:p || ' 703', 'Zz passed carry-over three', 3, 1, 300, :d, 'Core', 'LIVE'),
                    (:p || ' 704', 'Zz elective registered as core', 2, 1, 300, :d, 'Elective', 'LIVE'),
                    (:p || ' 705', 'Zz core registered as elective', 2, 1, 300, :d, 'Core', 'LIVE')
                ON CONFLICT (code) DO NOTHING
                """).param("p", p).param("d", dept).update());
        return new World(p + " 701", p + " 702", p + " 703", p + " 704", p + " 705", cur, dept);
    }

    private Ses sessions() {
        int y = it.freeYear(1100, 1700, 0, 2);
        Ses s = new Ses(y + "/" + (y + 1), (y + 1) + "/" + (y + 2), (y + 2) + "/" + (y + 3));
        it.session(s.p1(), y);
        it.session(s.p2(), y + 1);
        it.session(s.s(), y + 2);
        it.db(() -> jdbc.sql("""
                INSERT INTO catalogue.offering (id, course_code, session, semester)
                SELECT gen_random_uuid(), c, ses, 1 FROM unnest(ARRAY[:a, :b, :c, :d, :e]) c CROSS JOIN unnest(ARRAY[:p1, :p2, :s]) ses
                ON CONFLICT (course_code, session, semester, stream) DO NOTHING
                """).param("a", w.x1()).param("b", w.x2()).param("c", w.x3()).param("d", w.x4()).param("e", w.x5())
                .param("p1", s.p1()).param("p2", s.p2()).param("s", s.s()).update());
        return s;
    }

    /* ── the made-up record ── */

    private UUID student(String tag) {
        String matric = it.freeNumber("MOAUM/PC" + tag + "/26/", 6);
        return it.student(it.freeSurname("ZZPCO" + tag), PROGRAMME, null, matric, 400);
    }

    private UUID offering(String course, String session, int semester) {
        return it.db(() -> {
            jdbc.sql("""
                    INSERT INTO catalogue.offering (id, course_code, session, semester) VALUES (gen_random_uuid(), :c, :s, :m)
                    ON CONFLICT (course_code, session, semester, stream) DO NOTHING
                    """).param("c", course).param("s", session).param("m", semester).update();
            return jdbc.sql("SELECT id FROM catalogue.offering WHERE course_code = :c AND session = :s AND semester = :m AND stream = 'REGULAR'")
                    .param("c", course).param("s", session).param("m", semester).query(UUID.class).single();
        });
    }

    /** an approved First Semester registration of the session with the courses for each student, each on its class's sheet with the mark
     *  given, the sheet then moved to the stage given (PUBLISHED, or one before it); one sheet per class, shared by the students given */
    private void sat(List<UUID> students, String session, int level, String stage, int ca, int exam, String... courses) {
        satAs(students, null, session, level, stage, ca, exam, courses);
    }

    /** as {@link #sat}, each entry registered on the basis given (Core, Elective; null: none, as most entries) */
    private void satAs(List<UUID> students, String basis, String session, int level, String stage, int ca, int exam, String... courses) {
        it.db(() -> {
            for (UUID student : students) {
                UUID reg = jdbc.sql("SELECT id FROM registration.course_registration WHERE student_id = :s AND session = :e AND semester = 1")
                        .param("s", student).param("e", session).query(UUID.class).optional().orElse(null);
                if (reg == null) {
                    reg = UUID.randomUUID();
                    jdbc.sql("""
                            INSERT INTO registration.course_registration (id, student_id, session, semester, level, status, submitted_at, approved_at)
                            VALUES (:r, :s, :e, 1, :l, 'APPROVED', now() - interval '400 days', now() - interval '400 days')
                            """).param("r", reg).param("s", student).param("e", session).param("l", level).update();
                }
                for (String c : courses) {
                    UUID o = jdbc.sql("SELECT id FROM catalogue.offering WHERE course_code = :c AND session = :e AND semester = 1 AND stream = 'REGULAR'")
                            .param("c", c).param("e", session).query(UUID.class).single();
                    jdbc.sql("""
                            INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status, basis)
                            VALUES (:r, :o, 3, 'CURRENT', 'APPROVED', CAST(:b AS text))
                            """).param("r", reg).param("o", o).param("b", basis, java.sql.Types.VARCHAR).update();
                    UUID sheet = jdbc.sql("SELECT id FROM assessment.score_sheet WHERE offering_id = :o ORDER BY id LIMIT 1").param("o", o).query(UUID.class)
                            .optional().orElse(null);
                    if (sheet == null) {
                        sheet = UUID.randomUUID();
                        jdbc.sql("INSERT INTO assessment.score_sheet (id, offering_id) VALUES (:id, :o)").param("id", sheet).param("o", o).update();
                    }
                    jdbc.sql("INSERT INTO assessment.score (sheet_id, student_id, ca, exam) VALUES (:sh, :s, :ca, :ex)")
                            .param("sh", sheet).param("s", student).param("ca", ca).param("ex", exam).update();
                }
            }
            return null;
        });
        for (String c : courses) {
            stage(sheetOf(c, session), stage);
        }
    }

    private void sat(UUID student, String session, int level, String stage, int ca, int exam, String... courses) {
        sat(List.of(student), session, level, stage, ca, exam, courses);
    }

    /** a sheet moved to a stage as the results chain would (maintenance: the chain's own steps are tested elsewhere) */
    private void stage(UUID sheet, String stage) {
        it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.maintenance', 'on', true)").query().singleRow();
            return jdbc.sql("""
                    UPDATE assessment.score_sheet SET stage = :st,
                           published_at = CASE WHEN :st = 'PUBLISHED' THEN now() - interval '30 days' ELSE published_at END,
                           senate_minute = CASE WHEN :st = 'PUBLISHED' THEN 'IT V791' ELSE senate_minute END
                     WHERE id = :id AND stage IS DISTINCT FROM :st
                    """).param("st", stage).param("id", sheet).update();
        });
    }

    private UUID sheetOf(String course, String session) {
        return jdbc.sql("""
                SELECT sh.id FROM assessment.score_sheet sh JOIN catalogue.offering o ON o.id = sh.offering_id
                 WHERE o.course_code = :c AND o.session = :s AND o.semester = 1 ORDER BY sh.id LIMIT 1
                """).param("c", course).param("s", session).query(UUID.class).single();
    }

    /** a registration of the session and semester at the status given, holding the courses as carry-overs the results placed
     *  (entry_type CARRYOVER, added_as and support_override_at unset) */
    private UUID holding(UUID student, String session, int semester, String status, String... courses) {
        UUID reg = UUID.randomUUID();
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO registration.course_registration (id, student_id, session, semester, level, status, submitted_at, approved_at)
                    VALUES (:r, :s, :e, :m, 400, :st, CASE WHEN :st <> 'DRAFT' THEN now() END, CASE WHEN :st IN ('APPROVED', 'LOCKED') THEN now() END)
                    """).param("r", reg).param("s", student).param("e", session).param("m", semester).param("st", status).update();
            for (String c : courses) {
                UUID o = offering(c, session, semester);
                jdbc.sql("""
                        INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status)
                        VALUES (:r, :o, 3, 'CARRYOVER', CASE WHEN :st IN ('APPROVED', 'LOCKED') THEN 'APPROVED' ELSE 'REGISTERED' END)
                        """).param("r", reg).param("o", o).param("st", status).update();
            }
            return null;
        });
        return reg;
    }

    /** as {@link #holding}, each course added as the marker given says (V611: CARRY_OVER_DECLARED for one the student declared) */
    private UUID holdingAs(UUID student, String session, int semester, String status, String addedAs, String... courses) {
        UUID reg = UUID.randomUUID();
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO registration.course_registration (id, student_id, session, semester, level, status, submitted_at, approved_at)
                    VALUES (:r, :s, :e, :m, 400, :st, CASE WHEN :st <> 'DRAFT' THEN now() END, CASE WHEN :st IN ('APPROVED', 'LOCKED') THEN now() END)
                    """).param("r", reg).param("s", student).param("e", session).param("m", semester).param("st", status).update();
            for (String c : courses) {
                UUID o = offering(c, session, semester);
                jdbc.sql("""
                        INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status, added_as)
                        VALUES (:r, :o, 3, 'CARRYOVER', CASE WHEN :st IN ('APPROVED', 'LOCKED') THEN 'APPROVED' ELSE 'REGISTERED' END, :a)
                        """).param("r", reg).param("o", o).param("st", status).param("a", addedAs).update();
            }
            return null;
        });
        return reg;
    }

    private static List<Map<String, Object>> currentCourses(Map<String, Object> view) {
        return (List<Map<String, Object>>) ((Map<String, Object>) view.get("current")).get("courses");
    }

    private String facultyOf(String programme) {
        return jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = :p").param("p", programme).query(String.class).single();
    }

    private String anotherFaculty(String faculty) {
        return jdbc.sql("SELECT code FROM ref.faculty WHERE code <> :f ORDER BY code LIMIT 1").param("f", faculty).query(String.class).single();
    }

    private List<String> held(UUID registration) {
        return jdbc.sql("""
                SELECT o.course_code || ':' || e.status FROM registration.entry e JOIN catalogue.offering o ON o.id = e.offering_id
                 WHERE e.registration_id = :r AND e.entry_type = 'CARRYOVER' ORDER BY 1
                """).param("r", registration).query(String.class).list();
    }

    private String officer(String office, String tag) {
        return TestTokens.token(it.person("ZZ-PCO-" + office.toUpperCase() + "-" + tag, "ZZPCO" + office.toUpperCase() + tag), List.of(office));
    }

    private static String studentToken(UUID s) {
        return TestTokens.token(s, List.of("student"));
    }

    private static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private static Map<String, Object> byCode(Object rows, String key, String code) {
        return ((List<Map<String, Object>>) rows).stream().filter(r -> code.equals(r.get(key))).findFirst()
                .orElseThrow(() -> new AssertionError("no " + code + " in " + rows));
    }

    private static List<Object> codes(Object rows, String key) {
        return ((List<Map<String, Object>>) rows).stream().map(r -> r.get(key)).toList();
    }

    private Map<String, Object> entries(String token, String session, int semester) {
        Map<String, Object> view = ok(it.get(token, u -> u.path("/api/v1/me/registration").queryParam("session", session).queryParam("semester", semester).build()));
        return view;
    }

    private Map<String, Object> dropRule(String office, UUID student, String session, int semester, String course) {
        UUID o = offering(course, session, semester);
        Map<String, Object> checks = ok(it.get(office, u -> u.path("/api/v1/student/students/" + student + "/edit/registration/checks")
                .queryParam("session", session).queryParam("semester", semester).queryParam("offering", o).queryParam("verb", "drop").build()));
        return ((List<Map<String, Object>>) checks.get("rules")).stream().filter(r -> "NOT_CARRYOVER".equals(r.get("rule"))).findFirst()
                .orElseThrow(() -> new AssertionError("no NOT_CARRYOVER rule in " + checks));
    }

    private long queued(UUID student) {
        return jdbc.sql("SELECT count(*) FROM registration.carryover_recheck WHERE student_id = :s").param("s", student).query(Long.class).single();
    }

    private long events(UUID student, String action, String via) {
        return jdbc.sql("SELECT count(*) FROM registration.carryover_event WHERE student_id = :s AND action = :a AND via = :v")
                .param("s", student).param("a", action).param("v", via).query(Long.class).single();
    }

    /** the carry-over report, read anew (refresh: the figures are otherwise kept a few minutes), as the students it counts on each of
     *  the courses given; and, for each, the students registration.carryovers owes it (ACTIVE or PROBATION, as the report) */
    private void reportAgreesWithTheRule(String token, List<String> courses) {
        Map<String, Object> report = ok(it.get(token, u -> u.path("/api/v1/reports/carryovers").queryParam("session", w.cur()).queryParam("refresh", true).build()));
        assertThat(report).containsKey("at").containsEntry("refreshing", false);
        Map<String, Long> reported = new HashMap<>();
        ((List<Map<String, Object>>) report.get("rows")).stream().filter(r -> courses.contains(String.valueOf(r.get("course"))))
                .forEach(r -> reported.merge(String.valueOf(r.get("course")), ((Number) r.get("students")).longValue(), Long::sum));
        for (String course : courses) {
            long owing = jdbc.sql("""
                    SELECT count(*) FROM people.student st WHERE st.status IN ('ACTIVE', 'PROBATION')
                       AND EXISTS (SELECT 1 FROM registration.carryovers(st.id) c WHERE c.course_code = :c)
                    """).param("c", course).query(Long.class).single();
            assertThat(reported.getOrDefault(course, 0L)).as(course + " in " + reported).isEqualTo(owing);
        }
    }

    private Map<String, Long> reported(String token, List<String> courses) {
        Map<String, Object> report = ok(it.get(token, u -> u.path("/api/v1/reports/carryovers").queryParam("session", w.cur()).queryParam("refresh", true).build()));
        Map<String, Long> out = new HashMap<>();
        ((List<Map<String, Object>>) report.get("rows")).stream().filter(r -> courses.contains(String.valueOf(r.get("course"))))
                .forEach(r -> out.merge(String.valueOf(r.get("course")), ((Number) r.get("students")).longValue(), Long::sum));
        return out;
    }

    /** review P14: how many times one read of the SQL given runs registration.registration_carry_states (the Actual Loops of each of its
     *  Function Scans, from EXPLAIN ANALYZE) — under the planner's own choice, and with the joins held to the order written (the order
     *  that put the reader inside the loop over the entries) */
    private List<Long> carryStateLoops(String sql, Map<String, Object> params, boolean orderAsWritten) {
        String plan = it.db(() -> {
            jdbc.sql("SET LOCAL jit = off").update();
            if (orderAsWritten) {
                jdbc.sql("SET LOCAL join_collapse_limit = 1").update();
                jdbc.sql("SET LOCAL from_collapse_limit = 1").update();
            }
            JdbcClient.StatementSpec q = jdbc.sql("EXPLAIN (ANALYZE, FORMAT JSON) " + sql);
            for (Map.Entry<String, Object> e : params.entrySet()) q = q.param(e.getKey(), e.getValue());
            return q.query(String.class).single();
        });
        List<Long> loops = new java.util.ArrayList<>();
        java.util.ArrayDeque<tools.jackson.databind.JsonNode> todo = new java.util.ArrayDeque<>();
        todo.add(new tools.jackson.databind.ObjectMapper().readTree(plan));
        while (!todo.isEmpty()) {
            tools.jackson.databind.JsonNode n = todo.pop();
            if (n.isArray()) {
                n.forEach(todo::add);
                continue;
            }
            if (n.has("Plan")) todo.add(n.get("Plan"));
            if (n.has("Plans")) todo.add(n.get("Plans"));
            if ("Function Scan".equals(n.path("Node Type").asString()) && "registration_carry_states".equals(n.path("Function Name").asString())) {
                loops.add(n.path("Actual Loops").asLong());
            }
        }
        return loops;
    }

    /** a static SQL text of a package-private class of another module (the shipped text, read as it is) */
    private static String sqlOf(String className, String field) {
        try {
            java.lang.reflect.Field f = Class.forName(className).getDeclaredField(field);
            f.setAccessible(true);
            return (String) f.get(null);
        } catch (ReflectiveOperationException e) {
            throw new AssertionError(e);
        }
    }

    /* ── T1: a pending retake is owed; its publication clears it everywhere, and the re-check takes it off the draft ── */

    @Test
    void aRetakePendingIsOwedAndItsPublishedPassClearsTheStoredCarryOver() {
        Ses ses = sessions();
        UUID a = student("A");
        String me = studentToken(a);
        sat(a, ses.p1(), 300, "PUBLISHED", 10, 15, w.x1(), w.x2());
        int sem = jdbc.sql("SELECT registration.open_semester(:s, :c)").param("s", a).param("c", w.cur()).query(Integer.class).single();
        UUID draft = holding(a, w.cur(), sem, "DRAFT", w.x1(), w.x2());

        // the retake of X1 in P2 carries a passing mark on a sheet at RECORDS: pending, never a pass (rule C)
        sat(a, ses.p2(), 400, "RECORDS", 30, 40, w.x1());
        Map<String, Object> dash = ok(it.get(me, "/api/v1/me"));
        assertThat(codes(dash.get("carryovers"), "course_code")).containsExactlyInAnyOrder(w.x1(), w.x2());
        assertThat(byCode(dash.get("carryovers"), "course_code", w.x1())).containsEntry("state", "RETAKE_PENDING")
                .containsEntry("sittingSession", ses.p2()).containsEntry("sittingSemester", 1);
        assertThat(byCode(dash.get("carryovers"), "course_code", w.x2())).containsEntry("state", "FAILED");
        Map<String, Object> reg = (Map<String, Object>) dash.get("registeredCarryOvers");
        assertThat(reg).containsEntry("session", w.cur()).containsEntry("semester", sem).containsEntry("count", 2);
        Map<String, Object> view = entries(me, w.cur(), sem);
        Map<String, Object> regView = (Map<String, Object>) view.get("registration");
        assertThat(byCode(regView.get("entries"), "courseCode", w.x1())).containsEntry("carryState", "OWED");
        assertThat(byCode(view.get("outstanding"), "course_code", w.x1())).containsEntry("state", "RETAKE_PENDING");
        assertThat(byCode(ok(it.get(me, "/api/v1/me/carryovers/history")).get("owed"), "course_code", w.x1())).containsEntry("state", "RETAKE_PENDING");
        // review P6: the Results page's note reads the same states (it once had the plain rows, no state)
        Map<String, Object> resultsPending = ok(it.get(me, "/api/v1/me/results"));
        assertThat(byCode(resultsPending.get("carryovers"), "course_code", w.x1())).containsEntry("state", "RETAKE_PENDING")
                .containsEntry("sittingSession", ses.p2()).containsEntry("sittingSemester", 1);
        assertThat(byCode(resultsPending.get("carryovers"), "course_code", w.x2())).containsEntry("state", "FAILED")
                .containsEntry("sittingSession", ses.p1());
        String academic = officer("academic", "T1");
        Map<String, Object> rulePending = dropRule(academic, a, w.cur(), sem, w.x1());
        assertThat(rulePending).as(String.valueOf(rulePending)).containsEntry("passed", false);

        // published: X1 is cleared, the history kept; X2 is still owed
        stage(sheetOf(w.x1(), ses.p2()), "PUBLISHED");
        assertThat(queued(a)).as("the publication queues the student").isPositive();
        dash = ok(it.get(me, "/api/v1/me"));
        assertThat(codes(dash.get("carryovers"), "course_code")).containsExactly(w.x2());
        assertThat((Map<String, Object>) dash.get("registeredCarryOvers")).containsEntry("count", 1);
        assertThat(codes(((Map<String, Object>) dash.get("registeredCarryOvers")).get("courses"), "courseCode")).containsExactly(w.x2());
        view = entries(me, w.cur(), sem);
        regView = (Map<String, Object>) view.get("registration");
        assertThat(byCode(regView.get("entries"), "courseCode", w.x1())).containsEntry("carryState", "CLEARED_BY_PASS")
                .containsEntry("clearedSession", ses.p2()).containsEntry("clearedSemester", 1);
        assertThat(byCode(regView.get("entries"), "courseCode", w.x2())).containsEntry("carryState", "OWED");
        assertThat(codes(view.get("outstanding"), "course_code")).containsExactly(w.x2());
        Map<String, Object> history = ok(it.get(me, "/api/v1/me/carryovers/history"));
        assertThat(codes(history.get("owed"), "course_code")).containsExactly(w.x2());
        assertThat((List<Map<String, Object>>) history.get("history")).filteredOn(r -> w.x1().equals(r.get("course_code"))).hasSize(2)
                .allSatisfy(r -> assertThat(r).containsEntry("owed", false)).extracting(r -> r.get("result")).containsExactlyInAnyOrder("FAILED", "PASSED");
        Map<String, Object> results = ok(it.get(me, "/api/v1/me/results"));
        assertThat(codes(results.get("carryovers"), "course_code")).containsExactly(w.x2());
        Map<String, Object> ruleCleared = dropRule(academic, a, w.cur(), sem, w.x1());
        assertThat(ruleCleared).as(String.valueOf(ruleCleared)).containsEntry("passed", true);
        assertThat(String.valueOf(ruleCleared.get("message"))).contains("passed");
        assertThat(dropRule(academic, a, w.cur(), sem, w.x2())).containsEntry("passed", false);
        // the history of registrations says the same
        Map<String, Object> past = ok(it.get(me, "/api/v1/me/registration-history"));
        Map<String, Object> curReg = ((List<Map<String, Object>>) past.get("history")).stream()
                .filter(h -> w.cur().equals(h.get("session")) && Integer.valueOf(sem).equals(h.get("semester"))).findFirst().orElseThrow();
        assertThat(byCode(curReg.get("entries"), "courseCode", w.x1())).containsEntry("carryState", "CLEARED_BY_PASS");

        // the re-check: the stale carry-over comes off the draft, the owed one stays, one event written; run again it finds nothing
        assertThat(held(draft)).containsExactlyInAnyOrder(w.x1() + ":REGISTERED", w.x2() + ":REGISTERED");
        Map<String, Object> run = recheck.recheck();
        assertThat(run).as("the re-check answered").isNotEmpty();
        assertThat(held(draft)).containsExactly(w.x2() + ":REGISTERED");
        assertThat(queued(a)).isZero();
        assertThat(events(a, "TAKEN_OFF_DRAFT", "RECHECK")).isEqualTo(1);
        recheck.recheck();
        assertThat(events(a, "TAKEN_OFF_DRAFT", "RECHECK")).isEqualTo(1);
        assertThat(held(draft)).containsExactly(w.x2() + ":REGISTERED");

        // the carry-over report reads the rule: each of the test's courses counts the active students registration.carryovers says owe it
        String registrar = officer("registrar", "T1");
        reportAgreesWithTheRule(registrar, List.of(w.x1(), w.x2(), w.x3()));
        assertThat(reported(registrar, List.of(w.x2())).getOrDefault(w.x2(), 0L)).isPositive();
    }

    /* ── T2: a pass published before the next save: the save takes the carry-over off the draft ── */

    @Test
    void theNextSaveTakesAPassedCarryOverOffTheDraft() {
        Ses ses = sessions();
        UUID b = student("B");
        String me = studentToken(b);
        sat(b, ses.p1(), 300, "PUBLISHED", 10, 15, w.x1(), w.x2());
        UUID draft = holding(b, ses.s(), 1, "DRAFT", w.x1(), w.x2());
        sat(b, ses.p2(), 400, "PUBLISHED", 30, 40, w.x1());
        assertThat(held(draft)).containsExactlyInAnyOrder(w.x1() + ":REGISTERED", w.x2() + ":REGISTERED");
        Map<String, Object> saved = ok(it.call(me, HttpMethod.PUT, "/api/v1/me/registration", Map.of("session", ses.s(), "semester", 1, "offerings", List.of())));
        List<Map<String, Object>> after = (List<Map<String, Object>>) ((Map<String, Object>) saved.get("registration")).get("entries");
        assertThat(codes(after, "courseCode")).contains(w.x2()).doesNotContain(w.x1());
        assertThat(held(draft)).containsExactly(w.x2() + ":REGISTERED");
        assertThat(events(b, "TAKEN_OFF_DRAFT", "CHOOSE")).isEqualTo(1);
    }

    /* ── T3: the reconciliation desk: preview, CSV, prepare, apply by a second officer only, once ── */

    @Test
    void theReconciliationDropsAPassedCarryOverOnAnApprovedRegistrationOnceByASecondOfficer() {
        Ses ses = sessions();
        UUID c = student("C");
        UUID d = student("D");
        UUID g = student("G");
        sat(List.of(c, d, g), ses.p1(), 300, "PUBLISHED", 10, 15, w.x1(), w.x2(), w.x3());
        sat(List.of(c, d, g), ses.p2(), 400, "PUBLISHED", 30, 40, w.x1(), w.x3());
        UUID regC = holding(c, ses.s(), 1, "APPROVED", w.x1(), w.x2(), w.x3());
        UUID regD = holding(d, ses.s(), 1, "APPROVED", w.x1(), w.x2(), w.x3());
        // G declared X1 as a carry-over (V611's marker) and has passed it since
        holdingAs(g, ses.s(), 1, "APPROVED", "CARRY_OVER_DECLARED", w.x1());
        // X3's class this session already holds a score for C (it was examined): kept as cleared history, never dropped
        it.db(() -> {
            UUID o = offering(w.x3(), ses.s(), 1);
            UUID sheet = UUID.randomUUID();
            jdbc.sql("INSERT INTO assessment.score_sheet (id, offering_id) VALUES (:id, :o)").param("id", sheet).param("o", o).update();
            return jdbc.sql("INSERT INTO assessment.score (sheet_id, student_id, ca, exam) VALUES (:sh, :s, 20, 30)").param("sh", sheet).param("s", c).update();
        });
        String academic = officer("academic", "T3");
        String registrar = officer("registrar", "T3");
        String ict = officer("ict", "T3");

        // review P16, P8: the approvals list carries the entries as stored, never a carry-over's state, and no "carryover" word; the
        // department it is asked for is the one it lists (dept= was never read)
        String otherDept = jdbc.sql("SELECT code FROM ref.department WHERE code <> :d ORDER BY code LIMIT 1").param("d", w.dept()).query(String.class).single();
        List<Map<String, Object>> list = (List<Map<String, Object>>) (List<?>) it.getList(academic,
                "/api/v1/registration/course-registrations?session=" + ses.s() + "&semester=1&status=ALL&dept=" + w.dept()).getBody();
        Map<String, Object> listed = list.stream().filter(r -> regC.toString().equals(String.valueOf(r.get("id")))).findFirst()
                .orElseThrow(() -> new AssertionError("no " + regC + " in the list"));
        assertThat(String.valueOf(listed.get("courses"))).contains(w.x1()).doesNotContainIgnoringCase("carryover");
        assertThat((List<Map<String, Object>>) listed.get("entries")).hasSize(3)
                .allSatisfy(e -> assertThat(e).containsEntry("type", "CARRYOVER").containsKey("status").doesNotContainKey("carryState"));
        assertThat(((List<Map<String, Object>>) (List<?>) it.getList(academic,
                "/api/v1/registration/course-registrations?session=" + ses.s() + "&semester=1&status=ALL&dept=" + otherDept).getBody()))
                .as("another department's list").noneSatisfy(r -> assertThat(String.valueOf(r.get("id"))).isEqualTo(regC.toString()));
        // the one registration's entries, each carry-over with its state, read once for it
        Map<String, Object> opened = ok(it.get(academic, "/api/v1/registration/course-registrations/" + regC + "/entries"));
        assertThat(opened).containsEntry("status", "APPROVED");
        assertThat(byCode(opened.get("entries"), "code", w.x1())).containsEntry("carryState", "CLEARED_BY_PASS").containsEntry("clearedSession", ses.p2())
                .containsEntry("type", "CARRYOVER").containsEntry("status", "APPROVED");
        assertThat(byCode(opened.get("entries"), "code", w.x2())).containsEntry("carryState", "OWED");
        assertThat(ok(it.get(it.officer("hod", "department", w.dept()), "/api/v1/registration/course-registrations/" + regC + "/entries"))).containsKey("entries");
        ResponseEntity<Map> elsewhere = it.get(it.officer("hod", "department", otherDept), "/api/v1/registration/course-registrations/" + regC + "/entries");
        assertThat(elsewhere.getStatusCode().value()).as(String.valueOf(elsewhere.getBody())).isEqualTo(422);
        assertThat(elsewhere.getBody()).containsEntry("code", "SCOPE_DEPARTMENT");
        assertThat(it.get(academic, "/api/v1/registration/course-registrations/" + UUID.randomUUID() + "/entries").getStatusCode().value()).isEqualTo(404);
        // review Q25: a faculty office is held to its faculty — the run's faculty's Dean and Faculty Officer find C's registration on the
        // list and open it; another faculty's Dean finds it nowhere: not on its list, refused the department, refused the entries
        String fac = facultyOf(PROGRAMME);
        String otherFac = anotherFaculty(fac);
        for (String own : List.of(it.officer("dean", "faculty", fac), it.officer("facultyofficer", "faculty", fac))) {
            assertThat((List<Map<String, Object>>) (List<?>) it.getList(own, "/api/v1/registration/course-registrations?session=" + ses.s()
                    + "&semester=1&status=ALL").getBody()).as("the faculty's own list").anySatisfy(r -> assertThat(String.valueOf(r.get("id"))).isEqualTo(regC.toString()));
            assertThat(ok(it.get(own, "/api/v1/registration/course-registrations/" + regC + "/entries"))).containsEntry("status", "APPROVED");
        }
        String otherDean = it.officer("dean", "faculty", otherFac);
        assertThat((List<Map<String, Object>>) (List<?>) it.getList(otherDean, "/api/v1/registration/course-registrations?session=" + ses.s()
                + "&semester=1&status=ALL").getBody()).as("another faculty's list").noneSatisfy(r -> assertThat(String.valueOf(r.get("id"))).isEqualTo(regC.toString()));
        ResponseEntity<Map> otherByDept = it.get(otherDean, "/api/v1/registration/course-registrations?session=" + ses.s() + "&semester=1&status=ALL&dept=" + w.dept());
        assertThat(otherByDept.getStatusCode().value()).as(String.valueOf(otherByDept.getBody())).isEqualTo(422);
        assertThat(otherByDept.getBody()).containsEntry("code", "SCOPE_FACULTY");
        ResponseEntity<Map> otherEntries = it.get(otherDean, "/api/v1/registration/course-registrations/" + regC + "/entries");
        assertThat(otherEntries.getStatusCode().value()).as(String.valueOf(otherEntries.getBody())).isEqualTo(422);
        assertThat(otherEntries.getBody()).containsEntry("code", "SCOPE_FACULTY");

        // review Q15: the course registration report's types partition C's carry-overs — CARRY_OVER the one still counted (X2),
        // NOT_REQUIRED the two a pass cleared before the registration (X1, X3), CURRENT none of them (it once listed all three)
        java.util.function.Function<String, List<String>> typed = type -> ((List<Map<String, Object>>) ok(it.get(registrar, u -> u
                .path("/api/v1/reports/course-registrations").queryParam("session", ses.s()).queryParam("semester", 1).queryParam("prog", PROGRAMME)
                .queryParam("type", type).queryParam("size", 500).build())).get("rows")).stream()
                .filter(r -> c.toString().equals(String.valueOf(r.get("student_id")))).map(r -> String.valueOf(r.get("course_code"))).sorted().toList();
        assertThat(typed.apply("CARRY_OVER")).containsExactly(w.x2());
        assertThat(typed.apply("NOT_REQUIRED")).containsExactly(w.x1(), w.x3());
        assertThat(typed.apply("not-required")).containsExactly(w.x1(), w.x3());
        assertThat(typed.apply("CURRENT")).isEmpty();
        ResponseEntity<Map> badType = it.get(registrar, u -> u.path("/api/v1/reports/course-registrations").queryParam("session", ses.s())
                .queryParam("semester", 1).queryParam("type", "REPEAT").build());
        assertThat(badType.getStatusCode().value()).isEqualTo(422);
        assertThat(badType.getBody()).containsEntry("code", "REPORT_TYPE");

        // review P19: the public check of the printed course form says what each carry-over is today (the state only)
        Map<String, Object> code = ok(it.get(studentToken(c), "/api/v1/me/check-code?kind=REG&session=" + ses.s() + "&semester=1"));
        String matricC = jdbc.sql("SELECT coalesce(matric_no, admission_no) FROM people.student WHERE id = :s").param("s", c).query(String.class).single();
        Map<String, Object> checked = it.anon(HttpMethod.GET, "/api/v1/verify/registration?matric=" + matricC + "&session=" + ses.s() + "&semester=1&c="
                + code.get("code"), null).getBody();
        assertThat(checked).containsEntry("genuine", true);
        assertThat(byCode(checked.get("courses"), "course_code", w.x1())).containsEntry("carryState", "CLEARED_BY_PASS").doesNotContainKey("carryNote");
        assertThat(byCode(checked.get("courses"), "course_code", w.x2())).containsEntry("carryState", "OWED");

        // review P12: ICT Support's view of the registration says each carry-over's state and how it came (the results placed it)
        Map<String, Object> support = ok(it.get(ict, "/api/v1/helpdesk/support/students/" + c + "/registration?session=" + ses.s() + "&semester=1"));
        List<Map<String, Object>> supportCourses = (List<Map<String, Object>>) ((Map<String, Object>) support.get("current")).get("courses");
        // (added_as is null for a carry-over the results placed: the API leaves a null field out, so the key is absent)
        assertThat(byCode(supportCourses, "course_code", w.x1())).containsEntry("carry_state", "CLEARED_BY_PASS").doesNotContainKey("added_as");
        assertThat(byCode(supportCourses, "course_code", w.x2())).containsEntry("carry_state", "OWED");
        // review Q25: a carry-over the student declared, passed since, says how it came — the one field that tells the desk it is not a
        // carry-over the results placed (whose Drop it offers)
        Map<String, Object> supportG = ok(it.get(ict, "/api/v1/helpdesk/support/students/" + g + "/registration?session=" + ses.s() + "&semester=1"));
        assertThat(byCode(currentCourses(supportG), "course_code", w.x1())).containsEntry("entry_type", "CARRYOVER")
                .containsEntry("carry_state", "CLEARED_BY_PASS").containsEntry("added_as", "CARRY_OVER_DECLARED");
        // review Q6: each course says whether it is a Summer course — none on a First Semester registration, on either office's view
        assertThat(supportCourses).isNotEmpty().allSatisfy(r -> assertThat(r).containsEntry("summer", false));
        assertThat(currentCourses(ok(it.get(academic, "/api/v1/student/students/" + c + "/edit/registration?session=" + ses.s() + "&semester=1"))))
                .hasSize(3).allSatisfy(r -> assertThat(r).containsEntry("summer", false));

        // review P8: Database Operations counts the carry-overs the registration carries as carry-overs today (X2), not the stored three
        String operator = it.officer("dbops", "institution", "University");
        ResponseEntity<Map> query = it.call(operator, HttpMethod.POST, "/api/v1/dbops/query/run", Map.of("definition", Map.of("source", "REGISTRATIONS",
                "filters", List.of(Map.of("field", "matric_no", "op", "eq", "value", matricC), Map.of("field", "session", "op", "eq", "value", ses.s())),
                "columns", List.of("matric_no", "session", "carryovers"))));
        assertThat(query.getStatusCode().value()).as(String.valueOf(query.getBody())).isEqualTo(200);
        assertThat((List<Map<String, Object>>) query.getBody().get("rows")).singleElement().satisfies(r -> assertThat(((Number) r.get("carryovers")).intValue()).isEqualTo(1));

        // review P8: a class's roll (the CCE teaching desk's reading, run here on this class) says what each carry-over on it is now,
        // the class's registrations read once
        String roll = sqlOf("ng.edu.moaum.portal.cce.CceTeachingController", "CLASS_ROLL");
        List<Map<String, Object>> rollX1 = jdbc.sql(roll).param("o", offering(w.x1(), ses.s(), 1)).query().listOfRows();
        assertThat(rollX1).filteredOn(r -> c.equals(r.get("id")) || d.equals(r.get("id"))).hasSize(2)
                .allSatisfy(r -> assertThat(r).containsEntry("entry_type", "CARRYOVER").containsEntry("carry_state", "CLEARED_BY_PASS"));
        assertThat(jdbc.sql(roll).param("o", offering(w.x2(), ses.s(), 1)).query().listOfRows()).filteredOn(r -> c.equals(r.get("id"))).singleElement()
                .satisfies(r -> assertThat(r).containsEntry("carry_state", "OWED"));

        // review P14: the dashboard's Registered Carry-Overs reads the registration's states ONCE, however the planner orders the joins
        String registered = sqlOf("ng.edu.moaum.portal.studentportal.StudentPortalRepository", "REGISTERED_CARRY_OVERS");
        Map<String, Object> regParams = Map.of("s", c, "ses", ses.s(), "sem", 1);
        assertThat(carryStateLoops(registered, regParams, false)).as("the planner's own order").containsExactly(1L);
        assertThat(carryStateLoops(registered, regParams, true)).as("the joins in the order written").containsExactly(1L);
        // and the desk's one registration likewise
        String entriesSql = sqlOf("ng.edu.moaum.portal.registration.DeskController", "REGISTRATION_ENTRIES");
        assertThat(carryStateLoops(entriesSql, Map.of("r", regC), true)).containsExactly(1L);

        // the preview, as the Academic Office and the Director of ICT read it
        Map<String, Object> preview = ok(it.get(academic, u -> u.path(DESK + "/preview").queryParam("session", ses.s()).queryParam("studentId", c).build()));
        assertThat(preview).containsEntry("mode", "ENTRIES").containsEntry("session", ses.s());
        List<Map<String, Object>> rows = (List<Map<String, Object>>) preview.get("rows");
        assertThat(codes(rows, "course_code")).containsExactlyInAnyOrder(w.x1(), w.x3());
        assertThat(byCode(rows, "course_code", w.x1())).containsEntry("action", "DROP_NOT_OWED").containsEntry("carry_state", "CLEARED_BY_PASS");
        assertThat(byCode(rows, "course_code", w.x3())).containsEntry("action", "KEEP_CLEARED");
        assertThat((Map<String, Object>) ((Map<String, Object>) preview.get("counts")).get("byAction")).containsEntry("DROP_NOT_OWED", 1).containsEntry("KEEP_CLEARED", 1);
        assertThat((Map<String, Object>) preview.get("may")).containsEntry("prepare", true);
        Map<String, Object> ictPreview = ok(it.get(ict, u -> u.path(DESK + "/preview").queryParam("session", ses.s()).queryParam("studentId", c).build()));
        assertThat((List<?>) ictPreview.get("rows")).hasSize(2);
        assertThat((Map<String, Object>) ictPreview.get("may")).containsEntry("prepare", false).containsEntry("apply", false);
        ResponseEntity<byte[]> csv = it.getBytes(academic, DESK + "/preview?format=csv&session=" + ses.s() + "&studentId=" + c);
        assertThat(csv.getStatusCode().value()).isEqualTo(200);
        assertThat(String.valueOf(csv.getHeaders().getContentType())).startsWith("text/csv");
        String text = new String(csv.getBody(), StandardCharsets.UTF_8);
        assertThat(text).contains("Proposed action").contains("DROP_NOT_OWED").contains(w.x1());
        // review P28: the deciding (last) failure and the first one, each headed for what it is
        assertThat(text.lines().findFirst().orElseThrow()).contains("Last failed in,Originally failed in");
        assertThat(byCode(rows, "course_code", w.x1())).containsEntry("failed_in", ses.p1() + " semester 1").containsEntry("first_failed_in", ses.p1() + " semester 1");
        assertThat(text.lines().count()).isEqualTo(3);
        assertThat(held(regC)).as("a preview writes nothing").containsExactlyInAnyOrder(w.x1() + ":APPROVED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");

        // the Director of ICT does not prepare
        assertThat(it.call(ict, HttpMethod.POST, DESK + "/prepare", Map.of("session", ses.s(), "studentId", c.toString())).getStatusCode().value()).isEqualTo(403);

        // prepared by the Academic Office
        Map<String, Object> batch = ok(it.call(academic, HttpMethod.POST, DESK + "/prepare",
                Map.of("session", ses.s(), "studentId", c.toString(), "note", "V791 integration test: the passed carry-overs of one student")));
        String id = String.valueOf(batch.get("batchId"));
        assertThat(String.valueOf(batch.get("ref"))).matches("CRC/[0-9]{4}/[0-9]+");
        assertThat(((Number) batch.get("drop")).intValue()).isEqualTo(1);
        assertThat(((Number) batch.get("keep")).intValue()).isEqualTo(1);
        assertThat(held(regC)).as("preparing writes no entry").containsExactlyInAnyOrder(w.x1() + ":APPROVED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");

        // the officer who prepared it does not apply it; the Director of ICT does not either
        ResponseEntity<Map> same = it.call(academic, HttpMethod.POST, DESK + "/batches/" + id + "/apply", null);
        assertThat(same.getStatusCode().value()).as(String.valueOf(same.getBody())).isEqualTo(403);
        assertThat(same.getBody()).containsEntry("code", "CRC_SAME_OFFICER");
        assertThat(it.call(ict, HttpMethod.POST, DESK + "/batches/" + id + "/apply", null).getStatusCode().value()).isEqualTo(403);
        assertThat(held(regC)).containsExactlyInAnyOrder(w.x1() + ":APPROVED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");

        // applied by the Registrar: X1 DROPPED and kept on the registration, X2 (owed) and X3 (examined) untouched, one event
        Map<String, Object> applied = ok(it.call(registrar, HttpMethod.POST, DESK + "/batches/" + id + "/apply", null));
        assertThat(applied).doesNotContainEntry("alreadyApplied", true);
        assertThat(held(regC)).containsExactlyInAnyOrder(w.x1() + ":DROPPED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");
        assertThat(events(c, "DROPPED_NOT_OWED", "RECONCILE")).isEqualTo(1);
        Map<String, Object> one = ok(it.get(academic, DESK + "/batches/" + id));
        assertThat((Map<String, Object>) one.get("batch")).containsEntry("state", "APPLIED");
        assertThat(byCode(one.get("rows"), "course_code", w.x1())).containsEntry("outcome", "APPLIED");
        assertThat(codes(ok(it.get(ict, DESK + "/batches")).get("rows"), "id")).contains(id);

        // a second apply changes nothing; the other student with the same courses is untouched
        Map<String, Object> again = ok(it.call(registrar, HttpMethod.POST, DESK + "/batches/" + id + "/apply", null));
        assertThat(again).containsEntry("alreadyApplied", true);
        assertThat(events(c, "DROPPED_NOT_OWED", "RECONCILE")).isEqualTo(1);
        assertThat(held(regC)).containsExactlyInAnyOrder(w.x1() + ":DROPPED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");
        assertThat(held(regD)).containsExactlyInAnyOrder(w.x1() + ":APPROVED", w.x2() + ":APPROVED", w.x3() + ":APPROVED");
        // the dropped entry reads as dropped on the student's own registration, the owed one as owed
        Map<String, Object> regView = (Map<String, Object>) entries(studentToken(c), ses.s(), 1).get("registration");
        assertThat(byCode(regView.get("entries"), "courseCode", w.x1())).containsEntry("status", "DROPPED");
        assertThat(byCode(regView.get("entries"), "courseCode", w.x2())).containsEntry("carryState", "OWED");
        assertThat(byCode(ok(it.get(academic, "/api/v1/registration/course-registrations/" + regC + "/entries")).get("entries"), "code", w.x1()))
                .containsEntry("status", "DROPPED").containsEntry("carryState", "CLEARED_BY_PASS");

        // review Q6: a Summer course (semester 3 of a Summer the student takes) is the Summer Semester desk's: both office views say so, and
        // the office's drop rule refuses it though the student passed it since (it once let it go as "not owed")
        it.db(() -> jdbc.sql("""
                INSERT INTO registration.summer_period (session, set_by, set_office, reason) VALUES (:s, :p, 'academic', 'V791 integration test: Q6')
                ON CONFLICT (session) DO NOTHING
                """).param("s", ses.s()).param("p", new UUID(0, 0)).update());
        holding(c, ses.s(), 3, "APPROVED", w.x1());
        Map<String, Object> supportSummer = ok(it.get(ict, "/api/v1/helpdesk/support/students/" + c + "/registration?session=" + ses.s() + "&semester=3"));
        assertThat(currentCourses(supportSummer)).singleElement().satisfies(r -> assertThat(r).containsEntry("course_code", w.x1()).containsEntry("summer", true));
        assertThat(currentCourses(ok(it.get(academic, "/api/v1/student/students/" + c + "/edit/registration?session=" + ses.s() + "&semester=3"))))
                .singleElement().satisfies(r -> assertThat(r).containsEntry("summer", true));
        Map<String, Object> summerRule = dropRule(academic, c, ses.s(), 3, w.x1());
        assertThat(summerRule).as(String.valueOf(summerRule)).containsEntry("passed", false);
        assertThat(String.valueOf(summerRule.get("message"))).contains("Summer course");
    }

    /* ── T4: the carry-over report agrees with the rule course by course (review P29, P7) ── */

    @Test
    void theCarryOverReportCountsWhatTheRuleOwesCourseByCourse() {
        Ses ses = sessions();
        // owner's scenario 2 the other way round: passed in P1, failed in P2 — a pass at any sitting clears, so nobody owes X3 for E (the
        // report's own SQL before V791 read the latest attempt, an F, and counted E). X3: no other test leaves a student owing it
        UUID e = student("E");
        sat(e, ses.p1(), 300, "PUBLISHED", 30, 40, w.x3());
        sat(e, ses.p2(), 400, "PUBLISHED", 10, 15, w.x3());
        // review P7: a course of Elective kind the student registered as Core and failed is owed (the entry's basis decides first) …
        UUID e2 = student("E2");
        satAs(List.of(e2), "Core", ses.p1(), 300, "PUBLISHED", 10, 15, w.x4());
        // … and a Core course the student registered as an elective and failed is an F, never owed (V689)
        UUID e3 = student("E3");
        satAs(List.of(e3), "Elective", ses.p1(), 300, "PUBLISHED", 10, 15, w.x5());
        assertThat(jdbc.sql("SELECT count(*) FROM registration.carryovers(:s)").param("s", e).query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT array_agg(course_code) FROM registration.carryovers(:s)").param("s", e2).query(String.class).single()).contains(w.x4());
        assertThat(jdbc.sql("SELECT count(*) FROM registration.carryovers(:s)").param("s", e3).query(Long.class).single()).isZero();

        String registrar = officer("registrar", "T4");
        List<String> courses = List.of(w.x3(), w.x4(), w.x5());
        reportAgreesWithTheRule(registrar, courses);
        Map<String, Long> reported = reported(registrar, courses);
        assertThat(reported.getOrDefault(w.x3(), 0L)).as("passed, then failed: not owed").isZero();
        assertThat(reported.getOrDefault(w.x4(), 0L)).as("an Elective-kind course registered as Core: owed").isEqualTo(1L);
        assertThat(reported.getOrDefault(w.x5(), 0L)).as("a Core course registered as an elective: not owed").isZero();
        // the department's own reading (a Head of Department's) says the same of its course
        Map<String, Long> hod = reported(it.officer("hod", "department", w.dept()), courses);
        assertThat(hod.getOrDefault(w.x4(), 0L)).isEqualTo(1L);
        assertThat(hod.getOrDefault(w.x3(), 0L)).isZero();

        // review Q25, Q4: a faculty office's figures are the ONE University reading's rows of its faculty, with the faculty's totals —
        // the run's faculty's Dean is given the Registrar's reading (its time) and its figures for the run's courses; another faculty's
        // Dean the same reading, with none of them
        Map<String, Object> university = ok(it.get(registrar, u -> u.path("/api/v1/reports/carryovers").queryParam("session", w.cur()).queryParam("refresh", true).build()));
        String fac = facultyOf(PROGRAMME);
        String facName = jdbc.sql("SELECT name FROM ref.faculty WHERE code = :f").param("f", fac).query(String.class).single();
        Map<String, Object> ownDean = ok(it.get(it.officer("dean", "faculty", fac), u -> u.path("/api/v1/reports/carryovers").queryParam("session", w.cur()).build()));
        Map<String, Object> otherDean = ok(it.get(it.officer("dean", "faculty", anotherFaculty(fac)), u -> u.path("/api/v1/reports/carryovers")
                .queryParam("session", w.cur()).build()));
        assertThat(ownDean.get("at")).as("one reading for the University and its faculties").isEqualTo(university.get("at"));
        assertThat(otherDean.get("at")).isEqualTo(university.get("at"));
        java.util.function.Function<Map<String, Object>, Map<String, Long>> runCourses = report -> {
            Map<String, Long> out = new HashMap<>();
            ((List<Map<String, Object>>) report.get("rows")).stream().filter(r -> courses.contains(String.valueOf(r.get("course"))))
                    .forEach(r -> out.merge(String.valueOf(r.get("course")), ((Number) r.get("students")).longValue(), Long::sum));
            return out;
        };
        assertThat(runCourses.apply(ownDean)).isEqualTo(runCourses.apply(university)).containsEntry(w.x4(), 1L);
        assertThat(runCourses.apply(otherDean)).isEmpty();
        assertThat((List<Map<String, Object>>) ownDean.get("rows")).isNotEmpty().allSatisfy(r -> assertThat(r).containsEntry("faculty", facName));
        for (Map<String, Object> scoped : List.of(ownDean, otherDean)) {
            long sum = ((List<Map<String, Object>>) scoped.get("rows")).stream().mapToLong(r -> ((Number) r.get("students")).longValue()).sum();
            assertThat(((Number) ((Map<String, Object>) scoped.get("totals")).get("students")).longValue()).as("the faculty's own totals").isEqualTo(sum);
            assertThat(((Number) scoped.get("distinctStudents")).longValue()).isLessThanOrEqualTo(((Number) university.get("distinctStudents")).longValue());
        }
    }

    /* ── T5: the sweep queues a draft a result write raced (review P21) ── */

    @Test
    void theSweepQueuesADraftNoResultQueuedAndTheRecheckTakesItsPassedCarryOverOff() {
        Ses ses = sessions();
        UUID f = student("F");
        sat(f, ses.p1(), 300, "PUBLISHED", 10, 15, w.x1(), w.x2());
        UUID draft = holding(f, ses.s(), 1, "DRAFT", w.x1(), w.x2());
        sat(f, ses.p2(), 400, "PUBLISHED", 30, 40, w.x1());
        // the race: a draft written while the pass's transaction was still open is never seen by that write's queue trigger — here the
        // queue rows are taken away, which leaves the state the race leaves
        it.db(() -> jdbc.sql("DELETE FROM registration.carryover_recheck WHERE student_id = :s").param("s", f).update());
        recheck.recheck();
        assertThat(held(draft)).as("nothing queued: nothing judged").containsExactlyInAnyOrder(w.x1() + ":REGISTERED", w.x2() + ":REGISTERED");
        assertThat(recheck.sweep()).as("the sweep queued someone").isPositive();
        assertThat(queued(f)).as("the sweep queues the draft's holder").isPositive();
        recheck.recheck();
        assertThat(held(draft)).containsExactly(w.x2() + ":REGISTERED");
        assertThat(events(f, "TAKEN_OFF_DRAFT", "RECHECK")).isEqualTo(1);
        assertThat(queued(f)).isZero();
    }
}
