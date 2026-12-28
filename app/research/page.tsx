import { concentration } from "../../lib/blockConcentration";
import TokenCohorts from "./TokenCohorts";
import PeakPressure from "./PeakPressure";
import ByteStudy from "./ByteStudy";
import WirePressure from "./WirePressure";
import FeeStress from "./FeeStress";
import Week from "./Week";
import Providers, { ProviderByline } from "./Providers";
import study from "../../public/mainnet-week.json";
import LaserStream from "./LaserStream";
import manifest from "../../data/benchmarks.json";
import { reportPages } from "../../lib/sections";
import { pageMetadata } from "../../lib/site";
import ReportPage from "../ReportPage";
import ReadinessStrip from "../ReadinessStrip";
import BenchmarkIndex from "../reports/BenchmarkIndex";
import Benchmarks from "../reports/Benchmarks";
import BeyondSignatures from "../reports/BeyondSignatures";
import BlockCapacity from "../reports/BlockCapacity";
import Fees from "../reports/Fees";
import MigrationTime from "../reports/MigrationTime";
import Receipts from "../reports/Receipts";
import Research from "../reports/Research";
import ValidatorSpeed from "../reports/ValidatorSpeed";

const figures = manifest.benchmarks.flatMap((item) => item.figures);
const path = "/research/";
const { title, description } = reportPages[path];
export const metadata = pageMetadata(path, title, description);

export default function Page() {
  return (
    <ReportPage
      path={path}
      summary={{
        title: "Benchmark figures",
        section: "benchmark-index",
        groups: [
          ["Measured", figures.filter((f) => f.kind === "measured").length],
          ["Modeled", figures.filter((f) => f.kind === "modeled").length],
          ["Calculated", figures.filter((f) => f.kind === "exact").length],
        ],
      }}
    >
      <ReadinessStrip focus="adoption" />
      <p className="index-notice">
        The weekly sample spans {study.start} through {study.days.at(-1)?.date}{" "}
        UTC. Peak windows select busier blocks. Compare results only when the
        time window, transaction group and signer assumptions match.{" "}
        <a href="/transactions/#saved-replay">
          Inspect the separate replay sample
        </a>
      </p>
      <p className="subtitle">
        <a href="/research/infrastructure/">Infrastructure Lab →</a> Compare
        modeled ledger demand and inspect a local validator I/O report.
      </p>
      <BenchmarkIndex />
      <Providers />
      <Week
        byline={<ProviderByline dataset="/mainnet-week.json" />}
        study={{
          start: study.start,
          endExclusive: study.endExclusive,
          planned: study.planned,
          concentration: concentration.all,
          blocks: study.blocks,
          nonVotes: study.nonVotes,
          unencodable: study.unencodable,
          groups: study.groups,
          curve: study.curve,
          packing: study.packing,
          packingOutcomes: study.packingOutcomes,
          days: study.days,
          highLoad: {
            concentration: concentration.highLoad,
            blocks: study.highLoad.blocks,
            groups: study.highLoad.groups,
            curve: study.highLoad.curve,
            packing: study.highLoad.packing,
            packingOutcomes: study.highLoad.packingOutcomes,
            minCu: study.highLoad.minCu,
          },
        }}
      />
      <LaserStream />
      <TokenCohorts />
      <PeakPressure />
      <ByteStudy />
      <WirePressure />
      <FeeStress />
      <ValidatorSpeed />
      <BlockCapacity />
      <Fees />
      <MigrationTime />
      <Receipts />
      <BeyondSignatures />
      <Research />
      <Benchmarks />
    </ReportPage>
  );
}
