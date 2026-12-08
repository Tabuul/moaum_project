import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import type { CohortsView, Dashboard } from "@/lib/mbbs-cohorts";
import { Cohorts } from "./Cohorts";

export const dynamic = "force-dynamic";

const STATUSES = ["ACTIVE", "INACTIVE", "ARCHIVED"];

/** t/mbbscohorts — V810: the MBBS session beside the University's, the MBBS cohorts and every cohort's dashboard and members */
export default async function MbbsCohortsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // the cohorts' own status (?cohortStatus=): "status" in the address is the member list's student status
  const status = typeof sp.cohortStatus === "string" && STATUSES.includes(sp.cohortStatus.toUpperCase()) ? sp.cohortStatus.toUpperCase() : "";
  const [me, view, dashboard] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<CohortsView>(`/api/v1/college/cohorts${status ? `?status=${status}` : ""}`),
    api<Dashboard>("/api/v1/college/cohorts/dashboard"),
  ]);
  return (
    <Shell route="t/mbbscohorts" me={me.ok ? me.data : null}>
      {view.ok
        ? <Cohorts view={view.data} status={status} dashboard={dashboard.ok ? dashboard.data : null} dashboardProblem={dashboard.ok ? null : dashboard.problem}
            actingOffice={me.ok ? me.data.activeOffice : null} />
        : <ProblemNotice problem={view.problem} />}
    </Shell>
  );
}
