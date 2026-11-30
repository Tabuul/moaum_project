import { api } from "@/lib/api";
import { Note } from "@/components/proto/ui";
import { ProblemNotice } from "@/components/ProblemNotice";
import { narrowed, previewTimeoutWords, type DeskFilters, type DeskMay, type Preview } from "@/lib/carry-reconcile";
import { PreviewPanel } from "./PreviewPanel";

/** the longest the desk waits for the list (V791 round 1, P17): under the API's 90 s read limit and the load balancer's 120 s, so a read
 *  that cannot finish says so on the desk rather than leaving the page to hang */
const PREVIEW_MS = 85_000;

/** V791 round 1 (P17): the desk's list for the scope, read on the server and streamed into the desk behind a Suspense boundary — the
 *  filters and the batches are shown at once and never wait for it. A read cut off by a time limit asks for a narrower scope. */
export async function PreviewPart({ query, filters, may }: { query: string; filters: DeskFilters; may: DeskMay }) {
  const preview = await api<Preview>(`/api/v1/carry-over-reconciliation/preview?${query}`, { timeoutMs: PREVIEW_MS });
  if (!preview.ok) {
    const late = previewTimeoutWords(preview.problem, filters);
    return late ? <Note kind="bad" title={late.title}>{late.words}</Note> : <ProblemNotice problem={preview.problem} />;
  }
  return <PreviewPanel filters={filters} preview={preview.data} may={{ ...may, ...(preview.data.may ?? {}) }} />;
}

/** what the desk shows while the list is read */
export function PreviewWaiting({ filters }: { filters: DeskFilters }) {
  return (
    <Note kind="info" title="Reading the list…">
      {filters.mode === "REVIEW"
        ? "The owed courses to review are read student by student: a department can take a minute or more. The batches below are already shown."
        : narrowed(filters) ? "Reading every carry-over of the scope against the record. The batches below are already shown."
          : "Reading every carry-over of the whole session against the record: this can take a minute or more. The batches below are already shown."}
    </Note>
  );
}
