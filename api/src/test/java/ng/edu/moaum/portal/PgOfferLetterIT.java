package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import javax.imageio.ImageIO;

import ng.edu.moaum.portal.shared.FileStore;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * V800 — the postgraduate offer letter signed by the Secretary of the Postgraduate School, through the API. The Secretary names a
 * made-up signatory on the School's Offer letter page (a new version of the letter's template) and uploads that signatory's signature
 * (a transparent 1057 × 350 PNG, kept as the 800 × 265 JPEG on white the letter draws); the applicant who accepted the offer, and the
 * PG student the application became, open their letter and it carries the template in force (the name, the title, the notes) and the
 * signature. A Head of Department and an applicant may neither read nor change the settings, the Bursar only reads them; the School may not use the Registry's door, nor name
 * the undergraduate letter's signatory, nor upload over a signatory the letter no longer names; an applicant who has not accepted gets
 * no letter. The Dean removes the signature and the letter carries none. Needs DATABASE_URL. The University's real signature is never
 * used here: the image is drawn.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class PgOfferLetterIT {

    static final String BASE = "/api/v1/pg/offer-letter";

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    CountingStore store;

    /** an object store in memory, on (as S3 is on AWS), counting what is put in it: a refused upload must put nothing */
    static final class CountingStore implements FileStore {
        final Map<String, byte[]> objects = new ConcurrentHashMap<>();
        final AtomicInteger puts = new AtomicInteger();

        @Override
        public boolean enabled() {
            return true;
        }

        @Override
        public void put(String key, byte[] bytes, String contentType) {
            puts.incrementAndGet();
            objects.put(key, bytes);
        }

        @Override
        public byte[] get(String key) {
            byte[] b = objects.get(key);
            if (b == null) throw new IllegalStateException("no such key " + key);
            return b;
        }

        @Override
        public void delete(String key) {
            objects.remove(key);
        }
    }

    @TestConfiguration
    static class Store {
        @Bean
        @Primary
        CountingStore countingStore() {
            return new CountingStore();
        }
    }

    /** a signature drawn on a transparent background: a few strokes in blue-black ink, a dot placed at random so each run's file is its own */
    static byte[] drawnPng(int w, int h) throws Exception {
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = img.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(new Color(40, 40, 160));
        g.setStroke(new BasicStroke(6));
        int[] xs = new int[9];
        int[] ys = new int[9];
        for (int i = 0; i < 9; i++) {
            xs[i] = w / 10 + i * w / 10;
            ys[i] = i % 2 == 0 ? h * 3 / 4 : h / 4;
        }
        g.drawPolyline(xs, ys, 9);
        g.fillRect(w / 2 + new Random().nextInt(w / 4), h / 2, 5, 5);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }

    @Test
    void theSchoolSetsWhoSignsTheOfferLetterAndTheSignatureTheLetterPrints() throws Exception {
        ItSupport it = new ItSupport(port, jdbc, transactions);
        int year = it.freeYear(9930, 9959);
        String session = year + "/" + (year + 1);
        it.session(session, year);
        String tag = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String signatory = "ZZ PG Secretary " + tag;
        UUID accepted = UUID.randomUUID(), waiting = UUID.randomUUID(), app = UUID.randomUUID();
        int no = new Random().nextInt(900_000) + 100_000;
        String acceptedNo = String.format("PG/80/%06d", no), waitingNo = String.format("PG/80/%06d", no == 999_999 ? 100_000 : no + 1);
        UUID student = it.student("ZZPGOFFER" + tag, "C00023", String.format("MOAUM/ADM/80/%06d", new Random().nextInt(1_000_000)), null, 800);
        it.db(() -> {
            for (UUID a : List.of(accepted, waiting)) {
                jdbc.sql("INSERT INTO admissions.pg_applicant (id, session, surname, other_names, email, phone, password_hash) VALUES (:id, :s, :sn, 'Offer Person', :e, '08060000000', crypt('x', gen_salt('bf', 12)))")
                        .param("id", a).param("s", session).param("sn", "ZZPGOFFER-" + tag).param("e", "pg-offer-" + a.toString().substring(0, 8) + "@example.test").update();
            }
            jdbc.sql("""
                    INSERT INTO admissions.pg_application (id, applicant_id, session, application_no, programme_code, entry_level, state, acceptance_confirmed_at, student_id)
                    VALUES (:id, :ap, :s, :no, 'C00023', 800, 'ADMITTED', now(), :st)
                    """).param("id", app).param("ap", accepted).param("s", session).param("no", acceptedNo).param("st", student).update();
            return jdbc.sql("INSERT INTO admissions.pg_application (applicant_id, session, application_no, programme_code, entry_level, state) VALUES (:ap, :s, :no, 'C00023', 800, 'SUBMITTED')")
                    .param("ap", waiting).param("s", session).param("no", waitingNo).update();
        });
        String applicant = TestTokens.token(accepted, List.of("applicant"));
        String studentToken = TestTokens.token(student, List.of("student"));
        String secretary = ItSupport.token("pgsecretary");
        String dean = ItSupport.token("pgschool");
        String bursar = ItSupport.token("bursar");

        // the settings: read by the School and by the offices that read the templates (the Bursar among them), not by a Head of
        // Department or an applicant; changed by none of those
        Map<String, Object> before = it.get(secretary, BASE).getBody();
        Map<String, Object> tplBefore = (Map<String, Object>) before.get("template");
        assertThat(tplBefore.get("title")).isEqualTo("CONFIRMATION OF OFFER OF ADMISSION:");
        assertThat(it.get(bursar, BASE).getStatusCode().value()).isEqualTo(200);
        assertThat(it.get(ItSupport.token("hod"), BASE).getStatusCode().value()).isEqualTo(403);
        assertThat(it.get(applicant, BASE).getStatusCode().value()).isEqualTo(403);
        assertThat(it.call(bursar, HttpMethod.PUT, BASE + "/signatory", Map.of("name", signatory, "title", "Secretary")).getStatusCode().value()).isEqualTo(403);

        // the School may not put the undergraduate letter's signatory on its letter: that signature is the Registry's
        String ug = jdbc.sql("SELECT signatory_name FROM credentials.document_template WHERE kind = 'ADMISSION_LETTER' AND active ORDER BY version DESC LIMIT 1").query(String.class).single();
        ResponseEntity<Map> taken = it.call(secretary, HttpMethod.PUT, BASE + "/signatory", Map.of("name", ug, "title", "Secretary, Postgraduate School"));
        assertThat(taken.getStatusCode().value()).as(String.valueOf(taken.getBody())).isEqualTo(422);
        assertThat(taken.getBody()).containsEntry("code", "PG_LETTER_SIGNATORY_TAKEN");

        // the Secretary names the signatory: a new version of the template in force
        ResponseEntity<Map> named = it.call(secretary, HttpMethod.PUT, BASE + "/signatory", Map.of("name", "  " + signatory + " ", "title", "Secretary, Postgraduate School"));
        assertThat(named.getStatusCode().value()).as(String.valueOf(named.getBody())).isEqualTo(200);
        Map<String, Object> tpl = (Map<String, Object>) named.getBody().get("template");
        assertThat(tpl).containsEntry("signatoryName", signatory).containsEntry("signatoryTitle", "Secretary, Postgraduate School")
                .containsEntry("version", ((Number) tplBefore.get("version")).intValue() + 1).containsEntry("notes", tplBefore.get("notes"));
        assertThat((Map<String, Object>) named.getBody().get("signature")).containsEntry("hasSignature", false);
        assertThat(named.getBody()).containsEntry("schoolMayChangeSignature", true);

        // the letter names them, with no signature yet; an applicant who has not accepted gets no letter
        Map<String, Object> letter = it.get(applicant, "/api/v1/pg/me/offer-letter").getBody();
        assertThat((Map<String, Object>) letter.get("template")).containsEntry("signatory_name", signatory).containsEntry("signatory_title", "Secretary, Postgraduate School");
        assertThat(letter).doesNotContainKey("signature").containsEntry("applicationNo", acceptedNo).containsKey("offerCode").doesNotContainKey("email");
        ResponseEntity<Map> notYet = it.get(TestTokens.token(waiting, List.of("applicant")), "/api/v1/pg/me/offer-letter");
        assertThat(notYet.getStatusCode().value()).isEqualTo(422);
        assertThat(notYet.getBody()).containsEntry("code", "PG_OFFER_NOT_YET");

        // the signature: not through the Registry's door; not for a signatory the letter no longer names; then uploaded
        String png = Base64.getEncoder().encodeToString(drawnPng(1057, 350));
        assertThat(it.call(secretary, HttpMethod.PUT, "/api/v1/documents/signatures", Map.of("name", signatory, "filename", "sig.png", "contentBase64", png))
                .getStatusCode().value()).isEqualTo(403);
        ResponseEntity<Map> stale = it.call(secretary, HttpMethod.PUT, BASE + "/signature", Map.of("name", "Someone Else " + tag, "filename", "sig.png", "contentBase64", png));
        assertThat(stale.getStatusCode().value()).isEqualTo(422);
        assertThat(stale.getBody()).containsEntry("code", "PG_LETTER_SIGNATORY_CHANGED");
        ResponseEntity<Map> up = it.call(secretary, HttpMethod.PUT, BASE + "/signature", Map.of("name", signatory, "filename", "sig.png", "contentBase64", png));
        assertThat(up.getStatusCode().value()).as(String.valueOf(up.getBody())).isEqualTo(200);
        Map<String, Object> sig = (Map<String, Object>) up.getBody().get("signature");
        assertThat(sig).containsEntry("hasSignature", true).containsEntry("version", 1).containsEntry("setOffice", "pgsecretary");
        // the address names the signatory and the version (two signatories' first uploads are both version 1)
        assertThat(String.valueOf(sig.get("signatureUrl"))).startsWith(BASE + "/signature/image?name=").endsWith("&v=1");
        assertThat(store.puts.get()).as("the image as uploaded and the JPEG the letter prints, in the store").isGreaterThanOrEqualTo(2);

        // the image at the School's door, as the letter prints it; not to a Head of Department or an applicant
        ResponseEntity<byte[]> image = it.getBytesWith(dean, BASE + "/signature/image?format=jpeg", Map.of());
        assertThat(image.getStatusCode().value()).isEqualTo(200);
        assertThat(String.valueOf(image.getHeaders().getContentType())).isEqualTo("image/jpeg");
        BufferedImage printed = ImageIO.read(new ByteArrayInputStream(image.getBody()));
        assertThat(printed.getWidth()).isEqualTo(800);
        assertThat(printed.getHeight()).isEqualTo(265);
        assertThat(it.getBytesWith(ItSupport.token("hod"), BASE + "/signature/image?format=jpeg", Map.of()).getStatusCode().value()).isEqualTo(403);
        assertThat(it.getBytesWith(applicant, BASE + "/signature/image?format=jpeg", Map.of()).getStatusCode().value()).isEqualTo(403);

        // the applicant's letter and the student's carry it, as the JPEG on white the letter draws
        for (String path : List.of("/api/v1/pg/me/offer-letter", "/api/v1/pg/student/offer-letter")) {
            ResponseEntity<Map> r = it.get(path.contains("student") ? studentToken : applicant, path);
            assertThat(r.getStatusCode().value()).as(path + " " + r.getBody()).isEqualTo(200);
            Map<String, Object> s = (Map<String, Object>) r.getBody().get("signature");
            assertThat(s).as(path).containsEntry("width", 800).containsEntry("height", 265);
            byte[] jpeg = Base64.getDecoder().decode(String.valueOf(s.get("jpegBase64")));
            assertThat(jpeg[0] & 0xFF).isEqualTo(0xFF);
            assertThat(jpeg[1] & 0xFF).isEqualTo(0xD8);
            assertThat((Map<String, Object>) r.getBody().get("template")).containsEntry("signatory_name", signatory);
        }

        // the Dean replaces it (version 2) and removes it: the letter carries none, the row and its trail kept
        ResponseEntity<Map> again = it.call(dean, HttpMethod.PUT, BASE + "/signature", Map.of("name", signatory, "filename", "sig2.png", "contentBase64", Base64.getEncoder().encodeToString(drawnPng(900, 300))));
        assertThat((Map<String, Object>) again.getBody().get("signature")).containsEntry("version", 2).containsEntry("setOffice", "pgschool");
        ResponseEntity<Map> removed = it.call(dean, HttpMethod.DELETE, b -> b.path(BASE + "/signature").queryParam("name", signatory).build(), null);
        assertThat(removed.getStatusCode().value()).as(String.valueOf(removed.getBody())).isEqualTo(200);
        assertThat((Map<String, Object>) removed.getBody().get("signature")).containsEntry("hasSignature", false).containsEntry("version", 3);
        assertThat(it.get(applicant, "/api/v1/pg/me/offer-letter").getBody()).doesNotContainKey("signature");
        assertThat(it.getBytesWith(dean, BASE + "/signature/image?format=jpeg", Map.of()).getStatusCode().value()).isEqualTo(404);
        assertThat(jdbc.sql("""
                SELECT string_agg(e.actor_office, ',' ORDER BY e.seq) FROM audit.entries e
                 WHERE e.subject_type = 'credentials.signatory_signature' AND coalesce(e.after_state, e.before_state) ->> 'name_key' = credentials.signatory_key(:n)
                """).param("n", signatory).query(String.class).single()).isEqualTo("pgsecretary,pgschool,pgschool");

        // the Registry changes the letter's notes on Document settings (the letter is a template kind there): the letter prints them
        String registrar = ItSupport.token("registrar");
        String notes = tplBefore.get("notes") + "\nRegistration for {session} opens in January.";
        ResponseEntity<Map> wording = it.call(registrar, HttpMethod.POST, "/api/v1/documents/templates", Map.of("kind", "PG_ADMISSION_LETTER",
                "title", "CONFIRMATION OF OFFER OF ADMISSION:", "subtitle", "{session} ACADEMIC SESSION", "signatoryName", signatory,
                "signatoryTitle", "Secretary, Postgraduate School", "remarks", notes));
        assertThat(wording.getStatusCode().value()).as(String.valueOf(wording.getBody())).isEqualTo(200);
        assertThat((Map<String, Object>) it.get(applicant, "/api/v1/pg/me/offer-letter").getBody().get("template")).containsEntry("remarks", notes)
                .containsEntry("signatory_name", signatory);

        // the Registry may name the undergraduate letter's signatory on this letter: one signature then prints on both, and the School no
        // longer changes it — refused before anything is stored
        ResponseEntity<Map> shared = it.call(registrar, HttpMethod.PUT, BASE + "/signatory", Map.of("name", ug, "title", "Deputy Registrar"));
        assertThat(shared.getStatusCode().value()).as(String.valueOf(shared.getBody())).isEqualTo(200);
        assertThat(shared.getBody()).containsEntry("schoolMayChangeSignature", false);
        // a file never uploaded before (the store would otherwise reuse the object already recorded for the same bytes, and put nothing)
        int puts = store.puts.get();
        ResponseEntity<Map> refused = it.call(secretary, HttpMethod.PUT, BASE + "/signature",
                Map.of("name", ug, "filename", "sig.png", "contentBase64", Base64.getEncoder().encodeToString(drawnPng(700, 240))));
        assertThat(refused.getStatusCode().value()).as(String.valueOf(refused.getBody())).isEqualTo(403);
        assertThat(refused.getBody()).containsEntry("code", "SIGNATORY_SIGNATURE_OFFICE");
        assertThat(store.puts.get()).as("a refused upload puts nothing in the file store").isEqualTo(puts);
        // the School's image door gives only the JPEG the letter prints, and only of the signatory in force
        ResponseEntity<Map> registryUpload = it.call(registrar, HttpMethod.PUT, "/api/v1/documents/signatures",
                Map.of("name", ug, "filename", "registry.png", "contentBase64", Base64.getEncoder().encodeToString(drawnPng(640, 220))));
        assertThat(registryUpload.getStatusCode().value()).as(String.valueOf(registryUpload.getBody())).isEqualTo(200);
        ResponseEntity<byte[]> shown = it.getBytesWith(secretary, BASE + "/signature/image", Map.of());
        assertThat(shown.getStatusCode().value()).isEqualTo(200);
        assertThat(String.valueOf(shown.getHeaders().getContentType())).as("the Registry's PNG is never given as uploaded").isEqualTo("image/jpeg");
        assertThat(it.call(registrar, HttpMethod.DELETE, b -> b.path("/api/v1/documents/signatures").queryParam("name", ug).build(), null)
                .getStatusCode().value()).isEqualTo(200);
        assertThat(it.getBytesWith(secretary, BASE + "/signature/image?name=" + java.net.URLEncoder.encode(signatory, java.nio.charset.StandardCharsets.UTF_8), Map.of())
                .getStatusCode().value()).as("a signatory not in force").isEqualTo(404);

        // put back the letter as the migration left it (the Registry may), so a later run starts from it
        ResponseEntity<Map> back = it.call(registrar, HttpMethod.POST, "/api/v1/documents/templates", Map.of("kind", "PG_ADMISSION_LETTER",
                "title", String.valueOf(tplBefore.get("title")), "subtitle", String.valueOf(tplBefore.get("subtitle")),
                "signatoryName", String.valueOf(tplBefore.get("signatoryName")), "signatoryTitle", String.valueOf(tplBefore.get("signatoryTitle")),
                "remarks", String.valueOf(tplBefore.get("notes"))));
        assertThat(back.getStatusCode().value()).as(String.valueOf(back.getBody())).isEqualTo(200);
        assertThat((Map<String, Object>) it.get(secretary, BASE).getBody().get("template")).containsEntry("signatoryName", tplBefore.get("signatoryName"))
                .containsEntry("notes", tplBefore.get("notes"));
    }
}
