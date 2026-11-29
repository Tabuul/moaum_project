"use client";

/** V789 · the transfer carry-over clearance desk: every completed transfer with whether the carry-overs of the former department are
 *  cleared — the student, the former and new department and programme, the levels and their basis, the effective period, the transfer's
 *  approval, the carry-overs identified and cleared, the status and what asks for an officer. The Academic Office and the Registry
 *  record the ground of many at once (a Senate minute that lists students) and decide the Director of ICT's requests; the Director of
 *  ICT re-checks (it applies only what officers have recorded) and asks; a Head of Department or a Dean reads their own unit's. The
 *  list is paged and filtered by the server, and the CSV is the API's (logged on the export log). */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tabs, Two } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { SearchSelect } from "@/components/proto/SearchSelect";
import type { ScopeStructure } from "@/components/proto/ScopeBar";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { day } from "@/lib/format";
import { roleLabel } from "@/lib/offices";
import { shownCode } from "@/lib/course-code";
import type { Problem } from "@/lib/api";
import {
  APPROVAL_WORD, BULK_NOTE, DESK_NOTE, FLAG_KIND, FLAG_WORD, REQUEST_ACTION_WORD, SEMESTER_BASIS_WORD, SOURCE_WORD, STATE_KIND, TABS, TAB_WORD,
  bulkDoneWords, bulkTickWords, clearedWords, deskHref, levelsWords, mayOf, semesterWords, stateWords, sweepWords,
  type BulkAnswer, type ClearanceRequest, type DeskRow, type DeskTab, type DeskView, type Ground, type SweepAnswer,
} from "@/lib/transfer-clearance";
import { post, saveCsv } from "./clearanceApi";
import { DecideDialog, WithdrawDialog } from "./RequestDialogs";

export interface DeskFilters { tab: DeskTab; q: string; fac: string; dept: string; prog: string; session: string }

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const reasonOk = (s: string) => s.trim().length >= 10;

/** the ground of the ticked transfers, recorded at once (C10): one reference and one note for all, each transfer evaluated on its own */
function BulkDialog({ rows, onClose, onDone }: { rows: DeskRow[]; onClose: () => void; onDone: (a: BulkAnswer) => void }) {
  const [ground, setGround] = useState<Ground>("UNDERPERFORMANCE");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const refOk = ground !== "UNDERPERFORMANCE" || (reference.trim().length >= 3 && reference.trim().length <= 120);
  async function run() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await post<BulkAnswer>("/classify", { ids: rows.map((x) => x.id), ground, reference: reference.trim() || null, note: note.trim() },
        `Transfer carry-over clearance: ground recorded for ${plural(rows.length, "transfer")} (${ground === "UNDERPERFORMANCE" ? reference.trim() : "not for underperformance"}) - ${note.trim()}`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem, "The ground was not recorded"); return; }
      onDone(r.data);
    } finally { setBusy(false); }
  }
  return (
    <Modal wide title={`Record the ground for ${plural(rows.length, "transfer")}`} sub="One reference and one note for all; each transfer is evaluated on its own" onClose={onClose}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind="primary" busy={busy} busyLabel="Recording…" disabled={busy || !refOk || !reasonOk(note)} onClick={() => void run()}>Record the ground</Btn>
      </>}>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="eyebrow mb-1">Ground</legend>
        {(["UNDERPERFORMANCE", "OTHER"] as Ground[]).map((g) => (
          <label key={g} className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
            <input type="radio" name="tcl-bulk-ground" checked={ground === g} onChange={() => setGround(g)} />
            <span>{g === "UNDERPERFORMANCE" ? "For academic underperformance" : "Not for academic underperformance"}</span>
          </label>
        ))}
      </fieldset>
      {ground === "UNDERPERFORMANCE" ? (
        <Field id="tcl-bulk-ref" label="Senate or committee reference" required hint="The minute or memo that approved these transfers for academic underperformance">
          <input id="tcl-bulk-ref" className="ctl" value={reference} maxLength={120} onChange={(e) => setReference(e.target.value)} placeholder="e.g. SEN/2026/14" />
        </Field>
      ) : null}
      <Field id="tcl-bulk-note" label="Note" required hint={`Ten characters or more; kept on each transfer's record. ${note.trim().length} so far.`}>
        <textarea id="tcl-bulk-note" className="ctl" rows={3} maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="sub2">{BULK_NOTE}</div>
      <DTable pageSize={0} noPrint cols={["Transfer", "Student", "Step-down", "Status now"]} rows={rows.map((r) => {
        const lv = levelsWords(r);
        return [
          <span key="r" className="tnum">{r.ref}</span>, <Two key="s" a={r.student_name} b={<span className="tnum">{r.matric_no ?? "—"}</span>} />,
          // a step-down an officer stated on the transfer's page is kept by this record (only a new one stated there replaces it)
          <span key="l"><span className="tnum">{lv.levels}</span><span className="blk sub2">{r.level_explicit ? `${lv.basis}: kept` : lv.basis}</span></span>,
          <Pil key="st" kind={STATE_KIND[r.state]}>{stateWords(r)}</Pil>,
        ];
      })} />
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

