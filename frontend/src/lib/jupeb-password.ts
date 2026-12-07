/**
 * A JUPEB candidate's portal account as the JUPEB Office reads it before a reset (7 December 2026): the password's standing in
 * the words the JUPEB door uses (V347 temporary passwords, V718 the application number as an old-portal student's first password).
 */
export type PortalAccount = {
  id: string; application_no: string; legacy_ref: string | null; exam_no: string | null; name: string; session: string; state: string;
  from_old_portal: boolean; last_signed_in_at: string | null; locked: boolean; must_change_password: boolean; temporary: boolean;
  temporary_spent: boolean; other_applications: number | string; sent_to: string;
};

type Standing = { word: string; kind: "grey" | "info" | "ok" | "bad" | "warn" };

/** what the next sign-in meets, most pressing first: a lock, a spent or standing temporary password, a first password, or the candidate's own */
export function passwordStanding(a: Pick<PortalAccount, "locked" | "temporary" | "temporary_spent" | "must_change_password" | "from_old_portal">): Standing {
  const lock = a.locked ? " · locked after failed sign-ins" : "";
  if (a.temporary_spent) return { word: `Temporary password used or lapsed: issue another or send the link${lock}`, kind: "bad" };
  if (a.temporary) return { word: `Temporary password, to be changed at sign-in${lock}`, kind: "warn" };
  if (a.must_change_password && a.from_old_portal) return { word: `The application number, until the candidate chooses one${lock}`, kind: "warn" };
  if (a.must_change_password) return { word: `To be changed at sign-in${lock}`, kind: "warn" };
  return a.locked ? { word: "Set by the candidate · locked after failed sign-ins", kind: "bad" } : { word: "Set by the candidate", kind: "ok" };
}
