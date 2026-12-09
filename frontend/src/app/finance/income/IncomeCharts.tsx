"use client";

/**
 * V815: the income report's charts, drawn from the answer the table is drawn from (no second request). Horizontal bars by payment item,
 * by month and quarter (in time order, never ranked), by faculty, department, programme and academic session. A click on a bar opens
 * what the bar stands for (lib/income-report chartPick): an item's payments, a month or quarter as the period, a faculty, department,
 * programme or session as a filter. The remainder bar ("Other items") and a bar of no faculty or session open nothing and are drawn
 * without a pointer. The figures on a bar are the short Naira form; the exact two-decimal figure is in the bar's title, and the
 * table above holds them all.
 */
import { Panel, PBody } from "@/components/proto/ui";
import { VZ } from "@/components/proto/vz";
import { nairaShort } from "@/lib/analytics";
import { chartPick, formatNaira, lastN, seriesPoints, type IncomeQuery, type IncomeReportData, type SeriesPoint } from "@/lib/income-report";

type Kind = "item" | "month" | "quarter" | "faculty" | "department" | "programme" | "session";
interface Bar { key: string; l: string; v: number; pick: boolean }

/** one series of bars; a bar that opens nothing has no pointer and no button role */
function Bars({ bars, onPick }: { bars: Bar[]; onPick: (b: Bar) => void }) {
  const max = bars.reduce((a, b) => Math.max(a, b.v), 0) || 1;
  return (
    <div className="vz__hb">
      {bars.map((b) => (
        <div key={b.key || "none"} className={`vz__hr${b.pick ? " vz__hr--pick" : ""}`} title={`${b.l}: ${formatNaira(b.v)}`}
          onClick={b.pick ? () => onPick(b) : undefined} role={b.pick ? "button" : undefined} tabIndex={b.pick ? 0 : undefined}
          onKeyDown={b.pick ? (e) => { if (e.key === "Enter" || e.key === " ") onPick(b); } : undefined}>
          <span className="vz__hl">{b.l}</span>
          <span className="vz__ht"><span className="vz__hf" style={{ width: `${((Math.max(b.v, 0) / max) * 100).toFixed(1)}%`, background: VZ.seq }} /></span>
          <b className="vz__hv tnum">{nairaShort(b.v)}</b>
        </div>
      ))}
    </div>
  );
}

const NOT_ATTRIBUTED: Record<string, string> = { faculty: "Not attributed to a faculty", department: "Not attributed to a department", programme: "Not attributed to a programme", session: "No session" };

function ranked(kind: Kind, points: SeriesPoint[], limit: number, other: string): Bar[] {
  return seriesPoints(points, limit, other).map((p) => ({ key: p.key, l: p.key === "" ? NOT_ATTRIBUTED[kind] ?? "None" : p.label ?? p.key, v: p.amount, pick: p.pick !== false }));
}

export function IncomeCharts({ r, q, today, go }: { r: IncomeReportData; q: IncomeQuery; today: string; go: (href: string) => void }) {
  const open = (kind: Kind) => (b: Bar) => { const href = chartPick(kind, b.key, r, q, today); if (href) go(href); };
  const s = r.series;
  const itemPoints: SeriesPoint[] = r.items.map((i) => ({ key: i.item, count: i.count, amount: i.amount }));
  const panels: { kind: Kind; title: string; bars: Bar[]; note?: string }[] = [
    { kind: "item", title: "By payment item", bars: ranked("item", itemPoints, 12, "Other items") },
  ];
  if (s) {
    const months = lastN(s.month, 24), quarters = lastN(s.quarter, 20);
    panels.push(
      { kind: "month", title: "By month", bars: months.map((p) => ({ key: p.key, l: p.key, v: p.amount, pick: true })),
        note: months.length < s.month.length ? `the last ${months.length} of ${s.month.length} months; narrow the dates to see earlier ones` : undefined },
      { kind: "quarter", title: "By quarter", bars: quarters.map((p) => ({ key: p.key, l: p.key, v: p.amount, pick: true })),
        note: quarters.length < s.quarter.length ? `the last ${quarters.length} of ${s.quarter.length} quarters; narrow the dates to see earlier ones` : undefined },
      { kind: "faculty", title: "By faculty", bars: ranked("faculty", s.faculty, 15, "Other faculties") },
      { kind: "department", title: "By department", bars: ranked("department", s.department, 15, "Other departments") },
      { kind: "programme", title: "By programme", bars: ranked("programme", s.programme, 15, "Other programmes") },
      { kind: "session", title: "By academic session of the payment", bars: ranked("session", s.session, 15, "Other sessions") },
    );
  }
  return (
    <div className="grid grid--2">
      {panels.map((p) => (
        <Panel key={p.kind} title={p.title} right={p.note ?? "income received · click to open"}>
          <PBody>{p.bars.length ? <Bars bars={p.bars} onPick={open(p.kind)} /> : <div className="sub2">Nothing to show for this period.</div>}</PBody>
        </Panel>
      ))}
    </div>
  );
}
