"use client";

import { notify, notifyProblem } from "@/components/proto/Toast";
/** t/legacyfees — old students' school-fees history from the old portal (V087). Each row settles a past
 *  session (or semester) by the amount paid, or in full against the fee schedule when the amount is blank.
 *  Columns are matched by keyword, so a template or an old-portal export both read. Bursary only.
 *  V498: the one way in for old payments (Payment History Upload is retired): the old portal's payment number tells one
 *  payment from another, the payments the retired screen recorded twice are listed and withdrawn, and the old payments are
 *  reconciled against the fee setup. V502: a payment the retired screen recorded under its number is taken over when the
 *  export names it (its item, semester and day), and what it recorded that nothing matches is listed. V506: the overpaid,
 *  carried into the next session or refunded, and the ledger posted from here. V561: possible bank double charges checked with the
 *  bank before an excess is decided, and a payment the bank never received withdrawn by two Bursary officers. V607: the Students
 *  Account Officer's file (with its item codes) is sent to the Bursar and loaded only when the Bursar approves it. V609: the Bursary's
 *  file is loaded as an upload (its name and what it states, then each part with its first row), and the Upload history queries
 *  every upload — the Bursary's, the officer's for approval, each start over. V795 (review W4): the sessions a start over deleted
 *  school-fee records of are listed under it, and the Bursar marks each reload complete (the wallet waits on such a session until then). */
import { useRef, useState } from "react";
import { reasonHeader } from "@/lib/reason";
import type { Problem } from "@/lib/api";
import { xlsxWorkbook, buildXlsx } from "@/lib/xlsx";
import { Btn, Note, Panel, PBody, Tiles } from "@/components/proto/ui";
import { ProblemNotice } from "@/components/ProblemNotice";

import { itemCodes, legacyFeeColumns, legacyFeeKind, legacyFeeRows, withItemNames, type ItemCode, type LegacyFeeRow as Row } from "@/lib/legacy-fees";
import { fileTally } from "@/lib/old-fees-history";
import { OldFeesDoubleCharges } from "./OldFeesDoubleCharges";
import { OldFeesBankList } from "./OldFeesBankList";
import { OldFeesDoubles } from "./OldFeesDoubles";
import { OldFeesDuplicateCleanup } from "./OldFeesDuplicateCleanup";
import { OldFeesLedger } from "./OldFeesLedger";
import { OldFeesMislabelled } from "./OldFeesMislabelled";
import { OldFeesNotReceived } from "./OldFeesNotReceived";
import { OldFeesOverpaid } from "./OldFeesOverpaid";
import { OldFeesPaymentHistoryLeft } from "./OldFeesPaymentHistoryLeft";
import { OldFeesReconciliation } from "./OldFeesReconciliation";
import { OldFeesReloadPending } from "./OldFeesReloadPending";
import { OldFeesUploads } from "./OldFeesUploads";
import { OldFeesUploadHistory } from "./OldFeesUploadHistory";
/** the Bursary: what needs the bank's word or moves money, the ledger and the go-live reset */
const BURSARY = ["bursar", "super", "admin"];
/** V591: the import's own acts — the file loaded, item codes, records put right, doubles withdrawn — the Students Account Officer's too */
const DESK = [...BURSARY, "studentaccounts"];

