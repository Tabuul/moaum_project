package ng.edu.moaum.portal.finance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.junit.jupiter.api.Test;

/**
 * V815: the income report's periods. Pure: the Lagos date is an input (the class has no time zone logic of its own) and the register of
 * academic sessions is the test's own. Every preset on Tuesday 8 December 2026, then the boundaries — a leap year, the first of January,
 * a week across a year, the last day of a month and of a year, a custom range — and the academic sessions, whose windows TILE the
 * calendar (a session begins the day after the previous one ended when that day is before its own first day, so the money paid between
 * two sessions belongs to the session it was paid towards).
 */
class IncomePeriodsTest {

    static final LocalDate TODAY = LocalDate.of(2026, 12, 8);

    private static LocalDate d(String iso) {
        return LocalDate.parse(iso);
    }

    /** the University's register as the seeds leave it, with a one-month gap between two sessions, a first session with no predecessor and an overlap */
    static final class Register implements IncomePeriods.Sessions {
        private final Map<String, Span> spans = Map.of(
                "2024/2025", new Span(d("2024-10-01"), d("2025-08-31"), null),
                "2025/2026", new Span(d("2025-10-01"), d("2026-08-31"), d("2025-08-31")),
                "2026/2027", new Span(d("2026-10-01"), d("2027-08-31"), d("2026-08-31")),
                "2027/2028", new Span(d("2027-08-01"), d("2028-07-31"), d("2027-08-31")));
        private final String current;

        Register(String current) {
            this.current = current;
        }

        @Override
        public Optional<Span> of(String name) {
            return Optional.ofNullable(spans.get(name));
        }

        @Override
        public Optional<String> current() {
            return Optional.ofNullable(current);
        }

        @Override
        public Optional<String> before(String name) {
            if (name == null || !name.matches("\\d{4}/\\d{4}")) return Optional.empty();
            int y = Integer.parseInt(name.substring(0, 4)) - 1;
            String b = y + "/" + (y + 1);
            return spans.containsKey(b) ? Optional.of(b) : Optional.empty();
        }
    }

    private static IncomePeriods.Resolved at(LocalDate today, String key) {
        return IncomePeriods.resolve(key, null, null, null, null, today, new Register("2026/2027"));
    }

    private static IncomePeriods.Resolved at(String key) {
        return at(TODAY, key);
    }

    private static IncomePeriods.Resolved year(String key, int year) {
        return IncomePeriods.resolve(key, year, null, null, null, TODAY, new Register("2026/2027"));
    }

    private static void window(IncomePeriods.Period p, String from, String to, boolean partial) {
        assertThat(p).isNotNull();
        assertThat(p.from()).as("from").isEqualTo(d(from));
        assertThat(p.to()).as("to").isEqualTo(d(to));
        assertThat(p.partial()).as("partial").isEqualTo(partial);
    }

    private static String codeOf(Throwable t) {
        assertThat(t).isInstanceOf(DomainRuleViolation.class);
        return ((DomainRuleViolation) t).code();
    }

    // ── the list of periods the screen offers ──

    @Test
    void thePresetsAreTheBriefsOwnInTheBriefsOrder() {
        List<String> keys = IncomePeriods.PRESETS.stream().map(IncomePeriods.Preset::key).toList();
        assertThat(keys).containsExactly("today", "yesterday", "this_week", "previous_week", "this_month", "previous_month", "this_quarter",
                "previous_quarter", "q1", "q2", "q3", "q4", "h1", "h2", "this_year", "previous_year", "year", "this_session", "previous_session",
                "session", "custom");
        Map<String, IncomePeriods.Preset> byKey = new java.util.LinkedHashMap<>();
        IncomePeriods.PRESETS.forEach(p -> byKey.put(p.key(), p));
        assertThat(byKey.get("this_month").label()).isEqualTo("Current month");
        assertThat(byKey.get("previous_week").label()).isEqualTo("Previous week");
        assertThat(byKey.get("q1").label()).isEqualTo("First quarter");
        assertThat(byKey.get("q4").label()).isEqualTo("Fourth quarter");
        assertThat(byKey.get("h1").label()).isEqualTo("First half of the year");
        assertThat(byKey.get("h2").label()).isEqualTo("Second half of the year");
        assertThat(byKey.get("this_year").label()).isEqualTo("Current calendar year");
        assertThat(byKey.get("this_session").label()).isEqualTo("Current academic session");
        assertThat(byKey.get("custom").label()).isEqualTo("Custom dates");
        for (String k : List.of("q1", "q2", "q3", "q4", "h1", "h2", "year")) assertThat(byKey.get(k).needs()).as(k).isEqualTo("year");
        assertThat(byKey.get("session").needs()).isEqualTo("session");
        assertThat(byKey.get("custom").needs()).isEqualTo("range");
        for (String k : List.of("today", "yesterday", "this_week", "this_month", "this_quarter", "this_year", "this_session", "previous_session")) {
            assertThat(byKey.get(k).needs()).as(k).isNull();
        }
    }

