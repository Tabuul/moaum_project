"use client";

/**
 * The JUPEB Office resets a candidate's portal password (7 December 2026, "add jupeb password reset to jupeb office"), as ICT
 * Support does on the JUPEB record: a one-hour link to the candidate's email (the candidate sets the password), or a temporary
 * password handed over at the Office (one sign-in within 24 hours, changed at it), with a reason that goes on the candidate's
 * timeline. The password is never shown or recorded; a temporary one is shown here once. The desk finds the candidate in any
 * session; the record page carries the same panel.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { notifyProblem } from "@/components/proto/Toast";
import { Btn, Note, PageHead, Panel, PBody, Pil, KvGrid } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { DTable } from "@/components/proto/DTable";
import { STATE_SHORT, jcall, stateKind, when } from "@/lib/jupeb";
import { passwordStanding, type PortalAccount } from "@/lib/jupeb-password";

type Result = { method: "RESET_LINK" | "TEMPORARY_PASSWORD"; sentTo?: string; temporaryPassword?: string; expiresAt?: string; account: PortalAccount };
type Recent = { at: string; note: string; application_id: string; application_no: string; name: string; session: string; actor_name: string | null; actor_office: string | null };
type Desk = { rows: PortalAccount[]; more?: boolean; recent: Recent[]; recentMore?: boolean };

function Standing({ a }: { a: PortalAccount }) {
  const s = passwordStanding(a);
  return <Pil kind={s.kind}>{s.word}</Pil>;
}

/** the reset itself: the method, the reason, then the result (a temporary password shown once) */
export function ResetDialog({ account, onClose, onDone }: { account: PortalAccount; onClose: () => void; onDone: (a: PortalAccount) => void }) {
  const [method, setMethod] = useState<"LINK" | "TEMPORARY">("LINK");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  async function confirm() {
    setBusy(true);
    try {
      const r = await jcall<Result>(`/api/v1/jupeb/office/applications/${account.id}/password`, "POST", { method, reason: reason.trim() },
        method === "LINK" ? "Password reset link sent by the JUPEB Office" : "Temporary password issued by the JUPEB Office");
      if (!r.ok) { notifyProblem(r.problem); return; }
      setResult(r.data);
      onDone(r.data.account);
    } finally { setBusy(false); }
  }
  const firstPassword = account.from_old_portal && account.must_change_password && !account.temporary;
  return (
    <Modal title={`Reset the JUPEB portal password · ${account.name}`} onClose={onClose}
      foot={result ? <Btn kind="primary" onClick={onClose}>Done</Btn> : <><Btn kind="ghost" onClick={onClose}>Cancel</Btn>
        <Btn kind="primary" disabled={busy || reason.trim().length < 5} onClick={() => void confirm()}>{method === "LINK" ? "Send the link" : "Issue a temporary password"}</Btn></>}>
      {result ? (
        result.method === "TEMPORARY_PASSWORD" ? (
          <div className="stack">
            <Note kind="info" title="Give this to the candidate now: it is shown once and kept nowhere">It works for one sign-in, until {when(String(result.expiresAt))}; the candidate chooses their own at once.</Note>
            <div className="tnum b700" style={{ fontSize: 24, letterSpacing: 2, textAlign: "center", padding: "var(--s-3)", border: "1px dashed var(--line-2)", borderRadius: "var(--r-sm)" }}>{String(result.temporaryPassword)}</div>
          </div>
        ) : <Note kind="ok" title="The reset link is sent">{`A one-hour link went to ${result.sentTo ?? "the candidate's email"}. The password stays as it is until the candidate uses the link.`}</Note>
      ) : (
        <>
          <p className="sub2">{account.application_no}{account.legacy_ref && account.legacy_ref !== account.application_no ? ` · old portal ${account.legacy_ref}` : ""} · {account.session} · the account&apos;s email {account.sent_to}</p>
          <Field id="jo-m" label="How">
            <div className="stack" style={{ gap: 4 }}>
              <label className="row row--inline row--tight"><input type="radio" name="jo-m" checked={method === "LINK"} onChange={() => setMethod("LINK")} /> Email a one-hour reset link (the candidate sets the password)</label>
              <label className="row row--inline row--tight"><input type="radio" name="jo-m" checked={method === "TEMPORARY"} onChange={() => setMethod("TEMPORARY")} /> A temporary password handed over at the Office: one sign-in within 24 hours</label>
            </div>
          </Field>
          {method === "TEMPORARY" ? <Note kind="info" title="The candidate's present password stops working at once">Every signed-in session of the account ends; the candidate signs in with the temporary password and chooses their own.</Note> : null}
          {firstPassword ? <Note kind="info" title="This candidate is still on the application number as the first password">A temporary password issued here takes its place for good: the number then opens nothing, so if the temporary one lapses unused, issue another or send the link.</Note>
            : account.temporary_spent ? <Note kind="info" title="The last temporary password was used or lapsed">{account.from_old_portal ? "The application number no longer opens the account; a" : "A"} new temporary password or the link is the way in.</Note> : null}
          {Number(account.other_applications) > 0 ? <Note kind="info" title="One account, more than one application">{`This sign-in also opens the candidate's ${account.other_applications} other JUPEB application${Number(account.other_applications) === 1 ? "" : "s"}: the reset is the account's.`}</Note> : null}
          <Field id="jo-r" label="Reason" required hint="How the candidate's identity was confirmed; it goes on the candidate's timeline"><textarea id="jo-r" className="ctl" rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </>
      )}
    </Modal>
  );
}

