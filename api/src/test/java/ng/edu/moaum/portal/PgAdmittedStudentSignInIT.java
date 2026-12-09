package ng.edu.moaum.portal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

import ng.edu.moaum.portal.studentportal.StudentAuthService;

/**
 * V817: the University's word of 9 December 2026, "pdg admitted student cant login nor change password" — a postgraduate applicant
 * the old portal admitted and V712 put on the register, who signs in to the student portal with the admission number and the password
 * chosen on the applicant portal, as the applicant's page says. The password chosen on the applicant portal reaches the student
 * account whatever came before it — the School's reset of the applicant's password, or a first sign-in of the student on the admission
 * number left without choosing; a student's own password, an ICT Support reset and a temporary password are left as they are; the
 * applicant portal refuses a password that is, or carries, the student's own admission or matriculation number (the student door
 * refuses such a password for ever), on the change page and on the reset link alike; the applicant's page says whether the student
 * account is still on its first password; and ICT Support's reset to the default credential, once refused for a student with no
 * matriculation number, is made for such a student (never for an undergraduate with none), who then signs in on the admission number
 * and must change it. Made-up applicants of a session and a programme of the run's own. Needs DATABASE_URL.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "moaum.auth.hmac-secret=" + TestTokens.SECRET)
@EnabledIfEnvironmentVariable(named = "DATABASE_URL", matches = ".+")
@SuppressWarnings({"rawtypes", "unchecked"})
class PgAdmittedStudentSignInIT {

    private static final String M = "/api/v1/pg/migration";
    private static final String DESK = "/api/v1/pg/applicant-passwords";
    private static final String BULK = "/api/v1/helpdesk/support/password-reset/bulk";
    private static final String[] NAMES = {"Alpha", "Bravo", "Charlie", "Delta"};

    @Value("${local.server.port}")
    int port;
    @Autowired
    JdbcClient jdbc;
    @Autowired
    PlatformTransactionManager transactions;
    @Autowired
    StudentAuthService studentAuth;

    ItSupport it;
    int year;

    @BeforeEach
    void setUp() {
        it = new ItSupport(port, jdbc, transactions);
    }

    /** an applicant the old portal admitted, as the import left them: the old portal's number, this portal's, and the student record */
    private record Admitted(String oldNo, String applicationNo, String admissionNo, UUID applicant, UUID student) {
    }

    private static Map<String, Object> row(String... kv) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }

    private Map<String, Object> ok(ResponseEntity<Map> r) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(200);
        return r.getBody();
    }

    private static void refused(ResponseEntity<Map> r, String code) {
        assertThat(r.getStatusCode().value()).as(String.valueOf(r.getBody())).isEqualTo(422);
        assertThat(r.getBody().get("code")).isEqualTo(code);
    }

    private ResponseEntity<Map> pgSignIn(String identifier, String password) {
        return it.anon(HttpMethod.POST, "/api/v1/pg/sign-in", Map.of("identifier", identifier, "password", password));
    }

    private ResponseEntity<Map> studentSignIn(String number, String password) {
        return it.anon(HttpMethod.POST, "/api/v1/student-auth/sign-in", Map.of("matricNo", number, "password", password));
    }

    private ResponseEntity<Map> choose(String token, String current, String next) {
        return it.call(token, HttpMethod.POST, "/api/v1/pg/me/password", Map.of("currentPassword", current, "newPassword", next));
    }

    /** the applicant signs in on the number they were given and chooses their own password: the token of that session */
    private String chooses(String signedInWith, String password) {
        ResponseEntity<Map> in = pgSignIn(signedInWith, signedInWith);
        assertThat(in.getStatusCode().value()).as(String.valueOf(in.getBody())).isEqualTo(200);
        assertThat(in.getBody().get("mustChange")).isEqualTo(true);
        String token = String.valueOf(in.getBody().get("token"));
        ok(choose(token, signedInWith, password));
        return token;
    }

    /** made-up applicants the old portal admitted, imported through the migration desk as V712 admits them */
    private List<Admitted> admit(int count) {
        int y = it.freePgYear(7600, 7790, 0, 0);   // its application numbers must not clash with another session's (PG/yy/…)
        year = y;
        String session = y + "/" + (y + 1);
        it.session(session, y);
        String code = it.db(() -> jdbc.sql("""
                SELECT 'C9' || lpad(g::text, 4, '0') FROM generate_series(8000, 9999) g
                 WHERE NOT EXISTS (SELECT 1 FROM ref.programme p WHERE p.code = 'C9' || lpad(g::text, 4, '0')) ORDER BY random() LIMIT 1
                """).query(String.class).single());
        it.db(() -> jdbc.sql("""
                INSERT INTO ref.programme (code, name, dept_code, faculty_code, min_score, archived, category, pg_award)
                SELECT :c, :n, d.code, d.faculty_code, 0, false, 'POST GRADUATE', 'MSC' FROM ref.department d ORDER BY d.code LIMIT 1
                """).param("c", code).param("n", "M.Sc. Admitted Sign-in Check " + y).update());
        String school = it.officer("pgschool", "institution", "University");
        String stamp = String.format("%09d", Math.floorMod(System.nanoTime(), 1_000_000_000L));
        List<Map<String, Object>> rows = new ArrayList<>();
        List<String> olds = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            String old = "S002" + y + stamp + (i + 1);
            olds.add(old);
            rows.add(row("legacyApplicationNo", old, "lastName", "Admittedsignin", "firstName", NAMES[i], "email", "itpgas" + stamp + (i + 1) + "@example.test",
                    "session", session, "programmeCode", code, "admissionStatus", "Admitted", "acceptanceStatus", "Accepted",
                    "acceptanceFeeReference", "ITPGAS-" + stamp + "-" + (i + 1), "acceptanceFeeAmount", "50000", "acceptanceVerification", "Verified",
                    "screeningDecision", "Cleared"));
        }
        Map<String, Object> b = ok(it.call(school, HttpMethod.POST, M + "/batches", Map.of("kind", "ADMITTED", "fileName", "admitted-sign-in.xlsx", "rows", count, "tell", false)));
        String id = String.valueOf(b.get("id"));
        ok(it.call(school, HttpMethod.POST, M + "/batches/" + id + "/rows", Map.of("first", 1, "rows", rows)));
        Map<String, Object> checked = ok(it.call(school, HttpMethod.POST, M + "/batches/" + id + "/check", Map.of("from", 1, "to", count)));
        assertThat(((Number) checked.get("readyToImport")).intValue()).as(String.valueOf(checked)).isEqualTo(count);
        ok(it.call(school, HttpMethod.POST, M + "/batches/" + id + "/import", Map.of("from", 1, "to", count)));
        assertThat(((Number) ok(it.call(school, HttpMethod.POST, M + "/batches/" + id + "/finish", Map.of())).get("created")).intValue()).isEqualTo(count);
        List<Admitted> out = new ArrayList<>();
        for (String old : olds) {
            Map<String, Object> r = jdbc.sql("""
                    SELECT a.application_no, a.applicant_id, a.state, s.id AS student_id, s.admission_no, s.matric_no
                      FROM admissions.pg_legacy_application l JOIN admissions.pg_application a ON a.id = l.application_id
                      LEFT JOIN people.student s ON s.id = a.student_id
                     WHERE l.legacy_application_no = :o
                    """).param("o", old).query().singleRow();
            assertThat(r.get("state")).isEqualTo("ADMITTED");
            assertThat(r.get("matric_no")).as("on the register with an admission number only").isNull();
            out.add(new Admitted(old, String.valueOf(r.get("application_no")), String.valueOf(r.get("admission_no")), (UUID) r.get("applicant_id"), (UUID) r.get("student_id")));
        }
        return out;
    }

    /** the student account as the doors read it, and whether it holds the applicant's password */
    private Map<String, Object> account(Admitted a) {
        return jdbc.sql("""
                SELECT sa.must_change, sa.temp_expires_at IS NULL AS no_temp, sa.support_reset_at IS NOT NULL AS by_support,
                       sa.last_signed_in_at IS NOT NULL AS signed_in, sa.password_hash = p.password_hash AS same_as_applicant
                  FROM iam.student_account sa JOIN admissions.pg_application ap ON ap.student_id = sa.student_id JOIN admissions.pg_applicant p ON p.id = ap.applicant_id
                 WHERE sa.student_id = :s
                """).param("s", a.student()).query().singleRow();
    }

    /** a matriculation number the Registry might issue this student: two digits of the year (padded: the register's shape wants two) and five of the run's own */
    private String matricNumber() {
        return "MOAU/PG/ASI/" + String.format("%02d", year % 100) + "/" + String.format("%05d", Math.floorMod(System.nanoTime(), 100_000L));
    }

    /** the Registry has issued the number: the student is matriculated */
    private void matriculate(Admitted a, String matric) {
        it.db(() -> jdbc.sql("UPDATE people.student SET matric_no = :m, status = 'ACTIVE', matriculated_at = now() WHERE id = :s")
                .param("m", matric).param("s", a.student()).update());
    }

    /** the applicant let past the change page (true: held at it again) without a password chosen: the flag as the School's desk or the migration leaves it */
    private void applicantMustChange(Admitted a, boolean must) {
        it.db(() -> jdbc.sql("UPDATE admissions.pg_applicant SET must_change_password = :m WHERE id = :a").param("m", must).param("a", a.applicant()).update());
    }

    /**
     * a password an applicant chose before the API refused a student's own number: written as the portal writes a chosen password
     * (admissions.pg_applicant_password_set, which the carry to the student account follows), with a cost-12 hash made by the
     * database, because the API no longer takes such a password
     */
    private void chosenBeforeTheRule(Admitted a, String password) {
        it.db(() -> jdbc.sql("SELECT admissions.pg_applicant_password_set(:a, crypt(CAST(:p AS text), gen_salt('bf', 12)))")
                .param("a", a.applicant()).param("p", password).query().singleRow());
    }

    /** what the applicant's page says of the student account: the number is the password / the password chosen here is; neither is true of any other password */
    private void states(String token, boolean onFirstPassword, boolean passwordIsHere) {
        Map<String, Object> st = (Map<String, Object>) ok(it.get(token, "/api/v1/pg/me")).get("student");
        assertThat(st).containsEntry("onFirstPassword", onFirstPassword).containsEntry("passwordIsHere", passwordIsHere);
    }

    /**
     * 1 · the School resets the applicant's password (V706), and the applicant chooses their own: the student account, which the reset
     * left behind on its first password, takes it. V709 carried a chosen password only to an account still holding the applicant's old
     * hash, which the reset had changed — the page said "the password you chose here" and the student door refused it, five tries
     * locked the account, and the one Change Password the student could reach was the applicant portal's.
     */
    @Test
    void thePasswordChosenAfterTheSchoolsResetOpensTheStudentPortal() {
        Admitted a = admit(1).get(0);
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", true).containsEntry("by_support", false).containsEntry("signed_in", false);

        // the School puts the applicant's password back to the application number
        ResponseEntity<Map> reset = it.call(ItSupport.token("ictagent"), HttpMethod.POST, DESK + "/" + a.applicant() + "/reset",
                Map.of("reason", "The applicant forgot the password; identity checked by phone"));
        assertThat(reset.getStatusCode().value()).as(String.valueOf(reset.getBody())).isEqualTo(200);
        assertThat(account(a)).as("the reset reached the applicant only").containsEntry("same_as_applicant", false).containsEntry("must_change", true);

        // the applicant signs in on the application number, and chooses their own
        String chosen = "Chosen-" + year + "-after-reset";
        chooses(a.applicationNo(), chosen);

        // the student door opens with it, on the admission number, and the number opens nothing more
        ResponseEntity<Map> student = studentSignIn(a.admissionNo(), chosen);
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(false);
        assertThat(account(a)).containsEntry("must_change", false).containsEntry("same_as_applicant", true);
        refused(studentSignIn(a.admissionNo(), a.admissionNo()), "AUTH_FIRST_PASSWORD_RETIRED");
    }

    /**
     * 2 · the student signs in on the admission number first and leaves the change without making it: the password the applicant
     * chooses afterwards is theirs too (V709 left the account out once it had been signed into). A student who chose a password of
     * their own at that sign-in keeps it: the applicant portal's password does not replace it.
     */
    @Test
    void aStudentWhoSignedInOnTheAdmissionNumberFirstTakesThePasswordChosenOnTheApplicantPortalAndAStudentsOwnIsKept() {
        List<Admitted> two = admit(2);
        Admitted left = two.get(0), own = two.get(1);

        // left: the first sign-in, the change forced and not made
        ResponseEntity<Map> first = studentSignIn(left.admissionNo(), left.admissionNo());
        assertThat(first.getStatusCode().value()).as(String.valueOf(first.getBody())).isEqualTo(200);
        assertThat(first.getBody().get("mustChange")).isEqualTo(true);
        assertThat(account(left)).containsEntry("signed_in", true).containsEntry("must_change", true);
        String chosen = "Chosen-" + year + "-after-sign-in";
        chooses(left.oldNo(), chosen);
        ResponseEntity<Map> student = studentSignIn(left.admissionNo(), chosen);
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(false);
        refused(studentSignIn(left.admissionNo(), left.admissionNo()), "AUTH_FIRST_PASSWORD_RETIRED");

        // own: the student chooses a password at the first sign-in; the applicant's, chosen later, opens nothing on the student portal
        ResponseEntity<Map> signedIn = studentSignIn(own.admissionNo(), own.admissionNo());
        assertThat(signedIn.getBody().get("mustChange")).isEqualTo(true);
        String studentToken = String.valueOf(signedIn.getBody().get("token"));
        String studentsOwn = "Student-own-" + year + "-pw";
        ok(it.call(studentToken, HttpMethod.POST, "/api/v1/student-auth/change-password", Map.of("current", own.admissionNo(), "next", studentsOwn)));
        chooses(own.oldNo(), "Applicant-own-" + year + "-pw");
        assertThat(account(own)).containsEntry("must_change", false).containsEntry("same_as_applicant", false);
        refused(studentSignIn(own.admissionNo(), "Applicant-own-" + year + "-pw"), "AUTH_BAD_CREDENTIALS");
        ResponseEntity<Map> kept = studentSignIn(own.admissionNo(), studentsOwn);
        assertThat(kept.getStatusCode().value()).as(String.valueOf(kept.getBody())).isEqualTo(200);
        assertThat(kept.getBody().get("mustChange")).isEqualTo(false);
    }

    /**
     * 3 · the applicant portal refuses the student's own numbers as the password, or a password that carries one — the student door
     * refuses such a password for ever once it is carried (AUTH_FIRST_PASSWORD_RETIRED), so nobody could sign in to either portal:
     * the admission number on the change page, and the matriculation number once issued; nothing is carried by a refusal.
     */
    @Test
    void theChangePageRefusesTheStudentsAdmissionAndMatriculationNumbers() {
        Admitted a = admit(1).get(0);
        ResponseEntity<Map> in = pgSignIn(a.oldNo(), a.oldNo());
        assertThat(in.getStatusCode().value()).as(String.valueOf(in.getBody())).isEqualTo(200);
        String token = String.valueOf(in.getBody().get("token"));
        String adm = a.admissionNo();
        for (String attempt : List.of(adm, adm.toLowerCase(), " " + adm + " ", adm + "!x", "pre-" + adm.toLowerCase() + "-post", "Start" + adm)) {
            ResponseEntity<Map> r = choose(token, a.oldNo(), attempt);
            refused(r, "AUTH_PASSWORD_IS_NUMBER");
            assertThat(String.valueOf(r.getBody().get("detail"))).contains("admission or matriculation number");
        }
        // the application and the old portal's numbers are refused as before
        refused(choose(token, a.oldNo(), a.applicationNo()), "AUTH_PASSWORD_IS_NUMBER");
        // nothing was written: the applicant is still to choose, the student account still on its first password, the admission number opens it
        assertThat(it.get(token, "/api/v1/pg/me").getBody().get("code")).isEqualTo("PASSWORD_CHANGE_REQUIRED");
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("same_as_applicant", true);

        // the matriculation number, once the Registry has issued it, is refused as well
        String matric = matricNumber();
        matriculate(a, matric);
        refused(choose(token, a.oldNo(), matric), "AUTH_PASSWORD_IS_NUMBER");
        refused(choose(token, a.oldNo(), matric.toLowerCase() + "-1"), "AUTH_PASSWORD_IS_NUMBER");
        refused(choose(token, a.oldNo(), adm), "AUTH_PASSWORD_IS_NUMBER");

        // a password that is none of these is taken
        ok(choose(token, a.oldNo(), "Fine-" + year + "-password"));
        ResponseEntity<Map> student = studentSignIn(matric, "Fine-" + year + "-password");
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(false);
    }

    /** 3b · the sign-in page's own reset link for a postgraduate applicant holds the same rule, and the password it sets is carried */
    @Test
    void theResetLinkRefusesTheStudentsNumbersAndTheNewPasswordOpensTheStudentPortal() {
        Admitted a = admit(1).get(0);
        String token = "it-pg-admitted-" + UUID.randomUUID();
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.password_reset (subject_kind, subject_id, token_hash, expires_at)
                VALUES ('PGAPPLICANT', :s, encode(sha256(convert_to(:t, 'UTF8')), 'hex'), now() + interval '1 hour')
                """).param("s", a.applicant()).param("t", token).update());
        for (String attempt : List.of(a.admissionNo(), a.admissionNo().toLowerCase(), a.admissionNo() + "!x", "Abc-" + a.admissionNo())) {
            ResponseEntity<Map> r = it.anon(HttpMethod.POST, "/api/v1/auth/reset", Map.of("token", token, "password", attempt));
            refused(r, "AUTH_PASSWORD_IS_NUMBER");
            // the number itself is told so in the link's own words; a password that only carries it in the change page's words, with its remedy
            String detail = String.valueOf(r.getBody().get("detail"));
            if (attempt.equalsIgnoreCase(a.admissionNo())) {
                assertThat(detail).isEqualTo("Your own number cannot be your password.");
            } else {
                assertThat(detail).isEqualTo("Your admission or matriculation number cannot be your password, or part of it.");
                assertThat(String.valueOf(r.getBody())).contains("Choose a password that does not contain your admission number or your matriculation number.");
            }
        }
        String chosen = "Link-chosen-" + year + "-pw";
        ok(it.anon(HttpMethod.POST, "/api/v1/auth/reset", Map.of("token", token, "password", chosen)));
        ResponseEntity<Map> student = studentSignIn(a.admissionNo(), chosen);
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(false);
        assertThat(pgSignIn(a.oldNo(), chosen).getStatusCode().value()).isEqualTo(200);
    }

    /**
     * 3c · the change page and the reset link read the student's numbers alike: whatever one refuses the other refuses, and what one
     * takes the other takes — the password trimmed and in any case, the spaces inside it left where they are (the link once took
     * every space out of the password before it compared, so "MOAUM/ADM/ 25/000011" was refused by the link and taken by the page)
     */
    @Test
    void theChangePageAndTheResetLinkReadTheStudentsNumbersAlike() {
        Admitted a = admit(1).get(0);
        String matric = matricNumber();
        matriculate(a, matric);
        String adm = a.admissionNo();
        String spaced = adm.replace("/ADM/", "/ADM/ ");   // MOAUM/ADM/ 25/000011: not the number, so a password like any other
        assertThat(spaced).isNotEqualTo(adm);

        String pageToken = String.valueOf(pgSignIn(a.oldNo(), a.oldNo()).getBody().get("token"));
        String linkToken = "it-pg-admitted-alike-" + UUID.randomUUID();
        it.db(() -> jdbc.sql("""
                INSERT INTO iam.password_reset (subject_kind, subject_id, token_hash, expires_at)
                VALUES ('PGAPPLICANT', :s, encode(sha256(convert_to(:t, 'UTF8')), 'hex'), now() + interval '1 hour')
                """).param("s", a.applicant()).param("t", linkToken).update());

        List<String> refusedByBoth = List.of(adm, adm.toLowerCase(), " " + adm + " ", "Moaum/adm/" + adm.substring(10), adm + "!x", "Abc-" + adm.toLowerCase(),
                matric, matric.toLowerCase(), " " + matric, matric + "-1", "pre-" + matric + "-post");
        for (String attempt : refusedByBoth) {
            refused(choose(pageToken, a.oldNo(), attempt), "AUTH_PASSWORD_IS_NUMBER");
            refused(it.anon(HttpMethod.POST, "/api/v1/auth/reset", Map.of("token", linkToken, "password", attempt)), "AUTH_PASSWORD_IS_NUMBER");
        }

        // a password with a space inside the number is not the number: the page takes it, and the link takes it too
        ok(choose(pageToken, a.oldNo(), spaced));
        ok(it.anon(HttpMethod.POST, "/api/v1/auth/reset", Map.of("token", linkToken, "password", spaced + "!")));
        // and the student door, which compares the number as typed (trimmed, any case), takes it as an ordinary password
        ResponseEntity<Map> student = studentSignIn(matric, spaced + "!");
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(false);
    }

    /**
     * 4 · the applicant's page says whether the student account is still on its first password (/pg/me, the student block). Right
     * after the import the applicant is held at the change page (403 PASSWORD_CHANGE_REQUIRED: the page is read only past it), so the
     * account on its first password is read as such with the applicant let past the change (the flag cleared by hand), and after
     * the applicant's password is chosen it reads off the first password; the account ICT Support reset is on its first password
     * again, and a password chosen again is not carried to it.
     */
    @Test
    void thePageSaysWhetherTheStudentAccountIsStillOnItsFirstPassword() {
        Admitted a = admit(1).get(0);
        // right after the admission: on the first password, and the applicant is not let past the change page
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", true);
        ResponseEntity<Map> in = pgSignIn(a.oldNo(), a.oldNo());
        String token = String.valueOf(in.getBody().get("token"));
        assertThat(it.get(token, "/api/v1/pg/me").getBody().get("code")).isEqualTo("PASSWORD_CHANGE_REQUIRED");

        // an applicant the page lets in before they chose a password (the flag cleared by the School's desk or left off by the migration)
        // while the student account stands on its first password: the page says so, and the admission number is the password
        it.db(() -> jdbc.sql("UPDATE admissions.pg_applicant SET must_change_password = false WHERE id = :a").param("a", a.applicant()).update());
        Map<String, Object> right = (Map<String, Object>) ok(it.get(token, "/api/v1/pg/me")).get("student");
        assertThat(right).containsEntry("admission_no", a.admissionNo()).containsEntry("onFirstPassword", true).containsEntry("passwordIsHere", false);
        assertThat(right.get("matric_no")).isNull();
        it.db(() -> jdbc.sql("UPDATE admissions.pg_applicant SET must_change_password = true WHERE id = :a").param("a", a.applicant()).update());
        assertThat(it.get(token, "/api/v1/pg/me").getBody().get("code")).isEqualTo("PASSWORD_CHANGE_REQUIRED");

        // a password chosen: carried, the student account is on a password of its own — the one chosen here
        ok(choose(token, a.oldNo(), "First-" + year + "-chosen"));
        Map<String, Object> me = ok(it.get(token, "/api/v1/pg/me"));
        Map<String, Object> st = (Map<String, Object>) me.get("student");
        assertThat(st).containsEntry("admission_no", a.admissionNo()).containsEntry("onFirstPassword", false).containsEntry("passwordIsHere", true);
        assertThat(st.get("matric_no")).isNull();

        // ICT Support resets the student to the default credential: on the first password again, the applicant's own session goes on
        String head = it.officer("helpdeskhead", "institution", "University");
        ResponseEntity<Map> done = it.call(head, HttpMethod.POST, "/api/v1/helpdesk/support/students/" + a.student() + "/password",
                Map.of("method", "DEFAULT", "reason", "The student could not sign in; identity checked at the desk"));
        assertThat(done.getStatusCode().value()).as(String.valueOf(done.getBody())).isEqualTo(200);
        states(token, true, false);

        // a password the applicant chooses next is not carried over the reset: the account stays on its first password, the number opens it
        ok(choose(token, "First-" + year + "-chosen", "Second-" + year + "-chosen"));
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("by_support", true).containsEntry("same_as_applicant", false);
        states(token, true, false);
        ResponseEntity<Map> student = studentSignIn(a.admissionNo(), a.admissionNo());
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(true);

        // the student chooses their own: the page reads the account as off its first password, and the password chosen here is not the one
        ok(it.call(String.valueOf(student.getBody().get("token")), HttpMethod.POST, "/api/v1/student-auth/change-password",
                Map.of("current", a.admissionNo(), "next", "Student-own-" + year + "-pw")));
        states(token, false, false);
    }

    /**
     * 6 · the page names the password that opens the student portal from the state the account is in. Three states, none of them both:
     * on the first password (the admission number is the password: onFirstPassword); on the password chosen here (the admission number
     * and that password: passwordIsHere); on any other — one the student chose on the student portal, or ICT Support's temporary
     * password — neither, and a password chosen here after it is not carried over it.
     */
    @Test
    void thePageSaysWhichPasswordOpensTheStudentPortalFromTheStateOfTheAccount() {
        Admitted a = admit(1).get(0);
        String token = String.valueOf(pgSignIn(a.oldNo(), a.oldNo()).getBody().get("token"));

        // right after the admission: the first password — the number — and not the applicant's
        applicantMustChange(a, false);
        states(token, true, false);
        applicantMustChange(a, true);

        // the applicant chooses a password: carried — it opens the student portal, the number no longer does
        String chosen = "Here-" + year + "-chosen";
        ok(choose(token, a.oldNo(), chosen));
        states(token, false, true);
        ResponseEntity<Map> in = studentSignIn(a.admissionNo(), chosen);
        assertThat(in.getStatusCode().value()).as(String.valueOf(in.getBody())).isEqualTo(200);
        assertThat(in.getBody().get("mustChange")).isEqualTo(false);

        // the student chooses another on the student portal: neither state, and the password chosen here opens nothing
        String own = "Student-own-" + year + "-pw";
        ok(it.call(String.valueOf(in.getBody().get("token")), HttpMethod.POST, "/api/v1/student-auth/change-password", Map.of("current", chosen, "next", own)));
        states(token, false, false);
        refused(studentSignIn(a.admissionNo(), chosen), "AUTH_BAD_CREDENTIALS");

        // ICT Support's temporary password stands: neither state, and a password chosen here is not carried over it
        UUID by = it.person("ZZ-PGASI-TEMP", "Pgasitemp");
        StudentAuthService.Temporary temp = it.db(() -> studentAuth.issueTemporary(a.student(), by));
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", false);
        states(token, false, false);
        String again = "Again-" + year + "-chosen";
        ok(choose(token, chosen, again));
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", false).containsEntry("same_as_applicant", false);
        states(token, false, false);
        // the temporary password opens the student portal once, for the change
        ResponseEntity<Map> tempIn = studentSignIn(a.admissionNo(), temp.password());
        assertThat(tempIn.getStatusCode().value()).as(String.valueOf(tempIn.getBody())).isEqualTo(200);
        assertThat(tempIn.getBody().get("mustChange")).isEqualTo(true);
    }

    /**
     * 7 · a password the applicant chose before the API refused a student's own number, that IS the admission number typed the way a
     * keyboard types it (a capital first letter), is not carried to the student account: the account stays on its first password,
     * the admission number opens it, and the page says so. (Carried, the student door would have refused the number as a chosen
     * password for ever, so neither it nor the applicant's password would have opened the account.) The change page refuses it now.
     * 7a: the first letter of every part a capital (what initcap makes: Moaum/Adm/25/000011).
     */
    @Test
    void aChosenPasswordThatIsTheAdmissionNumberWithACapitalFirstLetterInEveryPartIsNotCarried() {
        notCarried(adm -> String.join("/", java.util.Arrays.stream(adm.split("/", -1))
                .map(p -> p.isEmpty() ? p : p.substring(0, 1).toUpperCase() + p.substring(1).toLowerCase()).toList()));   // Moaum/Adm/25/000011
    }

    /** 7b · only the very first letter a capital, the rest as a person types a number in small letters (Moaum/adm/25/000011) */
    @Test
    void aChosenPasswordThatIsTheAdmissionNumberWithOnlyTheFirstLetterACapitalIsNotCarried() {
        notCarried(adm -> adm.substring(0, 1).toUpperCase() + adm.substring(1).toLowerCase());   // Moaum/adm/25/000011
    }

    private void notCarried(java.util.function.UnaryOperator<String> shape) {
        Admitted a = admit(1).get(0);
        String adm = a.admissionNo();
        String typed = shape.apply(adm);
        assertThat(typed).isNotEqualTo(adm).isNotEqualTo(adm.toLowerCase()).isEqualToIgnoringCase(adm);

        // the change page refuses it
        String token = String.valueOf(pgSignIn(a.oldNo(), a.oldNo()).getBody().get("token"));
        refused(choose(token, a.oldNo(), typed), "AUTH_PASSWORD_IS_NUMBER");

        // chosen before that, through the database: the applicant has it as their password, the student account does not
        chosenBeforeTheRule(a, typed);
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", true).containsEntry("by_support", false).containsEntry("same_as_applicant", false);
        ResponseEntity<Map> applicant = pgSignIn(a.oldNo(), typed);
        assertThat(applicant.getStatusCode().value()).as(String.valueOf(applicant.getBody())).isEqualTo(200);
        assertThat(applicant.getBody().get("mustChange")).isEqualTo(false);
        states(String.valueOf(applicant.getBody().get("token")), true, false);

        // the admission number opens the student door as the first password, and the change is forced
        ResponseEntity<Map> student = studentSignIn(adm, adm);
        assertThat(student.getStatusCode().value()).as(String.valueOf(student.getBody())).isEqualTo(200);
        assertThat(student.getBody().get("mustChange")).isEqualTo(true);
        ok(it.call(String.valueOf(student.getBody().get("token")), HttpMethod.POST, "/api/v1/student-auth/change-password",
                Map.of("current", adm, "next", "Student-own-" + year + "-pw")));
        assertThat(studentSignIn(adm, "Student-own-" + year + "-pw").getStatusCode().value()).isEqualTo(200);
    }

    /**
     * 5 · ICT Support's reset to the default credential, refused for a student with no matriculation number (RESET_NO_MATRIC) and for
     * a status the policy does not list (RESET_STATUS, ADMITTED), is made for a postgraduate student on the register with an admission
     * number: the student signs in on the admission number and must change it first. An undergraduate with no matriculation number is
     * still refused, with the same words as before; the bulk reset's check judges the two students alike.
     */
    @Test
    void ictSupportResetsAnAdmittedPostgraduateStudentWithNoMatriculationNumberAndNotAnUndergraduate() {
        Admitted a = admit(1).get(0);
        String head = it.officer("helpdeskhead", "institution", "University");
        String base = "/api/v1/helpdesk/support/students/" + a.student() + "/password";
        int n = Math.floorMod((int) System.nanoTime(), 80_000) + 10_000;
        UUID utme = it.student(it.freeSurname("ZZPGSI"), "C00023", it.freeNumber("MOAUM/ADM/89/", 6), null, 100);

        // the desk reads the student: may be reset, signs in on the admission number
        ResponseEntity<Map> state = it.get(head, base);
        assertThat(state.getStatusCode().value()).as(String.valueOf(state.getBody())).isEqualTo(200);
        assertThat(state.getBody()).containsEntry("eligible", true).containsEntry("username", a.admissionNo()).containsEntry("has_account", true);
        assertThat(state.getBody().get("refusal")).isNull();

        // the undergraduate with no matriculation number: refused, in the words the desk always used
        ResponseEntity<Map> refusedUtme = it.call(head, HttpMethod.POST, "/api/v1/helpdesk/support/students/" + utme + "/password",
                Map.of("method", "DEFAULT", "reason", "Student forgot portal password " + n));
        refused(refusedUtme, "RESET_NO_MATRIC");
        assertThat(String.valueOf(refusedUtme.getBody().get("detail"))).startsWith("THIS STUDENT DOES NOT HAVE A VALID MATRICULATION NUMBER");
        assertThat(it.get(head, "/api/v1/helpdesk/support/students/" + utme + "/password").getBody()).containsEntry("eligible", false).containsEntry("refusal", "RESET_NO_MATRIC");

        // the bulk reset's check: the postgraduate student eligible, the undergraduate not
        Map<String, Object> preview = ok(it.call(head, HttpMethod.POST, BULK + "/preview", Map.of("studentIds", List.of(a.student(), utme))));
        Map<String, String> codes = new java.util.HashMap<>();
        ((List<Map<String, Object>>) preview.get("rows")).forEach(r -> codes.put(String.valueOf(r.get("student_id")), String.valueOf(r.get("code"))));
        assertThat(codes).containsEntry(a.student().toString(), "ELIGIBLE").containsEntry(utme.toString(), "RESET_NO_MATRIC");

        // the reset: made, the note says which number the student signs in with and never the number itself
        ResponseEntity<Map> done = it.call(head, HttpMethod.POST, base, Map.of("method", "DEFAULT", "reason", "Student forgot portal password " + n));
        assertThat(done.getStatusCode().value()).as(String.valueOf(done.getBody())).isEqualTo(200);
        assertThat(done.getBody()).containsEntry("method", "DEFAULT_CREDENTIAL").containsEntry("alreadyDone", false);
        assertThat(String.valueOf(done.getBody().get("note"))).contains("no matriculation number yet", "admission number");
        assertThat(String.valueOf(done.getBody()).toUpperCase()).doesNotContain(a.admissionNo().toUpperCase());
        assertThat(jdbc.sql("SELECT summary FROM helpdesk.support_action WHERE student_id = :s AND action = 'PASSWORD_RESET'")
                .param("s", a.student()).query(String.class).single()).contains("admission number");
        assertThat(account(a)).containsEntry("must_change", true).containsEntry("no_temp", true).containsEntry("by_support", true);
        assertThat(it.get(head, base).getBody()).containsEntry("passwordStatus", "CHANGE_REQUIRED");
        // a second click is the same reset
        assertThat(it.call(head, HttpMethod.POST, base, Map.of("method", "DEFAULT", "reason", "Student forgot portal password " + n)).getBody()).containsEntry("alreadyDone", true);

        // the student signs in on the admission number, nothing opens but the change, the number is never the new password
        ResponseEntity<Map> signIn = studentSignIn(a.admissionNo(), a.admissionNo());
        assertThat(signIn.getStatusCode().value()).as(String.valueOf(signIn.getBody())).isEqualTo(200);
        assertThat(signIn.getBody().get("mustChange")).isEqualTo(true);
        String token = String.valueOf(signIn.getBody().get("token"));
        assertThat(it.get(token, "/api/v1/me").getBody().get("code")).isEqualTo("PASSWORD_CHANGE_REQUIRED");
        assertThat(it.call(token, HttpMethod.POST, "/api/v1/student-auth/change-password", Map.of("current", a.admissionNo(), "next", a.admissionNo() + "!x")).getBody().get("code"))
                .isEqualTo("AUTH_PASSWORD_IS_NUMBER");
        ok(it.call(token, HttpMethod.POST, "/api/v1/student-auth/change-password", Map.of("current", a.admissionNo(), "next", "Zebra-Lamp-" + n)));
        assertThat(it.get(token, "/api/v1/me").getStatusCode().value()).isEqualTo(200);
        refused(studentSignIn(a.admissionNo(), a.admissionNo()), "AUTH_FIRST_PASSWORD_RETIRED");
        ResponseEntity<Map> fresh = studentSignIn(a.admissionNo(), "Zebra-Lamp-" + n);
        assertThat(fresh.getStatusCode().value()).as(String.valueOf(fresh.getBody())).isEqualTo(200);
        assertThat(fresh.getBody().get("mustChange")).isEqualTo(false);
    }
}
