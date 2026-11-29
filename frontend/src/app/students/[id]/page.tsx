import { cookies } from "next/headers";
import { api } from "@/lib/api";
import { isUnavailable } from "@/lib/api-problems";
import { readScope, SCOPE_COOKIE } from "@/lib/scope";
import type { StudentRecord } from "@/lib/student";
import type { StudentFigures } from "@/lib/student-figures";
import { Shell, type Me } from "@/components/proto/Shell";
import { Note } from "@/components/proto/ui";
import { ProblemNotice } from "@/components/ProblemNotice";
import { Student360 } from "./Student360";
import type { Classification } from "./ClassificationPanel";
import type { Overview } from "./FullRecord";
import { MessagesPanel } from "@/components/MessagesPanel";
import { PaymentCorrections, type PaymentCorrection } from "@/components/finance/PaymentCorrections";
import { defaultSession } from "@/lib/sessions-server";

export const dynamic = "force-dynamic";

/* The page is rendered on the server and sends nothing until every read it asks for has answered, so no read may be left
   waiting: when the database is slow, one slow read used to hold the whole page until the browser or a proxy gave up on it,
   and the person saw a failed page and no record. The record is what the page is and has the longest time; each other read
   (the figures, the classification, the full record's overview) gives up after twelve seconds, who is signed in and the payment
   reallocations after eight each (the second begins when the first has answered), and the page is shown without what was not
   read and says so. The longest the six reads can take together is therefore twenty seconds, inside what a proxy in front of the
   portal waits for a first byte. */
const RECORD_MS = 20_000;
const PART_MS = 12_000;
const ME_MS = 8_000;
const SWAPS_MS = 8_000;

/* V527: the offices that read the school-fees payments the Bursary reallocated on an account */
const SWAP_OFFICES = ["bursar", "studentaccounts", "audit", "deputyaudit", "super", "registrar", "dregistrar", "ict", "admin"];
/* V440: the offices that read what the portal sent the student, for the whole University's records */
const MESSAGE_OFFICES = ["ict", "admin", "super", "registrar", "dregistrar", "records", "academic", "dsa"];

/** "a", "a and b", "a, b and c" */
function listed(parts: string[]): string {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export default async function StudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  // the session the address or the remembered scope names; the University's calendar is read only when neither names one
  const cookie = (await cookies()).get(SCOPE_COOKIE)?.value;
  let scope = readScope(sp, cookie, "");
  if (!scope.session) scope = readScope(sp, cookie, await defaultSession());

  /* V360: the student's own figures — the session's school fees (for the offices that read them) and the CGPA from the
     published results — as the student sees them, beside the record. They are read on their own (/figures), not as the
     student's whole dashboard (/portal), which is some 330–440 statements for three numbers. */
  const mePromise = api<Me>("/api/v1/iam/me", { timeoutMs: ME_MS });
  // V527: asked as soon as the signed-in office is known, beside the other reads, not after them
  const swapsPromise = mePromise.then((m) => {
    const office = m.ok ? m.data.activeOffice ?? "" : "";
    return SWAP_OFFICES.includes(office) ? api<PaymentCorrection[]>(`/api/v1/finance/payment-swaps/of/${id}`, { timeoutMs: SWAPS_MS }) : null;
  });
  const [me, record, figures, classification, overview, swapsRead] = await Promise.all([
    mePromise,
    api<StudentRecord>(`/api/v1/student/students/${id}?session=${encodeURIComponent(scope.session)}`, { timeoutMs: RECORD_MS }),
    api<StudentFigures>(`/api/v1/student/students/${id}/figures`, { timeoutMs: PART_MS }),
    api<Classification>(`/api/v1/student/students/${id}/classification`, { timeoutMs: PART_MS }),
    // the full record's overview (Student 360°): the other tabs are read when opened
    api<Overview>(`/api/v1/student/students/${id}/full/overview`, { timeoutMs: PART_MS }),
    swapsPromise,
  ]);

  const office = me.ok ? me.data.activeOffice ?? "" : "";
  const mayMessages = MESSAGE_OFFICES.includes(office);
  const swaps = record.ok ? swapsRead : null;

  // what could not be read just now (the API did not answer in time or was not reachable) — said, so that a missing figure is
  // never taken for a student who has none, nor a missing office for lost permissions; a part an office is not permitted to read
  // is not named (its panel says so)
  const unread: string[] = [];
  if (!me.ok && isUnavailable(me.problem)) unread.push("which office you are acting as (so the actions, the messages and the payment reallocations are not offered)");
  if (!figures.ok && isUnavailable(figures.problem)) unread.push("the student's fees and standing");
  if (!classification.ok && isUnavailable(classification.problem)) unread.push("the classification");
  if (!overview.ok && isUnavailable(overview.problem)) unread.push("the full record's tabs");
  if (swaps && !swaps.ok && isUnavailable(swaps.problem)) unread.push("the payment reallocations");

  return (
    <Shell route="t/student" me={me.ok ? me.data : null}>
      {!record.ok ? (
        <ProblemNotice problem={record.problem} />
      ) : (
        <>
          {unread.length > 0 ? (
            <Note kind="info" title="Part of this record could not be read just now">
              The portal could not read {listed(unread)} just now. What is shown was read; what is missing is said in its own place. Reload the page to read the rest.
            </Note>
          ) : null}
          <Student360 record={record.data} figures={figures.ok ? figures.data : null} figuresProblem={figures.ok ? null : figures.problem}
            session={scope.session} actingOffice={me.ok ? me.data.activeOffice : null}
            classification={classification.ok ? classification.data : null}
            full={overview.ok ? { overview: overview.data, swaps: swaps && swaps.ok ? swaps.data : null, messages: mayMessages, initialTab: typeof sp.tab === "string" ? sp.tab : null } : null} />
          {!overview.ok && swaps && swaps.ok ? <PaymentCorrections items={swaps.data} staff /> : null}
          {!overview.ok && mayMessages ? <MessagesPanel path={`/api/v1/students/${id}/messages`} /> : null}
        </>
      )}
    </Shell>
  );
}
