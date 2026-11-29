"use client";

/** V789 · one completed transfer's carry-over clearance: the transfer, the facts recorded (the ground with its Senate or committee
 *  reference, the step-down and its basis), the record of the ground with a preview first, the former department's carry-overs with each
 *  one's verdict and the officer's corrections, what later results brought in, the effects on registration, what the student owes now,
 *  the Director of ICT's requests and the history. The server decides every clearance and refuses what an office may not do; the page
 *  only offers what the office may ask for. Results, grades and CGPA are never changed here. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Btn, KvGrid, LinkBtn, Note, Panel, PBody, Pil, Two } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { day } from "@/lib/format";
import { roleLabel } from "@/lib/offices";
import { shownCode } from "@/lib/course-code";
import { evidenceWord } from "@/lib/summer";
import type { Problem } from "@/lib/api";
import {
  ACT_WORD, APPROVAL_WORD, BASIS_WORD, DOCUMENT_LEVELS, EXCLUSION_WORD, GROUND_WORD, LEVEL_BASIS_WORD, REQUEST_ACTION_WORD, REQUEST_STATE_WORD,
  SEMESTER_BASIS_WORD, SOURCE_WORD, STATE_KIND, STATE_WORD, VERDICT_KIND, VIA_WORD,
  carryForwardOf, classifyBody, classifyProblems, classifyStart, correctionWords, decisionWords, draftCount, lineActs, lineStateWords, mayOf, owedWithoutLine,
  periodWords, refusalParts, semesterWords, stateWords, stepDownChoices, sweepWords, verdictWords,
  type ClassifyForm, type ClearanceAnswer, type ClearanceDetailView, type ClearanceFacts, type ClearanceLine, type ClearanceRequest, type FoundLine,
  type Ground, type PreviewAnswer, type RequestAction, type SweepAnswer,
} from "@/lib/transfer-clearance";
import { post } from "../clearanceApi";
import { DecideDialog, WithdrawDialog } from "../RequestDialogs";

const reasonOk = (s: string) => s.trim().length >= 10;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const codeOf = (l: { course_code: string; shown_code?: string | null }) => l.shown_code || shownCode(l.course_code);
const byWhom = (name: string | null | undefined, office: string | null | undefined, system = "The system") =>
  `${name ?? system}${office ? ` (${roleLabel(office)})` : ""}`;

/** an act that needs a reason: a course cleared or restored, the clearance revoked or carried forward, or a correction asked for */
type Doing =
  | { kind: "clear"; code: string; line: ClearanceLine | null }
  | { kind: "restore"; code: string }
  | { kind: "revoke" }
  | { kind: "carry" }
  | { kind: "ask"; action: RequestAction; code: string | null };

function doingWords(d: Doing, c: ClearanceFacts): { title: string; effect: string; button: string; urgent: boolean; label: string } {
  const programme = carryForwardOf(c).programme;
  switch (d.kind) {
    case "clear": return { title: `Clear ${shownCode(d.code)}`, effect: correctionWords("CLEAR", d.code, d.line), button: "Clear", urgent: false, label: "Why it is cleared" };
    case "restore": return { title: `Restore the obligation of ${shownCode(d.code)}`, effect: correctionWords("RESTORE", d.code), button: "Restore the obligation", urgent: true, label: "Why it is owed again" };
    case "revoke": return {
      title: `Revoke ${c.ref}`, button: "Revoke", urgent: true, label: "Why it is revoked",
      effect: "Every course this clearance cleared is owed by the student again, placed on their next registration. The transfer, the results and the history are kept, and the ground can be recorded again.",
    };
    case "carry": return {
      title: `Carry forward to ${programme}`, button: "Carry forward", urgent: false, label: "Why it is carried forward",
      effect: `The cleared courses stay cleared on ${programme}. Check the courses marked Required by the current programme afterwards.`,
    };
    default: return {
      title: `${REQUEST_ACTION_WORD[d.action]}${d.code ? ` · ${shownCode(d.code)}` : ""}`, button: "Ask", urgent: false, label: "Why it is asked",
      effect: "The Academic Office, the Registrar or the Deputy Registrar decides. Nothing changes on the clearance until then.",
    };
  }
}

