package ng.edu.moaum.portal.wallet;

import java.math.BigDecimal;
import java.sql.Types;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import ng.edu.moaum.portal.shared.Sessions;

@Repository
class WalletRepository {

    private final JdbcClient jdbc;

    WalletRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    String currentSession() {
        return jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElseGet(Sessions::byDate);
    }

    /** V795: the session the student stands in on their own calendar (people.student_current_session: a postgraduate student's School of
     *  Postgraduate Studies session, a CCE student's Centre session, an MBBS student's own), the University's when it names none */
    String studentSession(UUID student) {
        return jdbc.sql("SELECT people.student_current_session(:s)").param("s", student).query(String.class).optional().orElseGet(this::currentSession);
    }

    /* ── V795: wallet money settles the outstanding school fees of past sessions ── */

    /** V795: each session the historical account says is owed, oldest first, with what the wallet may pay of it and what stops it now
     *  (finance.wallet_past_payable: one historical_account read — a page open, never a list). V795 (W30): given the page's session, its row
     *  is there whenever it is on the account, owed or not ({@code periods} > 0) — the page
     *  reads whether its session is paid through the historical account from this one read; {@code bursary_payable}: the Bursary's door may */
    List<Map<String, Object>> pastPayable(UUID student, String session) {
        return jdbc.sql("SELECT session, owed, usable, payable, bursary_payable, block, periods FROM finance.wallet_past_payable(:s, :n)")
                .param("s", student).param("n", session, Types.VARCHAR).query().listOfRows();
    }

    /** V795: the wallet's money that may pay one session's school fees, source by source (finance.wallet_usable), with what it holds and why a
     *  source gives less */
    List<Map<String, Object>> usable(UUID student, String session) {
        return jdbc.sql("SELECT source_code, source_name, nature, available, usable, why_not FROM finance.wallet_usable(:s, :n)")
                .param("s", student).param("n", session).query().listOfRows();
    }

    /** V795 (W15): whether a payment of the session's school fees is on its way (finance.wallet_payment_on_its_way) */
    boolean paymentOnItsWay(UUID student, String session) {
        return Boolean.TRUE.equals(jdbc.sql("SELECT finance.wallet_payment_on_its_way(:s, :n)").param("s", student).param("n", session)
                .query(Boolean.class).single());
    }

    /** V795 (W8): the automatic use's switch, its sources ("LEGACY_OUTSTANDING,OVERPAID"), the historical online payment, and whether the
     *  automatic use reaches this student at all (finance.wallet_past_auto_reach) — one cheap read */
    Map<String, Object> pastAuto(UUID student) {
        return jdbc.sql("""
                SELECT ws.apply_past_auto AS auto, array_to_string(ws.apply_past_sources, ',') AS sources,
                       coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) AS online,
                       finance.wallet_past_auto_reach(:s) AS reach
                  FROM finance.wallet_setting ws WHERE ws.one
                """).param("s", student).query().listOfRows().stream().findFirst().orElse(Map.of());
    }

    /** V795 (W10): the student's historical summary worked out again after a wallet payment of past fees committed */
    Integer pastRefresh(UUID student) {
        return jdbc.sql("SELECT finance.wallet_past_refresh(:s)").param("s", student).query(Integer.class).single();
    }

    /** V795 (W7): what a wallet payment of the current session applied — the confirmed reference's amount — and its split by source */
    Map<String, Object> appliedOf(String reference) {
        return jdbc.sql("""
                SELECT r.amount,
                       (SELECT string_agg(x.source_code || ' ' || to_char(x.amount, 'FM999999999990.00'), '; ' ORDER BY x.source_code)
                          FROM (SELECT e.source_code, sum(e.amount) AS amount FROM finance.wallet_entry e
                                 WHERE e.reference = r.reference AND e.kind = 'APPLIED' GROUP BY e.source_code) x) AS split
                  FROM finance.payment_reference r WHERE r.reference = :r
                """).param("r", reference).query().listOfRows().stream().findFirst().orElse(Map.of());
    }

