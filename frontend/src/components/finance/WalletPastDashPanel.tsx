"use client";
/** V795: students' own money on their wallets while fees from earlier sessions are owed, what the wallets have paid of past fees, and
 *  whether the portal applies that money on its own. On the Bursar's and the Students Account Officer's dashboards; read after the
 *  page is drawn, so the page never waits on it; says nothing when no wallet holds such money and none has paid past fees.
 *  V795 review: the figures count the students the historical summary keeps (in study, on probation, graduated); the automatic use is
 *  named by the money it applies, and said stopped while the Bursary settles past fees itself. */
import { useEffect, useState } from "react";
import { LinkBtn, Panel, PBody, Tiles } from "@/components/proto/ui";
import { walletPastTiles, type WalletPastFigures } from "@/lib/wallet-past";
import { WalletLatePayments } from "./WalletLatePayments";

export function WalletPastDashPanel({ heldHref = null, canSettle = true }: { heldHref?: string | null; /** the office may settle a payment received twice */ canSettle?: boolean }) {
  const [f, setF] = useState<WalletPastFigures | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/bff/api/v1/nelfund/wallet-past/figures", { cache: "no-store", headers: { "X-Background": "1" } })
      .then(async (r) => { const j = r.ok ? ((await r.json()) as WalletPastFigures) : null; if (live) { setF(j); setFailed(!j); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  if (failed || !f) return null;
  const late = Number(f.latePayments ?? 0);
  if (Number(f.studentsHeld ?? 0) === 0 && Number(f.appliedPayments ?? 0) === 0 && Number(f.staleHolders ?? 0) === 0 && late === 0) return null;
  const tiles = walletPastTiles(f);
  const href = [heldHref ?? undefined, undefined, "/finance/nelfund?tab=overview"];
  return (
    <Panel title="Wallets and fees owed from earlier sessions" right={<LinkBtn kind="ghost" href="/finance/nelfund">Look up a student&rsquo;s wallet</LinkBtn>}>
      <PBody>
        <Tiles cls={tiles.length === 4 ? "grid--4" : tiles.length === 3 ? "grid--3" : "grid--2"} items={tiles.map((t, i) => [t.label, t.value, t.warn ? "var(--amber-ink)" : null, t.sub, href[i]])} />
        {/* V795 (review W3): payments that arrived after the wallet paid their session, held for the Bursary */}
        {late > 0 ? <WalletLatePayments canSettle={canSettle} /> : null}
        <div className="sub2 mt-2">A student&rsquo;s own money (old-portal outstanding fees payments, overpaid school fees, the old e-wallet, top-ups) pays any session&rsquo;s fees,
          oldest first; NELFUND money and grants pay only their own session. The student applies it from the wallet page, the Bursary from the lookup.
          The figures count students in study, on probation or graduated; a deferred, suspended or departed student is seen, and paid, on the lookup.</div>
      </PBody>
    </Panel>
  );
}
