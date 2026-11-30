package ng.edu.moaum.portal.helpdesk;

import java.sql.Types;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

import ng.edu.moaum.portal.platform.NoticeRepository;
import ng.edu.moaum.portal.shared.AuditContext;
import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;

/**
 * Who is asking on the support desk, whom they reach and what they may do (V334, V346) — shared by the student and the
 * payment support screens, so the same answer is given everywhere and on the server every time. A student outside the
 * agent's reach is not found. A capability counts for a student only when it comes with a posting whose scope covers that
 * student (helpdesk.agent_capabilities_for), or is the support baseline every ICT support agent in service holds on every
 * student (V453: open the student, course registration, payment support); the Head of the Support Desk, the Director of ICT, Admin and Super hold every
 * capability the desk defines — and only those: results, refunds, fees, amounts, matriculation and admission decisions
 * are not among them. Every act lands on the support ledger with its reason and, when a ticket is named, on its timeline.
 */
@Component
class SupportAccess {

    static final String AGENTS = "hasAnyAuthority('OFFICE_ictagent','OFFICE_helpdeskhead','OFFICE_ict','OFFICE_admin','OFFICE_super')";
    /** V591: the level desk (Student Level Management, its history, the student finder they need) is the support desk's and the
     *  Students Account Officer's; every other door of the desk stays AGENTS */
    static final String LEVEL_DESK = "hasAnyAuthority('OFFICE_ictagent','OFFICE_helpdeskhead','OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_studentaccounts')";
    /** what the Students Account Officer may do on the level desk: see the student, progress or correct the level, read the history */
    static final Set<String> LEVEL_DESK_CAPS = Set.of("VIEW_STUDENT", "PROGRESS_LEVEL", "CORRECT_LEVEL", "VIEW_LEVEL_HISTORY");
    /* the Bursary's offices reset a student's password (30 Nov 2026): the Students Account Officer and the Bursar. The reset is ICT Support's own (V485),
       made on the same door, with the same checks, policy and ledger; what these offices hold of the desk is that one act and the finder it needs */
        /** the student's password state and reset: ICT Support's agents and the Bursary's two offices */
    static final String PASSWORD_DESK = "hasAnyAuthority('OFFICE_ictagent','OFFICE_helpdeskhead','OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_studentaccounts','OFFICE_bursar')";
    /** the student finder: the level desk's and the Bursar's (who holds nothing else of the desk) */
    static final String STUDENT_FINDER = "hasAnyAuthority('OFFICE_ictagent','OFFICE_helpdeskhead','OFFICE_ict','OFFICE_admin','OFFICE_super','OFFICE_studentaccounts','OFFICE_bursar')";
    /** what the Bursar may do on the desk: see the student and reset the password */
    static final Set<String> BURSAR_DESK_CAPS = Set.of("VIEW_STUDENT", "RESET_PASSWORD");
    /** what the Students Account Officer holds: the level desk's capabilities and the password reset */
    static final Set<String> SAO_DESK_CAPS = Set.of("VIEW_STUDENT", "PROGRESS_LEVEL", "CORRECT_LEVEL", "VIEW_LEVEL_HISTORY", "RESET_PASSWORD");
    static final Set<String> HEADS = Set.of("OFFICE_helpdeskhead", "OFFICE_ict", "OFFICE_admin", "OFFICE_super");
    static final List<String> ALL = List.of("VIEW_STUDENT", "EDIT_CONTACT", "EDIT_PERSONAL", "EDIT_FAMILY", "EDIT_PHOTO", "REQUEST_CHANGE",
            "VIEW_PAYMENTS", "VIEW_DOCUMENTS", "MANAGE_REGISTRATION", "EXPORT_STUDENTS",
            "OVERRIDE_REGISTRATION", "RESET_PASSWORD", "INVESTIGATE_PAYMENT", "VERIFY_PAYMENT", "SYNC_ENTITLEMENT",
            "REGENERATE_RECEIPT", "CREATE_TICKET", "VIEW_SUPPORT_AUDIT",
            // V408: course allocation, on the allocation desk within the posting's scope
            "VIEW_ALLOCATIONS", "ALLOCATE_COURSES", "REMOVE_ALLOCATIONS", "BULK_ALLOCATE",
            // V500: a student's academic level, and the histories of level changes and password resets
            "PROGRESS_LEVEL", "CORRECT_LEVEL", "VIEW_LEVEL_HISTORY", "VIEW_RESET_HISTORY",
            // V521: opening the student's portal as the student, read-only
            "VIEW_STUDENT_PORTAL",
            // V559: many students reset to the default credential in one operation, within the posting's scope
            "BULK_RESET_PASSWORD",
            // V582: the students of the login and password tickets ticked on the queue, reset from the tickets
            "BULK_RESET_FROM_TICKETS",
            // V471: the programme structure within the posting (the database's vocabulary had them; the posting screen now grants them)
            "VIEW_PROGRAMME_STRUCTURE", "EDIT_COURSES", "BIND_COURSES", "MANAGE_PREREQUISITES",
            // V713: a course's code, a course's title, corrected with a reason (EDIT_COURSES carries both)
            "EDIT_COURSE_CODE", "EDIT_COURSE_TITLE",
            // V716: a programme's code corrected with a reason, within the posting's faculties and departments
            "EDIT_PROGRAMME_CODE",
            // V737: old-portal preliminary applicants uploaded, and a preliminary applicant's programme changed — on a GLOBAL posting only
            "MIGRATE_PRELIM_APPLICANTS", "CHANGE_PRELIM_PROGRAMME");
    static final Map<String, String> WORDS = Map.ofEntries(
            Map.entry("VIEW_STUDENT", "viewing student records"), Map.entry("EDIT_CONTACT", "editing contact details"),
            Map.entry("EDIT_PERSONAL", "editing personal details"), Map.entry("EDIT_FAMILY", "editing family and sponsor details"),
            Map.entry("EDIT_PHOTO", "replacing the photograph"), Map.entry("REQUEST_CHANGE", "requesting a Registry change"),
            Map.entry("VIEW_PAYMENTS", "viewing payments"), Map.entry("VIEW_DOCUMENTS", "viewing documents"),
            Map.entry("MANAGE_REGISTRATION", "managing course registration"), Map.entry("EXPORT_STUDENTS", "exporting lists"),
            Map.entry("OVERRIDE_REGISTRATION", "the support override of course registration"), Map.entry("RESET_PASSWORD", "resetting student passwords"),
            Map.entry("INVESTIGATE_PAYMENT", "investigating payments"), Map.entry("VERIFY_PAYMENT", "verifying payments with the gateway"),
            Map.entry("SYNC_ENTITLEMENT", "refreshing payment entitlements"), Map.entry("REGENERATE_RECEIPT", "regenerating receipts"),
            Map.entry("CREATE_TICKET", "raising tickets for students"), Map.entry("VIEW_SUPPORT_AUDIT", "reading the support audit"),
            Map.entry("VIEW_ALLOCATIONS", "viewing course allocations"), Map.entry("ALLOCATE_COURSES", "allocating and reassigning lecturers"),
            Map.entry("REMOVE_ALLOCATIONS", "removing a co-lecturer"), Map.entry("BULK_ALLOCATE", "bulk course allocation"),
            Map.entry("PROGRESS_LEVEL", "progressing a student to the next level"), Map.entry("CORRECT_LEVEL", "correcting a student's level"),
            Map.entry("VIEW_LEVEL_HISTORY", "reading the level change history"), Map.entry("VIEW_RESET_HISTORY", "reading the password reset history"),
            Map.entry("VIEW_STUDENT_PORTAL", "opening the student's portal"),
            Map.entry("BULK_RESET_PASSWORD", "resetting many students' passwords at once"),
            Map.entry("BULK_RESET_FROM_TICKETS", "resetting passwords from login and password tickets"),
            Map.entry("VIEW_PROGRAMME_STRUCTURE", "viewing the programme structure"), Map.entry("EDIT_COURSES", "editing courses"),
            Map.entry("BIND_COURSES", "binding courses into programmes"), Map.entry("MANAGE_PREREQUISITES", "managing prerequisites"),
            Map.entry("EDIT_COURSE_CODE", "changing a course's code"), Map.entry("EDIT_COURSE_TITLE", "changing a course's title"),
            Map.entry("EDIT_PROGRAMME_CODE", "changing a programme's code"),
            Map.entry("MIGRATE_PRELIM_APPLICANTS", "uploading old-portal preliminary applicants"),
            Map.entry("CHANGE_PRELIM_PROGRAMME", "changing a preliminary applicant's programme"));
    /** V745, the University's decision of 12 November 2026: the two preliminary capabilities are granted on a posting only by the
     *  Director of ICT or super (HelpdeskController), and held by office only by them — the Head of the Support Desk (and Admin) hold
     *  them only through a posting of their own that carries them, as any agent */
    static final Set<String> PRELIM = Set.of("MIGRATE_PRELIM_APPLICANTS", "CHANGE_PRELIM_PROGRAMME");
    /** the offices that grant the two preliminary capabilities on a posting, and hold them by office */
    static final Set<String> PRELIM_GRANTORS = Set.of("ict", "super");
    /** what the Head of the Support Desk and Admin hold by office: every capability the desk defines but the two preliminary ones */
    private static final List<String> HEAD_CAPS = ALL.stream().filter(c -> !PRELIM.contains(c)).toList();

