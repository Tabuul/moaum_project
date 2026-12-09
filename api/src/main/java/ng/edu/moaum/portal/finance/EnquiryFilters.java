package ng.edu.moaum.portal.finance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import ng.edu.moaum.portal.shared.DomainRuleViolation;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;

/**
 * V811: the one place the payment enquiry's filters are read from a request and held to the acting office's scope — for the payments,
 * the figures, the outstanding enquiry, a payment's detail, the exports and the option lists alike. A College office (the Finance
 * Controller) is held to its College's faculties whatever the request says: the faculty set is forced from its grant
 * (OfficeScope.actingCollegeFaculties, never a hard-coded college), and a faculty, department, programme or MBBS cohort outside it is
 * refused with OfficeScope.bound's rule and words. The filters as bounded go to the database as one jsonb (finance.enquiry_filter_of) and
 * back to the screen as {@code applied}, from which every export builds its heading.
 *
 * <p>V815: the acting office is pinned first (IncomeAccess.pin: a payment report is read only in a reader office), a Students Account
 * Officer with payment categories assigned is held to them, a Faculty Financial Controller to its faculty (OfficeScope.bound; its cohort
 * likewise), and two keys more are read for the drill-down of the income report: {@code item} (the report line) and {@code received}
 * (only payments that brought in money). The key {@code paid} is the database's own and is never read from a request.
 */
@Component
class EnquiryFilters {

    /** the statuses a payment row may have (finance.enquiry_status) */
    static final List<String> STATUSES = List.of("SUCCESSFUL", "PART_REFUNDED", "REFUNDED", "REVERSED", "PENDING", "EXPIRED", "SUPERSEDED");
    /** the payers the enquiry reads */
    static final List<String> SOURCES = List.of("STUDENT", "APPLICANT", "PG", "JUPEB", "IUT");
    /** the gateway buckets a row with no gateway of its own falls in (finance.enquiry_channel_bucket) */
    static final List<String> BUCKETS = List.of("LEGACY", "MANUAL/BANK", "WALLET", "CARRIED");
    /** the categories whose obligation the outstanding enquiry reads (finance.outstanding_enquiry) */
    static final Set<String> OBLIGATIONS = Set.of("SCHOOL_FEES", "GST", "EPS", "SIWES", "SUMMER_SEMESTER", "ACCEPTANCE", "TRANSFER", "HOSTEL");

    private final JdbcClient jdbc;
    private final OfficeScope scope;
    private final IncomeAccess access;

    EnquiryFilters(JdbcClient jdbc, OfficeScope scope, IncomeAccess access) {
        this.jdbc = jdbc;
        this.scope = scope;
        this.access = access;
    }

    /** the filters as bounded: what goes to the database, whether a College office asked, the College's faculties, whether a Faculty
     *  Financial Controller asked (its faculty is among the filters) and the acting office */
    record Applied(Map<String, Object> filters, boolean college, List<String> faculties, boolean facultyBound, String office) {

        String text(String key) {
            Object v = filters.get(key);
            return v == null ? null : String.valueOf(v);
        }

        @SuppressWarnings("unchecked")
        List<String> list(String key) {
            Object v = filters.get(key);
            return v instanceof List<?> l ? (List<String>) l : List.of();
        }

        /** what the screen is told was applied: the filters and the scope that bound them */
        Map<String, Object> describe() {
            Map<String, Object> out = new LinkedHashMap<>(filters);
            out.put("college", college);
            if (college) {
                out.put("facs", faculties);
            }
            out.put("facultyBound", facultyBound);
            out.put("office", office);
            return out;
        }
    }

