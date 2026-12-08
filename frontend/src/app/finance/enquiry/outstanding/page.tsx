import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import type { EnquiryOptions } from "../PaymentEnquiry";
import { Outstanding, OUT_KEYS, type OutstandingView } from "./Outstanding";

export const dynamic = "force-dynamic";

/** t/payoutstanding — V811: what is owed against what is verified, by category, for the College (Finance Controller) or the University. */
export default async function OutstandingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  const filters: Record<string, string> = {};
  for (const k of OUT_KEYS) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) filters[k] = v.trim().slice(0, 120);
  }
  if (!filters.category) filters.category = "SCHOOL_FEES";
  const q = new URLSearchParams(filters);
  const [me, options, view] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<EnquiryOptions>("/api/v1/finance/enquiry/options"),
    api<OutstandingView>(`/api/v1/finance/enquiry/outstanding?${q.toString()}`, { timeoutMs: 90_000 }),
  ]);
  let body;
  if (!options.ok) body = <ProblemNotice problem={options.problem} />;
  else if (!view.ok) body = <ProblemNotice problem={view.problem} />;
  else body = <Outstanding filters={filters} options={options.data} d={view.data} officer={me.ok ? me.data.name ?? null : null} />;
  return <Shell route="t/payoutstanding" me={me.ok ? me.data : null}>{body}</Shell>;
}
