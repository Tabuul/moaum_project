"use client";

/**
 * V663: ADD CARRY-OVER COURSES — every earlier course of the student, as the server reads it (registration.carry_over_candidates):
 * those a published result shows failed, those registered before with no result on the portal, those of the programme below the
 * student's level with no record here, and, under All previous courses, those cleared or already registered. Grouped by level and
 * semester, searched and filtered here (the student's own list, never the whole catalogue), ticked, and added at once: each course is
 * judged again and added on the server, by its id, and each is answered.
 * V791: "Only outstanding (N)" counts the courses the record owes; those with no result on the portal are listed apart, under their own
 * heading, in either view — the student may declare one, but it is never counted as owed.
 */
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Problem } from "@/lib/api";
import { reasonHeader } from "@/lib/reason";
import { notify } from "@/components/proto/Toast";
import { Btn, LinkBtn, Note, Pil, Tabs } from "@/components/proto/ui";
import { Field, Modal } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import {
  IN_OUTSTANDING_VIEW, NO_FILTER, NO_RESULT_HEADING, filterRows, gstHeld, levelsOf, openingView, outcomeWords, owedCount as countOwed, pickerSections, selection,
  semesterWord, siwesHeld, siwesRefused, siwesRowWords, siwesWaitNotes, statusKind, statusWord, tickable,
  type CarryFilter, type CarryList, type CarryResult, type CarryRow,
} from "@/lib/carry-over";
import { quoteWords } from "@/lib/spillover";
import { naira } from "./common";

