"use client";

import { readResource } from "../lib/readResource";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { lookup, repositorySlug } from "../lib/repository";
import { indexSections, reportPages } from "../lib/sections";
import Icon from "./Icon";
import styles from "./QuickSearch.module.css";

type Result = {
  title: string;
  branch?: string;
  detail: string;
  href: string;
  kind: "Section" | "Page" | "Report" | "Project" | "Validator" | "Protocol";
};

type SearchIndex = {
  schemaVersion: 1;
  briefs?: Record<string, string>;
  decisions?: Pick<Result, "title" | "detail" | "href">[];
  branches?: Array<[repo: string, name: string, branch: string]>;
  nodes: Array<[repo: string, pq: number | null, layer: string]>;
  validators: Array<[repo: string, names: string[]]>;
  gates: Array<[id: string, title: string | null, status: string | null]>;
};

const pages: Result[] = [
  [
    "3D blocker graph",
    "Trace SDK releases to downstream projects",
    "/sync/?view=3d#dependency-graph",
  ],
  [
    "Agent setup",
    "AGENTS.md and first prompt for your repository",
    "/#add-to-your-repo",
  ],
  [
    "Generate CI",
    "GitHub Actions for indexed and unlisted repositories",
    "/developers/#ci-check",
  ],
  ["SolPQ Pulse", "Updates, news, network status and subscriptions", "/pulse/"],
  [
    "SolPQ Interop",
    "Payment readers, SDK versions, resolved dependencies and retests",
    "/interop/",
  ],
  ["SolPQ Sync", "Infrastructure, releases and protocol gates", "/sync/"],
  [
    "Developer guide",
    "Check a branch or generate a CI workflow",
    "/developers/",
  ],
  ["Transactions", "V2 messages, sizes and SDK evidence", "/transactions/"],
  ["Ecosystem", "Clients, custody and upstream blockers", "/ecosystem/"],
  ["Roadmap", "Post-quantum milestones and gates", "/roadmap/"],
  ["Research", "Receipts, benchmarks and migration work", "/research/"],
  [
    "Decision dashboard",
    "Release choice, observed capabilities and the next blocked step",
    "/#decision",
  ],
  [
    "Readiness index",
    "Repository scores and source evidence",
    "/#repositories",
  ],
].map(([title, detail, href]) => ({ title, detail, href, kind: "Page" }));

const normalise = (value: string) =>
  value.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");

const sectionResults: Result[] = Object.entries(reportPages).flatMap(
  ([path, report]) =>
    Object.entries(report.sections).map(([id, title]) => ({
      title,
      detail:
        id === "byte-study"
          ? "Research · Two signers, ALT addresses and instruction data"
          : report.name,
      href: path + "#" + id,
      kind: "Section" as const,
    })),
);
sectionResults.push(
  ...[
    [
      "Address lookup tables",
      "ALT expansion and two-signer limits",
      "lookup-budget",
    ],
    ["Block packing", "PQ adoption and high-CU blocks", "weekly-packing"],
    ["Program overflow", "Compare 8 and 12 KiB by program", "program-overflow"],
    ["Squads v4", "Transaction signer counts", "squads-signers"],
    ["Fee density", "Leader fees per byte and compute unit", "fee-density"],
  ].map(([title, detail, id]) => ({
    title,
    detail,
    href: "/research/#" + id,
    kind: "Section" as const,
  })),
  {
    title: "Constellation",
    detail: "Readiness index",
    href: "/constellation/",
    kind: "Page",
  },
  {
    title: "Wallet demo",
    detail: "Local workbench",
    href: "/demo/",
    kind: "Page",
  },
  ...Object.entries(indexSections).flatMap(([path, sections]) =>
    Object.entries(sections).map(([label, hash]) => ({
      title:
        path === "/constellation/"
          ? "Constellation " + label.toLowerCase()
          : label,
      detail:
        path === "/demo/"
          ? "Wallet demo"
          : path === "/"
            ? "Post-quantum readiness"
            : "Constellation",
      href: path + hash,
      kind: "Section" as const,
    })),
  ),
);

