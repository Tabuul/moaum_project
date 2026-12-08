package ng.edu.moaum.portal.finance;

import java.math.BigDecimal;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;

import ng.edu.moaum.portal.gst.GstPopulationKeeper;
import ng.edu.moaum.portal.shared.ClientAddress;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.NotFound;
import ng.edu.moaum.portal.shared.OfficeScope;
import ng.edu.moaum.portal.student.StudentReach;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * V811: the payment enquiry — the Finance Controller's over the College's faculties (held on the server, EnquiryFilters), the
 * Bursary's, the Students Account Officer's and Internal Audit's over the University. Every payment row of the five payers with its
 * status (finance.enquiry_base); the cards and breakdowns (finance.enquiry_summary); keyset pages over a set frozen at an as-of time, so
 * the exports read exactly the rows the filters match (finance.enquiry_rows; Excel up to 50,000 rows, PDF up to 5,000, never a part);
 * one payment's detail (its payer's faculty read first, then the student's reach); the outstanding enquiry (finance.outstanding_enquiry).
 * Nothing here writes a payment. Every query, figures, outstanding enquiry, detail and export is recorded with the filters as bounded and
 * the address (finance.enquiry_access); Internal Audit reads that log.
 */
@RestController
class PaymentEnquiryController {

    static final String READERS = "hasAnyAuthority('OFFICE_bursar','OFFICE_studentaccounts','OFFICE_financecontroller','OFFICE_audit','OFFICE_deputyaudit','OFFICE_super')";
    static final String AUDITORS = "hasAnyAuthority('OFFICE_audit','OFFICE_deputyaudit','OFFICE_super')";
    /** the most rows an export may hold: an Excel workbook, a printed (PDF) report */
    static final long XLSX_MAX = 50_000;
    static final long PDF_MAX = 5_000;

    private final JdbcClient jdbc;
    private final EnquiryFilters filters;
    private final EnquiryAccessLog log;
    private final OfficeScope scope;
    private final StudentReach reach;
    private final GstPopulationKeeper gst;
    private final ObjectMapper json;
    /** the reads of a request, read-only, in a transaction of their own — the use is recorded after it, never inside it (V813) */
    private final TransactionTemplate reads;

    PaymentEnquiryController(JdbcClient jdbc, EnquiryFilters filters, EnquiryAccessLog log, OfficeScope scope, StudentReach reach,
                             GstPopulationKeeper gst, ObjectMapper json, PlatformTransactionManager transactions) {
        this.reads = new TransactionTemplate(transactions);
        this.reads.setReadOnly(true);
        this.jdbc = jdbc;
        this.filters = filters;
        this.log = log;
        this.scope = scope;
        this.reach = reach;
        this.gst = gst;
        this.json = json;
    }

    private String f(EnquiryFilters.Applied a) {
        return json.writeValueAsString(a.filters());
    }

