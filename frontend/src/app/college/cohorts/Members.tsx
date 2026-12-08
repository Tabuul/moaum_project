"use client";
/** V810: a cohort's dashboard and its member list (or every cohort's) — every figure a door to the members it counts (GET members?show=),
 *  the charts by level, session and sex narrowing the list, the list itself with Excel and PDF of every member of the filter, and,
 *  on one cohort's list, students chosen and transferred to another cohort or removed from it, each with a reason. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Problem } from "@/lib/api";
import { Btn, Note, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { Donut, HBars, VZ, type DonutItem } from "@/components/proto/vz";
import { brandedPrint, brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { day } from "@/lib/format";
import {
  MEMBER_FIGURES, MEMBER_SHEET_HEADERS, feesWords, figureLabel, mayMove, memberFilterMeta, memberQuery, memberSheet, plural, reasonOk, sexWords, titleCase,
  type Access, type AssignDone, type AssignPreview, type CohortOption, type CohortRow, type Dashboard, type MemberFigure, type MemberFilter, type MemberRow,
} from "@/lib/mbbs-cohorts";
import { AssignConfirm, type Destination } from "./AssignConfirm";
import { assignPreview, call, send } from "./call";

const n = (x: number | undefined | null) => Number(x ?? 0).toLocaleString("en-GB");

/** every figure of a dashboard, each a door to the members it counts */
export function DashboardTiles({ d, href }: { d: Dashboard; href: (show: MemberFigure) => string }) {
  const f = d.fees;
  return (
    <>
      <Tiles items={[
        ["Members", n(d.total), null, "every member, studying or not", href("all")],
        ["Studying", n(d.studying), d.studying ? "var(--green-ink)" : null, "active or on probation", href("studying")],
        ["Not studying", n(d.inactive), null, "deferred, suspended, withdrawn…", href("inactive")],
        ["Graduated", n(d.graduated), null, "kept in the cohort", href("graduated")],
      ]} />
      <Tiles items={[
        ["Out of step", n(d.outOfStep), d.outOfStep ? "var(--amber-ink)" : null, "studying in another session than the cohort's", href("outOfStep")],
        ["Registered", n(d.registered), null, "courses or the College year, in their session", href("registered")],
        ["Not registered", n(d.notRegistered), d.notRegistered ? "var(--red-ink)" : null, "studying, nothing registered", href("notRegistered")],
        ["Results awaited", n(d.resultsAwaited), d.resultsAwaited ? "var(--amber-ink)" : null, "course results not yet published", href("resultsAwaited")],
      ]} />
      <Tiles items={[
        ["Professional result awaited", n(d.professionalAwaited), d.professionalAwaited ? "var(--amber-ink)" : null, "a College year ended, a paper without a result", href("professionalAwaited")],
        ["School fees paid", n(f.paid), f.paid ? "var(--green-ink)" : null, "the session cleared", href("paid")],
        ["Part paid", n(f.partPaid), null, "something paid, a balance owed", href("partPaid")],
        ["Not paid", n(f.notPaid), f.notPaid ? "var(--red-ink)" : null, "nothing paid on a fee that is set", href("notPaid")],
      ]} />
      <Tiles cls="grid--3" items={[
        ["Pending at the gateway", n(f.pending), null, "a payment begun, not yet confirmed — never counted as unpaid", href("pending")],
        ["No charge", n(f.noCharge), null, "nothing due for the session", href("noCharge")],
        ["Fee not stated", n(f.notStated), f.notStated ? "var(--amber-ink)" : null, "no school fee set for them: nobody can be said to owe", href("notStated")],
      ]} />
    </>
  );
}

const PALETTE = [VZ.s1, VZ.s2, VZ.s3, VZ.s4, VZ.s5, VZ.axis];

