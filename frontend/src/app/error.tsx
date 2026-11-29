"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Btn, Note } from "@/components/proto/ui";
import { isChunkLoadError, takeReload } from "@/lib/chunk-error";

/*
 * What a person sees when a screen fails while it is being shown — instead of the framework's bare "This page couldn't load",
 * which says nothing of why, offers no way to try again beside a reload, and carries no code to quote.
 *
 * Two failures are told apart: a tab left open across an update of the portal, whose next screen asks for a script the new build
 * no longer has (only a reload of the page mends it, and it is done once on its own), and any other (a try again re-reads the
 * screen). The details are there for the Directorate of ICT, not in the person's way.
 */
function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export default function ErrorScreen({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  /** re-reads the screen (Next 16.3); reset clears the error without re-reading */
  retry?: () => void;
  reset: () => void;
}) {
  const stale = isChunkLoadError(error);
  const router = useRouter();

  useEffect(() => {
    console.error(error);
    if (stale && navigator.onLine !== false && takeReload(sessionStore(), Date.now())) {
      window.location.reload();
    }
  }, [error, stale]);

  const tryAgain = () => (retry ?? reset)();
  const back = () => {
    if (window.history.length > 1) window.history.back();
    else router.push("/");
  };

  return (
    <main style={{ maxWidth: 640, margin: "10vh auto", padding: "0 16px" }}>
      <Note
        kind="bad"
        title={stale ? "Part of this page could not be loaded" : "This page could not be shown"}
        action={
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Btn kind="primary" onClick={stale ? () => window.location.reload() : tryAgain}>{stale ? "Reload the page" : "Try again"}</Btn>
            {stale ? null : <Btn kind="secondary" onClick={() => window.location.reload()}>Reload the page</Btn>}
            <Btn kind="ghost" onClick={back}>Go back</Btn>
          </div>
        }
      >
        {stale
          ? "This usually means the portal was updated while the page was open, or the connection dropped. Reload the page; nothing you did was lost."
          : "Something went wrong while this page was being shown. Showing a page changes nothing in the record. Try again; if it keeps happening, tell the Directorate of ICT the time and the page you were opening."}
        {error.digest ? <> Quote this code: <code>{error.digest}</code>.</> : null}
        {!stale && error.message ? (
          <details className="mt-1">
            <summary className="sub2" style={{ cursor: "pointer" }}>Details for the Directorate of ICT</summary>
            <code style={{ display: "block", marginTop: 6, wordBreak: "break-word" }}>{error.message}</code>
          </details>
        ) : null}
      </Note>
    </main>
  );
}