    /** V795 (W3): the school-fee payments received after the wallet had paid their session (finance.wallet_retired_payment), open first */
    List<Map<String, Object>> latePayments(boolean openOnly) {
        return jdbc.sql("""
                SELECT t.id, t.reference, t.student_id AS "studentId", coalesce(s.matric_no, s.admission_no) AS number,
                       s.surname || ', ' || s.other_names AS name, t.session, t.amount, t.credit, t.wallet_references AS "walletReferences",
                       t.found_at AS "foundAt", t.settled_at AS "settledAt", t.settled_by AS "settledBy", t.settled_office AS "settledOffice",
                       t.settle_note AS "settleNote"
                  FROM finance.wallet_retired_payment t LEFT JOIN people.student s ON s.id = t.student_id
                 WHERE NOT :open OR t.settled_at IS NULL
                 ORDER BY t.settled_at IS NOT NULL, t.found_at DESC
                 LIMIT 500
                """).param("open", openOnly).query().listOfRows().stream().map(WalletRepository::withArrays).toList();
    }

    Map<String, Object> latePayment(UUID id) {
        return jdbc.sql("""
                SELECT t.id, t.reference, t.student_id AS "studentId", coalesce(s.matric_no, s.admission_no) AS number,
                       s.surname || ', ' || s.other_names AS name, t.session, t.amount, t.credit, t.wallet_references AS "walletReferences",
                       t.found_at AS "foundAt", t.settled_at AS "settledAt", t.settled_by AS "settledBy", t.settled_office AS "settledOffice",
                       t.settle_note AS "settleNote"
                  FROM finance.wallet_retired_payment t LEFT JOIN people.student s ON s.id = t.student_id
                 WHERE t.id = :id
                """).param("id", id).query().listOfRows().stream().map(WalletRepository::withArrays).findFirst().orElseThrow();
    }

    boolean latePaymentExists(UUID id) {
        return Boolean.TRUE.equals(jdbc.sql("SELECT EXISTS (SELECT 1 FROM finance.wallet_retired_payment WHERE id = :id)").param("id", id).query(Boolean.class).single());
    }

    void settleLatePayment(UUID id, String note) {
        jdbc.sql("SELECT (finance.wallet_retired_payment_settle(:id, :n)).id").param("id", id).param("n", note, Types.VARCHAR).query().listOfRows();
    }

    /** a text[] column as a JSON list */
    private static Map<String, Object> withArrays(Map<String, Object> row) {
        Map<String, Object> m = new java.util.LinkedHashMap<>(row);
        if (m.get("walletReferences") instanceof java.sql.Array a) {
            try {
                m.put("walletReferences", List.of((Object[]) a.getArray()));
            } catch (java.sql.SQLException e) {
                m.put("walletReferences", List.of());
            }
        }
        return m;
    }

    /** V795: the Bursary's door — the wallet applied to a past session's school fees by one officer, with a reason
     *  (finance.apply_wallet_outstanding, 'BURSARY'): what was applied, the reference, its receipt, what the session still owes */
    Map<String, Object> applyPast(UUID student, String session, BigDecimal amount, String reason) {
        return jdbc.sql("SELECT applied, reference, receipt_no, outstanding_left, split FROM finance.apply_wallet_outstanding(:s, :n, :a, 'BURSARY', :r)")
                .param("s", student).param("n", session).param("a", amount, Types.NUMERIC).param("r", reason).query().singleRow();
    }

    /** V795: the dashboards' tile — the students whose own money sits on the wallet while the historical summary says past fees are owed, and
     *  what the wallet has paid of past sessions' fees (finance.wallet_past_figures: one grouped pass), with the Bursar's switch */
    Map<String, Object> pastFigures() {
        return jdbc.sql("""
                SELECT f.holders, f.own_money, f.applied_past, f.applied_payments, f.applied_students, f.stale_holders, f.auto_money,
                       (SELECT apply_past_auto FROM finance.wallet_setting WHERE one) AS auto_apply,
                       (SELECT array_to_string(apply_past_sources, ',') FROM finance.wallet_setting WHERE one) AS auto_sources,
                       coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) AS online_payment,
                       (SELECT count(*)::int FROM finance.wallet_retired_payment t WHERE t.settled_at IS NULL) AS late_payments
                  FROM finance.wallet_past_figures() f
                """).query().singleRow();
    }

    /* ── the student ── */

    BigDecimal balance(UUID student) {
        return jdbc.sql("SELECT finance.wallet_balance(:s)").param("s", student).query(BigDecimal.class).single();
    }