    @Test
    void theHeadingIsTheOfficialLineWithIsoDates() {
        assertThat(IncomePeriods.heading(d("2026-10-01"), d("2026-10-31"))).isEqualTo("INCOME PER LINE ITEMS FROM 2026-10-01 TO 2026-10-31");
        assertThat(IncomePeriods.heading(d("2028-02-29"), d("2028-02-29"))).isEqualTo("INCOME PER LINE ITEMS FROM 2028-02-29 TO 2028-02-29");
        assertThat(IncomePeriods.LAGOS.getId()).isEqualTo("Africa/Lagos");
    }

    // ── every preset on Tuesday 8 December 2026 ──

    @Test
    void todayAndYesterday() {
        IncomePeriods.Resolved today = at("today");
        window(today.current(), "2026-12-08", "2026-12-08", true);                       // the open day is always partial
        window(today.previous(), "2026-12-07", "2026-12-07", false);
        IncomePeriods.Resolved yesterday = at("yesterday");
        window(yesterday.current(), "2026-12-07", "2026-12-07", false);
        window(yesterday.previous(), "2026-12-06", "2026-12-06", false);
    }

    @Test
    void weeksStartOnMondayAndTheCurrentOneIsCappedAtToday() {
        IncomePeriods.Resolved week = at("this_week");
        window(week.current(), "2026-12-07", "2026-12-08", true);                        // Monday 7th .. today (capped; the week ends Sunday the 13th)
        window(week.previous(), "2026-11-30", "2026-12-06", false);                      // the whole week before, never capped
        IncomePeriods.Resolved before = at("previous_week");
        window(before.current(), "2026-11-30", "2026-12-06", false);
        window(before.previous(), "2026-11-23", "2026-11-29", false);
    }

    @Test
    void monthsAndTheMonthBeforeAreWholeUnits() {
        IncomePeriods.Resolved month = at("this_month");
        window(month.current(), "2026-12-01", "2026-12-08", true);
        window(month.previous(), "2026-11-01", "2026-11-30", false);
        assertThat(month.current().key()).isEqualTo("this_month");
        assertThat(month.previous().key()).isEqualTo("previous_month");
        assertThat(month.previous().label()).isEqualTo("Previous month");
        IncomePeriods.Resolved last = at("previous_month");
        window(last.current(), "2026-11-01", "2026-11-30", false);
        window(last.previous(), "2026-10-01", "2026-10-31", false);
    }

    @Test
    void calendarQuartersAndTheCurrentOneCapped() {
        IncomePeriods.Resolved q = at("this_quarter");
        window(q.current(), "2026-10-01", "2026-12-08", true);
        window(q.previous(), "2026-07-01", "2026-09-30", false);
        IncomePeriods.Resolved last = at("previous_quarter");
        window(last.current(), "2026-07-01", "2026-09-30", false);
        window(last.previous(), "2026-04-01", "2026-06-30", false);
    }

    @Test
    void theNamedQuartersOfAYearCompareWithTheQuarterThatPrecedesThemNotTheSameQuarterOfLastYear() {
        window(year("q1", 2026).current(), "2026-01-01", "2026-03-31", false);
        window(year("q1", 2026).previous(), "2025-10-01", "2025-12-31", false);          // Q1 against Q4 of the year before
        window(year("q2", 2026).current(), "2026-04-01", "2026-06-30", false);
        window(year("q2", 2026).previous(), "2026-01-01", "2026-03-31", false);
        window(year("q3", 2026).current(), "2026-07-01", "2026-09-30", false);
        window(year("q3", 2026).previous(), "2026-04-01", "2026-06-30", false);
        window(year("q4", 2026).current(), "2026-10-01", "2026-12-08", true);            // begun, not over: capped and partial
        window(year("q4", 2026).previous(), "2026-07-01", "2026-09-30", false);
        window(year("q1", 2025).current(), "2025-01-01", "2025-03-31", false);
        window(year("q1", 2025).previous(), "2024-10-01", "2024-12-31", false);
        window(year("q4", 2025).current(), "2025-10-01", "2025-12-31", false);
    }

