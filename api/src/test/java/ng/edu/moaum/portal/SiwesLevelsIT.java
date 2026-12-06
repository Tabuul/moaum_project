package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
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
 * V802 (the University's word of 6 December 2026): SIWES at the level the programme takes it, and a student a session behind included
 * by the Academic Office, through the API.
 * <ul>
 *   <li>a programme whose SIWES course is alone in its 400 Level Second Semester (Environmental Management and Toxicology's shape) is
 *       added on the SIWES desk: its course is written down at 400 Level, the desk reads its level, its 400 Level student is bound
 *       (SEMESTER, level 400) and registers SIWES on the SIWES page at 400 Level, its 300 Level student is not (NOT_SIWES_LEVEL), the
 *       roster lists the one and not the other, and the course is never moved to another level under the registered student
 *       (SIWES_COURSE_LEVEL_IN_USE);</li>
 *   <li>a student a session behind — a deferment fee paid on the old portal, the programme's 300 Level SIWES course below their 400
 *       Level, held nowhere — can neither pay nor add it; the desk suggests them and finds them by number with their programme's SIWES
 *       courses; a Head of Department may read but not include; the Academic Office includes them with why: the course is in reach, the
 *       student pays on the SIWES page and adds it on Course Registration (Add Other Course), the entry standing on the payment; the
 *       inclusion ends with why and the registered course stands.</li>
 * </ul>
 * Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class SiwesLevelsIT {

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

    static int status(ResponseEntity<?> r) {
        return r.getStatusCode().value();
    }

    static String code(ResponseEntity<Map> r) {
        return r.getBody() == null ? null : String.valueOf(r.getBody().get("code"));
    }

    private String confirm(String reference) {
        return it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.actor_office', 'bursar', true)").query().listOfRows();
            return jdbc.sql("SELECT finance.confirm_payment(:r, 'Bank transfer', 'SiwesLevelsIT')").param("r", reference).query(String.class).single();
        });
    }

    private List<String> standing(UUID student, String session) {
        return jdbc.sql("""
                SELECT o.course_code || ':' || e.status FROM registration.entry e JOIN registration.course_registration r ON r.id = e.registration_id
                  JOIN catalogue.offering o ON o.id = e.offering_id
                 WHERE r.student_id = :s AND r.session = :ses AND e.status NOT IN ('DROPPED', 'WITHDRAWN') ORDER BY o.course_code
                """).param("s", student).param("ses", session).query(String.class).list();
    }

    private List<String> linked(UUID student, String session) {
        return jdbc.sql("""
                SELECT x.course_code || '<' || r.reference FROM registration.siwes_course_entry x
                  JOIN finance.payment_reference r ON r.id IN (x.payment_reference_id, x.legacy_payment_id)
                 WHERE x.student_id = :s AND x.session = :ses ORDER BY x.course_code
                """).param("s", student).param("ses", session).query(String.class).list();
    }

    /** the test's own session (made the University's current one), the one before it, a department, programmes and courses of its own;
     *  the calendar, the fee lines and the rules put back at the end */
    private final class World implements AutoCloseable {
        final String before, session, px, yy, instrument, dept, beforeState, sessionState, previousCurrent;
        final int n;
        int next = 0;

        World(String tag) {
            int year = it.freeYear(5100, 5800, 1, 1);
            before = (year - 1) + "/" + year;
            session = year + "/" + (year + 1);
            yy = String.format("%02d", year % 100);
            instrument = "BUR/IT/SIWES802/" + tag;
            it.session(before, year - 1);
            it.session(session, year);
            px = it.freeCoursePrefix("Z");
            String prefix = px;
            n = it.freeDraw(1000, 8000, k -> {
                List<String> ids = new ArrayList<>();
                for (int i = 0; i < 20; i++) {
                    ids.add("ZZLVL" + k + "S" + i);
                    ids.add("MOAU/" + prefix + "/" + yy + "/" + (k * 20 + i));
                }
                return ids;
            });
            String base = jdbc.sql("SELECT dept_code FROM ref.programme WHERE category = 'UNDER GRADUATE' AND dept_code IS NOT NULL AND NOT archived ORDER BY code LIMIT 1")
                    .query(String.class).single();
            dept = jdbc.sql("""
                    SELECT 'ZW' || lpad(k::text, 4, '0') FROM generate_series(1000, 9999) k
                     WHERE NOT EXISTS (SELECT 1 FROM ref.department d WHERE d.code = 'ZW' || lpad(k::text, 4, '0')) ORDER BY random() LIMIT 1
                    """).query(String.class).single();
            beforeState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", before).query(String.class).single();
            sessionState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", session).query(String.class).single();
            previousCurrent = jdbc.sql("SELECT name FROM policy.academic_session WHERE state = 'CURRENT' ORDER BY starts_on DESC LIMIT 1").query(String.class).optional().orElse(null);
            it.db(() -> jdbc.sql("INSERT INTO ref.department (code, name, faculty_code) SELECT :m, 'SIWES LEVELS IT ' || :m, d.faculty_code FROM ref.department d WHERE d.code = :d")
                    .param("m", dept).param("d", base).update());
            it.db(() -> {
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE name = :n").param("n", before).update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT', senate_minute = coalesce(senate_minute, 'SEN/IT/802') WHERE name = :n").param("n", session).update();
                return null;
            });
        }

        String programme(int finalLevel) {
            return it.db(() -> {
                String c = jdbc.sql("""
                        SELECT 'C' || lpad(k::text, 5, '0') FROM generate_series(97000, 99999) k
                         WHERE NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = 'C' || lpad(k::text, 5, '0')) ORDER BY random() LIMIT 1
                        """).query(String.class).single();
                jdbc.sql("""
                        INSERT INTO ref.programme (code, name, dept_code, faculty_code, category, min_score, final_level, duration_years)
                        SELECT :c, 'B.Sc. SIWES LEVELS IT ' || :c, d.code, d.faculty_code, 'UNDER GRADUATE', 0, :fl, :yrs FROM ref.department d WHERE d.code = :d
                        """).param("c", c).param("fl", finalLevel).param("yrs", finalLevel / 100).param("d", dept).update();
                return c;
            });
        }

        void course(String code, int units, int semester, int level, boolean siwes) {
            it.db(() -> jdbc.sql("""
                    INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state, industrial_training)
                    VALUES (:c, :t, :u, :s, :l, :d, 'Core', 'LIVE', :it) ON CONFLICT (code) DO NOTHING
                    """).param("c", code).param("t", (siwes ? "SIWES LEVELS IT " : "Invented course ") + code).param("u", units).param("s", semester).param("l", level)
                    .param("d", dept).param("it", siwes).update());
        }

        void offer(String course, String programme, int level) {
            it.db(() -> jdbc.sql("INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES (:c, :p, :l, 'Core') ON CONFLICT DO NOTHING")
                    .param("c", course).param("p", programme).param("l", level).update());
        }

        UUID offering(String course, int semester) {
            return it.db(() -> {
                jdbc.sql("INSERT INTO catalogue.offering (id, course_code, session, semester, stream) VALUES (gen_random_uuid(), :c, :s, :m, 'REGULAR') ON CONFLICT DO NOTHING")
                        .param("c", course).param("s", session).param("m", semester).update();
                return jdbc.sql("SELECT id FROM catalogue.offering WHERE course_code = :c AND session = :s AND semester = :m AND stream = 'REGULAR'")
                        .param("c", course).param("s", session).param("m", semester).query(UUID.class).single();
            });
        }

        UUID student(String programme, int level) {
            int i = next++;
            UUID id = it.student("ZZLVL" + n + "S" + i, programme, null, "MOAU/" + px + "/" + yy + "/" + (n * 20 + i), level);
            it.db(() -> jdbc.sql("UPDATE people.student SET entry_session = :e WHERE id = :s").param("e", before).param("s", id).update());
            return id;
        }

        String matric(UUID student) {
            return jdbc.sql("SELECT matric_no FROM people.student WHERE id = :s").param("s", student).query(String.class).single();
        }

        String token(UUID student) {
            return TestTokens.token(student, List.of("student"));
        }

        void publishFee() {
            ResponseEntity<Map> stated = it.call(ItSupport.token("studentaccounts"), HttpMethod.PUT, "/api/v1/finance/siwes/fee",
                    Map.of("session", session, "amount", 4000, "note", "The SIWES registration fee"));
            assertThat(status(stated)).as(String.valueOf(stated.getBody())).isEqualTo(200);
            ResponseEntity<Map> published = it.call(ItSupport.token("bursar"), HttpMethod.POST, "/api/v1/finance/siwes/fee/publish", Map.of("session", session));
            assertThat(status(published)).as(String.valueOf(published.getBody())).isEqualTo(200);
        }

        String pay(UUID student) {
            ResponseEntity<Map> drawn = it.call(token(student), HttpMethod.POST, "/api/v1/me/siwes/reference", Map.of());
            assertThat(status(drawn)).as(String.valueOf(drawn.getBody())).isEqualTo(200);
            String reference = String.valueOf(drawn.getBody().get("reference"));
            assertThat(confirm(reference)).isNotEqualTo("already confirmed");
            return reference;
        }

        Map<String, Object> page(UUID student) {
            ResponseEntity<Map> r = it.get(token(student), "/api/v1/me/siwes");
            assertThat(status(r)).as(String.valueOf(r.getBody())).isEqualTo(200);
            return r.getBody();
        }

        /** the school fees of the session stated and paid, a clearance scheme in force where none is */
        void cleared(UUID student, String programme, int level) {
            it.db(() -> {
                jdbc.sql("""
                        INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code)
                        SELECT :s, 'School fees', 100000, :l, :p
                         WHERE NOT EXISTS (SELECT 1 FROM finance.fee_schedule f WHERE f.session = :s AND f.item = 'School fees' AND f.level = :l AND f.programme_code = :p)
                        """).param("s", session).param("l", level).param("p", programme).update();
                jdbc.sql("""
                        INSERT INTO policy.version (id, kind, scope, validity, instrument, decided_by)
                        SELECT gen_random_uuid(), 'clearance', 'UNIVERSITY',
                               daterange(current_date, (SELECT min(lower(validity)) FROM policy.version WHERE kind = 'clearance' AND scope = 'UNIVERSITY' AND lower(validity) > current_date)),
                               :i, 'bursar'
                         WHERE policy.in_force('clearance', 'UNIVERSITY', current_date) IS NULL
                        """).param("i", instrument).update();
                jdbc.sql("INSERT INTO policy.clearance_scheme SELECT id, true FROM policy.version WHERE instrument = :i ON CONFLICT DO NOTHING").param("i", instrument).update();
                jdbc.sql("""
                        INSERT INTO policy.clearance_rule SELECT v.id, p.code, CASE p.code WHEN 'HOSTEL' THEN 'NEVER_GATED' ELSE 'INSTALMENT_1' END
                          FROM policy.version v, ref.clearance_purpose p WHERE v.instrument = :i ON CONFLICT DO NOTHING
                        """).param("i", instrument).update();
                String ref = jdbc.sql("SELECT finance.new_purpose_reference(:s, :ses, 100000, 'School fees ' || :ses)").param("s", student).param("ses", session).query(String.class).single();
                return jdbc.sql("SELECT finance.confirm_payment(:r, 'BANK_BRANCH', 'teller for the SIWES levels test')").param("r", ref).query(String.class).single();
            });
        }

        void autoApproval() {
            ResponseEntity<Map> r = it.call(ItSupport.token("academic"), HttpMethod.PUT, "/api/v1/registration/approval/rules", Map.of("session", session, "mode", "AUTO_APPROVAL",
                    "allowStudentReset", true, "cardOnApproval", true, "reason", "Integration test: automatic approval"));
            assertThat(status(r)).as(String.valueOf(r.getBody())).isEqualTo(200);
        }

        void openSemesters() {
            it.db(() -> jdbc.sql("""
                    INSERT INTO policy.semester (id, session, number, state) VALUES (gen_random_uuid(), :s, 1, 'OPEN'), (gen_random_uuid(), :s, 2, 'OPEN')
                    ON CONFLICT (session, number) DO UPDATE SET state = 'OPEN', registration_closes = NULL, late_registration_closes = NULL
                    """).param("s", session).update());
        }

        @Override
        public void close() {
            it.db(() -> {
                jdbc.sql("DELETE FROM finance.fee_schedule WHERE session = :s").param("s", session).update();
                jdbc.sql("DELETE FROM registration.approval_policy WHERE session = :s").param("s", session).update();
                jdbc.sql("DELETE FROM policy.semester WHERE session = :s").param("s", session).update();
                jdbc.sql("DELETE FROM policy.clearance_rule WHERE version_id IN (SELECT id FROM policy.version WHERE instrument = :i)").param("i", instrument).update();
                jdbc.sql("DELETE FROM policy.clearance_scheme WHERE version_id IN (SELECT id FROM policy.version WHERE instrument = :i)").param("i", instrument).update();
                jdbc.sql("DELETE FROM policy.version WHERE instrument = :i").param("i", instrument).update();
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", sessionState).param("n", session).update();
                jdbc.sql("UPDATE policy.academic_session SET state = :st WHERE name = :n").param("st", beforeState).param("n", before).update();
                if (previousCurrent != null && !previousCurrent.equals(session)) jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT' WHERE name = :n").param("n", previousCurrent).update();
                return null;
            });
        }
    }

    // ── a programme taking SIWES at 400 Level on the desk ──

    @Test
    void aProgrammeTakingSiwesAt400LevelIsConfiguredAndItsStudentsRegisterSiwesAtThatLevel() {
        try (World w = new World("level400")) {
            String P = w.programme(500);
            String siwes = w.px + " 402", plain300 = w.px + " 301", plain401 = w.px + " 401";
            w.course(siwes, 6, 2, 400, true);
            w.course(plain300, 3, 2, 300, false);
            w.course(plain401, 3, 1, 400, false);
            w.offer(siwes, P, 400);
            w.offer(plain300, P, 300);
            w.offer(plain401, P, 400);
            // the programme's own units of its SIWES course at 400 Level (8), apart from the catalogue's (6): the registration reads them
            it.db(() -> jdbc.sql("UPDATE catalogue.course_offer SET units = 8 WHERE course_code = :c AND programme_code = :p").param("c", siwes).param("p", P).update());
            w.offering(siwes, 2);
            UUID A = w.student(P, 400), B = w.student(P, 300);
            w.publishFee();
            w.cleared(A, P, 400);
            String academic = ItSupport.token("academic");

            // added on the desk: its course, alone in its 400 Level Second Semester, is written down at 400 Level; the desk reads the level
            ResponseEntity<Map> added = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/programmes", Map.of("session", w.session, "programmeCode", P));
            assertThat(status(added)).as(String.valueOf(added.getBody())).isEqualTo(200);
            Map<String, Object> row = ((List<Map<String, Object>>) added.getBody().get("programmes")).stream().filter(p -> P.equals(p.get("code"))).findFirst().orElseThrow();
            assertThat(row).containsEntry("level", 400).containsEntry("attachment", true).containsEntry("source", "STRUCTURE");
            assertThat((Map<String, Object>) row.get("course")).containsEntry("code", siwes).containsEntry("level", 400).containsEntry("units", 8);
            ResponseEntity<Map> opened = it.call(academic, HttpMethod.PUT, "/api/v1/siwes/admin/period", Map.of("session", w.session, "state", "OPEN",
                    "registrationOpens", LocalDate.now().minusDays(1).toString(), "registrationCloses", LocalDate.now().plusDays(10).toString(),
                    "trainingStarts", LocalDate.now().plusDays(30).toString(), "trainingEnds", LocalDate.now().plusDays(210).toString(), "durationMonths", 6));
            assertThat(status(opened)).as(String.valueOf(opened.getBody())).isEqualTo(200);
            assertThat(opened.getBody()).doesNotContainKey("level");
            assertThat((List<Object>) opened.getBody().get("levels")).containsExactly(400);

            // the 400 Level student is bound (the SIWES page, level 400); the 300 Level one is not (NOT_SIWES_LEVEL)
            Map<String, Object> a = w.page(A);
            assertThat(a).containsEntry("mode", "SEMESTER").containsEntry("bound", true).containsEntry("level", 400).containsEntry("siwesLevel", 400)
                    .containsEntry("registerOn", "SIWES_PAGE").containsEntry("canPay", true);
            Map<String, Object> b = w.page(B);
            assertThat(b).containsEntry("bound", false).containsEntry("siwesLevel", 400);
            assertThat((List<String>) b.get("reasons")).contains("NOT_SIWES_LEVEL");

            // the desk's roster: the 400 Level student, not the 300 Level one
            ResponseEntity<Map> roster = it.get(academic, "/api/v1/siwes/admin/students?session=" + w.session + "&programme=" + P);
            assertThat(status(roster)).as(String.valueOf(roster.getBody())).isEqualTo(200);
            assertThat((List<Map<String, Object>>) roster.getBody().get("rows")).singleElement()
                    .satisfies(r -> assertThat(r).containsEntry("studentId", A.toString()).containsEntry("level", 400).containsEntry("eligible", true));

            // paid, the student registers SIWES on the SIWES page at 400 Level
            String reference = w.pay(A);
            ResponseEntity<Map> registered = it.call(w.token(A), HttpMethod.POST, "/api/v1/me/siwes/register", Map.of());
            assertThat(status(registered)).as(String.valueOf(registered.getBody())).isEqualTo(200);
            assertThat(registered.getBody()).containsEntry("courseCode", siwes).containsEntry("level", 400).containsEntry("semester", 2).containsEntry("status", "APPROVED");
            assertThat(standing(A, w.session)).containsExactly(siwes + ":APPROVED");
            assertThat(jdbc.sql("SELECT e.units FROM registration.entry e JOIN registration.course_registration r ON r.id = e.registration_id "
                    + "WHERE r.student_id = :s AND r.session = :ses AND r.semester = 2").param("s", A).param("ses", w.session).query(Integer.class).single())
                    .as("the programme's units at 400 Level").isEqualTo(8);
            assertThat(jdbc.sql("SELECT level FROM registration.course_registration WHERE student_id = :s AND session = :ses AND semester = 2")
                    .param("s", A).param("ses", w.session).query(Integer.class).single()).isEqualTo(400);
            assertThat(reference).isNotBlank();

            // the course is never moved to another level under the registered student
            ResponseEntity<Map> moved = it.call(academic, HttpMethod.PUT, "/api/v1/siwes/admin/courses", Map.of("programmeCode", P, "courseCode", plain300));
            assertThat(status(moved)).as(String.valueOf(moved.getBody())).isEqualTo(422);
            assertThat(code(moved)).isEqualTo("SIWES_COURSE_LEVEL_IN_USE");
        }
    }

    // ── a student a session behind, included by the Academic Office ──

    @Test
    void aStudentASessionBehindIsIncludedThenPaysAndRegistersTheSiwesCourseBelowTheirLevel() {
        try (World w = new World("behind")) {
            String Q = w.programme(400);
            String siwes = w.px + " 305", plain = w.px + " 403";
            w.course(siwes, 6, 2, 300, true);
            w.course(plain, 3, 2, 400, false);
            w.offer(siwes, Q, 300);
            w.offer(plain, Q, 400);
            UUID siwesOff = w.offering(siwes, 2), plainOff = w.offering(plain, 2);
            UUID D = w.student(Q, 400);
            String matric = w.matric(D);
            // a deferment fee paid on the old portal, the session before
            it.db(() -> jdbc.sql("""
                    INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, generated_at, expires_at, confirmed_at, confirmed_by,
                                                           channel, note, receipt_no)
                    VALUES (:s, :ses, 'MOAUM-LEG-IT802-DEF-' || :n, 'DEFERMENT FEES (legacy) · semester 1', 20000, now() - interval '200 days', now() - interval '200 days',
                            now() - interval '200 days', gen_random_uuid(), 'Legacy', 'Imported from the old portal', 'RCT-LEG-IT802-DEF-' || :n)
                    """).param("s", D).param("ses", w.before).param("n", w.n).update());
            w.publishFee();
            w.openSemesters();
            w.autoApproval();
            w.cleared(D, Q, 400);
            String d = w.token(D), academic = ItSupport.token("academic");

            // out of reach: the page cannot pay, no reference is drawn, the course is refused on Course Registration
            Map<String, Object> before = w.page(D);
            assertThat(before).containsEntry("canPay", false).containsEntry("eligible", false);
            assertThat((List<String>) before.get("reasons")).contains("NO_SIWES_COURSE");
            ResponseEntity<Map> noReference = it.call(d, HttpMethod.POST, "/api/v1/me/siwes/reference", Map.of());
            assertThat(status(noReference)).as(String.valueOf(noReference.getBody())).isEqualTo(422);
            ResponseEntity<Map> saved = it.call(d, HttpMethod.PUT, "/api/v1/me/registration", Map.of("session", w.session, "semester", 2, "offerings", List.of(plainOff)));
            assertThat(status(saved)).as(String.valueOf(saved.getBody())).isEqualTo(200);
            ResponseEntity<Map> refused = it.call(d, HttpMethod.POST, "/api/v1/me/registration/courses", Map.of("session", w.session, "semester", 2, "offering", siwesOff));
            assertThat(status(refused)).as(String.valueOf(refused.getBody())).isEqualTo(422);
            assertThat(String.valueOf(refused.getBody())).contains("SIWES_NOT_IN_REACH");

            // the desk suggests the student and finds them by number, with their programme's SIWES courses
            ResponseEntity<Map> listed = it.get(academic, "/api/v1/siwes/admin/allowances?session=" + w.session);
            assertThat(status(listed)).as(String.valueOf(listed.getBody())).isEqualTo(200);
            assertThat(listed.getBody()).containsEntry("currentSession", w.session);
            assertThat((List<Map<String, Object>>) listed.getBody().get("candidates")).anySatisfy(c -> {
                assertThat(c).containsEntry("studentId", D.toString()).containsEntry("level", 400).containsEntry("defermentFeeSessions", w.before);
                assertThat((Map<String, Object>) c.get("course")).containsEntry("code", siwes).containsEntry("level", 300);
            });
            ResponseEntity<Map> found = it.get(academic, u -> u.path("/api/v1/siwes/admin/allowances/student").queryParam("number", matric).build());
            assertThat(status(found)).as(String.valueOf(found.getBody())).isEqualTo(200);
            assertThat(found.getBody()).containsEntry("studentId", D.toString()).containsEntry("bound", false);
            assertThat((List<Map<String, Object>>) found.getBody().get("courses")).singleElement()
                    .satisfies(c -> assertThat(c).containsEntry("code", siwes).containsEntry("inReach", false).containsEntry("passed", false).containsEntry("included", false));

            // a Head of Department reads the desk but does not include; the reason is asked; the Academic Office includes the student
            ResponseEntity<Map> byHod = it.call(ItSupport.token("hod"), HttpMethod.POST, "/api/v1/siwes/admin/allowances",
                    Map.of("studentId", D, "courseCode", siwes, "reason", "A deferment on the old portal"));
            assertThat(status(byHod)).isEqualTo(403);
            ResponseEntity<Map> noReason = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/allowances", Map.of("number", matric, "courseCode", siwes, "reason", ""));
            assertThat(status(noReason)).isEqualTo(400);
            // in a session that is not the student's own: refused (the desk includes in the session that is theirs)
            ResponseEntity<Map> otherSession = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/allowances",
                    Map.of("number", matric, "courseCode", siwes, "reason", "A deferment on the old portal", "session", w.before));
            assertThat(status(otherSession)).as(String.valueOf(otherSession.getBody())).isEqualTo(422);
            assertThat(code(otherSession)).isEqualTo("SIWES_ALLOW_SESSION");
            ResponseEntity<Map> included = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/allowances",
                    Map.of("number", matric, "courseCode", siwes, "reason", "A deferment on the old portal (" + w.before + ")", "session", w.session));
            assertThat(status(included)).as(String.valueOf(included.getBody())).isEqualTo(200);
            assertThat(included.getBody()).containsEntry("studentId", D.toString()).containsEntry("paid", false).containsEntry("held", false);
            String allowance = String.valueOf(included.getBody().get("id"));

            // in reach: the page asks the fee (COURSE), the course is ALLOWED; unpaid, it is refused SIWES_UNPAID
            Map<String, Object> page = w.page(D);
            assertThat(page).containsEntry("mode", "COURSE").containsEntry("canPay", true).containsEntry("registerOn", "COURSE_REGISTRATION");
            assertThat((List<Map<String, Object>>) page.get("courses")).singleElement()
                    .satisfies(c -> assertThat(c).containsEntry("code", siwes).containsEntry("why", "ALLOWED").containsEntry("level", 300));
            assertThat(it.get(d, "/api/v1/me").getBody()).containsEntry("siwesArea", true);
            ResponseEntity<Map> unpaid = it.call(d, HttpMethod.POST, "/api/v1/me/registration/courses", Map.of("session", w.session, "semester", 2, "offering", siwesOff));
            assertThat(status(unpaid)).as(String.valueOf(unpaid.getBody())).isEqualTo(422);
            assertThat(String.valueOf(unpaid.getBody())).contains("SIWES_UNPAID");

            // paid, the course is added on Course Registration and stands on the payment
            String reference = w.pay(D);
            ResponseEntity<Map> added = it.call(d, HttpMethod.POST, "/api/v1/me/registration/courses", Map.of("session", w.session, "semester", 2, "offering", siwesOff));
            assertThat(status(added)).as(String.valueOf(added.getBody())).isEqualTo(200);
            assertThat(standing(D, w.session)).contains(siwes + ":REGISTERED", plain + ":REGISTERED");
            assertThat(linked(D, w.session)).containsExactly(siwes + "<" + reference);

            // the inclusion ends with why; the registered course stands
            ResponseEntity<Map> ended = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/allowances/" + allowance + "/end", Map.of("reason", "The course is registered"));
            assertThat(status(ended)).as(String.valueOf(ended.getBody())).isEqualTo(200);
            assertThat(ended.getBody()).containsEntry("endReason", "The course is registered").containsEntry("paid", true).containsEntry("held", true);
            ResponseEntity<Map> again = it.call(academic, HttpMethod.POST, "/api/v1/siwes/admin/allowances/" + allowance + "/end", Map.of("reason", "Again"));
            assertThat(status(again)).isEqualTo(422);
            assertThat(code(again)).isEqualTo("SIWES_ALLOW_ENDED");
            assertThat(standing(D, w.session)).contains(siwes + ":REGISTERED");
        }
    }
}
