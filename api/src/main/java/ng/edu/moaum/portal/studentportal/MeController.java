package ng.edu.moaum.portal.studentportal;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.DeadlockRetry;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The student's own desk: everything under {@code /me} is the signed-in student's, and nobody else's. */
@RestController
@RequestMapping("/api/v1/me")
@PreAuthorize("hasAuthority('OFFICE_student')")
class MeController {

    public record Contact(@Size(max = 30) String phone, @Size(max = 200) String email, @Size(max = 300) String address) {
    }

    /** V683: payment evidence for a past semester — what was paid, when, how, and the receipt, teller or transaction number */
    public record HistoricalEvidenceIn(@NotBlank String session, @Min(1) @Max(3) int semester, BigDecimal amount, @Size(max = 10) String paidOn,
                                       @NotBlank @Size(max = 20) String channel, @NotBlank @Size(max = 80) String reference, @Size(max = 1000) String note) {
    }

    public record HistoricalEvidenceAgain(BigDecimal amount, @Size(max = 10) String paidOn, @NotBlank @Size(max = 20) String channel,
                                          @NotBlank @Size(max = 80) String reference, @Size(max = 1000) String note) {
    }

    public record HistoricalEvidenceFile(@NotBlank @Size(max = 200) String filename, @NotBlank String dataUrl) {
    }

    public record HistoricalEvidenceWithdraw(@Size(max = 500) String reason) {
    }

    public record NewReference(String session, BigDecimal amount) {
    }

    /** V423: a passport photograph as a data URL (JPEG or PNG, up to 2 MB) */
    public record Photo(@NotBlank String dataUrl) {
    }

    public record Choice(@NotBlank String session, @Min(1) @Max(3) int semester, List<UUID> offerings) {
    }

    public record Submit(@NotBlank String session, @Min(1) @Max(3) int semester) {
    }

    /** V528: the bank account a refund raised to the student is paid into (the account number is the ten-digit NUBAN) */
    public record RefundAccount(@NotBlank @Size(max = 120) String bank, @NotBlank @Size(max = 200) String accountName,
                                @NotBlank @Size(max = 20) String accountNumber) {
    }

    private final StudentPortalService portal;

    MeController(StudentPortalService portal) {
        this.portal = portal;
    }

    /** the student's record; ?view=core leaves out the dashboard's panels (the fees, the windows, the results, the carry-overs, the
     *  registration, the notices, the graduation, the pre-resumption steps) — what every student screen but the dashboard reads */
    @GetMapping
    Map<String, Object> me(Authentication auth, @RequestParam(required = false) String view) {
        return portal.me(id(auth), !"core".equals(view));
    }

    /** the notices filed about the student, as the full record's notices: the latest 30 on every channel (e-mail, SMS, portal),
     *  none that carries a secret for its mailbox alone (platform.notice_carries_secret: a confirmation code, a sign-in or reset
     *  link). The notifications page lists the e-mails and SMS among them, read here now that its record comes without the panels */
    @GetMapping("/notifications/sent")
    List<Map<String, Object>> sent(Authentication auth) {
        return portal.notices(id(auth));
    }

    @PutMapping("/contact")
    Map<String, Object> contact(Authentication auth, @Valid @RequestBody Contact body) {
        return portal.saveContact(id(auth), body.phone(), body.email(), body.address());
    }

    @GetMapping("/fees")
    Map<String, Object> fees(Authentication auth, @RequestParam(required = false) String session) {
        return portal.fees(id(auth), session == null || session.isBlank() ? portal.sessionFor(id(auth)) : session);
    }

    @PostMapping("/fees/references")
    Map<String, Object> reference(Authentication auth, @RequestBody(required = false) NewReference body) {
        return portal.newReference(id(auth), body == null ? null : body.session(), body == null ? null : body.amount());
    }