    @Test
    void halvesOfTheYear() {
        window(year("h1", 2026).current(), "2026-01-01", "2026-06-30", false);
        window(year("h1", 2026).previous(), "2025-07-01", "2025-12-31", false);
        window(year("h2", 2026).current(), "2026-07-01", "2026-12-08", true);
        window(year("h2", 2026).previous(), "2026-01-01", "2026-06-30", false);
        window(year("h2", 2025).current(), "2025-07-01", "2025-12-31", false);
    }

    @Test
    void calendarYears() {
        window(at("this_year").current(), "2026-01-01", "2026-12-08", true);
        window(at("this_year").previous(), "2025-01-01", "2025-12-31", false);
        window(at("previous_year").current(), "2025-01-01", "2025-12-31", false);
        window(at("previous_year").previous(), "2024-01-01", "2024-12-31", false);
        window(year("year", 2024).current(), "2024-01-01", "2024-12-31", false);
        window(year("year", 2024).previous(), "2023-01-01", "2023-12-31", false);
    }

    // ── a period that has not begun is refused; a quarter or half asked with no year is the latest that has ──

    @Test
    void aWindowThatStartsAfterTodayIsRefused() {
        assertThatThrownBy(() -> year("year", 2027)).satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
        assertThatThrownBy(() -> year("q1", 2027)).satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
        assertThatThrownBy(() -> year("h2", 2027)).satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
        assertThatThrownBy(() -> IncomePeriods.resolve("custom", null, null, d("2026-12-09"), d("2026-12-20"), TODAY, new Register("2026/2027")))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
        // an explicit year of a quarter that has not begun is refused even though last year's would be the default
        LocalDate march = d("2026-03-10");
        assertThatThrownBy(() -> IncomePeriods.resolve("q4", 2026, null, null, null, march, new Register("2025/2026")))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
    }

    @Test
    void aQuarterOrHalfAskedWithNoYearIsTheLatestOneThatHasBegun() {
        LocalDate march = d("2026-03-10");
        window(at(march, "q4").current(), "2025-10-01", "2025-12-31", false);             // chosen in March: last year's, and whole
        window(at(march, "q4").previous(), "2025-07-01", "2025-09-30", false);
        window(at(march, "h2").current(), "2025-07-01", "2025-12-31", false);
        window(at(march, "q2").current(), "2025-04-01", "2025-06-30", false);              // April 2026 has not begun
        window(at(march, "q1").current(), "2026-01-01", "2026-03-10", true);              // begun: this year, capped
        window(at(march, "h1").current(), "2026-01-01", "2026-03-10", true);
        window(at(TODAY, "q4").current(), "2026-10-01", "2026-12-08", true);
    }

    // ── partial: the open day is always partial ──

    @Test
    void thePeriodThatEndsTodayIsPartialWhateverItsUnit() {
        window(at(d("2026-12-31"), "this_year").current(), "2026-01-01", "2026-12-31", true);        // the last day of the year: still open
        window(at(d("2026-11-30"), "this_month").current(), "2026-11-01", "2026-11-30", true);       // the last day of a month
        window(at(d("2026-12-31"), "this_quarter").current(), "2026-10-01", "2026-12-31", true);
        window(at(d("2026-12-31"), "today").current(), "2026-12-31", "2026-12-31", true);
        // a custom range keeps its own end and is partial when it reaches today
        IncomePeriods.Resolved reaches = IncomePeriods.resolve("custom", null, null, d("2026-12-01"), d("2026-12-08"), TODAY, new Register("2026/2027"));
        window(reaches.current(), "2026-12-01", "2026-12-08", true);
        IncomePeriods.Resolved past = IncomePeriods.resolve("custom", null, null, d("2026-11-01"), d("2026-11-30"), TODAY, new Register("2026/2027"));
        window(past.current(), "2026-11-01", "2026-11-30", false);
        IncomePeriods.Resolved beyond = IncomePeriods.resolve("custom", null, null, d("2026-12-01"), d("2026-12-10"), TODAY, new Register("2026/2027"));
        window(beyond.current(), "2026-12-01", "2026-12-10", true);                                    // the typed end is kept, not capped
    }

    // ── boundaries ──

