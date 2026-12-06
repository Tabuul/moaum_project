import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { crestImage } from "@/lib/pdf-crest";
import { qrMatrix } from "@/lib/qr";
import { publicOrigin } from "@/lib/public-origin";
import { signatureImageOf } from "@/lib/letter-signature";
import { pgOfferPages, type PgOfferLetter } from "@/lib/pg-offer-letter";

import { loadInstitution } from "@/lib/document/institution-server";
import { finishPdf } from "@/lib/document/pdf";

const today = () => new Date().toISOString().slice(0, 10);

/** the confirmation of offer of admission — available once the applicant has paid the acceptance fee; V389: read for the applicant
 *  (/api/v1/pg/me/offer-letter) or, for a PG student, from their own application (/api/v1/pg/student/offer-letter). V800: the letter's
 *  JSON carries its template in force and the signature of the signatory it names (lib/pg-offer-letter draws them) */
export async function pgOfferResponse(req: Request, path: string): Promise<NextResponse> {
  await loadInstitution();
  const me = await api<PgOfferLetter>(path);
  // before the acceptance fee is confirmed the API refuses the letter (PG_OFFER_NOT_YET): said as the letter has always said it
  if (!me.ok && me.problem.code !== "PG_OFFER_NOT_YET") return NextResponse.json(me.problem, { status: me.problem.status });
  const s = me.ok ? me.data : null;
  if (!s || !s.acceptanceConfirmedAt) {
    return NextResponse.json({ status: 409, title: "Offer letter not available yet", detail: "Pay the acceptance fee to accept your offer, then download your offer of admission." }, { status: 409 });
  }
  // the verification QR (V286): the public verifier of this offer, by the application number and its code; the portal's public
  // address, never the server's own (lib/public-origin)
  const verifyUrl = `${publicOrigin(req)}/verify/pg-offer/${encodeURIComponent(s.applicationNo)}?t=${s.offerCode ?? ""}`;
  const pages = pgOfferPages(s, { crest: crestImage(), signature: signatureImageOf(s.signature), qr: qrMatrix(verifyUrl), today: today() });
  const bytes = finishPdf(pages, `Offer of admission ${s.applicationNo}`, "LETTER");
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="offer-of-admission-${s.applicationNo.replace(/\//g, "-")}.pdf"` },
  });
}
