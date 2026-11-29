"use client";

/** V793 · electives in the Summer, for the Academic Office and those who read it: whether the Summer offers electives and the most credit
 *  units a student may hold once one is chosen; a programme's own electives; the pool rules (a course allowed or withdrawn for a
 *  programme, department, faculty or the University, at a level); the Total Credit Earned each programme requires, as the Academic
 *  Office records it from the approved document (none is supplied); and the report that holds the electives apart from every other
 *  course. The rules are the database's; this screen carries the Office's act to it and says what it answered. Everyone who reads the
 *  Summer reads this; only the Academic Office and the Registry set. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Problem } from "@/lib/api";
import { Btn, KvGrid, Note, Panel, PBody, Pil, Tabs } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { day } from "@/lib/format";
import {
  ELECTIVE_GROUPS, ELECTIVE_GROUP_WORD, OFFERED_WORD, RULE_SCOPES, deskHref, electiveReportRow, electiveReportTotal, naira, plural, reasonOk, ruleLevelWord, ruleScopeWord, scopeLine, sessionPath,
  type SummerElectiveControls, type SummerElectiveOffered, type SummerElectiveReportView, type SummerElectiveRule, type SummerTceRequirement,
} from "@/lib/summer";
import type { OrgOptions } from "@/lib/summer-org";
import { call, read, saveFile } from "./deskApi";
import { OrgFilters } from "./OrgFilters";

/** a course code as the catalogue writes it: upper case, one space between its words */
const code = (s: string) => s.trim().toUpperCase().replace(/\s+/g, " ");

/** whether the Summer offers electives at all, and the credit-unit maximum that binds a student once one is chosen */
function Settings({ session, controls, maySet, onDone }: { session: string; controls: SummerElectiveControls; maySet: boolean; onDone: () => void }) {
  const p = controls.period;
  const [open, setOpen] = useState(p?.electives_open ?? true);
  const [max, setMax] = useState(p?.max_units != null ? String(p.max_units) : "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const n = max.trim() === "" ? null : Number(max);
  const valid = n === null || (Number.isInteger(n) && n >= 1 && n <= 60);
  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await call("PUT", `/summer/${sessionPath(session)}/electives/settings`, { open, maxUnits: n, reason: reason.trim() }, `Summer Semester ${session}: electives ${open ? "offered" : "not offered"}`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
      notify(open ? "The Summer offers electives" : "The Summer offers no electives");
      setReason("");
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Electives in this Summer" right={p?.electives_open === false ? <Pil kind="warn">NOT OFFERED</Pil> : <Pil kind="ok">OFFERED</Pil>}>
      <PBody>
        <KvGrid pairs={[
          ["Electives", p?.electives_open === false ? "Not offered" : "Offered"],
          ["Credit-unit maximum of the Summer", p?.max_units ? `${p.max_units} units` : "None of its own: the academic policy's maximum alone"],
        ]} />
        <div className="sub2 mt-1">A student&rsquo;s own maximum is the academic policy&rsquo;s for their level (the probation ceiling for a student on probation). The Summer&rsquo;s maximum can only lower it, never raise it. It binds when an elective is chosen; a student who selects only the courses they owe is judged as before.</div>
        {maySet ? (
          <div className="row row--end mt-2" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
            <label className="row" style={{ gap: "var(--s-1)" }}><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} /> The Summer offers electives</label>
            <Field id="se-max" label="Most credit units a student may hold" hint="1 to 60, or empty for the policy's maximum alone."><input id="se-max" className="ctl tnum" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
            <Field id="se-why" label="Reason" hint="At least ten characters; kept with the change." style={{ flex: "1 1 260px" }}><input id="se-why" className="ctl" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <Btn kind="primary" size="md" busy={busy} busyLabel="Saving…" disabled={busy || !valid || !reasonOk(reason)} onClick={() => void save()}>Save</Btn>
          </div>
        ) : null}
        {problem ? <ProblemNotice problem={problem} /> : null}
      </PBody>
    </Panel>
  );
}

