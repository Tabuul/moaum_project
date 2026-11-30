/**
 * V640: the Database Operations query builder — the sources and fields the server offers, the operators each type takes, the
 * definition sent (never SQL: the server validates every name and binds every value), the presets, and the data quality words.
 */
export type FieldType = "TEXT" | "ENUM" | "INT" | "NUM" | "DATE" | "BOOL";

/** a field the server offers; V791 round 2 (Q17): heavy — read row by row through a rule (REGISTRATIONS' Carry-overs), so filtering,
 *  sorting, grouping or adding up by it, or exporting it, needs the query narrowed (missing on every other field) */
export interface QField { key: string; label: string; type: FieldType; options?: string[]; money: boolean; heavy?: boolean }
export interface QSource { key: string; label: string; note: string; period: boolean; columns: string[]; sort: string; sortDir: string; required: string | null; fields: QField[] }
export interface Cond { field: string; op: string; value?: string; value2?: string; values?: string[] }
export interface Definition {
  source: string; session?: string; semester?: number; rule?: string; filters: Cond[]; columns: string[];
  sort?: { field: string; dir: string } | null; group?: { field: string; sum?: string | null } | null;
}
export interface QueryResult { columns: { key: string; label: string; type: FieldType; money: boolean }[]; rows: Record<string, unknown>[]; total: number; page: number; size: number; grouped: boolean; scope: string; at: string }

const BY_TYPE: Record<FieldType, string[]> = {
  TEXT: ["contains", "eq", "ne", "starts", "in", "empty", "notempty"],
  ENUM: ["eq", "ne", "in", "empty", "notempty"],
  INT: ["eq", "ne", "gt", "gte", "lt", "lte", "between", "in", "empty", "notempty"],
  NUM: ["eq", "gt", "gte", "lt", "lte", "between", "empty", "notempty"],
  DATE: ["eq", "gte", "lte", "between", "empty", "notempty"],
  BOOL: ["is"],
};

export const OP_WORDS: Record<string, string> = {
  eq: "is", ne: "is not", in: "is one of", contains: "contains", starts: "starts with", gt: "is more than", gte: "is at least",
  lt: "is less than", lte: "is at most", between: "is between", empty: "is empty", notempty: "is not empty", is: "is",
};

export function opsFor(t: FieldType): string[] {
  return BY_TYPE[t] ?? ["eq"];
}

/** whether an operator takes a value, two values, or a list */
export function arity(op: string): 0 | 1 | 2 | "list" {
  if (op === "empty" || op === "notempty") return 0;
  if (op === "between") return 2;
  if (op === "in") return "list";
  return 1;
}

/** a condition is complete when it has what its operator takes */
export function complete(c: Cond): boolean {
  const a = arity(c.op);
  if (a === 0) return true;
  if (a === 2) return !!c.value?.trim() && !!c.value2?.trim();
  if (a === "list") return (c.values ?? []).filter((v) => v.trim()).length > 0;
  return !!c.value?.trim();
}

/** the definition sent: complete conditions only, an "in" list split from what was typed, nothing else */
export function definition(src: QSource, d: Partial<Definition>): Definition {
  const filters = (d.filters ?? []).map((c) => (c.op === "in" && !c.values?.length && c.value ? { ...c, values: c.value.split(/[,\n]/).map((v) => v.trim()).filter(Boolean) } : c))
    .filter(complete)
    .map((c) => ({ field: c.field, op: c.op, ...(arity(c.op) === 1 ? { value: c.value } : {}), ...(arity(c.op) === 2 ? { value: c.value, value2: c.value2 } : {}),
      ...(arity(c.op) === "list" ? { values: c.values } : {}) }));
  return {
    source: src.key,
    ...(src.period ? { session: d.session, semester: d.semester, rule: d.rule ?? "CARD" } : {}),
    filters,
    columns: d.columns && d.columns.length ? d.columns : src.columns,
    sort: d.sort ?? null,
    group: d.group && d.group.field ? d.group : null,
  };
}

/* ── V791 round 2 (Q17): a heavy field needs the query narrowed ── */

/** the conditions that narrow a query enough for a heavy field, as the server reads them (QueryEngine.NARROWING): the programme, the
 *  department or the student, named (is), or among at most NARROW_IN values (is one of) */
export const NARROWING = ["programme", "department", "matric_no", "jamb_no"];
export const NARROW_IN = 10;

/** the server's words for a heavy field used over a query not narrowed (422 QUERY_NARROW) */
export const NARROW_WORDS = "Carry-overs are read registration by registration: add a condition on the programme, the department or the student to filter, "
  + "sort, add up or export them. Carry-over entries (as registered) is the stored count, free to use.";

/** whether the definition's conditions narrow it (an office bound to a department or a programme is narrowed by the server too: the
 *  screen does not know the binding, so it asks for the condition and the server's answer stands) */
export function narrowed(filters: Cond[]): boolean {
  return filters.some((c) => NARROWING.includes(c.field) && (((c.op === "eq" || c.op === "is") && !!c.value?.trim())
    || (c.op === "in" && (c.values ?? []).filter((v) => v.trim()).length > 0 && (c.values ?? []).filter((v) => v.trim()).length <= NARROW_IN)));
}

/** the heavy fields a definition reads for every row before anything is cut — as a condition, the sort, the group or its sum, or (export)
 *  a column of an export — that the server would refuse because the query is not narrowed: their labels, or [] when none is */
export function heavyUnnarrowed(src: QSource, d: Definition, exporting = false): string[] {
  if (narrowed(d.filters)) return [];
  const heavy = new Set(src.fields.filter((f) => f.heavy).map((f) => f.key));
  if (!heavy.size) return [];
  const used = [...d.filters.map((c) => c.field), d.sort?.field, d.group?.field, d.group?.sum ?? undefined, ...(exporting && !d.group ? d.columns : [])];
  const keys = [...new Set(used.filter((k): k is string => !!k && heavy.has(k)))];
  return keys.map((k) => src.fields.find((f) => f.key === k)?.label ?? k);
}

/** the fields offered to sort, group or add up by: a heavy one only once the query is narrowed */
export function orderable(src: QSource, filters: Cond[]): QField[] {
  const n = narrowed(filters);
  return src.fields.filter((f) => !f.heavy || n);
}

/** the query presets the quick reports open */
export const QUERY_PRESETS: Record<string, Partial<Definition> & { source: string; title: string }> = {
  payments: { source: "PAYMENTS", title: "Student payment status", filters: [{ field: "purpose_code", op: "eq", value: "SCHOOL_FEES" }], sort: { field: "paid_on", dir: "desc" } },
  registrations: { source: "REGISTRATIONS", title: "Student registration status", filters: [] },
  spillover: { source: "STUDENTS", title: "Spillover students", filters: [{ field: "academic_status", op: "starts", value: "SP" }] },
  graduated: { source: "STUDENTS", title: "Graduated students", filters: [{ field: "status", op: "eq", value: "GRADUATED" }] },
};

export const DQ_AREAS = ["Academic structure", "Academic record", "Identity", "Classification", "Status", "Payment and registration"];

/** a cell for the screen and the export: dates and timestamps as dates, booleans as Yes/No, amounts as numbers */
export function cell(v: unknown, type: FieldType): string | number {
  if (v == null) return "";
  if (type === "BOOL") return v === true ? "Yes" : v === false ? "No" : String(v);
  if (type === "INT" || type === "NUM") return Number(v);
  if (type === "DATE") return String(v).slice(0, 10);
  return String(v);
}