/** the dialog of an act with a reason: what it does said first, the reason (ten characters or more, kept on the record), then the act */
function DoingDialog({ d, c, onClose, onDone }: { d: Doing; c: ClearanceFacts; onClose: () => void; onDone: (words: string) => void }) {
  const w = doingWords(d, c);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  async function run() {
    setBusy(true);
    setProblem(null);
    const why = reason.trim();
    try {
      const enc = (s: string) => encodeURIComponent(s);
      const x = d.kind === "clear" ? await post<{ addedLine?: boolean; draftEntriesRemoved?: number }>(`/${c.id}/courses/${enc(d.code)}/clear`, { reason: why }, `${c.ref}: ${shownCode(d.code)} cleared - ${why}`)
        : d.kind === "restore" ? await post(`/${c.id}/courses/${enc(d.code)}/restore`, { reason: why }, `${c.ref}: ${shownCode(d.code)} owed again - ${why}`)
        : d.kind === "revoke" ? await post(`/${c.id}/revoke`, { reason: why }, `${c.ref} revoked - ${why}`)
        : d.kind === "carry" ? await post<ClearanceAnswer>(`/${c.id}/carry-forward`, { reason: why }, `${c.ref} carried forward - ${why}`)
        : await post<{ ref: string }>(`/${c.id}/requests`, { action: d.action, courseCode: d.code, reason: why },
          `${c.ref}: ${REQUEST_ACTION_WORD[d.action]}${d.code ? ` ${shownCode(d.code)}` : ""} asked for - ${why}`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "That was not done"); return; }
      const a = (x.data ?? {}) as ClearanceAnswer & { ref?: string; draftEntriesRemoved?: number };
      onDone(d.kind === "clear" ? `${shownCode(d.code)} cleared${a.draftEntriesRemoved ? `; taken off ${plural(a.draftEntriesRemoved, "draft registration")}` : ""}`
        : d.kind === "restore" ? `${shownCode(d.code)} is owed again`
        : d.kind === "revoke" ? `${c.ref} revoked`
        : d.kind === "carry" ? `${c.ref} carried forward${a.requiredNow?.length ? `; ${plural(a.requiredNow.length, "course")} required by the current programme: check ${a.requiredNow.length === 1 ? "it" : "them"}` : ""}`
        : `${a.ref ?? "The request"} asked for`);
    } finally { setBusy(false); }
  }
  return (
    <Modal title={w.title} sub={`${c.ref} · ${c.student_name}`} onClose={onClose}
      foot={<>
        <Btn kind="ghost" disabled={busy} onClick={onClose}>Cancel</Btn><span className="grow" />
        <Btn kind={w.urgent ? "urgent" : "primary"} busy={busy} busyLabel="Working…" disabled={busy || !reasonOk(reason)} onClick={() => void run()}>{w.button}</Btn>
      </>}>
      <Note kind={w.urgent ? "bad" : "info"} title={w.effect} />
      <Field id="tcl-act-reason" label={w.label} required hint={`Ten characters or more; kept on the clearance's history. ${reason.trim().length} so far.`}>
        <textarea id="tcl-act-reason" className="ctl" rows={3} maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {problem ? <ProblemNotice problem={problem} /> : null}
    </Modal>
  );
}

/** a line found (C6's row, in a preview or found since): the course, its failures and its verdict */
function foundRows(lines: FoundLine[]) {
  return lines.map((l) => [
    <span key="c" className="tnum b600">{shownCode(l.course_code)}{l.code_as_taken && l.code_as_taken !== l.course_code ? <span className="blk sub2">as taken: {l.code_as_taken}</span> : null}</span>,
    <span key="t">{l.title}</span>,
    <span key="u" className="tnum">{l.units ?? "—"}</span>,
    <span key="f">{periodWords(l.first_session, l.first_semester)}</span>,
    <span key="l">{periodWords(l.last_session, l.last_semester)}{l.attempts > 1 ? <span className="blk sub2">{plural(l.attempts, "attempt")}</span> : null}</span>,
    <span key="v"><Pil kind={VERDICT_KIND[l.verdict] ?? "grey"}>{verdictWords(l)}</Pil>{l.alreadyLine ? <span className="blk sub2">Already listed</span> : null}</span>,
    <span key="b" className="sub2">{l.basis ? BASIS_WORD[l.basis] ?? l.basis : "—"}</span>,
  ]);
}
const FOUND_COLS = ["Course", "Title", "Units|num", "First failed", "Last failed", "Verdict", "Basis"];

/** the record of the ground (A3, then A4): the ground, the reference and the note, where the step-down comes from, the effective period;
 *  "Record" is offered only after a preview of the form as it stands, with nothing refused, and sends the state the officer read */
