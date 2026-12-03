import { test } from "node:test";
import assert from "node:assert/strict";
import { PAYMENT_HEADERS, paymentRows, type OutstandingPaymentRow } from "./legacy-reconciliation.ts";

const pay = (patch: Partial<OutstandingPaymentRow>): OutstandingPaymentRow => ({
  payment_id: "p", reference: "R", old_reference: null, student_id: "s1", student: "Made-up Student", matric_no: "X/1", jamb_reg_no: null, admission_no: null,
  faculty_code: null, faculty: null, dept_code: null, department: null, programme_code: null, programme: null, session: "2024/2025", semester: null,
  amount: 75000, paid_at: null, method: null, note: null, status: "CREDITED", due: 150000, paid: 0, owed: 150000, verified_by: null, verified_office: null,
  verified_at: null, verify_note: null, decided_by: null, decided_office: null, decided_at: null, decision_note: null, batch_ref: null, wallet_reference: null,
  credited_amount: 75000, applied_to: "NGN 150,000.00 to 2024/2025 (RCT-2024-00012)", on_wallet: 37920, past_owed: 0, past_status: "FINANCIALLY_CLEARED",
  ...patch,
} as OutstandingPaymentRow);

test("W28: the outstanding fees payments export writes a student's wallet figures once, on the student's first credited payment (a column sum is a sum over students)", () => {
  const rows = paymentRows([
    pay({ payment_id: "a" }),
    pay({ payment_id: "b" }),
    pay({ payment_id: "c", status: "WAITING" }),
    pay({ payment_id: "d", student_id: "s2", status: "WAITING", on_wallet: 9, past_owed: 9 }),
    pay({ payment_id: "e", student_id: "s2", on_wallet: 10000, past_owed: 5000, applied_to: null }),
  ]);
  const tail = (r: (string | number)[]) => r.slice(-3);
  assert.deepEqual(tail(rows[0]), ["₦150,000.00 to 2024/2025 (RCT-2024-00012)", 37920, 0]);
  assert.deepEqual(tail(rows[1]), ["", "", ""]);
  assert.deepEqual(tail(rows[2]), ["", "", ""]);
  assert.deepEqual(tail(rows[3]), ["", "", ""]);
  assert.deepEqual(tail(rows[4]), ["", 10000, 5000]);
  assert.equal(rows.reduce((s, r) => s + Number(r[r.length - 2] || 0), 0), 47920);
  assert.deepEqual(PAYMENT_HEADERS.slice(-3), ["Credited outstanding fees money applied (per student)", "Credited outstanding fees money still on the wallet (per student)", "Owed from earlier sessions (per student)"]);
  assert.equal(PAYMENT_HEADERS.length, rows[0].length);
  // a figure the server did not send stays empty, never 0
  assert.deepEqual(tail(paymentRows([pay({ on_wallet: null, past_owed: null, applied_to: null })])[0]), ["", "", ""]);
});
