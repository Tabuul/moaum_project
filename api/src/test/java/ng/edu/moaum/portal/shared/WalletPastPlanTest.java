package ng.edu.moaum.portal.shared;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

/** V795: "Apply to all, oldest first" on the page — own money counted once across the sessions, bound money only on its own session. */
class WalletPastPlanTest {

    private static BigDecimal n(String s) {
        return new BigDecimal(s);
    }

    @Test
    void ownMoneyPaysTheOldestSessionFirstAndIsCountedOnce() {
        var plan = WalletPastPlan.of(List.of(
                new WalletPastPlan.Need("2023/2024", n("100000"), n("0"), n("150000"), false),
                new WalletPastPlan.Need("2024/2025", n("100000"), n("0"), n("150000"), false)), n("150000"));
        assertThat(plan.bySession().get("2023/2024")).isEqualByComparingTo("100000");
        assertThat(plan.bySession().get("2024/2025")).isEqualByComparingTo("50000");
        assertThat(plan.total()).isEqualByComparingTo("150000");
    }

    @Test
    void boundMoneyPaysOnlyItsOwnSessionAndIsUsedBeforeOwnMoney() {
        // NELFUND of 2024/2025 (bound) pays 2024/2025 only; the own money is left for the older session first
        var plan = WalletPastPlan.of(List.of(
                new WalletPastPlan.Need("2023/2024", n("50000"), n("0"), n("60000"), false),
                new WalletPastPlan.Need("2024/2025", n("80000"), n("70000"), n("60000"), false)), n("130000"));
        assertThat(plan.bySession().get("2023/2024")).isEqualByComparingTo("50000");
        assertThat(plan.bySession().get("2024/2025")).isEqualByComparingTo("80000");   // 70,000 bound + 10,000 own left
        assertThat(plan.total()).isEqualByComparingTo("130000");
    }

    @Test
    void aBlockedSessionTakesNothingAndTheNextIsPaid() {
        var plan = WalletPastPlan.of(List.of(
                new WalletPastPlan.Need("2023/2024", n("50000"), n("0"), n("60000"), true),
                new WalletPastPlan.Need("2024/2025", n("80000"), n("0"), n("60000"), false)), n("60000"));
        assertThat(plan.bySession().get("2023/2024")).isEqualByComparingTo("0");
        assertThat(plan.bySession().get("2024/2025")).isEqualByComparingTo("60000");
        assertThat(plan.total()).isEqualByComparingTo("60000");
    }

    @Test
    void moneyKeptBackForTheCurrentSessionIsUsableThereOnly() {
        // the current session's own figure is larger (OVERPAID kept back for it): the past may not take that part
        var plan = WalletPastPlan.of(List.of(
                new WalletPastPlan.Need("2024/2025", n("100000"), n("0"), n("40000"), false),
                new WalletPastPlan.Need("2025/2026", n("100000"), n("0"), n("70000"), false)), n("70000"));
        assertThat(plan.bySession().get("2024/2025")).isEqualByComparingTo("40000");
        assertThat(plan.bySession().get("2025/2026")).isEqualByComparingTo("30000");
        assertThat(plan.total()).isEqualByComparingTo("70000");
    }

    @Test
    void neverMoreThanTheWalletHolds() {
        var plan = WalletPastPlan.of(List.of(
                new WalletPastPlan.Need("2024/2025", n("100000"), n("60000"), n("60000"), false)), n("90000"));
        assertThat(plan.total()).isEqualByComparingTo("90000");
        assertThat(WalletPastPlan.of(List.of(), n("5000")).total()).isEqualByComparingTo("0");
        assertThat(WalletPastPlan.of(List.of(new WalletPastPlan.Need("2024/2025", n("100"), null, null, false)), null).total()).isEqualByComparingTo("0");
    }
}
