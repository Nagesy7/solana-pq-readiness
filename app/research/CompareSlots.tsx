"use client";
import { useState } from "react";
import styles from "./CompareSlots.module.css";

const header =
  "slot,unix_time,non_votes,unencodable,measured,over8192,over12288,execution_cu";
function slots(csv: string) {
  const [first, ...rows] = csv.trim().split(/\r?\n/);
  if (first !== header || !rows.length)
    throw Error("Use the weekly CSV header and at least one slot.");
  const data = new Map<number, string>();
  for (const [index, line] of rows.entries()) {
    const values = line.split(",").map(Number);
    const [slot, time, total, excluded, count, eight, twelve] = values;
    if (
      !/^\d+(,\d+){7}$/.test(line) ||
      !values.every(Number.isSafeInteger) ||
      !slot ||
      !time ||
      total !== excluded + count ||
      count < eight ||
      eight < twelve ||
      data.has(slot)
    )
      throw Error("Invalid or duplicate slot on line " + (index + 2) + ".");
    data.set(slot, values.join(","));
  }
  return data;
}
export function CompareSlots({
  baseline,
  url,
}: {
  baseline: string;
  url: string;
}) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function compare(file: File) {
    if (file.size > 5 * 1024 * 1024)
      return setStatus("Choose a CSV up to 5 MiB.");
    setBusy(true);
    setStatus("Comparing slots…");
    try {
      const other = slots(await file.text());
      const res = await fetch(url);
      if (!res.ok) throw Error("Could not load the reference CSV.");
      const reference = slots(await res.text());
      let shared = 0,
        different = 0;
      const examples: number[] = [];
      for (const [slot, line] of other) {
        if (!reference.has(slot)) continue;
        shared++;
        if (reference.get(slot) !== line) {
          different++;
          if (examples.length < 3) examples.push(slot);
        }
      }
      const n = (v: number) => v.toLocaleString("en-US");
      const label = (count: number, term: string) =>
        n(count) + " " + term + (count === 1 ? "" : "s");
      setStatus(
        (shared
          ? [
              label(shared, "shared slot"),
              label(shared - different, "identical row"),
              label(different, "different row"),
            ].join(" · ") + "."
          : "No shared slots. Select a sample from the same period.") +
          " " +
          n(reference.size - shared) +
          " only in the reference · " +
          n(other.size - shared) +
          " only in your file." +
          (examples.length ? " Check slots " + examples.join(", ") + "." : ""),
      );
    } catch (e) {
      setStatus(
        e instanceof Error ? e.message : "Unable to compare this file.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={styles.compare}>
      <summary>Compare another provider’s slots</summary>
      <p>
        Use finalized Solana mainnet blocks and the same all-signer model as the{" "}
        <a href={url}>{baseline} reference CSV</a>. Each shared slot must match
        on timestamp, transaction counts, modeled overflows and execution CU.
        This checks row agreement only. It cannot verify origin, latency or
        availability.
      </p>
      <label>
        Local CSV · up to 5 MiB
        <input
          disabled={busy}
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void compare(file);
          }}
        />
      </label>
      <small>Your file stays in this browser.</small>
      <p role="status">{status}</p>
    </details>
  );
}
