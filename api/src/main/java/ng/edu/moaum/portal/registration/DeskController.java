package ng.edu.moaum.portal.registration;

import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The department's registration desk (V027): the registrations students
 * submitted and who they are with, the attendance register marked over the
 * class list, and the slots the department gives an offering on the
 * timetable. Approval and return stay where they are (RegistrationController).
 */
@RestController
@RequestMapping("/api/v1/registration")
class DeskController {

    private static final String DEPARTMENT = "hasAnyAuthority('OFFICE_hod','OFFICE_lecturer','OFFICE_dean','OFFICE_facultyofficer','OFFICE_academic','OFFICE_registrar','OFFICE_dregistrar','OFFICE_super')";

    public record Attendance(@NotNull LocalDate heldOn, @NotNull List<UUID> present) {
    }

    public record SlotIn(@Min(1) @Max(7) int weekday, @NotNull LocalTime startsAt, @NotNull LocalTime endsAt, @NotBlank @Size(max = 200) String venue, String kind) {
    }

    private final JdbcClient jdbc;
    private final ng.edu.moaum.portal.shared.OfficeScope scope;

    DeskController(JdbcClient jdbc, ng.edu.moaum.portal.shared.OfficeScope scope) {
        this.jdbc = jdbc;
        this.scope = scope;
    }

