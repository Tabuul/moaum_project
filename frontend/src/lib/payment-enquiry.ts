/**
 * V811: the payment enquiry's pure logic — its filters read from and written to the address bar, the date presets, the words for
 * each status, what a click on a chart or a card sets, the keyset cursor, and the rows and heading of an export. No JSX and no "@/"
 * imports: node:test reads it as it stands (payment-enquiry.test.ts).
 */

/** every filter the enquiry reads, as the address bar carries it (category and status may carry several, comma-separated) */
export interface EnquiryFilters {
  preset: string; from: string; to: string; session: string; semester: string;
  faculty: string; dept: string; programme: string; level: string; cohort: string; adm: string;
  category: string; purpose: string; status: string; channel: string; gateway: string; ref: string; receipt: string; amin: string; amax: string;
  name: string; number: string; jamb: string; sex: string; sstatus: string; src: string; q: string; sort: string;
  /** V815: the income report's drill-down — one report item, and only the payments that brought in money (carried as `1`) */
  item: string; received: string;
}

export const FILTER_KEYS: (keyof EnquiryFilters)[] = [
  "preset", "from", "to", "session", "semester", "faculty", "dept", "programme", "level", "cohort", "adm",
  "category", "purpose", "status", "channel", "gateway", "ref", "receipt", "amin", "amax",
  "name", "number", "jamb", "sex", "sstatus", "src", "q", "sort", "item", "received",
];

export const EMPTY_FILTERS: EnquiryFilters = Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])) as unknown as EnquiryFilters;

/** the filters of a page's search parameters; anything else is ignored */
export function readFilters(p: Record<string, string | string[] | undefined>): EnquiryFilters {
  const f: EnquiryFilters = { ...EMPTY_FILTERS };
  for (const k of FILTER_KEYS) {
    const v = p[k];
    const s = typeof v === "string" ? v : Array.isArray(v) ? v.join(",") : "";
    // a list of codes is kept whole, up to the API's own cap (a cut mid-code would read another category or be refused)
    f[k] = k === "category" || k === "status"
      ? s.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 60).join(",")
      : k === "received" ? (/^(1|true)$/i.test(s.trim()) ? "1" : "")   // V815: a flag, written as 1
      : s.trim().slice(0, 120);
  }
  return f;
}

/** the query string the API reads (the preset is the screen's alone: it has already set from and to, or the session) */
export function apiQuery(f: EnquiryFilters, extra: Record<string, string | number | null | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) {
    if (k === "preset" || !f[k]) continue;
    if (k === "category" || k === "status") {
      for (const v of f[k].split(",").map((x) => x.trim()).filter(Boolean)) q.append(k, v);
    } else {
      q.set(k, f[k]);
    }
  }
  for (const [k, v] of Object.entries(extra)) if (v != null && v !== "") q.set(k, String(v));
  return q.toString();
}

/** the Outstanding payments address for "students yet to pay": the category and session it was counted for, and every filter the
 *  outstanding enquiry reads, so the list counts what the card counted */
export function outstandingHref(base: string, f: EnquiryFilters, category: string, session: string | null | undefined): string {
  const q = new URLSearchParams({ category });
  if (session) q.set("session", session);
  for (const k of ["semester", "faculty", "dept", "programme", "level", "cohort", "adm", "sex", "sstatus", "q"] as const) if (f[k]) q.set(k, f[k]);
  return `${base}/outstanding?${q.toString()}`;
}

/** the address of the screen for a set of filters */
export function pageHref(base: string, f: EnquiryFilters): string {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) q.set(k, f[k]);
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

/** the filters with some changed; a faculty clears the department and programme under it, a department the programme, a preset its dates */
export function withFilters(f: EnquiryFilters, patch: Partial<EnquiryFilters>): EnquiryFilters {
  const n: EnquiryFilters = { ...f, ...patch };
  if (patch.faculty !== undefined && patch.dept === undefined) { n.dept = ""; if (patch.programme === undefined) n.programme = ""; }
  if (patch.dept !== undefined && patch.programme === undefined && patch.dept !== f.dept) n.programme = "";
  if ((patch.from !== undefined || patch.to !== undefined) && patch.preset === undefined) n.preset = "custom";
  return n;
}

