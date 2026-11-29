"use client";

/**
 * The whole record — proto/part5.html staffStudent360 and clr(): the header,
 * the three cards, the record history, and beneath them the Registry's read
 * of the biodata (proto/part23).
 *
 * V360: the Finance card shows the session's school fees as the student sees
 * them (the fee schedule's charge and the confirmed payments), to the offices
 * that read fees; the Academic standing card shows the CGPA from the published
 * results. Where there is no figure the card says so. No number here is
 * computed from anything but the record.
 */
import { reasonHeader } from "@/lib/reason";
import { notify , notifyProblem } from "@/components/proto/Toast";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClearanceRow, StudentRecord } from "@/lib/student";
import { ClassificationPanel, type Classification } from "./ClassificationPanel";
import { spilloverWord } from "@/lib/student-query";

/** V469: the offices that decide a student's classification (people.require_classifier) */
const CLASSIFIERS = ["academic", "registrar", "dregistrar", "super"];
import { fullName, statusLabel, statusPill } from "@/lib/student";
import { semesterText } from "@/lib/student-portal";
import type { StudentFigures } from "@/lib/student-figures";
import { money } from "@/lib/format";
import type { Problem } from "@/lib/api";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tick, WarnIcon } from "@/components/proto/ui";
import { Field, Modal, Passport, Row, day } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { OpenStudentPortal } from "@/components/support/OpenStudentPortal";
import { Biodata } from "./Biodata";
import { MatriculationPanel } from "./MatriculationPanel";
import { FullRecord, type Overview } from "./FullRecord";
import type { PaymentCorrection } from "@/components/finance/PaymentCorrections";

const WRITERS = ["academic", "registrar", "dregistrar"];

const STATUSES = ["ACTIVE", "PROBATION", "DEFERRED", "SUSPENDED", "RUSTICATED", "WITHDRAWN",
  "EXPELLED", "TRANSFERRED_OUT", "GRADUATED", "DECEASED", "DORMANT", "VOLUNTARY_WITHDRAWAL"];

/** clr(ok, label) — the round mark and its line */
function Clr({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="row">
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: "var(--r-pill)",
          background: ok ? "var(--green)" : "var(--red)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {ok ? (
          <Tick size={10} colour="var(--surface)" />
        ) : (
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="var(--surface)" strokeWidth="3.6" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        )}
      </div>
      <span>{label}</span>
    </div>
  );
}

function clearanceLine(c: ClearanceRow): string {
  return `${c.label} — ${c.state === "CLEARED" ? "cleared" : c.item ? c.item.toLowerCase() : "not yet cleared"}`;
}

const words = (v: string | null | undefined) => (v ?? "").split("_").map((w) => (w ? w.charAt(0) + w.slice(1).toLowerCase() : w)).join(" ");

