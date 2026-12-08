"use client";
/** V810 · one MBBS cohort — its facts (code, name, faculty, department and programme, admission year, entry session, session, level,
 *  expected or projected graduation, status, who made it and when), and the tabs: its dashboard (every figure a door to the members it
 *  counts), its members, the students assigned to it by filters in bulk, its session, its promotion, its calendar and every act kept.
 *  What the office may do is what is shown: WRITE every act, MEMBERS (the MBBS Coordinator) students in and out, READ nothing; the
 *  database refuses anyway. */
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Problem } from "@/lib/api";
import { Btn, KvGrid, LinkBtn, Note, Panel, PBody, Pil, Tabs } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { officeLabel } from "@/lib/offices";
import {
  STATUS_WORDS, isSessionName, levelsOf, mayMove, mayWrite, memberFilterFrom, plural, reasonOk, sessionBadge,
  type CohortPage, type CohortRow, type CohortStatus, type MemberFigure, type MemberFilter, type MoveCounts,
} from "@/lib/mbbs-cohorts";
import { DashboardCharts, DashboardTiles, MembersPanel } from "../Members";
import { send } from "../call";
import { AssignTab, CalendarTab, HistoryTab, PromoteTab, SessionTab } from "./CohortActs";

type TabId = "dashboard" | "members" | "assign" | "session" | "promote" | "calendar" | "history";

const n = (x: number | undefined | null) => Number(x ?? 0).toLocaleString("en-GB");