/** a programme's own Elective offers, as the Summer reads them */
function Offered({ session, programmes, rulesKey }: { session: string; programmes: { code: string; name: string }[]; rulesKey: string }) {
  const [prog, setProg] = useState("");
  const [rows, setRows] = useState<SummerElectiveOffered[] | null>(null);
  // the rules that stood when the list was read: a rule added or withdrawn since makes the list old, and it says so
  const [readAt, setReadAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function show() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await read<SummerElectiveOffered[]>(`/summer/${sessionPath(session)}/electives/offered?programme=${encodeURIComponent(prog)}`);
      if (!r.ok) { setProblem(r.problem); setRows(null); return; }
      setRows(r.data);
      setReadAt(rulesKey);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="A programme's own electives" right="the programme's approved structure">
      <PBody>
        <div className="row row--end" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
          <Field id="eo-prog" label="Programme" style={{ flex: "1 1 280px" }}>
            <select id="eo-prog" className="ctl" value={prog} onChange={(e) => { setProg(e.target.value); setRows(null); }}>
              <option value="">Choose a programme…</option>
              {programmes.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </Field>
          <Btn kind="ghost" size="md" busy={busy} busyLabel="Reading…" disabled={busy || !prog} onClick={() => void show()}>Show its electives</Btn>
        </div>
        <div className="sub2 mt-1">A programme&rsquo;s Elective offers are open to its students in the Summer, up to their level, unless a rule below withdraws one. GST, EPS and SIWES courses are registered on their own terms and are never offered here.</div>
        {problem ? <ProblemNotice problem={problem} /> : null}
      </PBody>
      {rows && readAt !== rulesKey ? <PBody><Note kind="info" title="A rule has changed since this list was read">Show the programme&rsquo;s electives again to see what is withdrawn now.</Note></PBody> : null}
      {rows ? (rows.length === 0 ? <PBody><div className="sub2">This programme lists no elective in its structure. Allow courses for it with a rule below.</div></PBody> : (
        <DTable pageSize={0} noPrint title="A programme's own electives"
          cols={["Level|num", "Course", "Title", "Units|num", "In the Summer"]}
          rows={rows.map((o) => [
            <span key={`l${o.course_code}`} className="tnum">{o.level}</span>, <b key={`c${o.course_code}`} className="tnum">{o.course_code}</b>, <span key={`t${o.course_code}`}>{o.title ?? "—"}</span>,
            <span key={`u${o.course_code}`} className="tnum">{o.units ?? "—"}</span>, <Pil key={`s${o.course_code}`} kind={OFFERED_WORD[o.state][1]}>{OFFERED_WORD[o.state][0].toUpperCase()}</Pil>,
          ])} />
      )) : null}
    </Panel>
  );
}

/** the pool rules: courses allowed or withdrawn as electives of the Summer for a programme, department, faculty or the University */
function Rules({ session, controls, org, maySet, onDone }: { session: string; controls: SummerElectiveControls; org: OrgOptions; maySet: boolean; onDone: () => void }) {
  const [course, setCourse] = useState("");
  const [effect, setEffect] = useState<"ALLOW" | "DENY">("ALLOW");
  const [scope, setScope] = useState<SummerElectiveRule["scope"]>("PROGRAMME");
  const [scopeCode, setScopeCode] = useState("");
  const [level, setLevel] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [withdrawing, setWithdrawing] = useState<SummerElectiveRule | null>(null);
  const [why, setWhy] = useState("");
  const options = scope === "FACULTY" ? org.faculties : scope === "DEPARTMENT" ? org.departments : scope === "PROGRAMME" ? controls.programmes ?? [] : [];
  const ready = code(course).length > 0 && (scope === "UNIVERSITY" || scopeCode !== "") && reasonOk(reason);
  const standing = controls.rules.filter((r) => !r.withdrawn_at);
  const withdrawn = controls.rules.filter((r) => r.withdrawn_at);
  async function add() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await call("POST", `/summer/${sessionPath(session)}/electives/rules`, {
        course: code(course), effect, scope, scopeCode: scope === "UNIVERSITY" ? null : scopeCode, level: level ? Number(level) : null, reason: reason.trim(),
      }, `Summer Semester ${session}: ${effect === "ALLOW" ? "allow" : "withdraw"} ${code(course)} as an elective`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
      notify(`${code(course)} is ${effect === "ALLOW" ? "allowed" : "withdrawn"} as an elective`);
      setCourse(""); setReason(""); setScopeCode(""); setLevel("");
      onDone();
    } finally {
      setBusy(false);
    }
  }
  async function withdraw() {
    if (!withdrawing) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await call("POST", `/summer/${sessionPath(session)}/electives/rules/${withdrawing.id}/withdraw`, { reason: why.trim() }, `Summer Semester ${session}: the rule on ${withdrawing.course_code} cancelled`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
      notify("The rule is cancelled");
      setWithdrawing(null); setWhy("");
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="The elective pool: rules" right={`${plural(standing.length, "rule")} standing`}>
      <PBody>
        <div className="sub2">A rule allows a course as an elective for the students of a programme, department or faculty (or all of them), at one level or every level; or withdraws one the programme offers. It governs new selections; what a student already holds stands. The level is the student&rsquo;s Summer level.</div>
        {maySet ? (
          <div className="grid grid--3 mt-2">
            <Field id="er-course" label="Course" hint="The course code, e.g. BIO 305."><input id="er-course" className="ctl" value={course} onChange={(e) => setCourse(e.target.value)} /></Field>
            <Field id="er-effect" label="What the rule does">
              <select id="er-effect" className="ctl" value={effect} onChange={(e) => setEffect(e.target.value as "ALLOW" | "DENY")}>
                <option value="ALLOW">Allow it as an elective</option><option value="DENY">Withdraw it as an elective</option>
              </select>
            </Field>
            <Field id="er-scope" label="For">
              <select id="er-scope" className="ctl" value={scope} onChange={(e) => { setScope(e.target.value as SummerElectiveRule["scope"]); setScopeCode(""); }}>
                {RULE_SCOPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </Field>
            {scope !== "UNIVERSITY" ? (
              <Field id="er-code" label={scope === "PROGRAMME" ? "Programme" : scope === "DEPARTMENT" ? "Department" : "Faculty"}>
                <select id="er-code" className="ctl" value={scopeCode} onChange={(e) => setScopeCode(e.target.value)}>
                  <option value="">Choose…</option>
                  {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
                </select>
              </Field>
            ) : null}
            <Field id="er-level" label="Level" hint="The students' Summer level.">
              <select id="er-level" className="ctl" value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Every level</option>{[100, 200, 300, 400, 500, 600].map((l) => <option key={l} value={String(l)}>{l} Level</option>)}
              </select>
            </Field>
            <Field id="er-why" label="Reason" hint="At least ten characters; kept with the rule."><input id="er-why" className="ctl" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
        ) : null}
        {maySet ? <div className="mt-2"><Btn kind="primary" size="md" busy={busy} busyLabel="Saving…" disabled={busy || !ready} onClick={() => void add()}>Add the rule</Btn></div> : null}
        {problem && !withdrawing ? <ProblemNotice problem={problem} /> : null}
      </PBody>
      {standing.length === 0 ? <PBody><div className="sub2">No rule stands. Students are offered their programme&rsquo;s own electives only.</div></PBody> : (
        <DTable pageSize={0} noPrint title={`Summer Semester ${session}: elective rules`}
          cols={["Rule", "Course", "For", "Level", "Reason", "Set", "|mid"]}
          rows={standing.map((r) => [
            <Pil key={`e${r.id}`} kind={r.effect === "ALLOW" ? "ok" : "bad"}>{r.effect === "ALLOW" ? "ALLOW" : "NOT AN ELECTIVE"}</Pil>,
            <span key={`c${r.id}`}><b className="tnum">{r.course_code}</b><span className="blk sub2">{r.title ?? ""}{r.units != null ? ` · ${r.units} units` : ""}</span></span>,
            <span key={`s${r.id}`}>{ruleScopeWord(r)}</span>, <span key={`l${r.id}`}>{ruleLevelWord(r.level)}</span>,
            <span key={`w${r.id}`} className="sub2">{r.reason}</span>, <span key={`a${r.id}`} className="sub2">{day(r.added_at)} · {r.added_office}</span>,
            maySet ? <Btn key={`x${r.id}`} kind="ghost" size="sm" onClick={() => { setProblem(null); setWithdrawing(r); setWhy(""); }}>Cancel rule</Btn> : <span key={`x${r.id}`} />,
          ])} />
      )}
      {withdrawn.length ? <PBody><div className="sub2">{plural(withdrawn.length, "rule")} cancelled earlier {withdrawn.length === 1 ? "is" : "are"} kept on the audit trail.</div></PBody> : null}
      {withdrawing ? (
        <Modal title={`Cancel the rule on ${withdrawing.course_code}`} sub={`${withdrawing.effect === "ALLOW" ? "Allowed as an elective" : "Not an elective"} for ${ruleScopeWord(withdrawing)}`} onClose={() => { setWithdrawing(null); setWhy(""); setProblem(null); }}
               foot={<><Btn kind="ghost" onClick={() => { setWithdrawing(null); setWhy(""); setProblem(null); }}>Keep it</Btn><Btn kind="primary" busy={busy} busyLabel="Cancelling…" disabled={busy || !reasonOk(why)} onClick={() => void withdraw()}>Cancel the rule</Btn></>}>
          <Field id="ew-why" label="Why" hint="At least ten characters; kept with the rule."><input id="ew-why" className="ctl" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
          <div className="sub2 mt-1">New selections follow the rules that stand; what students already hold is not changed.</div>
          {problem ? <ProblemNotice problem={problem} /> : null}
        </Modal>
      ) : null}
    </Panel>
  );
}

/** the Total Credit Earned each programme requires — recorded from the approved programme document, never supplied by the portal */
function Requirements({ requirements, programmes, maySet, onDone }: { requirements: SummerTceRequirement[]; programmes: { code: string; name: string }[]; maySet: boolean; onDone: () => void }) {
  const [prog, setProg] = useState("");
  const [curriculum, setCurriculum] = useState("");
  const [units, setUnits] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [removing, setRemoving] = useState<SummerTceRequirement | null>(null);
  const [why, setWhy] = useState("");
  const n = Number(units);
  const ready = prog !== "" && Number.isInteger(n) && n >= 1 && n <= 400 && reference.trim().length >= 3 && reasonOk(reason);
  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const r = await call("PUT", "/summer/tce-requirements", { programme: prog, curriculum: curriculum || null, units: n, reference: reference.trim(), reason: reason.trim() }, `TCE requirement of programme ${prog} recorded`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
      notify("The TCE requirement is recorded");
      setUnits(""); setReference(""); setReason("");
      onDone();
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!removing) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await call("POST", `/summer/tce-requirements/${removing.id}/remove`, { reason: why.trim() }, `TCE requirement of programme ${removing.programme_code} removed`);
      if (!r.ok) { setProblem(r.problem); notifyProblem(r.problem); return; }
      notify("The TCE requirement is removed");
      setRemoving(null); setWhy("");
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="TCE requirement of each programme" right={`${plural(requirements.length, "programme")} recorded`}>
      <PBody>
        <div className="sub2">The Total Credit Earned a programme requires is recorded here from the approved programme document, with the reference that states it. The portal supplies no figure of its own: a student of a programme with none recorded sees their TCE and the projection, and no remainder. A curriculum&rsquo;s own figure wins over the programme&rsquo;s for every curriculum.</div>
        {maySet ? (
          <div className="grid grid--3 mt-2">
            <Field id="tr-prog" label="Programme">
              <select id="tr-prog" className="ctl" value={prog} onChange={(e) => setProg(e.target.value)}>
                <option value="">Choose…</option>{programmes.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
            </Field>
            <Field id="tr-cur" label="Curriculum">
              <select id="tr-cur" className="ctl" value={curriculum} onChange={(e) => setCurriculum(e.target.value)}>
                <option value="">Every curriculum</option><option value="CCMAS">CCMAS</option><option value="BMAS">BMAS</option>
              </select>
            </Field>
            <Field id="tr-units" label="Credit units required" hint="1 to 400."><input id="tr-units" className="ctl tnum" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/[^0-9]/g, ""))} /></Field>
            <Field id="tr-ref" label="The document that states it" hint="e.g. the programme's CCMAS document and its page."><input id="tr-ref" className="ctl" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
            <Field id="tr-why" label="Reason" hint="At least ten characters; kept with the change."><input id="tr-why" className="ctl" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          </div>
        ) : null}
        {maySet ? <div className="mt-2"><Btn kind="primary" size="md" busy={busy} busyLabel="Saving…" disabled={busy || !ready} onClick={() => void save()}>Record the requirement</Btn></div> : null}
        {problem && !removing ? <ProblemNotice problem={problem} /> : null}
      </PBody>
      {requirements.length === 0 ? <PBody><div className="sub2">No programme has a TCE requirement recorded yet.</div></PBody> : (
        <DTable pageSize={0} noPrint title="TCE requirement of each programme"
          cols={["Programme", "Curriculum", "Units|num", "Document", "Recorded", "|mid"]}
          rows={requirements.map((r) => [
            <b key={`p${r.id}`}>{r.programme}</b>, <span key={`c${r.id}`}>{r.curriculum ?? "Every curriculum"}</span>, <span key={`u${r.id}`} className="tnum">{r.tce_units}</span>,
            <span key={`d${r.id}`} className="sub2">{r.reference}</span>, <span key={`a${r.id}`} className="sub2">{day(r.set_at)} · {r.set_office}</span>,
            maySet ? <Btn key={`x${r.id}`} kind="ghost" size="sm" onClick={() => { setProblem(null); setRemoving(r); setWhy(""); }}>Remove</Btn> : <span key={`x${r.id}`} />,
          ])} />
      )}
      {removing ? (
        <Modal title={`Remove the requirement of ${removing.programme}`} sub={`${removing.tce_units} units · ${removing.curriculum ?? "every curriculum"}`} onClose={() => { setRemoving(null); setWhy(""); setProblem(null); }}
               foot={<><Btn kind="ghost" onClick={() => { setRemoving(null); setWhy(""); setProblem(null); }}>Keep it</Btn><Btn kind="primary" busy={busy} busyLabel="Removing…" disabled={busy || !reasonOk(why)} onClick={() => void remove()}>Remove it</Btn></>}>
          <Field id="tx-why" label="Why" hint="At least ten characters; the audit trail keeps what it was."><input id="tx-why" className="ctl" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
          {problem ? <ProblemNotice problem={problem} /> : null}
        </Modal>
      ) : null}
    </Panel>
  );
}

