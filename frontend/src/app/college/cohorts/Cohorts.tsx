"use client";
/** V810 · MBBS cohorts, for the College, the Academic Office and the Registry — the owner's master prompt of 8 December 2026 ("for MBBS
 *  only; don't touch the main University session settings"). The MBBS session the College runs beside the University's (changed only
 *  with a preview, a reason and a confirmation; its next session planned; its allowance behind; every change kept), the cohorts — each
 *  one's level and session side by side, so two cohorts at one level in two sessions are seen as they are — a new cohort, and every
 *  cohort's dashboard, each figure a door to the members it counts. */
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Problem } from "@/lib/api";
import { useQueryNav } from "@/lib/query-nav";
import { Btn, KvGrid, Note, PageHead, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { officeLabel } from "@/lib/offices";
import {
  STATUS_WORDS, admissionYearOf, blockedLine, isSessionName, mayMove, maySetMbbsSession, mayWrite, mbbsEventWords, memberFilterFrom, nextSession,
  optionWhyWords, plural, projectedGraduation, reasonOk, sessionBadge, storedSession,
  type CohortPage, type CohortsView, type Dashboard, type MbbsSession, type MbbsSessionEvent, type MbbsSessionPreview, type MemberFigure, type MemberFilter,
} from "@/lib/mbbs-cohorts";
import { DashboardCharts, DashboardTiles, MembersPanel } from "./Members";
import { call, send } from "./call";

const n = (x: number | undefined | null) => Number(x ?? 0).toLocaleString("en-GB");
const uni = (s: string | null | undefined) => (s == null ? "The University's" : s);

export function Cohorts({ view, status, dashboard, dashboardProblem, actingOffice }: {
  view: CohortsView; status: string; dashboard: Dashboard | null; dashboardProblem: Problem | null; actingOffice: string | null;
}) {
  const nav = useQueryNav();
  const params = useSearchParams();
  const pathname = usePathname();
  const [making, setMaking] = useState(false);
  const filter = memberFilterFrom((k) => params.get(k));
  const listing = params.has("show");

  /** the member filter lives in the address: a figure's link and a chart's pick land on the same list */
  function setFilter(patch: Partial<MemberFilter>, push = false) {
    const p = new URLSearchParams(params.toString());
    const next = { ...filter, ...patch };
    p.set("show", next.show);
    for (const k of ["level", "session", "sex", "status", "q"] as const) { if (next[k]) p.set(k, next[k]); else p.delete(k); }
    const url = `${pathname}?${p.toString()}`;
    if (push) window.history.pushState(null, "", url); else window.history.replaceState(null, "", url);
    if (push) setTimeout(() => document.getElementById("members")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }
  const figureHref = (show: MemberFigure) => {
    const p = new URLSearchParams();
    if (status) p.set("cohortStatus", status);
    p.set("show", show);
    return `/college/cohorts?${p.toString()}#members`;
  };

  return (
    <>
      <PageHead description={<>The College&rsquo;s MBBS session beside the University&rsquo;s, and the MBBS cohorts: each one&rsquo;s level and session, its members,
        calendar and promotion. Only MBBS is kept here; the University&rsquo;s own session settings are never changed from this page.</>} />

      <MbbsSessionPanel view={view} actingOffice={actingOffice} />

      <Panel title="Cohorts" right={
        <span className="row row--inline row--tight" style={{ gap: 8 }}>
          <label className="sub2" htmlFor="ch-status">Status</label>
          <select id="ch-status" className="ctl" value={status} onChange={(e) => nav(`/college/cohorts${e.target.value ? `?cohortStatus=${e.target.value}` : ""}`)}>
            <option value="">Every status</option>
            <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="ARCHIVED">Archived</option>
          </select>
          {mayWrite(view.access) ? <Btn kind="primary" onClick={() => setMaking(true)}>New cohort</Btn> : null}
        </span>}>
        {view.actingLevel != null ? <PBody><div className="sub2">You coordinate {view.actingLevel} Level: the cohorts at that level are shown.</div></PBody> : null}
        {view.cohorts.length ? (
          <DTable cols={["Code", "Name", "Level|mid", "Session", "Admission year|mid", "Entry session|mid", "Members|num", "Studying|num", "Out of step|num", "Status"]}
            rows={view.cohorts.map((c) => {
              const b = sessionBadge(c);
              const s = STATUS_WORDS[c.status] ?? [c.status, "grey"];
              return [
                <Link key="c" className="lnk tnum b600" href={`/college/cohorts/${c.id}`}>{c.code}</Link>,
                <Link key="n" className="lnk" href={`/college/cohorts/${c.id}`}>{c.name}</Link>,
                <span key="l" className="tnum">{c.level}</span>,
                <span key="s"><span className="tnum">{c.session}</span> <Pil kind={b.kind}>{b.label}</Pil></span>,
                <span key="a" className="tnum">{c.admission_year}</span>,
                <span key="e" className="tnum">{c.entry_session}</span>,
                <span key="m" className="tnum">{n(c.members)}</span>,
                <span key="t" className="tnum">{n(c.studying)}</span>,
                <span key="o" className={`tnum${c.out_of_step ? " ink-red" : ""}`}>{n(c.out_of_step)}</span>,
                <Pil key="st" kind={s[1]}>{s[0]}</Pil>,
              ];
            })} texts={view.cohorts.map((c) => `${c.code} ${c.name} ${c.level} ${c.session} ${c.admission_year} ${c.entry_session} ${c.status}`)} />
        ) : <PBody><div className="sub2">No cohort{status ? ` is ${status.toLowerCase()}` : " yet"}.{mayWrite(view.access) && !status ? " Make the first with New cohort." : ""}</div></PBody>}
      </Panel>

      <Panel title="Every cohort" right="Each figure opens the members it counts; archived cohorts are left out">
        <PBody>
          {dashboard ? (
            <>
              <DashboardTiles d={dashboard} href={figureHref} />
              <div className="mt-2">
                <DashboardCharts d={dashboard} onLevel={(l) => setFilter({ level: String(l) }, true)} onSession={(s) => setFilter({ session: s, show: "studying" }, true)}
                  onSex={(x) => setFilter({ sex: x }, true)} cohortHref={(id) => `/college/cohorts/${id}`} />
              </div>
            </>
          ) : dashboardProblem ? <ProblemNotice problem={dashboardProblem} /> : null}
          {!listing ? <div className="mt-2"><Btn kind="ghost" onClick={() => setFilter({ show: "all" }, true)}>List every member</Btn></div> : null}
        </PBody>
      </Panel>

      {listing ? (
        <div id="members">
          <MembersPanel id="all" cohort={null} access={view.access} filter={filter} onFilter={(p) => setFilter(p)} version={0} onChanged={() => undefined}
            levels={view.levels.map((l) => l.level)} sessions={(dashboard?.bySession ?? []).map((s) => s.session)}
            statuses={(dashboard?.byStatus ?? []).map((s) => s.status)} />
        </div>
      ) : null}

      {making ? <NewCohort view={view} onClose={() => setMaking(false)} /> : null}
    </>
  );
}

/* ── the MBBS session ── */

function MbbsSessionPanel({ view, actingOffice }: { view: CohortsView; actingOffice: string | null }) {
  const router = useRouter();
  const ms = view.mbbsSession;
  const [ask, setAsk] = useState<"session" | "plan" | "allowance" | null>(null);
  const [events, setEvents] = useState(false);
  const active = view.cohorts.filter((c) => c.status === "ACTIVE");
  const [toCohort, setToCohort] = useState("");
  const setter = maySetMbbsSession(view.access, actingOffice);
  return (
    <Panel title="MBBS session" right={ms.programme_name ?? ms.programme}>
      <PBody>
        <KvGrid pairs={[
          ["MBBS session", <span key="s"><b className="tnum">{ms.session}</b> {ms.own ? <Pil kind="info">the College&rsquo;s own</Pil> : <Pil kind="grey">the University&rsquo;s</Pil>}</span>],
          ["The University's session", <b key="u" className="tnum">{ms.university}</b>],
          ["Allowance", `At most ${plural(ms.allowance, "session")} behind the University's`],
          ["Planned next session", ms.planned_session
            ? <span key="p"><b className="tnum">{ms.planned_session}</b>{ms.planned_from ? ` from ${day(ms.planned_from)}` : ""}{ms.planned_note ? <div className="sub2">{ms.planned_note}</div> : null}</span>
            : "None planned"],
          ["Cohorts", `${n(ms.active_cohorts)} active · ${n(ms.following_cohorts)} follow the MBBS session`],
          ["Studying MBBS students", n(ms.studying)],
          ["In no cohort", <span key="i" className={ms.in_no_cohort ? "ink-red b600" : ""}>{plural(ms.in_no_cohort, "studying student")}</span>],
          ["Last set", ms.set_at ? <span key="w">{day(ms.set_at)}{ms.set_by_name ? ` by ${ms.set_by_name}` : ""}{ms.set_office ? ` (${officeLabel(ms.set_office)})` : ""}{ms.reason ? <div className="sub2">{ms.reason}</div> : null}</span> : "—"],
        ]} />
        <div className="sub2 mt-1">
          New cohorts take the MBBS session, and the cohorts that follow it move with it. A student moves only with a cohort: one in no cohort, or in a cohort with
          a session of its own, stays where they are when the MBBS session changes. The session roll-over keeps the MBBS session&rsquo;s lag behind the University&rsquo;s.
        </div>
        {ms.in_no_cohort > 0 && mayMove(view.access) ? (
          <div className="row row--inline row--tight mt-2" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <span className="b600">Assign the {plural(ms.in_no_cohort, "student")} in no cohort:</span>
            {active.length ? (
              <>
                <select className="ctl" aria-label="The cohort to assign them to" value={toCohort} onChange={(e) => setToCohort(e.target.value)} style={{ minWidth: 260 }}>
                  <option value="">Choose the cohort…</option>
                  {active.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code}) — {c.level} Level, {c.session}</option>)}
                </select>
                <Btn kind="secondary" disabled={!toCohort} onClick={() => router.push(`/college/cohorts/${toCohort}?tab=assign`)}>Choose the students</Btn>
              </>
            ) : <span className="sub2">no active cohort is listed{mayWrite(view.access) ? "; make one with New cohort below" : ""}.</span>}
          </div>
        ) : null}
        <div className="row row--inline mt-2" style={{ gap: 8, flexWrap: "wrap" }}>
          {setter ? (
            <>
              <Btn kind="primary" onClick={() => setAsk("session")}>Change the MBBS session</Btn>
              <Btn kind="ghost" onClick={() => setAsk("plan")}>Plan the next session</Btn>
              <Btn kind="ghost" onClick={() => setAsk("allowance")}>Change the allowance</Btn>
            </>
          ) : <span className="sub2">The College (the Provost, the College Secretary), the Academic Office and the Registry set the MBBS session.</span>}
          <span className="grow" />
          <Btn kind="ghost" onClick={() => setEvents(!events)}>{events ? "Hide every change" : `Every change (${n(ms.events.length)})`}</Btn>
        </div>
      </PBody>
      {events ? <EventsTable events={ms.events} /> : null}
      {ask === "session" ? <ChangeMbbsSession ms={ms} onClose={() => setAsk(null)} /> : null}
      {ask === "plan" ? <PlanNext ms={ms} onClose={() => setAsk(null)} /> : null}
      {ask === "allowance" ? <Allowance ms={ms} onClose={() => setAsk(null)} /> : null}
    </Panel>
  );
}

