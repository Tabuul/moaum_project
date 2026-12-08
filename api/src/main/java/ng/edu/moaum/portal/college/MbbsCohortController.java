package ng.edu.moaum.portal.college;

import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * V810 · the MBBS session and MBBS cohorts (the owner's master prompt of 8 December 2026, "for MBBS only; don't touch the main
 * University session settings"). The College's session for MBBS beside the University's (college.programme_session: set, planned,
 * its allowance behind), and MBBS cohorts — created, students assigned by filters in bulk with a preview, transferred and removed with
 * a reason and their history kept, the cohort's session set (its members moved with it, all or nothing), its promotion (the Board
 * decides), its calendar (whose registration period narrows registration), its dashboard and every act. The database holds each act
 * to its office (college.batch_may: the College desk, the Academic Office, the Registry, the Faculty Officer of the programme's own
 * faculty; the MBBS Coordinator moves students of their own level only) and each read to the offices that may read MBBS cohorts
 * (college.batch_read_check) — the College offices are not held to the College by OfficeScope, so the database does it.
 */
@RestController
class MbbsCohortController {

    /** who reads MBBS cohorts (the database narrows: the Dean and Faculty Officer of the programme's faculty, the Coordinator's level) */
    private static final String READERS = "hasAnyAuthority('OFFICE_provost','OFFICE_collegesecretary','OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super',"
            + "'OFFICE_facultyofficer','OFFICE_mbbscoordinator','OFFICE_dean','OFFICE_vc','OFFICE_dvc','OFFICE_records','OFFICE_ict','OFFICE_admin',"
            + "'OFFICE_financecontroller','OFFICE_bursar','OFFICE_studentaccounts','OFFICE_audit','OFFICE_deputyaudit')";
    /** who acts on cohorts and their students (the database holds each act: college.batch_may) */
    private static final String MOVERS = "hasAnyAuthority('OFFICE_provost','OFFICE_collegesecretary','OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super',"
            + "'OFFICE_facultyofficer','OFFICE_mbbscoordinator')";
    /** who sets the MBBS session, its allowance and its plan */
    private static final String SESSION_SETTERS = "hasAnyAuthority('OFFICE_provost','OFFICE_collegesecretary','OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super')";
    private static final String AUDITORS = "hasAnyAuthority('OFFICE_audit','OFFICE_deputyaudit','OFFICE_super')";

    private final JdbcClient jdbc;
    private final tools.jackson.databind.ObjectMapper json;

