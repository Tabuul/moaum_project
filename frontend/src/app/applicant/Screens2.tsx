"use client";

/**
 * Screening slip, screening result, admission status — proto/part13.html
 * applicantScreening, applicantScore and applicantStatus, as drawn, from the
 * record: the seat the Academic Office assigned, the result under the
 * session's own weighting, and the Board's decision once it is released.
 */
import { acceptanceOf, at, type Application } from "@/lib/applicant";
import { KvGrid, LinkBtn, Note, Panel, PBody, Tick, Tiles, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Bar, money } from "@/components/proto/blocks";
import { Rail, when } from "./common";
import { AdmissionStatusCheck } from "./Admission";
import { scoreReleased, screeningResultOpen, utmeMeetsCutoff } from "@/lib/applicant-score";

/* ── 4. screening slip: ScreeningSlip.tsx (V260) ── */

/* ── 5. screening result ── */

export function Score({ a }: { a: Application }) {
  const r = a.result;
  /* held from every applicant until their admission is decided (21 October 2026, V617): the score, the aggregate, the cut-off and
     where they stand come with the decision they may read — the API gives the result only then */
  if (!screeningResultOpen(a)) {
    return (
      <>
        <Note kind="info" title="Your screening result is shown once your admission is decided" action={<LinkBtn href="/applicant/status">Admission status</LinkBtn>}>
          Your Post-UTME score, how your aggregate was calculated, the cut-off for your programme and where you stand on the merit list appear here with your admission decision.
        </Note>
        <Rail a={a} />
      </>
    );
  }
  /* the sitter's (21 October 2026, V608, V610, V617): with the decision read, the API gives the result once the Academic Office has
     released the scores, and only for a score of the Post-UTME examination — a computed aggregate is never shown */
  if (!scoreReleased(a) || !r) {
    return (
      <>
        <Note kind="info" title="Scores are released when every batch has been screened">
          A score of the Post-UTME examination is shown here once the Academic Office releases the scores; a programme screened without the examination has no score to show.
        </Note>
        <Rail a={a} />
      </>
    );
  }
  const agg = r.aggregate;
  /* the programme's cut-off is a UTME cut-off (of 400): read against the UTME score, never the aggregate (of 100) */
  const above = utmeMeetsCutoff(r);
  const utmeContribution = r.utmeScaled != null ? Math.round(Number(r.utmeScaled) * r.weightUtme) / 100 : null;
  const screeningContribution = r.screening != null ? Math.round(Number(r.screening) * r.weightPutme) / 100 : null;
  return (
    <>
      <Tiles items={[
        ["UTME", String(r.utme ?? "—"), null, r.utmeScaled != null ? `of 400 · scaled to ${r.utmeScaled}` : "Direct Entry · no UTME"],
        ["Post-UTME screening", r.screening == null ? "—" : String(r.screening), null, r.screeningSource === "CBT" ? "of 100 · computer-based test" : r.screeningSource === "EXAM" ? (r.screening == null ? "your programme is screened by examination · score not yet entered" : "of 100 · the post-UTME examination") : r.screeningSource === "OLEVEL" ? "of 100 · your O’Level results, under the session’s grading" : "no screening component yet"],
        ["Aggregate", agg == null ? "—" : String(agg), null, `Weighted ${r.weightUtme} / ${r.weightPutme}`],
        ["UTME cut-off", r.cutoff == null ? "—" : String(r.cutoff), above === null ? null : above ? "var(--green-ink)" : "var(--red-ink)", r.cutoff == null ? "Not stated in the settings yet" : `of 400 · ${a.programme ?? ""} · this session`],
      ]} />
      {above === null ? (
        <Note kind="info" title="No cut-off is stated for your programme yet" />
      ) : (
        <Note kind={above ? "ok" : "bad"} title={above ? `Your UTME score meets the cut-off for ${a.programme}` : `Your UTME score is below the cut-off for ${a.programme}`}>
          {above ? "Meeting the cut-off does not by itself give you a place. Places are filled from the merit list, by aggregate, until the approved quota is full." : "You may still be considered for a related programme in the same faculty if places remain after the merit list is exhausted."}
        </Note>
      )}
      <Panel title="How your aggregate was calculated" right={`Weighting in force for ${a.session}`}>
        <DTable cols={["Component", "Raw|mid", "Of|mid", "Scaled|mid", "Weight|mid", "Contribution|num"]} rows={[
          ["UTME", <span className="tnum" key="r">{r.utme ?? "—"}</span>, <span className="tnum sub2" key="o">400</span>, <span className="tnum" key="s">{r.utmeScaled ?? "—"}</span>, <span className="tnum" key="w">{r.weightUtme}%</span>, <span className="tnum" key="c">{utmeContribution ?? "—"}</span>],
          ["Post-UTME screening", <span className="tnum" key="r">{r.screening ?? "—"}</span>, <span className="tnum sub2" key="o">100</span>, <span className="tnum" key="s">{r.screening ?? "—"}</span>, <span className="tnum" key="w">{r.weightPutme}%</span>, <span className="tnum" key="c">{screeningContribution ?? "—"}</span>],
          [<strong key="a">Aggregate</strong>, "", "", "", "", <strong className="tnum t-md" key="x">{agg ?? "—"}</strong>],
        ]} />
      </Panel>
      {r.meritPosition != null && r.applied != null ? (
        <Panel title="Where you stand" right={`Merit list, ${a.programme ?? ""}`}>
          <PBody>
            <div className="row" style={{ gap: "var(--s-4)" }}>
              <Bar pct={r.places ? Math.min(100, Math.round((r.meritPosition / r.places) * 100)) : Math.round((r.meritPosition / r.applied) * 100)} colour="var(--green)" />
              <div>
                <div className="t-md b700">Position {r.meritPosition} of {r.applied} with a released result{r.places ? ` · ${r.places} places` : ""}</div>
                <div className="sub2">Positions can move while the Board resolves ties and verifies results.</div>
              </div>
            </div>
          </PBody>
        </Panel>
      ) : null}
      <Note kind="info" title="If you think this score is wrong">
        Request a remark in writing at the Registry within seven days of release, quoting your application number.
      </Note>
    </>
  );
}

