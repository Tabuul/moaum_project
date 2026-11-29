import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { sessionRows } from "@/lib/sessions-server";
import { currentSession } from "@/lib/sessions";
import { periodSessions } from "@/lib/transfer-clearance";
import { TransferReview, type Review } from "./TransferReview";

export const dynamic = "force-dynamic";

/** /transfers/[id] — V734: one inter-departmental transfer application reviewed: the student's academic profile, each side's department,
 *  faculty and College, the reason, the old portal's documents, what is paid, every decision so far, and the desk's Approve or Decline;
 *  V789: at the Academic Office's final approval, the ground (for academic underperformance) and the level the student is stepped down to */
export default async function TransferReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [me, review, sessions] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<Review>(`/api/v1/transfers/${encodeURIComponent(id)}`),
    sessionRows(),
  ]);
  return (
    <Shell route="t/transfers" me={me.ok ? me.data : null}>
      {review.ok ? <TransferReview review={review.data} office={me.ok ? me.data.activeOffice ?? null : null} sessions={periodSessions(sessions, currentSession(sessions))} />
        : <ProblemNotice problem={review.problem} />}
    </Shell>
  );
}
