import { reportPages, type ReportPath } from "./sections";
const report = (path: ReportPath) => [reportPages[path].name, path] as const;
export const navigationGroups = {
  Readiness: [
    ["Post-quantum", "/"],
    ["Constellation", "/constellation/"],
    report("/roadmap/"),
    report("/research/"),
  ],
  Network: [
    report("/ecosystem/"),
    report("/sync/"),
    report("/interop/"),
    report("/pulse/"),
  ],
  Build: [
    report("/developers/"),
    report("/transactions/"),
    ["Wallet demo", "/demo/"],
    ["Agent guide", "/llms.txt"],
  ],
} as const;
