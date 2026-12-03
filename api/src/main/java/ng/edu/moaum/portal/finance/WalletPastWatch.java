package ng.edu.moaum.portal.finance;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import ng.edu.moaum.portal.shared.AuditContext;
import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.JobLock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * V795: the student's own money applied to the school fees of past sessions on its own (the owner's Q1 of 1 December 2026: "automatic").
 * The money an old-portal OUTSTANDING FEES payment or an overpayment put on a wallet was paid to settle fees; while a past session on the
 * historical account is still owed, the portal pays it with that money — the oldest session first (strictly: a held oldest session waits,
 * the owner's Q-E), the first semester first within it, never the money a decision keeps back for the current session, never NELFUND or a
 * grant of another session, never what a refund holds or a correction of its payment names (UNDER_CORRECTION).
 * The database holds every rule: finance.wallet_past_holders lists the students whose wallet holds such money while the kept summary says
 * a past session is owed (or is stale), a page at a time; finance.apply_wallet_outstanding_auto(student) reads the Bursar's switch and the
 * sources it allows (wallet_setting.apply_past_auto and apply_past_sources) and pays the OLDEST past session owed through the door the
 * student and the Bursary use, answering ONE outcome (OFF, CLOSED, OUT_OF_REACH, ONLINE_OFF, NOTHING_HELD, NOTHING_OWED, UNDER_REVIEW,
 * PAYMENT_IN_PROGRESS, APPLIED) and whether to go on — so a student the job cannot pay now is passed over and tried again at a later tick.
 *
 * <p>Every {@code moaum.wallet-past-apply-seconds} seconds (MOAUM_WALLET_PAST_APPLY_SECONDS, 900 by default; 0 turns it off — the
 * integration tests set 0, src/test/resources/config, and call {@link #applyAll()} themselves) one instance (JobLock) takes the holders a
 * page of {@value #PAGE} at a time, as the system acting for the Bursary. For each student: ONE SESSION A TRANSACTION — the call pays one
 * session under that session's overpay lock, the student's wallet lock and that session's receipt counter, and the transaction ends before
 * the next session is tried (called again while it answers go_on, at most {@value #SESSIONS} times a student), so the job never holds two
 * sessions' receipt counters at once (a Quickteller collections import confirming a later session before an earlier one met it in a
 * deadlock: the review's W5); then the student's historical summary is worked out again in a short transaction of its own
 * (finance.wallet_past_refresh, after the payments committed, never inside them), so a student the wallet has paid is no longer listed,
 * counted on the Bursar's tile or shown owing on the desks (W10). A transaction that loses a deadlock is run again (DeadlockRetry); a
 * student who fails for any other reason is logged and passed over. A tick stops after {@link #BUDGET_MS} ms of work and the next one
 * carries on after the last student it reached. Nothing is ever thrown out of the scheduler.
 */
@Component
public class WalletPastWatch {

    private static final Logger LOG = LoggerFactory.getLogger(WalletPastWatch.class);
    private static final UUID NOBODY = new UUID(0, 0);
    private static final String LOCK = "wallet-past-apply";
    /** the holders one read of finance.wallet_past_holders takes */
    static final int PAGE = 200;
    /** the work one scheduled tick does at most before it leaves the rest to the next tick */
    static final long BUDGET_MS = 60_000;
    /** the sessions one student is paid at most in one pass (one transaction each; the database answers go_on while another is owed) */
    static final int SESSIONS = 12;

    private final JobLock lock;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final int seconds;
    /** the last student a budgeted tick reached: the next tick carries on after it (null: from the start) */
    private volatile UUID resumeAfter;

    WalletPastWatch(JobLock lock, JdbcClient jdbc, PlatformTransactionManager transactions,
                    @Value("${moaum.wallet-past-apply-seconds:900}") int seconds) {
        this.lock = lock;
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.seconds = seconds;
    }

    /** the tick: every N seconds while N > 0 (an off switch still schedules a tick, hourly, that does nothing) */
    @Scheduled(fixedDelayString = "#{${moaum.wallet-past-apply-seconds:900} > 0 ? ${moaum.wallet-past-apply-seconds:900} * 1000 : 3600000}",
               initialDelayString = "${moaum.wallet-past-apply-initial-ms:120000}")
    void scheduled() {
        if (seconds > 0) {
            try {
                pass(BUDGET_MS);
            } catch (RuntimeException e) {
                LOG.warn("wallet past fees: the tick failed: {}", e.getMessage());
            }
        }
    }

    /** one whole pass over every holder, with no time budget, from the start: what the tests and a deliberate run call. The counts: the
     *  students read, those paid, the money applied, each outcome's count, and {@code ran} false when another instance held the job */
    public Map<String, Object> applyAll() {
        resumeAfter = null;
        return pass(0);
    }

    /** the system acting for the Bursary, as every write of the job is attributed */
    private <T> T asSystem(java.util.function.Supplier<T> work) {
        return AuditContextHolder.with(new AuditContext(NOBODY, "bursar", "wallet money applied to past school fees", null, null), work);
    }

    /** the holders a page at a time from {@link #resumeAfter}, one session a transaction, until none is left or {@code budgetMs} (0: no
     *  budget) is spent; the counts */
    private Map<String, Object> pass(long budgetMs) {
        Map<String, Object> out = new LinkedHashMap<>();
        Map<String, Long> outcomes = new LinkedHashMap<>();
        long[] students = {0}, paid = {0};
        BigDecimal[] amount = {BigDecimal.ZERO};
        AtomicReference<Boolean> finished = new AtomicReference<>(false);
        boolean ran = lock.runExclusively(LOCK, () -> {
            long started = System.currentTimeMillis();
            UUID after = resumeAfter;
            try {
                while (true) {
                    final UUID from = after;
                    List<UUID> page = asSystem(() -> tx.execute(st -> jdbc.sql("SELECT student_id FROM finance.wallet_past_holders(:a, :n)")
                            .param("a", from, java.sql.Types.OTHER).param("n", PAGE).query(UUID.class).list()));
                    if (page == null || page.isEmpty()) {
                        finished.set(true);
                        resumeAfter = null;
                        break;
                    }
                    for (UUID student : page) {
                        students[0]++;
                        after = student;
                        try {
                            if (work(student, outcomes, amount)) paid[0]++;
                        } catch (RuntimeException e) {
                            outcomes.merge("FAILED", 1L, Long::sum);
                            LOG.warn("wallet past fees: student {} could not be worked: {}", student, e.getMessage());
                        }
                        if (budgetMs > 0 && System.currentTimeMillis() - started >= budgetMs) {
                            resumeAfter = after;
                            return;
                        }
                    }
                    if (page.size() < PAGE) {
                        finished.set(true);
                        resumeAfter = null;
                        break;
                    }
                }
            } catch (RuntimeException e) {
                resumeAfter = after;
                LOG.warn("wallet past fees: the pass failed after {} student(s): {}", students[0], e.getMessage());
            }
            if (paid[0] > 0) {
                LOG.info("wallet past fees: {} student(s) read, {} paid, NGN {} applied to past sessions", students[0], paid[0], amount[0]);
            }
        });
        out.put("ran", ran);
        out.put("finished", finished.get());
        out.put("students", students[0]);
        out.put("paid", paid[0]);
        out.put("applied", amount[0]);
        out.put("outcomes", outcomes);
        return out;
    }

    /** one student: the oldest past session owed paid in a transaction of its own, again while the database says go on (at most
     *  {@value #SESSIONS} sessions), then the student's summary worked out again in its own short transaction; whether anything was paid */
    private boolean work(UUID student, Map<String, Long> outcomes, BigDecimal[] amount) {
        boolean any = false;
        try {
            for (int call = 0; call < SESSIONS; call++) {
                Map<String, Object> r = asSystem(() -> DeadlockRetry.inTransaction(tx, () -> jdbc.sql(
                        "SELECT session, applied, reference, outcome, go_on FROM finance.apply_wallet_outstanding_auto(:s)")
                        .param("s", student).query().singleRow()));
                String outcome = String.valueOf(r.get("outcome"));
                outcomes.merge(outcome, 1L, Long::sum);
                if ("APPLIED".equals(outcome) && r.get("applied") instanceof BigDecimal a) {
                    amount[0] = amount[0].add(a);
                    any = true;
                }
                // NOTHING_HELD and UNDER_REVIEW alike stop the student for now (a swap opened at the same instant may answer either)
                if (!Boolean.TRUE.equals(r.get("go_on"))) break;
            }
        } finally {
            refresh(student);
        }
        return any;
    }

    /** the student's historical summary worked out again after the payments committed (finance.wallet_past_refresh: the stale row's lock,
     *  then the summary), so the holders' list, the Bursar's tile and the desks read the debt the wallet paid; a failure is only logged —
     *  the summary stays stale and the next read of it works it out */
    private void refresh(UUID student) {
        try {
            asSystem(() -> DeadlockRetry.inTransaction(tx, () -> jdbc.sql("SELECT finance.wallet_past_refresh(:s)").param("s", student)
                    .query(Integer.class).single()));
        } catch (RuntimeException e) {
            LOG.warn("wallet past fees: the summary of student {} could not be worked out again: {}", student, e.getMessage());
        }
    }
}
