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

    // ───────────────────────────── who reads what ─────────────────────────────

    @Test
    void theOptionsNameThePeriodsTheStatusesTheSessionsAndWhatTheOfficeMayConfigure() {
        Map<String, Object> o = ok(http.get(bursar, INCOME + "/options"));
        List<Map<String, Object>> periods = rows(o.get("periods"));
        assertThat(periods).hasSize(21);
        assertThat(periods.get(0).get("key")).isEqualTo("today");
        assertThat(periods.get(periods.size() - 1).get("key")).isEqualTo("custom");
        assertThat((List<String>) o.get("statuses")).containsExactly("SUCCESSFUL", "PART_REFUNDED", "REFUNDED");
        assertThat(String.valueOf(o.get("today"))).matches("\\d{4}-\\d{2}-\\d{2}");
        assertThat(String.valueOf(o.get("currentSession"))).matches("\\d{4}/\\d{4}");
        assertThat(rows(o.get("sessionDates"))).isNotEmpty();
        assertThat(rows(o.get("sessionDates")).get(0)).containsKeys("name", "startsOn", "endsOn");
        assertThat(rows(o.get("categories"))).isNotEmpty();
        assertThat(rows(o.get("categories")).get(0)).containsKey("item");
        assertThat(o.get("office")).isEqualTo("bursar");
        assertThat(map(o.get("scope")).get("kind")).isEqualTo("UNIVERSITY");
        assertThat(map(o.get("canConfigure")).get("labels")).isEqualTo(true);
        assertThat(map(o.get("canConfigure")).get("grants")).isEqualTo(true);
        Map<String, Object> c = ok(http.get(controller, INCOME + "/options"));
        assertThat(map(c.get("scope")).get("kind")).isEqualTo("COLLEGE");
        assertThat(map(c.get("canConfigure")).get("labels")).isEqualTo(false);
        assertThat(map(c.get("canConfigure")).get("grants")).isEqualTo(false);
    }

    @Test
    void theCollegeFinanceControllerReadsTheCollegeAloneAndNothingOutsideItIsOpened() {
        IncomeFixture f = main();
        Map<String, Object> r = ok(http.get(controller, win(f, "report")));
        assertThat(map(r.get("scope")).get("kind")).isEqualTo("COLLEGE");
        Map<String, Map<String, Object>> by = byItem(r);
        assertThat(by.keySet()).containsExactlyInAnyOrder("ACCEPTANCE LETTER", "E-WALLET TOP-UP", f.otherItem(), "SCHOOL FEES");
        line(by, "ACCEPTANCE LETTER", 1, "4000", "0");
        line(by, "E-WALLET TOP-UP", 1, "10000", "0");
        line(by, f.otherItem(), 2, "8000", "5000");
        line(by, "SCHOOL FEES", 2, "75000", "20000");
        assertThat(((Number) map(r.get("total")).get("count")).intValue()).isEqualTo(6);
        money(map(r.get("total")).get("amount"), "97000", "the College's total");
        Map<String, Object> cards = map(r.get("cards"));
        money(cards.get("refunds"), "25000", "refunds");
        money(cards.get("unsourcedRefunds"), "3000", "the College student's refund that names no payment");
        money(cards.get("net"), "69000", "net");
        assertThat(((Number) cards.get("studentsPaid")).intValue()).isEqualTo(2);
        assertThat(((Number) cards.get("applicantsPaid")).intValue()).isZero();
        assertThat(map(r.get("apart")).get("unattributed")).as("a College never sees payers with no faculty").isNull();
        // another faculty, department or programme asked for is refused; the forced scope is not a request
        refused(http.get(controller, win(f, "report", "faculty", f.otherFaculty)), 422, "SCOPE_COLLEGE");
        refused(http.get(controller, win(f, "report", "programme", f.otherProgramme)), 422, "SCOPE_COLLEGE");
        refused(http.get(controller, win(f, "consolidated", "faculty", f.otherFaculty)), 422, "SCOPE_COLLEGE");
        // the V811 list is the same College: its rows, never the other faculty's, never an applicant with no faculty
        List<String> refs = rows(ok(http.get(controller, ENQUIRY + "/payments?" + query("from", f.from, "to", f.to, "limit", "200"))).get("rows")).stream()
                .map(x -> String.valueOf(x.get("reference"))).toList();
        assertThat(refs).contains(f.refSchool, f.refTopUp).doesNotContain(f.refOtherFaculty, f.refApplicant);
        assertThat(http.get(controller, ENQUIRY + "/payments/" + f.refOtherFaculty).getStatusCode().value()).isEqualTo(403);
        assertThat(http.get(controller, ENQUIRY + "/payments/" + f.refApplicant).getStatusCode().value()).isEqualTo(403);
        assertThat(http.get(controller, ENQUIRY + "/payments/" + f.refSchool).getStatusCode().value()).isEqualTo(200);
    }

    @Test
    void aFacultyFinanceControllerReadsItsFacultyAloneWhateverAnotherOfficeOfTheSamePersonIsGranted() {
        IncomeFixture f = main();
        UUID ff = granted("facultyfinance", "faculty", f.otherFaculty);
        String t = TestTokens.token(ff, List.of("facultyfinance"));
        Map<String, Object> o = ok(http.get(t, INCOME + "/options"));
        assertThat(map(o.get("scope")).get("kind")).isEqualTo("FACULTY");
        assertThat(map(map(o.get("scope")).get("faculty")).get("code")).isEqualTo(f.otherFaculty);
        assertThat((List<?>) o.get("faculties")).as("the options list its faculty alone").hasSize(1);

        Map<String, Object> r = ok(http.get(t, win(f, "report")));
        assertThat(map(r.get("scope")).get("kind")).isEqualTo("FACULTY");
        assertThat(rows(r.get("items"))).hasSize(1);
        line(byItem(r), "SCHOOL FEES", 1, "60000", "0");
        money(map(r.get("cards")).get("gross"), "60000", "the faculty's gross");
        assertThat(ok(http.get(t, win(f, "report", "faculty", f.otherFaculty))).get("items")).isEqualTo(r.get("items"));
        refused(http.get(t, win(f, "report", "faculty", f.collegeFaculty)), 422, "SCOPE_FACULTY");
        refused(http.get(t, win(f, "report", "programme", f.collegeProgramme)), 422, "SCOPE_FACULTY");
        // a parameter the report does not read is not read: the faculty is the grant's
        assertThat(ok(http.get(t, win(f, "report", "fac", f.collegeFaculty, "facs", f.collegeFaculty))).get("items")).isEqualTo(r.get("items"));

        // a cohort of the College is not this faculty's: refused, not a silent empty answer
        UUID batch = it.db(() -> jdbc.sql("""
                INSERT INTO college.batch (code, name, programme_code, entry_session, admission_year, level, created_by, created_office)
                VALUES (:c, :nm, :p, :s, 2090, 300, gen_random_uuid(), 'academic') RETURNING id
                """).param("c", "ZZINC" + f.n).param("nm", "Income report cohort " + f.n).param("p", f.collegeProgramme).param("s", f.session).query(UUID.class).single());
        refused(http.get(t, win(f, "report", "cohort", String.valueOf(batch))), 422, "SCOPE_FACULTY");

        // the V811 list and the detail are held to the faculty as well: the other faculty's payment and an applicant with no faculty are refused
        List<String> refs = rows(ok(http.get(t, ENQUIRY + "/payments?" + query("from", f.from, "to", f.to, "limit", "200"))).get("rows")).stream()
                .map(x -> String.valueOf(x.get("reference"))).toList();
        assertThat(refs).contains(f.refOtherFaculty).doesNotContain(f.refSchool, f.refTopUp, f.refApplicant);
        assertThat(http.get(t, ENQUIRY + "/payments/" + f.refOtherFaculty).getStatusCode().value()).isEqualTo(200);
        assertThat(http.get(t, ENQUIRY + "/payments/" + f.refSchool).getStatusCode().value()).isEqualTo(403);
        assertThat(http.get(t, ENQUIRY + "/payments/" + f.refApplicant).getStatusCode().value()).isEqualTo(403);
        assertThat(http.get(t, ENQUIRY + "/payments/NO-SUCH-REFERENCE-" + f.n).getStatusCode().value()).isEqualTo(404);
        // and its enquiry words its scope as the faculty, not as the University
        Map<String, Object> eo = ok(http.get(t, ENQUIRY + "/options"));
        assertThat(map(eo.get("scope")).get("kind")).isEqualTo("FACULTY");
        assertThat(String.valueOf(map(eo.get("scope")).get("label"))).isEqualTo(jdbc.sql("SELECT name FROM ref.faculty WHERE code = :c").param("c", f.otherFaculty).query(String.class).single());

        // a grant that names no faculty on the register reads nothing, and says why
        UUID bare = it.person(it.freeNumber("ZZ-INC-FFB-", 6), "ZZINCFFB");
        Map<String, Object> none = ok(http.get(TestTokens.token(bare, List.of("facultyfinance")), win(f, "report")));
        assertThat(map(none.get("scope")).get("unresolved")).isEqualTo(true);
        assertThat(rows(none.get("items"))).isEmpty();
        assertThat(((Number) map(none.get("total")).get("count")).intValue()).isZero();
    }

    @Test
    void aPersonWhoIsDeanOfOneFacultyAndFinanceControllerOfAnotherReadsEachDesksOwnFaculty() {
        IncomeFixture f = main();
        UUID p = it.person(it.freeNumber("ZZ-INC-DF-", 6), "ZZINCDF");
        // the finance grant first, the Dean's later and for the College's faculty: the newer grant must not set the other office's faculty
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.office_assignment (id, person_id, office_code, scope_kind, scope_id, instrument, granted_by, valid_from)
                VALUES (gen_random_uuid(), :p, 'facultyfinance', 'faculty', :f, 'integration test', :p, current_date - 3)
                """).param("p", p).param("f", f.otherFaculty).update());
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.office_assignment (id, person_id, office_code, scope_kind, scope_id, instrument, granted_by, valid_from)
                VALUES (gen_random_uuid(), :p, 'dean', 'faculty', :f, 'integration test', :p, current_date)
                """).param("p", p).param("f", f.collegeFaculty).update());
        String t = TestTokens.token(p, List.of("facultyfinance", "dean"));
        Map<String, Object> r = ok(http.getAs(t, "facultyfinance", win(f, "report")));
        line(byItem(r), "SCHOOL FEES", 1, "60000", "0");
        assertThat(rows(r.get("items"))).hasSize(1);
        refused(http.getAs(t, "facultyfinance", win(f, "report", "faculty", f.collegeFaculty)), 422, "SCOPE_FACULTY");
        assertThat(map(ok(http.getAs(t, "facultyfinance", "/api/v1/iam/me/scope"))).get("code")).isEqualTo(f.otherFaculty);
        assertThat(map(ok(http.getAs(t, "dean", "/api/v1/iam/me/scope"))).get("code")).isEqualTo(f.collegeFaculty);
        // the Dean is not a reader of the report
        assertThat(http.getAs(t, "dean", win(f, "report")).getStatusCode().value()).isEqualTo(403);
    }

    @Test
    void aStudentsAccountOfficerReadsEveryCategoryUntilTheBursarAssignsSomeAndThenOnlyThose() {
        IncomeFixture f = main();
        UUID sao = granted("studentaccounts", "institution", null);
        String t = TestTokens.token(sao, List.of("studentaccounts"));
        Map<String, Object> all = ok(http.get(t, win(f, "report")));
        money(map(all.get("total")).get("amount"), "159500", "none assigned reads every category");
        assertThat(map(all.get("scope")).get("categoriesAssigned")).isNull();

        ResponseEntity<Map> set = http.put(bursar, INCOME + "/officers/" + sao + "/categories", Map.of("categories", List.of("SCHOOL_FEES"), "reason", "integration test", "clear", false));
        assertThat(set.getStatusCode().value()).as(String.valueOf(set.getBody())).isEqualTo(200);
        assertThat((List<String>) set.getBody().get("categories")).containsExactly("SCHOOL_FEES");

        Map<String, Object> mine = ok(http.get(t, win(f, "report")));
        assertThat(byItem(mine).keySet()).containsExactly("SCHOOL FEES");
        line(byItem(mine), "SCHOOL FEES", 3, "135000", "20000");
        assertThat((List<String>) map(mine.get("scope")).get("categoriesAssigned")).containsExactly("SCHOOL_FEES");
        assertThat(String.join(" ", (List<String>) mine.get("notes"))).contains("held to the categories assigned to you");
        refused(http.get(t, win(f, "report", "category", "GST")), 422, "SCOPE_CATEGORY");
        assertThat(ok(http.get(t, win(f, "report", "category", "SCHOOL_FEES"))).get("items")).isEqualTo(mine.get("items"));
        // the V811 enquiry is held to the same categories, and so is a payment's detail and the Outstanding page
        List<String> refs = rows(ok(http.get(t, ENQUIRY + "/payments?" + query("from", f.from, "to", f.to, "limit", "200"))).get("rows")).stream()
                .map(x -> String.valueOf(x.get("reference"))).toList();
        assertThat(refs).contains(f.refSchool).doesNotContain(f.refOther, f.refTopUp);
        assertThat(http.get(t, ENQUIRY + "/payments/" + f.refSchool).getStatusCode().value()).isEqualTo(200);
        assertThat(http.get(t, ENQUIRY + "/payments/" + f.refOther).getStatusCode().value()).isEqualTo(403);
        refused(http.get(t, ENQUIRY + "/outstanding?category=GST"), 422, "SCOPE_CATEGORY");
        List<String> outstanding = (List<String>) ok(http.get(t, ENQUIRY + "/options")).get("outstandingCategories");
        assertThat(outstanding).first().isEqualTo("SCHOOL_FEES");
        // an officer cannot assign categories to anyone, themselves included
        assertThat(http.put(t, INCOME + "/officers/" + sao + "/categories", Map.of("categories", List.of(), "reason", "integration test", "clear", true)).getStatusCode().value()).isEqualTo(403);

        // an officer assigned only GST is offered GST on the Outstanding page, and school fees there are refused
        UUID gstOnly = granted("studentaccounts", "institution", null);
        String g = TestTokens.token(gstOnly, List.of("studentaccounts"));
        assertThat(http.put(bursar, INCOME + "/officers/" + gstOnly + "/categories", Map.of("categories", List.of("GST"), "reason", "integration test", "clear", false))
                .getStatusCode().value()).isEqualTo(200);
        assertThat((List<String>) ok(http.get(g, ENQUIRY + "/options")).get("outstandingCategories")).first().isEqualTo("GST");
        refused(http.get(g, ENQUIRY + "/outstanding?category=SCHOOL_FEES"), 422, "SCOPE_CATEGORY");

        // the last category is not taken away by accident: an empty set needs the Bursar's confirmation
        refused(http.put(bursar, INCOME + "/officers/" + sao + "/categories", Map.of("categories", List.of(), "reason", "integration test", "clear", false)), 422, "REPORT_GRANT_CLEAR_CONFIRM");
        assertThat(http.put(bursar, INCOME + "/officers/" + sao + "/categories", Map.of("categories", List.of(), "reason", "integration test", "clear", true))
                .getStatusCode().value()).isEqualTo(200);
        money(map(ok(http.get(t, win(f, "report"))).get("total")).get("amount"), "159500", "cleared: every category again");
    }

    @Test
    void internalAuditReadsTheUniversityAndNoOtherOfficeReadsAnythingWhateverTheTokenCarries() {
        IncomeFixture f = main();
        for (String office : List.of("audit", "deputyaudit")) {
            Map<String, Object> r = ok(http.get(ItSupport.token(office), win(f, "report")));
            assertThat(map(r.get("scope")).get("kind")).as(office).isEqualTo("UNIVERSITY");
            money(map(r.get("total")).get("amount"), "159500", office);
        }
        List<String> reads = List.of(INCOME + "/options", win(f, "report"), win(f, "consolidated"), ENQUIRY + "/options",
                ENQUIRY + "/payments?" + query("from", f.from, "to", f.to), ENQUIRY + "/summary?" + query("from", f.from, "to", f.to),
                ENQUIRY + "/outstanding?category=SCHOOL_FEES", ENQUIRY + "/payments/" + f.refSchool);
        for (String office : List.of("super", "ict", "admin", "lecturer", "dean")) {
            String t = ItSupport.token(office);
            for (String url : reads) assertThat(http.get(t, url).getStatusCode().value()).as(office + " " + url).isEqualTo(403);
            assertThat(http.post(t, INCOME + "/audit", Map.of("accessId", UUID.randomUUID().toString(), "action", "PRINT")).getStatusCode().value()).as(office + " audit").isEqualTo(403);
        }
    }

    @Test
    void theActingOfficeIsPinnedAndAForgedParameterIsNeverReadAsAScope() {
        IncomeFixture f = main();
        // a token that carries a finance office and ict, acting as ict: nothing is read, however the office came into the token
        UUID u = UUID.randomUUID();
        String both = TestTokens.token(u, List.of("financecontroller", "ict"));
        for (String url : List.of(INCOME + "/options", win(f, "report"), win(f, "consolidated"), ENQUIRY + "/options", ENQUIRY + "/payments?" + query("from", f.from, "to", f.to),
                ENQUIRY + "/summary?" + query("from", f.from, "to", f.to), ENQUIRY + "/outstanding?category=SCHOOL_FEES", ENQUIRY + "/payments/" + f.refSchool)) {
            assertThat(http.getAs(both, "ict", url).getStatusCode().value()).as("acting ict " + url).isEqualTo(403);
        }
        assertThat(http.send(both, "ict", HttpMethod.POST, INCOME + "/audit", Map.of("accessId", UUID.randomUUID().toString(), "action", "PRINT"), null).getStatusCode().value()).isEqualTo(403);
        // acting as the finance office it is the College's: bound
        Map<String, Object> asCollege = ok(http.getAs(both, "financecontroller", win(f, "report")));
        assertThat(map(asCollege.get("scope")).get("kind")).isEqualTo("COLLEGE");
        money(map(asCollege.get("total")).get("amount"), "97000", "acting as the Finance Controller");
        // the Bursar's token that also carries super: acting super reads nothing, acting bursar the University
        String bs = TestTokens.token(UUID.randomUUID(), List.of("bursar", "super"));
        assertThat(http.getAs(bs, "super", win(f, "report")).getStatusCode().value()).isEqualTo(403);
        assertThat(http.getAs(bs, "super", ENQUIRY + "/payments?" + query("from", f.from, "to", f.to)).getStatusCode().value()).isEqualTo(403);
        money(map(ok(http.getAs(bs, "bursar", win(f, "report"))).get("total")).get("amount"), "159500", "acting as the Bursar");
        // the access log is for the auditors: a token that carries super or audit but acts as a lecturer reads none of it
        for (String carried : List.of("super", "audit")) {
            String lecturer = TestTokens.token(UUID.randomUUID(), List.of(carried, "lecturer"));
            assertThat(http.getAs(lecturer, "lecturer", "/api/v1/audit/enquiry-access").getStatusCode().value()).as(carried + " acting lecturer").isEqualTo(403);
        }

        // forged parameters: the College's scope, categories and the internal keys are not requests, so nothing changes
        Map<String, Object> baseline = ok(http.get(controller, win(f, "report")));
        Map<String, Object> forged = ok(http.get(controller, win(f, "report", "facs", f.otherFaculty, "fac", f.otherFaculty, "cats", "GST", "paid", "true", "received", "true",
                "item", "SCHOOL FEES", "name", f.oName, "sort", "amount")));
        assertThat(forged.get("items")).isEqualTo(baseline.get("items"));
        assertThat(forged.get("total")).isEqualTo(baseline.get("total"));
        assertThat(forged.get("cards")).isEqualTo(baseline.get("cards"));
        // values that are not filters at all are refused before anything is read
        refused(http.get(bursar, win(f, "report", "session", "x'; DROP TABLE finance.payment_reference;--")), 422, "ENQUIRY_FILTER");
        refused(http.get(bursar, win(f, "report", "faculty", "A".repeat(200))), 422, "ENQUIRY_FILTER");
        refused(http.get(bursar, win(f, "report", "status", "PENDING")), 422, "INCOME_STATUS");
        refused(http.get(bursar, win(f, "report", "status", "REVERSED")), 422, "INCOME_STATUS");
        assertThat(http.get(bursar, win(f, "report", "status", "SUCCESSFUL")).getStatusCode().value()).isEqualTo(200);
    }

    // ───────────────────────────── periods and the Lagos day ─────────────────────────────

    @Test
    void theLagosDayIsTheBoundaryOfAWindowToTheMicrosecondWhateverTheClockOfTheDatabase() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        String school = "School fees " + f.session;
        String y = String.valueOf(f.year);
        // in: the first instant of the first day, the last microsecond of the last day, 23:30 Lagos time on the last day written in UTC
        f.pay(f.sC, school, 1000, y + "-08-01 00:00:00+01");
        f.pay(f.sC, school, 2000, y + "-08-31 23:59:59.999999+01");
        f.pay(f.sC, school, 4000, y + "-08-31 22:30:00+00");
        // out: one microsecond before the first day, the midnight after the last, 00:30 Lagos time of the next day written in UTC
        f.pay(f.sC, school, 8000, y + "-07-31 23:59:59.999999+01");
        f.pay(f.sC, school, 16000, y + "-09-01 00:00:00+01");
        f.pay(f.sC, school, 32000, y + "-08-31 23:30:00+00");

        String window = query("from", y + "-08-01", "to", y + "-08-31");
        Map<String, Object> r = ok(http.get(bursar, INCOME + "/report?period=custom&" + window));
        line(byItem(r), "SCHOOL FEES", 3, "7000", "0");
        assertThat(r.get("title")).isEqualTo("INCOME PER LINE ITEMS FROM " + y + "-08-01 TO " + y + "-08-31");
        assertThat(map(r.get("period")).get("partial")).isEqualTo(false);
        // the enquiry, given the same dates, opens the same three payments
        Map<String, Object> drill = ok(http.get(bursar, ENQUIRY + "/payments?" + window + "&received=1"));
        assertThat(((Number) drill.get("matchCount")).intValue()).isEqualTo(3);
        money(drill.get("matchTotal"), "7000", "the same dates on the enquiry");
        // the month series is the Lagos month
        assertThat(rows(map(r.get("series")).get("month")).get(0).get("key")).isEqualTo(y + "-08");
        // a day alone, and the first of the month alone
        Map<String, Object> first = ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", y + "-08-01", "to", y + "-08-01")));
        line(byItem(first), "SCHOOL FEES", 1, "1000", "0");
        Map<String, Object> last = ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", y + "-08-31", "to", y + "-08-31")));
        line(byItem(last), "SCHOOL FEES", 2, "6000", "0");
    }

    @Test
    void thePeriodsOfTheCalendarAreWorkedOnTheServersLagosDateAndTheOpenOnesAreFlaggedPartial() {
        IncomeFixture f = fixture();
        String session = IncomeHttp.query("session", f.session);          // none of the University's payments: only this test's own session
        LocalDate today = LocalDate.parse(String.valueOf(ok(http.get(bursar, INCOME + "/options")).get("today")));

        Map<String, Object> t = ok(http.get(bursar, INCOME + "/report?period=today&" + session));
        assertThat(map(t.get("period")).get("from")).isEqualTo(today.toString());
        assertThat(map(t.get("period")).get("to")).isEqualTo(today.toString());
        assertThat(map(t.get("period")).get("partial")).isEqualTo(true);
        assertThat(t.get("title")).isEqualTo("INCOME PER LINE ITEMS FROM " + today + " TO " + today);
        assertThat(String.join(" ", (List<String>) t.get("notes"))).contains("The period is not over");

        Map<String, Object> month = ok(http.get(bursar, INCOME + "/report?period=this_month&" + session));
        assertThat(map(month.get("period")).get("from")).isEqualTo(today.withDayOfMonth(1).toString());
        assertThat(map(month.get("period")).get("to")).isEqualTo(today.toString());
        assertThat(map(month.get("period")).get("partial")).isEqualTo(true);

        Map<String, Object> yesterday = ok(http.get(bursar, INCOME + "/report?period=yesterday&" + session));
        assertThat(map(yesterday.get("period")).get("from")).isEqualTo(today.minusDays(1).toString());
        assertThat(map(yesterday.get("period")).get("partial")).isEqualTo(false);

        // a custom range that reaches today is partial, one that ends before it is not
        assertThat(map(ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", today.minusDays(5).toString(), "to", today.toString()) + "&" + session)).get("period"))
                .get("partial")).isEqualTo(true);
        assertThat(map(ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", today.minusDays(5).toString(), "to", today.minusDays(1).toString()) + "&" + session)).get("period"))
                .get("partial")).isEqualTo(false);

        // a quarter chosen with no year is the latest that has begun: the fourth, in the months before October, is last year's
        int q4Year = today.getMonthValue() >= 10 ? today.getYear() : today.getYear() - 1;
        LocalDate q4From = LocalDate.of(q4Year, 10, 1);
        LocalDate q4End = LocalDate.of(q4Year, 12, 31);
        Map<String, Object> q4 = ok(http.get(bursar, INCOME + "/report?period=q4&" + session));
        assertThat(map(q4.get("period")).get("from")).isEqualTo(q4From.toString());
        assertThat(map(q4.get("period")).get("to")).isEqualTo((q4End.isBefore(today) ? q4End : today).toString());
        Map<String, Object> year = ok(http.get(bursar, INCOME + "/report?period=year&" + query("year", String.valueOf(today.getYear() - 1)) + "&" + session));
        assertThat(map(year.get("period")).get("from")).isEqualTo((today.getYear() - 1) + "-01-01");
        assertThat(map(year.get("period")).get("to")).isEqualTo((today.getYear() - 1) + "-12-31");
        assertThat(map(year.get("period")).get("partial")).isEqualTo(false);

        // a period that has not begun is refused, an unknown or malformed one is refused, nothing is read
        refused(http.get(bursar, INCOME + "/report?period=year&" + query("year", String.valueOf(today.getYear() + 1))), 422, "INCOME_PERIOD_FUTURE");
        refused(http.get(bursar, INCOME + "/report?period=q4&" + query("year", String.valueOf(today.getYear() + 1))), 422, "INCOME_PERIOD_FUTURE");
        refused(http.get(bursar, INCOME + "/report?period=custom&" + query("from", today.plusDays(1).toString(), "to", today.plusDays(6).toString())), 422, "INCOME_PERIOD_FUTURE");
        refused(http.get(bursar, INCOME + "/report?period=custom&" + query("from", "2020-02-01", "to", "2020-01-01")), 422, "INCOME_PERIOD");
        refused(http.get(bursar, INCOME + "/report?period=custom&" + query("from", "2005-01-01", "to", "2020-01-01")), 422, "INCOME_PERIOD");
        refused(http.get(bursar, INCOME + "/report?period=custom&" + query("from", "2020-01-01")), 422, "INCOME_PERIOD");
        refused(http.get(bursar, INCOME + "/report?period=last_fortnight"), 422, "INCOME_PERIOD");
        refused(http.get(bursar, INCOME + "/report?period=session"), 422, "INCOME_PERIOD");
        refused(http.get(bursar, INCOME + "/report?period=session&" + query("periodSession", "9998/9999")), 422, "INCOME_SESSION_UNKNOWN");
        refused(http.get(bursar, INCOME + "/report?period=session&" + query("periodSession", f.session)), 422, "INCOME_PERIOD_FUTURE");   // the test's session begins in the 3000s
        refused(http.get(bursar, INCOME + "/report?period=today&" + query("asOf", "2999-01-01T00:00:00Z")), 422, "ENQUIRY_AS_OF");
    }

    @Test
    void aWindowOverFourHundredDaysLeavesTheSeriesOutUnlessAskedForAndAShortOneCanLeaveThemOut() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        f.pay(f.sC, "School fees " + f.session, 3000, f.at("03-10", "10:00:00"));
        String y = String.valueOf(f.year);
        String twoYears = INCOME + "/report?period=custom&" + query("from", (f.year - 1) + "-01-01", "to", y + "-12-31");
        Map<String, Object> long1 = ok(http.get(bursar, twoYears));
        assertThat(long1.get("series")).isNull();
        assertThat(long1.get("seriesSkipped")).isEqualTo(true);
        line(byItem(long1), "SCHOOL FEES", 1, "3000", "0");
        Map<String, Object> asked = ok(http.get(bursar, twoYears + "&series=1"));
        assertThat(asked.get("series")).isNotNull();
        assertThat(rows(map(asked.get("series")).get("month")).get(0).get("key")).isEqualTo(y + "-03");
        Map<String, Object> short1 = ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", y + "-03-01", "to", y + "-03-31", "series", "0")));
        assertThat(short1.get("series")).isNull();
        assertThat(ok(http.get(bursar, INCOME + "/report?period=custom&" + query("from", y + "-03-01", "to", y + "-03-31"))).get("series")).isNotNull();
    }

    @Test
    void anAcademicSessionsWindowBeginsTheDayAfterThePreviousOneEndedSoThePaymentsOfTheGapAreTheLaterSessions() {
        IncomeFixture f = fixture();
        f.sC = f.collegeStudent(f.cName, "10", "1");
        int y = it.freeYear(1800, 1890, 2, 0);
        String first = (y - 1) + "/" + y;
        String second = y + "/" + (y + 1);
        it.session(first, y - 1);          // 1 October of y-1 to 31 August of y
        it.session(second, y);             // 1 October of y to 31 August of y+1: September of y belongs to nobody's dates
        String school = "School fees " + f.session;
        f.pay(f.sC, school, 5000, y + "-09-15 10:00:00+01");
        f.pay(f.sC, school, 700, y + "-03-10 10:00:00+01");

        Map<String, Object> later = ok(http.get(bursar, INCOME + "/report?period=session&" + query("periodSession", second, "compare", "1")));
        Map<String, Object> p = map(later.get("period"));
        assertThat(p.get("from")).isEqualTo(y + "-09-01");
        assertThat(p.get("to")).isEqualTo((y + 1) + "-08-31");
        assertThat(p.get("startsBeforeSession")).isEqualTo(true);
        assertThat(p.get("session")).isEqualTo(second);
        assertThat(p.get("partial")).isEqualTo(false);
        line(byItem(later), "SCHOOL FEES", 1, "5000", "0");
        assertThat(String.join(" ", (List<String>) later.get("notes"))).contains("the day after the previous academic session ended");
        Map<String, Object> cmp = map(later.get("comparison"));
        assertThat(cmp.get("available")).isEqualTo(true);
        assertThat(map(cmp.get("previous")).get("from")).isEqualTo((y - 1) + "-10-01");
        assertThat(map(cmp.get("previous")).get("to")).isEqualTo(y + "-08-31");

        Map<String, Object> earlier = ok(http.get(bursar, INCOME + "/report?period=session&" + query("periodSession", first, "compare", "1")));
        assertThat(map(earlier.get("period")).get("from")).isEqualTo((y - 1) + "-10-01");
        assertThat(map(earlier.get("period")).get("startsBeforeSession")).isEqualTo(false);
        line(byItem(earlier), "SCHOOL FEES", 1, "700", "0");          // the September payment is not the earlier session's
        assertThat(map(earlier.get("comparison")).get("available")).isEqualTo(false);
        assertThat(String.valueOf(map(earlier.get("comparison")).get("reason"))).contains("No earlier academic session is on the register");
        assertThat(map(earlier.get("period")).get("session")).isEqualTo(first);
    }

    // ───────────────────────────── the access log ─────────────────────────────

    @Test
    void everyReadIsLoggedOnceAnExportIsLoggedAsTheReadThatMadeItAndARefusedRequestLogsNothing() {
        IncomeFixture f = main();
        UUID u = UUID.randomUUID();
        String t = TestTokens.token(u, List.of("bursar"));
        String ip = "198.51." + (f.n % 250) + "." + (1 + f.n % 200);
        Map<String, String> from = Map.of("X-Forwarded-For", ip);
        assertThat(uses(u)).isZero();

        // refused requests: the use is recorded after the read, so nothing is recorded for a refusal
        refused(http.send(t, null, HttpMethod.GET, win(f, "report", "status", "PENDING"), null, from), 422, "INCOME_STATUS");
        refused(http.send(t, null, HttpMethod.GET, INCOME + "/report?period=bogus", null, from), 422, "INCOME_PERIOD");
        assertThat(uses(u)).isZero();
        long before = uses(controllerId);
        refused(http.get(controller, win(f, "report", "faculty", f.otherFaculty)), 422, "SCOPE_COLLEGE");
        assertThat(uses(controllerId)).isEqualTo(before);
        UUID superId = UUID.randomUUID();
        assertThat(http.get(TestTokens.token(superId, List.of("super")), win(f, "report")).getStatusCode().value()).isEqualTo(403);
        assertThat(uses(superId)).isZero();

        // the read: one INCOME_REPORT row, GENERATE, with the bounded filters, the resolved dates, the printed totals and the address
        Map<String, Object> r = ok(http.send(t, null, HttpMethod.GET, win(f, "report"), null, from));
        String id = String.valueOf(r.get("accessId"));
        assertThat(uses(u)).isEqualTo(1);
        Map<String, Object> row = jdbc.sql("""
                SELECT kind, office, filters ->> 'action' AS action, filters ->> 'report' AS report, filters ->> 'from' AS d1, filters ->> 'to' AS d2,
                       filters ->> 'period' AS period, row_count, ip, export_id, format, filters -> 'totals' ->> 'count' AS cnt, filters -> 'totals' ->> 'gross' AS gross
                  FROM finance.enquiry_access WHERE id = CAST(:i AS uuid)
                """).param("i", id).query().singleRow();
        assertThat(row.get("kind")).isEqualTo("INCOME_REPORT");
        assertThat(row.get("office")).isEqualTo("bursar");
        assertThat(row.get("action")).isEqualTo("GENERATE");
        assertThat(row.get("report")).isEqualTo("INCOME");
        assertThat(row.get("d1")).isEqualTo(f.from);
        assertThat(row.get("d2")).isEqualTo(f.to);
        assertThat(row.get("period")).isEqualTo("custom");
        assertThat(((Number) row.get("row_count")).intValue()).isEqualTo(4);
        assertThat(row.get("ip")).isEqualTo(ip);
        assertThat(row.get("export_id")).isNull();
        assertThat(row.get("format")).isNull();
        assertThat(row.get("cnt")).isEqualTo("8");
        assertThat(new java.math.BigDecimal(String.valueOf(row.get("gross")))).isEqualByComparingTo("159500");

        // an export is logged by naming the read; nothing the browser says about filters or rows is read
        String generateId = id;
        List<String> newIds = new ArrayList<>();
        for (String action : List.of("PRINT", "EXPORT_XLSX", "EXPORT_PDF")) {
            ResponseEntity<Map> logged = http.send(t, null, HttpMethod.POST, INCOME + "/audit",
                    Map.of("accessId", generateId, "action", action, "params", Map.of("faculty", "ZZFORGED"), "rows", 9999), from);
            assertThat(logged.getStatusCode().value()).as(String.valueOf(logged.getBody())).isEqualTo(200);
            assertThat(logged.getBody().get("logged")).isEqualTo(true);
            String newId = String.valueOf(logged.getBody().get("accessId"));
            assertThat(newId).isNotEqualTo(generateId);
            newIds.add(newId);
            Map<String, Object> copy = jdbc.sql("""
                    SELECT kind, filters ->> 'action' AS action, filters ->> 'from' AS d1, filters ->> 'to' AS d2, row_count, filters::text AS filters, ip
                      FROM finance.enquiry_access WHERE id = CAST(:i AS uuid)
                    """).param("i", newId).query().singleRow();
            assertThat(copy.get("kind")).isEqualTo("INCOME_REPORT");
            assertThat(copy.get("action")).isEqualTo(action);
            assertThat(copy.get("d1")).isEqualTo(f.from);
            assertThat(copy.get("d2")).isEqualTo(f.to);
            assertThat(((Number) copy.get("row_count")).intValue()).isEqualTo(4);
            assertThat(String.valueOf(copy.get("filters"))).doesNotContain("ZZFORGED");
            assertThat(copy.get("ip")).isEqualTo(ip);
        }
        assertThat(uses(u)).isEqualTo(4);
        // an id that is another person's, a made-up one, one that is not a GENERATE row, and an action nobody offers: nothing is logged
        String other = TestTokens.token(UUID.randomUUID(), List.of("bursar"));
        refused(http.post(other, INCOME + "/audit", Map.of("accessId", generateId, "action", "PRINT")), 422, "INCOME_AUDIT_UNKNOWN");
        refused(http.post(t, INCOME + "/audit", Map.of("accessId", UUID.randomUUID().toString(), "action", "PRINT")), 422, "INCOME_AUDIT_UNKNOWN");
        refused(http.post(t, INCOME + "/audit", Map.of("accessId", newIds.get(0), "action", "PRINT")), 422, "INCOME_AUDIT_UNKNOWN");
        refused(http.post(t, INCOME + "/audit", Map.of("accessId", generateId, "action", "SHARE")), 422, "INCOME_AUDIT_ACTION");
        assertThat(uses(u)).isEqualTo(4);

        // Internal Audit finds the rows by the address, and the kind is on its list
        Map<String, Object> log = ok(http.get(ItSupport.token("audit"), "/api/v1/audit/enquiry-access?" + query("q", ip, "kind", "INCOME_REPORT")));
        assertThat((List<String>) log.get("kinds")).contains("INCOME_REPORT");
        assertThat(((Number) log.get("total")).longValue()).isGreaterThanOrEqualTo(4);
        assertThat(rows(log.get("rows")).stream().map(x -> String.valueOf(x.get("id")))).contains(generateId, newIds.get(0), newIds.get(1), newIds.get(2));
        assertThat(http.get(controller, "/api/v1/audit/enquiry-access").getStatusCode().value()).isEqualTo(403);
    }
}