    MbbsCohortController(JdbcClient jdbc, tools.jackson.databind.ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /* ── the bodies ── */

    record SetSession(@Size(max = 12) String programme, @Size(max = 12) String session, @Size(max = 12) String expected, Boolean acknowledge,
                      @NotBlank @Size(min = 10, max = 600) String reason) { }

    record SetAllowance(@Size(max = 12) String programme, @NotNull @Min(0) @Max(3) Integer behind, @NotBlank @Size(min = 10, max = 600) String reason) { }

    record Plan(@Size(max = 12) String programme, @Size(max = 12) String planned, LocalDate from, @Size(max = 400) String note,
                @NotBlank @Size(min = 10, max = 600) String reason) { }

    record CohortIn(@NotBlank @Size(max = 30) String code, @NotBlank @Size(min = 3, max = 120) String name, @Size(max = 12) String programme,
                    @NotBlank @Size(max = 9) String entrySession, Integer admissionYear, @NotNull Integer level, @Size(max = 12) String session,
                    Boolean followsMbbsSession, Integer expectedGraduationYear, @Size(max = 2000) String description, OffsetDateTime expectedUpdatedAt,
                    @NotBlank @Size(min = 10, max = 600) String reason) { }

    record StatusIn(@NotBlank String status, OffsetDateTime expectedUpdatedAt, @NotBlank @Size(min = 10, max = 600) String reason) { }

    record Students(@NotNull @Size(min = 1, max = 3000) List<UUID> ids, Boolean transfer, @Size(max = 600) String reason) { }

    record SessionIn(@Size(max = 12) String session, Boolean follows, OffsetDateTime expectedUpdatedAt, @NotBlank @Size(min = 10, max = 600) String reason) { }

    record ReasonIn(@NotBlank @Size(min = 10, max = 600) String reason) { }

    record PromoteIn(@Size(max = 3000) List<UUID> ticked, OffsetDateTime expectedUpdatedAt, @NotBlank @Size(min = 10, max = 600) String reason) { }

    record CalendarIn(@NotBlank @Size(max = 9) String session, @NotNull @Min(1) @Max(3) Integer ordinal, LocalDate startsOn, LocalDate endsOn,
                      LocalDate registrationOpens, LocalDate registrationCloses, LocalDate examsFrom, LocalDate examsTo, LocalDate resultsFrom,
                      LocalDate resultsTo, @NotBlank @Size(min = 10, max = 600) String reason) { }

    /* ── the MBBS session ── */

    @GetMapping("/api/v1/college/mbbs-session")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> mbbsSession(@RequestParam(required = false) String programme) {
        String p = programme(programme);
        readCheck(p);
        Map<String, Object> out = new LinkedHashMap<>(jdbc.sql("""
                SELECT r.programme_code AS programme, pr.name AS programme_name, college.programme_session_of(r.programme_code) AS session,
                       ps.session IS NOT NULL AS own, policy.university_current_session() AS university, r.sessions_behind_max AS allowance,
                       ps.planned_session, ps.planned_from, ps.planned_note, ps.set_at, ps.reason, ps.rolled_over_to,
                       (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = ps.set_by) AS set_by_name, ps.set_office,
                       (SELECT count(*) FROM college.batch b WHERE b.programme_code = r.programme_code AND b.status = 'ACTIVE') AS active_cohorts,
                       (SELECT count(*) FROM college.batch b WHERE b.programme_code = r.programme_code AND b.status = 'ACTIVE' AND b.follows_programme) AS following_cohorts,
                       (SELECT count(*) FROM people.student s WHERE s.programme_code = r.programme_code AND s.status IN ('ACTIVE', 'PROBATION')
                           AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE') AND s.duplicate_of IS NULL) AS studying,
                       (SELECT count(*) FROM people.student s WHERE s.programme_code = r.programme_code AND s.status IN ('ACTIVE', 'PROBATION')
                           AND s.entry_mode NOT IN ('CCE', 'POSTGRADUATE') AND s.duplicate_of IS NULL AND college.batch_of(s.id) IS NULL) AS in_no_cohort
                  FROM college.programme_rule r
                  JOIN college.programme_session ps ON ps.programme_code = r.programme_code
                  LEFT JOIN ref.programme pr ON pr.code = r.programme_code
                 WHERE r.programme_code = :p
                """).param("p", p).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> new DomainRuleViolation("COHORT_NOT_COLLEGE_PROGRAMME", "The College keeps no session of its own for " + p + "; only for the programmes it runs on its own calendar (MBBS).")));
        out.put("options", jdbc.sql("SELECT * FROM college.session_options(:p, NULL) ORDER BY starts_on DESC").param("p", p).query().listOfRows());
        out.put("events", jdbc.sql("""
                SELECT e.id, e.kind, e.from_session, e.to_session, e.planned_session, e.planned_from, e.behind_from, e.behind_to, e.batches_moved,
                       e.students_moved, e.university, e.roll_over_to, e.at, e.office, e.reason,
                       (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = e.by_person) AS by_name
                  FROM college.programme_session_event e WHERE e.programme_code = :p ORDER BY e.at DESC LIMIT 200
                """).param("p", p).query().listOfRows());
        return out;
    }

    @GetMapping("/api/v1/college/mbbs-session/preview")
    @PreAuthorize(SESSION_SETTERS)
    @Transactional(readOnly = true)
    Map<String, Object> mbbsSessionPreview(@RequestParam(required = false) String programme, @RequestParam(required = false) String session) {
        String p = programme(programme);
        return jsonOf(jdbc.sql("SELECT college.programme_session_preview(:p, :s)::text").param("p", p).param("s", session, Types.VARCHAR).query(String.class).single());
    }

