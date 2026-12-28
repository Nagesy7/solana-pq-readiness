import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./dashboard.css";
export const metadata = { title: "Page not found | Solana PQ Readiness Index" };
export default function NotFound() {
  return (
    <>
      <SiteHeader page="missing" />
      <main id="content" className="audit-report missing-page" tabIndex={-1}>
        <p className="meta">404</p>
        <h1>Page not found</h1>
        <p>
          Try the repository name or GitHub URL. For an unlisted project, use
          the developer guide to check a local branch.
        </p>
        <div className="task-links">
          <a href="/#repositories">Find a repository</a>
          <a href="/developers/">Developer guide</a>
        </div>
      </main>
      <SiteFooter kind="pq" />
    </>
  );
}
