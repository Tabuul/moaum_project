package ng.edu.moaum.portal.finance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Types;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;

import ng.edu.moaum.portal.finance.EnquiryReads.Read;
import ng.edu.moaum.portal.finance.EnquiryReads.Use;
import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * V815: the University's income per line item — what the Bursary collected in a period, line by line (the payment categories as the
 * Bursar named them, and the descriptions the old portal recorded), with the count and the amount of each, the refunds and reversals
 * beside them, the same period's comparison with the one before it, the series by month, quarter, faculty, department, programme and
 * session, and the consolidated figures by faculty, department or programme. One reader: every figure comes from finance.income_report
 * over finance.enquiry_base, the payment enquiry's own rows, so the report and the enquiry give one total. Nothing here writes a payment.
 *
 * <p>Held to the acting office exactly as the enquiry is (IncomeAccess, EnquiryFilters): the Bursar and Internal Audit read the
 * University, a Students Account Officer within the categories assigned, the College's Finance Controller the College, a Faculty
 * Financial Controller its faculty. Every read is recorded (finance.enquiry_access, kind INCOME_REPORT, with the totals and the as-of
 * time), AFTER the read, as the enquiry does it; a print, a PDF or a workbook is recorded by POST /audit, which copies the read it was
 * made from — the browser builds no file until the audit answered.
 */
@RestController
class IncomeReportController {

