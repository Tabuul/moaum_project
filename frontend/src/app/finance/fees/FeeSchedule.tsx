"use client";

/**
 * The Bursar's desk: the session's charges stated as a schedule, the
 * clearance scheme put in force under an instrument, and the references
 * students generated that wait on the bank's record. Every act is the
 * Bursar's; a student's charge is computed from what is stated here, never
 * typed against the student.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryNav } from "@/lib/query-nav";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { xlsxWorkbook, csvRows } from "@/lib/xlsx";
import { readFeeWorkbook } from "@/lib/fee-matrix";
import { Btn, IcoBtn, Note, Panel, PBody, Pil, RoleLine, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { semesterText } from "@/lib/student-portal";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify, notifyProblem, toast } from "@/components/proto/Toast";
import { GstFeePanel } from "./GstFeePanel";
import { SiwesFeePanel } from "./SiwesFeePanel";
import { IutFeePanel, type IutFeeView } from "./IutFeePanel";
import type { SiwesFeeView } from "@/lib/siwes";
import { PortalFeeGatePanel } from "@/app/finance/intake-fees/PortalFeeGate";
import { PgFees } from "./PgFees";
import { PgFeeStructure } from "./PgFeeStructure";
import { FeeCopy } from "./FeeCopy";
import { FeeHistory } from "./FeeHistory";
import { FeeWatch } from "./FeeWatch";
import { SpillBasis } from "./SpillBasis";
import { levelWords } from "@/lib/fee-copy";
import { LevelFeeEffectRun } from "@/app/cohorts/LevelFeeEffectRun";
import { FeeUploadPreview, type UploadRead } from "./FeeUploadPreview";
import { FeeClearPreview } from "./FeeClearPreview";
import type { GstFeePage } from "@/lib/gst";

import { brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { printDocument } from "@/lib/document/html";
import { logExport } from "@/lib/export-log";
import { FEE_SHEET_HEADERS, FEE_SHEET_HEADERS_WITH_STATUS, feeGroups as reportSections, feeSetupBodyHtml, feeSheetRows } from "@/lib/fee-setup-report";
import { FeeLineRemove, type RemoveLine } from "./FeeLineRemove";
import { UPLOAD_SHEET_HEADERS, uploadSheetRows } from "@/lib/fee-upload-sheet";
import { FeeLineHistory, FeeLineView } from "./FeeLineHistory";
import { STATUS_WORDS, USED_WORDS, levelsFor, type EditAnswer, type LineUsage, type RemovedLine } from "@/lib/fee-setup";
export interface ScheduleItem { id: string; item: string; amount: number; level: number | null; /** V613: the spillover year the line is for, null for any */ spill_year: number | null; entry_mode: string | null; faculty_code: string | null; faculty_name: string | null; programme_code: string | null; programme_name: string | null; fee_group: string | null; fee_group_name: string | null; semester: number | null; indigene: string | null; ord: number; spillover: boolean; kind?: string;
  /** V648: the programme's department, the line's status (ACTIVE, ARCHIVED, REPLACED; REMOVED for a line removed permanently), the
   *  versions it links, and why its level is outside the programme structure */
  dept_code?: string | null; department_name?: string | null; programme_category?: string | null; programme_faculty_name?: string | null; ended_at?: string | null;
  status?: "ACTIVE" | "ARCHIVED" | "REPLACED" | "REMOVED"; replaced_by?: string | null; replaces?: string | null; level_problem?: string | null;
  removed_at?: string | null; removed_reason?: string | null;
  /** V651: the postgraduate stage the line is for (800B, shown 800 B — Year 2), or FRESH / RETURNING without a stage */
  pg_stage?: string | null; pg_stage_label?: string | null; fee_category?: string | null }
/** V651: a postgraduate stage a line may name (GET /finance/pg-stages) */
export interface PgStageOption { code: string; label: string; short_label: string; sequence: number; is_extension: boolean; qualification: string; qualification_label: string; level: number; category: "FRESH" | "RETURNING" }
export interface FeeGroup { code: string; name: string; applies_category: string | null }
export interface FeeItem { code: string; name: string }
export interface ProgrammeOption { code: string; name: string; category: string; faculty_code: string; dept_code?: string | null; /** V648: the levels its structure has */ levels?: number[] | null }
export interface Schedule {
  session: string;
  items: ScheduleItem[];
  scheme: { id?: string; instrument?: string; from_date?: string; until_date?: string | null; decided_by?: string; rules?: string };
  schemeInForce: boolean;
  position: { students_paying: number; confirmed: number; references_open: number };
}
export interface OpenReference { id: string; reference: string; session: string; purpose: string; amount: number; generated_at: string; expires_at: string; matric_no: string | null; admission_no: string | null; surname: string; other_names: string; programme: string; current_level: number }
export interface ApplicantFees {
  session: string; stated: boolean; carriedFrom?: string | null; applicationFee: number; portalCharge: number; acceptanceFee: number; checkingFee: number;
  /** V419: the rule for an unstated session, and whether its application window is open */
  policy?: "CARRY" | "REFUSE" | null; windowOpen?: boolean;
  /** V724: when the figures were stated, the acceptance fee before the last revision, and the session's statements
   *  (admissions.applicant_fee_revision) — each only where the GET returns it; the panel reads what it is given */
  statedAt?: string | null; previousAcceptanceFee?: number | string | null; revisions?: ApplicantFeeRevision[] | null;
}
/** V724: one statement of a session's applicant fees, as admissions.applicant_fee_revision keeps it — GET …/applicant-fees sends
 *  when, the acceptance fee, the one before, who (by name), from which office and why; the other figures only where it adds them */
export interface ApplicantFeeRevision {
  statedAt: string; acceptanceFee: number | string; previousAcceptanceFee: number | string | null;
  statedBy?: string | null; statedOffice?: string | null; reason?: string | null;
  applicationFee?: number | string; portalCharge?: number | string; checkingFee?: number | string | null;
}

/** V727: a statement of the inter-departmental transfer fee (finance.transfer_fee_revision), newest first */
export interface TransferFeeRevision { statedAt: string | null; fee: number | string | null; previousFee: number | string | null; by: string | null; reason: string | null }
function transferFeeRevision(v: Record<string, unknown>): TransferFeeRevision {
  const s = (a: unknown, b?: unknown) => (a ?? b ?? null) as string | null;
  return {
    statedAt: s(v.stated_at, v.statedAt), fee: (v.fee ?? null) as number | string | null, previousFee: (v.previous_fee ?? v.previousFee ?? null) as number | string | null,
    by: [s(v.stated_by_name, v.statedByName), s(v.stated_office_name, v.stated_office ?? v.statedOffice)].filter(Boolean).join(" · ") || null, reason: s(v.reason),
  };
}

const naira = (n: number | string) => `₦${Number(n).toLocaleString("en-NG")}`;
const whenStated = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null);

