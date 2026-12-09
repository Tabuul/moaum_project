import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { apiQuery, readAsOf, readFilters } from "@/lib/payment-enquiry";
import { PaymentEnquiry, type EnquiryOptions, type PaymentsPage, type SummaryView } from "./PaymentEnquiry";

export const dynamic = "force-dynamic";

/** t/payenquiry — V811: the payment enquiry. The Finance Controller's over the College's faculties (held by the API), the Bursary's and
 *  Internal Audit's over the University. */
export default async function PaymentEnquiryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = readFilters(sp);
  // V815: a report's drill-down carries the instant the report read at, so the rows are the report's COUNT also while its period is open
  const asOf = readAsOf(sp);
  const [me, options, page, summary] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<EnquiryOptions>("/api/v1/finance/enquiry/options"),
    api<PaymentsPage>(`/api/v1/finance/enquiry/payments?${apiQuery(f, { limit: 50, asOf })}`, { timeoutMs: 90_000 }),
    api<SummaryView>(`/api/v1/finance/enquiry/summary?${apiQuery(f, { asOf })}`, { timeoutMs: 90_000 }),
  ]);
  let body;
  if (!options.ok) body = <ProblemNotice problem={options.problem} />;
  else if (!page.ok) body = <ProblemNotice problem={page.problem} />;
  else if (!summary.ok) body = <ProblemNotice problem={summary.problem} />;
  else body = <PaymentEnquiry filters={f} options={options.data} page={page.data} summary={summary.data} officer={me.ok ? me.data.name ?? null : null} asOfPin={asOf} />;
  return <Shell route="t/payenquiry" me={me.ok ? me.data : null}>{body}</Shell>;
}
