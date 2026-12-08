"use client";
/** V810 · the acts on one MBBS cohort, a tab each: students chosen by filters (individually, a page, or every match) and assigned in
 *  bulk after the server's preview; the cohort's session set (its members moved with it, all or none) and its members brought to it;
 *  its promotion (the Board decides); its calendar (whose registration period opens and closes course registration for its students,
 *  never opening what the University's or the College's semester closes); and every act and member change it has kept. */
import { useEffect, useMemo, useState } from "react";
import type { Problem } from "@/lib/api";
import { Btn, KvGrid, Note, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { officeLabel } from "@/lib/offices";
import {
  CALENDAR_FIELDS, DEFAULT_CANDIDATE_FILTER, MAX_STUDENTS, PROMOTE_ORDER, PROMOTE_OUTCOME, SESSION_OUTCOME, actWords, blockedLine, calendarBody,
  calendarChanged, calendarCleared, calendarDates, candidateQuery, changeLine, describeJson, initialTicks, levelsOf, mayWrite, memberEventWords,
  optionWhyWords, plural, promoteSummary, reasonOk, semesterWords, sessionBadge, sexWords, titleCase, whyWords,
  type AssignPreview, type CalendarDates, type CalendarRow, type CandidateFilter, type Candidates, type CohortOption, type CohortPage, type History,
  type MoveCounts, type MovePreview, type PromotePreview,
} from "@/lib/mbbs-cohorts";
import { AssignConfirm, type Destination } from "../AssignConfirm";
import { assignPreview, call, send } from "../call";

const n = (x: number | undefined | null) => Number(x ?? 0).toLocaleString("en-GB");
const PAGE = 50;
const STATUSES = ["ACTIVE", "PROBATION", "ADMITTED", "DEFERRED", "SUSPENDED", "WITHDRAWN", "GRADUATED"];

/* ── Assign students ── */

export function AssignTab({ page, version, onChanged }: { page: CohortPage; version: number; onChanged: () => void }) {
  const c = page.cohort;
  const [draft, setDraft] = useState<CandidateFilter>(DEFAULT_CANDIDATE_FILTER);
  const [applied, setApplied] = useState<CandidateFilter>(DEFAULT_CANDIDATE_FILTER);
  const [offset, setOffset] = useState(0);
  const [seen, setSeen] = useState(0);
  const [list, setList] = useState<{ key: string; data: Candidates } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [options, setOptions] = useState<CohortOption[]>([]);
  const [chosen, setChosen] = useState<Map<string, string>>(new Map());
  const [note, setNote] = useState<string | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [dest, setDest] = useState(c.id);
  const [busy, setBusy] = useState<"all" | "preview" | null>(null);
  const [preview, setPreview] = useState<{ dest: Destination; ids: string[]; data: AssignPreview } | null>(null);
  const qs = candidateQuery(c.programme_code, applied, { limit: PAGE, offset });
  const key = `${qs}|${version}|${seen}`;

  useEffect(() => {
    let live = true;
    void call<Candidates>(`/college/cohorts/candidates?${qs}`).then((r) => {
      if (!live) return;
      if (r.ok) { setList({ key, data: r.data }); setProblem(null); }
      else setProblem(r.problem);
    });
    return () => { live = false; };
  }, [qs, key]);
  useEffect(() => {
    let live = true;
    void call<CohortOption[]>("/college/cohorts/options").then((r) => { if (live && r.ok) setOptions(r.data); });
    return () => { live = false; };
  }, [version]);

  const rows = list?.data.rows ?? [];
  const total = list?.data.total ?? 0;
  const loading = list?.key !== key;
  const allOnPage = rows.length > 0 && rows.every((r) => chosen.has(r.student_id));
  const actives = options.filter((o) => o.status === "ACTIVE");
  const destination = actives.find((o) => o.id === dest) ?? (c.status === "ACTIVE" ? { id: c.id, name: c.name, code: c.code, level: c.level, session: c.session, status: c.status } : null);
  const levels = levelsOf(c);

  function apply(next: CandidateFilter) { setApplied(next); setOffset(0); setSeen((s) => s + 1); }
  function toggle(id: string, name: string, on: boolean) {
    setChosen((m) => { const x = new Map(m); if (on) x.set(id, name); else x.delete(id); return x; });
  }
  function togglePage(on: boolean) {
    setChosen((m) => { const x = new Map(m); for (const r of rows) { if (on) x.set(r.student_id, r.name); else x.delete(r.student_id); } return x; });
  }
  async function everyMatch() {
    setBusy("all");
    setProblem(null);
    const r = await call<{ ids: string[]; capped: boolean; total: number }>(`/college/cohorts/candidates/ids?${candidateQuery(c.programme_code, applied)}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    setChosen((m) => { const x = new Map(m); for (const id of r.data.ids) if (!x.has(id)) x.set(id, ""); return x; });
    setNote(r.data.capped
      ? `The first ${n(r.data.ids.length)} of ${n(r.data.total)} matching students are chosen: one act takes ${n(MAX_STUDENTS)} at most. Assign them, then choose the rest.`
      : `${plural(r.data.ids.length, "matching student")} chosen.`);
  }
  async function look() {
    if (!destination) return;
    setBusy("preview");
    setProblem(null);
    const ids = [...chosen.keys()];
    const r = await assignPreview(destination.id, ids, transfer);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    setPreview({ dest: { id: destination.id, name: destination.name, code: destination.code, level: destination.level, session: destination.session }, ids, data: r.data });
  }
  const set = (k: keyof CandidateFilter, v: string) => setDraft((f) => ({ ...f, [k]: v }));

  if (c.status !== "ACTIVE" && !actives.length) {
    return <Note kind="info" title="Students join an active cohort">This cohort is {c.status.toLowerCase()}; make it active, or open an active cohort to assign students to it.</Note>;
  }
  return (
    <>
      <Panel title="Choose the students" right={`MBBS students of ${c.programme ?? c.programme_code}`}>
        <PBody>
          <form className="row row--end" style={{ gap: 8, flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); apply(draft); }}>
            <Field id="as-fac" label="Faculty" style={{ flex: "1 1 170px" }}><input id="as-fac" className="ctl" value={c.faculty ?? "—"} readOnly disabled /></Field>
            <Field id="as-dept" label="Department" style={{ flex: "1 1 170px" }}><input id="as-dept" className="ctl" value={c.department ?? "—"} readOnly disabled /></Field>
            <Field id="as-prog" label="Programme" style={{ flex: "1 1 170px" }}><input id="as-prog" className="ctl" value={c.programme ?? c.programme_code} readOnly disabled /></Field>
            <Field id="as-ay" label="Admission year" style={{ flex: "0 1 120px" }}>
              <input id="as-ay" className="ctl tnum" inputMode="numeric" value={draft.admissionYear} onChange={(e) => set("admissionYear", e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} />
            </Field>
            <Field id="as-entry" label="Entry session" style={{ flex: "0 1 130px" }}>
              <input id="as-entry" className="ctl tnum" placeholder="YYYY/YYYY" value={draft.entrySession} onChange={(e) => set("entrySession", e.target.value)} />
            </Field>
            <Field id="as-level" label="Current level" style={{ flex: "0 1 120px" }}>
              <select id="as-level" className="ctl" value={draft.level} onChange={(e) => set("level", e.target.value)}>
                <option value="">Any</option>{levels.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field id="as-prev" label="Previous level" style={{ flex: "0 1 120px" }}>
              <select id="as-prev" className="ctl" value={draft.previousLevel} onChange={(e) => set("previousLevel", e.target.value)}>
                <option value="">Any</option>{levels.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field id="as-status" label="Student status" style={{ flex: "0 1 170px" }}>
              <select id="as-status" className="ctl" value={draft.status} onChange={(e) => set("status", e.target.value)}>
                <option value="">Any</option><option value="STUDYING">Studying (active or on probation)</option>
                {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
              </select>
            </Field>
            <Field id="as-matric" label="Matriculation number" style={{ flex: "1 1 170px" }}>
              <input id="as-matric" className="ctl tnum" value={draft.matric} onChange={(e) => set("matric", e.target.value)} />
            </Field>
            <Field id="as-adm" label="Admission number" style={{ flex: "1 1 170px" }}>
              <input id="as-adm" className="ctl tnum" value={draft.admission} onChange={(e) => set("admission", e.target.value)} />
            </Field>
            <Field id="as-cohort" label="Existing cohort" style={{ flex: "1 1 200px" }}>
              <select id="as-cohort" className="ctl" value={draft.cohort} onChange={(e) => set("cohort", e.target.value)}>
                <option value="ANY">Any</option><option value="NONE">In no cohort</option>
                {options.map((o) => <option key={o.id} value={o.id}>{o.name} — {o.level} Level, {o.session}{o.status !== "ACTIVE" ? ` (${o.status.toLowerCase()})` : ""}</option>)}
              </select>
            </Field>
            <Field id="as-ses" label="Academic session" style={{ flex: "0 1 140px" }}>
              <select id="as-ses" className="ctl" value={draft.session} onChange={(e) => set("session", e.target.value)}>
                <option value="">Any</option>{page.sessionOptions.map((o) => <option key={o.session} value={o.session}>{o.session}</option>)}
              </select>
            </Field>
            <Field id="as-q" label="Name or number" style={{ flex: "2 1 220px" }}>
              <input id="as-q" className="ctl" value={draft.q} onChange={(e) => set("q", e.target.value)} />
            </Field>
            <Btn kind="primary" type="submit">Search</Btn>
            <Btn kind="ghost" onClick={() => { setDraft(DEFAULT_CANDIDATE_FILTER); apply(DEFAULT_CANDIDATE_FILTER); }}>Reset</Btn>
          </form>
        </PBody>
        <PBody>
          <div className="row row--between" style={{ gap: 8, flexWrap: "wrap" }}>
            <div className="row row--inline" style={{ gap: 8, flexWrap: "wrap" }}>
              <b>{chosen.size ? `${plural(chosen.size, "student")} selected` : "No student selected"}</b>
              <Btn kind="ghost" disabled={!rows.length} onClick={() => togglePage(!allOnPage)}>{allOnPage ? "Unselect this page" : "Select this page"}</Btn>
              <Btn kind="ghost" busy={busy === "all"} disabled={!total || loading} onClick={() => void everyMatch()}>Select all {n(Math.min(total, MAX_STUDENTS))} matching</Btn>
              <Btn kind="ghost" disabled={!chosen.size} onClick={() => { setChosen(new Map()); setNote(null); }}>Clear selection</Btn>
            </div>
          </div>
          {note ? <div className="sub2 mt-1">{note}</div> : null}
          {chosen.size > MAX_STUDENTS ? <div className="sub2 mt-1 ink-red">One act takes {n(MAX_STUDENTS)} students at most: clear some of the {n(chosen.size)} chosen.</div> : null}
          <div className="row row--inline mt-2" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
            <Field id="as-dest" label="Destination cohort" style={{ flex: "1 1 280px" }}>
              <select id="as-dest" className="ctl" value={destination?.id ?? ""} onChange={(e) => setDest(e.target.value)}>
                {!actives.some((o) => o.id === c.id) && c.status === "ACTIVE" ? <option value={c.id}>{c.name} — {c.level} Level, {c.session}</option> : null}
                {actives.map((o) => <option key={o.id} value={o.id}>{o.name}{o.id === c.id ? " (this cohort)" : ""} — {o.level} Level, {o.session}</option>)}
              </select>
            </Field>
            <label className="row row--inline row--tight" style={{ gap: 6, paddingBottom: 8 }}>
              <input type="checkbox" className="pchk" checked={transfer} onChange={(e) => setTransfer(e.target.checked)} /> Transfer students already in another cohort
            </label>
            <Btn kind="primary" busy={busy === "preview"} disabled={!chosen.size || chosen.size > MAX_STUDENTS || !destination || busy !== null} onClick={() => void look()}>
              Preview {plural(chosen.size, "student")}
            </Btn>
          </div>
          {problem ? <div className="mt-2"><ProblemNotice problem={problem} /></div> : null}
        </PBody>
        <div className="tablewrap" tabIndex={0}>
          <table className="tbl tbl--data">
            <thead>
              <tr>
                <th style={{ width: 32 }}><input type="checkbox" className="pchk" aria-label="Select every student on this page" checked={allOnPage} onChange={(e) => togglePage(e.target.checked)} /></th>
                <th>Student</th><th>Matriculation number</th><th>Admission number</th><th>Level</th><th>Status</th><th>Entry</th><th>Academic session</th><th>Existing cohort</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student_id} className={chosen.has(r.student_id) ? "is-on" : ""}>
                  <td><input type="checkbox" className="pchk" aria-label={`Select ${r.name}`} checked={chosen.has(r.student_id)} onChange={(e) => toggle(r.student_id, r.name, e.target.checked)} /></td>
                  <td><b>{r.name}</b><div className="sub2">{sexWords(r.sex)}</div></td>
                  <td className="tnum">{r.matric_no ?? "—"}</td>
                  <td className="tnum sub2">{r.admission_no ?? "—"}</td>
                  <td className="tnum">{r.level ?? "—"}{r.previous_level != null ? <div className="sub2">was {r.previous_level}</div> : null}</td>
                  <td className="sub2">{titleCase(r.status)}</td>
                  <td className="tnum sub2">{r.entry_session ?? "—"}<div>{r.admission_year ?? ""}</div></td>
                  <td><span className="tnum">{r.session ?? "—"}</span> {r.own_session ? <Pil kind="info">own</Pil> : <Pil kind="grey">University&rsquo;s</Pil>}</td>
                  <td>{r.batch_name ?? <span className="sub2">None</span>}</td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={9} className="sub2">{loading ? "Reading the students…" : "No MBBS student matches."}</td></tr> : null}
            </tbody>
          </table>
        </div>
        <PBody>
          <div className="row row--between">
            <span className="sub2">{plural(total, "student")} match{total === 1 ? "es" : ""}{total ? ` · ${n(offset + 1)} to ${n(Math.min(total, offset + PAGE))}` : ""}</span>
            <span className="row row--inline" style={{ gap: 6 }}>
              <Btn kind="ghost" disabled={offset <= 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Btn>
              <Btn kind="ghost" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Btn>
            </span>
          </div>
        </PBody>
      </Panel>
      {preview ? (
        <AssignConfirm dest={preview.dest} ids={preview.ids} transfer={transfer} preview={preview.data} onClose={() => setPreview(null)}
          onDone={() => { setChosen(new Map()); setNote(null); onChanged(); }} />
      ) : null}
    </>
  );
}

/* ── Session ── */

type SessionPick = "" | "FOLLOW" | "UNIVERSITY" | string;

export function SessionTab({ page, onChanged }: { page: CohortPage; onChanged: () => void }) {
  const c = page.cohort;
  const university = page.sessionOptions.find((o) => o.is_university)?.session ?? null;
  const writes = mayWrite(page.access) && c.status === "ACTIVE";
  const [pick, setPick] = useState<SessionPick>("");
  const [pv, setPv] = useState<MovePreview | null>(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<"preview" | "save" | "sync" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [syncWhy, setSyncWhy] = useState("");
  const [result, setResult] = useState<{ title: string; m: MoveCounts } | null>(null);
  const badge = sessionBadge(c);
  const follows = pick === "FOLLOW";
  const sessionParam = follows ? null : pick;
  const blocked = Number(pv?.counts.BLOCKED ?? 0);

  async function look() {
    setBusy("preview");
    setProblem(null);
    const q = new URLSearchParams({ follows: String(follows) });
    if (sessionParam) q.set("session", sessionParam);
    const r = await call<MovePreview>(`/college/cohorts/${encodeURIComponent(c.id)}/session/preview?${q.toString()}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    setPv(r.data);
  }
  async function save() {
    setBusy("save");
    setProblem(null);
    const r = await send<CohortPage & { done?: { session: string; own: boolean; members: MoveCounts } }>("POST", `/college/cohorts/${encodeURIComponent(c.id)}/session`,
      { session: sessionParam, follows, expectedUpdatedAt: c.updated_at, reason: reason.trim() }, `MBBS cohort ${c.code} session set to ${pv?.target ?? pick}: ${reason.trim()}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); setConfirm(false); return; }
    setConfirm(false);
    setPv(null);
    setPick("");
    setReason("");
    if (r.data.done) setResult({ title: `${c.name} now stands in ${r.data.done.session}`, m: r.data.done.members });
    notify(`${c.name} now stands in ${r.data.done?.session ?? pv?.target ?? ""}`);
    onChanged();
  }
  async function sync() {
    setBusy("sync");
    setProblem(null);
    const r = await send<CohortPage & { done?: { members: MoveCounts } }>("POST", `/college/cohorts/${encodeURIComponent(c.id)}/sync`, { reason: syncWhy.trim() },
      `MBBS cohort ${c.code} members brought to its session: ${syncWhy.trim()}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    setSyncWhy("");
    if (r.data.done) setResult({ title: `Members brought to ${c.session}`, m: r.data.done.members });
    onChanged();
  }

  return (
    <>
      <Panel title="The cohort's session">
        <PBody>
          <KvGrid pairs={[
            ["Academic session now", <span key="s"><b className="tnum">{c.session}</b> <Pil kind={badge.kind}>{badge.label}</Pil></span>],
            ["The MBBS session", page.mbbsSession ?? "—"],
            ["The University's session", university ?? "—"],
            ["Studying members", <span key="m">{n(c.studying)}{c.out_of_step ? <> · <b className="ink-red">{n(c.out_of_step)} out of step</b></> : null}</span>],
          ]} />
          <div className="sub2 mt-1">
            The cohort&rsquo;s session is each studying member&rsquo;s: setting it moves every one of them with it, or none — a member the rules keep out of the
            session stops the change until they are transferred or removed. A member whose College year is still open in another session stays there (held).
            {c.follows_mbbs_session ? " The cohort follows the MBBS session and moves when the College changes it." : ""}
          </div>
          {result ? (
            <Note kind="ok" title={result.title}>
              {n(result.m.moved)} moved, {n(result.m.already)} already in it, {n(result.m.held)} held where they are, {n(result.m.notStudying)} not studying
              {result.m.blocked ? `, ${n(result.m.blocked)} out of step (${blockedLine(result.m.blockedWhy)})` : ""}.
            </Note>
          ) : null}
          {problem ? <div className="mt-1"><ProblemNotice problem={problem} /></div> : null}
        </PBody>
      </Panel>

      {writes ? (
        <Panel title="Set the session">
          <PBody>
            <div className="row row--inline" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <Field id="se-pick" label="The cohort's session to be" style={{ flex: "1 1 320px" }}>
                <select id="se-pick" className="ctl" value={pick} onChange={(e) => { setPick(e.target.value); setPv(null); setProblem(null); }}>
                  <option value="">Choose…</option>
                  <option value="FOLLOW" disabled={c.follows_mbbs_session}>Follow the MBBS session ({page.mbbsSession ?? "—"}){c.follows_mbbs_session ? " — as now" : ""}</option>
                  <option value="UNIVERSITY" disabled={!c.own_session && !c.follows_mbbs_session}>The University&rsquo;s ({university ?? "—"}){!c.own_session && !c.follows_mbbs_session ? " — as now" : ""}</option>
                  {page.sessionOptions.filter((o) => !o.is_university).map((o) => (
                    <option key={o.session} value={o.session} disabled={!o.selectable}>{o.session}{!o.selectable ? ` — ${optionWhyWords(o.why)}` : ""}</option>
                  ))}
                </select>
              </Field>
              <Btn kind="ghost" busy={busy === "preview"} disabled={!pick || busy !== null} onClick={() => void look()}>Preview</Btn>
            </div>
          </PBody>
          {pv ? (
            <>
              <PBody>
                <div className="b600">To {pv.target}{pv.own ? "" : " (the University's)"}</div>
                <Tiles cls="grid--4" items={[
                  ["Move", n(pv.counts.MOVE), pv.counts.MOVE ? "var(--green-ink)" : null, "written to the new session"],
                  ["Already in it", n(pv.counts.ALREADY), null, "nothing changes"],
                  ["Held", n(pv.counts.HELD), pv.counts.HELD ? "var(--amber-ink)" : null, "a College year still open elsewhere"],
                  ["Cannot move", n(pv.counts.BLOCKED), blocked ? "var(--red-ink)" : null, `${n(pv.counts.NOT_STUDYING)} not studying are left as they are`],
                ]} />
                {blocked ? (
                  <Note kind="bad" title={`Nothing moves while ${plural(blocked, "member")} cannot stand in ${pv.target}`}>
                    Transfer or remove the members marked below, or choose another session.
                  </Note>
                ) : null}
              </PBody>
              <DTable noPrint pageSize={10} cols={["Student", "Level|mid", "Status", "Session now", "Outcome"]} rows={pv.rows.map((r, i) => {
                const o = SESSION_OUTCOME[r.outcome] ?? [r.outcome, "grey"];
                return [
                  <span key={`s${i}`}><b>{r.name}</b><div className="sub2 tnum">{r.matric_no ?? "—"}</div></span>,
                  <span key={`l${i}`} className="tnum">{r.level ?? "—"}</span>, <span key={`t${i}`} className="sub2">{titleCase(r.status)}</span>,
                  <span key={`n${i}`} className="tnum">{r.own_session ?? "—"}</span>,
                  <span key={`o${i}`}><Pil kind={o[1]}>{o[0]}</Pil>{r.why ? <div className="sub2">{whyWords(r.why)}</div> : null}</span>,
                ];
              })} texts={pv.rows.map((r) => `${r.name} ${r.matric_no ?? ""} ${r.outcome} ${r.why ?? ""}`)} />
              <PBody>
                <div className="row row--inline" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <Field id="se-why" label="Reason" required hint="Ten characters or more." style={{ flex: "2 1 360px" }}>
                    <input id="se-why" className="ctl" maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                  <Btn kind="primary" disabled={!reasonOk(reason) || blocked > 0 || busy !== null} onClick={() => setConfirm(true)}>Set the session</Btn>
                </div>
              </PBody>
            </>
          ) : null}
        </Panel>
      ) : null}

      {writes && c.out_of_step > 0 ? (
        <Panel title="Bring members to the cohort's session" right={`${plural(c.out_of_step, "member")} out of step`}>
          <PBody>
            <div className="sub2">Each studying member standing in another session than {c.session} is moved to it where the rules allow; the others stay and are listed in the history as held or out of step.</div>
            <div className="row row--inline mt-1" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <Field id="sy-why" label="Reason" required style={{ flex: "2 1 360px" }}>
                <input id="sy-why" className="ctl" maxLength={600} value={syncWhy} onChange={(e) => setSyncWhy(e.target.value)} />
              </Field>
              <Btn kind="secondary" busy={busy === "sync"} disabled={!reasonOk(syncWhy) || busy !== null} onClick={() => void sync()}>Bring them to {c.session}</Btn>
            </div>
          </PBody>
        </Panel>
      ) : null}
      {!writes && mayWrite(page.access) ? <Note kind="info" title="An inactive or archived cohort keeps its session">Make it active to set its session.</Note> : null}

      {confirm && pv ? (
        <Modal title={`Set ${c.name}'s session?`} onClose={() => { if (!busy) setConfirm(false); }}
          foot={<>
            <Btn kind="ghost" disabled={busy !== null} onClick={() => setConfirm(false)}>Cancel</Btn>
            <span className="grow" />
            <Btn kind="primary" busy={busy === "save"} disabled={busy !== null} onClick={() => void save()}>Set the session</Btn>
          </>}>
          <KvGrid cls="grid--3" pairs={[
            ["Previous academic session", c.session],
            ["New academic session", <b key="n">{pv.target}{follows ? " (following the MBBS session)" : pv.own ? "" : " (the University's)"}</b>],
            ["Members moved", n(pv.counts.MOVE)],
          ]} />
          <div className="sub2 mt-1">{n(pv.counts.HELD)} held where they are; {n(pv.counts.NOT_STUDYING)} not studying are left as they are. Their levels do not change. Reason: {reason.trim()}</div>
        </Modal>
      ) : null}
    </>
  );
}

/* ── Promote ── */

export function PromoteTab({ page, version, onChanged }: { page: CohortPage; version: number; onChanged: () => void }) {
  const c = page.cohort;
  const finalLevel = levelsOf(c).at(-1) ?? 600;
  const [data, setData] = useState<{ key: string; pv: PromotePreview; ticks: Set<string> } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const key = `${c.id}|${version}|${c.updated_at}`;

  useEffect(() => {
    let live = true;
    void call<PromotePreview>(`/college/cohorts/${encodeURIComponent(c.id)}/promote/preview`).then((r) => {
      if (!live) return;
      if (r.ok) { setData({ key, pv: r.data, ticks: initialTicks(r.data.rows) }); setProblem(null); }
      else setProblem(r.problem);
    });
    return () => { live = false; };
  }, [c.id, key]);

  const rows = useMemo(() => data?.pv.rows ?? [], [data]);
  const ticks = data?.ticks ?? new Set<string>();
  const sum = promoteSummary(rows, ticks);
  const setTicks = (f: (t: Set<string>) => Set<string>) => setData((d) => (d ? { ...d, ticks: f(new Set(d.ticks)) } : d));

  async function save() {
    setBusy(true);
    setProblem(null);
    const ticked = rows.filter((r) => r.tickable && ticks.has(r.student_id)).map((r) => r.student_id);
    const r = await send<CohortPage & { done?: Record<string, number> }>("POST", `/college/cohorts/${encodeURIComponent(c.id)}/promote`,
      { ticked, expectedUpdatedAt: c.updated_at, reason: reason.trim() }, `MBBS cohort ${c.code} promoted from ${c.level} Level: ${reason.trim()}`);
    setBusy(false);
    setConfirm(false);
    if (!r.ok) { setProblem(r.problem); return; }
    setDone(r.data.done ?? null);
    setReason("");
    notify(`${c.name} is now at ${c.level + 100} Level`);
    onChanged();
  }

  if (c.status !== "ACTIVE") return <Note kind="info" title="An inactive or archived cohort is not promoted">Make it active first.</Note>;
  return (
    <>
      {done ? (
        <Note kind="ok" title="The cohort is promoted">
          {n(done.promoted)} promoted; {n(done.held)} held at the level{done.heldByHold ? ` (${n(done.heldByHold)} by a department hold)` : ""}; {n(done.atTarget)} already at the
          next level; {n(done.outOfStep)} at another level; {n(done.notStudying)} not studying.
        </Note>
      ) : null}
      <Panel title={`Promote from ${c.level} to ${c.level + 100} Level`} right="The Board decides">
        <PBody>
          {c.level >= finalLevel ? (
            <Note kind="info" title="The cohort is in its final year">The Board&rsquo;s decisions graduate it; a cohort in its final year is not promoted.</Note>
          ) : (
            <div className="sub2">
              A member with the Board&rsquo;s confirmed PROMOTE is ticked; one with no confirmed decision yet may be ticked; one the Board holds (a repeat, a resit,
              withdrawal, an appeal, a carry-over or minimum years pending) is never promoted here. The cohort itself moves to {c.level + 100} Level; its session is not
              moved by a promotion.
            </div>
          )}
          {problem ? <div className="mt-1"><ProblemNotice problem={problem} /></div> : null}
        </PBody>
        {data ? (
          <>
            <PBody>
              <Tiles cls="grid--3" items={PROMOTE_ORDER.map((o) => [PROMOTE_OUTCOME[o][0], n(data.pv.counts[o]), null, o === "PROMOTE" ? "ticked" : o === "NO_DECISION" ? "you may tick" : o === "HELD" ? "never here" : "shown, not touched"] as [string, string, null, string])} />
              <div className="row row--inline mt-1" style={{ gap: 8, flexWrap: "wrap" }}>
                <Btn kind="ghost" disabled={!rows.some((r) => r.outcome === "NO_DECISION")} onClick={() => setTicks((t) => { rows.filter((r) => r.outcome === "NO_DECISION").forEach((r) => t.add(r.student_id)); return t; })}>Tick every one with no decision</Btn>
                <Btn kind="ghost" disabled={!rows.some((r) => r.outcome === "NO_DECISION" && ticks.has(r.student_id))} onClick={() => setTicks((t) => { rows.filter((r) => r.outcome === "NO_DECISION").forEach((r) => t.delete(r.student_id)); return t; })}>Untick those with no decision</Btn>
              </div>
            </PBody>
            <DTable noPrint pageSize={25} cols={["Promote|mid", "Student", "Level|mid", "Status", "The Board's decision", "Outcome"]} rows={rows.map((r) => {
              const o = PROMOTE_OUTCOME[r.outcome] ?? [r.outcome, "grey"];
              return [
                r.tickable
                  ? <input key="t" type="checkbox" className="pchk" aria-label={`Promote ${r.name}`} checked={ticks.has(r.student_id)}
                      onChange={(e) => setTicks((t) => { if (e.target.checked) t.add(r.student_id); else t.delete(r.student_id); return t; })} />
                  : <span key="t" className="sub2">—</span>,
                <span key="s"><b>{r.name}</b><div className="sub2 tnum">{r.matric_no ?? "—"}</div></span>,
                <span key="l" className="tnum">{r.level ?? "—"}</span>,
                <span key="st" className="sub2">{titleCase(r.status)}</span>,
                r.decision ? <span key="d">{titleCase(r.decision)}<div className="sub2">{titleCase(r.decision_state)}{r.decision_session ? ` · ${r.decision_session}` : ""}</div></span> : <span key="d" className="sub2">None</span>,
                <Pil key="o" kind={o[1]}>{o[0]}</Pil>,
              ];
            })} texts={rows.map((r) => `${r.name} ${r.matric_no ?? ""} ${r.outcome} ${r.decision ?? ""}`)} />
            {c.level < finalLevel ? (
              <PBody>
                <div className="row row--inline" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <Field id="pr-why" label="Reason" required hint="Ten characters or more." style={{ flex: "2 1 360px" }}>
                    <input id="pr-why" className="ctl" maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                  <Btn kind="primary" disabled={!reasonOk(reason) || busy} onClick={() => setConfirm(true)}>Promote the cohort</Btn>
                </div>
              </PBody>
            ) : null}
          </>
        ) : !problem ? <PBody><div className="sub2">Reading the Board&rsquo;s decisions…</div></PBody> : null}
      </Panel>
      {confirm ? (
        <Modal title={`Promote ${c.name}?`} onClose={() => { if (!busy) setConfirm(false); }}
          foot={<>
            <Btn kind="ghost" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Btn>
            <span className="grow" />
            <Btn kind="primary" busy={busy} disabled={busy} onClick={() => void save()}>Promote {plural(sum.up, "student")}</Btn>
          </>}>
          <KvGrid cls="grid--3" pairs={[
            ["The cohort", `${c.level} → ${c.level + 100} Level`],
            ["Move up with it", <b key="u">{n(sum.up)}</b>],
            ["Stay at " + c.level + " Level", n(sum.stay)],
          ]} />
          <div className="sub2 mt-1">{n(sum.untouched)} others (already at the next level, at another level, not studying) are not touched. Each student&rsquo;s change is recorded. Reason: {reason.trim()}</div>
        </Modal>
      ) : null}
    </>
  );
}

/* ── Calendar ── */

export function CalendarTab({ page, onChanged }: { page: CohortPage; onChanged: () => void }) {
  const c = page.cohort;
  const writes = mayWrite(page.access);
  const [edits, setEdits] = useState<Record<string, CalendarDates>>({});
  const [whys, setWhys] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ key: string; p: Problem } | null>(null);
  const keyOf = (r: CalendarRow) => `${r.session}|${r.ordinal}`;

  async function save(r: CalendarRow) {
    const k = keyOf(r);
    const edit = edits[k] ?? calendarDates(r);
    setBusy(k);
    setProblem(null);
    const res = await send<CohortPage>("PUT", `/college/cohorts/${encodeURIComponent(c.id)}/calendar`, calendarBody(r.session, r.ordinal, edit, whys[k] ?? ""),
      `MBBS cohort ${c.code} calendar, ${semesterWords(r.ordinal).toLowerCase()} of ${r.session}: ${(whys[k] ?? "").trim()}`);
    setBusy(null);
    if (!res.ok) { setProblem({ key: k, p: res.problem }); return; }
    setEdits((e) => { const x = { ...e }; delete x[k]; return x; });
    setWhys((w) => { const x = { ...w }; delete x[k]; return x; });
    notify(calendarCleared(edit) ? `${semesterWords(r.ordinal)} of ${r.session} reads the College Calendar again` : `${semesterWords(r.ordinal)} of ${r.session} is saved`);
    onChanged();
  }

  return (
    <>
      <Note kind="info" title="The cohort's calendar">
        Each semester may have dates of the cohort&rsquo;s own: the semester itself, its course-registration period, its examinations and its result processing.
        The cohort&rsquo;s registration period opens and closes course registration for its students; it never opens what the University&rsquo;s or the College&rsquo;s
        semester closes. A semester with no dates of its own reads the College Calendar; clearing every date of a semester returns it to the College Calendar.
      </Note>
      {page.calendar.map((r) => {
        const k = keyOf(r);
        const edit = edits[k] ?? calendarDates(r);
        const own = !!r.set_at;
        const dirty = calendarChanged(r, edit);
        const span = (a: string | null, b: string | null) => (a || b ? `${day(a)} to ${day(b)}` : "not dated");
        return (
          <Panel key={k} title={`${semesterWords(r.ordinal)} · ${r.session}`} right={own ? `Its own dates, set ${day(r.set_at)}${r.set_office ? ` (${officeLabel(r.set_office)})` : ""}` : "Reads the College Calendar"}>
            <PBody>
              <div className="grid grid--4">
                {CALENDAR_FIELDS.map(([f, , label]) => (
                  <Field key={f} id={`cal-${k}-${f}`} label={label}>
                    {writes
                      ? <input id={`cal-${k}-${f}`} className="ctl" type="date" value={edit[f]} onChange={(e) => setEdits((x) => ({ ...x, [k]: { ...edit, [f]: e.target.value } }))} />
                      : <span className="tnum">{edit[f] ? day(edit[f]) : "—"}</span>}
                  </Field>
                ))}
              </div>
              <div className="sub2 mt-1">
                College Calendar: {span(r.college_starts_on, r.college_ends_on)}. The University&rsquo;s semester{r.university_state ? ` (${titleCase(r.university_state)})` : ""}:
                registration {span(r.university_registration_opens, r.university_registration_closes)}, examinations {span(r.university_exams_from, r.university_exams_to)},
                results due {day(r.university_results_due)}.
              </div>
              {own && r.reason ? <div className="sub2">Why its own dates: {r.reason}</div> : null}
              {writes ? (
                <div className="row row--inline mt-1" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <Field id={`cal-why-${k}`} label="Reason" style={{ flex: "2 1 320px" }}>
                    <input id={`cal-why-${k}`} className="ctl" maxLength={600} value={whys[k] ?? ""} onChange={(e) => setWhys((w) => ({ ...w, [k]: e.target.value }))} />
                  </Field>
                  {own ? <Btn kind="ghost" disabled={busy !== null} onClick={() => setEdits((x) => ({ ...x, [k]: calendarDates({}) }))}>Clear every date</Btn> : null}
                  <Btn kind="primary" busy={busy === k} disabled={!dirty || !reasonOk(whys[k] ?? "") || busy !== null} onClick={() => void save(r)}>
                    {calendarCleared(edit) && own ? "Back to the College Calendar" : "Save"}
                  </Btn>
                </div>
              ) : null}
              {problem?.key === k ? <div className="mt-1"><ProblemNotice problem={problem.p} /></div> : null}
            </PBody>
          </Panel>
        );
      })}
      {!page.calendar.length ? <div className="sub2">No semester is on the calendar for the cohort&rsquo;s session yet.</div> : null}
    </>
  );
}

/* ── History ── */

export function HistoryTab({ page, version }: { page: CohortPage; version: number }) {
  const c = page.cohort;
  const key = `${c.id}|${version}|${c.updated_at}`;
  const [data, setData] = useState<{ key: string; h: History } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  useEffect(() => {
    let live = true;
    void call<History>(`/college/cohorts/${encodeURIComponent(c.id)}/history`).then((r) => {
      if (!live) return;
      if (r.ok) { setData({ key, h: r.data }); setProblem(null); } else setProblem(r.problem);
    });
    return () => { live = false; };
  }, [c.id, key]);
  if (problem) return <ProblemNotice problem={problem} />;
  if (!data) return <div className="sub2">Reading the history…</div>;
  const { acts, members } = data.h;
  const by = (name: string | null, office: string | null) => <>{name ?? "—"}<div className="sub2">{office ? officeLabel(office) : ""}</div></>;
  return (
    <>
      <Panel title="Every act on the cohort" right={`${plural(acts.length, "act")}, newest first`}>
        {acts.length ? (
          <DTable cols={["When|mid", "What", "Change", "Counts", "Reason", "By"]} rows={acts.map((a, i) => [
            <span key={`w${i}`} className="tnum sub2">{day(a.at)}</span>,
            actWords(a.kind),
            <span key={`c${i}`} className="sub2">{changeLine(a.before, a.after) || "—"}</span>,
            <span key={`n${i}`} className="sub2">{describeJson(a.counts) || "—"}</span>,
            <span key={`r${i}`} className="sub2">{a.reason ?? "—"}</span>,
            <span key={`b${i}`}>{by(a.by_name, a.office)}</span>,
          ])} texts={acts.map((a) => `${a.kind} ${a.reason ?? ""} ${a.by_name ?? ""}`)} />
        ) : <PBody><div className="sub2">No act yet.</div></PBody>}
      </Panel>
      <Panel title="Every member change" right={`${plural(members.length, "change")}, newest first`}>
        {members.length ? (
          <DTable cols={["When|mid", "Student", "What", "From", "To", "Level", "Session", "Why", "By"]} rows={members.map((m, i) => [
            <span key={`w${i}`} className="tnum sub2">{day(m.at)}</span>,
            <span key={`s${i}`}><b>{m.name}</b><div className="sub2 tnum">{m.matric_no ?? "—"}</div></span>,
            memberEventWords(m.kind, c.id, m.from_batch, m.to_batch),
            m.from_name ?? <span key={`f${i}`} className="sub2">—</span>,
            m.to_name ?? <span key={`t${i}`} className="sub2">—</span>,
            <span key={`l${i}`} className="tnum">{m.level_from ?? "—"}{m.level_to != null && m.level_to !== m.level_from ? ` → ${m.level_to}` : ""}</span>,
            <span key={`e${i}`} className="tnum">{m.session_from ?? "—"}{m.session_to && m.session_to !== m.session_from ? ` → ${m.session_to}` : ""}</span>,
            <span key={`r${i}`} className="sub2">{m.reason ?? "—"}{m.detail ? <div>{m.detail}</div> : null}</span>,
            <span key={`b${i}`}>{by(m.by_name, m.office)}</span>,
          ])} texts={members.map((m) => `${m.name} ${m.matric_no ?? ""} ${m.kind} ${m.from_name ?? ""} ${m.to_name ?? ""} ${m.reason ?? ""}`)} />
        ) : <PBody><div className="sub2">No member change yet.</div></PBody>}
      </Panel>
    </>
  );
}

