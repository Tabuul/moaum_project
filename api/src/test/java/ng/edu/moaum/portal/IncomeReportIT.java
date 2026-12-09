package ng.edu.moaum.portal;

import static ng.edu.moaum.portal.IncomeHttp.ENQUIRY;
import static ng.edu.moaum.portal.IncomeHttp.INCOME;
import static ng.edu.moaum.portal.IncomeHttp.bd;
import static ng.edu.moaum.portal.IncomeHttp.enc;
import static ng.edu.moaum.portal.IncomeHttp.map;
import static ng.edu.moaum.portal.IncomeHttp.ok;
import static ng.edu.moaum.portal.IncomeHttp.query;
import static ng.edu.moaum.portal.IncomeHttp.refused;
import static ng.edu.moaum.portal.IncomeHttp.rows;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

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
 * V815: the University-wide income per line item report. Over a ledger of invented payments dated in a year of the last century
 * that nothing else on the database touches (IncomeFixture), every figure is stated to the kobo: the Bursar's report counts the
 * money received (a pending, expired, reversed, carried or wallet-settled payment never; the old portal's wallet cover taken out),
 * lists each item once however many descriptions it joins, shows refunds, refunds naming no payment, reversals and the funders'
 * credits apart, reconciles to the V811 enquiry's own cards, and opens each item's rows exactly. The report is read by the Bursar,
 * the College Finance Controller (the College alone), a Faculty Financial Controller (the faculty alone), a Students Account Officer
 * (the categories assigned) and Internal Audit; nobody else, whatever the token carries, whatever office is acting, whatever
 * parameters are forged. The Lagos day, the periods, the comparison, the consolidated report and the access log are proved as the
 * spec's section 4.2 lists them. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class IncomeReportIT {

    static final Pattern PAY_POINT = Pattern.compile("(^|[^A-Za-z0-9])S\\d{3}([^A-Za-z0-9]|$)");

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;

    ItSupport it;
    IncomeHttp http;
    final String bursar = ItSupport.token("bursar");
    final UUID controllerId = UUID.randomUUID();
    final String controller = TestTokens.token(controllerId, List.of("financecontroller"));
    final List<IncomeFixture> fixtures = new ArrayList<>();
    final List<Runnable> undo = new ArrayList<>();

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        http = new IncomeHttp(port);
    }

    @AfterEach
    void dropTheRows() {
        for (IncomeFixture f : fixtures) f.drop();
        fixtures.clear();
        for (Runnable r : undo) {
            try {
                r.run();
            } catch (RuntimeException ignored) {
                // a leftover of a name no other test reads
            }
        }
        undo.clear();
    }

    private IncomeFixture fixture() {
        IncomeFixture f = new IncomeFixture(it, jdbc);
        fixtures.add(f);
        return f;
    }

    private IncomeFixture main() {
        IncomeFixture f = fixture();
        f.buildMain();
        return f;
    }

    /** a report or consolidated address over the fixture's window (5 to 14 July) with the extra filters given */
    private String win(IncomeFixture f, String path, String... extra) {
        String more = query(extra);
        return INCOME + "/" + path + "?period=custom&from=" + f.from + "&to=" + f.to + (more.isEmpty() ? "" : "&" + more);
    }

    private static Map<String, Map<String, Object>> byItem(Map<String, Object> report) {
        Map<String, Map<String, Object>> out = new LinkedHashMap<>();
        for (Map<String, Object> i : rows(report.get("items"))) out.put(String.valueOf(i.get("item")), i);
        return out;
    }

    private static void line(Map<String, Map<String, Object>> items, String item, int count, String amount, String refunds) {
        assertThat(items).as("the line " + item).containsKey(item);
        Map<String, Object> l = items.get(item);
        assertThat(((Number) l.get("count")).intValue()).as(item + " count").isEqualTo(count);
        assertThat(bd(l.get("amount"))).as(item + " amount").isEqualByComparingTo(amount);
        assertThat(bd(l.get("refunds"))).as(item + " refunds").isEqualByComparingTo(refunds);
    }

    private static void money(Object actual, String expected, String what) {
        assertThat(bd(actual)).as(what).isEqualByComparingTo(expected);
    }

    private void noPayPointCode(Object json) {
        assertThat(PAY_POINT.matcher(String.valueOf(json)).find()).as("a Pay Point code in " + json).isFalse();
    }

    private long uses(UUID person) {
        return jdbc.sql("SELECT count(*) FROM finance.enquiry_access WHERE person_id = :p").param("p", person).query(Long.class).single();
    }

    /** a person who holds an office over the scope, with a token for it */
    private UUID granted(String office, String scopeKind, String scopeId) {
        UUID p = it.person(it.freeNumber("ZZ-INC-" + office.toUpperCase() + "-", 6), "ZZINC" + office.toUpperCase());
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.office_assignment (id, person_id, office_code, scope_kind, scope_id, instrument, granted_by, valid_from)
                VALUES (gen_random_uuid(), :p, :o, :k, :s, 'integration test', :p, current_date)
                """).param("p", p).param("o", office).param("k", scopeKind).param("s", scopeId, java.sql.Types.VARCHAR).update());
        return p;
    }

    // ───────────────────────────── the Bursar's report: counts, amounts, reconciliation ─────────────────────────────

    @Test
    void theBursarsReportCountsTheMoneyReceivedAloneAndEveryFigureReconciles() {
        IncomeFixture f = main();
        Map<String, Object> r = ok(http.get(bursar, win(f, "report")));

        assertThat(r.get("title")).isEqualTo("INCOME PER LINE ITEMS FROM " + f.from + " TO " + f.to);
        Map<String, Object> period = map(r.get("period"));
        assertThat(period.get("key")).isEqualTo("custom");
        assertThat(period.get("from")).isEqualTo(f.from);
        assertThat(period.get("to")).isEqualTo(f.to);
        assertThat(period.get("partial")).isEqualTo(false);
        assertThat(map(r.get("scope")).get("kind")).isEqualTo("UNIVERSITY");
        assertThat(r.get("office")).isEqualTo("bursar");
        assertThat(r.get("accessId")).isNotNull();
        assertThat(r.get("comparison")).isNull();
        assertThat(r.get("series")).isNotNull();

        // the table: one line per item, in alphabetical order, SN 1..N; the acceptance letter of the portal and of the old portal are ONE line
        List<Map<String, Object>> items = rows(r.get("items"));
        List<String> names = items.stream().map(i -> String.valueOf(i.get("item"))).toList();
        assertThat(names).containsExactlyInAnyOrder("ACCEPTANCE LETTER", "E-WALLET TOP-UP", f.otherItem(), "SCHOOL FEES");
        assertThat(names).isSorted();
        for (int i = 0; i < items.size(); i++) assertThat(((Number) items.get(i).get("sn")).intValue()).isEqualTo(i + 1);
        Map<String, Map<String, Object>> by = byItem(r);
        line(by, "ACCEPTANCE LETTER", 2, "6500", "0");
        line(by, "E-WALLET TOP-UP", 1, "10000", "0");
        line(by, f.otherItem(), 2, "8000", "5000");
        line(by, "SCHOOL FEES", 3, "135000", "20000");           // 70,000 + 5,000 (the part of the 15,000 the wallet did not cover) + 60,000
        assertThat((List<String>) by.get("ACCEPTANCE LETTER").get("categories")).contains("ACCEPTANCE");
        assertThat(by.get("SCHOOL FEES").get("reversalCount")).isEqualTo(0);

        // the total is the sum of the displayed lines, and the cards are the enquiry's own
        assertThat(((Number) map(r.get("total")).get("count")).intValue()).isEqualTo(8);
        money(map(r.get("total")).get("amount"), "159500", "total amount");
        Map<String, Object> cards = map(r.get("cards"));
        assertThat(((Number) cards.get("transactions")).intValue()).isEqualTo(8);
        money(cards.get("gross"), "159500", "gross");
        money(cards.get("refunds"), "25000", "refunds");
        money(cards.get("unsourcedRefunds"), "3000", "refunds naming no payment");
        money(cards.get("reversals"), "9000", "reversals");
        money(cards.get("net"), "131500", "net = gross - refunds - refunds naming no payment");
        assertThat(((Number) cards.get("categories")).intValue()).isEqualTo(4);
        assertThat(((Number) cards.get("studentsPaid")).intValue()).isEqualTo(3);
        assertThat(((Number) cards.get("applicantsPaid")).intValue()).isEqualTo(1);

        // apart: the wallet (NELFUND's 6,000 and the 10,000 the old portal's top-up covered), what was carried, the funders' credit, the
        // payer with no faculty, the item that has only a reversal
        Map<String, Object> apart = map(r.get("apart"));
        assertThat(((Number) map(apart.get("wallet")).get("count")).intValue()).isEqualTo(2);
        money(map(apart.get("wallet")).get("amount"), "16000", "wallet");
        assertThat(((Number) map(apart.get("carried")).get("count")).intValue()).isEqualTo(1);
        money(map(apart.get("carried")).get("amount"), "2000", "carried");
        money(map(apart.get("funders")).get("amount"), "7000", "credited by funders");
        assertThat(((Number) map(apart.get("unattributed")).get("count")).intValue()).isEqualTo(1);
        money(map(apart.get("unattributed")).get("amount"), "2500", "unattributed");
        List<Map<String, Object>> other = rows(apart.get("otherLines"));
        assertThat(other).hasSize(1);
        assertThat(other.get(0).get("item")).isEqualTo(f.reversedItem());
        assertThat(((Number) other.get(0).get("reversalCount")).intValue()).isEqualTo(1);
        money(other.get(0).get("reversals"), "9000", "the reversed item");

        // the server reconciles itself, and the series add up to the gross
        assertThat(map(r.get("reconciliation")).get("ok")).isEqualTo(true);
        assertThat((List<?>) map(r.get("reconciliation")).get("problems")).isEmpty();
        Map<String, Object> series = map(r.get("series"));
        for (String dim : List.of("month", "quarter", "faculty", "department", "programme", "session")) {
            java.math.BigDecimal sum = rows(series.get(dim)).stream().map(p -> bd(p.get("amount"))).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
            assertThat(sum).as("the " + dim + " series").isEqualByComparingTo("159500");
        }
        assertThat(rows(series.get("month"))).hasSize(1);
        assertThat(rows(series.get("month")).get(0).get("key")).isEqualTo(f.year + "-07");
        assertThat(rows(series.get("quarter")).get(0).get("key")).isEqualTo(f.year + "-Q3");
        Map<String, Object> noFaculty = rows(series.get("faculty")).stream().filter(p -> "".equals(String.valueOf(p.get("key")))).findFirst().orElseThrow();
        money(noFaculty.get("amount"), "2500", "the payer with no faculty");
        assertThat(String.valueOf(noFaculty.get("label"))).contains("Not attributed");

        // the notes say what the report is, and no figure is invented
        String notes = String.join(" ", (List<String>) r.get("notes"));
        assertThat(notes).contains("holds no failed, abandoned or chargeback records").contains("Refunds that name no payment").contains("Credits by funders")
                .contains("E-Wallet").contains("Figures are as of");

        // no Pay Point code, no raw old-portal text field, anywhere in the answer
        noPayPointCode(r);
        assertThat(r).doesNotContainKey("labels");
        for (Map<String, Object> i : items) assertThat(i).doesNotContainKey("labels");

        // one total: the report's gross is the enquiry's "Total received", its net the enquiry's net, its reversals the enquiry's
        Map<String, Object> enquiry = map(ok(http.get(bursar, ENQUIRY + "/summary?" + query("from", f.from, "to", f.to))).get("cards"));
        money(enquiry.get("received"), "159500", "the enquiry's received");
        money(enquiry.get("net"), String.valueOf(bd(cards.get("net"))), "the enquiry's net");
        money(enquiry.get("reversed"), "9000", "the enquiry's reversals");
    }

    @Test
    void aDuplicateCallbackAPendingReferenceAndAnExpiredOneChangeNoCount() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        String school = "School fees " + f.session;
        String paid = f.pay(f.sC, school, 40000, f.at("07-06", "10:00:00"));
        String log = f.settledEvent(paid, 40000, false);
        Map<String, Object> once = ok(http.get(bursar, win(f, "report")));
        f.duplicateCallbacks(paid, 40000, log, 3);
        f.unpaid(f.sC, school, 12345, f.at("07-06", "11:00:00"), false);
        f.unpaid(f.sC, "Transcript fee (integration test)", 4000, f.at("07-06", "12:00:00"), true);
        Map<String, Object> again = ok(http.get(bursar, win(f, "report")));
        assertThat(rows(again.get("items"))).isEqualTo(rows(once.get("items")));
        line(byItem(again), "SCHOOL FEES", 1, "40000", "0");
        assertThat(((Number) map(again.get("total")).get("count")).intValue()).isEqualTo(1);
        // a reference that only looked paid is nothing the report reads: pending and expired are not collections
        assertThat(String.join(" ", (List<String>) again.get("notes"))).contains("Pending, expired and superseded payment references are not collections");
    }

    @Test
    void aStudentWhoPaysThreeTimesCountsThreeAndALargerRefundThanThePaymentIsCapped() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        String school = "School fees " + f.session;
        String first = f.pay(f.sC, school, 1000, f.at("07-06", "09:00:00"));
        f.pay(f.sC, school, 2000, f.at("07-07", "09:00:00"));
        f.pay(f.sC, school, 4000, f.at("07-08", "09:00:00"));
        boolean capped;
        try {
            f.refundPaid(f.sC, first, 1500);              // more than the 1,000 it was
            capped = true;
        } catch (RuntimeException refusedByTheLedger) {
            capped = false;                                // a ledger that refuses a refund beyond the payment leaves nothing to cap
        }
        Map<String, Object> r = ok(http.get(bursar, win(f, "report")));
        line(byItem(r), "SCHOOL FEES", 3, "7000", capped ? "1000" : "0");
        money(map(r.get("cards")).get("refunds"), capped ? "1000" : "0", "a refund is never more than the payment");
        assertThat(((Number) map(r.get("cards")).get("studentsPaid")).intValue()).isEqualTo(1);
    }

    @Test
    void aReversalTheBursaryDecidesDoesNotStandStaysReversedAndOneItDecidesStandsIsMoneyReceived() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        String stood = f.pay(f.sC, "Other payment stood (integration test) " + f.n, 7000, f.at("07-06", "10:00:00"));
        String denied = f.pay(f.sC, "Other payment denied (integration test) " + f.n, 3000, f.at("07-07", "10:00:00"));
        String logStood = f.settledEvent(stood, 7000, true);
        String logDenied = f.settledEvent(denied, 3000, true);
        UUID eventStood = f.reversedEvent(stood, logStood, 7000);
        UUID eventDenied = f.reversedEvent(denied, logDenied, 3000);

        Map<String, Object> before = ok(http.get(bursar, win(f, "report")));
        assertThat(rows(before.get("items"))).isEmpty();
        money(map(before.get("cards")).get("reversals"), "10000", "both reversed until the Bursary decides");

        refusedOrOk(http.post(bursar, "/api/v1/payments/events/" + eventStood + "/resolve",
                Map.of("resolution", "Confirmed with Interswitch: the payment stands", "paymentStands", true)));
        refusedOrOk(http.post(bursar, "/api/v1/payments/events/" + eventDenied + "/resolve",
                Map.of("resolution", "Confirmed with Interswitch: the reversal stands", "paymentStands", false)));

        Map<String, Object> after = ok(http.get(bursar, win(f, "report")));
        line(byItem(after), ("Other payment stood (integration test) " + f.n).toUpperCase(), 1, "7000", "0");
        assertThat(rows(after.get("items"))).hasSize(1);
        money(map(after.get("cards")).get("gross"), "7000", "the payment that stands is money received");
        money(map(after.get("cards")).get("reversals"), "3000", "the reversal that stands stays beside the gross, never taken from it");
    }

    private static void refusedOrOk(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
    }

    @Test
    void aCategoryTheBursarStatesAppearsWithNoDeployAndItsReportNameIsTheBursarsToSet() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        String code = "INC_" + f.n;
        ResponseEntity<Map> stated = it.call(bursar, HttpMethod.PUT, "/api/v1/analytics/finance/categories/" + code,
                Map.of("label", "Income test levy " + f.n, "pattern", "^income test levy " + f.n, "ord", 66, "revenue", true, "active", true));
        assertThat(stated.getStatusCode().value()).as(String.valueOf(stated.getBody())).isEqualTo(200);
        undo.add(() -> it.call(bursar, HttpMethod.PUT, "/api/v1/analytics/finance/categories/" + code,
                Map.of("label", "Income test levy " + f.n, "pattern", "^income test levy " + f.n, "ord", 66, "revenue", true, "active", false)));
        f.pay(f.sC, "Income test levy " + f.n + " for the session", 2222, f.at("07-06", "10:00:00"));

        Map<String, Object> r = ok(http.get(bursar, win(f, "report")));
        line(byItem(r), ("Income test levy " + f.n).toUpperCase(), 1, "2222", "0");
        assertThat((List<String>) byItem(r).get(("Income test levy " + f.n).toUpperCase()).get("categories")).containsExactly(code);

        // the Bursar names the line; the report follows, and the name returned is the name the report shows
        ResponseEntity<Map> named = http.put(bursar, INCOME + "/report-labels/" + code, Map.of("reportLabel", "levy renamed " + f.n, "reason", "integration test"));
        assertThat(named.getStatusCode().value()).as(String.valueOf(named.getBody())).isEqualTo(200);
        assertThat(named.getBody().get("effective")).isEqualTo("LEVY RENAMED " + f.n);
        Map<String, Object> renamed = ok(http.get(bursar, win(f, "report")));
        line(byItem(renamed), "LEVY RENAMED " + f.n, 1, "2222", "0");
        assertThat(byItem(renamed)).doesNotContainKey(("Income test levy " + f.n).toUpperCase());
        // a name that carries a Pay Point code is refused; null puts the category's own label back
        refused(http.put(bursar, INCOME + "/report-labels/" + code, Map.of("reportLabel", "S001 LEVY", "reason", "integration test")), 422, "REPORT_LABEL_INVALID");
        Map<String, Object> clearLabel = new LinkedHashMap<>();
        clearLabel.put("reportLabel", null);
        clearLabel.put("reason", "integration test");
        ResponseEntity<Map> reset = http.put(bursar, INCOME + "/report-labels/" + code, clearLabel);
        assertThat(reset.getStatusCode().value()).as(String.valueOf(reset.getBody())).isEqualTo(200);
        assertThat(reset.getBody().get("effective")).isEqualTo(("Income test levy " + f.n).toUpperCase());
        Map<String, Object> back = ok(http.get(bursar, win(f, "report")));
        assertThat(byItem(back)).containsKey(("Income test levy " + f.n).toUpperCase());
        noPayPointCode(back);
    }

    // ───────────────────────────── the drill-down: the item's rows are exactly the line ─────────────────────────────

    @Test
    void eachItemOpensExactlyItsCountOfRowsAndItsAmountOnTheEnquiry() {
        IncomeFixture f = main();
        Map<String, Object> r = ok(http.get(bursar, win(f, "report")));
        String asOf = String.valueOf(r.get("asOf"));
        for (Map<String, Object> item : rows(r.get("items"))) {
            String name = String.valueOf(item.get("item"));
            int count = ((Number) item.get("count")).intValue();
            String base = ENQUIRY + "/payments?" + query("item", name, "received", "1", "from", f.from, "to", f.to, "limit", "2");
            Map<String, Object> first = ok(http.get(bursar, base + "&asOf=" + enc(asOf)));
            assertThat(((Number) first.get("matchCount")).intValue()).as(name + " matchCount").isEqualTo(count);
            money(first.get("matchTotal"), String.valueOf(bd(item.get("amount"))), name + " matchTotal");
            List<String> seen = new ArrayList<>();
            rows(first.get("rows")).forEach(x -> seen.add(String.valueOf(x.get("reference"))));
            Object next = first.get("next");
            int pages = 1;
            while (next != null && pages < 20) {
                Map<String, Object> page = ok(http.get(bursar, base + "&asOf=" + enc(asOf) + "&queryId=" + first.get("queryId") + "&after=" + enc(String.valueOf(next))));
                rows(page.get("rows")).forEach(x -> seen.add(String.valueOf(x.get("reference"))));
                next = page.get("next");
                pages++;
            }
            assertThat(seen).as(name + " rows").hasSize(count).doesNotHaveDuplicates();
            for (Map<String, Object> x : rows(first.get("rows"))) assertThat(String.valueOf(x.get("status"))).isIn("SUCCESSFUL", "PART_REFUNDED", "REFUNDED");
        }
        // the part-covered fee: the line holds it once, with its received part
        Map<String, Object> school = ok(http.get(bursar, ENQUIRY + "/payments?" + query("item", "SCHOOL FEES", "received", "1", "from", f.from, "to", f.to, "limit", "50")));
        assertThat(rows(school.get("rows")).stream().map(x -> String.valueOf(x.get("reference")))).contains(f.refWalletFee, f.refSchool, f.refOtherFaculty)
                .doesNotContain(f.refNelfund, f.refCarried, f.refPending, f.refPrevious);
        // an item the report does not know opens nothing
        assertThat(((Number) ok(http.get(bursar, ENQUIRY + "/payments?" + query("item", "NO SUCH ITEM " + f.n, "received", "1", "from", f.from, "to", f.to))).get("matchCount")).intValue()).isZero();
        // an item's own cards carry neither the refunds that name no payment nor the funders' credits: they belong to no item
        Map<String, Object> itemCards = map(ok(http.get(bursar, ENQUIRY + "/summary?" + query("item", "SCHOOL FEES", "received", "1", "from", f.from, "to", f.to))).get("cards"));
        money(itemCards.get("received"), "135000", "the line's own received");
        money(itemCards.get("net"), "115000", "the line's own net: its refunds, no refund that names no payment");
    }

    @Test
    void theDrillCarriesTheReportsAsOfSoItReadsTheLineAsTheReportDidWhileThePeriodIsOpen() {
        IncomeFixture f = fixture();
        f.sO = it.student(f.oName, f.otherProgramme, "MOAUM/ADM/81/20" + f.n, "MOAUM/MTC/81/2" + f.n, 300);
        String today = String.valueOf(ok(http.get(bursar, INCOME + "/options")).get("today"));
        String school = "School fees " + f.session;
        String opening = jdbc.sql("SELECT (now() - interval '30 seconds')::text").query(String.class).single();
        f.pay(f.sO, school, 1100, opening);
        String q = "period=today&" + query("session", f.session);
        Map<String, Object> r = ok(http.get(bursar, INCOME + "/report?" + q));
        line(byItem(r), "SCHOOL FEES", 1, "1100", "0");
        assertThat(map(r.get("period")).get("partial")).isEqualTo(true);
        String asOf = String.valueOf(r.get("asOf"));
        // one more payment lands after the report was read
        String later = jdbc.sql("SELECT now()::text").query(String.class).single();
        f.pay(f.sO, school, 900, later);
        String drill = ENQUIRY + "/payments?" + query("item", "SCHOOL FEES", "received", "1", "from", today, "to", today, "session", f.session);
        assertThat(((Number) ok(http.get(bursar, drill + "&asOf=" + enc(asOf))).get("matchCount")).intValue()).as("read at the report's instant").isEqualTo(1);
        assertThat(((Number) ok(http.get(bursar, drill)).get("matchCount")).intValue()).as("read now").isEqualTo(2);
    }

    // ───────────────────────────── the comparison ─────────────────────────────

    @Test
    void theComparisonIsWithTheSameNumberOfDaysBeforeAndEveryDifferenceAndPercentIsStated() {
        IncomeFixture f = main();
        Map<String, Object> r = ok(http.get(bursar, win(f, "report", "compare", "1")));
        Map<String, Object> cmp = map(r.get("comparison"));
        assertThat(cmp.get("available")).isEqualTo(true);
        assertThat(cmp.get("currentPartial")).isEqualTo(false);
        assertThat(map(cmp.get("previous")).get("from")).isEqualTo(f.year + "-06-25");
        assertThat(map(cmp.get("previous")).get("to")).isEqualTo(f.year + "-07-04");

        Map<String, Object> gross = map(map(cmp.get("cards")).get("gross"));
        money(gross.get("previous"), "12000", "previous gross");
        money(gross.get("current"), "159500", "current gross");
        money(gross.get("difference"), "147500", "difference");
        money(gross.get("percent"), "1229.17", "percent, two decimals, half up");
        assertThat(map(map(cmp.get("cards")).get("refunds")).get("percent")).as("a previous of nothing has no percent").isNull();

        Map<String, Map<String, Object>> items = new LinkedHashMap<>();
        for (Map<String, Object> i : rows(cmp.get("items"))) items.put(String.valueOf(i.get("item")), i);
        Map<String, Object> school = items.get("SCHOOL FEES");
        assertThat(((Number) map(school.get("previous")).get("count")).intValue()).isEqualTo(1);
        money(map(school.get("previous")).get("amount"), "12000", "previous school fees");
        assertThat(((Number) map(school.get("current")).get("count")).intValue()).isEqualTo(3);
        money(map(school.get("current")).get("amount"), "135000", "current school fees");
        assertThat(((Number) map(school.get("difference")).get("count")).intValue()).isEqualTo(2);
        money(map(school.get("difference")).get("amount"), "123000", "difference");
        money(map(school.get("percent")).get("amount"), "1025.00", "percent");
        money(map(school.get("percent")).get("count"), "200.00", "percent of the count");
        // an item that did not exist before has no percent: the screen says "new"
        assertThat(map(items.get("E-WALLET TOP-UP").get("percent")).get("amount")).isNull();
        assertThat(items).containsKeys("ACCEPTANCE LETTER", "E-WALLET TOP-UP", f.otherItem(), "SCHOOL FEES");
        money(map(map(cmp.get("total")).get("previous")).get("amount"), "12000", "previous total");
        money(map(map(cmp.get("total")).get("current")).get("amount"), "159500", "current total");
    }

    // ───────────────────────────── the consolidated report ─────────────────────────────

    @Test
    void theConsolidatedReportHasAScopeForEachFacultyAndOneForPayersWithNoneAndTheScopesAddUp() {
        IncomeFixture f = main();
        Map<String, Object> c = ok(http.get(bursar, win(f, "consolidated")));
        assertThat(c.get("scopeKind")).isEqualTo("FACULTY");
        assertThat(c.get("accessId")).isNotNull();
        List<Map<String, Object>> scopes = rows(c.get("scopes"));
        List<String> codes = scopes.stream().map(s -> String.valueOf(s.get("code"))).toList();
        assertThat(codes).contains(f.collegeFaculty, f.otherFaculty, "");
        assertThat(codes.get(codes.size() - 1)).as("the payers with no faculty come last").isEqualTo("");
        Map<String, Object> college = scopes.stream().filter(s -> f.collegeFaculty.equals(String.valueOf(s.get("code")))).findFirst().orElseThrow();
        money(map(college.get("total")).get("amount"), "97000", "the College's faculty");
        Map<String, Object> other = scopes.stream().filter(s -> f.otherFaculty.equals(String.valueOf(s.get("code")))).findFirst().orElseThrow();
        money(map(other.get("total")).get("amount"), "60000", "the other faculty");
        assertThat(((Number) map(other.get("total")).get("count")).intValue()).isEqualTo(1);
        Map<String, Object> overall = map(c.get("overall"));
        money(map(overall.get("total")).get("amount"), "159500", "overall");
        assertThat(((Number) map(overall.get("total")).get("count")).intValue()).isEqualTo(8);
        assertThat(overall.get("apart")).isNotNull();
        java.math.BigDecimal sum = scopes.stream().map(s -> bd(map(s.get("total")).get("amount"))).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        assertThat(sum).isEqualByComparingTo("159500");
        // each item of each scope adds up to the overall item
        Map<String, java.math.BigDecimal> perItem = new LinkedHashMap<>();
        for (Map<String, Object> s : scopes) {
            for (Map<String, Object> i : rows(s.get("items"))) perItem.merge(String.valueOf(i.get("item")), bd(i.get("amount")), java.math.BigDecimal::add);
        }
        for (Map<String, Object> i : rows(overall.get("items"))) assertThat(perItem.get(String.valueOf(i.get("item")))).isEqualByComparingTo(bd(i.get("amount")));
        assertThat(map(c.get("reconciliation")).get("ok")).isEqualTo(true);
        noPayPointCode(c);
        // the workbook is logged by the read itself
        assertThat(jdbc.sql("SELECT filters ->> 'action' FROM finance.enquiry_access WHERE id = CAST(:i AS uuid)").param("i", String.valueOf(c.get("accessId")))
                .query(String.class).single()).isEqualTo("EXPORT_CONSOLIDATED");

        // the College reads its departments, a Faculty Financial Controller its faculty's
        Map<String, Object> asCollege = ok(http.get(controller, win(f, "consolidated")));
        assertThat(asCollege.get("scopeKind")).isEqualTo("DEPARTMENT");
        money(map(map(asCollege.get("overall")).get("total")).get("amount"), "97000", "the College's overall");
        java.math.BigDecimal deptSum = rows(asCollege.get("scopes")).stream().map(s -> bd(map(s.get("total")).get("amount"))).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        assertThat(deptSum).isEqualByComparingTo("97000");
        assertThat(rows(asCollege.get("scopes")).stream().map(s -> String.valueOf(s.get("code")))).doesNotContain("");
        UUID ff = granted("facultyfinance", "faculty", f.otherFaculty);
        Map<String, Object> asFaculty = ok(http.get(TestTokens.token(ff, List.of("facultyfinance")), win(f, "consolidated")));
        assertThat(asFaculty.get("scopeKind")).isEqualTo("DEPARTMENT");
        java.math.BigDecimal facultySum = rows(asFaculty.get("scopes")).stream().map(s -> bd(map(s.get("total")).get("amount"))).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
        assertThat(facultySum).isEqualByComparingTo("60000");
    }
}
