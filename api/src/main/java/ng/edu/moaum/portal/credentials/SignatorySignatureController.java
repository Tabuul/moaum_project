package ng.edu.moaum.portal.credentials;

import java.util.List;
import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * V759: the signature printed above a signatory's name — on the admission letter first — is a setting, not a file in the code. A
 * signature belongs to the signatory a document template names (credentials.signatory_key matches the name, case and spacing
 * aside). An admission letter is drawn with the template in force whenever it is opened, so every letter, the letters issued
 * earlier included, prints the signature of the signatory that template names, and none prints a signature kept for a signatory no
 * template in force names. The offices that change the templates upload it (a PNG or JPEG of at most a megabyte, kept as given and
 * as a JPEG on white for the PDF engine, in the file store when one is configured and in the row otherwise, as the identity cards'
 * signature is: SignatureImages), replace it (a new version) and remove it (the row and the audit trail kept); the offices that read
 * the templates see it. Never public: an applicant or a student receives it only inside their own letter (AdmissionDocuments). The
 * database holds the rule on who sets it (credentials.set_signatory_signature). V800: the checks and the storing are SignatoryStore's,
 * shared with the Postgraduate School's door for its offer letter (PgOfferLetterController).
 */
@RestController
@RequestMapping("/api/v1/documents/signatures")
class SignatorySignatureController {

    private static final String BASE = "/api/v1/documents/signatures";
    private static final String OFFICE = "The Registry";

    private final JdbcClient jdbc;
    private final SignatoryStore store;

    SignatorySignatureController(JdbcClient jdbc, SignatoryStore store) {
        this.jdbc = jdbc;
        this.store = store;
    }

    public record SignatureIn(@Size(max = 120) String name, @Size(max = 200) String filename, String contentBase64) {
    }

    private Map<String, Object> entryOf(String key) {
        return store.rowOf(key).map(r -> SignatoryStore.entry(r, BASE + "/image"))
                .orElseThrow(() -> new IllegalStateException("no signatory " + key));
    }

    /** each signatory the current template versions name, the admission letter's first, and any signature still held for a name
     *  none of them names (so it can be removed) */
    @GetMapping
    @PreAuthorize(DocumentsController.READERS)
    @Transactional(readOnly = true)
    List<Map<String, Object>> list() {
        return jdbc.sql("SELECT * FROM credentials.signatory_signatures()").query().listOfRows().stream().map(r -> SignatoryStore.entry(r, BASE + "/image")).toList();
    }

    /** the signature as uploaded, or (format=jpeg) the JPEG the letter's PDF draws; 404 when none is held for the name */
    @GetMapping("/image")
    @PreAuthorize(DocumentsController.READERS)
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> image(@RequestParam String name, @RequestParam(required = false) String format) {
        boolean jpeg = "jpeg".equalsIgnoreCase(format) || "jpg".equalsIgnoreCase(format);
        return store.image(name, jpeg)
                .map(i -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType(i.type())).body(i.bytes()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** upload, or replace as a new version, the signature of the signatory a template names: a PNG or JPEG of at most a megabyte */
    @PutMapping
    @PreAuthorize(DocumentsController.CONFIG)
    @Transactional
    Map<String, Object> set(@Valid @RequestBody SignatureIn in) {
        return entryOf(store.upload(in.name(), in.filename(), in.contentBase64(), OFFICE));
    }

    /** the signature removed: the letters naming the signatory leave the space for a hand signature; the row and its trail stay */
    @DeleteMapping
    @PreAuthorize(DocumentsController.CONFIG)
    @Transactional
    Map<String, Object> remove(@RequestParam String name) {
        return entryOf(store.remove(name));
    }
}
