package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * GET /api/v1/student/students/{id}/figures: the three figures an office's student page shows beside the record — the session's
 * school fees, the CGPA and the standing — as the same figures /portal gives (the dashboard the page used to read whole, 330–440
 * statements, to use these few fields of it), for the offices that read school fees; the offices that do not read them get the CGPA
 * and the standing and no fees; an unknown student is not found and a student is refused. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {"moaum.auth.hmac-secret=" + TestTokens.SECRET})
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"unchecked", "rawtypes"})
class StaffStudentFiguresIT {

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    private static String figures(UUID id) {
        return "/api/v1/student/students/" + id + "/figures";
    }

    @Test
    void theFiguresAreThoseOfThePortalReadWithoutTheDashboardAndTheFeesGoOnlyToTheOfficesThatReadThem() {
        ItSupport it = new ItSupport(port, jdbc, transactions);
        UUID student = it.student(it.freeSurname("ZZFIGS"), "C00023", null, it.freeNumber("MOAUM/FIG/86/", 6), 200);
        UUID another = it.student(it.freeSurname("ZZFIGT"), "C00023", null, it.freeNumber("MOAUM/FIG/86/", 6), 200);
        String bursar = ItSupport.token("bursar");
        // the session the page reads for the student (their dashboard's session), then a school-fees payment confirmed in it, so the
        // figures are not all zero
        String session = (String) it.get(bursar, "/api/v1/student/students/" + student + "/portal").getBody().get("session");
        assertThat(session).isNotBlank();
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no, note)
                VALUES (:st, :ses, :r, 'School fees ' || :ses, 40000, now() + interval '7 days', now(), gen_random_uuid(), 'INTERSWITCH', 'RCT-' || :r, 'staff figures test')
                """).param("st", student).param("ses", session)
                .param("r", "MOAUM-ITSF-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase()).update());

        ResponseEntity<Map> portal = it.get(bursar, "/api/v1/student/students/" + student + "/portal");
        ResponseEntity<Map> got = it.get(bursar, figures(student));
        assertThat(portal.getStatusCode().value()).as(String.valueOf(portal.getBody())).isEqualTo(200);
        assertThat(got.getStatusCode().value()).as(String.valueOf(got.getBody())).isEqualTo(200);

        // the same school-fees figures, the same CGPA and standing, the same session — and nothing of the rest of the dashboard
        Map<String, Object> pf = (Map<String, Object>) portal.getBody().get("fees");
        Map<String, Object> ff = (Map<String, Object>) got.getBody().get("fees");
        assertThat(ff).isNotNull();
        assertThat(ff.keySet()).containsExactlyInAnyOrder("session", "due", "paid", "balance", "hasArrears");
        for (String k : List.of("session", "due", "paid", "balance", "hasArrears")) {
            assertThat(String.valueOf(ff.get(k))).as("fees." + k).isEqualTo(String.valueOf(pf.get(k)));
        }
        assertThat(((Number) ff.get("paid")).doubleValue()).isEqualTo(40000.0);
        assertThat(got.getBody().get("session")).isEqualTo(portal.getBody().get("session"));
        assertThat(got.getBody().get("cgpa")).isEqualTo(portal.getBody().get("cgpa"));
        assertThat(got.getBody().get("standing")).isEqualTo(portal.getBody().get("standing"));
        assertThat(got.getBody().keySet()).isSubsetOf("session", "fees", "cgpa", "standing");
        assertThat(got.getBody()).doesNotContainKeys("windows", "gpa", "carryovers", "registration", "notices", "graduation", "academic", "name");

        // the offices that do not read school fees get the CGPA and the standing, the session, and no fees — as /portal gives them
        String library = ItSupport.token("library");
        ResponseEntity<Map> lf = it.get(library, figures(student));
        ResponseEntity<Map> lp = it.get(library, "/api/v1/student/students/" + student + "/portal");
        assertThat(lf.getStatusCode().value()).as(String.valueOf(lf.getBody())).isEqualTo(200);
        assertThat(lf.getBody()).doesNotContainKey("fees");
        assertThat(lp.getBody()).doesNotContainKey("fees");
        assertThat(lf.getBody().get("session")).isEqualTo(lp.getBody().get("session"));
        assertThat(lf.getBody().get("cgpa")).isEqualTo(lp.getBody().get("cgpa"));

        // a student with no payment: every figure is there, nothing paid
        ResponseEntity<Map> none = it.get(bursar, figures(another));
        assertThat(none.getStatusCode().value()).as(String.valueOf(none.getBody())).isEqualTo(200);
        assertThat(((Number) ((Map<String, Object>) none.getBody().get("fees")).get("paid")).doubleValue()).isZero();

        // an unknown student is not found; a student reads nothing of anyone's, their own included
        assertThat(it.get(bursar, figures(UUID.randomUUID())).getStatusCode().value()).isEqualTo(404);
        String studentToken = TestTokens.token(student, List.of("student"));
        assertThat(it.get(studentToken, figures(student)).getStatusCode().value()).isEqualTo(403);
        assertThat(it.get(studentToken, figures(another)).getStatusCode().value()).isEqualTo(403);
    }
}
