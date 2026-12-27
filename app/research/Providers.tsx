import { readFileSync } from "node:fs";
import mainnetWeek from "../../public/mainnet-week.json";
import { ProviderList } from "./ProviderCredits";
export { ProviderByline } from "./ProviderCredits";
import { providers } from "../../lib/providers";
import { CompareSlots } from "./CompareSlots";
import s from "./Providers.module.css";

type Service = (typeof providers)[number]["services"][number];
const fmt = (n: number) => n.toLocaleString("en-US");

function coverage(service: Service) {
  if (!/^\/[a-z0-9_-]+\.json$/.test(service.dataset))
    throw Error("Invalid dataset path");
  const sample = JSON.parse(readFileSync("public" + service.dataset, "utf8"));
  if (
    sample.source !== service.source ||
    sample.cluster !== "mainnet-beta" ||
    sample.commitment !== "finalized" ||
    sample.schemaVersion !== 1
  )
    throw Error("Unexpected data source for " + service.id);
  if (service.coverage === "mainnetWeek") {
    return {
      range: sample.start + " through " + sample.days.at(-1).date + " UTC",
      total:
        fmt(sample.blocks) +
        " finalized blocks · " +
        fmt(sample.groups.all.measured) +
        " modeled transactions",
    };
  }
  if (service.coverage === "streamCoverage")
    return {
      range: sample.checkedAt.slice(0, 10) + " UTC",
      total:
        fmt(sample.sampled) +
        " sampled blocks · " +
        fmt(sample.returned) +
        " RPC results",
    };
  if (service.coverage === "byteStudy")
    return {
      range: sample.firstTime.slice(0, 10) + " UTC",
      total:
        fmt(sample.blocks) +
        " matched blocks · " +
        fmt(sample.all.count) +
        " two-signer transactions",
    };
  if (service.coverage === "wirePressure")
    return {
      range: "Dec 19–26, 2026 UTC",
      total:
        fmt(sample.weekly.all.count) +
        " overflows · " +
        fmt(sample.stream.blocks + sample.constrained.blocks) +
        " fee replay blocks",
    };
  if (service.coverage === "tokenCohorts")
    return {
      range: "Dec 26, 2026 UTC",
      total:
        fmt(sample.sample.sampledBlocks) +
        " sampled blocks · " +
        fmt(
          sample.windows.early.rows.all.count +
            sample.windows.late.rows.all.count,
        ) +
        " modeled transactions",
    };
  if (service.coverage === "peakPressure")
    return {
      range: sample.start.slice(0, 10) + " UTC",
      total: fmt(sample.times.length) + " overlapping 15-minute windows",
    };
  if (service.coverage === "feeOrder")
    return {
      range:
        "Slots " +
        fmt(sample.reference.firstSlot) +
        " – " +
        fmt(sample.reference.lastSlot),
      total:
        fmt(sample.reference.selectedBlocks) + " selected blocks · 3 orderings",
    };
  if (service.coverage === "feeStress")
    return {
      range: "Slots " + fmt(sample.firstSlot) + " – " + fmt(sample.lastSlot),
      total:
        fmt(sample.blocks) +
        " constrained blocks · " +
        fmt(sample.rows) +
        " transactions",
    };
  if (service.coverage !== "laserStreamDay")
    throw Error("Unsupported coverage");
  const { day } = sample.windows;
  const stamp = (t: string) => t.slice(0, 16).replace("T", " ");
  return {
    range: stamp(day.firstTime) + " – " + stamp(day.lastTime) + " UTC",
    total:
      fmt(day.blocks) +
      " sampled blocks · " +
      fmt(day.measured) +
      " modeled transactions",
  };
}

export default function Providers() {
  return (
    <section
      id="data-providers"
      className={`replay-section bench-section ${s.root}`}
      aria-labelledby="providers-heading"
    >
      <div className={s.heading}>
        <div>
          <h2 id="providers-heading">Mainnet data providers</h2>
          <p className="sim-sub">
            Explore finalized blocks by source. The weekly replay and stream
            samples cover different periods.
          </p>
        </div>
      </div>
      <ProviderList
        studies={Object.fromEntries(
          providers.flatMap((provider) =>
            provider.services
              .filter((service) => !service.archived)
              .map((service) => [service.dataset, coverage(service)]),
          ),
        )}
      />
      <CompareSlots
        baseline={mainnetWeek.source}
        url={mainnetWeek.methodology.slots}
      />
    </section>
  );
}
