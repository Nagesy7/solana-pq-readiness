"use client";

import {
  cloneElement,
  type CSSProperties,
  type PointerEvent,
  useState,
  useContext,
  useRef,
  useEffect,
  useMemo,
} from "react";
import { checksFor, tierOf, tiers, type Summary } from "../lib/audit";
import { reportPath } from "../lib/site";
import { useOptionalProject } from "./Start";
import { MapFilter } from "./MapFilter";
import Icon from "./Icon";
import styles from "./ReadinessMap.module.css";

const pqLayers = {
  off_curve: "Off-curve ATA",
  wire_limit: "Wire size",
  crypto_assumptions: "Signatures",
  txv2_config: "Fee config",
  sdk_readiness: "SDK / Kit",
};
const labels: Record<string, string> = {
  PASSED: "Passed",
  FAILED: "Failed",
  UNTESTED: "Not tested",
  LIBRARY: "Library failed",
  NO_READER: "No reader",
  PARTIAL: "Partial",
  PASS: "Pass",
  FAIL: "Fail",
  ...Object.fromEntries(
    Object.entries(tiers).map(([key, { label }]) => [key, label]),
  ),
};

// Each block of 250 repositories forms a ten-row Solana mark.
// A partial block shows only the available repositories.
function tilePosition(index: number) {
  const row = Math.floor(index / 25) % 10;
  return {
    "--offset": [100, 0, -100, -150, -50, 50, 150, 100, 0, -100][row] + "%",
    marginTop:
      row === 3 || row === 7 || (index >= 250 && row === 0) ? "85%" : undefined,
  } as CSSProperties;
}

