/** V814: a JUPEB student uploaded from the old portal puts their own passport photograph and documents on file, as an applicant of this
 *  portal does, and the JUPEB Office verifies them. The server decides what may be uploaded (jupeb.old_portal_upload_open, carried on each
 *  document as old_portal_open); these only say what is still missing, in words. */

export interface UploadableDoc { kind: string; label: string; filename: string | null; old_portal_open?: boolean; awaited?: boolean }
export interface DocumentsRecord { legacy_source: string | null; state: string; documents: UploadableDoc[] }

/** the documents this student may upload and has none on file for (a result still awaited is uploaded once it is released, V803) */
export function documentsToUpload(docs: UploadableDoc[]): UploadableDoc[] {
  return docs.filter((d) => d.old_portal_open && !d.filename && !d.awaited);
}

/** the note on the student's pages: what they have not put on file, the passport photograph first (the identity card carries it);
 *  null when nothing is missing, for a student of this portal, and for a withdrawn one */
export function oldPortalDocumentsNote(c: DocumentsRecord): { title: string; text: string } | null {
  if (c.legacy_source !== "OLD_PORTAL" || c.state === "WITHDRAWN") return null;
  const due = documentsToUpload(c.documents);
  if (!due.length) return null;
  const passport = due.some((d) => d.kind === "PASSPORT");
  const list = [...due.filter((d) => d.kind === "PASSPORT"), ...due.filter((d) => d.kind !== "PASSPORT")].map((d) => d.label).join("; ");
  return {
    title: passport ? "Upload your passport photograph and documents" : "Upload your documents",
    text: `You came from the old portal, so these are not on your record here yet: ${list}. ${passport ? "Your identity card carries the passport photograph. " : ""}Upload each one on the Documents page; the JUPEB Office checks every one, as it does for every applicant.`,
  };
}