function search(query: string, remote: Result[]) {
  const match = lookup(query);
  const scope = match.pkg ? query.trim() : match.query;
  const needle = normalise(scope);
  const owner = (item: Result) =>
    item.title.toLowerCase() === match.slug.toLowerCase() &&
    item.kind === "Report";
  const rank = (item: Result) =>
    owner(item)
      ? -1
      : Number(!normalise(item.title).startsWith(needle)) +
        Number(!normalise(item.title).includes(needle));
  const terms = scope.split(/\s+/).map(normalise).filter(Boolean);
  const results = (needle ? [...pages, ...sectionResults, ...remote] : pages)
    .filter((item) => {
      if (match.url && !match.slug) return false;
      if (owner(item)) return true;
      // Raw branch names can look like repository slugs. Only match an
      // indexed branch literally, never a branch from a pasted URL.
      if (match.slug && !match.pkg)
        return (
          item.title.toLowerCase() === match.query ||
          (!match.url && item.branch?.toLowerCase() === match.query)
        );
      if (scope.startsWith("@"))
        return (
          item.title.toLowerCase() === scope.toLowerCase() ||
          item.title.toLowerCase().startsWith(scope.toLowerCase() + "@")
        );
      if (!needle) return true;
      const text = normalise(item.title + item.detail);
      return (
        text.includes(needle) || terms.every((word) => text.includes(word))
      );
    })
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 12);

  return { match, scope, results };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isRepo(value: unknown) {
  return hasText(value) && repositorySlug(value) === value;
}

// Reject the entire feed if a row is unusable. Dropping just that row could
// incorrectly label a listed repository as unlisted.
function isSearchIndex(data: unknown): data is SearchIndex {
  if (!isRecord(data) || data.schemaVersion !== 1) return false;
  const { nodes, validators, gates, decisions, branches, briefs } = data;
  return (
    Array.isArray(nodes) &&
    nodes.length > 0 &&
    nodes.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 3 &&
        isRepo(row[0]) &&
        (row[1] === null ||
          (Number.isInteger(row[1]) && row[1] >= 0 && row[1] <= 100)) &&
        hasText(row[2]),
    ) &&
    Array.isArray(validators) &&
    validators.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        isRepo(row[0]) &&
        Array.isArray(row[1]) &&
        row[1].length > 0 &&
        row[1].every(hasText),
    ) &&
    Array.isArray(gates) &&
    gates.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 3 &&
        hasText(row[0]) &&
        /^\d+$/.test(row[0]) &&
        (row[1] === null || hasText(row[1])) &&
        (row[2] === null || hasText(row[2])),
    ) &&
    (briefs === undefined ||
      (isRecord(briefs) && Object.values(briefs).every(hasText))) &&
    (branches === undefined ||
      (Array.isArray(branches) &&
        branches.every(
          (row) =>
            Array.isArray(row) &&
            row.length === 3 &&
            isRepo(row[0]) &&
            hasText(row[1]) &&
            hasText(row[2]),
        ))) &&
    (decisions === undefined ||
      (Array.isArray(decisions) &&
        decisions.every(
          (item) =>
            isRecord(item) &&
            hasText(item.title) &&
            hasText(item.detail) &&
            hasText(item.href) &&
            /^\/[a-z0-9/-]*#[a-z0-9-]+$/i.test(item.href) &&
            !item.href.startsWith("//"),
        )))
  );
}