export function Cohort({ page }: { page: CohortPage }) {
  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();
  const c = page.cohort;
  const d = page.dashboard;
  const [version, setVersion] = useState(0);
  const [ask, setAsk] = useState<"edit" | "status" | null>(null);
  const tabs: { id: TabId; label: string; count?: string }[] = [
    { id: "dashboard", label: "Dashboard" },
    { id: "members", label: "Members", count: n(c.members) },
    ...(mayMove(page.access) ? [{ id: "assign" as const, label: "Assign students" }] : []),
    { id: "session", label: "Session" },
    ...(mayWrite(page.access) ? [{ id: "promote" as const, label: "Promote" }] : []),
    { id: "calendar", label: "Calendar" },
    { id: "history", label: "History" },
  ];
  const asked = params.get("tab");
  const tab: TabId = tabs.find((t) => t.id === asked)?.id ?? "dashboard";
  const filter = memberFilterFrom((k) => params.get(k));

  function go(patch: Record<string, string | null>, push: boolean) {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    const url = `${pathname}${p.toString() ? `?${p.toString()}` : ""}`;
    if (push) window.history.pushState(null, "", url); else window.history.replaceState(null, "", url);
  }
  const setFilter = (patch: Partial<MemberFilter>, push = false) => {
    const next = { ...filter, ...patch };
    go({ tab: "members", show: next.show, level: next.level, session: next.session, sex: next.sex, status: next.status, q: next.q }, push);
  };
  /** after an act: the cohort read again, the lists that hang on it too */
  const changed = () => { setVersion((v) => v + 1); router.refresh(); };
  const href = (show: MemberFigure) => `/college/cohorts/${c.id}?tab=members&show=${show}`;
  const badge = sessionBadge(c);
  const st = STATUS_WORDS[c.status] ?? [c.status, "grey"];

  return (
    <>
      <Panel title="The cohort" right={
        <span className="row row--inline row--tight" style={{ gap: 8 }}>
          <LinkBtn href="/college/cohorts">Every cohort</LinkBtn>
          {mayWrite(page.access) && c.status !== "ARCHIVED" ? <Btn kind="ghost" onClick={() => setAsk("edit")}>Edit</Btn> : null}
          {mayWrite(page.access) ? <Btn kind="ghost" onClick={() => setAsk("status")}>Change the status</Btn> : null}
        </span>}>
        <PBody>
          <KvGrid pairs={[
            ["Code", <b key="c" className="tnum">{c.code}</b>],
            ["Name", c.name],
            ["Status", <Pil key="s" kind={st[1]}>{st[0]}</Pil>],
            ["Programme", `${c.programme ?? c.programme_code} (${c.programme_code})`],
            ["Faculty", c.faculty ?? "—"],
            ["Department", c.department ?? "—"],
            ["Admission year", <span key="a" className="tnum">{c.admission_year}</span>],
            ["Entry session", <span key="e" className="tnum">{c.entry_session}</span>],
            ["Level", <b key="l" className="tnum">{c.level} Level</b>],
            ["Academic session", <span key="se"><b className="tnum">{c.session}</b> <Pil kind={badge.kind}>{badge.label}</Pil>
              {c.follows_mbbs_session && page.mbbsSession ? <div className="sub2">moves with the MBBS session (now {page.mbbsSession})</div> : null}</span>],
            ["Expected graduation", c.expected_graduation_year != null ? <span key="g" className="tnum">{c.expected_graduation_year}</span>
              : <span key="g" className="sub2">Not stated — projected <b className="tnum">{c.projected_graduation_year ?? "—"}</b></span>],
            ["Members", <span key="m">{n(c.members)} · {n(c.studying)} studying{c.out_of_step ? <> · <b className="ink-red">{n(c.out_of_step)} out of step</b></> : null}</span>],
            ["Created", <span key="cr">{day(c.created_at)}{c.created_by_name ? ` by ${c.created_by_name}` : ""}<div className="sub2">{c.created_office ? officeLabel(c.created_office) : ""}</div></span>],
            ["Last changed", <span key="u">{day(c.updated_at)}<div className="sub2">{c.updated_office ? officeLabel(c.updated_office) : ""}</div></span>],
          ]} />
          {c.description ? <div className="sub2 mt-1">{c.description}</div> : null}
          {page.actingLevel != null ? <div className="sub2 mt-1">You coordinate {page.actingLevel} Level: you move students into, between and out of cohorts at that level.</div> : null}
        </PBody>
      </Panel>

      <Tabs look="line" label="The cohort" items={tabs} value={tab} onChange={(t) => go({ tab: t }, true)} />

      {tab === "dashboard" ? (
        <>
          <DashboardTiles d={d} href={href} />
          <div className="mt-2">
            <DashboardCharts d={d} onLevel={(l) => setFilter({ level: String(l) }, true)} onSession={(s) => setFilter({ session: s, show: "studying" }, true)} onSex={(x) => setFilter({ sex: x }, true)} />
          </div>
        </>
      ) : null}

      {tab === "members" ? (
        <MembersPanel id={c.id} cohort={c} access={page.access} filter={filter} onFilter={(p) => setFilter(p)} version={version} onChanged={changed}
          levels={levelsOf(c)} sessions={d.bySession.map((s) => s.session)} statuses={d.byStatus.map((s) => s.status)} />
      ) : null}

      {tab === "assign" ? <AssignTab page={page} version={version} onChanged={changed} /> : null}
      {tab === "session" ? <SessionTab page={page} onChanged={changed} /> : null}
      {tab === "promote" ? <PromoteTab page={page} version={version} onChanged={changed} /> : null}
      {tab === "calendar" ? <CalendarTab page={page} onChanged={changed} /> : null}
      {tab === "history" ? <HistoryTab page={page} version={version} /> : null}

      {ask === "edit" ? <EditCohort c={c} onClose={() => setAsk(null)} onDone={changed} /> : null}
      {ask === "status" ? <StatusChange c={c} onClose={() => setAsk(null)} onDone={changed} /> : null}
    </>
  );
}

