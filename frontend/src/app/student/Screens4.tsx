"use client";

/**
 * Results — proto/part29.html sResults and proto/part4.html studentSlip, as
 * drawn — from the published sheets and nothing else: a grade appears the
 * moment Senate approves that set, and until the minute exists there is
 * nothing to show but the desk the sheet is on.
 */
import Link from "next/link";
import type { Results, ResultRow } from "@/lib/student-portal";
import { GRADE_COLOUR, STAGE_LABEL, isSummer, semesterName } from "@/lib/student-portal";
import { Btn, LinkBtn, Note, Panel, PBody, Pil, Tick, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { onDay } from "./common";
import { shownCode } from "@/lib/course-code";
import { retakeWords, slipCarryOvers } from "@/lib/carry-state";
import { withSummer, withheldLine, withheldNote, withheldOf } from "@/lib/results-withheld";

/** V422: how an outcome other than a grade reads to the student */
const OUTCOME_WORD: Record<string, string> = { ABSENT: "ABS", WITHHELD: "Withheld", INCOMPLETE: "Incomplete", MALPRACTICE: "Malpractice case", EXEMPTED: "Exempted" };
const HELD_OUTCOMES = ["WITHHELD", "INCOMPLETE", "MALPRACTICE"];
/** V754: a semester's name on the results — semester 3 of a session that had a Summer Semester is the Summer, kept capitalised in a sentence */
const semWord = (r: Results, session: string, n: number) => semesterName(n, isSummer(r.summerSessions, session, n));
const lower = (w: string) => (w === "Summer" ? w : w.toLowerCase());
/** V756: the withheld semesters, each knowing whether it was the student's Summer (its own flag, else the answer's summerSessions) —
 *  a Summer's results wait only on a balance from an earlier session, never on the school fees up to it */
const heldOf = (r: Results) => withSummer(r.withheldSemesters, r.summerSessions);

function group(rows: ResultRow[]): { session: string; semester: number; rows: ResultRow[] }[] {
  const out: { session: string; semester: number; rows: ResultRow[] }[] = [];
  for (const r of rows) {
    let g = out.find((x) => x.session === r.session && x.semester === r.semester);
    if (!g) { g = { session: r.session, semester: r.semester, rows: [] }; out.push(g); }
    g.rows.push(r);
  }
  return out;
}

export function ResultsScreen({ r }: { r: Results }) {
  const groups = group(r.rows);
  const latest = groups[groups.length - 1];
  const live = latest ? latest.rows.filter((x) => x.published) : [];
  const waiting = latest ? latest.rows.filter((x) => !x.published) : [];
  const sem = latest ? r.semesters.find((s) => s.session === latest.session && s.semester === latest.semester) : undefined;
  // V667: results are withheld semester by semester — the semesters paid for show, a withheld one is named with what is outstanding
  const withheld = heldOf(r);
  const held = withheldNote(withheld);
  const latestHeld = latest ? withheldOf(withheld, latest.session, latest.semester) : null;
  return (
    <>
      {held ? (
        <Note kind="bad" title={held.title} action={<LinkBtn kind="urgent" href="/student/fees">Fees &amp; payments</LinkBtn>}>{held.body}</Note>
      ) : null}
      {latestHeld ? null : !latest ? (
        <Note kind="info" title="Nothing is registered against you yet">Results follow an approved course registration.</Note>
      ) : live.length === 0 ? (
        <Note kind="info" title={`Your ${latest.session} ${lower(semWord(r, latest.session, latest.semester))}-semester results are not published yet`}>
          Each course below shows the desk holding it. Grades appear once Senate approves the set.
        </Note>
      ) : waiting.length ? (
        <Note kind="info" title={`${live.length} of your ${latest.rows.length} courses are published`}>
          The rest are still being approved. Your GPA covers the {sem?.units ?? 0} units released so far.
        </Note>
      ) : (
        <Note kind="ok" title={`All ${latest.rows.length} courses are published${live[0]?.senate_minute ? ` under minute ${live[0].senate_minute}` : ""}`}>
          Released {onDay(live[0]?.published_at)}. Your semester results are available below.
        </Note>
      )}
        <>
          <Tiles items={[
            ["This semester", sem?.gpa != null ? String(sem.gpa) : "—", sem?.gpa != null ? "var(--green-ink)" : "var(--faint)", sem?.gpa != null ? `GPA on ${sem.units} units released` : "No course released yet"],
            ["Cumulative", r.cgpa != null ? String(r.cgpa) : "—", null, r.cgpa != null ? "On every published semester" : "Nothing published yet"],
            ["Standing", r.standing ?? "—", null, "On the CGPA so far"],
            ["Units this semester", latest ? String(latest.rows.reduce((n, x) => n + x.units, 0)) : "0", null, "Registered and approved"],
          ]} />
          {latest ? (
            <Panel title={`${latest.session} · ${semWord(r, latest.session, latest.semester)} semester`} right={live.length ? `Published${live[0]?.senate_minute ? ` under ${live[0].senate_minute}` : ""}` : "In the approval chain"}>
              <DTable cols={["Course", "Units|mid", "Score|mid", "Grade|mid", "Points|mid", "Where it is", "Taught by"]} rows={latest.rows.map((c) => {
                const st = STAGE_LABEL[c.stage] ?? [c.stage, ""];
                const taught = <span className="sub2" key="h">{c.lecturer || "—"}</span>;
                if (!c.published) return [<Two key="c" a={<span className="tnum">{shownCode(c.code_as_taken ?? c.course_code)}</span>} b={c.title} />, <span className="tnum" key="u">{c.units}</span>, <span className="sub2" key="s">—</span>, <span className="sub2" key="g">—</span>, <span className="sub2" key="p">—</span>, <Pil kind="info" key="w">{st[0]}</Pil>, taught];
                // V667: published, but withheld until the semester's fees are paid
                if (c.withheld) return [<Two key="c" a={<span className="tnum">{shownCode(c.code_as_taken ?? c.course_code)}</span>} b={c.title} />, <span className="tnum" key="u">{c.units}</span>, <span className="sub2" key="s">—</span>, <span className="sub2" key="g">—</span>, <span className="sub2" key="p">—</span>, <Pil kind="bad" key="w">Withheld · fees</Pil>, taught];
                // V422: an absence is an F; withheld, incomplete and malpractice are held for the Senate (not counted, not owed); an exemption is neither
                if (c.outcome !== "GRADED") return [<Two key="c" a={<span className="tnum">{shownCode(c.code_as_taken ?? c.course_code)}</span>} b={c.title} />, <span className="tnum" key="u">{c.units}</span>, <Pil kind={c.outcome === "ABSENT" ? "bad" : c.outcome === "EXEMPTED" ? "grey" : "warn"} key="s">{OUTCOME_WORD[c.outcome ?? ""] ?? c.outcome}</Pil>, <b key="g" style={{ color: c.grade ? GRADE_COLOUR[c.grade] ?? "var(--ink)" : undefined }}>{c.grade ?? "—"}</b>, <span className="tnum" key="p">{c.points ?? "—"}</span>, HELD_OUTCOMES.includes(c.outcome ?? "") ? <Pil kind="warn" key="w">Held for the Senate</Pil> : <Pil kind="ok" key="w">Published</Pil>, taught];
                return [<Two key="c" a={<span className="tnum">{shownCode(c.code_as_taken ?? c.course_code)}</span>} b={c.title} />, <span className="tnum" key="u">{c.units}</span>, <b className="tnum" key="s">{c.total}</b>, <b key="g" style={{ color: GRADE_COLOUR[c.grade ?? ""] ?? "var(--ink)" }}>{c.grade}</b>, <span className="tnum" key="p">{c.points}</span>, <Pil kind="ok" key="w">Published</Pil>, taught];
              })} />
              <div className="row" style={{ padding: "0 var(--s-4) var(--s-4)" }}>
                {live.length && !latestHeld ? <LinkBtn kind="primary" size="md" href={`/student/results/${encodeURIComponent(latest.session)}/${latest.semester}`}>Semester Results</LinkBtn> : null}
                <Btn kind="ghost" disabled title="Arrives with the credentials module">Official transcript</Btn>
              </div>
            </Panel>
          ) : null}
          <Panel title="Academic summary" right="Senate-approved results only · CUR·CUE·WGP·GPA per semester, TCR·TCE·TWGP·CGPA cumulative">
            <DTable cols={["Session · Semester", "CUR|mid", "CUE|mid", "WGP|mid", "GPA|mid", "TCR|mid", "TCE|mid", "TWGP|mid", "LCGPA|mid", "CGPA|mid", "|num"]} rows={r.semesters.map((h) => [
              <span key="s"><span className="tnum">{h.session}</span> · {semWord(r, h.session, h.semester)}</span>,
              <span className="tnum" key="cur">{h.cur}</span>, <span className="tnum" key="cue">{h.cue}</span>, <span className="tnum" key="wgp">{h.wgp}</span>,
              <b className="tnum" key="g">{h.gpa ?? "—"}</b>,
              <span className="tnum" key="tcr">{h.tcr}</span>, <span className="tnum" key="tce">{h.tce}</span>, <span className="tnum" key="twgp">{h.twgp}</span>,
              <span className="tnum sub2" key="l">{h.lcgpa ?? "—"}</span>, <b className="tnum" key="c">{h.cgpa ?? "—"}</b>,
              h.withheld && h.published_count ? <Pil key="a" kind="bad">Withheld · fees</Pil>
                : h.published_count ? <LinkBtn key="a" kind="ghost" href={`/student/results/${encodeURIComponent(h.session)}/${h.semester}`}>Open</LinkBtn> : <span className="sub2" key="a">—</span>,
            ])} />
            {!r.semesters.length ? <PBody><div className="sub2">No semester has a published result yet.</div></PBody> : (
              <PBody><div className="sub2">CUR units registered · CUE earned · WGP weighted grade points · TCR/TCE/TWGP running totals · LCGPA previous CGPA. Full broadsheet: <Link href="/student/broadsheet">Result broadsheet</Link>.</div></PBody>
            )}
          </Panel>
          {r.carryovers.length ? (
            <Note kind="bad" title={`${r.carryovers.length} carryover${r.carryovers.length === 1 ? "" : "s"}`}>
              {r.carryovers.map((c) => { const t = retakeWords(c); return `${shownCode(c.course_code)} (${c.failed_in}${t ? `; ${t.charAt(0).toLowerCase()}${t.slice(1)}` : ""})`; }).join(", ")} will be added to your next registration automatically. You do not need to request {r.carryovers.length === 1 ? "it" : "them"}.
            </Note>
          ) : null}
        </>
    </>
  );
}

export function Slip({ r, session, semester }: { r: Results; session: string; semester: number }) {
  const rows = r.rows.filter((x) => x.session === session && x.semester === semester && x.published);
  const sem = r.semesters.find((s) => s.session === session && s.semester === semester);
  const held = withheldOf(heldOf(r), session, semester);
  if (held) {
    return <Note kind="bad" title="This semester's results are withheld" action={<LinkBtn kind="urgent" href="/student/fees">Fees &amp; payments</LinkBtn>}>{withheldLine(held)}</Note>;
  }
  if (!rows.length) {
    return <Note kind="info" title="No statement for this semester">Nothing is published for this semester yet.</Note>;
  }
  const passed = rows.filter((x) => x.outcome === "GRADED" && (x.points ?? 0) > 0).reduce((n, x) => n + x.units, 0);
  const registered = rows.reduce((n, x) => n + x.units, 0);
  const gp = rows.filter((x) => x.outcome === "GRADED").reduce((n, x) => n + x.units * Number(x.points ?? 0), 0);
  // V791: the slip names as carry-overs only the courses the record owes now (r.carryovers, registration.carryovers) — never a fail since
  // passed at another sitting, nor an elective's
  const carried = slipCarryOvers(rows, r.carryovers);
  return (
    <>
      <div className="card" style={{ background: "var(--chrome)", borderColor: "var(--chrome)" }}><div className="card__body">
        <div className="row" style={{ gap: "var(--s-6)" }}>
          <div><div className="eyebrow" style={{ color: "var(--chrome-ink)" }}>Semester GPA</div><div className="tnum b700" style={{ fontSize: "var(--t-3xl)", color: "var(--surface)", letterSpacing: "-.8px" }}>{sem?.gpa ?? "—"}</div></div>
          <div><div className="eyebrow" style={{ color: "var(--chrome-ink)" }}>Cumulative</div><div className="tnum b700" style={{ fontSize: "var(--t-3xl)", color: "var(--surface)", letterSpacing: "-.8px" }}>{sem?.cgpa ?? "—"}</div></div>
        </div>
        {r.standing ? <div className="row" style={{ background: "var(--green)", borderRadius: "var(--r)", padding: "var(--s-2) var(--s-3)" }}><Tick size={15} colour="#fff" /><span className="b600" style={{ color: "var(--surface)" }}>{r.standing}</span></div> : null}
      </div></div>
      <div className="card"><div className="tablewrap" tabIndex={0}><table className="tbl--data">
        <thead><tr><th>Course</th><th className="mid">Unit</th><th className="mid">Score</th><th className="mid">Grade</th></tr></thead>
        <tbody>
          {rows.map((x) => <tr key={x.course_code}><td><strong className="tnum">{shownCode(x.code_as_taken ?? x.course_code)}</strong><div className="sub2">{x.title}</div></td><td className="mid tnum">{x.units}</td><td className="mid tnum">{x.outcome === "GRADED" ? x.total : x.outcome}</td><td className="mid b700" style={{ color: GRADE_COLOUR[x.grade ?? ""] ?? "var(--ink)" }}>{x.grade ?? "—"}</td></tr>)}
          <tr><td className="b700">Units registered {registered} · passed {passed}</td><td colSpan={3} className="num b700 ink-muted">GP {gp.toFixed(1)}</td></tr>
        </tbody>
      </table></div></div>
      {carried.owed.length ? (
        <Note kind="bad" title={`${carried.owed.length} carryover${carried.owed.length === 1 ? "" : "s"}`}>{carried.owed.map((x) => shownCode(x.code_as_taken ?? x.course_code)).join(", ")} will be added to your next registration automatically. You do not need to request {carried.owed.length === 1 ? "it" : "them"}.</Note>
      ) : null}
      {carried.notOwed.length ? (
        <div className="sub2">{carried.notOwed.map((x) => shownCode(x.code_as_taken ?? x.course_code)).join(", ")}: failed here, but not a carry-over now — your record does not owe {carried.notOwed.length === 1 ? "it" : "them"}.</div>
      ) : null}
      <div className="row">
        <a href={`/student/results/${encodeURIComponent(session)}/${semester}/pdf`} target="_blank" rel="noopener" className="btn btn--primary">Download result slip</a>
        <LinkBtn kind="ghost" size="md" href="/student/results">All results</LinkBtn>
      </div>
      <div className="sub2">Published {onDay(rows[0]?.published_at)} after Senate approval{rows[0]?.senate_minute ? ` · minute ${rows[0].senate_minute}` : ""}.</div>
    </>
  );
}

/** s/broadsheet — the student's own results as a broadsheet: each semester's courses, then its
 *  summary line (CUR·CUE·WGP·GPA this semester; TCR·TCE·TWGP·LCGPA·CGPA cumulative). */
export function Broadsheet({ r }: { r: Results }) {
  // V667: a withheld semester is named with what is outstanding; every semester paid for shows
  const withheld = heldOf(r);
  const held = withheldNote(withheld);
  const groups = group(r.rows.filter((x) => x.published));
  const semOf = (s: string, n: number) => r.semesters.find((x) => x.session === s && x.semester === n);
  return (
    <>
      {held ? <Note kind="bad" title={held.title} action={<LinkBtn kind="urgent" href="/student/fees">Fees &amp; payments</LinkBtn>}>{held.body}</Note> : null}
      <Tiles items={[
        ["Name", r.name, null, `${r.matricNo} · ${r.programme}`],
        ["Level", `${r.level} Level`, null, "Current"],
        ["CGPA", r.cgpa != null ? String(r.cgpa) : "—", null, "On every published semester"],
        ["Standing", r.standing ?? "—", null, "On the CGPA so far"],
      ]} />
      {groups.length ? groups.map((g) => {
        const sm = semOf(g.session, g.semester);
        const w = withheldOf(withheld, g.session, g.semester);
        if (w) return (
          <Panel key={`${g.session}-${g.semester}`} title={`${g.session} · ${semWord(r, g.session, g.semester)} semester`} right={<Pil kind="bad">Withheld · fees</Pil>}>
            <PBody><div className="sub2">{g.rows.length} course{g.rows.length === 1 ? "" : "s"} published. {withheldLine(w)}</div></PBody>
          </Panel>
        );
        return (
          <Panel key={`${g.session}-${g.semester}`} title={`${g.session} · ${semWord(r, g.session, g.semester)} semester`}
            right={sm ? `GPA ${sm.gpa ?? "—"} · CGPA ${sm.cgpa ?? "—"}` : undefined}>
            <div className="tablewrap" tabIndex={0}><table className="tbl--data" style={{ minWidth: 520 }}>
              <thead><tr>
                <th>Course</th><th>Title</th><th className="mid">Unit</th><th className="mid">CA</th><th className="mid">Exam</th><th className="mid">Total</th><th className="mid">Grade</th><th className="mid">Point</th>
              </tr></thead>
              <tbody>
                {g.rows.map((c) => (
                  <tr key={c.course_code}>
                    <td className="tnum b600">{shownCode(c.code_as_taken ?? c.course_code)}</td>
                    <td>{c.title}</td>
                    <td className="mid tnum">{c.units}</td>
                    <td className="mid tnum">{c.outcome === "GRADED" ? (c.ca ?? "—") : "—"}</td>
                    <td className="mid tnum">{c.outcome === "GRADED" ? (c.exam ?? "—") : "—"}</td>
                    <td className="mid tnum">{c.outcome === "GRADED" ? (c.total ?? "—") : (c.outcome ? c.outcome.charAt(0) + c.outcome.slice(1).toLowerCase() : "—")}</td>
                    <td className="mid tnum b700" style={{ color: c.grade ? GRADE_COLOUR[c.grade] : undefined }}>{c.grade ?? "—"}</td>
                    <td className="mid tnum">{c.points ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            {sm ? (
              <PBody style={{ borderTop: "1px solid var(--line-2)" }}>
                <div className="tnum row t-sm" style={{ gap: "var(--s-1) var(--s-4)" }}>
                  <span><b>CUR</b> {sm.cur}</span><span><b>CUE</b> {sm.cue}</span><span><b>WGP</b> {sm.wgp}</span><span><b>GPA</b> {sm.gpa ?? "—"}</span>
                  <span className="ink-faint">|</span>
                  <span><b>TCR</b> {sm.tcr}</span><span><b>TCE</b> {sm.tce}</span><span><b>TWGP</b> {sm.twgp}</span><span><b>LCGPA</b> {sm.lcgpa ?? "—"}</span><span><b>CGPA</b> {sm.cgpa ?? "—"}</span>
                </div>
              </PBody>
            ) : null}
          </Panel>
        );
      }) : <Panel title="No published results yet"><PBody><div className="sub2">A semester appears here once Senate approves its results.</div></PBody></Panel>}
      <p className="sub2" style={{ maxWidth: "80ch" }}>CUR credit units registered · CUE credit units earned · WGP weighted grade points · GPA the semester average · TCR/TCE/TWGP the running totals · LCGPA the previous semester&rsquo;s CGPA · CGPA the cumulative average.</p>
      {groups.length ? (
        <div className="row">
          <a href="/student/broadsheet/pdf" target="_blank" rel="noopener" className="btn btn--primary">Print broadsheet</a>
        </div>
      ) : null}
    </>
  );
}