export function Student360({
  record,
  figures,
  figuresProblem,
  session,
  actingOffice,
  classification,
  full,
}: {
  record: StudentRecord;
  /** V360: the student's own figures (fees for the offices that read them, CGPA, standing), read on their own, not as the student's whole dashboard; null when not read */
  figures: StudentFigures | null;
  /** why the figures are not there, when they are not: the page's read of them was refused or did not answer */
  figuresProblem?: Problem | null;
  session: string;
  actingOffice: string | null;
  /** V469: the record's classification — programme type, admission route, study mode, centre and history — when read */
  classification?: Classification | null;
  /** the full record (Student 360°): the overview the server read, the payment reallocations, whether the notifications are offered,
   *  the tab the address names; null when the overview could not be read (the record's panels are shown as before) */
  full?: { overview: Overview; swaps: PaymentCorrection[] | null; messages: boolean; initialTab?: string | null } | null;
}) {
  const fees = figures?.fees ?? null;
  const cgpa = figures?.cgpa ?? null;
  // figures that were not read are said so, never shown as a student with no result or no charge
  const figuresWords = figuresProblem?.code === "STUDENT_RECORD_CLOSED"
    ? "This record was closed as a voluntary withdrawal, so the student's own figures are not shown."
    : "The student's figures could not be read just now.";
  const router = useRouter();
  const s = record.student;
  const spill = spilloverWord(s.spilloverState);
  const may = actingOffice !== null && WRITERS.includes(actingOffice);
  const [changing, setChanging] = useState(false);
  // V521: ICT Support opens the student's portal as the student, read-only (the server checks the agent's reach and capability)
  const [portalOpen, setPortalOpen] = useState(false);
  const mayViewPortal = ["ictagent", "helpdeskhead", "ict", "admin", "super"].includes(actingOffice ?? "");
  // V642: the offices that hold EDIT_STUDENT_ACADEMIC_RECORD open the Academic Office student edit page
  const mayEdit = ["academic", "registrar", "dregistrar", "super"].includes(actingOffice ?? "")
    // V715: the School of Postgraduate Studies and the Director of ICT edit a postgraduate student's record
    || (["pgschool", "pgsecretary", "ict"].includes(actingOffice ?? "") && record.student.entryMode === "POSTGRADUATE");
  const [to, setTo] = useState("ACTIVE");
  const [instrument, setInstrument] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [levelling, setLevelling] = useState(false);
  const [newLevel, setNewLevel] = useState(String(s.currentLevel ?? 100));
  // V455: a postgraduate student is at 700, 800 or 900 (never offered 100–600); the current level is always among the choices,
  // so the list never shows a level the student is not at
  const levelChoices = Array.from(new Set([...(s.entryMode === "POSTGRADUATE" || (s.currentLevel ?? 0) >= 700 ? [700, 800, 900] : [100, 200, 300, 400, 500, 600]),
    ...(s.currentLevel ? [s.currentLevel] : [])])).sort((x, y) => x - y);
  const [levelReason, setLevelReason] = useState("");

  const cleared = record.convocationClearance.filter((c) => c.state === "CLEARED").length;
  const thisSession = record.registrations.filter((r) => r.session === session);

  async function changeStatus() {
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch(`/api/bff/api/v1/student/students/${s.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Change of status: ${instrument}`) },
        body: JSON.stringify({ to, instrument, reason: reason || null }),
      });
      if (response.ok) {
        setChanging(false);
        setInstrument("");
        setReason("");
        notify(`Status changed to ${to}`);
        router.refresh();
        return;
      }
      const json = await response.json().catch(() => null);
      setProblem(
        json && typeof json === "object" && "status" in json
          ? (json as Problem)
          : { status: response.status, title: response.statusText },
      ); notifyProblem(json && typeof json === "object" && "status" in json
          ? (json as Problem)
          : { status: response.status, title: response.statusText },);
    } finally {
      setBusy(false);
    }
  }

  async function correctLevel() {
    setBusy(true);
    setProblem(null);
    try {
      const response = await fetch(`/api/bff/api/v1/student/students/${s.id}/level?session=${encodeURIComponent(session)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Level corrected to ${newLevel}: ${levelReason}`) },
        body: JSON.stringify({ level: Number(newLevel), reason: levelReason || null }),
      });
      if (response.ok) {
        setLevelling(false);
        setLevelReason("");
        // the level the record now reads, as the server returned it, not the one asked for
        const saved = ((await response.json().catch(() => null)) as StudentRecord | null)?.student?.currentLevel;
        notify(saved == null || saved === Number(newLevel) ? `Level corrected to ${saved ?? newLevel}` : `The record reads ${saved} Level (${newLevel} was asked for)`);
        router.refresh();
        return;
      }
      const json = await response.json().catch(() => null);
      setProblem(json && typeof json === "object" && "status" in json ? (json as Problem) : { status: response.status, title: response.statusText }); notifyProblem(json && typeof json === "object" && "status" in json ? (json as Problem) : { status: response.status, title: response.statusText });
    } finally {
      setBusy(false);
    }
  }

  // the record's own panels: first on the Overview tab of the full record
  const overviewBody = (
    <>
        {classification ? <ClassificationPanel data={classification} decides={actingOffice !== null && CLASSIFIERS.includes(actingOffice)} /> : null}

        <MatriculationPanel studentId={s.id} />

        <div className="grid grid--3">
          <Panel title="Finance" right={fees ? <Pil kind={fees.balance > 0 ? "bad" : fees.due > 0 ? "ok" : "grey"}>{fees.balance > 0 ? "OUTSTANDING" : fees.due > 0 ? "SETTLED" : "NO CHARGE"}</Pil> : <Pil kind="grey">NOT SHOWN</Pil>}>
            <PBody>
              {fees ? (
                <>
                  <Row k={`Session charge · ${fees.session}`} v={money(fees.due)} />
                  <Row k="Paid" v={money(fees.paid)} />
                  <div className="hr" />
                  <div className="row row--between">
                    <strong>Outstanding</strong>
                    <strong className={`tnum ${fees.balance > 0 ? "ink-red" : "ink-green"}`}>{money(fees.balance)}</strong>
                  </div>
                  <div className="sub2">
                    {fees.hasArrears ? "Arrears are carried from an earlier session. " : ""}The Bursary&rsquo;s charge and confirmed payments for the session.
                  </div>
                </>
              ) : (
                <div className="sub2">
                  {figures ? "School fees are read by the Bursary, the Registry and the academic heads; this office does not see them." : figuresWords}
                </div>
              )}
            </PBody>
          </Panel>

          <Panel title="Academic standing" right={!figures ? <Pil kind="grey">NOT READ</Pil> : cgpa != null ? <Pil kind={figures?.standing === "PROBATION" ? "bad" : "ok"}>{words(figures?.standing).toUpperCase() || "PUBLISHED"}</Pil> : <Pil kind="grey">NO RESULT PUBLISHED</Pil>}>
            <PBody>
              <div className="row row--top" style={{ gap: "var(--s-6)" }}>
                <div className="kv">
                  <span className="k">CGPA</span>
                  <span className={`tnum b700${cgpa != null ? "" : " ink-faint"}`} style={{ fontSize: "var(--t-xl)" }}>
                    {cgpa != null ? Number(cgpa).toFixed(2) : <>&mdash;</>}
                  </span>
                </div>
                <div className="kv">
                  <span className="k">Units registered</span>
                  <span className="tnum b700" style={{ fontSize: "var(--t-xl)" }}>
                    {record.approvedUnits}
                  </span>
                </div>
              </div>
              <div className="sub2">
                {figures ? <>A CGPA follows Senate&rsquo;s approval of a result. </> : <>{figuresWords} </>}Units are those on approved registrations.
              </div>
            </PBody>
          </Panel>

          <Panel title="Clearances" right={<>{cleared} of {record.convocationClearance.length} · convocation</>}>
            <PBody>
              {record.convocationClearance.map((c) => (
                <Clr key={c.unit} ok={c.state === "CLEARED"} label={clearanceLine(c)} />
              ))}
            </PBody>
          </Panel>
        </div>

        <Panel title="Registration" right={session}>
          <PBody>
            {thisSession.length === 0 ? (
              <span className="sub2">
                No registration in {session}. A registration is a record of what was submitted, and none has been.
              </span>
            ) : (
              thisSession.map((r) => (
                <Row
                  key={r.id}
                  k={`${semesterText(r.semester)} · ${statusLabel(r.status)}`}
                  v={`${r.units} units${r.submittedAt ? ` · submitted ${day(r.submittedAt)}` : ""}`}
                />
              ))
            )}
          </PBody>
        </Panel>

        <Panel title="Record history" right="Append-only · every entry attributable">
          <div className="tablewrap" tabIndex={0}>
            <table className="tbl--data">
              <tbody>
                {record.statusHistory.length === 0 && record.decidedChanges.length === 0 ? (
                  <tr>
                    <td className="sub2">
                      No change since it was created.
                    </td>
                  </tr>
                ) : null}
                {record.statusHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="sub2 tnum" style={{ width: 120 }}>
                      {day(h.effectiveOn)}
                    </td>
                    <td>
                      {statusLabel(h.fromStatus)} &rarr; {statusLabel(h.toStatus)}
                      {h.reason ? <div className="sub2">{h.reason}</div> : null}
                    </td>
                    <td className="sub2" style={{ width: 210 }}>
                      {h.instrument}
                    </td>
                  </tr>
                ))}
                {record.decidedChanges.map((c) => (
                  <tr key={c.id}>
                    <td className="sub2 tnum" style={{ width: 120 }}>
                      {day(c.decidedAt)}
                    </td>
                    <td>
                      {c.label}: {c.fromValue ?? "—"} &rarr; {c.toValue}
                      <div className={`sub2${c.state === "REFUSED" ? " ink-red" : ""}`}>
                        {c.state === "APPROVED" ? "Approved" : "Refused"} &middot; {c.decision}
                      </div>
                    </td>
                    <td className="sub2" style={{ width: 210 }}>
                      {c.evidence ?? "No evidence attached"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

    </>
  );

  return (
    <>
      {problem ? <ProblemNotice problem={problem} /> : null}
      {portalOpen ? <OpenStudentPortal studentId={s.id} name={fullName(s)} matricNo={s.matricNo ?? null} back={`/students/${s.id}`} onClose={() => setPortalOpen(false)} /> : null}

      <div className="card">
        <div className="card__body row" style={{ flexDirection: "row", gap: "var(--s-5)" }}>
          <Passport w={76} h={94} src={`/api/bff/api/v1/student/students/${s.id}/passport`} alt={`${fullName(s)} — passport photograph`} />
          <div className="grow" style={{ minWidth: 200 }}>
            <div className="t-lg b700" style={{ letterSpacing: "-.3px" }}>{fullName(s)}</div>
            <div className="sub2 tnum">
              {s.matricNo ?? s.admissionNo ?? "No number yet"} · {s.programmeName} · {s.currentLevel} Level{spill ? ` (${spill.short})` : ""} · entry{" "}
              {s.entrySession} {s.entryMode.replace("_", " ")}
            </div>
          </div>
          <div className="row">
            {classification ? <Pil kind={classification.programme_type_name ? "info" : "warn"}>{classification.programme_type_name ? `${classification.programme_type_name} Student` : "Requires classification"}</Pil> : null}
            {spill ? <Pil kind="warn" title="Past the programme's length, as the cohort engine counts it (each spillover year a session, both semesters)">{spill.long}</Pil> : null}
            <Pil kind={statusPill(s.status)}>{statusLabel(s.status)}</Pil>
            {mayViewPortal ? (
              <Btn kind="primary" title="See the student's portal as the student sees it — read-only, without the student's password" onClick={() => setPortalOpen(true)}>
                Open student portal
              </Btn>
            ) : null}
            {mayEdit ? <LinkBtn kind="primary" href={`/students/${record.student.id}/edit`}>Edit</LinkBtn> : null}
            <Btn kind="ghost" disabled={!may} onClick={() => setChanging(true)}>
              Change status
            </Btn>
            <Btn kind="ghost" disabled={!may} title="Correct the student's current level — e.g. an over-promotion by a session roll-over" onClick={() => { setNewLevel(String(s.currentLevel ?? 100)); setLevelReason(""); setProblem(null); setLevelling(true); }}>
              Correct level
            </Btn>
            <Btn kind="ghost" disabled={!may || !s.matricNo} title={s.matricNo ? "Open or reset the student's portal account with a first password they must change" : "A portal account is opened on the matriculation number"}
              onClick={async () => {
                const pw = window.prompt(`A first password for ${fullName(s)} — eight characters at least. They change it at sign-in.`);
                if (!pw) return;
                const r = await fetch(`/api/bff/api/v1/student-auth/accounts/${s.id}`, { method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Portal account opened for ${s.matricNo}`) }, body: JSON.stringify({ password: pw }) });
                const j = await r.json().catch(() => null);
                if (!r.ok) { setProblem(j ?? { status: r.status, title: r.statusText }); notifyProblem(j ?? { status: r.status, title: r.statusText }); return; }
                window.alert(`Portal account opened for ${s.matricNo}. The student signs in with the matriculation number and this password, and changes it at once.`);
              }}>
              Portal account
            </Btn>
          </div>
        </div>
      </div>

      {full ? (
        <FullRecord studentId={s.id} name={fullName(s)} number={s.matricNo ?? s.admissionNo ?? ""} overview={full.overview} overviewBody={overviewBody}
          biodata={<Biodata record={record} may={may} />} swaps={full.swaps} messages={full.messages} initialTab={full.initialTab} />
      ) : (
        <>
          {overviewBody}
          <Biodata record={record} may={may} />
        </>
      )}

      {levelling ? (
        <Modal
          title="Correct the level"
          sub={fullName(s)}
          onClose={() => setLevelling(false)}
          foot={
            <>
              <Btn kind="ghost" onClick={() => setLevelling(false)}>Cancel</Btn>
              <Btn kind="primary" disabled={busy || !levelReason.trim() || Number(newLevel) === (s.currentLevel ?? 0)} onClick={correctLevel}>
                Correct the level
              </Btn>
            </>
          }
        >
          <Note kind="info" title="This sets the student's current level">
            Only the current level changes; registrations and enrolments already made do not. The reason is recorded in your name.
          </Note>
          <Field id="lvl" label="Current level" full>
            <select id="lvl" className="ctl" value={newLevel} onChange={(e) => setNewLevel(e.target.value)}>
              {levelChoices.map((x) => (
                <option key={x} value={x}>{x} Level{x === (s.currentLevel ?? 0) ? " (current)" : ""}</option>
              ))}
            </select>
          </Field>
          <Field id="lvl-reason" label="Reason" hint="Why the level was wrong — recorded on the audit trail" full>
            <input id="lvl-reason" className="ctl" value={levelReason} onChange={(e) => setLevelReason(e.target.value)} placeholder="e.g. Over-promoted by the 2026/2027 roll-over; should be 200 Level" />
          </Field>
        </Modal>
      ) : null}

      {changing ? (
        <Modal
          title="Change of status"
          sub={fullName(s)}
          onClose={() => setChanging(false)}
          foot={
            <>
              <Btn kind="ghost" onClick={() => setChanging(false)}>
                Cancel
              </Btn>
              <Btn kind="primary" disabled={busy || !instrument.trim()} onClick={changeStatus}>
                Record the change
              </Btn>
            </>
          }
        >
          <Note kind="info" title="A change of status is made on an instrument">
            The Senate minute, the letter or the Registrar&rsquo;s decision; a change citing none is refused.
          </Note>
          <Field id="to" label="To" full>
            <select id="to" className="ctl" value={to} onChange={(e) => setTo(e.target.value)}>
              {STATUSES.map((x) => (
                <option key={x} value={x}>
                  {statusLabel(x)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="instrument" label="Instrument" hint="The minute, letter or decision this change is made on" full>
            <input id="instrument" className="ctl" value={instrument} onChange={(e) => setInstrument(e.target.value)} />
          </Field>
          <Field id="reason" label="Reason" full>
            <textarea id="reason" className="ctl" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {s.status === "ADMITTED" && to === "ACTIVE" ? (
            <div className="row row--top mt-2">
              <WarnIcon size={17} />
              <span className="sub2">
                A student becomes ACTIVE at matriculation; without a matriculation number this is refused.
              </span>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}
