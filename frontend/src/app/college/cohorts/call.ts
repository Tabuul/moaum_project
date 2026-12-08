/** V810: the MBBS cohort screens' one way to the API (through the BFF), each refusal as the RFC 9457 problem it is */
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import type { AssignPreview } from "@/lib/mbbs-cohorts";

export const BFF = "/api/bff/api/v1";

export type Answer<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export async function call<T>(path: string, init?: RequestInit): Promise<Answer<T>> {
  try {
    const r = await fetch(`${BFF}${path}`, { cache: "no-store", ...init });
    const j = await r.json().catch(() => null);
    if (!r.ok) return { ok: false, problem: j && typeof j === "object" && "status" in j ? (j as Problem) : { status: r.status, title: r.statusText } };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, problem: { status: 0, title: "The portal could not reach the server" } };
  }
}

/** a write: the body as JSON and the reason on the audit trail (X-Reason) as well as in the body */
export function send<T>(method: "POST" | "PUT", path: string, body: unknown, why: string): Promise<Answer<T>> {
  return call<T>(path, { method, headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(why) }, body: JSON.stringify(body) });
}

/** the server's word on assigning (or transferring) students to a cohort, before anything is done */
export function assignPreview(cohortId: string, ids: string[], transfer: boolean): Promise<Answer<AssignPreview>> {
  return call<AssignPreview>(`/college/cohorts/${encodeURIComponent(cohortId)}/assign/preview`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, transfer }),
  });
}
