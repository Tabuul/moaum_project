package ng.edu.moaum.portal.payments;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotBlank;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Checkout for the applicant, and the two webhooks the gateways call. A
 * webhook whose signature does not verify is refused before anything is
 * read from it; one that verifies is answered 200 whatever it says, and what
 * it settled is in the answer and on the record.
 */
@RestController
@RequestMapping("/api/v1/payments")
class PaymentsController {

    public record Checkout(@NotBlank String reference, String gateway) {
    }

    private final PaymentsService payments;

    PaymentsController(PaymentsService payments) {
        this.payments = payments;
    }

    /** which gateways are wired: the applicant's button says so; for a reference, whether Pay on Quickteller is offered for its payer's College */
    @GetMapping("/gateways")
    @PreAuthorize("isAuthenticated()")
    Map<String, Object> gateways(@RequestParam(required = false) String reference) {
        return payments.gateways(reference);
    }

    @PostMapping("/checkout")
    @PreAuthorize("hasAnyAuthority('OFFICE_applicant','OFFICE_student')")
    Map<String, Object> checkout(Authentication authentication, @Valid @RequestBody Checkout body) {
        return payments.checkout(UUID.fromString(authentication.getName()), body.reference(), body.gateway());
    }

    @PostMapping("/webhook/paystack")
    ResponseEntity<Map<String, Object>> paystack(@RequestBody String body, @RequestHeader(value = "x-paystack-signature", required = false) String signature) {
        if (!payments.paystackSignatureValid(body, signature)) {
            payments.refused("paystack", body);
            return ResponseEntity.status(401).body(Map.of("outcome", "signature does not verify"));
        }
        return ResponseEntity.ok(payments.paystackEvent(body));
    }

    @PostMapping("/webhook/flutterwave")
    ResponseEntity<Map<String, Object>> flutterwave(@RequestBody String body, @RequestHeader(value = "verif-hash", required = false) String hash) {
        if (!payments.flutterwaveHashValid(hash)) {
            payments.refused("flutterwave", body);
            return ResponseEntity.status(401).body(Map.of("outcome", "hash does not verify"));
        }
        return ResponseEntity.ok(payments.flutterwaveEvent(body));
    }

    /**
     * Quickteller's notification is only a hint: whatever it says, the portal
     * asks Interswitch's requery API what the reference actually settled for
     * and settles on that answer alone. So the notification is answered 200
     * and the reference it names is re-verified — nothing is credited on the
     * notification's word.
     */
    @PostMapping("/webhook/quickteller")
    ResponseEntity<Map<String, Object>> quickteller(@RequestBody(required = false) String body) {
        return ResponseEntity.ok(payments.quicktellerNotified(body));
    }

    /**
     * The Quickteller hosted page is reached by a form POST, not a link, so the
     * checkout hands the browser this endpoint; it renders the self-submitting
     * form that posts the payment to Interswitch. It reveals only what a payer
     * needs to pay a reference they already hold, so it is open like a webhook.
     */
    @GetMapping(value = "/quickteller/start", produces = "text/html;charset=UTF-8")
    ResponseEntity<String> quicktellerStart(@RequestParam String reference) {
        return ResponseEntity.ok().body(payments.quicktellerStartPage(reference));
    }

    /**
     * WebPAY returns the payer here by a POST (txnref, resp, desc, payRef,
     * apprAmt …) to the site_redirect_url the form named. Nothing posted is
     * believed: the reference is requeried and settled on Interswitch's answer,
     * and the page returns the payer to the portal. Open like a webhook.
     */
    @RequestMapping(value = "/quickteller/return", method = { RequestMethod.GET, RequestMethod.POST }, produces = "text/html;charset=UTF-8")
    ResponseEntity<String> quicktellerReturn(@RequestParam(required = false) String reference, @RequestParam Map<String, String> posted) {
        return ResponseEntity.ok().body(payments.quicktellerReturned(reference, posted));
    }

    /* ── V299: Pay on Quickteller — the two doors Interswitch calls, open like a webhook ── */