    /** V635: an expired payment reference regenerated — school fees, the GST fee and every payment the student started */
    @PostMapping("/fees/references/{reference}/renew")
    Map<String, Object> renewReference(Authentication auth, @PathVariable String reference) {
        return portal.renewReference(id(auth), reference);
    }

    /** V528: the student gives (or, while it awaits approval, changes) the account a refund of overpaid fees is paid into */
    @PostMapping("/fees/refunds/{reference}/account")
    Map<String, Object> refundAccount(Authentication auth, @PathVariable String reference, @Valid @RequestBody RefundAccount body) {
        return portal.giveRefundAccount(id(auth), reference, body.bank(), body.accountName(), body.accountNumber());
    }

    /** V533: the banks a refund is paid into, and whether a number at each is checked against the bank */
    @GetMapping("/banks")
    List<Map<String, Object>> banks() {
        return portal.banks();
    }

    @GetMapping("/fees/receipts/{reference}")
    Map<String, Object> receipt(Authentication auth, @PathVariable String reference) {
        return portal.receipt(id(auth), reference);
    }

    /** GST & EPS (V314): the fee the Bursar stated, whether it is paid, the GST/EPS courses and their registration */
    @GetMapping("/gst")
    Map<String, Object> gst(Authentication auth, @RequestParam(required = false) String session) {
        return portal.gst(id(auth), session == null || session.isBlank() ? portal.sessionFor(id(auth)) : session);
    }

    /** the reference the GST fee is paid against, on the same ledger and gateway as every other payment */
    @PostMapping("/gst/reference")
    Map<String, Object> gstReference(Authentication auth, @RequestBody(required = false) NewReference body) {
        return portal.newGstReference(id(auth), body == null ? null : body.session());
    }

    @GetMapping("/registration")
    Map<String, Object> registration(Authentication auth, @RequestParam(required = false) String session, @RequestParam(defaultValue = "1") int semester) {
        return portal.registrationPage(id(auth), session == null || session.isBlank() ? portal.sessionFor(id(auth)) : session, semester);
    }

    @GetMapping("/registration-history")
    Map<String, Object> registrationHistory(Authentication auth) {
        return portal.registrationHistory(id(auth));
    }

    /** V777: the doors that place courses on the student's registration (this one, submit, reset, add, add other course, the carry-over
     *  picker) can take the student's SIWES lock and the registration's row, so two of them for one student at one instant can meet in
     *  a deadlock, which PostgreSQL ends whole (LOCKS.md C2, C5): each is run again in a fresh transaction (DeadlockRetry), the service
     *  method reached through its proxy so the transaction is its own. A refusal (SIWES_UNPAID, the unit ceiling) is never run again. */
    @PutMapping("/registration")
    Map<String, Object> choose(Authentication auth, @Valid @RequestBody Choice body) {
        return DeadlockRetry.run(() -> portal.choose(id(auth), body.session(), body.semester(), body.offerings()));
    }

    @PostMapping("/registration/submit")
    Map<String, Object> submit(Authentication auth, @Valid @RequestBody Submit body) {
        return DeadlockRetry.run(() -> portal.submit(id(auth), body.session(), body.semester()));
    }

    public record ResetIn(@NotBlank String session, @Min(1) @Max(3) int semester, @jakarta.validation.constraints.Size(max = 500) String reason) {
    }

    /** V491: the student resets their own registration for the semester and registers again — the student is the token's, never
     *  a number the browser sends */
    @PostMapping("/registration/reset")
    Map<String, Object> resetRegistration(Authentication auth, @Valid @RequestBody ResetIn body) {
        return DeadlockRetry.run(() -> portal.reset(id(auth), body.session(), body.semester(), body.reason()));
    }

    public record AddDrop(@NotBlank String session, @Min(1) @Max(3) int semester, @jakarta.validation.constraints.NotNull UUID offering) {
    }

    /** V655: a course the search found — by its class, or by its code when the session has no class of it yet (opened as it is added) */
    public record AddCourse(@NotBlank String session, @Min(1) @Max(3) int semester, UUID offering, @Size(max = 40) String courseCode) {
    }