export function FeeSchedule({ session, schedule, open, faculties, feeGroups, programmes, applicantFees, feeItems, sessions, feeSessions = sessions, actingOffice, gstFee = null, siwesFee = null, iutFee = null, feePolicy = null, permissions = null, pgStages = [] }: { gstFee?: GstFeePage | null; siwesFee?: SiwesFeeView | null; iutFee?: IutFeeView | null; feePolicy?: "CARRY" | "REFUSE" | null; permissions?: string[] | null; pgStages?: PgStageOption[]; session: string; schedule: Schedule; open: OpenReference[]; faculties: { code: string; name: string }[]; feeGroups: FeeGroup[]; programmes: ProgrammeOption[]; applicantFees: ApplicantFees | null; feeItems: FeeItem[]; sessions: string[]; feeSessions?: string[]; actingOffice: string | null }) {
  const router = useRouter();
  const queryNav = useQueryNav();
  const may = actingOffice === "bursar" || actingOffice === "super";
  // V520: the session's school fees (lines, the gap sheet, copies, the structure) are the Students Account Officer's to state too;
  // the clearance scheme, confirmations and the other fees stay the Bursar's
  const mayFees = may || actingOffice === "studentaccounts";
  // V648: what the office may do with the fee setup (finance.fee_setup_grant): the Bursar's office removes, the Students Account
  // Officer states, edits and deactivates, the reading offices read; the server checks every act again
  const perms = permissions ?? (may ? ["VIEW_FEE_SETUP", "CREATE_FEE_STRUCTURE", "EDIT_FEE_STRUCTURE", "REMOVE_FEE_STRUCTURE", "DEACTIVATE_FEE_STRUCTURE", "VIEW_FEE_STRUCTURE_HISTORY", "EXPORT_FEE_STRUCTURE"]
    : mayFees ? ["VIEW_FEE_SETUP", "CREATE_FEE_STRUCTURE", "EDIT_FEE_STRUCTURE", "DEACTIVATE_FEE_STRUCTURE", "VIEW_FEE_STRUCTURE_HISTORY", "EXPORT_FEE_STRUCTURE"]
    : ["VIEW_FEE_SETUP", "VIEW_FEE_STRUCTURE_HISTORY", "EXPORT_FEE_STRUCTURE"]);
  const can = (permission: string) => perms.includes(permission);
  const canView = can("VIEW_FEE_SETUP");
  const canHistory = can("VIEW_FEE_STRUCTURE_HISTORY");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [adding, setAdding] = useState(false);
  const [confirming, setConfirming] = useState<OpenReference | null>(null);
  const [scheming, setScheming] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [feeMsg, setFeeMsg] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [filterFac, setFilterFac] = useState("");
  const [filterSem, setFilterSem] = useState("");
  const [filterSpill, setFilterSpill] = useState("");
  // V380: the full-time lines and the CCE lines (entry mode CCE) of a session are kept apart; an upload replaces only its own kind
  const [filterRoute, setFilterRoute] = useState("");
  const [cceUpload, setCceUpload] = useState(false);
  /** V535: the workbook read, shown with its effect before it is uploaded */
  const [pending, setPending] = useState<{ fileName: string; read: UploadRead; cce: boolean } | null>(null);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(0);
  // V648: the lines in force, archived or removed; their use (the database's answer, read in the background); the selection; the
  // dialogs (view, history, remove)
  const [filterStatus, setFilterStatus] = useState<"ACTIVE" | "ARCHIVED" | "REMOVED" | "ALL">("ACTIVE");
  const [filterUse, setFilterUse] = useState("");
  const [filterLevel, setFilterLevel] = useState("");
  const [filterProg, setFilterProg] = useState("");
  const [reload, setReload] = useState(0);
  const [usage, setUsage] = useState<{ key: string; map: Record<string, LineUsage> } | null>(null);
  const [archived, setArchived] = useState<{ key: string; items: ScheduleItem[] } | null>(null);
  const [removedLines, setRemovedLines] = useState<{ key: string; items: ScheduleItem[] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState<RemoveLine[] | null>(null);
  const [viewing, setViewing] = useState<ScheduleItem | null>(null);
  const [historyOf, setHistoryOf] = useState<ScheduleItem | null>(null);
  const [editReason, setEditReason] = useState("");
  const wantArchived = filterStatus === "ARCHIVED" || filterStatus === "ALL";
  const wantRemoved = filterStatus === "REMOVED" || filterStatus === "ALL";
  const usageKey = `${session}|${wantArchived ? "ALL" : "ACTIVE"}|${reload}|${schedule.items.length}`;
  const archKey = `${session}|${reload}|${schedule.items.length}`;
  useEffect(() => {
    if (!canView) return;
    let alive = true;
    fetch(`/api/bff/api/v1/finance/sessions/${session}/schedule/usage?status=${wantArchived ? "ALL" : "ACTIVE"}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: LineUsage[] | null) => { if (alive && j) setUsage({ key: usageKey, map: Object.fromEntries(j.map((u) => [u.line_id, u])) }); })
      .catch(() => { /* the use reads "—" */ });
    return () => { alive = false; };
  }, [session, wantArchived, usageKey, canView]);
  useEffect(() => {
    if (!wantArchived) return;
    let alive = true;
    fetch(`/api/bff/api/v1/finance/sessions/${session}/schedule?status=ARCHIVED`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Schedule | null) => { if (alive && j) setArchived({ key: archKey, items: j.items }); })
      .catch(() => { /* none listed */ });
    return () => { alive = false; };
  }, [session, wantArchived, archKey]);
  useEffect(() => {
    if (!wantRemoved || !canHistory) return;
    let alive = true;
    fetch(`/api/bff/api/v1/finance/sessions/${session}/schedule/removed`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: RemovedLine[] | null) => {
        if (alive && j) setRemovedLines({ key: archKey, items: j.map((x) => ({
          id: x.id, item: x.item ?? "—", amount: Number(x.amount ?? 0), level: x.level, spill_year: x.spill_year, entry_mode: x.entry_mode,
          faculty_code: x.faculty_code, faculty_name: x.faculty_name, programme_code: x.programme_code, programme_name: x.programme_name,
          department_name: x.department_name, programme_faculty_name: x.programme_faculty_name, fee_group: null, fee_group_name: null, semester: x.semester, indigene: x.indigene, ord: 0,
          spillover: x.spillover, kind: x.kind ?? "FEE", status: "REMOVED" as const, removed_at: x.at,
          removed_reason: [x.reason_words, x.reason].filter(Boolean).join(": "),
        })) });
      })
      .catch(() => { /* none listed */ });
    return () => { alive = false; };
  }, [session, wantRemoved, canHistory, archKey]);
  const val = (k: string, d = "") => edits[k] ?? d;

  const indigeneText = (i: ScheduleItem) => i.indigene === "INDIGENE" ? "Indigene" : i.indigene === "NON_INDIGENE" ? "Non-indigene" : null;
  const pgCategoryText = (i: ScheduleItem) => (i.fee_category && !i.pg_stage ? (i.fee_category === "FRESH" ? "Fresh PG students" : "Returning PG students") : null);
  const appliesTo = (i: ScheduleItem) => [i.fee_group_name, i.pg_stage_label ?? levelWords(i.level, i.spillover, i.spill_year), pgCategoryText(i), i.entry_mode === "CCE" ? "CCE (part-time)" : i.entry_mode, i.faculty_name, i.programme_name, indigeneText(i), i.semester ? semesterText(i.semester) : null].filter(Boolean).join(" · ") || "Every student";

  const usageMap = usage && usage.key === usageKey ? usage.map : null;
  const archivedItems = wantArchived && archived?.key === archKey ? archived.items : [];
  const removedItems = wantRemoved && removedLines?.key === archKey ? removedLines.items : [];
  const listLoading = (wantArchived && archived?.key !== archKey) || (wantRemoved && canHistory && removedLines?.key !== archKey);
  const baseItems: ScheduleItem[] = filterStatus === "ACTIVE" ? schedule.items : filterStatus === "ARCHIVED" ? archivedItems
    : filterStatus === "REMOVED" ? removedItems : [...schedule.items, ...archivedItems, ...removedItems];
  const levelChoices = [...new Set(baseItems.map((i) => i.level).filter((l): l is number => l != null))].sort((a, b) => a - b);
  const flagged = schedule.items.filter((i) => i.level_problem).length;
  const lineUse = (i: ScheduleItem) => (i.status === "REMOVED" ? "NONE" : usageMap?.[i.id]?.used_by ?? null);
  const filteredItems = baseItems.filter((i) =>
    (!filterFac || i.faculty_code === filterFac || (filterFac === "__none__" && !i.faculty_code)) &&
    (!filterProg || i.programme_code === filterProg) &&
    (!filterLevel || (filterLevel === "PROBLEM" ? !!i.level_problem : String(i.level ?? "") === filterLevel)) &&
    (!filterSem || String(i.semester ?? "") === filterSem) &&
    (!filterSpill || (filterSpill === "spill" ? i.spillover : !i.spillover)) &&
    (!filterRoute || (filterRoute === "CCE" ? i.entry_mode === "CCE" : i.entry_mode !== "CCE")) &&
    (!filterUse || (filterUse === "USED" ? lineUse(i) != null && lineUse(i) !== "NONE" : filterUse === "UNUSED" ? lineUse(i) === "NONE" : lineUse(i) === filterUse)));
  const pageCount = pageSize > 0 ? Math.max(1, Math.ceil(filteredItems.length / pageSize)) : 1;
  const pageItems = pageSize > 0 ? filteredItems.slice(page * pageSize, page * pageSize + pageSize) : filteredItems;
  // V648: the selection, the lines of this session only; a line is chosen to remove (the Bursar's office) or to deactivate (in force)
  const known = [...schedule.items, ...archivedItems];
  const chosen = selected.filter((id) => known.some((k) => k.id === id));
  const selectable = (i: ScheduleItem) => i.status !== "REMOVED" && (can("REMOVE_FEE_STRUCTURE") || (can("DEACTIVATE_FEE_STRUCTURE") && (i.status ?? "ACTIVE") === "ACTIVE"));
  const pageSelectable = pageItems.filter(selectable);
  const allOnPage = pageSelectable.length > 0 && pageSelectable.every((i) => chosen.includes(i.id));
  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const asRemoveLine = (i: ScheduleItem): RemoveLine => ({ id: i.id, item: i.item, amount: i.amount, level: i.level, faculty_name: i.faculty_name ?? i.programme_faculty_name ?? null,
    department_name: i.department_name ?? null, programme_name: i.programme_name, semester: i.semester, spillover: i.spillover, spill_year: i.spill_year, entry_mode: i.entry_mode });
  const extrasOf = (i: ScheduleItem) => [i.fee_group_name, i.entry_mode === "CCE" ? "CCE (part-time)" : i.entry_mode, indigeneText(i),
    i.kind === "LATE_PAYMENT" ? "Late payment fee" : i.kind === "LATE_REGISTRATION" ? "Late registration fee" : null].filter(Boolean).join(" · ");

  /** the school fees setup as a report (Excel and PDF alike): grouped by faculty — by programme where a faculty's fees differ by
   *  programme — each faculty's first and second semester together before the next, one serial number down the report, under the
   *  University's official header with the session and the filters it was drawn with */
  const reportTitle = "School Fees Setup";
  function reportMeta(): [string, string][] {
    const facLabel = filterFac === "__none__" ? "No faculty (all students)" : filterFac ? (faculties.find((f) => f.code === filterFac)?.name ?? filterFac) : "All faculties";
    const groups = reportSections(filteredItems);
    return [
      ["Academic session", session],
      ["Faculty", facLabel],
      ["Semester", filterSem ? semesterText(Number(filterSem)).replace("Semester: ", "") : "All semesters"],
      ["Students", filterRoute === "CCE" ? "CCE (part-time)" : filterRoute === "FULL_TIME" ? "Full-time" : "Full-time and CCE"],
      ["Spillover", filterSpill === "spill" ? "Spillover lines only" : filterSpill === "normal" ? "Excluding spillover" : "Included"],
      ["Status", filterStatus === "ACTIVE" ? "Active (in force)" : filterStatus === "ARCHIVED" ? "Archived (deactivated)" : filterStatus === "REMOVED" ? "Removed (never used)" : "Active, archived and removed"],
      ["Fee lines", `${filteredItems.length.toLocaleString()} in ${new Set(groups.map((g) => g.faculty)).size} ${new Set(groups.map((g) => g.faculty)).size === 1 ? "faculty" : "faculties"}`],
    ];
  }

  async function exportExcel() {
    const withStatus = filterStatus !== "ACTIVE";
    const blob = await brandedXlsx(reportTitle, withStatus ? FEE_SHEET_HEADERS_WITH_STATUS : FEE_SHEET_HEADERS, feeSheetRows(filteredItems, withStatus), {
      sheetName: `Fees ${session.replace("/", "-")}`, serial: docSerial("FEE"), sub: `${session} academic session`, meta: reportMeta(),
    });
    downloadBlob(blob, `School fees setup ${session.replace("/", "-")}.xlsx`);
  }

  /** V653: the session's lines in force as the one-row-per-fee sheet the upload reads back — edit an amount or a stage, upload it */
  async function downloadUploadSheet() {
    const rows = uploadSheetRows(schedule.items);
    const blob = await brandedXlsx(`School fees to upload, ${session}`, UPLOAD_SHEET_HEADERS, rows, {
      sheetName: `Upload ${session.replace("/", "-")}`, serial: docSerial("FEE"), sub: `${session} academic session`, noSerialColumn: true,
      meta: [["Academic session", session], ["Fee lines", rows.length.toLocaleString()], ["How to use", "Change an amount, a stage or a row, keep the headers, upload it here"]],
    });
    downloadBlob(blob, `School fees to upload ${session.replace("/", "-")}.xlsx`);
  }

  function exportPdf() {
    const serial = docSerial("FEE");
    logExport({ report: reportTitle, format: "PRINT", rows: filteredItems.length, meta: reportMeta(), sub: `${session} academic session`, serial });
    void printDocument("STANDARD_REPORT", {
      title: reportTitle, subtitle: `${session} academic session`, unit: "Bursary", meta: reportMeta(), reference: serial,
      bodyHtml: feeSetupBodyHtml(filteredItems), orientation: "portrait",
      footnote: "Amounts are per semester as stated by the Bursary; a line for a semester applies to students of that level, entry mode and indigeneship in the faculty or programme named.",
    });
  }

  function openEdit(i: ScheduleItem) {
    const known = feeItems.some((it) => it.name === i.item);
    setEditReason("");
    setEditingId(i.id);
    setAdding(true);
    setEdits({
      item: known ? i.item : "__other__", itemOther: known ? "" : i.item, amount: String(i.amount),
      addSession: session, semester: i.semester ? String(i.semester) : "", group: i.fee_group ?? "", kind: i.kind ?? "FEE",
      level: i.level ? String(i.level) : "", mode: i.entry_mode ?? "", faculty: i.faculty_code ?? "", progs: i.programme_code ?? "",
      spill: i.spillover ? (i.spill_year ? String(i.spill_year) : "any") : "",
      pgStage: i.pg_stage ?? "", pgCat: i.pg_stage ? "" : i.fee_category ?? "",
    });
  }
  const [af, setAf] = useState({
    applicationFee: String(applicantFees?.applicationFee ?? ""),
    portalCharge: String(applicantFees?.portalCharge ?? ""),
    acceptanceFee: String(applicantFees?.acceptanceFee ?? ""),
    checkingFee: String(applicantFees?.checkingFee ?? ""),
  });
  // V724: why the figures are stated again — kept with the revision (the PUT's X-Reason reaches moaum.reason); a revised
  // acceptance fee is owed by every applicant of the session who paid the earlier figure, as the difference
  const [afReason, setAfReason] = useState("");
  const statedAcceptance = applicantFees?.stated ? Number(applicantFees.acceptanceFee) : null;
  const typedAcceptance = Number(af.acceptanceFee) || 0;
  const acceptanceRevised = statedAcceptance !== null && typedAcceptance > 0 && typedAcceptance !== statedAcceptance;

  // the applicant fees live under admissions, not finance, so they have their own save
  // the deferment application fee (V264): stated by the Bursary in people.deferment_setting, read by the student's Deferment screen
  const [df, setDf] = useState("");
  const [dfMeta, setDfMeta] = useState<{ fee_updated_at: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/bff/api/v1/deferments/settings").then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (alive && j) { setDf(String(j.fee ?? "")); setDfMeta({ fee_updated_at: j.fee_updated_at ?? null }); }
    }).catch(() => { /* leave blank */ });
    return () => { alive = false; };
  }, []);
  async function saveDefermentFee(): Promise<void> {
    setBusy("df"); setProblem(null);
    try {
      const r = await fetch("/api/bff/api/v1/deferments/settings", { method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Deferment application fee stated: ${df}`) }, body: JSON.stringify({ fee: Number(df) || 0 }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); notifyProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); return; }
      setDfMeta({ fee_updated_at: (j as { fee_updated_at?: string | null }).fee_updated_at ?? new Date().toISOString() });
      notify("Deferment application fee stated");
    } finally { setBusy(null); }
  }
  // the inter-departmental transfer processing fee (Bursary-set; no default: no transfer proceeds until it is stated, and ₦0 is
  // refused). V727: every statement is kept as a revision, with the reason; an open application owes the fee as stated now less
  // what is paid
  const [tf, setTf] = useState("");
  const [tfWhy, setTfWhy] = useState("");
  const [tfStated, setTfStated] = useState(false);
  const [tfRevisions, setTfRevisions] = useState<TransferFeeRevision[] | null>(null);
  const [tfRead, setTfRead] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch("/api/bff/api/v1/finance/transfer-fee").then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (alive && j) { setTf(String(j.amount ?? "")); setTfStated(!!j.stated); }
    }).catch(() => { /* leave blank */ });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    let alive = true;
    fetch("/api/bff/api/v1/finance/transfer-fee/revisions", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const list: unknown = Array.isArray(j) ? j : j?.rows ?? j?.revisions;
      if (alive) setTfRevisions(Array.isArray(list) ? (list as Record<string, unknown>[]).map(transferFeeRevision) : null);
    }).catch(() => { if (alive) setTfRevisions(null); });
    return () => { alive = false; };
  }, [tfRead]);
  const tfAmount = Number(tf);
  const tfRefused = tf.trim() !== "" && !(tfAmount >= 1);
  async function saveTransferFee(): Promise<void> {
    if (!(tfAmount >= 1)) return;
    const ok = await send("tf", "PUT", "/transfer-fee", { amount: tfAmount }, tfWhy.trim() || `Inter-departmental transfer fee set to ${tf}`);
    if (ok) { setTfStated(true); setTfWhy(""); setTfRead((n) => n + 1); }
  }
  // V699: the student identity card replacement fee (Bursary-set; the first card is free, on the matriculation number)
  const [rf, setRf] = useState("");
  const [rfStated, setRfStated] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/bff/api/v1/finance/id-card-replacement-fee").then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (alive && j) { setRf(String(j.amount ?? "")); setRfStated(!!j.stated); }
    }).catch(() => { /* leave blank */ });
    return () => { alive = false; };
  }, []);
  async function saveReplacementFee(): Promise<void> {
    const ok = await send("rf", "PUT", "/id-card-replacement-fee", { amount: Number(rf) || 0 }, `Identity card replacement fee set to ${rf}`);
    if (ok) setRfStated(true);
  }

  // the postgraduate application/acceptance fees (admissions.pg_fee), read by the PG apply page
  const [pgf, setPgf] = useState({ applicationFee: "", acceptanceFee: "", checkingFee: "" });
  const [pgfStated, setPgfStated] = useState(false);
  // V452: an unstated session carries the latest stated one's fees; the intake is the session PG applicants apply for now
  const [pgfCarried, setPgfCarried] = useState<string | null>(null);
  const [pgfIntake, setPgfIntake] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/api/bff/api/v1/pg/sessions/${session}/fees`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (alive && j) { setPgf({ applicationFee: String(j.application_fee ?? ""), acceptanceFee: String(j.acceptance_fee ?? ""), checkingFee: String(j.checking_fee ?? "") }); setPgfStated(!!j.stated); setPgfCarried(j.carriedFrom ?? null); setPgfIntake(!!j.intake); }
    }).catch(() => { /* leave blank */ });
    return () => { alive = false; };
  }, [session]);
  async function savePgFees(): Promise<void> {
    setBusy("pgf"); setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/pg/sessions/${session}/fees`, {
        method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Postgraduate fees stated for ${session}`) },
        body: JSON.stringify({ applicationFee: Number(pgf.applicationFee) || 0, acceptanceFee: Number(pgf.acceptanceFee) || 0, checkingFee: Number(pgf.checkingFee) || 0 }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); notifyProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); return; }
      setPgfStated(true);
      setPgfCarried(null);
    } finally { setBusy(null); }
  }

  // V401: the Bursary's rule for a session whose applicant fees are not stated
  const [policy, setPolicy] = useState<"CARRY" | "REFUSE">(feePolicy ?? "CARRY");
  async function savePolicy(): Promise<void> {
    setBusy("pol");
    setProblem(null);
    try {
      const r = await fetch("/api/bff/api/v1/finance/applicant-fee-policy", {
        method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(policy === "REFUSE" ? "Applicant fees not stated: refused until stated" : "Applicant fees not stated: the last stated session's carried forward") },
        body: JSON.stringify({ policy }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { const p = j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }; setProblem(p); notifyProblem(p); return; }
      notify(policy === "REFUSE" ? "No fee reference until a session's applicant fees are stated" : "The last stated session's fees apply until a session's are stated");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function saveApplicantFees(): Promise<void> {
    setBusy("af");
    setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/admissions/sessions/${session}/applicant-fees`, {
        method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(afReason.trim() || `Applicant / Post-UTME fees stated for ${session}`) },
        body: JSON.stringify({ applicationFee: Number(af.applicationFee) || 0, portalCharge: Number(af.portalCharge) || 0, acceptanceFee: Number(af.acceptanceFee) || 0, checkingFee: Number(af.checkingFee) || 0 }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); notifyProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); return; }
      // V724: a revised acceptance fee is said for what it does: the earlier payers owe the difference, the letter waits for it
      if (acceptanceRevised && statedAcceptance !== null) {
        notify(typedAcceptance > statedAcceptance
          ? `Acceptance fee revised from ${naira(statedAcceptance)} to ${naira(typedAcceptance)}: applicants who paid ${naira(statedAcceptance)} now owe ${naira(typedAcceptance - statedAcceptance)}; their admission letters wait for it`
          : `Acceptance fee revised from ${naira(statedAcceptance)} to ${naira(typedAcceptance)}`);
      } else {
        notify(`Applicant fees stated for ${session}`);
      }
      setAfReason("");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function send(key: string, method: "POST" | "PUT", path: string, body: unknown, reason: string): Promise<boolean> {
    setBusy(key);
    setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/finance${path}`, { method, headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(reason) }, body: JSON.stringify(body ?? {}) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); notifyProblem(j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }); return false; }
      notify(reason);
      router.refresh();
      return true;
    } finally {
      setBusy(null);
    }
  }

  /** V648: an edit names what it did — corrected in place, or a new version beside the line invoices were generated under */
  async function saveEdit(addSession: string, body: Record<string, unknown>): Promise<boolean> {
    setBusy("edit");
    setProblem(null);
    try {
      const why = editReason.trim();
      const r = await fetch(`/api/bff/api/v1/finance/sessions/${addSession}/schedule/${editingId}`, {
        method: "PUT", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(why || `Fee structure edited for ${addSession}: ${String(body.item)}`) },
        body: JSON.stringify({ ...body, reason: why || null }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { const p = j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText }; setProblem(p); notifyProblem(p); return false; }
      const e = (j as { edit?: EditAnswer } | null)?.edit;
      if (e?.outcome === "VERSIONED") toast.success("Fee structure saved as a new version.", "Invoices were made under the line it was: that line is kept, archived, and every invoice and payment keeps its amount.");
      else if (e?.outcome === "UNCHANGED") notify("Nothing changed.", "info");
      else notify("Fee structure saved.");
      setReload((n) => n + 1);
      router.refresh();
      return true;
    } finally {
      setBusy(null);
    }
  }

  async function uploadFees(file: File) {
    setBusy("feeupload");
    setProblem(null);
    setFeeMsg(null);
    try {
      const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
      let sheets: (string | number | null)[][][];
      try {
        sheets = isCsv ? [csvRows(await file.text())] : (await xlsxWorkbook(await file.arrayBuffer())).map((x) => x.rows);
      } catch (err) {
        const p = { status: 400, title: "That file could not be read.",
          detail: `${err instanceof Error ? err.message : String(err)}. Save it from Excel as “Excel Workbook (.xlsx)” or as “CSV (Comma delimited) (.csv)” and upload that — an old .xls or a renamed file will not read.` };
        setProblem(p); notifyProblem(p);
        return;
      }
      // V535: every sheet of the workbook is read — one row per fee, the faculty cross-tab, or the College's blocks — and the
      // upload is shown with its effect before anything changes
      const read = readFeeWorkbook(sheets, cceUpload);
      if (read.layout === "NONE") {
        const p = { status: 400, title: "No fee rows could be read from that file.", detail: "One-row-per-fee: give it Faculty (or Programme code), Level, Entry mode, Semester, Indigene and Amount columns. Cross-tab: a FACULTY/SEMESTER header with level columns, then a block per faculty with 1st and 2nd Semester rows. Blocks: a row naming the programme beside its levels (100L/200DE, 200L … 600L/SP), the Indigenes / Non-Indigene row, then the 1ST, 2ND and TOTAL rows." };
        setProblem(p); notifyProblem(p);
        return;
      }
      setPending({ fileName: file.name, read, cce: cceUpload });
    } catch {
      const p = { status: 400, title: "That file could not be read as a spreadsheet.", detail: "Upload the approved-fees .xlsx." };
      setProblem(p); notifyProblem(p);
    } finally {
      setBusy(null);
    }
  }

  function uploaded(j: Record<string, unknown>, scope: "LISTED" | "SESSION" | null, cce: boolean) {
    const c = j as { rows: number; lines: number; faculties: number; no_faculty: number; no_programme?: number; no_group?: number; spillover?: number; programmes?: number };
    setFeeMsg(`${c.lines} fee lines loaded across ${c.faculties} facult${c.faculties === 1 ? "y" : "ies"}${c.programmes ? `, ${c.programmes} programme${c.programmes === 1 ? "" : "s"} with their own lines` : ""}${c.spillover ? `, ${c.spillover} spillover line${c.spillover === 1 ? "" : "s"}` : ""}${c.no_group ? ` · ${c.no_group} rows named a fee group not on the register` : ""}. ${scope === "SESSION" ? `It replaced the whole ${cce ? "CCE" : "full-time"} structure for ${session}.` : `It replaced the lines of the faculties and programmes in the file; every other line for ${session} stands.`}`);
    notify(`Approved fees uploaded for ${session}`);
    setPending(null);
    router.refresh();
  }

  const rules = schedule.scheme.rules ? (JSON.parse(schedule.scheme.rules) as Record<string, string>) : {};
  const total = schedule.items.filter((i) => !i.level && !i.entry_mode && !i.faculty_code && !i.programme_code).reduce((n, i) => n + Number(i.amount), 0);

  return (
    <>
      <RoleLine allowed={["bursar", "studentaccounts"]} actingOffice={actingOffice} canAct={mayFees} action={may ? "Stating fees and the clearance scheme" : "Stating the session's school fees (the clearance scheme is the Bursar's)"} />
      <Tiles items={[
        ["Items stated", String(schedule.items.length), null, `${session} · every item applies where its filters match`],
        ["Charge to everybody", naira(total), null, "Items with no filter"],
        ["Confirmed this session", naira(schedule.position.confirmed), "var(--green-ink)", `${schedule.position.students_paying} student${schedule.position.students_paying === 1 ? "" : "s"} paying`],
        ["References waiting", String(schedule.position.references_open), schedule.position.references_open ? "var(--red-ink)" : null, "Against the bank's record"],
      ]} />
      {problem ? <ProblemNotice problem={problem} /> : null}
      {schedule.schemeInForce ? (
        <Note kind="ok" title={`Clearance scheme in force under ${schedule.scheme.instrument}`}>
          From {schedule.scheme.from_date}{schedule.scheme.until_date ? ` to ${schedule.scheme.until_date}` : ""}. Registration releases at {rules.REGISTRATION ?? "—"}, the examination at {rules.EXAMINATION ?? "—"}, results at {rules.RESULTS ?? "—"}; arrears block everything.
        </Note>
      ) : (
        <Note kind="bad" title="No clearance scheme is in force, so no payment releases anything" action={<Btn kind="urgent" disabled={!may} onClick={() => { setScheming(true); setEdits({}); }}>Put the recommended scheme in force</Btn>}>
          Recommended: the first instalment (half the charge) opens registration, the identity card and the library; payment in full opens the examination, results, the transcript and convocation; arrears block everything. It is put in force under a minute, from a date.
        </Note>
      )}
      <Panel title={`The charges for ${session}`} right={<span className="row">
        <select aria-label="Session" className="ctl" style={{ width: "auto" }} value={session} onChange={(e) => { if (e.target.value !== session) queryNav(`/finance/fees?session=${encodeURIComponent(e.target.value)}`); }}>
          {(feeSessions.length ? feeSessions : [session]).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Btn kind="primary" disabled={!can("CREATE_FEE_STRUCTURE")} onClick={() => { setEditingId(null); setAdding(true); setEdits({}); }}>Add an item</Btn>
      </span>}>
        <PBody>
          <div className="row row--end">
            <Field id="flt-fac" label="Faculty">
              <select id="flt-fac" className="ctl" style={{ minWidth: 180 }} value={filterFac} onChange={(e) => { setFilterFac(e.target.value); setPage(0); }}>
                <option value="">Every faculty</option>
                <option value="__none__">No faculty (all students)</option>
                {faculties.map((f) => <option key={f.code} value={f.code}>{f.name}</option>)}
              </select>
            </Field>
            <Field id="flt-prog" label="Programme">
              <select id="flt-prog" className="ctl" style={{ minWidth: 180, maxWidth: 260 }} value={filterProg} onChange={(e) => { setFilterProg(e.target.value); setPage(0); }}>
                <option value="">Every programme</option>
                {programmes.filter((pr) => !filterFac || filterFac === "__none__" || pr.faculty_code === filterFac).map((pr) => <option key={pr.code} value={pr.code}>{pr.name}</option>)}
              </select>
            </Field>
            <Field id="flt-level" label="Level">
              <select id="flt-level" className="ctl" style={{ minWidth: 150 }} value={filterLevel} onChange={(e) => { setFilterLevel(e.target.value); setPage(0); }}>
                <option value="">Every level</option>
                <option value="PROBLEM">Outside the programme structure</option>
                {levelChoices.map((l) => <option key={l} value={String(l)}>{l} Level</option>)}
              </select>
            </Field>
            <Field id="flt-status" label="Status">
              <select id="flt-status" className="ctl" style={{ minWidth: 150 }} value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value as typeof filterStatus); setPage(0); }}>
                <option value="ACTIVE">Active (in force)</option>
                <option value="ARCHIVED">Archived (deactivated)</option>
                {canHistory ? <option value="REMOVED">Removed</option> : null}
                <option value="ALL">All</option>
              </select>
            </Field>
            <Field id="flt-use" label="Use">
              <select id="flt-use" className="ctl" style={{ minWidth: 160 }} value={filterUse} onChange={(e) => { setFilterUse(e.target.value); setPage(0); }}>
                <option value="">Used or not</option>
                <option value="USED">Used</option>
                <option value="UNUSED">Never used</option>
                <option value="STUDENTS">Charged to students only</option>
                <option value="INVOICE">Used by invoices</option>
                <option value="PAYMENT">Used by payments</option>
                <option value="LEDGER">Used by the ledger</option>
              </select>
            </Field>
            <Field id="flt-sem" label="Semester">
              <select id="flt-sem" className="ctl" style={{ minWidth: 130 }} value={filterSem} onChange={(e) => { setFilterSem(e.target.value); setPage(0); }}>
                <option value="">Whole session</option><option value="1">First semester</option><option value="2">Second semester</option><option value="3">Third semester</option>
              </select>
            </Field>
            <Field id="flt-spill" label="Spillover">
              <select id="flt-spill" className="ctl" style={{ minWidth: 140 }} value={filterSpill} onChange={(e) => { setFilterSpill(e.target.value); setPage(0); }}>
                <option value="">All students</option><option value="normal">Exclude spillover</option><option value="spill">Spillover only</option>
              </select>
            </Field>
            <Field id="flt-route" label="Students">
              <select id="flt-route" className="ctl" style={{ minWidth: 150 }} value={filterRoute} onChange={(e) => { setFilterRoute(e.target.value); setPage(0); }}>
                <option value="">Full-time and CCE</option><option value="FULL_TIME">Full-time lines</option><option value="CCE">CCE (part-time) lines</option>
              </select>
            </Field>
            <Field id="flt-size" label="Per page">
              <select id="flt-size" className="ctl" style={{ minWidth: 120 }} value={String(pageSize)} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(0); }}>
                {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}<option value="0">All</option>
              </select>
            </Field>
            <span className="grow" />
            <Btn kind="ghost" disabled={!can("EXPORT_FEE_STRUCTURE")} onClick={exportExcel}>Download Excel</Btn>
            <Btn kind="ghost" disabled={!can("EXPORT_FEE_STRUCTURE")} onClick={exportPdf}>Download PDF</Btn>
          </div>
          <div className="sub2 mt-2">{filteredItems.length} of {baseItems.length} line{baseItems.length === 1 ? "" : "s"}{filterFac || filterProg || filterLevel || filterSem || filterSpill || filterRoute || filterUse ? " (filtered)" : ""}{listLoading ? " · reading the archived and removed lines…" : ""}{filterUse && !usageMap ? " · checking each line’s use…" : ""}. A line with no entry mode is the full-time students&rsquo;; CCE students are charged only CCE lines; postgraduate students only lines naming a postgraduate level (700, 800, 900), the Postgraduate entry mode or group, or their programme.</div>
        </PBody>
        {flagged && filterLevel !== "PROBLEM" ? (
          <PBody>
            <Note kind="bad" title={`${flagged} line${flagged === 1 ? " names" : "s name"} a level outside the programme structure`}
              action={<Btn kind="secondary" onClick={() => { setFilterStatus("ACTIVE"); setFilterLevel("PROBLEM"); setPage(0); }}>Show {flagged === 1 ? "it" : "them"}</Btn>}>
              A programme&rsquo;s levels come from its structure (a four-year programme runs 100 to 400 Level). Review each line: one added by mistake is removed permanently if it was never used, archived otherwise. Nothing changes until you confirm.
            </Note>
          </PBody>
        ) : null}
        {(can("REMOVE_FEE_STRUCTURE") || can("DEACTIVATE_FEE_STRUCTURE")) && filterStatus !== "REMOVED" ? (
          <PBody>
            <div className="row">
              <label className="sub2 row row--tight" style={{ gap: 6 }}>
                <input type="checkbox" className="pchk" checked={allOnPage} disabled={!pageSelectable.length}
                  onChange={() => setSelected((cur) => (allOnPage ? cur.filter((id) => !pageSelectable.some((i) => i.id === id)) : [...new Set([...cur, ...pageSelectable.map((i) => i.id)])]))} /> Select every line on this page
              </label>
              {chosen.length ? (
                <>
                  <span className="sub2">{chosen.length} selected</span>
                  <Btn kind="urgent" onClick={() => setRemoving(chosen.map((id) => known.find((k) => k.id === id)).filter((k): k is ScheduleItem => !!k).map(asRemoveLine))}>
                    {can("REMOVE_FEE_STRUCTURE") ? "Remove selected" : "Deactivate selected"}
                  </Btn>
                  <Btn kind="ghost" onClick={() => setSelected([])}>Clear selection</Btn>
                </>
              ) : null}
            </div>
          </PBody>
        ) : null}
        <DTable cols={["|mid", "S/N|num", "Item", "Faculty", "Department", "Programme", "Level|num", "Semester", "Amount|num", "Status", "|num"]} rows={pageItems.map((i, n) => {
          const st = i.status ?? "ACTIVE";
          const u = st === "REMOVED" ? null : usageMap?.[i.id] ?? null;
          const used = u ? u.used_by !== "NONE" : null;
          return [
            selectable(i) ? <input key="c" type="checkbox" className="pchk" aria-label={`Select ${i.item}${i.level ? `, ${i.level} Level` : ""}${i.programme_name ? `, ${i.programme_name}` : ""}`} checked={chosen.includes(i.id)} onChange={() => toggle(i.id)} /> : <span key="c" />,
            <span key="n" className="tnum sub2">{(pageSize > 0 ? page * pageSize : 0) + n + 1}</span>,
            <span key="i"><strong>{i.item}</strong>{i.spillover ? <Pil kind="info" key="sp">{i.spill_year ? `Spillover SP${i.spill_year}` : "Spillover"}</Pil> : null}{extrasOf(i) ? <span className="sub2" style={{ display: "block" }}>{extrasOf(i)}</span> : null}{st === "REMOVED" && i.removed_reason ? <span className="sub2" style={{ display: "block" }}>Removed: {i.removed_reason}</span> : null}</span>,
            <span key="f" className="sub2">{i.faculty_name ?? i.programme_faculty_name ?? "Every faculty"}</span>,
            <span key="d" className="sub2">{i.department_name ?? "—"}</span>,
            <span key="p" className="sub2">{i.programme_name ?? "Every programme"}</span>,
            <span key="l" className="tnum">{i.level ?? "Every"}{i.pg_stage_label ? <> <Pil kind="info" title={i.pg_stage_label}>{pgStages.find((x) => x.code === i.pg_stage)?.short_label ?? i.pg_stage}</Pil></> : null}{!i.pg_stage && i.fee_category ? <> <Pil kind="info" title={pgCategoryText(i) ?? undefined}>{i.fee_category === "FRESH" ? "Fresh" : "Returning"}</Pil></> : null}{i.level_problem ? <> <Pil kind="bad" title={i.level_problem}>Not in the structure</Pil></> : null}</span>,
            <span key="s" className="sub2">{i.semester ? semesterText(i.semester).replace("Semester: ", "") : "Whole session"}</span>,
            <span key="m" className="tnum">{naira(i.amount)}</span>,
            <span key="t" className="row row--tight" style={{ flexWrap: "wrap" }}>
              <Pil kind={STATUS_WORDS[st][1]}>{STATUS_WORDS[st][0]}</Pil>
              {u ? <Pil kind={USED_WORDS[u.used_by][1]} title={u.message}>{USED_WORDS[u.used_by][0]}</Pil> : st !== "REMOVED" && canView && !usageMap ? <span className="sub2">Checking use…</span> : null}
            </span>,
            <span key="x" className="row row--tight row--right">
              <IcoBtn icon="eye" label={`View ${i.item}${i.level ? `, ${i.level} Level` : ""}`} onClick={() => setViewing(i)} />
              {st === "ACTIVE" && can("EDIT_FEE_STRUCTURE") ? <IcoBtn icon="edit" label={`Edit ${i.item}${i.level ? `, ${i.level} Level` : ""}`} disabled={busy !== null} onClick={() => openEdit(i)} /> : null}
              {st !== "REMOVED" && can("REMOVE_FEE_STRUCTURE") && used !== true && (st === "ACTIVE" || used === false)
                ? <IcoBtn icon="trash" danger label={`Remove ${i.item}${i.level ? `, ${i.level} Level` : ""}`} disabled={busy !== null} onClick={() => setRemoving([asRemoveLine(i)])} /> : null}
              {st === "ACTIVE" && can("DEACTIVATE_FEE_STRUCTURE") && (!can("REMOVE_FEE_STRUCTURE") || used === true)
                ? <IcoBtn icon="box" label={`Deactivate ${i.item}${i.level ? `, ${i.level} Level` : ""}`} disabled={busy !== null} onClick={() => setRemoving([asRemoveLine(i)])} /> : null}
              {canHistory ? <IcoBtn icon="clock" label={`History of ${i.item}${i.level ? `, ${i.level} Level` : ""}`} onClick={() => setHistoryOf(i)} /> : null}
            </span>,
          ];
        })} texts={pageItems.map((i) => `${i.item} ${appliesTo(i)} ${i.department_name ?? ""} ${i.level ?? ""}`)} />
        {!schedule.items.length && filterStatus === "ACTIVE" ? <PBody><div className="sub2">No charge is stated for {session}. Until one is, no reference can be generated and registration waits.</div></PBody>
          : !filteredItems.length ? <PBody><div className="sub2">No fee line matches the filters.</div></PBody> : null}
        {pageSize > 0 && filteredItems.length > pageSize ? (
          <PBody>
            <div className="row row--right">
              <Btn kind="ghost" disabled={page <= 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</Btn>
              <span className="sub2">Page {Math.min(page, pageCount - 1) + 1} of {pageCount}</span>
              <Btn kind="ghost" disabled={page >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}>Next</Btn>
            </div>
          </PBody>
        ) : null}
      </Panel>
      <FeeWatch session={session} faculties={faculties} programmes={programmes} sessions={sessions} may={mayFees} />
      {/* V571: who is charged the spillover lines — by the level or by the cohort, the Bursar's choice after a preview */}
      <SpillBasis session={session} may={actingOffice === "bursar" || actingOffice === "super"} mayFees={mayFees} />
      {/* V580: what correcting every waiting level would do to the current session's charges */}
      <LevelFeeEffectRun mayStart={mayFees} mayStateFees={mayFees} mayCorrect={["academic", "registrar", "dregistrar", "super"].includes(actingOffice ?? "")} />
      <FeeCopy session={session} sessions={feeSessions} may={mayFees} />
      {/* V520: every change to the session's fee lines, from the audit trail */}
      <FeeHistory session={session} />
      {mayFees ? (
        <Panel title="Upload the approved fees structure" right="Council's approved table, in one upload">
          <PBody>
            <div className="sub2 mb-2">Upload the approved fees spreadsheet (.xlsx or .csv) as it was approved: a block per faculty with 1st and 2nd Semester rows and a column per level, split Indigene / Non-indigene; the College&rsquo;s sheet with a block per programme (MBBS, Nursing … with 100L/200DE, 200L … 600L/SP and a TOTAL row); or a <b>one-row-per-fee</b> table with <i>Faculty, Level, Entry mode, Semester, Indigene, Amount</i> — and, for postgraduate fees, <i>PG stage</i> (800 B — Year 2, 900 D …) or <i>Fresh or returning</i>; <b>Download as an upload sheet</b> gives the session&rsquo;s lines in that layout to edit and upload back. Before anything changes you see what it would change — the lines new, changed and ended for each faculty and programme, and the students still with no fee — and choose whether it replaces <b>only the faculties and programmes in the file</b> or the whole {cceUpload ? "CCE" : "full-time"} structure for {session}. The CCE and full-time structures never replace each other.</div>
            <div className="row">
              <label className={`btn btn--primary m-0${busy === "feeupload" ? " btn--disabled" : ""}`} style={{ cursor: busy === "feeupload" ? "not-allowed" : "pointer" }}>
                {busy === "feeupload" ? "Uploading…" : "Upload approved fees (.xlsx / .csv)"}
                <input type="file" accept=".xlsx,.csv" style={{ display: "none" }} disabled={busy === "feeupload"} onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadFees(f); e.target.value = ""; }} />
              </label>
              <Btn kind="secondary" disabled={!schedule.items.length} busyLabel="Preparing…" onClick={downloadUploadSheet}>Download as an upload sheet</Btn>
              <Btn kind="ghost" disabled={busy !== null || !schedule.items.length} onClick={() => setClearing(true)}>{busy === "clear" ? "Clearing…" : `Clear the ${session} ${filterRoute === "CCE" ? "CCE " : filterRoute === "FULL_TIME" ? "full-time " : ""}schedule`}</Btn>
            </div>
            <label className="sub2 row row--tight mt-2" style={{ gap: 6 }}><input type="checkbox" className="pchk" checked={cceUpload} onChange={(e) => setCceUpload(e.target.checked)} /> This is the fee structure of the Centre for Continuing Education (CCE, part-time): every line is loaded for entry mode CCE</label>
            <div className="sub2 mt-2">Use <b>Clear</b> only to empty a session whose fees were stated by mistake.</div>
            {feeMsg ? <Note kind="ok" title="Approved fees loaded">{feeMsg}</Note> : null}
            {pending ? (
              <FeeUploadPreview session={session} action="STRUCTURE" fileName={pending.fileName} read={pending.read} cce={pending.cce}
                programmes={programmes} faculties={faculties} onClose={() => setPending(null)} onApplied={(j, scope) => uploaded(j, scope, pending.cce)} />
            ) : null}
          </PBody>
        </Panel>
      ) : null}
      <Panel title="References waiting on the bank's record" right={`${open.length}`}>
        <DTable cols={["Reference", "Student", "Amount|num", "Generated|mid", "|num"]} rows={open.map((r) => [
          <span className="tnum" key="r">{r.reference}</span>,
          <Two key="s" a={`${r.surname}, ${r.other_names}`} b={`${r.matric_no ?? r.admission_no} · ${r.programme} · ${r.current_level} Level`} />,
          <span className="tnum" key="a">{naira(r.amount)}</span>,
          <span className="sub2 tnum" key="g">{new Date(r.generated_at).toLocaleString("en-GB")}</span>,
          <Btn kind="primary" key="c" disabled={!may} onClick={() => { setConfirming(r); setEdits({}); }}>Confirm</Btn>,
        ])} texts={open.map((r) => `${r.reference} ${r.surname} ${r.other_names} ${r.matric_no} ${r.admission_no}`)} />
        {!open.length ? <PBody><div className="sub2">Nothing waits.</div></PBody> : null}
      </Panel>
      {adding ? (() => {
        const addSession = val("addSession", session);
        const facultyPick = val("faculty");
        const facultyName = faculties.find((f) => f.code === facultyPick)?.name;
        const facProgrammes = facultyPick ? programmes.filter((pr) => pr.faculty_code === facultyPick) : programmes;
        const itemName = val("item") === "__other__" ? val("itemOther").trim() : val("item");
        const selectedProgs = (val("progs") ? val("progs").split(",") : []).filter(Boolean);
        const toggleProg = (code: string) => { const s = new Set(selectedProgs); if (s.has(code)) s.delete(code); else s.add(code); setEdits({ ...edits, progs: [...s].join(",") }); };
        return (
        <Modal title={editingId ? "Edit the charge item" : "An item of the charge"} sub={`${addSession} · applies where every filter it carries matches, or is blank`} onClose={() => { setAdding(false); setEditingId(null); }}
          foot={<><Btn kind="ghost" onClick={() => { setAdding(false); setEditingId(null); }}>Cancel</Btn><span className="grow" /><Btn kind="primary" disabled={!itemName || !val("amount") || busy !== null} onClick={async () => {
            // 27 Oct 2026: "150,000" or "₦150,000" was sent as no amount at all, and the API answered "Invalid request content"
            const amount = Number(val("amount").replace(/[^0-9.]/g, ""));
            if (!Number.isFinite(amount) || amount < 0) {
              const p = { status: 400, title: "Please check the amount", detail: "Enter the amount in naira as a number, for example 150000." };
              setProblem(p); notifyProblem(p);
              return;
            }
            const shared = { item: itemName, amount, level: val("level") ? Number(val("level")) : null, entryMode: val("mode") || null, feeGroup: val("group") || null, semester: val("semester") ? Number(val("semester")) : null, ord: Number(val("ord") || "0"), facultyCode: val("faculty") || null, kind: val("kind") || "FEE",
              /* V613: a spillover line and its year — the level is then the programme's final level */
              spillover: !!val("spill"), spillYear: val("spill") && val("spill") !== "any" ? Number(val("spill")) : null,
              /* V651: a postgraduate stage, or fresh / returning PG students without one */
              pgStage: val("pgStage") || null, feeCategory: val("pgStage") ? null : val("pgCat") || null };
            let ok = true;
            if (editingId) {
              // V648: the one line edited — in place, or a new version beside the line invoices were made under
              ok = await saveEdit(addSession, { ...shared, programmeCode: selectedProgs[0] ?? null });
            } else if (selectedProgs.length) {
              // one row per chosen programme; the fee applies to exactly those
              for (const code of selectedProgs) {
                ok = (await send(`add-${code}`, "POST", `/sessions/${addSession}/schedule`, { ...shared, programmeCode: code }, `Fee item stated for ${addSession}: ${itemName} · ${code}`)) && ok;
              }
            } else {
              // none chosen: the whole faculty (if one is set), else every programme
              ok = await send("add", "POST", `/sessions/${addSession}/schedule`, { ...shared, programmeCode: null }, `Fee item stated for ${addSession}: ${itemName}`);
            }
            if (ok) { setAdding(false); setEditingId(null); if (addSession !== session) queryNav(`/finance/fees?session=${encodeURIComponent(addSession)}`); }
          }}>{busy === "edit" ? "Saving fee structure…" : busy === "add" || (busy ?? "").startsWith("add-") ? "Stating…" : editingId ? "Save changes" : "State the item"}</Btn></>}>
          <div className="grid grid--2">
            <Field id="fi" label="Payment item" hint="A payment category; choose Other to name a one-off">
              <select id="fi" className="ctl" value={val("item")} onChange={(e) => setEdits({ ...edits, item: e.target.value })}>
                <option value="">— choose an item —</option>
                {feeItems.map((it) => <option key={it.code} value={it.name}>{it.name}</option>)}
                <option value="__other__">Other (type a name)…</option>
              </select>
            </Field>
            <Field id="fa" label="Amount" hint="In naira"><input id="fa" className="ctl tnum" value={val("amount")} inputMode="decimal" placeholder="150000" onChange={(e) => setEdits({ ...edits, amount: e.target.value.replace(/[^0-9.]/g, "") })} /></Field>
          </div>
          {editingId ? (
            <Field id="fre" label="Reason for the change" hint="Kept with the change and in the audit trail; a line invoices were made under is kept as it was and the corrected line stated beside it">
              <input id="fre" className="ctl" value={editReason} maxLength={400} onChange={(e) => setEditReason(e.target.value)} placeholder="e.g. Council approved the new amount" />
            </Field>
          ) : null}
          {val("item") === "__other__" ? <Field id="fio" label="Item name" hint="The name this charge appears under"><input id="fio" className="ctl" value={val("itemOther")} onChange={(e) => setEdits({ ...edits, itemOther: e.target.value })} placeholder="e.g. Faculty dues" /></Field> : null}
          <div className="grid grid--2">
            <Field id="fs" label="Session" hint={editingId ? "A line stays in its session; state it in another session and remove it here" : "Which session this charge is for"}><select id="fs" className="ctl" disabled={!!editingId} value={addSession} onChange={(e) => setEdits({ ...edits, addSession: e.target.value })}>{(feeSessions.length ? feeSessions : [session]).map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
            <Field id="fsem" label="Semester" hint="Blank for the whole session"><select id="fsem" className="ctl" value={val("semester")} onChange={(e) => setEdits({ ...edits, semester: e.target.value })}><option value="">Whole session</option><option value="1">First semester</option><option value="2">Second semester</option></select></Field>
          </div>
          <Field id="fk" label="Kind" hint="A late fee is charged only during the window's late period, when the obligation was not met in time">
            <select id="fk" className="ctl" value={val("kind") || "FEE"} onChange={(e) => setEdits({ ...edits, kind: e.target.value })}>
              <option value="FEE">Fee (charged as stated)</option>
              <option value="LATE_PAYMENT">Late school fees payment fee</option>
              <option value="LATE_REGISTRATION">Late registration fee</option>
            </select>
          </Field>
          <Field id="fg" label="Programme group" hint="Undergraduate, Postgraduate, GST, EPS — blank for every group">
            <select id="fg" className="ctl" value={val("group")} onChange={(e) => setEdits({ ...edits, group: e.target.value })}>
              <option value="">Every group</option>
              {feeGroups.map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}
            </select>
          </Field>
          <div className="grid grid--2">
            <Field id="fl" label="Level" hint={val("spill") ? "The programme's final level (400 on a four-year programme, 500 on a five-year one); blank for every programme" : "The levels the programme structure has; blank for every level"}><select id="fl" className="ctl" value={val("level")} onChange={(e) => setEdits({ ...edits, level: e.target.value })}><option value="">Every level</option>{(() => {
              // V648: the programme structure's levels — the programmes ticked, else the faculty's, else every programme's — never a fixed list
              const allowed = levelsFor(programmes, facultyPick, selectedProgs);
              const current = val("level") ? Number(val("level")) : null;
              const shown = current != null && !allowed.includes(current) ? [...allowed, current].sort((x, y) => x - y) : allowed;
              return shown.map((l) => <option key={l} value={l}>{l === 700 ? "700 · PGD" : l === 800 ? "800 · Master’s" : l === 900 ? "900 · Doctoral" : l}{allowed.includes(l) ? "" : " (outside the programme structure)"}</option>);
            })()}</select></Field>
            <Field id="fm" label="Entry mode" hint="Blank for every full-time mode; a CCE student is charged only CCE lines"><select id="fm" className="ctl" value={val("mode")} onChange={(e) => setEdits({ ...edits, mode: e.target.value })}><option value="">Every full-time mode</option><option>UTME</option><option>DIRECT_ENTRY</option><option>TRANSFER</option><option>POSTGRADUATE</option><option value="CCE">CCE — Centre for Continuing Education (part-time)</option></select></Field>
          </div>
          {/* V651: a postgraduate line names a stage (800 B — Year 2) or fresh / returning students; the stage sets the level */}
          {Number(val("level")) >= 700 || val("mode") === "POSTGRADUATE" || val("pgStage") ? (
            <div className="grid grid--2">
              <Field id="fpgs" label="Postgraduate stage" hint="Blank for every stage of the level; a stage line reaches only its students">
                <select id="fpgs" className="ctl" value={val("pgStage")} onChange={(e) => { const st = pgStages.find((x) => x.code === e.target.value); setEdits({ ...edits, pgStage: e.target.value, pgCat: "", level: st ? String(st.level) : val("level"), spill: st ? "" : val("spill") }); }}>
                  <option value="">Every stage</option>
                  {pgStages.filter((x) => !Number(val("level")) || x.level === Number(val("level"))).map((x) => <option key={x.code} value={x.code}>{x.label} — {x.category === "FRESH" ? "fresh" : "returning"}</option>)}
                </select>
              </Field>
              <Field id="fpgc" label="Fresh or returning" hint={val("pgStage") ? "Set by the stage: the first stage of a cycle is fresh, every later one returning" : "Blank for both"}>
                <select id="fpgc" className="ctl" disabled={!!val("pgStage")} value={val("pgStage") ? (pgStages.find((x) => x.code === val("pgStage"))?.category ?? "") : val("pgCat")} onChange={(e) => setEdits({ ...edits, pgCat: e.target.value })}>
                  <option value="">Fresh and returning</option><option value="FRESH">Fresh (the first stage of a cycle)</option><option value="RETURNING">Returning (a later stage)</option>
                </select>
              </Field>
            </div>
          ) : null}
          {/* V613: a spillover line, for any spillover year or for SP1, SP2 or SP3 alone — "400 Level (SP1) First semester" */}
          <Field id="fsp" label="Spillover" hint="A spillover line is charged to students past the programme's final year on the basis the Bursary set below; the level above then names the programme's final level">
            <select id="fsp" className="ctl" value={val("spill")} onChange={(e) => setEdits({ ...edits, spill: e.target.value })}>
              <option value="">No — the students of the level</option>
              <option value="any">Spillover — any spillover year</option>
              <option value="1">Spillover SP1 — the first spillover year</option>
              <option value="2">Spillover SP2 — the second spillover year</option>
              <option value="3">Spillover SP3 — the third spillover year and beyond</option>
            </select>
          </Field>
          <Field id="ff" label="Faculty" hint="Choose a faculty to list its programmes"><select id="ff" className="ctl" value={val("faculty")} onChange={(e) => setEdits({ ...edits, faculty: e.target.value, progs: "" })}><option value="">Every faculty</option>{faculties.map((f) => <option key={f.code} value={f.code}>{f.name}</option>)}</select></Field>
          <Field id="fp" label="Programmes" hint={facultyPick ? `Tick a single programme, two or more, or none for all programmes in ${facultyName ?? "the faculty"}` : "Choose a faculty above to target specific programmes; otherwise the charge applies to every programme"}>
            {facultyPick ? (
              <>
                <div className="row mb-2">
                  <Btn kind="ghost" onClick={() => setEdits({ ...edits, progs: facProgrammes.map((pr) => pr.code).join(",") })}>Select all</Btn>
                  {selectedProgs.length ? <Btn kind="ghost" onClick={() => setEdits({ ...edits, progs: "" })}>Clear (all in faculty)</Btn> : null}
                  <span className="sub2">{selectedProgs.length ? `${selectedProgs.length} selected` : `All programmes in ${facultyName ?? "the faculty"}`}</span>
                </div>
                <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--line-2)", borderRadius: "var(--r-md)", padding: "var(--s-2)", display: "grid", gap: "var(--s-1)" }}>
                  {facProgrammes.length ? facProgrammes.map((pr) => (
                    <label key={pr.code} className="sub2 row" style={{ cursor: "pointer" }}>
                      <input type="checkbox" className="pchk" checked={selectedProgs.includes(pr.code)} onChange={() => toggleProg(pr.code)} /> {pr.name}
                    </label>
                  )) : <span className="sub2">No programme in this faculty.</span>}
                </div>
              </>
            ) : <div className="sub2">Applies to every programme. Choose a faculty above to target one, two or more.</div>}
          </Field>
        </Modal>
        );
      })() : null}
      {removing ? (
        <FeeLineRemove session={session} lines={removing} permissions={perms} onClose={() => setRemoving(null)}
          onDone={() => { setRemoving(null); setSelected([]); setReload((n) => n + 1); router.refresh(); }} />
      ) : null}
      {viewing ? (
        <FeeLineView session={session} line={asRemoveLine(viewing)} status={STATUS_WORDS[viewing.status ?? "ACTIVE"][0]} levelProblem={viewing.level_problem ?? null}
          removed={viewing.status === "REMOVED"} onClose={() => setViewing(null)} onHistory={canHistory ? () => { setHistoryOf(viewing); setViewing(null); } : null} />
      ) : null}
      {historyOf ? <FeeLineHistory session={session} line={{ id: historyOf.id, item: historyOf.item }} onClose={() => setHistoryOf(null)} /> : null}
      {confirming ? (
        <Modal title={`Confirm ${confirming.reference}`} sub={`${confirming.surname}, ${confirming.other_names} · ${naira(confirming.amount)}`} onClose={() => setConfirming(null)}
          foot={<><Btn kind="ghost" onClick={() => setConfirming(null)}>Cancel</Btn><span className="grow" /><Btn kind="go" disabled={!val("channel") || busy !== null} onClick={async () => { const ok = await send("confirm", "POST", `/references/${confirming.reference}/confirm`, { channel: val("channel"), note: val("note") || undefined }, `Payment ${confirming.reference} confirmed against the bank's record`); if (ok) setConfirming(null); }}>{busy === "confirm" ? "Confirming…" : "Confirm the payment"}</Btn></>}>
          <Field id="ch" label="Channel"><select id="ch" className="ctl" value={val("channel")} onChange={(e) => setEdits({ ...edits, channel: e.target.value })}><option value="">Choose…</option><option>Bank transfer</option><option>Bank branch</option><option>USSD</option><option>Card</option></select></Field>
          <Field id="nt" label="Note" hint="Teller number, transaction reference"><input id="nt" className="ctl" value={val("note")} onChange={(e) => setEdits({ ...edits, note: e.target.value })} /></Field>
          <Note kind="info" title="Confirmed against the bank's record, not by this page">The receipt is issued the moment you confirm, and the student is told by email and SMS.</Note>
        </Modal>
      ) : null}
      {scheming ? (
        <Modal title="Put the recommended clearance scheme in force" sub="Under a minute, from a date" onClose={() => setScheming(false)}
          foot={<><Btn kind="ghost" onClick={() => setScheming(false)}>Cancel</Btn><span className="grow" /><Btn kind="urgent" disabled={!val("instrument") || busy !== null} onClick={async () => { const ok = await send("scheme", "POST", "/clearance-scheme", { instrument: val("instrument"), from: val("from") || undefined }, `Clearance scheme put in force under ${val("instrument")}`); if (ok) setScheming(false); }}>{busy === "scheme" ? "Putting in force…" : "Put in force"}</Btn></>}>
          <Field id="si" label="Instrument" hint="The Council or Bursary minute that approved it"><input id="si" className="ctl" value={val("instrument")} onChange={(e) => setEdits({ ...edits, instrument: e.target.value })} placeholder="BUR/2026/04" /></Field>
          <Field id="sf" label="From" hint="Blank for today"><input id="sf" className="ctl tnum" type="date" value={val("from")} onChange={(e) => setEdits({ ...edits, from: e.target.value })} /></Field>
          <div className="sub2">Registration, identity card and library release at the first instalment; the examination, results, transcript and convocation at payment in full; hostel is not gated; arrears block everything. Two schemes cannot overlap in time.</div>
        </Modal>
      ) : null}
      {clearing ? (
        <FeeClearPreview session={session} kind={filterRoute} busy={busy === "clear"} onClose={() => setClearing(false)}
          onClear={async () => { const ok = await send("clear", "POST", `/sessions/${session}/schedule/clear${filterRoute ? `?kind=${filterRoute}` : ""}`, {}, `Fee schedule cleared for ${session}${filterRoute === "CCE" ? " (CCE lines)" : filterRoute === "FULL_TIME" ? " (full-time lines)" : ""}`); if (ok) setClearing(false); }} />
      ) : null}
      <GstFeePanel session={session} data={gstFee} faculties={faculties} programmes={programmes} may={actingOffice === "bursar" || actingOffice === "super"} />
      {/* V752: the SIWES registration fee, beside the GST fee — a fee of its own, never a school-fee line */}
      <SiwesFeePanel session={session} data={siwesFee} actingOffice={actingOffice} />
      {/* V766: the inter-university transfer application fee, beside the SIWES fee — published per session, nothing allowed */}
      <IutFeePanel session={session} data={iutFee} actingOffice={actingOffice} />
      <Panel title="Applicant · Post-UTME fees" right={applicantFees?.stated ? `Stated for ${session}` : applicantFees?.carriedFrom ? `Carried forward from ${applicantFees.carriedFrom} — not yet stated for ${session}` : `Built-in figures (nothing stated yet)`}>
        <PBody>
        {applicantFees && !applicantFees.stated && applicantFees.windowOpen ? (
          <Note kind="bad" title={`The application window for ${session} is open and its applicant fees are not stated`}>
            {applicantFees.policy === "REFUSE" ? "Under the rule below no applicant is issued a fee reference until they are stated: state them now." : applicantFees.carriedFrom ? `Applicants are being charged the ${applicantFees.carriedFrom} amounts, carried forward: state ${session}'s so the right amounts apply.` : "Applicants are being charged the built-in amounts: state them now."}
          </Note>
        ) : null}
          <div className="sub2 mb-3">
            The Post-UTME screening fee (with the portal charge) and the acceptance fee, charged to applicants under <b>Applicant</b>.
          </div>
          <div className="grid grid--3">
            <Field id="af-app" label="Post-UTME screening fee" hint="What the applicant pays to apply and be screened"><input id="af-app" className="ctl tnum" inputMode="numeric" value={af.applicationFee} onChange={(e) => setAf({ ...af, applicationFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="2000" disabled={!may} /></Field>
            <Field id="af-port" label="Portal and payment charge" hint="Added to the screening fee at checkout"><input id="af-port" className="ctl tnum" inputMode="numeric" value={af.portalCharge} onChange={(e) => setAf({ ...af, portalCharge: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="300" disabled={!may} /></Field>
            <Field id="af-acc" label="Acceptance fee" hint="Paid on an offer; credited to first-session charges"><input id="af-acc" className="ctl tnum" inputMode="numeric" value={af.acceptanceFee} onChange={(e) => setAf({ ...af, acceptanceFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="30000" disabled={!may} /></Field>
            <Field id="af-chk" label="Admission checking fee" hint="Paid on its own, once, to view the released admission status; the acceptance fee follows separately"><input id="af-chk" className="ctl tnum" inputMode="numeric" value={af.checkingFee} onChange={(e) => setAf({ ...af, checkingFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="0" disabled={!may} /></Field>
          </div>
          {/* V724: the acceptance fee's revisions — every statement is kept (admissions.applicant_fee_revision); an applicant who paid an
              earlier figure owes the difference, never the fee again, and the admission letter waits for the balance */}
          <div className="mt-2" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 10 }}>
            <div className="eyebrow">Acceptance fee revisions</div>
            {applicantFees?.revisions?.length ? (
              <DTable noPrint pageSize={0} cols={["Stated", "Acceptance fee|num", "Before|num", "By", "Reason"]} rows={[...applicantFees.revisions].sort((a, b) => (b.statedAt ?? "").localeCompare(a.statedAt ?? "")).map((v) => [
                <span key="w" className="sub2 tnum">{whenStated(v.statedAt)}</span>,
                <span key="a" className="tnum"><b>{naira(v.acceptanceFee)}</b></span>,
                <span key="b" className="tnum sub2">{v.previousAcceptanceFee !== null && v.previousAcceptanceFee !== undefined ? naira(v.previousAcceptanceFee) : "—"}</span>,
                <span key="o" className="sub2">{[v.statedBy, v.statedOffice].filter(Boolean).join(" · ") || "—"}</span>,
                <span key="r" className="sub2">{v.reason ?? "—"}</span>,
              ])} />
            ) : (
              <div className="sub2 mt-1">
                {applicantFees?.stated
                  ? <>Acceptance fee as stated now: <b>{naira(applicantFees.acceptanceFee)}</b>{whenStated(applicantFees.statedAt) ? ` · stated ${whenStated(applicantFees.statedAt)}` : ""}{applicantFees.previousAcceptanceFee !== null && applicantFees.previousAcceptanceFee !== undefined ? ` · before that ${naira(applicantFees.previousAcceptanceFee)}` : ""}.</>
                  : <>No acceptance fee is stated for {session} yet.</>}
                {" "}Every statement of the session&rsquo;s applicant fees is kept on the audit spine with who made it, from which office and why.
              </div>
            )}
            {acceptanceRevised && statedAcceptance !== null ? (
              <Note kind={typedAcceptance > statedAcceptance ? "bad" : "info"} title={`Revising the acceptance fee from ${naira(statedAcceptance)} to ${naira(typedAcceptance)}`}>
                {typedAcceptance > statedAcceptance
                  ? <>Every applicant of {session} who paid {naira(statedAcceptance)} will owe <b>{naira(typedAcceptance - statedAcceptance)}</b> — never the fee again — and see it on the applicant dashboard; their admission letter is issued once the balance is paid. A reference still open at the earlier figure stops being payable. The place held by the first payment is kept.</>
                  : <>Applicants who paid {naira(statedAcceptance)} owe nothing more; a reference still open at the earlier figure stops being payable.</>}
              </Note>
            ) : null}
          </div>
          <div className="row mt-2" style={{ flexWrap: "wrap", gap: "var(--s-3)" }}>
            <Btn kind="primary" disabled={!may || busy !== null || !af.applicationFee.trim() || (acceptanceRevised && afReason.trim().length < 5)} onClick={() => void saveApplicantFees()}>{busy === "af" ? "Saving…" : acceptanceRevised ? "Revise the applicant fees" : "State the applicant fees"}</Btn>
            {may ? <Field id="af-reason" label={acceptanceRevised ? "Reason for the revision" : "Reason (optional)"} hint="Kept with the statement"><input id="af-reason" className="ctl" value={afReason} maxLength={500} onChange={(e) => setAfReason(e.target.value)} placeholder="e.g. Council's approval of 11 November 2026" disabled={busy !== null} /></Field> : null}
            <span className="sub2">Applying costs the screening fee plus the portal charge &mdash; {naira((Number(af.applicationFee) || 0) + (Number(af.portalCharge) || 0))}. Accepting an offer costs the acceptance fee plus the checking fee &mdash; {naira((Number(af.acceptanceFee) || 0) + (Number(af.checkingFee) || 0))}.</span>
          </div>
          <div className="row row--end mt-3" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 10 }}>
            <Field id="af-policy" label="A session whose applicant fees are not stated" hint="The Bursary's rule, for the University; the go-live readiness names the sessions it applies to">
              <select id="af-policy" className="ctl" value={policy} onChange={(e) => setPolicy(e.target.value as "CARRY" | "REFUSE")} disabled={!may}>
                <option value="CARRY">Charge the last stated session&rsquo;s amounts until stated</option>
                <option value="REFUSE">Refuse a fee reference until stated</option>
              </select>
            </Field>
            <Btn kind="secondary" disabled={!may || busy !== null || policy === (feePolicy ?? "CARRY")} onClick={() => void savePolicy()}>{busy === "pol" ? "Saving…" : "Set the rule"}</Btn>
          </div>
        </PBody>
      </Panel>
      {/* V724: the student portal's fee gate for fresh admits — set here by the Bursar (the Director of ICT and an administrator too),
          its exceptions the Bursary's; read by the API on every student request */}
      <PortalFeeGatePanel actingOffice={actingOffice} sessions={sessions} />
      <Panel title="Postgraduate · application &amp; acceptance fees" right={pgfStated ? `Stated for ${session}` : pgfCarried ? `Not yet stated for ${session} — ${pgfCarried}'s charged` : `Default (not yet stated for ${session})`}>
        <PBody>
          {!pgfStated && pgfIntake ? (
            <Note kind="info" title={`Postgraduate applicants for ${session} are being charged ${pgfCarried ? `the ${pgfCarried} fees` : "the default fees"}`}>
              {session} is the session postgraduate applicants apply for now. Until its fees are stated here, {pgfCarried ? `the ${pgfCarried} amounts shown below are` : "the default amounts shown below are"} charged for the application, the admission checking and the acceptance.
            </Note>
          ) : null}
          <div className="sub2 mb-3">
            The postgraduate application and acceptance fees. Until stated, the latest stated session&rsquo;s apply{pgfCarried ? ` (${pgfCarried})` : ""}; where none was ever stated, a default.
          </div>
          <div className="grid grid--2">
            <Field id="pgf-app" label="PG application fee" hint="What a postgraduate applicant pays to apply"><input id="pgf-app" className="ctl tnum" inputMode="numeric" value={pgf.applicationFee} onChange={(e) => setPgf({ ...pgf, applicationFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="20000" disabled={!may} /></Field>
            <Field id="pgf-acc" label="PG acceptance fee" hint="Paid on an offer"><input id="pgf-acc" className="ctl tnum" inputMode="numeric" value={pgf.acceptanceFee} onChange={(e) => setPgf({ ...pgf, acceptanceFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="50000" disabled={!may} /></Field>
            <Field id="pgf-chk" label="PG checking fee" hint="Paid on acceptance, with the acceptance fee"><input id="pgf-chk" className="ctl tnum" inputMode="numeric" value={pgf.checkingFee} onChange={(e) => setPgf({ ...pgf, checkingFee: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="3000" disabled={!may} /></Field>
          </div>
          <div className="row mt-2">
            <Btn kind="primary" disabled={!may || busy !== null || !pgf.applicationFee.trim()} onClick={() => void savePgFees()}>{busy === "pgf" ? "Saving…" : "State the postgraduate fees"}</Btn>
            <span className="sub2">A postgraduate applicant pays {naira(Number(pgf.applicationFee) || 0)} to apply; accepting an offer costs {naira((Number(pgf.acceptanceFee) || 0) + (Number(pgf.checkingFee) || 0))} (acceptance {naira(Number(pgf.acceptanceFee) || 0)} + checking {naira(Number(pgf.checkingFee) || 0)}).</span>
          </div>
        </PBody>
      </Panel>
      <PgFees session={session} />
      {/* V651: a postgraduate stage's fee structure in one step — its components, a preview of the total */}
      <PgFeeStructure session={session} stages={pgStages} programmes={programmes} feeItems={feeItems} may={can("CREATE_FEE_STRUCTURE")} />
      <Panel title="Deferment · application fee" right={dfMeta?.fee_updated_at ? `Stated by the Bursary · ${new Date(dfMeta.fee_updated_at).toLocaleDateString("en-GB")}` : "Default ₦10,000 until the Bursary states it"}>
        <PBody>
          <div className="sub2 mb-3">
            Paid before the deferment form opens; not refunded if the application is refused.
          </div>
          <div className="grid grid--2">
            <Field id="df-fee" label="Deferment application fee" hint="Zero waives the fee"><input id="df-fee" className="ctl tnum" inputMode="numeric" value={df} onChange={(e) => setDf(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="10000" disabled={!may} /></Field>
          </div>
          <div className="row mt-2">
            <Btn kind="primary" disabled={!may || busy !== null || !df.trim()} onClick={() => void saveDefermentFee()}>{busy === "df" ? "Saving…" : "State the deferment fee"}</Btn>
            <span className="sub2">A student pays {naira(Number(df) || 0)} before the deferment application form opens.</span>
          </div>
        </PBody>
      </Panel>
      <Panel title="Inter-departmental transfer · processing fee" right={tfStated ? "Set by the Bursary" : "Not set yet — required before any transfer"}>
        <PBody>
          <div className="sub2 mb-3">
            The non-refundable inter-departmental transfer fee. There is no default: until it is set, no transfer can proceed. An open application
            owes the fee as stated now less every verified payment — this portal&rsquo;s and the old portal&rsquo;s; a revision closes the payment
            references drawn at another figure, and a completed transfer keeps the fee it was completed against.
          </div>
          <div className="row row--end">
            <Field id="tf-amt" label="Transfer processing fee" error={tfRefused ? "The fee is at least ₦1: ₦0 is refused" : undefined}><input id="tf-amt" className="ctl tnum" inputMode="numeric" value={tf} onChange={(e) => setTf(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Amount in naira" disabled={!may} aria-invalid={tfRefused || undefined} /></Field>
            <Field id="tf-why" label="Reason" hint="Optional; kept with the revision"><input id="tf-why" className="ctl" maxLength={300} value={tfWhy} onChange={(e) => setTfWhy(e.target.value)} disabled={!may} /></Field>
            <Btn kind="primary" disabled={!may || busy !== null || !(tfAmount >= 1)} onClick={() => void saveTransferFee()}>{busy === "tf" ? "Saving…" : "Set the transfer fee"}</Btn>
            {tfAmount >= 1 ? <span className="sub2">A student who transfers will pay {naira(tfAmount)}, less what they have paid.</span> : null}
          </div>
          {/* V727: every statement of the transfer fee, kept (finance.transfer_fee_revision), newest first */}
          {tfRevisions ? (
            <div className="mt-2" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 10 }}>
              <div className="eyebrow">Transfer fee revisions</div>
              {tfRevisions.length ? (
                <DTable noPrint pageSize={0} cols={["Stated", "Transfer fee|num", "Before|num", "By", "Reason"]} rows={tfRevisions.map((v, i) => [
                  <span key="w" className="sub2 tnum">{whenStated(v.statedAt) ?? "—"}{i === 0 ? " · in force" : ""}</span>,
                  <span key="f" className="tnum"><b>{v.fee !== null && v.fee !== undefined ? naira(v.fee) : "Not stated"}</b></span>,
                  <span key="b" className="tnum sub2">{v.previousFee !== null && v.previousFee !== undefined ? naira(v.previousFee) : "—"}</span>,
                  <span key="o" className="sub2">{v.by ?? "—"}</span>,
                  <span key="r" className="sub2">{v.reason ?? "—"}</span>,
                ])} />
              ) : <div className="sub2">No statement of the transfer fee is recorded yet.</div>}
            </div>
          ) : null}
        </PBody>
      </Panel>
      <Panel title="Student identity card · replacement fee" right={rfStated ? "Set by the Bursary" : "Not set yet — required before any replacement card"}>
        <PBody>
          <div className="sub2 mb-3">
            A student&rsquo;s first identity card is issued on the matriculation number, with no fee. A card after it — lost, damaged or
            otherwise replaced — is printed once the student pays this fee on their portal. There is no default: until it is set, no
            replacement card is printed.
          </div>
          <div className="row row--end">
            <Field id="rf-amt" label="Replacement card fee"><input id="rf-amt" className="ctl tnum" inputMode="numeric" value={rf} onChange={(e) => setRf(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="2000" disabled={!may} /></Field>
            <Btn kind="primary" disabled={!may || busy !== null || !rf.trim() || !(Number(rf) > 0)} onClick={() => void saveReplacementFee()}>{busy === "rf" ? "Saving…" : "Set the replacement fee"}</Btn>
            <span className="sub2">A student replacing their card will pay {naira(Number(rf) || 0)}.</span>
          </div>
        </PBody>
      </Panel>
      <Pil kind="grey">Every act here is the Bursar&rsquo;s, on the record</Pil>
    </>
  );
}