/** the dashboard's charts; a pick narrows the member list (level, session, sex) or opens a cohort */
export function DashboardCharts({ d, onLevel, onSession, onSex, cohortHref }: {
  d: Dashboard; onLevel: (level: number) => void; onSession: (session: string) => void; onSex: (sex: string) => void; cohortHref?: (id: string) => string;
}) {
  const sexes: DonutItem[] = d.bySex.map((s, i) => ({ l: sexWords(s.sex), v: Number(s.n), c: PALETTE[i % PALETTE.length] }));
  return (
    <div className="grid grid--3" style={{ alignItems: "start" }}>
      <Panel title="By level" right="Pick a bar for its members">
        <PBody>{d.byLevel.length ? <HBars items={d.byLevel.map((x) => ({ l: `${x.level} Level`, v: Number(x.n) }))} colour={VZ.s1} onPick={(_, i) => onLevel(d.byLevel[i].level)} /> : <div className="sub2">No member yet.</div>}</PBody>
      </Panel>
      <Panel title="By academic session" right="Studying members, in their own session">
        <PBody>{d.bySession.length ? <HBars items={d.bySession.map((x) => ({ l: x.session ?? "—", v: Number(x.n) }))} colour={VZ.s3} onPick={(_, i) => onSession(d.bySession[i].session)} /> : <div className="sub2">No studying member.</div>}</PBody>
      </Panel>
      <Panel title="By sex">
        <PBody>{sexes.length ? <Donut items={sexes} capLabel="Members" capValue={n(d.total)} onPick={(_, i) => onSex(d.bySex[i].sex ?? "U")} /> : <div className="sub2">No member yet.</div>}</PBody>
      </Panel>
      {cohortHref && d.byCohort.length ? (
        <Panel title="By cohort" right="Each cohort's level beside its name">
          <PBody>
            {d.byCohort.map((c) => (
              <div key={c.id} className="row row--between" style={{ padding: "3px 0" }}>
                <Link className="lnk" href={cohortHref(c.id)}>{c.name}</Link>
                <span className="sub2 tnum">{c.level} Level · <b>{n(c.n)}</b></span>
              </div>
            ))}
          </PBody>
        </Panel>
      ) : null}
    </div>
  );
}

const PAGE = 50;

