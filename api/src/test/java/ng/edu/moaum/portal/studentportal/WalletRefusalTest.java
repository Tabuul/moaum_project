package ng.edu.moaum.portal.studentportal;

import static org.assertj.core.api.Assertions.assertThat;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.junit.jupiter.api.Test;
import org.postgresql.util.PSQLException;
import org.postgresql.util.PSQLState;
import org.springframework.dao.DataIntegrityViolationException;

/** V795: "Apply to all" reads a refused session's code and words — the database's "CODE: words", or a domain rule's — to say why it passed it over. */
class WalletRefusalTest {

    @Test
    void aDatabaseRefusalGivesItsCodeAndWords() {
        RuntimeException e = new DataIntegrityViolationException("refused",
                new PSQLException("WALLET_PAST_UNDER_REVIEW: the 2024/2025 school fees are under review with the Bursary", PSQLState.CHECK_VIOLATION));
        String[] why = StudentPortalService.refusal(e);
        assertThat(why[0]).isEqualTo("WALLET_PAST_UNDER_REVIEW");
        assertThat(why[1]).startsWith("the 2024/2025 school fees");
    }

    @Test
    void aDomainRuleGivesItsCodeAndAnUncodedFailureIsNotARefusal() {
        assertThat(StudentPortalService.refusal(new DomainRuleViolation("HFA_PERIOD", "Choose the session to pay for."))).containsExactly("HFA_PERIOD", "Choose the session to pay for.");
        assertThat(StudentPortalService.refusal(new DataIntegrityViolationException("x", new PSQLException("duplicate key value", PSQLState.UNIQUE_VIOLATION)))[0])
                .isEqualTo("DATABASE_REFUSED");
        assertThat(StudentPortalService.refusal(new IllegalStateException("boom"))[0]).isEqualTo("REFUSED");
    }
}
