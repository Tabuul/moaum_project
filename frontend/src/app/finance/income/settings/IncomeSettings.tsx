"use client";

/**
 * t/incomesettings — V815. "Report names": the name the income report gives the payments of a payment category (upper case, no codes).
 * "Categories for Students Account Officers": which categories each officer's Payment enquiry, Outstanding payments and Income report
 * read — the Bursar's alone. Both are changes the audit trail records; each carries a reason.
 */
import { useState } from "react";
import type { Problem } from "@/lib/api";
import { Btn, Note, Panel, PBody } from "@/components/proto/ui";
import { notify, notifyProblem } from "@/components/proto/Toast";
import { useQueryNav } from "@/lib/query-nav";
import { Many } from "@/app/finance/enquiry/EnquiryFilterBar";

export interface IncomeSettingsView {
  labels: { code: string; label: string; reportLabel: string | null; effective: string; active: boolean; revenue: boolean; ord: number }[];
  officers: { personId: string; name: string; staffNumber: string | null; categories: string[] }[];
  categories: { code: string; label: string }[];
  canGrant: boolean;
}

const BASE = "/finance/income/settings";
const COLLISION = "That name belongs to another category. Only the Bursar may give two categories one name (a deliberate merge).";

async function put(path: string, body: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; problem: Problem }> {
  try {
    const r = await fetch(`/api/bff/api/v1/finance/income${path}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const j = await r.json().catch(() => null);
    return r.ok ? { ok: true, data: (j ?? {}) as Record<string, unknown> } : { ok: false, problem: (j && typeof j === "object" && "status" in j ? j : { status: r.status, title: r.statusText }) as Problem };
  } catch {
    return { ok: false, problem: { status: 0, title: "The portal could not be reached", detail: "Check the connection and try again." } };
  }
}

export function IncomeSettings({ view }: { view: IncomeSettingsView }) {
  const go = useQueryNav();
  const [names, setNames] = useState<Record<string, string>>(() => Object.fromEntries(view.labels.map((l) => [l.code, l.reportLabel ?? ""])));
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [cats, setCats] = useState<Record<string, string>>(() => Object.fromEntries(view.officers.map((o) => [o.personId, o.categories.join(",")])));
  const [why, setWhy] = useState<Record<string, string>>({});
  const [refused, setRefused] = useState<string | null>(null);
  const reasonOk = (s: string | undefined) => (s ?? "").trim().length >= 3;

  async function saveName(code: string) {
    setRefused(null);
    const r = await put(`/report-labels/${encodeURIComponent(code)}`, { reportLabel: names[code]?.trim() || null, reason: (reasons[code] ?? "").trim() });
    if (!r.ok) {
      if (r.problem.code === "REPORT_LABEL_COLLISION") { setRefused(COLLISION); notify(COLLISION, "bad"); return; }
      notifyProblem(r.problem, "The name was not saved");
      return;
    }
    notify(`Saved: ${String(r.data.effective ?? "")}`);
    setReasons((all) => ({ ...all, [code]: "" }));
    go(BASE);
  }

  async function saveCategories(personId: string, had: string[]) {
    const chosen = (cats[personId] ?? "").split(",").filter(Boolean);
    let clear = false;
    if (!chosen.length && had.length) {
      if (!window.confirm("Remove every restriction? This officer will see all categories.")) return;
      clear = true;
    }
    const r = await put(`/officers/${encodeURIComponent(personId)}/categories`, { categories: chosen, reason: (why[personId] ?? "").trim(), clear });
    if (!r.ok) { notifyProblem(r.problem, "The categories were not saved"); return; }
    notify(chosen.length ? "Categories saved" : "Restriction removed");
    setWhy((all) => ({ ...all, [personId]: "" }));
    go(BASE);
  }

  return (
    <>
      <Panel title="Report names" right="how the income report names a category's payments">
        <PBody>
          {refused ? <div role="alert"><Note kind="bad" title="Name refused">{refused}</Note></div> : null}
          <div className="sub2" style={{ marginBottom: 8 }}>
            A category is named on the report by its report name, in capitals and without codes; left empty it reads its own name in the portal. A change is recorded with its reason.
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="tbl tbl--data">
              <thead><tr><th scope="col">Category</th><th scope="col">Name in the portal</th><th scope="col">Name on the report</th><th scope="col">Reads on the report as</th><th scope="col">Reason</th><th scope="col" /></tr></thead>
              <tbody>
                {view.labels.map((l) => {
                  const changed = (names[l.code] ?? "").trim() !== (l.reportLabel ?? "");
                  return (
                    <tr key={l.code}>
                      <td><b>{l.label}</b><div className="sub2">{l.code}{l.active ? "" : " · not in use"}</div></td>
                      <td className="sub2">{l.label}</td>
                      <td><input className="ctl" aria-label={`Name on the report for ${l.label}`} value={names[l.code] ?? ""} maxLength={80} onChange={(e) => setNames({ ...names, [l.code]: e.target.value })} /></td>
                      <td className="sub2">{l.effective}</td>
                      <td><input className="ctl" aria-label={`Reason for ${l.label}`} value={reasons[l.code] ?? ""} maxLength={300} onChange={(e) => setReasons({ ...reasons, [l.code]: e.target.value })} placeholder="Why" /></td>
                      <td><Btn kind="ghost" disabled={!changed || !reasonOk(reasons[l.code])} onClick={() => saveName(l.code)}>Save</Btn></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </PBody>
      </Panel>

      {view.canGrant ? (
        <Panel title="Categories for Students Account Officers" right="the Bursar's alone">
          <PBody>
            <div className="sub2" style={{ marginBottom: 8 }}>
              This narrows the officer&apos;s Payment enquiry, Outstanding payments and Income report only. The officer&apos;s other finance screens (Payments query, Financial analytics,
              Master report) still show every category. No category assigned means every category. &lsquo;Old-portal and unclassified payments&rsquo; is the category OTHER.
            </div>
            {view.officers.length ? (
              <div style={{ overflowX: "auto" }}>
                <table className="tbl tbl--data">
                  <thead><tr><th scope="col">Officer</th><th scope="col">Categories read</th><th scope="col">Reason</th><th scope="col" /></tr></thead>
                  <tbody>
                    {view.officers.map((o) => {
                      const now = (cats[o.personId] ?? "").split(",").filter(Boolean).sort().join(",");
                      const was = [...o.categories].sort().join(",");
                      return (
                        <tr key={o.personId}>
                          <td><b>{o.name}</b><div className="sub2">{o.staffNumber ?? ""}</div></td>
                          <td style={{ minWidth: 260 }}>
                            <Many id={`ic-${o.personId}`} label={`Categories for ${o.name}`} all="Every category" value={cats[o.personId] ?? ""} onChange={(v) => setCats({ ...cats, [o.personId]: v })}
                              options={view.categories.map((c) => ({ value: c.code, label: c.label }))} />
                          </td>
                          <td><input className="ctl" aria-label={`Reason for ${o.name}`} value={why[o.personId] ?? ""} maxLength={300} onChange={(e) => setWhy({ ...why, [o.personId]: e.target.value })} placeholder="Why" /></td>
                          <td><Btn kind="ghost" disabled={now === was || !reasonOk(why[o.personId])} onClick={() => saveCategories(o.personId, o.categories)}>Save</Btn></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <div className="sub2">No Students Account Officer holds the office at present.</div>}
          </PBody>
        </Panel>
      ) : null}
    </>
  );
}
