"use client";

/** V800: the Postgraduate School's settings for its offer letter (the CONFIRMATION OF OFFER OF ADMISSION an applicant prints once the
 *  acceptance fee is confirmed): who signs it — the name and the title printed under it, a new version of the letter's template — and
 *  the signature printed above the name (a PNG or JPEG of at most 1 MB, replaced as a new version or removed; the audit trail keeps
 *  each). Every postgraduate offer letter is drawn with these whenever it is opened, the letters of applicants who accepted earlier
 *  included. The School (the Dean's and the Secretary's offices) and the offices that keep the document templates change them; the
 *  letter's notes are the Registry's, on Document settings. */
import { useRef, useState } from "react";
import type { Problem } from "@/lib/api";
import { callDocs, dayOf } from "@/lib/documents";
import { bytesBase64, signatureFileProblem } from "@/lib/letter-signature";
import { ProblemNotice } from "@/components/ProblemNotice";
import { notify } from "@/components/proto/Toast";
import { Btn, Note, PageHead, Panel, PBody, Pil } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";

export interface PgOfferSettings {
  template: { version: number; title: string; subtitle: string | null; signatoryName: string; signatoryTitle: string; notes: string | null; inForceSince: string | null };
  signature: { name: string; hasSignature: boolean; version?: number | null; setAt?: string | null; setByName?: string | null; signatureUrl?: string | null; kinds?: string[] };
  /** false when the signatory also signs another of the University's documents: that signature is the Registry's to change */
  schoolMayChangeSignature: boolean;
}

/** the offices that change these settings, as the API's KEEPERS */
const KEEPERS = ["pgschool", "pgsecretary", "registrar", "dregistrar", "academic", "super"];
const SCHOOL = ["pgschool", "pgsecretary"];

/** who uploaded it and when, as one line */
const setLine = (s: PgOfferSettings["signature"]) =>
  [s.version ? `Version ${s.version}` : null, s.setAt ? `uploaded ${dayOf(s.setAt)}` : null, s.setByName ? `by ${s.setByName}` : null].filter(Boolean).join(", ");