export const PRESETS: { key: string; label: string }[] = [
  { key: "", label: "Any date" }, { key: "today", label: "Today" }, { key: "yesterday", label: "Yesterday" }, { key: "this_week", label: "This week" },
  { key: "this_month", label: "This month" }, { key: "previous_month", label: "Previous month" }, { key: "this_session", label: "This academic session" },
  { key: "custom", label: "Custom range" },
];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * What a preset sets, on the day it is chosen: the dates (Lagos days of the payment date), or — "This academic session" — the
 * University's current session (no dates). The week starts on Monday.
 */
export function applyPreset(f: EnquiryFilters, key: string, currentSession: string | null, now: Date = new Date()): EnquiryFilters {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const y = today.getFullYear(), m = today.getMonth();
  const dates = (from: Date, to: Date): EnquiryFilters => ({ ...f, preset: key, from: iso(from), to: iso(to) });
  switch (key) {
    case "today": return dates(today, today);
    case "yesterday": { const d = new Date(today); d.setDate(d.getDate() - 1); return dates(d, d); }
    case "this_week": { const s = new Date(today); s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return dates(s, today); }
    case "this_month": return dates(new Date(y, m, 1), today);
    case "previous_month": return dates(new Date(y, m - 1, 1), new Date(y, m, 0));
    case "this_session": return { ...f, preset: key, from: "", to: "", session: currentSession ?? f.session };
    case "custom": return { ...f, preset: key };
    default: return { ...f, preset: "", from: "", to: "" };
  }
}

/** the words for a payment row's status (finance.enquiry_status) — an expired reference is unpaid, never failed money */
export const STATUS_WORDS: Record<string, string> = {
  SUCCESSFUL: "Successful", PART_REFUNDED: "Part refunded", REFUNDED: "Refunded", REVERSED: "Reversed", PENDING: "Pending",
  EXPIRED: "Expired unpaid", SUPERSEDED: "Superseded",
};
export const STATUS_KIND: Record<string, "ok" | "warn" | "bad" | "grey" | "info"> = {
  SUCCESSFUL: "ok", PART_REFUNDED: "info", REFUNDED: "grey", REVERSED: "bad", PENDING: "warn", EXPIRED: "grey", SUPERSEDED: "grey",
};
export function statusWord(s: string | null | undefined): string {
  return s ? STATUS_WORDS[s] ?? s : "";
}

/** the words for an obligation's status (finance.outstanding_enquiry) */
export const OWED_WORDS: Record<string, string> = {
  NOT_STATED: "Fee not stated", NO_CHARGE: "No charge", PAID: "Paid", PART_PAID: "Part paid", PENDING: "Pending", NOT_PAID: "Not paid",
};
export const OWED_ORDER = ["NOT_PAID", "PART_PAID", "PENDING", "PAID", "NO_CHARGE", "NOT_STATED"];
export function owedWord(s: string | null | undefined): string {
  return s ? OWED_WORDS[s] ?? s : "";
}

export const GATEWAY_WORDS: Record<string, string> = {
  paydirect: "PAYDirect", quickteller: "Quickteller", paystack: "Paystack", flutterwave: "Flutterwave", webpay: "WebPAY",
  LEGACY: "Old portal", "MANUAL/BANK": "Manual / bank", WALLET: "Wallet", CARRIED: "Carried forward",
};
export function gatewayWord(g: string | null | undefined): string {
  return g ? GATEWAY_WORDS[g] ?? g : "";
}

/** the first and last day of a month written YYYY-MM */
export function monthRange(month: string): { from: string; to: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1;
  if (mo < 0 || mo > 11) return null;
  return { from: iso(new Date(y, mo, 1)), to: iso(new Date(y, mo + 1, 0)) };
}

/** what a click on a breakdown sets: its dimension's filter */
export function drill(dim: string, key: string | null): Partial<EnquiryFilters> | null {
  if (key == null || key === "") return null;
  switch (dim) {
    case "DEPARTMENT": return { dept: key, programme: "" };
    case "PROGRAMME": return { programme: key };
    case "LEVEL": return { level: key };
    case "CATEGORY": return { category: key };
    case "OTHER": return { category: "OTHER" };
    case "COHORT": return { cohort: key };
    case "STATUS": return { status: key };
    case "SESSION": return { session: key };
    case "MONTH": { const r = monthRange(key); return r ? { from: r.from, to: r.to, preset: "custom" } : null; }
    default: return null;
  }
}