/** the electives and every other course held apart, by group */
function Report({ session, view, filters, org }: { session: string; view: SummerElectiveReportView; filters: Record<string, string>; org: OrgOptions }) {
  const go = useQueryNav();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const group = (view.group || "ALL") as (typeof ELECTIVE_GROUPS)[number];
  const rows = view.rows.map((r) => electiveReportRow(r as unknown as Record<string, unknown>));
  function nav(patch: Record<string, string>) {
    const next: Record<string, string> = { ...filters, ...patch };
    for (const k of Object.keys(next)) if (!next[k]) delete next[k];
    go(deskHref(session, "electives", next));
  }
  const filtered = Object.keys(filters).some((k) => filters[k] && k !== "group");
  const num0 = (n: number) => <span className="tnum">{n.toLocaleString()}</span>;
  const total = group !== "ALL" && rows.length > 1;
  const sum = (k: Parameters<typeof electiveReportTotal>[1]) => electiveReportTotal(rows, k);
  // by course a student holding three courses is in three rows: the students are counted once in each, and not added up
  const people = (k: Parameters<typeof electiveReportTotal>[1]) => (group === "COURSE" ? <span key={`pp${k}`} className="sub2">—</span> : num0(sum(k)));
  const line = scopeLine(view.scope);
  async function download() {
    setBusy(true);
    setProblem(null);
    try {
      const qs = new URLSearchParams({ ...filters, group }).toString();
      const p = await saveFile(`/summer/${sessionPath(session)}/electives/report/export?${qs}`, `summer-${session.replace("/", "-")}-electives.csv`, `Summer Semester ${session}: elective report exported`);
      if (p) { setProblem(p); notifyProblem(p); return; }
      notify("The report is downloaded");
    } finally {
      setBusy(false);
    }
  }
  const label = (r: (typeof rows)[number]) => (group === "ALL" ? "All students" : r.groupName ?? r.groupCode ?? "—");
  return (
    <Panel title="Electives and other courses, apart" right={ELECTIVE_GROUP_WORD[group]}>
      <PBody>
        <Tabs label="Group the figures by" value={group} onChange={(g) => nav({ group: g === "ALL" ? "" : g })} items={ELECTIVE_GROUPS.map((g) => ({ id: g, label: ELECTIVE_GROUP_WORD[g] }))} />
        <form className="filterbar mt-1" onSubmit={(e) => e.preventDefault()}>
          <div className="row" style={{ width: "100%" }}>
            <OrgFilters idp="ev" filters={filters} onChange={(p) => nav(p)} org={org} />
            <div className="row row--tight" style={{ alignSelf: "flex-end" }}>
              {filtered ? <Btn kind="ghost" onClick={() => go(deskHref(session, "electives", group === "ALL" ? {} : { group }))}>Clear</Btn> : null}
              <Btn kind="ghost" busy={busy} busyLabel="Preparing…" disabled={busy || !rows.length} onClick={() => void download()}>Download CSV</Btn>
            </div>
          </div>
        </form>
        {line ? <Note kind="info" title="Your office's own figures">{line}</Note> : null}
        {problem ? <ProblemNotice problem={problem} /> : null}
        <div className="sub2 mt-1">Live courses only: a course taken back or decided against is not counted. Registered is a course paid for and entered on the Summer registration. Compulsory means every course that is not an elective: owed, authorised, or chosen from the programme&rsquo;s structure.</div>
      </PBody>
      {rows.length === 0 ? <PBody><div className="sub2">No student has selected a Summer course within these filters.</div></PBody> : (
        <>
          <DTable pageSize={0} title={`Summer Semester ${session}: electives`}
            cols={[group === "ALL" ? "All students" : ELECTIVE_GROUP_WORD[group].replace("By ", ""), "Students selecting|num", "With electives|num", "With compulsory|num", "Elective courses|num", "Elective units|num", "Registered|num", "Registered units|num", "Fees paid|num", "Fees owed|num"]}
            rows={rows.map((r, i) => [
              <b key={`g${i}`}>{label(r)}</b>, num0(r.studentsSelecting), num0(r.studentsElectives), num0(r.studentsOther), num0(r.electiveCourses), num0(r.electiveUnits), num0(r.electiveRegisteredCourses),
              num0(r.electiveRegisteredUnits), <span key={`p${i}`} className="tnum">{naira(r.electiveFeesPaid)}</span>, <span key={`d${i}`} className="tnum">{naira(r.electiveFeesDue)}</span>,
            ])}
            foot={total ? ["Total", people("studentsSelecting"), people("studentsElectives"), people("studentsOther"), num0(sum("electiveCourses")), num0(sum("electiveUnits")), num0(sum("electiveRegisteredCourses")),
              num0(sum("electiveRegisteredUnits")), <span key="tp" className="tnum">{naira(sum("electiveFeesPaid"))}</span>, <span key="td" className="tnum">{naira(sum("electiveFeesDue"))}</span>] : undefined} />
          <PBody><h3 className="t-md b700" style={{ margin: 0 }}>Compulsory courses</h3></PBody>
          <DTable pageSize={0} title={`Summer Semester ${session}: compulsory courses`}
            cols={[group === "ALL" ? "All students" : ELECTIVE_GROUP_WORD[group].replace("By ", ""), "Courses|num", "Units|num", "Registered|num", "Registered units|num", "Fees paid|num", "Fees owed|num"]}
            rows={rows.map((r, i) => [
              <b key={`g${i}`}>{label(r)}</b>, num0(r.otherCourses), num0(r.otherUnits), num0(r.otherRegisteredCourses), num0(r.otherRegisteredUnits),
              <span key={`p${i}`} className="tnum">{naira(r.otherFeesPaid)}</span>, <span key={`d${i}`} className="tnum">{naira(r.otherFeesDue)}</span>,
            ])}
            foot={total ? ["Total", num0(sum("otherCourses")), num0(sum("otherUnits")), num0(sum("otherRegisteredCourses")), num0(sum("otherRegisteredUnits")),
              <span key="tp" className="tnum">{naira(sum("otherFeesPaid"))}</span>, <span key="td" className="tnum">{naira(sum("otherFeesDue"))}</span>] : undefined} />
        </>
      )}
      <PBody><div className="sub2">The students who selected electives are listed, with each selection, on the <Link href={deskHref(session, "review", { basis: "ELECTIVE", state: "ANY" })}>Verification tab with Basis set to Elective</Link>. An elective is confirmed when it is selected, so it is not in the default Pending list. {group === "COURSE" ? "By course, a student is counted in each course they hold, so the student columns are not added up." : ""}</div></PBody>
    </Panel>
  );
}

export function SummerElectives({ session, controls, requirements, report, filters, org, maySet }: {
  session: string; controls: SummerElectiveControls; requirements: SummerTceRequirement[]; report: SummerElectiveReportView; filters: Record<string, string>; org: OrgOptions; maySet: boolean;
}) {
  const router = useRouter();
  const refresh = () => router.refresh();
  return (
    <>
      <Settings key={`s-${session}-${controls.period?.electives_open}-${controls.period?.max_units ?? "none"}`} session={session} controls={controls} maySet={maySet} onDone={refresh} />
      <Offered key={`o-${session}`} session={session} programmes={controls.programmes ?? []} rulesKey={controls.rules.map((r) => `${r.id}${r.withdrawn_at ? "w" : ""}`).join(",")} />
      <Rules key={`r-${session}`} session={session} controls={controls} org={org} maySet={maySet} onDone={refresh} />
      <Requirements requirements={requirements} programmes={controls.programmes ?? []} maySet={maySet} onDone={refresh} />
      <Report session={session} view={report} filters={filters} org={org} />
    </>
  );
}
