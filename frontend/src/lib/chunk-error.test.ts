import assert from "node:assert/strict";
import test from "node:test";
import { isChunkLoadError, RELOAD_KEY, RELOAD_WINDOW_MS, takeReload, type ReloadStore } from "./chunk-error.ts";

test("a script of the page that could not be loaded is told from any other error, whatever the browser calls it", () => {
  assert.equal(isChunkLoadError(Object.assign(new Error("x"), { name: "ChunkLoadError" })), true);
  assert.equal(isChunkLoadError(new Error("Loading chunk 417 failed.\n(error: https://portal.moaum.edu.ng/_next/static/chunks/417.js)")), true);
  assert.equal(isChunkLoadError(new Error("Loading CSS chunk 12 failed.")), true);
  assert.equal(isChunkLoadError(new Error("Failed to load chunk /_next/static/chunks/app/students/page.js from module 123")), true);
  assert.equal(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/_next/static/chunks/a.js")), true);
  assert.equal(isChunkLoadError(new Error("error loading dynamically imported module")), true);
  assert.equal(isChunkLoadError(new TypeError("Importing a module script failed.")), true);
  // any other failure
  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'fees')")), false);
  assert.equal(isChunkLoadError(new Error("A server error occurred")), false);
  assert.equal(isChunkLoadError(null), false);
  assert.equal(isChunkLoadError(undefined), false);
  assert.equal(isChunkLoadError("Loading chunk 1 failed"), false);
});

function memory(): ReloadStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

test("the page is reloaded once for a missing script, then not again within the minute, then again after it", () => {
  const store = memory();
  assert.equal(takeReload(store, 1_000_000), true);
  assert.equal(store.data.get(RELOAD_KEY), "1000000");
  assert.equal(takeReload(store, 1_000_000 + 1), false);
  assert.equal(takeReload(store, 1_000_000 + RELOAD_WINDOW_MS - 1), false);
  assert.equal(takeReload(store, 1_000_000 + RELOAD_WINDOW_MS), true);
});

test("a script that stays missing never loops: the second failure is left on the screen", () => {
  const store = memory();
  let reloads = 0;
  for (let t = 0; t < 10; t++) if (takeReload(store, 5_000_000 + t * 1_000)) reloads++;
  assert.equal(reloads, 1);
});

test("a browser that keeps nothing, or refuses to, reloads nothing on its own", () => {
  assert.equal(takeReload(null, 1), false);
  const refusing: ReloadStore = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
  assert.equal(takeReload(refusing, 1), false);
  const garbled = memory();
  garbled.data.set(RELOAD_KEY, "not a number");
  assert.equal(takeReload(garbled, 10), true);
});
