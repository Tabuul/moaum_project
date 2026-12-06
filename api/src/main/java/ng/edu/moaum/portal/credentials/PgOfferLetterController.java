package ng.edu.moaum.portal.credentials;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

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
 * V800: the Postgraduate School's settings for its offer letter (the CONFIRMATION OF OFFER OF ADMISSION an applicant prints once the
 * acceptance fee is confirmed): who signs it — the name and the title printed under it, a new version of the letter's template
 * (credentials.set_pg_letter_signatory) — and the signature printed above the name (V759's store, SignatoryStore: a PNG or JPEG of at
 * most a megabyte, replaced as a new version, removed with the trail kept). Every postgraduate offer letter is drawn with the template in
 * force whenever it is opened, so a change reaches the letters of applicants who accepted earlier too. The School (the Dean's and the
 * Secretary's offices) and the offices that keep the document templates change them; the database holds the rule (the School keeps only
 * a signatory its own letter names and no other document names). The signature is never public: the offices here read it, an applicant
 * or a student only inside their own letter.
 */
@RestController
@RequestMapping("/api/v1/pg/offer-letter")
class PgOfferLetterController {

    /** who reads the settings: the School, and the offices that read the document templates (DocumentsController.READERS) */
    static final String READERS = "hasAnyAuthority('OFFICE_pgschool','OFFICE_pgsecretary','OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_records',"
            + "'OFFICE_dvc','OFFICE_vc','OFFICE_bursar','OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_audit')";
    /** who changes them: the School, and the offices that keep the document templates */
    static final String KEEPERS = "hasAnyAuthority('OFFICE_pgschool','OFFICE_pgsecretary','OFFICE_registrar','OFFICE_dregistrar','OFFICE_academic','OFFICE_super')";
    private static final String IMAGE = "/api/v1/pg/offer-letter/signature/image";
    private static final String OFFICE = "The Postgraduate School";

    private final JdbcClient jdbc;
    private final SignatoryStore store;

    PgOfferLetterController(JdbcClient jdbc, SignatoryStore store) {
        this.jdbc = jdbc;
        this.store = store;
    }

    public record SignatoryIn(@Size(max = 200) String name, @Size(max = 200) String title) {
    }

    /** the signature for the signatory the screen showed ({@code name}): refused when the letter has meanwhile been given to someone else */
    public record SignatureIn(@Size(max = 200) String name, @Size(max = 200) String filename, String contentBase64) {
    }

    /** the template in force; refused when the letter has none (V800 states its first version) */
    private Map<String, Object> template() {
        return jdbc.sql("""
                SELECT version, title, subtitle, signatory_name, signatory_title, remarks, created_at
                  FROM credentials.pg_letter_template()
                """).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> new DomainRuleViolation("PG_LETTER_TEMPLATE_MISSING", "The postgraduate offer letter has no template.",
                        new DomainRuleViolation.Remedy("Tell the Directorate of ICT: the migration V800 states its first version.", "Directorate of ICT")));
    }

    /** what the settings screen reads: the signatory in force, its signature, and the other documents that name the same signatory */
    private Map<String, Object> settings() {
        Map<String, Object> t = template();
        String name = String.valueOf(t.get("signatory_name"));
        String key = store.keyOf(name);
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Object> tpl = new LinkedHashMap<>();
        tpl.put("version", t.get("version"));
        tpl.put("title", t.get("title"));
        tpl.put("subtitle", t.get("subtitle"));
        tpl.put("signatoryName", name);
        tpl.put("signatoryTitle", t.get("signatory_title"));
        tpl.put("notes", t.get("remarks"));
        tpl.put("inForceSince", t.get("created_at"));
        out.put("template", tpl);
        Map<String, Object> sig = store.rowOf(key).map(r -> SignatoryStore.entry(r, IMAGE)).orElseGet(() -> {
            Map<String, Object> none = new LinkedHashMap<>();
            none.put("name", name);
            none.put("hasSignature", false);
            none.put("kinds", List.of("PG_ADMISSION_LETTER"));
            none.put("inUse", true);
            return none;
        });
        // read at this door (the School does not read the Registry's), its address naming the signatory and the version: two signatories'
        // first uploads are both version 1, and an address that named only the version would show the one after the other unchanged
        if (Boolean.TRUE.equals(sig.get("hasSignature")) && sig.get("signatureUrl") == null) {
            sig.put("signatureUrl", IMAGE + "?name=" + java.net.URLEncoder.encode(name, java.nio.charset.StandardCharsets.UTF_8) + "&v=" + sig.get("version"));
        }
        out.put("signature", sig);
        // a signatory another document names too keeps one signature for both: only the Registry changes it then
        out.put("schoolMayChangeSignature", Boolean.TRUE.equals(jdbc.sql("SELECT credentials.signature_office_for('pgsecretary', :k)")
                .param("k", key).query(Boolean.class).single()));
        return out;
    }

    /** the current signatory's name, checked against the one the screen showed: a change in between is said, never uploaded over */
    private String signatoryInForce(String shown) {
        String name = String.valueOf(template().get("signatory_name"));
        if (shown != null && !shown.isBlank() && !store.keyOf(shown).equals(store.keyOf(name))) {
            throw new DomainRuleViolation("PG_LETTER_SIGNATORY_CHANGED", "The offer letter is now signed by " + name + ", not " + shown.trim() + ".",
                    new DomainRuleViolation.Remedy("Reload the page, check who signs the letter, then upload that person's signature.", OFFICE));
        }
        return name;
    }

    @GetMapping
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> read() {
        return settings();
    }

    /** the signatory's name and the title printed under it, put in force as a new version of the letter's template */
    @PutMapping("/signatory")
    @PreAuthorize(KEEPERS)
    @Transactional
    Map<String, Object> signatory(@Valid @RequestBody SignatoryIn in) {
        jdbc.sql("SELECT version FROM credentials.set_pg_letter_signatory(:n, :t)").param("n", in.name()).param("t", in.title()).query(Integer.class).single();
        return settings();
    }

    /** upload, or replace as a new version, the signature of the signatory the letter names */
    @PutMapping("/signature")
    @PreAuthorize(KEEPERS)
    @Transactional
    Map<String, Object> upload(@Valid @RequestBody SignatureIn in) {
        store.upload(signatoryInForce(in.name()), in.filename(), in.contentBase64(), OFFICE);
        return settings();
    }

    /** the signature removed: the letters leave the space for a hand signature; the row and its trail stay */
    @DeleteMapping("/signature")
    @PreAuthorize(KEEPERS)
    @Transactional
    Map<String, Object> remove(@RequestParam(required = false) String name) {
        store.remove(signatoryInForce(name));
        return settings();
    }

    /** the signature of the signatory in force, as the JPEG on white the letter prints — never the file as uploaded: the letter's
     *  signatory may be one the Registry placed, whose original is the Registry's to read (V759). 404 when none is held, or when
     *  {@code name} is given and is not the signatory in force */
    @GetMapping("/signature/image")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    ResponseEntity<byte[]> image(@RequestParam(required = false) String name) {
        String current = String.valueOf(template().get("signatory_name"));
        if (name != null && !name.isBlank() && !store.keyOf(name).equals(store.keyOf(current))) {
            return ResponseEntity.notFound().build();
        }
        return store.image(current, true)
                .map(i -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.parseMediaType(i.type())).body(i.bytes()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