    /** add a course to a submitted/approved registration during the add/drop window */
    @PostMapping("/registration/add")
    Map<String, Object> addCourse(Authentication auth, @Valid @RequestBody AddDrop body) {
        return DeadlockRetry.run(() -> portal.addCourse(id(auth), body.session(), body.semester(), body.offering()));
    }

    /** V504: Add Other Course — the courses a search finds, each judged by the engine for the signed-in student and semester */
    @GetMapping("/registration/courses")
    Map<String, Object> searchCourses(Authentication auth, @RequestParam(required = false) String session, @RequestParam(defaultValue = "1") int semester,
                                      @RequestParam(required = false) String q, @RequestParam(required = false) Integer level,
                                      @RequestParam(required = false) String dept, @RequestParam(required = false) String faculty,
                                      @RequestParam(required = false) String category, @RequestParam(defaultValue = "0") int page) {
        if (semester < 1 || semester > 3) semester = 1;
        return portal.searchCourses(id(auth), session == null || session.isBlank() ? portal.sessionFor(id(auth)) : session, semester,
                q, level, dept, faculty, category, page);
    }

    /** V504: the departments and faculties the search narrows to */
    @GetMapping("/registration/courses/filters")
    Map<String, Object> searchFilters() {
        return portal.searchFilters();
    }

    /** V504: the student adds a course the search found; the engine judges it, and refuses with its reason */
    @PostMapping("/registration/courses")
    Map<String, Object> addOtherCourse(Authentication auth, @Valid @RequestBody AddCourse body) {
        return DeadlockRetry.run(() -> portal.addOtherCourse(id(auth), body.session(), body.semester(), body.offering(), body.courseCode()));
    }

    /** V663: the carry-over picker — every earlier course of the signed-in student, with what it is now */
    @GetMapping("/registration/carry-overs")
    Map<String, Object> carryOvers(Authentication auth, @RequestParam(required = false) String session, @RequestParam(defaultValue = "1") int semester) {
        if (semester < 1 || semester > 3) semester = 1;
        return portal.carryOverCandidates(id(auth), session == null || session.isBlank() ? portal.sessionFor(id(auth)) : session, semester);
    }

    /** V666: the carry-overs owed now (once each) and every attempt behind them — the carry-over page's history */
    @GetMapping("/carryovers/history")
    Map<String, Object> carryoverHistory(Authentication auth) {
        return portal.carryoverHistory(id(auth));
    }

    /** V789: the former-department carry-overs a transfer cleared — the clearances in force, with the courses each cleared */
    @GetMapping("/transfer-clearance")
    Map<String, Object> transferClearance(Authentication auth) {
        return portal.transferClearance(id(auth));
    }

    /** V663: the carry-overs ticked, by course id — each judged and added by the engine, each answered */
    public record CarryOversIn(@NotBlank String session, @Min(1) @Max(3) int semester,
                               @jakarta.validation.constraints.NotEmpty @Size(max = 60) List<@jakarta.validation.constraints.NotNull UUID> courses) {
    }

    @PostMapping("/registration/carry-overs")
    Map<String, Object> addCarryOvers(Authentication auth, @Valid @RequestBody CarryOversIn body) {
        return portal.addCarryOvers(id(auth), body.session(), body.semester(), body.courses());
    }

    /** drop a non-carryover course from a registration during the add/drop window */
    @PostMapping("/registration/drop")
    Map<String, Object> dropCourse(Authentication auth, @Valid @RequestBody AddDrop body) {
        return portal.dropCourse(id(auth), body.session(), body.semester(), body.offering());
    }

    @GetMapping("/results")
    Map<String, Object> results(Authentication auth) {
        return portal.results(id(auth));
    }

