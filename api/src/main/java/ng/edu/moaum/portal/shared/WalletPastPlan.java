package ng.edu.moaum.portal.shared;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * V795: what "Apply to all, oldest first" would take from a student's wallet, session by session — the figure the wallet page and the
 * outstanding-fees card show beside the button. The database's door (finance.apply_wallet_outstanding, and finance.apply_wallet for the
 * current session) decides every payment again under its locks; this is only the page's sum, so the same own money is never shown as
 * paying two sessions at once.
 *
 * <p>Each session (oldest past session first, the current session last) brings what it owes, the money bound to it alone (NELFUND and
 * grant money credited for that session: it pays no other) and the student's own money usable for it (LEGACY_OUTSTANDING, OVERPAID, the
 * old e-wallet, top-ups — the same pool for every session, except that OVERPAID money kept back for the current session is usable there
 * only, so the current session's own figure may be the larger). A blocked session takes nothing. The bound money is used first (the
 * wallet's default order LOAN, GRANT, SELF), then the own money that earlier sessions have not taken; the total never exceeds what the
 * wallet holds.
 */
public final class WalletPastPlan {

    /** one session the plan may pay: what it owes, the money bound to it, the own money usable for it, whether it is blocked */
    public record Need(String session, BigDecimal owed, BigDecimal bound, BigDecimal own, boolean blocked) {
    }

    /** what each session would take (in the order given) and the sum */
    public record Plan(Map<String, BigDecimal> bySession, BigDecimal total) {
    }

    private WalletPastPlan() {
    }

    public static Plan of(List<Need> needs, BigDecimal balance) {
        Map<String, BigDecimal> by = new LinkedHashMap<>();
        BigDecimal spentOwn = BigDecimal.ZERO;
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal cap = nz(balance).max(BigDecimal.ZERO);
        for (Need n : needs) {
            BigDecimal owed = nz(n.owed()).max(BigDecimal.ZERO);
            if (n.blocked() || owed.signum() == 0) {
                by.put(n.session(), BigDecimal.ZERO);
                continue;
            }
            BigDecimal bound = nz(n.bound()).max(BigDecimal.ZERO);
            BigDecimal ownLeft = nz(n.own()).subtract(spentOwn).max(BigDecimal.ZERO);
            BigDecimal take = owed.min(bound.add(ownLeft)).min(cap.subtract(total).max(BigDecimal.ZERO));
            BigDecimal fromOwn = take.subtract(bound).max(BigDecimal.ZERO);
            spentOwn = spentOwn.add(fromOwn);
            total = total.add(take);
            by.put(n.session(), take);
        }
        return new Plan(by, total);
    }

    private static BigDecimal nz(BigDecimal b) {
        return b == null ? BigDecimal.ZERO : b;
    }
}