    List<Map<String, Object>> statement(UUID student) {
        return jdbc.sql("SELECT * FROM finance.wallet_statement(:s)").param("s", student).query().listOfRows();
    }

    /** V327: the wallet by source — credited, applied, reversed, refunded, held for a pending refund, available */
    List<Map<String, Object>> balances(UUID student) {
        return jdbc.sql("SELECT * FROM finance.wallet_balances(:s)").param("s", student).query().listOfRows();
    }

    List<Map<String, Object>> balancesSession(UUID student, String session) {
        return jdbc.sql("SELECT * FROM finance.wallet_balances_session(:s, :n)").param("s", student).param("n", session).query().listOfRows();
    }

    /** V327: whether a top-up is allowed for the session and why not otherwise, with the whole calculation */
    Map<String, Object> topupEligibility(UUID student, String session) {
        return jdbc.sql("SELECT * FROM finance.topup_eligibility(:s, :n)").param("s", student).param("n", session).query().singleRow();
    }

    /** V327: the policy the Bursar keeps */
    /** V795: and the automatic use of the student's own money on past fees — the switch and the sources it may use */
    private static final String POLICY_COLUMNS = "apply_order::text AS apply_order, topup_over_shortfall, refund_natures::text AS refund_natures, "
            + "apply_past_auto, apply_past_sources::text AS apply_past_sources, updated_at, updated_office, "
            // V795 (W8): the historical fees' online payment, which stops the student's press and the automatic use (read here, set on its desk)
            + "coalesce((SELECT h.online_payment FROM finance.historical_setting h WHERE h.id = 1), false) AS online_payment";

    Map<String, Object> policy() {
        return jdbc.sql("SELECT " + POLICY_COLUMNS + " FROM finance.wallet_setting WHERE one").query().singleRow();
    }

    Map<String, Object> setPolicy(String order, Boolean over, String refund) {
        return jdbc.sql("SELECT " + POLICY_COLUMNS + " FROM finance.set_wallet_policy(CASE WHEN :o::text IS NULL THEN NULL ELSE string_to_array(:o, ',') END, :v, CASE WHEN :r::text IS NULL THEN NULL ELSE string_to_array(:r, ',') END)")
                .param("o", order, Types.VARCHAR).param("v", over, Types.BOOLEAN).param("r", refund, Types.VARCHAR).query().singleRow();
    }

    /** V795: the Bursar turns the automatic use of the student's own money on past fees on or off, and names its sources (of LEGACY_OUTSTANDING
     *  and OVERPAID; null leaves either as it is: finance.set_wallet_past_policy) */
    Map<String, Object> setPastPolicy(Boolean on, String sources) {
        return jdbc.sql("SELECT " + POLICY_COLUMNS + " FROM finance.set_wallet_past_policy(:on, CASE WHEN :src::text IS NULL THEN NULL ELSE string_to_array(:src, ',') END)")
                .param("on", on, Types.BOOLEAN).param("src", sources, Types.VARCHAR).query().singleRow();
    }

    /** V327: the Bursary's figures over the funded population of a session */
    Map<String, Object> figures(String session) {
        return jdbc.sql("SELECT * FROM finance.nelfund_desk_figures(:n)").param("n", session).query().singleRow();
    }

    List<Map<String, Object>> studentRows(String session, String q, String filter, int limit, int offset) {
        return jdbc.sql("SELECT * FROM finance.nelfund_student_rows(:n, :q, :f) LIMIT :l OFFSET :o")
                .param("n", session).param("q", q, Types.VARCHAR).param("f", filter, Types.VARCHAR).param("l", limit).param("o", offset).query().listOfRows();
    }

    long studentRowCount(String session, String q, String filter) {
        return jdbc.sql("SELECT count(*) FROM finance.nelfund_student_rows(:n, :q, :f)")
                .param("n", session).param("q", q, Types.VARCHAR).param("f", filter, Types.VARCHAR).query(Long.class).single();
    }

    Map<String, Object> position(UUID student, String session) {
        return jdbc.sql("SELECT * FROM finance.position(:s, :n)").param("s", student).param("n", session).query().singleRow();
    }

