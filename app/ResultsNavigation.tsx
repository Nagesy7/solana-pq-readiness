"use client";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from "react";
import Icon from "./Icon";
import { reportPath } from "../lib/site";

function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return !(
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  );
}

const returnKey = "solpq:return";
function navigationHistory() {
  return (
    window as Window & {
      navigation?: {
        currentEntry?: { index: number; key: string };
        entries: () => { key: string }[];
      };
    }
  ).navigation;
}

// Only the index history entry receives a marker. Report URLs stay canonical.
export function markResult(event: MouseEvent<HTMLAnchorElement>, repo: string) {
  if (!plainClick(event)) return;
  const url = new URL(location.href);
  const marker = new URLSearchParams({ result: repo });
  if (!event.currentTarget.closest("[data-short]")) marker.set("full", "1");
  url.hash = marker.toString();
  history.replaceState(history.state, "", url);
  // Production redacts the preceding URL. Pass only index filters
  // to the next report in this tab, without referring URLs or tracking fields.
  url.search =
    event.currentTarget.closest<HTMLElement>("#rows")?.dataset.query ?? "";
  try {
    sessionStorage.setItem(
      returnKey,
      JSON.stringify({
        key: navigationHistory()?.currentEntry?.key,
        expires: Date.now() + 60000,
        path: url.pathname + url.search + url.hash,
      }),
    );
  } catch {
    // Browser Back still restores the marked entry when storage is disabled.
  }
}

function resultFrom(url: URL) {
  if (!url.hash.startsWith("#result=")) return null;
  return new URLSearchParams(url.hash.slice(1)).get("result");
}

export function useRestoreResult(
  ready: boolean,
  list: RefObject<HTMLDivElement | null>,
  full: boolean,
  setFull: (value: boolean) => void,
) {
  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    function restore() {
      const url = new URL(location.href);
      // The visible URL loses its transient marker on the first return. Keep
      // only a validated public row on this entry for subsequent traversals.
      const saved = history.state?.solpqRow;
      const previous =
        url.hash === "#repositories" &&
        saved?.query === list.current?.dataset.query
          ? saved
          : undefined;
      const repo = resultFrom(url) ?? previous?.repo;
      if (typeof repo !== "string") return;
      const link = Array.from(
        list.current?.querySelectorAll<HTMLAnchorElement>(".report-link") ?? [],
      ).find((a) => a.pathname === reportPath(repo));
      const expanded =
        previous?.full ||
        new URLSearchParams(url.hash.slice(1)).get("full") === "1";
      // React may defer rendering the expanded list past the next frame.
      // Keep the marker until this effect runs again after that commit.
      if (!full && link && (expanded || link.closest("[data-extra]"))) {
        setFull(true);
        return;
      }
      url.hash = "repositories";
      history.replaceState(
        {
          ...history.state,
          solpqRow: link
            ? { repo, full, query: list.current?.dataset.query }
            : undefined,
        },
        "",
        url,
      );
      const target = link ?? document.getElementById("repositories");
      frame = requestAnimationFrame(() => {
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({
          block: link ? "center" : "start",
          behavior: "instant",
        });
      });
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", restore);
    };
  }, [ready, list, full, setFull]);
}

function previousKey() {
  const nav = navigationHistory();
  const index = nav?.currentEntry?.index;
  return index ? nav?.entries()[index - 1]?.key : undefined;
}

function previousResults(
  repo: string,
): { href: string; key?: string } | undefined {
  try {
    const entry = sessionStorage.getItem(returnKey);
    if (!entry) {
      const previous = history.state?.solpqIndex;
      if (
        previous?.key &&
        previous.key === previousKey() &&
        previous.repo === repo
      ) {
        const url = new URL(previous.href, location.origin);
        if (
          url.origin === location.origin &&
          ["/", "/constellation/"].includes(url.pathname) &&
          resultFrom(url) === repo
        )
          return {
            href: url.pathname + url.search + url.hash,
            key: previous.key as string,
          };
      }
      return;
    }
    sessionStorage.removeItem(returnKey);
    const { expires, path, key } = JSON.parse(entry);
    if (
      !(expires > Date.now()) ||
      typeof path !== "string" ||
      (key && key !== previousKey())
    )
      return;
    const url = new URL(path, location.origin);
    if (
      url.origin !== location.origin ||
      !["/", "/constellation/"].includes(url.pathname) ||
      resultFrom(url) !== repo
    )
      return;
    const href = url.pathname + url.search + url.hash;
    if (key)
      history.replaceState(
        { ...history.state, solpqIndex: { href, key, repo } },
        "",
      );
    return { href, key };
  } catch {
    return;
  }
}

export function ResultsBackLink({
  repo,
  track,
  children,
}: {
  repo: string;
  track: "source" | "runtime";
  children: ReactNode;
}) {
  const [results, setResults] = useState<ReturnType<typeof previousResults>>();
  useEffect(() => {
    const previous = previousResults(repo);
    if (previous) setResults(previous);
  }, [repo]);
  const [constellation, setConstellation] = useState(false);
  useEffect(() => {
    const sync = () => setConstellation(location.hash === "#constellation");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const trackUrl = new URL(results?.href ?? "/", "https://solpq.xyz");
  const sameIndex = trackUrl.pathname === "/" && !!results;
  const params = sameIndex ? trackUrl.searchParams : new URLSearchParams();
  params.set("track", track);
  return (
    <>
      <a
        href={
          results?.href ||
          (constellation ? "/constellation/#repositories" : "/#repositories")
        }
        onClick={(event) => {
          if (
            results?.key &&
            plainClick(event) &&
            previousKey() === results.key
          ) {
            event.preventDefault();
            history.back();
          }
        }}
      >
        {results ? (
          <>
            <span aria-hidden="true">←&nbsp;</span>Back to results
          </>
        ) : constellation ? (
          "Constellation repositories"
        ) : (
          children
        )}
      </a>
      <span className="report-sep" aria-hidden="true">
        /
      </span>
      <a
        className="report-track-link"
        data-track={track}
        href={
          "/?" +
          params.toString() +
          (sameIndex ? trackUrl.hash : "#repositories")
        }
      >
        {track === "source"
          ? "Track 2: Programs & tools"
          : "Track 1: Transaction-handling"}
      </a>
    </>
  );
}

export function CopyResults({
  ready,
  query,
}: {
  ready: boolean;
  query: string;
}) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (manual) input.current?.select();
  }, [manual]);
  async function copy() {
    const url = new URL(location.pathname, location.origin);
    url.search = query;
    url.hash = "repositories";
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
    } catch {
      setManual(url.href);
    }
  }
  return (
    <>
      <button
        type="button"
        className="copy-results"
        disabled={!ready}
        onClick={manual ? () => setManual("") : copy}
        aria-label={manual ? "Close results link" : "Copy results link"}
        title={
          manual
            ? "Close results link"
            : "Copy a link including search, filters and sort"
        }
      >
        <Icon
          path={
            manual
              ? "M6 6l12 12M18 6L6 18"
              : copied
                ? "M4 12l5 5L20 6"
                : "M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"
          }
        />
        <span>{manual ? "Close" : copied ? "Copied" : "Copy link"}</span>
      </button>
      <span role="status" className="assistive">
        {copied ? "Results link copied" : ""}
      </span>
      {manual && (
        <input
          className="results-link"
          ref={input}
          readOnly
          aria-label="Results link"
          value={manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
    </>
  );
}
