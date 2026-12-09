import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { IncomeSettings, type IncomeSettingsView } from "./IncomeSettings";

export const dynamic = "force-dynamic";

/** t/incomesettings — V815: how the income report names its lines, and (the Bursar) which payment categories each Students Account Officer may read. */
export default async function IncomeSettingsPage() {
  const [me, view] = await Promise.all([api<Me>("/api/v1/iam/me"), api<IncomeSettingsView>("/api/v1/finance/income/settings")]);
  const body = view.ok ? <IncomeSettings view={view.data} /> : <ProblemNotice problem={view.problem} />;
  return <Shell route="t/incomesettings" me={me.ok ? me.data : null}>{body}</Shell>;
}
