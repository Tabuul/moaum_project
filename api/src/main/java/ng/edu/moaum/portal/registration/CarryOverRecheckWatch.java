package ng.edu.moaum.portal.registration;

import java.time.Duration;
import java.time.Instant;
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
 * V791: a carry-over the results placed on a draft comes off it once a pass is published. Everything a screen says about a carry-over is
 * read live (registration.carryovers, registration_carry_states), so a publication, an upload, an amendment, an approval or a twin or
 * alias link changes the words at once; the one stored thing that must move is the draft itself. The database queues each student such
 * an event touches (registration.carryover_recheck, one row per writing statement and student, written by statement-level triggers on
 * the scores, the sheets, the registrations, the entries and the course identities) and registration.carryover_recheck_run takes off
 * the student's DRAFT and RETURNED registrations every results-placed carry-over that is not owed now on positive evidence (a published
 * pass or a transfer clearance — never the absence of a result), writing an event for each. Nothing on a submitted, approved or locked
 * registration is touched here: that is the reconciliation desk's (CarryOverReconciliationController), with two officers.
 *
 * <p>Every {@code moaum.carryover-recheck-seconds} seconds (MOAUM_CARRYOVER_RECHECK_SECONDS, 60 by default; 0 turns it off — the
 * integration tests set 0, src/test/resources/config, and call {@link #recheck()} and {@link #sweep()} themselves) one call of
 * registration.carryover_recheck_run({@value #BATCH}) takes up to {@value #BATCH} queued STUDENTS (every queue row of each: review P23 —
 * it once took 500 queue rows, which a busy upload's statements filled with the same students again and again); a call that took a
 * full {@value #BATCH} is followed by another in the same tick (at most {@link #ROUNDS}), so a large upload is worked through in
 * minutes. Once an hour (and at the first tick) the sweep (registration.carryover_recheck_sweep) queues every student who holds a
 * results-placed carry-over on a draft or returned registration first: a draft written while a result's transaction was still open is
 * never seen by that result's queue trigger (review P21), and the sweep is its backstop. One instance runs it at a time (JobLock), and
 * one re-check runs at a time in the database: registration.carryover_recheck_run takes a transaction advisory lock, and a second call
 * made while one runs answers {busy: true} at once and claims nothing (the queue rows a call claims are held FOR UPDATE until it
 * commits; the reconciliation's apply waits for the same lock, review Q10). A call that loses a deadlock is run again whole
 * (DeadlockRetry), and nothing is ever thrown out of the scheduler.
 */
@Component
public class CarryOverRecheckWatch {

    private static final Logger LOG = LoggerFactory.getLogger(CarryOverRecheckWatch.class);
    private static final UUID NOBODY = new UUID(0, 0);
    private static final String LOCK = "carryover-recheck";
    /** the queued students one call takes */
    static final int BATCH = 200;
    /** the calls one tick makes at most while each comes back full */
    static final int ROUNDS = 25;
    /** how often the sweep queues the drafts holding a results-placed carry-over */
    static final Duration SWEEP_EVERY = Duration.ofHours(1);

    private final JobLock lock;
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final int seconds;
    private volatile Instant swept;

    CarryOverRecheckWatch(JobLock lock, JdbcClient jdbc, PlatformTransactionManager transactions,
                          @Value("${moaum.carryover-recheck-seconds:60}") int seconds) {
        this.lock = lock;
        this.jdbc = jdbc;
        this.tx = new TransactionTemplate(transactions);
        this.seconds = seconds;
    }

    /** the tick: every N seconds while N > 0 (an off switch still schedules a tick, hourly, that does nothing) — the sweep first when
     *  it is due, then the queue */
    @Scheduled(fixedDelayString = "#{${moaum.carryover-recheck-seconds:60} > 0 ? ${moaum.carryover-recheck-seconds:60} * 1000 : 3600000}",
               initialDelayString = "${moaum.carryover-recheck-initial-ms:75000}")
    void scheduled() {
        if (seconds > 0) {
            Instant last = swept;
            if (last == null || Duration.between(last, Instant.now()).compareTo(SWEEP_EVERY) >= 0) {
                sweep();
            }
            recheck();
        }
    }

    /** the system acting for the Academic Office, as every write of the re-check is attributed */
    private <T> T asSystem(java.util.function.Supplier<T> work) {
        return AuditContextHolder.with(new AuditContext(NOBODY, "academic", "carry-over re-check after a result", null, null), work);
    }

    /** the sweep (review P21): registration.carryover_recheck_sweep() queues every student holding a carry-over the results placed on a
     *  DRAFT or RETURNED registration, so the next {@link #recheck()} judges each; the students queued (-1 when it failed or another
     *  instance holds the job) */
    public long sweep() {
        AtomicReference<Long> out = new AtomicReference<>(-1L);
        lock.runExclusively(LOCK, () -> {
            try {
                Long queued = asSystem(() -> DeadlockRetry.inTransaction(tx, () -> jdbc.sql("SELECT registration.carryover_recheck_sweep()")
                        .query(Long.class).single()));
                long n = queued == null ? 0 : queued;
                swept = Instant.now();
                out.set(n);
                if (n > 0) {
                    LOG.debug("carry-over re-check: the sweep queued {} student(s) holding a results-placed carry-over on a draft", n);
                }
            } catch (RuntimeException e) {
                LOG.warn("carry-over re-check: the sweep failed: {}", e.getMessage());
            }
        });
        return out.get();
    }

    /** the queue worked through: calls of registration.carryover_recheck_run({@value #BATCH}), each in a transaction of its own, until one
     *  comes back with fewer students than it could take, or nothing left (or {@link #ROUNDS} calls); the last call's answer with the
     *  calls made, the students checked and the carry-overs taken off in all — the database's {busy: true} (rounds 1, nothing claimed)
     *  when a re-check was already running in it — or an empty map when another instance holds the JobLock or the first call failed */
    public Map<String, Object> recheck() {
        AtomicReference<Map<String, Object>> out = new AtomicReference<>(new LinkedHashMap<>());
        lock.runExclusively(LOCK, () -> {
            long studentsAll = 0, takenAll = 0;
            int rounds = 0;
            try {
                for (; rounds < ROUNDS; rounds++) {
                    String text = asSystem(() -> DeadlockRetry.inTransaction(tx, () -> jdbc.sql("SELECT registration.carryover_recheck_run(:n)::text")
                            .param("n", BATCH).query(String.class).single()));
                    Map<String, Object> answer = json(text);
                    // the call claims by student (review P23): "students" is what it took; "claimed" is its queue rows
                    long students = number(answer, "students", "claimed");
                    long taken = number(answer, "takenOff", "taken_off", "removed", "events");
                    studentsAll += students;
                    takenAll += taken;
                    Map<String, Object> last = new LinkedHashMap<>(answer);
                    last.put("rounds", rounds + 1);
                    last.put("studentsAll", studentsAll);
                    last.put("takenOffAll", takenAll);
                    out.set(last);
                    if (!full(answer)) {
                        break;
                    }
                }
                if (takenAll > 0) {
                    LOG.info("carry-over re-check: {} carry-over(s) not owed now taken off drafts; {} student(s) checked", takenAll, studentsAll);
                } else if (studentsAll > 0) {
                    LOG.debug("carry-over re-check: {} student(s) checked, nothing to take off", studentsAll);
                }
            } catch (RuntimeException e) {
                LOG.warn("carry-over re-check: the run failed after {} call(s): {}", rounds, e.getMessage());
            }
        });
        return out.get();
    }

    /** whether a call's answer asks for another call in the same tick: it took a full {@value #BATCH} STUDENTS (not queue rows — one
     *  student's many rows once filled a batch: review P23) and the queue is not empty */
    static boolean full(Map<String, Object> answer) {
        return number(answer, "students", "claimed") >= BATCH && !(answer.get("left") instanceof Number left && left.longValue() == 0);
    }

    private static final tools.jackson.databind.ObjectMapper JSON = new tools.jackson.databind.ObjectMapper();

    static Map<String, Object> json(String text) {
        if (text == null || text.isBlank()) return new LinkedHashMap<>();
        Map<String, Object> m = JSON.readValue(text, new tools.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() { });
        return m == null ? new LinkedHashMap<>() : m;
    }

    /** the first of the keys the answer carries as a number (the counts' names are the database's) */
    static long number(Map<String, Object> answer, String... keys) {
        for (String k : keys) {
            if (answer.get(k) instanceof Number n) return n.longValue();
        }
        return 0;
    }
}
