import assert from "node:assert/strict";
import test from "node:test";
import { cutShortProblem, exchange, isTimeout, isUnavailable, timeoutProblem } from "./api-problems.ts";

test("a time limit and an abort are timeouts; any other error, and no error, are not", () => {
  assert.equal(isTimeout(new DOMException("signal timed out", "TimeoutError")), true);
  assert.equal(isTimeout(new DOMException("aborted", "AbortError")), true);
  assert.equal(isTimeout(new TypeError("fetch failed")), false);
  assert.equal(isTimeout(new Error("boom")), false);
  assert.equal(isTimeout(null), false);
  assert.equal(isTimeout(undefined), false);
  assert.equal(isTimeout("TimeoutError"), false);
});

test("the timeout problem names the read, the seconds allowed, and says how to try again", () => {
  const p = timeoutProblem("/api/v1/student/students/x/figures", 15_000);
  assert.equal(p.status, 504);
  assert.equal(p.code, "API_TIMEOUT");
  assert.match(p.detail ?? "", /\/api\/v1\/student\/students\/x\/figures did not answer within 15 seconds/);
  assert.match(p.remedy?.message ?? "", /Reload/);
  // never "0 seconds"
  assert.match(timeoutProblem("/p", 200).detail ?? "", /within 1 seconds/);
  // a change already sent: look before doing it again
  assert.match(timeoutProblem("/p", 15_000, "PUT").remedy?.message ?? "", /may have been saved/);
  assert.match(p.remedy?.message ?? "", /Reload to try again/);
});

test("a cut answer is a problem, and for a change it says to look before doing it again", () => {
  const read = cutShortProblem("/p", "GET", new Error("terminated"));
  assert.equal(read.status, 502);
  assert.equal(read.code, "API_ANSWER_CUT");
  assert.match(read.detail ?? "", /terminated/);
  assert.match(read.remedy?.message ?? "", /Reload to try again/);
  const change = cutShortProblem("/p", "POST", "reset");
  assert.match(change.remedy?.message ?? "", /may have been saved/);
  assert.match(change.detail ?? "", /reset/);
});

test("a problem that says the API could not be read is unavailable; a refusal of the person is not", () => {
  for (const status of [502, 503, 504]) assert.equal(isUnavailable({ status }), true, String(status));
  assert.equal(isUnavailable({ status: 200, code: "API_TIMEOUT" }), true);
  assert.equal(isUnavailable({ status: 500, code: "API_UNREACHABLE" }), true);
  for (const status of [400, 401, 403, 404, 409, 422, 500]) assert.equal(isUnavailable({ status }), false, String(status));
});

/* ── exchange: the request and the reading of its whole answer, in the three ways it can end ── */

const answer = (text: string, reject?: unknown) => ({ text: async () => { if (reject) throw reject; return text; } }) as unknown as Response;
const timeout = () => new DOMException("The operation was aborted due to timeout", "TimeoutError");

test("an answer that arrives whole is given back with its text, and no time limit means no signal", async () => {
  let seen: RequestInit | undefined;
  const ex = await exchange(async (_url, init) => { seen = init; return answer('{"a":1}'); }, "http://api/x", { method: "GET" }, "/x", "GET", undefined);
  assert.equal(ex.kind, "answer");
  if (ex.kind === "answer") assert.equal(ex.text, '{"a":1}');
  assert.equal(seen?.signal, undefined);
  assert.equal((await exchange(async () => answer("{}"), "u", {}, "/x", "GET", 0)).kind, "answer");
});

test("with a time limit the request carries a signal that fires", async () => {
  let signal: AbortSignal | undefined | null;
  const ex = await exchange(async (_url, init) => { signal = init.signal; return answer("{}"); }, "u", {}, "/x", "GET", 5_000);
  assert.equal(ex.kind, "answer");
  assert.ok(signal instanceof AbortSignal);
});

test("a request that does not answer within its limit is a timeout problem, not a hang and not an exception", async () => {
  // the request holds the event loop open until the limit aborts it, as a real request holds its socket: AbortSignal.timeout's own
  // timer does not keep the process alive, and a test with nothing else pending is ended by the runner before the limit passes
  const hangs = (_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
    const hold = setTimeout(() => {}, 10_000);
    init.signal?.addEventListener("abort", () => { clearTimeout(hold); reject(init.signal?.reason); });
  });
  const started = Date.now();
  const ex = await exchange(hangs, "u", {}, "/api/v1/slow", "GET", 40);
  assert.ok(Date.now() - started < 2_000);
  assert.equal(ex.kind, "problem");
  if (ex.kind === "problem") {
    assert.equal(ex.problem.code, "API_TIMEOUT");
    assert.equal(ex.problem.status, 504);
    assert.match(ex.problem.remedy?.message ?? "", /Reload to try again/);
  }
  // a change that was sent is told apart
  const change = await exchange(hangs, "u", {}, "/api/v1/slow", "POST", 40);
  assert.equal(change.kind === "problem" && /may have been saved/.test(change.problem.remedy?.message ?? ""), true);
});

test("a timeout on a call with no limit is the API not being reached, as any other failed fetch", async () => {
  const ex = await exchange(async () => { throw timeout(); }, "u", {}, "/x", "GET", undefined);
  assert.equal(ex.kind, "unreachable");
  const refused = await exchange(async () => { throw new TypeError("fetch failed"); }, "u", {}, "/x", "GET", 5_000);
  assert.equal(refused.kind, "unreachable");
  if (refused.kind === "unreachable") assert.match(String((refused.error as Error).message), /fetch failed/);
});

test("an answer that begins and is cut short is a problem the page can show, never an exception", async () => {
  const cut = await exchange(async () => answer("", new TypeError("terminated")), "u", {}, "/x", "GET", undefined);
  assert.equal(cut.kind, "problem");
  if (cut.kind === "problem") {
    assert.equal(cut.problem.code, "API_ANSWER_CUT");
    assert.equal(cut.problem.status, 502);
  }
  // the same for a change, which says so
  const changeCut = await exchange(async () => answer("", new TypeError("terminated")), "u", {}, "/x", "DELETE", 5_000);
  assert.equal(changeCut.kind === "problem" && /may have been saved/.test(changeCut.problem.remedy?.message ?? ""), true);
  // the limit reached while the body is read is a timeout
  const late = await exchange(async () => answer("", timeout()), "u", {}, "/x", "GET", 5_000);
  assert.equal(late.kind === "problem" && late.problem.code === "API_TIMEOUT", true);
});