    Optional<Map<String, Object>> status(UUID student) {
        return jdbc.sql("""
                SELECT n.session, n.number, n.state, n.reason, n.correctable, n.loaded_at FROM finance.nelfund_status n
                 WHERE n.student_id = :s ORDER BY n.loaded_at DESC LIMIT 1
                """).param("s", student).query().listOfRows().stream().findFirst();
    }

    String apply(UUID student, String session, BigDecimal amount) {
        return jdbc.sql("SELECT finance.apply_wallet(:s, :n, :a)").param("s", student).param("n", session).param("a", amount, Types.NUMERIC).query(String.class).single();
    }

    /** V714: what the wallet owes (a credit moved to its owner after it was used, V710), the swap that left it so, and a reference to pay
     *  it that is still open */
    Map<String, Object> owed(UUID student) {
        return jdbc.sql("SELECT * FROM finance.wallet_owed(:s)").param("s", student).query().singleRow();
    }

    /** V714: the student's reference to pay what the wallet owes; confirmed, it credits the wallet (a top-up) */
    Map<String, Object> owedReference(UUID student) {
        return jdbc.sql("SELECT * FROM finance.wallet_debt_reference(:s)").param("s", student).query().singleRow();
    }

    String topup(UUID student, String session, BigDecimal amount) {
        return jdbc.sql("SELECT finance.wallet_topup_reference(:s, :n, :a)").param("s", student).param("n", session).param("a", amount).query(String.class).single();
    }

    UUID creditWallet(UUID student, String session, BigDecimal amount, String reason, String source) {
        return jdbc.sql("SELECT finance.credit_wallet(:s, :n, :a, :r, :src)")
                .param("s", student).param("n", session).param("a", amount).param("r", reason)
                .param("src", source, Types.VARCHAR)
                .query(UUID.class).single();
    }

    Map<String, Object> resetWallet(UUID student) {
        return jdbc.sql("SELECT * FROM finance.reset_wallet(:s)").param("s", student).query().singleRow();
    }

    /* ── sources of funding (a setting) ── */

    List<Map<String, Object>> sources() {
        return jdbc.sql("SELECT code, name, nature, sponsor, account, active, note, sort FROM finance.funding_source ORDER BY sort, name")
                .query().listOfRows();
    }

    Map<String, Object> upsertSource(String code, String name, String nature, String sponsor, String account,
                                     boolean active, String note, Integer sort) {
        return jdbc.sql("SELECT * FROM finance.upsert_funding_source(:c, :n, :na, :sp, :ac, :ok, :no, :so)")
                .param("c", code).param("n", name).param("na", nature).param("sp", sponsor, Types.VARCHAR)
                .param("ac", account, Types.VARCHAR).param("ok", active).param("no", note, Types.VARCHAR)
                .param("so", sort, Types.INTEGER).query().singleRow();
    }

    /* ── withdrawing the wallet to a bank account ── */

    Map<String, Object> eligibility(UUID student, String session) {
        return jdbc.sql("SELECT * FROM finance.withdrawal_eligibility(:s, :n)").param("s", student).param("n", session).query().singleRow();
    }

    /** V795: the refund's eligibility given what the historical account owes before the session (read once by the page, wallet_past_payable) */
    Map<String, Object> eligibilityWith(UUID student, String session, BigDecimal pastOwed, List<String> pastSessions) {
        return jdbc.sql("SELECT * FROM finance.withdrawal_eligibility_with(:s, :n, :o, string_to_array(:ps, ','))").param("s", student).param("n", session)
                .param("o", pastOwed).param("ps", String.join(",", pastSessions)).query().singleRow();
    }

    /** V795: what each source may give back as a refund now, given what the historical account owes before the session */
    List<Map<String, Object>> withdrawalSourcesWith(UUID student, String session, BigDecimal pastOwed, List<String> pastSessions) {
        return jdbc.sql("SELECT source_code AS code, source_name AS name, nature, refundable FROM finance.withdrawal_sources_with(:s, :n, :o, string_to_array(:ps, ','))")
                .param("s", student).param("n", session).param("o", pastOwed).param("ps", String.join(",", pastSessions)).query().listOfRows();
    }

