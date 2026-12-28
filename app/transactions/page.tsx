import ReplayTools from "../reports/SavedReplay";
import { reportPages } from "../../lib/sections";
import { pageMetadata } from "../../lib/site";
import ReportPage from "../ReportPage";
import study from "../../replay/blocks.json";
import snapshot from "../../data/scoreboard.json";
import Replay from "../reports/Replay";
import CodeMatrix from "../reports/CodeMatrix";
import SdkTests from "../reports/SdkTests";
import InvalidTests from "../reports/InvalidTests";
import ProviderTests from "../reports/ProviderTests";
import Simulator from "../Simulator";
import ReadinessStrip from "../ReadinessStrip";

const dates = study.blocks
  .map((block) => new Date(block.time * 1000).toISOString().slice(0, 10))
  .sort();
const versions = study.groups["All non-vote transactions"].versions;
const path = "/transactions/";
const { title, description } = reportPages[path];
export const metadata = pageMetadata(path, title, description);
const failCount = snapshot.repos.filter(
  (r) => r.checks.wire_limit.status === "FAIL",
).length;

export default function Page() {
  return (
    <ReportPage
      path={path}
      summary={{
        title: "Non-vote sample",
        section: "replay",
        groups: Object.entries(versions).map(
          ([key, count]): [string, number] => [
            key === "legacy" ? "Legacy" : "V" + key,
            count,
          ],
        ),
      }}
    >
      <ReadinessStrip focus="software" />
      <p className="index-notice">
        The saved replay covers{" "}
        {study.groups["All non-vote transactions"].transactions.toLocaleString(
          "en-US",
        )}{" "}
        non-vote transactions across {study.blocks.length} blocks from{" "}
        {dates[0]} through {dates.at(-1)} UTC. The every-wallet scenario differs
        from the homepage model, which replaces every signer. Compare the{" "}
        <a href="/research/#mainnet-week">weekly sample</a> separately. Changing
        signer assumptions changes the modeled size.
      </p>
      <ReplayTools
        sample={study.groups["Jupiter v6"].examples.rescued.signature}
      />
      <Replay />
      <SdkTests />
      <ProviderTests />
      <InvalidTests />
      <CodeMatrix />
      <Simulator total={snapshot.repos.length} failCount={failCount} />
    </ReportPage>
  );
}
