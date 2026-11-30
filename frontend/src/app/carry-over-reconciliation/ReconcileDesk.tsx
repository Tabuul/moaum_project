"use client";

/** V791 · the carry-over reconciliation desk: the carry-overs a registration still holds that the record no longer owes (passed before the
 *  registration, or cleared by a transfer), and the owed courses whose evidence needs the Academic Office's eye — read by the database for
 *  a scope (the session, a programme, a department, one student) in two modes: the entries on registrations (each with the action the
 *  database proposes: drop, keep as history, or review) and the owed courses to review. One officer of the Academic Office or the
 *  Registry prepares a batch of the entries; another applies it (each entry checked again, marked Dropped, never deleted); a prepared
 *  batch may be cancelled with a reason. The Director of ICT reads. The CSV is the API's (logged on the export log).
 *  V791 round 1 (P17): the list of the scope is a slot the server streams in (PreviewPart); the whole session is read only when the
 *  officer asks; after a prepare, an apply or a cancel the desk reads its batches again — never the whole list. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tabs, Two } from "@/components/proto/ui";
import { Field } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { SearchSelect } from "@/components/proto/SearchSelect";
import type { ScopeStructure } from "@/components/proto/ScopeBar";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { day } from "@/lib/format";
import { roleLabel } from "@/lib/offices";
import type { Problem } from "@/lib/api";
import type { SearchHit } from "@/lib/student";
import {
  DESK_NOTE, MODES, MODE_WORD, applyBlock, appliedWords, batchCountsWords, batchKind, batchWord, deskHref, narrowed, preparedWords, scopeWords,
  type Batch, type DeskFilters, type DeskMay, type Mode,
} from "@/lib/carry-reconcile";
import { readBatches } from "./reconcileApi";
import { ApplyDialog, CancelDialog } from "./ReconcileParts";
import { DeskProvider } from "./deskContext";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function ReconcileDesk({ filters, preview, batches: batches0, batchesProblem: batchesProblem0, may, actorId, structure, sessions, currentSession, studentHits, studentName }: {
  filters: DeskFilters;
  /** the list of the scope, streamed in by the server (null until a scope is chosen) */
  preview: ReactNode;
  batches: Batch[] | null; batchesProblem: Problem | null;
  /** what the acting office may do: the server's answer, the office's own sets where it says nothing */
  may: DeskMay;
  actorId: string | null; structure: ScopeStructure | null; sessions: string[]; currentSession: string;
  /** a student search with more than one match: the student is picked from them */
  studentHits: SearchHit[] | null;
  /** the student the scope names, as the search found them */
  studentName: string | null;
}) {
  const router = useRouter();
  const go = useQueryNav();
  const [applying, setApplying] = useState<Batch | null>(null);
  const [cancelling, setCancelling] = useState<Batch | null>(null);
  const [outcome, setOutcome] = useState<{ kind: "ok" | "bad" | "info"; title: string; words: string; href?: string; reread?: boolean } | null>(null);
  // the batches as the server last read them: the page's, then the desk's own reads after an act (keyed to the page's, so a new page
  // read replaces them)
  const [read, setRead] = useState<{ from: Batch[] | null; rows: Batch[] | null; problem: Problem | null; may: Partial<DeskMay> | null }>({ from: batches0, rows: batches0, problem: batchesProblem0, may: null });
  const [reading, setReading] = useState(false);
  if (read.from !== batches0) setRead({ from: batches0, rows: batches0, problem: batchesProblem0, may: null });
  const batches = read.rows;
  const batchesProblem = read.problem;
  const mayNow: DeskMay = { ...may, ...(read.may ?? {}) };

  const org = useMemo(() => {
    const facs = structure?.faculties ?? [];
    return {
      departments: facs.flatMap((f) => f.departments.map((d) => ({ code: d.code, name: d.name }))),
      programmes: facs.flatMap((f) => f.departments.flatMap((d) => d.programmes.filter((p) => !p.archived).map((p) => ({ code: p.code, name: p.name, dept: d.code })))),
    };
  }, [structure]);
  const progs = org.programmes.filter((p) => !filters.dept || p.dept === filters.dept);

  const nav = (patch: Partial<DeskFilters>) => go(deskHref({ ...filters, ...patch }));
  const scoped = narrowed(filters);

  /** the batches read again — after a prepare, an apply or a cancel; the list of the scope is not read again */
  async function reloadBatches() {
    setReading(true);
    try {
      const r = await readBatches(50);
      setRead((cur) => (r.ok ? { from: cur.from, rows: r.data.rows, problem: null, may: r.data.may ?? null } : { ...cur, problem: r.problem }));
    } finally { setReading(false); }
  }

  const acts = {
    prepared: (a: Record<string, unknown>) => {
      setOutcome({ kind: "ok", title: "The batch is prepared", words: preparedWords(a), href: typeof a.batchId === "string" ? `/carry-over-reconciliation/${encodeURIComponent(a.batchId)}` : undefined });
      void reloadBatches();
    },
  };

  return (
    <DeskProvider value={acts}>
      <Note kind="info" title="What this desk does">{DESK_NOTE}</Note>

      <form className="filterbar" role="search" onSubmit={(e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get("sq") ?? "").trim(); nav({ sq: q, sid: "" }); }}>
        <div className="row" style={{ width: "100%", flexWrap: "wrap" }}>
          <Field id="crc-session" label="Session" style={{ flex: "0 1 160px" }}>
            <select id="crc-session" className="ctl" value={filters.session || currentSession} onChange={(e) => nav({ session: e.target.value === currentSession ? "" : e.target.value })}>
              {sessions.map((s) => <option key={s} value={s}>{s}{s === currentSession ? " (current)" : ""}</option>)}
            </select>
          </Field>
          <Field id="crc-dept" label="Department" style={{ flex: "1 1 200px" }}>
            <SearchSelect id="crc-dept" value={filters.dept} onChange={(v) => nav({ dept: v, prog: "" })} allLabel="Any department"
              options={org.departments.map((d) => ({ value: d.code, label: d.name }))} valueLabel={filters.dept} />
          </Field>
          <Field id="crc-prog" label="Programme" style={{ flex: "1 1 220px" }}>
            <SearchSelect id="crc-prog" value={filters.prog} onChange={(v) => nav({ prog: v })} allLabel="Any programme"
              options={progs.map((p) => ({ value: p.code, label: p.name }))} valueLabel={filters.prog} />
          </Field>
          <Field id="crc-sq" label="Student" style={{ flex: "1 1 220px" }}>
            <input id="crc-sq" name="sq" className="ctl" type="search" defaultValue={filters.sid ? studentName ?? filters.sq : filters.sq} key={`${filters.sid}|${filters.sq}`}
              placeholder="Matriculation number or name" autoComplete="off" />
          </Field>
          <div className="row row--tight" style={{ alignSelf: "flex-end" }}>
            <Btn kind="primary" type="submit">Find</Btn>
            {scoped || filters.sq || filters.session || filters.all ? <Btn kind="ghost" onClick={() => go(deskHref({ mode: filters.mode }))}>Clear</Btn> : null}
          </div>
        </div>
        {filters.sid && studentName ? <div className="sub2 mt-1">One student: <b>{studentName}</b>.</div> : null}
      </form>

      {studentHits && studentHits.length ? (
        <Panel title="Pick the student" right={plural(studentHits.length, "match", "matches")}>
          <DTable pageSize={0} noPrint cols={["Student", "Programme", "|mid"]} rows={studentHits.map((h) => [
            <Two key={`n${h.id}`} a={h.name} b={<span className="tnum">{h.identifier}</span>} />,
            <span key={`d${h.id}`} className="sub2">{h.detail}</span>,
            <Btn key={`p${h.id}`} kind="ghost" size="sm" onClick={() => nav({ sid: h.id, sq: h.identifier })}>Pick</Btn>,
          ])} />
        </Panel>
      ) : studentHits && filters.sq ? <Note kind="info" title="No student found">No student matches &ldquo;{filters.sq}&rdquo;. Try the matriculation number.</Note> : null}

      <Tabs<Mode> label="What the desk lists" value={filters.mode} onChange={(m) => nav({ mode: m })} items={MODES.map((m) => ({ id: m, label: MODE_WORD[m] }))} />

      {outcome ? (
        <Note kind={outcome.kind} title={outcome.title} action={<span className="row row--inline row--tight">
          {outcome.href ? <LinkBtn kind="primary" size="sm" href={outcome.href}>Open the batch</LinkBtn> : null}
          {outcome.reread && preview ? <Btn kind="ghost" size="sm" onClick={() => { setOutcome(null); router.refresh(); }}>Read the list again</Btn> : null}
          <Btn kind="ghost" size="sm" onClick={() => setOutcome(null)}>Close</Btn>
        </span>}>{outcome.words}</Note>
      ) : null}

      {preview ?? (filters.mode === "REVIEW" ? (
        <Note kind="info" title="Pick a programme, a department or a student">
          The owed courses to review are read for a narrower scope than the whole University, student by student: pick one above. A department can take a minute or more.
        </Note>
      ) : (
        <Note kind="info" title="Pick a programme, a department or a student"
          action={<Btn kind="ghost" size="sm" onClick={() => nav({ all: true })}>Read the whole session</Btn>}>
          The carry-overs on registrations are read for the scope you pick. The whole session can be read too: every registration of it is read against the record, which can take a minute or more.
        </Note>
      ))}

      <Panel title="Batches" right={batches ? <span className="row row--inline row--tight">{reading ? <span className="sub2">Reading…</span> : null}{plural(batches.length, "batch", "batches")}</span> : undefined}>
        {batchesProblem ? <PBody><ProblemNotice problem={batchesProblem} /></PBody> : null}
        {batches ? (batches.length ? (
          <DTable pageSize={0} cols={["Batch", "Scope", "Rows", "State", "Prepared", "Applied or cancelled", "|mid"]} rows={batches.map((b) => {
            const block = applyBlock(b, mayNow, actorId);
            return [
              <Link key={`r${b.id}`} className="lnk tnum b600" href={`/carry-over-reconciliation/${encodeURIComponent(b.id)}`}>{b.ref}</Link>,
              <span key={`s${b.id}`} className="sub2">{scopeWords(b.scope)}{b.note ? <span className="blk">{b.note}</span> : null}</span>,
              <span key={`n${b.id}`}><b className="tnum">{(b.rows ?? 0).toLocaleString()}</b><span className="blk sub2">{batchCountsWords(b)}</span></span>,
              <Pil key={`t${b.id}`} kind={batchKind(b.state)}>{batchWord(b.state)}</Pil>,
              <span key={`p${b.id}`} className="sub2">{day(b.prepared_at)}<span className="blk">{b.prepared_by_name ?? "—"}{b.prepared_office ? ` (${roleLabel(b.prepared_office)})` : ""}</span></span>,
              <span key={`a${b.id}`} className="sub2">{b.applied_at ? <>{day(b.applied_at)}<span className="blk">{b.applied_by_name ?? "—"}{b.applied_office ? ` (${roleLabel(b.applied_office)})` : ""}</span></>
                : b.cancelled_at ? <>Cancelled {day(b.cancelled_at)}<span className="blk">{b.cancelled_by_name ?? "—"}{b.cancel_reason ? `: ${b.cancel_reason}` : ""}</span></> : "—"}</span>,
              <span key={`x${b.id}`} className="row row--inline row--tight">
                <LinkBtn kind="ghost" size="sm" href={`/carry-over-reconciliation/${encodeURIComponent(b.id)}`}>Open</LinkBtn>
                {b.state === "PREPARED" && mayNow.apply ? <Btn kind="primary" size="sm" disabled={!!block} title={block ?? undefined} onClick={() => setApplying(b)}>Apply</Btn> : null}
                {b.state === "PREPARED" && mayNow.cancel ? <Btn kind="ghost" size="sm" onClick={() => setCancelling(b)}>Cancel</Btn> : null}
              </span>,
            ];
          })} texts={batches.map((b) => `${b.ref} ${scopeWords(b.scope)} ${b.state} ${b.prepared_by_name ?? ""} ${b.note ?? ""}`)} />
        ) : <PBody><div className="sub2">No batch is prepared yet.</div></PBody>) : null}
        <PBody><div className="sub2">A batch is prepared by one officer of the Academic Office or the Registry and applied by another — never by the officer who prepared it. Applying a batch twice changes nothing.</div></PBody>
      </Panel>

      {applying ? <ApplyDialog batch={applying} onClose={() => setApplying(null)}
        onDone={(a) => {
          const ref = applying.ref;
          setApplying(null);
          setOutcome({ kind: "ok", title: `${ref} is applied`, words: `${appliedWords(a)} The list above is as it was read before the apply.`, reread: true });
          notify(`${ref} is applied`);
          void reloadBatches();
        }} /> : null}
      {cancelling ? <CancelDialog batch={cancelling}
        onClose={() => setCancelling(null)} onDone={() => { const ref = cancelling.ref; setCancelling(null); setOutcome({ kind: "info", title: `${ref} is cancelled`, words: "Nothing on any registration changed." }); notify(`${ref} is cancelled`); void reloadBatches(); }} /> : null}
    </DeskProvider>
  );
}
