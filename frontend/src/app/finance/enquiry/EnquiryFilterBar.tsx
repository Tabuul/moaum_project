"use client";

/**
 * The payment enquiry's filter bar, one component for the enquiry (t/payenquiry) and the income report (t/incomereport, V815): the
 * report hides what a summary does not read (the date presets and dates are the period's own, and a name, number or reference is a
 * search, not a summary). With nothing hidden it is the V811 bar exactly: same controls, same ids (pe-*), same order.
 */
import type { ReactNode } from "react";
import { Btn, Panel, PBody } from "@/components/proto/ui";
import { Field } from "@/components/proto/blocks";
import { SearchSelect } from "@/components/proto/SearchSelect";
import { PRESETS, applyPreset, gatewayWord, statusWord, type EnquiryFilters, type EnquiryOptions } from "@/lib/payment-enquiry";

/** the options the bar reads: the enquiry's, or the report's (its categories also carry the report name, `item`) */
export type BarOptions = Omit<EnquiryOptions, "categories"> & { categories: { code: string; label: string; item?: string }[] };

/** a multi-select of short codes, as checkboxes in a fold */
export function Many({ id, label, all, value, options, onChange }: { id: string; label: string; all: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  const chosen = value.split(",").filter(Boolean);
  const toggle = (v: string) => onChange((chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v]).join(","));
  return (
    <Field id={id} label={label}>
      <details className="ctl" id={id} style={{ position: "relative" }}>
        <summary style={{ cursor: "pointer" }}>{chosen.length ? options.filter((o) => chosen.includes(o.value)).map((o) => o.label).join(", ") : all}</summary>
        <div style={{ display: "grid", gap: 4, marginTop: 6, maxHeight: 220, overflowY: "auto" }}>
          {options.map((o) => (
            <label key={o.value} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" className="pchk" checked={chosen.includes(o.value)} onChange={() => toggle(o.value)} /> {o.label}
            </label>
          ))}
        </div>
      </details>
    </Field>
  );
}