    private final JdbcClient jdbc;
    private final NoticeRepository notices;
    private final tools.jackson.databind.ObjectMapper json;

    SupportAccess(JdbcClient jdbc, NoticeRepository notices, tools.jackson.databind.ObjectMapper json) {
        this.jdbc = jdbc;
        this.notices = notices;
        this.json = json;
    }

    /** the agent, whether they head the desk, the capabilities in force, and the scope in words */
    record Access(UUID agent, boolean head, Set<String> caps, String scope) {
        boolean has(String cap) {
            return caps.contains(cap);
        }
    }

    static boolean has(Authentication auth, String authority) {
        for (GrantedAuthority a : auth.getAuthorities()) if (authority.equals(a.getAuthority())) return true;
        return false;
    }

    /** the Bursary's own offices on the desk (the Students Account Officer, the Bursar) and not also ICT Support: they reset a student's password
     *  by the default credential or a link, on no ticket, and hold no other part of the desk */
    static boolean bursaryDesk(Authentication auth) {
        return (has(auth, "OFFICE_studentaccounts") || has(auth, "OFFICE_bursar")) && !has(auth, "OFFICE_ictagent") && !head(auth);
    }

    /** the office this request is made in, as the audit trail records it (the header's, else the person's first office) */
    static String actingOffice() {
        return AuditContextHolder.current().map(AuditContext::actorOffice).orElse("");
    }

