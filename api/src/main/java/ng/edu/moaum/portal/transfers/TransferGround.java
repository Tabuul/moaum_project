package ng.edu.moaum.portal.transfers;

import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.DeadlockRetry;
import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.SavepointManager;

/**
 * V789: the ground of a transfer recorded at its approval — "this transfer is for academic underperformance", with the Senate or
 * committee reference and the officer's note — carried by the single swap, the bulk swap, the restore of an approved transfer and the
 * IDT's final approval. With it the transfer's carry-over clearance (registration.transfer_clearance) is recorded in the same transaction
 * as the transfer, so the former department's carry-overs are cleared at the moment the transfer is approved, once the level is stepped
 * down; without it the transfer is listed on Transfer carry-over clearance for the ground to be recorded there.
 *
 * <p>The office and the form's own fields are checked BEFORE the transfer is written ({@link #before}: the database's
 * registration.transfer_clearance_office_or_refuse, 42501 → 403 TCL_OFFICE; then TCL_REFERENCE and TCL_REASON), so a refusal of them
 * refuses the whole request. Everything decided after the transfer (an exclusion, a basis that does not hold, a swap that ended FAILED)
 * never undoes it: {@link #at} records the clearance by registration.transfer_clearance_at_transfer under a savepoint and answers its
 * refusal as {@code {"refused": {"code", "words"}}} (the design's D19). A passing clash (a deadlock, a serialization failure, a lock not
 * had in time: {@link DeadlockRetry#passing}) is not a refusal: it ends the whole call, transfer and all, and the door, run under
 * {@link DeadlockRetry}, runs it again in a fresh transaction (review C14), so the ground is never lost to a moment's clash.
 *
 * @param ground            UNDERPERFORMANCE, or null for no ground (the transfer is listed for review)
 * @param reference         the Senate or committee reference that approved the transfer
 * @param note              the officer's words, ten characters or more
 * @param newLevel          IDT: the level the student is stepped down to (written on the application, registration.transfer_clearance_idt_level);
 *                          a restore or a late swap: the new level the approval document states
 * @param previousLevel     a restore or a late swap: the level the approval document states the student held before the transfer
 * @param effectiveSemester the semester the transfer took effect in, when the officer states it
 * @param effectiveSession  the session the transfer took effect in, when the officer states it
 */
