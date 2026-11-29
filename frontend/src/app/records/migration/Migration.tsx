"use client";

/** Migrate students, course registration and past results from the old portal (V082). Each upload reads the
 *  spreadsheet's own columns (matriculation number, course code, marks…) and matches on them; nothing is typed. */
import { useRef, useState } from "react";
import { reasonHeader } from "@/lib/reason";
import { notify , notifyProblem } from "@/components/proto/Toast";
import type { Problem } from "@/lib/api";
import { xlsxRowsAsync, buildXlsx } from "@/lib/xlsx";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tabs, Tiles } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { MigratedPanelLive } from "@/app/students/MigratedPanel";
import { semesterName, semesterText } from "@/lib/student-portal";
import {
  applyRow, asTakenKind, batchEnd, columnsStop, fixedEnds, groupScopedRows, resolveColumns, rowHeld, scopedKind, twoSemesterKind,
  type LegacyTab, type RowGroup,
} from "@/lib/legacy-columns";
import {
  MATCH_WORD, lineTone, lineWord, mergeChecks, newTitleCourses, plainDetail, unitDifferences, unitsApplied, versionCounts,
  type CheckAnswer, type LegacyLine, type MergedCheck,
} from "@/lib/legacy-merge";

type Tab = LegacyTab;
const MIGRATE = ["ict", "dbops", "exams", "facultyexams", "hod", "dean", "records", "academic", "registrar", "dregistrar", "super"];
/** past results go onto the record as final with no approval chain (approved on the old portal), so only the Directorate of ICT
 *  uploads them — the University's word of 21 October 2026; the API holds the same rule */
const PAST_RESULTS = ["ict", "dbops", "super"];   // V662: a Database Operator granted over the whole University (the API and the database say)
const PAST_RESULT_TABS: Tab[] = ["results", "pgresults"];

/** how fast an upload is going and how long is left, from the batches so far; kept outside the component
 *  because it reads the clock, which a component may not do while it renders */
function pacer(total: number): (done: number) => string | undefined {
  const started = Date.now();
  return (done) => {
    const secs = (Date.now() - started) / 1000;
    if (done <= 0 || secs < 1) return undefined;
    const perSec = done / secs;
    const left = Math.max(0, total - done) / perSec;
    const mins = Math.ceil(left / 60);
    const leftText = left < 60 ? "under a minute left" : mins < 60 ? `about ${mins} min left` : `about ${Math.floor(mins / 60)} h ${mins % 60} min left`;
    return `${Math.round(perSec).toLocaleString()} a second, ${leftText}`;
  };
}

/** a group of rows (a session and semester, or the whole file), with where each of its batches ends */
type JobGroup = RowGroup;
/** an upload of the course as taken goes up under its confirmed record (its ref, its reason, its ledger of changes) */
type UploadRecord = { id: string; ref: string; closed?: boolean };
type Job = { kind: Tab; path: string; scoped: boolean; groups: JobGroup[]; totalRows: number; gi: number; ci: number; sent: number; totals: Record<string, number>; firstErr: string | null; lines: LegacyLine[];
  fileName: string; upload: UploadRecord | null; setAside: { invalid: number; repeated: number } };
/** V459: a change a register upload would make to a student already on the portal */
type RegisterChange = { matric: string; name: string; field: string; from: string | null; to: string | null };
type Preview = { job: Job; totals: Record<string, number>; changes: RegisterChange[]; failed: Problem | null };
/** where a check that stopped carries on: the group and the row of the failed batch, the rows checked so far, and their answers */
type CheckResume = { gi: number; ci: number; done: number; answers: CheckAnswer[] };
type LegacyPreview = { job: Job; check: MergedCheck; failed: Problem | null; resume: CheckResume | null };
/** a POST's answer: the JSON, or the last refusal after the retries */
type Posted = { ok: true; json: Record<string, unknown> } | { ok: false; failure: { status: number; problem: Problem } };

/** the rows the check lists for the office to read: everything but a plain addition, a posted result or a course already on record */
const QUIET = new Set(["ADDED", "RESULT_POSTED", "ALREADY_ON_RECORD"]);
/** a row the check lists: one that is not a plain load, a results row whose course on the registration is corrected or left as it
 *  is (its status speaks of the result), or a course named by a code whose title is new to it */
const toLookAt = (l: LegacyLine) => !QUIET.has(l.status) || (l.entryStatus != null && !QUIET.has(l.entryStatus)) || l.match === "CODE_ONLY_NEW_TITLE";
/** what becomes of a results row's course on the registration, as a second pill, where it is not a plain load and not what the
 *  row's status already says */
function entryPil(l: LegacyLine) {
  const e = l.entryStatus && l.entryStatus !== l.status && !QUIET.has(l.entryStatus) ? l.entryStatus : null;
  return e ? <Pil kind={lineTone(e)}>{lineWord(e, true)}</Pil> : null;
}
type NewTitle = ReturnType<typeof newTitleCourses>[number];

/** the confirmation before a checked registration or results file goes up: why it is loaded (ten characters or more, on the
 *  upload's record with the officer's name) and, where the file names a course by a code whose title is new to it, each such
 *  course seen and ticked — a wrong code there would record the wrong course. Its own state, so typing in it does not redraw
 *  the check behind it. */