    /** the Bursary's two offices reset a student's password only while they act in one of them: a person who holds one and acts in another is not
     *  admitted on its strength (the ledger would record the other office, and the Bursary's own list would miss the reset) */
    static void bursaryActing(Authentication auth) {
        if (has(auth, "OFFICE_ictagent") || head(auth)) return;
        String o = actingOffice();
        if (!"studentaccounts".equals(o) && !"bursar".equals(o)) {
            throw new DomainRuleViolation("SUPPORT_CAPABILITY", "A student's password is reset in the Students Account Officer's or the Bursar's office; you are acting in another.",
                    new DomainRuleViolation.Remedy("Switch to the Students Account Officer or the Bursar office, then reset the password.", "You"));
        }
    }

    static boolean head(Authentication auth) {
        return HEADS.stream().anyMatch(h -> has(auth, h));
    }

    static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    @SuppressWarnings("unchecked")
    static List<String> texts(Object v) {
        try {
            if (v instanceof java.sql.Array a) return List.of((String[]) a.getArray());
            if (v instanceof List<?> l) return (List<String>) l;
            if (v instanceof String[] s) return List.of(s);
        } catch (java.sql.SQLException e) {
            throw new IllegalStateException(e);
        }
        return List.of();
    }

    /** the agent across the desk: the union of their live postings' capabilities — for the desk-wide lists, each filtered by its own scope.
     *  V745: the Director of ICT and super hold every capability; the Head of the Support Desk and Admin every one but the two
     *  preliminary ones, which they hold only as their own postings carry them. The two preliminary ones follow the office acted in,
     *  as the upload, the correction and the grant do: the Director acting as the Head holds them only as a posting carries them. */
    Access access(Authentication auth) {
        UUID me = UUID.fromString(auth.getName());
        boolean director = has(auth, "OFFICE_ict") || has(auth, "OFFICE_super");
        if (director && PRELIM_GRANTORS.contains(AuditContextHolder.current().map(AuditContext::actorOffice).orElse(""))) {
            return new Access(me, true, Set.copyOf(ALL), "The University");
        }
        if (director || head(auth)) {
            Set<String> caps = new java.util.HashSet<>(HEAD_CAPS);
            texts(jdbc.sql("SELECT helpdesk.agent_capabilities(:p)").param("p", me).query().singleValue()).stream().filter(PRELIM::contains).forEach(caps::add);
            return new Access(me, true, Set.copyOf(caps), "The University");
        }
        // V591: the Students Account Officer (not also an agent) reaches every student on the level desk, with the level capabilities
        // and, since 30 Nov 2026, the password reset; the desk's other doors never admit the office (LEVEL_DESK, PASSWORD_DESK against AGENTS), so the reach carries nothing else
        if (!has(auth, "OFFICE_ictagent") && has(auth, "OFFICE_studentaccounts")) return new Access(me, true, SAO_DESK_CAPS, "The University");
        // 30 Nov 2026: the Bursar reaches every student for the password reset and for nothing else of the desk
        if (!has(auth, "OFFICE_ictagent") && has(auth, "OFFICE_bursar")) return new Access(me, true, BURSAR_DESK_CAPS, "The University");
        Map<String, Object> row = jdbc.sql("SELECT helpdesk.agent_capabilities(:p) AS caps, (SELECT words FROM helpdesk.agent_student_scope(:p)) AS words")
                .param("p", me).query().singleRow();
        return new Access(me, false, Set.copyOf(texts(row.get("caps"))), row.get("words") == null ? "" : String.valueOf(row.get("words")));
    }

