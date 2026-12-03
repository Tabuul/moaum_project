package ng.edu.moaum.portal.wallet;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.databind.json.JsonMapper;

@Service
public class WalletService {

    private static final Logger LOG = LoggerFactory.getLogger(WalletService.class);

    private final WalletRepository repo;
    private final JsonMapper json = JsonMapper.builder().build();
    /** V795 (W14): the Bursary's door commits its payment in a transaction of its own before the ledger is read in another */
    private final TransactionTemplate tx;

    WalletService(WalletRepository repo, PlatformTransactionManager transactions) {
        this.repo = repo;
        this.tx = new TransactionTemplate(transactions);
    }

    private String session(String asked) {
        return asked == null || asked.isBlank() ? repo.currentSession() : asked;
    }

    /** V795: a student's page opens on the session the student stands in on their own calendar (a postgraduate, CCE or MBBS student's own),
     *  not the University's — the session their charge, the wallet's Apply and the refund's test are read for */
    private String sessionOf(UUID student, String asked) {
        return asked == null || asked.isBlank() ? repo.studentSession(student) : asked.trim();
    }

    private static BigDecimal money(Object o) {
        return o == null ? BigDecimal.ZERO : o instanceof BigDecimal b ? b : new BigDecimal(String.valueOf(o));
    }

    private static final BigDecimal KOBO = new BigDecimal("0.01");

