package ng.edu.moaum.portal.finance;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Optional;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

/**
 * V815: the periods of the income report — every period of the Bursary's brief resolved to Lagos calendar days. Pure: no Spring, no
 * database, no clock. The Lagos date of "today" is an input (the controller reads it from the database), so a test fixes it; the
 * academic sessions come through {@link Sessions}.
 *
 * <p>Rules (spec 0.4 to 0.6, 2.5): the week begins on Monday; quarters are calendar quarters; a period whose end is today or later is
 * capped at today and flagged partial (the open day is always partial); a custom range is used as typed and flagged partial when it
 * reaches today; a period that has not begun is refused (INCOME_PERIOD_FUTURE). The previous period of a comparison is the whole
 * preceding unit of the same kind, never capped (Q1 compares with Q4 of the year before). An academic session is the date window that
 * TILES the calendar: it starts the day after the previous session ended when that day is before the session's own start (the gap
 * between two sessions belongs to the session the money is collected towards), else on its own first day.
 */
public final class IncomePeriods {

    private IncomePeriods() {
    }

    public static final ZoneId LAGOS = ZoneId.of("Africa/Lagos");

    /** a period the report covers: its window (inclusive Lagos days), whether it is still open, and the session it is */
    public record Period(String key, String label, LocalDate from, LocalDate to, boolean partial, String session, boolean startsBeforeSession) {
    }

    /** the current period and the one it is compared with (null when none exists, and why) */
    public record Resolved(Period current, Period previous, String previousReason) {
    }

    /** the academic sessions of the register, as the controller reads them from policy.academic_session */
    public interface Sessions {

        /** the session's own dates, and the day the session before it ended (null when there is none) */
        record Span(LocalDate startsOn, LocalDate endsOn, LocalDate previousEndsOn) {
        }

        Optional<Span> of(String name);

        /** policy.university_current_session() */
        Optional<String> current();

        /** policy.session_before(name, 1): the name of the session before, which may not be on the register */
        Optional<String> before(String name);
    }

    /** a choice of the period list: what it is called and what more it needs (null | "year" | "session" | "range") */
    public record Preset(String key, String label, String needs) {
    }

    public static final List<Preset> PRESETS = List.of(
            new Preset("today", "Today", null),
            new Preset("yesterday", "Yesterday", null),
            new Preset("this_week", "Current week", null),
            new Preset("previous_week", "Previous week", null),
            new Preset("this_month", "Current month", null),
            new Preset("previous_month", "Previous month", null),
            new Preset("this_quarter", "Current quarter", null),
            new Preset("previous_quarter", "Previous quarter", null),
            new Preset("q1", "First quarter", "year"),
            new Preset("q2", "Second quarter", "year"),
            new Preset("q3", "Third quarter", "year"),
            new Preset("q4", "Fourth quarter", "year"),
            new Preset("h1", "First half of the year", "year"),
            new Preset("h2", "Second half of the year", "year"),
            new Preset("this_year", "Current calendar year", null),
            new Preset("previous_year", "Previous calendar year", null),
            new Preset("year", "Calendar year", "year"),
            new Preset("this_session", "Current academic session", null),
            new Preset("previous_session", "Previous academic session", null),
            new Preset("session", "Academic session", "session"),
            new Preset("custom", "Custom dates", "range"));

    static final int MAX_CUSTOM_DAYS = 3_660;
    private static final String NO_EARLIER_SESSION = "No earlier academic session is on the register";

    /** a window before it is capped: the whole unit */
    private record Unit(String key, String label, LocalDate from, LocalDate end, String session, boolean startsBeforeSession) {
    }

    private enum Kind { DAY, WEEK, MONTH, QUARTER, HALF, YEAR }

    /** the heading of the report, as the Bursary's brief writes it */
    public static String heading(LocalDate from, LocalDate to) {
        return "INCOME PER LINE ITEMS FROM " + from + " TO " + to;
    }

    private static DomainRuleViolation bad(String detail) {
        return new DomainRuleViolation("INCOME_PERIOD", detail,
                new DomainRuleViolation.Remedy("Choose a period from the list, and the year, session or dates it asks for.", "You"));
    }

    private static DomainRuleViolation future(LocalDate from) {
        return new DomainRuleViolation("INCOME_PERIOD_FUTURE", "That period begins on " + from + ", which has not come: there is nothing to report yet.",
                new DomainRuleViolation.Remedy("Choose a period that has begun.", "You"));
    }

    private static String label(String key) {
        for (Preset p : PRESETS) {
            if (p.key().equals(key)) return p.label();
        }
        throw bad("That period is not one the report reads.");
    }

