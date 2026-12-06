import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { ProblemNotice } from "@/components/ProblemNotice";
import { PgOfferLetterSettings, type PgOfferSettings } from "./PgOfferLetterSettings";

export const dynamic = "force-dynamic";

/** V800: who signs the postgraduate offer letter — the name, the title under it and the signature above it */
export default async function PgOfferLetterPage() {
  const [me, settings] = await Promise.all([api<Me>("/api/v1/iam/me"), api<PgOfferSettings>("/api/v1/pg/offer-letter")]);
  return (
    <Shell route="t/pgofferletter" me={me.ok ? me.data : null}>
      {settings.ok
        ? <PgOfferLetterSettings initial={settings.data} office={me.ok ? me.data.activeOffice ?? null : null} />
        : <ProblemNotice problem={settings.problem} />}
    </Shell>
  );
}
