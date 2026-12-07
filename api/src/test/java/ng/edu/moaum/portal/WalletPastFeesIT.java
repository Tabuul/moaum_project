package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import ng.edu.moaum.portal.finance.WalletPastWatch;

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
 * V795: wallet money settles the outstanding school fees of past sessions, through the API (the owner's request of 1 December 2026 and
 * the screenshot behind it). Invented students of Computer Science in three far-future sessions — two past (100 and 200 Level) and the
 * one the University stands in (300 Level, paid in full) — whose old-portal OUTSTANDING FEES payments were verified by the Students
 * Account Officer and credited to the wallet by another Bursar officer (LEGACY_OUTSTANDING, ₦131,460 and ₦56,460 = ₦187,920, as in the
 * screenshot). The wallet page names the debt the refund waits on; the outstanding-fees card says what the wallet may pay of each
 * session; "Use my wallet" pays a past session through the historical account (the receipt, the row PAID, the reference the wallet's) and
 * a second press is refused; "Apply to all" pays the rest oldest first; the remainder is refundable from the current page. A student the
 * biodata gate holds still pays from the wallet; the current session is routed to finance.apply_wallet. The Bursary's door: the Students
 * Account Officer applies with a reason, a lecturer is refused, and with the Bursar's switch "settled with the Bursary" on the student is
 * refused while the officer is not. The automatic use (WalletPastWatch.applyAll) pays the oldest session first with the switch on and
 * nothing with it off. Needs DATABASE_URL.
 *
 * <p>The review of 1 December 2026 (W1–W31, the API's part): the refund waits on the whole historical account whatever the page and again
 * at approval (W1); the current session's Apply says what it may apply and answers what it applied (W7), and a payment on its way stops it
 * (W15); a graduate's award session is paid among the past sessions (W13, W30); an empty wallet is not told its money cannot pay (W17);
 * the automatic use's words have what they need (W8: sources, the online switch, the student's reach); money that pays none of the past
 * sessions is listed by source (W24); the Bursary's lookup keeps the student's own block (W18); a stale reference is neither offered nor
 * paid (W6); a payment that arrives after the wallet paid its session is held and settled by the Bursary (W3), the reload of the old
 * portal's records is marked complete by the Bursar (W4); "Apply to all" never answers an error after a session is paid (W16); the summary
 * is worked out again after each wallet payment (W10); the job pays one session a transaction, so a collections import is never caught
 * between two of its sessions (W5), and waits on a held oldest session (W21, the owner's Q-E).
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class WalletPastFeesIT {

    private static final String PROG = "C00023";
    private static final String LEGACY = "/api/v1/finance/legacy-reconciliation/outstanding-payments";

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    WalletPastWatch watch;
    @Autowired
    javax.sql.DataSource dataSource;

    ItSupport it;
    final List<String> sessions = new ArrayList<>();
    String sA, sB, cur, wasCurrent, pgWasCurrent;
    Boolean onlineWas, autoWas;
    String officer, bursar, otherBursar, tag;
    UUID officerId;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
        int y = it.freeYear(6000, 6300, 0, 3);
        sA = y + "/" + (y + 1);
        sB = (y + 1) + "/" + (y + 2);
        cur = (y + 2) + "/" + (y + 3);
        for (int i = 0; i < 3; i++) it.session((y + i) + "/" + (y + i + 1), y + i);
        sessions.addAll(List.of(sA, sB, cur));
        tag = Integer.toString(y);
        wasCurrent = jdbc.sql("SELECT name FROM policy.academic_session WHERE state = 'CURRENT' ORDER BY name DESC LIMIT 1").query(String.class).optional().orElse(null);
        pgWasCurrent = jdbc.sql("SELECT name FROM admissions.pg_academic_session WHERE state = 'CURRENT' ORDER BY name DESC LIMIT 1").query(String.class).optional().orElse(null);
        onlineWas = jdbc.sql("SELECT online_payment FROM finance.historical_setting WHERE id = 1").query(Boolean.class).optional().orElse(true);
        autoWas = jdbc.sql("SELECT apply_past_auto FROM finance.wallet_setting WHERE one").query(Boolean.class).optional().orElse(true);
        officerId = it.person("ZZWPF-SAO-" + tag, "ZZWPFSAO");
        officer = TestTokens.token(officerId, List.of("studentaccounts"));
        bursar = TestTokens.token(it.person("ZZWPF-BUR-" + tag, "ZZWPFBUR"), List.of("bursar"));
        otherBursar = TestTokens.token(it.person("ZZWPF-BU2-" + tag, "ZZWPFBU2"), List.of("bursar"));
        it.db(() -> {
            jdbc.sql("UPDATE policy.academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
            jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT', senate_minute = coalesce(senate_minute, 'SEN/TEST/V795') WHERE name = :c").param("c", cur).update();
            jdbc.sql("UPDATE admissions.pg_academic_session SET state = 'CLOSED' WHERE state = 'CURRENT'").update();
            jdbc.sql("INSERT INTO admissions.pg_academic_session (name, state) VALUES (:c, 'CURRENT') ON CONFLICT (name) DO UPDATE SET state = 'CURRENT'").param("c", cur).update();
            // 100 Level in the first past session (whole session), 200 Level in the second (by semester), 300 Level now
            jdbc.sql("""
                    INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code, semester) VALUES
                        (:a, 'V795 IT fees', 50000, 100, :p, NULL),
                        (:b, 'V795 IT fees', 60000, 200, :p, 1), (:b, 'V795 IT fees', 40000, 200, :p, 2),
                        (:c, 'V795 IT fees', 35000, 300, :p, 1), (:c, 'V795 IT fees', 25000, 300, :p, 2)
                    """).param("a", sA).param("b", sB).param("c", cur).param("p", PROG).update();
            jdbc.sql("UPDATE finance.historical_setting SET online_payment = true WHERE id = 1").update();
            jdbc.sql("UPDATE finance.wallet_setting SET apply_past_auto = true WHERE one").update();
            return null;
        });
    }

    @AfterEach
    void putBack() {
        if (it == null) return;
        it.db(() -> {
            jdbc.sql("DELETE FROM finance.fee_schedule WHERE session = ANY (string_to_array(:s, ','))").param("s", String.join(",", sessions)).update();
            jdbc.sql("DELETE FROM finance.legacy_reload_pending WHERE session = ANY (string_to_array(:s, ','))").param("s", String.join(",", sessions)).update();
            jdbc.sql("UPDATE policy.academic_session SET state = 'PLANNED' WHERE name = :c AND name IS DISTINCT FROM :w AND state <> 'PLANNED'")
                    .param("c", cur).param("w", wasCurrent, java.sql.Types.VARCHAR).update();
            if (wasCurrent != null) jdbc.sql("UPDATE policy.academic_session SET state = 'CURRENT' WHERE name = :w AND state <> 'CURRENT'").param("w", wasCurrent).update();
            jdbc.sql("DELETE FROM admissions.pg_academic_session WHERE name = :c").param("c", cur).update();
            if (pgWasCurrent != null) jdbc.sql("UPDATE admissions.pg_academic_session SET state = 'CURRENT' WHERE name = :w").param("w", pgWasCurrent).update();
            jdbc.sql("UPDATE finance.historical_setting SET online_payment = :o WHERE id = 1").param("o", onlineWas == null || onlineWas).update();
            jdbc.sql("UPDATE finance.wallet_setting SET apply_past_auto = :a WHERE one").param("a", autoWas == null || autoWas).update();
            jdbc.sql("UPDATE people.biodata_gate SET enabled = false, changed_at = now(), reason = 'WalletPastFeesIT: back off' WHERE enabled").update();
            return null;
        });
    }

    private static BigDecimal money(Object o) {
        return o == null ? null : new BigDecimal(String.valueOf(o));
    }

    private static Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    /** an invented student of Computer Science: entered the first past session at 100 Level, 300 Level now, the current session paid */
    private UUID student(String key) {
        UUID st = it.student(it.freeSurname("ZZWPF" + key), PROG, it.freeNumber("MOAUM/ADM/61/", 6), it.freeNumber("MOAUM/WPF/61/", 6), 300);
        it.db(() -> {
            jdbc.sql("UPDATE people.student SET entry_session = :e, entry_level = 100 WHERE id = :s").param("e", sA).param("s", st).update();
            jdbc.sql("""
                    INSERT INTO people.enrolment (id, student_id, session, level) VALUES
                        (gen_random_uuid(), :s, :a, 100), (gen_random_uuid(), :s, :b, 200), (gen_random_uuid(), :s, :c, 300)
                    """).param("s", st).param("a", sA).param("b", sB).param("c", cur).update();
            return jdbc.sql("""
                    INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no)
                    VALUES (:s, :c, :r, 'School fees ' || :c, 60000, now(), now(), gen_random_uuid(), 'Bank branch', :r)
                    """).param("s", st).param("c", cur).param("r", "MOAUM-FEE-WPF-" + st.toString().substring(0, 8).toUpperCase()).update();
        });
        return st;
    }

    /** an old-portal OUTSTANDING FEES payment of the session, verified by the officer and credited to the wallet by another Bursar officer */
    private void credited(UUID st, String session, long amount, int n) {
        String ref = "MOAUM-LEG-WPF-" + st.toString().substring(0, 8).toUpperCase() + "-" + session.replace("/", "-") + "-OUT" + n;
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no, note)
                VALUES (:s, :ses, :r, 'OUTSTANDING FEES (legacy) · semester 2', :a, now(), now() - interval '30 days', :by, 'Legacy', 'LEG-' || :r,
                        'Imported from the old portal · Interswitch')
                """).param("s", st).param("ses", session).param("r", ref).param("a", amount).param("by", UUID.randomUUID()).update());
        UUID id = jdbc.sql("SELECT id FROM finance.payment_reference WHERE reference = :r").param("r", ref).query(UUID.class).single();
        ok(it.call(officer, HttpMethod.POST, LEGACY + "/verify", Map.of("ids", List.of(id), "note", "WalletPastFeesIT", "confirmed", true)));
        Map<String, Object> c = ok(it.call(otherBursar, HttpMethod.POST, LEGACY + "/credit", Map.of("ids", List.of(id), "note", "WalletPastFeesIT")));
        assertThat(((Number) c.get("credited")).intValue()).as(String.valueOf(c)).isEqualTo(1);
    }

    private BigDecimal balance(UUID st) {
        return jdbc.sql("SELECT finance.wallet_balance(:s)").param("s", st).query(BigDecimal.class).single();
    }

    private static List<Map<String, Object>> rowsOf(Map<String, Object> outstanding, String session) {
        return ((List<Map<String, Object>>) outstanding.get("rows")).stream().filter(r -> session.equals(r.get("session"))).toList();
    }

    private static String number(JdbcClient jdbc, UUID st) {
        return jdbc.sql("SELECT coalesce(matric_no, admission_no) FROM people.student WHERE id = :s").param("s", st).query(String.class).single();
    }

    /** the screenshot: the money credited for a past session pays the past sessions, oldest by the student's choice or all at once */
    @Test
    void theStudentsOwnMoneyPaysThePastSessionsAndTheRemainderIsRefundable() {
        UUID st = student("SHOT");
        credited(st, sB, 131460, 1);
        credited(st, sB, 56460, 2);
        String t = TestTokens.token(st, List.of("student"));
        assertThat(balance(st)).isEqualByComparingTo("187920");

        // the wallet page: the current session settled, the refund waits on the debt of the past — named, with what may pay it
        Map<String, Object> w = ok(it.get(t, "/api/v1/me/wallet"));
        assertThat(w).containsEntry("session", cur).containsEntry("sessionOnHistoricalAccount", false);
        assertThat(money(((Map<String, Object>) w.get("position")).get("balance"))).isEqualByComparingTo("0");
        Map<String, Object> elig = (Map<String, Object>) w.get("eligibility");
        assertThat(elig.get("eligible")).isEqualTo(false);
        assertThat(String.valueOf(elig.get("reason"))).containsAnyOf(sA, sB);
        Map<String, Object> past = (Map<String, Object>) w.get("pastFees");
        assertThat(money(past.get("owed"))).isEqualByComparingTo("150000");
        assertThat(money(past.get("usable"))).isEqualByComparingTo("150000");
        assertThat(((List<Map<String, Object>>) past.get("sessions")).stream().map(s -> s.get("session") + "=" + money(s.get("owed")).intValue() + "/" + money(s.get("usable")).intValue() + "/" + s.get("block")))
                .containsExactly(sA + "=50000/50000/null", sB + "=100000/100000/null");

        // the fees page: the student's own money on the wallet, which pays past sessions too
        assertThat(money(ok(it.get(t, "/api/v1/me/fees")).get("walletOwn"))).isEqualByComparingTo("187920");

        // the outstanding-fees card: what the wallet may pay of each owed session
        Map<String, Object> card = ok(it.get(t, "/api/v1/me/outstanding-fees"));
        Map<String, Object> wallet = (Map<String, Object>) card.get("wallet");
        assertThat(money(wallet.get("balance"))).isEqualByComparingTo("187920");
        assertThat(money(((Map<String, Object>) wallet.get("usable")).get(sA))).isEqualByComparingTo("50000");
        assertThat(money(((Map<String, Object>) wallet.get("usable")).get(sB))).isEqualByComparingTo("100000");
        assertThat(((Map<String, Object>) wallet.get("blocks")).get(sB)).isNull();
        assertThat(money(wallet.get("total"))).isEqualByComparingTo("150000");
        assertThat(wallet.get("autoApply")).isEqualTo(true);

        // "Use my wallet" on the session the credit came from: paid through the historical account, a receipt, the rows PAID
        Map<String, Object> paid = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sB)));
        Map<String, Object> applied = (Map<String, Object>) paid.get("applied");
        assertThat(applied).containsEntry("session", sB).containsEntry("door", "HISTORICAL");
        assertThat(money(applied.get("amount"))).isEqualByComparingTo("100000");
        assertThat(money(applied.get("outstandingLeft"))).isEqualByComparingTo("0");
        assertThat(String.valueOf(applied.get("receiptNo"))).isNotBlank().isNotEqualTo("null");
        String reference = String.valueOf(applied.get("reference"));
        Map<String, Object> ref = jdbc.sql("SELECT purpose, channel, amount, confirmed_at IS NOT NULL AS confirmed FROM finance.payment_reference WHERE reference = :r")
                .param("r", reference).query().singleRow();
        assertThat(ref).containsEntry("purpose", "School fees " + sB + " (historical)").containsEntry("channel", "NELFUND wallet").containsEntry("confirmed", true);
        assertThat(jdbc.sql("SELECT coalesce(sum(amount), 0) FROM finance.wallet_entry WHERE reference = :r AND kind = 'APPLIED' AND source_code = 'LEGACY_OUTSTANDING' AND session = :b")
                .param("r", reference).param("b", sB).query(BigDecimal.class).single()).isEqualByComparingTo("100000");
        assertThat(rowsOf(paid, sB)).isNotEmpty().allSatisfy(r -> assertThat(r).containsEntry("status", "PAID"));
        assertThat(balance(st)).isEqualByComparingTo("87920");
        // W10: the historical summary worked out again once the payment committed — not left stale, owing what the account owes now
        assertThat(summaryOwed(st)).isEqualByComparingTo("50000");

        // a second press on the same session: nothing owed
        ResponseEntity<Map> again = it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sB));
        assertThat(again.getStatusCode().value()).isEqualTo(422);
        assertThat(again.getBody()).containsEntry("code", "WALLET_PAST_NOTHING_OWED");
        // the past through the current-session door: refused, with the way to pay it
        ResponseEntity<Map> wrongDoor = it.call(t, HttpMethod.POST, "/api/v1/me/wallet/apply", Map.of("session", sA));
        assertThat(wrongDoor.getStatusCode().value()).isEqualTo(422);
        assertThat(wrongDoor.getBody()).containsEntry("code", "WALLET_PAST_USE_OUTSTANDING");

        // "Apply to all, oldest first": the older session paid; the current session owes nothing, so nothing else is tried
        Map<String, Object> all = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet-all", null));
        assertThat(((List<Map<String, Object>>) all.get("applied"))).singleElement().satisfies(a -> {
            assertThat(a).containsEntry("session", sA).containsEntry("door", "HISTORICAL");
            assertThat(money(a.get("amount"))).isEqualByComparingTo("50000");
        });
        assertThat(money(all.get("appliedTotal"))).isEqualByComparingTo("50000");
        assertThat(rowsOf(all, sA)).isNotEmpty().allSatisfy(r -> assertThat(r).containsEntry("status", "PAID"));
        assertThat(balance(st)).isEqualByComparingTo("37920");

        // the wallet page again: nothing owed before the current session; the remainder refundable from the current page
        Map<String, Object> after = ok(it.get(t, "/api/v1/me/wallet"));
        assertThat(money(((Map<String, Object>) after.get("pastFees")).get("owed"))).isEqualByComparingTo("0");
        Map<String, Object> eligAfter = (Map<String, Object>) after.get("eligibility");
        assertThat(String.valueOf(eligAfter.get("reason"))).doesNotContain(sA).doesNotContain(sB);
        List<Map<String, Object>> sources = (List<Map<String, Object>>) eligAfter.get("sources");
        assertThat(sources).anySatisfy(s -> {
            assertThat(s).containsEntry("code", "LEGACY_OUTSTANDING");
            assertThat(money(s.get("refundable"))).isEqualByComparingTo("37920");
        });
        // nothing left to apply: "Apply to all" answers what stopped it, and applies nothing
        Map<String, Object> none = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet-all", null));
        assertThat((List<?>) none.get("applied")).isEmpty();

        // the dashboards' tile counts what the wallet paid on past sessions; the historical desk's account shows the wallet
        Map<String, Object> fig = ok(it.get(bursar, "/api/v1/nelfund/wallet-past/figures"));
        assertThat(money(fig.get("appliedToPast"))).isGreaterThanOrEqualTo(new BigDecimal("150000"));
        assertThat(((Number) fig.get("appliedPayments")).intValue()).isGreaterThanOrEqualTo(2);
        // W2/W8/W3: the tile's other figures — students whose debt is being worked out again, the automatic sources' money, the sources,
        // the online switch, the payments received twice waiting for the Bursary
        assertThat(fig).containsKeys("staleHolders", "autoMoney", "latePayments").containsEntry("onlinePayment", true);
        assertThat((List<String>) fig.get("autoSources")).containsExactlyInAnyOrder("LEGACY_OUTSTANDING", "OVERPAID");
        Map<String, Object> desk = ok(it.get(bursar, "/api/v1/finance/historical/students/" + st));
        assertThat(money(((Map<String, Object>) desk.get("wallet")).get("balance"))).isEqualByComparingTo("37920");
        // W27: the Bursar may open the wallet lookup; the account owes nothing now, and the line says so
        assertThat((Map<String, Object>) desk.get("wallet")).containsEntry("lookUp", true).containsEntry("owing", false);
        assertThat(it.get(ItSupport.token("lecturer"), "/api/v1/nelfund/wallet-past/figures").getStatusCode().value()).isEqualTo(403);
        // Legacy Financial Reconciliation: each credited payment says what became of the student's credited money
        List<Map<String, Object>> credits = (List<Map<String, Object>>) (List<?>) it.getList(bursar, LEGACY + "?student=" + st).getBody();
        BigDecimal pastOwed = jdbc.sql("SELECT past_owed FROM finance.legacy_outstanding_wallet_use(ARRAY[CAST(:s AS uuid)])").param("s", st)
                .query(BigDecimal.class).optional().orElse(null);
        assertThat(credits).hasSize(2).allSatisfy(r -> assertThat(r).containsEntry("status", "CREDITED"));
        // W28: the figures are the student's, so they are on ONE credited row of the student (an export summing every row counted them twice)
        assertThat(credits.stream().filter(r -> r.containsKey("applied_to")).toList()).singleElement().satisfies(r -> {
            assertThat(String.valueOf(r.get("applied_to"))).contains(sA).contains(sB);
            assertThat(money(r.get("on_wallet"))).isEqualByComparingTo("37920");
            assertThat(money(r.get("wallet_applied"))).isEqualByComparingTo("150000");
            // the third field the desk shows: what the historical summary says is owed for past sessions, as the database reads it
            if (pastOwed == null) assertThat(r.get("past_owed")).isNull();
            else assertThat(money(r.get("past_owed"))).isEqualByComparingTo(pastOwed);
        });
    }

    /** the gate does not hold a student's own money back from a debt; the current session is paid through its own door */
    @Test
    void aGatedStudentPaysFromTheWalletAndTheCurrentSessionIsRoutedToItsOwnDoor() {
        UUID st = student("GATE");
        // the current session's second semester charged after it was paid: 10,000 owed now
        it.db(() -> jdbc.sql("INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code, semester) VALUES (:c, 'V795 IT levy', 10000, 300, :p, 2)")
                .param("c", cur).param("p", PROG).update());
        credited(st, sA, 70000, 1);
        String t = TestTokens.token(st, List.of("student"));
        ResponseEntity<Map> on = it.call(ItSupport.token("ict"), HttpMethod.PUT, "/api/v1/biodata-compliance/gate", Map.of("enabled", true, "reason", "WalletPastFeesIT: the gate on"));
        assertThat(on.getStatusCode().value()).as(String.valueOf(on.getBody())).isEqualTo(200);
        // held: the wallet page is the gate's, the payment from the wallet is not
        assertThat(it.get(t, "/api/v1/me/wallet").getBody().get("code")).isEqualTo("BIODATA_COMPLETION_REQUIRED");
        Map<String, Object> paid = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sA)));
        assertThat(money(((Map<String, Object>) paid.get("applied")).get("amount"))).isEqualByComparingTo("50000");
        // the current session through the same endpoint: finance.apply_wallet, the session's own position
        Map<String, Object> now = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", cur)));
        Map<String, Object> a = (Map<String, Object>) now.get("applied");
        assertThat(a).containsEntry("session", cur).containsEntry("door", "CURRENT");
        assertThat(money(a.get("amount"))).isEqualByComparingTo("10000");
        assertThat(money(a.get("outstandingLeft"))).isEqualByComparingTo("0");
        assertThat(jdbc.sql("SELECT purpose FROM finance.payment_reference WHERE reference = :r").param("r", String.valueOf(a.get("reference"))).query(String.class).single())
                .startsWith("School fees " + cur).doesNotContain("historical");
        // "Apply to all" with the 200 Level session left: it pays what the wallet still holds of it
        Map<String, Object> all = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet-all", Map.of()));
        assertThat(((List<Map<String, Object>>) all.get("applied"))).singleElement().satisfies(x -> {
            assertThat(x).containsEntry("session", sB);
            assertThat(money(x.get("amount"))).isEqualByComparingTo("10000");
            assertThat(money(x.get("outstandingLeft"))).isEqualByComparingTo("90000");
        });
        assertThat(balance(st)).isEqualByComparingTo("0");
    }

    /** the Bursary's door: one officer with a reason; another office refused; the Bursar's switch stops the student, not the Bursary */
    @Test
    void theStudentsAccountOfficerAppliesTheWalletWithAReasonAndTheSwitchStopsOnlyTheStudent() {
        UUID st = student("DESK");
        credited(st, sB, 120000, 1);
        String t = TestTokens.token(st, List.of("student"));
        String num = number(jdbc, st);

        // the lookup: the past sessions owed, the wallet by source, the door offered to the officer and not to the Registry
        Map<String, Object> look = ok(it.get(officer, u -> u.path("/api/v1/nelfund/student/statement").queryParam("number", num).build()));
        assertThat(look).containsEntry("canApplyPast", true);
        assertThat(money(((Map<String, Object>) look.get("pastFees")).get("owed"))).isEqualByComparingTo("150000");
        assertThat((List<Map<String, Object>>) look.get("balances")).anySatisfy(b -> assertThat(b).containsEntry("source_code", "LEGACY_OUTSTANDING"));
        assertThat(ok(it.get(ItSupport.token("registrar"), u -> u.path("/api/v1/nelfund/student/statement").queryParam("number", num).build()))).containsEntry("canApplyPast", false);

        // the switch: the historical fees settled with the Bursary — the student is refused, the officer is not
        it.db(() -> jdbc.sql("UPDATE finance.historical_setting SET online_payment = false WHERE id = 1").update());
        // W18: the lookup keeps the student's own block apart from the office's — the Bursary may apply what the student may not
        Map<String, Object> lookOff = ok(it.get(officer, u -> u.path("/api/v1/nelfund/student/statement").queryParam("number", num).build()));
        assertThat(lookOff).containsEntry("canApplyPast", true);
        assertThat((List<Map<String, Object>>) ((Map<String, Object>) lookOff.get("pastFees")).get("sessions")).allSatisfy(r -> {
            assertThat(r).containsEntry("studentBlock", "ONLINE_OFF").containsEntry("bursaryPayable", true);
            assertThat(r.get("block")).isNull();
            assertThat(money(r.get("usable"))).isPositive();
        });
        assertThat((Map<String, Object>) lookOff.get("pastFees")).containsEntry("onlinePayment", false).containsEntry("autoReach", true);
        ResponseEntity<Map> refused = it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sA));
        assertThat(refused.getStatusCode().value()).isEqualTo(422);
        assertThat(refused.getBody()).containsEntry("code", "HFA_ONLINE_OFF");

        // another office is refused; a short reason is refused; then the officer applies to the older session
        assertThat(it.call(ItSupport.token("lecturer"), HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                Map.of("number", num, "session", sA, "reason", "the student asked us to apply it")).getStatusCode().value()).isEqualTo(403);
        assertThat(it.call(ItSupport.token("registrar"), HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                Map.of("number", num, "session", sA, "reason", "the student asked us to apply it")).getStatusCode().value()).isEqualTo(403);
        ResponseEntity<Map> shortWhy = it.call(officer, HttpMethod.POST, "/api/v1/nelfund/student/apply-past", Map.of("number", num, "session", sA, "reason", "too short"));
        assertThat(shortWhy.getStatusCode().value()).isEqualTo(422);
        assertThat(shortWhy.getBody()).containsEntry("code", "WALLET_PAST_REASON");
        Map<String, Object> done = ok(it.call(officer, HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                Map.of("number", num, "session", sA, "reason", "The student asked at the Bursary counter to settle the 100 Level session")));
        Map<String, Object> applied = (Map<String, Object>) done.get("applied");
        assertThat(applied).containsEntry("session", sA).containsEntry("door", "HISTORICAL");
        assertThat(money(applied.get("amount"))).isEqualByComparingTo("50000");
        assertThat(money(((Map<String, Object>) ((Map<String, Object>) done.get("ledger")).get("pastFees")).get("owed"))).isEqualByComparingTo("100000");
        // W10: the summary worked out again after the Bursary's door committed
        assertThat(summaryOwed(st)).isEqualByComparingTo("100000");
        // a part of what is owed, as asked; more than is owed is refused
        ResponseEntity<Map> above = it.call(officer, HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                Map.of("number", num, "session", sB, "amount", 100001, "reason", "The student asked at the Bursary counter to settle the 200 Level session"));
        assertThat(above.getStatusCode().value()).isEqualTo(422);
        assertThat(above.getBody()).containsEntry("code", "HFA_PAY_AMOUNT");
        Map<String, Object> part = ok(it.call(officer, HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                Map.of("number", num, "session", sB, "amount", 30000, "reason", "The student asked at the Bursary counter to pay part of the 200 Level session")));
        assertThat(money(((Map<String, Object>) part.get("applied")).get("amount"))).isEqualByComparingTo("30000");
        assertThat(money(((Map<String, Object>) part.get("applied")).get("outstandingLeft"))).isEqualByComparingTo("70000");
        assertThat(balance(st)).isEqualByComparingTo("40000");
    }

    /** two presses at one instant, and a press against the Bursary's door and the job: the student's locks serialise them, the second reads
     *  what the first did, and the session is never paid twice nor above what it owes */
    @Test
    void pressesAtOneInstantPayASessionOnce() throws Exception {
        UUID st = student("RACE");
        credited(st, sB, 300000, 1);
        String t = TestTokens.token(st, List.of("student"));
        String num = number(jdbc, st);
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
            List<java.util.concurrent.Future<ResponseEntity<Map>>> presses = new ArrayList<>();
            for (int i = 0; i < 2; i++) {
                presses.add(pool.submit(() -> { go.await(); return it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sB)); }));
            }
            presses.add(pool.submit(() -> { go.await(); return it.call(officer, HttpMethod.POST, "/api/v1/nelfund/student/apply-past",
                    Map.of("number", num, "session", sB, "reason", "The student asked at the Bursary counter to settle the 200 Level session")); }));
            java.util.concurrent.Future<Map<String, Object>> job = pool.submit(() -> { go.await(); return watch.applyAll(); });
            go.countDown();
            List<ResponseEntity<Map>> answers = new ArrayList<>();
            for (var f : presses) answers.add(f.get(120, java.util.concurrent.TimeUnit.SECONDS));
            job.get(120, java.util.concurrent.TimeUnit.SECONDS);
            // the 200 Level session paid once, for what it owed; every press that came second was told nothing is owed
            assertThat(jdbc.sql("""
                    SELECT coalesce(sum(r.amount), 0) FROM finance.payment_reference r
                     WHERE r.student_id = :s AND r.session = :b AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL
                    """).param("s", st).param("b", sB).query(BigDecimal.class).single()).isEqualByComparingTo("100000");
            assertThat(answers.stream().filter(a -> a.getStatusCode().value() == 200).count()).isLessThanOrEqualTo(1);
            assertThat(answers).allSatisfy(a -> {
                if (a.getStatusCode().value() != 200) {
                    assertThat(a.getStatusCode().value()).as(String.valueOf(a.getBody())).isEqualTo(422);
                    assertThat(a.getBody().get("code")).isEqualTo("WALLET_PAST_NOTHING_OWED");
                }
            });
            // the money: the 100 Level session paid by the job (or not, if it ran first and found 200 Level paid alone) — never more than held
            BigDecimal paidAll = jdbc.sql("SELECT coalesce(sum(amount), 0) FROM finance.wallet_entry WHERE student_id = :s AND kind = 'APPLIED'").param("s", st).query(BigDecimal.class).single();
            assertThat(paidAll).isIn(new BigDecimal("100000.00"), new BigDecimal("150000.00"));
            assertThat(balance(st)).isEqualByComparingTo(new BigDecimal("300000").subtract(paidAll));
        } finally {
            pool.shutdownNow();
        }
    }

    /** the automatic use: with the Bursar's switch on, the student's own money pays the oldest session first; with it off, nothing */
    @Test
    void theAutomaticUsePaysTheOldestSessionFirstOnlyWhileTheSwitchIsOn() {
        UUID st = student("AUTO");
        credited(st, sB, 80000, 1);
        // off: the Bursar's switch (the policy) — nothing applied
        Map<String, Object> off = ok(it.call(bursar, HttpMethod.PUT, "/api/v1/nelfund/policy", Map.of("applyPastAuto", false)));
        assertThat(off).containsEntry("apply_past_auto", false);
        assertThat(ok(it.get(officer, "/api/v1/nelfund/policy"))).containsEntry("apply_past_auto", false);
        assertThat(it.call(officer, HttpMethod.PUT, "/api/v1/nelfund/policy", Map.of("applyPastAuto", true)).getStatusCode().value()).isEqualTo(403);
        Map<String, Object> idle = watch.applyAll();
        assertThat(idle.get("ran")).isEqualTo(true);
        assertThat(balance(st)).isEqualByComparingTo("80000");

        // on: the oldest session first (50,000), then the rest on the next (30,000 of 100,000)
        ok(it.call(bursar, HttpMethod.PUT, "/api/v1/nelfund/policy", Map.of("applyPastAuto", true)));
        Map<String, Object> run = watch.applyAll();
        assertThat(run.get("ran")).isEqualTo(true);
        assertThat(balance(st)).isEqualByComparingTo("0");
        assertThat(jdbc.sql("""
                SELECT r.session || '=' || r.amount::int FROM finance.payment_reference r
                 WHERE r.student_id = :s AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL ORDER BY r.session
                """).param("s", st).query(String.class).list()).containsExactly(sA + "=50000", sB + "=30000");
        assertThat(((Map<String, Long>) run.get("outcomes")).get("APPLIED")).isGreaterThanOrEqualTo(2L);
        // W10: the summary worked out again after the job's payments — the student no longer listed as owing
        assertThat(summaryOwed(st)).isEqualByComparingTo("70000");
        // a second run finds nothing to do for the student
        watch.applyAll();
        assertThat(jdbc.sql("SELECT count(*) FROM finance.payment_reference WHERE student_id = :s AND channel = 'NELFUND wallet'").param("s", st).query(Long.class).single()).isEqualTo(2L);

        // W21 (the owner's Q-E): a held oldest session stops the automatic use — the newer session is not paid first; once the hold ends both are
        UUID held = student("HELD");
        credited(held, sB, 200000, 1);
        UUID hold = it.db(() -> jdbc.sql("""
                INSERT INTO finance.wallet_retired_payment (payment_id, reference, student_id, session, amount, credit)
                VALUES (gen_random_uuid(), 'MOAUM-FEE-WPF-HOLD', :s, :a, 1, 1) RETURNING id
                """).param("s", held).param("a", sA).query(UUID.class).single());
        try {
            watch.applyAll();
            assertThat(balance(held)).isEqualByComparingTo("200000");
        } finally {
            it.db(() -> jdbc.sql("DELETE FROM finance.wallet_retired_payment WHERE id = :i").param("i", hold).update());
        }
        watch.applyAll();
        assertThat(balance(held)).isEqualByComparingTo("50000");
    }
    /** what the student's kept historical summary says is owed, read only when it is not stale (null: stale, or never worked out) */
    private BigDecimal summaryOwed(UUID st) {
        return jdbc.sql("""
                SELECT hs.outstanding FROM finance.historical_summary hs
                 WHERE hs.student_id = :s AND NOT EXISTS (SELECT 1 FROM finance.historical_stale x WHERE x.student_id = :s)
                """).param("s", st).query(BigDecimal.class).optional().orElse(null);
    }

    /** the current session charged 10,000 more after the student paid it */
    private void levy(int amount) {
        it.db(() -> jdbc.sql("INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code, semester) VALUES (:c, 'V795 IT levy', :a, 300, :p, 2)")
                .param("c", cur).param("a", amount).param("p", PROG).update());
    }

    /** the Bursary credits the wallet by hand from a source, for a session */
    private void creditBy(UUID st, String source, String session, long amount) {
        ok(it.call(bursar, HttpMethod.POST, "/api/v1/nelfund/credit",
                Map.of("number", number(jdbc, st), "session", session, "amount", amount, "reason", "WalletPastFeesIT " + source, "source", source)));
    }

    private ResponseEntity<Map> withdraw(String t, String session, long amount) {
        return it.call(t, HttpMethod.POST, "/api/v1/me/wallet/withdrawal",
                Map.of("session", session, "amount", amount, "bank", "Zenith", "accountNo", "0123 456 788", "accountName", "ZZWPF", "source", "LEGACY_OUTSTANDING"));
    }

    /** W1 (with W9's words): the refund's arrears are the whole historical account — from the page of an earlier session too, and again when
     *  the refund is approved; a refund is asked on a session of the calendar */
    @Test
    void theRefundWaitsOnTheWholeAccountWhateverThePageAndAgainAtApproval() {
        UUID st = student("REFUND");
        credited(st, sB, 187920, 1);
        String t = TestTokens.token(st, List.of("student"));
        // the earlier session's page: it owes nothing before itself, but the account owes 150,000 — nothing is refunded
        Map<String, Object> early = ok(it.get(t, "/api/v1/me/wallet?session=" + sA));
        Map<String, Object> elig = (Map<String, Object>) early.get("eligibility");
        assertThat(elig.get("eligible")).as(String.valueOf(elig)).isEqualTo(false);
        assertThat(String.valueOf(elig.get("reason"))).contains("150,000.00").contains("nothing is refunded until it is paid").doesNotContain("apply it");
        assertThat((List<Map<String, Object>>) elig.get("sources")).allSatisfy(x -> assertThat(money(x.get("refundable"))).isZero());
        assertThat(money(((Map<String, Object>) early.get("pastFees")).get("owed"))).isEqualByComparingTo("150000");
        ResponseEntity<Map> fromEarly = withdraw(t, sA, 10000);
        assertThat(fromEarly.getStatusCode().value()).as(String.valueOf(fromEarly.getBody())).isEqualTo(422);
        // a session that is no session: refused as such, by the API (not a session's shape) and by the database (not on the calendar)
        ResponseEntity<Map> garbled = withdraw(t, "this year", 10000);
        assertThat(garbled.getStatusCode().value()).isEqualTo(422);
        assertThat(garbled.getBody()).containsEntry("code", "WALLET_REFUND_SESSION");
        // a session of the right shape that the calendar does not hold: one of 1000/1001 to 1099/1100 that no row names — never a fixed one, because other tests
        // draw their own years at random (TransferCarryOverClearanceIT and PassedCarryOverIT draw from 1100 to 1700) and a calendar that held the fixed name
        // answered "owed" instead of "not a session", failing this test in one CI run in a few hundred
        String notOnTheCalendar = jdbc.sql("""
                SELECT c.name FROM (SELECT n || '/' || (n + 1) AS name FROM generate_series(1000, 1099) n) c
                 WHERE NOT EXISTS (SELECT 1 FROM policy.academic_session a WHERE a.name = c.name) ORDER BY c.name LIMIT 1
                """).query(String.class).single();
        ResponseEntity<Map> madeUp = withdraw(t, notOnTheCalendar, 10000);
        assertThat(madeUp.getStatusCode().value()).as(String.valueOf(madeUp.getBody())).isEqualTo(422);
        assertThat(madeUp.getBody()).containsEntry("code", "WALLET_REFUND_SESSION");

        // the past paid from the wallet: the rest refundable from the current page — asked for, then a past session charged more before the
        // Bursary approves: refused at approval, the account owes again
        ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet-all", null));
        assertThat(balance(st)).isEqualByComparingTo("37920");
        Map<String, Object> asked = ok(withdraw(t, cur, 10000));
        String id = String.valueOf(asked.get("id"));
        it.db(() -> jdbc.sql("INSERT INTO finance.fee_schedule (session, item, amount, level, programme_code, semester) VALUES (:a, 'V795 IT late levy', 20000, 100, :p, NULL)")
                .param("a", sA).param("p", PROG).update());
        ResponseEntity<Map> approve = it.call(bursar, HttpMethod.POST, "/api/v1/funding/withdrawals/" + id + "/approve", Map.of());
        assertThat(approve.getStatusCode().value()).as(String.valueOf(approve.getBody())).isEqualTo(422);
        assertThat(approve.getBody()).containsEntry("code", "WALLET_REFUND_NOT_AVAILABLE");
        // the current page sees the debt the late charge left (the refund asked is still awaiting the Bursary)
        assertThat(money(((Map<String, Object>) ok(it.get(t, "/api/v1/me/wallet")).get("pastFees")).get("owed"))).isEqualByComparingTo("20000");
    }

    /** W7, W15, W24, W30: the current session's Apply says what it may apply, answers what it applied, and waits for a payment on its way */
    @Test
    void theCurrentSessionsApplySaysWhatItMayApplyAndAPaymentOnItsWayStopsIt() {
        UUID st = student("APPLY");
        levy(10000);
        creditBy(st, "NELFUND", sA, 30000);        // the Fund's money for the 100 Level session: it pays that session only
        creditBy(st, "SCHOLARSHIP", cur, 5000);    // a grant for the current session: never an earlier one
        credited(st, sB, 4000, 1);                 // the student's own money: any session
        String t = TestTokens.token(st, List.of("student"));
        Map<String, Object> w = ok(it.get(t, "/api/v1/me/wallet"));
        assertThat(w).containsEntry("session", cur).containsEntry("sessionOnHistoricalAccount", false);
        assertThat(w.get("currentBlock")).isNull();   // a null is left out of the answer (spring.jackson.default-property-inclusion=non_null)
        assertThat(money(w.get("balance"))).isEqualByComparingTo("39000");
        assertThat(money(w.get("currentUsable"))).isEqualByComparingTo("9000");
        assertThat(w.get("currentWhyNot")).isEqualTo("ANOTHER_SESSION");
        // W24: what pays none of the past sessions owed, by source — the grant of the current session; the Fund's money pays the 100 Level row
        Map<String, Object> past = (Map<String, Object>) w.get("pastFees");
        assertThat((List<Map<String, Object>>) past.get("notForPast")).singleElement().satisfies(n -> {
            assertThat(n).containsEntry("sourceCode", "SCHOLARSHIP").containsEntry("why", "ANOTHER_SESSION");
            assertThat(money(n.get("amount"))).isEqualByComparingTo("5000");
        });
        // W7: the Apply answers what it applied — what the page said it may, not the whole balance
        Map<String, Object> done = ok(it.call(t, HttpMethod.POST, "/api/v1/me/wallet/apply", Map.of()));
        assertThat(money(done.get("applied"))).isEqualByComparingTo("9000");
        assertThat(String.valueOf(done.get("split"))).contains("LEGACY_OUTSTANDING 4000.00").contains("SCHOLARSHIP 5000.00");
        assertThat(money(done.get("balance"))).isEqualByComparingTo("30000");

        // W15: a card payment of the rest begun now: the wallet waits for it — on the page, on the card, and at the door
        creditBy(st, "SELF", cur, 2000);
        String ref = "MOAUM-FEE-WPF-GW-" + st.toString().substring(0, 8).toUpperCase();
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at)
                    VALUES (:s, :c, :r, 'School fees ' || :c, 1000, now() + interval '1 day')
                    """).param("s", st).param("c", cur).param("r", ref).update();
            return jdbc.sql("INSERT INTO finance.gateway_attempt (reference, gateway, kind, account_id, opened_at, checks) VALUES (:r, 'paystack', 'FEE', :s, now(), 0)")
                    .param("r", ref).param("s", st).update();
        });
        assertThat(ok(it.get(t, "/api/v1/me/wallet"))).containsEntry("currentBlock", "PAYMENT_IN_PROGRESS");
        Map<String, Object> card = (Map<String, Object>) ok(it.get(t, "/api/v1/me/outstanding-fees")).get("wallet");
        assertThat(((Map<String, Object>) card.get("blocks")).get(cur)).isEqualTo("PAYMENT_IN_PROGRESS");
        ResponseEntity<Map> waits = it.call(t, HttpMethod.POST, "/api/v1/me/wallet/apply", Map.of());
        assertThat(waits.getStatusCode().value()).as(String.valueOf(waits.getBody())).isEqualTo(422);
        assertThat(waits.getBody()).containsEntry("code", "WALLET_PAYMENT_IN_PROGRESS");
    }

    /** W13, W30: a graduate whose award session is the current one pays it among the sessions of the historical account */
    @Test
    void aGraduatesAwardSessionIsPaidAmongThePastSessions() {
        UUID st = student("GRAD");
        levy(10000);
        credited(st, sB, 20000, 1);
        it.db(() -> jdbc.sql("UPDATE people.student SET status = 'GRADUATED' WHERE id = :s").param("s", st).update());
        String t = TestTokens.token(st, List.of("student"));
        Map<String, Object> w = ok(it.get(t, "/api/v1/me/wallet"));
        assertThat(w).containsEntry("session", cur).containsEntry("sessionOnHistoricalAccount", true);
        assertThat(money(w.get("currentUsable"))).isZero();
        Map<String, Object> past = (Map<String, Object>) w.get("pastFees");
        assertThat(((List<Map<String, Object>>) past.get("sessions")).stream().map(r -> String.valueOf(r.get("session")))).containsExactly(sA, sB, cur);
        assertThat(money(past.get("owed"))).isEqualByComparingTo("160000");
        // the refund waits on the award session's debt as on any other (W1)
        assertThat(((Map<String, Object>) w.get("eligibility")).get("eligible")).isEqualTo(false);
        // the current-session door refuses it; the past door pays it
        ResponseEntity<Map> wrong = it.call(t, HttpMethod.POST, "/api/v1/me/wallet/apply", Map.of());
        assertThat(wrong.getStatusCode().value()).isEqualTo(422);
        assertThat(wrong.getBody()).containsEntry("code", "WALLET_PAST_USE_OUTSTANDING");
        Map<String, Object> paid = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", cur)));
        assertThat((Map<String, Object>) paid.get("applied")).containsEntry("door", "HISTORICAL");
        assertThat(money(((Map<String, Object>) paid.get("applied")).get("amount"))).isEqualByComparingTo("10000");
    }

    /** W17, W8: an empty wallet is not told its money cannot pay; the automatic use's words have the sources, the switch and the reach */
    @Test
    void anEmptyWalletIsNotToldItsMoneyCannotPayAndTheAutomaticUseSaysWhomItReaches() {
        UUID st = student("EMPTY");
        String t = TestTokens.token(st, List.of("student"));
        Map<String, Object> past = (Map<String, Object>) ok(it.get(t, "/api/v1/me/wallet")).get("pastFees");
        assertThat((List<Map<String, Object>>) past.get("sessions")).hasSize(2).allSatisfy(r -> assertThat(r.get("block")).isNull());
        assertThat(past).containsEntry("autoApply", true).containsEntry("onlinePayment", true).containsEntry("autoReach", true);
        assertThat((List<String>) past.get("autoSources")).containsExactlyInAnyOrder("LEGACY_OUTSTANDING", "OVERPAID");
        assertThat((List<?>) past.get("notForPast")).isEmpty();
        Map<String, Object> card = (Map<String, Object>) ok(it.get(t, "/api/v1/me/outstanding-fees")).get("wallet");
        assertThat(card).containsEntry("autoReach", true).containsEntry("onlinePayment", true);
        assertThat((Map<?, ?>) card.get("blocks")).isEmpty();
        // a deferred student: the automatic use does not reach them (the owner's Q-C) — the card, the page and the Bursary's lookup say so
        it.db(() -> jdbc.sql("UPDATE people.student SET status = 'DEFERRED' WHERE id = :s").param("s", st).update());
        assertThat((Map<String, Object>) ok(it.get(t, "/api/v1/me/outstanding-fees")).get("wallet")).containsEntry("autoReach", false);
        assertThat((Map<String, Object>) ok(it.get(t, "/api/v1/me/wallet")).get("pastFees")).containsEntry("autoReach", false);
        Map<String, Object> look = ok(it.get(officer, u -> u.path("/api/v1/nelfund/student/statement").queryParam("number", number(jdbc, st)).build()));
        assertThat((Map<String, Object>) look.get("pastFees")).containsEntry("autoReach", false);
    }

    /** W6: a reference drawn for more than the session owes now is neither offered nor taken to a gateway */
    @Test
    void aStaleReferenceIsNeitherOfferedNorPaid() {
        UUID st = student("STALE");
        String t = TestTokens.token(st, List.of("student"));
        String ref = String.valueOf(ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/references", Map.of("session", sB, "amount", 100000))).get("reference"));
        assertThat(rowsOf(ok(it.get(t, "/api/v1/me/outstanding-fees")), sB)).anySatisfy(r -> assertThat(r.get("reference")).isNotNull());
        assertThat(validate(ref)).contains("<Status>0</Status>");
        // 30,000 of the session paid another way (a payment at the bank recorded by the Bursary): the reference asks 100,000 of 70,000 owed
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no)
                VALUES (:s, :b, :r, 'School fees ' || :b || ' (historical)', 30000, now(), now(), gen_random_uuid(), 'Bank branch', :r)
                """).param("s", st).param("b", sB).param("r", "MOAUM-FEE-WPF-BK-" + st.toString().substring(0, 8).toUpperCase()).update());
        assertThat(rowsOf(ok(it.get(t, "/api/v1/me/outstanding-fees")), sB)).allSatisfy(r -> assertThat(r.get("reference")).isNull());
        assertThat((List<Map<String, Object>>) ok(it.get(t, "/api/v1/me/historical-fees")).get("open")).noneSatisfy(o -> assertThat(o).containsEntry("reference", ref));
        ResponseEntity<Map> checkout = it.call(t, HttpMethod.POST, "/api/v1/payments/checkout", Map.of("reference", ref));
        assertThat(checkout.getStatusCode().value()).as(String.valueOf(checkout.getBody())).isEqualTo(422);
        assertThat(checkout.getBody()).containsEntry("code", "HFA_REFERENCE_STALE");
        assertThat(validate(ref)).contains("<Status>1</Status>");
    }

    private String validate(String reference) {
        return org.springframework.web.client.RestClient.builder().baseUrl("http://localhost:" + port).defaultStatusHandler(x -> true, (q, r) -> { }).build()
                .post().uri("/api/v1/payments/paydirect/validate").contentType(org.springframework.http.MediaType.TEXT_XML)
                .body("<CustomerInformationRequest><CustReference>" + reference + "</CustReference></CustomerInformationRequest>").retrieve().body(String.class);
    }

    /** W3 (the owner's default Q-G): a payment confirmed after the wallet paid its session is held for the Bursary, which settles it */
    @Test
    void aPaymentArrivingAfterTheWalletPaidItsSessionIsHeldForTheBursary() {
        UUID st = student("LATE");
        credited(st, sB, 300000, 1);
        String t = TestTokens.token(st, List.of("student"));
        String ref = String.valueOf(ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/references", Map.of("session", sA, "amount", 50000))).get("reference"));
        ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet", Map.of("session", sA)));
        // the gateway's confirmation of the retired reference, late
        it.db(() -> {
            jdbc.sql("SELECT set_config('moaum.actor_office', 'bursar', true)").query().listOfRows();
            return jdbc.sql("SELECT finance.confirm_payment(:r, 'Paystack', 'WalletPastFeesIT: late')").param("r", ref).query(String.class).single();
        });
        List<Map<String, Object>> late = (List<Map<String, Object>>) (List<?>) it.getList(officer, "/api/v1/nelfund/wallet-past/late-payments").getBody();
        Map<String, Object> row = late.stream().filter(r -> ref.equals(r.get("reference"))).findFirst().orElseThrow();
        assertThat(row).containsEntry("session", sA).containsEntry("number", number(jdbc, st));
        assertThat(row.get("settledAt")).isNull();
        assertThat(money(row.get("amount"))).isEqualByComparingTo("50000");
        assertThat((List<?>) row.get("walletReferences")).isNotEmpty();
        assertThat(((Number) ok(it.get(bursar, "/api/v1/nelfund/wallet-past/figures")).get("latePayments")).intValue()).isGreaterThanOrEqualTo(1);
        String settle = "/api/v1/nelfund/wallet-past/late-payments/" + row.get("id") + "/settle";
        assertThat(it.call(ItSupport.token("lecturer"), HttpMethod.POST, settle, Map.of("note", "refunded by hand to the payer")).getStatusCode().value()).isEqualTo(403);
        ResponseEntity<Map> shortNote = it.call(officer, HttpMethod.POST, settle, Map.of("note", "done"));
        assertThat(shortNote.getStatusCode().value()).isEqualTo(422);
        assertThat(shortNote.getBody()).containsEntry("code", "WALLET_RETIRED_NOTE");
        Map<String, Object> settled = ok(it.call(officer, HttpMethod.POST, settle, Map.of("note", "Refunded by hand against " + ref)));
        assertThat(settled.get("settledAt")).isNotNull();
        assertThat(settled).containsEntry("settledOffice", "studentaccounts");
        ResponseEntity<Map> again = it.call(officer, HttpMethod.POST, settle, Map.of("note", "Refunded by hand against " + ref));
        assertThat(again.getStatusCode().value()).isEqualTo(422);
        assertThat(again.getBody()).containsEntry("code", "WALLET_RETIRED_DONE");
        assertThat(it.call(officer, HttpMethod.POST, "/api/v1/nelfund/wallet-past/late-payments/" + UUID.randomUUID() + "/settle",
                Map.of("note", "Refunded by hand to the payer")).getStatusCode().value()).isEqualTo(404);
    }

    /** W4: the reload of a session's old-portal records is marked complete by the Bursar */
    @Test
    void theReloadOfOldPortalRecordsIsMarkedCompleteByTheBursar() {
        it.db(() -> jdbc.sql("INSERT INTO finance.legacy_reload_pending (session, records) VALUES (:a, 3)").param("a", sA).update());
        List<Map<String, Object>> open = (List<Map<String, Object>>) (List<?>) it.getList(officer, "/api/v1/finance/legacy-fees/reload-pending").getBody();
        assertThat(open).anySatisfy(r -> {
            assertThat(r).containsEntry("session", sA).containsEntry("records", 3);
            assertThat(r.get("clearedAt")).isNull();
        });
        String done = "/api/v1/finance/legacy-fees/reload-done";
        assertThat(it.call(officer, HttpMethod.POST, done, Map.of("session", sA, "note", "the export was loaded again")).getStatusCode().value()).isEqualTo(403);
        ResponseEntity<Map> shortNote = it.call(bursar, HttpMethod.POST, done, Map.of("session", sA, "note", "ok"));
        assertThat(shortNote.getStatusCode().value()).isEqualTo(422);
        assertThat(shortNote.getBody()).containsEntry("code", "LEGACY_RELOAD_NOTE");
        Map<String, Object> cleared = ok(it.call(bursar, HttpMethod.POST, done, Map.of("session", sA, "note", "The export was loaded again and counted")));
        assertThat(cleared).containsEntry("session", sA).containsEntry("clearedOffice", "bursar");
        assertThat(cleared.get("clearedAt")).isNotNull();
        ResponseEntity<Map> none = it.call(bursar, HttpMethod.POST, done, Map.of("session", sA, "note", "The export was loaded again and counted"));
        assertThat(none.getStatusCode().value()).isEqualTo(422);
        assertThat(none.getBody()).containsEntry("code", "LEGACY_RELOAD_NONE");
    }

    /** W16: "Apply to all" never answers an error once a session is paid — a later refusal of any kind is said in skipped */
    @Test
    void applyToAllNeverAnswersAnErrorAfterASessionIsPaid() {
        UUID st = student("PART");
        levy(10000);
        credited(st, sB, 300000, 1);
        String t = TestTokens.token(st, List.of("student"));
        // the current session's payment refused by the database in words of no code (a made-up refusal of this student's alone)
        String fn = "zz_wpf_refuse_" + st.toString().substring(0, 8);
        it.db(() -> {
            jdbc.sql("CREATE FUNCTION public." + fn + "() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN "
                    + "IF NEW.student_id = '" + st + "' AND NEW.session = '" + cur + "' AND NEW.purpose NOT LIKE '%(historical)' THEN "
                    + "RAISE EXCEPTION 'the bank is closed today'; END IF; RETURN NEW; END $f$").update();
            return jdbc.sql("CREATE TRIGGER " + fn + " BEFORE INSERT ON finance.payment_reference FOR EACH ROW EXECUTE FUNCTION public." + fn + "()").update();
        });
        try {
            Map<String, Object> all = ok(it.call(t, HttpMethod.POST, "/api/v1/me/outstanding-fees/wallet-all", null));
            assertThat(((List<Map<String, Object>>) all.get("applied")).stream().map(a -> String.valueOf(a.get("session")))).containsExactly(sA, sB);
            assertThat(money(all.get("appliedTotal"))).isEqualByComparingTo("150000");
            assertThat((List<Map<String, Object>>) all.get("skipped")).singleElement().satisfies(x -> {
                assertThat(x).containsEntry("session", cur).containsEntry("code", "DATABASE_REFUSED");
                assertThat(String.valueOf(x.get("detail"))).contains("the bank is closed today");
            });
            assertThat(all).containsKey("rows");
        } finally {
            it.db(() -> {
                jdbc.sql("DROP TRIGGER IF EXISTS " + fn + " ON finance.payment_reference").update();
                return jdbc.sql("DROP FUNCTION IF EXISTS public." + fn + "()").update();
            });
        }
        assertThat(balance(st)).isEqualByComparingTo("150000");
    }

    /** W5: the job pays one session a transaction — while it waits on the newer session, the older one's payment has committed and a
     *  collections import confirming a newer session's reference before an older one's goes through instead of meeting it in a circle */
    @Test
    void theJobPaysOneSessionATransactionSoACollectionsImportPassesIt() throws Exception {
        UUID x = student("JOB");
        credited(x, sB, 300000, 1);
        UUID y = student("IMP");
        String rB = "MOAUM-FEE-WPF-IB-" + y.toString().substring(0, 8).toUpperCase();
        String rA = "MOAUM-FEE-WPF-IA-" + y.toString().substring(0, 8).toUpperCase();
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (student_id, session, reference, purpose, amount, expires_at) VALUES
                    (:y, :b, :rb, 'School fees ' || :b || ' (historical)', 1000, now() + interval '1 day'),
                    (:y, :a, :ra, 'School fees ' || :a || ' (historical)', 1000, now() + interval '1 day')
                """).param("y", y).param("b", sB).param("a", sA).param("rb", rB).param("ra", rA).update());
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.sql.Connection hold = dataSource.getConnection();
        try {
            // another transaction holds the job's lock of the NEWER session: the job pays the older one, then waits
            hold.setAutoCommit(false);
            try (var ps = hold.prepareStatement("SELECT pg_advisory_xact_lock(hashtext('overpay:' || ? || ':' || ?))")) {
                ps.setString(1, x.toString());
                ps.setString(2, sB);
                ps.execute();
            }
            java.util.concurrent.Future<Map<String, Object>> job = pool.submit(() -> watch.applyAll());
            long until = System.currentTimeMillis() + 60_000;
            while (System.currentTimeMillis() < until && jdbc.sql("""
                    SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND wait_event = 'advisory' AND query LIKE '%apply_wallet_outstanding_auto%'
                    """).query(Long.class).single() == 0) {
                Thread.sleep(100);
            }
            assertThat(job.isDone()).as("the job waits on the newer session").isFalse();
            // the older session's payment has committed already: one session a transaction
            assertThat(jdbc.sql("SELECT count(*) FROM finance.payment_reference WHERE student_id = :s AND session = :a AND channel = 'NELFUND wallet' AND confirmed_at IS NOT NULL")
                    .param("s", x).param("a", sA).query(Long.class).single()).isEqualTo(1L);
            // the report: the newer session's reference first, then the older one's — it goes through while the job waits
            java.util.concurrent.Future<ResponseEntity<Map>> imp = pool.submit(() -> it.call(bursar, HttpMethod.POST, "/api/v1/payments/paydirect/import", Map.of("rows", List.of(
                    Map.of("prn", rB, "amount", 1000, "rrn", "WPF-RRN-B-" + y.toString().substring(0, 8)),
                    Map.of("prn", rA, "amount", 1000, "rrn", "WPF-RRN-A-" + y.toString().substring(0, 8))))));
            ResponseEntity<Map> report = imp.get(30, java.util.concurrent.TimeUnit.SECONDS);
            assertThat(report.getStatusCode().value()).as(String.valueOf(report.getBody())).isEqualTo(200);
            assertThat(jdbc.sql("SELECT count(*) FROM finance.payment_reference WHERE reference IN (:a, :b) AND confirmed_at IS NOT NULL").param("a", rA).param("b", rB)
                    .query(Long.class).single()).isEqualTo(2L);
            hold.rollback();
            job.get(60, java.util.concurrent.TimeUnit.SECONDS);
            assertThat(jdbc.sql("""
                    SELECT r.session || '=' || r.amount::int FROM finance.payment_reference r
                     WHERE r.student_id = :s AND r.channel = 'NELFUND wallet' AND r.confirmed_at IS NOT NULL ORDER BY r.session
                    """).param("s", x).query(String.class).list()).containsExactly(sA + "=50000", sB + "=100000");
        } finally {
            try { hold.rollback(); } catch (java.sql.SQLException ignored) { }
            hold.close();
            pool.shutdownNow();
        }
    }
}