    /** an as-of time sent back by the screen (the first page's), or now on the first page */
    private String asOf(String given) {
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

    private static String format(String export) {
        if (export == null || export.isBlank()) return null;
        String x = export.trim().toUpperCase(Locale.ROOT);
        if (!x.equals("XLSX") && !x.equals("PDF")) {
            throw new DomainRuleViolation("ENQUIRY_EXPORT_FORMAT", "An export is an Excel workbook (XLSX) or a PDF.");
        }
        return x;
    }

    private static void refuseTooLarge(long match, String format) {
        long max = "PDF".equals(format) ? PDF_MAX : XLSX_MAX;
        if (match > max) {
            throw new DomainRuleViolation("ENQUIRY_EXPORT_TOO_LARGE", String.format(Locale.ROOT, "%,d payments match; narrow the filters to %,d or fewer for %s.",
                    match, max, "PDF".equals(format) ? "a PDF" : "an Excel workbook"),
                    new DomainRuleViolation.Remedy("Choose a shorter date range, a session, a department or a category, then export again.", "You"));
        }
    }

    /** a use recorded after the read (finance.enquiry_access): what kind, the filters as bounded, the rows, the payment, the export */
    record Use(String kind, Map<String, Object> filters, long rows, String reference, UUID export, String format) { }

    /** what a read answers, and the use to record once it is done */
    record Read(Map<String, Object> out, Use use) { }

    /** the reads of a request, in one read-only transaction of their own; the use is recorded after it ends (one connection at a time) */
    private Map<String, Object> answered(Read r, HttpServletRequest request, String idKey) {
        if (r.use() != null) {
            UUID id = log.record(r.use().kind(), r.use().filters(), r.use().rows(), r.use().reference(), r.use().export(), r.use().format(),
                    ClientAddress.of(request));
            if (idKey != null && id != null) {
                r.out().put(idKey, id);
            }
        }
        return r.out();
    }

    /** the use a later page continues: the person's own first page of the same kind, filters, time and order (V813: the review of
     *  V811 — a later page that named nothing was never recorded) */
    private void continues(String kind, UUID id, boolean byExport, Map<String, Object> logged) {
        boolean ok = id != null && Boolean.TRUE.equals(jdbc.sql("""
                SELECT EXISTS (SELECT 1 FROM finance.enquiry_access
                                WHERE (CASE WHEN :x THEN export_id ELSE id END) = :i AND kind = :k AND filters = CAST(:f AS jsonb)
                                  AND person_id = nullif(current_setting('moaum.actor_id', true), '')::uuid)
                """).param("x", byExport).param("i", id).param("k", kind).param("f", json.writeValueAsString(logged)).query(Boolean.class).single());
        if (!ok) {
            throw new DomainRuleViolation(byExport ? "ENQUIRY_EXPORT_UNKNOWN" : "ENQUIRY_PAGE",
                    byExport ? "That export was not begun by you with these filters; begin it again."
                             : "A later page continues the first page of the same enquiry; search again.");
        }
    }

    /* ── the choices of the filter bar ── */

    @GetMapping("/api/v1/finance/enquiry/options")
    @PreAuthorize(READERS)
    @Transactional(readOnly = true)
    Map<String, Object> options() {
        boolean college = scope.actingCollegeOffice();
        String[] own = college ? scope.actingCollegeFaculties().toArray(String[]::new) : null;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("college", college);
        out.put("collegeFaculties", own == null ? List.of() : List.of(own));
        out.put("currentSession", jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null));
        out.put("sessions", jdbc.sql("SELECT name FROM policy.academic_session ORDER BY name DESC").query(String.class).list());
        out.put("faculties", jdbc.sql("SELECT code, name FROM ref.faculty WHERE (CAST(:own AS text[]) IS NULL OR code = ANY (CAST(:own AS text[]))) ORDER BY name")
                .param("own", own, Types.ARRAY).query().listOfRows());
        out.put("departments", jdbc.sql("SELECT code, name, faculty_code FROM ref.department WHERE (CAST(:own AS text[]) IS NULL OR faculty_code = ANY (CAST(:own AS text[]))) ORDER BY name")
                .param("own", own, Types.ARRAY).query().listOfRows());
        out.put("programmes", jdbc.sql("""
                SELECT code, name, faculty_code, dept_code FROM ref.programme
                 WHERE NOT archived AND (CAST(:own AS text[]) IS NULL OR faculty_code = ANY (CAST(:own AS text[]))) ORDER BY name
                """).param("own", own, Types.ARRAY).query().listOfRows());
        out.put("cohorts", jdbc.sql("""
                SELECT b.id, b.code, b.name, b.programme_code, b.status, b.entry_session, b.level
                  FROM college.batch b JOIN ref.programme p ON p.code = b.programme_code
                 WHERE b.status <> 'ARCHIVED' AND (CAST(:own AS text[]) IS NULL OR p.faculty_code = ANY (CAST(:own AS text[])))
                 ORDER BY b.programme_code, b.entry_session DESC, b.code
                """).param("own", own, Types.ARRAY).query().listOfRows());
        // the categories as the Bursary configured them (never a list of our own), whether each keeps an obligation the outstanding enquiry reads
        List<Map<String, Object>> cats = jdbc.sql("""
                SELECT c.code, c.label, c.purpose, c.revenue, c.ord FROM finance.payment_category c WHERE c.active ORDER BY c.ord, c.code
                """).query().listOfRows();
        for (Map<String, Object> c : cats) {
            c.put("obligation", EnquiryFilters.OBLIGATIONS.contains(String.valueOf(c.get("code"))));
        }
        out.put("categories", cats);
        out.put("purposes", jdbc.sql("SELECT code, label FROM finance.payment_purpose WHERE active ORDER BY ord, code").query().listOfRows());
        out.put("statuses", EnquiryFilters.STATUSES);
        out.put("sources", EnquiryFilters.SOURCES);
        out.put("channels", jdbc.sql("""
                SELECT channel FROM finance.payment_reference WHERE confirmed_at IS NOT NULL AND archived_at IS NULL AND channel IS NOT NULL GROUP BY channel
                UNION SELECT channel FROM admissions.fee_reference WHERE confirmed_at IS NOT NULL AND channel IS NOT NULL GROUP BY channel
                ORDER BY 1
                """).query(String.class).list());
        List<String> gateways = new ArrayList<>(jdbc.sql("""
                SELECT gateway FROM finance.gateway_event WHERE outcome IN ('SETTLED', 'ALREADY_SETTLED') GROUP BY gateway
                UNION SELECT gateway FROM finance.gateway_attempt GROUP BY gateway ORDER BY 1
                """).query(String.class).list());
        gateways.addAll(EnquiryFilters.BUCKETS);
        out.put("gateways", gateways);
        out.put("studentStatuses", jdbc.sql("SELECT DISTINCT status FROM people.student WHERE status IS NOT NULL ORDER BY 1").query(String.class).list());
        out.put("levels", List.of(100, 200, 300, 400, 500, 600, 700, 800, 900));
        out.put("exportLimits", Map.of("xlsx", XLSX_MAX, "pdf", PDF_MAX));
        Map<String, Object> applied = new LinkedHashMap<>();
        applied.put("college", college);
        if (college) applied.put("facs", List.of(own));
        out.put("applied", applied);
        return out;
    }

