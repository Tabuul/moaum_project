"use client";

/**
 * V810: every act on the MBBS session and the MBBS cohorts, for Internal Audit — the MBBS session set, planned or its allowance changed,
 * the session roll-over's part, and each cohort made, changed, its status, students assigned, transferred or removed, its session, its
 * promotion and its calendar: what it was before and after, the counts the officer was shown, why, by whom and as which office.
 * Nothing in it is changed (GET /api/v1/audit/cohort-changes, at most 2,000 rows, newest first).
 */
import { useState } from "react";
import { Btn, Note, Panel, PBody, Pil, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field } from "@/components/proto/blocks";
import { useQueryNav } from "@/lib/query-nav";
import { officeLabel } from "@/lib/offices";
import { brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { actWords, changeLine, describeJson, mbbsEventWords, type AuditChange } from "@/lib/mbbs-cohorts";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const kindWords = (r: AuditChange) => (r.area === "MBBS_SESSION" ? mbbsEventWords(r.kind) : actWords(r.kind));
const subject = (r: AuditChange) => (r.area === "MBBS_SESSION" ? `MBBS session (${r.subject ?? "—"})` : `${r.subject_name ?? "—"}${r.subject ? ` (${r.subject})` : ""}`);

/** the logs of /audit/exports this change adds a tab to: the portal's exports, and the cohort and MBBS session changes */
export function CohortChanges({ rows, filters }: { rows: AuditChange[]; filters: { from?: string; to?: string } }) {
  const go = useQueryNav();
  const [f, setF] = useState({ from: filters.from ?? "", to: filters.to ?? "" });
  const [area, setArea] = useState<"" | "COHORT" | "MBBS_SESSION">("");
  const shown = area ? rows.filter((r) => r.area === area) : rows;
  const apply = (x: { from: string; to: string }) => {
    const q = new URLSearchParams({ tab: "cohorts" });
    if (x.from) q.set("from", x.from);
    if (x.to) q.set("to", x.to);
    go(`/audit/exports?${q.toString()}`);
  };

  async function excel() {
    const head = ["When", "Area", "What", "Subject", "Change", "Counts", "Reason", "By", "Office"];
    const capped = rows.length >= 2000;   // the API returns the newest 2,000 acts of the dates asked
    const oldest = rows.length ? when(rows[rows.length - 1].at) : "";
    const meta: [string, string][] = [["From", capped ? oldest : filters.from || "the first act"], ["To", filters.to || "today"],
      ["Area", area === "COHORT" ? "Cohorts" : area === "MBBS_SESSION" ? "The MBBS session" : "Both"],
      ...(capped ? [["Held", "The newest 2,000 acts only; narrow the dates for older ones"] as [string, string]] : [])];
    downloadBlob(await brandedXlsx("Cohort and MBBS session changes", head, shown.map((r) => [when(r.at), r.area === "COHORT" ? "Cohort" : "MBBS session", kindWords(r), subject(r),
      changeLine(r.before, r.after), describeJson(r.counts), r.reason ?? "", r.by_name ?? "", r.office ? officeLabel(r.office) : ""]),
      { sheetName: "Cohort changes", serial: docSerial("MBA"), meta }), `cohort-and-mbbs-session-changes-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <>
      <Note kind="info" title="Every act on the MBBS session and the MBBS cohorts">
        Each change of the MBBS session (set, planned, its allowance, the session roll-over) and each act on a cohort (made, changed, its status, students assigned,
        transferred or removed, its session, its promotion, its calendar) is written once, with the values before and after, the counts the officer was shown, the
        reason, the person and the office. The record cannot be changed or emptied.
      </Note>

      <div className="card"><div className="card__body row row--end">
        <div style={{ minWidth: 150 }}><Field id="cc-from" label="From">
          <input id="cc-from" className="ctl" type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field></div>
        <div style={{ minWidth: 150 }}><Field id="cc-to" label="To">
          <input id="cc-to" className="ctl" type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field></div>
        <div style={{ minWidth: 170 }}><Field id="cc-area" label="Area">
          <select id="cc-area" className="ctl" value={area} onChange={(e) => setArea(e.target.value as typeof area)}>
            <option value="">Cohorts and the MBBS session</option><option value="COHORT">Cohorts</option><option value="MBBS_SESSION">The MBBS session</option>
          </select></Field></div>
        <Btn kind="primary" onClick={() => apply(f)}>Search</Btn>
        {filters.from || filters.to ? <Btn kind="ghost" onClick={() => { setF({ from: "", to: "" }); apply({ from: "", to: "" }); }}>Clear</Btn> : null}
      </div></div>

      <Panel title="Cohort & MBBS session changes" right={
        <span className="row" style={{ gap: 8, alignItems: "center" }}>
          <span className="sub2">{shown.length.toLocaleString()} {shown.length === 1 ? "act" : "acts"}{rows.length >= 2000 ? " (the newest 2,000: narrow the dates for older ones)" : ""}</span>
          <Btn kind="ghost" size="sm" disabled={!shown.length} busyLabel="Preparing Excel…" onClick={() => excel()}>Excel</Btn>
        </span>}>
        {shown.length ? (
          <DTable cols={["When|mid", "Area", "What", "Subject", "Change", "Counts", "Reason", "By"]} rows={shown.map((r, i) => [
            <span className="tnum sub2" key={`w${i}`}>{when(r.at)}</span>,
            <Pil key={`a${i}`} kind={r.area === "COHORT" ? "info" : "warn"}>{r.area === "COHORT" ? "Cohort" : "MBBS session"}</Pil>,
            kindWords(r),
            subject(r),
            <span className="sub2" key={`c${i}`}>{changeLine(r.before, r.after) || "—"}</span>,
            <span className="sub2" key={`n${i}`}>{describeJson(r.counts) || "—"}</span>,
            <span className="sub2" key={`r${i}`}>{r.reason ?? "—"}</span>,
            <Two key={`b${i}`} a={r.by_name ?? "—"} b={r.office ? officeLabel(r.office) : ""} />,
          ])} texts={shown.map((r) => `${r.kind} ${r.subject ?? ""} ${r.subject_name ?? ""} ${r.reason ?? ""} ${r.by_name ?? ""}`)} />
        ) : <PBody><div className="sub2">{filters.from || filters.to ? "No act in these dates." : "No act on the MBBS session or a cohort yet."}</div></PBody>}
      </Panel>
    </>
  );
}