/** the member list of a cohort (id) or of every cohort not archived ("all"), narrowed by a figure and the filters beside it */
export function MembersPanel({ id, cohort, access, filter, onFilter, levels, sessions, statuses, version, onChanged }: {
  id: string; cohort: CohortRow | null; access: Access; filter: MemberFilter; onFilter: (patch: Partial<MemberFilter>) => void;
  levels: number[]; sessions: string[]; statuses: string[]; version: number; onChanged: () => void;
}) {
  const qs = memberQuery(filter);
  const key = `${id}|${qs}|${version}`;
  const [data, setData] = useState<{ key: string; rows: MemberRow[] } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pg, setPg] = useState({ key: "", n: 0 });
  const [q, setQ] = useState(filter.q);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [ask, setAsk] = useState<"remove" | "transfer" | null>(null);
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);

  useEffect(() => {
    let live = true;
    void call<{ rows: MemberRow[]; count: number }>(`/college/cohorts/${encodeURIComponent(id)}/members${qs ? `?${qs}` : ""}`).then((r) => {
      if (!live) return;
      if (r.ok) { setData({ key, rows: r.data.rows }); setProblem(null); }
      else { setProblem(r.problem); setData({ key, rows: [] }); }
    });
    return () => { live = false; };
  }, [id, qs, key]);

  const loading = data?.key !== key;
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const page = pg.key === key ? pg.n : 0;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const one = id !== "all" && !!cohort;
  const acts = one && mayMove(access);
  const picked = rows.filter((r) => chosen.has(r.student_id));
  const allOnPage = shown.length > 0 && shown.every((r) => chosen.has(r.student_id));
  const all = id === "all";

  function toggle(sid: string, on: boolean) {
    setChosen((m) => { const x = new Set(m); if (on) x.add(sid); else x.delete(sid); return x; });
  }
  function togglePage(on: boolean) {
    setChosen((m) => { const x = new Set(m); for (const r of shown) { if (on) x.add(r.student_id); else x.delete(r.student_id); } return x; });
  }

  const title = all ? "Every cohort" : cohort ? `${cohort.name} (${cohort.code})` : "The cohort";
  const meta = (): [string, string][] => [["Cohort", title], ...memberFilterMeta(filter), ["Members listed", n(rows.length)]];
  async function excel() {
    setBusy("xlsx");
    try {
      const serial = docSerial("MBC");
      downloadBlob(await brandedXlsx("MBBS cohort members", MEMBER_SHEET_HEADERS, memberSheet(rows), { sheetName: "Members", sub: title, serial, meta: meta() }),
        `mbbs-cohort-members-${(cohort?.code ?? "all").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${filter.show}.xlsx`);
    } finally {
      setBusy(null);
    }
  }
  function pdf() {
    brandedPrint("MBBS cohort members", `${title} · ${figureLabel(filter.show)}`, MEMBER_SHEET_HEADERS, memberSheet(rows), docSerial("MBC"),
      { meta: meta(), orientation: "landscape" });
  }

  return (
    <Panel title={all ? "Members of every cohort" : "Members"} right={
      <span className="row row--inline row--tight" style={{ gap: 8 }}>
        <span className="sub2">{loading ? "Reading…" : `${plural(rows.length, "member")} · ${figureLabel(filter.show)}`}</span>
        <Btn kind="ghost" busy={busy === "xlsx"} busyLabel="Preparing Excel…" disabled={loading || !rows.length} onClick={() => void excel()}>Excel</Btn>
        <Btn kind="ghost" disabled={loading || !rows.length} onClick={pdf}>PDF</Btn>
      </span>}>
      <PBody>
        <form className="row row--end" style={{ gap: 8, flexWrap: "wrap" }} onSubmit={(e) => { e.preventDefault(); onFilter({ q: q.trim() }); }}>
          <Field id={`mf-show-${id}`} label="Figure" style={{ flex: "1 1 230px" }}>
            <select id={`mf-show-${id}`} className="ctl" value={filter.show} onChange={(e) => onFilter({ show: e.target.value as MemberFigure })}>
              {MEMBER_FIGURES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </Field>
          <Field id={`mf-level-${id}`} label="Level" style={{ flex: "0 1 120px" }}>
            <select id={`mf-level-${id}`} className="ctl" value={filter.level} onChange={(e) => onFilter({ level: e.target.value })}>
              <option value="">Any</option>
              {levels.map((l) => <option key={l} value={String(l)}>{l}</option>)}
            </select>
          </Field>
          <Field id={`mf-session-${id}`} label="Academic session" style={{ flex: "0 1 150px" }}>
            <select id={`mf-session-${id}`} className="ctl" value={filter.session} onChange={(e) => onFilter({ session: e.target.value })}>
              <option value="">Any</option>
              {[...new Set([...sessions, ...(filter.session ? [filter.session] : [])])].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field id={`mf-sex-${id}`} label="Sex" style={{ flex: "0 1 130px" }}>
            <select id={`mf-sex-${id}`} className="ctl" value={filter.sex} onChange={(e) => onFilter({ sex: e.target.value })}>
              <option value="">Any</option><option value="M">Male</option><option value="F">Female</option><option value="U">Not stated</option>
            </select>
          </Field>
          <Field id={`mf-status-${id}`} label="Student status" style={{ flex: "0 1 150px" }}>
            <select id={`mf-status-${id}`} className="ctl" value={filter.status} onChange={(e) => onFilter({ status: e.target.value })}>
              <option value="">Any</option>
              {[...new Set([...statuses, ...(filter.status ? [filter.status] : [])])].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
            </select>
          </Field>
          <Field id={`mf-q-${id}`} label="Name, matriculation or admission number" style={{ flex: "2 1 240px" }}>
            <input id={`mf-q-${id}`} className="ctl" value={q} onChange={(e) => setQ(e.target.value)} />
          </Field>
          <Btn kind="ghost" type="submit">Search</Btn>
          {qs ? <Btn kind="ghost" onClick={() => { setQ(""); onFilter({ show: "all", level: "", session: "", sex: "", status: "", q: "" }); }}>Clear</Btn> : null}
        </form>
        {acts ? (
          <div className="row row--between mt-2" style={{ gap: 8, flexWrap: "wrap" }}>
            <b>{chosen.size ? `${plural(chosen.size, "member")} selected` : "No member selected"}</b>
            <span className="row row--inline" style={{ gap: 8 }}>
              <Btn kind="ghost" disabled={!chosen.size} onClick={() => setChosen(new Set())}>Clear selection</Btn>
              <Btn kind="secondary" disabled={!picked.length} onClick={() => setAsk("transfer")}>Transfer to another cohort</Btn>
              <Btn kind="urgent" disabled={!picked.length} onClick={() => setAsk("remove")}>Remove from the cohort</Btn>
            </span>
          </div>
        ) : null}
        {problem ? <div className="mt-2"><ProblemNotice problem={problem} /></div> : null}
      </PBody>
      <div className="tablewrap" tabIndex={0}>
        <table className="tbl tbl--data">
          <thead>
            <tr>
              {acts ? <th style={{ width: 32 }}><input type="checkbox" className="pchk" aria-label="Select every member on this page" checked={allOnPage} onChange={(e) => togglePage(e.target.checked)} /></th> : null}
              <th>Student</th>{all ? <th>Cohort</th> : null}<th>Level</th><th>Status</th><th>Academic session</th><th>Registered</th><th>Results awaited</th><th>School fees</th><th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.batch_id}-${r.student_id}`} className={chosen.has(r.student_id) ? "is-on" : ""}>
                {acts ? <td><input type="checkbox" className="pchk" aria-label={`Select ${r.name}`} checked={chosen.has(r.student_id)} onChange={(e) => toggle(r.student_id, e.target.checked)} /></td> : null}
                <td><b>{r.name}</b><div className="sub2 tnum">{r.matric_no ?? r.admission_no ?? "—"}{r.sex ? ` · ${sexWords(r.sex)}` : ""}</div></td>
                {all ? <td><Link className="lnk" href={`/college/cohorts/${r.batch_id}`}>{r.batch_name}</Link><div className="sub2">{r.batch_level} Level</div></td> : null}
                <td className="tnum">{r.level ?? "—"}</td>
                <td className="sub2">{titleCase(r.status)}</td>
                <td><span className="tnum">{r.session ?? "—"}</span> {r.own_session ? <Pil kind="info">own</Pil> : <Pil kind="grey">University&rsquo;s</Pil>}
                  {!r.in_step ? <> <Pil kind="warn" title="Studying in another session than the cohort's">out of step</Pil></> : null}</td>
                <td>{r.studying ? (r.registered ? <Pil kind="ok">Yes</Pil> : <Pil kind="bad">No</Pil>) : <span className="sub2">—</span>}</td>
                <td className="tnum">{r.results_awaited ?? "—"}{r.professional_awaited ? <div><Pil kind="warn">Professional</Pil></div> : null}</td>
                <td className="sub2">{r.studying ? feesWords(r.fees, r.fees_pending) : "—"}</td>
                <td className="sub2 tnum">{day(r.joined_at)}</td>
              </tr>
            ))}
            {!shown.length ? <tr><td colSpan={acts ? 10 : all ? 9 : 8} className="sub2">{loading ? "Reading the members…" : "No member matches."}</td></tr> : null}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <PBody>
          <div className="row row--between">
            <span className="sub2">{plural(rows.length, "member")} · page {page + 1} of {pages}</span>
            <span className="row row--inline" style={{ gap: 6 }}>
              <Btn kind="ghost" disabled={page <= 0} onClick={() => setPg({ key, n: page - 1 })}>Previous</Btn>
              <Btn kind="ghost" disabled={page >= pages - 1} onClick={() => setPg({ key, n: page + 1 })}>Next</Btn>
            </span>
          </div>
        </PBody>
      ) : null}
      {ask === "remove" && cohort ? (
        <RemoveConfirm cohort={cohort} rows={picked} onClose={() => setAsk(null)} onDone={() => { setAsk(null); setChosen(new Set()); onChanged(); }} />
      ) : null}
      {ask === "transfer" && cohort ? (
        <TransferFlow from={cohort} rows={picked} onClose={() => setAsk(null)} onDone={() => { setChosen(new Set()); onChanged(); }} />
      ) : null}
    </Panel>
  );
}

/** students taken out of the cohort: the membership ends; their session stays as it is */
function RemoveConfirm({ cohort, rows, onClose, onDone }: { cohort: CohortRow; rows: MemberRow[]; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function act() {
    setBusy(true);
    setProblem(null);
    const r = await send<{ act: string; asked: number; removed: number }>("POST", `/college/cohorts/${encodeURIComponent(cohort.id)}/remove`,
      { ids: rows.map((x) => x.student_id), reason: reason.trim() }, `Remove ${rows.length} student(s) from the MBBS cohort ${cohort.name}: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
    notify(`${plural(r.data.removed, "student")} removed from ${cohort.name}${r.data.removed < r.data.asked ? ` (${n(r.data.asked - r.data.removed)} not removed)` : ""}`);
    onDone();
  }
  return (
    <Modal title={`Remove ${plural(rows.length, "student")} from ${cohort.name}?`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="urgent" busy={busy} disabled={!reasonOk(reason) || busy} onClick={() => void act()}>Remove {plural(rows.length, "student")}</Btn>
      </>}>
      <div className="sub2">{rows.slice(0, 8).map((r) => r.name).join("; ")}{rows.length > 8 ? `; and ${n(rows.length - 8)} more` : ""}.</div>
      <Note kind="info" title="What removing does">
        The students leave the cohort; their academic session stays as it is (theirs and the offices&rsquo; to change again). Their admission year, entry session,
        matriculation number, registrations, results and payments are not touched. The removal is kept in the cohort&rsquo;s history.
      </Note>
      <Field id="rm-why" label="Reason" required hint="Ten characters or more.">
        <textarea id="rm-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** students transferred to another cohort: the destination chosen, then the server's preview, the reason and the summary */
function TransferFlow({ from, rows, onClose, onDone }: { from: CohortRow; rows: MemberRow[]; onClose: () => void; onDone: (d: AssignDone) => void }) {
  const [options, setOptions] = useState<CohortOption[] | null>(null);
  const [dest, setDest] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [preview, setPreview] = useState<{ dest: Destination; data: AssignPreview } | null>(null);
  const ids = useMemo(() => rows.map((r) => r.student_id), [rows]);

  useEffect(() => {
    let live = true;
    void call<CohortOption[]>("/college/cohorts/options").then((r) => {
      if (!live) return;
      if (r.ok) setOptions(r.data.filter((o) => o.id !== from.id && o.status === "ACTIVE"));
      else { setProblem(r.problem); setOptions([]); }
    });
    return () => { live = false; };
  }, [from.id]);

  async function look() {
    const o = options?.find((x) => x.id === dest);
    if (!o) return;
    setBusy(true);
    setProblem(null);
    const r = await assignPreview(o.id, ids, true);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    setPreview({ dest: { id: o.id, name: o.name, code: o.code, level: o.level, session: o.session }, data: r.data });
  }

  if (preview) {
    return <AssignConfirm dest={preview.dest} ids={ids} transfer preview={preview.data} onClose={onClose} onDone={onDone} />;
  }
  return (
    <Modal title={`Transfer ${plural(rows.length, "student")} from ${from.name}`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={!dest || busy} onClick={() => void look()}>Preview the transfer</Btn>
      </>}>
      <Field id="tr-dest" label="To the cohort" required hint="An active cohort; each one's level and session are beside its name.">
        <select id="tr-dest" className="ctl" value={dest} onChange={(e) => setDest(e.target.value)} disabled={!options}>
          <option value="">{options ? (options.length ? "Choose…" : "No other active cohort") : "Reading the cohorts…"}</option>
          {(options ?? []).map((o) => <option key={o.id} value={o.id}>{o.name} ({o.code}) — {o.level} Level, {o.session}</option>)}
        </select>
      </Field>
      <div className="sub2 mt-1">The preview shows who would move, who cannot and why, and how each student&rsquo;s session would stand, before anything is done.</div>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}
