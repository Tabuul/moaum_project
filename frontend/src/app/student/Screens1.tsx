"use client";

/**
 * The student's dashboard and profile — proto/part3.html studentDashboard,
 * proto/part4.html studentProfile, as drawn — from the register: the fees
 * position under the scheme in force, the registration's stage, the
 * results published, and the contact details the student may change.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import type { GstView, Me, MeCore } from "@/lib/student-portal";
import { semesterName } from "@/lib/student-portal";
import { num as owedNum, type OutstandingFees } from "@/lib/outstanding-fees";
import { OutstandingFeesCard } from "./OutstandingFees";
import type { StudentRecord } from "@/lib/student";
import { Btn, Ico, KvGrid, LinkBtn, Note, Panel, PBody, Pil, Two } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { Field, Passport, Step } from "@/components/proto/blocks";
import { ProblemNotice } from "@/components/ProblemNotice";
import { naira, onDay, useAct, when } from "./common";
import { SpilloverCard } from "./SpilloverCard";
import { gstPayState } from "@/lib/gst-payable";
import { PasswordInput } from "@/components/PasswordInput";
import type { OwedCourse } from "@/lib/carry-over";
import { outstandingLines, registeredCarryCount } from "@/lib/carry-state";
import { bandWords, creditWords, isLive, isTransferPurpose, overpaidWords, owedNow, payLabel, type TransferFeeView } from "@/lib/transfer-fee";
import { isSummerPurpose } from "@/lib/summer";
import { isSiwesPurpose } from "@/lib/siwes";

/** the student's bio-data as a clean, read-only profile card on the dashboard. The full record
 *  (personal, origin, contact, family, next-of-kin) is read from /me/biodata; the JAMB registration
 *  number shows for returning students who carry one. Editing lives on the biodata page. */
