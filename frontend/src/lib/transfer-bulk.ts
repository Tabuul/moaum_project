/** V587: bulk inter-departmental transfer — the template's columns, the department's students written into it, a filled file read
 *  back by its column names (wherever the header row sits under the branding), and the shapes the API answers with. Node-tested. */

/** the template's columns: what the row says, under the names the database reads them by. V789: Transfer Ground (UNDERPERFORMANCE, or
 *  blank) right after Transfer Type: a row that reads UNDERPERFORMANCE has its ground recorded with the row's Approval Reference (else
 *  the batch's), and the carry-overs of the former department are cleared once the level is stepped down */
export const COLUMNS: [string, string][] = [
  ["matric_no", "Student Matriculation Number"], ["jamb_reg_no", "JAMB Number"], ["student", "Student Name"],
  ["old_faculty", "Old Faculty Code"], ["old_dept", "Old Department Code"], ["old_programme", "Old Programme Code"], ["old_level", "Old Level"],
  ["new_faculty", "New Faculty Code"], ["new_dept", "New Department Code"], ["new_programme", "New Programme Code"], ["new_level", "New Level"],
  ["effective_session", "Effective Session"], ["effective_semester", "Effective Semester"], ["transfer_type", "Transfer Type"],
  ["transfer_ground", "Transfer Ground"], ["reason", "Reason"], ["approval_ref", "Approval Reference"], ["remarks", "Remarks"],
];

export interface TemplateStudent { matric_no: string | null; jamb_reg_no: string | null; student: string; faculty_code: string; dept_code: string; programme_code: string; programme: string; current_level: number; status: string }

/** the template's rows: each student's current placement in the OLD columns, the NEW ones left for the Academic Office to fill */
export function templateRows(students: TemplateStudent[], session: string): (string | number)[][] {
  return students.map((s) => [s.matric_no ?? "", s.jamb_reg_no ?? "", s.student, s.faculty_code, s.dept_code, s.programme_code, s.current_level,
    "", "", "", "", session, "", "INTER_DEPARTMENTAL", "", "", "", ""]);
}

/** V669: restoring transfers approved on the old portal: the template's columns and the date approved (the Approval Reference is the
 *  old portal's transfer reference; the Effective Session and Semester, when the transfer took effect). V789: and Level Before Transfer,
 *  the level the approval states the student held before the transfer — the step-down recorded from the approval document. "Old Level"
 *  stays the record's level as it stands now, which the upload's checks require; the checks never read Level Before Transfer */
export const RESTORE_COLUMNS: [string, string][] = [...COLUMNS, ["approved_on", "Approved On"], ["level_before_transfer", "Level Before Transfer"]];

