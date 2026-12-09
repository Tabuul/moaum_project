"use client";

/**
 * t/payoutstanding — V811: the outstanding-payment enquiry. For a category that keeps an obligation (school fees, GST, SIWES, Summer,
 * acceptance, transfer, hostel), every payer in scope with what is expected, what is paid (verified money), the balance and a status:
 * not paid, part paid, pending (a reference open and unexpired — a payment may be on its way, never counted as unpaid), paid, no charge,
 * or fee not stated. School fees are read for each student in their own current session (an MBBS student may stand a session behind).
 * The Finance Controller reads the College's payers alone (the API holds it).
 */
import { useState } from "react";
import { Btn, Note, Panel, PBody, Pil, Tiles, Two } from "@/components/proto/ui";
import { Field, money } from "@/components/proto/blocks";
import { SearchSelect } from "@/components/proto/SearchSelect";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import type { Problem } from "@/lib/api";
import { ProblemNotice } from "@/components/ProblemNotice";
import { brandedPrint, brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { OWED_ORDER, OWED_WORDS, appliedLines, lagosDateTime, naira, owedWord, scopeWords, type EnquiryOptions } from "@/lib/payment-enquiry";

export const OUT_KEYS = ["category", "session", "semester", "faculty", "dept", "programme", "level", "cohort", "adm", "sex", "sstatus", "q", "state", "page"] as const;

interface OwedRow {
  category: string; person_id: string; src: string; number: string | null; surname: string | null; other_names: string | null; faculty_code: string | null; faculty: string | null;
  dept_code: string | null; department: string | null; programme_code: string | null; programme: string | null; level: number | null; session: string | null;
  expected: number; paid: number; balance: number; status: string; pending: boolean; open_reference: string | null; note: string | null;
}
export interface OutstandingView {
  category: string; session: string | null; semester: number | null; sessionsRead: string[]; matchCount: number; page: number; size: number; state: string | null;
  totals: { status: string; n: number; expected: number; paid: number; balance: number; pending: number }[];
  rows: OwedRow[]; keptAt: string | null; refundsNetted: boolean; paymentsOnly: { code: string; label: string }[]; applied: Record<string, unknown>; exportId?: string;
}

type Read<T> = { ok: true; data: T } | { ok: false; problem: Problem };
async function read<T>(path: string): Promise<Read<T>> {
  try {
    const r = await fetch(`/api/bff/api/v1${path}`, { cache: "no-store" });
    const j = await r.json().catch(() => null);
    return r.ok ? { ok: true, data: j as T } : { ok: false, problem: (j && typeof j === "object" && "status" in j ? j : { status: r.status, title: r.statusText }) as Problem };
  } catch {
    return { ok: false, problem: { status: 0, title: "The portal could not be reached", detail: "Check the connection and try again." } };
  }
}

const BASE = "/finance/enquiry/outstanding";
const KIND: Record<string, "ok" | "warn" | "bad" | "grey" | "info"> = { PAID: "ok", PART_PAID: "info", PENDING: "warn", NOT_PAID: "bad", NO_CHARGE: "grey", NOT_STATED: "grey" };
const HEADERS = ["Name", "Matric / number", "Faculty", "Department", "Programme", "Level", "Session read", "Expected (NGN)", "Paid (NGN)", "Balance (NGN)", "Status", "Pending reference"];
const cells = (r: OwedRow): (string | number | null)[] => [[r.surname, r.other_names].filter(Boolean).join(", "), r.number ?? "", r.faculty ?? "", r.department ?? "", r.programme ?? "",
  r.level ?? "", r.session ?? "", Number(r.expected), Number(r.paid), Number(r.balance), owedWord(r.status) + (r.pending && r.status !== "PENDING" ? " (pending)" : ""), r.open_reference ?? ""];

/** the category opened when none is asked for: the first obligation category the office may read (V815), school fees when the API says nothing */
export function defaultCategory(o: Pick<EnquiryOptions, "outstandingCategories">): string {
  return o.outstandingCategories?.[0] ?? "SCHOOL_FEES";
}

/** `d` is null when the read was refused (a category the office may not read, a scope no faculty resolves): the controls stay, with the
 *  reason above them, so the person can choose another category */
export function Outstanding({ filters, options, d, officer, problem = null }: { filters: Record<string, string>; options: EnquiryOptions; d: OutstandingView | null; officer: string | null; problem?: Problem | null }) {
  const go = useQueryNav();
  const [draft, setDraft] = useState<Record<string, string>>(filters);
  const href = (f: Record<string, string>) => { const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); return `${BASE}?${q.toString()}`; };
  const set = (patch: Record<string, string>) => setDraft((x) => ({ ...x, ...patch, ...(patch.faculty !== undefined ? { dept: "", programme: "" } : {}), ...(patch.dept !== undefined ? { programme: "" } : {}) }));
  const o = options;
  const allowed = o.outstandingCategories?.length ? o.outstandingCategories : null;
  const obligations = o.categories.filter((c) => c.obligation && (!allowed || allowed.includes(c.code)));
  const dflt = defaultCategory(o);
  const scope = scopeWords(o);
  const catLabel = o.categories.find((c) => c.code === (d?.category ?? filters.category))?.label ?? d?.category ?? filters.category;
  const total = (s: string) => d?.totals.find((t) => t.status === s);
  const all = (d?.totals ?? []).reduce((a, t) => ({ n: a.n + Number(t.n), expected: a.expected + Number(t.expected), paid: a.paid + Number(t.paid), balance: a.balance + Number(t.balance) }), { n: 0, expected: 0, paid: 0, balance: 0 });
  const depts = o.departments.filter((x) => !draft.faculty || x.faculty_code === draft.faculty);
  const progs = o.programmes.filter((x) => (!draft.faculty || x.faculty_code === draft.faculty) && (!draft.dept || x.dept_code === draft.dept));
  const page = Number(filters.page || 1);
  const names = { faculties: Object.fromEntries(o.faculties.map((x) => [x.code, x.name])), departments: Object.fromEntries(o.departments.map((x) => [x.code, x.name])),
    programmes: Object.fromEntries(o.programmes.map((x) => [x.code, x.name])), cohorts: Object.fromEntries(o.cohorts.map((x) => [x.id, `${x.code} · ${x.name}`])) };

  async function collect(format: "XLSX" | "PDF"): Promise<OwedRow[] | null> {
    if (!d) return null;
    const base = new URLSearchParams(Object.entries({ ...filters, page: "" }).filter(([, v]) => v));
    base.set("size", "5000");
    const head = await read<OutstandingView>(`/finance/enquiry/outstanding?${base.toString()}&export=${format}&page=1`);
    if (!head.ok) { notifyProblem(head.problem, "The export was refused"); return null; }
    const rows = [...head.data.rows];
    for (let p = 2; rows.length < head.data.matchCount && p < 100; p++) {
      const next = await read<OutstandingView>(`/finance/enquiry/outstanding?${base.toString()}&exportId=${head.data.exportId}&page=${p}`);
      if (!next.ok) { notifyProblem(next.problem, "The export stopped"); return null; }
      if (!next.data.rows.length) break;
      rows.push(...next.data.rows);
    }
    if (rows.length !== head.data.matchCount) {
      notifyProblem({ status: 409, title: "The export did not read every matching row", detail: "Nothing was saved. Try again." });
      return null;
    }
    return rows;
  }
  const meta = (rows: OwedRow[]): [string, string][] => [
    ["Category", catLabel], ["Session", d?.session ?? `each student's own (${d?.sessionsRead.join(", ") || "none"})`], ...(d?.semester ? [["Semester", String(d.semester)] as [string, string]] : []),
    ...appliedLines(d?.applied ?? {}, names).filter(([k]) => k !== "Categories" && k !== "Session"), ...(filters.state ? [["Status", owedWord(filters.state)] as [string, string]] : []),
    ["Payers", `${rows.length.toLocaleString("en-GB")} of ${rows.length.toLocaleString("en-GB")} matching`],
    ["Expected", naira(rows.reduce((a, r) => a + Number(r.expected), 0))], ["Paid (verified)", naira(rows.reduce((a, r) => a + Number(r.paid), 0))],
    ["Balance", naira(rows.reduce((a, r) => a + Number(r.balance), 0))], ["Generated", lagosDateTime(new Date().toISOString())], ["Prepared by", officer ?? "The signed-in officer"],
  ];
  async function toExcel() {
    const rows = await collect("XLSX");
    if (!rows) return;
    const serial = docSerial("OWE");
    downloadBlob(await brandedXlsx("Outstanding payments", HEADERS, rows.map(cells), { sheetName: "Outstanding", serial, sub: `${catLabel} · ${scope}`, meta: meta(rows), dateTime: true }),
      `outstanding-${serial.replace(/\//g, "-")}.xlsx`);
    notify(`${rows.length.toLocaleString()} payers exported`);
  }
  async function toPdf() {
    const w = window.open("", "_blank");
    const rows = await collect("PDF");
    if (!rows) { w?.close(); return; }
    const body = rows.map(cells);
    body.push(["Total", "", "", "", "", "", "", rows.reduce((a, r) => a + Number(r.expected), 0), rows.reduce((a, r) => a + Number(r.paid), 0), rows.reduce((a, r) => a + Number(r.balance), 0), "", ""]);
    brandedPrint("Outstanding payments", `${catLabel} · ${scope}`, HEADERS, body, docSerial("OWE"), { meta: meta(rows), generatedBy: officer, window: w, orientation: "landscape" });
  }

  const controls = (
    <Panel title="Filters" right={<span className="row row--inline">
      <Btn kind="ghost" onClick={() => go(href({ category: draft.category || dflt }))}>Clear filters</Btn>
      <Btn kind="primary" onClick={() => go(href({ ...draft, page: "" }))}>Apply filters</Btn>
    </span>}>
      <PBody>
        <div className="grid grid--4">
          <Field id="po-cat" label="Category">
            <select id="po-cat" className="ctl" value={draft.category} onChange={(e) => set({ category: e.target.value })}>
              {obligations.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </Field>
          <Field id="po-ses" label="Session">
            <SearchSelect id="po-ses" value={draft.session ?? ""} allLabel={draft.category === "SCHOOL_FEES" ? "Each student's own" : "The current session"} placeholder="Search a session…"
              options={o.sessions.map((s) => ({ value: s, label: s }))} onChange={(v) => set({ session: v })} />
          </Field>
          <Field id="po-sem" label="Semester">
            <select id="po-sem" className="ctl" value={draft.semester ?? ""} onChange={(e) => set({ semester: e.target.value })}>
              <option value="">The whole session</option><option value="1">First</option><option value="2">Second</option><option value="3">Summer</option>
            </select>
          </Field>
          <Field id="po-q" label="Search"><input id="po-q" className="ctl" value={draft.q ?? ""} onChange={(e) => set({ q: e.target.value })} placeholder="Name or number" /></Field>
          <Field id="po-fac" label="Faculty">
            <SearchSelect id="po-fac" value={draft.faculty ?? ""} allLabel={o.college ? "All the College's faculties" : "All faculties"} placeholder="Search a faculty…"
              options={o.faculties.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ faculty: v })} />
          </Field>
          <Field id="po-dept" label="Department">
            <SearchSelect id="po-dept" value={draft.dept ?? ""} allLabel="All departments" placeholder="Search a department…"
              options={depts.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ dept: v })} />
          </Field>
          <Field id="po-prog" label="Programme">
            <SearchSelect id="po-prog" value={draft.programme ?? ""} allLabel="All programmes" placeholder="Search a programme…"
              options={progs.map((x) => ({ value: x.code, label: x.name }))} onChange={(v) => set({ programme: v })} />
          </Field>
          <Field id="po-lvl" label="Level">
            <select id="po-lvl" className="ctl" value={draft.level ?? ""} onChange={(e) => set({ level: e.target.value })}>
              <option value="">All levels</option>{o.levels.map((l) => <option key={l} value={l}>{l} Level</option>)}
            </select>
          </Field>
          <Field id="po-coh" label="MBBS cohort">
            <SearchSelect id="po-coh" value={draft.cohort ?? ""} allLabel="Any cohort" placeholder="Search a cohort…"
              options={o.cohorts.map((x) => ({ value: x.id, label: `${x.code} · ${x.name}` }))} onChange={(v) => set({ cohort: v })} />
          </Field>
          <Field id="po-sx" label="Gender">
            <select id="po-sx" className="ctl" value={draft.sex ?? ""} onChange={(e) => set({ sex: e.target.value })}>
              <option value="">Any</option><option value="F">Female</option><option value="M">Male</option>
            </select>
          </Field>
        </div>
      </PBody>
    </Panel>
  );
  if (!d) return <>{problem ? <ProblemNotice problem={problem} /> : null}{controls}</>;

  return (
    <>
      <Note kind="info" title="Expected against verified payments">
        Paid is money confirmed and not archived{d.refundsNetted ? ", net of refunds" : " — the school-fees engine does not net refunds, as the School Fees Report reads it"}. A payer with a
        reference open and unexpired is pending — a payment may be on its way — and is never counted as not paid. A fee not stated is read as such, never as paid.
        {d.category === "SCHOOL_FEES" ? " Each student is read in their own current session (an MBBS student may stand a session behind); a past session is not this engine's — the Historical Fees account reads it." : ""}
        {d.keptAt ? ` The GST/EPS population was worked out at ${lagosDateTime(d.keptAt)}; a payment of the last few minutes may still read unpaid.` : ""}
      </Note>

      {controls}

      <Tiles cls="grid--5" items={[
        ["Payers", all.n.toLocaleString(), null, `${naira(all.expected)} expected`, href({ ...filters, state: "", page: "" })],
        ...OWED_ORDER.map((s) => [OWED_WORDS[s], Number(total(s)?.n ?? 0).toLocaleString(), s === "NOT_PAID" && total(s) ? "var(--red-ink)" : s === "PENDING" && total(s) ? "var(--amber-ink)" : null,
          s === "PENDING" ? "a reference open — not counted unpaid" : s === "NOT_STATED" ? "no fee stated" : naira(total(s)?.balance ?? 0) + " balance",
          href({ ...filters, state: s, page: "" })] as [string, string, string | null, string, string]),
      ]} />
      <p className="sub2" style={{ margin: "var(--s-2) 0" }}>
        {scope}. Yet to pay: {(Number(total("NOT_PAID")?.n ?? 0) + Number(total("PART_PAID")?.n ?? 0)).toLocaleString()} ({naira(all.balance)} outstanding).
        Categories that keep no obligation — {d.paymentsOnly.map((x) => x.label).join(", ")} — are payments only: who is yet to pay them cannot be counted.
      </p>

      <Panel title={`${catLabel}${filters.state ? ` · ${owedWord(filters.state)}` : ""}`} right={<span className="row row--inline">
        <Btn kind="ghost" disabled={!d.matchCount} onClick={toExcel}>Export Excel</Btn>
        <Btn kind="ghost" disabled={!d.matchCount} onClick={toPdf}>Export PDF</Btn>
      </span>}>
        <PBody>
          {d.rows.length ? (
            <div style={{ overflowX: "auto" }}>
              <table className="tbl tbl--data">
                <thead><tr><th>S/N</th><th>Name</th><th>Faculty</th><th>Department</th><th>Programme</th><th>Level</th><th>Session read</th>
                  <th className="num">Expected</th><th className="num">Paid</th><th className="num">Balance</th><th>Status</th></tr></thead>
                <tbody>
                  {d.rows.map((r, i) => (
                    <tr key={`${r.person_id}-${r.session}`}>
                      <td className="tnum">{(page - 1) * d.size + i + 1}</td>
                      <td><Two a={[r.surname, r.other_names].filter(Boolean).join(", ")} b={r.number ?? ""} /></td>
                      <td className="sub2">{r.faculty ?? "—"}</td><td className="sub2">{r.department ?? "—"}</td><td className="sub2">{r.programme ?? "—"}</td>
                      <td className="tnum">{r.level ?? ""}</td><td className="tnum sub2">{r.session ?? ""}</td>
                      <td className="num tnum">{money(Number(r.expected))}</td><td className="num tnum">{money(Number(r.paid))}</td><td className="num"><b className="tnum">{money(Number(r.balance))}</b></td>
                      <td><Pil kind={KIND[r.status] ?? "grey"}>{owedWord(r.status)}</Pil>{r.pending && r.status !== "PENDING" ? <div className="sub2">a reference is open</div> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="sub2">No payer matches these filters.</div>}
          <div className="row row--inline" style={{ marginTop: 8 }}>
            <Btn kind="ghost" disabled={page <= 1} onClick={() => go(href({ ...filters, page: String(page - 1) }))}>Previous</Btn>
            <span className="sub2 tnum">{d.matchCount ? `${((page - 1) * d.size + 1).toLocaleString()}–${Math.min(page * d.size, d.matchCount).toLocaleString()} of ${d.matchCount.toLocaleString()}` : ""}</span>
            <Btn kind="ghost" disabled={page * d.size >= d.matchCount} onClick={() => go(href({ ...filters, page: String(page + 1) }))}>Next</Btn>
          </div>
        </PBody>
      </Panel>
    </>
  );
}