export function LegacyFees({ actingOffice }: { actingOffice: string | null }) {
  const may = DESK.includes(actingOffice ?? "");
  const bursary = BURSARY.includes(actingOffice ?? "");
  // V607: the Students Account Officer's file waits for the Bursar's approval before anything is written
  const held = actingOffice === "studentaccounts";
  const [fileName, setFileName] = useState<string | null>(null);
  const [heldCodes, setHeldCodes] = useState<ItemCode[]>([]);
  const [sent, setSent] = useState<{ ref: string; rows: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [preview, setPreview] = useState<Row[] | null>(null);
  const [result, setResult] = useState<Record<string, number> | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [duplicateSample, setDuplicateSample] = useState<string[]>([]);
  const [resetSession, setResetSession] = useState("");
  const [resetWord, setResetWord] = useState("");
  const [loaded, setLoaded] = useState<{ payments: number; students: number; total: number; sessions: string; session: string } | null>(null);
  const [resetDone, setResetDone] = useState<string | null>(null);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  // V609: the upload the load is kept under (opened once a file, kept when a stopped load resumes)
  const jobRef = useRef<{ rows: Row[]; at: number; totals: Record<string, number>; sample: string[]; load?: { id: string; ref: string }; file: string | null } | null>(null);
  const [loadRef, setLoadRef] = useState<string | null>(null);
  // V498: the old portal's payment-item codes read from the export's payment_type sheet, and how many rows they named
  const [codesRead, setCodesRead] = useState<{ codes: number; named: number; kept: boolean } | null>(null);
  const [codesTick, setCodesTick] = useState(0);
  // a change made on this page — a load, a reset, a withdrawal, records put right: the lists below read again
  const [changed, setChanged] = useState(0);
  const bump = () => setChanged((x) => x + 1);

  function downloadTemplate() {
    const blob = buildXlsx(
      ["Matriculation Number", "Session", "Semester", "Level", "Amount Paid", "Purpose / Payment Item", "Paid On", "Receipt No", "Note"],
      [
        ["MOAUM/CSC/22/0001", "2022/2023", "First", "100", "85000", "SCHOOL FEES", "2022-11-04", "OLD-000123", ""],
        ["MOAUM/CSC/22/0001", "2022/2023", "Second", "", "", "SCHOOL FEES", "2023-03-12", "", "Cleared in full (amount left blank)"],
        ["MOAUM/CSC/22/0001", "2022/2023", "Session", "", "4000", "GST FEES", "2022-11-20", "OLD-000456", ""],
      ],
      "Old fees history",
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Old fees history template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function read(file: File) {
    setBusy(true);
    setProblem(null);
    setResult(null);
    setDuplicateSample([]);
    setResumeAt(null);
    jobRef.current = null;
    setPreview(null);
    setSent(null);
    setFileName(file.name);
    try {
      const sheets = await xlsxWorkbook(await file.arrayBuffer());
      /* V326: the columns are matched by keyword in lib/legacy-fees — the old portal's export (Purpose/Payment Item,
         Payment Date, Channel, Reference) reads as well as the template. V498: the payments are the sheet with a matriculation
         number and a session; the export's payment_type sheet names each payment-item code, so a row carrying 10048 is read as
         SCHOOL FEES (and the codes are kept, for what earlier uploads recorded under a code to be put right) */
      const main = sheets.find((sh) => { const c = legacyFeeColumns(sh.rows[0] ?? []); return c.matric >= 0 && c.session >= 0; }) ?? sheets[0];
      const codes = sheets.flatMap((sh) => itemCodes(sh.rows));
      const { columns: ci, rows: read } = legacyFeeRows(main?.rows ?? []);
      const { rows, named } = withItemNames(read, codes);
      setCodesRead(codes.length ? { codes: codes.length, named, kept: false } : null);
      setHeldCodes(codes);
      if (codes.length && bursary) {
        const r = await fetch("/api/bff/api/v1/finance/legacy-fees/item-codes", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Reason": reasonHeader("The old portal's payment-item codes read from its export") },
          body: JSON.stringify({ rows: codes }),
        }).catch(() => null);
        if (r?.ok) { setCodesRead({ codes: codes.length, named, kept: true }); setCodesTick((t) => t + 1); }
      }
      if (ci.matric < 0 || ci.session < 0) {
        setProblem({ status: 400, title: "That file has no matriculation-number and session columns.", detail: "Download the template, or upload the old-portal export with those columns." }); notifyProblem({ status: 400, title: "That file has no matriculation-number and session columns.", detail: "Download the template, or upload the old-portal export with those columns." });
        return;
      }
      if (!rows.length) { setProblem({ status: 400, title: "No fee rows were found in that file.", detail: "Each row needs a matriculation number and a session (YYYY/YYYY)." }); notifyProblem({ status: 400, title: "No fee rows were found in that file.", detail: "Each row needs a matriculation number and a session (YYYY/YYYY)." }); return; }
      setPreview(rows);
    } catch {
      setProblem({ status: 400, title: "That file could not be read as a spreadsheet.", detail: "Use the downloaded template (.xlsx)." }); notifyProblem({ status: 400, title: "That file could not be read as a spreadsheet.", detail: "Use the downloaded template (.xlsx)." });
    } finally {
      setBusy(false);
    }
  }

  function downloadDuplicates() {
    const csv = ["payment number or reference", ...duplicateSample].join("\n") + "\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "legacy-fees-already-on-record.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function sendBatch(batch: Row[], from: number, total: number, loadId: string) {
    const waits = [2000, 5000, 15000];
    let last: Problem = { status: 0, title: "The batch was not sent" };
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      try {
        // V609: a part of the upload, named by its first row — sent again after a lost answer, it is the same part
        const r = await fetch(`/api/bff/api/v1/finance/legacy-fees/loads/${loadId}/rows`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old students' school-fees history imported: rows ${from + 1}–${from + batch.length} of ${total}`) },
          body: JSON.stringify({ from, rows: batch }),
        });
        const j = await r.json().catch(() => null);
        if (r.ok) return { ok: true as const, counts: (j ?? {}) as Record<string, number> & { duplicate_sample?: string } };
        last = (j ?? { status: r.status, title: r.statusText || "The server refused this batch" }) as Problem;
        if (!(r.status === 408 || r.status === 429 || r.status >= 500)) break;
      } catch {
        last = { status: 0, title: "The connection to the portal dropped", detail: "The request never reached the server (network, timeout or an expired sign-in)." };
      }
      if (attempt < waits.length) {
        setProgress(`Batch refused (${last.status || "no connection"}), retrying ${attempt + 1} of ${waits.length}…`);
        await new Promise((res) => setTimeout(res, waits[attempt]));
      }
    }
    return { ok: false as const, problem: last };
  }

  /* runs, or resumes, the load from the saved position; a batch that cannot be sent stops it with the rows named */
  async function run() {
    const job = jobRef.current;
    if (!job) return;
    setBusy(true);
    setProblem(null);
    setResult(null);
    setResumeAt(null);
    const CHUNK = 500;   // a whole file of tens of thousands of rows in one body is refused ("Failed to read request")
    try {
      // V609: the upload opened once, with the file's name and what it states; the parts are kept under it
      if (!job.load) {
        const t = fileTally(job.rows);
        const r = await fetch("/api/bff/api/v1/finance/legacy-fees/loads", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old students' school-fees history: ${job.file ?? "a file"} loaded (${t.rows} rows)`) },
          body: JSON.stringify({ fileName: job.file, rows: t.rows, students: t.students, sessions: t.sessions, amount: t.amount }),
        }).catch(() => null);
        const j = r ? await r.json().catch(() => null) : null;
        if (!r || !r.ok) {
          const p = (j ?? { status: r?.status ?? 0, title: r?.statusText || "The upload could not be opened" }) as Problem;
          setProblem(p); notifyProblem(p);
          return;
        }
        job.load = { id: String(j.id), ref: String(j.ref) };
        setLoadRef(job.load.ref);
      }
      while (job.at < job.rows.length) {
        const batch = job.rows.slice(job.at, job.at + CHUNK);
        setProgress(`Loading ${Math.min(job.at + batch.length, job.rows.length).toLocaleString()} of ${job.rows.length.toLocaleString()} rows…`);
        const res = await sendBatch(batch, job.at, job.rows.length, job.load.id);
        if (!res.ok) {
          const where = `Rows ${(job.at + 1).toLocaleString()} to ${(job.at + batch.length).toLocaleString()} of ${job.rows.length.toLocaleString()}`;
          const base = res.problem;
          setProblem({ ...base, detail: `${where} could not be imported${base.status ? ` (HTTP ${base.status})` : ""}${base.detail ? `: ${base.detail}` : ""}. ${job.totals.cleared.toLocaleString()} payments were settled so far. Press Resume to carry on from this batch; the import is idempotent, so nothing duplicates.` });
          setResumeAt(job.at);
          return;
        }
        const c = res.counts;
        job.totals.rows += c.rows ?? 0; job.totals.cleared += c.cleared ?? 0;
        job.totals.no_student += c.no_student ?? 0; job.totals.no_due += c.no_due ?? 0; job.totals.duplicates += c.duplicates ?? 0;
        job.totals.corrected += c.corrected ?? 0; job.totals.undated += c.undated ?? 0;
        job.totals.matched += c.matched ?? 0; job.totals.separate += c.separate ?? 0; job.totals.taken_over += c.taken_over ?? 0;
        if (c.duplicate_sample) job.sample.push(...c.duplicate_sample.split(", "));
        job.at += batch.length;
      }
      setResult({ ...job.totals });
      setDuplicateSample(job.sample);
      setPreview(null);
      jobRef.current = null;
    } finally {
      setBusy(false);
      setProgress(null);
      bump();
    }
  }

  async function checkLoaded() {
    setBusy(true); setProblem(null); setResetDone(null); setResetWord("");
    try {
      const q = resetSession.trim() ? `?session=${encodeURIComponent(resetSession.trim())}` : "";
      const r = await fetch(`/api/bff/api/v1/finance/legacy-fees/loaded${q}`);
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem((j ?? { status: r.status, title: r.statusText }) as Problem); return; }
      setLoaded({ ...(j as { payments: number; students: number; total: number; sessions: string }), session: resetSession.trim() });
    } finally { setBusy(false); }
  }

  async function resetAll() {
    if (!loaded) return;
    setBusy(true); setProblem(null);
    // V499: the server deletes a batch at a time (each record's ledger journal reversed, the record kept on file); asked again
    // until none is left
    let deleted = 0, reversed = 0, kept = 0, failed = false;
    try {
      for (;;) {
        const r = await fetch("/api/bff/api/v1/finance/legacy-fees/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old-portal fees history reset${loaded.session ? ` for ${loaded.session}` : ""} to be loaded again`) },
          body: JSON.stringify({ session: loaded.session || null, confirm: resetWord }),
        });
        const j = await r.json().catch(() => null);
        if (!r.ok) { setProblem((j ?? { status: r.status, title: r.statusText }) as Problem); failed = true; break; }
        const d = j as { deleted: number; kept_in_use: number; ledger_reversed: number; remaining: number };
        deleted += Number(d.deleted); reversed += Number(d.ledger_reversed ?? 0); kept = Number(d.kept_in_use);
        setResetDone(`${deleted.toLocaleString()} deleted so far…`);
        if (!Number(d.remaining) || !Number(d.deleted)) break;
      }
      const n = (x: number, one: string, many: string) => `${x.toLocaleString()} ${x === 1 ? one : many}`;
      setResetDone(failed
        ? (deleted ? `${n(deleted, "imported payment", "imported payments")} deleted before the error (${reversed.toLocaleString()} reversed on the ledger). Press the button again to finish.` : null)
        : `${n(deleted, "imported payment", "imported payments")} deleted${loaded.session ? ` for ${loaded.session}` : ""}; ${n(reversed, "ledger posting", "ledger postings")} reversed.`
          + `${kept ? ` ${n(kept, "was", "were")} kept because a deferment fee, a refund or the GST reconciliation uses them.` : ""} Upload the file again from the start.`);
      if (!failed) { setLoaded(null); setResetWord(""); setResult(null); }
    } finally { setBusy(false); bump(); }
  }

  /* V607: the officer's file sent to the Bursar — the upload opened with its item codes, the rows in parts, then sent; nothing is
     written to the records until the Bursar approves it */
  async function sendForApproval() {
    if (!preview) return;
    setBusy(true); setProblem(null); setSent(null);
    const post = async (path: string, body: unknown) => {
      const r = await fetch(`/api/bff/api/v1/finance/legacy-fees/uploads${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader("Old students' school-fees history sent for the Bursar's approval") },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw (j ?? { status: r.status, title: r.statusText || "The server refused the upload" }) as Problem;
      return (j ?? {}) as Record<string, unknown>;
    };
    try {
      const up = await post("", { fileName, note: null, itemCodes: heldCodes });
      const PART = 1000;
      for (let at = 0; at < preview.length; at += PART) {
        setProgress(`Sending ${Math.min(at + PART, preview.length).toLocaleString()} of ${preview.length.toLocaleString()} rows…`);
        await post(`/${String(up.id)}/rows`, { rows: preview.slice(at, at + PART) });
      }
      const done = await post(`/${String(up.id)}/submit`, {});
      setSent({ ref: String(done.ref), rows: Number(done.row_count ?? preview.length) });
      notify(`Upload ${String(done.ref)} sent to the Bursar for approval`);
      setPreview(null);
    } catch (e) {
      setProblem(e as Problem); notifyProblem(e as Problem);
    } finally {
      setBusy(false); setProgress(null); bump();
    }
  }

  function upload() {
    if (!preview) return;
    if (held) { void sendForApproval(); return; }
    jobRef.current = { rows: preview, at: 0, totals: { rows: 0, cleared: 0, no_student: 0, no_due: 0, duplicates: 0, corrected: 0, undated: 0, matched: 0, separate: 0, taken_over: 0 }, sample: [], file: fileName };
    setLoadRef(null);
    void run();
  }

  return (
    <>
      <Note kind="info" title="Clear old students' school-fees history from the old portal">
        Upload what each student already paid, by session and (optionally) semester. A blank <b>amount</b> means <b>cleared in full</b>.
        The <b>Purpose / Payment Item</b> column sets what each payment was for: <b>GST FEES</b> is the GST fee, SCHOOL FEES is
        school fees, any other item does not clear school-fee arrears. The old portal&rsquo;s <b>payment number</b> (payref) tells one
        payment from another: a make-up or a second part-payment in the same semester is recorded beside the first, and a number already
        on record is skipped, never overwritten, so loading the same export again is safe. This is the one way in for old payments.
        Payment History Upload is retired: a payment it recorded under its number is taken over here when the export names it, recorded
        with its item, semester and the day paid.
      </Note>
      {!may ? <Note kind="bad" title="This desk is for the Bursary">Your office may not import fees history.</Note> : null}
      {held ? (
        <Note kind="info" title="Your upload waits for the Bursar's approval">
          The file you load here is sent to the Bursar with its payment-item codes. Nothing of it is written to the records until the
          Bursar approves it; you are told when it is approved or rejected, and you may withdraw it while it waits.
        </Note>
      ) : null}

      <Panel title="Old-portal fees export" right="Matriculation number · session · amount (or blank for cleared)">
        <PBody>
          <div className="row">
            <Btn kind="ghost" onClick={downloadTemplate}>Download template</Btn>
            <label className={`btn btn--primary m-0${!may || busy ? " btn--disabled" : ""}`} style={{ cursor: may && !busy ? "pointer" : "not-allowed", opacity: !may ? 0.6 : 1 }}>
              {busy ? "Reading…" : "Choose the fees file (.xlsx)"}
              <input type="file" accept=".xlsx" style={{ display: "none" }} disabled={!may || busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ""; }} />
            </label>
          </div>
          <div className="sub2 mt-2">Columns read: Matriculation Number (or matno), Session (YYYY/YYYY), Semester (First/Second/1/2, or Session for the whole session; optional), Level (optional; otherwise worked out for that session), Amount (blank = cleared in full), Purpose / Payment Item (SCHOOL FEES, GST FEES, …), Paid On / Payment Date, the old portal&rsquo;s payment number (payref, Reference or Receipt No), Channel (or treatedby) and Note (optional). Matched by name; the old portal&rsquo;s export uploads as-is.</div>
        </PBody>
      </Panel>

      {problem ? <ProblemNotice problem={problem} /> : null}
      {codesRead ? (
        <Note kind="info" title={`${codesRead.codes.toLocaleString()} payment-item codes read from the export`}>
          The export&rsquo;s payment_type sheet names each code (10048 is SCHOOL FEES). {codesRead.named.toLocaleString()} row{codesRead.named === 1 ? "" : "s"} of this
          file carried a code and {codesRead.named === 1 ? "is" : "are"} read as the item it names.{codesRead.kept ? " The codes are kept: what earlier uploads recorded under a code is listed below, to be put right." : held ? " The codes go with your upload and are kept when the Bursar approves it." : ""}
        </Note>
      ) : null}
      {resetDone ? <Note kind="ok" title="Reset done">{resetDone}</Note> : null}
      {sent ? (
        <Note kind="ok" title={`Upload ${sent.ref} sent to the Bursar`}>
          {sent.rows.toLocaleString()} row{sent.rows === 1 ? "" : "s"} wait for the Bursar&rsquo;s approval; nothing is on the records yet. Follow it under
          Uploads for the Bursar&rsquo;s approval below.
        </Note>
      ) : null}
      {resumeAt !== null && preview ? (
        <Note kind="info" title={`Stopped at row ${resumeAt.toLocaleString()} of ${preview.length.toLocaleString()}`}
              action={<Btn kind="primary" disabled={busy} onClick={() => void run()}>Resume from the failed batch</Btn>}>
          If you reload the page, choose the file again; re-uploading is safe.
        </Note>
      ) : null}
      {result ? (
        <>
          <Tiles items={[
            ["Rows read", String(result.rows ?? 0), null, "In the file"],
            ["Settled", String(result.cleared ?? 0), "var(--green-ink)", "Payments recorded"],
            ["No such student", String(result.no_student ?? 0), (result.no_student ?? 0) ? "var(--red-ink)" : null, "Import the students first"],
            ["Nothing to settle", String(result.no_due ?? 0), null, "No amount and no fee schedule"],
            ["Already on record", String((result.duplicates ?? 0) + (result.matched ?? 0)), null, `Skipped, not overwritten${result.matched ? `; ${result.matched} given their payment number` : ""}`],
            ["Added beside another", String(result.separate ?? 0), (result.separate ?? 0) ? "var(--green-ink)" : null, "A make-up or second part-payment in a semester already on record"],
            ["Taken over", String(result.taken_over ?? 0), (result.taken_over ?? 0) ? "var(--green-ink)" : null, "Recorded by Payment History Upload: now with its item, semester and day"],
            ["Corrected", String(result.corrected ?? 0), (result.corrected ?? 0) ? "var(--green-ink)" : null, "Date, semester or purpose fixed on a record already imported"],
            ["No usable date", String(result.undated ?? 0), (result.undated ?? 0) ? "var(--red-ink)" : null, "Loaded, dated today"],
          ]} />
          {(result.duplicates ?? 0) > 0 ? (
            <Note kind="info" title="Rows already on record were skipped">
              {result.duplicates} row{result.duplicates === 1 ? "" : "s"} already recorded (the same payment number, or the same payment again); nothing changed. First: {duplicateSample.slice(0, 20).join(", ")}{duplicateSample.length > 20 ? ", …" : ""}. <button type="button" className="btn btn--ghost" onClick={downloadDuplicates}>Download all {duplicateSample.length.toLocaleString()} as CSV</button>
            </Note>
          ) : null}
          <Note kind="ok" title={loadRef ? `Fees history imported — upload ${loadRef}` : "Fees history imported"}>{loadRef ? `Kept as ${loadRef} in the Upload history below. ` : ""}{result.cleared ?? 0} past-session payment{(result.cleared ?? 0) === 1 ? "" : "s"} recorded.{(result.taken_over ?? 0) > 0 ? ` ${result.taken_over} recorded by Payment History Upload taken over, each once, with its item and semester; its ledger posting is made again under that item.` : ""}{(result.no_student ?? 0) > 0 ? " Rows with an unknown number: migrate those students first, then re-upload." : ""}</Note>
        </>
      ) : null}

      {preview ? (
        <Panel title={held ? "Read from the file — check, then send to the Bursar" : "Read from the file — check, then load"} right={`${preview.length} row${preview.length === 1 ? "" : "s"}`}>
          <PBody>
            <div className="tablewrap" tabIndex={0} style={{ maxHeight: 260, overflowY: "auto", border: "1px solid var(--line)", borderRadius: "var(--r-md)" }}>
              <table className="tbl--data">
                <thead><tr><th>Matric</th><th>Session</th><th>Sem</th><th>Amount</th><th>For</th><th>Paid on</th></tr></thead>
                <tbody>
                  {preview.slice(0, 200).map((r, i) => (
                    <tr key={i}><td className="tnum">{r.matric}</td><td className="tnum">{r.session}</td><td className="tnum">{r.semester || "—"}</td><td className="tnum">{r.amount || "cleared in full"}</td><td className="sub2">{legacyFeeKind(r) === "GST" ? <b>GST fee</b> : r.purpose || r.note || "School fees"}</td><td className="sub2">{r.paidOn || "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="row mt-3">
              <Btn kind="primary" size="md" disabled={busy || !may} onClick={upload}>{busy ? (progress ?? (held ? "Sending…" : "Loading…")) : held ? `Send ${preview.length.toLocaleString()} rows to the Bursar for approval` : `Load ${preview.length.toLocaleString()} rows`}</Btn>
              <Btn kind="ghost" size="md" disabled={busy} onClick={() => setPreview(null)}>Cancel</Btn>
              {busy && progress ? <span className="sub2">{progress}</span> : null}
            </div>
          </PBody>
        </Panel>
      ) : null}

      {/* V607: the Students Account Officer's uploads, held for the Bursar's approval */}
      <OldFeesUploads office={actingOffice} tick={changed} onChanged={bump} />

      {/* V609: every upload — the Bursary's own, the officer's for approval, each start over — queried */}
      <OldFeesUploadHistory tick={changed} />

      <OldFeesReconciliation tick={changed} />

      {/* V591: an excess carried or refunded, a double charge or a payment never received checked with the bank, the ledger posted —
          the Bursary's; the import, the item codes, records put right and doubles withdrawn — the desk's, the Students Account Officer's too */}
      <OldFeesOverpaid may={bursary} tick={changed} onChanged={bump} />

      <OldFeesDoubleCharges may={bursary} tick={changed} onChanged={bump} />

      {/* V684: the bank's list of payments received, set against every possible double charge of its days at once */}
      <OldFeesBankList may={bursary} tick={changed} onChanged={bump} />

      <OldFeesNotReceived may={bursary} tick={changed} onChanged={bump} />

      <OldFeesMislabelled key={`codes-${codesTick}`} may={may} tick={changed} onChanged={bump} />

      <OldFeesDoubles may={may} tick={changed} onChanged={bump} />

      {/* V726: the records repeating another on all six fields, deleted for good on deployment — each run's counts, the groups left whole */}
      <OldFeesDuplicateCleanup tick={changed} />

      <OldFeesPaymentHistoryLeft tick={changed} />

      <OldFeesLedger may={bursary} tick={changed} />

      <Panel title="Start over" right="Delete what this import has loaded, then load it again">
        <PBody>
          <div className="sub2">
            Deletes only payments this screen imported (channel &ldquo;Legacy&rdquo;, reference MOAUM-LEG-…); gateway, bank and Bursary payments are never touched.
            Each deleted payment&rsquo;s ledger posting is reversed and the deleted records are kept on file, so loading the file again posts each payment once.
            Leave the session blank for everything, or give one (2022/2023).
          </div>
          <div className="row mt-3">
            <input className="ctl" style={{ maxWidth: 160 }} placeholder="All sessions" value={resetSession} onChange={(e) => { setResetSession(e.target.value); setLoaded(null); }} disabled={!bursary || busy} />
            <Btn kind="ghost" disabled={!bursary || busy} onClick={() => void checkLoaded()}>Show what is loaded</Btn>
          </div>
          {loaded ? (
            <div className="mt-3">
              <Note kind={loaded.payments ? "bad" : "info"} title={loaded.payments ? `${Number(loaded.payments).toLocaleString()} imported payments for ${Number(loaded.students).toLocaleString()} students` : "Nothing imported to delete"}>
                {loaded.payments ? <>Totalling ₦{Number(loaded.total).toLocaleString()}{loaded.sessions ? ` across ${loaded.sessions}` : ""}. This cannot be undone from the portal.</> : "No old-portal payments are loaded for that selection."}
              </Note>
              {loaded.payments ? (
                <div className="row mt-3">
                  <input className="ctl" style={{ maxWidth: 200 }} placeholder="Type RESET to confirm" value={resetWord} onChange={(e) => setResetWord(e.target.value)} disabled={busy} />
                  <Btn kind="primary" disabled={busy || resetWord !== "RESET"} onClick={() => void resetAll()}>Delete the imported history</Btn>
                </div>
              ) : null}
            </div>
          ) : null}
          {/* V795: the sessions being loaded again; the wallet waits on them until the Bursar (or Super) marks the reload complete */}
          <OldFeesReloadPending may={actingOffice === "bursar" || actingOffice === "super"} tick={changed} onChanged={bump} />
        </PBody>
      </Panel>
    </>
  );
}
