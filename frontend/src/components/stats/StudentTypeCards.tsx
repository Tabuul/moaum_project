"use client";

/** The student population by programme type (V469) on a dashboard: the total and one card a type — Undergraduate,
 *  Postgraduate, CCE, Preliminary, Sandwich, JUPEB and any other the registry has learners for — each opening the Student
 *  Query with that type applied. Under them, the students within the programme limit (not past the programme's length, so not
 *  in spillover) and a card for each level, 100 to 400 and 500 and 600 where students stand at them, counting the students at
 *  the level who are within the programme limit, each opening the Student Query with the filter it was counted with (what shows,
 *  and when, is lib/student-query.ts populationBlock). Counted by the one
 *  engine (/api/v1/stats/students/query/summary?population=true) within the office's scope, current students only; asked after
 *  the page has painted, so the dashboard is never held back by the count. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { LinkBtn, Note, Panel, PBody } from "@/components/proto/ui";
import { levelCaption, levelFigure, levelHref, populationBlock, withinLimitHref, type QuerySummary } from "@/lib/student-query";

const n = (v: number) => Number(v).toLocaleString("en-GB");

export function StudentTypeCards({ title = "Student population" }: { title?: string }) {
  const [d, setD] = useState<QuerySummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 60_000);
    (async () => {
      try {
        const r = await fetch("/api/bff/api/v1/stats/students/query/summary?status=CURRENT&population=true", { cache: "no-store", signal: ctl.signal });
        if (!live) return;
        if (!r.ok) { setFailed(true); return; }
        setD((await r.json()) as QuerySummary);
      } catch { if (live) setFailed(true); }
      finally { clearTimeout(timer); }
    })();
    return () => { live = false; ctl.abort(); };
  }, []);

  if (failed) {
    return <Note kind="bad" title="Unable to count the students by type" action={<LinkBtn href="/student-query">Open Student Query</LinkBtn>}>The figures could not be read just now. Please try again.</Note>;
  }
  if (!d) {
    return <Panel title={title} right={<span className="sub2">Counting from the register…</span>}><PBody><div className="sub2">Counting…</div></PBody></Panel>;
  }
  const bound = d.scope.programmeType;
  const pop = populationBlock(d, bound);
  return (
    <Panel title={title} right={<span className="row row--inline row--tight"><span className="sub2">{d.scope.label} · current students</span><LinkBtn kind="primary" size="sm" href="/student-query?status=CURRENT">Student Query</LinkBtn></span>}>
      <PBody>
        <div className="grid grid--4">
          {bound ? null : (
            <Link href="/student-query?status=CURRENT" className="tile stat-tile" title="Open every current student in your scope">
              <div className="eyebrow">Total students</div>
              <div className="n tnum">{n(d.total)}</div>
              <div className="c">All student types</div>
            </Link>
          )}
          {d.types.map((t) => (
            <Link key={t.code} href={`/student-query?type=${encodeURIComponent(t.code)}&status=CURRENT`} className="tile stat-tile" title={`Open the ${t.name} students`}>
              <div className="eyebrow">{t.name}</div>
              <div className="n tnum">{n(t.count)}</div>
              <div className="c">{t.name} students</div>
            </Link>
          ))}
          {!bound && d.requiresClassification ? (
            <Link href="/student-query?classification=REQUIRES_CLASSIFICATION" className="tile stat-tile" title="Open the students whose classification is to be decided">
              <div className="eyebrow">Requires classification</div>
              <div className="n tnum" style={{ color: "var(--amber-ink)" }}>{n(d.requiresClassification)}</div>
              <div className="c">In no type until the Academic Office decides</div>
            </Link>
          ) : null}
        </div>
        {pop ? (
          <>
            <div className="eyebrow" style={{ margin: "14px 0 8px" }}>{pop.heading}</div>
            <div className="grid grid--4">
              {pop.withinLimit !== null ? (
                <Link href={withinLimitHref()} className="tile stat-tile"
                  title="Current students the cohort engine does not place past their programme's length (the Student Query's Not spillover). Postgraduate and JUPEB students, whose length the cohort engine does not assess, and the newly admitted are counted here.">
                  <div className="eyebrow">Within programme limit</div>
                  <div className="n tnum">{n(pop.withinLimit)}</div>
                  <div className="c">{pop.spillover > 0 ? `Not past the programme's length · ${n(pop.spillover)} in spillover` : "Not past the programme's length"}</div>
                </Link>
              ) : null}
              {pop.levels.map((l) => (
                <Link key={l.level} href={levelHref(l.level)} className="tile stat-tile" title={`Open the ${l.level} Level students within the programme limit: the current students on record at this level, not those in spillover`}>
                  <div className="eyebrow">{l.level} Level</div>
                  <div className="n tnum">{n(levelFigure(l))}</div>
                  <div className="c">{levelCaption(l, n)}</div>
                </Link>
              ))}
            </div>
          </>
        ) : null}
      </PBody>
    </Panel>
  );
}
