import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { ExportLog, type ExportLogView } from "./ExportLog";
import { EnquiryAccess, ExportTabs, type EnquiryAccessView } from "./EnquiryAccess";
import type { AuditChange } from "@/lib/mbbs-cohorts";
import { CohortChanges } from "./CohortChanges";

export const dynamic = "force-dynamic";

const KEYS = ["from", "to", "office", "format", "q", "unusual", "page"] as const;
/** V811: the payment enquiry's access log (tab=enquiry) */
const ENQUIRY_KEYS = ["from", "to", "office", "kind", "q", "page"] as const;

/** V810: the tab of every act on the MBBS session and the MBBS cohorts (Internal Audit, the Deputy Director of Audit, super) */
async function CohortChangesTab({ p }: { p: Record<string, string | string[] | undefined> }) {
  const day = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const filters = { from: day(p.from), to: day(p.to) };
  const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
  const [me, rows] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<AuditChange[]>(`/api/v1/audit/cohort-changes${q.toString() ? `?${q.toString()}` : ""}`),
  ]);
  return (
    <Shell route="t/exportlog" me={me.ok ? me.data : null}>
      <ExportTabs tab="cohorts" />
      {rows.ok ? <CohortChanges rows={rows.data} filters={filters} /> : <ProblemNotice problem={rows.problem} />}
    </Shell>
  );
}

/** V811: who queried, viewed and exported payments on the payment enquiry */
async function EnquiryAccessTab({ p }: { p: Record<string, string | string[] | undefined> }) {
  const filters: Record<string, string> = {};
  for (const k of ENQUIRY_KEYS) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) filters[k] = v.trim();
  }
  const q = new URLSearchParams(filters);
  const [me, view] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<EnquiryAccessView>(`/api/v1/audit/enquiry-access${q.toString() ? `?${q.toString()}` : ""}`),
  ]);
  return (
    <Shell route="t/exportlog" me={me.ok ? me.data : null}>
      <ExportTabs tab="enquiry" />
      {view.ok ? <EnquiryAccess d={view.data} filters={filters} /> : <ProblemNotice problem={view.problem} />}
    </Shell>
  );
}

/** t/exportlog — V523: who exported which report, for Internal Audit; V811: who queried, viewed and exported payments on the payment
 *  enquiry; V810: every act on the MBBS session and the MBBS cohorts. */
export default async function ExportLogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  if (p.tab === "cohorts") return <CohortChangesTab p={p} />;
  if (p.tab === "enquiry") return <EnquiryAccessTab p={p} />;
  const filters: Record<string, string> = {};
  for (const k of KEYS) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) filters[k] = v.trim();
  }
  const q = new URLSearchParams(filters);
  const [me, view] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<ExportLogView>(`/api/v1/exports${q.toString() ? `?${q.toString()}` : ""}`),
  ]);
  return (
    <Shell route="t/exportlog" me={me.ok ? me.data : null}>
      <ExportTabs tab="exports" />
      {view.ok ? <ExportLog d={view.data} filters={filters} maySet={me.ok && ["audit", "super"].includes(me.data.activeOffice ?? "")} /> : <ProblemNotice problem={view.problem} />}
    </Shell>
  );
}