/** the keyset cursor of a page: the last row's sort key and payment */
export function cursorOf(row: { sort_key: number | string; payment_id: string } | null | undefined): string | null {
  if (!row) return null;
  return `${String(row.sort_key)}|${row.payment_id}`;
}

/** the most rows an export may hold, and the words when there are more (the API refuses the same) */
export const EXPORT_LIMITS = { XLSX: 50_000, PDF: 5_000 } as const;
export function exportRefusal(match: number, format: "XLSX" | "PDF"): string | null {
  const max = EXPORT_LIMITS[format];
  return match > max ? `${match.toLocaleString("en-GB")} payments match; narrow the filters to ${max.toLocaleString("en-GB")} or fewer for ${format === "PDF" ? "a PDF" : "an Excel workbook"}.` : null;
}

/** a row of the results, as the API returns it */
export interface EnquiryRow {
  sort_key: number | string; src: string; payment_id: string; reference: string; receipt_no: string | null; number: string | null; surname: string | null; other_names: string | null;
  faculty_code: string | null; faculty: string | null; dept_code: string | null; department: string | null; programme_code: string | null; programme: string | null;
  level: number | null; cohort: string | null; session: string | null; semester: number | null; category: string; category_label: string | null;
  purpose_code: string; purpose_label: string | null; purpose: string | null; amount: number | string; refunded: number | string;
  paid_on: string; generated_at: string; confirmed_at: string | null; expires_at: string | null; channel: string | null; gateway: string | null;
  gateway_reference: string | null; status: string; received: boolean;
  /** V813: the part of an old-portal E-Wallet fee the wallet's imported top-ups cover — wallet money, not received */
  wallet_covered?: string | number | null;
}

export function payerName(r: Pick<EnquiryRow, "surname" | "other_names">): string {
  return [r.surname, r.other_names].filter(Boolean).join(", ");
}

