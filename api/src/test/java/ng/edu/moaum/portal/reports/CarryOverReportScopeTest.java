package ng.edu.moaum.portal.reports;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import ng.edu.moaum.portal.shared.FigureCache;
import ng.edu.moaum.portal.shared.OfficeScope;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

/**
 * V791 review Q4: the carry-over report reads the University ONCE for every office that is not a department's — the University's
 * offices and every faculty office alike — and a faculty office is given that reading's rows of its faculty with its faculty's totals
 * (each faculty once read the whole University for itself, on the shared pool); a department office reads its department; an office
 * bound to nothing reads nothing. No database: the reading is the test's own.
 */
@SuppressWarnings("unchecked")
class CarryOverReportScopeTest {

    private static final PlatformTransactionManager NONE = new PlatformTransactionManager() {
        @Override
        public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
        }

        @Override
        public void commit(TransactionStatus status) {
        }

        @Override
        public void rollback(TransactionStatus status) {
        }
    };

    private FigureCache cache;
    private final AtomicInteger readings = new AtomicInteger();
    private final List<String> read = Collections.synchronizedList(new ArrayList<>());
    private ReportsController reports;

    private static ReportsController.CarryRow row(String fac, String faculty, String programme, String course, long students) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("faculty", faculty);
        r.put("programme", programme);
        r.put("course", course);
        r.put("title", "Zz " + course);
        r.put("units", 3);
        r.put("students", students);
        return new ReportsController.CarryRow(fac, r);
    }

    /** the University's reading: Science two rows (3 pairs, 2 students), Arts one (2 pairs, 1 student) */
    private static final ReportsController.CarryOverFigures UNIVERSITY = new ReportsController.CarryOverFigures(
            List.of(row("ZSCI", "Zz Science", "Zz Physics", "ZZP 701", 2), row("ZSCI", "Zz Science", "Zz Physics", "ZZP 702", 1),
                    row("ZART", "Zz Arts", "Zz History", "ZZH 701", 2)),
            new ReportsController.Totals(5, 3),
            Map.of("ZSCI", new ReportsController.Totals(3, 2), "ZART", new ReportsController.Totals(2, 1)));

    private static final ReportsController.CarryOverFigures DEPARTMENT = new ReportsController.CarryOverFigures(
            List.of(row("ZSCI", "Zz Science", "Zz Physics", "ZZP 701", 2)), new ReportsController.Totals(2, 2),
            Map.of("ZSCI", new ReportsController.Totals(2, 2)));

    @BeforeEach
    void setUp() throws Exception {
        java.lang.reflect.Constructor<FigureCache> make = FigureCache.class.getDeclaredConstructor(PlatformTransactionManager.class, long.class, long.class);
        make.setAccessible(true);
        cache = make.newInstance(NONE, 300L, 3600L);
        reports = new ReportsController(null, null, cache) {
            @Override
            CarryOverFigures carryOverFigures(String dept) {
                readings.incrementAndGet();
                read.add(String.valueOf(dept));
                return dept == null ? UNIVERSITY : DEPARTMENT;
            }
        };
    }

    @AfterEach
    void tearDown() throws Exception {
        java.lang.reflect.Method stop = FigureCache.class.getDeclaredMethod("stop");
        stop.setAccessible(true);
        stop.invoke(cache);
    }

    private static OfficeScope.ReportScope faculty(String code, String name) {
        return new OfficeScope.ReportScope(code, name, null, null, null);
    }

    private static List<Object> courses(Map<String, Object> answer) {
        return ((List<Map<String, Object>>) answer.get("rows")).stream().map(r -> r.get("course")).toList();
    }

    private static long carried(Map<String, Object> answer) {
        return ((Number) ((Map<String, Object>) answer.get("totals")).get("students")).longValue();
    }

    private static long students(Map<String, Object> answer) {
        return ((Number) answer.get("distinctStudents")).longValue();
    }

    @Test
    void everyFacultyOfficeIsGivenTheOneUniversityReadingKeptToItsFaculty() {
        Map<String, Object> science = reports.carryoversFor("2025/2026", false, faculty("ZSCI", "Zz Science"));
        Map<String, Object> arts = reports.carryoversFor("2025/2026", false, faculty("ZART", "Zz Arts"));
        Map<String, Object> university = reports.carryoversFor("2025/2026", false, null);
        assertThat(readings.get()).as("one reading for two faculties and the University").isEqualTo(1);
        assertThat(read).containsExactly("null");

        assertThat(courses(university)).containsExactly("ZZP 701", "ZZP 702", "ZZH 701");
        assertThat(carried(university)).isEqualTo(5);
        assertThat(students(university)).isEqualTo(3);
        // each faculty: the University's rows of the faculty, as they are, with the faculty's own totals
        assertThat(courses(science)).containsExactly("ZZP 701", "ZZP 702");
        assertThat((List<Map<String, Object>>) science.get("rows")).containsExactlyElementsOf(((List<Map<String, Object>>) university.get("rows")).subList(0, 2));
        assertThat((List<Map<String, Object>>) science.get("rows")).allSatisfy(r -> assertThat(r).doesNotContainKey("facultyCode").containsEntry("faculty", "Zz Science"));
        assertThat(carried(science)).isEqualTo(3);
        assertThat(students(science)).isEqualTo(2);
        assertThat(courses(arts)).containsExactly("ZZH 701");
        assertThat(carried(arts)).isEqualTo(2);
        assertThat(students(arts)).isEqualTo(1);
        assertThat(science.get("at")).isEqualTo(university.get("at")).isEqualTo(arts.get("at"));
        assertThat((Map<String, Object>) science.get("scope")).containsEntry("faculty", "Zz Science");

        // a faculty with nothing carried: no rows, nothing counted, still the one reading
        Map<String, Object> law = reports.carryoversFor("2025/2026", false, faculty("ZLAW", "Zz Law"));
        assertThat(courses(law)).isEmpty();
        assertThat(carried(law)).isZero();
        assertThat(students(law)).isZero();
        assertThat(readings.get()).isEqualTo(1);

        // a refresh asked by a faculty office reads the University again — once — for everyone
        reports.carryoversFor("2025/2026", true, faculty("ZART", "Zz Arts"));
        reports.carryoversFor("2025/2026", false, faculty("ZSCI", "Zz Science"));
        assertThat(readings.get()).isEqualTo(2);
    }

    @Test
    void aDepartmentReadsItsOwnAndAnOfficeBoundToNothingReadsNothing() {
        Map<String, Object> hod = reports.carryoversFor("2025/2026", false,
                new OfficeScope.ReportScope("ZSCI", "Zz Science", "ZPHY", "Zz Physics", java.util.Set.of("Zz Physics")));
        assertThat(read).containsExactly("ZPHY");
        assertThat(courses(hod)).containsExactly("ZZP 701");
        assertThat(carried(hod)).isEqualTo(2);

        Map<String, Object> noFaculty = reports.carryoversFor("2025/2026", false, new OfficeScope.ReportScope("__none__", "__none__", null, null, null));
        Map<String, Object> noDepartment = reports.carryoversFor("2025/2026", false,
                new OfficeScope.ReportScope("__none__", "__none__", "__none__", "__none__", java.util.Set.of()));
        for (Map<String, Object> nothing : List.of(noFaculty, noDepartment)) {
            assertThat(courses(nothing)).isEmpty();
            assertThat(carried(nothing)).isZero();
            assertThat(students(nothing)).isZero();
            assertThat(nothing).containsEntry("refreshing", false).containsKey("at");
        }
        assertThat(readings.get()).as("an office bound to nothing reads nothing").isEqualTo(1);
    }
}
