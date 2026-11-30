package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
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
 * A student's password reset by the Bursary's two offices, the Students Account Officer and the Bursar (30 November 2026), through the
 * door ICT Support resets on (V485): each finds a student anywhere in the University, reads the account (never a hash), and resets it
 * to the matriculation number (changed at the first sign-in, enforced by the server) or by a link, on no ticket (the policy's
 * ticket rule is ICT Support's own and stops neither), with a reason; the act is on the support ledger under the office that made it,
 * the student's sessions end, the student is told by the Bursary; a temporary password stays ICT Support's, and so does every other
 * door of the desk (the support record, tickets, the bulk reset, the level desk of the Bursar); the Registrar and Internal Audit have
 * no reset; the two offices read the resets the Bursary has made. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class BursaryPasswordResetIT {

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

    private static final String DESK = "/api/v1/helpdesk/support";

    private ResponseEntity<Map> reset(String token, UUID student, Map<String, Object> body) {
        return it.call(token, HttpMethod.POST, DESK + "/students/" + student + "/password", body);
    }

    private Map<String, Object> body(String method, String reason, Object... more) {
        Map<String, Object> m = new HashMap<>(Map.of("method", method, "reason", reason));
        for (int i = 0; i + 1 < more.length; i += 2) m.put(String.valueOf(more[i]), more[i + 1]);
        return m;
    }

    /** the desk's reset policy: switched on, the ticket rule as given, no hourly limit */
    private void policy(String head, String ticket) {
        Map<String, Object> b = new HashMap<>(Map.of("enabled", true, "unlockByDefault", true, "ticket", ticket,
                "statuses", List.of("ACTIVE", "PROBATION", "DEFERRED", "DORMANT", "GRADUATED")));
        b.put("hourly", null);
        b.put("alertDaily", null);
        ResponseEntity<Map> r = it.call(head, HttpMethod.PUT, "/api/v1/helpdesk/admin/settings/password-reset", b);
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
    }

    @Test
    void theStudentsAccountOfficerAndTheBursarResetAStudentsPasswordOnTheDeskIctSupportResetsOn() {
        int n = 10000 + new Random().nextInt(89999);
        String matricA = "MOAU/SC/BPR/26/" + n, matricB = "MOAU/ED/BPR/26/" + n;
        // two students of two faculties: the Bursary's offices reach every student
        UUID sa = it.student("ZZBPRA" + n, "C00023", "MOAUM/ADM/87/" + (800000 + n), matricA, 300);
        UUID sb = it.student("ZZBPRB" + n, "C00001", "MOAUM/ADM/87/" + (900000 + n), matricB, 200);
        UUID unmatriculated = it.student("ZZBPRC" + n, "C00023", "MOAUM/ADM/87/" + (700000 + n), null, 100);
        String matricC = "MOAU/SC/BPD/26/" + n;
        UUID sc = it.student("ZZBPRD" + n, "C00023", "MOAUM/ADM/87/" + (600000 + n), matricC, 300);
        UUID sao = it.person("ZZ-BPR-SAO-" + n, "ZZBPRSAO" + n);
        UUID bursar = it.person("ZZ-BPR-BURSAR-" + n, "ZZBPRBURSAR" + n);
        UUID headPerson = it.person("ZZ-BPR-HEAD-" + n, "ZZBPRHEAD" + n);
        String saoTok = TestTokens.token(sao, List.of("studentaccounts"));
        String bursarTok = TestTokens.token(bursar, List.of("bursar"));
        String head = TestTokens.token(headPerson, List.of("helpdeskhead"));
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO people.student_contact (student_id, phone, email, updated_at) VALUES (:s, '08022225555', :e, now())
                    ON CONFLICT (student_id) DO UPDATE SET email = EXCLUDED.email
                    """).param("s", sb).param("e", "zzbpr" + n + "@example.com").update();
            jdbc.sql("""
                    INSERT INTO people.student_contact (student_id, phone, email, updated_at) VALUES (:s, '08022226666', :e, now())
                    ON CONFLICT (student_id) DO UPDATE SET email = EXCLUDED.email
                    """).param("s", sc).param("e", "zzbprd" + n + "@example.com").update();
            return null;
        });
        // the desk's policy asks for a ticket on every reset to the default credential: it is ICT Support's rule, and the Bursary holds no queue
        policy(head, "REQUIRED");
        try {
            // ── the finder: every student, by the matriculation number, for both offices ──
            for (String tok : List.of(saoTok, bursarTok)) {
                ResponseEntity<Map> found = it.get(tok, DESK + "/students?q=" + matricA);
                assertThat(found.getStatusCode().value()).as(String.valueOf(found.getBody())).isEqualTo(200);
                assertThat(((Number) found.getBody().get("total")).intValue()).isGreaterThanOrEqualTo(1);
                assertThat(found.getBody().get("capabilities").toString()).contains("RESET_PASSWORD");
            }

            // ── the account as the desk reads it: never a hash; the Bursary's screen is told it is the Bursary's ──
            ResponseEntity<Map> state = it.get(saoTok, DESK + "/students/" + sa + "/password");
            assertThat(state.getStatusCode().value()).as(String.valueOf(state.getBody())).isEqualTo(200);
            assertThat(state.getBody()).containsEntry("eligible", true).containsEntry("mayReset", true).containsEntry("bursary", true).containsEntry("username", matricA);
            assertThat(String.valueOf(state.getBody())).doesNotContain("$2a$").doesNotContain("password_hash");
            // ICT Support's agents are not the Bursary's screen
            assertThat(it.get(head, DESK + "/students/" + sa + "/password").getBody()).containsEntry("bursary", false);

            // ── a reason in words; no matriculation number, no reset to it; a temporary password is ICT Support's ──
            assertThat(reset(saoTok, sa, body("DEFAULT", "forgot")).getBody().get("code")).isEqualTo("SUPPORT_REASON_SHORT");
            assertThat(reset(saoTok, sa, body("DEFAULT", "  ")).getStatusCode().value()).isEqualTo(400);
            assertThat(reset(saoTok, unmatriculated, body("DEFAULT", "Student forgot portal password")).getBody().get("code")).isEqualTo("RESET_NO_MATRIC");
            ResponseEntity<Map> temporary = reset(saoTok, sa, body("TEMPORARY", "Student forgot portal password"));
            assertThat(temporary.getStatusCode().value()).isEqualTo(422);
            assertThat(temporary.getBody().get("code")).isEqualTo("SUPPORT_RESET_METHOD");
            assertThat(jdbc.sql("SELECT count(*) FROM helpdesk.support_action WHERE student_id = :s").param("s", sa).query(Long.class).single()).isZero();

            // ── the Students Account Officer resets to the matriculation number; a ticket named is not taken ──
            ResponseEntity<Map> done = reset(saoTok, sa, body("DEFAULT", "Student forgot portal password; identity checked at the Bursary counter", "ticket", UUID.randomUUID().toString()));
            assertThat(done.getStatusCode().value()).as(String.valueOf(done.getBody())).isEqualTo(200);
            assertThat(done.getBody()).containsEntry("method", "DEFAULT_CREDENTIAL").containsEntry("alreadyDone", false);
            assertThat(String.valueOf(done.getBody()).toUpperCase()).doesNotContain(matricA);
            Map<String, Object> acc = jdbc.sql("SELECT must_change, support_reset_at IS NOT NULL AS by_support, password_hash = crypt(:m, password_hash) AS hash_is_number FROM iam.student_account WHERE student_id = :s")
                    .param("s", sa).param("m", matricA).query().singleRow();
            assertThat(acc).containsEntry("must_change", true).containsEntry("by_support", true).containsEntry("hash_is_number", false);
            Map<String, Object> row = jdbc.sql("SELECT action, method, ticket_id, agent_office, agent_id, reason FROM helpdesk.support_action WHERE student_id = :s AND action = 'PASSWORD_RESET'")
                    .param("s", sa).query().singleRow();
            assertThat(row).containsEntry("method", "DEFAULT_CREDENTIAL").containsEntry("agent_office", "studentaccounts").containsEntry("agent_id", sao);
            assertThat(row.get("ticket_id")).isNull();
            // a second click is the same reset
            assertThat(reset(saoTok, sa, body("DEFAULT", "Student forgot portal password; identity checked at the Bursary counter")).getBody()).containsEntry("alreadyDone", true);
            assertThat(jdbc.sql("SELECT count(*) FROM helpdesk.support_action WHERE student_id = :s AND action = 'PASSWORD_RESET'").param("s", sa).query(Long.class).single()).isEqualTo(1L);
            // the student signs in with the number and may do nothing but change it
            ResponseEntity<Map> signIn = it.anon(HttpMethod.POST, "/api/v1/student-auth/sign-in", Map.of("matricNo", matricA, "password", matricA));
            assertThat(signIn.getStatusCode().value()).as(String.valueOf(signIn.getBody())).isEqualTo(200);
            assertThat(signIn.getBody().get("mustChange")).isEqualTo(true);
            ResponseEntity<Map> gated = it.get(String.valueOf(signIn.getBody().get("token")), "/api/v1/me");
            assertThat(gated.getStatusCode().value()).isEqualTo(403);
            assertThat(gated.getBody().get("code")).isEqualTo("PASSWORD_CHANGE_REQUIRED");
            // the Bursar resets the same student again: the session the student holds is ended, in the Bursary's name
            String t1 = String.valueOf(signIn.getBody().get("token"));
            assertThat(it.get(t1, "/api/v1/iam/session").getStatusCode().is2xxSuccessful()).isTrue();
            it.db(() -> jdbc.sql("UPDATE iam.student_account SET support_reset_at = now() - interval '5 minutes' WHERE student_id = :s").param("s", sa).update());
            ResponseEntity<Map> second = reset(bursarTok, sa, body("DEFAULT", "Student locked out again; identity checked at the Bursary counter"));
            assertThat(second.getStatusCode().value()).as(String.valueOf(second.getBody())).isEqualTo(200);
            assertThat(((Number) second.getBody().get("sessionsEnded")).intValue()).isGreaterThanOrEqualTo(1);
            assertThat(it.get(t1, "/api/v1/iam/session").getStatusCode().value()).isEqualTo(401);
            assertThat(jdbc.sql("SELECT ended_reason FROM platform.session WHERE person_id = :s AND ended_at IS NOT NULL ORDER BY ended_at DESC LIMIT 1").param("s", sa).query(String.class).single())
                    .isEqualTo("password reset by the Bursary");

            // ── the Bursar resets by a link to the student's address, from the same door ──
            ResponseEntity<Map> link = reset(bursarTok, sb, body("LINK", "Student cannot reach the portal; asked at the Bursary counter"));
            assertThat(link.getStatusCode().value()).as(String.valueOf(link.getBody())).isEqualTo(200);
            assertThat(link.getBody()).containsEntry("method", "RESET_LINK");
            // the addresses come back masked: the desk never reads the student's whole address or phone
            assertThat(String.valueOf(link.getBody().get("sentTo"))).contains("@example.com").endsWith("5555").doesNotContain("zzbpr" + n);
            ResponseEntity<Map> bursarDefault = reset(bursarTok, sb, body("DEFAULT", "Student forgot portal password; identity checked at the Bursary counter"));
            assertThat(bursarDefault.getStatusCode().value()).as(String.valueOf(bursarDefault.getBody())).isEqualTo(200);
            assertThat(jdbc.sql("SELECT agent_office FROM helpdesk.support_action WHERE student_id = :s AND action = 'PASSWORD_RESET' ORDER BY at").param("s", sb).query(String.class).list())
                    .containsExactly("bursar", "bursar");
            assertThat(reset(bursarTok, sb, body("TEMPORARY", "Student forgot portal password")).getBody().get("code")).isEqualTo("SUPPORT_RESET_METHOD");
            // the student is told by the office that reset: the link's e-mail and SMS, and the notice of the reset to the default credential
            List<Map<String, Object>> told = jdbc.sql("SELECT channel, subject, body FROM platform.notice WHERE about_kind = 'student' AND about_id = :s ORDER BY created_at")
                    .param("s", sb).query().listOfRows();
            assertThat(told).anySatisfy(x -> {
                assertThat(x.get("subject")).isEqualTo("Your portal password was reset by the Bursary");
                assertThat(String.valueOf(x.get("body"))).startsWith("The Bursary reset your portal password");
            });
            assertThat(told).anySatisfy(x -> assertThat(String.valueOf(x.get("body"))).contains("initiated by the Bursary").contains("The Bursary never sees or sets your password"));
            assertThat(told).anySatisfy(x -> assertThat(String.valueOf(x.get("body"))).startsWith("MOAUM: The Bursary started your password reset"));
            assertThat(String.valueOf(told)).doesNotContain("initiated by ICT Support").doesNotContain("reset by ICT Support").doesNotContain("MOAUM: ICT Support");
            // ICT Support's own reset of a student is not the Bursary's: it is not in the Bursary's list
            ResponseEntity<Map> ict = reset(head, sc, body("LINK", "ICT Support resets this student by link, for the check"));
            assertThat(ict.getStatusCode().value()).as(String.valueOf(ict.getBody())).isEqualTo(200);

            // ── the resets the Bursary has made are read by its two offices and ICT Support's heads ──
            for (String tok : List.of(saoTok, bursarTok, head)) {
                ResponseEntity<List> recent = it.getList(tok, DESK + "/password-reset/bursary");
                assertThat(recent.getStatusCode().value()).isEqualTo(200);
                List<Map<String, Object>> rows = recent.getBody();
                assertThat(rows).extracting(x -> x.get("matric_no")).contains(matricA, matricB);
                assertThat(rows).extracting(x -> x.get("office")).contains("studentaccounts", "bursar");
                assertThat(rows).extracting(x -> x.get("matric_no")).doesNotContain(matricC);
                assertThat(String.valueOf(rows)).doesNotContain("$2a$");
            }

            // ── the Bursary holds this one act and not the rest of the desk ──
            for (String tok : List.of(saoTok, bursarTok)) {
                assertThat(it.get(tok, DESK + "/students/" + sa).getStatusCode().value()).isEqualTo(403);                       // the support record
                assertThat(it.call(tok, HttpMethod.POST, DESK + "/students/" + sa + "/tickets",
                        Map.of("category", "LOGIN", "subject", "Cannot sign in", "description", "The student cannot sign in")).getStatusCode().value()).isEqualTo(403);
                assertThat(it.call(tok, HttpMethod.POST, DESK + "/password-reset/bulk/preview", Map.of("studentIds", List.of(sa))).getStatusCode().value()).isEqualTo(403);
            }
            assertThat(it.get(bursarTok, DESK + "/students/" + sa + "/level").getStatusCode().value()).isEqualTo(403);           // the level desk is the Officer's, not the Bursar's
            // an unknown student is not found, never described
            assertThat(it.get(saoTok, DESK + "/students/" + UUID.randomUUID() + "/password").getStatusCode().value()).isEqualTo(404);
            assertThat(reset(bursarTok, UUID.randomUUID(), body("DEFAULT", "Student forgot portal password")).getStatusCode().value()).isEqualTo(404);

            // ── no other office resets: the Registrar, Internal Audit, a student ──
            for (String office : List.of("registrar", "audit", "deputyaudit", "academic")) {
                String tok = TestTokens.token(it.person("ZZ-BPR-" + office.toUpperCase() + "-" + n, "ZZBPR" + office.toUpperCase() + n), List.of(office));
                assertThat(it.get(tok, DESK + "/students?q=" + matricA).getStatusCode().value()).as(office).isEqualTo(403);
                assertThat(it.get(tok, DESK + "/students/" + sa + "/password").getStatusCode().value()).as(office).isEqualTo(403);
                assertThat(reset(tok, sa, body("DEFAULT", "Student forgot portal password")).getStatusCode().value()).as(office).isEqualTo(403);
                assertThat(it.get(tok, DESK + "/password-reset/bursary").getStatusCode().value()).as(office).isEqualTo(403);
            }
            assertThat(it.get(TestTokens.token(sa, List.of("student")), DESK + "/password-reset/bursary").getStatusCode().value()).isEqualTo(403);

            // ── a person who holds the Bursar's office and acts in another is not admitted on its strength; acting as the Bursar, they are ──
            String both = TestTokens.token(it.person("ZZ-BPR-BOTH-" + n, "ZZBPRBOTH" + n), List.of("registrar", "bursar"));
            assertThat(it.get(both, DESK + "/students/" + sa + "/password").getBody().get("code")).isEqualTo("SUPPORT_CAPABILITY");
            assertThat(reset(both, sa, body("DEFAULT", "Student forgot portal password")).getBody().get("code")).isEqualTo("SUPPORT_CAPABILITY");
            ResponseEntity<Map> acting = it.callWith(both, HttpMethod.GET, DESK + "/students/" + sa + "/password", null, Map.of("X-Active-Office", "bursar"));
            assertThat(acting.getStatusCode().value()).as(String.valueOf(acting.getBody())).isEqualTo(200);
            assertThat(acting.getBody()).containsEntry("bursary", true);
        } finally {
            policy(head, "OPTIONAL");
        }
    }
}
