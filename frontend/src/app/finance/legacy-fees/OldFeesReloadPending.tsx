"use client";

/** V795 (review W4): the sessions whose old-portal school-fee records a Start over deleted to be loaded again
 *  (finance.legacy_reload_pending). While one is open the wallet does not pay that session for a student whose deleted record is not
 *  back, so a student's own money is never spent on a debt the reload is about to clear. The Bursar (or the Super Administrator) marks
 *  the reload complete, with a note, once the export is loaded again; an upload never does it (one may be one of several loads).
 *  Says nothing while no Start over has been made. */
import { useEffect, useState } from "react";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { ProblemNotice } from "@/components/ProblemNotice";
import { Btn, Pil } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { noteProblem, reloadPendingWords, type ReloadPending } from "@/lib/wallet-past";

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" }) : "—");

export function OldFeesReloadPending({ may, tick = 0, onChanged }: { may: boolean; tick?: number; onChanged?: () => void }) {
  const [rows, setRows] = useState<ReloadPending[] | null>(null);
  const [own, setOwn] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const r = await fetch("/api/bff/api/v1/finance/legacy-fees/reload-pending", { cache: "no-store" }).catch(() => null);
      const j = r && r.ok ? await r.json().catch(() => null) : null;
      if (alive) setRows(Array.isArray(j) ? (j as ReloadPending[]) : null);
    })();
    return () => { alive = false; };
  }, [tick, own]);

  async function done(session: string) {
    const note = (notes[session] ?? "").trim();
    const bad = noteProblem(note);
    if (bad) { setProblem({ status: 400, title: bad }); notifyProblem({ status: 400, title: bad }); return; }
    if (!window.confirm(`Mark the reload of ${session} complete?\n\nThe wallet pays ${session} again for every student, from the next payment on. Do this once the old-portal export of ${session} is loaded again.`)) return;
    setBusy(true); setProblem(null);
    try {
      const r = await fetch("/api/bff/api/v1/finance/legacy-fees/reload-done", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`Old-portal records of ${session} reloaded: ${note}`) },
        body: JSON.stringify({ session, note }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) { const p = (j ?? { status: r.status, title: r.statusText }) as Problem; setProblem(p); notifyProblem(p); return; }
      notify(`The reload of ${session} is marked complete`);
      setNotes((x) => ({ ...x, [session]: "" }));
      setOwn((x) => x + 1);
      onChanged?.();
    } finally { setBusy(false); }
  }

  if (!rows || !rows.length) return null;
  const open = rows.filter((r) => !r.clearedAt);
  return (
    <div className="mt-3">
      <div className="row row--base mb-1" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
        <strong>Sessions being loaded again</strong>
        {open.length ? <Pil kind="warn">{open.length} open</Pil> : <Pil kind="grey">None open</Pil>}
      </div>
      <DTable cols={["Session|mid", "Deleted|num", "Started over", "Where it stands", ...(may ? ["|num"] : [])]} rows={rows.map((r) => [
        <b key="s" className="tnum">{r.session}</b>,
        <span key="n" className="tnum">{Number(r.records ?? 0).toLocaleString("en-GB")}</span>,
        <span key="a" className="sub2">{day(r.resetAt)}{r.resetBy ? ` · ${r.resetBy}` : ""}</span>,
        <span key="w" className="sub2">{reloadPendingWords(r)}</span>,
        ...(may ? [!r.clearedAt ? (
          <span key="x" className="row row--tight row--right" style={{ flexWrap: "wrap" }}>
            <input className="ctl" style={{ width: 220 }} aria-label={`Note on the reload of ${r.session}`} placeholder="Note, ten characters or more"
              value={notes[r.session] ?? ""} onChange={(e) => setNotes({ ...notes, [r.session]: e.target.value })} />
            <Btn kind="primary" aria-label={`Mark the reload of ${r.session} complete`} disabled={busy || (notes[r.session] ?? "").trim().length < 10} onClick={() => void done(r.session)}>Reload complete</Btn>
          </span>
        ) : <span key="x" className="sub2">{day(r.clearedAt)}</span>] : []),
      ])} />
      {problem ? <ProblemNotice problem={problem} /> : null}
    </div>
  );
}