    @Test
    void aLeapYearAndTheEndsOfMonths() {
        IncomePeriods.Resolved leap = at(d("2028-02-29"), "this_month");
        window(leap.current(), "2028-02-01", "2028-02-29", true);
        window(leap.previous(), "2028-01-01", "2028-01-31", false);
        window(at(d("2028-03-05"), "previous_month").current(), "2028-02-01", "2028-02-29", false);   // 29 days
        window(at(d("2026-03-15"), "previous_month").current(), "2026-02-01", "2026-02-28", false);   // 28 days
        window(at(d("2026-05-15"), "previous_month").current(), "2026-04-01", "2026-04-30", false);   // 30 days
        window(at(d("2026-04-15"), "previous_month").current(), "2026-03-01", "2026-03-31", false);   // 31 days
        IncomePeriods.Resolved q1 = IncomePeriods.resolve("q1", 2028, null, null, null, d("2028-12-01"), new Register("2026/2027"));
        window(q1.current(), "2028-01-01", "2028-03-31", false);
        window(q1.previous(), "2027-10-01", "2027-12-31", false);
    }

    @Test
    void theFirstOfJanuaryReadsTheQuarterAndMonthBeforeInTheYearBefore() {
        LocalDate first = d("2026-01-01");
        window(at(first, "previous_quarter").current(), "2025-10-01", "2025-12-31", false);
        window(at(first, "previous_quarter").previous(), "2025-07-01", "2025-09-30", false);
        window(at(first, "previous_month").current(), "2025-12-01", "2025-12-31", false);
        window(at(first, "this_year").current(), "2026-01-01", "2026-01-01", true);
        window(at(first, "this_year").previous(), "2025-01-01", "2025-12-31", false);
        window(at(first, "this_quarter").current(), "2026-01-01", "2026-01-01", true);
        window(at(first, "this_quarter").previous(), "2025-10-01", "2025-12-31", false);
    }

    @Test
    void aWeekThatStraddlesAMonthAndAYear() {
        // Saturday 2 January 2027: the week began on Monday 28 December 2026
        window(at(d("2027-01-02"), "this_week").current(), "2026-12-28", "2027-01-02", true);
        window(at(d("2027-01-02"), "this_week").previous(), "2026-12-21", "2026-12-27", false);
        // Tuesday 5 January 2027: last week was Monday 28 December to Sunday 3 January
        window(at(d("2027-01-05"), "previous_week").current(), "2026-12-28", "2027-01-03", false);
        // a week that ends in the next month: Monday 25 May 2026 .. Sunday 31 May; and 30 March .. 5 April
        window(at(d("2026-06-03"), "previous_week").current(), "2026-05-25", "2026-05-31", false);
        window(at(d("2026-04-08"), "previous_week").current(), "2026-03-30", "2026-04-05", false);
    }

    // ── custom dates ──

    @Test
    void aCustomRangeIsComparedWithTheSameNumberOfDaysBeforeIt() {
        IncomePeriods.Resolved ten = IncomePeriods.resolve("custom", null, null, d("2026-12-01"), d("2026-12-10"), TODAY, new Register("2026/2027"));
        window(ten.previous(), "2026-11-21", "2026-11-30", false);                         // ten days ending the day before `from`
        IncomePeriods.Resolved november = IncomePeriods.resolve("custom", null, null, d("2026-11-01"), d("2026-11-30"), TODAY, new Register("2026/2027"));
        window(november.previous(), "2026-10-02", "2026-10-31", false);                    // thirty days
        IncomePeriods.Resolved one = IncomePeriods.resolve("custom", null, null, d("2026-11-15"), d("2026-11-15"), TODAY, new Register("2026/2027"));
        window(one.previous(), "2026-11-14", "2026-11-14", false);
    }

