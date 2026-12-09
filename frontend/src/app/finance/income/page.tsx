import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { incomeApiQuery, incomeHref, readIncomeQuery, type IncomeOptions, type IncomeReportData } from "@/lib/income-report";
import { IncomeReport } from "./IncomeReport";

export const dynamic = "force-dynamic";

/** t/incomereport — V815: Income per line item. Read by the Bursary, Student Accounts, Internal Audit, the College's Finance Controller
 *  and a Faculty Financial Controller, each held by the API to what the office may read. */
export default async function IncomeReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = readIncomeQuery(await searchParams);
  const [me, options, report] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<IncomeOptions>("/api/v1/finance/income/options"),
    api<IncomeReportData>(`/api/v1/finance/income/report?${incomeApiQuery(q)}`, { timeoutMs: 90_000 }),
  ]);
  let body;
  // only a refused options read (the office may not read the report) leaves the bare notice; a refused REPORT read (a period in the future,
  // an unknown session, a status the report does not take) keeps the controls on screen with the reason above them
  if (!options.ok) body = <ProblemNotice problem={options.problem} />;
  else {
    body = (
      <IncomeReport key={`${incomeHref("", q)}|${report.ok ? report.data.asOf : "refused"}`} options={options.data} query={q}
        report={report.ok ? report.data : null} problem={report.ok ? null : report.problem} officer={me.ok ? me.data.name ?? null : null} />
    );
  }
  return <Shell route="t/incomereport" me={me.ok ? me.data : null}>{body}</Shell>;
}
