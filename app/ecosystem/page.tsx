import { upstreamBlockers } from "../../lib/blockers";
import { reportPages } from "../../lib/sections";
import { pageMetadata } from "../../lib/site";
import ReportPage from "../ReportPage";
import Community from "../reports/Community";
import { CrossChain, WalletCustody } from "../reports/EcosystemMatrix";
import Exposure from "../reports/Exposure";
import Suite from "../reports/Suite";
import UpstreamBlockers from "../reports/UpstreamBlockers";
import ValidatorClients from "../reports/ValidatorClients";
import ReadinessStrip from "../ReadinessStrip";

const path = "/ecosystem/";
const { title, description } = reportPages[path];
export const metadata = pageMetadata(path, title, description);

export default function Page() {
  return (
    <ReportPage
      path={path}
      summary={{
        title: "Blocked repositories",
        section: "upstream-blockers",
        groups: [
          ["Direct test failures", upstreamBlockers.totalDirectFailed],
          ["Downstream", upstreamBlockers.totalDownstreamBlocked],
        ],
      }}
    >
      <ReadinessStrip focus="software" />
      <p className="index-notice">
        Direct failures refer to a tested reader. Downstream counts describe
        projects that depend on a tested library.{" "}
        <a href="/interop/#resolved-dependencies">
          Check the exact dependency path
        </a>{" "}
        before assigning a fix.
      </p>
      <UpstreamBlockers />
      <ValidatorClients />
      <WalletCustody />
      <CrossChain />
      <Exposure />
      <Suite />
      <Community />
    </ReportPage>
  );
}
