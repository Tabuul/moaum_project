package ng.edu.moaum.portal.finance;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * V811, V815: the as-of time of an enquiry or a report — the one a screen sent back (the first page's), or now on the first read.
 * Shared by the payment enquiry and the income report so both read the ledger at one instant.
 */
final class AsOf {

    private AsOf() {
    }

    /** an as-of time sent back by the screen, or now (UTC, microseconds) when none was sent; one in the future is refused */
    static String resolve(JdbcClient jdbc, String given) {
        if (given == null || given.isBlank()) {
            return jdbc.sql("SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"')").query(String.class).single();
        }
        try {
            Instant at = OffsetDateTime.parse(given.trim()).toInstant();
            if (at.isAfter(Instant.now().plusSeconds(300))) {
                throw new DomainRuleViolation("ENQUIRY_AS_OF", "The enquiry's time is in the future.");
            }
            return given.trim();
        } catch (DateTimeParseException e) {
            throw new DomainRuleViolation("ENQUIRY_AS_OF", "The enquiry's time is not one the portal gave.");
        }
    }
}
