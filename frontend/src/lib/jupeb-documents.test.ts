import { test } from "node:test";
import assert from "node:assert/strict";
import { documentsToUpload, oldPortalDocumentsNote, type UploadableDoc } from "./jupeb-documents.ts";

const doc = (kind: string, label: string, over: Partial<UploadableDoc> = {}): UploadableDoc => ({ kind, label, filename: null, old_portal_open: true, ...over });
const five: UploadableDoc[] = [
  doc("OLEVEL_RESULT", "O'Level result — first sitting"), doc("NIN", "National Identification Number (NIN) slip"),
  doc("BIRTH_CERTIFICATE", "Birth certificate / declaration of age"), doc("PASSPORT", "Passport photograph"), doc("STATE_OF_ORIGIN", "Certificate of state of origin"),
];
const old = { legacy_source: "OLD_PORTAL", state: "STUDENT", documents: five };

test("the documents to upload are those the server opens and that have no file on record", () => {
  assert.equal(documentsToUpload(five).length, 5);
  assert.deepEqual(documentsToUpload([doc("PASSPORT", "Passport photograph", { filename: "me.jpg" }), doc("NIN", "NIN slip")]).map((d) => d.kind), ["NIN"]);
  // not open (the Office verified it, or the student is not from the old portal): nothing to ask for
  assert.equal(documentsToUpload([doc("PASSPORT", "Passport photograph", { old_portal_open: false })]).length, 0);
  assert.equal(documentsToUpload([doc("PASSPORT", "Passport photograph", { old_portal_open: undefined })]).length, 0);
  // a result still awaited is uploaded once it is released, not asked for now
  assert.equal(documentsToUpload([doc("OLEVEL_RESULT", "O'Level result — second sitting", { awaited: true })]).length, 0);
});

test("the note names every missing document, the passport photograph first, and why it matters", () => {
  const n = oldPortalDocumentsNote(old)!;
  assert.equal(n.title, "Upload your passport photograph and documents");
  assert.ok(n.text.includes("not on your record here yet: Passport photograph; O'Level result — first sitting; National Identification Number (NIN) slip; Birth certificate / declaration of age; Certificate of state of origin."));
  assert.ok(n.text.includes("identity card"));
  assert.ok(n.text.includes("JUPEB Office checks"));
});

test("with the passport on file the note asks for the rest and says nothing of the card", () => {
  const n = oldPortalDocumentsNote({ ...old, documents: five.map((d) => (d.kind === "PASSPORT" ? { ...d, filename: "p.jpg" } : d)) })!;
  assert.equal(n.title, "Upload your documents");
  assert.ok(!n.text.includes("Passport photograph"));
  assert.ok(!n.text.includes("identity card"));
});

test("no note once everything is on file, for a student of this portal, or for a withdrawn one", () => {
  assert.equal(oldPortalDocumentsNote({ ...old, documents: five.map((d) => ({ ...d, filename: "x.pdf" })) }), null);
  assert.equal(oldPortalDocumentsNote({ ...old, legacy_source: null }), null);
  assert.equal(oldPortalDocumentsNote({ ...old, state: "WITHDRAWN" }), null);
  assert.ok(oldPortalDocumentsNote({ ...old, state: "COMPLETED" }));
});
