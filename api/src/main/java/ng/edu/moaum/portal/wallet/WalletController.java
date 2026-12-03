package ng.edu.moaum.portal.wallet;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.AuditContext;
import ng.edu.moaum.portal.shared.AuditContextHolder;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The student's wallet under /api/v1/me/wallet; the Bursary's NELFUND desk under /api/v1/nelfund. */
@RestController
class WalletController {

    private static final String BURSARY = "hasAnyAuthority('OFFICE_bursar','OFFICE_admin','OFFICE_super')";
    private static final String READERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_registrar','OFFICE_dregistrar','OFFICE_academic','OFFICE_audit','OFFICE_deputyaudit','OFFICE_admin','OFFICE_super','OFFICE_ict','OFFICE_vc','OFFICE_dvc')";

    public record Amount(String session, BigDecimal amount) {
    }

    public record Batch(@NotBlank @Size(max = 60) String ref, String session, LocalDate receivedOn, @Size(max = 400) String note, List<Map<String, Object>> rows) {
    }

    public record Match(@NotBlank @Size(max = 40) String number, @NotBlank @Size(max = 400) String note) {
    }

    public record Why(@NotBlank @Size(max = 400) String why) {
    }

    public record StatusList(String session, List<Map<String, Object>> rows) {
    }

    public record Credit(@NotBlank @Size(max = 40) String number, String session, BigDecimal amount,
                         @NotBlank @Size(max = 400) String reason, @Size(max = 40) String source) {
    }

    public record Reset(@NotBlank @Size(max = 40) String number, @NotBlank @Size(max = 400) String reason) {
    }

    public record SourceIn(@NotBlank @Size(max = 40) String code, @NotBlank @Size(max = 120) String name,
                           @NotBlank @Size(max = 10) String nature, @Size(max = 160) String sponsor,
                           @Size(max = 160) String account, Boolean active, @Size(max = 400) String note, Integer sort) {
    }

    public record WithdrawIn(String session, BigDecimal amount, @NotBlank @Size(max = 120) String bank,
                             @NotBlank @Size(max = 40) String accountNo, @NotBlank @Size(max = 160) String accountName, @Size(max = 40) String source) {
    }

    /** V327: the wallet policy — the order the sources settle a charge in, whether a top-up may exceed the shortfall, which natures may be refunded;
     *  V795: and whether the portal applies the student's own money (LEGACY_OUTSTANDING, OVERPAID) to past fees on its own */
    public record PolicyIn(List<String> applyOrder, Boolean topupOverShortfall, List<String> refundNatures, Boolean applyPastAuto, List<String> applyPastSources) {
    }

    /** V795: the Bursary's door — the wallet applied to a past session's school fees, by one officer with a reason */
    public record ApplyPastIn(@NotBlank @Size(max = 40) String number, @NotBlank @Size(max = 9) String session, BigDecimal amount,
                              @NotBlank @Size(max = 400) String reason) {
    }

    /** V540: a payout recorded with the bank transfer reference and the date the money left */
    public record PayIn(@NotBlank @Size(max = 60) String ref, @NotNull LocalDate paidOn) {
    }

    private final WalletService service;

    WalletController(WalletService service) {
        this.service = service;
    }

    private static UUID student(Authentication auth) {
        return UUID.fromString(auth.getName());
    }

    /* ── the student ── */

    @GetMapping("/api/v1/me/wallet")
    @PreAuthorize("hasAuthority('OFFICE_student')")
    Map<String, Object> mine(Authentication auth, @RequestParam(required = false) String session) {
        return service.mine(student(auth), session);
    }

    @PostMapping("/api/v1/me/wallet/apply")
    @PreAuthorize("hasAuthority('OFFICE_student')")
    Map<String, Object> apply(Authentication auth, @RequestBody(required = false) Amount body) {
        return service.apply(student(auth), body == null ? null : body.session(), body == null ? null : body.amount());
    }

    @PostMapping("/api/v1/me/wallet/topup-reference")
    @PreAuthorize("hasAuthority('OFFICE_student')")
    Map<String, Object> topup(Authentication auth, @Valid @RequestBody Amount body) {
        return service.topup(student(auth), body.session(), body.amount());
    }

