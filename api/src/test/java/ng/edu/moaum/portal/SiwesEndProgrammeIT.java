package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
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
 * V812 (the owner's word of 8 December 2026, with the SIWES desk's row for Radiography: "i want to remove this course from the list of
 * siwes registration" — "radiography dont pay for siwes is a free registration"): a programme leaves SIWES with its SIWES courses by one
 * act of the Academic Office, POST /api/v1/siwes/admin/programmes/end (registration.siwes_end_programme), a preview first and then the
 * same call applied with a reason — what stands (payments, registrations, links) is kept, new students are not charged. The plain doors
 * keep their refusals. Each test makes its own session (the University's current one), department, programmes, courses and students and
 * puts the calendar, the fee lines and the rules back.
 * <ul>
 *   <li>a Radiography-like programme (final level 500, its SIWES course beside a required course at 400 Level, set on the desk, the period
 *       open): one student paid and registered the course on Course Registration before the programme joined the desk (the entry stands
 *       on the payment, linked), one paid and registered it on the SIWES page, one paid and registered nothing, one drew a reference and
 *       never paid, one holds the course unpaid (as the old portal's loader places it). The preview writes nothing and says who stands;
 *       the plain doors still refuse (SIWES_PROGRAMME_IN_USE, SIWES_COURSE_IN_USE); applied, the programme is off the desk and the course
 *       is no SIWES course, the payments, the registrations and the link stand and the refund desk still refuses to give the payments of
 *       the two who registered back (REFUND_SIWES_REGISTERED), the student who registered nothing may still be refunded, the student held
 *       unpaid is no longer asked, a new student registers the course free with the required course, and the same call again changes
 *       nothing;</li>
 *   <li>the refusals: an office that does not set the desk (403), an office the database refuses in a person who holds the Academic Office
 *       but acts in another (SIWES_OFFICE, the preview too), a reason under ten characters (SIWES_END_REASON) — never asked of the
 *       preview — an unknown programme, a named course the programme does not take, and an empty list of courses that takes none off;</li>
 *   <li>a programme whose SIWES course alone makes its attachment semester (V503) with a student registered in it: the preview says so,
 *       the act refuses (SIWES_COURSE_IN_USE) and nothing is written;</li>
 *   <li>a course another programme also carries (in its structure at any level, or as its SIWES course on the desk; the programme need
 *       not be on the desk or in a session): refused (SIWES_COURSE_SHARED) unless the officer says it may stop being charged for that
 *       programme too, and then both programmes leave; a course carried only by programmes that are on no desk and in no session (one of
 *       them at 200 Level) is as shared as one carried by a programme on the desk;</li>
 *   <li>a course that is another programme's SIWES course on the desk, where that programme keeps a second SIWES course and a student of
 *       it has paid: refused even with the officer's word (SIWES_COURSE_SHARED_IN_USE, the preview naming that programme and the course),
 *       nothing written, until the programme's SIWES course is set to its other course, and then the act applies and the payment
 *       stands;</li>
 *   <li>a course taken off stays off whatever its title says (a retitle away from SIWES and back), until it is added to the SIWES courses
 *       again.</li>
 * </ul>
 * Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class SiwesEndProgrammeIT {

    private static final String ADMIN = "/api/v1/siwes/admin";
    private static final String END = ADMIN + "/programmes/end";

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

    private static List<Map<String, Object>> rowsOf(ResponseEntity<Map> list) {
        assertThat(status(list)).as(String.valueOf(list.getBody())).isEqualTo(200);
        return (List<Map<String, Object>>) list.getBody().get("rows");
    }

    /** the body of the act as the desk sends it: only what is given is sent */
    private static Map<String, Object> ask(String programme, String reason, Boolean apply, List<String> courses, Boolean sharedOk) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("programmeCode", programme);
        if (reason != null) m.put("reason", reason);
        if (apply != null) m.put("apply", apply);
        if (courses != null) m.put("courses", courses);
        if (sharedOk != null) m.put("sharedOk", sharedOk);
        return m;
    }

    private ResponseEntity<Map> end(String token, Map<String, Object> body) {
        return it.call(token, HttpMethod.POST, END, body);
    }

    /** the act applied as the Academic Office, the answer judged to be 200 */
    private Map<String, Object> applied(String programme, String reason) {
        ResponseEntity<Map> r = end(ItSupport.token("academic"), ask(programme, reason, true, null, null));
        assertThat(status(r)).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private String confirm(String reference) {
        return it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.actor_office', 'bursar', true)").query().listOfRows();
            return jdbc.sql("SELECT finance.confirm_payment(:r, 'Bank transfer', 'SiwesEndProgrammeIT')").param("r", reference).query(String.class).single();
        });
    }

    private List<String> standing(UUID student, String session) {
        return jdbc.sql("""
                SELECT o.course_code || ':' || e.status FROM registration.entry e JOIN registration.course_registration r ON r.id = e.registration_id
                  JOIN catalogue.offering o ON o.id = e.offering_id
                 WHERE r.student_id = :s AND r.session = :ses AND e.status NOT IN ('DROPPED', 'WITHDRAWN') ORDER BY o.course_code
                """).param("s", student).param("ses", session).query(String.class).list();
    }

    /** the SIWES course entries of the student in the session, each with the payment it stands on (the reference) */
    private List<String> linked(UUID student, String session) {
        return jdbc.sql("""
                SELECT x.course_code || '<' || r.reference FROM registration.siwes_course_entry x
                  JOIN finance.payment_reference r ON r.id IN (x.payment_reference_id, x.legacy_payment_id)
                 WHERE x.student_id = :s AND x.session = :ses ORDER BY x.course_code
                """).param("s", student).param("ses", session).query(String.class).list();
    }

    private boolean marked(String course) {
        return jdbc.sql("SELECT industrial_training FROM catalogue.course WHERE code = :c").param("c", course).query(Boolean.class).single();
    }

    private boolean declined(String course) {
        return jdbc.sql("SELECT siwes_declined_at IS NOT NULL FROM catalogue.course WHERE code = :c").param("c", course).query(Boolean.class).single();
    }

    private int deskRows(String programme) {
        return jdbc.sql("SELECT count(*) FROM registration.siwes_course WHERE programme_code = :p").param("p", programme).query(Integer.class).single();
    }

    /** the courses the desk names for the programme, whatever the curriculum */
    private List<String> deskCourses(String programme) {
        return jdbc.sql("SELECT course_code FROM registration.siwes_course WHERE programme_code = :p ORDER BY course_code").param("p", programme).query(String.class).list();
    }

    private int programmeRows(String programme, String session) {
        return jdbc.sql("SELECT count(*) FROM registration.siwes_programme WHERE programme_code = :p AND session = :s").param("p", programme).param("s", session)
                .query(Integer.class).single();
    }

    /** whether the payment stands: confirmed, not archived */
    private boolean payment(String reference) {
        return jdbc.sql("SELECT confirmed_at IS NOT NULL AND archived_at IS NULL FROM finance.payment_reference WHERE reference = :r").param("r", reference)
                .query(Boolean.class).single();
    }

    private static Map<String, Object> courseOf(Map<String, Object> answer, String code) {
        return ((List<Map<String, Object>>) answer.get("courses")).stream().filter(c -> code.equals(c.get("code"))).findFirst()
                .orElseThrow(() -> new AssertionError("the answer carries no course " + code + ": " + answer.get("courses")));
    }

    /**
     * What every test needs, made from nothing and put back: the test's own session (the University's current one), the one before it,
     * a department and programmes of its own, courses of its own prefix, students, the Bursary's fee and the school fees of the students
     * who submit.
     */
    private final class World implements AutoCloseable {
        final String before, session, px, yy, instrument, dept, beforeState, sessionState, previousCurrent;
        final int n;
        int next = 0;
        final Map<UUID, String> surnames = new HashMap<>();

        World(String tag) {
            int year = it.freeYear(5100, 5800, 1, 1);
            before = (year - 1) + "/" + year;
            session = year + "/" + (year + 1);
            yy = String.format("%02d", year % 100);
            instrument = "BUR/IT/SIWES812/" + tag;
            it.session(before, year - 1);
            it.session(session, year);
            px = it.freeCoursePrefix("Z");
            String prefix = px;
            n = it.freeDraw(1000, 8000, k -> {
                List<String> ids = new ArrayList<>();
                for (int i = 0; i < 30; i++) {
                    ids.add("ZZEND" + k + "S" + i);
                    ids.add("MOAU/" + prefix + "/" + yy + "/" + (k * 30 + i));
                }
                return ids;
            });
            String base = jdbc.sql("SELECT dept_code FROM ref.programme WHERE category = 'UNDER GRADUATE' AND dept_code IS NOT NULL AND NOT archived ORDER BY code LIMIT 1")
                    .query(String.class).single();
            // the department of the run's own: the SIWES courses the run makes are the only ones it holds
            dept = jdbc.sql("""
                    SELECT 'ZX' || lpad(k::text, 4, '0') FROM generate_series(1000, 9999) k
                     WHERE NOT EXISTS (SELECT 1 FROM ref.department d WHERE d.code = 'ZX' || lpad(k::text, 4, '0')) ORDER BY random() LIMIT 1
                    """).query(String.class).single();
            beforeState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", before).query(String.class).single();
            sessionState = jdbc.sql("SELECT state FROM policy.academic_session WHERE name = :n").param("n", session).query(String.class).single();
            previousCurrent = jdbc.sql("SELECT name FROM policy.academic_session WHERE state = 'CURRENT' ORDER BY starts_on DESC LIMIT 1").query(String.class).optional().orElse(null);
            it.db(() -> jdbc.sql("INSERT INTO ref.department (code, name, faculty_code) SELECT :m, 'SIWES END IT ' || :m, d.faculty_code FROM ref.department d WHERE d.code = :d")
                    .param("m", dept).param("d", base).update());
            // last: the session the student's SIWES fee is judged in is this one, until close()
            it.db(() -> {
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE name = :n").param("n", before).update();
                jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT', senate_minute = coalesce(senate_minute, 'SEN/IT/812') WHERE name = :n").param("n", session).update();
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
                        SELECT :c, 'B.Sc. SIWES END IT ' || :c, d.code, d.faculty_code, 'UNDER GRADUATE', 0, :fl, :yrs FROM ref.department d WHERE d.code = :d
                        """).param("c", c).param("fl", finalLevel).param("yrs", finalLevel / 100).param("d", dept).update();
                return c;
            });
        }

        /** a LIVE Core course of the run's department; a SIWES one is marked, under a title of its own that reads so */
        void course(String code, int units, int semester, int level, boolean siwes) {
            it.db(() -> jdbc.sql("""
                    INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state, industrial_training)
                    VALUES (:c, :t, :u, :s, :l, :d, 'Core', 'LIVE', :it) ON CONFLICT (code) DO NOTHING
                    """).param("c", code).param("t", (siwes ? "SIWES END IT " : "Invented course ") + code).param("u", units).param("s", semester).param("l", level)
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
            String surname = "ZZEND" + n + "S" + i;
            UUID id = it.student(surname, programme, null, "MOAU/" + px + "/" + yy + "/" + (n * 30 + i), level);
            it.db(() -> jdbc.sql("UPDATE people.student SET entry_session = :e WHERE id = :s").param("e", before).param("s", id).update());
            surnames.put(id, surname);
            return id;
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

        /** the student's SIWES fee drawn on the SIWES page and confirmed by the Bursary; the reference */
        String pay(UUID student) {
            String reference = draw(student);
            assertThat(confirm(reference)).isNotEqualTo("already confirmed");
            return reference;
        }

        /** the student's SIWES fee drawn and left unpaid; the reference */
        String draw(UUID student) {
            ResponseEntity<Map> drawn = it.call(token(student), HttpMethod.POST, "/api/v1/me/siwes/reference", Map.of());
            assertThat(status(drawn)).as(String.valueOf(drawn.getBody())).isEqualTo(200);
            return String.valueOf(drawn.getBody().get("reference"));
        }

        Map<String, Object> page(UUID student) {
            ResponseEntity<Map> r = it.get(token(student), "/api/v1/me/siwes");
            assertThat(status(r)).as(String.valueOf(r.getBody())).isEqualTo(200);
            return r.getBody();
        }

        ResponseEntity<Map> put(UUID student, int semester, UUID... offerings) {
            return it.call(token(student), HttpMethod.PUT, "/api/v1/me/registration", Map.of("session", session, "semester", semester, "offerings", List.of(offerings)));
        }

        ResponseEntity<Map> submit(UUID student, int semester) {
            return it.call(token(student), HttpMethod.POST, "/api/v1/me/registration/submit", Map.of("session", session, "semester", semester));
        }

        /** the school fees of the session stated for the programme and level and paid by the student, and a clearance scheme in force
         *  where none is: the registration the student submits is cleared */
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
                return jdbc.sql("SELECT finance.confirm_payment(:r, 'BANK_BRANCH', 'teller for the SIWES end test')").param("r", ref).query(String.class).single();
            });
        }

        void autoApproval() {
            ResponseEntity<Map> r = it.call(ItSupport.token("academic"), HttpMethod.PUT, "/api/v1/registration/approval/rules", Map.of("session", session, "mode", "AUTO_APPROVAL",
                    "allowStudentReset", true, "cardOnApproval", true, "reason", "Integration test: automatic approval"));
            assertThat(status(r)).as(String.valueOf(r.getBody())).isEqualTo(200);
        }

        /** both semesters of the session open on the calendar */
        void openSemesters() {
            it.db(() -> jdbc.sql("""
                    INSERT INTO policy.semester (id, session, number, state) VALUES (gen_random_uuid(), :s, 1, 'OPEN'), (gen_random_uuid(), :s, 2, 'OPEN')
                    ON CONFLICT (session, number) DO UPDATE SET state = 'OPEN', registration_closes = NULL, late_registration_closes = NULL
                    """).param("s", session).update());
        }

        /** a SIWES course the student held before the rule, as the old portal's loaders place one (the override): a registration of the
         *  semester submitted with the course on it, nothing paid */
        void held(UUID student, UUID offering, int semester, int level, int units) {
            UUID reg = UUID.randomUUID();
            it.db(() -> {
                jdbc.sql("SELECT set_config('moaum.siwes_override', 'on', true)").query().listOfRows();
                jdbc.sql("INSERT INTO registration.course_registration (id, student_id, session, semester, level, status) VALUES (:r, :s, :ses, :m, :l, 'DRAFT')")
                        .param("r", reg).param("s", student).param("ses", session).param("m", semester).param("l", level).update();
                jdbc.sql("INSERT INTO registration.entry (registration_id, offering_id, units, status) VALUES (:r, :o, :u, 'REGISTERED')")
                        .param("r", reg).param("o", offering).param("u", units).update();
                return jdbc.sql("UPDATE registration.course_registration SET status = 'SUBMITTED', submitted_at = now() WHERE id = :r").param("r", reg).update();
            });
        }

        /** the programme on the SIWES desk, as the Academic Office adds it */
        void add(String programme) {
            ResponseEntity<Map> added = it.call(ItSupport.token("academic"), HttpMethod.POST, ADMIN + "/programmes", Map.of("session", session, "programmeCode", programme));
            assertThat(status(added)).as(String.valueOf(added.getBody())).isEqualTo(200);
        }

        /** the programme's SIWES course, set on the desk for every curriculum */
        void setCourse(String programme, String course) {
            ResponseEntity<Map> set = it.call(ItSupport.token("academic"), HttpMethod.PUT, ADMIN + "/courses", Map.of("programmeCode", programme, "courseCode", course));
            assertThat(status(set)).as(String.valueOf(set.getBody())).isEqualTo(200);
        }

        /** the session's period open, both windows dated */
        void openPeriod() {
            ResponseEntity<Map> opened = it.call(ItSupport.token("academic"), HttpMethod.PUT, ADMIN + "/period", Map.of("session", session, "state", "OPEN",
                    "registrationOpens", LocalDate.now().minusDays(1).toString(), "registrationCloses", LocalDate.now().plusDays(10).toString(),
                    "trainingStarts", LocalDate.now().plusDays(30).toString(), "trainingEnds", LocalDate.now().plusDays(210).toString(), "durationMonths", 6));
            assertThat(status(opened)).as(String.valueOf(opened.getBody())).isEqualTo(200);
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

    // ── the owner's case: Radiography leaves SIWES, its payers and registered students keep what they have, the new ones are not charged ──

    @Test
    void aProgrammeLeavesSiwesWithItsCourseWhatStandsIsKeptAndNewStudentsRegisterTheCourseFree() {
        try (World w = new World("radiography")) {
            String P = w.programme(500);
            String siwes = w.px + " 416", required = w.px + " 411";
            w.course(siwes, 4, 2, 400, true);
            w.course(required, 11, 2, 400, false);   // with the 4 units of the SIWES course, the 15 the curriculum asks of a semester
            w.offer(siwes, P, 400);
            w.offer(required, P, 400);
            UUID siwesOff = w.offering(siwes, 2), requiredOff = w.offering(required, 2);
            // F paid and registered the course on Course Registration, before the programme joined the desk (the entry stands on the payment);
            // A paid and registered it on the SIWES page, the programme being bound; B paid and registered nothing; C drew the fee and never
            // paid; E holds the course unpaid (the old portal's loader); D comes after the act
            UUID F = w.student(P, 400), A = w.student(P, 400), B = w.student(P, 400), C = w.student(P, 400), E = w.student(P, 400), D = w.student(P, 400);
            w.publishFee();
            w.openSemesters();
            w.autoApproval();
            for (UUID s : List.of(F, A, D)) w.cleared(s, P, 400);
            String academic = ItSupport.token("academic"), bursar = ItSupport.token("bursar");

            String refF = w.pay(F);
            ResponseEntity<Map> byForm = w.put(F, 2, requiredOff, siwesOff);
            assertThat(status(byForm)).as(String.valueOf(byForm.getBody())).isEqualTo(200);
            ResponseEntity<Map> submittedF = w.submit(F, 2);
            assertThat(status(submittedF)).as(String.valueOf(submittedF.getBody())).isEqualTo(200);
            w.held(E, siwesOff, 2, 400, 4);
            // the Academic Office adds the programme, sets its course and opens the period: its Second Semester is the SIWES semester
            w.add(P);
            w.setCourse(P, siwes);
            w.openPeriod();
            String refA = w.pay(A), refB = w.pay(B), refC = w.draw(C);
            ResponseEntity<Map> byPage = it.call(w.token(A), HttpMethod.POST, "/api/v1/me/siwes/register", Map.of());
            assertThat(status(byPage)).as(String.valueOf(byPage.getBody())).isEqualTo(200);
            assertThat(standing(F, w.session)).containsExactlyInAnyOrder(required + ":APPROVED", siwes + ":APPROVED");
            assertThat(linked(F, w.session)).containsExactly(siwes + "<" + refF);
            assertThat(standing(A, w.session)).containsExactly(siwes + ":APPROVED");
            assertThat(linked(A, w.session)).as("registered on the SIWES page, A stands on the SIWES registration").isEmpty();
            assertThat(jdbc.sql("SELECT count(*) FROM registration.siwes_registration WHERE student_id = :s").param("s", A).query(Integer.class).single()).isEqualTo(1);
            assertThat(standing(E, w.session)).containsExactly(siwes + ":REGISTERED");
            assertThat(linked(E, w.session)).isEmpty();
            // the Bursary asks E for the fee while the programme is in SIWES
            ResponseEntity<Map> asked = it.get(bursar, ADMIN + "/unpaid-entries?session=" + w.session + "&programme=" + P + "&size=500");
            assertThat(rowsOf(asked)).singleElement().satisfies(r -> assertThat(r).containsEntry("courseCode", siwes));
            int linksBefore = jdbc.sql("SELECT count(*) FROM registration.siwes_course_entry WHERE student_id IN (:f, :a, :b, :e)").param("f", F).param("a", A).param("b", B).param("e", E)
                    .query(Integer.class).single();
            assertThat(linksBefore).isEqualTo(1);

            // the plain doors refuse: students stand
            ResponseEntity<Map> removed = it.call(academic, HttpMethod.DELETE, ADMIN + "/programmes?session=" + w.session + "&programmeCode=" + P, null);
            assertThat(status(removed)).as(String.valueOf(removed.getBody())).isEqualTo(422);
            assertThat(code(removed)).isEqualTo("SIWES_PROGRAMME_IN_USE");
            ResponseEntity<Map> unmarked = it.call(academic, HttpMethod.PUT, ADMIN + "/siwes-courses", Map.of("courseCode", siwes, "siwes", false));
            assertThat(status(unmarked)).as(String.valueOf(unmarked.getBody())).isEqualTo(422);
            assertThat(code(unmarked)).isEqualTo("SIWES_COURSE_IN_USE");

            // the preview: what the act would end and who stands; nothing is written, and no reason is asked
            ResponseEntity<Map> preview = end(academic, ask(P, null, null, null, null));
            assertThat(status(preview)).as(String.valueOf(preview.getBody())).isEqualTo(200);
            Map<String, Object> seen = preview.getBody();
            assertThat(seen).containsEntry("programme", P).containsEntry("apply", false).containsEntry("applied", false).containsEntry("nothing", false);
            assertThat(String.valueOf(seen.get("name"))).contains("SIWES END IT");
            assertThat((List<String>) seen.get("sessions")).containsExactly(w.session);
            assertThat((List<Object>) seen.get("refusals")).isEmpty();
            assertThat((List<Map<String, Object>>) seen.get("courses")).singleElement().satisfies(c -> {
                assertThat(c).containsEntry("code", siwes).containsEntry("units", 4).containsEntry("marked", true).containsEntry("atDesk", true);
                assertThat((List<Object>) c.get("sharedWith")).isEmpty();
                assertThat(c.get("refusal")).isNull();
            });
            // F, A and B paid; F's entry stands on the fee, A's registration is the SIWES page's; E holds the course unpaid; C owes a reference
            assertThat((Map<String, Object>) seen.get("facts")).containsEntry("paidOrRegistered", 3).containsEntry("standingOnTheFee", 1)
                    .containsEntry("siwesPageRegistrations", 1).containsEntry("heldUnpaid", 1).containsEntry("openReferences", 1);
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
            assertThat(deskRows(P)).isEqualTo(1);
            assertThat(programmeRows(P, w.session)).isEqualTo(1);

            // applied: the programme is off the desk, the course is no SIWES course, remembered as taken off
            Map<String, Object> done = applied(P, "Radiography registers its clinical posting free (the owner, 8 December 2026)");
            assertThat(done).containsEntry("apply", true).containsEntry("applied", true).containsEntry("nothing", false);
            assertThat((List<String>) done.get("sessions")).containsExactly(w.session);
            assertThat((List<Map<String, Object>>) done.get("courses")).singleElement().satisfies(c -> assertThat(c).containsEntry("code", siwes));
            assertThat(marked(siwes)).isFalse();
            assertThat(declined(siwes)).isTrue();
            assertThat(jdbc.sql("SELECT siwes_declined_why FROM catalogue.course WHERE code = :c").param("c", siwes).query(String.class).single())
                    .isEqualTo("Radiography registers its clinical posting free (the owner, 8 December 2026)");
            assertThat(deskRows(P)).isZero();
            assertThat(programmeRows(P, w.session)).isZero();
            assertThat(jdbc.sql("SELECT count(*) FROM audit.entries WHERE reason LIKE :r").param("r", "SIWES ended for " + P + ": Radiography registers%").query(Integer.class).single())
                    .as("the audit trail keeps the reason").isPositive();

            // what stands is kept: F's payment, registration and link; A's payment and SIWES registration; B's payment
            assertThat(payment(refF)).isTrue();
            assertThat(payment(refA)).isTrue();
            assertThat(payment(refB)).isTrue();
            assertThat(standing(F, w.session)).containsExactlyInAnyOrder(required + ":APPROVED", siwes + ":APPROVED");
            assertThat(linked(F, w.session)).containsExactly(siwes + "<" + refF);
            assertThat(standing(A, w.session)).containsExactly(siwes + ":APPROVED");
            assertThat(jdbc.sql("SELECT count(*) FROM registration.siwes_registration WHERE student_id = :s").param("s", A).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("SELECT count(*) FROM registration.siwes_course_entry WHERE student_id IN (:f, :a, :b, :e)").param("f", F).param("a", A).param("b", B).param("e", E)
                    .query(Integer.class).single()).isEqualTo(linksBefore);
            // the refund desk still gives no payment back under a registration that stands on it, whichever way it was made
            String maker = TestTokens.token(UUID.randomUUID(), List.of("bursar"));
            for (Map.Entry<UUID, String> paid : List.of(Map.entry(F, refF), Map.entry(A, refA))) {
                ResponseEntity<Map> underRegistration = it.call(maker, HttpMethod.POST, "/api/v1/finance/refunds", Map.of("student", paid.getKey(),
                        "payer", w.surnames.get(paid.getKey()) + ", Invented", "reason", "SiwesEndProgrammeIT: the SIWES fee given back", "amount", 4000, "source", paid.getValue()));
                assertThat(status(underRegistration)).as(String.valueOf(underRegistration.getBody())).isEqualTo(422);
                assertThat(code(underRegistration)).isEqualTo("REFUND_SIWES_REGISTERED");
            }
            // B registered nothing: the payment is B's, and the Bursary may give it back on request
            ResponseEntity<Map> raised = it.call(maker, HttpMethod.POST, "/api/v1/finance/refunds", Map.of("student", B, "payer", w.surnames.get(B) + ", Invented",
                    "reason", "SiwesEndProgrammeIT: the SIWES fee given back", "amount", 4000, "source", refB));
            assertThat(status(raised)).as(String.valueOf(raised.getBody())).isEqualTo(200);
            // C's reference stays as it was, unpaid
            assertThat(payment(refC)).isFalse();

            // E, held on the course unpaid, is no longer asked; the registration stands
            assertThat(rowsOf(it.get(bursar, ADMIN + "/unpaid-entries?session=" + w.session + "&programme=" + P + "&size=500"))).isEmpty();
            assertThat(standing(E, w.session)).containsExactly(siwes + ":REGISTERED");

            // a new student registers the course free with the required course: no fee, no reference, no link, and the page asks nothing
            Map<String, Object> page = w.page(D);
            assertThat(page).containsEntry("canPay", false).containsEntry("bound", false);
            ResponseEntity<Map> free = w.put(D, 2, requiredOff, siwesOff);
            assertThat(status(free)).as(String.valueOf(free.getBody())).isEqualTo(200);
            ResponseEntity<Map> approved = w.submit(D, 2);
            assertThat(status(approved)).as(String.valueOf(approved.getBody())).isEqualTo(200);
            assertThat(approved.getBody().get("result")).isEqualTo("approved");
            assertThat(standing(D, w.session)).containsExactlyInAnyOrder(required + ":APPROVED", siwes + ":APPROVED");
            assertThat(linked(D, w.session)).isEmpty();
            assertThat(jdbc.sql("SELECT count(*) FROM finance.payment_reference WHERE student_id = :s AND purpose LIKE 'SIWES%'").param("s", D).query(Integer.class).single()).isZero();
            ResponseEntity<Map> reference = it.call(w.token(D), HttpMethod.POST, "/api/v1/me/siwes/reference", Map.of());
            assertThat(status(reference)).as("nothing to pay for").isEqualTo(422);

            // the same call again changes nothing
            Map<String, Object> again = applied(P, "Radiography registers its clinical posting free (the owner, 8 December 2026)");
            assertThat(again).containsEntry("applied", false).containsEntry("nothing", true);
            assertThat((List<Object>) again.get("courses")).isEmpty();
            assertThat((List<Object>) again.get("sessions")).isEmpty();
            ResponseEntity<Map> previewAgain = end(academic, ask(P, null, false, null, null));
            assertThat(status(previewAgain)).isEqualTo(200);
            assertThat(previewAgain.getBody()).containsEntry("applied", false).containsEntry("nothing", true);
        }
    }

    // ── the refusals ──

    @Test
    void theActRefusesAnOfficeThatDoesNotSetTheDeskAReasonUnderTenCharactersAnUnknownProgrammeAndACourseTheProgrammeDoesNotTake() {
        try (World w = new World("refusals")) {
            String P = w.programme(500);
            String siwes = w.px + " 416", other = w.px + " 417";
            w.course(siwes, 4, 2, 400, true);
            w.course(other, 3, 2, 400, true);
            w.offer(siwes, P, 400);
            w.offer(other, w.programme(500), 400);
            w.add(P);
            w.setCourse(P, siwes);
            UUID S = w.student(P, 400);
            String academic = ItSupport.token("academic");
            Map<String, Object> request = ask(P, "Radiography registers free", true, null, null);

            // the offices that do not set the desk, a student, and an office the database refuses in a person who holds the Academic Office
            for (String office : List.of("hod", "bursar", "lecturer", "dean", "audit")) {
                ResponseEntity<Map> refused = end(ItSupport.token(office), request);
                assertThat(status(refused)).as(office).isEqualTo(403);
            }
            ResponseEntity<Map> byStudent = end(w.token(S), request);
            assertThat(status(byStudent)).isEqualTo(403);
            assertThat(status(end(ItSupport.token("hod"), ask(P, null, null, null, null)))).as("the preview too").isEqualTo(403);
            String holder = TestTokens.token(UUID.randomUUID(), List.of("academic", "hod"));
            for (boolean apply : List.of(false, true)) {
                ResponseEntity<Map> asHead = it.callWith(holder, HttpMethod.POST, END, ask(P, "Radiography registers free", apply, null, null), Map.of("X-Active-Office", "hod"));
                assertThat(status(asHead)).as(String.valueOf(asHead.getBody())).isEqualTo(422);
                assertThat(code(asHead)).isEqualTo("SIWES_OFFICE");
            }
            // the Registry sets the desk too
            ResponseEntity<Map> byRegistrar = end(ItSupport.token("registrar"), ask(P, null, null, null, null));
            assertThat(status(byRegistrar)).as(String.valueOf(byRegistrar.getBody())).isEqualTo(200);

            // no programme named
            assertThat(status(end(academic, ask("", "Radiography registers free", true, null, null)))).isEqualTo(400);
            ResponseEntity<Map> none = it.call(academic, HttpMethod.POST, END, Map.of("reason", "Radiography registers free"));
            assertThat(status(none)).isEqualTo(400);
            // a course code longer than the catalogue allows is not accepted as entered
            assertThat(status(end(academic, ask(P, "Radiography registers free", false, List.of("Z".repeat(21)), null)))).isEqualTo(400);
            // a programme there is none of, the preview too
            for (boolean apply : List.of(false, true)) {
                ResponseEntity<Map> unknown = end(academic, ask("ZZZ99999", "Radiography registers free", apply, null, null));
                assertThat(status(unknown)).as(String.valueOf(unknown.getBody())).isEqualTo(422);
                assertThat(code(unknown)).isEqualTo("SIWES_PROGRAMME_UNKNOWN");
            }
            // a reason under ten characters, or none, is refused when the act is applied — never asked of the preview
            for (String reason : new String[] {null, "", "   ", "nine char", "  short   "}) {
                ResponseEntity<Map> unsaid = end(academic, ask(P, reason, true, null, null));
                assertThat(status(unsaid)).as("reason '" + reason + "': " + unsaid.getBody()).isEqualTo(422);
                assertThat(code(unsaid)).isEqualTo("SIWES_END_REASON");
                assertThat(status(end(academic, ask(P, reason, false, null, null)))).as("the preview of reason '" + reason + "'").isEqualTo(200);
            }
            // a course the programme does not take (another programme's, an unknown code), the preview too
            for (String named : List.of(other, "ZZZ 999")) {
                for (boolean apply : List.of(false, true)) {
                    ResponseEntity<Map> notOurs = end(academic, ask(P, "Radiography registers free", apply, List.of(named), null));
                    assertThat(status(notOurs)).as(named + ": " + notOurs.getBody()).isEqualTo(422);
                    assertThat(code(notOurs)).isEqualTo("SIWES_END_COURSE_NOT_OF_PROGRAMME");
                }
            }
            // an empty list names no course: the programme leaves, the course stays marked (here the preview only says so)
            ResponseEntity<Map> noCourses = end(academic, ask(P, null, false, List.of(), null));
            assertThat(status(noCourses)).as(String.valueOf(noCourses.getBody())).isEqualTo(200);
            assertThat((List<Object>) noCourses.getBody().get("courses")).isEmpty();
            // the course is named, in the case it is written in
            ResponseEntity<Map> named = end(academic, ask(P, null, false, List.of(" " + siwes.toLowerCase() + " "), null));
            assertThat(status(named)).as(String.valueOf(named.getBody())).isEqualTo(200);
            assertThat((List<Map<String, Object>>) named.getBody().get("courses")).singleElement().satisfies(c -> assertThat(c).containsEntry("code", siwes));

            // nothing of all that was written
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
            assertThat(deskRows(P)).isEqualTo(1);
            assertThat(programmeRows(P, w.session)).isEqualTo(1);
        }
    }

    // ── a course that alone makes an attachment semester stays while students are registered in it ──

    @Test
    void aSiwesCourseThatAloneMakesAnAttachmentSemesterStaysWhileAStudentIsRegisteredInItAndNothingIsWritten() {
        try (World w = new World("attachment")) {
            String P = w.programme(500);
            String siwes = w.px + " 402";
            w.course(siwes, 6, 2, 400, true);
            w.offer(siwes, P, 400);
            w.offering(siwes, 2);
            UUID A = w.student(P, 400);
            w.publishFee();
            w.cleared(A, P, 400);
            w.add(P);
            w.openPeriod();
            String academic = ItSupport.token("academic");

            // bound and registered on the SIWES page, as V802 makes the student
            w.pay(A);
            ResponseEntity<Map> registered = it.call(w.token(A), HttpMethod.POST, "/api/v1/me/siwes/register", Map.of());
            assertThat(status(registered)).as(String.valueOf(registered.getBody())).isEqualTo(200);
            assertThat(standing(A, w.session)).containsExactly(siwes + ":APPROVED");

            // the preview says it, in the answer
            ResponseEntity<Map> preview = end(academic, ask(P, null, null, null, null));
            assertThat(status(preview)).as(String.valueOf(preview.getBody())).isEqualTo(200);
            assertThat((List<Map<String, Object>>) preview.getBody().get("refusals")).singleElement().satisfies(r -> {
                assertThat(r).containsEntry("code", "SIWES_COURSE_IN_USE").containsEntry("course", siwes);
                assertThat(String.valueOf(r.get("message"))).contains(siwes);
            });
            assertThat(courseOf(preview.getBody(), siwes)).containsEntry("refusal", "SIWES_COURSE_IN_USE").containsEntry("marked", true);
            assertThat((Map<String, Object>) preview.getBody().get("facts")).containsEntry("paidOrRegistered", 1).containsEntry("siwesPageRegistrations", 1);

            // applied, it is an error with the code, and nothing is written
            ResponseEntity<Map> refused = end(academic, ask(P, "Radiography registers free", true, null, null));
            assertThat(status(refused)).as(String.valueOf(refused.getBody())).isEqualTo(422);
            assertThat(code(refused)).isEqualTo("SIWES_COURSE_IN_USE");
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
            assertThat(deskRows(P)).isEqualTo(1);
            assertThat(programmeRows(P, w.session)).isEqualTo(1);
            assertThat(standing(A, w.session)).containsExactly(siwes + ":APPROVED");
        }
    }

    // ── a course another programme also carries (in its structure at any level, or as its SIWES course on the desk) ──

    @Test
    void aCourseAnotherProgrammeOnTheDeskAlsoCarriesIsRefusedUnlessTheOfficerSaysItMayStopBeingChargedForThatProgrammeToo() {
        try (World w = new World("shared")) {
            String P = w.programme(500), Q = w.programme(500);
            String siwes = w.px + " 416", own = w.px + " 417";
            w.course(siwes, 4, 2, 400, true);
            w.course(own, 4, 2, 400, true);
            for (String p : List.of(P, Q)) w.offer(siwes, p, 400);
            w.offer(own, P, 400);
            for (String p : List.of(P, Q)) {
                w.add(p);
                w.setCourse(p, siwes);
            }
            w.openPeriod();
            String academic = ItSupport.token("academic");

            // the preview names the other programme and refuses, in the answer
            ResponseEntity<Map> preview = end(academic, ask(P, null, null, null, null));
            assertThat(status(preview)).as(String.valueOf(preview.getBody())).isEqualTo(200);
            assertThat((List<Map<String, Object>>) preview.getBody().get("refusals")).singleElement().satisfies(r -> {
                assertThat(r).containsEntry("code", "SIWES_COURSE_SHARED").containsEntry("course", siwes);
                assertThat(String.valueOf(r.get("message"))).contains(Q);
            });
            assertThat(courseOf(preview.getBody(), siwes)).containsEntry("refusal", "SIWES_COURSE_SHARED");
            assertThat((List<String>) courseOf(preview.getBody(), siwes).get("sharedWith")).containsExactly(Q);
            // with the officer's word, the preview carries no refusal
            ResponseEntity<Map> allowed = end(academic, ask(P, null, false, null, true));
            assertThat(status(allowed)).as(String.valueOf(allowed.getBody())).isEqualTo(200);
            assertThat((List<Object>) allowed.getBody().get("refusals")).isEmpty();
            assertThat(courseOf(allowed.getBody(), siwes).get("refusal")).isNull();

            // applied, without it: an error with the code, nothing written
            ResponseEntity<Map> refused = end(academic, ask(P, "Radiography registers free", true, null, null));
            assertThat(status(refused)).as(String.valueOf(refused.getBody())).isEqualTo(422);
            assertThat(code(refused)).isEqualTo("SIWES_COURSE_SHARED");
            assertThat(marked(siwes)).isTrue();
            assertThat(deskRows(P) + deskRows(Q)).isEqualTo(2);
            assertThat(programmeRows(P, w.session) + programmeRows(Q, w.session)).isEqualTo(2);
            // naming the other course alone leaves the shared one out: nothing is refused, and what P takes of it is what it takes
            ResponseEntity<Map> leftOut = end(academic, ask(P, "Radiography registers free", false, List.of(own), null));
            assertThat(status(leftOut)).as(String.valueOf(leftOut.getBody())).isEqualTo(200);
            assertThat((List<Object>) leftOut.getBody().get("refusals")).isEmpty();

            // applied with the officer's word: P leaves, the shared course is taken off for Q too, and Q, left with no SIWES course, leaves
            ResponseEntity<Map> done = end(academic, ask(P, "Radiography registers free", true, null, true));
            assertThat(status(done)).as(String.valueOf(done.getBody())).isEqualTo(200);
            assertThat(done.getBody()).containsEntry("applied", true);
            assertThat(marked(siwes)).isFalse();
            assertThat(declined(siwes)).isTrue();
            assertThat(deskRows(P) + deskRows(Q)).isZero();
            assertThat(programmeRows(P, w.session) + programmeRows(Q, w.session)).isZero();
        }
    }

    // ── a course carried by programmes that are on no desk and in no session is shared all the same ──

    @Test
    void aCourseCarriedOnlyByProgrammesOnNoDeskAndInNoSessionIsStillSharedAndRefusedUnlessTheOfficerSaysItMayStopBeingChargedForThemToo() {
        try (World w = new World("offdesk")) {
            String P = w.programme(500), Q = w.programme(500), R = w.programme(500);
            String siwes = w.px + " 416";
            w.course(siwes, 4, 2, 400, true);
            w.offer(siwes, P, 400);
            w.offer(siwes, Q, 400);   // Q carries the course in its structure and is on no desk
            w.offer(siwes, R, 200);   // R carries it below the levels SIWES is taken at, and is on no desk either
            w.add(P);
            w.setCourse(P, siwes);
            w.openPeriod();
            String academic = ItSupport.token("academic");
            for (String p : List.of(Q, R)) {
                assertThat(programmeRows(p, w.session)).as(p + " is in no session").isZero();
                assertThat(deskRows(p)).as(p + " has no SIWES course on the desk").isZero();
            }

            // the preview names both and refuses, in the answer
            ResponseEntity<Map> preview = end(academic, ask(P, null, null, null, null));
            assertThat(status(preview)).as(String.valueOf(preview.getBody())).isEqualTo(200);
            assertThat((List<Map<String, Object>>) preview.getBody().get("refusals")).singleElement().satisfies(r -> {
                assertThat(r).containsEntry("code", "SIWES_COURSE_SHARED").containsEntry("course", siwes);
                assertThat(String.valueOf(r.get("message"))).contains(Q).contains(R);
            });
            assertThat(courseOf(preview.getBody(), siwes)).containsEntry("refusal", "SIWES_COURSE_SHARED");
            assertThat((List<String>) courseOf(preview.getBody(), siwes).get("sharedWith")).containsExactlyInAnyOrder(Q, R);

            // applied without the officer's word: an error with the code, nothing written
            ResponseEntity<Map> refused = end(academic, ask(P, "Radiography registers free", true, null, null));
            assertThat(status(refused)).as(String.valueOf(refused.getBody())).isEqualTo(422);
            assertThat(code(refused)).isEqualTo("SIWES_COURSE_SHARED");
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
            assertThat(deskRows(P)).isEqualTo(1);
            assertThat(programmeRows(P, w.session)).isEqualTo(1);

            // with it, the preview carries no refusal and the act applies: P leaves, the course is taken off for Q and R too, which were never on the desk
            ResponseEntity<Map> allowed = end(academic, ask(P, null, false, null, true));
            assertThat(status(allowed)).as(String.valueOf(allowed.getBody())).isEqualTo(200);
            assertThat((List<Object>) allowed.getBody().get("refusals")).isEmpty();
            ResponseEntity<Map> done = end(academic, ask(P, "Radiography registers free", true, null, true));
            assertThat(status(done)).as(String.valueOf(done.getBody())).isEqualTo(200);
            assertThat(done.getBody()).containsEntry("applied", true);
            assertThat(marked(siwes)).isFalse();
            assertThat(declined(siwes)).isTrue();
            assertThat(deskRows(P) + deskRows(Q) + deskRows(R)).isZero();
            assertThat(programmeRows(P, w.session) + programmeRows(Q, w.session) + programmeRows(R, w.session)).isZero();
        }
    }

    // ── a shared course that is another programme's SIWES course, while that programme keeps another one and its students have paid ──

    @Test
    void aSharedCourseThatIsAnotherProgrammesSiwesCourseWhileItKeepsAnotherAndAStudentOfItHasPaidIsRefusedEvenWithTheOfficersWordUntilItsCourseIsSetToTheOther() {
        try (World w = new World("sharedinuse")) {
            String P = w.programme(500), X = w.programme(500);
            String siwes = w.px + " 416", other = w.px + " 417";
            w.course(siwes, 4, 2, 400, true);
            w.course(other, 4, 2, 400, true);
            for (String p : List.of(P, X)) w.offer(siwes, p, 400);
            w.offer(other, X, 400);   // X keeps a second SIWES course
            for (String p : List.of(P, X)) {
                w.add(p);
                w.setCourse(p, siwes);
            }
            w.openPeriod();
            UUID S = w.student(X, 400);
            w.publishFee();
            String ref = w.pay(S);   // a student of X, not of P, has paid
            String academic = ItSupport.token("academic");

            // the preview, with the officer's word: the refusal names X and the courses of X the act would have cleared; the course's row is refused with it
            ResponseEntity<Map> preview = end(academic, ask(P, null, false, null, true));
            assertThat(status(preview)).as(String.valueOf(preview.getBody())).isEqualTo(200);
            List<Map<String, Object>> refusals = (List<Map<String, Object>>) preview.getBody().get("refusals");
            assertThat(refusals).hasSize(1);
            assertThat(refusals.get(0)).containsEntry("code", "SIWES_COURSE_SHARED_IN_USE").containsEntry("course", siwes).containsEntry("programme", X);
            assertThat((List<String>) refusals.get(0).get("courses")).contains(siwes);
            assertThat(String.valueOf(refusals.get(0).get("message"))).contains(X);
            assertThat(courseOf(preview.getBody(), siwes)).containsEntry("refusal", "SIWES_COURSE_SHARED_IN_USE");
            // X's payer is not P's student
            assertThat((Map<String, Object>) preview.getBody().get("facts")).containsEntry("paidOrRegistered", 0).containsEntry("standingOnTheFee", 0);
            // without the word, X is only a programme the course is shared with
            ResponseEntity<Map> unsaid = end(academic, ask(P, null, false, null, null));
            assertThat(status(unsaid)).as(String.valueOf(unsaid.getBody())).isEqualTo(200);
            assertThat(courseOf(unsaid.getBody(), siwes)).containsEntry("refusal", "SIWES_COURSE_SHARED");
            assertThat((List<String>) courseOf(unsaid.getBody(), siwes).get("sharedWith")).containsExactly(X);

            // applied with the officer's word: an error with the code, and nothing is written
            ResponseEntity<Map> refused = end(academic, ask(P, "Radiography registers free", true, null, true));
            assertThat(status(refused)).as(String.valueOf(refused.getBody())).isEqualTo(422);
            assertThat(code(refused)).isEqualTo("SIWES_COURSE_SHARED_IN_USE");
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
            assertThat(deskCourses(P)).containsExactly(siwes);
            assertThat(deskCourses(X)).containsExactly(siwes);
            assertThat(programmeRows(P, w.session) + programmeRows(X, w.session)).isEqualTo(2);
            assertThat(payment(ref)).isTrue();

            // X's SIWES course is set to its other course: the act applies, X stays on the desk with it, and the payment of X's student stands
            w.setCourse(X, other);
            ResponseEntity<Map> clear = end(academic, ask(P, null, false, null, true));
            assertThat(status(clear)).as(String.valueOf(clear.getBody())).isEqualTo(200);
            assertThat((List<Object>) clear.getBody().get("refusals")).isEmpty();
            ResponseEntity<Map> done = end(academic, ask(P, "Radiography registers free", true, null, true));
            assertThat(status(done)).as(String.valueOf(done.getBody())).isEqualTo(200);
            assertThat(done.getBody()).containsEntry("applied", true);
            assertThat(marked(siwes)).isFalse();
            assertThat(declined(siwes)).isTrue();
            assertThat(marked(other)).isTrue();
            assertThat(declined(other)).isFalse();
            assertThat(deskRows(P)).isZero();
            assertThat(deskCourses(X)).containsExactly(other);
            assertThat(programmeRows(P, w.session)).isZero();
            assertThat(programmeRows(X, w.session)).isEqualTo(1);
            assertThat(payment(ref)).isTrue();
        }
    }

    // ── a course taken off stays off ──

    @Test
    void aCourseTakenOffStaysOffWhateverItsTitleSaysUntilItIsAddedToTheSiwesCoursesAgain() {
        try (World w = new World("declined")) {
            String P = w.programme(500);
            String siwes = w.px + " 416";
            w.course(siwes, 4, 2, 400, true);
            w.offer(siwes, P, 400);
            w.add(P);
            w.setCourse(P, siwes);
            String academic = ItSupport.token("academic");
            String title = "SIWES END IT " + siwes;

            // nobody has paid or registered: the same act, the same answer
            Map<String, Object> done = applied(P, "Radiography registers free");
            assertThat(done).containsEntry("applied", true);
            assertThat(marked(siwes)).isFalse();
            assertThat(declined(siwes)).isTrue();
            // retitled away from SIWES and back, it is not marked again (V776 marked it again)
            it.db(() -> jdbc.sql("UPDATE catalogue.course SET title = 'Clinical posting' WHERE code = :c").param("c", siwes).update());
            it.db(() -> jdbc.sql("UPDATE catalogue.course SET title = :t WHERE code = :c").param("t", title).param("c", siwes).update());
            assertThat(marked(siwes)).as("retitled").isFalse();
            assertThat(declined(siwes)).isTrue();
            // added to the SIWES courses again, the take-off is forgotten
            ResponseEntity<Map> back = it.call(academic, HttpMethod.PUT, ADMIN + "/siwes-courses", Map.of("courseCode", siwes, "siwes", true));
            assertThat(status(back)).as(String.valueOf(back.getBody())).isEqualTo(200);
            assertThat(marked(siwes)).isTrue();
            assertThat(declined(siwes)).isFalse();
        }
    }
}
