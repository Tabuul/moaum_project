"use client";

/**
 * V815: what a press of Preview, Print, Export PDF, Export Excel or Download Consolidated does. A client module of its own (it notifies), used only by
 * the report's client component: no server page imports it (lib/server-client-imports.test.ts).
 *
 * The order is the same for every file or print: (1) the window a print or preview goes into is opened AT THE CLICK, before any request,
 * so the browser lets it open; a blocked window stops the action before anything is asked of the server; (2) the server is told, and
 * answers, that the figures are being taken out (POST /finance/income/audit, bound to the read the report came from); a failure stops
 * the action and nothing is built; (3) only then the paper or the workbook is made from the one answer the screen holds — the browser
 * never works a figure out again — and the export log (the browser's own record) is written. A report whose figures do not reconcile is
 * never printed or exported.
 */
import { notify } from "@/components/proto/Toast";
import { docSerial, downloadBlob } from "@/lib/exportbrand";
import { previewDocument, printDocument } from "@/lib/document/html";
import { getInstitution, institutionLogoUrl } from "@/lib/document/institution-client";
import { logExport } from "@/lib/export-log";
import { incomePrintSpec } from "@/lib/income-report-html";
import { consolidatedSheets, incomeSheets } from "@/lib/income-report-xlsx";
import { parameterLines, reconciles, reconcilesConsolidated, type IncomeConsolidatedData, type IncomeReportData } from "@/lib/income-report";
import { lagosDateTime } from "@/lib/payment-enquiry";
import { loadCrest } from "@/lib/xlsx";
import { xlsx } from "@/lib/xlsx-write";

export const BLOCKED = "Your browser blocked the window. Allow pop-ups for this site and press the button again.";
export const NOT_RECORDED = "This export could not be recorded, so it was not made.";
export const NOT_FOR_ISSUE = "NOT FOR ISSUE: the figures do not reconcile";

export type IncomeAction = "PRINT" | "EXPORT_PDF" | "EXPORT_XLSX";

/** the window a print or preview is written into, opened at the click; null (with the reason said) when the browser blocked it */
export function openWindow(): Window | null {
  const w = window.open("", "_blank");
  if (!w) notify(BLOCKED, "warn");
  return w;
}

/** the server records what is being taken out; true only when it answered that it did */
async function recorded(accessId: string, action: IncomeAction): Promise<boolean> {
  if (!accessId) return false;
  try {
    const res = await fetch("/api/bff/api/v1/finance/income/audit", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessId, action }), cache: "no-store",
    });
    if (!res.ok) return false;
    const j = (await res.json().catch(() => null)) as { logged?: boolean } | null;
    return j?.logged === true;
  } catch {
    return false;
  }
}

const officerOf = (r: Pick<IncomeReportData, "generatedBy">, officer: string | null) => officer ?? r.generatedBy ?? null;

/** the report on paper in the window the click opened: Print and Save as PDF are the same document, told to the server apart */
export async function printIncome(r: IncomeReportData, ctx: { officer: string | null }, mode: "PRINT" | "PDF", w: Window): Promise<void> {
  if (!reconciles(r).ok) { w.close(); notify(NOT_FOR_ISSUE, "bad"); return; }
  if (!(await recorded(r.accessId, mode === "PDF" ? "EXPORT_PDF" : "PRINT"))) { w.close(); notify(NOT_RECORDED, "bad"); return; }
  const serial = docSerial("INC");
  const spec = incomePrintSpec(r, { officer: officerOf(r, ctx.officer), serial });
  logExport({ report: r.title, format: mode === "PDF" ? "PDF" : "PRINT", rows: r.items.length, meta: parameterLines(r), sub: r.scope.label, serial });
  await printDocument("STANDARD_REPORT", spec, w);
}

/** the same paper to look at before it is printed: a view, not a taking-out, so the server is not asked */
export async function previewIncome(r: IncomeReportData, ctx: { officer: string | null }, w: Window): Promise<void> {
  if (!reconciles(r).ok) { w.close(); notify(NOT_FOR_ISSUE, "bad"); return; }
  await previewDocument("STANDARD_REPORT", incomePrintSpec(r, { officer: officerOf(r, ctx.officer), serial: docSerial("INC") }), w);
}

async function workbook(sheets: ReturnType<typeof incomeSheets>): Promise<Blob> {
  const inst = await getInstitution();
  const logo = await loadCrest(institutionLogoUrl(inst)).catch(() => null) ?? await loadCrest().catch(() => null);
  const bytes = xlsx(sheets, { logo: logo ?? undefined });
  return new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

const fileSerial = (serial: string) => serial.replace(/\//g, "-");

/** the report as a workbook; nothing is built unless the server has recorded it */
export async function exportIncomeXlsx(r: IncomeReportData, ctx: { officer: string | null }): Promise<void> {
  if (!reconciles(r).ok) { notify(NOT_FOR_ISSUE, "bad"); return; }
  if (!(await recorded(r.accessId, "EXPORT_XLSX"))) { notify(NOT_RECORDED, "bad"); return; }
  const inst = await getInstitution();
  const serial = docSerial("INC");
  const sheets = incomeSheets(r, { school: inst.name.toUpperCase(), officer: officerOf(r, ctx.officer), serial, generated: lagosDateTime(r.generatedAt) });
  if (!sheets.length) { notify(NOT_FOR_ISSUE, "bad"); return; }
  downloadBlob(await workbook(sheets), `income-per-line-item-${fileSerial(serial)}.xlsx`);
  logExport({ report: r.title, format: "XLSX", rows: r.items.length, meta: parameterLines(r), sub: r.scope.label, serial });
  notify(`${r.items.length.toLocaleString("en-GB")} items exported`);
}

/** the consolidated workbook: the server recorded it when it answered, so there is no second request */
export async function exportConsolidated(c: IncomeConsolidatedData, ctx: { officer: string | null }): Promise<void> {
  if (!reconcilesConsolidated(c).ok) { notify(NOT_FOR_ISSUE, "bad"); return; }
  const inst = await getInstitution();
  const serial = docSerial("INC");
  const sheets = consolidatedSheets(c, { school: inst.name.toUpperCase(), officer: officerOf(c, ctx.officer), serial, generated: lagosDateTime(c.generatedAt) });
  if (!sheets.length) { notify(NOT_FOR_ISSUE, "bad"); return; }
  downloadBlob(await workbook(sheets), `income-per-line-item-consolidated-${fileSerial(serial)}.xlsx`);
  logExport({ report: c.title, format: "XLSX", rows: c.scopes.length, meta: parameterLines({ ...c, comparison: null }), sub: c.scope.label, serial });
  notify(`${c.scopes.length.toLocaleString("en-GB")} sheets exported`);
}