/** the restoration's template rows: the bulk transfer's, the date approved and the level before the transfer left for the office to fill */
export function restoreTemplateRows(students: TemplateStudent[], session: string): (string | number)[][] {
  return templateRows(students, session).map((r) => { const x = [...r]; x[13] = "APPROVED_ON_OLD_PORTAL"; x.push("", ""); return x; });
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const KEYS = new Map(COLUMNS.flatMap(([k, label]) => [[norm(label), k], [norm(k), k]] as [string, string][]));
// the names a column may also carry
KEYS.set(norm("Approved On"), "approved_on"); KEYS.set(norm("Date Approved"), "approved_on"); KEYS.set(norm("Approval Date"), "approved_on");
KEYS.set(norm("Level Before Transfer"), "level_before_transfer"); KEYS.set(norm("level_before_transfer"), "level_before_transfer");
KEYS.set(norm("Matriculation Number"), "matric_no"); KEYS.set(norm("Matric No"), "matric_no"); KEYS.set(norm("JAMB"), "jamb_reg_no"); KEYS.set(norm("Name"), "student");

/** a filled file read back: the header row found (the branding sits above it), each row by its column names, empty rows left out */
export function readTransferSheet(grid: string[][]): { rows: Record<string, string>[]; problem: string | null } {
  const hi = grid.slice(0, 30).findIndex((r) => {
    const keys = r.map((c) => KEYS.get(norm(String(c ?? ""))));
    return keys.includes("matric_no") && keys.includes("new_programme");
  });
  if (hi < 0) return { rows: [], problem: "No header naming “Student Matriculation Number” and “New Programme Code” was found in the first 30 rows. Use the template." };
  const head = grid[hi].map((c) => KEYS.get(norm(String(c ?? ""))) ?? null);
  const rows: Record<string, string>[] = [];
  for (const r of grid.slice(hi + 1)) {
    const row: Record<string, string> = {};
    head.forEach((k, i) => { if (k) { const v = String(r[i] ?? "").trim(); if (v) row[k] = v; } });
    if (row.matric_no || row.jamb_reg_no) rows.push(row);
  }
  return { rows, problem: rows.length ? null : "The file has no row with a matriculation or JAMB number." };
}

export interface Place { faculty: string | null; dept: string | null; programme: string | null; level: number | null; programmeName?: string | null }
export interface Finding { code: string; text: string }
export interface CheckedRow {
  row: number; status: "VALID" | "WARNING" | "INVALID"; studentId: string | null; matchedBy: string | null; student: string | null; matricNo: string | null;
  current: Place | null; uploadedOld: Place; new: Place; transferType: string | null; session: string; reason: string | null; problems: Finding[]; warnings: (Finding | { code: string; text?: string })[];
}
export interface Validation { total: number; valid: number; warnings: number; invalid: number; duplicates: number; rows: CheckedRow[] }

export const STATUS: Record<CheckedRow["status"], [string, "ok" | "warn" | "bad"]> = {
  VALID: ["Valid", "ok"], WARNING: ["Valid — look at", "warn"], INVALID: ["Invalid", "bad"],
};

/** what a row says in one line: its problems, else its review points */
export function rowWords(r: Pick<CheckedRow, "problems" | "warnings">): string {
  if (r.problems.length) return r.problems.map((p) => p.text).join("; ");
  return r.warnings.map((w) => ("text" in w && w.text ? w.text : w.code)).join("; ");
}

/** the error report: every row as it was checked, its status and why */
export function errorReportRows(rows: CheckedRow[]): (string | number)[][] {
  return rows.map((r) => [r.row, r.student ?? "", r.matricNo ?? "", STATUS[r.status][0],
    r.current ? `${r.current.dept ?? ""} / ${r.current.programme ?? ""} / ${r.current.level ?? ""}` : "",
    `${r.uploadedOld.dept ?? ""} / ${r.uploadedOld.programme ?? ""} / ${r.uploadedOld.level ?? ""}`,
    `${r.new.dept ?? ""} / ${r.new.programme ?? ""} / ${r.new.level ?? ""}`, rowWords(r)]);
}

/** V789: what the file's Transfer Ground says before it is sent — a row that will not have its ground recorded, and why: no Approval
 *  Reference on the row or the batch, a value other than UNDERPERFORMANCE, or a Level Before Transfer not above the New Level. The row
 *  is still transferred; the desk lists it. Rows are numbered from 1, as the upload numbers them */
export function groundWarnings(rows: Record<string, string>[], batchApprovalRef: string | null | undefined): { row: number; words: string }[] {
  const out: { row: number; words: string }[] = [];
  const batchRef = (batchApprovalRef ?? "").trim();
  rows.forEach((r, i) => {
    const row = i + 1;
    const raw = (r.transfer_ground ?? "").trim();
    const ground = raw.toUpperCase().replace(/[\s-]+/g, "_");
    if (raw && ground !== "UNDERPERFORMANCE" && ground !== "ACADEMIC_UNDERPERFORMANCE" && ground !== "INTER_DEPARTMENTAL") {
      out.push({ row, words: `Transfer Ground reads ${raw}: leave it blank or write UNDERPERFORMANCE` });
      return;
    }
    if (ground !== "UNDERPERFORMANCE" && ground !== "ACADEMIC_UNDERPERFORMANCE") return;
    if (!(r.approval_ref ?? "").trim() && !batchRef) {
      out.push({ row, words: "Transfer Ground is UNDERPERFORMANCE but there is no Approval Reference on the row or the batch: the ground will not be recorded" });
    }
    const before = (r.level_before_transfer ?? "").trim();
    const after = Number((r.new_level ?? "").trim());
    if (before && !(Number(before) > after)) {
      out.push({ row, words: `Level Before Transfer reads ${before}, not above the New Level ${r.new_level ?? "—"}: no step-down is recorded from it` });
    }
  });
  return out;
}
