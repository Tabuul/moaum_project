package ng.edu.moaum.portal.jupeb;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

/**
 * The one place for the JUPEB portal's rule on a candidate's own number as a password (V718, after V428's rule for everyone
 * else). The application number — this portal's, or the old portal's App No kept as legacy_ref — is the first password of a
 * student uploaded from the old portal (jupeb.first_password_opens: compared at the door, never hashed into the account) and
 * is never the chosen one: the change of password and the reset link both refuse it. The JUPEB door's and the CBT door's
 * gates share the words that send a candidate still on a first password to choose their own.
 *
 * <p>The two resets an officer makes for a candidate — ICT Support on the JUPEB record and the JUPEB Office on the candidate's
 * record — are the same two acts, kept here so that neither door drifts from the other: a one-hour, single-use link sent to the
 * candidate's email (only its hash kept), or a temporary password for one sign-in within 24 hours, changed at it.
 */
public final class JupebPasswords {

    private JupebPasswords() {
    }

    /** whether the text, however its letters and spaces are typed, is one of the account's numbers */
    static boolean isOwnNumber(JdbcClient jdbc, UUID account, String text) {
        return Boolean.TRUE.equals(jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM jupeb.application x WHERE x.account_id = :a
                                  AND upper(regexp_replace(:p, '\\s+', '', 'g')) IN (upper(x.application_no), upper(nullif(x.legacy_ref, ''))))
                """).param("a", account).param("p", text).query(Boolean.class).single());
    }

    private static final String LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    /** the link that was sent: the reset row, and the account's email as an officer may see it said */
    record Link(UUID reset, String sentTo) {
    }

    /** the temporary password, returned once to the officer who issued it; never stored readable */
    record Temporary(String password, OffsetDateTime expiresAt) {
    }

    static String sha256(String s) {
        try {
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(s.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String masked(String email) {
        return email != null && email.indexOf('@') > 1 ? email.charAt(0) + "***" + email.substring(email.indexOf('@') - 1) : "***";
    }

    private static String initial(String by) {
        return by.isEmpty() ? by : Character.toUpperCase(by.charAt(0)) + by.substring(1);
    }

    /**
     * a one-hour reset link for the account of the application, sent by email to the candidate (jupeb.tell); {@code by} names
     * who started it in the candidate's words ("ICT Support", "the JUPEB Office"). The password is not touched until the
     * candidate uses the link.
     */
    static Link sendLink(JdbcClient jdbc, String portalUrl, UUID app, String by) {
        UUID account = jdbc.sql("SELECT account_id FROM jupeb.application WHERE id = :a").param("a", app).query(UUID.class).single();
        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = HexFormat.of().formatHex(raw);
        UUID reset = jdbc.sql("INSERT INTO jupeb.password_reset (account_id, token_hash, expires_at) VALUES (:acc, :h, now() + interval '1 hour') RETURNING id")
                .param("acc", account).param("h", sha256(token)).query(UUID.class).single();
        jdbc.sql("SELECT jupeb.tell(:a, :s, :b)").param("a", app).param("s", "Your JUPEB portal password reset")
                .param("b", "Your JUPEB portal password reset has been initiated by " + by + ". Follow the secure instructions to create a new password: open this link within the hour and choose a new one.\n\n"
                        + portalUrl + "/jupeb/reset?token=" + token + "\n\nThe link works once. " + initial(by) + " never sees or sets your password. If you did not ask for this, ignore this message and tell " + by + ".")
                .query().listOfRows();
        String email = jdbc.sql("SELECT email FROM jupeb.account WHERE id = :acc").param("acc", account).query(String.class).single();
        return new Link(reset, masked(email));
    }

    /**
     * a temporary password for the account of the application: one sign-in within 24 hours, at which the candidate chooses
     * their own (V347); the lock and the failed attempts cleared, every session of the account ended. It replaces the password
     * the candidate had, and a first password on the application number stops opening the account (V718).
     */
    static Temporary issueTemporary(JdbcClient jdbc, BCryptPasswordEncoder encoder, UUID app, UUID issuedBy, String by) {
        UUID account = jdbc.sql("SELECT account_id FROM jupeb.application WHERE id = :a").param("a", app).query(UUID.class).single();
        StringBuilder pw = new StringBuilder(12);
        for (int i = 0; i < 12; i++) pw.append(LETTERS.charAt(RANDOM.nextInt(LETTERS.length())));
        OffsetDateTime until = OffsetDateTime.now().plusHours(24);
        jdbc.sql("""
                UPDATE jupeb.account SET password_hash = :h, must_change_password = true, failed_attempts = 0, locked_until = NULL,
                       temp_expires_at = :until, temp_issued_by = :by, temp_used_at = NULL WHERE id = :acc
                """).param("h", encoder.encode(pw.toString())).param("until", until).param("by", issuedBy).param("acc", account).update();
        JupebView.endSessions(jdbc, account, null, "temporary password issued by " + by);
        return new Temporary(pw.toString(), until);
    }

    static DomainRuleViolation numberIsNoPassword() {
        return new DomainRuleViolation("JUPEB_PASSWORD_IS_NUMBER", "Your application number cannot be your password.",
                new DomainRuleViolation.Remedy("Choose a password that is not your application number.", "You"));
    }

    /** V356: a first password opens the portal to read and to choose a password, nothing else — on the server, not only on the page */
    public static DomainRuleViolation changeFirst() {
        return new DomainRuleViolation("JUPEB_PASSWORD_CHANGE_FIRST", "Choose your own password first: your application number or a temporary password only opens the portal to change it.",
                new DomainRuleViolation.Remedy("Change your password, then carry on.", "You"));
    }
}