    /**
     * V795: the sessions the historical account says are owed, oldest first (every one of them — the page's own session too when it is on the
     * account, a graduate's award session — W1, W13), each with what the wallet may pay of it now and what stops it
     * (finance.wallet_past_payable), the sum owed and what "Apply to all, oldest first" would place on them at most (WalletPastPlan, the
     * student's own money counted once). For the Bursary's door the Bursar's switch "settled with the Bursary" stops nothing: the Bursary
     * settles — the row keeps the student's own block as {@code studentBlock} and says whether the Bursary may apply it
     * ({@code bursaryPayable}, W18). {@code NOTHING_USABLE} only while the wallet holds money (W17: an empty wallet is not "money that may
     * not pay"); {@code notForPast} the money that pays none of these sessions, by source (W24); the automatic use's switch, its sources,
     * the historical online payment and whether it reaches this student (W8). {@code balances} is the page's own read of the wallet by source.
     */
    private Map<String, Object> pastFees(UUID student, List<Map<String, Object>> rows, boolean bursary, List<Map<String, Object>> balances) {
        BigDecimal balance = repo.balance(student);
        boolean holds = balance != null && balance.compareTo(KOBO) >= 0;
        BigDecimal owedAll = BigDecimal.ZERO;
        List<Map<String, Object>> sessions = new java.util.ArrayList<>();
        List<ng.edu.moaum.portal.shared.WalletPastPlan.Need> needs = new java.util.ArrayList<>();
        // W24: per source, what it may pay over the owed sessions, and why it may not pay one of them
        Map<String, BigDecimal> paysSomething = new LinkedHashMap<>();
        Map<String, String> whyNot = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) {
            BigDecimal owed = money(r.get("owed"));
            if (owed.compareTo(BigDecimal.ONE) < 0) continue;   // the page's own session read with nothing owed there (periods only)
            String ses = String.valueOf(r.get("session"));
            String dbBlock = r.get("block") == null ? null : String.valueOf(r.get("block"));
            String block = bursary && "ONLINE_OFF".equals(dbBlock) ? null : dbBlock;
            BigDecimal usable = money(r.get("usable")).min(owed).max(BigDecimal.ZERO);
            BigDecimal bound = BigDecimal.ZERO, own = BigDecimal.ZERO;
            if (holds) {
                for (Map<String, Object> u : repo.usable(student, ses)) {
                    String code = String.valueOf(u.get("source_code"));
                    BigDecimal amt = money(u.get("usable"));
                    String why = u.get("why_not") == null ? null : String.valueOf(u.get("why_not"));
                    if ("ANOTHER_SESSION".equals(why) || "UNKNOWN_ORIGIN".equals(why)) whyNot.putIfAbsent(code, why);
                    if (amt.signum() <= 0) continue;
                    paysSomething.merge(code, amt, BigDecimal::add);
                    if ("SELF".equals(String.valueOf(u.get("nature")))) own = own.add(amt); else bound = bound.add(amt);
                }
            }
            if (block == null && holds && usable.compareTo(KOBO) < 0) block = "NOTHING_USABLE";
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("session", ses);
            s.put("owed", owed);
            s.put("usable", usable);
            s.put("block", block);
            if (bursary) {
                s.put("studentBlock", dbBlock);
                s.put("bursaryPayable", Boolean.TRUE.equals(r.get("bursary_payable")) && usable.compareTo(KOBO) >= 0);
            }
            sessions.add(s);
            owedAll = owedAll.add(owed);
            needs.add(new ng.edu.moaum.portal.shared.WalletPastPlan.Need(ses, owed, bound, own, block != null));
        }
        // W24: the money that pays none of the owed sessions — a loan or a grant of another session, money whose origin is not known —
        // never what a refund request holds (free = available less held)
        List<Map<String, Object>> notForPast = new java.util.ArrayList<>();
        if (holds && !sessions.isEmpty()) {
            for (Map<String, Object> b : balances) {
                String code = String.valueOf(b.get("source_code"));
                String why = whyNot.get(code);
                if (why == null) continue;
                BigDecimal free = money(b.get("available")).subtract(money(b.get("held"))).max(BigDecimal.ZERO);
                BigDecimal left = free.subtract(paysSomething.getOrDefault(code, BigDecimal.ZERO));
                if (left.compareTo(KOBO) < 0) continue;
                Map<String, Object> n = new LinkedHashMap<>();
                n.put("sourceCode", code);
                n.put("sourceName", b.get("source_name"));
                n.put("nature", b.get("nature"));
                n.put("amount", left.setScale(2, java.math.RoundingMode.DOWN));
                n.put("why", why);
                notForPast.add(n);
            }
        }
        Map<String, Object> auto = repo.pastAuto(student);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("owed", owedAll);
        out.put("usable", ng.edu.moaum.portal.shared.WalletPastPlan.of(needs, balance).total());
        out.put("autoApply", Boolean.TRUE.equals(auto.get("auto")));
        out.put("autoSources", sources(auto.get("sources")));
        out.put("onlinePayment", Boolean.TRUE.equals(auto.get("online")));
        out.put("autoReach", Boolean.TRUE.equals(auto.get("reach")));
        out.put("sessions", sessions);
        out.put("notForPast", notForPast);
        return out;
    }

    /** "LEGACY_OUTSTANDING,OVERPAID" as a list */
    private static List<String> sources(Object joined) {
        return joined == null || String.valueOf(joined).isBlank() ? List.of() : List.of(String.valueOf(joined).split(","));
    }

    /* ── the student ── */

    @Transactional(readOnly = true)
    public Map<String, Object> mine(UUID student, String sessionAsked) {
        String session = sessionOf(student, sessionAsked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", session);
        BigDecimal balance = repo.balance(student);
        out.put("balance", balance);
        out.put("statement", repo.statement(student));
        Map<String, Object> position = repo.position(student, session);
        out.put("position", position);
        boolean positionOwes = money(position.get("balance")).compareTo(KOBO) >= 0;
        // V795: the sessions the historical account owes and what the wallet may pay of each — the ONE historical account read of the page
        // (W30): given the page's session, its row is there whenever it is on the account, owed or not (periods), so whether the page's
        // session is paid through the historical account (the past door), never through the current-session engine's position, is read
        // from it — a graduate's award session, or a past session's page (W13)
        List<Map<String, Object>> payable = repo.pastPayable(student, session);
        boolean onAccount = positionOwes && payable.stream()
                .anyMatch(r -> session.equals(String.valueOf(r.get("session"))) && r.get("periods") instanceof Number n && n.intValue() > 0);
        out.put("sessionOnHistoricalAccount", onAccount);
        List<Map<String, Object>> balances = repo.balances(student);
        out.put("pastFees", pastFees(student, payable, false, balances));
        out.put("status", repo.status(student).orElse(null));
        // V781: and what each source may give back as a refund now (sources[{code, name, nature, refundable}]): the refund names the source it
        // is taken from, and overpaid school fees are refundable from whichever session's page the student is on. V795: the refund's arrears
        // are what the WHOLE historical account owes (W1: every owed session, whatever the page's session — the owner's Q7), handed to the
        // database from the read above (finance.withdrawal_eligibility_with / withdrawal_sources_with), so the page reads the account once
        BigDecimal pastOwed = BigDecimal.ZERO;
        List<String> pastSessions = new java.util.ArrayList<>();
        for (Map<String, Object> r : payable) {
            if (money(r.get("owed")).compareTo(BigDecimal.ONE) >= 0) {
                pastOwed = pastOwed.add(money(r.get("owed")));
                pastSessions.add(String.valueOf(r.get("session")));
            }
        }
        Map<String, Object> eligibility = new LinkedHashMap<>(repo.eligibilityWith(student, session, pastOwed, pastSessions));
        eligibility.put("sources", repo.withdrawalSourcesWith(student, session, pastOwed, pastSessions));
        out.put("eligibility", eligibility);
        out.put("withdrawal", repo.myWithdrawal(student).orElse(null));
        // V327: every naira to its source, the top-up only for a shortfall, the refund only of what may be refunded
        out.put("balances", balances);
        out.put("sessionBalances", repo.balancesSession(student, session));
        out.put("topup", repo.topupEligibility(student, session));
        // V795 (W7, W15): what the Apply of the page's session may apply now — finance.apply_wallet spends only what finance.wallet_usable says
        // may pay the session (never another session's loan or grant, money a refund request holds, money kept back) — the first reason a
        // source gives less, and a payment of the session on its way (the database refuses the Apply then); read only while the wallet
        // holds money, the session owes and it is not paid through the historical account
        BigDecimal currentUsable = BigDecimal.ZERO;
        String currentWhyNot = null, currentBlock = null;
        if (balance != null && balance.compareTo(KOBO) >= 0 && positionOwes && !onAccount) {
            for (Map<String, Object> u : repo.usable(student, session)) {
                currentUsable = currentUsable.add(money(u.get("usable")).setScale(2, java.math.RoundingMode.DOWN));
                if (currentWhyNot == null && u.get("why_not") != null) currentWhyNot = String.valueOf(u.get("why_not"));
            }
            currentUsable = currentUsable.min(money(position.get("balance"))).max(BigDecimal.ZERO);
            if (repo.paymentOnItsWay(student, session)) currentBlock = "PAYMENT_IN_PROGRESS";
        }
        out.put("currentUsable", currentUsable);
        out.put("currentWhyNot", currentWhyNot);
        out.put("currentBlock", currentBlock);
        // V714: what the wallet owes, and the reference to pay it
        out.put("owed", repo.owed(student));
        // V781: the wallet's own money from an overpayment, when there is any — and how much of it a decision above the excess keeps back
        // from a refund (the session's school fees rose after it was credited)
        BigDecimal overpaid = repo.overpaidMoney(student);
        if (overpaid != null && overpaid.signum() > 0) {
            out.put("overpaid", overpaid);
            BigDecimal kept = repo.overpaidKeptBack(student);
            if (kept != null && kept.compareTo(BigDecimal.ONE) >= 0) {
                out.put("overpaidKeptBack", kept);
            }
        }
        return out;
    }

    /** V714: a reference to pay what the wallet owes (WALLET_NOTHING_OWED when it owes nothing); an earlier unpaid one is retired */
    @Transactional
    public Map<String, Object> owedReference(UUID student) {
        return repo.owedReference(student);
    }

    @Transactional
    public Map<String, Object> requestWithdrawal(UUID student, String sessionAsked, BigDecimal amount,
                                                 String bank, String accountNo, String accountName, String source) {
        // V795 (W1): a refund is asked on a session of the calendar (the database refuses one that is not, WALLET_REFUND_SESSION)
        if (sessionAsked != null && !sessionAsked.isBlank() && !sessionAsked.trim().matches("^[0-9]{4}/[0-9]{4}$")) {
            throw new DomainRuleViolation("WALLET_REFUND_SESSION", "Choose a session of the calendar.",
                    new DomainRuleViolation.Remedy("A refund is asked on the wallet page of a session the calendar holds.", "You"));
        }
        if (bank == null || bank.isBlank() || accountNo == null || accountNo.isBlank() || accountName == null || accountName.isBlank()) {
            throw new DomainRuleViolation("WAL_BANK", "A withdrawal names the bank, the account number and the account name.",
                    new DomainRuleViolation.Remedy("Enter your own bank account details.", "You"));
        }
        return repo.requestWithdrawal(student, sessionOf(student, sessionAsked), amount, bank.trim(), accountNo.trim(), accountName.trim(),
                source == null || source.isBlank() ? null : source.trim().toUpperCase());
    }

    /** V327: the Bursary's figures and the funded population, a page at a time */
    @Transactional(readOnly = true)
    public Map<String, Object> figures(String sessionAsked) {
        String session = session(sessionAsked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", session);
        out.put("figures", repo.figures(session));
        out.put("policy", repo.policy());
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> students(String sessionAsked, String q, String filter, int page, int size) {
        String session = session(sessionAsked);
        int sz = Math.max(1, Math.min(size, 500)); int pg = Math.max(1, page);
        String qq = q == null || q.isBlank() ? null : q.trim();
        String f = filter == null || filter.isBlank() ? "ALL" : filter.trim().toUpperCase();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", session);
        out.put("filter", f);
        out.put("page", pg);
        out.put("size", sz);
        out.put("total", repo.studentRowCount(session, qq, f));
        out.put("rows", repo.studentRows(session, qq, f, sz, (pg - 1) * sz));
        return out;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> policy() {
        return repo.policy();
    }

    @Transactional
    public Map<String, Object> setPolicy(List<String> order, Boolean over, List<String> refund) {
        return setPolicy(order, over, refund, null, null);
    }

    /** V795: and the automatic use of the student's own money on past fees, on or off, and its sources (null leaves either as it is) */
    @Transactional
    public Map<String, Object> setPolicy(List<String> order, Boolean over, List<String> refund, Boolean applyPastAuto, List<String> applyPastSources) {
        if (order != null && (order.size() != 3 || !order.containsAll(List.of("LOAN", "GRANT", "SELF")))) {
            throw new DomainRuleViolation("WAL_POLICY_ORDER", "The order names each of LOAN, GRANT and SELF once.",
                    new DomainRuleViolation.Remedy("Say which nature settles a charge first, second and last.", "Bursar"));
        }
        if (refund != null && refund.contains("GRANT")) {
            throw new DomainRuleViolation("WAL_POLICY_REFUND", "A grant is never refunded to the student through the wallet.",
                    new DomainRuleViolation.Remedy("The Bursary refunds a scholarship or sponsor's money to its giver.", "Bursar"));
        }
        Map<String, Object> out = null;
        boolean past = applyPastAuto != null || applyPastSources != null;
        if (order != null || over != null || refund != null || !past) {
            out = repo.setPolicy(order == null ? null : String.join(",", order), over, refund == null ? null : String.join(",", refund));
        }
        if (past) {
            out = repo.setPastPolicy(applyPastAuto, applyPastSources == null ? null : String.join(",", applyPastSources));
        }
        return out;
    }

    /* ── V795: the Bursary's door — the wallet applied to a past session's fees ── */

    /** the offices the door admits (finance.wallet_past_office_applies): the Students Account Officer, the Bursar and the Super Administrator —
     *  one officer, a reason; no money leaves the University */
    static final java.util.Set<String> PAST_DOOR_OFFICES = java.util.Set.of("bursar", "studentaccounts", "super");

    /**
     * V795: the Students Account Officer or the Bursar applies a student's wallet money to the school fees a past session still owes on the
     * historical account (finance.apply_wallet_outstanding, 'BURSARY'): the database checks the office, reads what is owed and what may pay
     * it under the student's locks, records the reason with the payment and tells the student. Works while the Bursar's switch has the
     * historical fees settled with the Bursary (the Bursary settling). The answer is what was applied and the student's ledger read again.
     * The review's W14: the payment commits in a transaction of its own (run again on a deadlock) BEFORE the ledger is read in another, so
     * the session's receipt counter is never held while the ledger is read; then the student's historical summary is worked out again
     * (W10). Nothing after the commit fails the answer: a ledger that could not be read is answered {@code reread}.
     */
    public Map<String, Object> applyPast(String number, String session, BigDecimal amount, String reason, String office) {
        String why = reason == null ? "" : reason.trim();
        if (why.length() < 10) {
            throw new DomainRuleViolation("WALLET_PAST_REASON", "Say why the wallet is applied, in ten characters or more.",
                    new DomainRuleViolation.Remedy("The reason is kept with the payment and in the audit trail.", "Bursary"));
        }
        if (session == null || !session.trim().matches("^[0-9]{4}/[0-9]{4}$")) {
            throw new DomainRuleViolation("HFA_PERIOD", "Choose the session to pay for.", new DomainRuleViolation.Remedy("Pick a session that shows a balance.", "Bursary"));
        }
        if (amount != null && amount.signum() <= 0) {
            throw new DomainRuleViolation("HFA_PAY_AMOUNT", "The amount to apply is above zero.", new DomainRuleViolation.Remedy("Leave it empty to apply as much as the session owes.", "Bursary"));
        }
        UUID student = tx.execute(st -> repo.studentByNumber(number == null ? "" : number.trim())).orElseThrow(() -> new DomainRuleViolation("WAL_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("The number as the register holds it.", "Registry")));
        Map<String, Object> r = DeadlockRetry.inTransaction(tx, () -> repo.applyPast(student, session.trim(), amount, why));
        Map<String, Object> applied = new LinkedHashMap<>();
        applied.put("session", session.trim());
        applied.put("door", "HISTORICAL");
        applied.put("amount", money(r.get("applied")));
        applied.put("reference", r.get("reference"));
        applied.put("receiptNo", r.get("receipt_no"));
        applied.put("outstandingLeft", money(r.get("outstanding_left")));
        applied.put("split", r.get("split"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("applied", applied);
        refreshSummary(student);
        try {
            out.put("ledger", tx.execute(st -> ledgerOf(student, null, office)));
        } catch (RuntimeException e) {
            LOG.warn("wallet: the ledger could not be read after the Bursary applied the wallet of student {}: {}", student, e.getMessage());
            out.put("reread", true);
        }
        return out;
    }

    /** V795 (W10): the student's historical summary worked out again after a wallet payment of past fees committed
     *  (finance.wallet_past_refresh), in a short transaction of its own; a failure is only logged */
    private void refreshSummary(UUID student) {
        try {
            DeadlockRetry.inTransaction(tx, () -> repo.pastRefresh(student));
        } catch (RuntimeException e) {
            LOG.warn("wallet: the historical summary of student {} could not be worked out again: {}", student, e.getMessage());
        }
    }

    /** V795: the dashboards' tile — own money on wallets while past fees are owed, and what the wallet has paid on past sessions */
    @Transactional(readOnly = true)
    public Map<String, Object> pastFigures() {
        Map<String, Object> r = repo.pastFigures();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("studentsHeld", r.get("holders"));
        out.put("amountHeld", money(r.get("own_money")));
        out.put("appliedToPast", money(r.get("applied_past")));
        out.put("appliedPayments", r.get("applied_payments"));
        out.put("appliedStudents", r.get("applied_students"));
        out.put("autoApply", Boolean.TRUE.equals(r.get("auto_apply")));
        // V795 (W2, W19): the students with own money whose summary is being worked out again — owed not known yet, never counted as
        // owing nothing; (W8) of the money held, what the automatic use's sources hold, the sources, the historical online payment;
        // (W3) the payments received after the wallet had paid their session, waiting for the Bursary
        out.put("staleHolders", r.get("stale_holders"));
        out.put("autoMoney", money(r.get("auto_money")));
        out.put("autoSources", sources(r.get("auto_sources")));
        out.put("onlinePayment", Boolean.TRUE.equals(r.get("online_payment")));
        out.put("latePayments", r.get("late_payments"));
        return out;
    }

    /** V795 (W3, the owner's default Q-G): the school-fee payments confirmed after the wallet had paid their session — held for the Bursary,
     *  which refunds what was paid twice by hand and settles the row; open ones first */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> latePayments(boolean openOnly) {
        return repo.latePayments(openOnly);
    }

    /** V795: the Students Account Officer or the Bursar settles a payment received twice once the Bursary has refunded it by hand
     *  (finance.wallet_retired_payment_settle: the office, a note of ten characters, not settled already) */
    @Transactional
    public Map<String, Object> settleLatePayment(UUID id, String note) {
        if (!repo.latePaymentExists(id)) {
            throw new NotFound("payment received after the wallet paid its session", id);
        }
        repo.settleLatePayment(id, note == null ? null : note.trim());
        return repo.latePayment(id);
    }

    /** the wallet applied to the page's session (finance.apply_wallet). V795 (W7): the answer says what was actually applied — the confirmed
     *  reference's amount, which is what finance.wallet_usable allowed, possibly less than the page showed — and the split by source */
    @Transactional
    public Map<String, Object> apply(UUID student, String sessionAsked, BigDecimal amount) {
        String session = sessionOf(student, sessionAsked);
        String ref = repo.apply(student, session, amount);
        Map<String, Object> done = repo.appliedOf(ref);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("reference", ref);
        out.put("session", session);
        out.put("balance", repo.balance(student));
        out.put("applied", money(done.get("amount")));
        out.put("split", done.get("split"));
        return out;
    }

    @Transactional
    public Map<String, Object> topup(UUID student, String sessionAsked, BigDecimal amount) {
        if (amount == null || amount.signum() <= 0) {
            throw new DomainRuleViolation("WAL_AMOUNT", "A top-up is for an amount.", new DomainRuleViolation.Remedy("In naira, above zero.", "You"));
        }
        return Map.of("reference", repo.topup(student, sessionOf(student, sessionAsked), amount), "amount", amount);
    }

    /* ── the Bursary ── */

    @Transactional(readOnly = true)
    public Map<String, Object> desk(String sessionAsked) {
        String session = session(sessionAsked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", session);
        out.put("tiles", repo.tiles(session));
        out.put("batches", repo.batches(session));
        out.put("unmatched", repo.unmatched(session));
        out.put("status", repo.statusTiles(session));
        out.put("refusals", repo.refusals(session));
        out.put("sources", repo.sources());
        out.put("withdrawals", repo.withdrawalQueue(session));
        return out;
    }

    /* ── sources of funding (a setting) ── */

    @Transactional(readOnly = true)
    public Map<String, Object> sources() {
        return Map.of("sources", repo.sources());
    }

    @Transactional
    public Map<String, Object> upsertSource(String code, String name, String nature, String sponsor, String account,
                                            Boolean active, String note, Integer sort) {
        return repo.upsertSource(code, name, nature, sponsor, account, active == null || active, note, sort);
    }

    /* ── the report ── */

    @Transactional(readOnly = true)
    public Map<String, Object> report(String sessionAsked) {
        String session = session(sessionAsked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("session", session);
        out.put("bySource", repo.fundingSummary(session));
        out.put("cashflow", repo.cashflow(session));
        return out;
    }

    /* ── withdrawals: the Bursary's queue ── */

    @Transactional
    public Map<String, Object> approveWithdrawal(UUID id) {
        repo.approveWithdrawal(id);
        return Map.of("id", id, "state", "APPROVED");
    }

    @Transactional
    public Map<String, Object> rejectWithdrawal(UUID id, String why) {
        if (why == null || why.isBlank()) {
            throw new DomainRuleViolation("WAL_WHY", "A rejection says why.", new DomainRuleViolation.Remedy("The student sees it.", "Bursary"));
        }
        repo.rejectWithdrawal(id, why.trim());
        return Map.of("id", id, "state", "REJECTED");
    }

    @Transactional
    public Map<String, Object> payWithdrawal(UUID id, String ref, LocalDate paidOn) {
        repo.payWithdrawal(id, ref, paidOn);
        return Map.of("id", id, "state", "PAID");
    }

    @Transactional
    public Map<String, Object> load(String ref, String sessionAsked, LocalDate received, String note, List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw new DomainRuleViolation("WAL_ROWS", "A remittance is rows: matriculation number, name, amount.",
                    new DomainRuleViolation.Remedy("Read the Fund's file and send its rows.", "Bursary"));
        }
        return repo.load(ref, session(sessionAsked), received, note, json.writeValueAsString(rows));
    }

    @Transactional
    public Map<String, Object> creditWallet(String number, String sessionAsked, BigDecimal amount, String reason, String source) {
        if (amount == null || amount.signum() <= 0) {
            throw new DomainRuleViolation("WAL_AMOUNT", "A wallet credit is for an amount.", new DomainRuleViolation.Remedy("In naira, above zero.", "Bursary"));
        }
        if (reason == null || reason.isBlank()) {
            throw new DomainRuleViolation("WAL_REASON", "A wallet credit names its reason.", new DomainRuleViolation.Remedy("Say why; the student sees it on the statement.", "Bursary"));
        }
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("WAL_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("The number as the register holds it.", "Registry")));
        String session = session(sessionAsked);
        UUID entry = repo.creditWallet(student, session, amount, reason.trim(), source == null || source.isBlank() ? null : source.trim());
        return Map.of("entry", entry, "student", student, "session", session, "amount", amount, "balance", repo.balance(student));
    }

    /** the Bursary wipes one student's wallet to zero — every entry and withdrawal, so the balance starts afresh */
    @Transactional
    public Map<String, Object> resetWallet(String number, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new DomainRuleViolation("WAL_RESET_WHY", "A wallet reset names its reason.", new DomainRuleViolation.Remedy("Say why the wallet is wiped.", "Bursary"));
        }
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("WAL_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("The number as the register holds it.", "Registry")));
        Map<String, Object> wiped = repo.resetWallet(student);
        return Map.of("student", student, "entries", wiped.getOrDefault("entries", 0), "withdrawals", wiped.getOrDefault("withdrawals", 0), "balance", repo.balance(student));
    }

    /** the Bursary (or the audit directorate) looks up any student's wallet ledger by number */
    @Transactional(readOnly = true)
    public Map<String, Object> studentLedger(String number, String sessionAsked) {
        return studentLedger(number, sessionAsked, null);
    }

    /** V795: and, for the office reading it, the past sessions owed with what the wallet may pay of each, the wallet by source, and whether
     *  the office may use the Bursary's door */
    @Transactional(readOnly = true)
    public Map<String, Object> studentLedger(String number, String sessionAsked, String office) {
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("WAL_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("The number as the register holds it.", "Registry")));
        return ledgerOf(student, sessionAsked, office);
    }

    private Map<String, Object> ledgerOf(UUID student, String sessionAsked, String office) {
        String session = session(sessionAsked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("student", repo.studentHeader(student));
        out.put("session", session);
        out.put("balance", repo.balance(student));
        out.put("statement", repo.statement(student));
        out.put("position", repo.position(student, session));
        out.put("status", repo.status(student).orElse(null));
        // V795: what the Bursary's door would apply
        List<Map<String, Object>> balances = repo.balances(student);
        out.put("balances", balances);
        out.put("pastFees", pastFees(student, repo.pastPayable(student, null), true, balances));
        out.put("canApplyPast", office != null && PAST_DOOR_OFFICES.contains(office));
        return out;
    }

    @Transactional
    public Map<String, Object> match(UUID row, String number, String note) {
        UUID student = repo.studentByNumber(number == null ? "" : number.trim()).orElseThrow(() -> new DomainRuleViolation("WAL_NO_STUDENT",
                "No student carries the number " + number + ".", new DomainRuleViolation.Remedy("The number as the register holds it.", "Registry")));
        repo.match(row, student, note);
        return Map.of("row", row, "student", student, "state", "MATCHED");
    }

    @Transactional
    public Map<String, Object> reverse(UUID row, String why) {
        repo.reverse(row, why);
        return Map.of("row", row, "state", "REVERSED");
    }

    @Transactional
    public Map<String, Object> loadStatus(String sessionAsked, List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw new DomainRuleViolation("WAL_ROWS", "The Fund's list is rows: number, name, decision, reason.",
                    new DomainRuleViolation.Remedy("Read the Fund's file and send its rows.", "Bursary"));
        }
        return repo.loadStatus(session(sessionAsked), json.writeValueAsString(rows));
    }
}