    private static final MediaType XML_UTF8 = new MediaType("text", "xml", java.nio.charset.StandardCharsets.UTF_8);
    private static final MediaType JSON_UTF8 = new MediaType("application", "json", java.nio.charset.StandardCharsets.UTF_8);

    private static ResponseEntity<String> answer(PayDirectMessages.Answer a) {
        return ResponseEntity.ok().contentType(a.json() ? JSON_UTF8 : XML_UTF8).body(a.body());
    }

    /** V433: every call counted by its address; refused when the door is kept to its list and the caller is not on it */
    private ResponseEntity<String> door(HttpServletRequest request, String kind, java.util.function.Supplier<PayDirectMessages.Answer> work) {
        if (!payments.paydirectDoorAdmits(request, kind)) {
            return ResponseEntity.status(403).contentType(MediaType.TEXT_PLAIN).body("MOAUM portal: this door answers only the addresses listed for it.");
        }
        return answer(work.get());
    }

    /**
     * Quickteller asks here about the reference the payer brought (PayDirect
     * customer validation), when the payer presses Continue. The answer names the
     * payer and the amount for a reference that may be paid, and refuses one that
     * may not; nothing moves.
     */
    @PostMapping(value = "/paydirect/validate", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectValidate(HttpServletRequest request, @RequestBody(required = false) String body) {
        return door(request, "validate", () -> payments.paydirectValidate(body));
    }

    /**
     * Interswitch reports payments here (PayDirect payment notification). A report
     * is believed only with the service username and password agreed for it; each
     * payment is settled as every payment is, and answered 0 once received.
     */
    @PostMapping(value = "/paydirect/notify", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectNotify(HttpServletRequest request, @RequestBody(required = false) String body) {
        return door(request, "notify", () -> payments.paydirectNotify(body));
    }

    /**
     * Oct 2026: the one address Interswitch asks a biller for when it takes both customer validation and payment notification —
     * the message (raw text/xml, posted to the stream) says which it is, by its root element, and is answered as at its own door.
     */
    @PostMapping(value = "/paydirect/interswitch", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectMessage(HttpServletRequest request, @RequestBody(required = false) String body) {
        return door(request, "message", () -> payments.paydirectMessage(body));
    }

    /**
     * Oct 2026: the same doors with a key in the address — the one thing Interswitch's team configures. A notification posted to
     * the keyed address is believed by the key alone; the key is generated on the Gateways screen and shown once.
     */
    @PostMapping(value = "/paydirect/interswitch/{key}", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectMessageKeyed(HttpServletRequest request, @PathVariable String key, @RequestBody(required = false) String body) {
        return door(request, "message", () -> payments.paydirectMessage(body, key));
    }

    @PostMapping(value = "/paydirect/notify/{key}", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectNotifyKeyed(HttpServletRequest request, @PathVariable String key, @RequestBody(required = false) String body) {
        return door(request, "notify", () -> payments.paydirectNotify(body, key));
    }

    @PostMapping(value = "/paydirect/validate/{key}", consumes = MediaType.ALL_VALUE)
    ResponseEntity<String> paydirectValidateKeyed(HttpServletRequest request, @PathVariable String key, @RequestBody(required = false) String body) {
        return door(request, "validate", () -> payments.paydirectValidate(body));
    }

    /** opened in a browser, each door says what it is — so the Directorate of ICT can see it is reachable before giving it to Interswitch */
    @GetMapping(value = { "/paydirect/validate", "/paydirect/notify", "/paydirect/interswitch", "/paydirect/validate/{key}", "/paydirect/notify/{key}", "/paydirect/interswitch/{key}" },
                produces = "text/plain;charset=UTF-8")
    ResponseEntity<String> paydirectDoor() {
        return ResponseEntity.ok("MOAUM portal: Quickteller (Interswitch PayDirect) may post both its customer validations and its payment notifications "
                + "to the one address /api/v1/payments/paydirect/interswitch (or each to its own: /api/v1/payments/paydirect/validate and "
                + "/api/v1/payments/paydirect/notify). This address is reachable.");
    }

    /* ── V037: the Bursary's side of the gateways ── */

    private static final String BURSARY = "hasAnyAuthority('OFFICE_bursar','OFFICE_ict','OFFICE_admin','OFFICE_super')";
    /** V520: the hanging payments desk's acts — the gateways asked again (sweep), an event resolved, a reported receipt marked not found
     *  or reopened — the Bursary's and the Students Account Officer's; none confirms a payment or changes an amount */
    private static final String HANGING_DESK = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_ict','OFFICE_admin','OFFICE_super')";
    private static final String READERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_audit','OFFICE_deputyaudit','OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_registrar','OFFICE_vc','OFFICE_dvc')";

    public record Verify(@NotBlank String reference) {
    }

    public record TestCheckout(@NotBlank String number, java.math.BigDecimal amount, String gateway) {
    }

    /** V813: on a PAYDirect reversal, paymentStands is the Bursary's decision — true: the reversal was not genuine and the payment
     *  stands (money received); false: the reversal stands; absent: not decided (finance.gateway_event.payment_stands) */
    public record Resolution(@NotBlank String resolution, Boolean paymentStands) {
    }

    /** the offices that read and recheck any payer's reference (V520: the Students Account Officer, who works the hanging payments
     *  desk, among them — not only the payer's own) */
    private static final String OFFICE_DESK = "OFFICE_(bursar|studentaccounts|ict|admin|super|audit)";

    /** whether a reference stands confirmed on the University's record — the payer's own, or any for an office; nothing is asked of a gateway (V299) */
    @GetMapping("/state")
    @PreAuthorize("isAuthenticated()")
    Map<String, Object> state(Authentication authentication, @RequestParam String reference) {
        boolean office = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().matches(OFFICE_DESK));
        return payments.stateFor(UUID.fromString(authentication.getName()), office, reference);
    }

    public record Claim(@NotBlank String reference, @NotBlank String paymentLogId, @jakarta.validation.constraints.NotNull java.time.LocalDate paidOn,
                        java.math.BigDecimal amount, String channel, String note) {
    }

    /** V480: the receipt of a Pay on Quickteller payment Interswitch has not reported — the payer's own reference, or any for an office */
    @PostMapping("/claims")
    @PreAuthorize("isAuthenticated()")
    Map<String, Object> claim(Authentication authentication, @Valid @RequestBody Claim body) {
        boolean office = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().matches("OFFICE_(bursar|ict|admin|super)"));
        return payments.claimPaydirect(UUID.fromString(authentication.getName()), office, body.reference(), body.paymentLogId(), body.paidOn(),
                body.amount(), body.channel(), body.note());
    }

    /** V480: the receipts payers reported in the period, the unconfirmed first */
    @GetMapping("/claims")
    @PreAuthorize(READERS)
    List<Map<String, Object>> claims(@RequestParam(defaultValue = "30") int days) {
        return payments.paydirectClaims(days);
    }

    public record NotFoundIn(@NotBlank @jakarta.validation.constraints.Size(min = 10, max = 500) String note) {
    }

    /** V490: a reported receipt Interswitch has no payment for — the Bursary's note, which the payer is told and reads */
    @PostMapping("/claims/{reference}/not-found")
    @PreAuthorize(HANGING_DESK)
    Map<String, Object> claimNotFound(@PathVariable String reference, @Valid @RequestBody NotFoundIn body) {
        return payments.markPaydirectClaim(reference, true, body.note());
    }

    /** V490: a receipt marked not found, reopened */
    @PostMapping("/claims/{reference}/reopen")
    @PreAuthorize(HANGING_DESK)
    Map<String, Object> claimReopen(@PathVariable String reference) {
        return payments.markPaydirectClaim(reference, false, null);
    }

    /** V480: what the Bursary sends Interswitch to re-send — unreported Pay on Quickteller references and unconfirmed receipts */
    @GetMapping("/paydirect/ask-list")
    @PreAuthorize(READERS)
    List<Map<String, Object>> askList(@RequestParam(defaultValue = "14") int days) {
        return payments.paydirectAskList(days);
    }

    /** the gateway is asked what the reference settled for: the student's own, or any for an office */
    @PostMapping("/verify")
    @PreAuthorize("isAuthenticated()")
    Map<String, Object> verify(Authentication authentication, @Valid @RequestBody Verify body) {
        boolean office = authentication.getAuthorities().stream().anyMatch(a -> a.getAuthority().matches(OFFICE_DESK));
        return payments.verifyFor(UUID.fromString(authentication.getName()), office, body.reference());
    }

    @GetMapping("/bursary")
    @PreAuthorize(READERS)
    Map<String, Object> bursary() {
        return payments.bursary();
    }

    /** the transactions behind a figure of the hanging desk (hanging, resolved, needs, abandoned), each with who paid */
    @GetMapping("/bursary/transactions")
    @PreAuthorize(READERS)
    Map<String, Object> deskTransactions(@RequestParam String kind) {
        return payments.deskTransactions(kind);
    }

    /** V568: the payers on the desk are told by the Bursary and the Students Account Officer — of what is theirs to know about money */
    private static final String PAYER_TELLERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_super')";

    public record Tell(String caseCode) {
    }

    /** V568: the payers on the hanging desk told, once per case (SHORT_PAID, REVERSED, HANGING; none named: every case) */
    @PostMapping("/bursary/tell")
    @PreAuthorize(PAYER_TELLERS)
    Map<String, Object> tellPayers(@RequestBody(required = false) Tell body) {
        return payments.tellPayers(body == null ? null : body.caseCode());
    }

    public record HangingClocks(@jakarta.validation.constraints.Min(2) @jakarta.validation.constraints.Max(336) int abandonHours,
                                @jakarta.validation.constraints.Min(1) @jakarta.validation.constraints.Max(72) int tellAfterHours) {
    }

    /** V568: when a checkout nobody paid counts as abandoned, and when a hanging payer may be told — the Bursary's to set */
    @org.springframework.web.bind.annotation.PutMapping("/bursary/hanging-setting")
    @PreAuthorize(PAYER_TELLERS)
    Map<String, Object> setHangingSetting(@Valid @RequestBody HangingClocks body) {
        return payments.setHangingSetting(body.abandonHours(), body.tellAfterHours());
    }

    @PostMapping("/test-checkout")
    @PreAuthorize(BURSARY)
    Map<String, Object> testCheckout(@Valid @RequestBody TestCheckout body) {
        return payments.testCheckout(body.number(), body.amount(), body.gateway());
    }

    @PostMapping("/sweep")
    @PreAuthorize(HANGING_DESK)
    Map<String, Object> sweep() {
        payments.sweep();
        return Map.of("swept", true);
    }

    @PostMapping("/events/{id}/resolve")
    @PreAuthorize(HANGING_DESK)
    Map<String, Object> resolve(@PathVariable UUID id, @Valid @RequestBody Resolution body) {
        return payments.resolveEvent(id, body.resolution(), body.paymentStands());
    }

    /* ── V039: keys set from the dashboard, encrypted, never read back ── */

    public record Key(@NotBlank String secret, String hash) {
    }

    @GetMapping("/gateway-config")
    @PreAuthorize(READERS)
    List<Map<String, Object>> gatewayConfig() {
        return payments.gatewayConfig();
    }

    @org.springframework.web.bind.annotation.PutMapping("/gateways/{gateway}/key")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> setKey(@PathVariable String gateway, @Valid @RequestBody Key body) {
        return payments.setKey(gateway, body.secret(), body.hash());
    }

    /** V367: whether each wired gateway would take a payment now, asked without moving money — the Bursary sees it before a payer does */
    @PostMapping("/gateways/health")
    @PreAuthorize(BURSARY)
    Map<String, Object> health() {
        return payments.health();
    }

    /** Oct 2026: a key for the notification address, generated here and shown once with the address to give Interswitch */
    @PostMapping("/gateways/paydirect/notification-key")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> newPaydirectKey() {
        return payments.newPaydirectKey();
    }

    /** V417: the keyed address shown again — to the Directorate of ICT, with a reason, each viewing on the record */
    @PostMapping("/gateways/paydirect/notification-key/show")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> showPaydirectKey() {
        return payments.showPaydirectKey();
    }

    /** V433: the door's settings — kept to its address list (never switched on blind), the silence watch, the least silence reported */
    @org.springframework.web.bind.annotation.PutMapping("/paydirect/door")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> setPaydirectDoor(@RequestBody Map<String, Object> body) {
        Object restrict = body.get("restrict");
        Object watch = body.get("watch");
        Object hours = body.get("silenceHours");
        return payments.setPaydirectDoor(restrict instanceof Boolean r ? r : null, watch instanceof Boolean w ? w : null,
                hours instanceof Number n ? n.intValue() : null);
    }

    /** V433: an address, or a range such as 41.223.145.0/24, the door answers while kept to its list */
    @PostMapping("/paydirect/door/addresses")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> addPaydirectAddress(@RequestBody Map<String, String> body) {
        return payments.addPaydirectAddress(body.get("address"), body.get("label"));
    }

    @PostMapping("/paydirect/door/addresses/remove")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> removePaydirectAddress(@RequestBody Map<String, String> body) {
        return Map.of("removed", payments.removePaydirectAddress(body.get("address")));
    }

    /** V433: the silence watch run now by an office; the scheduler runs it every quarter of an hour */
    @PostMapping("/paydirect/door/watch")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_bursar')")
    Map<String, Object> watchPaydirectNow() {
        return Map.of("told", payments.watchPaydirect(), "door", payments.paydirectDoor());
    }

    @PostMapping("/gateways/{gateway}/clear-key")
    @PreAuthorize("hasAnyAuthority('OFFICE_ict','OFFICE_admin','OFFICE_super')")
    Map<String, Object> clearKey(@PathVariable String gateway) {
        return payments.clearKey(gateway);
    }

    /* ── V299: Pay on Quickteller — the billers, the reference checks and the collections report ── */

    public record ImportRows(@jakarta.validation.constraints.NotNull List<Map<String, Object>> rows) {
    }

    public record BillerIn(@NotBlank String code, @NotBlank String name, String link, Boolean active, Boolean redirect, Boolean withAmount) {
    }

    /** the two billers, Quickteller's recent reference checks and the imported collections: the Bursary's Quickteller desk */
    @GetMapping("/paydirect")
    @PreAuthorize(READERS)
    Map<String, Object> paydirect() {
        return payments.paydirect();
    }

    /** a biller's code, name and Quickteller page, whether it is in use, whether the portal sends payers there, and whether the amount rides in the link */
    @org.springframework.web.bind.annotation.PutMapping("/paydirect/billers/{scope}")
    @PreAuthorize(BURSARY)
    Map<String, Object> setBiller(@PathVariable String scope, @Valid @RequestBody BillerIn body) {
        return payments.setPaydirectBiller(scope, body.code(), body.name(), body.link(), body.active(), body.redirect(), body.withAmount());
    }

    public record TestReference(@NotBlank String number, java.math.BigDecimal amount, Integer days) {
    }

    /** V383: a test reference for Interswitch's testers, payable for the days the Bursar chooses (1 to 14, 7 unless said) */
    @PostMapping("/paydirect/test-references")
    @PreAuthorize(BURSARY)
    Map<String, Object> testReference(@Valid @RequestBody TestReference body) {
        return payments.gatewayTestReference(body.number(), body.amount(), body.days());
    }

    /** V383: an open test reference withdrawn — it expires now */
    @PostMapping("/paydirect/test-references/{reference}/withdraw")
    @PreAuthorize(BURSARY)
    Map<String, Object> withdrawTestReference(@PathVariable String reference) {
        return payments.withdrawGatewayTestReference(reference);
    }

    /** the Quickteller collections report: each reference matched and confirmed, a short payment kept open */
    @PostMapping("/paydirect/import")
    @PreAuthorize(BURSARY)
    Map<String, Object> importPaydirect(@Valid @RequestBody ImportRows body) {
        return payments.importPaydirect(body.rows());
    }
}