    /** V714: the student pays what the wallet owes — a reference for the amount owed, credited to the wallet once confirmed */
    @PostMapping("/api/v1/me/wallet/owed-reference")
    @PreAuthorize("hasAuthority('OFFICE_student')")
    Map<String, Object> owedReference(Authentication auth) {
        return service.owedReference(student(auth));
    }

    /** the student asks to withdraw the wallet balance to their own bank account (fees must be cleared) */
    @PostMapping("/api/v1/me/wallet/withdrawal")
    @PreAuthorize("hasAuthority('OFFICE_student')")
    Map<String, Object> withdraw(Authentication auth, @Valid @RequestBody WithdrawIn body) {
        return service.requestWithdrawal(student(auth), body.session(), body.amount(), body.bank(), body.accountNo(), body.accountName(), body.source());
    }

    /* ── the Bursary ── */

    @GetMapping("/api/v1/nelfund/sessions/{s}/{y}")
    @PreAuthorize(READERS)
    Map<String, Object> desk(@PathVariable String s, @PathVariable String y) {
        return service.desk(s + "/" + y);
    }

    /** a student's wallet ledger, by matriculation or admission number — the Bursary's and the audit directorate's read.
     *  The number is a query parameter, not a path segment: a matriculation number carries slashes, and an encoded
     *  slash (%2F) in a path is rejected by the request firewall as a bad request. */
    /** V327: the Bursary's figures over the funded population — received, funded, applied, remaining, refundable, refunds, old-portal money, who is short */
    @GetMapping("/api/v1/nelfund/figures")
    @PreAuthorize(READERS)
    Map<String, Object> figures(@RequestParam(required = false) String session) {
        return service.figures(session);
    }

