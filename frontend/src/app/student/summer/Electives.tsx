"use client";

/** V793 · electives in the Summer: the credit units and TCE panel, the electives on offer to tick, and the electives the student holds. The
 *  database decides which course is an elective for the student and whether it may be selected (registration.summer_elective_pool,
 *  summer_selectable, summer_select: the programme's own electives, the Academic Office's pool, prerequisites, the twin rule, the
 *  credit-unit cap; V799: a pass on record is no reason, the Academic Office decides it); nothing here decides it — the page says what the
 *  server said, shows the Total Credit Earned the portal already
 *  calculates and the requirement the Academic Office recorded (none is invented), and moves the projection as the student ticks. */
import { Btn, Note, Panel, PBody, Pil, Tiles } from "@/components/proto/ui";
import { DTable } from "@/components/proto/DTable";
import { ProblemNotice } from "@/components/ProblemNotice";
import { useAct } from "../common";
import {
  DECIDED_CLOSED_WORD, PASSED_HELD_WORD, PASSED_SELECTABLE_WORD, capLine, chooseAgainIntro, chooseAgainOffered, courseReasonWord, courseSemesterWord, courseStatusWords, decidedClosed, decidedWord, electiveSections, isDecided, naira,
  passedHeld, passedSelectable, plural, registrationStatusWord, tceStatusWords, tceView, type MySummer, type SummerCourse, type TceView,
} from "@/lib/summer";

/** the credit units and Total Credit Earned panel: what the student has earned, what their programme requires (when the Academic Office has
 *  recorded it), what the Summer holds, the electives' share and the projection if every course held is passed */
export function TcePanel({ d, picked = [], pool = [] }: { d: MySummer; picked?: SummerCourse[]; pool?: SummerCourse[] }) {
  // the pool is what the server keeps units back for (the courses the student owes and has not selected): the panel and the sticky bar judge the cap with the same figures
  const v = tceView(d.tce, picked, pool);
  if (!v) return null;
  const [word, tone] = tceStatusWords(v);
  const registered = d.tce?.registeredUnits ?? 0;
  return (
    <Panel title="Credit units and TCE" right={<Pil kind={tone}>{word.toUpperCase()}</Pil>}>
      <PBody>
        <Tiles cls="grid--3" items={[
          ["Current TCE", String(v.current), null, "credit units earned, to the end of the session's second semester"],
          ["TCE requirement", v.recorded ? String(v.requirement) : "Not recorded", null, v.recorded ? v.reference ?? "" : "the Academic Office has not recorded one for your programme"],
          ["Remaining TCE credits", v.remaining === null ? "—" : String(v.remaining), null, v.remaining === null ? "no requirement to measure against" : "before the Summer"],
          ["Registered credit units", String(registered), null, "Summer courses paid for and registered"],
          ["Selected electives", `${v.electiveContribution} unit${v.electiveContribution === 1 ? "" : "s"}`, null, "what the electives add once passed"],
          ["Projected TCE", String(v.projected), null, (v.projectedRemaining === null ? "if every course held is passed" : `${v.projectedRemaining} still to earn if every course held is passed`)
            + (v.passedUnits > 0 ? "; a course you passed already is left out" : "")],
        ]} />
        <div className="sub2 mt-1">
          Your TCE is the credit units of the courses you have passed. A Summer course is counted when it is passed; a course you have already passed, an elective too, is counted already, so
          selecting it again adds nothing to this projection. The results published after the Summer may still count a repeated pass again; this projection does not. A missing result is
          never read as a failed course. {capLine(v)}
        </div>
        {!v.recorded ? <div className="sub2 mt-1">Your programme&rsquo;s TCE requirement is recorded by the Academic Office from the approved programme document; until it is, only your TCE and the projection are shown.</div> : null}
        {v.overCap ? <Note kind="bad" title="Over the credit-unit maximum">With what you hold, what you owe and what is ticked, your load would be {v.load} units; the Summer allows {v.cap} once an elective is chosen. Untick something first.</Note> : null}
      </PBody>
    </Panel>
  );
}

