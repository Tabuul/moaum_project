import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import type { ScopeStructure } from "@/components/proto/ScopeBar";
import { ProblemNotice } from "@/components/ProblemNotice";
import { sessionRows } from "@/lib/sessions-server";
import { DECIDERS, REQUESTERS, deskTab, type ClearanceRequest, type DeskView } from "@/lib/transfer-clearance";
import { TransferClearanceDesk, type DeskFilters } from "./TransferClearanceDesk";

export const dynamic = "force-dynamic";

/** the rows a page of the desk holds */
const PAGE_SIZE = 50;

/** t/transferclearance — V789: every completed transfer (an effected inter-departmental transfer, a completed academic-transfer swap, a
 *  transfer restored from the old portal), with whether the carry-overs of the former department are cleared: the ground recorded with
 *  the Senate or committee reference, and the step-down. The Academic Office and the Registry record and correct; the Director of ICT
 *  re-checks and asks for a correction; a Head of Department or a Dean reads their own unit's. The tab, the filters and the page are in
 *  the address, and the server reads only the page shown. */
export default async function TransferClearancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const text = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 120) : "");
  const session = /^\d{4}\/\d{4}$/.test(text("session")) ? text("session") : "";
  const filters: DeskFilters = { tab: deskTab(sp.tab), q: text("q"), fac: text("fac"), dept: text("dept"), prog: text("prog"), session };
  const page = Math.max(1, Number.parseInt(text("page") || "1", 10) || 1);
  const q = new URLSearchParams({ tab: filters.tab, page: String(page - 1), size: String(PAGE_SIZE) });
  for (const k of ["q", "fac", "dept", "prog", "session"] as const) if (filters[k]) q.set(k, filters[k]);
  const [me, view, structure, sessions] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<DeskView>(`/api/v1/transfer-clearances?${q}`),
    api<ScopeStructure>("/api/v1/ref/structure"),
    sessionRows(),
  ]);
  const office = me.ok ? me.data.activeOffice : null;
  // the requests the Director of ICT made and the Registry decides: read only by the offices that act on them
  const requests = view.ok && (DECIDERS.includes(office ?? "") || REQUESTERS.includes(office ?? ""))
    ? await api<{ rows: ClearanceRequest[] }>("/api/v1/transfer-clearances/requests?state=PENDING") : null;
  return (
    <Shell route="t/transferclearance" me={me.ok ? me.data : null}>
      {view.ok ? (
        <TransferClearanceDesk view={view.data} filters={filters} page={page} office={office} actorId={me.ok ? me.data.actorId : null}
          structure={structure.ok ? structure.data : null} sessions={sessions.filter((s) => s.state !== "CANCELLED").map((s) => s.name)}
          requests={requests && requests.ok ? requests.data.rows : null} requestsProblem={requests && !requests.ok ? requests.problem : null} />
      ) : <ProblemNotice problem={view.problem} />}
    </Shell>
  );
}
