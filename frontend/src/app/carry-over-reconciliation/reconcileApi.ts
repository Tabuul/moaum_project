import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { dispositionName } from "@/lib/summer";
import type { Batches } from "@/lib/carry-reconcile";

/** V791: the carry-over reconciliation desk's requests from the browser, through the BFF — an act with the reason the audit trail
 *  keeps, and the preview's CSV the API makes (and records on the export log itself). A refusal comes back as the server's problem. */

export const BASE = "/carry-over-reconciliation";

export type Answer<T> = { ok: true; data: T } | { ok: false; problem: Problem };

const problemOf = (r: Response, j: unknown): Problem => (j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText || "That did not go through" });
const unreachable: Problem = { status: 0, title: "The portal could not be reached", detail: "Check the connection and try again." };

/** an act: POST with a reason the audit trail keeps */
export async function post<T>(path: string, body: unknown, reason: string): Promise<Answer<T>> {
  try {
    const r = await fetch(`/api/bff/api/v1${BASE}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(reason) }, body: JSON.stringify(body ?? {}),
    });
    const j = await r.json().catch(() => null);
    return r.ok ? { ok: true, data: (j ?? {}) as T } : { ok: false, problem: problemOf(r, j) };
  } catch {
    return { ok: false, problem: unreachable };
  }
}

/** V791 round 1 (P17): the desk's batches read again after an act, from the browser — never the list of the scope */
export async function readBatches(limit = 50): Promise<Answer<Batches>> {
  try {
    const r = await fetch(`/api/bff/api/v1${BASE}/batches?limit=${limit}`, { cache: "no-store" });
    const j = await r.json().catch(() => null);
    return r.ok && j && typeof j === "object" ? { ok: true, data: { ...(j as Batches), rows: Array.isArray((j as Batches).rows) ? (j as Batches).rows : [] } } : { ok: false, problem: problemOf(r, j) };
  } catch {
    return { ok: false, problem: unreachable };
  }
}

/** the preview's CSV for the scope and mode, saved under the name the API gives it; null when saved, else the refusal */
export async function saveCsv(query: string, fallbackName: string, reason: string): Promise<Problem | null> {
  try {
    const r = await fetch(`/api/bff/api/v1${BASE}/preview?${query}${query ? "&" : ""}format=csv`, { headers: { "X-Reason": reasonHeader(reason) }, cache: "no-store" });
    if (!r.ok) return problemOf(r, await r.json().catch(() => null));
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = dispositionName(r.headers.get("content-disposition"), fallbackName);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return null;
  } catch {
    return { status: 0, title: "The file could not be downloaded", detail: "Check the connection and try again." };
  }
}
