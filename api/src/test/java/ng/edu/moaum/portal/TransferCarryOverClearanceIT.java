package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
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
 * V789 — former-department carry-overs cleared after a transfer for academic underperformance with a level step-down, through the API.
 * Two programmes of the test's own in two departments (A and B) and three courses: XA1 (A's, taken by programme A at 200 Level), XA5 (A's,
 * taken by no programme) and XB1 (B's, taken by both programmes at 200 Level). Each student is on programme A at 300 Level with a failure
 * of the courses named on a sheet published in a past session of their own.
 *
 * <ul>
 *   <li>A swap for academic underperformance from 300 to 200 Level with the ground clears XA1 and XA5 at once and keeps XB1 (the new
 *       programme's own); the student no longer owes them (results, carry-over picker, history, their own clearance, the draft, the
 *       carry-over report, the staff's full record), while every result and the CGPA stay as they were (owner tests 1, 2, 4).</li>
 *   <li>The same level clears nothing (NO_STEP_DOWN); the Director of ICT cannot record a ground (403 TCL_OFFICE, no swap made); a ground
 *       on a correction, a blank reference and an unknown ground are refused before anything is written (owner test 3).</li>
 *   <li>The IDT's final approval steps the level down on the transfer (recommended_level), never on the level desk: no level decision,
 *       no registration or enrolment relabelled; the clearance applies; a level not below the student's is refused and nothing moves.</li>
 *   <li>The desk is scoped (HOD of the former department sees it, another HOD neither sees it nor opens it) and its CSV is Appendix B's,
 *       logged.</li>
 *   <li>The Director of ICT asks for a course to be owed again and the Registrar decides it; the course is owed, the results unchanged.</li>
 *   <li>A transfer completed before V789 is found by the re-check (a dry run writes nothing), flagged, previewed and classified (owner
 *       test 5).</li>
 *   <li>The bulk upload's Transfer Ground column clears a row with an Approval Reference and refuses one without (the transfer made);
 *       the restore upload's Level Before Transfer records the approval document's step-down.</li>
 *   <li>Review C8: a carry-over the transfer cleared that ICT Support put on the draft (kept there, D11) passes the office drop door's
 *       carry-over rule, while one still owed is refused "it must be repeated". Review C11: the Senate broadsheet of the transfer's own
 *       period names no "CO:" for a cleared course failed on that sheet, where it did before the ground was recorded; the F stands.</li>
 * </ul>
 * Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class TransferCarryOverClearanceIT {

    static final String DESK = "/api/v1/transfer-clearances";

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;

    /** the test's own departments, programmes and courses, made once for the class */
    record World(String facA, String deptA, String facB, String deptB, String deptC, String pa, String pb, String pbName,
                 String xa1, String xa5, String xb1, String cur) {
    }

    static World w;

    /** one student of a test: on programme A at 300 with published failures in a past session of their own */
    record Student(UUID id, String matric, String past) {
    }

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
        return it.db(() -> {
            List<Map<String, Object>> depts = jdbc.sql("""
                    SELECT DISTINCT p.dept_code, p.faculty_code FROM ref.programme p JOIN ref.faculty f ON f.code = p.faculty_code
                     WHERE p.category = 'UNDER GRADUATE' AND NOT p.archived AND p.dept_code IS NOT NULL AND coalesce(f.college_code, '') <> 'CHS'
                     ORDER BY p.dept_code LIMIT 40
                    """).query().listOfRows();
            Map<String, Object> a = depts.get(0), b = depts.get(1), c = depts.get(2);
            List<String> codes = jdbc.sql("SELECT 'C' || x FROM generate_series(96500, 96999) x WHERE NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = 'C' || x) ORDER BY random() LIMIT 2")
                    .query(String.class).list();
            String pa = codes.get(0), pb = codes.get(1);
            jdbc.sql("""
                    INSERT INTO ref.programme (code, name, dept_code, faculty_code, category, min_score, final_level, duration_years) VALUES
                        (:a, 'B.Sc. Transfer Clearance Test A ' || :a, :da, :fa, 'UNDER GRADUATE', 0, 400, 4),
                        (:b, 'B.Sc. Transfer Clearance Test B ' || :b, :db, :fb, 'UNDER GRADUATE', 0, 400, 4)
                    """).param("a", pa).param("b", pb).param("da", a.get("dept_code")).param("fa", a.get("faculty_code"))
                    .param("db", b.get("dept_code")).param("fb", b.get("faculty_code")).update();
            jdbc.sql("""
                    INSERT INTO catalogue.course (code, title, units, semester, level, dept_code, kind, state) VALUES
                        (:p || ' 201', 'Zz former core one', 3, 1, 200, :da, 'Core', 'LIVE'),
                        (:p || ' 205', 'Zz former unbound five', 3, 1, 200, :da, 'Core', 'LIVE'),
                        (:p || ' 211', 'Zz shared core eleven', 3, 1, 200, :db, 'Core', 'LIVE')
                    ON CONFLICT (code) DO NOTHING
                    """).param("p", p).param("da", a.get("dept_code")).param("db", b.get("dept_code")).update();
            jdbc.sql("""
                    INSERT INTO catalogue.course_offer (course_code, programme_code, level, basis) VALUES
                        (:p || ' 201', :a, 200, 'Core'), (:p || ' 211', :a, 200, 'Core'), (:p || ' 211', :b, 200, 'Core')
                    ON CONFLICT DO NOTHING
                    """).param("p", p).param("a", pa).param("b", pb).update();
            // this session's First Semester classes of the two courses a draft may hold
            jdbc.sql("""
                    INSERT INTO catalogue.offering (id, course_code, session, semester)
                    SELECT gen_random_uuid(), :p || ' ' || c, :cur, 1 FROM unnest(ARRAY['201', '205', '211']) c
                    ON CONFLICT (course_code, session, semester, stream) DO NOTHING
                    """).param("p", p).param("cur", cur).update();
            String pbName = jdbc.sql("SELECT name FROM ref.programme WHERE code = :b").param("b", pb).query(String.class).single();
            return new World(String.valueOf(a.get("faculty_code")), String.valueOf(a.get("dept_code")), String.valueOf(b.get("faculty_code")),
                    String.valueOf(b.get("dept_code")), String.valueOf(c.get("dept_code")), pa, pb, pbName, p + " 201", p + " 205", p + " 211", cur);
        });
    }

    /** a student on programme A at 300 Level who failed the courses given on sheets published in a past session of their own (First
     *  Semester, registered at 200 Level and approved long before any transfer) */
    private Student student(String tag, String... courses) {
        int y = it.freeYear(1100, 1700, 0, 0);
        String past = y + "/" + (y + 1);
        it.session(past, y);
        String matric = it.freeNumber("MOAUM/TC" + tag + "/26/", 6);
        UUID id = it.student(it.freeSurname("ZZTCL" + tag), w.pa(), null, matric, 300);
        String codes = String.join(",", courses);
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO catalogue.offering (id, course_code, session, semester)
                    SELECT gen_random_uuid(), c, :e, 1 FROM unnest(string_to_array(:codes, ',')) c
                    ON CONFLICT (course_code, session, semester, stream) DO NOTHING
                    """).param("e", past).param("codes", codes).update();
            UUID reg = UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO registration.course_registration (id, student_id, session, semester, level, status, submitted_at, approved_at)
                    VALUES (:r, :s, :e, 1, 200, 'APPROVED', now() - interval '400 days', now() - interval '400 days')
                    """).param("r", reg).param("s", id).param("e", past).update();
            jdbc.sql("""
                    INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status)
                    SELECT :r, o.id, 3, 'CURRENT', 'APPROVED' FROM catalogue.offering o WHERE o.session = :e AND o.course_code = ANY (string_to_array(:codes, ','))
                    """).param("r", reg).param("e", past).param("codes", codes).update();
            jdbc.sql("""
                    INSERT INTO assessment.score_sheet (id, offering_id) SELECT gen_random_uuid(), o.id FROM catalogue.offering o
                     WHERE o.session = :e AND o.course_code = ANY (string_to_array(:codes, ','))
                    """).param("e", past).param("codes", codes).update();
            jdbc.sql("""
                    INSERT INTO assessment.score (sheet_id, student_id, ca, exam)
                    SELECT sh.id, :s, 10, 15 FROM assessment.score_sheet sh JOIN catalogue.offering o ON o.id = sh.offering_id
                     WHERE o.session = :e AND o.course_code = ANY (string_to_array(:codes, ','))
                    """).param("s", id).param("e", past).param("codes", codes).update();
            jdbc.sql("SELECT set_config('moaum.maintenance', 'on', true)").query().singleRow();
            return jdbc.sql("""
                    UPDATE assessment.score_sheet sh SET stage = 'PUBLISHED', published_at = now() - interval '300 days', senate_minute = 'IT V789'
                      FROM catalogue.offering o WHERE o.id = sh.offering_id AND o.session = :e AND o.course_code = ANY (string_to_array(:codes, ','))
                    """).param("e", past).param("codes", codes).update();
        });
        return new Student(id, matric, past);
    }

    private String officer(String office, String tag) {
        return TestTokens.token(it.person("ZZ-TCL-" + office.toUpperCase() + "-" + tag, "ZZTCL" + office.toUpperCase() + tag), List.of(office));
    }

    private static String studentToken(Student s) {
        return TestTokens.token(s.id(), List.of("student"));
    }

    private static Map<String, Object> ground(String reference) {
        Map<String, Object> g = new HashMap<>();
        g.put("ground", "UNDERPERFORMANCE");
        g.put("reference", reference);
        g.put("note", "Senate minute: weak results at 300 Level");
        return g;
    }

    private Map<String, Object> swapBody(Student s, String programme, int level, String kind, Map<String, Object> ground) {
        Map<String, Object> b = new HashMap<>();
        b.put("studentId", s.id().toString());
        b.put("toProgramme", programme);
        b.put("toLevel", level);
        b.put("kind", kind);
        b.put("reason", "Transferred by the Senate for academic underperformance (integration test)");
        if (ground != null) b.put("ground", ground);
        return b;
    }

    private static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private static List<String> codes(Object rows) {
        return ((List<Map<String, Object>>) rows).stream().map(r -> String.valueOf(r.get("course_code"))).toList();
    }

    /** review C8: the carry-over rule (NOT_CARRYOVER) of the office drop door's checks for the student's course in this session's First
     *  Semester, as the Student edit page reads it */
    private Map<String, Object> dropRule(String office, Student s, String course) {
        UUID offering = jdbc.sql("SELECT id FROM catalogue.offering WHERE course_code = :c AND session = :s AND semester = 1 AND stream = 'REGULAR'")
                .param("c", course).param("s", w.cur()).query(UUID.class).single();
        Map<String, Object> checks = ok(it.get(office, u -> u.path("/api/v1/student/students/" + s.id() + "/edit/registration/checks")
                .queryParam("session", w.cur()).queryParam("semester", 1).queryParam("offering", offering).queryParam("verb", "drop").build()));
        return ((List<Map<String, Object>>) checks.get("rules")).stream().filter(r -> "NOT_CARRYOVER".equals(r.get("rule"))).findFirst()
                .orElseThrow(() -> new AssertionError("no NOT_CARRYOVER rule in " + checks));
    }

    private List<String> owed(UUID student) {
        return jdbc.sql("SELECT course_code FROM registration.carryovers(:s) ORDER BY course_code").param("s", student).query(String.class).list();
    }

    private UUID clearanceOf(String kind, UUID source) {
        return jdbc.sql("SELECT id FROM registration.transfer_clearance WHERE source_kind = :k AND source_id = :s").param("k", kind).param("s", source)
                .query(UUID.class).optional().orElse(null);
    }

    private UUID clearanceOfStudent(UUID student) {
        return jdbc.sql("SELECT id FROM registration.transfer_clearance WHERE student_id = :s ORDER BY created_at DESC LIMIT 1").param("s", student)
                .query(UUID.class).optional().orElse(null);
    }

    /** a swap for academic underperformance, 300 → 200, with the ground: the clearance the answer carries */
    private Map<String, Object> clearedBySwap(Student s, String academic, String reference) {
        Map<String, Object> made = ok(it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(s, w.pb(), 200, "ACADEMIC_TRANSFER", ground(reference))));
        Map<String, Object> clearance = (Map<String, Object>) made.get("clearance");
        assertThat(clearance).as(String.valueOf(made)).isNotNull().containsEntry("state", "CLEARED");
        return clearance;
    }

    /* ── IT1 ── */

    @Test
    void swapWithTheGroundClearsAndTheStudentSeesIt() {
        Student s = student("A", w.xa1(), w.xa5(), w.xb1());
        String academic = officer("academic", "IT1");
        String me = studentToken(s);
        // the draft of this session's First Semester, made before the transfer, holds XA1 and XB1 as carry-overs
        UUID draft = UUID.randomUUID();
        it.db(() -> {
            jdbc.sql("INSERT INTO registration.course_registration (id, student_id, session, semester, level, status) VALUES (:r, :s, :c, 1, 300, 'DRAFT')")
                    .param("r", draft).param("s", s.id()).param("c", w.cur()).update();
            jdbc.sql("""
                    INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status)
                    SELECT :r, o.id, 3, 'CARRYOVER', 'REGISTERED' FROM catalogue.offering o WHERE o.session = :c AND o.semester = 1 AND o.course_code IN (:a, :b)
                    """).param("r", draft).param("c", w.cur()).param("a", w.xa1()).param("b", w.xb1()).update();
            // review C8: XA5 put on the draft by ICT Support on the student's ticket — kept there by the clearance (D11)
            return jdbc.sql("""
                    INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status, support_override_at, support_override_by, support_override_reason)
                    SELECT :r, o.id, 3, 'CARRYOVER', 'REGISTERED', now(), gen_random_uuid(), 'Ticket: the student asked for the course (integration test)'
                      FROM catalogue.offering o WHERE o.session = :c AND o.semester = 1 AND o.course_code = :x
                    """).param("r", draft).param("c", w.cur()).param("x", w.xa5()).update();
        });
        Map<String, Object> before = ok(it.get(me, "/api/v1/me/results"));
        assertThat(codes(before.get("carryovers"))).containsExactlyInAnyOrder(w.xa1(), w.xa5(), w.xb1());
        Object gradeBefore = ((List<Map<String, Object>>) before.get("rows")).stream().filter(r -> w.xa1().equals(r.get("course_code"))).findFirst()
                .orElseThrow().get("grade");

        // ── the swap with the ground: XA1 and XA5 cleared, XB1 (the new programme's own) kept ──
        Map<String, Object> clearance = clearedBySwap(s, academic, "SEN/784/IT1");
        assertThat(((Number) clearance.get("cleared")).intValue()).isEqualTo(2);
        assertThat(((Number) clearance.get("kept")).intValue()).isEqualTo(1);
        String ref = String.valueOf(clearance.get("ref"));
        assertThat(ref).matches("TCL/[0-9]{4}/[0-9]{6}");

        // ── the student: no longer owed, every result and the CGPA as before ──
        Map<String, Object> after = ok(it.get(me, "/api/v1/me/results"));
        assertThat(codes(after.get("carryovers"))).containsExactly(w.xb1());
        assertThat(((List<Map<String, Object>>) after.get("rows")).stream().filter(r -> w.xa1().equals(r.get("course_code"))).findFirst().orElseThrow().get("grade"))
                .isEqualTo(gradeBefore);
        assertThat(String.valueOf(after.get("cgpa"))).isEqualTo(String.valueOf(before.get("cgpa")));

        Map<String, Object> picker = ok(it.get(me, u -> u.path("/api/v1/me/registration/carry-overs").queryParam("session", w.cur()).queryParam("semester", 1).build()));
        Map<String, Object> xa1 = ((List<Map<String, Object>>) picker.get("rows")).stream().filter(r -> w.xa1().equals(r.get("course_code"))).findFirst()
                .orElseThrow(() -> new AssertionError("no " + w.xa1() + " in " + picker));
        assertThat(xa1).containsEntry("status", "CLEARED_BY_TRANSFER").containsEntry("selectable", false);
        assertThat(String.valueOf(xa1.get("reason"))).startsWith("Cleared by your transfer (TCL/");

        Map<String, Object> history = ok(it.get(me, "/api/v1/me/carryovers/history"));
        assertThat(codes(history.get("owed"))).containsExactly(w.xb1());
        assertThat((List<Map<String, Object>>) history.get("history")).filteredOn(r -> w.xa1().equals(r.get("course_code")))
                .isNotEmpty().allSatisfy(r -> assertThat(r).containsEntry("owed", false).containsEntry("cleared_by", ref));
        Map<String, Object> mine = (Map<String, Object>) history.get("transferClearance");
        List<Map<String, Object>> clearances = (List<Map<String, Object>>) mine.get("clearances");
        assertThat(clearances).hasSize(1);
        assertThat(codes(clearances.get(0).get("courses"))).containsExactlyInAnyOrder(w.xa1(), w.xa5());
        Map<String, Object> own = ok(it.get(me, "/api/v1/me/transfer-clearance"));
        assertThat(codes(((List<Map<String, Object>>) own.get("clearances")).get(0).get("courses"))).containsExactlyInAnyOrder(w.xa1(), w.xa5());

        // ── ticked in the picker, it is not a carry-over ──
        Map<String, Object> added = ok(it.call(me, HttpMethod.POST, "/api/v1/me/registration/carry-overs",
                Map.of("session", w.cur(), "semester", 1, "courses", List.of(String.valueOf(xa1.get("course_id"))))));
        assertThat(added).containsEntry("addedCount", 0);
        assertThat((List<Map<String, Object>>) added.get("results")).singleElement().satisfies(r -> assertThat(r).containsEntry("added", false)
                .containsEntry("code", "CARRY_CLEARED_BY_TRANSFER"));

        // ── the draft: XA1 taken off, XB1 kept, and XA5, which ICT Support put there on a ticket, kept (D11) ──
        assertThat(jdbc.sql("""
                SELECT o.course_code FROM registration.entry e JOIN catalogue.offering o ON o.id = e.offering_id
                 WHERE e.registration_id = :r AND e.entry_type = 'CARRYOVER' ORDER BY 1
                """).param("r", draft).query(String.class).list()).contains(w.xb1(), w.xa5()).doesNotContain(w.xa1());

        // ── review C8: an office's drop door (the Student edit page; ICT Support's reads the same registration.support_drop_checks) lets
        //    the cleared XA5 off the draft and still holds the owed XB1 ("it must be repeated") ──
        Map<String, Object> xa5Rule = dropRule(academic, s, w.xa5());
        assertThat(xa5Rule).as(String.valueOf(xa5Rule)).containsEntry("passed", true);
        Map<String, Object> xb1Rule = dropRule(academic, s, w.xb1());
        assertThat(xb1Rule).as(String.valueOf(xb1Rule)).containsEntry("passed", false);
        assertThat(String.valueOf(xb1Rule.get("message"))).contains("must be repeated");

        // ── the carry-over report and the staff's full record ──
        String registrar = officer("registrar", "IT1");
        // the report counts students by programme and course, and other tests' students of programme B may still owe XA1 (a swap with no
        // step-down, one unclassified): each of programme B's rows counts exactly the students the student's own reader says owe it
        Map<String, Object> report = ok(it.get(registrar, u -> u.path("/api/v1/reports/carryovers").queryParam("session", w.cur()).queryParam("refresh", true).build()));
        Map<String, Long> reported = new HashMap<>();
        ((List<Map<String, Object>>) report.get("rows")).stream().filter(r -> String.valueOf(r.get("programme")).equals(w.pbName()))
                .forEach(r -> reported.put(String.valueOf(r.get("course")), ((Number) r.get("students")).longValue()));
        for (String course : List.of(w.xa1(), w.xa5(), w.xb1())) {
            long owing = jdbc.sql("""
                    SELECT count(*) FROM people.student st WHERE st.programme_code = :b AND st.status IN ('ACTIVE', 'PROBATION')
                       AND EXISTS (SELECT 1 FROM registration.carryovers(st.id) c WHERE c.course_code = :c)
                    """).param("b", w.pb()).param("c", course).query(Long.class).single();
            assertThat(reported.getOrDefault(course, 0L)).as(course + " in " + reported).isEqualTo(owing);
        }
        assertThat(reported).containsKey(w.xb1()).doesNotContainKey(w.xa5());
        Map<String, Object> record = ok(it.get(academic, "/api/v1/student/students/" + s.id() + "/full/results"));
        Map<String, Object> tc = (Map<String, Object>) record.get("transferClearance");
        assertThat((List<Map<String, Object>>) tc.get("clearances")).extracting(c -> c.get("ref")).contains(ref);
    }

    /* ── IT2 ── */

    @Test
    void noStepDownClearsNothingAndIctCannotRecordTheGround() {
        Student same = student("B", w.xa1());
        String academic = officer("academic", "IT2");
        Map<String, Object> made = ok(it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(same, w.pb(), 300, "ACADEMIC_TRANSFER", ground("SEN/784/IT2"))));
        assertThat((Map<String, Object>) made.get("clearance")).as(String.valueOf(made)).containsEntry("state", "NO_STEP_DOWN");
        assertThat(owed(same.id())).containsExactly(w.xa1());

        Student other = student("C", w.xa1());
        // the Director of ICT prepares swaps but records no ground: the database's TCL_OFFICE, and nothing is made
        ResponseEntity<Map> ict = it.call(officer("ict", "IT2"), HttpMethod.POST, "/api/v1/programme-swaps", swapBody(other, w.pb(), 200, "ACADEMIC_TRANSFER", ground("SEN/784/IT2")));
        assertThat(ict.getStatusCode().value()).as(String.valueOf(ict.getBody())).isEqualTo(403);
        assertThat(ict.getBody()).containsEntry("code", "TCL_OFFICE");
        // a ground on a correction, a blank reference, a ground of another word: refused before anything is written
        ResponseEntity<Map> kind = it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(other, w.pb(), 200, "PROGRAMME_CORRECTION", ground("SEN/784/IT2")));
        assertThat(kind.getStatusCode().value()).as(String.valueOf(kind.getBody())).isEqualTo(422);
        assertThat(kind.getBody()).containsEntry("code", "TCL_GROUND_KIND");
        ResponseEntity<Map> blank = it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(other, w.pb(), 200, "ACADEMIC_TRANSFER", ground(" ")));
        assertThat(blank.getStatusCode().value()).as(String.valueOf(blank.getBody())).isEqualTo(422);
        assertThat(blank.getBody()).containsEntry("code", "TCL_REFERENCE");
        Map<String, Object> word = ground("SEN/784/IT2");
        word.put("ground", "OTHER");
        ResponseEntity<Map> invalid = it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(other, w.pb(), 200, "ACADEMIC_TRANSFER", word));
        assertThat(invalid.getStatusCode().value()).as(String.valueOf(invalid.getBody())).isEqualTo(400);
        assertThat(jdbc.sql("SELECT count(*) FROM people.programme_swap WHERE student_id = :s").param("s", other.id()).query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT programme_code FROM people.student WHERE id = :s").param("s", other.id()).query(String.class).single()).isEqualTo(w.pa());
        assertThat(owed(other.id())).containsExactly(w.xa1());
    }

    /* ── IT3 ── */

    @Test
    void idtFinalApprovalStepsDownOnTheTransferAndClears() {
        Student s = student("D", w.xa1());
        Student refused = student("E", w.xa1());
        String academic = officer("academic", "IT3");
        String bursar = officer("bursar", "IT3");
        Object feeBefore = jdbc.sql("SELECT transfer_fee FROM finance.fee_setting WHERE id = 1").query().singleRow().get("transfer_fee");
        try {
            if (feeBefore == null) {
                it.db(() -> jdbc.sql("UPDATE finance.fee_setting SET transfer_fee = 5000 WHERE id = 1").update());
            }
            UUID app = application(s), other = application(refused);
            it.db(() -> jdbc.sql("INSERT INTO people.enrolment (id, student_id, session, level) VALUES (gen_random_uuid(), :s, :e, 200)")
                    .param("s", s.id()).param("e", s.past()).update());
            String reference = it.db(() -> jdbc.sql("SELECT people.transfer_fee_reference(:a)").param("a", app).query(String.class).single());
            ok(it.call(bursar, HttpMethod.POST, "/api/v1/finance/references/" + reference + "/confirm", Map.of("channel", "Bank transfer", "note", "transfer clearance test")));
            String levels = levelsOf(s.id());
            // a level decision of the level desk (people.support_set_level) carries the levels; V730's alignment of the level reached, which
            // every change of department writes (people.level_reached_follows, rule COHORT_LEVEL_REACHED), carries none and is not one
            String levelDecisions = "SELECT count(*) FROM people.cohort_decision WHERE student_id = :s AND (new_level IS NOT NULL OR previous_level IS NOT NULL)";
            long decisions = jdbc.sql(levelDecisions).param("s", s.id()).query(Long.class).single();

            // ── the review reads the new programme's levels ──
            Map<String, Object> review = ok(it.get(academic, "/api/v1/transfers/" + app));
            assertThat((List<Object>) review.get("toLevels")).contains(100, 200, 300, 400);
            assertThat(review.get("currentLevel")).isEqualTo(300);

            // ── the final approval with the ground, stepping the level down to 200 ──
            Map<String, Object> g = ground("SEN/784/IT3");
            g.put("newLevel", 200);
            Map<String, Object> done = ok(it.call(academic, HttpMethod.POST, "/api/v1/transfers/" + app + "/approve", Map.of("expectedState", "REG_OK", "ground", g)));
            assertThat(done).containsEntry("state", "EFFECTED").containsEntry("recommendedLevel", 200);
            assertThat((Map<String, Object>) done.get("clearance")).as(String.valueOf(done)).containsEntry("state", "CLEARED").containsEntry("levelBasis", "TRANSFER_RECORD");
            assertThat(jdbc.sql("SELECT recommended_level FROM people.transfer_application WHERE id = :a").param("a", app).query(Integer.class).single()).isEqualTo(200);
            assertThat(jdbc.sql("SELECT programme_code || ' ' || current_level FROM people.student WHERE id = :s").param("s", s.id()).query(String.class).single())
                    .isEqualTo(w.pb() + " 200");
            // never the level desk: no level decision, no registration or enrolment relabelled (V730's alignment adds the current session's
            // enrolment at the record's level when the student has none, as at every change of department; nothing earlier moves)
            assertThat(jdbc.sql(levelDecisions).param("s", s.id()).query(Long.class).single()).isEqualTo(decisions);
            List<String> rowsBefore = List.of(levels.split(","));
            List<String> rowsAfter = List.of(levelsOf(s.id()).split(","));
            assertThat(rowsAfter).containsAll(rowsBefore);
            assertThat(rowsAfter.stream().filter(x -> !rowsBefore.contains(x)).toList()).isSubsetOf("E" + w.cur() + "=200");
            assertThat(jdbc.sql("SELECT level_basis || ' ' || previous_level || '>' || new_level FROM registration.transfer_clearance WHERE source_kind = 'IDT' AND source_id = :a")
                    .param("a", app).query(String.class).single()).isEqualTo("TRANSFER_RECORD 300>200");
            assertThat(owed(s.id())).isEmpty();

            // ── a level not below the student's is refused, and nothing moves ──
            Map<String, Object> g2 = ground("SEN/784/IT3");
            g2.put("newLevel", 300);
            ResponseEntity<Map> no = it.call(academic, HttpMethod.POST, "/api/v1/transfers/" + other + "/approve", Map.of("expectedState", "REG_OK", "ground", g2));
            assertThat(no.getStatusCode().value()).as(String.valueOf(no.getBody())).isEqualTo(422);
            assertThat(no.getBody()).containsEntry("code", "TCL_LEVEL_BASIS");
            assertThat(jdbc.sql("SELECT state || ' ' || coalesce(recommended_level::text, '-') FROM people.transfer_application WHERE id = :a").param("a", other)
                    .query(String.class).single()).isEqualTo("REG_OK -");
        } finally {
            if (feeBefore == null) {
                it.db(() -> jdbc.sql("UPDATE finance.fee_setting SET transfer_fee = NULL WHERE id = 1").update());
            }
        }
    }

    /** an inter-departmental application of the student from programme A at 300 to programme B, at the Academic Office's final approval */
    private UUID application(Student s) {
        return it.db(() -> jdbc.sql("""
                INSERT INTO people.transfer_application (student_id, session, from_programme_code, from_level, to_programme_code, reason, mode_of_entry, state)
                VALUES (:s, :c, :a, 300, :b, 'Moving after weak results at 300 Level (integration test)', 'UTME', 'REG_OK')
                RETURNING id
                """).param("s", s.id()).param("c", w.cur()).param("a", w.pa()).param("b", w.pb()).query(UUID.class).single());
    }

    /** every approved or locked registration's level and every enrolment's level of the student, as one text */
    private String levelsOf(UUID student) {
        return jdbc.sql("""
                SELECT coalesce(string_agg(x, ',' ORDER BY x), '') FROM (
                    SELECT 'R' || session || ':' || semester || '=' || level AS x FROM registration.course_registration WHERE student_id = :s AND status IN ('APPROVED', 'LOCKED')
                    UNION ALL SELECT 'E' || session || '=' || level FROM people.enrolment WHERE student_id = :s) y
                """).param("s", student).query(String.class).single();
    }

    /* ── IT4 ── */

    @Test
    void deskIsScopedAndExportIsLogged() {
        Student s = student("F", w.xa1(), w.xa5());
        String academic = officer("academic", "IT4");
        Map<String, Object> clearance = clearedBySwap(s, academic, "SEN/784/IT4");
        String id = String.valueOf(clearance.get("id"));

        Map<String, Object> list = ok(it.get(academic, u -> u.path(DESK).queryParam("tab", "CLEARED").queryParam("q", s.matric()).build()));
        assertThat((List<Map<String, Object>>) list.get("rows")).extracting(r -> r.get("id")).containsExactly(id);
        assertThat((Map<String, Object>) list.get("counts")).containsKeys("REVIEW", "CLEARED", "NOT_ELIGIBLE", "REVOKED", "ALL");
        assertThat((Map<String, Object>) list.get("may")).containsEntry("classify", true).containsEntry("request", false);
        Map<String, Object> detail = ok(it.get(academic, DESK + "/" + id));
        assertThat(detail).containsKeys("clearance", "transfer", "lines", "events");
        // review C19: the clearance names the student's programme now (the panel "Carry forward to <programme>"), passed through as V3 gives it
        assertThat((Map<String, Object>) detail.get("clearance")).containsEntry("programme_code", w.pb()).containsEntry("programme_name", w.pbName());

        // ── the former department's HOD sees it; another department's neither lists nor opens it ──
        String hodA = it.officer("hod", "department", w.deptA());
        String hodC = it.officer("hod", "department", w.deptC());
        assertThat((List<Map<String, Object>>) ok(it.get(hodA, u -> u.path(DESK).queryParam("tab", "ALL").queryParam("q", s.matric()).build())).get("rows"))
                .extracting(r -> r.get("id")).containsExactly(id);
        assertThat((List<Map<String, Object>>) ok(it.get(hodC, u -> u.path(DESK).queryParam("tab", "ALL").queryParam("q", s.matric()).build())).get("rows")).isEmpty();
        ResponseEntity<Map> outside = it.get(hodC, DESK + "/" + id);
        assertThat(outside.getStatusCode().value()).as(String.valueOf(outside.getBody())).isEqualTo(422);
        assertThat(outside.getBody()).containsEntry("code", "TCL_SCOPE");

        // ── the CSV: Appendix B's header, the student's row, logged ──
        long logged = jdbc.sql("SELECT count(*) FROM platform.export_log WHERE report = 'Transfer carry-over clearance — CLEARED'").query(Long.class).single();
        ResponseEntity<byte[]> csv = it.getBytes(academic, DESK + "/export?tab=CLEARED&q=" + s.matric());
        assertThat(csv.getStatusCode().value()).isEqualTo(200);
        String text = new String(csv.getBody(), StandardCharsets.UTF_8);
        assertThat(text).startsWith("﻿");
        String[] lines = text.substring(1).split("\r\n");
        assertThat(lines[0]).isEqualTo("Student,Matric no,Former department,New department,Former programme,New programme,Previous level,New level,"
                + "Step-down recorded by,Reason for transfer,Transfer's own reason,Approval reference,Transfer reference,Transfer approval,Effective session,"
                + "Effective semester,Carry-overs identified,Cleared,Kept (new programme),Kept (GST/EPS),For review,Restored,Courses cleared,Applied on,"
                + "Ground recorded by,Applied by,Clearance status");
        assertThat(lines).hasSize(2);
        assertThat(lines[1]).contains(s.matric(), w.pbName(), "300", "200", "SEN/784/IT4", w.xa1(), w.xa5());
        assertThat(jdbc.sql("SELECT count(*) FROM platform.export_log WHERE report = 'Transfer carry-over clearance — CLEARED'").query(Long.class).single())
                .isEqualTo(logged + 1);
    }

    /* ── IT5 ── */

    @Test
    void ictAsksTheRegistryDecides() {
        Student s = student("G", w.xa1());
        String academic = officer("academic", "IT5");
        UUID ictPerson = it.person("ZZ-TCL-ICT-IT5", "ZZTCLICTIT5");
        String ict = TestTokens.token(ictPerson, List.of("ict"));
        String registrar = officer("registrar", "IT5");
        Map<String, Object> clearance = clearedBySwap(s, academic, "SEN/784/IT5");
        String id = String.valueOf(clearance.get("id"));
        Map<String, Object> before = ok(it.get(studentToken(s), "/api/v1/me/results"));
        assertThat(codes(before.get("carryovers"))).doesNotContain(w.xa1());

        // the Director of ICT does not restore a course, but asks for it
        String path = DESK + "/" + id + "/courses/" + w.xa1().replace(" ", "%20") + "/restore";
        assertThat(it.call(ict, HttpMethod.POST, u -> u.path(DESK + "/{id}/courses/{code}/restore").build(id, w.xa1()),
                Map.of("reason", "The new programme takes it after all")).getStatusCode().value()).as(path).isEqualTo(403);
        Map<String, Object> asked = ok(it.call(ict, HttpMethod.POST, DESK + "/" + id + "/requests",
                Map.of("action", "RESTORE_COURSE", "courseCode", w.xa1(), "reason", "The department says the new programme requires it")));
        String ref = String.valueOf(asked.get("ref"));
        assertThat(ref).matches("TCR-[0-9]{4}-[0-9]{5,}");
        Map<String, Object> pending = ((List<Map<String, Object>>) ok(it.get(registrar, DESK + "/requests?state=PENDING")).get("rows")).stream()
                .filter(r -> ref.equals(r.get("ref"))).findFirst().orElseThrow(() -> new AssertionError("no request " + ref));
        String rid = String.valueOf(pending.get("id"));
        // review C18: the row says who asked, by id and by name, so the desk tells an officer's own request from another's
        assertThat(pending).containsEntry("requested_by", ictPerson.toString()).containsEntry("requested_office", "ict");
        assertThat(String.valueOf(pending.get("requested_by_name"))).contains("ZZTCLICTIT5");

        // the Registrar decides it: the course is owed again, the results as they were
        ok(it.call(registrar, HttpMethod.POST, DESK + "/requests/" + rid + "/decide", Map.of("approve", true, "note", "Checked with the department")));
        Map<String, Object> after = ok(it.get(studentToken(s), "/api/v1/me/results"));
        assertThat(codes(after.get("carryovers"))).contains(w.xa1());
        assertThat(after.get("rows")).isEqualTo(before.get("rows"));
        assertThat(String.valueOf(after.get("cgpa"))).isEqualTo(String.valueOf(before.get("cgpa")));
        ResponseEntity<Map> again = it.call(registrar, HttpMethod.POST, DESK + "/requests/" + rid + "/decide", Map.of("approve", true, "note", "Checked with the department"));
        assertThat(again.getStatusCode().value()).as(String.valueOf(again.getBody())).isEqualTo(422);
        assertThat(again.getBody()).containsEntry("code", "TCL_REQUEST_DECIDED");
    }

    /* ── IT6 ── */

    @Test
    void existingTransferReconciled() {
        Student s = student("H", w.xa1());
        String academic = officer("academic", "IT6");
        // a transfer completed before V789: the swap written as it was then, with no clearance listed for it
        UUID swap = it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.maintenance', 'on', true)").query().singleRow();
            jdbc.sql("UPDATE people.student SET programme_code = :b, current_level = 200 WHERE id = :s").param("b", w.pb()).param("s", s.id()).update();
            UUID who = UUID.randomUUID();
            UUID made = jdbc.sql("""
                    INSERT INTO people.programme_swap (swap_ref, student_id, kind, change, from_programme, from_dept, from_faculty, from_level,
                                                       to_programme, to_dept, to_faculty, to_level, effective_session, reason, status,
                                                       prepared_by, prepared_office, decided_by, decided_office, decided_at, executed_at)
                    VALUES ('PSW/' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY') || '/' || lpad(nextval('people.programme_swap_seq')::text, 6, '0'),
                            :s, 'ACADEMIC_TRANSFER', 'PROGRAMME_AND_LEVEL', :a, :da, :fa, 300, :b, :db, :fb, 200, :c,
                            'Transferred for weak results before the clearance existed', 'COMPLETED', :w, 'academic', :w, 'academic', now(), now())
                    RETURNING id
                    """).param("s", s.id()).param("a", w.pa()).param("da", w.deptA()).param("fa", w.facA()).param("b", w.pb()).param("db", w.deptB())
                    .param("fb", w.facB()).param("c", w.cur()).param("w", who).query(UUID.class).single();
            jdbc.sql("DELETE FROM registration.transfer_clearance WHERE source_kind = 'SWAP' AND source_id = :id").param("id", made).update();
            return made;
        });
        assertThat(clearanceOf("SWAP", swap)).isNull();
        long rows = jdbc.sql("SELECT count(*) FROM registration.transfer_clearance").query(Long.class).single();

        // review C2/C13/C23: the dry run reads a CLEARED clearance whatever order the tests run in — one is made here, and the student's own
        // dry run checks it (its loop body, which once failed casting a record, ran) and writes nothing
        Student cleared = student("N", w.xa1());
        String clearedId = String.valueOf(clearedBySwap(cleared, academic, "SEN/789/IT6C").get("id"));
        long clearedEvents = jdbc.sql("SELECT count(*) FROM registration.transfer_clearance_event WHERE clearance_id = CAST(:c AS uuid)").param("c", clearedId)
                .query(Long.class).single();
        Map<String, Object> mine = ok(it.call(academic, HttpMethod.POST, DESK + "/sweep", Map.of("dryRun", true, "studentId", cleared.id().toString())));
        assertThat(mine).as(String.valueOf(mine)).containsEntry("dryRun", true);
        assertThat(((Number) mine.get("checked")).intValue()).as(String.valueOf(mine)).isGreaterThanOrEqualTo(1);
        assertThat(jdbc.sql("SELECT count(*) FROM registration.transfer_clearance_event WHERE clearance_id = CAST(:c AS uuid)").param("c", clearedId)
                .query(Long.class).single()).isEqualTo(clearedEvents);
        long rowsWithCleared = jdbc.sql("SELECT count(*) FROM registration.transfer_clearance").query(Long.class).single();

        Map<String, Object> dry = ok(it.call(academic, HttpMethod.POST, DESK + "/sweep", Map.of("dryRun", true)));
        assertThat(((Number) dry.get("discovered")).intValue()).isGreaterThanOrEqualTo(1);
        assertThat(rowsWithCleared).isEqualTo(rows + 1);   // the one cleared above, nothing else
        assertThat(jdbc.sql("SELECT count(*) FROM registration.transfer_clearance").query(Long.class).single()).isEqualTo(rowsWithCleared);
        assertThat(clearanceOf("SWAP", swap)).isNull();

        ok(it.call(academic, HttpMethod.POST, DESK + "/sweep", Map.of("dryRun", false)));
        UUID id = clearanceOf("SWAP", swap);
        assertThat(id).isNotNull();
        Map<String, Object> row = ((List<Map<String, Object>>) ok(it.get(academic, u -> u.path(DESK).queryParam("tab", "REVIEW").queryParam("q", s.matric()).build()))
                .get("rows")).stream().filter(r -> id.toString().equals(r.get("id"))).findFirst().orElseThrow(() -> new AssertionError("not on the review tab"));
        assertThat(row).containsEntry("state", "UNCLASSIFIED");
        assertThat((List<Object>) row.get("flags")).contains("STEP_DOWN_ON_RECORD");

        Map<String, Object> body = new HashMap<>(ground("SEN/784/IT6"));
        Map<String, Object> preview = ok(it.call(academic, HttpMethod.POST, DESK + "/" + id + "/preview", body));
        assertThat(preview.get("refusal")).isNull();
        assertThat(preview).containsEntry("stateWouldBe", "CLEARED");
        assertThat(codes(preview.get("lines"))).contains(w.xa1());
        body.put("expectedState", "UNCLASSIFIED");
        Map<String, Object> classified = ok(it.call(academic, HttpMethod.POST, DESK + "/" + id + "/classify", body));
        assertThat(classified).containsEntry("state", "CLEARED");
        assertThat(owed(s.id())).isEmpty();
    }

    /* ── IT7 ── */

    @Test
    void bulkTransferTemplateCarriesTheGround() {
        Student withRef = student("J", w.xa1());
        Student withoutRef = student("K", w.xa1());
        String academic = officer("academic", "IT7");
        Map<String, Object> first = bulkRow(withRef);
        first.put("approval_ref", "SEN/784/IT7");
        Map<String, Object> second = bulkRow(withoutRef);
        Map<String, Object> made = ok(it.call(academic, HttpMethod.POST, "/api/v1/transfers/bulk", Map.of("rows", List.of(first, second),
                "reason", "Transfers approved by the Senate for academic underperformance", "filename", "transfers.xlsx", "validRowsOnly", false)));
        Map<String, Object> clearance = (Map<String, Object>) made.get("clearance");
        assertThat(clearance).as(String.valueOf(made)).isNotNull();
        List<Map<String, Object>> rows = (List<Map<String, Object>>) clearance.get("rows");
        assertThat(rows).filteredOn(r -> withRef.id().toString().equals(String.valueOf(r.get("studentId")))).singleElement()
                .satisfies(r -> assertThat(r).containsEntry("state", "CLEARED"));
        assertThat(rows).filteredOn(r -> withoutRef.id().toString().equals(String.valueOf(r.get("studentId")))).singleElement()
                .satisfies(r -> assertThat(r).containsEntry("code", "TCL_REFERENCE"));
        assertThat(jdbc.sql("SELECT programme_code FROM people.student WHERE id = :s").param("s", withoutRef.id()).query(String.class).single()).isEqualTo(w.pb());
        assertThat(jdbc.sql("SELECT state FROM registration.transfer_clearance WHERE id = :c").param("c", clearanceOfStudent(withoutRef.id())).query(String.class).single())
                .isEqualTo("UNCLASSIFIED");
        assertThat(owed(withRef.id())).isEmpty();
        assertThat(owed(withoutRef.id())).containsExactly(w.xa1());

        // ── the restore upload: Old Level the record's, Level Before Transfer the approval's ──
        Student restored = student("L", w.xa1());
        Map<String, Object> row = bulkRow(restored);
        row.put("effective_session", restored.past());
        row.put("effective_semester", "2");
        row.put("approval_ref", "TRF/IT/784");
        row.put("approved_on", "14/03/2025");
        row.put("level_before_transfer", "300");
        Map<String, Object> checked = ok(it.call(academic, HttpMethod.POST, "/api/v1/transfers/bulk/validate",
                Map.of("rows", List.of(row), "kind", "APPROVED_TRANSFER_RESTORED")));
        assertThat(checked).as(String.valueOf(checked)).containsEntry("invalid", 0);
        Map<String, Object> batch = ok(it.call(academic, HttpMethod.POST, "/api/v1/transfers/bulk", Map.of("rows", List.of(row),
                "reason", "Transfers approved by Senate on the old portal, restored in bulk", "filename", "restore.xlsx", "validRowsOnly", false,
                "kind", "APPROVED_TRANSFER_RESTORED")));
        assertThat(String.valueOf(batch.get("ref"))).startsWith("TRR/");
        List<Map<String, Object>> restoredRows = (List<Map<String, Object>>) ((Map<String, Object>) batch.get("clearance")).get("rows");
        assertThat(restoredRows).as(String.valueOf(batch.get("clearance"))).singleElement().satisfies(r -> assertThat(r).containsEntry("state", "CLEARED"));
        assertThat(jdbc.sql("SELECT state || ' ' || level_basis || ' ' || previous_level || '>' || new_level FROM registration.transfer_clearance WHERE id = :c")
                .param("c", clearanceOfStudent(restored.id())).query(String.class).single()).isEqualTo("CLEARED APPROVAL_DOCUMENT 300>200");
        assertThat(owed(restored.id())).isEmpty();
    }

    /* ── IT8 (review C11) ── */

    @Test
    void broadsheetOfTheTransfersOwnPeriodNamesNoCarryOverForACourseItCleared() {
        Student s = student("M", w.xa1(), w.xa5());
        String academic = officer("academic", "IT8");
        // the swap with no ground: listed for the ground to be recorded on the desk, nothing cleared yet
        Map<String, Object> made = ok(it.call(academic, HttpMethod.POST, "/api/v1/programme-swaps", swapBody(s, w.pb(), 200, "ACADEMIC_TRANSFER", null)));
        assertThat(made.get("clearance")).as(String.valueOf(made)).isNull();
        UUID id = clearanceOfStudent(s.id());
        assertThat(id).as(String.valueOf(made)).isNotNull();
        Map<String, Object> cut = jdbc.sql("SELECT effective_session, effective_semester, state FROM registration.transfer_clearance WHERE id = :c")
                .param("c", id).query().singleRow();
        assertThat(cut).containsEntry("state", "UNCLASSIFIED");
        String session = String.valueOf(cut.get("effective_session"));
        int sem = ((Number) cut.get("effective_semester")).intValue();
        // XA1 sat again in the transfer's own period, in the new programme at 200 Level (the engine placed it before the ground), and failed
        it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.maintenance', 'on', true)").query().singleRow();
            UUID offering = jdbc.sql("""
                    INSERT INTO catalogue.offering (id, course_code, session, semester) VALUES (gen_random_uuid(), :c, :e, :m)
                    ON CONFLICT (course_code, session, semester, stream) DO UPDATE SET semester = EXCLUDED.semester RETURNING id
                    """).param("c", w.xa1()).param("e", session).param("m", sem).query(UUID.class).single();
            UUID reg = UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO registration.course_registration (id, student_id, session, semester, level, status, submitted_at, approved_at)
                    VALUES (:r, :s, :e, :m, 200, 'APPROVED', now(), now())
                    """).param("r", reg).param("s", s.id()).param("e", session).param("m", sem).update();
            jdbc.sql("INSERT INTO registration.entry (registration_id, offering_id, units, entry_type, status) VALUES (:r, :o, 3, 'CARRYOVER', 'APPROVED')")
                    .param("r", reg).param("o", offering).update();
            UUID sheet = jdbc.sql("SELECT id FROM assessment.score_sheet WHERE offering_id = :o ORDER BY id LIMIT 1").param("o", offering).query(UUID.class).optional()
                    .orElseGet(() -> jdbc.sql("INSERT INTO assessment.score_sheet (id, offering_id) VALUES (gen_random_uuid(), :o) RETURNING id")
                            .param("o", offering).query(UUID.class).single());
            jdbc.sql("INSERT INTO assessment.score (sheet_id, student_id, ca, exam) VALUES (:sh, :s, 10, 15)").param("sh", sheet).param("s", s.id()).update();
            return jdbc.sql("UPDATE assessment.score_sheet SET stage = 'PUBLISHED', published_at = now(), senate_minute = 'IT V789 C11' WHERE id = :sh")
                    .param("sh", sheet).update();
        });
        String path = "/api/v1/results/broadsheet?prog=" + w.pb() + "&level=200&session=" + session + "&sem=" + sem;
        Map<String, Object> before = broadsheetRow(academic, path, s);
        assertThat(String.valueOf(before.get("remarks"))).as(String.valueOf(before)).contains("CO: ").contains(w.xa1());
        assertThat(before.get("standing")).isEqualTo("Carryover");

        // the ground recorded on the desk: XA1 and XA5 cleared, in the transfer's own period and session
        Map<String, Object> body = new HashMap<>(ground("SEN/789/IT8"));
        body.put("expectedState", "UNCLASSIFIED");
        assertThat(ok(it.call(academic, HttpMethod.POST, DESK + "/" + id + "/classify", body))).containsEntry("state", "CLEARED");
        assertThat(jdbc.sql("""
                SELECT count(*) FROM registration.cleared_carryovers(:s) k
                 WHERE k.course_code = :c AND k.whole_course AND k.cleared_session <= :e
                """).param("s", s.id()).param("c", w.xa1()).param("e", session).query(Long.class).single()).isEqualTo(1L);

        // the same sheet: no CO: for the cleared course failed on it (nor for XA5), no "Carryover" standing; its F and the GPA stand
        Map<String, Object> after = broadsheetRow(academic, path, s);
        assertThat(String.valueOf(after.get("remarks"))).as(String.valueOf(after)).doesNotContain("CO:").doesNotContain(w.xa1()).doesNotContain(w.xa5());
        assertThat(after.get("standing")).isNotEqualTo("Carryover");
        assertThat(String.valueOf(after.get("gpa"))).isEqualTo(String.valueOf(before.get("gpa")));
        assertThat((List<Map<String, Object>>) after.get("marks")).filteredOn(m -> w.xa1().equals(m.get("courseCode"))).singleElement()
                .satisfies(m -> assertThat(m).containsEntry("grade", "F").containsEntry("counted", true));
    }

    /** the student's row of the Senate broadsheet at the path given */
    private Map<String, Object> broadsheetRow(String office, String path, Student s) {
        Map<String, Object> sheet = ok(it.get(office, path));
        return ((List<Map<String, Object>>) sheet.get("rows")).stream().filter(r -> s.id().toString().equals(String.valueOf(r.get("studentId"))))
                .findFirst().orElseThrow(() -> new AssertionError("the student is not on " + path));
    }

    /** a row of the transfer template moving the student from programme A at 300 to programme B at 200, the ground UNDERPERFORMANCE */
    private Map<String, Object> bulkRow(Student s) {
        Map<String, Object> r = new HashMap<>();
        r.put("matric_no", s.matric());
        r.put("old_faculty", w.facA());
        r.put("old_dept", w.deptA());
        r.put("old_programme", w.pa());
        r.put("old_level", "300");
        r.put("new_faculty", w.facB());
        r.put("new_dept", w.deptB());
        r.put("new_programme", w.pb());
        r.put("new_level", "200");
        r.put("reason", "Weak results at 300 Level: the Senate moved the student");
        r.put("transfer_ground", "UNDERPERFORMANCE");
        return r;
    }
}
