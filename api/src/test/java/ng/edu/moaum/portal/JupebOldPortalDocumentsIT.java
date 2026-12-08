package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Base64;
import java.util.LinkedHashMap;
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
 * V814, through the API: a JUPEB student uploaded from the old portal uploads their own passport photograph and documents, as an
 * applicant of this portal does, and the JUPEB Office verifies them. The identity card waits on the photograph and then opens; a
 * document the Office has verified is not undone by an upload (JUPEB_DOCUMENT_VERIFIED) until the Office asks for a replacement; a
 * student of this portal after admission and a withdrawn old-portal student are refused as before. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class JupebOldPortalDocumentsIT {

    static final String WINDOW = "JUPEB_APPLICATION";
    static final byte[] PDF = "%PDF-1.4\n% a JUPEB test document\n%%EOF\n".getBytes();
    static final byte[] PNG = JupebIT.PNG;

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    String ict = ItSupport.token("ict");
    String office;
    String session;
    String tag;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        office = TestTokens.token(it.person("ZZJUPEB813-OFFICER", "ZZJUPEB813OFFICER"), List.of("jupeb"));
        session = jdbc.sql("SELECT jupeb.current_session()").query(String.class).single();
        tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        clean();
    }

    @AfterEach
    void tearDown() {
        clean();
    }

    /** the application window as every other run expects it: closed (its default) */
    private void clean() {
        it.db(() -> {
            jdbc.sql("DELETE FROM policy.portal_window_event WHERE window_type = :t AND session = :s").param("t", WINDOW).param("s", session).update();
            jdbc.sql("DELETE FROM policy.portal_window WHERE window_type = :t AND session = :s").param("t", WINDOW).param("s", session).update();
            return null;
        });
    }

    private static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private static String code(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(422);
        return String.valueOf(r.getBody().get("code"));
    }

    private static Map<String, Object> doc(String name, String type, byte[] bytes) {
        return Map.of("filename", name, "contentType", type, "base64", Base64.getEncoder().encodeToString(bytes));
    }

    private static Map<String, Object> line(Map<String, Object> me, String kind, Integer sitting) {
        return ((List<Map<String, Object>>) me.get("documents")).stream()
                .filter(d -> kind.equals(d.get("kind")) && (sitting == null ? d.get("sitting") == null : sitting.equals(d.get("sitting")))).findFirst().orElseThrow();
    }

    private List<String> events(String token) {
        return ((List<Map<String, Object>>) ok(it.get(token, "/api/v1/jupeb/me")).get("events")).stream().map(e -> String.valueOf(e.get("kind"))).toList();
    }

    /** a student uploaded from the old portal who has signed in and chosen a password; returns the application number and the token */
    private String[] oldPortalStudent(String suffix) {
        String appNo = "S0" + tag + suffix;
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("rows", List.of(Map.of("row", 2, "appNo", appNo, "firstName", "Ada", "surname", "Zzthirteen", "sex", "Female", "phone", "08031118130",
                "state", "Benue", "dob", "1/2/2006", "email", "zzold813" + suffix + "." + tag.toLowerCase() + "@example.com")));
        in.put("session", session);
        in.put("dayFirst", true);
        in.put("commit", true);
        in.put("fileName", "old-portal-v813.xlsx");
        in.put("emailLinks", false);
        assertThat(((Number) ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/old-portal-students/import", in)).get("applied")).intValue()).isEqualTo(1);
        String token = String.valueOf(ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/sign-in", Map.of("identifier", appNo, "password", appNo))).get("token"));
        ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/password", Map.of("currentPassword", appNo, "newPassword", "ZzOldPortal813!")));
        return new String[] { appNo, token };
    }

    /** the JUPEB Office's applications of JUPEB's current session (the list's own default), filtered */
    private List<String> listed(String query) {
        return ((List<Map<String, Object>>) ok(it.get(office, "/api/v1/jupeb/office/applications?size=500&" + query)).get("rows"))
                .stream().map(r -> String.valueOf(r.get("application_no"))).toList();
    }

    private UUID idOf(String appNo) {
        return jdbc.sql("SELECT id FROM jupeb.application WHERE application_no = :n").param("n", appNo).query(UUID.class).single();
    }

    @Test
    void aStudentFromTheOldPortalUploadsTheirPassportAndDocumentsAndTheOfficeVerifiesThem() {
        String[] s = oldPortalStudent("813001");
        String token = s[1];
        UUID app = idOf(s[0]);

        // nothing on file, every line the record asks for open to upload; the card waits on the photograph and says where to put it
        Map<String, Object> me = ok(it.get(token, "/api/v1/jupeb/me"));
        assertThat(me.get("state")).isEqualTo("STUDENT");
        assertThat((List<Map<String, Object>>) me.get("documents")).hasSize(5).allSatisfy(d -> {
            assertThat(d.get("old_portal_open")).as(String.valueOf(d)).isEqualTo(true);
            assertThat(d.get("filename")).isNull();
        });
        ResponseEntity<Map> noPhoto = it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/id-card", Map.of());
        assertThat(code(noPhoto)).isEqualTo("JUPEB_ID_CARD_PHOTO");
        assertThat(String.valueOf(noPhoto.getBody())).contains("Documents page");

        // the Office's list finds them: no passport photograph yet, nothing to verify
        assertThat(listed("owes=NO_PASSPORT&q=" + s[0])).contains(s[0]);
        assertThat(listed("owes=DOCUMENTS_TO_VERIFY&q=" + s[0])).doesNotContain(s[0]);

        // the passport photograph, then the four documents, each taken and waiting for the Office
        me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("passport.png", "image/png", PNG)));
        assertThat(listed("owes=NO_PASSPORT&q=" + s[0])).doesNotContain(s[0]);
        assertThat(listed("owes=DOCUMENTS_TO_VERIFY&q=" + s[0])).contains(s[0]);
        assertThat(line(me, "PASSPORT", null).get("status")).isEqualTo("UPLOADED");
        assertThat(line(me, "PASSPORT", null).get("filename")).isEqualTo("passport.png");
        assertThat(ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/id-card", Map.of())).get("code")).isNotNull();
        for (String k : List.of("NIN", "BIRTH_CERTIFICATE", "STATE_OF_ORIGIN")) {
            me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/" + k, doc(k.toLowerCase() + ".pdf", "application/pdf", PDF)));
        }
        me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/OLEVEL_RESULT?sitting=1", doc("waec.pdf", "application/pdf", PDF)));
        assertThat((List<Map<String, Object>>) me.get("documents")).allSatisfy(d -> assertThat(d.get("status")).as(String.valueOf(d)).isEqualTo("UPLOADED"));
        assertThat(events(token)).contains("DOCUMENT_UPLOADED");
        // the same file again is a replacement of an upload nobody has verified: allowed, and said
        me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("passport2.png", "image/png", PNG)));
        assertThat(line(me, "PASSPORT", null).get("filename")).isEqualTo("passport2.png");
        assertThat(jdbc.sql("SELECT count(*) FROM jupeb.application_event WHERE application_id = :a AND kind = 'DOCUMENT_UPLOADED' AND note LIKE '%uploaded again%'")
                .param("a", app).query(Integer.class).single()).isEqualTo(1);

        // the file must be what it says it is, the passport an image — as for every applicant
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("p.pdf", "application/pdf", PDF)))).isEqualTo("JUPEB_DOC_TYPE");
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/NIN", doc("nin.pdf", "application/pdf", PNG)))).isEqualTo("JUPEB_DOC_TYPE");
        // a second O'Level sitting the record does not declare is not a line of the list
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/OLEVEL_RESULT?sitting=2", doc("neco.pdf", "application/pdf", PDF)))).isEqualTo("JUPEB_DOC_SITTING");
        // nothing is removed by a student after admission, as before
        assertThat(code(it.call(token, HttpMethod.DELETE, "/api/v1/jupeb/me/documents/PASSPORT", null))).isEqualTo("JUPEB_NOT_EDITABLE");

        // the Office verifies the passport: the upload no longer replaces it, and only that line closes
        ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/documents/PASSPORT/review", Map.of("status", "VERIFIED")));
        me = ok(it.get(token, "/api/v1/jupeb/me"));
        assertThat(line(me, "PASSPORT", null).get("old_portal_open")).isEqualTo(false);
        assertThat(line(me, "NIN", null).get("old_portal_open")).isEqualTo(true);
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("passport3.png", "image/png", PNG)))).isEqualTo("JUPEB_DOCUMENT_VERIFIED");
        assertThat(line(ok(it.get(token, "/api/v1/jupeb/me")), "PASSPORT", null).get("filename")).isEqualTo("passport2.png");
        // the Office asks for a replacement: the student uploads again, and it waits for the Office once more
        ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/documents/PASSPORT/review",
                Map.of("status", "REPLACEMENT_REQUIRED", "note", "The photograph is too dark; upload a clear one.")));
        me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("passport3.png", "image/png", PNG)));
        assertThat(line(me, "PASSPORT", null).get("status")).isEqualTo("UPLOADED");
        assertThat(line(me, "PASSPORT", null).get("filename")).isEqualTo("passport3.png");
    }

    @Test
    void thePassportTheOfficeLoadedFromTheOldPortalStaysUntilTheOfficeAsksForAnother() {
        String[] s = oldPortalStudent("813002");
        UUID app = idOf(s[0]);
        // the old portal's passports are loaded by the Office as VERIFIED, the way the passport loader holds them
        it.db(() -> jdbc.sql("""
                INSERT INTO jupeb.document (application_id, kind, filename, content_type, size_bytes, status, review_note, reviewed_at)
                VALUES (:a, 'PASSPORT', 'old.jpg', 'image/jpeg', 10, 'VERIFIED', 'From the old portal', now())
                """).param("a", app).update());
        Map<String, Object> me = ok(it.get(s[1], "/api/v1/jupeb/me"));
        assertThat(line(me, "PASSPORT", null).get("old_portal_open")).isEqualTo(false);
        assertThat(line(me, "NIN", null).get("old_portal_open")).isEqualTo(true);
        assertThat(code(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("mine.png", "image/png", PNG)))).isEqualTo("JUPEB_DOCUMENT_VERIFIED");
        // and the card is drawn from it at once: the photograph is on file
        assertThat(ok(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/id-card", Map.of())).get("code")).isNotNull();
    }

    /** the student may replace what nobody has verified, so the Office's decision names the file it was made on: one made on a file since
     *  replaced is refused (JUPEB_DOCUMENT_CHANGED) and changes nothing; made on the file that stands it is recorded */
    @Test
    void aDecisionIsMadeOnTheFileTheOfficerSaw() {
        String[] s = oldPortalStudent("813004");
        UUID app = idOf(s[0]);
        String review = "/api/v1/jupeb/office/applications/" + app + "/documents/PASSPORT/review";
        ok(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("a.png", "image/png", PNG)));
        // the officer opens the record: file A, with the time it was uploaded
        String seenA = String.valueOf(line(ok(it.get(office, "/api/v1/jupeb/office/applications/" + app)), "PASSPORT", null).get("uploaded_at"));
        assertThat(seenA).isNotEqualTo("null");
        // the student puts file B in its place before the officer decides
        ok(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("b.png", "image/png", PNG)));
        // a verification, and a request to replace, made on file A are both refused and change nothing
        ResponseEntity<Map> late = it.call(office, HttpMethod.POST, review, Map.of("status", "VERIFIED", "seen", seenA));
        assertThat(code(late)).isEqualTo("JUPEB_DOCUMENT_CHANGED");
        assertThat(code(it.call(office, HttpMethod.POST, review, Map.of("status", "REPLACEMENT_REQUIRED", "note", "Too dark.", "seen", seenA)))).isEqualTo("JUPEB_DOCUMENT_CHANGED");
        Map<String, Object> mine = ok(it.get(s[1], "/api/v1/jupeb/me"));
        assertThat(line(mine, "PASSPORT", null).get("status")).isEqualTo("UPLOADED");
        assertThat(line(mine, "PASSPORT", null).get("filename")).isEqualTo("b.png");
        // the record now shows file B; a decision on it stands, and the student can no longer replace it
        String seenB = String.valueOf(line(ok(it.get(office, "/api/v1/jupeb/office/applications/" + app)), "PASSPORT", null).get("uploaded_at"));
        assertThat(seenB).isNotEqualTo(seenA);
        ok(it.call(office, HttpMethod.POST, review, Map.of("status", "VERIFIED", "seen", seenB)));
        assertThat(line(ok(it.get(s[1], "/api/v1/jupeb/me")), "PASSPORT", null).get("status")).isEqualTo("VERIFIED");
        assertThat(code(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("c.png", "image/png", PNG)))).isEqualTo("JUPEB_DOCUMENT_VERIFIED");
        // a decision that names no file is as it always was; a document that is not on file is not found
        ok(it.call(office, HttpMethod.POST, review, Map.of("status", "UNDER_REVIEW")));
        assertThat(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/documents/NIN/review", Map.of("status", "VERIFIED", "seen", seenB))
                .getStatusCode().value()).isEqualTo(404);
    }

    @Test
    void nobodyElseUploadsByThisRule() {
        // a withdrawn old-portal student
        String[] s = oldPortalStudent("813003");
        it.db(() -> jdbc.sql("UPDATE jupeb.application SET state = 'WITHDRAWN', withdrawn_at = now() WHERE id = :a").param("a", idOf(s[0])).update());
        assertThat(line(ok(it.get(s[1], "/api/v1/jupeb/me")), "PASSPORT", null).get("old_portal_open")).isEqualTo(false);
        assertThat(code(it.call(s[1], HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("p.png", "image/png", PNG)))).isEqualTo("JUPEB_NOT_EDITABLE");

        // an applicant of this portal, once the Office holds the application: the door is as it was
        ok(it.call(ict, HttpMethod.POST, "/api/v1/portal-windows/" + WINDOW, Map.of("session", session, "action", "OPEN")));
        String email = "zzportal813." + tag.toLowerCase() + "@example.com";
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("surname", "Zzportal");
        form.put("firstName", "Candidate");
        form.put("sex", "F");
        form.put("dob", "2008-03-14");
        form.put("nin", "2" + String.format("%010d", Math.abs(email.hashCode()) % 1_000_000_000L));
        form.put("email", email);
        form.put("phone", "08031238130");
        form.put("password", "Jupeb2026!pt");
        form.put("stream", "Science");
        Map<String, Object> applied = ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/apply", form));
        Map<String, Object> signed = ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/sign-in", Map.of("identifier", String.valueOf(applied.get("application_no")), "password", "Jupeb2026!pt")));
        String me = String.valueOf(signed.get("token"));
        UUID app = UUID.fromString(String.valueOf(signed.get("applicationId")));
        it.db(() -> jdbc.sql("UPDATE jupeb.application SET state = 'ADMITTED' WHERE id = :a").param("a", app).update());
        Map<String, Object> mine = ok(it.get(me, "/api/v1/jupeb/me"));
        assertThat((List<Map<String, Object>>) mine.get("documents")).allSatisfy(d -> assertThat(d.get("old_portal_open")).as(String.valueOf(d)).isEqualTo(false));
        assertThat(code(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("p.png", "image/png", PNG)))).isEqualTo("JUPEB_NOT_EDITABLE");
    }
}
