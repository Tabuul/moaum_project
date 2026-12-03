"use client";

/** tNelfund, tNelMatch, tNelStatus — proto/part37, part49: remittances split against the register, suspense that is owned, the Fund's decisions.
 *  V795: the lookup shows the fees a student owes from earlier sessions and what the wallet may pay each; the Students Account Officer
 *  and the Bursar apply it (one officer, a reason, a confirmation naming the session, the amount and the money). ?number= opens it.
 *  V795 review: "Stops it" in the office's words; the automatic use as it stands for the student; the page's session on the historical
 *  account shown once; a refused Apply looks the student up again (the figures moved). */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryNav } from "@/lib/query-nav";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { notify , notifyProblem } from "@/components/proto/Toast";
import { parseRows, type NelfundDesk, type FundingReport, type NelfundFigures, type NelfundStudentRow, type WalletPolicy } from "@/lib/wallet";
import type { NelfundLegacyPage } from "@/lib/legacy-nelfund";
import { NelfundOverview } from "@/components/nelfund/NelfundOverview";
import { NelfundStudents } from "@/components/nelfund/NelfundStudents";
import { LegacyNelfund } from "@/components/nelfund/LegacyNelfund";
import { buildXlsx, xlsxRows } from "@/lib/xlsx";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tabs, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field, day, money } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { appliedWords, autoPill, bursaryApplyProblem, bursaryConfirmWords, bursaryMayApply, heldSources, lookupSessionOnAccount, officeStopsWords, oldestFirst, splitWords,
  type Applied, type PastFees, type WalletSource } from "@/lib/wallet-past";

interface LedgerEntry { id: string; at: string; session: string; kind: string; amount: number; reference: string | null; note: string | null; balance: number }
interface StudentLedger { student: { name: string; number: string; matric_no: string | null; admission_no: string | null; status: string }; session: string; balance: number; statement: LedgerEntry[]; position: { balance: number; paid_in_full: boolean };
  /** V795: the past sessions owed and what the wallet may pay each; the wallet by source; whether this office may apply it */
  pastFees?: PastFees | null; balances?: (WalletSource & { held?: number | string })[]; canApplyPast?: boolean }

const LKIND: Record<string, [string, "ok" | "info" | "bad" | "grey"]> = { CREDIT: ["Credit", "ok"], TOPUP: ["Top-up", "ok"], APPLIED: ["Applied to fees", "info"], REVERSED: ["Reversed to source", "bad"], REFUND: ["Withdrawn to bank", "grey"] };

const NAT: Record<string, [string, "ok" | "info" | "grey"]> = { LOAN: ["Loan", "info"], GRANT: ["Grant", "ok"], SELF: ["Own money", "grey"] };