    /**
     * The period asked for and the one it is compared with.
     *
     * @param key           one of {@link #PRESETS}
     * @param year          the calendar year of q1..q4, h1, h2 and year; null reads the year of today (for a quarter or a half, the
     *                      latest one that has begun)
     * @param periodSession the academic session of the period "session"
     * @param from          the first day of a custom range
     * @param to            the last day of a custom range
     * @param today         the Lagos date today
     */
    public static Resolved resolve(String key, Integer year, String periodSession, LocalDate from, LocalDate to, LocalDate today, Sessions sessions) {
        if (key == null || key.isBlank()) key = "this_month";
        key = key.trim().toLowerCase(java.util.Locale.ROOT);
        if (today == null) throw new IllegalArgumentException("today is required");
        switch (key) {
            case "today":
                return day(key, today, today);
            case "yesterday":
                return day(key, today.minusDays(1), today);
            case "this_week":
                return calendar(key, Kind.WEEK, today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)), today, label(key));
            case "previous_week":
                return calendar(key, Kind.WEEK, today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(1), today, label(key));
            case "this_month":
                return calendar(key, Kind.MONTH, today.withDayOfMonth(1), today, label(key));
            case "previous_month":
                return calendar(key, Kind.MONTH, today.withDayOfMonth(1).minusMonths(1), today, label(key));
            case "this_quarter":
                return calendar(key, Kind.QUARTER, quarterStart(today), today, label(key));
            case "previous_quarter":
                return calendar(key, Kind.QUARTER, quarterStart(today).minusMonths(3), today, label(key));
            case "q1", "q2", "q3", "q4": {
                int q = key.charAt(1) - '0';
                int y = year(year, today, LocalDate.of(1, (q - 1) * 3 + 1, 1));
                return calendar(key, Kind.QUARTER, LocalDate.of(y, (q - 1) * 3 + 1, 1), today, label(key) + " of " + y);
            }
            case "h1", "h2": {
                boolean second = key.equals("h2");
                int y = year(year, today, LocalDate.of(1, second ? 7 : 1, 1));
                return calendar(key, Kind.HALF, LocalDate.of(y, second ? 7 : 1, 1), today, (second ? "Second half of " : "First half of ") + y);
            }
            case "this_year":
                return calendar(key, Kind.YEAR, LocalDate.of(today.getYear(), 1, 1), today, label(key));
            case "previous_year":
                return calendar(key, Kind.YEAR, LocalDate.of(today.getYear() - 1, 1, 1), today, label(key));
            case "year": {
                int y = year == null ? today.getYear() : checkedYear(year);
                return calendar(key, Kind.YEAR, LocalDate.of(y, 1, 1), today, "Calendar year " + y);
            }
            case "this_session": {
                String name = sessions.current().orElseThrow(() -> new DomainRuleViolation("INCOME_SESSION_UNKNOWN",
                        "No academic session is current on the register."));
                return session(key, label(key), name, today, sessions);
            }
            case "previous_session": {
                String cur = sessions.current().orElseThrow(() -> new DomainRuleViolation("INCOME_SESSION_UNKNOWN",
                        "No academic session is current on the register."));
                Optional<String> before = sessions.before(cur);
                if (before.isEmpty() || sessions.of(before.get()).isEmpty()) {
                    throw new DomainRuleViolation("INCOME_SESSION_UNKNOWN", "No earlier academic session is on the register.");
                }
                return session(key, label(key), before.get(), today, sessions);
            }
            case "session": {
                if (periodSession == null || !periodSession.trim().matches("^\\d{4}/\\d{4}$")) {
                    throw bad("An academic session is written like 2025/2026.");
                }
                String name = periodSession.trim();
                return session(key, "Academic session " + name, name, today, sessions);
            }
            case "custom":
                return custom(from, to, today);
            default:
                throw bad("That period is not one the report reads.");
        }
    }

    private static int checkedYear(int y) {
        if (y < 1900 || y > 9999) throw bad("That year is not one the report reads.");
        return y;
    }

    /** a quarter or half with no year is the latest one that has begun: this year's when its first day is not after today */
    private static int year(Integer year, LocalDate today, LocalDate firstDayInAnyYear) {
        if (year != null) return checkedYear(year);
        LocalDate first = LocalDate.of(today.getYear(), firstDayInAnyYear.getMonth(), 1);
        return first.isAfter(today) ? today.getYear() - 1 : today.getYear();
    }

    private static LocalDate quarterStart(LocalDate d) {
        return LocalDate.of(d.getYear(), ((d.getMonthValue() - 1) / 3) * 3 + 1, 1);
    }

    private static LocalDate unitEnd(Kind kind, LocalDate from) {
        return switch (kind) {
            case DAY -> from;
            case WEEK -> from.plusDays(6);
            case MONTH -> from.plusMonths(1).minusDays(1);
            case QUARTER -> from.plusMonths(3).minusDays(1);
            case HALF -> from.plusMonths(6).minusDays(1);
            case YEAR -> from.plusYears(1).minusDays(1);
        };
    }

    private static LocalDate unitBefore(Kind kind, LocalDate from) {
        return switch (kind) {
            case DAY -> from.minusDays(1);
            case WEEK -> from.minusWeeks(1);
            case MONTH -> from.minusMonths(1);
            case QUARTER -> from.minusMonths(3);
            case HALF -> from.minusMonths(6);
            case YEAR -> from.minusYears(1);
        };
    }

    private static String previousKey(Kind kind) {
        return switch (kind) {
            case DAY -> "previous_day";
            case WEEK -> "previous_week";
            case MONTH -> "previous_month";
            case QUARTER -> "previous_quarter";
            case HALF -> "previous_half";
            case YEAR -> "previous_year";
        };
    }

    private static String previousLabel(Kind kind) {
        return switch (kind) {
            case DAY -> "Previous day";
            case WEEK -> "Previous week";
            case MONTH -> "Previous month";
            case QUARTER -> "Previous quarter";
            case HALF -> "Previous half of the year";
            case YEAR -> "Previous calendar year";
        };
    }

    private static Resolved day(String key, LocalDate d, LocalDate today) {
        return calendar(key, Kind.DAY, d, today, label(key));
    }

    /** a calendar unit: capped at today, flagged partial while it is open; the previous is the whole unit before it */
    private static Resolved calendar(String key, Kind kind, LocalDate from, LocalDate today, String label) {
        LocalDate end = unitEnd(kind, from);
        Period current = capped(new Unit(key, label, from, end, null, false), today);
        LocalDate pf = unitBefore(kind, from);
        Period previous = new Period(previousKey(kind), previousLabel(kind), pf, unitEnd(kind, pf), false, null, false);
        return new Resolved(current, previous, null);
    }

    private static Period capped(Unit u, LocalDate today) {
        if (u.from().isAfter(today)) throw future(u.from());
        boolean partial = !u.end().isBefore(today);
        return new Period(u.key(), u.label(), u.from(), partial ? today : u.end(), partial, u.session(), u.startsBeforeSession());
    }

    /** a session's window: the day after the previous session ended when that is before its own start, else its own first day */
    private static Unit window(String key, String label, String name, Sessions sessions) {
        Sessions.Span s = sessions.of(name).orElseThrow(() -> new DomainRuleViolation("INCOME_SESSION_UNKNOWN",
                "The academic session " + name + " is not on the register.",
                new DomainRuleViolation.Remedy("Choose a session from the list.", "You")));
        LocalDate from = s.startsOn();
        boolean before = false;
        if (s.previousEndsOn() != null && s.previousEndsOn().plusDays(1).isBefore(s.startsOn())) {
            from = s.previousEndsOn().plusDays(1);
            before = true;
        }
        return new Unit(key, label, from, s.endsOn(), name, before);
    }

    private static Resolved session(String key, String label, String name, LocalDate today, Sessions sessions) {
        Period current = capped(window(key, label, name, sessions), today);
        Period previous = null;
        String reason = NO_EARLIER_SESSION;
        Optional<String> before = sessions.before(name);
        if (before.isPresent() && sessions.of(before.get()).isPresent()) {
            Unit u = window("previous_session", "Previous academic session", before.get(), sessions);
            previous = new Period(u.key(), u.label(), u.from(), u.end(), false, u.session(), u.startsBeforeSession());
            reason = null;
        }
        return new Resolved(current, previous, reason);
    }

    private static Resolved custom(LocalDate from, LocalDate to, LocalDate today) {
        if (from == null || to == null) throw bad("A custom period needs a first and a last day.");
        if (to.isBefore(from)) throw bad("The last day is before the first.");
        long days = ChronoUnit.DAYS.between(from, to) + 1;
        if (days > MAX_CUSTOM_DAYS) throw bad("A custom period is at most " + MAX_CUSTOM_DAYS + " days.");
        if (from.isAfter(today)) throw future(from);
        Period current = new Period("custom", "Custom dates", from, to, !to.isBefore(today), null, false);
        LocalDate pt = from.minusDays(1);
        LocalDate pf = from.minusDays(days);
        Period previous = new Period("previous_period", "Previous " + days + (days == 1 ? " day" : " days"), pf, pt, false, null, false);
        return new Resolved(current, previous, null);
    }
}