export default function ReadinessMap({ rows: all }: { rows: Summary[] }) {
  const filter = useContext(MapFilter)!;
  const { layer, selectLayer: setLayer } = filter;
  const slider = useRef<HTMLDivElement>(null);
  const [repo, setRepo] = useState(all[0]?.repo ?? "");
  const project = useOptionalProject();
  const known = project?.known;
  useEffect(() => {
    if (known) setRepo(known);
  }, [known]);
  useEffect(() => {
    function reveal() {
      const toggle = document.querySelector<HTMLInputElement>(
        '[aria-controls="pq-map"]',
      );
      if (!toggle) return;
      if (location.hash === "#pq-map") toggle.checked = true;
      toggle.dataset.ready = "true";
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    function restore() {
      const saved = history.state?.mapRepo;
      if (!all.some((row) => row.repo === saved)) return;
      const state = { ...history.state };
      delete state.mapRepo;
      history.replaceState(state, "");
      setRepo(saved);
      const toggle = document.querySelector<HTMLInputElement>(
        '[aria-controls="pq-map"]',
      );
      if (toggle) toggle.checked = true;
      requestAnimationFrame(() => slider.current?.focus());
    }
    restore();
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("hashchange", reveal);
    };
  }, [all]);
  function remember() {
    history.replaceState({ ...history.state, mapRepo: repo }, "");
  }
  const [highlight, setHighlight] = useState<string>();
  const kind = all[0]?.kind ?? "pq";
  const isCon = kind === "constellation";
  const checks = checksFor(kind);
  const mapId = kind + "-map";
  const check = checks.findIndex(({ key }) => key === layer);
  const runtime = layer === "runtime";
  const overall = check === -1 && !runtime;
  // Build once per layer. Moving the selection only changes the active tile.
  const { rows, states, groups } = useMemo(() => {
    const legend = runtime
      ? ["PASSED", "PARTIAL", "LIBRARY", "FAILED", "UNTESTED", "NO_READER"]
      : overall
        ? Object.keys(tiers).filter((key) =>
            isCon ? !/SOURCE|MINIMAL/.test(key) : key !== "UNOBSERVED",
          )
        : ["PASS", "PARTIAL", isCon ? "UNOBSERVED" : "FAIL"];
    const stateOf = (row: Summary): string =>
      runtime
        ? (row.runtime_status ?? "UNTESTED")
        : overall
          ? tierOf(row)
          : row.statuses[check];
    const byState = new Map<string, Summary[]>();
    for (const row of all) {
      const state = stateOf(row);
      const group = byState.get(state);
      if (group) group.push(row);
      else byState.set(state, [row]);
    }
    const groups = legend.map((state) => ({
      state,
      items: byState.get(state) ?? [],
    }));
    const rows = groups.flatMap((group) => group.items);
    return { rows, states: rows.map(stateOf), groups };
  }, [all, check, runtime, overall, isCon]);
  const index = Math.max(
    0,
    rows.findIndex((row) => row.repo === repo),
  );
  const matches = filter.matches;
  const tiles = useMemo(
    () =>
      rows.map((row, i) => (
        <span
          key={row.repo}
          style={tilePosition(i)}
          data-repo={row.repo}
          data-state={states[i]}
          data-side={i % 25 < 8 ? "left" : i % 25 > 16 ? "right" : "center"}
          data-dim={
            (highlight
              ? highlight !== states[i]
              : matches && !matches.has(row.repo)) || undefined
          }
          data-tip={
            row.name +
            " · " +
            row.repo +
            " · " +
            labels[states[i]] +
            (overall ? ` · ${row.score}/${row.max_score ?? 100}` : "")
          }
        />
      )),
    [rows, states, highlight, matches, overall],
  );
  if (!rows.length) return null;
  // Reuse unchanged elements while the slider moves through the layer.
  const visibleTiles = tiles.slice();
  visibleTiles[index] = cloneElement(tiles[index], { "data-selected": true });
  const selected = rows[index];
  const value =
    labels[states[index]] +
    (overall ? ` · ${selected.score}/${selected.max_score ?? 100}` : "");
  const description = selected.name + " · " + selected.repo + " · " + value;
  const last = rows.length - 1;
  const step = (direction: number) =>
    setRepo(rows[Math.max(0, Math.min(last, index + direction))].repo);

  // Hit-test the original pointer coordinates before the synthetic click.
  function selectAt(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return;
    const tile = document.elementFromPoint(event.clientX, event.clientY);
    if (!tile || !event.currentTarget.contains(tile)) return;
    const next = tile.getAttribute("data-repo");
    if (next) setRepo(next);
  }

  return (
    <section
      className={styles.map}
      id={mapId}
      aria-label={isCon ? "Constellation readiness map" : "PQ readiness map"}
    >
      <div className={styles.heading}>
        <div>
          <strong>Repository map</strong>
          <span>{rows.length} projects · Full index · Filter by legend</span>
        </div>
        <label className={styles.mode}>
          <span>Color by</span>
          <select
            aria-label="Color by"
            disabled={!filter.ready}
            value={layer}
            onChange={(event) => setLayer(event.target.value)}
          >
            <option value="overall">Overall grade</option>
            {!isCon && <option value="runtime">V2 runtime</option>}
            {checks.map((item) => (
              <option key={item.key} value={item.key}>
                {"column" in item ? item.column : pqLayers[item.key]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.plot}>
        <div
          className={styles.mark}
          ref={slider}
          role="slider"
          tabIndex={filter.ready ? 0 : -1}
          aria-disabled={!filter.ready}
          aria-label="Repository"
          aria-valuemin={1}
          aria-valuemax={rows.length}
          aria-valuenow={index + 1}
          aria-valuetext={description}
          aria-describedby={mapId + "-hint"}
          onPointerDown={(event) => {
            if (event.button === 0)
              event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (
              event.buttons === 1 &&
              event.currentTarget.hasPointerCapture(event.pointerId)
            )
              selectAt(event);
          }}
          onPointerUp={(event) => {
            if (
              event.button === 0 &&
              event.currentTarget.hasPointerCapture(event.pointerId)
            )
              selectAt(event);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              remember();
              location.assign(
                reportPath(selected.repo) + (isCon ? "#constellation" : ""),
              );
              return;
            }
            switch (event.key) {
              case "PageDown":
                step(25);
                break;
              case "PageUp":
                step(-25);
                break;
              case "Home":
                setRepo(rows[0].repo);
                break;
              case "End":
                setRepo(rows[last].repo);
                break;
              case "ArrowRight":
              case "ArrowUp":
                step(1);
                break;
              case "ArrowLeft":
              case "ArrowDown":
                step(-1);
                break;
              default:
                return;
            }
            event.preventDefault();
          }}
        >
          {visibleTiles}
        </div>
        <dl className={styles.key}>
          {groups.map(({ state, items }) => (
            <div
              key={state}
              data-state={state}
              style={
                {
                  "--share": (items.length / rows.length) * 100 + "%",
                } as CSSProperties
              }
              data-active={states[index] === state || undefined}
            >
              <dt>
                <button
                  type="button"
                  disabled={!items.length || !filter.ready}
                  aria-pressed={filter.active === state}
                  aria-controls="rows"
                  aria-label={
                    labels[state] +
                    ", " +
                    items.length +
                    (items.length === 1 ? " repository" : " repositories")
                  }
                  onMouseEnter={() => items.length && setHighlight(state)}
                  onMouseLeave={() => setHighlight(undefined)}
                  onFocus={() => setHighlight(state)}
                  onBlur={() => setHighlight(undefined)}
                  onClick={() => {
                    filter.toggle(state);
                    setRepo(items[0].repo);
                    setHighlight(undefined);
                  }}
                >
                  {labels[state]}
                </button>
              </dt>
              <dd>{items.length}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.filterBar}>
        {filter.matches ? (
          <>
            <button
              type="button"
              onClick={() => {
                location.hash = "repositories";
                document.getElementById("repositories")?.focus();
              }}
            >
              View {filter.matches.size} matches
            </button>
            <button type="button" onClick={filter.reset}>
              Reset filters
            </button>
          </>
        ) : (
          <span>
            {filter.ready
              ? "Arrow keys move one tile. Page Up and Page Down move 25."
              : "Static map · all reports are in the repository list."}
          </span>
        )}
      </div>
      <div className={styles.readout} data-state={states[index]}>
        <div aria-live="polite" aria-atomic="true">
          <span id={mapId + "-hint"}>
            Repository {index + 1} of {rows.length}
          </span>
          <a
            href={reportPath(selected.repo) + (isCon ? "#constellation" : "")}
            data-state={states[index]}
            onClick={(event) => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey)
                remember();
            }}
            title={"View report for " + selected.name}
          >
            <b>
              {selected.name}
              <small>{selected.repo}</small>
            </b>{" "}
            <span>
              {value} <Icon path="M6 18 18 6M6 6h12v12" size={15} />
            </span>
          </a>
        </div>
        {project && (
          <button
            className={styles.choose}
            disabled={!filter.ready}
            type="button"
            aria-label={"Use " + selected.repo + " for checks"}
            title="Use this project for checks and CI"
            onClick={() => {
              project.setValue(selected.repo);
              const input =
                document.querySelector<HTMLInputElement>("#start input");
              input?.focus({ preventScroll: true });
              input?.scrollIntoView({ block: "center" });
            }}
          >
            <Icon path="M5 5h14v14H5zM8 12h8m-4-4v8" size={17} />
            <span>Use project</span>
          </button>
        )}
        <button
          type="button"
          aria-label="Previous repository"
          disabled={!filter.ready || index === 0}
          onClick={() => step(-1)}
        >
          <Icon path="m15 6-6 6 6 6" size={20} />
        </button>
        <button
          type="button"
          aria-label="Next repository"
          disabled={!filter.ready || index === last}
          onClick={() => step(1)}
        >
          <Icon path="m9 6 6 6-6 6" size={20} />
        </button>
      </div>
    </section>
  );
}