export function Nelfund({ d, report, tab, sessions, actingOffice, figures = null, students = null, legacy = null, lookupNumber = null }: {
  d: NelfundDesk; report: FundingReport | null; tab: string; sessions: string[]; actingOffice: string | null;
  figures?: { figures: NelfundFigures; policy: WalletPolicy } | null; students?: { rows: NelfundStudentRow[]; total: number; page: number; size: number; filter: string; q: string } | null; legacy?: NelfundLegacyPage | null;
  /** V795: a student's number to look up on opening (a link from the historical fees desk) */
  lookupNumber?: string | null;
}) {
  const router = useRouter();
  const queryNav = useQueryNav();
  const bursary = ["bursar", "admin", "super"].includes(actingOffice ?? "");
  const registry = ["registrar", "dregistrar", "academic", "super", "bursar"].includes(actingOffice ?? "");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [batch, setBatch] = useState({ ref: "", receivedOn: "", note: "", text: "" });
  const [credit, setCredit] = useState({ number: "", amount: "", reason: "", source: "" });
  const [lookup, setLookup] = useState(lookupNumber ?? "");
  const [ledger, setLedger] = useState<StudentLedger | null>(null);
  // V795: the Bursary's door on a past session — the amount (blank: what the wallet may pay) and the reason, per session
  const [pastForm, setPastForm] = useState<Record<string, { amount: string; reason: string }>>({});
  const [statusText, setStatusText] = useState("");
  const [fix, setFix] = useState<Record<string, { number: string; note: string }>>({});
  const [src, setSrc] = useState({ code: "", name: "", nature: "GRANT", sponsor: "", account: "", note: "", sort: "50" });
  const [payRef, setPayRef] = useState<Record<string, string>>({});
  // V540: a payout is recorded with the date the money left (today in Lagos unless changed)
  const lagosToday = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const [payOn, setPayOn] = useState<Record<string, string>>({});
  const t = d.tiles;
  const s = d.status;
  const waiting = d.withdrawals.filter((x) => x.state === "REQUESTED").length;

  async function send(path: string, body: unknown, reason: string): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setProblem(null);
    try {
      const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(reason) }, body: JSON.stringify(body ?? {}) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j ?? { status: r.status, title: r.statusText }); notifyProblem(j ?? { status: r.status, title: r.statusText }); return null; }
      notify(reason);
      router.refresh();
      return j;
    } finally {
      setBusy(false);
    }
  }
  const go = (next: string, session = d.session) => queryNav(`/finance/nelfund?tab=${next}&session=${encodeURIComponent(session)}`);

  function downloadTemplate() {
    const blob = buildXlsx(
      ["Matriculation Number", "Name", "Amount"],
      [["MOAUM/CSC/26/0001", "Ada Example (delete this row)", "50000"]],
      "NELFUND remittance",
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "NELFUND remittance template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function readTemplate(file: File) {
    setProblem(null);
    try {
      const rows = await xlsxRows(await file.arrayBuffer());
      const body = rows
        .filter((r) => r.some((c) => (c ?? "").toString().trim() !== ""))
        .filter((r, i) => !(i === 0 && /matric/i.test((r[0] ?? "").toString())))
        .filter((r) => !/delete this row/i.test((r[1] ?? "").toString()))
        .map((r) => [r[0] ?? "", r[1] ?? "", r[2] ?? ""].join("\t"));
      if (!body.length) { setProblem({ status: 400, title: "The file had no rows to read.", detail: "Fill the template's Matriculation Number, Name and Amount columns, then upload it." }); notifyProblem({ status: 400, title: "The file had no rows to read.", detail: "Fill the template's Matriculation Number, Name and Amount columns, then upload it." }); return; }
      setBatch((b) => ({ ...b, text: body.join("\n") }));
      setSaid(`${body.length} row${body.length === 1 ? "" : "s"} read from the file — review below, then Load and match.`);
    } catch {
      setProblem({ status: 400, title: "That file could not be read as a spreadsheet.", detail: "Use the downloaded template (.xlsx)." }); notifyProblem({ status: 400, title: "That file could not be read as a spreadsheet.", detail: "Use the downloaded template (.xlsx)." });
    }
  }

  /** `keep`: the refusal just shown stays on screen (a look-up again after a refused Apply) */
  async function lookUp(number: string, keep = false) {
    const n = number.trim();
    if (!n) return;
    setBusy(true);
    if (!keep) setProblem(null);
    try {
      const r = await fetch(`/api/bff/api/v1/nelfund/student/statement?number=${encodeURIComponent(n)}&session=${encodeURIComponent(d.session)}`);
      const j = await r.json().catch(() => null);
      if (!r.ok) { setProblem(j ?? { status: r.status, title: r.statusText }); notifyProblem(j ?? { status: r.status, title: r.statusText }); setLedger(null); return; }
      setLedger(j as StudentLedger);
    } finally {
      setBusy(false);
    }
  }

  // V795: a link that names a student opens the lookup on them, once
  const looked = useRef(false);
  useEffect(() => {
    if (looked.current || !lookupNumber) return;
    looked.current = true;
    void (async () => { await lookUp(lookupNumber); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the link is read once, on opening
  }, [lookupNumber]);

  async function applyPast(session: string, owed: number, usable: number | null) {
    if (!ledger) return;
    const f = pastForm[session] ?? { amount: "", reason: "" };
    const amount = f.amount.trim() ? Number(f.amount) : Math.min(owed, usable ?? 0);
    const bad = bursaryApplyProblem({ amount, owed, usable, reason: f.reason, session });
    if (bad) { setProblem({ status: 400, title: bad }); notifyProblem({ status: 400, title: bad }); return; }
    if (!window.confirm(bursaryConfirmWords(ledger.student.name, session, amount, ledger.balances ?? []))) return;
    const j = await send("/api/bff/api/v1/nelfund/student/apply-past", { number: ledger.student.number, session, amount, reason: f.reason.trim() },
      `Wallet applied to the ${session} school fees of ${ledger.student.number}: ${f.reason.trim()}`);
    if (j) {
      const a = j.applied as (Applied & { split?: string | null }) | undefined;
      setSaid(a ? `${ledger.student.name}: ${appliedWords(a, "the")}${splitWords(a.split, ledger.balances ?? []) ? ` ${splitWords(a.split, ledger.balances ?? [])}` : ""}` : `Applied to ${ledger.student.name}'s ${session} school fees.`);
      setPastForm((x) => ({ ...x, [session]: { amount: "", reason: "" } }));
      if (j.ledger && typeof j.ledger === "object") setLedger(j.ledger as StudentLedger); else void lookUp(ledger.student.number);
    } else {
      // refused: what the wallet may pay or what is owed may have moved (the automatic use, the student's own press): read it again
      void lookUp(ledger.student.number, true);
    }
  }

  return (
    <>
      <div className="card"><div className="card__body row row--end">
        <Field id="nf-s" label="Session">
          <select id="nf-s" className="ctl" style={{ minWidth: 160 }} value={d.session} onChange={(e) => go(tab, e.target.value)}>{(sessions.includes(d.session) ? sessions : [d.session, ...sessions]).map((x) => <option key={x} value={x}>{x}</option>)}</select></Field>
        <Tabs
          items={[["overview", "Overview"], ["students", "Students"], ["batches", "NELFUND remittances"], ["match", `Suspense${t.unmatched_rows ? ` (${t.unmatched_rows})` : ""}`], ["status", "The Fund's decisions"], ["withdrawals", `Refunds${waiting ? ` (${waiting})` : ""}`], ["legacy", "Old portal"], ["sources", "Sources"], ["report", "Report"]].map(([k, l]) => ({ id: k, label: l }))}
          value={tab}
          onChange={(k) => go(k)}
        />
      </div></div>
      {problem ? <ProblemNotice problem={problem} /> : null}
      {said ? <Note kind="ok" title={said}>On the record, in your name.</Note> : null}

      {tab === "overview" ? (figures ? <NelfundOverview figures={figures.figures} policy={figures.policy} session={d.session} canSet={["bursar", "super"].includes(actingOffice ?? "")} onStudents={(f) => queryNav(`/finance/nelfund?tab=students&session=${encodeURIComponent(d.session)}&filter=${f}`)} /> : <Note kind="info" title="Loading the figures…">The figures are computed over the funded population of {d.session}.</Note>) : null}
      {tab === "students" ? (students ? <NelfundStudents rows={students.rows} total={Number(students.total)} page={Number(students.page)} size={Number(students.size)} filter={students.filter} q={students.q} session={d.session}
        onNav={(p) => queryNav(`/finance/nelfund?tab=students&session=${encodeURIComponent(d.session)}&filter=${encodeURIComponent(p.filter ?? students.filter)}&q=${encodeURIComponent(p.q ?? students.q)}&page=${p.page ?? 1}`)} /> : null) : null}
      {tab === "legacy" ? (legacy ? <LegacyNelfund data={legacy} canAct={bursary} session={d.session} /> : null) : null}

      {tab === "batches" ? (
        <>
          <Tiles items={[
            ["Received this session", money(Number(t.received)), null, `${t.batches} batch${t.batches === 1 ? "" : "es"}, ${t.students} students`],
            ["Allocated to students", money(Number(t.allocated)), null, "Credited to a named wallet"],
            ["Unallocated", money(Number(t.unallocated)), Number(t.unallocated) ? "var(--red-ink)" : null, `${t.unmatched_rows} row${t.unmatched_rows === 1 ? "" : "s"} not yet matched`],
            ["Reversed to the Fund", money(Number(t.reversed)), null, "Withdrawn, or not on the register"],
          ]} />
          {t.unmatched_rows ? (
            <Note kind="bad" title={`${t.unmatched_rows} row${t.unmatched_rows === 1 ? "" : "s"} of money held that no student can see`} action={<Btn kind="primary" onClick={() => go("match")}>Match the {t.unmatched_rows} outstanding</Btn>}>
              Until a remittance is matched to named students, a student whose loan was paid still shows as owing.
            </Note>
          ) : <Note kind="ok" title="Every naira received is on a named wallet">There is nothing in suspense.</Note>}
          <Panel title="Remittance batches" right="From the Fund, newest first">
            {d.batches.length ? (
              <DTable cols={["Reference|mid", "Received|mid", "Amount|num", "Rows|num", "Matched|num", "Unmatched|num", "Reversed|num"]} rows={d.batches.map((b) => [
                <span className="tnum" key="r">{b.ref}</span>, <span className="sub2" key="d">{day(b.received_on)}</span>, <span className="tnum" key="a">{money(Number(b.amount))}</span>,
                <span className="tnum" key="n">{b.rows_read}</span>, <span className="tnum" key="m">{b.matched}</span>,
                b.unmatched ? <b className="tnum ink-red" key="u">{b.unmatched}</b> : <span className="sub2" key="u">—</span>,
                b.reversed ? <span className="tnum" key="v">{b.reversed}</span> : <span className="sub2" key="v">—</span>,
              ])} />
            ) : <PBody><div className="sub2">No remittance loaded for {d.session}.</div></PBody>}
          </Panel>
          {bursary ? (
            <Panel title="Load a remittance" right="Matched on matriculation number against the register, the same register the class list is drawn from">
              <PBody>
                <div className="grid grid--3">
                  <Field id="nb-ref" label="The Fund's reference"><input id="nb-ref" className="ctl tnum" value={batch.ref} onChange={(e) => setBatch({ ...batch, ref: e.target.value })} placeholder="NLF/2026/0918" /></Field>
                  <Field id="nb-on" label="Received on"><input id="nb-on" className="ctl" type="date" value={batch.receivedOn} onChange={(e) => setBatch({ ...batch, receivedOn: e.target.value })} /></Field>
                  <Field id="nb-note" label="Note"><input id="nb-note" className="ctl" value={batch.note} onChange={(e) => setBatch({ ...batch, note: e.target.value })} /></Field>
                </div>
                <div className="row mb-2">
                  <Btn kind="ghost" onClick={downloadTemplate}>Download template</Btn>
                  <label className="btn btn--ghost btn--sm m-0" style={{ cursor: "pointer" }}>
                    Upload filled file
                    <input type="file" accept=".xlsx" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void readTemplate(f); e.target.value = ""; }} />
                  </label>
                  <span className="sub2">Download the .xlsx, fill it, and upload it — or paste the rows below.</span>
                </div>
                <Field id="nb-rows" label="The rows" hint="Matriculation number, name, amount — one student per line, comma- or tab-separated, with or without a header. The uploaded file fills this in for you."><textarea id="nb-rows" className="ctl tnum" rows={6} value={batch.text} onChange={(e) => setBatch({ ...batch, text: e.target.value })} /></Field>
                <div><Btn kind="primary" disabled={busy || !batch.ref.trim() || !batch.text.trim()} onClick={async () => { const rows = parseRows(batch.text, ["matric", "name", "amount"]).map((r) => ({ matricNo: r.matric, name: r.name, amount: r.amount })); const j = await send("/api/bff/api/v1/nelfund/batches", { ref: batch.ref, session: d.session, receivedOn: batch.receivedOn || null, note: batch.note || null, rows }, `NELFUND remittance ${batch.ref} loaded`); if (j) { setSaid(`${batch.ref}: ${j.matched} matched, ${j.unmatched} in suspense, ${money(Number(j.amount))}`); setBatch({ ref: "", receivedOn: "", note: "", text: "" }); } }}>Load and match</Btn></div>
              </PBody>
            </Panel>
          ) : null}
          {bursary ? (
            <Panel title="Credit a student's wallet" right="A scholarship, a sponsor's payment off the gateway, a correction">
              <PBody>
                <div className="grid grid--2">
                  <Field id="cw-num" label="Matriculation or admission number"><input id="cw-num" className="ctl tnum" value={credit.number} onChange={(e) => setCredit({ ...credit, number: e.target.value })} placeholder="MOAUM/CSC/26/0001" /></Field>
                  <Field id="cw-src" label="Source of the funding" hint="The source says whether it is repayable — set the list on the Sources tab.">
                    <select id="cw-src" className="ctl" value={credit.source} onChange={(e) => setCredit({ ...credit, source: e.target.value })}>
                      <option value="">Choose a source…</option>
                      {d.sources.filter((x) => x.active).map((x) => <option key={x.code} value={x.code}>{x.name} · {x.nature === "LOAN" ? "loan" : x.nature === "GRANT" ? "grant" : "own money"}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="grid grid--2">
                  <Field id="cw-amt" label="Amount"><input id="cw-amt" className="ctl tnum" inputMode="decimal" value={credit.amount} onChange={(e) => setCredit({ ...credit, amount: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="50000" /></Field>
                  <Field id="cw-why" label="Reason" hint="The student sees this on their wallet statement."><input id="cw-why" className="ctl" value={credit.reason} onChange={(e) => setCredit({ ...credit, reason: e.target.value })} placeholder="TETFund scholarship 2026/2027" /></Field>
                </div>
                <div><Btn kind="primary" disabled={busy || !credit.number.trim() || !Number(credit.amount) || !credit.reason.trim()} onClick={async () => { const j = await send("/api/bff/api/v1/nelfund/credit", { number: credit.number.trim(), session: d.session, amount: Number(credit.amount), reason: credit.reason.trim(), source: credit.source || null }, `Wallet credited: ${credit.number.trim()}`); if (j) { setSaid(`${money(Number(credit.amount))} credited to ${credit.number.trim()} — wallet balance ${money(Number(j.balance))}`); setCredit({ number: "", amount: "", reason: "", source: "" }); } }}>Credit the wallet</Btn></div>
                <div className="sub2 mt-2">The source and reason appear on the student&rsquo;s statement.</div>
              </PBody>
            </Panel>
          ) : null}
          <Panel title="Look up a student's wallet" right="The whole transaction history — credits, top-ups, what was applied, reversals and refunds">
            <PBody>
              <div className="row row--end">
                <Field id="lk-num" label="Matriculation or admission number"><input id="lk-num" className="ctl tnum" value={lookup} onChange={(e) => setLookup(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void lookUp(lookup); }} placeholder="MOAUM/CSC/26/0001" /></Field>
                <Btn kind="primary" disabled={busy || !lookup.trim()} onClick={() => void lookUp(lookup)}>Show the history</Btn>
                {ledger ? <Btn kind="ghost" onClick={() => { setLedger(null); setLookup(""); }}>Clear</Btn> : null}
              </div>
              {ledger ? (
                <div className="mt-3">
                  <div className="row row--base mb-2" style={{ gap: "var(--s-4)" }}>
                    <b>{ledger.student.name}</b>
                    <span className="tnum sub2">{ledger.student.number}</span>
                    <Pil kind="grey">{ledger.student.status}</Pil>
                    <span className="sub2">Wallet balance <b className="tnum">{money(Number(ledger.balance))}</b></span>
                    {lookupSessionOnAccount(ledger.pastFees, ledger.session)
                      ? <span className="sub2">Outstanding for {ledger.session}: on the historical account, below</span>
                      : <span className="sub2">Outstanding for {ledger.session} <b className={`tnum${Number(ledger.position.balance) ? " ink-red" : ""}`}>{money(Number(ledger.position.balance))}</b></span>}
                    {bursary ? (
                      <Btn kind="ghost" disabled={busy} onClick={async () => {
                        const who = ledger.student.number;
                        if (!window.confirm(`Wipe ${ledger.student.name}'s wallet to zero?\n\nEvery credit, top-up, applied entry and withdrawal is deleted and the balance starts afresh. This cannot be undone.\n\nA wallet whose money paid school fees that stand, or that holds money of the old portal, is not reset: the portal refuses it.`)) return;
                        const why = window.prompt("Why is the wallet being reset? It goes on the record.");
                        if (!why || !why.trim()) return;
                        const j = await send("/api/bff/api/v1/nelfund/reset", { number: who, reason: why.trim() }, `Wallet reset to zero: ${who}`);
                        if (j) { setSaid(`${ledger.student.name}'s wallet wiped — ${j.entries} entr${Number(j.entries) === 1 ? "y" : "ies"} and ${j.withdrawals} withdrawal${Number(j.withdrawals) === 1 ? "" : "s"} removed. Balance ${money(0)}.`); void lookUp(who); }
                      }}>Reset wallet to zero</Btn>
                    ) : null}
                  </div>
                  {ledger.pastFees && ledger.pastFees.sessions.length ? (
                    <div className="mb-3">
                      <div className="row row--base mb-1" style={{ gap: "var(--s-3)", flexWrap: "wrap" }}>
                        <strong>Fees owed from earlier sessions</strong>
                        <span className="sub2">{money(Number(ledger.pastFees.owed))} owed on the historical account</span>
                        {(() => { const pill = autoPill(ledger.pastFees, ledger.pastFees.sessions, ledger.balances ? heldSources(ledger.balances) : null); return pill ? <Pil kind={pill[1]}>{pill[0]}</Pil> : null; })()}
                      </div>
                      <DTable cols={["Session|mid", "Owed|num", "Wallet may pay|num", "Stops it", ...(ledger.canApplyPast ? ["Apply the wallet to fees owed|num"] : [])]} rows={oldestFirst(ledger.pastFees.sessions).map((r) => {
                        const usable = r.usable == null ? null : Number(r.usable);
                        const f = pastForm[r.session] ?? { amount: "", reason: "" };
                        const may = bursaryMayApply(r) && (usable ?? 0) >= 0.01;
                        return [
                          <b key="s" className="tnum">{r.session}</b>,
                          <span key="o" className="tnum ink-red">{money(Number(r.owed))}</span>,
                          <span key="u" className="tnum">{usable == null ? "—" : money(usable)}</span>,
                          <span key="b" className="sub2">{officeStopsWords(r, ledger.balance)}</span>,
                          ...(ledger.canApplyPast ? [may ? (
                            <span key="x" className="row row--tight row--right" style={{ flexWrap: "wrap" }}>
                              <input className="ctl tnum" style={{ width: 120 }} inputMode="decimal" aria-label={`Amount to apply to ${r.session}`} placeholder={String(Math.min(Number(r.owed), usable ?? 0))}
                                value={f.amount} onChange={(e) => setPastForm({ ...pastForm, [r.session]: { ...f, amount: e.target.value.replace(/[^0-9.]/g, "") } })} />
                              <input className="ctl" style={{ width: 220 }} aria-label={`Reason for applying the wallet to ${r.session}`} placeholder="Reason, ten characters or more"
                                value={f.reason} onChange={(e) => setPastForm({ ...pastForm, [r.session]: { ...f, reason: e.target.value } })} />
                              <Btn kind="primary" aria-label={`Apply the wallet to ${r.session}`} disabled={busy || f.reason.trim().length < 10} onClick={() => void applyPast(r.session, Number(r.owed), usable)}>Apply</Btn>
                            </span>
                          ) : <span key="x" className="sub2">—</span>] : []),
                        ];
                      })} />
                      <div className="sub2 mt-1">Own money pays any session; NELFUND money and a grant only the session they were paid for. No money leaves the University, so one officer applies it, with a reason, and the student is told.</div>
                    </div>
                  ) : null}
                  {ledger.statement.length ? (
                    <DTable cols={["Date|mid", "Entry", "Reference|mid", "In|num", "Out|num", "Balance|num"]} rows={ledger.statement.map((e) => [
                      <span className="sub2 tnum" key="d">{day(e.at)}</span>,
                      <Two key="e" a={<Pil kind={LKIND[e.kind]?.[1] ?? "grey"}>{LKIND[e.kind]?.[0] ?? e.kind}</Pil>} b={e.note ?? ""} />,
                      <span className="tnum sub2" key="r">{e.reference ?? "—"}</span>,
                      e.kind === "CREDIT" || e.kind === "TOPUP" ? <span className="tnum ink-green b600" key="i">{money(Number(e.amount))}</span> : <span className="sub2" key="i">—</span>,
                      e.kind === "CREDIT" || e.kind === "TOPUP" ? <span className="sub2" key="o">—</span> : <span className="tnum" key="o">{money(Number(e.amount))}</span>,
                      <b className="tnum" key="b">{money(Number(e.balance))}</b>,
                    ])} />
                  ) : <div className="sub2">No movement on this student&rsquo;s wallet yet.</div>}
                </div>
              ) : null}
            </PBody>
          </Panel>
          <Note kind="info" title="Matched against the register">A number not on the register is refused; unmatched rows are the Registry&rsquo;s to answer.</Note>
        </>
      ) : tab === "match" ? (
        <>
          {d.unmatched.length ? (
            <Note kind="bad" title={`${d.unmatched.length} remittance${d.unmatched.length === 1 ? " is" : "s are"} held in suspense`}>
              None is credited on a guess. {d.unmatched.filter((r) => r.owner === "Registry").length} are the Registry&rsquo;s to resolve, {d.unmatched.filter((r) => r.owner === "Bursary").length} this office&rsquo;s.
            </Note>
          ) : <Note kind="ok" title="Suspense is empty">Every row of every remittance for {d.session} is on a named wallet or reversed to the Fund.</Note>}
          <Panel title="Unmatched remittances" right="Suspense is owned, not parked">
            {d.unmatched.length ? (
              <DTable cols={["Matriculation number|mid", "Name on the remittance", "Amount|num", "Why it failed", "Owner|mid", "What resolves it|num"]} rows={d.unmatched.map((r) => [
                <span className="tnum" key="m">{r.matric_no}</span>, <Two key="n" a={r.name_on_remit ?? "—"} b={r.batch_ref} />, <span className="tnum" key="a">{money(Number(r.amount))}</span>,
                <span key="w">{r.why}{r.student_name ? <div className="sub2">{r.student_name} · {r.student_status}</div> : null}</span>,
                <Pil kind="grey" key="o">{r.owner ?? "—"}</Pil>,
                <span key="x" className="row row--tight row--right">
                  {registry ? <><input className="ctl tnum" style={{ width: 150 }} placeholder="Number on the register" value={fix[r.id]?.number ?? ""} onChange={(e) => setFix({ ...fix, [r.id]: { number: e.target.value, note: fix[r.id]?.note ?? "" } })} /><input className="ctl" style={{ width: 170 }} placeholder="Evidence, one line" value={fix[r.id]?.note ?? ""} onChange={(e) => setFix({ ...fix, [r.id]: { number: fix[r.id]?.number ?? "", note: e.target.value } })} /><Btn kind="go" disabled={busy || !fix[r.id]?.number || !fix[r.id]?.note} onClick={async () => { if (await send(`/api/bff/api/v1/nelfund/rows/${r.id}/match`, { number: fix[r.id].number, note: fix[r.id].note }, `Remittance row ${r.matric_no} matched by hand`)) setSaid("Matched and credited"); }}>Credit</Btn></> : null}
                  {bursary ? <Btn kind="ghost" disabled={busy} onClick={async () => { const why = window.prompt("Why is it reversed to the Fund? It goes on the record."); if (why && await send(`/api/bff/api/v1/nelfund/rows/${r.id}/reverse`, { why }, `Remittance row ${r.matric_no} reversed to the Fund`)) setSaid("Reversed to the Fund"); }}>Reverse</Btn> : null}
                </span>,
              ])} texts={d.unmatched.map((r) => `${r.matric_no} ${r.name_on_remit ?? ""} ${r.why ?? ""}`)} />
            ) : null}
          </Panel>
          
        </>
      ) : tab === "status" ? (
        <>

          <Tiles items={[
            ["Applied", s.applied.toLocaleString(), null, `${d.session} session`],
            ["Approved", s.approved.toLocaleString(), "var(--green-ink)", `${money(Number(t.received))} received`],
            ["Not approved", s.not_approved.toLocaleString(), s.not_approved ? "var(--red-ink)" : null, "Each told, by name"],
            ["Still with the Fund", s.pending.toLocaleString(), null, "No decision yet — and told that too"],
          ]} />
          {s.correctable ? <Note kind="bad" title={`${s.correctable} of the ${s.not_approved} refusals can be fixed by the student`}>Each student concerned sees the field to fix (institution code, or a name that does not match the BVN) on their wallet screen.</Note> : null}
          <Panel title={`Why the ${s.not_approved} were refused`} right="And which of them is the University's to help with">
            {d.refusals.length ? (
              <DTable cols={["Reason", "Students|mid", "Correctable|num"]} rows={d.refusals.map((r) => [<strong key="r">{r.reason}</strong>, <b className="tnum" key="n">{r.students}</b>, r.correctable ? <Pil kind="ok" key="c">Yes</Pil> : <Pil kind="info" key="c">No</Pil>])} />
            ) : <PBody><div className="sub2">No refusal on the Fund&rsquo;s list for {d.session}.</div></PBody>}
          </Panel>
          {bursary ? (
            <Panel title="Load the Fund's list" right="All applicants, with the decision and the reason">
              <PBody>
                <Field id="ns-rows" label="The rows" hint="Paste: number (matriculation or JAMB), name, decision (approved / not approved / pending), reason — one per line, with or without a header."><textarea id="ns-rows" className="ctl tnum" rows={6} value={statusText} onChange={(e) => setStatusText(e.target.value)} /></Field>
                <div><Btn kind="primary" disabled={busy || !statusText.trim()} onClick={async () => { const rows = parseRows(statusText, ["number", "name", "state", "reason"]); const j = await send("/api/bff/api/v1/nelfund/status", { session: d.session, rows }, `NELFUND decision list loaded for ${d.session}`); if (j) { setSaid(`${j.loaded} loaded: ${j.approved} approved, ${j.not_approved} not approved, ${j.pending} pending`); setStatusText(""); } }}>Load the list</Btn> <LinkBtn kind="ghost" href="/finance/nelfund?tab=batches">Remittances</LinkBtn></div>
              </PBody>
            </Panel>
          ) : null}
        </>
      ) : tab === "withdrawals" ? (
        <>
          <Note kind="info" title="Money leaving the wallet to a student's bank account">
            A wallet balance is withdrawn only once the session&rsquo;s fees are cleared: requested by the student, approved here, and <b>paid by a second officer</b>. The portal records the payout; it does not move money.
          </Note>
          <Panel title="Withdrawal requests" right={`${waiting} awaiting a decision`}>
            {d.withdrawals.length ? (
              <DTable cols={["Student", "Bank account", "Amount|num", "State|mid", "Requested|mid", "|num"]} rows={d.withdrawals.map((x) => [
                <Two key="s" a={x.student_name} b={x.matric_no ?? ""} />,
                <span key="b">{x.bank_name}<div className="sub2 tnum">{x.account_no} · {x.account_name}</div></span>,
                <span className="tnum" key="a">{money(Number(x.amount))}</span>,
                <Pil kind={x.state === "PAID" ? "ok" : x.state === "REJECTED" ? "bad" : x.state === "APPROVED" ? "info" : "grey"} key="st">{x.state.toLowerCase()}</Pil>,
                <span className="sub2" key="rq">{day(x.requested_at)}</span>,
                <span key="x" className="row row--tight row--right">
                  {bursary && x.state === "REQUESTED" ? <>
                    <Btn kind="go" disabled={busy} onClick={async () => { if (await send(`/api/bff/api/v1/funding/withdrawals/${x.id}/approve`, {}, `Withdrawal for ${x.student_name} approved`)) setSaid("Approved — a second officer records the payout"); }}>Approve</Btn>
                    <Btn kind="ghost" disabled={busy} onClick={async () => { const why = window.prompt("Why is it declined? The student sees it."); if (why && await send(`/api/bff/api/v1/funding/withdrawals/${x.id}/reject`, { why }, `Withdrawal for ${x.student_name} declined`)) setSaid("Declined"); }}>Decline</Btn>
                  </> : null}
                  {bursary && x.state === "APPROVED" ? <>
                    <input className="ctl tnum" style={{ width: 150 }} aria-label={`Bank transfer reference for ${x.student_name}`} placeholder="Bank transfer ref" maxLength={60} value={payRef[x.id] ?? ""} onChange={(e) => setPayRef({ ...payRef, [x.id]: e.target.value })} />
                    <input type="date" className="ctl" style={{ width: 150 }} aria-label={`Date the money left for ${x.student_name}`} max={lagosToday} value={payOn[x.id] ?? lagosToday} onChange={(e) => setPayOn({ ...payOn, [x.id]: e.target.value })} />
                    <Btn kind="primary" disabled={busy || (payRef[x.id] ?? "").trim().length < 4 || !(payOn[x.id] ?? lagosToday)} onClick={async () => { if (await send(`/api/bff/api/v1/funding/withdrawals/${x.id}/pay`, { ref: (payRef[x.id] ?? "").trim(), paidOn: payOn[x.id] ?? lagosToday }, `Withdrawal for ${x.student_name} paid, transfer reference ${(payRef[x.id] ?? "").trim()}`)) setSaid("Paid — the wallet is debited"); }}>Mark paid</Btn>
                  </> : null}
                  {x.state === "PAID" ? <span className="sub2 tnum">{x.paid_on ? `${day(`${x.paid_on}T12:00:00`)} · ` : ""}{x.paid_ref ?? "paid"}</span> : x.state === "REJECTED" ? <span className="sub2">{x.reason ?? ""}</span> : null}
                </span>,
              ])} texts={d.withdrawals.map((x) => `${x.student_name} ${x.matric_no ?? ""} ${x.state}`)} />
            ) : <PBody><div className="sub2">No withdrawal request for {d.session}.</div></PBody>}
          </Panel>
          <Note kind="info" title="The officer who approves is not the one who pays" />
        </>
      ) : tab === "sources" ? (
        <>
          <Note kind="info" title="Funding sources">A <b>loan</b> the student repays (NELFUND), a <b>grant</b> never repaid (a scholarship or bursary), or the student&rsquo;s own money (a top-up).</Note>
          <Panel title="Funding sources" right={`${d.sources.length} on the list`}>
            <DTable cols={["Code|mid", "Name", "Nature|mid", "Sponsor", "Holding account", "Active|mid"]} rows={d.sources.map((x) => [
              <span className="tnum" key="c">{x.code}</span>,
              <span key="n">{x.name}<div className="sub2">{x.note ?? ""}</div></span>,
              <Pil kind={NAT[x.nature]?.[1] ?? "grey"} key="na">{NAT[x.nature]?.[0] ?? x.nature}</Pil>,
              <span className="sub2" key="sp">{x.sponsor ?? "—"}</span>,
              <span className="sub2" key="ac">{x.account ?? "Main school account"}</span>,
              x.active ? <Pil kind="ok" key="a">Active</Pil> : <Pil kind="grey" key="a">Off</Pil>,
            ])} />
          </Panel>
          {bursary ? (
            <Panel title="Add or edit a source" right="A new scholarship, sponsor or fund — same code edits">
              <PBody>
                <div className="grid grid--3">
                  <Field id="fs-code" label="Code" hint="Short, e.g. TETFUND"><input id="fs-code" className="ctl tnum" value={src.code} onChange={(e) => setSrc({ ...src, code: e.target.value.toUpperCase() })} /></Field>
                  <Field id="fs-name" label="Name"><input id="fs-name" className="ctl" value={src.name} onChange={(e) => setSrc({ ...src, name: e.target.value })} /></Field>
                  <Field id="fs-nat" label="Nature"><select id="fs-nat" className="ctl" value={src.nature} onChange={(e) => setSrc({ ...src, nature: e.target.value })}><option value="LOAN">Loan — repaid</option><option value="GRANT">Grant — never repaid</option><option value="SELF">Own money</option></select></Field>
                </div>
                <div className="grid grid--3">
                  <Field id="fs-sp" label="Sponsor" hint="Optional"><input id="fs-sp" className="ctl" value={src.sponsor} onChange={(e) => setSrc({ ...src, sponsor: e.target.value })} /></Field>
                  <Field id="fs-ac" label="Holding account" hint="Blank = main school account"><input id="fs-ac" className="ctl" value={src.account} onChange={(e) => setSrc({ ...src, account: e.target.value })} /></Field>
                  <Field id="fs-so" label="Sort order"><input id="fs-so" className="ctl tnum" value={src.sort} onChange={(e) => setSrc({ ...src, sort: e.target.value.replace(/[^0-9]/g, "") })} /></Field>
                </div>
                <div><Btn kind="primary" disabled={busy || !src.code.trim() || !src.name.trim()} onClick={async () => { const j = await send("/api/bff/api/v1/funding/sources", { code: src.code.trim(), name: src.name.trim(), nature: src.nature, sponsor: src.sponsor || null, account: src.account || null, active: true, note: src.note || null, sort: Number(src.sort) || 100 }, `Funding source ${src.code.trim()} stated`); if (j) { setSaid(`Source ${src.code.trim()} saved`); setSrc({ code: "", name: "", nature: "GRANT", sponsor: "", account: "", note: "", sort: "50" }); } }}>Save the source</Btn></div>
                <div className="sub2 mt-2">NELFUND, Scholarship and Self top-up are seeded; add TETFund, a state scholarship, a sponsor or a bursary here.</div>
              </PBody>
            </Panel>
          ) : null}
        </>
      ) : (
        <>
          {report ? (
            <>
              <Tiles items={[
                ["Funded this session", money(Number(report.cashflow.credited) + Number(report.cashflow.topped_up)), null, "Credits and top-ups, all sources"],
                ["Applied to school fees", money(Number(report.cashflow.applied)), report.cashflow.applied_matches ? null : "var(--red-ink)", report.cashflow.applied_matches ? "Reconciles with Bursary receipts" : "Does not match receipts"],
                ["Withdrawn to bank", money(Number(report.cashflow.withdrawn)), null, "Paid out to students"],
                ["Held in wallets", money(Number(report.cashflow.held)), null, "Not yet applied or withdrawn"],
              ]} />
              <div className="grid grid--2">
                <Panel title="By source" right="Where the money came from">
                  <DTable cols={["Source", "Nature|mid", "Students|num", "Credited|num"]} rows={report.bySource.map((x) => [
                    <span key="n">{x.name}<div className="sub2 tnum">{x.code}{x.sponsor ? ` · ${x.sponsor}` : ""}</div></span>,
                    <Pil kind={NAT[x.nature]?.[1] ?? "grey"} key="na">{NAT[x.nature]?.[0] ?? x.nature}</Pil>,
                    <span className="tnum" key="s">{Number(x.students).toLocaleString()}</span>,
                    <span className="tnum" key="c">{money(Number(x.credited))}</span>,
                  ])} />
                </Panel>
                <Panel title="By nature" right="Repayable or not">
                  <DTable cols={["Nature", "In|num"]} rows={([["Loans (repayable)", report.cashflow.loans_in], ["Grants (never repaid)", report.cashflow.grants_in], ["Own money (top-ups)", report.cashflow.self_in]] as [string, number][]).map(([l, v]) => [<span key="l">{l}</span>, <span className="tnum" key="v">{money(Number(v))}</span>])} />
                </Panel>
              </div>
              <Panel title="Cash-flow reconciliation" right="The wallet against the Bursary and school payments">
                <DTable cols={["Movement", "Amount|num", "Note"]} rows={([
                  ["Credited (loans + grants)", report.cashflow.credited, "Into wallets, from all sources"],
                  ["Topped up by students", report.cashflow.topped_up, "Own money paid in"],
                  ["Applied to school fees", report.cashflow.applied, "Moved to the main account against invoices"],
                  ["Confirmed as wallet payments", report.cashflow.settled_to_fees, report.cashflow.applied_matches ? "Matches the applied total" : "Does NOT match — investigate"],
                  ["Reversed to source", report.cashflow.reversed, "Returned to the Fund"],
                  ["Withdrawn to bank", report.cashflow.withdrawn, "Paid out to students"],
                  ["Held in wallets", report.cashflow.held, "The balance the University still holds"],
                ] as [string, number, string][]).map((r) => [<span key="m">{r[0]}</span>, <span className="tnum" key="a">{money(Number(r[1]))}</span>, <span className="sub2" key="n">{r[2]}</span>])} />
              </Panel>
              <Note kind={report.cashflow.applied_matches ? "ok" : "bad"} title={report.cashflow.applied_matches ? "The wallet reconciles with school payments" : "The wallet does not reconcile — investigate"}>
                {money(Number(report.cashflow.applied))} applied against {money(Number(report.cashflow.settled_to_fees))} confirmed.
              </Note>
            </>
          ) : <Note kind="info" title="No report yet">Nothing has moved through the wallet for {d.session}.</Note>}
        </>
      )}
    </>
  );
}
