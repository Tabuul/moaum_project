package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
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
 * V811: the payment enquiry. The College Finance Controller reads the College's payments and never another faculty's — the rows, the
 * figures, the outstanding enquiry, and the detail of a payment of a student, an applicant or a JUPEB candidate outside the College all
 * refused — while the Bursar reads both; each payment's status as seeded (part refunded, refunded, pending, expired, reversed by
 * PAYDirect); the MBBS cohort filter; an export reads exactly match_count rows across its pages; and each query, detail and export is
 * recorded once, with the address. Leaves no live fee line behind. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class PaymentEnquiryIT {

    static final String SESSION = "2181/2182";

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    UUID controllerId = UUID.randomUUID();
    String controller = TestTokens.token(controllerId, List.of("financecontroller"));
    String bursar = ItSupport.token("bursar");
    String auditor = ItSupport.token("audit");

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        it.session(SESSION, 2181);
    }

    /** the fee lines never outlive the test (FeeLineLeakGuard) */
    @AfterEach
    void dropTheCharges() {
        it.db(() -> jdbc.sql("DELETE FROM finance.fee_schedule WHERE session = :s").param("s", SESSION).update());
    }

    private String ref(UUID student, int amount, String purpose) {
        return it.db(() -> jdbc.sql("SELECT finance.new_purpose_reference(:s, :ses, :a, :p)").param("s", student).param("ses", SESSION)
                .param("a", amount).param("p", purpose).query(String.class).single());
    }

    private String confirmed(UUID student, int amount, String purpose) {
        String r = ref(student, amount, purpose);
        ResponseEntity<Map> c = it.call(bursar, HttpMethod.POST, "/api/v1/finance/references/" + r + "/confirm", Map.of("channel", "bank", "note", "test"));
        assertThat(c.getStatusCode().value()).as(String.valueOf(c.getBody())).isEqualTo(200);
        return r;
    }

    private void refundPaid(UUID student, String source, int amount) {
        UUID p1 = it.person(it.freeNumber("ZZ-ENQ-RF-", 6), "ZZENQREFUND");
        UUID p2 = it.person(it.freeNumber("ZZ-ENQ-RF-", 6), "ZZENQREFUND");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.refund (reference, student_id, payer, reason, amount, state, proposed_by, approved_by, approved_at, paid_at, paid_by, source_reference)
                VALUES (:r, :s, 'Student', 'integration test', :a, 'PAID', :p1, :p2, now(), now(), :p2, :src)
                """).param("r", "RF-IT-" + UUID.randomUUID().toString().substring(0, 12)).param("s", student).param("a", amount)
                .param("p1", p1).param("p2", p2).param("src", source).update());
    }

    /** a GET of a URL whose query values enc() has already encoded, sent as it is (the client would encode a % again) */
    @SuppressWarnings("rawtypes")
    private ResponseEntity<Map> at(String token, String url) {
        return it.get(token, u -> java.net.URI.create("http://localhost:" + port + url));
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    private Map<String, Object> body(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return (Map<String, Object>) r.getBody();
    }

    private Map<String, String> statuses(Map<String, Object> page) {
        Map<String, String> out = new HashMap<>();
        for (Map<String, Object> r : (List<Map<String, Object>>) page.get("rows")) {
            out.put(String.valueOf(r.get("reference")), String.valueOf(r.get("status")));
        }
        return out;
    }

    @Test
    void theControllerQueriesTheCollegesPaymentsAloneAndTheBursarTheUniversitys() {
        int n = it.freeDraw(1000, 10000, k -> List.of("MOAUM/ADM/81/10" + k, "MOAUM/MED/81/1" + k, "ZZENQC" + k, "MOAUM/ADM/81/20" + k, "MOAUM/MTC/81/2" + k,
                "ZZENQO" + k, "MOAUM/ADM/81/30" + k, "MOAUM/MED/81/3" + k, "ZZENQD" + k));
        String cName = "ZZENQC" + n;
        String oName = "ZZENQO" + n;
        String dName = "ZZENQD" + n;
        UUID college = it.student(cName, "C00061", "MOAUM/ADM/81/10" + n, "MOAUM/MED/81/1" + n, 300);
        UUID second = it.student(dName, "C00061", "MOAUM/ADM/81/30" + n, "MOAUM/MED/81/3" + n, 300);
        UUID other = it.student(oName, "C00023", "MOAUM/ADM/81/20" + n, "MOAUM/MTC/81/2" + n, 300);
        String otherFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = 'C00023'").query(String.class).single();
        String collegeFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = 'C00061'").query(String.class).single();
        it.db(() -> {
            jdbc.sql("DELETE FROM finance.fee_schedule WHERE session = :s").param("s", SESSION).update();
            for (String prog : List.of("C00061", "C00023")) {
                jdbc.sql("INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code) VALUES (:s, 'School fees', 100000, 300, :p)")
                        .param("s", SESSION).param("p", prog).update();
            }
            // the College student and the other stand in the test's session (people.study_session, V733), so the outstanding enquiry reads them there
            for (UUID s : List.of(college, other)) {
                jdbc.sql("""
                        INSERT INTO people.study_session (student_id, session, level, set_by, set_office, approval, reason)
                        VALUES (:s, :ses, 300, gen_random_uuid(), 'academic', 'SET_BY_OFFICE', 'integration test')
                        ON CONFLICT (student_id) DO UPDATE SET session = EXCLUDED.session
                        """).param("s", s).param("ses", SESSION).update();
            }
            return null;
        });

        // the College student's payments: part refunded, pending, expired, refunded in full, reversed by PAYDirect
        String partRefunded = confirmed(college, 70000, "School fees " + SESSION);
        refundPaid(college, partRefunded, 20000);
        String pending = ref(college, 30000, "School fees " + SESSION);
        String expired = ref(college, 4000, "Transcript fee (integration test)");
        it.db(() -> jdbc.sql("UPDATE finance.payment_reference SET expires_at = now() - interval '1 day' WHERE reference = :r").param("r", expired).update());
        String refunded = confirmed(college, 5000, "Other payment (integration test) " + n);
        refundPaid(college, refunded, 5000);
        String reversed = confirmed(college, 9000, "Other payment reversed (integration test) " + n);
        String logId = "ITLOG" + n + "X" + System.nanoTime() % 100000;
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO finance.gateway_event (gateway, source, event, reference, gateway_ref, amount, signature_ok, outcome)
                    VALUES ('paydirect', 'WEBHOOK', 'notification', :r, :l, 9000, true, 'SETTLED')
                    """).param("r", reversed).param("l", logId).update();
            jdbc.sql("""
                    INSERT INTO finance.paydirect_inbox (payment_log_id, is_reversal, reference, amount, payment, state)
                    VALUES (:l, true, :r, -9000, '{"IsReversal": "True"}'::jsonb, 'SETTLED')
                    """).param("l", logId).param("r", reversed).update();
            return null;
        });
        String secondRef = confirmed(second, 15000, "School fees " + SESSION);
        String otherRef = confirmed(other, 60000, "School fees " + SESSION);

        // ── the rows: the College's, every status as seeded; another faculty's never ──
        Map<String, Object> mine = body(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&limit=200"));
        assertThat(statuses(mine)).containsEntry(partRefunded, "PART_REFUNDED").containsEntry(pending, "PENDING").containsEntry(expired, "EXPIRED")
                .containsEntry(refunded, "REFUNDED").containsEntry(reversed, "REVERSED").hasSize(5);
        assertThat(((Number) mine.get("matchCount")).longValue()).isEqualTo(5);
        Map<String, Object> applied = (Map<String, Object>) mine.get("applied");
        assertThat(applied.get("college")).isEqualTo(true);
        assertThat((List<String>) applied.get("facs")).containsExactly(collegeFaculty);
        Map<String, Object> theirs = body(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + oName));
        assertThat((List<?>) theirs.get("rows")).isEmpty();
        // another faculty or programme asked for is refused, as the Payments Query refuses it
        ResponseEntity<Map> outside = at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&faculty=" + otherFaculty);
        assertThat(outside.getStatusCode().value()).isEqualTo(422);
        assertThat(String.valueOf(outside.getBody())).contains("SCOPE_COLLEGE");
        assertThat(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&programme=C00023").getStatusCode().value()).isEqualTo(422);
        // the Bursar reads both faculties
        assertThat(statuses(body(at(bursar, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + oName)))).containsEntry(otherRef, "SUCCESSFUL");
        assertThat(statuses(body(at(bursar, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName)))).hasSize(5);
        // V815: the income report's two keys — received (the payments that brought in money) and item (a line of the report) — narrow the list
        assertThat(statuses(body(at(bursar, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&received=1")))).containsOnlyKeys(partRefunded, refunded);
        assertThat(statuses(body(at(bursar, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&received=1&item=" + enc("SCHOOL FEES"))))).containsOnlyKeys(partRefunded);
        // an office outside the readers is refused
        assertThat(at(ItSupport.token("lecturer"), "/api/v1/finance/enquiry/payments?session=" + enc(SESSION)).getStatusCode().value()).isEqualTo(403);
        // V815: the Super Administrator is no reader of the payments (the bypass is closed), nor is ICT
        assertThat(at(ItSupport.token("super"), "/api/v1/finance/enquiry/payments?session=" + enc(SESSION)).getStatusCode().value()).isEqualTo(403);
        assertThat(at(ItSupport.token("ict"), "/api/v1/finance/enquiry/summary?session=" + enc(SESSION)).getStatusCode().value()).isEqualTo(403);

        // ── the figures: money received (refunds shown apart, the reversal never received), the College's alone ──
        Map<String, Object> cards = (Map<String, Object>) body(at(controller, "/api/v1/finance/enquiry/summary?session=" + enc(SESSION) + "&name=" + cName)).get("cards");
        assertThat(((Number) cards.get("received")).doubleValue()).isEqualTo(75000.0);
        assertThat(((Number) cards.get("refunded")).doubleValue()).isEqualTo(25000.0);
        assertThat(((Number) cards.get("net")).doubleValue()).isEqualTo(50000.0);
        assertThat(((Number) cards.get("reversed")).doubleValue()).isEqualTo(9000.0);
        assertThat(((Number) cards.get("pending")).longValue()).isEqualTo(1);
        assertThat(((Number) cards.get("expired")).longValue()).isEqualTo(1);
        assertThat(((Number) cards.get("students_paid")).longValue()).isEqualTo(1);
        Map<String, Object> theirCards = (Map<String, Object>) body(at(controller, "/api/v1/finance/enquiry/summary?session=" + enc(SESSION) + "&name=" + oName)).get("cards");
        assertThat(((Number) theirCards.get("received")).doubleValue()).isEqualTo(0.0);
        Map<String, Object> bursarCards = (Map<String, Object>) body(at(bursar, "/api/v1/finance/enquiry/summary?session=" + enc(SESSION) + "&name=" + oName)).get("cards");
        assertThat(((Number) bursarCards.get("received")).doubleValue()).isEqualTo(60000.0);

        // ── the outstanding enquiry: part paid with a reference open (pending), the College's alone ──
        Map<String, Object> owed = body(at(controller, "/api/v1/finance/enquiry/outstanding?category=SCHOOL_FEES&session=" + enc(SESSION) + "&q=" + cName));
        List<Map<String, Object>> owedRows = (List<Map<String, Object>>) owed.get("rows");
        assertThat(owedRows).hasSize(1);
        assertThat(owedRows.getFirst().get("status")).isEqualTo("PART_PAID");
        assertThat(owedRows.getFirst().get("pending")).isEqualTo(true);
        assertThat(((Number) owedRows.getFirst().get("expected")).doubleValue()).isEqualTo(100000.0);
        assertThat(((Number) owedRows.getFirst().get("paid")).doubleValue()).isEqualTo(70000.0);
        assertThat((List<?>) body(at(controller, "/api/v1/finance/enquiry/outstanding?category=SCHOOL_FEES&session=" + enc(SESSION) + "&q=" + oName)).get("rows")).isEmpty();
        assertThat((List<?>) body(at(bursar, "/api/v1/finance/enquiry/outstanding?category=SCHOOL_FEES&session=" + enc(SESSION) + "&q=" + oName)).get("rows")).hasSize(1);
        ResponseEntity<Map> noObligation = at(controller, "/api/v1/finance/enquiry/outstanding?category=TRANSCRIPT&session=" + enc(SESSION));
        assertThat(noObligation.getStatusCode().value()).isEqualTo(422);
        assertThat(String.valueOf(noObligation.getBody())).contains("ENQUIRY_NO_OBLIGATION");

        // ── a payment's detail: the College's opens with its refund; another faculty's student, applicant and a JUPEB candidate's are refused ──
        Map<String, Object> detail = body(it.callWith(controller, HttpMethod.GET, "/api/v1/finance/enquiry/payments/" + partRefunded, null, Map.of("X-Forwarded-For", "203.0.113.81")));
        assertThat(detail.get("status")).isEqualTo("PART_REFUNDED");
        assertThat((List<?>) detail.get("refunds")).hasSize(1);
        assertThat(at(controller, "/api/v1/finance/enquiry/payments/" + otherRef).getStatusCode().value()).isEqualTo(403);
        assertThat(at(bursar, "/api/v1/finance/enquiry/payments/" + otherRef).getStatusCode().value()).isEqualTo(200);
        String applicantRef = "ITENQ-APP-" + n;
        String jupebRef = "ITENQ-JPB-" + n;
        it.db(() -> {
            UUID cand = UUID.randomUUID();
            UUID acct = UUID.randomUUID();
            UUID app = UUID.randomUUID();
            String jamb = "2181" + String.format("%07d", n);
            jdbc.sql("""
                    INSERT INTO admissions.candidate (id, session, jamb_reg_no, surname, other_names, programme, entry_mode, entry_level, offer_state, sex)
                    VALUES (:c, :s, :j, 'ZZENQAPP', 'Applicant', 'B.Sc. COMPUTER SCIENCE', 'UTME', 100, 'PROPOSED', 'F')
                    """).param("c", cand).param("s", SESSION).param("j", jamb).update();
            jdbc.sql("""
                    INSERT INTO admissions.applicant_account (id, session, candidate_id, jamb_key, email, phone, password_hash)
                    VALUES (:a, :s, :c, :j, :e, '08031810000', 'SET_ON_FIRST_LOGIN')
                    """).param("a", acct).param("s", SESSION).param("c", cand).param("j", jamb).param("e", "zz.enq" + n + "@example.com").update();
            jdbc.sql("INSERT INTO admissions.application (id, account_id, candidate_id, session, application_no) VALUES (:id, :a, :c, :s, :no)")
                    .param("id", app).param("a", acct).param("c", cand).param("s", SESSION).param("no", "APP/81/" + String.format("%06d", n)).update();
            jdbc.sql("""
                    INSERT INTO admissions.fee_reference (id, application_id, kind, reference, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no)
                    VALUES (gen_random_uuid(), :a, 'APPLICATION', :r, 2000, now() + interval '1 day', now(), gen_random_uuid(), 'BANK', :rc)
                    """).param("a", app).param("r", applicantRef).param("rc", "RC-" + applicantRef).update();
            UUID jacc = jdbc.sql("INSERT INTO jupeb.account (email, password_hash) VALUES (:e, '$2a$12$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuvwxyz12345') RETURNING id")
                    .param("e", "zz.enqj" + n + "@example.com").query(UUID.class).single();
            UUID ja = jdbc.sql("""
                    INSERT INTO jupeb.application (account_id, session, application_no, surname, first_name, email, state)
                    VALUES (:acc, :s, :no, 'ZZENQJUPEB', 'Candidate', :e, 'SUBMITTED') RETURNING id
                    """).param("acc", jacc).param("s", SESSION).param("no", "JUPEB/APP/IT" + n).param("e", "zz.enqj" + n + "@example.com").query(UUID.class).single();
            jdbc.sql("INSERT INTO jupeb.fee_reference (application_id, kind, reference, amount, session, expires_at) VALUES (:a, 'APPLICATION', :r, 15000, :s, now() + interval '1 day')")
                    .param("a", ja).param("r", jupebRef).param("s", SESSION).update();
            return null;
        });
        assertThat(at(controller, "/api/v1/finance/enquiry/payments/" + applicantRef).getStatusCode().value()).isEqualTo(403);
        assertThat(at(controller, "/api/v1/finance/enquiry/payments/" + jupebRef).getStatusCode().value()).isEqualTo(403);
        assertThat(at(bursar, "/api/v1/finance/enquiry/payments/" + applicantRef).getStatusCode().value()).isEqualTo(200);
        assertThat(at(controller, "/api/v1/finance/enquiry/payments/NO-SUCH-REFERENCE-" + n).getStatusCode().value()).isEqualTo(404);

        // ── the MBBS cohort: its member's payments, not another College student's ──
        UUID batch = it.db(() -> jdbc.sql("""
                INSERT INTO college.batch (code, name, programme_code, entry_session, admission_year, level, created_by, created_office)
                VALUES (:c, :nm, 'C00061', :s, 2090, 300, gen_random_uuid(), 'academic') RETURNING id
                """).param("c", "ZZENQ" + n).param("nm", "Payment enquiry cohort " + n).param("s", SESSION).query(UUID.class).single());
        it.db(() -> jdbc.sql("INSERT INTO college.batch_member (student_id, batch_id, joined_by, joined_office) VALUES (:s, :b, gen_random_uuid(), 'academic')")
                .param("s", college).param("b", batch).update());
        Map<String, String> inCohort = statuses(body(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&cohort=" + batch + "&limit=200")));
        assertThat(inCohort).containsKeys(partRefunded, pending, expired, refunded, reversed).doesNotContainKey(secondRef).doesNotContainKey(otherRef);
        assertThat(statuses(body(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + dName)))).containsKey(secondRef);

        // ── a later page continues the person's own recorded first page (V813): without its query id, or with another's, refused ──
        Map<String, Object> page1 = body(at(controller, "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&limit=2"));
        String later = "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&limit=2&asOf=" + enc(String.valueOf(page1.get("asOf")))
                + "&after=" + enc(String.valueOf(page1.get("next")));
        assertThat(String.valueOf(at(controller, later).getBody())).contains("ENQUIRY_PAGE");
        assertThat(String.valueOf(at(bursar, later + "&queryId=" + page1.get("queryId")).getBody())).contains("ENQUIRY_PAGE");
        assertThat(((List<?>) body(at(controller, later + "&queryId=" + page1.get("queryId"))).get("rows"))).hasSize(2);

        // ── an export: its pages read exactly the rows the first page counted, recorded once with the address ──
        String q = "/api/v1/finance/enquiry/payments?session=" + enc(SESSION) + "&name=" + cName + "&limit=2";
        Map<String, Object> first = body(it.callWith(controller, HttpMethod.GET, q.replace(enc(SESSION), SESSION) + "&export=XLSX", null, Map.of("X-Forwarded-For", "203.0.113.82")));
        long match = ((Number) first.get("matchCount")).longValue();
        String exportId = String.valueOf(first.get("exportId"));
        String asOf = String.valueOf(first.get("asOf"));
        List<Object> exported = new ArrayList<>(((List<Map<String, Object>>) first.get("rows")).stream().map(r -> r.get("reference")).toList());
        Object next = first.get("next");
        int pages = 1;
        while (next != null && pages < 20) {
            Map<String, Object> page = body(at(controller, q + "&exportId=" + exportId + "&asOf=" + enc(asOf) + "&after=" + enc(String.valueOf(next))));
            exported.addAll(((List<Map<String, Object>>) page.get("rows")).stream().map(r -> r.get("reference")).toList());
            next = page.get("next");
            pages++;
        }
        assertThat(match).isEqualTo(5);
        assertThat(exported).hasSize((int) match).doesNotHaveDuplicates();
        assertThat(pages).isEqualTo(3);
        Map<String, Object> logged = jdbc.sql("SELECT count(*) AS n, max(row_count) AS rows, max(ip) AS ip, max(format) AS format FROM finance.enquiry_access WHERE export_id = CAST(:e AS uuid)")
                .param("e", exportId).query().singleRow();
        assertThat(((Number) logged.get("n")).longValue()).isEqualTo(1);
        assertThat(((Number) logged.get("rows")).longValue()).isEqualTo(match);
        assertThat(logged.get("ip")).isEqualTo("203.0.113.82");
        assertThat(logged.get("format")).isEqualTo("XLSX");
        // an export's later page with an export id that is not the reader's own is refused
        assertThat(at(bursar, q + "&exportId=" + exportId + "&asOf=" + enc(asOf) + "&after=" + enc(String.valueOf(first.get("next")))).getStatusCode().value()).isEqualTo(422);

        // ── the access log: one QUERY for the first page of a query (none for its later pages or an export's), one DETAIL a detail, with the address ──
        long queries = jdbc.sql("SELECT count(*) FROM finance.enquiry_access WHERE kind = 'QUERY' AND person_id = :p AND filters ->> 'name' = :n AND (filters ->> 'limit') IS NULL")
                .param("p", controllerId).param("n", cName).query(Long.class).single();
        assertThat(queries).isEqualTo(2);   // the first query and the paging check's first page; never a later page
        Map<String, Object> det = jdbc.sql("SELECT count(*) AS n, max(ip) AS ip, max(office) AS office FROM finance.enquiry_access WHERE kind = 'DETAIL' AND person_id = :p AND reference = :r")
                .param("p", controllerId).param("r", partRefunded).query().singleRow();
        assertThat(((Number) det.get("n")).longValue()).isEqualTo(1);
        assertThat(det.get("ip")).isEqualTo("203.0.113.81");
        assertThat(det.get("office")).isEqualTo("financecontroller");
        long refusedDetails = jdbc.sql("SELECT count(*) FROM finance.enquiry_access WHERE kind = 'DETAIL' AND person_id = :p AND reference IN (:a, :b, :c)")
                .param("p", controllerId).param("a", otherRef).param("b", applicantRef).param("c", jupebRef).query(Long.class).single();
        assertThat(refusedDetails).isZero();
        // Internal Audit reads the log; the Controller does not
        Map<String, Object> audit = body(at(auditor, "/api/v1/audit/enquiry-access?q=" + partRefunded));
        assertThat(((Number) audit.get("total")).longValue()).isGreaterThanOrEqualTo(1);
        assertThat(at(controller, "/api/v1/audit/enquiry-access").getStatusCode().value()).isEqualTo(403);
        // Super Administrator reads the log without the payment references: a row carries none, and a reference finds nothing for Super
        Map<String, Object> bySuper = body(at(ItSupport.token("super"), "/api/v1/audit/enquiry-access?q=" + partRefunded));
        assertThat((List<?>) bySuper.get("rows")).isEmpty();
        assertThat(((List<Map<String, Object>>) body(at(ItSupport.token("super"), "/api/v1/audit/enquiry-access")).get("rows"))).allSatisfy(r -> assertThat(r.get("reference")).isNull());
    }

    /**
     * V815: the enquiry reads in the acting office only (a token that carries a finance office and ICT, acting as ICT, reads nothing),
     * the Super Administrator reads none of it, a Faculty Financial Controller reads its faculty's payments alone, and the access log is
     * the auditors' — the Super Administrator reads it without the search terms of the people searched for.
     */
    @Test
    void theEnquiryReadsInTheActingOfficeAloneAndSuperReadsNoneOfItAndTheFacultyFinanceControllerReadsItsFacultyAlone() {
        IncomeHttp http = new IncomeHttp(port);
        int n = it.freeDraw(1000, 10000, k -> List.of("MOAUM/ADM/82/10" + k, "MOAUM/MED/82/1" + k, "ZZENQP" + k, "MOAUM/ADM/82/20" + k, "MOAUM/MTC/82/2" + k, "ZZENQQ" + k));
        String cName = "ZZENQP" + n;
        String oName = "ZZENQQ" + n;
        UUID college = it.student(cName, "C00061", "MOAUM/ADM/82/10" + n, "MOAUM/MED/82/1" + n, 300);
        UUID other = it.student(oName, "C00023", "MOAUM/ADM/82/20" + n, "MOAUM/MTC/82/2" + n, 300);
        String collegeRef = confirmed(college, 8000, "Other payment (integration test) " + n);
        String otherRef = confirmed(other, 6000, "Other payment (integration test) " + n);
        String otherFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = 'C00023'").query(String.class).single();
        String collegeFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = 'C00061'").query(String.class).single();
        String list = "/api/v1/finance/enquiry/payments?session=" + enc(SESSION);

        // the Super Administrator, ICT and the administrator read none of the enquiry
        for (String office : List.of("super", "ict", "admin")) {
            String t = ItSupport.token(office);
            for (String url : List.of(list, "/api/v1/finance/enquiry/summary?session=" + enc(SESSION), "/api/v1/finance/enquiry/options",
                    "/api/v1/finance/enquiry/outstanding?category=SCHOOL_FEES", "/api/v1/finance/enquiry/payments/" + collegeRef)) {
                assertThat(at(t, url).getStatusCode().value()).as(office + " " + url).isEqualTo(403);
            }
        }

        // a token that carries a finance office and ICT, acting as ICT, reads nothing; acting as the finance office, the College's alone
        String both = TestTokens.token(UUID.randomUUID(), List.of("financecontroller", "ict"));
        assertThat(http.getAs(both, "ict", list).getStatusCode().value()).isEqualTo(403);
        assertThat(http.getAs(both, "ict", "/api/v1/finance/enquiry/payments/" + collegeRef).getStatusCode().value()).isEqualTo(403);
        assertThat(http.getAs(both, "ict", "/api/v1/finance/enquiry/options").getStatusCode().value()).isEqualTo(403);
        assertThat(http.getAs(both, "financecontroller", list + "&name=" + oName).getStatusCode().value()).isEqualTo(200);
        assertThat((List<?>) body(http.getAs(both, "financecontroller", list + "&name=" + oName)).get("rows")).isEmpty();
        assertThat(statuses(body(http.getAs(both, "financecontroller", list + "&name=" + cName)))).containsKey(collegeRef);

        // the Faculty Financial Controller of the other faculty: its payments, its detail, its words — and nothing of the College's
        UUID person = it.person(it.freeNumber("ZZ-ENQ-FF-", 6), "ZZENQFF");
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.office_assignment (id, person_id, office_code, scope_kind, scope_id, instrument, granted_by, valid_from)
                VALUES (gen_random_uuid(), :p, 'facultyfinance', 'faculty', :f, 'integration test', :p, current_date)
                """).param("p", person).param("f", otherFaculty).update());
        String ff = TestTokens.token(person, List.of("facultyfinance"));
        assertThat(statuses(body(at(ff, list + "&name=" + oName)))).containsKey(otherRef);
        assertThat((List<?>) body(at(ff, list + "&name=" + cName)).get("rows")).isEmpty();
        ResponseEntity<Map> wrongFaculty = at(ff, list + "&faculty=" + collegeFaculty);
        assertThat(wrongFaculty.getStatusCode().value()).isEqualTo(422);
        assertThat(String.valueOf(wrongFaculty.getBody())).contains("SCOPE_FACULTY");
        assertThat(at(ff, "/api/v1/finance/enquiry/payments/" + otherRef).getStatusCode().value()).isEqualTo(200);
        assertThat(at(ff, "/api/v1/finance/enquiry/payments/" + collegeRef).getStatusCode().value()).isEqualTo(403);
        Map<String, Object> scope = (Map<String, Object>) body(at(ff, "/api/v1/finance/enquiry/options")).get("scope");
        assertThat(scope.get("kind")).isEqualTo("FACULTY");
        assertThat(scope.get("label")).isEqualTo(jdbc.sql("SELECT name FROM ref.faculty WHERE code = :c").param("c", otherFaculty).query(String.class).single());
        // the keys the income report opens its lines with: the line's own rows, as the report counted them
        String item = ("Other payment (integration test) " + n).toUpperCase();
        Map<String, Object> line = body(at(bursar, list + "&name=" + oName + "&received=1&item=" + enc(item)));
        assertThat(((Number) line.get("matchCount")).longValue()).isEqualTo(1);
        assertThat(((Number) line.get("matchTotal")).doubleValue()).isEqualTo(6000.0);
        assertThat(((Number) body(at(bursar, list + "&name=" + oName + "&received=1&item=" + enc("NO SUCH LINE " + n))).get("matchCount")).longValue()).isZero();

        // the access log: a search by name is recorded with the name; the Super Administrator reads the log without the search terms,
        // Internal Audit with them, and a token that carries super acting as another office reads none of it
        String ip = "203.0.113." + (100 + n % 100);
        assertThat(it.callWith(bursar, HttpMethod.GET, "/api/v1/finance/enquiry/payments?session=" + SESSION + "&name=" + cName, null, Map.of("X-Forwarded-For", ip))
                .getStatusCode().value()).isEqualTo(200);
        Map<String, Object> asAudit = body(at(auditor, "/api/v1/audit/enquiry-access?q=" + ip));
        assertThat((List<String>) asAudit.get("kinds")).contains("INCOME_REPORT");
        assertThat(((List<Map<String, Object>>) asAudit.get("rows")).stream().map(r -> String.valueOf(r.get("filters")))).anyMatch(f -> f.contains(cName));
        Map<String, Object> asSuper = body(at(ItSupport.token("super"), "/api/v1/audit/enquiry-access?q=" + ip));
        assertThat(((List<Map<String, Object>>) asSuper.get("rows"))).isNotEmpty();
        assertThat(((List<Map<String, Object>>) asSuper.get("rows")).stream().map(r -> String.valueOf(r.get("filters")))).noneMatch(f -> f.contains(cName));
        for (String carried : List.of("super", "audit")) {
            String lecturer = TestTokens.token(UUID.randomUUID(), List.of(carried, "lecturer"));
            assertThat(http.getAs(lecturer, "lecturer", "/api/v1/audit/enquiry-access").getStatusCode().value()).as(carried + " acting lecturer").isEqualTo(403);
        }
    }
}