function EventsTable({ events }: { events: MbbsSessionEvent[] }) {
  if (!events.length) return <PBody><div className="sub2">No change yet.</div></PBody>;
  const what = (e: MbbsSessionEvent) => {
    if (e.kind === "ALLOWANCE") return `${e.behind_from ?? "—"} → ${e.behind_to ?? "—"} session(s) behind`;
    if (e.kind === "PLANNED") return `${e.planned_session ?? "—"} planned${e.planned_from ? ` from ${day(e.planned_from)}` : ""}`;
    if (e.kind === "PLAN_CLEARED") return `${e.planned_session ?? "The plan"} no longer planned`;
    return `${uni(e.from_session)} → ${uni(e.to_session)}`;
  };
  return (
    <DTable title="Every change of the MBBS session" cols={["When|mid", "What", "Change", "Moved|num", "University's session", "By", "Reason"]} rows={events.map((e, i) => [
      <span key={`a${i}`} className="tnum sub2">{day(e.at)}</span>,
      mbbsEventWords(e.kind),
      what(e),
      <span key={`m${i}`} className="tnum">{e.kind === "SET" || e.kind === "ROLL_OVER" ? `${n(e.batches_moved)} cohort(s), ${n(e.students_moved)} student(s)` : "—"}</span>,
      <span key={`u${i}`} className="tnum">{e.university ?? "—"}</span>,
      <span key={`b${i}`}>{e.by_name ?? "—"}<div className="sub2">{e.office ? officeLabel(e.office) : ""}</div></span>,
      <span key={`r${i}`} className="sub2">{e.reason ?? "—"}</span>,
    ])} texts={events.map((e) => `${e.kind} ${e.from_session ?? ""} ${e.to_session ?? ""} ${e.by_name ?? ""} ${e.reason ?? ""}`)} />
  );
}