function ConfirmUpload({ job, titles, busy, onCancel, onConfirm }: { job: Job; titles: NewTitle[]; busy: boolean; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const what = job.kind === "results" ? "past results" : "course registration";
  const ready = reason.trim().length >= 10 && (!titles.length || checked);
  return (
    <Modal wide title={`Upload the ${what}`} sub={`${job.fileName} · ${job.totalRows.toLocaleString()} row${job.totalRows === 1 ? "" : "s"} · one upload on the record`} onClose={onCancel}
      foot={<><Btn kind="ghost" onClick={onCancel}>Cancel</Btn><span className="grow" /><Btn kind="primary" disabled={!ready || busy} busy={busy} onClick={() => onConfirm(reason.trim())}>Upload it</Btn></>}>
      <p className="sub2">
        The file goes up as one upload with its own reference: your reason, your name and office, and every change it makes to a student&rsquo;s record with what
        was there before. Its report lists the students whose CGPA moves and the Senate-approved graduates, for the Registry.
      </p>
      {titles.length ? (
        <>
          <Note kind="bad" title={`${titles.length.toLocaleString()} course${titles.length === 1 ? "" : "s"} named by a code whose title is new to it`}>
            The code matched a course, but the file&rsquo;s title differs from every title that course has had. Check that each is the course the students took.
          </Note>
          <DTable noPrint pageSize={10} cols={["Code", "Title in the file", "Current title", "Rows|num"]}
            rows={titles.map((t, i) => [<b key={`c${i}`} className="tnum">{t.code}</b>, t.title, <span key={`t${i}`} className="sub2">{t.currentTitle || "—"}</span>, t.rows.toLocaleString()])} />
          <label className="row row--inline row--tight" style={{ alignItems: "flex-start", gap: 8, margin: "8px 0" }}>
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>I have checked these titles</span>
          </label>
        </>
      ) : null}
      <Field id="mg-why" label="Why this file is loaded" required hint="Ten characters or more; it goes on the upload's record with your name">
        <textarea id="mg-why" className="ctl" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

export function Migration({ actingOffice }: { actingOffice: string | null }) {
  const may = MIGRATE.includes(actingOffice ?? "");
  const mayResults = PAST_RESULTS.includes(actingOffice ?? "");
  const [tab, setTab] = useState<Tab>("biodata");
  const [session, setSession] = useState("");
  const [semester, setSemester] = useState("1");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [result, setResult] = useState<{ tab: Tab; counts: Record<string, number>; firstError?: string | null; lines?: LegacyLine[]; upload?: UploadRecord | null } | null>(null);
  const [progress, setProgress] = useState<{ label: string; sent: number; of: number; note?: string } | null>(null);
  const [resumable, setResumable] = useState<{ sent: number; of: number; where: string; upload: UploadRecord | null } | null>(null);
  const jobRef = useRef<Job | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [lpreview, setLpreview] = useState<LegacyPreview | null>(null);
  const [rejected, setRejected] = useState<{ rows: Record<string, string>[]; kind: Tab } | null>(null);
  const [pResult, setPResult] = useState<{ total: number; stored: number; attached: number; notFound: number; skipped: number; notFoundList: string[]; failures: string[] } | null>(null);
  /** the confirmation before a checked registration or results file goes up: the reason, and the titles new to their code ticked */
  const [confirm, setConfirm] = useState<{ job: Job; titles: NewTitle[] } | null>(null);

  /** bulk passport photos: each file is named by the student's JAMB reg no; matched and stored, or skipped */
  async function uploadPassports(files: File[]) {
    setBusy(true); setProblem(null); setPResult(null); setProgress(null);
    try {
      const fileToBase64 = (file: File) => new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => { const s = String(r.result); const i = s.indexOf(","); resolve(i >= 0 ? s.slice(i + 1) : s); };
        r.onerror = () => reject(r.error);
        r.readAsDataURL(file);
      });
      /* Smaller batches keep each request well under the API's JSON size limit, and an oversized scan is
         held back rather than sent — a single ~15 MB+ image cannot be parsed and used to refuse the batch
         (and, before, halt the whole upload). Anything a batch cannot send is counted and listed, and the
         upload carries on to the end. Re-uploading is idempotent, so fixed files can go up again. */
      const CHUNK = 6;
      const MAX_BYTES = 8 * 1024 * 1024;   // hold back a scan larger than this; resize and re-upload it
      const totals = { total: 0, stored: 0, attached: 0, notFound: 0, skipped: 0 };
      const notFoundList: string[] = [];
      const failures: string[] = [];
      const addFailure = (name: string, why: string) => { if (failures.length < 5000) failures.push(`${name}: ${why}`); };
      let sent = 0, failed = 0;
      setProgress({ label: "Uploading photos", sent: 0, of: files.length });
      const usable: File[] = [];
      for (const f of files) {
        if (f.size > MAX_BYTES) { totals.total++; totals.skipped++; failed++; addFailure(f.name, `larger than ${MAX_BYTES / 1024 / 1024} MB, not sent`); }
        else usable.push(f);
      }
      sent = files.length - usable.length;
      setProgress({ label: "Uploading photos", sent, of: files.length });
      for (let i = 0; i < usable.length; i += CHUNK) {
        const slice = usable.slice(i, i + CHUNK);
        try {
          const items = await Promise.all(slice.map(async (f) => ({ filename: f.name, contentType: f.type || "", contentBase64: await fileToBase64(f) })));
          const r = await fetch("/api/bff/api/v1/results/legacy/passports", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Legacy passport photos imported: ${sent + 1} to ${sent + slice.length} of ${files.length}`) },
            body: JSON.stringify({ items }),
          });
          const j = await r.json().catch(() => null);
          if (!r.ok) {
            /* one refused batch no longer stops the upload — count it, list its files, and carry on */
            totals.total += slice.length; totals.skipped += slice.length; failed += slice.length;
            const why = `batch refused (HTTP ${r.status}${(j as Problem | null)?.title ? `, ${(j as Problem).title}` : ""})`;
            for (const f of slice) addFailure(f.name, why);
          } else {
            const c = (j ?? {}) as Record<string, unknown>;
            totals.total += Number(c.total ?? 0); totals.stored += Number(c.stored ?? 0); totals.attached += Number(c.attached ?? 0);
            totals.notFound += Number(c.notFound ?? 0); totals.skipped += Number(c.skipped ?? 0);
            if (Array.isArray(c.failures)) for (const x of c.failures) if (failures.length < 5000 && typeof x === "string") failures.push(x);
            if (Array.isArray(c.notFoundList)) for (const n of c.notFoundList) if (notFoundList.length < 5000 && typeof n === "string") notFoundList.push(n);
          }
        } catch {
          totals.total += slice.length; totals.skipped += slice.length; failed += slice.length;
          for (const f of slice) addFailure(f.name, "connection dropped before the batch reached the server");
        }
        sent += slice.length;
        setProgress({ label: "Uploading photos", sent, of: files.length });
      }
      setPResult({ ...totals, notFoundList, failures });
      if (failed) {
        setProblem({ status: 400, title: `${failed.toLocaleString()} photo${failed === 1 ? "" : "s"} could not be sent`,
          detail: `The rest were processed — a photo is held back when the scan is larger than 8 MB, or a batch is refused. Reduce those scans and upload just them again (re-uploading is idempotent, so nothing duplicates).${notFoundList.length ? "" : " Download the list below to see which files."}` }); notifyProblem({ status: 400, title: `${failed.toLocaleString()} photo${failed === 1 ? "" : "s"} could not be sent`,
          detail: `The rest were processed — a photo is held back when the scan is larger than 8 MB, or a batch is refused. Reduce those scans and upload just them again (re-uploading is idempotent, so nothing duplicates).${notFoundList.length ? "" : " Download the list below to see which files."}` });
      }
      notify(`${(files.length - failed).toLocaleString()} of ${files.length.toLocaleString()} passport photo${files.length === 1 ? "" : "s"} processed`);
    } catch {
      setProblem({ status: 400, title: "The photos could not be read.", detail: "Select image files (JPEG or PNG) named by the student's JAMB registration number." }); notifyProblem({ status: 400, title: "The photos could not be read.", detail: "Select image files (JPEG or PNG) named by the student's JAMB registration number." });
    } finally {
      setBusy(false); setProgress(null);
    }
  }

  function downloadFailures() {
    if (!pResult?.failures.length) return;
    const blob = buildXlsx(["File", "Why it failed"], pResult.failures.map((f) => { const i = f.indexOf(": "); return i < 0 ? [f, ""] : [f.slice(0, i), f.slice(i + 2)]; }), "Failed photos");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "passports — failed files.xlsx";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function downloadNotFound() {
    if (!pResult?.notFoundList.length) return;
    const blob = buildXlsx(["JAMB Number (no matching student)"], pResult.notFoundList.map((n) => [n]), "Skipped photos");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "passports — no matching student.xlsx";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** a POST retried with a pause (2, 5 and 15 seconds) when the network drops or the server is briefly unavailable (408, 429 or
   *  a 5xx); any other refusal is answered at once */
  async function postRetrying(path: string, reason: string, body: unknown, what: string): Promise<Posted> {
    const waits = [2000, 5000, 15000];
    let last: { status: number; problem: Problem } = { status: 0, problem: { status: 0, title: `The ${what} was not sent` } };
    for (let attempt = 0; attempt <= waits.length; attempt++) {
      try {
        const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reason }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => null);
        if (r.ok) return { ok: true, json: (j ?? {}) as Record<string, unknown> };
        last = { status: r.status, problem: (j ?? { status: r.status, title: r.statusText || `The server refused this ${what}` }) as Problem };
        if (!(r.status === 408 || r.status === 429 || r.status >= 500)) break;
      } catch {
        last = { status: 0, problem: { status: 0, title: "The connection to the portal dropped", detail: "The request never reached the server (network, timeout or an expired sign-in)." } };
      }
      if (attempt < waits.length) {
        const why = last.status || "no connection";
        setProgress((p) => (p ? { ...p, note: `${what} refused (${why}), retrying ${attempt + 1} of ${waits.length}` } : p));
        await new Promise((res) => setTimeout(res, waits[attempt]));
      }
    }
    return { ok: false, failure: last };
  }

  /** one batch, retried with a pause when the network drops or the server is briefly unavailable */
  async function sendBatch(job: Job, g: JobGroup, chunk: Record<string, string>[], from: number) {
    // a course-as-taken batch names its confirmed upload, whose ledger records each change it makes
    const body = job.scoped ? { session: g.session, semester: g.semester, rows: chunk, ...(job.upload ? { uploadId: job.upload.id } : {}) } : { rows: chunk };
    const reason = reasonHeader(`Legacy ${job.kind} imported${job.upload ? ` under ${job.upload.ref}` : ""}${job.scoped ? ` for ${g.session} semester ${g.semester}` : ""}: rows ${from + 1} to ${from + chunk.length} of ${job.totalRows}`);
    const res = await postRetrying(job.path, reason, body, "batch");
    return res.ok ? { ok: true as const, counts: res.json } : { ok: false as const, failure: res.failure };
  }

  /** V459: what a register upload (students, biodata, postgraduate) would change before it changes anyone — read 2,000
   *  rows at a time from the rules the upload itself reads; nothing is written */
  async function previewJob(job: Job): Promise<Preview> {
    const rows = job.groups.flatMap((g) => g.rows);
    const totals: Record<string, number> = {};
    const changes: RegisterChange[] = [];
    for (let i = 0; i < rows.length; i += 2000) {
      setProgress({ label: "Checking what the file would change", sent: i, of: rows.length });
      try {
        const r = await fetch(`${job.path}/preview`, { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Preview of a legacy ${job.kind} upload`) }, body: JSON.stringify({ rows: rows.slice(i, i + 2000) }) });
        const j = (await r.json().catch(() => null)) as (Record<string, unknown> & { changes?: RegisterChange[] }) | null;
        if (!r.ok) return { job, totals, changes, failed: (j ?? { status: r.status, title: r.statusText || "The check was refused" }) as unknown as Problem };
        for (const [k, v] of Object.entries(j ?? {})) if (typeof v === "number") totals[k] = (totals[k] ?? 0) + v;
        changes.push(...(j?.changes ?? []));
      } catch {
        return { job, totals, changes, failed: { status: 0, title: "The connection to the portal dropped", detail: "The file could not be checked." } };
      }
    }
    return { job, totals, changes, failed: null };
  }

  /** V472: what a registration or results upload would do, row by row — the loader runs each batch and undoes it, so
   *  this is what the upload itself will do; nothing is written. Each batch is checked against the record as it stands, so
   *  the batches' answers are put together (lib/legacy-merge): counts added, courses and students united, CGPAs moved by
   *  every batch's difference. A batch is retried as an upload's is; one that still fails stops the check with where it
   *  stopped, and checking again carries on from that batch with the answers so far (from) */
  async function previewLegacyJob(job: Job, from: CheckResume | null = null): Promise<LegacyPreview> {
    const answers: CheckAnswer[] = from ? [...from.answers] : [];
    let done = from?.done ?? 0;
    for (let gi = from?.gi ?? 0; gi < job.groups.length; gi++) {
      const g = job.groups[gi];
      for (let i = from && gi === from.gi ? from.ci : 0; i < g.rows.length; i = batchEnd(g.ends, i)) {
        setProgress({ label: "Checking the file against the record", sent: done, of: job.totalRows });
        const chunk = g.rows.slice(i, batchEnd(g.ends, i));
        const res = await postRetrying(`${job.path}/preview`, reasonHeader(`Check of a legacy ${job.kind} upload for ${g.session} semester ${g.semester}: rows ${done + 1} to ${done + chunk.length} of ${job.totalRows}`),
          { session: g.session, semester: g.semester, rows: chunk }, "check");
        if (!res.ok) {
          const f = res.failure;
          const where = `Rows ${(done + 1).toLocaleString()} to ${(done + chunk.length).toLocaleString()} of ${job.totalRows.toLocaleString()} (${g.session} semester ${g.semester})`;
          return { job, check: mergeChecks(answers), resume: { gi, ci: i, done, answers },
            failed: { ...f.problem, title: f.problem.title || "The check was refused",
              detail: `${where} could not be checked${f.status ? ` (HTTP ${f.status})` : ""}${f.problem.detail ? `: ${f.problem.detail}` : ""}.` } };
        }
        answers.push(res.json as CheckAnswer);
        done += chunk.length;
      }
    }
    return { job, check: mergeChecks(answers), failed: null, resume: null };
  }

  /** a check that stopped, carried on from its failed batch: the rows checked so far keep their answers */
  async function checkAgain(p: LegacyPreview) {
    if (!p.resume) return;
    setBusy(true);
    setProblem(null);
    try {
      setLpreview(await previewLegacyJob(p.job, p.resume));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  /** V472: rows with their status, as a spreadsheet — every row of the check, or the rows an upload did not load; a row of the
   *  course as taken with what the file says of the course and what the record has */
  function downloadLines(lines: LegacyLine[], previewed: boolean, name: string) {
    if (!lines.length) return;
    const asTaken = lines.some((l) => l.uploadedCode !== undefined);
    const blob = asTaken
      ? buildXlsx(["Row in the file", "Matriculation number", "Code in the file", "Title in the file", "Credit units in the file", "Category", "Matched course",
          "Current title", "Current units", "Version", "Match", "Session", "Semester", "Status", "The course on the registration", "Detail", "What to do"],
        lines.map((l) => [l.line ?? "", l.matric, l.uploadedCode ?? "", l.uploadedTitle ?? "", l.uploadedUnits ?? "", l.category ?? "", l.matchedCourse ?? "",
          l.currentTitle ?? "", l.currentUnits ?? "", l.version === "NEW" ? "New" : l.version === "EXISTING" ? "On record" : "", l.match ? (MATCH_WORD[l.match] ?? l.match) : "",
          l.session, semesterText(Number(l.semester)), lineWord(l.status, previewed),
          l.entryStatus && l.entryStatus !== l.status ? lineWord(l.entryStatus, previewed) : "", plainDetail(l.detail), l.action ?? ""]), "Rows")
      : buildXlsx(["Row in the file", "Matriculation number", "Course", "Session", "Semester", "Status", "Detail"],
        lines.map((l) => [l.line ?? "", l.matric, l.course, l.session, semesterText(Number(l.semester)), lineWord(l.status, previewed), plainDetail(l.detail)]), "Rows");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** the changes the preview listed, as a spreadsheet the office can check line by line */
  function downloadChanges() {
    if (!preview?.changes.length) return;
    const blob = buildXlsx(["Matriculation number", "Name", "Changes", "From", "To"], preview.changes.map((c) => [c.matric, c.name, c.field, c.from ?? "", c.to ?? ""]), "Changes");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "what this upload changes.xlsx";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** runs (or resumes) an import from its saved position; a batch that cannot be sent stops the run with the
   *  exact rows and reason shown, and "Resume" picks up from that batch without re-reading the file */
  async function runJob(job: Job) {
    setBusy(true); setProblem(null); setResumable(null);
    const base = job.sent;
    const pace = pacer(job.totalRows - base);
    setProgress({ label: "Importing", sent: job.sent, of: job.totalRows });
    try {
      while (job.gi < job.groups.length) {
        const g = job.groups[job.gi];
        while (job.ci < g.rows.length) {
          const chunk = g.rows.slice(job.ci, batchEnd(g.ends, job.ci));
          const res = await sendBatch(job, g, chunk, job.sent);
          if (!res.ok) {
            const f = res.failure;
            const where = `Rows ${(job.sent + 1).toLocaleString()} to ${(job.sent + chunk.length).toLocaleString()} of ${job.totalRows.toLocaleString()}${job.scoped ? ` (${g.session} semester ${g.semester})` : ""}`;
            const p = { ...f.problem, detail: `${where} could not be imported${f.status ? ` (HTTP ${f.status})` : ""}${f.problem.detail ? `: ${f.problem.detail}` : ""}. ${job.sent.toLocaleString()} rows are already in${job.upload ? ` under upload ${job.upload.ref}` : ""}. Press Resume to carry on from this batch; the import is idempotent, so nothing duplicates.` };
            setProblem(p); notifyProblem(p);
            if (Object.keys(job.totals).length) setResult({ tab: job.kind, counts: job.totals, firstError: job.firstErr, lines: job.lines, upload: job.upload });
            setResumable({ sent: job.sent, of: job.totalRows, where, upload: job.upload });
            return;
          }
          for (const [k, v] of Object.entries(res.counts)) if (typeof v === "number" && k !== "semester") job.totals[k] = (job.totals[k] ?? 0) + v;
          if (Array.isArray(res.counts.lines)) job.lines.push(...(res.counts.lines as LegacyLine[]));
          if (!job.firstErr && typeof res.counts.first_error === "string" && res.counts.first_error) job.firstErr = res.counts.first_error;
          job.ci += chunk.length; job.sent += chunk.length;
          setProgress({ label: "Importing", sent: job.sent, of: job.totalRows, note: pace(job.sent - base) });
        }
        job.gi++; job.ci = 0;
      }
      jobRef.current = null;
      // the confirmed upload is closed complete: its counts are taken from its ledger, and its report is there to read
      if (job.upload) await closeUpload(job.upload, true);
      setResult({ tab: job.kind, counts: job.totals, firstError: job.firstErr, lines: job.lines, upload: job.upload ? { ...job.upload } : null });
      notify(job.upload ? `Upload ${job.upload.ref} complete` : `Legacy ${job.kind} import complete`);
      /* a student upload may satisfy results that were held earlier for a student not on the register
         yet — reconcile them now, so results and biodata can be uploaded in either order (V204) */
      if (job.kind === "biodata" || job.kind === "pgstudents" || job.kind === "students") {
        try {
          const rr = await fetch("/api/bff/api/v1/results/legacy/reconcile-results", { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader("Reconcile held past results after a student upload") }, body: "{}" });
          const rj = (await rr.json().catch(() => null)) as { reconciled?: number } | null;
          if (rr.ok && rj && (rj.reconciled ?? 0) > 0) notify(`${rj.reconciled} held past result${rj.reconciled === 1 ? "" : "s"} now matched to the newly loaded students`);
        } catch { /* reconcile is best-effort; a manual re-upload of the results also reconciles */ }
        try {
          const pr = await fetch("/api/bff/api/v1/results/legacy/reconcile-pg-results", { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader("Reconcile held postgraduate results after a student upload") }, body: "{}" });
          const pj = (await pr.json().catch(() => null)) as { reconciled?: number } | null;
          if (pr.ok && pj && (pj.reconciled ?? 0) > 0) notify(`${pj.reconciled} held postgraduate result${pj.reconciled === 1 ? "" : "s"} now matched to the newly loaded students`);
        } catch { /* reconcile is best-effort */ }
      }
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  /** a confirmed upload closed: complete once every batch is in, or incomplete when the office stops part way (what loaded stands
   *  and is in its ledger); a close that does not go through is said, and the upload's report shows it still running */
  async function closeUpload(u: UploadRecord, complete: boolean): Promise<boolean> {
    if (u.closed) return true;
    try {
      const r = await fetch(`/api/bff/api/v1/results/legacy/uploads/${encodeURIComponent(u.id)}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old portal upload ${u.ref} closed ${complete ? "complete" : "incomplete, stopped part way"}`) },
        body: JSON.stringify({ complete }),
      });
      if (r.ok) { u.closed = true; return true; }
      const j = await r.json().catch(() => null);
      notifyProblem((j ?? { status: r.status, title: "The upload's record was not closed" }) as Problem, "The upload's record was not closed");
    } catch {
      notifyProblem({ status: 0, title: "The upload's record was not closed", detail: "The connection to the portal dropped." });
    }
    return false;
  }

  /** the office stops an upload that stopped part way: what loaded stands, and the upload is closed incomplete */
  async function stopUpload() {
    const job = jobRef.current;
    if (!job?.upload) return;
    const u = job.upload;
    setBusy(true);
    try {
      if (await closeUpload(u, false)) {
        notify(`Upload ${u.ref} closed incomplete — what loaded stands and is in its report`);
        setResumable(null);
        jobRef.current = null;
        setResult({ tab: job.kind, counts: job.totals, firstError: job.firstErr, lines: job.lines, upload: { ...u } });
      }
    } finally { setBusy(false); }
  }

  /** the checked file goes up once the office confirms it: the upload is opened with the reason (its ref, the office, the time),
   *  every batch loads under it, and it is closed when the last batch is in */
  async function startUpload(job: Job, reason: string) {
    setBusy(true);
    setProblem(null);
    const what = job.kind === "results" ? "past results" : "course registration";
    try {
      const r = await fetch("/api/bff/api/v1/results/legacy/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old portal ${what} upload confirmed (${job.fileName}, ${job.totalRows} rows): ${reason}`) },
        body: JSON.stringify({ kind: job.kind === "results" ? "RESULTS" : "REGISTRATION", fileName: job.fileName, rows: job.totalRows, reason }),
      });
      const j = (await r.json().catch(() => null)) as { id?: string; ref?: string } | null;
      if (!r.ok || !j?.id) {
        const p = (j ?? { status: r.status, title: "The upload was not opened" }) as Problem;
        setProblem(p); notifyProblem(p, "The upload was not opened");
        return;
      }
      job.upload = { id: String(j.id), ref: String(j.ref ?? "") };
    } catch {
      const p = { status: 0, title: "The connection to the portal dropped", detail: "The upload was not opened; nothing has been loaded." };
      setProblem(p); notifyProblem(p);
      return;
    } finally {
      setBusy(false);
    }
    setConfirm(null);
    setLpreview(null);
    await runJob(job);
  }

  async function upload(kind: Tab, file: File) {
    // a file chosen while an upload stopped part way leaves that upload behind: it is closed incomplete (what loaded stands)
    const left = jobRef.current?.upload;
    if (left && !left.closed) void closeUpload(left, false);
    setBusy(true);
    setProblem(null);
    setResult(null);
    setProgress(null);
    setRejected(null);
    setResumable(null);
    setPreview(null);
    setLpreview(null);
    setConfirm(null);
    jobRef.current = null;
    const stop = (title: string, detail: string) => { setProblem({ status: 400, title, detail }); notifyProblem({ status: 400, title, detail }); };
    try {
      setProgress({ label: "Reading the file", sent: 0, of: 0 });
      const grid = await xlsxRowsAsync(await file.arrayBuffer(), (n) => setProgress({ label: "Reading the file", sent: n, of: 0 }));
      const header = (grid[0] ?? []).map((c) => String(c ?? "").trim());
      if (!header.some((h) => /matric|reg|mat\.?\s*no/i.test(h))) {
        stop("That file has no matriculation-number column.", "The first row must name the columns; a matriculation (or registration) number is required.");
        return;
      }
      // a registration or results file records the course as taken: its title, credit units and category, never the old portal's Units status code
      const unreadable = columnsStop(kind, header);
      if (unreadable) { stop(unreadable.title, unreadable.detail); return; }
      /* transform every row, yielding to the tab every few thousand so a large file stays responsive */
      const cols = resolveColumns(kind, header);
      const dataRows = grid.slice(1);
      const rows: Record<string, string>[] = [];
      const rej: Record<string, string>[] = [];
      for (let i = 0; i < dataRows.length; i++) {
        const r = dataRows[i];
        if (r.some((c) => String(c ?? "").trim() !== "")) {
          const o = applyRow(cols, r);
          // V472: the row's place in the spreadsheet, so a row the upload sets aside can be found in the file
          if (asTakenKind(kind)) o.line = String(i + 2);
          const held = rowHeld(kind, o);
          if (held === null) rows.push(o);
          else if (held) rej.push({ ...o, reason: held });
        }
        if ((i & 8191) === 8191) { setProgress({ label: "Preparing the rows", sent: i + 1, of: dataRows.length }); await new Promise((res) => setTimeout(res)); }
      }
      const path = kind === "biodata" ? "/api/bff/api/v1/results/legacy/biodata"
        : kind === "pgstudents" ? "/api/bff/api/v1/results/legacy/pg-students"
        : kind === "students" ? "/api/bff/api/v1/results/legacy/students"
        : kind === "jamb" ? "/api/bff/api/v1/results/legacy/jamb-numbers"
        : kind === "pgregistration" ? "/api/bff/api/v1/results/legacy/pg-registration"
        : kind === "pgresults" ? "/api/bff/api/v1/results/legacy/pg-results"
        : kind === "pgresearch" ? "/api/bff/api/v1/results/legacy/pg-research"
        : kind === "registration" ? "/api/bff/api/v1/results/legacy/registration" : "/api/bff/api/v1/results/legacy/results";
      /* a large export goes up in batches — the importers upsert on the matriculation number, so each
         batch is independent and idempotent; the counts are summed as the batches come back */
      const scoped = scopedKind(kind);
      /* the students go up 50 at a time (V294): every row written joins the audit chain inside the batch's one
         transaction, and a transaction's cost per row climbs as it grows — 50 rows load in about a second and a
         half, 200 in a single batch took over six times as long. The batches run one after another: two at once
         would queue on the same audit chain (and could deadlock), so nothing would be gained. */
      const CHUNK = kind === "biodata" || kind === "pgstudents" ? 50 : 400;
      /* registration and results carry the session and semester on each row (the fields above stand only for a
         file without the column), so one file can hold many sessions and semesters — group by them and load each
         group; a row whose cell is blank or malformed is set aside with its reason, and on the undergraduate
         uploads a student's course repeated in the file is set aside before anything is sent */
      let groups: JobGroup[];
      let repeated = 0;
      let invalid = rej.length;
      if (scoped && rows.length) {
        const g = groupScopedRows(kind, rows, cols, { session, semester: twoSemesterKind(kind) && semester === "3" ? "1" : semester }, CHUNK);
        if (g.stop) { setRejected(rej.length ? { rows: rej, kind } : null); stop(g.stop.title, g.stop.detail); return; }
        groups = g.groups;
        repeated = g.repeated;
        invalid += g.invalid.length - g.repeated;
        rej.push(...g.invalid);
        if (asTakenKind(kind)) rej.sort((a, b) => Number(a.line ?? 0) - Number(b.line ?? 0));
      } else {
        groups = rows.length ? [{ session: "", semester: 0, rows, ends: fixedEnds(rows.length, CHUNK) }] : [];
      }
      setRejected(rej.length ? { rows: rej, kind } : null);
      const totalRows = groups.reduce((n, g) => n + g.rows.length, 0);
      if (!totalRows) {
        if (!rej.length) stop("The file had no rows to read.", "Export the list from the old portal and upload it.");
        else if (scoped) stop("No row of the file can go up.", `${rej.length.toLocaleString()} row${rej.length === 1 ? " was" : "s were"} read and set aside — each with its reason. Download them below, put them right, and upload again.`);
        else stop("No row had a valid matriculation number.", `${rej.length.toLocaleString()} rows were read but none has a valid matriculation number. Download them below, fix the numbers, and upload again.`);
        return;
      }
      const job: Job = { kind, path, scoped, groups, totalRows, gi: 0, ci: 0, sent: 0, totals: {}, firstErr: null, lines: [],
        fileName: file.name, upload: null, setAside: { invalid, repeated } };
      jobRef.current = job;
      // V459: a register upload goes up only once the office has seen what it changes to the students already on the portal
      if (kind === "biodata" || kind === "pgstudents" || kind === "students") {
        setPreview(await previewJob(job));
        return;
      }
      // V472: a registration or results upload goes up only once the office has seen what it does against the record
      if (asTakenKind(kind)) {
        setLpreview(await previewLegacyJob(job));
        return;
      }
      await runJob(job);
    } catch {
      stop("That file could not be read as a spreadsheet.", "Upload the .xlsx exported from the old portal.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  /* the download templates — the columns each import reads, with one example row to delete */
  const TEMPLATES: Record<Tab, { name: string; headers: string[]; example: string[] }> = {
    biodata: {
      name: "Student biography",
      headers: ["Matriculation Number", "JAMB Registration Number", "Surname", "Other Names", "Sex", "Date of Birth", "Programme", "Level",
        "Entry Mode", "Entry Session", "Phone", "Email", "Address", "Nationality", "State", "LGA",
        "Guardian Name", "Guardian Address", "Sponsor Name", "Sponsor Address", "Next of Kin Name", "Next of Kin Address",
        "Extracurricular", "Application No", "School Id"],
      example: ["MOAUM/CSC/22/0001", "202441922663AF", "Doe", "John Ada (example — delete this row)", "M", "2003-05-14", "Computer Science", "300",
        "UTME", "2022/2023", "08030000000", "john.doe@example.com", "12 Example Street, Makurdi", "Nigeria", "Benue", "Makurdi",
        "Mr Doe Senior", "12 Example Street, Makurdi", "Mr Doe Senior", "12 Example Street, Makurdi", "Jane Doe", "12 Example Street, Makurdi",
        "Football, Debate", "10000000AA", "S001"],
    },
    students: {
      name: "Students biodata",
      headers: ["Matriculation Number", "Surname", "Other Names", "Programme", "Sex", "Date of Birth", "Entry Mode", "Entry Session", "Level", "School Id"],
      example: ["MOAUM/CSC/22/0001", "Doe", "John Ada (example — delete this row)", "Computer Science", "M", "2003-05-14", "UTME", "2022/2023", "300", "S001"],
    },
    pgstudents: {
      name: "Postgraduate students",
      headers: ["matno", "appno", "Surname", "sex", "dob", "programme", "level", "mode_entry", "school_id",
        "phone", "email", "login_email", "address", "nationality", "state", "lga",
        "guardianname", "guardianaddress", "sponsorname", "sponsoraddress", "nokname", "nokaddress", "extracurricular", "faculty", "department"],
      example: ["MOAU/AM/BSM/MSC/24/0002", "20251005707251", "Barnabas Aondoawase Iorpuu (example — delete this row)", "Male", "2001-06-15", "C14569", "800", "MST", "S002",
        "08030000000", "", "student@example.com", "12 Example Street, Makurdi", "NIGERIA", "Benue", "Ushongo",
        "Guardian Name", "Guardian Address", "Sponsor Name", "Sponsor Address", "Next of Kin", "Next of Kin Address", "Reading", "MS", "BSM"],
    },
    // the course as the student took it: its title, credit units and category on every row
    registration: {
      name: "Course registration",
      headers: ["Matriculation Number", "Course Code", "Course Title", "Credit Units", "Category", "Level", "Session", "Semester"],
      example: ["MOAUM/CSC/22/0001", "CSC 301", "Data Structures (example — delete this row)", "3", "Core", "300", "2024/2025", "First"],
    },
    results: {
      name: "Past results",
      headers: ["Matriculation Number", "Course Code", "Course Title", "Credit Units", "Category", "Level", "Session", "Semester", "CA", "Exam", "Total", "Outcome"],
      example: ["MOAUM/CSC/22/0001", "CSC 301", "Data Structures (example — delete this row)", "3", "Core", "300", "2024/2025", "First", "25", "55", "80", "GRADED"],
    },
    pgregistration: {
      name: "PG course registration",
      headers: ["Matriculation Number", "Course Code", "Course Title", "Units", "Kind", "Mode", "Session", "Semester"],
      example: ["MOAU/AM/BSM/MSC/24/0002", "BSM 801", "Advanced Management Theory", "3", "CORE", "Full-time", "2024/2025", "First"],
    },
    pgresults: {
      name: "PG past results",
      headers: ["Matriculation Number", "Course Code", "Course Title", "Units", "Kind", "Session", "Semester", "CA", "Exam", "Total"],
      example: ["MOAU/AM/BSM/MSC/24/0002", "BSM 801", "Advanced Management Theory", "3", "CORE", "2024/2025", "First", "35", "50", "85"],
    },
    pgresearch: {
      name: "PG research and thesis",
      headers: ["Matriculation Number", "Topic", "Stage", "Supervisor", "Second Supervisor", "Viva Score", "Viva Grade", "Viva Outcome",
        "Proposal Approved", "Seminar Held", "Title Registered", "Viva Held", "Final Submitted", "Cleared", "Award Date"],
      example: ["MOAU/AM/BSM/MSC/24/0002", "Working capital and firm value on the NGX", "AWARDED", "Prof. A. Doe", "Dr B. Roe", "78", "A", "PASS_MINOR",
        "2024-03-01", "2024-06-10", "2024-07-01", "2025-02-14", "2025-03-20", "2025-04-05", "2025-05-30"],
    },
    jamb: {
      name: "JAMB numbers",
      headers: ["Matriculation Number", "JAMB Registration Number"],
      example: ["MOAUM/CSC/22/0001", "202441922663AF"],
    },
    passports: { name: "Passport photos", headers: [], example: [] }, // no spreadsheet — image files, handled separately
    clearance: { name: "Clearance", headers: [], example: [] }, // no spreadsheet — the panel acts on the register
  };

  function downloadTemplate(kind: Tab) {
    const t = TEMPLATES[kind];
    const blob = buildXlsx(t.headers, [t.example], t.name);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${t.name} template.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function downloadRejected() {
    if (!rejected) return;
    const pref = ["line", "matric", "surname", "otherNames", "name", "programme", "course", "title", "creditUnits", "category", "level", "session", "semester", "reason"];
    const present = new Set(rejected.rows.flatMap((r) => Object.keys(r)));
    const keys = [...pref.filter((k) => present.has(k)), ...[...present].filter((k) => !pref.includes(k))];
    const LABEL: Record<string, string> = { line: "Row in the file", matric: "Matriculation Number", otherNames: "Other Names", course: "Course Code", title: "Course Title", creditUnits: "Credit Units" };
    const label = (k: string) => LABEL[k] ?? k.charAt(0).toUpperCase() + k.slice(1);
    const blob = buildXlsx(keys.map(label), rejected.rows.map((r) => keys.map((k) => r[k] ?? "")), "Skipped rows");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = scopedKind(rejected.kind) ? "skipped rows — set aside.xlsx" : "skipped rows — no valid matric.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const needScope = tab === "registration" || tab === "results" || tab === "pgregistration" || tab === "pgresults";
  const pgTwoSemesters = tab === "pgregistration" || tab === "pgresults";
  /* the file now carries Session and Semester per row; the fields below are only a fallback for a file
     that has neither column, so the upload is never gated on them */
  const scopeReady = true;
  /** the course as taken, as the two undergraduate uploads say it */
  const AS_TAKEN_HELP = "The course is recorded as the student took it: the course title, credit units and category on every row, never today's catalogue — a row missing any of them is refused and listed. Category is Core, Elective, GST or Carry-over (the old portal's 2, 3, 1, 0 are read too). Credit units are read only from a Credit Units (or CU) column: the old portal's own Units column is a status code (1 GST, 2 core, 3 elective, 0 carry-over), and a file carrying it without a Credit Units column is stopped.";
  /** what an upload of the course as taken did to what was on record, and what it left */
  const AS_TAKEN_CARDS: [string, string][] = [["units_corrected", "Units corrected"], ["as_taken_corrected", "Code or title corrected"], ["category_corrected", "Category corrected"],
    ["versions_made", "Courses as taken recorded"], ["units_on_portal", "Portal result stands — left"], ["units_by_amendment", "Senate's units — left"], ["as_taken_differs", "On record differently — left"],
    ["removed_on_record", "Taken off — not brought back"], ["removal_pending", "Removal awaits the Registry"], ["on_record_elsewhere", "On record under another code"],
    ["as_taken_missing", "Title, units or category missing"], ["as_taken_invalid", "Title, units or category unreadable"], ["ambiguous", "Code held by more than one course"], ["duplicate_conflict", "Repeated with other values"]];
  const CARDS: Record<Tab, [string, string][]> = {
    biodata: [["rows", "Rows read"], ["created", "New students"], ["updated", "Updated"], ["contacts", "Contacts set"], ["biography", "Biography values"], ["accounts", "Sign-in accounts"], ["no_programme", "Programme not found"], ["bad_number", "Bad matric format"], ["skipped", "Skipped (error)"]],
    pgstudents: [["rows", "Rows read"], ["created", "New students"], ["updated", "Updated"], ["contacts", "Contacts set"], ["biography", "Biography values"], ["accounts", "Sign-in accounts"], ["no_programme", "Programme not found"], ["bad_number", "Bad matric format"], ["skipped", "Skipped (error)"]],
    students: [["rows", "Rows read"], ["created", "New students"], ["updated", "Updated"], ["no_programme", "Programme not found"], ["bad_number", "Bad matric format"], ["skipped", "Skipped (error)"]],
    registration: [["rows", "Rows read"], ["entries", "Courses added"], ["registrations", "New registrations"], ["already", "Already on record"], ...AS_TAKEN_CARDS, ["units_differ", "Units differ — left as they are"], ["dropped_kept", "Dropped on record — left as they are"], ["added_to_open", "Added to an open registration"], ["no_student", "No such student"], ["no_course", "No such course"], ["duplicate", "Repeated in the file"], ["refused", "Refused"]],
    results: [["rows", "Rows read"], ["students", "Students"], ["results", "Results posted"], ["marks_as_total", "Read as the whole mark (of 100)"], ["absent_from_abs", "ABS read as absent (F)"], ["results_same", "Same result already on record"],
      ["results_replaced", "Earlier upload's result replaced"], ["results_on_portal", "Portal result kept"], ["entries", "Courses added"], ["registrations", "Registrations made"],
      ["already", "Course already on record"], ...AS_TAKEN_CARDS, ["held", "Held (student not loaded yet)"], ["no_course", "No such course"], ["no_mark", "No mark, or over 100"], ["duplicate", "Repeated in the file"], ["refused", "Refused"]],
    pgregistration: [["rows", "Rows read"], ["students", "Students"], ["courses", "New courses"], ["registrations", "Registrations made"], ["no_student", "Not a PG student"], ["skipped", "Skipped (error)"]],
    pgresults: [["rows", "Rows read"], ["students", "Students"], ["results", "Results posted"], ["courses", "New courses"], ["held", "Held (student not loaded yet)"], ["no_mark", "No / invalid mark"], ["skipped", "Skipped (error)"]],
    pgresearch: [["rows", "Rows read"], ["matched", "Records set"], ["created", "New records"], ["updated", "Updated"], ["supervisors", "Supervisors set"], ["no_student", "Not a PG student"], ["skipped", "Skipped (error)"]],
    jamb: [["rows", "Rows read"], ["updated", "JAMB numbers set"], ["no_student", "No such student"]],
    passports: [], // photos have their own summary
    clearance: [], // the panel has its own tiles
  };

  return (
    <>
      <Note kind="info" title="Bring the record over from the old portal">
        Upload the students first (<b>full student biography</b>, or <b>students (core only)</b>), then the course registration,
        then the past results. Matched on matriculation number and course code; past results import as final under a legacy minute.
      </Note>
      {!may ? <Note kind="bad" title="This desk is for the ICT Directorate, the Examinations Officer, HODs and Records">Your office may not migrate records.</Note> : null}
      {may && !mayResults ? <Note kind="info" title="Past results are uploaded by the Directorate of ICT or a Database Operator">They go onto the record as final, with no approval, because they were approved on the old portal.</Note> : null}

      <div className="card"><PBody>
        <Tabs look="segmented" value={tab} onChange={(k) => { setTab(k); setResult(null); setProblem(null); setPResult(null); setPreview(null); setLpreview(null); }}
          items={([["biodata", "1 · Student biography (full)"], ["students", "1 · Students (core only)"], ["pgstudents", "1 · Postgraduate students"], ["registration", "2 · Course registration"], ["results", "3 · Past results"], ["pgregistration", "PG · registration"], ["pgresults", "PG · results"], ["pgresearch", "PG · research"], ["jamb", "4 · JAMB numbers"], ["passports", "5 · Passport photos"], ["clearance", "6 · Clearance"]] as [Tab, string][]).filter(([k]) => mayResults || !PAST_RESULT_TABS.includes(k)).map(([k, l]) => ({ id: k, label: l }))} />
      </PBody></div>

      {problem ? <ProblemNotice problem={problem} /> : null}
      {resumable ? (
        <Note kind="info" title={`Stopped at ${resumable.sent.toLocaleString()} of ${resumable.of.toLocaleString()} rows`}
              action={<span className="row row--inline" style={{ gap: 8 }}>
                <Btn kind="primary" disabled={busy} onClick={() => { if (jobRef.current) void runJob(jobRef.current); }}>Resume from the failed batch</Btn>
                {resumable.upload ? <Btn kind="ghost" disabled={busy} onClick={() => void stopUpload()}>Stop here and close the upload</Btn> : null}
              </span>}>
          {resumable.where}. Resume continues from that batch{resumable.upload ? ` under upload ${resumable.upload.ref}` : ""}; if you reload the page, choose the file again.
          {resumable.upload ? " Stopping closes the upload as incomplete: what loaded stands, and its report lists every change." : null}
        </Note>
      ) : null}

      {tab === "clearance" ? (
        <>
          <Note kind="info" title="The last step: the students you brought over arrive cleared">
            Students migrated at 100 to 400 level arrive cleared at every unit; this clears any the upload missed. A unit may still hold them.
          </Note>
          <MigratedPanelLive mayClear={["academic", "registrar", "dregistrar", "ict", "dbops", "super"].includes(actingOffice ?? "")} />
        </>
      ) : null}

      {tab === "passports" ? (
        <Panel title="Passport photos exported from the old portal" right="Matched by JAMB reg no in the file name">
          <PBody>
            <div className="sub2 mb-2">
              Name each file by the student&rsquo;s <b>JAMB registration number</b> (for example <span className="tnum">202412345AB.jpg</span>).
              A photo matching no student is <b>skipped</b> and listed. JPEG or PNG.
            </div>
            <div className="row">
              <label className={`btn btn--primary m-0${!may || busy ? " btn--disabled" : ""}`} style={{ cursor: may && !busy ? "pointer" : "not-allowed", opacity: !may ? 0.6 : 1 }}>
                {busy
                  ? (progress ? `${progress.label} — ${progress.sent.toLocaleString()} of ${progress.of.toLocaleString()}…` : "Uploading…")
                  : "Upload passport photos"}
                <input type="file" accept="image/*" multiple style={{ display: "none" }} disabled={!may || busy}
                       onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) void uploadPassports(fs); e.target.value = ""; }} />
              </label>
              <span className="sub2">You can select many files at once.</span>
            </div>
          </PBody>
        </Panel>
      ) : (
      <Panel title={tab === "biodata" ? "Student biography exported from the old portal" : tab === "pgstudents" ? "Postgraduate students exported from the old portal" : tab === "students" ? "Students exported from the old portal" : tab === "jamb" ? "JAMB registration numbers (matric → JAMB)" : tab === "registration" ? "Course registration of a past semester" : tab === "pgregistration" ? "Postgraduate course registration of a past semester" : tab === "pgresults" ? "Postgraduate past results of a semester" : tab === "pgresearch" ? "Postgraduate research / thesis records" : "Past results of a semester"}
             right={tab === "students" || tab === "biodata" || tab === "pgstudents" ? "The first step" : tab === "jamb" ? "So passport photos match" : tab === "pgresearch" ? "Matched by matriculation number" : `${session || "session"} · ${semesterText(Number(semester))}`}>
        <PBody>
          {needScope ? (
            <div className="grid grid--3">
              <Field id="mg-ses" label="Session (fallback)" hint="Used only for rows with no Session column, e.g. 2024/2025"><input id="mg-ses" className="ctl tnum" value={session} placeholder="2024/2025" onChange={(e) => setSession(e.target.value.trim())} /></Field>
              <Field id="mg-sem" label="Semester (fallback)"><select id="mg-sem" className="ctl" value={pgTwoSemesters && semester === "3" ? "1" : semester} onChange={(e) => setSemester(e.target.value)}><option value="1">First semester</option><option value="2">Second semester</option>{pgTwoSemesters ? null : <option value="3">Third semester</option>}</select></Field>
              <div />
            </div>
          ) : null}
          <div className="sub2 mb-2">
            {tab === "pgstudents" ? "Columns read: matno (the MOAU/… postgraduate matric), appno, name, sex, dob, programme (the old-portal code, e.g. C14569 — created as a POST GRADUATE programme in the shared table from the faculty, department and the award in the matric when it is not there yet), level (kept as 700/800/900), phone, email/login_email, address, nationality, state, LGA, guardian, sponsor, next-of-kin, extracurricular. Entry mode is set to POSTGRADUATE and the school to S002 (→ BMAS curriculum), so each lands on their own postgraduate dashboard. A matric sign-in account is created — the student signs in first with their matric number and is asked to set a password."
              : tab === "biodata" ? "Columns read: matriculation number, JAMB registration number, name, programme, sex, date of birth, level, entry mode/session (a Centre for Continuing Education student is entry mode CCE — or route CCE, or study mode part-time — and is filed CCE and part-time; so is any matriculation number of the Centre's series, BSU/CCE/PT/PHL/22/418, whatever the entry mode says), phone, email, address, nationality, state, LGA, guardian, sponsor, next-of-kin and school id (S001/S003 undergraduate → CCMAS from 2023/2024, S002 postgraduate → BMAS). The matric number is kept exactly as the old portal issued it; a date in any common form and a phone with a lost leading zero are normalised; a matric sign-in account is created (no password is taken from the file — the student sets one through the reset, sent to the phone or email here)."
              : tab === "students" ? "Columns read: matriculation number, name (or surname + other names), programme (code or name), sex, date of birth, entry mode, level, and — for the Centre for Continuing Education's students — route (CCE) or study mode (part-time): such a student comes over as CCE and part-time, and so does any matriculation number of the Centre's series (BSU/CCE/PT/PHL/22/418). The session is read from the matric number when not given."
              : tab === "jamb" ? "Columns read: matriculation number and JAMB registration number. The student is matched by matriculation number and their JAMB number is set on the register. Do this before uploading passport photos named by JAMB number, so a legacy student (who carries no JAMB number yet) can be matched. The application number is NOT the JAMB number — upload the real JAMB registration number."
              : tab === "registration" ? `Columns read: matriculation number, course code, course title, credit units, category, level, session (YYYY/YYYY) and semester (First, Second or Summer; 1, 2 or 3). ${AS_TAKEN_HELP} The session and semester are read per row, so one file can carry many; a blank or malformed cell sets the row aside (the fields above stand only for a file without the column). The file is first checked against the record — each row shown as to be added, corrected, already on record, left as it is, or not loadable and why — and goes up only when you confirm it with a reason. A course on record at other units, under another title or in another category is corrected only by the Directorate of ICT's offices; another office's file adds what is missing and lists the rest. Student name and programme are not needed: the student is matched by matriculation number.`
              : tab === "pgregistration" ? "Columns read: matriculation number, course code, course title, units, kind (CORE/ELECTIVE/DEFICIENCY/RESEARCH), mode (full/part-time), session (YYYY/YYYY) and semester (First/Second or 1/2 — postgraduate study has two semesters). The student must be a postgraduate already on the register (upload the postgraduate students first). A course not yet in the postgraduate catalogue is created for the student's programme from the title/units/kind; an endorsed registration and its entries are created for each session/semester."
              : tab === "pgresults" ? "Columns read: matriculation number, course code, course title, units, kind, session, semester, and the mark. Fill CA and Exam where the old record splits them (they add to the total); otherwise leave those blank and fill Total (0–100). The result is graded on the postgraduate scale (A 70+, B 60–69, C 50–59, F below 50 — no D/E, Policy 16), so it counts on the postgraduate register's CGPA. A row whose student is not on the register yet is HELD and posts automatically once that student is uploaded (in either order)."
              : tab === "pgresearch" ? "Columns read: matriculation number, topic, stage, supervisor(s), viva score/grade/outcome, plagiarism %, and the milestone dates (proposal approved, seminar, title registered, viva held, final submitted, cleared, award). The student must be a postgraduate on the register. The research record is created if absent (its degree kind — Project/Dissertation/Thesis — derived from the programme) and set from the row; the stage is taken as stated, else inferred from the furthest milestone present (an award date ⇒ AWARDED). Supervisors named on the row replace the record's current ones, so a re-upload updates rather than duplicates."
              : `Columns read: matriculation number, course code, course title, credit units, category, level, session, semester, and the mark. ${AS_TAKEN_HELP} The mark is taken as the old portal states it: CA and Exam where the record splits them (CA 0–40, Exam 0–60, added together); otherwise the whole mark out of 100 — a Total column, or an Exam over 60 or on its own (the CA already added in), or a CA over 40 added to the Exam. Only a mark over 100 is refused. The old portal’s ABS (or AB) — in the Outcome, Remark or Grade column, or in place of the mark — posts the candidate absent (F), never “No mark”. A result already on record is never posted twice: the same one is left as it is, a different one an earlier upload posted is replaced (and listed), one entered on the portal is kept. Session and semester are read per row (a blank or malformed cell sets the row aside); outcome is read when present. A row whose student is not on the register yet is HELD, not lost — it posts automatically once that student is uploaded (in either order). A Senate-approved graduate's approved CGPA and class of degree stay as approved; the upload lists them for the Registry.`}
          </div>
          <div className="row">
            <Btn kind="ghost" onClick={() => downloadTemplate(tab)}>Download template</Btn>
            <label className={`btn btn--primary m-0${!may || (needScope && !scopeReady) || busy ? " btn--disabled" : ""}`} style={{ cursor: may && scopeReady && !busy ? "pointer" : "not-allowed", opacity: !may || (needScope && !scopeReady) ? 0.6 : 1 }}>
              {busy
                ? (progress
                    ? (progress.of > 0
                        ? `${progress.label} — ${progress.sent.toLocaleString()} of ${progress.of.toLocaleString()}${progress.note ? ` (${progress.note})` : ""}…`
                        : progress.sent > 0
                          ? `${progress.label} — ${progress.sent.toLocaleString()} rows…`
                          : `${progress.label}…`)
                    : "Importing…")
                : `Upload ${tab === "biodata" ? "biography" : tab === "pgstudents" ? "postgraduate students" : tab === "students" ? "students" : tab === "jamb" ? "JAMB numbers" : tab === "registration" ? "registration" : tab === "pgregistration" ? "PG registration" : tab === "pgresults" ? "PG results" : tab === "pgresearch" ? "PG research" : "results"} file`}
              <input type="file" accept=".xlsx" style={{ display: "none" }} disabled={!may || (needScope && !scopeReady) || busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(tab, f); e.target.value = ""; }} />
            </label>
            {needScope && !scopeReady ? <span className="sub2">Enter the session (YYYY/YYYY) and semester first.</span> : null}
          </div>
          <div className="sub2 mt-2">Download the template, fill it from the old-portal export (delete the example row), and upload it. Column names are matched flexibly.</div>
        </PBody>
      </Panel>
      )}

      {preview ? (() => {
        const t = preview.totals;
        const num = (k: string) => Number(t[k] ?? 0);
        const touched = new Set(preview.changes.filter((c) => c.field !== "entry mode held").map((c) => c.matric)).size;
        const serious = num("levelLowered") + num("programmeChanged") + num("modeChanged");
        const go = () => { const j = preview.job; setPreview(null); void runJob(j); };
        return (
          <Panel title="Before this file goes up" right={`${num("rows").toLocaleString()} rows`}>
            <PBody>
              {preview.failed ? (
                <Note kind="bad" title="The file could not be checked">
                  {preview.failed.title}{preview.failed.detail ? ` — ${preview.failed.detail}` : ""} Nothing has been uploaded.
                </Note>
              ) : (
                <>
                  <Tiles items={[
                    ["New students", num("newStudents").toLocaleString(), null, `not on the portal yet${num("newCce") ? ` · ${num("newCce").toLocaleString()} of them CCE` : ""}`],
                    ["On the portal, unchanged", num("unchanged").toLocaleString(), null, "left as they are"],
                    ["Level changed", num("levelChanged").toLocaleString(), num("levelLowered") ? "var(--red-ink)" : null, `${num("levelLowered").toLocaleString()} lowered, ${num("levelRaised").toLocaleString()} raised`],
                    ["Programme or entry mode changed", (num("programmeChanged") + num("modeChanged")).toLocaleString(), num("programmeChanged") + num("modeChanged") ? "var(--red-ink)" : null, `${num("programmeChanged").toLocaleString()} programme, ${num("modeChanged").toLocaleString()} entry mode`],
                  ]} />
                  {touched ? (
                    <Note kind={serious ? "bad" : "info"} title={`This file changes ${touched.toLocaleString()} student${touched === 1 ? "" : "s"} already on the portal`}>
                      Check the changes before the file goes up. A level changes only where the file states one, and a postgraduate student is never moved below 700; everything else listed here is what the file says.
                    </Note>
                  ) : (
                    <Note kind="ok" title="No student already on the portal is changed">The file adds the new students and leaves every other student as they are.</Note>
                  )}
                  {num("cceHeld") ? (
                    <Note kind="bad" title={`${num("cceHeld").toLocaleString()} student${num("cceHeld") === 1 ? "" : "s"} the file says ${num("cceHeld") === 1 ? "is" : "are"} CCE will stay as ${num("cceHeld") === 1 ? "they are" : "they are"} on the portal`}>
                      The file names the Centre for Continuing Education, but {num("cceHeld") === 1 ? "this student is" : "these students are"} on the portal as full-time students and the upload does not move {num("cceHeld") === 1 ? "them" : "them"} onto the CCE route — the reason for each is in the list below (field “entry mode held”). Only the Academic Office or the Registry moves a student onto the CCE route, and never one who has a registration, a result, a payment or a hostel place. A student who is not on the portal yet is filed CCE by any office.
                    </Note>
                  ) : null}
                  {num("badNumber") + num("noProgramme") ? (
                    <Note kind="info" title="Some rows will not load">
                      {[num("badNumber") ? `${num("badNumber").toLocaleString()} row${num("badNumber") === 1 ? " has" : "s have"} no valid matriculation number` : null,
                        num("noProgramme") ? `${num("noProgramme").toLocaleString()} row${num("noProgramme") === 1 ? " names" : "s name"} no programme on record` : null]
                        .filter(Boolean).join(", and ")}; {num("badNumber") + num("noProgramme") === 1 ? "it is" : "they are"} set aside.
                    </Note>
                  ) : null}
                  {num("newProgrammes") ? <Note kind="info" title={`${num("newProgrammes")} postgraduate programme${num("newProgrammes") === 1 ? "" : "s"} will be created`}>Old-portal programme codes not on record are created as postgraduate programmes, as before.</Note> : null}
                </>
              )}
            </PBody>
            {!preview.failed && preview.changes.length ? (
              <DTable pageSize={25} cols={["Matriculation number", "Name", "Changes", "From", "To"]}
                texts={preview.changes.map((c) => `${c.matric} ${c.name} ${c.field}`)}
                rows={preview.changes.map((c, i) => [<span key={`m${i}`} className="tnum">{c.matric}</span>, <span key={`n${i}`}>{c.name}</span>,
                  <Pil key={`f${i}`} kind={c.field === "level" && Number(c.to) < Number(c.from) ? "bad" : c.field === "level" ? "info" : "warn"}>{c.field}</Pil>,
                  <span key={`a${i}`} className="tnum">{c.from ?? "—"}</span>, <b key={`b${i}`} className="tnum">{c.to ?? "—"}</b>])} />
            ) : null}
            <PBody>
              <div className="row">
                {preview.failed
                  ? <Btn kind="ghost" onClick={go}>Upload without the check</Btn>
                  : <Btn kind="primary" onClick={go}>{touched ? "Upload it, with these changes" : "Upload it"}</Btn>}
                {preview.changes.length ? <Btn kind="ghost" onClick={downloadChanges}>Download the changes</Btn> : null}
                <Btn kind="ghost" onClick={() => { setPreview(null); jobRef.current = null; }}>Cancel</Btn>
              </div>
            </PBody>
          </Panel>
        );
      })() : null}

      {lpreview && lpreview.job.kind === tab ? (() => {
        const c = lpreview.check;
        const num = (k: string) => Number(c.totals[k] ?? 0);
        const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : more}`;
        const isResults = lpreview.job.kind === "results";
        const aside = lpreview.job.setAside;
        const unreadable = num("as_taken_missing") + num("as_taken_invalid") + num("ambiguous") + aside.invalid;
        const notLoaded = num("no_student") + num("no_course") + num("refused") + (isResults ? num("no_mark") : 0);
        const repeats = num("duplicate") + num("duplicate_conflict") + aside.repeated;
        const kept = num("units_on_portal") + num("units_by_amendment") + num("as_taken_differs") + num("units_differ") + num("dropped_kept");
        const discrepancies = num("removed_on_record") + num("removal_pending") + num("on_record_elsewhere") + num("added_to_open");
        const differ = unitDifferences(c.courses);
        const titles = newTitleCourses(c.lines);
        const applied = unitsApplied(c.courses, c.lines);
        const versions = versionCounts(c.courses);
        const graduates = new Set(c.graduates);
        const issues = c.lines.filter(toLookAt);
        const two = (n: number | null) => (n == null ? "—" : n.toFixed(2));
        const amber = (n: number) => (n ? "var(--amber-ink)" : null);
        const red = (n: number) => (n ? "var(--red-ink)" : null);
        const go = () => setConfirm({ job: lpreview.job, titles });
        const checked = lpreview.resume?.done ?? lpreview.job.totalRows;
        return (
          <Panel title="Before this file goes up" right={lpreview.failed
            ? `${checked.toLocaleString()} of ${lpreview.job.totalRows.toLocaleString()} rows checked`
            : `${num("rows").toLocaleString()} rows checked against the record`}>
            <PBody>
              {lpreview.failed ? (
                <Note kind="bad" title="The check stopped before the end of the file">
                  {lpreview.failed.title}{lpreview.failed.detail ? ` — ${lpreview.failed.detail}` : ""} Nothing has been uploaded.
                  {lpreview.resume ? ` ${checked.toLocaleString()} row${checked === 1 ? " is" : "s are"} checked; checking again carries on from the failed batch and keeps ${checked === 1 ? "that answer" : "those answers"}. The file goes up only once every row is checked.` : null}
                </Note>
              ) : (
                <>
                  <Tiles cls="grid--5" items={[
                    ["Rows read", num("rows").toLocaleString(), null, aside.invalid + aside.repeated ? `${many(aside.invalid + aside.repeated, "row")} set aside before the check` : "every row of the file was checked"],
                    isResults
                      ? ["New results", (num("results") - num("results_replaced")).toLocaleString(), num("results") - num("results_replaced") ? "var(--green-ink)" : null,
                          `${many(num("entries"), "course")} to be registered with them${num("marks_as_total") ? `; ${num("marks_as_total").toLocaleString()} read as the whole mark, of 100` : ""}${num("absent_from_abs") ? `; ${num("absent_from_abs").toLocaleString()} ABS read as absent (F)` : ""}`]
                      : ["Courses to add", num("entries").toLocaleString(), num("entries") ? "var(--green-ink)" : null, `${many(c.registrationsNew.length || num("registrations"), "new registration")} for a semester`],
                    isResults
                      ? ["Existing updated", (num("results_replaced") + num("reapproved")).toLocaleString(), amber(num("results_replaced") + num("reapproved")),
                          `${num("results_replaced").toLocaleString()} earlier upload's result replaced; ${num("reapproved").toLocaleString()} dropped course approved again by its result; ${num("results_same").toLocaleString()} the same — not posted again; ${num("results_on_portal").toLocaleString()} entered on the portal — kept`]
                      : ["Already on record", num("already").toLocaleString(), null, "as the file has it — nothing changes"],
                    ["Units corrected", num("units_corrected").toLocaleString(), amber(num("units_corrected")), "on record at other units — put right to the file's"],
                    ["Titles or codes corrected", num("as_taken_corrected").toLocaleString(), amber(num("as_taken_corrected")), `${num("as_taken_linked").toLocaleString()} more recorded as taken, nothing else changing`],
                    ["Categories corrected", num("category_corrected").toLocaleString(), amber(num("category_corrected")), "Core, Elective, GST or Carry-over put right"],
                    ["Courses as taken", `${versions.made.toLocaleString()} / ${versions.existed.toLocaleString()}`, null, "to be recorded new / already on record"],
                    ["Units differ from the catalogue", differ.length.toLocaleString(), amber(differ.length), `${many(differ.length, "course")} whose credit units in the file differ from today's${titles.length ? `; ${many(titles.length, "course")} with a title new to the code` : ""}`],
                    ["Students whose CGPA changes", c.gpa.length.toLocaleString(), null, "each listed below, before and after"],
                    ["Senate-approved graduates", c.graduates.length.toLocaleString(), amber(c.graduates.length), "their approved CGPA stays — listed for the Registry"],
                    ["Invalid, missing or ambiguous", unreadable.toLocaleString(), red(unreadable),
                      `${num("as_taken_missing").toLocaleString()} without title, units or category; ${num("as_taken_invalid").toLocaleString()} unreadable; ${num("ambiguous").toLocaleString()} code held by more than one course; ${aside.invalid.toLocaleString()} set aside before the check`],
                    ["Repeated in the file", repeats.toLocaleString(), red(repeats), `${aside.repeated.toLocaleString()} set aside before the check; ${num("duplicate").toLocaleString()} the same row again; ${num("duplicate_conflict").toLocaleString()} with other values`],
                    ["Will not load", notLoaded.toLocaleString(), red(notLoaded), `${num("no_student").toLocaleString()} no student, ${num("no_course").toLocaleString()} no course${isResults ? `, ${num("no_mark").toLocaleString()} no mark or one over 100` : ""}, ${num("refused").toLocaleString()} refused`],
                    ["Registration discrepancies", discrepancies.toLocaleString(), amber(discrepancies),
                      `${num("removed_on_record").toLocaleString()} taken off — not brought back; ${num("removal_pending").toLocaleString()} held for the Registry; ${num("on_record_elsewhere").toLocaleString()} on record under another code; ${num("added_to_open").toLocaleString()} added to an open registration`],
                    ["Left as on record", kept.toLocaleString(), amber(kept),
                      `${num("units_on_portal").toLocaleString()} a portal result stands; ${num("units_by_amendment").toLocaleString()} the Senate's units; ${(num("as_taken_differs") + num("units_differ")).toLocaleString()} on record differently; ${num("dropped_kept").toLocaleString()} dropped`],
                    ...(isResults ? [["Held", num("held").toLocaleString(), null, "student not loaded yet — posts once they are"] as [string, string, null, string]] : []),
                  ]} />
                  {isResults && num("held_posted_first") ? (
                    <Note kind="info" title={`${num("held_posted_first").toLocaleString()} held result${num("held_posted_first") === 1 ? " posts" : "s post"} first`}>
                      {num("held_posted_first") === 1 ? "A result was" : "Results were"} uploaded for these students before they were on the register and {num("held_posted_first") === 1 ? "is" : "are"} still held. Confirming this file posts {num("held_posted_first") === 1 ? "it" : "them"} first, each under the upload that held it; this file then replaces {num("held_posted_first") === 1 ? "it or finds it" : "them or finds them"} the same. The figures here and the CGPA list count both.
                    </Note>
                  ) : null}
                  {num("added_to_open") ? (
                    <Note kind="info" title={`${num("added_to_open").toLocaleString()} course${num("added_to_open") === 1 ? " goes" : "s go"} onto a registration the student made on the portal`}>
                      Those semesters already have a registration on the portal that is not approved yet; the file&rsquo;s courses are added to it, approved. Check them in the list below.
                    </Note>
                  ) : null}
                  {titles.length ? (
                    <Note kind="bad" title={`${many(titles.length, "course")} named by a code whose title is new to it`}>
                      The code matched a course, but the file&rsquo;s title differs from every title that course has had: {titles.slice(0, 5).map((x) => `${x.code} “${x.title}” (today “${x.currentTitle}”)`).join("; ")}{titles.length > 5 ? `; and ${(titles.length - 5).toLocaleString()} more` : ""}. You confirm each before the file goes up.
                    </Note>
                  ) : null}
                  {c.graduates.length ? (
                    <Note kind="info" title={`${many(c.graduates.length, "Senate-approved graduate")} in this file`}>
                      Their courses are recorded as the file has them, but the CGPA and class of degree the Senate approved stay as approved; the upload lists them for the Registry: {c.graduates.slice(0, 20).join(", ")}{c.graduates.length > 20 ? ` and ${(c.graduates.length - 20).toLocaleString()} more` : ""}.
                    </Note>
                  ) : null}
                  <Note kind="ok" title="What the file corrects, and what it leaves">
                    Each course is recorded as the student took it — the file&rsquo;s title, credit units and category. A course on record otherwise is corrected only by the Directorate of ICT&rsquo;s offices, and never over a result entered on the portal, units the Senate set or a course taken off the registration; those rows are left as they are and listed. A dropped course stays dropped{isResults ? " (unless a result for it is posted, which approves it)" : ""}.
                  </Note>
                </>
              )}
            </PBody>
            {!lpreview.failed && issues.length ? (
              <>
                <PBody><div className="eyebrow">Rows to look at</div></PBody>
                <DTable pageSize={25} cols={["Row|num", "Matriculation number", "Course", "Session|mid", "Semester|mid", "Status", "Detail"]}
                  texts={issues.map((l) => `${l.matric} ${l.course} ${l.uploadedCode ?? ""} ${l.uploadedTitle ?? ""} ${lineWord(l.status, true)} ${plainDetail(l.detail)}`)}
                  rows={issues.map((l, i) => [<span key={`r${i}`} className="tnum sub2">{l.line ?? "—"}</span>, <span key={`m${i}`} className="tnum">{l.matric}</span>,
                    <span key={`c${i}`}><span className="tnum">{l.uploadedCode || l.course}</span>{l.uploadedTitle ? <span className="sub2" style={{ display: "block" }}>{l.uploadedTitle}{l.uploadedUnits ? ` · ${l.uploadedUnits} units` : ""}{l.category ? ` · ${l.category}` : ""}</span> : null}</span>,
                    <span key={`s${i}`} className="tnum">{l.session}</span>, <span key={`e${i}`}>{semesterText(Number(l.semester))}</span>,
                    <span key={`p${i}`} style={{ display: "grid", gap: 4 }}><Pil kind={lineTone(l.status)}>{lineWord(l.status, true)}</Pil>
                      {entryPil(l)}
                      {l.match === "CODE_ONLY_NEW_TITLE" ? <Pil kind="bad">{MATCH_WORD.CODE_ONLY_NEW_TITLE}</Pil> : null}</span>,
                    <span key={`d${i}`} className="sub2">{plainDetail(l.detail)}{l.action ? <b style={{ display: "block" }}>{l.action}</b> : null}</span>])} />
              </>
            ) : null}
            {!lpreview.failed && c.courses.length ? (
              <>
                <PBody><div className="eyebrow">The courses as the file has them</div></PBody>
                <DTable pageSize={25} cols={["Code as taken", "Title in the file", "Current title", "Units in the file|num", "Current units|num", "Units applied|num", "Session|mid", "Semester|mid", "Students|num", "Version", "Match"]}
                  texts={c.courses.map((x) => `${x.codeAsTaken} ${x.courseCode} ${x.title} ${x.currentTitle ?? ""} ${x.session}`)}
                  rows={c.courses.map((x, i) => [
                    <span key={`k${i}`}><b className="tnum">{x.codeAsTaken}</b>{x.courseCode !== x.codeAsTaken ? <span className="sub2" style={{ display: "block" }}>{`the course ${x.courseCode}`}</span> : null}</span>,
                    x.title, <span key={`t${i}`} className="sub2">{x.currentTitle ?? "—"}</span>,
                    <b key={`u${i}`} className="tnum" style={x.currentUnits != null && Number(x.currentUnits) !== Number(x.units) ? { color: "var(--amber-ink)" } : undefined}>{x.units}</b>,
                    <span key={`v${i}`} className="tnum">{x.currentUnits ?? "—"}</span>,
                    <span key={`a${i}`} className="tnum">{applied[i].applied ? x.units : "—"}{applied[i].kept ? <span className="sub2" style={{ display: "block" }}>{`${applied[i].kept.toLocaleString()} kept as on record`}</span> : null}</span>,
                    <span key={`s${i}`} className="tnum">{x.session}</span>, semesterName(Number(x.semester)), x.matrics.length.toLocaleString(),
                    <Pil key={`n${i}`} kind={x.made ? "info" : "grey"}>{x.made ? "New" : x.existed ? "On record" : "—"}</Pil>,
                    x.match ? <Pil key={`h${i}`} kind={x.match === "CODE_ONLY_NEW_TITLE" ? "bad" : x.match === "CODE_AND_TITLE" ? "ok" : "warn"}>{MATCH_WORD[x.match] ?? x.match}</Pil> : "—",
                  ])} />
              </>
            ) : null}
            {!lpreview.failed && c.gpa.length ? (
              <>
                <PBody><div className="eyebrow">Students whose GPA or CGPA changes</div></PBody>
                <DTable pageSize={25} cols={["Matriculation number", "Name", "CGPA|mid", "Units counted|mid", "Semesters whose GPA changes"]}
                  texts={c.gpa.map((g) => `${g.matric} ${g.name}`)}
                  rows={c.gpa.map((g, i) => [
                    <span key={`m${i}`} className="tnum">{g.matric}</span>,
                    <span key={`n${i}`}>{g.name}{graduates.has(g.matric) ? <span style={{ display: "block" }}><Pil kind="warn">Senate-approved graduate — the approved CGPA stays</Pil></span> : null}</span>,
                    <span key={`c${i}`} className="tnum">{two(g.cgpaBefore)} → <b>{two(g.cgpaAfter)}</b></span>,
                    <span key={`u${i}`} className="tnum">{g.tcrBefore} → {g.tcrAfter}</span>,
                    <span key={`s${i}`} className="sub2">{g.semesters.map((x) => `${x.session} ${semesterName(x.semester)}: ${two(x.before)} → ${two(x.after)}`).join("; ") || "—"}</span>,
                  ])} />
              </>
            ) : null}
            <PBody>
              <div className="row">
                {/* the file goes up only after a complete check: a check that stopped carries on from where it failed */}
                {lpreview.failed
                  ? (lpreview.resume ? <Btn kind="primary" disabled={busy} busy={busy} onClick={() => void checkAgain(lpreview)}>Check again from the failed batch</Btn> : null)
                  : <Btn kind="primary" onClick={go}>{notLoaded + unreadable + repeats ? "Upload it — the rows that will not load are set aside" : "Upload it"}</Btn>}
                {!lpreview.failed && c.lines.length ? <Btn kind="ghost" onClick={() => downloadLines(c.lines, true, `${isResults ? "past results" : "course registration"} — check of every row.xlsx`)}>Download every row&rsquo;s status</Btn> : null}
                <Btn kind="ghost" disabled={busy} onClick={() => { setLpreview(null); jobRef.current = null; }}>Cancel</Btn>
              </div>
            </PBody>
          </Panel>
        );
      })() : null}

      {confirm ? (
        <ConfirmUpload job={confirm.job} titles={confirm.titles} busy={busy} onCancel={() => setConfirm(null)} onConfirm={(reason) => void startUpload(confirm.job, reason)} />
      ) : null}

      {tab === "passports" && pResult ? (
        <>
          <Tiles items={[
            ["Photos uploaded", String(pResult.total), null, "in this upload"],
            ["Matched and saved", String(pResult.stored + pResult.attached), (pResult.stored + pResult.attached) > 0 ? "var(--green-ink)" : null, "a student carries the number; the photo is on record"],
            ["Skipped: no student with that number", String(pResult.notFound), pResult.notFound > 0 ? "var(--red-ink)" : null, "nothing saved; download the list"],
            ["Skipped: not an image or too large", String(pResult.skipped), pResult.skipped > 0 ? "var(--red-ink)" : null, "nothing saved; see the failed files"],
          ]} />
          <Note kind={pResult.notFound || pResult.skipped ? "info" : "ok"} title="Photos processed"
                action={pResult.notFoundList.length ? <Btn kind="ghost" onClick={downloadNotFound}>Download the skipped numbers</Btn> : undefined}>
            {pResult.stored + pResult.attached} photo{pResult.stored + pResult.attached === 1 ? "" : "s"} matched a student and were saved.
            {pResult.notFound > 0 ? <> {pResult.notFound} file{pResult.notFound === 1 ? "" : "s"} matched no student on the portal and were skipped — download the list to see which numbers.</> : null}
            {pResult.skipped > 0 ? <> {pResult.skipped} file{pResult.skipped === 1 ? "" : "s"} could not be read as an image.</> : null}
            {" "}Uploading the same photo again replaces it.
          </Note>
          {pResult.failures.length ? (
            <Note kind="bad" title={`${pResult.failures.length.toLocaleString()} file${pResult.failures.length === 1 ? "" : "s"} failed`}
                  action={<Btn kind="ghost" onClick={downloadFailures}>Download the failed files</Btn>}>
              <ul className="m-0" style={{ paddingLeft: 18 }}>
                {pResult.failures.slice(0, 10).map((f, i) => <li key={i} className="sub2">{f}</li>)}
              </ul>
              {pResult.failures.length > 10 ? <div className="sub2 mt-2">…and {(pResult.failures.length - 10).toLocaleString()} more in the download.</div> : null}
            </Note>
          ) : null}
        </>
      ) : null}

      {result && result.tab === tab ? (
        <>
          <Tiles items={CARDS[tab].map(([k, label]) => {
            const v = Number(result.counts[k] ?? 0);
            const bad = (/no_|bad_|skipped|refused|duplicate|missing|invalid|ambiguous|elsewhere/.test(k)) && v > 0;
            return [label, String(v), bad ? "var(--red-ink)" : /created|results|registrations|students|entries/.test(k) ? "var(--green-ink)" : null, ""] as [string, string, string | null, string];
          })} />
          <Note kind="ok" title="Imported">
            {tab === "biodata" || tab === "pgstudents" ? `${result.counts.created ?? 0} ${tab === "pgstudents" ? "postgraduate students" : "students"} created, ${result.counts.updated ?? 0} updated; ${result.counts.contacts ?? 0} contacts and ${result.counts.biography ?? 0} biography values saved; ${result.counts.accounts ?? 0} sign-in accounts provisioned.`
              : tab === "students" ? `${result.counts.created ?? 0} students created, ${result.counts.updated ?? 0} updated.`
              : tab === "jamb" ? `${result.counts.updated ?? 0} JAMB number${result.counts.updated === 1 ? "" : "s"} set on the register. You can now upload passport photos named by JAMB number.`
              : tab === "registration" ? `${result.counts.entries ?? 0} course${result.counts.entries === 1 ? "" : "s"} added (${result.counts.registrations ?? 0} new registration${result.counts.registrations === 1 ? "" : "s"}); ${result.counts.already ?? 0} already on record${(result.counts.units_corrected ?? 0) + (result.counts.as_taken_corrected ?? 0) + (result.counts.category_corrected ?? 0) > 0 ? `; ${result.counts.units_corrected ?? 0} units, ${result.counts.as_taken_corrected ?? 0} codes or titles and ${result.counts.category_corrected ?? 0} categories corrected to the file's` : ""}.`
              : tab === "pgregistration" ? `${result.counts.registrations ?? 0} postgraduate registrations for ${result.counts.students ?? 0} students${(result.counts.courses ?? 0) > 0 ? `; ${result.counts.courses} new courses added to the postgraduate catalogue` : ""}.`
              : tab === "pgresearch" ? `${result.counts.matched ?? 0} research records set (${result.counts.created ?? 0} new, ${result.counts.updated ?? 0} updated); ${result.counts.supervisors ?? 0} supervisors recorded.`
              : tab === "pgresults" ? `${result.counts.results ?? 0} postgraduate results posted${(result.counts.held ?? 0) > 0 ? `; ${result.counts.held} held for students not loaded yet (they post automatically once those students are uploaded)` : ""}. These count on the postgraduate register's CGPA.`
              : `${result.counts.results ?? 0} results posted${(result.counts.units_corrected ?? 0) + (result.counts.as_taken_corrected ?? 0) + (result.counts.category_corrected ?? 0) > 0 ? `; ${result.counts.units_corrected ?? 0} units, ${result.counts.as_taken_corrected ?? 0} codes or titles and ${result.counts.category_corrected ?? 0} categories corrected to the file's` : ""}${(result.counts.marks_as_total ?? 0) > 0 ? ` (${result.counts.marks_as_total} read as the whole mark, of 100)` : ""}${(result.counts.absent_from_abs ?? 0) > 0 ? `; ${result.counts.absent_from_abs} ABS read as absent (F)` : ""}${(result.counts.held ?? 0) > 0 ? `; ${result.counts.held} held for students not loaded yet (they post automatically once those students are uploaded)` : ""}${(result.counts.results_same ?? 0) > 0 ? `; ${result.counts.results_same} already on record the same — not posted again` : ""}${(result.counts.results_replaced ?? 0) > 0 ? `; ${result.counts.results_replaced} replaced an earlier upload's` : ""}${(result.counts.results_on_portal ?? 0) > 0 ? `; ${result.counts.results_on_portal} left as entered on the portal` : ""}${(result.counts.held_posted_first ?? 0) > 0 ? `; ${result.counts.held_posted_first} held for these students posted first, each under the upload that held it` : ""}.`}
            {" "}Fix unmatched rows at source and re-upload.
            {(result.counts.no_student ?? 0) > 0 ? <> <b>Import the students first</b> if a number was not found.</> : null}
            {(result.counts.skipped ?? 0) > 0 && !result.lines?.length ? <> <b>{result.counts.skipped} row{result.counts.skipped === 1 ? "" : "s"} were skipped by an error</b> and are not on the register; the first was — <span className="tnum">{result.firstError ?? "no detail"}</span>. Fix those rows and re-upload.</> : null}
          </Note>
          {result.upload ? (
            <Note kind={result.upload.closed ? "ok" : "bad"} title={result.upload.closed ? `Recorded as upload ${result.upload.ref}` : `Upload ${result.upload.ref} is not closed yet`}
                  action={<span className="row row--inline" style={{ gap: 8 }}>
                    <LinkBtn href={`/records/migration/uploads?id=${encodeURIComponent(result.upload.id)}`}>Open the upload&rsquo;s report</LinkBtn>
                    {!result.upload.closed && !resumable ? <Btn kind="ghost" onClick={async () => { const u = result.upload; if (u && await closeUpload(u, true)) setResult({ ...result, upload: { ...u, closed: true } }); }}>Close it now</Btn> : null}
                  </span>}>
              {result.upload.closed
                ? "Every change it made is on its report with what was there before — the students whose CGPA moved, and the Senate-approved graduates for the Registry."
                : "Its batches are in, but its record still reads running; close it so its counts are taken from its ledger."}
            </Note>
          ) : null}
          {result.lines && result.lines.length ? (
            <Note kind="info" title={`${result.lines.length.toLocaleString()} row${result.lines.length === 1 ? " was" : "s were"} not loaded, left as on record${asTakenKind(tab) ? " or corrected" : ""}`}
                  action={<Btn kind="ghost" onClick={() => downloadLines(result.lines ?? [], false, `${tab === "results" ? "past results" : "course registration"} — rows not loaded.xlsx`)}>Download these rows</Btn>}>
              Each row has its row number in the file and the reason: no such student or course, repeated in the file, refused by the portal&rsquo;s rules, or on record already at other units or dropped (left as it is){asTakenKind(tab) ? "; a row whose course on record was corrected says what it was and what it is now" : ""}.
            </Note>
          ) : null}
        </>
      ) : null}

      {rejected && rejected.kind === tab ? (scopedKind(rejected.kind) ? (
        <Note kind="bad" title={`${rejected.rows.length.toLocaleString()} row${rejected.rows.length === 1 ? " was" : "s were"} set aside and not sent`}
              action={<Btn kind="ghost" onClick={downloadRejected}>Download the skipped rows</Btn>}>
          Each with its reason: no matriculation number, a Session or Semester cell blank or not readable (the fields above never stand in for a cell of the file), or a student&rsquo;s course repeated in the file. Put them right and upload them again; re-uploading is safe.
        </Note>
      ) : (
        <Note kind="bad" title={`${rejected.rows.length.toLocaleString()} row${rejected.rows.length === 1 ? "" : "s"} had no valid matriculation number and were not uploaded`}
              action={<Btn kind="ghost" onClick={downloadRejected}>Download the skipped rows</Btn>}>
          A matriculation number must be the University&rsquo;s (MOAUM/DEPT/YY/NNNN) or a legacy old-portal number. Download the rows, fix the numbers and upload again.
        </Note>
      )) : null}

      <Note kind="info" title="Order matters, and re-uploading is safe">
        <Pil kind="grey">1</Pil> Students &rarr; <Pil kind="grey">2</Pil> Registration &rarr; <Pil kind="grey">3</Pil> Results.
        Re-uploading updates rather than duplicates (a registration or results file adds what is missing, and the Directorate of ICT&rsquo;s corrects the course as taken on record — never twice); large files are sent in batches.
      </Note>

      {may ? (
        <Note kind="info" title="How migrated students sign in — no password reset needed">
          A migrated student signs in with their <b>number as both username and password</b> (matriculation, admission or JAMB number)
          and must choose a new password at first sign-in.
        </Note>
      ) : null}
    </>
  );
}