export function PgOfferLetterSettings({ initial, office }: { initial: PgOfferSettings; office: string | null }) {
  const [data, setData] = useState<PgOfferSettings>(initial);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [act, setAct] = useState<"signatory" | "upload" | "remove" | null>(null);
  const [form, setForm] = useState<{ name: string; title: string } | null>(null);
  const [removing, setRemoving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const busy = act !== null;

  const t = data.template;
  const sig = data.signature;
  const may = !!office && KEEPERS.includes(office);
  // a School office changes the signature only of a signatory no other document names (the database holds the same rule)
  const mayChangeSignature = may && (!SCHOOL.includes(office ?? "") || data.schoolMayChangeSignature);

  async function saveSignatory() {
    if (!form) return;
    setProblem(null);
    setAct("signatory");
    try {
      const x = await callDocs<PgOfferSettings>("PUT", "/pg/offer-letter/signatory", { name: form.name, title: form.title }, `The postgraduate offer letter signed by ${form.name.trim()}`);
      if (!x.ok) { setProblem(x.problem); return; }
      const changed = x.data.template.version !== t.version;
      setData(x.data); setForm(null);
      notify(changed ? `Saved: every postgraduate offer letter is now signed by ${x.data.template.signatoryName}` : "Nothing changed: the letter already names this signatory");
    } finally { setAct(null); }
  }

  async function upload(f: File) {
    setNote(null); setProblem(null);
    const bad = signatureFileProblem(f, new Uint8Array(await f.slice(0, 8).arrayBuffer()));
    if (bad) { setNote(bad); return; }
    setAct("upload");
    try {
      const contentBase64 = bytesBase64(new Uint8Array(await f.arrayBuffer()));
      const x = await callDocs<PgOfferSettings>("PUT", "/pg/offer-letter/signature", { name: t.signatoryName, filename: f.name, contentBase64 },
        `The signature of ${t.signatoryName} on the postgraduate offer letter ${sig.hasSignature ? "replaced" : "uploaded"}`);
      if (!x.ok) { setProblem(x.problem); return; }
      setData(x.data);
      notify(`Signature ${sig.hasSignature ? "replaced" : "saved"}: every postgraduate offer letter prints it above ${t.signatoryName}`);
    } finally { setAct(null); }
  }

  async function remove() {
    setNote(null); setProblem(null);
    setAct("remove");
    try {
      const x = await callDocs<PgOfferSettings>("DELETE", `/pg/offer-letter/signature?name=${encodeURIComponent(t.signatoryName)}`, undefined,
        `The signature of ${t.signatoryName} removed from the postgraduate offer letter`);
      setRemoving(false);
      if (!x.ok) { setProblem(x.problem); return; }
      setData(x.data);
      notify(`Signature removed: the offer letters leave the space above ${t.signatoryName} for a hand signature`);
    } finally { setAct(null); }
  }

  return (
    <>
      <PageHead description="Who signs the confirmation of offer of admission that postgraduate applicants print once their acceptance fee is confirmed. Every offer letter is drawn with these settings when it is opened, including letters of applicants who accepted earlier." />
      {!may ? <Note kind="info" title="You are reading these settings">The Postgraduate School, the Registry and the Academic Office change them.</Note> : null}
      {/* a refusal of the signatory's change is said inside its dialog, which covers the page */}
      {problem && !form ? <ProblemNotice problem={problem} /> : null}

      <Panel title="Signatory" right={<span className="sub2">Template version {t.version}{t.inForceSince ? `, in force since ${dayOf(t.inForceSince)}` : ""}</span>}>
        <PBody>
          <div className="b600">{t.signatoryName}</div>
          <div className="sub2">{t.signatoryTitle}</div>
          {may ? (
            <div className="row mt-2" style={{ gap: "var(--s-2)" }}>
              <Btn kind="secondary" disabled={busy} onClick={() => { setProblem(null); setForm({ name: t.signatoryName, title: t.signatoryTitle }); }}>Change the signatory</Btn>
            </div>
          ) : null}
          <div className="sub2 mt-2">The name and title are printed under the signature on the letter. A new signatory needs their own signature: upload it below once the name is saved.</div>
        </PBody>
      </Panel>

      <Panel title="Signature" right={sig.hasSignature ? <Pil kind="ok">Uploaded · version {sig.version ?? 1}</Pil> : <Pil kind="warn">No signature</Pil>}>
        <PBody>
          <div className="row row--top" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
            <div style={{ width: 300, maxWidth: "100%", minHeight: 110, padding: 8, border: "1px solid var(--line)", borderRadius: 8, background: "#fff", display: "grid", placeItems: "center", textAlign: "center" }}>
              {sig.hasSignature && sig.signatureUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img key={sig.signatureUrl} src={`/api/bff${sig.signatureUrl}${sig.signatureUrl.includes("?") ? "&" : "?"}format=jpeg`} alt={`Signature of ${t.signatoryName}`} style={{ maxWidth: "100%", maxHeight: 94, objectFit: "contain" }} />
                : <span className="sub2">No signature uploaded: the letter leaves the space above the name for a hand signature</span>}
            </div>
            <div className="grow" style={{ minWidth: 260 }}>
              <div>Printed above <strong>{t.signatoryName}</strong> on every postgraduate offer letter.</div>
              {mayChangeSignature ? (
                <>
                  <div className="row mt-2" style={{ gap: "var(--s-2)", flexWrap: "wrap" }}>
                    <Btn kind="primary" disabled={busy} busy={act === "upload"} busyLabel="Saving the signature…" onClick={() => file.current?.click()}>{sig.hasSignature ? "Replace the signature" : "Upload a signature"}</Btn>
                    {sig.hasSignature ? <Btn kind="ghost" disabled={busy} onClick={() => setRemoving(true)}>Remove the signature</Btn> : null}
                    <input ref={file} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
                  </div>
                  <div className="sub2 mt-1">A PNG or JPEG of at most 1 MB, cropped close to the ink. At least 300 pixels wide fills the space; a smaller scan prints smaller. A transparent PNG prints best.</div>
                </>
              ) : may ? (
                <div className="sub2 mt-2">{t.signatoryName} also signs another of the University&apos;s documents, so the Registry keeps this signature: the Registrar, the Deputy Registrar or the Academic Office uploads it here, on this page.</div>
              ) : null}
              {sig.hasSignature ? <div className="sub2 mt-1">{setLine(sig)}</div> : null}
              {note ? <div className="sub2 mt-1" role="alert" style={{ color: "var(--red-ink)" }}>{note}</div> : null}
            </div>
          </div>
        </PBody>
      </Panel>

      {form ? (
        <Modal title="Change the signatory" onClose={() => { if (!busy) setForm(null); }}
          foot={<><Btn kind="ghost" disabled={busy} onClick={() => setForm(null)}>Cancel</Btn><Btn kind="primary" disabled={busy || !form.name.trim() || !form.title.trim()} busy={act === "signatory"} busyLabel="Saving…" onClick={() => void saveSignatory()}>Save</Btn></>}>
          {problem ? <div className="mb-2"><ProblemNotice problem={problem} /></div> : null}
          <div className="grid" style={{ gap: "var(--s-2)" }}>
            <Field id="pgs-name" label="Name" required hint="As it is printed on the letter, for example Ajuma Isaac Ugbabe"><input id="pgs-name" className="ctl" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field id="pgs-title" label="Title" required hint="Printed under the name, for example Secretary, Postgraduate School"><input id="pgs-title" className="ctl" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          </div>
          <p className="sub2 mt-1">Every offer letter is signed by the new name from the moment it is saved, including letters of applicants who accepted earlier. A signature uploaded for {t.signatoryName} is not printed above a different name.</p>
        </Modal>
      ) : null}

      {removing ? (
        <Modal title="Remove the signature?" onClose={() => { if (!busy) setRemoving(false); }}
          foot={<><Btn kind="ghost" disabled={busy} onClick={() => setRemoving(false)}>Keep it</Btn><Btn kind="urgent" disabled={busy} busy={act === "remove"} busyLabel="Removing…" onClick={() => void remove()}>Remove the signature</Btn></>}>
          <p>The signature of <strong>{t.signatoryName}</strong> stops printing on every postgraduate offer letter, including letters already printed when they are opened again. The space above the name is left for a hand signature.</p>
          <p className="sub2 mt-1">The removal is kept on the audit trail. A signature can be uploaded again at any time.</p>
        </Modal>
      ) : null}
    </>
  );
}