export function TransferClearanceDesk({ view, filters, page, office, actorId, structure, sessions, requests, requestsProblem }: {
  view: DeskView; filters: DeskFilters; page: number; office: string | null; actorId: string | null; structure: ScopeStructure | null; sessions: string[];
  requests: ClearanceRequest[] | null; requestsProblem: Problem | null;
}) {
  const router = useRouter();
  const go = useQueryNav();
  // the server's answer says what this office may do; the office's own sets stand in where it says nothing
  const may = { ...mayOf(office), ...(view.may ?? {}) };
  const scope = view.scope ?? { fac: null, dept: null, prog: null };
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);
  const [bulkOutcome, setBulkOutcome] = useState<BulkAnswer | null>(null);
  const [sweep, setSweep] = useState<SweepAnswer | null>(null);
  const [busy, setBusy] = useState<"dry" | "apply" | "csv" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [deciding, setDeciding] = useState<{ r: ClearanceRequest; approve: boolean } | null>(null);
  const [withdrawing, setWithdrawing] = useState<ClearanceRequest | null>(null);

  const org = useMemo(() => {
    const facs = structure?.faculties ?? [];
    return {
      faculties: facs.map((f) => ({ code: f.code, name: f.name })),
      departments: facs.flatMap((f) => f.departments.map((d) => ({ code: d.code, name: d.name, faculty: f.code }))),
      programmes: facs.flatMap((f) => f.departments.flatMap((d) => d.programmes.filter((p) => !p.archived).map((p) => ({ code: p.code, name: p.name, faculty: f.code, dept: d.code })))),
    };
  }, [structure]);
  const fac = scope.fac ?? filters.fac;
  const dept = scope.dept ?? filters.dept;
  const depts = org.departments.filter((d) => !fac || d.faculty === fac);
  const progs = org.programmes.filter((p) => (!dept || p.dept === dept) && (!fac || p.faculty === fac));

  function nav(patch: Partial<DeskFilters>, toPage = 1) {
    setChecked(new Set());
    go(deskHref({ ...filters, ...patch }, toPage));
  }
  const filtered = !!(filters.q || filters.session || (filters.fac && !scope.fac) || (filters.dept && !scope.dept) || (filters.prog && !scope.prog));
  const pageIds = view.rows.filter((r) => !r.exclusion).map((r) => r.id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => checked.has(id));
  const toggle = (id: string) => setChecked((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function recheck(dryRun: boolean) {
    setBusy(dryRun ? "dry" : "apply");
    setProblem(null);
    try {
      const r = await post<SweepAnswer>("/sweep", { dryRun, studentId: null },
        dryRun ? "Transfer carry-over clearance: re-check (dry run)" : "Transfer carry-over clearance: re-check applied");
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem, "The re-check did not run"); return; }
      setSweep(r.data);
      if (!dryRun) { notify(`Re-check done: ${sweepWords(r.data)}`); router.refresh(); }
    } finally { setBusy(null); }
  }
  async function csv() {
    setBusy("csv");
    setProblem(null);
    try {
      const q = new URLSearchParams({ tab: filters.tab });
      for (const k of ["q", "fac", "dept", "prog", "session"] as const) { const v = k === "fac" ? fac : k === "dept" ? dept : k === "prog" ? (scope.prog ?? filters.prog) : filters[k]; if (v) q.set(k, v); }
      const p = await saveCsv(q.toString(), `transfer-carry-over-clearance-${filters.tab}.csv`, `Transfer carry-over clearance: ${TAB_WORD[filters.tab]} downloaded`);
      if (p) { setProblem(p); notifyProblem(p, "The CSV was not downloaded"); return; }
      notify("The list is downloaded");
    } finally { setBusy(null); }
  }

  const first = view.total ? (page - 1) * view.size + 1 : 0;
  const last = Math.min(view.total, page * view.size);
  const pages = Math.max(1, Math.ceil(view.total / Math.max(1, view.size)));
  const ticked = view.rows.filter((r) => checked.has(r.id));
  const showRequests = may.classify || may.request;

  return (
    <>
      <Note kind="info" title="What this desk does">{DESK_NOTE}</Note>

      <form className="filterbar" role="search" onSubmit={(e) => { e.preventDefault(); nav({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() }); }}>
        <div className="row" style={{ width: "100%", flexWrap: "wrap" }}>
          <Field id="tcl-q" label="Search" style={{ flex: "2 1 220px" }}>
            <input id="tcl-q" name="q" className="ctl" type="search" defaultValue={filters.q} key={filters.q} placeholder="Name, number or reference" autoComplete="off" />
          </Field>
          <Field id="tcl-session" label="Effective session" style={{ flex: "0 1 150px" }}>
            <select id="tcl-session" className="ctl" value={filters.session} onChange={(e) => nav({ session: e.target.value })}>
              <option value="">Any</option>
              {sessions.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field id="tcl-fac" label="Faculty" style={{ flex: "1 1 170px" }}>
            <SearchSelect id="tcl-fac" value={fac} disabled={!!scope.fac} onChange={(v) => nav({ fac: v, dept: "", prog: "" })} allLabel="Any faculty"
              options={org.faculties.map((f) => ({ value: f.code, label: f.name }))} valueLabel={fac} />
          </Field>
          <Field id="tcl-dept" label="Department" style={{ flex: "1 1 190px" }}>
            <SearchSelect id="tcl-dept" value={dept} disabled={!!scope.dept} onChange={(v) => nav({ dept: v, prog: "" })} allLabel="Any department"
              options={depts.map((d) => ({ value: d.code, label: d.name }))} valueLabel={dept} />
          </Field>
          <Field id="tcl-prog" label="Programme" style={{ flex: "1 1 220px" }}>
            <SearchSelect id="tcl-prog" value={scope.prog ?? filters.prog} disabled={!!scope.prog} onChange={(v) => nav({ prog: v })} allLabel="Any programme"
              options={progs.map((p) => ({ value: p.code, label: p.name }))} valueLabel={scope.prog ?? filters.prog} />
          </Field>
          <div className="row row--tight" style={{ alignSelf: "flex-end" }}>
            <Btn kind="primary" type="submit">Search</Btn>
            {filtered ? <Btn kind="ghost" onClick={() => { setChecked(new Set()); go(deskHref({ tab: filters.tab })); }}>Clear</Btn> : null}
          </div>
        </div>
        {scope.dept || scope.fac ? <div className="sub2 mt-1">Your office reads the transfers of its own {scope.dept ? "department" : "faculty"}, on either side of the transfer.</div> : null}
      </form>

      <Tabs<DeskTab> label="Transfer carry-over clearance" value={filters.tab} onChange={(t) => nav({ tab: t })}
        items={TABS.map((t) => ({ id: t, label: TAB_WORD[t], count: (view.counts?.[t] ?? 0).toLocaleString() }))} />

      {problem ? <ProblemNotice problem={problem} /> : null}
      {sweep ? (
        <Note kind={sweep.failed?.length ? "bad" : sweep.dryRun ? "info" : "ok"} title={sweep.dryRun ? "What the re-check would do" : "The re-check is done"}
          action={<span className="row row--inline row--tight">
            {sweep.dryRun ? <Btn kind="primary" busy={busy === "apply"} busyLabel="Applying…" disabled={busy !== null} onClick={() => void recheck(false)}>Apply</Btn> : null}
            <Btn kind="ghost" disabled={busy !== null} onClick={() => setSweep(null)}>Close</Btn>
          </span>}>
          {sweepWords(sweep)}. {sweep.dryRun ? "It applies only what officers have recorded: it lists the transfers not yet listed and adds the courses later results bring in." : null}
          {sweep.failed?.length ? (
            <ul className="list" style={{ marginTop: 4 }}>
              {sweep.failed.slice(0, 50).map((f) => <li key={`${f.ref}${f.code}`}><span className="tnum">{f.ref}</span>: {f.words} <span className="sub2">({f.code})</span></li>)}
            </ul>
          ) : null}
        </Note>
      ) : null}
      {bulkOutcome ? (
        <Note kind={bulkOutcome.refused.length ? "bad" : "ok"} title={`The ground is recorded for ${plural(bulkOutcome.done.length, "transfer")}${bulkOutcome.refused.length ? `; ${bulkOutcome.refused.length} not` : ""}`}
          action={<Btn kind="ghost" onClick={() => setBulkOutcome(null)}>Close</Btn>}>
          {bulkOutcome.done.length ? (
            <ul className="list" style={{ marginTop: 4 }}>
              {bulkOutcome.done.map((d) => <li key={d.id}><span className="tnum">{d.ref}</span>: {bulkDoneWords(d)}</li>)}
            </ul>
          ) : null}
          {bulkOutcome.refused.length ? (
            <>
              <b>Not recorded:</b>
              <ul className="list" style={{ marginTop: 4 }}>
                {bulkOutcome.refused.map((d) => <li key={d.id}><span className="tnum">{d.ref}</span>: {d.words} <span className="sub2">({d.code})</span></li>)}
              </ul>
            </>
          ) : null}
        </Note>
      ) : null}

      <Panel title={TAB_WORD[filters.tab]} right={<span className="row row--inline row--tight">
        <span>{view.total ? `${first}–${last} of ${view.total.toLocaleString()}` : "None"}</span>
        {may.recheck ? <Btn kind="ghost" size="sm" busy={busy === "dry"} busyLabel="Checking…" disabled={busy !== null} onClick={() => void recheck(true)}>Re-check now</Btn> : null}
        <Btn kind="ghost" size="sm" busy={busy === "csv"} busyLabel="Preparing…" disabled={busy !== null || !view.total} onClick={() => void csv()}>Download CSV</Btn>
      </span>}>
        {may.classify ? (
          <PBody>
            <div className="row" style={{ flexWrap: "wrap", gap: "var(--s-2)", alignItems: "center" }}>
              <Btn kind="ghost" size="sm" disabled={!pageIds.length} onClick={() => setChecked((x) => { const n = new Set(x); for (const id of pageIds) { if (allOnPage) n.delete(id); else n.add(id); } return n; })}>
                {allOnPage ? "Unselect this page" : "Select this page"}</Btn>
              <span className="grow" />
              {checked.size ? <b>{plural(checked.size, "transfer")} ticked</b> : null}
              <Btn kind="primary" size="sm" disabled={!ticked.length} onClick={() => setBulk(true)}>Record the ground for the ticked</Btn>
            </div>
            <div className="sub2 mt-1">{bulkTickWords(view.size)}</div>
          </PBody>
        ) : (
          <PBody><div className="sub2">{may.request ? "The Director of ICT re-checks and asks for a correction on a transfer's page; the Academic Office and the Registry record the ground and decide."
            : "Your office reads this list; the Academic Office and the Registry record the ground and correct a clearance."}</div></PBody>
        )}
        {view.rows.length ? (
          <DTable pageSize={0} noPrint title="Transfer carry-over clearance"
            cols={[...(may.classify ? ["|mid"] : []), "Student", "Former", "New", "Levels", "Effective", "Transfer approval", "Former carry-overs|num", "Cleared|num", "Clearance status", "|mid"]}
            rows={view.rows.map((r) => {
              const lv = levelsWords(r);
              return [
                ...(may.classify ? [<input key={`k${r.id}`} type="checkbox" aria-label={`Tick ${r.student_name}, ${r.ref}`} disabled={!!r.exclusion} checked={checked.has(r.id)}
                  title={r.exclusion ? "Not cleared by this rule: nothing to record" : undefined} onChange={() => toggle(r.id)} />] : []),
                <span key={`s${r.id}`}><Link className="lnk b600" href={`/transfer-clearance/${r.id}`}>{r.student_name}</Link>
                  <span className="blk sub2 tnum">{r.matric_no ?? "—"}</span><span className="blk sub2 tnum">{r.ref}</span></span>,
                <Two key={`f${r.id}`} a={r.from_dept_name ?? r.from_dept ?? "—"} b={r.from_programme_name ?? r.from_programme} />,
                <Two key={`n${r.id}`} a={r.to_dept_name ?? r.to_dept ?? "—"} b={r.to_programme_name ?? r.to_programme} />,
                <span key={`l${r.id}`}><span className="tnum b600">{lv.levels}</span><span className="blk sub2">{lv.basis}</span></span>,
                <span key={`e${r.id}`}><span className="tnum">{r.effective_session}</span><span className="blk">{semesterWords(r.effective_semester)}</span>
                  <span className="blk sub2">{SEMESTER_BASIS_WORD[r.semester_basis] ?? r.semester_basis}</span></span>,
                <span key={`a${r.id}`}>{APPROVAL_WORD[r.approval_status] ?? r.approval_status} · <span className="tnum">{r.source_ref}</span>
                  <span className="blk sub2">{SOURCE_WORD[r.source_kind] ?? r.source_kind}</span><span className="blk sub2">{day(r.approved_on ?? r.approved_at)}</span></span>,
                <span key={`i${r.id}`} className="tnum">{r.identified ?? 0}</span>,
                <span key={`c${r.id}`} className="tnum">{clearedWords(r)}</span>,
                <span key={`p${r.id}`}>
                  <Pil kind={r.state === "CLEARED" && !r.in_force ? "grey" : STATE_KIND[r.state] ?? "grey"}>{stateWords(r)}</Pil>
                  {(r.flags ?? []).length ? <span className="row mt-1" style={{ flexWrap: "wrap", gap: 4 }}>{(r.flags ?? []).map((f) => <Pil key={f} kind={FLAG_KIND[f] ?? "grey"}>{FLAG_WORD[f] ?? f}</Pil>)}</span> : null}
                </span>,
                <LinkBtn key={`o${r.id}`} kind="ghost" href={`/transfer-clearance/${r.id}`}>Open</LinkBtn>,
              ];
            })} />
        ) : (
          <PBody><div className="sub2">{filtered ? "No transfer matches these filters." : filters.tab === "REVIEW" ? "No transfer waits for review." : "No transfer is listed here."}</div></PBody>
        )}
        <PBody>
          <div className="row row--base">
            <span className="sub2">Page {page} of {pages}</span>
            <span className="grow" />
            <Btn kind="ghost" size="sm" disabled={page <= 1} onClick={() => nav({}, page - 1)}>Previous</Btn>
            <Btn kind="ghost" size="sm" disabled={page >= pages} onClick={() => nav({}, page + 1)}>Next</Btn>
          </div>
          {may.classify ? (
            <div className="sub2 mt-1">A student moved on the old portal whose transfer the portal does not hold is not listed: restore the transfer first (Bulk Inter-Departmental
              Transfer, &ldquo;approved on the old portal&rdquo;, with the Transfer Ground and Level Before Transfer columns), and it is listed and classified as it is restored.</div>
          ) : null}
        </PBody>
      </Panel>

      {showRequests ? (
        <Panel title="Corrections asked for" right={requests ? `${requests.length} waiting` : undefined}>
          {requestsProblem ? <PBody><ProblemNotice problem={requestsProblem} /></PBody> : null}
          {requests ? (requests.length ? (
            <DTable pageSize={0} cols={["Request", "Transfer", "Student", "What is asked", "Reason", "Asked", "|mid"]} rows={requests.map((r) => {
              const own = !!actorId && r.requested_by === actorId;
              return [
                <span key="r" className="tnum b600">{r.ref}</span>,
                <Link key="c" className="lnk tnum" href={`/transfer-clearance/${r.clearance_id}`}>{r.clearance_ref ?? "Open"}</Link>,
                <Two key="s" a={r.student_name ?? "—"} b={<span className="tnum">{r.matric_no ?? "—"}</span>} />,
                <span key="w">{REQUEST_ACTION_WORD[r.action] ?? r.action}{r.course_code ? <span className="blk tnum b600">{shownCode(r.course_code)}</span> : null}</span>,
                <span key="y">{r.reason}</span>,
                <span key="a" className="sub2">{day(r.requested_at)}<span className="blk">{r.requested_by_name ?? "—"}{r.requested_office ? ` (${roleLabel(r.requested_office)})` : ""}</span></span>,
                <span key="x" className="row row--inline row--tight">
                  {may.classify && !own ? <>
                    <Btn kind="primary" size="sm" onClick={() => setDeciding({ r, approve: true })}>Approve</Btn>
                    <Btn kind="ghost" size="sm" onClick={() => setDeciding({ r, approve: false })}>Decline</Btn>
                  </> : null}
                  {may.request && own ? <Btn kind="ghost" size="sm" onClick={() => setWithdrawing(r)}>Withdraw</Btn> : null}
                </span>,
              ];
            })} texts={requests.map((r) => `${r.ref} ${r.clearance_ref ?? ""} ${r.student_name ?? ""} ${r.matric_no ?? ""} ${r.course_code ?? ""} ${r.reason}`)} />
          ) : <PBody><div className="sub2">No correction waits for a decision.</div></PBody>) : null}
          <PBody><div className="sub2">The Director of ICT asks, with a reason, on a transfer&rsquo;s page; the Academic Office, the Registrar or the Deputy Registrar decides — never the officer who asked.</div></PBody>
        </Panel>
      ) : null}

      {bulk ? <BulkDialog rows={ticked} onClose={() => setBulk(false)}
        onDone={(a) => { setBulk(false); setBulkOutcome(a); setChecked(new Set()); notify(`The ground is recorded for ${plural(a.done.length, "transfer")}`); router.refresh(); }} /> : null}
      {deciding ? <DecideDialog r={deciding.r} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); router.refresh(); }} /> : null}
      {withdrawing ? <WithdrawDialog r={withdrawing} onClose={() => setWithdrawing(null)} onDone={() => { setWithdrawing(null); router.refresh(); }} /> : null}
    </>
  );
}
