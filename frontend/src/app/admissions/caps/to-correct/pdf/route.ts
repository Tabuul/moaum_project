import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { logServerExport } from "@/lib/export-log-server";
import { loadInstitution } from "@/lib/document/institution-server";
import { formatDocDateTime } from "@/lib/document/institution";
import { readToCorrectSession, toCorrectFileName, toCorrectPath, type AdmittedToCorrect } from "@/lib/caps-to-correct";
import { toCorrectPdf } from "@/lib/caps-to-correct-pdf";
import type { Me } from "@/components/proto/Shell";

export const dynamic = "force-dynamic";

/**
 * /admissions/caps/to-correct/pdf?session=2026/2027 — the admitted candidates whose course JAMB changed after the offer, as listed
 * under "Does the list reconcile?" on the CAPS intake screen, as a PDF on the University's letterhead (lib/caps-to-correct-pdf). The
 * rows are the screen's own (the API's admitted-to-correct reconciliation, held to the office's scope); the download is recorded
 * on the export log.
 */
export async function GET(req: Request) {
  const session = readToCorrectSession(Object.fromEntries(new URL(req.url).searchParams));
  if (!session) return NextResponse.json({ status: 400, title: "Choose the admission session." }, { status: 400 });
  const inst = await loadInstitution();
  const [res, me] = await Promise.all([api<AdmittedToCorrect[]>(toCorrectPath(session)), api<Me>("/api/v1/iam/me")]);
  if (!res.ok) return NextResponse.json(res.problem, { status: res.problem.status || 500 });
  const doc = toCorrectPdf(res.data, { inst, session, generatedBy: me.ok ? me.data.name ?? null : null, generatedAt: formatDocDateTime(new Date(), inst) });
  await logServerExport({ report: doc.title, format: "PDF", rows: res.data.length, meta: doc.meta, sub: doc.sub }, req);
  return new NextResponse(Buffer.from(doc.bytes), {
    status: 200,
    headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${toCorrectFileName(session, "pdf")}"`, "cache-control": "no-store" },
  });
}
