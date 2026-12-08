package ng.edu.moaum.portal.payments;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import ng.edu.moaum.portal.shared.ClientAddress;
import ng.edu.moaum.portal.shared.AuditContext;
import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Hosted checkout and the signed webhook, for Paystack and Flutterwave. The
 * reference the gateway carries is the one this portal generated, so the
 * webhook confirms exactly one fee, once, for at least the amount owed, as
 * an act attributed to the Bursary's door with the gateway's reference on
 * the record. A gateway is on when its secret is set, and off — honestly —
 * when it is not.
 */
@Service
public class PaymentsService {

    private static final Logger LOG = LoggerFactory.getLogger(PaymentsService.class);
    static final UUID NOBODY = new UUID(0, 0);

    private final PaymentsRepository repo;
    private final TransactionTemplate tx;
    /** V474: the PAYDirect door's own pool — its counter, credentials, reference questions and the record of each payment */
    private final PayDirectLane lane;
    private final PaymentsRepository laneRepo;
    private final TransactionTemplate laneTx;
    private final String envPaystack;
    private final String envFlutterwave;
    private final String envFlutterwaveHash;
    private final String envQuickteller;
    private final String envQuicktellerParts;
    private final String configKey;
    private final String portalUrl;
    private final String apiUrl;
    private final String envPaydirectUser;
    private final String envPaydirectPassword;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final tools.jackson.databind.ObjectMapper mapper = new tools.jackson.databind.ObjectMapper();

    PaymentsService(PaymentsRepository repo, PlatformTransactionManager transactions, PayDirectLane lane,
                    @Value("${moaum.payments.paystack-secret:}") String paystackSecret,
                    @Value("${moaum.payments.flutterwave-secret:}") String flutterwaveSecret,
                    @Value("${moaum.payments.flutterwave-hash:}") String flutterwaveHash,
                    @Value("${moaum.payments.quickteller-config:}") String quicktellerConfig,
                    @Value("${moaum.payments.quickteller.product-id:6498}") String qtProductId,
                    @Value("${moaum.payments.quickteller.pay-item-id:101}") String qtPayItemId,
                    @Value("${moaum.payments.quickteller.mac-key:}") String qtMacKey,
                    @Value("${moaum.payments.quickteller.chs-product-id:6207}") String qtChsProductId,
                    @Value("${moaum.payments.quickteller.chs-pay-item-id:101}") String qtChsPayItemId,
                    @Value("${moaum.payments.quickteller.chs-mac-key:}") String qtChsMacKey,
                    @Value("${moaum.payments.quickteller.sandbox:false}") boolean qtSandbox,
                    @Value("${moaum.config.key:${moaum.auth.hmac-secret:}}") String configKey,
                    @Value("${moaum.portal-url:https://moaum-portal-production.up.railway.app}") String portalUrl,
                    @Value("${moaum.api-url:}") String apiUrl,
                    @Value("${moaum.payments.paydirect.username:}") String paydirectUser,
                    @Value("${moaum.payments.paydirect.password:}") String paydirectPassword) {
        this.repo = repo;
        this.tx = new TransactionTemplate(transactions);
        this.lane = lane;
        this.laneRepo = new PaymentsRepository(lane.jdbc());
        this.laneTx = lane.tx();
        this.envPaystack = blank(paystackSecret) ? "" : paystackSecret.trim();
        this.envFlutterwave = blank(flutterwaveSecret) ? "" : flutterwaveSecret.trim();
        this.envFlutterwaveHash = blank(flutterwaveHash) ? "" : flutterwaveHash.trim();
        this.envQuickteller = blank(quicktellerConfig) ? "" : quicktellerConfig.trim();
        // the service variables, one per thing, assembled into the same JSON the dashboard stores
        if (!blank(qtMacKey)) {
            Map<String, Object> parts = new LinkedHashMap<>();
            parts.put("productId", qtProductId.trim());
            parts.put("payItemId", qtPayItemId.trim());
            parts.put("macKey", qtMacKey.trim());
            parts.put("sandbox", qtSandbox);
            if (!blank(qtChsMacKey)) {
                parts.put("chs", Map.of("productId", qtChsProductId.trim(), "payItemId", qtChsPayItemId.trim(), "macKey", qtChsMacKey.trim()));
            }
            this.envQuicktellerParts = mapper.writeValueAsString(parts);
        } else {
            this.envQuicktellerParts = "";
        }
        this.configKey = configKey == null ? "" : configKey.trim();
        this.portalUrl = portalUrl == null ? "" : portalUrl.replaceAll("/+$", "");
        this.apiUrl = apiUrl == null ? "" : apiUrl.replaceAll("/+$", "");
        this.envPaydirectUser = blank(paydirectUser) ? "" : paydirectUser.trim();
        this.envPaydirectPassword = blank(paydirectPassword) ? "" : paydirectPassword.trim();
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    /* ── the secret in force: the dashboard value (V039, encrypted at rest) if set, else the service variable ── */
    private String paystackSecret() {
        if (!configKey.isEmpty()) {
            String db = repo.gatewaySecret("paystack", configKey);
            if (db != null && !db.isBlank()) {
                return db.trim();
            }
        }
        return envPaystack;
    }

    private String flutterwaveSecret() {
        if (!configKey.isEmpty()) {
            String db = repo.gatewaySecret("flutterwave", configKey);
            if (db != null && !db.isBlank()) {
                return db.trim();
            }
        }
        return envFlutterwave;
    }

    private String flutterwaveHash() {
        if (!configKey.isEmpty()) {
            String db = repo.gatewayHash("flutterwave", configKey);
            if (db != null && !db.isBlank()) {
                return db.trim();
            }
        }
        return envFlutterwaveHash;
    }

    public boolean paystackOn() {
        return !paystackSecret().isEmpty();
    }

    public boolean flutterwaveOn() {
        return !flutterwaveSecret().isEmpty();
    }

    /* ── Quickteller on Interswitch WebPAY: two merchants, routed by the payer's College ── */

    /**
     * One WebPAY merchant: the product id Interswitch gave the University, the
     * pay item on it, and the MAC key that signs the payment form and the
     * requery. The key is a secret and lives in the encrypted slot (V052) or a
     * service variable — never in this repository.
     */
    record WebpayMerchant(String productId, String merchantCode, String payItemId, String macKey, String name) {
        /** the legacy WebPAY identity: product_id and a MAC-signed form; otherwise the current one, merchant_code */
        boolean legacy() {
            return merchantCode == null || merchantCode.isEmpty();
        }
    }

    /**
     * The University's set-up: the main merchant (product 6498, pay item 101),
     * the College of Health Sciences merchant when it has its own (product 6207),
     * and the mode. A payer whose programme's faculty is in College CHS pays the
     * College merchant; everyone else pays the University's.
     */
    record Quickteller(WebpayMerchant main, WebpayMerchant chs, boolean sandbox) {
        WebpayMerchant merchantFor(String college) {
            return "CHS".equals(college) && chs != null ? chs : main;
        }
    }

    static final String SCHOOL_NAME = "REV. FR. MOSES ORSHIO ADASU UNIVERSITY, MAKURDI";
    static final String CHS_NAME = "College of Health Sciences, MOAU Makurdi";
    static final String SCHOOL_ABBR = "MOAUM";
    static final String NAIRA = "566";

    private String quicktellerConfigJson() {
        if (!configKey.isEmpty()) {
            String db = repo.gatewaySecret("quickteller", configKey);
            if (db != null && !db.isBlank()) {
                return db.trim();
            }
        }
        return envQuickteller.isEmpty() ? envQuicktellerParts : envQuickteller;
    }

    /** the merchant described by a JSON object — productId, payItemId, macKey — or null when any is missing */
    private static WebpayMerchant merchant(Object o, String name) {
        if (!(o instanceof Map<?, ?> m)) {
            return null;
        }
        String productId = str(m.get("productId"));
        String merchantCode = str(m.get("merchantCode"));
        String payItemId = str(m.get("payItemId"));
        String macKey = str(m.get("macKey"));
        // a merchant is known by its merchant code (current WebPAY), or by its product id with the MAC key that signs the form (legacy WebPAY)
        if (payItemId.isEmpty() || (merchantCode.isEmpty() && (productId.isEmpty() || macKey.isEmpty()))) {
            return null;
        }
        return new WebpayMerchant(productId, merchantCode, payItemId, macKey, name);
    }

    Quickteller quickteller() {
        String json = quicktellerConfigJson();
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            Map<String, Object> m = mapper.readValue(json, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
            WebpayMerchant main = merchant(m, SCHOOL_NAME);
            if (main == null) {
                return null;
            }
            boolean sandbox = Boolean.parseBoolean(str(m.getOrDefault("sandbox", "false")));
            return new Quickteller(main, merchant(m.get("chs"), CHS_NAME), sandbox);
        } catch (RuntimeException notJson) {
            LOG.warn("payments: the Quickteller configuration is not the JSON it should be: {}", notJson.getMessage());
            return null;
        }
    }

    private static String str(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }

    public boolean quicktellerOn() {
        return quickteller() != null;
    }

    /** which gateways are wired, for the button to say so; "paydirect" is Pay on Quickteller, the biller page (V299) */
    public Map<String, Object> gateways() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("paystack", paystackOn());
        m.put("flutterwave", flutterwaveOn());
        m.put("quickteller", quicktellerOn());
        m.put("paydirect", repo.quicktellerRedirectOn());
        return m;
    }

    /**
     * The same, for one reference: Pay on Quickteller is offered when the biller of the
     * payer's College sends payers to its page — a College of Health Sciences payer is
     * not sent to the University's biller while the College's own is in use.
     */
    public Map<String, Object> gateways(String reference) {
        Map<String, Object> m = gateways();
        if (reference != null && !reference.isBlank()) {
            m.put("paydirect", repo.quicktellerLink(reference.trim()).isPresent());
        }
        return m;
    }

    /* ── checkout ── */

