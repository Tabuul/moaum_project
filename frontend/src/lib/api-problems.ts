/*
 * The problems lib/api.ts answers with when the API cannot be read at all — it did not answer in time, or its answer was cut short.
 * Kept in a module of their own (no server-only import) so they are tested without a request: a page that waits on the API
 * must never be left waiting, nor thrown out of, by a slow or a cut answer.
 */
import type { Problem } from "./api";

const ICT = "Directorate of ICT";

/** a fetch or a body read that was stopped by its time limit or by an abort */
export function isTimeout(error: unknown): boolean {
  const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : "";
  return name === "TimeoutError" || name === "AbortError";
}

/** the API did not answer within the time the caller allowed it; for a change that was already sent, whether it was recorded is
 *  not known, and the person is told to look before doing it again */
export function timeoutProblem(path: string, ms: number, method = "GET"): Problem {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return {
    status: 504,
    title: "The portal API took too long to answer",
    detail: `${path} did not answer within ${seconds} seconds.`,
    code: "API_TIMEOUT",
    remedy: {
      message: method !== "GET"
        ? "Look at the record before doing it again: the change may have been saved."
        : "Reload to try again. If it keeps happening, tell the Directorate of ICT the time and the page.",
      office: ICT,
    },
  };
}

/** the API began to answer and the answer did not arrive whole (a restart, a dropped connection); for a change, whether it was
 *  recorded is not known, and the person is told to look before doing it again */
export function cutShortProblem(path: string, method: string, error: unknown): Problem {
  const change = method !== "GET";
  return {
    status: 502,
    title: "The portal API's answer was cut short",
    detail: `${path}: ${error instanceof Error ? error.message : String(error)}`,
    code: "API_ANSWER_CUT",
    remedy: {
      message: change
        ? "Look at the record before doing it again: the change may have been saved."
        : "Reload to try again; if it persists the API is restarting.",
      office: ICT,
    },
  };
}

/** a problem that says the API could not be read now, not that the person may not read it: shown as "not read just now", and
 *  worth a reload */
export function isUnavailable(problem: Problem): boolean {
  return problem.status === 502 || problem.status === 503 || problem.status === 504 || problem.code === "API_TIMEOUT" || problem.code === "API_UNREACHABLE";
}

/** what one exchange with the API came to: its answer whole, a problem (the time limit, an answer cut short), or no answer at all
 *  (the API could not be reached) */
export type Exchange =
  | { kind: "answer"; response: Response; text: string }
  | { kind: "problem"; problem: Problem }
  | { kind: "unreachable"; error: unknown };

/**
 * One request and the reading of its whole answer, with an optional time limit that covers both (an answer that begins and then
 * stalls is as late as one that never begins). It never throws: a page that waits on the API is left with a problem to show, not
 * with an exception that takes the page down — which a body cut short by a restarting API used to do. `doFetch` is the platform's
 * fetch, passed in so the three outcomes are tested without a network.
 */
export async function exchange(
  doFetch: (url: string, init: RequestInit) => Promise<Response>,
  url: string,
  init: RequestInit,
  path: string,
  method: string,
  timeoutMs: number | undefined,
): Promise<Exchange> {
  const limit = timeoutMs !== undefined && timeoutMs > 0 ? timeoutMs : null;
  let response: Response;
  try {
    response = await doFetch(url, limit === null ? init : { ...init, signal: AbortSignal.timeout(limit) });
  } catch (error) {
    if (limit !== null && isTimeout(error)) return { kind: "problem", problem: timeoutProblem(path, limit, method) };
    return { kind: "unreachable", error };
  }
  try {
    return { kind: "answer", response, text: await response.text() };
  } catch (error) {
    return { kind: "problem", problem: limit !== null && isTimeout(error) ? timeoutProblem(path, limit, method) : cutShortProblem(path, method, error) };
  }
}
