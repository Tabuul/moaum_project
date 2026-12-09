package ng.edu.moaum.portal;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * V815: the invented payments the income report's integration tests read. Every row is written straight into the ledger with its own
 * confirmation moment, in a year of the last century that no payment, refund or wallet credit on the database carries, so the figures
 * of a window of that year are the fixture's alone and a test can state them to the kobo; nothing here reads or changes another
 * test's rows. {@link #drop()} takes the rows out again (the references, the refunds, the wallet credits, the gateway events), best
 * effort: a ledger that refuses a delete leaves the year used and the next run draws another.
 *
 * <p>The main set, in the window 5 to 14 July of {@link #year}, all in the test's own far-future session:
 * <ul>
 *   <li>the College student sC: school fees 70,000 (20,000 refunded against it), two "Other payment (integration test)" payments of
 *       5,000 (refunded in full) and 3,000, one payment of 9,000 that PAYDirect reversed, a school fee of 6,000 settled from NELFUND's
 *       wallet and one of 2,000 carried, a pending school fee of 30,000 and an expired transcript fee of 4,000 (never income);</li>
 *   <li>the College student sW (the old portal's E-Wallet): a top-up of 10,000, a school fee of 15,000 paid from the wallet (only 5,000
 *       of it received), an acceptance letter of 4,000 imported from the old portal, a refund of 3,000 that names no payment and a
 *       NELFUND credit of 7,000 into the wallet;</li>
 *   <li>the student sO of another faculty: school fees 60,000, and 12,000 on 30 June (the previous period of a ten-day comparison);</li>
 *   <li>an applicant to a programme the register does not know (no faculty): an acceptance fee of 2,500.</li>
 * </ul>
 * University-wide: 8 payments, 159,500.00 received; the College: 6 payments, 97,000.00.
 */
@SuppressWarnings("unchecked")
final class IncomeFixture {

    final ItSupport it;
    final JdbcClient jdbc;
    final int sessionYear;
    final String session;
    /** the year of the window: 5 to 14 July of it holds the main set */
    final int year;
    final int n;
    final String from;
    final String to;

    final String collegeProgramme = "C00061";
    final String otherProgramme = "C00023";
    final String collegeFaculty;
    final String otherFaculty;

    final String cName;
    final String wName;
    final String oName;
    UUID sC;
    UUID sW;
    UUID sO;

    String refSchool;          // sC 70,000, refunded 20,000
    String refOtherRefunded;   // sC 5,000, refunded in full
    String refOther;           // sC 3,000
    String refReversed;        // sC 9,000, reversed by PAYDirect
    String refNelfund;         // sC 6,000 from NELFUND's wallet
    String refCarried;         // sC 2,000 carried
    String refPending;
    String refExpired;
    String refTopUp;           // sW 10,000
    String refWalletFee;       // sW 15,000, 10,000 covered by the top-up
    String refAcceptanceOld;   // sW 4,000
    String refOtherFaculty;    // sO 60,000
    String refPrevious;        // sO 12,000 on 30 June
    String refApplicant;       // the applicant with no faculty, 2,500
    String logIdSettled;

    private final List<String> payments = new ArrayList<>();
    private final List<String> applicantReferences = new ArrayList<>();
    private final List<String> refunds = new ArrayList<>();
    private final List<String> walletCredits = new ArrayList<>();
    private final List<String> logIds = new ArrayList<>();

    IncomeFixture(ItSupport it, JdbcClient jdbc) {
        this.it = it;
        this.jdbc = jdbc;
        this.sessionYear = it.freeYear(3000, 3400);
        this.session = sessionYear + "/" + (sessionYear + 1);
        it.session(session, sessionYear);
        this.year = freeWindowYear();
        this.n = it.freeDraw(1000, 10000, k -> List.of("MOAUM/ADM/81/10" + k, "MOAUM/MED/81/1" + k, "ZZINCC" + k, "MOAUM/ADM/81/20" + k,
                "MOAUM/MTC/81/2" + k, "ZZINCO" + k, "MOAUM/ADM/81/30" + k, "MOAUM/MED/81/3" + k, "ZZINCW" + k));
        this.cName = "ZZINCC" + n;
        this.oName = "ZZINCO" + n;
        this.wName = "ZZINCW" + n;
        this.from = year + "-07-05";
        this.to = year + "-07-14";
        this.collegeFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = :c").param("c", collegeProgramme).query(String.class).single();
        this.otherFaculty = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE code = :c").param("c", otherProgramme).query(String.class).single();
    }

    /** a year in which nothing on the database was confirmed, refunded or credited: the window of a test of its own */
    private int freeWindowYear() {
        for (int i = 0; i < 400; i++) {
            // from 1925: Lagos has kept UTC+1 all year since 1919 (before it the zone was +00:13:35, +00:30 or GMT, and a boundary written as +01 would not be a Lagos boundary)
            int y = ThreadLocalRandom.current().nextInt(1925, 1990);
            String a = (y - 1) + "-01-01 00:00:00+01";
            String b = (y + 2) + "-01-01 00:00:00+01";
            boolean used = jdbc.sql("""
                    SELECT EXISTS (SELECT 1 FROM finance.payment_reference WHERE confirmed_at >= CAST(:a AS timestamptz) AND confirmed_at < CAST(:b AS timestamptz))
                        OR EXISTS (SELECT 1 FROM admissions.fee_reference WHERE confirmed_at >= CAST(:a AS timestamptz) AND confirmed_at < CAST(:b AS timestamptz))
                        OR EXISTS (SELECT 1 FROM finance.refund WHERE paid_at >= CAST(:a AS timestamptz) AND paid_at < CAST(:b AS timestamptz))
                        OR EXISTS (SELECT 1 FROM finance.wallet_entry WHERE at >= CAST(:a AS timestamptz) AND at < CAST(:b AS timestamptz))
                    """).param("a", a).param("b", b).query(Boolean.class).single();
            if (!used) return y;
        }
        throw new IllegalStateException("no year of the last century is free of payments");
    }

    /** a moment of the window's year, Lagos time: at("07-05", "10:00:00") */
    String at(String monthDay, String time) {
        return year + "-" + monthDay + " " + time + "+01";
    }

    private String unique(String prefix) {
        return prefix + n + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    // ── the rows ──

    /** a confirmed payment of a student, written as the Bursary's confirmation would leave it, at the moment given */
    String pay(UUID student, String purpose, int amount, String at, String channel, String note) {
        String ref = unique("INC");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (id, student_id, session, reference, purpose, amount, generated_at, expires_at, confirmed_at,
                                                       confirmed_by, channel, note, receipt_no)
                VALUES (gen_random_uuid(), :st, :ses, :ref, :purpose, :amt, CAST(:at AS timestamptz) - interval '1 hour',
                        CAST(:at AS timestamptz) + interval '1 day', CAST(:at AS timestamptz), gen_random_uuid(), :ch, :note, :rc)
                """).param("st", student).param("ses", session).param("ref", ref).param("purpose", purpose).param("amt", amount)
                .param("at", at).param("ch", channel).param("note", note).param("rc", "RC-" + ref).update());
        payments.add(ref);
        return ref;
    }

    String pay(UUID student, String purpose, int amount, String at) {
        return pay(student, purpose, amount, at, "bank", "integration test");
    }

    /** a reference that was never paid: pending, or expired a day ago */
    String unpaid(UUID student, String purpose, int amount, String at, boolean expired) {
        String ref = unique("INC");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.payment_reference (id, student_id, session, reference, purpose, amount, generated_at, expires_at)
                VALUES (gen_random_uuid(), :st, :ses, :ref, :purpose, :amt, CAST(:at AS timestamptz),
                        CASE WHEN :exp THEN CAST(:at AS timestamptz) + interval '1 hour' ELSE now() + interval '1 day' END)
                """).param("st", student).param("ses", session).param("ref", ref).param("purpose", purpose).param("amt", amount)
                .param("at", at).param("exp", expired).update());
        payments.add(ref);
        return ref;
    }

    /** a refund of a payment, paid */
    void refundPaid(UUID student, String source, int amount) {
        UUID p1 = it.person(it.freeNumber("ZZ-INC-RF-", 6), "ZZINCREFUND");
        UUID p2 = it.person(it.freeNumber("ZZ-INC-RF-", 6), "ZZINCREFUND");
        String ref = unique("RF-INC-");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.refund (reference, student_id, payer, reason, amount, state, proposed_by, approved_by, approved_at, paid_at, paid_by, source_reference)
                VALUES (:r, :s, 'Student', 'integration test', :a, 'PAID', :p1, :p2, now(), now(), :p2, :src)
                """).param("r", ref).param("s", student).param("a", amount).param("p1", p1).param("p2", p2).param("src", source).update());
        refunds.add(ref);
    }

    /** a refund that names no payment (an overpayment no single payment covers), paid on the day given */
    void refundNamingNoPayment(UUID student, int amount, String paidAt, String paidOn) {
        String ref = unique("RF-INC-");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.refund (id, reference, student_id, payer, reason, amount, bank_name, account_name, state, proposed_by, proposed_at,
                                            approved_by, approved_at, paid_at, paid_by, paid_reference, paid_on)
                VALUES (gen_random_uuid(), :r, :s, 'Integration test', 'overpaid school fees', :a, 'Test Bank', 'Integration test', 'PAID', gen_random_uuid(),
                        CAST(:at AS timestamptz) - interval '2 days', gen_random_uuid(), CAST(:at AS timestamptz) - interval '1 day', CAST(:at AS timestamptz),
                        gen_random_uuid(), :pr, CAST(:on AS date))
                """).param("r", ref).param("s", student).param("a", amount).param("at", paidAt).param("pr", "TRF-" + ref).param("on", paidOn).update());
        refunds.add(ref);
    }

    /** NELFUND's (or a sponsor's) credit into a student's wallet */
    void funderCredit(UUID student, int amount, String at) {
        String ref = unique("NEL-INC-");
        it.db(() -> jdbc.sql("""
                INSERT INTO finance.wallet_entry (id, student_id, session, kind, amount, reference, note, at, source_code)
                VALUES (gen_random_uuid(), :s, :ses, 'CREDIT', :a, :r, 'NELFUND remittance (integration test)', CAST(:at AS timestamptz), 'NELFUND')
                """).param("s", student).param("ses", session).param("a", amount).param("r", ref).param("at", at).update());
        walletCredits.add(ref);
    }

    /** the payment's own SETTLED notification from PAYDirect, and (when reversed) the reversal notice that carries its Payment Log Id */
    String settledEvent(String reference, int amount, boolean alsoReversalNotice) {
        String logId = "ITINC" + n + "X" + (System.nanoTime() % 1_000_000_000L);
        it.db(() -> {
            jdbc.sql("""
                    INSERT INTO finance.gateway_event (gateway, source, event, reference, gateway_ref, amount, signature_ok, outcome)
                    VALUES ('paydirect', 'WEBHOOK', 'notification', :r, :l, :a, true, 'SETTLED')
                    """).param("r", reference).param("l", logId).param("a", amount).update();
            if (alsoReversalNotice) {
                jdbc.sql("""
                        INSERT INTO finance.paydirect_inbox (payment_log_id, is_reversal, reference, amount, payment, state)
                        VALUES (:l, true, :r, :neg, '{"IsReversal": "True"}'::jsonb, 'SETTLED')
                        """).param("l", logId).param("r", reference).param("neg", -amount).update();
            }
            return null;
        });
        logIds.add(logId);
        return logId;
    }

    /** a second, third... notification for a payment already settled: what a gateway that calls back twice leaves */
    void duplicateCallbacks(String reference, int amount, String logId, int times) {
        it.db(() -> {
            for (int i = 0; i < times; i++) {
                jdbc.sql("""
                        INSERT INTO finance.gateway_event (gateway, source, event, reference, gateway_ref, amount, signature_ok, outcome)
                        VALUES ('paydirect', 'WEBHOOK', 'notification', :r, :l, :a, true, 'ALREADY_SETTLED')
                        """).param("r", reference).param("l", logId + "D" + i).param("a", amount).update();
                logIds.add(logId + "D" + i);
            }
            return null;
        });
    }

    /** an open REVERSED event of the payment's reversal (the Bursary resolves it, saying whether the payment stands); its id */
    UUID reversedEvent(String reference, String logId, int amount) {
        return it.db(() -> jdbc.sql("""
                INSERT INTO finance.gateway_event (gateway, source, event, reference, gateway_ref, amount, signature_ok, outcome)
                VALUES ('paydirect', 'WEBHOOK', 'notification', :r, :l, :neg, true, 'REVERSED') RETURNING id
                """).param("r", reference).param("l", logId).param("neg", -amount).query(UUID.class).single());
    }

    /** an applicant's confirmed fee; the programme is a name the register may or may not know (an unknown one has no faculty) */
    String applicantFee(String kind, int amount, String at, String programmeName) {
        String ref = unique("INCAPP");
        long jambTail = ThreadLocalRandom.current().nextLong(1_000_000L, 10_000_000L);
        it.db(() -> {
            UUID cand = UUID.randomUUID();
            UUID acct = UUID.randomUUID();
            UUID app = UUID.randomUUID();
            String jamb = sessionYear + String.valueOf(jambTail);
            jdbc.sql("""
                    INSERT INTO admissions.candidate (id, session, jamb_reg_no, surname, other_names, programme, entry_mode, entry_level, offer_state, sex)
                    VALUES (:c, :s, :j, 'ZZINCAPP', 'Applicant', :p, 'UTME', 100, 'PROPOSED', 'F')
                    """).param("c", cand).param("s", session).param("j", jamb).param("p", programmeName).update();
            jdbc.sql("""
                    INSERT INTO admissions.applicant_account (id, session, candidate_id, jamb_key, email, phone, password_hash)
                    VALUES (:a, :s, :c, :j, :e, '08031810000', 'SET_ON_FIRST_LOGIN')
                    """).param("a", acct).param("s", session).param("c", cand).param("j", jamb).param("e", "zz.inc" + jambTail + "@example.com").update();
            jdbc.sql("INSERT INTO admissions.application (id, account_id, candidate_id, session, application_no) VALUES (:id, :a, :c, :s, :no)")
                    .param("id", app).param("a", acct).param("c", cand).param("s", session).param("no", String.format("APP/91/%06d", jambTail % 1_000_000L)).update();   // ck_app_no: APP/NN/NNNNNN
            jdbc.sql("""
                    INSERT INTO admissions.fee_reference (id, application_id, kind, reference, amount, expires_at, confirmed_at, confirmed_by, channel, receipt_no)
                    VALUES (gen_random_uuid(), :a, :k, :r, :amt, CAST(:at AS timestamptz) + interval '1 day', CAST(:at AS timestamptz), gen_random_uuid(), 'BANK', :rc)
                    """).param("a", app).param("k", kind).param("r", ref).param("amt", amount).param("at", at).param("rc", "RC-" + ref).update();
            return null;
        });
        applicantReferences.add(ref);
        return ref;
    }

    UUID collegeStudent(String surname, String admissionTail, String matricTail) {
        return it.student(surname, collegeProgramme, "MOAUM/ADM/81/" + admissionTail + n, "MOAUM/MED/81/" + matricTail + n, 300);
    }

    // ── the sets ──

    /** the main set of the class comment; the references are left in the fields */
    void buildMain() {
        sC = collegeStudent(cName, "10", "1");
        sW = collegeStudent(wName, "30", "3");
        sO = it.student(oName, otherProgramme, "MOAUM/ADM/81/20" + n, "MOAUM/MTC/81/2" + n, 300);
        String school = "School fees " + session;
        String other = "Other payment (integration test) " + n;

        refSchool = pay(sC, school, 70000, at("07-05", "10:00:00"));
        refundPaid(sC, refSchool, 20000);
        refOtherRefunded = pay(sC, other, 5000, at("07-06", "10:00:00"));
        refundPaid(sC, refOtherRefunded, 5000);
        refOther = pay(sC, other, 3000, at("07-07", "10:00:00"));
        refReversed = pay(sC, "Other payment reversed (integration test) " + n, 9000, at("07-08", "10:00:00"));
        logIdSettled = settledEvent(refReversed, 9000, true);
        refNelfund = pay(sC, school, 6000, at("07-08", "11:00:00"), "NELFUND wallet", "integration test");
        refCarried = pay(sC, school, 2000, at("07-08", "12:00:00"), "CARRIED", "integration test");
        refPending = unpaid(sC, school, 30000, at("07-06", "09:00:00"), false);
        refExpired = unpaid(sC, "Transcript fee (integration test)", 4000, at("07-06", "09:30:00"), true);
        // a payment the gateway called back about three times: one payment
        String callbackLog = settledEvent(refSchool, 70000, false);
        duplicateCallbacks(refSchool, 70000, callbackLog, 2);

        refTopUp = pay(sW, "E-WALLET TOP-UP (legacy)", 10000, at("07-09", "09:00:00"), "Legacy", "Legacy import · Bank");
        refWalletFee = pay(sW, "School fees (legacy)", 15000, at("07-10", "09:00:00"), "Legacy", "Legacy import · E-Wallet");
        refAcceptanceOld = pay(sW, "ACCEPTANCE LETTER (legacy)", 4000, at("07-10", "10:00:00"), "Legacy", "Legacy import · Bank");
        refundNamingNoPayment(sW, 3000, at("07-13", "10:00:00"), year + "-07-13");
        funderCredit(sW, 7000, at("07-13", "11:00:00"));

        refOtherFaculty = pay(sO, school, 60000, at("07-11", "10:00:00"));
        refPrevious = pay(sO, school, 12000, at("06-30", "10:00:00"));

        refApplicant = applicantFee("ACCEPTANCE", 2500, at("07-12", "10:00:00"), "ZZ INCOME NO SUCH PROGRAMME " + n);
    }

    /** the item name a purpose of the "Other payment (integration test)" kind takes on the report (an unclassified description, in capitals) */
    String otherItem() {
        return ("Other payment (integration test) " + n).toUpperCase();
    }

    String reversedItem() {
        return ("Other payment reversed (integration test) " + n).toUpperCase();
    }

    /** takes the rows out again; a delete the ledger refuses is left, and the year stays used */
    void drop() {
        for (String sql : List.of(
                "DELETE FROM finance.refund WHERE reference = ANY (string_to_array(:v, '|'))",
                "DELETE FROM finance.wallet_entry WHERE reference = ANY (string_to_array(:v, '|'))",
                "DELETE FROM finance.paydirect_inbox WHERE payment_log_id = ANY (string_to_array(:v, '|'))",
                "DELETE FROM finance.gateway_event WHERE gateway_ref = ANY (string_to_array(:v, '|'))",
                "DELETE FROM finance.payment_reference WHERE reference = ANY (string_to_array(:v, '|'))",
                "DELETE FROM admissions.fee_reference WHERE reference = ANY (string_to_array(:v, '|'))")) {
            List<String> values = sql.contains("finance.refund") ? refunds : sql.contains("wallet_entry") ? walletCredits
                    : sql.contains("paydirect_inbox") || sql.contains("gateway_event") ? logIds : sql.contains("admissions.fee_reference") ? applicantReferences : payments;
            if (values.isEmpty()) continue;
            try {
                it.db(() -> jdbc.sql(sql).param("v", String.join("|", values)).update());
            } catch (RuntimeException ignored) {
                // an append-only table keeps its rows: the window's year is then used, and the next run draws another
            }
        }
    }
}
