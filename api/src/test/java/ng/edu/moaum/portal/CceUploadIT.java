package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Random;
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
 * V790 through the API: the part-time students of the Centre for Continuing Education, uploaded on Records → Migrate from Old Portal.
 * The Student biography tab files a student whose row says CCE as CCE and part-time (it filed every one UTME, so the CCE desk counted none);
 * the CCE desk's list counts them, and says how many sit in other sessions; a student the old upload filed UTME is re-filed by a row that
 * states CCE when the Registry (or the Academic Office) uploads it — another office's upload leaves the student as filed, the preview saying so.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
class CceUploadIT {

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    String tag;
    String registrar;
    String academic;
    final String ict = ItSupport.token("ict");
    String programme;
    String fresh;
    String wrong;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        tag = Integer.toString(new Random().nextInt(900_000) + 100_000);
        registrar = TestTokens.token(it.person("ZZCCEUP-REG-" + tag, "ZZCCEUPREG"), List.of("registrar"));
        academic = TestTokens.token(it.person("ZZCCEUP-ACA-" + tag, "ZZCCEUPACA"), List.of("academic"));
        programme = it.db(() -> jdbc.sql("SELECT code FROM ref.programme WHERE category = 'UNDER GRADUATE' AND NOT coalesce(archived, false) AND final_level = 400 ORDER BY code LIMIT 1")
                .query(String.class).single());
        fresh = "BSU/CCE/PT/ZZ/59/" + tag + "1";
        wrong = "BSU/CCE/PT/ZZ/59/" + tag + "2";
        // a student as the old biography upload made them: UTME and full-time
        it.db(() -> jdbc.sql("""
                INSERT INTO people.student (id, matric_no, surname, other_names, programme_code, entry_mode, study_mode, entry_session,
                                            entry_level, current_level, status, matriculated_at)
                VALUES (gen_random_uuid(), :m, :s, 'Invented', :p, 'UTME', 'FULL_TIME', '2022/2023', 100, 200, 'ACTIVE', now())
                """).param("m", wrong).param("s", "ZZCCEUP" + tag).param("p", programme).update());
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private Map<String, Object> row(String matric, String name) {
        return Map.of("matric", matric, "surname", "ZZCCEUP" + tag, "otherNames", name, "programme", programme, "entryMode", "CCE", "entrySession", "2022/2023", "level", "200");
    }

    private String filed(String matric) {
        return it.db(() -> jdbc.sql("SELECT entry_mode || '/' || study_mode FROM people.student WHERE matric_no = :m").param("m", matric).query(String.class).single());
    }

    @SuppressWarnings("unchecked")
    @Test
    void aCceStudentUploadedOnTheBiographyTabIsFiledCceAndCounted() {
        // a new student, uploaded by ICT (any migrating office files a new student): CCE and part-time
        ok(it.call(ict, HttpMethod.POST, "/api/v1/results/legacy/biodata", Map.of("rows", List.of(row(fresh, "Invented")))));
        assertThat(filed(fresh)).isEqualTo("CCE/PART_TIME");

        // the CCE desk counts them: the list of every session finds the student, and says how many CCE students the register holds
        Map<String, Object> list = ok(it.get(academic, "/api/v1/cce/students?session=&q=" + fresh));
        assertThat(((List<Map<String, Object>>) list.get("rows"))).extracting(r -> r.get("matric_no")).containsExactly(fresh);
        assertThat(((Number) list.get("everySession")).intValue()).isGreaterThanOrEqualTo(1);
        // the list of a session in which they were not admitted is empty, and the page is told the register holds more elsewhere
        Map<String, Object> other = ok(it.get(academic, "/api/v1/cce/students?session=1999/2000&q=" + fresh));
        assertThat(((List<Object>) other.get("rows"))).isEmpty();
        assertThat(((Number) other.get("everySession")).intValue()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void aMatriculationNumberOfTheCceSeriesAloneFilesAStudentCce() {
        // the file says UTME (as the old portal's export did) and the number is the Centre's: BSU/CCE/PT/<department>/<yy>/<number>
        String series = "BSU/CCE/PT/ZZ/59/" + tag + "3";
        Map<String, Object> utmeRow = Map.of("matric", series, "surname", "ZZCCEUP" + tag, "otherNames", "Invented", "programme", programme, "entryMode", "UTME", "entrySession", "2022/2023", "level", "200");
        ok(it.call(ict, HttpMethod.POST, "/api/v1/results/legacy/biodata", Map.of("rows", List.of(utmeRow))));
        assertThat(filed(series)).isEqualTo("CCE/PART_TIME");
        // an ordinary number with the same UTME row stays UTME
        String plain = "BSU/ZZ/59/" + tag + "4";
        ok(it.call(ict, HttpMethod.POST, "/api/v1/results/legacy/biodata", Map.of("rows", List.of(Map.of("matric", plain, "surname", "ZZCCEUP" + tag, "otherNames", "Invented", "programme", programme,
                "entryMode", "UTME", "entrySession", "2022/2023", "level", "200")))));
        assertThat(filed(plain)).isEqualTo("UTME/FULL_TIME");
    }

    @SuppressWarnings("unchecked")
    @Test
    void aStudentTheOldUploadFiledUtmeIsRefiledOnlyByTheRegistryOrTheAcademicOffice() {
        // ICT's upload: the student stays as filed, nothing is skipped, and the preview names the student and the reason
        Map<String, Object> preview = ok(it.call(ict, HttpMethod.POST, "/api/v1/results/legacy/biodata/preview", Map.of("rows", List.of(row(wrong, "Invented")))));
        assertThat(((Number) preview.get("cceHeld")).intValue()).isEqualTo(1);
        assertThat(((Number) preview.get("modeChanged")).intValue()).isZero();
        Map<String, Object> held = ((List<Map<String, Object>>) preview.get("changes")).get(0);
        assertThat(held.get("field")).isEqualTo("entry mode held");
        assertThat((String) held.get("to")).contains("only the Academic Office or the Registry");
        Map<String, Object> done = ok(it.call(ict, HttpMethod.POST, "/api/v1/results/legacy/biodata", Map.of("rows", List.of(row(wrong, "Invented")))));
        assertThat(((Number) done.get("skipped")).intValue()).isZero();
        assertThat(filed(wrong)).isEqualTo("UTME/FULL_TIME");

        // the Registry's preview counts it as a change, and its upload re-files the student; the position follows the route
        Map<String, Object> mine = ok(it.call(registrar, HttpMethod.POST, "/api/v1/results/legacy/biodata/preview", Map.of("rows", List.of(row(wrong, "Invented")))));
        assertThat(((Number) mine.get("modeChanged")).intValue()).isEqualTo(1);
        assertThat(((Number) mine.get("cceHeld")).intValue()).isZero();
        ok(it.call(registrar, HttpMethod.POST, "/api/v1/results/legacy/biodata", Map.of("rows", List.of(row(wrong, "Invented")))));
        assertThat(filed(wrong)).isEqualTo("CCE/PART_TIME");
        assertThat(it.db(() -> jdbc.sql("""
                SELECT p.duration_years FROM people.academic_position p JOIN people.student s ON s.id = p.student_id WHERE s.matric_no = :m
                """).param("m", wrong).query(Integer.class).single())).isEqualTo(
                it.db(() -> jdbc.sql("SELECT default_duration_years FROM policy.study_route WHERE code = 'CCE'").query(Integer.class).single()));
    }
}