/** the MBBS session changed: the session chosen, the preview (the cohorts that would move and how each member stands, the students it
 *  would not move), the reason, the confirmation — refused when someone else changed it since, or when nobody would move unless confirmed */
function ChangeMbbsSession({ ms, onClose }: { ms: MbbsSession; onClose: () => void }) {
  const router = useRouter();
  const [pick, setPick] = useState("");
  const [pv, setPv] = useState<MbbsSessionPreview | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"preview" | "save" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [needAck, setNeedAck] = useState(false);
  const [done, setDone] = useState<MbbsSession["done"] | null>(null);
  const current = storedSession(ms.own, ms.session);
  const valueOf = (o: { session: string; is_university: boolean }) => (o.is_university ? "UNIVERSITY" : o.session);
  const moves = (pv?.cohorts ?? []).reduce((a, c) => a + Number(c.moves || 0), 0);
  const blocked = (pv?.cohorts ?? []).reduce((a, c) => a + Number(c.blocked || 0), 0);
  const ack = needAck || (pv != null && moves === 0);

  function choose(v: string) {
    setPick(v);
    setPv(null);
    setNeedAck(false);
    setProblem(null);
  }
  async function look() {
    setBusy("preview");
    setProblem(null);
    const r = await call<MbbsSessionPreview>(`/college/mbbs-session/preview?session=${encodeURIComponent(pick)}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    setPv(r.data);
  }
  async function save() {
    setBusy("save");
    setProblem(null);
    const r = await send<MbbsSession>("POST", "/college/mbbs-session", { session: pick, expected: current, acknowledge: ack, reason: reason.trim() },
      `MBBS session changed from ${ms.session} to ${pv?.target ?? pick}: ${reason.trim()}`);
    setBusy(null);
    if (!r.ok) {
      setProblem(r.problem);
      if (r.problem.code === "MBBS_SESSION_MOVES_NOBODY") setNeedAck(true);
      return;
    }
    setDone(r.data.done ?? null);
    notify(`The MBBS session is now ${r.data.session}`);
    router.refresh();
  }

  if (done) {
    return (
      <Modal title="The MBBS session is changed" sub={`${done.previous} → ${done.session}`} onClose={onClose}
        foot={<><span className="grow" /><Btn kind="primary" onClick={onClose}>Close</Btn></>}>
        <Tiles cls="grid--3" items={[
          ["Cohorts moved", n(done.cohortsMoved), null, "those following the MBBS session"],
          ["Students moved", n(done.studentsMoved), done.studentsMoved ? "var(--green-ink)" : null, `now in ${done.session}`],
          ["Did not move", n(Number(done.inNoCohort) + Number(done.inOtherCohorts)), null, `${n(done.inNoCohort)} in no cohort, ${n(done.inOtherCohorts)} in cohorts of their own`],
        ]} />
        {done.cohorts.length ? (
          <DTable noPrint cols={["Cohort", "Moved|num", "Already|num", "Held|num", "Not studying|num"]} rows={done.cohorts.map((c, i) => [
            <b key={`c${i}`}>{c.name}</b>, n(c.members.moved), n(c.members.already), n(c.members.held), n(c.members.notStudying),
          ])} />
        ) : null}
      </Modal>
    );
  }

  return (
    <Modal wide title="Change the MBBS session" sub={`Now ${ms.session}${ms.own ? "" : " (the University's)"} · the University's ${ms.university}`}
      onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={!!busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        {pv ? (
          <Btn kind={ack ? "urgent" : "primary"} busy={busy === "save"} disabled={!reasonOk(reason) || blocked > 0 || !!busy} onClick={() => void save()}>
            {ack ? "Confirm anyway" : `Change to ${pv.target}`}
          </Btn>
        ) : <Btn kind="primary" busy={busy === "preview"} disabled={!pick || !!busy} onClick={() => void look()}>Preview the change</Btn>}
      </>}>
      <Field id="ms-pick" label="The MBBS session to be" required hint="The University's session, or a current or completed session behind it within the allowance.">
        <select id="ms-pick" className="ctl" value={pick} onChange={(e) => choose(e.target.value)}>
          <option value="">Choose…</option>
          {ms.options.map((o) => {
            const v = valueOf(o);
            const now = v === current;
            return (
              <option key={o.session} value={v} disabled={!o.selectable || now}>
                {o.session}{o.is_university ? " (the University's)" : ""}{now ? " — the MBBS session now" : !o.selectable ? ` — ${optionWhyWords(o.why)}` : ""}
              </option>
            );
          })}
        </select>
      </Field>
      {pv ? (
        <>
          <KvGrid cls="grid--3" pairs={[
            ["Previous MBBS session", `${pv.current}${pv.currentOwn ? "" : " (the University's)"}`],
            ["New MBBS session", <b key="t">{pv.target}{pv.targetOwn ? "" : " (the University's)"}</b>],
            ["The University's session", pv.university],
          ]} />
          {pv.cohorts.length ? (
            <DTable noPrint title="The cohorts that follow the MBBS session" cols={["Cohort", "Level|mid", "Session now", "Move|num", "Already|num", "Held|num", "Not studying|num", "Cannot move"]}
              rows={pv.cohorts.map((c, i) => [
                <span key={`c${i}`}><b>{c.name}</b><div className="sub2">{c.code}</div></span>,
                <span key={`l${i}`} className="tnum">{c.level}</span>, <span key={`s${i}`} className="tnum">{c.session}</span>,
                <span key={`m${i}`} className="tnum">{n(c.moves)}</span>, <span key={`a${i}`} className="tnum">{n(c.already)}</span>,
                <span key={`h${i}`} className="tnum">{n(c.held)}</span>, <span key={`n${i}`} className="tnum">{n(c.notStudying)}</span>,
                c.blocked ? <span key={`b${i}`} className="ink-red"><b>{n(c.blocked)}</b> <span className="sub2">{blockedLine(c.blockedWhy)}</span></span> : <span key={`b${i}`} className="sub2">—</span>,
              ])} />
          ) : <div className="sub2 mt-1">No active cohort follows the MBBS session.</div>}
          <div className="sub2 mt-1">
            <b>{plural(moves, "student")}</b> would move with {plural(pv.cohorts.length, "cohort")}. <b>{plural(pv.inNoCohort, "studying MBBS student")}</b> in
            no cohort would not move, nor would <b>{n(pv.inOtherCohorts)}</b> in {plural(pv.otherCohorts, "cohort")} with a session of its own.
          </div>
          {blocked > 0 ? (
            <Note kind="bad" title={`${plural(blocked, "member")} cannot stand in ${pv.target}`}>
              The change moves every cohort that follows the MBBS session with all its members, or none. Open those cohorts and transfer or remove the students
              listed, or give the cohort a session of its own first.
            </Note>
          ) : null}
          {ack && blocked === 0 ? (
            <Note kind="info" title="No student would move">
              Only the MBBS session itself changes: the students stay where they are until they are in a cohort that follows it. Confirm anyway if that is meant.
            </Note>
          ) : null}
          <Field id="ms-why" label="Reason" required hint="Ten characters or more; kept with the change.">
            <textarea id="ms-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </>
      ) : null}
      {problem ? <ProblemNotice problem={problem} /> : null}
      {problem?.code === "MBBS_SESSION_MOVED" ? <Btn kind="ghost" onClick={() => { router.refresh(); onClose(); }}>Open it again</Btn> : null}
    </Modal>
  );
}

/** the next MBBS session planned (a note on the calendar the College works to; it moves nobody) or the plan cleared */
function PlanNext({ ms, onClose }: { ms: MbbsSession; onClose: () => void }) {
  const router = useRouter();
  const [planned, setPlanned] = useState(ms.planned_session ?? nextSession(ms.session) ?? "");
  const [from, setFrom] = useState((ms.planned_from ?? "").slice(0, 10));
  const [note, setNote] = useState(ms.planned_note ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"save" | "clear" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const ok = isSessionName(planned) && planned.trim() > ms.session;
  async function save(clear: boolean) {
    setBusy(clear ? "clear" : "save");
    setProblem(null);
    const body = clear ? { planned: null, reason: reason.trim() } : { planned: planned.trim(), from: from || null, note: note.trim() || null, reason: reason.trim() };
    const r = await send<MbbsSession>("POST", "/college/mbbs-session/plan", body, `${clear ? "MBBS session plan cleared" : `MBBS session ${planned.trim()} planned`}: ${reason.trim()}`);
    setBusy(null);
    if (!r.ok) { setProblem(r.problem); return; }
    notify(clear ? "The plan is cleared" : `${planned.trim()} is planned`);
    router.refresh();
    onClose();
  }
  return (
    <Modal title="Plan the next MBBS session" sub={`The MBBS session is ${ms.session}`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={!!busy} onClick={onClose}>Cancel</Btn>
        {ms.planned_session ? <Btn kind="ghost" busy={busy === "clear"} disabled={!reasonOk(reason) || !!busy} onClick={() => void save(true)}>Clear the plan</Btn> : null}
        <span className="grow" />
        <Btn kind="primary" busy={busy === "save"} disabled={!ok || !reasonOk(reason) || !!busy} onClick={() => void save(false)}>Save the plan</Btn>
      </>}>
      <div className="sub2">A plan changes no session: the College sets the MBBS session itself when the time comes.</div>
      <div className="grid grid--2 mt-1">
        <Field id="pl-s" label="Planned session" required error={planned && !ok ? `Written YYYY/YYYY, after ${ms.session}` : undefined}>
          <input id="pl-s" className="ctl tnum" value={planned} onChange={(e) => setPlanned(e.target.value)} placeholder={nextSession(ms.session) ?? "YYYY/YYYY"} />
        </Field>
        <Field id="pl-f" label="From">
          <input id="pl-f" className="ctl" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
      </div>
      <Field id="pl-n" label="Note">
        <textarea id="pl-n" className="ctl" rows={2} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <Field id="pl-why" label="Reason" required hint="Ten characters or more.">
        <textarea id="pl-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** how far behind the University's session the MBBS session and a cohort may stand */
function Allowance({ ms, onClose }: { ms: MbbsSession; onClose: () => void }) {
  const router = useRouter();
  const [behind, setBehind] = useState(String(ms.allowance));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function save() {
    setBusy(true);
    setProblem(null);
    const r = await send<MbbsSession>("POST", "/college/mbbs-session/allowance", { behind: Number(behind), reason: reason.trim() },
      `MBBS allowance behind the University changed from ${ms.allowance} to ${behind}: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    notify(`The allowance is ${plural(Number(behind), "session")} behind`);
    router.refresh();
    onClose();
  }
  return (
    <Modal title="Change the allowance" sub={`Now at most ${plural(ms.allowance, "session")} behind the University's`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={Number(behind) === ms.allowance || !reasonOk(reason) || busy} onClick={() => void save()}>Save the allowance</Btn>
      </>}>
      <Field id="al-b" label="Sessions behind the University's, at most" hint="It cannot be less than the MBBS session or an active cohort stands behind now.">
        <select id="al-b" className="ctl" value={behind} onChange={(e) => setBehind(e.target.value)}>
          {[0, 1, 2, 3].map((b) => <option key={b} value={b}>{b === 0 ? "None: the University's session only" : plural(b, "session")}</option>)}
        </select>
      </Field>
      <Field id="al-why" label="Reason" required hint="Ten characters or more.">
        <textarea id="al-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/* ── a new cohort ── */

function NewCohort({ view, onClose }: { view: CohortsView; onClose: () => void }) {
  const router = useRouter();
  const ms = view.mbbsSession;
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [entry, setEntry] = useState("");
  const [year, setYear] = useState("");
  const [level, setLevel] = useState(String(view.levels[0]?.level ?? 100));
  const [mode, setMode] = useState<"FOLLOW" | "UNIVERSITY" | "BEHIND">("FOLLOW");
  const [behind, setBehind] = useState("");
  const [grad, setGrad] = useState("");
  const [desc, setDesc] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const entryOk = isSessionName(entry);
  const ay = year.trim() ? Number(year) : admissionYearOf(entry);
  const finalLevel = view.levels.reduce((a, l) => Math.max(a, l.level), 0) || 600;
  const projected = projectedGraduation(ay, finalLevel);
  const behindOptions = ms.options.filter((o) => !o.is_university && o.selectable && (!entryOk || o.session >= entry.trim()));
  const followBeforeEntry = entryOk && ms.own && ms.session < entry.trim();
  const valid = /^[A-Za-z0-9][A-Za-z0-9/_.-]{1,29}$/.test(code.trim()) && name.trim().length >= 3 && entryOk && (mode !== "BEHIND" || !!behind)
    && !(mode === "FOLLOW" && followBeforeEntry) && (!grad.trim() || (Number(grad) > (ay ?? 0))) && reasonOk(reason);

  async function save() {
    setBusy(true);
    setProblem(null);
    const r = await send<CohortPage>("POST", "/college/cohorts", {
      code: code.trim().toUpperCase(), name: name.trim(), entrySession: entry.trim(), admissionYear: year.trim() ? Number(year) : null, level: Number(level),
      session: mode === "BEHIND" ? behind : "UNIVERSITY", followsMbbsSession: mode === "FOLLOW", expectedGraduationYear: grad.trim() ? Number(grad) : null,
      description: desc.trim() || null, reason: reason.trim(),
    }, `New MBBS cohort ${code.trim().toUpperCase()}: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    notify(`${r.data.cohort.name} is made`);
    router.push(`/college/cohorts/${r.data.cohort.id}`);
  }

  return (
    <Modal wide title="New cohort" sub={ms.programme_name ?? ms.programme} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={!valid || busy} onClick={() => void save()}>Make the cohort</Btn>
      </>}>
      <div className="grid grid--2">
        <Field id="nc-code" label="Code" required hint="2 to 30 capital letters, digits or / _ . -">
          <input id="nc-code" className="ctl tnum" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={30} />
        </Field>
        <Field id="nc-name" label="Name" required>
          <input id="nc-name" className="ctl" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </Field>
        <Field id="nc-entry" label="Entry session" required error={entry && !entryOk ? "Written YYYY/YYYY, the second year the first's next" : undefined}>
          <input id="nc-entry" className="ctl tnum" list="nc-sessions" value={entry} onChange={(e) => setEntry(e.target.value)} placeholder="YYYY/YYYY" />
          <datalist id="nc-sessions">{ms.options.map((o) => <option key={o.session} value={o.session} />)}</datalist>
        </Field>
        <Field id="nc-year" label="Admission year" hint={entryOk && !year.trim() ? `${admissionYearOf(entry)} from the entry session` : "The entry session's first year when left blank"}>
          <input id="nc-year" className="ctl tnum" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} />
        </Field>
        <Field id="nc-level" label="Level" required>
          <select id="nc-level" className="ctl" value={level} onChange={(e) => setLevel(e.target.value)}>
            {view.levels.map((l) => <option key={l.level} value={l.level}>{l.level} Level{l.phase ? ` · ${l.phase}` : ""}</option>)}
          </select>
        </Field>
        <Field id="nc-grad" label="Expected graduation year" hint={projected ? `Projected ${projected} when left blank` : undefined}
          error={grad.trim() && ay != null && Number(grad) <= ay ? "After the admission year" : undefined}>
          <input id="nc-grad" className="ctl tnum" inputMode="numeric" value={grad} onChange={(e) => setGrad(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} />
        </Field>
      </div>
      <fieldset className="mt-1" style={{ border: 0, padding: 0 }}>
        <legend className="b600">Session</legend>
        <label className="row row--inline row--tight" style={{ gap: 6 }}>
          <input type="radio" name="nc-mode" checked={mode === "FOLLOW"} onChange={() => setMode("FOLLOW")} /> Follow the MBBS session (now {ms.session}) and move with it
        </label>
        {mode === "FOLLOW" && followBeforeEntry ? <div className="sub2 ink-red">The MBBS session {ms.session} is before the entry session; choose another.</div> : null}
        <label className="row row--inline row--tight" style={{ gap: 6 }}>
          <input type="radio" name="nc-mode" checked={mode === "UNIVERSITY"} onChange={() => setMode("UNIVERSITY")} /> The University&rsquo;s session ({ms.university})
        </label>
        <label className="row row--inline row--tight" style={{ gap: 6, flexWrap: "wrap" }}>
          <input type="radio" name="nc-mode" checked={mode === "BEHIND"} onChange={() => setMode("BEHIND")} disabled={!behindOptions.length} /> A session of its own behind the University&rsquo;s
          <select className="ctl" aria-label="The session of its own" value={behind} disabled={mode !== "BEHIND"} onChange={(e) => setBehind(e.target.value)}>
            <option value="">{behindOptions.length ? "Choose…" : "None within the allowance"}</option>
            {behindOptions.map((o) => <option key={o.session} value={o.session}>{o.session}</option>)}
          </select>
        </label>
      </fieldset>
      <Field id="nc-desc" label="Description">
        <textarea id="nc-desc" className="ctl" rows={2} maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} />
      </Field>
      <Field id="nc-why" label="Reason" required hint="Ten characters or more; kept with the cohort's first act.">
        <textarea id="nc-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

