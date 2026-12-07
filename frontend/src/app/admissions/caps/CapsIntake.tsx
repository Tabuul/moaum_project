"use client";

/**
 * The JAMB admission lists screen — proto/part52.html tCapsIntake, as the
 * prototype lays it out, with the API and the database behind it:
 *
 *   · the two buttons, UTME and Direct Entry, each fixing the list kind
 *   · the file read in this browser and shown back, with its findings
 *   · the list as uploaded, every course resolved by JAMB's name
 *   · then what the prototype could not do: LOAD it, held, and COMMIT it
 *     when the database says it reconciles
 *   · one code, two names — the University's programmes and JAMB's aliases
 */
import { reasonHeader } from "@/lib/reason";
import { notify , notifyProblem } from "@/components/proto/Toast";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { xlsxRows } from "@/lib/xlsx";
import { brandedXlsx, docSerial, downloadBlob } from "@/lib/exportbrand";
import { formatDocDateTime } from "@/lib/document/institution";
import { TO_CORRECT_HEAD, toCorrectFileName, toCorrectHeading, toCorrectLine, type AdmittedToCorrect } from "@/lib/caps-to-correct";
import { CAPS_DEMO } from "@/lib/caps-demo";
import {
  blockingFindings,
  isError,
  parseCaps,
  sha256Hex,
  toRequest,
  type CapsParse,
  type Cutoffs,
  type ListKind,
  type Programme,
} from "@/lib/caps";
import type { Problem } from "@/lib/api";
import { officeLabel } from "@/lib/offices";
import { Btn, IcoBtn, LinkBtn, Note, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { AliasMapper } from "./AliasMapper";
import { ProgrammeEditor, type Department } from "./ProgrammeEditor";
import { LoadCutoff } from "../LoadCutoff";
import { Field, Modal } from "@/components/proto/blocks";

export interface CapsBatch {
  id: string;
  session: string;
  source: string;
  filename: string | null;
  fileSha256: string;
  rowsRead: number;
  listKind: ListKind;
  downloadedOn: string;
  uploadedAt: string;
  uploadedBy: string;
  uploadedOffice: string;
  committedAt: string | null;
  /** a list loaded in error: kept, marked, and out of every count (V019) */
  withdrawnAt: string | null;
  withdrawnReason: string | null;
  /** V629: the candidates this upload added to the list, updated on it (JAMB changed them), and found on it the same */
  rowsAdded?: number;
  rowsUpdated?: number;
  rowsUnchanged?: number;
}

export interface AdmissionPolicy {
  session: string;
  state: string;
  inForce: boolean;
  instrument: string | null;
  nucQuota: number;
  weightUtme: number;
  weightPutme: number;
  facultyCutoffs: { facultyCode: string; facultyName: string; quota: number | null; cutoff: number | null }[];
  programmeCutoffs: { code: string; name: string; cutoff: number }[];
  findings: { finding: string; detail: string; owner: string }[];
}

export interface Finding {
  finding: string;
  n: number;
  owner: string;
  whatItMeans: string;
}

const LISTS: Record<ListKind, { label: string; level: number; note: string }> = {
  UTME: { label: "UTME", level: 100, note: "Admitted into 100 Level on the UTME aggregate, out of 400." },
  DIRECT_ENTRY: {
    label: "Direct Entry",
    level: 200,
    note: "Admitted into 200 Level on A-Level, ND, NCE or HND. No UTME aggregate exists — the file sends 0, which is not a score.",
  },
};
const KINDS: ListKind[] = ["UTME", "DIRECT_ENTRY"];
const LOADING_OFFICES = ["academic", "registrar"];

interface FileInfo {
  name: string;
  size: number;
  sha256: string;
  layout?: string;
  cols?: number;
  sample?: boolean;
  err?: string;
}

/** V629: a candidate already on the list whom JAMB changed — each field as it was and as it became */
interface Updated { jambRegNo: string; surname: string; otherNames: string | null; changes: Record<string, { from: string | number; to: string | number }> }

interface Loaded {
  batch: { id: string; rowsRead: number };
  rowsLoaded: number;
  excluded: { jambRegNo: string; surname: string; otherNames: string; programme: string; aggregate: number | null; cutoff: number }[];
  /** V629: candidates already on the list — updated where JAMB changed them, else skipped; one on the other list left as it is */
  rowsUpdated?: number;
  rowsUnchanged?: number;
  updated?: Updated[];
  otherList?: string[];
  /** V636: after a course changed, the candidates on the portal who followed JAMB's course, and those left admitted */
  programmesFollowed?: number;
  programmesAdmittedLeft?: number;
  outcome?: string;
}

/** V629: a field JAMB changed, in words */
const CHANGED: Record<string, string> = { course: "Course", aggregate: "Aggregate", surname: "Surname", otherNames: "Other names", sex: "Sex", state: "State", lga: "LGA", subjects: "Subjects" };

function esc(s: string | null | undefined): string {
  return s ?? "";
}

/** V757: an admitted candidate whose course JAMB changed after the offer — left as offered, corrected on Programme Changes (lib/caps-to-correct) */
export type { AdmittedToCorrect };

export function CapsIntake({
  session,
  programmes,
  batches,
  batchesProblem,
  reconciliation,
  admittedToCorrect = [],
  policy,
  policyProblem,
  actingOffice,
  today,
  departments,
  loadCutoff,
}: {
  session: string;
  programmes: Programme[];
  /** the live departments, for the programme editor */
  departments: Department[];
  /** the one UTME cut-off the lists load under (V024), or null while it is not stated */
  loadCutoff: number | null;
  batches: CapsBatch[];
  batchesProblem: Problem | null;
  reconciliation: Finding[];
  /** V757: the admitted candidates left to correct on Programme Changes (they do not hold the commit) */
  admittedToCorrect?: AdmittedToCorrect[];
  policy: AdmissionPolicy | null;
  policyProblem: Problem | null;
  actingOffice: string | null;
  today: string;
}) {
  const router = useRouter();
  const [kind, setKind] = useState<ListKind>("UTME");
  const [editing, setEditing] = useState<Programme | null>(null);
  const [withdrawing, setWithdrawing] = useState<CapsBatch | null>(null);
  const [why, setWhy] = useState("");
  const [withdrawn, setWithdrawn] = useState<Record<string, string>>({});
  const [file, setFile] = useState<Partial<Record<ListKind, FileInfo>>>({});
  const [rowsRead, setRowsRead] = useState<Partial<Record<ListKind, string[][]>>>({});
  const [busy, setBusy] = useState<ListKind | null>(null);
  const [loaded, setLoaded] = useState<Partial<Record<ListKind, Loaded>>>({});
  const [working, setWorking] = useState<"load" | "commit" | null>(null);
  const [progress, setProgress] = useState<{ sent: number; of: number } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [committing, setCommitting] = useState<string | null>(null);
  const [committed, setCommitted] = useState<Record<string, string>>({});
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  async function resetIntake() {
    if (!window.confirm(`Delete the entire JAMB list, applicant accounts, applications and O'Level for ${session}? Admission settings and any students already on the register are kept. This cannot be undone.`)) return;
    if (!window.confirm("Please confirm again: this permanently deletes the uploaded candidates and everything built on them for this session.")) return;
    setResetting(true);
    setProblem(null);
    setResetMsg(null);
    try {
      const r = await post(`/api/v1/admissions/sessions/${session}/reset-intake`, `Reset the JAMB list for ${session}`);
      if (r.ok) {
        const b = (r.body ?? {}) as Record<string, number>;
        setResetMsg(`Reset complete for ${session}: ${b.candidates ?? 0} candidates, ${b.applications ?? 0} applications, ${b.olevel ?? 0} O'Level sittings and ${b.caps_rows ?? 0} CAPS rows deleted; ${b.students_detached ?? 0} students on the register were kept. You can upload a fresh list now.`);
        notify(`JAMB list reset for ${session}`);
        router.refresh();
      } else {
        setProblem(asProblem(r.status, r.body)); notifyProblem(asProblem(r.status, r.body));
      }
    } finally {
      setResetting(false);
    }
  }

  const mayLoad = actingOffice !== null && LOADING_OFFICES.includes(actingOffice);
  const inForce = !!policy?.inForce;
  /* the list loads under the one general cut-off (V024); the faculty's and programme's are the screening's */
  const cutoffs: Cutoffs | undefined = useMemo(
    () => (loadCutoff === null ? undefined : { faculty: {}, programme: {}, general: loadCutoff }),
    [loadCutoff],
  );
  /* read against the programmes as they are now — so a newly mapped alias resolves without re-uploading */
  const parsed = useMemo(() => {
    const out: Partial<Record<ListKind, ReturnType<typeof parseCaps>>> = {};
    for (const k of KINDS) {
      const rows = rowsRead[k];
      if (rows) out[k] = parseCaps(rows, k, programmes, cutoffs);
    }
    return out;
  }, [rowsRead, programmes, cutoffs]);
  const data: Partial<Record<ListKind, CapsParse>> = Object.fromEntries(
    KINDS.filter((k) => parsed[k] && !isError(parsed[k]!)).map((k) => [k, parsed[k] as CapsParse]),
  );
  const list = LISTS[kind];
  const f = file[kind];
  const d = data[kind];
  const bad = d ? blockingFindings(d) : [];
  const noted = d ? d.findings.filter((x) => !x.blocking) : [];
  const unresolved = d ? d.rows.filter((r) => !r.programme) : [];
  const done = loaded[kind];

  function take(k: ListKind, result: ReturnType<typeof parseCaps>, info: FileInfo, rows?: string[][]) {
    setRowsRead({ ...rowsRead, [k]: rows });
    if (isError(result)) {
      setFile({ ...file, [k]: { ...info, err: result.error } });
    } else {
      setFile({ ...file, [k]: { ...info, layout: result.layout, cols: result.columns } });
    }
    setLoaded({ ...loaded, [k]: undefined });
    setProblem(null);
    setKind(k);
  }

  async function read(k: ListKind, chosen: File) {
    setBusy(k);
    try {
      const buf = await chosen.arrayBuffer();
      const [rows, sha256] = await Promise.all([xlsxRows(buf), sha256Hex(buf)]);
      take(k, parseCaps(rows, k, programmes, cutoffs), { name: chosen.name, size: chosen.size, sha256 }, rows);
    } catch (e) {
      take(
        k,
        {
          error:
            `That file could not be read. ${e instanceof Error ? e.message : String(e)} An .xlsx saved by Excel ` +
            "or by CAPS is expected; a .csv or an older .xls will not open here.",
        },
        { name: chosen.name, size: chosen.size, sha256: "" },
      );
    } finally {
      setBusy(null);
    }
  }

  function demo(k: ListKind) {
    const rows = CAPS_DEMO[k];
    const text = rows.map((r) => r.join("\t")).join("\n");
    take(k, parseCaps(rows, k, programmes, cutoffs), { name: k === "UTME" ? "CAPS-UTME-sample.xlsx" : "CAPS-DE-sample.xlsx", size: text.length, sha256: "", sample: true }, rows);
  }

  async function post(path: string, reason: string, body?: unknown): Promise<{ ok: boolean; body: unknown; status: number }> {
    const response = await fetch(`/api/bff${path}`, {
      method: "POST",
      headers: { "X-Reason": reasonHeader(reason), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await response.json().catch(() => null);
    return { ok: response.ok, body: json, status: response.status };
  }

  function asProblem(status: number, body: unknown): Problem {
    return body && typeof body === "object" && "status" in (body as object)
      ? (body as Problem)
      : { status, title: "The API answered without a problem body" };
  }

  /* a large download goes up in chunks: one request opens the batch, the rest append to it, and the batch is one */
  const CHUNK = 1500;
  async function load() {
    if (!d || !f || f.sample) return;
    setWorking("load");
    setProblem(null);
    try {
      const whole = toRequest(d, { session, filename: f.name, fileSha256: f.sha256, listKind: kind, downloadedOn: today });
      const rows = whole.rows;
      const chunks: typeof rows[] = [];
      for (let i = 0; i < rows.length; i += CHUNK) chunks.push(rows.slice(i, i + CHUNK));
      if (chunks.length === 0) chunks.push([]);
      setProgress({ sent: 0, of: rows.length });
      const first = await post(
        "/api/v1/admissions/caps-batches",
        `CAPS ${list.label} list ${f.name} loaded through the portal`,
        { ...whole, rows: chunks[0], rowsExpected: rows.length },
      );
      if (!first.ok) {
        setProblem(asProblem(first.status, first.body)); notifyProblem(asProblem(first.status, first.body));
        return;
      }
      const result = first.body as Loaded;
      let sent = chunks[0].length;
      setProgress({ sent, of: rows.length });
      for (const chunk of chunks.slice(1)) {
        const r = await post(`/api/v1/admissions/caps-batches/${result.batch.id}/rows`, `CAPS ${list.label} list ${f.name}: rows ${sent + 1} to ${sent + chunk.length}`, { rows: chunk });
        if (!r.ok) {
          setProblem(asProblem(r.status, r.body)); notifyProblem(asProblem(r.status, r.body));
          setLoaded({ ...loaded, [kind]: { ...result, outcome: `${sent} of ${rows.length} rows reached the register before the refusal; the batch stands uncommitted — withdraw it and load the file again.` } });
          return;
        }
        const part = r.body as Loaded;
        result.rowsLoaded += part.rowsLoaded;
        result.excluded = [...result.excluded, ...part.excluded];
        result.rowsUpdated = (result.rowsUpdated ?? 0) + (part.rowsUpdated ?? 0);
        result.rowsUnchanged = (result.rowsUnchanged ?? 0) + (part.rowsUnchanged ?? 0);
        result.updated = [...(result.updated ?? []), ...(part.updated ?? [])];
        result.otherList = [...(result.otherList ?? []), ...(part.otherList ?? [])];
        result.programmesFollowed = (result.programmesFollowed ?? 0) + (part.programmesFollowed ?? 0);
        result.programmesAdmittedLeft = Math.max(result.programmesAdmittedLeft ?? 0, part.programmesAdmittedLeft ?? 0);
        result.batch = part.batch;
        sent += chunk.length;
        setProgress({ sent, of: rows.length });
      }
      setLoaded({ ...loaded, [kind]: result });
      notify(`${result.rowsLoaded.toLocaleString()} new · ${(result.rowsUpdated ?? 0).toLocaleString()} updated · ${(result.rowsUnchanged ?? 0).toLocaleString()} already on the list`);
      router.refresh();
    } finally {
      setWorking(null);
      setProgress(null);
    }
  }

  async function withdraw(b: CapsBatch) {
    setCommitting(b.id);
    setProblem(null);
    try {
      const r = await post(`/api/v1/admissions/caps-batches/${b.id}/withdraw`, `CAPS list ${b.filename ?? b.id} withdrawn: ${why.trim()}`, { reason: why.trim() });
      if (r.ok) {
        setWithdrawn({ ...withdrawn, [b.id]: why.trim() });
        setWithdrawing(null);
        setWhy("");
        notify(`CAPS list ${b.filename ?? b.id} withdrawn`);
        router.refresh();
      } else {
        setProblem(asProblem(r.status, r.body)); notifyProblem(asProblem(r.status, r.body));
      }
    } finally {
      setCommitting(null);
    }
  }

  /* V636: the candidates on the portal whose course JAMB changed follow it (unless an offer stands) — for those changed before the
     loader did it by itself; the reconciliation then reads again */
  const [following, setFollowing] = useState(false);
  const [followed, setFollowed] = useState<{ followed: number; admittedLeft: number; named: { jambRegNo: string; name: string; from: string; to: string; admitted: boolean }[] } | null>(null);
  async function followCaps() {
    setFollowing(true);
    setProblem(null);
    try {
      const r = await post(`/api/v1/admissions/sessions/${session}/follow-caps`, `JAMB's course changes applied to the ${session} candidates`);
      if (r.ok) {
        const f = r.body as { followed: number; admittedLeft: number; named: { jambRegNo: string; name: string; from: string; to: string; admitted: boolean }[] };
        setFollowed(f);
        notify(`${f.followed.toLocaleString()} candidate${f.followed === 1 ? "" : "s"} followed JAMB's course${f.admittedLeft ? ` · ${f.admittedLeft.toLocaleString()} admitted left for correction` : ""}`);
        router.refresh();
      } else {
        setProblem(asProblem(r.status, r.body)); notifyProblem(asProblem(r.status, r.body));
      }
    } finally {
      setFollowing(false);
    }
  }
  /* the admitted candidates whose course JAMB changed, as a branded workbook (all of them, not the page of ten) or a PDF the server draws */
  const [exporting, setExporting] = useState<"XLSX" | "PDF" | null>(null);
  async function downloadToCorrect(format: "XLSX" | "PDF") {
    if (exporting) return;
    setExporting(format);
    try {
      if (format === "XLSX") {
        const h = toCorrectHeading(session, admittedToCorrect, null, formatDocDateTime(new Date()));
        const blob = await brandedXlsx(h.title, TO_CORRECT_HEAD, admittedToCorrect.map(toCorrectLine),
          { sheetName: "Course changed after offer", serial: docSerial("ATC"), sub: h.sub, meta: h.meta });
        downloadBlob(blob, toCorrectFileName(session, "xlsx"));
        notify(`${admittedToCorrect.length.toLocaleString()} candidate${admittedToCorrect.length === 1 ? "" : "s"} downloaded as Excel`);
      } else {
        const r = await fetch(`/admissions/caps/to-correct/pdf?session=${encodeURIComponent(session)}`, { cache: "no-store" });
        if (!r.ok) {
          const j = await r.json().catch(() => null);
          notifyProblem(j ?? { status: r.status, title: r.statusText });
          return;
        }
        downloadBlob(await r.blob(), toCorrectFileName(session, "pdf"));
        notify("The list downloaded as PDF");
      }
    } catch {
      notifyProblem({ status: 0, title: "The download could not be prepared. Check the connection and try again." });
    } finally {
      setExporting(null);
    }
  }
  const undecided = reconciliation.find((x) => x.finding.endsWith("not yet decided"));
  /** V757: the reconciliation findings the commit does not stop on — candidates not yet registered and admitted candidates to correct
   *  (recorded on the batch, still named here), and candidates JAMB moved with no offer standing (Commit has them follow first) */
  const NOT_HOLDING = new Set(["On the CAPS list, no candidate record", "Matched, programme differs from CAPS — admitted",
    "Matched, programme differs from CAPS — not yet decided"]);

  async function commit(id: string, fromScreen: boolean) {
    setCommitting(id);
    setProblem(null);
    try {
      const r = await post(`/api/v1/admissions/caps-batches/${id}/commit`, "CAPS list committed through the portal");
      if (r.ok) {
        const outcome = String((r.body as { outcome?: string })?.outcome ?? "committed");
        const body = r.body as { followed?: number; admittedLeft?: number; named?: { jambRegNo: string; name: string; from: string; to: string; admitted: boolean }[] };
        const moved = Number(body?.followed ?? 0);
        const left = Number(body?.admittedLeft ?? 0);
        setCommitted({ ...committed, [id]: outcome });
        if (fromScreen && done) setLoaded({ ...loaded, [kind]: { ...done, outcome } });
        // V757: admitted candidates JAMB moved do not hold the commit; they are named below for an admission correction
        setFollowed(body?.named?.length ? { followed: moved, admittedLeft: left, named: body.named } : null);
        notify(`CAPS list ${outcome}${moved ? ` · ${moved.toLocaleString()} candidate${moved === 1 ? "" : "s"} followed JAMB's course first` : ""}${left ? ` · ${left.toLocaleString()} admitted candidate${left === 1 ? "" : "s"} to correct on Programme Changes` : ""}`);
        router.refresh();
      } else {
        setProblem(asProblem(r.status, r.body)); notifyProblem(asProblem(r.status, r.body));
        router.refresh();   // V636: those JAMB moved were followed before the refusal; the reconciliation reads again
      }
    } finally {
      setCommitting(null);
    }
  }

  /** V629: a course JAMB changed, by the University's name for it and its code */
  const courseWord = (code: string) => (code ? `${programmes.find((p) => p.code === code)?.name ?? code} (${code})` : "—");
  const distinct = d ? new Set(d.rows.map((r) => r.jambCode).filter(Boolean)).size : 0;

  return (
    <>
      <Note kind="info" title="Two lists, uploaded separately">
        <b>Each list has its own button</b>; the list kind is set by the button you press, not read from the file.
      </Note>

      <Note kind="ok" title="Upload the CAPS download itself">
        JAMB&rsquo;s course names are mapped to the University&rsquo;s programme codes here, from all {programmes.length} programmes.
      </Note>

      {/* ── the two buttons ── */}
      <div className="card">
        <div className="card__body">
          <div className="eyebrow">Upload the list downloaded from JAMB</div>
          <div className="grid grid--2 mt-2">
            {KINDS.map((kk) => {
              const c = LISTS[kk];
              const ff = file[kk];
              const dd = data[kk];
              const isBusy = busy === kk;
              const held = batches.filter((b) => b.listKind === kk && !b.withdrawnAt && !withdrawn[b.id]);
              return (
                <div className="card" key={kk} style={{ borderColor: kind === kk ? "var(--chrome)" : "var(--line)" }}>
                  <div className="card__body">
                    <div className="row">
                      <b className="t-md">{c.label}</b>
                      <Pil kind="grey">{c.level} Level</Pil>
                      {isBusy ? (
                        <Pil kind="info">Reading…</Pil>
                      ) : dd ? (
                        <Pil kind="ok">{dd.rows.length} candidates read</Pil>
                      ) : ff ? (
                        <Pil kind="bad">Could not be read</Pil>
                      ) : held.length ? (
                        <Pil kind={held.some((b) => b.committedAt) ? "ok" : "info"}>
                          {held.reduce((n, b) => n + (b.rowsAdded ?? b.rowsRead), 0).toLocaleString()} candidates {held.some((b) => b.committedAt) ? "committed" : "loaded, held"}
                        </Pil>
                      ) : (
                        <Pil kind="grey">Not uploaded</Pil>
                      )}
                    </div>
                    <div className="sub2">{c.note}</div>
                    <label className={`btn ${dd ? "btn--ghost" : "btn--primary"}`} htmlFor={`caps-${kk}`} style={{ cursor: "pointer" }}>
                      {dd ? `Upload a different ${c.label} file` : `Choose the ${c.label} file…`}
                      <input
                        type="file"
                        id={`caps-${kk}`}
                        accept=".xlsx"
                        hidden
                        onChange={(e) => {
                          const chosen = e.target.files?.[0];
                          if (chosen) void read(kk, chosen);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <div className="row">
                      <Btn kind="ghost" onClick={() => demo(kk)}>
                        Use the sample instead
                      </Btn>
                      {dd ? (
                        <Btn kind="ghost" onClick={() => setKind(kk)}>
                          View
                        </Btn>
                      ) : null}
                    </div>
                    {ff ? (
                      <div className="sub2">
                        <b>{esc(ff.name)}</b> &middot; {Math.max(1, Math.round(ff.size / 1024))} KB
                        {ff.layout ? (
                          <>
                            {" "}
                            &middot; {ff.layout} &middot; {ff.cols} columns
                          </>
                        ) : null}
                        {ff.sample ? <> &middot; a sample, shown but not loadable</> : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="sub2">
            Nothing is sent until you press the button below.
          </div>
        </div>
      </div>

      {/* ── the cut-off the list loads under: one general one, stated before the upload (V024) ── */}
      <LoadCutoff session={session} cutoff={loadCutoff} may={mayLoad} />
      {policy === null ? (
        <Note
          kind="info"
          title={`No admission settings exist for ${session} yet`}
          action={
            <LinkBtn kind="ghost" href={`/admissions/settings?session=${encodeURIComponent(session)}`}>
              Go to the admission settings
            </LinkBtn>
          }
        >
          Cut-offs, quotas and rules come from the session&rsquo;s admission settings; nobody is ranked or admitted until they are in force.
          {policyProblem?.detail ? <> <span className="sub2">{policyProblem.detail}</span></> : null}
        </Note>
      ) : !policy.inForce ? (
        <Note
          kind="info"
          title={`The admission settings for ${session} are a draft — nobody is screened until they are in force`}
          action={
            <LinkBtn kind="ghost" href={`/admissions/settings?session=${encodeURIComponent(session)}`}>
              Go to the admission settings
            </LinkBtn>
          }
        >
          {policy.findings.length} finding{policy.findings.length === 1 ? "" : "s"} keep{policy.findings.length === 1 ? "s" : ""} them
          from being put in force.
        </Note>
      ) : null}
      {policy !== null && (
        <Panel
          title="The cut-off, from the admission settings"
          right={policy.inForce ? `${session} · in force · ${policy.instrument ?? ""}` : `${session} · draft`}
        >
          <DTable
            cols={["Faculty", "Code|mid", "Quota|num", "UTME cut-off|num"]}
            rows={policy.facultyCutoffs.map((fc) => [
              <strong key="n">{fc.facultyName}</strong>,
              <span className="tnum" key="c">{fc.facultyCode}</span>,
              <span className="tnum" key="q">{fc.quota ?? <span className="sub2">not distributed</span>}</span>,
              <b className="tnum" key="k">{fc.cutoff ?? <span className="sub2" style={{ fontWeight: 400 }}>none</span>}</b>,
            ])}
          />
          {policy.programmeCutoffs.length > 0 && (
            <PBody>
              <div className="eyebrow">Programmes with a cut-off of their own</div>
              <div className="sub2">
                {policy.programmeCutoffs.map((p) => `${p.name} ${p.cutoff}`).join(" · ")}
              </div>
            </PBody>
          )}
        </Panel>
      )}

      {f && f.err ? (
        <Note kind="bad" title="That file could not be read">
          {f.err}
        </Note>
      ) : null}

      {!d ? (
        <Note kind="info" title={`Nothing uploaded for ${list.label} yet`}>
          Choose a file above, or press <b>Use the sample instead</b>. A file whose rows contradict the chosen list is refused entirely.
        </Note>
      ) : (
        <>
          <Tiles
            items={[
              [`${list.label} candidates`, String(d.rows.length), null, `Read from ${esc(f?.name)}`],
              ["Entry level", String(list.level), null, kind === "DIRECT_ENTRY" ? "On the prior qualification" : "On the UTME aggregate"],
              ["Programmes", String(distinct), null, "Distinct courses on this list"],
              ["Findings", String(bad.length), bad.length ? "var(--red-ink)" : "var(--green-ink)", bad.length ? "Named below" : d.belowCutoff ? `${d.belowCutoff} under the cut-off, not loaded` : noted.length ? `${noted.length} noted, none blocking` : "Nothing to answer"],
            ]}
          />

          {bad.length ? (
            <>
              <Note kind="bad" title={`${bad.length} row${bad.length === 1 ? "" : "s"} cannot be accepted, so none of the file is written`}>
                Each row below names the line in your file and what is wrong. Correct them and upload again, or map an unmapped course first.
              </Note>
              <Panel title="What the importer refuses" right={bad.length > 12 ? `The first 12 of ${bad.length}, by line, as the file numbers them` : "By line, as the file numbers them"}>
                <DTable
                  cols={["Row|mid", "JAMB number|mid", "Why it is refused"]}
                  rows={bad.slice(0, 12).map((x) => [
                    <span className="tnum" key="l">{x.line}</span>,
                    <span className="tnum" key="n">{x.regNo}</span>,
                    <span className="ink-red" key="m">{x.message}</span>,
                  ])}
                />
              </Panel>
            </>
          ) : unresolved.length ? (
            <Note kind="bad" title={`${unresolved.length} candidate${unresolved.length === 1 ? "" : "s"} on a course this University does not run`}>
              Say which programme each of these means before the list can be loaded. <span className="sub2">&mdash; Academic Office, with the Directorate of ICT</span>
            </Note>
          ) : done ? (
            <Note
              kind="ok"
              title={done.outcome ? `The ${list.label} list is ${done.outcome}` : `${done.rowsLoaded.toLocaleString()} new candidate${done.rowsLoaded === 1 ? "" : "s"} added to the ${list.label} list for ${session}${done.rowsUpdated ? ` · ${done.rowsUpdated.toLocaleString()} updated (JAMB changed them)` : ""}${done.rowsUnchanged ? ` · ${done.rowsUnchanged.toLocaleString()} already on it, unchanged` : ""}${done.programmesFollowed ? ` · ${done.programmesFollowed.toLocaleString()} candidate${done.programmesFollowed === 1 ? "" : "s"} on the portal followed JAMB's new course` : ""}${done.programmesAdmittedLeft ? ` · ${done.programmesAdmittedLeft.toLocaleString()} admitted candidate${done.programmesAdmittedLeft === 1 ? "" : "s"} need an admission correction` : ""} — held, not yet committed${done.excluded.length ? ` · ${done.excluded.length} under the cut-off, on record` : ""}`}
              action={
                done.outcome ? undefined : (
                  <Btn kind="go" onClick={() => void commit(done.batch.id, true)} disabled={committing !== null || !mayLoad}>
                    {committing === done.batch.id ? "Committing…" : `Commit the ${list.label} list`}
                  </Btn>
                )
              }
            >
              {done.outcome
                ? "It is on the register. The reconciliation below is what the database found before it let that happen."
                : "Every row reads, and every course resolves to a University programme. The database commits the list when the reconciliation findings below read zero, save candidates not yet registered and admitted candidates whose course JAMB changed (corrected on Programme Changes); if it refuses, it says why, by name."}
            </Note>
          ) : (
            <Note
              kind="ok"
              title="Every row reads, and every course resolves to a University programme"
              action={
                <Btn
                  kind="go"
                  onClick={() => void load()}
                  disabled={working !== null || !mayLoad || !!f?.sample || (kind === "UTME" && !inForce)}
                  title={f?.sample ? "A sample is shown, never loaded" : !mayLoad ? "The admission list is loaded by the Academic Office or the Registrar" : kind === "UTME" && !inForce ? `No admission settings are in force for ${session}` : undefined}
                >
                  {working === "load" ? (progress && progress.of > CHUNK ? `Loading — ${progress.sent.toLocaleString()} of ${progress.of.toLocaleString()} rows…` : "Loading…") : `Load the ${list.label} list${d.belowCutoff ? ` — ${d.rows.length - d.belowCutoff} of ${d.rows.length}` : ""}`}
                </Btn>
              }
            >
              {f?.sample
                ? "This is the sample. A real file is loaded to the register, held, and committed by a second, deliberate act."
                : `The list may be loaded to the register for ${session}, where it is held until it reconciles.`}
              {!mayLoad ? (
                <>
                  {" "}
                  You are acting as <b>{officeLabel(actingOffice)}</b>; the admission list is loaded by the Academic
                  Office or the Registrar.
                </>
              ) : null}
              {kind === "UTME" && !inForce ? (
                <>
                  {" "}
                  <b>No admission settings are in force for {session}</b>, so no cut-off can be applied and nothing
                  may be loaded until they are.
                </>
              ) : d.belowCutoff ? (
                <>
                  {" "}
                  <b>{d.belowCutoff}</b> under the cut-off will be held back, on record.
                </>
              ) : null}
            </Note>
          )}

          {problem ? <ProblemNotice problem={problem} /> : null}

          {/* V629: the candidates already on the list whom JAMB changed — updated in place — and any on the other list, left as they are */}
          {done && (done.updated?.length || done.otherList?.length) ? (
            <Panel title={`Updated from JAMB — ${(done.rowsUpdated ?? 0).toLocaleString()} candidate${done.rowsUpdated === 1 ? "" : "s"} already on the list`}
              right={(done.updated?.length ?? 0) < (done.rowsUpdated ?? 0) ? `the first ${done.updated?.length} named` : "each change kept on the record"}>
              {done.updated?.length ? (
                <DTable
                  cols={["JAMB number|mid", "Candidate", "What changed"]}
                  rows={done.updated.map((u) => [
                    <span className="tnum" key="n">{u.jambRegNo}</span>,
                    <strong key="c">{u.surname} {u.otherNames ?? ""}</strong>,
                    <span key="w">{Object.entries(u.changes).map(([field, c]) => (
                      <div key={field} className="sub2"><b>{CHANGED[field] ?? field}</b>: {field === "course" ? courseWord(String(c.from)) : String(c.from || "—")} &rarr; {field === "course" ? courseWord(String(c.to)) : String(c.to || "—")}</div>
                    ))}</span>,
                  ])}
                  texts={done.updated.map((u) => `${u.jambRegNo} ${u.surname} ${u.otherNames ?? ""}`)}
                />
              ) : null}
              {done.otherList?.length ? (
                <PBody><div className="sub2">On the other list (UTME or Direct Entry) already, left as they are: {done.otherList.join(", ")}</div></PBody>
              ) : null}
            </Panel>
          ) : null}

          {d.unresolved.length > 0 && (
            <AliasMapper
              unresolved={d.unresolved}
              counts={Object.fromEntries(d.unresolved.map((n) => [n, d.rows.filter((r) => r.courseName === n).length]))}
              programmes={programmes}
            />
          )}

          {d.belowCutoff > 0 && (
            <Panel title="Under the cut-off — read, not loaded" right={`${d.belowCutoff} of ${d.rows.length} · kept on record with the batch`}>
              <DTable
                cols={["Row|mid", "JAMB number|mid", "Candidate", "Aggregate|num", "Cut-off|num", "Programme"]}
                rows={d.rows.filter((r) => r.belowCutoff !== null).map((r) => [
                  <span className="tnum" key="l">{r.line}</span>,
                  <span className="tnum" key="n">{r.jambRegNo}</span>,
                  <strong key="c">{r.name}</strong>,
                  <b className="tnum ink-red" key="a">{r.aggregate}</b>,
                  <span className="tnum" key="k">{r.belowCutoff}</span>,
                  <span className="sub2" key="p">{r.programme?.name ?? ""}</span>,
                ])}
              />
            </Panel>
          )}

          <Panel title={`${list.label} — the list as uploaded`} right={`${esc(f?.name)} · ${f?.layout ?? ""} · ${d.rows.length} candidates`}>
            <DTable
              cols={["JAMB number|mid", "Candidate", "Sex|mid", "State", "Aggregate|mid", "JAMB says|", "The University admits to|", "Faculty", "|num"]}
              texts={d.rows.map((r) => `${r.jambRegNo} ${r.name} ${r.stateOfOrigin} ${r.lga} ${r.courseName ?? ""} ${r.programme?.name ?? ""} ${r.programme?.facultyName ?? ""}`)}
              rows={d.rows.map((r) => [
                <span className="tnum" key="n">{r.jambRegNo}</span>,
                <span key="c">
                  <strong>{r.name}</strong>
                  {r.lga ? <div className="sub2">{r.lga}</div> : null}
                </span>,
                <span className="sub2" key="s">{r.sex}</span>,
                <span className="sub2" key="st">{r.stateOfOrigin}</span>,
                r.aggregate ? (
                  <span key="a">
                    <b className="tnum" style={r.belowCutoff !== null ? { color: "var(--red-ink)" } : undefined}>{r.aggregate}</b>
                    {r.belowCutoff !== null ? <div className="sub2 ink-red">under the cut-off of {r.belowCutoff}</div> : null}
                    <div className="sub2">
                      {r.subjects.filter((s) => s[0]).map((s) => `${s[0]} ${s[1] ?? ""}`).join(" · ")}
                      {r.eng ? ` · Eng ${r.eng}` : ""}
                    </div>
                  </span>
                ) : (
                  <span className="sub2" title="a Direct Entry candidate sat no UTME" key="a">n/a</span>
                ),
                <span key="j">
                  <span className="sub2">{r.courseName ?? "—"}</span>
                  {r.jambCode ? <div className="tnum sub2">{r.jambCode}</div> : null}
                </span>,
                r.programme ? (
                  <span key="p">
                    <strong>{r.programme.name}</strong>
                    <div className="sub2">{r.programme.deptCode}</div>
                  </span>
                ) : (
                  <span className="ink-red b600" key="p">not a programme here</span>
                ),
                <span className="sub2" key="f">{r.programme?.facultyName ?? "—"}</span>,
                <Btn kind={r.programme ? "ghost" : "urgent"} key="b" disabled title="Corrections arrive with the candidate record">
                  {r.programme ? "Edit" : "Resolve"}
                </Btn>,
              ])}
            />
          </Panel>

          <Note
            kind="info"
            title="Upload the passports to see them beside the names"
            action={
              <LinkBtn kind="ghost" href={`/admissions/candidate-data?session=${encodeURIComponent(session)}`}>
                Go to the passports
              </LinkBtn>
            }
          >
            Once uploaded, the photographs appear in this list.
          </Note>

          <div className="row">
            <Btn
              kind="ghost"
              onClick={() => {
                setFile({ ...file, [kind]: undefined });
                setRowsRead({ ...rowsRead, [kind]: undefined });
                setLoaded({ ...loaded, [kind]: undefined });
                setProblem(null);
              }}
            >
              Reset
            </Btn>
          </div>
        </>
      )}

      {/* ── what the register holds for this session ── */}
      <Panel title={`Lists loaded for ${session}`} right={batches.length ? `${batches.length} upload${batches.length === 1 ? "" : "s"}` : "nothing yet"}>
        {problem ? (
          <PBody>
            <ProblemNotice problem={problem} />
          </PBody>
        ) : null}
        {batchesProblem ? (
          <PBody>
            <ProblemNotice problem={batchesProblem} />
          </PBody>
        ) : batches.length === 0 ? (
          <PBody>
            <div className="sub2">
              No admission list has been loaded for {session}. A loaded list is committed by a separate act once it reconciles.
            </div>
          </PBody>
        ) : (
          <DTable
            cols={["Kind|mid", "File", "Rows|num", "Downloaded|mid", "Loaded|mid", "By", "State|mid", "|num"]}
            rows={batches.map((b) => [
              <b key="k">{LISTS[b.listKind]?.label ?? b.listKind}</b>,
              <span key="f">
                {b.filename ?? <span className="sub2">{b.source}</span>}
                <div className="sub2 tnum">{b.fileSha256.slice(0, 12)}…</div>
              </span>,
              <span className="tnum" key="r">{b.rowsRead.toLocaleString()}
                {b.rowsAdded != null && (b.rowsUpdated || b.rowsUnchanged) ? (
                  <div className="sub2">{b.rowsAdded.toLocaleString()} new · {(b.rowsUpdated ?? 0).toLocaleString()} updated · {(b.rowsUnchanged ?? 0).toLocaleString()} unchanged</div>
                ) : null}
              </span>,
              <span className="tnum" key="d">{b.downloadedOn}</span>,
              <span className="tnum" key="l">{new Date(b.uploadedAt).toLocaleString("en-GB")}</span>,
              <span className="sub2" key="b">{officeLabel(b.uploadedOffice)}</span>,
              b.withdrawnAt || withdrawn[b.id] ? (
                <span key="s">
                  <Pil kind="grey">withdrawn</Pil>
                  <div className="sub2">{b.withdrawnReason ?? withdrawn[b.id]}</div>
                </span>
              ) : b.committedAt || committed[b.id] ? <Pil kind="ok" key="s">committed</Pil> : <Pil kind="info" key="s">held</Pil>,
              b.withdrawnAt || withdrawn[b.id] || b.committedAt || committed[b.id] ? (
                <span key="c" />
              ) : (
                <span key="c" className="row row--inline row--tight">
                  <Btn kind="go" onClick={() => void commit(b.id, false)} disabled={committing !== null || !mayLoad} title={!mayLoad ? "The list is committed by the Academic Office or the Registrar" : undefined}>
                    {committing === b.id ? "Committing…" : "Commit"}
                  </Btn>
                  <Btn kind="ghost" onClick={() => { setWithdrawing(b); setWhy(""); }} disabled={committing !== null || !mayLoad} title="A list loaded in error is withdrawn, never deleted">
                    Withdraw
                  </Btn>
                </span>
              ),
            ])}
          />
        )}
      </Panel>

      <Panel title="Does the list reconcile?" right="What the database finds, both ways">
        {undecided && undecided.n > 0 ? (
          <Note kind="info" title={`${undecided.n.toLocaleString()} candidate${undecided.n === 1 ? "" : "s"} on the portal whose course JAMB changed, with no offer standing`}
            action={mayLoad ? <Btn kind="primary" busy={following} busyLabel="Applying…" onClick={() => void followCaps()}>Apply JAMB&rsquo;s course changes</Btn> : undefined}>
            Each follows JAMB&rsquo;s course: the programme becomes JAMB&rsquo;s, a programme change is written on the register, the applicant is told, and eligibility is read again.
            Candidates with a released offer are left as offered: correct those on Programme Changes. New uploads and Commit do this by themselves.
          </Note>
        ) : null}
        {followed && followed.named.length ? (
          <DTable pageSize={10} cols={["JAMB number|mid", "Candidate", "From", "To", "|mid"]} rows={followed.named.map((x) => [
            <span key="n" className="tnum">{x.jambRegNo}</span>, <strong key="c">{x.name}</strong>, <span key="f" className="sub2">{x.from}</span>, <span key="t">{x.to}</span>,
            x.admitted ? <Pil key="s" kind="warn">admitted — correct on Programme Changes</Pil> : <Pil key="s" kind="ok">followed</Pil>,
          ])} texts={followed.named.map((x) => `${x.jambRegNo} ${x.name} ${x.from} ${x.to}`)} />
        ) : null}
        {admittedToCorrect.length ? (
          <>
            <Note kind="info" title={`${admittedToCorrect.length.toLocaleString()} admitted candidate${admittedToCorrect.length === 1 ? "" : "s"} whose course JAMB changed after the offer`}
              action={<span className="row row--inline row--tight">
                <Btn kind="secondary" size="sm" busy={exporting === "XLSX"} busyLabel="Preparing Excel…" disabled={!!exporting} onClick={() => void downloadToCorrect("XLSX")}
                  title="Every candidate on this list, as an Excel workbook">Excel</Btn>
                <Btn kind="secondary" size="sm" busy={exporting === "PDF"} busyLabel="Preparing PDF…" disabled={!!exporting} onClick={() => void downloadToCorrect("PDF")}
                  title="Every candidate on this list, as a PDF">PDF</Btn>
                <LinkBtn kind="secondary" href={`/admissions/programme-changes?session=${encodeURIComponent(session)}`}>Programme Changes</LinkBtn>
              </span>}>
              They keep the programme offered until the admission is corrected: the Academic Office recommends the correction on Programme Changes and the
              Registrar&rsquo;s office approves it. They do not hold the list&rsquo;s commit.
            </Note>
            <DTable pageSize={10} cols={["JAMB number|mid", "Candidate", "Offered", "CAPS says", "|mid"]} rows={admittedToCorrect.map((x) => [
              <span key="n" className="tnum">{x.jamb_reg_no}</span>, <strong key="c">{x.name}</strong>, <span key="o" className="sub2">{x.offered}</span>,
              <span key="j">{x.caps} <span className="sub2 tnum">{x.caps_code}</span></span>,
              x.correction_pending ? <Pil key="s" kind="info">correction awaiting approval</Pil> : <Pil key="s" kind="warn">to correct</Pil>,
            ])} texts={admittedToCorrect.map((x) => `${x.jamb_reg_no} ${x.name} ${x.offered} ${x.caps} ${x.caps_code}`)} />
          </>
        ) : null}
        <DTable
          cols={["Rows|num", "Finding", "What it means", "Owner"]}
          rows={reconciliation.map((x) => [
            // V757: the findings that do not hold the commit read amber, the ones that refuse it red
            <b className="tnum" style={{ color: x.n === 0 ? "var(--green-ink)" : NOT_HOLDING.has(x.finding) ? "var(--amber-ink)" : "var(--red-ink)" }} key="n">{x.n}</b>,
            <strong key="f">{x.finding}</strong>,
            <span className="sub2" key="m">{x.whatItMeans}</span>,
            <span className="sub2" key="o">{x.owner}</span>,
          ])}
        />
      </Panel>

      {/* ── the two names, always visible ── */}
      <Panel title="One course code, two names" right={`The University’s programme table is keyed on the same C-code JAMB uses · all ${programmes.length} · ${programmes.filter((p) => !p.jambName || p.jambName.toUpperCase() !== p.name.toUpperCase()).length} of the names differ`}>
        <DTable
          cols={["Code|mid", "JAMB calls it", "The University calls it", "Department|mid", "Faculty", "|num"]}
          texts={programmes.map((p) => `${p.code} ${p.jambName ?? ""} ${p.name} ${p.deptCode} ${p.facultyName ?? ""}`)}
          rows={programmes.map((p) => {
            const same = !!p.jambName && p.jambName.toUpperCase() === p.name.toUpperCase();
            return [
              <b className="tnum" key="c">{p.code}</b>,
              <span className="sub2" key="j">{p.jambName ?? ""}</span>,
              same ? <span className="sub2" key="u">{p.name}</span> : <strong key="u">{p.name}</strong>,
              <span className="tnum" key="d">{p.deptCode}</span>,
              <span className="sub2" key="f">{p.facultyName ?? "—"}</span>,
              <IcoBtn key="e" icon="edit" label="Edit this programme’s name" onClick={() => setEditing(p)} />,
            ];
          })}
        />
      </Panel>
      {editing ? <ProgrammeEditor programme={editing} departments={departments} onClose={() => setEditing(null)} /> : null}
      {withdrawing ? (
        <Modal
          title={`Withdraw ${withdrawing.filename ?? withdrawing.source}`}
          sub={`${LISTS[withdrawing.listKind]?.label ?? withdrawing.listKind} · ${withdrawing.rowsRead} rows · loaded ${new Date(withdrawing.uploadedAt).toLocaleString("en-GB")}`}
          onClose={() => setWithdrawing(null)}
          foot={<>
            <Btn kind="ghost" onClick={() => setWithdrawing(null)}>Cancel</Btn>
            <span className="grow" />
            <Btn kind="urgent" disabled={!why.trim() || committing !== null} onClick={() => void withdraw(withdrawing)}>
              {committing === withdrawing.id ? "Withdrawing…" : "Withdraw the list"}
            </Btn>
          </>}
        >
          <Note kind="info" title="Withdrawn, not deleted">
            The upload stays on the record. A withdrawn list counts for nothing and cannot be committed; its registration numbers are free for the correct list. A list whose candidates already hold admission numbers cannot be withdrawn.
          </Note>
          <div className="grid grid--2 rfgrid">
            <Field id="wd-why" label="Why the list is withdrawn" hint="Goes on the record with the withdrawal" full>
              <input id="wd-why" className="ctl" value={why} onChange={(e) => setWhy(e.target.value)} autoComplete="off" placeholder="The wrong file, the wrong kind of list, the wrong session…" />
            </Field>
          </div>
          {problem ? <ProblemNotice problem={problem} /> : null}
        </Modal>
      ) : null}

      <Note kind="info" title="JAMB’s course name is the match key">
        Each JAMB course name maps to a University programme code; a name not on the list is a finding, never a guess.
      </Note>

      {mayLoad ? (
        <Panel title={`Reset the JAMB list for ${session}`} right="Start the intake again">
          <PBody>
            {resetMsg ? <Note kind="ok" title="Done">{resetMsg}</Note> : null}
            <Note kind="bad" title="This clears the uploaded list so you can upload again">
              It deletes, for {session}, the CAPS/JAMB list and its candidates, their O&rsquo;Level, photos and attachments,
              and the applicant intake built on them &mdash; applicant accounts, applications, documents, fee references and
              their gateway records, and screening batches. It <b>keeps</b> your admission settings and policy, and every
              student already on the register (each is detached from the deleted candidate). Use it when a re-upload is
              refused because the previous list is still loaded.
            </Note>
            <div className="mt-3">
              <Btn kind="urgent" disabled={resetting} onClick={() => void resetIntake()}>
                {resetting ? "Resetting…" : `Delete the ${session} list, applications and O'Level`}
              </Btn>
            </div>
          </PBody>
        </Panel>
      ) : null}
    </>
  );
}

export type { ReactNode };