async function loadIndex(signal: AbortSignal): Promise<Result[]> {
  const data = await readResource<unknown>(
    "/search.json",
    (res) => res.json(),
    signal,
  );
  if (!isSearchIndex(data)) throw new Error("Invalid search index");
  const projectResults = data.nodes.map(([repo, pq, layer]) => ({
    title: repo,
    detail: `${layer}${pq === null ? " · unscored source" : ` · PQ ${pq}/100`}`,
    href: `/sync/?project=${encodeURIComponent(repo)}#infrastructure`,
    kind: "Project" as const,
  }));
  const validatorResults = data.validators.map(([repo, names]) => ({
    title: names.join(" / "),
    detail: repo,
    href: `/sync/?client=${encodeURIComponent(repo)}#validator-upgrades`,
    kind: "Validator" as const,
  }));
  const protocolResults = data.gates.map(([id, title, status]) => ({
    title: `SIMD-${id} · ${title ?? "Protocol reference"}`,
    detail: status ?? "Status not recorded",
    href: `/sync/?simd=${id}#protocol-map`,
    kind: "Protocol" as const,
  }));
  const reports = data.nodes
    .filter(([, pq]) => pq !== null)
    .map(([repo, pq]) => ({
      title: repo,
      detail: ["PQ report · " + pq + "/100", data.briefs?.[repo]]
        .filter(Boolean)
        .join(" · "),
      kind: "Report" as const,
      href: "/repositories/" + repo.toLowerCase() + "/",
    }));
  return [
    // A branch name may contain a SIMD number. Prefer the protocol on ties.
    ...protocolResults,
    ...(data.decisions ?? []).map(({ title, detail, href }) => ({
      title,
      detail,
      href,
      kind: "Section" as const,
    })),
    ...(data.branches ?? []).map(([repo, name, branch]) => ({
      title: name + " · " + branch,
      branch,
      detail: "Experimental ML-DSA-44 source · " + repo,
      kind: "Section" as const,
      href: "/interop/#branch-" + repo.replace("/", "_"),
    })),
    ...validatorResults,
    ...projectResults,
    ...reports,
  ];
}

