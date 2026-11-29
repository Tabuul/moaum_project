"use client";

import { useEffect } from "react";
import { isChunkLoadError, takeReload } from "@/lib/chunk-error";

/*
 * The last screen: an error in the root layout itself, which replaces the whole page and carries none of the portal's styles
 * (Next renders it as its own document), so it is plain, readable in a light or a dark browser, and says what to do. The
 * everyday failure screen is app/error.tsx; this one is the same words for the case that screen cannot hold.
 */
function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const CSS = `
  :root { color-scheme: light dark; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f6f7f9; color: #14202b; }
  main { max-width: 560px; margin: 12vh auto; padding: 0 16px; }
  h1 { font-size: 1.25rem; margin: 0 0 8px; }
  p { margin: 0 0 14px; line-height: 1.5; }
  button { font: inherit; padding: 8px 14px; border-radius: 6px; border: 1px solid #0b3345; background: #0b3345; color: #fff; cursor: pointer; margin-right: 8px; }
  button.plain { background: transparent; color: inherit; border-color: currentColor; }
  code { word-break: break-word; }
  @media (prefers-color-scheme: dark) { body { background: #0e161d; color: #e6edf3; } button { background: #3b7ea1; border-color: #3b7ea1; } }
`;

export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset: () => void;
}) {
  const stale = isChunkLoadError(error);

  useEffect(() => {
    console.error(error);
    if (stale && navigator.onLine !== false && takeReload(sessionStore(), Date.now())) {
      window.location.reload();
    }
  }, [error, stale]);

  return (
    <html lang="en">
      <body>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <main>
          <h1>{stale ? "Part of this page could not be loaded" : "This page could not be shown"}</h1>
          <p>
            {stale
              ? "This usually means the portal was updated while the page was open, or the connection dropped. Reload the page; nothing you did was lost."
              : "Something went wrong while this page was being shown. Showing a page changes nothing in the record. Try again; if it keeps happening, tell the Directorate of ICT the time and the page you were opening."}
            {error.digest ? <> Quote this code: <code>{error.digest}</code>.</> : null}
          </p>
          <button type="button" onClick={stale ? () => window.location.reload() : () => (retry ?? reset)()}>{stale ? "Reload the page" : "Try again"}</button>
          {stale ? null : <button type="button" className="plain" onClick={() => window.location.reload()}>Reload the page</button>}
        </main>
      </body>
    </html>
  );
}
