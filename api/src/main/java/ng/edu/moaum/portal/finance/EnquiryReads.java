package ng.edu.moaum.portal.finance;

import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import jakarta.servlet.http.HttpServletRequest;

import ng.edu.moaum.portal.shared.ClientAddress;

import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * V813, V815: how a use of the payment enquiry or the income report is read and recorded. The reads of a request run in one read-only
 * transaction of their own; the use is recorded AFTER it ends, in a transaction of its own (finance.enquiry_access), so a request holds
 * one connection at a time and a refusal thrown inside a read is never recorded as a use. A use that cannot be recorded is not
 * answered: the request fails with it. Shared by PaymentEnquiryController and the income controllers.
 */
@Component
class EnquiryReads {

    /** a use recorded after the read (finance.enquiry_access): what kind, the filters as bounded, the rows, the payment, the export */
    record Use(String kind, Map<String, Object> filters, long rows, String reference, UUID export, String format) {
    }

    /** what a read answers, and the use to record once it is done */
    record Read(Map<String, Object> out, Use use) {
    }

    private final TransactionTemplate reads;
    private final EnquiryAccessLog log;

    EnquiryReads(PlatformTransactionManager transactions, EnquiryAccessLog log) {
        this.reads = new TransactionTemplate(transactions);
        this.reads.setReadOnly(true);
        this.log = log;
    }

    /** the reads of a request, in one read-only transaction of their own */
    <T> T read(Supplier<T> reads) {
        return this.reads.execute(t -> reads.get());
    }

    /** records the use (when the read made one) and answers; {@code idKey} puts the recorded row's id into the answer */
    Map<String, Object> answered(Read r, HttpServletRequest request, String idKey) {
        if (r.use() != null) {
            UUID id = log.record(r.use().kind(), r.use().filters(), r.use().rows(), r.use().reference(), r.use().export(), r.use().format(),
                    ClientAddress.of(request));
            if (idKey != null && id != null) {
                r.out().put(idKey, id);
            }
        }
        return r.out();
    }
}