    private static final List<String> MONEY_STATUSES = List.of("SUCCESSFUL", "PART_REFUNDED", "REFUNDED");
    /** the keys of the request the period reads, never passed to the filters */
    private static final Set<String> PERIOD_KEYS = Set.of("period", "year", "periodSession", "from", "to", "compare", "series", "asOf");
    /** a summary is not a search: these are meaningful on the enquiry and are dropped here, not refused (0.20) */
    private static final Set<String> DROPPED = Set.of("ref", "receipt", "name", "number", "jamb", "q", "sort", "item", "received", "after", "limit",
            "export", "exportId", "queryId", "paid");
    private static final int SERIES_DAYS = 400;
    private static final int MAX_SCOPES = 60;
    private static final List<String> SERIES_DIMS = List.of("MONTH", "QUARTER", "FACULTY", "DEPARTMENT", "PROGRAMME", "SESSION");
    private static final DateTimeFormatter LAGOS_TIME = DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.ENGLISH);

    private final JdbcClient jdbc;
    private final EnquiryFilters filters;
    private final EnquiryReads reads;
    private final IncomeAccess access;
    private final EnquiryOptions options;
    private final OfficeScope scope;
    private final ObjectMapper json;

    IncomeReportController(JdbcClient jdbc, EnquiryFilters filters, EnquiryReads reads, IncomeAccess access, EnquiryOptions options,
                           OfficeScope scope, ObjectMapper json) {
        this.jdbc = jdbc;
        this.filters = filters;
        this.reads = reads;
        this.access = access;
        this.options = options;
        this.scope = scope;
        this.json = json;
    }

    /* ── the choices of the controls ── */

    @GetMapping("/api/v1/finance/income/options")
    @PreAuthorize(IncomeAccess.READERS)
    Map<String, Object> options() {
        return reads.read(this::optionsRead);
    }

    private Map<String, Object> optionsRead() {
        access.pin();
        Map<String, Object> out = options.build(scope.actingCollegeOffice(), access.ownFaculties(), true);
        out.put("statuses", MONEY_STATUSES);
        List<Map<String, Object>> sessions = new ArrayList<>();
        for (Map<String, Object> s : jdbc.sql("SELECT name, starts_on, ends_on, state FROM policy.academic_session ORDER BY name DESC").query().listOfRows()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", s.get("name"));
            m.put("startsOn", day(s.get("starts_on")).toString());
            m.put("endsOn", day(s.get("ends_on")).toString());
            m.put("state", s.get("state"));
            sessions.add(m);
        }
        out.put("sessionDates", sessions);
        LocalDate today = today();
        out.put("today", today.toString());
        out.put("year", today.getYear());
        List<Map<String, Object>> periods = new ArrayList<>();
        for (IncomePeriods.Preset p : IncomePeriods.PRESETS) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", p.key());
            m.put("label", p.label());
            m.put("needs", p.needs());
            periods.add(m);
        }
        out.put("periods", periods);
        String office = access.office();
        Map<String, Object> can = new LinkedHashMap<>();
        can.put("labels", office != null && Set.of("bursar", "ict", "admin", "super").contains(office));
        can.put("grants", "bursar".equals(office));
        out.put("canConfigure", can);
        return out;
    }

    /* ── the report ── */

    @GetMapping("/api/v1/finance/income/report")
    @PreAuthorize(IncomeAccess.READERS)
    Map<String, Object> report(@RequestParam MultiValueMap<String, String> params, @RequestParam(required = false) String asOf, HttpServletRequest request) {
        Read r = reads.read(() -> reportRead(params, asOf));
        return reads.answered(r, request, "accessId");
    }

    /** what a read of the report works from: the period, the filters as bounded, the time, who asks */
    private record Ctx(LocalDate today, String generatedAt, String generatedBy, String office, String officeLabel, String at,
                       IncomePeriods.Resolved period, EnquiryFilters.Applied applied, Map<String, Object> scope, boolean universityWide) {
    }

    private Ctx context(MultiValueMap<String, String> params, String asOfGiven) {
        access.pin();
        Map<String, Object> now = jdbc.sql("""
                SELECT (now() AT TIME ZONE 'Africa/Lagos')::date AS today,
                       to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD"T"HH24:MI:SS') || '+01:00' AS generated_at
                """).query().singleRow();
        LocalDate today = ((java.sql.Date) now.get("today")).toLocalDate();
        String periodKey = one(params, "period");
        if (periodKey == null) periodKey = "this_month";
        Integer year = null;
        String y = one(params, "year");
        if (y != null) {
            try {
                year = Integer.valueOf(y);
            } catch (NumberFormatException e) {
                throw new DomainRuleViolation("INCOME_PERIOD", "The year is a four-digit number.");
            }
        }
        LocalDate from = null;
        LocalDate to = null;
        if ("custom".equalsIgnoreCase(periodKey)) {
            from = date(one(params, "from"), "first day");
            to = date(one(params, "to"), "last day");
        }
        IncomePeriods.Resolved period = IncomePeriods.resolve(periodKey, year, one(params, "periodSession"), from, to, today, sessions());

        // the request without the period's and the search keys, with the resolved dates: what the enquiry's filters read
        MultiValueMap<String, String> copy = new LinkedMultiValueMap<>();
        params.forEach((k, v) -> {
            if (!PERIOD_KEYS.contains(k) && !DROPPED.contains(k)) copy.put(k, new ArrayList<>(v));
        });
        copy.set("from", period.current().from().toString());
        copy.set("to", period.current().to().toString());
        List<String> status = new ArrayList<>();
        for (String v : copy.getOrDefault("status", List.of())) {
            for (String part : v.split(",")) {
                String t = part.trim().toUpperCase(Locale.ROOT);
                if (t.isEmpty()) continue;
                if (!MONEY_STATUSES.contains(t)) {
                    throw new DomainRuleViolation("INCOME_STATUS", "Pending, expired and reversed payments are not income; read them on Payment enquiry.",
                            new DomainRuleViolation.Remedy("Choose successful, part refunded or refunded.", "You"));
                }
                status.add(t);
            }
        }
        EnquiryFilters.Applied applied = filters.build(copy, false);
        String at = AsOf.resolve(jdbc, asOfGiven);
        String o = access.office();
        String generatedBy = jdbc.sql("SELECT p.surname || ', ' || p.given_names FROM iam.person p WHERE p.id = :p")
                .param("p", scope.actorId(), Types.OTHER).query(String.class).optional().orElse(null);
        String officeLabel = jdbc.sql("SELECT label FROM ref.office WHERE code = :c").param("c", o).query(String.class).optional().orElse(o);
        Map<String, Object> scopeInfo = access.scopeInfo();
        boolean university = "UNIVERSITY".equals(scopeInfo.get("kind"));
        return new Ctx(today, (String) now.get("generated_at"), generatedBy, o, officeLabel, at, period, applied, scopeInfo, university);
    }

    private Read reportRead(MultiValueMap<String, String> params, String asOfGiven) {
        Ctx c = context(params, asOfGiven);
        IncomePeriods.Period cur = c.period().current();
        boolean unresolved = Boolean.TRUE.equals(c.scope().get("unresolved"));
        boolean compare = flag(one(params, "compare"));
        long span = ChronoUnit.DAYS.between(cur.from(), cur.to());
        Boolean asked = tri(one(params, "series"));
        boolean series = asked != null ? asked : span <= SERIES_DAYS;

        LinkedHashSet<String> dims = new LinkedHashSet<>(List.of("ALL", "ITEM"));
        if (series) dims.addAll(SERIES_DIMS);
        if (c.universityWide()) dims.add("FACULTY");   // the unattributed payers are read from it
        List<Line> lines = unresolved ? List.of() : lines(c.applied().filters(), c.at(), dims);

        Body b = body(lines);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("title", IncomePeriods.heading(cur.from(), cur.to()));
        out.put("generatedAt", c.generatedAt());
        out.put("generatedBy", c.generatedBy());
        out.put("office", c.office());
        out.put("officeLabel", c.officeLabel());
        out.put("asOf", c.at());
        out.put("period", periodJson(cur));
        out.put("scope", c.scope());
        out.put("filters", filterPairs(c.applied()));
        out.put("items", b.items());
        out.put("total", b.total());
        out.put("cards", b.cards());
        Map<String, Object> apart = apart(lines, c.universityWide());
        out.put("apart", apart);

        Map<String, List<Map<String, Object>>> seriesOut = null;
        if (series) {
            seriesOut = series(lines);
            out.put("series", seriesOut);
        } else {
            out.put("series", null);
            out.put("seriesSkipped", true);
        }

        Map<String, Object> comparison = null;
        if (compare) {
            comparison = comparison(c, b);
        }
        out.put("comparison", comparison);
        List<String> problems = reconcile(b, apart, seriesOut);
        Map<String, Object> rec = new LinkedHashMap<>();
        rec.put("ok", problems.isEmpty());
        rec.put("problems", problems);
        out.put("reconciliation", rec);
        out.put("notes", notes(c, b, apart, compare, assignedNames()));
        out.put("applied", c.applied().describe());

        Map<String, Object> logged = new LinkedHashMap<>(c.applied().describe());
        logged.put("report", "INCOME");
        logged.put("action", "GENERATE");
        logged.put("period", cur.key());
        logged.put("from", cur.from().toString());
        logged.put("to", cur.to().toString());
        logged.put("compare", compare);
        logged.put("asOf", c.at());
        logged.put("totals", totals(b));
        return new Read(out, new Use("INCOME_REPORT", logged, b.items().size(), null, null, null));
    }

    /* ── the consolidated report: the overall lines and the same lines per faculty, department or programme ── */

    @GetMapping("/api/v1/finance/income/consolidated")
    @PreAuthorize(IncomeAccess.READERS)
    Map<String, Object> consolidated(@RequestParam MultiValueMap<String, String> params, @RequestParam(required = false) String asOf, HttpServletRequest request) {
        Read r = reads.read(() -> consolidatedRead(params, asOf));
        return reads.answered(r, request, "accessId");
    }

    private Read consolidatedRead(MultiValueMap<String, String> params, String asOfGiven) {
        Ctx c = context(params, asOfGiven);
        IncomePeriods.Period cur = c.period().current();
        boolean unresolved = Boolean.TRUE.equals(c.scope().get("unresolved"));
        Map<String, Object> f = c.applied().filters();
        String kind;
        if (f.get("dept") != null || f.get("prog") != null) {
            kind = "PROGRAMME";
        } else if (c.applied().college() || c.applied().facultyBound() || f.get("fac") != null || f.get("facs") != null) {
            kind = "DEPARTMENT";
        } else {
            kind = "FACULTY";
        }
        LinkedHashSet<String> dims = new LinkedHashSet<>(List.of("ALL", "ITEM", kind + "_ITEM"));
        if (c.universityWide()) dims.add("FACULTY");
        List<Line> lines = unresolved ? List.of() : lines(f, c.at(), dims);
        Body b = body(lines);

        // the scopes that took at least one payment, by name, the unattributed bucket last
        Map<String, List<Line>> byScope = new LinkedHashMap<>();
        for (Line l : lines) {
            if ((kind + "_ITEM").equals(l.dim()) && l.n() > 0) {
                byScope.computeIfAbsent(l.scope() == null ? "" : l.scope(), k -> new ArrayList<>()).add(l);
            }
        }
        if (byScope.size() > MAX_SCOPES) {
            throw new DomainRuleViolation("INCOME_CONSOLIDATED_TOO_WIDE", "The report would hold " + byScope.size() + " " + kind.toLowerCase(Locale.ROOT)
                    + "s; at most " + MAX_SCOPES + " are drawn.", new DomainRuleViolation.Remedy("Narrow by faculty or department.", "You"));
        }
        Map<String, String> names = names(kind, byScope.keySet());
        List<Map<String, Object>> scopes = new ArrayList<>();
        List<String> codes = new ArrayList<>(byScope.keySet());
        codes.sort(Comparator.comparing((String code) -> code.isEmpty()).thenComparing(code -> names.getOrDefault(code, code), String.CASE_INSENSITIVE_ORDER));
        List<String> problems = new ArrayList<>();
        Map<String, BigDecimal> scopeAmount = new LinkedHashMap<>();
        Map<String, Long> scopeCount = new LinkedHashMap<>();
        for (String code : codes) {
            List<Line> ls = new ArrayList<>(byScope.get(code));
            ls.sort(Comparator.comparing(Line::key, Comparator.nullsFirst(Comparator.naturalOrder())));
            List<Map<String, Object>> items = new ArrayList<>();
            long count = 0;
            BigDecimal amount = BigDecimal.ZERO;
            int sn = 0;
            for (Line l : ls) {
                sn++;
                Map<String, Object> it = new LinkedHashMap<>();
                it.put("sn", sn);
                it.put("item", l.key());
                it.put("count", l.n());
                it.put("amount", money(l.amount()));
                items.add(it);
                count += l.n();
                amount = amount.add(l.amount());
                scopeAmount.merge(l.key(), l.amount(), BigDecimal::add);
                scopeCount.merge(l.key(), l.n(), Long::sum);
            }
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("code", code);
            s.put("name", code.isEmpty() ? "Not attributed" : names.getOrDefault(code, code));
            s.put("items", items);
            s.put("total", total(count, amount));
            scopes.add(s);
        }
        for (Map<String, Object> it : b.items()) {
            String item = (String) it.get("item");
            if (!money((BigDecimal) it.get("amount")).equals(money(scopeAmount.getOrDefault(item, BigDecimal.ZERO)))
                    || ((Number) it.get("count")).longValue() != scopeCount.getOrDefault(item, 0L)) {
                problems.add("The " + kind.toLowerCase(Locale.ROOT) + " figures of " + item + " do not add up to the overall line.");
            }
        }
        Map<String, Object> apart = apart(lines, c.universityWide());
        Map<String, Object> overall = new LinkedHashMap<>();
        overall.put("items", b.items());
        overall.put("total", b.total());
        overall.put("cards", b.cards());
        overall.put("apart", apart);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("title", IncomePeriods.heading(cur.from(), cur.to()));
        out.put("generatedAt", c.generatedAt());
        out.put("generatedBy", c.generatedBy());
        out.put("office", c.office());
        out.put("officeLabel", c.officeLabel());
        out.put("asOf", c.at());
        out.put("period", periodJson(cur));
        out.put("scope", c.scope());
        out.put("filters", filterPairs(c.applied()));
        out.put("overall", overall);
        out.put("scopeKind", kind);
        out.put("scopes", scopes);
        List<String> reconciliation = new ArrayList<>(reconcile(b, apart, null));
        reconciliation.addAll(problems);
        Map<String, Object> rec = new LinkedHashMap<>();
        rec.put("ok", reconciliation.isEmpty());
        rec.put("problems", reconciliation);
        out.put("reconciliation", rec);
        out.put("notes", notes(c, b, apart, false, assignedNames()));
        out.put("applied", c.applied().describe());

        Map<String, Object> logged = new LinkedHashMap<>(c.applied().describe());
        logged.put("report", "INCOME");
        logged.put("action", "EXPORT_CONSOLIDATED");
        logged.put("period", cur.key());
        logged.put("from", cur.from().toString());
        logged.put("to", cur.to().toString());
        logged.put("compare", false);
        logged.put("asOf", c.at());
        logged.put("totals", totals(b));
        return new Read(out, new Use("INCOME_REPORT", logged, b.items().size(), null, null, null));
    }

    /* ── the audit of a print, a PDF or a workbook ── */

    record AuditBody(String accessId, String action) {
    }

    @PostMapping("/api/v1/finance/income/audit")
    @PreAuthorize(IncomeAccess.READERS)
    Map<String, Object> audit(@RequestBody AuditBody body, HttpServletRequest request) {
        Read r = reads.read(() -> auditRead(body));
        return reads.answered(r, request, "accessId");
    }

    private Read auditRead(AuditBody body) {
        access.pin();
        String action = body == null || body.action() == null ? "" : body.action().trim().toUpperCase(Locale.ROOT);
        if (!List.of("PRINT", "EXPORT_XLSX", "EXPORT_PDF").contains(action)) {
            throw new DomainRuleViolation("INCOME_AUDIT_ACTION", "A print, a PDF or an Excel workbook is recorded; nothing else is.");
        }
        UUID id;
        try {
            id = UUID.fromString(body.accessId() == null ? "" : body.accessId().trim());
        } catch (IllegalArgumentException e) {
            throw unknownRead();
        }
        // the read this file is made from: the person's own, in this office, of the last day — never what the browser says it holds
        Map<String, Object> row = jdbc.sql("""
                SELECT filters::text AS filters, row_count FROM finance.enquiry_access
                 WHERE id = :id AND person_id = :actor AND office = :office AND kind = 'INCOME_REPORT'
                   AND filters ->> 'action' = 'GENERATE' AND at > now() - interval '24 hours'
                """).param("id", id).param("actor", scope.actorId(), Types.OTHER).param("office", access.office()).query().listOfRows().stream().findFirst()
                .orElseThrow(this::unknownRead);
        Map<String, Object> filtersOfRead = new LinkedHashMap<>(json.readValue((String) row.get("filters"), new TypeReference<Map<String, Object>>() { }));
        filtersOfRead.put("action", action);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("logged", true);
        return new Read(out, new Use("INCOME_REPORT", filtersOfRead, ((Number) row.get("row_count")).longValue(), null, null, null));
    }

    private DomainRuleViolation unknownRead() {
        return new DomainRuleViolation("INCOME_AUDIT_UNKNOWN", "That is not a report you read in this office in the last day; generate it again.",
                new DomainRuleViolation.Remedy("Press Generate Report, then print or export it.", "You"));
    }

    /* ── reading the database ── */

    /** a row of finance.income_report */
    private record Line(String dim, String key, String scope, long n, BigDecimal amount, BigDecimal refunded, long reversedN, BigDecimal reversed,
                        long walletN, BigDecimal wallet, long carriedN, BigDecimal carried, long payers, long applicants, List<String> categories,
                        BigDecimal untied, BigDecimal funders) {

        static Line of(Map<String, Object> m) {
            return new Line((String) m.get("dim"), (String) m.get("key"), (String) m.get("scope"), lng(m.get("n")), dec(m.get("amount")), dec(m.get("refunded")),
                    lng(m.get("reversed_n")), dec(m.get("reversed")), lng(m.get("wallet_n")), dec(m.get("wallet")), lng(m.get("carried_n")),
                    dec(m.get("carried")), lng(m.get("payers")), lng(m.get("applicants")), strings(m.get("categories")), dec(m.get("untied")), dec(m.get("funders")));
        }

        static Line zero() {
            return new Line("ALL", null, null, 0, BigDecimal.ZERO, BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, 0, List.of(),
                    BigDecimal.ZERO, BigDecimal.ZERO);
        }
    }

    private List<Line> lines(Map<String, Object> filtersOfRead, String at, java.util.Collection<String> dims) {
        return jdbc.sql("SELECT * FROM finance.income_report(CAST(:f AS jsonb), CAST(:at AS timestamptz), CAST(:d AS text[]))")
                .param("f", json.writeValueAsString(filtersOfRead)).param("at", at).param("d", dims.toArray(String[]::new), Types.ARRAY)
                .query().listOfRows().stream().map(Line::of).toList();
    }

    private IncomePeriods.Sessions sessions() {
        return new IncomePeriods.Sessions() {
            @Override
            public Optional<Span> of(String name) {
                return jdbc.sql("""
                        SELECT s.starts_on, s.ends_on,
                               (SELECT p.ends_on FROM policy.academic_session p WHERE p.name = policy.session_before(s.name, 1)) AS previous_ends_on
                          FROM policy.academic_session s WHERE s.name = :n
                        """).param("n", name).query().listOfRows().stream().findFirst()
                        .map(r -> new Span(day(r.get("starts_on")), day(r.get("ends_on")), r.get("previous_ends_on") == null ? null : day(r.get("previous_ends_on"))));
            }

            @Override
            public Optional<String> current() {
                return jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional();
            }

            @Override
            public Optional<String> before(String name) {
                return jdbc.sql("SELECT policy.session_before(:n, 1)").param("n", name).query(String.class).optional();
            }
        };
    }

    private LocalDate today() {
        return jdbc.sql("SELECT (now() AT TIME ZONE 'Africa/Lagos')::date").query(LocalDate.class).single();
    }

    /* ── building the answer ── */

    /** the lines of the table and the cards of one read */
    private record Body(List<Map<String, Object>> items, Map<String, Object> total, Map<String, Object> cards, Line all, List<Line> itemLines) {
    }

    private Body body(List<Line> lines) {
        Line all = lines.stream().filter(l -> "ALL".equals(l.dim())).findFirst().orElse(Line.zero());
        List<Line> itemLines = new ArrayList<>(lines.stream().filter(l -> "ITEM".equals(l.dim())).toList());
        itemLines.sort(Comparator.comparing(Line::key, Comparator.nullsFirst(Comparator.naturalOrder())));
        List<Map<String, Object>> items = new ArrayList<>();
        long count = 0;
        BigDecimal amount = BigDecimal.ZERO;
        int sn = 0;
        for (Line l : itemLines) {
            if (l.n() <= 0) continue;
            sn++;
            Map<String, Object> it = new LinkedHashMap<>();
            it.put("sn", sn);
            it.put("item", l.key());
            it.put("count", l.n());
            it.put("amount", money(l.amount()));
            it.put("refunds", money(l.refunded()));
            it.put("reversals", money(l.reversed()));
            it.put("reversalCount", l.reversedN());
            it.put("categories", l.categories());
            items.add(it);
            count += l.n();
            amount = amount.add(l.amount());
        }
        Map<String, Object> cards = new LinkedHashMap<>();
        cards.put("transactions", all.n());
        cards.put("gross", money(all.amount()));
        cards.put("refunds", money(all.refunded()));
        cards.put("unsourcedRefunds", money(all.untied()));
        cards.put("reversals", money(all.reversed()));
        cards.put("net", money(all.amount().subtract(all.refunded()).subtract(all.untied())));
        cards.put("categories", items.size());
        cards.put("studentsPaid", all.payers());
        cards.put("applicantsPaid", all.applicants());
        return new Body(items, total(count, amount), cards, all, itemLines);
    }

    private static Map<String, Object> total(long count, BigDecimal amount) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("count", count);
        t.put("amount", money(amount));
        return t;
    }

    private static Map<String, Object> totals(Body b) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("items", b.items().size());
        t.put("count", b.all().n());
        t.put("gross", money(b.all().amount()));
        t.put("refunds", money(b.all().refunded()));
        t.put("unsourcedRefunds", money(b.all().untied()));
        t.put("reversals", money(b.all().reversed()));
        t.put("net", b.cards().get("net"));
        return t;
    }

    private static Map<String, Object> periodJson(IncomePeriods.Period p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", p.key());
        m.put("label", p.label());
        m.put("from", p.from().toString());
        m.put("to", p.to().toString());
        m.put("partial", p.partial());
        m.put("session", p.session());
        m.put("startsBeforeSession", p.startsBeforeSession());
        return m;
    }

    /** the lines the table does not carry: wallet and carried payments, the funders' credits, the items that took no money but hold
     *  refunds, reversals, wallet or carried payments, and the payers of no faculty */
    private Map<String, Object> apart(List<Line> lines, boolean universityWide) {
        Line all = lines.stream().filter(l -> "ALL".equals(l.dim())).findFirst().orElse(Line.zero());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("wallet", countAmount(all.walletN(), all.wallet()));
        m.put("carried", countAmount(all.carriedN(), all.carried()));
        Map<String, Object> funders = new LinkedHashMap<>();
        funders.put("amount", money(all.funders()));
        m.put("funders", funders);
        List<Map<String, Object>> other = new ArrayList<>();
        List<Line> items = new ArrayList<>(lines.stream().filter(l -> "ITEM".equals(l.dim()) && l.n() <= 0).toList());
        items.sort(Comparator.comparing(Line::key, Comparator.nullsFirst(Comparator.naturalOrder())));
        for (Line l : items) {
            if (l.refunded().signum() == 0 && l.reversedN() == 0 && l.walletN() == 0 && l.carriedN() == 0 && l.reversed().signum() == 0
                    && l.wallet().signum() == 0 && l.carried().signum() == 0) {
                continue;
            }
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("item", l.key());
            o.put("refunds", money(l.refunded()));
            o.put("reversalCount", l.reversedN());
            o.put("reversals", money(l.reversed()));
            o.put("walletCount", l.walletN());
            o.put("wallet", money(l.wallet()));
            o.put("carriedCount", l.carriedN());
            o.put("carried", money(l.carried()));
            other.add(o);
        }
        m.put("otherLines", other);
        if (universityWide) {
            Line un = lines.stream().filter(l -> "FACULTY".equals(l.dim()) && "".equals(l.key())).findFirst().orElse(null);
            m.put("unattributed", countAmount(un == null ? 0 : un.n(), un == null ? BigDecimal.ZERO : un.amount()));
        } else {
            m.put("unattributed", null);
        }
        return m;
    }

    private static Map<String, Object> countAmount(long count, BigDecimal amount) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("count", count);
        m.put("amount", money(amount));
        return m;
    }

    /** the series of the charts: by month and quarter in time order, the rest by amount, largest first */
    private Map<String, List<Map<String, Object>>> series(List<Line> lines) {
        Map<String, List<Map<String, Object>>> out = new LinkedHashMap<>();
        Map<String, String> faculty = lookup("SELECT code, name FROM ref.faculty");
        Map<String, String> department = lookup("SELECT code, name FROM ref.department");
        Map<String, String> programme = lookup("SELECT code, name FROM ref.programme");
        out.put("month", seriesOf(lines, "MONTH", null, true));
        out.put("quarter", seriesOf(lines, "QUARTER", null, true));
        out.put("faculty", seriesOf(lines, "FACULTY", faculty, false));
        out.put("department", seriesOf(lines, "DEPARTMENT", department, false));
        out.put("programme", seriesOf(lines, "PROGRAMME", programme, false));
        out.put("session", seriesOf(lines, "SESSION", Map.of(), false));
        return out;
    }

    private List<Map<String, Object>> seriesOf(List<Line> lines, String dim, Map<String, String> labels, boolean byKey) {
        List<Line> ls = new ArrayList<>(lines.stream().filter(l -> dim.equals(l.dim()) && (l.n() > 0 || l.amount().signum() != 0
                || l.refunded().signum() != 0 || l.reversed().signum() != 0)).toList());
        if (byKey) {
            ls.sort(Comparator.comparing(Line::key, Comparator.nullsFirst(Comparator.naturalOrder())));
        } else {
            ls.sort(Comparator.comparing(Line::amount).reversed().thenComparing(Line::key, Comparator.nullsFirst(Comparator.naturalOrder())));
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Line l : ls) {
            Map<String, Object> m = new LinkedHashMap<>();
            String key = l.key() == null ? "" : l.key();
            m.put("key", key);
            if (labels != null) {
                m.put("label", key.isEmpty() ? ("SESSION".equals(dim) ? "No session" : "Not attributed to a "
                        + ("FACULTY".equals(dim) ? "faculty" : "DEPARTMENT".equals(dim) ? "department" : "programme")) : labels.getOrDefault(key, key));
            }
            m.put("count", l.n());
            m.put("amount", money(l.amount()));
            m.put("refunds", money(l.refunded()));
            m.put("reversals", money(l.reversed()));
            out.add(m);
        }
        return out;
    }

    private Map<String, String> lookup(String sql) {
        Map<String, String> out = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.sql(sql).query().listOfRows()) {
            out.put(String.valueOf(r.get("code")), String.valueOf(r.get("name")));
        }
        return out;
    }

    private Map<String, String> names(String kind, java.util.Collection<String> codes) {
        String table = "FACULTY".equals(kind) ? "ref.faculty" : "DEPARTMENT".equals(kind) ? "ref.department" : "ref.programme";
        Map<String, String> out = new LinkedHashMap<>();
        for (Map<String, Object> r : jdbc.sql("SELECT code, name FROM " + table + " WHERE code = ANY (CAST(:c AS text[]))")
                .param("c", codes.toArray(String[]::new), Types.ARRAY).query().listOfRows()) {
            out.put(String.valueOf(r.get("code")), String.valueOf(r.get("name")));
        }
        return out;
    }

    /* ── the comparison with the previous period ── */

    private Map<String, Object> comparison(Ctx c, Body current) {
        IncomePeriods.Period prev = c.period().previous();
        Map<String, Object> m = new LinkedHashMap<>();
        if (prev == null) {
            m.put("available", false);
            m.put("reason", c.period().previousReason() == null ? "No earlier period is on the register" : c.period().previousReason());
            return m;
        }
        boolean unresolved = Boolean.TRUE.equals(c.scope().get("unresolved"));
        Map<String, Object> pf = new LinkedHashMap<>(c.applied().filters());
        pf.put("from", prev.from().toString());
        pf.put("to", prev.to().toString());
        Body before = body(unresolved ? List.of() : lines(pf, c.at(), List.of("ALL", "ITEM")));
        m.put("available", true);
        m.put("currentPartial", c.period().current().partial());
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("key", prev.key());
        p.put("label", prev.label());
        p.put("from", prev.from().toString());
        p.put("to", prev.to().toString());
        m.put("previous", p);
        Map<String, Object> cards = new LinkedHashMap<>();
        for (String k : List.of("transactions", "gross", "refunds", "unsourcedRefunds", "reversals", "net")) {
            cards.put(k, cmp(before.cards().get(k), current.cards().get(k)));
        }
        m.put("cards", cards);
        Map<String, Map<String, Object>> was = byItem(before);
        Map<String, Map<String, Object>> is = byItem(current);
        java.util.TreeSet<String> names = new java.util.TreeSet<>(was.keySet());
        names.addAll(is.keySet());
        List<Map<String, Object>> items = new ArrayList<>();
        for (String name : names) {
            Map<String, Object> a = was.getOrDefault(name, zeroItem());
            Map<String, Object> b = is.getOrDefault(name, zeroItem());
            items.add(cmpLine(name, a, b));
        }
        m.put("items", items);
        Map<String, Object> t = cmpLine(null, before.total(), current.total());
        t.remove("item");
        m.put("total", t);
        return m;
    }

    private static Map<String, Map<String, Object>> byItem(Body b) {
        Map<String, Map<String, Object>> m = new LinkedHashMap<>();
        for (Map<String, Object> it : b.items()) {
            m.put((String) it.get("item"), it);
        }
        return m;
    }

    private static Map<String, Object> zeroItem() {
        return total(0, BigDecimal.ZERO);
    }

    /** {previous, current, difference, percent} of a count and an amount */
    private static Map<String, Object> cmpLine(String item, Map<String, Object> before, Map<String, Object> now) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (item != null) m.put("item", item);
        long pc = ((Number) before.get("count")).longValue();
        long cc = ((Number) now.get("count")).longValue();
        BigDecimal pa = (BigDecimal) before.get("amount");
        BigDecimal ca = (BigDecimal) now.get("amount");
        m.put("previous", total(pc, pa));
        m.put("current", total(cc, ca));
        Map<String, Object> diff = new LinkedHashMap<>();
        diff.put("count", cc - pc);
        diff.put("amount", money(ca.subtract(pa)));
        m.put("difference", diff);
        Map<String, Object> pct = new LinkedHashMap<>();
        pct.put("count", percent(BigDecimal.valueOf(pc), BigDecimal.valueOf(cc)));
        pct.put("amount", percent(pa, ca));
        m.put("percent", pct);
        return m;
    }

    /** {previous, current, difference, percent} of one figure (a count or an amount) */
    private static Map<String, Object> cmp(Object previous, Object current) {
        BigDecimal p = previous instanceof BigDecimal d ? d : BigDecimal.valueOf(((Number) previous).longValue());
        BigDecimal n = current instanceof BigDecimal d ? d : BigDecimal.valueOf(((Number) current).longValue());
        boolean count = !(previous instanceof BigDecimal);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("previous", count ? (Object) p.longValue() : money(p));
        m.put("current", count ? (Object) n.longValue() : money(n));
        m.put("difference", count ? (Object) n.subtract(p).longValue() : money(n.subtract(p)));
        m.put("percent", percent(p, n));
        return m;
    }

    /** the change in per cent of the previous figure, two decimals; null when there was nothing before */
    static BigDecimal percent(BigDecimal previous, BigDecimal current) {
        if (previous.signum() == 0) return null;
        // of the SIZE of the previous figure: a net that was negative (refunds above the money received) and is less negative now has risen
        return current.subtract(previous).multiply(BigDecimal.valueOf(100)).divide(previous.abs(), 2, RoundingMode.HALF_UP);
    }

    /* ── the report's own check: what it states must add up ── */

    private static List<String> reconcile(Body b, Map<String, Object> apart, Map<String, List<Map<String, Object>>> series) {
        List<String> problems = new ArrayList<>();
        BigDecimal gross = (BigDecimal) b.cards().get("gross");
        BigDecimal sumItems = BigDecimal.ZERO;
        long countItems = 0;
        BigDecimal refunds = BigDecimal.ZERO;
        for (Map<String, Object> it : b.items()) {
            sumItems = sumItems.add((BigDecimal) it.get("amount"));
            countItems += ((Number) it.get("count")).longValue();
            refunds = refunds.add((BigDecimal) it.get("refunds"));
        }
        if (!same(sumItems, (BigDecimal) b.total().get("amount")) || !same(sumItems, gross)) {
            problems.add("The amounts of the items do not add up to the total collected.");
        }
        long transactions = ((Number) b.cards().get("transactions")).longValue();
        if (countItems != ((Number) b.total().get("count")).longValue() || countItems != transactions) {
            problems.add("The counts of the items do not add up to the number of transactions.");
        }
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> others = (List<Map<String, Object>>) apart.get("otherLines");
        for (Map<String, Object> o : others) {
            refunds = refunds.add((BigDecimal) o.get("refunds"));
        }
        if (!same(refunds, (BigDecimal) b.cards().get("refunds"))) {
            problems.add("The refunds of the lines do not add up to the total refunds.");
        }
        BigDecimal net = gross.subtract((BigDecimal) b.cards().get("refunds")).subtract((BigDecimal) b.cards().get("unsourcedRefunds"));
        if (!same(net, (BigDecimal) b.cards().get("net"))) {
            problems.add("The net is not the gross less the refunds.");
        }
        if (series != null) {
            for (Map.Entry<String, List<Map<String, Object>>> e : series.entrySet()) {
                BigDecimal sum = BigDecimal.ZERO;
                for (Map<String, Object> p : e.getValue()) {
                    sum = sum.add((BigDecimal) p.get("amount"));
                }
                if (!same(sum, gross)) {
                    problems.add("The amounts by " + e.getKey() + " do not add up to the total collected.");
                }
            }
        }
        return problems;
    }

    private static boolean same(BigDecimal a, BigDecimal b) {
        return a.compareTo(b) == 0;
    }

    /* ── the notes under the report ── */

    private List<String> assignedNames() {
        List<String> assigned = access.assignedCategories();
        if (assigned.isEmpty()) return List.of();
        List<String> out = new ArrayList<>();
        for (String code : assigned) {
            if ("OTHER".equals(code)) {
                out.add(EnquiryOptions.OTHER_WORDS);
                continue;
            }
            out.add(jdbc.sql("SELECT " + EnquiryOptions.ITEM_SQL + " FROM finance.payment_category c WHERE c.code = :c").param("c", code)
                    .query(String.class).optional().orElse(code));
        }
        return out;
    }

    private static String naira(BigDecimal v) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.US);
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return "₦" + f.format(v);
    }

    private static String lagosTime(String asOf) {
        try {
            return Instant.parse(asOf).atZone(IncomePeriods.LAGOS).format(LAGOS_TIME);
        } catch (DateTimeParseException e) {
            try {
                return OffsetDateTime.parse(asOf).atZoneSameInstant(IncomePeriods.LAGOS).format(LAGOS_TIME);
            } catch (DateTimeParseException e2) {
                return asOf;
            }
        }
    }

    @SuppressWarnings("unchecked")
    private List<String> notes(Ctx c, Body b, Map<String, Object> apart, boolean compare, List<String> assignedNames) {
        List<String> n = new ArrayList<>();
        Map<String, Object> wallet = (Map<String, Object>) apart.get("wallet");
        Map<String, Object> carried = (Map<String, Object>) apart.get("carried");
        BigDecimal walletAmount = (BigDecimal) wallet.get("amount");
        BigDecimal carriedAmount = (BigDecimal) carried.get("amount");
        n.add("A payment is counted when money came in: a confirmed payment reference, not reversed, in a revenue category, not paid from a "
                + "student's wallet and not carried forward. A payment reference is one transaction; a student who pays three times counts three.");
        if (walletAmount.signum() > 0) {
            n.add("A fee paid from the old portal's E-Wallet is counted only for the part its imported top-ups do not cover; the covered part is "
                    + "wallet money, already counted as the top-up, and is shown apart.");
        }
        n.add("Pending, expired and superseded payment references are not collections. The portal holds no failed, abandoned or chargeback records, "
                + "so none are reported.");
        n.add("Refunds are refunds paid against the payments counted, dated by the payment. Reversals are payments the Bursary or Interswitch "
                + "reversed; they are not in the gross.");
        if (((BigDecimal) b.cards().get("unsourcedRefunds")).signum() > 0) {
            n.add("Refunds that name no payment (an overpayment no single payment covers) are taken off the net, dated by the day the refund was "
                    + "paid, and belong to no item.");
        }
        if (((BigDecimal) ((Map<String, Object>) apart.get("funders")).get("amount")).signum() > 0) {
            n.add("Credits by funders (NELFUND, sponsors) into students' wallets are shown apart; the fees they settle are wallet money, not collections.");
        }
        if (walletAmount.signum() > 0 || ((Number) wallet.get("count")).longValue() > 0) {
            n.add("Fees settled from students' wallets are not collections: " + wallet.get("count") + " payments, " + naira(walletAmount) + ", are shown apart.");
        }
        if (carriedAmount.signum() > 0 || ((Number) carried.get("count")).longValue() > 0) {
            n.add("Payments carried forward from an earlier record are not collections: " + carried.get("count") + " payments, " + naira(carriedAmount)
                    + ", are shown apart.");
        }
        if (c.period().current().partial()) {
            n.add("The period is not over: it runs to today." + (compare ? " The comparison is with the whole of the previous period." : ""));
        }
        Map<String, Object> un = (Map<String, Object>) apart.get("unattributed");
        if (un != null && ((Number) un.get("count")).longValue() > 0) {
            n.add(un.get("count") + " payments, " + naira((BigDecimal) un.get("amount")) + ", are from payers whose faculty the portal cannot resolve "
                    + "(applicants to programmes not on the register, JUPEB and postgraduate applicants); they are in the University totals and in no "
                    + "faculty's report.");
        }
        n.add("Payments imported from the old portal appear under the description recorded when they were imported; the old SCHOOL FEES MAKEUP and "
                + "GST FEES MAKEUP were joined to SCHOOL FEES and GST FEES by that import and cannot be separated.");
        if (!assignedNames.isEmpty()) {
            n.add("Your report is held to the categories assigned to you: " + String.join(", ", assignedNames) + ".");
        }
        if (c.period().current().startsBeforeSession()) {
            n.add("The window starts on " + c.period().current().from() + ", the day after the previous academic session ended, so payments made "
                    + "between sessions are counted in the session they were made for.");
        }
        n.add("Figures are as of " + lagosTime(c.at()) + " (Lagos time). Categories, refunds, reversals and the old portal's wallet are read as they "
                + "stand when the report is generated, so a later run of the same period can differ; the access log keeps the totals printed.");
        return n;
    }

    /** the filters of the report as label and value pairs: codes read as names, a category by the name the report gives its line */
    @SuppressWarnings("unchecked")
    private List<List<String>> filterPairs(EnquiryFilters.Applied a) {
        Map<String, Object> f = a.filters();
        List<List<String>> out = new ArrayList<>();
        if (f.get("session") != null) out.add(List.of("Session", String.valueOf(f.get("session"))));
        if (f.get("fac") != null && !"__none__".equals(f.get("fac"))) out.add(List.of("Faculty", name("SELECT name FROM ref.faculty WHERE code = :c", String.valueOf(f.get("fac")))));
        if (f.get("dept") != null && !"__none__".equals(f.get("dept"))) out.add(List.of("Department", name("SELECT name FROM ref.department WHERE code = :c", String.valueOf(f.get("dept")))));
        if (f.get("prog") != null && !"__none__".equals(f.get("prog"))) out.add(List.of("Programme", name("SELECT name FROM ref.programme WHERE code = :c", String.valueOf(f.get("prog")))));
        if (f.get("semester") != null) {
            int s = ((Number) f.get("semester")).intValue();
            out.add(List.of("Semester", s == 1 ? "First semester" : s == 2 ? "Second semester" : "Third semester"));
        }
        if (f.get("level") != null) out.add(List.of("Level", f.get("level") + " Level"));
        if (f.get("cohort") != null) {
            out.add(List.of("Cohort", jdbc.sql("SELECT b.code || ' · ' || b.name FROM college.batch b WHERE b.id = CAST(:c AS uuid)").param("c", String.valueOf(f.get("cohort")))
                    .query(String.class).optional().orElse(String.valueOf(f.get("cohort")))));
        }
        if (f.get("adm") != null) out.add(List.of("Admission session", String.valueOf(f.get("adm"))));
        if (f.get("cats") instanceof List<?> cats && !cats.isEmpty()) {
            List<String> names = new ArrayList<>();
            for (Object code : cats) {
                names.add("OTHER".equals(code) ? EnquiryOptions.OTHER_WORDS : jdbc.sql("SELECT " + EnquiryOptions.ITEM_SQL + " FROM finance.payment_category c WHERE c.code = :c")
                        .param("c", String.valueOf(code)).query(String.class).optional().orElse(String.valueOf(code)));
            }
            out.add(List.of("Payment category", String.join(", ", names)));
        }
        if (f.get("purpose") != null) {
            out.add(List.of("Purpose", name("SELECT label FROM finance.payment_purpose WHERE code = :c", String.valueOf(f.get("purpose")))));
        }
        if (f.get("status") instanceof List<?> st && !st.isEmpty()) {
            List<String> words = new ArrayList<>();
            for (Object s : st) words.add(String.valueOf(s).toLowerCase(Locale.ROOT).replace('_', ' '));
            out.add(List.of("Payment status", String.join(", ", words)));
        }
        if (f.get("channel") != null) out.add(List.of("Channel", String.valueOf(f.get("channel"))));
        if (f.get("gateway") != null) out.add(List.of("Gateway", String.valueOf(f.get("gateway"))));
        if (f.get("amin") != null) out.add(List.of("Amount from", naira(new BigDecimal(String.valueOf(f.get("amin"))))));
        if (f.get("amax") != null) out.add(List.of("Amount up to", naira(new BigDecimal(String.valueOf(f.get("amax"))))));
        if (f.get("sex") != null) out.add(List.of("Gender", "M".equals(f.get("sex")) ? "Male" : "Female"));
        if (f.get("sstatus") != null) out.add(List.of("Student status", String.valueOf(f.get("sstatus"))));
        if (f.get("src") != null) out.add(List.of("Payer", String.valueOf(f.get("src"))));
        return out;
    }

    private String name(String sql, String code) {
        return jdbc.sql(sql).param("c", code).query(String.class).optional().orElse(code);
    }

    /* ── small readers ── */

    private static String one(MultiValueMap<String, String> p, String key) {
        String v = p == null ? null : p.getFirst(key);
        return v == null || v.isBlank() ? null : v.trim();
    }

    private static boolean flag(String v) {
        return "1".equals(v) || "true".equalsIgnoreCase(v);
    }

    /** true / false when the request said so, null when it did not */
    private static Boolean tri(String v) {
        if (v == null) return null;
        if (flag(v)) return Boolean.TRUE;
        if ("0".equals(v) || "false".equalsIgnoreCase(v)) return Boolean.FALSE;
        return null;
    }

    private static LocalDate date(String v, String what) {
        if (v == null) return null;
        try {
            return LocalDate.parse(v);
        } catch (DateTimeParseException e) {
            throw new DomainRuleViolation("INCOME_PERIOD", "The " + what + " of the period is written YYYY-MM-DD.");
        }
    }

    private static LocalDate day(Object v) {
        if (v instanceof java.sql.Date d) return d.toLocalDate();
        if (v instanceof LocalDate d) return d;
        return LocalDate.parse(String.valueOf(v));
    }

    static BigDecimal money(BigDecimal v) {
        return (v == null ? BigDecimal.ZERO : v).setScale(2, RoundingMode.HALF_UP);
    }

    private static long lng(Object v) {
        return v == null ? 0L : ((Number) v).longValue();
    }

    private static BigDecimal dec(Object v) {
        return v == null ? BigDecimal.ZERO : v instanceof BigDecimal d ? d : new BigDecimal(String.valueOf(v));
    }

    private static List<String> strings(Object v) {
        if (v == null) return List.of();
        try {
            Object arr = v instanceof java.sql.Array a ? a.getArray() : v;
            if (arr instanceof Object[] os) {
                List<String> out = new ArrayList<>();
                for (Object o : os) if (o != null) out.add(String.valueOf(o));
                return out;
            }
        } catch (java.sql.SQLException e) {
            return List.of();
        }
        return List.of();
    }
}
