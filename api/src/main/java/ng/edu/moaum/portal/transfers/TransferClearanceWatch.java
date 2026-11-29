package ng.edu.moaum.portal.transfers;

import java.util.LinkedHashMap;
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
 * V789: the transfer carry-over clearances kept current, every hour. A result uploaded after a transfer was cleared (an old-portal
 * upload, a held result released) can make a former-department course owed again; the re-check (registration.transfer_clearance_sweep)
 * lists any completed transfer not yet on the desk, moves a clearance whose step-down a later level correction reversed to review, and
 * clears what the officers' recorded decisions already cover — it applies only what has been recorded, never a ground of its own. A late
 * former-department failure is therefore owed for at most an hour before it is cleared and taken off the student's draft.
 *
 * <p>The schedule ({@code moaum.transfer-clearance.sweep-cron}, at 35 minutes past each hour, Lagos time) runs it only while
 * {@code moaum.transfer-clearance.enabled} is true; the integration tests turn it off (src/test/resources/config) and the desk's
 * "Re-check now" runs the same function. One instance runs it at a time (JobLock); a student another act holds is skipped this hour
 * and counted busy. A run that loses a deadlock (or any passing clash) is run again whole in a fresh transaction (DeadlockRetry, V789's
 * review C14) before anything is logged as failed.
 */
@Component
public class TransferClearanceWatch {

    private static final Logger LOG = LoggerFactory.getLogger(TransferClearanceWatch.class);
    private static final UUID NOBODY = new UUID(0, 0);
    private static final String LOCK = "transfer-clearance-sweep";

    private final JobLock lock;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final boolean enabled;

    TransferClearanceWatch(JobLock lock, JdbcClient jdbc, PlatformTransactionManager transactions,
                           @Value("${moaum.transfer-clearance.enabled:true}") boolean enabled) {
        this.lock = lock;
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.enabled = enabled;
    }

    @Scheduled(cron = "${moaum.transfer-clearance.sweep-cron:0 35 * * * *}", zone = "Africa/Lagos")
    void scheduled() {
        if (enabled) {
            sweep();
        }
    }

    /** one re-check of every clearance, in a transaction of its own, as the system acting for the Academic Office; its answer (the
     *  counts registration.transfer_clearance_sweep gives), or an empty map when another instance is running it or it failed */
    public Map<String, Object> sweep() {
        AtomicReference<Map<String, Object>> out = new AtomicReference<>(new LinkedHashMap<>());
        lock.runExclusively(LOCK, () -> {
            try {
                String text = AuditContextHolder.with(new AuditContext(NOBODY, "academic", "transfer clearance re-check", null, null),
                        () -> DeadlockRetry.inTransaction(tx, () -> jdbc.sql("SELECT registration.transfer_clearance_sweep(false, NULL)::text").query(String.class).single()));
                Map<String, Object> answer = TransferGround.json(text);
                out.set(answer);
                long added = linesAdded(answer.get("linesAdded"));
                if (added > 0) {
                    LOG.info("transfer clearance: re-check added {} course line(s); {} found, {} checked, {} busy", added, answer.get("discovered"),
                            answer.get("checked"), answer.get("busy"));
                }
                if (answer.get("failed") instanceof java.util.List<?> failed && !failed.isEmpty()) {
                    LOG.warn("transfer clearance: re-check could not evaluate {} clearance(s): {}", failed.size(), failed);
                }
            } catch (RuntimeException e) {
                LOG.warn("transfer clearance: the re-check failed: {}", e.getMessage());
            }
        });
        return out.get();
    }

    /** the course lines a re-check added, every verdict together */
    static long linesAdded(Object v) {
        if (v instanceof Map<?, ?> m) {
            long n = 0;
            for (Object x : m.values()) {
                if (x instanceof Number num) n += num.longValue();
            }
            return n;
        }
        return v instanceof Number num ? num.longValue() : 0;
    }
}