export function EnquiryFilterBar({ draft, set, options, apply, clear, hide = [], statusChoices, sessionAllLabel, sessionHelp, categoryLabel, categoryByReportName, setDraft, applyLabel, title = "Filters", extra }: {
  draft: EnquiryFilters;
  set: (p: Partial<EnquiryFilters>) => void;
  options: BarOptions;
  apply: () => void;
  clear: () => void;
  /** the controls left out (the report hides the date presets, dates and every search term) */
  hide?: (keyof EnquiryFilters)[];
  /** replaces the status control's choices (the report offers the money-received states only) */
  statusChoices?: string[];
  /** the words of the Session control when none is chosen: the enquiry's default is the current session, the report has none */
  sessionAllLabel: string;
  /** a line under the Session control */
  sessionHelp?: string;
  /** the category control's label, and whether its choices are named as the report names them */
  categoryLabel?: string;
  categoryByReportName?: boolean;
  /** the enquiry's preset control replaces the whole draft (dates and preset together); the report never shows it */
  setDraft?: (f: EnquiryFilters) => void;
  applyLabel?: string;
  title?: string;
  extra?: ReactNode;
}) {
  const o = options;
  const hid = (k: keyof EnquiryFilters) => hide.includes(k);
  const depts = o.departments.filter((x) => !draft.faculty || x.faculty_code === draft.faculty);
  const progs = o.programmes.filter((x) => (!draft.faculty || x.faculty_code === draft.faculty) && (!draft.dept || x.dept_code === draft.dept));
  const statuses = statusChoices ?? o.statuses;
  const showDates = !hid("from") || !hid("to");

  return (
    <Panel title={title} right={<span className="row row--inline">
      <Btn kind="ghost" onClick={clear}>Clear filters</Btn>
      <Btn kind="primary" onClick={apply}>{applyLabel ?? "Apply filters"}</Btn>
    </span>}>
      <PBody>
        <div className="eyebrow">Date and session</div>
        <div className="grid grid--4">
          {hid("preset") ? null : (
            <Field id="pe-pre" label="Date">
              <select id="pe-pre" className="ctl" value={draft.preset} onChange={(e) => (setDraft ?? set)(applyPreset(draft, e.target.value, o.currentSession))}>
                {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </Field>
          )}
          {showDates ? (
            <div className="grid grid--2" style={{ gap: "var(--s-2)" }}>
              {hid("from") ? null : <Field id="pe-from" label="From"><input id="pe-from" type="date" className="ctl" value={draft.from} onChange={(e) => set({ from: e.target.value })} /></Field>}
              {hid("to") ? null : <Field id="pe-to" label="To"><input id="pe-to" type="date" className="ctl" value={draft.to} onChange={(e) => set({ to: e.target.value })} /></Field>}
            </div>
          ) : null}
          <Field id="pe-ses" label="Session">
            <SearchSelect id="pe-ses" value={draft.session} allLabel={sessionAllLabel} placeholder="Search a session…"
              options={o.sessions.map((s) => ({ value: s, label: s }))} onChange={(v) => set({ session: v })} />
            {sessionHelp ? <div className="sub2">{sessionHelp}</div> : null}
          </Field>
          <Field id="pe-sem" label="Semester">
            <select id="pe-sem" className="ctl" value={draft.semester} onChange={(e) => set({ semester: e.target.value })}>
              <option value="">Any semester</option><option value="1">First</option><option value="2">Second</option><option value="3">Summer</option>
            </select>
          </Field>
        </div>
        <div className="eyebrow" style={{ marginTop: "var(--s-3)" }}>Academic</div>
        <div className="grid grid--4">
          <Field id="pe-fac" label="Faculty">
            <SearchSelect id="pe-fac" value={draft.faculty} allLabel={o.college ? "All the College's faculties" : "All faculties"} placeholder="Search a faculty…"
              options={o.faculties.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ faculty: v })} />
          </Field>
          <Field id="pe-dept" label="Department">
            <SearchSelect id="pe-dept" value={draft.dept} allLabel="All departments" placeholder="Search a department…"
              options={depts.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ dept: v })} />
          </Field>
          <Field id="pe-prog" label="Programme">
            <SearchSelect id="pe-prog" value={draft.programme} allLabel="All programmes" placeholder="Search a programme…"
              options={progs.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ programme: v })} />
          </Field>
          <Field id="pe-lvl" label="Level">
            <select id="pe-lvl" className="ctl" value={draft.level} onChange={(e) => set({ level: e.target.value })}>
              <option value="">All levels</option>{o.levels.map((l) => <option key={l} value={l}>{l} Level</option>)}
            </select>
          </Field>
          <Field id="pe-coh" label="MBBS cohort">
            <SearchSelect id="pe-coh" value={draft.cohort} allLabel="Any cohort" placeholder="Search a cohort…"
              options={o.cohorts.map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }))} onChange={(v) => set({ cohort: v })} />
          </Field>
          <Field id="pe-adm" label="Admission year">
            <SearchSelect id="pe-adm" value={draft.adm} allLabel="Any year" placeholder="Entry session…"
              options={o.sessions.map((s) => ({ value: s, label: s }))} onChange={(v) => set({ adm: v })} />
          </Field>
        </div>
        <div className="eyebrow" style={{ marginTop: "var(--s-3)" }}>Payment</div>
        <div className="grid grid--4">
          <Many id="pe-cat" label={categoryLabel ?? "Categories"} all="Every category" value={draft.category} onChange={(v) => set({ category: v })}
            options={o.categories.map((x) => ({ value: x.code, label: categoryByReportName ? x.item ?? x.label : x.label }))} />
          <Field id="pe-pur" label="Purpose">
            <SearchSelect id="pe-pur" value={draft.purpose} allLabel="Any purpose" placeholder="Search a purpose…"
              options={o.purposes.map((x) => ({ value: x.code, label: x.label }))} onChange={(v) => set({ purpose: v })} />
          </Field>
          <Many id="pe-st" label="Status" all="Every status" value={draft.status} onChange={(v) => set({ status: v })}
            options={statuses.map((s) => ({ value: s, label: statusWord(s) }))} />
          <Field id="pe-ch" label="Channel">
            <SearchSelect id="pe-ch" value={draft.channel} allLabel="Any channel" placeholder="Search a channel…"
              options={o.channels.map((x) => ({ value: x, label: x }))} onChange={(v) => set({ channel: v })} />
          </Field>
          <Field id="pe-gw" label="Gateway">
            <select id="pe-gw" className="ctl" value={draft.gateway} onChange={(e) => set({ gateway: e.target.value })}>
              <option value="">Any gateway</option>{o.gateways.map((g) => <option key={g} value={g}>{gatewayWord(g)}</option>)}
            </select>
          </Field>
          {hid("ref") ? null : <Field id="pe-ref" label="Transaction reference"><input id="pe-ref" className="ctl" value={draft.ref} onChange={(e) => set({ ref: e.target.value })} placeholder="Portal or gateway reference" /></Field>}
          {hid("receipt") ? null : <Field id="pe-rc" label="Receipt number"><input id="pe-rc" className="ctl" value={draft.receipt} onChange={(e) => set({ receipt: e.target.value })} /></Field>}
          <div className="grid grid--2" style={{ gap: "var(--s-2)" }}>
            <Field id="pe-amin" label="Amount from"><input id="pe-amin" className="ctl" inputMode="decimal" value={draft.amin} onChange={(e) => set({ amin: e.target.value })} /></Field>
            <Field id="pe-amax" label="Amount to"><input id="pe-amax" className="ctl" inputMode="decimal" value={draft.amax} onChange={(e) => set({ amax: e.target.value })} /></Field>
          </div>
        </div>
        <div className="eyebrow" style={{ marginTop: "var(--s-3)" }}>Student</div>
        <div className="grid grid--4">
          {hid("name") ? null : <Field id="pe-nm" label="Name"><input id="pe-nm" className="ctl" value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field>}
          {hid("number") ? null : <Field id="pe-no" label="Matric or admission number"><input id="pe-no" className="ctl" value={draft.number} onChange={(e) => set({ number: e.target.value })} /></Field>}
          {hid("jamb") ? null : <Field id="pe-jb" label="JAMB number"><input id="pe-jb" className="ctl" value={draft.jamb} onChange={(e) => set({ jamb: e.target.value })} /></Field>}
          <Field id="pe-sx" label="Gender">
            <select id="pe-sx" className="ctl" value={draft.sex} onChange={(e) => set({ sex: e.target.value })}>
              <option value="">Any</option><option value="F">Female</option><option value="M">Male</option>
            </select>
          </Field>
          <Field id="pe-ss" label="Student status">
            <select id="pe-ss" className="ctl" value={draft.sstatus} onChange={(e) => set({ sstatus: e.target.value })}>
              <option value="">Any status</option>{o.studentStatuses.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ")}</option>)}
            </select>
          </Field>
          <Field id="pe-src" label="Payer">
            <select id="pe-src" className="ctl" value={draft.src} onChange={(e) => set({ src: e.target.value })}>
              <option value="">Every payer</option><option value="STUDENT">Students</option><option value="APPLICANT">Applicants</option>
              <option value="PG">Postgraduate applicants</option><option value="JUPEB">JUPEB</option><option value="IUT">Transfer applicants</option>
            </select>
          </Field>
        </div>
        {extra}
      </PBody>
    </Panel>
  );
}
