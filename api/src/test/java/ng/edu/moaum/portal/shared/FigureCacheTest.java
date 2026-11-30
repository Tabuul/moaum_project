package ng.edu.moaum.portal.shared;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

/** V791 (review P18): a request waits a bounded time for a figure being worked out; the figure goes on behind it and is kept — no database. */
class FigureCacheTest {

    /** a transaction manager that only says a transaction began (the figure here reads nothing) */
    private static final PlatformTransactionManager NONE = new PlatformTransactionManager() {
        @Override
        public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
        }

        @Override
        public void commit(TransactionStatus status) {
        }

        @Override
        public void rollback(TransactionStatus status) {
        }
    };

    @Test
    void aSlowFigureIsNotWaitedForPastTheBoundAndIsKeptOnceWorkedOut() throws Exception {
        FigureCache cache = new FigureCache(NONE, 300, 3600);
        try {
            CountDownLatch release = new CountDownLatch(1);
            AtomicInteger worked = new AtomicInteger();
            FigureCache.Answer<String> first = cache.getWithin("slow", false, Duration.ofMillis(150), () -> {
                try {
                    release.await(10, TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                worked.incrementAndGet();
                return "figures";
            });
            assertThat(first).as("not ready within the wait").isNull();
            // asked again while it is still being worked out: the same reading is waited on, never a second one started
            assertThat(cache.getWithin("slow", false, Duration.ofMillis(50), () -> {
                worked.incrementAndGet();
                return "another";
            })).isNull();
            release.countDown();
            FigureCache.Answer<String> kept = null;
            for (int i = 0; i < 100 && kept == null; i++) {
                kept = cache.getWithin("slow", false, Duration.ofMillis(100), () -> "never");
            }
            assertThat(kept).isNotNull();
            assertThat(kept.value()).isEqualTo("figures");
            assertThat(worked.get()).as("worked out once").isEqualTo(1);
            // a quick figure is given within the wait, as get gives it
            FigureCache.Answer<Integer> quick = cache.getWithin("quick", false, Duration.ofSeconds(5), () -> 42);
            assertThat(quick.value()).isEqualTo(42);
            assertThat(quick.refreshing()).isFalse();
            assertThat(quick.at()).isNotNull();
        } finally {
            cache.stop();
        }
    }

    /** a figure that blocks until released (a reading of minutes) */
    private static <T> java.util.function.Supplier<T> held(CountDownLatch release, T value) {
        return () -> {
            try {
                release.await(20, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return value;
        };
    }

    /** review Q4: readings of minutes (getWithin) fill their own pool, and a figure asked of the shared pool (a home page's, get) is
     *  given in its own time — it once queued behind them, on the two shared threads, with no limit */
    @Test
    void aSlowFigureNeverHoldsTheSharedPool() throws Exception {
        FigureCache cache = new FigureCache(NONE, 300, 3600);
        CountDownLatch release = new CountDownLatch(1);
        try {
            // more slow readings than threads of either pool, each waited for 20 ms only
            for (String k : java.util.List.of("faculty-a", "faculty-b", "faculty-c", "faculty-d")) {
                assertThat(cache.getWithin(k, false, Duration.ofMillis(20), held(release, k))).as(k + " not ready").isNull();
            }
            java.util.concurrent.CompletableFuture<FigureCache.Answer<Integer>> home =
                    java.util.concurrent.CompletableFuture.supplyAsync(() -> cache.get("hod-home", false, () -> 7));
            FigureCache.Answer<Integer> given = home.get(5, TimeUnit.SECONDS);
            assertThat(given.value()).isEqualTo(7);
            assertThat(given.refreshing()).isFalse();
        } finally {
            release.countDown();
            cache.stop();
        }
    }

    /** review Q18: a refresh whose reading is not ready within the wait is given the figure kept, saying a newer one is on the way; the
     *  newer one is kept once worked out. Nothing kept: nothing to give yet. Ready in time: the new figure. */
    @Test
    void aRefreshNotReadyInTimeIsGivenTheFigureKept() throws Exception {
        FigureCache cache = new FigureCache(NONE, 300, 3600);
        CountDownLatch release = new CountDownLatch(1);
        try {
            FigureCache.Answer<String> first = cache.getWithin("report", false, Duration.ofSeconds(5), () -> "old");
            assertThat(first.value()).isEqualTo("old");
            FigureCache.Answer<String> refreshed = cache.getWithin("report", true, Duration.ofMillis(100), held(release, "new"));
            assertThat(refreshed).as("the kept figure, not 'being prepared'").isNotNull();
            assertThat(refreshed.value()).isEqualTo("old");
            assertThat(refreshed.refreshing()).isTrue();
            assertThat(refreshed.at()).isEqualTo(first.at());
            // asked again while the reading runs: the same reading, the kept figure again
            FigureCache.Answer<String> again = cache.getWithin("report", true, Duration.ofMillis(50), () -> "another");
            assertThat(again.value()).isEqualTo("old");
            assertThat(again.refreshing()).isTrue();
            release.countDown();
            FigureCache.Answer<String> kept = null;
            for (int i = 0; i < 100 && (kept == null || !"new".equals(kept.value())); i++) {
                kept = cache.getWithin("report", false, Duration.ofMillis(100), () -> "never");
                if (!"new".equals(kept.value())) Thread.sleep(20);
            }
            assertThat(kept.value()).as("the newer reading is kept").isEqualTo("new");
            // a refresh ready within the wait is the new figure
            FigureCache.Answer<String> quick = cache.getWithin("report", true, Duration.ofSeconds(5), () -> "newest");
            assertThat(quick.value()).isEqualTo("newest");
            assertThat(quick.refreshing()).isFalse();
            // nothing kept: a refresh not ready in time has nothing to give
            CountDownLatch never = new CountDownLatch(1);
            try {
                assertThat(cache.getWithin("unread", true, Duration.ofMillis(50), held(never, "x"))).isNull();
            } finally {
                never.countDown();
            }
        } finally {
            release.countDown();
            cache.stop();
        }
    }

    @Test
    void aFigureStillPreparingSaysWhenToAskAgain() {
        FigureCache.Preparing p = new FigureCache.Preparing("CARRYOVER_REPORT_PREPARING", "being worked out", "ask again", 120);
        assertThat(p.code()).isEqualTo("CARRYOVER_REPORT_PREPARING");
        assertThat(p.retryAfterSeconds()).isEqualTo(120);
        assertThat(p.remedy().office()).isEqualTo("You");
    }
}