    /** the registrations students submitted, in a session and semester, for the department to approve or return */
    @GetMapping("/course-registrations")
    @PreAuthorize(DEPARTMENT)
    @Transactional(readOnly = true)
    List<Map<String, Object>> registrations(@RequestParam String session, @RequestParam(defaultValue = "0") int semester,
                                            @RequestParam(name = "dept", required = false) String deptParam,
                                            @RequestParam(defaultValue = "SUBMITTED") String status) {
        // a Head of Department (or lecturer) is confined to their own department server-side, a Dean or Faculty Officer to their faculty
        // (review P16: the faculty bound was not applied, and the department the desk sends as dept= was bound as deptParam and so never
        // read, so every office got the University-wide list); a wider office keeps the requested filter. This is the scoping, not the
        // frontend's dept param, so it cannot be widened.
        ng.edu.moaum.portal.shared.OfficeScope.Bound b = scope.bound(null, deptParam, null);
        // semester 0 means every semester — the approvals desk shows all pending registrations, so its list
        // matches the dashboard's session-wide count (a submitted second-semester registration is not hidden)
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT r.id, r.status, r.level, r.semester, r.submitted_at, r.approved_at, registration.units_of(r.id) AS units,
                       s.matric_no, s.admission_no, s.surname, s.other_names, p.name AS programme, p.dept_code, d.name AS dept_name,
                       -- V791 (review P8): the courses and their units, no type word — the stored type called a carry-over a pass had
                       -- since cleared a "carryover"; what each carry-over is now is read for the one registration opened (/{id}/entries)
                       (SELECT string_agg(c.code || ' (' || e.units || ')', ', ' ORDER BY c.code)
                          FROM registration.entry e JOIN catalogue.offering o ON o.id = e.offering_id JOIN catalogue.course c ON c.code = o.course_code
                         WHERE e.registration_id = r.id) AS courses,
                       -- the entries as stored (review P16: no carry-over rule here — it ran for every listed registration, 0.8 s became
                       -- 15–89 s University-wide on the live-shaped copy; the desk reads /{id}/entries when it opens one)
                       coalesce((SELECT jsonb_agg(jsonb_build_object('code', c.code, 'title', c.title, 'units', e.units, 'kind', c.kind, 'type', e.entry_type,
                                                                     'status', e.status) ORDER BY c.code)
                          FROM registration.entry e JOIN catalogue.offering o ON o.id = e.offering_id JOIN catalogue.course c ON c.code = o.course_code
                         WHERE e.registration_id = r.id), '[]'::jsonb) AS entries,
                       -- the SIWES semester carries exactly its units (V752: the unit rule's SIWES basis — a SIWES student's course, else V503's)
                       (SELECT CASE WHEN l.applies_to = 'SIWES (industrial training)' THEN l.min_units::text ELSE l.min_units || '–' || l.max_units END
                          FROM registration.unit_limit(s.id, r.level, r.session, r.semester) l) AS range,
                       -- V752: a SIWES registration (the SIWES course alone, approved as it was made on the SIWES page) says so —
                       -- while its SIWES course stands (registration.siwes_registered's test): undone by an office, the registration
                       -- is an ordinary one again, returned by the Head as any
                       EXISTS (SELECT 1 FROM registration.siwes_registration sr
                                 JOIN registration.entry se ON se.registration_id = sr.course_registration_id AND se.offering_id = sr.offering_id
                                                           AND se.status NOT IN ('DROPPED', 'WITHDRAWN')
                                WHERE sr.course_registration_id = r.id) AS siwes
                  FROM registration.course_registration r
                  JOIN people.student s ON s.id = r.student_id
                  JOIN ref.programme p ON p.code = s.programme_code
                  JOIN ref.department d ON d.code = p.dept_code
                 WHERE r.session = :s AND (:sem = 0 OR r.semester = :sem)
                   AND (CAST(:d AS text) IS NULL OR upper(p.dept_code) = upper(CAST(:d AS text)))
                   AND (CAST(:f AS text) IS NULL OR upper(d.faculty_code) = upper(CAST(:f AS text)))
                   AND (CAST(:pg AS text) IS NULL OR upper(p.code) = upper(CAST(:pg AS text)))
                   AND CASE :st WHEN 'ALL' THEN true ELSE r.status = :st END
                 ORDER BY r.semester, r.submitted_at NULLS LAST, s.surname
                """).param("s", session).param("sem", semester).param("d", b.dept(), Types.VARCHAR).param("f", b.fac(), Types.VARCHAR)
                .param("pg", b.prog(), Types.VARCHAR).param("st", status.toUpperCase()).query().listOfRows();
        // entries comes back as a jsonb string over JDBC; parse it to a real array so the client gets one
        for (Map<String, Object> row : rows) {
            Object e = row.get("entries");
            row.put("entries", ENTRIES.readValue(e == null ? "[]" : e.toString(),
                    new tools.jackson.core.type.TypeReference<List<Map<String, Object>>>() { }));
        }
        return rows;
    }

    /** V791 (review P16): one registration's entries, each carry-over with its state, read once for the registration */
    static final String REGISTRATION_ENTRIES = """
            WITH cs AS MATERIALIZED (
                    SELECT x.offering_id, x.carry_state, x.cleared_session, x.cleared_semester, x.clearance_ref, x.note
                      FROM registration.registration_carry_states(:r) x
                     WHERE EXISTS (SELECT 1 FROM registration.entry ce WHERE ce.registration_id = :r AND ce.entry_type = 'CARRYOVER'))
            SELECT coalesce(jsonb_agg(jsonb_build_object('offeringId', e.offering_id, 'code', c.code, 'title', c.title, 'units', e.units,
                                                         'kind', c.kind, 'type', e.entry_type, 'status', e.status,
                                                         'carryState', cs.carry_state, 'clearedSession', cs.cleared_session,
                                                         'clearedSemester', cs.cleared_semester, 'clearanceRef', cs.clearance_ref,
                                                         'carryNote', cs.note) ORDER BY c.code), '[]'::jsonb)::text
              FROM registration.entry e
              JOIN catalogue.offering o ON o.id = e.offering_id
              JOIN catalogue.course c ON c.code = o.course_code
              LEFT JOIN cs ON e.entry_type = 'CARRYOVER' AND cs.offering_id = e.offering_id
             WHERE e.registration_id = :r
            """;

    /**
     * V791 (review P16): the courses of ONE registration as the approvals desk opens it — each entry as stored, and a carry-over with
     * what it is now (carryState OWED, PASSED_HERE, PASSED_LATER, CLEARED_LATER_BY_TRANSFER, CLEARED_BY_PASS, CLEARED_BY_TRANSFER,
     * SPILLOVER, DECLARED, SUMMER or NOT_OWED, what cleared it and the student's words, as registration.registration_carry_states reads
     * them; null for any other entry), the rule read once for the registration. The offices of the list, held as the list is: a department office
     * to its department, a faculty office to its faculty (the department of the student's programme decides).
     */
    @GetMapping("/course-registrations/{id}/entries")
    @PreAuthorize(DEPARTMENT)
    @Transactional(readOnly = true)
    Map<String, Object> registrationEntries(@PathVariable UUID id) {
        Map<String, Object> reg = jdbc.sql("""
                SELECT r.id, r.status, p.dept_code FROM registration.course_registration r
                  JOIN people.student s ON s.id = r.student_id JOIN ref.programme p ON p.code = s.programme_code
                 WHERE r.id = :r
                """).param("r", id).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> new ng.edu.moaum.portal.shared.NotFound("course registration", id));
        // the office's bound (SCOPE_DEPARTMENT / SCOPE_FACULTY outside it)
        scope.bound(null, reg.get("dept_code") == null ? "__none__" : String.valueOf(reg.get("dept_code")), null);
        String text = jdbc.sql(REGISTRATION_ENTRIES).param("r", id).query(String.class).single();
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("registrationId", id);
        out.put("status", reg.get("status"));
        out.put("entries", ENTRIES.readValue(text == null ? "[]" : text, new tools.jackson.core.type.TypeReference<List<Map<String, Object>>>() { }));
        return out;
    }

    private static final tools.jackson.databind.ObjectMapper ENTRIES = new tools.jackson.databind.ObjectMapper();

    /**
     * V381: a class's register and timetable are reached by those it belongs to — a lecturer on the classes they teach (lead,
     * second examiner or co-lecturer), a department or faculty office on the classes of its own department or faculty, the
     * University's offices on any. Without this an office could set another department's timetable by guessing an id.
     * Returns the class's stream.
     */
    private String reach(UUID offeringId) {
        Map<String, Object> o = jdbc.sql("SELECT course_code, stream FROM catalogue.offering WHERE id = :o").param("o", offeringId).query().listOfRows()
                .stream().findFirst().orElseThrow(() -> new ng.edu.moaum.portal.shared.NotFound("class", offeringId));
        String course = String.valueOf(o.get("course_code"));
        if (scope.actingLecturer()) {
            UUID me = scope.actorId();
            if (me == null || !Boolean.TRUE.equals(jdbc.sql("SELECT attendance.course_teaches(:me, :o)").param("me", me).param("o", offeringId).query(Boolean.class).single())) {
                throw new org.springframework.security.access.AccessDeniedException(course + " is not a class you teach; a lecturer keeps the register and slots of their own classes.");
            }
        } else {
            scope.assertCourseInScope(course);
        }
        return String.valueOf(o.get("stream"));
    }

    /** the register of one class on one day, over the class list; marking again on the same day replaces the day's register */
    @PostMapping("/offerings/{offeringId}/attendance")
    @PreAuthorize("hasAnyAuthority('OFFICE_lecturer','OFFICE_hod','OFFICE_dean','OFFICE_super')")
    @Transactional
    Map<String, Object> attendance(@PathVariable UUID offeringId, @Valid @RequestBody Attendance body) {
        if ("CCE".equals(reach(offeringId))) {
            throw new ng.edu.moaum.portal.shared.DomainRuleViolation("ATT_CCE_REGISTER", "A class of the Centre for Continuing Education keeps its attendance on the register (present, absent, late, excused).",
                    new ng.edu.moaum.portal.shared.DomainRuleViolation.Remedy("Take it on CCE Evening Classes.", "Lecturer"));
        }
        int marked = jdbc.sql("SELECT registration.mark_attendance(:o, :d, :p)").param("o", offeringId).param("d", body.heldOn())
                .param("p", body.present().toArray(UUID[]::new)).query(Integer.class).single();
        return Map.of("offeringId", offeringId, "heldOn", body.heldOn(), "marked", marked, "present", body.present().size());
    }

    @GetMapping("/offerings/{offeringId}/attendance")
    @PreAuthorize(DEPARTMENT)
    @Transactional(readOnly = true)
    Map<String, Object> attendanceOf(@PathVariable UUID offeringId) {
        reach(offeringId);
        // V396: a linked BSU-/MOAU- pair keeps one register: the days and the students of both classes, each with their own code
        List<Map<String, Object>> days = jdbc.sql("""
                SELECT held_on, count(*) AS on_roll, count(*) FILTER (WHERE present) AS present FROM registration.attendance
                 WHERE offering_id IN (SELECT catalogue.offering_family(:o)) GROUP BY held_on ORDER BY held_on DESC
                """).param("o", offeringId).query().listOfRows();
        List<Map<String, Object>> students = jdbc.sql("""
                SELECT a.student_id, s.matric_no, s.surname, s.other_names, o.course_code, count(*) AS held, count(*) FILTER (WHERE a.present) AS attended,
                       round(100.0 * count(*) FILTER (WHERE a.present) / count(*))::int AS rate
                  FROM registration.attendance a JOIN people.student s ON s.id = a.student_id JOIN catalogue.offering o ON o.id = a.offering_id
                 WHERE a.offering_id IN (SELECT catalogue.offering_family(:o))
                 GROUP BY a.student_id, s.matric_no, s.surname, s.other_names, o.course_code ORDER BY s.surname
                """).param("o", offeringId).query().listOfRows();
        return Map.of("offeringId", offeringId, "days", days, "students", students);
    }

    /** V396: the class taught with this one (a linked BSU-/MOAU- pair) in the same session, semester and stream; none when there is none */
    @GetMapping("/offerings/{offeringId}/twin")
    @PreAuthorize(DEPARTMENT)
    @Transactional(readOnly = true)
    Map<String, Object> twin(@PathVariable UUID offeringId) {
        reach(offeringId);
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        jdbc.sql("""
                SELECT o.id AS offering_id, o.course_code FROM catalogue.offering_family(:o) f JOIN catalogue.offering o ON o.id = f
                 WHERE f <> :o
                """).param("o", offeringId).query().listOfRows().stream().findFirst().ifPresent(out::putAll);
        return out;
    }

    /* ── the timetable slots ── */

    @GetMapping("/offerings/{offeringId}/slots")
    @PreAuthorize(DEPARTMENT)
    List<Map<String, Object>> slots(@PathVariable UUID offeringId) {
        reach(offeringId);
        // V396: a slot entered on either class of a linked BSU-/MOAU- pair is the slot of both
        return jdbc.sql("""
                SELECT s.id, s.weekday, s.starts_at, s.ends_at, s.venue, s.kind, o.course_code
                  FROM catalogue.class_slot s JOIN catalogue.offering o ON o.id = s.offering_id
                 WHERE s.offering_id IN (SELECT catalogue.offering_family(:o)) AND s.ended_at IS NULL ORDER BY s.weekday, s.starts_at
                """).param("o", offeringId).query().listOfRows();
    }

    @PostMapping("/offerings/{offeringId}/slots")
    @PreAuthorize("hasAnyAuthority('OFFICE_hod','OFFICE_lecturer','OFFICE_dean','OFFICE_super')")
    @Transactional
    List<Map<String, Object>> addSlot(@PathVariable UUID offeringId, @Valid @RequestBody SlotIn body) {
        reach(offeringId);
        String kind = body.kind() == null || body.kind().isBlank() ? "LECTURE" : body.kind().trim().toUpperCase();
        jdbc.sql("INSERT INTO catalogue.class_slot (offering_id, weekday, starts_at, ends_at, venue, kind) VALUES (:o, :w, :s, :e, :v, :k)")
                .param("o", offeringId).param("w", body.weekday()).param("s", body.startsAt()).param("e", body.endsAt()).param("v", body.venue().trim()).param("k", kind).update();
        return slots(offeringId);
    }

    @PostMapping("/offerings/{offeringId}/slots/{slotId}/end")
    @PreAuthorize("hasAnyAuthority('OFFICE_hod','OFFICE_lecturer','OFFICE_dean','OFFICE_super')")
    @Transactional
    List<Map<String, Object>> endSlot(@PathVariable UUID offeringId, @PathVariable UUID slotId) {
        reach(offeringId);
        jdbc.sql("UPDATE catalogue.class_slot SET ended_at = now() WHERE id = :id AND offering_id IN (SELECT catalogue.offering_family(:o)) AND ended_at IS NULL")
                .param("id", slotId).param("o", offeringId).update();
        return slots(offeringId);
    }

    /** the paper's slot on the examination timetable, read beside the class list */
    @GetMapping("/offerings/{offeringId}/exam-slot")
    @PreAuthorize(DEPARTMENT)
    Map<String, Object> examSlot(@PathVariable UUID offeringId) {
        reach(offeringId);
        return jdbc.sql("SELECT held_on, starts_at, ends_at, venue FROM assessment.exam_timetable WHERE offering_id = :o").param("o", offeringId)
                .query().listOfRows().stream().findFirst().orElse(Map.of());
    }
}