public record TransferGround(@Pattern(regexp = "UNDERPERFORMANCE") String ground, @Size(max = 120) String reference,
                             @Size(max = 600) String note, @Min(100) @Max(600) Integer newLevel, @Min(100) @Max(600) Integer previousLevel,
                             @Min(1) @Max(2) Integer effectiveSemester, @Pattern(regexp = "^[0-9]{4}/[0-9]{4}$") String effectiveSession) {

    private static final tools.jackson.databind.ObjectMapper JSON = new tools.jackson.databind.ObjectMapper();
    private static final java.util.regex.Pattern CODED = java.util.regex.Pattern.compile("^([A-Z][A-Z0-9_]{3,60}): (.+)$", java.util.regex.Pattern.DOTALL);

    /** whether a body's ground is given: UNDERPERFORMANCE ticked (a null ground, or a ground left unticked, records nothing) */
    public static boolean given(TransferGround g) {
        return g != null && g.ground() != null && !g.ground().isBlank();
    }

    /** the reference as recorded: trimmed, or null when blank */
    public String trimmedReference() {
        return reference == null || reference.isBlank() ? null : reference.trim();
    }

    /** the note as recorded: trimmed, or null when blank */
    public String trimmedNote() {
        return note == null || note.isBlank() ? null : note.trim();
    }

    /**
     * Before the transfer is written, when a ground is given: the office first (the database's C23 — an office outside the Academic
     * Office, the Registrar, the Deputy Registrar and the Super Administrator is refused TCL_OFFICE, 403, and nothing is written), then
     * the reference (TCL_REFERENCE) and the note (TCL_REASON) in the database's words (422).
     */
    public static void before(JdbcClient jdbc, TransferGround g) {
        if (!given(g)) {
            return;
        }
        jdbc.sql("SELECT registration.transfer_clearance_office_or_refuse('DECIDE')").query().listOfRows();
        String ref = g.trimmedReference();
        if (ref == null || ref.length() < 3) {
            throw new DomainRuleViolation("TCL_REFERENCE", "give the Senate or committee reference that approved the transfer for academic underperformance",
                    new DomainRuleViolation.Remedy("Write the reference of the Senate or committee decision (3 to 120 characters).", "You"));
        }
        String note = g.trimmedNote();
        if (note == null || note.length() < 10) {
            throw new DomainRuleViolation("TCL_REASON", "say why, in ten characters or more",
                    new DomainRuleViolation.Remedy("Say why the transfer was made, in ten characters or more.", "You"));
        }
    }

    /**
     * After the transfer function returns, in the same transaction: the clearance recorded by registration.transfer_clearance_at_transfer
     * (C21) for the source named — 'SWAP' (the programme swap's id), 'RESTORE' (the prior transfer's id) or 'IDT' (the application's id) —
     * with the approval document's levels where given. C21 catches its own refusals; anything else it raises is caught here at a
     * savepoint, so the transfer always stands — except a passing clash, which is thrown on (rolled back to the savepoint first) so
     * the door's {@link DeadlockRetry} runs the whole call again (review C14). The answer is C21's object (C9's, or
     * {@code {"id", "ref", "state", "refused"}}).
     */
    public static Map<String, Object> at(JdbcClient jdbc, SavepointManager tx, String kind, UUID source, TransferGround g,
                                         Integer previousLevel, Integer newLevel) {
        Object sp = tx.createSavepoint();
        try {
            String text = jdbc.sql("SELECT registration.transfer_clearance_at_transfer(:k, :id, :ref, :note, :prev, :new, :sem, :ses)::text")
                    .param("k", kind).param("id", source).param("ref", g.trimmedReference(), Types.VARCHAR).param("note", g.trimmedNote(), Types.VARCHAR)
                    .param("prev", previousLevel, Types.INTEGER).param("new", newLevel, Types.INTEGER)
                    .param("sem", g.effectiveSemester(), Types.INTEGER).param("ses", blank(g.effectiveSession()), Types.VARCHAR)
                    .query(String.class).single();
            tx.releaseSavepoint(sp);
            return json(text);
        } catch (DataAccessException e) {
            tx.rollbackToSavepoint(sp);
            return refusedUnlessPassing(e);
        }
    }

    /** a failure caught at a clearance's savepoint, already rolled back to it: a passing clash (a deadlock, a serialization failure, a
     *  lock not had in time: {@link DeadlockRetry#passing}) is thrown on, so the door's {@link DeadlockRetry} runs the whole call again
     *  (review C14); anything else is the answer's {@code {"refused": {"code", "words"}}} */
    static Map<String, Object> refusedUnlessPassing(DataAccessException e) {
        if (DeadlockRetry.passing(e)) {
            throw e;
        }
        return refused(e);
    }

    /** a jsonb answer (as text) as a map; an empty map for none */
    public static Map<String, Object> json(String text) {
        if (text == null || text.isBlank()) {
            return new LinkedHashMap<>();
        }
        LinkedHashMap<String, Object> m = JSON.readValue(text, new tools.jackson.core.type.TypeReference<LinkedHashMap<String, Object>>() { });
        return m == null ? new LinkedHashMap<>() : m;
    }

    /** a database refusal caught after the transfer, as the answer's {@code {"refused": {"code", "words"}}} */
    public static Map<String, Object> refused(Exception e) {
        String message = databaseMessage(e);
        java.util.regex.Matcher m = message == null ? null : CODED.matcher(message);
        Map<String, Object> why = new LinkedHashMap<>();
        if (m != null && m.matches()) {
            why.put("code", m.group(1));
            why.put("words", m.group(2));
        } else {
            why.put("code", "TCL_REFUSED");
            why.put("words", message == null ? "The carry-over clearance could not be recorded." : message);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("refused", why);
        return out;
    }

    /** the database's own words of a failure (the server message of the first PostgreSQL error in its causes), else its message */
    static String databaseMessage(Throwable e) {
        for (Throwable c = e; c != null; c = c.getCause() == c ? null : c.getCause()) {
            if (c instanceof org.postgresql.util.PSQLException pg) {
                return pg.getServerErrorMessage() != null ? pg.getServerErrorMessage().getMessage() : pg.getMessage();
            }
        }
        return e.getMessage();
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
