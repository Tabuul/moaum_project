import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import type { EnquiryOptions } from "@/lib/payment-enquiry";
import { Outstanding, OUT_KEYS, defaultCategory, type OutstandingView } from "./Outstanding";

export const dynamic = "force-dynamic";

/** t/payoutstanding — V811: what is owed against what is verified, by category, for the College (Finance Controller) or the University. */
export default async function OutstandingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  const filters: Record<string, string> = {};
  for (const k of OUT_KEYS) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) filters[k] = v.trim().slice(0, 120);
  }
  const [me, options] = await Promise.all([api<Me>("/api/v1/iam/me"), api<EnquiryOptions>("/api/v1/finance/enquiry/options")]);
  // V815: the category opened when none is asked for is the first obligation category the office may read, not a fixed one
  if (!filters.category && options.ok) filters.category = defaultCategory(options.data);
  const view = options.ok
    ? await api<OutstandingView>(`/api/v1/finance/enquiry/outstanding?${new URLSearchParams(filters).toString()}`, { timeoutMs: 90_000 })
    : null;
  let body;
  if (!options.ok || !view) body = <ProblemNotice problem={options.ok ? { status: 0, title: "The portal could not be reached" } : options.problem} />;
  // a refusal of the read (a category the office may not read, a scope no faculty resolves) leaves the controls on screen with the reason above them
  else if (!view.ok) body = <Outstanding filters={filters} options={options.data} d={null} problem={view.problem} officer={me.ok ? me.data.name ?? null : null} />;
  else body = <Outstanding filters={filters} options={options.data} d={view.data} officer={me.ok ? me.data.name ?? null : null} />;
  return <Shell route="t/payoutstanding" me={me.ok ? me.data : null}>{body}</Shell>;
}
