import { api } from "@/lib/api";
import { Shell, type Me } from "@/components/proto/Shell";
import { JupebPasswordDesk } from "../PasswordReset";

export const dynamic = "force-dynamic";

/** /jupeb/passwords — the JUPEB Office resets a candidate's portal password (7 December 2026): a link, or a temporary password at the Office */
export default async function Page() {
  const me = await api<Me>("/api/v1/iam/me");
  const office = me.ok ? me.data.activeOffice : null;
  return (
    <Shell route="jupeb/passwords" me={me.ok ? me.data : null}>
      <JupebPasswordDesk canWrite={office === "jupeb" || office === "super"} />
    </Shell>
  );
}
