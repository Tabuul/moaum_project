package ng.edu.moaum.portal.dbops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import ng.edu.moaum.portal.shared.DomainRuleViolation;

import org.junit.jupiter.api.Test;

/**
 * V791 review Q17: the registrations' "Carry-overs" is read registration by registration through the carry-over rule; filtered, sorted,
 * grouped, added up or exported over a whole session it passed the portal's read limit (a sub-second stored count before V791). Such a
 * use needs the query narrowed to a programme, a department or a student; a page on screen is read for its own rows and is not held;
 * "Carry-over entries (as registered)" is the stored count, free to use. No database: the statements are built, not run.
 */
@SuppressWarnings("unchecked")
class QueryEngineTest {

    private static final String[] UNBOUND = {null, null, null};

    private static QueryEngine.Cond cond(String field, String op, String value) {
        return new QueryEngine.Cond(field, op, value, null, null);
    }

    private static QueryEngine.Cond in(String field, List<String> values) {
        return new QueryEngine.Cond(field, "in", null, null, values);
    }

    private static QueryEngine.Definition def(List<QueryEngine.Cond> filters, List<String> columns, QueryEngine.Sort sort, QueryEngine.Group group) {
        return new QueryEngine.Definition("REGISTRATIONS", null, null, null, filters, columns, sort, group);
    }

    private static QueryEngine.Built build(QueryEngine.Definition d, String[] bound, int limit) {
        return QueryEngine.build(d, "dbops", true, bound, limit, 0);
    }

    private static void narrowRefused(QueryEngine.Definition d, String[] bound, int limit) {
        assertThatThrownBy(() -> build(d, bound, limit)).isInstanceOf(DomainRuleViolation.class)
                .satisfies(x -> {
                    DomainRuleViolation v = (DomainRuleViolation) x;
                    assertThat(v.code()).isEqualTo("QUERY_NARROW");
                    assertThat(v.getMessage()).contains("Carry-overs are read registration by registration");
                    assertThat(v.remedy().message()).contains("Carry-over entries (as registered)");
                });
    }

    private static final QueryEngine.Cond SESSION = cond("session", "eq", "2025/2026");

    @Test
    void theCarryOversFilteredSortedAddedUpOrExportedNeedTheQueryNarrowed() {
        List<String> cols = List.of("matric_no", "session", "carryovers");
        // filtered, over the whole session
        narrowRefused(def(List.of(SESSION, cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50);
        narrowRefused(def(List.of(SESSION, cond("carryovers", "empty", null)), cols, null, null), UNBOUND, 50);
        // sorted
        narrowRefused(def(List.of(SESSION), cols, new QueryEngine.Sort("carryovers", "desc"), null), UNBOUND, 50);
        // grouped by, or added up
        narrowRefused(def(List.of(SESSION), null, null, new QueryEngine.Group("carryovers", null)), UNBOUND, 50);
        narrowRefused(def(List.of(SESSION), null, null, new QueryEngine.Group("level", "carryovers")), UNBOUND, 50);
        // a column of an export
        narrowRefused(def(List.of(SESSION), cols, null, null), UNBOUND, 50_000);
        // a condition that does not narrow: a name, a faculty, eleven departments, a programme "contains"
        narrowRefused(def(List.of(SESSION, cond("name", "contains", "a"), cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50);
        narrowRefused(def(List.of(SESSION, cond("faculty", "eq", "SCI"), cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50);
        narrowRefused(def(List.of(SESSION, in("department", List.of("A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K")),
                cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50);
        narrowRefused(def(List.of(SESSION, cond("programme", "contains", "C0"), cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50);
        // an office bound to a faculty only
        narrowRefused(def(List.of(SESSION, cond("carryovers", "gt", "0")), cols, null, null), new String[] {"SCI", null, null}, 50);
    }

    @Test
    void narrowedTheyAreBuiltAndAPageOnScreenIsReadAsBefore() {
        List<String> cols = List.of("matric_no", "session", "carryovers");
        // a page on screen with the column alone: read for the page's rows
        assertThat(build(def(List.of(SESSION), cols, null, null), UNBOUND, 50).sql()).contains("registration.registration_carry_states(r.id)");
        assertThat(build(def(List.of(SESSION), cols, null, null), UNBOUND, QueryEngine.MAX_PAGE).sql()).contains("registration_carry_states");
        // narrowed by the programme, the department (named, or among at most ten), the student, or an office's bound
        assertThat(build(def(List.of(SESSION, cond("programme", "eq", "C00023"), cond("carryovers", "gt", "0")), cols, null, null), UNBOUND, 50).sql())
                .contains("registration_carry_states");
        assertThat(build(def(List.of(SESSION, in("department", List.of("CSC", "MTH"))), null, null, new QueryEngine.Group("level", "carryovers")),
                UNBOUND, 50).grouped()).isTrue();
        assertThat(build(def(List.of(SESSION, cond("matric_no", "eq", "MOAUM/ZZ/26/000001")), cols, new QueryEngine.Sort("carryovers", "desc"), null),
                UNBOUND, 50).sql()).contains("ORDER BY");
        assertThat(build(def(List.of(SESSION), cols, null, null), new String[] {"SCI", "CSC", null}, 50_000).sql()).contains("registration_carry_states");
        assertThat(build(def(List.of(SESSION, cond("carryovers", "gt", "0")), cols, null, null), new String[] {null, null, "C00023"}, 50).sql())
                .contains("registration_carry_states");
    }

    @Test
    void theStoredCountIsFreeToUse() {
        List<String> cols = List.of("matric_no", "session", "carryover_entries");
        QueryEngine.Built filtered = build(def(List.of(SESSION, cond("carryover_entries", "gt", "0")), cols,
                new QueryEngine.Sort("carryover_entries", "desc"), null), UNBOUND, 50_000);
        assertThat(filtered.sql()).contains("x.carryover_entries").doesNotContain("registration_carry_states");
        assertThat(build(def(List.of(SESSION), null, null, new QueryEngine.Group("level", "carryover_entries")), UNBOUND, 50).sql())
                .contains("sum(x.carryover_entries)");
        assertThat(filtered.columns()).extracting(QueryEngine.Field::label).contains("Carry-over entries (as registered)");
    }

    @Test
    void theBuilderIsToldWhichFieldIsHeavy() {
        Map<String, Object> registrations = QueryEngine.describe("dbops", true).stream().filter(s -> "REGISTRATIONS".equals(s.get("key"))).findFirst()
                .orElseThrow();
        List<Map<String, Object>> fields = (List<Map<String, Object>>) registrations.get("fields");
        Map<String, Object> carry = fields.stream().filter(f -> "carryovers".equals(f.get("key"))).findFirst().orElseThrow();
        Map<String, Object> stored = fields.stream().filter(f -> "carryover_entries".equals(f.get("key"))).findFirst().orElseThrow();
        assertThat(carry).containsEntry("heavy", true);
        assertThat(stored).doesNotContainKey("heavy").containsEntry("type", "INT");
        assertThat(fields).filteredOn(f -> f.containsKey("heavy")).hasSize(1);
    }
}
