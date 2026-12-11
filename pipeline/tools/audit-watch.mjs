// Audit watch: runs `pnpm audit` (.github/workflows/audit.yml, weekly) and keeps one GitHub issue, labelled
// vulnerabilities, with what it found, so dependency vulnerabilities are fixed within the week rather than piling up
// (34 by December 2026, the first time anyone looked: 1 critical, 26 high).
//
//   - something found, no issue open: opens one with the list.
//   - something found, an issue open: rewrites its list, and comments when there's something new since (so the issue
//     shows up in notifications again; the same list week after week stays quiet).
//   - nothing found: closes the open issue.
//
// How to fix what it finds, in this order: update within the allowed versions (`pnpm update -r --depth Infinity
// <packages>`), bump the direct dependency that brings it within its major, and only then add an override in
// pnpm-workspace.yaml (with a comment on when to drop it). Then compare `pnpm peers check` with main, and lint and build.
//
// Usage: node pipeline/tools/audit-watch.mjs [--dry-run]   (--dry-run: print the issue, touch nothing)
// Env: GITHUB_TOKEN and GITHUB_REPOSITORY (set in Actions), not needed for a dry run.

import { execFileSync } from "node:child_process";

const DRY = process.argv.includes("--dry-run");
const { GITHUB_TOKEN, GITHUB_REPOSITORY: REPO } = process.env;
if (!DRY && (!GITHUB_TOKEN || !REPO)) throw new Error("Set GITHUB_TOKEN and GITHUB_REPOSITORY (or use --dry-run)");

const LABEL = "vulnerabilities";
const SEVERITIES = ["critical", "high", "moderate", "low", "info"];

/** `pnpm audit`'s findings, one per advisory, worst first. It exits non-zero when it finds any, so that's no error. */
function audit() {
  let out;
  try {
    out = execFileSync("pnpm", ["audit", "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch (error) {
    if (!error.stdout) throw error;
    out = error.stdout;
  }
  const json = JSON.parse(out);
  if (json.error) throw new Error(`pnpm audit: ${json.error.message ?? JSON.stringify(json.error)}`);
  return Object.values(json.advisories ?? {})
    .map((a) => ({
      id: a.github_advisory_id ?? String(a.id),
      severity: a.severity,
      name: a.module_name,
      versions: [...new Set(a.findings.map((f) => f.version))].join(", "),
      patched: a.patched_versions,
      title: a.title,
      url: a.url,
      // The direct dependency it comes through (the path's second step: web>sanity>…)
      via: [...new Set(a.findings.flatMap((f) => f.paths).map((p) => p.split(">")[1] ?? p))].join(", "),
    }))
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.name.localeCompare(b.name));
}

const counts = (found) =>
  SEVERITIES.map((s) => [s, found.filter((f) => f.severity === s).length])
    .filter(([, n]) => n)
    .map(([s, n]) => `${n} ${s}`)
    .join(", ");

const MARKER = (ids) => `<!-- advisories: ${ids.join(" ")} -->`;
const idsIn = (body) => body?.match(/<!-- advisories: ([^>]*) -->/)?.[1].split(" ").filter(Boolean) ?? [];

function body(found) {
  const rows = found.map(
    (f) => `| ${f.severity} | \`${f.name}@${f.versions}\` | ${f.patched} | ${f.via} | [${f.title.replace(/\|/g, "\\|")}](${f.url}) |`,
  );
  return [
    `\`pnpm audit\` on main finds **${found.length}** (${counts(found)}).`,
    "| Severity | Package | Fixed in | Through | Advisory |\n|---|---|---|---|---|\n" + rows.join("\n"),
    "To fix, in this order: update within the allowed versions (`pnpm update -r --depth Infinity <packages>`), bump the direct dependency it comes through within its major, and only then add an override in `pnpm-workspace.yaml` (with a comment on when to drop it). Then compare `pnpm peers check` with main, and lint and build. This issue is closed by the first run that finds nothing.",
    `_Kept by pipeline/tools/audit-watch.mjs (weekly)._\n${MARKER(found.map((f) => f.id))}`,
  ].join("\n\n");
}

async function github(method, path, payload) {
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: payload && JSON.stringify(payload),
  });
  if (method === "POST" && path === "/labels" && res.status === 422) return null; // already there
  if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const found = audit();
console.log(found.length ? `Found ${found.length}: ${counts(found)}` : "No known vulnerabilities");
for (const f of found) console.log(`  ${f.severity.padEnd(8)} ${f.name}@${f.versions} (fixed in ${f.patched}) via ${f.via}: ${f.title}`);

const open = DRY ? [] : (await github("GET", `/issues?labels=${LABEL}&state=open&per_page=10`)).filter((i) => !i.pull_request);
const issue = open[0];

if (!found.length) {
  if (issue) {
    await github("POST", `/issues/${issue.number}/comments`, { body: "`pnpm audit` finds nothing now: closing." });
    await github("PATCH", `/issues/${issue.number}`, { state: "closed", state_reason: "completed" });
    console.log(`Closed #${issue.number}`);
  }
} else if (DRY) {
  console.log(`\n[dry run] issue body:\n${body(found)}`);
} else if (!issue) {
  await github("POST", "/labels", { name: LABEL, color: "d73a4a" });
  const made = await github("POST", "/issues", { title: `Dependency vulnerabilities: ${counts(found)}`, body: body(found), labels: [LABEL] });
  console.log(`Opened #${made.number}`);
} else {
  const fresh = found.filter((f) => !idsIn(issue.body).includes(f.id));
  await github("PATCH", `/issues/${issue.number}`, { title: `Dependency vulnerabilities: ${counts(found)}`, body: body(found) });
  if (fresh.length) {
    const list = fresh.map((f) => `- ${f.severity}: \`${f.name}@${f.versions}\`, [${f.title}](${f.url})`).join("\n");
    await github("POST", `/issues/${issue.number}/comments`, { body: `New since the last run:\n\n${list}` });
  }
  console.log(`Updated #${issue.number}${fresh.length ? `, ${fresh.length} new` : ""}`);
}