    /** V360: the signed check code for the student's own examination card (EXAM), course form (REG) or results statement (RESULT) */
    @GetMapping("/check-code")
    Map<String, Object> checkCode(Authentication auth, @RequestParam String kind, @RequestParam String session, @RequestParam(defaultValue = "1") int semester) {
        return portal.checkCode(id(auth), kind, session, semester);
    }

    /* ── the services (V027) ── */

    public record Query(@NotBlank String sheetId, @NotBlank String part, @NotBlank @Size(max = 2000) String said) {
    }

    public record Lost(@Size(max = 200) String reason) {
    }

    public record TranscriptRequest(@NotBlank String destination, @Size(max = 200) String destinationName, String mode, @Min(1) @Max(10) Integer copies) {
    }

    @GetMapping("/queries")
    Map<String, Object> queries(Authentication auth) {
        return portal.queries(id(auth));
    }

    @PostMapping("/queries")
    Map<String, Object> raise(Authentication auth, @Valid @RequestBody Query body) {
        return portal.raiseQuery(id(auth), UUID.fromString(body.sheetId()), body.part(), body.said());
    }

    @GetMapping("/docket")
    Map<String, Object> docket(Authentication auth) {
        return portal.docket(id(auth));
    }

    @GetMapping("/timetable")
    Map<String, Object> timetable(Authentication auth, @RequestParam(defaultValue = "1") int semester) {
        return portal.timetable(id(auth), semester);
    }

    @GetMapping("/id-card")
    Map<String, Object> card(Authentication auth) {
        return portal.card(id(auth));
    }

    /** V699: the reference to pay the identity card replacement fee — a card after the first is printed once it is paid */
    @PostMapping("/id-card/replacement-fee")
    Map<String, Object> replacementFee(Authentication auth) {
        return portal.cardReplacementFee(id(auth));
    }

    @PostMapping("/id-card/lost")
    Map<String, Object> lost(Authentication auth, @RequestBody(required = false) @Valid Lost body) {
        return portal.reportLost(id(auth), body == null ? null : body.reason());
    }

    @GetMapping("/transcripts")
    Map<String, Object> transcripts(Authentication auth) {
        return portal.transcripts(id(auth));
    }

    @PostMapping("/transcripts")
    Map<String, Object> requestTranscript(Authentication auth, @Valid @RequestBody TranscriptRequest body) {
        return portal.requestTranscript(id(auth), body.destination(), body.destinationName(), body.mode(), body.copies());
    }

    /** V720: every outstanding school fee of the student's record in one read — each past session and semester from the historical
     *  account, the current session from the fees position — with its status and the reference that pays it; and a reference for
     *  any one of them: a past session through the historical door, the current session through the fees page's */
    @GetMapping("/outstanding-fees")
    Map<String, Object> outstandingFees(Authentication auth) {
        return portal.outstandingFees(id(auth));
    }

    @PostMapping("/outstanding-fees/references")
    Map<String, Object> outstandingReference(Authentication auth, @RequestBody NewReference body) {
        return portal.outstandingReference(id(auth), body == null ? null : body.session(), body == null ? null : body.amount());
    }

    /** V795: the wallet used on one session's outstanding school fees — a past session through the historical account
     *  (finance.apply_wallet_outstanding), the current session through finance.apply_wallet; the amount is optional (as much as the
     *  session owes and the wallet may pay) */
    @PostMapping("/outstanding-fees/wallet")
    Map<String, Object> outstandingWallet(Authentication auth, @RequestBody NewReference body) {
        // the payment is run again on a deadlock inside, in its own transaction; nothing after it commits is run again
        return portal.outstandingWallet(id(auth), body == null ? null : body.session(), body == null ? null : body.amount());
    }

    /** V795: "Apply to all, oldest first" — every past session owed, oldest first, then the current session, each paid on its own */
    @PostMapping("/outstanding-fees/wallet-all")
    Map<String, Object> outstandingWalletAll(Authentication auth) {
        return portal.outstandingWalletAll(id(auth));
    }

