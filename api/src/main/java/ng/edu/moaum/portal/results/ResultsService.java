package ng.edu.moaum.portal.results;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import ng.edu.moaum.portal.shared.AuditContext;
import ng.edu.moaum.portal.shared.AuditContextHolder;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ResultsService {

    public record ScoreIn(@NotNull UUID studentId, Integer ca, Integer exam, String outcome, String reason) {
    }

    /** the marks to write, and — when the writer does not teach the course (V318) — why they are entered on the lecturer's behalf */
    public record ScoresIn(@NotNull List<ScoreIn> scores, String onBehalfReason) {
        public ScoresIn(List<ScoreIn> scores) {
            this(scores, null);
        }
    }

    /** V381: stream REGULAR (the full-time classes, the default) or CCE (the Centre for Continuing Education's classes) */
    public record ExamSessionIn(@NotBlank String session, @NotNull @Min(1) @Max(3) Integer semester, String kind,
                                @NotNull LocalDate examsFrom, @NotNull LocalDate examsTo, @NotNull LocalDate sheetsDue,
                                @jakarta.validation.constraints.Pattern(regexp = "REGULAR|CCE|PG") String stream) {
    }

    public record ExamEditIn(@NotBlank String session, @NotNull @Min(1) @Max(3) Integer semester, String kind,
                             @NotNull LocalDate examsFrom, @NotNull LocalDate examsTo, @NotNull LocalDate sheetsDue,
                             @jakarta.validation.constraints.Pattern(regexp = "REGULAR|CCE|PG") String stream) {
    }

    /** the three dates are ordered: begin ≤ end ≤ sheets due. A clear message beats the raw DB constraint. */
    private static void checkExamDates(LocalDate from, LocalDate to, LocalDate due) {
        if (to.isBefore(from)) {
            throw new DomainRuleViolation("EXAM_DATES", "The examinations end before they begin.",
                    new DomainRuleViolation.Remedy("Set the end date on or after the begin date.", "Examinations"));
        }
        if (due.isBefore(to)) {
            throw new DomainRuleViolation("EXAM_DATES", "The score sheets are due before the examinations end.",
                    new DomainRuleViolation.Remedy("Set the sheets-due date on or after the examinations end date.", "Examinations"));
        }
    }

    /** uploadId: the confirmed upload a registration or past results import loads under (POST /legacy/uploads); a check, and the
     *  postgraduate uploads, name none */
    public record MigrationIn(@NotBlank String session, @NotNull @Min(1) @Max(3) Integer semester,
                              @NotNull List<Map<String, Object>> rows, UUID uploadId) {
    }

    /** an old-portal upload confirmed: RESULTS (Past results) or REGISTRATION (Course registration), the file's name and rows, and
     *  why it is loaded (ten characters or more — the database says so; a longer file name is cut to 200) */
    public record UploadIn(@NotBlank @jakarta.validation.constraints.Pattern(regexp = "RESULTS|REGISTRATION") String kind,
                           String fileName, @NotNull @Min(0) Integer rows, String reason) {
    }

    /** complete: every batch loaded; false — stopped part way (what loaded stands, in the upload's ledger) */
    public record FinishIn(@NotNull Boolean complete) {
    }

    /** why a closed upload is rolled back (ten characters or more — the database says so: LEGACY_UPLOAD_REASON) */
    public record RevertIn(@jakarta.validation.constraints.Size(max = 2000) String reason) {
    }

    public record StudentsIn(@NotNull List<Map<String, Object>> rows) {
    }

    /** one migrated passport photo: the file name (the JAMB reg no), its type, and its base64 bytes */
    public record PassportItem(@NotBlank String filename, String contentType, @NotBlank String contentBase64) {
    }

    public record PassportsIn(@NotNull List<PassportItem> items) {
    }

    private final ResultsRepository repo;
    private final TransactionTemplate eachInItsOwn;
    private final tools.jackson.databind.ObjectMapper json;
    /** V754: the broadsheet's one read of whether its semester was the session's Summer */
    private final JdbcClient jdbc;

    ResultsService(ResultsRepository repo, PlatformTransactionManager transactions, tools.jackson.databind.ObjectMapper json, OfficeScope scope,
                   JdbcClient jdbc) {
        this.repo = repo;
        this.scope = scope;
        this.json = json;
        this.jdbc = jdbc;
        this.eachInItsOwn = new TransactionTemplate(transactions);
        this.eachInItsOwn.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /* ── migration from the old portal (V082) ── */

    @Transactional
    public Map<String, Object> importStudents(List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importStudents(json.writeValueAsString(rows));
    }

    /** V459: what a register upload would change — new students, refused rows, and each change of level, programme or
     *  entry mode to a student already on the portal — read from the rules the upload itself reads; nothing is written */
    @Transactional(readOnly = true)
    public Map<String, Object> previewRegister(String kind, List<Map<String, Object>> rows) {
        requireRows(rows);
        return json.readValue(repo.previewRegister(kind, json.writeValueAsString(rows)),
                new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
    }

    @Transactional
    public Map<String, Object> importBiography(List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importBiography(json.writeValueAsString(rows));
    }

    @Transactional
    public Map<String, Object> importPostgraduate(List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importPostgraduate(json.writeValueAsString(rows));
    }

    /** post every past result held for a student who has since been loaded (V204) */
    @Transactional
    public Map<String, Object> reconcileHolding() {
        return repo.reconcileHolding();
    }

    @Transactional
    public Map<String, Object> importJambNumbers(List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.setJambNumbers(json.writeValueAsString(rows));
    }

    /** V472: the course registration of a past semester; what is on record keeps its units and status, and every row not
     *  loaded or left as it was comes back with its reason. The rows state each course as the student took it (title, credit
     *  units, category) and load under their confirmed upload, whose ledger keeps every change */
    @Transactional
    public Map<String, Object> importRegistration(String session, int semester, List<Map<String, Object>> rows, UUID upload) {
        requireRows(rows);
        return loadLegacy(session, semester, rows, false, false, upload);
    }

    @Transactional
    public Map<String, Object> importResults(String session, int semester, List<Map<String, Object>> rows, UUID upload) {
        requireRows(rows);
        return loadLegacy(session, semester, rows, true, false, upload);
    }

    /** V472: what a registration (or results) upload would do, row by row — the load run and undone; nothing stays */
    @Transactional
    public Map<String, Object> previewLegacy(String session, int semester, List<Map<String, Object>> rows, boolean withResults) {
        requireRows(rows);
        Map<String, Object> out = loadLegacy(session, semester, rows, withResults, true, null);
        // the load undoes itself; the transaction is rolled back as well, so a preview can never leave a trace
        org.springframework.transaction.interceptor.TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        return out;
    }

    private Map<String, Object> loadLegacy(String session, int semester, List<Map<String, Object>> rows, boolean withResults, boolean preview, UUID upload) {
        return json.readValue(repo.loadLegacy(session, semester, json.writeValueAsString(rows), withResults, preview, upload),
                new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
    }

    /* ── an old-portal upload confirmed: its record, under which its batches load (the backup and the reconciliation) ── */

    private Map<String, Object> jsonObject(String text) {
        return json.readValue(text, new tools.jackson.core.type.TypeReference<Map<String, Object>>() { });
    }

    /** the upload opened (RUNNING) with its reason, under the acting person and office — the database refuses a reason under ten
     *  characters (LEGACY_UPLOAD_REASON) and past results from an office outside the Directorate of ICT's (PAST_RESULTS_OFFICE) */
    @Transactional
    public Map<String, Object> beginUpload(UploadIn in) {
        return jsonObject(repo.beginUpload(in.kind(), in.fileName() == null || in.fileName().isBlank() ? null : in.fileName().trim(), in.rows(),
                in.reason() == null ? null : in.reason().trim()));
    }

    /** the upload closed by the person who opened it: COMPLETE, or INCOMPLETE when it stopped part way */
    @Transactional
    public Map<String, Object> finishUpload(UUID upload, boolean complete) {
        return jsonObject(repo.finishUpload(upload, complete));
    }

    /** a closed upload (COMPLETE or INCOMPLETE) rolled back from its ledger, newest change first, only where the record still holds
     *  what the upload put: {ref, state REVERTED, undone, left, heldDropped, earlierUndone (what an earlier rollback had to leave
     *  because of this upload, undone now), leftChanges}. The database checks the office (the Directorate of ICT,
     *  or a Database Operator granted over the University: LEGACY_REVERT_OFFICE), the reason (LEGACY_UPLOAD_REASON) and the state —
     *  a running upload is closed first, and one rolled back is not rolled back again (LEGACY_UPLOAD_STATE) */
    @Transactional
    public Map<String, Object> revertUpload(UUID upload, String reason) {
        return jsonObject(repo.revertUpload(upload, reason == null ? null : reason.trim()));
    }

    /** the uploads, newest first (1 to 500; 50 unless asked) */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> uploads(Integer limit) {
        int n = limit == null ? 50 : Math.max(1, Math.min(limit, 500));
        return json.readValue(repo.uploads(n), new tools.jackson.core.type.TypeReference<List<Map<String, Object>>>() { });
    }

    /** one upload's report: what it changed, and each student's CGPA before and after — the Senate-approved graduates apart, for
     *  the Registry (their approved CGPA and class of degree stand) */
    @Transactional(readOnly = true)
    public Map<String, Object> uploadReport(UUID upload) {
        String report = repo.uploadReport(upload);
        if (report == null) {
            throw new NotFound("old-portal upload", upload);
        }
        return jsonObject(report);
    }

    /** the postgraduate course registration of a past session/semester, into the postgraduate module (V214) */
    @Transactional
    public Map<String, Object> importPgRegistration(String session, int semester, List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importLegacyPg(session, semester, json.writeValueAsString(rows), false);
    }

    /** the postgraduate past results of a session/semester, graded on the postgraduate scale (V214) */
    @Transactional
    public Map<String, Object> importPgResults(String session, int semester, List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importLegacyPg(session, semester, json.writeValueAsString(rows), true);
    }

    /** post every held postgraduate result whose student has since been loaded (V214) */
    @Transactional
    public Map<String, Object> reconcilePgHolding() {
        return repo.reconcilePgHolding();
    }

    /** the postgraduate research / thesis record brought over from the old portal (V215) */
    @Transactional
    public Map<String, Object> importPgResearch(List<Map<String, Object>> rows) {
        requireRows(rows);
        return repo.importPgResearch(json.writeValueAsString(rows));
    }

    /* ── bulk passport photos from the old portal (matched by JAMB reg no in the file name) ── */

    private static final java.util.Set<String> IMG_OK = java.util.Set.of("image/jpeg", "image/png", "application/pdf");
    private static final int DOC_MAX = 2_097_152; // the document store's 2 MB cap
    private static final java.util.regex.Pattern JAMB_TOKEN = java.util.regex.Pattern.compile("(\\d{6,}[A-Za-z]{0,3})");

    /** store many passport photos, each matched to a student by the JAMB reg no in its file name; a file with
     *  no matching candidate is skipped (counted, and its number listed). Each photo is its own transaction, so
     *  one bad image does not lose the batch. */
    public Map<String, Object> importPassports(List<PassportItem> items) {
        if (items == null || items.isEmpty()) {
            throw new DomainRuleViolation("RES_PASSPORT_NONE", "No image was uploaded.",
                    new DomainRuleViolation.Remedy("Select the passport image files exported from the old portal.", "Records"));
        }
        int stored = 0, attached = 0, notFound = 0, skipped = 0;
        List<String> notFoundList = new ArrayList<>();
        List<String> failures = new ArrayList<>();
        for (PassportItem it : items) {
            String status;
            try {
                status = eachInItsOwn.execute(tx -> storeOnePassport(it));
            } catch (RuntimeException e) {
                status = "SKIPPED";
                org.slf4j.LoggerFactory.getLogger(ResultsService.class)
                        .warn("passport {} not stored: {}", it.filename(), e.toString());
                if (failures.size() < 200) failures.add(it.filename() + ": " + e.getClass().getSimpleName());
            }
            switch (status == null ? "SKIPPED" : status) {
                case "STORED" -> stored++;
                case "ATTACHED" -> attached++;
                case "NOT_FOUND" -> { notFound++; if (notFoundList.size() < 500) notFoundList.add(jambFromName(it.filename())); }
                default -> skipped++;
            }
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", items.size());
        out.put("stored", stored);
        out.put("attached", attached);
        out.put("notFound", notFound);
        out.put("skipped", skipped);
        out.put("notFoundList", notFoundList);
        out.put("failures", failures);
        return out;
    }

    private String storeOnePassport(PassportItem it) {
        String raw = stripDataUrl(it.contentBase64());
        byte[] content;
        try {
            content = java.util.Base64.getDecoder().decode(raw);
        } catch (RuntimeException e) {
            return "SKIPPED";
        }
        if (content.length == 0) {
            return "SKIPPED";
        }
        String ct = normPassportType(it.contentType(), it.filename());
        String base = passportKey(it.filename());
        String key = jambFromName(it.filename());              // the JAMB number, with " _Face"/"_photo" etc. dropped
        String cleaned = base.replaceAll("(?i)[\\s_\\-]*(face|photo|passport|pix|pic|image)\\s*$", "").trim().toUpperCase();
        String tok = (!cleaned.isEmpty() && !cleaned.equals(key)) ? cleaned : null;  // a lenient fallback
        boolean docOk = IMG_OK.contains(ct) && content.length <= DOC_MAX;
        return repo.storePassport(key, tok, it.filename(), ct, content, raw, docOk);
    }

    /** the file name without any path or extension, trimmed — the JAMB reg no as the old portal named the file */
    private static String passportKey(String filename) {
        String n = filename == null ? "" : filename.trim();
        int slash = Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\'));
        if (slash >= 0) n = n.substring(slash + 1);
        int dot = n.lastIndexOf('.');
        if (dot > 0) n = n.substring(0, dot);
        return n.trim();
    }

    /** the JAMB registration number carried by a photo's file name: the leading run of digits with up to three
     *  trailing letters, upper-cased. This drops a " _Face" / "_photo" suffix and any spaces, so
     *  "202441922663AF _Face.jpg" yields "202441922663AF" — exactly what the register stores. Falls back to the
     *  cleaned base name when the name has no JAMB-shaped token. */
    private static String jambFromName(String filename) {
        String base = passportKey(filename);
        java.util.regex.Matcher m = JAMB_TOKEN.matcher(base);
        if (m.find()) {
            return m.group(1).toUpperCase();
        }
        return base.replaceAll("(?i)[\\s_\\-]*(face|photo|passport|pix|pic|image)\\s*$", "").trim().toUpperCase();
    }

    /** the base64, with any "data:...;base64," prefix removed */
    private static String stripDataUrl(String b64) {
        if (b64 == null) return "";
        int comma = b64.indexOf(',');
        return b64.startsWith("data:") && comma >= 0 ? b64.substring(comma + 1) : b64;
    }

    /** a servable image type for the document store — from the given type, else the file extension, else JPEG */
    private static String normPassportType(String contentType, String filename) {
        String t = contentType == null ? "" : contentType.trim().toLowerCase();
        if (t.equals("image/jpg") || t.equals("image/pjpeg")) return "image/jpeg";
        if (IMG_OK.contains(t)) return t;
        String f = (filename == null ? "" : filename).toLowerCase();
        if (f.endsWith(".png")) return "image/png";
        if (f.endsWith(".pdf")) return "application/pdf";
        return "image/jpeg";
    }

    private static void requireRows(List<Map<String, Object>> rows) {
        if (rows == null || rows.isEmpty()) {
            throw new DomainRuleViolation("RES_MIGRATE_ROWS", "The file has no rows to read.",
                    new DomainRuleViolation.Remedy("Export the list from the old portal and upload it.", "Examinations Officer"));
        }
    }

    private final OfficeScope scope;

    /** The sheet, for the acting office. A desk office reads any sheet in its scope; a request made in the
     *  lecturer's office reaches only the sheets of courses allocated to that lecturer (as lecturer, second
     *  examiner or co-lecturer). The check is here, on the record, not on the menu: a sheet id typed into the
     *  address bar is refused the same way. */
    /** V357: the sheet as this person may reach it — for the held scripts, which keep to the same scope as the sheet */
    Sheets.Row reach(UUID id) {
        return own(id);
    }

    /**
     * V359: a sheet still waiting for its marks, chased by a desk within its reach — reminded to its lecturer, or once late
     * escalated to the Head of Department (the first five days), the Dean (after) or its own office (GST, EPS). Sent by email
     * and text to what each has on record, and kept; the database refuses a sheet past entry, an escalation before the
     * due date, a second of either kind within a day, and an escalation with no one posted to receive it.
     */
    @Transactional
    public Map<String, Object> chase(UUID id, String kind, String note) {
        Sheets.Row r = own(id);
        String office = AuditContextHolder.current().map(AuditContext::actorOffice).orElse("");
        if ("lecturer".equals(office)) {
            throw new AccessDeniedException(r.courseCode() + ": a lecturer is reminded by the desks, and does not chase a score sheet.");
        }
        Map<String, Object> out = new LinkedHashMap<>(repo.chase(id, kind, note == null || note.isBlank() ? null : note.trim()));
        out.put("said", chaseSaid(out));
        return out;
    }

    /** what the desk is told was done — whether anyone was reached, and how */
    static String chaseSaid(Map<String, Object> c) {
        String course = String.valueOf(c.get("courseCode"));
        String lecturer = c.get("lecturer") == null ? "the lecturer" : String.valueOf(c.get("lecturer"));
        int told = c.get("told") instanceof Number n ? n.intValue() : 0;
        boolean lecturerReached = Boolean.TRUE.equals(c.get("lecturerReachable"));
        if ("REMIND".equals(c.get("kind"))) {
            return told > 0 ? course + ": the reminder went to " + lecturer + "."
                    : course + ": " + lecturer + " has no email or phone on record; the reminder shows on their score sheets.";
        }
        String to = c.get("toOfficeLabel") == null ? String.valueOf(c.get("toOffice")) : String.valueOf(c.get("toOfficeLabel"));
        return course + ": escalated to the " + to + (told > 0 ? " — " + c.get("toldNames") + " told" : " — no one posted there has an email or phone on record")
                + (lecturerReached ? "; " + lecturer + " was told it was escalated." : "; " + lecturer + " has no email or phone on record.");
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> chaseHistory(UUID id) {
        own(id);
        return repo.chaseHistory(id);
    }

    /** V357: a stage is taken, and a sheet returned, only by the desk whose stage it is — on the server, as the screen shows it */
    private static void requireDesk(Sheets.Row r, String act) {
        requireStageDesk(r.stage(), r.courseCode(), act);
    }

    /** V358: the same rule for a stage of anything that passes the chain (an amendment of a published result) */
    static void requireStageDesk(String stage, String what, String act) {
        String office = AuditContextHolder.current().map(AuditContext::actorOffice).orElse("");
        if (!Sheets.DESK.getOrDefault(stage, List.of()).contains(office)) {
            throw new AccessDeniedException(what + " is at " + stage.toLowerCase().replace('_', ' ') + "; that stage is "
                    + act + " by " + Sheets.deskName(stage) + ", not by this office.");
        }
    }

    private Sheets.Row own(UUID id) {
        Sheets.Row r = repo.sheet(id).orElseThrow(() -> new NotFound("score sheet", id));
        // V314: the GST office reaches GST sheets, the EPS office EPS sheets, and neither the other's
        String general = AuditContextHolder.current().map(AuditContext::actorOffice).orElse("");
        if (("gst".equals(general) || "eps".equals(general)) && !general.toUpperCase().equals(r.generalOffice())) {
            throw new AccessDeniedException(r.courseCode() + " is not a " + general.toUpperCase() + " course; the " + general.toUpperCase()
                    + " office reaches only the score sheets of its own courses.");
        }
        if (scope.actingLecturer()) {
            UUID me = scope.actorId();
            if (me == null || !repo.teaches(id, me)) {
                throw new AccessDeniedException(r.courseCode() + " is not allocated to you in " + r.session()
                        + "; a lecturer reaches only the score sheets of their own courses.");
            }
            return r;
        }
        // V318: a desk bound to a programme, a department or a faculty reaches the sheets within it alone — the
        // Programme Examinations Officer their programme's, the Head of Department their department's, the Faculty
        // Examinations Officer, the Faculty Officer and the Dean their faculty's; Exams & Records the University's
        if (scope.actingDepartmentOffice() || scope.actingFacultyOffice()) {
            String prog = scope.actingProgramme();
            boolean inScope = prog != null ? repo.sheetServesProgramme(id, prog) : scope.within(null, r.deptCode(), null);
            if (!inScope) {
                throw new AccessDeniedException(r.courseCode() + " is outside your " + (prog != null ? "programme" : scope.actingFacultyOffice() ? "faculty" : "department")
                        + "; this office reaches only the score sheets within its own scope.");
            }
        }
        return r;
    }

    /** V318: an entry by someone who does not teach the course is on the lecturer's behalf — the Programme Examinations
     *  Officer or the Academic Office uploading for a lecturer. The GST and EPS offices enter their own courses as the
     *  office (V314) and are not on anyone's behalf. */
    private boolean onBehalf(UUID sheetId) {
        String office = AuditContextHolder.current().map(AuditContext::actorOffice).orElse("");
        if (!"exams".equals(office) && !"academic".equals(office)) return false;
        UUID me = scope.actorId();
        return me == null || !repo.teaches(sheetId, me);
    }

    private Sheets.Listed listed(Sheets.Row r, AuditContext ctx, Sheets.Chase chase) {
        Integer daysLate = null;
        if ("ENTRY".equals(r.stage()) && r.dueOn() != null && r.dueOn().isBefore(LocalDate.now())) {
            daysLate = (int) ChronoUnit.DAYS.between(r.dueOn(), LocalDate.now());
        }
        Integer failRate = r.graded() == 0 ? null : (int) Math.round(100.0 * r.failed() / r.graded());
        boolean mayAct = ctx != null && Sheets.DESK.getOrDefault(r.stage(), List.of()).contains(ctx.actorOffice());
        boolean blocked = ctx != null && r.lastActor() != null && r.lastActor().equals(ctx.actorId());
        return new Sheets.Listed(r.id(), r.courseCode(), r.courseTitle(), r.units(), r.deptName(), r.facultyName(),
                r.session(), r.semester(), r.stage(), Sheets.spine(r.stage()), r.sitting(), r.dueOn(), daysLate, r.returnedTimes(),
                r.lecturer(), r.candidates(), r.received(), failRate, mayAct, blocked, r.caMax(), r.heldScripts(), chase, r.stream());
    }

    private static String desk(String office) {
        return switch (office == null ? "" : office) {
            case "hod" -> "Departmental board";
            case "dean" -> "Faculty Board";
            case "records" -> "Exams & Records validation";
            case "registrar", "dregistrar" -> "Senate";
            case "exams" -> "Verification";
            case "facultyexams" -> "Faculty scrutiny";
            case "facultyofficer" -> "Faculty compilation";
            default -> "";
        };
    }

    @Transactional(readOnly = true)
    public Sheets.Listing sheets(String fac, String dept, String prog, String course, String session, Integer sem, String stage) {
        AuditContext ctx = AuditContextHolder.current().orElse(null);
        String office = ctx == null ? null : ctx.actorOffice();
        // acting as a lecturer, you see only the sheets of the courses assigned to you — never the whole faculty
        UUID mine = "lecturer".equals(office) ? ctx.actorId() : null;
        // acting as a Head of Department, you see only your own department (and the programmes under it)
        if ("hod".equals(office)) {
            String hodDept = repo.officeDepartment(ctx.actorId(), "hod");
            fac = null;                                    // the department fixes the faculty
            dept = hodDept != null ? hodDept : "__none__"; // no department grant → nothing to show
        }
        List<Sheets.Row> rows = repo.sheets(fac, dept, prog, course, session, sem, stage, mine);
        // V314: the GST and EPS offices see the sheets of their own courses alone
        if ("gst".equals(office) || "eps".equals(office)) {
            String general = office.toUpperCase();
            rows = rows.stream().filter(r -> general.equals(r.generalOffice())).toList();
        }
        List<Sheets.Listed> out = new ArrayList<>();
        long approved = 0;
        long entry = 0;
        Map<UUID, Sheets.Chase> chases = repo.chases(rows.stream().filter(x -> "ENTRY".equals(x.stage())).map(Sheets.Row::id).toList());
        for (Sheets.Row r : rows) {
            out.add(listed(r, ctx, chases.get(r.id())));
            if ("PUBLISHED".equals(r.stage())) {
                approved++;
            } else if ("ENTRY".equals(r.stage())) {
                entry++;
            }
        }
        long expected = repo.offeringsWithLecturer(fac, dept, prog, session, sem, mine);
        return new Sheets.Listing(new Sheets.Tiles(expected, approved, rows.size() - approved - entry, Math.max(entry, expected - rows.size() + entry)),
                out, desk(ctx == null ? null : ctx.actorOffice()));
    }

    @Transactional(readOnly = true)
    public Sheets.Detail sheet(UUID id) {
        Sheets.Row r = own(id);
        ResultsRepository.Examiner x = repo.examiner(id);
        UUID me = scope.actorId();
        return new Sheets.Detail(listed(r, AuditContextHolder.current().orElse(null), repo.chases(List.of(id)).get(id)), x.secondExaminer(), x.senateMinute(),
                x.publishedAt(), x.engineVersion(), repo.chain(id), repo.marks(id), repo.uploads(id), me != null && repo.teaches(id, me));
    }

    /* ── V318: the pipeline monitor — the nine stages with their real counts, the coverage, and what needs a desk ── */

    private static final List<String> STAGES = List.of("ENTRY", "VERIFICATION", "DEPT_BOARD", "FACULTY_SCRUTINY", "FACULTY_COMPILATION",
            "FACULTY_BOARD", "RECORDS", "SENATE", "PUBLISHED");
    private static final Map<String, String> STAGE_NAME = Map.of("ENTRY", "Entry", "VERIFICATION", "Verification", "DEPT_BOARD", "Departmental Board",
            "FACULTY_SCRUTINY", "Faculty scrutiny", "FACULTY_COMPILATION", "Faculty compilation", "FACULTY_BOARD", "Faculty Board",
            "RECORDS", "Exams & Records", "SENATE", "Senate", "PUBLISHED", "Published");
    private static final Map<String, String> STAGE_DESK = Map.of("ENTRY", "Course lecturer", "VERIFICATION", "Programme Examinations Officer",
            "DEPT_BOARD", "Head of Department", "FACULTY_SCRUTINY", "Faculty Examinations Officer", "FACULTY_COMPILATION", "Faculty Officer",
            "FACULTY_BOARD", "Dean", "RECORDS", "Exams & Records", "SENATE", "Registrar, on the minute", "PUBLISHED", "The candidates");

    /** the stage an office's own desk holds, for what needs its attention: the Programme Examinations Officer's is verification */
    private static String deskStage(String office) {
        if (office == null) return null;
        for (String st : STAGES) {
            if ("ENTRY".equals(st) && !List.of("lecturer", "gst", "eps").contains(office)) continue;
            if (Sheets.DESK.getOrDefault(st, List.of()).contains(office)) return st;
        }
        return null;
    }

    @Transactional(readOnly = true)
    public Sheets.PipelineView pipeline(String fac, String dept, String prog, String session, Integer sem) {
        AuditContext ctx = AuditContextHolder.current().orElse(null);
        String office = ctx == null ? null : ctx.actorOffice();
        UUID mine = "lecturer".equals(office) ? ctx.actorId() : null;
        if ("hod".equals(office)) {
            String hodDept = repo.officeDepartment(ctx.actorId(), "hod");
            fac = null;
            dept = hodDept != null ? hodDept : "__none__";
        }
        if (session == null || session.isBlank()) {
            session = repo.currentSession();
        }
        List<ResultsRepository.ProgressRow> rows = repo.progress(fac, dept, prog, session, sem, mine);
        List<ResultsRepository.NoSheetRow> noSheet = repo.offeringsWithoutSheet(fac, dept, prog, session, sem, mine);
        if ("gst".equals(office) || "eps".equals(office)) {
            String general = office.toUpperCase();
            rows = rows.stream().filter(r -> general.equals(r.generalOffice())).toList();
            noSheet = List.of();
        }
        LocalDate today = LocalDate.now();
        java.time.OffsetDateTime now = java.time.OffsetDateTime.now();
        List<Sheets.Progress> sheets = new ArrayList<>();
        List<Sheets.MissingCourse> missing = new ArrayList<>();
        List<Sheets.Alert> alerts = new ArrayList<>();
        long expected = 0, received = 0, missingMarks = 0, published = 0, publishedCandidates = 0;
        Map<String, long[]> byStage = new LinkedHashMap<>();
        for (String st : STAGES) byStage.put(st, new long[2]);
        for (ResultsRepository.ProgressRow r : rows) {
            expected += r.candidates();
            received += r.received();
            missingMarks += r.missing();
            long[] c = byStage.computeIfAbsent(r.stage(), k -> new long[2]);
            c[0]++;
            c[1] += r.candidates();
            if ("PUBLISHED".equals(r.stage())) {
                published++;
                publishedCandidates += r.candidates();
            }
            Integer daysLate = "ENTRY".equals(r.stage()) && r.dueOn() != null && r.dueOn().isBefore(today)
                    ? (int) ChronoUnit.DAYS.between(r.dueOn(), today) : null;
            Integer daysAtStage = r.stageSince() == null ? null : (int) ChronoUnit.DAYS.between(r.stageSince(), now);
            Integer failRate = r.graded() == 0 ? null : (int) Math.round(100.0 * r.failed() / r.graded());
            boolean mayAct = office != null && Sheets.DESK.getOrDefault(r.stage(), List.of()).contains(office);
            boolean blocked = ctx != null && r.lastActor() != null && r.lastActor().equals(ctx.actorId());
            List<String> flags = new ArrayList<>();
            boolean atEntry = "ENTRY".equals(r.stage());
            boolean done = "PUBLISHED".equals(r.stage());
            if (atEntry && r.missing() > 0 && r.received() == 0) flags.add("NOT_STARTED");
            if (atEntry && r.missing() > 0 && r.received() > 0) flags.add("PARTIAL");
            if (atEntry && r.missing() == 0 && r.candidates() > 0) flags.add("COMPLETE_NOT_SUBMITTED");
            if (daysLate != null && daysLate > 0) flags.add("OVERDUE");
            if (r.returnedTimes() > 0 && !done) flags.add("RETURNED");
            if (failRate != null && failRate > 50) flags.add("HIGH_FAIL");
            if (r.heldScripts() > 0) flags.add("HELD_SCRIPTS");
            if (!atEntry && !done && r.missing() > 0) flags.add("ROLL_GREW");
            if (done && r.missing() > 0) flags.add("NOT_ON_SHEET");   // V421: registered, no result on the published set
            if (!atEntry && !done && daysAtStage != null && daysAtStage > 14) flags.add("STALLED");
            if (r.uploadsOnBehalf() > 0) flags.add("ON_BEHALF");
            if (r.candidates() == 0) flags.add("EMPTY_ROLL");
            Sheets.Progress p = new Sheets.Progress(r.id(), r.courseCode(), r.courseTitle(), r.units(), r.deptCode(), r.deptName(), r.facultyCode(),
                    r.facultyName(), r.session(), r.semester(), r.sitting(), r.stage(), STAGE_DESK.get(r.stage()), r.lecturer(), r.candidates(),
                    r.received(), r.missing(), failRate, r.stageSince(), daysAtStage, r.dueOn(), daysLate, r.returnedTimes(), r.heldScripts(),
                    r.uploadsOnBehalf(), mayAct, blocked, flags);
            sheets.add(p);
            if (r.missing() > 0) {
                /* V421: every registered candidate without a result is listed, wherever the set is — at entry, not yet entered;
                   past it, a candidate who is not on the sheet: joined the roll after submission, or, on a published set, a
                   registration whose result was never uploaded (from the old portal, when the set's results came from there) */
                String why = atEntry ? (r.received() == 0 ? "NOT_STARTED" : "PARTIAL")
                        : !done ? "ROLL_GREW"
                        : r.imported() ? "NOT_IN_UPLOAD" : "NOT_ON_SHEET";
                missing.add(new Sheets.MissingCourse(r.id(), null, r.courseCode(), r.courseTitle(), r.deptName(), r.lecturer(), r.candidates(),
                        r.received(), r.missing(), why));
            }
            if (flags.contains("OVERDUE")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "OVERDUE",
                    daysLate + " day" + (daysLate == 1 ? "" : "s") + " past " + r.dueOn() + "; " + r.missing() + " of " + r.candidates() + " still without a mark"));
            if (flags.contains("COMPLETE_NOT_SUBMITTED")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "COMPLETE_NOT_SUBMITTED",
                    "Every candidate has a mark or an outcome; the sheet has not been submitted and attested"));
            if (flags.contains("RETURNED")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "RETURNED",
                    "Returned " + (r.returnedTimes() == 1 ? "once" : r.returnedTimes() + " times") + " for correction"));
            if (flags.contains("HIGH_FAIL")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "HIGH_FAIL",
                    failRate + "% of the graded candidates failed"));
            if (flags.contains("HELD_SCRIPTS")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "HELD_SCRIPTS",
                    r.heldScripts() + " script" + (r.heldScripts() == 1 ? "" : "s") + " held from candidates not on the roll"));
            if (flags.contains("ROLL_GREW")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "ROLL_GREW",
                    r.missing() + " candidate" + (r.missing() == 1 ? "" : "s") + " joined the roll after submission and carry no mark"));
            if (flags.contains("NOT_ON_SHEET")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "NOT_ON_SHEET",
                    r.missing() + " registered candidate" + (r.missing() == 1 ? " has" : "s have") + " no result on the published set"
                            + (r.imported() ? "; the old portal's results did not carry " + (r.missing() == 1 ? "it" : "them") : "")));
            if (flags.contains("STALLED")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "STALLED",
                    daysAtStage + " days at " + STAGE_NAME.get(r.stage()).toLowerCase() + " with " + STAGE_DESK.get(r.stage())));
            if (flags.contains("ON_BEHALF")) alerts.add(new Sheets.Alert(r.id(), r.courseCode(), r.deptName(), r.stage(), "ON_BEHALF",
                    r.uploadsOnBehalf() + " upload" + (r.uploadsOnBehalf() == 1 ? "" : "s") + " made on the lecturer's behalf"));
        }
        for (ResultsRepository.NoSheetRow n : noSheet) {
            missing.add(new Sheets.MissingCourse(null, n.offeringId(), n.courseCode(), n.courseTitle(), n.deptName(), n.lecturer(), n.candidates(), 0,
                    n.candidates(), n.noLecturer() ? "NO_LECTURER" : "NO_SHEET"));
            missingMarks += n.candidates();
            expected += n.candidates();
            if (n.noLecturer()) alerts.add(new Sheets.Alert(null, n.courseCode(), n.deptName(), null, "NO_LECTURER",
                    n.candidates() + " registered candidate" + (n.candidates() == 1 ? "" : "s") + " and no lecturer allocated, so no sheet can open"));
        }
        List<Sheets.StageCount> stages = new ArrayList<>();
        for (String st : STAGES) {
            long[] c = byStage.get(st);
            stages.add(new Sheets.StageCount(st, STAGE_NAME.get(st), STAGE_DESK.get(st), c[0], c[1]));
        }
        ResultsRepository.OfferingsCount offerings = repo.offeringsInScope(fac, dept, prog, session, sem, mine);
        int percent = expected == 0 ? 0 : (int) Math.round(100.0 * received / expected);
        Sheets.Coverage coverage = new Sheets.Coverage(offerings.offerings(), offerings.withLecturer(), offerings.offerings() - offerings.withLecturer(),
                rows.size(), expected, received, missingMarks, percent, published, publishedCandidates);
        String myStage = deskStage(office);
        List<Sheets.Progress> attention = sheets.stream().filter(p -> p.mayAct() && !p.blockedForYou() && (myStage == null || myStage.equals(p.stage()) || "ENTRY".equals(p.stage()) && "exams".equals(office))).toList();
        return new Sheets.PipelineView(session, sem, fac, dept, prog, desk(office), myStage, stages, coverage, sheets, missing, alerts, attention,
                repo.timeline(fac, dept, prog, session, sem, mine, 40), repo.programmeCoverage(fac, dept, prog, session, sem, mine));
    }

    /** V421: every registered candidate in scope without a result, course by course — what the monitor's "Results not yet in"
     *  counts, student by student, for Exams and Records to chase or upload. The monitor's bounds: a lecturer's own courses, a
     *  HOD's department, the GST/EPS office's own courses. */
    @Transactional(readOnly = true)
    public Map<String, Object> missingStudents(String fac, String dept, String prog, String session, Integer sem) {
        AuditContext ctx = AuditContextHolder.current().orElse(null);
        String office = ctx == null ? null : ctx.actorOffice();
        UUID mine = "lecturer".equals(office) ? ctx.actorId() : null;
        if ("hod".equals(office)) {
            String hodDept = repo.officeDepartment(ctx.actorId(), "hod");
            fac = null;
            dept = hodDept != null ? hodDept : "__none__";
        }
        if (session == null || session.isBlank()) {
            session = repo.currentSession();
        }
        List<ResultsRepository.MissingStudent> rows = repo.missingStudents(fac, dept, prog, session, sem, mine);
        if ("gst".equals(office) || "eps".equals(office)) {
            String general = office.toUpperCase();
            rows = rows.stream().filter(r -> general.equals(r.generalOffice()) && r.sheetId() != null).toList();
        }
        List<Sheets.MissingStudent> out = rows.stream().map(r -> new Sheets.MissingStudent(r.number(), r.name(), r.programmeCode(), r.level(),
                r.courseCode(), r.courseTitle(), r.deptName(), r.stage(),
                "NO_SHEET".equals(r.stage()) ? "NO_SHEET" : "ENTRY".equals(r.stage()) ? "NOT_ENTERED"
                        : !"PUBLISHED".equals(r.stage()) ? "ROLL_GREW" : r.imported() ? "NOT_IN_UPLOAD" : "NOT_ON_SHEET",
                r.sheetId())).toList();
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("session", session);
        view.put("semester", sem);
        view.put("rows", out);
        return view;
    }

    /** A mark is never overwritten: a change appends a version with its reason. */
    @Transactional
    public Map<String, Object> scores(UUID id, ScoresIn in) {
        Sheets.Row r = own(id);
        if (!"ENTRY".equals(r.stage())) {
            throw new DomainRuleViolation("RES_SHEET_NOT_AT_ENTRY", "The sheet is at " + r.stage().toLowerCase().replace('_', ' ')
                    + "; a mark changes by amendment with a reason, not by entry.",
                    new DomainRuleViolation.Remedy("Return the sheet to the lecturer, with the reason on the record.", "The desk holding it"));
        }
        // V318: an entry by someone who does not teach the course is on the lecturer's behalf: it carries its reason, and the
        // record names the actual uploader beside the lecturer of record. The lecturer remains the academic owner of the sheet.
        boolean onBehalf = onBehalf(id);
        String behalfReason = in.onBehalfReason() == null ? null : in.onBehalfReason().trim();
        if (onBehalf && (behalfReason == null || behalfReason.isEmpty())) {
            throw new DomainRuleViolation("RES_UPLOAD_ON_BEHALF_SAYS_WHY", "You do not teach " + r.courseCode()
                    + "; marks you enter are on the lecturer's behalf and carry the reason.",
                    new DomainRuleViolation.Remedy("Say why the lecturer is not entering the marks (away, unwell, no access).", "Programme Examinations Officer"));
        }
        if (!onBehalf) behalfReason = null;
        int written = 0;
        Boolean returned = null;
        int caMax = r.caMax(), examMax = 100 - r.caMax();
        for (ScoreIn s : in.scores()) {
            String outcome = s.outcome() == null ? "GRADED" : s.outcome();
            if ((s.ca() != null && (s.ca() < 0 || s.ca() > caMax)) || (s.exam() != null && (s.exam() < 0 || s.exam() > examMax))) {
                throw new DomainRuleViolation("RES_MARK_OUTSIDE_SPLIT",
                        r.courseCode() + " assesses out of " + caMax + " and examines out of " + examMax + "; a mark outside that was entered.",
                        new DomainRuleViolation.Remedy("Enter the CA out of " + caMax + " and the examination out of " + examMax + ". The split is set on the department's catalogue.", "Course lecturer"));
            }
            ResultsRepository.Latest was = repo.latest(id, s.studentId()).orElse(null);
            if (was != null && Objects.equals(was.ca(), s.ca()) && Objects.equals(was.exam(), s.exam()) && was.outcome().equals(outcome)) {
                continue;
            }
            int version = was == null ? 1 : was.version() + 1;
            // a mark once saved is on the record: the lecturer does not change it on their own. It changes,
            // with its reason, only after the Examination Officer or the Head of Department returns the sheet.
            if (version > 1) {
                if (returned == null) returned = repo.returnedToEntry(id);
                if (!returned) {
                    throw new DomainRuleViolation("RES_MARK_ON_RECORD", "A saved mark is on the record; the lecturer does not change it on their own.",
                            new DomainRuleViolation.Remedy("Submit the sheet and ask the Examination Officer or the Head of Department to return it with the reason; the mark can then be amended.", "Course lecturer"));
                }
            }
            if (version > 1 && (s.reason() == null || s.reason().isBlank())) {
                throw new DomainRuleViolation("RES_AMENDMENT_SAYS_WHY", "An amended mark carries its reason.",
                        new DomainRuleViolation.Remedy("Say why the mark changes; the old value stays on the record.", "Course lecturer"));
            }
            repo.score(id, s.studentId(), version, s.ca(), s.exam(), outcome, s.reason(), behalfReason);
            written++;
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", id);
        out.put("written", written);
        out.put("onBehalf", onBehalf);
        if (onBehalf && written > 0) {
            UUID upload = repo.recordUploadOnBehalf(id, behalfReason, written);
            out.put("upload", upload);
            out.put("owner", r.lecturer());
            // the academic owner is told: who entered what on their behalf, and why
            UUID me = scope.actorId();
            repo.tellLecturerOfUpload(id, upload, me == null ? null : repo.personName(me),
                    AuditContextHolder.current().map(AuditContext::actorOffice).orElse(""), behalfReason, written);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> advance(UUID id, String comment, String minute) {
        Sheets.Row r = own(id);
        requireDesk(r, "ENTRY".equals(r.stage()) ? "submitted" : "approved");
        // V318: a submission from entry by someone who does not teach the course is on the lecturer's behalf — it says why,
        // and the chain records it so. The sheet then moves through every desk as any other; the person who submitted it
        // cannot take the next stage (BR-006).
        if ("ENTRY".equals(r.stage()) && onBehalf(id)) {
            if (comment == null || comment.isBlank()) {
                throw new DomainRuleViolation("RES_SUBMIT_ON_BEHALF_SAYS_WHY", "You do not teach " + r.courseCode()
                        + "; submitting its sheet is on the lecturer's behalf and carries the reason.",
                        new DomainRuleViolation.Remedy("Say why the lecturer is not attesting the sheet; another person must verify it.", "Programme Examinations Officer"));
            }
            comment = "Submitted on behalf of " + (r.lecturer() == null ? "the lecturer" : r.lecturer()) + ": " + comment.trim();
        }
        String next = repo.advance(id, comment, minute);
        return Map.of("id", id, "stage", next);
    }

    @Transactional
    public Map<String, Object> giveBack(UUID id, String comment) {
        Sheets.Row r = own(id);
        if (!"ENTRY".equals(r.stage()) && !"PUBLISHED".equals(r.stage())) requireDesk(r, "returned");
        if (comment == null || comment.isBlank()) {
            throw new DomainRuleViolation("RES_RETURN_SAYS_WHY", "A sheet is returned with the reason on the record.",
                    new DomainRuleViolation.Remedy("Say what the lecturer must correct.", "The desk returning it"));
        }
        repo.giveBack(id, comment);
        return Map.of("id", id, "stage", "ENTRY");
    }

    @Transactional(readOnly = true)
    public List<Sheets.ExamSession> examSessions(String session) {
        return repo.examSessions(session);
    }

    @Transactional
    public Sheets.ExamSession createExamSession(ExamSessionIn in) {
        checkExamDates(in.examsFrom(), in.examsTo(), in.sheetsDue());
        UUID id = repo.createExamSession(in);
        return repo.examSession(id).orElseThrow();
    }

    /** Edit an examination session. The dates are always editable while it is a draft or open (they are
     *  metadata and do not undo any generated sheet). The academic session, semester and type may be changed
     *  only while NO score sheet has been generated — once sheets exist they belong to that session/semester,
     *  so those are then fixed. A closed session is fixed entirely. */
    @Transactional
    public Sheets.ExamSession editExamSession(UUID id, ExamEditIn in) {
        Sheets.ExamSession cur = repo.examSession(id).orElseThrow(() -> new NotFound("examination session", id));
        if ("CLOSED".equals(cur.state())) {
            throw new DomainRuleViolation("EXAM_CLOSED", "A closed examination session cannot be changed.",
                    new DomainRuleViolation.Remedy("Open a new session instead.", "Examinations"));
        }
        checkExamDates(in.examsFrom(), in.examsTo(), in.sheetsDue());
        String kind = in.kind() == null || in.kind().isBlank() ? "MAIN" : in.kind();
        String stream = in.stream() == null || in.stream().isBlank() ? cur.stream() : in.stream();
        boolean identityChanged = !cur.session().equals(in.session()) || cur.semester() != in.semester() || !cur.kind().equalsIgnoreCase(kind)
                || !cur.stream().equals(stream);
        if (identityChanged) {
            if (cur.sheets() > 0) {
                throw new DomainRuleViolation("EXAM_HAS_SHEETS",
                        "This session already has " + cur.sheets() + " score sheet(s), so its academic session, semester and type are fixed — only the dates can change.",
                        new DomainRuleViolation.Remedy("Move it before it is opened, or open a new session for the other academic session.", "Examinations"));
            }
            if (repo.examSessionExists(in.session(), in.semester(), kind, stream, id)) {
                throw new DomainRuleViolation("EXAM_DUPLICATE",
                        "An examination session already exists for that academic session, semester and type.",
                        new DomainRuleViolation.Remedy("Edit that one instead, or choose a different type.", "Examinations"));
            }
        }
        repo.updateExamSession(id, in.session(), in.semester(), kind, stream, in.examsFrom(), in.examsTo(), in.sheetsDue());
        return repo.examSession(id).orElseThrow();
    }

    @Transactional
    public Map<String, Object> open(UUID id) {
        repo.examSession(id).orElseThrow(() -> new NotFound("examination session", id));
        ResultsRepository.Opened o = repo.open(id);
        return Map.of("id", id, "sheetsMade", o.sheetsMade(), "offeringsWithoutLecturer", o.offeringsWithoutLecturer());
    }

    /** V335: Portal Management releases the score sheets to the lecturers — the sheets are made now */
    @org.springframework.transaction.annotation.Transactional
    public Map<String, Object> releaseSheets(UUID id) {
        repo.examSession(id).orElseThrow(() -> new NotFound("examination session", id));
        ResultsRepository.Opened o = repo.releaseSheets(id);
        return Map.of("id", id, "sheetsMade", o.sheetsMade(), "offeringsWithoutLecturer", o.offeringsWithoutLecturer());
    }

    /** V335: Portal Management releases the examination cards to the students, or withdraws them */
    @org.springframework.transaction.annotation.Transactional
    public Map<String, Object> releaseCards(UUID id, boolean release) {
        repo.examSession(id).orElseThrow(() -> new NotFound("examination session", id));
        java.time.OffsetDateTime at = repo.releaseCards(id, release);
        Map<String, Object> out = new java.util.LinkedHashMap<>();
        out.put("id", id);
        out.put("released", at != null);
        out.put("cardsReleasedAt", at);
        return out;
    }

    @Transactional(readOnly = true)
    public Sheets.Monitor monitor(UUID id) {
        Sheets.ExamSession e = repo.examSession(id).orElseThrow(() -> new NotFound("examination session", id));
        List<Sheets.Outstanding> outstanding = new ArrayList<>();
        List<Sheets.Row> atEntry = repo.sheets(null, null, null, null, e.session(), e.semester(), "ENTRY", null);
        Map<UUID, Sheets.Chase> chases = repo.chases(atEntry.stream().map(Sheets.Row::id).toList());
        for (Sheets.Row r : atEntry) {
            Integer late = r.dueOn() != null && r.dueOn().isBefore(LocalDate.now())
                    ? (int) ChronoUnit.DAYS.between(r.dueOn(), LocalDate.now()) : null;
            outstanding.add(new Sheets.Outstanding(r.id(), r.courseCode(), r.deptName(), r.facultyCode(), r.lecturer(),
                    r.candidates(), late, Sheets.escalationOffice(late, r.generalOffice()), chases.get(r.id())));
        }
        return new Sheets.Monitor(e, repo.progress(id), outstanding);
    }

    /* ── the lecturer's own sheets, and the roll under one (proto/part5, part28 scoreEntry) ── */

    @Transactional(readOnly = true)
    public List<Sheets.MySheet> mine(String session, Integer sem, boolean all) {
        AuditContext ctx = AuditContextHolder.current().orElse(null);
        UUID me = ctx == null ? null : ctx.actorId();
        List<Sheets.MySheet> out = new ArrayList<>();
        List<ResultsRepository.MineRow> rows = repo.mine(me, session, sem, all);
        Map<UUID, Sheets.Chase> chases = repo.chases(rows.stream().filter(x -> "ENTRY".equals(x.stage())).map(ResultsRepository.MineRow::id).toList());
        for (ResultsRepository.MineRow r : rows) {
            Integer daysLate = null;
            if ("ENTRY".equals(r.stage()) && r.dueOn() != null && r.dueOn().isBefore(LocalDate.now())) {
                daysLate = (int) ChronoUnit.DAYS.between(r.dueOn(), LocalDate.now());
            }
            Integer daysToDue = r.dueOn() == null ? null : (int) ChronoUnit.DAYS.between(LocalDate.now(), r.dueOn());
            out.add(new Sheets.MySheet(r.id(), r.courseCode(), r.courseTitle(), r.units(), r.session(), r.semester(), r.stage(),
                    Sheets.spine(r.stage()), r.dueOn(), daysLate, daysToDue, r.returnedTimes(), r.candidates(), r.entered(), r.graded(),
                    r.secondExaminer(), me != null && me.equals(r.lecturerId()), r.openQueries(), r.bankQuestions(), r.caEntered(), r.heldScripts(),
                    chases.get(r.id())));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<Sheets.RollRow> roll(UUID id) {
        own(id);
        return repo.roll(id);
    }

    /* ── the broadsheet: computed from the sheets, never typed (proto/part26 tBroadsheet) ── */

    private static final List<String> COUNTED = List.of("RECORDS", "SENATE", "PUBLISHED");
    /** V422: the outcomes held for the Senate's decision — never counted, never owed, never an F before the Senate decides */
    private static final List<String> HELD = List.of("WITHHELD", "INCOMPLETE", "MALPRACTICE");

    @Transactional(readOnly = true)
    public record OmissionIn(@NotBlank String prog, @NotNull Integer level, @NotBlank String session, @NotNull @Min(1) @Max(3) Integer sem,
                             String stream, @NotBlank String course, String reason) {
    }

    /** V624: the department takes a course off this broadsheet, with its reason — a course on the sheet (some student of the class
     *  has it on an approved registration); the registrations and results are untouched */
    @Transactional
    public Map<String, Object> omitFromBroadsheet(OmissionIn in) {
        String stream = in.stream() == null || in.stream().isBlank() ? "REGULAR" : in.stream();
        String reason = in.reason() == null ? "" : in.reason().trim();
        if (reason.length() < 3) {
            throw new DomainRuleViolation("BROADSHEET_OMIT_REASON", "Say why the course is taken off this broadsheet.",
                    new DomainRuleViolation.Remedy("Give the reason (for example: registered in error, a student of another programme).", "The department"));
        }
        String course = in.course().trim().toUpperCase();
        boolean onSheet = repo.broadsheet(in.prog(), in.level(), in.session(), in.sem(), stream).stream().anyMatch(c -> c.courseCode().equals(course));
        if (!onSheet) {
            throw new DomainRuleViolation("BROADSHEET_COURSE_NOT_ON_SHEET", course + " is not on this broadsheet: no student of the class has it on an approved registration.",
                    new DomainRuleViolation.Remedy("Choose a course that is a column of this broadsheet.", "The department"));
        }
        UUID by = AuditContextHolder.current().map(AuditContext::actorId).orElse(null);
        String office = AuditContextHolder.current().map(AuditContext::actorOffice).orElse(null);
        repo.omitFromBroadsheet(in.prog(), in.level(), in.session(), in.sem(), stream, course, reason, by, office);
        return Map.of("course", course, "omitted", true);
    }

    /** V624: the course put back on this broadsheet */
    @Transactional
    public Map<String, Object> restoreToBroadsheet(OmissionIn in) {
        String stream = in.stream() == null || in.stream().isBlank() ? "REGULAR" : in.stream();
        String course = in.course().trim().toUpperCase();
        if (repo.restoreToBroadsheet(in.prog(), in.level(), in.session(), in.sem(), stream, course) == 0) {
            throw new DomainRuleViolation("BROADSHEET_COURSE_NOT_OMITTED", course + " was not taken off this broadsheet.",
                    new DomainRuleViolation.Remedy("Nothing to put back.", "The department"));
        }
        return Map.of("course", course, "omitted", false);
    }

    /** the value seen most often — the first seen of those seen equally often — or the fallback when none was */
    private static <T> T mostCommon(Map<T, Integer> seen, T fallback) {
        if (seen == null || seen.isEmpty()) return fallback;
        T best = fallback;
        int most = 0;
        for (Map.Entry<T, Integer> e : seen.entrySet()) {
            if (e.getValue() > most) {
                best = e.getKey();
                most = e.getValue();
            }
        }
        return best;
    }

    public Sheets.Broadsheet broadsheet(String prog, int level, String session, int sem, String stream) {
        // V754, V756: a semester 3 is the Summer only on a regular (undergraduate) sheet of a session that had a Summer Semester; a CCE
        // or postgraduate sheet's semester 3 is their own third semester — read before the standing, which it decides
        boolean summer = "REGULAR".equals(stream) && Boolean.TRUE.equals(jdbc.sql("SELECT registration.is_summer(:ses, :sem)")
                .param("ses", session).param("sem", sem).query(Boolean.class).single());
        List<Sheets.BroadsheetCell> all = repo.broadsheet(prog, level, session, sem, stream);
        /* V624: the broadsheet is the programme's. A course the department took off it (a Linguistics and a Political Science load on
           the Environmental Management and Toxicology sheet: a registration made in error, or a student placed in the wrong programme)
           is left out before anything is counted — its column, the semester figures, the remark, the coverage — and listed under it
           with the students who carry it, the reason, who and when, for the record to be put right (Programme Swap, or the course
           dropped). No rule takes a course off by itself: a course a few of the class rightly take (an Education student's teaching
           subject, a borrowed elective) looks the same. The student's own record is unchanged. */
        List<ResultsRepository.Omission> omissions = repo.broadsheetOmissions(prog, level, session, sem, stream);
        java.util.Set<String> stray = omissions.stream().map(ResultsRepository.Omission::courseCode).collect(java.util.stream.Collectors.toSet());
        List<Sheets.BroadsheetOutside> outside = omissions.stream().map(o -> new Sheets.BroadsheetOutside(o.courseCode(), o.title(), o.units(),
                all.stream().filter(c -> c.courseCode().equals(o.courseCode())).map(c -> c.number() + " — " + c.surname() + ", " + c.otherNames())
                        .distinct().sorted(String.CASE_INSENSITIVE_ORDER).toList(),
                o.reason(), o.omittedBy(), o.omittedAt())).toList();
        List<Sheets.BroadsheetCell> cells = stray.isEmpty() ? all : all.stream().filter(c -> !stray.contains(c.courseCode())).toList();
        // V624: a course in the programme when any registration of it is — the flag the sheet shows for a course the department may take off
        java.util.Set<String> inProgramme = cells.stream().filter(Sheets.BroadsheetCell::inProgramme).map(Sheets.BroadsheetCell::courseCode)
                .collect(java.util.stream.Collectors.toSet());
        Map<String, Integer> courses = new LinkedHashMap<>();
        Map<String, String> courseKind = new LinkedHashMap<>();
        Map<String, Integer> courseLevel = new LinkedHashMap<>();
        Map<String, String> courseTitle = new LinkedHashMap<>();
        Map<UUID, List<Sheets.BroadsheetCell>> byStudent = new LinkedHashMap<>();
        /* a column's head is the course as most of its students took it — the units, the title and the code an old-portal file stated
           (the course code where none did) — never the first student's: a student who took it at other units is shown at their own
           (each mark carries them) and counted at them, as the student's own record counts them */
        Map<String, Map<Integer, Integer>> unitsSeen = new LinkedHashMap<>();
        Map<String, Map<String, Integer>> titleSeen = new LinkedHashMap<>();
        Map<String, Map<String, Integer>> codeSeen = new LinkedHashMap<>();
        for (Sheets.BroadsheetCell c : cells) {
            courses.putIfAbsent(c.courseCode(), c.units());
            courseKind.putIfAbsent(c.courseCode(), c.kind());
            courseLevel.putIfAbsent(c.courseCode(), c.courseLevel());
            courseTitle.putIfAbsent(c.courseCode(), c.title());
            unitsSeen.computeIfAbsent(c.courseCode(), k -> new LinkedHashMap<>()).merge(c.units(), 1, Integer::sum);
            if (c.title() != null) titleSeen.computeIfAbsent(c.courseCode(), k -> new LinkedHashMap<>()).merge(c.title(), 1, Integer::sum);
            codeSeen.computeIfAbsent(c.courseCode(), k -> new LinkedHashMap<>())
                    .merge(c.codeAsTaken() == null ? c.courseCode() : c.codeAsTaken(), 1, Integer::sum);
            byStudent.computeIfAbsent(c.studentId(), k -> new ArrayList<>()).add(c);
        }
        Map<String, String> courseCodeAsTaken = new LinkedHashMap<>();
        for (String code : courses.keySet()) {
            courses.put(code, mostCommon(unitsSeen.get(code), courses.get(code)));
            courseTitle.put(code, mostCommon(titleSeen.get(code), courseTitle.get(code)));
            courseCodeAsTaken.put(code, mostCommon(codeSeen.get(code), code));
        }
        List<Sheets.ClassBand> classes = repo.classBands();
        List<Sheets.BroadsheetRow> rows = new ArrayList<>();
        BigDecimal gpaSum = BigDecimal.ZERO;
        long withGpa = 0;
        long passed = 0;
        long carrying = 0;
        long pendingSets = cells.stream().filter(c -> !COUNTED.contains(c.stage())).map(Sheets.BroadsheetCell::courseCode).distinct().count();
        /* V318: the live coverage — every cell a registration expects, and whether its mark is in yet (an outcome on the
           latest version of the score); by course column and by candidate, so the sheet is read as it fills */
        Map<String, long[]> courseCov = new LinkedHashMap<>();          // code → {expected, received}
        Map<String, UUID> courseSheet = new LinkedHashMap<>();
        Map<String, String> courseStage = new LinkedHashMap<>();
        for (Sheets.BroadsheetCell c : cells) {
            long[] cc = courseCov.computeIfAbsent(c.courseCode(), k -> new long[2]);
            cc[0]++;
            if (c.outcome() != null) cc[1]++;
            if (c.sheetId() != null) courseSheet.putIfAbsent(c.courseCode(), c.sheetId());
            courseStage.putIfAbsent(c.courseCode(), c.stage());
        }
        List<Sheets.BroadsheetMissing> missingCandidates = new ArrayList<>();
        for (Map.Entry<UUID, List<Sheets.BroadsheetCell>> e : byStudent.entrySet()) {
            List<Sheets.BroadsheetMark> marks = new ArrayList<>();
            int units = 0;
            int cur = 0;   // credit units registered this semester
            int cue = 0;   // credit units earned (passed) this semester
            BigDecimal points = BigDecimal.ZERO;
            int pending = 0;
            boolean failed = false;
            List<String> failedHere = new ArrayList<>();   // this sheet's failures, ABS included, by course code
            List<String> noResultHere = new ArrayList<>(); // V421: registered, and no result on a set past the Faculty Board
            List<String> heldHere = new ArrayList<>();     // V422: held for the Senate on a set past the Faculty Board
            Sheets.BroadsheetCell first = e.getValue().getFirst();
            for (String code : courses.keySet()) {
                Sheets.BroadsheetCell c = e.getValue().stream().filter(x -> x.courseCode().equals(code)).findFirst().orElse(null);
                if (c == null) {
                    marks.add(new Sheets.BroadsheetMark(code, "NOT_REGISTERED", null, null, null, null, false, null));
                    continue;
                }
                cur += c.units();   // registered: the student has a cell for this course
                boolean past = COUNTED.contains(c.stage());
                boolean counted = past && "GRADED".equals(c.outcome()) && c.points() != null;
                // V421: no mark and no outcome is NO RESULT (NR) — never an absence, an F or a course owed. A sheet cannot
                // leave the lecturer with a blank (I-RES-4), so a blank on a set past the Faculty Board is a student who was never
                // on that sheet (a registration migrated without its results, or added after); still in the chain, or with no set
                // yet, it is a mark not yet entered. Neither is counted.
                boolean noResult = !counted && c.outcome() == null && c.total() == null;
                // V422: withheld, incomplete and malpractice are held for the Senate — never counted, never owed, never an F
                // before the Senate decides (its decision comes as an amendment); an exemption is neither counted nor owed
                boolean held = c.outcome() != null && HELD.contains(c.outcome());   // List.of refuses a null in contains
                boolean exempted = "EXEMPTED".equals(c.outcome());
                // marked absent: the candidate did not sit — an F, recorded ABS, and the course is owed. A score still in the
                // chain is not an absence; it is pending, shown as not yet counted.
                boolean absent = !counted && "ABSENT".equals(c.outcome());
                if (noResult) {
                    if (past) {
                        noResultHere.add(code);
                    } else {
                        pending++;
                    }
                } else if (held) {
                    if (past) {
                        heldHere.add(code);
                    } else {
                        pending++;
                    }
                } else if (exempted) {
                    // neither counted nor owed, and nothing waits on it
                } else if (counted) {
                    units += c.units();
                    points = points.add(c.points().multiply(BigDecimal.valueOf(c.units())));
                    if (c.points().signum() == 0) {
                        failed = true;
                        failedHere.add(code);
                    } else {
                        cue += c.units();   // earned: passed with points
                    }
                } else if (absent) {
                    units += c.units();
                    failed = true;
                    failedHere.add(code);
                } else {
                    pending++;
                }
                // a score still in the chain is carried with its figures so the sheet can show it as not yet counted
                if (noResult) {
                    marks.add(new Sheets.BroadsheetMark(code, c.stage(), null, null, null, "NO_RESULT", false, c.units()));
                } else if (held || exempted) {
                    marks.add(new Sheets.BroadsheetMark(code, c.stage(), null, null, null, c.outcome(), false, c.units()));
                } else {
                    marks.add(new Sheets.BroadsheetMark(code, c.stage(), absent ? null : c.total(), absent ? "F" : c.grade(),
                            absent ? BigDecimal.ZERO : c.points(), absent ? "ABSENT" : c.outcome(), counted || absent, c.units()));
                }
            }
            /* V789's review (C11): a failure on this sheet of a course a transfer for academic underperformance cleared as of this period
               (a whole-course line, the sheet at or after the transfer's effective period and in or after the session the course was
               cleared in: carryovers_at's own rule) is not owed — no CO: for it in the remark and no "Carryover" standing for it alone.
               The mark, the F, the units and the GPA stay exactly as they are */
            if (!failedHere.isEmpty()) {
                java.util.Set<String> clearedHere = repo.clearedAsOf(e.getKey(), session, sem, failedHere);
                if (!clearedHere.isEmpty()) {
                    failedHere.removeIf(clearedHere::contains);
                    failed = !failedHere.isEmpty();
                }
            }
            BigDecimal gpa = units == 0 ? null : points.divide(BigDecimal.valueOf(units), 2, RoundingMode.HALF_UP);
            // a semester with a result missing (V421) or held for the Senate (V422) is incomplete: never a pass, and nothing is
            // pronounced on it
            boolean incomplete = !noResultHere.isEmpty() || !heldHere.isEmpty();
            String standing = failed ? "Carryover" : incomplete ? "Incomplete" : gpa == null ? "Pending" : "Pass";
            if (gpa != null) {
                gpaSum = gpaSum.add(gpa);
                withGpa++;
                if (failed) {
                    carrying++;
                } else if (!incomplete) {
                    passed++;
                }
            }
            Sheets.Cumulative cum = repo.cumulative(e.getKey(), session, sem);
            /* the CARRYOVER COLUMN is a carryover the student BROUGHT IN from an earlier period AND is
               re-writing this semester — one they now pass or fail again. Courses owed but not re-taken
               this semester stay in the remark, not the column. (Hidden entirely at 100 level in the UI.) */
            java.util.Set<String> writtenThisSheet = marks.stream()
                    .filter(m -> !"NOT_REGISTERED".equals(m.stage()))
                    .map(Sheets.BroadsheetMark::courseCode).collect(java.util.stream.Collectors.toSet());
            List<String> carry = repo.carryoversAt(e.getKey(), session, sem, false).stream()
                    .filter(writtenThisSheet::contains).toList();
            /* the REMARK is what the student owes AS OF this sheet: prior unpassed carryovers plus this
               semester's failures — scoped to this period, so a level not yet reached never appears. A
               course with no result on a counted set is not owed: it is named apart (NR:) until its
               result is uploaded. */
            List<String> owed = new java.util.ArrayList<>(repo.carryoversAt(e.getKey(), session, sem, true));
            for (String f : failedHere) if (!owed.contains(f)) owed.add(f);
            boolean anyUnreleased = marks.stream().anyMatch(m -> !"NOT_REGISTERED".equals(m.stage()) && !COUNTED.contains(m.stage()));
            /* the REMARK reads as the Senate's sheet reads: TO GO ON PROBATION when the CGPA is under 1.0; CO: for
               every core course owed (a prior carryover, or failed or absent on this sheet); Fail: for an elective
               failed; NR: for a course with no result; HELD: for one held for the Senate; PASS when nothing is owed, missing or
               held; PENDING only while a set is still in the chain and nothing is owed. V689: an elective is judged for the
               student as the carry-overs judge it (the programme's basis on the registration, else its structure, else the
               course's kind) — a failed elective is an F, never CO */
            java.util.Set<String> electives = repo.electivesFor(e.getKey(), owed);
            List<String> coreOwed = owed.stream().filter(x -> !electives.contains(x)).sorted().toList();
            List<String> electiveOwed = owed.stream().filter(electives::contains).sorted().toList();
            List<String> parts = new ArrayList<>();
            if (!coreOwed.isEmpty()) parts.add("CO: " + String.join(", ", coreOwed));
            if (!electiveOwed.isEmpty()) parts.add("Fail: " + String.join(", ", electiveOwed));
            // V421: NR: for every course with no result on a set past the Faculty Board — not owed, not counted
            if (!noResultHere.isEmpty()) parts.add("NR: " + String.join(", ", noResultHere.stream().sorted().toList()));
            // V422: HELD: for every course held for the Senate (withheld, incomplete, malpractice) — not owed, not counted
            if (!heldHere.isEmpty()) parts.add("HELD: " + String.join(", ", heldHere.stream().sorted().toList()));
            /* Senate's rule (V246, assessment.standing_of), said after the courses owed: TO GO ON PROBATION at 100 level
               second semester, or at a first semester from 200 level, with the CGPA under 1.0; ADVISED TO WITHDRAW at a
               second semester from 200 level still under 1.0 after that level's first semester was. A Direct Entry
               student's 200 level first semester has no standing to judge, so their second is probation, not withdrawal. */
            boolean deAt200 = "DIRECT_ENTRY".equals(first.entryMode()) && level == 200;
            // V421, V422: nothing is pronounced on a semester with a result missing or held — the student's standing waits for it.
            // V756: the Summer has no standing of its own (assessment.standing_of says nothing for a semester 3); a third semester that is
            // not the Summer (CCE, postgraduate, a session with no Summer) ends its year, read by the end-of-year (second-semester) rule
            // as assessment.student_standing reads it
            int standingSem = sem == 3 && !summer ? 2 : sem;
            String pronounced = cum.cgpa() == null || incomplete ? null : repo.standingOf(level, standingSem, cum.cgpa(), cum.prevCgpa(), deAt200);
            if ("PROBATION".equals(pronounced)) parts.add("TO GO ON PROBATION");
            if ("ADVISED_TO_WITHDRAW".equals(pronounced)) parts.add("ADVISED TO WITHDRAW");
            String remarks = !parts.isEmpty() ? String.join(" · ", parts)
                    : anyUnreleased ? "PENDING"
                    : "PASS";
            int recd = (int) e.getValue().stream().filter(c -> c.outcome() != null).count();
            int miss = e.getValue().size() - recd;
            if (miss > 0) {
                missingCandidates.add(new Sheets.BroadsheetMissing(e.getKey(), first.number(), first.surname() + ", " + first.otherNames(),
                        e.getValue().stream().filter(c -> c.outcome() == null).map(Sheets.BroadsheetCell::courseCode).sorted().toList()));
            }
            rows.add(new Sheets.BroadsheetRow(e.getKey(), first.number(), first.surname() + ", " + first.otherNames(), marks, units,
                    cur, cue, points, gpa, pending, standing, cum.tcr(), cum.tce(), cum.twgp(), cum.cgpa(), cum.prevCgpa(), carry, remarks, first.entryMode(),
                    recd, miss));
        }
        /* a student in the class with no approved registration for the semester is on the sheet with every course
           empty, no current figures, and the remark DID NOT REGISTER FOR THIS SEMESTER; the summary counts them as
           not registered, never as absent, and nothing is pronounced on them */
        for (ResultsRepository.ClassMember m : repo.unregistered(prog, level, session, sem, stream)) {
            if (byStudent.containsKey(m.studentId())) continue;
            List<Sheets.BroadsheetMark> marks = courses.keySet().stream()
                    .map(code -> new Sheets.BroadsheetMark(code, "NOT_REGISTERED", null, null, null, null, false, null)).toList();
            Sheets.Cumulative cum = repo.cumulative(m.studentId(), session, sem);
            rows.add(new Sheets.BroadsheetRow(m.studentId(), m.number(), m.surname() + ", " + m.otherNames(), marks, 0, 0, 0, BigDecimal.ZERO, null, 0,
                    "Not registered", cum.tcr(), cum.tce(), cum.twgp(), cum.cgpa(), cum.prevCgpa(), List.of(), "DID NOT REGISTER FOR THIS SEMESTER", m.entryMode(),
                    0, 0));
        }
        rows.sort(java.util.Comparator.comparing(Sheets.BroadsheetRow::name, String.CASE_INSENSITIVE_ORDER));
        BigDecimal mean = withGpa == 0 ? null : gpaSum.divide(BigDecimal.valueOf(withGpa), 2, RoundingMode.HALF_UP);
        List<Sheets.BroadsheetCourse> cs = courses.entrySet().stream().map(x -> new Sheets.BroadsheetCourse(x.getKey(), courseTitle.get(x.getKey()), x.getValue(), courseKind.get(x.getKey()), courseLevel.getOrDefault(x.getKey(), level),
                inProgramme.contains(x.getKey()), courseCodeAsTaken.get(x.getKey()), unitsSeen.get(x.getKey()).size() > 1)).toList();
        long cellsAll = cells.size();
        long cellsIn = cells.stream().filter(c -> c.outcome() != null).count();
        List<Sheets.BroadsheetCourseCoverage> courseCoverage = courseCov.entrySet().stream()
                .map(x -> new Sheets.BroadsheetCourseCoverage(x.getKey(), courseTitle.get(x.getKey()), courseSheet.get(x.getKey()), courseStage.get(x.getKey()),
                        x.getValue()[0], x.getValue()[1], x.getValue()[0] - x.getValue()[1])).toList();
        missingCandidates.sort(java.util.Comparator.comparing(Sheets.BroadsheetMissing::name, String.CASE_INSENSITIVE_ORDER));
        Sheets.BroadsheetCoverage coverage = new Sheets.BroadsheetCoverage(cellsAll, cellsIn, cellsAll - cellsIn,
                cellsAll == 0 ? 0 : (int) Math.round(100.0 * cellsIn / cellsAll),
                courseCoverage.stream().filter(x -> x.missing() == 0).count(), courseCoverage.size(),
                byStudent.size() - missingCandidates.size(),
                courseCoverage.stream().filter(x -> "PUBLISHED".equals(x.stage())).count(), courseCoverage, missingCandidates);
        return new Sheets.Broadsheet(prog, level, session, sem, cs, rows, mean, passed, carrying, pendingSets,
                repo.gradeBands("PG".equals(stream) ? "POSTGRADUATE" : "UNIVERSITY"), classes,
                repo.gradingInstrument("PG".equals(stream) ? "POSTGRADUATE" : "UNIVERSITY"), coverage, outside,   // V389: the School's scale on its broadsheet
                summer);
    }

    /* ── Senate: the schedule, and the minute that publishes (proto/part26 tSenate, tPublish) ── */

    @Transactional(readOnly = true)
    public Sheets.Senate senate(String session, int sem, String stream) {
        List<Sheets.SenateFaculty> f = repo.senateFaculties(session, sem, stream);
        long sets = f.stream().mapToLong(Sheets.SenateFaculty::sets).sum();
        long at = f.stream().mapToLong(Sheets.SenateFaculty::atSenate).sum();
        long pub = f.stream().mapToLong(Sheets.SenateFaculty::published).sum();
        long out = f.stream().mapToLong(Sheets.SenateFaculty::outstanding).sum();
        List<Sheets.SenateMinute> minutes = repo.senateMinutes(session, sem, stream);
        long cands = minutes.stream().mapToLong(Sheets.SenateMinute::candidates).sum();
        return new Sheets.Senate(session, sem, f, minutes, sets, at, pub, out, cands);
    }

    /**
     * The minute publishes every set waiting at Senate in the scope. Each set is
     * its own transaction: one the rules refuse (the same person took the
     * previous stage) is reported by name and does not hold the others.
     */
    public Map<String, Object> recordMinute(String session, int sem, String fac, String minute, String stream) {
        if (minute == null || minute.isBlank()) {
            throw new DomainRuleViolation("RES_MINUTE_REQUIRED", "A result reaches a student on the Senate minute that approved it, and none was cited.",
                    new DomainRuleViolation.Remedy("Cite the minute of the sitting that approved the results.", "Registrar"));
        }
        // V381: one stream's sets at a time — a CCE minute never publishes the full-time sets of the same session, nor the reverse
        List<UUID> waiting = eachInItsOwn.execute(status -> repo.sheetsAtSenate(session, sem, fac, stream));
        List<Map<String, Object>> published = new ArrayList<>();
        List<Map<String, Object>> refused = new ArrayList<>();
        for (UUID id : waiting == null ? List.<UUID>of() : waiting) {
            try {
                String stage = eachInItsOwn.execute(status -> repo.advance(id, null, minute.trim()));
                published.add(Map.of("id", id, "stage", stage == null ? "" : stage));
            } catch (RuntimeException refusedByTheRules) {
                String why = refusedByTheRules.getMessage() == null ? refusedByTheRules.getClass().getSimpleName() : refusedByTheRules.getMessage();
                refused.add(Map.of("id", id, "why", why.length() > 300 ? why.substring(0, 300) : why));
            }
        }
        return Map.of("session", session, "semester", sem, "stream", stream, "minute", minute.trim(), "published", published, "refused", refused);
    }
}
