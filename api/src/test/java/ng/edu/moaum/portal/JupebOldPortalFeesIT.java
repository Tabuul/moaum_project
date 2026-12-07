package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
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
 * V803, through the API. (1) A student the old portal admitted (uploaded as a STUDENT, no payment written) owes the admission status
 * checking fee and the acceptance fee the old portal never took: the checking fee is drawn with the session's checking window closed,
 * the admission status reads once it is paid, the acceptance fee follows it, and a school fee is refused before both
 * (JUPEB_OLD_PORTAL_FEES_FIRST) and before the programme is on record (JUPEB_PROGRAMME_FIRST); the JUPEB Office's list finds them.
 * (2) An applicant whose O'Level result is awaited (AR) submits without the awaited sitting's slip, is admitted, supplies the released
 * grades of the AR subjects only and uploads the slip after submission. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class JupebOldPortalFeesIT {

    static final String WINDOW = "JUPEB_APPLICATION";
    static final String CHECKING = "JUPEB_ADMISSION_STATUS_CHECKING";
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
    String bursar;
    String session;
    String tag;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        office = TestTokens.token(it.person("ZZJUPEB803-OFFICER", "ZZJUPEB803OFFICER"), List.of("jupeb"));
        bursar = TestTokens.token(it.person("ZZJUPEB803-BURSAR", "ZZJUPEB803BURSAR"), List.of("bursar"));
        session = jdbc.sql("SELECT jupeb.current_session()").query(String.class).single();
        tag = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        clean();
        Map<String, Object> rule = new LinkedHashMap<>();
        rule.put("session", session);
        rule.put("applicationFee", 15000);
        rule.put("checkingFee", 1000);
        rule.put("acceptanceFee", 15000);
        rule.put("firstPercent", 70);
        rule.put("allowFull", true);
        rule.put("activation", "FIRST_INSTALMENT");
        rule.put("indigeneState", "Benue");
        rule.put("schoolFees", List.of(Map.of("category", "OTHER", "indigene", true, "amount", 180000), Map.of("category", "SCIENCE", "indigene", true, "amount", 195000),
                Map.of("category", "OTHER", "indigene", false, "amount", 200000), Map.of("category", "SCIENCE", "indigene", false, "amount", 215000)));
        ok(it.call(bursar, HttpMethod.PUT, "/api/v1/jupeb/fees", rule));
    }

    @AfterEach
    void tearDown() {
        clean();
    }

    /** the session as every other run expects it: the windows closed (their default), no session fee rule */
    private void clean() {
        it.db(() -> {
            jdbc.sql("DELETE FROM policy.portal_window_event WHERE window_type IN (:t, :c) AND session = :s").param("t", WINDOW).param("c", CHECKING).param("s", session).update();
            jdbc.sql("DELETE FROM policy.portal_window WHERE window_type IN (:t, :c) AND session = :s").param("t", WINDOW).param("c", CHECKING).param("s", session).update();
            jdbc.sql("DELETE FROM jupeb.school_fee WHERE session = :s").param("s", session).update();
            jdbc.sql("DELETE FROM jupeb.fee_setting WHERE session = :s").param("s", session).update();
            return null;
        });
    }

    private static int status(ResponseEntity<?> r) {
        return r.getStatusCode().value();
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

    private static Map<String, Object> grade(int sitting, String subject, String grade) {
        return Map.of("sitting", sitting, "examType", sitting == 1 ? "WAEC" : "NECO", "examNumber", sitting == 1 ? "4258030001" : "1018030002",
                "examYear", sitting == 1 ? 2025 : 2026, "subject", subject, "grade", grade);
    }

    private String confirm(String reference) {
        return String.valueOf(ok(it.call(bursar, HttpMethod.POST, "/api/v1/jupeb/fees/payments/" + reference + "/confirm",
                Map.of("channel", "Bank teller", "reason", "Teller seen at the Bursary"))).get("outcome"));
    }

    private Map<String, Object> checking(Map<String, Object> me) {
        return (Map<String, Object>) me.get("statusChecking");
    }

    /** the JUPEB Office's applications of JUPEB's current session (the list's own default), filtered */
    private List<String> listed(String query) {
        return ((List<Map<String, Object>>) ok(it.get(office, "/api/v1/jupeb/office/applications?size=500&" + query)).get("rows"))
                .stream().map(r -> String.valueOf(r.get("application_no"))).toList();
    }

    @Test
    void aStudentTheOldPortalAdmittedPaysTheAdmissionFeesThenSchoolFees() {
        String appNo = "S0" + tag + "803001";
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("rows", List.of(Map.of("row", 2, "appNo", appNo, "firstName", "Ada", "surname", "Zzeightoh", "sex", "Female", "phone", "08031118030",
                "state", "Benue", "dob", "1/2/2006", "email", "zzold803." + tag.toLowerCase() + "@example.com")));
        in.put("session", session);
        in.put("dayFirst", true);
        in.put("commit", true);
        in.put("fileName", "old-portal-v803.xlsx");
        in.put("emailLinks", false);
        assertThat(((Number) ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/old-portal-students/import", in)).get("applied")).intValue()).isEqualTo(1);
        // the JUPEB Office's list: the application fee was the old portal's; the student still owes a fee here
        assertThat(listed("owes=OLD_PORTAL&q=" + appNo)).contains(appNo);
        // the first password is the App No (V718); the student chooses their own
        String token = String.valueOf(ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/sign-in", Map.of("identifier", appNo, "password", appNo))).get("token"));
        ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/password", Map.of("currentPassword", appNo, "newPassword", "ZzOldPortal803!")));

        Map<String, Object> me = ok(it.get(token, "/api/v1/jupeb/me"));
        assertThat(me.get("state")).isEqualTo("STUDENT");
        assertThat(checking(me).get("window_open")).isEqualTo(false);
        assertThat(checking(me).get("may_pay")).isEqualTo(true);
        assertThat(checking(me).get("may_check")).isEqualTo(false);
        assertThat(checking(me).get("status")).isNull();
        // what holds the school fee back, as the server says it to the page; no amount is stated before the programme is known
        assertThat(me.get("school_fee_hold")).isEqualTo("OLD_PORTAL_FEES");
        assertThat(me.get("fee_category_open")).isEqualTo(true);
        // acceptance and school fees wait; the checking fee is drawn with the window closed
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=ACCEPTANCE", null))).isEqualTo("JUPEB_ACCEPTANCE_NOT_YET");
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=SCHOOL_FIRST", null))).isEqualTo("JUPEB_OLD_PORTAL_FEES_FIRST");
        Map<String, Object> chk = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=STATUS_CHECKING", null));
        assertThat(new BigDecimal(String.valueOf(chk.get("amount")))).isEqualByComparingTo("1000");
        assertThat(confirm(String.valueOf(chk.get("reference")))).isEqualTo("confirmed");
        me = ok(it.get(token, "/api/v1/jupeb/me"));
        assertThat(checking(me).get("may_check")).isEqualTo(true);
        assertThat(checking(me).get("status")).isEqualTo("ADMITTED");
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=SCHOOL_FIRST", null))).isEqualTo("JUPEB_OLD_PORTAL_FEES_FIRST");
        Map<String, Object> acc = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=ACCEPTANCE", null));
        assertThat(new BigDecimal(String.valueOf(acc.get("amount")))).isEqualByComparingTo("15000");
        assertThat(confirm(String.valueOf(acc.get("reference")))).isEqualTo("confirmed");
        // the programme is not on record: no school fee is frozen on a guess
        assertThat(ok(it.get(token, "/api/v1/jupeb/me")).get("school_fee_hold")).isEqualTo("PROGRAMME");
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=SCHOOL_FIRST", null))).isEqualTo("JUPEB_PROGRAMME_FIRST");
        UUID science = jdbc.sql("SELECT id FROM jupeb.combination c WHERE jupeb.combination_offered(c.id) AND c.area IN ('Science', 'Engineering') ORDER BY code LIMIT 1")
                .query(UUID.class).single();
        me = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/register-subjects", Map.of("combination", science)));
        assertThat(me.get("stream")).isEqualTo("SCIENCE");
        Map<String, Object> first = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=SCHOOL_FIRST", null));
        assertThat(new BigDecimal(String.valueOf(first.get("amount")))).isEqualByComparingTo("136500");   // 70% of the Science indigene fee
        me = ok(it.get(token, "/api/v1/jupeb/me"));
        assertThat(me.get("state")).isEqualTo("STUDENT");
        assertThat(me.get("school_fee_hold")).isNull();
        assertThat(me.get("fee_category_open")).isEqualTo(false);
        assertThat(((Map<String, Object>) me.get("fees")).get("category")).isEqualTo("SCIENCE");
        // paid up, the student leaves the JUPEB Office's "still owing" list
        assertThat(listed("owes=OLD_PORTAL&q=" + appNo)).contains(appNo);
        assertThat(confirm(String.valueOf(first.get("reference")))).isEqualTo("confirmed");
        Map<String, Object> second = ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=SCHOOL_SECOND", null));
        assertThat(confirm(String.valueOf(second.get("reference")))).isEqualTo("confirmed");
        assertThat(listed("owes=OLD_PORTAL&q=" + appNo)).doesNotContain(appNo);
        assertThat(listed("q=" + appNo)).contains(appNo);
    }

    /** V804: the old portal's payments uploaded after the student paid here: a fee paid twice is owed back — the student gives the account,
     *  the Bursary raises the refund (never more than is owed back), a second officer approves and pays it, the student reads it refunded */
    @Test
    void aFeePaidTwiceOnTheOldPortalIsOwedBackAndRefunded() {
        String appNo = "S0" + tag + "804001";
        Map<String, Object> in = new LinkedHashMap<>();
        in.put("rows", List.of(Map.of("row", 2, "appNo", appNo, "firstName", "Ada", "surname", "Zzeightfour", "sex", "Female", "phone", "08031118041",
                "state", "Benue", "dob", "1/2/2006", "email", "zzold804." + tag.toLowerCase() + "@example.com")));
        in.put("session", session);
        in.put("dayFirst", true);
        in.put("commit", true);
        in.put("fileName", "old-portal-v804.xlsx");
        in.put("emailLinks", false);
        ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/old-portal-students/import", in));
        String token = String.valueOf(ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/sign-in", Map.of("identifier", appNo, "password", appNo))).get("token"));
        ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/password", Map.of("currentPassword", appNo, "newPassword", "ZzOldPortal804!")));
        // the student pays here the fees the old portal never took (V803)
        String chk = String.valueOf(ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=STATUS_CHECKING", null)).get("reference"));
        assertThat(confirm(chk)).isEqualTo("confirmed");
        String acc = String.valueOf(ok(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=ACCEPTANCE", null)).get("reference"));
        assertThat(confirm(acc)).isEqualTo("confirmed");
        // no payment owed back yet: no account is taken
        Map<String, Object> account = Map.of("bankName", "First Bank", "accountName", "Ada Zzeightfour", "accountNumber", "3012345671");
        assertThat(code(it.call(token, HttpMethod.PUT, "/api/v1/jupeb/me/refund-account", account))).isEqualTo("JUPEB_OWED_BACK_NONE");

        // the old portal's payments, uploaded afterwards: the acceptance fee was paid there too
        Map<String, Object> pay = new LinkedHashMap<>();
        pay.put("rows", List.of(Map.of("row", 2, "appNo", appNo, "reference", "ZZOLD804ACC" + tag, "purpose", "Acceptance fee", "amount", "15000", "date", "13/09/2026", "status", "Successful"),
                Map.of("row", 3, "appNo", appNo, "reference", "ZZOLD804UNP" + tag, "purpose", "Status checking fee", "amount", "1000", "date", "13/09/2026", "status", "Unpaid")));
        pay.put("dayFirst", true);
        pay.put("commit", false);
        pay.put("fileName", "old-payments-v804.xlsx");
        List<Map<String, Object>> judged = (List<Map<String, Object>>) ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/old-portal-payments/import", pay)).get("rows");
        assertThat(judged).extracting(r -> r.get("status")).containsExactly("OWED_BACK", "INVALID");
        assertThat(judged.get(0).get("standsOn")).isEqualTo(acc);
        pay.put("commit", true);
        pay.put("rows", List.of(((List<Map<String, Object>>) pay.get("rows")).get(0)));
        Map<String, Object> posted = ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/old-portal-payments/import", pay));
        assertThat(((Number) posted.get("owedBack")).intValue()).isEqualTo(1);
        Map<String, Object> me = ok(it.get(token, "/api/v1/jupeb/me"));
        List<Map<String, Object>> owed = (List<Map<String, Object>>) me.get("owedBack");
        assertThat(owed).singleElement().satisfies(o -> {
            assertThat(o.get("fee")).isEqualTo("ACCEPTANCE");
            assertThat(o.get("stands_on")).isEqualTo(acc);
            assertThat(new BigDecimal(String.valueOf(o.get("owed")))).isEqualByComparingTo("15000");
        });
        String owedRef = String.valueOf(owed.get(0).get("reference"));
        // the fee stands on the payment made here: the acceptance letter's date is the portal's, and the acceptance fee is not owed again
        assertThat(code(it.call(token, HttpMethod.POST, "/api/v1/jupeb/me/fee-reference?kind=ACCEPTANCE", null))).isEqualTo("JUPEB_FEE_PAID");

        // the Bursary waits for the account; the JUPEB Office reads the list but raises nothing
        Map<String, Object> raise = Map.of("amount", 15000, "reason", "Acceptance fee paid twice (old portal and here)");
        assertThat(code(it.call(bursar, HttpMethod.POST, "/api/v1/jupeb/fees/owed-back/" + owedRef + "/refund", raise))).isEqualTo("JUPEB_REFUND_DETAILS");
        me = ok(it.call(token, HttpMethod.PUT, "/api/v1/jupeb/me/refund-account", account));
        assertThat(String.valueOf(((Map<String, Object>) me.get("refundAccount")).get("account_number"))).isEqualTo("••••••5671");
        assertThat(status(it.call(office, HttpMethod.POST, "/api/v1/jupeb/fees/owed-back/" + owedRef + "/refund", raise))).isEqualTo(403);
        assertThat(it.getList(office, "/api/v1/jupeb/fees/owed-back").getBody()).anySatisfy(o -> {
            assertThat(((Map<String, Object>) o).get("reference")).isEqualTo(owedRef);
            assertThat(((Map<String, Object>) o).get("account_number")).isEqualTo("••••••5671");
        });
        Map<String, Object> refund = ok(it.call(bursar, HttpMethod.POST, "/api/v1/jupeb/fees/owed-back/" + owedRef + "/refund", raise));
        assertThat(refund.get("state")).isEqualTo("PROPOSED");
        assertThat(code(it.call(bursar, HttpMethod.POST, "/api/v1/jupeb/fees/owed-back/" + owedRef + "/refund", Map.of("amount", 1, "reason", "Once more, never")))).isEqualTo("JUPEB_REFUND_AMOUNT");
        assertThat(code(it.call(token, HttpMethod.PUT, "/api/v1/jupeb/me/refund-account", account))).isEqualTo("JUPEB_REFUND_LOCKED");
        // a second officer approves and pays: the student reads it refunded, and is told
        String checker = TestTokens.token(it.person("ZZJUPEB804-CHECKER", "ZZJUPEB804CHECKER"), List.of("bursar"));
        ok(it.call(checker, HttpMethod.POST, "/api/v1/finance/refunds/" + refund.get("id") + "/approve", null));
        ok(it.call(checker, HttpMethod.POST, "/api/v1/finance/refunds/" + refund.get("id") + "/pay", Map.of("reference", "ZZTRF804" + tag, "paidOn", java.time.LocalDate.now().toString())));
        owed = (List<Map<String, Object>>) ok(it.get(token, "/api/v1/jupeb/me")).get("owedBack");
        assertThat(new BigDecimal(String.valueOf(owed.get(0).get("refunded")))).isEqualByComparingTo("15000");
        assertThat((List<Map<String, Object>>) ok(it.get(token, "/api/v1/jupeb/me")).get("events")).anySatisfy(e -> assertThat(e.get("kind")).isEqualTo("REFUND_PAID"));
    }

    @Test
    void anApplicantWithResultsAwaitedIsAdmittedAndSuppliesThemLater() {
        ok(it.call(ict, HttpMethod.POST, "/api/v1/portal-windows/" + WINDOW, Map.of("session", session, "action", "OPEN")));
        String email = "zzawait803." + tag.toLowerCase() + "@example.com";
        Map<String, Object> form = new LinkedHashMap<>();
        form.put("surname", "Zzawaiting");
        form.put("firstName", "Candidate");
        form.put("sex", "F");
        form.put("dob", "2008-03-14");
        form.put("nin", "1" + String.format("%010d", Math.abs(email.hashCode()) % 1_000_000_000L));
        form.put("email", email);
        form.put("phone", "08031238030");
        form.put("password", "Jupeb2026!aw");
        form.put("stream", "Science");
        Map<String, Object> applied = ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/apply", form));
        String number = String.valueOf(applied.get("application_no"));
        Map<String, Object> signed = ok(it.anon(HttpMethod.POST, "/api/v1/jupeb/sign-in", Map.of("identifier", number, "password", "Jupeb2026!aw")));
        String me = String.valueOf(signed.get("token"));
        UUID app = UUID.fromString(String.valueOf(signed.get("applicationId")));
        assertThat(confirm(String.valueOf(applied.get("reference")))).isEqualTo("confirmed");
        Map<String, Object> bio = new LinkedHashMap<>();
        bio.put("nationality", "Nigerian");
        bio.put("stateOfOrigin", "Benue");
        bio.put("lga", "Makurdi");
        bio.put("contactAddress", "No. 1 Test Road, Makurdi");
        bio.put("nextOfKinName", "Zz Parent");
        bio.put("nextOfKinPhone", "08039878030");
        ok(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/biodata", bio));

        // four credits with English and Mathematics at the first sitting; the second sitting's results awaited (AR)
        List<Map<String, Object>> grades = List.of(grade(1, "English Language", "C5"), grade(1, "Mathematics", "B3"), grade(1, "Physics", "C6"),
                grade(1, "Biology", "C4"), grade(1, "Chemistry", "D7"), grade(2, "Chemistry", "AR"), grade(2, "Agricultural Science", "AR"));
        Map<String, Object> mine = ok(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/olevel", Map.of("sittings", 2, "grades", grades)));
        Map<String, Object> check = (Map<String, Object>) mine.get("olevelCheck");
        assertThat(check.get("ok")).isEqualTo(true);
        assertThat(check.get("provisional")).isEqualTo(true);
        assertThat(((Number) check.get("awaiting")).intValue()).isEqualTo(2);
        String comb = jdbc.sql("SELECT code FROM jupeb.combination c WHERE jupeb.combination_offered(c.id) AND c.area IN ('Science', 'Engineering') ORDER BY code LIMIT 1")
                .query(String.class).single();
        ok(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/choice", Map.of("stream", "SCIENCE", "combination", comb)));
        for (String k : List.of("NIN", "BIRTH_CERTIFICATE", "STATE_OF_ORIGIN")) {
            ok(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/" + k, doc(k.toLowerCase() + ".pdf", "application/pdf", PDF)));
        }
        ok(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/PASSPORT", doc("passport.png", "image/png", PNG)));
        mine = ok(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/OLEVEL_RESULT?sitting=1", doc("waec.pdf", "application/pdf", PDF)));
        // the second sitting, all awaited, has no slip yet and none is asked for
        assertThat((List<String>) mine.get("missing")).isEmpty();
        assertThat((List<Map<String, Object>>) mine.get("documents")).anySatisfy(d -> {
            assertThat(d.get("kind")).isEqualTo("OLEVEL_RESULT");
            assertThat(d.get("sitting")).isEqualTo(2);
            assertThat(d.get("awaited")).isEqualTo(true);
            assertThat(d.get("upload_open")).isEqualTo(false);   // a draft uploads on its own step
        });
        assertThat(ok(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/submit", null)).get("state")).isEqualTo("SUBMITTED");
        assertThat(listed("olevel=AWAITING&q=" + number)).contains(number);
        // a portal applicant is never on the old portal's "still owing" list
        assertThat(listed("owes=OLD_PORTAL&q=" + number)).doesNotContain(number);

        // the JUPEB Office admits as for anyone: nothing after submission reads the O'Level
        ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/eligibility", Map.of("eligible", true)));
        ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/admission/bulk", Map.of("ids", List.of(app), "decision", "ADMITTED", "note", "Welcome", "commit", true)));
        assertThat(jdbc.sql("SELECT state FROM jupeb.application WHERE id = :a").param("a", app).query(String.class).single()).isEqualTo("ADMITTED");

        // released: only a subject entered as AR takes a grade; a released one is not changed here
        assertThat(code(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/olevel/awaited", Map.of("grades", List.of(Map.of("sitting", 1, "subject", "Mathematics", "grade", "A1"))))))
                .isEqualTo("JUPEB_OLEVEL_NOT_AWAITED");
        assertThat(status(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/olevel/awaited", Map.of("grades", List.of(Map.of("sitting", 2, "subject", "Chemistry", "grade", "AR"))))))
                .isEqualTo(400);
        assertThat(code(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/olevel", Map.of("sittings", 2, "grades", grades)))).isEqualTo("JUPEB_NOT_EDITABLE");
        mine = ok(it.call(me, HttpMethod.PUT, "/api/v1/jupeb/me/olevel/awaited", Map.of("grades", List.of(
                Map.of("sitting", 2, "subject", "Chemistry", "grade", "B3"), Map.of("sitting", 2, "subject", "Agricultural Science", "grade", "C6")))));
        check = (Map<String, Object>) mine.get("olevelCheck");
        assertThat(check.get("ok")).isEqualTo(true);
        assertThat(check.get("provisional")).isEqualTo(false);
        assertThat(((Number) check.get("awaiting")).intValue()).isZero();
        assertThat((List<Map<String, Object>>) mine.get("events")).anySatisfy(e -> assertThat(e.get("kind")).isEqualTo("OLEVEL_RESULT_SUPPLIED"));
        assertThat(listed("olevel=AWAITING&q=" + number)).doesNotContain(number);
        assertThat(listed("olevel=MET&q=" + number)).contains(number);
        // the awaited sitting's slip is uploaded after submission, once; any other document stays the office's to ask for
        assertThat(code(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/NIN", doc("nin2.pdf", "application/pdf", PDF)))).isEqualTo("JUPEB_NOT_EDITABLE");
        mine = ok(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/OLEVEL_RESULT?sitting=2", doc("neco.pdf", "application/pdf", PDF)));
        assertThat((List<Map<String, Object>>) mine.get("events")).anySatisfy(e -> assertThat(e.get("kind")).isEqualTo("OLEVEL_RESULT_UPLOADED"));
        assertThat(code(it.call(me, HttpMethod.POST, "/api/v1/jupeb/me/documents/OLEVEL_RESULT?sitting=2", doc("neco2.pdf", "application/pdf", PDF)))).isEqualTo("JUPEB_NOT_EDITABLE");

        // a grade entered wrongly is corrected by the JUPEB Office, with the reason, on the record; never by the Bursary, never without why
        Map<String, Object> fix = new LinkedHashMap<>(Map.of("sitting", 2, "subject", "Chemistry", "grade", "C4", "reason", ""));
        assertThat(status(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/olevel/correct", fix))).isEqualTo(400);
        fix.put("reason", "The NECO result slip reads C4");
        assertThat(status(it.call(bursar, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/olevel/correct", fix))).isEqualTo(403);
        Map<String, Object> corrected = ok(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/olevel/correct", fix));
        assertThat((List<Map<String, Object>>) corrected.get("olevel")).anySatisfy(o -> {
            assertThat(o.get("subject")).isEqualTo("Chemistry");
            assertThat(o.get("sitting")).isEqualTo(2);
            assertThat(o.get("grade")).isEqualTo("C4");
        });
        assertThat((List<Map<String, Object>>) corrected.get("events")).anySatisfy(e -> assertThat(e.get("kind")).isEqualTo("OLEVEL_CORRECTED"));
        assertThat(code(it.call(office, HttpMethod.POST, "/api/v1/jupeb/office/applications/" + app + "/olevel/correct", fix))).isEqualTo("JUPEB_OLEVEL_SAME");
    }
}
