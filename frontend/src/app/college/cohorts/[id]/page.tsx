import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import type { CohortPage } from "@/lib/mbbs-cohorts";
import { Cohort } from "./Cohort";

export const dynamic = "force-dynamic";

/** t/mbbscohort — V810: one MBBS cohort — its facts, dashboard, members, the students assigned to it, its session, promotion, calendar
 *  and history */
export default async function MbbsCohortPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ok = /^[0-9a-f-]{36}$/i.test(id);
  const [me, page] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    ok ? api<CohortPage>(`/api/v1/college/cohorts/${id}`) : null,
  ]);
  return (
    <Shell route="t/mbbscohort" me={me.ok ? me.data : null} sub={page && page.ok ? `${page.data.cohort.name} · ${page.data.cohort.code}` : undefined}>
      {!page ? <ProblemNotice problem={{ status: 404, title: "No such cohort", detail: "Open the cohort from the list of MBBS cohorts." }} />
        : page.ok ? <Cohort page={page.data} />
        : <ProblemNotice problem={page.problem} />}
    </Shell>
  );
}
