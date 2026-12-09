"use client";

/**
 * t/payenquiry — V811: the payment enquiry. Every payment of the five payers (students, applicants, postgraduate and JUPEB candidates,
 * transfer applicants) the filters match, with one status each; the cards and charts follow every filter and a click sets the filter it
 * shows; the results page by keyset over the set as it stood when it was first read, so an Excel or PDF holds exactly the rows the
 * filters match (the API refuses one too large, never sends a part). The College's Finance Controller is held to the College by the API.
 */
import { useState } from "react";
import type { Problem } from "@/lib/api";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tiles, Two } from "@/components/proto/ui";
import { Modal, money } from "@/components/proto/blocks";
import { Donut, HBars, VZ } from "@/components/proto/vz";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { useJson } from "@/lib/use-json";
import { brandedPrint, brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import {
  EMPTY_FILTERS, EXPORT_HEADERS, STATUS_KIND, STATUS_WORDS, apiQuery, appliedLines, drill, exportCells, gatewayWord, lagosDateTime,
  outstandingHref, pageHref, payerName, receivedTotal, rowsSummary, scopeTitle, scopeWords as scopeOf, statusWord, walletCoveredWords, withFilters, type EnquiryFilters, type EnquiryOptions, type EnquiryRow,
} from "@/lib/payment-enquiry";
import { EnquiryFilterBar } from "./EnquiryFilterBar";

export type { EnquiryOptions };
export interface PaymentsPage {
  rows: EnquiryRow[]; matchCount: number | null; matchTotal: number | string | null; next: string | null; asOf: string; sort: string; limit: number;
  applied: Record<string, unknown>; exportId?: string; queryId?: string;
}
export interface Breakdown {
  dim: string; key: string | null; label: string | null; n: number; ok: number; pending: number; expired: number; superseded: number; reversed_n: number; refunded_n: number;
  received: number | string; refunded: number | string; reversed: number | string;
}
export interface SummaryView {
  cards: Record<string, number | string>; by: Record<string, Breakdown[]>; asOf: string; applied: Record<string, unknown>;
  yetToPay: { available: boolean; reason?: string; category?: string; session?: string | null; owing?: number; not_paid?: number; part_paid?: number; pending?: number; balance?: number | string };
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

const BASE = "/finance/enquiry";
const PALETTE = [VZ.s1, VZ.s2, VZ.s3, VZ.s4, VZ.s5, VZ.seq, VZ.warn, VZ.crit];
const STATUS_COLOUR: Record<string, string> = { SUCCESSFUL: VZ.good, PART_REFUNDED: VZ.s1, REFUNDED: VZ.s5, REVERSED: VZ.crit, PENDING: VZ.warn, EXPIRED: VZ.axis, SUPERSEDED: VZ.grid };
const naira = (v: number | string | null | undefined) => money(Number(v ?? 0));
const n = (v: number | string | null | undefined) => Number(v ?? 0);

export function PaymentEnquiry({ filters, options, page, summary, officer, asOfPin = null }: { filters: EnquiryFilters; options: EnquiryOptions; page: PaymentsPage; summary: SummaryView; officer: string | null; asOfPin?: string | null }) {
  const go = useQueryNav();
  const [draft, setDraft] = useState<EnquiryFilters>(filters);
  const set = (patch: Partial<EnquiryFilters>) => setDraft((d) => withFilters(d, patch));
  const apply = (f: EnquiryFilters) => go(pageHref(BASE, f));
  // a figure counted under the University's current session (chosen by default) keeps it when clicked: the list then matches the bar
  const defaulted = page.applied.sessionDefaulted && !filters.session ? { session: String(page.applied.session) } : {};
  const pick = (dim: string, key: string | null) => { const p = drill(dim, key); if (p) apply(withFilters(filters, { ...defaulted, ...p })); };
  const o = options;
  const names = {
    faculties: Object.fromEntries(o.faculties.map((x) => [x.code, x.name])), departments: Object.fromEntries(o.departments.map((x) => [x.code, x.name])),
    programmes: Object.fromEntries(o.programmes.map((x) => [x.code, x.name])), cohorts: Object.fromEntries(o.cohorts.map((x) => [x.id, `${x.code} · ${x.name}`])),
    categories: Object.fromEntries(o.categories.map((x) => [x.code, x.label])),
  };
  const c = summary.cards;
  const by = (dim: string) => summary.by[dim] ?? [];
  const label = (b: Breakdown) => (b.dim === "LEVEL" ? (b.key ? `${b.key} Level` : "No level") : b.dim === "STATUS" ? statusWord(b.key) : b.label ?? b.key ?? "None");
  const scopeWords = scopeOf(o);   // V815: the office's own words (a faculty's name, the College's faculties, the University)
  const held = o.college || o.scope?.kind === "FACULTY" || o.scope?.kind === "COLLEGE";
  const yet = summary.yetToPay;

  return (
    <>
      <Note kind="info" title={scopeTitle(o)}>
        Each payment reads one status: successful, part refunded, refunded, reversed, pending (a reference not yet paid, never money), expired unpaid, or
        superseded (an unpaid reference replaced by a later paid one — left out of every count). Money received is confirmed and not reversed; a credit carried
        from an earlier session and a NELFUND wallet settlement are shown apart, never added to it.{held ? " Another faculty's payments are never read here." : ""}
      </Note>

      <Chips filters={filters} asOfPin={asOfPin} />

      <EnquiryFilterBar draft={draft} set={set} setDraft={setDraft} options={o} apply={() => apply(draft)} clear={() => apply(EMPTY_FILTERS)}
        sessionAllLabel={o.college || draft.from || draft.to ? "All sessions" : "The current session"} />

      <Tiles items={[
        ["Total received", naira(c.received), "var(--green-ink)", `net of refunds ${naira(c.net)}`, pageHref(BASE, withFilters(filters, { status: "SUCCESSFUL,PART_REFUNDED,REFUNDED" }))],
        ["Successful", n(c.ok).toLocaleString(), null, "confirmed, not reversed", pageHref(BASE, withFilters(filters, { status: "SUCCESSFUL,PART_REFUNDED,REFUNDED" }))],
        ["Pending", n(c.pending).toLocaleString(), n(c.pending) ? "var(--amber-ink)" : null, "references not yet paid — not money", pageHref(BASE, withFilters(filters, { status: "PENDING" }))],
        ["Expired unpaid", n(c.expired).toLocaleString(), null, "gateway failures are in each payment's detail", pageHref(BASE, withFilters(filters, { status: "EXPIRED" }))],
        ["Refunded", naira(c.refunded), null, `${n(c.refunded_n).toLocaleString()} payments refunded in part or in full${n(c.untied_refunds) ? `; ${naira(c.untied_refunds)} more refunded naming no payment (taken off net)` : ""}`, pageHref(BASE, withFilters(filters, { status: "REFUNDED,PART_REFUNDED" }))],
        ["Reversed", naira(c.reversed), n(c.reversed) ? "var(--red-ink)" : null, `${n(c.reversed_n).toLocaleString()} payments`, pageHref(BASE, withFilters(filters, { status: "REVERSED" }))],
        ["Students who paid", n(c.students_paid).toLocaleString(), null, `and ${n(c.applicants_paid).toLocaleString()} applicants who paid`],
        ["Students yet to pay", yet.available ? n(yet.owing).toLocaleString() : "—", yet.available && n(yet.owing) ? "var(--red-ink)" : null,
          yet.available ? `${n(yet.not_paid)} not paid, ${n(yet.part_paid)} part paid; ${n(yet.pending)} pending apart` : yet.reason,
          yet.available ? outstandingHref(BASE, filters, String(yet.category), yet.session ? String(yet.session) : null) : undefined],
      ]} />
      <p className="sub2" style={{ margin: "var(--s-2) 0" }}>
        Settled from the wallet: {naira(c.wallet)} (an old-portal E-Wallet fee as far as its imported top-ups cover it) · carried from an earlier session: {naira(c.carried)} — neither is counted as received.
        {n(c.funders) ? ` Credited by funders (NELFUND, sponsors) into students' wallets: ${naira(c.funders)}.` : ""} {scopeWords}.
        {page.applied.sessionDefaulted ? ` No session or dates were chosen, so the University's current session (${String(page.applied.session)}) is read.` : ""}
      </p>

      <div className="grid grid--2">
        <Panel title="Successful and failed" right="click to filter">
          <PBody><Donut capLabel="payments" capValue={n(c.n).toLocaleString()} onPick={(i) => pick("STATUS", by("STATUS").find((b) => statusWord(b.key) === i.l)?.key ?? null)}
            items={by("STATUS").map((b) => ({ l: statusWord(b.key), v: n(b.n), c: STATUS_COLOUR[b.key ?? ""] ?? VZ.axis }))} /></PBody>
        </Panel>
        <Panel title="By category" right="money received · click to filter">
          <PBody><Donut capLabel="received" capValue={naira(c.received)} fmt={(v) => money(v)} onPick={(i, k) => pick("CATEGORY", by("CATEGORY")[k]?.key ?? null)}
            items={by("CATEGORY").map((b, k) => ({ l: label(b), v: n(b.received), c: PALETTE[k % PALETTE.length] }))} /></PBody>
        </Panel>
        <Panel title="By month" right="money received">
          <PBody><HBars fmt={(v) => money(v)} items={[...by("MONTH")].sort((a, b) => String(a.key).localeCompare(String(b.key))).map((b) => ({ l: String(b.key), v: n(b.received) }))}
            onPick={(i) => pick("MONTH", i.l)} /></PBody>
        </Panel>
        <Panel title="By session" right="money received">
          <PBody><HBars fmt={(v) => money(v)} items={[...by("SESSION")].sort((a, b) => String(b.key).localeCompare(String(a.key))).map((b) => ({ l: String(b.key), v: n(b.received) }))}
            onPick={(i) => pick("SESSION", i.l)} /></PBody>
        </Panel>
        {(["DEPARTMENT", "PROGRAMME", "LEVEL", "COHORT"] as const).map((dim) => {
          const rows = [...by(dim)].sort((a, b) => n(b.received) - n(a.received)).slice(0, 15);
          return (
            <Panel key={dim} title={`By ${dim === "COHORT" ? "MBBS cohort" : dim.toLowerCase()}`} right="money received · click to filter">
              <PBody>{rows.length ? <HBars fmt={(v) => money(v)} items={rows.map((b) => ({ l: label(b), v: n(b.received) }))} onPick={(_, k) => pick(dim, rows[k]?.key ?? null)} />
                : <div className="sub2">Nothing to show for these filters.</div>}</PBody>
            </Panel>
          );
        })}
      </div>
      {by("OTHER").length ? (
        <Panel title="Payments the categories read as Other" right="by their own label">
          <PBody>
            <div className="sub2" style={{ marginBottom: 8 }}>The old portal&apos;s labels the categories do not recognise fall to Other; the Bursar gives them a category on the Analytics categories screen.</div>
            <HBars fmt={(v) => money(v)} items={[...by("OTHER")].sort((a, b) => n(b.received) - n(a.received)).slice(0, 15).map((b) => ({ l: String(b.key), v: n(b.received) }))}
              onPick={(i) => pick("OTHER", i.l)} />
          </PBody>
        </Panel>
      ) : null}

      <Results key={`${page.asOf}|${apiQuery(filters)}`} filters={filters} first={page} names={names} officer={officer} scopeWords={scopeWords} asOfPin={asOfPin} />
    </>
  );
}

/** V815: what the address holds beyond the filter bar — one report item, the money-received flag, and the instant a report read at */
function Chips({ filters, asOfPin }: { filters: EnquiryFilters; asOfPin: string | null }) {
  const chips: { key: string; text: string; href: string }[] = [];
  if (filters.item) chips.push({ key: "item", text: `Item: ${filters.item}`, href: pageHref(BASE, withFilters(filters, { item: "" })) });
  if (filters.received) chips.push({ key: "received", text: "Money received only", href: pageHref(BASE, withFilters(filters, { received: "" })) });
  // a link without asOf: the enquiry then reads as of now (the page's asOf is not one of the filters, so no other link carries it)
  if (asOfPin) chips.push({ key: "asof", text: `As of ${lagosDateTime(asOfPin)} (the report's time)`, href: pageHref(BASE, filters) });
  if (!chips.length) return null;
  return (
    <div className="row row--inline" role="group" aria-label="Held by the report you came from" style={{ margin: "var(--s-2) 0" }}>
      {chips.map((c) => (
        <span key={c.key} className="row row--inline" style={{ gap: 2 }}>
          <Pil kind="info">{c.text}</Pil>
          <LinkBtn kind="ghost" href={c.href} aria-label={`Remove: ${c.text}`}>×</LinkBtn>
        </span>
      ))}
    </div>
  );
}

function Results({ filters, first, names, officer, scopeWords, asOfPin }: { filters: EnquiryFilters; first: PaymentsPage;
  names: Parameters<typeof appliedLines>[1]; officer: string | null; scopeWords: string; asOfPin: string | null }) {
  const go = useQueryNav();
  const [pages, setPages] = useState<PaymentsPage[]>([first]);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState(filters.q);
  const [open, setOpen] = useState<string | null>(null);
  const page = pages[at];
  const match = first.matchCount ?? 0;
  const sort = first.sort;

  async function next() {
    if (pages[at + 1]) { setAt(at + 1); return; }
    if (!page.next) return;
    setBusy(true);
    const r = await read<PaymentsPage>(`/finance/enquiry/payments?${apiQuery(filters, { limit: first.limit, asOf: first.asOf, after: page.next, queryId: first.queryId })}`);
    setBusy(false);
    if (!r.ok) { notifyProblem(r.problem); return; }
    setPages([...pages, r.data]);
    setAt(at + 1);
  }

  /** every row the filters match, page by page over the set as the export's first page found it; the API refuses one too large */
  async function collect(format: "XLSX" | "PDF"): Promise<{ rows: EnquiryRow[]; asOf: string } | null> {
    const head = await read<PaymentsPage>(`/finance/enquiry/payments?${apiQuery(filters, { limit: 5000, export: format, asOf: asOfPin })}`);
    if (!head.ok) { notifyProblem(head.problem, "The export was refused"); return null; }
    const rows = [...head.data.rows];
    let cursor = head.data.next;
    while (cursor) {
      const p = await read<PaymentsPage>(`/finance/enquiry/payments?${apiQuery(filters, { limit: 5000, exportId: head.data.exportId, asOf: head.data.asOf, after: cursor })}`);
      if (!p.ok) { notifyProblem(p.problem, "The export stopped"); return null; }
      rows.push(...p.data.rows);
      cursor = p.data.next;
    }
    if (rows.length !== (head.data.matchCount ?? 0)) {
      notifyProblem({ status: 409, title: "The export did not read every matching row", detail: "Nothing was saved. Try again." });
      return null;
    }
    return { rows, asOf: head.data.asOf };
  }

  const meta = (rows: EnquiryRow[], asOf: string): [string, string][] => [
    ...appliedLines(first.applied, names), ...rowsSummary(rows), ["As of", lagosDateTime(asOf)], ["Prepared by", officer ?? "The signed-in officer"],
  ];

  async function toExcel() {
    const got = await collect("XLSX");
    if (!got) return;
    const serial = docSerial("PEQ");
    const blob = await brandedXlsx("Payment enquiry", EXPORT_HEADERS, got.rows.map(exportCells), { sheetName: "Payments", serial, sub: scopeWords, meta: meta(got.rows, got.asOf), dateTime: true });
    downloadBlob(blob, `payment-enquiry-${serial.replace(/\//g, "-")}.xlsx`);
    notify(`${got.rows.length.toLocaleString()} payments exported`);
  }

  async function toPdf() {
    const w = window.open("", "_blank");
    const got = await collect("PDF");
    if (!got) { w?.close(); return; }
    const headers = ["Name", "Matric / number", "Department", "Programme", "Level", "Session", "Purpose", "Payment date", "Reference", "Receipt", "Channel", "Amount (NGN)", "Status"];
    const rows: (string | number | null)[][] = got.rows.map((r) => {
      const x = exportCells(r);
      return [x[0], x[1], x[3], x[4], x[5], x[7], x[8], x[9], x[10], x[12], x[13], x[15], x[17]];
    });
    rows.push(["Total received", "", "", "", "", "", "", "", "", "", "", receivedTotal(got.rows), ""]);
    brandedPrint("Payment enquiry", scopeWords, headers, rows, docSerial("PEQ"), { meta: meta(got.rows, got.asOf), generatedBy: officer, window: w, orientation: "landscape" });
  }

  const sortBy = (s: string) => go(pageHref(BASE, { ...filters, sort: s }));
  const arrow = (key: "date" | "amount") => (sort.startsWith(key) ? (sort.endsWith("desc") ? " ↓" : " ↑") : "");
  const start = pages.slice(0, at).reduce((a, p) => a + p.rows.length, 0);

  return (
    <Panel title="Payments" right={<span className="row row--inline">
      <Btn kind="ghost" disabled={!match} onClick={toExcel}>Export Excel</Btn>
      <Btn kind="ghost" disabled={!match} onClick={toPdf}>Export PDF</Btn>
    </span>}>
      <PBody>
        <form className="row row--inline" onSubmit={(e) => { e.preventDefault(); go(pageHref(BASE, { ...filters, q })); }} style={{ marginBottom: 8 }}>
          <input className="ctl" aria-label="Search the payments" placeholder="Search a name, number, reference or receipt" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 280 }} />
          <Btn kind="ghost" type="submit">Search</Btn>
          <span className="sub2 tnum">{match.toLocaleString()} match · {naira(first.matchTotal)} received</span>
        </form>
        {page.rows.length ? (
          <div style={{ overflowX: "auto" }}>
            <table className="tbl tbl--data">
              <thead><tr>
                <th>S/N</th><th>Name</th><th>Faculty</th><th>Department</th><th>Programme</th><th>Level</th><th>Cohort</th><th>Session</th><th>Purpose</th>
                <th><button type="button" className="lnk" onClick={() => sortBy(sort === "date_desc" ? "date_asc" : "date_desc")}>Payment date{arrow("date")}</button></th>
                <th>Reference</th><th>Receipt</th><th>Channel</th>
                <th className="num"><button type="button" className="lnk" onClick={() => sortBy(sort === "amount_desc" ? "amount_asc" : "amount_desc")}>Amount{arrow("amount")}</button></th>
                <th>Status</th><th>Action</th>
              </tr></thead>
              <tbody>
                {page.rows.map((r, i) => (
                  <tr key={r.payment_id}>
                    <td className="tnum">{start + i + 1}</td>
                    <td><Two a={payerName(r)} b={r.number ?? ""} /></td>
                    <td className="sub2">{r.faculty ?? "—"}</td>
                    <td className="sub2">{r.department ?? "—"}</td>
                    <td className="sub2">{r.programme ?? "—"}</td>
                    <td className="tnum">{r.level ?? ""}</td>
                    <td className="sub2">{r.cohort ?? ""}</td>
                    <td className="tnum sub2">{r.session ?? ""}</td>
                    <td className="sub2">{r.purpose_code !== "OTHER" && r.purpose_label ? r.purpose_label : r.purpose ?? r.category_label}</td>
                    <td className="tnum sub2">{lagosDateTime(r.paid_on)}</td>
                    <td className="tnum sub2">{r.reference}</td>
                    <td className="tnum sub2">{r.receipt_no ?? ""}</td>
                    <td className="sub2">{r.channel ?? ""}{r.gateway ? <div className="sub2">{gatewayWord(r.gateway)}</div> : null}</td>
                    <td className="num"><b className="tnum">{naira(r.amount)}</b>{walletCoveredWords(r) ? <div className="sub2">{walletCoveredWords(r)}</div> : null}</td>
                    <td><Pil kind={STATUS_KIND[r.status] ?? "grey"}>{STATUS_WORDS[r.status] ?? r.status}</Pil></td>
                    <td><Btn kind="ghost" onClick={() => setOpen(r.reference)}>Details</Btn></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="sub2">No payment matches these filters.</div>}
        <div className="row row--inline" style={{ marginTop: 8 }}>
          <Btn kind="ghost" disabled={at === 0 || busy} onClick={() => setAt(at - 1)}>Previous</Btn>
          <span className="sub2 tnum">{page.rows.length ? `${(start + 1).toLocaleString()}–${(start + page.rows.length).toLocaleString()} of ${match.toLocaleString()}` : ""}</span>
          <Btn kind="ghost" disabled={busy || (!pages[at + 1] && !page.next)} onClick={next}>Next</Btn>
        </div>
      </PBody>
      {open ? <Detail reference={open} officer={officer} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}

interface DetailView extends EnquiryRow {
  events: { at: string; gateway: string; source: string; event: string; outcome: string; status: string | null; amount: number | null; gateway_reference: string | null; resolution: string | null }[];
  attempts: { at: string; gateway: string; kind: string | null; checked_at: string | null; checks: number }[];
  refunds: { reference: string; amount: number; state: string; proposed_at: string; paid_on: string | null; reason: string | null }[];
  reversals: { kind: string; amount: number; confirmed_at: string | null; reversed_at: string | null }[];
  reversal_notices: { at: string; amount: number | null; state: string }[];
  swaps: { ref: string; kind: string; status: string; amount: number; initiated_at: string }[];
  reallocations: { ref: string; kind: string; status: string; amount: number; from_purpose: string; to_purpose: string; initiated_at: string }[];
  archives: { ref: string; state: string; outcome: string | null; archived_at: string }[];
}

/** one payment: who paid, for what, when, by which gateway, and everything that happened to it — gateway failures appear here */
function Detail({ reference, officer, onClose }: { reference: string; officer: string | null; onClose: () => void }) {
  const got = useJson<DetailView>(`/api/bff/api/v1/finance/enquiry/payments/${encodeURIComponent(reference)}`);
  const d = got.data;
  function receipt() {
    if (!d) return;
    brandedPrint("Payment receipt", `${payerName(d)} · ${d.number ?? ""}`, ["Item", "Detail"], [
      ["Purpose", d.purpose_code !== "OTHER" && d.purpose_label ? d.purpose_label : d.purpose ?? d.category_label ?? ""], ["Session", d.session ?? ""],
      ["Transaction reference", d.reference], ["Gateway reference", d.gateway_reference ?? ""], ["Receipt number", d.receipt_no ?? ""],
      ["Payment date", lagosDateTime(d.paid_on)], ["Channel", d.channel ?? ""], ["Amount (NGN)", Number(d.amount)], ["Status", statusWord(d.status)],
    ], docSerial("RCP"), { generatedBy: officer, orientation: "portrait" });
  }
  const kv = (k: string, v: React.ReactNode) => <div className="kv" key={k}><span className="k">{k}</span><span className="v">{v || "—"}</span></div>;
  return (
    <Modal title={`Payment ${reference}`} sub={d ? `${payerName(d)} · ${d.number ?? ""}` : undefined} wide onClose={onClose}
      foot={<span className="row row--inline">{d && d.received ? <Btn kind="ghost" onClick={receipt}>Print receipt</Btn> : null}<Btn kind="primary" onClick={onClose}>Close</Btn></span>}>
      {got.failed ? <Note kind="bad" title="The payment could not be read">{got.failed}</Note> : !d ? <div className="sub2">Reading the payment…</div> : (
        <>
          <div className="grid grid--2">
            <div>
              {kv("Student / payer", `${payerName(d)} · ${d.number ?? ""}`)}
              {kv("Faculty", d.faculty)}{kv("Department", d.department)}{kv("Programme", d.programme)}{kv("Level", d.level ? `${d.level} Level` : "")}
              {kv("Category", d.category_label)}{kv("Purpose", d.purpose)}{kv("Session", d.session)}{kv("Semester", d.semester ? String(d.semester) : "")}
            </div>
            <div>
              {kv("Transaction reference", d.reference)}{kv("Gateway reference", d.gateway_reference)}{kv("Receipt", d.receipt_no)}
              {kv("Initiated", lagosDateTime(d.generated_at))}{kv("Paid", lagosDateTime(d.confirmed_at))}{kv("Amount", <>{naira(d.amount)}{walletCoveredWords(d) ? <div className="sub2">{walletCoveredWords(d)}</div> : null}</>)}
              {kv("Channel", d.channel)}{kv("Gateway", gatewayWord(d.gateway))}
              {kv("Verification", <Pil kind={STATUS_KIND[d.status] ?? "grey"}>{statusWord(d.status)}</Pil>)}{kv("Refunded", naira(d.refunded))}
            </div>
          </div>
          {[["Refunds", d.refunds.map((x) => `${x.reference} · ${naira(x.amount)} · ${x.state.toLowerCase()}${x.paid_on ? ` · paid ${x.paid_on}` : ""}`)],
            ["Reversal", [...d.reversals.map((x) => `${x.kind === "BURSARY_REVERSAL" ? "Reversed by the Bursary" : "Reversed by Interswitch"} · ${naira(x.amount)} · ${lagosDateTime(x.reversed_at)}`),
              ...d.reversal_notices.map((x) => `PAYDirect reversal notice · ${naira(x.amount)} · ${lagosDateTime(x.at)} · ${x.state.toLowerCase()}`)]],
            ["Gateway", [...d.events.map((x) => `${lagosDateTime(x.at)} · ${gatewayWord(x.gateway)} · ${x.event} · ${x.outcome}${x.resolution ? ` · resolved: ${x.resolution}` : ""}`),
              ...d.attempts.map((x) => `${lagosDateTime(x.at)} · checkout opened on ${gatewayWord(x.gateway)}${x.checks ? ` · checked ${x.checks} times` : ""}`)]],
            ["Corrections", [...d.swaps.map((x) => `Swap ${x.ref} · ${x.status.toLowerCase()} · ${lagosDateTime(x.initiated_at)}`),
              ...d.reallocations.map((x) => `Reallocation ${x.ref} · ${x.from_purpose} → ${x.to_purpose} · ${x.status.toLowerCase()}`),
              ...d.archives.map((x) => `Archive ${x.ref} · ${x.state.toLowerCase()}${x.outcome ? ` · ${x.outcome.toLowerCase()}` : ""}`)]],
          ].map(([title, lines]) => (
            <div key={title as string} style={{ marginTop: "var(--s-3)" }}>
              <div className="eyebrow">{title as string}</div>
              {(lines as string[]).length ? <ul className="sub2" style={{ margin: "4px 0 0 18px" }}>{(lines as string[]).map((l, i) => <li key={i}>{l}</li>)}</ul>
                : <div className="sub2">None.</div>}
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}