/** the cohort's own facts changed (its level only by its promotion once it has students) */
function EditCohort({ c, onClose, onDone }: { c: CohortRow; onClose: () => void; onDone: () => void }) {
  const [code, setCode] = useState(c.code);
  const [name, setName] = useState(c.name);
  const [entry, setEntry] = useState(c.entry_session);
  const [year, setYear] = useState(String(c.admission_year));
  const [level, setLevel] = useState(String(c.level));
  const [grad, setGrad] = useState(c.expected_graduation_year != null ? String(c.expected_graduation_year) : "");
  const [desc, setDesc] = useState(c.description ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const locked = c.members > 0;
  const valid = code.trim().length >= 2 && name.trim().length >= 3 && isSessionName(entry) && /^\d{4}$/.test(year) && (!grad || Number(grad) > Number(year)) && reasonOk(reason);
  async function save() {
    setBusy(true);
    setProblem(null);
    const r = await send<CohortPage>("PUT", `/college/cohorts/${encodeURIComponent(c.id)}`, {
      code: code.trim().toUpperCase(), name: name.trim(), entrySession: entry.trim(), admissionYear: Number(year), level: Number(level),
      expectedGraduationYear: grad ? Number(grad) : null, description: desc.trim() || null, expectedUpdatedAt: c.updated_at, reason: reason.trim(),
    }, `MBBS cohort ${c.code} changed: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    notify(`${r.data.cohort.name} is saved`);
    onDone();
    onClose();
  }
  return (
    <Modal wide title={`Edit ${c.name}`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={!valid || busy} onClick={() => void save()}>Save</Btn>
      </>}>
      <div className="grid grid--2">
        <Field id="ed-code" label="Code" required><input id="ed-code" className="ctl tnum" value={code} maxLength={30} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
        <Field id="ed-name" label="Name" required><input id="ed-name" className="ctl" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
        <Field id="ed-entry" label="Entry session" required error={!isSessionName(entry) ? "Written YYYY/YYYY" : undefined}>
          <input id="ed-entry" className="ctl tnum" value={entry} onChange={(e) => setEntry(e.target.value)} />
        </Field>
        <Field id="ed-year" label="Admission year" required>
          <input id="ed-year" className="ctl tnum" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} />
        </Field>
        <Field id="ed-level" label="Level" hint={locked ? "A cohort with students moves up a level by its promotion (the Board decides)." : undefined}>
          <select id="ed-level" className="ctl" value={level} disabled={locked} onChange={(e) => setLevel(e.target.value)}>
            {levelsOf(c).map((l) => <option key={l} value={l}>{l} Level</option>)}
          </select>
        </Field>
        <Field id="ed-grad" label="Expected graduation year" hint={`Projected ${c.projected_graduation_year ?? "—"} when left blank`}
          error={grad && Number(grad) <= Number(year) ? "After the admission year" : undefined}>
          <input id="ed-grad" className="ctl tnum" inputMode="numeric" value={grad} onChange={(e) => setGrad(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} />
        </Field>
      </div>
      <Field id="ed-desc" label="Description"><textarea id="ed-desc" className="ctl" rows={2} maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
      <div className="sub2">The session is set on the Session tab, the level by the cohort&rsquo;s promotion.</div>
      <Field id="ed-why" label="Reason" required hint="Ten characters or more.">
        <textarea id="ed-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** Active (its session governs its members), Inactive or Archived (kept as it is; its members are free) */
function StatusChange({ c, onClose, onDone }: { c: CohortRow; onClose: () => void; onDone: () => void }) {
  const others = (["ACTIVE", "INACTIVE", "ARCHIVED"] as CohortStatus[]).filter((s) => s !== c.status);
  const [to, setTo] = useState<CohortStatus>(others[0]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function save() {
    setBusy(true);
    setProblem(null);
    const r = await send<CohortPage & { done?: { status: string; members: MoveCounts } }>("POST", `/college/cohorts/${encodeURIComponent(c.id)}/status`,
      { status: to, expectedUpdatedAt: c.updated_at, reason: reason.trim() }, `MBBS cohort ${c.code} made ${to.toLowerCase()}: ${reason.trim()}`);
    setBusy(false);
    if (!r.ok) { setProblem(r.problem); return; }
    const m = r.data.done?.members;
    notify(`${c.name} is ${STATUS_WORDS[to][0].toLowerCase()}${m && m.moved ? `; ${plural(m.moved, "member")} brought to its session` : ""}`);
    onDone();
    onClose();
  }
  return (
    <Modal title={`Change the status of ${c.name}`} sub={`Now ${STATUS_WORDS[c.status]?.[0] ?? c.status}`} onClose={() => { if (!busy) onClose(); }}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn>
        <span className="grow" />
        <Btn kind="primary" busy={busy} disabled={!reasonOk(reason) || busy} onClick={() => void save()}>Make it {STATUS_WORDS[to][0].toLowerCase()}</Btn>
      </>}>
      <Field id="st-to" label="New status">
        <select id="st-to" className="ctl" value={to} onChange={(e) => setTo(e.target.value as CohortStatus)}>
          {others.map((s) => <option key={s} value={s}>{STATUS_WORDS[s][0]}</option>)}
        </select>
      </Field>
      <Note kind="info" title={to === "ACTIVE" ? "Made active again" : "Inactive or archived"}>
        {to === "ACTIVE"
          ? "Its studying members are brought to its session first — all of them or none: a member the rules keep out of it stops the change until they are transferred or removed."
          : "The cohort is kept as it is and its members are free: their session is theirs again, set as any MBBS student's is. Students join only an active cohort."}
      </Note>
      <Field id="st-why" label="Reason" required hint="Ten characters or more.">
        <textarea id="st-why" className="ctl" rows={2} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}
