import type { PulseEvent } from "../../lib/pulse";
import { revision } from "../../lib/pulseHistory";

import { projectRepo, originalProjectRepo } from "../../lib/site";

export function watchSubject(name: string) {
  return name === originalProjectRepo ? projectRepo : name;
}

export type Preferences = { subjects: string[]; read: string[] };
export const key = "solpq.pulse.watch.v1";
export const empty: Preferences = { subjects: [], read: [] };
export function load(): Preferences {
  const raw = localStorage.getItem(key);
  if (!raw) return empty;
  const prefs = JSON.parse(raw);
  if (
    !Array.isArray(prefs?.subjects) ||
    !Array.isArray(prefs?.read) ||
    ![...prefs.subjects, ...prefs.read].every((v) => typeof v === "string")
  )
    return empty;
  return {
    subjects: [...new Set<string>(prefs.subjects.map(watchSubject))],
    read: prefs.read,
  };
}
export function follows(e: PulseEvent, subjects: string[]) {
  return (
    subjects.includes(e.subject) ||
    e.downstream.some((repo) => subjects.includes(repo))
  );
}
export function unread(events: PulseEvent[], prefs: Preferences) {
  const seen = new Set(prefs.read);
  return events.filter(
    (e) => follows(e, prefs.subjects) && !seen.has(revision(e)),
  ).length;
}