/** the electives on offer: the programme's own and those the Academic Office allows, each ticked to select or shown with why it cannot be */
export function AvailableElectives({ d, courses, total, picked, canSelect, onToggle }: {
  /** the electives the filters leave, and how many the student has on offer whatever the filters say */
  d: MySummer; courses: SummerCourse[]; total: number; picked: string[]; canSelect: boolean; onToggle: (c: SummerCourse) => void;
}) {
  const { available } = electiveSections(courses);
  // a course held back (its twin held, a prerequisite) is shown with its reason and is not counted as open
  const openNow = available.filter((c) => c.selectable).length;
  // V807: an elective the Academic Office rejected or found not outstanding may be chosen again, and the page says so, and who then decides it, only where one can be
  const decidedIntro = chooseAgainIntro("elective", available.filter((c) => chooseAgainOffered(c, canSelect)));
  const open = d.tce?.electivesOpen ?? true;
  return (
    <Panel title="Available elective courses" right={open ? `${plural(openNow, "course")} open${available.length !== total ? ` · ${available.length} of ${total} shown` : ""}${available.length > openNow ? ` · ${available.length - openNow} held back` : ""}` : "Not offered this Summer"}>
      {!open ? <PBody><div className="sub2">The Academic Office is not offering electives in this Summer Semester.</div></PBody>
        : total === 0 ? <PBody><div className="sub2">No elective of your programme, and none the Academic Office allows, is open to you now. If you believe this is wrong, ask your department or the Academic Office.</div></PBody>
        : available.length === 0 ? <PBody><div className="sub2">No elective matches the search, level and semester above. Clear them to see the {plural(total, "elective")} open to you.</div></PBody>
        : (
          <>
            <PBody><div className="sub2">Electives count toward your TCE once passed. They are charged the same Summer course fee as any course. An elective is confirmed when you select it, unless your results show you passed it: then the Academic Office decides it. The Academic Office may still reject a selection.{decidedIntro}</div></PBody>
            <DTable pageSize={0} noPrint title="Available elective courses"
              cols={["|mid", "Course", "Title", "Units|num", "Level|num", "Semester", "Status", "Fee|num"]}
              rows={available.map((c) => {
                const ticked = picked.includes(c.course_code);
                const word = !c.selectable ? courseReasonWord(c.reason) : "";
                return [
                  c.selectable && canSelect
                    ? <input key={`t${c.course_code}`} type="checkbox" aria-label={`Select the elective ${c.course_code}, ${c.title ?? ""}`} checked={ticked} onChange={() => onToggle(c)} />
                    : <span key={`t${c.course_code}`} />,
                  <b key={`c${c.course_code}`} className="tnum">{c.course_code}</b>,
                  <span key={`n${c.course_code}`}>{c.title ?? "—"}{c.level == null ? <span className="blk sub2">Allowed by the Academic Office</span> : null}{passedSelectable(c, canSelect) ? <span className="blk sub2">{PASSED_SELECTABLE_WORD}</span> : null}{decidedWord(c, canSelect) ? <span className="blk sub2">{decidedWord(c, canSelect)}</span> : null}{decidedClosed(c) ? <span className="blk sub2">{DECIDED_CLOSED_WORD}</span> : null}{isDecided(c) && c.decision_reason ? <span className="blk sub2">{c.decision_reason}</span> : null}</span>,
                  <span key={`u${c.course_code}`} className="tnum">{c.units ?? "—"}</span>,
                  <span key={`l${c.course_code}`} className="tnum">{c.level ?? "—"}</span>,
                  <span key={`s${c.course_code}`}>{courseSemesterWord(c)}</span>,
                  c.selectable ? <Pil key={`p${c.course_code}`} kind="info">ELECTIVE</Pil> : <span key={`p${c.course_code}`} className="sub2">{word}</span>,
                  <span key={`f${c.course_code}`} className="tnum">{naira(c.course_fee)}</span>,
                ];
              })} />
          </>
        )}
    </Panel>
  );
}

/** the electives the student holds — selected and unpaid (to take off again), registered, or taken off by the Academic Office — and, above them, the ones
 *  ticked on this page and not yet selected, so the student reads what a press of the button will select before pressing it */
