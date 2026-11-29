/*
 * A tab left open across an update of the portal still holds the old build's page of scripts; the next screen it opens asks for
 * a script file the new build does not have, and the page fails with a load error that no reload of the data can mend — only a
 * reload of the page does. The error screens (app/error.tsx, app/global-error.tsx) tell that failure from any other and reload
 * the page once on their own.
 */

/** an error that says a script (a chunk) of the page could not be loaded, whatever the browser calls it */
export function isChunkLoadError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { name?: unknown; message?: unknown };
  if (e.name === "ChunkLoadError") return true;
  const message = typeof e.message === "string" ? e.message : "";
  return /Loading (CSS )?chunk [^ ]+ failed|Failed to load chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(message);
}

/** the sessionStorage slot that remembers when the page was last reloaded for this */
export const RELOAD_KEY = "moaum.chunk-reload-at";

/** the reload that mends a stale tab is taken once a minute at most: a missing script that stays missing must not loop */
export const RELOAD_WINDOW_MS = 60_000;

export interface ReloadStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** whether to reload the page now for a chunk error — true once, then not again within the window; false when the browser keeps
 *  nothing (the person then reads the screen and presses the button) */
export function takeReload(store: ReloadStore | null, now: number): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(RELOAD_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < RELOAD_WINDOW_MS) return false;
    store.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
