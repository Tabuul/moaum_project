package ng.edu.moaum.portal.registration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

/** V791: the reconciliation preview's CSV and counts, and the re-check's reading of its answer — no database. */
class CarryOverReconciliationCsvTest {

    private static Map<String, Object> row(String code, String action, String kind) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("student_id", "00000000-0000-0000-0000-000000000001");
        r.put("student_name", "ZZ, Invented");
        r.put("course_code", code);
        r.put("title", "Zz, with a comma");
        r.put("result", Map.of("grade", "A"));
        r.put("action", action);
        r.put("review_kind", kind);
        r.put("reason", "=passed later");
        return r;
    }

    @Test
    void theCsvLeavesOutTheIdsHeadsTheColumnsInWordsAndQuotesWhatNeedsIt() {
        String csv = CarryOverReconciliationController.csv(List.of(row("ZZA 701", "DROP_NOT_OWED", null), row("ZZA 703", "KEEP_CLEARED", null)));
        List<String> lines = csv.lines().toList();
        assertThat(lines).hasSize(3);
        assertThat(lines.get(0)).isEqualTo("﻿Student,Course code,Title as taken,Historical result,Proposed action,Review kind,Reason");
        assertThat(lines.get(1)).isEqualTo("\"ZZ, Invented\",ZZA 701,\"Zz, with a comma\",\"{\"\"grade\"\":\"\"A\"\"}\",DROP_NOT_OWED,,'=passed later");
        assertThat(csv).endsWith("\r\n").doesNotContain("00000000-0000");
        assertThat(CarryOverReconciliationController.csv(List.of())).isEqualTo("﻿No rows\r\n");
        assertThat(CarryOverReconciliationController.header("sitting_session")).isEqualTo("Sitting session");
        assertThat(CarryOverReconciliationController.resultWords(Map.of("kind", "PASS", "session", "2024/2025", "semester", 2, "courseCode", "ZZA 701",
                "grade", "B", "total", 62))).isEqualTo("Passed 2024/2025 semester 2 (ZZA 701), grade B, total 62");
        assertThat(CarryOverReconciliationController.resultWords(Map.of("kind", "FAIL", "session", "2023/2024", "semester", 1, "grade", "F", "total", 10,
                "ca", 5, "exam", 5, "outcome", "GRADED"))).isEqualTo("Failed 2023/2024 semester 1, grade F, total 10 (CA 5 + exam 5)");
        assertThat(CarryOverReconciliationController.resultWords(Map.of("kind", "TRANSFER", "clearanceRef", "TCL/2026/000001")))
                .isEqualTo("Cleared by the transfer TCL/2026/000001");
    }

    @Test
    @SuppressWarnings("unchecked")
    void theCountsAreByActionAndByReviewKind() {
        Map<String, Object> counts = CarryOverReconciliationController.counts(List.of(row("A", "REVIEW", "PLACEHOLDER_MARK"),
                row("B", "REVIEW", "PLACEHOLDER_MARK"), row("C", "REVIEW", "IDENTITY_UNCERTAIN"), row("D", "DROP_NOT_OWED", null)));
        assertThat((Map<String, Long>) counts.get("byAction")).containsEntry("REVIEW", 3L).containsEntry("DROP_NOT_OWED", 1L);
        assertThat((Map<String, Long>) counts.get("byReviewKind")).containsEntry("PLACEHOLDER_MARK", 2L).containsEntry("IDENTITY_UNCERTAIN", 1L).hasSize(2);
    }

    /** review P28: failed_in is the LATEST failure; the owner's original sitting is first_failed_in */
    @Test
    void theFirstAndTheLastFailureAreHeadedForWhatTheyAre() {
        assertThat(CarryOverReconciliationController.header("first_failed_in")).isEqualTo("Originally failed in");
        assertThat(CarryOverReconciliationController.header("failed_in")).isEqualTo("Last failed in");
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("course_code", "ZZA 701");
        r.put("failed_in", "1791/1792 semester 2");
        r.put("first_failed_in", "1791/1792 semester 1");
        assertThat(CarryOverReconciliationController.csv(List.of(r)).lines().findFirst().orElseThrow())
                .isEqualTo("﻿Course code,Last failed in,Originally failed in");
    }

    /** review P17: the JSON preview is a read (the portal's read limit holds it); the CSV, which logs its download, is a handler of its
     *  own (its rows read read-only, its log written apart), never one write transaction around the whole read */
    @Test
    void thePreviewIsAReadAndItsCsvAWriteOfItsOwn() throws Exception {
        java.lang.reflect.Method json = null, csv = null;
        for (java.lang.reflect.Method m : CarryOverReconciliationController.class.getDeclaredMethods()) {
            org.springframework.web.bind.annotation.GetMapping g = m.getAnnotation(org.springframework.web.bind.annotation.GetMapping.class);
            if (g == null || !List.of(g.value()).contains("/preview") && !List.of(g.path()).contains("/preview")) continue;
            if (g.params().length == 0) json = m; else csv = m;
        }
        assertThat(json).as("a JSON preview handler").isNotNull();
        assertThat(csv).as("a CSV preview handler of its own").isNotNull();
        assertThat(json.getAnnotation(org.springframework.transaction.annotation.Transactional.class).readOnly()).isTrue();
        assertThat(csv.getAnnotation(org.springframework.web.bind.annotation.GetMapping.class).params()).containsExactly("format=csv");
        assertThat(csv.getAnnotation(org.springframework.transaction.annotation.Transactional.class)).as("no write transaction around the read").isNull();
    }

    /** review P23: another call in the tick only after a full batch of STUDENTS, never of queue rows */
    @Test
    void theRecheckCallsAgainOnlyAfterAFullBatchOfStudents() {
        int b = CarryOverRecheckWatch.BATCH;
        assertThat(CarryOverRecheckWatch.full(Map.of("claimed", b * 3, "students", b, "left", 40))).isTrue();
        assertThat(CarryOverRecheckWatch.full(Map.of("claimed", b, "students", 7, "left", 900))).as("rows of a few students").isFalse();
        assertThat(CarryOverRecheckWatch.full(Map.of("claimed", b, "students", b, "left", 0))).as("nothing left").isFalse();
        assertThat(CarryOverRecheckWatch.full(Map.of())).isFalse();
    }

    @Test
    void theRecheckReadsTheFirstCountItFinds() {
        Map<String, Object> answer = CarryOverRecheckWatch.json("{\"students\": 3, \"takenOff\": 2, \"note\": \"x\"}");
        assertThat(CarryOverRecheckWatch.number(answer, "claimed", "students")).isEqualTo(3);
        assertThat(CarryOverRecheckWatch.number(answer, "takenOff")).isEqualTo(2);
        assertThat(CarryOverRecheckWatch.number(answer, "nothing")).isZero();
        assertThat(CarryOverRecheckWatch.json("")).isEmpty();
    }
}