/** a day and time in Lagos, as the documents print it */
export function lagosDateTime(isoText: string | null | undefined): string {
  if (!isoText) return "";
  const d = new Date(isoText);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { timeZone: "Africa/Lagos", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** the columns of the results' export, in the order the screen shows them; the amount a number */
export const EXPORT_HEADERS = ["Name", "Matric / number", "Faculty", "Department", "Programme", "Level", "Cohort", "Session", "Purpose", "Payment date",
  "Transaction reference", "Gateway reference", "Receipt", "Channel", "Gateway", "Amount (NGN)", "Refunded (NGN)", "Status"];

export function exportCells(r: EnquiryRow): (string | number | null)[] {
  return [payerName(r), r.number ?? "", r.faculty ?? "", r.department ?? "", r.programme ?? "", r.level ?? "", r.cohort ?? "", r.session ?? "",
    r.purpose_label && r.purpose_code !== "OTHER" ? r.purpose_label : (r.purpose ?? r.category_label ?? ""), lagosDateTime(r.paid_on), r.reference, r.gateway_reference ?? "",
    r.receipt_no ?? "", r.channel ?? "", gatewayWord(r.gateway), Number(r.amount), Number(r.refunded), statusWord(r.status)];
}

/** the filters as the export's heading prints them: every one applied, in words, from what the API says it applied */
export function appliedLines(applied: Record<string, unknown>, names: { faculties?: Record<string, string>; departments?: Record<string, string>;
  programmes?: Record<string, string>; cohorts?: Record<string, string>; categories?: Record<string, string> } = {}): [string, string][] {
  const out: [string, string][] = [];
  const s = (k: string) => (applied[k] == null || applied[k] === "" ? null : applied[k]);
  const list = (k: string) => (Array.isArray(applied[k]) ? (applied[k] as unknown[]).map(String) : []);
  // V815: a Faculty Financial Controller's scope is the faculty (the API forces it), never "The University"
  if (applied.facultyBound) out.push(["Scope", names.faculties?.[String(s("fac") ?? "")] ?? String(s("fac") ?? "none")]);
  else if (applied.college) out.push(["Scope", `College: ${list("facs").map((c) => names.faculties?.[c] ?? c).join(", ") || "none"}`]);
  else out.push(["Scope", "The University"]);
  if (s("fac") && !applied.facultyBound) out.push(["Faculty", names.faculties?.[String(s("fac"))] ?? String(s("fac"))]);
  if (s("dept")) out.push(["Department", names.departments?.[String(s("dept"))] ?? String(s("dept"))]);
  if (s("prog")) out.push(["Programme", names.programmes?.[String(s("prog"))] ?? String(s("prog"))]);
  if (s("session")) out.push(["Session", `${String(s("session"))}${applied.sessionDefaulted ? " (the University's current session)" : ""}`]);
  if (s("from") || s("to")) out.push(["Payment date", `${String(s("from") ?? "…")} to ${String(s("to") ?? "…")}`]);
  if (s("semester")) out.push(["Semester", String(s("semester"))]);
  if (s("level")) out.push(["Level", `${String(s("level"))} Level`]);
  if (s("cohort")) out.push(["MBBS cohort", names.cohorts?.[String(s("cohort"))] ?? String(s("cohort"))]);
  if (s("adm")) out.push(["Admission year", String(s("adm"))]);
  if (list("cats").length) out.push(["Categories", list("cats").map((c) => names.categories?.[c] ?? c).join(", ")]);
  if (s("purpose")) out.push(["Purpose", String(s("purpose"))]);
  if (list("status").length) out.push(["Status", list("status").map(statusWord).join(", ")]);
  if (s("channel")) out.push(["Channel", String(s("channel"))]);
  if (s("gateway")) out.push(["Gateway", gatewayWord(String(s("gateway")))]);
  if (s("ref")) out.push(["Reference", String(s("ref"))]);
  if (s("receipt")) out.push(["Receipt", String(s("receipt"))]);
  if (s("amin") || s("amax")) out.push(["Amount", `${s("amin") != null ? String(s("amin")) : "0"} to ${s("amax") != null ? String(s("amax")) : "any"}`]);
  if (s("name")) out.push(["Name", String(s("name"))]);
  if (s("number")) out.push(["Matric / number", String(s("number"))]);
  if (s("jamb")) out.push(["JAMB number", String(s("jamb"))]);
  if (s("sex")) out.push(["Gender", s("sex") === "F" ? "Female" : "Male"]);
  if (s("sstatus")) out.push(["Student status", String(s("sstatus"))]);
  if (s("src")) out.push(["Payer", String(s("src"))]);
  if (s("q")) out.push(["Search", String(s("q"))]);
  // V815: the income report's drill-down
  if (s("item")) out.push(["Payment item", String(s("item"))]);
  if (applied.received === true || applied.received === "true" || applied.received === 1 || applied.received === "1") {
    out.push(["Money received only", "Yes: payments that brought in money (the old portal's wallet cover taken out)"]);
  }
  return out;
}

/** V815: one faculty, department or programme of the register (the options lists) */
export interface EnquiryCode { code: string; name: string; faculty_code?: string; dept_code?: string }

/** V815: what the acting office reads — the University, the College's faculties, or one faculty; the words come from the API */
export interface EnquiryScope {
  kind: "UNIVERSITY" | "COLLEGE" | "FACULTY"; label: string; faculties?: string[]; faculty?: { code: string; name: string } | null;
  categoriesAssigned?: string[] | null; unresolved?: boolean;
}

/** V811/V815: the options of the enquiry screens (the API's /finance/enquiry/options). The scope, the office and the Outstanding page's
 *  categories are V815's; a response without them reads as before. */
export interface EnquiryOptions {
  college: boolean; collegeFaculties: string[]; currentSession: string | null; sessions: string[];
  faculties: EnquiryCode[]; departments: EnquiryCode[]; programmes: EnquiryCode[];
  cohorts: { id: string; code: string; name: string; programme_code: string; status: string; entry_session: string; level: number }[];
  categories: { code: string; label: string; purpose: string | null; revenue: boolean; obligation: boolean; item?: string }[];
  purposes: { code: string; label: string }[]; statuses: string[]; sources: string[]; channels: string[]; gateways: string[];
  studentStatuses: string[]; levels: number[];
  scope?: EnquiryScope; office?: string; officeLabel?: string; outstandingCategories?: string[];
}

/** V815: the category the Outstanding page opens when none is asked for — the first obligation category the office may read (the API's
 *  list), school fees when the API says nothing */
export function defaultCategory(o: Pick<EnquiryOptions, "outstandingCategories">): string {
  return o.outstandingCategories?.[0] ?? "SCHOOL_FEES";
}

/** V815: the scope of the screen in words — the office's own (a faculty's name, the College's faculties, the University) */
export function scopeWords(o: Pick<EnquiryOptions, "college" | "collegeFaculties" | "faculties" | "scope">): string {
  if (o.scope?.label) return o.scope.label;
  const name = (c: string) => o.faculties.find((x) => x.code === c)?.name ?? c;
  return o.college ? `The College: ${o.collegeFaculties.map(name).join(", ")}` : "The University";
}

/** V815: the title of the enquiry's opening notice, by what the office reads */
export function scopeTitle(o: Pick<EnquiryOptions, "college" | "scope">): string {
  if (o.scope?.kind === "FACULTY") return `Held to ${o.scope.label}`;
  return o.college || o.scope?.kind === "COLLEGE" ? "Held to the College's faculties" : "Every payment of the University";
}

/** V815: the line under a row's Amount when part of it was the old portal's wallet and so was not received; null when none */
export function walletCoveredWords(r: { wallet_covered?: string | number | null }): string | null {
  const v = Number(r.wallet_covered ?? 0);
  if (!(v > 0)) return null;
  return `of which ₦${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} from the wallet, not received`;
}

/** V815: the report's instant carried by a drill-down, as the address holds it (an ISO time, nothing else) */
export function readAsOf(p: Record<string, string | string[] | undefined>): string | null {
  const v = p.asOf;
  const s = (typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "").trim();
  return /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(s) && s.length <= 40 ? s : null;
}

/** a naira amount for a heading line */
export function naira(n: number | string | null | undefined): string {
  const v = Number(n ?? 0);
  return `NGN ${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** the summary lines an export carries above its table */
export function summaryLines(cards: Record<string, unknown>, match: number): [string, string][] {
  const n = (k: string) => Number(cards[k] ?? 0);
  return [
    ["Matching payments", `${match.toLocaleString("en-GB")} of ${match.toLocaleString("en-GB")} matching`],
    ["Total received", naira(n("received"))],
    ["Refunded", naira(n("refunded"))],
    ["Net received", naira(n("net"))],
    ["Reversed", naira(n("reversed"))],
    ["Successful / pending / expired", `${n("ok").toLocaleString("en-GB")} / ${n("pending").toLocaleString("en-GB")} / ${n("expired").toLocaleString("en-GB")}`],
    ["Settled from the wallet (not received)", naira(n("wallet"))],
    ["Carried from an earlier session (not received)", naira(n("carried"))],
  ];
}

/** the money a row received: its amount when the API says it is received, less (V813) the part the old wallet's top-ups cover */
function receivedOf(r: Pick<EnquiryRow, "amount" | "received" | "wallet_covered">): number {
  return r.received ? Number(r.amount) - Number(r.wallet_covered ?? 0) : 0;
}

/** the total of the exported rows' money received (a row counts when the API says it is received) — the cards' "Total received" */
export function receivedTotal(rows: Pick<EnquiryRow, "amount" | "received" | "wallet_covered">[]): number {
  return rows.reduce((a, r) => a + receivedOf(r), 0);
}

/** the figures of exactly the rows an export holds — what its heading prints, so the file and its summary never disagree */
export function rowsSummary(rows: Pick<EnquiryRow, "amount" | "refunded" | "received" | "status" | "wallet_covered">[]): [string, string][] {
  let received = 0, refunded = 0, reversed = 0, wallet = 0;
  const count: Record<string, number> = {};
  for (const r of rows) {
    const amount = Number(r.amount);
    received += receivedOf(r);
    if (r.received) wallet += Number(r.wallet_covered ?? 0);
    if (r.status !== "REVERSED") refunded += Math.min(Number(r.refunded), amount);
    if (r.status === "REVERSED") reversed += amount;
    count[r.status] = (count[r.status] ?? 0) + 1;
  }
  const c = (s: string) => (count[s] ?? 0).toLocaleString("en-GB");
  return [
    ["Matching payments", `${rows.length.toLocaleString("en-GB")} of ${rows.length.toLocaleString("en-GB")} matching`],
    ["Total received", naira(received)],
    ["Refunded", naira(refunded)],
    ["Reversed", naira(reversed)],
    ["Successful / part refunded / refunded", `${c("SUCCESSFUL")} / ${c("PART_REFUNDED")} / ${c("REFUNDED")}`],
    ["Pending / expired unpaid / reversed", `${c("PENDING")} / ${c("EXPIRED")} / ${c("REVERSED")}`],
    ["Paid from the old portal's wallet (not received)", naira(wallet)],
  ];
}