export default function QuickSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const localTarget = useRef<HTMLElement | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [shortcutLabel, setShortcutLabel] = useState("⌘ K");
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<
    "idle" | "loading" | "unavailable" | Result[]
  >("idle");
  const [active, setActive] = useState(0);
  const loading = index === "loading";
  const unavailable = index === "unavailable";
  // Leave the closed dialog out of the initial results render on every page.
  const { match, scope, results } = useMemo(
    () =>
      index === "idle"
        ? { match: lookup(""), scope: "", results: [] }
        : search(query, Array.isArray(index) ? index : []),
    [query, index],
  );

  // The dialog's close event is queued. A reopen in the same task must
  // replace the pending request even if React batches both loading states.
  const request = useRef<AbortController | null>(null);
  function cancelRequest() {
    request.current?.abort();
    request.current = null;
  }

  useEffect(() => () => request.current?.abort(), []);

  function startRequest() {
    cancelRequest();
    const controller = new AbortController();
    request.current = controller;
    setIndex("loading");
    loadIndex(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setIndex(items);
      },
      () => {
        if (!controller.signal.aborted) setIndex("unavailable");
      },
    );
  }

  function retry() {
    startRequest();
    field.current?.focus();
  }

  const open = () => {
    document.getElementById("sections")?.hidePopover?.();
    if (!dialog.current?.open) dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop = 0;
    document.getElementById("quick-list")?.scrollTo(0, 0);
    setQuery("");
    setActive(0);
    requestAnimationFrame(() => field.current?.focus());
    if (!Array.isArray(index)) startRequest();
  };

  useEffect(() => {
    if (dialog.current?.open)
      document
        .getElementById("quick-option-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, query]);
  const close = () => {
    cancelRequest();
    dialog.current?.close();
  };

  const follow = (item: Result | undefined) => {
    if (!item) return;
    const target = new URL(item.href, location.href);
    const localSection =
      target.hash !== "" &&
      !target.search &&
      target.pathname === location.pathname;
    localTarget.current = localSection
      ? document.getElementById(target.hash.slice(1))
      : null;
    close();
    window.location.assign(localSection ? target.hash : item.href);
  };

  const openFromKeyboard = useEffectEvent(open);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        void openFromKeyboard();
      }
    };
    window.addEventListener("keydown", shortcut);
    const platform =
      (navigator as Navigator & { userAgentData?: { platform: string } })
        .userAgentData?.platform ?? navigator.platform;
    if (!/Mac|iPhone|iPad|iOS/i.test(platform)) setShortcutLabel("Ctrl K");
    setReady(true);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <>
      <button
        ref={trigger}
        disabled={!ready}
        aria-keyshortcuts="Control+k Meta+k"
        type="button"
        className={styles.trigger}
        aria-label="Search SolPQ"
        onClick={open}
      >
        <Icon path="m21 21-4.4-4.4m2.4-5.1a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />
        <span>Search</span>
        <kbd>{shortcutLabel}</kbd>
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="search-title"
        onCancel={cancelRequest}
        onClose={() => {
          if (dialog.current?.open) return;
          cancelRequest();
          if (!Array.isArray(index)) setIndex("idle");
          const target = localTarget.current;
          localTarget.current = null;
          if (!target) {
            trigger.current?.focus({ preventScroll: true });
            return;
          }
          if (!target.hasAttribute("tabindex") && target.tabIndex < 0) {
            target.tabIndex = -1;
            target.addEventListener(
              "blur",
              () => target.removeAttribute("tabindex"),
              { once: true },
            );
          }
          target.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <div className={styles.topline}>
          <label id="search-title" htmlFor="solpq-quick-search">
            Search SolPQ
          </label>
          <button
            type="button"
            className={styles.close}
            onClick={close}
            aria-label="Close search"
          >
            Esc
          </button>
        </div>
        <div className={styles.inputWrap}>
          <Icon
            path="m21 21-4.4-4.4m2.4-5.1a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
            size={18}
          />
          <input
            id="solpq-quick-search"
            ref={field}
            role="combobox"
            aria-controls="quick-list"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-activedescendant={
              results[active] ? "quick-option-" + active : undefined
            }
            value={query}
            autoComplete="off"
            placeholder="Search pages, projects, SIMDs"
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !results.length) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((current) =>
                  Math.min(current + 1, results.length - 1),
                );
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((current) => Math.max(current - 1, 0));
              }
              if (event.key === "Enter") {
                event.preventDefault();
                follow(results[active]);
              }
            }}
          />
        </div>
        <p className={styles.hint} aria-live="polite">
          {match.message && match.message + " "}
          {loading
            ? "Loading infrastructure index…"
            : unavailable
              ? "Infrastructure unavailable. Search pages and sections."
              : `${results.length} results · ↑ ↓ to move · Enter to open`}
        </p>
        {unavailable && (
          <button type="button" className={styles.retry} onClick={retry}>
            Retry search
          </button>
        )}
        <div
          className={styles.results}
          id="quick-list"
          role="listbox"
          aria-label="Search results"
          aria-busy={loading}
        >
          {results.map((item, index) => (
            <button
              key={item.kind + item.href + item.title}
              type="button"
              id={"quick-option-" + index}
              tabIndex={-1}
              role="option"
              aria-selected={active === index}
              className={active === index ? styles.active : undefined}
              onMouseMove={() => setActive(index)}
              onClick={() => follow(item)}
            >
              <span className={styles.kind}>{item.kind}</span>
              <span>
                <b>{item.title}</b>
                <small>{item.detail}</small>
              </span>
              <Icon path="m5 12h14m-6-6 6 6-6 6" />
            </button>
          ))}
          {Array.isArray(index) && !results.length && (
            <p className={styles.empty}>
              {match.url && !match.slug
                ? "Check the address and try again."
                : scope.startsWith("@")
                  ? "No indexed package. Try its GitHub repository."
                  : match.slug
                    ? "Unlisted repository. Use the local check in Developers. Your search stays in this tab."
                    : "No matches. Try a page name, project or SIMD number."}
            </p>
          )}
        </div>
        {Array.isArray(index) &&
          !results.length &&
          match.slug &&
          !match.pkg && (
            <a
              className={styles.hint}
              href={
                "/developers/?custom=1#local-check?repo=" +
                encodeURIComponent(match.slug)
              }
            >
              Check locally · Only the URL fragment carries this name
            </a>
          )}
      </dialog>
    </>
  );
}
