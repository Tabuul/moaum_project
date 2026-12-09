"use client";

/**
 * V811: the payment enquiry's access log, for Internal Audit — every query of payments, its figures, every outstanding-payment enquiry,
 * every payment's detail opened and every export (one row an export, with the rows it held), by whom, in which office, with which
 * filters (as the API bounded them: the College's faculties for the Finance Controller) and from which address. Nothing in it is changed.
 */
import { useState } from "react";
import { Btn, Panel, PBody, Pil, Tabs, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field } from "@/components/proto/blocks";
import { useQueryNav } from "@/lib/query-nav";
import { officeLabel } from "@/lib/offices";
import { accessActionWords, isTakenOut } from "@/lib/income-report";
import { lagosDateTime } from "@/lib/payment-enquiry";
import { filtersLine } from "./ExportLog";

export interface EnquiryAccessRow {
  id: string; at: string; person_id: string; name: string | null; staff_number: string | null; office: string; office_label: string | null; kind: string;
  filters: string | null; row_count: number | null; reference: string | null; export_id: string | null; format: string | null; ip: string | null;
}
export interface EnquiryAccessView {
  rows: EnquiryAccessRow[]; total: number; page: number; size: number; kinds: string[]; offices: { code: string; label: string; uses: number }[];
}

const KIND_WORDS: Record<string, string> = { QUERY: "Query", SUMMARY: "Figures", OUTSTANDING: "Outstanding", DETAIL: "Payment viewed", EXPORT: "Export", INCOME_REPORT: "Income report" };

/** the two logs of /audit/exports: the portal's exports, and the payment enquiry's access */
export function ExportTabs({ tab }: { tab: "exports" | "enquiry" | "cohorts" }) {
  const go = useQueryNav();
  return (
    <Tabs label="Logs" value={tab} onChange={(t) => go(t === "exports" ? "/audit/exports" : `/audit/exports?tab=${t}`)}
      items={[{ id: "exports", label: "Exports" }, { id: "enquiry", label: "Payment enquiry access" }, { id: "cohorts", label: "Cohort & MBBS session changes" }]} />
  );
}

export function EnquiryAccess({ d, filters }: { d: EnquiryAccessView; filters: Record<string, string> }) {
  const go = useQueryNav();
  const [f, setF] = useState(filters);
  const href = (x: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries({ ...x, tab: "enquiry" }).filter(([, v]) => v));
    return `/audit/exports?${q.toString()}`;
  };
  const pages = Math.max(1, Math.ceil(d.total / d.size));
  return (
    <Panel title="Payment enquiry access" right={<span className="sub2 tnum">{d.total.toLocaleString()} recorded</span>}>
      <PBody>
        <div className="grid grid--4">
          <Field id="ea-from" label="From"><input id="ea-from" type="date" className="ctl" value={f.from ?? ""} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
          <Field id="ea-to" label="To"><input id="ea-to" type="date" className="ctl" value={f.to ?? ""} onChange={(e) => setF({ ...f, to: e.target.value })} /></Field>
          <Field id="ea-kind" label="Kind">
            <select id="ea-kind" className="ctl" value={f.kind ?? ""} onChange={(e) => setF({ ...f, kind: e.target.value })}>
              <option value="">Every kind</option>{d.kinds.map((k) => <option key={k} value={k}>{KIND_WORDS[k] ?? k}</option>)}
            </select>
          </Field>
          <Field id="ea-office" label="Office">
            <select id="ea-office" className="ctl" value={f.office ?? ""} onChange={(e) => setF({ ...f, office: e.target.value })}>
              <option value="">Every office</option>{d.offices.map((o) => <option key={o.code} value={o.code}>{o.label} ({o.uses})</option>)}
            </select>
          </Field>
          <Field id="ea-q" label="Search"><input id="ea-q" className="ctl" value={f.q ?? ""} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Person, staff number, reference or address" /></Field>
        </div>
        <div className="row row--inline" style={{ margin: "8px 0" }}>
          <Btn kind="primary" onClick={() => go(href({ ...f, page: "" }))}>Apply filters</Btn>
          <Btn kind="ghost" onClick={() => go("/audit/exports?tab=enquiry")}>Clear filters</Btn>
        </div>
      </PBody>
      <DTable pageSize={0} cols={["When|mid", "Person", "Office", "Kind", "Filters", "Rows|num", "Reference", "Address"]}
        rows={d.rows.map((r) => [
          <span className="tnum sub2" key="w">{lagosDateTime(r.at)}</span>,
          <Two key="p" a={r.name ?? r.person_id} b={r.staff_number ?? ""} />,
          <span className="sub2" key="o">{r.office_label ?? officeLabel(r.office)}</span>,
          // V815: an income-report row names what was done (generated, printed, Excel, PDF); a print or a file is drawn as a warning, as an export is
          <Pil key="k" kind={r.kind === "EXPORT" || (r.kind === "INCOME_REPORT" && isTakenOut(r.filters)) ? "warn" : r.kind === "DETAIL" ? "info" : "grey"}>
            {KIND_WORDS[r.kind] ?? r.kind}{r.format ? ` · ${r.format}` : ""}{r.kind === "INCOME_REPORT" && accessActionWords(r.filters) ? ` · ${accessActionWords(r.filters)}` : ""}
          </Pil>,
          <span className="sub2" key="f" style={{ maxWidth: 380, display: "inline-block" }}>{filtersLine(r.filters)}</span>,
          <span className="tnum" key="n">{r.row_count == null ? "" : Number(r.row_count).toLocaleString()}</span>,
          <span className="tnum sub2" key="r">{r.reference ?? ""}</span>,
          <span className="tnum sub2" key="i">{r.ip ?? ""}</span>,
        ])} />
      <PBody>
        <div className="row row--inline">
          <Btn kind="ghost" disabled={d.page <= 1} onClick={() => go(href({ ...filters, page: String(d.page - 1) }))}>Previous</Btn>
          <span className="sub2 tnum">Page {d.page} of {pages}</span>
          <Btn kind="ghost" disabled={d.page >= pages} onClick={() => go(href({ ...filters, page: String(d.page + 1) }))}>Next</Btn>
        </div>
      </PBody>
    </Panel>
  );
}
