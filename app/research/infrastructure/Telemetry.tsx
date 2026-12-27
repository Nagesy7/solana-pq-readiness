"use client";
import { useRef, useState } from "react";
import { source } from "../../../lib/site";

const deviceLabels = {
  readMBps: "Read MB/s",
  writeMBps: "Write MB/s",
  peakWriteMBps: "Peak write MB/s",
  readIops: "Read IOPS",
  writeIops: "Write IOPS",
  writeBytes: "Bytes written",
  queueDepth: "Mean queue depth",
  busyPct: "Busy time (%)",
  p95ReadMs: "Read mean p95 (ms)",
  p99ReadMs: "Read mean p99 (ms)",
  p95WriteMs: "Write mean p95 (ms)",
  p99WriteMs: "Write mean p99 (ms)",
  p95OperationWriteMs: "Write p95 bucket (ms)",
  p99OperationWriteMs: "Write p99 bucket (ms)",
};
const metricLabels = {
  slotsPerSecond: "Replay slots/s",
  slotLag: "Slot lag",
  bytesPerSlot: "Ledger bytes/slot",
  writeAmplification: "Ledger write ratio",
  accountsPerSecond: "Accounts created/s",
  accountsReadPerSecond: "Accounts read/s",
  accountsWrittenPerSecond: "Accounts written/s",
  compactionReadBytes: "Compaction bytes read",
  compactionWriteBytes: "Compaction bytes written",
  compactionAmplification: "Compaction / ingest ratio",
  stallSeconds: "Stalls (s)",
  snapshotCreateSeconds: "Snapshot creation (s)",
  snapshotRestoreSeconds: "Snapshot restore (s)",
  catchupSeconds: "Catch-up (s)",
};
type Values<T> = Record<keyof T, number | null>;
type Report = {
  source: "fixture" | "linux";
  durationSeconds: number;
  intervals: number;
  startUtc: string;
  endUtc: string;
  devices: (Values<typeof deviceLabels> & { role: string })[];
  metrics: Values<typeof metricLabels>;
};
function valid(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
  );
}
function validateFields(
  record: Record<string, unknown>,
  labels: Record<string, string>,
  extra: string[] = [],
) {
  if (!record || typeof record !== "object" || Array.isArray(record))
    throw Error();
  for (const key of Object.keys(record)) {
    if (extra.includes(key)) continue;
    if (
      !Object.hasOwn(labels, key) ||
      !(record[key] === null || valid(record[key]))
    )
      throw Error();
  }
}
async function readFile(file: File): Promise<Report> {
  if (file.size > 65536) throw Error();
  const raw = JSON.parse(await file.text());
  const keys = [
    "schemaVersion",
    "kind",
    "source",
    "physicality",
    "startUtc",
    "endUtc",
    "durationSeconds",
    "intervals",
    "latencyScope",
    "devices",
    "metrics",
  ];
  const utc = (value: unknown) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value));
  if (
    Object.keys(raw).some((key) => !keys.includes(key)) ||
    !utc(raw.startUtc) ||
    !utc(raw.endUtc) ||
    Date.parse(raw.startUtc) >= Date.parse(raw.endUtc)
  )
    throw Error();
  if (
    raw.kind !== "solpq-validator-io" ||
    raw.schemaVersion !== 1 ||
    raw.physicality !== "block-device" ||
    !["fixture", "linux"].includes(raw.source) ||
    !valid(raw.durationSeconds) ||
    !raw.durationSeconds ||
    !Number.isSafeInteger(raw.intervals) ||
    raw.intervals < 1 ||
    !Array.isArray(raw.devices) ||
    !raw.devices.length ||
    raw.devices.length > 4
  )
    throw Error();
  const roles = new Set();
  for (const device of raw.devices) {
    validateFields(device, deviceLabels, ["role"]);
    if (
      !["ledger", "accounts", "snapshots", "shared"].includes(device.role) ||
      roles.has(device.role)
    )
      throw Error();
    roles.add(device.role);
    if (
      ![
        device.readMBps,
        device.writeMBps,
        device.peakWriteMBps,
        device.readIops,
        device.writeIops,
        device.writeBytes,
        device.queueDepth,
        device.busyPct,
      ].every(valid) ||
      device.busyPct > 100
    )
      throw Error();
  }
  validateFields(raw.metrics, metricLabels);
  return raw;
}
function fields(
  labels: Record<string, string>,
  values: Record<string, unknown>,
) {
  return (
    <dl>
      {Object.entries(labels).map(([key, label]) => {
        const value = values[key];
        return (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              {valid(value)
                ? value.toLocaleString("en-US", { maximumFractionDigits: 6 })
                : "Unavailable"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
function Device({
  device,
  duration,
}: {
  device: Report["devices"][number];
  duration: number;
}) {
  const [capacity, setCapacity] = useState("");
  const daily = ((device.writeBytes ?? 0) * 86400) / duration / 1e12;
  return (
    <div className="lab-panel">
      <h3>{device.role} · block device</h3>
      {fields(deviceLabels, device)}
      <label>
        Usable capacity (TB){" "}
        <input
          type="number"
          step="any"
          min="0.01"
          max="1000"
          value={capacity}
          placeholder="Enter to estimate DWPD"
          onChange={(e) => setCapacity(e.target.value)}
        />
      </label>
      <p>
        At this sustained whole-device rate,{" "}
        {daily.toLocaleString("en-US", { maximumFractionDigits: 6 })} TB/day
        {+capacity >= 0.01 && +capacity <= 1000
          ? " · " +
            (daily / +capacity).toLocaleString("en-US", {
              maximumFractionDigits: 6,
            }) +
            " DWPD"
          : ""}
        .
      </p>
    </div>
  );
}
export default function Telemetry() {
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  async function load(file: File) {
    const request = ++sequence.current;
    setFailed(false);
    setReport(null);
    try {
      const parsed = await readFile(file);
      if (request === sequence.current) setReport(parsed);
    } catch {
      if (request === sequence.current) setFailed(true);
    }
  }
  return (
    <section id="telemetry">
      <small>Local file · Linux block counters</small>
      <h2>Validator disk I/O</h2>
      <p>
        Run the read-only collector from a SolPQ checkout on the validator.
        Replace the example with your dedicated ledger device. Use the shared
        role if other workloads use that drive.
      </p>
      <pre>
        <code>
          python3 scripts/validator_io.py --device ledger=nvme0n1 --interval 1
          --samples 300 &gt; validator-io.json
        </code>
      </pre>
      <p>
        For a synthetic example on any platform, run{" "}
        <code>python3 scripts/validator_io.py --fixture &gt; example.json</code>
        .{" "}
        <a href={source + "/blob/main/docs/validator-io.md"}>
          Operator guide and optional counters
        </a>
      </p>
      <label>
        Open a collector report in this tab (JSON, up to 64 KiB)
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
      </label>
      <p>Files stay in this tab. The viewer sends no report data to SolPQ.</p>
      {failed && (
        <p role="alert">
          Cannot read this report. Choose a version 1 collector JSON file up to
          64 KiB.
        </p>
      )}
      {report && (
        <>
          <div className="lab-row">
            <h3 role="status">
              {report.source === "fixture"
                ? "Synthetic example"
                : "Local Linux report"}
            </h3>
            <button onClick={() => setReport(null)}>Clear report</button>
          </div>
          <p>
            {report.startUtc} to {report.endUtc} · {report.durationSeconds}{" "}
            seconds · {report.intervals} intervals. Read and write percentiles
            summarize interval means. Operation buckets show upper bounds from
            optional histograms. Busy time alone cannot establish saturation.
          </p>
          {report.devices.map((device) => (
            <Device
              key={device.role}
              device={device}
              duration={report.durationSeconds}
            />
          ))}
          <div className="lab-panel">
            <h3>Replay, AccountsDB, RocksDB and snapshots</h3>
            <p>
              These fields require synchronized operator counters. Unavailable
              fields have no measurement.
            </p>
            {fields(metricLabels, report.metrics)}
          </div>
        </>
      )}
    </section>
  );
}
