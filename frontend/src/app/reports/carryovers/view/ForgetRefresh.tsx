"use client";

/** V791 round 2 (Q18): once the carry-over report has answered a refresh it asked for (?refresh=1), the refresh is taken out of the address,
 *  so a reload shows the kept figures — and the newer reading once it is kept — instead of asking for another University-wide reading each
 *  time (as the GST desk's KeptAt does). Renders nothing. */
import { useEffect } from "react";
import { addressWithoutRefresh } from "@/lib/carry-state";

export function ForgetRefresh() {
  useEffect(() => {
    const next = addressWithoutRefresh(window.location.pathname, window.location.search);
    if (next) window.history.replaceState(null, "", next);
  }, []);
  return null;
}
