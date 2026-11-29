"use client";

/** V789 · the ground of a transfer on the forms that make one (the swap and the restore of an approved transfer on the programme-swap
 *  page, the bulk swap, the IDT's final approval): "this transfer is for academic underperformance", with the Senate or committee
 *  reference and a note, so the former department's carry-overs are cleared in the same act once the level is stepped down. Shown only
 *  to the offices that record a ground (the Academic Office, the Registrar, the Deputy Registrar, the Super Administrator); left
 *  unticked, nothing is recorded and the transfer is listed on Transfer carry-over clearance. The server checks every field again. */
import { Field } from "@/components/proto/blocks";
import { CLASSIFIERS, DOCUMENT_LEVELS, groundValueProblems, stepDownLevels, swapLevelWords, type GroundMode, type GroundValue } from "@/lib/transfer-clearance";

export function GroundFields({ mode, office, value, onChange, idPrefix, sessions, currentLevel, toLevels, recommendedLevel, fromLevel, placedLevel, late, levelWords }: {
  mode: GroundMode; office: string | null; value: GroundValue; onChange: (v: GroundValue) => void; idPrefix: string;
  /** the sessions an officer may name as the effective period (not after the current one) */
  sessions: string[];
  /** IDT: the student's level, the new programme's levels, the committee's recommended level and the level applied from */
  currentLevel?: number | null; toLevels?: number[] | null; recommendedLevel?: number | null; fromLevel?: number | null;
  /** a restore or a swap: the level the transfer places the student at; a swap whose effective session is before the current one is late */
  placedLevel?: number | null; late?: boolean;
  /** a swap of many students: the level line as the caller words it (their levels differ) */
  levelWords?: string;
}) {
  if (!CLASSIFIERS.includes(office ?? "")) return null;
  const v = value;
  const set = (patch: Partial<GroundValue>) => onChange({ ...v, ...patch });
  const id = (s: string) => `${idPrefix}-${s}`;
  const documented = mode === "RESTORE" || (mode === "SWAP" && !!late);
  const steps = stepDownLevels(toLevels, currentLevel, fromLevel);
  const problems = groundValueProblems(v, { mode, late, currentLevel, placedLevel, recommendedLevel });
  const period = !!(v.session || v.semester);

  return (
    <fieldset className="field rf--full" style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "var(--s-3)", margin: 0 }}>
      <legend className="eyebrow" style={{ padding: "0 6px" }}>Academic underperformance</legend>
      <label className="row row--tight" style={{ gap: 8, alignItems: "flex-start" }}>
        <input id={id("ticked")} type="checkbox" checked={v.ticked} style={{ marginTop: 3 }}
          onChange={(e) => set({ ticked: e.target.checked, ...(e.target.checked && mode === "IDT" && !v.newLevel && recommendedLevel != null && steps.includes(recommendedLevel)
            ? { newLevel: String(recommendedLevel) } : {}) })} />
        <span>This transfer is for academic underperformance (the carry-overs of the former department are cleared once the level is stepped down)</span>
      </label>
      {v.ticked ? (
        <div className="grid grid--2 mt-2">
          <Field id={id("ref")} label="Senate or committee reference" required hint="The minute or memo that approved the transfer for academic underperformance">
            <input id={id("ref")} className="ctl" value={v.reference} maxLength={120} placeholder="e.g. SEN/2026/14" onChange={(e) => set({ reference: e.target.value })} />
          </Field>
          <Field id={id("note")} label="Note" required hint={`Ten characters or more; kept on the clearance's history. ${v.note.trim().length} so far.`}>
            <textarea id={id("note")} className="ctl" rows={2} maxLength={600} value={v.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>

          {mode === "IDT" ? (
            <Field id={id("step")} label="Step the level down to" hint="Recorded on the transfer as the level the student is admitted into">
              <select id={id("step")} className="ctl" value={v.newLevel} onChange={(e) => set({ newLevel: e.target.value })}>
                <option value="">Not stepped down</option>
                {steps.map((l) => <option key={l} value={String(l)}>{l} Level{l === recommendedLevel ? " (the committee's recommendation)" : ""}</option>)}
              </select>
            </Field>
          ) : null}

          {mode === "SWAP" && !late ? (
            <div className="field"><span className="eyebrow">Level</span><span>{levelWords ?? swapLevelWords(currentLevel ?? null, placedLevel ?? null)}</span></div>
          ) : null}

          {documented ? (
            <Field id={id("prev")} label={mode === "SWAP" ? "Levels in the approval document (recorded late)" : "Levels in the approval document"}
              hint={`The levels on this record are those on the day it is ${mode === "RESTORE" ? "restored" : "recorded"}. State the approval's levels for the step-down to be recorded.`}>
              <div className="row row--tight" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <select id={id("prev")} className="ctl" style={{ flex: "0 1 160px" }} aria-label="Level before the transfer" value={v.previousLevel} onChange={(e) => set({ previousLevel: e.target.value })}>
                  <option value="">Not stated</option>
                  {DOCUMENT_LEVELS.map((l) => <option key={l} value={String(l)}>{l} Level</option>)}
                </select>
                <span>→</span>
                <span className="tnum b600">{placedLevel != null ? `${placedLevel} Level` : "the new level above"}</span>
                <span className="sub2">(the level this transfer places the student at)</span>
              </div>
            </Field>
          ) : null}

          {sessions.length ? <details className="rf--full" open={period}>
            <summary className="sub2" style={{ cursor: "pointer" }}>The transfer took effect in another period</summary>
            <div className="row mt-1" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
              <Field id={id("psession")} label="Session" style={{ flex: "0 1 160px" }}>
                <select id={id("psession")} className="ctl" value={v.session} onChange={(e) => set({ session: e.target.value })}>
                  <option value="">As the transfer says</option>
                  {sessions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field id={id("psemester")} label="Semester" style={{ flex: "0 1 170px" }}>
                <select id={id("psemester")} className="ctl" value={v.semester} onChange={(e) => set({ semester: e.target.value })}>
                  <option value="">As the transfer says</option>
                  <option value="1">First semester</option>
                  <option value="2">Second semester</option>
                </select>
              </Field>
            </div>
          </details> : null}

          {problems.length ? <ul className="list sub2 rf--full">{problems.map((p) => <li key={p}>{p}</li>)}</ul> : null}
        </div>
      ) : null}
    </fieldset>
  );
}
