import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { sessionRows } from "@/lib/sessions-server";
import { currentSession } from "@/lib/sessions";
import { periodSessions, type ClearanceDetailView } from "@/lib/transfer-clearance";
import { ClearanceDetail } from "./ClearanceDetail";

export const dynamic = "force-dynamic";

/** /transfer-clearance/{id} — V789: one completed transfer's carry-over clearance: the transfer, the facts recorded (the ground with its
 *  reference, the step-down and its basis), the record of the ground with a preview, the former department's carry-overs and each one's
 *  verdict with the officer's corrections, what was found since, the effects on registration, what the student owes now, the requests
 *  and the history. */
export default async function ClearancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, detail, sessions] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<ClearanceDetailView>(`/api/v1/transfer-clearances/${encodeURIComponent(id)}`),
    sessionRows(),
  ]);
  return (
    <Shell route="t/transferclearance" me={me.ok ? me.data : null} sub={detail.ok ? `${detail.data.clearance.ref} · ${detail.data.clearance.student_name}` : undefined}>
      {detail.ok
        ? <ClearanceDetail view={detail.data} office={me.ok ? me.data.activeOffice : null} actorId={me.ok ? me.data.actorId : null}
            sessions={periodSessions(sessions, currentSession(sessions))} />
        : <ProblemNotice problem={detail.problem} />}
    </Shell>
  );
}