    /**
     * The agent on one student: not found outside their reach (the desk never says whether such a student exists), and with
     * only the capabilities of the postings that cover this student — so changing the id in the address reaches nobody new.
     */
    Access on(Authentication auth, UUID student) {
        Access a = access(auth);
        if (a.head()) {
            jdbc.sql("SELECT 1 FROM people.student WHERE id = :s").param("s", student).query(Integer.class).optional().orElseThrow(() -> new NotFound("student", student));
            return a;
        }
        if (!Boolean.TRUE.equals(jdbc.sql("SELECT helpdesk.agent_may_see_student(:p, :s)").param("p", a.agent()).param("s", student).query(Boolean.class).optional().orElse(false))) {
            throw new NotFound("student", student);
        }
        List<String> caps = texts(jdbc.sql("SELECT helpdesk.agent_capabilities_for(:p, :s)").param("p", a.agent()).param("s", student).query().singleValue());
        return new Access(a.agent(), false, Set.copyOf(caps), a.scope());
    }

    static void can(Access a, String cap) {
        if (!a.has(cap)) {
            throw new DomainRuleViolation("SUPPORT_CAPABILITY", "Your posting does not carry " + WORDS.getOrDefault(cap, cap.toLowerCase()) + " for this student.",
                    new DomainRuleViolation.Remedy("Ask the Head of the ICT Support Desk to grant it; until then, escalate the ticket.", "Head of ICT Support Desk"));
        }
    }