    /** V781: what each source of the wallet may give back as a refund now — the page's figure for each, which the server never exceeds
     *  (finance.withdrawal_sources: empty unless the session's fees are cleared with nothing in arrears; overpaid school fees over every
     *  session, less what a decision above the excess owes the session's fees) */
    List<Map<String, Object>> withdrawalSources(UUID student, String session) {
        return jdbc.sql("SELECT source_code AS code, source_name AS name, nature, refundable FROM finance.withdrawal_sources(:s, :n)")
                .param("s", student).param("n", session).query().listOfRows();
    }

    /** V781: the wallet's own money from an overpayment (OVERPAID credited, less applied, reversed and refunded, less a refund of it pending) */
    BigDecimal overpaidMoney(UUID student) {
        return jdbc.sql("SELECT finance.overpaid_wallet_money(:s)").param("s", student).query(BigDecimal.class).single();
    }

    /** V781: the part of that money kept back from a refund because a decision above the excess owes it back to the session's fees */
    BigDecimal overpaidKeptBack(UUID student) {
        return jdbc.sql("SELECT finance.overpaid_kept_back(:s)").param("s", student).query(BigDecimal.class).single();
    }

    Map<String, Object> requestWithdrawal(UUID student, String session, BigDecimal amount, String bank, String acctNo, String acctName, String source) {
        return jdbc.sql("SELECT * FROM finance.request_withdrawal(:s, :n, :a, :b, :no, :nm, :src)")
                .param("s", student).param("n", session).param("a", amount, Types.NUMERIC)
                .param("b", bank).param("no", acctNo).param("nm", acctName).param("src", source, Types.VARCHAR).query().singleRow();
    }

    Optional<Map<String, Object>> myWithdrawal(UUID student) {
        return jdbc.sql("""
                SELECT id, session, amount, coalesce(source_code, 'NELFUND') AS source_code, bank_name, account_no, account_name, state, reason,
                       requested_at, decided_at, paid_at, paid_ref, paid_on::text AS paid_on
                  FROM finance.wallet_withdrawal WHERE student_id = :s ORDER BY requested_at DESC LIMIT 1
                """).param("s", student).query().listOfRows().stream().findFirst();
    }

    List<Map<String, Object>> withdrawalQueue(String session) {
        return jdbc.sql("SELECT * FROM finance.withdrawal_queue(:n)").param("n", session, Types.VARCHAR).query().listOfRows();
    }

    void approveWithdrawal(UUID id) {
        jdbc.sql("SELECT finance.approve_withdrawal(:i)").param("i", id).query().singleRow();
    }

    void rejectWithdrawal(UUID id, String why) {
        jdbc.sql("SELECT finance.reject_withdrawal(:i, :w)").param("i", id).param("w", why).query().singleRow();
    }

    /** V540: with the bank transfer reference and the date the money left */
    void payWithdrawal(UUID id, String ref, LocalDate paidOn) {
        jdbc.sql("SELECT finance.pay_withdrawal(:i, :r, :d)").param("i", id).param("r", ref, Types.VARCHAR).param("d", paidOn).query().singleRow();
    }

    /* ── the reports ── */

    List<Map<String, Object>> fundingSummary(String session) {
        return jdbc.sql("SELECT * FROM finance.funding_summary(:n)").param("n", session, Types.VARCHAR).query().listOfRows();
    }

    Map<String, Object> cashflow(String session) {
        return jdbc.sql("SELECT * FROM finance.wallet_cashflow(:n)").param("n", session, Types.VARCHAR).query().singleRow();
    }

    /* ── the Bursary ── */

    Map<String, Object> tiles(String session) {
        return jdbc.sql("""
                SELECT (SELECT coalesce(sum(amount), 0) FROM finance.nelfund_batch WHERE session = :n) AS received,
                       (SELECT count(*) FROM finance.nelfund_batch WHERE session = :n) AS batches,
                       (SELECT coalesce(sum(r.amount), 0) FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id WHERE b.session = :n AND r.state = 'MATCHED') AS allocated,
                       (SELECT coalesce(sum(r.amount), 0) FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id WHERE b.session = :n AND r.state = 'UNMATCHED') AS unallocated,
                       (SELECT count(*) FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id WHERE b.session = :n AND r.state = 'UNMATCHED') AS unmatched_rows,
                       (SELECT coalesce(sum(r.amount), 0) FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id WHERE b.session = :n AND r.state = 'REVERSED') AS reversed,
                       (SELECT count(DISTINCT r.student_id) FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id WHERE b.session = :n AND r.state = 'MATCHED') AS students
                """).param("n", session).query().singleRow();
    }