function ClassifyPanel({ view, sessions, onDone }: { view: ClearanceDetailView; sessions: string[]; onDone: (a: ClearanceAnswer) => void }) {
  const c = view.clearance;
  const choices = stepDownChoices(c);
  const [form, setForm] = useState<ClassifyForm>(() => classifyStart(c));
  const [preview, setPreview] = useState<{ key: string; answer: PreviewAnswer } | null>(null);
  const [busy, setBusy] = useState<"preview" | "record" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const set = (patch: Partial<ClassifyForm>) => setForm((f) => ({ ...f, ...patch }));
  const body = classifyBody(form);
  const key = JSON.stringify(body);
  const problems = classifyProblems(form);
  const fresh = preview && preview.key === key ? preview.answer : null;
  const refusal = fresh ? refusalParts(fresh.refusal) : null;
  const canRecord = !!fresh && !fresh.refusal && problems.length === 0;
  const linkable = view.level_decisions.filter((d) => d.linkable);
  const periodOptions = sessions.includes(c.effective_session) ? sessions : [c.effective_session, ...sessions];

  async function runPreview() {
    setBusy("preview");
    setProblem(null);
    try {
      const x = await post<PreviewAnswer>(`/${c.id}/preview`, body, `${c.ref}: the record of the ground previewed`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "The preview did not run"); return; }
      setPreview({ key, answer: x.data });
    } finally { setBusy(null); }
  }
  async function record() {
    setBusy("record");
    setProblem(null);
    try {
      const x = await post<ClearanceAnswer>(`/${c.id}/classify`, { ...body, expectedState: c.state },
        `${c.ref}: ground recorded (${form.ground === "UNDERPERFORMANCE" ? `for academic underperformance, ${form.reference.trim()}` : "not for academic underperformance"}) - ${form.note.trim()}`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "The ground was not recorded"); return; }
      // the state has moved on: a further record is previewed again against it
      setPreview(null);
      onDone(x.data);
    } finally { setBusy(null); }
  }

  return (
    <Panel title="Record the ground" right={STATE_WORD[c.state] ? `Now: ${stateWords(c)}` : undefined}>
      <PBody>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="eyebrow mb-1">Ground <span className="req" aria-hidden="true">*</span></legend>
          {(["UNDERPERFORMANCE", "OTHER"] as Ground[]).map((g) => (
            <label key={g} className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
              <input type="radio" name="tcl-ground" checked={form.ground === g} onChange={() => set({ ground: g })} />
              <span>{GROUND_WORD[g]}</span>
            </label>
          ))}
        </fieldset>
        <div className="row mt-2" style={{ flexWrap: "wrap", gap: "var(--s-3)", alignItems: "flex-start" }}>
          <Field id="tcl-ref" label="Senate or committee reference" required={form.ground === "UNDERPERFORMANCE"} style={{ flex: "1 1 220px" }}
            hint={form.ground === "UNDERPERFORMANCE" ? "The minute or memo that approved the transfer for academic underperformance" : "Optional for another ground"}>
            <input id="tcl-ref" className="ctl" value={form.reference} maxLength={120} onChange={(e) => set({ reference: e.target.value })} placeholder="e.g. SEN/2026/14" />
          </Field>
          <Field id="tcl-note" label="Note" required style={{ flex: "2 1 320px" }} hint={`Ten characters or more; kept on the clearance's history. ${form.note.trim().length} so far.`}>
            <textarea id="tcl-note" className="ctl" rows={2} maxLength={600} value={form.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>

        {form.ground === "UNDERPERFORMANCE" ? (
          <fieldset className="field mt-2" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="eyebrow mb-1">Step-down</legend>
            {choices.record ? (
              <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
                <input type="radio" name="tcl-source" checked={form.source === "record"} onChange={() => set({ source: "record" })} />
                <span>As the transfer record shows <span className="tnum b600">({c.from_level} → {c.to_level})</span></span>
              </label>
            ) : (
              <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
                <input type="radio" name="tcl-source" checked={form.source === ""} onChange={() => set({ source: "" })} />
                <span>Not stated yet <span className="sub2">(nothing is cleared until the step-down is recorded)</span></span>
              </label>
            )}
            <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
              <input type="radio" name="tcl-source" checked={form.source === "decision"} onChange={() => set({ source: "decision" })} />
              <span>A level decision</span>
            </label>
            {form.source === "decision" ? (
              <div style={{ marginLeft: 26 }}>
                <Field id="tcl-decision" label="The level decision" required hint={linkable.length ? "A step-down for weak results made on the level desk" : "No level decision of this student can be linked"}>
                  <select id="tcl-decision" className="ctl" value={form.decisionId} onChange={(e) => set({ decisionId: e.target.value })}>
                    <option value="">Choose…</option>
                    {view.level_decisions.map((d) => (
                      <option key={d.decision_id} value={d.decision_id} disabled={!d.linkable}>
                        {decisionWords(d, day)}{!d.linkable && d.why_not ? ` — ${d.why_not}` : ""}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            ) : null}
            {choices.document ? (
              <>
                <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
                  <input type="radio" name="tcl-source" checked={form.source === "document"} onChange={() => set({ source: "document" })} />
                  <span>Levels in the approval document</span>
                </label>
                {form.source === "document" ? (
                  <div style={{ marginLeft: 26 }}>
                    <div className="row" style={{ flexWrap: "wrap", gap: "var(--s-3)" }}>
                      <Field id="tcl-prev" label="Level before the transfer" required style={{ flex: "0 1 170px" }}>
                        <select id="tcl-prev" className="ctl" value={form.previous} onChange={(e) => set({ previous: e.target.value })}>
                          <option value="">Choose…</option>
                          {DOCUMENT_LEVELS.map((l) => <option key={l} value={String(l)}>{l} Level</option>)}
                        </select>
                      </Field>
                      <Field id="tcl-next" label="New level" required style={{ flex: "0 1 170px" }}>
                        <select id="tcl-next" className="ctl" value={form.next} onChange={(e) => set({ next: e.target.value })}>
                          <option value="">Choose…</option>
                          {DOCUMENT_LEVELS.map((l) => <option key={l} value={String(l)}>{l} Level</option>)}
                        </select>
                      </Field>
                    </div>
                    <div className="sub2">On this record: <span className="tnum">{c.from_level ?? "—"} → {c.to_level ?? "—"}</span>. Levels on this record are those on the day it
                      was recorded; state the levels in the approval.</div>
                  </div>
                ) : null}
              </>
            ) : null}
          </fieldset>
        ) : null}

        <fieldset className="field mt-2" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="eyebrow mb-1">Effective period</legend>
          <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
            <input type="radio" name="tcl-period" checked={!form.period} onChange={() => set({ period: false, session: c.effective_session, semester: String(c.effective_semester) })} />
            <span>Leave as it is: <b>{periodWords(c.effective_session, c.effective_semester)}</b> <span className="sub2">({SEMESTER_BASIS_WORD[c.semester_basis] ?? c.semester_basis})</span></span>
          </label>
          <label className="row row--tight" style={{ gap: 8, alignItems: "center" }}>
            <input type="radio" name="tcl-period" checked={form.period} onChange={() => set({ period: true })} />
            <span>The transfer took effect in another period</span>
          </label>
          {form.period ? (
            <div className="row" style={{ marginLeft: 26, flexWrap: "wrap", gap: "var(--s-3)" }}>
              <Field id="tcl-psession" label="Session" required style={{ flex: "0 1 160px" }}>
                <select id="tcl-psession" className="ctl" value={form.session} onChange={(e) => set({ session: e.target.value })}>
                  {periodOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field id="tcl-psemester" label="Semester" required style={{ flex: "0 1 170px" }}>
                <select id="tcl-psemester" className="ctl" value={form.semester} onChange={(e) => set({ semester: e.target.value })}>
                  <option value="">Choose…</option>
                  <option value="1">First semester</option>
                  <option value="2">Second semester</option>
                </select>
              </Field>
            </div>
          ) : null}
        </fieldset>

        {problems.length ? (
          <ul className="list sub2 mt-2">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
        ) : null}
        <div className="row mt-2" style={{ gap: "var(--s-2)", flexWrap: "wrap" }}>
          <Btn kind="ghost" busy={busy === "preview"} busyLabel="Previewing…" disabled={busy !== null || problems.length > 0} onClick={() => void runPreview()}>Preview</Btn>
          <Btn kind="primary" busy={busy === "record"} busyLabel="Recording…" disabled={busy !== null || !canRecord} onClick={() => void record()}>Record</Btn>
          {preview && !fresh ? <span className="sub2" style={{ alignSelf: "center" }}>The form changed since the preview: preview it again before recording.</span> : null}
          {!preview ? <span className="sub2" style={{ alignSelf: "center" }}>Preview first: it shows what the record would do, and writes nothing.</span> : null}
        </div>
        {problem ? <ProblemNotice problem={problem} /> : null}
      </PBody>

      {fresh ? (
        <PBody>
          {refusal ? (
            <Note kind="bad" title="This would be refused">{refusal.words}{refusal.code ? <span className="sub2"> ({refusal.code})</span> : null}</Note>
          ) : (
            <Note kind={fresh.stateWouldBe === "CLEARED" ? "ok" : "info"} title={`It would be: ${fresh.stateWouldBe ? STATE_WORD[fresh.stateWouldBe] ?? fresh.stateWouldBe : "—"}`}>
              {fresh.level?.basis ? <>Step-down: {LEVEL_BASIS_WORD[fresh.level.basis]}, <span className="tnum">{fresh.level.previous ?? "—"} → {fresh.level.new ?? "—"}</span>. </> : <>No step-down would be recorded. </>}
              {fresh.effective ? <>Effective from {periodWords(fresh.effective.session, fresh.effective.semester)} ({SEMESTER_BASIS_WORD[fresh.effective.basis] ?? fresh.effective.basis}). </> : null}
              {fresh.stateWouldBe === "CLEARED" ? `${plural(fresh.lines.filter((l) => l.verdict === "CLEARED").length, "course")} would be cleared.` : null}
            </Note>
          )}
          {fresh.lines.length ? <DTable pageSize={0} noPrint cols={FOUND_COLS} rows={foundRows(fresh.lines)} />
            : <div className="sub2">No carry-over of the former department is found for this period.</div>}
        </PBody>
      ) : null}
    </Panel>
  );
}

export function ClearanceDetail({ view, office, actorId, sessions }: { view: ClearanceDetailView; office: string | null; actorId: string | null; sessions: string[] }) {
  const router = useRouter();
  const c = view.clearance;
  // the server's answer says what this office may do; the office's own sets stand in where it says nothing
  const may = { ...mayOf(office), ...(view.may ?? {}) };
  const graduated = c.student_status === "GRADUATED";
  const live = c.state === "CLEARED" && c.in_force;
  const carried = !!c.carried_at;
  // C22: carried forward to the programme the student is on now — never offered while it is the former programme (TCL_CARRY_FORWARD)
  const carry = carryForwardOf(c);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [deciding, setDeciding] = useState<{ r: ClearanceRequest; approve: boolean } | null>(null);
  const [withdrawing, setWithdrawing] = useState<ClearanceRequest | null>(null);
  const [recorded, setRecorded] = useState<ClearanceAnswer | null>(null);
  const [sweep, setSweep] = useState<SweepAnswer | null>(null);
  const [sweeping, setSweeping] = useState<"dry" | "apply" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const decision = c.level_decision_id ? view.level_decisions.find((d) => d.decision_id === c.level_decision_id) ?? null : null;
  const withoutLine = live ? owedWithoutLine(view) : [];
  const requestRef = (id: string | null) => (id ? view.requests.find((r) => r.id === id)?.ref ?? null : null);
  const classifiable = may.classify && !c.exclusion && !(graduated && c.state === "CLEARED");
  const drafts = draftCount(view.impacts?.draft_entries);
  const registered = view.impacts?.registered_entries ?? [];
  const summer = view.impacts?.summer_selections ?? [];

  async function recheck(dryRun: boolean) {
    setSweeping(dryRun ? "dry" : "apply");
    setProblem(null);
    try {
      const x = await post<SweepAnswer>("/sweep", { dryRun, studentId: c.student_id },
        `${c.ref}: re-check of ${c.student_name}${dryRun ? " (dry run)" : " applied"}`);
      if (!x.ok) { setProblem(x.problem); notifyProblem(x.problem, "The re-check did not run"); return; }
      setSweep(x.data);
      if (!dryRun) { notify(`Re-check done: ${sweepWords(x.data)}`); router.refresh(); }
    } finally { setSweeping(null); }
  }

  const lines = view.lines;
  return (
    <>
      <div className="row" style={{ alignItems: "center", gap: "var(--s-2)", flexWrap: "wrap" }}>
        <LinkBtn kind="ghost" href="/transfer-clearance">Back to the desk</LinkBtn>
        <span className="grow" />
        <Pil kind={c.state === "CLEARED" && !c.in_force ? "grey" : STATE_KIND[c.state] ?? "grey"}>{stateWords(c)}</Pil>
      </div>

      {graduated ? <Note kind="info" title="Graduated: this clearance is kept as it was when the student graduated">Nothing on it is changed now; it is read as it stands.</Note> : null}
      {problem ? <ProblemNotice problem={problem} /> : null}
      {recorded ? (
        <Note kind={recorded.state === "CLEARED" ? "ok" : "info"} title={recorded.alreadyDone ? "Nothing changed: this is what is recorded already" : `Recorded: ${recorded.state ? STATE_WORD[recorded.state] ?? recorded.state : "—"}`}
          action={<Btn kind="ghost" onClick={() => setRecorded(null)}>Close</Btn>}>
          {recorded.cleared ?? 0} cleared, {recorded.kept ?? 0} still owed, {recorded.review ?? 0} for review
          {recorded.draftEntriesRemoved ? `; taken off ${plural(recorded.draftEntriesRemoved, "draft registration")}` : ""}
          {recorded.summerFlagged ? `; ${plural(recorded.summerFlagged, "Summer selection")} flagged for the Academic Office` : ""}
          {recorded.told ? "; the student is told" : ""}.
        </Note>
      ) : null}

      <Panel title="The transfer" right={<span className="tnum">{c.ref}</span>}>
        <PBody>
          <KvGrid cls="grid--3" pairs={[
            ["Student", <Two key="s" a={c.student_name} b={<span className="tnum">{c.matric_no ?? "—"}</span>} />],
            ["Transfer", <Two key="t" a={SOURCE_WORD[c.source_kind] ?? c.source_kind} b={<span className="tnum">{c.source_ref}</span>} />],
            ["Approval", <Two key="a" a={`${APPROVAL_WORD[c.approval_status] ?? c.approval_status} on ${day(c.approved_on ?? c.approved_at)}`}
              b={byWhom(c.approved_by_name, c.approved_office, "—")} />],
            ["Former", <Two key="f" a={c.from_programme_name ?? c.from_programme} b={[c.from_dept_name ?? c.from_dept, c.from_faculty_name ?? c.from_faculty].filter(Boolean).join(" · ") || "—"} />],
            ["New", <Two key="n" a={c.to_programme_name ?? c.to_programme}
              b={<>{[c.to_dept_name ?? c.to_dept, c.to_faculty_name ?? c.to_faculty].filter(Boolean).join(" · ") || "—"}
                {carried ? <span className="blk">Carried forward on {day(c.carried_at)} from the transfer&rsquo;s {c.transfer_to_programme}</span> : null}</>} />],
            ["Levels on the record", <Two key="l" a={<span className="tnum">{c.from_level ?? "—"} → {c.to_level ?? "—"}</span>}
              b={c.recorded_late || c.source_kind === "RESTORE" ? "As on the day it was recorded: not a step-down by itself" : "As the transfer placed the student"} />],
            ["Effective", <Two key="e" a={periodWords(c.effective_session, c.effective_semester)} b={SEMESTER_BASIS_WORD[c.semester_basis] ?? c.semester_basis} />],
            ["The transfer's reason", c.transfer_reason ?? (typeof view.transfer?.transfer_reason === "string" ? view.transfer.transfer_reason : null) ?? "—"],
          ]} />
        </PBody>
      </Panel>

      <Panel title="Recorded facts">
        <PBody>
          <KvGrid cls="grid--2" pairs={[
            ["Ground", c.ground ? (
              <span key="g"><b>{GROUND_WORD[c.ground] ?? c.ground}</b>{c.ground_reference ? <> · <span className="tnum">{c.ground_reference}</span></> : null}
                {c.ground_note ? <span className="blk">{c.ground_note}</span> : null}
                <span className="blk sub2">Recorded by {byWhom(c.classified_by_name, c.classified_office)} on {day(c.classified_at)}{c.ground_via ? ` · ${VIA_WORD[c.ground_via as keyof typeof VIA_WORD] ?? c.ground_via}` : ""}</span></span>
            ) : "Not recorded"],
            ["Step-down", c.level_basis && c.previous_level != null && c.new_level != null ? (
              <span key="d"><b>{LEVEL_BASIS_WORD[c.level_basis]}</b> · <span className="tnum">{c.previous_level} → {c.new_level}</span>
                {decision ? <span className="blk sub2">{decisionWords(decision, day)}</span> : null}</span>
            ) : "Not recorded"],
            ...(c.applied_at ? [["Cleared", `${day(c.applied_at)}${c.applied_via ? ` · ${VIA_WORD[c.applied_via as keyof typeof VIA_WORD] ?? c.applied_via}` : ""}`] as [string, string]] : []),
            ...(c.revoked_at ? [["Revoked", `${day(c.revoked_at)} · ${roleLabel(c.revoked_office)}${c.revoked_reason ? `: ${c.revoked_reason}` : ""}`] as [string, string]] : []),
            ...(c.carried_at ? [["Carried forward", `${day(c.carried_at)} · ${roleLabel(c.carried_office)}${c.carried_reason ? `: ${c.carried_reason}` : ""}`] as [string, string]] : []),
          ]} />
          {c.state === "NOT_ELIGIBLE" && c.exclusion ? <Note kind="info" title={`Not cleared by this rule: ${EXCLUSION_WORD[c.exclusion] ?? c.exclusion}`}>Nothing is recorded on it: the rule does not apply to this transfer.</Note> : null}
          {c.state === "REVIEW" && c.review_reason ? <Note kind="info" title={stateWords(c)}>Record the facts again below, or correct the courses, once the transfer is looked at.</Note> : null}
        </PBody>
        {may.request && !graduated ? (
          <PBody>
            <div className="row" style={{ gap: "var(--s-2)", flexWrap: "wrap" }}>
              {c.state === "CLEARED" ? <Btn kind="ghost" size="sm" onClick={() => setDoing({ kind: "ask", action: "REVOKE", code: null })}>Ask for a revocation</Btn> : null}
              <Btn kind="ghost" size="sm" onClick={() => setDoing({ kind: "ask", action: "LOOK_AGAIN", code: null })}>Ask an officer to look again</Btn>
            </div>
          </PBody>
        ) : null}
        {may.correct && c.state === "CLEARED" && !graduated ? (
          <PBody>
            <div className="row" style={{ gap: "var(--s-2)", flexWrap: "wrap", alignItems: "center" }}>
              <Btn kind="urgent" size="sm" onClick={() => setDoing({ kind: "revoke" })}>Revoke the clearance</Btn>
              <span className="sub2">Every course it cleared is owed again; the ground can be recorded again afterwards.</span>
            </div>
          </PBody>
        ) : null}
      </Panel>

      {classifiable ? <ClassifyPanel view={view} sessions={sessions} onDone={(a) => { setRecorded(a); notify(`${c.ref}: ${a.alreadyDone ? "nothing changed" : `recorded, ${a.state ? STATE_WORD[a.state] ?? a.state : ""}`}`); router.refresh(); }} /> : null}

      <Panel title="Former-department carry-overs" right={lines.length ? plural(lines.length, "course") : undefined}>
        {lines.length ? (
          <DTable pageSize={0} title="Former-department carry-overs"
            cols={["Course", "Title", "Units|num", "First failed", "Last failed", "Verdict", "Basis", "Cleared", "Standing", ...(live && !graduated && (may.correct || may.request) ? ["|mid"] : [])]}
            rows={lines.map((l) => {
              const acts = lineActs(l, { live, graduated, may });
              const state = lineStateWords(l, carried);
              return [
                <span key="c" className="tnum b600">{codeOf(l)}{l.code_as_taken && l.code_as_taken !== l.course_code ? <span className="blk sub2">as taken: {l.code_as_taken}</span> : null}</span>,
                <span key="t">{l.title}</span>,
                <span key="u" className="tnum">{l.units ?? "—"}</span>,
                <span key="f">{periodWords(l.first_session, l.first_semester)}</span>,
                <span key="l">{periodWords(l.last_session, l.last_semester)}{l.attempts > 1 ? <span className="blk sub2">{plural(l.attempts, "attempt")}</span> : null}</span>,
                <Pil key="v" kind={VERDICT_KIND[l.verdict] ?? "grey"}>{verdictWords({ ...l, standing: true, undone: false })}</Pil>,
                <span key="b" className="sub2">{l.basis ? BASIS_WORD[l.basis] ?? l.basis : "—"}</span>,
                <span key="d" className="sub2">{l.cleared_at ? <>{day(l.cleared_at)}<span className="blk">{byWhom(l.cleared_by_name, l.cleared_office)}</span></> : "—"}</span>,
                <span key="s">{state ? <Pil kind={l.undone_at ? "bad" : l.standing ? "info" : "grey"}>{state}</Pil> : <span className="sub2">Standing</span>}
                  {l.undone_at ? <span className="blk sub2">{day(l.undone_at)} · {byWhom(l.undone_by_name, l.undone_office)}</span> : null}</span>,
                ...(live && !graduated && (may.correct || may.request) ? [
                  <span key="x" className="row row--inline row--tight">
                    {acts.clear ? <Btn kind="primary" size="sm" onClick={() => setDoing({ kind: "clear", code: l.course_code, line: l })}>Clear</Btn> : null}
                    {acts.restore ? <Btn kind="ghost" size="sm" onClick={() => setDoing({ kind: "restore", code: l.course_code })}>Restore the obligation</Btn> : null}
                    {acts.ask ? <Btn kind="ghost" size="sm" onClick={() => setDoing({ kind: "ask", action: acts.ask as RequestAction, code: l.course_code })}>Ask for a correction</Btn> : null}
                  </span>,
                ] : []),
              ];
            })} texts={lines.map((l) => `${l.course_code} ${codeOf(l)} ${l.code_as_taken ?? ""} ${l.title}`)} />
        ) : (
          <PBody><div className="sub2">{c.state === "CLEARED" ? "No carry-over of the former department was found." : "The courses are listed once the clearance applies: the ground and the step-down recorded."}</div></PBody>
        )}
        {graduated ? null : live ? (
          <PBody><div className="sub2">A course cleared here is not asked of the student again, wherever carry-overs are counted (registration, the Summer, graduation). Its attempts stay on the transcript.</div></PBody>
        ) : null}
      </Panel>

      {live ? (
        <Panel title="Found since the clearance" right={view.found_since.length ? plural(view.found_since.length, "course") : undefined}>
          {view.found_since.length ? (
            <>
              <PBody><div className="sub2">Later results bring these courses in; the hourly re-check adds them to the list above.</div></PBody>
              <DTable pageSize={0} noPrint cols={FOUND_COLS} rows={foundRows(view.found_since)} />
            </>
          ) : <PBody><div className="sub2">Nothing new: every carry-over of the former department is listed above.</div></PBody>}
          {may.recheck ? (
            <PBody>
              <div className="row" style={{ gap: "var(--s-2)", alignItems: "center", flexWrap: "wrap" }}>
                <Btn kind="ghost" size="sm" busy={sweeping === "dry"} busyLabel="Checking…" disabled={sweeping !== null} onClick={() => void recheck(true)}>Re-check this student</Btn>
                <span className="sub2">A dry run first: it says what it would add, and writes nothing until you apply it.</span>
              </div>
              {sweep ? (
                <Note kind={sweep.failed?.length ? "bad" : sweep.dryRun ? "info" : "ok"} title={sweep.dryRun ? "What the re-check would do" : "The re-check is done"}
                  action={<span className="row row--inline row--tight">
                    {sweep.dryRun ? <Btn kind="primary" busy={sweeping === "apply"} busyLabel="Applying…" disabled={sweeping !== null} onClick={() => void recheck(false)}>Apply</Btn> : null}
                    <Btn kind="ghost" disabled={sweeping !== null} onClick={() => setSweep(null)}>Close</Btn>
                  </span>}>
                  {sweepWords(sweep)}.
                  {sweep.failed?.length ? <ul className="list" style={{ marginTop: 4 }}>{sweep.failed.map((f) => <li key={`${f.ref}${f.code}`}><span className="tnum">{f.ref}</span>: {f.words} <span className="sub2">({f.code})</span></li>)}</ul> : null}
                </Note>
              ) : null}
            </PBody>
          ) : null}
          {withoutLine.length && !graduated ? (
            <PBody>
              <div className="eyebrow mb-1">Owed now, not found by the rule</div>
              <div className="sub2 mb-1">Courses the student owes whose every failure lies after the effective period: the rule keeps them, and an officer may clear one.</div>
              <DTable pageSize={0} noPrint cols={["Course", "Title", "Units|num", "Failed in", ...(may.correct || may.request ? ["|mid"] : [])]} rows={withoutLine.map((o) => [
                <span key="c" className="tnum b600">{shownCode(o.course_code)}</span>,
                <span key="t">{o.title}</span>,
                <span key="u" className="tnum">{o.units}</span>,
                <span key="f">{o.failed_in}</span>,
                ...(may.correct || may.request ? [
                  <span key="x" className="row row--inline row--tight">
                    {may.correct ? <Btn kind="primary" size="sm" onClick={() => setDoing({ kind: "clear", code: o.course_code, line: null })}>Clear</Btn> : null}
                    {may.request ? <Btn kind="ghost" size="sm" onClick={() => setDoing({ kind: "ask", action: "CLEAR_COURSE", code: o.course_code })}>Ask for it to be cleared</Btn> : null}
                  </span>,
                ] : []),
              ])} />
            </PBody>
          ) : null}
        </Panel>
      ) : null}

      {carry.offered && may.correct && !graduated ? (
        <Panel title={`Carry forward to ${carry.programme}`}>
          <PBody>
            <div className="row" style={{ gap: "var(--s-2)", alignItems: "center", flexWrap: "wrap" }}>
              <span className="sub2 grow">The student has moved since this transfer, so the clearance is not in force. Carried forward, the courses it cleared stay cleared on
                {" "}{carry.programme}, and the courses that programme requires are marked for you to check.</span>
              <Btn kind="primary" size="sm" onClick={() => setDoing({ kind: "carry" })}>Carry forward</Btn>
            </div>
          </PBody>
        </Panel>
      ) : c.state === "CLEARED" && !c.in_force && !carry.offered && !graduated ? (
        <Note kind="info" title="Not in force: the student is back on the former programme">
          The courses this transfer cleared are owed again: the student is on {c.from_programme_name ?? c.from_programme} once more, and nothing is carried forward to it.
        </Note>
      ) : null}

      <Panel title="Effects on registration">
        <PBody>
          <KvGrid cls="grid--3" pairs={[
            ["Draft registrations still holding a cleared course", <span key="d" className="tnum">{drafts}</span>],
            ["Still registered", <span key="r" className="tnum">{registered.length}</span>],
            ["Summer selections", <span key="s" className="tnum">{summer.length}</span>],
          ]} />
        </PBody>
        {registered.length ? (
          <PBody>
            <div className="sub2 mb-1">Registered before the clearance; withdraw through Registration corrections if it must go. Graduation waits for its result.</div>
            <DTable pageSize={0} noPrint cols={["Course", "Session", "Semester", "Registration"]} rows={registered.map((r) => [
              <span key="c" className="tnum b600">{shownCode(r.course_code)}</span>, <span key="s" className="tnum">{r.session}</span>,
              <span key="m">{semesterWords(r.semester)}</span>, <span key="t">{r.status}</span>,
            ])} />
          </PBody>
        ) : null}
        {summer.length ? (
          <PBody>
            <div className="sub2 mb-1">Flagged for the Academic Office on the Summer desk. No money moves here.</div>
            <DTable pageSize={0} noPrint cols={["Course", "Session", "Selection", "Charge", "Evidence", "Flag"]} rows={summer.map((s) => [
              <span key="c" className="tnum b600">{shownCode(s.course_code)}</span>, <span key="s" className="tnum">{s.session}</span>,
              <span key="t">{s.state}</span>, <span key="g">{s.charge_state ?? "—"}</span>, <span key="e">{evidenceWord(s.evidence) || "—"}</span>,
              s.needs_review ? <Pil key="f" kind="warn">For the Office</Pil> : <span key="f" className="sub2">—</span>,
            ])} />
          </PBody>
        ) : null}
      </Panel>

      <Panel title="Owed now" right={view.owed_now.length ? plural(view.owed_now.length, "course") : undefined}>
        {view.owed_now.length ? (
          <DTable pageSize={0} noPrint cols={["Course", "Title", "Units|num", "Failed in"]} rows={view.owed_now.map((o) => [
            <span key="c" className="tnum b600">{shownCode(o.course_code)}</span>, <span key="t">{o.title}</span>,
            <span key="u" className="tnum">{o.units}</span>, <span key="f">{o.failed_in}{o.attempts && o.attempts > 1 ? <span className="blk sub2">{plural(o.attempts, "attempt")}</span> : null}</span>,
          ])} />
        ) : <PBody><div className="sub2">The student&rsquo;s carry-over list is empty today.</div></PBody>}
        <PBody><div className="sub2">What the student&rsquo;s carry-over list shows today, cleared courses left out.</div></PBody>
      </Panel>

      {view.requests.length ? (
        <Panel title="Corrections asked for" right={plural(view.requests.filter((r) => r.state === "PENDING").length, "waiting", "waiting")}>
          <DTable pageSize={0} noPrint cols={["Request", "What is asked", "Reason", "Asked", "Decision", "|mid"]} rows={view.requests.map((r) => {
            const own = !!actorId && r.requested_by === actorId;
            const [word, tone] = REQUEST_STATE_WORD[r.state] ?? ([r.state, "grey"] as const);
            const req = { ...r, clearance_ref: r.clearance_ref ?? c.ref, student_name: r.student_name ?? c.student_name, matric_no: r.matric_no ?? c.matric_no };
            return [
              <span key="r" className="tnum b600">{r.ref}</span>,
              <span key="w">{REQUEST_ACTION_WORD[r.action] ?? r.action}{r.course_code ? <span className="blk tnum b600">{shownCode(r.course_code)}</span> : null}</span>,
              <span key="y">{r.reason}</span>,
              <span key="a" className="sub2">{day(r.requested_at)}<span className="blk">{byWhom(r.requested_by_name, r.requested_office, "—")}</span></span>,
              <span key="d"><Pil kind={tone}>{word}</Pil>{r.decided_at ? <span className="blk sub2">{day(r.decided_at)} · {byWhom(r.decided_by_name, r.decided_office, "—")}</span> : null}
                {r.decision_note ? <span className="blk sub2">{r.decision_note}</span> : null}</span>,
              <span key="x" className="row row--inline row--tight">
                {r.state === "PENDING" && may.correct && !own ? <>
                  <Btn kind="primary" size="sm" onClick={() => setDeciding({ r: req, approve: true })}>Approve</Btn>
                  <Btn kind="ghost" size="sm" onClick={() => setDeciding({ r: req, approve: false })}>Decline</Btn>
                </> : null}
                {r.state === "PENDING" && may.request && own ? <Btn kind="ghost" size="sm" onClick={() => setWithdrawing(req)}>Withdraw</Btn> : null}
              </span>,
            ];
          })} />
        </Panel>
      ) : null}

      <Panel title="History" right={view.events.length ? plural(view.events.length, "entry", "entries") : undefined}>
        {view.events.length ? (
          <DTable pageSize={25} title="Transfer carry-over clearance history" cols={["Date", "What", "Status", "Course", "Reason", "Reference", "By", "Request"]}
            rows={view.events.map((e) => [
              <span key="d" className="tnum">{day(e.at)}</span>,
              <span key="a">{ACT_WORD[e.act] ?? e.act}</span>,
              <span key="s" className="sub2">{e.from_state || e.to_state ? `${e.from_state ? STATE_WORD[e.from_state as keyof typeof STATE_WORD] ?? e.from_state : "—"} → ${e.to_state ? STATE_WORD[e.to_state as keyof typeof STATE_WORD] ?? e.to_state : "—"}` : "—"}</span>,
              <span key="c" className="tnum">{e.course_code ? shownCode(e.course_code) : "—"}</span>,
              <span key="r">{e.reason ?? "—"}</span>,
              <span key="f" className="tnum">{e.reference ?? "—"}</span>,
              <span key="b" className="sub2">{byWhom(e.actor_name, e.office)}<span className="blk">{VIA_WORD[e.via] ?? e.via}</span></span>,
              <span key="q" className="tnum">{requestRef(e.request_id) ?? "—"}</span>,
            ])} texts={view.events.map((e) => `${ACT_WORD[e.act] ?? e.act} ${e.course_code ?? ""} ${e.reason ?? ""} ${e.reference ?? ""} ${e.actor_name ?? ""}`)} />
        ) : <PBody><div className="sub2">Nothing recorded yet.</div></PBody>}
      </Panel>

      {doing ? <DoingDialog d={doing} c={c} onClose={() => setDoing(null)} onDone={(w) => { setDoing(null); notify(w); router.refresh(); }} /> : null}
      {deciding ? <DecideDialog r={deciding.r} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); router.refresh(); }} /> : null}
      {withdrawing ? <WithdrawDialog r={withdrawing} onClose={() => setWithdrawing(null)} onDone={() => { setWithdrawing(null); router.refresh(); }} /> : null}
    </>
  );
}
