package ng.edu.moaum.portal.iam;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * The counts the menu carries beside its items: what is actually waiting in
 * each queue, keyed by the prototype's menu item id, and nothing where
 * nothing waits. One query, all scalar counts, against the current session
 * where the item is a session's business.
 *
 * "!" marks an item that needs an act before the session can proceed,
 * exactly as the prototype draws it; a number is the queue's length.
 */
@Repository
class WaitingRepository {

    private final JdbcClient jdbc;
    private final tools.jackson.databind.ObjectMapper json;

    WaitingRepository(JdbcClient jdbc, tools.jackson.databind.ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    Map<String, String> waiting() {
        Map<String, Object> row = jdbc.sql("""
                WITH cur AS (SELECT name FROM policy.academic_session WHERE state = 'CURRENT')
                SELECT
                  (SELECT count(*) FROM people.biodata_change WHERE state = 'PENDING') AS biochange,
                  -- V737: the preliminary and proficiency programmes never go onto the register through the intake, so they
                  -- are not waiting for it (as AdmissionCycleRepository.counts)
                  (SELECT count(*) FROM admissions.candidate c, cur
                     WHERE c.session = cur.name AND c.offer_state IN ('ADMITTED','ACCEPTED')
                       AND c.entry_mode NOT IN ('PRELIMINARY','PROFICIENCY')
                       AND NOT EXISTS (SELECT 1 FROM people.student st WHERE st.candidate_id = c.id)) AS admissions,
                  -- admission settings belong to the intake session (the next planned one), not the
                  -- current session: students are admitted INTO the coming session while the current
                  -- one runs. Flag when that intake session has no policy in force yet.
                  (SELECT NOT EXISTS (SELECT 1 FROM admissions.session_policy p
                                       WHERE p.session = nx.name AND p.in_force IS NOT NULL)
                     FROM (SELECT name FROM policy.academic_session
                            WHERE state = 'PLANNED' ORDER BY starts_on LIMIT 1) nx) AS settings_wanted,
                  EXISTS (SELECT 1 FROM people.student st, cur
                     WHERE st.entry_session = cur.name AND st.matric_no IS NULL AND st.status = 'ADMITTED') AS matriculation_wanted,
                  (SELECT count(*) FROM credentials.transcript_request WHERE stage = 'HELD_AT_CLEARANCE') AS clearance,
                  (SELECT count(*) FROM credentials.transcript_request WHERE stage <> 'RELEASED') AS transcripts,
                  (SELECT count(*) FROM credentials.certificate WHERE status = 'PRINTED') AS certificates,
                  (SELECT count(*) FROM assessment.score_sheet s JOIN assessment.exam_session e ON e.id = s.exam_session_id, cur
                     WHERE e.session = cur.name AND s.stage NOT IN ('ENTRY','PUBLISHED')) AS approvals,
                  (SELECT count(*) FROM iam.person p WHERE p.ended_on IS NULL
                     AND NOT EXISTS (SELECT 1 FROM iam.credential c WHERE c.person_id = p.id)) AS users
                """).query().singleRow();
        Map<String, String> out = new LinkedHashMap<>();
        count(out, "t/biochange", row.get("biochange"));
        count(out, "t/admissions", row.get("admissions"));
        flag(out, "t/admissionsetup", row.get("settings_wanted"));
        flag(out, "t/matriculation", row.get("matriculation_wanted"));
        count(out, "t/clearance", row.get("clearance"));
        count(out, "t/transcripts", row.get("transcripts"));
        count(out, "t/certificates", row.get("certificates"));
        count(out, "t/approvals", row.get("approvals"));
        count(out, "t/users", row.get("users"));
        return out;
    }

    /** V813: whether the acting office reaches any MBBS cohort (college.batch_access, read in a transaction so the office is the one
     *  acting): a Dean's or a Faculty Officer's menu carries MBBS Cohorts only for the faculty that runs the programme */
    @Transactional(readOnly = true)
    public boolean reachesMbbsCohorts() {
        return Boolean.TRUE.equals(jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM college.programme_rule r WHERE college.batch_access(r.programme_code) IS NOT NULL)
                """).query(Boolean.class).single());
    }

    /** V425: the bell — the person's (or student's) unread portal notices, on the menu item that opens them */
    void unread(Map<String, String> out, UUID actor, boolean student) {
        Integer n = jdbc.sql("SELECT platform.unread_count(:k, :a)").param("k", student ? "student" : "person").param("a", actor).query(Integer.class).single();
        count(out, student ? "s/notifications" : "r/notices", n);
    }

    /** V430: the "how do we reach you" prompt — ASK while the portal holds no usable e-mail or phone for the person and they
     *  have not put it off in the last seven days; with what it does hold */
    Map<String, Object> contactPrompt(UUID actor, boolean student) {
        return jdbc.sql("SELECT state, email, phone, email_ok, phone_ok FROM platform.contact_prompt_for(:k, :id)")
                .param("k", student ? "student" : "person").param("id", actor).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** V575: a student's contacts a department uploaded and the student has not confirmed; null when there are none — and while
     *  the student must change their password (V485), which comes first and is all that is open until it is done */
    Map<String, Object> contactConfirm(UUID student) {
        return jdbc.sql("""
                SELECT unconfirmed_email AS email, unconfirmed_phone AS phone FROM people.student_reset_reach(:s)
                 WHERE (unconfirmed_email IS NOT NULL OR unconfirmed_phone IS NOT NULL)
                   AND NOT coalesce((SELECT a.must_change FROM iam.student_account a WHERE a.student_id = :s), false)
                """).param("s", student).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** V441: the published legal documents the person has still to accept in their current version — the Privacy Policy first */
    List<Map<String, Object>> policyAcceptanceNeeded(String subjectKind, UUID subject) {
        return jdbc.sql("SELECT document_id, kind, version, title, effective_on::text AS effective_on FROM platform.policy_acceptance_needed(:k, :id)")
                .param("k", subjectKind).param("id", subject).query().listOfRows();
    }

    /** V749: a student whose blood group the card would print is not confirmed (by the student, or recorded at the card desk): the
     *  value on the record to start from (absent when there is none); null when it is confirmed — and while the student must change
     *  their password (V485), which comes first and is all that is open until it is done */
    Map<String, Object> bloodGroupPrompt(UUID student) {
        return jdbc.sql("""
                SELECT credentials.student_blood_group(s.id) AS current FROM people.student s
                 WHERE s.id = :s AND credentials.blood_group_confirmed('STUDENT', s.id) IS NULL
                   AND NOT coalesce((SELECT a.must_change FROM iam.student_account a WHERE a.student_id = s.id), false)
                """).param("s", student).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** V749: a member of staff's identity information (iam.staff_identity_state): in service, the photograph, the e-mail, the blood
     *  group, and whether all three are done */
    Map<String, Object> staffIdentity(UUID person) {
        String j = jdbc.sql("SELECT iam.staff_identity_state(:p)::text").param("p", person).query(String.class).single();
        return json.readValue(j, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
    }

    private static void count(Map<String, String> out, String item, Object n) {
        long value = n instanceof Number number ? number.longValue() : 0;
        if (value > 0) out.put(item, Long.toString(value));
    }

    private static void flag(Map<String, String> out, String item, Object wanted) {
        if (Boolean.TRUE.equals(wanted)) out.put(item, "!");
    }
}
