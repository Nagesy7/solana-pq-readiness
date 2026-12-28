import { projects } from "./downstreamProjects";
import { CANONICAL_PACKAGE_MAP } from "./upstream";

/** Only return slugs safe to put verbatim in shell commands, YAML and Markdown. */
export function repositorySlug(input: string): string {
  const value = input.trim();
  const url =
    /^https:\/\/github\.com\/([^/?#\s]+\/[^/?#\s]+)(?:\/(?:tree\/[^/?#\s]+|blob\/[^/?#\s]+\/[^/?#\s]+)(?:\/[^/?#\s]+)*)?\/?(?:[?#][^\s]*)?$/i.exec(
      value,
    );
  const slug = url ? url[1].replace(/\.git$/i, "") : value;
  if (!/^[a-z0-9_.][a-z0-9_.-]*\/[a-z0-9_.-]+$/i.test(slug)) return "";
  return slug.split("/").some((part) => part === "." || part === "..")
    ? ""
    : slug;
}

const packageProjects = new Map([
  ...Object.entries(CANONICAL_PACKAGE_MAP).map(
    ([name, family]) => [name.toLowerCase(), family.upstreamRepo] as const,
  ),
  ...Object.entries(projects).map(
    ([name, repo]) => [name.toLowerCase(), repo] as const,
  ),
]);

export function lookup(input: string) {
  const value = input.trim();
  // A shared dependency family can include several independently tested forks.
  const key = value.toLowerCase();
  const pkg = packageProjects.get(key);
  const slug = pkg ?? repositorySlug(value);
  const url = /:\/\/|^github\.com\//i.test(value);
  const message = url
    ? slug
      ? "Repository root only. The scan covers the published commit, regardless of the pasted branch or file."
      : "Use an https://github.com repository, tree or file URL."
    : pkg
      ? "Package owner · " + slug
      : "";
  return { slug, url, message, pkg, query: (slug || value).toLowerCase() };
}