    @Test
    void aCustomRangeNeedsBothDatesInOrderAndAReasonableSpan() {
        Register r = new Register("2026/2027");
        assertThatThrownBy(() -> IncomePeriods.resolve("custom", null, null, d("2026-12-05"), d("2026-12-01"), TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        assertThatThrownBy(() -> IncomePeriods.resolve("custom", null, null, null, d("2026-12-01"), TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        assertThatThrownBy(() -> IncomePeriods.resolve("custom", null, null, d("2026-11-01"), null, TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        assertThatThrownBy(() -> IncomePeriods.resolve("custom", null, null, d("2015-01-01"), d("2026-12-01"), TODAY, r))      // about 4,350 days
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        IncomePeriods.Resolved long2020 = IncomePeriods.resolve("custom", null, null, d("2020-01-01"), d("2026-12-01"), TODAY, r);   // about 2,500 days
        window(long2020.current(), "2020-01-01", "2026-12-01", false);
    }

    @Test
    void anUnknownOrMissingKeyIsRefused() {
        Register r = new Register("2026/2027");
        assertThatThrownBy(() -> IncomePeriods.resolve("last_fortnight", null, null, null, null, TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        assertThatThrownBy(() -> IncomePeriods.resolve("", null, null, null, null, TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
        // the named-session preset with no session given
        assertThatThrownBy(() -> IncomePeriods.resolve("session", null, null, null, null, TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD"));
    }

    // ── the academic sessions: windows that tile the calendar ──

    @Test
    void theCurrentSessionBeginsTheDayAfterThePreviousOneEndedSoThePaymentsOfTheGapAreItsOwn() {
        IncomePeriods.Resolved s = at("this_session");
        // 2025/2026 ends 2026-08-31 and 2026/2027 starts 2026-10-01: 1-30 September belong to the later one
        window(s.current(), "2026-09-01", "2026-12-08", true);
        assertThat(s.current().startsBeforeSession()).isTrue();
        assertThat(s.current().session()).isEqualTo("2026/2027");
        window(s.previous(), "2025-09-01", "2026-08-31", false);                           // the whole previous window, never capped
        assertThat(s.previous().session()).isEqualTo("2025/2026");
    }

    @Test
    void thePreviousSessionIsTheWholeSessionBeforeAndItsPredecessorIsTheOneBefore() {
        IncomePeriods.Resolved s = at("previous_session");
        window(s.current(), "2025-09-01", "2026-08-31", false);
        assertThat(s.current().startsBeforeSession()).isTrue();
        window(s.previous(), "2024-10-01", "2025-08-31", false);                           // 2024/2025 has no predecessor: its own first day
        assertThat(s.previous().startsBeforeSession()).isFalse();
    }

    @Test
    void theFirstSessionWithNoPredecessorStartsOnItsOwnFirstDayAndHasNothingToCompareWith() {
        IncomePeriods.Resolved s = IncomePeriods.resolve("session", null, "2024/2025", null, null, TODAY, new Register("2026/2027"));
        window(s.current(), "2024-10-01", "2025-08-31", false);
        assertThat(s.current().startsBeforeSession()).isFalse();
        assertThat(s.previous()).isNull();
        assertThat(s.previousReason()).isEqualTo("No earlier academic session is on the register");
    }

    @Test
    void overlappingSessionsKeepTheirOwnFirstDay() {
        // 2027/2028 starts 2027-08-01, before 2026/2027 ended + 1 (2027-09-01): the overlap of V377, no gap to tile
        LocalDate later = d("2028-01-15");
        IncomePeriods.Resolved s = IncomePeriods.resolve("session", null, "2027/2028", null, null, later, new Register("2027/2028"));
        window(s.current(), "2027-08-01", "2028-01-15", true);
        assertThat(s.current().startsBeforeSession()).isFalse();
        window(s.previous(), "2026-09-01", "2027-08-31", false);
    }

    @Test
    void aNamedSessionMustBeOnTheRegisterAndIsNotCappedWhenOver() {
        Register r = new Register("2026/2027");
        assertThatThrownBy(() -> IncomePeriods.resolve("session", null, "2099/2100", null, null, TODAY, r))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_SESSION_UNKNOWN"));
        IncomePeriods.Resolved s = IncomePeriods.resolve("session", null, "2025/2026", null, null, TODAY, r);
        window(s.current(), "2025-09-01", "2026-08-31", false);
        assertThat(s.current().session()).isEqualTo("2025/2026");
        IncomePeriods.Resolved current = IncomePeriods.resolve("session", null, "2026/2027", null, null, TODAY, r);
        window(current.current(), "2026-09-01", "2026-12-08", true);
        window(current.previous(), "2025-09-01", "2026-08-31", false);
    }

    @Test
    void aSessionThatBeginsAfterTodayIsRefused() {
        assertThatThrownBy(() -> IncomePeriods.resolve("session", null, "2027/2028", null, null, TODAY, new Register("2026/2027")))
                .satisfies(t -> assertThat(codeOf(t)).isEqualTo("INCOME_PERIOD_FUTURE"));
    }
}
