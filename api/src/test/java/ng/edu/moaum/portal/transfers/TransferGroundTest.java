package ng.edu.moaum.portal.transfers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.SQLException;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.jdbc.UncategorizedSQLException;

/**
 * V789's review (C14): a failure caught at the clearance's savepoint after a transfer is written is the answer's refusal (the transfer
 * stands, D19) unless it is a passing clash — a deadlock, a serialization failure, a lock not had in time — which is thrown on so the
 * door's DeadlockRetry runs the whole call again, never answered "deadlock detected" with the ground lost.
 */
@SuppressWarnings("unchecked")
class TransferGroundTest {

    @Test
    void aPassingClashIsThrownOnNotAnsweredAsARefusal() {
        PessimisticLockingFailureException deadlock = new PessimisticLockingFailureException("ERROR: deadlock detected");
        assertThatThrownBy(() -> TransferGround.refusedUnlessPassing(deadlock)).isSameAs(deadlock);
        CannotAcquireLockException serialization = new CannotAcquireLockException("could not serialize access due to concurrent update");
        assertThatThrownBy(() -> TransferGround.refusedUnlessPassing(serialization)).isSameAs(serialization);
        UncategorizedSQLException lockTimeout = new UncategorizedSQLException("clearance", "SELECT 1",
                new SQLException("ERROR: canceling statement due to lock timeout", "55P03"));
        assertThatThrownBy(() -> TransferGround.refusedUnlessPassing(lockTimeout)).isSameAs(lockTimeout);
    }

    @Test
    void aRefusalIsTheAnswersRefusalInTheDatabasesWords() {
        Map<String, Object> coded = TransferGround.refusedUnlessPassing(
                new DataIntegrityViolationException("TCL_LEVEL_BASIS: the approval document's levels do not show a step-down"));
        assertThat((Map<String, Object>) coded.get("refused")).containsEntry("code", "TCL_LEVEL_BASIS")
                .containsEntry("words", "the approval document's levels do not show a step-down");
        // a statement stopped for its time is not run again (it would only take as long again): it is said, the transfer stands
        Map<String, Object> stopped = TransferGround.refusedUnlessPassing(new QueryTimeoutException("canceling statement due to statement timeout"));
        assertThat((Map<String, Object>) stopped.get("refused")).containsEntry("code", "TCL_REFUSED");
    }
}