    @PostMapping("/api/v1/college/mbbs-session")
    @PreAuthorize(SESSION_SETTERS)
    @Transactional
    Map<String, Object> setMbbsSession(@Valid @RequestBody SetSession body) {
        String p = programme(body.programme());
        Map<String, Object> done = jsonOf(jdbc.sql("SELECT college.set_programme_session(:p, :s, :e, :a, :r)::text").param("p", p)
                .param("s", blank(body.session()), Types.VARCHAR).param("e", blank(body.expected()), Types.VARCHAR)
                .param("a", Boolean.TRUE.equals(body.acknowledge())).param("r", body.reason().trim()).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>(mbbsSession(p));
        out.put("done", done);
        return out;
    }

    @PostMapping("/api/v1/college/mbbs-session/allowance")
    @PreAuthorize(SESSION_SETTERS)
    @Transactional
    Map<String, Object> setAllowance(@Valid @RequestBody SetAllowance body) {
        String p = programme(body.programme());
        jdbc.sql("SELECT college.set_programme_allowance(:p, :b, :r)::text").param("p", p).param("b", body.behind()).param("r", body.reason().trim()).query(String.class).single();
        return mbbsSession(p);
    }

    @PostMapping("/api/v1/college/mbbs-session/plan")
    @PreAuthorize(SESSION_SETTERS)
    @Transactional
    Map<String, Object> plan(@Valid @RequestBody Plan body) {
        String p = programme(body.programme());
        jdbc.sql("SELECT college.plan_programme_session(:p, :s, :f, :n, :r)::text").param("p", p).param("s", blank(body.planned()), Types.VARCHAR)
                .param("f", body.from(), Types.DATE).param("n", blank(body.note()), Types.VARCHAR).param("r", body.reason().trim()).query(String.class).single();
        return mbbsSession(p);
    }

    /* ── cohorts ── */

    private static final String COHORT_ROW = """
            SELECT b.id, b.code, b.name, b.programme_code, pr.name AS programme, d.code AS dept_code, d.name AS department, f.code AS faculty_code, f.name AS faculty,
                   b.entry_session, b.admission_year, coalesce(b.session, policy.university_current_session()) AS session, b.session IS NOT NULL AS own_session,
                   b.follows_programme AS follows_mbbs_session, b.level, b.expected_graduation_year,
                   b.admission_year + greatest(coalesce(finance.final_level(b.programme_code), 600) / 100, 1) AS projected_graduation_year,
                   b.description, b.status, b.created_at, b.created_office, b.updated_office, b.rolled_over_to,
                   -- the version a screen sends back (expectedUpdatedAt) at the database's own precision: a JSON timestamp would cut it to milliseconds
                   to_char(b.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS updated_at,
                   (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = b.created_by) AS created_by_name,
                   (SELECT count(*) FROM college.batch_member m WHERE m.batch_id = b.id) AS members,
                   (SELECT count(*) FROM college.batch_member m JOIN people.student s ON s.id = m.student_id WHERE m.batch_id = b.id AND s.status IN ('ACTIVE', 'PROBATION')) AS studying,
                   (SELECT count(*) FROM college.batch_member m JOIN people.student s ON s.id = m.student_id
                     WHERE m.batch_id = b.id AND s.status IN ('ACTIVE', 'PROBATION')
                       AND people.student_current_session(s.id) IS DISTINCT FROM coalesce(b.session, policy.university_current_session())) AS out_of_step
              FROM college.batch b
              LEFT JOIN ref.programme pr ON pr.code = b.programme_code
              LEFT JOIN ref.department d ON d.code = pr.dept_code
              LEFT JOIN ref.faculty f ON f.code = pr.faculty_code
            """;

    @GetMapping("/api/v1/college/cohorts")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> cohorts(@RequestParam(required = false) String programme, @RequestParam(required = false) String status) {
        String p = programme(programme);
        readCheck(p);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cohorts", jdbc.sql(COHORT_ROW + """
                 WHERE b.programme_code = :p AND (:st::text IS NULL OR b.status = :st)
                   AND (college.acting_level() IS NULL OR b.level = college.acting_level())
                 ORDER BY CASE b.status WHEN 'ACTIVE' THEN 1 WHEN 'INACTIVE' THEN 2 ELSE 3 END, b.level, b.admission_year, b.name
                """).param("p", p).param("st", blank(status) == null ? null : status.trim().toUpperCase(), Types.VARCHAR).query().listOfRows());
        out.put("mbbsSession", mbbsSession(p));
        out.put("levels", jdbc.sql("SELECT level, phase FROM college.level ORDER BY level").query().listOfRows());
        out.put("actingLevel", jdbc.sql("SELECT college.acting_level()").query(Integer.class).optional().orElse(null));
        out.put("access", jdbc.sql("SELECT college.batch_access(:p)").param("p", p).query(String.class).optional().orElse(null));
        return out;
    }

    /** every cohort, short — the cohort filter of the payment enquiry and the transfer picker */
    @GetMapping("/api/v1/college/cohorts/options")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    List<Map<String, Object>> options() {
        return jdbc.sql("""
                SELECT b.id, b.code, b.name, b.level, b.status, coalesce(b.session, policy.university_current_session()) AS session
                  FROM college.batch b WHERE college.batch_access(b.programme_code) IS NOT NULL
                   AND (college.acting_level() IS NULL OR b.level = college.acting_level())   -- the MBBS Coordinator: their level's cohorts
                 ORDER BY CASE b.status WHEN 'ACTIVE' THEN 1 WHEN 'INACTIVE' THEN 2 ELSE 3 END, b.level, b.name
                """).query().listOfRows();
    }

    @GetMapping("/api/v1/college/cohorts/dashboard")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> allDashboard() {
        return jsonOf(jdbc.sql("SELECT college.batch_dashboard(NULL)::text").query(String.class).single());
    }

    @PostMapping("/api/v1/college/cohorts")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> create(@Valid @RequestBody CohortIn body) {
        UUID id = jdbc.sql("SELECT college.create_batch(:code, :name, :p, :entry, :ay, :lvl, :ses, :fol, :grad, :desc, :r)")
                .param("code", body.code().trim()).param("name", body.name().trim()).param("p", programme(body.programme()))
                .param("entry", body.entrySession().trim()).param("ay", body.admissionYear(), Types.INTEGER).param("lvl", body.level())
                .param("ses", blank(body.session()), Types.VARCHAR).param("fol", Boolean.TRUE.equals(body.followsMbbsSession()))
                .param("grad", body.expectedGraduationYear(), Types.INTEGER).param("desc", blank(body.description()), Types.VARCHAR)
                .param("r", body.reason().trim()).query(UUID.class).single();
        return cohort(id);
    }

    @GetMapping("/api/v1/college/cohorts/{id}")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> cohort(@PathVariable UUID id) {
        Map<String, Object> b = readable(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cohort", b);
        out.put("dashboard", jsonOf(jdbc.sql("SELECT college.batch_dashboard(:b)::text").param("b", id).query(String.class).single()));
        // the cohort's calendar for its session, each semester its own dates or the College Calendar's of the session and level
        out.put("calendar", jdbc.sql("""
                WITH ses AS (SELECT DISTINCT x.session FROM (SELECT coalesce(b.session, policy.university_current_session()) AS session FROM college.batch b WHERE b.id = :b
                                                             UNION SELECT bs.session FROM college.batch_semester bs WHERE bs.batch_id = :b) x),
                     ords AS (SELECT s.session, o.ordinal FROM ses s CROSS JOIN generate_series(1, 3) o(ordinal))
                SELECT o.session, o.ordinal, bs.starts_on, bs.ends_on, bs.registration_opens, bs.registration_closes, bs.exams_from, bs.exams_to,
                       bs.results_from, bs.results_to, bs.set_at, bs.set_office, bs.reason,
                       cs.starts_on AS college_starts_on, cs.ends_on AS college_ends_on,
                       sm.registration_opens AS university_registration_opens, sm.registration_closes AS university_registration_closes,
                       sm.exams_from AS university_exams_from, sm.exams_to AS university_exams_to, sm.results_due AS university_results_due, sm.state AS university_state
                  FROM ords o
                  JOIN college.batch b ON b.id = :b
                  LEFT JOIN college.batch_semester bs ON bs.batch_id = b.id AND bs.session = o.session AND bs.ordinal = o.ordinal
                  LEFT JOIN college.semester cs ON cs.session = o.session AND cs.level = b.level AND cs.ordinal = o.ordinal
                  LEFT JOIN policy.semester sm ON sm.session = o.session AND sm.number = o.ordinal
                 WHERE bs.batch_id IS NOT NULL OR cs.id IS NOT NULL OR sm.id IS NOT NULL OR o.ordinal <= 2
                 ORDER BY o.session DESC, o.ordinal
                """).param("b", id).query().listOfRows());
        out.put("sessionOptions", jdbc.sql("SELECT * FROM college.session_options(:p, :e) ORDER BY starts_on DESC")
                .param("p", b.get("programme_code")).param("e", b.get("entry_session")).query().listOfRows());
        out.put("mbbsSession", jdbc.sql("SELECT college.programme_session_of(:p)").param("p", b.get("programme_code")).query(String.class).single());
        out.put("access", jdbc.sql("SELECT college.batch_access(:p)").param("p", b.get("programme_code")).query(String.class).optional().orElse(null));
        out.put("actingLevel", jdbc.sql("SELECT college.acting_level()").query(Integer.class).optional().orElse(null));
        return out;
    }

    @PutMapping("/api/v1/college/cohorts/{id}")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> update(@PathVariable UUID id, @Valid @RequestBody CohortIn body) {
        jdbc.sql("SELECT college.update_batch(:b, :code, :name, :entry, :ay, :lvl, :grad, :desc, :exp, :r)::text").param("b", id)
                .param("code", body.code().trim()).param("name", body.name().trim()).param("entry", body.entrySession().trim())
                .param("ay", body.admissionYear(), Types.INTEGER).param("lvl", body.level(), Types.INTEGER).param("grad", body.expectedGraduationYear(), Types.INTEGER)
                .param("desc", blank(body.description()), Types.VARCHAR).param("exp", body.expectedUpdatedAt(), Types.TIMESTAMP_WITH_TIMEZONE)
                .param("r", body.reason().trim()).query(String.class).single();
        return cohort(id);
    }

    @PostMapping("/api/v1/college/cohorts/{id}/status")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> status(@PathVariable UUID id, @Valid @RequestBody StatusIn body) {
        Map<String, Object> done = jsonOf(jdbc.sql("SELECT college.set_batch_status(:b, :s, :exp, :r)::text").param("b", id).param("s", body.status().trim())
                .param("exp", body.expectedUpdatedAt(), Types.TIMESTAMP_WITH_TIMEZONE).param("r", body.reason().trim()).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>(cohort(id));
        out.put("done", done);
        return out;
    }

    /** a cohort's members (or every cohort's, id "all"), each read in their own session — narrowed by one of the dashboard's figures */
    @GetMapping("/api/v1/college/cohorts/{id}/members")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> members(@PathVariable String id, @RequestParam(required = false) String show, @RequestParam(required = false) Integer level,
                                @RequestParam(required = false) String session, @RequestParam(required = false) String sex,
                                @RequestParam(required = false) String status, @RequestParam(required = false) String q) {
        UUID batch;
        try {
            batch = "all".equalsIgnoreCase(id) ? null : UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw new NotFound("cohort", id);
        }
        if (batch != null) readable(batch);
        else readCheck(programme(null));
        String f = blank(show) == null ? "all" : show.trim();
        if (!MEMBER_FILTERS.containsKey(f)) {
            throw new DomainRuleViolation("COHORT_FILTER", "No such figure: " + f + ".");
        }
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM college.batch_member_rows(:b) r WHERE " + MEMBER_FILTERS.get(f) + """
                    AND (:lvl::int IS NULL OR r.level = :lvl) AND (:ses::text IS NULL OR r.session = :ses) AND (:sex::text IS NULL OR coalesce(r.sex, 'U') = :sex)
                    AND (:st::text IS NULL OR r.status = :st)
                    AND (:q::text IS NULL OR upper(r.name) LIKE '%' || upper(:q) || '%' OR upper(coalesce(r.matric_no, '')) LIKE '%' || upper(:q) || '%'
                         OR upper(coalesce(r.admission_no, '')) LIKE '%' || upper(:q) || '%')
                """).param("b", batch, Types.OTHER).param("lvl", level, Types.INTEGER).param("ses", blank(session), Types.VARCHAR)
                .param("sex", blank(sex), Types.VARCHAR).param("st", blank(status), Types.VARCHAR).param("q", blank(q), Types.VARCHAR)
                .query().listOfRows();
        return Map.of("show", f, "rows", rows, "count", rows.size());
    }

    private static final Map<String, String> MEMBER_FILTERS = Map.ofEntries(
            Map.entry("all", "true"), Map.entry("studying", "r.studying"), Map.entry("inactive", "NOT r.studying AND NOT r.graduated"),
            Map.entry("graduated", "r.graduated"), Map.entry("outOfStep", "NOT r.in_step"), Map.entry("registered", "r.studying AND r.registered"),
            Map.entry("notRegistered", "r.studying AND NOT r.registered"), Map.entry("resultsAwaited", "r.studying AND r.results_awaited > 0"),
            Map.entry("professionalAwaited", "r.professional_awaited"), Map.entry("paid", "r.fees = 'PAID'"), Map.entry("partPaid", "r.fees = 'PART_PAID'"),
            Map.entry("notPaid", "r.fees = 'NOT_PAID'"), Map.entry("pending", "r.fees_pending"), Map.entry("noCharge", "r.fees = 'NO_CHARGE'"),
            Map.entry("notStated", "r.fees = 'NOT_STATED'"));

    /** the MBBS students a cohort may be given, filtered and paged */
    @GetMapping("/api/v1/college/cohorts/candidates")
    @PreAuthorize(MOVERS)
    @Transactional(readOnly = true)
    Map<String, Object> candidates(@RequestParam Map<String, String> params) {
        readCheck(programme(params.get("programme")));
        int limit = Math.max(1, Math.min(intOf(params.get("limit"), 50), 500));
        int offset = Math.max(0, intOf(params.get("offset"), 0));
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM college.batch_candidates(:f::jsonb, :l, :o)").param("f", filterJson(params))
                .param("l", limit).param("o", offset).query().listOfRows();
        long total = rows.isEmpty() ? (offset == 0 ? 0 : count(params)) : ((Number) rows.getFirst().get("total")).longValue();
        return Map.of("rows", rows, "total", total, "limit", limit, "offset", offset);
    }

    /** every matching student's id ("select all N matching"), at most 3,000 */
    @GetMapping("/api/v1/college/cohorts/candidates/ids")
    @PreAuthorize(MOVERS)
    @Transactional(readOnly = true)
    Map<String, Object> candidateIds(@RequestParam Map<String, String> params) {
        readCheck(programme(params.get("programme")));
        List<UUID> ids = jdbc.sql("SELECT student_id FROM college.batch_candidates(:f::jsonb, 3001, 0)").param("f", filterJson(params)).query(UUID.class).list();
        boolean capped = ids.size() > 3000;
        return Map.of("ids", capped ? ids.subList(0, 3000) : ids, "capped", capped, "total", capped ? count(params) : ids.size());
    }

    @PostMapping("/api/v1/college/cohorts/{id}/assign/preview")
    @PreAuthorize(MOVERS)
    @Transactional(readOnly = true)
    Map<String, Object> assignPreview(@PathVariable UUID id, @Valid @RequestBody Students body) {
        readable(id);
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM college.batch_assign_preview(:b, :ids, :t)").param("b", id)
                .param("ids", body.ids().toArray(UUID[]::new)).param("t", Boolean.TRUE.equals(body.transfer())).query().listOfRows();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) counts.merge(String.valueOf(r.get("outcome")), 1L, Long::sum);
        return Map.of("rows", rows, "counts", counts);
    }

    @PostMapping("/api/v1/college/cohorts/{id}/assign")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> assign(@PathVariable UUID id, @Valid @RequestBody Students body) {
        return jsonOf(jdbc.sql("SELECT college.batch_assign(:b, :ids, :t, :r)::text").param("b", id).param("ids", body.ids().toArray(UUID[]::new))
                .param("t", Boolean.TRUE.equals(body.transfer())).param("r", reason(body.reason())).query(String.class).single());
    }

    @PostMapping("/api/v1/college/cohorts/{id}/remove")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> remove(@PathVariable UUID id, @Valid @RequestBody Students body) {
        return jsonOf(jdbc.sql("SELECT college.batch_remove(:b, :ids, :r)::text").param("b", id).param("ids", body.ids().toArray(UUID[]::new))
                .param("r", reason(body.reason())).query(String.class).single());
    }

    /** what setting the cohort's session would do to each member */
    @GetMapping("/api/v1/college/cohorts/{id}/session/preview")
    @PreAuthorize(MOVERS)
    @Transactional(readOnly = true)
    Map<String, Object> sessionPreview(@PathVariable UUID id, @RequestParam(required = false) String session, @RequestParam(required = false) Boolean follows) {
        Map<String, Object> b = readable(id);
        String target = Boolean.TRUE.equals(follows)
                ? jdbc.sql("SELECT ps.session FROM college.programme_session ps WHERE ps.programme_code = :p").param("p", b.get("programme_code")).query(String.class).optional().orElse(null)
                : jdbc.sql("SELECT college.session_asked(:p, :e, :s)").param("p", b.get("programme_code")).param("e", b.get("entry_session"))
                        .param("s", blank(session), Types.VARCHAR).query(String.class).optional().orElse(null);
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM college.batch_move_preview(:b, :t)").param("b", id).param("t", target, Types.VARCHAR).query().listOfRows();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) counts.merge(String.valueOf(r.get("outcome")), 1L, Long::sum);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("target", target == null ? jdbc.sql("SELECT policy.university_current_session()").query(String.class).single() : target);
        out.put("own", target != null);
        out.put("rows", rows);
        out.put("counts", counts);
        return out;
    }

    @PostMapping("/api/v1/college/cohorts/{id}/session")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> setSession(@PathVariable UUID id, @Valid @RequestBody SessionIn body) {
        Map<String, Object> done = jsonOf(jdbc.sql("SELECT college.set_batch_session(:b, :s, :f, :exp, :r)::text").param("b", id)
                .param("s", blank(body.session()), Types.VARCHAR).param("f", Boolean.TRUE.equals(body.follows()))
                .param("exp", body.expectedUpdatedAt(), Types.TIMESTAMP_WITH_TIMEZONE).param("r", body.reason().trim()).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>(cohort(id));
        out.put("done", done);
        return out;
    }

    @PostMapping("/api/v1/college/cohorts/{id}/sync")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> sync(@PathVariable UUID id, @Valid @RequestBody ReasonIn body) {
        Map<String, Object> done = jsonOf(jdbc.sql("SELECT college.sync_batch_members(:b, :r)::text").param("b", id).param("r", body.reason().trim()).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>(cohort(id));
        out.put("done", done);
        return out;
    }

    @GetMapping("/api/v1/college/cohorts/{id}/promote/preview")
    @PreAuthorize(MOVERS)
    @Transactional(readOnly = true)
    Map<String, Object> promotePreview(@PathVariable UUID id) {
        readable(id);
        List<Map<String, Object>> rows = jdbc.sql("SELECT * FROM college.batch_promote_preview(:b)").param("b", id).query().listOfRows();
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Map<String, Object> r : rows) counts.merge(String.valueOf(r.get("outcome")), 1L, Long::sum);
        return Map.of("rows", rows, "counts", counts);
    }

    @PostMapping("/api/v1/college/cohorts/{id}/promote")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> promote(@PathVariable UUID id, @Valid @RequestBody PromoteIn body) {
        UUID[] ticked = body.ticked() == null ? new UUID[0] : body.ticked().toArray(UUID[]::new);
        Map<String, Object> done = jsonOf(jdbc.sql("SELECT college.batch_promote(:b, :t, :exp, :r)::text").param("b", id).param("t", ticked)
                .param("exp", body.expectedUpdatedAt(), Types.TIMESTAMP_WITH_TIMEZONE).param("r", body.reason().trim()).query(String.class).single());
        Map<String, Object> out = new LinkedHashMap<>(cohort(id));
        out.put("done", done);
        return out;
    }

    @PutMapping("/api/v1/college/cohorts/{id}/calendar")
    @PreAuthorize(MOVERS)
    @Transactional
    Map<String, Object> calendar(@PathVariable UUID id, @Valid @RequestBody CalendarIn body) {
        jdbc.sql("SELECT college.set_batch_semester(:b, :s, :o, :st, :en, :ro, :rc, :ef, :et, :rf, :rt, :r)::text").param("b", id).param("s", body.session().trim())
                .param("o", body.ordinal()).param("st", body.startsOn(), Types.DATE).param("en", body.endsOn(), Types.DATE)
                .param("ro", body.registrationOpens(), Types.DATE).param("rc", body.registrationCloses(), Types.DATE)
                .param("ef", body.examsFrom(), Types.DATE).param("et", body.examsTo(), Types.DATE)
                .param("rf", body.resultsFrom(), Types.DATE).param("rt", body.resultsTo(), Types.DATE).param("r", body.reason().trim()).query(String.class).single();
        return cohort(id);
    }

    /** every act on the cohort and every change of a member, newest first */
    @GetMapping("/api/v1/college/cohorts/{id}/history")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> history(@PathVariable UUID id) {
        readable(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("acts", jdbc.sql("""
                SELECT a.id, a.kind, a.before, a.after, a.counts, a.reason, a.at, a.office,
                       (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = a.by_person) AS by_name
                  FROM college.batch_act a WHERE a.batch_id = :b ORDER BY a.at DESC LIMIT 500
                """).param("b", id).query().listOfRows().stream().map(this::unwrapped).toList());
        out.put("members", jdbc.sql("""
                SELECT e.id, e.student_id, e.matric_no, s.surname || ', ' || s.other_names AS name, e.kind, e.from_batch, fb.name AS from_name,
                       e.to_batch, tb.name AS to_name, e.level_from, e.level_to, e.session_from, e.session_to, e.act_id, e.at, e.office, e.reason, e.detail,
                       (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = e.by_person) AS by_name
                  FROM college.batch_member_event e
                  JOIN people.student s ON s.id = e.student_id
                  LEFT JOIN college.batch fb ON fb.id = e.from_batch
                  LEFT JOIN college.batch tb ON tb.id = e.to_batch
                 WHERE e.from_batch = :b OR e.to_batch = :b
                 ORDER BY e.at DESC LIMIT 1000
                """).param("b", id).query().listOfRows());
        return out;
    }

    /** a student's cohorts over time (the student's record and the study-sessions desk) */
    @GetMapping("/api/v1/college/cohorts/student/{student}")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> studentHistory(@PathVariable UUID student) {
        Map<String, Object> st = jdbc.sql("SELECT s.programme_code, s.current_level FROM people.student s WHERE s.id = :s").param("s", student)
                .query().listOfRows().stream().findFirst().orElseThrow(() -> new NotFound("student", student));
        readCheck(String.valueOf(st.get("programme_code")));
        Integer mine = jdbc.sql("SELECT college.acting_level()").query(Integer.class).optional().orElse(null);
        if (mine != null && !mine.equals(((Number) st.get("current_level")).intValue())) {
            throw new DomainRuleViolation("COLLEGE_NOT_YOUR_LEVEL", "The MBBS Coordinator reads the students of their own level; this student is at " + st.get("current_level") + " Level.",
                    new DomainRuleViolation.Remedy("Work at the level your coordinatorship names.", "College Secretary"));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("current", jdbc.sql("""
                SELECT b.id, b.code, b.name, b.status, coalesce(b.session, policy.university_current_session()) AS session, b.level, m.joined_at
                  FROM college.batch_member m JOIN college.batch b ON b.id = m.batch_id WHERE m.student_id = :s
                """).param("s", student).query().listOfRows().stream().findFirst().orElse(null));
        out.put("events", jdbc.sql("""
                SELECT e.kind, fb.name AS from_name, tb.name AS to_name, e.level_from, e.level_to, e.session_from, e.session_to, e.at, e.office, e.reason, e.detail
                  FROM college.batch_member_event e LEFT JOIN college.batch fb ON fb.id = e.from_batch LEFT JOIN college.batch tb ON tb.id = e.to_batch
                 WHERE e.student_id = :s ORDER BY e.at DESC LIMIT 200
                """).param("s", student).query().listOfRows());
        return out;
    }

    /** Internal Audit: every act on the MBBS session and the cohorts */
    @GetMapping("/api/v1/audit/cohort-changes")
    @PreAuthorize(AUDITORS)
    @Transactional(readOnly = true)
    List<Map<String, Object>> auditChanges(@RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return jdbc.sql("""
                SELECT x.* FROM (
                    SELECT a.at, 'COHORT' AS area, a.kind, b.code AS subject, b.name AS subject_name, a.before, a.after, a.counts, a.reason, a.office,
                           (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = a.by_person) AS by_name
                      FROM college.batch_act a LEFT JOIN college.batch b ON b.id = a.batch_id
                    UNION ALL
                    SELECT e.at, 'MBBS_SESSION', e.kind, e.programme_code, NULL,
                           jsonb_build_object('session', coalesce(e.from_session, 'UNIVERSITY'), 'behind', e.behind_from),
                           jsonb_build_object('session', coalesce(e.to_session, 'UNIVERSITY'), 'behind', e.behind_to, 'planned', e.planned_session),
                           jsonb_build_object('cohorts', e.batches_moved, 'students', e.students_moved), e.reason, e.office,
                           (SELECT trim(coalesce(pe.given_names, '') || ' ' || pe.surname) FROM iam.person pe WHERE pe.id = e.by_person)
                      FROM college.programme_session_event e) x
                 WHERE (:f::date IS NULL OR (x.at AT TIME ZONE 'Africa/Lagos')::date >= :f) AND (:t::date IS NULL OR (x.at AT TIME ZONE 'Africa/Lagos')::date <= :t)
                 ORDER BY x.at DESC LIMIT 2000
                """).param("f", from, Types.DATE).param("t", to, Types.DATE).query().listOfRows().stream().map(this::unwrapped).toList();
    }

    /* ── helpers ── */

    /** the programme asked, else the (one) programme the College runs on its own calendar */
    private String programme(String asked) {
        String p = blank(asked);
        if (p != null) return p;
        return jdbc.sql("SELECT min(programme_code) FROM college.programme_rule").query(String.class).optional()
                .orElseThrow(() -> new DomainRuleViolation("COHORT_NOT_COLLEGE_PROGRAMME", "The College runs no programme on its own calendar."));
    }

    private void readCheck(String programme) {
        jdbc.sql("SELECT college.batch_read_check(:p)::text").param("p", programme).query(String.class).optional();
    }

    /** a cohort the acting office may read (the MBBS Coordinator: a cohort of their level) */
    private Map<String, Object> readable(UUID id) {
        Map<String, Object> b = jdbc.sql(COHORT_ROW + " WHERE b.id = :b").param("b", id).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> new NotFound("cohort", id));
        readCheck(String.valueOf(b.get("programme_code")));
        Integer mine = jdbc.sql("SELECT college.acting_level()").query(Integer.class).optional().orElse(null);
        if (mine != null && !mine.equals(((Number) b.get("level")).intValue())) {
            throw new DomainRuleViolation("COLLEGE_NOT_YOUR_LEVEL", "The MBBS Coordinator reads the cohorts of their own level; this cohort is at " + b.get("level") + " Level.",
                    new DomainRuleViolation.Remedy("Work at the level your coordinatorship names.", "College Secretary"));
        }
        return b;
    }

    private String filterJson(Map<String, String> params) {
        Map<String, String> f = new LinkedHashMap<>();
        for (String k : List.of("programme", "admissionYear", "entrySession", "level", "previousLevel", "status", "matric", "admission", "cohort", "session", "q")) {
            String v = blank(params.get(k));
            if (v != null) f.put(k, v);
        }
        return json.writeValueAsString(f);
    }

    private long count(Map<String, String> params) {
        return jdbc.sql("SELECT coalesce(max(total), 0) FROM college.batch_candidates(:f::jsonb, 1, 0)").param("f", filterJson(params)).query(Long.class).single();
    }

    private static int intOf(String s, int otherwise) {
        try {
            return s == null || s.isBlank() ? otherwise : Integer.parseInt(s.trim());
        } catch (NumberFormatException e) {
            return otherwise;
        }
    }

    private static String reason(String r) {
        if (r == null || r.trim().length() < 10) {
            throw new DomainRuleViolation("COHORT_REASON", "An act on a cohort says why (ten characters or more).");
        }
        return r.trim();
    }

    /** a row's jsonb columns (an act's before, after and counts) as JSON values, not the driver's wrapper */
    private Map<String, Object> unwrapped(Map<String, Object> row) {
        Map<String, Object> out = new LinkedHashMap<>(row);
        for (Map.Entry<String, Object> e : out.entrySet()) {
            if (e.getValue() instanceof org.postgresql.util.PGobject pg && pg.getValue() != null && ("jsonb".equals(pg.getType()) || "json".equals(pg.getType()))) {
                e.setValue(json.readValue(pg.getValue(), Object.class));
            }
        }
        return out;
    }

    private Map<String, Object> jsonOf(String text) {
        return json.readValue(text, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
    }

    private static String blank(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