    private static String one(MultiValueMap<String, String> p, String key) {
        String v = p == null ? null : p.getFirst(key);
        if (v == null || v.isBlank()) {
            return null;
        }
        String t = v.trim();
        if (t.length() > 120) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "The filter " + key + " is too long.");
        }
        return t;
    }

    private static List<String> many(MultiValueMap<String, String> p, String key) {
        List<String> out = new ArrayList<>();
        if (p == null || p.get(key) == null) {
            return out;
        }
        for (String v : p.get(key)) {
            if (v == null) continue;
            for (String part : v.split(",")) {
                String t = part.trim().toUpperCase(Locale.ROOT);
                if (!t.isEmpty() && !out.contains(t)) out.add(t);
            }
        }
        if (out.size() > 60) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "Too many values for " + key + ".");
        }
        return out;
    }

    private static DomainRuleViolation bad(String what) {
        return new DomainRuleViolation("ENQUIRY_FILTER", "The filter " + what + " is not one the enquiry reads.",
                new DomainRuleViolation.Remedy("Choose it from the lists on the screen.", "You"));
    }

    private static LocalDate day(String v, String key) {
        try {
            return v == null ? null : LocalDate.parse(v);
        } catch (DateTimeParseException e) {
            throw bad(key);
        }
    }

    /**
     * The filters of a request, held to the office's scope. {@code defaultSession}: a University-wide reader who names no session, no
     * date range and no reference, receipt or number reads the University's current session (the College's enquiry reads every session).
     */
    Applied build(MultiValueMap<String, String> p, boolean defaultSession) {
        access.pin();
        Map<String, Object> f = new LinkedHashMap<>();
        boolean college = scope.actingCollegeOffice();
        List<String> own = college ? scope.actingCollegeFaculties() : List.of();
        String fac = one(p, "faculty");
        String dept = one(p, "dept");
        String prog = one(p, "programme");
        if (college) {
            // the College's faculties, forced; a faculty, department or programme asked is held by OfficeScope.bound's rule (its faculty read
            // first, so a College of several faculties is not asked to name one before a department)
            if (fac != null || dept != null || prog != null) {
                String asked = fac;
                if (asked == null && dept != null) {
                    asked = jdbc.sql("SELECT faculty_code FROM ref.department WHERE upper(code) = upper(:d)").param("d", dept).query(String.class).optional().orElse(null);
                }
                if (asked == null && prog != null) {
                    asked = jdbc.sql("SELECT faculty_code FROM ref.programme WHERE upper(code) = upper(:p)").param("p", prog).query(String.class).optional().orElse(null);
                }
                if (asked == null) {
                    throw new DomainRuleViolation("SCOPE_COLLEGE", "That " + (dept != null ? "department" : "programme") + " is not in your college.",
                            new DomainRuleViolation.Remedy("Choose from your own college in the bar; your office bounds what you see.", "You"));
                }
                OfficeScope.Bound b = scope.bound(asked, dept, prog);
                fac = fac == null ? null : b.fac();
                dept = b.dept();
                prog = b.prog();
            }
            f.put("facs", own.isEmpty() ? List.of("__none__") : own);
        } else {
            OfficeScope.Bound b = scope.bound(fac, dept, prog);
            fac = b.fac();
            dept = b.dept();
            prog = b.prog();
        }
        put(f, "fac", fac == null ? null : fac.toUpperCase(Locale.ROOT));
        put(f, "dept", dept == null ? null : dept.toUpperCase(Locale.ROOT));
        put(f, "prog", prog == null ? null : prog.toUpperCase(Locale.ROOT));

        String session = one(p, "session");
        if (session != null && !session.matches("^\\d{4}/\\d{4}$")) throw bad("session");
        LocalDate from = day(one(p, "from"), "from");
        LocalDate to = day(one(p, "to"), "to");
        if (from != null && to != null && to.isBefore(from)) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "The date range ends before it begins.");
        }
        String ref = one(p, "ref");
        String receipt = one(p, "receipt");
        String number = one(p, "number");
        String jamb = one(p, "jamb");
        if (defaultSession && !college && session == null && from == null && to == null && ref == null && receipt == null && number == null && jamb == null) {
            session = jdbc.sql("SELECT policy.university_current_session()").query(String.class).optional().orElse(null);
            f.put("sessionDefaulted", session != null);
        }
        put(f, "session", session);
        put(f, "from", from == null ? null : from.toString());
        put(f, "to", to == null ? null : to.toString());
        String semester = one(p, "semester");
        if (semester != null) {
            if (!semester.matches("^[123]$")) throw bad("semester");
            f.put("semester", Integer.parseInt(semester));
        }
        String level = one(p, "level");
        if (level != null) {
            if (!level.matches("^[1-9]00$")) throw bad("level");
            f.put("level", Integer.parseInt(level));
        }
        String cohort = one(p, "cohort");
        if (cohort != null) {
            UUID id;
            try {
                id = UUID.fromString(cohort);
            } catch (IllegalArgumentException e) {
                throw bad("cohort");
            }
            String cf = jdbc.sql("SELECT p.faculty_code FROM college.batch b JOIN ref.programme p ON p.code = b.programme_code WHERE b.id = :b")
                    .param("b", id).query(String.class).optional().orElseThrow(() -> bad("cohort"));
            if (college && own.stream().noneMatch(cf::equalsIgnoreCase)) {
                throw new DomainRuleViolation("SCOPE_COLLEGE", "That cohort is not in your college.",
                        new DomainRuleViolation.Remedy("Choose from your own college in the bar; your office bounds what you see.", "You"));
            }
            if (access.facultyBound() && !cf.equalsIgnoreCase(access.forcedFaculty())) {
                throw new DomainRuleViolation("SCOPE_FACULTY", "That cohort is not in your faculty.",
                        new DomainRuleViolation.Remedy("Choose from your own faculty in the bar; your office bounds what you see.", "You"));
            }
            f.put("cohort", id.toString());
        }
        String adm = one(p, "adm");
        if (adm != null && !adm.matches("^\\d{4}/\\d{4}$")) throw bad("admission year");
        put(f, "adm", adm);

        List<String> cats = many(p, "category");
        if (!cats.isEmpty()) {
            List<String> known = jdbc.sql("SELECT code FROM finance.payment_category").query(String.class).list();
            for (String c : cats) {
                if (!known.contains(c)) throw bad("category " + c);
            }
            f.put("cats", cats);
        }
        // V815: a Students Account Officer with categories assigned reads those alone (none assigned: every category, as before)
        List<String> assigned = access.assignedCategories();
        if (!assigned.isEmpty()) {
            if (cats.isEmpty()) {
                f.put("cats", assigned);
            } else {
                for (String c : cats) {
                    if (!assigned.contains(c)) {
                        throw new DomainRuleViolation("SCOPE_CATEGORY", "That payment category is not one assigned to you.",
                                new DomainRuleViolation.Remedy("Choose from the categories the Bursar assigned to you.", "Bursar"));
                    }
                }
            }
        }
        String purpose = one(p, "purpose");
        if (purpose != null) {
            purpose = purpose.toUpperCase(Locale.ROOT);
            if (!Boolean.TRUE.equals(jdbc.sql("SELECT EXISTS (SELECT 1 FROM finance.payment_purpose WHERE code = :c)").param("c", purpose).query(Boolean.class).single())
                    && !"OTHER".equals(purpose)) {
                throw bad("purpose");
            }
            f.put("purpose", purpose);
        }
        List<String> status = many(p, "status");
        for (String s : status) {
            if (!STATUSES.contains(s)) throw bad("status " + s);
        }
        if (!status.isEmpty()) f.put("status", status);
        put(f, "channel", one(p, "channel"));
        String gateway = one(p, "gateway");
        if (gateway != null) {
            gateway = BUCKETS.contains(gateway.toUpperCase(Locale.ROOT)) ? gateway.toUpperCase(Locale.ROOT) : gateway.toLowerCase(Locale.ROOT);
            f.put("gateway", gateway);
        }
        put(f, "ref", ref);
        put(f, "receipt", receipt);
        BigDecimal amin = amount(one(p, "amin"), "minimum amount");
        BigDecimal amax = amount(one(p, "amax"), "maximum amount");
        if (amin != null && amax != null && amax.compareTo(amin) < 0) {
            throw new DomainRuleViolation("ENQUIRY_FILTER", "The amount range ends below where it begins.");
        }
        if (amin != null) f.put("amin", amin);
        if (amax != null) f.put("amax", amax);
        put(f, "name", one(p, "name"));
        put(f, "number", number);
        put(f, "jamb", jamb);
        String sex = one(p, "sex");
        if (sex != null) {
            sex = sex.toUpperCase(Locale.ROOT).substring(0, 1);
            if (!sex.equals("M") && !sex.equals("F")) throw bad("gender");
            f.put("sex", sex);
        }
        String sstatus = one(p, "sstatus");
        if (sstatus != null) {
            if (!sstatus.matches("^[A-Za-z_]{2,30}$")) throw bad("student status");
            f.put("sstatus", sstatus.toUpperCase(Locale.ROOT));
        }
        String src = one(p, "src");
        if (src != null) {
            src = src.toUpperCase(Locale.ROOT);
            if (!SOURCES.contains(src)) throw bad("payer");
            f.put("src", src);
        }
        put(f, "q", one(p, "q"));
        // V815: the report line a drill-down opens (upper case, single spaces: how the database names a line), and only the payments that
        // brought in money; a client's `paid` is never read
        String item = one(p, "item");
        if (item != null) {
            String t = item.toUpperCase(Locale.ROOT).replaceAll("\\s+", " ").trim();
            if (!t.isEmpty()) f.put("item", t);
        }
        String received = one(p, "received");
        if ("1".equals(received) || "true".equalsIgnoreCase(received)) {
            f.put("received", Boolean.TRUE);
        }
        return new Applied(f, college, own, access.facultyBound(), access.office());
    }

    private static BigDecimal amount(String v, String what) {
        if (v == null) return null;
        try {
            BigDecimal b = new BigDecimal(v.replace(",", ""));
            if (b.signum() < 0) throw bad(what);
            return b;
        } catch (NumberFormatException e) {
            throw bad(what);
        }
    }

    private static void put(Map<String, Object> f, String key, Object value) {
        if (value != null) {
            f.put(key, value);
        }
    }
}