    /** V654: a graduate's historical school fees — the official amounts by session and semester — and a reference to pay a balance */
    @GetMapping("/historical-fees")
    Map<String, Object> historicalFees(Authentication auth) {
        return portal.historicalFees(id(auth));
    }

    @PostMapping("/historical-fees/references")
    Map<String, Object> historicalReference(Authentication auth, @RequestBody NewReference body) {
        return portal.historicalReference(id(auth), body == null ? null : body.session(), body == null ? null : body.amount());
    }

    /** V683: payment evidence a graduate submits for a past semester the portal shows as unpaid; the Bursary reviews it */
    @PostMapping("/historical-evidence")
    Map<String, Object> submitHistoricalEvidence(Authentication auth, @Valid @RequestBody HistoricalEvidenceIn body) {
        return portal.submitEvidence(id(auth), body.session(), body.semester(), body.amount(), body.paidOn(), body.channel(), body.reference(), body.note());
    }

    @PostMapping("/historical-evidence/{evidence}/files")
    Map<String, Object> addHistoricalEvidenceFile(Authentication auth, @PathVariable UUID evidence, @Valid @RequestBody HistoricalEvidenceFile body) {
        return portal.addEvidenceFile(id(auth), evidence, body.filename(), body.dataUrl());
    }

    @PostMapping("/historical-evidence/{evidence}/resubmit")
    Map<String, Object> resubmitHistoricalEvidence(Authentication auth, @PathVariable UUID evidence, @Valid @RequestBody HistoricalEvidenceAgain body) {
        return portal.resubmitEvidence(id(auth), evidence, body.amount(), body.paidOn(), body.channel(), body.reference(), body.note());
    }

    @PostMapping("/historical-evidence/{evidence}/withdraw")
    Map<String, Object> withdrawHistoricalEvidence(Authentication auth, @PathVariable UUID evidence, @RequestBody(required = false) HistoricalEvidenceWithdraw body) {
        return portal.withdrawEvidence(id(auth), evidence, body == null ? null : body.reason());
    }

    /** a file of the student's own evidence — another student's is not found */
    @GetMapping("/historical-evidence/{evidence}/files/{file}")
    org.springframework.http.ResponseEntity<byte[]> historicalEvidenceFile(Authentication auth, @PathVariable UUID evidence, @PathVariable UUID file) {
        return portal.evidenceFile(id(auth), evidence, file)
                .map(f -> org.springframework.http.ResponseEntity.ok().contentType(org.springframework.http.MediaType.parseMediaType(f.contentType()))
                        .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "inline").body(f.bytes()))
                .orElseGet(() -> org.springframework.http.ResponseEntity.notFound().build());
    }

    private static UUID id(Authentication auth) {
        return UUID.fromString(auth.getName());
    }

    @GetMapping("/graduation")
    Map<String, Object> graduation(Authentication auth) {
        return portal.graduation(id(auth));
    }

    /** the student's passport image — resolved from the document store or the JAMB/attachment store, so a
     *  migrated or JAMB-loaded photo also appears on the course form and identity documents. */
    /** V423: the student's own first passport photograph, when the portal finds none anywhere; replacing one stays with ICT Support */
    @PutMapping("/passport")
    Map<String, Object> uploadPassport(Authentication auth, @Valid @RequestBody Photo body) {
        return portal.uploadPassport(id(auth), body.dataUrl());
    }

    @GetMapping("/passport")
    org.springframework.http.ResponseEntity<byte[]> passport(Authentication auth) {
        return portal.passportImage(id(auth))
                .map(img -> org.springframework.http.ResponseEntity.ok()
                        .contentType(org.springframework.http.MediaType.IMAGE_JPEG)
                        // never cache: the URL is the same for every student, so a cached image would show the
                        // previous person who signed in on this browser until a refresh
                        .cacheControl(org.springframework.http.CacheControl.noStore().cachePrivate())
                        .body(img))
                .orElseGet(() -> org.springframework.http.ResponseEntity.notFound().build());
    }
}
