import { test } from "node:test";
import assert from "node:assert/strict";
import { COLUMNS, RESTORE_COLUMNS, errorReportRows, groundWarnings, readTransferSheet, restoreTemplateRows, rowWords, templateRows, type CheckedRow } from "./transfer-bulk.ts";

test("the template carries each student's current placement in the OLD columns and leaves the NEW ones blank", () => {
  const rows = templateRows([{ matric_no: "MOAU/AD/BUS/25/12939", jamb_reg_no: "12345678AB", student: "DOE, John", faculty_code: "AD", dept_code: "BUS",
    programme_code: "C00101", programme: "B.Sc. Business Administration", current_level: 300, status: "ACTIVE" }], "2026/2027");
  assert.equal(rows[0].length, COLUMNS.length);
  assert.deepEqual(rows[0].slice(0, 11), ["MOAU/AD/BUS/25/12939", "12345678AB", "DOE, John", "AD", "BUS", "C00101", 300, "", "", "", ""]);
  assert.equal(rows[0][11], "2026/2027");
});

test("a filled file is read by its column names under the branding, its empty rows left out", () => {
  const grid = [
    ["Rev. Fr. Moses Orshio Adasu University"], ["Bulk Inter-Departmental Transfer"], [],
    ["S/N", "Student Matriculation Number", "JAMB Number", "Student Name", "Old Faculty Code", "Old Department Code", "Old Programme Code", "Old Level",
     "New Faculty Code", "New Department Code", "New Programme Code", "New Level", "Reason"],
    ["1", "MOAU/AD/BUS/25/12939", "", "DOE, John", "AD", "BUS", "C00101", "300", "SC", "CSC", "C00023", "300", ""],
    ["2", "", "", "", "", "", "", "", "", "", "", "", ""],
  ];
  const read = readTransferSheet(grid);
  assert.equal(read.problem, null);
  assert.equal(read.rows.length, 1);
  assert.deepEqual(read.rows[0], { matric_no: "MOAU/AD/BUS/25/12939", student: "DOE, John", old_faculty: "AD", old_dept: "BUS", old_programme: "C00101",
    old_level: "300", new_faculty: "SC", new_dept: "CSC", new_programme: "C00023", new_level: "300" });
  assert.match(String(readTransferSheet([["Code", "Name"]]).problem), /Use the template/);
});

test("a row is said by its problems, else its review points; the error report keeps every row", () => {
  const r: CheckedRow = { row: 2, status: "INVALID", studentId: "x", matchedBy: "MATRIC", student: "MARY, John", matricNo: "M1",
    current: { faculty: "SC", dept: "PHY", programme: "C00030", level: 300 }, uploadedOld: { faculty: "SC", dept: "BIO", programme: "C00031", level: 300 },
    new: { faculty: "SC", dept: "CSC", programme: "C00023", level: 300 }, transferType: null, session: "2026/2027", reason: null,
    problems: [{ code: "SOURCE_PROGRAMME_MISMATCH", text: "SOURCE PROGRAMME MISMATCH: the file says SC / BIO / C00031" }], warnings: [] };
  assert.match(rowWords(r), /SOURCE PROGRAMME MISMATCH/);
  assert.equal(rowWords({ problems: [], warnings: [{ code: "FACULTY_CHANGE", text: "The student moves to another faculty" }] }), "The student moves to another faculty");
  assert.deepEqual(errorReportRows([r])[0].slice(0, 4), [2, "MARY, John", "M1", "Invalid"]);
});

test("V669: the restoration's template — the bulk transfer's columns and the date approved; the sheet read back with it", () => {
  assert.deepEqual(RESTORE_COLUMNS.slice(0, COLUMNS.length), COLUMNS);
  assert.deepEqual(RESTORE_COLUMNS[RESTORE_COLUMNS.length - 2], ["approved_on", "Approved On"]);
  const rows = restoreTemplateRows([{ matric_no: "MOAU/SC/MCB/24/75807", jamb_reg_no: null, student: "DOE, Jane", faculty_code: "SC", dept_code: "MCB",
    programme_code: "C1", programme: "B.Sc. Microbiology", current_level: 200, status: "ACTIVE" }], "2025/2026");
  assert.equal(rows[0].length, RESTORE_COLUMNS.length);
  assert.equal(rows[0][13], "APPROVED_ON_OLD_PORTAL");
  assert.equal(rows[0][RESTORE_COLUMNS.length - 2], "");
  const read = readTransferSheet([RESTORE_COLUMNS.map(([, l]) => l), ["MOAU/SC/MCB/24/75807", "", "DOE, Jane", "SC", "MCB", "C1", "200", "SC", "BCH", "C2", "300",
    "2025/2026", "1", "APPROVED_ON_OLD_PORTAL", "", "", "TRF/2025/00125", "", "14/03/2025", ""]]);
  assert.equal(read.problem, null);
  assert.equal(read.rows[0].approved_on, "14/03/2025");
  assert.equal(read.rows[0].approval_ref, "TRF/2025/00125");
  assert.equal(read.rows[0].effective_semester, "1");
});

