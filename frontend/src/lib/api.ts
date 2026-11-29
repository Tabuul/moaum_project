import "server-only";
import { cookies, headers as incoming } from "next/headers";
import { OFFICE_COOKIE } from "./offices";
import { sessionToken } from "./session";
import { reasonHeader } from "./reason";
import { exchange } from "./api-problems";

/**
 * The server side of the BFF (ARC §8): pages and route handlers call the API
 * from here, on the server, with a token the browser never sees.
 *
 * Until Keycloak is wired, the token comes from PORTAL_API_TOKEN — a token
 * minted against the API's development secret — and the acting office from
 * PORTAL_ACTIVE_OFFICE. Both are server-side environment variables.
 */

export const API_URL = (process.env.PORTAL_API_URL ?? "http://localhost:8081").replace(/\/$/, "");

/** RFC 9457 problem details, as the API renders them. */
export interface Problem {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  instance?: string;
  code?: string;
  correlationId?: string;
  remedy?: { message: string; office: string };
  violations?: { field: string; code: string; message: string }[];
}

export type ApiResult<T> = { ok: true; data: T; status: number } | { ok: false; problem: Problem };

export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Overrides PORTAL_ACTIVE_OFFICE for this call. */
  office?: string;
  /** Sent as X-Reason and recorded in the audit trail. */
  reason?: string;
  /** Sent as X-Correlation-Id; echoed back and generated when absent. */
  correlationId?: string;
  /** V441: a public door read as the public reads it — no session token, no acting office, even when the browser holds a (possibly ended) session */
  anonymous?: boolean;
  /** Give up on the call after this many milliseconds, answering a problem (API_TIMEOUT) instead of waiting for ever. A page that
   *  waits on several reads before it sends anything sets it, so one slow read costs that read and not the page. None by default:
   *  an upload or an export may take as long as it takes. */
  timeoutMs?: number;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = options.anonymous ? null : await sessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let office = options.anonymous ? null : (options.office ?? null);
  if (!office && !options.anonymous) {
    try {
      office = (await cookies()).get(OFFICE_COOKIE)?.value ?? null;
    } catch {
      office = null;
    }
  }
  office = office ?? (options.anonymous ? null : process.env.PORTAL_ACTIVE_OFFICE ?? null);
  if (office) headers["X-Active-Office"] = office;
  if (options.reason) headers["X-Reason"] = reasonHeader(options.reason);
  if (options.correlationId) headers["X-Correlation-Id"] = options.correlationId;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  /* V359: the X-Forwarded-For the edge wrote for the person, passed on — the API counts a public door's limit (a
     verification page, a look-up) against the person; without it every visitor would be the portal itself */
  try {
    const fwd = (await incoming()).get("x-forwarded-for");
    if (fwd) headers["X-Forwarded-For"] = fwd;
  } catch {
    /* outside a request: nothing to pass on */
  }

  /* the exchange with the API: the time limit, and an answer that does not arrive whole, are problems the page can show (see
     api-problems), never an exception that takes the whole page down with it */
  const method = options.method ?? "GET";
  const ex = await exchange(
    fetch,
    `${API_URL}${path}`,
    { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body), cache: "no-store" },
    path,
    method,
    options.timeoutMs,
  );
  if (ex.kind === "problem") {
    return { ok: false, problem: ex.problem };
  }
  if (ex.kind === "unreachable") {
    return {
      ok: false,
      problem: {
        status: 503,
        title: "The portal API is not reachable",
        detail: `${API_URL}: ${ex.error instanceof Error ? ex.error.message : String(ex.error)}`,
        code: "API_UNREACHABLE",
        remedy: { message: "Start the API (api/: ./mvnw spring-boot:run) or set PORTAL_API_URL.", office: "Directorate of ICT" },
      },
    };
  }
  const { response, text } = ex;
  const json = text ? safeJson(text) : null;
  if (response.ok) {
    // a 2xx whose body is there but is not JSON (a response cut short, a proxy page) is a problem, never null data
    if (text.trim() !== "" && json === null) {
      return { ok: false, problem: { status: 502, title: "The portal API answered with an unreadable body", detail: `${API_URL}${path}: ${text.slice(0, 160)}`, remedy: { message: "Reload; if it persists the API is restarting or its answer was cut short.", office: "Directorate of ICT" } } };
    }
    return { ok: true, data: json as T, status: response.status };
  }
  const problem: Problem =
    json && typeof json === "object" && "status" in (json as object)
      ? (json as Problem)
      : fallbackProblem(response.status, response.statusText, text);
  if (response.status === 401 && !token) {
    problem.remedy = problem.remedy ?? {
      message: "Sign in again.",
      office: "Directorate of ICT",
    };
  }
  return { ok: false, problem };
}

/**
 * A readable problem when the API answers with no problem body. This happens on a bare
 * 403/401 from the security layer, and on HTTP/2 (Railway) `statusText` is empty — so
 * without this the screen showed a blank red box. Give each status its own words.
 */
function fallbackProblem(status: number, statusText: string, text: string): Problem {
  const detail = text.slice(0, 500).trim() || undefined;
  switch (status) {
    case 401:
      return {
        status, title: "You are not signed in",
        detail: detail ?? "Your session has ended.",
        remedy: { message: "Sign in again.", office: "Directorate of ICT" },
      };
    case 403:
      return {
        status, title: "You don’t have access to this screen",
        detail: detail ?? "The office you are signed in as is not permitted to open this screen.",
        remedy: { message: "Switch to an office that owns this screen with the office selector, top left — or ask for access.", office: "Directorate of ICT" },
      };
    case 404:
      return { status, title: "Not found", detail: detail ?? "There is nothing at this address." };
    case 502:
    case 503:
    case 504:
      return {
        status, title: "The portal API is not answering",
        detail: detail ?? "The service is briefly unavailable.",
        remedy: { message: "Try again in a moment.", office: "Directorate of ICT" },
      };
    default:
      return { status, title: statusText.trim() || `The request was refused (${status})`, detail };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