/* ── 6. admission status ── */

export function Status({ a }: { a: Application }) {
  /* V295: until an offer is read, this page is Admission Status Checking — for every applicant whose Post-UTME application is
     complete (V806: or whose decision the University has released), whatever the decision: closed, the fee to pay, or the check itself, made on opening and kept with its result */
  if (a.checking && !a.checking.past) {
    return (
      <>
        <AdmissionStatusCheck />
        <Rail a={a} />
        <Panel title="What your status can be" right="As the check returns it">
          <DTable cols={["Status", "What it means"]} rows={[
            [<Two key="o" a="Admitted" b="Offered a place" />, "Read the offer, accept it and pay the acceptance fee before the deadline, or the place is released."],
            [<Two key="o" a="Waiting list" b="Above the cut-off, but the quota is full" />, "You are offered a place only if an offered candidate fails to accept in time; check again later."],
            [<Two key="o" a="Not admitted" b="Not offered a place this session" />, "You may be considered for a related programme in the same faculty, or reapply next session."],
            [<Two key="o" a="Admission pending" b="Not yet finalised" />, "Check again when further admission processing is completed; the checking fee is not charged again."],
          ]} />
        </Panel>
      </>
    );
  }
  if (!at(a, 5) || !a.decision) {
    return (
      <>
        <Note kind="info" title="Your application is with the Admissions Board">
          Your admission status appears here and by email when released; no list circulates before it. Once offered: accept and pay the acceptance fee, then complete the online screening.
        </Note>
        <Rail a={a} />
        <Panel title="What the Board can decide" right="Three outcomes">
          <DTable cols={["Outcome", "What it means"]} rows={[
            [<Two key="o" a="Offered" b="A place on the merit list" />, "Accept the offer and pay the acceptance fee before the deadline, or the place is released."],
            [<Two key="o" a="Waiting list" b="Above the cut-off, but the quota is full" />, "You are offered a place only if an offered candidate fails to accept in time."],
            [<Two key="o" a="Not offered" b="Below the line for this programme" />, "You may be considered for a related programme in the same faculty, or reapply next session."],
          ]} />
        </Panel>
      </>
    );
  }
  const r = a.result;
  /* V724: the acceptance fee as stated now against what is confirmed — a balance after a revision is owed once, and the letter waits for it */
  const acc = acceptanceOf(a);
  if (a.decision !== "OFFERED") {
    return (
      <>
        <Note kind={a.decision === "WAITING" ? "info" : "bad"} title={a.decision === "WAITING" ? "You are on the waiting list" : "You were not offered a place this session"}>
          {a.decision === "WAITING" ? "You are above the cut-off, but the approved quota is full. You are offered a place only if an offered candidate fails to accept in time; this page changes the moment that happens." : "You may be considered for a related programme in the same faculty if places remain, or reapply next session."}{a.decisionNote ? ` ${a.decisionNote}` : ""}
        </Note>
        <Rail a={a} />
      </>
    );
  }
  return (
    <>
      <div className="card" style={{ borderTop: "4px solid var(--green)" }}>
        <PBody>
          <div className="row">
            <div style={{ width: 26, height: 26, borderRadius: "var(--r-pill)", background: "var(--green)", display: "flex", alignItems: "center", justifyContent: "center" }}><Tick size={14} colour="var(--surface)" /></div>
            <span className="eyebrow ink-green">Offer of provisional admission</span>
          </div>
          <div className="phead__t" style={{ fontFamily: "var(--serif)", fontSize: "var(--t-2xl)" }}>{a.programme}</div>
          <div className="sub2">{a.faculty ? `Faculty of ${a.faculty} · ` : ""}{a.entryLevel} Level &middot; {a.session} session &middot; released {when(a.decisionReleasedAt)}</div>
          <div className="hr" />
          <KvGrid pairs={[
            ["UTME score", <span className="tnum t-lg b700" key="u">{r?.utme ?? "—"}</span>],
            ["Screening", <span className="tnum t-lg b700" key="s">{r?.screening ?? "—"}</span>],
            ["Aggregate", <span className="tnum t-lg b700" key="a">{r?.aggregate ?? "—"}</span>],
            ["Merit position", <span className="tnum t-lg b700" key="m">{r?.meritPosition ?? "—"}{r?.applied ? ` of ${r.applied}` : ""}</span>],
          ]} />
        </PBody>
      </div>
      {at(a, 6) && acc.partPaid ? (
        /* V724: the acceptance fee revised after part of it was paid — the balance is owed once, and the letter waits for it */
        <Note kind="bad" title={`Acceptance fee balance of ${money(acc.balance)} to pay`} action={<LinkBtn kind="urgent" href="/applicant/accept">Pay outstanding balance</LinkBtn>}>
          You accepted this offer on {when(a.acceptedAt)}; the acceptance fee was then revised to {money(acc.feeDue)}, of which {money(acc.paidTotal)} is paid. Your place is held; only the balance is owed, never the full fee again. The admission letter is issued once the balance is paid.
        </Note>
      ) : at(a, 6) ? (
        <Note kind="ok" title={`You accepted this offer on ${when(a.acceptedAt)}`} action={<LinkBtn kind="primary" href="/applicant/clearance">Clearance checklist</LinkBtn>}>
          Your place is held. Document clearance is the next step.
        </Note>
      ) : a.declinedAt ? (
        <Note kind="bad" title={`You declined this offer on ${when(a.declinedAt)}`}>If you declined by mistake, write to the Academic Office quoting your application number: a decline is reversed only while your place has not been given to someone else.</Note>
      ) : (
        <Note kind="bad" title="Accept your offer" action={<LinkBtn kind="urgent" href="/applicant/accept">Accept the offer</LinkBtn>}>
          An offer that lapses cannot be reinstated, and the place goes to the next candidate on the waiting list.
        </Note>
      )}
      <Note kind="info" title="Provisional admission">
        A result that fails verification with WAEC, NECO or JAMB voids the admission at any point, including after graduation.
      </Note>
      {/* V724: the letter waits only for a balance owed after a revision of the fee (the part-paid truth), as the server's letter does */}
      {at(a, 6) && !acc.partPaid ? (
        <div className="row">
          <a href="/applicant/status/letter" target="_blank" rel="noopener" className="btn btn--primary">Print offer letter</a>
        </div>
      ) : at(a, 6) ? (
        <div className="sub2">The admission letter is issued once the acceptance fee of {money(acc.feeDue)} is paid in full; {money(acc.balance)} remains. <a className="lnk" href="/applicant/accept">Pay the balance</a>.</div>
      ) : null}
    </>
  );
}
