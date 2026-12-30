import { readResource } from "../../lib/readResource";
import { useEffect, useState } from "react";
import type { PulseEvent } from "../../lib/pulse";
import type { Archive } from "../../lib/pulseHistory";
import { watchSubject } from "./watch";
import { source } from "../../lib/site";

export function useArchive(enabled: boolean) {
  const [saved, setSaved] = useState<PulseEvent[]>();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || saved) return;
    const controller = new AbortController();
    setFailed(false);
    async function fetchHistory() {
      try {
        const data = await readResource<Archive>(
          "/pulse-history.json",
          (res) => res.json(),
          controller.signal,
        );
        if (data.schemaVersion !== 1) throw Error();
        const rows = data.events.map((e) => {
          const file = {
            readiness: "scoreboard",
            interop: e.evidenceFile,
            protocol: "protocol-map",
            validators: "validator-releases",
            project: "project-updates",
          }[e.category];
          if (!file) throw Error("Missing archive evidence file");
          return {
            ...e,
            subject: watchSubject(e.subject),
            ...(e.retests && {
              retests: e.retests.map((retest) => ({
                ...retest,
                href:
                  source + "/blob/" + e.commit + "/data/reviewed-retests.json",
              })),
            }),
            href: source + "/blob/" + e.commit + "/data/" + file + ".json",
            action: "Source snapshot ↗",
          };
        });
        if (!controller.signal.aborted) setSaved(rows);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void fetchHistory();
    return () => controller.abort();
  }, [enabled, saved, attempt]);
  return { saved, failed, retry: () => setAttempt((n) => n + 1) };
}
