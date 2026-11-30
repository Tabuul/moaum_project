import { Suspense } from "react";
import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import type { ScopeStructure } from "@/components/proto/ScopeBar";
import { sessionRows } from "@/lib/sessions-server";
import { currentSession } from "@/lib/sessions";
import type { SearchResult, SearchHit } from "@/lib/student";
import { deskAll, deskMode, mayOf, previewQuery, type Batches, type DeskFilters } from "@/lib/carry-reconcile";
import { ReconcileDesk } from "./ReconcileDesk";
import { PreviewPart, PreviewWaiting } from "./PreviewPart";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** the longest the desk waits for its batches; the list of the scope streams in apart (PreviewPart) */
const BATCHES_MS = 20_000;

/** t/carryreconcile — V791: the carry-overs the registrations of existing students still hold that the record no longer owes (a course
 *  passed before the registration, or cleared by a transfer), and the owed courses whose evidence needs the Academic Office's eye, read by
 *  the database for a scope; a batch prepared by one officer of the Academic Office or the Registry and applied by another; the Director
 *  of ICT reads. The mode, the scope and the student are in the address; the student is found by number or name and picked.
 *  V791 round 1 (P17): the whole session is read only when the officer asks for it (all=1), the list is streamed in behind the filters
 *  and the batches (which never wait for it), and its read has a time limit. */
export default async function CarryOverReconciliationPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const text = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 120) : "");
  const session = /^\d{4}\/\d{4}$/.test(text("session")) ? text("session") : "";
  const sid0 = UUID.test(text("sid")) ? text("sid") : "";
  const sq = text("sq");
  const [me, structure, sessions, batches] = await Promise.all([
    api<Me>("/api/v1/iam/me"), api<ScopeStructure>("/api/v1/ref/structure"), sessionRows(),
    api<Batches>("/api/v1/carry-over-reconciliation/batches?limit=50", { timeoutMs: BATCHES_MS }),
  ]);

  // a student named by number or name: found, and taken at once when the search finds exactly one; else picked from the matches
  let sid = sid0;
  let studentHits: SearchHit[] | null = null;
  let studentName: string | null = null;
  if (sq) {
    const found = await api<SearchResult>(`/api/v1/student/search?q=${encodeURIComponent(sq)}&kind=students`);
    const hits = found.ok ? (found.data.hits ?? []).filter((h) => h.kind === "students") : [];
    const exact = found.ok && found.data.exact?.kind === "students" ? found.data.exact : null;
    const one = exact ?? (hits.length === 1 ? hits[0] : null);
    const chosen = sid ? hits.find((h) => h.id === sid) ?? (exact?.id === sid ? exact : null) : one;
    if (!sid && one) sid = one.id;
    studentName = chosen ? `${chosen.name} (${chosen.identifier})` : null;
    if (!sid) studentHits = hits;
  }

  const filters: DeskFilters = { mode: deskMode(text("mode")), session, dept: text("dept"), prog: text("prog"), sid, sq, all: deskAll(text("all")) };
  const q = previewQuery(filters);
  const office = me.ok ? me.data.activeOffice : null;
  const may = { ...mayOf(office), ...(batches.ok ? batches.data.may ?? {} : {}) };
  const names = sessions.filter((s) => s.state !== "CANCELLED").map((s) => s.name);
  const current = currentSession(sessions);
  return (
    <Shell route="t/carryreconcile" me={me.ok ? me.data : null}>
      <ReconcileDesk filters={filters} batches={batches.ok ? batches.data.rows : null} batchesProblem={batches.ok ? null : batches.problem} may={may}
        actorId={me.ok ? me.data.actorId : null} structure={structure.ok ? structure.data : null} sessions={names.includes(current) ? names : [current, ...names]}
        currentSession={current} studentHits={studentHits} studentName={studentName}
        preview={q ? (
          // a new scope remounts the boundary, so the desk says at once that the new list is being read
          <Suspense key={q} fallback={<PreviewWaiting filters={filters} />}>
            <PreviewPart query={q} filters={filters} may={may} />
          </Suspense>
        ) : null} />
    </Shell>
  );
}
