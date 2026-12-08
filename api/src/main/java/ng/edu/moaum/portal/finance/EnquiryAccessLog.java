package ng.edu.moaum.portal.finance;

import java.sql.Types;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.databind.ObjectMapper;

/**
 * V811: a use of the payment enquiry recorded (finance.enquiry_access) — after the read, in a transaction of its own (the read is
 * read-only; the pattern of RecordViewLog), for the person and office of the request's audit context, with the filters as bounded and the
 * address the request came from. An export is recorded once, as its first page is read, with the number of rows it holds. A use that
 * cannot be recorded is not answered: the read fails with it.
 */
@Component
class EnquiryAccessLog {

    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final ObjectMapper json;

    EnquiryAccessLog(JdbcClient jdbc, PlatformTransactionManager transactions, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
        this.tx = new TransactionTemplate(transactions);
        this.tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    UUID record(String kind, Map<String, Object> filters, long rows, String reference, UUID export, String format, String ip) {
        String f = json.writeValueAsString(filters == null ? Map.of() : filters);
        return tx.execute(st -> jdbc.sql("SELECT finance.log_enquiry_access(:k, CAST(:f AS jsonb), :n, :r, :e, :x, :ip)")
                .param("k", kind).param("f", f).param("n", rows).param("r", reference, Types.VARCHAR)
                .param("e", export, Types.OTHER).param("x", format, Types.VARCHAR).param("ip", ip, Types.VARCHAR)
                .query(UUID.class).optional().orElse(null));
    }
}