    /** the ticket a support act is done for: it must be the student's own, else it is not the ticket */
    Map<String, Object> ticketOf(UUID ticket, UUID student) {
        if (ticket == null) return null;
        return jdbc.sql("""
                SELECT t.id, t.number, t.subject, t.status, c.name AS category, c.code AS category_code
                  FROM helpdesk.ticket t JOIN helpdesk.category c ON c.id = t.category_id
                 WHERE t.id = :t
                   -- V594: the student's own ticket, or a request from the sign-in page whose number the student holds
                   AND helpdesk.ticket_student(t.requester_kind, t.requester_id, t.requester_number, t.details) = :s
                """).param("t", ticket).param("s", student).query().listOfRows().stream().findFirst().orElse(null);
    }

    /** the ticket named on an act, checked: the student's own, and one the agent's postings reach */
    UUID ticketFor(Access a, UUID ticket, UUID student, boolean required) {
        if (ticket == null) {
            if (required) {
                throw new DomainRuleViolation("SUPPORT_TICKET_REQUIRED", "This act is made on the student's own support ticket.",
                        new DomainRuleViolation.Remedy("Open the student from their ticket, or raise one for them first.", "You"));
            }
            return null;
        }
        if (ticketOf(ticket, student) == null) {
            throw new DomainRuleViolation("SUPPORT_TICKET", "That ticket is not this student's.", new DomainRuleViolation.Remedy("Open the student from their own ticket, or leave the ticket blank.", "You"));
        }
        if (!a.head() && !Boolean.TRUE.equals(jdbc.sql("SELECT helpdesk.can_view(:me, :t)").param("me", a.agent()).param("t", ticket).query(Boolean.class).single())) {
            throw new DomainRuleViolation("SUPPORT_TICKET_SCOPE", "That ticket is outside your support scope.",
                    new DomainRuleViolation.Remedy("Ask the Head of the Support Desk to assign it to you, or work it from a queue you are posted to.", "Head of ICT Support Desk"));
        }
        return ticket;
    }

    /** an act on the ledger, and on the ticket's timeline when one is named; detail carries summary, outcome, override, before and after, method */
    UUID act(UUID student, UUID ticket, String action, String field, String old, String now, String reason, String session, Integer semester, Map<String, Object> detail) {
        Map<String, Object> d = new LinkedHashMap<>();
        if (detail != null) detail.forEach((k, v) -> { if (v != null) d.put(k, v); });
        return jdbc.sql("SELECT helpdesk.record_support_action(:s, :t, :a, :f, :o, :n, :r, :ses, :sem, :d::jsonb)")
                .param("s", student).param("t", ticket, Types.OTHER).param("a", action).param("f", field, Types.VARCHAR).param("o", old, Types.VARCHAR)
                .param("n", now, Types.VARCHAR).param("r", reason).param("ses", session, Types.VARCHAR).param("sem", semester, Types.INTEGER)
                .param("d", json.writeValueAsString(d)).query(UUID.class).single();
    }

    UUID act(UUID student, UUID ticket, String action, String field, String old, String now, String reason, String session, Integer semester) {
        return act(student, ticket, action, field, old, now, reason, session, semester, null);
    }

    /** the student is told what ICT Support did, on the address the University reaches them at — never a password, never an amount */
    void tell(UUID student, String subject, String body) {
        String email = jdbc.sql("SELECT email FROM people.student_reach(:s)").param("s", student).query(String.class).optional().orElse(null);
        if (email != null && !email.isBlank()) notices.queueEmail(email, subject, body, "student", student, List.of());
    }

    String agentName(UUID agent) {
        return jdbc.sql("SELECT helpdesk.person_name(:p)").param("p", agent).query(String.class).optional().orElse("ICT Support");
    }

    /** a UUID typed into a search, or null */
    static UUID uuidOrNull(String s) {
        if (s == null) return null;
        try {
            return UUID.fromString(s.trim());
        } catch (IllegalArgumentException notOne) {
            return null;
        }
    }

    tools.jackson.databind.ObjectMapper json() {
        return json;
    }
}
