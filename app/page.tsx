import { withReaderSource } from "../lib/readerSource";
import { ProjectProvider } from "./Start";
import Summary from "./pulse/Summary";
import PageViews from "./Analytics";
import JsonLd from "./JsonLd";
import { pageMetadata, origin, source, siteName } from "../lib/site";
import { runtimeSummary } from "../lib/runtime-summary";
import snapshot from "../data/scoreboard.json";
import { previews } from "../lib/previews";
import { checks, summarize } from "../lib/audit";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import Overview, { RepositorySetup } from "./Overview";
import ResearchSupport from "./ResearchSupport";

import ConstellationDataset from "./constellation/Dataset";
import Dashboard from "./Dashboard";
import ScoringExplainer from "./ScoringExplainer";
import AgentSetup from "./AgentSetup";
import Findings from "./Findings";
import MovedSections from "./MovedSections";
import Metrics from "./Metrics";
import RatumFeed from "./RatumFeed";
import SprintInvite from "./SprintInvite";
import DecisionDashboard, { ReaderEvidence } from "./DecisionDashboard";
import "./dashboard.css";
const { repos, edgenet_version: version, audit_date: date } = snapshot;
const passed = snapshot.runtime_counts.PASSED;
const title = "Solana Post-Quantum Readiness Index | ML-DSA-44 & TxV2";
const description = `Solana Edgenet ${version} · ${repos.length} repositories. ${snapshot.avg_score}/100 average across ${runtimeSummary.scoredReaders} scored readers. ${passed} of ${runtimeSummary.directTests} directly tested projects passed V2. Explore evidence and fixes.`;
export const metadata = pageMetadata("/", title, description);
const rows = repos.map((repo) => summarize(withReaderSource(repo)));
function Intro() {
  return (
    <>
      <PageViews path="/" />
      <JsonLd
        data={{ "@type": "WebSite", name: siteName, url: origin + "/" }}
      />
      <JsonLd
        data={{
          "@type": "Dataset",
          "@id": origin + "/#dataset",
          name: siteName,
          description,
          url: origin + "/",
          dateModified: snapshot.generated_at,
          measurementTechnique: source + "/blob/main/audit.py",
          variableMeasured: checks.map((check) => check.label),
          distribution: {
            "@type": "DataDownload",
            encodingFormat: "application/json",
            contentUrl: origin + "/data.json",
          },
        }}
      />
      <ConstellationDataset />
      <div id="decision">
        <Overview rows={rows} version={version} date={date}>
          <ReaderEvidence />
        </Overview>
        <DecisionDashboard />
      </div>
      <RepositorySetup rows={rows} version={version} />
      <ResearchSupport />
      <Summary />
      <Metrics />
      <Findings />
    </>
  );
}
export default function Home() {
  return (
    <>
      <MovedSections />
      <SiteHeader page="pq" />
      <ProjectProvider repos={rows.map((r) => r.repo)}>
        <Dashboard rows={rows} intro={<Intro />} previews={previews}>
          <ScoringExplainer />
          <AgentSetup rows={rows} />
          <RatumFeed />
          <SprintInvite />
        </Dashboard>
      </ProjectProvider>
      <SiteFooter kind="pq" page="/" />
    </>
  );
}