    List<Map<String, Object>> batches(String session) {
        return jdbc.sql("""
                SELECT b.id, b.ref, b.received_on, b.amount, b.rows_read, b.note, b.loaded_at,
                       count(*) FILTER (WHERE r.state = 'MATCHED') AS matched,
                       count(*) FILTER (WHERE r.state = 'UNMATCHED') AS unmatched,
                       count(*) FILTER (WHERE r.state = 'REVERSED') AS reversed
                  FROM finance.nelfund_batch b LEFT JOIN finance.nelfund_row r ON r.batch_id = b.id
                 WHERE b.session = :n GROUP BY b.id ORDER BY b.received_on DESC, b.loaded_at DESC
                """).param("n", session).query().listOfRows();
    }

    List<Map<String, Object>> unmatched(String session) {
        return jdbc.sql("""
                SELECT r.id, r.matric_no, r.name_on_remit, r.amount, r.why, r.owner, b.ref AS batch_ref, b.received_on,
                       st.surname || ', ' || st.other_names AS student_name, st.status AS student_status
                  FROM finance.nelfund_row r JOIN finance.nelfund_batch b ON b.id = r.batch_id LEFT JOIN people.student st ON st.id = r.student_id
                 WHERE b.session = :n AND r.state = 'UNMATCHED' ORDER BY b.received_on, r.matric_no
                """).param("n", session).query().listOfRows();
    }

    Map<String, Object> load(String ref, String session, LocalDate received, String note, String rowsJson) {
        return jdbc.sql("SELECT * FROM finance.load_nelfund_batch(:r, :n, :d, :t, :j::jsonb)").param("r", ref).param("n", session)
                .param("d", received, Types.DATE).param("t", note, Types.VARCHAR).param("j", rowsJson).query().singleRow();
    }

    void match(UUID row, UUID student, String note) {
        jdbc.sql("SELECT finance.match_nelfund_row(:r, :s, :t)").param("r", row).param("s", student).param("t", note).query().singleRow();
    }

    void reverse(UUID row, String why) {
        jdbc.sql("SELECT finance.reverse_nelfund_row(:r, :w)").param("r", row).param("w", why).query().singleRow();
    }

    Optional<UUID> studentByNumber(String number) {
        return jdbc.sql("SELECT id FROM people.student WHERE upper(matric_no) = upper(:n) OR upper(admission_no) = upper(:n) LIMIT 1")
                .param("n", number).query(UUID.class).optional();
    }

    /** who the ledger belongs to, for the Bursary's lookup */
    Map<String, Object> studentHeader(UUID student) {
        return jdbc.sql("""
                SELECT s.id, s.surname || ', ' || s.other_names AS name, s.matric_no, s.admission_no, s.status,
                       coalesce(s.matric_no, s.admission_no) AS number
                  FROM people.student s WHERE s.id = :s
                """).param("s", student).query().singleRow();
    }

    Map<String, Object> statusTiles(String session) {
        return jdbc.sql("""
                SELECT count(*) AS applied, count(*) FILTER (WHERE state = 'APPROVED') AS approved,
                       count(*) FILTER (WHERE state = 'NOT_APPROVED') AS not_approved, count(*) FILTER (WHERE state = 'PENDING') AS pending,
                       count(*) FILTER (WHERE state = 'NOT_APPROVED' AND correctable) AS correctable
                  FROM finance.nelfund_status WHERE session = :n
                """).param("n", session).query().singleRow();
    }

    List<Map<String, Object>> refusals(String session) {
        return jdbc.sql("""
                SELECT coalesce(reason, 'No reason given by the Fund') AS reason, count(*) AS students, bool_or(correctable) AS correctable
                  FROM finance.nelfund_status WHERE session = :n AND state = 'NOT_APPROVED' GROUP BY reason ORDER BY count(*) DESC
                """).param("n", session).query().listOfRows();
    }

    Map<String, Object> loadStatus(String session, String rowsJson) {
        return jdbc.sql("SELECT * FROM finance.load_nelfund_status(:n, :j::jsonb)").param("n", session).param("j", rowsJson).query().singleRow();
    }
}