    public Map<String, Object> checkout(UUID account, String reference, String gateway) {
        /* an applicant's fee reference, or a student's (V026): the account is the applicant's account or the student's own id */
        PaymentsRepository.Reference r = repo.byReference(reference)
                .or(() -> repo.studentReference(reference))
                .or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference))
                .orElseThrow(() -> new NotFound("fee reference", reference));
        if (!owns(r, account)) {
            throw new NotFound("fee reference", reference);
        }
        if (r.confirmedAt() != null) {
            throw new DomainRuleViolation("PAY_ALREADY_CONFIRMED", "This reference is already confirmed as paid.",
                    new DomainRuleViolation.Remedy("Nothing more is owed against it.", "You"));
        }
        if (r.expiresAt().isBefore(OffsetDateTime.now())) {
            throw new DomainRuleViolation("PAY_REFERENCE_EXPIRED", "This reference has expired.",
                    new DomainRuleViolation.Remedy("Generate a new one; it is free of charge.", "You"));
        }
        /* V295: the admission checking fee is paid while the Director of ICT has Admission Status Checking open, once: a reference
           issued while it was open is not taken to a gateway after it closes, nor once the fee is paid on another reference */
        if ("CHECKING".equals(r.kind()) && r.applicationId() != null && !repo.checkingPayable(r.applicationId())) {
            throw new DomainRuleViolation("ADMISSION_CHECKING_NOT_PAYABLE", "The admission checking fee cannot be paid now: Admission Status Checking is closed, or the fee is already paid.",
                    new DomainRuleViolation.Remedy("Admission Status on the applicant portal says which. A fee already paid is never charged again.", "You"));
        }
        /* V727: a transfer fee reference is taken to a gateway only while it is for what the application owes now — linked to a live
           application and drawn for its balance; one left open for another figure (a payment linked since, a revised fee, the
           application ended) is not paid */
        /* V735: a Summer reference is taken to a gateway only while the Summer is open and every charge it was drawn for is still owed */
        if (summer(r) && !repo.summerPayable(r.reference())) {
            throw new DomainRuleViolation("SUMMER_REFERENCE_STALE", "This reference is no longer for what you owe, or the Summer Semester's registration has closed.",
                    new DomainRuleViolation.Remedy("The Summer Semester page draws the reference for what you owe now. A payment already made is never charged again.", "You"));
        }
        /* V752: a SIWES reference is taken to a gateway only while the SIWES window is open, the student eligible and the fee unpaid */
        if (siwes(r) && !repo.siwesPayable(r.reference())) {
            throw new DomainRuleViolation("SIWES_REFERENCE_STALE", "This reference can no longer be paid: the SIWES registration fee is already paid, SIWES registration is closed, or you are not eligible.",
                    new DomainRuleViolation.Remedy("The SIWES page says where you stand and draws a reference while the fee is owed. A payment already made is never charged again.", "You"));
        }
        /* V795: a past session's school-fee reference (the historical door's) is taken to a gateway only while it is for what the account owes
           now and the session is not under review — the wallet may have paid the session since it was drawn */
        String historicalStale = "FEES".equals(r.kind()) ? repo.historicalStale(r.reference()) : null;
        if (historicalStale != null) {
            throw new DomainRuleViolation("HFA_REFERENCE_STALE", words(historicalStale),
                    new DomainRuleViolation.Remedy("Draw a new reference from the outstanding fees for what is owed now. A payment already made is never charged again.", "You"));
        }
        if (transfer(r) && !repo.transferPayable(r.reference())) {
            throw new DomainRuleViolation("TRANSFER_REFERENCE_STALE", "This reference is no longer for what you owe. Pay the transfer fee from the transfer page.",
                    new DomainRuleViolation.Remedy("The transfer page draws the reference for the balance owed now. A payment already made is never charged again.", "You"));
        }
        /* V766: a transfer application fee reference is taken to a gateway only while its application is a draft with the fee unsettled */
        if ("IUT_APPLICATION".equals(r.kind()) && !repo.iutPayable(r.reference())) {
            throw iutStale();
        }
        String g = gateway == null ? (paystackOn() ? "paystack" : flutterwaveOn() ? "flutterwave" : quicktellerOn() ? "quickteller"
                : repo.quicktellerLink(r.reference()).isPresent() ? "paydirect" : "") : gateway.trim().toLowerCase();
        if ("paydirect".equals(g)) {
            return payOnQuickteller(r, account);
        }
        String back = backOf(r, account);
        /* the card gateways open a checkout on an email address; a record without one (a migrated student
           who never gave a contact) cannot be sent to them — say so, rather than fail inside the request */
        if (("paystack".equals(g) || "flutterwave".equals(g)) && (r.email() == null || r.email().isBlank())) {
            throw new DomainRuleViolation("PAY_NO_EMAIL", "A card checkout needs an email address on your record, and none is recorded.",
                    new DomainRuleViolation.Remedy("Add your email under Contact and try again, or pay by Quickteller, by bank transfer, or at a branch against the reference.", "You"));
        }
        String url;
        if ("paystack".equals(g) && paystackOn()) {
            url = paystackInitialize(r, back);
        } else if ("flutterwave".equals(g) && flutterwaveOn()) {
            url = flutterwaveInitialize(r, back);
        } else if ("quickteller".equals(g) && quicktellerOn()) {
            // Quickteller's page is reached by a form POST, so the browser is sent to
            // this portal's own /quickteller/start, which renders the self-posting form.
            url = quicktellerStartUrl(r.reference());
        } else {
            throw new DomainRuleViolation("PAY_GATEWAY_NOT_WIRED", "Card and USSD payment arrive when a payment gateway is wired to the portal.",
                    new DomainRuleViolation.Remedy("Pay by bank transfer or at a bank branch against the reference; the Bursary confirms it against the bank's record.", "Bursary"));
        }
        final String chosen = g;
        AuditContextHolder.with(new AuditContext(account, "bursar", "checkout opened for " + r.reference(), null, null),
                () -> tx.execute(st -> { repo.attempt(r.reference(), chosen, r.kind(), account); return null; }));
        return Map.of("url", url, "gateway", g, "reference", r.reference());
    }

    /**
     * Pay on Quickteller (V299): the payer is sent to the biller's own Quickteller
     * page with the portal's reference in cid — unchanged, as the portal issued it —
     * and the amount when the biller carries it. Quickteller checks the reference
     * with the portal when the payer presses Continue, and the payment comes back
     * by Interswitch's notification or the collections report. The attempt is kept,
     * so the Bursary sees who went to pay and has not yet been confirmed.
     */
    private Map<String, Object> payOnQuickteller(PaymentsRepository.Reference r, UUID account) {
        PaymentsRepository.QuicktellerLink link = repo.quicktellerLink(r.reference()).orElseThrow(() -> new DomainRuleViolation("PAY_QUICKTELLER_OFF",
                "Pay on Quickteller is not offered for this payment.",
                new DomainRuleViolation.Remedy("Choose another way to pay on this page, or pay by bank transfer or at a branch against the reference.", "Bursary")));
        AuditContextHolder.with(new AuditContext(account, "bursar", "Quickteller opened for " + r.reference(), null, null),
                () -> tx.execute(st -> { repo.attempt(r.reference(), "paydirect", r.kind(), account); return null; }));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("url", link.url());
        out.put("gateway", "paydirect");
        out.put("reference", link.reference());
        out.put("amount", link.amount());
        out.put("withAmount", link.withAmount());
        out.put("biller", link.billerName());
        out.put("billerCode", link.billerCode());
        out.put("scope", link.scope());
        return out;
    }

    private String paystackInitialize(PaymentsRepository.Reference r, String back) {
        long kobo = r.amount().movePointRight(2).longValueExact();
        String body = mapper.writeValueAsString(Map.of("email", r.email(), "amount", kobo, "reference", r.reference(), "callback_url", back,
                "metadata", Map.of("application", r.applicationNo() == null ? "" : r.applicationNo(), "kind", r.kind() == null ? "" : r.kind())));
        Map<String, Object> answer = post("https://api.paystack.co/transaction/initialize", body, "Bearer " + paystackSecret());
        Object data = answer.get("data");
        if (!(data instanceof Map<?, ?> d) || d.get("authorization_url") == null) {
            throw new DomainRuleViolation("PAY_GATEWAY_REFUSED", "The payment gateway did not open a checkout: " + answer.getOrDefault("message", "no answer"),
                    new DomainRuleViolation.Remedy("Try again in a moment, or pay by transfer against the reference.", "Bursary"));
        }
        return String.valueOf(d.get("authorization_url"));
    }

    private String flutterwaveInitialize(PaymentsRepository.Reference r, String back) {
        String body = mapper.writeValueAsString(Map.of("tx_ref", r.reference(), "amount", r.amount().toPlainString(), "currency", "NGN",
                "redirect_url", back, "customer", Map.of("email", r.email()),
                "customizations", Map.of("title", "MOAUM " + nameOf(r))));
        Map<String, Object> answer = post("https://api.flutterwave.com/v3/payments", body, "Bearer " + flutterwaveSecret());
        Object data = answer.get("data");
        if (!(data instanceof Map<?, ?> d) || d.get("link") == null) {
            throw new DomainRuleViolation("PAY_GATEWAY_REFUSED", "The payment gateway did not open a checkout: " + answer.getOrDefault("message", "no answer"),
                    new DomainRuleViolation.Remedy("Try again in a moment, or pay by transfer against the reference.", "Bursary"));
        }
        return String.valueOf(d.get("link"));
    }

    /* ── Quickteller WebPAY: the hosted page is reached by a self-posting form; the payer returns by a POST ── */

    private String apiBase() {
        // the browser (and Interswitch) reach the API on its own public URL if it is
        // set, else through the portal's BFF, which forwards /api to the API
        return apiUrl.isEmpty() ? portalUrl + "/api/bff" : apiUrl;
    }

    private String quicktellerStartUrl(String reference) {
        return apiBase() + "/api/v1/payments/quickteller/start?reference=" + reference;
    }

    /** where WebPAY sends the payer back: this portal's own return door, the reference named so nothing depends on what the gateway posts */
    private String quicktellerReturnUrl(String reference) {
        return apiBase() + "/api/v1/payments/quickteller/return?reference=" + reference;
    }

    private static String quicktellerPayEndpoint(boolean sandbox) {
        return sandbox ? "https://sandbox.interswitchng.com/collections/w/pay"
                : "https://webpay.interswitchng.com/collections/w/pay";
    }

    private static String quicktellerRequeryEndpoint(boolean sandbox) {
        return sandbox ? "https://sandbox.interswitchng.com/collections/api/v1/gettransaction.json"
                : "https://webpay.interswitchng.com/collections/api/v1/gettransaction.json";
    }

    /** the identifier a WebPAY requery's answer is recorded under, for every kind of reference (the gateway event, the receipt's note,
     *  the ICT payment support desk): its payment reference when the answer carries one (blank included), else its Retrieval Reference
     *  Number, else the transaction reference asked — the rule as it always stood, unchanged by V766 */
    static String webpayProviderRef(Map<?, ?> a, String txnRef) {
        return a.get("PaymentReference") != null ? String.valueOf(a.get("PaymentReference"))
                : a.get("RetrievalReferenceNumber") != null ? String.valueOf(a.get("RetrievalReferenceNumber")) : txnRef;
    }

    /** every identifier WebPAY's requery answer gives the payment it confirms: its payment reference, its Retrieval Reference Number
     *  and the transaction reference asked, in that order, blank ones dropped. Interswitch's settlement report may list the payment by
     *  any one of them, so a transfer applicant's reference keeps them all (V766, round 6: v5v-2) */
    static java.util.List<String> webpayIdentifiers(Map<?, ?> answer, String txnRef) {
        return identifiers(answer.get("PaymentReference"), answer.get("RetrievalReferenceNumber"), txnRef);
    }

    /** what a WebPAY requery passes to settle as the payment's identifiers: every one for a transfer applicant's reference (its
     *  gateway_refs), nothing for any other kind, whose confirmation records providerRef alone as it always did (V766, round 7) */
    static java.util.List<String> webpayGatewayRefs(String kind, Map<?, ?> answer, String txnRef) {
        return "IUT_APPLICATION".equals(kind) ? webpayIdentifiers(answer, txnRef) : null;
    }

    /** the identifiers given, in order, each once, the blank ones dropped */
    static java.util.List<String> identifiers(Object... given) {
        java.util.LinkedHashSet<String> out = new java.util.LinkedHashSet<>();
        for (Object g : given) {
            String s = g == null ? "" : String.valueOf(g).trim();
            if (!s.isEmpty()) {
                out.add(s);
            }
        }
        return java.util.List.copyOf(out);
    }

    /** the fee named as the gateway shows it to the payer, by the reference's kind */
    static String feeName(String kind) {
        return switch (kind == null ? "" : kind) {
            case "FEES" -> "school fees";
            case "ACCEPTANCE", "PG_ACCEPTANCE" -> "acceptance fee";
            case "CHECKING" -> "admission checking fee";
            case "PG_CHECKING" -> "postgraduate checking fee";
            case "PG_APPLICATION" -> "postgraduate application fee";
            case "JUPEB_APPLICATION" -> "JUPEB application fee";
            case "JUPEB_STATUS_CHECKING" -> "JUPEB admission status checking fee";
            case "JUPEB_ACCEPTANCE" -> "JUPEB acceptance fee";
            case "JUPEB_SCHOOL_FIRST", "JUPEB_SCHOOL_SECOND", "JUPEB_SCHOOL_FULL" -> "JUPEB school fees";
            case "JUPEB_PAID_TWICE" -> "JUPEB payment owed back";   // V804: never charged; named only if it is ever read
            case "IUT_APPLICATION" -> "Inter-university transfer application fee";
            default -> "application fee";
        };
    }

    /** V766: a transfer application fee reference that may no longer be paid (admissions.iut_reference_payable) */
    static DomainRuleViolation iutStale() {
        return new DomainRuleViolation("IUT_REFERENCE_STALE", "This reference can no longer be paid: the application fee is already settled or no longer charged, or the application was withdrawn or decided.",
                new DomainRuleViolation.Remedy("Your application page shows where you stand. A payment already made is never charged again.", "You"));
    }

    /** where the gateway returns the payer after this kind of fee: the page that shows it paid */
    private static String backPath(String kind) {
        return switch (kind) {
            case "FEES" -> "/student/fees";
            case "ACCEPTANCE" -> "/applicant/accept";
            case "CHECKING" -> "/applicant/admission";
            case "PG_APPLICATION", "PG_CHECKING", "PG_ACCEPTANCE" -> "/pg/portal";
            case "JUPEB_APPLICATION", "JUPEB_STATUS_CHECKING", "JUPEB_ACCEPTANCE", "JUPEB_SCHOOL_FIRST", "JUPEB_SCHOOL_SECOND", "JUPEB_SCHOOL_FULL", "JUPEB_PAID_TWICE" -> "/jupeb/portal";
            case "IUT_APPLICATION" -> "/transfer/portal";
            default -> "/applicant/fee";
        };
    }

    private String backUrl(String kind, String reference) {
        return portalUrl + backPath(kind) + "?paid=" + reference;
    }

    /** a student's GST fee reference: paid like any student reference, but named the GST fee at the gateway and returned to the GST page */
    private boolean gst(PaymentsRepository.Reference r) {
        return "FEES".equals(r.kind()) && repo.gstReference(r.reference());
    }

    /** V727: a student's inter-departmental transfer fee reference: paid like any student reference, named the transfer fee at the
     *  gateway and returned to the transfer page */
    private boolean transfer(PaymentsRepository.Reference r) {
        return "FEES".equals(r.kind()) && repo.transferReference(r.reference());
    }

    /** V735: a student's Summer Semester fees reference: paid like any student reference, named the Summer Semester fees at the gateway
     *  and returned to the Summer Semester page */
    private boolean summer(PaymentsRepository.Reference r) {
        return "FEES".equals(r.kind()) && repo.summerReference(r.reference());
    }

    /** V752: a student's SIWES registration fee reference: paid like any student reference, named the SIWES registration fee at the
     *  gateway and returned to the SIWES page */
    private boolean siwes(PaymentsRepository.Reference r) {
        return "FEES".equals(r.kind()) && repo.siwesReference(r.reference());
    }

    /** a database refusal's words without its code ("HFA_REFERENCE_STALE: nothing is owed …" → "Nothing is owed …") */
    private static String words(String coded) {
        String w = coded == null ? "" : coded.replaceFirst("^[A-Z][A-Z0-9_]+: ", "");
        return w.isEmpty() ? w : Character.toUpperCase(w.charAt(0)) + w.substring(1);
    }

    /** the fee as the gateway names it to the payer */
    private String nameOf(PaymentsRepository.Reference r) {
        return gst(r) ? "GST fee" : transfer(r) ? "inter-departmental transfer fee" : summer(r) ? "Summer Semester fees"
                : siwes(r) ? "SIWES registration fee" : feeName(r.kind());
    }

    /** where the gateway returns the payer: the page that shows this fee paid, which verifies the reference on arrival — V724: a
     *  school-fee reference the applicant paid from the applicant dashboard returns there, not to the student portal the fee opens */
    private String backOf(PaymentsRepository.Reference r, UUID payer) {
        if ("FEES".equals(r.kind()) && payer != null && r.applicantAccountId() != null && payer.equals(r.applicantAccountId()) && !payer.equals(r.accountId())) {
            return portalUrl + "/applicant/admission?paid=" + r.reference();
        }
        if (gst(r)) {
            return portalUrl + "/student/gst?paid=" + r.reference();
        }
        if (summer(r)) {
            return portalUrl + "/student/summer?paid=" + r.reference();
        }
        if (siwes(r)) {
            return portalUrl + "/student/siwes?paid=" + r.reference();
        }
        return transfer(r) ? portalUrl + "/student/transfer?paid=" + r.reference() : backUrl(r.kind(), r.reference());
    }

    /** whose reference it is: the account it was drawn for — and, since V724, for a student's school-fee reference, the applicant account
     *  that owns the student: a fresh admit pays the session's school fees from the applicant dashboard before the student portal opens */
    private static boolean owns(PaymentsRepository.Reference r, UUID account) {
        return r.accountId().equals(account) || (r.applicantAccountId() != null && r.applicantAccountId().equals(account));
    }

    /** a reference wherever it lives: an applicant's fee, a student's fee, a postgraduate applicant's fee, a JUPEB candidate's fee */
    private PaymentsRepository.Reference anyReference(String reference) {
        return repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference)).orElse(null);
    }

    /** the merchant a reference is paid to: the College of Health Sciences' own when the payer's programme is in that College */
    WebpayMerchant merchantFor(Quickteller q, String reference) {
        return q.merchantFor(repo.collegeOfReference(reference));
    }

    /** WebPAY's form hash: SHA-512 of txn_ref + product_id + pay_item_id + amount + site_redirect_url + MAC key, upper-case hex */
    public static String webpayHash(String txnRef, String productId, String payItemId, long kobo, String redirect, String macKey) {
        return sha512Hex(txnRef + productId + payItemId + kobo + redirect + macKey).toUpperCase();
    }

    /**
     * The self-submitting form that carries the payment to Interswitch's hosted
     * page. WebPAY refuses a transaction reference it has already seen, so each
     * visit is its own attempt with its own txn_ref — the fee reference the first
     * time, then the reference with -A2, -A3 … — remembered on the attempt row so
     * the requery and the return find the payment whichever attempt paid.
     */
    public String quicktellerStartPage(String referenceIn) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        Quickteller q = quickteller();
        PaymentsRepository.Reference r = anyReference(reference);
        if (q == null || r == null) {
            return notice("This payment could not be started", "The reference is not one this portal is waiting on, or Quickteller is not configured.");
        }
        if (r.confirmedAt() != null) {
            return notice("Already paid", "This reference is already confirmed as paid; nothing more is owed against it.");
        }
        if (r.expiresAt() != null && r.expiresAt().isBefore(OffsetDateTime.now())) {
            return notice("This reference has expired", "Generate a new one on the portal; it is free of charge.");
        }
        // V295: as at the checkout, the admission checking fee is paid only while Admission Status Checking is open, and once
        if ("CHECKING".equals(r.kind()) && r.applicationId() != null && !repo.checkingPayable(r.applicationId())) {
            return notice("The admission checking fee cannot be paid now", "Admission Status Checking is closed, or the fee is already paid; Admission Status on the applicant portal says which. A fee already paid is never charged again.");
        }
        // V735: as at the checkout, a Summer reference is paid only while the Summer is open and it is for what is owed now
        if (summer(r) && !repo.summerPayable(r.reference())) {
            return notice("This reference is no longer for what you owe", "Pay from the Summer Semester page; it draws the reference for what you owe now, while registration is open. A payment already made is never charged again.");
        }
        // V752: as at the checkout, a SIWES reference is paid only while the window is open, the student eligible and the fee unpaid
        if (siwes(r) && !repo.siwesPayable(r.reference())) {
            return notice("This reference can no longer be paid", "The SIWES registration fee is already paid, SIWES registration is closed, or you are not eligible; the SIWES page says which. A payment already made is never charged again.");
        }
        // V795: as at the checkout, a past session's school-fee reference is paid only while it is for what the account owes now
        String historicalStale = "FEES".equals(r.kind()) ? repo.historicalStale(r.reference()) : null;
        if (historicalStale != null) {
            return notice("This reference is no longer for what you owe", words(historicalStale) + ". Draw a new reference from your outstanding fees. A payment already made is never charged again.");
        }
        // V727: as at the checkout, a transfer fee reference is paid only while it is for what the application owes now
        if (transfer(r) && !repo.transferPayable(r.reference())) {
            return notice("This reference is no longer for what you owe", "Pay the transfer fee from the transfer page; it draws the reference for the balance owed now. A payment already made is never charged again.");
        }
        // V766: as at the checkout, a transfer application fee reference is paid only while its application is a draft with the fee unsettled
        if ("IUT_APPLICATION".equals(r.kind()) && !repo.iutPayable(r.reference())) {
            return notice("This reference can no longer be paid", "The application fee is already settled or no longer charged, or the application was withdrawn or decided; your application page shows where you stand. A payment already made is never charged again.");
        }
        WebpayMerchant m = merchantFor(q, r.reference());
        long kobo = r.amount().movePointRight(2).longValueExact();
        int attempts = repo.quicktellerAttempts(r.reference()).size();
        String txnRef = attempts == 0 ? r.reference() : r.reference() + "-A" + (attempts + 1);
        String action = quicktellerPayEndpoint(q.sandbox());
        String back = quicktellerReturnUrl(r.reference());
        String hash = m.legacy() ? webpayHash(txnRef, m.productId(), m.payItemId(), kobo, back, m.macKey()) : null;
        AuditContextHolder.with(new AuditContext(r.accountId(), "bursar", "Quickteller attempt " + txnRef, null, null),
                () -> tx.execute(st -> { repo.quicktellerAttempt(r.reference(), txnRef, r.kind(), r.accountId()); return null; }));
        StringBuilder f = new StringBuilder();
        f.append("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">")
                .append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">")
                .append("<title>Opening Quickteller…</title></head>")
                .append("<body style=\"font:15px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#1c1c1c;margin:0;padding:48px 20px;text-align:center\">")
                .append("<p>Opening the secure Interswitch payment page for <strong>").append(esc(r.reference())).append("</strong> — ")
                .append(esc(m.name())).append("…</p>")
                .append("<p style=\"color:#666\">If it does not open in a moment, press the button.</p>")
                .append("<form id=\"qt\" method=\"POST\" action=\"").append(esc(action)).append("\">");
        if (m.legacy()) {
            field(f, "product_id", m.productId());
        } else {
            field(f, "merchant_code", m.merchantCode());
        }
        field(f, "pay_item_id", m.payItemId());
        field(f, "pay_item_name", SCHOOL_ABBR + " " + nameOf(r));
        field(f, "amount", Long.toString(kobo));
        field(f, "currency", NAIRA);
        field(f, "site_redirect_url", back);
        field(f, "site_name", portalUrl.replaceFirst("^https?://", ""));
        field(f, "txn_ref", txnRef);
        field(f, "cust_id", r.applicationNo() == null ? r.reference() : r.applicationNo());
        field(f, "cust_id_desc", "FEES".equals(r.kind()) ? "Matriculation number" : "Application number");
        field(f, "cust_name", r.applicationNo() == null ? r.reference() : r.applicationNo());
        if (hash != null) {
            field(f, "hash", hash);
        }
        f.append("<button type=\"submit\" style=\"font:inherit;padding:10px 18px;border:0;border-radius:8px;background:#0a7d3f;color:#fff;cursor:pointer\">Pay with Quickteller</button>")
                .append("</form><script>document.getElementById('qt').submit();</script></body></html>");
        return f.toString();
    }

    /**
     * WebPAY sends the payer back here by a POST (txnref, resp, desc, payRef,
     * apprAmt …). None of it is believed: the reference is requeried and settled
     * on Interswitch's answer, then the payer is returned to the page that shows
     * the fee — by a page that redirects itself, so the return works whether
     * Interswitch reached the API directly or through the portal's BFF.
     */
    public String quicktellerReturned(String referenceParam, Map<String, String> posted) {
        String txnRef = str(posted.getOrDefault("txnref", posted.getOrDefault("txn_ref", "")));
        String reference = str(referenceParam);
        if (reference.isEmpty() && !txnRef.isEmpty()) {
            reference = repo.referenceOfTxnRef(txnRef).orElse(txnRef.replaceFirst("-A\\d+$", ""));
        }
        reference = reference.toUpperCase();
        PaymentsRepository.Reference r = reference.isEmpty() ? null : anyReference(reference);
        if (r == null) {
            log("quickteller", "RETURN", "return", reference.isEmpty() ? null : reference, txnRef.isEmpty() ? null : txnRef, null,
                    str(posted.get("resp")), true, "UNKNOWN_REFERENCE", safeJson(posted));
            return notice("This payment could not be matched", "The gateway returned a reference this portal is not waiting on. Nothing has been charged against your record; contact the Bursary with your payment reference.");
        }
        String resp = str(posted.get("resp"));
        String desc = str(posted.get("desc"));
        log("quickteller", "RETURN", "return", r.reference(), txnRef.isEmpty() ? null : txnRef,
                posted.get("apprAmt") == null || str(posted.get("apprAmt")).isEmpty() ? null : new BigDecimal(str(posted.get("apprAmt"))).movePointLeft(2),
                resp.isEmpty() ? null : resp, true, "00".equals(resp) ? "IGNORED" : "NOT_SUCCESSFUL", safeJson(posted));
        Map<String, Object> outcome;
        try {
            outcome = verify(r.reference(), "RETURN");
        } catch (RuntimeException e) {
            LOG.warn("payments: the Quickteller return for {} could not be verified: {}", r.reference(), e.getMessage());
            outcome = Map.of("outcome", "could not verify");
        }
        String said = String.valueOf(outcome.getOrDefault("outcome", ""));
        boolean paid = r.confirmedAt() != null || "SETTLED".equals(said) || "already confirmed".equals(said) || "ALREADY_SETTLED".equals(said);
        String back = backOf(r, repo.lastAttemptAccount(r.reference()).orElse(null)) + (paid ? "" : "&outcome=" + enc(resp.isEmpty() ? "pending" : resp + " " + desc));
        String title = paid ? "Payment received" : "Payment not confirmed";
        String body = paid ? "Your " + nameOf(r) + " against " + r.reference() + " is confirmed. Returning you to the portal…"
                : "Interswitch answered " + (resp.isEmpty() ? "nothing yet" : resp + (desc.isEmpty() ? "" : " — " + desc)) + " for " + r.reference()
                + ". If you were debited, the portal re-checks the reference every ten minutes and confirms it when Interswitch does. Returning you to the portal…";
        return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
                + "<meta http-equiv=\"refresh\" content=\"2;url=" + esc(back) + "\"><title>" + esc(title) + "</title></head>"
                + "<body style=\"font:15px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#1c1c1c;margin:0;padding:48px 20px;text-align:center\"><h1 style=\"font-size:18px\">"
                + esc(title) + "</h1><p style=\"color:#555\">" + esc(body) + "</p><p><a href=\"" + esc(back) + "\">Continue</a></p>"
                + "<script>setTimeout(function(){location.replace(" + mapper.writeValueAsString(back) + ")},1200);</script></body></html>";
    }

    private String safeJson(Map<String, String> posted) {
        try {
            Map<String, String> copy = new LinkedHashMap<>();
            posted.forEach((k, v) -> { if (!"cardNum".equalsIgnoreCase(k)) copy.put(k, v != null && v.length() > 500 ? v.substring(0, 500) : v); });
            return mapper.writeValueAsString(copy);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static void field(StringBuilder f, String name, String value) {
        f.append("<input type=\"hidden\" name=\"").append(esc(name)).append("\" value=\"").append(esc(value == null ? "" : value)).append("\">");
    }

    private static String notice(String title, String body) {
        return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>"
                + esc(title) + "</title></head><body style=\"font:15px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#1c1c1c;margin:0;padding:48px 20px;text-align:center\"><h1 style=\"font-size:18px\">"
                + esc(title) + "</h1><p style=\"color:#555\">" + esc(body) + "</p></body></html>";
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    static String sha512Hex(String s) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-512");
            return HexFormat.of().formatHex(md.digest(s.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Quickteller's notification is a hint only: find the reference in it and requery Interswitch. */
    public Map<String, Object> quicktellerNotified(String body) {
        String reference = null;
        try {
            Map<String, Object> m = mapper.readValue(body == null || body.isBlank() ? "{}" : body, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
            for (String k : new String[] { "merchantreference", "transactionreference", "txnref", "txn_ref", "paymentReference", "MerchantReference", "TransactionReference" }) {
                if (m.get(k) != null && !String.valueOf(m.get(k)).isBlank()) {
                    reference = String.valueOf(m.get(k));
                    break;
                }
            }
        } catch (RuntimeException notJson) {
            LOG.warn("payments: the Quickteller notification was not JSON: {}", notJson.getMessage());
        }
        if (reference == null || reference.isBlank()) {
            log("quickteller", "WEBHOOK", null, null, null, null, null, true, "IGNORED", body != null && body.length() < 20000 ? body : null);
            return Map.of("outcome", "ignored");
        }
        // the notification may name an attempt's txn_ref rather than the fee reference
        final String named = reference.trim();
        reference = repo.referenceOfTxnRef(named).orElse(named.replaceFirst("-A\\d+$", ""));
        try {
            return verify(reference, "WEBHOOK");
        } catch (RuntimeException e) {
            LOG.warn("payments: the Quickteller notification for {} could not be verified: {}", reference, e.getMessage());
            return Map.of("outcome", "could not verify", "reference", reference);
        }
    }

    /* ── Pay on Quickteller (V299): what Interswitch asks the portal, and what it tells it ── */

    /** the service username and password Interswitch sends with each payment notification: set on the dashboard (encrypted) or as service variables */
    /** what a notification is believed by: the service username and password Interswitch sends in it, or the key carried in the
     *  notification address Interswitch was given (Oct 2026: their team configures only the address), or both */
    record PayDirectCredentials(String username, String password, String notificationKey) {
        boolean hasPair() { return !username.isEmpty() && !password.isEmpty(); }
        boolean hasKey() { return !notificationKey.isEmpty(); }
    }

    PayDirectCredentials paydirectCredentials() {
        return paydirectCredentials(repo);
    }

    /** V474: read through the given repository — the door's own pool when Interswitch is waiting */
    private PayDirectCredentials paydirectCredentials(PaymentsRepository from) {
        String user = envPaydirectUser;
        String pass = envPaydirectPassword;
        String key = "";
        if (!configKey.isEmpty()) {
            String db = from.gatewaySecret("paydirect", configKey);
            if (db != null && !db.isBlank()) {
                try {
                    Map<String, Object> m = mapper.readValue(db, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
                    user = str(m.get("serviceUsername"));
                    pass = str(m.get("servicePassword"));
                    key = str(m.get("notificationKey"));
                } catch (RuntimeException notJson) {
                    // a value kept from before V299 (the query API's client id and secret) is not a notification credential
                    user = "";
                    pass = "";
                }
            }
        }
        PayDirectCredentials c = new PayDirectCredentials(user, pass, key);
        return c.hasPair() || c.hasKey() ? c : null;
    }

    /** believed by the key in the address it was posted to, or by the username and password in it */
    private boolean paydirectAuthentic(String user, String pass, String keyInAddress) {
        PayDirectCredentials c = paydirectCredentials(laneRepo);
        if (c == null) {
            return false;
        }
        if (keyInAddress != null && c.hasKey()
                && java.security.MessageDigest.isEqual(c.notificationKey().getBytes(StandardCharsets.UTF_8), keyInAddress.trim().getBytes(StandardCharsets.UTF_8))) {
            return true;
        }
        return c.hasPair() && user != null && pass != null
                && java.security.MessageDigest.isEqual(c.username().getBytes(StandardCharsets.UTF_8), user.trim().getBytes(StandardCharsets.UTF_8))
                && java.security.MessageDigest.isEqual(c.password().getBytes(StandardCharsets.UTF_8), pass.trim().getBytes(StandardCharsets.UTF_8));
    }

    /** a new key for the notification address, kept beside any username and password; the address is returned once */
    public Map<String, Object> newPaydirectKey() {
        if (configKey.isEmpty()) {
            throw new DomainRuleViolation("PAY_NO_CONFIG_KEY", "The portal has no passphrase to encrypt a gateway key with.",
                    new DomainRuleViolation.Remedy("Set MOAUM_CONFIG_KEY (or MOAUM_AUTH_HMAC_SECRET) on the API service; a key is never stored in the clear.", "Directorate of ICT"));
        }
        byte[] raw = new byte[24];
        new java.security.SecureRandom().nextBytes(raw);
        String key = java.util.HexFormat.of().formatHex(raw);
        PayDirectCredentials c = paydirectCredentials();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("serviceUsername", c == null ? "" : c.username());
        m.put("servicePassword", c == null ? "" : c.password());
        m.put("notificationKey", key);
        String stored = json(m);
        String last4 = key.substring(key.length() - 4);
        AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> { repo.setGatewaySecret("paydirect", stored, null, "LIVE", last4, configKey); return null; }));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("url", apiBase() + "/api/v1/payments/paydirect/interswitch/" + key);
        out.put("last4", last4);
        return out;
    }

    /** V417: the keyed address shown again to the Directorate of ICT; the viewing is a row on the record, with the reason given */
    public Map<String, Object> showPaydirectKey() {
        PayDirectCredentials c = paydirectCredentials();
        if (c == null || !c.hasKey()) {
            throw new DomainRuleViolation("PAY_PD_NO_KEY", "No keyed notification address is set.",
                    new DomainRuleViolation.Remedy("Generate one; it is shown when generated.", "Directorate of ICT"));
        }
        AuditContext ctx = AuditContextHolder.required();
        AuditContextHolder.with(ctx, () -> tx.execute(st -> repo.noteSecretView("paydirect", "notification key", ctx.reason())));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("url", apiBase() + "/api/v1/payments/paydirect/interswitch/" + c.notificationKey());
        out.put("last4", c.notificationKey().substring(c.notificationKey().length() - 4));
        return out;
    }

    /** a username and password set after a key keep the key */
    private String withExistingKey(String pairJson) {
        PayDirectCredentials c = paydirectCredentials();
        if (c == null || !c.hasKey()) {
            return pairJson;
        }
        try {
            Map<String, Object> m = new LinkedHashMap<>(mapper.readValue(pairJson, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { }));
            m.put("notificationKey", c.notificationKey());
            return json(m);
        } catch (RuntimeException notJson) {
            return pairJson;
        }
    }

    /** V407: the gateway's own words for the log when it gave no ResponseDescription — its answer, compact, or "empty answer" */
    private String gatewaySaid(Map<String, Object> a) {
        if (a.get("ResponseDescription") != null) {
            return String.valueOf(a.get("ResponseDescription"));
        }
        if (a.isEmpty()) {
            return "empty answer";
        }
        String s = json(a);
        return s == null ? "no answer" : s.length() > 180 ? s.substring(0, 180) + "…" : s;
    }

    private String json(Map<String, ?> m) {
        try {
            return mapper.writeValueAsString(m);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /**
     * Quickteller's question about a reference, asked when the payer presses Continue
     * (PayDirect customer validation). The answer comes from the reference itself: a
     * reference the portal generated, unpaid, unexpired and payable now is answered
     * with the payer's name and the amount it asks; anything else is refused, so a
     * reference already paid cannot be paid twice. Nothing moves; the question and
     * the answer are kept on the log. The credentials are not asked for here — the
     * answer tells no more than the reference's holder already knows.
     */
    public PayDirectMessages.Answer paydirectValidate(String body) {
        PayDirectMessages.Message m;
        try {
            m = PayDirectMessages.read(body);
        } catch (IllegalArgumentException unreadable) {
            laneLog("paydirect", "VALIDATE", "validate", null, null, null, "unreadable", true, "INVALID", json(Map.of("why", "The request could not be read")));
            boolean asJson = body != null && body.strip().startsWith("{");
            return new PayDirectMessages.Answer(asJson, PayDirectMessages.customerAnswer(asJson, "", "", "", false, null, null, null, null));
        }
        String asked = m.field("CustReference").toUpperCase();
        PaymentsRepository.Customer c = laneRepo.paydirectCustomer(asked);
        String reference = c.reference() == null ? asked : c.reference();
        // V727: a transfer fee reference is paid at the bank only while it is for what the application owes now
        boolean staleTransfer = c.valid() && !reference.isEmpty() && laneRepo.transferReference(reference) && !laneRepo.transferPayable(reference);
        // V735: a Summer reference is paid at the bank only while the Summer is open and every charge it was drawn for is still owed
        boolean staleSummer = c.valid() && !reference.isEmpty() && laneRepo.summerReference(reference) && !laneRepo.summerPayable(reference);
        // V752: a SIWES reference is paid at the bank only while the window is open, the student eligible and the fee unpaid
        boolean staleSiwes = c.valid() && !reference.isEmpty() && laneRepo.siwesReference(reference) && !laneRepo.siwesPayable(reference);
        // V766: a transfer application fee reference is paid at the bank only while its application is a draft with the fee unsettled
        // (finance.paydirect_customer already says so; this holds the door whatever the customer's answer says)
        boolean staleIut = c.valid() && !reference.isEmpty() && reference.startsWith("MOAUM-IUTAPP-") && !laneRepo.iutPayable(reference);
        // V795: a past session's school-fee reference is paid at the bank only while it is for what the account owes now and the session is
        // not under review (the wallet may have paid the session since it was drawn)
        String staleHistorical = c.valid() && !reference.isEmpty() && !staleTransfer && !staleSummer && !staleSiwes && !staleIut
                ? laneRepo.historicalStale(reference) : null;
        boolean valid = c.valid() && !staleTransfer && !staleSummer && !staleSiwes && !staleIut && staleHistorical == null;
        Map<String, Object> said = new LinkedHashMap<>();
        said.put("merchantReference", m.field("MerchantReference"));
        said.put("paymentItemCode", m.field("PaymentItemCode"));
        said.put("thirdPartyCode", m.field("ThirdPartyCode"));
        said.put("valid", valid);
        if (staleTransfer) {
            said.put("why", "TRANSFER_REFERENCE_STALE: the reference is no longer for what the transfer application owes");
        } else if (staleSummer) {
            said.put("why", "SUMMER_REFERENCE_STALE: the Summer Semester's registration is closed, or the reference is no longer for what is owed");
        } else if (staleSiwes) {
            said.put("why", "SIWES_REFERENCE_STALE: the SIWES registration fee is already paid, SIWES registration is closed, or the student is not eligible");
        } else if (staleIut) {
            said.put("why", "IUT_REFERENCE_STALE: the application fee is already settled or no longer charged, or the application was withdrawn or decided");
        } else if (staleHistorical != null) {
            said.put("why", staleHistorical);
        } else if (c.why() != null) {
            said.put("why", c.why());
        }
        if (c.scope() != null) {
            said.put("biller", c.scope() + " " + c.billerCode());
        }
        laneLog("paydirect", "VALIDATE", "validate", reference.isEmpty() ? null : reference, m.field("MerchantReference").isEmpty() ? null : m.field("MerchantReference"),
                valid ? c.amount() : null, valid ? "0" : "1", true, valid ? "VALID" : "INVALID", json(said));
        // the payer confirms the name on Quickteller's page: the surname and the first of the other names; Oct 2026: the first name
        // carries the payer's number at its end (a student's matriculation number, or admission number before one; an applicant's
        // application number) — Interswitch's collections report writes the surname, then the first name, in its Customer Name column
        // ("DAVID Terfa (MOAU/CS/BRO/24/72981)"), where the alternate reference is not shown
        String first = c.otherNames() == null ? "" : c.otherNames().trim().split("\\s+")[0];
        return new PayDirectMessages.Answer(m.json(), PayDirectMessages.wrap(m, PayDirectMessages.customerAnswer(m.json(), m.field("MerchantReference"), m.field("ThirdPartyCode"),
                reference, valid, withNumber(first, c.number()), c.surname(), c.number(), c.amount())));
    }

    /** "Terfa (MOAU/CS/BRO/24/72981)" — a name with the payer's number after it, plain ASCII for Interswitch's systems; the name alone without one */
    static String withNumber(String name, String number) {
        String s = name == null ? "" : name.trim();
        String n = number == null ? "" : number.trim();
        if (n.isEmpty() || s.toUpperCase(java.util.Locale.ROOT).contains(n.toUpperCase(java.util.Locale.ROOT))) {
            return s;
        }
        return s.isEmpty() ? "(" + n + ")" : s + " (" + n + ")";
    }

    /**
     * Interswitch's report of payments (PayDirect payment notification). A report
     * whose service username and password do not match the ones set for it is kept
     * and not believed — Status 1, and Interswitch sends it again; nothing is ever
     * credited on an unauthenticated word. An authentic payment is settled as every
     * payment is: for the reference it names, once, and only for at least the amount
     * owed (a short payment is kept open for the Bursary). A reversal is kept for the
     * Bursary to act on, never undone automatically. A payment the portal has
     * received — settled, already settled, short, or naming no reference of the
     * portal's — is answered 0, so Interswitch does not send it again.
     */
    /**
     * The one address Interswitch posts both messages to (Oct 2026): a customer validation is answered as at the validation door, a
     * payment notification as at the notification door — the same checks, the same settling, the same log. A message that is
     * neither (or cannot be read) is logged and answered as a reference not found, so nothing is ever paid on it.
     */
    public PayDirectMessages.Answer paydirectMessage(String body) {
        return paydirectMessage(body, null);
    }

    public PayDirectMessages.Answer paydirectMessage(String body, String keyInAddress) {
        PayDirectMessages.Kind kind;
        try {
            kind = PayDirectMessages.read(body).kind();
        } catch (IllegalArgumentException unreadable) {
            kind = PayDirectMessages.Kind.UNKNOWN;
        }
        if (kind == PayDirectMessages.Kind.PAYMENT_NOTIFICATION) {
            return paydirectNotify(body, keyInAddress);
        }
        if (kind == PayDirectMessages.Kind.UNKNOWN) {
            laneLog("paydirect", "WEBHOOK", "message", null, null, null, "unrecognised", false, "IGNORED",
                    json(Map.of("why", "Neither a customer validation nor a payment notification")));
            boolean asJson = body != null && body.strip().startsWith("{");
            return new PayDirectMessages.Answer(asJson, PayDirectMessages.customerAnswer(asJson, "", "", "", false, null, null, null, null));
        }
        return paydirectValidate(body);
    }

    public PayDirectMessages.Answer paydirectNotify(String body) {
        return paydirectNotify(body, null);
    }

    /** @param keyInAddress the key in the address the notification was posted to, if any (Oct 2026) */
    public PayDirectMessages.Answer paydirectNotify(String body, String keyInAddress) {
        PayDirectMessages.Message m;
        try {
            m = PayDirectMessages.read(body);
        } catch (IllegalArgumentException unreadable) {
            laneLog("paydirect", "WEBHOOK", "notification", null, null, null, "unreadable", false, "IGNORED", json(Map.of("why", "The notification could not be read")));
            boolean asJson = body != null && body.strip().startsWith("{");
            return new PayDirectMessages.Answer(asJson, PayDirectMessages.notificationAnswer(asJson, java.util.List.of()));
        }
        boolean authentic = paydirectAuthentic(m.field("ServiceUsername"), m.field("ServicePassword"), keyInAddress);
        java.util.List<String[]> results = new java.util.ArrayList<>();
        for (Map<String, String> p : m.payments()) {
            String logId = PayDirectMessages.get(p, "PaymentLogId");
            String status;
            try {
                status = paydirectPayment(p, authentic) ? "0" : "1";
            } catch (RuntimeException e) {
                LOG.warn("payments: the Quickteller notification {} could not be settled: {}", logId, e.getMessage());
                status = "1";
            }
            results.add(new String[] { logId, status });
        }
        if (m.payments().isEmpty()) {
            laneLog("paydirect", "WEBHOOK", "notification", null, null, null, "no payment", authentic, "IGNORED", json(Map.of("why", "The notification named no payment")));
        }
        return new PayDirectMessages.Answer(m.json(), PayDirectMessages.wrap(m, PayDirectMessages.notificationAnswer(m.json(), results)));
    }

    /** what Interswitch said of one payment, without anything that could be a secret */
    private static Map<String, String> paydirectSaid(Map<String, String> p) {
        Map<String, String> said = new LinkedHashMap<>();
        for (String k : new String[] { "PaymentLogId", "CustReference", "AlternateCustReference", "Amount", "PaymentStatus", "PaymentMethod", "PaymentReference",
                "ChannelName", "Location", "IsReversal", "IsRepeated", "PaymentDate", "SettlementDate", "InstitutionName", "BranchName", "BankName",
                "CustomerName", "ReceiptNo", "CollectionsAccount", "OriginalPaymentLogId", "OriginalPaymentReference" }) {
            String v = PayDirectMessages.get(p, k);
            if (!v.isEmpty()) {
                said.put(k, v.length() > 300 ? v.substring(0, 300) : v);
            }
        }
        return said;
    }

    /**
     * One notified payment: true when the portal has received it (0), false when it is not accepted (1).
     *
     * <p>V474: an authentic payment is recorded first (finance.paydirect_inbox, on the door's own pool) and then settled on a
     * settler. The answer waits for the settling up to the budget, so a payment settles before Interswitch hears back as it
     * always has; a settling that runs past the budget — the portal busy — leaves Interswitch answered "received" (it is
     * recorded) and finishes after the answer, the sweeper retrying anything left. A payment that could not be recorded is
     * answered 1, and Interswitch sends it again.
     */
    private boolean paydirectPayment(Map<String, String> p, boolean authentic) {
        String reference = PayDirectMessages.get(p, "CustReference").toUpperCase();
        String logId = PayDirectMessages.get(p, "PaymentLogId");
        BigDecimal amount = PayDirectMessages.parseAmount(PayDirectMessages.get(p, "Amount"));
        String status = PayDirectMessages.get(p, "PaymentStatus");
        Map<String, String> said = paydirectSaid(p);
        String payload = json(said);
        String ref = reference.isEmpty() ? null : reference;
        if (!authentic) {
            // V407: with no service credentials set there is nothing to check against — a different thing from a wrong secret, with a different remedy
            laneLog("paydirect", "WEBHOOK", "notification", ref, logId.isEmpty() ? null : logId, amount, status.isEmpty() ? null : status, false,
                paydirectCredentials(laneRepo) == null ? "NO_CREDENTIALS" : "BAD_SIGNATURE", payload);
            return false;
        }
        boolean reversal = PayDirectMessages.yes(PayDirectMessages.get(p, "IsReversal"));
        UUID recorded = AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "paydirect notification " + logId, null, null),
                () -> laneTx.execute(st -> laneRepo.paydirectReceive(logId, reversal, ref, amount, payload)));
        java.util.concurrent.Future<String> settling = lane.settlers().submit(() -> settleRecorded(recorded));
        try {
            settling.get(lane.budgetMs(), java.util.concurrent.TimeUnit.MILLISECONDS);
            return true;
        } catch (java.util.concurrent.TimeoutException slow) {
            LOG.warn("payments: the Quickteller payment {} for {} is recorded and still settling after {} ms; answered as received", logId, reference, lane.budgetMs());
            return true;
        } catch (java.util.concurrent.ExecutionException failed) {
            Throwable why = failed.getCause() == null ? failed : failed.getCause();
            throw why instanceof RuntimeException r ? r : new IllegalStateException(why.getMessage(), why);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return true;
        }
    }

    /**
     * V474: a recorded payment settled — taken from the record so no two settlers act on it at once, settled as every payment
     * is (a reversal kept for the Bursary), and the record told how it ended. Returns the outcome; nothing when another settler
     * holds it. A failure is recorded for the sweeper and thrown.
     */
    String settleRecorded(UUID recorded) {
        java.util.Optional<String> claimed = laneRepo.paydirectClaim(recorded);
        if (claimed.isEmpty()) {
            return null;
        }
        try {
            Map<String, String> p = mapper.readValue(claimed.get(), new tools.jackson.core.type.TypeReference<Map<String, String>>() { });
            String outcome = paydirectSettleNow(p);
            laneRepo.paydirectDone(recorded, true, outcome, null);
            return outcome;
        } catch (RuntimeException e) {
            try {
                laneRepo.paydirectDone(recorded, false, null, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            } catch (RuntimeException notRecorded) {
                LOG.warn("payments: the PAYDirect record {} could not be marked failed: {}", recorded, notRecorded.getMessage());
            }
            throw e;
        }
    }

    /** the settling of one authentic payment, from what Interswitch said of it: the outcome for the record */
    private String paydirectSettleNow(Map<String, String> said) {
        String reference = PayDirectMessages.get(said, "CustReference").toUpperCase();
        String logId = PayDirectMessages.get(said, "PaymentLogId");
        BigDecimal amount = PayDirectMessages.parseAmount(PayDirectMessages.get(said, "Amount"));
        String status = PayDirectMessages.get(said, "PaymentStatus");
        String channelName = PayDirectMessages.get(said, "ChannelName");
        String payload = json(said);
        String ref = reference.isEmpty() ? null : reference;
        if (PayDirectMessages.yes(PayDirectMessages.get(said, "IsReversal"))) {
            log("paydirect", "WEBHOOK", "reversal", ref, logId.isEmpty() ? null : logId, amount, status.isEmpty() ? null : status, true, "REVERSED", payload);
            return "reversal kept for the Bursary";
        }
        // PaymentStatus 0 is a successful payment; a notification is sent for one, so an absent status is read as 0
        boolean success = status.isEmpty() || "0".equals(status) || "00".equals(status);
        String channel = "Quickteller" + (channelName.isEmpty() ? "" : " · " + (channelName.length() > 40 ? channelName.substring(0, 40) : channelName));
        Map<String, Object> answer = settle("paydirect", "WEBHOOK", "notification", reference, amount == null ? BigDecimal.ZERO : amount, status.isEmpty() ? "0" : status, success,
                logId.isEmpty() ? PayDirectMessages.get(said, "PaymentReference") : logId, payload, channel,
                identifiers(logId, PayDirectMessages.get(said, "PaymentReference")));
        return String.valueOf(answer.get("outcome"));
    }

    /** V474: what is still to be settled, settled now — the sweeper's act; the number settled */
    public int paydirectSweep() {
        int settled = 0;
        for (UUID id : laneRepo.paydirectOpen(60, 20)) {
            try {
                if (settleRecorded(id) != null) {
                    settled++;
                }
            } catch (RuntimeException e) {
                LOG.warn("payments: the recorded PAYDirect payment {} did not settle: {}", id, e.getMessage());
            }
        }
        return settled;
    }

    /* ── Pay on Quickteller (V299): the billers, and the collections report ── */

    @Transactional(readOnly = true)
    public Map<String, Object> paydirect() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("billers", repo.paydirectBillers());
        m.put("collections", repo.paydirectCollections(200));
        m.put("validations", repo.validations(50));
        m.put("testReferences", repo.gatewayTestReferences(null));
        PayDirectCredentials pc = paydirectCredentials();
        m.put("credentials", pc != null);
        m.put("credentialsPair", pc != null && pc.hasPair());
        m.put("notificationKey", pc != null && pc.hasKey());
        m.put("apiBase", apiBase());
        m.put("validatePath", "/api/v1/payments/paydirect/validate");
        m.put("notifyPath", "/api/v1/payments/paydirect/notify");
        m.put("singlePath", "/api/v1/payments/paydirect/interswitch");
        m.put("keyedPath", "/api/v1/payments/paydirect/interswitch/<key>");
        m.put("certification", repo.paydirectCertification());
        m.put("door", paydirectDoor());
        m.put("inbox", repo.paydirectInboxStatus());   // V474
        return m;
    }

    // ── V433: the PAYDirect door counted by address, kept to its list, and watched for silence ──

    /**
     * Every call to the door is counted by the address the API reads for the caller (ClientAddress). False when the door is
     * kept to its address list and the caller is not on it; a count that could not be written never shuts the door.
     */
    public boolean paydirectDoorAdmits(HttpServletRequest request, String kind) {
        String address = ClientAddress.of(request);
        try {
            Boolean ok = AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "paydirect door", null, null),
                    () -> laneTx.execute(st -> laneRepo.paydirectDoorAdmit(address, kind)));   // V474: the door's own pool
            return ok == null || ok;
        } catch (RuntimeException notCounted) {
            LOG.warn("payments: the PAYDirect door call from {} was not counted: {}", address, notCounted.getMessage());
            return true;
        }
    }

    /** the door's state and rhythm, the addresses it is kept to, and who called it in the last seven days */
    public Map<String, Object> paydirectDoor() {
        Map<String, Object> m = new LinkedHashMap<>(repo.paydirectDoorStatus());
        m.put("addresses", repo.paydirectAllowedAddresses());
        m.put("seen", repo.paydirectAddressesSeen(7));
        return m;
    }

    public Map<String, Object> setPaydirectDoor(Boolean restrict, Boolean watch, Integer silenceHours) {
        return AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.setPaydirectDoor(restrict, watch, silenceHours)));
    }

    public Map<String, Object> addPaydirectAddress(String address, String label) {
        return AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.addPaydirectAddress(address, label)));
    }

    public int removePaydirectAddress(String address) {
        Integer n = AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.removePaydirectAddress(address)));
        return n == null ? 0 : n;
    }

    /** the silence watch run by an office, now */
    public int watchPaydirect() {
        Integer n = AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.watchPaydirect()));
        return n == null ? 0 : n;
    }

    /** the silence watch run by the scheduler (PayDirectWatch): the Directorate of ICT and the Bursary told once per silence */
    public int watchPaydirectUnattended() {
        Integer n = AuditContextHolder.with(new AuditContext(NOBODY, "ict", "PAYDirect door watch", null, null),
                () -> tx.execute(st -> repo.watchPaydirect()));
        return n == null ? 0 : n;
    }

    /** V477: the Pay on Quickteller payments unreported after a day, told to the Bursary once a day */
    public int watchPaydirectUnreported() {
        Integer n = AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "Pay on Quickteller payments not reported", null, null),
                () -> tx.execute(st -> repo.watchPaydirectUnreported()));
        return n == null ? 0 : n;
    }

    public Map<String, Object> setPaydirectBiller(String scope, String code, String name, String link, Boolean active, Boolean redirect, Boolean withAmount) {
        return AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> repo.setPaydirectBiller(scope, code, name, link, active == null || active, redirect != null && redirect,
                        withAmount == null || withAmount)));
    }

    /**
     * V383: a test reference for Interswitch's testers — a small amount against a named student, purpose "Gateway test by the
     * Bursary" (it counts for nothing against the fees), payable for the days the Bursar chooses (1 to 14, 7 unless said), so a
     * certification test that runs over several days does not fail on the 24-hour expiry of a fee reference. Quickteller is
     * answered for it as for every reference: Status 0 while it is unpaid and unexpired, Status 1 once it is paid or expired.
     */
    public Map<String, Object> gatewayTestReference(String number, BigDecimal amount, Integer days) {
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("PAY_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("Give a matriculation or admission number on the register.", "Bursary")));
        BigDecimal amt = amount == null ? new BigDecimal("100") : amount;
        int d = days == null ? 7 : days;
        String reference = AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.gatewayTestReference(student, repo.currentSession(), amt, d)));
        Map<String, Object> out = new LinkedHashMap<>(repo.gatewayTestReferences(reference).get(0));
        repo.quicktellerLink(reference).ifPresent(l -> out.put("link", l.url()));
        LOG.info("payments: test reference {} issued, payable for {} day{}", reference, d, d == 1 ? "" : "s");
        return out;
    }

    /** V383: an open test reference closed early — it expires now, and Quickteller is answered Status 1 for it */
    public Map<String, Object> withdrawGatewayTestReference(String reference) {
        AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> { repo.withdrawGatewayTestReference(reference); return null; }));
        return repo.gatewayTestReferences(reference).get(0);
    }

    /** the Quickteller collections report, matched by reference and confirmed; a short payment is kept open. V795 (the review's W5): run
     *  again on a deadlock — the report confirms its rows in the file's order in one transaction, and a confirmation of one session's
     *  reference holds that session's receipt counter to the end, so a report naming a later session before an earlier one could meet a
     *  wallet payment (the automatic use, a student's press) in a circle; the import that loses recorded nothing, so it is run again whole */
    public Map<String, Object> importPaydirect(java.util.List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw new DomainRuleViolation("QUICKTELLER_IMPORT_ROWS", "The report is rows: the reference (PRN), the amount, and a settlement reference.",
                    new DomainRuleViolation.Remedy("Export the collections report from the Interswitch dashboard and paste or upload its rows.", "Bursary"));
        }
        String rowsJson = mapper.writeValueAsString(rows);
        return AuditContextHolder.with(AuditContextHolder.required(), () -> DeadlockRetry.inTransaction(tx, () -> repo.importPaydirect(rowsJson)));
    }

    private Map<String, Object> post(String url, String body, String authorization) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/json").header("Authorization", authorization)
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            return mapper.readValue(res.body() == null ? "{}" : res.body(), new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        } catch (Exception e) {
            throw new DomainRuleViolation("PAY_GATEWAY_UNREACHABLE", "The payment gateway could not be reached: " + e.getMessage(),
                    new DomainRuleViolation.Remedy("Try again in a moment, or pay by transfer against the reference.", "Bursary"));
        }
    }

    /* ── the webhooks ── */

    public static String hmacSha512Hex(String secret, String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Paystack: the body signed with the secret key, HMAC-SHA512, in x-paystack-signature */
    public boolean paystackSignatureValid(String body, String signature) {
        return paystackOn() && signature != null && java.security.MessageDigest.isEqual(
                hmacSha512Hex(paystackSecret(), body).getBytes(StandardCharsets.UTF_8), signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8));
    }

    /** Flutterwave: the verif-hash header equals the secret hash set on the dashboard */
    public boolean flutterwaveHashValid(String header) {
        String hash = flutterwaveHash();
        return !hash.isEmpty() && header != null && java.security.MessageDigest.isEqual(
                hash.getBytes(StandardCharsets.UTF_8), header.trim().getBytes(StandardCharsets.UTF_8));
    }

    public Map<String, Object> paystackEvent(String body) {
        Map<String, Object> event = mapper.readValue(body, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        if (!"charge.success".equals(event.get("event")) || !(event.get("data") instanceof Map<?, ?> d)) {
            return Map.of("outcome", "ignored");
        }
        String reference = String.valueOf(d.get("reference"));
        BigDecimal paid = d.get("amount") == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(d.get("amount"))).movePointLeft(2);
        String status = String.valueOf(d.get("status"));
        String providerRef = d.get("id") == null ? reference : String.valueOf(d.get("id"));
        return settle("paystack", reference, paid, "success".equals(status), providerRef);
    }

    public Map<String, Object> flutterwaveEvent(String body) {
        Map<String, Object> event = mapper.readValue(body, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        if (!(event.get("data") instanceof Map<?, ?> d)) {
            return Map.of("outcome", "ignored");
        }
        String reference = String.valueOf(d.get("tx_ref"));
        BigDecimal paid = d.get("amount") == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(d.get("amount")));
        String status = String.valueOf(d.get("status"));
        String providerRef = d.get("flw_ref") == null ? String.valueOf(d.get("id")) : String.valueOf(d.get("flw_ref"));
        return settle("flutterwave", reference, paid, "successful".equals(status), providerRef);
    }

    /** the gateway's confirmation is the Bursary's act at the door, with the gateway's reference on the record */
    Map<String, Object> settle(String gateway, String reference, BigDecimal paid, boolean success, String providerRef) {
        return settle(gateway, "WEBHOOK", null, reference, paid, success ? "success" : "failed", success, providerRef, null);
    }

    /** the one settlement, whichever path reached it, with the gateway's own words kept beside what the portal did (V037) */
    Map<String, Object> settle(String gateway, String source, String event, String reference, BigDecimal paid, String status, boolean success,
                               String providerRef, String payload) {
        return settle(gateway, source, event, reference, paid, status, success, providerRef, payload, null);
    }

    /** the same, with the channel the receipt names when it is not a card gateway's (Quickteller's biller page names its own) */
    Map<String, Object> settle(String gateway, String source, String event, String reference, BigDecimal paid, String status, boolean success,
                               String providerRef, String payload, String channelLabel) {
        return settle(gateway, source, event, reference, paid, status, success, providerRef, payload, channelLabel, null);
    }

    /** the same, with every identifier the gateway gave the payment when it gave more than providerRef (WebPAY's requery, PAYDirect's
     *  notice): a transfer applicant's reference keeps them all, so Interswitch's settlement row of the payment is known to be it
     *  whichever it carries (V766, round 6) */
    Map<String, Object> settle(String gateway, String source, String event, String reference, BigDecimal paid, String status, boolean success,
                               String providerRef, String payload, String channelLabel, java.util.List<String> gatewayRefs) {
        PaymentsRepository.Reference r = repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference)).orElse(null);
        String outcome;
        Map<String, Object> answer;
        if (r == null) {
            LOG.warn("payments: {} names a reference this portal did not generate: {}", gateway, reference);
            outcome = "UNKNOWN_REFERENCE";
            answer = Map.of("outcome", "unknown reference");
        } else if (!success) {
            outcome = "NOT_SUCCESSFUL";
            answer = Map.of("outcome", "not successful");
        } else if (paid.compareTo(r.amount()) < 0) {
            LOG.warn("payments: {} paid {} against {} owing {}", gateway, paid, reference, r.amount());
            outcome = "SHORT_PAID";
            answer = Map.of("outcome", "short paid", "paid", paid, "owed", r.amount());
        } else {
            String channel = channelLabel != null ? channelLabel
                    : "Card · " + (gateway.equals("paystack") ? "Paystack" : gateway.equals("quickteller") ? "Quickteller" : "Flutterwave");
            String note = gateway + " " + providerRef + " · " + paid.toPlainString();
            String settled = AuditContextHolder.with(new AuditContext(NOBODY, "bursar", gateway + " " + source.toLowerCase() + " " + providerRef, null, null),
                    () -> tx.execute(st -> switch (r.kind()) {
                        case "FEES" -> repo.confirmStudent(reference, channel, note);
                        case "PG_APPLICATION", "PG_CHECKING", "PG_ACCEPTANCE" -> repo.confirmPg(reference, channel);
                        /* V804: a payment owed back (PAID_TWICE) is put on the record confirmed by the old-payments upload; a settlement of it is "already confirmed" */
                        case "JUPEB_APPLICATION", "JUPEB_STATUS_CHECKING", "JUPEB_ACCEPTANCE", "JUPEB_SCHOOL_FIRST", "JUPEB_SCHOOL_SECOND", "JUPEB_SCHOOL_FULL", "JUPEB_PAID_TWICE" -> repo.confirmJupeb(reference, channel);
                        case "IUT_APPLICATION" -> repo.confirmIut(reference, channel, note, gatewayRefs != null ? gatewayRefs : identifiers(providerRef));
                        default -> repo.confirm(reference, channel, note);
                    }));
            outcome = "already confirmed".equals(settled) ? "ALREADY_SETTLED" : "SETTLED";
            answer = Map.of("outcome", settled, "reference", reference);
        }
        log(gateway, source, event, reference, providerRef, paid, status, true, outcome, payload);
        return answer;
    }

    /** every event is written, signature good or bad, as an act at the Bursary's door */
    void log(String gateway, String source, String event, String reference, String providerRef, BigDecimal amount, String status, boolean signatureOk,
             String outcome, String payload) {
        logOn(tx, repo, gateway, source, event, reference, providerRef, amount, status, signatureOk, outcome, payload);
    }

    /** V474: the same, on the PAYDirect door's own pool, for what the door writes while Interswitch waits */
    private void laneLog(String gateway, String source, String event, String reference, String providerRef, BigDecimal amount, String status, boolean signatureOk,
                         String outcome, String payload) {
        logOn(laneTx, laneRepo, gateway, source, event, reference, providerRef, amount, status, signatureOk, outcome, payload);
    }

    private void logOn(TransactionTemplate on, PaymentsRepository through, String gateway, String source, String event, String reference, String providerRef,
                       BigDecimal amount, String status, boolean signatureOk, String outcome, String payload) {
        try {
            AuditContextHolder.with(new AuditContext(NOBODY, "bursar", gateway + " " + source.toLowerCase() + " event", null, null),
                    () -> on.execute(st -> {
                        // V413: the sweep's same answer for the same reference is counted on its open row, not written again
                        if ("SWEEP".equalsIgnoreCase(source) && "GATEWAY_ERROR".equals(outcome) && reference != null
                                && through.collapseSweepRepeat(gateway, reference, status, payload)) {
                            return null;
                        }
                        return through.logEvent(gateway, source, event, reference, providerRef, amount, status, signatureOk, outcome, payload);
                    }));
        } catch (RuntimeException notLogged) {
            LOG.warn("payments: the {} event was not written to the log: {}", gateway, notLogged.getMessage());
        }
    }

    /** a webhook whose signature does not verify is discarded and logged; nothing in it is read as a fact */
    public void refused(String gateway, String body) {
        log(gateway, "WEBHOOK", null, null, null, null, null, false, "BAD_SIGNATURE", body != null && body.length() < 20000 ? body : null);
    }

    /* ── a callback is a hint: the gateway is asked what a reference actually settled for ── */

    private Map<String, Object> get(String url, String authorization) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("Authorization", authorization).GET().build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            return mapper.readValue(res.body() == null ? "{}" : res.body(), new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        } catch (Exception e) {
            throw new DomainRuleViolation("PAY_GATEWAY_UNREACHABLE", "The payment gateway could not be reached: " + e.getMessage(),
                    new DomainRuleViolation.Remedy("Try again in a moment.", "Bursary"));
        }
    }

    private Map<String, Object> getWith(String url, Map<String, String> headers) {
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).GET();
            headers.forEach(b::header);
            HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
            return mapper.readValue(res.body() == null ? "{}" : res.body(), new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        } catch (Exception e) {
            throw new DomainRuleViolation("PAY_GATEWAY_UNREACHABLE", "The payment gateway could not be reached: " + e.getMessage(),
                    new DomainRuleViolation.Remedy("Try again in a moment.", "Bursary"));
        }
    }

    private static String enc(String s) {
        return java.net.URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }

    /**
     * Asks the gateway about a reference and settles what it answers — the
     * reconciler's act, and the student's "check again". Nothing is credited
     * on the callback's word alone.
     */
    /** what a caller is told of a reference opened only on Pay on Quickteller */
    static final String PAYDIRECT_UNASKED = "Opened on Pay on Quickteller: it counts when Interswitch reports it, and the portal cannot ask. "
            + "If it was paid, the Bursary imports Interswitch's collections report or asks Interswitch to re-send the notification for the "
            + "Payment Log Id on the payer's receipt.";

    public Map<String, Object> verify(String referenceIn, String source) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        PaymentsRepository.Reference r = repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference))
                .orElseThrow(() -> new NotFound("fee reference", reference));
        if (r.confirmedAt() != null) {
            return Map.of("outcome", "already confirmed", "reference", reference);
        }
        // Oct 2026: a reference opened only on Pay on Quickteller (PayDirect) cannot be asked about — Interswitch reports it, the
        // sweep leaves it alone and WebPAY's requery does not know it; the caller is told so, and what brings it in
        java.util.List<String> opened = repo.attemptGateways(reference);
        if (!opened.isEmpty() && opened.stream().allMatch("paydirect"::equals)) {
            return Map.of("outcome", "awaits Interswitch's report", "reference", reference, "gateway", "paydirect", "said", PAYDIRECT_UNASKED);
        }
        Map<String, Object> out = Map.of("outcome", "no gateway", "reference", reference);
        if (paystackOn()) {
            Map<String, Object> a = get("https://api.paystack.co/transaction/verify/" + reference, "Bearer " + paystackSecret());
            if (a.get("data") instanceof Map<?, ?> d && d.get("status") != null) {
                BigDecimal paid = d.get("amount") == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(d.get("amount"))).movePointLeft(2);
                String status = String.valueOf(d.get("status"));
                out = settle("paystack", source, "verify", reference, paid, status, "success".equals(status),
                        d.get("id") == null ? reference : String.valueOf(d.get("id")), mapper.writeValueAsString(a));
                if ("success".equals(status)) {
                    AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "reconciler checked " + reference, null, null), () -> tx.execute(st -> { repo.checked(reference); return null; }));
                    return out;
                }
            } else {
                log("paystack", source, "verify", reference, null, null, String.valueOf(a.getOrDefault("message", "no answer")), true, "GATEWAY_ERROR", mapper.writeValueAsString(a));
                out = Map.of("outcome", "not found at the gateway", "reference", reference, "gateway", "paystack", "said", String.valueOf(a.getOrDefault("message", "")));
            }
        }
        if (flutterwaveOn()) {
            Map<String, Object> a = get("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + reference, "Bearer " + flutterwaveSecret());
            if (a.get("data") instanceof Map<?, ?> d && d.get("status") != null) {
                BigDecimal paid = d.get("amount") == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(d.get("amount")));
                String status = String.valueOf(d.get("status"));
                out = settle("flutterwave", source, "verify", reference, paid, status, "successful".equals(status),
                        d.get("flw_ref") == null ? String.valueOf(d.get("id")) : String.valueOf(d.get("flw_ref")), mapper.writeValueAsString(a));
            } else {
                log("flutterwave", source, "verify", reference, null, null, String.valueOf(a.getOrDefault("message", "no answer")), true, "GATEWAY_ERROR", mapper.writeValueAsString(a));
                if ("no gateway".equals(out.get("outcome"))) {
                    out = Map.of("outcome", "not found at the gateway", "reference", reference, "gateway", "flutterwave", "said", String.valueOf(a.getOrDefault("message", "")));
                }
            }
        }
        Quickteller q = quickteller();
        if (q != null) {
            long kobo = r.amount().movePointRight(2).longValueExact();
            WebpayMerchant m = merchantFor(q, reference);
            // WebPAY requery: GET gettransaction.json?productid&transactionreference&amount with
            // header Hash = SHA-512(product_id + txn_ref + MAC key). Every attempt's txn_ref is
            // asked, newest first, then the bare reference; the first settled one wins.
            java.util.List<String> txnRefs = new java.util.ArrayList<>(repo.quicktellerAttempts(reference));
            java.util.Collections.reverse(txnRefs);
            if (!txnRefs.contains(reference)) {
                txnRefs.add(reference);
            }
            Map<String, Object> last = Map.of();
            for (String txnRef : txnRefs) {
                String url = quicktellerRequeryEndpoint(q.sandbox()) + (m.legacy() ? "?productid=" + enc(m.productId()) : "?merchantcode=" + enc(m.merchantCode()))
                        + "&transactionreference=" + enc(txnRef) + "&amount=" + kobo;
                Map<String, Object> a = getWith(url, m.legacy()
                        ? Map.of("Hash", sha512Hex(m.productId() + txnRef + m.macKey()).toUpperCase(), "Accept", "application/json")
                        : Map.of("Accept", "application/json"));
                last = a;
                Object rc = a.get("ResponseCode");
                if (rc == null) {
                    continue;
                }
                boolean success = "00".equals(String.valueOf(rc));
                BigDecimal paid = a.get("Amount") == null ? BigDecimal.ZERO : new BigDecimal(String.valueOf(a.get("Amount"))).movePointLeft(2);
                String providerRef = webpayProviderRef(a, txnRef);
                // V766: a transfer applicant's reference also keeps every identifier WebPAY gave the payment (its gateway_refs)
                out = settle("quickteller", source, "verify", reference, paid, String.valueOf(rc), success, providerRef, mapper.writeValueAsString(a), null,
                        webpayGatewayRefs(r.kind(), a, txnRef));
                if (success) {
                    AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "reconciler checked " + reference, null, null), () -> tx.execute(st -> { repo.checked(reference); return null; }));
                    return out;
                }
            }
            if (last.get("ResponseCode") == null) {
                log("quickteller", source, "verify", reference, null, null, gatewaySaid(last), true, "GATEWAY_ERROR", mapper.writeValueAsString(last));
                if ("no gateway".equals(out.get("outcome"))) {
                    out = Map.of("outcome", "not found at the gateway", "reference", reference, "gateway", "quickteller", "said", gatewaySaid(last));
                }
            }
        }
        AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "reconciler checked " + reference, null, null), () -> tx.execute(st -> { repo.checked(reference); return null; }));
        return out;
    }

    /** whether a reference stands confirmed: the payer's own, or any for an office — read from the record, no gateway asked (V299) */
    public Map<String, Object> stateFor(UUID account, boolean office, String referenceIn) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        PaymentsRepository.Reference r = repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference))
                .orElseThrow(() -> new NotFound("fee reference", reference));
        if (!office && !owns(r, account)) {
            throw new NotFound("fee reference", reference);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("reference", r.reference());
        out.put("confirmed", r.confirmedAt() != null);
        out.put("confirmedAt", r.confirmedAt());
        // V635: an unpaid reference past its time, and whether the payer may regenerate it here (a student's own reference)
        out.put("expiresAt", r.expiresAt());
        out.put("expired", r.confirmedAt() == null && r.expiresAt() != null && !r.expiresAt().isAfter(java.time.OffsetDateTime.now()));
        out.put("renewable", "FEES".equals(r.kind()));
        // Oct 2026: a reference Quickteller was told may be paid, and no payment reported yet — the payer may have paid and
        // Interswitch's report not arrived, or stopped before paying; the screen asks them to check before paying again
        out.put("startedAt", r.confirmedAt() != null ? null : repo.quicktellerStartedAt(r.reference()).map(Object::toString).orElse(null));
        out.put("startedOn", r.confirmedAt() != null || out.get("startedAt") == null ? null : "QUICKTELLER");
        // V480: the receipt the payer reported for it, while it waits — V490: with its state and the Bursary's note, never
        // another reference its Payment Log Id was seen against (that may be someone else's)
        out.put("claim", r.confirmedAt() != null ? null : repo.paydirectClaim(r.reference()).map(PaymentsService::payerView).orElse(null));
        return out;
    }

    /**
     * V480: the payer reports the receipt of a Pay on Quickteller payment Interswitch has not reported — the Payment Log Id,
     * the day paid, the amount and where. Their own unconfirmed reference, or any for an office reporting on their behalf.
     * It confirms nothing: it tells the Bursary what to look for in the collections report, or what to ask Interswitch.
     */
    public Map<String, Object> claimPaydirect(UUID account, boolean office, String referenceIn, String logId, java.time.LocalDate paidOn,
                                              BigDecimal amount, String channel, String note) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        PaymentsRepository.Reference r = repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference))
                .orElseThrow(() -> new NotFound("fee reference", reference));
        if (!office && !owns(r, account)) {
            throw new NotFound("fee reference", reference);
        }
        if (channel != null && !channel.isBlank() && !java.util.Set.of("QUICKTELLER", "BANK", "OTHER").contains(channel.trim().toUpperCase())) {
            throw new DomainRuleViolation("PAY_CLAIM_CHANNEL", "Where it was paid is Quickteller, a bank, or somewhere else.",
                    new DomainRuleViolation.Remedy("Choose where you paid.", "Bursary"));
        }
        if (amount != null && amount.signum() <= 0) {
            throw new DomainRuleViolation("PAY_CLAIM_AMOUNT", "The amount paid is the amount on the receipt, more than nothing.",
                    new DomainRuleViolation.Remedy("Enter the amount on the receipt, or leave it out.", "Bursary"));
        }
        AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> repo.claimPaydirect(r.reference(), r.accountId(), logId, paidOn, amount, channel, note)));
        Map<String, Object> claim = repo.paydirectClaim(r.reference()).orElseThrow();
        return office ? claim : payerView(claim);
    }

    /** V490: a receipt as its payer reads it — never another reference its Payment Log Id was seen against (that may be someone else's) */
    private static Map<String, Object> payerView(Map<String, Object> claim) {
        Map<String, Object> mine = new LinkedHashMap<>(claim);
        for (String k : java.util.List.of("payer", "number", "seen_reference", "seen_in", "seen_outcome", "seen_at", "not_found_office", "claimed_office")) mine.remove(k);
        return mine;
    }

    /** V490: a caller's receipt recorded by an office (the ICT Support Desk, the Bursary) on any unconfirmed reference */
    public Map<String, Object> claimPaydirectAsOffice(String reference, String logId, java.time.LocalDate paidOn, BigDecimal amount, String channel, String note) {
        return claimPaydirect(null, true, reference, logId, paidOn, amount, channel, note);
    }

    /** V490: the receipt reported against a reference, with its state and where its Payment Log Id was seen; null when none */
    public Map<String, Object> paydirectClaimOf(String referenceIn) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        return repo.paydirectClaim(reference).orElse(null);
    }

    /** V490: the Bursary marks a receipt not found at Interswitch, with a note the payer is told; or reopens it */
    public Map<String, Object> markPaydirectClaim(String referenceIn, boolean notFound, String note) {
        String reference = referenceIn == null ? "" : referenceIn.trim().toUpperCase();
        AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> { repo.markPaydirectClaim(reference, notFound, note); return null; }));
        return paydirectClaimOf(reference);
    }

    /** V480: the unreported Pay on Quickteller references and the unconfirmed receipts, for Interswitch support */
    public java.util.List<Map<String, Object>> paydirectAskList(int days) {
        return repo.paydirectAskList(Math.max(1, Math.min(days, 120)));
    }

    /** V480: the receipts payers reported */
    public java.util.List<Map<String, Object>> paydirectClaims(int days) {
        return repo.paydirectClaims(Math.max(1, Math.min(days, 120)));
    }

    /** the student's own reference, or an office's: who may ask */
    public Map<String, Object> verifyFor(UUID account, boolean office, String reference) {
        if (!office) {
            PaymentsRepository.Reference r = repo.byReference(reference).or(() -> repo.studentReference(reference)).or(() -> repo.pgReference(reference)).or(() -> repo.jupebReference(reference)).or(() -> repo.iutReference(reference))
                    .orElseThrow(() -> new NotFound("fee reference", reference));
            if (!owns(r, account)) {
                throw new NotFound("fee reference", reference);
            }
        }
        return verify(reference, "VERIFY");
    }

    /**
     * Every ten minutes, and whether or not anybody is watching: the hanging
     * payments are asked about, each on the channel of the gateway it was opened
     * on — Paystack's verify, Flutterwave's verify-by-reference, Quickteller's
     * requery. A reference the gateway now says is paid is settled exactly as a
     * webhook would settle it, so a dropped callback resolves itself.
     */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelayString = "${moaum.payments.sweep-every-ms:600000}", initialDelayString = "120000")
    public void sweep() {
        if (!paystackOn() && !flutterwaveOn() && !quicktellerOn()) {
            return;
        }
        for (Map<String, Object> h : repo.hanging()) {
            Number minutes = (Number) h.get("minutes");
            Number checks = (Number) h.get("checks");
            // Pay on Quickteller has nothing to ask: its payments come back by Interswitch's notification or the collections report
            if (minutes.intValue() < 5 || checks.intValue() >= 12 || "paydirect".equals(h.get("gateway"))) {
                continue;
            }
            // V413: the checks space out — 10 and 30 minutes after the first two, then an hour — so one reference is not asked every ten
            // minutes for two hours; a dropped callback for a paid reference still resolves within the first half hour
            Object checkedAt = h.get("checked_at");
            if (checkedAt instanceof java.util.Date last) {
                long sinceLast = java.time.Duration.between(last.toInstant(), java.time.Instant.now()).toMinutes();
                int wait = switch (Math.min(checks.intValue(), 3)) { case 0 -> 0; case 1 -> 10; case 2 -> 30; default -> 60; };
                if (sinceLast < wait) {
                    continue;
                }
            }
            try {
                verify(String.valueOf(h.get("reference")), "SWEEP");
            } catch (RuntimeException e) {
                LOG.warn("payments: sweep could not verify {}: {}", h.get("reference"), e.getMessage());
            }
        }
    }

    /* ── V367: whether each gateway would take a payment now — asked without moving money ── */

    private record Raw(int status, String body) {
    }

    private Raw rawGet(String url, Map<String, String> headers) throws java.io.IOException, InterruptedException {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(15)).GET();
        headers.forEach(b::header);
        HttpResponse<String> res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Raw(res.statusCode(), res.body() == null ? "" : res.body());
    }

    private Map<String, Object> parsed(String body) {
        try {
            return mapper.readValue(body.isBlank() ? "{}" : body, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
        } catch (RuntimeException notJson) {
            return Map.of();
        }
    }

    private static Map<String, Object> healthRow(String gateway, String scope, String state, String said, Integer http) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("gateway", gateway);
        row.put("scope", scope);
        row.put("state", state);
        row.put("said", said == null ? "" : said.length() > 300 ? said.substring(0, 300) : said);
        row.put("http", http);
        return row;
    }

    /** a card gateway asked about a reference that cannot exist: "no such transaction" means the key is accepted; 401 means it is refused */
    private Map<String, Object> cardHealth(String gateway, String url, String secret) {
        try {
            Raw r = rawGet(url, Map.of("Authorization", "Bearer " + secret, "Accept", "application/json"));
            Map<String, Object> j = parsed(r.body());
            String said = String.valueOf(j.getOrDefault("message", r.body()));
            String state = r.status() == 401 || r.status() == 403 ? "KEY_REFUSED"
                    : r.status() == 200 || r.status() == 400 || r.status() == 404 ? "OK" : "UNEXPECTED";
            return healthRow(gateway, "The University", state, said, r.status());
        } catch (Exception e) {
            return healthRow(gateway, "The University", "UNREACHABLE", e.getClass().getSimpleName() + ": " + e.getMessage(), null);
        }
    }

    /** a WebPAY merchant asked to requery a transaction that cannot exist: an answer about the transaction means the merchant is known */
    private Map<String, Object> webpayHealth(Quickteller q, WebpayMerchant m, String scope, String probe) {
        String url = quicktellerRequeryEndpoint(q.sandbox()) + (m.legacy() ? "?productid=" + enc(m.productId()) : "?merchantcode=" + enc(m.merchantCode()))
                + "&transactionreference=" + enc(probe) + "&amount=100";
        try {
            Raw r = rawGet(url, m.legacy() ? Map.of("Hash", sha512Hex(m.productId() + probe + m.macKey()).toUpperCase(), "Accept", "application/json")
                    : Map.of("Accept", "application/json"));
            Map<String, Object> j = parsed(r.body());
            String code = j.get("ResponseCode") == null ? "" : String.valueOf(j.get("ResponseCode"));
            String desc = j.get("ResponseDescription") == null ? r.body() : String.valueOf(j.get("ResponseDescription"));
            String upper = (code + " " + desc).toUpperCase();
            String state = upper.contains("MERCHANT") || upper.contains("PAYMENT_ITEM") || (upper.contains("PRODUCT") && upper.contains("NOT")) ? "MERCHANT_UNKNOWN"
                    : !code.isEmpty() ? "OK" : r.status() == 401 || r.status() == 403 ? "KEY_REFUSED" : "UNEXPECTED";
            return healthRow("quickteller", scope + (q.sandbox() ? " · sandbox" : " · live") + " · " + (m.legacy() ? "product " + m.productId() : "merchant " + m.merchantCode()),
                    state, (code.isEmpty() ? "" : code + " — ") + desc, r.status());
        } catch (Exception e) {
            return healthRow("quickteller", scope, "UNREACHABLE", e.getClass().getSimpleName() + ": " + e.getMessage(), null);
        }
    }

    /**
     * Each gateway the portal is wired to, asked a question that moves no money — the status of a reference that cannot exist —
     * and its answer read: OK (the key or merchant is accepted), KEY_REFUSED, MERCHANT_UNKNOWN (Interswitch does not know the
     * merchant), UNEXPECTED, UNREACHABLE, or OFF (not wired). Nothing is written against any student or reference.
     */
    public Map<String, Object> health() {
        String probe = "MOAUM-HEALTH-" + System.currentTimeMillis();
        java.util.List<Map<String, Object>> rows = new java.util.ArrayList<>();
        rows.add(paystackOn() ? cardHealth("paystack", "https://api.paystack.co/transaction/verify/" + probe, paystackSecret())
                : healthRow("paystack", "The University", "OFF", "No secret key is set.", null));
        rows.add(flutterwaveOn() ? cardHealth("flutterwave", "https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + probe, flutterwaveSecret())
                : healthRow("flutterwave", "The University", "OFF", "No secret key is set.", null));
        Quickteller q = quickteller();
        if (q == null) {
            rows.add(healthRow("quickteller", "The University", "OFF", "No WebPAY merchant is set.", null));
        } else {
            rows.add(webpayHealth(q, q.main(), SCHOOL_NAME, probe));
            if (q.chs() != null) rows.add(webpayHealth(q, q.chs(), CHS_NAME, probe + "C"));
        }
        rows.add(healthRow("paydirect", "Pay on Quickteller (biller page)", repo.quicktellerRedirectOn() ? "OK" : "OFF",
                repo.quicktellerRedirectOn() ? "A biller sends payers to its Quickteller page; Interswitch confirms by notification." : "No biller sends payers to Quickteller.", null));
        boolean online = rows.stream().anyMatch(r -> "OK".equals(r.get("state")));
        LOG.info("payments: gateway health asked — {}", rows.stream().map(r -> r.get("gateway") + "=" + r.get("state")).toList());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("checkedAt", OffsetDateTime.now());
        out.put("online", online);
        out.put("rows", rows);
        return out;
    }

    /* ── the Bursary's desk ── */

    public Map<String, Object> bursary() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("gateways", java.util.List.of(
                Map.of("gateway", "paystack", "on", paystackOn(), "mode", paystackOn() ? (paystackSecret().startsWith("sk_test") ? "TEST" : "LIVE") : "OFF",
                        "webhook", "/api/v1/payments/webhook/paystack", "channels", "Card · bank transfer · USSD"),
                Map.of("gateway", "flutterwave", "on", flutterwaveOn(), "mode", flutterwaveOn() ? (flutterwaveSecret().toUpperCase().contains("_TEST") ? "TEST" : "LIVE") : "OFF",
                        "webhook", "/api/v1/payments/webhook/flutterwave", "hash", !flutterwaveHash().isEmpty(), "channels", "Card · bank transfer · USSD"),
                quicktellerListing(), payOnQuicktellerListing()));
        out.put("tiles", repo.eventTiles());
        out.put("events", repo.events(200));
        // V568: what hangs, without the checkouts nobody went on to pay — those counted apart, with why
        out.put("hanging", repo.deskHanging());
        out.put("abandoned", repo.abandonedCount());
        out.put("tellable", repo.tellable());
        out.put("hangingSetting", repo.hangingSetting());
        out.put("resolved", repo.resolvedWithoutPerson());
        // what needs a person, with who paid: the panel lists these rows and the tile counts them, so the two never differ
        java.util.List<Map<String, Object>> needs = repo.tileRows("needs");
        Map<String, Object> needsCount = new LinkedHashMap<>();
        for (Map<String, Object> r : needs) {
            needsCount.merge(String.valueOf(r.get("how")), 1, (a, b) -> (Integer) a + (Integer) b);
        }
        needsCount.put("total", needs.size());
        out.put("needs", needsCount);
        out.put("needsRows", needs);
        out.put("claims", repo.paydirectClaims(30));
        out.put("portalUrl", portalUrl);
        return out;
    }

    /** the transactions behind one figure of the hanging desk — what hangs now, what settled with no one's hand, what needs a
     *  person, what nobody went on to pay (V568) — each with who paid: name, number, faculty, department, programme, level, session
     *  and the contact on record */
    public Map<String, Object> deskTransactions(String kind) {
        if (!java.util.List.of("hanging", "resolved", "needs", "abandoned").contains(kind)) {
            throw new DomainRuleViolation("DESK_FIGURE", "The desk's figures are hanging, resolved, needs and abandoned.",
                    new DomainRuleViolation.Remedy("Open a figure from the Hanging payments screen.", "Bursary"));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kind", kind);
        out.put("rows", repo.tileRows(kind));
        return out;
    }

    /** a test checkout: a small reference for a named student, opened on the gateway so the webhook can be watched arriving */
    public Map<String, Object> testCheckout(String number, BigDecimal amount, String gateway) {
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("PAY_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("A demo student's matriculation number does.", "Bursary")));
        BigDecimal amt = amount == null || amount.signum() <= 0 ? new BigDecimal("100") : amount;
        String reference = AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.testReference(student, repo.currentSession(), amt)));
        PaymentsRepository.Reference r = repo.studentReference(reference).orElseThrow();
        String g = gateway == null || gateway.isBlank() ? (paystackOn() ? "paystack" : "flutterwave") : gateway.trim().toLowerCase();
        String back = portalUrl + "/finance/gateways?paid=" + reference;
        String url = "paystack".equals(g) && paystackOn() ? paystackInitialize(r, back) : "flutterwave".equals(g) && flutterwaveOn() ? flutterwaveInitialize(r, back) : null;
        if (url == null) {
            throw new DomainRuleViolation("PAY_GATEWAY_NOT_WIRED", "That gateway is not wired.", new DomainRuleViolation.Remedy("Set its secret on the API service.", "Directorate of ICT"));
        }
        AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> { repo.attempt(reference, g, "TEST", student); return null; }));
        return Map.of("url", url, "gateway", g, "reference", reference, "amount", amt);
    }

    /** V568: the payers on the desk told what their case asks of them — a short payment, a reversal, a Pay on Quickteller checkout
     *  hanging over a day — once per case and reference; returns how many were told, by case, and how many could not be reached */
    @SuppressWarnings("unchecked")
    public Map<String, Object> tellPayers(String caseCode) {
        String c = caseCode == null || caseCode.isBlank() ? null : caseCode.trim().toUpperCase();
        String said = AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> repo.tellPayers(c)));
        Map<String, Object> out = new LinkedHashMap<>(mapper.readValue(said, Map.class));
        out.put("tellable", repo.tellable());
        return out;
    }

    /** V568: the hanging desk's clocks — when a checkout nobody paid counts as abandoned, when a hanging payer may be told */
    public Map<String, Object> setHangingSetting(int abandonHours, int tellAfterHours) {
        AuditContextHolder.with(AuditContextHolder.required(), () -> tx.execute(st -> { repo.setHangingSetting(abandonHours, tellAfterHours); return null; }));
        return repo.hangingSetting();
    }

    public Map<String, Object> resolveEvent(UUID id, String resolution, Boolean paymentStands) {
        // resolving stamps gateway_event (on the spine) with resolved_by; it must run
        // inside an attributed transaction, or the write is refused as unattributed.
        AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> { repo.resolve(id, resolution, paymentStands); return null; }));
        return Map.of("id", id, "resolved", true);
    }


    /* ── the dashboard's key management (V039): set encrypted, shown never ── */

    private static Map<String, Object> merchantRow(String scope, WebpayMerchant m) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("scope", scope);
        row.put("productId", m.productId());
        row.put("merchantCode", m.merchantCode());
        row.put("payItemId", m.payItemId());
        row.put("identity", m.legacy() ? "product id (legacy WebPAY)" : "merchant code (WebPAY)");
        row.put("name", m.name());
        return row;
    }

    /** the Quickteller row of the Bursary's listing: on, the mode, and which merchants are wired — never a key */
    private Map<String, Object> quicktellerListing() {
        Quickteller q = quickteller();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("gateway", "quickteller");
        row.put("on", q != null);
        row.put("mode", q == null ? "OFF" : q.sandbox() ? "TEST" : "LIVE");
        row.put("webhook", "/api/v1/payments/webhook/quickteller");
        row.put("return", "/api/v1/payments/quickteller/return");
        row.put("channels", "Card · bank transfer · USSD · Quickteller (Interswitch WebPAY)");
        row.put("merchants", q == null ? java.util.List.of() : q.chs() == null
                ? java.util.List.of(merchantRow("MAIN", q.main()))
                : java.util.List.of(merchantRow("MAIN", q.main()), merchantRow("CHS", q.chs())));
        return row;
    }

    /** the Pay on Quickteller row of the Bursary's listing (V299): on when a biller sends payers to its page; its notification door; whether its credentials are set */
    private Map<String, Object> payOnQuicktellerListing() {
        boolean on = repo.quicktellerRedirectOn();
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("gateway", "paydirect");
        row.put("on", on);
        row.put("mode", on ? "LIVE" : "OFF");
        /* Oct 2026: the one address that takes both the customer validation and the payment notification */
        row.put("webhook", "/api/v1/payments/paydirect/interswitch");
        row.put("hash", paydirectCredentials() != null);
        row.put("channels", "Pay on Quickteller — the biller's page on quickteller.com: card, bank transfer, USSD, Quickteller wallet");
        return row;
    }

    public java.util.List<java.util.Map<String, Object>> gatewayConfig() {
        // "paydirect" holds the credentials of Quickteller's payment notification (V299)
        return repo.gatewayConfig();
    }

    public java.util.Map<String, Object> setKey(String gatewayIn, String secret, String hash) {
        String gateway = gatewayIn == null ? "" : gatewayIn.trim().toLowerCase();
        if (!gateway.equals("paystack") && !gateway.equals("flutterwave") && !gateway.equals("quickteller") && !gateway.equals("paydirect")) {
            throw new DomainRuleViolation("PAY_GATEWAY", "The gateway is Paystack, Flutterwave, Quickteller WebPAY, or paydirect (the credentials of Quickteller's payment notification).",
                    new DomainRuleViolation.Remedy("One of the four.", "Directorate of ICT"));
        }
        if (configKey.isEmpty()) {
            throw new DomainRuleViolation("PAY_NO_CONFIG_KEY", "The portal has no passphrase to encrypt a gateway key with.",
                    new DomainRuleViolation.Remedy("Set MOAUM_CONFIG_KEY (or MOAUM_AUTH_HMAC_SECRET) on the API service; a key is never stored in the clear.", "Directorate of ICT"));
        }
        if (secret == null || secret.isBlank()) {
            throw new DomainRuleViolation("PAY_SECRET_BLANK", "The secret key is blank.", new DomainRuleViolation.Remedy("Paste the key from the gateway's dashboard.", "Bursary"));
        }
        String s = secret.trim();
        String mode;
        String last4;
        if (gateway.equals("paydirect")) {
            // the service username and password agreed with Interswitch for the payment notification, as one JSON
            // document; the username's last four are shown, the password never
            try {
                Map<String, Object> m = mapper.readValue(s, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
                String user = str(m.get("serviceUsername"));
                String pass = str(m.get("servicePassword"));
                if (user.isEmpty() || pass.length() < 8) {
                    throw new DomainRuleViolation("PAY_PD_CREDENTIALS", "Quickteller's notification needs the service username and a password of at least eight characters.",
                            new DomainRuleViolation.Remedy("Agree them with Interswitch for the biller and enter the same two here.", "Directorate of ICT"));
                }
                mode = "LIVE";
                last4 = user.length() > 4 ? user.substring(user.length() - 4) : user;
            } catch (DomainRuleViolation d) {
                throw d;
            } catch (RuntimeException notJson) {
                throw new DomainRuleViolation("PAY_PD_JSON", "The notification credentials are a JSON object with serviceUsername and servicePassword.",
                        new DomainRuleViolation.Remedy("The Gateways screen builds it from the two fields.", "Directorate of ICT"));
            }
        } else if (gateway.equals("quickteller")) {
            // Quickteller's "secret" is the whole WebPAY configuration as one JSON document;
            // validate it, derive the mode from its sandbox flag and the last four from the
            // main merchant's MAC key — the key itself is stored encrypted and never shown
            try {
                Map<String, Object> m = mapper.readValue(s, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
                WebpayMerchant main = merchant(m, SCHOOL_NAME);
                if (main == null) {
                    throw new DomainRuleViolation("PAY_QT_INCOMPLETE", "The Quickteller configuration needs the University's WebPAY merchant: its merchant code and pay item id, or its product id, pay item id and MAC key.",
                            new DomainRuleViolation.Remedy("Paste them from the Interswitch merchant profile, with sandbox true for test; the College of Health Sciences merchant is optional.", "Directorate of ICT"));
                }
                if (m.get("chs") != null && merchant(m.get("chs"), CHS_NAME) == null) {
                    throw new DomainRuleViolation("PAY_QT_CHS_INCOMPLETE", "The College of Health Sciences merchant needs its merchant code and pay item id, or its product id, pay item id and MAC key — or leave it out.",
                            new DomainRuleViolation.Remedy("Fill the College's fields or clear them.", "Directorate of ICT"));
                }
                if (!main.macKey().isEmpty() && !main.macKey().matches("[0-9A-Fa-f]{32,256}")) {
                    throw new DomainRuleViolation("PAY_QT_MAC", "The MAC key is a hexadecimal string from Interswitch; this is not one.",
                            new DomainRuleViolation.Remedy("Copy the MAC key exactly as the merchant profile shows it.", "Directorate of ICT"));
                }
                mode = Boolean.parseBoolean(str(m.getOrDefault("sandbox", "false"))) ? "TEST" : "LIVE";
                String tail = main.macKey().isEmpty() ? main.merchantCode() : main.macKey();
                last4 = (tail.length() > 4 ? tail.substring(tail.length() - 4) : tail).toUpperCase();
            } catch (DomainRuleViolation d) {
                throw d;
            } catch (RuntimeException notJson) {
                throw new DomainRuleViolation("PAY_QT_JSON", "The Quickteller configuration must be a JSON object with productId, payItemId, macKey, sandbox and an optional chs merchant.",
                        new DomainRuleViolation.Remedy("The Gateways screen builds it for you from the fields; paste them there.", "Directorate of ICT"));
            }
        } else {
            mode = gateway.equals("paystack") ? (s.startsWith("sk_test") ? "TEST" : "LIVE") : (s.toUpperCase().contains("_TEST") ? "TEST" : "LIVE");
            last4 = s.length() > 4 ? s.substring(s.length() - 4) : "****";
        }
        String hashArg = hash == null || hash.isBlank() ? null : hash.trim();
        // the write must run inside an attributed transaction, or the V039 function
        // refuses ("a gateway key is set by a person") because moaum.actor_id is unset.
        AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> { repo.setGatewaySecret(gateway, gateway.equals("paydirect") ? withExistingKey(s) : s, hashArg, mode, last4, configKey); return null; }));
        return java.util.Map.of("gateway", gateway, "configured", true, "mode", mode, "last4", last4);
    }

    public java.util.Map<String, Object> clearKey(String gatewayIn) {
        String gateway = gatewayIn == null ? "" : gatewayIn.trim().toLowerCase();
        AuditContextHolder.with(AuditContextHolder.required(),
                () -> tx.execute(st -> { repo.clearGatewaySecret(gateway); return null; }));
        return java.util.Map.of("gateway", gateway, "configured", false);
    }
}
