import { api } from "@/lib/api";
import type { Me } from "@/components/proto/Shell";
import { ReportDoc } from "@/components/proto/ReportDoc";
import { ReportToolbar } from "@/components/proto/ReportToolbar";
import { ProblemNotice } from "@/components/ProblemNotice";
import { type ReportColumn, officeLabel, reportFor, sessionSlug } from "@/lib/report";
import { defaultSession } from "@/lib/sessions-server";
import { CARRY_OVER_DEFINITION, figuresAsAt } from "@/lib/carry-state";
import { ForgetRefresh } from "./ForgetRefresh";

export const dynamic = "force-dynamic";

const spec = reportFor("carryovers")!;

interface CarryRow { [k: string]: string | number; faculty: string; programme: string; course: string; title: string; units: number; students: number }
interface Carryovers { session: string; rows: CarryRow[]; totals: { students: number | string; units: number | string }; distinctStudents: number;
  /** V791 round 1 (P18): when the figures were worked out, and whether a newer reading is on its way (missing on an older answer) */
  at?: string | null; refreshing?: boolean | null }

const columns: ReportColumn[] = [
  { key: "faculty", label: "Faculty" },
  { key: "programme", label: "Programme" },
  { key: "course", label: "Course" },
  { key: "title", label: "Title" },
  { key: "units", label: "Units", align: "right" },
  { key: "students", label: "Students carrying", align: "right", total: true },
];

/** the carryover return: for every active student, the courses the student owes as carry-overs (registration.carryovers' rule, V791),
 *  grouped by faculty, programme and course — the re-sit load the department must offer. V791 round 1 (P18): the University's and a
 *  faculty's figures are kept a few minutes and say when they were worked out; ?refresh=1 asks for a new reading. */
export default async function CarryoverReport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  const session = typeof p.session === "string" ? p.session : await defaultSession();
  const [me, data] = await Promise.all([
    api<Me>("/api/v1/iam/me"),
    api<Carryovers>(`/api/v1/reports/carryovers?session=${encodeURIComponent(session)}${p.refresh === "1" ? "&refresh=true" : ""}`),
  ]);
  // V791 round 2 (Q18): a refresh asked for is answered once — the kept figures, dated, with a newer reading on its way, or "being
  // prepared" when nothing is kept — and taken out of the address, so a reload never asks again
  const forget = p.refresh === "1" ? <ForgetRefresh /> : null;
  if (!data.ok) return <div style={{ padding: "var(--s-6)" }}>{forget}<ProblemNotice problem={data.problem} /></div>;
  const d = data.data;
  const scopeLabel = (d as { scope?: { label?: string } | null }).scope?.label ? `${(d as { scope?: { label?: string } }).scope!.label} · ` : "";

  const carried = Number(d.totals.students) || 0;
  const sheetHeaders = columns.map((k) => k.label);
  const sheetRows = d.rows.map((r) => columns.map((k) => r[k.key as keyof CarryRow] ?? ""));

  return (
    <>
    {forget}
    <ReportDoc
      title={spec.title}
      subtitle={`${scopeLabel}${spec.subtitle}`}
      session={session}
      columns={columns}
      rows={d.rows}
      totals={d.totals}
      issuedFor={officeLabel(me.ok ? me.data.activeOffice : null)}
      note={d.rows.length
        ? `${d.distinctStudents.toLocaleString()} active student${d.distinctStudents === 1 ? "" : "s"} carry ${carried.toLocaleString()} course-registration${carried === 1 ? "" : "s"} across ${d.rows.length} course${d.rows.length === 1 ? "" : "s"}. ${CARRY_OVER_DEFINITION} ${figuresAsAt(d.at, d.refreshing)}`
        : `No active student currently carries a carry-over. ${CARRY_OVER_DEFINITION} ${figuresAsAt(d.at, d.refreshing)}`}
      toolbar={<ReportToolbar headers={sheetHeaders} rows={sheetRows} filename={`carryover-return-${sessionSlug(session)}`} title={`${spec.title} · ${session}`} keep={{ report: "carryovers", period: session }} />}
    />
    </>
  );
}
