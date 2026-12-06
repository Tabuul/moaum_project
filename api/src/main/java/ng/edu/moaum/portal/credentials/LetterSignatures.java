package ng.edu.moaum.portal.credentials;

import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import ng.edu.moaum.portal.shared.FileObjects;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * V800: what a letter drawn from a document template carries to its owner — the template in force and the signature held for the
 * signatory it names (V759), as the JPEG on white the PDF draws. Read by the postgraduate offer letter (PgPortalController); the
 * undergraduate letter of admission reads the same through AdmissionDocuments. Never public: only a letter's owner receives the
 * signature, inside the letter.
 */
@Component
public class LetterSignatures {

    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(LetterSignatures.class);

    private final JdbcClient jdbc;
    private final FileObjects files;

    LetterSignatures(JdbcClient jdbc, FileObjects files) {
        this.jdbc = jdbc;
        this.files = files;
    }

    /** the postgraduate offer letter's template in force (credentials.pg_letter_template): its title, session line, notes and
     *  signatory; null when none is stated (the letter then prints the wording it always had) */
    public Map<String, Object> pgOfferTemplate() {
        return jdbc.sql("""
                SELECT version, title, subtitle, signatory_name, signatory_title, second_name, second_title, footer, remarks
                  FROM credentials.pg_letter_template()
                """).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** the JPEG on white held for a signatory (credentials.letter_signature_of: by the name's key), in base64 with its size in
     *  pixels; empty when none is held. A signature the file store cannot give back never stops the letter: it prints with the space
     *  for a hand signature */
    public Optional<Map<String, Object>> signatureOf(String signatory) {
        if (signatory == null || signatory.isBlank()) return Optional.empty();
        return jdbc.sql("SELECT signature_jpeg, signature_jpeg_object_id, jpeg_width, jpeg_height FROM credentials.letter_signature_of(:n, 'PG_ADMISSION_LETTER')")
                .param("n", signatory).query().listOfRows().stream().findFirst().map(r -> {
                    byte[] jpeg;
                    try {
                        jpeg = files.resolve((byte[]) r.get("signature_jpeg"), (UUID) r.get("signature_jpeg_object_id"));
                    } catch (RuntimeException unreadable) {
                        LOG.warn("letter: the signature of {} could not be read from the file store; the letter prints without it: {}",
                                signatory, unreadable.toString());
                        return null;
                    }
                    if (jpeg == null) return null;
                    Map<String, Object> sig = new LinkedHashMap<>();
                    sig.put("jpegBase64", Base64.getEncoder().encodeToString(jpeg));
                    sig.put("width", r.get("jpeg_width"));
                    sig.put("height", r.get("jpeg_height"));
                    return sig;
                });
    }
}
