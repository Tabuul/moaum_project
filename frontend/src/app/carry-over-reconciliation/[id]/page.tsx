import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { mayOf, type BatchView } from "@/lib/carry-reconcile";
import { BatchDetail } from "./BatchDetail";

export const dynamic = "force-dynamic";

/** /carry-over-reconciliation/{id} — V791: one batch of the carry-over reconciliation: its scope, who prepared it and why, every row as it
 *  was read when it was prepared, and, once applied, what the apply did with each (dropped, or skipped because it changed since); the
 *  apply by a second officer, or the cancel with a reason, while it is prepared. */
export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, view] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<BatchView>(`/api/v1/carry-over-reconciliation/batches/${encodeURIComponent(id)}`),
  ]);
  const office = me.ok ? me.data.activeOffice : null;
  return (
    <Shell route="t/carryreconcile" me={me.ok ? me.data : null} sub={view.ok ? view.data.batch.ref : undefined}>
      {view.ok ? (
        <BatchDetail view={view.data} may={{ ...mayOf(office), ...(view.data.may ?? {}) }} actorId={me.ok ? me.data.actorId : null} />
      ) : <ProblemNotice problem={view.problem} />}
    </Shell>
  );
}
