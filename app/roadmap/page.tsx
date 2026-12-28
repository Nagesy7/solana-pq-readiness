import { past, planned } from "../../lib/roadmap";
import { reportPages } from "../../lib/sections";
import { pageMetadata } from "../../lib/site";
import ReportPage from "../ReportPage";
import Roadmap from "../reports/Roadmap";
import ReadinessStrip from "../ReadinessStrip";

const milestones = [...past, ...planned];
const path = "/roadmap/";
const { title, description } = reportPages[path];
export const metadata = pageMetadata(path, title, description);

export default function Page() {
  return (
    <ReportPage
      path={path}
      summary={{
        title: "Roadmap milestones",
        section: "roadmap-timeline",
        groups: ["Shipped", "Tested", "Running", "Planned"].map((label) => [
          label,
          milestones.filter((item) => item.status === label).length,
        ]),
      }}
    >
      <ReadinessStrip focus="network" />
      <p className="index-notice">
        A merged proposal records a design decision. Check the{" "}
        <a href="/sync/#protocol-map">protocol map</a> for implementation and
        cluster activation before planning a rollout.
      </p>
      <Roadmap />
    </ReportPage>
  );
}