export function CarryOverPicker({ session, semester, onAdded, onClose, onViewRegistered, spillover = false, addDrop = false }: {
  session: string; semester: number;
  /** V674: a spillover student: the courses of their own level are listed with the earlier ones, and every course they add is a carry-over */
  spillover?: boolean;
  /** V682: the registration is submitted or approved (add and drop): a spillover student's course is added only once the semester is paid */
  addDrop?: boolean;
  /** the classes the courses were added by: the draft's selection keeps them */
  onAdded: (offerings: string[]) => void;
  onClose: () => void;
  onViewRegistered: () => void;
}) {
  const router = useRouter();
  const [list, setList] = useState<CarryList | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [f, setF] = useState<CarryFilter>(NO_FILTER);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<CarryResult[] | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/bff/api/v1/me/registration/carry-overs?session=${encodeURIComponent(session)}&semester=${semester}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!live) return;
        if (!r.ok) { setProblem(j ?? { status: r.status, title: "Your earlier courses could not be read" }); return; }
        const data = j as CarryList;
        setList(data);
        setF((x) => ({ ...x, view: openingView(data.rows) }));
      })
      .catch(() => { if (live) setProblem({ status: 0, title: "Your earlier courses could not be read", detail: "Check your connection and open it again." }); });
    return () => { live = false; };
  }, [session, semester]);

  const rows = useMemo(() => list?.rows ?? [], [list]);
  const shown = useMemo(() => filterRows(rows, f), [rows, f]);
  // V791: the courses with no result on the portal apart, under their own heading
  const sections = useMemo(() => pickerSections(shown), [shown]);
  const sel = selection(rows, picked);
  const owedCount = countOwed(rows);
  const noResultCount = pickerSections(rows).noResultCount;
  // V691: the GST/EPS courses the GST fee holds, flagged before they are ticked
  const gstWait = useMemo(() => gstHeld(rows), [rows]);
  // V777: and the SIWES courses the SIWES fee holds (every SIWES course carries it): counted, with the SIWES page that takes the fee
  const siwesNotes = useMemo(() => siwesWaitNotes(siwesHeld(rows)), [rows]);
  const siwesPage = `/student/siwes?session=${encodeURIComponent(session)}`;
  // V682: a spillover student sees what the semester costs as soon as a course is ticked
  const quote = spillover && list?.fee && sel.count ? quoteWords(list.fee, sel.count, addDrop) : null;
  const toggle = (id: string) => setPicked((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });

  async function add() {
    if (!sel.count || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const courses = rows.filter((r) => picked.has(r.course_id) && tickable(r)).map((r) => r.course_id);
      const r = await fetch("/api/bff/api/v1/me/registration/carry-overs", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Reason": reasonHeader(`${courses.length} carry-over course${courses.length === 1 ? "" : "s"} added by the student`) },
        body: JSON.stringify({ session, semester, courses }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        setProblem(j ?? { status: r.status, title: "The carry-overs could not be added" });
        return;
      }
      const res = (j?.results ?? []) as CarryResult[];
      setResults(res);
      const offerings = res.filter((x) => x.added && x.offering).map((x) => String(x.offering));
      if (offerings.length) onAdded(offerings);
      const w = outcomeWords(res);
      notify(w.title, w.kind === "ok" ? undefined : "bad");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  // one level's courses, by semester, folded open or closed (the two sections fold apart: "m" the main list, "n" no result on the portal)
  const levelBlock = (g: { level: number; semesters: { semester: number; rows: CarryRow[] }[] }, section: "m" | "n") => {
    const key = `${section}${g.level}`;
    const open = !closed.has(key);
    const owed = g.semesters.reduce((n, s) => n + s.rows.filter(tickable).length, 0);
    return (
      <div key={key} className="mt-2" style={{ border: "1px solid var(--line)", borderRadius: 8 }}>
        <button type="button" className="row" aria-expanded={open}
          style={{ width: "100%", padding: "10px 12px", background: "var(--bg)", border: 0, borderRadius: 8, cursor: "pointer", justifyContent: "space-between" }}
          onClick={() => setClosed((c) => { const x = new Set(c); if (x.has(key)) x.delete(key); else x.add(key); return x; })}>
          <b>{g.level} LEVEL</b>
          <span className="sub2">{owed} to add · {g.semesters.reduce((n, s) => n + s.rows.length, 0)} listed {open ? "▲" : "▼"}</span>
        </button>
        {open ? g.semesters.map((s) => (
          <div key={s.semester} style={{ padding: "4px 12px 8px" }}>
            <div className="t-xs b700 sub2 mt-1">{semesterWord(s.semester).toUpperCase()} SEMESTER</div>
            {s.rows.map((r) => {
              const on = picked.has(r.course_id);
              const can = tickable(r);
              const siwes = siwesRowWords(r);
              return (
                <label key={r.course_id} className="row" style={{ gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)", alignItems: "flex-start", flexWrap: "wrap",
                  cursor: can ? "pointer" : "default", opacity: can || r.gst_held || siwes ? 1 : 0.75 }}>
                  <input type="checkbox" checked={on && can} disabled={!can || busy} onChange={() => toggle(r.course_id)}
                    aria-label={`Select ${r.shown_code} ${r.title}`} style={{ marginTop: 3, width: 18, height: 18 }} />
                  <div className="grow" style={{ minWidth: 200 }}>
                    <div><b className="tnum">{r.shown_code}</b> — {r.title}</div>
                    <div className="sub2">{r.level} Level · {semesterWord(r.course_semester)} Semester{r.both_semesters ? " (both semesters)" : ""}
                      {r.origin_session ? ` · last registered ${r.origin_session}` : ""}{r.last_grade ? ` · grade ${r.last_grade}` : ""}</div>
                    {r.reason ? <div className="sub2" style={!r.selectable && IN_OUTSTANDING_VIEW.includes(r.status) ? { color: "var(--red-deep)" } : undefined}>{r.reason}</div> : null}
                    {r.gst_held ? <div className="sub2 b600" style={{ color: "var(--red-deep)" }}>GST fee first{r.gst_to_pay ? ` — ${naira(Number(r.gst_to_pay))}` : ""}: pay it, then add this course.</div> : null}
                    {siwes ? <div className="sub2 b600" style={{ color: "var(--red-deep)" }}>{siwes.line}</div> : null}
                  </div>
                  {siwes ? <Pil kind="bad">{siwes.pill}</Pil> : null}
                  <Pil kind={statusKind(r.status)}>{statusWord(r.status)}</Pil>
                  <span className="tnum b600" style={{ minWidth: 44, textAlign: "right" }}>{r.units} CU</span>
                </label>
              );
            })}
          </div>
        )) : null}
      </div>
    );
  };

  const sub = list ? `${list.student.name} · ${list.student.matricNo ?? ""} · ${list.student.programme ?? ""} · ${list.student.level} Level · ${list.session} · ${semesterWord(list.semester)} Semester` : undefined;

  if (results) {
    const w = outcomeWords(results);
    return (
      <Modal title="ADD CARRY-OVER COURSES" sub={sub} wide onClose={onClose}
        foot={<><Btn kind="ghost" onClick={onClose}>CLOSE</Btn><Btn kind="primary" onClick={() => { onClose(); onViewRegistered(); }}>VIEW REGISTERED COURSES</Btn></>}>
        <Note kind={w.kind === "ok" ? "ok" : "bad"} title={w.kind === "ok" ? "Carry-over courses added successfully." : w.title}>
          {w.kind === "ok" ? w.title : "The courses added are on your registration; the others are listed with the reason."}
        </Note>
        {/* V690: a GST/EPS course is added once the GST fee is paid */}
        {results.some((x) => !x.added && x.code === "GST_PAYMENT_REQUIRED") ? (
          <Note kind="info" title="GST or EPS course: pay the GST fee first" action={<LinkBtn kind="primary" href={`/student/gst?session=${encodeURIComponent(session)}`}>PAY GST FEE</LinkBtn>}>
            One payment covers GST and EPS. Once it is confirmed, add the course again here.
          </Note>
        ) : null}
        {/* V777: a SIWES course is added once the SIWES fee is paid (a fee paid, or a window closed, between the list and the add) */}
        {siwesWaitNotes(siwesRefused(results)).map((x) => (
          <Note key={x.title} kind={x.kind} title={x.title} action={x.pay ? <LinkBtn kind="primary" href={siwesPage}>PAY SIWES FEE</LinkBtn> : undefined}>
            {x.words}
          </Note>
        ))}
        <div className="mt-2">
          {results.map((x) => (
            <div key={x.courseId} className="row" style={{ gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line)", alignItems: "flex-start", flexWrap: "wrap" }}>
              <Pil kind={x.added ? "ok" : "bad"}>{x.added ? "ADDED" : "NOT ADDED"}</Pil>
              <div className="grow" style={{ minWidth: 200 }}>
                <div className="b600 tnum">{x.courseCode ?? ""} <span className="b400">{x.title ?? ""}</span></div>
                {!x.added ? <div className="sub2" style={{ color: "var(--red-deep)" }}>{x.message ?? "It could not be added."}</div> : null}
              </div>
              {x.units != null ? <span className="tnum b600">{x.units} CU</span> : null}
            </div>
          ))}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="ADD CARRY-OVER COURSES" sub={sub} wide onClose={() => { if (!busy) onClose(); }}
      foot={
        <>
          <span className="sub2 tnum grow">Selected Carry-Over Courses: <b>{sel.count}</b> · Total Units: <b>{sel.units} CU</b>
            {quote && list?.fee?.stated ? <> · {semesterWord(semester)} Semester Fee: <b>{naira(quote.charge)}</b> · To Pay: <b className={quote.toPay >= 1 ? "ink-red" : "ink-green"}>{naira(quote.toPay)}</b></> : null}</span>
          <Btn kind="ghost" disabled={busy} onClick={onClose}>CLOSE</Btn>
          <Btn kind="urgent" disabled={!sel.count || busy} busy={busy} busyLabel="ADDING CARRY-OVER COURSES..." onClick={() => void add()}>ADD SELECTED CARRY-OVERS</Btn>
        </>
      }>
      {problem ? <ProblemNotice problem={problem} /> : null}
      {!list && !problem ? <div className="sub2">Reading your earlier courses…</div> : null}
      {list ? (
        <>
          <div className="sub2 mb-2">{spillover
            ? "In spillover you register only the courses you still owe — of your level and the levels before it. Each course you add is registered as a carry-over, and the semester's spillover fee is then owed."
            : "Select courses from previous levels that you have not cleared."}</div>
          {quote ? (
            <Note kind={quote.tone} title={quote.title}>{quote.body}</Note>
          ) : spillover && list.fee ? (
            <div className="sub2 mb-2">Tick a course to see the {semesterWord(semester).toLowerCase()} semester&rsquo;s spillover fee.</div>
          ) : null}
          {gstWait ? (
            <Note kind="bad" title={`GST fee first${gstWait.toPay ? ` — ${naira(gstWait.toPay)}` : ""}`}
              action={<LinkBtn kind="primary" href={`/student/gst?session=${encodeURIComponent(session)}`}>PAY GST FEE</LinkBtn>}>
              {gstWait.count === 1 ? "A GST or EPS course below is" : `${gstWait.count} GST or EPS courses below are`} added once the GST fee is paid. One payment covers GST and EPS.
            </Note>
          ) : null}
          {siwesNotes.map((x) => (
            <Note key={x.title} kind={x.kind} title={x.title} action={x.pay ? <LinkBtn kind="primary" href={siwesPage}>PAY SIWES FEE</LinkBtn> : undefined}>
              {x.words}
            </Note>
          ))}
          <Tabs label="Which courses" value={f.view} onChange={(v) => setF({ ...f, view: v })}
            items={[{ id: "OUTSTANDING", label: "ONLY OUTSTANDING", count: owedCount }, { id: "ALL", label: spillover ? "ALL YOUR COURSES" : "ALL PREVIOUS COURSES", count: rows.length }]} />
          <div className="row mt-2" style={{ flexWrap: "wrap", gap: "var(--s-2)", alignItems: "flex-end" }}>
            <Field id="co-q" label="Search" style={{ flex: "1 1 220px" }}>
              <input id="co-q" className="ctl" value={f.q} maxLength={60} placeholder="Course code, title, level or semester" onChange={(e) => setF({ ...f, q: e.target.value })} />
            </Field>
            <Field id="co-level" label="Level">
              <select id="co-level" className="ctl" value={f.level ?? ""} onChange={(e) => setF({ ...f, level: e.target.value ? Number(e.target.value) : null })}>
                <option value="">All levels</option>
                {levelsOf(rows).map((l) => <option key={l} value={l}>{l} Level</option>)}
              </select>
            </Field>
            <Field id="co-sem" label="Semester">
              <select id="co-sem" className="ctl" value={f.semester ?? ""} onChange={(e) => setF({ ...f, semester: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Both semesters</option><option value="1">First Semester</option><option value="2">Second Semester</option>
              </select>
            </Field>
            <Field id="co-group" label="Type">
              <select id="co-group" className="ctl" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value as CarryFilter["group"] })}>
                <option value="">All courses</option><option value="GST">GST</option><option value="EPS">EPS</option><option value="OTHER">Other</option>
              </select>
            </Field>
          </div>
          {f.view === "OUTSTANDING" && !owedCount && noResultCount ? (
            <div className="sub2 mt-2">No published result on the portal shows a course you failed. Your earlier results may be on the old portal: tick a course only if you did not pass it.</div>
          ) : null}
          {sections.main.map((g) => levelBlock(g, "m"))}
          {sections.noResult.length ? (
            <>
              <div className="b700 mt-3" role="heading" aria-level={3}>{NO_RESULT_HEADING}</div>
              <div className="sub2">Registered before with no result here, or of an earlier level with no record here. They are not counted as outstanding.</div>
              {sections.noResult.map((g) => levelBlock(g, "n"))}
            </>
          ) : null}
          {!sections.main.length && !sections.noResult.length ? (
            <div className="sub2 mt-2">
              {f.view === "OUTSTANDING" && rows.length ? "No outstanding course. Choose ALL PREVIOUS COURSES to see every earlier course."
                : rows.length ? "No course matches the search." : "You have no earlier course to carry over."}
            </div>
          ) : null}
        </>
      ) : null}
    </Modal>
  );
}