function StudentDetails({ s }: { s: Me }) {
  const [rec, setRec] = useState<StudentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    fetch("/api/bff/api/v1/me/biodata")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive) { setRec(j); setLoading(false); } })
      .catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const bio = rec?.biodata ?? [];
  const v = (field: string) => bio.find((b) => b.field === field)?.value?.trim() || null;
  const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null);
  const sex = rec?.student.sex === "M" ? "Male" : rec?.student.sex === "F" ? "Female" : null;
  const dob = fmtDate(rec?.student.dateOfBirth);
  const jamb = rec?.student.jambRegNo?.trim() || null;

  // one section = a heading and the fields under it that actually have a value (empties are hidden for a clean look)
  const sections: { title: string; pairs: [string, ReactNode][] }[] = [];
  const push = (title: string, pairs: ([string, ReactNode | null | undefined])[]) => {
    const kept = pairs.filter((p) => p[1]) as [string, ReactNode][];
    if (kept.length) sections.push({ title, pairs: kept });
  };
  push("Personal", [
    ["Sex", sex], ["Date of birth", dob], ["Marital status", v("marital_status")],
    ["Religion", v("religion")], ["Blood group", v("blood_group")], ["Genotype", v("genotype")],
  ]);
  push("Origin", [
    ["Nationality", v("nationality")], ["State of origin", v("state_of_origin")],
    ["Local government", v("lga")], ["Place of birth", v("place_of_birth")], ["Ethnic group", v("ethnic_group")],
  ]);
  push("Contact", [
    ["Phone", s.contact.phone ?? s.contact.reach_phone], ["Email", s.contact.email ?? s.contact.reach_email],
    ["Contact address", s.contact.address], ["Permanent address", v("permanent_address") ?? v("home_address")],
  ]);
  push("Family & next of kin", [
    ["Guardian", v("guardian_name")], ["Guardian address", v("guardian_address")],
    ["Sponsor", v("sponsor_name")], ["Sponsor address", v("sponsor_address")],
    ["Next of kin", v("kin_name")], ["Relationship", v("kin_relationship")],
    ["Next-of-kin phone", v("kin_mobile")], ["Next-of-kin address", v("kin_address")],
  ]);

  return (
    <Panel title="Student details" right="Your record on the register">
      <PBody>
        <div className="row row--top" style={{ gap: "var(--s-4)" }}>
          <Passport w={104} h={128} radius={6} src={s.hasPhoto ? `/api/bff/api/v1/me/passport?v=${encodeURIComponent(s.matricNo ?? s.admissionNo ?? s.id)}` : null} />
          <div className="grow" style={{ minWidth: 240 }}>
            <div className="phead__t">{s.name}</div>
            <div className="sub2 tnum mt-1">{s.matricNo ?? s.admissionNo}</div>
            <div className="sub2 mt-1">{s.programme} &middot; {s.department}</div>
            <div className="sub2">{s.faculty}</div>
            <div className="row mt-2">
              <span className={`pill ${s.status === "ACTIVE" ? "pill--ok" : "pill--info"}`}><span className="dot" style={{ background: s.status === "ACTIVE" ? "var(--green)" : "var(--chrome)" }} />{s.status.charAt(0) + s.status.slice(1).toLowerCase()}</span>
              <Pil kind="info">{s.level} Level</Pil>
              <Pil kind="grey">{s.entryMode} · {s.entrySession}</Pil>
              {s.effectiveCohort && s.effectiveCohort !== s.entrySession ? <Pil kind="grey" title={s.cohortSource === "MERGED" ? `${s.entrySession} was merged into ${s.effectiveCohort}; your entry session stays ${s.entrySession}` : s.cohortSource === "COHORT_START" ? `Your first year of study was ${s.effectiveCohort}, the session after admission; your entry session stays ${s.entrySession}` : `Your record is read with the ${s.effectiveCohort} cohort; your entry session stays ${s.entrySession}`}>Cohort {s.effectiveCohort}</Pil> : null}
              {s.spilloverState && s.spilloverState.startsWith("SPILLOVER") ? <Pil kind="warn">{s.spilloverState === "SPILLOVER_LIMIT_REACHED" ? "Spillover limit reached" : `Spillover year ${s.spilloverYears ?? ""}`}</Pil> : null}
            </div>
            <div className="mt-3" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "2px var(--s-4)" }}>
              {([["Matriculation number", s.matricNo], ["Admission number", s.admissionNo], jamb ? ["JAMB registration number", jamb] : null, ["CGPA", s.cgpa != null ? String(s.cgpa) : null],
                 s.jambYear ? ["Entry / JAMB year", String(s.jambYear)] : null, ["Current session", s.session],
                 s.expectedCompletion ? ["Expected completion", s.expectedCompletion] : null].filter(Boolean) as [string, string | null][]).map(([k, val]) => val ? (
                <div key={k} className="kv"><span className="k">{k}</span><span className="v tnum">{val}</span></div>
              ) : null)}
            </div>
          </div>
        </div>

        {loading ? <div className="sub2 mt-4">Loading your details…</div> : null}
        {/* one uniform column track for every section, so the columns line up down the whole card and a
            section with two fields reads as tidily as one with eight (auto-fill packs left, never stretches) */}
        {sections.map((sec, si) => (
          <div key={sec.title} style={{ marginTop: "var(--s-5)", paddingTop: si ? "var(--s-4)" : 0, borderTop: si ? "1px solid var(--line-2)" : undefined }}>
            <div className="eyebrow mb-3">{sec.title}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", columnGap: "var(--s-7)", rowGap: "var(--s-4)", maxWidth: 1160 }}>
              {sec.pairs.map(([k, val], i) => (
                <div key={i} className="kv">
                  <span className="k">{k}</span>
                  <span className="v">{val}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="sub2 mt-4">Update your contact details on the <Link href="/student/biodata">bio-data page</Link>.</div>
      </PBody>
    </Panel>
  );
}

function Quick({ icon, title, sub, href }: { icon: string; title: string; sub: string; href: string | null }) {
  const inner = (
    <>
      <Ico name={icon} size={20} stroke={href ? "var(--chrome)" : "var(--faint)"} w={1.7} />
      <div className="b600 mt-1" style={{ fontSize: "var(--t-base)" }}>{title}</div>
      <div className="c">{sub}</div>
    </>
  );
  return href ? <Link href={href} className="tile" style={{ textAlign: "left", alignItems: "flex-start", textDecoration: "none" }}>{inner}</Link>
    : <button type="button" className="tile" style={{ textAlign: "left", alignItems: "flex-start" }} disabled>{inner}</button>;
}

/** V727: the inter-departmental transfer on the dashboard — the fee, what is paid here and on the old portal, what is outstanding, where
 *  the application stands — or the old portal's payments awaiting an application. The page shows it only when there is one of these. */
function TransferCard({ t }: { t: TransferFeeView }) {
  const credit = t.credit && owedNum(t.credit.total) > 0 ? t.credit : null;
  const p = t.payment && (isLive(t.payment.state) || !credit) ? t.payment : null;
  if (!p) {
    if (!credit) return null;
    return (
      <Panel title="Inter-departmental transfer" right={<Pil kind="info">AWAITING YOUR APPLICATION</Pil>}>
        <PBody>
          <KvGrid cls="grid--4" pairs={[
            ["Transfer fee", t.fee != null ? naira(t.fee) : "Not yet stated"],
            ["Paid on the old portal", <span key="o" className="tnum">{naira(owedNum(credit.total))}</span>],
            ["Outstanding", "Nothing until you apply"],
            ["Apply", <LinkBtn key="a" kind="primary" size="sm" href="/student/transfer">APPLY FOR TRANSFER</LinkBtn>],
          ]} />
          <div className="sub2 mt-1">{creditWords(credit, "page")}</div>
        </PBody>
      </Panel>
    );
  }
  // a declined application owes nothing more: its standing is said, not the band of its payments
  const closed = !isLive(p.state) && p.state !== "EFFECTED";
  const [word, tone] = closed ? [p.stageLabel ?? p.state, "grey" as const] : bandWords(p.band);
  const label = payLabel(p);
  const owed = owedNow(p);
  const old = owedNum(p.oldPortalPaid);
  const over = overpaidWords(p);
  return (
    <Panel title="Inter-departmental transfer" right={<Pil kind={tone}>{word.toUpperCase()}</Pil>}>
      <PBody>
        <KvGrid cls="grid--4" pairs={[
          ["Transfer fee", p.feeDue != null ? naira(owedNum(p.feeDue)) : "Not yet stated"],
          ["Paid", <span key="p" className="tnum">{naira(owedNum(p.paidTotal))}{old > 0 ? <span className="sub2"> · {naira(old)} on the old portal</span> : null}</span>],
          ["Outstanding", p.feeDue != null ? <b key="b" className="tnum" style={{ color: owed > 0 ? "var(--red-ink)" : "var(--green-ink)" }}>{naira(owed)}</b> : "—"],
          ["Status", p.stageLabel ?? "—"],
          [label ? "Pay" : "More", <LinkBtn key="l" kind={label ? "primary" : "ghost"} size="sm" href="/student/transfer">{label ?? "VIEW TRANSFER"}</LinkBtn>],
        ]} />
        {over ? <div className="sub2 mt-1">{over}</div> : null}
        {owed > 0 && owedNum(p.paidTotal) > 0 ? <div className="sub2 mt-1">The Academic Office gives its final approval once the whole fee is paid.</div> : null}
      </PBody>
    </Panel>
  );
}

export function Dashboard({ s, gst = null, outstanding = null, transfer = null }: { s: Me; gst?: GstView | null; outstanding?: OutstandingFees | null; transfer?: TransferFeeView | null }) {
  // V720: what is owed across every session of the record, past and current
  const owedTotal = outstanding ? owedNum(outstanding.summary.outstanding) : 0;
  const f = s.fees;
  const cleared = f.clearsRegistration === true;
  const noScheme = f.clearsRegistration === null;
  const reg = s.registration;
  const published = s.gpa.filter((g) => g.published_count > 0).length;
  const prob = s.probation && s.probation.standing === "PROBATION" ? s.probation : null;
  const adv = s.probation && s.probation.standing === "ADVISED_TO_WITHDRAW" ? s.probation : null;
  // V756: the semester a standing was pronounced on — a standing is never pronounced on the Summer (the database leaves it out), so a
  // semester 3 here is a CCE or postgraduate third semester
  const semWord = (n: number | null) => (n === 3 ? "third" : n === 2 ? "second" : "first");
  // before matriculation (V282): the fees paid make the person a student awaiting their number; the JAMB number stays the sign-in
  const feesPaidStage = ["COURSE_REGISTRATION_PENDING", "MATRICULATION_PENDING"].includes(s.lifecycle ?? "");
  const preMatric = !s.matricNo && s.entryMode !== "POSTGRADUATE";
  const lastPaid = [...f.references].filter((r) => r.confirmed_at && !r.archived && r.session === f.session && !isTransferPurpose(r.purpose) && !isSummerPurpose(r.purpose) && !isSiwesPurpose(r.purpose)).sort((a, b) => String(b.confirmed_at).localeCompare(String(a.confirmed_at)))[0] ?? null;
  return (
    <>
      {preMatric ? (
        <Note kind="info" title={feesPaidStage ? "Matriculation number pending" : "Admitted · school fees pending"}>
          {feesPaidStage ? <>School fees confirmed. Your matriculation number is being processed; once issued it becomes your username. Your password stays the same.</> : <>Pay your school fees to open the full student portal. Your matriculation number is issued after payment.</>}
          <div className="mt-2"><KvGrid cls="grid--3" pairs={[
            ["Student status", feesPaidStage ? "Matriculation pending" : "School fees pending"], ["Admission session", s.entrySession], ["Faculty", s.faculty],
            ["Department", s.department], ["Programme", s.programme], ["Login ID", <span key="l" className="tnum">{s.loginId ?? s.jambRegNo ?? s.admissionNo ?? "—"}</span>],
            ["Matriculation number", "Pending"],
          ]} /></div>
        </Note>
      ) : null}
      {lastPaid ? (
        <Panel title="School fees" right={<Pil kind="ok">PAID</Pil>}>
          <PBody><KvGrid cls="grid--4" pairs={[
            ["Payment reference", <span key="r" className="tnum">{lastPaid.reference}</span>], ["Payment date", onDay(lastPaid.confirmed_at)], ["Amount", <b key="a" className="tnum">{naira(Number(lastPaid.amount))}</b>],
            ["Receipt", <span key="x" className="row row--inline row--tight"><a className="btn btn--primary btn--sm" href={`/student/receipt/${encodeURIComponent(lastPaid.reference)}/pdf`} target="_blank" rel="noopener">View</a><a className="btn btn--secondary btn--sm" href={`/student/receipt/${encodeURIComponent(lastPaid.reference)}/pdf?download=1`} target="_blank" rel="noopener">Download</a><Link className="btn btn--ghost btn--sm" href={`/student/receipt/${encodeURIComponent(lastPaid.reference)}`}>Print</Link></span>],
          ]} /></PBody>
        </Panel>
      ) : null}
      {/* V637: a spillover student's fees by semester — never a full session for being in spillover — with Pay and Add carry-over */}
      {f.spillover ? <SpilloverCard sp={f.spillover} compact /> : null}
      {/* V366: the card is shown only when a GST or EPS course requires the fee of the student (or they hold a payment): never because they are a student, never a ₦0 fee */}
      {/* V643: and when the registration page shows them a GST/EPS course they are to pay the fee for */}
      {gst && (gst.entitlement.state === "PAID" || (gst.entitlement.required && ["NOT_PAID", "PENDING", "NOT_STATED"].includes(gst.entitlement.state))
               || gstPayState(gst.entitlement, gst.payable).unpaid) ? (() => {
        const e = gst.entitlement;
        const pay = gstPayState(e, gst.payable);
        const unpaid = pay.unpaid;
        const owed = gst.courses.filter((c) => c.counts !== false);
        const gstReg = owed.some((c) => c.general_office !== "EPS" && c.registered);
        const epsReg = owed.some((c) => c.general_office === "EPS" && c.registered);
        const pairs: [string, ReactNode][] =[["GST fee", e.stated ? naira(Number(e.fee)) : "Not yet stated"]];
        if (e.gst_required !== false || pay.gstShown) pairs.push(["GST registration", gstReg ? "✓ Registered" : unpaid ? "🔒 Locked" : "Not registered"]);
        if (e.eps_required || pay.epsShown) pairs.push(["EPS registration", epsReg ? "✓ Registered" : unpaid ? "🔒 Locked" : "Not registered"]);
        pairs.push([unpaid ? "Pay" : "More", <LinkBtn key="g" kind={unpaid ? "primary" : "ghost"} size="sm" href={`/student/gst?session=${encodeURIComponent(gst.session)}`}>{unpaid ? "PAY GST FEE" : "GST & EPS"}</LinkBtn>]);
        return (
          <Panel title="GST & EPS" right={<Pil kind={e.entitled ? "ok" : unpaid ? "bad" : "grey"}>{e.entitled ? "PAID" : unpaid ? (e.state === "PENDING" ? "REFERENCE OPEN" : "NOT PAID") : "NO FEE STATED"}</Pil>}>
            <PBody>
              <KvGrid cls="grid--4" pairs={pairs} />
              {owed.length ? (
                <div className="sub2 mt-1">Required for {owed.map((c) => `${c.code}${c.source === "CARRYOVER" ? " (carryover)" : ""}`).join(", ")} in {gst.session}.</div>
              ) : null}
              {pay.shown.length ? <div className="sub2 mt-1">On your registration page: {pay.shown.join(", ")}. Pay the GST fee to register {pay.shown.length === 1 ? "it" : "them"}.</div> : null}
              {unpaid ? <div className="sub2 mt-1">One GST payment covers GST and EPS. Your GST/EPS courses stay locked until it is confirmed.</div> : null}
              {e.review ? <div className="sub2 mt-1">No GST or EPS course requires this payment in {gst.session}. The Bursary will review it.</div> : null}
            </PBody>
          </Panel>
        );
      })() : null}
      {/* V727: the transfer fee, when the student has a transfer application or old-portal payments toward one (the page decides) */}
      {transfer ? <TransferCard t={transfer} /> : null}
      {adv ? (
        <Note kind="bad" title="The result sheet advises your withdrawal" action={<LinkBtn kind="ghost" href="/student/results">Your results</LinkBtn>}>
          CGPA <strong className="tnum">{adv.cgpa != null ? Number(adv.cgpa).toFixed(2) : "—"}</strong> at the end of the {adv.pronounced_session} {semWord(adv.pronounced_semester ?? 2)} semester ({adv.pronounced_level} level), still under {Number(adv.threshold ?? 1).toFixed(2)} after probation. Senate decides on withdrawal; until then your registration is held as on probation{adv.probation_max_units != null ? <>, to <strong>{adv.probation_max_units} units</strong> at most</> : null}.
        </Note>
      ) : null}
      {s.probation?.result_status && s.probation.result_status !== "PUBLISHED" && s.probation.result_message ? (
        /* V421: a result not uploaded, not yet published or still incomplete is said as such — never a CGPA of 0.00, never probation */
        <Note kind="info" title={s.probation.result_status === "NOT_AVAILABLE" ? "Result not available" : s.probation.result_status === "INCOMPLETE" ? "Result incomplete" : s.probation.result_status === "HELD" ? "Result held for the Senate" : "Result pending"}
          action={<LinkBtn kind="ghost" href="/student/results">View results</LinkBtn>}>
          {s.probation.result_message}
        </Note>
      ) : null}
      {prob ? (
        <Note kind="bad" title="You are on probation" action={<LinkBtn kind="ghost" href="/student/results">Your results</LinkBtn>}>
          Your CGPA stood at <strong className="tnum">{prob.cgpa != null ? Number(prob.cgpa).toFixed(2) : "—"}</strong> after the {prob.pronounced_session} {semWord(prob.pronounced_semester)} semester at {prob.pronounced_level} level, below the University&rsquo;s minimum requirement of {Number(prob.threshold ?? 1).toFixed(2)}. {prob.probation_max_units != null ? <>Course registration is limited to <strong>{prob.probation_max_units} units</strong> until the next results; your outstanding courses stay on the form.</> : <>Your outstanding courses stay on your registration form.</>}
        </Note>
      ) : null}
      {s.status === "GRADUATED" ? (
        /* V602: a graduated record — no school fees to pay, no courses to register; the history, documents and clearance stay open */
        <Note kind="ok" title="You have graduated" action={<div className="row"><LinkBtn kind="go" href="/student/graduation">Graduation & clearance</LinkBtn><LinkBtn kind="ghost" href="/student/documents">Documents</LinkBtn></div>}>
          Your award is confirmed on the University register. {owedTotal > 0 ? <>Course registration is closed on this record, but school fees from your sessions remain unpaid: see <strong>Outstanding school fees</strong> below.</> : "School fees and course registration are closed on this record."} Your registrations, results, payments and receipts stay here, and transcripts and the certificate are requested from Documents.
        </Note>
      ) : noScheme ? (
        <Note kind="info" title="Payment scheme not yet stated">
          {f.schemeProblem} Registration opens when the Bursar states the scheme.
        </Note>
      ) : !cleared ? (
        <Note kind="bad" title="Action required" action={<div className="row"><LinkBtn kind="urgent" href="/student/fees">Pay now</LinkBtn><LinkBtn kind="ghost" href="/student/fees">See breakdown</LinkBtn></div>}>
          {f.balance > 0 ? <>Your balance of <strong className="tnum">{naira(f.balance)}</strong> for {f.session} is outstanding. Course registration waits on the Bursary&rsquo;s clearance.</> : f.hasArrears ? <>Arrears from an earlier session block registration until cleared.</> : <>The Bursary has not cleared you for registration.</>}
        </Note>
      ) : (
        <Note kind="ok" title="You are cleared to register" action={<LinkBtn kind="go" href="/student/register">Register courses</LinkBtn>}>
          {f.paidInFull ? `School fees settled in full for ${f.session}.` : `Your payment so far releases registration for ${f.session}; ${naira(f.balance)} remains.`}
        </Note>
      )}

      {/* V720: every outstanding school fee of the record, each with its Pay now — past sessions through the historical door */}
      {outstanding && (owedTotal > 0 || outstanding.rows.some((r) => r.status === "PAYMENT_PENDING" || r.status === "BEING_ASSESSED")) ? <OutstandingFeesCard data={outstanding} compact /> : null}

      <div className="grid grid--2">
        <div className="card"><div className="card__body">
          <div className="row row--top" style={{ gap: "var(--s-3)" }}>
            <Passport w={52} h={64} radius={6} src={s.hasPhoto ? `/api/bff/api/v1/me/passport?v=${encodeURIComponent(s.matricNo ?? s.admissionNo ?? s.id)}` : null} />
            <div>
              <div className="t-lg b600">{s.name}</div>
              <div className="sub2 tnum">{s.matricNo ?? s.admissionNo}</div>
              <div className="sub2">{s.programme} &middot; {s.level} Level</div>
            </div>
          </div>
          <div className="row">
            <span className={`pill ${s.status === "ACTIVE" ? "pill--ok" : "pill--info"}`}><span className="dot" style={{ background: s.status === "ACTIVE" ? "var(--green)" : "var(--chrome)" }} />{s.status.charAt(0) + s.status.slice(1).toLowerCase()}</span>
            <Pil kind="grey">CGPA {s.cgpa ?? "—"}</Pil>
            {s.curriculumVersion ? <Pil kind="grey">Curriculum {s.curriculumVersion}</Pil> : null}
            {s.academic?.route === "CCE" ? <Pil kind="info">Part-time · CCE</Pil> : null}
          </div>
        </div></div>
        {s.academic?.route === "CCE" ? (
          <Note kind="info" title={`${s.academic.centre ?? "Centre for Continuing Education"} · part-time`}>
            You study in the CCE session <b className="tnum">{s.academic.cceSession ?? s.academic.session}</b>{s.academic.undergraduateSession ? <> (undergraduate students are in {s.academic.undergraduateSession})</> : null}.
            Admitted for {s.entrySession}{s.academic.durationYears ? <>; {s.academic.durationYears} years part-time, expected completion <b className="tnum">{s.academic.expectedCompletion ?? "—"}</b></> : null}.
          </Note>
        ) : null}
        {s.academic && s.academic.context === "PREPARING" ? (
          <Panel title="Admission session" right={<span className="row row--inline row--tight"><b className="tnum">{s.academic.session}</b><Pil kind={s.academic.ready ? "ok" : "info"}>{s.academic.ready ? "READY FOR RESUMPTION" : "PREPARING FOR RESUMPTION"}</Pil></span>}>
            <PBody>
              <div className="sub2">Your session is <b>{s.academic.session}</b>, being prepared{s.academic.current_session ? <> (<b>{s.academic.current_session}</b> is current for returning students)</> : null}. Complete the steps below before resumption{s.academic.transitions_on ? <>; it becomes current on <b>{onDay(s.academic.transitions_on)}</b></> : null}.</div>
              <div className="steps mt-2">
                {([
                  ["Admission", s.academic.steps.admission],
                  ["Acceptance", s.academic.steps.acceptance],
                  ["Screening", s.academic.steps.screening],
                  ["School fees", s.academic.steps.schoolFees],
                  ["Student account", s.academic.steps.account],
                  ["Course registration", s.academic.steps.courseRegistration],
                  ["Matriculation number", s.academic.steps.matriculation],
                ] as [string, boolean][]).map(([t, ok], i, all) => (
                  <Step key={t} state={ok ? "done" : all.slice(0, i).every((x) => x[1]) ? "now" : "todo"} title={t} sub={ok ? "Complete" : "Pending"} />
                ))}
                <Step state={s.academic.ready ? "now" : "todo"} title="Resumption" sub={s.academic.ready ? "Ready for resumption" : "After the steps above"} />
              </div>
            </PBody>
          </Panel>
        ) : null}
        <Panel title={s.academic && s.academic.context === "PREPARING" ? "Pre-resumption work" : "This session"} right={s.session}>
          <PBody><div className="steps">
            <Step state="done" title="On the register" sub={`${s.matricNo ? "Matriculated" : feesPaidStage ? "Matriculation pending" : "Admitted"} · entered ${s.entrySession}`} />
            <Step state={reg?.status === "APPROVED" || reg?.status === "LOCKED" ? "done" : cleared ? "now" : "todo"} title="Course registration"
              sub={reg ? `${reg.status === "APPROVED" || reg.status === "LOCKED" ? "Approved" : reg.status === "SUBMITTED" ? "Submitted" : reg.status === "RETURNED" ? "Returned to you" : "Draft"} · ${reg.units} units` : cleared ? "Ready to register" : f.stated === false ? (s.entryMode === "CCE" ? "Waits on the Bursary's CCE school fees" : "Waits on the Bursary's fees for the session") : noScheme ? "Waits on the scheme" : "Blocked — fees outstanding"} />
            {/* V567: the card asks only for the courses registered (submitted) and school fees paid; Examinations shows the server's answer */}
            <Step state={reg && reg.status !== "DRAFT" ? (f.paid > 0 ? "done" : "now") : "todo"} title="Examination card"
              sub={reg && reg.status !== "DRAFT" ? (f.paid > 0 ? "On Examinations, to print" : "Issued once your school fees are paid") : "Issued once your courses are registered and school fees paid"} />
          </div>
          {reg && reg.status !== "DRAFT" ? (
            <div className="row row--inline row--tight mt-2" style={{ flexWrap: "wrap" }}>
              <span className="sub2">Course registration: <b>{reg.status === "APPROVED" || reg.status === "LOCKED" ? "Approved" : reg.status === "RETURNED" ? "Returned to you" : "Submitted"}</b></span>
              <LinkBtn kind="primary" size="sm" href="/student/exams">VIEW EXAM CARD</LinkBtn>
              {(reg.entries ?? []).some((e) => e.kind === "GST" && e.status !== "DROPPED") ? <LinkBtn kind="secondary" size="sm" href="/student/exams/gst-eps-permit">VIEW GST & EPS PERMIT</LinkBtn> : null}
              <LinkBtn kind="ghost" size="sm" href="/student/register">VIEW REGISTRATION</LinkBtn>
            </div>
          ) : null}
          {s.windows ? (
            <div className="row row--inline row--tight mt-2" style={{ flexWrap: "wrap" }}>
              <span className="sub2">School fees:</span><Pil kind={s.windows.schoolFees.state === "OPEN" ? (s.windows.schoolFees.phase === "LATE" ? "warn" : "ok") : "bad"}>{s.windows.schoolFees.state === "OPEN" ? (s.windows.schoolFees.phase === "LATE" ? "LATE PAYMENT" : "OPEN") : s.windows.schoolFees.state}</Pil>
              <span className="sub2">Course registration:</span><Pil kind={s.windows.courseRegistration.state === "OPEN" ? (s.windows.courseRegistration.phase === "LATE" ? "warn" : "ok") : "bad"}>{s.windows.courseRegistration.state === "OPEN" ? (s.windows.courseRegistration.phase === "LATE" ? "LATE REGISTRATION" : "OPEN") : s.windows.courseRegistration.state}</Pil>
            </div>
          ) : null}
          </PBody>
        </Panel>
      </div>

      <StudentDetails s={s} />

      <div className="grid grid--4">
        <Quick icon="cap" title="My results" sub={published ? `${published} semester${published === 1 ? "" : "s"} published` : "Nothing published yet"} href="/student/results" />
        <Quick icon="card" title="Fees & payments" sub={owedTotal > 0 ? `${naira(owedTotal)} outstanding${outstanding && outstanding.summary.sessions > 1 ? ` · ${outstanding.summary.sessions} sessions` : ""}` : f.balance > 0 ? `${naira(f.balance)} outstanding` : f.due > 0 ? "Fully paid" : "No charge stated yet"} href="/student/fees" />
        {s.graduation && (s.graduation.finalist || s.graduation.audited) ? (
          <Quick icon="cap" title="Graduation" sub={s.graduation.senate_state === "APPROVED" ? `${s.graduation.class_of_degree ?? "Approved"} · ${s.graduation.certificate_no ? "certificate printed" : s.graduation.cleared ? "cleared for convocation" : `${s.graduation.units_holding} unit${s.graduation.units_holding === 1 ? "" : "s"} holding`}` : s.graduation.audited ? (s.graduation.unmet ? "A requirement is unmet" : "Awaiting Senate") : "Final year — the audit runs at the end"} href="/student/graduation" />
        ) : (
          <Quick icon="doc" title="My documents" sub="Certificates, transcripts, requests" href="/student/documents" />
        )}
        <Quick icon="cal" title="Deferment" sub={s.status === "DEFERRED" ? "Deferment active — see your return" : "Defer a semester or session"} href="/student/deferment" />
        <Quick icon="bed" title="Hostel" sub="Apply, your allocation, checkout and clearance" href="/student/hostel" />
        <Quick icon="book" title="Course form" sub={reg && (reg.status === "APPROVED" || reg.status === "LOCKED") ? "Ready to print" : "After approval"} href={reg && (reg.status === "APPROVED" || reg.status === "LOCKED") ? "/student/form" : null} />
      </div>

      {/* V663: the carry-overs — those a published result shows outstanding, those on this registration, and ADD CARRY-OVER */}
      {(() => {
        // V791: the current semester's registration's carry-overs the record owes now (the server counts them: registeredCarryOvers), never
        // one dropped or taken off; an older API sends no count, and the registration's carry-over entries standing are counted
        const rc = s.registeredCarryOvers ?? null;
        const registeredCarry = rc ? rc.count : registeredCarryCount(reg?.entries);
        const registeredHref = rc ? `/student/register?session=${encodeURIComponent(rc.session)}&semester=${rc.semester}#registered-courses` : "/student/register#registered-courses";
        // V791: the outstanding ones in their state's words — failed, or retaken with the result pending or not on the portal
        const owedLines = outstandingLines(s.carryovers as OwedCourse[]);
        return (
          <Panel title={<span className="ink-red">CARRY-OVER COURSES</span>}
            right={<LinkBtn kind="urgent" href="/student/register?carry=1">ADD CARRY-OVER</LinkBtn>}>
            <PBody>
              <div className="row" style={{ flexWrap: "wrap", gap: "var(--s-4)" }}>
                <span>Outstanding Carry-Overs: <b className="tnum">{s.carryovers.length}</b></span>
                {registeredCarry ? <a className="lnk" href={registeredHref}>Registered Carry-Overs: <b className="tnum">{registeredCarry}</b></a> : null}
              </div>
              {owedLines.map((l) => <div key={l} className="sub2 mt-1">{l}</div>)}
              <div className="sub2 mt-1">Select courses from previous levels that you have not cleared.</div>
            </PBody>
          </Panel>
        );
      })()}

      <Panel title="Notices sent to you" right={s.notices.length ? `${s.notices.length} · email and SMS` : "none yet"}>
        {s.notices.length ? (
          <DTable cols={["When|mid", "Notice", "Channel|mid", "Status|num"]} rows={s.notices.map((n) => [
            <span className="tnum sub2" key="w">{when(n.created_at)}</span>,
            <Two key="n" a={n.subject} b={n.body} />,
            <span className="sub2" key="c">{n.channel === "SMS" ? `SMS · ${n.recipient}` : `Email · ${n.recipient}`}</span>,
            n.state === "SENT" ? <Pil kind="ok" key="s">Sent</Pil> : n.state === "FAILED" ? <Pil kind="bad" key="s">Not delivered</Pil> : <Pil kind="info" key="s">Waiting to be sent</Pil>,
          ])} />
        ) : <PBody><div className="sub2">No notices yet.</div></PBody>}
      </Panel>
    </>
  );
}


export function Profile({ s, change }: { s: MeCore; change: boolean }) {
  const { act, busy, problem } = useAct();
  const [phone, setPhone] = useState(s.contact.phone ?? s.contact.reach_phone ?? "");
  const [email, setEmail] = useState(s.contact.email ?? s.contact.reach_email ?? "");
  const [address, setAddress] = useState(s.contact.address ?? "");
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [saidPw, setSaidPw] = useState(false);
  const [errFor, setErrFor] = useState<string | null>(null);
  return (
    <>
      {change ? <Note kind="bad" title="Choose your own password before you go on">You came in on a first or temporary password. Choose your own below; it is yours alone from then on, and your matriculation or admission number cannot be it.</Note> : null}
      <div className="card"><div className="card__body row row--top" style={{ flexDirection: "row", gap: "var(--s-5)" }}>
        <Passport w={112} h={139} radius={5} src={s.hasPhoto ? `/api/bff/api/v1/me/passport?v=${encodeURIComponent(s.matricNo ?? s.admissionNo ?? s.id)}` : null} />
        <div className="stack grow" style={{ minWidth: 230 }}>
          <div><div className="phead__t">{s.name}</div>
            <div className="sub2 tnum">{s.matricNo ?? s.admissionNo} &middot; {s.programme} &middot; {s.level} Level</div></div>
          <div className="row">
            <span className={`pill ${s.status === "ACTIVE" ? "pill--ok" : "pill--info"}`}><span className="dot" style={{ background: "var(--green)" }} />{s.status.charAt(0) + s.status.slice(1).toLowerCase()}</span>
            <Pil kind={s.hasPhoto ? "info" : "grey"}>{s.hasPhoto ? "Photograph on file" : "No photograph on file"}</Pil>
          </div>
          <div className="sub2" style={{ maxWidth: "52ch", lineHeight: 1.55 }}>{s.hasPhoto ? "This is the photograph on your record. It is the one printed on your identity card and shown to the invigilator, so it must remain a true likeness." : "No photograph reached the register with you. The Registry captures one at matriculation."}</div>
          <div className="sub2">Changes need Registry approval after matriculation.</div>
        </div>
      </div></div>
      <div className="grid grid--2">
        <Panel title="You can change these"><PBody>
          <Field id="ph" label="Phone"><input id="ph" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></Field>
          <Field id="em" label="Personal email"><input id="em" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></Field>
          <Field id="ad" label="Contact address"><input id="ad" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" /></Field>
          <Btn kind="primary" disabled={busy !== null} onClick={async () => { const r = await act("contact", "PUT", "/me/contact", { phone, email, address }, "Contact details changed by the student", "Contact details saved"); setErrFor(r ? null : "contact"); }}>{busy === "contact" ? "Saving…" : "Save changes"}</Btn>
          {problem && errFor === "contact" ? <ProblemNotice problem={problem} /> : null}
          <div className="hr" />
          <div className="b600">Password</div>
          <Field id="pw0" label="Current password" hint={change ? "Type the password you signed in with — your own number at the first sign-in, or the temporary password ICT Support gave you; leave it blank if you came in through a link." : undefined}>
            <PasswordInput id="pw0" className="" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" />
          </Field>
          <Field id="pw1" label="New password" hint="Eight characters at the very least.">
            <PasswordInput id="pw1" className="" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
          <Btn kind="ghost" disabled={busy !== null || (!cur && !change) || next.length < 8} onClick={async () => { const ok = await act("pw", "POST", "/student-auth/change-password", { current: cur, next }, "Password changed by the student", "Password changed"); if (ok) { setSaidPw(true); setCur(""); setNext(""); setErrFor(null); } else { setErrFor("pw"); } }}>{busy === "pw" ? "Changing…" : "Change the password"}</Btn>
          {saidPw ? <Note kind="ok" title="Password changed">Sign in with the new one from now on.</Note> : null}
          {problem && errFor === "pw" ? <ProblemNotice problem={problem} /> : null}
        </PBody></Panel>
        <Panel title="Only Registry can change these"><PBody>
          <KvGrid cls="grid--2" pairs={[
            ["Full name", s.name],
            ["Matriculation number", <span className="tnum" key="m">{s.matricNo ?? "Not yet issued"}</span>],
            ["Admission number", <span className="tnum" key="a">{s.admissionNo ?? "—"}</span>],
            ["Programme", s.programme],
            ["Department", s.department],
            ["Entry session & mode", <span className="tnum" key="e">{s.entrySession} · {s.entryMode}</span>],
            ["Curriculum version", <span className="tnum" key="c">{s.curriculumVersion ?? "—"}</span>],
            ["On the register since", onDay(s.entrySession ? undefined : null)],
          ]} />
          <div className="sub2 mt-1">To change a name or programme, apply to the Registry with supporting documents.</div>
        </PBody></Panel>
      </div>
    </>
  );
}

export function fmtSemester(g: { session: string; semester: number }): string {
  return `${g.session} · ${semesterName(g.semester)}`;
}