    /* ── the payments: keyset pages over the set as it stood at the first page ── */

    @GetMapping("/api/v1/finance/enquiry/payments")
    @PreAuthorize(READERS)
    Map<String, Object> payments(@RequestParam MultiValueMap<String, String> params, @RequestParam(required = false) String sort,
                                 @RequestParam(required = false) String after, @RequestParam(required = false) String asOf,
                                 @RequestParam(required = false) Integer limit, @RequestParam(required = false) String export,
                                 @RequestParam(required = false) UUID exportId, @RequestParam(required = false) UUID queryId,
                                 HttpServletRequest request) {
        Read r = reads.execute(t -> paymentsRead(params, sort, after, asOf, limit, export, exportId, queryId));
        return answered(r, request, r.use() != null && "QUERY".equals(r.use().kind()) ? "queryId" : null);
    }

    private Read paymentsRead(MultiValueMap<String, String> params, String sort, String after, String asOf, Integer limit, String export,
                              UUID exportId, UUID queryId) {
        EnquiryFilters.Applied a = filters.build(params, true);
        String fmt = format(export);
        String s = sort == null || sort.isBlank() ? "date_desc" : sort.trim().toLowerCase(Locale.ROOT);
        if (!List.of("date_desc", "date_asc", "amount_desc", "amount_asc").contains(s)) {
            throw new DomainRuleViolation("ENQUIRY_SORT", "The results are sorted by date or by amount.");
        }
        BigDecimal afterKey = null;
        UUID afterId = null;
        if (after != null && !after.isBlank()) {
            String[] parts = after.split("\\|");
            try {
                afterKey = new BigDecimal(parts[0]);
                afterId = UUID.fromString(parts[1]);
            } catch (RuntimeException e) {
                throw new DomainRuleViolation("ENQUIRY_PAGE", "That page is not one the portal gave.");
            }
            if (asOf == null || asOf.isBlank()) {
                throw new DomainRuleViolation("ENQUIRY_PAGE", "A later page carries the time of the first.");
            }
        }
        if (exportId != null && afterId == null) {
            throw new DomainRuleViolation("ENQUIRY_PAGE", "An export's later page carries the last row read.");
        }
        boolean first = afterId == null;
        String at = asOf(asOf);
        // what is recorded and what a later page must match: the filters as bounded, the time and the order
        Map<String, Object> logged = new LinkedHashMap<>(a.describe());
        logged.put("asOf", at);
        logged.put("sort", s);
        if (!first) {
            if (exportId != null) continues("EXPORT", exportId, true, logged);
            else continues("QUERY", queryId, false, logged);
        }
        // an export's pages may be large; a query's never
        boolean exporting = (first && fmt != null) || exportId != null;
        int lim = Math.max(1, Math.min(limit == null ? (exporting ? 1000 : 50) : limit, exporting ? 5000 : 200));
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT x.* FROM finance.enquiry_rows(CAST(:f AS jsonb), CAST(:at AS timestamptz), :s, CAST(:ak AS numeric), CAST(:aid AS uuid), :lim, :cnt) x
                """).param("f", f(a)).param("at", at).param("s", s).param("ak", afterKey, Types.NUMERIC).param("aid", afterId, Types.OTHER)
                .param("lim", lim).param("cnt", first).query().listOfRows();
        Long match = null;
        Object total = null;
        if (first) {
            match = rows.isEmpty() ? 0L : ((Number) rows.getFirst().get("match_count")).longValue();
            total = rows.isEmpty() ? BigDecimal.ZERO : rows.getFirst().get("match_total");
        }
        for (Map<String, Object> r : rows) {
            r.remove("match_count");
            r.remove("match_total");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", rows);
        out.put("matchCount", match);
        out.put("matchTotal", total);
        Map<String, Object> last = rows.isEmpty() ? null : rows.getLast();
        out.put("next", rows.size() < lim || last == null ? null : ((BigDecimal) last.get("sort_key")).toPlainString() + "|" + last.get("payment_id"));
        out.put("asOf", at);
        out.put("sort", s);
        out.put("limit", lim);
        out.put("applied", a.describe());
        // recorded once: a query on its first page, an export on its first page with the rows it holds; a later page continues one
        Use use = null;
        if (first && fmt != null) {
            refuseTooLarge(match, fmt);
            UUID started = UUID.randomUUID();
            out.put("exportId", started);
            use = new Use("EXPORT", logged, match, null, started, fmt);
        } else if (first) {
            use = new Use("QUERY", logged, match, null, null, null);
        }
        if (exportId != null) out.put("exportId", exportId);
        if (!first && queryId != null) out.put("queryId", queryId);
        return new Read(out, use);
    }

    /* ── the cards and the charts ── */

    @GetMapping("/api/v1/finance/enquiry/summary")
    @PreAuthorize(READERS)
    Map<String, Object> summary(@RequestParam MultiValueMap<String, String> params, @RequestParam(required = false) String asOf, HttpServletRequest request) {
        // the GST population kept up to date before the read (it writes, in a transaction of its own), as the GST desk does
        String[] gstSession = reads.execute(t -> {
            EnquiryFilters.Applied a = filters.build(params, true);
            List<String> cats = a.list("cats");
            if (cats.size() != 1 || !List.of("GST", "EPS").contains(cats.getFirst())) return null;
            String session = a.text("session") != null ? a.text("session")
                    : jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
            return new String[] {session, a.filters().get("semester") instanceof Integer i ? String.valueOf(i) : null};
        });
        if (gstSession != null) {
            gst.ensure(gstSession[0], gstSession[1] == null ? null : Integer.valueOf(gstSession[1]), false);
        }
        Read r = reads.execute(t -> summaryRead(params, asOf));
        return answered(r, request, null);
    }

    private Read summaryRead(MultiValueMap<String, String> params, String asOf) {
        EnquiryFilters.Applied a = filters.build(params, true);
        String at = asOf(asOf);
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT s.*,
                       CASE s.dim WHEN 'DEPARTMENT' THEN (SELECT d.name FROM ref.department d WHERE d.code = s.key)
                                  WHEN 'PROGRAMME' THEN (SELECT p.name FROM ref.programme p WHERE p.code = s.key)
                                  WHEN 'CATEGORY' THEN (SELECT c.label FROM finance.payment_category c WHERE c.code = s.key)
                                  WHEN 'COHORT' THEN (SELECT b.code || ' · ' || b.name FROM college.batch b WHERE b.id::text = s.key) END AS label
                  FROM finance.enquiry_summary(CAST(:f AS jsonb), CAST(:at AS timestamptz)) s
                """).param("f", f(a)).param("at", at).query().listOfRows();
        Map<String, Object> cards = new LinkedHashMap<>();
        Map<String, List<Map<String, Object>>> by = new LinkedHashMap<>();
        Map<String, Object> payers = new LinkedHashMap<>(Map.of("STUDENT", 0L, "APPLICANT", 0L));
        for (Map<String, Object> r : rows) {
            String dim = (String) r.get("dim");
            if ("ALL".equals(dim)) {
                cards.putAll(r);
                cards.remove("dim");
                cards.remove("key");
                cards.remove("label");
            } else if ("PAYERS".equals(dim)) {
                payers.put(String.valueOf(r.get("key")), r.get("n"));
            } else {
                by.computeIfAbsent(dim, k -> new ArrayList<>()).add(r);
            }
        }
        if (cards.isEmpty()) {
            for (String k : List.of("n", "ok", "pending", "expired", "superseded", "reversed_n", "refunded_n")) cards.put(k, 0L);
            for (String k : List.of("received", "refunded", "net_refunded", "reversed", "wallet", "carried", "untied_refunds", "funders")) cards.put(k, BigDecimal.ZERO);
        }
        BigDecimal received = new BigDecimal(String.valueOf(cards.get("received")));
        BigDecimal netRefunded = new BigDecimal(String.valueOf(cards.get("net_refunded")));
        // V813: refunds paid that name no source payment leave the money received too
        BigDecimal untied = new BigDecimal(String.valueOf(cards.getOrDefault("untied_refunds", BigDecimal.ZERO)));
        cards.put("net", received.subtract(netRefunded).subtract(untied));
        cards.put("students_paid", payers.get("STUDENT"));
        cards.put("applicants_paid", payers.get("APPLICANT"));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cards", cards);
        out.put("by", by);
        out.put("yetToPay", yetToPay(a));
        out.put("asOf", at);
        out.put("applied", a.describe());
        return new Read(out, new Use("SUMMARY", a.describe(), ((Number) cards.get("n")).longValue(), null, null, null));
    }

    /** "students yet to pay" can be counted only against an obligation: one category that keeps one, read by the outstanding enquiry
     *  (the GST population is kept up to date before the read by the caller) */
    private Map<String, Object> yetToPay(EnquiryFilters.Applied a) {
        List<String> cats = a.list("cats");
        Map<String, Object> y = new LinkedHashMap<>();
        if (cats.size() != 1 || !EnquiryFilters.OBLIGATIONS.contains(cats.getFirst())) {
            y.put("available", false);
            y.put("reason", cats.size() == 1
                    ? "Payments only — no expected obligation is kept for this category, so 'yet to pay' cannot be counted."
                    : "Choose one category that keeps an obligation (school fees, GST, SIWES, Summer, acceptance, transfer, hostel) to count who is yet to pay.");
            return y;
        }
        String category = cats.getFirst();
        String session = a.text("session");
        Integer semester = a.filters().get("semester") instanceof Integer i ? i : null;
        if (!"SCHOOL_FEES".equals(category) && session == null) {
            session = jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
        }
        Map<String, Object> c = jdbc.sql("""
                SELECT count(*) FILTER (WHERE o.status = 'NOT_PAID') AS not_paid, count(*) FILTER (WHERE o.status = 'PART_PAID') AS part_paid,
                       count(*) FILTER (WHERE o.status = 'PENDING') AS pending, coalesce(sum(o.balance), 0) AS balance
                  FROM finance.outstanding_enquiry(:c, :s, :m, CAST(:f AS jsonb)) o
                """).param("c", category).param("s", session, Types.VARCHAR).param("m", semester, Types.INTEGER).param("f", f(a)).query().singleRow();
        y.put("available", true);
        y.put("category", category);
        y.put("session", session);
        y.putAll(c);
        y.put("owing", ((Number) c.get("not_paid")).longValue() + ((Number) c.get("part_paid")).longValue());
        return y;
    }

    /* ── one payment ── */

    @GetMapping("/api/v1/finance/enquiry/payments/{reference}")
    @PreAuthorize(READERS)
    Map<String, Object> detail(@PathVariable String reference, HttpServletRequest request) {
        Read r = reads.execute(t -> detailRead(reference));
        return answered(r, request, null);
    }

    private Read detailRead(String reference) {
        String ref = reference == null ? "" : reference.trim().toUpperCase(Locale.ROOT);
        if (ref.isEmpty() || ref.length() > 80) {
            throw new NotFound("payment", reference);
        }
        Map<String, Object> payer = jdbc.sql("SELECT * FROM finance.enquiry_payer(:r)").param("r", ref).query().listOfRows().stream().findFirst()
                .orElseThrow(() -> new NotFound("payment", ref));
        // the payer's faculty first: a College office reads its College's payments alone — a payer of no faculty the portal knows
        // (an applicant to another programme, JUPEB, a postgraduate applicant with no programme) is not the College's
        if (scope.actingCollegeOffice()) {
            String fac = (String) payer.get("faculty_code");
            if (fac == null || scope.actingCollegeFaculties().stream().noneMatch(fac::equalsIgnoreCase)) {
                throw new AccessDeniedException("This payment is outside the College; this office reads the College's payments alone.");
            }
        }
        if (payer.get("student_id") instanceof UUID student) {
            reach.check(student);
        }
        String d = jdbc.sql("SELECT finance.enquiry_detail(:r)::text").param("r", ref).query(String.class).optional().orElse(null);
        if (d == null) {
            throw new NotFound("payment", ref);
        }
        Map<String, Object> out = new LinkedHashMap<>(json.readValue(d, new TypeReference<Map<String, Object>>() { }));
        Map<String, Object> applied = new LinkedHashMap<>();
        applied.put("ref", ref);
        applied.put("college", scope.actingCollegeOffice());
        if (scope.actingCollegeOffice()) {
            applied.put("facs", scope.actingCollegeFaculties());
        }
        out.put("applied", applied);
        return new Read(out, new Use("DETAIL", applied, 1, ref, null, null));
    }

    /* ── what is owed against what is paid ── */

    @GetMapping("/api/v1/finance/enquiry/outstanding")
    @PreAuthorize(READERS)
    Map<String, Object> outstanding(@RequestParam MultiValueMap<String, String> params, @RequestParam(required = false) String category,
                                    @RequestParam(required = false) String state, @RequestParam(defaultValue = "1") int page,
                                    @RequestParam(required = false) Integer size, @RequestParam(required = false) String export,
                                    @RequestParam(required = false) UUID exportId, HttpServletRequest request) {
        String c = category == null ? "" : category.trim().toUpperCase(Locale.ROOT);
        // the GST population kept up to date before the read (it writes, in a transaction of its own), as the GST desk does
        Object keptAt = null;
        if ("GST".equals(c) || "EPS".equals(c)) {
            String[] gs = reads.execute(t -> {
                EnquiryFilters.Applied a = filters.build(params, false);
                String session = a.text("session") != null ? a.text("session")
                        : jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
                return new String[] {session, a.filters().get("semester") instanceof Integer i ? String.valueOf(i) : null};
            });
            keptAt = gst.ensure(gs[0], gs[1] == null ? null : Integer.valueOf(gs[1]), false);
        }
        Object kept = keptAt;
        Read r = reads.execute(t -> outstandingRead(params, c, state, page, size, export, exportId, kept));
        return answered(r, request, null);
    }

    private Read outstandingRead(MultiValueMap<String, String> params, String c, String state, int page, Integer size, String export, UUID exportId,
                                 Object keptAt) {
        List<Map<String, Object>> paymentsOnly = jdbc.sql("""
                SELECT code, label FROM finance.payment_category WHERE active AND revenue AND NOT (code = ANY (CAST(:o AS text[]))) ORDER BY ord, code
                """).param("o", EnquiryFilters.OBLIGATIONS.toArray(String[]::new), Types.ARRAY).query().listOfRows();
        if (!EnquiryFilters.OBLIGATIONS.contains(c)) {
            throw new DomainRuleViolation("ENQUIRY_NO_OBLIGATION", "No expected obligation is kept for " + (c.isEmpty() ? "that category" : c)
                    + "; only its payments can be read, so 'yet to pay' cannot be counted.",
                    new DomainRuleViolation.Remedy("Choose school fees, GST, SIWES, Summer, acceptance, transfer or hostel; read the category's payments on Payment enquiry.", "You"));
        }
        String st = state == null || state.isBlank() ? null : state.trim().toUpperCase(Locale.ROOT);
        if (st != null && !List.of("NOT_STATED", "NO_CHARGE", "PAID", "PART_PAID", "PENDING", "NOT_PAID").contains(st)) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "The filter state is not one the outstanding enquiry reads.");
        }
        EnquiryFilters.Applied a = filters.build(params, false);
        String fmt = format(export);
        int pg = Math.max(1, page);
        Map<String, Object> logged = new LinkedHashMap<>(a.describe());
        logged.put("category", c);
        logged.put("state", st);
        if (exportId != null) {
            continues("EXPORT", exportId, true, logged);   // V813: an export's later page continues the person's own export of these filters
        }
        boolean exporting = (fmt != null && exportId == null && pg == 1) || exportId != null;
        int sz = Math.max(1, Math.min(size == null ? (exporting ? 1000 : 50) : size, exporting ? 5000 : 200));
        String session = a.text("session");
        Integer semester = a.filters().get("semester") instanceof Integer i ? i : null;
        if (!"SCHOOL_FEES".equals(c) && session == null) {
            session = jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
        }
        Map<String, Object> r = jdbc.sql("""
                WITH o AS MATERIALIZED (SELECT * FROM finance.outstanding_enquiry(:c, :s, :m, CAST(:f AS jsonb)))
                SELECT (SELECT coalesce(json_agg(t ORDER BY t.status), '[]'::json)
                          FROM (SELECT o.status, count(*) AS n, coalesce(sum(o.expected), 0) AS expected, coalesce(sum(o.paid), 0) AS paid,
                                       coalesce(sum(o.balance), 0) AS balance, count(*) FILTER (WHERE o.pending) AS pending
                                  FROM o GROUP BY o.status) t)::text AS totals,
                       (SELECT count(*) FROM o WHERE CAST(:st AS text) IS NULL OR o.status = CAST(:st AS text)) AS match_count,
                       (SELECT coalesce(json_agg(DISTINCT o.session), '[]'::json) FROM o)::text AS sessions,
                       (SELECT coalesce(json_agg(x), '[]'::json)
                          FROM (SELECT o.*, fa.name AS faculty, d.name AS department, p.name AS programme
                                  FROM o LEFT JOIN ref.faculty fa ON fa.code = o.faculty_code LEFT JOIN ref.department d ON d.code = o.dept_code
                                  LEFT JOIN ref.programme p ON p.code = o.programme_code
                                 WHERE CAST(:st AS text) IS NULL OR o.status = CAST(:st AS text)
                                 ORDER BY o.surname, o.other_names, o.person_id
                                 LIMIT :lim OFFSET :off) x)::text AS rows
                """).param("c", c).param("s", session, Types.VARCHAR).param("m", semester, Types.INTEGER).param("f", f(a))
                .param("st", st, Types.VARCHAR).param("lim", sz).param("off", (long) (pg - 1) * sz).query().singleRow();
        long match = ((Number) r.get("match_count")).longValue();
        Map<String, Object> out = new LinkedHashMap<>();
        UUID exportStarted = null;
        if (fmt != null && exportId == null) {
            if (pg != 1) throw new DomainRuleViolation("ENQUIRY_PAGE", "An export begins on the first page.");
            refuseTooLarge(match, fmt);
            exportStarted = UUID.randomUUID();
        }
        out.put("category", c);
        out.put("session", session);
        out.put("semester", semester);
        out.put("sessionsRead", json.readValue((String) r.get("sessions"), new TypeReference<List<Object>>() { }));
        out.put("totals", json.readValue((String) r.get("totals"), new TypeReference<List<Map<String, Object>>>() { }));
        out.put("matchCount", match);
        out.put("rows", json.readValue((String) r.get("rows"), new TypeReference<List<Map<String, Object>>>() { }));
        out.put("page", pg);
        out.put("size", sz);
        out.put("state", st);
        out.put("keptAt", keptAt);
        out.put("refundsNetted", "TRANSFER".equals(c) || "GST".equals(c) || "EPS".equals(c));
        out.put("paymentsOnly", paymentsOnly);
        out.put("applied", a.describe());
        Use use = null;
        if (exportStarted != null) {
            out.put("exportId", exportStarted);
            use = new Use("EXPORT", logged, match, null, exportStarted, fmt);
        } else if (exportId == null) {
            // V813: every page of the list is recorded (its page with it) — a later page read alone is recorded too
            Map<String, Object> seen = new LinkedHashMap<>(logged);
            seen.put("page", pg);
            use = new Use("OUTSTANDING", seen, match, null, null, null);
        }
        if (exportId != null) {
            out.put("exportId", exportId);
        }
        return new Read(out, use);
    }

    /* ── Internal Audit: who queried, viewed and exported payments ── */

    @GetMapping("/api/v1/audit/enquiry-access")
    @PreAuthorize(AUDITORS)
    @Transactional(readOnly = true)
    Map<String, Object> access(@RequestParam(required = false) String from, @RequestParam(required = false) String to,
                               @RequestParam(required = false) String office, @RequestParam(required = false) String kind,
                               @RequestParam(required = false) String q, @RequestParam(defaultValue = "1") int page,
                               @RequestParam(defaultValue = "50") int size) {
        java.time.LocalDate d1;
        java.time.LocalDate d2;
        try {
            d1 = from == null || from.isBlank() ? null : java.time.LocalDate.parse(from.trim());
            d2 = to == null || to.isBlank() ? null : java.time.LocalDate.parse(to.trim());
        } catch (DateTimeParseException e) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "A date is written YYYY-MM-DD.");
        }
        String k = kind == null || kind.isBlank() ? null : kind.trim().toUpperCase(Locale.ROOT);
        String o = office == null || office.isBlank() ? null : office.trim();
        String w = q == null || q.isBlank() ? null : q.trim();
        int sz = Math.max(1, Math.min(size, 500));
        int pg = Math.max(1, page);
        String where = """
                  FROM finance.enquiry_access a
                  LEFT JOIN iam.person p ON p.id = a.person_id
                  LEFT JOIN ref.office ro ON ro.code = a.office
                 WHERE (CAST(:d1 AS date) IS NULL OR a.at >= (CAST(:d1 AS date)::timestamp AT TIME ZONE 'Africa/Lagos'))
                   AND (CAST(:d2 AS date) IS NULL OR a.at < ((CAST(:d2 AS date) + 1)::timestamp AT TIME ZONE 'Africa/Lagos'))
                   AND (CAST(:o AS text) IS NULL OR a.office = CAST(:o AS text))
                   AND (CAST(:k AS text) IS NULL OR a.kind = CAST(:k AS text))
                   AND (CAST(:q AS text) IS NULL OR a.reference ILIKE '%' || CAST(:q AS text) || '%' OR a.ip ILIKE '%' || CAST(:q AS text) || '%'
                        OR coalesce(p.surname || ', ' || p.given_names, '') ILIKE '%' || CAST(:q AS text) || '%'
                        OR coalesce(p.staff_number, '') ILIKE '%' || CAST(:q AS text) || '%')
                """;
        long total = jdbc.sql("SELECT count(*)" + where).param("d1", d1, Types.DATE).param("d2", d2, Types.DATE).param("o", o, Types.VARCHAR)
                .param("k", k, Types.VARCHAR).param("q", w, Types.VARCHAR).query(Long.class).single();
        List<Map<String, Object>> rows = jdbc.sql("""
                SELECT a.id, a.at, a.person_id, p.surname || ', ' || p.given_names AS name, p.staff_number, a.office, ro.label AS office_label,
                       a.kind, a.filters::text AS filters, a.row_count, a.reference, a.export_id, a.format, a.ip
                """ + where + " ORDER BY a.at DESC, a.id LIMIT :lim OFFSET :off")
                .param("d1", d1, Types.DATE).param("d2", d2, Types.DATE).param("o", o, Types.VARCHAR).param("k", k, Types.VARCHAR)
                .param("q", w, Types.VARCHAR).param("lim", sz).param("off", (long) (pg - 1) * sz).query().listOfRows();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("rows", rows);
        out.put("total", total);
        out.put("page", pg);
        out.put("size", sz);
        out.put("kinds", List.of("QUERY", "SUMMARY", "OUTSTANDING", "DETAIL", "EXPORT"));
        out.put("offices", jdbc.sql("""
                SELECT a.office AS code, coalesce(o.label, a.office) AS label, count(*) AS uses
                  FROM finance.enquiry_access a LEFT JOIN ref.office o ON o.code = a.office GROUP BY a.office, o.label ORDER BY 2
                """).query().listOfRows());
        return out;
    }
}