/** on the candidate's record: the account's standing and the reset (onReset: the record read again, so its timeline shows it) */
export function PortalPasswordPanel({ id, canWrite, onReset }: { id: string; canWrite: boolean; onReset?: () => void }) {
  const [a, setA] = useState<PortalAccount | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void jcall<PortalAccount>(`/api/v1/jupeb/office/applications/${id}/password`).then((r) => { if (live && r.ok) setA(r.data); });
    return () => { live = false; };
  }, [id]);
  if (!a) return null;
  return (
    <Panel title="Portal password" right={canWrite ? <Btn kind="secondary" onClick={() => setOpen(true)}>Reset password…</Btn> : null}>
      <PBody>
        <KvGrid cls="grid--3" pairs={[["Password", <Standing key="s" a={a} />], ["Last signed in", a.last_signed_in_at ? when(a.last_signed_in_at) : "Never"], ["Sign-in email", a.sent_to]]} />
        <p className="sub2 mt-2">The password is never shown or recorded.</p>
      </PBody>
      {open ? <ResetDialog account={a} onClose={() => setOpen(false)} onDone={(x) => { setA(x); onReset?.(); }} /> : null}
    </Panel>
  );
}

/** /jupeb/passwords: find the candidate in any session, reset, and the Office's resets of the last 30 days */
export function JupebPasswordDesk({ canWrite }: { canWrite: boolean }) {
  const [q, setQ] = useState("");
  /* the search whose rows are on screen: a reset reads it again, not whatever the box holds since */
  const [searched, setSearched] = useState("");
  const [rows, setRows] = useState<PortalAccount[] | null>(null);
  const [more, setMore] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [recentMore, setRecentMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState<PortalAccount | null>(null);
  const load = useCallback(async (text: string) => {
    setBusy(true);
    try {
      const r = await jcall<Desk>(`/api/v1/jupeb/office/password-reset?q=${encodeURIComponent(text)}`);
      if (!r.ok) { notifyProblem(r.problem); return; }
      setSearched(text);
      setRows(text.trim().length >= 3 ? r.data.rows : null);
      setMore(Boolean(r.data.more));
      setRecent(r.data.recent);
      setRecentMore(Boolean(r.data.recentMore));
    } finally { setBusy(false); }
  }, []);
  useEffect(() => {
    let live = true;
    void jcall<Desk>("/api/v1/jupeb/office/password-reset").then((r) => { if (live && r.ok) { setRecent(r.data.recent); setRecentMore(Boolean(r.data.recentMore)); } });
    return () => { live = false; };
  }, []);
  return (
    <>
      <PageHead title="JUPEB password reset" description="A one-hour link to the candidate's email, or a temporary password handed over at the Office. The password is never shown or recorded." />
      <Panel title="Find the candidate">
        <PBody>
          <form className="row" style={{ flexWrap: "wrap", alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); void load(q); }}>
            <Field id="jp-q" label="Application number, old-portal number, examination number, email, phone or name">
              <input id="jp-q" className="ctl" style={{ minWidth: 340 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. JUPEB/APP/2026/000123" />
            </Field>
            <Btn kind="primary" type="submit" disabled={busy || q.trim().length < 3}>Find</Btn>
          </form>
          {rows ? (rows.length ? (
            <DTable noPrint pageSize={0} cols={["Candidate", "Application", "Session", "Status", "Password", "Last signed in", ...(canWrite ? ["|mid"] : [])]} rows={rows.map((a) => [
              <Link key="n" className="lnk" href={`/jupeb/applications/${a.id}`}>{a.name}</Link>,
              <span key="a">{a.application_no}{a.legacy_ref && a.legacy_ref !== a.application_no ? <div className="sub2">Old portal {a.legacy_ref}</div> : null}{a.exam_no ? <div className="sub2">Exam no. {a.exam_no}</div> : null}</span>,
              a.session, <Pil key="st" kind={stateKind(a.state)}>{STATE_SHORT[a.state] ?? a.state}</Pil>, <Standing key="p" a={a} />,
              a.last_signed_in_at ? when(a.last_signed_in_at) : "Never",
              ...(canWrite ? [<Btn key="r" kind="secondary" onClick={() => setResetting(a)}>Reset…</Btn>] : []),
            ])} />
          ) : <Note kind="info" title="No JUPEB candidate matches">Check the number, or try the email or the surname.</Note>) : null}
          {rows && more ? <Note kind="info" title="Only the first 25 matches are shown">Narrow the search: the full application number, the email, or more of the name.</Note> : null}
        </PBody>
      </Panel>
      <Panel title={recentMore ? "Reset by the Office in the last 30 days · the latest 100" : `Reset by the Office in the last 30 days · ${recent.length}`}>
        <PBody>
          {recent.length ? <DTable noPrint pageSize={20} cols={["When", "Candidate", "Application", "What", "By"]} rows={recent.map((e) => [
            when(e.at), <Link key="n" className="lnk" href={`/jupeb/applications/${e.application_id}`}>{e.name}</Link>, `${e.application_no} · ${e.session}`, e.note, e.actor_name ?? e.actor_office ?? "—"])} />
            : <p className="sub2">None yet.</p>}
        </PBody>
      </Panel>
      {resetting ? <ResetDialog account={resetting} onClose={() => setResetting(null)} onDone={() => void load(searched)} /> : null}
    </>
  );
}
