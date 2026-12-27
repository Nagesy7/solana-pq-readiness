"use client";

import { useEffect, useState } from "react";
import { providers } from "../lib/providers";

const deadlines = providers.flatMap((p) =>
  p.services.flatMap((s) =>
    [s.term?.startedOn, s.term?.endsAt].flatMap((d) =>
      d ? [Date.parse(d)] : [],
    ),
  ),
);
// Static HTML uses date-only attribution for scheduled terms until the browser clock is available.
export function useSupportTime() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!deadlines.length) return;
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const next = Math.min(...deadlines.filter((d) => d > time));
      if (Number.isFinite(next))
        timer = window.setTimeout(refresh, Math.min(next - time, 2147483647));
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return now;
}