const student = { matric_no: "MOAU/SC/PHY/24/10001", jamb_reg_no: null, student: "DOE, Ada", faculty_code: "SC", dept_code: "PHY", programme_code: "PA",
  programme: "B.Sc. Physics", current_level: 300, status: "ACTIVE" };

test("V789: the template carries Transfer Ground blank right after Transfer Type (18 columns)", () => {
  assert.equal(COLUMNS.length, 18);
  assert.deepEqual(COLUMNS[13], ["transfer_type", "Transfer Type"]);
  assert.deepEqual(COLUMNS[14], ["transfer_ground", "Transfer Ground"]);
  const rows = templateRows([student], "2026/2027");
  assert.equal(rows[0].length, 18);
  assert.equal(rows[0][13], "INTER_DEPARTMENTAL");
  assert.equal(rows[0][14], "");
});

test("V789: the restore template ends Approved On, Level Before Transfer (20 columns, both blank), Old Level still the record's", () => {
  assert.equal(RESTORE_COLUMNS.length, 20);
  assert.deepEqual(RESTORE_COLUMNS.slice(-2).map(([k]) => k), ["approved_on", "level_before_transfer"]);
  const rows = restoreTemplateRows([student], "2026/2027");
  assert.equal(rows[0].length, 20);
  assert.equal(rows[0][6], 300);
  assert.equal(rows[0][13], "APPROVED_ON_OLD_PORTAL");
  assert.equal(rows[0][14], "");
  assert.deepEqual(rows[0].slice(-2), ["", ""]);
});

test("V789: Transfer Ground and Level Before Transfer are read back by label and by key", () => {
  const byLabel = readTransferSheet([RESTORE_COLUMNS.map(([, l]) => l), ["M1", "", "DOE, Ada", "SC", "PHY", "PA", "200", "SC", "BIO", "PB", "200",
    "2024/2025", "2", "APPROVED_ON_OLD_PORTAL", "UNDERPERFORMANCE", "Weak results", "SEN/2025/09", "", "12/03/2025", "300"]]);
  assert.equal(byLabel.problem, null);
  assert.equal(byLabel.rows[0].transfer_ground, "UNDERPERFORMANCE");
  assert.equal(byLabel.rows[0].level_before_transfer, "300");
  assert.equal(byLabel.rows[0].approval_ref, "SEN/2025/09");
  const byKey = readTransferSheet([["matric_no", "new_programme", "transfer_ground", "level_before_transfer"], ["M2", "PB", "UNDERPERFORMANCE", "400"]]);
  assert.deepEqual(byKey.rows[0], { matric_no: "M2", new_programme: "PB", transfer_ground: "UNDERPERFORMANCE", level_before_transfer: "400" });
});

test("V789: groundWarnings — no reference on the row or the batch, an unknown value, a Level Before Transfer not above the New Level", () => {
  const rows: Record<string, string>[] = [
    { matric_no: "M1", transfer_ground: "UNDERPERFORMANCE", new_level: "200" },
    { matric_no: "M2", transfer_ground: "UNDERPERFORMANCE", approval_ref: "SEN/2026/14", new_level: "200" },
    { matric_no: "M3", transfer_ground: "Poor results", new_level: "200" },
    { matric_no: "M4", transfer_ground: "academic underperformance", approval_ref: "SEN/2026/14", new_level: "200", level_before_transfer: "200" },
    { matric_no: "M5", new_level: "200" },
    { matric_no: "M6", transfer_ground: "INTER_DEPARTMENTAL", new_level: "200" },
  ];
  assert.deepEqual(groundWarnings(rows, null), [
    { row: 1, words: "Transfer Ground is UNDERPERFORMANCE but there is no Approval Reference on the row or the batch: the ground will not be recorded" },
    { row: 3, words: "Transfer Ground reads Poor results: leave it blank or write UNDERPERFORMANCE" },
    { row: 4, words: "Level Before Transfer reads 200, not above the New Level 200: no step-down is recorded from it" },
  ]);
  // the batch's Approval Reference stands in for a row's
  assert.deepEqual(groundWarnings([rows[0]], "SEN/2026/14"), []);
  assert.deepEqual(groundWarnings([{ transfer_ground: "UNDERPERFORMANCE", approval_ref: "R1", new_level: "200", level_before_transfer: "300" }], null), []);
});