export function SelectedElectives({ d, courses, ticked = [], onUntick }: { d: MySummer; courses: SummerCourse[]; ticked?: SummerCourse[]; onUntick?: (code: string) => void }) {
  const { act, busy, problem } = useAct();
  const { held } = electiveSections(courses);
  if (held.length === 0 && ticked.length === 0) return null;
  async function remove(c: SummerCourse) {
    await act(`un-${c.course_code}`, "POST", "/me/summer/unselect", { session: d.session, course: c.course_code }, "Summer Semester elective taken off the selection", `${c.course_code} taken off your selection`);
  }
  const standing = held.filter((c) => c.status === "SELECTED" || c.status === "REGISTERED");
  const takenOff = held.length - standing.length;
  const units = standing.reduce((s, c) => s + (c.units ?? 0), 0);
  const tickedUnits = ticked.reduce((s, c) => s + (c.units ?? 0), 0);
  return (
    <Panel title="Selected elective courses" right={`${plural(standing.length, "course")} · ${units} unit${units === 1 ? "" : "s"}${takenOff ? ` · ${takenOff} taken off` : ""}${ticked.length ? ` · ${ticked.length} ticked, not yet selected (${tickedUnits} unit${tickedUnits === 1 ? "" : "s"})` : ""}`}>
      <DTable pageSize={0} noPrint title="Selected elective courses"
        cols={["Course", "Title", "Units|num", "Level|num", "Status", "Fee|num", "|mid"]}
        rows={[...ticked.map((c) => [
          <b key={`kc${c.course_code}`} className="tnum">{c.course_code}</b>,
          <span key={`kn${c.course_code}`}>{c.title ?? "—"}</span>,
          <span key={`ku${c.course_code}`} className="tnum">{c.units ?? "—"}</span>,
          <span key={`kl${c.course_code}`} className="tnum">{c.level ?? "—"}</span>,
          <Pil key={`ks${c.course_code}`} kind="info">TICKED · NOT YET SELECTED</Pil>,
          <span key={`kf${c.course_code}`} className="tnum">{naira(c.course_fee)}</span>,
          <Btn key={`kx${c.course_code}`} kind="ghost" size="sm" disabled={busy !== null} onClick={() => onUntick?.(c.course_code)}>Untick</Btn>,
        ]), ...held.map((c) => {
          const status = courseStatusWords(c);
          return [
            <b key={`c${c.course_code}`} className="tnum">{c.course_code}</b>,
            <span key={`n${c.course_code}`}>{c.title ?? "—"}{decidedWord(c, false) ? <span className="blk sub2">{decidedWord(c, false)}</span> : null}{decidedClosed(c) ? <span className="blk sub2">{courseReasonWord(c.reason)}. {DECIDED_CLOSED_WORD}</span> : null}{c.decision_reason && isDecided(c) ? <span className="blk sub2">{c.decision_reason}</span> : null}{passedHeld(c) ? <span className="blk sub2">{PASSED_HELD_WORD}</span> : null}</span>,
            <span key={`u${c.course_code}`} className="tnum">{c.units ?? "—"}</span>,
            <span key={`l${c.course_code}`} className="tnum">{c.level ?? "—"}</span>,
            status ? <Pil key={`s${c.course_code}`} kind={status[1]}>{status[0].toUpperCase()}</Pil> : <span key={`s${c.course_code}`}>{registrationStatusWord(c.status)}</span>,
            <span key={`f${c.course_code}`} className="tnum">{naira(c.course_fee)}</span>,
            c.status === "SELECTED"
              ? <Btn key={`x${c.course_code}`} kind="ghost" size="sm" busy={busy === `un-${c.course_code}`} busyLabel="Removing…" disabled={busy !== null} onClick={() => void remove(c)}>Remove</Btn>
              : <span key={`x${c.course_code}`} />,
          ];
        })]} />
      {problem ? <PBody><ProblemNotice problem={problem} /></PBody> : null}
    </Panel>
  );
}

export type { TceView };
