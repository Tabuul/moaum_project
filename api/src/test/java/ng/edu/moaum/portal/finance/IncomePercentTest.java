package ng.edu.moaum.portal.finance;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

/** the comparison's percentage: of the size of the previous figure, so a net that was below zero and is less below it now has risen */
class IncomePercentTest {

    private static BigDecimal d(String s) {
        return new BigDecimal(s);
    }

    @Test
    void aRiseIsPositiveAndAFallIsNegativeOfThePreviousFigure() {
        assertThat(IncomeReportController.percent(d("1000.00"), d("1250.00"))).isEqualByComparingTo("25.00");
        assertThat(IncomeReportController.percent(d("1000.00"), d("750.00"))).isEqualByComparingTo("-25.00");
        assertThat(IncomeReportController.percent(d("3"), d("4"))).isEqualByComparingTo("33.33");
    }

    @Test
    void aNegativePreviousFigureKeepsTheDirection() {
        // refunds above the money received: the net was -1,000 and is -500 now, which is a rise of 50 per cent
        assertThat(IncomeReportController.percent(d("-1000.00"), d("-500.00"))).isEqualByComparingTo("50.00");
        assertThat(IncomeReportController.percent(d("-1000.00"), d("-1500.00"))).isEqualByComparingTo("-50.00");
        assertThat(IncomeReportController.percent(d("-1000.00"), d("500.00"))).isEqualByComparingTo("150.00");
    }

    @Test
    void nothingBeforeIsNoPercentage() {
        assertThat(IncomeReportController.percent(BigDecimal.ZERO, d("100"))).isNull();
        assertThat(IncomeReportController.percent(d("0.00"), BigDecimal.ZERO)).isNull();
    }
}