    /** V327: the funded population, a page at a time: ALL, SHORTFALL, TOPUP, REFUNDABLE, PAID_BEFORE_FUND, REFUND_PENDING, LEGACY, OUTSTANDING */
    @GetMapping("/api/v1/nelfund/students")
    @PreAuthorize(READERS)
    Map<String, Object> students(@RequestParam(required = false) String session, @RequestParam(required = false) String q,
                                 @RequestParam(required = false) String filter, @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "100") int size) {
        return service.students(session, q, filter, page, size);
    }

    @GetMapping("/api/v1/nelfund/policy")
    @PreAuthorize(READERS)
    Map<String, Object> policy() {
        return service.policy();
    }

    @PutMapping("/api/v1/nelfund/policy")
    @PreAuthorize("hasAnyAuthority('OFFICE_bursar','OFFICE_super')")
    Map<String, Object> setPolicy(@RequestBody PolicyIn in) {
        return service.setPolicy(in.applyOrder(), in.topupOverShortfall(), in.refundNatures(), in.applyPastAuto(), in.applyPastSources());
    }

    @GetMapping("/api/v1/nelfund/student/statement")
    @PreAuthorize(READERS)
    Map<String, Object> studentLedger(@RequestParam String number, @RequestParam(required = false) String session) {
        return service.studentLedger(number, session, office());
    }

    /** V795: "Apply the wallet to fees owed" — the Students Account Officer or the Bursar applies a student's wallet money to a past
     *  session's school fees (one officer, a reason of ten characters or more; the database checks the office again) */
    @PostMapping("/api/v1/nelfund/student/apply-past")
    @PreAuthorize("hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_super')")
    Map<String, Object> applyPast(@Valid @RequestBody ApplyPastIn body) {
        // the payment is run again on a deadlock inside, in its own transaction; nothing after it commits is run again (V795 review, W14)
        return service.applyPast(body.number(), body.session(), body.amount(), body.reason(), office());
    }

    /** V795 (W3): the school-fee payments confirmed after the wallet had paid their session — held for the Bursary (open ones; ?open=false
     *  the settled too) */
    @GetMapping("/api/v1/nelfund/wallet-past/late-payments")
    @PreAuthorize(READERS)
    List<Map<String, Object>> latePayments(@RequestParam(defaultValue = "true") boolean open) {
        return service.latePayments(open);
    }

    /** V795 (W3): settled once the Bursary has refunded what was paid twice, by hand, against the payment's own reference */
    @PostMapping("/api/v1/nelfund/wallet-past/late-payments/{id}/settle")
    @PreAuthorize("hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_super')")
    Map<String, Object> settleLatePayment(@PathVariable UUID id, @RequestBody Note body) {
        return service.settleLatePayment(id, body == null ? null : body.note());
    }

    /** a note of what was done */
    public record Note(@Size(max = 1000) String note) {
    }

    /** V795: the dashboards' tile — own money on wallets while past fees are owed, and what the wallet has paid on past sessions */
    @GetMapping("/api/v1/nelfund/wallet-past/figures")
    @PreAuthorize(READERS)
    Map<String, Object> pastFigures() {
        return service.pastFigures();
    }

    /** the office the request acts in */
    private static String office() {
        return AuditContextHolder.current().map(AuditContext::actorOffice).orElse(null);
    }

    @PostMapping("/api/v1/nelfund/batches")
    @PreAuthorize(BURSARY)
    Map<String, Object> load(@Valid @RequestBody Batch body) {
        return service.load(body.ref(), body.session(), body.receivedOn(), body.note(), body.rows());
    }

    @PostMapping("/api/v1/nelfund/rows/{id}/match")
    @PreAuthorize("hasAnyAuthority('OFFICE_bursar','OFFICE_registrar','OFFICE_dregistrar','OFFICE_academic','OFFICE_super')")
    Map<String, Object> match(@PathVariable UUID id, @Valid @RequestBody Match body) {
        return service.match(id, body.number(), body.note());
    }

    @PostMapping("/api/v1/nelfund/rows/{id}/reverse")
    @PreAuthorize(BURSARY)
    Map<String, Object> reverse(@PathVariable UUID id, @Valid @RequestBody Why body) {
        return service.reverse(id, body.why());
    }

    /** the Bursary credits a student's wallet by hand — a scholarship, a sponsor's off-gateway payment, a correction */
    @PostMapping("/api/v1/nelfund/credit")
    @PreAuthorize(BURSARY)
    Map<String, Object> credit(@Valid @RequestBody Credit body) {
        return service.creditWallet(body.number(), body.session(), body.amount(), body.reason(), body.source());
    }

    @PostMapping("/api/v1/nelfund/status")
    @PreAuthorize(BURSARY)
    Map<String, Object> status(@RequestBody StatusList body) {
        return service.loadStatus(body.session(), body.rows());
    }

    /** the Bursary wipes one student's wallet to zero — every entry and withdrawal — to start afresh */
    @PostMapping("/api/v1/nelfund/reset")
    @PreAuthorize(BURSARY)
    Map<String, Object> reset(@Valid @RequestBody Reset body) {
        return service.resetWallet(body.number(), body.reason());
    }

    /* ── sources of funding (a setting), the report, and withdrawals ── */

    @GetMapping("/api/v1/funding/sources")
    @PreAuthorize(READERS)
    Map<String, Object> sources() {
        return service.sources();
    }

    @PostMapping("/api/v1/funding/sources")
    @PreAuthorize(BURSARY)
    Map<String, Object> upsertSource(@Valid @RequestBody SourceIn body) {
        return service.upsertSource(body.code(), body.name(), body.nature(), body.sponsor(), body.account(), body.active(), body.note(), body.sort());
    }

    @GetMapping("/api/v1/funding/sessions/{s}/{y}/report")
    @PreAuthorize(READERS)
    Map<String, Object> report(@PathVariable String s, @PathVariable String y) {
        return service.report(s + "/" + y);
    }

    @PostMapping("/api/v1/funding/withdrawals/{id}/approve")
    @PreAuthorize(BURSARY)
    Map<String, Object> approveWithdrawal(@PathVariable UUID id) {
        return service.approveWithdrawal(id);
    }

    @PostMapping("/api/v1/funding/withdrawals/{id}/reject")
    @PreAuthorize(BURSARY)
    Map<String, Object> rejectWithdrawal(@PathVariable UUID id, @Valid @RequestBody Why body) {
        return service.rejectWithdrawal(id, body.why());
    }

    @PostMapping("/api/v1/funding/withdrawals/{id}/pay")
    @PreAuthorize(BURSARY)
    Map<String, Object> payWithdrawal(@PathVariable UUID id, @Valid @RequestBody PayIn body) {
        return service.payWithdrawal(id, body.ref(), body.paidOn());
    }
}
